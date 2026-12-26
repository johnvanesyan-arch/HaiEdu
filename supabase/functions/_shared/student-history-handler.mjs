import { enforceRateBudget } from './rate-budget.mjs';

export const STUDENT_HISTORY_VERSION = 'student-curriculum-history-v1';
export const STUDENT_HISTORY_PAGE_SIZE = 25;
const MAX_BODY_BYTES = 4096;
const MAX_OFFSET = 100000;
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, keys) => object(value) && Object.keys(value).every(key => keys.includes(key));
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});
const fail = (error, status) => json({ error }, status);

async function bodyJSON(request) {
  const declared = request.headers.get('content-length');
  if (declared !== null && /^\d+$/.test(declared) && Number(declared) > MAX_BODY_BYTES) throw Error('invalid');
  const reader = request.body?.getReader();
  if (!reader) throw Error('invalid');
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_BODY_BYTES) {
        void reader.cancel();
        throw Error('invalid');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

function selection(body) {
  if (!shape(body, ['action', 'payload']) || !['list', 'detail'].includes(body.action)) return null;
  const payload = body.payload === undefined ? {} : body.payload;
  if (body.action === 'detail') {
    return shape(payload, ['kind', 'id']) && ['session', 'writing'].includes(payload.kind) && uuid(payload.id)
      ? { action: 'detail', payload: { kind: payload.kind, id: payload.id.toLowerCase() } } : null;
  }
  if (!shape(payload, ['offset', 'enrollmentId', 'unitId', 'yearLabel', 'subjectId'])) return null;
  const offset = payload.offset === undefined ? 0 : payload.offset;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_OFFSET) return null;
  const selected = Object.hasOwn(payload, 'enrollmentId') || Object.hasOwn(payload, 'unitId');
  if (selected && (!uuid(payload.enrollmentId) || !uuid(payload.unitId))) return null;
  const narrowed = {};
  if (Object.hasOwn(payload, 'yearLabel')) {
    if (typeof payload.yearLabel !== 'string' || !payload.yearLabel || payload.yearLabel.length > 120) return null;
    narrowed.yearLabel = payload.yearLabel;
  }
  if (Object.hasOwn(payload, 'subjectId')) {
    if (!uuid(payload.subjectId)) return null;
    narrowed.subjectId = payload.subjectId.toLowerCase();
  }
  return { action: 'list', payload: selected
    ? { offset, enrollmentId: payload.enrollmentId.toLowerCase(), unitId: payload.unitId.toLowerCase(), ...narrowed }
    : { offset, ...narrowed } };
}

function verifiedIdentity(token, actor) {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    return uuid(actor) && claims.sub === actor && uuid(claims.session_id) && ['aal1', 'aal2'].includes(claims.aal)
      ? { actor, session: claims.session_id } : null;
  } catch { return null; }
}

// The years and subjects offered as filters. Absent from an older database, and then no filter is shown.
function filterChoices(data) {
  const { choices } = data;
  if (!object(choices) || !Array.isArray(choices.years) || !Array.isArray(choices.subjects)) return {};
  return { choices: { years: choices.years, subjects: choices.subjects } };
}

function envelope(data, request) {
  if (!object(data) || data.version !== STUDENT_HISTORY_VERSION || data.readOnly !== true) return null;
  if (request.action === 'detail') {
    if (!object(data.item) || data.item.kind !== request.payload.kind
      || data.item.id !== request.payload.id) return null;
    return { version: STUDENT_HISTORY_VERSION, readOnly: true, item: data.item };
  }
  if (!Array.isArray(data.items) || data.items.length > STUDENT_HISTORY_PAGE_SIZE
    || data.items.some(item => !object(item) || !['session', 'writing'].includes(item.kind) || !uuid(item.id))
    || typeof data.hasMore !== 'boolean'
    || (data.hasMore ? data.items.length !== STUDENT_HISTORY_PAGE_SIZE
      || data.nextOffset !== request.payload.offset + STUDENT_HISTORY_PAGE_SIZE : data.nextOffset !== null)) return null;
  return { version: STUDENT_HISTORY_VERSION, readOnly: true,
    items: data.items, hasMore: data.hasMore, nextOffset: data.nextOffset, ...filterChoices(data) };
}

// This boundary authenticates a self read only. Historical context access and
// all original-version projections stay in the service-only SQL read contract.
// No client actor/session identifiers, delivery helpers or learning mutations.
export function createStudentHistoryHandler({
  createAdmin, hasActiveLiveSession, env,
  rateBudget = enforceRateBudget, rateBudgetRoute = 'get-student-history',
}) {
  return async request => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (request.method !== 'POST') return fail('method_not_allowed', 405);
    if (!env?.url || !env?.key) return fail('student_history_unavailable', 503);
    const authorization = request.headers.get('authorization');
    if (!/^Bearer\s+\S+$/i.test(authorization ?? '')) return fail('unauthorized', 401);
    let selected;
    try { selected = selection(await bodyJSON(request)); }
    catch { return fail('student_history_invalid', 400); }
    if (!selected) return fail('student_history_invalid', 400);
    try {
      const admin = createAdmin(env.url, env.key);
      const token = authorization.replace(/^Bearer\s+/i, '');
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data?.user) return fail('unauthorized', 401);
      // Parse claims only after the provider verified this same credential.
      const identity = verifiedIdentity(token, data.user.id);
      if (!identity || !(await hasActiveLiveSession(admin, token, identity.actor))) return fail('student_history_forbidden', 403);
      const denied = await rateBudget(request, admin, identity.actor, token, rateBudgetRoute);
      if (denied) return denied;
      const result = await admin.rpc('service_student_history', {
        p_student_id: identity.actor, p_auth_session_id: identity.session,
        p_action: selected.action, p_payload: selected.payload,
      });
      if (result.error) {
        if (['learning_context_unavailable', 'student_history_forbidden'].includes(result.error.message)) return fail('student_history_forbidden', 403);
        if (result.error.message === 'student_history_invalid') return fail('student_history_invalid', 400);
        if (result.error.message === 'student_history_not_found') return fail('student_history_not_found', 404);
        return fail('student_history_unavailable', 503);
      }
      const response = envelope(result.data, selected);
      if (!response) return fail('student_history_unavailable', 503);
      if (!(await hasActiveLiveSession(admin, token, identity.actor))) return fail('student_history_forbidden', 403);
      return json(response);
    } catch { return fail('student_history_unavailable', 503); }
  };
}
