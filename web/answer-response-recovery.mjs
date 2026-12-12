import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {beginClientFailure} from './client-failure-reporter.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
// A timeout is an unknown write outcome, never permission to change the answer.
export const learnerRequestTimeoutMs = 15000;
const uncertainMessage = uiText('learning.answer.uncertainMessage.literal.1', undefined, learningTextHy);
const conflictCodes = new Set(['answer_response_conflict','answer_result_unavailable','session_item_already_answered']);

const numericFormatHint = uiText('learning.answer.numericFormatHint.literal.1', undefined, learningTextHy);
const isNumericFormatRejection = error => error?.status === 422 && error?.code === 'invalid_numeric_format';

export function numericAnswerInput(label) {
  return `<label>${label}<input id="numericAnswer" inputmode="decimal" autocomplete="off" placeholder="${uiText('learning.answer.numericAnswerInput.attribute.1', undefined, learningTextHy)}" aria-describedby="numericAnswerFormat"><small id="numericAnswerFormat">${numericFormatHint}</small></label>`;
}

export function studentErrorMessage(code, status, unknown=false) {
  if(unknown) return uncertainMessage;
  if(isNumericFormatRejection({code,status})) return uiText('learning.answer.studentErrorMessage.literal.1', undefined, learningTextHy);
  if(conflictCodes.has(code)) return uiText('learning.answer.studentErrorMessage.literal.2', undefined, learningTextHy);
  if(status===401||status===403) return uiText('learning.answer.studentErrorMessage.literal.3', undefined, learningTextHy);
  if(status===429) return rateLimitMessage({status,code:'rate_limit_exceeded'});
  return uiText('learning.answer.studentErrorMessage.literal.4', undefined, learningTextHy);
}

async function failure(result,write=false) {
  const original=result.error;
  let code=result.data?.error??original?.error??original?.code;
  const context=original?.context;
  const status=Number(context?.status??original?.status??0);
  if(!code&&typeof context?.clone==='function') code=await context.clone().json().then(x=>x.error).catch(()=>null);
  const unknown=!status||status>=500||status===408;
  const error=Object.assign(new Error(rateLimitMessage(original) ?? (unknown&&!write?uiText('learning.answer.failure.literal.1', undefined, learningTextHy):studentErrorMessage(code,status,unknown))),{
    code,status,context,unknown,retryAfterSeconds:original?.retryAfterSeconds,retryable:!conflictCodes.has(code)&&status!==401&&status!==403,
  });
  return {...result,error};
}

export async function invokeLearnerFunction(supabase,name,options={}) {
  const controller=new AbortController(),timeout=options.timeout??learnerRequestTimeoutMs;
  const {beforeRequest,afterRequest,...sdkOptions}=options;
  const write=['submit-answer','submit-mastery-answer'].includes(name)&&!options.body?.saveDraft;
  let timer;
  const abort=()=>controller.abort();
  options.signal?.addEventListener('abort',abort,{once:true});
  if(options.signal?.aborted)abort();
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>{
    controller.abort();
    resolve({data:null,error:Object.assign(new Error(write?uncertainMessage:uiText('learning.answer.invokeLearnerFunction.error.literal.1', undefined, learningTextHy)),{
      code:'learner_request_timeout',unknown:true,retryable:true,status:0,
    })});
  },timeout);});
  try {
    const call=(async()=>{
      if(beforeRequest&&!(await beforeRequest()))return {stale:true};
      if(controller.signal.aborted)return {stale:true};
      let result;
      try {result=await invokeRateAware(supabase,name,{...sdkOptions,signal:controller.signal});}
      catch(error){result={data:null,error};}
      if(afterRequest&&!(await afterRequest()))return {stale:true};
      return result.error||result.data?.error?failure(result,write):result;
    })();
    return await Promise.race([call,deadline]);
  } finally {
    clearTimeout(timer);options.signal?.removeEventListener('abort',abort);
  }
}

export function createAnswerRequest(supabase,name,{body},{isCurrent=()=>true,timeout=learnerRequestTimeoutMs}={}) {
  // This copy includes response time and draft revision, and survives every retry.
  const snapshot=JSON.stringify(body);
  let flight=null,uncertain=false;
  const identity=()=>supabase.auth?.getSession?.().then(x=>x.data?.session?.user?.id??null).catch(()=>null)??Promise.resolve(null);
  const actor=identity();
  const request={
    get uncertain(){return uncertain;},
    send(){
      if(flight)return flight;
      flight=(async()=>{
        let initial;
        const observation=beginClientFailure(supabase,'answer_submit');
        const result=await invokeLearnerFunction(supabase,name,{body:JSON.parse(snapshot),timeout,
          beforeRequest:async()=>{initial=await actor;return isCurrent()&&initial===await identity();},
          afterRequest:async()=>isCurrent()&&initial===await identity(),
        });
        if(isNumericFormatRejection(result.error)) uncertain=false;
        else uncertain ||= result.error?.unknown===true;
        if(!result.stale&&result.error?.unknown===true&&isCurrent())observation.report('write_unconfirmed',result.error.status??0);
        return result;
      })().finally(()=>{flight=null;});
      return flight;
    },
  };
  return request;
}

const recoveryFeedback=new WeakMap();
export function showAnswerRecovery(form,feedback,request,result) {
  const error=result.error,locked=request.uncertain||conflictCodes.has(error?.code);
  form.toggleAttribute('data-answer-uncertain',locked);
  if(locked)form.dataset.answerUncertain='true';
  if(error?.retryable===false)form.dataset.answerBlocked='true';else delete form.dataset.answerBlocked;
  form.querySelectorAll('input,select,textarea,fieldset').forEach(control=>{control.disabled=locked;});
  const submit=form.querySelector('[type="submit"]');
  if(submit){
    submit.dataset.answerLabel??=submit.textContent;
    submit.disabled=error?.retryable===false;
    submit.textContent=locked?uiText('learning.answer.showAnswerRecovery.literal.1', undefined, learningTextHy):submit.dataset.answerLabel;
  }
  feedback.replaceChildren();feedback.className='feedback bad';
  // Presentation: an unknown outcome is not a failure (the answer may be recorded),
  // so it is styled as attention; a lost reply with no HTTP status is named as such.
  // clearAnswerRecovery removes the state when the result arrives.
  if(feedback.dataset){feedback.dataset.recovery=locked?'uncertain':'failed';recoveryFeedback.set(form,feedback);}
  if(locked&&error?.unknown&&!Number(error?.status)){
    const title=document.createElement('p');title.className='answer-recovery-title';title.textContent=uiText('learning.answer.showAnswerRecovery.literal.2', undefined, learningTextHy);feedback.appendChild(title);
  }
  const message=document.createElement('p');
  message.textContent=locked&&error?.retryable!==false?uncertainMessage:error?.message??studentErrorMessage(null,0,true);
  feedback.appendChild(message);
  if(!locked&&isNumericFormatRejection(error)) form.querySelector('#numericAnswer')?.focus();
  if(locked){
    const kept=document.createElement('p');kept.className='answer-recovery-kept';
    kept.textContent=uiText('learning.answer.showAnswerRecovery.literal.3', undefined, learningTextHy);feedback.appendChild(kept);
  }
  if(error?.retryable===false){
    const reload=document.createElement('button');reload.type='button';reload.textContent=uiText('learning.answer.showAnswerRecovery.literal.4', undefined, learningTextHy);
    reload.onclick=()=>window.location.reload();feedback.appendChild(reload);
  }
  return locked;
}

export function clearAnswerRecovery(form) {
  const feedback=recoveryFeedback.get(form);if(feedback?.dataset){delete feedback.dataset.recovery;recoveryFeedback.delete(form);}
  delete form.dataset.answerUncertain;
  delete form.dataset.answerBlocked;
  const submit=form.querySelector('[type="submit"]');
  if(submit?.dataset.answerLabel){submit.textContent=submit.dataset.answerLabel;delete submit.dataset.answerLabel;}
}

if(typeof window!=='undefined')window.addEventListener('beforeunload',event=>{
  if(document.querySelector('form[data-answer-uncertain="true"],form[data-answer-submitting="true"]')){
    event.preventDefault();event.returnValue='';
  }
});
