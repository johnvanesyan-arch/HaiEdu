// node tests/intervention-postgrest.mjs runs against cached local images only.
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

const enabled='rehearsal-v1';
function workspace(client,mode=enabled,analytics=enabled) {
  const issuer='https://isolated.invalid';
  const verified=new Map();
  const auth={getClaims:async bearer=>verified.has(bearer)
    ?{data:{claims:verified.get(bearer)}}:{error:{status:401}}};
  const {handler,messages}=localEdge(endpoint,{
    auth,rpc:client.rpc.bind(client),from:client.from.bind(client),
  },{
    SUPABASE_URL:issuer,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
    HAIEDU_SCHOOL_YEAR_MODE:'v1',HAIEDU_ADVANCED_ANALYTICS_MODE:analytics,HAIEDU_LEARNER_PROFILE_MODE:enabled,
    HAIEDU_INTERVENTION_MODE:mode,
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
    assert.equal(response.status,expected,(body.command?.op??body.action)+' '+result.error);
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
  const name='service_intervention_245',schoolId=id(1);
  const as=n=>({p_actor:id(n),p_session:id(n+100)});
  const board={op:'board',...interventionScope};
  const inbox={op:'inbox'};
  const teacher={...as(13),p_school:schoolId,p_command:board};
  const student={...as(2501),p_school:schoolId,p_command:inbox};
  async function denied(client,args){
    const {data,error}=await client.rpc(name,args);
    assert.equal(error?.code,'42501',name);
    assert.equal(data,null);
  }
  for(const role of ['anon','authenticated']){
    await denied(clients[role],teacher);
    await denied(clients[role],student);
  }
  for(const args of [{...teacher,p_session:id(114)},{...teacher,p_school:id(2)},
    {...teacher,p_command:{...board,yearId:id(30)}},{...teacher,p_command:{...board,releaseId:id(382)}},
    {...student,p_session:id(2602)},{...student,p_school:id(2)},{...student,...as(13)},
    ...[10,11,12,14,15,16,2501].map(n=>({...teacher,...as(n)}))]){
    await denied(service,args);
  }
  console.log('PASS service grants, session ownership, current teacher assignment, year, release and school scope');

  const before=workspace(service,'off'),post=workspace(service);
  const command=c=>({action:'intervention',schoolId,command:c});
  const learnerHome={action:'workspace',schoolId};
  const report={action:'advancedAnalytics',schoolId,...interventionScope};
  assert.equal((await before(13,report)).canIntervene,undefined);
  assert.equal((await before(2501,learnerHome)).interventions,undefined);
  await before(13,command(board),503);
  await before(2501,command(inbox),503);
  await workspace(service,enabled,'off')(13,command(board),503);
  assert.equal((await post(13,report)).canIntervene,true);
  assert.equal((await post(2501,learnerHome)).interventions,true);
  await post(11,command(board),403);
  await post(14,command(board),403);
  await post(2501,command({...inbox,studentId:id(2502)}),400);
  await post(2501,{...command(inbox),actorId:id(2502)},400);
  const directory=command({op:'directory',yearId:id(31),classId:id(2401)});
  assert.deepEqual((await post(13,directory)).choices,[{assignmentId:id(2402),releaseId:id(381),releaseNumber:1}]);
  await post(14,directory,403);
  const readBoard=()=>post(13,command(board));
  const readInbox=(n=2501)=>post(n,command(inbox));
  const initial=await readBoard();
  assert.equal(initial.roster.length,10);
  assert.equal(initial.bank.length,8);
  assert.ok(initial.bank.every(i=>i.blueprintId===id(606)));
  assert.doesNotMatch(JSON.stringify(initial),/"(?:answer|answerKey|enrollmentId|mapping|response|snapshot)"/);
  assert.deepEqual(initial.plans,[]);
  assert.deepEqual((await readInbox()).plans,[]);
  const proposal=initial.suggestions.find(s=>s.kind==='remediation');
  assert.equal(proposal.prerequisiteId,id(781));
  assert.equal(proposal.skillId,id(783));
  assert.equal(proposal.confidence,'strong');
  assert.ok(proposal.learners.includes(id(2501)));
  console.log('PASS gated discovery, validated classroom bank and prerequisite-based recommendation');

  const draft={...interventionScope,op:'save',revision:0,planId:null,parentId:null,requestId:id(9101),
    kind:proposal.kind,title:'Կոտորակների համեմատում',items:[id(4011),id(4013)],learners:[id(2501)],
    dueOn:initial.today,reviewOn:initial.today,reason:'Անհատական աշխատանք',
    suggestionId:proposal.skillId,suggestionRevision:proposal.revision};
  await post(13,command({...draft,evidence:proposal}),400);
  await post(13,command({...draft,suggestionRevision:'0'.repeat(64)}),409);
  await post(13,command({...draft,reason:''}),400);
  const save=await post(13,command(draft)),{planId}=save;
  assert.deepEqual(save,{planId,revision:1,status:'draft'});
  assert.deepEqual(await post(13,command(draft)),save);
  const decision=(op,revision,req,reason='')=>command({op,...interventionScope,revision,requestId:id(req),planId,reason});
  const open=command({op:'open',planId});
  assert.deepEqual((await readInbox()).plans,[]);
  await post(2501,open,403);
  await post(13,decision('assign',1,9102),409);
  assert.equal((await post(13,decision('approve',1,9103))).status,'approved');
  assert.deepEqual((await readInbox()).plans,[]);
  assert.equal((await post(13,decision('assign',2,9104))).status,'assigned');
  assert.deepEqual((await readInbox(2502)).plans,[]);
  await post(2502,open,403);
  assert.equal((await readInbox()).plans[0].planId,planId);
  const work=await post(2501,open);
  assert.deepEqual(work.items.map(i=>i.id),draft.items);
  assert.doesNotMatch(JSON.stringify(work),/"(?:answer|answerKey|correct|evidence|learners|reason|results|suggestionId)"/);
  const value=work.items[1].options.find(o=>o.text==='3/5').id;
  const answers=[{itemId:id(4011),value:'0'},{itemId:id(4013),value}];
  const submit={op:'submit',planId,answers,requestId:id(9105)};
  await post(2501,command({...submit,correct:2}),400);
  await post(2502,command(submit),403);
  const result=await post(2501,command(submit));
  assert.equal(result.total,2);
  assert.equal(result.correct,1);
  assert.deepEqual(await post(2501,command(submit)),result);
  await post(2501,command({...submit,requestId:id(9106)}),409);
  assert.equal((await readInbox()).plans[0].result.correct,1);
  console.log('PASS override with preserved original evidence, approval, assignment, recipient-only work and one submission');

  const after=await readBoard(),plan=after.plans[0];
  // A tied latest practice clears this prerequisite's repeated-majority
  // signal for the learner. The original decision keeps its own snapshot.
  const revised=after.suggestions.find(s=>s.skillId===proposal.skillId);
  assert.equal(revised.learners.includes(id(2501)),false);
  assert.equal(revised.confidence,'moderate');
  assert.notEqual(revised.revision,proposal.revision);
  await post(13,command({...draft,requestId:id(9199)}),409);
  assert.deepEqual(plan.evidence,proposal);
  assert.deepEqual(plan.learners,draft.learners);
  assert.deepEqual(plan.events.map(e=>e.op),['save','approve','assign']);
  assert.equal(plan.results.length,1);
  assert.equal(plan.results[0].learnerId,id(2501));
  assert.equal(plan.results[0].correct,1);
  const updated=await post(13,report);
  assert.equal(updated.progress.completed,41);
  assert.equal(updated.progress.answers,322);
  const profile=await post(2501,{action:'learnerProfile',schoolId:null,offset:0});
  assert.equal(profile.events.length,5);
  assert.equal(profile.events[0].mode,'practice');
  assert.equal(profile.events[0].passed,null);
  assert.equal(sql(`select array_to_json(canonical_option_order) from private.learning_session_item_option_orders
    where item_id=${q(4013)} and student_id=${q(2501)};`),
    JSON.stringify(work.items[1].options.map(option=>option.text==='3/5'?'A':'B')));
  assert.equal(sql('select count(*) from public.student_item_exposure_events where attempt_id is not null;'),'2');
  assert.equal(sql('select count(*) from public.mastery_check_attempts;'),'22');
  assert.equal(sql('select count(*) from private.intervention_results_245;'),'1');
  console.log('PASS grade counts in teacher and learner evidence, exposure records, unchanged mastery attempt count');

  sql(`update private.actor_rate_policies set capacity=1,token_interval_us=60000000 where policy_key='app';
       update private.actor_rate_buckets set debt_until_us=0 where actor_id=${q(13)} and policy_key='app';`);
  await readBoard();
  await post(13,decision('cancel',3,9107,'Հետաձգում'),429);
  assert.equal(sql('select status from private.intervention_plans_245;'),'assigned');
  sql(`update auth.sessions set not_after=now()-interval '1 minute' where id in (${q(113)},${q(2601)});`);
  await denied(service,teacher);
  await denied(service,student);
  await post(2501,open,403);
  console.log('PASS rate gate before writes and expired-session denials');
});
