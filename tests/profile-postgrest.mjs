// Run with node tests/profile-postgrest.mjs and the two cached local images.
// Isolated synthetic school and Auth issuer. All profile reads, role checks,
// rate reservations and learner RPCs use PostgREST on a private loopback.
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
import {installProfileLinks} from './fixtures/profile-links.mjs';

const year=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const q=n=>"'"+id(n)+"'";
const schema=[
  fixtureSQL,platformIdentity,historySQL,labelsSQL,
  'grant select (id,role,account_status) on public.profiles to service_role;',
  year('02-progression'),year('02-setup'),classroomSQL,year('04-enrollment'),year('05-year-context'),
  year('06-workspace'),historyLinkSQL,
  // The fixture starts with maths enrolled and a second approved subject
  // waiting for a classroom. Seed both through the real year services.
  `select public.service_create_subject_classroom_185(${q(13)},${q(113)},${q(1)},${q(31)},${q(81)},'A');
   select public.service_approve_placement_subject_185(${q(11)},${q(111)},${q(1)},${q(71)},${q(51)});
   select public.service_approve_placement_subject_185(${q(11)},${q(111)},${q(1)},${q(71)},${q(52)});
   select public.service_reconcile_placement_subjects_185(${q(1)},${q(31)},${q(61)},${q(51)},50);`,
];
// Install both RPCs before PostgREST loads its schema cache.
const seed={exec:sql=>schema.push(sql)};
await installYearBackend(seed);
await seedProfile(seed);
await installProfileLinks(seed);

function workspace(client,mode) {
  const issuer='https://isolated.invalid';
  const verified=new Map();
  const auth={getClaims:async bearer=>verified.has(bearer)
    ?{data:{claims:verified.get(bearer)}}:{error:{status:401}}};
  const {handler,messages}=localEdge(endpoint,{
    auth,rpc:client.rpc.bind(client),from:client.from.bind(client),
  },{
    SUPABASE_URL:issuer,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
    HAIEDU_SCHOOL_YEAR_MODE:'v1',HAIEDU_LEARNER_PROFILE_MODE:mode,
  });
  return async(n,action,fields={},expected=200)=>{
    const claims={sub:id(n),session_id:id(n+100),iss:issuer+'/auth/v1',aud:'authenticated',
      aal:'aal2',exp:Math.floor(Date.now()/1000)+3600};
    const bearer=token(n,claims);
    verified.set(bearer,claims);
    const response=await handler(new Request(issuer+'/functions/v1/'+endpoint,{
      method:'POST',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},
      body:JSON.stringify({action,schoolId:null,offset:0,...fields}),
    }));
    verified.delete(bearer);
    const body=await response.json();
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.status,expected,action+' '+body.error);
    assert.deepEqual(messages,[]);
    if(expected!==200)assert.equal(body.data,undefined);
    if(expected===429){
      assert.equal(body.error,'rate_limit_exceeded');
      assert.ok(body.retryAfterSeconds>0);
      assert.equal(String(body.retryAfterSeconds),response.headers.get('retry-after'));
    }
    return body.data;
  };
}

await withYearPostgrest(schema.join('\n'),async({clients,sql})=>{
  const service=clients.service_role;
  const args=n=>({p_actor:id(n),p_session:id(n+100),p_offset:0});
  const operations=['service_learner_profile_23','service_learner_links_23'];
  for(const operation of operations){
    for(const role of ['anon','authenticated']){
      const result=await clients[role].rpc(operation,args(16));
      assert.equal(result.error?.code,'42501',role+' '+operation);
      assert.equal(result.data,null);
    }
    for(const p_offset of [-1,100001,null]){
      const result=await service.rpc(operation,{...args(16),p_offset});
      assert.equal(result.error?.code,'22023',operation);
      assert.equal(result.data,null);
    }
    for(const params of [args(10),args(11),args(13),args(18),{...args(16),p_session:id(117)}]){
      const result=await service.rpc(operation,params);
      assert.equal(result.error?.code,'42501',operation);
      assert.equal(result.data,null);
    }
  }
  console.log('PASS both RPCs deny client roles, invalid offsets, staff, suspended learners and mismatched sessions');

  const off=workspace(service,'off');
  const post=workspace(service,'rehearsal-v1');
  const index={yearId:null};
  assert.equal((await off(16,'analytics',index)).learnerProfile,undefined);
  assert.equal((await post(16,'analytics',index)).learnerProfile,true);
  for(const action of ['learnerProfile','learnerLinks']){
    await off(16,action,{},503);
    await post(13,action,{},403);
    await post(16,action,{studentId:id(17)},400);
    await post(16,action,{schoolId:id(1)},400);
  }
  assert.equal(sql(`select count(*) from private.actor_rate_buckets where actor_id=${q(16)} and policy_key='app';`),'1');
  console.log('PASS feature discovery, disabled mode, actor budget, role and selector checks');

  const timeline=await post(16,'learnerProfile');
  const prerequisites=await post(16,'learnerLinks');
  for(const [i,page] of [timeline,prerequisites].entries()){
    const direct=await service.rpc(operations[i],args(16));
    assert.equal(direct.error,null);
    assert.deepEqual(page,direct.data);
    assert.equal(page.role,'student');
    assert.equal(page.readOnly,true);
    assert.equal(page.hasMore,false);
    assert.equal(page.offset,0);
  }
  assert.deepEqual(timeline.events.map(e=>[e.scope,e.grade,e.subjectId,e.releaseId,e.mode,e.passed]),[
    ['current',7,id(52),id(382),'practice',null],
    ['current',7,id(51),id(381),'mastery_check',true],
    ['current',7,id(51),id(381),'chapter_review',null],
    ['current',7,id(51),id(381),'mastery_check',false],
    ['history',6,id(51),id(380),'diagnostic',null],
  ]);
  assert.deepEqual(prerequisites.links.map(l=>[l.source.skillId,l.target.skillId,l.version]),[
    [id(780),id(781),1],[id(781),id(782),1],
  ]);
  assert.deepEqual((await post(16,'learnerProfile',{offset:3})).events,timeline.events.slice(3));
  assert.deepEqual((await post(16,'learnerLinks',{offset:1})).links,prerequisites.links.slice(1));
  for(const actor of [17,19]){
    assert.deepEqual((await post(actor,'learnerProfile')).events,[]);
    assert.deepEqual((await post(actor,'learnerLinks')).links,[]);
  }
  console.log('PASS two years, two subjects, distinct attempts, two direct links, paging and learner isolation');

  sql(`insert into private.prerequisite_links_23
    (source_release,source_skill,target_release,target_skill,version,decision,decision_id,review_sha256)
    values (${q(380)},${q(780)},${q(381)},${q(781)},2,'withdraw',${q(237803)},repeat('c',64));`);
  assert.deepEqual((await post(16,'learnerLinks')).links,prerequisites.links.slice(1));
  assert.deepEqual(await post(16,'learnerProfile'),timeline);
  sql(`update auth.sessions set not_after=now()-interval '1 minute' where id=${q(116)};`);
  for(const operation of operations)assert.equal((await service.rpc(operation,args(16))).error?.code,'42501');
  await post(16,'learnerProfile',{},403);
  await post(16,'learnerLinks',{},403);
  console.log('PASS withdrawal leaves attempts unchanged and session expiry prevents subsequent reads');

  // Rehearse a one-request budget in this disposable DB only.
  sql(`update private.actor_rate_policies set capacity=1,token_interval_us=60000000 where policy_key='app';
       update private.actor_rate_buckets set debt_until_us=0 where actor_id=${q(17)} and policy_key='app';`);
  await post(17,'learnerProfile');
  await post(17,'learnerLinks',{},429);
  await post(17,'learnerProfile',{},429);
  console.log('PASS both views share the same actor budget and return Retry-After on exhaustion');
});
