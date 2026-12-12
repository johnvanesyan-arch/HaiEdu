import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {validateTypedDefinition,TYPED_FIELDS_VERSION} from './typed-fields-contract.mjs';
export function typedFieldsMarkup(definition, response, disabled=false) {
  try{validateTypedDefinition(definition);}catch{throw new Error(uiText('learning.typed.typedFieldsMarkup.literal.1', undefined, learningTextHy));}
  return `<div class="typed-fields" lang="${esc(definition.locale)}">${definition.fields.map(field=>`<label class="typed-field">${esc(field.label)}<input type="text" data-typed-field="${esc(field.id)}" value="${esc(response?.fields?.[field.id] ?? '')}" autocomplete="off" spellcheck="false" autocapitalize="off" ${disabled?'disabled':''}></label>`).join('')}</div><p class="subtle">${uiText('learning.typed.typedFieldsMarkup.text.1', undefined, learningTextHy)}</p>`;
}
export function collectTypedResponse(root,definition) {
  const fields=Object.fromEntries(definition.fields.map(field=>[field.id,root.querySelector(`[data-typed-field="${field.id}"]`).value]));
  if(definition.fields.some(field=>[...fields[field.id]].length>field.maxLength))throw new Error(uiText('learning.typed.collectTypedResponse.literal.1', undefined, learningTextHy));
  return {schemaVersion:TYPED_FIELDS_VERSION,fields};
}
