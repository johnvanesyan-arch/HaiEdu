// Closed exact rational capability. Raw input is retained; arithmetic never uses Number.
export const EXACT_NUMBER_VERSION = 'haiedu-exact-number-v1';
export const MAX_EXACT_NUMBER_LENGTH = 160;
export const MAX_EXACT_NUMBER_DIGITS = 128;
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const exact = (x, keys) => object(x) && Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x, k));
const length = x => [...x].length;
const contract = ok => { if (!ok) throw new Error('exact_number_contract_invalid'); };
function invalid(reason) { throw Object.assign(new Error(`exact_number_response_${reason}`), {reason}); }
const trim = x => x.replace(/^[ \u00a0\u202f]+|[ \u00a0\u202f]+$/g, '');
const integer = /^[+-]?(?:[0-9]+|[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+)$/;
const compact = x => x.replace(/[ \u00a0\u202f]/g, '');
export function normalizeExactNumber(value) {
  if (typeof value !== 'string') invalid('invalid');
  if (length(value) > MAX_EXACT_NUMBER_LENGTH) invalid('too_long');
  const input = trim(value.replace(/\u2212/g, '-'));
  if (!input) invalid('empty');
  if ((input.match(/[0-9]/g) ?? []).length > MAX_EXACT_NUMBER_DIGITS) invalid('too_many_digits');
  if (/[^0-9+\-.,/ \u00a0\u202f]/.test(input)) invalid('malformed');
  let numerator, denominator = 1n;
  if (input.includes('/')) {
    const parts = input.split('/').map(trim);
    if (parts.length !== 2 || !parts.every(x => integer.test(x))) invalid('malformed');
    numerator = BigInt(compact(parts[0])); denominator = BigInt(compact(parts[1]));
    if (denominator === 0n) invalid('zero_denominator');
  } else if (/[.,]/.test(input)) {
    const parts = input.split(/[.,]/);
    if (parts.length !== 2 || !integer.test(parts[0]) || !/^[0-9]+$/.test(parts[1])) invalid('malformed');
    const whole = compact(parts[0]);
    numerator = BigInt(`${whole}${parts[1]}`);
    denominator = 10n ** BigInt(parts[1].length);
  } else {
    if (!integer.test(input)) invalid('malformed');
    numerator = BigInt(compact(input));
  }
  if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
  let a = numerator < 0n ? -numerator : numerator, b = denominator;
  while (b !== 0n) { const remainder = a % b; a = b; b = remainder; }
  return {numerator: (numerator / a).toString(), denominator: (denominator / a).toString()};
}
export function validateExactNumberDefinition(definition) {
  contract(exact(definition, ['schemaVersion', 'locale', 'label', 'maxLength']));
  contract(definition.schemaVersion === EXACT_NUMBER_VERSION);
  contract(typeof definition.locale === 'string' && definition.locale.length <= 35 && !/[^A-Za-z0-9-]/.test(definition.locale) && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(definition.locale));
  contract(typeof definition.label === 'string' && definition.label.trim().length > 0 && length(definition.label) <= 2000);
  contract(Number.isInteger(definition.maxLength) && definition.maxLength >= 1 && definition.maxLength <= MAX_EXACT_NUMBER_LENGTH);
  return definition;
}
export function validateExactNumberResponse(definition, response, {draft = false} = {}) {
  validateExactNumberDefinition(definition);
  if (!exact(response, ['schemaVersion', 'value']) || response.schemaVersion !== EXACT_NUMBER_VERSION || typeof response.value !== 'string') invalid('invalid');
  if (length(response.value) > definition.maxLength) invalid('too_long');
  if (!draft) normalizeExactNumber(response.value);
  return response;
}
export function validateExactNumberKey(definition, key) {
  validateExactNumberDefinition(definition);
  try { validateExactNumberResponse(definition, key); } catch { contract(false); }
  return key;
}
export function gradeExactNumber(definition, key, response) {
  validateExactNumberKey(definition, key); validateExactNumberResponse(definition, response);
  const actual = normalizeExactNumber(response.value), expected = normalizeExactNumber(key.value);
  const correct = actual.numerator === expected.numerator && actual.denominator === expected.denominator;
  return {correct, score: correct ? 1 : 0, normalizedResponse: {schemaVersion: EXACT_NUMBER_VERSION, ...actual}, errorCode: correct ? null : 'incorrect_exact_number'};
}
