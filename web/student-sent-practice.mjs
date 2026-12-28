import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import {numericAnswerInput} from './answer-response-recovery.mjs';

// Practice a teacher sent: one question at a time, each answer saved as it is given.
// Marking, the option order and the right answers stay in the service; the last reply brings the mistakes.
export function mountStudentSentPractice({root,client,actorId,item,isCurrent=()=>true,onExit=()=>{}}){
 const {enrollmentId,curriculumReleaseId,unitId}=item.context;
 let alive=true,busy=false,sheet=null,pending=null,actor=actorId??null;
 const current=()=>alive&&root.isConnected&&isCurrent(),$=selector=>root.querySelector(selector);
 const heading=[item.title,item.subjectName].filter(Boolean).join(' · ');
 const exit=`<button type="button" class="ghost" data-practice-exit data-testid="sent-practice-exit">${uiText("learn.workspace.sent-practice.exit",undefined,learnerWorkspaceTextHy)}</button>`;
 const say=(text,bad=false)=>{const node=$('[data-practice-status]');if(node){node.textContent=text;node.className=text?`feedback${bad?' bad':''}`:'';}};
 async function sameActor(){const {data}=await client.auth.getSession();const id=data?.session?.user?.id;actor??=id;if(!alive||!id||id!==actor)throw Error('stale');}
 async function call(action,payload){
  await sameActor();
  const {data,error}=await invokeRateAware(client,'manage-teacher-task-student-work',{body:{action:'practice_'+action,context:{enrollmentId,curriculumReleaseId,unitId},payload}});
  await sameActor();
  if(error||!data||data.error||data.version!=='sent-practice-v1'||!data.practice){
   if(rateLimitMessage(error))throw error;
   let code=data?.error;try{code||=(await error?.context?.json())?.error;}catch{}
   throw Object.assign(Error(code||'service_unavailable'),{code});
  }
  return data.practice;
 }
 function draw(focus=true){
  if(!sheet.question){finish();return;}
  const {question:q,answered,total}=sheet;
  const answer=q.type==='choice'?`<fieldset class="sent-practice-options"><legend class="student-visually-hidden">${uiText("learn.workspace.sent-practice.options",undefined,learnerWorkspaceTextHy)}</legend>${q.options.map(o=>`<label class="option"><input type="radio" name="sentPracticeAnswer" value="${esc(o.id)}" required><span>${esc(o.text)}</span></label>`).join('')}</fieldset>`
   :numericAnswerInput(uiText("learn.workspace.sent-practice.number",undefined,learnerWorkspaceTextHy));
  root.innerHTML=`<section class="card sent-practice-sheet" data-testid="sent-practice"><div class="sent-practice-top">${exit}<span>${uiText("learn.workspace.sent-practice.progress",undefined,learnerWorkspaceTextHy)}${answered+1}${uiText("learn.workspace.sent-practice.of",undefined,learnerWorkspaceTextHy)}${total}${uiText("learn.workspace.sent-practice.from",undefined,learnerWorkspaceTextHy)}</span></div>
<p class="subtle">${esc(heading)}</p><form data-practice-answer><h2 tabindex="-1" class="sent-practice-prompt">${esc(q.prompt)}</h2>${answer}<p data-practice-status role="status" aria-live="polite"></p><button type="submit">${uiText("learn.workspace.sent-practice.answer",undefined,learnerWorkspaceTextHy)}</button></form></section>`;
  if(focus)$('h2').focus();
 }
 // The published hint, and a worked example behind a fold. A hint as long as a lesson note is folded as well.
 // A text that every mistake shares is shown once, after the list.
 const longHint=200,fold=(title,text)=>`<details><summary>${title}</summary><p>${esc(text)}</p></details>`;
 function help({hint,example},shared=false){
  if(!hint&&!example)return '';
  const first=!hint?'':hint.length>longHint?fold(uiText("learn.workspace.sent-practice.hintTitle",undefined,learnerWorkspaceTextHy),hint):`<p><strong>${uiText("learn.workspace.sent-practice.hint",undefined,learnerWorkspaceTextHy)}</strong>${esc(hint)}</p>`;
  return `<div class="sent-practice-help${shared?' is-shared':''}" data-testid="sent-practice-help">${first}${example?fold(uiText("learn.workspace.sent-practice.example",undefined,learnerWorkspaceTextHy),example):''}</div>`;
 }
 function finish(){
  const {correct,total,mistakes}=sheet;
  const same=key=>mistakes.length>1&&mistakes.every(m=>m[key]&&m[key]===mistakes[0][key])?mistakes[0][key]:'';
  const shared={hint:same('hint'),example:same('example')},own=m=>({hint:shared.hint?'':m.hint,example:shared.example?'':m.example});
  root.innerHTML=`<section class="card sent-practice-sheet" data-testid="sent-practice-finished"><div><h2 tabindex="-1">${uiText("learn.workspace.sent-practice.finished",undefined,learnerWorkspaceTextHy)}</h2><p class="subtle">${esc(heading)}</p></div>
<p class="sent-practice-score">${correct}/${total}${uiText("learn.workspace.sent-practice.result",undefined,learnerWorkspaceTextHy)}</p><p>${uiText("learn.workspace.sent-practice.note",undefined,learnerWorkspaceTextHy)}</p>
${mistakes.length?`<div><h3>${mistakes.length===1?uiText("learn.workspace.sent-practice.mistake",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.sent-practice.mistakes",undefined,learnerWorkspaceTextHy)}</h3><ul class="sent-practice-mistakes">${mistakes.map(m=>`<li><strong>${esc(m.prompt)}</strong><p>${uiText("learn.workspace.sent-practice.given",undefined,learnerWorkspaceTextHy)}${esc(m.given)}</p><p>${uiText("learn.workspace.sent-practice.right",undefined,learnerWorkspaceTextHy)}${esc(m.right)}</p>${help(own(m))}</li>`).join('')}</ul>${help(shared,true)}</div>`:`<p>${uiText("learn.workspace.sent-practice.allRight",undefined,learnerWorkspaceTextHy)}</p>`}
<div><button type="button" data-practice-exit data-testid="sent-practice-exit">${uiText("learn.workspace.sent-practice.exit",undefined,learnerWorkspaceTextHy)}</button></div></section>`;
  $('h2').focus();
 }
 function lock(on){busy=on;for(const control of root.querySelectorAll('[data-practice-answer] :is(input,button)'))control.disabled=on||Boolean(pending)&&control.type!=='submit';const button=$('[data-practice-answer] button');if(button)button.textContent=pending&&!on?uiText("learn.workspace.sent-practice.again",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.sent-practice.answer",undefined,learnerWorkspaceTextHy);}
 async function open(message=''){
  if(busy)return;busy=true;
  root.innerHTML=`<section class="card sent-practice-sheet" data-testid="sent-practice"><div>${exit}</div><p data-practice-status role="status">${uiText("learn.workspace.sent-practice.loading",undefined,learnerWorkspaceTextHy)}</p></section>`;
  try{sheet=await call('open',{id:item.id});if(!current())return;draw();if(message)say(message);}
  catch(error){if(current()&&error.message!=='stale'){say(rateLimitMessage(error)??(['task_work_unavailable','task_work_forbidden'].includes(error.code)?uiText("learn.workspace.sent-practice.unavailable",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.sent-practice.failed",undefined,learnerWorkspaceTextHy)),true);
   if(!['task_work_unavailable','task_work_forbidden'].includes(error.code))$('section').insertAdjacentHTML('beforeend',`<div><button type="button" class="secondary" data-practice-open>${uiText("learn.workspace.sent-practice.retry",undefined,learnerWorkspaceTextHy)}</button></div>`);}}
  finally{busy=false;}
 }
 async function answer(){
  if(busy||!current())return;
  if(!pending){
   const value=(sheet.question.type==='choice'?$('[name=sentPracticeAnswer]:checked')?.value:$('#numericAnswer')?.value)?.trim();
   if(!value){say(uiText("learn.workspace.sent-practice.empty",undefined,learnerWorkspaceTextHy),true);return;}
   pending={id:item.id,itemId:sheet.question.id,value};
  }
  lock(true);say(uiText("learn.workspace.sent-practice.saving",undefined,learnerWorkspaceTextHy));
  try{sheet=await call('answer',pending);if(!current())return;pending=null;busy=false;draw();}
  catch(error){
   if(!current()||error.message==='stale')return;
   if(error.code==='task_work_conflict'){pending=null;busy=false;await open(uiText("learn.workspace.sent-practice.saved",undefined,learnerWorkspaceTextHy));return;}
   // A refused answer was not saved and may be changed. After a lost reply the same answer is sent again.
   if(rateLimitMessage(error)||['task_work_format','task_work_invalid','task_work_unavailable','task_work_forbidden'].includes(error.code))pending=null;
   lock(false);say(rateLimitMessage(error)??(error.code==='task_work_format'?uiText("learn.workspace.sent-practice.format",undefined,learnerWorkspaceTextHy):pending?uiText("learn.workspace.sent-practice.lost",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.sent-practice.unavailable",undefined,learnerWorkspaceTextHy)),true);
  }
 }
 const click=event=>{if(event.target.closest('[data-practice-exit]')){if(!busy)onExit(sheet?{state:!sheet.question?'finished':sheet.answered?'started':'not_started'}:{});}else if(event.target.closest('[data-practice-open]'))void open();};
 const submit=event=>{if(event.target.matches('[data-practice-answer]')){event.preventDefault();void answer();}};
 root.addEventListener('click',click);root.addEventListener('submit',submit);void open();
 return {hasUnsaved:()=>Boolean(pending),dispose(){alive=false;root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.replaceChildren();}};
}
