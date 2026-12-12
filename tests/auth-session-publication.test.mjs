// White-box publication boundary only; the actual pinned SDK is qualified by
// account-mfa-sdk.browser.test.mjs. This fake Auth models public setSession's
// asynchronous validation boundary, never substitutes for native SDK evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuthPublicationStorage,publishMfaSession,assertMfaSessionHandoff,canPublishAuthEvent,supportsMfaSessionHandoff,sessionOwner} from '../web/auth-session-publication.mjs';
const jwt=(actor,sid,exp=Math.floor(Date.now()/1000)+3600)=>'e30.'+Buffer.from(JSON.stringify({sub:actor,session_id:sid,exp})).toString('base64url')+'.synthetic';
const session=(actor='A',sid='A1',version=1)=>({user:{id:actor},access_token:jwt(actor,sid)+version,refresh_token:'synthetic-'+actor+version});
function fixture({locks=true}={}){
 const source=session(),candidate=session('A','A1',2),B=session('B','B1'),values=new Map([['primary',JSON.stringify(source)]]),writes=[],lockCalls=[];let held=false;
 const raw={getItem:k=>values.get(k)??null,setItem:(k,v)=>{if(k==='primary'&&locks)assert.equal(held,true);values.set(k,v);writes.push({key:k,value:JSON.parse(v)});},removeItem:k=>{if(k==='primary'&&locks)assert.equal(held,true);values.delete(k);writes.push({key:k,remove:true});}};
 const lock=locks?{request:async(name,options,work)=>{lockCalls.push({name,options});assert.equal(held,false);held=true;try{return work();}finally{held=false;}}}:undefined;
 const adapter=createAuthPublicationStorage('primary',raw,lock);let release,entered;const pending=new Promise(resolve=>release=resolve);const began=new Promise(resolve=>entered=resolve);let calls=0;
 const auth={async setSession(){calls++;entered();await pending;await adapter.storage.setItem('primary',JSON.stringify(candidate));return{data:{session:candidate},error:null};}};adapter.attach(auth);
 return{source,candidate,B,adapter,auth,values,writes,lockCalls,release,began,calls:()=>calls};
}
test('session identity requires matching actor and explicit session ID; malformed tokens do not compare equal',()=>{
 assert.deepEqual(sessionOwner(session()),{actorId:'A',sessionId:'A1'});
 for(const s of [null,{},session('A',''),{...session(),user:{id:'B'}},{user:{id:'A'},access_token:'malformed'}])assert.equal(sessionOwner(s),null);
});
test('candidate validation gap cannot overwrite a newer B session; actual write checks stay inside lock',async()=>{
 const f=fixture();const operation=publishMfaSession(f.auth,f.candidate,{sourceSession:f.source,isCurrent:()=>true});await f.began;
 await f.adapter.storage.setItem('primary',JSON.stringify(f.B));f.release();await assert.rejects(operation,e=>e.code==='account_session_changed');
 assert.equal(JSON.parse(f.values.get('primary')).user.id,'B');assert.equal(f.writes.length,1);assert.equal(f.lockCalls.length,2);assert.ok(f.lockCalls.every(x=>x.name==='haiedu:auth-session:primary'&&x.options.mode==='exclusive'));
});
test('ordinary primary writes and removal use the same lock; late null/session events reflect current stored identity',async()=>{
 const f=fixture();assert.equal(supportsMfaSessionHandoff(f.auth),true);assert.equal(canPublishAuthEvent(f.auth,'SIGNED_IN',f.source),true);
 await f.adapter.storage.setItem('primary',JSON.stringify(f.B));assert.equal(canPublishAuthEvent(f.auth,'SIGNED_IN',f.source),false);assert.equal(canPublishAuthEvent(f.auth,'SIGNED_IN',f.B),true);assert.equal(canPublishAuthEvent(f.auth,'SIGNED_OUT',null),false);
 await f.adapter.storage.removeItem('primary');assert.equal(canPublishAuthEvent(f.auth,'SIGNED_OUT',null),true);assert.equal(canPublishAuthEvent(f.auth,'SIGNED_IN',f.B),false);assert.equal(f.lockCalls.length,2);
});
test('actor/session mismatch, expiry, stale epoch and unsupported handoff refuse before public session adoption',async()=>{
 for(const make of [()=>session('B','B1'),()=>session('A','Anew'),()=>({...session(),access_token:jwt('A','A1',1)})]){const f=fixture();await assert.rejects(publishMfaSession(f.auth,make(),{sourceSession:f.source,isCurrent:()=>true}),e=>e.code==='account_session_changed');assert.equal(f.calls(),0);assert.equal(f.writes.length,0);}
 const f=fixture();await assert.rejects(publishMfaSession(f.auth,f.candidate,{sourceSession:f.source,isCurrent:()=>false}),e=>e.code==='account_session_changed');assert.equal(f.calls(),0);
 const unsupported=fixture({locks:false});assert.equal(supportsMfaSessionHandoff(unsupported.auth),false);await assert.rejects(publishMfaSession(unsupported.auth,unsupported.candidate,{sourceSession:unsupported.source,isCurrent:()=>true}),e=>e.code==='mfa_session_handoff_unavailable');assert.equal(unsupported.calls(),0);
});
test('normal candidate adopts once and event checks do not admit an old A session after B replaces it',async()=>{
 const f=fixture();const pending=publishMfaSession(f.auth,f.candidate,{sourceSession:f.source,isCurrent:()=>true});await f.began;f.release();assert.deepEqual(await pending,f.candidate);assert.equal(f.calls(),1);assert.equal(f.writes.length,1);assert.equal(canPublishAuthEvent(f.auth,'SIGNED_IN',f.candidate),true);
 await f.adapter.storage.setItem('primary',JSON.stringify(f.B));assert.equal(canPublishAuthEvent(f.auth,'SIGNED_IN',f.candidate),false);
});
test('MFA preflight exercises a present but refusing lock API without writing or invoking Auth',async()=>{
 const original=session(),values=new Map([['primary',JSON.stringify(original)]]);let requests=0,writes=0;
 const denied=Error('synthetic_coordination_refused');
 const adapter=createAuthPublicationStorage('primary',{getItem:k=>values.get(k)??null,setItem:()=>writes++,removeItem:()=>writes++},{request:async()=>{requests++;throw denied;}});
 const auth={setSession:()=>{throw Error('must_not_invoke_auth');}};adapter.attach(auth);
 await assert.rejects(assertMfaSessionHandoff(auth,original,()=>true),e=>e===denied);assert.equal(requests,1);assert.equal(writes,0);assert.equal(JSON.parse(values.get('primary')).access_token,original.access_token);
});
