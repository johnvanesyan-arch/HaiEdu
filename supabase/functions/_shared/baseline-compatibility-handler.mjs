import { enforceRateBudget } from './rate-budget.mjs';

const MAX_BODY_BYTES = 16 * 1024;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};
const actions = new Set(['preview', 'create', 'qualify', 'accept', 'revoke_version', 'grant', 'revoke_mapping']);
const mfaActions = new Set(['accept', 'revoke_version', 'grant', 'revoke_mapping']);
const identityFields = new Set([
  'actor', 'actorId', 'actor_id', 'p_actor_id', 'authSessionId', 'auth_session_id',
  'sessionId', 'session_id', 'p_auth_session_id', 'aal', 'p_aal', 'actorAal', 'actorRole',
]);
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  && value !== '00000000-0000-0000-0000-000000000000';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});
const failure = (suffix, status) => json({ error: 'baseline_compatibility_' + suffix }, status);

// Only exact public error codes are returned. SQL diagnostics and embedded
// matching text are never exposed, even if a database error contains a UUID.
const errors = new Map([
  ...['invalid']
    .map(code => ['baseline_compatibility_' + code, 400]),
  ...['forbidden', 'mfa_required', 'scope_invalid', 'source_unavailable', 'unavailable']
    .map(code => ['baseline_compatibility_' + code, 403]),
  ...['stale', 'qualification_required', 'decision_required', 'open_work', 'already_mapped',
    'native_baseline_exists', 'revoked']
    .map(code => ['baseline_compatibility_' + code, 409]),
]);

async function readBody(request) {
  const length = request.headers.get('content-length');
  if (length !== null && /^\d+$/.test(length) && Number(length) > MAX_BODY_BYTES) {
    return { tooLarge: true };
  }
  const chunks = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY_BYTES) {
          await reader.cancel();
          return { tooLarge: true };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
}

function verifiedClaims(token, actor) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts.every(Boolean)) return null;
    const part = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='));
    const bytes = Uint8Array.from(decoded, char => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!object(claims) || !uuid(actor) || claims.sub !== actor
      || !uuid(claims.session_id) || !['aal1', 'aal2'].includes(claims.aal)) return null;
    return { session: claims.session_id, aal: claims.aal };
  } catch { return null; }
}

async function authorizedProfile(admin, actor) {
  const { data, error } = await admin.from('profiles').select('id,role,account_status')
    .eq('id', actor).maybeSingle();
  if (error) throw new Error('profile_service_unavailable');
  return data?.id === actor && data.account_status === 'active'
    && ['admin', 'content_admin'].includes(data.role);
}

export function createBaselineCompatibilityHandler({
  createAdmin, hasActiveLiveSession, env,
  rateBudget = enforceRateBudget, rateBudgetRoute = 'manage-baseline-compatibility',
}) {
  return async request => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!env?.url || !env?.key) return failure('service_unavailable', 503);
    const authorization = request.headers.get('authorization');
    if (!/^Bearer\s+\S+$/i.test(authorization ?? '')) return failure('unauthorized', 401);
    let body;
    try {
      const result = await readBody(request);
      if (result.tooLarge) return failure('request_too_large', 400);
      body = result.value;
    } catch { return failure('request_invalid', 400); }
    if (!object(body) || !actions.has(body.action)
      || Object.keys(body).some(key => !['action', 'payload'].includes(key))) {
      return failure('request_invalid', 400);
    }
    const payload = body.payload === undefined ? {} : body.payload;
    if (!object(payload) || Object.keys(payload).some(key => identityFields.has(key))) {
      return failure('request_invalid', 400);
    }
    try {
      const admin = createAdmin(env.url, env.key);
      const token = authorization.replace(/^Bearer\s+/i, '');
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data?.user) return failure('unauthorized', 401);
      // Parse claims only after Auth.getUser verified this same token. Neither
      // client metadata nor request payload can choose the actor/session/AAL.
      const actor = data.user.id;
      const claims = verifiedClaims(token, actor);
      if (!claims || !(await hasActiveLiveSession(admin, token, actor))
        || !(await authorizedProfile(admin, actor))) return failure('forbidden', 403);
      if (mfaActions.has(body.action) && claims.aal !== 'aal2') return failure('mfa_required', 403);
      const denied = await rateBudget(request, admin, actor, token, rateBudgetRoute);
      if (denied) return denied;
      const result = await admin.rpc('service_baseline_compatibility', {
        p_actor_id: actor, p_auth_session_id: claims.session, p_aal: claims.aal,
        p_action: body.action, p_payload: payload,
      });
      if (result.error) {
        const status = errors.get(result.error.message);
        return status ? json({ error: result.error.message }, status) : failure('service_unavailable', 503);
      }
      if (!object(result.data)) return failure('service_unavailable', 503);
      if (!(await hasActiveLiveSession(admin, token, actor))
        || !(await authorizedProfile(admin, actor))) return failure('forbidden', 403);
      // Qualification and acceptance are explicit SQL actions. The Edge layer
      // never invents a semantic/human approval or changes their result fields.
      return json(result.data);
    } catch { return failure('service_unavailable', 503); }
  };
}
