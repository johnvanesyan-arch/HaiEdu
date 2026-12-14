import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {id,database} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
let db;
before(async()=>{
  db=await database();
  await db.exec(candidate('02-progression')+classroomSQL+candidate('04-enrollment')+candidate('09-worker'));
});
after(async()=>db?.close());
beforeEach(async()=>db.exec('begin'));
afterEach(async()=>db.exec('rollback'));
const install=()=>db.exec(candidate('13-claim-closure').replace(/^begin;$/m,'').replace(/^commit;$/m,''));
const rows=async(text,...args)=>(await db.query(text,args)).rows;
const scalar=async(expr,...args)=>(await rows('select '+expr+' as value',...args))[0].value;
const create=(actor,school=1,year=31)=>scalar(
  "service_create_subject_classroom_185($1,$2,$3,$4,$5,'A')",...[actor,actor+100,school,year,81].map(id));
const admin=[id(11),id(111),id(1)];
const review=caseId=>scalar('service_review_teaching_claim_185($1,$2,$3,$4)',...admin,caseId);
const resolve=preview=>scalar("service_resolve_teaching_claim_185($1,$2,$3,$4,$5,'handover','Reviewed')",
  ...admin,preview.caseId,preview.revision);
const open=()=>scalar("service_list_teaching_claims_185($1,$2,$3,'open')",...admin);
const work=()=>scalar('service_run_year_enrollment_185(50)');
const flush=()=>db.exec('set constraints all immediate;set constraints all deferred');
async function disputed(){
  await create(13);
  const {caseId}=await create(14);
  const preview=await review(caseId);
  assert.equal(preview.status,'open');
  return preview;
}
async function denied(callback,pattern){
  await db.exec('savepoint denied');
  try{await assert.rejects(callback,pattern);}
  finally{await db.exec('rollback to denied;release denied');}
}
async function assertClosed(preview){
  assert.deepEqual(await open(),[]);
  const closed=await review(preview.caseId);
  assert.equal(closed.status,'superseded');
  assert.equal(closed.revision,null);
  assert.equal(closed.impact,null);
  const events=closed.history.filter(e=>e.event==='teaching_claim_superseded');
  assert.equal(events.length,1);
  assert.equal(events[0].actorId,null);
  assert.equal(events[0].details.source,'lifecycle');
  assert.equal(events[0].details.assignmentId,preview.assignmentId);
  assert.equal(events[0].details.cause,'eligibility_ended');
  assert.equal(events[0].details.reason,undefined);
  await denied(()=>resolve(preview),/teaching_claim_changed/);
}

test('activation closes the old inbox, and both closure and audit roll back with the switch',async()=>{
  await install();
  const preview=await disputed();
  const {planId,revision}=await scalar("service_preview_progression_185($1,$2,$3,$4,'[]')",...admin,id(32));
  await scalar('service_confirm_progression_185($1,$2,$3,$4,$5,false)',...admin,planId,revision);
  await scalar('service_stage_progression_185($1,$2,$3,$4,$5,100)',...admin,planId,id(1000));
  const activate=()=>scalar('service_activate_progression_185($1,$2,$3,$4,$5)',...admin,planId,revision);
  await db.exec('savepoint switch');
  await activate();
  await flush();
  await assertClosed(preview);
  await db.exec('rollback to switch;release switch');
  assert.deepEqual(await review(preview.caseId),preview);
  await activate();
  await activate();
  await flush();
  await assertClosed(preview);
  assert.equal((await work()).status,'idle');
});

for(const [description,query,n] of [
  ['requester departure',"update institutional_memberships set status='ended' where id=$1",24],
  ['incumbent departure',"update institutional_memberships set status='ended' where id=$1",23],
  ['requester suspension',"update profiles set account_status='suspended' where id=$1",14],
  ['incumbent suspension',"update profiles set account_status='suspended' where id=$1",13],
  ['incumbent authorization withdrawn',"update teacher_subject_authorizations set status='revoked' where id=$1",91],
  ['closed assignment',"update teacher_assignments set status='ended' where teacher_membership_id=$1",23],
  ['closed classroom',"update classes set is_active=false where teacher_id=$1",13],
  ['disabled school',"update private.school_year_context set enabled=false where school_id=$1",1],
])test('automatic claim closure after '+description,async()=>{
  await install();
  const preview=await disputed();
  await rows(query,id(n));
  await flush();
  if(description==='disabled school'){
    await denied(()=>review(preview.caseId),/teaching_claim_unavailable/);
    await rows('update private.school_year_context set enabled=true where school_id=$1',id(1));
  }
  await assertClosed(preview);
});

test('the existing grant controls only its own subject and reauthorization creates a fresh case',async()=>{
  await install();
  const preview=await disputed();
  await scalar('service_approve_placement_subject_185($1,$2,$3,$4,$5)',...admin,id(71),id(51));
  assert.equal((await work()).enrolled,0);
  assert.equal(await scalar('(select reason from private.placement_subject_intents)'),'teaching_claim_open');
  assert.equal((await work()).status,'idle');
  await rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(92));
  assert.deepEqual(await review(preview.caseId),preview);
  await rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(93));
  await assertClosed(preview);
  assert.equal((await work()).enrolled,1);
  await flush();
  await rows("update teacher_subject_authorizations set status='active' where id=$1",id(93));
  const next=await create(14);
  assert.notEqual(next.caseId,preview.caseId);
  assert.deepEqual(await create(14),next);
  assert.equal((await open()).length,1);
  assert.equal((await review(next.caseId)).status,'open');
  assert.equal((await review(preview.caseId)).status,'superseded');
});

test('a scheduled deadline closes an expired claim even without a new update',async()=>{
  await install();
  const preview=await disputed();
  await rows("update teacher_subject_authorizations set valid_to=clock_timestamp()+interval '1 second' where id=$1",id(93));
  assert.equal((await open()).length,1);
  await rows('select pg_sleep(1.05)');
  const result=await work();
  assert.deepEqual(result,{status:'processed',checked:0,enrolled:0,pending:true});
  await assertClosed(preview);
  assert.equal((await work()).pending,false);
  assert.equal((await work()).status,'idle');
});

test('the system never supersedes a human handover or attributes an automated closure to the administrator',async()=>{
  await install();
  const preview=await disputed();
  const receipt=await resolve(preview);
  await flush();
  assert.deepEqual(await resolve(preview),receipt);
  await rows("update institutional_memberships set status='ended' where id=$1",id(23));
  const closed=await review(preview.caseId);
  assert.equal(closed.status,'handover');
  assert.equal(closed.history.some(e=>e.event==='teaching_claim_superseded'),false);
  assert.equal(closed.history.find(e=>e.event==='teaching_claim_resolved').actorId,id(11));
  await denied(()=>rows("insert into private.progression_audit(school_id,event) values($1,'activate')",id(1)),/progression_event_actor_185/);
  await denied(()=>rows('update private.teaching_claims set decided_by=null where id=$1',preview.caseId),/teaching_claim_actor_185/);
});

test('installer retires preexisting stale claims and helper functions remain inaccessible to API roles',async()=>{
  const preview=await disputed();
  await rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(93));
  await install();
  await assertClosed(preview);
  for(const role of ['service_role','anon','authenticated']){
    await db.exec('set local role '+role);
    await denied(()=>scalar('private.recheck_claim_185($1)',preview.caseId),/permission denied/);
    await denied(()=>scalar('private.expire_one_claim_185()'),/permission denied/);
    await db.exec('reset role');
  }
});

test('audit failure cancels the revocation and supersession together',async()=>{
  await install();
  const preview=await disputed();
  await db.exec("alter table private.progression_audit add constraint stop_audit check(event<>'teaching_claim_superseded')");
  await denied(()=>rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(93)),/stop_audit/);
  assert.deepEqual(await review(preview.caseId),preview);
});

test('identical subject and class labels at another school do not inherit claim closure',async()=>{
  await install();
  const first=await disputed();
  await rows('insert into auth.users(id) values ($1)',id(20));
  await rows("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal2')",id(120),id(20));
  await rows("insert into profiles(id,role,account_status,display_name) values ($1,'teacher','active','Synthetic')",id(20));
  await rows(`insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values ($1,$2,$3,'teacher',now()-interval '1 year','active',$4)`,id(30),id(2),id(20),id(12));
  await rows(`insert into teacher_subject_authorizations(id,school_id,teacher_membership_id,subject_id,valid_from,created_by)
    values ($1,$2,$3,$4,now()-interval '1 month',$5)`,id(95),id(2),id(30),id(51),id(12));
  await create(15,2,33);
  const {caseId}=await create(20,2,33);
  const second=()=>scalar('service_review_teaching_claim_185($1,$2,$3,$4)',id(12),id(112),id(2),caseId);
  const before=await second();
  assert.equal(before.status,'open');
  await rows("update teacher_subject_authorizations set status='revoked' where id=$1",id(93));
  await assertClosed(first);
  assert.deepEqual(await second(),before);
  await denied(()=>review(caseId),/teaching_claim_unavailable/);
});
