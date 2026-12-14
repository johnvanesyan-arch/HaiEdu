// Full application baseline and synthetic institutions in an isolated PostgreSQL
// cluster. No host ports, provider credentials, endpoints or real identities.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

const read=path=>readFileSync(path,'utf8');
const hash=source=>createHash('sha256').update(source).digest('hex');
const updatePlan=JSON.parse(read('supabase/updates/plan.json'));
function checked(file,sha=updatePlan.baselineFiles[file]){
  const text=read(file);
  assert.equal(hash(text),sha,file);
  return text;
}
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const json=value=>quote(JSON.stringify(value));
const beta=()=>['00-assignment-window','01-configuration','02-support','03-inbox','04-late-admission']
  .map(file=>read('supabase/releases/sprint-19/'+file+'.sql'));
const sources=beta();
assert.equal(hash(sources.join('')),'d49a672b820b239adb288463056951a6364432ccdda91439f650950b91b17276');

// Later isolated candidates can add assertions at the existing transfer
// and recovery checkpoints, with the same grants, constraints and fixtures.
export const rehearseProfile=(extend,extraDraftItems='')=>withYearPostgres(async({sql:source,uuid,race,restoreInFreshCluster})=>{
  let sql=source;
  assert.equal(sql('show server_version_num'),'170006');
  assert.equal(sql('show listen_addresses'),'');
  const baseline=checked('supabase/baseline/schema.sql');
  // The stock local image lacks pg_cron. Keep its stand-in relations and
  // every application trigger, policy, update and grant in the rehearsal.
  const cron='CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;';
  assert.equal(baseline.split(cron).length,2);
  // The shared fixture publishes empty blueprints. Put the item snapshots in
  // the draft publication step so all immutability checks remain active.
  const seed=read('tests/fixtures/year-full-schema-seed.sql');
  const drafts='  foreach purpose_value';
  const gates='  insert into curriculum_release_gate_checks';
  for(const marker of [drafts,gates])assert.equal(seed.split(marker).length,2);
  const items=read('tests/fixtures/profile-full-items.sql');
  const publish='  update assessment_blueprints set status=';
  assert.equal(items.split(publish).length,2);
  const withItems=seed.slice(0,seed.indexOf(drafts))
    +items.replace(publish,()=>extraDraftItems+publish)+seed.slice(seed.indexOf(gates));
  sql([
    'set client_min_messages=warning;',
    read('tests/fixtures/fresh-baseline-provider.sql'),
    read('tests/fixtures/year-full-schema-providers.sql'),
    "set haiedu.fresh_baseline='local-empty-v1';",
    baseline.replace(cron,''),
    checked('supabase/baseline/technical-seed.sql'),
    ...updatePlan.updates.map(({file,sha256})=>'begin;\n'+checked(file,sha256)+'\ncommit;'),
    `with seed as (insert into auth.users(id,created_at,email_confirmed_at)
      values(${uuid(10)},now(),now()) returning id)
      insert into public.profiles(id,role) select id,'admin' from seed;
      insert into auth.sessions(id,user_id,aal) values (${uuid(110)},${uuid(10)},'aal2');`,
    withItems,
  ].join('\n'));
  for(const name of ['sprint-18-managed-auth','sprint-18-auth-locks']){
    sql('set client_min_messages=warning;\n'+read('supabase/releases/'+name+'/forward.sql'));
  }
  const steps=['00-legacy-inventory','01-foundation','02-progression','02-setup','03-classrooms',
    '04-enrollment','05-year-context','06-workspace','07-backend','08-legacy-mapping','09-worker',
    '10-transitions','11-history','12-recovery','13-claim-closure'].map(file=>read('supabase/releases/sprint-18-5/'+file+'.sql'));
  assert.equal(hash(steps.join('')),'04e05dc5fb54fdf955f4be49b5e55de0f852336c41df4263006f21e3c0da52ab');
  sql([...steps.slice(1),...sources].join('\n')); // 00 is inventory only.
  console.log('PASS baseline, synthetic fixture, managed Auth candidates, year package and all five beta steps');

  const session=actor=>uuid(actor+100);
  const query=(fn,...args)=>'select public.service_'+fn+'_185('+args.join(',')+');';
  const invoke=(fn,...args)=>JSON.parse(sql('set role service_role;'+query(fn,...args)));
  const rpc=(actor,school,fn,...args)=>invoke(fn,uuid(actor),session(actor),uuid(school),...args);
  const admin=(fn,...args)=>rpc(11,1,fn,...args);
  const workspace=(actor,school=1)=>rpc(actor,school,'year_workspace');
  const access=(actor,school)=>invoke('year_access',uuid(actor),session(actor),school?uuid(school):'null');
  const schoolB=(fn,...args)=>rpc(12,2,fn,...args);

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
  const year=quote(yearId);
  admin('setup_school_class',year,uuid(42),"'A'",uuid(61));
  const choices=[71,72].map(n=>({placementId:id(n),subjectIds:[id(51)]}));
  const {planId,revision,total}=admin('preview_progression',year,json(choices));
  assert.equal(total,3);
  const plan=quote(planId), signature=[plan,quote(revision)];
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
  const manifest={
    evidenceId:id(301),
    groups:[{id:id(65),gradeId:id(42),designation:'B'}],
    rooms:[{classId:id(201),groupId:id(65),assignmentId:id(202),creatorId:id(15)}],
    placements:[{id:id(74),studentId:id(19),membershipId:id(29),groupId:id(65)}]
  };
  const mapping=(action,request,body)=>rpc(12,2,'year_mapping',uuid(33),quote(action),uuid(request),json(body));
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
  sql(`insert into learning_sessions(id,student_id,unit_code,mode,status,planned_item_count,
    curriculum_release_id,assessment_blueprint_id,provenance_status)
    select ${uuid(208)},${uuid(16)},'SYN_U1','diagnostic','active',2,curriculum_release_id,id,'exact'
      from assessment_blueprints where blueprint_key='syn_diagnostic';`);
  sql(`insert into public.learning_session_items(id,session_id,ordinal,skill_id,item_id)
    select x.uid,${uuid(208)},x.n,i.skill_id,i.id
    from (values (${uuid(807)}::uuid,1,${uuid(805)}::uuid),(${uuid(808)},2,${uuid(806)})) x(uid,n,iid)
      join public.items i on i.id=x.iid;
    insert into public.attempts(id,student_id,item_id,skill_id,response,score,correct,learning_session_id,learning_session_item_id)
    select case ordinal when 1 then ${uuid(809)}::uuid else ${uuid(810)}::uuid end,${uuid(16)},item_id,skill_id,
      '{"synthetic":true}',1,true,session_id,id from public.learning_session_items where session_id=${uuid(208)};
    update public.learning_session_items i set attempt_id=a.id,correct=a.correct,answered_at=a.created_at
      from public.attempts a where i.id=a.learning_session_item_id and i.session_id=${uuid(208)};
    update public.learning_sessions set answered_count=2,correct_count=2 where id=${uuid(208)};
    update public.learning_sessions set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id in (${uuid(207)},${uuid(208)})`);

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
  const roles=read('tests/fixtures/fresh-baseline-provider.sql').split('\n').filter(line=>
    /^(CREATE ROLE |ALTER ROLE |GRANT .* TO authenticator;|GRANT CREATE ON DATABASE )/.test(line)).join('\n');
  // Both diagnostics predate the candidate. A has two reciprocal answer
  // records. B has none, which must never imply evidence for either skill.
  assert.equal(sql(`select count(*) from learning_sessions where status='completed'
    and model_provenance_status='exact' and academic_context_status='exact'`),'2');
  const candidates=()=>['00-profile','01-links'].map(name=>read('supabase/releases/sprint-23/'+name+'.sql'));
  const release=sql("select id from curriculum_releases where release_key='syn'");
  const first=sql("select id from skills where code='SYN_S1'");
  const original=fingerprint();
  const packageSql=candidates();
  sql(packageSql.join('\n'));
  assert.deepEqual(fingerprint().split('\n').filter(line=>!line.startsWith('private.prerequisite_links_23|')),
    original.split('\n'));
  console.log('PASS installed both profile steps with all pre-existing data unchanged');

  function permissions(){
    assert.equal(sql(`select relrowsecurity and not exists(
        select from unnest(array['anon','authenticated','service_role']) r
        where has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
      from pg_class c where oid='private.prerequisite_links_23'::regclass`),'t');
    assert.equal(sql(`select count(*) from pg_proc where pronamespace in ('private'::regnamespace,'public'::regnamespace)
      and proname ~ '_23$' and (has_function_privilege('anon',oid,'EXECUTE')
        or has_function_privilege('authenticated',oid,'EXECUTE'))`),'0');
    assert.equal(sql(`select string_agg(proname,',' order by proname) from pg_proc
      where pronamespace='public'::regnamespace and proname ~ '_23$'
        and has_function_privilege('service_role',oid,'EXECUTE') and not prosecdef`),
      'service_learner_links_23,service_learner_profile_23');
  }
  const call=(fn,who,offset=0,owner=who)=>
    `public.service_learner_${fn}_23(${uuid(who)},${session(owner)},${offset})`;
  const fetchPage=(...args)=>JSON.parse(sql('set role service_role; select '+call(...args)+';'));
  const profile=(who,offset)=>fetchPage('profile',who,offset);
  const links=(who,offset)=>fetchPage('links',who,offset);
  function denied(role,expression,state='42501'){
    return `set role ${role}; do $check$ begin
      perform ${expression};
      raise exception 'expected denial' using errcode='XX000';
      exception when sqlstate '${state}' then null;
    end $check$; reset role;`;
  }
  function boundaries(){
    for(const fn of ['profile','links']){
      sql([
        ...['anon','authenticated'].map(role=>denied(role,call(fn,16))),
        ...[10,11,13,18].map(actor=>denied('service_role',call(fn,actor))),
        denied('service_role',call(fn,16,0,17)),
        ...[-1,100001,'null'].map(offset=>denied('service_role',call(fn,16,offset),'22023')),
      ].join('\n'));
    }
  }
  const page=(data,offset=0,hasMore=false)=>({role:'student',readOnly:true,offset,hasMore,...data});
  permissions();
  boundaries();
  assert.deepEqual(profile(17),page({events:[]}));
  assert.deepEqual(links(17),page({links:[]}));
  assert.deepEqual(links(16),page({links:[]}));
  assert.deepEqual(profile(16,1),page({events:[]},1));
  const diagnostic=profile(16);
  const control=profile(19);
  const skill1={skillId:first,name:'Synthetic'};
  const skill2={skillId:id(801),name:'Second skill'};
  const unitId=sql("select id from units where code='SYN_U1'");
  const blueprints=JSON.parse(sql(`select jsonb_object_agg(purpose,id) from assessment_blueprints
    where curriculum_release_id=${quote(release)}`));
  function assertEvent(event,school,scope,mode,skills,passed=null){
    assert.ok(Number.isFinite(Date.parse(event.completedAt)));
    assert.deepEqual(event,{
      schoolId:id(school),schoolName:'Synthetic school '+school,scope,
      yearId:school===1?yearId:id(33),yearLabel:school===1?'Upcoming':'Current',
      grade:8,subjectId:id(51),subject:'Synthetic',programmeId:id(83),
      releaseId:release,releaseNumber:1,unitId,unitTitle:'Synthetic unit',blueprintId:blueprints[mode],
      modelId:id(206),modelVersion:'Fixture',completedAt:event.completedAt,mode,skills,passed,
    });
  }
  assert.equal(diagnostic.events.length,1);
  assert.equal(control.events.length,1);
  const [evidence]=diagnostic.events;
  assertEvent(evidence,1,'current','diagnostic',[skill1,skill2]);
  assertEvent(control.events[0],2,'current','diagnostic',[]);
  assert.deepEqual(diagnostic,page({events:[evidence]}));
  assert.deepEqual(control,page({events:[control.events[0]]}));
  console.log('PASS service and browser permissions, role and session boundaries, two schools and exact answer evidence');

  const decision=(version,action)=>sql(`insert into private.prerequisite_links_23(
      source_release,source_skill,target_release,target_skill,version,decision,decision_id,review_sha256)
    values (${quote(release)},${quote(first)},${quote(release)},${uuid(801)},${version},
      ${quote(action)},${uuid(950+version)},repeat('a',64))`);
  const endpoint=skill=>({releaseId:release,releaseNumber:1,grade:8,subject:'Synthetic',...skill});
  const expectedLink=version=>page({links:[{source:endpoint(skill1),target:endpoint(skill2),version}]});
  decision(1,'approve');
  assert.deepEqual(links(16),expectedLink(1));
  assert.deepEqual(links(19),page({links:[]}));
  decision(2,'withdraw');
  assert.deepEqual(links(16),page({links:[]}));
  decision(3,'approve');
  assert.deepEqual(links(16),expectedLink(3));
  assert.deepEqual(links(16,1),page({links:[]},1));
  console.log('PASS only evidenced endpoints eligible, approval, withdrawal and renewed approval');

  // Resolve SQL lazily so history checks use the restored cluster too.
  const extra=await extend?.({sql:statement=>sql(statement),race,denied,fingerprint,release,yearId,unitId,first,blueprints});
  // A later candidate may add practice evidence for the control student.
  // The original event must still match before and after recovery.
  const expectedControl=page({events:[...(extra?.controlPractice??[]),...control.events]});
  const draft=admin('preview_departure',uuid(26),"'SYN-2'");
  assert.equal(draft.blocked,false);
  const offer=admin('confirm_departure',uuid(26),quote(draft.destination),quote(draft.revision),uuid(916));
  assert.equal(offer.status,'offered');
  const transfer=quote(offer.caseId);
  const receiving=schoolB('preview_transfer',transfer,uuid(65));
  const accepted=schoolB('accept_transfer',transfer,uuid(65),quote(receiving.revision),uuid(919));
  assert.equal(accepted.status,'accepted');
  const earlier=page({events:[{...evidence,scope:'history'}]},20);
  assert.deepEqual(profile(16),{...earlier,offset:0});
  assert.deepEqual(links(16),expectedLink(3));
  const received=workspace(12,2).students.find(s=>s.id===id(16));
  assert.equal(received.groupId,id(65));
  assert.deepEqual(workspace(16,2).context.summary.subjects,[]);
  const approval=query('approve_placement_subject',uuid(12),uuid(112),uuid(2),quote(received.placementId),uuid(51));
  assert.match(sql('set role service_role;'+approval),/^[a-f0-9-]{36}$/);
  const jobs=[worker(),worker(),worker()];
  assert.equal(jobs.reduce((n,j)=>n+(j.enrolled??0),0),1);
  assert.equal(jobs.at(-1).status,'idle');

  const practiceRows=n=>`insert into learning_sessions(student_id,unit_code,mode,target_skill_id,status,planned_item_count,
    curriculum_release_id,assessment_blueprint_id,provenance_status,completed_at)
    select ${uuid(16)},'SYN_U1','practice',${uuid(801)},'completed',1,curriculum_release_id,id,'exact',now()
      from assessment_blueprints cross join generate_series(1,${n}) where blueprint_key='syn_practice';`;
  sql(practiceRows(19));

  // A session-level result alone must not become a historical mastery claim.
  sql(`insert into academic_mastery_policy_versions(id,policy_key,version_number,status,maximum_mastery_attempts,
      review_required_after_failed_attempts,effective_from)
    values (${uuid(820)},'syn_mastery',820,'active',3,'{1,2}',now());
    insert into learning_sessions(id,student_id,unit_code,mode,status,planned_item_count,
      curriculum_release_id,assessment_blueprint_id,provenance_status,completed_at,
      academic_mastery_policy_id,mastery_attempt_number,assessment_result)
    values (${uuid(821)},${uuid(16)},'SYN_U1','mastery_check','completed',1,${quote(release)},
      ${quote(blueprints.mastery_check)},'exact',now(),${uuid(820)},1,'passed');`);
  assertEvent(profile(16).events[0],2,'current','mastery_check',[]);
  extra?.beforeMastery();
  sql(`insert into chapter_mastery_states(id,student_id,curriculum_release_id,unit_code,academic_mastery_policy_id,
      lifecycle_state,attempts_used,passed_on_attempt)
    values (${uuid(822)},${uuid(16)},${quote(release)},'SYN_U1',${uuid(820)},'mastery_passed',1,1);
    insert into mastery_check_attempts(chapter_mastery_state_id,learning_session_id,attempt_number,
      academic_mastery_policy_id,result,status,started_at,completed_at)
    select ${uuid(822)},id,mastery_attempt_number,academic_mastery_policy_id,assessment_result,status,
      started_at,completed_at from learning_sessions where id=${uuid(821)};`);
  const current=profile(16);
  assert.equal(current.events.length,20);
  assert.deepEqual(current,page({events:current.events},0,true));
  assertEvent(current.events[0],2,'current','mastery_check',[],true);
  for(const event of current.events.slice(1))assertEvent(event,2,'current','practice',[]);
  console.log('PASS mastery shown only after a matching exact attempt');
  assert.deepEqual(profile(16,20),earlier);
  // All supporting answers now fall outside the first page of events.
  assert.deepEqual(links(16),expectedLink(3));

  // Measure inside PostgreSQL to exclude Docker process startup. Record
  // descriptive samples only. The shared worker has no latency guarantee.
  for(const extra of [0,179]){
    const timings=JSON.parse(sql(`begin;
    ${extra ? practiceRows(extra) : ''}
    analyze;
    set local role service_role;
    do $sample$
    declare
      started timestamptz;
      result jsonb;
      events_ms numeric[]:='{}';
      links_ms numeric[]:='{}';
    begin
      for i in 1..10 loop
        started:=clock_timestamp();
        result:=${call('profile',16)};
        events_ms:=array_append(events_ms,round(extract(epoch from clock_timestamp()-started)*1000,2));
        if jsonb_array_length(result->'events') is distinct from 20 then raise exception 'profile_sample'; end if;
        started:=clock_timestamp();
        result:=${call('links',16)};
        links_ms:=array_append(links_ms,round(extract(epoch from clock_timestamp()-started)*1000,2));
        if jsonb_array_length(result->'links') is distinct from 1 then raise exception 'link_sample'; end if;
      end loop;
      perform set_config('haiedu.profile_timings',json_build_object('events',events_ms,'links',links_ms)::text,true);
    end $sample$;
    select current_setting('haiedu.profile_timings');
    rollback;`));
    console.log('PostgreSQL wall times in ms for',21+extra,'synthetic completions',JSON.stringify(timings));
  }
  assert.deepEqual(profile(16,20),earlier);

  extra?.beforeDeparture({practiceRows});
  const active=quote(sql(`select id from institutional_memberships
    where person_id=${uuid(16)} and school_id=${uuid(2)} and status='active';`));
  const review=schoolB('preview_departure',active,'null');
  assert.equal(review.blocked,false);
  assert.equal(schoolB('confirm_departure',active,'null',quote(review.revision),uuid(925)).status,'ended');
  function historyOnly(){
    extra?.afterDeparture();
    assert.equal(access(16).yearAccess.historyOnly,true);
    assert.deepEqual(profile(16),page({events:current.events.map(e=>({...e,scope:'history'}))},0,true));
    assert.deepEqual(profile(16,20),earlier);
    assert.deepEqual(profile(16,21),page({events:[]},21));
    assert.deepEqual(profile(19),expectedControl);
    assert.deepEqual(profile(17),page({events:[]}));
    assert.deepEqual(links(16),expectedLink(3));
    assert.deepEqual(links(19),page({links:[]}));
  }
  const beforeRead=fingerprint();
  historyOnly();
  assert.equal(fingerprint(),beforeRead);
  console.log('PASS transfer, pagination and history-only departure with no data changes on read');
  restoreInFreshCluster(roles,restored=>{
    sql=restored;
    assert.equal(fingerprint(),beforeRead);
    permissions();
    boundaries();
    historyOnly();
    assert.equal(fingerprint(),beforeRead);
  });
  assert.equal(hash(candidates().join('')),hash(packageSql.join('')),'Sprint 23 candidate changed during rehearsal');
  console.log('PASS restored',beforeRead.split('\n').length,'table counts and digests, grants and service queries');
  console.log('PASS Sprint 23 SQL SHA-256',hash(packageSql.join('')));
});

if(process.argv[1]===fileURLToPath(import.meta.url))await rehearseProfile();
