import {escapeHtml as esc} from './learning-navigation.mjs';
import {EXACT_NUMBER_VERSION,validateExactNumberDefinition,validateExactNumberResponse} from './exact-number-contract.mjs';

export const exactNumberHelp = 'Մուտքագրեք ամբողջ թիվ, տասնորդական թիվ՝ կետով կամ ստորակետով, կամ կոտորակ՝ 3/4 ձևով։ Բացասական թվի համար օգտագործեք − կամ -։ Մի գրեք աստիճան, խառը թիվ կամ գործողություն։';
export function exactNumberErrorMessage(error) {
  const reason=error?.reason??error?.code?.replace(/^exact_number_response_/,'')??error?.message?.replace(/^exact_number_response_/,'');
  const messages={
    empty:'Մուտքագրեք պատասխանը։',
    malformed:'Ստուգեք թվի գրությունը։ Գրեք ամբողջ թիվ, տասնորդական թիվ կամ կոտորակ՝ 3/4 ձևով։ Հազարավորների խմբերը բաժանեք բացատով։',
    zero_denominator:'Կոտորակի հայտարարը չի կարող լինել 0։ Ուղղեք այն։',
    too_long:'Պատասխանը չափազանց երկար է։ Կրճատեք այն և կրկին փորձեք։',
    too_many_digits:'Պատասխանը չափազանց շատ թվանշաններ ունի։ Ստուգեք թվի գրությունը։',
  };
  return `${messages[reason]??'Ստուգեք թվի գրությունը և կրկին փորձեք։'} Պատասխանը չի գնահատվել, փորձ չի օգտագործվել։`;
}
export function exactNumberMarkup(definition,response,disabled=false) {
  try{validateExactNumberDefinition(definition);}catch{throw new Error('Պատասխանի դաշտն այս պահին հասանելի չէ։ Խնդրում ենք դիմել ուսուցչին։');}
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
