// Edge boundary tests use explicit Auth/profile/RPC doubles. Real provider
// qualification is separate; these do not establish SQL execution or review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCurriculumTransitionHandler } from '../supabase/functions/_shared/curriculum-transition-handler.mjs';
import { createRateBudgetGate } from '../supabase/functions/_shared/rate-budget.mjs';

const actor = '71000000-0000-4000-8000-000000000030';
const session = '71000000-0000-4000-8000-000000000430';
const other = '71000000-0000-4000-8000-000000000031';
const program = '71000000-0000-4000-8000-000000000100';
const source = '71000000-0000-4000-8000-000000000101';
const target = '71000000-0000-4000-8000-000000000102';
const unit = '71000000-0000-4000-8000-000000000103';
const requestId = '71000000-0000-4000-8000-000000000104';
const hash = 'a'.repeat(64);
const payload = () => ({ subjectProgramId: program, fromReleaseId: source, toReleaseId: target,
  unitIds: [unit], direction: 'forward', targetStatus: 'pilot', plannedGrants: [] });
const commit = () => ({ ...payload(), requestId, reason: 'Synthetic local operation', expectedStateSha256: hash });
const firstActivation = () => ({ ...payload(), fromReleaseId: null, direction: 'first_activation' });
const promotion = () => ({ ...payload(), fromReleaseId: target, direction: 'promotion', targetStatus: 'production' });
const grant = () => ({ studentId: actor, enrollmentId: other, unitId: unit, versionId: target, fingerprint: hash, sourceSessionId: session });
const counts = { activeContexts: 2, historicalLearners: 2, unfinishedWork: 0, plannedGrants: 0 };
const preview = () => ({ version: 'curriculum-transition-v1', action: 'preview', readOnly: true, executionAllowed: false,
  stateSha256: hash, historySha256: hash, counts, blockingReasons: [], ready: true });
const receipt = () => {
  const { plannedGrants, ...scope } = payload();
  return { version: 'curriculum-transition-v1', action: 'commit', idempotent: false,
    receipt: { id: other, requestId, scope, counts, beforeStateSha256: hash, postStateSha256: hash,
      historySha256: hash, createdAt: '2026-12-10T12:00:00.000Z' } };
};
const credential = (change = {}) => 'fixture.' + Buffer.from(JSON.stringify({
  sub: actor, session_id: session, aal: 'aal2', ...change,
})).toString('base64url') + '.synthetic-signature';

function fixture(options = {}) {
  const calls = [], authCalls = [], budgetCalls = [];
  let liveChecks = 0, profileChecks = 0;
  const admin = {
    auth: { getUser: async token => {
      authCalls.push(token);
      if (options.authThrows) throw Error('private Auth credential');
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
              role: options.role ?? 'content_admin', account_status: options.accountStatus ?? 'active',
            } };
          } };
        } };
      } };
    },
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (options.rpcThrows) throw Error('private SQL connection diagnostic');
      return { data: options.result === undefined ? (args.p_action === 'preview' ? preview() : receipt()) : options.result,
        error: options.rpcError ?? null };
    },
  };
  const handle = createCurriculumTransitionHandler({
    createAdmin: () => admin,
    hasActiveLiveSession: async (client, token, id) => {
      assert.equal(client, admin); assert.equal(id, options.actor ?? actor);
      liveChecks++;
      if (options.failSecondAuth && liveChecks > 1) throw Error('already committed');
      return options.live !== false;
    },
    env: options.env ?? { url: 'http://fixture.invalid', key: 'fixture-only' },
    rateBudget: options.rateBudget ?? (async (...args) => { budgetCalls.push(args); return options.rateDenied ?? null; }),
  });
  const request = (body = { action: 'preview', payload: payload() }, token = credential(), headers = {}) => handle(new Request('http://fixture.invalid', {
    method: 'POST', headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return { handle, request, calls, authCalls, budgetCalls, checks: () => ({ liveChecks, profileChecks }) };
}

test('verified live admin and content-admin identity is the only SQL authority; headers prohibit caching', async () => {
  for (const role of ['admin', 'content_admin']) for (const action of ['preview', 'commit']) {
    const f = fixture({ role }), operation = action === 'preview' ? payload() : commit();
    const response = await f.request({ action, payload: operation });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
    assert.deepEqual(await response.json(), action === 'preview' ? preview() : receipt());
    assert.deepEqual(f.calls, [{ name: 'service_curriculum_transition', args: {
      p_actor_id: actor, p_auth_session_id: session, p_aal: 'aal2', p_action: action, p_payload: operation,
    } }]);
    assert.equal(f.budgetCalls[0][4], 'manage-curriculum-transition');
    assert.equal(f.authCalls[0], credential());
  }
});

test('first activation dispatches only the canonical pilot/no-source/no-grant operation with verified MFA authority', async () => {
  for (const role of ['admin', 'content_admin']) for (const action of ['preview', 'commit']) {
    const operation = action === 'preview' ? firstActivation() : { ...commit(), ...firstActivation() };
    const result = action === 'preview' ? preview() : { ...receipt(), receipt: { ...receipt().receipt,
      scope: Object.fromEntries(Object.entries(firstActivation()).filter(([key]) => key !== 'plannedGrants')) } };
    const f = fixture({ role, result, failSecondAuth: true }), response = await f.request({ action, payload: operation });
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), result);
    assert.deepEqual(f.calls, [{ name: 'service_curriculum_first_activation', args: {
      p_actor_id: actor, p_auth_session_id: session, p_aal: 'aal2', p_action: action, p_payload: operation,
    } }]);
    assert.deepEqual(f.checks(), { liveChecks: 1, profileChecks: 1 });
  }
  for (const [options, token] of [[{}, credential({ aal: 'aal1' })], [{ role: 'student' }, credential()], [{ live: false }, credential()]]) {
    const f = fixture(options); assert.equal((await f.request({ action: 'preview', payload: firstActivation() }, token)).status, 403);
    assert.equal(f.calls.length, 0);
  }
});

test('first activation rejects source UUIDs, grants, production, unknown operations and identity overrides before Auth', async () => {
  for (const change of [{ fromReleaseId: source }, { fromReleaseId: '00000000-0000-0000-0000-000000000000' },
    { fromReleaseId: undefined }, { plannedGrants: [grant()] }, { targetStatus: 'production' },
    { direction: 'activate' }, { direction: 'forward' }, { direction: 'rollback' }, { operation: 'first_activation' },
    { actorId: actor }, { p_auth_session_id: session }, { aal: 'aal2' }]) {
    const f = fixture(), response = await f.request({ action: 'preview', payload: { ...firstActivation(), ...change } });
    assert.equal(response.status, 400); assert.deepEqual(await response.json(), { error: 'curriculum_transition_request_invalid' });
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
});

test('first-activation receipt must retain its null source and exact direction while replay remains a durable result', async () => {
  const operation = { ...commit(), ...firstActivation() }, scope = { ...firstActivation() }; delete scope.plannedGrants;
  const result = { ...receipt(), idempotent: true, receipt: { ...receipt().receipt, scope } };
  assert.deepEqual(await (await fixture({ result }).request({ action: 'commit', payload: operation })).json(), result);
  for (const changed of [{ ...scope, fromReleaseId: source }, { ...scope, direction: 'forward' }, { ...scope, targetStatus: 'production' }]) {
    const response = await fixture({ result: { ...result, receipt: { ...result.receipt, scope: changed } } }).request({ action: 'commit', payload: operation });
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'curriculum_transition_service_unavailable' });
  }
});

test('first-activation previews expose only the two agreed additional fixed blockers', async () => {
  for (const code of ['first_activation_not_first', 'first_activation_history_present']) {
    const result = { ...preview(), ready: false, blockingReasons: [code] };
    const response = await fixture({ result }).request({ action: 'preview', payload: firstActivation() });
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), result);
  }
  const response = await fixture({ result: { ...preview(), ready: false, blockingReasons: ['first_activation_private_diagnostic'] } }).request({ action: 'preview', payload: firstActivation() });
  assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'curriculum_transition_service_unavailable' });
});

test('promotion uses its own service under verified MFA and retains nonzero history and unfinished counts', async () => {
  for (const role of ['admin', 'content_admin']) for (const action of ['preview', 'commit']) {
    const operation = action === 'preview' ? promotion() : { ...commit(), ...promotion() };
    const scope = Object.fromEntries(Object.entries(promotion()).filter(([key]) => key !== 'plannedGrants'));
    const operationCounts = { activeContexts: 2, historicalLearners: 4, unfinishedWork: 3, plannedGrants: 0 };
    const result = action === 'preview' ? { ...preview(), counts: operationCounts }
      : { ...receipt(), receipt: { ...receipt().receipt, scope, counts: operationCounts } };
    const f = fixture({ role, result, failSecondAuth: true }), response = await f.request({ action, payload: operation });
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), result);
    assert.deepEqual(f.calls, [{ name: 'service_curriculum_promotion', args: {
      p_actor_id: actor, p_auth_session_id: session, p_aal: 'aal2', p_action: action, p_payload: operation,
    } }]);
    assert.deepEqual(f.checks(), { liveChecks: 1, profileChecks: 1 });
  }
  const mixed = { ...promotion(), fromReleaseId: 'ABCDEF00-1234-4000-8000-000000000001', toReleaseId: 'abcdef00-1234-4000-8000-000000000001' };
  assert.equal((await fixture().request({ action: 'preview', payload: mixed })).status, 200);
  for (const [options, token] of [[{}, credential({ aal: 'aal1' })], [{ role: 'student' }, credential()], [{ live: false }, credential()]]) {
    const f = fixture(options); assert.equal((await f.request({ action: 'preview', payload: promotion() }, token)).status, 403);assert.equal(f.calls.length, 0);
  }
});

test('promotion refuses different releases, pilot targets, grants and authority overrides before Auth', async () => {
  for (const change of [{ fromReleaseId: source }, { fromReleaseId: null }, { fromReleaseId: undefined },
    { toReleaseId: other }, { targetStatus: 'pilot' }, { plannedGrants: [grant()] }, { direction: 'promote' },
    { operation: 'promotion' }, { actorId: actor }, { sessionId: session }, { aal: 'aal2' }]) {
    const f = fixture(), response = await f.request({ action: 'preview', payload: { ...promotion(), ...change } });
    assert.equal(response.status, 400); assert.deepEqual(await response.json(), { error: 'curriculum_transition_request_invalid' });
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
});

test('promotion replay requires the same release/status scope and can return a production-gate refusal safely', async () => {
  const operation = { ...commit(), ...promotion() }, scope = { ...promotion() }; delete scope.plannedGrants;
  const result = { ...receipt(), idempotent: true, receipt: { ...receipt().receipt, scope } };
  assert.deepEqual(await (await fixture({ result }).request({ action: 'commit', payload: operation })).json(), result);
  for (const changed of [{ ...scope, fromReleaseId: source }, { ...scope, toReleaseId: other }, { ...scope, targetStatus: 'pilot' }, { ...scope, direction: 'first_activation' }]) {
    const response = await fixture({ result: { ...result, receipt: { ...result.receipt, scope: changed } } }).request({ action: 'commit', payload: operation });
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'curriculum_transition_service_unavailable' });
  }
  const blocked = { ...preview(), ready: false, blockingReasons: ['activation_gates_incomplete'] };
  assert.deepEqual(await (await fixture({ result: blocked }).request({ action: 'preview', payload: promotion() })).json(), blocked);
});

test('only complete preview/commit schemas are accepted; identity, selectors and approval fields cannot reach Auth or SQL', async () => {
  const bad = [null, [], 'null', '{', {}, { action: 'preview' }, { action: 'receipt', payload: payload() },
    { action: 'commit', payload: payload() }, { action: 'preview', payload: [] },
    { action: 'preview', payload: null }, { action: 'preview', payload: { ...payload(), reason: null } },
    { action: 'preview', payload: { ...payload(), requestId: null } },
    { action: 'preview', payload: { ...payload(), expectedStateSha256: null } },
    ...['actorId', 'p_actor_id', 'p_auth_session_id', 'sessionId', 'aal', 'userId', 'connection', 'serviceKey', 'force', 'approved'].flatMap(key => [
      { action: 'preview', payload: payload(), [key]: other },
      { action: 'preview', payload: { ...payload(), [key]: other } },
      { action: 'preview', payload: { ...payload(), plannedGrants: [{ ...grant(), [key]: other }] } },
    ])];
  for (const body of bad) {
    const f = fixture(), response = await f.request(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.deepEqual(await response.json(), { error: 'curriculum_transition_request_invalid' });
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
});

test('malformed scopes, duplicate units or grant contexts, and unmatched planned units fail closed', async () => {
  const changed = [
    { subjectProgramId: 1 }, { fromReleaseId: 'bad' }, { toReleaseId: null }, { direction: 'promote' },
    { targetStatus: 'active' }, { unitIds: [] }, { unitIds: [unit, unit.toUpperCase()] },
    { unitIds: Array(10001).fill(unit) }, { unitIds: [false] }, { plannedGrants: {} },
    { plannedGrants: [null] }, { plannedGrants: [{ ...grant(), fingerprint: 'A'.repeat(64) }] },
    { plannedGrants: [{ ...grant(), sourceSessionId: 'bad' }] },
    { plannedGrants: [{ ...grant(), unitId: other }] }, { plannedGrants: [grant(), grant()] },
    { plannedGrants: [grant(), { ...grant(), studentId: actor.toUpperCase() }] },
    { plannedGrants: Array(10001).fill(grant()) },
  ];
  for (const change of changed) {
    const f = fixture(); assert.equal((await f.request({ action: 'preview', payload: { ...payload(), ...change } })).status, 400);
    assert.equal(f.calls.length, 0); assert.equal(f.authCalls.length, 0);
  }
  const f = fixture(); assert.equal((await f.request({ action: 'preview', payload: { ...payload(), plannedGrants: [grant()] } })).status, 200);
  assert.deepEqual(f.calls[0].args.p_payload.plannedGrants, [grant()]);
});

test('commit requires UUID request, original bounded reason, and exact lowercase state SHA', async () => {
  for (const change of [{ requestId: null }, { requestId: 'bad' }, { reason: '' }, { reason: '   ' },
    { reason: 'a'.repeat(2001) }, { reason: 5 }, { reason: 'escaped\u0000NUL' }, { reason: 'unpaired\ud800surrogate' },
    { reason: '\udc00' }, { expectedStateSha256: hash.toUpperCase() }, { expectedStateSha256: null }]) {
    const f = fixture(); assert.equal((await f.request({ action: 'commit', payload: { ...commit(), ...change } })).status, 400);
    assert.equal(f.calls.length, 0);
  }
  const reason = '  ' + '😀'.repeat(2000) + '  ', f = fixture();
  assert.equal((await f.request({ action: 'commit', payload: { ...commit(), reason } })).status, 200);
  assert.equal(f.calls[0].args.p_payload.reason, reason);
});

test('anonymous, invalid Auth, forged subject, malformed claims and dead session cannot reach SQL', async () => {
  for (const options of [{ authError: { message: 'private Auth diagnostic' } }, { noUser: true }]) {
    const f = fixture(options), response = await f.request();
    assert.equal(response.status, 401); assert.deepEqual(await response.json(), { error: 'curriculum_transition_unauthorized' });
    assert.equal(f.calls.length, 0);
  }
  const anonymous = fixture(); assert.equal((await anonymous.request(undefined, null)).status, 401); assert.equal(anonymous.authCalls.length, 0);
  for (const options of [{ actor: other }, { live: false }]) {
    const f = fixture(options); assert.equal((await f.request()).status, 403); assert.equal(f.calls.length, 0);
  }
  for (const token of ['not-a-jwt', credential({ sub: other }), credential({ sub: null }),
    credential({ session_id: null }), credential({ session_id: 'bad' }),
    credential({ session_id: '00000000-0000-0000-0000-000000000000' }), credential({ aal: 'aal3' })]) {
    const f = fixture(); assert.equal((await f.request(undefined, token)).status, 403); assert.equal(f.calls.length, 0);
  }
});

test('AAL2 is mandatory for preview and commit; token roles and user metadata cannot supply current authority', async () => {
  for (const action of ['preview', 'commit']) {
    const f = fixture({ userDetails: { app_metadata: { aal: 'aal2', session_id: other }, user_metadata: { aal: 'aal2', role: 'admin' } } });
    const response = await f.request({ action, payload: action === 'preview' ? payload() : commit() }, credential({ aal: 'aal1', role: 'admin' }));
    assert.equal(response.status, 403); assert.deepEqual(await response.json(), { error: 'curriculum_transition_mfa_required' });
    assert.equal(f.calls.length, 0); assert.equal(f.budgetCalls.length, 0);
  }
  for (const options of [...['student', 'teacher', 'parent', 'school_admin'].map(role => ({ role })),
    { accountStatus: 'suspended' }, { noProfile: true }, { profileId: other }]) {
    const f = fixture({ ...options, userDetails: { user_metadata: { role: 'admin' } } });
    assert.equal((await f.request(undefined, credential({ role: 'admin' }))).status, 403); assert.equal(f.calls.length, 0);
  }
});

test('byte ceiling bounds dishonest and unknown-length streams, counts UTF-8 bytes, and cancels oversize', async () => {
  for (const [text, headers] of [
    [' '.repeat(1048577), {}], ['ա'.repeat(524289), { 'Content-Length': '1' }],
    ['{}', { 'Content-Length': '1048577' }],
  ]) {
    const f = fixture(), response = await f.request(text, credential(), headers);
    assert.equal(response.status, 400); assert.deepEqual(await response.json(), { error: 'curriculum_transition_request_too_large' });
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
  let canceled = false, reads = 0;
  const body = new ReadableStream({
    pull(controller) { reads++; controller.enqueue(new Uint8Array(524289)); }, cancel() { canceled = true; },
  });
  const f = fixture(), response = await f.handle(new Request('http://fixture.invalid', {
    method: 'POST', headers: { Authorization: 'Bearer ' + credential() }, body, duplex: 'half',
  }));
  assert.equal(response.status, 400); assert.equal(canceled, true); assert.ok(reads <= 3); assert.equal(f.authCalls.length, 0);
  const exactBody = JSON.stringify({ action: 'preview', payload: payload() });
  assert.equal((await fixture().request(exactBody + ' '.repeat(1048576 - Buffer.byteLength(exactBody)))).status, 200);
  const invalidUtf8 = new Uint8Array([0xc3, 0x28]);
  assert.equal((await fixture().handle(new Request('http://fixture.invalid', {
    method: 'POST', headers: { Authorization: 'Bearer ' + credential() }, body: invalidUtf8,
  }))).status, 400);
});

test('only exact public SQL errors are returned, with no diagnostics or automatic retry', async () => {
  for (const [suffix, status] of [['invalid', 400], ['forbidden', 403], ['mfa_required', 403],
    ['stale', 409], ['blocked', 409], ['idempotency_conflict', 409], ['busy', 503]]) {
    const message = 'curriculum_transition_' + suffix;
    const f = fixture({ rpcError: { message, code: 'P0001', details: 'private actor ' + actor, hint: 'private credential' } });
    const response = await f.request({ action: 'commit', payload: commit() });
    assert.equal(response.status, status); assert.deepEqual(await response.json(), { error: message }); assert.equal(f.calls.length, 1);
  }
  for (const message of ['private SQL detail ' + actor, 'curriculum_transition_stale: private detail',
    'curriculum_transition_finalizer_state_changed', 'curriculum_transition_history_changed',
    'curriculum_transition_isolation_required', 'baseline_compatibility_stale']) {
    const f = fixture({ rpcError: { message, details: 'private', hint: 'private' } }), response = await f.request();
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'curriculum_transition_service_unavailable' });
    assert.equal(f.calls.length, 1);
  }
});

test('receipt recovery returns exact original receipt; no post-commit auth read can hide success', async () => {
  const result = { ...receipt(), idempotent: true }, f = fixture({ result, failSecondAuth: true });
  const response = await f.request({ action: 'commit', payload: commit() });
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), result);
  assert.deepEqual(f.checks(), { liveChecks: 1, profileChecks: 1 }); assert.equal(f.calls.length, 1);
  const initial = fixture({ failSecondAuth: true });
  assert.equal((await initial.request({ action: 'commit', payload: commit() })).status, 200);
  assert.deepEqual(initial.checks(), { liveChecks: 1, profileChecks: 1 });
});

test('malformed, mismatched or unexpectedly expanded SQL envelopes cannot disclose private output', async () => {
  const bad = [null, [], {}, { ...preview(), privatePlan: [actor] }, { ...preview(), executionAllowed: true },
    { ...preview(), blockingReasons: ['private diagnostic ' + actor] }, { ...preview(), ready: false },
    { ...preview(), counts: { ...counts, privateReason: 'private' } }];
  for (const result of bad) {
    const response = await fixture({ result }).request();
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'curriculum_transition_service_unavailable' });
  }
  for (const result of [{ ...receipt(), extra: actor }, { ...receipt(), idempotent: 'true' },
    { ...receipt(), receipt: { ...receipt().receipt, requestId: other } },
    { ...receipt(), receipt: { ...receipt().receipt, scope: { ...receipt().receipt.scope, toReleaseId: other } } },
    { ...receipt(), receipt: { ...receipt().receipt, reason: 'private' } }]) {
    assert.equal((await fixture({ result }).request({ action: 'commit', payload: commit() })).status, 503);
  }
  const blocked = { ...preview(), ready: false, blockingReasons: ['outstanding_upload_lease'] };
  assert.deepEqual(await (await fixture({ result: blocked }).request()).json(), blocked);
});

test('rate denial bypasses transition RPC and unknown enforced route fails closed', async () => {
  const denied = new Response(JSON.stringify({ error: 'rate_limit_exceeded' }), { status: 429 });
  const f = fixture({ rateDenied: denied }); assert.equal(await f.request(), denied); assert.equal(f.calls.length, 0);
  const gate = createRateBudgetGate(() => 'enforce-v1');
  const unknown = fixture({ rateBudget: (...args) => gate(...args.slice(0, 4), 'unknown-curriculum-transition-fixture') });
  const response = await unknown.request(); assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'rate_budget_unavailable' }); assert.equal(unknown.calls.length, 0);
});

test('method, configuration and thrown service failures remain bounded and private', async () => {
  const f = fixture();
  assert.equal((await f.handle(new Request('http://fixture.invalid', { method: 'OPTIONS' }))).status, 200);
  const response = await f.handle(new Request('http://fixture.invalid', { method: 'GET' }));
  assert.equal(response.status, 405); assert.deepEqual(await response.json(), { error: 'method_not_allowed' });
  for (const options of [{ env: {} }, { authThrows: true }, { rpcThrows: true }, { profileError: { message: 'private profile detail' } }]) {
    const response = await fixture(options).request();
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: 'curriculum_transition_service_unavailable' });
  }
});
