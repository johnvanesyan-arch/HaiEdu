// node tests/analytics24-postgrest.mjs runs against cached local images only.
// Auth is simulated. Scope, rate admission, SQL grants and both RPCs are real
// PostgreSQL/PostgREST calls inside the isolated test network namespace.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withYearPostgrest} from './fixtures/year-postgrest.mjs';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';
import {historySQL,historyLinkSQL,labelsSQL} from './fixtures/year-browser-backend.mjs';
import {endpoint,installYearBackend} from './fixtures/year-edge.mjs';
import {platformIdentity} from './fixtures/beta-school.mjs';
import {token} from './fixtures/session-rate-budget.mjs';
import {localEdge} from './fixtures/local-edge.mjs';
import {seedProfile} from './fixtures/profile-events.mjs';
import {analyticsAssignmentId,seedAnalytics} from './fixtures/analytics24.mjs';

const year=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const q=n=>"'"+id(n)+"'";
const schema=[
  fixtureSQL,platformIdentity,historySQL,labelsSQL,
  'grant select (id,role,account_status) on public.profiles to service_role;',
  year('02-progression'),year('02-setup'),classroomSQL,year('04-enrollment'),year('05-year-context'),
  year('06-workspace'),historyLinkSQL,
  `select public.service_create_subject_classroom_185(${q(13)},${q(113)},${q(1)},${q(31)},${q(81)},'A');
   select public.service_approve_placement_subject_185(${q(11)},${q(111)},${q(1)},${q(71)},${q(51)});
   select public.service_approve_placement_subject_185(${q(11)},${q(111)},${q(1)},${q(71)},${q(52)});
   select public.service_reconcile_placement_subjects_185(${q(1)},${q(31)},${q(61)},${q(51)},50);`,
];
// Assemble the identical cohort and SQL used by the dashboard fixture
// before the gateway caches the public function signatures.
const seed={exec:sql=>schema.push(sql)};
await installYearBackend(seed);
await seedProfile(seed);
await seedAnalytics(seed);

const enabled='rehearsal-v1';
function workspace(client,mode=enabled,profile=enabled) {
  const issuer='https://isolated.invalid';
  const verified=new Map();
  const auth={getClaims:async bearer=>verified.has(bearer)
    ?{data:{claims:verified.get(bearer)}}:{error:{status:401}}};
  const {handler,messages}=localEdge(endpoint,{
    auth,rpc:client.rpc.bind(client),from:client.from.bind(client),
  },{
    SUPABASE_URL:issuer,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
    HAIEDU_SCHOOL_YEAR_MODE:'v1',HAIEDU_ADVANCED_ANALYTICS_MODE:mode,HAIEDU_LEARNER_PROFILE_MODE:profile,
  });
  return async(n,body,expected=200)=>{
    const claims={sub:id(n),session_id:id(n+100),iss:issuer+'/auth/v1',aud:'authenticated',
      aal:'aal2',exp:Math.floor(Date.now()/1000)+3600};
    const bearer=token(n,claims);
    verified.set(bearer,claims);
    const response=await handler(new Request(issuer+'/functions/v1/'+endpoint,{
      method:'POST',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},
      body:JSON.stringify(body),
    }));
    verified.delete(bearer);
    const result=await response.json();
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.status,expected,body.action+' '+result.error);
    assert.deepEqual(messages,[]);
    if(expected!==200)assert.equal(result.data,undefined);
    if(expected===429){
      assert.equal(result.error,'rate_limit_exceeded');
      assert.ok(result.retryAfterSeconds>0);
      assert.equal(String(result.retryAfterSeconds),response.headers.get('retry-after'));
    }
    return result.data;
  };
}

await withYearPostgrest(schema.join('\n'),async({clients,sql})=>{
  const service=clients.service_role;
  const staff='service_staff_evidence_24',personal='service_learner_export_24';
  const identity=n=>({p_actor:id(n),p_session:id(n+100)});
  const scope={p_school:id(1),p_year:id(31),p_assignment:analyticsAssignmentId,p_release:id(381)};
  const teacher={...identity(13),...scope};
  const leader={...identity(11),...scope,p_assignment:null};
  async function denied(client,name,args){
    const {data,error}=await client.rpc(name,args);
    assert.equal(error?.code,'42501',name);
    assert.equal(data,null);
  }
  for(const role of ['anon','authenticated']){
    await denied(clients[role],staff,teacher);
    await denied(clients[role],personal,identity(16));
  }
  for(const params of [{...teacher,p_session:id(114)},{...teacher,p_assignment:null},{...teacher,p_year:id(30)},
    {...teacher,p_school:id(2)},{...teacher,p_release:id(380)},{...leader,p_assignment:analyticsAssignmentId},
    ...[10,12,14,16,18].map(n=>({...teacher,...identity(n)}))]){
    await denied(service,staff,params);
  }
  for(const n of [10,11,13,18])await denied(service,personal,identity(n));
  const {data:classroom,error}=await service.rpc(staff,teacher);
  assert.equal(error,null);
  assert.equal(classroom.learners.length,10);
  assert.equal(classroom.sessions.length,40);
  assert.equal(classroom.sessions.flatMap(s=>s.answers).length,320);
  const school=(await service.rpc(staff,leader)).data;
  assert.equal(school.learners.length,11);
  assert.ok(school.learners.every(l=>l.name===null));
  assert.equal(school.sessions.length,43);
  console.log('PASS service boundaries, denied roles, foreign assignment scopes and exact classroom and school evidence');

  const report={action:'advancedAnalytics',schoolId:id(1),yearId:id(31),assignmentId:analyticsAssignmentId,releaseId:id(381)};
  const whole={...report,assignmentId:null};
  const own={action:'exportHistory',schoolId:null};
  const off=workspace(service,'off');
  const post=workspace(service);
  const year={action:'analytics',schoolId:id(1),yearId:id(31),offset:0};
  const profile={action:'learnerProfile',schoolId:null,offset:0};
  assert.equal((await off(13,year)).advancedAnalytics,undefined);
  assert.equal((await off(16,profile)).historyExport,undefined);
  assert.equal((await post(13,year)).advancedAnalytics,true);
  assert.equal((await post(16,profile)).historyExport,true);
  await off(13,report,503);
  await off(16,own,503);
  await workspace(service,enabled,'off')(16,own,503);
  await post(16,report,403);
  await post(13,own,403);
  await post(13,{...report,studentId:id(16)},400);
  await post(16,{...own,studentId:id(17)},400);
  await post(14,report,403);
  await post(12,whole,403);
  // The science classroom has only one learner. Staff report exports
  // require an eligible cohort even when the teacher may see live details.
  const science={...whole,releaseId:id(382)};
  const group=sql(`select current_assignment_id from private.subject_classrooms
    where school_id=${q(1)} and subject_program_id=${q(82)};`);
  const tinyClass={...science,assignmentId:group};
  assert.equal((await post(13,tinyClass)).canExport,false);
  const tinySchool=await post(11,science);
  assert.equal(tinySchool.canExport,false);
  assert.equal(tinySchool.progress,null);
  assert.equal(tinySchool.coverage,null);
  await post(13,{...tinyClass,action:'exportAnalytics'},403);
  await post(11,{...science,action:'exportAnalytics'},403);
  console.log('PASS opt-in discovery, withheld school metrics and small cohort download denial');

  const result=await post(13,report);
  const leadership=await post(11,whole);
  for(const [data,source] of [[result,classroom],[leadership,school]]){
    assert.equal(data.version,'analytics-24-v1');
    assert.equal(data.role,source.role);
    assert.equal(data.readOnly,true);
    assert.equal(data.canExport,true);
    assert.equal(data.progress.enrolled,source.learners.length);
    assert.equal(data.progress.active,source.learners.length);
    assert.equal(data.progress.completed,source.sessions.length);
    assert.equal(data.coverage.outcomes.total,3);
    assert.equal(data.coverage.outcomes.mapped,2);
    assert.doesNotMatch(JSON.stringify(data),/"(?:learnerId|groupId|itemId|response|sessions|blueprintId)"/);
  }
  assert.equal(result.progress.answers,320);
  assert.equal(result.progress.activeSeconds,3840);
  assert.deepEqual(result.progress.retention,{eligible:10,returned:10,percent:100});
  assert.equal(result.coverage.gaps.length,2);
  assert.ok(result.coverage.gaps.every(g=>g.names.includes('Լիլիթ Ավետիսյան · № 7FB6-0673-68ED')));
  assert.equal(result.coverage.prerequisites.length,1);
  assert.ok(result.coverage.misconceptions.some(m=>m.title==='Հայտարարների գումարում'));
  for(const l of classroom.learners)assert.ok(!JSON.stringify(leadership).includes(l.name));
  console.log('PASS flag checks, scope denials, answer time estimates, return visits, teacher groups and aggregate leadership report');

  for(const [n,context] of [[13,report],[11,whole]]){
    const redacted=await post(n,{...context,action:'exportAnalytics'});
    assert.equal(redacted.version,'analytics-24-v1');
    assert.equal(redacted.readOnly,true);
    assert.equal(redacted.progress.completed,n===13?40:43);
    const encoded=JSON.stringify(redacted);
    assert.doesNotMatch(encoded,/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}|"benchmark"|"learnerId"|"sessions"/i);
    assert.doesNotMatch(encoded,/№ [0-9A-F]{4}(?:-[0-9A-F]{4}){2}/);
    for(const l of classroom.learners)assert.ok(!encoded.includes(l.name));
  }
  const archive=await post(16,own);
  assert.equal(archive.version,'history-24-v1');
  assert.equal(archive.role,'student');
  assert.equal(archive.readOnly,true);
  assert.equal(archive.events.length,5);
  assert.deepEqual(archive.events,(await service.rpc(personal,identity(16))).data.events);
  assert.deepEqual((await post(17,own)).events,[]);
  assert.doesNotMatch(JSON.stringify(archive),/"(?:response|learnerId|studentId|sessionId|answers)"/);
  // Cross two internal lookahead pages. Compare the whole file to the
  // student's independently paged history to catch overlap and omission.
  sql(`insert into public.learning_sessions
    select (jsonb_populate_record(l,jsonb_build_object(
      'id',('00000000-0000-4000-8000-'||lpad((50000+i)::text,12,'0'))::uuid,
      'completed_at',now()-interval '1 microsecond'*i))).*
    from public.learning_sessions l cross join generate_series(1,38) i where l.id=${q(505)};`);
  const pages=[];
  for(const offset of [0,20,40])pages.push(...(await post(16,{...profile,offset})).events);
  assert.equal(pages.length,43);
  assert.deepEqual((await post(16,own)).events,pages);
  console.log('PASS redacted aggregate exports and learner-only history, including empty and multi-page cases');

  sql(`update auth.sessions set not_after=now()-interval '1 minute' where id in (${q(113)},${q(116)});`);
  await denied(service,staff,teacher);
  await denied(service,personal,identity(16));
  await post(13,report,403);
  await post(16,own,403);
  sql(`update private.actor_rate_policies set capacity=1,token_interval_us=60000000 where policy_key='app';
       update private.actor_rate_buckets set debt_until_us=0 where actor_id=${q(11)} and policy_key='app';`);
  await post(11,whole);
  await post(11,{...whole,action:'exportAnalytics'},429);
  await post(11,whole,429);
  console.log('PASS expired sessions, shared read and export budget and retry delay');
});
