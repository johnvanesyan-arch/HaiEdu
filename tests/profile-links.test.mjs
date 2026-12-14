// Local only. Exercise the same actor, evidence and release boundaries as
// learner history. An optional PostgreSQL run adds real two-writer races.
import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {id,fixtureSQL} from './fixtures/year-lifecycle-db.mjs';
import {profileSchool} from './fixtures/profile-events.mjs';
import {profileLinksSQL,installProfileLinks} from './fixtures/profile-links.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

let backend,db;
before(async()=>{
  backend=await profileSchool();
  db=backend.db;
  await installProfileLinks(db);
});
after(async()=>backend?.close());
beforeEach(async()=>db.exec('begin'));
afterEach(async()=>db.exec('rollback'));

async function run(text,args=[],role){
  await db.exec('savepoint command'+(role?';set local role '+role:''));
  try{
    const {rows}=await db.query(text,args);
    await db.exec('reset role;release command');
    return rows;
  }catch(error){
    await db.exec('rollback to command;release command');
    throw error;
  }
}
async function links({actor=16,session=actor+100,offset=0,role='service_role'}={}){
  const [row]=await run('select public.service_learner_links_23($1,$2,$3) result',
    [id(actor),id(session),offset],role);
  return row.result;
}
const insert=`insert into private.prerequisite_links_23
  (source_release,source_skill,target_release,target_skill,version,decision,decision_id,review_sha256) values `;
const decide=(a,b,{version=1,decision='approve',reference,sha='c'.repeat(64),source=a,target=b}={})=>
  run(insert+'($1,$2,$3,$4,$5,$6,coalesce($7,gen_random_uuid()),$8)',
    [id(300+a),id(700+source),id(300+b),id(700+target),version,decision,reference,sha]);
const denied={code:'42501'};
const cycle={code:'23514',message:'prerequisite_cycle'};
const conflict={code:'23514',message:'prerequisite_changed'};
const release={code:'23514',message:'prerequisite_unreleased'};
const withdraw={version:2,decision:'withdraw'};

test('one direct prerequisite per reviewed pair across grades and subjects despite repeated attempts',async()=>{
  const endpoint=(n,name,subject,grade)=>({releaseId:id(300+n),skillId:id(700+n),name,subject,grade,releaseNumber:1});
  const a=endpoint(80,'Բաժանում','Մաթեմատիկա',6);
  const b=endpoint(81,'Կոտորակներ','Մաթեմատիկա',7);
  const c=endpoint(82,'Չափումներ','Բնագիտություն',7);
  const visible=[{source:a,target:b,version:1},{source:b,target:c,version:1}];
  const page={role:'student',readOnly:true,offset:0,hasMore:false,links:visible};
  assert.deepEqual(await links(),page);
  assert.deepEqual(await links({offset:1}),{...page,offset:1,links:visible.slice(1)});
  assert.deepEqual(await links({offset:2}),{...page,offset:2,links:[]});
  for(const offset of [null,-1,100001])await assert.rejects(links({offset}),{code:'22023'});
});

test('students need matching evidence on both sides, including release identity',async()=>{
  const visible=await links();
  for(const actor of [17,19])assert.deepEqual(await links({actor}),{...visible,links:[]});
  // Reuse an actual skill UUID and label in another release with no responses there.
  await run(`insert into public.curriculum_release_skills
    select $1,skill_id,skill_code_snapshot,name_hy_snapshot,2
    from public.curriculum_release_skills where curriculum_release_id=$2`,[id(382),id(380)]);
  await decide(82,81,{source:80});
  await decide(80,82,{target:80});
  assert.deepEqual(await links(),visible);
  await run("update public.attempts set provenance_status='legacy_inferred' where curriculum_release_id=$1",[id(381)]);
  assert.deepEqual(await links(),{...visible,links:[]});
});

test('only an active student session may use the service read and no client may import or inspect history',async()=>{
  for(const actor of [11,13,18])await assert.rejects(links({actor}),denied);
  await assert.rejects(links({session:117}),denied);
  for(const role of ['anon','authenticated','service_role']){
    if(role!=='service_role')await assert.rejects(links({role}),denied);
    for(const relation of ['prerequisite_links_23','active_prerequisites_23']){
      await assert.rejects(run('select * from private.'+relation,[],role),denied);
      for(const action of ['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']){
        const [row]=await run('select has_table_privilege($1,$2,$3) ok',[role,'private.'+relation,action]);
        assert.equal(row.ok,false);
      }
    }
  }
  await run("update auth.sessions set not_after=now()-interval '1 minute' where id=$1",[id(116)]);
  await assert.rejects(links(),denied);
});

test('withdrawal suppresses the last approval and reinstatement needs a fresh review and next version',async()=>{
  const first=await links();
  await assert.rejects(decide(80,81,{version:2}),conflict);
  await assert.rejects(decide(80,81,{...withdraw,version:3}),conflict);
  await assert.rejects(decide(80,82,{decision:'withdraw'}),conflict);
  await decide(80,81,withdraw);
  assert.deepEqual(await links(),{...first,links:first.links.slice(1)});
  await assert.rejects(decide(80,81,withdraw),conflict);
  await decide(80,81,{version:3});
  first.links[0].version=3;
  assert.deepEqual(await links(),first);
  const events=await run(`select version,decision,imported_by=session_user and imported_at is not null stamped
    from private.prerequisite_links_23 where source_release=$1 order by version`,[id(380)]);
  assert.deepEqual(events,['approve','withdraw','approve'].map((decision,i)=>({version:i+1,decision,stamped:true})));
});

test('review provenance is required and history is immutable even during ordinary owner maintenance',async()=>{
  await assert.rejects(decide(80,82,{reference:id(237801)}),{code:'23505'});
  for(const sha of ['bad', 'h'.repeat(64), 'a'.repeat(65)])await assert.rejects(decide(80,82,{sha}),{code:'23514'});
  for(const statement of ['update private.prerequisite_links_23 set version=4','delete from private.prerequisite_links_23',
    'truncate private.prerequisite_links_23']){
    await assert.rejects(run(statement),{code:'55000',message:'prerequisite_immutable'});
  }
});

test('cycles are rejected within a single import and across active versions, including reinstatements',async()=>{
  await assert.rejects(decide(80,80),cycle);
  await assert.rejects(decide(81,80),cycle);
  await assert.rejects(decide(82,80),cycle);
  await decide(80,81,withdraw);
  await assert.rejects(run(insert+`
    ($1,$2,$3,$4,3,'approve',gen_random_uuid(),repeat('b',64)),
    ($5,$6,$1,$2,1,'approve',gen_random_uuid(),repeat('c',64))`,
    [380,780,381,781,382,782].map(id)),cycle);
  await decide(82,80);
  await assert.rejects(decide(80,81,{version:3}),cycle);
  assert.equal((await links()).links.length,2);
});

test('mismatched snapshots, draft releases and inferred provenance cannot establish a link',async()=>{
  await assert.rejects(decide(80,82,{target:81}),{code:'23503'});
  await assert.rejects(decide(80,82,{source:81}),{code:'23503'});
  await run("update public.curriculum_releases set status='draft',activated_at=null where id=$1",[id(380)]);
  await assert.rejects(decide(80,82),release);
  assert.equal((await links()).links.length,1);
  await run("update public.curriculum_releases set provenance_quality='legacy_inferred' where id=$1",[id(382)]);
  await assert.rejects(decide(82,81),release);
  assert.deepEqual((await links()).links,[]);
  // Withdrawals stay possible even if an endpoint has become ineligible.
  await decide(81,82,withdraw);
});

test('only eligible links count toward the 20-row page and its lookahead',async()=>{
  const first=await links();
  // Add 24 answered items to a released blueprint in the disposable school.
  await db.exec(`
    create temporary table additional as select n,gen_random_uuid() skill,gen_random_uuid() family,
      gen_random_uuid() item,gen_random_uuid() row_id,gen_random_uuid() attempt from generate_series(1,24) n;
    insert into public.curriculum_release_skills
      select '${id(382)}',skill,'skill-'||n,'Նմուշ '||n,n+1 from additional;
    insert into public.curriculum_release_item_families select '${id(382)}',family,skill from additional;
    insert into public.assessment_blueprint_items select '${id(604)}',item,family from additional;
    insert into public.learning_session_items
      select row_id,s.id,item,a.skill,attempt,s.completed_at from additional a
      cross join public.learning_sessions s where s.id='${id(505)}';
    insert into public.attempts
      select attempt,'${id(16)}','${id(505)}',row_id,item,skill,'${id(604)}','${id(382)}','exact' from additional;
    insert into private.prerequisite_links_23
      (source_release,source_skill,target_release,target_skill,version,decision,decision_id,review_sha256)
      select '${id(381)}','${id(781)}','${id(382)}',skill,1,'approve',gen_random_uuid(),repeat('f',64) from additional;
  `);
  const a=await links(),b=await links({offset:20});
  assert.equal(a.links.length,20);
  assert.equal(a.hasMore,true);
  assert.equal(b.links.length,6);
  assert.equal(b.hasMore,false);
  assert.equal(new Set([...a.links,...b.links].map(link=>link.target.skillId)).size,26);
  await run('delete from public.attempts where id in (select attempt from additional)');
  assert.deepEqual(await links(),first);
});

// A single embedded connection cannot prove cross-transaction ordering.
// Restrict this optional test to graph imports on an isolated PostgreSQL 17.
if(process.env.PROFILE_LINKS_POSTGRES==='1')test('concurrent graph imports serialize and detect stale versions and cycles',
  async()=>withYearPostgres(async({race,sql,uuid})=>{
    sql(fixtureSQL+`
      alter table public.curriculum_releases add column provenance_quality text default 'exact';
      create table public.curriculum_release_skills(curriculum_release_id uuid,skill_id uuid,
        primary key (curriculum_release_id,skill_id));
      insert into public.curriculum_releases(id,subject_program_id,status,activated_at)
        values(${uuid(380)},${uuid(81)},'production',now());
      insert into public.curriculum_release_skills select ${uuid(380)},md5(i::text)::uuid from generate_series(1,27) i;
    `+profileLinksSQL);
    const put=(a,b,v=1,decision='approve')=>insert+`
      (${uuid(380)},md5('${a}')::uuid,${uuid(380)},md5('${b}')::uuid,${v},'${decision}',gen_random_uuid(),repeat('a',64));`;
    const count=()=>Number(sql('select count(*) from private.active_prerequisites_23;'));
    for(const level of ['repeatable read','serializable']){
      sql(`begin isolation level ${level};
        do $$ begin
          ${put(1,2)}
          raise exception 'import allowed at unsafe isolation';
        exception when sqlstate '25000' then
          if sqlerrm<>'prerequisite_requires_read_committed' then raise; end if;
        end $$;
        rollback;`);
    }
    await race(put(1,2),put(2,1),/prerequisite_cycle/);
    await race(put(1,2,2,'withdraw'),put(1,2,2,'withdraw'),/prerequisite_changed/);
    assert.equal(count(),0);
    await race(put(1,2,3),put(1,2,3),/prerequisite_changed/);
    assert.equal(count(),1);
    sql(Array.from({length:24},(_,i)=>put(i+2,i+3)).join(''));
    await race(put(26,27),put(27,1),/prerequisite_cycle/);
    assert.equal(count(),26);
  }));
