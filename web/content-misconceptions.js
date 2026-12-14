import {uiText} from './interface-locale.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import { signOutAccount } from './account-signout.mjs';
import {createAccountMfaScope,accountSessionIdentity} from './supabase-browser.bundle.mjs';
import { $, esc, contentSupabase as supabase, invokeContent, clearContentDashboardCache } from './content-workspace.js';

const endpoint = 'manage-misconception-reviews';
const statusLabel = { draft: uiText('contentReview.content-materials.statusLabel.001', undefined, contentReviewTextHy), active: uiText('contentReview.content-misconceptions.statusLabel.001', undefined, contentReviewTextHy), retired: uiText('contentReview.content-curriculum.scopedStats.011', undefined, contentReviewTextHy) };
const actionLabel = { save_draft: uiText('contentReview.content-misconceptions.actionLabel.002', undefined, contentReviewTextHy), request_changes: uiText('contentReview.content-home.cards.011', undefined, contentReviewTextHy), approve: uiText('contentReview.content-misconceptions.actionLabel.003', undefined, contentReviewTextHy) };
const errors = {
  stale_misconception_review: uiText('contentReview.content-misconceptions.errors.004', undefined, contentReviewTextHy),
  active_definition_read_only: uiText('contentReview.content-misconceptions.errors.005', undefined, contentReviewTextHy),
  review_reason_required: uiText('contentReview.content-misconceptions.errors.006', undefined, contentReviewTextHy),
  invalid_definition: uiText('contentReview.content-misconceptions.errors.007', undefined, contentReviewTextHy),
  definition_unchanged: uiText('contentReview.content-misconceptions.errors.008', undefined, contentReviewTextHy),
  mfa_required: uiText('contentReview.content-misconceptions.errors.009', undefined, contentReviewTextHy),
  inactive_skill: uiText('contentReview.content-misconceptions.errors.010', undefined, contentReviewTextHy),
  misconception_mapping_scope_mismatch: uiText('contentReview.content-misconceptions.errors.011', undefined, contentReviewTextHy),
  misconception_not_found: uiText('contentReview.content-misconceptions.errors.012', undefined, contentReviewTextHy),
};
let userId = null, authEpoch = 0, listEpoch = 0, detailEpoch = 0, offset = 0, total = 0;
let detail = null, selectedId = null, busy = false, stale = false, mfaEpoch = 0, mfaBusy = false;
let enrollment = null, mfaVerificationAttempted = false;
let misconceptionSession = null, activeMfaScope = null;
let misconceptionSessionId = null;
const closingMfaScopes = new Set();
// Only IDs created by this workspace are retained, never QR codes or secrets.
// A departed identity cannot clean up with another account's session; retry when
// its own session returns. This also survives reloads during enrollment.
const pendingFactorKey = 'haiedu:misconception-review:pending-factors';
let pendingFactors = [];
try { const saved=JSON.parse(sessionStorage.getItem(pendingFactorKey)||'[]'); if(Array.isArray(saved))pendingFactors=saved.filter(f=>typeof f.id==='string'&&typeof f.userId==='string'); } catch {}
function persistFactors(){try{sessionStorage.setItem(pendingFactorKey,JSON.stringify(pendingFactors));}catch{}}
function rememberFactor(f){pendingFactors=pendingFactors.filter(x=>x.id!==f.id);pendingFactors.push(f);persistFactors();}
function forgetFactor(id){pendingFactors=pendingFactors.filter(f=>f.id!==id);persistFactors();}
async function cleanupFactors(owner){
  const a=authEpoch,snapshot=misconceptionSession,currentOwner=()=>a===authEpoch&&owner===userId&&Boolean(owner);
  if(!currentOwner()||!snapshot)return;
  const owned=pendingFactors.filter(f=>f.userId===owner);if(!owned.length)return;
  const scope=await createAccountMfaScope(supabase,snapshot,{isCurrent:currentOwner});
  try{
    const state=await scope.state();if(!currentOwner())return;
    const factors=[...(state.factors?.totp??[]),...(state.factors?.phone??[])];
    for(const factor of owned){
      if(!currentOwner())return;
      const existing=factors.find(f=>f.id===factor.id);
      if(existing?.status==='verified'){forgetFactor(factor.id);continue;}
      // A persisted ID is not this capability's newly created enrollment.
      // Retain its known ownership rather than compensating an old outcome.
    }
  }finally{scope.dispose();}
}
const ids = ['mcSubject','mcGrade','mcUnit','mcSkill'];
function message(text = '', bad = false) { $('mcMessage').textContent = text; $('mcMessage').classList.toggle('bad',bad); }
function dirty() { return Boolean(detail && $('mcTitle') && ($('mcTitle').value !== detail.definition.title_hy || $('mcDescription').value !== (detail.definition.description_hy || ''))); }
function discardOkay() { return !dirty() || window.confirm(uiText('contentReview.content-misconceptions.discardOkay.013', undefined, contentReviewTextHy)); }
function current(a, d = detailEpoch) { return a === authEpoch && d === detailEpoch && Boolean(userId); }
function reviewError(error) {if(rateLimitMessage(error))return rateLimitMessage(error); return ownErrorLabel(errors,error.message) || uiText('contentReview.content-misconceptions.reviewError.014', undefined, contentReviewTextHy); }
function controls() {
  const editable = detail?.definition.status === 'draft' && !stale;
  for (const el of document.querySelectorAll('#mcFilters input,#mcFilters select,#mcFilters button,#mcList button,#mcPrev,#mcNext')) el.disabled = busy;
  $('mcPrev').disabled = busy || offset === 0;
  $('mcNext').disabled = busy || offset + 50 >= total;
  for (const id of ['mcTitle','mcDescription','mcReason','mcAcknowledged']) if ($(id)) $(id).disabled = busy || !editable;
  if ($('mcSave')) $('mcSave').disabled = busy || !editable || !dirty();
  if ($('mcRequest')) $('mcRequest').disabled = busy || !editable || dirty();
  if ($('mcApprove')) $('mcApprove').disabled = busy || !editable || dirty() || !$('mcAcknowledged').checked;
  if ($('mcReloadDetail')) $('mcReloadDetail').disabled = busy;
}
function fillSelect(id, rows, label) {
  const value = $(id).value;
  $(id).innerHTML = `<option value="">${escapeCopy(uiText('contentReview.content-misconceptions.fillSelect.015', undefined, contentReviewTextHy))}</option>` + rows.map(r=>`<option value="${esc(r.id)}">${esc(label(r))}</option>`).join('');
  $(id).value = rows.some(r=>r.id === value) ? value : '';
}
function filters() { return {status:$('mcStatus').value,subjectId:$('mcSubject').value,gradeId:$('mcGrade').value,unitId:$('mcUnit').value,skillId:$('mcSkill').value,search:$('mcSearch').value,offset}; }
async function list(prefetched = null) {
  const epoch = ++listEpoch, a = authEpoch;
  $('mcResultCount').textContent = uiText('contentReview.content-materials.syncListBusy.028', undefined, contentReviewTextHy);
  try {
    const result = prefetched || await invokeContent(endpoint,{action:'list',filters:filters()});
    if (a !== authEpoch || epoch !== listEpoch || !userId) return;
    fillSelect('mcSubject',result.filters.subjects,r=>r.name);
    fillSelect('mcGrade',result.filters.grades,r=>r.name || String(r.number));
    fillSelect('mcUnit',result.filters.units,r=>`${r.code} · ${r.titleHy}`);
    fillSelect('mcSkill',result.filters.skills,r=>`${r.code} · ${r.name}`);
    total = result.total;
    $('mcStats').textContent = `${uiText('contentReview.content-misconceptions.list.016', undefined, contentReviewTextHy)} ${result.counts?.draft || 0} ${uiText('contentReview.content-misconceptions.list.017', undefined, contentReviewTextHy)} ${result.counts?.active || 0} ${uiText('contentReview.content-misconceptions.list.018', undefined, contentReviewTextHy)} ${result.counts?.retired || 0}`;
    $('mcResultCount').textContent = total ? `${offset+1}–${Math.min(offset+50,total)} / ${total}` : uiText('contentReview.content-misconceptions.list.019', undefined, contentReviewTextHy);
    $('mcList').innerHTML = result.definitions.map(d=>`<button type="button" class="mc-row" data-mc-id="${esc(d.id)}" aria-pressed="${d.id===selectedId}"><strong>${esc(d.title_hy)}</strong><small>${esc(d.skill_code)} · ${esc(d.subject_name_hy)} · ${esc(d.grade_label_hy)}</small><small>${esc(d.last_action==='request_changes' && d.status==='draft' ? actionLabel.request_changes : statusLabel[d.status])} ${uiText('contentReview.content-misconceptions.list.020', undefined, contentReviewTextHy)} ${Number(d.mapping_count)}</small></button>`).join('');
    controls();
  } catch(error) { if(a===authEpoch && epoch===listEpoch) { $('mcResultCount').textContent=uiText('contentReview.content-misconceptions.list.021', undefined, contentReviewTextHy); message((rateLimitMessage(error) ?? (reviewError(error))),true); } }
}
function renderDetail(result) {
  detail = result; stale = false;
  const d=result.definition, editable=d.status==='draft';
  $('mcDetail').innerHTML = `<h2>${esc(d.title_hy)}</h2><p class="mc-identity">${esc(d.subject_name_hy)} · ${esc(d.grade_label_hy)} · ${esc(d.skill_code)} · ${esc(d.skill_name_hy)}</p>
    <p class="subtle">${esc(d.units.map(u=>u.titleHy).join(' · '))}</p><p><strong>${esc(statusLabel[d.status])}</strong> · <code>${esc(d.code)}</code></p>
    ${editable ? `<p class="subtle">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.022', undefined, contentReviewTextHy))}</p>` : `<p class="subtle">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.023', undefined, contentReviewTextHy))}</p>`}
    <div class="mc-definition"><label>${escapeCopy(uiText('contentReview.content-materials.sourceLabels.031', undefined, contentReviewTextHy))}<input id="mcTitle" maxlength="240" value="${esc(d.title_hy)}" ${editable?'':'readonly'} /></label>
    <label>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.024', undefined, contentReviewTextHy))}<textarea id="mcDescription" maxlength="4000" ${editable?'':'readonly'}>${esc(d.description_hy)}</textarea></label></div>
    <h3>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.025', undefined, contentReviewTextHy))}${result.mappings.length})</h3>
    ${result.mappings.map(m=>`<article class="mc-mapping"><a href="./content-item.html?id=${encodeURIComponent(m.itemId)}" target="_blank" rel="noopener">${esc(m.itemCode)} ${uiText('contentReview.content-misconceptions.renderDetail.026', undefined, contentReviewTextHy)} ${Number(m.version)}</a><p>${esc(m.promptHy)}</p><p><strong>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.027', undefined, contentReviewTextHy))} ${esc(m.responseKey)}</strong>${m.responseText ? ' · '+esc(m.responseText) : ''}</p>${m.mappingNote?`<p class="subtle">${esc(m.mappingNote)}</p>`:''}${m.retiredAt?`<p class="subtle">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.028', undefined, contentReviewTextHy))}</p>`:''}</article>`).join('') || `<p class="subtle">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.029', undefined, contentReviewTextHy))}</p>`}
    ${editable ? `<label>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.030', undefined, contentReviewTextHy))}<textarea id="mcReason" minlength="3" maxlength="2000" placeholder="${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.031', undefined, contentReviewTextHy))}"></textarea></label>
    <label class="mc-check"><input type="checkbox" id="mcAcknowledged" /> <span>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.032', undefined, contentReviewTextHy))}</span></label>
    <div class="mc-actions"><button type="button" id="mcSave" data-action="save_draft">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.033', undefined, contentReviewTextHy))}</button><button type="button" id="mcRequest" data-action="request_changes" class="ghost">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.034', undefined, contentReviewTextHy))}</button><button type="button" id="mcApprove" data-action="approve">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.035', undefined, contentReviewTextHy))}</button></div>` : ''}
    <div class="mc-actions"><button type="button" id="mcReloadDetail" class="ghost">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.036', undefined, contentReviewTextHy))}</button></div>
    <details><summary>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.037', undefined, contentReviewTextHy))}${result.history.length})</summary>${result.history.map(e=>`<article class="mc-event"><strong>${esc(actionLabel[e.action])} · ${Number(e.revision_no)}</strong><p>${esc(new Date(e.created_at).toLocaleString('hy-AM'))} · ${esc(e.actor_role==='admin'?uiText('contentReview.content-misconceptions.renderDetail.038', undefined, contentReviewTextHy):uiText('contentReview.content-misconceptions.renderDetail.039', undefined, contentReviewTextHy))}</p><p>${esc(e.reason)}</p><p>${esc(e.after_snapshot.title_hy)}</p><p>${esc(e.after_snapshot.description_hy)}</p><details><summary>${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.040', undefined, contentReviewTextHy))}</summary><p>${esc(e.before_snapshot.title_hy)}</p><p>${esc(e.before_snapshot.description_hy)}</p></details></article>`).join('') || `<p class="subtle">${escapeCopy(uiText('contentReview.content-misconceptions.renderDetail.041', undefined, contentReviewTextHy))}</p>`}</details>`;
  controls();
}
async function openDetail(id) {
  if (busy || !discardOkay()) return;
  selectedId=id;detail=null;stale=false;
  const d=++detailEpoch,a=authEpoch;
  $('mcDetail').innerHTML=`<p>${escapeCopy(uiText('contentReview.content-misconceptions.openDetail.042', undefined, contentReviewTextHy))}</p>`;message();
  for(const row of document.querySelectorAll('[data-mc-id]')) row.setAttribute('aria-pressed',String(row.dataset.mcId===id));
  try { const result=await invokeContent(endpoint,{action:'detail',id}); if(current(a,d)) renderDetail(result); }
  catch(error){if(current(a,d)){$('mcDetail').innerHTML=`<p>${escapeCopy(uiText('contentReview.content-misconceptions.openDetail.043', undefined, contentReviewTextHy))}</p><button type="button" id="mcReloadDetail" class="ghost">${escapeCopy(uiText('contentReview.content-materials.open.096', undefined, contentReviewTextHy))}</button>`;message((rateLimitMessage(error) ?? (reviewError(error))),true);}}
}
async function mutate(action) {
  if(busy || !detail || stale || detail.definition.status!=='draft')return;
  if(action!=='save_draft' && dirty())return message(uiText('contentReview.content-misconceptions.mutate.044', undefined, contentReviewTextHy),true);
  if(action==='approve' && !$('mcAcknowledged').checked)return;
  const reason=$('mcReason').value.trim();if(reason.length<3)return message(errors.review_reason_required,true);
  const a=authEpoch,d=detailEpoch,id=selectedId;
  busy=true;controls();message();
  try{
    if(action==='approve'){
      const scope=await createAccountMfaScope(supabase,misconceptionSession,{isCurrent:()=>current(a,d)});
      let state;try{state=await scope.state();}finally{scope.dispose();}
      if(!current(a,d))return;
      if(state.aal?.currentLevel!=='aal2'){await showMfa(a);return;}
    }
    const result=await invokeContent(endpoint,{action,id,expectedToken:detail.expectedToken,titleHy:$('mcTitle').value,descriptionHy:$('mcDescription').value,reason});
    if(!current(a,d))return;
    clearContentDashboardCache(userId);renderDetail(result);message(actionLabel[action]);await list();
  }catch(error){if(current(a,d)&&error?.message!=='account_session_changed'){if(['stale_misconception_review','active_definition_read_only'].includes(error.message))stale=true;message((rateLimitMessage(error) ?? (reviewError(error))),true);}}
  finally{if(a===authEpoch){busy=false;controls();}}
}
async function closeMfa(){
  const pending=enrollment,scope=activeMfaScope,a=authEpoch,canCancel=!mfaBusy&&!mfaVerificationAttempted&&pending?.userId===userId;
  // Start only a same-owner cancellation while the capability is still live;
  // incrementing mfaEpoch below prevents every subsequent stale completion.
  if(canCancel&&scope)closingMfaScopes.add(scope);
  const cancelled=canCancel?scope?.cancelEnrollment(pending.id).then(()=>{if(a===authEpoch&&pending.userId===userId)forgetFactor(pending.id);}).catch(()=>null):null;
  ++mfaEpoch;enrollment=null;mfaBusy=false;mfaVerificationAttempted=false;
  activeMfaScope=null;
  for(const field of $('mcMfaBody').querySelectorAll('input,select'))field.value='';
  for(const secret of $('mcMfaBody').querySelectorAll('code'))secret.textContent='';
  for(const image of $('mcMfaBody').querySelectorAll('img'))image.removeAttribute('src');
  if($('mcMfa').open)$('mcMfa').close();$('mcMfaBody').replaceChildren();$('mcMfaMessage').textContent='';
  try{if(cancelled)await cancelled;}finally{scope?.dispose();closingMfaScopes.delete(scope);}
}
async function showMfa(a){
  const epoch=++mfaEpoch, owner=userId;
  mfaVerificationAttempted=false;
  const same=()=>a===authEpoch&&epoch===mfaEpoch&&owner===userId;
  $('mcMfaBody').textContent=uiText('contentReview.content-materials.syncListBusy.028', undefined, contentReviewTextHy);$('mcMfaMessage').textContent='';$('mcMfa').showModal();
  try{
    await cleanupFactors(owner);
    if(!same())return;
    const scope=await createAccountMfaScope(supabase,misconceptionSession,{isCurrent:()=>a===authEpoch&&owner===userId});
    if(!same()){scope.dispose();return;}activeMfaScope=scope;
    const state=await scope.state();if(!same())return;
    const verified=(state.factors?.totp||[]).filter(f=>f.status==='verified');
    $('mcMfaBody').innerHTML=`<p>${escapeCopy(uiText('contentReview.content-misconceptions.showMfa.045', undefined, contentReviewTextHy))}</p>`;
    let factors=verified;
    if(!factors.length){
      // Enrol only a new factor owned by this operation; never remove other factors.
      const factor=await scope.enroll({factorType:'totp',friendlyName:uiText('contentReview.content-misconceptions.factor.046', undefined, contentReviewTextHy)});
      if(!same())return;
      rememberFactor({id:factor.id,userId:owner});
      enrollment={id:factor.id,userId:owner};factors=[factor];
      const p=document.createElement('p');p.textContent=uiText('contentReview.content-misconceptions.showMfa.047', undefined, contentReviewTextHy);$('mcMfaBody').append(p);
      if(/^data:image\/(?:svg\+xml|png)(?:;[^,]+)?,/i.test(factor.totp?.qr_code||'')){const img=document.createElement('img');img.src=factor.totp.qr_code;img.alt=uiText('contentReview.content-misconceptions.showMfa.048', undefined, contentReviewTextHy);$('mcMfaBody').append(img);}
      const secret=document.createElement('code');secret.textContent=factor.totp?.secret||'';$('mcMfaBody').append(secret);
    }
    const form=document.createElement('form');form.innerHTML=`<label>${escapeCopy(uiText('contentReview.content-material-mfa.start.004', undefined, contentReviewTextHy))}<select id="mcFactor">${factors.map(f=>`<option value="${esc(f.id)}">${esc(f.friendly_name||uiText('contentReview.content-misconceptions.showMfa.049', undefined, contentReviewTextHy))}</option>`).join('')}</select></label><label>${escapeCopy(uiText('contentReview.content-misconceptions.showMfa.050', undefined, contentReviewTextHy))}<input id="mcMfaCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required /></label><button type="submit">${escapeCopy(uiText('contentReview.content-misconceptions.showMfa.051', undefined, contentReviewTextHy))}</button>`;
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(mfaBusy || a!==authEpoch || epoch!==mfaEpoch)return;mfaBusy=true;form.querySelector('button').disabled=true;
      try{
        const factorId=$('mcFactor').value;
        mfaVerificationAttempted=true;
        await scope.verify({factorId,code:$('mcMfaCode').value.trim()});
        if(!same())return;forgetFactor(factorId);enrollment=null;await closeMfa();if(a===authEpoch&&owner===userId)message(uiText('contentReview.content-misconceptions.showMfa.052', undefined, contentReviewTextHy));
      }catch(rateError){if(same()&&rateError?.message!=='account_session_changed')$('mcMfaMessage').textContent=(rateLimitMessage(rateError) ?? (uiText('contentReview.content-misconceptions.showMfa.053', undefined, contentReviewTextHy)));}
      finally{if(a===authEpoch && epoch===mfaEpoch){mfaBusy=false;form.querySelector('button').disabled=false;}}
    });$('mcMfaBody').append(form);$('mcMfaCode').focus();
  }catch(rateError){if(same()&&rateError?.message!=='account_session_changed')$('mcMfaMessage').textContent=(rateLimitMessage(rateError) ?? (uiText('contentReview.content-misconceptions.showMfa.054', undefined, contentReviewTextHy)));}
}
function reset(){
  ++authEpoch;++listEpoch;++detailEpoch;userId=null;detail=null;selectedId=null;busy=false;stale=false;offset=0;total=0;
  misconceptionSession=null;
  misconceptionSessionId=null;
  for(const scope of closingMfaScopes)scope.dispose();closingMfaScopes.clear();
  void closeMfa();$('signOutBtn').classList.add('hidden');$('console').classList.add('hidden');$('authPanel').classList.remove('hidden');$('mcList').replaceChildren();$('mcDetail').replaceChildren();$('mcStats').textContent='';message();
}
async function showSession(session,{force=false}={}){
  const next=session?.user?.id;if(!next){reset();return;}
  const sid=accountSessionIdentity(session)?.sessionId??null;
  if(next===userId&&sid===misconceptionSessionId&&!force){misconceptionSession=session;return;}
  reset();userId=next;misconceptionSession=session;misconceptionSessionId=sid;const a=authEpoch;$('authMessage').textContent=uiText('contentReview.content-materials.syncListBusy.028', undefined, contentReviewTextHy);
  try{
    // Successful protected API authorization is required before revealing the workspace.
    const probe=await invokeContent(endpoint,{action:'list',filters:filters()});
    if(a!==authEpoch || !userId)return;
    if(!probe?.actor)throw new Error('unauthorized');
    $('authPanel').classList.add('hidden');$('console').classList.remove('hidden');$('signOutBtn').classList.remove('hidden');$('authMessage').textContent='';await list(probe);
  }catch(rateError){if(a===authEpoch){$('authMessage').textContent=(rateLimitMessage(rateError) ?? (uiText('contentReview.content-misconceptions.showSession.055', undefined, contentReviewTextHy)));userId=null;}}
}
$('mcFilters').addEventListener('submit',event=>{event.preventDefault();if(!busy){offset=0;void list();}});
$('mcClear').addEventListener('click',()=>{if(busy)return;for(const id of ids)$(id).value='';$('mcSearch').value='';$('mcStatus').value='draft';offset=0;void list();});
$('mcList').addEventListener('click',event=>{const row=event.target.closest('[data-mc-id]');if(row)void openDetail(row.dataset.mcId);});
$('mcDetail').addEventListener('click',event=>{const button=event.target.closest('button');if(button?.dataset.action)void mutate(button.dataset.action);else if(button?.id==='mcReloadDetail' && selectedId)void openDetail(selectedId);});
$('mcDetail').addEventListener('input',event=>{if(['mcTitle','mcDescription'].includes(event.target.id)&&$('mcAcknowledged'))$('mcAcknowledged').checked=false;controls();});
$('mcDetail').addEventListener('change',controls);
$('mcPrev').addEventListener('click',()=>{if(!busy&&offset){offset=Math.max(0,offset-50);void list();}});
$('mcNext').addEventListener('click',()=>{if(!busy&&offset+50<total){offset+=50;void list();}});
$('mcMfaClose').addEventListener('click',()=>{void closeMfa();});
$('mcMfa').addEventListener('cancel',event=>{event.preventDefault();void closeMfa();});
$('signOutBtn').addEventListener('click',async()=>{
  await signOutAccount(supabase,{canLeave:()=>!busy&&discardOkay(),prepare:async()=>{await closeMfa();await cleanupFactors(userId).catch(()=>null);}});
});
$('retryAuth').addEventListener('click',async()=>{const a=authEpoch;const {data}=await supabase.auth.getSession();if(a===authEpoch)void showSession(data.session,{force:true});});
window.addEventListener('beforeunload',event=>{if(dirty()){event.preventDefault();event.returnValue='';}});
supabase.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT')reset();else if(session?.user?.id)void showSession(session);});
const initial=authEpoch;const {data}=await supabase.auth.getSession();if(initial===authEpoch)await showSession(data.session);
