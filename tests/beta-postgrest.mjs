// Standalone offline HTTP rehearsal. Both container images must be cached.
// The Auth issuer is simulated. Every profile, rate and school operation goes
// through PostgREST with SQL grants and an independent transaction.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withYearPostgrest} from './fixtures/year-postgrest.mjs';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';
import {token,migrationPath} from './fixtures/session-rate-budget.mjs';
import {localEdge} from './fixtures/local-edge.mjs';
import {betaRoute,betaSQL,platformIdentity} from './fixtures/beta-school.mjs';
import {runYearWorker} from '../supabase/releases/sprint-18-5/year-worker.mjs';
const read=path=>readFileSync(path,'utf8');
const year=name=>read('supabase/releases/sprint-18-5/'+name+'.sql');
const schema=[fixtureSQL,platformIdentity,
  'grant select (id,role,account_status) on public.profiles to service_role;',
  read(migrationPath),year('02-progression'),year('02-setup'),classroomSQL,
  ...['04-enrollment','05-year-context','06-workspace','07-backend','08-legacy-mapping','09-worker','10-transitions'].map(year),
  read('tests/fixtures/year-analytics-columns.sql'),year('11-history'),year('12-recovery'),year('13-claim-closure'),betaSQL(),
].join('\n');
const scope=n=>({p_actor:id(n),p_session:id(n+100)});
await withYearPostgrest(schema,async({clients,sql})=>{
  const client=clients.service_role;
  const rpc=(name,args)=>client.rpc(name,args);
  for(const role of ['authenticated','anon']){
    for(const [service,action] of [['configuration','configuration'],['support','supportList'],['inbox','supportSchools']]){
      const response=await clients[role].rpc('service_beta_'+service+'_19',{
        ...scope(service==='inbox'?10:11),p_action:action,p_school:service==='inbox'?null:id(1),
        p_fields:service==='configuration'?{}:{offset:0}});
      assert.equal(response.error?.code,'42501');
    }
  }
  const issuer='https://isolated.invalid';
  const verified=new Map();
  const auth={getClaims:async bearer=>verified.has(bearer)?{data:{claims:verified.get(bearer)}}:{error:{status:401}}};
  const {handler,messages}=localEdge(betaRoute,{auth,rpc,from:client.from.bind(client)},{
    SUPABASE_URL:issuer,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',HAIEDU_INSTITUTIONAL_BETA_MODE:'rehearsal-v1'});
  const actions=new Set();
  async function post(n,action,fields={},school=1,expected=200){
    const claims={sub:id(n),session_id:id(n+100),iss:issuer+'/auth/v1',aud:'authenticated',
      aal:'aal2',exp:Math.floor(Date.now()/1000)+3600};
    const bearer=token(n,claims);
    verified.set(bearer,claims);
    const result=await handler(new Request(issuer+'/functions/v1/'+betaRoute,{method:'POST',
      headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},
      body:JSON.stringify({action,schoolId:school===null?null:id(school),...fields})}));
    verified.delete(bearer);
    const reply=await result.json();
    assert.equal(result.status,expected,action+' '+reply.error);
    assert.equal(result.headers.get('cache-control'),'no-store');
    if(expected===200)actions.add(action);
    assert.deepEqual(messages,[]);
    return reply.data;
  }
  const initial=await post(11,'configuration');
  assert.equal(initial.reviewable,false);
  await post(12,'configuration',{},1,403);
  await post(11,'reviewConfiguration',{revision:initial.revision,requestId:id(1700)},1,409);
  const as=async(n,name,fields)=>{
    const result=await rpc('service_'+name+'_185',{...scope(n),p_school:id(1),...fields});
    assert.equal(result.error,null,result.error?.message);
  };
  await as(11,'approve_placement_subject',{p_placement:id(71),p_subject:id(51)});
  await as(13,'create_subject_classroom',{p_year:id(31),p_program:id(81),p_designation:'A'});
  assert.equal((await runYearWorker(rpc)).enrolled,1);
  const ready=await post(11,'configuration');
  assert.deepEqual(ready.missing,[]);
  assert.equal(ready.routes[0].releaseId,id(381));
  const review={revision:ready.revision,requestId:id(1701)};
  const approved=await post(11,'reviewConfiguration',review);
  assert.equal(approved.status,'reviewed');
  assert.deepEqual(approved,await post(11,'reviewConfiguration',review));
  assert.equal((await post(11,'holdConfiguration',{revision:approved.revision,requestId:id(1702)})).status,'held');
  console.log('PASS isolated school setup, explicit release and replay-safe review and hold');
  let item;
  const act=async(n,action,request,extra={})=>{
    item=await post(n,action,{caseId:item.caseId,revision:item.revision,requestId:id(request),...extra});
  };
  const open={category:'technical',requestId:id(1710)};
  item=await post(11,'supportOpen',open);
  assert.deepEqual(item,await post(11,'supportOpen',open));
  const page={offset:0};
  assert.deepEqual((await post(10,'supportSchools',page,null)).schools,[]);
  assert.deepEqual((await post(12,'supportList',page,2)).cases,[]);
  await post(12,'supportList',page,1,403);
  await post(16,'supportList',page,1,403);
  await act(11,'supportClaim',1711);
  await act(11,'supportEscalate',1712);
  assert.equal((await post(10,'supportSchools',page,null)).schools[0].schoolId,id(1));
  await act(10,'supportClaim',1713);
  await act(10,'supportResolve',1714,{resolution:'restored'});
  await act(11,'supportReopen',1715);
  await act(10,'supportClaim',1716);
  await act(10,'supportResolve',1717,{resolution:'guidance'});
  await act(11,'supportClose',1718);
  assert.equal(item.status,'closed');
  assert.equal((await post(11,'supportList',page)).cases.length,1);
  assert.deepEqual((await post(10,'supportSchools',page,null)).schools,[]);
  assert.equal(sql('select count(*) from private.beta_support_events_19;'),'9');
  assert.equal(actions.size,11);
  console.log('PASS all 11 actions, platform escalation and school confirmation');
});
