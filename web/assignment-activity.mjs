import {unitName} from './unit-names.mjs';
import {readStudentWork} from './student-work-reads.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {teacherDateTime} from './teacher-dates.mjs';
import {studentIcon} from './student-visuals.mjs';
import {watchVisibleRefresh} from './visible-refresh.mjs';

const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const sources={course:'Դասընթացի գրավոր',custom:'Իմ կազմած աշխատանք',task:uiText("learn.workspace.assignment-activity._top_.492",undefined,learnerWorkspaceTextHy),writing:uiText("learn.workspace.assignment-activity._top_.493",undefined,learnerWorkspaceTextHy),material:uiText("learn.workspace.assignment-activity._top_.494",undefined,learnerWorkspaceTextHy)};
const labels={submission:'Ստուգման է սպասում',assigned:uiText("learn.workspace.assignment-activity._top_.495",undefined,learnerWorkspaceTextHy),returned:uiText("learn.workspace.assignment-activity._top_.496",undefined,learnerWorkspaceTextHy),reviewed:uiText("learn.workspace.assignment-activity._top_.497",undefined,learnerWorkspaceTextHy)};
const finiteCount=v=>Number.isSafeInteger(v)&&v>=0;
const mounts=new WeakMap();
export function activityHref(item,role){
 const c=item.context;
 if(role==='teacher'){
  const q=new URLSearchParams({view:'review',class:c.classId,assignment:c.assignmentId,release:c.curriculumReleaseId,unit:c.unitId,state:'submitted'});
  if(item.source==='custom'){q.set('taskKind','custom');q.set('taskSubmission',item.id);}
  else{q.set('queue','course');q.set('todayWork',item.id);q.set('queueAssignment',c.assignmentId);}
  return './teacher.html?'+q;
 }
 const q=new URLSearchParams({view:'work',show:item.kind==='assigned'?'todo':'returned',workSource:item.source,workItem:item.id,workEnrollment:c.enrollmentId});
 return './index.html?'+q;
}
export function validActivity(data,role){
 if(data?.version!=='assignment-activity-v1'||data.role!==role||typeof data.supported!=='boolean'||!Number.isFinite(Date.parse(data.snapshotAt))||!Array.isArray(data.items)||data.items.length>20||typeof data.complete!=='boolean')return false;
 if(!data.supported)return role==='teacher'&&data.items.length===0&&data.counts===null;
 const keys=role==='teacher'?['course','custom']:['todo','feedback'];
 if(!data.counts||!keys.every(k=>finiteCount(data.counts[k])))return false;
 return data.items.every(i=>i&&uuid(i.id)&&typeof i.eventId==='string'&&i.eventId.length<=240&&typeof i.title==='string'&&i.title.length<=1000&&Number.isFinite(Date.parse(i.at))&&
  (role==='teacher'?['course','custom'].includes(i.source)&&i.kind==='submission'&&uuid(i.context?.classId)&&uuid(i.context?.assignmentId):['task','writing','material'].includes(i.source)&&['assigned','returned','reviewed'].includes(i.kind)&&uuid(i.context?.enrollmentId))&&uuid(i.context?.curriculumReleaseId)&&uuid(i.context?.unitId));
}

// State counts are actionable work, not an unread count. A per-mount event-ID
// set deduplicates announcements; no learner data goes into browser storage.
export function mountAssignmentActivity({root,client,actorId,role,isCurrent=()=>true,onUpdate=()=>{},onUnavailable=()=>{},interval=30000,surface='full'}){
 mounts.get(root)?.dispose();
 let alive=true,revoked=false,failed=false,epoch=0,snapshot=null,seen=null,unsubscribe=null,poll=null;
 const active=()=>alive&&!revoked&&root.isConnected&&isCurrent();
 const $=s=>root.querySelector(s);
 root.classList.add('assignment-activity');
 // The teacher card leads with one number and one action; the rest opens on request.
 if(role==='teacher')root.innerHTML=`<section class="card assignment-activity-card" data-testid="assignment-activity"><h2>Ստուգման սպասող աշխատանքներ</h2><div class="assignment-activity-main"><p data-activity-counts data-testid="assignment-activity-counts"></p><a class="button-link" data-activity-review data-testid="teacher-home-review-open" href="./teacher.html?view=review&queue=course" hidden>Ստուգել</a></div><p data-activity-status role="status" aria-live="polite"></p><details data-activity-details><summary></summary><div data-activity-items></div><nav class="assignment-activity-queues" aria-label="Գրավորի ստուգում"><a data-home-review data-testid="teacher-home-course-queue" href="./teacher.html?view=review&queue=course">Դասընթացի գրավորները</a><a data-testid="teacher-home-custom-queue" href="./teacher.html?view=review&taskKind=custom">Իմ կազմած աշխատանքների ստուգում</a></nav></details><div class="assignment-activity-tools"><p class="subtle small" data-activity-time data-testid="assignment-activity-time"></p><button type="button" class="ghost" data-activity-refresh data-testid="assignment-activity-refresh">${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.499",undefined,learnerWorkspaceTextHy)}</button></div></section>`;
 // Home and Courses name the teacher's news in one line that opens My work.
 else if(surface==='line')root.innerHTML=`<div class="assignment-activity-line" data-testid="assignment-activity"><a data-activity-line hidden><span data-activity-counts data-testid="assignment-activity-counts"></span>${studentIcon('arrow')}</a><p data-activity-status role="status" aria-live="polite"></p><button type="button" class="ghost" data-activity-refresh data-testid="assignment-activity-refresh" hidden>${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.499",undefined,learnerWorkspaceTextHy)}</button></div>`;
 else root.innerHTML=`<section class="card assignment-activity-card" data-testid="assignment-activity"><div class="assignment-activity-heading"><h2>${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.498",undefined,learnerWorkspaceTextHy)}</h2><button type="button" class="ghost" data-activity-refresh data-testid="assignment-activity-refresh">${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.499",undefined,learnerWorkspaceTextHy)}</button></div><p data-activity-counts data-testid="assignment-activity-counts"></p><p class="subtle small" data-activity-time data-testid="assignment-activity-time"></p><p data-activity-status role="status" aria-live="polite"></p><details data-activity-details><summary>${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.500",undefined,learnerWorkspaceTextHy)}</summary><div data-activity-items></div></details></section>`;
 // Teacher surfaces: Home keeps the full card. Review already lists course writing,
 // so there the card only adds the teacher's own tasks, which that queue omits.
 // Every other view relies on the count beside Review in the menu.
 function place(){
  const review=surface==='review',custom=snapshot?.counts?.custom??0;
  root.dataset.activitySurface=surface;
  if(role!=='teacher')return;
  if(failed)root.dataset.activityFailed='';else delete root.dataset.activityFailed;
  const summary=$('[data-activity-details] summary');
  if(summary)summary.textContent=review?`Ձեր կազմած աշխատանքներ՝ ${custom}${snapshot?.countsComplete===false?'+':''} սպասում է ստուգման`:'Մանրամասներ';
  $('[data-activity-review]').hidden=review||!snapshot?.counts||snapshot.counts.course+custom===0;
  const wanted=surface==='full'||review&&(custom>0||failed);
  root.hidden=snapshot?.supported===false||!wanted&&!(review&&root.contains(document.activeElement));
 }
 function invalidate(){if(!alive)return;onUnavailable();revoked=true;epoch++;snapshot=null;seen=null;root.replaceChildren();poll?.dispose();unsubscribe?.();}
 const auth=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId){invalidate();poll?.dispose();}});
 unsubscribe=()=>auth.data.subscription.unsubscribe();
 if(revoked)unsubscribe();
 async function identity(){const {data,error}=await client.auth.getSession();if(!active()||error||data?.session?.user?.id!==actorId){invalidate();throw Error('stale');}}
 function render(data){
  if(!data.supported){root.hidden=true;return;}
  const items=surface==='review'?data.items.filter(i=>i.source==='custom'):data.items;
  // Keep a now-empty card visible while its reader still has keyboard focus.
  // The next unfocused refresh may hide it without removing the focus target.
  if(role==='student')root.hidden=data.items.length===0&&data.counts.todo===0&&data.counts.feedback===0&&data.countsComplete!==false&&!root.contains(document.activeElement);
  const plus=data.countsComplete===false?'+':'';
  if(role==='student'&&surface==='line'){renderLine(data,plus);return;}
  if(role==='teacher')$('[data-activity-counts]').innerHTML=`<strong>${data.counts.course+data.counts.custom}${plus} աշխատանք է սպասում ստուգման</strong> <span class="subtle">դասընթացի գրավորներ՝ ${data.counts.course}${plus} · ձեր կազմած աշխատանքներ՝ ${data.counts.custom}${plus}</span>`;
  else $('[data-activity-counts]').textContent=`${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.render.501",undefined,learnerWorkspaceTextHy)}${data.counts.todo}${plus}${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.render.502",undefined,learnerWorkspaceTextHy)}${data.counts.feedback}${plus}`;
  $('[data-activity-time]').textContent=uiText("learn.workspace.assignment-activity.mountAssignmentActivity.render.503",undefined,learnerWorkspaceTextHy)+teacherDateTime(data.snapshotAt);
  const signature=JSON.stringify([surface==='review',items,data.complete]);
  // Do not rebuild links while the reader is navigating the same results.
  if(root.dataset.activitySignature!==signature){
   const focused=$('[data-activity-items]')?.contains(document.activeElement)?{eventId:document.activeElement.dataset.activityEvent,href:document.activeElement.getAttribute('href')}:null;
   $('[data-activity-items]').innerHTML=items.map(item=>`<article class="assignment-activity-item"><p class="subtle">${esc(sources[item.source])} · ${esc(labels[item.kind])}</p><a data-activity-event="${esc(item.eventId)}" href="${esc(activityHref(item,role))}">${esc(item.title)}</a><p>${esc([item.studentName,item.teacherName,item.className,item.subjectName,unitName(item),item.schoolName].filter(Boolean).join(' · '))}</p><small>${esc(teacherDateTime(item.at))}</small></article>`).join('')||`<p>${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.render.504",undefined,learnerWorkspaceTextHy)}</p>`;
   if(!data.complete)$('[data-activity-items]').insertAdjacentHTML('beforeend',`<p class="subtle">${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.render.505",undefined,learnerWorkspaceTextHy)}</p><a href="${surface==='review'?'./teacher.html?view=review&taskKind=custom':role==='teacher'?'./teacher.html?view=review':'./index.html?view=work'}">${role==='teacher'?'Բացել ստուգումը':uiText("learn.workspace.assignment-activity.mountAssignmentActivity.render.506",undefined,learnerWorkspaceTextHy)}</a>`);
   if(focused){const target=[...$('[data-activity-items]').querySelectorAll('a')].find(e=>focused.eventId?e.dataset.activityEvent===focused.eventId:e.getAttribute('href')===focused.href);if(target)target.focus();else $('[data-activity-details] summary').focus();}
   root.dataset.activitySignature=signature;
  }
 }
 // Returned work comes first: it is the one state that waits for the student again.
 function renderLine(data,plus){
  const returned=data.items.filter(i=>i.kind==='returned').length,reviewed=Math.max(0,data.counts.feedback-returned);
  const parts=[[returned,data.complete?'':'+',count=>count+uiText("learn.workspace.assignment-activity.line.returned",undefined,learnerWorkspaceTextHy)],[data.counts.todo,plus,count=>count+uiText("learn.workspace.assignment-activity.line.todo",undefined,learnerWorkspaceTextHy)],[reviewed,plus,count=>count+uiText("learn.workspace.assignment-activity.line.reviewed",undefined,learnerWorkspaceTextHy)]]
   .filter(([count])=>count>0).map(([count,more,label])=>label(count+more));
  const link=$('[data-activity-line]');
  link.hidden=!parts.length;link.toggleAttribute('data-returned',returned>0);
  link.href='./index.html?view=work&show='+(returned||!data.counts.todo?'returned':'todo');
  $('[data-activity-counts]').textContent=parts.length?uiText("learn.workspace.assignment-activity.line.before",undefined,learnerWorkspaceTextHy)+parts.join(' · ')+uiText("learn.workspace.assignment-activity.line.after",undefined,learnerWorkspaceTextHy):'';
  $('[data-activity-refresh]').hidden=true;
 }
 async function read(){
  if(!active())return;const version=epoch;
  try{
   await identity();if(!active()||version!==epoch)return;
   const result=role==='teacher'
     ? await invokeRateAware(client,'get-teacher-workspace',{body:{activity:true}})
     : await readStudentWork(client,{action:'activity',payload:{}},()=>active()&&version===epoch);
   await identity();if(!active()||version!==epoch)return;
   let code=result.data?.error,status=Number(result.error?.context?.status??0);
   if(result.error&&!code)try{code=(await result.error.context?.clone?.().json())?.error;}catch{}
   if(['unauthorized','student_work_forbidden','workspace_context_unavailable','account_or_session_inactive'].includes(code)||[401,403].includes(status)){invalidate();poll?.dispose();return;}
   if(result.error||code||!validActivity(result.data,role))throw result.error??Error('activity_unavailable');
   const next=result.data;failed=false;render(next);
   const increase=Object.values(next.counts??{}).reduce((sum,n)=>sum+n,0)-Object.values(snapshot?.counts??{}).reduce((sum,n)=>sum+n,0);
   const fresh=seen===null?0:Math.max(0,increase,next.items.filter(i=>!seen.has(i.eventId)).length);
   if(next.supported)$('[data-activity-status]').textContent=fresh?`${fresh}${uiText("learn.workspace.assignment-activity.mountAssignmentActivity.read.507",undefined,learnerWorkspaceTextHy)}`:'';
   seen??=new Set();for(const i of next.items)seen.add(i.eventId);
   // Bound memory to current and recently observed IDs; never persist content.
   if(seen.size>2000)seen=new Set(next.items.map(i=>i.eventId));
   snapshot=next;place();onUpdate(next);
  }catch(error){
   if(!active()||version!==epoch||!$('[data-activity-status]'))return;
   failed=true;if(role==='teacher')place();else{root.hidden=false;if(surface==='line')$('[data-activity-refresh]').hidden=false;}
   $('[data-activity-status]').textContent=rateLimitMessage(error)??(snapshot?uiText("learn.workspace.assignment-activity.mountAssignmentActivity.read.508",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.assignment-activity.mountAssignmentActivity.read.509",undefined,learnerWorkspaceTextHy));
   throw error;
  }
 }
 // Defer initial read until poll is assigned: fixture auth may fire immediately.
 poll=watchVisibleRefresh({read,isCurrent:active,interval,initial:false});
 place();
 const click=e=>{if(e.target.closest('[data-activity-refresh]'))void poll.refresh();};
 root.addEventListener('click',click);void poll.refresh();
 const controller={get snapshot(){return snapshot;},get active(){return active();},refresh:()=>poll.refresh(),setSurface(next){if(!alive||revoked||next===surface)return;surface=next;if(snapshot)render(snapshot);place();},dispose(){if(!alive)return;alive=false;onUnavailable();epoch++;poll.dispose();unsubscribe?.();root.removeEventListener('click',click);root.replaceChildren();seen=null;snapshot=null;delete root.dataset.activitySignature;delete root.dataset.activitySurface;delete root.dataset.activityFailed;if(mounts.get(root)===controller)mounts.delete(root);}};
 mounts.set(root,controller);return controller;
}
