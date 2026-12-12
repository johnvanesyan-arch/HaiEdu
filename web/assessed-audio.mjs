import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {reportPageFailure} from './client-failure-reporter.mjs';
import {rateLimitMessage} from './rate-budget-feedback.mjs';
// Assessed playback uses one server ledger per session/recording. Controls enforce
// the normal learner flow, not DRM or proof of attention. No transcript is sent.
export function mountAssessedAudio({root,stimulus,invoke,context,isCurrent=()=>true,onReady=()=>{},onEndUnscored=()=>{}}) {
 let live=true,busy=false,running=false,url=null,timer,state=stimulus.playback,playId=null,lastTime=0,pending=false;
 let queue=Promise.resolve();
 const clientId=crypto.randomUUID(),valid=()=>live&&isCurrent();
 const wrapper=document.createElement('section');wrapper.className='learning-audio assessed-audio';
 const title=document.createElement('p');title.textContent=stimulus.title;title.lang=stimulus.locale;
 const notice=document.createElement('p');notice.textContent=uiText('learning.assessedAudio.mountAssessedAudio.template.1', {value1: String(state.maximumPlays)}, learningTextHy);
 const questions=document.createElement('ol');questions.dataset.audioQuestions='';questions.style.overflowWrap='anywhere';
 const add=(parent,text)=>{const p=document.createElement('p');p.textContent=text;parent.append(p);};
 for(const q of stimulus.questions){
  const li=document.createElement('li');li.value=q.position;li.lang=stimulus.locale;add(li,q.promptHy);
  const options=q.type==='true_false'?[{content_hy:uiText('learning.assessedAudio.mountAssessedAudio.content_hy.literal.1', undefined, learningTextHy)}]:q.options;
  for(const o of options??[])add(li,`${o.option_key?o.option_key+'. ':''}${o.content_hy}`);
  const d=q.responseDefinition;
  if(q.type==='typed_fields')for(const f of d.fields)add(li,f.label+' ______');
  if(q.type==='exact_number')add(li,d.label+' ______');
  if(q.type==='matching'){for(const f of d.sources)add(li,f.label);add(li,d.targets.map(x=>x.label).join(' · '));}
  if(q.type==='ordering')for(const f of d.segments)add(li,f.label);
  questions.append(li);
 }
 const counter=document.createElement('p');counter.dataset.audioCount='';
 const button=document.createElement('button');button.type='button';button.dataset.audioPlay='';
 const pause=document.createElement('button');pause.type='button';pause.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.1', undefined, learningTextHy);pause.hidden=true;
 const end=document.createElement('button');end.type='button';end.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.2', undefined, learningTextHy);end.hidden=true;
 const audio=document.createElement('audio');audio.preload='none';audio.hidden=true;
 const progress=document.createElement('progress');progress.max=stimulus.durationMs;progress.value=0;progress.setAttribute('aria-label',uiText('learning.assessedAudio.mountAssessedAudio.literal.3', undefined, learningTextHy));progress.style.maxWidth='100%';
 const status=document.createElement('p');status.setAttribute('role','status');
 wrapper.append(title,notice,questions,counter,button,pause,progress,audio,status,end);root.append(wrapper);
 const render=()=>{
  if(!valid())return;
  counter.textContent=uiText('learning.assessedAudio.mountAssessedAudio.template.2', {value1: String(state.completedPlays), value2: String(state.maximumPlays), value3: String(state.remainingPlays)}, learningTextHy);
  button.disabled=busy||running||state.remainingPlays===0;
  button.textContent=!url?uiText('learning.assessedAudio.mountAssessedAudio.literal.4', undefined, learningTextHy):state.playId?uiText('learning.assessedAudio.mountAssessedAudio.literal.5', undefined, learningTextHy):state.completedPlays?uiText('learning.assessedAudio.mountAssessedAudio.literal.6', undefined, learningTextHy):uiText('learning.assessedAudio.mountAssessedAudio.literal.7', undefined, learningTextHy);
  pause.hidden=!running;pause.disabled=busy;end.hidden=!state.canEndUnscored;end.disabled=busy||running;
  onReady(state.completed===true&&!busy&&!running);
 };
 const call=async(action,payload={})=>{const result=await invoke('get-learning-audio',{...context,playbackPolicy:'assessed-recording-v1',action,...payload});if(!valid())throw new Error('stale_context');return result;};
 const event=(action,positionMs)=>call(action,{clientId,playId,positionMs});
 const serial=fn=>{const next=queue.catch(()=>{}).then(()=>{if(!valid())throw new Error('stale_context');return fn();});queue=next;return next;};
 const stop=()=>{running=false;clearInterval(timer);audio.pause();};
 const release=()=>{stop();audio.removeAttribute('src');audio.load();if(url){URL.revokeObjectURL(url);url=null;}};
 async function failure(){
  if(!valid())return;stop();status.textContent=uiText('learning.assessedAudio.failure.literal.1', undefined, learningTextHy);
  try{state=await serial(()=>call('failed'));}catch{}finally{if(valid()){busy=false;render();}}
 }
 const position=()=>Math.min(stimulus.durationMs,Math.max(0,Math.round(audio.currentTime*1000)));
 async function checkpoint(){
  if(!valid()||!running)return;
  // One checkpoint at a time. The server decides whether its lease expired;
  // a slow successful response must not create a client-reported interruption.
  if(pending)return;
  pending=true;const at=position();
  try{const result=await serial(()=>event('progress',at));if(valid())state=result;}
  catch{if(valid())void failure();}finally{pending=false;}
 }
 button.onclick=async()=>{
  if(!valid()||busy||running)return;busy=true;render();
  try{
   state=await call('state');
   if(state.remainingPlays===0)return;
   if(!url){
    status.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.8', undefined, learningTextHy);const blob=await call('load');
    if(!(blob instanceof Blob)||!['audio/mpeg','audio/wav'].includes(blob.type)||!blob.size)throw new Error('audio_unavailable');
    url=URL.createObjectURL(blob);audio.src=url;audio.load();status.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.9', undefined, learningTextHy);return;
   }
   playId=state.playId??crypto.randomUUID();state=await event('begin',state.resumePositionMs);
   if(state.playId!==playId)return;
   lastTime=state.resumePositionMs/1000;audio.currentTime=lastTime;audio.playbackRate=1;
   running=true;await audio.play();
   if(!valid()){stop();return;}
   timer=setInterval(()=>void checkpoint(),750);status.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.10', undefined, learningTextHy);
  }catch{if(valid())await failure();}finally{if(valid()){busy=false;render();}}
 };
 pause.onclick=async()=>{
  if(!valid()||busy||!running)return;busy=true;const at=position();stop();render();
  try{state=await serial(()=>event('pause',at));status.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.11', undefined, learningTextHy);}
  catch{await failure();}finally{if(valid()){busy=false;render();}}
 };
 end.onclick=async()=>{
  if(!valid()||busy||running)return;busy=true;render();
  try{await serial(()=>call('cancel'));if(valid()){release();onEndUnscored();}}
  catch(rateError){if(valid())status.textContent=(rateLimitMessage(rateError) ?? (uiText('learning.assessedAudio.mountAssessedAudio.literal.12', undefined, learningTextHy)));}finally{if(valid()){busy=false;render();}}
 };
 audio.addEventListener('timeupdate',()=>{if(!valid()||audio.seeking)return;lastTime=audio.currentTime;progress.value=position();});
 audio.addEventListener('seeking',()=>{if(Math.abs(audio.currentTime-lastTime)>.05)audio.currentTime=lastTime;});
 audio.addEventListener('ratechange',()=>{if(audio.playbackRate!==1)audio.playbackRate=1;});
 audio.addEventListener('ended',()=>{
  if(!valid()||!running)return;const at=position();stop();busy=true;render();
  void serial(()=>event('complete',at)).then(result=>{if(valid()){state=result;status.textContent=uiText('learning.assessedAudio.mountAssessedAudio.literal.13', undefined, learningTextHy);}}).catch(()=>failure()).finally(()=>{if(valid()){busy=false;render();}});
 });
 audio.addEventListener('error',()=>{if(valid()&&url){reportPageFailure('audio_load','audio_playback');void failure();}});
 render();
 return ()=>{live=false;button.onclick=pause.onclick=end.onclick=null;release();wrapper.remove();};
}
