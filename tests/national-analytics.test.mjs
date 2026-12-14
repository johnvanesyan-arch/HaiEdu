import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {id,nationalSchool,seedDirectory} from './fixtures/national-db.mjs';
import {seedMetrics} from './fixtures/national-analytics.mjs';

const write=(op,data)=>({op,requestId:randomUUID(),...data});
const denied=(p,code='42501')=>assert.rejects(p,{code});
const query=async(db,sql,args=[])=>(await db.query(sql,args)).rows;

test('annual regional and national participation uses governed work and suppresses small cells',async t=>{
  const {db,close,call}=await nationalSchool();
  t.after(()=>close());
  const [{year}]=await query(db,'select extract(year from starts_on)::int as year from public.academic_years where id=$1',[id(31)]);
  const publication=write('publishSnapshot',{year});
  const report=regionId=>({op:'analytics',regionId,year});
  const withheld=(regionId,asOf=null)=>({regionId,year,asOf,state:asOf?'suppressed':'pending',
    schools:null,learners:null,participation:null});
  const read=(regionId,actor=10)=>call(actor,report(regionId));

  await t.test('private materialization and helpers cannot be accessed by client or service roles',async()=>{
    for(const role of ['anon','authenticated','service_role']){
      for(const table of ['analytics_snapshots_26','analytics_totals_26']){
        assert.deepEqual(await query(db,`select relrowsecurity, has_table_privilege($1::name,oid,
          'select,insert,update,delete,truncate,references,trigger') allowed
          from pg_class where oid=$2::regclass`,[role,'private.'+table]),[{relrowsecurity:true,allowed:false}]);
      }
      for(const signature of ['measure_26(integer,timestamptz)','analytics_26(uuid,jsonb)',
        'publishable_26(bigint,bigint,bigint,bigint,bigint)']){
        assert.deepEqual(await query(db,"select has_function_privilege($1::name,$2,'execute') permitted",
          [role,'private.'+signature]),[{permitted:false}]);
      }
    }
  });

  await t.test('empty maps stay pending and year, geography and subgroup parameters are closed',async()=>{
    await denied(call(10,publication),'PT409');
    assert.deepEqual(await read(null),withheld(null));
    await denied(call(10,{...publication,year:year+1}),'PT409');
    await denied(call(10,{...publication,year:String(year)}),'22023');
    await denied(call(10,{...publication,asOf:'1999-01-01'}),'22023');
    await denied(call(10,{...report(null),schoolId:id(1)}),'22023');
    await denied(call(10,{...report(null),learnerId:id(16)}),'22023');
    await denied(call(10,{op:'analytics',year}),'22023');
    await denied(read(id(61000)));
    await denied(read(null,11));
  });

  const {regionA,regionB}=await seedDirectory(call);
  const {delegationId}=await call(10,write('delegate',{membershipId:id(21),regionId:regionA,days:10}));
  await call(10,write('delegate',{membershipId:id(22),regionId:null,days:10}));
  await t.test('school and national delegates read only authorized scopes and cannot publish',async()=>{
    assert.deepEqual(await read(regionA,11),withheld(regionA));
    assert.deepEqual(await read(null,12),withheld(null));
    await denied(read(null,11));
    await denied(read(regionB,11));
    for(const actor of [11,12,13,16])await denied(call(actor,publication));
  });

  await t.test('minimum size, active cell, complement and single-school dominance are independent gates',async()=>{
    for(const [values,expected] of [
      [[3,20,10,5,5],true],[[2,20,10,5,5],false],[[3,19,10,5,4],false],
      [[5,100,4,1,30],false],[[5,100,96,30,1],false],[[5,100,50,46,12],false],
      [[5,100,50,12,46],false],[[5,100,50,45,45],true],
    ]){
      assert.deepEqual(await query(db,'select private.publishable_26($1,$2,$3,$4,$5) safe',values),[{safe:expected}]);
    }
  });

  await seedMetrics(db,call,regionA);
  await t.test('a single small region cannot be derived by subtracting its neighbors from the national total',async()=>{
    // Inspect the real command response inside a disposable transaction,
    // then roll back the whole rehearsal before the final publication.
    await db.transaction(async tx=>{
      await tx.exec('set local role service_role');
      const run=async cmd=>(await query(tx,'select public.service_national_26($1,$2,$3) as result',
        [id(10),id(110),JSON.stringify(cmd)]))[0].result;
      const {asOf}=await run(publication);
      assert.deepEqual(await run(report(regionB)),withheld(regionB,asOf));
      assert.deepEqual(await run(report(null)),withheld(null,asOf));
      assert.equal((await run(report(regionA))).state,'published');
      await tx.rollback();
    });
    assert.deepEqual(await read(null),withheld(null));
  });

  await seedMetrics(db,call,regionB,4);
  const estimate=async tx=>query(tx,`select campuses, population, participation_rate from
    private.measure_26($1,clock_timestamp()) where territory=$2`,[year,regionB]);

  await t.test('unresolved legacy placements in two schools exclude a learner from both regions',async()=>{
    await db.transaction(async tx=>{
      // A legacy school predates the transition guard. New live placements
      // already prevent these overlaps. Rehearse the historical import.
      await tx.exec(`insert into public.schools(id,name,school_code) values ('${id(70009)}','Test','T9');
        insert into public.academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
          values ('${id(71009)}','${id(70009)}','Current',current_date-100,current_date+264,'active','${id(10)}');
        set constraints year_cutover_185 immediate;
        insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
          values ('${id(72009)}','${id(70009)}','${id(71009)}','${id(41)}','A','${id(10)}');`);
      await tx.query(`with members as (
        insert into public.institutional_memberships(school_id,person_id,role,valid_from,status,created_by)
        select $1,student_id,'student',current_date-1,'active',$2 from private.school_placements
          where school_id=$3 and student_id=any($4::uuid[])
        returning id,school_id,person_id
      ) insert into private.school_placements(school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
        select school_id,$5,$6,person_id,id,$2 from members`,
      [id(70009),id(10),id(70004),[0,1,2,3,4].map(i=>id(80040+i)),id(71009),id(72009)]);
      await tx.query('insert into private.school_year_context(school_id,current_year_id,enabled) values ($1,$2,true)',
        [id(70009),id(71009)]);
      await tx.query('insert into private.region_schools_26(school_id,region_id) values ($1,$2)',[id(70009),regionA]);
      // Region B loses five participants. Region A does not acquire them.
      assert.deepEqual(await estimate(tx),[{campuses:4,population:25,participation_rate:40}]);
      assert.deepEqual(await query(tx,`select population,participation_rate from private.measure_26($1,clock_timestamp())
        where territory=$2`,[year,regionA]),[{population:45,participation_rate:60}]);
      await tx.rollback();
    });
  });

  await t.test('an unverified, mismatched, future or out-of-window session cannot establish participation',async()=>{
    await db.transaction(async tx=>{
      const fields=["model_provenance_status='unknown'","provenance_status='unknown'",
        "assessment_blueprint_id=null","completed_at=now()+interval '1 day'","started_at=current_date-90"];
      for(const [i,field] of fields.entries()){
        const result=await tx.query('update public.learning_sessions set '+field+' where student_id=$1',[id(80040+i)]);
        assert.equal(result.affectedRows,2);
      }
      // All five learners still have placements, but no valid completed work.
      assert.deepEqual(await estimate(tx),[{campuses:4,population:30,participation_rate:30}]);
      await tx.rollback();
    });
  });

  const receipt=await call(10,publication);
  const {asOf}=receipt;
  const expected=(regionId,schools,learners,participation)=>
    ({year,regionId,asOf,state:'published',schools,learners,participation});
  await t.test('one learner counts once across subjects and attempts, with no identifying fields or exact headcounts',async()=>{
    assert.ok(Number.isFinite(Date.parse(asOf)));
    assert.deepEqual(receipt,{year,asOf});
    // Existing fixture contributes 13 placements (11 participants) and
    // one further placement. Each region adds 15 of 30 participants.
    assert.deepEqual(await read(regionA,11),expected(regionA,4,45,60)); // 26 of 43
    assert.deepEqual(await read(regionB,12),expected(regionB,4,30,50)); // 15 of 31
    assert.deepEqual(await read(null,12),expected(null,8,75,55)); // 41 of 74, not a mean of percentages
    await denied(read(regionB,11));
    await denied(read(null,11));
    assert.deepEqual(await query(db,'show enable_nestloop'),[{enable_nestloop:'on'}]);
  });

  await t.test('later completions and installation retries cannot change a published answer or permit differencing',async()=>{
    await db.query(`update public.learning_sessions set status='completed',completed_at=now()
      where school_id=any($1::uuid[]) and status='active'`,[[id(70004),id(70005),id(70006)]]);
    assert.deepEqual(await estimate(db),[{campuses:4,population:30,participation_rate:60}]);
    await db.exec(readFileSync('supabase/releases/sprint-26/01-analytics.sql','utf8'));
    assert.deepEqual(await call(10,publication),receipt);
    await denied(call(10,write('publishSnapshot',{year})),'PT409');
    await denied(call(10,{...publication,year:year+1}),'PT409');
    await denied(db.exec('update private.analytics_totals_26 set learners=100'),'55000');
    await denied(db.exec('delete from private.analytics_snapshots_26'),'55000');
    await denied(db.exec('truncate private.analytics_totals_26'),'55000');
    assert.deepEqual(await read(null,12),expected(null,8,75,55));
    assert.deepEqual(await read(regionB,12),expected(regionB,4,30,50));
    await call(10,write('revoke',{delegationId}));
    await denied(read(regionA,11));
  });
});
