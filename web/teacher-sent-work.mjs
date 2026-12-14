import {uiText} from './interface-locale.mjs';
import {teacherTasksTextHy} from './teacher-tasks-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {teacherDate} from './teacher-dates.mjs';
import {mountTeacherWritingAssignments} from './writing-assignments.mjs';
import {mountTeacherResourceAssignments} from './resource-assignments.mjs';
import {mountTeacherTaskReview} from './teacher-task-review.mjs';

const kinds={
 course:{label:uiText('teacherTasks.teacher-sent-work.kinds.001', undefined, teacherTasksTextHy),service:'manage-writing-assignments',version:'writing-assignments-v1',action:'list'},
 custom:{label:uiText('teacherTasks.teacher-sent-work.kinds.002', undefined, teacherTasksTextHy),service:'manage-teacher-task-review',version:'teacher-task-review-v1',action:'deliveries'},
 material:{label:uiText('teacherTasks.teacher-sent-work.kinds.003', undefined, teacherTasksTextHy),service:'manage-resource-assignments',action:'list'}
};
const scopeKeys=['assignmentId','curriculumReleaseId','unitId'];
const forbidden=new Set(['unauthorized','assignment_forbidden','task_review_forbidden']);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const count=value=>Number.isSafeInteger(value)&&value>=0;
const date=value=>teacherDate(value)??'—';

// Lists are creator-scoped by their existing services. Each service owns its
// 50-row cursor; no merged chronology, whole-class total or recipient progress
// can be inferred from these independent pages.
export function mountTeacherSentWork({root,client,actorId,context,isCurrent=()=>true,onRoute=()=>{}}){
 const scope=Object.freeze(Object.fromEntries(scopeKeys.map(key=>[key,context?.[key]])));
 const selectedClass=context?.classId??context?.id;
 const validScope=uuid(actorId)&&uuid(selectedClass)&&scopeKeys.every(key=>uuid(scope[key]));
 let alive=true,epoch=0,state='current',detail=null,opener=null,opened=null,returnFocus=null;
 const current=()=>alive&&root.isConnected&&isCurrent();
 const $=selector=>root.querySelector(selector);
 const makePage=()=>({rows:[],offset:0,hasMore:false,loading:false,loaded:false,error:null,readOnly:false,ticket:0});
 let pages=Object.fromEntries(Object.keys(kinds).map(key=>[key,makePage()]));
 const contextMatches=value=>value&&scopeKeys.every(key=>value[key]===scope[key]);
 const contextLabel=name=>[name,context?.subjectNameHy??context?.subjectName,context?.unitTitleHy??context?.unitTitle].filter(Boolean).join(' · ');
 root.classList.add('teacher-sent-work','writing-assignment-workspace');
 root.innerHTML=`<section data-testid="teacher-sent-overview"><h2>${escapeCopy(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.004', undefined, teacherTasksTextHy))}</h2><p data-sent-context>${esc(contextLabel(context?.className??context?.name))}</p><p class="subtle">${escapeCopy(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.005', undefined, teacherTasksTextHy))}</p><div class="wa-actions" role="group" aria-label="${escapeCopy(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.006', undefined, teacherTasksTextHy))}"><button type="button" data-sent-state="current" aria-pressed="true">${escapeCopy(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.007', undefined, teacherTasksTextHy))}</button><button type="button" class="secondary" data-sent-state="history" aria-pressed="false">${escapeCopy(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.008', undefined, teacherTasksTextHy))}</button></div><p data-sent-status role="status" aria-live="polite"></p>${Object.entries(kinds).map(([key,kind])=>`<section class="card wa-panel" data-sent-kind="${key}" aria-label="${kind.label}"><h3 tabindex="-1">${kind.label}</h3><div data-sent-list="${key}"></div></section>`).join('')}</section><section data-sent-detail hidden><button type="button" class="ghost" data-sent-back>${escapeCopy(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.009', undefined, teacherTasksTextHy))}</button><div data-sent-controller></div></section>`;
 function disposeDetail(){detail?.dispose();detail=null;}
 function invalidate(message=uiText('teacherTasks.teacher-assignment-workspace.invalidate.007', undefined, teacherTasksTextHy)){
  if(!alive)return;alive=false;epoch++;disposeDetail();pages={};root.removeAttribute('aria-busy');root.innerHTML=`<p role="status">${esc(message)}</p>`;
 }
 const auth=client.auth.onAuthStateChange((event,session)=>{if(!alive)return;if(event==='SIGNED_OUT'||session?.user?.id!==actorId)invalidate();});
 async function identity(){const session=await client.auth.getSession();if(!current())throw Error('stale');if(session.data?.session?.user?.id!==actorId){invalidate();throw Error('stale');}}
 const detailClient={...client,auth:client.auth,functions:{...client.functions,invoke:async(...args)=>{await identity();const result=await invokeRateAware(client,...args);await identity();let code=result.data?.error;try{if(!code&&result.error?.context?.clone)code=(await result.error.context.clone().json())?.error;}catch{}if(forbidden.has(code)){invalidate(uiText('teacherTasks.teacher-sent-work.detailClient.010', undefined, teacherTasksTextHy));throw Error('stale');}return result;}}};
 async function request(key,payload){await identity();const kind=kinds[key];const {data,error}=await invokeRateAware(client,kind.service,{body:{action:kind.action,context:scope,payload}});await identity();if(error||data?.error){if(rateLimitMessage(error))throw error;let code=data?.error;try{code||=(await error.context?.json())?.error;}catch{}throw Error(code??'unknown');}if(kind.version&&data?.version!==kind.version)throw Error('invalid_response');return data;}
 function rowValid(key,row){
  if(!row||!uuid(row.id)||!count(row.recipientCount))return false;
  if(key==='custom')return typeof row.title==='string'&&typeof row.cancelled==='boolean'&&count(row.submissionCount)&&typeof row.sentAt==='string';
  return contextMatches(row.context)&&['assigned','canceled'].includes(row.status)&&typeof row.assignedAt==='string'&&typeof (key==='course'?row.task?.definition?.title:row.material?.definition?.title)==='string';
 }
 const cancelled=(key,row)=>key==='custom'?row.cancelled:row.status==='canceled';
 function rowMarkup(key,row,index){
  const title=key==='custom'?row.title:key==='course'?row.task.definition.title:row.material.definition.title;
  return `<article class="wa-student-task" data-testid="sent-${key}-item"><h4>${esc(title)}</h4><p>${cancelled(key,row)?uiText('teacherTasks.teacher-sent-work.rowMarkup.011', undefined, teacherTasksTextHy):kinds[key].label}</p><p>${escapeCopy(uiText('teacherTasks.teacher-sent-work.rowMarkup.012', undefined, teacherTasksTextHy))} ${esc(date(key==='custom'?row.sentAt:row.assignedAt))} ${uiText('teacherTasks.teacher-sent-work.rowMarkup.013', undefined, teacherTasksTextHy)} ${row.recipientCount}${key==='custom'?uiText('teacherTasks.teacher-sent-work.rowMarkup.014', {submissionCount: String(row.submissionCount)}, teacherTasksTextHy):''}</p>${key==='custom'?`<p class="subtle">${escapeCopy(uiText('teacherTasks.teacher-sent-work.rowMarkup.015', undefined, teacherTasksTextHy))}</p>`:''}${key!=='custom'&&row.cancelReason?`<p>${escapeCopy(uiText('teacherTasks.teacher-sent-work.rowMarkup.016', undefined, teacherTasksTextHy))} ${esc(row.cancelReason)}</p>`:''}${key!=='custom'&&row.canceledAt?`<p>${escapeCopy(uiText('teacherTasks.teacher-sent-work.rowMarkup.017', undefined, teacherTasksTextHy))} ${esc(date(row.canceledAt))}</p>`:''}<div class="wa-actions"><button type="button" class="secondary" data-sent-open="${key}" data-sent-index="${index}">${escapeCopy(uiText('teacherTasks.teacher-sent-work.rowMarkup.018', undefined, teacherTasksTextHy))}</button>${key!=='material'?`<button type="button" class="ghost" data-sent-review="${key}">${escapeCopy(uiText('teacherTasks.teacher-sent-work.rowMarkup.019', undefined, teacherTasksTextHy))}</button>`:''}</div></article>`;
 }
 function draw(key){
  if(!current())return;const page=pages[key],target=$(`[data-sent-list="${key}"]`);if(!target)return;
  const matching=page.rows.map((row,index)=>({row,index})).filter(({row})=>cancelled(key,row)===(state==='history'));
  target.innerHTML=`${page.readOnly?`<p class="subtle">${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.020', undefined, teacherTasksTextHy))}</p>`:''}${page.error?`<p role="status" class="bad">${esc(rateLimitMessage(page.error)??uiText('teacherTasks.teacher-sent-work.draw.021', undefined, teacherTasksTextHy))}</p><button type="button" data-sent-retry="${key}">${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.022', undefined, teacherTasksTextHy))}</button>`:''}${matching.map(({row,index})=>rowMarkup(key,row,index)).join('')}${page.loaded&&!page.error&&!matching.length?(page.hasMore?`<p>${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.023', undefined, teacherTasksTextHy))}</p>`:`<p>${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.024', undefined, teacherTasksTextHy))}</p>`):''}${page.hasMore?`<p class="subtle">${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.025', undefined, teacherTasksTextHy))}</p>`:''}${page.loaded?`<p class="subtle" data-testid="sent-${key}-loaded">${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.026', undefined, teacherTasksTextHy))} ${page.rows.length}</p>`:''}${page.hasMore&&page.offset<=100000?`<button type="button" class="ghost" data-sent-more="${key}">${escapeCopy(uiText('teacherTasks.teacher-material-choice.mountTeacherMaterialChoice.017', undefined, teacherTasksTextHy))}</button>`:''}${page.hasMore&&page.offset>100000?`<p>${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.027', undefined, teacherTasksTextHy))}</p>`:''}${page.loading?`<p role="status">${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.028', undefined, teacherTasksTextHy))}</p>`:''}<button type="button" class="ghost" data-sent-refresh="${key}">${escapeCopy(uiText('teacherTasks.teacher-material-choice.mountTeacherMaterialChoice.018', undefined, teacherTasksTextHy))}</button>`;
  target.closest('[data-sent-kind]').setAttribute('aria-busy',String(page.loading));
  target.querySelectorAll('button').forEach(button=>{button.disabled=page.loading;});
  if(returnFocus?.key===key&&!page.loading){const heading=target.closest('[data-sent-kind]').querySelector('h3');const index=page.rows.findIndex(row=>row.id===returnFocus.id);const button=target.querySelector(`[data-sent-open="${key}"][data-sent-index="${index}"]`);if(document.activeElement===heading||document.activeElement===document.body)(button??heading).focus();returnFocus=null;}

 }
 async function load(key,append=false){
  if(!current()||pages[key].loading)return;const page=pages[key],ticket=++page.ticket,version=epoch,offset=append?page.offset:0;
  if(!append){page.rows=[];page.offset=0;page.loaded=false;page.hasMore=false;}
  page.loading=true;page.error=null;page.retryAppend=append;draw(key);
  try{
   const data=await request(key,{offset,...(key==='custom'?{}:{state})});
   if(!current()||version!==epoch||pages[key]!==page||ticket!==page.ticket)return;
   const rows=key==='custom'?data.entries:data.assignments;
   if(!Array.isArray(rows)||rows.length>50||rows.some(row=>!rowValid(key,row))||typeof data.hasMore!=='boolean'||data.nextOffset!==offset+50||typeof data.readOnly!=='boolean')throw Error('invalid_response');
   if(key!=='custom'&&rows.some(row=>cancelled(key,row)!==(state==='history')))throw Error('invalid_response');
   const indexed=rows.map(row=>({...row,sentPageOffset:offset}));
   page.rows=append?[...new Map([...page.rows,...indexed].map(row=>[row.id,row])).values()]:indexed;
   page.offset=data.nextOffset;page.hasMore=data.hasMore;page.loaded=true;page.readOnly=data.readOnly;
  }catch(error){if(!current()||version!==epoch||pages[key]!==page)return;if(forbidden.has(error.message)){invalidate(uiText('teacherTasks.teacher-sent-work.detailClient.010', undefined, teacherTasksTextHy));return;}if(error.message!=='stale')page.error=error;}
  finally{if(current()&&version===epoch&&pages[key]===page&&ticket===page.ticket){page.loading=false;draw(key);}}
 }
 function canLeave(){return detail?.canLeave?.()??true;}
 function back(){if(!current()||!canLeave())return;disposeDetail();$('[data-sent-detail]').hidden=true;$('[data-testid="teacher-sent-overview"]').hidden=false;returnFocus=opened;const heading=opened&&$(`[data-sent-kind="${opened.key}"] h3`);(heading??opener)?.focus();opener=null;opened=null;for(const key of Object.keys(kinds))void load(key);}
 async function open(key,index,button){
  if(!current()||!canLeave())return;const page=pages[key],row=page?.rows[index];if(!row||page.loading||page.error)return;
  const version=epoch;try{await identity();}catch{return;}if(!current()||version!==epoch||pages[key]!==page)return;
  disposeDetail();opener=button;opened={key,id:row.id};$('[data-testid="teacher-sent-overview"]').hidden=true;$('[data-sent-detail]').hidden=false;
  const childRoot=$('[data-sent-controller]'),options={root:childRoot,client:detailClient,actorId,context:{...context,...scope},isCurrent:()=>current()&&version===epoch,onClose:back};
  if(key==='course')detail=mountTeacherWritingAssignments({...options,initialAssignmentId:row.id});
  else if(key==='material')detail=mountTeacherResourceAssignments({...options,initialAssignmentId:row.id});
  else detail=mountTeacherTaskReview({...options,initialMode:'deliveries',initialDeliveryId:row.id,initialDeliveryOffset:row.sentPageOffset,deliveriesOnly:true});
  $('[data-sent-back]').focus();
 }
 const click=event=>{
  const button=event.target.closest('button');if(!button||!current()||!root.contains(button))return;
  if(button.hasAttribute('data-sent-back'))back();
  else if(button.dataset.sentOpen)void open(button.dataset.sentOpen,Number(button.dataset.sentIndex),button);
  else if(button.dataset.sentReview){if(canLeave())onRoute({view:'review',taskKind:button.dataset.sentReview==='custom'?'custom':'course',context:{...context,...scope}});}
  else if(button.dataset.sentState&&button.dataset.sentState!==state&&canLeave()){
   epoch++;disposeDetail();state=button.dataset.sentState;pages=Object.fromEntries(Object.keys(kinds).map(key=>[key,makePage()]));
   root.querySelectorAll('[data-sent-state]').forEach(control=>control.setAttribute('aria-pressed',String(control.dataset.sentState===state)));
   for(const key of Object.keys(kinds))void load(key);
  }else if(button.dataset.sentMore)void load(button.dataset.sentMore,true);
  else if(button.dataset.sentRetry)void load(button.dataset.sentRetry,pages[button.dataset.sentRetry].retryAppend);
  else if(button.dataset.sentRefresh)void load(button.dataset.sentRefresh);
 };
 root.addEventListener('click',click);
 const activity=event=>{if(event.detail?.actorId===actorId&&current()&&!detail&&!root.contains(document.activeElement))for(const key of Object.keys(kinds))void load(key);};
 window.addEventListener('haiedu-assignment-activity',activity);
 if(validScope)for(const key of Object.keys(kinds))void load(key);else invalidate(uiText('teacherTasks.teacher-sent-work.mountTeacherSentWork.029', undefined, teacherTasksTextHy));
 return{canLeave,hasUnsaved:()=>detail?.hasUnsaved?.()??false,updateClassName(name){if(current()&&typeof name==='string')$('[data-sent-context]').textContent=contextLabel(name);},dispose(){alive=false;epoch++;disposeDetail();auth.data.subscription.unsubscribe();root.removeEventListener('click',click);window.removeEventListener('haiedu-assignment-activity',activity);pages={};root.removeAttribute('aria-busy');root.replaceChildren();}};
}
