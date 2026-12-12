import test from 'node:test';
import assert from 'node:assert/strict';
import {routeStudentDashboard} from '../supabase/functions/_shared/student-dashboard-handler.mjs';
import {contextFixture,id,now} from './fixtures/learning-context.mjs';

const token=`x.${Buffer.from(JSON.stringify({session_id:id(401)})).toString('base64url')}.x`;
const request=body=>new Request('https://fixture.invalid',{method:'POST',body:JSON.stringify(body)});
function selected(f){return {enrollmentId:f.choice.enrollmentId,curriculumReleaseId:f.choice.curriculumReleaseId,unitId:f.choice.unitId};}
function setup(t,result){
  t.mock.timers.enable({apis:['Date'],now});
  const f=contextFixture(),calls=[];
  f.admin.rpc=async(name,args)=>{calls.push({name,args});return result;};
  return {...f,rpcCalls:calls,route:body=>routeStudentDashboard({admin:f.admin,studentId:id(1),token,request:request(body??selected(f))})};
}

test('selected dashboard returns retryable curriculum busy without private error details',async t=>{
  const f=setup(t,{data:null,error:{message:'curriculum_transition_busy',code:'55P03',details:'private fixture detail'}});
  assert.deepEqual(await f.route(),{status:503,body:{error:'learning_context_service_unavailable'}});
  assert.equal(f.rpcCalls.length,1);
  assert.equal(f.rpcCalls[0].name,'service_student_learning_dashboard');
});

test('dashboard authorization and unrelated errors retain their sanitized403 response',async t=>{
  for(const message of ['learning_context_unavailable','unrelated curriculum_transition_busy detail','other database error']){
    const f=setup(t,{data:null,error:{message,details:'private fixture detail'}});
    assert.deepEqual(await f.route(),{status:403,body:{error:'learning_context_unavailable'}});
    t.mock.timers.reset();
  }
});

test('selected dashboard success retains exact data and authorized context',async t=>{
  const data={dashboardVersion:'fixture',readOnly:true,history:[],skills:[]};
  const f=setup(t,{data,error:null}),result=await f.route();
  assert.equal(result.status,200);
  assert.deepEqual({...result.body,context:undefined},{...data,context:undefined});
  assert.equal(result.body.context.enrollmentId,id(112));
  assert.deepEqual(f.rpcCalls[0].args,{p_student_id:id(1),p_auth_session_id:id(401),p_enrollment_id:id(112),p_release_id:id(104),p_unit_id:id(120)});
});

test('foreign enrollment still refuses before the selected dashboard RPC',async t=>{
  const f=setup(t,{data:null,error:{message:'curriculum_transition_busy'}});
  assert.deepEqual(await f.route({...selected(f),enrollmentId:id(312)}),{status:403,body:{error:'learning_context_unavailable'}});
  assert.equal(f.rpcCalls.length,0);
});

test('navigation and legacy dashboard selection retain their existing routes',async t=>{
  const data={navigationVersion:'fixture',courses:[]},f=setup(t,{data,error:null});
  assert.deepEqual(await f.route({navigation:true}),{status:200,body:data});
  assert.equal(f.rpcCalls[0].name,'service_student_learning_navigation');
  assert.equal(await f.route({}),null);
});
