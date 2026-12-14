import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {id,database} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';
import {runYearWorker,scheduleYearWorker} from '../supabase/releases/sprint-18-5/year-worker.mjs';

const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
let db;
before(async()=>{
  db=await database();
  await db.exec(candidate('02-progression')+classroomSQL+candidate('04-enrollment'));
});
after(async()=>db?.close());
beforeEach(async()=>db.exec('begin'));
afterEach(async()=>db.exec('rollback'));
// Install the actual candidate within each test's rollback boundary.
const install=()=>db.exec(candidate('09-worker').replace(/^begin;$/m,'').replace(/^commit;$/m,''));
const rows=async(text,...args)=>(await db.query(text,args)).rows;
const scalar=async(expr,...args)=>(await rows('select '+expr+' as value',...args))[0].value;
const approve=(placement=71,subject=51,school=1)=>scalar(
  'service_approve_placement_subject_185($1,$2,$3,$4,$5)',...[school+10,school+110,school,placement,subject].map(id));
const create=(programme=81,school=1,teacher=school===1?13:15,year=school===1?31:33)=>scalar(
  "service_create_subject_classroom_185($1,$2,$3,$4,$5,'A')",...[teacher,teacher+100,school,year,programme].map(id));
const tick=(limit=50)=>scalar('service_run_year_enrollment_185($1)',limit);
const counts=()=>scalar("(select count(*)::int from institutional_class_enrollments where status='active')");
const reason=placement=>scalar('(select reason from private.placement_subject_intents where placement_id=$1)',id(placement));
const checkCommit=()=>db.exec('set constraints all immediate;set constraints all deferred;');
const makeDue=()=>db.exec("update private.year_enrollment_queue_185 set due_at=clock_timestamp() where due_at is not null");
const idle={status:'idle',checked:0,enrolled:0,pending:false};
const delivered={status:'processed',checked:1,enrolled:1,pending:false};
const blocked={status:'processed',checked:1,enrolled:0,pending:true};
async function denied(callback,pattern=/permission denied/){
  await db.exec('savepoint deny');
  try { await assert.rejects(callback,pattern); }
  finally { await db.exec('rollback to deny;release deny'); }
}
async function rpc(name,args) {
  assert.equal(name,'service_run_year_enrollment_185');
  assert.deepEqual(Object.keys(args),['p_limit']);
  await db.exec('set local role service_role');
  const data=await tick(args.p_limit);
  await checkCommit();
  await db.exec('reset role');
  return {data};
}

test('the worker only consumes recorded decisions, accepts a bounded count and returns no identities',async()=>{
  await install();
  for(const n of [0,101,null])await denied(()=>tick(n),/enrollment_limit_invalid/);
  for(const role of ['anon','authenticated','service_role']){
    await db.exec('set local role '+role);
    if(role!=='service_role')await denied(()=>tick());
    await denied(()=>rows('select * from private.year_enrollment_queue_185'));
    await db.exec('reset role');
  }
  await create();
  assert.deepEqual(await tick(),{status:'processed',checked:0,enrolled:0,pending:false});
  assert.equal(await scalar('(select pending from private.classroom_reconciliation)'),false);
  await rows('insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id) values ($1,$2,$3,$4)',
    ...[1,31,71,51].map(id));
  assert.deepEqual((await rpc('service_run_year_enrollment_185',{p_limit:10})).data,blocked);
  assert.equal(await reason(71),'authorization_missing');
  assert.equal(await counts(),0);
});

test('installation discovers both pre-existing classroom and pre-classroom work, then new rooms wake sleepers',async()=>{
  await create();
  await approve();
  await approve(72,52);
  await install();
  assert.deepEqual(await runYearWorker(rpc),{status:'idle',batches:2,checked:2,enrolled:1,retries:0});
  assert.equal(await reason(72),'classroom_missing');
  assert.equal(await scalar("(select due_at>clock_timestamp()+interval '4 minutes' from private.year_enrollment_queue_185 where subject_id=$1)",id(52)),true);
  assert.deepEqual(await tick(),idle);
  await create(82);
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  assert.equal(await counts(),2);
  assert.deepEqual(await tick(),idle);
});

test('a bounded pass resumes at the next grant, parks suspended learners and takes a late approval once',async()=>{
  await install();
  await create();
  await approve(71);
  await approve(73);
  assert.equal((await runYearWorker(rpc,{maxBatches:1,limit:1})).status,'bounded');
  const next=await runYearWorker(rpc,{limit:1});
  assert.equal(next.batches,1);
  assert.equal(next.checked,1);
  assert.equal(await reason(73),'student_unavailable');
  assert.equal(await counts(),1);
  assert.deepEqual(await tick(),idle);
  await approve(72);
  await approve(72);
  assert.equal((await tick(1)).enrolled,1);
  assert.deepEqual(await tick(),blocked);
  assert.deepEqual(await tick(),idle);
  assert.equal(await counts(),2);
  await rows("update profiles set account_status='active' where id=$1",id(18));
  await makeDue();
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  assert.equal(await counts(),3);
  assert.equal(await scalar("(select count(*)::int from private.progression_audit where event='subject_enrolled')"),3);
});

test('classroom creation midway through a sweep rechecks students already marked waiting',async()=>{
  await install();
  await approve(71);
  await approve(72);
  assert.deepEqual(await tick(1),blocked);
  await create();
  assert.deepEqual(await runYearWorker(rpc,{limit:1}),{status:'idle',batches:2,checked:2,enrolled:2,retries:0});
  assert.equal(await counts(),2);
  assert.deepEqual(await tick(),idle);
});

test('an unpublished programme and a revoked teacher grant stay pending until eligible',async()=>{
  await install();
  await create();
  await approve();
  await rows("update public.curriculum_releases set status='retired' where id=$1",id(381));
  assert.deepEqual(await tick(),blocked);
  assert.equal(await reason(71),'programme_unpublished');
  await rows("update public.curriculum_releases set status='production' where id=$1",id(381));
  await rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(91));
  await makeDue();
  assert.deepEqual(await tick(),blocked);
  assert.equal(await reason(71),'teacher_unavailable');
  await rows("update teacher_subject_authorizations set status='active' where id=$1",id(91));
  await makeDue();
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  await rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(91));
  await checkCommit();
  await makeDue();
  assert.deepEqual(await tick(),idle);
  assert.equal(await counts(),0);
});

test('a confirmed claim decision wakes waiting students without waiting for the next sweep',async()=>{
  await install();
  await create();
  await approve();
  const {caseId}=await create(81,1,14);
  assert.deepEqual(await tick(),blocked);
  assert.equal(await reason(71),'teaching_claim_open');
  assert.deepEqual(await tick(),idle);
  const admin=[id(11),id(111),id(1),caseId];
  const {revision}=await scalar('service_review_teaching_claim_185($1,$2,$3,$4)',...admin);
  await scalar("service_resolve_teaching_claim_185($1,$2,$3,$4,$5,'retain','Reviewed')",...admin,revision);
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  assert.equal(await counts(),1);
});

test('the worker ignores staged and disabled years, then delivers the activated subject exactly once',async()=>{
  await install();
  await rows("update academic_years set ends_on=current_date-1 where id=$1",id(31));
  await rows('update academic_years set starts_on=current_date where id=$1',id(32));
  const admin=[id(11),id(111),id(1)];
  const choices=JSON.stringify([{placementId:id(71),subjectIds:[id(51)]}]);
  const {planId,revision}=await scalar('service_preview_progression_185($1,$2,$3,$4,$5)',...admin,id(32),choices);
  await scalar('service_confirm_progression_185($1,$2,$3,$4,$5,false)',...admin,planId,revision);
  await scalar('service_stage_progression_185($1,$2,$3,$4,$5,100)',...admin,planId,id(1000));
  await create(81,2);
  await approve(74,51,2);
  await rows('update private.school_year_context set enabled=false where school_id=$1',id(2));
  assert.deepEqual(await tick(),idle);
  await scalar('service_activate_progression_185($1,$2,$3,$4,$5)',...admin,planId,revision);
  assert.deepEqual(await tick(),blocked);
  await create(83,1,13,32);
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  assert.deepEqual(await rows('select school_id,academic_year_id,student_id from institutional_class_enrollments'),
    [{school_id:id(1),academic_year_id:id(32),student_id:id(16)}]);
  await rows("update academic_years set status='closed' where id=$1",id(32));
  await checkCommit();
  assert.equal(await counts(),0);
  assert.deepEqual(await tick(),idle);
});

test('a failed batch rolls back delivery and audit together, defers the bad scope and lets another school finish',async()=>{
  await install();
  await create();
  await approve();
  await create(81,2);
  await approve(74,51,2);
  await db.exec(`create function private.synthetic_failure() returns trigger language plpgsql as $$
    begin if new.school_id='${id(1)}' and new.event='subject_enrolled' then raise exception 'synthetic'; end if;
    return new; end $$;
    create trigger fail after insert on private.progression_audit for each row execute function private.synthetic_failure();`);
  assert.deepEqual(await runYearWorker(rpc),{status:'idle',batches:2,checked:1,enrolled:1,retries:1});
  assert.deepEqual(await rows('select school_id from institutional_class_enrollments'),[{school_id:id(2)}]);
  assert.deepEqual(await rows("select school_id from private.progression_audit where event='subject_enrolled'"),[{school_id:id(2)}]);
  assert.equal(await scalar("(select failures from private.year_enrollment_queue_185 where school_id=$1)",id(1)),1);
  assert.deepEqual(await tick(),idle);
  await db.exec('drop trigger fail on private.progression_audit');
  await makeDue();
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  assert.equal(await counts(),2);
  assert.deepEqual(await tick(),idle);
});

test('a deferred validation error rolls back the queue cursor too',async()=>{
  await install();
  await create();
  await approve();
  await checkCommit();
  await denied(async()=>{
    assert.deepEqual(await tick(),delivered);
    await rows('delete from private.active_curriculum_release_units where unit_id=$1',id(281));
    await checkCommit();
  },/enrollment_commit_rejected/);
  assert.equal(await counts(),0);
  assert.deepEqual(await tick(),delivered);
  await checkCommit();
  assert.equal(await counts(),1);
});

test('a scheduled pass stops on an unknown result and rediscovers committed state on the next tick',async()=>{
  await install();
  await create();
  await approve();
  const controller=new AbortController(), emitted=[];
  let loseResponse=true;
  await scheduleYearWorker(async(...args)=>{
    const response=await rpc(...args);
    if(loseResponse){loseResponse=false;throw new Error('discard this private error');}
    return response;
  },{signal:controller.signal,intervalMs:1000,onTick:totals=>{
    emitted.push(totals);
    if(emitted.length===2)controller.abort();
  }});
  assert.deepEqual(emitted.map(t=>t.status),['uncertain','idle']);
  assert.equal(await counts(),1);
  assert.equal(await scalar("(select count(*)::int from private.progression_audit where event='subject_enrolled')"),1);
});

test('scheduler bounds, cancellation and invalid service replies stop additional requests',async()=>{
  for(const options of [{limit:0},{limit:101},{maxBatches:0},{maxBatches:21},{limit:1.1}])
    await assert.rejects(runYearWorker(assert.fail,options),/invalid_year_worker_bounds/);
  await assert.rejects(scheduleYearWorker(assert.fail,{signal:new AbortController().signal,intervalMs:0}),/invalid_year_worker_schedule/);
  for(const response of [{data:{...delivered,checked:101}},{data:{...idle,enrolled:1}},{error:{message:'private'}},null]){
    assert.deepEqual(await runYearWorker(()=>response),{status:'uncertain',checked:0,batches:0,enrolled:0,retries:0});
  }
  const controller=new AbortController();
  let calls=0;
  const result=await runYearWorker(()=>{calls++;controller.abort();return {data:delivered};},{signal:controller.signal});
  assert.equal(calls,1);
  assert.deepEqual(result,{status:'stopped',checked:1,enrolled:1,batches:1,retries:0});
});
