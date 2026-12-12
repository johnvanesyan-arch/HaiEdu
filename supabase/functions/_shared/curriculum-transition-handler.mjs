import { enforceRateBudget } from './rate-budget.mjs';

export const CURRICULUM_TRANSITION_VERSION = 'curriculum-transition-v1';
const MAX_BODY_BYTES = 1024 * 1024;
const commonKeys = ['subjectProgramId', 'fromReleaseId', 'toReleaseId', 'unitIds', 'direction', 'targetStatus', 'plannedGrants'];
const commitKeys = ['requestId', 'reason', 'expectedStateSha256'];
const grantKeys = ['studentId', 'enrollmentId', 'unitId', 'versionId', 'fingerprint', 'sourceSessionId'];
const countKeys = ['activeContexts', 'historicalLearners', 'unfinishedWork', 'plannedGrants'];
const blockers = new Set([
  'release_scope_invalid', 'whole_release_unit_scope_required', 'release_status_invalid',
  'incomplete_activation_metadata', 'prepopulated_activation_metadata', 'release_lineage_invalid',
  'active_delivery_claim_invalid', 'activation_gates_incomplete', 'target_delivery_dates_invalid',
  'frozen_content_reference_unavailable', 'unbound_historical_provenance',
  'unfinished_work_requires_disposition', 'outstanding_upload_lease', 'existing_mapping_invalid',
  'target_prerequisite_unresolved', 'planned_grants_not_exact',
  'first_activation_not_first', 'first_activation_history_present',
]);
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length
  && keys.every(key => Object.hasOwn(value, key));
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const identityUuid = value => uuid(value) && value !== '00000000-0000-0000-0000-000000000000';
const sha = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});
const failure = (suffix, status) => json({ error: 'curriculum_transition_' + suffix }, status);
const errors = new Map([
  ['curriculum_transition_invalid', 400],
  ['curriculum_transition_forbidden', 403],
  ['curriculum_transition_mfa_required', 403],
  ['curriculum_transition_stale', 409],
  ['curriculum_transition_blocked', 409],
  ['curriculum_transition_idempotency_conflict', 409],
  ['curriculum_transition_busy', 503],
]);

async function readBody(request) {
  const declared = request.headers.get('content-length');
  if (declared !== null && /^\d+$/.test(declared) && Number(declared) > MAX_BODY_BYTES) return { tooLarge: true };
  const chunks = [];
  let size = 0;
  const reader = request.body?.getReader();
  if (!reader) throw Error('body_required');
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); return { tooLarge: true }; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
}

function validScope(payload, includePlan = true) {
  const first = payload.direction === 'first_activation';
  const promotion = payload.direction === 'promotion';
  if (!['subjectProgramId', 'toReleaseId'].every(key => uuid(payload[key]))
    || (first ? payload.fromReleaseId !== null || payload.targetStatus !== 'pilot'
      : promotion ? !uuid(payload.fromReleaseId) || payload.fromReleaseId.toLowerCase() !== payload.toReleaseId.toLowerCase() || payload.targetStatus !== 'production'
        : !uuid(payload.fromReleaseId) || !['forward', 'rollback'].includes(payload.direction) || !['pilot', 'production'].includes(payload.targetStatus))
    || !Array.isArray(payload.unitIds) || payload.unitIds.length < 1 || payload.unitIds.length > 10000
    || !payload.unitIds.every(uuid)) return false;
  const units = new Set(payload.unitIds.map(id => id.toLowerCase()));
  if (units.size !== payload.unitIds.length) return false;
  if (!includePlan) return true;
  if (!Array.isArray(payload.plannedGrants) || payload.plannedGrants.length > 10000
    || ((first || promotion) && payload.plannedGrants.length !== 0)) return false;
  const contexts = new Set();
  for (const grant of payload.plannedGrants) {
    if (!exact(grant, grantKeys) || !grantKeys.filter(key => key !== 'fingerprint').every(key => uuid(grant[key]))
      || !sha(grant.fingerprint) || !units.has(grant.unitId.toLowerCase())) return false;
    const context = [grant.studentId, grant.enrollmentId, grant.unitId].map(id => id.toLowerCase()).join(':');
    if (contexts.has(context)) return false;
    contexts.add(context);
  }
  return true;
}

function selection(body) {
  if (!exact(body, ['action', 'payload']) || !['preview', 'commit'].includes(body.action)
    || !exact(body.payload, [...commonKeys, ...(body.action === 'commit' ? commitKeys : [])])
    || !validScope(body.payload)) return null;
  if (body.action === 'commit') {
    const { requestId, reason, expectedStateSha256 } = body.payload;
    // Match PostgreSQL btrim's ordinary-space trimming and Unicode character
    // count. Preserve the original reason because it is bound into replay.
    if (!uuid(requestId) || typeof reason !== 'string' || !sha(expectedStateSha256)) return null;
    // JSON.parse permits escaped NUL and lone UTF-16 surrogates, but jsonb
    // cannot represent them. Refuse them as client input before PostgREST.
    if (Array.from(reason).some(char => {
      const point = char.codePointAt(0);
      return point === 0 || (point >= 0xd800 && point <= 0xdfff);
    })) return null;
    const length = Array.from(reason.replace(/^ +| +$/g, '')).length;
    if (length < 1 || length > 2000) return null;
  }
  return body;
}

function verifiedClaims(token, actor) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts.every(Boolean)) return null;
    const part = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='));
    const bytes = Uint8Array.from(decoded, char => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!object(claims) || !identityUuid(actor) || claims.sub !== actor
      || !identityUuid(claims.session_id) || !['aal1', 'aal2'].includes(claims.aal)) return null;
    return { session: claims.session_id, aal: claims.aal };
  } catch { return null; }
}

async function authorizedProfile(admin, actor) {
  const { data, error } = await admin.from('profiles').select('id,role,account_status').eq('id', actor).maybeSingle();
  if (error) throw Error('profile_service_unavailable');
  return data?.id === actor && data.account_status === 'active' && ['admin', 'content_admin'].includes(data.role);
}

function validEnvelope(data, request) {
  if (!object(data) || data.version !== CURRICULUM_TRANSITION_VERSION || data.action !== request.action) return false;
  const counts = value => exact(value, countKeys) && countKeys.every(key => Number.isSafeInteger(value[key]) && value[key] >= 0);
  if (request.action === 'preview') {
    return exact(data, ['version', 'action', 'readOnly', 'executionAllowed', 'stateSha256', 'historySha256', 'counts', 'blockingReasons', 'ready'])
      && data.readOnly === true && data.executionAllowed === false && sha(data.stateSha256) && sha(data.historySha256)
      && counts(data.counts) && Array.isArray(data.blockingReasons) && data.blockingReasons.every(code => blockers.has(code))
      && data.ready === (data.blockingReasons.length === 0);
  }
  const receipt = data.receipt;
  if (!exact(data, ['version', 'action', 'receipt', 'idempotent']) || typeof data.idempotent !== 'boolean'
    || !exact(receipt, ['id', 'requestId', 'scope', 'counts', 'beforeStateSha256', 'postStateSha256', 'historySha256', 'createdAt'])
    || !uuid(receipt.id) || !uuid(receipt.requestId) || receipt.requestId.toLowerCase() !== request.payload.requestId.toLowerCase()
    || !exact(receipt.scope, commonKeys.filter(key => key !== 'plannedGrants')) || !validScope(receipt.scope, false)
    || !counts(receipt.counts) || ![receipt.beforeStateSha256, receipt.postStateSha256, receipt.historySha256].every(sha)
    || typeof receipt.createdAt !== 'string' || !Number.isFinite(Date.parse(receipt.createdAt))) return false;
  const scope = receipt.scope, payload = request.payload;
  return ['subjectProgramId', 'toReleaseId'].every(key => scope[key].toLowerCase() === payload[key].toLowerCase())
    && (scope.fromReleaseId === null ? payload.fromReleaseId === null
      : typeof payload.fromReleaseId === 'string' && scope.fromReleaseId.toLowerCase() === payload.fromReleaseId.toLowerCase())
    && scope.direction === payload.direction && scope.targetStatus === payload.targetStatus
    && JSON.stringify(scope.unitIds.map(id => id.toLowerCase()).sort()) === JSON.stringify(payload.unitIds.map(id => id.toLowerCase()).sort());
}

export function createCurriculumTransitionHandler({
  createAdmin, hasActiveLiveSession, env,
  rateBudget = enforceRateBudget, rateBudgetRoute = 'manage-curriculum-transition',
}) {
  return async request => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!env?.url || !env?.key) return failure('service_unavailable', 503);
    const authorization = request.headers.get('authorization');
    if (!/^Bearer\s+\S+$/i.test(authorization ?? '')) return failure('unauthorized', 401);
    let selected;
    try {
      const body = await readBody(request);
      if (body.tooLarge) return failure('request_too_large', 400);
      selected = selection(body.value);
    } catch { return failure('request_invalid', 400); }
    if (!selected) return failure('request_invalid', 400);
    try {
      const admin = createAdmin(env.url, env.key);
      const token = authorization.replace(/^Bearer\s+/i, '');
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data?.user) return failure('unauthorized', 401);
      // This same token has been verified by Auth before reading its claims.
      // Request fields and Auth metadata never choose authority or session.
      const actor = data.user.id, claims = verifiedClaims(token, actor);
      if (!claims || !(await hasActiveLiveSession(admin, token, actor))
        || !(await authorizedProfile(admin, actor))) return failure('forbidden', 403);
      if (claims.aal !== 'aal2') return failure('mfa_required', 403);
      const denied = await rateBudget(request, admin, actor, token, rateBudgetRoute);
      if (denied) return denied;
      const result = await admin.rpc(selected.payload.direction === 'first_activation'
        ? 'service_curriculum_first_activation' : selected.payload.direction === 'promotion'
          ? 'service_curriculum_promotion' : 'service_curriculum_transition', {
        p_actor_id: actor, p_auth_session_id: claims.session, p_aal: claims.aal,
        p_action: selected.action, p_payload: selected.payload,
      });
      if (result.error) {
        const status = errors.get(result.error.message);
        return status ? json({ error: result.error.message }, status) : failure('service_unavailable', 503);
      }
      if (!validEnvelope(result.data, selected)) return failure('service_unavailable', 503);
      // PostgREST's response follows the outer transaction's deferred finalizer
      // and COMMIT. Do not mask a durable success with a later auth read, retry
      // an uncertain mutation, or invent a second receipt lookup. Recovery is
      // an explicit replay of the exact original commit under current MFA.
      return json(result.data);
    } catch { return failure('service_unavailable', 503); }
  };
}
