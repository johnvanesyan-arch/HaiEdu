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
    small: [...document.querySelectorAll('.hf-button, .hf-switch > *, .hf-nav > a, .hf-answer, .hf-pick > label, :is(.hf-field, .hf-match, .hf-order) :is(input, select, textarea)')].filter(node => node.getBoundingClientRect().height < 44).map(node => node.textContent),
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
const sample = '<button class="hf-button">Ա</button><button class="hf-button hf-second">Ա</button><h1 class="hf-title">Ա</h1><h2 class="hf-section">Ա</h2><div class="hf-card">Ա</div><div class="hf-field"><label for="a">Ա</label><input id="a"><select><option>Ա</option></select><textarea></textarea></div><div class="hf-match"><label>Ա<select><option>Ա</option></select></label></div><div class="hf-pick"><label><input type="checkbox">Ա</label></div><span class="hf-status" data-state="support">Ա</span><p class="hf-save" data-state="saved">Ա</p><div class="hf-table-area"><table class="hf-table"><thead><tr><th>Ա</th></tr></thead><tbody><tr><td>Ա</td></tr></tbody></table></div><dialog open class="hf-dialog"><p class="hf-section">Ա</p></dialog>';
const looks = page => page.evaluate(() => [...document.querySelectorAll('[class^=hf-], main :is(input:not([type=checkbox]), select, textarea, label, th, td)')].map(node => {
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

for (const [width, scale] of [[1280, 100], [320, 100], [390, 200]]) test(`windows stay on a ${width} px screen at ${scale}% text and give the focus back`, async t => {
  const page = await open(t, {width, scale, content: document_('', '').replace(/<main>.*<\/main>/, '<main><button id="open" class="hf-button">Ա</button>' + ['', ' hf-side'].map((kind, i) => `<dialog id="w${i}" class="hf-dialog${kind}" aria-labelledby="t${i}"><h2 class="hf-section" id="t${i}">Չեղարկե՞լ 7Ա դասարանի վարժանքը</h2><p>${'Արդեն ուղարկված պատասխանները կմնան։ '.repeat(20)}</p><div class="hf-actions"><button class="hf-button hf-second">Չփոխել</button><button class="hf-button hf-danger">Չեղարկել վարժանքը</button></div></dialog>`).join('') + '</main>')});
  for (const id of ['w0', 'w1']) {
    assert.equal(await page.locator('#' + id).isVisible(), false);
    await page.locator('#open').focus();
    await page.evaluate(name => document.getElementById(name).showModal(), id);
    const box = await page.locator('#' + id).evaluate(node => { const r = node.getBoundingClientRect(); return {inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, sideways: node.scrollWidth - node.clientWidth}; });
    assert.deepEqual(box, {inside: true, sideways: 0});
    await page.locator(`#${id} .hf-danger`).scrollIntoViewIfNeeded();
    assert.ok(await page.locator(`#${id} .hf-danger`).isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'open');
  }
});

test('on a phone a plain table shows its labels and a results grid keeps the names in view', async t => {
  const page = await open(t, {width: 390});
  assert.equal(await page.locator('.hf-table-stack td').first().evaluate(node => getComputedStyle(node, '::before').content), '"Դասարաններ: "');
  const grid = page.getByRole('region', {name: 'Դասարանի արդյունքները'});
  const moved = await grid.evaluate(node => { const name = node.querySelector('tbody th'), before = name.getBoundingClientRect().left; node.scrollLeft = 200; return {scrolled: node.scrollLeft > 0, shift: Math.round(name.getBoundingClientRect().left - before)}; });
  assert.deepEqual(moved, {scrolled: true, shift: 0});
});
