import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {transitionSQL} from './fixtures/year-transitions-db.mjs';
let db;
before(async()=>{
  db=new PGlite({extensions:{btree_gist,pgcrypto}});
  await db.exec(transitionSQL);
});
after(async()=>db?.close());
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));
const rows=async(sql,...args)=>(await db.query(sql,args)).rows;
const call=async(name,...args)=>
  (await rows('select public.service_'+name+'_185('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',...args))[0].v;
const auth=(actor,school=actor===12||actor===19||actor===15?2:1)=>[id(actor),id(actor+100),id(school)];
const directory=(actor=11)=>call('transition_directory',...auth(actor));
const preview=(membership=27,code=null)=>call('preview_departure',...auth(11),id(membership),code);
const confirm=(p,n=901)=>call('confirm_departure',...auth(11),p.membershipId,p.destination,p.revision,id(n));
const offer=async(member=27,n=901)=>confirm(await preview(member,'TWO'),n);
const review=(caseId,group=65)=>call('preview_transfer',...auth(12),caseId,id(group));
const accept=(r,n=902)=>call('accept_transfer',...auth(12),r.caseId,r.groupId,r.revision,id(n));
const cancel=(caseId,actor=12,n=903)=>call('cancel_transfer',...auth(actor),caseId,id(n));
const workspace=(actor,school)=>call('year_workspace',...auth(actor,school));
const create=actor=>call('create_subject_classroom',...auth(actor),id(31),id(81),'A');
const worker=()=>call('reconcile_placement_subjects',id(1),id(31),id(61),id(51),50);
const flush=()=>db.exec('set constraints all immediate; set constraints all deferred;');
async function rejects(op,pattern) {
  await db.exec('savepoint denial');
  try {await assert.rejects(op,pattern);}
  finally {await db.exec('rollback to denial; release denial');}
}

test('a verified pair of schools moves the existing learner on acceptance only, with no copied subjects',async()=>{
  await db.exec('set local role service_role');
  const p=await preview(27,'TWO');
  assert.equal(p.blocked,false);
  assert.equal(p.placements,1);
  const receipt=await confirm(p);
  assert.deepEqual(await confirm(p),receipt);
  assert.equal(receipt.status,'offered');
  assert.equal((await workspace(17,1)).context.summary.grade,7);
  await rejects(()=>workspace(17,2),/year_unavailable/);
  const incoming=(await directory(12)).incoming;
  assert.equal(incoming.length,1);
  assert.deepEqual(Object.keys(incoming[0]).sort(),['caseId','expiresAt','schoolCode']);
  assert.equal(incoming[0].schoolCode,'ONE');
  assert.equal((await directory()).outgoing[0].membershipId,id(27));
  const r=await review(receipt.caseId);
  assert.deepEqual(Object.keys(r).sort(),['caseId','groupId','revision','schoolCode']);
  const success=await accept(r);
  assert.deepEqual(await accept(r),success);
  assert.deepEqual(success,{status:'accepted',caseId:receipt.caseId});
  await flush();
  await rejects(()=>workspace(17,1),/year_unavailable/);
  const student=(await workspace(17,2)).context;
  assert.equal(student.yearId,id(33));
  assert.equal(student.summary.designation,'A');
  assert.deepEqual(student.summary.subjects,[]);
  assert.equal((await directory(12)).members.filter(m=>m.studentId===id(17)).length,1);
  assert.equal((await directory()).members.some(m=>m.studentId===id(17)),false);
  await db.exec('reset role');
  assert.deepEqual(await rows(`select a.valid_to=b.valid_from as exact,a.end_reason,b.school_id
    from institutional_memberships a join institutional_memberships b on b.person_id=a.person_id
    where a.id=$1 and b.status='active'`,id(27)),[{exact:true,end_reason:'transfer',school_id:id(2)}]);
  assert.deepEqual(await rows('select count(*)::int n from profiles'),[{n:9}]);
  assert.deepEqual(await rows('select count(*)::int n from auth.users'),[{n:9}]);
  assert.deepEqual(await rows('select event from private.progression_audit order by created_at'),
    ['transfer_offered','membership_departure','transfer_received'].map(event=>({event})));
});

test('authority, session, tenant and reviewed action boundaries apply even on receipt replay',async()=>{
  for(const role of ['anon','authenticated']){
    await db.exec('set local role '+role);
    await rejects(()=>directory(),/permission denied/);
    await db.exec('reset role');
  }
  await db.exec('set local role service_role');
  for(const name of ['school_transfers_185','departures_185','transition_receipts_185']){
    await rejects(()=>rows('select * from private.'+name),/permission denied/);
  }
  await rejects(()=>call('preview_departure',...auth(12),id(27),null),/transition_unavailable/);
  await rejects(()=>preview(21),/transition_unavailable/);
  await rejects(()=>preview(23,'TWO'),/transition_invalid/);
  await rejects(()=>preview(27,'ONE'),/transition_invalid/);
  await rejects(()=>preview(27,'two'),/transition_invalid/);
  await rejects(()=>preview(27,'MISSING'),/transition_unavailable/);
  await rejects(()=>directory(17),/teaching_claim_unavailable/);
  await rejects(()=>directory(13),/teaching_claim_unavailable/);
  await rejects(()=>call('transition_directory',id(11),id(112),id(1)),/year_actor_unavailable/);
  const p=await preview(27,'TWO');
  await rejects(()=>confirm({...p,destination:null}),/transition_changed/);
  await rejects(()=>confirm({...p,membershipId:id(26)}),/transition_changed/);
  const q=await confirm(p);
  await rejects(()=>confirm({...p,destination:null}),/transition_conflict/);
  await rejects(()=>confirm(p,902),/transition_conflict/);
  await rejects(()=>review(q.caseId,61),/transition_unavailable/);
  await rejects(()=>call('preview_transfer',...auth(11),q.caseId,id(61)),/transition_unavailable/);
  await db.exec('reset role');
  await db.query("update auth.sessions set aal='aal1' where id=$1",[id(111)]);
  await rejects(()=>confirm(p),/year_actor_unavailable/);
});

test('school offboarding ends only the learner enrollment, invitation and placements while preserving completed evidence',async()=>{
  const room=await create(13);
  await call('approve_placement_subject',...auth(11),id(71),id(51));
  await call('approve_placement_subject',...auth(11),id(72),id(51));
  await call('approve_placement_subject',...auth(11),id(72),id(52));
  assert.equal((await worker()).enrolled,2);
  await flush();
  await db.query(`insert into institutional_invitations(school_id,academic_year_id,class_id,teacher_assignment_id,
    subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at)
    values ($1,$2,$3,$4,$5,$6,'student',repeat('c',64),$7,now()+interval '1 day')`,
    [id(1),id(31),room.classId,room.assignmentId,id(81),id(17),id(13)]);
  const p=await preview();
  assert.deepEqual([p.enrollments,p.placements,p.invitations],[1,1,1]);
  const start=()=>rows(`insert into learning_sessions(id,school_id,student_id,academic_year_id,class_id,status)
    values($1,$2,$3,$4,$5,'active')`,id(660),id(1),id(17),id(31),room.classId);
  await start();
  await rejects(()=>confirm(p),/transition_changed/);
  const busy=await preview();
  assert.equal(busy.unfinished,1);assert.equal(busy.blocked,true);
  await rejects(()=>confirm(busy),/transition_blocked/);
  await db.exec("update learning_sessions set status='completed'");
  const before=await rows('select * from learning_sessions');
  const reviewed=await preview();
  const result=await confirm(reviewed);
  assert.deepEqual(result,{status:'ended',caseId:null});
  assert.deepEqual(await confirm(reviewed),result);
  await flush();
  assert.deepEqual(await rows("select student_id from institutional_class_enrollments where status='active'"),[{student_id:id(16)}]);
  assert.deepEqual(await rows("select placement_id from private.placement_subject_intents where status<>'ended'"),[{placement_id:id(71)}]);
  assert.deepEqual(await rows("select id from private.current_school_placements_185 where school_id=$1 order by id",id(1)),[{id:id(71)},{id:id(73)}]);
  assert.deepEqual(await rows("select count(*)::int n from institutional_invitations where revoked_at is not null"),[{n:1}]);
  await rejects(()=>workspace(17,1),/year_unavailable/);
  await rejects(()=>db.exec("update learning_sessions set status='active'"),/transition_unavailable/);
  await rejects(()=>db.query("update institutional_memberships set status='active',valid_to=null where id=$1",[id(27)]),/transition_changed/);
  assert.deepEqual(await rows('select * from learning_sessions'),before);
  assert.equal((await worker()).enrolled,0);
});

test('live teacher responsibility requires handover and preserves the new teacher’s roster and creator',async()=>{
  const room=await create(13);
  await call('approve_placement_subject',...auth(11),id(71),id(51));
  await worker();await flush();
  const stale=await preview(23);
  assert.equal(stale.blocked,true);
  assert.equal(stale.assignments,1);
  await rejects(()=>confirm(stale),/transition_blocked/);
  await rejects(()=>db.query("update institutional_memberships set status='archived' where id=$1",[id(23)]),/transition_blocked/);
  const {caseId}=await create(14);
  const {revision}=await call('review_teaching_claim',...auth(11),caseId);
  await call('resolve_teaching_claim',...auth(11),caseId,revision,'handover','Reviewed transfer');
  await flush();
  await rejects(()=>confirm(stale),/transition_changed/);
  const replacement=await preview(24);
  assert.equal(replacement.blocked,true);
  await rejects(()=>confirm(replacement),/transition_blocked/);
  const next=await preview(23);
  assert.equal(next.blocked,false);
  assert.equal(next.grants,2);
  await confirm(next);
  await flush();
  assert.deepEqual(await rows("select creator_id,current_teacher_id from private.subject_classrooms where class_id=$1",room.classId),
    [{creator_id:id(13),current_teacher_id:id(14)}]);
  assert.deepEqual(await rows("select id from teacher_subject_authorizations where status='active' order by id"),[{id:id(93)},{id:id(94)}]);
  assert.equal((await workspace(14)).context.summary.classes[0].classId,room.classId);
  assert.equal((await workspace(16)).context.summary.subjects[0].state,'enrolled');
});

test('either administrator can cancel and the receiving school cannot resurrect expired, cancelled or stale approvals',async()=>{
  for(const actor of [11,12]){
    const {caseId}=await offer(27,1000+actor);
    const r=await review(caseId);
    const cancelled=await cancel(caseId,actor,2000+actor);
    assert.equal(cancelled.status,'cancelled');
    assert.deepEqual(await cancel(caseId,actor,2000+actor),cancelled);
    await rejects(()=>accept(r),/transition_unavailable/);
  }
  const {caseId}=await offer();
  const r=await review(caseId);
  for(const [change,pattern] of [
    ["update private.school_transfers_185 set expires_at=clock_timestamp()",/transition_unavailable/],
    ["update private.school_year_context set revision=revision+1",/transition_changed/],
    ["update private.school_classes set designation='B' where id='"+id(65)+"'",/transition_changed/],
    ["update profiles set account_status='suspended' where id='"+id(11)+"'",/transition_changed/],
    ["update profiles set account_status='suspended' where id='"+id(17)+"'",/transition_changed/],
    ["update institutional_memberships set status='ended' where id='"+id(21)+"'",/transition_changed/],
  ]){
    await db.exec('savepoint change;'+change);
    await rejects(()=>accept(r),pattern);
    await db.exec('rollback to change;release change');
    assert.equal((await workspace(17,1)).context.schoolId,id(1));
  }
  assert.equal((await directory()).outgoing.length,1);
});

test('a failed destination write is atomic and a retry preserves a suspended learner without inventing access',async()=>{
  const roster=(await directory()).members;
  assert.equal(roster.find(m=>m.studentId===id(18)).recoveryEligible,false);
  assert.equal(roster.find(m=>m.studentId===id(17)).recoveryEligible,true);
  assert.equal((await preview(28)).blocked,false);
  const {caseId}=await offer(28);
  const r=await review(caseId);
  await db.exec(`create function private.reject_test_placement() returns trigger language plpgsql as $$
    begin raise exception 'intentional_failure'; end $$;
    create trigger test_failure before insert on private.school_placements
      for each row execute function private.reject_test_placement();`);
  await rejects(()=>accept(r),/intentional_failure/);
  assert.equal((await directory()).outgoing.length,1);
  assert.deepEqual(await rows("select school_id from institutional_memberships where person_id=$1 and status='active'",id(18)),[{school_id:id(1)}]);
  await db.exec('drop trigger test_failure on private.school_placements');
  await accept(r);await flush();
  assert.deepEqual(await rows("select school_id from institutional_memberships where person_id=$1 and status='active'",id(18)),[{school_id:id(2)}]);
  assert.deepEqual(await rows("select account_status from profiles where id=$1",id(18)),[{account_status:'suspended'}]);
  await rejects(()=>workspace(18,2),/year_actor_unavailable/);
});

test('pending progression and overlapping membership stop a departure until reconciliation',async()=>{
  const {planId,revision}=await call('preview_progression',...auth(11),id(32),JSON.stringify([]));
  await call('confirm_progression',...auth(11),planId,revision,false);
  const p=await preview(27,'TWO');
  assert.equal(p.blocked,true);
  await rejects(()=>confirm(p),/transition_blocked/);
  await call('withdraw_progression',...auth(11),planId);
  const {caseId}=await offer();
  const r=await review(caseId);
  await rejects(()=>db.query(`insert into institutional_memberships(school_id,person_id,role,valid_from,status,created_by)
    values($1,$2,'student',now(),'active',$3)`,[id(2),id(17),id(12)]),/transition_conflict/);
  await db.query(`insert into institutional_memberships(school_id,person_id,role,valid_from,status,created_by)
    values($1,$2,'student',now(),'pending',$3)`,[id(2),id(17),id(12)]);
  await rejects(()=>accept(r),/transition_conflict/);
  await rejects(()=>db.query("update institutional_memberships set status='ended' where id=$1",[id(27)]),/transition_blocked/);
});

test('a fresh two-party return creates a new placement without restoring old memberships or stale invitations',async()=>{
  const room=await create(13);
  const outgoing=await offer();
  await accept(await review(outgoing.caseId));await flush();
  await rejects(()=>db.query(`insert into institutional_invitations(school_id,academic_year_id,class_id,teacher_assignment_id,
    subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at)
    values ($1,$2,$3,$4,$5,$6,'student',repeat('e',64),$7,now()+interval '1 day')`,
    [id(1),id(31),room.classId,room.assignmentId,id(81),id(17),id(13)]),/transition_unavailable/);
  const current=(await directory(12)).members.find(m=>m.studentId===id(17));
  const p=await call('preview_departure',...auth(12),current.membershipId,'ONE');
  const {caseId}=await call('confirm_departure',...auth(12),current.membershipId,'ONE',p.revision,id(910));
  const r=await call('preview_transfer',...auth(11),caseId,id(61));
  await call('accept_transfer',...auth(11),caseId,id(61),r.revision,id(911));
  await flush();
  const student17=(await directory()).members.filter(m=>m.studentId===id(17));
  assert.equal(student17.length,1);
  assert.notEqual(student17[0].membershipId,id(27));
  assert.equal((await workspace(17,1)).context.summary.subjects.length,0);
  assert.deepEqual(await rows("select count(*)::int n from institutional_memberships where person_id=$1 and status='ended'",id(17)),[{n:2}]);
});

test('teacher withdrawal cancels pending provisioning, invitations and unused join codes in that school only',async()=>{
  // Archive an empty class first. A live classroom requires handover instead.
  const room=await create(13);
  await db.query('update classes set is_active=false where id=$1',[room.classId]);
  await db.query(`insert into institutional_join_codes(school_id,academic_year_id,class_id,teacher_assignment_id,
      subject_program_id,code_digest,issued_by,expires_at)
      values($1,$2,$3,$4,$5,repeat('d',64),$6,now()+interval '1 day')`,
    [id(1),id(31),room.classId,room.assignmentId,id(81),id(13)]);
  await db.query(`insert into institutional_invitations(school_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at)
      values($1,$2,'teacher',repeat('c',64),$3,now()+interval '1 day')`,[id(1),id(13),id(11)]);
  const issue=()=>db.query(`insert into staff_account_provisioning(recipient_id,issued_by,kind,school_id,subject_id,expires_at)
      values($1,$2,'teacher',$3,$4,now()+interval '1 day')`,[id(13),id(11),id(1),id(51)]);
  await issue();
  const p=await preview(23);
  assert.deepEqual([p.blocked,p.invitations,p.joinCodes,p.grants],[false,2,1,2]);
  await confirm(p);await flush();
  for(const table of ['institutional_invitations','institutional_join_codes','staff_account_provisioning']){
    assert.deepEqual(await rows('select count(*)::int n from '+table+' where revoked_at is not null'),[{n:1}]);
  }
  await rejects(issue,/transition_unavailable/);
});
