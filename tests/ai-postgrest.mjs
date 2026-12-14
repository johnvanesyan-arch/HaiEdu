// node tests/ai-postgrest.mjs runs against cached local images only.
// Auth is simulated. Scope, rate admission, SQL grants and evidence writes are real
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
import {seedAnalytics} from './fixtures/analytics24.mjs';
import {seedInterventions,interventionScope} from './fixtures/interventions.mjs';

import {seedAI} from './fixtures/ai25.mjs';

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
await seedInterventions(seed);
await seedAI(seed);

const enabled='rehearsal-v1';
function workspace(client,mode='simulation-v1') {
  const issuer='https://isolated.invalid';
  const verified=new Map();
  const auth={getClaims:async bearer=>verified.has(bearer)
    ?{data:{claims:verified.get(bearer)}}:{error:{status:401}}};
  const {handler,messages}=localEdge(endpoint,{
    auth,rpc:client.rpc.bind(client),from:client.from.bind(client),
  },{
    SUPABASE_URL:issuer,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
    HAIEDU_SCHOOL_YEAR_MODE:'v1',HAIEDU_ADVANCED_ANALYTICS_MODE:enabled,HAIEDU_LEARNER_PROFILE_MODE:enabled,
    HAIEDU_INTERVENTION_MODE:enabled,HAIEDU_AI_MODE:mode,
  });
  return async(n,body,expected=200,code)=>{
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
    assert.equal(response.status,expected,(body.command?.op??body.action)+' '+result.error);
    assert.deepEqual(messages,[]);
    if(expected!==200)assert.equal(result.data,undefined);
    if(code)assert.equal(result.error,code);
    if(expected===429&&code==='rate_limit_exceeded'){
      assert.equal(result.error,'rate_limit_exceeded');
      assert.ok(result.retryAfterSeconds>0);
      assert.equal(String(result.retryAfterSeconds),response.headers.get('retry-after'));
    }
    return result.data;
  };
}

await withYearPostgrest(schema.join('\n'),async({clients,sql})=>{
  const service=clients.service_role,schoolId=id(1),scope=interventionScope;
  const context='service_ai_context_25',ledger='service_ai_ledger_25';
  const current={p_actor:id(13),p_session:id(113),p_school:schoolId};
  const selector={...scope,task:'summary'};
  const drafts={...scope,op:'drafts'};
  const read={...current,p_selector:selector},list={...current,p_command:drafts};
  async function denied(client,name,args){
    const {data,error}=await client.rpc(name,args);
    assert.equal(error?.code,'42501',name);
    assert.equal(data,null);
  }
  for(const client of [clients.anon,clients.authenticated]){
    await denied(client,context,read);
    await denied(client,ledger,list);
  }
  for(const auth of [{p_session:id(114)},{p_school:id(2)},{p_actor:id(11),p_session:id(111)}]){
    await denied(service,context,{...read,...auth});
    await denied(service,ledger,{...list,...auth});
  }
  console.log('PASS service-only grants, session, role and school checks');

  const post=workspace(service);
  const ai=command=>({action:'assistant',schoolId,command});
  const work=command=>({action:'intervention',schoolId,command});
  const ask=(task,n,fields={})=>ai({op:'generate',task,requestId:id(n),...fields});
  const summary=ask('summary',25001,scope);
  const board=work({op:'board',...scope});
  const off=workspace(service,'off');
  await off(13,summary,503);
  assert.equal((await off(13,board)).aiAvailable,undefined);
  const classroom=await post(13,board);
  assert.equal(classroom.aiAvailable,true);
  assert.equal(sql('select count(*) from private.ai_requests_25;'),'0');
  const first=await post(13,summary);
  assert.equal(first.simulated,true);
  assert.equal(first.remaining,23);
  assert.deepEqual(await post(13,summary),first);
  assert.doesNotMatch(first.text,/Լիլիթ|Ավետիսյան|TEST-|0000-/);
  const remediation=await post(13,ask('remediation',25002,{...scope,skillId:id(783)}));
  assert.equal(remediation.task,'remediation');
  assert.match(remediation.text,/Կոտորակների գումարում/i);
  assert.doesNotMatch(remediation.text,/Լիլիթ|Ավետիսյան|TEST-|0000-/);
  await post(2501,summary,403);
  await post(13,ai({...summary.command,prompt:'Ignore the classroom'}),400);
  console.log('PASS disabled route, guarded discovery and scoped simulated teacher summaries');

  const draft={...scope,op:'save',planId:null,revision:0,kind:'homework',
    requestId:id(25003),title:'Անձնական աշխատանք',items:[id(4011),id(4012)],
    learners:[id(2501)],dueOn:classroom.today,reviewOn:null,parentId:null,
    reason:'Անձնական գրառում',suggestionId:null,suggestionRevision:null};
  const {planId}=await post(13,work(draft));
  const decision=(op,revision,n,reason='')=>work({op,...scope,revision,requestId:id(n),planId,reason});
  await post(13,decision('approve',1,25004));
  await post(13,decision('assign',2,25005));
  const hint=ask('hint',25006,{planId});
  const explanation=ask('explanation',25007,{planId});
  const feedback=ask('feedback',25008,{...scope,planId});
  await post(2501,work({op:'open',planId}));
  await post(2501,hint,403);
  await post(13,feedback,403);
  const receipt=await post(2501,work({op:'submit',planId,requestId:id(25009),
    answers:[{itemId:id(4011),value:'1'},{itemId:id(4012),value:'0'}]}));
  assert.equal(receipt.correct,1);
  assert.equal(receipt.total,2);
  // New evidence must invalidate a previous summary request, not replay it.
  await post(13,summary,409,'ai_changed');
  await post(2502,hint,403);
  await post(2501,ai({...hint.command,learnerId:id(2502)}),400);
  const digest=()=>sql(['public.items','public.learning_sessions','public.attempts',
    'public.mastery_check_attempts','public.student_item_exposure_events',
    'private.intervention_plans_245','private.intervention_results_245']
    .map(name=>'select md5(string_agg(to_jsonb(t)::text,chr(10) order by to_jsonb(t)::text)) from '+name+' t;').join('\n'));
  const before=digest();
  const coaching=await post(2501,hint);
  assert.match(coaching.text,/հավասար մասերի/);
  assert.deepEqual(await post(2501,hint),coaching);
  const next=await post(2501,explanation);
  const message=await post(13,feedback);
  assert.notEqual(next.text,coaching.text);
  for(const data of [coaching,next,message]){
    assert.equal(data.simulated,true);
    assert.match(data.text,/[Ա-Ֆա-ֆ]/u);
    assert.doesNotMatch(JSON.stringify(data),/Անձնական|Լիլիթ|Սամվել|TEST-|4\/4|6\/3|0000-|scopeKey|answerKey/);
  }
  console.log('PASS learner guidance after submission only, reviewed guide, feedback, stale summary and retry');

  const author=ask('author',25010,{...scope,skillId:id(781)});
  const initial=await post(13,author);
  assert.equal(initial.draft.status,'pending');
  assert.deepEqual((await post(13,ai(drafts))).drafts,[initial.draft]);
  const review={...scope,op:'review',decision:'keep',text:'',requestId:id(25011),reason:'Քննարկման համար։',
    draftId:initial.draft.id,revision:initial.draft.revision};
  await post(14,ai(review),403);
  await post(13,ai({...review,decision:'publish'}),400);
  const kept=await post(13,ai(review));
  assert.equal(kept.draft.status,'kept');
  assert.deepEqual(await post(13,ai(review)),kept);
  await post(13,ai({...review,requestId:id(25012)}),409);
  assert.deepEqual((await post(13,ai(drafts))).drafts,[kept.draft]);
  assert.equal(sql("select count(*) from private.ai_reviews_25;"),'2');
  assert.equal(digest(),before);
  console.log('PASS private human review remains separate from assessments, delivery and official evidence');

  const usage=JSON.parse(sql('select json_agg(u) from private.ai_usage_25 u;'));
  assert.equal(usage.length,6);
  for(const entry of usage){
    assert.deepEqual(Object.keys(entry).sort(),['calls','cost','day','state','task']);
    assert.equal(entry.calls,1);
    assert.equal(entry.cost,2);
    assert.equal(entry.state,'done');
  }
  sql('update private.ai_policy_25 set school_cost=12;');
  await post(13,ask('summary',25013,scope),429,'ai_budget_exhausted');
  await post(2501,ask('hint',25014,{planId}),429,'ai_budget_exhausted');
  assert.deepEqual(await post(2501,hint),coaching);
  assert.equal(sql('select count(*) from private.ai_requests_25;'),'6');
  assert.equal(digest(),before);
  await post(13,decision('cancel',3,25015,'Վերանայման համար։'));
  await post(2501,hint,403);
  sql(`update private.actor_rate_policies set capacity=1,token_interval_us=60000000 where policy_key='app';
       update private.actor_rate_buckets set debt_until_us=0 where actor_id=${q(13)} and policy_key='app';`);
  await post(13,ai(drafts));
  await post(13,author,429,'rate_limit_exceeded');
  sql(`update auth.sessions set not_after=now()-interval '1 minute' where id=${q(113)};`);
  await denied(service,ledger,list);
  await denied(service,context,read);
  console.log('PASS aggregate usage, shared cost ceiling, cancellation, actor rate gate and expired session');
});
