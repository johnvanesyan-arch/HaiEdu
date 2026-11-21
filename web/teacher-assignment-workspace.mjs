import {escapeHtml as esc} from './learning-navigation.mjs';
import {mountTeacherWritingAssignments} from './writing-assignments.mjs';
import {mountTeacherTaskDraftWorkspace} from './teacher-task-draft-workspace.mjs';
import {mountTeacherMaterialChoice} from './teacher-material-choice.mjs';

const kinds = [
  ['course', 'Դասընթացի գրավոր', 'Ընտրեք բաժնի հրապարակված գրավոր առաջադրանքը։'],
  ['custom', 'Իմ առաջադրանքը', 'Ստեղծեք կամ շարունակեք ձեր առաջադրանքը։'],
  ['material', 'Նյութ (PDF կամ հղում)', 'Ընտրեք գրադարանի նյութը։'],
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
    root.innerHTML='<p role="status">Հաշիվը փոխվել է։ Նորից բացեք ձեր աշխատանքային էջը։</p>';
  }
  function choose(leaveChecked=false,focus=false){
    if(!current()||!leaveChecked&&!canLeave())return;
    clear();
    root.innerHTML='<section class="card teacher-assignment-choice"><h2>Ի՞նչ եք հանձնարարում</h2><div class="teacher-assignment-kinds" role="group" aria-label="Առաջադրանքի տեսակը">'+kinds.map(([key,label,description])=>`<button type="button" class="teacher-assignment-kind secondary" data-assignment-kind="${key}" aria-pressed="${selected===key}"><strong>${esc(label)}</strong><span>${esc(description)}</span></button>`).join('')+'</div><button type="button" data-assignment-continue'+(selected?'':' disabled')+'>Շարունակել</button></section>';
    if(focus)root.querySelector(selected?`[data-assignment-kind="${selected}"]`:'[data-assignment-kind]')?.focus();
  }
  function open(kind,leaveChecked=false){
    if(!current()||!kinds.some(([key])=>key===kind)||!leaveChecked&&!canLeave())return;
    clear();selected=kind;
    root.innerHTML='<div class="teacher-assignment-toolbar"><button type="button" class="ghost" data-assignment-kind-back>Փոխել առաջադրանքի տեսակը</button></div><div data-assignment-workspace tabindex="-1"></div>';
    const target=root.querySelector('[data-assignment-workspace]'),ticket=epoch;
    target.setAttribute('role','region');target.setAttribute('aria-label',kinds.find(([key])=>key===kind)[1]);
    const childCurrent=()=>current()&&ticket===epoch;
    const back=()=>{choose(true,true);onRoute({kind:null});};
    const options={root:target,client,actorId,context:scope,isCurrent:childCurrent,onClose:back};
    if(kind==='course')child=mountTeacherWritingAssignments({...options,onCustomDrafts:()=>{open('custom',true);}});
    else if(kind==='custom')child=mountTeacherTaskDraftWorkspace({...options,heading:'Իմ առաջադրանքները',closeLabel:'Փոխել առաջադրանքի տեսակը'});
    else child=onMaterial(options);
    target.focus();onRoute({kind});
  }
  function tasks(){
    clear();root.innerHTML='<div data-assignment-workspace></div>';
    const ticket=epoch;
    child=mountTeacherTaskDraftWorkspace({root:root.querySelector('[data-assignment-workspace]'),client,actorId,context:scope,isCurrent:()=>current()&&ticket===epoch,heading:'Իմ առաջադրանքները',closeLabel:'Հանձնարարել',onClose:()=>onRoute({view:'assign',kind:null})});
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
  root.innerHTML='<p role="status">Առաջադրանքները բեռնվում են…</p>';
  root.addEventListener('click',click);
  const sub=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId)invalidate();});
  if(!['classId','assignmentId','curriculumReleaseId','unitId'].every(key=>typeof scope[key]==='string'&&scope[key])){
    root.innerHTML='<p role="status">Նախ ընտրեք հասանելի դասարանն ու բաժինը։</p>';
  }else{
    void client.auth.getSession().then(({data})=>{
      if(!current())return;
      if(data?.session?.user?.id!==actorId){invalidate();return;}
      if(mode==='tasks')tasks();else if(selected)open(selected,true);else choose(true);
    }).catch(()=>{if(current())root.innerHTML='<p role="status">Մուտքը ստուգել չհաջողվեց։ Փորձեք թարմացնել էջը։</p>';});
  }
  return {canLeave,hasUnsaved,dispose(){alive=false;clear();sub.data.subscription.unsubscribe();root.removeEventListener('click',click);root.classList.remove('teacher-assignment-area');root.replaceChildren();}};
}
