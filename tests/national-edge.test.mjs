import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nationalCommand} from '../supabase/functions/institutional-beta/national.mjs';
import {commands} from '../supabase/functions/institutional-beta/national-contract.mjs';
import {nationalSchool,id,seedDirectory} from './fixtures/national-db.mjs';
import {yearEdge} from './fixtures/year-edge.mjs';
import {betaRoute} from './fixtures/beta-school.mjs';
const enabled={betaMode:'rehearsal-v1',nationalMode:'rehearsal-v1'};
const payload=command=>({action:'national',command});
const who={actorId:id(10),sessionId:id(110),role:'admin'};

test('SQL and Edge agree on every command, field, required receipt and role',async()=>{
  const sql=readFileSync('supabase/releases/sprint-26/05-api.sql','utf8');
  assert.deepEqual(JSON.parse(sql.split('$rules$')[1]),commands);
  assert.equal(Object.keys(commands).length,15);
  let count=0;
  const rpc=async()=>{count++;return {data:{}}};
  for(const [op,[,access,fields]] of Object.entries(commands)){
    const c={op};
    for(const [key,t] of Object.entries(fields))c[key]=Array.isArray(t)?t[0]:
      {uuid:id(1),scope:null,null:null,year:2026,int:1,bool:false,name:'Հյուսիս',digest:'d'.repeat(64)}[t];
    for(const bad of [{...c,actorId:id(1)},{...c,role:'admin'},...Object.keys(fields).map(k=>({...c,[k]:{}}))]){
      assert.equal((await nationalCommand(who,payload(bad),rpc)).status,400);
    }
    if(access==='master')assert.equal((await nationalCommand({...who,role:'school_admin'},payload(c),rpc)).status,403);
  }
  assert.equal(count,0);
});

test('a report cannot disclose suppressed counts, exact small groups, extra metadata or a different region',async()=>{
  const command={op:'analytics',regionId:id(5),year:2026};
  const source={year:2026,regionId:id(5),schools:4,learners:25,participation:60,state:'published',asOf:'2026-12-14'};
  const run=changes=>nationalCommand(who,payload(command),async()=>({data:{...source,...changes}}));
  for(const bad of [{regionId:null},{schools:2},{year:2025},{learners:19},{learners:21},
    {participation:99},{state:'suppressed'},{raw:40},{state:'pending'}])assert.equal((await run(bad)).status,503);
  assert.equal((await run({})).status,200);
  assert.equal((await run({state:'suppressed',schools:null,learners:null,participation:null})).status,200);
});

test('the gated administrator route verifies both active session and delegation before replying',async t=>{
  const {db,close,call}=await nationalSchool();
  t.after(close);
  const {regionA,regionB}=await seedDirectory(call);
  const invoke=async(n,command,status=200,options={})=>{
    const actor=yearEdge(db,n,{...enabled,...options});
    const reply=await actor.post(betaRoute,payload(command));
    assert.equal(reply.status,status,command.op+' '+reply.body.error);
    assert.deepEqual(actor.messages,[]);
    if(status!==200)assert.equal(reply.body.data,undefined);
    if(status===200)assert.ok(actor.calls.includes('service_national_26'));
    return reply.body.data;
  };
  const directory={op:'directory'};
  await invoke(10,directory,503,{nationalMode:'off'});
  await invoke(10,directory,503,{betaMode:'off'});
  await invoke(10,directory,403,{aal:'aal1'});
  await invoke(13,directory,403);
  await invoke(16,directory,403);
  await invoke(10,directory,503,{fail:'service_national_26'});
  await invoke(10,{...directory,schoolId:id(1)},400);
  assert.equal((await invoke(11,directory)).scope,'none');
  assert.equal((await invoke(10,directory)).scope,'master');
  const assign={op:'delegate',membershipId:id(21),regionId:regionA,days:2,requestId:id(2710)};
  const candidates=await invoke(10,{op:'delegates',offset:0});
  assert.deepEqual(candidates.memberships.map(m=>m.grantRegionId),[regionA,regionB]);
  await invoke(10,{...assign,regionId:regionB,requestId:id(2709)},409);
  const grant=await invoke(10,assign);
  assert.deepEqual(await invoke(10,assign),grant);
  await invoke(10,{...assign,days:3},409);
  const list={op:'schools',offset:0,regionId:regionA};
  assert.deepEqual((await invoke(11,list)).schools.map(s=>s.id),[id(1)]);
  await invoke(11,{...list,regionId:regionB},403);
  await invoke(11,{...list,regionId:null},403);
  await invoke(11,{op:'delegates',offset:0},403);
  await invoke(10,{op:'revoke',delegationId:grant.delegationId,requestId:id(2711)});
  await invoke(11,list,403);
  assert.equal((await invoke(11,directory)).scope,'none');
  await db.exec("update auth.sessions set not_after=now()-interval '5 seconds' where id='"+id(110)+"'");
  await invoke(10,directory,403);
});

test('an unexpected nested field or cross-region reply cannot reach the dashboard',async()=>{
  const regionId=id(4);
  const school={id:id(1),regionId,name:'Fixture'};
  const command=payload({op:'schools',regionId,offset:0});
  const run=row=>nationalCommand(who,command,async()=>({data:{schools:[row],hasMore:false}}));
  assert.equal((await run(school)).status,200);
  assert.equal((await run({...school,unpublishedCount:47})).status,503);
  assert.equal((await run({...school,regionId:id(5)})).status,503);
});

test('dashboard discovery is bound to the verified administrator and both server switches',async()=>{
  const {localEdge}=await import('./fixtures/local-edge.mjs');
  const {token}=await import('./fixtures/session-rate-budget.mjs');
  const route='manage-staff-invitation';
  async function discovery({beta=true,national=true,role='admin',aal='aal2',active=true}={}){
    const actor=id(11);
    const client={
      auth:{getUser:async()=>({data:{user:{id:actor}}})},
      rpc:async(name,args)=>{
        if(name==='service_validate_active_session'&&args.p_user_id===actor&&args.p_session_id===id(111))return {data:active};
        if(name==='service_list_staff_invites_14b'&&args.p_actor===actor)return {data:[]};
        throw Error('Unexpected service');
      },
      from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:{role,account_status:'active'}})}),
    };
    const {handler}=localEdge(route,client,{SUPABASE_URL:'https://isolated.invalid',
      SUPABASE_SERVICE_ROLE_KEY:'isolated-only',HAIEDU_RATE_BUDGETS_MODE:'off',
      HAIEDU_INSTITUTIONAL_BETA_MODE:beta?'rehearsal-v1':'off',HAIEDU_NATIONAL_MODE:national?'rehearsal-v1':'off'});
    const bearer=token(11,{sub:actor,session_id:id(111),aal});
    const r=await handler(new Request('https://isolated.invalid/'+route,{method:'POST',
      headers:{authorization:'Bearer '+bearer,'content-type':'application/json'},body:JSON.stringify({action:'list'})}));
    return {code:r.status,body:await r.json()};
  }
  for(const role of ['admin','school_admin']){
    assert.deepEqual(await discovery({role}),{code:200,body:{invitations:[],betaTools:{actorId:id(11),national:true}}});
    assert.deepEqual(await discovery({role,beta:false}),{code:200,body:{invitations:[]}});
    assert.deepEqual(await discovery({role,national:false}),{code:200,body:{invitations:[],betaTools:{actorId:id(11)}}});
    assert.equal((await discovery({role,active:false})).code,403);
    assert.equal((await discovery({role,aal:'aal1'})).body.betaTools,undefined);
  }
});
