// Focused Edge boundary doubles. Actual SQL/Auth/archived-context qualification
// is separate; these tests never invent provider, content or human acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCurriculumWorkHandler, CURRICULUM_WORK_VERSION } from '../supabase/functions/_shared/curriculum-work-handler.mjs';

const actor = '71000000-0000-4000-8000-000000000010';
const session = '71000000-0000-4000-8000-000000000401';
const record = '71000000-0000-4000-8000-000000000900';
const other = '71000000-0000-4000-8000-000000000012';
const fingerprint = 'a'.repeat(64);
const expected = { expectedFingerprint: fingerprint, expectedRevision: null };
const credential = (changes = {}) => 'fixture.' + Buffer.from(JSON.stringify({ sub: actor, session_id: session, aal: 'aal1', ...changes })).toString('base64url') + '.synthetic';
const list = (items = [], more = false, next = null) => ({ version: CURRICULUM_WORK_VERSION, readOnly: true, items, hasMore: more, nextOffset: next });

function fixture(options = {}) {
  const calls = [], authCalls = [], budgets = [];
  let live = 0;
  const admin = {
    auth: { getUser: async token => {
      authCalls.push(token);
      return { data: options.noUser ? {} : { user: { id: options.actor ?? actor,
        user_metadata: { role: 'admin', actorId: other, session_id: other } } }, error: options.authError ?? null };
    } },
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { data: options.result ?? list(), error: options.rpcError ?? null };
    },
  };
  const handle = createCurriculumWorkHandler({
    createAdmin: () => { if (options.throwClient) throw Error('private client diagnostic'); return admin; },
    hasActiveLiveSession: async (_client, token, id) => {
      assert.equal(id, options.actor ?? actor); assert.equal(token, options.token ?? credential());
      live++;
      return options.inactive !== true && !(options.finalInactive && live > 1);
    },
    env: options.env ?? { url: 'http://fixture.invalid', key: 'fixture-only' },
    rateBudget: async (...args) => { budgets.push(args); return options.denied ?? null; },
  });
  const request = (body = { action: 'list', payload: {} }, token = options.token ?? credential(), headers = {}) => handle(new Request('http://fixture.invalid', {
    method: 'POST', headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return { handle, request, calls, authCalls, budgets, live: () => live };
}

test('self actor and session come from the same verified credential; metadata never selects identity', async () => {
  const f = fixture(); const response = await f.request();
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), list());
  assert.deepEqual(f.calls, [{ name: 'service_curriculum_work', args: {
    p_student_id: actor, p_auth_session_id: session, p_action: 'list', p_payload: { offset: 0 },
  } }]);
  assert.deepEqual(f.authCalls, [credential()]); assert.equal(f.live(), 2);
  assert.equal(f.budgets.length, 1); assert.equal(f.budgets[0][2], actor);
  assert.equal(f.budgets[0][3], credential()); assert.equal(f.budgets[0][4], 'manage-curriculum-work');
  assert.equal(response.headers.get('cache-control'), 'no-store'); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('global list needs no active academic selection and course filter forwards exactly the supplied pair', async () => {
  const f = fixture(); assert.equal((await f.request({ action: 'list' })).status, 200);
  const g = fixture();
  assert.equal((await g.request({ action: 'list', payload: { offset: 25, enrollmentId: record.toUpperCase(), unitId: other.toUpperCase() } })).status, 200);
  assert.deepEqual(g.calls[0].args.p_payload, { offset: 25, enrollmentId: record, unitId: other });
});

test('detail forwards only immutable record kind/id and requires the same result identity', async () => {
  for (const kind of ['session', 'writing']) {
    const item = { kind, id: record, title: null };
    const f = fixture({ result: { version: CURRICULUM_WORK_VERSION, readOnly: true, item, ignored: 'not returned' } });
    const response = await f.request({ action: 'detail', payload: { kind, id: record.toUpperCase() } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { version: CURRICULUM_WORK_VERSION, readOnly: true, item });
    assert.deepEqual(f.calls[0].args.p_payload, { kind, id: record });
  }
  const f = fixture({ result: { version: CURRICULUM_WORK_VERSION, readOnly: true, item: { kind: 'session', id: other } } });
  assert.equal((await f.request({ action: 'detail', payload: { kind: 'session', id: record } })).status, 503);
});

test('observational hold forwards an exact expected snapshot and immutable request identity', async () => {
  const hold = { id: other, disposition: 'held_unchanged', fingerprint, revision: null, isStale: true };
  const item = { kind: 'session', id: record, state: 'completed', hold };
  const result = { version: CURRICULUM_WORK_VERSION, readOnly: false, observational: true,
    learningChanged: false, blockersCleared: false, hold, item, idempotent: true, secret: 'discard' };
  const f = fixture({ result });
  const response = await f.request({ action: 'record_hold', payload: { kind: 'session', id: record, ...expected,
    reason: 'Cannot finish before the curriculum change.', requestId: other.toUpperCase() } });
  assert.equal(response.status, 200);
  const data = await response.json(); assert.equal(data.idempotent, true); assert.equal(data.item.state, 'completed');
  assert.equal(data.hold.isStale, true); assert.equal(data.secret, undefined);
  assert.deepEqual(f.calls[0].args.p_payload, { kind: 'session', id: record, ...expected,
    reason: 'Cannot finish before the curriculum change.', requestId: other });
  for (const patch of [{ observational: false }, { learningChanged: true }, { blockersCleared: true },
    { readOnly: true }, { hold: { id: other, disposition: 'closed' } }]) {
    const bad = fixture({ result: { ...result, ...patch } });
    assert.equal((await bad.request({ action: 'record_hold', payload: { kind: 'session', id: record, ...expected,
      reason: 'Saved unchanged.', requestId: other } })).status, 503);
  }
});

test('resume accepts only the exact owned active session; it never requests allocation or substitutes another record', async () => {
  const item = { kind: 'session', id: record, state: 'active' };
  const result = { version: CURRICULUM_WORK_VERSION, readOnly: true, kind: 'session', id: record,
    session: { id: record, status: 'active', mode: 'practice', answered_count: 1, planned_item_count: 3 }, writing: null, item };
  const payload = { kind: 'session', id: record, ...expected };
  const f = fixture({ result }); assert.equal((await f.request({ action: 'resume', payload })).status, 200);
  assert.equal(f.calls[0].name, 'service_curriculum_work');
  assert.deepEqual(f.calls[0].args.p_payload, payload);
  for (const session of [{ ...result.session, id: other }, { ...result.session, status: 'completed' }, null]) {
    const bad = fixture({ result: { ...result, session } });
    assert.equal((await bad.request({ action: 'resume', payload })).status, 503);
  }
});

test('writing resume binds original work identity and integer revision', async () => {
  const payload = { kind: 'writing', id: record, expectedFingerprint: fingerprint, expectedRevision: 2 };
  const result = { version: CURRICULUM_WORK_VERSION, readOnly: true, kind: 'writing', id: record,
    session: null, writing: { workId: record, taskId: other, revision: 2 }, item: { kind: 'writing', id: record } };
  const f = fixture({ result }); assert.equal((await f.request({ action: 'resume', payload })).status, 200);
  assert.deepEqual(f.calls[0].args.p_payload, payload);
  const bad = fixture({ result: { ...result, writing: { ...result.writing, workId: other } } });
  assert.equal((await bad.request({ action: 'resume', payload })).status, 503);
});

test('snapshot requirements, bounded reasons and idempotency keys fail before authentication', async () => {
  const payload = { kind: 'session', id: record, ...expected };
  const bad = [ { ...payload, expectedFingerprint: 'x'.repeat(64) }, { ...payload, expectedRevision: 0 },
    { kind: 'session', id: record }, { ...payload, studentId: other },
    { ...payload, kind: 'writing' }, { ...payload, kind: 'writing', expectedRevision: -1 },
    { ...payload, kind: 'writing', expectedRevision: 1.5 } ];
  for (const selected of bad) {
    const f = fixture(); assert.equal((await f.request({ action: 'resume', payload: selected })).status, 400);
    assert.equal(f.authCalls.length, 0);
  }
  for (const reason of ['', '   ', 'x'.repeat(1001), null]) {
    const f = fixture(); assert.equal((await f.request({ action: 'record_hold', payload: { ...payload, reason, requestId: other } })).status, 400);
    assert.equal(f.authCalls.length, 0);
  }
  const f = fixture(); assert.equal((await f.request({ action: 'record_hold', payload: { ...payload, reason: 'Keep saved work.', requestId: 'bad' } })).status, 400);
});

test('write actions, foreign identities, unknown selectors, incomplete filters and malformed pagination never reach Auth or SQL', async () => {
  const invalid = [null, [], {}, { action: 'serve' }, { action: 'save' }, { action: 'answer' },
    { action: 'list', studentId: other }, { action: 'list', payload: { studentId: other } },
    { action: 'list', payload: { actorId: other } }, { action: 'list', payload: { p_auth_session_id: other } },
    { action: 'list', payload: { enrollmentId: record } }, { action: 'list', payload: { unitId: record } },
    { action: 'list', payload: { offset: true } }, { action: 'list', payload: { offset: -1 } },
    { action: 'list', payload: { offset: 1.5 } }, { action: 'list', payload: { offset: 100001 } },
    { action: 'list', payload: { offset: '25' } }, { action: 'list', payload: { limit: 100 } },
    { action: 'detail', payload: { kind: 'question', id: record } }, { action: 'detail', payload: { kind: 'session' } },
    { action: 'detail', payload: { kind: 'session', id: 'bad' } }, { action: 'detail', payload: { kind: 'session', id: record, enrollmentId: record } }];
  for (const body of invalid) {
    const f = fixture(); const response = await f.request(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.deepEqual(await response.json(), { error: 'curriculum_work_invalid' });
    assert.equal(f.authCalls.length, 0); assert.equal(f.calls.length, 0);
  }
});

test('bounded JSON refuses declared and streamed oversized bodies plus invalid JSON', async () => {
  for (const [body, headers] of [['{', {}], [' '.repeat(4097), {}], ['{}', { 'Content-Length': '4097' }]]) {
    const f = fixture(); assert.equal((await f.request(body, credential(), headers)).status, 400); assert.equal(f.calls.length, 0);
  }
  const f = fixture();
  const request = new Request('http://fixture.invalid', { method: 'POST', headers: { Authorization: 'Bearer ' + credential() }, duplex: 'half',
    body: new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(2000)); controller.enqueue(new Uint8Array(2200)); controller.close(); } }) });
  assert.equal((await f.handle(request)).status, 400); assert.equal(f.authCalls.length, 0);
});

test('invalid Auth, mismatched verified subject and absent/bad session or assurance are denied', async () => {
  for (const options of [{ noUser: true }, { authError: { message: 'private provider diagnostic' } }]) {
    const f = fixture(options); assert.equal((await f.request()).status, 401); assert.equal(f.calls.length, 0);
  }
  for (const token of [credential({ sub: other }), credential({ session_id: null }), credential({ session_id: 'bad' }), credential({ aal: 'unknown' }), 'not-a-token']) {
    const f = fixture({ token }); assert.equal((await f.request()).status, 403); assert.equal(f.calls.length, 0);
  }
  const f = fixture(); assert.equal((await f.request(undefined, null)).status, 401); assert.equal(f.authCalls.length, 0);
});

test('inactive account/session blocks before SQL and a revoked session after reading prevents disclosure', async () => {
  const f = fixture({ inactive: true }); assert.equal((await f.request()).status, 403); assert.equal(f.calls.length, 0);
  const g = fixture({ finalInactive: true, result: list([{ kind: 'session', id: record }]) });
  const response = await g.request(); assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'curriculum_work_forbidden' }); assert.equal(g.calls.length, 1);
});

test('rate denial is returned unchanged before any history RPC', async () => {
  const denied = new Response('{"error":"rate_limit_exceeded"}', { status: 429, headers: { 'Retry-After': '2' } });
  const f = fixture({ denied }); const response = await f.request();
  assert.equal(response, denied); assert.equal(response.status, 429); assert.equal(f.calls.length, 0);
});

test('only exact public SQL errors are mapped; missing and foreign detail share not-found', async () => {
  for (const [message, status, error] of [['learning_context_unavailable', 403, 'curriculum_work_forbidden'],
    ['curriculum_work_forbidden', 403, 'curriculum_work_forbidden'], ['curriculum_work_invalid', 400, 'curriculum_work_invalid'],
    ['curriculum_work_not_found', 404, 'curriculum_work_not_found'],
    ['curriculum_work_conflict', 409, 'curriculum_work_conflict'],
    ['curriculum_work_cannot_continue', 409, 'curriculum_work_cannot_continue'],
    ['private diagnostic includes curriculum_work_not_found ' + other, 503, 'curriculum_work_unavailable']]) {
    const f = fixture({ rpcError: { message } }); const response = await f.request({ action: 'detail', payload: { kind: 'session', id: record } });
    assert.equal(response.status, status); assert.deepEqual(await response.json(), { error });
  }
});

test('pagination envelope must be bounded, versioned, readonly and internally consistent', async () => {
  const rows = Array.from({ length: 25 }, () => ({ kind: 'session', id: record }));
  const good = fixture({ result: list(rows, true, 25) }); assert.equal((await good.request()).status, 200);
  for (const result of [{}, { ...list(), version: 'unknown' }, { ...list(), readOnly: false }, list(rows.concat(rows)),
    list(rows, true, 50), list([], true, 25), list([], false, 0), list([{ kind: 'question', id: record }])]) {
    const f = fixture({ result }); assert.equal((await f.request()).status, 503);
  }
});

test('OPTIONS/method/configuration failures do not begin reads or expose internal errors', async () => {
  const f = fixture(); assert.equal((await f.handle(new Request('http://fixture.invalid', { method: 'OPTIONS' }))).status, 200);
  assert.equal((await f.handle(new Request('http://fixture.invalid'))).status, 405); assert.equal(f.calls.length, 0);
  const g = fixture({ env: {} }); assert.equal((await g.request()).status, 503);
  const h = fixture({ throwClient: true }); const response = await h.request(); assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'curriculum_work_unavailable' });
});
