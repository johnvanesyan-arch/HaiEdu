import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {beginClientFailure} from './client-failure-reporter.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {assessmentRules,assessmentResultMarkup} from './assessment-reporting.mjs';
import { contextHref, escapeHtml as esc } from './learning-navigation.mjs';
import {practiceSelectionComplete,practiceSelectionMessage} from './practice-selection.mjs';
import { renderLearningStimulus } from './learning-stimulus.mjs';
import {decodeLearningAudio} from './learning-audio.mjs';
import {typedFieldsMarkup,collectTypedResponse} from './typed-fields-ui.mjs';
import {exactNumberMarkup,collectExactNumberResponse,showExactNumberError,clearExactNumberError} from './exact-number-ui.mjs';
import {arrangementMarkup,collectArrangementResponse,bindArrangement} from './arrangement-ui.mjs';
import {invokeLearnerFunction,createAnswerRequest,showAnswerRecovery,clearAnswerRecovery} from './answer-response-recovery.mjs';
import {focusHint,hintConflictMessage,hintRefreshLabel,invokeForHint} from './remediation-request.mjs';
import {captureFocusHandoff} from './keyboard-focus.mjs';
import {resumeExactSession,curriculumContinueUnavailable} from './curriculum-work.mjs';
const draftable=type=>['typed_fields','exact_number','matching','ordering'].includes(type);
const collectResponse=(root,item)=>item.type==='exact_number'?collectExactNumberResponse(root,item.responseDefinition,{draft:true}):item.type==='typed_fields'?collectTypedResponse(root,item.responseDefinition):collectArrangementResponse(root,item.type,item.responseDefinition);
// Server-owned counts, option presentation, scoring, help and original bound policy.
export function mountLearningPlayer({root,supabase,context,skills=[],mode,targetSkillId,expectedSessionId,isCurrent,onComplete,nextStep}) {
  let live=true, busy=false, session, current, started, serial=0, policy, saveTimer,disposeStimulus;
  const valid = () => live && isCurrent();
  const guardUnsaved = event => {
    if(!valid()||!current||current.answerAccepted)return;
    if(current.answerRequest?.uncertain||busy){event.preventDefault();event.returnValue='';return;}
    if(!draftable(current.item.type))return;
    let dirty=true;try{dirty=JSON.stringify(collectResponse(root,current.item))!==current.savedSignature;}catch{}
    if(dirty){event.preventDefault();event.returnValue='';}
  };
  window.addEventListener('beforeunload',guardUnsaved);
  const invoke = async(name,body) => {
    const audioObservation=beginClientFailure(supabase,'audio_load');
    // Bound stalled transport without racing the server's playback lease or
    // rejecting a healthy, slow initial state/begin response.
    const {data,error,response}=await invokeLearnerFunction(supabase,name,{body,...(name==='get-learning-audio'?{timeout:body.action==='load'?60000:15000}:{})});
    if(!valid())throw new Error('stale_context');
    if(error || data?.error){if(rateLimitMessage(error))throw error;const detail=data?.error??error?.error??(error?.context instanceof Response?await error.context.clone().json().then(x=>x.error).catch(()=>null):null);throw new Error(['typed_fields_draft_conflict','response_draft_conflict'].includes(detail)?uiText('learning.player.mountLearningPlayer.literal.1', undefined, learningTextHy):uiText('learning.player.mountLearningPlayer.literal.2', undefined, learningTextHy));}
    return name==='get-learning-audio'?decodeLearningAudio(data,response,body.action,audioObservation):data;
  };
  const missed={whole:false,skills:new Set()};
  const fail = error => { if(valid()) { const p=document.createElement('p');p.textContent=error.message;root.appendChild(p); } };
  async function serve(refreshed, focusHandoff) {
    clearTimeout(saveTimer);
    disposeStimulus?.();disposeStimulus=null;
    const request=++serial;
    const data=refreshed??await invoke('get-session-item',{sessionId:session.id});
    if(!valid() || request!==serial)return;
    if(data.complete){ current=null;finish(data,focusHandoff);return; }
    current=data;started=performance.now();
    if((data.session.mode??mode)!=='practice')missed.whole=false;
    else if(Number(data.session.position)===1){missed.whole=true;missed.skills.clear();}
    data.hintLevel=Number(data.remediation?.hintLevelUsed??0);
    const type=data.item.type;
    if(!['single_choice','true_false','typed_fields','exact_number','matching','ordering'].includes(type))throw new Error(uiText('learning.player.serve.literal.1', undefined, learningTextHy));
    const options=type==='true_false'?[{option_key:'true',content_hy:uiText('learning.player.serve.content_hy.literal.1', undefined, learningTextHy)},{option_key:'false',content_hy:uiText('learning.player.serve.content_hy.literal.2', undefined, learningTextHy)}]:data.item.options;
    const controls=type==='exact_number'?exactNumberMarkup(data.item.responseDefinition,data.responseDraft):type==='typed_fields'?typedFieldsMarkup(data.item.responseDefinition,data.responseDraft):['matching','ordering'].includes(type)?arrangementMarkup(type,data.item.responseDefinition,data.responseDraft):options.map(o=>`<label class="option"><input type="radio" name="answer" value="${esc(o.option_key)}" required> ${esc(o.content_hy)}</label>`).join('');
    // One line states the rules; the detail unfolds under it. The question comes first,
    // except that a mastery check opens on its rules because its result counts.
    const rulesFirst=(data.session.mode??mode)==='mastery_check'&&!(Number(data.session.position)>1);
    const rulesLine=uiText('learning.player.serve.text.6', {value1: String(policy.plannedQuestionCount), value2: String(policy.minimumPercent == null ? "" : uiText('learning.player.serve.template.1', {value1: String(policy.minimumPercent)}, learningTextHy)), value3: String(policy.hintsAllowed ? uiText('learning.player.serve.literal.2', undefined, learningTextHy) : uiText('learning.player.serve.literal.3', undefined, learningTextHy))}, learningTextHy);
    const rulesDetail=assessmentRules(policy,skills);
    const rules=rulesDetail?`<details class="student-rule-details student-player-rules" data-testid="session-rules"${rulesFirst?' open':''}><summary>${rulesLine}</summary>${rulesDetail}</details>`:`<p class="student-player-rules" data-testid="session-rules">${rulesLine}</p>`;
    root.innerHTML=`<section class="card student-task-card">${rulesFirst?rules:''}<h2 tabindex="-1">${uiText('learning.player.serve.text.7', {value1: String(data.session.position), value2: String(data.session.total)}, learningTextHy)}</h2>${Number(data.session.total)>0&&Number(data.session.position)>0?`<span class="learning-progress" aria-hidden="true"><span style="width:${Math.min(100,Math.round(Number(data.session.position)/Number(data.session.total)*100))}%"></span></span>`:''}${data.skill?.nameHy?`<p class="learning-skill">${esc(data.skill.nameHy)}</p>`:''}<p>${esc(data.item.promptHy)}</p>${data.item.taskSet?`<p data-task-set>${uiText('learning.player.serve.text.3', {value1: String(esc(data.item.taskSet.title)), value2: String(esc(data.item.taskSet.position)), value3: String(esc(data.item.taskSet.total))}, learningTextHy)}</p>`:''}<div id="governedStimulus"></div><form><fieldset><legend class="sr-only">${uiText('learning.player.serve.text.8', undefined, learningTextHy)}</legend>${controls}</fieldset><p data-draft-status role="status"></p><button type="submit">${uiText('learning.player.serve.text.9', undefined, learningTextHy)}</button></form><div class="student-answer-panel" data-answer-panel><div data-feedback role="status"></div>${data.remediation.available?`<section id="governedHelp" data-help-content tabindex="-1" aria-labelledby="governedHelpTitle" hidden></section><button type="button" data-help aria-controls="governedHelp"${data.hintLevel>=3?' disabled':''}>${uiText('learning.player.serve.text.4', undefined, learningTextHy)}</button>`:''}</div><div data-next></div>${rulesFirst?'':rules}</section>`;
    data.audioReady=data.item.stimulus?.kind!=='audio';
    disposeStimulus=renderLearningStimulus(root.querySelector('#governedStimulus'),data.item.stimulus,{
      invoke,context:{sessionId:session.id,sessionItemId:data.sessionItemId},isCurrent:()=>valid()&&current===data,
      onReady:ready=>{data.audioReady=ready;root.querySelector('button[type="submit"]').disabled=!ready||Boolean(data.answerAccepted)||Boolean(data.helpPending);},
      onEndUnscored:()=>{disposeStimulus?.();disposeStimulus=null;current=null;root.innerHTML=`<p>${uiText('learning.player.serve.onEndUnscored.text.1', undefined, learningTextHy)}</p><button type="button">${uiText('learning.player.serve.onEndUnscored.text.2', undefined, learningTextHy)}</button>`;root.querySelector('button').onclick=onComplete;},
    });
    if(['matching','ordering'].includes(type))bindArrangement(root.querySelector('[data-arrangement]'),type,data.item.responseDefinition);
    if(draftable(type))data.savedSignature=JSON.stringify(collectResponse(root,data.item));
    root.querySelector('form').addEventListener('submit',event=>{event.preventDefault();void answer();});
    if(draftable(type))root.querySelector('form').addEventListener('input',()=>{if(type==='exact_number')clearExactNumberError(root);clearTimeout(saveTimer);root.querySelector('[data-draft-status]').textContent=uiText('learning.player.serve.literal.4', undefined, learningTextHy);saveTimer=setTimeout(()=>{saveDraft(data).catch(error=>{if(valid()&&current===data&&type==='exact_number'&&error.message?.startsWith('exact_number_response_'))showExactNumberError(root,error,{focus:false});else fail(error);});},600);});
    root.querySelector('[data-help]')?.addEventListener('click',()=>void help());
    focusHandoff?.move(root.querySelector('h2'));
  }
  // The result, then the one next step the server's fresh progress reply allows. If that
  // reply does not arrive, the way back to the course page still works.
  function finish(data,focusHandoff) {
    // Only practice names its mistakes, and only when every answer was given in this sitting.
    const again=missed.whole?[...missed.skills]:[];
    const result=assessmentResultMarkup(data.assessmentResult,{hideUnassessed:true});
    const {correct,answered,percent}=data.summary??{};
    const share=Number.isFinite(Number(percent))?Math.min(100,Math.max(0,Number(percent))):null;
    root.innerHTML=`<section class="card student-task-card student-session-result" data-testid="session-result"><h2 tabindex="-1">${uiText('learning.player.serve.text.1', undefined, learningTextHy)}</h2>${result || `<p class="student-session-score">${esc(correct)} / ${esc(answered)}</p>${share===null?'':`<span class="learning-progress" aria-hidden="true"><span style="width:${share}%"></span></span><p>${uiText('learning.player.finish.text.1', {value1: String(esc(percent))}, learningTextHy)}</p>`}`}${again.length?`<div class="student-session-again" data-testid="session-practise-again"><h3>${uiText('learning.player.finish.text.3', undefined, learningTextHy)}</h3><ul>${again.map(name=>`<li>${esc(name)}</li>`).join('')}</ul></div>`:''}<div data-testid="session-next-step" aria-live="polite"></div><button type="button" data-testid="session-finish">${uiText('learning.player.serve.text.2', undefined, learningTextHy)}</button></section>`;
    const back=root.querySelector('[data-testid=session-finish]'),slot=root.querySelector('[data-testid=session-next-step]');
    back.onclick=onComplete;
    focusHandoff?.move(root.querySelector('h2'));
    if(!nextStep)return;
    const request=serial;
    Promise.resolve().then(()=>nextStep(session.id)).then(next=>{
      if(!next||!valid()||request!==serial||!slot.isConnected)return;
      if(next.checkNote||next.weakSkills?.length)slot.insertAdjacentHTML('beforebegin',`<div class="student-session-again" data-testid="session-weak-skills">${next.checkNote?`<p>${esc(next.checkNote)}</p>`:''}${next.weakSkills?.length?`<h3>${uiText('learning.player.finish.text.3', undefined, learningTextHy)}</h3><ul>${next.weakSkills.map(name=>`<li>${esc(name)}</li>`).join('')}</ul>`:''}</div>`);
      if(!next.title)return;
      slot.innerHTML=`<p class="student-context">${uiText('learning.player.finish.text.2', undefined, learningTextHy)}</p><h3>${esc(next.title)}</h3>${next.description?`<p>${esc(next.description)}</p>`:''}${next.href?`<a class="button-link" data-testid="session-next-action" href="${esc(next.href)}">${esc(next.action)}</a>`:''}`;
      if(next.href)back.classList.add('ghost');
    }).catch(()=>{});
  }
  async function saveDraft(item) {
    clearTimeout(saveTimer);
    const response=collectResponse(root,item.item),signature=JSON.stringify(response);
    item.saveQueue=(item.saveQueue??Promise.resolve()).catch(()=>{}).then(async()=>{
      if(!valid()||current!==item||item.answerAccepted||signature===item.savedSignature)return;
      root.querySelector('[data-draft-status]').textContent=uiText('learning.player.saveDraft.literal.1', undefined, learningTextHy);
      const data=await invoke(item.session.mode==='mastery_check'?'submit-mastery-answer':'submit-answer',{sessionId:session.id,sessionItemId:item.sessionItemId,itemId:item.item.id,response,saveDraft:true,draftRevision:item.draftRevision??0});
      if(!valid()||current!==item)return;
      item.draftRevision=data.draftRevision;item.savedSignature=signature;
      root.querySelector('[data-draft-status]').textContent=signature===JSON.stringify(collectResponse(root,item.item))?uiText('learning.player.saveDraft.literal.2', undefined, learningTextHy):uiText('learning.player.saveDraft.literal.3', undefined, learningTextHy);
    }).catch(error=>{if(valid()&&current===item)root.querySelector('[data-draft-status]').textContent=uiText('learning.player.saveDraft.literal.4', undefined, learningTextHy);throw error;});
    return item.saveQueue;
  }
  async function answer() {
    if(busy || !valid() || current?.answerAccepted || !current?.audioReady)return;
    const value=root.querySelector('input[name="answer"]:checked')?.value;
    const typed=draftable(current.item.type);
    if(!typed&&!value)return;
    if(current.item.type==='exact_number'&&!current.answerRequest){
      try{collectExactNumberResponse(root,current.item.responseDefinition);}catch(error){showExactNumberError(root,error);return;}
      clearExactNumberError(root);
    }
    const form=root.querySelector('form'),focusHandoff=captureFocusHandoff(form);
    busy=true;const item=current;form.dataset.answerSubmitting='true';root.querySelector('button[type="submit"]').disabled=true;root.querySelector('fieldset').disabled=true;
    try {
      if(typed&&!item.answerRequest)await saveDraft(item);
      if(!valid()||current!==item)return;
      const request=item.answerRequest??=createAnswerRequest(supabase,current.session.mode==='mastery_check'?'submit-mastery-answer':'submit-answer',{
        body:{sessionId:session.id,sessionItemId:item.sessionItemId,itemId:item.item.id,response:typed?collectResponse(root,item.item):{value},...(typed?{draftRevision:item.draftRevision??0}:{}),responseTimeMs:Math.round(performance.now()-started)},
      },{isCurrent:()=>valid()&&current===item});
      const {data,error,stale}=await request.send();
      if(!valid() || current!==item)return;
      if(stale)return;
      if(error){
        if(item.item.type==='exact_number'&&!request.uncertain&&error.code?.startsWith('exact_number_response_')){
          item.answerRequest=null;clearAnswerRecovery(form);root.querySelector('fieldset').disabled=false;root.querySelector('button[type="submit"]').disabled=!item.audioReady;showExactNumberError(root,error);return;
        }
        const locked=showAnswerRecovery(form,root.querySelector('[data-feedback]'),request,{error});
        if(!locked)item.answerRequest=null;
        if(root.querySelector('[data-help]'))root.querySelector('[data-help]').disabled=locked||(!item.refreshHint&&item.hintLevel>=3);
        focusHandoff.move(root.querySelector('button[type="submit"]'));
        return;
      }
      clearAnswerRecovery(form);item.answerRequest=null;
      item.answerAccepted=true;
      if(data.revealCorrect!==false&&data.grading?.correct===false&&item.skill?.nameHy)missed.skills.add(item.skill.nameHy);
      // The used button leaves, so «next» is the only main action.
      root.querySelector('button[type="submit"]').hidden=true;
      const helpButton=root.querySelector('[data-help]');
      if(helpButton){
        const afterMistake=data.grading?.correct===false&&data.session?.status==='active'&&!item.helpMissing;
        helpButton.hidden=!afterMistake;
        helpButton.disabled=!afterMistake||(!item.refreshHint&&item.hintLevel>=3);
        root.querySelector('[data-help-content]').hidden=true;
        if(afterMistake&&!helpButton.disabled&&!item.refreshHint)helpButton.textContent=uiText('learning.player.answer.literal.1', undefined, learningTextHy);
      }
      disposeStimulus?.();disposeStimulus=null;
      const feedback=root.querySelector('[data-feedback]');
      // Outcome colour only; the wording and grading data are unchanged.
      const components=typed&&item.item.type!=='exact_number';
      feedback.dataset.outcome=data.revealCorrect===false?'accepted':components?(data.grading.correctComponents>=data.grading.requiredComponents?'correct':data.grading.correctComponents>0?'partial':'incorrect'):data.grading?.correct?'correct':'incorrect';
      root.querySelector('[data-answer-panel]').dataset.outcome=feedback.dataset.outcome;
      feedback.textContent=data.revealCorrect===false?uiText('learning.player.answer.literal.2', undefined, learningTextHy):components?uiText('learning.player.answer.template.1', {value1: String(item.item.type==='matching'?uiText('learning.player.answer.literal.3', undefined, learningTextHy):item.item.type==='ordering'?uiText('learning.player.answer.literal.4', undefined, learningTextHy):uiText('learning.player.answer.literal.5', undefined, learningTextHy)), value2: String(data.grading.correctComponents), value3: String(data.grading.requiredComponents), value4: String(Number(data.grading.score.toFixed(2)))}, learningTextHy):data.grading?.correct?uiText('learning.player.answer.literal.6', undefined, learningTextHy):uiText('learning.player.answer.literal.7', undefined, learningTextHy);
      const next=document.createElement('button');next.type='button';next.textContent=uiText('learning.player.answer.literal.8', undefined, learningTextHy);next.onclick=()=>{
        if(busy)return;
        const nextFocus=captureFocusHandoff(root);busy=true;
        serve(undefined,nextFocus).catch(error=>{fail(error);nextFocus.move(next);}).finally(()=>{nextFocus.cancel();busy=false;});
      };root.querySelector('[data-next]').appendChild(next);
      focusHandoff.move(next);
    }catch(error){fail(error);if(valid()&&current===item){root.querySelector('button[type="submit"]').disabled=!item.audioReady;root.querySelector('fieldset').disabled=false;}}
    finally{focusHandoff.cancel();delete form.dataset.answerSubmitting;busy=false;}
  }
  function displayHelp({titleHy,strategyHy,contentHy,noteHy}) {
    const panel=root.querySelector('[data-help-content]');
    panel.innerHTML=`<h3 id="governedHelpTitle">${esc(titleHy||uiText('learning.player.displayHelp.literal.1', undefined, learningTextHy))}</h3>${[...new Set([strategyHy,contentHy,noteHy].map(text=>text?.trim()).filter(Boolean))].map(text=>`<p>${esc(text)}</p>`).join('')}`;
    panel.hidden=false;
    focusHint(panel);
  }
  async function help() {
    const item=current,button=root.querySelector('[data-help]');
    if(busy||!valid()||item?.answerRequest?.uncertain||!button||button.hidden||button.disabled)return;
    busy=true;button.disabled=true;
    const isCurrent=()=>valid()&&current===item;
    const refreshing=item.refreshHint;
    const freshPreAnswer=!refreshing&&!item.answerAccepted;
    const priorAudioReady=item.audioReady;
    const responseControls=[];
    const identity=async()=>{try{return (await supabase.auth.getSession()).data?.session?.user?.id??null;}catch{return null;}};
    let actor;
    const sameActor=async()=>isCurrent()&&(!freshPreAnswer||(Boolean(actor)&&actor===await identity()));
    if(freshPreAnswer){
      // Capture one stable response before the pending debounce can save an
      // older draft or the learner can edit during the hint request.
      clearTimeout(saveTimer);item.helpPending=true;
      root.querySelector('form').querySelectorAll('fieldset,input,select,textarea,button').forEach(control=>{
        responseControls.push([control,control.disabled]);control.disabled=true;
      });
    }
    try{
      if(freshPreAnswer){
        actor=await identity();
        if(!(await sameActor()))return;
        if(draftable(item.item.type))await saveDraft(item);
        if(!(await sameActor()))return;
      }
      const {data,error,stale}=await invokeForHint(supabase,refreshing?'get-session-item':'get-remediation-help',{
        sessionId:session.id,
        ...(refreshing?{}:{sessionItemId:item.sessionItemId,hintState:{level:item.hintLevel,afterAnswer:Boolean(item.answerAccepted)}}),
      },isCurrent);
      if(stale||!(await sameActor()))return;
      if(error)throw error;
      if(refreshing){
        item.refreshHint=false;
        if(data.complete||data.sessionItemId!==item.sessionItemId){
          await serve(data);
          root.querySelector('h2')?.focus();
          return;
        }
        item.hintLevel=Number(data.remediation?.hintLevelUsed??0);
        displayHelp({titleHy:uiText('learning.player.help.titleHy.literal.1', undefined, learningTextHy),contentHy:uiText('learning.player.help.contentHy.literal.1', undefined, learningTextHy)});
      }else{
        item.hintLevel=data.level;
        displayHelp(data);
      }
      button.textContent=item.hintLevel===1?uiText('learning.player.help.literal.1', undefined, learningTextHy):item.hintLevel===2?uiText('learning.player.help.literal.2', undefined, learningTextHy):item.hintLevel>=3?uiText('learning.player.help.literal.3', undefined, learningTextHy):uiText('learning.player.help.literal.4', undefined, learningTextHy);
    }catch(error){
      if(!(await sameActor()))return;
      // No authored help exists for this question; retrying cannot succeed.
      if(error?.code==='remediation_guide_missing'){
        item.helpMissing=true;button.hidden=true;
        displayHelp({titleHy:uiText('learning.player.help.titleHy.literal.5', undefined, learningTextHy),contentHy:uiText('learning.player.help.contentHy.literal.4', undefined, learningTextHy)});
        return;
      }
      const blankDraftRequired=error?.code==='pre_answer_help_requires_blank_draft';
      item.refreshHint ||= error?.code==='hint_state_conflict';
      displayHelp({
        titleHy:blankDraftRequired?uiText('learning.player.help.titleHy.literal.2', undefined, learningTextHy):item.refreshHint?uiText('learning.player.help.titleHy.literal.3', undefined, learningTextHy):uiText('learning.player.help.titleHy.literal.4', undefined, learningTextHy),
        contentHy:blankDraftRequired?uiText('learning.player.help.contentHy.literal.2', undefined, learningTextHy):error?.code==='hint_state_conflict'?hintConflictMessage:uiText('learning.player.help.contentHy.literal.3', undefined, learningTextHy),
      });
      button.textContent=item.refreshHint?hintRefreshLabel:uiText('learning.player.help.literal.5', undefined, learningTextHy);
    }finally{
      delete item.helpPending;
      if(isCurrent()){
        responseControls.forEach(([control,disabled])=>{control.disabled=disabled;});
        // Audio may become ready (or unavailable) while help has the controls
        // frozen. Preserve that later readiness instead of restoring stale UI.
        if(freshPreAnswer&&item.audioReady!==priorAudioReady)root.querySelector('button[type="submit"]').disabled=!item.audioReady||Boolean(item.answerAccepted);
        button.disabled=Boolean(item.helpMissing)||(!item.refreshHint&&item.hintLevel>=3);
      }
      busy=false;
    }
  }
  root.innerHTML=`<p>${uiText('learning.player.mountLearningPlayer.text.1', undefined, learningTextHy)}</p>`;
  const launch=expectedSessionId!==undefined
    ?resumeExactSession(body=>invoke('manage-curriculum-work',body),{id:expectedSessionId,context,mode})
    :invoke('start-learning-session',{enrollmentId:context.enrollmentId,curriculumReleaseId:context.curriculumReleaseId,unitId:context.unitId,mode,...(targetSkillId?{targetSkillId}:{})});
  launch
    .then(async data=>{
      if(!valid())return;
      if(expectedSessionId!==undefined&&(data?.session?.id!==expectedSessionId||data.session.mode!==mode))throw Error(uiText('learning.player.mountLearningPlayer.literal.3', undefined, learningTextHy));
      if(practiceSelectionComplete(data,mode)){
        const message=practiceSelectionMessage;
        root.innerHTML=`<section class="card student-task-card practice-selection-complete" data-testid="practice-selection-complete" aria-labelledby="practiceSelectionTitle"><h2 id="practiceSelectionTitle">${esc(message.title)}</h2><p role="status">${esc(message.description)}</p><a class="button-link" href="${esc(contextHref(context,'course')+'#courseSkills')}">${esc(message.chooseSkill)}</a></section>`;
        return;
      }
      if(!data?.session?.id)throw new Error(uiText('learning.player.mountLearningPlayer.literal.4', undefined, learningTextHy));
      session=data.session;const status=await invoke('get-mastery-check-status',{sessionId:session.id});policy=status.assessmentPolicy;if(!policy)throw new Error(uiText('learning.player.mountLearningPlayer.literal.5', undefined, learningTextHy));return serve();
    }).catch(error=>{
      if(expectedSessionId===undefined){fail(error);return;}
      if(valid())root.innerHTML=`<p role="status">${esc(rateLimitMessage(error)||curriculumContinueUnavailable)}</p><a class="button-link ghost" href="${esc(contextHref(context,'course'))}">${uiText('learning.player.mountLearningPlayer.text.2', undefined, learningTextHy)}</a>`;
    });
  return ()=>{live=false;++serial;clearTimeout(saveTimer);disposeStimulus?.();window.removeEventListener('beforeunload',guardUnsaved);root.replaceChildren();};
}
