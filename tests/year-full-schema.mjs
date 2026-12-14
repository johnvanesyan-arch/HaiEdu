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
  '04-enrollment','05-year-context','06-workspace','07-backend','08-legacy-mapping','09-worker'];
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
  // A single digest covers the complete rows, including the pre-existing
  // diagnostic, provenance, invitation, membership, and assignment IDs.
  const immutable=()=>sql(`select encode(sha256(convert_to(jsonb_build_array(
    (select jsonb_agg(id order by id) from auth.users),
    (select jsonb_agg(jsonb_build_array(id,user_id,aal) order by id) from auth.sessions),
    (select jsonb_agg(to_jsonb(p) order by id) from public.profiles p),
    (select jsonb_agg(to_jsonb(m) order by id) from public.institutional_memberships m),
    (select jsonb_agg(to_jsonb(l) order by id) from public.learning_sessions l),
    (select jsonb_agg(to_jsonb(b) order by id) from public.assessment_blueprints b),
    (select jsonb_agg(to_jsonb(c) order by id) from public.classes c where school_id=${uuid(2)}),
    (select jsonb_agg(to_jsonb(a) order by id) from public.teacher_assignments a where school_id=${uuid(2)}),
    (select jsonb_agg(to_jsonb(i) order by id) from public.institutional_invitations i where school_id=${uuid(2)})
  )::text,'UTF8')),'hex');`);
  const originDigest=immutable();
  assert.equal(sql(`select count(*) from learning_sessions where id=${uuid(207)} and student_id=${uuid(19)}
    and academic_context_status='exact' and institutional_class_enrollment_id=${uuid(204)}
    and teacher_assignment_id=${uuid(202)} and provenance_status='exact'
    and model_provenance_status='exact' and runtime_provenance_status='exact'`),'1');
  const navigation=actor=>JSON.parse(sql(`set role service_role;
    select public.service_student_learning_navigation(${uuid(actor)},${uuid(actor+100)});`)).contexts;
  const directory=(actor,archive=false)=>JSON.parse(sql(`set role service_role;
    select public.service_teacher_dashboard_directory(${uuid(actor)},${uuid(actor+100)},${archive});`)).classes;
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
  const originalClass=currentClass(19,15,id(201),id(33));
  assert.equal(originalClass.context.enrollmentId,id(204));
  assert.equal(originalClass.room.assignmentId,id(202));
  const legacyView=()=>sql(`set role service_role;
    select jsonb_agg(x) from public.service_list_student_onboarding_classes_14c(${uuid(15)},${uuid(2)}) x;`);
  const originalTeacher=legacyView();
  assert.equal(JSON.parse(originalTeacher)[0].class_id,id(201));
  // Run the application's existing RLS policies as the browser role.
  const browserReads=()=>sql(`begin read only;
    set local role authenticated;
    ${[13,15,16,19].map(actor=>`set local request.jwt.claim.sub=${uuid(actor)};
    select (select count(*) from classes where id=${uuid(201)}),
           (select count(*) from learning_sessions where id=${uuid(207)});`).join('\n')}
    commit;`);
  const originalAccess=browserReads();
  assert.equal(originalAccess,'0|0\n1|0\n0|0\n0|1');
  const beforeOne=inventory(1,31);
  const beforeTwo=inventory(2,33);
  assert.match(beforeTwo,/enrollments\|1\|/);
  assert.match(beforeTwo,/learning_sessions\|1\|/);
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
  assert.equal(newTables.length,16);
  for(const [table,restricted] of newTables)assert.equal(restricted,true,table);
  assert.equal(inventory(1,31),beforeOne);
  assert.equal(inventory(2,33),beforeTwo);
  assert.equal(immutable(),originDigest);
  assert.equal(browserReads(),originalAccess);
  assert.equal(sql(`select count(*),bool_and(has_function_privilege('service_role',oid,'EXECUTE')
    and not has_function_privilege('anon',oid,'EXECUTE')
    and not has_function_privilege('authenticated',oid,'EXECUTE'))
    from pg_proc where pronamespace='public'::regnamespace and proname ~ '^service_.*_185$'`),'19|t');
  const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
  const json=body=>literal(JSON.stringify(body));
  const query=(fn,...args)=>'select public.service_'+fn+'_185('+args.join(',')+');';
  const invoke=(fn,...args)=>JSON.parse(sql('set role service_role;'+query(fn,...args)));
  const rpc=(actor,school,fn,...args)=>invoke(fn,uuid(actor),uuid(actor+100),uuid(school),...args);
  const admin=(fn,...args)=>rpc(11,1,fn,...args);
  const workspace=(actor,school=1)=>rpc(actor,school,'year_workspace');
  const access=(actor,school)=>invoke('year_access',uuid(actor),uuid(actor+100),school?uuid(school):'null');
  assert.deepEqual(access(16),{});
  assert.deepEqual(access(12,2),{});
  console.log('PASS existing roster fingerprints and disabled-school response');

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
  for(const actor of [11,13,16]){
    assert.deepEqual(access(actor),{yearAccess:{actorId:id(actor),schoolId:id(1)}});
    assert.equal(workspace(actor).context.yearId,id(31));
  }
  assert.equal(workspace(16).context.summary.grade,7);
  const {yearId}=admin('setup_year',"'Upcoming'",'current_date','current_date+364');
  const year=literal(yearId);
  admin('setup_school_class',year,uuid(42),"'A'",uuid(61));
  const choices=[{placementId:id(71),subjectIds:[id(51)]},{placementId:id(72),outcome:'pending'}];
  const {planId,revision,total}=admin('preview_progression',year,json(choices));
  assert.equal(total,3);
  const plan=literal(planId), signature=[plan,literal(revision)];
  admin('confirm_progression',...signature,'false');
  const first=admin('stage_progression',plan,uuid(900),2);
  assert.equal(first.processed,2);
  assert.deepEqual(admin('stage_progression',plan,uuid(900),2),first);
  assert.equal(workspace(11).activePlan.processed,2);
  assert.equal(admin('stage_progression',plan,uuid(901),2).processed,1);
  const activation=query('activate_progression',uuid(11),uuid(111),uuid(1),...signature);
  const rolledBack=sql('begin; set local role service_role;'+activation+'set constraints all immediate; rollback;');
  assert.equal(JSON.parse(rolledBack).yearId,yearId);
  assert.equal(workspace(16).context.yearId,id(31));
  assert.equal(workspace(11).activePlan.status,'staged');
  const activated=admin('activate_progression',...signature);
  assert.equal(activated.yearId,yearId);
  assert.deepEqual(admin('activate_progression',...signature),activated);
  assert.equal(sql("select count(*) from private.progression_audit where event='activate'"),'1');
  assert.equal(workspace(16).context.summary.grade,8);
  assert.equal(workspace(16).context.summary.subjects[0].state,'classroom_missing');
  assert.equal(workspace(17).context.summary.placement,'pending');
  const past=rpc(16,1,'year_context',uuid(31));
  assert.equal(past.summary.grade,7);
  assert.equal(past.readOnly,true);
  assert.equal(workspace(11).context.summary.classCount,0);
  assert.equal(workspace(13).programmes[0].id,id(83));
  console.log('PASS administrator setup, resumable staging, rollback, activation, replay and archive');

  const create=actor=>rpc(actor,1,'create_subject_classroom',year,uuid(83),"'A'");
  const room=create(13);
  assert.equal(room.status,'created');
  assert.equal(create(13).classId,room.classId);
  const worker=()=>invoke('run_year_enrollment',10);
  const batch=worker();
  assert.equal(batch.status,'processed');
  assert.equal(batch.enrolled,1);
  assert.equal(worker().status,'idle');
  assert.equal(workspace(16).context.summary.subjects[0].state,'enrolled');
  const initialClass=currentClass(16,13,room.classId,yearId);
  assert.deepEqual(navigation(17),[]);
  console.log('PASS classroom creation, retry, worker enrollment and current dashboards');

  const claim=create(14);
  assert.equal(claim.status,'conflict');
  const preview=admin('review_teaching_claim',literal(claim.caseId));
  assert.equal(preview.impact.activeEnrollments,1);
  const result=admin('resolve_teaching_claim',literal(claim.caseId),literal(preview.revision),"'handover'","'Test handover'");
  assert.equal(result.status,'handover');
  assert.equal(workspace(14).context.summary.classes[0].classId,room.classId);
  assert.equal(workspace(13).context.summary.classes.length,0);
  const handedOver=currentClass(16,14,room.classId,yearId);
  assert.notEqual(handedOver.context.enrollmentId,initialClass.context.enrollmentId);
  assert.notEqual(handedOver.room.assignmentId,initialClass.room.assignmentId);
  assert.deepEqual(directory(13),[]);
  assert.equal(workspace(16).context.summary.subjects[0].state,'enrolled');
  assert.equal(inventory(2,33),beforeTwo);
  assert.equal(sql("select count(*) from auth.users"),'9');
  assert.equal(sql("select count(*) from auth.sessions"),'9');
  assert.equal(sql('select account_status from profiles where id='+uuid(18)),'suspended');
  console.log('PASS handover with active enrollment, suspended account and separate school intact');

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
  assert.deepEqual(mapping('stage',502,{...receipt,limit:1}),staged);
  assert.deepEqual(access(19),{});
  assert.equal(inventory(2,33),beforeTwo);
  const enabled=mapping('enable',503,receipt);
  assert.equal(enabled.status,'enabled');
  assert.deepEqual(mapping('enable',503,receipt),enabled);
  assert.equal(inventory(2,33),beforeTwo);
  assert.deepEqual(access(19),{yearAccess:{actorId:id(19),schoolId:id(2)}});
  const mappedTeacher=workspace(15,2).context.summary.classes;
  assert.deepEqual(mappedTeacher,[{title:'Original name',classId:id(201),assignmentId:id(202),subjectId:id(51)}]);
  const mappedStudent=workspace(19,2).context.summary;
  assert.equal(mappedStudent.grade,8);
  assert.equal(mappedStudent.designation,'B');
  assert.equal(mappedStudent.subjects[0].state,'enrolled');
  assert.equal(sql('select count(*) from institutional_class_enrollments where school_id='+uuid(2)),'1');
  console.log('PASS original school B class and enrollment preserved after reviewed migration and enablement');
  assert.equal(immutable(),originDigest);
  assert.equal(browserReads(),originalAccess);
  assert.equal(legacyView(),originalTeacher);
  assert.deepEqual(currentClass(19,15,id(201),id(33)),originalClass);
  sql(`set role service_role;
    do $$
    begin
      ${[[11,2],[13,2],[16,2],[12,1],[15,1],[19,1]].map(([actor,school])=>`
      begin
        perform public.service_year_workspace_185(${uuid(actor)},${uuid(actor+100)},${uuid(school)});
        raise exception 'cross-school read unexpectedly succeeded';
      exception when insufficient_privilege then null; end;`).join('\n')}
    end $$;`);
  console.log('PASS all 19 service grants, original policy reads and six cross-school denials');

  // The migrated school still has an unfinished diagnostic. Activation must
  // require the administrator to preserve it. The old grade remains read-only.
  const schoolB=(fn,...args)=>rpc(12,2,fn,...args);
  const next=schoolB('setup_year',"'Following'",'current_date+301','current_date+665');
  const target=literal(next.yearId);
  const repeat=schoolB('setup_school_class',target,uuid(42),"'C'",'null');
  const reviewB=schoolB('preview_progression',target,json([
    {placementId:id(74),outcome:'repeat',targetClassId:repeat.schoolClassId}
  ]));
  assert.equal(reviewB.unfinished,1);
  const signedB=[literal(reviewB.planId),literal(reviewB.revision)];
  sql(`set role service_role;
    do $$
    begin
      perform public.service_confirm_progression_185(${uuid(12)},${uuid(112)},${uuid(2)},${signedB.join(',')},false);
      raise exception 'unfinished work unexpectedly skipped';
    exception when raise_exception then
      if sqlerrm<>'unfinished_work_unresolved' then raise; end if;
    end $$;`);
  schoolB('confirm_progression',...signedB,'true');
  assert.equal(schoolB('stage_progression',signedB[0],uuid(904),10).processed,1);
  assert.equal(schoolB('activate_progression',...signedB).yearId,next.yearId);
  assert.equal(workspace(19,2).context.summary.designation,'C');
  assert.deepEqual(navigation(19),[]);
  assert.deepEqual(directory(15),[]);
  assert.deepEqual(directory(15,true),[{...originalClass.room,isActive:false}]);
  assert.deepEqual(currentClass(16,14,room.classId,yearId),handedOver);
  console.log('PASS current dashboard access removed on close and preserved in separate school');
  assert.equal(rpc(19,2,'year_context',uuid(33)).summary.designation,'B');
  assert.equal(workspace(16).context.yearId,yearId);
  sql(`do $$
    begin
      update public.learning_sessions set status='abandoned' where id=${uuid(207)};
      raise exception 'archived diagnostic update unexpectedly accepted';
    exception when raise_exception then
      if sqlerrm<>'year_read_only' then raise; end if;
    end $$;`);
  assert.equal(immutable(),originDigest);
  assert.equal(browserReads(),originalAccess);
  console.log('PASS migrated school rollover preserves unfinished diagnostic and rejects stale update');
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
  const views=[workspace(16),workspace(19,2),workspace(14),workspace(11)];
  restoreInFreshCluster(roles,restored=>{
    sql=restored;
    assert.equal(fingerprint(),original);
    assert.deepEqual(privateTables(),protectedTables);
    assert.equal(immutable(),originDigest);
    assert.equal(browserReads(),originalAccess);
    assert.deepEqual([workspace(16),workspace(19,2),workspace(14),workspace(11)],views);
    assert.deepEqual(directory(15,true),[{...originalClass.room,isActive:false}]);
    assert.deepEqual(currentClass(16,14,room.classId,yearId),handedOver);
    assert.deepEqual(navigation(19),[]);
    assert.equal(schoolB('activate_progression',...signedB).yearId,next.yearId);
    assert.equal(fingerprint(),original,'restore or replay changed the recovered state');
  });
  sql=source;
  assert.equal(fingerprint(),original);
  console.log('PASS independent application cluster restore, all',original.split('\n').length,'table digests, policy results, dashboards and activation replay');
  assert.equal(sourceDigest(candidates()),sourceDigest(sources),'candidate SQL changed during rehearsal');
  console.log('PASS candidate SQL SHA-256 (00-09, in order)',sourceDigest(sources));
});
