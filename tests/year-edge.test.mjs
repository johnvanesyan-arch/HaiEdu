import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {yearBrowserBackend,serviceRpc} from './fixtures/year-browser-backend.mjs';
import {installYearBackend,yearEdge,endpoint} from './fixtures/year-edge.mjs';
import {runYearWorker} from '../supabase/releases/sprint-18-5/year-worker.mjs';

const workspace={action:'workspace',schoolId:id(1)};
const navigation={navigation:true},directory={readMode:'directory'};
const list={action:'list',schoolId:id(1)};
const student='get-student-dashboard',teacher='get-teacher-dashboard',admin='manage-school-academic-year';
let backend,db;
before(async()=>{
  backend=await yearBrowserBackend({conflict:false});
  db=backend.db;
  await installYearBackend(db);
});
after(async()=>backend?.close());

test('real role handlers discover only their enabled school and preserve existing dashboard contracts',async()=>{
  for(const [actor,name,body] of [[11,admin,list],[13,teacher,directory],[16,student,navigation],[19,student,navigation]]){
    const api=yearEdge(db,actor);
    const result=await api.post(name,body);
    assert.equal(result.status,200,JSON.stringify([result,api.calls,api.messages]));
    const {yearAccess,...legacy}=result.body;
    assert.deepEqual(yearAccess,{schoolId:id(actor===19?2:1),actorId:id(actor)});
    assert.equal(api.calls.filter(k=>k==='service_year_access_185').length,1);
    const off=yearEdge(db,actor,{mode:''});
    assert.deepEqual(await off.post(name,body),{status:200,body:legacy});
    assert.ok(!off.calls.includes('service_year_access_185'));
    const result2=await api.post(endpoint,{action:'workspace',schoolId:yearAccess.schoolId});
    assert.equal(result2.status,200,JSON.stringify([result2,api.calls,api.messages]));
    assert.equal(result2.body.data.context.schoolId,yearAccess.schoolId);
    assert.deepEqual(api.messages,[]);
  }
});

test('an archive entry gets its own year hint while directory paging and searches avoid redundant lookups',async()=>{
  const api=yearEdge(db,13);
  const first=await api.post(teacher,{...directory,archive:true});
  assert.equal(first.status,200);
  assert.deepEqual(first.body.yearAccess,{actorId:id(13),schoolId:id(1)});
  for(const selector of [{offset:24},{search:'demo'}]){
    const page=await api.post(teacher,{...directory,archive:true,...selector});
    assert.equal(page.status,200);
    assert.ok(!page.body.yearAccess);
  }
  assert.equal(api.calls.filter(k=>k==='service_year_access_185').length,1);
});

test('disabled school stays legacy, unavailable discovery fails closed, and controlled schools reject legacy changes',async()=>{
  const legacy=yearEdge(db,12);
  await db.query('update private.school_year_context set enabled=false where school_id=$1',[id(2)]);
  try{
    const result=await legacy.post(admin,{...list,schoolId:id(2)});
    assert.equal(result.status,200);
    assert.ok(!('yearAccess' in result.body));
    assert.equal((await legacy.post(endpoint,{...workspace,schoolId:id(2)})).status,403);
  }finally{await db.query('update private.school_year_context set enabled=true where school_id=$1',[id(2)]);}
  for(const [actor,name,body] of [[11,admin,list],[13,teacher,directory],[16,student,navigation]]){
    const result=await yearEdge(db,actor,{fail:'service_year_access_185'}).post(name,body);
    assert.equal(result.status,503);
    assert.doesNotMatch(JSON.stringify(result),/internal_database_detail|yearAccess/);
  }
  const control=yearEdge(db,11);
  for(const action of ['create','archive','restore'])
    assert.equal((await control.post(admin,{...list,action,yearId:id(31)})).status,409);
  assert.equal((await control.post(admin,{...list,schoolId:id(2)})).status,403);
});

test('the workspace enforces identity, provider assurance, input limits and school scope before dispatch',async()=>{
  const api=yearEdge(db,11);
  assert.equal((await api.send(endpoint,{}, {method:'OPTIONS'})).status,200);
  assert.equal((await api.send(endpoint,{}, {method:'GET'})).status,405);
  for(const authorization of ['', 'Bearer unknown'])assert.equal((await api.post(endpoint,workspace,{headers:{authorization}})).status,401);
  assert.deepEqual(api.calls,[]);
  assert.equal((await api.post(endpoint,'{')).status,400);
  assert.equal((await api.post(endpoint,workspace,{headers:{'content-type':'text/plain'}})).status,415);
  assert.equal((await api.post(endpoint,' '.repeat(2*1024*1024+1))).status,413);
  for(const extra of [{actorId:id(13)},{sessionId:id(113)},{role:'teacher'},{action:'worker'},{action:'enable'}])
    assert.equal((await api.post(endpoint,{...workspace,...extra})).status,400);
  assert.equal((await api.post(endpoint,{...workspace,schoolId:id(2)})).status,403);
  for(const [actor,opts,expected] of [[11,{mode:''},503],[11,{aal:'aal1'},403],[16,{session:111},403],[18,{},403],[19,{},403]]){
    const denied=await yearEdge(db,actor,opts).post(endpoint,workspace);
    assert.equal(denied.status,expected);
    assert.ok(!denied.body.data);
  }
  assert.equal((await yearEdge(db,13).post(endpoint,{...workspace,action:'claims',status:'open',after:null})).status,403);
  const error=await yearEdge(db,16,{fail:'service_year_workspace_185'}).post(endpoint,workspace);
  assert.deepEqual(error,{status:503,body:{status:503,error:'year_service_unavailable'}});
  assert.deepEqual(api.messages,[]);
});

test('mandatory actor budget denies with Retry-After before business work even with earlier routes off',async()=>{
  const actor=yearEdge(db,14);
  await db.exec("update private.actor_rate_policies set capacity=1,token_interval_us=3600000000 where policy_key='app'");
  try{
    assert.equal((await actor.post(endpoint,workspace)).status,200);
    const response=await actor.send(endpoint,workspace);
    assert.equal(response.status,429);
    assert.ok(Number(response.headers.get('retry-after'))>0);
    assert.equal((await response.json()).error,'rate_limit_exceeded');
    assert.deepEqual(actor.calls,['service_reserve_session_rate_budgets','service_year_workspace_185','service_reserve_session_rate_budgets']);
  }finally{await db.exec("update private.actor_rate_policies set capacity=60,token_interval_us=500000 where policy_key='app'");}
});

test('admin approval, teacher creation, automatic fulfillment and student access use the same persisted school',async()=>{
  const approval=await yearEdge(db,11).post(endpoint,{...workspace,action:'approveSubject',placementId:id(71),subjectId:id(51)});
  assert.equal(approval.status,200,JSON.stringify(approval));
  const rpc=serviceRpc(db);
  assert.equal((await runYearWorker(rpc)).enrolled,0);
  const read=yearEdge(db,16);
  const state=async()=>(await read.post(endpoint,workspace)).body.data.context.summary.subjects[0].state;
  assert.equal(await state(),'classroom_missing');
  const create={...workspace,action:'createClassroom',yearId:id(31),programmeId:id(81),designation:'A'};
  const staff=yearEdge(db,13);
  assert.equal((await staff.post(endpoint,create)).body.data.status,'created');
  assert.equal((await staff.post(endpoint,create)).body.data.status,'existing');
  assert.equal((await runYearWorker(rpc)).enrolled,1);
  assert.equal((await runYearWorker(rpc)).enrolled,0);
  assert.equal(await state(),'enrolled');
  assert.equal((await db.query('select count(*)::int n from institutional_class_enrollments')).rows[0].n,1);
});
