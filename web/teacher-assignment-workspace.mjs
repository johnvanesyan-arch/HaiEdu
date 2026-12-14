import {uiText} from './interface-locale.mjs';
import {teacherTasksTextHy} from './teacher-tasks-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {mountTeacherWritingAssignments} from './writing-assignments.mjs';
import {mountTeacherTaskDraftWorkspace} from './teacher-task-draft-workspace.mjs';
import {mountTeacherMaterialChoice} from './teacher-material-choice.mjs';

const kinds = [
  ['course', uiText('teacherTasks.teacher-assignment-workspace.kinds.001', undefined, teacherTasksTextHy), uiText('teacherTasks.teacher-assignment-workspace.kinds.002', undefined, teacherTasksTextHy)],
  ['custom', uiText('teacherTasks.teacher-assignment-workspace.kinds.003', undefined, teacherTasksTextHy), uiText('teacherTasks.teacher-assignment-workspace.kinds.004', undefined, teacherTasksTextHy)],
  ['material', uiText('teacherTasks.teacher-assignment-workspace.kinds.005', undefined, teacherTasksTextHy), uiText('teacherTasks.teacher-assignment-workspace.kinds.006', undefined, teacherTasksTextHy)],
];

// The outer teacher view owns class/release/unit selection. Each existing child
// retains its own saved-version, recipient and uncertain-mutation lifecycle.
export function mountTeacherAssignmentArea({root,client,actorId,context,isCurrent=()=>true,onRoute=()=>{},mode='assign',initialKind=null,onMaterial=mountTeacherMaterialChoice}) {
  let alive=true,invalid=false,child=null,epoch=0,selected=kinds.some(([key])=>key===initialKind)?initialKind:null;
  const scope=Object.freeze({...context});
  const current=()=>alive&&!invalid&&isCurrent()&&root.isConnected;
  const canLeave=()=>child?.canLeave?.()??!child?.hasUnsaved?.();
  const hasUnsaved=()=>Boolean(child?.hasUnsaved?.());
  const clear=()=>{epoch++;child?.dispose();child=null;root.removeAttribute('aria-busy');};
  function invalidate(){
    if(!alive||invalid)return;
    invalid=true;clear();
    root.innerHTML=`<p role="status">${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.invalidate.007', undefined, teacherTasksTextHy))}</p>`;
  }
  function choose(leaveChecked=false,focus=false){
    if(!current()||!leaveChecked&&!canLeave())return;
    clear();
    root.innerHTML=`<section class="card teacher-assignment-choice"><h2>${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.choose.008', undefined, teacherTasksTextHy))}</h2><div class="teacher-assignment-kinds" role="group" aria-label="${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.choose.009', undefined, teacherTasksTextHy))}">`+kinds.map(([key,label,description])=>`<button type="button" class="teacher-assignment-kind secondary" data-assignment-kind="${key}" aria-pressed="${selected===key}"><strong>${esc(label)}</strong><span>${esc(description)}</span></button>`).join('')+'</div><button type="button" data-assignment-continue'+(selected?'':' disabled')+`>${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.choose.010', undefined, teacherTasksTextHy))}</button></section>`;
    if(focus)root.querySelector(selected?`[data-assignment-kind="${selected}"]`:'[data-assignment-kind]')?.focus();
  }
  function open(kind,leaveChecked=false){
    if(!current()||!kinds.some(([key])=>key===kind)||!leaveChecked&&!canLeave())return;
    clear();selected=kind;
    root.innerHTML=`<div class="teacher-assignment-toolbar"><button type="button" class="ghost" data-assignment-kind-back>${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.open.011', undefined, teacherTasksTextHy))}</button></div><div data-assignment-workspace tabindex="-1"></div>`;
    const target=root.querySelector('[data-assignment-workspace]'),ticket=epoch;
    target.setAttribute('role','region');target.setAttribute('aria-label',kinds.find(([key])=>key===kind)[1]);
    const childCurrent=()=>current()&&ticket===epoch;
    const back=()=>{choose(true,true);onRoute({kind:null});};
    const options={root:target,client,actorId,context:scope,isCurrent:childCurrent,onClose:back};
    if(kind==='course')child=mountTeacherWritingAssignments({...options,onCustomDrafts:()=>{open('custom',true);}});
    else if(kind==='custom')child=mountTeacherTaskDraftWorkspace({...options,heading:uiText('teacherTasks.teacher-assignment-workspace.open.012', undefined, teacherTasksTextHy),closeLabel:uiText('teacherTasks.teacher-assignment-workspace.open.011', undefined, teacherTasksTextHy)});
    else child=onMaterial(options);
    target.focus();onRoute({kind});
  }
  function tasks(){
    clear();root.innerHTML='<div data-assignment-workspace></div>';
    const ticket=epoch;
    child=mountTeacherTaskDraftWorkspace({root:root.querySelector('[data-assignment-workspace]'),client,actorId,context:scope,isCurrent:()=>current()&&ticket===epoch,heading:uiText('teacherTasks.teacher-assignment-workspace.open.012', undefined, teacherTasksTextHy),closeLabel:uiText('teacherTasks.teacher-assignment-workspace.tasks.013', undefined, teacherTasksTextHy),onClose:()=>onRoute({view:'assign',kind:null})});
  }
  const click=event=>{
    if(!current())return;
    const button=event.target.closest('button');
    if(!button||!root.contains(button))return;
    if(button.dataset.assignmentKind){
      selected=button.dataset.assignmentKind;
      root.querySelectorAll('[data-assignment-kind]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.assignmentKind===selected)));
      root.querySelector('[data-assignment-continue]').disabled=false;
    }else if(button.hasAttribute('data-assignment-continue'))open(selected,true);
    else if(button.hasAttribute('data-assignment-kind-back')&&canLeave()){choose(true,true);onRoute({kind:null});}
  };
  root.classList.add('teacher-assignment-area');
  root.innerHTML=`<p role="status">${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.mountTeacherAssignmentArea.014', undefined, teacherTasksTextHy))}</p>`;
  root.addEventListener('click',click);
  const sub=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId)invalidate();});
  if(!['classId','assignmentId','curriculumReleaseId','unitId'].every(key=>typeof scope[key]==='string'&&scope[key])){
    root.innerHTML=`<p role="status">${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.mountTeacherAssignmentArea.015', undefined, teacherTasksTextHy))}</p>`;
  }else{
    void client.auth.getSession().then(({data})=>{
      if(!current())return;
      if(data?.session?.user?.id!==actorId){invalidate();return;}
      if(mode==='tasks')tasks();else if(selected)open(selected,true);else choose(true);
    }).catch(()=>{if(current())root.innerHTML=`<p role="status">${escapeCopy(uiText('teacherTasks.teacher-assignment-workspace.mountTeacherAssignmentArea.016', undefined, teacherTasksTextHy))}</p>`;});
  }
  return {canLeave,hasUnsaved,dispose(){alive=false;clear();sub.data.subscription.unsubscribe();root.removeEventListener('click',click);root.classList.remove('teacher-assignment-area');root.replaceChildren();}};
}
