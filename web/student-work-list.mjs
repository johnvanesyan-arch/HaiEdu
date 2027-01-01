import {unitName} from './unit-names.mjs';
import {readStudentWork} from './student-work-reads.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
// My work as one list: teacher tasks, sent practice, writing assignments and material assignments
// from the read-only get-student-work endpoint, newest first, with exact counts.
// Opening an item reuses each source's own flow (the teacher-task workspace,
// the writing open→navigate request, the material download/link dialog).
// Presentation only: no scoring, submission or authorization logic here.
import {escapeHtml as esc,studentHomeHref} from './learning-navigation.mjs';
import {studentIcon} from './student-visuals.mjs';
import {workBucket,workFilters,initialWorkFilter,writeWorkCount,rememberWorkFilter,workStateAttribute} from './student-work-hub.mjs';
import {mountStudentSentPractice} from './student-sent-practice.mjs';
import {mountStudentTeacherTasks} from './student-teacher-tasks.mjs';
import {createStudentWritingOpener} from './writing-assignments.mjs';
import {createStudentMaterialOpener} from './resource-assignments.mjs';
import {materialAssignmentExplanation} from './resource-learner-view.mjs';

const taskStates={not_started:uiText("learn.workspace.student-work-list._top_.341",undefined,learnerWorkspaceTextHy),draft:uiText("learn.workspace.student-work-list._top_.342",undefined,learnerWorkspaceTextHy),submitted:uiText("learn.workspace.student-work-list._top_.343",undefined,learnerWorkspaceTextHy),returned:uiText("learn.workspace.student-work-list._top_.344",undefined,learnerWorkspaceTextHy),reviewed:uiText("learn.workspace.student-work-list._top_.345",undefined,learnerWorkspaceTextHy)};
const writingStates={not_started:uiText("learn.workspace.student-work-list._top_.346",undefined,learnerWorkspaceTextHy),draft:uiText("learn.workspace.student-work-list._top_.347",undefined,learnerWorkspaceTextHy),submitted:uiText("learn.workspace.student-work-list._top_.348",undefined,learnerWorkspaceTextHy),changes_requested:uiText("learn.workspace.student-work-list._top_.349",undefined,learnerWorkspaceTextHy),reviewed:uiText("learn.workspace.student-work-list._top_.350",undefined,learnerWorkspaceTextHy)};
const sourceLabels={task:uiText("learn.workspace.student-work-list._top_.351",undefined,learnerWorkspaceTextHy),writing:uiText("learn.workspace.student-work-list._top_.352",undefined,learnerWorkspaceTextHy),material:uiText("learn.workspace.student-work-list._top_.353",undefined,learnerWorkspaceTextHy),practice:uiText("learn.workspace.sent-practice.source",undefined,learnerWorkspaceTextHy)};

const practiceStates={not_started:uiText("learn.workspace.sent-practice.notStarted",undefined,learnerWorkspaceTextHy),started:uiText("learn.workspace.sent-practice.started",undefined,learnerWorkspaceTextHy),finished:uiText("learn.workspace.sent-practice.done",undefined,learnerWorkspaceTextHy)};
const practiceDay=value=>String(value).split('-').reverse().join('.');

export function describeWorkItem({source,row},history=false){
 const subject=row.subjectNameHy??row.subjectName,unit=unitName(row);
 const course={key:row.context?.enrollmentId??'',label:[subject,row.className,row.schoolName,row.academicYearLabel].filter(Boolean).join(' · ')};
 const scope=[subject,row.className,unit,row.schoolName,row.academicYearLabel].filter(Boolean).join(' · ');
 if(source==='task')return {source,course,scope,title:row.title,locale:null,teacher:row.teacherName,
  state:row.cancelled?uiText("learn.workspace.student-work-list.describeWorkItem.354",undefined,learnerWorkspaceTextHy):taskStates[row.state]??uiText("learn.workspace.student-work-list.describeWorkItem.355",undefined,learnerWorkspaceTextHy),bucket:history||row.cancelled?null:workBucket('task',row.state),
  action:row.cancelled||row.state==='submitted'?uiText("learn.workspace.student-work-list.describeWorkItem.356",undefined,learnerWorkspaceTextHy):row.state==='reviewed'?uiText("learn.workspace.student-work-list.describeWorkItem.357",undefined,learnerWorkspaceTextHy):row.state==='returned'?uiText("learn.workspace.student-work-list.describeWorkItem.358",undefined,learnerWorkspaceTextHy):row.state==='draft'?uiText("learn.workspace.student-work-list.describeWorkItem.359",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-work-list.describeWorkItem.360",undefined,learnerWorkspaceTextHy)};
 if(source==='practice')return {source,course,scope,title:row.title,locale:null,teacher:row.teacherName,
  state:row.cancelled?uiText("learn.workspace.sent-practice.cancelled",undefined,learnerWorkspaceTextHy):practiceStates[row.state]??uiText("learn.workspace.sent-practice.notStarted",undefined,learnerWorkspaceTextHy),bucket:history||row.cancelled?null:workBucket('practice',row.state),
  detail:[`${row.questionCount}${uiText("learn.workspace.sent-practice.questions",undefined,learnerWorkspaceTextHy)}`,row.state==='finished'?`${row.correct}/${row.questionCount}${uiText("learn.workspace.sent-practice.result",undefined,learnerWorkspaceTextHy)}`:row.dueOn?`${uiText("learn.workspace.sent-practice.due",undefined,learnerWorkspaceTextHy)}${practiceDay(row.dueOn)}`:''].filter(Boolean).join(' · '),
  action:row.cancelled?null:row.state==='finished'?uiText("learn.workspace.sent-practice.review",undefined,learnerWorkspaceTextHy):row.state==='started'?uiText("learn.workspace.sent-practice.continue",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.sent-practice.start",undefined,learnerWorkspaceTextHy)};
 if(source==='writing'){const d=row.task?.definition??{};return {source,course,scope,title:d.title,locale:d.locale,teacher:row.teacherName,instructions:row.instructions,
  state:history?uiText("learn.workspace.student-work-list.describeWorkItem.361",undefined,learnerWorkspaceTextHy):writingStates[row.workState]??uiText("learn.workspace.student-work-list.describeWorkItem.362",undefined,learnerWorkspaceTextHy),bucket:history?null:workBucket('writing',row.workState),
  action:history||!row.available?null:row.workState==='reviewed'?uiText("learn.workspace.student-work-list.describeWorkItem.363",undefined,learnerWorkspaceTextHy):row.workState==='submitted'?uiText("learn.workspace.student-work-list.describeWorkItem.364",undefined,learnerWorkspaceTextHy):row.workState==='changes_requested'?uiText("learn.workspace.student-work-list.describeWorkItem.365",undefined,learnerWorkspaceTextHy):row.workState==='draft'?uiText("learn.workspace.student-work-list.describeWorkItem.366",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-work-list.describeWorkItem.367",undefined,learnerWorkspaceTextHy),
  note:history?uiText("learn.workspace.student-work-list.describeWorkItem.368",undefined,learnerWorkspaceTextHy):!row.available?uiText("learn.workspace.student-work-list.describeWorkItem.369",undefined,learnerWorkspaceTextHy):null};}
 const d=row.material?.definition??{};
 return {source,course,scope,title:d.title,locale:d.locale,teacher:row.teacherName,instructions:row.instructions,
  state:history||row.status==='canceled'?uiText("learn.workspace.student-work-list.describeWorkItem.370",undefined,learnerWorkspaceTextHy):row.available?uiText("learn.workspace.student-work-list.describeWorkItem.371",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-work-list.describeWorkItem.372",undefined,learnerWorkspaceTextHy),bucket:history||row.status==='canceled'?null:workBucket('material'),
  action:history||!row.available?null:d.format==='pdf'?uiText("learn.workspace.student-work-list.describeWorkItem.373",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-work-list.describeWorkItem.374",undefined,learnerWorkspaceTextHy),note:row.cancelReason??null,
  materialExplanation:!history&&row.status==='assigned'&&row.available?materialAssignmentExplanation:null};
}

// The per-source open attributes stay on list buttons so production acceptance
// selectors work in both the list and the fallback sections.
const compat=({source,row})=>source==='practice'?`data-practice-id="${esc(row.id)}"`:source==='task'?'data-task-open=""':source==='writing'?`data-wa-open="${esc(row.id)}"`:`data-assignment-open="${esc(row.id)}"`;
// A card names what tells it apart: source, course and class. School and year appear only
// when the list covers more than one of them.
function cardContext({source,row},{school,year}){
 return [sourceLabels[source].trim(),row.subjectNameHy??row.subjectName,row.className,school&&row.schoolName,year&&row.academicYearLabel].filter(Boolean).join(' · ');
}
const distinct=items=>{const many=key=>new Set(items.map(i=>i.row[key]).filter(Boolean)).size>1;return {school:many('schoolName'),year:many('academicYearLabel')};};
function card(item,index,history,shown){
 const v=describeWorkItem(item,history);
 return `<article class="student-work-item"${v.bucket?workStateAttribute(v.source,item.row.state??item.row.workState):''} data-work-source="${v.source}" data-work-course="${esc(v.course.key)}">
<h3${v.locale?` lang="${esc(v.locale)}"`:''}>${esc(v.title??'')}</h3>
<p class="student-work-context">${esc(cardContext(item,shown))}</p>
<p class="student-work-meta"><span class="student-work-chip"${v.bucket?` data-work-chip="${v.bucket}"`:''}>${esc(v.state)}</span>${v.detail?` <span>${esc(v.detail)}</span>`:''}${v.teacher?` <span>${esc(v.teacher)}</span>`:''}</p>
${v.instructions?`<p class="student-work-instructions">${esc(v.instructions)}</p>`:''}${v.note?`<p class="subtle">${esc(v.note)}</p>`:''}
${v.materialExplanation?`<p class="subtle" data-work-material-explanation>${uiText("learn.workspace.student-work-list.card.001",undefined,learnerWorkspaceTextHy)}</p>`:''}
${v.action?`<button type="button" class="${v.bucket==='todo'?'':'secondary'}" data-work-open="${history?'h':'c'}${index}" ${compat(item)}>${esc(v.action)}</button>`:''}</article>`;
}

export function mountStudentWorkList({root,client,actorId,onFallback,onClean=()=>{},onFocus=()=>{},historyRoot=null}){
 let alive=true,generation=0,filter=initialWorkFilter(),course='',current=null,historyData=null,taskView=null,busy=false,openers=null,targetHandled=false;
 const $=s=>root.querySelector(s);
 root.innerHTML=`<section class="student-work-toolbar" aria-label="${uiText("learn.workspace.student-work-list.mountStudentWorkList.375",undefined,learnerWorkspaceTextHy)}"><div class="student-work-filter" role="group" aria-label="${uiText("learn.workspace.student-work-list.mountStudentWorkList.376",undefined,learnerWorkspaceTextHy)}">${workFilters.map(([key,label],i)=>`<button type="button" data-work-filter="${key}" aria-pressed="${key===filter}"><span>${label}</span><span class="student-work-count" data-work-count="${key}"></span></button>`).join('')}</div><label class="student-work-course" hidden><span>${uiText("learn.workspace.student-work-list.mountStudentWorkList.377",undefined,learnerWorkspaceTextHy)}</span><select data-work-course-filter><option value="">${uiText("learn.workspace.student-work-list.mountStudentWorkList.378",undefined,learnerWorkspaceTextHy)}</option></select></label><button type="button" class="ghost student-work-refresh" data-work-refresh aria-label="${uiText("learn.workspace.student-work-list.mountStudentWorkList.379",undefined,learnerWorkspaceTextHy)}" title="${uiText("learn.workspace.student-work-list.mountStudentWorkList.379",undefined,learnerWorkspaceTextHy)}">${studentIcon('refresh')}</button></section>
<section class="student-work-list" aria-labelledby="studentWorkListTitle"><h2 id="studentWorkListTitle" class="student-visually-hidden">${uiText("learn.workspace.student-work-list.mountStudentWorkList.380",undefined,learnerWorkspaceTextHy)}</h2><p data-work-message role="status" aria-live="polite"></p><div data-work-items data-task-body></div><details data-work-history><summary>${uiText("learn.workspace.student-work-list.mountStudentWorkList.381",undefined,learnerWorkspaceTextHy)}</summary><div data-work-history-items></div></details></section>
<div class="student-work-focus" data-work-focus hidden></div>`;
 // Cancelled work belongs with the student's earlier work when the page has that section.
 const history=$('[data-work-history]');historyRoot?.append(history);
 const nothingMarkup=()=>`<section class="card student-work-empty" data-testid="work-nothing-to-do"><h3>${uiText("learn.workspace.student-work-list.nothing.001",undefined,learnerWorkspaceTextHy)}</h3><p>${uiText("learn.workspace.student-work-list.nothing.002",undefined,learnerWorkspaceTextHy)}</p><a class="button-link" href="${esc(studentHomeHref('home'))}">${uiText("learn.workspace.student-work-list.nothing.003",undefined,learnerWorkspaceTextHy)}</a></section>`;
 const message=(text,bad=false)=>{const m=$('[data-work-message]');if(m){m.textContent=text;m.classList.toggle('bad',bad);}};
 function opener(kind){
  openers??={};
  if(!openers[kind]){const holder=document.createElement('div');holder.hidden=kind!=='material';root.append(holder);openers[kind]=kind==='writing'?createStudentWritingOpener(holder,client):createStudentMaterialOpener(holder,client);}
  return openers[kind];
 }
 async function request(state){
  const ticket=generation;
  const {data,error}=await readStudentWork(client,{action:'inbox',payload:{state,practice:true}},
    ()=>alive&&ticket===generation&&root.isConnected);
  if(error||!data||data.error||data.version!=='student-work-v1'){if(rateLimitMessage(error))throw error;let code=data?.error,status=Number(error?.context?.status??0);try{code||=(await error?.context?.json())?.error;}catch{}throw Object.assign(Error(code||'service_unavailable'),{status});}
  return data;
 }
 function counts(){
  const sources=Object.values(current?.sources??{}),exact=sources.length>=3&&sources.every(s=>s.status==='ok'),more=sources.some(s=>s.status==='ok'&&s.complete===false);
  for(const [key]of workFilters){
   const n=(current?.items??[]).filter(i=>(!course||describeWorkItem(i).course.key===course)&&describeWorkItem(i).bucket===key).length;
   writeWorkCount($(`[data-work-count="${key}"]`),exact?`${n}${more?'+':''}`:'');
  }
 }
 function draw(){
  if(!alive||!current)return;
  for(const b of root.querySelectorAll('[data-work-filter]'))b.setAttribute('aria-pressed',String(b.dataset.workFilter===filter));
  const courses=new Map();for(const i of current.items){const c=describeWorkItem(i).course;if(c.key&&!courses.has(c.key))courses.set(c.key,c.label);}
  const select=$('[data-work-course-filter]');if(course&&!courses.has(course))course='';
  select.innerHTML=`<option value="">${uiText("learn.workspace.student-work-list.mountStudentWorkList.draw.382",undefined,learnerWorkspaceTextHy)}</option>`+[...courses].map(([k,l])=>`<option value="${esc(k)}"${k===course?' selected':''}>${esc(l)}</option>`).join('');
  select.closest('label').hidden=courses.size<2;
  const shown=current.items.map((item,index)=>({item,index})).filter(({item})=>{const v=describeWorkItem(item);return (!course||v.course.key===course)&&v.bucket===filter;});
  const missing=Object.entries(current.sources).filter(([,s])=>s.status!=='ok').map(([k])=>sourceLabels[k]);
  // Said only when every source answered in full, so a failed or partly loaded list never reads as «nothing to do».
  const nothingToDo=filter==='todo'&&!course&&!missing.length&&Object.values(current.sources).every(s=>s.complete!==false);
  $('[data-work-items]').innerHTML=(missing.length?`<p class="student-work-unavailable" role="alert">${uiText("learn.workspace.student-work-list.mountStudentWorkList.draw.383",undefined,learnerWorkspaceTextHy)}${esc(missing.join(', '))}${uiText("learn.workspace.student-work-list.mountStudentWorkList.draw.384",undefined,learnerWorkspaceTextHy)} <button type="button" class="secondary" data-work-retry>${uiText("learn.workspace.student-work-list.mountStudentWorkList.379",undefined,learnerWorkspaceTextHy)}</button></p>`:'')+
   (shown.map(({item,index})=>card(item,index,false,distinct(current.items))).join('')||(nothingToDo?nothingMarkup():`<p class="student-work-none">${current.items.length?uiText("learn.workspace.student-work-list.mountStudentWorkList.draw.385",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-work-list.mountStudentWorkList.draw.386",undefined,learnerWorkspaceTextHy)}</p>`));
  counts();
 }
 async function load(){
  if(!alive)return;const ticket=++generation;busy=true;root.setAttribute('aria-busy','true');message(uiText("learn.workspace.student-work-list.mountStudentWorkList.load.387",undefined,learnerWorkspaceTextHy));
  try{
   const data=await request('current');if(!alive||ticket!==generation)return;
   current=data;message('');draw();
   const q=new URLSearchParams(location.search);
   if(!targetHandled&&q.has('workItem')&&!taskView){
    const index=current.items.findIndex(i=>i.source===q.get('workSource')&&i.row.id===q.get('workItem')&&i.row.context?.enrollmentId===q.get('workEnrollment'));
    if(index>=0){
     const item=current.items[index],description=describeWorkItem(item);filter=description.bucket??filter;course=description.course.key;rememberWorkFilter(filter);draw();
     const button=root.querySelector(`[data-work-open="c${index}"]`);button?.focus();button?.scrollIntoView({block:'nearest'});targetHandled=true;
    }else if(Object.values(current.sources).every(s=>s.status==='ok'&&s.complete!==false)){message(uiText("learn.workspace.student-work-list.mountStudentWorkList.load.388",undefined,learnerWorkspaceTextHy));targetHandled=true;}
   }
   if(history.open)void loadHistory();
  }catch(e){
   if(!alive||ticket!==generation)return;
   if(e.message==='student_work_forbidden'||e.status===401||e.status===403){message((rateLimitMessage(e) ?? (uiText("learn.workspace.student-work-list.mountStudentWorkList.load.389",undefined,learnerWorkspaceTextHy))),true);return;}
   // The combined list is an enhancement: without it, show the three source sections.
   // Never while a teacher task is open: falling back would discard its unsaved work.
   if(!current&&!taskView){dispose();onFallback();return;}
   message((rateLimitMessage(e) ?? (uiText("learn.workspace.student-work-list.mountStudentWorkList.load.390",undefined,learnerWorkspaceTextHy))),true);
  }finally{if(alive&&ticket===generation){busy=false;root.removeAttribute('aria-busy');}}
 }
 async function loadHistory(){
  const ticket=generation,target=history.querySelector('[data-work-history-items]');target.innerHTML=`<p>${uiText("learn.workspace.student-work-list.mountStudentWorkList.loadHistory.391",undefined,learnerWorkspaceTextHy)}</p>`;
  try{const data=await request('history');if(!alive||ticket!==generation)return;historyData=data;target.innerHTML=data.items.map((item,index)=>card(item,index,true,distinct(data.items))).join('')||`<p>${uiText("learn.workspace.student-work-list.mountStudentWorkList.loadHistory.392",undefined,learnerWorkspaceTextHy)}</p>`;}
  catch{if(alive&&ticket===generation)target.innerHTML=`<p class="bad">${uiText("learn.workspace.student-work-list.mountStudentWorkList.loadHistory.393",undefined,learnerWorkspaceTextHy)}</p>`;}
 }
 function focus(){
  // The teacher-task workspace keeps its own unsaved-work, recovery and submission rules.
  $('.student-work-toolbar').hidden=true;$('.student-work-list').hidden=true;onFocus(true);const target=$('[data-work-focus]');target.hidden=false;
  taskView=mountStudentTeacherTasks({root:target,client,actorId,onClean,onExit:({state,cancelled=false}={})=>{filter=(!cancelled&&state?workBucket('task',state):null)??filter;if(cancelled){history.open=true;const fold=historyRoot?.closest('details');if(fold)fold.open=true;}rememberWorkFilter(filter);taskView?.dispose();taskView=null;target.hidden=true;target.replaceChildren();$('.student-work-toolbar').hidden=false;$('.student-work-list').hidden=false;onFocus(false);void load();}});
 }
 // Sent practice opens in the same place, and always returns to a freshly read list.
 function practise(row){
  $('.student-work-toolbar').hidden=true;$('.student-work-list').hidden=true;onFocus(true);const target=$('[data-work-focus]');target.hidden=false;
  taskView=mountStudentSentPractice({root:target,client,actorId,item:row,isCurrent:()=>alive,onExit:({state}={})=>{filter=(state?workBucket('practice',state):null)??filter;rememberWorkFilter(filter);taskView?.dispose();taskView=null;target.hidden=true;$('.student-work-toolbar').hidden=false;$('.student-work-list').hidden=false;onFocus(false);onClean();void load();$('[data-work-filter]')?.focus();}});
 }
 async function open(key){
  const item=(key[0]==='h'?historyData:current)?.items?.[Number(key.slice(1))];if(!item||busy)return;
  if(item.source==='task'){const u=new URL(location.href);u.searchParams.set('teacherTask',item.row.id);u.searchParams.set('taskEnrollment',item.row.context.enrollmentId);u.searchParams.set('taskRelease',item.row.context.curriculumReleaseId);u.searchParams.set('taskUnit',item.row.context.unitId);globalThis.history.replaceState({},'',u);focus();return;}
  if(item.source==='practice'){practise(item.row);return;}
  const kind=item.source==='writing'?'writing':'material',o=opener(kind);busy=true;
  const button=(key[0]==='h'?history:root).querySelector(`[data-work-open="${key}"]`);if(button)button.disabled=true;
  try{await o.ready;await o.open(item.row,text=>message(text));}
  catch(e){if(alive&&!/stale/.test(e.message))message((rateLimitMessage(e) ?? (o.message(e))),true);}
  finally{busy=false;if(button?.isConnected)button.disabled=false;}
 }
 const click=e=>{
  const f=e.target.closest('[data-work-filter]');if(f){filter=f.dataset.workFilter;rememberWorkFilter(filter);draw();return;}
  if(e.target.closest('[data-work-refresh],[data-work-retry]')){if(!busy)void load();return;}
  const o=e.target.closest('[data-work-open]');if(o)void open(o.dataset.workOpen);
 };
 const change=e=>{if(e.target.matches('[data-work-course-filter]')){course=e.target.value;draw();}};
 const toggle=e=>{if(e.target.matches('[data-work-history]')&&e.target.open)void loadHistory();};
 const scopes=historyRoot&&!root.contains(historyRoot)?[root,historyRoot]:[root];
 for(const scope of scopes){scope.addEventListener('click',click);scope.addEventListener('toggle',toggle,true);}root.addEventListener('change',change);
 if(new URLSearchParams(location.search).get('teacherTask'))focus();
 void load();
 function dispose(){
  if(!alive)return;alive=false;generation++;for(const scope of scopes){scope.removeEventListener('click',click);scope.removeEventListener('toggle',toggle,true);}root.removeEventListener('change',change);history.remove();
  taskView?.dispose();taskView=null;for(const o of Object.values(openers??{}))o.dispose();openers=null;root.removeAttribute('aria-busy');root.replaceChildren();
 }
 return {hasUnsaved:()=>Boolean(taskView?.hasUnsaved()),refresh:()=>{if(!taskView&&!busy)void load();},dispose};
}
