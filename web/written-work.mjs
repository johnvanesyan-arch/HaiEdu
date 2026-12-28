import {numericDateTime} from './local-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
import {beginClientFailure} from './client-failure-reporter.mjs';
import {invokeRateAware,rateLimitMessage,isRateBudgetRefusal} from './rate-budget-feedback.mjs';
import {feedbackApi,teacherFeedbackMarkup,mountTeacherFeedback} from './teacher-feedback.mjs';
import {contextHref,escapeHtml as esc} from './learning-navigation.mjs';
export const writtenWordCount=text=>String(text).trim().split(/\p{White_Space}+/u).filter(Boolean).length;
const labels={not_started:uiText("learn.workspace.written-work._top_.241",undefined,learnerWorkspaceTextHy),draft:uiText("learn.workspace.written-work._top_.242",undefined,learnerWorkspaceTextHy),submitted:uiText("learn.workspace.written-work._top_.243",undefined,learnerWorkspaceTextHy),changes_requested:uiText("learn.workspace.written-work._top_.244",undefined,learnerWorkspaceTextHy),reviewed:uiText("learn.workspace.written-work._top_.245",undefined,learnerWorkspaceTextHy)};
const errors={written_conflict:uiText("learn.workspace.written-work._top_.246",undefined,learnerWorkspaceTextHy),written_read_only:uiText("learn.workspace.written-work._top_.247",undefined,learnerWorkspaceTextHy),chapter_diagnostic_required:uiText("learn.workspace.written-work._top_.248",undefined,learnerWorkspaceTextHy),written_review_invalid:'Լրացրեք բոլոր չափանիշների միավորները և մեկնաբանությունը։',written_text_invalid:uiText("learn.workspace.written-work._top_.249",undefined,learnerWorkspaceTextHy),written_context_unavailable:uiText("learn.workspace.written-work._top_.250",undefined,learnerWorkspaceTextHy),written_work_unavailable:uiText("learn.workspace.written-work._top_.251",undefined,learnerWorkspaceTextHy),written_task_unavailable:uiText("learn.workspace.written-work._top_.252",undefined,learnerWorkspaceTextHy),account_or_session_inactive:uiText("learn.workspace.written-work._top_.253",undefined,learnerWorkspaceTextHy)};
const date=v=>numericDateTime(v)??'—';
const rubric=d=>`<details class="written-rubric"><summary>${uiText("learn.workspace.written-work.rubric.254",undefined,learnerWorkspaceTextHy)}</summary>${d.criteria.map(c=>`<section lang="${esc(d.locale)}"><h4>${esc(c.label)}</h4><ol start="0">${c.descriptors.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></section>`).join('')}</details>`;
const reviewMarkup=(r,title)=>`<div class="written-feedback"><strong>${title??(r.decision==='assessed'?uiText("learn.workspace.written-work.reviewMarkup.255",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.written-work.reviewMarkup.256",undefined,learnerWorkspaceTextHy))}</strong><p class="written-text">${esc(r.feedback)}</p>${r.changeReason?`<p>${uiText("learn.workspace.written-work.reviewMarkup.257",undefined,learnerWorkspaceTextHy)}${esc(r.changeReason)}</p>`:''}<small>${esc(date(r.createdAt))}</small></div>`;
export function mountWrittenWork({root,supabase,context,actorId,teacher=false,isCurrent=()=>true,initialWorkId=null,initialTaskId=null,expectedWork,initialState="submitted",stateButtons=false,onStateChange=()=>{},onReviewed=()=>{},onBack=null,onTaskView=()=>{}}) {
 let feedbackEditor=()=>{},feedbackInitial=null;
 let authSubscription=null,alive=true,sequence=0,model=null,timer=null,saving=null,savedText='',busy=false,conflict=false,pendingSubmission=null,offset=0,state=['submitted','changes_requested','reviewed','all'].includes(initialState)?initialState:'submitted',teacherDirty=false,initialExpectedWork=expectedWork;
 const current=()=>alive&&isCurrent();
 const $=s=>root.querySelector(s);
 const message=(text,bad=false)=>{const el=$('[data-writing-message]');if(current()&&el){el.textContent=text;el.classList.toggle('written-error',bad);}};
 const showMessage=()=>{const el=$('[data-writing-message]');if(el){el.tabIndex=-1;el.focus();}};
 const dirty=()=>Boolean(!teacher&&(pendingSubmission||busy||conflict||($('[data-writing-text]')&&$('[data-writing-text]').value!==savedText)))||teacherDirty||Boolean(teacher&&feedbackEditor.hasUnsaved?.());
 const canLeave=()=>{if(teacher&&feedbackEditor.isPending?.()){message('Նախ ստուգեք գնահատականի ուղարկման կարգավիճակը։',true);return false;}return !dirty()||window.confirm(uiText("learn.workspace.written-work.mountWrittenWork.canLeave.672",undefined,learnerWorkspaceTextHy));};
 const unload=e=>{if(current()&&(dirty()||saving||busy)){e.preventDefault();e.returnValue='';}};
 window.addEventListener('beforeunload',unload);
 async function api(action,payload={}) {
  const observation=beginClientFailure(supabase,'learning_load');
  const {data,error}=await invokeRateAware(supabase,'manage-written-work',{body:{action,context,payload}});
  if(error||data?.error){if(rateLimitMessage(error))throw error;let code=data?.error;if(!code&&error?.context?.json){try{code=(await error.context.json()).error;}catch{}}
   const problem=new Error(ownErrorLabel(errors,code)??uiText("learn.workspace.written-work.mountWrittenWork.api.258",undefined,learnerWorkspaceTextHy));problem.code=code;throw problem;}
  if(data?.version!=='written-work-v1'){observation.report('invalid_response',200);throw new Error(uiText("learn.workspace.written-work.mountWrittenWork.api.259",undefined,learnerWorkspaceTextHy));}
  return data;
 }
 // The marking teacher reads this after the work itself; a student reads a shorter line under the task.
 const scopeNote=`<p class="subtle" data-writing-scope>${uiText("learn.workspace.written-work.mountWrittenWork.shell.261",undefined,learnerWorkspaceTextHy)}</p>`;
 const status=`<p data-writing-message role="status" aria-live="polite"></p>`;
 function shell(content){feedbackEditor();feedbackEditor=()=>{};root.innerHTML=`<section class="card written-work"><h2>${teacher?'Գրավոր աշխատանքների ստուգում':uiText("learn.workspace.written-work.mountWrittenWork.shell.260",undefined,learnerWorkspaceTextHy)}</h2>${status}${content}${teacher?scopeNote:''}</section>`;}
 // An open task takes its title from the page heading, so it brings no heading of its own.
 function taskShell(content){root.innerHTML=`<section class="card written-work written-task">${content}</section>`;}
 async function list(){
  if(!(await flush()))return;
  if(teacher&&!canLeave())return;
  teacherDirty=false;feedbackInitial=null;model=null;const request=++sequence;onTaskView(null);shell(`<p>${uiText("learn.workspace.written-work.mountWrittenWork.list.262",undefined,learnerWorkspaceTextHy)}</p>`);
  try{const data=await api(teacher?'queue':'tasks',teacher?{state,offset}:{});if(!current()||request!==sequence)return;
   if(teacher){const rows=data.queue.slice(0,50);shell(`${stateButtons?`<div class="written-state-filters" role="group" aria-label="Աշխատանքների կարգավիճակ">${[['submitted','Սպասում են ստուգման'],['changes_requested','Վերադարձված են'],['reviewed','Ստուգված են'],['all','Բոլորը']].map(([v,l])=>`<button type="button" class="ghost" data-writing-state="${v}" aria-pressed="${state===v}">${l}</button>`).join('')}</div>`:`<label>Ցուցադրել <select data-writing-filter>${[['submitted','Սպասում են ստուգման'],['changes_requested','Վերադարձված են'],['reviewed','Ստուգված են'],['all','Բոլորը']].map(([v,l])=>`<option value="${v}"${state===v?' selected':''}>${l}</option>`).join('')}</select></label>`}${data.readOnly?'<p>Արխիվ․ աշխատանքները հասանելի են միայն դիտման համար։</p>':''}<div class="written-list">${rows.map(r=>`<article><div><strong>${esc(r.studentName)}</strong><p>${esc(r.taskTitle)} · ${labels[r.state]}</p></div><button type="button" data-writing-open="${esc(r.id)}" aria-label="${esc(['Բացել',r.taskTitle,r.studentName].filter(Boolean).join(' · '))}">Բացել</button></article>`).join('')||'<p>Այս բաժնում աշխատանքներ չկան։</p>'}</div><div class="row"><button type="button" class="ghost" data-writing-prev${offset===0?' disabled':''}>Նախորդը</button><button type="button" class="ghost" data-writing-next${data.queue.length<=50?' disabled':''}>Հաջորդը</button><button type="button" class="ghost" data-writing-refresh>Թարմացնել</button></div>`);
    const filter=value=>{state=value;offset=0;onStateChange(state);void list();};if($('[data-writing-filter]'))$('[data-writing-filter]').onchange=e=>filter(e.target.value);root.querySelectorAll('[data-writing-state]').forEach(b=>b.onclick=()=>filter(b.dataset.writingState));$('[data-writing-prev]').onclick=()=>{offset=Math.max(0,offset-50);list();};$('[data-writing-next]').onclick=()=>{offset+=50;list();};$('[data-writing-refresh]').onclick=list;
   }else{shell(`<p>${uiText("learn.workspace.written-work.mountWrittenWork.list.263",undefined,learnerWorkspaceTextHy)}</p><div class="written-list">${data.tasks.map(t=>`<article><div><strong lang="${esc(t.locale)}">${esc(t.title)}</strong><p>${labels[t.state]}${!t.available?uiText("learn.workspace.written-work.mountWrittenWork.list.264",undefined,learnerWorkspaceTextHy):''}</p>${t.baselineRequired&&!t.baselineCompleted?`<p>${uiText("learn.workspace.written-work.mountWrittenWork.list.265",undefined,learnerWorkspaceTextHy)}</p>`:''}</div><button type="button" data-writing-open="${esc(t.id)}">${t.state==='changes_requested'?uiText("learn.workspace.written-work.mountWrittenWork.list.266",undefined,learnerWorkspaceTextHy):t.state==='reviewed'?uiText("learn.workspace.written-work.mountWrittenWork.list.267",undefined,learnerWorkspaceTextHy):t.state==='submitted'?uiText("learn.workspace.written-work.mountWrittenWork.list.268",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.written-work.mountWrittenWork.list.269",undefined,learnerWorkspaceTextHy)}</button></article>`).join('')||`<p>${uiText("learn.workspace.written-work.mountWrittenWork.list.270",undefined,learnerWorkspaceTextHy)}</p>`}</div>`);}
   root.querySelectorAll('[data-writing-open]').forEach(b=>b.onclick=()=>open(b.dataset.writingOpen));
  }catch(e){if(current()&&request===sequence){shell(`<button type="button" data-writing-retry>${uiText("learn.workspace.written-work.mountWrittenWork.list.271",undefined,learnerWorkspaceTextHy)}</button>`);message((rateLimitMessage(e) ?? (e.message)),true);$('[data-writing-retry]').onclick=list;}}
 }
 async function open(id){const request=++sequence;feedbackInitial=null;if(teacher)shell(`<p>${uiText("learn.workspace.written-work.mountWrittenWork.open.272",undefined,learnerWorkspaceTextHy)}</p>`);else{onTaskView({});taskShell(`<p role="status">${uiText("learn.workspace.written-work.mountWrittenWork.open.272",undefined,learnerWorkspaceTextHy)}</p>`);}try{const data=teacher?await feedbackApi(supabase,context,'open',{workId:id}):await api('open',{taskId:id});if(!current()||request!==sequence)return;if(initialExpectedWork){if(teacher||data.task?.id!==initialTaskId||data.work?.id!==initialExpectedWork.id||data.work?.revision!==initialExpectedWork.revision||!['draft','changes_requested'].includes(data.work?.state)||data.readOnly!==false)throw Object.assign(Error(uiText("learn.workspace.written-work.mountWrittenWork.open.273",undefined,learnerWorkspaceTextHy)),{code:'written_resume_stale'});initialExpectedWork=null;}feedbackInitial=teacher?data:null;model=teacher?data.writtenWork:data;savedText=model.draftText??'';conflict=false;render();}catch(e){if(current()&&request===sequence){onTaskView(null);if(e.code==='written_resume_stale'){shell(`<a class="button-link ghost" href="${esc(contextHref(context,'writing'))}">${uiText("learn.workspace.written-work.mountWrittenWork.open.274",undefined,learnerWorkspaceTextHy)}</a>`);message(e.message,true);return;}shell(`<button type="button" data-writing-back>${uiText("learn.workspace.written-work.mountWrittenWork.open.275",undefined,learnerWorkspaceTextHy)}</button>`);message((rateLimitMessage(e) ?? (e.message)),true);$('[data-writing-back]').onclick=onBack??list;}}}

 function render(){
  const d=model.task.definition,work=model.work,last=model.submissions.at(-1),lastReview=last?.reviews.at(-1);
  const editable=!teacher&&!model.readOnly&&(!d.baselineRequired||model.baselineCompleted)&&(!work||['draft','changes_requested'].includes(work.state));
  const canMark=teacher&&!model.readOnly&&['submitted','reviewed'].includes(work?.state);
  const max=d.criteria.reduce((n,c)=>n+c.descriptors.length-1,0);
  const score=lastReview?.decision==='assessed'?Object.values(lastReview.scores).reduce((n,x)=>n+x,0):null;
  const resultMarkup=score==null?'':`<p class="written-score">${uiText("learn.workspace.written-work.mountWrittenWork.render.276",undefined,learnerWorkspaceTextHy)}${score}/${max}</p><ul>${d.criteria.map(c=>`<li><span lang="${esc(d.locale)}">${esc(c.label)}</span>${uiText("learn.workspace.written-work.mountWrittenWork.render.277",undefined,learnerWorkspaceTextHy)}${lastReview.scores[c.key]}/${c.descriptors.length-1}</li>`).join('')}</ul>`;
  const history=label=>model.submissions.length?`<details class="written-history"><summary>${label}</summary>${model.submissions.slice().reverse().map(s=>`<section><h4>${uiText("learn.workspace.written-work.mountWrittenWork.render.309",undefined,learnerWorkspaceTextHy)}${s.version} · ${esc(date(s.submittedAt))}</h4><p class="written-text" lang="${esc(d.locale)}">${esc(s.text)}</p>${s.reviews.map(r=>`${r.scores?`<p>${d.criteria.map(c=>`${esc(c.label)}${uiText("learn.workspace.written-work.mountWrittenWork.render.310",undefined,learnerWorkspaceTextHy)}${r.scores[c.key]}/${c.descriptors.length-1}`).join(' · ')}</p>`:''}${reviewMarkup(r)}`).join('')}</section>`).join('')}</details>`:'';
  const submitted=last?`<section class="written-submitted"><h3>${uiText("learn.workspace.written-work.mountWrittenWork.render.305",undefined,learnerWorkspaceTextHy)}${last.version}</h3><p class="written-text written-response" lang="${esc(d.locale)}">${esc(last.text)}</p><p>${last.wordCount}${uiText("learn.workspace.written-work.mountWrittenWork.render.306",undefined,learnerWorkspaceTextHy)}${esc(date(last.submittedAt))}</p>${teacher?resultMarkup:''}${teacher&&lastReview?reviewMarkup(lastReview):''}</section>`:'';
  const policy=typeof d.assistance.policy==='string'?`<p class="subtle" data-writing-assistance lang="${esc(d.locale)}">${esc(d.assistance.policy)}</p>`:'';
  const prompt=`<p class="written-text" data-writing-prompt lang="${esc(d.locale)}">${esc(d.prompt)}</p>`;
  if(teacher){
  // A caller that supplies its own way back also shows that button; do not repeat it here.
  shell(`${onBack?'':`<button type="button" class="ghost" data-writing-back>${uiText("learn.workspace.written-work.mountWrittenWork.render.292",undefined,learnerWorkspaceTextHy)}</button>`}<p><strong>${esc(model.studentName)}</strong></p><h3 lang="${esc(d.locale)}">${esc(d.title)}</h3><p>${labels[work?.state??'not_started']}${model.readOnly?uiText("learn.workspace.written-work.mountWrittenWork.render.293",undefined,learnerWorkspaceTextHy):''}</p>${prompt}<p>${uiText("learn.workspace.written-work.mountWrittenWork.render.294",undefined,learnerWorkspaceTextHy)}${d.minWords}–${d.maxWords}${uiText("learn.workspace.written-work.mountWrittenWork.render.295",undefined,learnerWorkspaceTextHy)}</p>${policy}${canMark?'':rubric(d)}
   ${canMark?'<div class="written-review-layout">':''}${submitted}
   ${canMark?teacherFeedbackMarkup(d,lastReview):''}${canMark?'</div>':''}${!canMark&&feedbackInitial?.draft?`<section class="written-feedback"><h3>Ձեր անձնական սևագիրը · Միայն դիտման համար</h3><p>Աշակերտին չի ուղարկվել։</p><p class="written-text">${esc(feedbackInitial.draft.data.feedback)}</p></section>`:''}
   ${history(uiText("learn.workspace.written-work.mountWrittenWork.render.308",undefined,learnerWorkspaceTextHy))}`);
  }else{
   // The student meets the teacher's comment first, then the task, then the place to write.
   const returned=work?.state==='changes_requested';
   const notice=model.readOnly?[uiText("learn.workspace.written-work.mountWrittenWork.render.278",undefined,learnerWorkspaceTextHy),uiText("learn.workspace.written-work.mountWrittenWork.render.279",undefined,learnerWorkspaceTextHy)]
    :d.baselineRequired&&!model.baselineCompleted?[uiText("learn.workspace.written-work.mountWrittenWork.render.280",undefined,learnerWorkspaceTextHy),uiText("learn.workspace.written-work.mountWrittenWork.render.281",undefined,learnerWorkspaceTextHy)]
    :work?.state==='submitted'?[uiText("learn.workspace.written-work.mountWrittenWork.render.282",undefined,learnerWorkspaceTextHy),uiText("learn.workspace.written-work.mountWrittenWork.render.283",undefined,learnerWorkspaceTextHy)]
    :work?.state==='reviewed'?[uiText("learn.workspace.written-work.mountWrittenWork.render.286",undefined,learnerWorkspaceTextHy),uiText("learn.workspace.written-work.mountWrittenWork.render.287",undefined,learnerWorkspaceTextHy)]:null;
   const guide=notice?`<section class="written-next-step" data-writing-next><strong>${notice[0]}</strong><p>${notice[1]}</p></section>`:'';
   const feedback=lastReview?`<section data-writing-latest-feedback aria-label="${uiText("learn.workspace.written-work.mountWrittenWork.render.291",undefined,learnerWorkspaceTextHy)}">${resultMarkup}${reviewMarkup(lastReview,returned?uiText("learn.workspace.written-work.mountWrittenWork.render.677",undefined,learnerWorkspaceTextHy):undefined)}</section>`:'';
   onTaskView({title:d.title,locale:d.locale});
   taskShell(`<p class="written-state${returned?' written-state-returned':''}" data-writing-state-label>${labels[work?.state??'not_started']}${model.readOnly?uiText("learn.workspace.written-work.mountWrittenWork.render.293",undefined,learnerWorkspaceTextHy):''}</p>${editable?'':status}
    ${guide}${feedback}${prompt}${policy}${rubric(d)}
    ${editable?`<form data-writing-form><label>${uiText("learn.workspace.written-work.mountWrittenWork.render.296",undefined,learnerWorkspaceTextHy)}<textarea data-writing-text rows="10" maxlength="20000" lang="${esc(d.locale)}" spellcheck="${d.assistance.spellcheck===true}" autocomplete="off" autocorrect="off" autocapitalize="off">${esc(savedText)}</textarea></label><div class="written-foot"><p><span data-writing-count aria-live="polite"></span><span data-writing-target>${uiText("learn.workspace.written-work.mountWrittenWork.render.675",undefined,learnerWorkspaceTextHy)}${d.minWords}–${d.maxWords}</span></p>${status}</div><div class="row"><button type="submit" data-writing-submit>${returned?uiText("learn.workspace.written-work.mountWrittenWork.render.299",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.written-work.mountWrittenWork.render.300",undefined,learnerWorkspaceTextHy)}</button><button type="button" class="secondary" data-writing-save>${uiText("learn.workspace.written-work.mountWrittenWork.render.298",undefined,learnerWorkspaceTextHy)}</button><button type="button" data-writing-recover hidden>${uiText("learn.workspace.written-work.mountWrittenWork.render.301",undefined,learnerWorkspaceTextHy)}</button><button type="button" class="secondary" data-writing-reload hidden>${uiText("learn.workspace.written-work.mountWrittenWork.render.302",undefined,learnerWorkspaceTextHy)}</button></div></form>`:last?submitted:`<p>${uiText("learn.workspace.written-work.mountWrittenWork.render.303",undefined,learnerWorkspaceTextHy)}</p>`}
    <p class="subtle" data-writing-scope>${editable?`${uiText("learn.workspace.written-work.mountWrittenWork.render.676",undefined,learnerWorkspaceTextHy)} `:''}${uiText("learn.workspace.written-work.mountWrittenWork.render.678",undefined,learnerWorkspaceTextHy)}</p>
    ${history(editable?uiText("learn.workspace.written-work.mountWrittenWork.render.304",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.written-work.mountWrittenWork.render.308",undefined,learnerWorkspaceTextHy))}`);
  }
  if($('[data-writing-back]'))$('[data-writing-back]').onclick=list;
  if(editable){const input=$('[data-writing-text]');const count=()=>{$('[data-writing-count]').textContent=`${writtenWordCount(input.value)}${uiText("learn.workspace.written-work.mountWrittenWork.render.count.311",undefined,learnerWorkspaceTextHy)}`;};count();input.oninput=()=>{count();clearTimeout(timer);message(uiText("learn.workspace.written-work.mountWrittenWork.render.312",undefined,learnerWorkspaceTextHy));timer=setTimeout(()=>void flush(),750);};$('[data-writing-save]').onclick=()=>flush();$('[data-writing-form]').onsubmit=e=>{e.preventDefault();void submit();};$('[data-writing-recover]').onclick=()=>void recoverSubmission();$('[data-writing-reload]').onclick=()=>{if(!busy&&window.confirm(uiText("learn.workspace.written-work.mountWrittenWork.render.313",undefined,learnerWorkspaceTextHy)))void open(model.task.id);};controls();}
  if(canMark){const editorSequence=sequence;feedbackEditor=mountTeacherFeedback({root:$('[data-feedback-editor]'),supabase,context,model,initial:feedbackInitial,onReload:()=>void open(model.work.id),isCurrent:()=>current()&&sequence===editorSequence,
   onDenied:()=>{if(current()&&sequence===editorSequence){sequence++;model=null;feedbackInitial=null;shell('<p>Այս աշխատանքն այլևս հասանելի չէ։ Նորից բացեք ձեր հասանելի դասարանի աշխատանքները։</p>');}},
   onPublished:(next,receipt)=>{if(!current()||sequence!==editorSequence)return;model=next;feedbackInitial={...feedbackInitial,draft:null};teacherDirty=false;render();message(next.work.state==='changes_requested'?'Աշխատանքը վերադարձվել է աշակերտին։':'Գնահատումն ու մեկնաբանությունն ուղարկված են աշակերտին։');void Promise.resolve().then(()=>{if(current())return onReviewed({workId:model.work.id,receipt});}).catch(()=>{});}});}

 }
 function controls(){
  if(teacher||!current())return;
  const locked=busy||Boolean(pendingSubmission)||conflict;
  const input=$('[data-writing-text]');if(input)input.readOnly=locked;
  for(const selector of ['[data-writing-save]','[data-writing-submit]']){const button=$(selector);if(button){button.disabled=locked;button.hidden=Boolean(pendingSubmission)||conflict;}}
  const back=$('[data-writing-back]');if(back)back.disabled=locked;
  const recover=$('[data-writing-recover]');if(recover){recover.hidden=!pendingSubmission;recover.disabled=busy;}
  const reload=$('[data-writing-reload]');if(reload){reload.hidden=!conflict;reload.disabled=busy;}
 }
 async function flush(duringSubmit=false){
  clearTimeout(timer);if(teacher||!current())return true;
  if(pendingSubmission||(busy&&!duringSubmit))return false;
  if(!$('[data-writing-text]'))return true;
  if(conflict)return false;
  if(saving){if(!(await saving))return false;return flush(duringSubmit);}
  const input=$('[data-writing-text]'),text=input.value;if(text===savedText)return true;
  message(uiText("learn.workspace.written-work.mountWrittenWork.flush.314",undefined,learnerWorkspaceTextHy));const taskId=model.task.id,request=sequence;
  saving=(async()=>{try{const data=await api('save',{taskId,text,expectedRevision:model.work?.revision??0});if(!current()||request!==sequence)return false;model=data;savedText=text;message(input.value===text?uiText("learn.workspace.written-work.mountWrittenWork.flush.315",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.written-work.mountWrittenWork.flush.316",undefined,learnerWorkspaceTextHy));return true;}catch(e){if(current()&&request===sequence){conflict=e.code==='written_conflict';message((rateLimitMessage(e) ?? (e.message)),true);controls();}return false;}})();
  const success=await saving;saving=null;if(success&&current()&&input.value!==savedText)return flush(duringSubmit);return success;
 }
 async function recoverSubmission(){
  if(busy||!current()||!pendingSubmission)return;
  busy=true;controls();message(uiText("learn.workspace.written-work.mountWrittenWork.recoverSubmission.317",undefined,learnerWorkspaceTextHy));
  const pending=pendingSubmission,request=sequence,observation=beginClientFailure(supabase,'writing_submit');
  try{
   const data=await api('open',{taskId:pending.taskId});
   if(!current()||request!==sequence||pending!==pendingSubmission)return;
   if(data.task.id!==pending.taskId)throw new Error('written_recovery_context');
   // Immutable history confirms the submitted text even if a teacher has already
   // reviewed/returned it. Never replay a mutation merely to discover its outcome.
   const confirmed=data.submissions.some(s=>!pending.submissionIds.includes(s.id)&&s.text===pending.text);
   if(confirmed){pendingSubmission=null;model=data;savedText=data.draftText;conflict=false;render();message(uiText("learn.workspace.written-work.mountWrittenWork.recoverSubmission.318",undefined,learnerWorkspaceTextHy));return;}
   const unchanged=data.work?.revision===pending.expectedRevision&&data.work?.currentSubmissionId===pending.previousSubmissionId&&data.draftText===pending.text&&!data.readOnly&&['draft','changes_requested'].includes(data.work?.state);
   observation.report('write_unconfirmed');
   pendingSubmission=null;
   if(unchanged){model=data;conflict=false;message(uiText("learn.workspace.written-work.mountWrittenWork.recoverSubmission.319",undefined,learnerWorkspaceTextHy),true);}
   else{conflict=true;message(uiText("learn.workspace.written-work.mountWrittenWork.recoverSubmission.320",undefined,learnerWorkspaceTextHy),true);}
  }catch(rateError){if(current()&&request===sequence&&pending===pendingSubmission){if(!rateLimitMessage(rateError))observation.report('write_unconfirmed');message((rateLimitMessage(rateError) ?? (uiText("learn.workspace.written-work.mountWrittenWork.recoverSubmission.321",undefined,learnerWorkspaceTextHy))),true);}}
  finally{busy=false;controls();if(current()&&request===sequence){const next=pendingSubmission?$('[data-writing-recover]'):conflict?$('[data-writing-reload]'):$('[data-writing-message]');if(next){if(next.matches('[data-writing-message]'))next.tabIndex=-1;next.focus();}}}
 }
 async function submit(){
  if(busy||pendingSubmission||!current()||conflict)return;
  busy=true;controls();const request=sequence;
  try{
   if(!(await flush(true))||!current()||request!==sequence)return;
   const text=$('[data-writing-text]').value;if(!writtenWordCount(text)){message(uiText("learn.workspace.written-work.mountWrittenWork.submit.322",undefined,learnerWorkspaceTextHy),true);return;}
   pendingSubmission={taskId:model.task.id,text,expectedRevision:model.work?.revision??0,previousSubmissionId:model.work?.currentSubmissionId??null,submissionIds:model.submissions.map(s=>s.id)};
   controls();message(uiText("learn.workspace.written-work.mountWrittenWork.submit.323",undefined,learnerWorkspaceTextHy));
   const data=await api('submit',{taskId:pendingSubmission.taskId,text,expectedRevision:pendingSubmission.expectedRevision});
   if(!current()||request!==sequence)return;
   pendingSubmission=null;model=data;savedText=text;render();message(uiText("learn.workspace.written-work.mountWrittenWork.submit.324",undefined,learnerWorkspaceTextHy));showMessage();
  }catch(e){if(current()&&request===sequence){if(isRateBudgetRefusal(e)){pendingSubmission=null;message(rateLimitMessage(e),true);controls();return;}if(pendingSubmission){busy=false;await recoverSubmission();}else{message((rateLimitMessage(e) ?? (e.message)),true);controls();}}}
  finally{busy=false;controls();}
 }
 const navigate=async e=>{const link=e.target.closest?.('a[href]');if(!current()||!link||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||link.target==='_blank'||link.hasAttribute('download'))return;if(teacher){if(feedbackEditor.isPending?.()){e.preventDefault();e.stopImmediatePropagation();message('Նախ ստուգեք գնահատականի ուղարկման կարգավիճակը։',true);}return;}if(!dirty()&&!saving)return;e.preventDefault();e.stopImmediatePropagation();if(await flush())location.assign(link.href);};
 document.addEventListener('click',navigate,true);
 const beforeSignOut=e=>{if(!current())return;if(!teacher)e.detail.waitUntil(flush());else if(feedbackEditor.isPending?.()){e.preventDefault();message('Նախ ստուգեք գնահատականի ուղարկման կարգավիճակը։',true);}};
 document.addEventListener('haiedu-before-signout',beforeSignOut);
 if(teacher&&initialWorkId)void open(initialWorkId);else if(!teacher&&initialTaskId)void open(initialTaskId);else void list();
 const activity=event=>{if(teacher&&event.detail?.actorId===actorId&&current()&&!model&&!busy&&!dirty()&&!root.contains(document.activeElement))void list();};
 window.addEventListener('haiedu-assignment-activity',activity);
 const dispose=()=>{if(!alive)return;alive=false;feedbackEditor();feedbackInitial=null;pendingSubmission=null;authSubscription?.unsubscribe?.();sequence++;clearTimeout(timer);window.removeEventListener('haiedu-assignment-activity',activity);window.removeEventListener('beforeunload',unload);document.removeEventListener('click',navigate,true);document.removeEventListener('haiedu-before-signout',beforeSignOut);root.replaceChildren();model=null;savedText='';};
 authSubscription=supabase.auth?.onAuthStateChange?.((_event,session)=>{if(!session||session.user?.id!==actorId)dispose();})?.data?.subscription;
 if(!alive)authSubscription?.unsubscribe?.();
 dispose.flush=()=>flush();dispose.hasUnsaved=dirty;dispose.canLeave=canLeave;return dispose;
}
