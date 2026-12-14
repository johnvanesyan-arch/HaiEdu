// Disposable rehearsal with cached PostgreSQL and PostgREST images. The Auth
// issuer is simulated. The real institutional-beta handler runs in localEdge,
// with each data call handled by PostgREST over isolated loopback HTTP.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {withYearPostgrest} from './fixtures/year-postgrest.mjs';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';
import {historySQL,historyLinkSQL,labelsSQL} from './fixtures/year-browser-backend.mjs';
import {installYearBackend} from './fixtures/year-edge.mjs';
import {betaRoute} from './fixtures/beta-school.mjs';
import {token} from './fixtures/session-rate-budget.mjs';
import {localEdge} from './fixtures/local-edge.mjs';
import {seedProfile} from './fixtures/profile-events.mjs';
import {seedAnalytics} from './fixtures/analytics24.mjs';
import {seedInterventions} from './fixtures/interventions.mjs';
import {seedAI} from './fixtures/ai25.mjs';
import {installNational,seedDirectory} from './fixtures/national-db.mjs';
import {seedMetrics} from './fixtures/national-analytics.mjs';
import {commands} from '../supabase/functions/institutional-beta/national-contract.mjs';

const year=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const q=n=>"'"+id(n)+"'";
const schema=[
  fixtureSQL,historySQL,labelsSQL,
  'grant select (id,role,account_status) on public.profiles to service_role;',
  year('02-progression'),year('02-setup'),classroomSQL,year('04-enrollment'),year('05-year-context'),
  year('06-workspace'),historyLinkSQL,
  `select public.service_create_subject_classroom_185(${q(13)},${q(113)},${q(1)},${q(31)},${q(81)},'A');
   select public.service_approve_placement_subject_185(${q(11)},${q(111)},${q(1)},${q(71)},${q(51)});
   select public.service_approve_placement_subject_185(${q(11)},${q(111)},${q(1)},${q(71)},${q(52)});
   select public.service_reconcile_placement_subjects_185(${q(1)},${q(31)},${q(61)},${q(51)},50);`,
];
const seed={exec:script=>schema.push(script)};
for(const setup of [installYearBackend,seedProfile,seedAnalytics,seedInterventions,seedAI,installNational])
  await setup(seed);

const enabled='rehearsal-v1';
const done=new Set();
const write=(op,fields)=>({op,requestId:randomUUID(),...fields});
function route(client,mode=enabled,beta=enabled){
  const issuer='https://isolated.invalid',verified=new Map();
  const auth={getClaims:async bearer=>verified.has(bearer)
    ?{data:{claims:verified.get(bearer)}}:{error:{status:401}}};
  const {handler,messages}=localEdge(betaRoute,{
    auth,rpc:client.rpc.bind(client),from:client.from.bind(client)
  },{
    SUPABASE_URL:issuer,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
    HAIEDU_INSTITUTIONAL_BETA_MODE:beta,HAIEDU_NATIONAL_MODE:mode
  });
  return async(n,command,expected=200,code,aal='aal2')=>{
    const claims={sub:id(n),session_id:id(n+100),iss:issuer+'/auth/v1',aud:'authenticated',aal,
      exp:Math.floor(Date.now()/1000)+3600};
    const bearer=token(n,claims);
    verified.set(bearer,claims);
    const body=command.action?command:{action:'national',command};
    const response=await handler(new Request(issuer+'/functions/v1/'+betaRoute,{
      method:'POST',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    }));
    verified.delete(bearer);
    const result=await response.json();
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.status,expected,(command.op??command.action)+' '+result.error);
    assert.deepEqual(messages,[]);
    if(expected!==200)assert.equal(result.data,undefined);
    else if(body.action==='national')done.add(command.op);
    if(code)assert.equal(result.error,code);
    if(expected===429){
      assert.ok(result.retryAfterSeconds>0);
      assert.equal(String(result.retryAfterSeconds),response.headers.get('retry-after'));
    }
    return result.data;
  };
}

await withYearPostgrest(schema.join('\n'),async({clients,sql})=>{
  const service=clients.service_role,post=route(service);
  const directory={op:'directory'};
  const denied=async(client,actor=10,session=actor+100)=>{
    const {data,error}=await client.rpc('service_national_26',{
      p_actor:id(actor),p_session:id(session),p_command:directory});
    assert.equal(data,null);
    assert.equal(error?.code,'42501');
  };
  for(const client of [clients.anon,clients.authenticated])await denied(client);
  await denied(service,10,111);
  await denied(service,13);
  await route(service,'off')(10,directory,503,'beta_service_unavailable');
  await route(service,enabled,'off')(10,directory,503,'beta_service_unavailable');
  await post(10,directory,403,'beta_unavailable','aal1');
  await post(16,directory,403,'beta_unavailable');
  await post(10,{...directory,actorId:id(11)},400,'national_invalid');
  await post(10,{action:'national',schoolId:id(1),command:directory},400,'national_invalid');
  assert.equal((await post(10,directory)).scope,'master');
  assert.equal((await post(11,directory)).scope,'none');
  console.log('PASS service-only RPC, both rollout gates, AAL2, invalid fields and session checks');

  const {regionA,regionB}=await seedDirectory(post);
  const delegate=write('delegate',{regionId:regionA,membershipId:id(21),days:10});
  const regional=await post(10,delegate);
  assert.deepEqual(await post(10,delegate),regional);
  await post(10,{...delegate,days:11},409,'national_changed');
  await post(10,write('delegate',{regionId:null,membershipId:id(22),days:10}));
  assert.equal((await post(10,{op:'delegates',offset:0})).memberships.length,2);
  assert.equal((await post(11,directory)).scope,'regional');
  assert.equal((await post(12,directory)).scope,'national');
  const schools=regionId=>({op:'schools',regionId,offset:0});
  assert.deepEqual((await post(11,schools(regionA))).schools.map(s=>s.id),[id(1)]);
  await post(11,schools(regionB),403,'national_unavailable');
  await post(11,schools(null),403,'national_unavailable');
  await post(12,{op:'delegates',offset:0},403,'national_unavailable');
  assert.equal((await post(12,schools(null))).schools.length,2);
  console.log('PASS school grouping, live delegated access, denied regions and request replay');

  const {regionId}=await post(10,write('createRegion',{name:'Կենտրոն'}));
  await seedMetrics({exec:sql},post,regionId);
  const start=Number(sql(`select extract(year from starts_on)::int from public.academic_years where id=${q(31)};`));
  const analytics=area=>({op:'analytics',year:start,regionId:area});
  assert.equal((await post(11,analytics(regionA))).state,'pending');
  const publish=write('publishSnapshot',{year:start});
  await post(12,publish,403,'national_unavailable');
  const {asOf}=await post(10,publish);
  assert.deepEqual(await post(10,publish),{year:start,asOf});
  await post(10,write('publishSnapshot',{year:start}),409,'national_changed');
  await post(11,analytics(regionId),403,'national_unavailable');
  for(const area of [regionA,regionB,null]){
    assert.deepEqual(await post(12,analytics(area)),{regionId:area,year:start,asOf,
      state:'suppressed',schools:null,learners:null,participation:null});
  }
  assert.deepEqual(await post(12,analytics(regionId)),{regionId,year:start,asOf,
    state:'published',schools:3,learners:30,participation:50});
  console.log('PASS immutable publication, safe participation, regional and complementary national suppression');

  const schoolId=id(1),releaseId=id(381);
  const report={op:'curriculum',schoolId,releaseId};
  assert.ok((await post(10,{op:'releases',offset:0})).releases.some(r=>r.releaseId===releaseId));
  await post(12,report,403,'national_unavailable');
  const initial=await post(10,report);
  assert.equal(initial.source,'unseen');
  const decide=({schoolId,releaseId,revision},decision)=>write('control',{schoolId,releaseId,revision,decision});
  const observe=decide(initial,'observe');
  let current=await post(10,observe);
  assert.deepEqual(current,await post(10,observe));
  await post(10,decide(initial,'stage'),409,'national_changed');
  for(const [decision,phase] of [['stage','pilot'],['pause','paused'],['resume','pilot'],['promote','national']]){
    current=await post(10,decide(current,decision));
    assert.equal(current.stage,phase);
    assert.ok(Object.keys(current).every(k=>!k.startsWith('_')));
  }
  const other=()=>post(10,{...report,schoolId:id(2)});
  assert.deepEqual((await other()).effective,[releaseId]);
  const extra=await post(10,{...report,releaseId:id(391)});
  const supplemental=await post(10,decide(extra,'observe'));
  const approval=decide(supplemental,'allow');
  await post(11,approval,403,'national_unavailable');
  const added=await post(10,approval);
  assert.deepEqual(added.baseline,[releaseId]);
  assert.deepEqual(added.effective,[releaseId,extra.releaseId]);
  assert.deepEqual((await other()).effective,[releaseId]);
  assert.deepEqual((await post(10,decide(added,'remove'))).effective,[releaseId]);
  await post(10,decide(current,'rollback'),409,'national_changed');
  assert.equal((await post(10,decide(await post(10,report),'rollback'))).stage,'rolledBack');
  assert.deepEqual((await other()).effective,[]);
  console.log('PASS source registry, impact, staged rollout, national baseline, scoped supplement and rollback');

  const monitor={op:'operations',regionId:regionA};
  const outage=await post(11,{action:'supportOpen',schoolId,requestId:randomUUID(),category:'outage'});
  const board=await post(11,monitor);
  assert.equal(board.urgent,1);
  assert.equal(board.recovery,null);
  assert.ok(!JSON.stringify(board).includes(outage.caseId));
  const incident=(decision,revision)=>write('incident',{regionId:regionA,kind:'support',decision,revision});
  const ack=incident('acknowledge',0);
  const first=await post(11,ack);
  assert.deepEqual(await post(11,ack),first);
  const forwarded=await post(11,incident('escalate',first.revision));
  assert.deepEqual((await post(12,{...monitor,regionId:null})).incidents,[forwarded]);
  await post(10,incident('resolve',forwarded.revision),409,'national_changed');
  const {caseId,revision}=await post(10,{action:'supportClaim',schoolId,requestId:randomUUID(),
    caseId:outage.caseId,revision:outage.revision});
  await post(10,{action:'supportResolve',schoolId,requestId:randomUUID(),caseId,revision,resolution:'restored'});
  await post(11,incident('resolve',forwarded.revision),403,'national_unavailable');
  assert.equal((await post(10,incident('resolve',forwarded.revision))).status,'resolved');
  const drill=write('recordDrill',{regionId:null,passed:false,tables:0,seconds:12});
  await post(12,drill,403,'national_unavailable');
  assert.equal((await post(10,drill)).recovery,'failed');
  assert.equal((await post(12,{...monitor,regionId:null})).recovery,'failed');
  await post(10,write('revoke',{delegationId:regional.delegationId}));
  await post(11,monitor,403,'national_unavailable');
  await post(11,ack,403,'national_unavailable');
  assert.equal((await post(11,directory)).scope,'none');
  console.log('PASS existing school support, aggregate coordination, drill failure and revoked receipt');

  assert.deepEqual([...done].sort(),Object.keys(commands).sort());
  sql(`update private.actor_rate_policies set capacity=1,token_interval_us=60000000 where policy_key='app';
       update private.actor_rate_buckets set debt_until_us=0 where actor_id=${q(10)} and policy_key='app';`);
  await post(10,directory);
  await post(10,directory,429,'rate_limit_exceeded');
  sql(`update auth.sessions set not_after=now()-interval '1 minute' where id=${q(110)};`);
  await denied(service);
  console.log('PASS all '+done.size+' national operations, shared actor rate budget and session expiry');
});
