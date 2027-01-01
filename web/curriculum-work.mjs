import {unitName} from './unit-names.mjs';
import {numericDate} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage,isRateBudgetRefusal} from './rate-budget-feedback.mjs';
import {contextHref,escapeHtml as esc} from './learning-navigation.mjs';

const VERSION='curriculum-work-v1';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const revision=v=>v===null||integer(v);
const text=v=>typeof v==='string'&&v.length<=20000;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const key=i=>i.kind+':'+i.id;
const modes={diagnostic:uiText("learn.workspace.curriculum-work._top_.138",undefined,learnerWorkspaceTextHy),practice:uiText("learn.workspace.curriculum-work._top_.139",undefined,learnerWorkspaceTextHy),mastery_check:uiText("learn.workspace.curriculum-work._top_.140",undefined,learnerWorkspaceTextHy),chapter_review:uiText("learn.workspace.curriculum-work._top_.141",undefined,learnerWorkspaceTextHy),writing:uiText("learn.workspace.curriculum-work._top_.142",undefined,learnerWorkspaceTextHy)};
const safeLabel=v=>text(v)&&v.trim()&&!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(v)?v:null;
const sourceKeys=['enrollmentId','schoolId','academicYearId','classId','subjectProgramId','curriculumReleaseId','unitId'];
const sameSource=(a,b)=>sourceKeys.every(k=>a?.[k]===b?.[k]);
const date=v=>numericDate(v)??uiText("learn.workspace.curriculum-work.date.143",undefined,learnerWorkspaceTextHy);
export const curriculumContinueUnavailable=uiText("learn.workspace.curriculum-work._top_.144",undefined,learnerWorkspaceTextHy);
export function readExpectedSessionId(search){
 const ids=new URLSearchParams(search).getAll('expectedSessionId');
 if(ids.length===0)return undefined;
 if(ids.length!==1||!uuid(ids[0]))throw Error('invalid_expected_session');
 return ids[0];
}
export function readExpectedWritingWork(search){
 const p=new URLSearchParams(search),ids=p.getAll('expectedWorkId'),revisions=p.getAll('expectedWorkRevision');
 if(ids.length===0&&revisions.length===0)return undefined;
 const tasks=p.getAll('writingTask');
 if(ids.length!==1||!uuid(ids[0])||revisions.length!==1||!/^(0|[1-9][0-9]*)$/.test(revisions[0])||Number(revisions[0])>2147483646||tasks.length!==1||!uuid(tasks[0]))throw Error('invalid_expected_work');
 return {id:ids[0],revision:Number(revisions[0])};
}

function validHold(h){return h===null||object(h)&&uuid(h.id)&&h.disposition==='held_unchanged'&&text(h.reason)&&h.reason.length<=1000&&hash(h.fingerprint)&&revision(h.revision)&&typeof h.isStale==='boolean'&&typeof h.recordedAt==='string'&&Number.isFinite(new Date(h.recordedAt).getTime());}
export function validCurriculumWorkItem(i,filter){
 if(!object(i)||!['session','writing'].includes(i.kind)||!uuid(i.id)||!text(i.title)||!Object.hasOwn(modes,i.mode)
  ||i.kind==='writing'&&i.mode!=='writing'||i.kind==='session'&&i.mode==='writing'
  ||i.kind==='session'&&!['active','completed','abandoned'].includes(i.state)||i.kind==='writing'&&!['draft','changes_requested','submitted','reviewed'].includes(i.state)
  ||!revision(i.revision)||i.kind==='session'&&i.revision!==null||i.kind==='writing'&&!integer(i.revision)||!hash(i.fingerprint)||!object(i.context)||!['exact','unavailable'].includes(i.context.status)
  ||!object(i.progress)||!['answered','planned','wordCount'].every(k=>i.progress[k]===null||integer(i.progress[k]))
  ||!integer(i.progress.savedDraftCount)||typeof i.canContinue!=='boolean'
  ||![null,'source_context_unavailable','pending_review','unsupported_legacy'].includes(i.continueReason)||!validHold(i.hold))return false;
 if(i.occurredAt!==null&&!(typeof i.occurredAt==='string'&&Number.isFinite(new Date(i.occurredAt).getTime())))return false;
 if(i.context.status==='exact'&&!sourceKeys.every(k=>uuid(i.context[k])))return false;
 if(filter&&(i.context.enrollmentId!==filter.enrollmentId||i.context.unitId!==filter.unitId))return false;
 if(i.canContinue&&(i.context.status!=='exact'||i.continueReason!==null||!['active','draft','changes_requested'].includes(i.state)))return false;
 return true;
}
export function validCurriculumWorkReply(data,{filter,offset=0,detail}={}){
 if(!object(data)||data.version!==VERSION||data.readOnly!==true)return false;
 if(detail)return validCurriculumWorkItem(data.item,filter)&&data.item.kind===detail.kind&&data.item.id===detail.id&&sameSource(data.item.context,detail.context);
 return Array.isArray(data.items)&&data.items.length<=25&&data.items.every(i=>validCurriculumWorkItem(i,filter)&&['active','draft','changes_requested','submitted'].includes(i.state))
  &&new Set(data.items.map(key)).size===data.items.length&&typeof data.hasMore==='boolean'
  &&(data.hasMore?data.items.length===25&&data.nextOffset===offset+25&&data.nextOffset<=100000:data.nextOffset==null);
}
function contextMarkup(i){
 const c=i.context;
 if(c.status!=='exact')return `<p class="subtle">${uiText("learn.workspace.curriculum-work.contextMarkup.145",undefined,learnerWorkspaceTextHy)}</p>`;
 return `<p class="subtle">${[unitName(c,safeLabel(c.unitTitle)),safeLabel(c.releaseLabel),integer(c.releaseNumber)&&c.releaseNumber>0?`${uiText("learn.workspace.curriculum-work.contextMarkup.146",undefined,learnerWorkspaceTextHy)}${c.releaseNumber}`:null].filter(Boolean).map(esc).join(' · ')||uiText("learn.workspace.curriculum-work.contextMarkup.147",undefined,learnerWorkspaceTextHy)}</p>`;
}
function statusMarkup(i){
 const status=({active:uiText("learn.workspace.curriculum-work.statusMarkup.148",undefined,learnerWorkspaceTextHy),completed:uiText("learn.workspace.curriculum-work.statusMarkup.149",undefined,learnerWorkspaceTextHy),abandoned:uiText("learn.workspace.curriculum-work.statusMarkup.150",undefined,learnerWorkspaceTextHy),draft:uiText("learn.workspace.curriculum-work.statusMarkup.151",undefined,learnerWorkspaceTextHy),changes_requested:uiText("learn.workspace.curriculum-work.statusMarkup.152",undefined,learnerWorkspaceTextHy),submitted:uiText("learn.workspace.curriculum-work.statusMarkup.153",undefined,learnerWorkspaceTextHy),reviewed:uiText("learn.workspace.curriculum-work.statusMarkup.154",undefined,learnerWorkspaceTextHy)})[i.state];
 const p=i.progress;
 return `<p><strong>${status}</strong>${i.kind==='session'&&integer(p.answered)&&integer(p.planned)?`${uiText("learn.workspace.curriculum-work.statusMarkup.155",undefined,learnerWorkspaceTextHy)}${esc(p.answered)}/${esc(p.planned)}${uiText("learn.workspace.curriculum-work.statusMarkup.156",undefined,learnerWorkspaceTextHy)}`:''}${i.kind==='writing'&&integer(p.wordCount)?` · ${esc(p.wordCount)}${uiText("learn.workspace.curriculum-work.statusMarkup.157",undefined,learnerWorkspaceTextHy)}`:''}</p>`;
}
function holdMarkup(h){
 if(!h)return '';
 return `<section data-cw-hold><strong>${h.isStale?uiText("learn.workspace.curriculum-work.holdMarkup.158",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.curriculum-work.holdMarkup.159",undefined,learnerWorkspaceTextHy)}</strong><p style="white-space:pre-wrap">${esc(h.reason)}</p><p class="subtle">${h.isStale?uiText("learn.workspace.curriculum-work.holdMarkup.160",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.curriculum-work.holdMarkup.161",undefined,learnerWorkspaceTextHy)}</p></section>`;
}
const summaryMarkup=i=>`<div class="assessment-record-heading"><h3>${esc((i.kind==='writing'?safeLabel(i.title):unitName(i.context,safeLabel(i.title)))||modes[i.mode])}</h3><span>${esc(date(i.occurredAt))}</span></div>${contextMarkup(i)}${statusMarkup(i)}`;
export function curriculumWorkItemMarkup(i){
 return `<li data-cw-key="${esc(key(i))}"><div data-cw-summary>${summaryMarkup(i)}</div><details class="assessment-scope" data-cw-detail><summary>${uiText("learn.workspace.curriculum-work.curriculumWorkItemMarkup.162",undefined,learnerWorkspaceTextHy)}</summary><div data-cw-detail-body aria-live="polite"></div></details></li>`;
}
export function curriculumWorkDetailMarkup(i){
 const draft=i.kind==='writing'?(text(i.draftText)?`<h4>${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.163",undefined,learnerWorkspaceTextHy)}</h4><p data-cw-draft style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(i.draftText)||uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.164",undefined,learnerWorkspaceTextHy)}</p>`:`<p>${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.165",undefined,learnerWorkspaceTextHy)}</p>`)
  :`<p>${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.166",undefined,learnerWorkspaceTextHy)}${esc(i.progress.savedDraftCount)}${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.167",undefined,learnerWorkspaceTextHy)}</p>${savedResponsesMarkup(i.responseDrafts)}`;
 const reason=i.continueReason==='pending_review'?uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.168",undefined,learnerWorkspaceTextHy):i.canContinue?uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.169",undefined,learnerWorkspaceTextHy):curriculumContinueUnavailable;
 const action=i.canContinue?`<button type="button" class="button-link" data-cw-resume>${i.kind==='writing'?uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.170",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.171",undefined,learnerWorkspaceTextHy)}</button>`:'';
 const hold=!['active','draft','changes_requested'].includes(i.state)?'':`<form data-cw-hold-form><p>${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.172",undefined,learnerWorkspaceTextHy)}</p><label style="display:grid;gap:.5rem">${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.173",undefined,learnerWorkspaceTextHy)}<textarea data-cw-reason maxlength="1000" rows="3" style="width:100%;max-width:100%;box-sizing:border-box;font:inherit" required></textarea></label><button type="submit" class="button-link ghost" data-cw-record-hold>${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.174",undefined,learnerWorkspaceTextHy)}</button><button type="button" class="button-link ghost hidden" data-cw-hold-retry hidden>${uiText("learn.workspace.curriculum-work.curriculumWorkDetailMarkup.175",undefined,learnerWorkspaceTextHy)}</button></form>`;
 return `${draft}<p>${reason}</p>${action}${holdMarkup(i.hold)}${hold}<p data-cw-action-status role="status"></p>`;
}
function savedResponsesMarkup(drafts){
 if(!Array.isArray(drafts)||drafts.length>100)return '';
 const values=[];
 for(const draft of drafts){
  const response=draft?.response;
  if(!object(response)||response.schemaVersion!=='haiedu-typed-fields-v1'||!object(response.fields))continue;
  const fields=Object.values(response.fields);
  if(fields.length<1||fields.length>10||!fields.every(text))continue;
  values.push(...fields);
 }
 return values.length?`<section data-cw-responses><h4>${uiText("learn.workspace.curriculum-work.savedResponsesMarkup.176",undefined,learnerWorkspaceTextHy)}</h4>${values.map(v=>`<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(v)}</p>`).join('')}</section>`:'';
}
export async function resumeExactSession(invoke,{id,context,mode}){
 if(!uuid(id))throw Error('invalid_expected_session');
 const detail=await invoke({action:'detail',payload:{kind:'session',id}});
 const i=detail?.item;
 if(!validCurriculumWorkReply(detail,{detail:{kind:'session',id,context}})||!i.canContinue||i.mode!==mode)throw Error('curriculum_resume_unavailable');
 const data=await invoke({action:'resume',payload:{kind:'session',id,expectedFingerprint:i.fingerprint,expectedRevision:i.revision}});
 if(data?.version!==VERSION||data.readOnly!==true||data.kind!=='session'||data.id!==id||data.session?.id!==id||data.session.mode!==mode||data.session.status!=='active'
  ||!validCurriculumWorkItem(data.item)||!sameSource(data.item.context,context)||data.item.kind!=='session'||data.item.id!==id||!data.item.canContinue)throw Error('curriculum_resume_unavailable');
 return data;
}

export function mountCurriculumWork({root,client,actorId,filter,isCurrent=()=>true}){
 if(!uuid(actorId)||filter&&(!uuid(filter.enrollmentId)||!uuid(filter.unitId)))throw Error('invalid_curriculum_work_context');
 let disposed=false,generation=0,busy=false,loaded=false,nextOffset=null,items=[];
 const details=new Map(),pendingDetails=new Map(),pendingHolds=new Map(),actions=new Set();
 const current=n=>!disposed&&root.isConnected&&isCurrent()&&(n===undefined||n===generation);
 root.innerHTML=`<section class="card course-data-section" style="overflow-wrap:anywhere"><details class="assessment-scope" data-curriculum-work><summary>${uiText("learn.workspace.curriculum-work.mountCurriculumWork.177",undefined,learnerWorkspaceTextHy)}</summary><p class="subtle">${uiText("learn.workspace.curriculum-work.mountCurriculumWork.178",undefined,learnerWorkspaceTextHy)}</p><p data-cw-status role="status"></p><ol class="assessment-history-list" data-cw-list></ol><button type="button" class="button-link ghost hidden" data-cw-more hidden>${uiText("learn.workspace.curriculum-work.mountCurriculumWork.179",undefined,learnerWorkspaceTextHy)}</button></details></section>`;
 const archive=root.querySelector('[data-curriculum-work]'),status=root.querySelector('[data-cw-status]'),list=root.querySelector('[data-cw-list]'),more=root.querySelector('[data-cw-more]');
 function clear(){++generation;busy=false;loaded=false;nextOffset=null;items=[];details.clear();pendingDetails.clear();pendingHolds.clear();actions.clear();list.replaceChildren();status.replaceChildren();more.hidden=true;more.classList.add('hidden');}
 async function sameActor(){try{const {data,error}=await client.auth.getSession();return !error&&data?.session?.user?.id===actorId;}catch{return false;}}
 async function api(body,n){
  if(!current(n))throw Error('stale_curriculum_work');
  if(!(await sameActor())){clear();archive.open=false;throw Error('stale_curriculum_work');}
  const result=await invokeRateAware(client,'manage-curriculum-work',{body});
  if(!current(n))throw Error('stale_curriculum_work');
  if(!(await sameActor())){clear();archive.open=false;throw Error('stale_curriculum_work');}
  if(result.error||result.data?.error){
   const error=result.error||Error('curriculum_work_unavailable');
   if(!error.status)error.status=Number(result.error?.context?.status??result.response?.status??0);
   throw error;
  }
  return result.data;
 }
 const errorText=e=>rateLimitMessage(e)||uiText("learn.workspace.curriculum-work.mountCurriculumWork.errorText.180",undefined,learnerWorkspaceTextHy);
 async function load(offset=0){
  if(!current()||busy||pendingHolds.size)return;
  if(offset===0){++generation;details.clear();pendingDetails.clear();actions.clear();}
  const n=generation;busy=true;more.disabled=true;status.textContent=uiText("learn.workspace.curriculum-work.mountCurriculumWork.load.181",undefined,learnerWorkspaceTextHy);
  try{const data=await api({action:'list',payload:{offset,...filter}},n);if(!current(n))return;
   if(!validCurriculumWorkReply(data,{filter,offset}))throw Error('curriculum_work_contract');
   if(offset===0){items=[];list.replaceChildren();}
   const known=new Set(items.map(key));for(const i of data.items)if(!known.has(key(i))){items.push(i);known.add(key(i));list.insertAdjacentHTML('beforeend',curriculumWorkItemMarkup(i));}
   loaded=true;nextOffset=data.hasMore?data.nextOffset:null;more.hidden=!data.hasMore;more.classList.toggle('hidden',!data.hasMore);status.textContent=items.length?'':uiText("learn.workspace.curriculum-work.mountCurriculumWork.load.182",undefined,learnerWorkspaceTextHy);
  }catch(e){if(current(n))status.innerHTML=`${esc(errorText(e))} <button type="button" class="button-link ghost" data-cw-retry>${uiText("learn.workspace.curriculum-work.mountCurriculumWork.load.183",undefined,learnerWorkspaceTextHy)}</button>`;}
  finally{if(current(n)){busy=false;more.disabled=false;}}
 }
 function find(node){return items.find(i=>key(i)===node.closest('[data-cw-key]')?.dataset.cwKey);}
 function updateSummary(node,item){const n=items.findIndex(i=>key(i)===key(item));if(n>=0)items[n]=item;node.closest('[data-cw-key]').querySelector('[data-cw-summary]').innerHTML=summaryMarkup(item);}
 async function detail(node){
  const i=find(node);if(!i||details.has(key(i))||pendingDetails.has(key(i))||!current())return;
  const n=generation,body=node.querySelector('[data-cw-detail-body]'),token=Symbol();pendingDetails.set(key(i),token);body.textContent=uiText("learn.workspace.curriculum-work.mountCurriculumWork.detail.184",undefined,learnerWorkspaceTextHy);
  try{const data=await api({action:'detail',payload:{kind:i.kind,id:i.id}},n);if(!current(n)||!node.isConnected||!list.contains(node))return;
   if(!validCurriculumWorkReply(data,{filter,detail:i}))throw Error('curriculum_work_detail');details.set(key(i),data.item);updateSummary(node,data.item);body.innerHTML=curriculumWorkDetailMarkup(data.item);
  }catch(e){if(current(n)&&node.isConnected&&list.contains(node))body.innerHTML=`<p>${esc(errorText(e))}</p><button type="button" class="button-link ghost" data-cw-detail-retry>${uiText("learn.workspace.curriculum-work.mountCurriculumWork.detail.185",undefined,learnerWorkspaceTextHy)}</button>`;}
  finally{if(pendingDetails.get(key(i))===token)pendingDetails.delete(key(i));}
 }
 async function resume(node){
  const item=find(node),i=item&&details.get(key(item));if(!i||!i.canContinue||actions.has(key(i))||pendingHolds.has(key(i)))return;
  const n=generation,body=node.querySelector('[data-cw-detail-body]'),message=body.querySelector('[data-cw-action-status]');actions.add(key(i));
  body.querySelector('[data-cw-resume]').disabled=true;message.textContent=uiText("learn.workspace.curriculum-work.mountCurriculumWork.resume.186",undefined,learnerWorkspaceTextHy);
  try{
   if(i.kind==='session'){if(!(await sameActor())||!current(n))return;location.assign(contextHref(i.context,'assessment',{action:i.mode,expectedSessionId:i.id}));return;}
   const data=await api({action:'resume',payload:{kind:i.kind,id:i.id,expectedFingerprint:i.fingerprint,expectedRevision:i.revision}},n);
   const w=data?.writing;
   if(data?.version!==VERSION||data.readOnly!==true||data.kind!=='writing'||data.id!==i.id||!validCurriculumWorkItem(data.item,filter)||!sameSource(data.item.context,i.context)||data.item.kind!=='writing'||data.item.id!==i.id||!data.item.canContinue
    ||!object(w)||w.workId!==i.id||!uuid(w.taskId)||w.revision!==data.item.revision||!sameSource(w.context,i.context))throw Error('curriculum_work_resume');
   if(current(n)&&node.isConnected)location.assign(contextHref(i.context,'writing',{writingTask:w.taskId,expectedWorkId:w.workId,expectedWorkRevision:w.revision}));
  }catch(e){if(current(n)&&node.isConnected)message.innerHTML=`${esc(errorText(e))} <button type="button" class="button-link ghost" data-cw-retry>${uiText("learn.workspace.curriculum-work.mountCurriculumWork.resume.187",undefined,learnerWorkspaceTextHy)}</button>`;}
  finally{actions.delete(key(i));if(current(n)&&node.isConnected){const b=body.querySelector('[data-cw-resume]');if(b)b.disabled=false;}}
 }
 async function recordHold(node,retry=false){
  const item=find(node),i=item&&details.get(key(item));if(!i||!['active','draft','changes_requested'].includes(i.state)||actions.has(key(i))||!current())return;
  const body=node.querySelector('[data-cw-detail-body]'),form=body.querySelector('[data-cw-hold-form]'),input=form?.querySelector('[data-cw-reason]'),message=body.querySelector('[data-cw-action-status]');
  if(!form)return;
  let pending=pendingHolds.get(key(i));
  if(!retry){if(pending||!form.reportValidity()||!input.value.trim())return;pending={kind:i.kind,id:i.id,expectedFingerprint:i.fingerprint,expectedRevision:i.revision,reason:input.value.trim(),requestId:crypto.randomUUID()};pendingHolds.set(key(i),pending);}
  if(!pending)return;
  const n=generation;actions.add(key(i));input.readOnly=true;form.querySelector('[data-cw-record-hold]').disabled=true;const retryButton=form.querySelector('[data-cw-hold-retry]');retryButton.disabled=true;message.textContent=uiText("learn.workspace.curriculum-work.mountCurriculumWork.recordHold.188",undefined,learnerWorkspaceTextHy);
  try{const data=await api({action:'record_hold',payload:pending},n);if(!current(n)||!node.isConnected)return;
   if(data?.version!==VERSION||data.readOnly!==false||data.observational!==true||data.learningChanged!==false||data.blockersCleared!==false||typeof data.idempotent!=='boolean'
    ||!validHold(data.hold)||!data.hold||data.hold.reason!==pending.reason||data.hold.fingerprint!==pending.expectedFingerprint||data.hold.revision!==pending.expectedRevision
    ||!validCurriculumWorkItem(data.item,filter)||key(data.item)!==key(i)||!sameSource(data.item.context,i.context))throw Error('curriculum_hold_unconfirmed');
   pendingHolds.delete(key(i));details.set(key(i),data.item);updateSummary(node,data.item);body.innerHTML=curriculumWorkDetailMarkup(data.item);body.querySelector('[data-cw-action-status]').textContent=uiText("learn.workspace.curriculum-work.mountCurriculumWork.recordHold.189",undefined,learnerWorkspaceTextHy);
  }catch(e){if(current(n)&&node.isConnected){if(isRateBudgetRefusal(e)){pendingHolds.delete(key(i));input.readOnly=false;form.querySelector('[data-cw-record-hold]').disabled=false;message.textContent=rateLimitMessage(e);}else if(e.status>=400&&e.status<500){pendingHolds.delete(key(i));input.readOnly=false;message.innerHTML=`${uiText("learn.workspace.curriculum-work.mountCurriculumWork.recordHold.190",undefined,learnerWorkspaceTextHy)}<button type="button" class="button-link ghost" data-cw-retry>${uiText("learn.workspace.curriculum-work.mountCurriculumWork.recordHold.191",undefined,learnerWorkspaceTextHy)}</button>`;}else{message.textContent=uiText("learn.workspace.curriculum-work.mountCurriculumWork.recordHold.192",undefined,learnerWorkspaceTextHy);retryButton.hidden=false;retryButton.classList.remove('hidden');retryButton.disabled=false;}}}
  finally{actions.delete(key(i));}
 }
 function toggle(e){if(e.target===archive){if(archive.open&&!loaded)void load();}else if(e.target.matches?.('[data-cw-detail]')&&e.target.open)void detail(e.target);}
 function click(e){const b=e.target.closest('button');if(!b)return;const node=b.closest('[data-cw-detail]');if(b.hasAttribute('data-cw-retry'))void load();else if(b.hasAttribute('data-cw-more')&&nextOffset!==null)void load(nextOffset);else if(b.hasAttribute('data-cw-detail-retry'))void detail(node);else if(b.hasAttribute('data-cw-resume'))void resume(node);else if(b.hasAttribute('data-cw-hold-retry'))void recordHold(node,true);}
 const submit=e=>{if(e.target.matches('[data-cw-hold-form]')){e.preventDefault();void recordHold(e.target.closest('[data-cw-detail]'));}};
 root.addEventListener('toggle',toggle,true);root.addEventListener('click',click);root.addEventListener('submit',submit);
 const subscription=client.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId){clear();archive.open=false;}})?.data?.subscription;
 return {dispose(){if(disposed)return;disposed=true;clear();subscription?.unsubscribe();root.removeEventListener('toggle',toggle,true);root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.replaceChildren();}};
}
