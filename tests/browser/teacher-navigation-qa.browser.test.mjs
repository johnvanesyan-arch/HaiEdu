import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium, expect} from '@playwright/test';
import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';

let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => { await browser?.close(); });

// Isolated native controls verify that the production QA helper really uses
// visible navigation and opens its disclosure, rather than bypassing the UI.
async function fixture(t, {open = false, duplicate = false} = {}) {
  const page = await browser.newPage({viewport: {width: 390, height: 800}});
  t.after(() => page.close());
  await page.setContent(`
    <a href="#classes" data-testid="teacher-nav-classes">Դասարաններ</a>
    <button data-testid="teacher-nav-more" aria-expanded="${open}">Ավելին</button>
    <div id="overflow" ${open ? '' : 'hidden'}>
      <a href="#archive" data-testid="teacher-nav-archive">Արխիվ</a>
    </div>
    <div hidden><a href="#wrong" data-testid="teacher-nav-archive">Hidden duplicate</a></div>
    ${duplicate ? '<a href="#wrong" data-testid="teacher-nav-classes">Ambiguous duplicate</a>' : ''}
    <script>
      window.moreClicks = 0; window.opened = [];
      document.querySelector('button').onclick = event => {
        window.moreClicks++;
        const panel = document.getElementById('overflow');
        panel.hidden = !panel.hidden;
        event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
      };
      document.querySelectorAll('a').forEach(link => link.onclick = event => {
        event.preventDefault(); window.opened.push(link.getAttribute('href'));
      });
    </script>`);
  return page;
}

test('QA clicks the visible primary link without opening More', async t => {
  const page = await fixture(t);
  await openTeacherNavigation(page, 'classes');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#classes'], moreClicks: 0});
});

test('QA opens More and clicks the visible archive link, excluding hidden duplicates', async t => {
  const page = await fixture(t);
  await openTeacherNavigation(page, 'archive');
  await expect(page.getByTestId('teacher-nav-more')).toHaveAttribute('aria-expanded', 'true');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#archive'], moreClicks: 1});
});

test('QA does not toggle an already open disclosure closed', async t => {
  const page = await fixture(t, {open: true});
  await openTeacherNavigation(page, 'archive');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#archive'], moreClicks: 0});
});

test('QA rejects ambiguous or unknown destinations instead of silently picking one', async t => {
  const page = await fixture(t, {duplicate: true});
  await assert.rejects(openTeacherNavigation(page, 'classes', {timeout: 150}));
  await assert.rejects(openTeacherNavigation(page, 'unknown'), /Unknown teacher navigation target/);
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: [], moreClicks: 0});
});
