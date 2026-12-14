import test, {before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const enrollmentSQL = readFileSync('supabase/releases/sprint-18-5/04-enrollment.sql','utf8');
let db;
before(async () => {
  db = await database();
  await db.exec(readFileSync('supabase/releases/sprint-18-5/02-progression.sql','utf8') + classroomSQL + enrollmentSQL);
});
after(async () => db?.close());
beforeEach(async () => db.exec('begin'));
afterEach(async () => db.exec('rollback'));
const flush = () => db.exec('set constraints all immediate; set constraints all deferred;');
const rows = async (sql, ...args) => (await db.query(sql,args)).rows;
const value = async (sql, ...args) => (await rows('select '+sql+' as result',...args))[0].result;
const uuid = n => "'" + id(n) + "'";
const approve = (placement=71,subject=51,actor=11,school=1,session=actor+100) =>
  value('public.service_approve_placement_subject_185($1,$2,$3,$4,$5)',
    ...[actor,session,school,placement,subject].map(id));
const create = (teacher=13,program=81,year=31) =>
  value("public.service_create_subject_classroom_185($1,$2,$3,$4,$5,'A')",
    ...[teacher,teacher+100,1,year,program].map(id));
const run = ({school=1,year=31,group=61,subject=51,limit=50}={}) =>
  value('public.service_reconcile_placement_subjects_185($1,$2,$3,$4,$5)',
    ...[school,year,group,subject].map(id),limit);
const reason = intent => value('(select reason from private.placement_subject_intents where id=$1)',intent);
const active = () => value("(select count(*)::int from institutional_class_enrollments where status='active')");
async function rejects(action, expected) {
  await db.exec('savepoint denied');
  try { await assert.rejects(action,expected); }
  finally { await db.exec('rollback to denied;release denied'); }
}

test('only the exact school admin can approve a late grant, and only a service can consume recorded intentions',async()=>{
  await rejects(()=>approve(71,51,12),/teaching_claim_unavailable/);
  await rejects(()=>approve(71,51,13),/teaching_claim_unavailable/);
  await rejects(()=>approve(71,51,11,1,112),/year_actor_unavailable/);
  await rejects(()=>approve(74),/placement_approval_denied/);
  await rejects(()=>approve(71,51,12,2),/placement_approval_denied/);
  await rejects(()=>run({group:65}),/enrollment_scope_unavailable/);
  await rejects(()=>run({school:2}),/enrollment_scope_unavailable/);
  await rejects(()=>run({year:32,group:62}),/enrollment_scope_unavailable/);
  await rejects(()=>run({limit:101}),/enrollment_limit_invalid/);
  await rejects(()=>run({limit:0}),/enrollment_limit_invalid/);
  await db.exec('set local role authenticated');
  await rejects(()=>run(),/permission denied/);
  await rejects(()=>approve(),/permission denied/);
  await db.exec('reset role');
  const intent=await approve();
  assert.equal(await approve(),intent);
  await create();
  await db.exec('set local role service_role');
  await rejects(()=>rows('select * from private.placement_subject_intents'),/permission denied/);
  assert.deepEqual(await run(),{checked:1,enrolled:1,pending:false});
  await flush();
  await db.exec('reset role');
  assert.equal(await active(),1);
  assert.equal(await value("(select count(*)::int from private.progression_audit where event='placement_subject_approved')"),1);
  assert.equal(await value('(select count(*)::int from institutional_invitations)'),0);
});

test('suspended learners, missing classrooms and missing publication remain distinct, retryable and bounded',async()=>{
  const suspended=await approve(73);
  const beta=await approve(71,52);
  await db.exec(`update public.curriculum_releases set status='retired' where id=${uuid(382)}`);
  await run({subject:52});
  assert.equal(await reason(beta),'programme_unpublished');
  await db.exec(`update public.curriculum_releases set status='pilot' where id=${uuid(382)}`);
  await run({subject:52});
  assert.equal(await reason(beta),'classroom_missing');
  await create();
  await run();
  assert.equal(await reason(suspended),'student_unavailable');
  await approve(71);
  await approve(72);
  assert.equal((await run({limit:1})).enrolled,1);
  assert.equal((await run({limit:1})).enrolled,1);
  assert.deepEqual(await run(),{checked:1,enrolled:0,pending:true});
  assert.equal(await reason(beta),'classroom_missing');
  assert.equal(await active(),2);
  await db.exec(`update public.profiles set account_status='active' where id=${uuid(18)}`);
  assert.deepEqual(await run(),{checked:1,enrolled:1,pending:false});
  assert.deepEqual(await run(),{checked:0,enrolled:0,pending:false});
  await flush();
  assert.deepEqual(await rows('select student_id from institutional_class_enrollments order by student_id'),
    [16,17,18].map(n=>({student_id:id(n)})));
  assert.equal(await value('(select pending from private.classroom_reconciliation)'),false);
});

test('active claims block new delivery, and a confirmed handover preserves evidence identity and the roster',async()=>{
  const {assignmentId,classId}=await create();
  await approve();
  await run();
  await flush();
  const later=await approve(72);
  assert.equal(await value('(select pending from private.classroom_reconciliation)'),true);
  const {caseId}=await create(14);
  await run();
  assert.equal(await reason(later),'teaching_claim_open');
  assert.equal(await active(),1);
  const {revision}=await value('public.service_review_teaching_claim_185($1,$2,$3,$4)',id(11),id(111),id(1),caseId);
  const handover=()=>value("public.service_resolve_teaching_claim_185($1,$2,$3,$4,$5,'handover','Reviewed')",
    id(11),id(111),id(1),caseId,revision);
  await db.query(`insert into learning_sessions(student_id,school_id,academic_year_id,class_id,status)
    values(${uuid(16)},${uuid(1)},${uuid(31)},$1,'active')`,[classId]);
  await rejects(handover,/enrollment_handover_review_required/);
  assert.equal(await value('(select current_assignment_id from private.subject_classrooms)'),assignmentId);
  await db.exec("update learning_sessions set status='completed',completed_at=clock_timestamp()");
  const {replacementId}=await handover();
  await flush();
  assert.equal((await handover()).replacementId,replacementId);
  const history=await rows(`select old.teacher_assignment_id original,new.teacher_assignment_id replacement,
      old.valid_to=new.valid_from contiguous,old.student_id=new.student_id same_student,
      old.status as old_status,new.status as new_status
    from institutional_class_enrollments old join institutional_class_enrollments new on new.predecessor_id=old.id`);
  assert.deepEqual(history,[{original:assignmentId,replacement:replacementId,contiguous:true,
    same_student:true,old_status:'ended',new_status:'active'}]);
  assert.equal((await run()).enrolled,1);
  await flush();
  assert.equal(await active(),2);
});

test('a late release withdrawal or grant loss cannot create usable enrollment',async()=>{
  await create();
  const intent=await approve();
  await rejects(async()=>{
    await run();
    await db.exec(`delete from private.active_curriculum_release_units where unit_id=${uuid(281)}`);
    await flush();
  },/enrollment_commit_rejected/);
  assert.equal(await active(),0);
  await db.exec(`update teacher_subject_authorizations set status='revoked' where id=${uuid(91)}`);
  assert.equal((await run()).enrolled,0);
  assert.equal(await reason(intent),'teacher_unavailable');
});

for (const [description,command] of [
  ['departure',`update institutional_memberships set status='ended' where id=${uuid(26)}`],
  ['placement transfer',`update private.school_placements set ended_at=clock_timestamp() where id=${uuid(71)}`],
  ['subject revocation',`update teacher_subject_authorizations set status='revoked' where id=${uuid(91)}`],
  ['teacher suspension',`update profiles set account_status='suspended' where id=${uuid(13)}`],
  ['assignment closure',"update teacher_assignments set status='ended'"],
  ['student suspension',`update profiles set account_status='suspended' where id=${uuid(16)}`],
  ['year closure',`update academic_years set status='closed' where id=${uuid(31)}`],
  ['explicit intent withdrawal',"update private.placement_subject_intents set status='ended',reason=null"],
  ['explicit withdrawal',"update institutional_class_enrollments set status='ended',end_reason='withdrawn',valid_to=clock_timestamp()"]
]) test('an earlier successful enrollment cannot be revived after '+description,async()=>{
  await create();
  const intent=await approve();
  await run();
  await flush();
  assert.equal(await active(),1);
  await db.exec(command);
  await flush();
  assert.equal(await active(),0);
  assert.equal(await value('(select status from private.placement_subject_intents where id=$1)',intent),'ended');
  await rejects(()=>db.exec("update private.placement_subject_intents set status='pending',reason='retry'"),/placement_scope_immutable/);
  if (description==='year closure') await rejects(()=>run(),/enrollment_scope_unavailable/);
  else assert.equal((await run()).checked,0);
});

test('legacy enrollments still require an exact invitation, and a redeemed seat is never duplicated',async()=>{
  const {classId,assignmentId}=await create();
  const grant=await approve();
  const insert=(student,member,invitation)=>db.query(`insert into institutional_class_enrollments
    (school_id,academic_year_id,class_id,student_membership_id,student_id,invitation_id,created_by,teacher_assignment_id,subject_program_id)
    values (${uuid(1)},${uuid(31)},$1,$2,$3,$4,${uuid(11)},$5,${uuid(81)})`,
    [classId,id(member),id(student),invitation,assignmentId]);
  const invitation=await value('gen_random_uuid()');
  await db.query(`insert into institutional_invitations
    (id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,recipient_user_id,
     invited_role,token_digest,issued_by,expires_at,used_at)
    values ($1,${uuid(1)},${uuid(31)},$2,$3,${uuid(81)},${uuid(16)},'student',repeat('a',64),
            ${uuid(11)},now()+interval '1 day',now())`,[invitation,classId,assignmentId]);
  await rejects(()=>insert(17,27,invitation),/enrollment_identity_invalid/);
  await rejects(()=>insert(17,27,null),/enrollment_one_authority_185/);
  await insert(16,26,invitation);
  assert.equal((await run()).enrolled,0);
  assert.equal(await reason(grant),'enrollment_conflict');
  assert.equal(await active(),1);
});

test('01–04: only an approved staged subject in the newly active year grants access, without student login',async()=>{
  await db.exec(`update academic_years set ends_on=current_date-1 where id=${uuid(31)};
    update academic_years set starts_on=current_date where id=${uuid(32)};
    delete from auth.sessions where user_id=${uuid(16)};`);
  const actor=[id(11),id(111),id(1)];
  const choices=JSON.stringify([{placementId:id(71),subjectIds:[id(51)]},{placementId:id(73),subjectIds:[id(51)]}]);
  const {planId,revision}=await value('service_preview_progression_185($1,$2,$3,$4,$5)',...actor,id(32),choices);
  await value('service_confirm_progression_185($1,$2,$3,$4,$5,false)',...actor,planId,revision);
  await value('service_stage_progression_185($1,$2,$3,$4,$5,100)',...actor,planId,id(1000));
  const next={year:32,group:62};
  await rejects(()=>run(next),/enrollment_scope_unavailable/);
  await value('service_activate_progression_185($1,$2,$3,$4,$5)',...actor,planId,revision);
  assert.deepEqual(await run(next),{checked:2,enrolled:0,pending:true});
  await create(13,83,32);
  await create(13,84,32);
  assert.deepEqual(await run({...next,subject:52}),{checked:0,enrolled:0,pending:false});
  assert.deepEqual(await run(next),{checked:2,enrolled:1,pending:true});
  await flush();
  assert.deepEqual(await rows('select student_id,academic_year_id,subject_program_id,invitation_id from institutional_class_enrollments'),
    [{student_id:id(16),academic_year_id:id(32),subject_program_id:id(83),invitation_id:null}]);
  assert.equal(await value("(select count(*)::int from private.progression_audit where event='subject_enrolled' and plan_id=$1)",planId),1);
});

test('school-specific termination leaves another school’s identical grade, designation and subject unaffected', async()=>{
  await create();
  await approve();
  await run();
  await value("service_create_subject_classroom_185($1,$2,$3,$4,$5,'A')",id(15),id(115),id(2),id(33),id(81));
  await approve(74,51,12,2);
  assert.deepEqual(await run({school:2,year:33,group:65}),{checked:1,enrolled:1,pending:false});
  await flush();
  assert.equal(await active(),2);
  await db.exec(`update teacher_subject_authorizations set status='revoked' where id=${uuid(91)}`);
  await flush();
  assert.deepEqual(await rows("select school_id,student_id from institutional_class_enrollments where status='active'"),
    [{school_id:id(2),student_id:id(19)}]);
});

test('a staged intent without a recorded authority and a banned account cannot consume delivery',async()=>{
  await create();
  await db.exec(`insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id)
    values (${uuid(1)},${uuid(31)},${uuid(71)},${uuid(51)});
    update auth.users set banned_until=clock_timestamp()+interval '1 hour' where id=${uuid(17)}`);
  const grant=await approve(72);
  assert.deepEqual(await run(),{checked:2,enrolled:0,pending:true});
  assert.equal(await reason(grant),'student_unavailable');
  await rejects(()=>approve(),/placement_approval_denied/);
  assert.equal(await value('(select reason from private.placement_subject_intents where placement_id=$1)',id(71)),
    'authorization_missing');
  await rejects(()=>db.exec(`update private.placement_subject_intents set subject_id=${uuid(52)}`),/placement_scope_immutable/);
  await rejects(()=>db.exec(`update private.school_placements set school_class_id=${uuid(65)} where id=${uuid(71)}`),
    /placement_scope_immutable/);
  assert.equal(await active(),0);
});
