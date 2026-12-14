import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {betaSchool,betaRoute} from './fixtures/beta-school.mjs';
import {yearEdge} from './fixtures/year-edge.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

let fixture;
before(async()=>{fixture=await betaSchool()});
after(()=>fixture?.close());
const list={offset:0};
const mode={betaMode:'rehearsal-v1'};
const action={action:'supportList',schoolId:id(1),offset:0};
const write=(c,n)=>({caseId:c.caseId,revision:c.revision,requestId:id(n)});

test('the beta service is opt-in, verifies both administrators and admits only a bounded JSON command',async()=>{
  const disabled=yearEdge(fixture.db,11);
  assert.equal((await disabled.post(betaRoute,action)).status,503);
  assert.deepEqual(disabled.calls,[]);
  for(const n of [10,11])assert.equal((await yearEdge(fixture.db,n,{...mode,aal:'aal1'}).post(betaRoute,action)).status,403);
  for(const n of [13,16,18])assert.equal((await fixture.actor(n).post(betaRoute,action)).status,403);
  const api=fixture.actor(11);
  const count=()=>api.calls.filter(x=>x.startsWith('service_beta_')).length;
  const prior=count();
  for(const [value,expected,options] of [
    [action,405,{method:'GET'}],[action,415,{headers:{'Content-Type':'text/plain'}}],
    ['{',400],[' '.repeat(4100),413],[{...action,schoolId:null},400],
    [{...action,offset:1.5},400],[{...action,offset:100001},400],
    [{...action,action:'supportSchools',schoolId:null},403],[{...action,action:'activate'},400],
    [{...action,action:'constructor'},400],[{...action,actorId:id(12)},400],
    [{...action,message:'private-canary'},400],[{...action,offset:null},400],
    [{action:'supportOpen',schoolId:id(1),requestId:id(940),category:'private-canary'},400],
  ]){
    const reply=await api.post(betaRoute,value,options);
    assert.equal(reply.status,expected);
    assert.ok(!JSON.stringify(reply).includes('private-canary'));
  }
  assert.equal(count(),prior);
  assert.deepEqual(api.messages,[]);
  const failure=yearEdge(fixture.db,11,{...mode,fail:'service_beta_support_19'});
  assert.deepEqual(await failure.post(betaRoute,action),{status:503,body:{status:503,error:'beta_service_unavailable'}});
  assert.deepEqual(failure.messages,[]);
});

test('a school reviews only its exact completed configuration, and a hold cannot be undone by an old receipt',async()=>{
  const {request,prepare}=fixture;
  const first=await request(11,'configuration');
  assert.equal(first.reviewable,false);
  assert.ok(first.missing.includes('claim'));
  await request(11,'reviewConfiguration',{revision:first.revision,requestId:id(1101)},1,409);
  await request(12,'configuration',{},1,403);
  await request(10,'configuration',{},1,403);
  await prepare();
  const complete=await request(11,'configuration');
  assert.deepEqual(complete.missing,[]);
  assert.equal(complete.launchAllowed,false);
  assert.equal(complete.yearId,id(31));
  assert.equal(complete.routes.length,2);
  assert.deepEqual(complete.routes.map(r=>r.releaseId).sort(),[id(381),id(382)]);
  await request(11,'reviewConfiguration',{revision:first.revision,requestId:id(1102)},1,409);
  const review={revision:complete.revision,requestId:id(1103)};
  const approved=await request(11,'reviewConfiguration',review);
  assert.equal(approved.status,'reviewed');
  assert.equal(approved.launchAllowed,false);
  const held=await request(11,'holdConfiguration',{revision:approved.revision,requestId:id(1104)});
  assert.equal(held.status,'held');
  assert.deepEqual(await request(11,'reviewConfiguration',review),held);
  assert.equal((await request(12,'configuration',{},2)).status,'unreviewed');
});

test('only escalations enter the platform queue and school confirmation closes the exact case',async()=>{
  const {request}=fixture;
  const queue=async()=>(await request(10,'supportSchools',list,null)).schools;
  const open={category:'enrollment',requestId:id(1201)};
  const c=await request(11,'supportOpen',open);
  assert.deepEqual(await request(11,'supportOpen',open),c);
  assert.deepEqual(await queue(),[]);
  assert.equal((await request(10,'supportList',list)).cases.length,0);
  assert.equal((await request(12,'supportList',list,2)).cases.length,0);
  await request(12,'supportList',list,1,403);
  const local=await request(11,'supportClaim',write(c,1202));
  assert.equal(local.assignedToMe,true);
  const escalated=await request(11,'supportEscalate',write(local,1203));
  const urgent=await request(12,'supportOpen',{category:'privacy',requestId:id(1204)},2);
  assert.equal(urgent.status,'escalated');
  const waiting=await queue();
  assert.deepEqual(waiting.map(x=>[x.schoolId,x.pending,x.urgent]),[[id(2),1,1],[id(1),1,0]]);
  assert.ok(!JSON.stringify(waiting).includes(urgent.caseId));
  assert.deepEqual((await request(10,'supportSchools',{offset:2},null)).schools,[]);
  const taken=await request(10,'supportClaim',write(escalated,1205));
  const resolved=await request(10,'supportResolve',{...write(taken,1206),resolution:'corrected'});
  assert.deepEqual((await queue()).map(x=>x.schoolId),[id(2)]);
  const reopened=await request(11,'supportReopen',write(resolved,1207));
  const again=await request(10,'supportClaim',write(reopened,1208));
  const fixed=await request(10,'supportResolve',{...write(again,1209),resolution:'restored'});
  await request(11,'supportClose',write(resolved,1210),1,409);
  assert.equal((await request(11,'supportClose',write(fixed,1211))).status,'closed');
  assert.deepEqual((await queue()).map(x=>x.schoolId),[id(2)]);
});

test('the platform summary independently refuses school actors, invalid selectors and expired sessions',async()=>{
  const {db}=fixture;
  const direct=(n,fields,scope=null)=>db.transaction(async tx=>{
    await tx.exec('set local role service_role');
    return tx.query("select public.service_beta_inbox_19($1,$2,$3,'supportSchools',$4::jsonb)",[id(n),id(n+100),scope,JSON.stringify(fields)]);
  });
  await assert.rejects(direct(11,list),{code:'42501'});
  for(const fields of [null,{},[],{offset:'0'},{offset:-1},{offset:0,role:'admin'}])
    await assert.rejects(direct(10,fields),{code:'22023'});
  await assert.rejects(direct(10,list,id(1)),{code:'22023'});
  await db.query('update auth.sessions set not_after=now() where id=$1',[id(110)]);
  await assert.rejects(direct(10,list),{code:'42501'});
});
