import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { database, id } from './fixtures/year-lifecycle-db.mjs';
import { classroomSQL } from './fixtures/year-classrooms-db.mjs';
import { yearCommand } from '../supabase/releases/sprint-18-5/year-commands.mjs';

const sql = name => readFileSync('supabase/releases/sprint-18-5/' + name + '.sql', 'utf8');
const identity = n => ({actorId:id(n),sessionId:id(n+100),role:n<13?'school_admin':n<16?'teacher':'student'});
const req = {action:'workspace',schoolId:id(1)};
let db;
before(async()=>{
  db = await database();
  await db.exec(sql('02-progression') + sql('02-setup') + classroomSQL +
    sql('04-enrollment') + sql('05-year-context') + sql('06-workspace'));
});
after(async()=>db?.close());
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));

const query = async (text,args=[]) => (await db.query(text,args)).rows;
const call = async (name,actor,args=[],school=1) => {
  const params = [id(actor),id(actor+100),id(school),...args];
  return (await query('select public.service_' + name + '_185(' +
    params.map((_,i)=>'$'+(i+1)).join(',') + ') as value', params))[0].value;
};
const workspace = (actor,school=1) => call('year_workspace',actor,[],school);
const context = (actor,year=null) => call('year_context',actor,[year]);
async function denied(fn) {
  await db.exec('savepoint forbidden');
  try {await assert.rejects(fn,e=>e.code==='42501');}
  finally {await db.exec('rollback to forbidden; release forbidden');}
}
async function preview() {
  return call('preview_progression',11,[id(32),JSON.stringify([{placementId:id(72),outcome:'pending'}])]);
}
async function roll() {
  const p=await preview();
  await call('confirm_progression',11,[p.planId,p.revision,false]);
  await call('stage_progression',11,[p.planId,id(300),100]);
  await call('activate_progression',11,[p.planId,p.revision]);
  await db.exec('set constraints all immediate; set constraints all deferred');
}

test('workspace route accepts only the school selector and server identity and uses the live SQL signature', async()=>{
  for (const invalid of [{studentId:id(16)},{sessionId:id(111)},{actorId:id(11)},{role:'school_admin'},
    {historyYearId:id(31)},{schoolId:null},{yearId:id(32)}]) {
    const result=await yearCommand(identity(16),{...req,...invalid},assert.fail);
    assert.equal(result.status,400);
  }
  assert.equal((await yearCommand({...identity(16),role:'admin'},req,assert.fail)).status,403);
  await db.exec('set local role service_role');
  const rpc = async (name,params) => {
    assert.equal(name,'service_year_workspace_185');
    assert.deepEqual(Object.keys(params),['p_actor','p_session','p_school']);
    return {data:(await query(`select public.service_year_workspace_185(
      p_actor=>$1,p_session=>$2,p_school=>$3) as result`,Object.values(params)))[0].result};
  };
  for (const n of [11,13,16]) {
    const result=await yearCommand(identity(n),req,rpc);
    assert.equal(result.status,200);
    assert.equal(result.data.context.role,identity(n).role);
    assert.deepEqual(result.data.context,await context(n));
  }
  for(const role of ['anon','authenticated']) {
    await db.exec('set local role '+role);
    await denied(()=>workspace(11));
  }
});

test('session, AAL2 for the School Admin, membership, school and rollout checks stay mandatory',async()=>{
  for(const fn of [()=>workspace(11,2),()=>workspace(12),()=>workspace(13,2),()=>workspace(19),()=>workspace(18),
    ()=>query('select public.service_year_workspace_185($1,$2,$3)',[id(16),id(117),id(1)])]) await denied(fn);
  await query("update auth.sessions set aal='aal1' where id in ($1,$2)",[id(111),id(113)]);
  await denied(()=>workspace(11));
  assert.equal((await workspace(13)).context.role,'teacher');
  await query('update institutional_memberships set valid_to=clock_timestamp() where id=$1',[id(23)]);
  await denied(()=>workspace(13));
  await query('update auth.sessions set not_after=clock_timestamp() where id=$1',[id(116)]);
  await denied(()=>workspace(16));
  await query('update private.school_year_context set enabled=false where school_id=$1',[id(2)]);
  await denied(()=>workspace(12,2));
});

test('student and teacher data never carry roster labels, preparation choices or plan state',async()=>{
  await query("update profiles set display_name='Synthetic learner' where role='student'");
  await call('approve_placement_subject',11,[id(71),id(51)]);
  const first=await workspace(16), second=await workspace(17), teacher=await workspace(13);
  assert.deepEqual(Object.keys(first).sort(),['context','history','schoolName']);
  assert.deepEqual(Object.keys(teacher).sort(),['context','history','programmes','schoolName']);
  assert.equal(first.schoolName,'School one');
  assert.equal(first.context.summary.subjects[0].subjectId,id(51));
  assert.deepEqual(second.context.summary.subjects,[]);
  for(const result of [first,second,teacher]) {
    assert.equal(JSON.stringify(result).includes('Synthetic learner'),false);
    for(const n of [16,17,18,19,32,34,71,72,73,74]) {
      assert.equal(JSON.stringify(result).includes(id(n)),false);
    }
    assert.deepEqual(result.history,[]);
  }
});

test('programme options require active grants and exact prepared school/year/grade groups',async()=>{
  const alpha={id:id(81),subjectId:id(51),subjectName:'Alpha',gradeId:id(41),grade:7,designations:['A']};
  const beta={...alpha,id:id(82),subjectId:id(52),subjectName:'Beta'};
  assert.deepEqual((await workspace(13)).programmes,[alpha,beta]);
  assert.deepEqual((await workspace(14)).programmes,[alpha]);
  await query(`insert into private.school_classes(school_id,academic_year_id,grade_id,designation,created_by)
    values($1,$2,$3,'E',$4),($1,$2,$3,'C',$4)`,[id(1),id(31),id(41),id(11)]);
  assert.deepEqual((await workspace(14)).programmes,[{...alpha,designations:['A','C','E']}]);
  assert.deepEqual((await workspace(15,2)).programmes,[alpha]);
  await query('update teacher_subject_authorizations set valid_to=clock_timestamp() where id=$1',[id(91)]);
  assert.deepEqual((await workspace(13)).programmes.map(p=>p.id),[id(82)]);
  await query("update teacher_subject_authorizations set valid_from=now()+interval '1 day' where id=$1",[id(92)]);
  assert.deepEqual((await workspace(13)).programmes,[]);
  await query("update teacher_subject_authorizations set status='revoked' where id=$1",[id(93)]);
  assert.deepEqual((await workspace(14)).programmes,[]);
});

test('teacher options follow live publication witnesses, valid dates and the active-year window',async()=>{
  for(const statement of [
    "update subjects set status='archived'",
    "update subject_programs set status='review'",
    'update subject_programs set effective_from=current_date+1',
    'update subject_programs set effective_to=current_date-1',
    "update curriculum_releases set status='draft'",
    'update curriculum_releases set activated_at=null',
    'update curriculum_releases set effective_to=current_date-1',
    "update curriculum_release_units set title_hy_snapshot=' '",
    "update units set status='archived'",
    'delete from private.active_curriculum_release_units'
  ]) {
    await db.exec('savepoint withholding; '+statement);
    assert.deepEqual((await workspace(13)).programmes,[],statement);
    await db.exec('rollback to withholding; release withholding');
  }
  await db.exec('update subject_programs set effective_to=current_date');
  assert.equal((await workspace(13)).programmes.length,2);
  await roll();
  // The synthetic next year is now current but its teaching window is in the future.
  assert.deepEqual((await workspace(13)).programmes,[]);
});

test('School Admin choices come from one tenant and identify duplicate names by placement and person',async()=>{
  const first=await workspace(11),other=await workspace(12,2);
  assert.equal(first.schoolName,'School one');
  assert.equal(first.activePlan,null);
  assert.deepEqual(first.grades,[{id:id(41),grade:7},{id:id(42),grade:8}]);
  assert.deepEqual(first.subjects,[{id:id(51),name:'Alpha'},{id:id(52),name:'Beta'}]);
  assert.deepEqual(first.groups.map(g=>g.id),[61,63,62,64].map(id));
  assert.deepEqual(first.groups[2],{id:id(62),yearId:id(32),gradeId:id(42),grade:8,designation:'A',sourceClassId:id(61)});
  assert.equal(first.groups[1].sourceClassId,null);
  assert.deepEqual(first.students,[16,17,18].map(n=>({id:id(n),name:'Synthetic',placementId:id(n+55),groupId:id(61)})));
  assert.deepEqual(other.students,[{id:id(19),name:'Synthetic',placementId:id(74),groupId:id(65)}]);
  assert.deepEqual(other.groups.map(g=>g.id),[id(65),id(66)]);
  const [{starts,ends}] = await query('select (current_date+265)::text as starts,(current_date+629)::text as ends');
  assert.deepEqual(first.drafts,[{id:id(32),label:'Next',startsOn:starts,endsOn:ends}]);
  await query("update institutional_memberships set status='ended' where id=$1",[id(26)]);
  await query('update private.school_placements set ended_at=now() where id=$1',[id(72)]);
  assert.deepEqual((await workspace(11)).students.map(p=>p.id),[id(18)]);
});

test('confirmed and staged plans can resume with exact counts while previews and withdrawn plans stay hidden',async()=>{
  const {planId,revision}=await preview();
  assert.equal((await workspace(11)).activePlan,null);
  await call('confirm_progression',11,[planId,revision,true]);
  const expected={planId,revision,yearId:id(32),status:'confirmed',total:3,processed:0,preserveUnfinished:true};
  assert.deepEqual((await workspace(11)).activePlan,expected);
  assert.equal((await workspace(12,2)).activePlan,null);
  for(const key of [901,901]) {
    await call('stage_progression',11,[planId,id(key),2]);
    assert.deepEqual((await workspace(11)).activePlan,{...expected,processed:2});
  }
  await call('stage_progression',11,[planId,id(902),2]);
  assert.deepEqual((await workspace(11)).activePlan,{...expected,status:'staged',processed:3});
  await call('withdraw_progression',11,[planId]);
  assert.equal((await workspace(11)).activePlan,null);
});

test('closed history selectors match actual own-year access after activation and membership replacement',async()=>{
  await call('create_subject_classroom',13,[id(31),id(81),'A']);
  await roll();
  for(const actor of [11,13,16,17]) {
    const data=await workspace(actor);
    assert.deepEqual(data.history,[{id:id(31),label:'Current'}]);
    assert.equal(data.context.yearId,id(32));
    assert.equal((await context(actor,data.history[0].id)).readOnly,true);
  }
  const admin=await workspace(11);
  assert.equal(admin.activePlan,null);
  assert.deepEqual(admin.drafts,[]);
  assert.equal(admin.groups.every(g=>g.yearId===id(32)),true);
  assert.deepEqual(admin.students.map(s=>s.id),[id(16),id(18)]);
  assert.deepEqual((await workspace(14)).history,[]);
  assert.deepEqual((await workspace(12,2)).history,[]);
  await denied(()=>context(14,id(31)));
  await query("update institutional_memberships set status='ended' where id=$1",[id(26)]);
  await query(`insert into institutional_memberships(school_id,person_id,role,status,valid_from)
    values($1,$2,'student','active',now())`,[id(1),id(16)]);
  assert.deepEqual((await workspace(16)).history,[]);
  await denied(()=>context(16,id(31)));
});
