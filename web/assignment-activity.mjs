import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {teacherDateTime} from './teacher-dates.mjs';
import {watchVisibleRefresh} from './visible-refresh.mjs';

const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const sources={course:'Դասընթացի գրավոր',custom:'Իմ կազմած աշխատանք',task:'Ուսուցչից',writing:'Գրավոր առաջադրանք',material:'Նյութ'};
const labels={submission:'Ստուգման է սպասում',assigned:'Հանձնարարված է',returned:'Վերադարձված է շտկման',reviewed:'Ուսուցչի արձագանքը'};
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
export function mountAssignmentActivity({root,client,actorId,role,isCurrent=()=>true,onUpdate=()=>{},interval=30000}){
 mounts.get(root)?.dispose();
 let alive=true,revoked=false,epoch=0,snapshot=null,seen=null,unsubscribe=null,poll=null;
 const active=()=>alive&&!revoked&&root.isConnected&&isCurrent();
 const $=s=>root.querySelector(s);
 root.classList.add('assignment-activity');
 root.innerHTML=`<section class="card assignment-activity-card" data-testid="assignment-activity"><div class="assignment-activity-heading"><h2>${role==='teacher'?'Ստուգման սպասող աշխատանքներ':'Աշխատանքների նորություններ'}</h2><button type="button" class="ghost" data-activity-refresh data-testid="assignment-activity-refresh">Թարմացնել</button></div><p data-activity-counts data-testid="assignment-activity-counts"></p><p class="subtle small" data-activity-time data-testid="assignment-activity-time"></p><p data-activity-status role="status" aria-live="polite"></p><details data-activity-details><summary>Դիտել աշխատանքները</summary><div data-activity-items></div></details>${role==='teacher'?'<nav class="assignment-activity-queues" aria-label="Գրավորի ստուգում"><a data-home-review data-testid="teacher-home-course-queue" href="./teacher.html?view=review&queue=course">Դասընթացի գրավորները</a><a data-testid="teacher-home-custom-queue" href="./teacher.html?view=review&taskKind=custom">Իմ կազմած աշխատանքների ստուգում</a></nav>':''}</section>`;
 function invalidate(){if(!alive)return;revoked=true;epoch++;snapshot=null;seen=null;root.replaceChildren();poll?.dispose();unsubscribe?.();}
 const auth=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId){invalidate();poll?.dispose();}});
 unsubscribe=()=>auth.data.subscription.unsubscribe();
 if(revoked)unsubscribe();
 async function identity(){const {data,error}=await client.auth.getSession();if(!active()||error||data?.session?.user?.id!==actorId){invalidate();throw Error('stale');}}
 function render(data){
  if(!data.supported){root.hidden=true;return;}
  // Keep a now-empty card visible while its reader still has keyboard focus.
  // The next unfocused refresh may hide it without removing the focus target.
  root.hidden=role==='student'&&data.items.length===0&&data.counts.todo===0&&data.counts.feedback===0&&data.countsComplete!==false&&!root.contains(document.activeElement);
  const plus=data.countsComplete===false?'+':'';
  $('[data-activity-counts]').textContent=role==='teacher'?`${data.counts.course+data.counts.custom}${plus} աշխատանք է սպասում ստուգման · դասընթացի գրավորներ՝ ${data.counts.course}${plus} · ձեր կազմած աշխատանքներ՝ ${data.counts.custom}${plus}`:`Կատարելու՝ ${data.counts.todo}${plus} · ուսուցչի արձագանքը՝ ${data.counts.feedback}${plus}`;
  $('[data-activity-time]').textContent='Ստուգված է՝ '+teacherDateTime(data.snapshotAt);
  const signature=JSON.stringify(data.items);
  // Do not rebuild links while the reader is navigating the same results.
  if(root.dataset.activitySignature!==signature){
   const focused=$('[data-activity-items]')?.contains(document.activeElement)?{eventId:document.activeElement.dataset.activityEvent,href:document.activeElement.getAttribute('href')}:null;
   $('[data-activity-items]').innerHTML=data.items.map(item=>`<article class="assignment-activity-item"><p class="subtle">${esc(sources[item.source])} · ${esc(labels[item.kind])}</p><a data-activity-event="${esc(item.eventId)}" href="${esc(activityHref(item,role))}">${esc(item.title)}</a><p>${esc([item.studentName,item.teacherName,item.className,item.subjectName,item.unitTitle,item.schoolName].filter(Boolean).join(' · '))}</p><small>${esc(teacherDateTime(item.at))}</small></article>`).join('')||'<p>Այս պահին գործողություն պահանջող աշխատանք չկա։</p>';
   if(!data.complete)$('[data-activity-items]').insertAdjacentHTML('beforeend',`<p class="subtle">Ցուցադրված է ցանկի մի մասը։</p><a href="${role==='teacher'?'./teacher.html?view=review':'./index.html?view=work'}">${role==='teacher'?'Բացել ստուգումը':'Իմ աշխատանքները'}</a>`);
   if(focused){const target=[...$('[data-activity-items]').querySelectorAll('a')].find(e=>focused.eventId?e.dataset.activityEvent===focused.eventId:e.getAttribute('href')===focused.href);if(target)target.focus();else $('[data-activity-details] summary').focus();}
   root.dataset.activitySignature=signature;
  }
 }
 async function read(){
  if(!active())return;const version=epoch;
  try{
   await identity();if(!active()||version!==epoch)return;
   const result=await invokeRateAware(client,role==='teacher'?'get-teacher-workspace':'get-student-work',{body:role==='teacher'?{activity:true}:{action:'activity',payload:{}}});
   await identity();if(!active()||version!==epoch)return;
   let code=result.data?.error,status=Number(result.error?.context?.status??0);
   if(result.error&&!code)try{code=(await result.error.context?.clone?.().json())?.error;}catch{}
   if(['unauthorized','student_work_forbidden','workspace_context_unavailable','account_or_session_inactive'].includes(code)||[401,403].includes(status)){invalidate();poll?.dispose();return;}
   if(result.error||code||!validActivity(result.data,role))throw result.error??Error('activity_unavailable');
   const next=result.data;render(next);
   const increase=Object.values(next.counts??{}).reduce((sum,n)=>sum+n,0)-Object.values(snapshot?.counts??{}).reduce((sum,n)=>sum+n,0);
   const fresh=seen===null?0:Math.max(0,increase,next.items.filter(i=>!seen.has(i.eventId)).length);
   if(next.supported)$('[data-activity-status]').textContent=fresh?`${fresh} նոր փոփոխություն աշխատանքներում։`:'';
   seen??=new Set();for(const i of next.items)seen.add(i.eventId);
   // Bound memory to current and recently observed IDs; never persist content.
   if(seen.size>2000)seen=new Set(next.items.map(i=>i.eventId));
   snapshot=next;onUpdate(next);
  }catch(error){
   if(!active()||version!==epoch||!$('[data-activity-status]'))return;
   root.hidden=false;
   $('[data-activity-status]').textContent=rateLimitMessage(error)??(snapshot?'Չհաջողվեց թարմացնել։ Ցուցադրվում են վերջին բեռնված տվյալները։':'Չհաջողվեց բեռնել աշխատանքների ամփոփումը։ Փորձեք «Թարմացնել»։');
   throw error;
  }
 }
 // Defer initial read until poll is assigned: fixture auth may fire immediately.
 poll=watchVisibleRefresh({read,isCurrent:active,interval,initial:false});
 const click=e=>{if(e.target.closest('[data-activity-refresh]'))void poll.refresh();};
 root.addEventListener('click',click);void poll.refresh();
 const controller={get snapshot(){return snapshot;},get active(){return active();},refresh:()=>poll.refresh(),dispose(){if(!alive)return;alive=false;epoch++;poll.dispose();unsubscribe?.();root.removeEventListener('click',click);root.replaceChildren();seen=null;snapshot=null;delete root.dataset.activitySignature;if(mounts.get(root)===controller)mounts.delete(root);}};
 mounts.set(root,controller);return controller;
}
