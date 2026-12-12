import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {ARRANGEMENT_VERSIONS,validateArrangementDefinition,validateArrangementResponse} from './arrangement-contract.mjs';
const blank=`<option value="">${uiText('learning.arrangement.blank.text.1', undefined, learningTextHy)}</option>`;
export function arrangementMarkup(type,definition,draft=null,disabled=false) {
 validateArrangementDefinition(type,definition);
 if(draft)validateArrangementResponse(type,definition,draft);
 const matching=type==='matching',choices=matching?definition.targets:definition.segments;
 const rows=matching?definition.sources:definition.segments.map((_,i)=>({id:String(i),label:uiText('learning.arrangement.arrangementMarkup.label.template.1', {value1: String(i+1)}, learningTextHy)}));
 return `<div data-arrangement="${type}"><p>${matching?(definition.cardinality==='one_to_one'?uiText('learning.arrangement.arrangementMarkup.literal.1', undefined, learningTextHy):uiText('learning.arrangement.arrangementMarkup.literal.2', undefined, learningTextHy)):uiText('learning.arrangement.arrangementMarkup.literal.3', undefined, learningTextHy)}</p>${rows.map((row,i)=>{
  const value=matching?(draft?.pairs[row.id]??''):(draft?.sequence[i]??'');
  return `<div class="arrangement-row"><label><span ${matching?`lang="${esc(definition.locale)}"`:''}>${esc(row.label)}</span><select data-arrangement-field="${esc(row.id)}" lang="${esc(definition.locale)}" ${disabled?'disabled':''}>${blank}${choices.map(x=>`<option value="${esc(x.id)}" ${value===x.id?'selected':''}>${esc(x.label)}</option>`).join('')}</select></label>${matching?'':`<div class="arrangement-moves"><button type="button" data-move="-1" data-position="${i}" aria-label="${uiText('learning.arrangement.arrangementMarkup.attribute.1', {value1: String(i+1)}, learningTextHy)}" ${disabled||i===0?'disabled':''}>${uiText('learning.arrangement.arrangementMarkup.text.1', undefined, learningTextHy)}</button><button type="button" data-move="1" data-position="${i}" aria-label="${uiText('learning.arrangement.arrangementMarkup.attribute.2', {value1: String(i+1)}, learningTextHy)}" ${disabled||i===rows.length-1?'disabled':''}>${uiText('learning.arrangement.arrangementMarkup.text.2', undefined, learningTextHy)}</button></div>`}</div>`;
 }).join('')}<p class="subtle">${uiText('learning.arrangement.arrangementMarkup.text.3', {value1: String(matching?'':uiText('learning.arrangement.arrangementMarkup.literal.4', undefined, learningTextHy))}, learningTextHy)}</p></div>`;
}
export function collectArrangementResponse(root,type,definition) {
 const fields=[...root.querySelectorAll('[data-arrangement-field]')];
 const response=type==='matching'?{schemaVersion:ARRANGEMENT_VERSIONS[type],pairs:Object.fromEntries(fields.map(x=>[x.dataset.arrangementField,x.value]))}:{schemaVersion:ARRANGEMENT_VERSIONS[type],sequence:fields.map(x=>x.value)};
 return validateArrangementResponse(type,definition,response);
}
export function bindArrangement(root,type,definition) {
 const fields=[...root.querySelectorAll('[data-arrangement-field]')],unique=type==='ordering'||definition.cardinality==='one_to_one';
 const sync=()=>{if(unique){const used=new Set(fields.map(x=>x.value).filter(Boolean));for(const field of fields)for(const option of field.options)option.disabled=!!option.value&&used.has(option.value)&&option.value!==field.value;}};
 root.addEventListener('input',sync);
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-move]');if(!button||button.disabled||button.closest('fieldset:disabled'))return;
  const index=Number(button.dataset.position),next=index+Number(button.dataset.move);
  if(!fields[index]||!fields[next])return;
  const value=fields[index].value;fields[index].value=fields[next].value;fields[next].value=value;
  sync();fields[next].focus();root.dispatchEvent(new Event('input',{bubbles:true}));
 });
 sync();
}
