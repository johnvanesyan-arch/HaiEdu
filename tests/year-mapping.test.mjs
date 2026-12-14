import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {inventory,manifest,mappingFixture} from './fixtures/year-mapping-db.mjs';

let db;
before(async()=>{
  db=new PGlite({extensions:{btree_gist,pgcrypto}});
  await db.exec(mappingFixture);
});
after(async()=>db?.close());
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));
const rows=async(sql,...args)=>(await db.query(sql,args)).rows;
const call=async(sql,...args)=>(await rows('select '+sql+' as result',...args))[0].result;
const mapping=(action,request,body,{school=1,year=31,actor=11,session=actor+100}={})=>
  call('public.service_year_mapping_185($1,$2,$3,$4,$5,$6,$7)',id(actor),id(session),id(school),id(year),
    action,id(request),JSON.stringify(body));
const workspace=actor=>call('public.service_year_workspace_185($1,$2,$3)',id(actor),id(actor+100),id(1));
const create=actor=>call("public.service_create_subject_classroom_185($1,$2,$3,$4,$5,'A')",
  id(actor),id(actor+100),id(1),id(31),id(81));
const flush=()=>db.exec('set constraints all immediate;set constraints all deferred');
const snapshots=()=>Promise.all([[id(1),id(31)],[id(2),id(33)],[null,null]].map(args=>rows(inventory,...args)));
async function rejected(op,match) {
  await db.exec('savepoint refused');
  try {await assert.rejects(op,match);}
  finally {await db.exec('rollback to refused;release refused');}
}
async function approve(){
  const {planId,revision}=await mapping('preview',501,manifest);
  const key={planId,revision};
  assert.equal((await mapping('confirm',502,key)).status,'confirmed');
  return key;
}
async function stage(){
  const key=await approve();
  assert.equal((await mapping('stage',503,{...key,limit:100})).status,'staged');
  return key;
}
async function activate(){
  const key=await stage();
  assert.equal((await mapping('enable',504,key)).status,'enabled');
  await flush();
  return key;
}

test('school bootstrap stages reviewed placements behind a disabled context and replays receipts without changed authority',async()=>{
  const before=await snapshots();
  const initial=await mapping('preview',501,manifest);
  assert.equal(initial.status,'preview');
  assert.equal(initial.source.enrollments.total,1);
  assert.doesNotMatch(JSON.stringify(initial),/Legacy name|Synthetic/);
  await db.exec('set local role service_role');
  const key=await approve();
  const batch={...key,limit:1};
  const first=await mapping('stage',503,batch);
  assert.equal(first.processed,1);
  assert.deepEqual(await mapping('stage',503,batch),first);
  await rejected(()=>mapping('stage',503,{...key,limit:2}),/mapping_receipt_conflict/);
  await rejected(()=>mapping('stage',504,{...key,limit:101}),/mapping_limit_invalid/);
  await rejected(()=>mapping('enable',504,key),/mapping_wrong_phase/);
  await rejected(()=>workspace(16),/year_unavailable/);
  const last=await mapping('stage',504,{...key,limit:2});
  assert.equal(last.processed,3);
  assert.equal(last.status,'staged');
  const receipt=await mapping('enable',505,key);
  assert.deepEqual(await mapping('enable',505,key),receipt);
  await flush();
  const learner=await workspace(16);
  assert.equal(learner.context.summary.designation,'A');
  assert.equal(learner.context.summary.subjects.length,1);
  assert.equal(learner.context.summary.subjects[0].state,'enrolled');
  const other=await workspace(17);
  assert.equal(other.context.summary.designation,'B');
  assert.deepEqual(other.context.summary.subjects,[]);
  await rejected(()=>workspace(18),/year_actor_unavailable/);
  const teacher=await workspace(13);
  assert.deepEqual(teacher.context.summary.classes.map(c=>[c.classId,c.assignmentId,c.title]),
    [401,402].map(n=>[id(n),id(n+10),'Legacy name']));
  assert.deepEqual((await workspace(14)).context.summary.classes,[]);
  assert.equal((await create(13)).assignmentId,id(411));
  await rejected(()=>mapping('withdraw',506,key),/mapping_plan_unavailable/);
  await db.exec('reset role');
  assert.deepEqual(await snapshots(),before);
  assert.equal(await call("(select count(*)::int from private.progression_audit where event like 'mapping_%')"),5);
});

test('only the current school administrator with AAL2 may approve or replay an exact receipt',async()=>{
  for(const role of ['anon','authenticated']) {
    await db.exec('set local role '+role);
    await rejected(()=>mapping('preview',501,manifest),/permission denied/);
    await db.exec('reset role');
  }
  await db.exec('set local role service_role');
  await rejected(()=>rows('select * from private.year_mapping_plans_185'),/permission denied/);
  await rejected(()=>rows('select * from private.year_mapping_receipts_185'),/permission denied/);
  for(const actor of [12,13,16])await rejected(()=>mapping('preview',501,manifest,{actor}),/teaching_claim_unavailable/);
  await rejected(()=>mapping('preview',501,manifest,{session:112}),/year_actor_unavailable/);
  await rejected(()=>mapping('preview',501,manifest,{year:33}),/mapping_year_unavailable/);
  const {planId,revision}=await mapping('preview',501,manifest);
  await rejected(()=>mapping('confirm',502,{planId,revision},{actor:12,school:2,year:33}),/mapping_plan_unavailable/);
  await rejected(()=>mapping('confirm',502,{planId,revision:'stale'}),/mapping_plan_unavailable/);
  await rejected(()=>mapping('confirm',502,{planId,revision,skipReview:true}),/mapping_input_invalid/);
  await db.exec('reset role');
  await db.query("update auth.sessions set aal='aal1' where id=$1",[id(111)]);
  await rejected(()=>mapping('preview',501,manifest),/year_actor_unavailable/);
  await rejected(()=>mapping('confirm',502,{planId,revision}),/year_actor_unavailable/);
});

test('same names cannot join classrooms, fabricate original authors, normalize designations or move a learner grant',async()=>{
  for(const mutate of [
    m=>{m.extra=true;},m=>{m.groups[0].designation='Ա';},m=>{m.groups[0].designation='a';},
    m=>{m.groups[0].designation='B';},m=>{m.placements.push(m.placements[0]);},m=>{m.rooms[0].classId=id(404);},
    m=>{m.placements[0].studentId=id(19);m.placements[0].membershipId=id(29);},
    m=>{m.rooms[1].groupId=id(61);},m=>{m.rooms[1].creatorId=id(14);},
    m=>{m.rooms[1].assignmentId=id(411);},m=>{m.placements[0].groupId=id(62);},m=>{m.placements.shift();},
    m=>{m.placements.pop();},m=>{m.rooms.shift();},m=>{m.groups[0].gradeId=id(42);},m=>{m.placements[0].membershipId=id(27);},
  ]){
    const body=structuredClone(manifest);
    mutate(body);
    await rejected(()=>mapping('preview',501,body),/mapping_(input_invalid|roster_unresolved|classrooms_unresolved|grants_unresolved)/);
  }
  await db.exec(`insert into teacher_assignments(school_id,academic_year_id,class_id,teacher_membership_id,
      subject_program_id,status,valid_from,valid_to,created_by)
    values ('${id(1)}','${id(31)}','${id(401)}','${id(24)}','${id(81)}','active',
      now()-interval '1 day',current_date+265,'${id(11)}')`);
  await rejected(()=>mapping('preview',501,manifest),/mapping_classrooms_unresolved/);
  assert.equal(await call('(select count(*)::int from private.year_mapping_plans_185)'),0);
});

test('a source revision change stops the next batch and permits a clean pre-enable withdrawal and fresh review',async()=>{
  const key=await approve();
  await mapping('stage',503,{...key,limit:1});
  // Staging has not taken ownership of the room. A legacy edit must work.
  await db.query("update classes set name='Updated legacy name' where id=$1",[id(401)]);
  const current=await snapshots();
  await rejected(()=>mapping('stage',504,{...key,limit:1}),/mapping_source_changed/);
  const receipt=await mapping('withdraw',505,key);
  assert.equal(receipt.status,'withdrawn');
  assert.deepEqual(await mapping('withdraw',505,key),receipt);
  await flush();
  for(const table of ['school_classes','school_placements','placement_subject_intents','subject_classrooms']){
    assert.equal(await call('(select count(*)::int from private.'+table+' where school_id=$1)',id(1)),0);
  }
  assert.deepEqual(await snapshots(),current);
  assert.notEqual((await mapping('preview',506,manifest)).revision,key.revision);
  assert.equal(await call("(select count(*)::int from private.progression_audit where event='mapping_withdraw')"),1);
});

test('same-count evidence drift, changed staging and failed activation leave no partially enabled classroom',async()=>{
  const key=await stage();
  for(const [change,error] of [
    ["update learning_sessions set student_id='"+id(17)+"' where id='"+id(432)+"'",/mapping_source_changed/],
    ["update institutional_memberships set valid_to=now()+interval '1 day' where id='"+id(27)+"'",/mapping_source_changed/],
    ["update private.school_classes set designation='C' where id='"+id(61)+"'",/mapping_staging_mismatch/],
    ["delete from private.placement_subject_intents",/mapping_staging_mismatch/],
    ["update curriculum_releases set status='retired'",/classroom_teacher_unavailable/],
  ]){
    await db.exec('savepoint drift;'+change);
    await rejected(()=>mapping('enable',504,key),error);
    assert.equal(await call('(select enabled from private.school_year_context where school_id=$1)',id(1)),false);
    assert.equal(await call('(select count(*)::int from private.subject_classrooms)'),0);
    await db.exec('rollback to drift;release drift');
  }
  assert.equal((await mapping('enable',504,key)).status,'enabled');
  await flush();
});

const worker=()=>call('public.service_reconcile_placement_subjects_185($1,$2,$3,$4,50)',id(1),id(31),id(61),id(51));
test('existing invitation grant transfers once on reviewed handover and retains the original evidence IDs',async()=>{
  await db.exec("update institutional_class_enrollments set valid_to=now()+interval '3 days'");
  await activate();
  assert.deepEqual(await worker(),{checked:0,enrolled:0,pending:false});
  const {caseId}=await create(14);
  const params=[id(11),id(111),id(1),caseId];
  const {revision}=await call('public.service_review_teaching_claim_185($1,$2,$3,$4)',...params);
  const transfer=()=>call("public.service_resolve_teaching_claim_185($1,$2,$3,$4,$5,'handover','Reviewed')",...params,revision);
  const receipt=await transfer();
  await flush();
  assert.deepEqual(await transfer(),receipt);
  assert.equal((await workspace(16)).context.summary.subjects[0].state,'enrolled');
  assert.equal((await workspace(14)).context.summary.classes[0].assignmentId,receipt.replacementId);
  assert.equal(await call("(select valid_to=now()+interval '3 days' from institutional_class_enrollments where status='active')"),true);
  assert.deepEqual(await rows(`select old.id,old.invitation_id,old.status,new.status successor,
      new.teacher_assignment_id,new.student_id,old.valid_to=new.valid_from contiguous
    from institutional_class_enrollments old join institutional_class_enrollments new on new.predecessor_id=old.id`),
    [{id:id(421),invitation_id:id(420),status:'ended',successor:'active',
      teacher_assignment_id:receipt.replacementId,student_id:id(16),contiguous:true}]);
  assert.deepEqual(await rows('select student_id,teacher_assignment_id,institutional_class_enrollment_id from learning_sessions where id=$1',id(432)),
    [{student_id:id(16),teacher_assignment_id:id(411),institutional_class_enrollment_id:id(421)}]);
  assert.equal(await call('(select creator_id from private.subject_classrooms where class_id=$1)',id(401)),id(13));
});

test('revocation, termination and membership expiry do not resurrect a mapped grant',async()=>{
  await activate();
  for(const change of [
    "update institutional_class_enrollments set status='revoked',valid_to=clock_timestamp()",
    "update teacher_subject_authorizations set status='revoked' where id='"+id(91)+"'",
    "update institutional_memberships set status='ended' where id='"+id(26)+"'",
    "update private.school_placements set ended_at=clock_timestamp() where id='"+id(71)+"'",
  ]){
    await db.exec('savepoint stop;'+change);
    await flush();
    assert.equal(await call("(select count(*)::int from institutional_class_enrollments where status='active')"),0);
    assert.equal(await call('(select status from private.placement_subject_intents)'), 'ended');
    assert.equal((await worker()).enrolled,0);
    await rejected(()=>db.exec("update institutional_class_enrollments set status='active',valid_to=null"),/enrollment_identity_immutable/);
    await db.exec('rollback to stop;release stop');
  }
});

test('203 placements resume at the last committed position in batches of 100, 100 and 3',async()=>{
  const body=structuredClone(manifest);
  const accounts=Array.from({length:200},(_,i)=>1000+i);
  const q=n=>"'"+id(n)+"'";
  const tuples=fn=>accounts.map(n=>'('+fn(n)+')').join(',');
  await db.exec(`
    insert into auth.users(id) values ${tuples(q)};
    insert into profiles(id,role,display_name) values ${tuples(n=>q(n)+",'student','Synthetic'")};
    insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
      values ${tuples(n=>[q(n+200),q(1),q(n),"'student'","current_date-1","'active'",q(11)].join(','))};
  `);
  for(const n of accounts)body.placements.push({id:id(n+400),studentId:id(n),membershipId:id(n+200),groupId:id(62)});
  const {planId,revision}=await mapping('preview',501,body);
  const key={planId,revision};
  await mapping('confirm',502,key);
  const batch=request=>mapping('stage',request,{...key,limit:100});
  assert.equal((await batch(503)).processed,100);
  const second=await batch(504);
  assert.equal(second.processed,200);
  assert.deepEqual(await batch(504),second);
  assert.equal((await batch(505)).processed,203);
  assert.equal((await mapping('enable',506,key)).status,'enabled');
  await flush();
  const actual=await rows('select student_id from private.current_school_placements_185 where school_id=$1 order by student_id',id(1));
  assert.deepEqual(actual.map(r=>r.student_id),body.placements.map(p=>p.studentId));
  assert.equal(await call('(select count(*)::int from private.placement_subject_intents)'),1);
});
