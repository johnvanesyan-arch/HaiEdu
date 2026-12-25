// Exercise the real Home controllers with the synthetic student SDK.
// Advance Date.now past the duplicate-event window between refreshes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { installStudentHomeFixture } from '../fixtures/student-home-fixture.mjs';
import { serveWeb } from '../fixtures/built-web-server.mjs';

let browser, server;
before(async () => {
  server = await serveWeb(process.env.YEAR_COMPILED === '1' ? 'dist-web' : 'web');
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); await server?.close(); });

async function home(t, { delayInitial = false, signedInAtStart = false } = {}) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.route('**/*', route => new URL(route.request().url()).origin === server.origin
    ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date('2026-09-01T09:00:00Z'));
  await page.addInitScript(`
    const client = window.__haieduSupabaseClient = (${installStudentHomeFixture})({ displayName: 'Անի' });
    if (${signedInAtStart}) {
      // The real SDK reports SIGNED_IN from a stored session while the page starts.
      window.ready = true;
      const auth = client.auth, listen = auth.onAuthStateChange, session = auth.getSession;
      const early = [];
      auth.onAuthStateChange = listener => { early.push(listener); return listen(listener); };
      auth.getSession = async () => {
        auth.getSession = session;
        const result = await session();
        early.forEach(listener => listener('SIGNED_IN', result.data.session));
        await new Promise(resolve => setTimeout(resolve, 50));
        return result;
      };
    }
    if (${delayInitial}) {
      const session = client.auth.getSession;
      client.auth.getSession = async () => {
        client.auth.getSession = session;
        const result = await session();
        await new Promise(resolve => { window.resumeSession = resolve; });
        return result;
      };
    }
    const original = client.from;
    window.profileReads = 0;
    client.from = table => {
      const query = original(table);
      if (table !== 'profiles') return query;
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() {
          window.profileReads++;
          if (window.delayFailure) await new Promise(resolve => { window.resumeProfile = resolve; });
          else if (window.ready) return query.select().eq().maybeSingle();
          return { data: null, error: { message: 'synthetic_unavailable' } };
        }
      };
    };
  `);
  await page.goto(server.origin + '/index.html');
  if (delayInitial) await page.waitForFunction(() => typeof window.resumeSession === 'function');
  else if (!signedInAtStart) await expect(page.locator('#roleBlockedPanel')).toBeVisible();
  return page;
}

test('Home clears an earlier profile warning only after a successful session refresh', async t => {
  const page = await home(t);
  const alert = page.locator('#roleBlockedPanel');
  await page.clock.setFixedTime(new Date('2026-09-01T09:00:02Z'));
  await page.evaluate(() => window.__homeFixture.refresh());
  await expect.poll(() => page.evaluate(() => window.profileReads)).toBe(2);
  await expect(alert).toBeVisible();
  await expect(page.locator('#modePanel')).toBeHidden();
  await page.clock.setFixedTime(new Date('2026-09-01T09:00:04Z'));
  await page.evaluate(() => { window.ready = true; window.__homeFixture.refresh(); });
  await expect(page.locator('#modePanel')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.HaiEduCourseAccess?.contexts?.length)).toBeGreaterThan(0);
  assert.equal(await page.evaluate(() => window.profileReads), 3);
  await expect(alert).toBeHidden();
  assert.equal(await page.evaluate(() => window.__homeFixture.calls.filter(c => c.name === 'get-student-dashboard').length), 1);
});

test('Home opens when sign-in is reported while the page is still starting', async t => {
  const page = await home(t, { signedInAtStart: true });
  await expect(page.locator('#modePanel')).toBeVisible();
  await expect(page.locator('#multiSubjectHome')).toBeVisible();
  await expect(page.locator('#roleBlockedPanel')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.HaiEduCourseAccess?.contexts?.length)).toBeGreaterThan(0);
});

for (const step of ['session', 'profile']) {
  test(`a late ${step} response cannot bring the warning back after sign-out`, async t => {
    const page = await home(t, { delayInitial: step === 'session' });
    if (step === 'profile') {
      await page.clock.setFixedTime(new Date('2026-09-01T09:00:02Z'));
      await page.evaluate(() => { window.delayFailure = true; window.__homeFixture.refresh(); });
      await page.waitForFunction(() => typeof window.resumeProfile === 'function');
    }
    await page.evaluate(() => window.__haieduSupabaseClient.auth.signOut());
    await expect(page.locator('#publicEntry')).toBeVisible();
    await page.evaluate(async () => {
      (window.resumeSession ?? window.resumeProfile)();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await expect(page.locator('#roleBlockedPanel')).toBeHidden();
    await expect(page.locator('#publicEntry')).toBeVisible();
    await expect(page.locator('#modePanel')).toBeHidden();
    assert.equal(await page.evaluate(() => window.profileReads), step === 'session' ? 0 : 2);
  });
}
