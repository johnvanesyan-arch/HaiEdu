// Standalone local check. No DSN, credentials, hosted service or target options.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

const read=path=>readFileSync(path,'utf8');
const updatesPlan=JSON.parse(read('supabase/updates/plan.json'));
function checked(path,sha256=updatesPlan.baselineFiles[path]){
  const source=read(path);
  assert.equal(createHash('sha256').update(source).digest('hex'),sha256,path);
  return source;
}
// The cached stock image lacks pg_cron. Omit only its extension loader
// after verifying the full source. No application table, guard or function
// is substituted. The cron shells support the existing health view.
const skipCron='CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;';
const baseline=checked('supabase/baseline/schema.sql');
assert.equal(baseline.split(skipCron).length,2);
const files=['00-legacy-inventory','01-foundation','02-progression','02-setup','03-classrooms',
  '04-enrollment','05-year-context','06-workspace','07-backend','08-legacy-mapping','09-worker',
  '10-transitions','11-history','12-recovery','13-claim-closure'];
const candidates=()=>files.map(name=>read('supabase/releases/sprint-18-5/'+name+'.sql'));
const sourceDigest=sources=>createHash('sha256').update(sources.join('')).digest('hex');
const sources=candidates();

await withYearPostgres(async({sql:source,uuid,restoreInFreshCluster})=>{
  let sql=source;
  assert.equal(sql('show server_version_num'),'170006');
  assert.equal(sql('show listen_addresses'),'');
  sql([
    'set client_min_messages=warning;',
    read('tests/fixtures/fresh-baseline-provider.sql'),
    read('tests/fixtures/year-full-schema-providers.sql'),
    "set haiedu.fresh_baseline='local-empty-v1';",
    baseline.replace(skipCron,''),
    checked('supabase/baseline/technical-seed.sql'),
    ...updatesPlan.updates.map(({file,sha256})=>'begin;\n'+checked(file,sha256)+'\ncommit;'),
  ].join('\n'));
  console.log('PASS baseline and ordered updates');
  sql(read('tests/fixtures/year-full-schema-seed.sql'));
  console.log('PASS synthetic schools and pilot');
  for(const name of ['sprint-18-managed-auth','sprint-18-auth-locks']){
    sql('set client_min_messages=warning;\n'+read('supabase/releases/'+name+'/forward.sql'));
    console.log('PASS '+name);
  }
  const inventory=(school,year)=>sql("begin read only; prepare inventory(uuid,uuid) as "+
    sources[0]+
    "\nexecute inventory("+uuid(school)+","+uuid(year)+"); commit;");
  const sessions=new Map();
  const session=actor=>uuid(sessions.get(actor)??actor+100);
  const navigation=actor=>JSON.parse(sql(`set role service_role;
    select public.service_student_learning_navigation(${uuid(actor)},${session(actor)});`)).contexts;
  const directory=(actor,archive=false)=>JSON.parse(sql(`set role service_role;
    select public.service_teacher_dashboard_directory(${uuid(actor)},${session(actor)},${archive});`)).classes;
  function currentClass(student,teacher,classId,yearId){
    const contexts=navigation(student), rooms=directory(teacher);
    assert.equal(contexts.length,1,'one current student unit');
    assert.equal(rooms.length,1,'one active teacher classroom');
    const [context]=contexts,[room]=rooms;
    assert.equal(context.classId,classId);
    assert.equal(room.id,classId);
    assert.equal(context.academicYearId,yearId);
    assert.equal(room.academicYearId,yearId);
    assert.equal(room.isActive,true);
    assert.equal(context.teacherAssignmentId,room.assignmentId);
    assert.ok(context.enrollmentId);
    return {context,room};
  }
  // Compare the privileges and RLS of every new private table, independent
  // of its name. The only public RPCs may be invoked by the server.
  const privateTables=()=>JSON.parse(sql(`select coalesce(jsonb_object_agg(relname,
    relrowsecurity and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE')),'{}')
    from pg_class where relnamespace='private'::regnamespace and relkind='r'`));
  const oldTables=privateTables();
  for(let i=1;i<files.length;i++){
    assert.match(sources[i],/commit;\s*$/i);
    sql(sources[i]);
    console.log('PASS '+files[i]);
  }
  const newTables=Object.entries(privateTables()).filter(([table])=>!Object.hasOwn(oldTables,table));
  assert.equal(newTables.length,21);
  for(const [table,restricted] of newTables)assert.equal(restricted,true,table);
  const grants=()=>sql(`select count(*),bool_and(has_function_privilege('service_role',oid,'EXECUTE')
    and not has_function_privilege('anon',oid,'EXECUTE')
    and not has_function_privilege('authenticated',oid,'EXECUTE'))
    from pg_proc where pronamespace='public'::regnamespace and proname ~ '^service_.*_185$'`);
  assert.equal(grants(),'32|t');
  const privateGrants=()=>sql(`select proname,has_function_privilege('service_role',oid,'EXECUTE'),
    has_function_privilege('anon',oid,'EXECUTE'),has_function_privilege('authenticated',oid,'EXECUTE')
    from pg_proc where pronamespace='private'::regnamespace and proname ~ '_185$' order by proname,oidvectortypes(proargtypes);`);
  const internal=privateGrants();
  assert.deepEqual(internal.split('\n').filter(row=>!row.endsWith('|f|f')),[]);
  const approvedHelpers=['lease_recovery_185','recovery_eligible_185','report_recovery_185',
    'staff_recovery_185','year_access_185','year_access_with_history_185'];
  assert.deepEqual(internal.split('\n').filter(row=>row.endsWith('|t|f|f')).map(row=>row.split('|')[0]).sort(),
    approvedHelpers);
  console.log('PASS all 21 private tables, private function restrictions and 32 service RPC grants');
  const beforeTwo=inventory(2,33);
  const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
  const json=body=>literal(JSON.stringify(body));
  const query=(fn,...args)=>'select public.service_'+fn+'_185('+args.join(',')+');';
  const invoke=(fn,...args)=>JSON.parse(sql('set role service_role;'+query(fn,...args)));
  const rpc=(actor,school,fn,...args)=>invoke(fn,uuid(actor),session(actor),uuid(school),...args);
  const admin=(fn,...args)=>rpc(11,1,fn,...args);
  const workspace=(actor,school=1)=>rpc(actor,school,'year_workspace');
  const access=(actor,school)=>invoke('year_access',uuid(actor),session(actor),school?uuid(school):'null');
  const schoolB=(fn,...args)=>rpc(12,2,fn,...args);

  function rejected(state,fn,...args) {
    const call=query(fn,...args).replace(/^select /,'perform ');
    sql(`set role service_role;do $$
      begin
        ${call}
        raise exception 'unexpected success' using errcode='XX000';
      exception when sqlstate '${state==='42501'?state:'P0001'}' then
        ${state==='42501'?'null;':"if sqlerrm<>"+literal(state)+" then raise; end if;"}
      end $$;`);
  }
  const denied=(actor,school,fn,...args)=>rejected('42501',fn,uuid(actor),session(actor),uuid(school),...args);
  const analytics=(actor,school,year)=>rpc(actor,school,'year_analytics',year);
  const discovery=actor=>invoke('year_analytics',uuid(actor),session(actor)).years;
  const checkDiagnostic=(detail,classId,assignmentId,scope='current')=>{
    assert.equal(detail.readOnly,true);
    assert.equal(detail.scope,scope);
    assert.equal(detail.rows.length,1);
    const [row]=detail.rows;
    assert.equal(row.classId,classId);
    assert.equal(row.assignmentId,assignmentId);
    assert.equal(row.programmeId,id(83));
    assert.equal(row.grade,8);
    assert.deepEqual([row.sessions,row.completed,row.mastered],[1,0,0]);
  };

  // A already adopted persistent placements. The current year just ended.
  // This setup is isolated from B, which still uses the old school model.
  sql(`begin;
    insert into private.school_year_context(school_id,current_year_id,enabled)
      values (${uuid(1)},${uuid(31)},true);
    insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
      values(${uuid(61)},${uuid(1)},${uuid(31)},${uuid(41)},'A',${uuid(11)});
    insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,
        student_membership_id,created_by) values
      ${[16,17,18].map(i=>'('+[i+55,1,31,61,i,i+10,11].map(uuid).join(',')+')').join(',')};
    commit;`);
  const {yearId}=admin('setup_year',"'Upcoming'",'current_date','current_date+364');
  const year=literal(yearId);
  admin('setup_school_class',year,uuid(42),"'A'",uuid(61));
  const choices=[71,72].map(n=>({placementId:id(n),subjectIds:[id(51)]}));
  const {planId,revision,total}=admin('preview_progression',year,json(choices));
  assert.equal(total,3);
  const plan=literal(planId), signature=[plan,literal(revision)];
  admin('confirm_progression',...signature,'false');
  assert.equal(admin('stage_progression',plan,uuid(900),10).processed,3);
  assert.equal(admin('activate_progression',...signature).yearId,yearId);
  const create=actor=>rpc(actor,1,'create_subject_classroom',year,uuid(83),"'A'");
  const room=create(13);
  assert.equal(room.status,'created');
  const worker=()=>invoke('run_year_enrollment',10);
  const batch=worker();
  assert.equal(batch.status,'processed');
  assert.equal(batch.enrolled,2);
  assert.equal(worker().status,'idle');
  assert.equal(workspace(16).context.summary.subjects[0].state,'enrolled');
  const initialClass=currentClass(16,13,room.classId,yearId);
  const manifest={
    evidenceId:id(301),
    groups:[{id:id(65),gradeId:id(42),designation:'B'}],
    rooms:[{classId:id(201),groupId:id(65),assignmentId:id(202),creatorId:id(15)}],
    placements:[{id:id(74),studentId:id(19),membershipId:id(29),groupId:id(65)}]
  };
  const mapping=(action,request,body)=>rpc(12,2,'year_mapping',uuid(33),literal(action),uuid(request),json(body));
  const reviewed=mapping('preview',500,manifest);
  assert.equal(reviewed.status,'preview');
  assert.equal(reviewed.source.enrollments.total,1);
  assert.equal(reviewed.source.sessions.total,1);
  const receipt={planId:reviewed.planId,revision:reviewed.revision};
  assert.equal(mapping('confirm',501,receipt).status,'confirmed');
  const staged=mapping('stage',502,{...receipt,limit:1});
  assert.equal(staged.status,'staged');
  const enabled=mapping('enable',503,receipt);
  assert.equal(enabled.status,'enabled');
  assert.deepEqual(mapping('enable',503,receipt),enabled);
  assert.equal(inventory(2,33),beforeTwo);
  assert.deepEqual(access(19),{yearAccess:{actorId:id(19),schoolId:id(2)}});
  console.log('PASS original school B class and enrollment preserved after reviewed migration and enablement');
  const originalClass=currentClass(19,15,id(201),id(33));
  for(const actor of [19,15,12])checkDiagnostic(analytics(actor,2,uuid(33)),id(201),id(202));
  assert.deepEqual(analytics(16,1,uuid(31)).rows,[]);
  denied(16,2,'year_analytics',uuid(33));
  denied(19,1,'year_analytics',year);
  denied(18,1,'year_analytics',year);
  rejected('42501','year_analytics',uuid(16),uuid(117));
  console.log('PASS school-scoped analytics, role separation, inactive and stale identity');
  // Previous and current assignments must remain distinguishable.
  const depart=(membership,destination='null')=>admin('preview_departure',uuid(membership),destination);
  const confirm=(review,request)=>[literal(review.membershipId),
    review.destination?literal(review.destination):'null',literal(review.revision),uuid(request)];
  const blockedTeacher=depart(23);
  assert.equal(blockedTeacher.blocked,true);
  assert.equal(blockedTeacher.assignments,1);
  rejected('transition_blocked','confirm_departure',uuid(11),uuid(111),uuid(1),...confirm(blockedTeacher,911));
  const oldStudentReview=depart(27);
  const claim=create(14);
  assert.equal(claim.status,'conflict');
  const preview=admin('review_teaching_claim',literal(claim.caseId));
  assert.equal(preview.impact.activeEnrollments,2);
  const result=admin('resolve_teaching_claim',literal(claim.caseId),literal(preview.revision),"'handover'","'Test handover'");
  assert.equal(result.status,'handover');
  assert.equal(sql(`select count(*) from private.progression_audit
    where event='teaching_claim_superseded' and details->>'caseId'=${literal(claim.caseId)}`),'0');
  assert.equal(workspace(14).context.summary.classes[0].classId,room.classId);
  assert.equal(workspace(13).context.summary.classes.length,0);
  const handedOver=currentClass(16,14,room.classId,yearId);
  assert.notEqual(handedOver.context.enrollmentId,initialClass.context.enrollmentId);
  assert.notEqual(handedOver.room.assignmentId,initialClass.room.assignmentId);
  sql(`insert into learning_sessions(id,student_id,unit_code,mode,status,planned_item_count,
    curriculum_release_id,assessment_blueprint_id,provenance_status)
    select ${uuid(208)},${uuid(16)},'SYN_U1','diagnostic','active',2,curriculum_release_id,id,'exact'
      from assessment_blueprints where blueprint_key='syn_diagnostic';`);
  const assignment=handedOver.room.assignmentId;
  for(const actor of [16,11,14])checkDiagnostic(analytics(actor,1,year),room.classId,assignment);
  assert.deepEqual(analytics(17,1,year).rows,[]);
  denied(13,1,'year_analytics',year);
  assert.equal(inventory(2,33),beforeTwo);
  console.log('PASS two promotions, two enrollments, handover, original diagnostic and new activity');

  const destination="'SYN-2'";
  const blocked=depart(26,destination);
  assert.equal(blocked.unfinished,1);
  assert.equal(blocked.blocked,true);
  rejected('transition_blocked','confirm_departure',uuid(11),uuid(111),uuid(1),...confirm(blocked,912));
  sql(`update learning_sessions set status='abandoned',updated_at=clock_timestamp() where id=${uuid(208)};`);
  const immutable=()=>sql(`select encode(sha256(convert_to(jsonb_build_array(
    (select jsonb_agg(id order by id) from auth.users),
    (select jsonb_agg(to_jsonb(p) order by id) from public.profiles p),
    (select jsonb_agg(to_jsonb(l) order by id) from public.learning_sessions l),
    (select jsonb_agg(to_jsonb(b) order by id) from public.assessment_blueprints b),
    (select jsonb_agg(to_jsonb(p) order by id) from private.school_placements p where academic_year_id=${uuid(31)}),
    (select jsonb_agg(to_jsonb(a) order by id) from public.teacher_assignments a where status='ended'),
    (select jsonb_agg(to_jsonb(e) order by id) from public.institutional_class_enrollments e where id=${uuid(204)})
  )::text,'UTF8')),'hex');`);
  const historyDigest=immutable();
  const browserReads=()=>sql(`begin read only;
    set local role authenticated;
    ${[13,15,16,17,19].map(actor=>`set local request.jwt.claim.sub=${uuid(actor)};
      select (select count(*) from classes where id=${uuid(201)}),
          (select count(*) from learning_sessions where id=${uuid(207)}),
          (select count(*) from learning_sessions where id=${uuid(208)});`).join('\n')}
    commit;`);
  const originalAccess=browserReads();
  assert.equal(originalAccess,'0|0|0\n1|0|0\n0|0|1\n0|0|0\n0|1|0');

  const roster=school=>school('transition_directory').members;
  const sourceRoster=roster(admin);
  assert.equal(sourceRoster.find(m=>m.studentId===id(16)).recoveryEligible,true);
  assert.equal(sourceRoster.find(m=>m.studentId===id(18)).recoveryEligible,false);
  assert.ok(sourceRoster.filter(m=>m.role==='teacher').every(m=>!Object.hasOwn(m,'recoveryEligible')));
  const canRecover=(actor,school,person)=>rpc(actor,school,'recovery_status',uuid(person));
  denied(11,1,'open_recovery',uuid(16),uuid(920),'false');
  denied(11,1,'open_recovery',uuid(18),uuid(921),'true');
  denied(14,1,'open_recovery',uuid(16),uuid(920),'true');
  denied(12,2,'recovery_status',uuid(16));
  rejected('teaching_claim_unavailable','transition_directory',uuid(11),uuid(111),uuid(2));
  denied(12,2,'preview_departure',uuid(26),'null');
  assert.equal(canRecover(11,1,16).status,'none');
  const pending=admin('open_recovery',uuid(17),uuid(922),'true');
  assert.equal(pending.status,'pending');
  assert.deepEqual(admin('open_recovery',uuid(17),uuid(922),'true'),pending);
  rejected('recovery_pending','open_recovery',uuid(11),uuid(111),uuid(1),uuid(17),uuid(923),'true');
  rejected('recovery_conflict','open_recovery',uuid(11),uuid(111),uuid(1),uuid(16),uuid(922),'true');

  // A stale school approval predating the handover must fail. End the actual
  // seat and membership through an independently reviewed decision.
  rejected('transition_changed','confirm_departure',uuid(11),uuid(111),uuid(1),...confirm(oldStudentReview,913));
  const finish=(membership,request)=>{
    const check=depart(membership);
    assert.equal(check.blocked,false);
    const args=confirm(check,request);
    const result=admin('confirm_departure',...args);
    assert.equal(result.status,'ended');
    assert.deepEqual(admin('confirm_departure',...args),result);
    return check;
  };
  // The outgoing teacher may have opened a claim to regain the class.
  // Ending this membership must close that pending claim, keeping the
  // replacement's assignment independent of the prior owner's account.
  const reverseClaim=create(13);
  assert.equal(reverseClaim.status,'conflict');
  const claimState=()=>sql(`select status,resolution_reason from private.teaching_claims
    where id=${literal(reverseClaim.caseId)}`);
  assert.equal(claimState(),'open|');
  assert.equal(finish(23,914).grants,1);
  assert.equal(claimState(),'superseded|eligibility_ended');
  assert.equal(sql(`select count(*) from private.progression_audit
    where event='teaching_claim_superseded' and details->>'caseId'=${literal(reverseClaim.caseId)}
      and details->>'source'='lifecycle'`),'1');
  assert.equal(finish(27,915).enrollments,1);
  assert.equal(sql(`select count(*) from teacher_subject_authorizations
    where teacher_membership_id=${uuid(23)} and status='active';`),'0');
  denied(13,1,'year_workspace');
  denied(17,1,'year_workspace');
  denied(17,1,'year_access');
  denied(11,1,'recovery_status',uuid(17));
  assert.deepEqual(access(13),{});
  assert.deepEqual(access(17),{yearAccess:{actorId:id(17),historyOnly:true}});
  assert.deepEqual(discovery(13),[]);
  const previousYears=discovery(17);
  assert.equal(previousYears.length,2);
  assert.ok(previousYears.every(y=>y.scope==='history'&&y.schoolId===id(1)));
  assert.deepEqual(analytics(17,1,year).rows,[]);
  assert.deepEqual(navigation(17),[]);
  assert.equal(immutable(),historyDigest);
  assert.equal(browserReads(),originalAccess);
  console.log('PASS active work and stale approvals blocked, teacher and learner departures, read-only history');

  // Only synthetic provider responses are reported here. No real delivery,
  // sign-in, password change or external identity provider is involved.
  function report(caseId,student,request,phase,outcome,status) {
    const lease=invoke('lease_recovery',uuid(request));
    assert.equal(lease.status,'leased');
    assert.equal(lease.caseId,caseId);
    assert.equal(lease.studentId,id(student));
    assert.equal(lease.phase,phase);
    assert.deepEqual(invoke('lease_recovery',uuid(request)),lease);
    const args=[literal(caseId),uuid(request),literal(phase),literal(outcome),uuid(student)];
    const response=invoke('report_recovery',...args);
    assert.equal(response.status,status);
    assert.deepEqual(invoke('report_recovery',...args),response);
  }
  report(pending.caseId,17,930,'cancel','cancelled','cancelled');
  assert.equal(invoke('lease_recovery',uuid(931)).status,'idle');
  console.log('PASS pending recovery routed to cancellation after loss of membership');

  const offer=request=>{
    const review=depart(26,destination);
    assert.equal(review.blocked,false);
    assert.equal(review.enrollments,1);
    const args=confirm(review,request);
    const result=admin('confirm_departure',...args);
    assert.equal(result.status,'offered');
    assert.deepEqual(admin('confirm_departure',...args),result);
    return literal(result.caseId);
  };
  const cancelled=offer(916);
  assert.equal(schoolB('cancel_transfer',cancelled,uuid(917)).status,'cancelled');
  assert.deepEqual(schoolB('transition_directory').incoming,[]);
  const transfer=offer(918);
  const [incoming]=schoolB('transition_directory').incoming;
  assert.equal(literal(incoming.caseId),transfer);
  assert.deepEqual(Object.keys(incoming).sort(),['caseId','expiresAt','schoolCode']);
  assert.equal(incoming.schoolCode,'SYN-1');
  assert.deepEqual(currentClass(16,14,room.classId,yearId),handedOver);
  denied(16,2,'year_workspace');
  denied(11,1,'preview_transfer',transfer,uuid(65));
  const receiving=schoolB('preview_transfer',transfer,uuid(65));
  const accept=[transfer,uuid(65),literal(receiving.revision),uuid(919)];
  rejected('transition_changed','accept_transfer',uuid(12),uuid(112),uuid(2),
    transfer,uuid(65),literal('0'.repeat(64)),uuid(919));
  const trial=query('accept_transfer',uuid(12),uuid(112),uuid(2),...accept);
  const rolledBack=sql('begin; set local role service_role;'+trial+'set constraints all immediate; rollback;');
  assert.equal(JSON.parse(rolledBack).status,'accepted');
  assert.deepEqual(schoolB('transition_directory').incoming,[incoming]);
  assert.deepEqual(currentClass(16,14,room.classId,yearId),handedOver);
  denied(16,2,'year_workspace');
  assert.equal(immutable(),historyDigest);
  const accepted=schoolB('accept_transfer',...accept);
  assert.equal(accepted.status,'accepted');
  assert.deepEqual(schoolB('accept_transfer',...accept),accepted);
  assert.deepEqual(admin('transition_directory').outgoing,[]);
  assert.deepEqual(schoolB('transition_directory').incoming,[]);
  assert.equal(sql(`select count(*),count(*) filter(where status='active'),count(*) filter(
    where school_id=${uuid(1)} and status='ended' and end_reason='transfer')
    from institutional_memberships where person_id=${uuid(16)};`),'2|1|1');
  assert.deepEqual(access(16),{yearAccess:{actorId:id(16),schoolId:id(2)}});
  denied(16,1,'year_workspace');
  denied(11,1,'open_recovery',uuid(16),uuid(925),'true');
  assert.equal(canRecover(12,2,16).status,'none');
  assert.equal(roster(admin).some(m=>[id(16),id(17)].includes(m.studentId)),false);
  assert.equal(roster(schoolB).find(m=>m.studentId===id(16)).recoveryEligible,true);
  checkDiagnostic(analytics(16,1,year),room.classId,assignment,'history');
  checkDiagnostic(analytics(11,1,year),room.classId,assignment);
  denied(12,1,'year_analytics',year);
  const yearScopes=discovery(16).map(row=>[row.yearId,row.scope]);
  assert.equal(yearScopes.length,3);
  assert.deepEqual(Object.fromEntries(yearScopes),{[yearId]:'history',[id(31)]:'history',[id(33)]:'current'});
  assert.deepEqual(analytics(16,2,uuid(33)).rows,[]);
  assert.deepEqual(navigation(16),[]);
  const received=workspace(12,2).students.find(s=>s.id===id(16));
  assert.equal(received.groupId,id(65));
  assert.deepEqual(workspace(16,2).context.summary.subjects,[]);
  const approval=query('approve_placement_subject',uuid(12),uuid(112),uuid(2),literal(received.placementId),uuid(51));
  assert.match(sql('set role service_role;'+approval),/^[a-f0-9-]{36}$/);
  const jobs=[worker(),worker(),worker()];
  assert.equal(jobs.reduce((n,j)=>n+(j.enrolled??0),0),1);
  assert.equal(jobs.at(-1).status,'idle');
  currentClass(16,15,id(201),id(33));
  assert.deepEqual(currentClass(19,15,id(201),id(33)),originalClass);
  assert.equal(immutable(),historyDigest);
  assert.equal(browserReads(),originalAccess);
  console.log('PASS school transfer cancellation and acceptance, new subject approval, preserved evidence');

  const recovery=schoolB('open_recovery',uuid(16),uuid(925),'true');
  assert.equal(recovery.status,'pending');
  const eligible=(school,person)=>sql('set role service_role;'+
    query('recovery_eligible',literal(recovery.caseId),uuid(school),uuid(person)));
  assert.equal(eligible(2,16),'f');
  report(recovery.caseId,16,932,'issue','issued','issued');
  assert.equal(eligible(1,16),'f');
  assert.equal(eligible(2,19),'f');
  assert.equal(eligible(2,16),'t');
  report(recovery.caseId,16,933,'verify','completed','securing');
  assert.equal(eligible(2,16),'f');
  // Model the provider ending only this synthetic session. The new session
  // must retain the same person, enrollment and personal history.
  sql(`delete from auth.sessions where id=${uuid(116)} and user_id=${uuid(16)};`);
  rejected('42501','year_analytics',uuid(16),uuid(116));
  report(recovery.caseId,16,934,'revoke','revoked','notifying');
  report(recovery.caseId,16,935,'notify','notified','completed');
  sql(`insert into auth.sessions(id,user_id,aal) values(${uuid(2016)},${uuid(16)},'aal2');`);
  sessions.set(16,2016);
  assert.equal(canRecover(12,2,16).status,'completed');
  rejected('recovery_conflict','cancel_recovery',uuid(12),uuid(112),uuid(2),uuid(16),literal(recovery.caseId));
  const dismissed=schoolB('open_recovery',uuid(19),uuid(926),'true');
  assert.equal(schoolB('cancel_recovery',uuid(19),literal(dismissed.caseId)).status,'cancelling');
  report(dismissed.caseId,19,937,'cancel','cancelled','cancelled');
  assert.equal(canRecover(12,2,19).status,'cancelled');
  checkDiagnostic(analytics(16,1,year),room.classId,assignment,'history');
  currentClass(16,15,id(201),id(33));
  assert.equal(immutable(),historyDigest);
  console.log('PASS simulated recovery, old session denial, renewed identity and continuity');
  // Recreate provider *roles* only. The logical archive must supply every
  // table, grant, policy, trigger, assignment, service and previous receipt.
  const fingerprint=()=>sql(String.raw`
    begin isolation level repeatable read read only;
    set local timezone='UTC';
    select format($check$select %L,count(*),encode(sha256(convert_to(
      coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text collate "C"),'[]')::text,'UTF8')),'hex')
      from %I.%I r$check$,schemaname||'.'||tablename,schemaname,tablename)
    from pg_tables where schemaname not in ('pg_catalog','information_schema') and schemaname not like 'pg_%'
    order by schemaname,tablename
    \gexec
    commit;`);
  const original=fingerprint();
  const roles=read('tests/fixtures/fresh-baseline-provider.sql').split('\n').filter(line=>
    /^(CREATE ROLE |ALTER ROLE |GRANT .* TO authenticator;|GRANT CREATE ON DATABASE )/.test(line)).join('\n');
  const protectedTables=privateTables();
  const views=()=>[
    workspace(16,2),workspace(19,2),workspace(14),workspace(11),
    access(17),discovery(16),discovery(17),analytics(16,1,year),analytics(16,2,uuid(33)),
    admin('transition_directory'),schoolB('transition_directory'),canRecover(12,2,16)
  ];
  const expected=views();
  restoreInFreshCluster(roles,restored=>{
    sql=restored;
    assert.equal(fingerprint(),original);
    assert.deepEqual(privateTables(),protectedTables);
    assert.equal(grants(),'32|t');
    assert.equal(privateGrants(),internal);
    assert.equal(immutable(),historyDigest);
    assert.equal(browserReads(),originalAccess);
    assert.deepEqual(views(),expected);
    assert.deepEqual(currentClass(19,15,id(201),id(33)),originalClass);
    currentClass(16,15,id(201),id(33));
    rejected('42501','year_analytics',uuid(16),uuid(116));
    denied(16,1,'year_workspace');
    denied(11,1,'recovery_status',uuid(16));
    assert.deepEqual(schoolB('accept_transfer',...accept),accepted);
    assert.equal(schoolB('open_recovery',uuid(16),uuid(925),'true').caseId,recovery.caseId);
    assert.equal(invoke('lease_recovery',uuid(936)).status,'idle');
    assert.equal(fingerprint(),original,'restore or replay changed the recovered state');
  });
  sql=source;
  assert.equal(fingerprint(),original);
  console.log('PASS independent restore of',original.split('\n').length,'table digests, grants, policies, history and receipts');
  assert.equal(sourceDigest(candidates()),sourceDigest(sources),'candidate SQL changed during rehearsal');
  console.log('PASS candidate SQL SHA-256 (00-13, in order)',sourceDigest(sources));
});
