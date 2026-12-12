import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {reportPageFailure} from './client-failure-reporter.mjs';
// Short private recordings are fetched through the authenticated Edge handler.
// No object path, storage token, transcript or signed URL enters the page.
import {mountAssessedAudio} from './assessed-audio.mjs';
export function decodeLearningAudio(data,response,action,observation){
 if(!['load','preview'].includes(action))return data;
 const mime=response?.headers?.get('X-HaiEdu-Audio-Type');
 if(!(data instanceof Blob)||data.type!=='application/octet-stream'||!data.size||data.size>8388608||!['audio/mpeg','audio/wav'].includes(mime)){observation?.report('invalid_response',200);throw new Error(uiText('learning.audio.decodeLearningAudio.literal.1', undefined, learningTextHy));}
 return data.slice(0,data.size,mime);
}
export function mountLearningAudio(options){
 if(options.stimulus.playbackPolicy==='assessed-recording-v1')return mountAssessedAudio(options);
 const {root,stimulus,invoke,context,isCurrent=()=>true,onReady=()=>{}}=options;
 let live=true,busy=false,url=null,serial=0,queue=Promise.resolve(),completed=stimulus.completed===true,failed=false;
 const preview=Boolean(context.itemId),valid=()=>live&&isCurrent();
 const wrapper=document.createElement('section');wrapper.className='learning-audio';
 const title=document.createElement('p');title.textContent=stimulus.title||uiText('learning.audio.mountLearningAudio.literal.1', undefined, learningTextHy);
 if(stimulus.locale)title.lang=stimulus.locale;
 const notice=document.createElement('p');notice.textContent=uiText('learning.audio.mountLearningAudio.literal.2', undefined, learningTextHy);
 const button=document.createElement('button');button.type='button';button.textContent=uiText('learning.audio.mountLearningAudio.literal.3', undefined, learningTextHy);
 const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.style.width='100%';audio.setAttribute('aria-label',stimulus.title||uiText('learning.audio.mountLearningAudio.literal.4', undefined, learningTextHy));audio.hidden=true;
 const status=document.createElement('p');status.setAttribute('role','status');
 wrapper.append(title,notice,button,audio,status);root.append(wrapper);
 const ready=value=>{if(valid())onReady(value);};
 ready(preview||completed);
 const call=async action=>{const data=await invoke('get-learning-audio',{...context,action});if(!valid())throw new Error('stale_context');return data;};
 const release=()=>{audio.pause();audio.removeAttribute('src');audio.load();if(url){URL.revokeObjectURL(url);url=null;}};
 function error(){if(!valid())return;failed=true;completed=false;ready(false);status.textContent=uiText('learning.audio.error.literal.1', undefined, learningTextHy);button.disabled=false;button.textContent=uiText('learning.audio.error.literal.2', undefined, learningTextHy);}
 const record=action=>{queue=queue.catch(()=>{}).then(()=>{if(valid()&&!preview)return call(action);}).catch(e=>{if(valid())error();throw e;});return queue;};
 button.onclick=async()=>{
  if(busy||!valid())return;busy=true;button.disabled=true;ready(false);status.textContent=uiText('learning.audio.mountLearningAudio.literal.5', undefined, learningTextHy);const request=++serial;
  release();failed=false;
  try{
   const blob=await call(preview?'preview':'load');
   if(!valid()||request!==serial)return;
   if(!(blob instanceof Blob)||!['audio/mpeg','audio/wav'].includes(blob.type)||!blob.size)throw new Error('audio_unavailable');
   url=URL.createObjectURL(blob);audio.src=url;audio.hidden=false;audio.load();button.textContent=uiText('learning.audio.mountLearningAudio.literal.6', undefined, learningTextHy);status.textContent=uiText('learning.audio.mountLearningAudio.literal.7', undefined, learningTextHy);ready(preview||completed);
  }catch{if(valid()&&request===serial){error();if(!preview)await record('failed').catch(()=>{});}}
  finally{busy=false;if(valid()&&request===serial)button.disabled=false;}
 };
 audio.addEventListener('playing',()=>{if(valid()&&!failed){status.textContent=uiText('learning.audio.mountLearningAudio.literal.8', undefined, learningTextHy);if(!preview)void record('started').catch(()=>{});}});
 audio.addEventListener('ended',()=>{if(!valid()||failed)return;void record('completed').then(()=>{if(valid()&&!failed){completed=true;ready(true);status.textContent=uiText('learning.audio.mountLearningAudio.literal.9', undefined, learningTextHy);}}).catch(()=>{});});
 audio.addEventListener('error',()=>{if(!valid()||!url)return;reportPageFailure('audio_load','audio_playback');error();if(!preview)void record('failed').catch(()=>{});});
 // This replayable practice policy uses normal speed. Controls are usability
 // conditions, not DRM or proof that a person paid attention.
 audio.addEventListener('ratechange',()=>{if(audio.playbackRate!==1)audio.playbackRate=1;});
 return ()=>{live=false;++serial;button.onclick=null;release();wrapper.remove();};
}
