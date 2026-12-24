import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';
import {openTeacherNavigation,expectTeacherAssignmentsTab} from '../../scripts/teacher-navigation-qa.mjs';

let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => { await browser?.close(); });

// Isolated native controls verify that the production QA helper really uses
// visible navigation and opens its disclosure, rather than bypassing the UI.
async function fixture(t, {open = false, duplicate = false, duplicateAssignmentTab = false} = {}) {
  const page = await browser.newPage({viewport: {width: 390, height: 800}});
  t.after(() => page.close());
  await page.setContent(`
    <a href="#classes" data-testid="teacher-nav-classes">Դասարաններ</a>
    <a href="#assignments" data-testid="teacher-nav-assignments">Առաջադրանքներ</a>
    <div id="assignments" hidden>
      <a href="#drafts" data-testid="teacher-assignments-drafts">Սևագրեր</a>
      <a href="#sent" data-testid="teacher-assignments-sent">Ուղարկված</a>
      <a href="#assign" data-testid="teacher-assignments-assign">Հանձնարարել</a>
      ${duplicateAssignmentTab ? '<a href="#wrong-tab" data-testid="teacher-assignments-sent">Duplicate sent</a>' : ''}
    </div>
    <div hidden><a href="#wrong-tab" data-testid="teacher-assignments-sent">Hidden duplicate</a></div>
    <button data-testid="teacher-nav-more" aria-expanded="${open}">Ավելին</button>
    <div id="overflow" ${open ? '' : 'hidden'}>
      <a href="#library" data-testid="teacher-nav-library">Գրադարան</a>
    </div>
    <div hidden><a href="#wrong" data-testid="teacher-nav-library">Hidden duplicate</a></div>
    <a href="#archive" data-testid="teacher-classes-archive">Արխիվ</a>
    <div hidden><a href="#wrong" data-testid="teacher-classes-archive">Hidden duplicate</a></div>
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
        if (link.dataset.testid === 'teacher-nav-assignments') {
          document.getElementById('assignments').hidden = false;
          link.setAttribute('aria-current', 'page');
        }
      });
    </script>`);
  return page;
}

test('QA clicks the visible primary link without opening More', async t => {
  const page = await fixture(t);
  await openTeacherNavigation(page, 'classes');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#classes'], moreClicks: 0});
});

test('QA opens More and clicks the visible library link, excluding hidden duplicates', async t => {
  const page = await fixture(t);
  await openTeacherNavigation(page, 'library');
  await expect(page.getByTestId('teacher-nav-more')).toHaveAttribute('aria-expanded', 'true');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#library'], moreClicks: 1});
});

test('QA reaches archived classes through Classes, excluding the hidden switch', async t => {
  const page = await fixture(t);
  await openTeacherNavigation(page, 'archive');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#classes', '#archive'], moreClicks: 0});
});

test('QA does not toggle an already open disclosure closed', async t => {
  const page = await fixture(t, {open: true});
  await openTeacherNavigation(page, 'library');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#library'], moreClicks: 0});
});

test('QA opens Assignments and uses its visible tab controls for former sidebar destinations', async t => {
  const page = await fixture(t);
  for (const [view, tab] of [['tasks', 'drafts'], ['sent', 'sent'], ['assign', 'assign']]) {
    await openTeacherNavigation(page, view);
    assert.deepEqual(await page.evaluate(() => opened.splice(0)), view === 'tasks' ? ['#assignments', '#drafts'] : ['#' + tab]);
  }
  await openTeacherNavigation(page, 'assignments');
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#assignments'], moreClicks: 0});
});

test('QA rejects ambiguous assignment tabs instead of bypassing visible navigation', async t => {
  const page = await fixture(t, {duplicateAssignmentTab: true});
  await assert.rejects(openTeacherNavigation(page, 'sent', {timeout: 150}));
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: ['#assignments'], moreClicks: 0});
});

test('production assignment assertion requires the visible canonical destination and selected tab', async t => {
  const page = await fixture(t);
  await page.setContent(`
    <a data-testid="teacher-nav-assignments" aria-current="page">Առաջադրանքներ</a>
    <h1>Առաջադրանքներ</h1>
    <a data-testid="teacher-assignments-drafts" aria-current="page">Սևագրեր</a>
    <a data-testid="teacher-assignments-sent" aria-current="false">Ուղարկված</a>
    <div hidden><a data-testid="teacher-assignments-drafts" aria-current="false">Hidden duplicate</a></div>`);
  await expectTeacherAssignmentsTab(page, 'drafts');
  await assert.rejects(expectTeacherAssignmentsTab(page, 'sent', {timeout: 150}));
  await assert.rejects(expectTeacherAssignmentsTab(page, 'unknown'), /Unknown teacher assignments tab/);
  await page.getByTestId('teacher-nav-assignments').evaluate(element => element.setAttribute('aria-current', 'false'));
  await assert.rejects(expectTeacherAssignmentsTab(page, 'drafts', {timeout: 150}));
  await page.getByTestId('teacher-nav-assignments').evaluate(element => element.setAttribute('aria-current', 'page'));
  await page.getByRole('heading').evaluate(element => element.hidden = true);
  await assert.rejects(expectTeacherAssignmentsTab(page, 'drafts', {timeout: 150}));
});

test('QA rejects ambiguous or unknown destinations instead of silently picking one', async t => {
  const page = await fixture(t, {duplicate: true});
  await assert.rejects(openTeacherNavigation(page, 'classes', {timeout: 150}));
  await assert.rejects(openTeacherNavigation(page, 'unknown'), /Unknown teacher navigation target/);
  assert.deepEqual(await page.evaluate(() => ({opened, moreClicks})), {opened: [], moreClicks: 0});
});

test('production QA view assertions select the section, not the body view marker', async t => {
  const page = await fixture(t);
  const scripts = ['sprint-14-actions.mjs', 'teacher-today-acceptance.mjs'];
  let checked = 0;
  for (const script of scripts) {
    const source = await readFile(new URL('../../scripts/' + script, import.meta.url), 'utf8');
    // Replay the actual selectors without importing acceptance scripts, whose
    // top-level code can start production QA. Include template-based views.
    const selectors = [...source.matchAll(/\.locator\((['"`])([^\n]*?\[data-teacher-view=[^\n]*?)\1\)/g)].map(match => match[2]);
    assert.ok(selectors.length, script + ': expected view assertions');
    for (const selector of selectors) {
      const views = selector.includes('${view}') ? ['profile', 'classes', 'archive'] : [selector.match(/data-teacher-view="([^"]+)"/)[1]];
      for (const view of views) {
        const actualSelector = selector.replace('${view}', view);
        await page.setContent(`<body data-teacher-view="${view}"><main id="dashboardPanel"><section data-teacher-view="${view}">Active view</section></main></body>`);
        const activeView = page.locator(actualSelector);
        await expect(activeView).toHaveCount(1);
        await expect(activeView).toBeVisible();
        assert.equal(await activeView.evaluate(element => element.tagName), 'SECTION');
        await activeView.evaluate(element => { element.hidden = true; });
        await expect(activeView).toBeHidden();
        assert.equal(await page.locator('body').isVisible(), true, 'visible shell cannot pass a hidden-view assertion');
        checked++;
      }
    }
  }
  assert.equal(checked, 5, 'Home, profile, classes, archive and review assertions exercised');
});
