import {unitName} from './unit-names.mjs';
import {recipientNames} from './recipient-names.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
import {invokeRateAware,rateLimitMessage,isRateBudgetRefusal} from './rate-budget-feedback.mjs';
import {isSafeHttpsUrl} from './text-safety.mjs';
import {studentAssignmentCard,previewExplanation,materialAssignmentExplanation} from './resource-learner-view.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {studentIcon} from './student-visuals.mjs';
import {teacherDate,teacherDateTime} from './teacher-dates.mjs';
const errors={
 assignment_forbidden:uiText("learn.workspace.resource-assignments._top_.548",undefined,learnerWorkspaceTextHy),
 assignment_unavailable:uiText("learn.workspace.resource-assignments._top_.549",undefined,learnerWorkspaceTextHy),
 assignment_preview_stale:'Նյութը կամ աշակերտների ցանկը փոխվել է։ Ստուգեք թարմացված նախադիտումը։',
 assignment_conflict:'Գործողության տվյալները փոխվել են։ Ստուգեք ուղարկված առաջադրանքները։',
 assignment_recipients_invalid:'Ընտրեք այս դասարանի առնվազն մեկ ակտիվ աշակերտի։',
 assignment_recipient_limit:'Մեկ առաջադրանքը կարող է ունենալ մինչև 500 ստացող։',
 assignment_reason_required:'Նշեք չեղարկման պատճառը։',
 assignment_request_invalid:uiText("learn.workspace.resource-assignments._top_.673",undefined,learnerWorkspaceTextHy),
 assignment_storage_unavailable:uiText("learn.workspace.resource-assignments._top_.550",undefined,learnerWorkspaceTextHy),
 assignment_file_invalid:uiText("learn.workspace.resource-assignments._top_.551",undefined,learnerWorkspaceTextHy),
};
const errorText=e=>rateLimitMessage(e)||ownErrorLabel(errors,e.message)||uiText("learn.workspace.resource-assignments.errorText.552",undefined,learnerWorkspaceTextHy);
const scopeText=c=>[c.subjectNameHy??c.subjectName,c.gradeLabelHy,unitName(c),c.className,c.schoolName,c.academicYearLabel].filter(Boolean).join(' · ');
const exactContext=c=>Object.fromEntries(['assignmentId','enrollmentId','curriculumReleaseId','unitId'].filter(k=>c?.[k]).map(k=>[k,c[k]]));
function lifetime(root,client,{actorId=null,isCurrent=()=>true}={}){
 let disposed=false,invalidated=false,epoch=0,actor=actorId,events=0;
 const urls=new Set();
 const valid=e=>!disposed&&!invalidated&&epoch===e&&root.isConnected&&isCurrent();
 const invalidate=()=>{invalidated=true;epoch++;root.removeAttribute('aria-busy');root.innerHTML=`<p role="status">${uiText("learn.workspace.resource-assignments.lifetime.invalidate.553",undefined,learnerWorkspaceTextHy)}</p>`;for(const url of urls)URL.revokeObjectURL(url);urls.clear();};
 const subscription=client.auth.onAuthStateChange((event,s)=>{
  if(disposed||!isCurrent())return;
  events++;const next=s?.user?.id??null;
  if(actor===null&&!invalidated&&event==='INITIAL_SESSION'){actor=next;return;}
  if(next===actor&&event!=='SIGNED_OUT')return;
  actor=next;invalidate();
 });
 const initialEvents=events;
 const ready=client.auth.getSession().then(r=>{if(!valid(epoch))return false;const next=r.data.session?.user?.id??null;if(actorId&&next!==actorId){invalidate();return false;}if(initialEvents===events)actor=next;return Boolean(actor);});
 async function identity(e){if(!valid(e))throw Error('assignment_stale');if(actorId){const session=await client.auth.getSession();if(!valid(e))throw Error('assignment_stale');if(session.data?.session?.user?.id!==actorId){invalidate();throw Error('assignment_stale');}}}
 async function invoke(action,payload={},context={}){
  const e=epoch;await identity(e);const {data,error}=await invokeRateAware(client,'manage-resource-assignments',{body:{action,context:exactContext(context),payload}});
  await identity(e);
  if(error){if(rateLimitMessage(error))throw error;let code=data?.error;try{code||=(await error.context?.json())?.error;}catch{}throw Error(code||error.message);}
  return data;
 }
 async function open(assignment,message){
  const data=await invoke('open',{id:assignment.id},assignment.context);
  if(data instanceof Blob){
   const url=URL.createObjectURL(data);urls.add(url);const a=document.createElement('a');a.href=url;a.download='haiedu-assignment-'+assignment.id+'.pdf';a.click();
   setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},1000);message(uiText("learn.workspace.resource-assignments.lifetime.open.554",undefined,learnerWorkspaceTextHy));return;
  }
  if(!isSafeHttpsUrl(data.url))throw Error('assignment_unavailable');const u=new URL(data.url);
  root.querySelectorAll('dialog').forEach(d=>d.remove());
  const dialog=document.createElement('dialog');dialog.className='assignment-dialog';
  const scope=scopeText(assignment),title=assignment.material?.definition?.title;
  dialog.innerHTML=`<h3 tabindex="-1" autofocus>${uiText("learn.workspace.resource-assignments.lifetime.open.555",undefined,learnerWorkspaceTextHy)}</h3>`+(title?'<p data-assignment-dialog-title><strong>'+esc(title)+'</strong></p>':'')+(scope?'<p class="assignment-context" data-assignment-dialog-context>'+esc(scope)+'</p>':'')+(assignment.teacherName?'<p class="assignment-meta" data-assignment-dialog-teacher>'+esc(assignment.teacherName)+'</p>':'')+'<p data-assignment-dialog-explanation>'+esc(materialAssignmentExplanation)+`</p><p>${uiText("learn.workspace.resource-assignments.lifetime.open.556",undefined,learnerWorkspaceTextHy)}<strong>`+esc(u.hostname)+'</strong></p><a class="button-link" target="_blank" rel="noopener noreferrer" href="'+esc(u.href)+`">${uiText("learn.workspace.resource-assignments.lifetime.open.557",undefined,learnerWorkspaceTextHy)}</a><button type="button" data-assignment-dialog-close>${uiText("learn.workspace.resource-assignments.lifetime.open.558",undefined,learnerWorkspaceTextHy)}</button>`;
  dialog.querySelector('button').addEventListener('click',()=>dialog.remove());root.append(dialog);dialog.showModal();
 }
 return {ready,invoke,open,current:()=>valid(epoch),dispose(){disposed=true;epoch++;subscription.data.subscription.unsubscribe();for(const u of urls)URL.revokeObjectURL(u);urls.clear();root.querySelectorAll('dialog').forEach(d=>d.remove());root.removeAttribute('aria-busy');root.replaceChildren();}};
}
function assignmentCard(a,teacher=false,work=false){if(!teacher)return studentAssignmentCard(a,{work});
 const m=a.material,d=m.definition;
 return '<article class="assignment-card"><div class="assignment-card-icon" aria-hidden="true">'+studentIcon(d.format==='pdf'?'work':'courses')+'</div><div class="assignment-card-copy"><p class="assignment-context">'+esc(scopeText(a))+'</p><h4 lang="'+esc(d.locale)+'">'+esc(d.title)+'</h4><p class="assignment-meta">v'+m.version+' · '+(teacherDate(a.assignedAt)??'—')+(teacher?' · Ստացողներ՝ '+a.recipientCount:a.teacherName?' · '+esc(a.teacherName):'')+'</p>'+(a.instructions?'<p class="assignment-instructions">'+esc(a.instructions)+'</p>':'')+'<p class="assignment-status">'+(a.status==='canceled'?'Չեղարկված է':a.available?(teacher?'Ուղարկված է':'Հանձնարարված է'):'Նյութը հասանելի չէ')+'</p>'+(a.cancelReason?'<p>'+esc(a.cancelReason)+'</p>':'')+'</div><div class="assignment-card-actions">'+(teacher?'<button type="button" class="ghost" data-assignment-inspect="'+esc(a.id)+'">Ստացողներ և պատմություն</button>':a.available?'<button type="button" data-assignment-open="'+esc(a.id)+'">'+(d.format==='pdf'?'Ներբեռնել PDF':'Բացել նյութը')+'</button>':'')+'</div></article>';
}
// My work list: open or download one assigned material exactly as the inbox button does.
export function createStudentMaterialOpener(root,client){
 const life=lifetime(root,client);
 return {ready:life.ready,message:errorText,open:(assignment,message)=>life.open(assignment,message),dispose:()=>life.dispose()};
}
export function mountStudentResourceAssignments({root,client,hubRefresh=false,onRender=()=>{}}){
 const life=lifetime(root,client);let generation=0,busy=false,rows=[],offset=0,state='current';
 root.classList.add('resource-assignment-workspace');
 root.innerHTML=`<section aria-labelledby="assignedMaterialsTitle"><div class="assignment-heading"><div><h3 id="assignedMaterialsTitle">${uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.559",undefined,learnerWorkspaceTextHy)}</h3></div>`+(hubRefresh?'':`<button type="button" class="ghost" data-assignment-refresh>${uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.560",undefined,learnerWorkspaceTextHy)}</button>`)+`</div><p data-assignment-message role="status" aria-live="polite"></p><div data-assignment-list data-work-list></div><button type="button" class="ghost" data-assignment-more hidden>${uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.561",undefined,learnerWorkspaceTextHy)}</button><details data-assignment-history><summary>${uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.562",undefined,learnerWorkspaceTextHy)}</summary><p>${uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.563",undefined,learnerWorkspaceTextHy)}</p></details></section>`;
 const $=q=>root.querySelector(q);
 const message=(t,bad=false)=>{const m=$('[data-assignment-message]');if(m){m.textContent=t;m.classList.toggle('bad',bad);}};
 async function load(more=false){
  const token=++generation;if(!more){rows=[];offset=0;}
  busy=true;root.setAttribute('aria-busy','true');message(uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.load.564",undefined,learnerWorkspaceTextHy));
  try{
   const data=await life.invoke('inbox',{offset,state});
   if(!life.current()||token!==generation)return;
   rows=more?[...rows,...data.assignments]:data.assignments;offset=data.nextOffset;
   $('[data-assignment-list]').innerHTML=rows.map(a=>assignmentCard(a,false,state!=='history')).join('')||'<div class="assignment-empty"><p>'+(state==='history'?uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.load.565",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.load.566",undefined,learnerWorkspaceTextHy))+'</p></div>';
   $('[data-assignment-more]').hidden=!data.hasMore;message('');onRender({hasMore:data.hasMore,partial:state==='history'});
  }catch(e){if(life.current()&&token===generation&&e.message!=='assignment_stale'){message((rateLimitMessage(e) ?? (errorText(e))),true);if(!more)$('[data-assignment-list]').innerHTML=`<button type="button" class="ghost" data-assignment-refresh>${uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.load.567",undefined,learnerWorkspaceTextHy)}</button>`;onRender({partial:true});}}
  finally{if(life.current()&&token===generation){busy=false;root.removeAttribute('aria-busy');}}
 }
 const click=e=>{
  if(e.target.closest('[data-assignment-refresh]'))void load();
  if(e.target.closest('[data-assignment-more]')&&!busy)void load(true);
  const b=e.target.closest('[data-assignment-open]');if(!b||busy)return;
  const a=rows.find(x=>x.id===b.dataset.assignmentOpen);if(!a)return;
  busy=true;b.disabled=true;void life.open(a,message).catch(err=>{if(err.message!=='assignment_stale'&&life.current())message(errorText(err),true);}).finally(()=>{busy=false;if(b.isConnected)b.disabled=false;});
 };
 const toggle=e=>{if(e.target.matches('[data-assignment-history]')){state=e.target.open?'history':'current';void load();}};
 root.addEventListener('click',click);root.addEventListener('toggle',toggle,true);
 life.ready.then(ok=>{if(ok&&life.current())void load();else if(life.current())message(uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.568",undefined,learnerWorkspaceTextHy));}).catch(()=>message(uiText("learn.workspace.resource-assignments.mountStudentResourceAssignments.569",undefined,learnerWorkspaceTextHy),true));
 return {refresh(){if(!busy&&life.current())void load();},dispose(){generation++;root.removeEventListener('click',click);root.removeEventListener('toggle',toggle,true);life.dispose();}};
}
export function mountTeacherResourceAssignments({root,client,context,materialId=null,initialAssignmentId=null,actorId=null,isCurrent=()=>true,onClose=()=>{}}){
 const life=lifetime(root,client,{actorId,isCurrent});let generation=0,busy=false,preview=null,mode='class',selected=new Set(),offset=0,search='',timer=null,pending=null,pendingCancel=null,listRows=[],listOffset=0,listState='current',currentReceipt=null,previewNotice='';
 const names=recipientNames();
 const ctx=exactContext(context),$=q=>root.querySelector(q);
 root.classList.add('resource-assignment-workspace');root.hidden=false;
 root.innerHTML='<section class="card assignment-teacher-panel"><div class="assignment-heading"><div><h3 tabindex="-1" data-assignment-title>Ուղարկել առաջադրանք</h3><p class="assignment-context">'+esc(scopeText(context))+'</p></div><div class="row"><button type="button" class="ghost" data-assignment-history-list>Ուղարկված առաջադրանքները</button><button type="button" class="ghost" data-assignment-close>Վերադառնալ նյութերին</button></div></div><p data-assignment-message role="status" aria-live="polite"></p><div data-assignment-body></div></section>';
 if(initialAssignmentId)$('[data-assignment-close]').textContent='Վերադառնալ ցանկին';
 const message=(t,bad=false)=>{const m=$('[data-assignment-message]');if(m){m.textContent=t;m.classList.toggle('bad',bad);}};
 const locked=()=>busy||Boolean(pending)||Boolean(pendingCancel);
 const hasUnsaved=()=>Boolean(pending||pendingCancel)||Boolean($('[data-assignment-compose]')&&(mode!=='class'||selected.size||$('[data-assignment-instructions]')?.value.trim()))||Boolean($('[data-assignment-cancel-reason]')?.value.trim());
 const canLeave=()=>{
  if(!life.current())return true;
  if(locked()){message('Սպասեք ուղարկման կամ չեղարկման հաստատմանը։');return false;}
  if(!hasUnsaved())return true;
  const reason=$('[data-assignment-cancel-reason]');
  if(!window.confirm(reason?.value.trim()?'Չպահպանված չեղարկման պատճառը կկորչի։ Շարունակե՞լ։':'Չպահպանված հրահանգն ու ստացողների ընտրությունը կկորչեն։ Շարունակե՞լ։'))return false;
  // A parent router/sign-out can check again during this same exit. The
  // accepted discard must clear the actual draft so it asks only once.
  mode='class';selected.clear();if(reason)reason.value='';
  if($('[data-assignment-compose]')&&preview)drawCompose('');
  return true;
 };
 const title=text=>{const h=$('[data-assignment-title]');if(h)h.textContent=text;};
 function lockControls(){
  for(const el of root.querySelectorAll('[data-assignment-history-list],[data-assignment-close],[data-assignment-compose-again]'))el.disabled=locked();
  for(const el of root.querySelectorAll('[data-assignment-cancel],[data-assignment-cancel-reason]'))el.disabled=locked();
  for(const el of root.querySelectorAll('[data-assignment-compose] input,[data-assignment-compose] textarea,[data-assignment-compose] button'))el.disabled=locked()||(el.hasAttribute('data-recipient')&&mode!=='selected');
  const send=$('[data-assignment-send]');if(send)send.disabled=locked()||!preview||!(mode==='class'?preview.total:selected.size);
  const retry=$('[data-assignment-retry-send]');if(retry){retry.hidden=!pending;retry.disabled=busy;}
  const retryCancel=$('[data-assignment-retry-cancel]');if(retryCancel){retryCancel.hidden=!pendingCancel;retryCancel.disabled=busy;}
  if(busy)root.setAttribute('aria-busy','true');else root.removeAttribute('aria-busy');
 }
 function drawCompose(instructions=''){
  title('Ընտրել ստացողներին և ուղարկել');
  const m=preview.material;
  $('[data-assignment-body]').innerHTML='<div data-assignment-compose><p class="assignment-context">Քայլ 2․ ընտրեք ստացողներին և հաստատեք ուղարկումը։</p><h4 lang="'+esc(m.definition.locale)+'">'+esc(m.definition.title)+' · v'+m.version+'</h4><p class="assignment-audience">Առաջադրանքը կտեսնեն ընտրված ստացողները։ Հրապարակված նյութը շարունակում է հասանելի մնալ '+(m.provider==='teacher'?'դասարանի բոլոր իրավասու աշակերտներին':'այս ծրագրի և բաժնի բոլոր իրավասու աշակերտներին')+' «Նյութերի գրադարան» բաժնում։</p><fieldset><legend>Ստացողները</legend><label class="assignment-choice"><input type="radio" name="assignmentAudience" value="class"'+(mode==='class'?' checked':'')+'>Ամբողջ դասարանը՝ '+preview.total+' աշակերտ</label><label class="assignment-choice"><input type="radio" name="assignmentAudience" value="selected"'+(mode==='selected'?' checked':'')+'>Ընտրված աշակերտները</label></fieldset><div data-recipient-picker hidden><label>Գտնել աշակերտ<input type="search" data-recipient-search maxlength="120" placeholder="Անուն"></label><div data-recipient-list></div><button type="button" class="ghost" data-recipient-more hidden>Բեռնել ավելին</button></div><label>Հրահանգ աշակերտներին (ըստ ցանկության)<textarea data-assignment-instructions maxlength="2000" rows="3">'+esc(instructions)+'</textarea></label><p data-recipient-summary aria-live="polite"></p><p class="recipient-names" data-testid="recipient-names" hidden></p><details data-assignment-student-preview><summary>Նախադիտում․ ինչ կտեսնի աշակերտը</summary><p>'+esc(previewExplanation)+'</p><p>Ուսուցչի անունը և ուղարկման ամսաթիվը կավելանան ուղարկելուց հետո։</p><div data-assignment-student-card></div></details><p class="assignment-meta">Ստացողների ցանկը պահպանվում է ուղարկման պահին։ Ավելի ուշ միացած աշակերտի համար ուղարկեք նոր առաջադրանք։</p><button type="button" data-assignment-send>Ուղարկել առաջադրանքը</button></div><button type="button" data-assignment-retry-send hidden>Կրկնել նույն ուղարկումը</button>';
  drawRoster(preview.roster);summary();drawStudentPreview();lockControls();
 }
 function drawStudentPreview(){
  const target=$('[data-assignment-student-card]');if(!target||!preview)return;
  target.innerHTML=studentAssignmentCard({subjectName:context.subjectNameHy,unitId:context.unitId,unitTitle:context.unitTitleHy,className:context.className,schoolName:context.schoolName,material:preview.material,instructions:$('[data-assignment-instructions]').value.trim(),available:true},{preview:true});
 }
 function drawRoster(roster,more=false){
  const list=$('[data-recipient-list]');if(!list)return;
  const html=roster.map(r=>'<label class="assignment-choice"><input type="checkbox" data-recipient="'+esc(r.enrollmentId)+'"'+(selected.has(r.enrollmentId)?' checked':'')+(mode==='class'?' disabled':'')+'>'+esc(r.studentName)+'</label>').join('');
  if(more)list.insertAdjacentHTML('beforeend',html);else list.innerHTML=html||'<p>Ոչ մի աշակերտ չի համապատասխանում որոնմանը։</p>';
  $('[data-recipient-more]').hidden=!preview.hasMore;
 }
 function summary(){const s=$('[data-recipient-summary]'),count=mode==='class'?preview?.total??0:selected.size;if(s)s.textContent=(mode==='class'?'Ամբողջ դասարանը':'Ընտրված աշակերտները')+' · '+count+' ստացող'+(mode==='selected'&&!count?'։ Նշեք առնվազն մեկ աշակերտի։':'');names.show($('[data-testid="recipient-names"]'),selected,mode==='selected');const picker=$('[data-recipient-picker]');if(picker)picker.hidden=mode!=='selected';lockControls();}
 async function loadPreview(more=false,reset=false){
  if(!materialId||busy||pending)return;const token=++generation;message('Ստացողների ցանկը բեռնվում է…');
  try{
   const data=await life.invoke('preview',{materialId,offset:more?offset:0,search},ctx);
   if(!life.current()||token!==generation)return;
   const changed=preview&&data.rosterFingerprint!==preview.rosterFingerprint;
   if(changed||reset)selected.clear();
   const first=!preview||reset||changed;preview=data;names.add(data.roster);offset=data.nextOffset;
   if(first)drawCompose($('[data-assignment-instructions]')?.value??'');else{drawRoster(data.roster,more);summary();}
   message(previewNotice||(changed?'Աշակերտների ցանկը փոխվել է։ Ստուգեք ստացողներին։':''));lockControls();
  }catch(e){if(life.current()&&token===generation&&e.message!=='assignment_stale'){message((rateLimitMessage(e) ?? (errorText(e))),true);if(!preview)$('[data-assignment-body]').innerHTML='<button type="button" data-assignment-preview-retry>Փորձել նորից</button>';}}
 }
 function drawReceipt(data){
  if(!data?.assignment||['assignmentId','curriculumReleaseId','unitId'].some(k=>data.assignment.context?.[k]!==ctx[k]))throw Error('assignment_unavailable');
  title('Ուղարկման հաստատում');
  currentReceipt=data.assignment;
  const a=data.assignment;
  $('[data-assignment-body]').innerHTML='<section class="assignment-receipt"><p class="assignment-context">Քայլ 3․ ուղարկման արդյունքը</p><h4>'+(a.status==='canceled'?'Առաջադրանքը չեղարկված է':'Առաջադրանքն ուղարկված է')+'</h4><p data-assignment-next>'+ (a.status==='canceled'?'Այս առաջադրանքն այլևս չի ցուցադրվում որպես ընթացիկ աշխատանք։ Նյութը մնում է գրադարանում։':'Ընտրված աշակերտները կարող են այն բացել «Իմ աշխատանքները» → «Ուսուցչի առաջադրանքները» բաժնում։')+'</p><p lang="'+esc(a.material.definition.locale)+'">'+esc(a.material.definition.title)+' · v'+a.material.version+'</p><p>Ստացողներ՝ '+a.recipientCount+'</p><p class="assignment-meta">Հաստատման համար՝ <span class="assignment-receipt-id">'+esc(a.id)+'</span></p><p>'+(teacherDateTime(a.assignedAt)??'—')+'</p>'+(data.recipients?'<details open><summary>Ստացողների ցանկը</summary><ul>'+data.recipients.map(r=>'<li>'+esc(r.studentName)+'</li>').join('')+'</ul>'+(data.recipients.length<a.recipientCount?'<p>Որոշ հաշիվներ կամ անդամակցություններ այլևս գրանցված չեն։ Սկզբնական ստացողների քանակը պահպանված է։</p>':'')+'</details>':'<button type="button" class="ghost" data-assignment-inspect="'+esc(a.id)+'">Ստուգել ստացողների ցանկը</button>')+(a.status==='assigned'&&!data.readOnly?'<details class="assignment-cancel"><summary>Չեղարկել առաջադրանքը</summary><label>Չեղարկման պատճառ<textarea data-assignment-cancel-reason maxlength="1000" rows="2"></textarea></label><button type="button" class="ghost" data-assignment-cancel>Չեղարկել</button></details>':'')+(data.events?'<details><summary>Գործողությունների պատմություն</summary><ul>'+data.events.map(e=>'<li>'+(e.event==='assigned'?'Ուղարկված է':'Չեղարկված է')+' · '+(teacherDateTime(e.at)??'—')+(e.detail.reason?' · '+esc(e.detail.reason):'')+'</li>').join('')+'</ul></details>':'')+'</section>';
 }
 async function inspect(id){
  const token=++generation;busy=true;message('Հաստատումը բեռնվում է…');lockControls();
  try{const data=await life.invoke('get',{id},ctx);if(life.current()&&token===generation){if(data?.assignment?.id!==id)throw Error('assignment_unavailable');drawReceipt(data);message('');}}
  catch(e){if(life.current()&&token===generation&&e.message!=='assignment_stale')message((rateLimitMessage(e) ?? (errorText(e))),true);}
  finally{if(life.current()&&token===generation){busy=false;lockControls();}}
 }
 async function send(){
  if(busy||!preview)return;
  if(!pending)pending={materialId,fingerprint:preview.material.fingerprint,requestId:crypto.randomUUID(),rosterFingerprint:preview.rosterFingerprint,mode,enrollmentIds:mode==='selected'?[...selected].sort():[],instructions:$('[data-assignment-instructions]').value.trim()};
  busy=true;++generation;lockControls();message('Առաջադրանքն ուղարկվում է…');
  try{
   const data=await life.invoke('assign',pending,ctx);
   if(!life.current())return;drawReceipt(data);pending=null;message('Պահպանված է։ Առաջադրանքը հասանելի է ստացողների «Իմ աշխատանքները» բաժնում։');
  }catch(e){
   if(e.message==='assignment_stale'||!life.current())return;
   if(['assignment_preview_stale','assignment_recipients_invalid'].includes(e.message)){pending=null;preview=null;selected.clear();previewNotice=errorText(e);message((rateLimitMessage(e) ?? (previewNotice)),true);}
   else if(ownErrorLabel(errors,e.message)!==undefined||isRateBudgetRefusal(e)){pending=null;message((rateLimitMessage(e) ?? (errorText(e))),true);}
   else message((rateLimitMessage(e) ?? ('Ուղարկման հաստատումը չի ստացվել։ Կրկնեք նույն ուղարկումը՝ կրկնօրինակ չստեղծելու համար։')),true);
  }finally{
   if(life.current()){busy=false;lockControls();if(!preview&&!pending)void loadPreview(false,true);}
  }
 }
 async function loadList(more=false){
  if(!more&&!canLeave())return;
  if(locked()){message('Նախ ավարտեք ընթացիկ ուղարկումը։');return;}
  const token=++generation;busy=true;title('Ուղարկված առաջադրանքները');message('Ուղարկված առաջադրանքները բեռնվում են…');lockControls();
  if(!more){listRows=[];listOffset=0;}
  try{
   const data=await life.invoke('list',{offset:listOffset,state:listState},ctx);if(!life.current()||token!==generation)return;
   listRows=more?[...listRows,...data.assignments]:data.assignments;listOffset=data.nextOffset;
   $('[data-assignment-body]').innerHTML=(materialId?'<button type="button" class="ghost" data-assignment-compose-again>Ընտրել ստացողներին նոր առաջադրանքի համար</button>':'')+'<div class="assignment-list-controls"><label class="assignment-choice"><input type="checkbox" data-assignment-canceled'+(listState==='history'?' checked':'')+'>Միայն չեղարկված առաջադրանքները</label></div><div class="assignment-list">'+(listRows.map(a=>assignmentCard(a,true)).join('')||'<p>Այս բաժնում ուղարկված առաջադրանք չկա։</p>')+'</div>'+(data.hasMore?'<button type="button" class="ghost" data-assignment-list-more>Բեռնել ավելին</button>':'');message('');
  }catch(e){if(life.current()&&token===generation&&e.message!=='assignment_stale'){message((rateLimitMessage(e) ?? (errorText(e))),true);$('[data-assignment-body]').innerHTML='<button type="button" data-assignment-history-list>Փորձել նորից</button>';}}
  finally{if(life.current()&&token===generation){busy=false;lockControls();}}
 }
 async function cancel(){
  if(busy||pending||!life.current()||!currentReceipt)return;
  if(!pendingCancel){const reason=$('[data-assignment-cancel-reason]')?.value.trim();if(!reason){message(errors.assignment_reason_required,true);$('[data-assignment-cancel-reason]')?.focus();return;}pendingCancel={id:currentReceipt.id,revision:currentReceipt.revision,reason};}
  busy=true;lockControls();message('Չեղարկման հաստատումը բեռնվում է…');
  try{const data=await life.invoke('cancel',pendingCancel,ctx);if(life.current()){drawReceipt(data);pendingCancel=null;message('Առաջադրանքը չեղարկված է։ Հրապարակված նյութի հասանելիությունը չի փոխվել։');}}
  catch(e){if(life.current()&&e.message!=='assignment_stale'){if(ownErrorLabel(errors,e.message)!==undefined||isRateBudgetRefusal(e)){pendingCancel=null;message(errorText(e),true);}else{message('Չեղարկման հաստատումը չի ստացվել։ Կրկնեք նույն գործողությունը։',true);if(!$('[data-assignment-retry-cancel]'))$('[data-assignment-body]').insertAdjacentHTML('beforeend','<button type="button" data-assignment-retry-cancel>Կրկնել նույն գործողությունը</button>');}}}
  finally{busy=false;if(life.current())lockControls();}
 }
 const click=e=>{
  const b=e.target.closest('button');if(!b||!life.current()||pendingCancel&&!b.hasAttribute('data-assignment-retry-cancel'))return;
  if(b.hasAttribute('data-assignment-close')){if(canLeave())onClose();return;}
  if(b.hasAttribute('data-assignment-compose-again')){if(canLeave()){mode='class';previewNotice='';void loadPreview(false,true);}return;}
  if(b.hasAttribute('data-assignment-send')||b.hasAttribute('data-assignment-retry-send'))void send();
  if(b.hasAttribute('data-assignment-preview-retry'))void loadPreview();
  if(b.hasAttribute('data-recipient-more'))void loadPreview(true);
  if(b.hasAttribute('data-assignment-history-list'))void loadList();
  if(b.hasAttribute('data-assignment-list-more'))void loadList(true);
  if(b.dataset.assignmentInspect&&!busy&&!pending)void inspect(b.dataset.assignmentInspect);
  if(b.hasAttribute('data-assignment-cancel'))void cancel();
  if(b.hasAttribute('data-assignment-retry-cancel'))void cancel();
 };
 const change=e=>{
  if(!life.current()||pendingCancel)return;
  if(e.target.name==='assignmentAudience'&&!locked()){mode=e.target.value;previewNotice='';message('');summary();}
  if(e.target.hasAttribute('data-recipient')&&!locked()){const id=e.target.dataset.recipient;e.target.checked?selected.add(id):selected.delete(id);previewNotice='';message('');summary();}
  if(e.target.hasAttribute('data-assignment-canceled')&&!busy){listState=e.target.checked?'history':'current';void loadList();}
 };
 const input=e=>{if(e.target.matches('[data-assignment-instructions]'))drawStudentPreview();if(e.target.matches('[data-recipient-search]')&&!locked()){search=e.target.value;clearTimeout(timer);generation++;timer=setTimeout(()=>void loadPreview(),250);}};
 const unload=e=>{if(life.current()&&(hasUnsaved()||pending||pendingCancel)){e.preventDefault();e.returnValue='';}};
 const signout=e=>{if(life.current()&&!canLeave())e.preventDefault();};
 const navigate=e=>{
  const link=e.target.closest?.('a[href]');
  if(!life.current()||!link||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const target=link.target.toLowerCase();if(target&&!['_self','_top','_parent'].includes(target))return;
  let url;try{url=new URL(link.href,location.href);}catch{return;}
  if(link.hasAttribute('download')&&(url.protocol==='blob:'||url.origin===location.origin))return;
  if(!['http:','https:'].includes(url.protocol))return;
  if(url.origin===location.origin&&url.pathname===location.pathname&&url.search===location.search&&(url.hash||link.getAttribute('href')?.startsWith('#')))return;
  if(!canLeave()){e.preventDefault();e.stopImmediatePropagation();}
 };
 root.addEventListener('click',click);root.addEventListener('change',change);root.addEventListener('input',input);
 window.addEventListener('beforeunload',unload);document.addEventListener('haiedu-before-signout',signout);document.addEventListener('click',navigate,true);
 life.ready.then(ok=>{if(ok&&life.current())initialAssignmentId?void inspect(initialAssignmentId):materialId?void loadPreview():void loadList();else if(life.current())message('Մուտք գործեք առաջադրանքները կառավարելու համար։');}).catch(()=>{if(life.current())message('Մուտքը ստուգել չհաջողվեց։ Թարմացրեք էջը։',true);});
 $('[tabindex="-1"]')?.focus();
 return {isBusy:locked,canLeave,hasUnsaved,dispose(){generation++;clearTimeout(timer);root.removeEventListener('click',click);root.removeEventListener('change',change);root.removeEventListener('input',input);window.removeEventListener('beforeunload',unload);document.removeEventListener('haiedu-before-signout',signout);document.removeEventListener('click',navigate,true);life.dispose();}};
}
