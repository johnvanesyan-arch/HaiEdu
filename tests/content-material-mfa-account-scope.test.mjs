import * as interfaceCopyBindings from './fixtures/interface-copy-bindings.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import vm from 'node:vm';

const FILE='web/content-material-mfa.mjs';
const A='81000000-0000-4000-8000-000000000001';
const B='81000000-0000-4000-8000-000000000002';
const SESSION_A='82000000-0000-4000-8000-000000000001';
const SESSION_B='82000000-0000-4000-8000-000000000002';
const SESSION_A2='82000000-0000-4000-8000-000000000003';
const FACTOR_A='83000000-0000-4000-8000-000000000001';
const FACTOR_B='83000000-0000-4000-8000-000000000002';
const PENDING='83000000-0000-4000-8000-000000000003';
const SECRET='FICTIONAL_A_ENROLLMENT_SECRET';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const copy=value=>JSON.parse(JSON.stringify(value));
const changed=()=>Object.assign(new Error('account_session_changed'),{code:'account_session_changed'});
function session(actor,id,aal='aal1') {
 const encoded=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 return {user:{id:actor},access_token:encoded({alg:'none'})+'.'+encoded({sub:actor,session_id:id,aal})+'.fictional',refresh_token:'fictional-refresh-'+id};
}
const identity=value=>value?JSON.parse(Buffer.from(value.access_token.split('.')[1],'base64url').toString()):null;
function source() {
 const manifestPath=process.env.HAIEDU_MFA_SOURCE_MANIFEST;
 let text;
 if(manifestPath) {
  const manifest=JSON.parse(readFileSync(manifestPath,'utf8')),sha=manifest.files[FILE];
  assert.match(sha,/^[a-f0-9]{64}$/);
  text=readFileSync(resolve(dirname(manifestPath),'blobs',sha),'utf8');
  assert.equal(createHash('sha256').update(text).digest('hex'),sha);
 } else text=readFileSync(FILE,'utf8');
 return text.replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
}

class Element {
 constructor(tag,all) {this.tagName=tag;this.all=all;this.children=[];this.listeners=new Map();this.value='';this.textContent='';this.open=false;this.removed=false;this.attributes=new Map();all.push(this);this.classList={add(){}};}
 set innerHTML(value) {
  this.markup=value;
  if(this.tagName==='dialog') {
   this.parts=new Map([
    ['select',new Element('select',this.all)],['input',new Element('input',this.all)],
    ['[role=status]',new Element('p',this.all)],['[data-verify]',new Element('button',this.all)],
    ['[data-cancel]',new Element('button',this.all)],['[data-enrollment]',new Element('div',this.all)],
   ]);
  }
 }
 get innerHTML(){return this.markup??'';}
 set src(value){this.attributes.set('src',value);}
 get src(){return this.attributes.get('src')??'';}
 setAttribute(name,value){this.attributes.set(name,value);}
 removeAttribute(name){this.attributes.delete(name);}
 append(...children){this.children.push(...children);if(this.tagName==='select'&&!this.value)this.value=children[0]?.value??'';}
 replaceChildren(...children){this.children=[...children];}
 querySelector(selector){return this.parts?.get(selector)??null;}
 addEventListener(event,fn){const entries=this.listeners.get(event)??[];entries.push(fn);this.listeners.set(event,entries);}
 dispatch(event){for(const fn of this.listeners.get(event)??[])fn({preventDefault(){}});}
 showModal(){this.open=true;}
 close(){this.open=false;}
 remove(){this.removed=true;}
 focus(){}
}

function harness({enrollment=false,aal='aal1',hold=null}={}) {
 const all=[],body=new Element('body',all),listeners=new Set(),calls=[],pending=[],adoptions=[],scopes=[];
 const factors=new Map([[A,enrollment?[]:[{id:FACTOR_A,factor_type:'totp',friendly_name:'A factor',status:'verified'}]],
  [B,[{id:FACTOR_B,factor_type:'totp',friendly_name:'B factor',status:'verified'}]]]);
 const realm={session:session(A,SESSION_A,aal),epoch:0,hold,calls,pending,adoptions,scopes,all};
 const captured=()=>copy(realm.session);
 const owner=value=>identity(value)?.sub??null;
 const dialogs=()=>all.filter(element=>element.tagName==='dialog'&&!element.removed);
 const invoke=async(kind,snapshot,payload,produce)=>{
  const who=identity(snapshot);calls.push({kind,actorId:who?.sub??null,sessionId:who?.session_id??null,payload});
  if(realm.hold===kind) {
   await new Promise((resolve,reject)=>pending.push({kind,resolve,reject,actorId:who?.sub,sessionId:who?.session_id}));
  }
  return produce();
 };
 const stateFor=(snapshot,verifiedOnly=false)=>({aal:{currentLevel:identity(snapshot).aal},factors:{totp:copy((factors.get(owner(snapshot))??[]).filter(f=>!verifiedOnly||f.status==='verified')),phone:[]}});
 const enrollFor=snapshot=>{
  const factor={id:PENDING,factor_type:'totp',friendly_name:'Pending A factor',status:'unverified',totp:{secret:SECRET,qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>'}};
  factors.get(owner(snapshot)).push(factor);return copy(factor);
 };
 const removeFor=(snapshot,id)=>{factors.set(owner(snapshot),(factors.get(owner(snapshot))??[]).filter(f=>f.id!==id));return {};};
 const emit=(event,next)=>{
  const previous=identity(realm.session),after=identity(next);
  const replaced=previous?.sub!==after?.sub||previous?.session_id!==after?.session_id;
  if(event==='SIGNED_OUT'||replaced)realm.epoch++;
  realm.session=next?copy(next):null;
  for(const fn of listeners)fn(event,realm.session);
  if(event==='SIGNED_OUT'||replaced)for(const dialog of dialogs())dialog.dispatch('material-session-ended');
 };
 const adopt=snapshot=>{
  const who=identity(snapshot);adoptions.push({actorId:who.sub,sessionId:who.session_id});
  for(const factor of factors.get(who.sub)??[])if(factor.id===PENDING)factor.status='verified';
  const adopted=session(who.sub,who.session_id,'aal2');emit('SIGNED_IN',adopted);return copy(adopted);
 };
 const legacy=async(kind,args,produce)=>{
  const snapshot=captured();
  try{return {data:await invoke(kind,snapshot,args,()=>produce(snapshot)),error:null};}
  catch(error){return {data:null,error};}
 };
 const client={auth:{
  getSession:async()=>{const snapshot=captured();return {data:{session:await invoke('initial',snapshot,null,()=>snapshot)},error:null};},
  onAuthStateChange(fn){listeners.add(fn);return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},
  mfa:{
   getAuthenticatorAssuranceLevel:()=>legacy('state',null,snapshot=>stateFor(snapshot).aal),
   listFactors:()=>legacy('factors',null,snapshot=>stateFor(snapshot).factors),
   enroll:args=>legacy('enroll',args,enrollFor),
   unenroll:args=>legacy('cleanup',args,snapshot=>removeFor(snapshot,args.factorId)),
   // Exact old SDK hazard model: completion publishes the captured A session
   // before the old caller can inspect its current-owner predicate.
   challengeAndVerify:args=>legacy('verify',args,adopt),
  },
 }};
 const createAccountMfaScope=async(main,snapshot,{isCurrent})=>{
  assert.equal(main,client);const own=copy(snapshot),who=identity(own),created=new Set();
  const scope={disposed:false};scopes.push(scope);
  const check=()=>{const now=identity(realm.session);if(scope.disposed||!isCurrent()||now?.sub!==who.sub||now?.session_id!==who.session_id)throw changed();};
  const scoped=async(kind,payload,produce)=>{check();const result=await invoke(kind,own,payload,produce);check();return result;};
  scope.state=()=>scoped('state',null,()=>stateFor(own,true));
  scope.enroll=async options=>{const value=await scoped('enroll',options,()=>enrollFor(own));created.add(value.id);return value;};
  scope.verify=async args=>{await scoped('verify',args,()=>({verified:true}));check();return adopt(own);};
  scope.cancelEnrollment=async id=>{check();assert.ok(created.has(id),'cleanup is limited to this scope enrollment');const factor=(factors.get(who.sub)??[]).find(f=>f.id===id);if(!factor||factor.status==='verified')return;return scoped('cleanup',{factorId:id},()=>removeFor(own,id));};
  scope.remove=()=>{throw Error('backup_factor_remove_must_not_clean_enrollment');};
  scope.dispose=()=>{scope.disposed=true;};
  check();return scope;
 };
 const api=vm.runInNewContext(`(()=>{${source()};return {ensureMaterialMfa};})()`,Object.assign({},interfaceCopyBindings,{
  createAccountMfaScope,accountSessionIdentity:value=>{const who=identity(value);return who?{actorId:who.sub,sessionId:who.session_id}:null;},document:{body,createElement:tag=>new Element(tag,all)},
 }));
 const begin=()=>{
  const epoch=realm.epoch,promise=api.ensureMaterialMfa(client,()=>epoch===realm.epoch);
  const settled={done:false};promise.then(value=>{settled.done=true;settled.value=value;},error=>{settled.done=true;settled.error=error;});
  return {promise,settled};
 };
 return {realm,api,client,begin,dialogs,factors,
  change(kind){if(kind==='signout')emit('SIGNED_OUT',null);else if(kind==='newSession')emit('SIGNED_IN',session(A,SESSION_A2));else {emit('SIGNED_IN',session(B,SESSION_B));if(kind==='aba')emit('SIGNED_IN',session(A,SESSION_A2));}},
  refresh(){const who=identity(realm.session);emit('TOKEN_REFRESHED',session(who.sub,who.session_id,who.aal));},
  release(error=null){for(const item of pending.splice(0)){if(error)item.reject(error);else item.resolve();}},
  cleanup(){for(const dialog of dialogs())dialog.dispatch('material-session-ended');for(const item of pending.splice(0))item.resolve();},
 };
}

async function ready(h) {for(let n=0;n<8&&!h.dialogs().length;n++)await flush();assert.equal(h.dialogs().length,1,'one current MFA dialog');return h.dialogs()[0];}
async function held(h,stage) {for(let n=0;n<8&&!h.realm.pending.some(item=>item.kind===stage);n++)await flush();assert.ok(h.realm.pending.some(item=>item.kind===stage),'controlled '+stage+' request reached');}
function erased(h,dialog) {
 assert.equal(dialog.open,false);assert.equal(dialog.removed,true);
 assert.equal(dialog.querySelector('input').value,'');
 assert.equal(dialog.querySelector('select').value,'');
 assert.equal(dialog.querySelector('[role=status]').textContent,'');
 for(const element of h.realm.all) {
  if(element.tagName==='code')assert.equal(element.textContent,'');
  if(element.tagName==='img')assert.equal(element.src,'');
 }
}

test('material MFA coalesces duplicate callers and verify clicks, then keeps normal same-owner success',async t=>{
 const h=harness({hold:'verify'});t.after(()=>h.cleanup());
 const first=h.begin(),second=h.begin(),dialog=await ready(h);
 assert.equal(h.realm.calls.filter(call=>call.kind==='state').length,1);
 dialog.querySelector('input').value='123456';
 const verified=dialog.querySelector('[data-verify]').onclick();
 await held(h,'verify');await dialog.querySelector('[data-verify]').onclick();
 assert.equal(h.realm.calls.filter(call=>call.kind==='verify').length,1);
 h.release();await verified;
 assert.equal(await first.promise,true);assert.equal(await second.promise,true);
 assert.deepEqual(h.realm.adoptions,[{actorId:A,sessionId:SESSION_A}]);
 erased(h,dialog);assert.ok(h.realm.scopes.every(scope=>scope.disposed));
});

test('material current AAL2 requires no dialog, factor creation or verification',async t=>{
 const h=harness({aal:'aal2'});t.after(()=>h.cleanup());
 assert.equal(await h.begin().promise,true);assert.equal(h.dialogs().length,0);
 assert.equal(h.realm.calls.filter(call=>['enroll','verify','cleanup'].includes(call.kind)).length,0);
 assert.ok(h.realm.scopes.every(scope=>scope.disposed));
});

for(const stage of ['initial','state','enroll'])for(const replacement of ['account','signout','aba','newSession']) {
 test(`material held ${stage} success/error cannot survive ${replacement}`,async t=>{
  for(const error of [null,new Error('FICTIONAL_PRIVATE_PROVIDER_ERROR')]) {
   const h=harness({enrollment:stage==='enroll',hold:stage});t.after(()=>h.cleanup());
   const active=h.begin();await held(h,stage);h.change(replacement);await flush();
   assert.equal(active.settled.done,true,'replacement immediately settles the old operation');
   assert.equal(active.settled.value,false);assert.equal(h.dialogs().length,0);
   const calls=h.realm.calls.length;h.release(error);await flush();await flush();
   assert.equal(h.realm.calls.length,calls,'late result cannot trigger another request or cleanup');
   assert.equal(h.realm.adoptions.length,0);assert.equal(h.dialogs().length,0);
   assert.ok(h.realm.scopes.every(scope=>scope.disposed));
  }
 });
}

for(const replacement of ['account','signout','aba','newSession']) {
 test(`material held verification success/error cannot adopt or display after ${replacement}`,async t=>{
  for(const error of [null,new Error('FICTIONAL_PRIVATE_PROVIDER_ERROR')]) {
   const h=harness({enrollment:true,hold:'verify'});let verified;t.after(async()=>{h.cleanup();await verified?.catch(()=>{});});
   const active=h.begin(),dialog=await ready(h);
   assert.ok(h.realm.all.some(element=>element.tagName==='code'&&element.textContent===SECRET));
   dialog.querySelector('input').value='123456';verified=dialog.querySelector('[data-verify]').onclick();await held(h,'verify');
   h.change(replacement);await flush();
   assert.equal(active.settled.done,true);assert.equal(active.settled.value,false);erased(h,dialog);
   const calls=h.realm.calls.length;h.release(error);await verified;await flush();
   assert.equal(h.realm.adoptions.length,0,'a stale response cannot overwrite the shared session');
   assert.equal(h.realm.calls.length,calls,'no late cleanup, refresh or follow-up');
   assert.equal(h.realm.calls.filter(call=>call.kind==='cleanup').length,0);
   assert.equal(h.dialogs().length,0);erased(h,dialog);
  }
 });
}

test('material same-session token refresh preserves the open form and normal verification',async t=>{
 const h=harness({hold:'verify'});t.after(()=>h.cleanup());
 const active=h.begin(),dialog=await ready(h);dialog.querySelector('input').value='123456';
 h.refresh();assert.equal(dialog.open,true);assert.equal(dialog.querySelector('input').value,'123456');
 const verified=dialog.querySelector('[data-verify]').onclick();await held(h,'verify');h.refresh();
 assert.equal(active.settled.done,false);h.release();await verified;
 assert.equal(await active.promise,true);assert.deepEqual(h.realm.adoptions,[{actorId:A,sessionId:SESSION_A}]);
});

test('material explicit cancel cleans only its own currently unverified enrollment',async t=>{
 for(const alreadyVerified of [false,true]) {
  const h=harness({enrollment:true});t.after(()=>h.cleanup());
  const active=h.begin(),dialog=await ready(h);
  if(alreadyVerified)h.factors.get(A).find(factor=>factor.id===PENDING).status='verified';
  await dialog.querySelector('[data-cancel]').onclick();assert.equal(await active.promise,false);erased(h,dialog);
  assert.equal(h.realm.calls.filter(call=>call.kind==='cleanup').length,alreadyVerified?0:1);
  assert.ok(h.realm.calls.filter(call=>call.kind==='cleanup').every(call=>call.actorId===A&&call.sessionId===SESSION_A));
  assert.equal(h.factors.get(A).some(factor=>factor.id===PENDING),alreadyVerified);
 }
});

test('material cancellation after a verification error never compensates an uncertain remote outcome',async t=>{
 const h=harness({enrollment:true,hold:'verify'});t.after(()=>h.cleanup());
 const active=h.begin(),dialog=await ready(h);dialog.querySelector('input').value='123456';
 const verified=dialog.querySelector('[data-verify]').onclick();await held(h,'verify');h.release(new Error('FICTIONAL_UNKNOWN_VERIFY_OUTCOME'));await verified;
 assert.equal(dialog.querySelector('[role=status]').textContent,'Կոդը չի հաստատվել։ Փորձեք նորից։');
 assert.equal(dialog.querySelector('[data-verify]').disabled,false);
 await dialog.querySelector('[data-cancel]').onclick();assert.equal(await active.promise,false);erased(h,dialog);
 assert.equal(h.realm.calls.filter(call=>call.kind==='cleanup').length,0);
 assert.equal(h.factors.get(A).some(factor=>factor.id===PENDING),true);
});

test('material session-ended during verification settles immediately and never cleans pending factors',async t=>{
 const h=harness({enrollment:true,hold:'verify'});let verified;t.after(async()=>{h.cleanup();await verified?.catch(()=>{});});
 const active=h.begin(),dialog=await ready(h);dialog.querySelector('input').value='123456';
 verified=dialog.querySelector('[data-verify]').onclick();await held(h,'verify');dialog.dispatch('material-session-ended');await flush();
 assert.equal(active.settled.done,true);assert.equal(active.settled.value,false);erased(h,dialog);
 assert.equal(h.realm.calls.filter(call=>call.kind==='cleanup').length,0);
 h.release();await verified;assert.equal(h.realm.adoptions.length,0);
});

test('material current initial/state failures preserve the original error and dispose without a dialog',async t=>{
 for(const stage of ['initial','state']) {
  const h=harness({hold:stage});t.after(()=>h.cleanup());const active=h.begin();await held(h,stage);
  const error=new Error('FICTIONAL_SDK_FAILURE');h.release(error);
  await assert.rejects(active.promise,actual=>actual===error);
  assert.equal(h.dialogs().length,0);assert.ok(h.realm.scopes.every(scope=>scope.disposed));
 }
});
