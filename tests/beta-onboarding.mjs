// Full migration rehearsal for two independently bootstrapped synthetic schools.
// Requires cached postgres:17.6, uses only a temporary offline Docker cluster.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {localEdge} from './fixtures/local-edge.mjs';
import {token} from './fixtures/session-rate-budget.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {installBetaOnboarding} from './fixtures/beta-onboarding-db.mjs';

const quote = value => "'"+String(value).replaceAll("'","''")+"'";
const json = value => quote(JSON.stringify(value));
const digest = () => quote(createHash('sha256').update(randomUUID()).digest('hex'));

await withYearPostgres(async ({sql,uuid,race})=>{
  installBetaOnboarding(sql);
  console.log('PASS empty application baseline, technical seed, ordered updates, Sprint 18 and 18.5');
  const service = command => sql('set role service_role; '+command);
  const result = expression => service('select public.service_'+expression+';');
  const data = expression => JSON.parse(result(expression));
  const asService = expression => 'set role service_role; select public.service_'+expression+';';
  const denied = (expression,reason,role='service_role') => {
    sql(`set role ${role}; do $check$
      begin
        perform public.service_${expression};
        raise exception 'unexpected success' using errcode='XX000';
      exception when raise_exception or insufficient_privilege or invalid_parameter_value then
        if sqlerrm<>${quote(reason)} and sqlstate<>${quote(reason)} then raise; end if;
      end $check$;`);
  };
  const register = (issuer,recipient,school=null) =>
    `register_staff_invite_14b(${uuid(issuer)},${uuid(recipient)},'fixture${recipient}'||chr(64)||'example.invalid',
      ${school ? "'teacher',"+quote(school)+","+uuid(51)+",null" : "'school_admin',null,null,'Institution "+recipient+"'"},
      null)`;
  const accept = (recipient,request) => `accept_staff_invite_14b(${uuid(recipient)},${quote(request)})`;
  function provision(issuer,recipient,school=null) {
    const kind=school?'teacher':'school_admin';
    const scope=school?quote(school)+','+uuid(51):'null,null';
    assert.equal(result(`authorize_staff_invite_14b(${uuid(issuer)},'${kind}',${scope})`),'t');
    const request=result(register(issuer,recipient,school));
    denied(accept(20,request),'staff_invite_unavailable');
    denied(accept(recipient,request),'staff_invite_unavailable');
    // Simulate provider confirmation only. No password, link, delivery or net.
    sql(`update auth.users set email_confirmed_at=now() where id=${uuid(recipient)};`);
    const response=data(accept(recipient,request));
    denied(accept(recipient,request),'staff_invite_unavailable');
    assert.equal(sql(`select role from profiles where id=${uuid(recipient)}`),kind);
    return response;
  }
  for (const role of ['anon','authenticated']) denied(register(10,11),'42501',role);
  denied(register(20,11),'staff_invite_unavailable');
  function provisionSchool(admin,teacher) {
    const {schoolId,schoolCode}=provision(10,admin);
    const school=quote(schoolId);
    assert.match(schoolCode,/^SCH-[A-F0-9]{16}$/);
    const {schoolId:scope,membershipId}=provision(admin,teacher,schoolId);
    assert.equal(scope,schoolId);
    assert.equal(service(`select school_id from public.service_school_admin_suspension_blockers_14c(${uuid(admin)})`),schoolId);
    const startYear = actor => `create_school_year_14b(${uuid(actor)},${school},'Current',current_date-1,current_date+300)`;
    denied(startYear(teacher),'school_year_unavailable');
    const yearId=result(startYear(admin));
    denied(startYear(admin),'school_year_overlap');
    const year=quote(yearId);
    const classroom = actor => `create_teacher_class_14b(${uuid(actor)},${quote(membershipId)},${year},${uuid(83)},'Same display label')`;
    denied(classroom(admin),'teacher_class_unavailable');
    const classId=result(classroom(teacher));
    const room=quote(classId);
    const assignmentId=sql(`select id from teacher_assignments where class_id=${room} and teacher_membership_id=${quote(membershipId)} and status='active'`);
    assert.equal(sql(`select valid_to is null from teacher_assignments where id=${quote(assignmentId)}`),'t');
    return {admin,teacher,schoolId,schoolCode,membershipId,yearId,classId,assignmentId,school,year,room,
      assignment:quote(assignmentId),placements:[]};
  }
  const schools=[0,1].map(n=>({...provisionSchool(11+n,13+n),
    student:15+n,joiner:17+n,late:19+n,groupId:id(401+n)}));
  const [a,b]=schools;
  assert.notEqual(a.schoolId,b.schoolId);
  assert.notEqual(a.schoolCode,b.schoolCode);
  console.log('PASS platform invitations, before-confirmation denial, recipient binding, two schools, teacher authorization and year setup');
  const releases=JSON.parse(sql(`select json_agg(json_build_object('releaseId',curriculum_release_id,'unitId',unit_id)
    order by curriculum_release_id) from curriculum_release_units where unit_code_snapshot in ('SYN_U1','SYN_U2')`));
  assert.deepEqual(releases.map(r=>r.releaseId),[id(801),id(802)]);
  const deadline=sql(`select (effective_to+1)::timestamptz from curriculum_releases where id=${uuid(802)}`);
  const scope=(s,actor=s.admin)=>[uuid(actor),uuid(actor+100),s.school].join(',');
  const nav=actor=>data(`student_learning_navigation(${uuid(actor)},${uuid(actor+100)})`).contexts;
  function checkEnrollment(s,actor,receipt) {
    assert.equal(receipt.schoolId,s.schoolId);
    assert.equal(receipt.subjectProgramId,id(83));
    const contexts=nav(actor);
    assert.equal(contexts.length,releases.length);
    releases.forEach((release,i)=>{
      const expected={enrollmentId:receipt.classEnrollmentId,schoolId:s.schoolId,academicYearId:s.yearId,
        teacherAssignmentId:s.assignmentId,classId:s.classId,subjectProgramId:id(83),
        curriculumReleaseId:release.releaseId,unitId:release.unitId,hasPublishedAssessment:true};
      for(const [key,value] of Object.entries(expected))assert.equal(contexts[i][key],value,key);
    });
    s.placements.push({id:id(500+actor),studentId:id(actor),membershipId:receipt.membershipId,groupId:s.groupId});
  }
  const invitation=(s,recipient,token,issuer=s.teacher)=>
    `issue_institutional_invitation_14b(${uuid(issuer)},${uuid(recipient)},${s.school},'student',${s.room},${s.assignment},${token},now()+interval '1 day')`;
  const redeem=(actor,token)=>`accept_student_invitation_14c(${uuid(actor)},${token},'Fictional Student','student-school-access-v1')`;
  const join=(s,code,issuer=s.teacher)=>`issue_institutional_join_code_14c(${uuid(issuer)},${s.school},${s.room},${s.assignment},${code},now()+interval '1 day')`;
  const joinWith=(actor,code)=>`redeem_institutional_join_code_14c(${uuid(actor)},${code})`;
  for(const s of schools) {
    const other=s===a?b:a;
    denied(register(other.admin,22,s.schoolId),'staff_invite_unavailable');
    denied(invitation(s,s.student,digest(),other.teacher),'invitation_not_authorized');
    denied(join(s,digest(),other.teacher),'institutional_join_code_not_authorized');
    const token=digest(),code=digest();
    const invitationId=result(invitation(s,s.student,token));
    assert.deepEqual(nav(s.student),[]);
    denied(redeem(other.student,token),'student_invitation_unavailable');
    checkEnrollment(s,s.student,data(redeem(s.student,token)));
    denied(redeem(s.student,token),'invitation_unavailable');
    assert.equal(sql(`select count(*) from student_account_acceptances where invitation_id=${quote(invitationId)}`),'1');
    result(join(s,code));
    denied(joinWith(s.teacher,code),'institutional_join_code_unavailable');
    checkEnrollment(s,s.joiner,data(joinWith(s.joiner,code)));
    denied(joinWith(s.late,code),'institutional_join_code_unavailable');
  }
  console.log('PASS teacher-bound invitations, single-use joins, cross-school denial, exact programme/release evidence');
  const manifest=s=>({evidenceId:id(700+s.admin),groups:[{id:s.groupId,gradeId:id(42),designation:'A'}],
    rooms:[{classId:s.classId,groupId:s.groupId,assignmentId:s.assignmentId,creatorId:id(s.teacher)}],placements:s.placements});
  const mapping=(s,action,body,key=randomUUID())=>`year_mapping_185(${scope(s)},${s.year},'${action}',${quote(key)},${json(body)})`;
  for (const s of schools) denied(mapping(s,'preview',manifest(s)),'mapping_classrooms_unresolved');
  console.log('PASS reproduced unbounded teacher assignment refusal during adoption');
  const install=file=>sql(readFileSync('supabase/releases/sprint-19/'+file+'.sql','utf8'));
  install('00-assignment-window');
  const window=(s,revision,key,actor=s.admin)=>
    `beta_bound_assignments_19(${scope(s,actor)},${s.year}${revision?', '+quote(revision)+', '+quote(key):''})`;
  denied(window(a),'42501','authenticated');
  denied(window(a,null,null,b.admin),'teaching_claim_unavailable');
  denied(window(b,null,null,a.admin),'teaching_claim_unavailable');
  for(const s of schools){
    const before=[nav(s.student),nav(s.joiner)];
    const review=data(window(s));
    assert.equal(review.status,'preview');
    assert.equal(review.total,1);
    assert.equal(review.changes[0].id,s.assignmentId);
    assert.equal(review.changes[0].valid_to,null);
    const key=randomUUID();
    denied(window(s,'b'.repeat(64),key),'assignment_window_stale');
    const confirmation=window(s,review.revision,key);
    const [result,replay]=await race(asService(confirmation),asService(confirmation));
    assert.deepEqual(result,replay);
    assert.equal(result.status,'bounded');
    assert.equal(result.total,1);
    assert.deepEqual(data(confirmation),result);
    denied(window(s,'a'.repeat(64),key),'assignment_window_conflict');
    assert.equal(data(window(s)).total,0);
    assert.equal(sql(`select count(*) from private.progression_audit where event='assignment_window_reviewed' and school_id=${s.school}`),'1');
    assert.equal(sql(`select a.valid_to=(y.ends_on+1)::timestamptz from teacher_assignments a join academic_years y on y.id=a.academic_year_id
      where a.id=${s.assignment}`),'t');
    if(s===a)assert.equal(sql(`select valid_to is null from teacher_assignments where id=${b.assignment}`),'t');
    const roster=manifest(s);
    denied(mapping(s,'preview',{...roster,placements:roster.placements.slice(1)}),'mapping_roster_unresolved');
    const preview=data(mapping(s,'preview',roster));
    assert.equal(preview.source.enrollments.total,2);
    const receipt={planId:preview.planId,revision:preview.revision};
    assert.equal(data(mapping(s,'confirm',receipt)).status,'confirmed');
    const stage=data(mapping(s,'stage',{...receipt,limit:2}));
    assert.equal(stage.status,'staged');
    const enable=mapping(s,'enable',receipt);
    const enabled=data(enable);
    assert.equal(enabled.status,'enabled');
    assert.deepEqual(data(enable),enabled);
    assert.deepEqual([nav(s.student),nav(s.joiner)],before);
    denied(window(s),'assignment_window_unavailable');
    assert.equal(data(`year_workspace_185(${scope(s,s.student)})`).context.summary.subjects[0].state,'enrolled');
    assert.equal(data(`year_workspace_185(${scope(s,s.teacher)})`).context.summary.classes[0].classId,s.classId);
    const other=s===a?b:a;
    for(const actor of [other.admin,other.teacher,other.student])denied(`year_workspace_185(${scope(s,actor)})`,'42501');
  }
  console.log('PASS reviewed dates, stale and cross-school denial, independent adoption, unchanged enrollment and release identity');
  install('01-configuration');
  install('02-support');
  install('03-inbox');
  function configuration(s) {
    return data(`beta_configuration_19(${scope(s)},'configuration','{}')`);
  }
  function reviewConfiguration(s,count) {
    const read=configuration(s);
    assert.equal(read.reviewable,true,'configuration missing '+read.missing);
    assert.equal(read.routes.length,releases.length);
    for (const release of releases) {
      const route=read.routes.find(r=>r.releaseId===release.releaseId);
      assert.equal(route.programmeId,id(83));
      assert.deepEqual(route.unitIds,[release.unitId]);
      assert.equal(route.classId,s.classId);
      assert.equal(route.approved,count);
      assert.equal(route.enrolled,count);
    }
    const fields=json({requestId:randomUUID(),revision:read.revision});
    const reviewed=data(`beta_configuration_19(${scope(s)},'reviewConfiguration',${fields})`);
    assert.equal(reviewed.status,'reviewed');
    assert.equal(reviewed.launchAllowed,false);
  }
  for(const s of schools)reviewConfiguration(s,2);
  console.log('PASS scoped configuration, reviewed release and disabled launch in both schools');
  // Negative control before the new guard. Demonstrate the earlier mismatch in
  // a transaction which never commits, then repeat with the exact same offer.
  const late=digest();
  const lateId=result(invitation(a,a.late,late));
  const unmatched=sql(`begin; set local role service_role;
    do $$begin perform public.service_${redeem(a.late,late)};end$$;
    reset role;
    select (select count(*) from private.school_placements where student_id=${uuid(a.late)}),
      (select count(*) from institutional_class_enrollments where student_id=${uuid(a.late)} and status='active');rollback;`);
  assert.equal(unmatched,'0|1');
  assert.equal(configuration(a).status,'reviewed');
  console.log('PASS reproduced post-adoption join without a recorded placement and rolled it back');
  install('04-late-admission');
  const decision=(s,action,fields,actor=s.admin)=>
    `beta_admission_19(${scope(s,actor)},'${action}',${json(fields)})`;
  const admission=(s,student)=>({studentId:id(student),groupId:s.groupId,classId:s.classId});
  const trial=admission(a,a.late);
  for(const role of ['anon','authenticated'])denied(decision(a,'preview',trial),'42501',role);
  denied(decision(a,'preview',trial,b.admin),'teaching_claim_unavailable');
  denied(decision(a,'preview',{...trial,groupId:b.groupId}),'42501');
  denied(decision(a,'preview',{...trial,extra:true}),'22023');
  sql(`insert into auth.sessions(id,user_id,aal) values (${uuid(199)},${uuid(a.admin)},'aal1')`);
  denied(decision(a,'preview',trial).replace(uuid(a.admin+100),uuid(199)),'42501');
  denied(decision(a,'preview',trial).replace(uuid(a.admin+100),uuid(b.admin+100)),'42501');
  const noPlacement=(student)=>{
    assert.deepEqual(nav(student),[]);
    assert.equal(sql(`select count(*) from private.school_placements where student_id=${uuid(student)}`),'0');
    assert.equal(sql(`select count(*) from institutional_memberships where person_id=${uuid(student)}`),'0');
  };
  denied(redeem(a.late,late),'institutional_join_code_unavailable');
  noPlacement(a.late);
  // The existing operator RPC is independent of dashboard discovery. Run the
  // real Edge modules with simulated Auth, binding the SDK to this fixture.
  // No network calls or browser-side operator controls are involved.
  async function discovery(visible) {
    const origin='https://isolated.invalid';
    const actor=id(a.admin),session=id(a.admin+100);
    const claims={sub:actor,session_id:session,aal:'aal2',aud:'authenticated',
      iss:origin+'/auth/v1',exp:Math.floor(Date.now()/1000)+3600};
    const bearer=token(a.admin,claims);
    const client={
      auth:{getUser:async()=>({data:{user:{id:actor}}}),getClaims:async()=>({data:{claims}})},
      from(table){
        assert.equal(table,'profiles');
        return {select(){return this},eq(key,value){
          assert.equal(key,'id');
          assert.equal(value,actor);
          return this;
        },maybeSingle:async()=>({data:JSON.parse(sql(`select json_build_object('role',role,'account_status',account_status)
          from public.profiles where id=${uuid(a.admin)}`))})};
      },
      async rpc(name,args){
        if(name==='service_validate_active_session'){
          assert.equal(args.p_user_id,actor);
          assert.equal(args.p_session_id,session);
          return {data:result(`validate_active_session(${quote(actor)},${quote(session)})`)==='t'};
        }
        assert.equal(args.p_actor,actor);
        if(name==='service_list_staff_invites_14b')
          return {data:JSON.parse(service(`select coalesce(json_agg(r),'[]') from public.service_list_staff_invites_14b(${quote(actor)}) r`))};
        assert.equal(args.p_session,session);
        if(name==='service_reserve_session_rate_budgets')
          return {data:data(`reserve_session_rate_budgets(${quote(actor)},${quote(session)},${json(args.p_costs)})`)};
        assert.equal(name,'service_beta_configuration_19');
        assert.equal(args.p_school,a.schoolId);
        assert.equal(args.p_action,'configuration');
        assert.equal(Object.keys(args.p_fields).length,0);
        return {data:configuration(a)};
      },
    };
    async function request(route,body,status) {
      const {handler,messages}=localEdge(route,client,{SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
        HAIEDU_RATE_BUDGETS_MODE:'off',HAIEDU_INSTITUTIONAL_BETA_MODE:visible?'rehearsal-v1':'off'});
      const response=await handler(new Request(origin+'/'+route,{method:'POST',
        headers:{authorization:'Bearer '+bearer,'content-type':'application/json'},body:JSON.stringify(body)}));
      assert.equal(response.status,status,route);
      assert.deepEqual(messages,[]);
      return response.json();
    }
    const list=await request('manage-staff-invitation',{action:'list'},200);
    assert.deepEqual(list.betaTools,visible?{actorId:actor}:undefined);
    const report=await request('institutional-beta',{action:'configuration',schoolId:a.schoolId},visible?200:503);
    if(visible)assert.deepEqual(report.data,configuration(a));
    else assert.equal(report.error,'beta_service_unavailable');
    return list.invitations;
  }
  // Operational writes only go through the supported services. The fixture
  // independently checks the original offers, admissions and immutable audit.
  const receipts=()=>JSON.parse(sql(`select jsonb_object_agg(id,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'))
    from private.progression_audit r where event in ('admission_decision','admission_consumed')`));
  const checkReceipts=(previous,added=0)=>{
    const next=receipts();
    assert.equal(Object.keys(next).length,Object.keys(previous).length+added);
    for(const [key,hash] of Object.entries(previous))assert.equal(next[key],hash,'changed admission receipt');
    return next;
  };
  function pending(s,offer,admissionId,expected) {
    const invitation=s===a;
    const table=invitation?'institutional_invitations':'institutional_join_codes';
    const student=invitation?'recipient_user_id':'used_by';
    const state=sql(`select o.used_at is not null, o.revoked_at is not null, o.expires_at>now(),
      o.${student} is not distinct from ${!invitation&&expected!=='consumed'?'null':uuid(s.late)},
      d.cancelled_at is not null, d.consumed_at is not null,
      (select count(*) from public.institutional_class_enrollments e where e.student_id=d.student_id
        and e.school_id=d.school_id and e.class_id=d.class_id and e.status='active'),
      (select count(*) from private.school_placements p where p.student_id=d.student_id and p.school_id=d.school_id)
      from public.${table} o join private.beta_admissions_19 d on d.class_id=o.class_id and d.school_id=o.school_id
      where o.id=${quote(offer)} and d.id=${quote(admissionId)} and d.student_id=${uuid(s.late)}
      and d.school_id=${s.school} and d.assignment_id=${s.assignment}`);
    assert.equal(state,{pending:'f|f|t|t|f|f|0|0',cancelled:'f|f|t|t|t|f|0|0',consumed:'t|f|t|t|f|t|1|1'}[expected]);
  }
  function approve(s,student) {
    const fields=admission(s,student);
    const preview=data(decision(s,'preview',fields));
    assert.equal(preview.assignmentId,s.assignmentId);
    assert.deepEqual(preview.releaseUnits,releases.map(r=>[r.releaseId,r.unitId]));
    assert.equal(Date.parse(preview.deliveryUntil),Date.parse(deadline));
    const requestId=randomUUID();
    denied(decision(s,'approve',{...fields,requestId,revision:'c'.repeat(64)}),'admission_stale');
    const approved=decision(s,'approve',{...fields,requestId,revision:preview.revision});
    const record=data(approved);
    assert.deepEqual(data(approved),record);
    assert.equal(record.status,'approved');
    assert.equal(Date.parse(record.expiresAt),Date.parse(deadline));
    return {approved,record,requestId};
  }
  const first=approve(a,a.late);
  const cancelled=first.record.admissionId;
  const code=digest();
  const codeId=result(join(b,code));
  const second=approve(b,b.late);
  const grant=second.record.admissionId;
  const staff=await discovery(true);
  pending(a,lateId,cancelled,'pending');
  pending(b,codeId,grant,'pending');
  const before=receipts();
  assert.equal(Object.keys(before).length,2);
  assert.deepEqual(await discovery(false),staff);
  assert.deepEqual(data(first.approved),first.record);
  assert.deepEqual(data(second.approved),second.record);
  denied(decision(a,'cancel',{admissionId:cancelled,requestId:first.requestId}),'admission_conflict');
  checkReceipts(before);
  pending(a,lateId,cancelled,'pending');
  pending(b,codeId,grant,'pending');
  console.log('PASS disabling discovery hid beta tools and preserved both pending offers and original approval receipts');

  // While hidden, A cancels an approval without revoking the underlying
  // invitation. B completes its approved offer through the ordinary join.
  const withdrawal=decision(a,'cancel',{admissionId:cancelled,requestId:randomUUID()});
  await race(asService(withdrawal),asService(redeem(a.late,late)),/institutional_join_code_unavailable/);
  const status=data(withdrawal);
  assert.equal(status.status,'cancelled');
  assert.deepEqual(data(withdrawal),status);
  denied(redeem(a.late,late),'institutional_join_code_unavailable');
  noPlacement(a.late);
  pending(a,lateId,cancelled,'cancelled');
  const withdrawn=checkReceipts(before,1);
  denied(joinWith(22,code),'institutional_join_code_unavailable');
  noPlacement(22);
  checkEnrollment(b,b.late,data(joinWith(b.late,code)));
  denied(joinWith(b.late,code),'institutional_join_code_unavailable');
  denied(decision(b,'cancel',{admissionId:grant,requestId:randomUUID()}),'42501');
  pending(b,codeId,grant,'consumed');
  const hidden=checkReceipts(withdrawn,1);
  assert.equal(configuration(a).status,'reviewed');
  assert.equal(configuration(b).status,'stale');
  assert.deepEqual(await discovery(false),staff);
  console.log('PASS hidden discovery retained the admission guard, cancelled A once and enrolled B once');

  assert.deepEqual(await discovery(true),staff);
  // An approval replay is a historical receipt. It must not reactivate an
  // earlier cancellation or create a second grant for a completed enrollment.
  assert.deepEqual(data(first.approved),first.record);
  assert.deepEqual(data(withdrawal),status);
  assert.deepEqual(data(second.approved),second.record);
  denied(redeem(a.late,late),'institutional_join_code_unavailable');
  pending(a,lateId,cancelled,'cancelled');
  pending(b,codeId,grant,'consumed');
  checkReceipts(hidden);
  const replacement=approve(a,a.late);
  assert.notEqual(replacement.record.admissionId,cancelled);
  pending(a,lateId,replacement.record.admissionId,'pending');
  noPlacement(a.late);
  const reapproved=checkReceipts(hidden,1);
  checkEnrollment(a,a.late,data(redeem(a.late,late)));
  denied(redeem(a.late,late),'invitation_unavailable');
  assert.equal(configuration(a).status,'stale');
  const settled=checkReceipts(reapproved,1);
  assert.deepEqual(data(replacement.approved),replacement.record);
  assert.deepEqual(data(withdrawal),status);
  pending(a,lateId,replacement.record.admissionId,'consumed');
  pending(b,codeId,grant,'consumed');
  checkReceipts(settled);
  assert.equal(sql(`select count(*) from private.beta_admissions_19
    where cancelled_at is null and consumed_at is null`),'0');
  console.log('PASS restored discovery retained all six audit records, one placement per offer and no pending approval');
  for (const s of schools) {
    assert.equal(data(`year_workspace_185(${scope(s,s.late)})`).context.summary.subjects[0].state,'enrolled');
    reviewConfiguration(s,3);
    assert.equal(sql(`select valid_to from institutional_class_enrollments
      where student_id=${uuid(s.late)} and status='active'`),deadline);
    assert.equal(sql(`select count(*) from private.progression_audit where event='admission_consumed' and school_id=${s.school}`),'1');
  }
  console.log('PASS late joins require exact approvals, admission cancellation and receipt replay, placement and configuration recheck');
  // Fresh control school after installation. No school-year adoption or review.
  const control=provisionSchool(21,23);
  const revoked=digest();
  const invitationId=result(invitation(control,24,revoked));
  const revoke=actor=>`revoke_institutional_invitation_14b(${uuid(actor)},${quote(invitationId)})`;
  assert.equal(result(revoke(a.admin)),'f');
  assert.equal(result(revoke(control.teacher)),'t');
  denied(redeem(24,revoked),'invitation_unavailable');
  noPlacement(24);
  const untouched=digest();
  result(join(control,untouched));
  checkEnrollment(control,24,data(joinWith(24,untouched)));
  assert.equal(sql(`select count(*) from private.school_placements where school_id=${control.school}`),'0');
  assert.equal(sql(`select valid_to is null from teacher_assignments where id=${control.assignment}`),'t');
  console.log('PASS legacy control school unchanged, revocation restricted to authorized staff');
});
