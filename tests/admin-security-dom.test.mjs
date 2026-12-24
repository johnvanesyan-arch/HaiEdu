import * as interfaceCopyBindings from './fixtures/interface-copy-bindings.mjs';
import * as rateFeedbackBindings from '../web/rate-budget-feedback.mjs';
import {authErrorMessage} from '../web/auth-feedback.mjs';
import {sessionOwner as accountSessionIdentity} from '../web/auth-session-publication.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../web/admin-security.js', import.meta.url), 'utf8');

// Any HTML sink fails immediately, including sinks used while replacing old UI.
class Element {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.listeners = {};
    this.textContent = '';
    this.value = '';
    this.disabled = false;
    this.attributes = {};
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: name => classes.has(name),
      toggle: (name, on = !classes.has(name)) => on ? classes.add(name) : classes.delete(name),
    };
  }
  set innerHTML(_) { throw new Error('HTML parsing is forbidden'); }
  insertAdjacentHTML() { throw new Error('HTML parsing is forbidden'); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(event, handler) { this.listeners[event] = handler; }
  removeEventListener(event) { delete this.listeners[event]; }
  setAttribute(name, value) { this.attributes[name] = String(value); this[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; delete this[name]; }
  querySelectorAll(selector) {
    const names = new Set(selector.split(',').map(value => value.trim().toLowerCase()));
    const found = [];
    for (const child of this.children) {
      if (names.has(child.tagName.toLowerCase()) || names.has('*')) found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  scrollIntoView() {}
}

function harness({ factors = [], level = 'aal1', confirms = true, holdVerify = false, profile = { role: 'admin', account_status: 'active' } } = {}) {
  const elements = new Map();
  const calls = { removed: [], verified: [], lists: 0, profiles: 0, mainMfa: 0, mainRefresh: 0, mainProfile: 0, confirms: 0, redirects: [] };
  const actor = '79000000-0000-4000-8000-000000000001';
  const token = 'e30.' + Buffer.from(JSON.stringify({sub: actor, session_id: '79000000-0000-4000-8000-000000000101', aal: level, exp: 4102444800})).toString('base64url') + '.fictional';
  const session = {user: {id: actor}, access_token: token, refresh_token: 'fictional-refresh'};
  let releaseVerify;
  const tags = {challengeForm: 'form', enrollVerifyForm: 'form', challengeFactor: 'select', challengeCode: 'input', enrollCode: 'input',
    challengeSubmit: 'button', enrollSubmit: 'button', startEnrollBtn: 'button', addBackupBtn: 'button', enrollmentQr: 'img'};
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Element(tags[id] ?? 'div'));
    return elements.get(id);
  };
  get('challengeForm').append(get('challengeFactor'), get('challengeCode'), get('challengeSubmit'));
  get('enrollVerifyForm').append(get('enrollCode'), get('enrollSubmit'));
  get('enrollmentDetails').append(get('enrollmentQr'), get('enrollmentSecret'), get('enrollVerifyForm'));
  get('enrollPanel').append(get('startEnrollBtn'), get('enrollmentDetails'));
  get('challengePanel').append(get('challengeForm'));
  get('factorPanel').append(get('addBackupBtn'), get('factorList'));
  get('securityConsole').append(get('challengePanel'), get('enrollPanel'), get('factorPanel'));
  const client = {
    auth: {
      getSession: async () => ({data: {session}}),
      mfa: new Proxy({}, {get() { calls.mainMfa++; throw Error('Mutable main MFA client must not be used'); }}),
      refreshSession: async () => { calls.mainRefresh++; throw Error('Component must not refresh the mutable main session'); },
    },
    from() { calls.mainProfile++; throw Error('Profile must be read through the pinned facade'); },
  };
  async function createAccountMfaScope(main, snapshot, {isCurrent}) {
    assert.equal(main, client); assert.equal(snapshot.user.id, actor); assert.equal(snapshot.access_token, token);
    let disposed = false;
    const current = () => { if (disposed || !isCurrent()) throw Object.assign(Error('account_session_changed'), {code: 'account_session_changed'}); };
    return {
      profile: async () => { current(); calls.profiles++; return {...profile, id: actor}; },
      state: async () => { current(); calls.lists++; return {aal: {currentLevel: level}, factors: {
        totp: factors.filter(f => f.factor_type === 'totp'), phone: factors.filter(f => f.factor_type === 'phone'),
      }}; },
      verify: async args => {
        current(); calls.verified.push(args);
        if (holdVerify) await new Promise(resolve => { releaseVerify = resolve; });
        current(); return session;
      },
      remove: async id => { current(); calls.removed.push(id); },
      enroll: async () => { current(); return {id: 'pending', totp: {qr_code: 'data:fictional', secret: 'fixture-only'}}; },
      dispose() { disposed = true; },
    };
  }
  const documentListeners = {};
  const context = vm.createContext(Object.assign({},interfaceCopyBindings,Object.assign({
    document: { getElementById: get, createElement: tag => new Element(tag), addEventListener: (name, fn) => { documentListeners[name] = fn; },
      removeEventListener: name => { delete documentListeners[name]; }, querySelectorAll: selector => selector.split(',').flatMap(part => {
        const match = part.trim().match(/^#([\w-]+)\s+(.+)$/);
        return match ? get(match[1]).querySelectorAll(match[2]) : [];
      }) },
    window: { __haieduSupabaseClient: client, location: { assign: url => calls.redirects.push(url) }, addEventListener() {}, removeEventListener() {} },
    createAccountMfaScope, accountSessionIdentity, authErrorMessage, atob, TextDecoder, queueMicrotask,
    confirm: () => { calls.confirms++; return confirms; },
  },rateFeedbackBindings)));
  const functions = source.replace(/^import .*;\n/gm, '').split('$("challengeForm").addEventListener')[0];
  vm.runInContext(functions + '\nglobalThis.api = { bootstrapSecurity, renderFactors, verifyChallenge, removeFactor, reload: () => runMfaAction("mfa", (scope,ctx) => loadSecurityState(scope,ctx)) };', context);
  return { get, calls, api: context.api, session, releaseVerify: () => releaseVerify?.() };
}

const hostileName = '<img src=x onerror="globalThis.pwned=1"> & " Armenian հայերեն';
const hostileId = '\"><svg onload="globalThis.pwned=1">';
const factor = (id, name, type = 'totp') => ({ id, friendly_name: name, factor_type: type, status: 'verified' });

test('challenge options preserve hostile text and exact IDs without parsing HTML', async () => {
  const h = harness({ factors: [factor(hostileId, hostileName), factor('phone-id', '', 'phone'), { ...factor('pending', 'pending'), status: 'unverified' }] });
  await h.api.bootstrapSecurity(h.session);
  const options = h.get('challengeFactor').children;
  assert.equal(options.length, 2);
  assert.equal(options[0].tagName, 'option');
  assert.equal(options[0].value, hostileId);
  assert.equal(options[0].textContent, hostileName);
  assert.equal(options[0].children.length, 0);
  assert.equal(options[1].textContent, 'Սարք 2');
  h.get('challengeFactor').value = hostileId;
  h.get('challengeCode').value = ' 123456 ';
  await h.api.verifyChallenge({ preventDefault() {} });
  assert.equal(h.calls.verified[0].factorId, hostileId);
  assert.equal(h.calls.verified[0].code, '123456');
  assert.deepEqual(h.calls.redirects, ['./admin.html']);
  await h.api.reload();
  assert.equal(h.get('challengeFactor').children.length, 2);
  assert.equal(h.calls.mainMfa, 0); assert.equal(h.calls.mainProfile, 0);
});

test('factor rows use text and dataset, retain labels and remove the exact selected factor', async () => {
  const h = harness({ level: 'aal2', factors: [factor('first', hostileName), factor(hostileId, '', 'phone')] });
  await h.api.bootstrapSecurity(h.session);
  const rows = h.get('factorList').children;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].children[0].children[0].textContent, hostileName);
  assert.equal(rows[0].children[0].children[0].children.length, 0);
  assert.match(rows[0].children[0].children[1].textContent, /Կոդերի հավելված/);
  assert.match(rows[1].children[0].children[1].textContent, /Հեռախոս/);
  const button = rows[1].children[1];
  assert.equal(button.type, 'button');
  assert.equal(button.dataset.removeFactor, hostileId);
  await button.listeners.click();
  assert.deepEqual(h.calls.removed, [hostileId]);
  assert.equal(h.calls.mainRefresh, 0);
  assert.equal(h.get('factorList').children.length, 2);
});

test('sole factor remains protected and cancelled removal makes no request', async () => {
  const h = harness({ level: 'aal2', factors: [factor('only', '')] });
  await h.api.bootstrapSecurity(h.session);
  assert.equal(h.get('factorList').children[0].children.length, 1, 'no remove button');
  assert.match(h.get('factorList').children[0].children[0].children[1].textContent, /հեռացնել հնարավոր չէ/);
  await h.api.removeFactor('only');
  assert.equal(h.calls.confirms, 0);
  assert.deepEqual(h.calls.removed, []);
  const cancelled = harness({ level: 'aal2', confirms: false, factors: [factor('a', 'A'), factor('b', 'B')] });
  await cancelled.api.bootstrapSecurity(cancelled.session);
  await cancelled.get('factorList').children[0].children[1].listeners.click();
  assert.deepEqual(cancelled.calls.removed, []);
});

test('no-factor enrollment and active-admin entry boundaries remain unchanged', async () => {
  const empty = harness();
  await empty.api.bootstrapSecurity(empty.session);
  assert.equal(empty.get('enrollPanel').classList.contains('hidden'), false);
  assert.equal(empty.get('challengePanel').classList.contains('hidden'), true);
  for (const profile of [{ role: 'student', account_status: 'active' }, { role: 'admin', account_status: 'archived' }]) {
    const denied = harness({ profile });
    await denied.api.bootstrapSecurity(denied.session);
    assert.equal(denied.calls.lists, 0);
    assert.equal(denied.get('securityConsole').classList.contains('hidden'), true);
  }
  const signedOut = harness();
  await signedOut.api.bootstrapSecurity(null);
  assert.equal(signedOut.calls.lists, 0);
});

test('two challenge submissions share one pending mutation and one redirect', async () => {
  const h = harness({ factors: [factor('only', 'One')], holdVerify: true });
  await h.api.bootstrapSecurity(h.session);
  h.get('challengeFactor').value = 'only'; h.get('challengeCode').value = '123456';
  const first = h.api.verifyChallenge({preventDefault() {}}), second = h.api.verifyChallenge({preventDefault() {}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.verified.length, 1);
  h.releaseVerify(); await Promise.all([first, second]);
  assert.deepEqual(h.calls.redirects, ['./admin.html']);
  assert.equal(h.calls.mainMfa, 0); assert.equal(h.calls.mainRefresh, 0);
});
