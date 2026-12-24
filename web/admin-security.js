import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import { signOutAccount } from './account-signout.mjs';
import {authErrorMessage} from './auth-feedback.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {createClient,createAccountMfaScope,accountSessionIdentity} from './supabase-browser.bundle.mjs';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const supabase=window.__haieduSupabaseClient ||= createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const originalEnrollTitle=$('enrollTitle').textContent;
let factors=[],pendingFactorId=null,latestSession=null,ownerKey=null;
let accountEpoch=0,authEvents=0,live=true,entryReady=false;
let securityEntryPromise=null,pendingAction=null,signOutBlock=null,logoutTicket=null;
const ownedScopes=new Set();
function setMessage(text,bad=false){$('securityMessage').textContent=text||'';$('securityMessage').style.color=bad?'#8a3342':'#356246';}
function identityKey(session){const identity=accountSessionIdentity(session);return identity?`${identity.actorId}:${identity.sessionId}`:null;}
function capture(){return{epoch:accountEpoch,key:ownerKey};}
function current(ctx){return live&&ctx.epoch===accountEpoch&&ctx.key===ownerKey&&ownerKey!==null;}
function changed(error){return error?.code==='account_session_changed'||error?.message==='account_session_changed';}
function updateControls(){
  const disabled=!live||!entryReady||Boolean(pendingAction);
  for(const id of ['startEnrollBtn','addBackupBtn','challengeFactor','challengeCode','enrollCode'])$(id).disabled=disabled;
  for(const element of document.querySelectorAll('#challengeForm button,#enrollVerifyForm button,#factorList button'))element.disabled=disabled;
}
function disposeScope(scope){if(!scope)return;ownedScopes.delete(scope);try{scope.dispose();}catch{}}
function invalidateSecurity(){
  accountEpoch+=1;ownerKey=null;latestSession=null;entryReady=false;securityEntryPromise=null;pendingAction=null;logoutTicket=null;
  for(const scope of [...ownedScopes])disposeScope(scope);
  factors=[];pendingFactorId=null;
  for(const id of ['securityConsole','authPanel','challengePanel','enrollPanel','factorPanel','enrollmentDetails'])$(id).classList.add('hidden');
  $('factorList').replaceChildren();$('challengeFactor').replaceChildren();
  for(const id of ['challengeCode','enrollCode'])$(id).value='';
  $('enrollmentQr').removeAttribute('src');$('enrollmentSecret').textContent='';$('startEnrollBtn').classList.remove('hidden');$('enrollTitle').textContent=originalEnrollTitle;
  for(const id of ['securityState','securitySummary','factorCount','authMessage'])$(id).textContent='';
  delete $('securityConsole').dataset.assurance;setMessage('');updateControls();
}
async function openScope(snapshot,ctx){
  const scope=await createAccountMfaScope(supabase,snapshot,{isCurrent:()=>current(ctx)});
  if(!current(ctx)){disposeScope(scope);return null;}
  ownedScopes.add(scope);return scope;
}
// The two names this page gives when a device is linked; a name someone chose is shown as it is.
function factorName(factor,index){
  const name=factor.friendly_name,backup=/^HaiEdu backup(?: (\d+))?$/.exec(name??'');
  if(name==='HaiEdu master admin')return uiText("admin.admin_security.primary",undefined,adminTextHy);
  if(backup)return backup[1]?uiText("admin.admin_security.backupNumber",{number:String(backup[1])},adminTextHy):uiText("admin.admin_security.backup",undefined,adminTextHy);
  return name||uiText("admin.admin_security.factorName",{value1:String(index+1)},adminTextHy);
}
// Two devices cannot share a name, so the next backup takes the first free one.
function nextFactorName(){
  if(!factors.length)return 'HaiEdu master admin';
  const used=new Set(factors.map(factor=>factor.friendly_name));let name='HaiEdu backup';
  for(let number=2;used.has(name);number++)name=`HaiEdu backup ${number}`;
  return name;
}
async function loadSecurityState(scope,ctx){
  if(!current(ctx))return;setMessage(uiText("admin.admin_security.checking",undefined,adminTextHy));
  const {aal,factors:list}=await scope.state();if(!current(ctx))return;
  if(!['aal1','aal2'].includes(aal?.currentLevel)||!Array.isArray(list?.totp)||!Array.isArray(list?.phone))throw new Error('mfa_state_unavailable');
  factors=[...list.totp,...list.phone].filter(factor=>factor.status==='verified');
  const ready=aal.currentLevel==='aal2';
  $('securityState').textContent=ready?uiText("admin.admin_security.ready",undefined,adminTextHy):factors.length?uiText("admin.admin_security.challenge",undefined,adminTextHy):uiText("admin.admin_security.setup",undefined,adminTextHy);
  $('securitySummary').textContent=ready?uiText("admin.admin_security.readyText",undefined,adminTextHy):factors.length?uiText("admin.admin_security.challengeText",undefined,adminTextHy):uiText("admin.admin_security.setupText",undefined,adminTextHy);
  $('securityConsole').dataset.assurance=ready?'verified':factors.length?'code':'setup';
  // With one device a card asks for a second; after that the button waits under the list.
  const backupMissing=ready&&factors.length<2;
  $('backupPanel').classList.toggle('hidden',!backupMissing);$(backupMissing?'backupPanel':'factorPanel').append($('addBackupBtn'));
  $('factorCount').textContent=`· ${factors.length}`;
  $('challengePanel').classList.toggle('hidden',ready||!factors.length);$('enrollPanel').classList.toggle('hidden',Boolean(factors.length));$('factorPanel').classList.toggle('hidden',!ready);
  $('challengeFactor').replaceChildren(...(!ready?factors:[]).map((factor,index)=>{const option=document.createElement('option');option.value=factor.id;option.textContent=factorName(factor,index);return option;}));
  renderFactors();setMessage('');updateControls();
}
function renderFactors(){
  $('factorList').replaceChildren(...factors.map((factor,index)=>{
    const row=document.createElement('li'),details=document.createElement('div'),name=document.createElement('strong'),description=document.createElement('span');
    name.textContent=factorName(factor,index);
    description.textContent=[factor.factor_type==='totp'?uiText("admin.admin_security.app",undefined,adminTextHy):uiText("admin.admin_security.phone",undefined,adminTextHy),factors.length>1?'':uiText("admin.admin_security.only",undefined,adminTextHy)].filter(Boolean).join(' · ');
    details.append(name,description);row.append(details);
    if(factors.length>1){const button=document.createElement('button');button.type='button';button.className='ghost';button.dataset.removeFactor=factor.id;button.textContent=uiText("admin.admin_security.remove",undefined,adminTextHy);button.addEventListener('click',()=>removeFactor(button.dataset.removeFactor));row.append(button);}
    return row;
  }));updateControls();
}
async function runMfaAction(kind,action){
  if(!live||!entryReady||pendingAction||!latestSession)return;
  const ctx=capture(),snapshot={...latestSession,user:{...latestSession.user}},ticket={ctx};pendingAction=ticket;updateControls();let scope;
  try{scope=await openScope(snapshot,ctx);if(!scope||!current(ctx))return;await action(scope,ctx);}
  catch(error){if(current(ctx)){if(changed(error))invalidateSecurity();else setMessage(rateLimitMessage(error)??authErrorMessage(error,kind),true);}}
  finally{disposeScope(scope);if(pendingAction===ticket&&current(ctx)){pendingAction=null;updateControls();}}
}
async function reloadSecurityState(ctx){
  if(!current(ctx)||!latestSession)return;
  let scope;
  try{scope=await openScope({...latestSession,user:{...latestSession.user}},ctx);if(scope&&current(ctx))await loadSecurityState(scope,ctx);}
  finally{disposeScope(scope);}
}
async function beginEnrollment(){return runMfaAction('mfa',async(scope,ctx)=>{
  setMessage(uiText("admin.admin_security.creating",undefined,adminTextHy));const data=await scope.enroll({factorType:'totp',friendlyName:nextFactorName()});if(!current(ctx))return;
  pendingFactorId=data.id;$('enrollmentQr').src=data.totp.qr_code;$('enrollmentSecret').textContent=data.totp.secret;$('enrollmentDetails').classList.remove('hidden');$('startEnrollBtn').classList.add('hidden');setMessage(uiText("admin.admin_security.scan",undefined,adminTextHy));
});}
async function verifyFactor(event){event.preventDefault();if(!pendingFactorId)return;const factorId=pendingFactorId,code=$('enrollCode').value.trim();return runMfaAction('mfa_verify',async(scope,ctx)=>{
  await scope.verify({factorId,code});if(!current(ctx))return;pendingFactorId=null;$('enrollmentDetails').classList.add('hidden');$('startEnrollBtn').classList.remove('hidden');$('enrollmentQr').removeAttribute('src');$('enrollmentSecret').textContent='';$('enrollCode').value='';
  await reloadSecurityState(ctx);if(current(ctx))setMessage(uiText("admin.admin_security.linked",undefined,adminTextHy));
});}
async function verifyChallenge(event){event.preventDefault();const factorId=$('challengeFactor').value,code=$('challengeCode').value.trim();if(!factors.some(factor=>factor.id===factorId))return;return runMfaAction('mfa_verify',async(scope,ctx)=>{
  await scope.verify({factorId,code});if(current(ctx))window.location.assign('./admin.html');
});}
async function removeFactor(factorId){
  if(!entryReady||pendingAction||factors.length<=1||!factors.some(factor=>factor.id===factorId)||!confirm(uiText("admin.admin_security.removeConfirm",undefined,adminTextHy)))return;
  return runMfaAction('mfa',async(scope,ctx)=>{await scope.remove(factorId);if(!current(ctx))return;await reloadSecurityState(ctx);if(current(ctx))setMessage(uiText("admin.admin_security.removed",undefined,adminTextHy));});
}
async function enter(snapshot,ctx){
  let scope;
  try{
    scope=await openScope(snapshot,ctx);if(!scope||!current(ctx))return;const profile=await scope.profile();if(!current(ctx))return;
    if(profile?.role!=='admin'||profile.account_status!=='active'){$('authPanel').classList.remove('hidden');$('authMessage').textContent=uiText("admin.platform.error.notAdmin",undefined,adminTextHy);return;}
    await loadSecurityState(scope,ctx);if(!current(ctx))return;entryReady=true;$('authPanel').classList.add('hidden');$('securityConsole').classList.remove('hidden');updateControls();
  }catch(error){if(current(ctx)){if(changed(error))invalidateSecurity();else{$('authPanel').classList.remove('hidden');$('authMessage').textContent=rateLimitMessage(error)??authErrorMessage(error,'mfa');}}}
  finally{disposeScope(scope);}
}
function bootstrapSecurity(session){
  if(!live)return Promise.resolve();const key=identityKey(session);
  if(!key){signOutBlock=null;invalidateSecurity();$('authPanel').classList.remove('hidden');return Promise.resolve();}
  if(key===signOutBlock)return Promise.resolve();signOutBlock=null;
  if(ownerKey!==key){invalidateSecurity();ownerKey=key;}
  latestSession={...session,user:{...session.user}};if(entryReady)return Promise.resolve();
  if(securityEntryPromise?.epoch===accountEpoch)return securityEntryPromise.promise;
  const ctx=capture(),snapshot=latestSession,ticket={epoch:accountEpoch};ticket.promise=Promise.resolve().then(()=>enter(snapshot,ctx)).finally(()=>{if(securityEntryPromise===ticket)securityEntryPromise=null;});securityEntryPromise=ticket;return ticket.promise;
}

$("challengeForm").addEventListener('submit',verifyChallenge);
$('startEnrollBtn').addEventListener('click',beginEnrollment);
$('enrollVerifyForm').addEventListener('submit',verifyFactor);
$('addBackupBtn').addEventListener('click',()=>{if(!entryReady||pendingAction)return;$('enrollPanel').classList.remove('hidden');$('enrollTitle').textContent=uiText("admin.admin_security.addTitle",undefined,adminTextHy);$('enrollPanel').scrollIntoView({behavior:'smooth'});$('startEnrollBtn').focus({preventScroll:true});});
$('signOutBtn').addEventListener('click',()=>{
  if(!live||logoutTicket||!latestSession)return;
  const key=ownerKey,expectedSession={...latestSession,user:{...latestSession.user}};
  invalidateSecurity();const ticket={};logoutTicket=ticket;signOutBlock=key;
  const recover=async()=>{
    if(!live||logoutTicket!==ticket)return;
    if(signOutBlock===key)signOutBlock=null;
    const version=authEvents,epoch=accountEpoch;
    try{
      const {data,error}=await supabase.auth.getSession();
      if(!live||logoutTicket!==ticket||version!==authEvents||epoch!==accountEpoch)return;
      if(error)throw error;
      if(!data||!Object.hasOwn(data,'session')||(data.session!==null&&!identityKey(data.session)))throw new Error('session_unavailable');
      logoutTicket=null;await bootstrapSecurity(data.session);
    }catch(error){
      if(live&&logoutTicket===ticket&&version===authEvents&&epoch===accountEpoch){invalidateSecurity();$('authPanel').classList.remove('hidden');$('authMessage').textContent=rateLimitMessage(error)??authErrorMessage(error,'mfa');}
    }
  };
  void signOutAccount(supabase,{scope:'global',redirect:'./account-access.html',expectedSession}).then(success=>{if(success!==true)return recover();},recover).finally(()=>{if(logoutTicket===ticket){logoutTicket=null;if(signOutBlock===key)signOutBlock=null;}});
});
const {data:authListener}=supabase.auth.onAuthStateChange((_event,session)=>{authEvents+=1;void bootstrapSecurity(session);});
window.addEventListener('pagehide',()=>{live=false;invalidateSecurity();authListener?.subscription?.unsubscribe();},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted&&!live)window.location.reload();});
const initialVersion=authEvents;
try{const {data,error}=await supabase.auth.getSession();if(live&&initialVersion===authEvents){if(error)throw error;await bootstrapSecurity(data?.session);}}
catch(error){if(live&&initialVersion===authEvents){invalidateSecurity();$('authPanel').classList.remove('hidden');$('authMessage').textContent=rateLimitMessage(error)??authErrorMessage(error,'mfa');}}
