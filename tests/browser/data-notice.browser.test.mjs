// The public notice and the ways to reach it, on the real pages with sign-in replaced. Nothing is sent.
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';

let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => browser?.close());
const origin = 'https://notice.test';
const types = {html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2', ttf: 'font/ttf'};

async function open(t, path, {width = 1280, scale = 100} = {}) {
  const context = await browser.newContext({viewport: {width, height: 900}, serviceWorkers: 'block'});
  t.after(() => context.close());
  const page = await context.newPage(), errors = [], outside = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await context.addInitScript(() => {
    window.__haieduSupabaseClient = {auth: {
      getSession: async () => ({data: {session: null}}), getUser: async () => ({data: {user: null}}),
      onAuthStateChange: () => ({data: {subscription: {unsubscribe() {}}}}),
    }};
  });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { outside.push(url.origin); return route.abort(); }
    try {
      const body = await readFile(new URL(`../../web${url.pathname}`, import.meta.url));
      return route.fulfill({body, contentType: types[url.pathname.split('.').pop()] ?? 'application/octet-stream'});
    } catch { return route.fulfill({status: 404, body: ''}); }
  });
  await page.goto(`${origin}/${path}`);
  if (scale !== 100) await page.evaluate(value => { document.documentElement.style.fontSize = `${value}%`; }, scale);
  return {page, errors, outside};
}
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const [width, scale] of [[390, 100], [320, 200], [1280, 100]]) test(`anyone can read the notice without signing in at ${width}px with ${scale}% text`, async t => {
  const {page, errors, outside} = await open(t, 'data-notice.html', {width, scale});
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Ինչպես ենք օգտագործում աշակերտի տվյալները');
  await expect(page.getByTestId('data-notice').getByRole('heading', {level: 2})).toHaveCount(8);
  await expect(page.getByTestId('data-notice')).toBeVisible();
  await expect(page.locator('script')).toHaveCount(0);
  assert.equal(await fits(page), true);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
});

test('sign-in says whom to ask and leads to the notice', async t => {
  const {page, errors} = await open(t, 'account-access.html', {width: 390});
  await expect(page.getByTestId('access-help')).toContainText('Նախ դիմեք ձեր ուսուցչին կամ դպրոցին');
  await expect(page.locator('#loginPanel [data-public-contact]')).toBeVisible();
  assert.equal(await fits(page), true);
  await page.locator('#loginPanel').getByRole('link', {name: 'Ինչպես ենք օգտագործում աշակերտի տվյալները'}).click();
  await expect(page.getByTestId('data-notice')).toBeVisible();
  assert.deepEqual(errors, []);
});

test('a new student and an invited student are given the notice, not the account page', async t => {
  const {page, errors} = await open(t, 'account-access.html?view=register', {width: 390});
  await expect(page.getByTestId('register-notice').getByRole('link')).toBeVisible();
  await expect(page.getByTestId('register-notice').getByRole('link')).toHaveAttribute('href', './data-notice.html');
  await expect(page.locator('.student-consent a')).toHaveAttribute('href', './data-notice.html');
  assert.equal(await fits(page), true);
  assert.deepEqual(errors, []);
});

for (const width of [390, 1280]) test(`the public page ends with the notice and the contact at ${width}px`, async t => {
  const {page} = await open(t, 'index.html', {width});
  const footer = page.getByTestId('public-footer');
  await expect(footer.getByRole('link', {name: 'Տվյալների օգտագործումը'})).toHaveAttribute('href', './data-notice.html');
  await expect(footer.locator('[data-public-contact]')).toBeVisible();
  assert.equal(await fits(page), true);
});
