import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

// The guide and the shared styles in Chromium. No application code, accounts or data.
const origin = 'https://framework.test';
let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => { await browser?.close(); });

async function open(t, {width = 1280, scale = 100, content = null} = {}) {
  const context = await browser.newContext({viewport: {width, height: 900}});
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route('**/*', async route => {
    const {pathname} = new URL(route.request().url());
    if (pathname === '/page.html') return route.fulfill({contentType: 'text/html', body: content});
    const type = {html: 'text/html', css: 'text/css', woff2: 'font/woff2', ttf: 'font/ttf'}[pathname.split('.').pop()];
    try { return await route.fulfill({contentType: type, body: await readFile(new URL('../..' + pathname, import.meta.url))}); }
    catch { return route.fulfill({status: 404, body: ''}); }
  });
  await page.goto(origin + (content ? '/page.html' : '/docs/design/framework/index.html'));
  if (scale !== 100) await page.addStyleTag({content: `html{font-size:${scale}%}`});
  await page.evaluate(() => document.fonts.ready);
  return page;
}

for (const [width, scale] of [[1280, 100], [390, 100], [320, 100], [390, 200]]) test(`the guide fits ${width} px at ${scale}% text and keeps its touch targets`, async t => {
  const page = await open(t, {width, scale});
  const result = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('.hf-button, .hf-switch > *, .hf-nav > a, .hf-answer, .hf-field input')].filter(node => node.getBoundingClientRect().height < 44).map(node => node.textContent),
    cut: [...document.querySelectorAll('.hf-button, .hf-switch > *, .hf-status, .hf-nav > a, .hf-row-text')].filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent),
  }));
  assert.deepEqual(result, {overflow: 0, small: [], cut: []});
});

// A page moves over as a whole, but its old stylesheets may still be loaded for a while.
const workspaces = {
  'pupil page': ['course.html', 'data-haiedu-student'], 'teacher page': ['teacher.html', 'data-role-workspace="teacher"'],
  'school page': ['school-admin.html', 'data-role-workspace="school"'], 'master admin page': ['admin.html', 'data-role-workspace="platform"'],
  'content page': ['content.html', 'data-role-workspace="content"'],
};
const sample = '<button class="hf-button">Ա</button><button class="hf-button hf-second">Ա</button><h1 class="hf-title">Ա</h1><h2 class="hf-section">Ա</h2><div class="hf-card">Ա</div><div class="hf-field"><label for="a">Ա</label><input id="a"></div>';
const looks = page => page.evaluate(() => [...document.querySelectorAll('[class^=hf-], .hf-field input')].map(node => {
  const style = getComputedStyle(node);
  return [node.className || node.tagName, ...['color', 'backgroundColor', 'borderTopColor', 'borderTopLeftRadius', 'fontSize', 'fontWeight', 'paddingTop', 'minHeight', 'boxShadow'].map(key => style[key])].join(' | ');
}));
const document_ = (links, attribute) => `<!doctype html><html lang="hy" data-hf><head>${links}<link rel="stylesheet" href="/web/design-framework.css"></head><body ${attribute}><main>${sample}</main></body></html>`;
for (const [name, [file, attribute]] of Object.entries(workspaces)) test(`shared parts look the same beside the old stylesheets of a ${name}`, async t => {
  const html = await readFile(new URL('../../web/' + file, import.meta.url), 'utf8');
  const links = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g)].map(([, href]) => `<link rel="stylesheet" href="/web/${href}">`).join('');
  assert.ok(links);
  const alone = await looks(await open(t, {content: document_('', '')}));
  assert.deepEqual(await looks(await open(t, {content: document_(links, attribute)})), alone);
});
