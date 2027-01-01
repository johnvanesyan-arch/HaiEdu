import {unitName} from './unit-names.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {subjectArtwork} from './subject-visuals.mjs';
import {mountWrittenWork} from './written-work.mjs';
import {todayRequest,rememberTeacherClass} from './teacher-home-request.mjs';
import {teacherDateTime} from './teacher-dates.mjs';
export {todayRequest,rememberTeacherClass,recentTeacherClasses,clearTeacherRecent} from './teacher-home-request.mjs';
const date=teacherDateTime;
export function mountTeacherToday({root,supabase,actorId,isCurrent=()=>true,initialResponse=null,onRoute=()=>{},surface='queue',institutionalTeacher=true,onNavigate=null,embedded=false,lead=null}){
 let alive=true,ticket=0,data=null,cursor=null,writing=()=>{},selected=null,loading=false;
 const active=()=>alive&&isCurrent(),$=s=>root.querySelector(s)??lead?.querySelector(s)??null;
 const home=surface==='home';
 const legacyReview=home&&Boolean(new URLSearchParams(location.search).get('todayWork')||new URLSearchParams(location.search).get('queueAssignment'));
 const compact=home&&!legacyReview;
 const classesOnly=compact&&institutionalTeacher;
 root.classList.add('teacher-today-workspace');
 root.dataset.todaySurface=compact?'home':'queue';
 const queueUrl=(work=null,assignment=null)=>{const u=new URL('./teacher.html',location.href);u.searchParams.set('view','review');u.searchParams.set('queue','course');if(work)u.searchParams.set('todayWork',work);if(assignment)u.searchParams.set('queueAssignment',assignment);return u.pathname+u.search;};
 root.innerHTML=`${classesOnly?'':`<section class="card today-overview">
  <div class="today-heading"><h2>${compact?'Այսօր':'Ստուգման հերթ'}</h2><button type="button" class="ghost" data-today-refresh>Թարմացնել հերթը</button></div>
  <p class="today-summary" data-today-summary role="status" aria-live="polite">Հերթը բեռնվում է…</p>
  <div data-today-continue></div>
  ${compact?`<a class="today-full-queue" data-home-review data-testid="teacher-home-course-queue" href="${queueUrl()}">Ամբողջ հերթը</a>`:''}
  <div class="today-actions today-secondary-actions">
   <a href="./teacher.html?view=review&taskKind=custom">Իմ կազմած աշխատանքների ստուգում</a>
   <details class="today-scope"><summary>Ի՞նչ է ներառված այս հերթում</summary><p class="subtle">Դասընթացի գրավորներ՝ ձեր ակտիվ դասարանների գործող բաժիններում։ Ձեր կազմած աշխատանքներն ունեն առանձին ստուգման ցանկ։</p><a href="./teacher-workflows.html#review">Ստուգման ուղեցույց</a></details>
  </div>
  <p class="subtle small" data-today-time></p>
 </section>`}<section class="card today-queue${compact?' hidden':''}" tabindex="-1" aria-label="Դասընթացի գրավորները"><div class="today-heading"><h2>Դասընթացի գրավորները</h2><button type="button" class="ghost hidden" data-today-all>Բոլոր ակտիվ դասարանները</button></div><p data-today-filter class="subtle"></p><div data-today-list></div><div class="today-actions"><button type="button" class="ghost hidden" data-today-first>Սկզբից</button><button type="button" class="ghost hidden" data-today-more>Հաջորդ էջը</button></div></section><section class="today-review hidden" data-today-review tabindex="-1" aria-label="Գրավորի ստուգում"><div class="today-actions"><button type="button" class="ghost" data-today-back>Վերադառնալ հերթին</button><button type="button" class="ghost hidden" data-today-next>Հաջորդ աշխատանքը</button></div><p class="today-context" data-today-context></p><div data-today-writing></div></section><section class="today-classes"><div class="today-heading"><h2>Իմ դասարանները</h2>${classesOnly?'<div class="today-actions"><button type="button" class="ghost" data-today-refresh>Թարմացնել</button>':''}<a href="./teacher.html?view=classes" data-home-progress data-testid="teacher-home-classes">Բոլոր դասարանները</a>${classesOnly?'</div>':''}</div>${classesOnly?'<p class="subtle" data-today-summary data-testid="teacher-home-class-status" role="status" aria-live="polite">Դասարանները բեռնվում են…</p><p class="subtle small" data-today-time></p>':''}<div class="today-class-grid" data-today-cards></div><p class="subtle" data-today-cards-scope></p></section>`;
 if(embedded){root.classList.add('teacher-review-queue');$('.today-classes').hidden=true;$('.today-secondary-actions').hidden=true;$('[data-today-all]').hidden=true;}
 // Review shows this summary above its other controls while course writing waits or
 // cannot be read. An empty queue gives that place to the teacher's own waiting tasks.
 const overview=$('.today-overview');
 function place(first){
  if(!lead||!overview)return;const home=first?lead:root;if(overview.parentElement===home)return;
  const focused=overview.contains(document.activeElement)?document.activeElement:null;home.prepend(overview);focused?.focus({preventScroll:true});
 }
 if(lead){lead.replaceChildren();lead.classList.add('teacher-today-workspace');place(true);}
 const leave=()=>writing.canLeave?writing.canLeave():!writing.hasUnsaved?.()||window.confirm('Չպահպանված գնահատականը չեղարկե՞լ։');
 function route(work=null,assignment=undefined){const u=new URL(location.href);u.searchParams.set('view',home?'home':'review');if(!home)u.searchParams.set('queue','course');if(work)u.searchParams.set('todayWork',work);else u.searchParams.delete('todayWork');if(assignment!==undefined){if(assignment)u.searchParams.set('queueAssignment',assignment);else u.searchParams.delete('queueAssignment');}history.pushState({},'',u.pathname+u.search);onRoute();}
 // While one work is open, only that work is on screen; the queue returns with "Back".
 function clearReview(){writing();writing=()=>{};selected=null;delete root.dataset.todayMarking;$('[data-today-review]').classList.add('hidden');$('[data-today-writing]').replaceChildren();}
 function unknown(text,denied=false){data=null;place(true);$('[data-today-summary]').textContent=text;$('[data-today-time]').textContent='Թարմ ամփոփ տվյալները հասանելի չեն։';$('[data-today-continue]')?.replaceChildren();$('[data-today-list]').replaceChildren();$('[data-today-cards]').replaceChildren();for(const s of ['more','next','first'])$(`[data-today-${s}]`).classList.add('hidden');if(denied)clearReview();$('[data-today-all]').classList.remove('hidden');}
 const entry=r=>`<article class="today-work-row"><div><strong>${esc(r.studentName)}</strong><p>${esc(r.taskTitle)}</p><p class="subtle">${esc(r.className)} · ${esc(r.subjectName)} · ${esc(unitName(r))} · ${esc(r.schoolName)}</p><small>Ներկայացվել է՝ ${esc(date(r.submittedAt))}</small></div><button type="button" data-today-open="${esc(r.id)}" aria-label="${esc(['Բացել ստուգման համար',r.taskTitle,r.studentName].filter(Boolean).join(' · '))}">Բացել ստուգման համար</button></article>`;
 function draw(){
  const partial=!institutionalTeacher||data.coverage!=='active_writable_school_contexts';
  place(partial||data.pendingCount>0);
  $('.today-overview')?.classList.toggle('today-personal-overview',partial);
  $('[data-today-continue]')?.classList.toggle('hidden',partial);
  $('.today-secondary-actions')?.classList.toggle('hidden',partial);
  $('[data-home-review]')?.classList.toggle('hidden',partial);
  $('.today-queue').classList.toggle('hidden',compact||partial);
  $('[data-today-summary]').textContent=classesOnly?'':partial?'Այս դասարանների համար գրավորների միասնական հերթ դեռ չկա։':`${data.pendingCount} դասընթացի գրավոր է սպասում ստուգման${data.assignmentId?'՝ ընտրված դասարանում':'՝ բոլոր ակտիվ դպրոցական դասարաններում'}։`;
  $('[data-today-time]').textContent='Ստուգված է՝ '+date(data.snapshotAt);
  $('[data-today-filter]').textContent=data.assignmentId?[data.filterClass?.className,data.filterClass?.subjectName,data.filterClass?.schoolName,'ամենավաղ ներկայացվածից'].filter(Boolean).join(' · '):'Բոլոր ակտիվ դպրոցական դասարանները՝ ամենավաղ ներկայացվածից։';
  $('[data-today-all]').classList.toggle('hidden',!data.assignmentId);
  $('[data-today-list]').innerHTML=compact?'':data.queue.map(entry).join('')||'<p>Այս շրջանակում ստուգման սպասող գրավոր աշխատանք չկա։</p>';
  $('[data-today-more]').classList.toggle('hidden',!data.hasMore);$('[data-today-first]').classList.toggle('hidden',!cursor);
  if($('[data-today-continue]'))$('[data-today-continue]').innerHTML=data.queue.length?`<button type="button" data-today-open="${esc(data.queue[0].id)}">${cursor?'Բացել այս էջի առաջին աշխատանքը':'Շարունակել ստուգումը'}</button>`:'';
  $('[data-today-next]').classList.toggle('hidden',!data.queue.some(r=>r.id!==selected?.id));
  $('[data-today-cards]').innerHTML=data.cards.map(c=>{
   const u=new URL('./teacher.html',location.href);u.searchParams.set('view','class');u.searchParams.set('class',c.id);if(c.assignmentId)u.searchParams.set('assignment',c.assignmentId);
   return `<article class="card today-class-card" data-testid="teacher-home-class-card">${subjectArtwork(c.subjectCode)}<h3>${esc(c.name)}${c.subjectName?' · '+esc(c.subjectName):''}</h3><p>${esc([c.gradeNumber?c.gradeNumber+'-րդ դասարան':null,c.academicYear,c.schoolName].filter(Boolean).join(' · '))}</p><div class="today-actions"><a class="ghost button-link" data-testid="teacher-home-class-open" href="${esc(u.pathname+u.search)}">Բացել դասարանը</a>${institutionalTeacher&&c.pendingCount!==null?`<button class="ghost" type="button" data-today-filter="${esc(c.assignmentId)}">Դասընթացի գրավորներ՝ ${c.pendingCount}</button>`:''}</div></article>`;
  }).join('')||'<p>Ակտիվ դասարան դեռ չկա։ Բացեք «Իմ դասարանները»՝ ձեր հասանելի դասարանները տեսնելու համար։</p>';
  $('[data-today-cards-scope]').textContent=data.cardsPartial?`Ցուցադրվում է ${data.cards.length} դասարան՝ ${data.classCount}-ից։ Վերջին ընտրությունները վերստուգված են։`:'Վերջին ընտրությունները հասանելի են միայն այս հաշվի և այս ներդիրի համար։';
 }
 function openWork(row,navigate=false){
  if(!active()||!row||!leave())return;
  if(navigate)route(row.id);clearReview();selected=row;root.dataset.todayMarking='';$('[data-today-review]').classList.remove('hidden');
  $('[data-today-context]').textContent=[row.className,row.subjectName,unitName(row),row.schoolName,row.academicYear].filter(Boolean).join(' · ');
  rememberTeacherClass(actorId,row.classId);
  writing=mountWrittenWork({root:$('[data-today-writing]'),supabase,teacher:true,actorId,context:{assignmentId:row.assignmentId,curriculumReleaseId:row.curriculumReleaseId,unitId:row.unitId},initialWorkId:row.id,
   isCurrent:()=>active()&&selected?.id===row.id,
   onBack:()=>$('[data-today-back]').click(),
   onReviewed:()=>{if(active()&&selected?.id===row.id){cursor=null;void refresh({keepReview:true});
     // The confirmation and "Next work" are at the top; a phone would still be at the bottom.
     $('[data-today-review]').focus({preventScroll:true});$('[data-today-review]').scrollIntoView({block:'start',behavior:'auto'});}}});
  $('[data-today-next]').classList.toggle('hidden',!data?.queue.some(r=>r.id!==row.id));
  // The control that opened this work is hidden now, so focus moves with the reader.
  if(navigate)$('[data-today-review]').focus({preventScroll:true});
  $('[data-today-review]').scrollIntoView({block:'start',behavior:'auto'});
 }
 async function refresh({initial=false,keepReview=false}={}){
  const request=++ticket;loading=true;$('[data-today-refresh]').disabled=true;
  if(!keepReview)$('[data-today-summary]').textContent=classesOnly?'Դասարանները բեռնվում են…':'Հերթը բեռնվում է…';
  try{
   const body=todayRequest(actorId);if(cursor)body.cursor=cursor;
   const response=initial&&initialResponse?await initialResponse:await invokeRateAware(supabase,'get-teacher-workspace',{body});
   if(!active()||request!==ticket)return;
   let {data:next,error}=response;
   if(error||next?.error){if(rateLimitMessage(error))throw error;let code=next?.error;if(!code&&error?.context?.json){try{code=(await error.context.json()).error;}catch{}}const e=Error(code||'workspace_unavailable');e.denied=['workspace_context_unavailable','account_or_session_inactive','unauthorized'].includes(code);throw e;}
   if(next?.version!=='teacher-workspace-v1')throw Error('workspace_unavailable');
   data=next;draw();
   if(initial&&next.selectedWork)openWork(next.selectedWork);
  }catch(e){if(active()&&request===ticket)unknown((rateLimitMessage(e) ?? (classesOnly?'Դասարանները չբեռնվեցին։ Փորձեք կրկին։':e.denied?'Այս հերթը կամ աշխատանքն այլևս հասանելի չէ։ Վերադառնալու համար բացեք բոլոր ակտիվ դասարանները։':'Հերթը չբեռնվեց։ Փորձեք «Թարմացնել հերթը»։')),Boolean(e.denied));}
  finally{if(active()&&request===ticket){loading=false;$('[data-today-refresh]').disabled=false;}}
 }
 const click=e=>{
  const b=e.target.closest('button');if(!b||!active())return;
  if(b.hasAttribute('data-today-refresh')){if(!loading){cursor=null;void refresh({keepReview:Boolean(selected)});}return;}
  if(loading)return;
  if(b.dataset.todayOpen){const row=data?.queue.find(r=>r.id===b.dataset.todayOpen);if(row){if(compact&&onNavigate)onNavigate(queueUrl(row.id));else openWork(row,true);}return;}
  if(b.hasAttribute('data-today-next')){const row=data?.queue.find(r=>r.id!==selected?.id);if(row)openWork(row,true);return;}
  if(b.hasAttribute('data-today-back')){if(leave()){clearReview();route();cursor=null;void refresh();window.scrollTo({top:0,behavior:'auto'});$('.today-queue').focus({preventScroll:true});}return;}
  if(b.hasAttribute('data-today-filter')||b.hasAttribute('data-today-all')){if(!leave())return;if(compact&&onNavigate){onNavigate(queueUrl(null,b.dataset.todayFilter||null));return;}clearReview();cursor=null;route(null,b.dataset.todayFilter||null);void refresh();return;}
  if(b.hasAttribute('data-today-more')){cursor=data?.nextCursor;void refresh({keepReview:Boolean(selected)});return;}
  if(b.hasAttribute('data-today-first')){cursor=null;void refresh({keepReview:Boolean(selected)});}
 };
 root.addEventListener('click',click);lead?.addEventListener('click',click);void refresh({initial:true});
 const activity=event=>{if(event.detail?.actorId===actorId&&active()&&!loading&&!selected)void refresh();};
 window.addEventListener('haiedu-assignment-activity',activity);
 const dispose=()=>{if(!alive)return;alive=false;ticket++;writing();root.removeEventListener('click',click);lead?.removeEventListener('click',click);lead?.replaceChildren();window.removeEventListener('haiedu-assignment-activity',activity);root.replaceChildren();data=null;selected=null;};
 dispose.hasUnsaved=()=>Boolean(writing.hasUnsaved?.());dispose.canLeave=leave;return dispose;
}
