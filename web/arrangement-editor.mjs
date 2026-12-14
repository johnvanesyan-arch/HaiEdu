import {uiText} from './interface-locale.mjs';
import {contentEditorTextHy} from './content-editor-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {ARRANGEMENT_VERSIONS,validateArrangementKey} from './arrangement-contract.mjs';
const names={sources:uiText('contentEditor.arrangement-editor.names.001', undefined, contentEditorTextHy),targets:uiText('contentEditor.arrangement-editor.names.002', undefined, contentEditorTextHy),segments:uiText('contentEditor.arrangement-editor.names.003', undefined, contentEditorTextHy)};
function rowMarkup(group,row={},answer='',disabled=false) {
 const off=disabled?'disabled':'';
 const code=`<label>${escapeCopy(uiText('contentEditor.arrangement-editor.code.004', undefined, contentEditorTextHy))}<input data-arr-id value="${esc(row.id??'')}" ${off}></label>`;
 return `<fieldset data-arrangement-editor-row>${group==='segments'?code:`<details class="editor-advanced" ${row.id?'':'open'}><summary>${escapeCopy(uiText('contentEditor.arrangement-editor.rowMarkup.005', undefined, contentEditorTextHy))}</summary>${code}</details>`}<label>${escapeCopy(uiText('contentEditor.arrangement-editor.rowMarkup.006', undefined, contentEditorTextHy))}<textarea data-arr-label ${off}>${esc(row.label??'')}</textarea></label>${group==='sources'?`<label>${escapeCopy(uiText('contentEditor.arrangement-editor.rowMarkup.007', undefined, contentEditorTextHy))}<select data-arr-answer data-initial="${esc(answer)}" ${off}></select></label>`:''}${disabled?'':`<button type="button" data-remove-arrangement>${escapeCopy(uiText('contentEditor.content.optionRowsHtml.102', undefined, contentEditorTextHy))}</button>`}</fieldset>`;
}
export function arrangementEditorMarkup(detail,disabled=false) {
 const type=detail.item.type,def=detail.item.config?.responseDefinition,key=detail.answerKey?.answer,off=disabled?'disabled':'';
 return `<div id="arrangementEditor" data-type="${type}"><details class="editor-advanced"><summary>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.008', undefined, contentEditorTextHy))}</summary><label>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.009', undefined, contentEditorTextHy))}<input data-arr-locale value="${esc(def?.locale??'')}" ${off}></label></details>${type==='matching'?`<label>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.010', undefined, contentEditorTextHy))}<select data-arr-cardinality ${off}><option value="one_to_one" ${def?.cardinality==='one_to_one'?'selected':''}>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.011', undefined, contentEditorTextHy))}</option><option value="many_to_one" ${def?.cardinality==='many_to_one'?'selected':''}>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.012', undefined, contentEditorTextHy))}</option></select></label>`:''}${(type==='matching'?['sources','targets']:['segments']).map(group=>`<section><h4>${names[group]}</h4><div data-arr-group="${group}">${(def?.[group]??[]).map(row=>rowMarkup(group,row,key?.pairs?.[row.id],disabled)).join('')}</div>${disabled?'':`<button type="button" data-add-arrangement="${group}">${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.013', undefined, contentEditorTextHy))}</button>`}</section>`).join('')}${type==='ordering'?`<label>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.014', undefined, contentEditorTextHy))}<textarea data-arr-sequences ${off}>${esc((key?.acceptedSequences??[]).map(x=>x.join(', ')).join('\n'))}</textarea></label><p>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.015', undefined, contentEditorTextHy))}</p>`:''}</div>`;
}
export function bindArrangementEditor(root) {
 const sync=()=>{
  const targets=[...root.querySelectorAll('[data-arr-group="targets"] [data-arrangement-editor-row]')].map(row=>({id:row.querySelector('[data-arr-id]').value.trim(),label:row.querySelector('[data-arr-label]').value}));
  for(const field of root.querySelectorAll('[data-arr-answer]')){
   const value=field.dataset.initial??field.value;delete field.dataset.initial;
   field.innerHTML=`<option value="">${escapeCopy(uiText('contentEditor.arrangement-editor.sync.016', undefined, contentEditorTextHy))}</option>`+targets.map(x=>`<option value="${esc(x.id)}">${esc(x.label||x.id)}</option>`).join('');field.value=value;
  }
 };
 root.addEventListener('input',event=>{if(event.target.closest('[data-arr-group="targets"]'))sync();});
 root.addEventListener('click',event=>{
  const add=event.target.closest('[data-add-arrangement]'),remove=event.target.closest('[data-remove-arrangement]');
  if(add){const group=add.dataset.addArrangement,rows=root.querySelector(`[data-arr-group="${group}"]`);if(rows.children.length>=12)return;rows.insertAdjacentHTML('beforeend',rowMarkup(group));}
  else if(remove)remove.closest('[data-arrangement-editor-row]').remove();else return;
  sync();root.dispatchEvent(new Event('input',{bubbles:true}));
 });sync();
}
export function collectArrangementEditor(root) {
 const type=root.dataset.type,definition={schemaVersion:ARRANGEMENT_VERSIONS[type],locale:root.querySelector('[data-arr-locale]').value.trim()},key={schemaVersion:ARRANGEMENT_VERSIONS[type]};
 for(const group of root.querySelectorAll('[data-arr-group]'))definition[group.dataset.arrGroup]=[...group.children].map(row=>({id:row.querySelector('[data-arr-id]').value.trim(),label:row.querySelector('[data-arr-label]').value}));
 if(type==='matching'){
  definition.cardinality=root.querySelector('[data-arr-cardinality]').value;
  key.pairs=Object.fromEntries([...root.querySelectorAll('[data-arr-group="sources"] [data-arrangement-editor-row]')].map(row=>[row.querySelector('[data-arr-id]').value.trim(),row.querySelector('[data-arr-answer]').value]));
 }else key.acceptedSequences=root.querySelector('[data-arr-sequences]').value.split('\n').filter(x=>x.trim()).map(x=>x.split(',').map(x=>x.trim()));
 try{validateArrangementKey(type,definition,key);}catch{root.querySelectorAll("details.editor-advanced").forEach(section=>{section.open=true;});throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.076', undefined, contentEditorTextHy));}
 return {definition,key};
}
