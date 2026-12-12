import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransitionAuthority } from '../web/curriculum-transition-auth.mjs';
import { createReadOnlyClient } from '../web/supabase-browser.mjs';

const actorA = '11111111-1111-4111-8111-111111111111';
const actorB = '22222222-2222-4222-8222-222222222222';
const sessionId = '33333333-3333-4333-8333-333333333333';
const now = () => 1000000;
const jwt = (id = actorA, extra = {}) => 'e30.' + Buffer.from(JSON.stringify({ sub: id, session_id: sessionId, aal: 'aal2', exp: 2000, ...extra })).toString('base64url') + '.signature';
const session = (id = actorA, extra) => ({ user: { id }, access_token: jwt(id, extra) });
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
const tick = async () => { for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r)); };

function fixture({ current = session(), role = 'admin', status = 'active', getUser, profile, sessionRead, clock = now } = {}) {
  const calls = [], states = []; let callback, removed = 0;
  const client = {
    auth: {
      async getSession() { calls.push(['session']); return sessionRead ? sessionRead() : { data: { session: current }, error: null }; },
      async getUser(token) { calls.push(['user', token]); return getUser ? getUser(token) : { data: { user: { id: current?.user.id } }, error: null }; },
      onAuthStateChange(fn) { callback = fn; return { data: { subscription: { unsubscribe() { removed++; } } } }; },
      // Any credential-changing method is a failed regression in this gate.
      setSession() { throw Error('must_not_write_session'); },
      mfa: new Proxy({}, { get() { throw Error('must_not_start_mfa_flow'); } }),
    },
  };
  const createClient = (url, key, options) => {
    calls.push(['reader', url, key, options]);
    return { from(table) {
      calls.push(['from', table]); let id;
      const q = { select(columns) { calls.push(['select', columns]); return q; }, eq(field, value) { calls.push(['eq', field, value]); id = value; return q; },
        async maybeSingle() { return profile ? profile(id) : { data: { id, role, account_status: status }, error: null }; } };
      return q;
    } };
  };
  const authority = createTransitionAuthority({ client, createClient, url: 'https://isolated.invalid', key: 'public-only', now: clock });
  const stop = authority.subscribe(value => states.push(value));
  return { authority, calls, states, stop, removed: () => removed,
    change(next, event = next ? 'SIGNED_IN' : 'SIGNED_OUT') { current = next; callback(event, next); },
    replace(next) { current = next; } };
}

test('both active allowed roles require verified identity and use a pinned read-only profile bearer', async () => {
  for (const role of ['admin', 'content_admin']) {
    const f = fixture({ role });
    const result = await f.authority.read();
    assert.deepEqual(result, { actorId: actorA, token: jwt(), role, epoch: 1 });
    assert.equal(f.states.at(-1).status, 'ready');
    const reader = f.calls.find(x => x[0] === 'reader');
    assert.equal(typeof reader[3].accessToken, 'function');
    assert.equal(await reader[3].accessToken(), jwt());
    assert.deepEqual(Object.keys(reader[3]), ['accessToken']);
    assert.deepEqual(f.calls.filter(x => x[0] === 'select'), [['select', 'id,role,account_status']]);
    assert.ok(f.states.every(x => !JSON.stringify(x).includes('signature')));
    f.authority.destroy();
  }
});

test('signed-out and malformed local sessions allocate no Auth or profile authority', async () => {
  for (const current of [null, { user: { id: 'not-a-uuid' }, access_token: jwt() }, { user: { id: actorA }, access_token: '' }]) {
    const f = fixture({ current });
    assert.equal(await f.authority.read(), null);
    assert.equal(f.states.at(-1).status, 'signed_out');
    assert.deepEqual(f.calls.map(x => x[0]), ['session']);
    f.authority.destroy();
  }
});

test('failed Auth verification never trusts JWT claims or reads profile', async () => {
  const f = fixture({ getUser: async () => ({ data: { user: { id: actorA } }, error: { message: 'private-provider-canary' } }) });
  assert.equal(await f.authority.read(), null);
  assert.equal(f.states.at(-1).status, 'forbidden');
  assert.ok(!f.calls.some(x => x[0] === 'reader'));
  assert.doesNotMatch(JSON.stringify(f.states), /canary|signature/);
  f.authority.destroy();
});

test('verified tokens still require exact actor, valid session, future expiry and known AAL', async () => {
  const cases = [
    { token: jwt(actorB) }, { token: jwt(actorA, { session_id: '00000000-0000-0000-0000-000000000000' }) },
    { token: jwt(actorA, { exp: 1000 }) }, { token: jwt(actorA, { exp: '2000' }) },
    { token: jwt(actorA, { aal: 'aal3' }) }, { token: 'invalid' },
  ];
  for (const { token } of cases) {
    const f = fixture({ current: { user: { id: actorA }, access_token: token }, getUser: async () => ({ data: { user: { id: actorA } }, error: null }) });
    assert.equal(await f.authority.read(), null);
    assert.equal(f.states.at(-1).status, 'forbidden');
    assert.ok(!f.calls.some(x => x[0] === 'reader'));
    f.authority.destroy();
  }
});

test('AAL1 requires an already verified session; explicit recheck never enrolls or changes credentials', async () => {
  for (const role of ['admin', 'content_admin']) {
    const f = fixture({ current: session(actorA, { aal: 'aal1' }), role });
    assert.equal(await f.authority.read(), null);
    assert.equal(f.states.at(-1).status, 'mfa_required');
    assert.equal(f.states.at(-1).role, role);
    await f.authority.verify();
    assert.equal(f.states.at(-1).status, 'mfa_required');
    f.replace(session());
    assert.equal((await f.authority.read()).role, role);
    assert.equal(f.states.at(-1).status, 'ready');
    f.authority.destroy();
  }
});

test('inactive, other-role and mismatched profile rows fail closed', async () => {
  for (const p of [{ id: actorA, role: 'student', account_status: 'active' }, { id: actorA, role: 'content_admin', account_status: 'suspended' }, { id: actorB, role: 'admin', account_status: 'active' }, null]) {
    const f = fixture({ profile: async () => ({ data: p, error: null }) });
    assert.equal(await f.authority.read(), null);
    assert.equal(f.states.at(-1).status, 'forbidden');
    f.authority.destroy();
  }
});

test('delayed Auth replies cannot restore a previous account or publish its authority', async () => {
  const pending = deferred();
  const f = fixture({ getUser: token => token === jwt() ? pending.promise : Promise.resolve({ data: { user: { id: actorB } }, error: null }) });
  const old = f.authority.read(); await Promise.resolve();
  f.change(session(actorB)); await tick();
  assert.equal(f.states.at(-1).actorId, actorB);
  assert.equal(f.states.at(-1).status, 'ready');
  pending.resolve({ data: { user: { id: actorA } }, error: null });
  assert.equal(await old, null);
  assert.equal(f.states.at(-1).actorId, actorB);
  assert.equal(f.states.at(-1).status, 'ready');
  f.authority.destroy();
});

test('delayed profile and a silent shared-account replacement cannot borrow authority', async () => {
  const pending = deferred();
  const f = fixture({ profile: id => id === actorA ? pending.promise : Promise.resolve({ data: { id, role: 'admin', account_status: 'active' }, error: null }) });
  const old = f.authority.read(); await Promise.resolve(); await Promise.resolve();
  f.replace(session(actorB));
  pending.resolve({ data: { id: actorA, role: 'admin', account_status: 'active' }, error: null });
  assert.equal(await old, null);
  await tick();
  assert.equal(f.states.at(-1).actorId, actorB);
  assert.equal(f.states.at(-1).status, 'ready');
  assert.ok(!f.states.some(x => x.status === 'ready' && x.actorId === actorA));
  f.authority.destroy();
});

test('token refresh invalidates old reads without turning the same actor into another owner', async () => {
  const f = fixture(); await f.authority.read(); const firstEpoch = f.states.at(-1).epoch;
  f.change(session(actorA, { exp: 3000 }), 'TOKEN_REFRESHED'); await tick();
  assert.equal(f.states.at(-1).status, 'ready');
  assert.equal(f.states.at(-1).epoch, firstEpoch);
  const changed = await f.authority.read();
  assert.equal(changed.token, jwt(actorA, { exp: 3000 }));
  f.change(null); await tick();
  assert.equal(f.states.at(-1).status, 'signed_out');
  assert.ok(f.states.at(-1).epoch > firstEpoch);
  f.authority.destroy();
});

test('network failures are fixed unavailable states; destroy unsubscribes once and ignores late work', async () => {
  const unavailable = fixture({ profile: async () => { throw Error('private-database-canary'); } });
  assert.equal(await unavailable.authority.read(), null);
  assert.equal(unavailable.states.at(-1).status, 'unavailable');
  assert.doesNotMatch(JSON.stringify(unavailable.states), /canary|signature/);
  unavailable.authority.destroy();
  const pending = deferred(); const f = fixture({ getUser: () => pending.promise });
  const read = f.authority.read(); await Promise.resolve(); const before = f.states.length;
  f.authority.destroy(); f.authority.destroy();
  pending.resolve({ data: { user: { id: actorA } }, error: null });
  assert.equal(await read, null);
  assert.equal(await f.authority.read(), null);
  assert.equal(f.removed(), 1); assert.equal(f.states.length, before);
});

 test('a token that expires during asynchronous entry reads is not ready', async () => {
  let time = 1000000;
  const f = fixture({ clock: () => time, profile: async id => { time = 2000001; return { data: { id, role: 'admin', account_status: 'active' }, error: null }; } });
  assert.equal(await f.authority.read(), null);
  assert.equal(f.states.at(-1).status, 'forbidden');
  f.authority.destroy();
 });

test('the lightweight pinned read factory sends the profile bearer without an Auth or Realtime client', async () => {
  const current = session(), requests = [], states = [], readers = [];
  const previousFetch = globalThis.fetch;
  const shared = { auth: { getSession: async () => ({ data: { session: current }, error: null }), getUser: async token => ({ data: { user: { id: actorA } }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
  const authority = createTransitionAuthority({ client: shared, url: 'https://isolated.invalid', key: 'public-only', now,
    createClient(url, key, options) {
      const reader = createReadOnlyClient(url, key, options);
      readers.push(reader); return reader;
    } });
  globalThis.fetch = async (url, options) => { requests.push({ url, options }); return Response.json({ id: actorA, role: 'admin', account_status: 'active' }); };
  try {
    authority.subscribe(value => states.push(value));
    assert.equal((await authority.read()).actorId, actorA);
    assert.equal(readers.length, 1);
    assert.equal(readers[0].auth, undefined);
    assert.equal(readers[0].realtime, undefined);
    assert.equal(requests.length, 1);
    assert.match(String(requests[0].url), /rest\/v1\/profiles\?/);
    assert.equal(new Headers(requests[0].options.headers).get('authorization'), 'Bearer ' + current.access_token);
    assert.equal(requests[0].options.cache, 'no-store');
    assert.equal(requests[0].options.credentials, 'omit');
    assert.equal(requests[0].options.redirect, 'error');
    assert.equal(states.at(-1).status, 'ready');
  } finally { authority.destroy(); globalThis.fetch = previousFetch; }
});

test('failed Auth-state subscription registration cannot later grant authority', async () => {
  for (const registration of [() => { throw Error('private-subscription-canary'); }, () => ({ data: { subscription: {} } }), () => undefined]) {
    const states = []; let reads = 0, verifications = 0, profileReads = 0;
    const authority = createTransitionAuthority({
      client: { auth: { onAuthStateChange: registration, getSession: async () => { reads++; return { data: { session: session() } }; }, getUser: async () => { verifications++; return { data: { user: { id: actorA } } }; } } },
      createClient() { profileReads++; throw Error('should_not_read_profile'); }, url: 'https://isolated.invalid', key: 'public-only', now,
    });
    authority.subscribe(value => states.push(value));
    assert.equal(await authority.read(), null);
    await authority.verify();
    assert.equal(states.at(-1).status, 'unavailable');
    assert.ok(states.every(value => value.status !== 'ready'));
    assert.equal(reads, 0); assert.equal(verifications, 0); assert.equal(profileReads, 0);
    assert.doesNotMatch(JSON.stringify(states), /canary|signature/);
    authority.destroy();
  }
});

test('a malformed registration cannot revive authority through its retained callback', async () => {
  let callback, reads = 0; const states = [];
  const authority = createTransitionAuthority({ client: { auth: {
    onAuthStateChange(fn) { callback = fn; return { data: { subscription: { unsubscribe: 'invalid' } } }; },
    async getSession() { reads++; return { data: { session: session() } }; },
  } }, now });
  authority.subscribe(value => states.push(value));
  callback('SIGNED_IN', session()); await tick();
  assert.equal(await authority.read(), null); assert.equal(reads, 0);
  assert.ok(states.every(value => value.status === 'unavailable'));
  authority.destroy(); callback('SIGNED_IN', session(actorB)); await tick();
  assert.equal(reads, 0);
});
