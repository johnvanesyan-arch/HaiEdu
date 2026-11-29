import {escapeHtml as esc} from './learning-navigation.mjs';
import {EXACT_NUMBER_VERSION,validateExactNumberKey} from './exact-number-contract.mjs';

export function exactNumberEditorMarkup(detail,disabled=false) {
  const definition=detail.item.config?.responseDefinition,key=detail.answerKey?.answer,off=disabled?'disabled':'';
  return `<div id="exactNumberEditor"><label>Սովորողին ցուցադրվող պիտակը<textarea data-exact-label ${off}>${esc(definition?.label??'')}</textarea></label><label>Ճիշտ թվային արժեքը<input type="text" inputmode="text" data-exact-key value="${esc(key?.value??'')}" autocomplete="off" ${off}></label><p>Համարժեք թվային արժեքներն ընդունվում են, օրինակ՝ 1/2, 2/4 և 0,5։ Այս ձևը չի ստուգում լուծման քայլերը կամ թվի պահանջված ներկայացման ձևը։</p><details class="editor-advanced"><summary>Ընդլայնված · լեզվի և դաշտի կարգավորումներ</summary><label>Բովանդակության լեզվի կոդը (օրինակ՝ en կամ hy)<input data-exact-locale value="${esc(definition?.locale??'')}" ${off}></label><label>Նիշերի առավելագույն քանակը<input type="number" min="1" max="160" data-exact-max value="${definition?.maxLength??160}" ${off}></label></details></div>`;
}
export function collectExactNumberEditor(root) {
  const definition={schemaVersion:EXACT_NUMBER_VERSION,locale:root.querySelector('[data-exact-locale]').value.trim(),label:root.querySelector('[data-exact-label]').value,maxLength:Number(root.querySelector('[data-exact-max]').value)};
  const key={schemaVersion:EXACT_NUMBER_VERSION,value:root.querySelector('[data-exact-key]').value};
  try{validateExactNumberKey(definition,key);}catch{root.querySelector('details').open=true;throw new Error('Ստուգեք պիտակը, լեզվի կոդը, նիշերի սահմանը և ճիշտ թվային արժեքը։ Օգտագործեք ամբողջ թիվ, տասնորդական թիվ կամ կոտորակ՝ ոչ զրոյական հայտարարով։');}
  return {definition,key};
}
