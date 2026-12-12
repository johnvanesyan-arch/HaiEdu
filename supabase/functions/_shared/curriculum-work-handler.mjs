import { enforceRateBudget } from './rate-budget.mjs';

export const CURRICULUM_WORK_VERSION = 'curriculum-work-v1';
export const CURRICULUM_WORK_PAGE_SIZE = 25;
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
  if (!shape(body, ['action', 'payload']) || !['list', 'detail', 'record_hold', 'resume'].includes(body.action)) return null;
  const payload = body.payload === undefined ? {} : body.payload;
  if (body.action !== 'list') {
    const keys = body.action === 'detail' ? ['kind', 'id']
      : ['kind', 'id', 'expectedFingerprint', 'expectedRevision', ...(body.action === 'record_hold' ? ['reason', 'requestId'] : [])];
    if (!shape(payload, keys) || !['session', 'writing'].includes(payload.kind) || !uuid(payload.id)) return null;
    const selected = { kind: payload.kind, id: payload.id.toLowerCase() };
    if (body.action !== 'detail') {
      if (typeof payload.expectedFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(payload.expectedFingerprint)
        || (payload.kind === 'session' ? payload.expectedRevision !== null
          : !Number.isSafeInteger(payload.expectedRevision) || payload.expectedRevision < 0)) return null;
      Object.assign(selected, { expectedFingerprint: payload.expectedFingerprint, expectedRevision: payload.expectedRevision });
      if (body.action === 'record_hold') {
        if (typeof payload.reason !== 'string' || !payload.reason.trim() || payload.reason.length > 1000
          || !uuid(payload.requestId)) return null;
        Object.assign(selected, { reason: payload.reason, requestId: payload.requestId.toLowerCase() });
      }
    }
    return { action: body.action, payload: selected };
  }
  if (!shape(payload, ['offset', 'enrollmentId', 'unitId'])) return null;
  const offset = payload.offset === undefined ? 0 : payload.offset;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_OFFSET) return null;
  const selected = Object.hasOwn(payload, 'enrollmentId') || Object.hasOwn(payload, 'unitId');
  if (selected && (!uuid(payload.enrollmentId) || !uuid(payload.unitId))) return null;
  return { action: 'list', payload: selected
    ? { offset, enrollmentId: payload.enrollmentId.toLowerCase(), unitId: payload.unitId.toLowerCase() }
    : { offset } };
}

function verifiedIdentity(token, actor) {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    return uuid(actor) && claims.sub === actor && uuid(claims.session_id) && ['aal1', 'aal2'].includes(claims.aal)
      ? { actor, session: claims.session_id } : null;
  } catch { return null; }
}

function envelope(data, request) {
  if (!object(data) || data.version !== CURRICULUM_WORK_VERSION) return null;
  if (request.action !== 'list') {
    if (!object(data.item) || data.item.kind !== request.payload.kind
      || data.item.id !== request.payload.id) return null;
    if (request.action === 'record_hold') {
      if (data.readOnly !== false || data.observational !== true || data.learningChanged !== false
        || data.blockersCleared !== false || typeof data.idempotent !== 'boolean'
        || !object(data.hold) || !uuid(data.hold.id) || data.hold.disposition !== 'held_unchanged') return null;
      return { version: CURRICULUM_WORK_VERSION, readOnly: false, observational: true,
        learningChanged: false, blockersCleared: false, hold: data.hold, item: data.item, idempotent: data.idempotent };
    }
    if (data.readOnly !== true) return null;
    if (request.action === 'resume') {
      if (data.kind !== request.payload.kind || data.id !== request.payload.id) return null;
      if (data.kind === 'session' ? !object(data.session) || data.session.id !== request.payload.id
          || data.session.status !== 'active' || data.writing !== null
        : !object(data.writing) || data.writing.workId !== request.payload.id || data.session !== null) return null;
      return { version: CURRICULUM_WORK_VERSION, readOnly: true, kind: data.kind, id: data.id,
        session: data.session, writing: data.writing, item: data.item };
    }
    return { version: CURRICULUM_WORK_VERSION, readOnly: true, item: data.item };
  }
  if (data.readOnly !== true || !Array.isArray(data.items) || data.items.length > CURRICULUM_WORK_PAGE_SIZE
    || data.items.some(item => !object(item) || !['session', 'writing'].includes(item.kind) || !uuid(item.id))
    || typeof data.hasMore !== 'boolean'
    || (data.hasMore ? data.items.length !== CURRICULUM_WORK_PAGE_SIZE
      || data.nextOffset !== request.payload.offset + CURRICULUM_WORK_PAGE_SIZE : data.nextOffset !== null)) return null;
  return { version: CURRICULUM_WORK_VERSION, readOnly: true,
    items: data.items, hasMore: data.hasMore, nextOffset: data.nextOffset };
}

// Self inventory and observational holds only. A hold never clears work or
// authorizes retired delivery; exact resume delegates to normal original gates.
// Provider-verified identity is never accepted from the request or metadata.
export function createCurriculumWorkHandler({
  createAdmin, hasActiveLiveSession, env,
  rateBudget = enforceRateBudget, rateBudgetRoute = 'manage-curriculum-work',
}) {
  return async request => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (request.method !== 'POST') return fail('method_not_allowed', 405);
    if (!env?.url || !env?.key) return fail('curriculum_work_unavailable', 503);
    const authorization = request.headers.get('authorization');
    if (!/^Bearer\s+\S+$/i.test(authorization ?? '')) return fail('unauthorized', 401);
    let selected;
    try { selected = selection(await bodyJSON(request)); }
    catch { return fail('curriculum_work_invalid', 400); }
    if (!selected) return fail('curriculum_work_invalid', 400);
    try {
      const admin = createAdmin(env.url, env.key);
      const token = authorization.replace(/^Bearer\s+/i, '');
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data?.user) return fail('unauthorized', 401);
      // Parse claims only after the provider verified this same credential.
      const identity = verifiedIdentity(token, data.user.id);
      if (!identity || !(await hasActiveLiveSession(admin, token, identity.actor))) return fail('curriculum_work_forbidden', 403);
      const denied = await rateBudget(request, admin, identity.actor, token, rateBudgetRoute);
      if (denied) return denied;
      const result = await admin.rpc('service_curriculum_work', {
        p_student_id: identity.actor, p_auth_session_id: identity.session,
        p_action: selected.action, p_payload: selected.payload,
      });
      if (result.error) {
        if (['learning_context_unavailable', 'curriculum_work_forbidden'].includes(result.error.message)) return fail('curriculum_work_forbidden', 403);
        if (result.error.message === 'curriculum_work_invalid') return fail('curriculum_work_invalid', 400);
        if (result.error.message === 'curriculum_work_not_found') return fail('curriculum_work_not_found', 404);
        if (['curriculum_work_conflict', 'curriculum_work_cannot_continue'].includes(result.error.message)) return fail(result.error.message, 409);
        return fail('curriculum_work_unavailable', 503);
      }
      const response = envelope(result.data, selected);
      if (!response) return fail('curriculum_work_unavailable', 503);
      if (!(await hasActiveLiveSession(admin, token, identity.actor))) return fail('curriculum_work_forbidden', 403);
      return json(response);
    } catch { return fail('curriculum_work_unavailable', 503); }
  };
}
