import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
export function mountTaskSetPreview({root,reference,invoke,context,isCurrent,render}){
 let live=true,dispose;
 const current=()=>live&&isCurrent();
 root.textContent=uiText('learning.taskSet.mountTaskSetPreview.literal.1', undefined, learningTextHy);
 void invoke('get-learning-task-set',{action:'preview',itemId:context.itemId}).then(data=>{
  if(!current())return;
  if(data.taskSet?.id!==reference.taskSetVersionId||!data.stimulus||data.stimulus.kind==='task_set')throw new Error(uiText('learning.taskSet.mountTaskSetPreview.literal.2', undefined, learningTextHy));
  root.replaceChildren();
  const label=document.createElement('p'),source=document.createElement('div');
  label.textContent=uiText('learning.taskSet.mountTaskSetPreview.template.1', {value1: String(data.taskSet.title), value2: String(data.taskSet.position), value3: String(data.taskSet.total)}, learningTextHy);
  root.append(label,source);dispose=render(source,data.stimulus,{invoke,context,isCurrent:current});
 }).catch(()=>{if(current()){root.textContent=uiText('learning.taskSet.mountTaskSetPreview.literal.3', undefined, learningTextHy);root.setAttribute('role','alert');}});
 return ()=>{live=false;dispose?.();root.replaceChildren();};
}
