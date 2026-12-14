import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { database, id } from './fixtures/year-lifecycle-db.mjs';
import { classroomSQL } from './fixtures/year-classrooms-db.mjs';

const read = path => readFileSync(path, 'utf8');
const ids = (...ns) => ns.map(id);
const candidate = name => read('supabase/releases/sprint-18-5/' + name + '.sql');
const admin = ids(11,111,1);
const setup = "select public.service_setup_year_185($1,$2,$3,$4,current_date,current_date+250) as result";
const setupClass = 'select public.service_setup_school_class_185($1,$2,$3,$4,$5,$6,$7) as result';
const archive = 'select public.service_set_school_year_archived_14b($1,$2,$3,true)';
const createActive = "select public.service_create_school_year_14b($1,$2,'Legacy',current_date,current_date+210)";
const permissions = [
  'service_setup_year_185(uuid,uuid,uuid,text,date,date)',
  'service_setup_school_class_185(uuid,uuid,uuid,uuid,uuid,text,uuid)'
];

test('Sprint 18.5 setup through activation with enabled and legacy schools', async t => {
  const db = await database();
  t.after(()=>db.close());
  const query = async (sql,args=[]) => (await db.query(sql,args)).rows;
  const rpc = async (sql,args) => (await query(sql,args))[0].result;
  // Simulate the day after the outgoing year. A non-overlapping active
  // creation would be possible under the previous API.
  await query('update academic_years set starts_on=current_date-365,ends_on=current_date-1 where id=$1',ids(31));
  await query('update private.school_year_context set enabled=false where school_id=$1',ids(2));
  await db.exec(read('supabase/migrations/0105_sprint_14b_school_class_workspace.sql')
    .split('create or replace function public.service_create_teacher_class_14b')[0]);
  const legacy = read('supabase/migrations/0107_school_admin_archiving.sql');
  await db.exec(legacy.slice(
    legacy.indexOf('create or replace function public.service_set_school_year_archived_14b'),
    legacy.indexOf('create or replace function public.service_set_school_teacher_archived_14b')
  ));
  await db.exec(candidate('02-progression'));
  await db.exec(candidate('02-setup'));

  await t.test('service grants, live session and School Admin authority for the exact school',async()=>{
    for (const signature of permissions) {
      for (const role of ['anon','authenticated','service_role']) {
        const [got]=await query('select has_function_privilege($1,$2,$3) as allowed',[role,'public.'+signature,'execute']);
        assert.equal(got.allowed,role==='service_role');
      }
    }
    for (const actor of [ids(13,113,1),ids(12,112,1),ids(11,112,1),ids(12,112,2)]) {
      await assert.rejects(rpc(setup,[...actor,'Candidate']),/year_(actor_)?unavailable/);
    }
    await assert.rejects(rpc(setup,[...admin,'  ']),/year_setup_invalid/);
    await assert.rejects(rpc(setup.replace('+250','+270'),[...admin,'Overlapping']),/year_setup_conflict/);
    await assert.rejects(rpc(setup.replace('+250','+401'),[...admin,'Invalid']),/year_setup_invalid/);
  });

  await t.test('enabled school rejects old activation and closure while disabled school retains legacy behavior',async()=>{
    await assert.rejects(query(createActive,ids(11,1)),/year_controlled_change_required/);
    await assert.rejects(query(archive,ids(11,1,31)),/year_context_inconsistent/);
    await assert.rejects(query("update academic_years set status='active' where id=$1",ids(32)),/year_context_inconsistent/);
    await assert.rejects(query("insert into academic_years(school_id,label,starts_on,ends_on,created_by) values ($1,'Unreviewed',current_date,current_date+1,$2)",ids(1,11)),/year_controlled_change_required/);
    assert.deepEqual(await query('select status from academic_years where id=$1',ids(31)),[{status:'active'}]);
    await query(archive,ids(12,2,33));
    await query(createActive,ids(12,2));
    assert.deepEqual(await query("select label from academic_years where school_id=$1 and status='active'",ids(2)),[{label:'Legacy'}]);
  });

  const year = await rpc(setup,[...admin,'Candidate']);
  const group = [...admin,year.yearId,id(42),'C',id(61)];
  await t.test('idempotent school setup with no classroom, identity or placement changes',async()=>{
    assert.equal(year.status,'draft');
    assert.deepEqual(await rpc(setup,[...admin,' Candidate ']),year);
    await assert.rejects(rpc(setup.replace('+250','+240'),[...admin,'Candidate']),/year_setup_conflict/);
    await assert.rejects(query(`insert into classes(school_id,academic_year_id,grade_id,subject_id,name,teacher_id)
      values ($1,$2,$3,$4,'Premature',$5)`,[id(1),year.yearId,...ids(41,51,13)]),/classroom_year_unavailable/);
    for(const bad of ['a','Ա','F',' A','A ','AB']) await assert.rejects(rpc(setupClass,group.with(5,bad)),/school_class_unavailable/);
    await assert.rejects(rpc(setupClass,group.with(3,id(34))),/school_class_unavailable/);
    await assert.rejects(rpc(setupClass,group.with(6,id(65))),/continuation_unavailable/);
    await assert.rejects(rpc(setupClass,group.with(4,id(41))),/continuation_unavailable/);
    await assert.rejects(rpc(setupClass,group.with(0,id(13)).with(1,id(113))),/year_unavailable/);
    const incoming = await rpc(setupClass,group.with(6,null));
    const continuing = await rpc(setupClass,group);
    assert.equal(incoming.schoolClassId,continuing.schoolClassId);
    assert.deepEqual(await rpc(setupClass,group),continuing);
    assert.deepEqual(await rpc(setupClass,group.with(6,null)),continuing);
    await assert.rejects(rpc(setupClass,group.with(5,'D')),/continuation_conflict/);
    assert.deepEqual(await query('select event,count(*)::int as n from private.progression_audit group by event order by event'),
      [{event:'setup_school_class',n:2},{event:'setup_year',n:1}]);
    assert.equal((await query('select * from private.school_classes where academic_year_id=$1',[year.yearId])).length,1);
    assert.equal((await query('select * from classes')).length,0);
    assert.equal((await query('select * from private.current_school_placements_185 where academic_year_id=$1',ids(31))).length,3);
  });

  await t.test('only reviewed activation can switch the context, with no teacher classrooms required',async()=>{
    await assert.rejects(db.exec(`do $$begin
        update academic_years set status='closed' where id='${id(31)}';
        update academic_years set status='active' where id='${year.yearId}';
        update private.school_year_context set current_year_id='${year.yearId}',revision=2 where school_id='${id(1)}';
      end$$;`), /year_activation_required/);
    await db.exec(classroomSQL);
    await db.exec(candidate('04-enrollment'));
    const preview=await rpc('select public.service_preview_progression_185($1,$2,$3,$4) as result',[...admin,year.yearId]);
    assert.deepEqual(preview.outcomes,{promote:3});
    const plan=[...admin,preview.planId];
    await rpc('select public.service_confirm_progression_185($1,$2,$3,$4,$5,false) as result',[...plan,preview.revision]);
    await assert.rejects(rpc(setupClass,group.with(5,'D').with(6,null)),/setup_already_confirmed/);
    const stage='select public.service_stage_progression_185($1,$2,$3,$4,$5,2) as result';
    for (const [request,expected] of [[900,2],[900,2],[901,1]]) {
      assert.equal((await rpc(stage,[...plan,id(request)])).processed,expected);
    }
    const activate='select public.service_activate_progression_185($1,$2,$3,$4,$5) as result';
    const result=await rpc(activate,[...plan,preview.revision]);
    assert.equal(result.yearId,year.yearId);
    assert.deepEqual(await rpc(activate,[...plan,preview.revision]),result);
    assert.equal((await query('select * from private.current_school_placements_185 where academic_year_id=$1',[year.yearId])).length,3);
    assert.equal((await query('select * from classes')).length,0);
    assert.equal((await query('select * from institutional_class_enrollments')).length,0);
    assert.deepEqual(await query('select status from academic_years where id=$1',ids(31)),[{status:'closed'}]);
    assert.deepEqual(await query("select label from academic_years where school_id=$1 and status='active'",ids(2)),[{label:'Legacy'}]);
    assert.deepEqual(await query('select account_status from profiles where id=$1',ids(18)),[{account_status:'suspended'}]);
  });
});
