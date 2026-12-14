import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {accountSessionIdentity,createAccountMfaScope} from './supabase-browser.bundle.mjs';

// Used only by unit-material review. Supabase verifies the factor and issues the AAL2 session.
const clients = new WeakMap();
const changed = error => error?.message === 'account_session_changed' || error?.code === 'account_session_changed';

function observeClient(client) {
 let state=clients.get(client);
 if(state)return state;
 state={epoch:0,owner:undefined,run:null};
 const observe=(event,session)=>{
  const identity=event==='SIGNED_OUT'?null:accountSessionIdentity(session);
  const owner=identity?identity.actorId+':'+identity.sessionId:null;
  // A late initial read may establish an owner, but never undo an observed
  // replacement. The counter records A→B→A even when the final ID is A again.
  const replaced=event==='SIGNED_OUT'||(state.owner!==undefined&&owner!==state.owner)
    ||(state.owner===undefined&&event==='SIGNED_IN');
  state.owner=owner;
  if(replaced){state.epoch++;state.run?.cancel();}
 };
 const subscription=client.auth.onAuthStateChange(observe);
 if(typeof subscription?.data?.subscription?.unsubscribe!=='function')throw Error('account_session_changed');
 clients.set(client,state);
 return state;
}

export async function ensureMaterialMfa(client,isCurrent){
 const state=observeClient(client);
 if(state.run){
  if(state.run.current()&&!state.run.done)return state.run.promise;
  state.run.cancel();
 }
 if(!isCurrent())return false;
 const epoch=state.epoch;
 let resolve,reject;
 const run={owner:null,scope:null,dialog:null,input:null,status:null,select:null,secret:null,qr:null,enrollmentId:null,
  busy:false,verificationAttempted:false,done:false,finishing:false,promise:new Promise((yes,no)=>{resolve=yes;reject=no;})};
 run.current=()=>!run.done&&state.run===run&&epoch===state.epoch&&isCurrent()
   &&(run.owner===null||state.owner===run.owner);
 const clear=()=>{
  if(run.input)run.input.value='';
  if(run.status)run.status.textContent='';
  if(run.select){run.select.value='';run.select.replaceChildren();}
  if(run.secret)run.secret.textContent='';
  run.qr?.removeAttribute('src');
  if(run.dialog){run.dialog.replaceChildren();if(run.dialog.open)run.dialog.close();run.dialog.remove();run.dialog=null;}
  run.enrollmentId=null;
 };
 const complete=(ok,error)=>{
  if(run.done)return;
  const allowed=ok&&run.current();
  run.done=true;clear();run.scope?.dispose();run.scope=null;
  if(state.run===run)state.run=null;
  if(error)reject(error);else resolve(Boolean(allowed));
 };
 run.cancel=()=>complete(false);
 state.run=run;
 const finish=async(ok,cleanup=false)=>{
  if(run.done||run.finishing)return;
  run.finishing=true;
  const factorId=run.enrollmentId,remove=cleanup&&!run.busy&&!run.verificationAttempted&&factorId&&run.current();
  clear();
  // Only an explicit cancellation under this still-current owner may clean up
  // its known pending factor. An in-flight verification has an unknown remote
  // outcome and is never compensated using a replacement account.
  if(remove){try{await run.scope.cancelEnrollment(factorId);}catch{}}
  complete(ok);
 };
 const start=async()=>{
  const {data,error}=await client.auth.getSession();
  if(!run.current())return complete(false);
  if(error)throw error;
  const session=data?.session,identity=accountSessionIdentity(session);
  if(!identity)return complete(false);
  const owner=identity.actorId+':'+identity.sessionId;
  if(state.owner===undefined)state.owner=owner;
  if(state.owner!==owner)return complete(false);
  run.owner=owner;
  const scope=await createAccountMfaScope(client,session,{isCurrent:run.current});
  if(!run.current()){scope.dispose();return complete(false);}
  run.scope=scope;
  const security=await scope.state();
  if(!run.current())return complete(false);
  if(security.aal?.currentLevel==='aal2')return complete(true);
  let factors=(security.factors?.totp??[]).filter(f=>f.status==='verified'&&(!f.factor_type||f.factor_type==='totp')),enrollment=null;
  if(!factors.length){
   enrollment=await scope.enroll({factorType:'totp',friendlyName:uiText('contentReview.content-material-mfa.start.001', undefined, contentReviewTextHy)});
   if(!run.current())return complete(false);
   run.enrollmentId=enrollment.id;factors=[enrollment];
  }
  const dialog=document.createElement('dialog');run.dialog=dialog;dialog.className='material-mfa';dialog.setAttribute('aria-label',uiText('contentReview.content-material-mfa.start.002', undefined, contentReviewTextHy));
  dialog.innerHTML=`<h2>${escapeCopy(uiText('contentReview.content-material-mfa.start.002', undefined, contentReviewTextHy))}</h2><p>${escapeCopy(uiText('contentReview.content-material-mfa.start.003', undefined, contentReviewTextHy))}</p><div data-enrollment></div><label>${escapeCopy(uiText('contentReview.content-material-mfa.start.004', undefined, contentReviewTextHy))}<select></select></label><label>${escapeCopy(uiText('contentReview.content-material-mfa.start.005', undefined, contentReviewTextHy))}<input inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label><p role="status"></p><div class="material-actions"><button type="button" data-verify>${escapeCopy(uiText('contentReview.content-material-mfa.start.006', undefined, contentReviewTextHy))}</button><button type="button" data-cancel class="ghost">${escapeCopy(uiText('contentReview.content-material-mfa.start.007', undefined, contentReviewTextHy))}</button></div>`;
  const select=dialog.querySelector('select'),input=dialog.querySelector('input'),status=dialog.querySelector('[role=status]'),verify=dialog.querySelector('[data-verify]'),cancel=dialog.querySelector('[data-cancel]');
  run.input=input;run.status=status;run.select=select;
  for(const [i,f]of factors.entries()){const o=document.createElement('option');o.value=f.id;o.textContent=f.friendly_name||`${uiText('contentReview.content-material-mfa.start.004', undefined, contentReviewTextHy)} ${i+1}`;select.append(o);}
  if(enrollment){const box=dialog.querySelector('[data-enrollment]'),p=document.createElement('p');p.textContent=uiText('contentReview.content-material-mfa.start.008', undefined, contentReviewTextHy);box.append(p);const qr=String(enrollment.totp?.qr_code??'');if(/^data:image\/(?:svg\+xml|png)(?:;[^,]+)?,/i.test(qr)){const img=document.createElement('img');img.src=qr;img.alt=uiText('contentReview.content-material-mfa.start.009', undefined, contentReviewTextHy);box.append(img);run.qr=img;}const secret=document.createElement('code');secret.textContent=enrollment.totp?.secret??'';box.append(secret);run.secret=secret;}
  document.body.append(dialog);dialog.showModal();input.focus();
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!run.busy)void finish(false,true);});
  cancel.onclick=()=>{if(!run.busy)void finish(false,true);};
  dialog.addEventListener('material-session-ended',run.cancel);
  verify.onclick=async()=>{
   if(run.busy||run.done||run.finishing)return;
   if(!run.current())return complete(false);
   const code=input.value.trim();
   if(!/^\d{6,8}$/.test(code)){status.textContent=uiText('contentReview.content-material-mfa.start.010', undefined, contentReviewTextHy);return;}
   run.busy=true;run.verificationAttempted=true;verify.disabled=cancel.disabled=true;status.textContent=uiText('contentReview.content-material-mfa.start.011', undefined, contentReviewTextHy);
   try{
    await scope.verify({factorId:select.value,code});
    if(!run.current())return complete(false);
    return finish(true);
   }catch(error){
    if(!run.current()||changed(error))return complete(false);
    status.textContent=uiText('contentReview.content-material-mfa.start.012', undefined, contentReviewTextHy);run.busy=false;verify.disabled=cancel.disabled=false;
   }
  };
 };
 void start().catch(error=>{
  if(!run.current()||changed(error))complete(false);
  else complete(false,error);
 });
 return run.promise;
}
