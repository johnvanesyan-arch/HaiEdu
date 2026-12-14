import {uiText} from './interface-locale.mjs';
import {contentEditorTextHy} from './content-editor-copy.hy.mjs';
import {escapeHtml as escapeCopy} from './text-safety.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {EXACT_NUMBER_VERSION,validateExactNumberKey} from './exact-number-contract.mjs';

export function exactNumberEditorMarkup(detail,disabled=false) {
  const definition=detail.item.config?.responseDefinition,key=detail.answerKey?.answer,off=disabled?'disabled':'';
  return `<div id="exactNumberEditor"><label>${escapeCopy(uiText('contentEditor.exact-number-editor.exactNumberEditorMarkup.001', undefined, contentEditorTextHy))}<textarea data-exact-label ${off}>${esc(definition?.label??'')}</textarea></label><label>${escapeCopy(uiText('contentEditor.exact-number-editor.exactNumberEditorMarkup.002', undefined, contentEditorTextHy))}<input type="text" inputmode="text" data-exact-key value="${esc(key?.value??'')}" autocomplete="off" ${off}></label><p>${escapeCopy(uiText('contentEditor.exact-number-editor.exactNumberEditorMarkup.003', undefined, contentEditorTextHy))}</p><details class="editor-advanced"><summary>${escapeCopy(uiText('contentEditor.exact-number-editor.exactNumberEditorMarkup.004', undefined, contentEditorTextHy))}</summary><label>${escapeCopy(uiText('contentEditor.arrangement-editor.arrangementEditorMarkup.009', undefined, contentEditorTextHy))}<input data-exact-locale value="${esc(definition?.locale??'')}" ${off}></label><label>${escapeCopy(uiText('contentEditor.exact-number-editor.exactNumberEditorMarkup.005', undefined, contentEditorTextHy))}<input type="number" min="1" max="160" data-exact-max value="${definition?.maxLength??160}" ${off}></label></details></div>`;
}
export function collectExactNumberEditor(root) {
  const definition={schemaVersion:EXACT_NUMBER_VERSION,locale:root.querySelector('[data-exact-locale]').value.trim(),label:root.querySelector('[data-exact-label]').value,maxLength:Number(root.querySelector('[data-exact-max]').value)};
  const key={schemaVersion:EXACT_NUMBER_VERSION,value:root.querySelector('[data-exact-key]').value};
  try{validateExactNumberKey(definition,key);}catch{root.querySelector('details').open=true;throw new Error(uiText('contentEditor.content.LOCAL_CONTENT_ERROR_HY.077', undefined, contentEditorTextHy));}
  return {definition,key};
}
