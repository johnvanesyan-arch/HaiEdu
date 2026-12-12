import {uiText} from './interface-locale.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {EXACT_NUMBER_VERSION,validateExactNumberDefinition,validateExactNumberResponse} from './exact-number-contract.mjs';

export const exactNumberHelp = uiText('learning.number.exactNumberHelp.literal.1', undefined, learningTextHy);
export function exactNumberErrorMessage(error) {
  const reason=error?.reason??error?.code?.replace(/^exact_number_response_/,'')??error?.message?.replace(/^exact_number_response_/,'');
  const messages={
    empty:uiText('learning.number.exactNumberErrorMessage.empty.literal.1', undefined, learningTextHy),
    malformed:uiText('learning.number.exactNumberErrorMessage.malformed.literal.1', undefined, learningTextHy),
    zero_denominator:uiText('learning.number.exactNumberErrorMessage.zero_denominator.literal.1', undefined, learningTextHy),
    too_long:uiText('learning.number.exactNumberErrorMessage.too_long.literal.1', undefined, learningTextHy),
    too_many_digits:uiText('learning.number.exactNumberErrorMessage.too_many_digits.literal.1', undefined, learningTextHy),
  };
  return uiText('learning.number.exactNumberErrorMessage.template.1', {value1: String(ownErrorLabel(messages,reason)??uiText('learning.number.exactNumberErrorMessage.literal.1', undefined, learningTextHy))}, learningTextHy);
}
export function exactNumberMarkup(definition,response,disabled=false) {
  try{validateExactNumberDefinition(definition);}catch{throw new Error(uiText('learning.number.exactNumberMarkup.literal.1', undefined, learningTextHy));}
  // A text keyboard keeps minus and slash available; decimal keyboards can omit them.
  return `<div class="typed-fields" lang="${esc(definition.locale)}"><label class="typed-field">${esc(definition.label)}<input type="text" inputmode="text" data-exact-number value="${esc(response?.value??'')}" aria-describedby="exactNumberHelp exactNumberError" autocomplete="off" spellcheck="false" autocapitalize="off" ${disabled?'disabled':''}></label></div><p id="exactNumberHelp" class="subtle">${exactNumberHelp}</p><p id="exactNumberError" role="status" hidden></p>`;
}
export function collectExactNumberResponse(root,definition,{draft=false}={}) {
  const response={schemaVersion:EXACT_NUMBER_VERSION,value:root.querySelector('[data-exact-number]').value};
  validateExactNumberResponse(definition,response,{draft});
  return response;
}
export function showExactNumberError(root,error,{focus=true}={}) {
  const input=root.querySelector('[data-exact-number]'),message=root.querySelector('#exactNumberError');
  message.textContent=exactNumberErrorMessage(error);message.hidden=false;input.setAttribute('aria-invalid','true');if(focus)input.focus();
}
export function clearExactNumberError(root) {
  root.querySelector('[data-exact-number]')?.removeAttribute('aria-invalid');
  const message=root.querySelector('#exactNumberError');if(message){message.hidden=true;message.textContent='';}
}
