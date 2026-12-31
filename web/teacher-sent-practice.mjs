import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import {teacherDate} from './teacher-dates.mjs';
import {currentSkillResult,SKILL_BANDS} from './teacher-skill-status.mjs';

// A class's skills tab: send a few practice questions on one skill, then see how pupils did.
// The service chooses which questions and pupils are allowed; nothing here scores or decides access.
const SHOWN=5;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const day=value=>/^\d{4}-\d\d-\d\d$/.test(value??'')?value.split('-').reverse().join('.'):'';
const refusals={assignment_preview_stale:'Հարցերի ցանկը փոխվել է։ Ընտրեք նորից։',assignment_recipients_invalid:'Դասարանի ցուցակը փոխվել է։ Ընտրեք աշակերտներին նորից։',
 assignment_forbidden:'Այս դասարանի համար վարժանք ուղարկել հնարավոր չէ։',assignment_unavailable:'Այս վարժանքը հասանելի չէ։'};
const states={not_started:'Դեռ չի սկսել',started:'Սկսել է',cancelled:'Չեղարկված է'};
const line=(title,note,value,attribute='')=>`<li${attribute}><div><strong>${esc(title)}</strong>${note?`<p>${esc(note)}</p>`:''}</div>${value===null?'':`<b>${esc(value)}</b>`}</li>`;

function practiceService({client,actorId,klass,isAlive}){
 const context={assignmentId:klass.assignmentId,curriculumReleaseId:klass.selectedUnit?.curriculumReleaseId,unitId:klass.selectedUnit?.unitId};
 async function sameActor(){const {data}=await client.auth.getSession();if(!isAlive()||data?.session?.user?.id!==actorId)throw Error('stale');}
 async function call(action,payload){
  await sameActor();
  const {data,error}=await invokeRateAware(client,'manage-teacher-task-delivery',{body:{action:'practice_'+action,context,payload}});
  await sameActor();
  if(error||!data||data.error||data.version!=='sent-practice-v1'){
   if(rateLimitMessage(error))throw error;
   let code=data?.error;try{code||=(await error?.context?.json())?.error;}catch{}
   throw Object.assign(Error(code||'service_unavailable'),{code,refused:Boolean(refusals[code]||code==='assignment_request_invalid'||code==='assignment_conflict')});
  }
  return data;
 }
 return {context,call};
}
// The open unit's skills that have a question to send, and where each pupil's newest sent practice stands.
// Null when that is not known.
export async function readSentPractice({client,actorId,klass,isCurrent}){
 const {context,call}=practiceService({client,actorId,klass,isAlive:isCurrent});
 if(!uuid(context.unitId))return null;
 try{const {skillIds,pupils}=await call('list',{});return {skillIds:Array.isArray(skillIds)?skillIds:null,pupils:Array.isArray(pupils)?pupils:null};}catch{return null;}
}

export function mountTeacherSentPractice({root,listRoot,content,client,actorId,klass,isCurrent=()=>true,onSkills=()=>{},onPupils=()=>{}}){
 const {context,call}=practiceService({client,actorId,klass,isAlive:()=>alive});
 let alive=true,ticket=0,busy=false,view=null,pending=null,opener=null;
 const current=n=>alive&&root.isConnected&&isCurrent()&&(n===undefined||n===ticket);
 const $=selector=>root.querySelector(selector);
 const place=[klass.name,klass.subjectName].filter(Boolean).join(' · ');
 const reason=(error,fallback)=>rateLimitMessage(error)??refusals[error.code]??fallback;
 function say(text,bad=false){const node=$('[data-practice-status]');if(node){node.textContent=text;node.classList.toggle('bad',bad);}}
 const back='<div><button type="button" class="ghost" data-practice-back data-testid="practice-back">Վերադառնալ հմտություններին</button></div>';
 // The skill table steps aside while one sending is open, and returns exactly as it was.
 function show(html,name){
  view=name;content.hidden=true;root.hidden=false;
  root.innerHTML=`<section class="card sent-practice" data-testid="practice-${name}">${back}${html}<p data-practice-status role="status" aria-live="polite"></p></section>`;
  $('h2')?.focus();root.scrollIntoView?.({block:'start'});
 }
 function close(){
  ticket++;busy=false;pending=null;view=null;root.hidden=true;root.replaceChildren();content.hidden=false;
  const target=opener?.skill?content.querySelector(`[data-send-practice="${CSS.escape(opener.skill)}"]`):opener?.sent?listRoot.querySelector(`[data-practice-open="${CSS.escape(opener.sent)}"]`):null;
  opener=null;target?.focus();void list();
 }
 async function list(){
  if(!uuid(context.unitId))return;
  const n=ticket;
  try{
   const data=await call('list',{});if(!current(n)||!Array.isArray(data.sent))return;
   if(Array.isArray(data.skillIds))onSkills(data.skillIds);
   if(Array.isArray(data.pupils))onPupils(data.pupils);
   listRoot.innerHTML=data.sent.length?`<h4>Ուղարկված վարժանքներ</h4><ul class="sent-practice-lines" data-testid="practice-sent-list">${data.sent.map(row=>`<li><div><strong>${esc(row.title)}</strong><p>${esc([teacherDate(row.sentAt),`${row.questionCount} հարց`,row.dueOn?`Մինչև ${day(row.dueOn)}`:'',row.pupilCount?`Կատարել է ${row.finishedCount} աշակերտ՝ ${row.pupilCount}-ից`:'Չեղարկված է'].filter(Boolean).join(' · '))}</p></div><button type="button" class="ghost" data-practice-open="${esc(row.id)}" aria-label="${esc(`Տեսնել պատասխանները՝ ${row.title}, ${teacherDate(row.sentAt)}`)}">Տեսնել պատասխանները</button></li>`).join('')}</ul>${data.hasMore?'<p class="subtle">Ցուցադրված է վերջին 50 վարժանքը։</p>':''}`:'';
  }catch(error){if(current(n)&&error.message!=='stale')listRoot.innerHTML=`<p class="subtle" role="status">${esc(reason(error,'Ուղարկված վարժանքների ցանկը չբեռնվեց։'))} <button type="button" class="ghost" data-practice-list>Կրկին փորձել</button></p>`;}
 }
 function level(pupil,skillId){
  const cell=(klass.students??[]).find(s=>s.id===pupil.studentId)?.matrix?.find(c=>c.skillId===skillId);
  const result=cell?currentSkillResult(cell):null;
  return {band:result?.band,text:result?`${SKILL_BANDS[result.band]} · ${result.percent}%`:'Դեռ չի գնահատվել'};
 }
 // Opened for one pupil, only that pupil is ticked; opened for the class, everyone in the weakest group is.
 async function compose(skillId,name='',studentId=null){
  if(busy||!current()||!uuid(skillId))return;
  const n=++ticket;busy=true;opener??={skill:skillId};
  show(`<div><h2 tabindex="-1">Ուղարկել վարժանք</h2><p class="subtle">${esc([name,place].filter(Boolean).join(' · '))}</p></div><div data-practice-body></div>`,'send');
  say('Հարցերն ու աշակերտների ցանկը բեռնվում են…');
  try{
   const data=await call('choices',{skillId});if(!current(n))return;
   if(!Array.isArray(data.questions)||!Array.isArray(data.pupils))throw Error('service_unavailable');
   busy=false;draw(data,studentId);say('');
  }catch(error){if(current(n)&&error.message!=='stale'){say(reason(error,'Հարցերը չբեռնվեցին։ Փորձեք կրկին։'),true);$('[data-practice-body]').innerHTML=`<button type="button" class="secondary" data-practice-retry="${esc(skillId)}" data-practice-pupil-only="${esc(studentId??'')}">Կրկին փորձել</button>`;}}
  finally{if(current(n))busy=false;}
 }
 function draw(data,studentId=null){
  const skillId=data.skill.id;
  $('.subtle').textContent=[data.skill.name,place].filter(Boolean).join(' · ');
  const pupils=data.pupils.map(p=>({...p,...level(p,skillId)}));
  const wanted=['needs_support','developing'].find(band=>pupils.some(p=>p.ready&&p.band===band));
  const chosen=new Set(pupils.filter(p=>p.ready&&(studentId?p.studentId===studentId:p.band===wanted)).map(p=>p.enrollmentId));
  // Questions the chosen pupils have not met come first; the bank's own order decides the rest.
  const met=q=>q.answeredBy.filter(id=>chosen.has(id)).length;
  const questions=data.questions.map((q,i)=>[q,i]).sort(([a,i],[b,j])=>met(a)-met(b)||i-j).map(([q])=>q);
  if(!questions.length){$('[data-practice-body]').innerHTML='<p>Այս հմտության համար ուղարկելու վարժանքի հարց դեռ չկա։</p>';return;}
  const tick=(name,value,on,off,title,note)=>`<label class="sent-practice-choice"><input type="checkbox" name="${name}" value="${esc(value)}"${on?' checked':''}${off?' disabled':''}><span>${esc(title)}${note?`<small>${esc(note)}</small>`:''}</span></label>`;
  const question=(q,i)=>tick('practiceQuestion',q.id,i<SHOWN,false,q.prompt,[q.options.map(o=>o.text).join(' · '),q.answeredBy.length?`${q.answeredBy.length} աշակերտ այս հարցին արդեն պատասխանել է`:''].filter(Boolean).join(' — '));
  $('[data-practice-body]').innerHTML=`<form class="sent-practice-form" data-practice-form><div class="sent-practice-columns">
<fieldset><legend data-practice-count="practiceQuestion"></legend>${questions.slice(0,SHOWN).map(question).join('')}${questions.length>SHOWN?`<div data-practice-rest hidden>${questions.slice(SHOWN).map((q,i)=>question(q,i+SHOWN)).join('')}</div><button type="button" class="ghost" data-practice-more>Ցույց տալ ևս ${questions.length-SHOWN} հարց</button>`:''}</fieldset>
<fieldset><legend data-practice-count="practicePupil"></legend>${pupils.map(p=>tick('practicePupil',p.enrollmentId,chosen.has(p.enrollmentId),!p.ready,p.studentName,p.ready?p.text:'Դեռ չի անցել այս բաժնի ախտորոշիչ ստուգումը')).join('')||'<p>Դասարանում աշակերտ չկա։</p>'}</fieldset></div>
<label class="sent-practice-due">Վերջնաժամկետ (ըստ ցանկության)<input type="date" name="practiceDue" min="${esc(data.today)}" max="${esc(data.endsOn)}"></label>
<p class="subtle">Սա վարժանք է։ Արդյունքը չի փոխում յուրացման ստուգման արդյունքը։</p>
<div><button type="submit" data-practice-send data-testid="practice-send"></button></div></form>`;
  root.dataset.practiceSkill=skillId;tally();
 }
 const picked=name=>[...root.querySelectorAll(`input[name="${name}"]:checked`)].map(input=>input.value);
 function tally(){
  const items=picked('practiceQuestion').length,people=picked('practicePupil').length;
  for(const [name,text] of [['practiceQuestion',`Հարցեր · ընտրված է ${items}-ը`],['practicePupil',`Աշակերտներ · ընտրված է ${people}-ը`]]){const node=$(`[data-practice-count="${name}"]`);if(node)node.textContent=text.replace('ընտրված է 0-ը','ընտրված չէ');}
  const send=$('[data-practice-send]');if(!send)return;
  send.textContent=pending?'Ստուգել՝ արդյոք ուղարկվել է':people?`Ուղարկել ${people} աշակերտի`:'Ուղարկել';
  send.disabled=busy||!pending&&(!items||!people||items>20);
  // An unanswered request keeps its exact choice until its outcome is known.
  for(const input of root.querySelectorAll('[data-practice-form] input'))if(busy||pending){input.dataset.held??=String(input.disabled);input.disabled=true;}
   else if(input.dataset.held!==undefined){input.disabled=input.dataset.held==='true';delete input.dataset.held;}
  if(items>20)say('Մեկ վարժանքում կարող է լինել մինչև 20 հարց։',true);
 }
 async function send(){
  if(busy||!current())return;
  pending??={skillId:root.dataset.practiceSkill,itemIds:picked('practiceQuestion'),enrollmentIds:picked('practicePupil'),dueOn:$('[name=practiceDue]').value||null,requestId:crypto.randomUUID()};
  const n=ticket;busy=true;tally();say('Վարժանքն ուղարկվում է…');
  try{
   const data=await call('send',pending);if(!current(n))return;
   pending=null;busy=false;opener={sent:data.id};
   await results(data.id,`Վարժանքն ուղարկված է ${data.pupilCount} աշակերտի։`);
  }catch(error){
   if(!current(n)||error.message==='stale')return;
   busy=false;
   // A refusal changed nothing. Any other failure may have been sent, so the same request is asked again.
   const settled=error.refused||Boolean(rateLimitMessage(error));if(settled)pending=null;
   tally();say(reason(error,settled?'Վարժանքը չուղարկվեց։ Ստուգեք ընտրությունը։':'Պատասխան չստացվեց։ Սեղմեք կոճակը՝ ստուգելու համար․ վարժանքը երկու անգամ չի ուղարկվի։'),true);
  }
 }
 async function results(id,message=''){
  if(busy||!current())return;
  const n=++ticket;busy=true;opener??={sent:id};
  show('<h2 tabindex="-1">Ուղարկված վարժանք</h2>','results');say('Պատասխանները բեռնվում են…');
  try{const data=await call('results',{id});if(!current(n))return;drawResults(data);say(message);}
  catch(error){if(current(n)&&error.message!=='stale'){say(reason(error,'Պատասխանները չբեռնվեցին։ Փորձեք կրկին։'),true);$('[data-practice-status]').insertAdjacentHTML('afterend',`<div><button type="button" class="secondary" data-practice-open="${esc(id)}">Կրկին փորձել</button></div>`);}}
  finally{if(current(n))busy=false;}
 }
 function drawResults(data){
  const active=data.pupils.filter(p=>p.state!=='cancelled'),finished=active.filter(p=>p.state==='finished').length,idle=active.filter(p=>p.state==='not_started').length;
  const wrong=data.questions.filter(q=>q.correct<q.answered).sort((a,b)=>(b.answered-b.correct)-(a.answered-a.correct)),right=data.questions.length-wrong.length;
  const mistakes=finished?`${wrong.length?`<ul class="sent-practice-lines">${wrong.map(q=>line(q.prompt,`Սխալ է պատասխանել ${q.answered-q.correct} աշակերտ · Ճիշտ պատասխանը՝ ${q.right}`,`${q.correct}/${q.answered}`)).join('')}</ul>`:''}${right?`<p class="subtle">${wrong.length?`Մնացած ${right} հարցին`:'Բոլոր հարցերին'} բոլորը ճիշտ են պատասխանել։</p>`:''}`:'<p class="subtle">Դեռ ոչ ոք չի կատարել։ Սխալները կերևան այստեղ, երբ աշակերտներն ավարտեն։</p>';
  const node=$('.sent-practice'),status=$('[data-practice-status]');
  for(const child of [...node.children])if(child!==node.firstElementChild&&child!==status)child.remove();
  node.firstElementChild.after(status);status.insertAdjacentHTML('afterend',`<div><h2 tabindex="-1">${esc(data.title)}</h2><p class="subtle">${esc(['Ուղարկված վարժանք',`${data.questionCount} հարց`,data.dueOn?`Մինչև ${day(data.dueOn)}`:''].filter(Boolean).join(' · '))}</p></div>
<p class="sent-practice-done" data-testid="practice-finished">${active.length?`Կատարել է ${finished} աշակերտ՝ ${active.length}-ից`:'Վարժանքը չեղարկված է բոլորի համար'}</p>
<div class="sent-practice-columns"><div><h3>Աշակերտներ</h3><ul class="sent-practice-lines">${data.pupils.map(p=>line(p.name,p.state==='finished'?`Կատարել է ${teacherDate(p.finishedAt)}`:states[p.state]??'',p.state==='finished'?`${p.correct}/${data.questionCount}`:'—',` data-practice-pupil="${esc(p.state)}"`)).join('')}</ul></div><div><h3>Որտեղ են սխալվել</h3>${mistakes}</div></div>
${data.readOnly?'':`<div class="sent-practice-actions"><button type="button" data-practice-new="${esc(data.skillId)}">Ուղարկել նոր վարժանք</button>${idle?`<button type="button" class="ghost" data-practice-cancel="${esc(data.id)}" data-practice-idle="${idle}">Չեղարկել նրանց համար, ովքեր չեն սկսել</button>`:''}</div>`}`);
  $('h2').focus();
 }
 function ask(button){
  const holder=button.parentElement;holder.dataset.before=holder.innerHTML;
  holder.innerHTML=`<p>Չեղարկե՞լ վարժանքը ${esc(button.dataset.practiceIdle)} աշակերտի համար։ Սկսածների աշխատանքը կմնա։</p><button type="button" data-practice-cancel-yes="${esc(button.dataset.practiceCancel)}">Այո, չեղարկել</button><button type="button" class="ghost" data-practice-cancel-no>Ոչ</button>`;
  holder.querySelector('button').focus();
 }
 async function cancel(id){
  if(busy||!current())return;
  const n=ticket;busy=true;for(const b of root.querySelectorAll('.sent-practice-actions button'))b.disabled=true;say('Չեղարկվում է…');
  try{const data=await call('cancel',{id});if(!current(n))return;drawResults(data);say('Վարժանքը չեղարկված է նրանց համար, ովքեր չէին սկսել։');}
  catch(error){if(current(n)&&error.message!=='stale'){for(const b of root.querySelectorAll('.sent-practice-actions button'))b.disabled=false;say(reason(error,'Չեղարկելը չհաջողվեց։ Փորձեք կրկին։'),true);}}
  finally{if(current(n))busy=false;}
 }
 const hasUnsaved=()=>Boolean(pending);
 function canLeave(){if(!pending)return true;say('Նախ ստուգեք՝ արդյոք վարժանքն ուղարկվել է։',true);return false;}
 function click(event){
  const b=event.target.closest('button');if(!b)return;const d=b.dataset;
  if('practiceBack' in d){if(canLeave())close();}
  else if('practiceMore' in d){const rest=$('[data-practice-rest]');rest.hidden=false;b.remove();rest.querySelector('input')?.focus();}
  else if(d.practiceRetry)void compose(d.practiceRetry,'',d.practicePupilOnly||null);
  else if(d.practiceNew)void compose(d.practiceNew);
  else if(d.practiceOpen)void results(d.practiceOpen);
  else if('practiceList' in d)void list();
  else if(d.practiceCancel)ask(b);
  else if(d.practiceCancelYes)void cancel(d.practiceCancelYes);
  else if('practiceCancelNo' in d){const holder=b.parentElement;holder.innerHTML=holder.dataset.before;holder.querySelector('[data-practice-cancel]')?.focus();}
 }
 const submit=event=>{if(event.target.matches('[data-practice-form]')){event.preventDefault();void send();}};
 const change=()=>{say('');tally();};
 const unload=event=>{if(alive&&pending){event.preventDefault();event.returnValue='';}};
 root.addEventListener('click',click);listRoot.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('change',change);globalThis.addEventListener?.('beforeunload',unload);
 void list();
 return {compose,results,canLeave,hasUnsaved,dispose(){
  if(!alive)return;alive=false;ticket++;root.removeEventListener('click',click);listRoot.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('change',change);
  globalThis.removeEventListener?.('beforeunload',unload);root.replaceChildren();listRoot.replaceChildren();root.hidden=true;content.hidden=false;
 }};
}
