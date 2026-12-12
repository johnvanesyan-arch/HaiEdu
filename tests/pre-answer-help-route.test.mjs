// Boundary-only doubles: SQL policy and persistence are qualified separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import {routeGovernedLearning} from '../supabase/functions/_shared/governed-learning-runtime.mjs';

const id=n=>'75000000-0000-4000-8000-'+String(n).padStart(12,'0');
const token='fixture.'+Buffer.from(JSON.stringify({session_id:id(1)})).toString('base64url')+'.signature';
async function route(operation,message,code='HNT02') {
  const query={select(){return this;},eq(){return this;},async maybeSingle(){return {data:{assessment_policy_binding_id:id(2)},error:null};}};
  const admin={from(name){assert.equal(name,'learning_sessions');return query;},async rpc(name){
    assert.equal(name,'service_governed_learning_operation');
    return {data:null,error:{message,code,details:'private learner or SQL detail',hint:'private hint'}};
  }};
  const body={sessionId:id(3),sessionItemId:id(4),...(operation==='answer'?{itemId:id(5),response:{value:'A'}}:{})};
  return routeGovernedLearning({admin,studentId:id(6),token,request:new Request('https://local.invalid',{method:'POST',body:JSON.stringify(body)}),operation});
}

test('only exact help HNT02 blank-draft refusal becomes sanitized409 without generic error logging',async t=>{
  const log=t.mock.method(console,'error',()=>{});
  assert.deepEqual(await route('help','pre_answer_help_requires_blank_draft'),{
    status:409,body:{error:'pre_answer_help_requires_blank_draft'},
  });
  assert.equal(log.mock.callCount(),0);
  for(const [message,code] of [['pre_answer_help_requires_blank_draft','P0001'],
    ['private pre_answer_help_requires_blank_draft detail','HNT02'],['pre_answer_help_requires_blank_draft ','HNT02']]){
    assert.deepEqual(await route('help',message,code),{status:500,body:{error:'hint_recording_failed'}});
  }
  assert.equal(log.mock.callCount(),3);
});

test('other help errors and non-help operations retain their previous handling',async t=>{
  const log=t.mock.method(console,'error',()=>{});
  assert.deepEqual(await route('help','hint_state_conflict','HNT01'),{status:409,body:{error:'hint_state_conflict'}});
  assert.deepEqual(await route('help','remediation_guide_missing','P0001'),{status:409,body:{error:'remediation_guide_missing'}});
  assert.deepEqual(await route('answer','pre_answer_help_requires_blank_draft'),{status:403,body:{error:'learning_context_unavailable'}});
  assert.equal(log.mock.callCount(),0);
});
