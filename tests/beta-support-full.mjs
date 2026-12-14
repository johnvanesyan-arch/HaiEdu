// Full application baseline and synthetic institutions in an isolated PostgreSQL
// cluster. No host ports, provider credentials, endpoints or real identities.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

const read=path=>readFileSync(path,'utf8');
const hash=source=>createHash('sha256').update(source).digest('hex');
const plan=JSON.parse(read('supabase/updates/plan.json'));
function checked(file,sha=plan.baselineFiles[file]){
  const text=read(file);
  assert.equal(hash(text),sha,file);
  return text;
}
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const json=value=>quote(JSON.stringify(value));
const beta=()=>['00-assignment-window','01-configuration','02-support','03-inbox','04-late-admission']
  .map(file=>read('supabase/releases/sprint-19/'+file+'.sql'));
const sources=beta();

await withYearPostgres(async({sql:source,uuid,restoreInFreshCluster})=>{
  let sql=source;
  assert.equal(sql('show server_version_num'),'170006');
  assert.equal(sql('show listen_addresses'),'');
  const baseline=checked('supabase/baseline/schema.sql');
  // The stock local image lacks pg_cron. Keep its stand-in relations and
  // every application trigger, policy, update and grant in the rehearsal.
  const cron='CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;';
  assert.equal(baseline.split(cron).length,2);
  sql([
    'set client_min_messages=warning;',
    read('tests/fixtures/fresh-baseline-provider.sql'),
    read('tests/fixtures/year-full-schema-providers.sql'),
    "set haiedu.fresh_baseline='local-empty-v1';",
    baseline.replace(cron,''),
    checked('supabase/baseline/technical-seed.sql'),
    ...plan.updates.map(({file,sha256})=>'begin;\n'+checked(file,sha256)+'\ncommit;'),
    `with seed as (insert into auth.users(id,created_at,email_confirmed_at)
      values(${uuid(10)},now(),now()) returning id)
      insert into public.profiles(id,role) select id,'admin' from seed;
      insert into auth.sessions(id,user_id,aal) values (${uuid(110)},${uuid(10)},'aal2');`,
    read('tests/fixtures/year-full-schema-seed.sql'),
    `insert into auth.users(id,created_at,email_confirmed_at) values(${uuid(20)},now(),now());`,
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

  function permissions(){
    assert.equal(sql(`select count(*),bool_and(relrowsecurity and
        not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') and
        not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') and
        not has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
      from pg_class where relnamespace='private'::regnamespace and relkind='r' and relname ~ '^beta_.*_19$';`),'4|t');
    assert.equal(sql(`select count(*),bool_and(has_function_privilege('service_role',oid,'EXECUTE')
        and not has_function_privilege('anon',oid,'EXECUTE')
        and not has_function_privilege('authenticated',oid,'EXECUTE'))
      from pg_proc where pronamespace='public'::regnamespace and proname ~ '^service_beta_.*_19$';`),'5|t');
    assert.equal(sql(`select count(*) from pg_proc where pronamespace='private'::regnamespace
      and proname ~ '_19$' and (has_function_privilege('anon',oid,'EXECUTE')
        or has_function_privilege('authenticated',oid,'EXECUTE'));`),'0');
  }
  permissions();
  const service=expression=>JSON.parse(sql('set role service_role; select public.service_'+expression+';'));
  const betaCall=(route,actor,school,action,fields)=>`beta_${route}_19(${uuid(actor)},${uuid(actor+100)},
    ${school===null?'null':uuid(school)},${quote(action)},${json(fields)})`;
  const call=(...args)=>service(betaCall(...args));
  function denied(...args){
    sql(`set role service_role; do $check$ begin
      perform public.service_${betaCall(...args)};
      raise exception 'unexpected success' using errcode='XX000';
    exception when insufficient_privilege then null; end $check$;`);
  }
  const inbox=()=>call('inbox',10,null,'supportSchools',{offset:0});
  const tickets=(actor,school)=>call('support',actor,school,'supportList',{offset:0}).cases;
  const open=(actor,school,n,category)=>call('support',actor,school,'supportOpen',{requestId:id(n),category});
  const change=(actor,school,action,{caseId,revision},n,fields={})=>call('support',actor,school,action,
    {caseId,revision,requestId:id(n),...fields});
  const config=(actor,school)=>call('configuration',actor,school,'configuration',{});
  const schoolA=(method,...args)=>service(method+'_185('+[uuid(11),uuid(111),uuid(1),...args].join(',')+')');

  const deadlines=service(`beta_bound_assignments_19(${uuid(12)},${uuid(112)},${uuid(2)},${uuid(33)})`);
  assert.equal(deadlines.status,'preview');
  assert.equal(deadlines.total,0,'an existing shorter assignment window must remain unchanged');
  // A new school can report setup problems before year activation. The other
  // school's private case stays invisible even to the platform administrator.
  const local=open(11,1,701,'access');
  const issue=open(12,2,702,'privacy');
  assert.deepEqual(tickets(10,1),[]);
  assert.equal(tickets(10,2)[0].caseId,issue.caseId);
  assert.equal(tickets(10,2)[0].canClaim,true);
  assert.deepEqual(tickets(11,1),[local]);
  assert.deepEqual(inbox().schools.map(c=>[c.schoolId,c.pending,c.urgent]),[[id(2),1,1]]);
  const sent=change(11,1,'supportEscalate',local,703);
  assert.deepEqual(inbox().schools.map(c=>[c.schoolId,c.pending,c.urgent]),[[id(2),1,1],[id(1),1,0]]);
  function boundaries(){
    denied('inbox',11,null,'supportSchools',{offset:0});
    denied('support',11,2,'supportList',{offset:0});
    denied('support',12,1,'supportList',{offset:0});
    denied('support',13,1,'supportList',{offset:0});
    denied('support',16,1,'supportList',{offset:0});
    denied('support',11,1,'supportClaim',{caseId:issue.caseId,revision:1,requestId:id(705)});
    denied('configuration',10,1,'configuration',{});
    denied('configuration',12,1,'configuration',{});
  }
  boundaries();
  const assigned=change(10,2,'supportClaim',issue,706);
  const fixed=change(10,2,'supportResolve',assigned,707,{resolution:'corrected'});
  assert.deepEqual(inbox().schools.map(c=>c.schoolId),[id(1)]);
  const closed=change(12,2,'supportClose',fixed,708);
  assert.equal(closed.status,'closed');
  const work=change(10,1,'supportClaim',sent,709);
  assert.equal(work.status,'investigating');
  assert.equal(inbox().schools[0].pending,1);
  sql(`update auth.sessions set aal='aal1' where id=${uuid(110)}`);
  denied('inbox',10,null,'supportSchools',{offset:0});
  denied('support',10,1,'supportList',{offset:0});
  sql(`update auth.sessions set aal='aal2' where id=${uuid(110)}`);
  console.log('PASS escalated-only inbox, urgency, school selection, active investigation, school closure and role denials');

  // School A progresses the original two eligible students, while school B
  // retains its legacy evidence. No direct beta writes to membership or seats.
  sql(`begin;
    insert into private.school_year_context(school_id,current_year_id,enabled)
      values (${uuid(1)},${uuid(31)},true);
    insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
      values(${uuid(61)},${uuid(1)},${uuid(31)},${uuid(41)},'A',${uuid(11)});
    insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,
        student_membership_id,created_by) values
      ${[16,17,18].map(i=>'('+[i+55,1,31,61,i,i+10,11].map(uuid).join(',')+')').join(',')};
    commit;`);
  const {yearId}=schoolA('setup_year',"'Upcoming'",'current_date','current_date+364');
  const year=quote(yearId);
  schoolA('setup_school_class',year,uuid(42),"'A'",uuid(61));
  const choices=[71,72].map(n=>({placementId:id(n),subjectIds:[id(51)]}));
  const {planId,revision}=schoolA('preview_progression',year,json(choices));
  const signed=[quote(planId),quote(revision)];
  schoolA('confirm_progression',...signed,'false');
  assert.equal(schoolA('stage_progression',quote(planId),uuid(900),10).processed,3);
  assert.equal(schoolA('activate_progression',...signed).yearId,yearId);
  assert.equal(config(11,1).reviewable,false);
  const room=service(`create_subject_classroom_185(${uuid(13)},${uuid(113)},${uuid(1)},${year},${uuid(83)},'A')`);
  assert.equal(room.status,'created');
  assert.equal(service('run_year_enrollment_185(10)').enrolled,2);
  const preview=config(11,1);
  assert.equal(preview.reviewable,true,JSON.stringify(preview.missing));
  assert.equal(preview.yearId,yearId);
  assert.equal(preview.routes.length,1);
  const [route]=preview.routes;
  assert.equal(route.classId,room.classId);
  assert.equal(route.programmeId,id(83));
  assert.equal(route.approved,2);
  assert.equal(route.enrolled,2);
  assert.equal(route.releaseId,sql("select id from curriculum_releases where release_key='syn'"));
  assert.deepEqual(route.unitIds,[sql("select unit_id from curriculum_release_units where unit_code_snapshot='SYN_U1'")]);
  const review=()=>call('configuration',11,1,'reviewConfiguration',{requestId:id(710),revision:preview.revision});
  const reviewed=review();
  assert.equal(reviewed.status,'reviewed');
  assert.equal(reviewed.launchAllowed,false);
  assert.deepEqual(review(),reviewed);
  assert.equal(sql(`select count(*) from private.beta_configuration_log_19`),'1');
  console.log('PASS incomplete school, two approved seats, exact current year, programme, release and unit, reviewed with launch blocked');

  // Approval alone cannot grant a late arrival access. A cancelled approval
  // stays cancelled after restore, even if a client replays its earlier receipt.
  const groupId=sql(`select school_class_id from private.subject_classrooms where class_id=${quote(room.classId)}`);
  const admission={groupId,classId:room.classId,studentId:id(20)};
  denied('admission',11,1,'preview',{...admission,groupId:id(65)});
  const proposal=call('admission',11,1,'preview',admission);
  assert.deepEqual(proposal.releaseUnits,[[route.releaseId,route.unitIds[0]]]);
  const approve=()=>call('admission',11,1,'approve',{...admission,revision:proposal.revision,requestId:id(720)});
  const approved=approve();
  assert.equal(approved.status,'approved');
  const cancel=()=>call('admission',11,1,'cancel',{admissionId:approved.admissionId,requestId:id(721)});
  const cancelled=cancel();
  assert.equal(cancelled.status,'cancelled');
  function checkCancelled(){
    assert.equal(sql(`select count(*) from private.beta_admissions_19 where id=${quote(approved.admissionId)}
      and consumed_at is null and cancelled_at is not null and enrollment_id is null`),'1');
    assert.equal(sql(`select count(*) from institutional_memberships where person_id=${uuid(20)}`),'0');
    assert.equal(sql(`select count(*) from institutional_class_enrollments where student_id=${uuid(20)}`),'0');
  }
  checkCancelled();
  assert.deepEqual(config(11,1),reviewed);
  console.log('PASS approval and cancellation without membership, enrollment or release change');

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
  const queues=()=>[inbox(),tickets(11,1),tickets(12,2),tickets(10,1),tickets(10,2)];
  const original=fingerprint();
  const before=queues();
  restoreInFreshCluster(roles,restored=>{
    sql=restored;
    assert.equal(fingerprint(),original);
    permissions();
    boundaries();
    assert.deepEqual(queues(),before);
    assert.deepEqual(approve(),approved);
    assert.deepEqual(cancel(),cancelled);
    checkCancelled();
    assert.deepEqual(config(11,1),reviewed);
    assert.deepEqual(review(),reviewed);
    assert.deepEqual(open(12,2,702,'privacy'),issue);
    assert.deepEqual(change(10,1,'supportClaim',sent,709),work);
    assert.deepEqual(change(12,2,'supportClose',fixed,708),closed);
    assert.equal(fingerprint(),original,'replay changed the restored data');
  });
  assert.equal(hash(beta().join('')),hash(sources.join('')),'candidate changed during rehearsal');
  console.log('PASS restored',original.split('\n').length,'table digests, role denials, permissions, queues, reviewed configuration and receipt replay');
  console.log('PASS beta steps 00–04 SHA-256',hash(sources.join('')));
});
