import * as interfaceCopyBindings from './fixtures/interface-copy-bindings.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as rate from '../web/rate-budget-feedback.mjs';
import * as copy from '../web/interface-errors.hy.mjs';
import {sessionOwner as accountSessionIdentity} from '../web/auth-session-publication.mjs';
import {escapeHtml,isSafeInternalHref} from '../web/text-safety.mjs';

const baseline=process.env.HAIEDU_MFA_BASELINE_MANIFEST;
const meta=baseline?JSON.parse(readFileSync(baseline,'utf8')):null;
const original=meta?readFileSync(new URL('blobs/'+meta.files['web/admin.js'],new URL('file://'+baseline)),'utf8'):readFileSync('web/admin.js','utf8');
const source=original.replace(/^import .*;\n/gm,'');
const token=(id,tag='base',sid='session-'+id,aal='aal2')=>['fixture',Buffer.from(JSON.stringify({sub:id,session_id:sid,tag,aal})).toString('base64url'),'fixture'].join('.');
const session=(id,tag='base',sid='session-'+id,aal='aal2')=>({user:{id},access_token:token(id,tag,sid,aal)});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const flush=()=>new Promise(r=>setImmediate(r));
class Element {
 constructor(){this.textContent='';this.innerHTML='';this.value='';this.style={};this.dataset={};this.listeners=new Map();const names=new Set(['hidden']);this.classList={add:n=>names.add(n),remove:n=>names.delete(n),contains:n=>names.has(n),toggle:(n,b)=>b?names.add(n):names.delete(n)};}
 replaceChildren(){this.textContent='';this.innerHTML='';}addEventListener(k,f){this.listeners.set(k,f);}querySelectorAll(){return [];}querySelector(){return null;}
}
function harness({initial=session('A'),heldInitial=false}={}){
 const initialRead=deferred(),nodes=new Map(),calls={profiles:[],aal:[],views:[],other:[]};let listener,current=initial;
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
 const profile=(id,pinned,token)=>{const d=deferred();calls.profiles.push({id,pinned,token,...d});return d.promise;};
 const client={auth:{getSession:()=>heldInitial?initialRead.promise:Promise.resolve({data:{session:initial}}),onAuthStateChange:f=>listener=f,mfa:{getAuthenticatorAssuranceLevel:token=>{const d=deferred();calls.aal.push({token,actor:current?.user?.id,...d});return d.promise;}}},from(){let id;return{select(){return this;},eq(_k,v){id=v;return this;},maybeSingle:()=>profile(id,false,current?.access_token)};},functions:{invoke:(name,{body})=>{const d=deferred();
  // Home also reads the invitation list on its own; these tests follow the authorized dashboard reads.
  (name==='get-admin-dashboard'?calls.views:calls.other).push({name,body,actor:current?.user?.id,...d});return d.promise;}}};
 const loading=vm.runInNewContext(`(async()=>{${source};return {bootstrapAdminConsole,ensureMfa,snapshot:()=>({actor,adminEntryPromise})};})()`,Object.assign({},interfaceCopyBindings,{...rate,...copy,createAdminRegions:()=>({forget(){}}),regionError:()=>null,accountSessionIdentity,esc:escapeHtml,isSafeInternalHref,window:{__haieduSupabaseClient:client,location:{hash:''},addEventListener(){}},document:{getElementById:get,querySelectorAll:()=>[]},atob,TextDecoder,location:{href:'https://fixture.invalid/admin.html'},Response,SUPABASE_URL:'https://fixture.invalid',SUPABASE_PUBLISHABLE_KEY:'fixture',createReadOnlyClient(_u,_k,{accessToken}){return{from(){let id;return{select(){return this;},eq(_k,v){id=v;return this;},maybeSingle:async()=>profile(id,true,await accessToken())};}};}}));
 return {loading,calls,get,event(event,next){current=next;listener(event,next);},initialRead};
}
const active={data:{role:'admin',account_status:'active'}};
const denied={data:{role:'student',account_status:'active'}};
async function ready(h,profileIndex=0,aalIndex=0,viewIndex=0,id='A'){
 await flush();h.calls.profiles[profileIndex].resolve(active);await flush();h.calls.aal[aalIndex].resolve({data:{currentLevel:'aal2'}});await flush();h.calls.views[viewIndex].resolve({data:{actor:{id},summary:{}}});await flush();
}
const visible=(h,id)=>!h.get(id).classList.contains('hidden');
test('held initial session cannot revive A after B or signout was observed',async()=>{
 for(const next of [session('B'),null]){
  const h=harness({heldInitial:true});h.event(next?'SIGNED_IN':'SIGNED_OUT',next);await flush();
  if(next){h.calls.profiles[0].resolve(denied);await flush();}
  const count=h.calls.profiles.length;h.initialRead.resolve({data:{session:session('A')}});await flush();
  assert.equal(h.calls.profiles.length,count);await h.loading;assert.equal(visible(h,'console'),false);assert.equal(visible(h,'authPanel'),true);
 }
});
test('profile and AAL are pinned to one captured JWT; B cannot inherit late A authority',async()=>{
 const h=harness();await flush();assert.equal(h.calls.profiles[0].id,'A');assert.equal(h.calls.profiles[0].token,token('A'));assert.equal(h.calls.profiles[0].pinned,true);
 h.calls.profiles[0].resolve(active);await flush();assert.equal(h.calls.aal[0].token,token('A'));
 h.event('SIGNED_IN',session('B'));await flush();h.calls.profiles[1].resolve(denied);await flush();
 h.calls.aal[0].resolve({data:{currentLevel:'aal2'}});await h.loading;
 assert.equal(visible(h,'console'),false);assert.equal(h.calls.views.length,0);assert.equal(visible(h,'authPanel'),true);
});
test('late profile success or error is discarded after switch/signout',async()=>{
 for(const reject of [false,true]){
  const h=harness();await flush();h.event('SIGNED_IN',session('B'));await flush();h.calls.profiles[1].resolve(denied);await flush();
  const message=h.get('authMessage').textContent;
  reject?h.calls.profiles[0].reject(new Error('PRIVATE prior profile')):h.calls.profiles[0].resolve(active);
  await flush();assert.equal(h.calls.aal.length,0);await h.loading;assert.equal(h.get('authMessage').textContent,message);assert.equal(visible(h,'console'),false);
 }
 const h=harness();await flush();h.event('SIGNED_OUT',null);h.calls.profiles[0].resolve(active);await flush();assert.equal(h.calls.aal.length,0);await h.loading;assert.equal(visible(h,'authPanel'),true);
});
test('A to B to A invalidates old work and its finally cannot clear the new entry',async()=>{
 const h=harness();await flush();h.event('SIGNED_IN',session('B'));await flush();h.event('SIGNED_IN',session('A','new'));await flush();assert.equal(h.calls.profiles.length,3);
 h.calls.profiles[0].resolve(active);await flush();assert.equal(h.calls.aal.length,0);await h.loading;const count=h.calls.profiles.length;
 h.event('SIGNED_IN',session('A','new'));await flush();assert.equal(h.calls.profiles.length,count);
 h.calls.profiles[1].resolve(active);await flush();assert.equal(h.calls.aal.length,0);
 await ready(h,2,0,0,'A');assert.equal(h.calls.aal[0].token,token('A','new'));assert.equal(visible(h,'console'),true);
});
test('late initial dashboard cannot redraw old account data after a switch',async()=>{
 const h=harness();await flush();h.calls.profiles[0].resolve(active);await flush();h.calls.aal[0].resolve({data:{currentLevel:'aal2'}});await flush();assert.equal(h.calls.views.length,1);
 h.event('SIGNED_IN',session('B'));await flush();h.calls.profiles[1].resolve(denied);await flush();
 h.calls.views[0].resolve({data:{actor:{id:'A'},summary:{activeSchools:918273}}});await h.loading;
 assert.equal(visible(h,'console'),false);assert.equal(h.get('stats').innerHTML,'');assert.equal((await h.loading).snapshot().actor,null);
});
test('same-actor token refresh coalesces pending entry and does not refetch a ready view',async()=>{
 const h=harness();await flush();h.event('TOKEN_REFRESHED',session('A','refresh'));await flush();assert.equal(h.calls.profiles.length,1);
 await ready(h);await h.loading;h.event('TOKEN_REFRESHED',session('A','next'));await flush();assert.equal(h.calls.profiles.length,1);assert.equal(h.calls.aal.length,1);assert.equal(h.calls.views.length,1);assert.equal(visible(h,'console'),true);
});
test('MFA authority upgrade supersedes the older same-account AAL read',async()=>{
 const h=harness();await flush();h.calls.profiles[0].resolve(active);await flush();
 h.event('MFA_CHALLENGE_VERIFIED',session('A','aal2'));await flush();h.calls.profiles[1].resolve(active);await flush();h.calls.aal[1].resolve({data:{currentLevel:'aal2'}});await flush();h.calls.views[0].resolve({data:{actor:{id:'A'},summary:{}}});await flush();
 h.calls.aal[0].resolve({data:{currentLevel:'aal1'}});await h.loading;assert.equal(visible(h,'console'),true);assert.equal(visible(h,'mfaPanel'),false);assert.equal(h.calls.aal[1].token,token('A','aal2'));
});
test('late AAL failure cannot replace new-account or signed-out feedback',async()=>{
 for(const next of [session('B'),null]){
  const h=harness();await flush();h.calls.profiles[0].resolve(active);await flush();
  h.event(next?'SIGNED_IN':'SIGNED_OUT',next);await flush();if(next){h.calls.profiles[1].resolve(denied);await flush();}
  const text=h.get('authMessage').textContent;h.calls.aal[0].reject(new Error('PRIVATE old AAL failure'));await h.loading;
  assert.equal(h.get('authMessage').textContent,text);assert.equal(visible(h,'console'),false);assert.equal(h.calls.views.length,0);
 }
});
test('same-user new session invalidates old AAL authority while same-session refresh remains stable',async()=>{
 const h=harness();await flush();h.calls.profiles[0].resolve(active);await flush();
 h.event('SIGNED_IN',session('A','new-login','different-session-A'));await flush();assert.equal(h.calls.profiles.length,2);
 h.calls.profiles[1].resolve(active);await flush();h.calls.aal[1].resolve({data:{currentLevel:'aal1'}});await flush();assert.equal(visible(h,'mfaPanel'),true);
 h.calls.aal[0].resolve({data:{currentLevel:'aal2'}});await h.loading;
 assert.equal(visible(h,'console'),false);assert.equal(visible(h,'mfaPanel'),true);assert.equal(h.calls.views.length,0);assert.equal(h.calls.aal[1].token,token('A','new-login','different-session-A'));
});
test('guarded MFA handoff SIGNED_IN supersedes a pending same-session AAL read',async()=>{
 const h=harness();await flush();h.calls.profiles[0].resolve(active);await flush();
 h.event('SIGNED_IN',session('A','guarded-aal2-handoff'));await flush();assert.equal(h.calls.profiles.length,2);
 await ready(h,1,1,0,'A');h.calls.aal[0].resolve({data:{currentLevel:'aal1'}});await h.loading;
 assert.equal(visible(h,'console'),true);assert.equal(visible(h,'mfaPanel'),false);assert.equal(h.calls.aal[1].token,token('A','guarded-aal2-handoff'));
});
test('same-session SIGNED_IN authority upgrade rechecks an already-visible MFA panel',async()=>{
 const h=harness();await flush();h.calls.profiles[0].resolve(active);await flush();h.calls.aal[0].resolve({data:{currentLevel:'aal1'}});await h.loading;assert.equal(visible(h,'mfaPanel'),true);
 h.event('SIGNED_IN',session('A','adopted-aal2'));await flush();assert.equal(h.calls.profiles.length,2);await ready(h,1,1,0,'A');
 assert.equal(visible(h,'console'),true);assert.equal(visible(h,'mfaPanel'),false);assert.equal(h.calls.views.length,1);
});

test('rejected initial read after B or signout cannot reject the module or replace feedback',async()=>{
 for(const next of [session('B'),null]){
  const h=harness({heldInitial:true});h.event(next?'SIGNED_IN':'SIGNED_OUT',next);await flush();if(next){h.calls.profiles[0].resolve(denied);await flush();}
  const message=h.get('authMessage').textContent;h.initialRead.reject(new Error('PRIVATE obsolete initial read'));await assert.doesNotReject(h.loading);
  assert.equal(h.get('authMessage').textContent,message);assert.equal(visible(h,'console'),false);
 }
});
test('a current initial read error uses existing fixed feedback and sends no privileged read',async()=>{
 for(const rejected of [true,false]){
  const h=harness({heldInitial:true});const error=new Error('PRIVATE current initial read');
  if(rejected)h.initialRead.reject(error);else h.initialRead.resolve({data:{session:null},error});
  await assert.doesNotReject(h.loading);assert.equal(visible(h,'authPanel'),true);assert.equal(h.get('authMessage').textContent,copy.errorTextHy.operationRetry);assert.equal(h.calls.profiles.length,0);assert.equal(h.calls.aal.length,0);
 }
});

test('refresh AAL downgrade or unknown hint schedules authoritative reentry, never grants access',async()=>{
 for(const hint of ['aal1',null]){
  const h=harness();await ready(h);await h.loading;assert.equal(visible(h,'console'),true);
  h.event('TOKEN_REFRESHED',session('A','refresh-downgrade','session-A',hint));await flush();assert.equal(visible(h,'console'),false);assert.equal(h.calls.profiles.length,2);
  h.calls.profiles[1].resolve(active);await flush();h.calls.aal[1].resolve({data:{currentLevel:'aal1'}});await flush();assert.equal(visible(h,'console'),false);assert.equal(visible(h,'mfaPanel'),true);assert.equal(h.calls.views.length,1);
 }
});
