import {unitName,unitOptionName} from './unit-names.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {mountWrittenWork} from './written-work.mjs';
import {mountTeacherToday} from './teacher-today.mjs';
import {rememberTeacherClass,recentTeacherClasses,lastTeacherContext,rememberTeacherContext,forgetTeacherContext} from './teacher-home-request.mjs';
const states=new Set(['submitted','changes_requested','reviewed','all']);

// Discovery only. The existing class and writing services authorize every exact
// assignment/release/unit; a menu choice never confers permission.
export function mountTeacherReview({root,lead=null,supabase,actorId,initialDirectory=null,initialClass=null,initialWorkspace=null,readDashboard=body=>invokeRateAware(supabase,"get-teacher-dashboard",{body}),isCurrent=()=>true,onRoute=()=>{},assignmentMode=false,workspaceMode=null,institutionalTeacher=true,onNavigate=()=>{}}){
 let alive=true,ticket=0,directoryTicket=0,writing=()=>{},rows=[],directory=null,chosen=null,context=null;
 const q=new URLSearchParams(location.search);
 const mode=workspaceMode||(assignmentMode?'legacy-assign':'review'),assignmentTabs=['tasks','sent','assign'].includes(mode),assigning=['assign','tasks','legacy-assign'].includes(mode),scopedOnly=mode!=='review';
 let taskKind=q.get('taskKind')==='custom'?'custom':'course',allUnits=false;
 let workKind=['course','custom','material'].includes(q.get('workKind'))?q.get('workKind'):assignmentMode?'course':null;
 let archive=q.get('source')==='archive',state=states.has(q.get('state'))?q.get('state'):'submitted';
 const active=()=>alive&&isCurrent(),$=s=>root.querySelector(s);
 const tabForMode={tasks:'drafts',sent:'sent',assign:'assign'};
 const assignmentNavigation=assignmentTabs?`<nav class="teacher-assignments-navigation" aria-label="Առաջադրանքներ"><div>${[['tasks','Սևագրեր'],['sent','Ուղարկված']].map(([key,label])=>`<button type="button" class="secondary" data-assignments-view="${key}" data-testid="teacher-assignments-${tabForMode[key]}" aria-current="${mode===key?'page':'false'}">${label}</button>`).join('')}</div><button type="button" data-assignments-view="assign" data-testid="teacher-assignments-assign" aria-current="${mode==='assign'?'page':'false'}">Հանձնարարել</button></nav>`:'';
 root.innerHTML=`${assignmentNavigation}<section class="card teacher-review-picker"><p>Ընտրեք դասարանը և բաժինը։</p><div class="teacher-review-controls"><label>Դասարանների ցանկը<select data-review-source><option value="active">Ակտիվ դասարաններ</option><option value="archive">Արխիվացված դասարաններ</option></select></label><label>Դասարան<select data-review-class disabled><option value="">Դասարանները բեռնվում են…</option></select></label><label>Բաժին<select data-review-unit disabled><option value="">Նախ ընտրեք դասարանը</option></select></label></div><p data-review-message role="status" aria-live="polite"></p><p data-review-context class="subtle"></p><div class="row"><button type="button" class="ghost hidden" data-review-more>Բեռնել հաջորդ դասարանները</button><button type="button" class="ghost hidden" data-review-retry>Փորձել նորից</button><a href="./teacher-workflows.html#review">Ստուգման ուղեցույց</a></div></section><div class="wa-actions" data-review-kind hidden><button type="button" class="secondary" data-review-course>Դասընթացի գրավորները</button><button type="button" class="secondary" data-review-custom>Իմ կազմած աշխատանքները</button></div><div data-review-writing></div>`;
 if(scopedOnly){root.querySelector('.teacher-review-picker').classList.add('teacher-writing-picker');$('[data-review-source]').closest('label').hidden=assigning;root.querySelector('.teacher-review-picker > p').textContent=mode==='sent'?'Ձեր ուղարկած աշխատանքները՝ ընտրված դասարանի և բաժնի շրջանակում։':mode==='tasks'?'Ձեր առաջադրանքների սևագրերը՝ ընտրված դասարանի և բաժնի շրջանակում։':'Ընտրեք դասարանն ու բաժինը, ապա՝ առաջադրանքի տեսակը։';const guide=root.querySelector('a[href]');guide.href='./teacher-workflows.html#assign-writing';guide.textContent='Հանձնարարելու ուղեցույց';}$('[data-review-source]').value=archive?'archive':'active';
 if(!scopedOnly)root.querySelector('.teacher-review-picker > p').textContent='Ձեր կազմած առաջադրանքների և ստուգված աշխատանքների համար ընտրեք դասարանն ու բաժինը։';
 // Review leads with the waiting work: its selectors sit behind one disclosure that
 // names the current choice and opens by itself when a choice is needed to continue.
 let filter=null;
 if(!scopedOnly){
  const picker=$('.teacher-review-picker');filter=document.createElement('details');filter.className='teacher-review-filter';filter.dataset.testid='teacher-review-filter';
  filter.innerHTML='<summary><strong>Զտիչ</strong> <span data-review-filter-state></span></summary>';
  const row=picker.querySelector(':scope > .row');
  filter.append(picker.querySelector(':scope > p'),$('.teacher-review-controls'),$('[data-review-more]'),$('[data-review-context]'),row.querySelector('a[href]'));
  picker.prepend(filter);
 }
 function filterState(){
  if(!filter)return;const unit=context&&chosen?.unitOptions?.find(u=>u.unitId===context.unitId&&u.curriculumReleaseId===context.curriculumReleaseId);
  filter.querySelector('[data-review-filter-state]').textContent=chosen?.name?[chosen.name,chosen.subjectName,allUnits?'բոլոր գործող բաժինները':unitName(unit)].filter(Boolean).join(' · '):allUnits?'Բոլոր ակտիվ դասարանները':archive?'Արխիվ · ընտրեք դասարանը':'Ընտրեք դասարանը';
 }
 function askForChoice(){filterState();if(filter&&!context&&!allUnits)filter.open=true;}
 const message=text=>{if(active())$('[data-review-message]').textContent=text;};
 const leave=()=>writing.canLeave?writing.canLeave():!writing.hasUnsaved?.()||window.confirm('Չպահպանված գնահատականը չեղարկե՞լ։');
 function clearWork(){writing();writing=()=>{};context=null;$('[data-review-writing]').replaceChildren();$('[data-review-context]').textContent='';$('[data-review-kind]').hidden=true;filterState();}
 function route(replace=false){
  const u=new URL(location.href);u.searchParams.set('view',assignmentTabs?'assignments':mode==='legacy-assign'?'assign-writing':mode);if(assignmentTabs)u.searchParams.set('tab',tabForMode[mode]);else u.searchParams.delete('tab');u.searchParams.set('source',archive?'archive':'classes');
  for(const key of ['class','assignment','release','unit','todayWork','queueAssignment','queue','taskKind','workKind','state'])u.searchParams.delete(key);
  if(chosen){u.searchParams.set('class',chosen.id);if(chosen.assignmentId)u.searchParams.set('assignment',chosen.assignmentId);}
  if(context){u.searchParams.set('release',context.curriculumReleaseId);u.searchParams.set('unit',context.unitId);}
  if(mode==='review'){
   if(allUnits){u.searchParams.set('queue','course');if(chosen?.assignmentId)u.searchParams.set('queueAssignment',chosen.assignmentId);}
   else u.searchParams.set('state',state);
   if(taskKind==='custom'&&!allUnits)u.searchParams.set('taskKind','custom');
   else u.searchParams.delete('taskSubmission');
  }else{u.searchParams.delete('taskSubmission');if(mode!=='sent'&&workKind)u.searchParams.set('workKind',workKind);}
  u.hash='';const next=u.pathname+u.search;
  if(next!==location.pathname+location.search)history[replace?'replaceState':'pushState']({},'',next);
  onRoute();
 }
 function options(){
  const select=$('[data-review-class]');
  select.innerHTML='<option value="">'+(workspaceMode==='review'&&!archive?'Բոլոր ակտիվ դասարանները':'Ընտրեք դասարանը')+'</option>'+rows.map((c,i)=>`<option value="${i}">${esc([c.name,c.subjectName,c.schoolName,c.academicYear].filter(Boolean).join(' · '))}</option>`).join('');
  const index=rows.findIndex(c=>c.id===chosen?.id&&c.assignmentId===chosen?.assignmentId);select.value=index<0?'':String(index);select.disabled=false;
  $('[data-review-more]').classList.toggle('hidden',!directory?.hasMore);filterState();
 }
 let retry=()=>{};
 // Assignments starts where the teacher left off, or on their only class. With
 // several classes and no history the teacher still chooses.
 function startingClass(){
  if(!assignmentTabs||archive||q.get('class'))return null;
  for(const id of recentTeacherClasses(actorId)){
   const matches=rows.filter(c=>c.id===id);if(!matches.length)continue;
   const last=lastTeacherContext(actorId),klass=last?.classId===id?matches.find(c=>c.assignmentId===last.assignmentId):null;
   if(klass)return {klass,selection:{assignmentId:last.assignmentId,curriculumReleaseId:last.curriculumReleaseId,unitId:last.unitId}};
   return matches.length===1?{klass:matches[0],selection:null}:null;
  }
  return rows.length===1&&!directory?.hasMore?{klass:rows[0],selection:null}:null;
 }
 async function loadDirectory({more=false,initial=false}={}){
  const request=++directoryTicket,offset=more?directory?.nextOffset??0:0;
  $('[data-review-more]').disabled=true;$('[data-review-retry]').classList.add('hidden');message('Դասարանները բեռնվում են…');
  retry=()=>loadDirectory({more,initial});
  try{
   const response=initial&&initialDirectory?.directory?.archive===archive?{data:initialDirectory}:await readDashboard({readMode:'directory',archive,offset});
   if(!active()||request!==directoryTicket)return;
   const {data,error}=response;if(error||!data?.directory||!Array.isArray(data.classes))throw (rateLimitMessage(error) ? error : (Error('directory_unavailable')));
   rows=more?[...new Map([...rows,...data.classes].map(c=>[JSON.stringify([c.id,c.assignmentId]),c])).values()]:data.classes;directory={...data.directory,nextOffset:offset+data.classes.length};options();message(rows.length?'':'Այս ցանկում հասանելի դասարան չկա։');
   if(initial&&q.get('class'))await loadClass({id:q.get('class'),assignmentId:q.get('assignment')},q.get('release')&&q.get('unit')?{assignmentId:q.get('assignment'),curriculumReleaseId:q.get('release'),unitId:q.get('unit')}:null,true);
   else if(initial&&workspaceMode==='review'&&q.get('queue')==='course'&&!archive){const queued=rows.find(c=>c.assignmentId===q.get('queueAssignment'));if(queued)await loadClass(queued,null,true,true);else if(!q.get('queueAssignment'))openAllUnits(true);else{openAllUnits(true);const option=document.createElement('option');option.value='linked';option.textContent='Հղումով ընտրված դասարան';option.disabled=true;option.selected=true;$('[data-review-class]').append(option);}}
   else if(initial){const start=startingClass();if(start){await loadClass(start.klass,start.selection,true);
    // A remembered unit may have left the course; the retry then opens the class itself.
    if(active()&&!context&&start.selection&&chosen?.id===start.klass.id){forgetTeacherContext(actorId);retry=()=>loadClass(start.klass,null,true);}}}
   if(request===directoryTicket)askForChoice();
  }catch(rateError){if(active()&&request===directoryTicket){message((rateLimitMessage(rateError) ?? ('Դասարանների ցանկը չբեռնվեց։ Փորձեք կրկին։')));$('[data-review-retry]').classList.remove('hidden');}}
  finally{if(active()&&request===directoryTicket)$('[data-review-more]').disabled=false;}
 }
 async function openQueue(klass,unit){
  allUnits=false;
  context={assignmentId:klass.assignmentId,curriculumReleaseId:unit.curriculumReleaseId,unitId:unit.unitId};
  $('[data-review-context]').textContent=[klass.name,klass.subjectName,unitName(unit),klass.schoolName,klass.academicYear].filter(Boolean).join(' · ');
  filterState();
  const request=ticket,scope=context;
  if(scopedOnly){
   try{
    const fullContext={...klass,...unit,...scope,classId:klass.id};
    const childCurrent=()=>active()&&request===ticket&&context===scope;
    let instance;
    if(mode==='legacy-assign'){
     const {mountTeacherAssignmentWorkspace}=await import('./writing-assignments.mjs');if(!childCurrent())return;
     instance=mountTeacherAssignmentWorkspace({root:$('[data-review-writing]'),client:supabase,actorId,context:fullContext,isCurrent:childCurrent});
    }else{
     const module=mode==='sent'?await import('./teacher-sent-work.mjs'):await import('./teacher-assignment-workspace.mjs');if(!childCurrent())return;
     const mount=mode==='sent'?module.mountTeacherSentWork:module.mountTeacherAssignmentArea;
     instance=mount({root:$('[data-review-writing]'),client:supabase,actorId,context:fullContext,isCurrent:childCurrent,mode,initialKind:workKind,onRoute:change=>{
      if(!childCurrent())return;
      if(change.view&&change.view!==mode){const u=new URL(location.href);u.searchParams.set('view',tabForMode[change.view]?'assignments':change.view);if(tabForMode[change.view])u.searchParams.set('tab',tabForMode[change.view]);else u.searchParams.delete('tab');for(const key of ['workKind','taskKind','taskSubmission','queue','queueAssignment','todayWork','state'])u.searchParams.delete(key);if(change.taskKind==='custom')u.searchParams.set('taskKind','custom');if(change.kind)u.searchParams.set('workKind',change.kind);onNavigate(u);return;}
      workKind=change.kind??null;route(true);
     }});
    }
    writing=()=>instance.dispose();writing.canLeave=instance.canLeave;writing.hasUnsaved=instance.hasUnsaved;
   }catch(error){if(active()&&request===ticket&&context===scope){message(rateLimitMessage(error)??'Աշխատանքային գործիքը չբեռնվեց։ Փորձեք կրկին։');$('[data-review-retry]').classList.remove('hidden');}}
   return;
  }

  $('[data-review-kind]').hidden=false;for(const b of $('[data-review-kind]').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.hasAttribute(taskKind==='custom'?'data-review-custom':'data-review-course')));
  if(taskKind==='custom'){try{const {mountTeacherTaskReview}=await import('./teacher-task-review.mjs');if(!active()||request!==ticket||context!==scope)return;const instance=mountTeacherTaskReview({root:$('[data-review-writing]'),client:supabase,actorId,context:{...klass,...unit,...scope,classId:klass.id},isCurrent:()=>active()&&request===ticket&&context===scope,initialState:state==='changes_requested'?'returned':state,onStateChange:value=>{state=value==='returned'?'changes_requested':value;route();},initialSubmissionId:new URLSearchParams(location.search).get('taskSubmission'),onSelect:id=>{const u=new URL(location.href);if(id)u.searchParams.set('taskSubmission',id);else u.searchParams.delete('taskSubmission');history.replaceState({},'',u);onRoute();}});writing=()=>instance.dispose();writing.canLeave=instance.canLeave;writing.hasUnsaved=instance.hasUnsaved;}catch(rateError){if(active()&&request===ticket){message((rateLimitMessage(rateError) ?? ('Ստուգման գործիքը չբեռնվեց։ Փորձեք կրկին։')));$('[data-review-retry]').classList.remove('hidden');}}return;}
  writing=mountWrittenWork({root:$('[data-review-writing]'),supabase,actorId,teacher:true,context:scope,initialState:state,stateButtons:true,
   isCurrent:()=>active()&&request===ticket&&context===scope,
   onStateChange:value=>{state=value;route();}});
 }
 function openAllUnits(initial=false){
  if(scopedOnly||archive||!institutionalTeacher)return;
  ticket++;clearWork();allUnits=true;taskKind='course';state='submitted';
  if(!initial)route();
  const request=ticket;writing=mountTeacherToday({root:$('[data-review-writing]'),lead,supabase,actorId,institutionalTeacher,embedded:true,initialResponse:initial?initialWorkspace:null,isCurrent:()=>active()&&request===ticket,onRoute:()=>{onRoute();}});initialWorkspace=null;
  message('');filterState();
 }
 async function loadClass(klass,selection=null,initial=false,wantAll=false){
  const request=++ticket;clearWork();allUnits=false;if(!initial){const u=new URL(location.href);u.searchParams.delete('taskSubmission');history.replaceState({},'',u);}chosen=klass;options();
  const unit=$('[data-review-unit]');unit.disabled=true;unit.innerHTML='<option value="">Բաժինները բեռնվում են…</option>';
  $('[data-review-retry]').classList.add('hidden');message('Դասարանի տվյալները բեռնվում են…');if(!initial)route();
  retry=()=>loadClass(klass,selection,initial,wantAll);
  try{
   const handoff=initial?initialClass?.({actorId,classId:klass.id,selection}):null;
   initialClass=null;
   const {data,error}=handoff?{data:handoff}:await readDashboard({readMode:'class',classId:klass.id,...(klass.assignmentId?{assignmentId:klass.assignmentId}:{}),...(selection?{selection}:{})});
   if(!active()||request!==ticket)return;
   const detail=data?.classes?.find(c=>c.id===klass.id&&(!klass.assignmentId||c.assignmentId===klass.assignmentId));
   if(error||!detail)throw (rateLimitMessage(error) ? error : (Error('class_unavailable')));
   chosen=detail;if(!rows.some(c=>c.id===detail.id&&c.assignmentId===detail.assignmentId))rows.push(detail);options();
   if(!data.institutionalTeacher||!detail.selectedUnit){unit.innerHTML='<option value="">Հասանելի բաժին չկա</option>';message('Այս դասարանի համար գրավոր աշխատանքների ստուգումը հասանելի չէ։');route(true);return;}
   unit.innerHTML=(workspaceMode==='review'&&!archive?'<option value="all">Բոլոր գործող բաժինները · սպասող գրավորներ</option>':'')+(detail.unitOptions??[]).map((u,i)=>`<option value="${i}">${esc(`${unitOptionName(u)} · Թողարկում ${u.releaseNumber}`)}</option>`).join('');
   const index=detail.unitOptions.findIndex(u=>u.unitId===detail.selectedUnit.unitId&&u.curriculumReleaseId===detail.selectedUnit.curriculumReleaseId);
   if(index<0)throw Error('unit_unavailable');unit.value=String(index);unit.disabled=detail.unitOptions.length<2&&!(workspaceMode==='review'&&!archive);
   rememberTeacherClass(actorId,detail.id);if(detail.isActive)rememberTeacherContext(actorId,{classId:detail.id,assignmentId:detail.assignmentId,curriculumReleaseId:detail.selectedUnit.curriculumReleaseId,unitId:detail.selectedUnit.unitId});message(detail.isActive?'':'Արխիվացված համատեքստում աշխատանքները հասանելի են միայն դիտման համար։');if(wantAll||initial&&q.get('queue')==='course'){unit.value='all';openAllUnits(initial);}else{void openQueue(detail,detail.selectedUnit);route(true);}
  }catch(rateError){if(active()&&request===ticket){clearWork();unit.innerHTML='<option value="">Բաժինները հասանելի չեն</option>';message((rateLimitMessage(rateError) ?? ('Դասարանը կամ ընտրված բաժինը չբեռնվեց։ Փորձեք կրկին կամ ընտրեք այլ դասարան։')));$('[data-review-retry]').classList.remove('hidden');askForChoice();}}
 }
 const change=e=>{
  if(e.target.matches('[data-review-class]')){
   if(!leave()){options();return;}const row=rows[Number(e.target.value)];
   if(e.target.value!==''&&row)void loadClass(row);
   else{ticket++;clearWork();allUnits=false;chosen=null;$('[data-review-unit]').disabled=true;$('[data-review-unit]').innerHTML='<option value="">Նախ ընտրեք դասարանը</option>';message('Ընտրեք դասարանը։');route();if(workspaceMode==='review'&&!archive)openAllUnits();}
  }else if(e.target.matches('[data-review-unit]')){
   const index=allUnits?'all':chosen?.unitOptions?.findIndex(u=>u.unitId===context?.unitId&&u.curriculumReleaseId===context?.curriculumReleaseId);
   if(!leave()){e.target.value=String(index);return;}
   if(e.target.value==='all'){openAllUnits();return;}
   const unit=chosen?.unitOptions?.[Number(e.target.value)];if(unit)void loadClass(chosen,{assignmentId:chosen.assignmentId,curriculumReleaseId:unit.curriculumReleaseId,unitId:unit.unitId});
  }else if(e.target.matches('[data-review-source]')){
   if(!leave()){e.target.value=archive?'archive':'active';return;}
   ticket++;directoryTicket++;clearWork();allUnits=false;chosen=null;rows=[];directory=null;archive=e.target.value==='archive';options();$('[data-review-class]').disabled=true;$('[data-review-unit]').disabled=true;$('[data-review-unit]').innerHTML='<option value="">Նախ ընտրեք դասարանը</option>';route();void loadDirectory();
  }
 };
 const click=e=>{const destination=e.target.closest('[data-assignments-view]');if(destination){if(!active())return;const nextMode=destination.dataset.assignmentsView;if(nextMode===mode)return;const u=new URL(location.href);u.searchParams.set('view','assignments');u.searchParams.set('tab',tabForMode[nextMode]);for(const key of ['workKind','taskKind','taskSubmission','queue','queueAssignment','todayWork','state'])u.searchParams.delete(key);onNavigate(u);return;}if(e.target.closest('[data-review-custom],[data-review-course]')){const kind=e.target.closest('[data-review-custom]')?'custom':'course';if(kind===taskKind||!context||!leave())return;writing();writing=()=>{};ticket++;taskKind=kind;const u=new URL(location.href);u.searchParams.delete('taskSubmission');history.replaceState({},'',u);void openQueue(chosen,context);route();}else if(e.target.closest('[data-review-more]'))void loadDirectory({more:true});else if(e.target.closest('[data-review-retry]'))void retry();};
 root.addEventListener('change',change);root.addEventListener('click',click);void loadDirectory({initial:true});
 const dispose=()=>{if(!alive)return;alive=false;ticket++;directoryTicket++;writing();root.removeEventListener('change',change);root.removeEventListener('click',click);root.replaceChildren();rows=[];chosen=null;context=null;};
 dispose.hasUnsaved=()=>Boolean(writing.hasUnsaved?.());dispose.canLeave=leave;return dispose;
}
