// Focused Edge boundary tests with explicit Auth/profile/RPC doubles. These do
// not establish real Auth, SQL governance, semantic compatibility or human review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBaselineCompatibilityHandler } from '../supabase/functions/_shared/baseline-compatibility-handler.mjs';
import { createRateBudgetGate } from '../supabase/functions/_shared/rate-budget.mjs';

const actor = '71000000-0000-4000-8000-000000000030';
const session = '71000000-0000-4000-8000-000000000430';
const other = '71000000-0000-4000-8000-000000000031';
const credential = (change = {}) => 'fixture.' + Buffer.from(JSON.stringify({
  sub: actor, session_id: session, aal: 'aal2', ...change,
})).toString('base64url') + '.synthetic-signature';

function fixture(options = {}) {
  const calls = [], authCalls = [], budgetCalls = [];
  let liveChecks = 0, profileChecks = 0;
  const admin = {
    auth: { getUser: async token => {
      authCalls.push(token);
      return { data: options.noUser ? {} : { user: { id: options.actor ?? actor, ...options.userDetails } }, error: options.authError ?? null };
    } },
    from: table => {
      assert.equal(table, 'profiles');
      return { select: columns => {
        assert.equal(columns, 'id,role,account_status');
        return { eq: (column, value) => {
          assert.equal(column, 'id'); assert.equal(value, options.actor ?? actor);
          return { maybeSingle: async () => {
            profileChecks++;
            return { error: options.profileError ?? null, data: options.noProfile ? null : {
              id: options.profileId ?? (options.actor ?? actor),
              role: options.finalRole && profileChecks > 1 ? options.finalRole : options.role ?? 'content_admin',
              account_status: options.accountStatus ?? 'active',
            } };
          } };
        } };
      } };
    },
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { data: options.result ?? { action: args.p_action, humanReview: 'deferred' }, error: options.rpcError ?? null };
    },
  };
  const handle = createBaselineCompatibilityHandler({
    createAdmin: () => admin,
    hasActiveLiveSession: async () => {
      liveChecks++;
      return options.live !== false && !(options.finalInactive && liveChecks > 1);
    },
    env: options.env ?? { url: 'http://fixture.invalid', key: 'fixture-only' },
    rateBudget: options.rateBudget ?? (async (...args) => { budgetCalls.push(args); return options.rateDenied ?? null; }),
  });
  const request = (body = { action: 'preview', payload: {} }, token = credential(), headers = {}) => handle(new Request('http://fixture.invalid', {
    method: 'POST', headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return { handle, request, calls, authCalls, budgetCalls };
}

test('verified identity, session and AAL become exact SQL arguments; no approval is invented', async () => {
  for (const role of ['admin', 'content_admin']) {
    const f = fixture({ role });
    const payload = { versionId: other, reason: 'Synthetic local decision' };
    const response = await f.request({ action: 'accept', payload });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(await response.json(), { action: 'accept', humanReview: 'deferred' });
    assert.deepEqual(f.calls, [{ name: 'service_baseline_compatibility', args: {
      p_actor_id: actor, p_auth_session_id: session, p_aal: 'aal2', p_action: 'accept', p_payload: payload,
    } }]);
    assert.equal(f.budgetCalls[0][4], 'manage-baseline-compatibility');
  }
});

test('only seven actions and object payloads are accepted; root and payload identity spoofing fail before Auth or SQL', async () => {
  for (const body of [null, [], 'null', '{', {}, { action: 'approve' }, { action: 'preview', payload: [] },
    { action: 'preview', payload: null }, { action: 'preview', context: {} },
    ...['actorId', 'actor_id', 'sessionId', 'session_id', 'aal', 'p_auth_session_id'].flatMap(key => [
      { action: 'preview', [key]: other }, { action: 'preview', payload: { [key]: other } },
    ])]) {
    const f = fixture(), response = await f.request(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
  for (const action of ['preview', 'create', 'qualify', 'accept', 'revoke_version', 'grant', 'revoke_mapping']) {
    assert.equal((await fixture().request({ action })).status, 200, action);
  }
});

test('unverified identity, anonymous requests, mismatched subject and invalid session/AAL claims cannot reach SQL', async () => {
  for (const options of [{ authError: { message: 'private Auth diagnostic' } }, { noUser: true }]) {
    const f = fixture(options), response = await f.request();
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'baseline_compatibility_unauthorized' });
    assert.equal(f.calls.length, 0);
  }
  const anonymous = fixture(), response = await anonymous.request(undefined, null);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'baseline_compatibility_unauthorized' });
  assert.equal(anonymous.calls.length, 0);
  for (const options of [{ actor: other }, { live: false }]) {
    const f = fixture(options); assert.equal((await f.request()).status, 403); assert.equal(f.calls.length, 0);
  }
  for (const token of ['not-a-jwt', credential({ sub: other }), credential({ sub: null }),
    credential({ session_id: null }), credential({ session_id: 'not-a-uuid' }),
    credential({ session_id: '00000000-0000-0000-0000-000000000000' }), credential({ aal: 'aal3' })]) {
    const f = fixture(); assert.equal((await f.request(undefined, token)).status, 403); assert.equal(f.calls.length, 0);
  }
});

test('token roles and Auth metadata cannot replace server role or raise the verified session/AAL sent to SQL', async () => {
  const forbidden = fixture({ role: 'student', userDetails: {
    role: 'admin', user_metadata: { role: 'content_admin', aal: 'aal2', session_id: other },
  } });
  assert.equal((await forbidden.request({ action: 'qualify' }, credential({ role: 'admin' }))).status, 403);
  assert.equal(forbidden.calls.length, 0);
  const f = fixture({ userDetails: {
    app_metadata: { aal: 'aal2', actorId: other, session_id: other },
    user_metadata: { aal: 'aal2', actorId: other, session_id: other },
  } });
  const token = credential({ aal: 'aal1' });
  assert.equal((await f.request({ action: 'qualify' }, token)).status, 200);
  assert.deepEqual(f.calls[0].args, {
    p_actor_id: actor, p_auth_session_id: session, p_aal: 'aal1', p_action: 'qualify', p_payload: {},
  });
  assert.equal(f.authCalls[0], token);
});

test('server profile rejects every ordinary/inactive role and final authorization changes', async () => {
  for (const options of [...['student', 'teacher', 'parent', 'school_admin'].map(role => ({ role })),
    { accountStatus: 'suspended' }, { noProfile: true }, { profileId: other }]) {
    const f = fixture(options); assert.equal((await f.request()).status, 403); assert.equal(f.calls.length, 0);
  }
  for (const options of [{ finalInactive: true }, { finalRole: 'teacher' }]) {
    assert.equal((await fixture(options).request()).status, 403);
  }
  assert.equal((await fixture({ profileError: { message: 'private query detail' } }).request()).status, 503);
});

test('MFA is required for accept, version revocation and mapping grant/revocation; body cannot supply it', async () => {
  for (const action of ['accept', 'revoke_version', 'grant', 'revoke_mapping']) {
    const f = fixture(), response = await f.request({ action }, credential({ aal: 'aal1' }));
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'baseline_compatibility_mfa_required' });
    assert.equal(f.calls.length, 0); assert.equal(f.budgetCalls.length, 0);
  }
  for (const action of ['preview', 'create', 'qualify']) {
    assert.equal((await fixture().request({ action }, credential({ aal: 'aal1' }))).status, 200);
  }
});

test('body ceiling counts bytes and bounds streams even without or with false Content-Length', async () => {
  for (const [text, headers] of [
    [JSON.stringify({ action: 'preview', payload: { note: 'a'.repeat(16384) } }), {}],
    [JSON.stringify({ action: 'preview', payload: { note: 'ա'.repeat(9000) } }), { 'Content-Length': '1' }],
    ['{}', { 'Content-Length': '16385' }],
  ]) {
    const f = fixture(), response = await f.request(text, credential(), headers);
    assert.equal(response.status, 400); assert.deepEqual(await response.json(), { error: 'baseline_compatibility_request_too_large' });
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
  let canceled = false, reads = 0;
  const body = new ReadableStream({
    pull(controller) { reads++; controller.enqueue(new Uint8Array(8193)); },
    cancel() { canceled = true; },
  });
  const f = fixture(), response = await f.handle(new Request('http://fixture.invalid', {
    method: 'POST', headers: { Authorization: 'Bearer ' + credential() }, body, duplex: 'half',
  }));
  assert.equal(response.status, 400); assert.equal(canceled, true); assert.ok(reads <= 3);
  assert.equal(f.calls.length, 0);
});

test('fixed SQL conflicts are safe; raw errors, embedded code text and invalid responses are suppressed', async () => {
  for (const [message, status, code] of [
    ['baseline_compatibility_invalid', 400, 'baseline_compatibility_invalid'],
    ...['forbidden', 'mfa_required', 'scope_invalid', 'source_unavailable', 'unavailable']
      .map(code => ['baseline_compatibility_' + code, 403, 'baseline_compatibility_' + code]),
    ...['stale', 'qualification_required', 'decision_required', 'open_work', 'already_mapped', 'native_baseline_exists', 'revoked']
      .map(code => ['baseline_compatibility_' + code, 409, 'baseline_compatibility_' + code]),
    ['private SQL detail ' + actor, 503, 'baseline_compatibility_service_unavailable'],
    ['baseline_compatibility_stale: private detail', 503, 'baseline_compatibility_service_unavailable'],
  ]) {
    const response = await fixture({ rpcError: { message, details: 'private', hint: 'private' } }).request();
    assert.equal(response.status, status); assert.deepEqual(await response.json(), { error: code });
  }
  assert.equal((await fixture({ result: [] }).request()).status, 503);
});

test('rate denial is returned unchanged and unknown enforced routes fail closed', async () => {
  const denied = new Response(JSON.stringify({ error: 'rate_limit_exceeded' }), { status: 429 });
  const f = fixture({ rateDenied: denied }); assert.equal(await f.request(), denied); assert.equal(f.calls.length, 0);
  // Registry extension is owned separately. Either this new route is registered
  // (and reaches a denied budget RPC) or the existing gate rejects it before RPC.
  const gate = createRateBudgetGate(() => 'enforce-v1');
  const unknown = fixture({ rateBudget: (...args) => gate(...args.slice(0, 4), 'unknown-baseline-fixture-route') });
  const response = await unknown.request();
  assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'rate_budget_unavailable' });
  assert.equal(unknown.calls.length, 0);
});

test('preflight and method checks work without credentials; missing configuration is sanitized', async () => {
  const f = fixture();
  assert.equal((await f.handle(new Request('http://fixture.invalid', { method: 'OPTIONS' }))).status, 200);
  const response = await f.handle(new Request('http://fixture.invalid', { method: 'GET' }));
  assert.equal(response.status, 405); assert.deepEqual(await response.json(), { error: 'method_not_allowed' });
  assert.equal((await fixture({ env: {} }).request()).status, 503); assert.equal(f.calls.length, 0);
});
