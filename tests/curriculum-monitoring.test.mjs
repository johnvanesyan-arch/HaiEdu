import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {installClientFailureReporter} from '../web/client-failure-reporter.mjs';
import {invokeRateAware,rateLimitMessage} from '../web/rate-budget-feedback.mjs';

async function fixture(t,invoke){
 const sent=[],token='e30.'+Buffer.from(JSON.stringify({session_id:randomUUID()})).toString('base64url')+'.private-token-canary';
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'private-actor-canary'},access_token:token}}}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};}},functions:{invoke}};
 const window={location:{origin:'http://127.0.0.1',pathname:'/curriculum-transition.html'},document:{querySelector:()=>({content:'a'.repeat(64)})},addEventListener(){}};
 const reporter=installClientFailureReporter(client,'http://127.0.0.1','local-public',{enabled:true,window,fetchImpl:async(_url,options)=>{sent.push(JSON.parse(options.body));return new Response(null,{status:204});}});
 t.after(()=>reporter.dispose());await new Promise(resolve=>setImmediate(resolve));assert.equal(reporter.active(),true);
 return {client,reporter,sent};
}
test('curriculum semantic observation opts out only for one invocation without changing SDK input or result',async t=>{
 const result={data:null,error:{context:new Response('{}',{status:503})}},options={body:{private:'manifest-canary'}},calls=[];
 const f=await fixture(t,async(...args)=>{calls.push(args);return result;});
 assert.equal(await invokeRateAware(f.client,'manage-curriculum-transition',options,{observeFailure:false}),result);
 await f.reporter.settled();assert.deepEqual(f.sent,[]);assert.deepEqual(calls,[['manage-curriculum-transition',options]]);
 // The same route remains observed for any caller that keeps the default.
 assert.equal(await invokeRateAware(f.client,'manage-curriculum-transition',options),result);
 await f.reporter.settled();assert.equal(f.sent.length,1);assert.equal(f.sent[0].operation,'admin_action');assert.equal(f.sent[0].category,'service_failure');
 assert.doesNotMatch(JSON.stringify(f.sent),/canary|manifest|signature|session_id/);
});
test('semantic opt-out preserves thrown error identity and never retries',async t=>{
 const original=Error('private-provider-diagnostic-canary');let calls=0;
 const f=await fixture(t,async()=>{calls++;throw original;});
 await assert.rejects(invokeRateAware(f.client,'manage-curriculum-transition',{}, {observeFailure:false}),error=>error===original);
 await f.reporter.settled();assert.equal(calls,1);assert.deepEqual(f.sent,[]);
});
test('semantic opt-out retains rate refusal feedback and the original unread body',async t=>{
 const payload={error:'rate_limit_exceeded',retryAfterSeconds:7};
 const original={data:null,error:{context:new Response(JSON.stringify(payload),{status:429,headers:{'Retry-After':'5'}})}};let calls=0;
 const f=await fixture(t,async()=>{calls++;return original;});
 const result=await invokeRateAware(f.client,'manage-curriculum-transition',{}, {observeFailure:false});
 assert.equal(result.error.code,'rate_limit_exceeded');assert.equal(result.error.status,429);assert.equal(rateLimitMessage(result.error),'Խնդրում ենք սպասել 5 վայրկյան և կրկին փորձել։');
 assert.deepEqual(await original.error.context.json(),payload);await f.reporter.settled();assert.equal(calls,1);assert.deepEqual(f.sent,[]);
});
