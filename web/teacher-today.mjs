import {uiText} from './interface-locale.mjs';
import {teacherHomeTextHy} from './teacher-home-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {subjectArtwork} from './subject-visuals.mjs';
import {mountWrittenWork} from './written-work.mjs';
import {todayRequest,rememberTeacherClass} from './teacher-home-request.mjs';
import {teacherDateTime} from './teacher-dates.mjs';
export {todayRequest,rememberTeacherClass,recentTeacherClasses,clearTeacherRecent} from './teacher-home-request.mjs';
const date=teacherDateTime;
export function mountTeacherToday({root,supabase,actorId,isCurrent=()=>true,initialResponse=null,onRoute=()=>{},surface='queue',institutionalTeacher=true,onNavigate=null,embedded=false}){
 let alive=true,ticket=0,data=null,cursor=null,writing=()=>{},selected=null,loading=false;
 const active=()=>alive&&isCurrent(),$=s=>root.querySelector(s);
 const home=surface==='home';
 const legacyReview=home&&Boolean(new URLSearchParams(location.search).get('todayWork')||new URLSearchParams(location.search).get('queueAssignment'));
 const compact=home&&!legacyReview;
 const classesOnly=compact&&institutionalTeacher;
 root.classList.add('teacher-today-workspace');
 root.dataset.todaySurface=compact?'home':'queue';
 const queueUrl=(work=null,assignment=null)=>{const u=new URL('./teacher.html',location.href);u.searchParams.set('view','review');u.searchParams.set('queue','course');if(work)u.searchParams.set('todayWork',work);if(assignment)u.searchParams.set('queueAssignment',assignment);return u.pathname+u.search;};
 root.innerHTML=`${classesOnly?'':`<section class="card today-overview">
  <div class="today-heading"><h2>${compact?uiText('teacherHome.teacher-today.mountTeacherToday.001', undefined, teacherHomeTextHy):uiText('teacherHome.teacher-today.mountTeacherToday.002', undefined, teacherHomeTextHy)}</h2><button type="button" class="ghost" data-today-refresh>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.003', undefined, teacherHomeTextHy))}</button></div>
  <p class="today-summary" data-today-summary role="status" aria-live="polite">${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.004', undefined, teacherHomeTextHy))}</p>
  <div data-today-continue></div>
  ${compact?`<a class="today-full-queue" data-home-review data-testid="teacher-home-course-queue" href="${queueUrl()}">${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.005', undefined, teacherHomeTextHy))}</a>`:''}
  <div class="today-actions today-secondary-actions">
   <a href="./teacher.html?view=review&taskKind=custom">${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.006', undefined, teacherHomeTextHy))}</a>
   <details class="today-scope"><summary>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.007', undefined, teacherHomeTextHy))}</summary><p class="subtle">${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.008', undefined, teacherHomeTextHy))}</p><a href="./teacher-workflows.html#review">${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.009', undefined, teacherHomeTextHy))}</a></details>
  </div>
  <p class="subtle small" data-today-time></p>
 </section>`}<section class="card today-queue${compact?' hidden':''}"><div class="today-heading"><h2>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.010', undefined, teacherHomeTextHy))}</h2><button type="button" class="ghost hidden" data-today-all>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.011', undefined, teacherHomeTextHy))}</button></div><p data-today-filter class="subtle"></p><div data-today-list></div><div class="today-actions"><button type="button" class="ghost hidden" data-today-first>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.012', undefined, teacherHomeTextHy))}</button><button type="button" class="ghost hidden" data-today-more>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.013', undefined, teacherHomeTextHy))}</button></div></section><section class="today-review hidden" data-today-review><div class="today-actions"><button type="button" class="ghost" data-today-back>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.014', undefined, teacherHomeTextHy))}</button><button type="button" class="ghost hidden" data-today-next>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.015', undefined, teacherHomeTextHy))}</button></div><p class="today-context" data-today-context></p><div data-today-writing></div></section><section class="today-classes"><div class="today-heading"><h2>${escapeCopy(uiText('teacherHome.teacher.TEACHER_VIEW_META.019', undefined, teacherHomeTextHy))}</h2>${classesOnly?`<div class="today-actions"><button type="button" class="ghost" data-today-refresh>${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.016', undefined, teacherHomeTextHy))}</button>`:''}<a href="./teacher.html?view=classes" data-home-progress data-testid="teacher-home-classes">${escapeCopy(uiText('teacherHome.teacher-today.mountTeacherToday.017', undefined, teacherHomeTextHy))}</a>${classesOnly?'</div>':''}</div>${classesOnly?`<p class="subtle" data-today-summary data-testid="teacher-home-class-status" role="status" aria-live="polite">${escapeCopy(uiText('teacherHome.teacher.loadDirectory.003', undefined, teacherHomeTextHy))}</p><p class="subtle small" data-today-time></p>`:''}<div class="today-class-grid" data-today-cards></div><p class="subtle" data-today-cards-scope></p></section>`;
 if(embedded){root.classList.add('teacher-review-queue');$('.today-classes').hidden=true;$('.today-secondary-actions').hidden=true;$('[data-today-all]').hidden=true;}
 const leave=()=>writing.canLeave?writing.canLeave():!writing.hasUnsaved?.()||window.confirm(uiText('teacherHome.teacher.allowTeacherLeave.002', undefined, teacherHomeTextHy));
 function route(work=null,assignment=undefined){const u=new URL(location.href);u.searchParams.set('view',home?'home':'review');if(!home)u.searchParams.set('queue','course');if(work)u.searchParams.set('todayWork',work);else u.searchParams.delete('todayWork');if(assignment!==undefined){if(assignment)u.searchParams.set('queueAssignment',assignment);else u.searchParams.delete('queueAssignment');}history.pushState({},'',u.pathname+u.search);onRoute();}
 function clearReview(){writing();writing=()=>{};selected=null;$('[data-today-review]').classList.add('hidden');$('[data-today-writing]').replaceChildren();}
 function unknown(text,denied=false){data=null;$('[data-today-summary]').textContent=text;$('[data-today-time]').textContent=uiText('teacherHome.teacher-today.unknown.018', undefined, teacherHomeTextHy);$('[data-today-continue]')?.replaceChildren();$('[data-today-list]').replaceChildren();$('[data-today-cards]').replaceChildren();for(const s of ['more','next','first'])$(`[data-today-${s}]`).classList.add('hidden');if(denied)clearReview();$('[data-today-all]').classList.remove('hidden');}
 const entry=r=>`<article class="today-work-row"><div><strong>${esc(r.studentName)}</strong><p>${esc(r.taskTitle)}</p><p class="subtle">${esc(r.className)} · ${esc(r.subjectName)} · ${esc(r.unitTitle)} · ${esc(r.schoolName)}</p><small>${escapeCopy(uiText('teacherHome.teacher-today.entry.019', undefined, teacherHomeTextHy))} ${esc(date(r.submittedAt))}</small></div><button type="button" data-today-open="${esc(r.id)}">${escapeCopy(uiText('teacherHome.teacher-today.entry.020', undefined, teacherHomeTextHy))}</button></article>`;
 function draw(){
  const partial=!institutionalTeacher||data.coverage!=='active_writable_school_contexts';
  $('.today-overview')?.classList.toggle('today-personal-overview',partial);
  $('[data-today-continue]')?.classList.toggle('hidden',partial);
  $('.today-secondary-actions')?.classList.toggle('hidden',partial);
  $('[data-home-review]')?.classList.toggle('hidden',partial);
  $('.today-queue').classList.toggle('hidden',compact||partial);
  $('[data-today-summary]').textContent=classesOnly?'':partial?uiText('teacherHome.teacher-today.draw.021', undefined, teacherHomeTextHy):`${data.pendingCount} ${uiText('teacherHome.teacher-today.draw.022', undefined, teacherHomeTextHy)}${data.assignmentId?uiText('teacherHome.teacher-today.draw.023', undefined, teacherHomeTextHy):uiText('teacherHome.teacher-today.draw.024', undefined, teacherHomeTextHy)}։`;
  $('[data-today-time]').textContent=uiText('teacherHome.teacher-today.draw.025', undefined, teacherHomeTextHy)+date(data.snapshotAt);
  $('[data-today-filter]').textContent=data.assignmentId?[data.filterClass?.className,data.filterClass?.subjectName,data.filterClass?.schoolName,uiText('teacherHome.teacher-today.draw.026', undefined, teacherHomeTextHy)].filter(Boolean).join(' · '):uiText('teacherHome.teacher-today.draw.027', undefined, teacherHomeTextHy);
  $('[data-today-all]').classList.toggle('hidden',!data.assignmentId);
  $('[data-today-list]').innerHTML=compact?'':data.queue.map(entry).join('')||`<p>${escapeCopy(uiText('teacherHome.teacher-today.draw.028', undefined, teacherHomeTextHy))}</p>`;
  $('[data-today-more]').classList.toggle('hidden',!data.hasMore);$('[data-today-first]').classList.toggle('hidden',!cursor);
  if($('[data-today-continue]'))$('[data-today-continue]').innerHTML=data.queue.length?`<button type="button" data-today-open="${esc(data.queue[0].id)}">${cursor?uiText('teacherHome.teacher-today.draw.029', undefined, teacherHomeTextHy):uiText('teacherHome.teacher-today.draw.030', undefined, teacherHomeTextHy)}</button>`:'';
  $('[data-today-next]').classList.toggle('hidden',!data.queue.some(r=>r.id!==selected?.id));
  $('[data-today-cards]').innerHTML=data.cards.map(c=>{
   const u=new URL('./teacher.html',location.href);u.searchParams.set('view','class');u.searchParams.set('class',c.id);if(c.assignmentId)u.searchParams.set('assignment',c.assignmentId);
   return `<article class="card today-class-card" data-testid="teacher-home-class-card">${subjectArtwork(c.subjectCode)}<h3>${esc(c.name)}${c.subjectName?' · '+esc(c.subjectName):''}</h3><p>${esc([c.gradeNumber?c.gradeNumber+uiText('teacherHome.teacher-today.draw.031', undefined, teacherHomeTextHy):null,c.academicYear,c.schoolName].filter(Boolean).join(' · '))}</p><div class="today-actions"><a class="ghost button-link" data-testid="teacher-home-class-open" href="${esc(u.pathname+u.search)}">${escapeCopy(uiText('teacherHome.teacher.createClassListButton.050', undefined, teacherHomeTextHy))}</a>${institutionalTeacher&&c.pendingCount!==null?`<button class="ghost" type="button" data-today-filter="${esc(c.assignmentId)}">${escapeCopy(uiText('teacherHome.teacher-today.draw.032', undefined, teacherHomeTextHy))} ${c.pendingCount}</button>`:''}</div></article>`;
  }).join('')||`<p>${escapeCopy(uiText('teacherHome.teacher-today.draw.033', undefined, teacherHomeTextHy))}</p>`;
  $('[data-today-cards-scope]').textContent=data.cardsPartial?uiText('teacherHome.teacher-today.draw.034', {length: String(data.cards.length), classCount: String(data.classCount)}, teacherHomeTextHy):uiText('teacherHome.teacher-today.draw.035', undefined, teacherHomeTextHy);
 }
 function openWork(row,navigate=false){
  if(!active()||!row||!leave())return;
  if(navigate)route(row.id);clearReview();selected=row;$('[data-today-review]').classList.remove('hidden');
  $('[data-today-context]').textContent=[row.className,row.subjectName,row.unitTitle,row.schoolName,row.academicYear].filter(Boolean).join(' · ');
  rememberTeacherClass(actorId,row.classId);
  writing=mountWrittenWork({root:$('[data-today-writing]'),supabase,teacher:true,actorId,context:{assignmentId:row.assignmentId,curriculumReleaseId:row.curriculumReleaseId,unitId:row.unitId},initialWorkId:row.id,
   isCurrent:()=>active()&&selected?.id===row.id,
   onBack:()=>{if(!leave())return;clearReview();route();cursor=null;void refresh();},
   onReviewed:()=>{if(active()&&selected?.id===row.id){cursor=null;void refresh({keepReview:true});}}});
  $('[data-today-next]').classList.toggle('hidden',!data?.queue.some(r=>r.id!==row.id));
  $('[data-today-review]').scrollIntoView({block:'start',behavior:'auto'});
 }
 async function refresh({initial=false,keepReview=false}={}){
  const request=++ticket;loading=true;$('[data-today-refresh]').disabled=true;
  if(!keepReview)$('[data-today-summary]').textContent=classesOnly?uiText('teacherHome.teacher.loadDirectory.003', undefined, teacherHomeTextHy):uiText('teacherHome.teacher-today.mountTeacherToday.004', undefined, teacherHomeTextHy);
  try{
   const body=todayRequest(actorId);if(cursor)body.cursor=cursor;
   const response=initial&&initialResponse?await initialResponse:await invokeRateAware(supabase,'get-teacher-workspace',{body});
   if(!active()||request!==ticket)return;
   let {data:next,error}=response;
   if(error||next?.error){if(rateLimitMessage(error))throw error;let code=next?.error;if(!code&&error?.context?.json){try{code=(await error.context.json()).error;}catch{}}const e=Error(code||'workspace_unavailable');e.denied=['workspace_context_unavailable','account_or_session_inactive','unauthorized'].includes(code);throw e;}
   if(next?.version!=='teacher-workspace-v1')throw Error('workspace_unavailable');
   data=next;draw();
   if(initial&&next.selectedWork)openWork(next.selectedWork);
  }catch(e){if(active()&&request===ticket)unknown((rateLimitMessage(e) ?? (classesOnly?uiText('teacherHome.teacher.loadDirectory.004', undefined, teacherHomeTextHy):e.denied?uiText('teacherHome.teacher-today.refresh.036', undefined, teacherHomeTextHy):uiText('teacherHome.teacher-today.refresh.037', undefined, teacherHomeTextHy))),Boolean(e.denied));}
  finally{if(active()&&request===ticket){loading=false;$('[data-today-refresh]').disabled=false;}}
 }
 const click=e=>{
  const b=e.target.closest('button');if(!b||!active())return;
  if(b.hasAttribute('data-today-refresh')){if(!loading){cursor=null;void refresh({keepReview:Boolean(selected)});}return;}
  if(loading)return;
  if(b.dataset.todayOpen){const row=data?.queue.find(r=>r.id===b.dataset.todayOpen);if(row){if(compact&&onNavigate)onNavigate(queueUrl(row.id));else openWork(row,true);}return;}
  if(b.hasAttribute('data-today-next')){const row=data?.queue.find(r=>r.id!==selected?.id);if(row)openWork(row,true);return;}
  if(b.hasAttribute('data-today-back')){if(leave()){clearReview();route();cursor=null;void refresh();}return;}
  if(b.hasAttribute('data-today-filter')||b.hasAttribute('data-today-all')){if(!leave())return;if(compact&&onNavigate){onNavigate(queueUrl(null,b.dataset.todayFilter||null));return;}clearReview();cursor=null;route(null,b.dataset.todayFilter||null);void refresh();return;}
  if(b.hasAttribute('data-today-more')){cursor=data?.nextCursor;void refresh({keepReview:Boolean(selected)});return;}
  if(b.hasAttribute('data-today-first')){cursor=null;void refresh({keepReview:Boolean(selected)});}
 };
 root.addEventListener('click',click);void refresh({initial:true});
 const activity=event=>{if(event.detail?.actorId===actorId&&active()&&!loading&&!selected)void refresh();};
 window.addEventListener('haiedu-assignment-activity',activity);
 const dispose=()=>{if(!alive)return;alive=false;ticket++;writing();root.removeEventListener('click',click);window.removeEventListener('haiedu-assignment-activity',activity);root.replaceChildren();data=null;selected=null;};
 dispose.hasUnsaved=()=>Boolean(writing.hasUnsaved?.());dispose.canLeave=leave;return dispose;
}
