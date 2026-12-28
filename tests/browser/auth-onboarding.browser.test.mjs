import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';

const root = process.env.BF15_BROWSER_SOURCE_ROOT || fileURLToPath(new URL('../../web/', import.meta.url));
const origin = 'https://account-onboarding.test';
let browser;
before(async () => { browser = await chromium.launch({ headless: true }); });
after(async () => { await browser?.close(); });

async function fixture(t, { view = 'login', code = 'weak_password', thrown = false, held = false,
  challenge = false, role = 'student', badConfig = false, providerLoad = 'ready', configMode = 'fixture', heldSession = false, heldScript = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 375, height: 900 }, reducedMotion: 'reduce' });
  t.after(() => context.close());
  const unexpected = [];
  await context.addInitScript(({ view, code, thrown, held, challenge, role, providerLoad, heldSession }) => {
    const actor = '00000000-0000-4000-8000-000000000001';
    const initial = ['recovery', 'invitation', 'privacy'].includes(view);
    const listeners = [];
    const state = window.__authFixture = { calls: [], role, session: initial ? { user: { id: actor }, access_token: 'synthetic-session' } : null,
      release: null, switchAccount() {
        this.session = { user: { id: '00000000-0000-4000-8000-000000000002' }, access_token: 'synthetic-next' };
        for (const cb of listeners) cb('SIGNED_IN', this.session);
      } };
    const error = code ? { code, status: /rate_limit/.test(code) ? 429 : 422, message: 'Synthetic provider response' } : null;
    async function reply(method, args) {
      state.calls.push({ method, args });
      if (held) await new Promise(resolve => { state.release = resolve; });
      if (thrown) throw new TypeError('Failed to fetch');
      return { data: { session: null }, error };
    }
    const query = { select() { return this; }, eq() { return this; }, async maybeSingle() {
      return { data: { role: state.role, account_status: 'active', display_name: 'Synthetic learner' }, error: null };
    } };
    window.__haieduSupabaseClient = { auth: {
      getSession: async () => {
        if (heldSession) await new Promise(resolve => { state.releaseInitial = resolve; });
        return { data: { session: state.session }, error: null };
      },
      getUser: async () => ({ data: { user: state.session ? { id: state.session.user.id, email: 'synthetic@example.invalid' } : null }, error: null }),
      onAuthStateChange(cb) { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithPassword: args => reply('login', args),
      signUp: args => reply('register', args),
      updateUser: args => reply('password', args),
      resetPasswordForEmail: (email, options) => reply('reset', { email, options }),
    }, from: () => query, functions: { async invoke(name, args) {
      if (name === 'get-my-privacy') return { data: { account: { role: state.role, status: 'active', displayName: 'Synthetic account', email: 'synthetic@example.invalid' }, preferences: {}, dataInventory: {} }, error: null };
      state.calls.push({ method: name, args });
      return { data: { completed: true }, error: null };
    } } };
    window.__installSyntheticChallenge = () => {
      const c = window.__challengeFixture = { renders: [], removed: [] };
      window.turnstile = {
        render(target, options) {
          const id = String(c.renders.length + 1);
          const frame = document.createElement('iframe');
          frame.title = 'Synthetic security check';
          frame.width = options.size === 'compact' ? '150' : '300';
          frame.height = options.size === 'compact' ? '140' : '65';
          target.append(frame); c.renders.push({ id, options, target, pageUrl: location.href }); return id;
        },
        remove(id) { c.removed.push(id); c.renders.find(x => x.id === id)?.target.replaceChildren(); },
      };
    };
    if (challenge && providerLoad === 'ready') window.__installSyntheticChallenge();
  }, { view, code, thrown, held, challenge, role, providerLoad, heldSession });
  let providerRequests = 0, releaseProvider, releaseScript;
  const scriptReady = heldScript && new Promise(resolve => { releaseScript = resolve; });
  t.after(() => releaseScript?.());
  const csp = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url))).headers
    .find(h => h.source === '/(.*)').headers.find(h => h.key === 'Content-Security-Policy').value;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://challenges.cloudflare.com' && url.pathname === '/turnstile/v0/api.js') {
      providerRequests++;
      if (providerLoad === 'fail-once' && providerRequests === 1) return route.abort('failed');
      if (providerLoad === 'hold') await new Promise(resolve => { releaseProvider = resolve; });
      return route.fulfill({ contentType: 'text/javascript', body: 'window.__installSyntheticChallenge();' });
    }
    if (url.origin !== origin) { unexpected.push(url.hostname); return route.abort(); }
    let name = url.pathname.slice(1);
    if (name === 'account-access') name += '.html';
    if (name === 'account-access.js' && heldScript) await scriptReady;
    if (name === 'config.js') return route.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="https://synthetic.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic-key";' });
    if (name === 'auth-challenge-config.mjs' && configMode !== 'actual') return route.fulfill({ contentType: 'text/javascript', body: `export const AUTH_CHALLENGE={enabled:${challenge},provider:"turnstile",siteKey:${JSON.stringify(badConfig ? '' : 'synthetic-key')}};` });
    if (['index.html', 'teacher.html', 'school-admin', 'content.html', 'admin.html'].includes(name)) return route.fulfill({ contentType: 'text/html', body: '<p>Authorized destination</p>' });
    try {
      const path = resolve(root, name);
      if (!path.startsWith(resolve(root) + '/')) throw Error('Unexpected local path');
      const body = await readFile(path);
      const type = ({ '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' })[extname(name)] || 'application/octet-stream';
      return route.fulfill({ contentType: type, body, ...(type === 'text/html' ? { headers: { 'Content-Security-Policy': csp } } : {}) });
    } catch { return route.fulfill({ status: 404, body: 'Not found' }); }
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const query = ({ login: '', register: '?view=register', reset: '?view=reset', recovery: '?type=recovery', invitation: '?type=invite&student_invitation=synthetic-invitation', 'pending-invitation': '?student_invitation=synthetic-private-invitation&view=register', 'pending-auth': '?code=synthetic-auth-code&student_invitation=synthetic-private-invitation#access_token=synthetic-access&refresh_token=synthetic-refresh&type=recovery', 'join-login': '?next=join&code=%20abcd1234%20' })[view] || '';
  await page.goto(origin + (view === 'privacy' ? '/privacy.html' : '/account-access') + query, { waitUntil: heldSession || heldScript ? 'commit' : providerLoad === 'hold' ? 'domcontentloaded' : 'networkidle' });
  // The password form is folded on the account page; these tests are about what happens inside it.
  if (view === 'privacy') await page.getByTestId('change-password').evaluate(e => { e.open = true; });
  page.__providerFixture = { requests: () => providerRequests, release: () => releaseProvider?.(), releaseScript: () => releaseScript?.() };
  if (view === 'privacy') await expect(page.locator('#content')).toBeVisible();
  t.after(() => { assert.deepEqual(unexpected, [], 'all services are synthetic and requests stay intercepted'); assert.deepEqual(errors, []); });
  return page;
}

async function fill(page, view, password = 'abcdef', confirmation = password) {
  if (view === 'login' || view === 'register') await page.locator(view === 'login' ? '#loginEmail' : '#registerEmail').fill('synthetic@example.invalid');
  if (view === 'reset') await page.locator('#resetEmail').fill('synthetic@example.invalid');
  const ids = { login: ['loginPassword'], register: ['registerPassword', 'registerConfirm'], recovery: ['newPassword', 'confirmPassword'], invitation: ['studentPassword', 'studentPasswordConfirm'] }[view];
  if (ids) { await page.locator('#' + ids[0]).fill(password); if (ids[1]) await page.locator('#' + ids[1]).fill(confirmation); }
  if (view === 'invitation') await page.locator('#studentConsent').check();
}
const form = view => ({ login: '#loginForm', register: '#registerForm', reset: '#resetForm', recovery: '#passwordForm', invitation: '#studentInviteForm' })[view];
const message = view => ({ login: '#loginMessage', register: '#registerMessage', reset: '#resetMessage', recovery: '#passwordMessage', invitation: '#studentInviteMessage' })[view];

test('live public configuration requires a challenge before credential submission', async t => {
  const p = await fixture(t, { challenge: true, configMode: 'actual' });
  await expect(p.locator('[data-auth-challenge]')).toBeVisible();
  await fill(p, 'login');
  await p.locator('#loginForm button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  await expect(p.locator('#loginMessage')).toContainText('անվտանգության ստուգումը');
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('synthetic-live-config-token'));
  await p.locator('#loginForm button[type=submit]').click();
  await expect.poll(() => p.evaluate(() => window.__authFixture.calls.length)).toBe(1);
  assert.equal(await p.evaluate(() => window.__authFixture.calls[0].args.options.captchaToken), 'synthetic-live-config-token');
  assert.match(await p.evaluate(() => window.__challengeFixture.renders[0].options.sitekey), /^0x/);
});

test('initial Auth link processing finishes before a challenge can observe its credentials', async t => {
  const p = await fixture(t, { view: 'pending-auth', challenge: true, heldSession: true });
  await expect.poll(() => p.evaluate(() => typeof window.__authFixture?.releaseInitial)).toBe('function');
  await p.locator('#showResetBtn').click();
  await expect(p.locator('#loginPanel')).toBeVisible();
  assert.equal(await p.evaluate(() => window.__challengeFixture.renders.length), 0);
  assert.ok(new URL(p.url()).hash.includes('synthetic-access'), 'SDK link data remains until its initial read completes');
  await fill(p, 'login'); await p.locator('#loginForm button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  await p.evaluate(() => window.__authFixture.releaseInitial());
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  assert.equal(new URL(p.url()).hash, '');
  assert.equal(new URL(p.url()).searchParams.has('code'), false);
  assert.equal(await p.evaluate(() => /synthetic-access|synthetic-refresh|synthetic-auth-code|synthetic-private-invitation/.test(window.__challengeFixture.renders[0].pageUrl)), false);
});

test('challenge startup preserves the valid class-join return route', async t => {
  const p = await fixture(t, { view: 'join-login', challenge: true, code: null, configMode: 'actual' });
  await expect(p.locator('[data-auth-challenge]')).toBeVisible();
  assert.equal(new URL(p.url()).searchParams.get('code'), ' abcd1234 ');
  await fill(p, 'login');
  await p.evaluate(() => {
    window.__authFixture.session = { user: { id: '00000000-0000-4000-8000-000000000001' } };
    window.__challengeFixture.renders[0].options.callback('synthetic-join-token');
  });
  await p.locator('#loginForm button[type=submit]').click();
  await p.waitForURL('**/join.html?code=ABCD1234');
});

test('persisted page lifecycle restores one account-entry challenge without multiplying submissions', async t => {
  const p = await fixture(t, { challenge: true }); await fill(p, 'login');
  for (let i = 0; i < 2; i++) {
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    await expect(p.locator('[data-auth-challenge]')).toHaveCount(0);
    await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('late-cached-token'));
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(p.locator('[data-auth-challenge]')).toHaveCount(1);
    await expect(p.locator('#loginEmail')).toHaveValue('synthetic@example.invalid');
    await p.locator('#loginForm button[type=submit]').click();
    assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  }
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('fresh-restored-token'));
  await p.locator('#loginForm button[type=submit]').click();
  await expect.poll(() => p.evaluate(() => window.__authFixture.calls.length)).toBe(1);
});

test('shared-account challenges are cleared on every persisted pagehide cycle', async t => {
  for (const role of ['student', 'teacher', 'admin']) {
    const p = await fixture(t, { view: 'privacy', role, challenge: true });
    for (let i = 0; i < 2; i++) {
      await p.locator('#changePasswordBtn').click();
      await expect(p.locator('[data-auth-challenge]')).toHaveCount(1);
      await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
      await expect(p.locator('[data-auth-challenge]')).toHaveCount(0);
      await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    }
    assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  }
});

test('new password controls advertise six characters without a twelve-character cap', async t => {
  for (const view of ['register', 'recovery', 'invitation']) {
    const p = await fixture(t, { view });
    for (const input of await p.locator(form(view) + ' input[type=password]').all()) {
      await expect(input).toHaveAttribute('minlength', '6');
      assert.equal(await input.getAttribute('maxlength'), null);
      const hint = await input.getAttribute('aria-describedby');
      assert.ok(hint); await expect(p.locator('#' + hint)).toContainText('6 նիշ');
    }
  }
});
for (const view of ['register', 'recovery', 'invitation']) for (const [passwordCase, password] of ['abcdef', 'Աբգդեզ', '🔒'.repeat(6), 'a'.repeat(36)].entries()) {
  test(`${view}: accepts six Unicode characters and longer passwords without truncating (case ${passwordCase})`, async t => {
    const p = await fixture(t, { view }); await fill(p, view, password);
    await p.locator(form(view) + ' button[type=submit]').click();
    await expect.poll(() => p.evaluate(() => window.__authFixture.calls.length)).toBeGreaterThan(0);
    const calls = await p.evaluate(() => window.__authFixture.calls);
    assert.equal(calls[0].args.password, password);
    await expect(p.locator(message(view))).toContainText('6 նիշ');
  });
}
for (const view of ['register', 'recovery', 'invitation']) test(`${view}: short Unicode passwords and mismatch send no request`, async t => {
  const p = await fixture(t, { view }); await fill(p, view, '🔒'.repeat(5));
  await p.locator(form(view) + ' button[type=submit]').click();
  await expect(p.locator(message(view))).toContainText('6 նիշ');
  await fill(p, view, 'abcdef', 'abcdeg'); await p.locator(form(view) + ' button[type=submit]').click();
  await expect(p.locator(message(view))).toContainText('չեն համընկնում');
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
});
for (const [view, code, expected] of [
  ['login', 'over_request_rate_limit', 'չափազանց շատ'], ['login', 'captcha_failed', 'անվտանգության ստուգումը'],
  ['reset', 'over_email_send_rate_limit', 'սահմանաչափ'], ['register', 'over_email_send_rate_limit', 'սահմանաչափ'],
]) test(`${view}: ${code} gives useful Armenian feedback`, async t => {
  const p = await fixture(t, { view, code }); await fill(p, view); await p.locator(form(view) + ' button[type=submit]').click();
  await expect(p.locator(message(view))).toContainText(expected);
  await expect(p.locator(form(view) + ' button[type=submit]')).toBeEnabled();
});
test('existing longer sign-in passwords are sent unchanged', async t => {
  const p = await fixture(t, { code: 'invalid_credentials' }); const password = '  ' + 'a'.repeat(40) + '  ';
  await fill(p, 'login', password); await p.locator('#loginForm button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls[0].args.password), password);
});
for (const view of ['login', 'register', 'reset', 'recovery', 'invitation']) test(`${view}: thrown transport failure restores explicit retry`, async t => {
  const p = await fixture(t, { view, thrown: true }); await fill(p, view); await p.locator(form(view) + ' button[type=submit]').click();
  await expect(p.locator(message(view))).toContainText('ինտերնետային կապը');
  await expect(p.locator(form(view) + ' button[type=submit]')).toBeEnabled();
});
test('pending authentication is submitted once even when submit is dispatched twice', async t => {
  const p = await fixture(t, { held: true }); await fill(p, 'login');
  await p.evaluate(() => { const f = document.getElementById('loginForm'); f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 1);
  await p.evaluate(() => window.__authFixture.release()); await expect(p.locator('#loginForm button[type=submit]')).toBeEnabled();
});
for (const view of ['login', 'register', 'reset']) test(`${view}: configured challenge blocks missing token and forwards exactly one valid token`, async t => {
  const p = await fixture(t, { view, challenge: true }); await fill(p, view);
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  await p.locator(form(view) + ' button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('synthetic-token'));
  await p.locator(form(view) + ' button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls[0].args.options.captchaToken), 'synthetic-token');
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  await p.locator(form(view) + ' button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 1, 'a spent challenge is not reused');
});
test('challenge expiry, errors and old callbacks require a fresh check', async t => {
  const p = await fixture(t, { challenge: true }); await fill(p, 'login');
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  await p.evaluate(() => { const c = window.__challengeFixture.renders[0].options; c.callback('old-token'); c['expired-callback'](); });
  await p.locator('#loginForm button[type=submit]').click(); assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  await p.getByRole('button', { name: 'Կրկնել ստուգումը', exact: true }).click();
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('late-old-token'));
  await p.locator('#loginForm button[type=submit]').click(); assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options['error-callback']());
  await expect(p.locator('[data-auth-challenge] [role=status]')).toContainText('չհաջողվեց');
  await p.getByRole('button', { name: 'Կրկնել ստուգումը', exact: true }).click();
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('fresh-token'));
  await p.locator('#loginForm button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls[0].args.options.captchaToken), 'fresh-token');
});
test('switching panels removes the previous widget and rejects its late token', async t => {
  const p = await fixture(t, { challenge: true });
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  await p.locator('#showResetBtn').click(); await fill(p, 'reset');
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('late-login-token'));
  await p.locator('#resetForm button[type=submit]').click(); assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  assert.equal(await p.locator('[data-auth-challenge]').count(), 1);
  assert.equal(await p.evaluate(() => window.__challengeFixture.removed.length), 1);
});
test('a pending invitation is kept out of the URL before a provider can observe the page', async t => {
  const p = await fixture(t, { view: 'pending-invitation', challenge: true });
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  assert.equal(new URL(p.url()).searchParams.has('student_invitation'), false);
  assert.equal(await p.evaluate(() => sessionStorage.getItem('haiedu:student-invitation')), 'synthetic-private-invitation');
  assert.equal(await p.evaluate(() => window.__challengeFixture.renders[0].pageUrl.includes('synthetic-private-invitation')), false);
  await p.locator('#registerBackBtn').click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  assert.equal(new URL(p.url()).searchParams.has('student_invitation'), false);
  assert.equal(await p.evaluate(() => window.__challengeFixture.renders.some(r => r.pageUrl.includes('synthetic-private-invitation'))), false);
});
test('enabled challenge with missing public configuration fails closed', async t => {
  const p = await fixture(t, { challenge: true, badConfig: true }); await fill(p, 'login');
  await expect(p.locator('[data-auth-challenge] [role=status]')).toContainText('չբեռնվեց');
  await p.locator('#loginForm button[type=submit]').click(); assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
});
test('reviewed CSP permits the fixed provider loader and failed loading can be retried', async t => {
  const p = await fixture(t, { challenge: true, providerLoad: 'fail-once' }); await fill(p, 'login');
  await expect(p.locator('[data-auth-challenge] [role=status]')).toContainText('չբեռնվեց');
  await p.locator('#loginForm button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 0);
  await p.getByRole('button', { name: 'Կրկնել ստուգումը', exact: true }).click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture?.renders.length || 0)).toBe(1);
  assert.equal(p.__providerFixture.requests(), 2);
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('loaded-token'));
  await p.locator('#loginForm button[type=submit]').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls[0].args.options.captchaToken), 'loaded-token');
});
test('a late provider load creates only the current panel widget', async t => {
  const p = await fixture(t, { challenge: true, providerLoad: 'hold' });
  await expect(p.locator('[data-auth-challenge]')).toHaveCount(1);
  await p.locator('#showResetBtn').click();
  p.__providerFixture.release();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture?.renders.length || 0)).toBe(1);
  assert.equal(p.__providerFixture.requests(), 1);
  await expect(p.locator('#resetPanel [data-auth-challenge]')).toHaveCount(1);
  await expect(p.locator('#loginPanel [data-auth-challenge]')).toHaveCount(0);
});
for (const role of ['student', 'teacher', 'school_admin', 'content_admin', 'admin']) test(`shared account (${role}): recovery uses the challenge and retains localized quota errors`, async t => {
  const p = await fixture(t, { view: 'privacy', role, challenge: true, code: 'over_email_send_rate_limit' });
  await p.evaluate(() => history.replaceState(null, '', location.pathname + '?code=synthetic-callback-code#access_token=synthetic-access&refresh_token=synthetic-refresh'));
  await p.locator('#changePasswordBtn').click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  assert.equal(await p.evaluate(() => /synthetic-callback-code|synthetic-access|synthetic-refresh/.test(window.__challengeFixture.renders[0].pageUrl)), false);
  assert.equal(await p.evaluate(() => window.__authFixture.calls.filter(x => x.method === 'reset').length), 0);
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('account-token'));
  await p.locator('#changePasswordBtn').click();
  await expect(p.locator('#passwordChangeMessage')).toContainText('սահմանաչափ');
  assert.equal(await p.evaluate(() => window.__authFixture.calls.find(x => x.method === 'reset').args.options.captchaToken), 'account-token');
  await expect(p.locator('#changePasswordBtn')).toBeEnabled();
});
test('new account invalidates an earlier recovery challenge and its callback', async t => {
  const p = await fixture(t, { view: 'privacy', challenge: true }); await p.locator('#changePasswordBtn').click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  await p.evaluate(() => window.__authFixture.switchAccount()); await expect(p.locator('#content')).toBeVisible();
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('other-account-token'));
  await p.locator('#changePasswordBtn').click();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.filter(x => x.method === 'reset').length), 0);
});
test('an old account recovery reply cannot replace new-account feedback or reset its challenge', async t => {
  const p = await fixture(t, { view: 'privacy', challenge: true, held: true, code: 'over_email_send_rate_limit' });
  await p.locator('#changePasswordBtn').click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('first-account-token'));
  await p.locator('#changePasswordBtn').click();
  await expect.poll(() => p.evaluate(() => Boolean(window.__authFixture.release))).toBe(true);
  await p.evaluate(() => window.__authFixture.switchAccount());
  await expect(p.locator('#changePasswordBtn')).toBeEnabled();
  await p.locator('#changePasswordBtn').click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  await expect(p.locator('#passwordChangeMessage')).toContainText('ստուգում');
  await p.evaluate(() => window.__challengeFixture.renders[1].options.callback('new-account-token'));
  await expect(p.locator('#passwordChangeMessage')).toHaveText('');
  await p.evaluate(() => window.__authFixture.release());
  await expect(p.locator('#passwordChangeMessage')).toHaveText('');
  assert.equal(await p.evaluate(() => window.__challengeFixture.renders.length), 2);
  await p.locator('#changePasswordBtn').click();
  await expect.poll(() => p.evaluate(() => window.__authFixture.calls.filter(x => x.method === 'reset').length)).toBe(2);
  assert.equal(await p.evaluate(() => window.__authFixture.calls.filter(x => x.method === 'reset')[1].args.options.captchaToken), 'new-account-token');
  await p.evaluate(() => window.__authFixture.release());
  await expect(p.locator('#passwordChangeMessage')).toContainText('սահմանաչափ');
});
test('password hints and visible horizontal challenges reflow on phones and desktops at doubled text', async t => {
  const cases = [
    ...['login', 'register', 'reset', 'recovery', 'invitation'].map(view => ({ view })),
    ...['student', 'teacher', 'school_admin', 'content_admin', 'admin'].map(role => ({ view: 'privacy', role })),
  ];
  for (const context of cases) for (const width of [320, 375, 1280]) {
    const { view, role } = context;
    const p = await fixture(t, { ...context, challenge: true }); await p.setViewportSize({ width, height: 900 });
    if (view === 'privacy') await p.locator('#changePasswordBtn').click();
    for (const scale of [1, 2]) {
      if (scale === 2) await p.evaluate(() => {
        const original = [...document.querySelectorAll('body, body *')].filter(n => n instanceof HTMLElement)
          .map(n => ({ n, font: parseFloat(getComputedStyle(n).fontSize), line: parseFloat(getComputedStyle(n).lineHeight) }));
        for (const { n, font, line } of original) {
          n.style.setProperty('font-size', `${font * 2}px`, 'important');
          if (Number.isFinite(line)) n.style.setProperty('line-height', `${line * 2}px`, 'important');
        }
      });
      await p.evaluate(() => document.fonts.ready);
      const geometry = await p.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
      const label = `${view}/${role || 'entry'} at ${width}/${scale}`;
      assert.ok(geometry.scroll <= geometry.width + 1, `${label}: ${JSON.stringify(geometry)}`);
      for (const frame of await p.locator('[data-auth-challenge] iframe').all()) {
        const rect = await frame.boundingBox();
        const card = await frame.evaluate(n => {
          const box = n.closest('.auth-card, .privacy-security-form').getBoundingClientRect();
          return { left: box.left, right: box.right };
        });
        assert.ok(rect.height <= 70 && rect.width > rect.height * 3, `${label}: widget stays a thin bar`);
        assert.ok(rect.x >= card.left && rect.x + rect.width <= card.right, `${label}: complete provider bar stays inside its card`);
      }
    }
  }
});

for (const view of ['login', 'register', 'reset', 'privacy']) test(`${view}: a fresh check replaces a rejected check without resubmitting`, async t => {
  const p = await fixture(t, { view, challenge: true, code: 'captcha_failed' });
  const submit = p.locator(view === 'privacy' ? '#changePasswordBtn' : form(view) + ' button[type=submit]');
  const feedback = p.locator(view === 'privacy' ? '#passwordChangeMessage' : message(view));
  if (view === 'privacy') await submit.click();
  else await fill(p, view);
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(1);
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('first-check'));
  await submit.click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('late-check'));
  assert.match(await feedback.textContent(), /ստուգում/);
  await p.evaluate(() => window.__challengeFixture.renders[1].options.callback('fresh-check'));
  await expect(p.locator('[data-auth-challenge] [role=status]')).toContainText('ավարտված է');
  await expect(p.locator('[data-auth-challenge] [role=status]')).toContainText('Կրկին փորձեք');
  assert.equal(await feedback.textContent(), '');
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 1);
  await submit.click();
  assert.deepEqual(await p.evaluate(() => window.__authFixture.calls.map(c => c.args.options.captchaToken)), ['first-check', 'fresh-check']);
});

test('login: check success clears a premature submit warning but keeps a service timeout', async t => {
  const p = await fixture(t, { challenge: true, code: 'request_timeout', held: true });
  await fill(p, 'login');
  const submit = p.locator('#loginForm button[type=submit]');
  const feedback = p.locator('#loginMessage');
  await submit.click();
  await expect(feedback).toContainText('ստուգում');
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('first-check'));
  assert.equal(await feedback.textContent(), '');
  await submit.click();
  await expect(feedback).toContainText('Մուտքը ստուգվում է');
  await expect(submit).toBeDisabled();
  await p.evaluate(() => window.__authFixture.release());
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  await p.evaluate(() => window.__challengeFixture.renders.at(-1).options.callback('fresh-check'));
  await expect(feedback).toContainText('ժամանակին');
  await expect(submit).toBeEnabled();
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 1);
});

test('login: a rate limit remains visible after a new check and a later explicit retry can reach student Home', async t => {
  const p = await fixture(t, { challenge: true, code: 'over_request_rate_limit' });
  await fill(p, 'login');
  const submit = p.locator('#loginForm button[type=submit]');
  await p.evaluate(() => window.__challengeFixture.renders[0].options.callback('first-check'));
  await submit.click();
  await expect.poll(() => p.evaluate(() => window.__challengeFixture.renders.length)).toBe(2);
  await p.evaluate(() => window.__challengeFixture.renders[1].options.callback('fresh-check'));
  await expect(p.locator('#loginMessage')).toContainText('չափազանց շատ');
  assert.equal(await p.evaluate(() => window.__authFixture.calls.length), 1);
  await p.evaluate(() => {
    window.__haieduSupabaseClient.auth.signInWithPassword = async args => {
      if (args.options.captchaToken !== 'fresh-check') throw new Error('Expected current check');
      window.__authFixture.session = { user: { id: '00000000-0000-4000-8000-000000000001' } };
      return { data: { session: window.__authFixture.session }, error: null };
    };
  });
  await submit.click();
  await p.waitForURL('**/index.html');
});

test('a password link that meets a busy moment says so, keeps the password and accepts the invitation on the next press', async t => {
  const page = await fixture(t, { view: 'recovery', code: null });
  await page.evaluate(() => {
    const functions = window.__haieduSupabaseClient.functions, invoke = functions.invoke;
    let busy = true;
    functions.invoke = async (name, args) => {
      const reply = await invoke(name, args);
      if (name !== 'accept-staff-account' || !busy) return reply;
      busy = false;
      return { data: null, error: { context: new Response(JSON.stringify({ error: 'staff_invitation_busy' }), { status: 503 }) } };
    };
  });
  await fill(page, 'recovery');
  const button = page.locator('#passwordForm button[type="submit"]');
  await button.click();
  await expect(page.locator('#passwordMessage')).toContainText('հրավերը դեռ չի ակտիվացվել');
  await expect(button).toBeEnabled();
  // The page leaves after the second press, so the calls are kept as it goes.
  await page.evaluate(() => addEventListener('pagehide', () => sessionStorage.setItem('calls', JSON.stringify(window.__authFixture.calls.map(call => call.method)))));
  await button.click();
  await expect(page.getByText('Authorized destination')).toBeVisible();
  assert.deepEqual(JSON.parse(await page.evaluate(() => sessionStorage.getItem('calls'))), ['password', 'accept-staff-account', 'accept-staff-account']);
});

test('a password changed while the first one is being saved is saved too, not taken as saved', async t => {
  const page = await fixture(t, { view: 'recovery', code: null, held: true });
  await page.evaluate(() => {
    const functions = window.__haieduSupabaseClient.functions, invoke = functions.invoke;
    functions.invoke = async (name, args) => {
      const reply = await invoke(name, args);
      return name !== 'accept-staff-account' ? reply
        : { data: null, error: { context: new Response(JSON.stringify({ error: 'staff_invitation_busy' }), { status: 503 }) } };
    };
  });
  const saved = () => page.evaluate(() => window.__authFixture.calls.filter(call => call.method === 'password').map(call => call.args.password));
  const button = page.locator('#passwordForm button[type="submit"]');
  await fill(page, 'recovery', 'first-password');
  await button.click();
  await expect.poll(saved).toEqual(['first-password']);
  await fill(page, 'recovery', 'second-password');
  await page.evaluate(() => window.__authFixture.release());
  await expect(page.locator('#passwordMessage')).toContainText('հրավերը դեռ չի ակտիվացվել');
  await button.click();
  await expect.poll(saved).toEqual(['first-password', 'second-password']);
  await page.evaluate(() => window.__authFixture.release());
  await expect(button).toBeEnabled();
});

for (const view of ['reset', 'register']) {
  const open = view === 'reset' ? '#showResetBtn' : '#showRegisterLink';
  const back = view === 'reset' ? '#backBtn' : '#registerBackBtn';
  test(`class join survives a ${view} round trip through sign-in`, async t => {
    const p = await fixture(t, { view: 'join-login', code: null });
    await p.locator(open).press('Enter');
    await expect(p.locator(form(view))).toBeVisible();
    const params = new URL(p.url()).searchParams;
    assert.equal(params.get('next'), 'join');
    assert.equal(params.get('code'), 'ABCD1234');
    await p.locator(back).press('Enter');
    await fill(p, 'login');
    await p.evaluate(() => { window.__authFixture.session = { user: { id: 'synthetic-student' } }; });
    await p.locator('#loginForm button[type=submit]').click();
    await expect(p).toHaveURL(origin + '/join.html?code=ABCD1234');
    await expect(p.locator('#joinCode')).toHaveValue('ABCD1234');
  });

  test(`keyboard navigation from ${view} returns focus to the login form`, async t => {
    const p = await fixture(t, { challenge: true });
    await p.locator(open).press('Enter');
    await expect(p.locator(form(view))).toBeVisible();
    if (view === 'reset') await expect(p.locator('#resetEmail')).toBeFocused();
    await p.locator(back).press('Enter');
    await expect(p.locator('#loginEmail')).toBeFocused();
    await p.keyboard.press('Tab');
    await expect(p.locator('#loginPassword')).toBeFocused();
    await p.keyboard.press('Shift+Tab');
    await expect(p.locator('#loginEmail')).toBeFocused();
    await expect(p.locator('[data-auth-challenge]')).toHaveCount(1);
  });
}

test('switching account views only carries the class-join destination, and staff keep their own route', async t => {
  const p = await fixture(t, { code: null, role: 'teacher' });
  await p.goto(origin + '/account-access?next=join&code=too-short&other=discard');
  await p.locator('#showResetBtn').click();
  assert.deepEqual(Object.fromEntries(new URL(p.url()).searchParams), { view: 'reset', next: 'join' });
  await p.locator('#backBtn').click();
  await fill(p, 'login');
  await p.evaluate(() => { window.__authFixture.session = { user: { id: 'synthetic-staff' } }; });
  await p.locator('#loginForm button[type=submit]').click();
  await expect(p).toHaveURL(origin + '/teacher.html');
});

test('signing in before the page script has loaded keeps the typed details and the class code', async t => {
  const p = await fixture(t, { view: 'join-login', code: null, heldScript: true });
  const address = p.url(), submit = p.locator('#loginForm button[type=submit]');
  await fill(p, 'login');
  await submit.click({ force: true });
  await p.locator('#loginPassword').press('Enter');
  await p.locator('#showRegisterLink').click({ force: true });
  await p.waitForTimeout(300);
  assert.equal(p.url(), address);
  await expect(p.locator('#loginEmail')).toHaveValue('synthetic@example.invalid');
  await expect(p.locator('#loginPassword')).toHaveValue('abcdef');
  await expect(submit).toBeDisabled();
  const colour = () => submit.evaluate(e => getComputedStyle(e).backgroundColor);
  const waiting = await colour();
  p.__providerFixture.releaseScript();
  await expect(submit).toBeEnabled();
  assert.notEqual(waiting, await colour(), 'a button that cannot be pressed yet does not look ready');
  await expect(p.locator('#showRegisterLink')).toHaveAttribute('href', /view=register.*code=ABCD1234/);
  await p.evaluate(() => { window.__authFixture.session = { user: { id: '00000000-0000-4000-8000-000000000001' } }; });
  await submit.click();
  await p.waitForURL('**/join.html?code=ABCD1234');
});

test('no page offers a form that the browser would submit before its script has loaded', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('**/*', async route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    const type = { '.html': 'text/html', '.css': 'text/css' }[extname(name)];
    return type ? route.fulfill({ contentType: type, body: await readFile(resolve(root, name)).catch(() => '') }) : route.abort();
  });
  const pages = (await readdir(root)).filter(name => name.endsWith('.html'));
  assert.ok(pages.length > 20);
  let visible = 0;
  for (const name of pages) {
    await page.goto(origin + '/' + name, { waitUntil: 'load' });
    const forms = await page.evaluate(() => [...document.forms].filter(f => f.method !== 'dialog' && f.checkVisibility())
      .map(f => ({ id: f.id, ready: !f.querySelector('button:not([type=button]),input[type=submit]')?.disabled })));
    visible += forms.length;
    assert.deepEqual(forms.filter(f => f.ready), [], name);
  }
  assert.ok(visible > 0, 'the sign-in form is visible at once');
});
