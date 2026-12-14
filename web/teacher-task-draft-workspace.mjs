import {uiText} from './interface-locale.mjs';
import {teacherTasksTextHy} from './teacher-tasks-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage,isRateBudgetRefusal} from './rate-budget-feedback.mjs';
import {mountTeacherTaskSend} from './teacher-task-send.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {mountTeacherTaskEditor} from './teacher-task-editor.mjs';

// Copies are private saved drafts. Reuse never copies learner work or feedback.
export function mountTeacherTaskDraftWorkspace({root,client,context,actorId,onClose=()=>{},isCurrent=()=>true,heading=uiText('teacherTasks.teacher-task-draft-workspace.mountTeacherTaskDraftWorkspace.001', undefined, teacherTasksTextHy),closeLabel=uiText('teacherTasks.teacher-task-draft-workspace.mountTeacherTaskDraftWorkspace.002', undefined, teacherTasksTextHy)}){
 let alive=true,invalid=false,epoch=0,busy=false,editor=null,rows=[],offset=0,retry=null,pendingCopy=null;
 const ctx=Object.fromEntries(['assignmentId','curriculumReleaseId','unitId'].map(k=>[k,context[k]]));
 const current=()=>alive&&!invalid&&isCurrent()&&root.isConnected,$=s=>root.querySelector(s);
 const canLeave=()=>{if(pendingCopy){message(uiText('teacherTasks.teacher-task-draft-workspace.canLeave.003', undefined, teacherTasksTextHy),true);return false;}return editor?.canLeave?.()??true;};
 function shell(){root.innerHTML='<section class="card wa-panel"><div class="wa-heading"><h2>'+esc(heading)+'</h2><button type="button" class="ghost" data-drafts-close>'+esc(closeLabel)+`</button></div><p>${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.shell.004', undefined, teacherTasksTextHy))}</p><p data-drafts-status role="status" aria-live="polite" tabindex="-1"></p><div data-drafts-list></div></section><div data-drafts-editor></div>`;}
 const message=(v,bad=false)=>{if(current()){$('[data-drafts-status]').textContent=v;$('[data-drafts-status]').classList.toggle('bad',bad);}};
 const lock=()=>{if(current()){if(busy)root.setAttribute('aria-busy','true');else root.removeAttribute('aria-busy');root.querySelectorAll('button').forEach(b=>{b.disabled=busy||Boolean(pendingCopy)&&!b.hasAttribute('data-drafts-retry');});}};
 async function read(action,payload,done){
  if(busy||!current())return;const version=++epoch;busy=true;retry=()=>read(action,payload,done);lock();message(action==='copy'?uiText('teacherTasks.teacher-task-draft-workspace.read.005', undefined, teacherTasksTextHy):uiText('teacherTasks.teacher-task-draft-workspace.read.006', undefined, teacherTasksTextHy));
  try{
   const session=await client.auth.getSession();if(!current()||epoch!==version)return;if(session.data?.session?.user?.id!==actorId)throw Error('unauthorized');
   const {data,error}=await invokeRateAware(client,'manage-teacher-task-drafts',{body:{action,context:ctx,payload}});
   const after=await client.auth.getSession();if(after.data?.session?.user?.id!==actorId)throw Error('unauthorized');
   if(!current()||epoch!==version)return;
   if(error||data?.error){if(rateLimitMessage(error))throw error;let code=data?.error;try{code||=(await error.context?.json())?.error;}catch{}throw Error(code??'unavailable');}
   if(data?.version!=='teacher-task-drafts-v1')throw Error('unavailable');
   retry=null;pendingCopy=null;message('');done(data);
  }catch(e){if(current()&&epoch===version){const forbidden=['unauthorized','assignment_forbidden'].includes(e.message),known=['task_draft_invalid','task_draft_conflict','task_draft_unavailable'].includes(e.message);if(forbidden||known||isRateBudgetRefusal(e)){pendingCopy=null;retry=null;}
   message((rateLimitMessage(e) ?? (forbidden?uiText('teacherTasks.teacher-task-draft-workspace.read.007', undefined, teacherTasksTextHy):e.message==='task_draft_conflict'?uiText('teacherTasks.teacher-task-draft-workspace.read.008', undefined, teacherTasksTextHy):pendingCopy?uiText('teacherTasks.teacher-task-draft-workspace.read.009', undefined, teacherTasksTextHy):uiText('teacherTasks.teacher-task-draft-workspace.read.010', undefined, teacherTasksTextHy))),true);
   if(forbidden)$('[data-drafts-list]').replaceChildren();else if(retry&&!$('[data-drafts-retry]'))$('[data-drafts-list]').insertAdjacentHTML('beforeend',`<button type="button" data-drafts-retry>${escapeCopy(uiText('teacherTasks.teacher-sent-work.draw.022', undefined, teacherTasksTextHy))}</button>`);}}
  finally{if(current()&&epoch===version){busy=false;lock();}}
 }
 function list(more=false,leaveChecked=false){
  if(!leaveChecked&&!canLeave())return;editor?.dispose();editor=null;$('[data-drafts-editor]').replaceChildren();if(!more){rows=[];offset=0;}
  void read('list',{offset},data=>{rows=more?[...new Map([...rows,...data.drafts].map(d=>[d.id,d])).values()]:data.drafts;offset=data.nextOffset;
   $('[data-drafts-list]').innerHTML=`${data.readOnly?`<p>${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.011', undefined, teacherTasksTextHy))}</p>`:`<button type="button" data-drafts-new>${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.012', undefined, teacherTasksTextHy))}</button>`}<div class="wa-tasks">${rows.map(d=>`<article><h3>${esc(d.title||uiText('teacherTasks.teacher-task-draft-workspace.list.013', undefined, teacherTasksTextHy))}</h3><p>${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.014', undefined, teacherTasksTextHy))} ${esc(String(d.revision))}</p>${data.readOnly?'':`<div class="wa-actions"><button type="button" class="secondary" data-drafts-open="${esc(d.id)}">${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.015', undefined, teacherTasksTextHy))}</button><button type="button" class="ghost" data-drafts-copy="${esc(d.id)}">${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.016', undefined, teacherTasksTextHy))}</button></div>`}</article>`).join('')||`<p>${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.017', undefined, teacherTasksTextHy))}</p>`}</div>${data.hasMore?`<button type="button" class="ghost" data-drafts-more>${escapeCopy(uiText('teacherTasks.teacher-material-choice.mountTeacherMaterialChoice.017', undefined, teacherTasksTextHy))}</button>`:''}<button type="button" class="ghost" data-drafts-refresh>${escapeCopy(uiText('teacherTasks.teacher-task-draft-workspace.list.018', undefined, teacherTasksTextHy))}</button>`;
  });
 }
 function edit(draft=null,initialNote=''){
  editor?.dispose();editor=null;$('[data-drafts-list]').replaceChildren();message('');
  editor=mountTeacherTaskEditor({root:$('[data-drafts-editor]'),client,context:ctx,actorId,draft,initialNote,isCurrent:current,onPrepare:record=>{editor?.dispose();editor=mountTeacherTaskSend({root:$('[data-drafts-editor]'),client,context,actorId,draft:record,isCurrent:current,onClose:()=>list(false,true)});},onClose:()=>list(false,true),onReload:record=>{void read('get',{id:record.id},data=>{if(!data.readOnly)edit(data.draft);else{editor?.dispose();editor=null;queueMicrotask(()=>list());}});}});
 }
 const click=e=>{if(!current()||busy)return;const b=e.target.closest('button');if(!b||pendingCopy&&!b.hasAttribute('data-drafts-retry'))return;
  if(b.hasAttribute('data-drafts-close')){if(canLeave())onClose();}
  else if(b.hasAttribute('data-drafts-new')){if(canLeave())edit();}
  else if(b.hasAttribute('data-drafts-refresh'))list();
  else if(b.hasAttribute('data-drafts-more'))list(true);
  else if(b.hasAttribute('data-drafts-retry'))void retry?.();
  else if(b.dataset.draftsCopy){const row=rows.find(r=>r.id===b.dataset.draftsCopy);if(row&&canLeave()){pendingCopy={id:row.id,expectedRevision:row.revision,requestId:crypto.randomUUID()};void read('copy',pendingCopy,data=>edit(data.draft,uiText('teacherTasks.teacher-task-draft-workspace.click.019', undefined, teacherTasksTextHy)+(data.draft.definition.source.kind==='pdf'?uiText('teacherTasks.teacher-task-draft-workspace.click.020', undefined, teacherTasksTextHy):'')));}}
  else if(b.dataset.draftsOpen){if(canLeave())void read('get',{id:b.dataset.draftsOpen},data=>{if(data.readOnly)message(uiText('teacherTasks.teacher-task-draft-workspace.click.021', undefined, teacherTasksTextHy));else edit(data.draft);});}
 };
 const sub=client.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||s?.user?.id!==actorId){invalid=true;epoch++;editor?.dispose();editor=null;root.removeAttribute('aria-busy');root.innerHTML=`<p role="status">${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.invalidate.007', undefined, teacherTasksTextHy))}</p>`;}});
 const unload=e=>{if(current()&&pendingCopy){e.preventDefault();e.returnValue='';}};
 const signout=e=>{if(current()&&pendingCopy)e.preventDefault();};
 const navigate=e=>{const a=e.target.closest?.('a[href]');if(current()&&pendingCopy&&a&&!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&a.target!=='_blank'){e.preventDefault();e.stopImmediatePropagation();message(uiText('teacherTasks.teacher-task-draft-workspace.canLeave.003', undefined, teacherTasksTextHy),true);}};
 root.classList.add('writing-assignment-workspace');shell();root.addEventListener('click',click);window.addEventListener('beforeunload',unload);document.addEventListener('haiedu-before-signout',signout);document.addEventListener('click',navigate,true);list();
 return{canLeave,hasUnsaved:()=>Boolean(pendingCopy)||Boolean(editor?.hasUnsaved?.()),dispose(){alive=false;epoch++;editor?.dispose();sub.data.subscription.unsubscribe();root.removeEventListener('click',click);window.removeEventListener('beforeunload',unload);document.removeEventListener('haiedu-before-signout',signout);document.removeEventListener('click',navigate,true);root.removeAttribute('aria-busy');root.replaceChildren();}};
}
