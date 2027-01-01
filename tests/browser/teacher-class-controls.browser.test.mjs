// Real teacher HTML/modules in Chromium, using fictional class reads only.
// These checks cover the approved school-class presentation, not production services.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { unitNumbering } from '../../web/unit-numbering.mjs';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { fixture } from '../fixtures/teacher-performance-browser.mjs';
import { openTeacherNavigation } from '../../scripts/teacher-navigation-qa.mjs';

let browser;
before(async () => { browser = await chromium.launch({ headless: true }); });
after(async () => { await browser?.close(); });

const day = 86400000;
const timestamp = days => new Date(Date.now() - days * day).toISOString();
const skill = band => {
  const percent = band === 'needs_support' ? 40 : 85;
  const estimate = { status: band, band, percent, evidenceCount: 8, sessionCount: 1, lastAttemptAt: timestamp(8),
    contract: { mode: 'practice', releaseId: 'release-a', unitId: 'unit-1', blueprintId: 'practice-a', modelId: 'model-a', provenanceStatus: 'exact' } };
  return { skillId: 'skill-a', code: 'SYN-1-S01', nameHy: 'Դիտում և փորձ', status: band, band, percent, evidenceCount: 8, estimates: [estimate] };
};
const learner = (id, displayName, latestActivityAt, band = 'secure') => ({
  id, displayName, latestActivityAt, matrix: [skill(band)], weakSkills: [], recentAccuracy: null,
  latestMasteryCheck: null, chapterReview: null, activeSession: null,
  intervention: { action: 'monitor', messageHy: 'Համեմատեք ընտրված գլխի արդյունքները։' },
});
function classAnalytics() {
  const students = [
    learner('older-support', 'Անի Օրինակ', timestamp(8), 'needs_support'),
    learner('recent', 'Բենի Օրինակ', timestamp(1)),
    learner('missing-support', 'Գայանե Օրինակ', null, 'needs_support'),
    learner('invalid-date', 'Դավիթ Օրինակ', 'not-a-date'),
    learner('future-date', 'Եվա Օրինակ', timestamp(-1)),
    learner('older-secure', 'Զավեն Օրինակ', timestamp(20)),
  ];
  return { students, studentCount: students.length, skills: [skill('secure')] };
}
const calls = page => page.evaluate(() => window.__teacherFixture.calls);
const tab = (page, name) => page.locator(`[data-class-tab="${name}"]`);
const panel = (page, name) => page.getByTestId(`teacher-class-panel-${name}`);
const rows = page => page.locator('#roster [data-testid="school-roster-row"]');
const chip = (page, name) => page.getByRole('group', { name: 'Ֆիլտր', exact: true }).locator(`[data-class-roster-filter="${name}"]`);

async function school(t, options = {}) {
  const analytics = classAnalytics();
  const { page, errors } = await fixture(browser, t, { analytics, timezoneId: 'UTC', ...options });
  // A source override is only for an explicitly requested prior-source negative
  // run. Its local files are served through the same synthetic origin; no network.
  if (process.env.HAIEDU_CLASS_CONTROLS_SOURCE_ROOT) {
    const sourceRoot = path.resolve(process.env.HAIEDU_CLASS_CONTROLS_SOURCE_ROOT);
    await page.context().route('https://teacher.test/**', async route => {
      const url = new URL(route.request().url());
      const name = url.pathname === '/teacher' ? '/teacher.html' : url.pathname;
      const filename = path.resolve(sourceRoot, 'web', '.' + name);
      if (!filename.startsWith(path.join(sourceRoot, 'web') + path.sep)) return route.abort();
      try {
        const body = await readFile(filename);
        await route.fulfill({ body, contentType: name.endsWith('.html') ? 'text/html' : /\.m?js$/.test(name) ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'application/octet-stream' });
      } catch { await route.fulfill({ status: 404, body: '' }); }
    });
    await page.reload();
    await expect(page.locator('#dashboardPanel')).toBeVisible();
  }
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').first().click();
  await expect(page.locator('#institutionalSelectedName')).toHaveText('Ա Դասարան');
  return { page, errors, analytics };
}

async function assertPageFits(page, width) {
  const size = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  assert.ok(size.scroll <= size.width + 1, `document fits ${width}px: ${JSON.stringify(size)}`);
  for (const selector of ['[data-testid="teacher-class-tabs"]', '#teacherUnitFilter', '[data-testid="teacher-class-panel-students"]']) {
    const target = page.locator(selector);
    if (!await target.isVisible()) continue;
    const box = await target.evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth, right: element.getBoundingClientRect().right }));
    assert.ok(box.scroll <= box.width + 1 && box.right <= width + 1, `${selector} fits: ${JSON.stringify(box)}`);
  }
  const shortControls = await page.locator('[data-class-tab], [data-class-roster-filter], #teacherClassMore, #teacherClassAssignLink, #teacherClassLibraryLink').evaluateAll(elements => elements.filter(element => element.checkVisibility()).map(element => ({ text: element.textContent.trim(), ...(() => { const r = element.getBoundingClientRect(); return { width: r.width, height: r.height }; })() })).filter(rect => rect.width < 43.5 || rect.height < 43.5));
  assert.deepEqual(shortControls, [], 'new visible class controls retain at least 44px targets');
}

for (const width of [390, 768, 1280]) for (const enlarged of [false, true]) test(`school class tabs and filters fit ${width}px at ${enlarged ? '200%' : '100%'} root text`, async t => {
  const { page, errors } = await school(t, { viewport: { width, height: 960 } });
  await expect(page.getByTestId('teacher-class-tabs')).toBeVisible();
  await expect(tab(page, 'students')).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page, 'students')).toBeVisible();
  await expect(panel(page, 'skills')).toBeHidden();
  await expect(rows(page)).toHaveCount(6);
  if (enlarged) {
    const before = await rows(page).first().locator('.roster-name').evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    const after = await rows(page).first().locator('.roster-name').evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    assert.ok(after >= before * 1.95, `root text doubles (${before} → ${after})`);
  }
  await assertPageFits(page, width);
  await tab(page, 'skills').click();
  await expect(panel(page, 'skills')).toBeVisible();
  await expect(panel(page, 'students')).toBeHidden();
  await expect(page.locator('#teacherUnitFilter')).toBeVisible();
  await expect(page.locator('#matrixWrap tbody tr')).toHaveCount(6);
  await assertPageFits(page, width);
  await tab(page, 'students').click();
  await expect(rows(page)).toHaveCount(6);
  if (process.env.TEACHER_CLASS_CONTROLS_SCREENSHOTS_DIR) {
    await mkdir(process.env.TEACHER_CLASS_CONTROLS_SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(process.env.TEACHER_CLASS_CONTROLS_SCREENSHOTS_DIR, `class-controls-${width}-${enlarged ? 200 : 100}.png`), fullPage: true });
  }
  assert.deepEqual(errors, []);
});

test('roster filters intersect name search and never invent inactivity for missing, invalid or future timestamps', async t => {
  const { page, errors } = await school(t);
  await chip(page, 'support').click();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('Անի Օրինակ');
  await expect(rows(page).nth(1)).toContainText('Գայանե Օրինակ');
  await page.locator('#studentSearchInput').fill('Գայանե');
  await expect(rows(page)).toHaveCount(1);
  await chip(page, 'inactive').click();
  await expect(rows(page)).toHaveCount(0);
  await page.locator('#studentSearchInput').fill('');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('Անի Օրինակ');
  await expect(rows(page).nth(1)).toContainText('Զավեն Օրինակ');
  await chip(page, 'all').click();
  await expect(rows(page)).toHaveCount(6);
  assert.deepEqual(errors, []);
});

test('class tabs use manual keyboard activation and keep hidden panels outside the tab order', async t => {
  const { page, errors } = await school(t);
  assert.equal(await page.locator('[data-class-tab]').count(), 4, 'populated school class exposes all four approved tabs');
  await tab(page, 'students').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'skills')).toBeFocused();
  await expect(tab(page, 'students')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(tab(page, 'skills')).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page, 'students')).toBeHidden();
  assert.equal(await page.getByTestId('teacher-class-tabs').locator('[role="tab"][tabindex="0"]').count(), 1);
  await page.keyboard.press('End');
  await expect(tab(page, 'invites')).toBeFocused();
  await expect(tab(page, 'skills')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Space');
  await expect(tab(page, 'invites')).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page, 'invites')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(tab(page, 'students')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page, 'students')).toBeVisible();
  assert.deepEqual(errors, []);
});

test('invitation details remain lazy when class tabs open and close', async t => {
  const { page, errors } = await school(t);
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-student-invitation').length, 0);
  await tab(page, 'invites').click();
  await expect(page.locator('#institutionalStudentEmail')).toBeVisible();
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-student-invitation').length, 0);
  await page.locator('#institutionalInvitationHistory > summary').click();
  await expect.poll(async () => (await calls(page)).filter(row => row.fn === 'manage-student-invitation').length).toBe(1);
  await expect(page.locator('#institutionalPendingInvites')).toContainText('Այս դասարանի համար սպասվող հրավեր չկա։');
  await tab(page, 'students').click();
  await tab(page, 'invites').click();
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-student-invitation').length, 1);
  assert.deepEqual(errors, []);
});

test('common unit selector keeps scoped action links current and resets stale roster filters', async t => {
  const { page, errors } = await school(t);
  await chip(page, 'support').click();
  await page.locator('#studentSearchInput').fill('Անի');
  await expect(rows(page)).toHaveCount(1);
  await page.locator('#teacherUnitFilter').selectOption('release-a:unit-2');
  await expect(page.locator('#teacherUnitFilter')).toHaveValue('release-a:unit-2');
  await expect(tab(page, 'students')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#studentSearchInput')).toHaveValue('');
  await expect(rows(page)).toHaveCount(6);
  await expect(chip(page, 'all')).toHaveAttribute('aria-pressed', 'true');
  for (const id of ['teacherClassAssignLink', 'teacherClassLibraryLink']) {
    const target = new URL(await page.locator('#' + id).getAttribute('href'), page.url());
    assert.equal(target.searchParams.get('assignment'), 'assignment-a');
    assert.equal(target.searchParams.get('release'), 'release-a');
    assert.equal(target.searchParams.get('unit'), 'unit-2');
  }
  assert.deepEqual(errors, []);
});

test('personal-account class keeps the existing roster, controls and visible Skills without school tabs', async t => {
  const analytics = classAnalytics();
  const { page, errors } = await fixture(browser, t, { analytics, institutionalTeacher: false });
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').first().click();
  await expect(page.getByTestId('teacher-class-tabs')).toHaveCount(0);
  await expect(page.locator('[data-class-roster-filter]')).toHaveCount(0);
  await expect(page.locator('#legacyClassHeader')).toBeVisible();
  await expect(page.locator('#rosterAnalyticsCard')).toBeVisible();
  await expect(page.locator('#matrixAnalyticsCard')).toBeVisible();
  await expect(page.locator('#roster .roster-remove')).toHaveCount(analytics.students.length);
  await expect(page.locator('#roster [data-testid="school-roster-row"]')).toHaveCount(0);
  assert.deepEqual(errors, []);
});

test('More disclosure and inline archive cancellation preserve focus and perform no mutation', async t => {
  const { page, errors } = await school(t);
  const dialogs = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  await page.locator('#teacherClassMore').click();
  await expect(page.locator('#teacherClassMoreMenu')).toBeVisible();
  await expect(page.locator('#teacherClassMore')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#teacherClassMoreMenu')).toBeHidden();
  await expect(page.locator('#teacherClassMore')).toBeFocused();
  await page.locator('#teacherClassMore').click();
  await page.locator('#institutionalClassToggle').click();
  await expect(page.getByTestId('teacher-class-confirmation')).toBeVisible();
  await expect(page.getByTestId('teacher-class-confirm-cancel')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('teacher-class-confirmation')).toHaveCount(0);
  await expect(page.locator('#teacherClassMore')).toBeFocused();
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-institutional-teacher-class').length, 0);
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors, []);
});

async function uuidSchool(t, units = {}) {
  const { page, errors } = await fixture(browser, t, { analytics: classAnalytics(), timezoneId: 'UTC' });
  await page.evaluate(units => {
    const ids = {
      a: '10000000-0000-4000-8000-000000000001', b: '10000000-0000-4000-8000-000000000002',
      'assignment-a': '20000000-0000-4000-8000-000000000001', 'assignment-b': '20000000-0000-4000-8000-000000000002',
      'release-a': '30000000-0000-4000-8000-000000000001',
      'unit-1': '40000000-0000-4000-8000-000000000001', 'unit-2': '40000000-0000-4000-8000-000000000002', ...units,
    };
    const reverse = Object.fromEntries(Object.entries(ids).map(([key, value]) => [value, key]));
    const translate = (value, map) => Array.isArray(value) ? value.map(item => translate(item, map))
      : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, translate(item, map)]))
        : typeof value === 'string' ? map[value] ?? value : value;
    const base = window.__haieduSupabaseClient.functions.invoke;
    const state = window.__classAssignmentFixture = {
      ids, calls: [], holds: [], resolvers: {},
      release(unit) { this.holds = this.holds.filter(value => value !== unit); for (const resolve of this.resolvers[unit] ?? []) resolve(); delete this.resolvers[unit]; },
    };
    window.__haieduSupabaseClient.functions.invoke = async (fn, { body }) => {
      if (['manage-writing-assignments', 'manage-resource-assignments', 'manage-teacher-task-review'].includes(fn)
        && ['list', 'deliveries'].includes(body.action)) {
        state.calls.push({ fn, body: structuredClone(body), actor: window.__teacherFixture.actor });
        const unit = body.context.unitId;
        if (state.holds.includes(unit)) await new Promise(resolve => (state.resolvers[unit] ??= []).push(resolve));
        const common = { hasMore: false, nextOffset: 50, readOnly: false };
        if (fn === 'manage-teacher-task-review') return { data: { ...common, version: 'teacher-task-review-v1', entries: [{
          id: '50000000-0000-4000-8000-000000000001', title: unit === ids['unit-1'] ? 'Առաջին բաժնի ուղարկում' : 'Երկրորդ բաժնի ուղարկում',
          recipientCount: 1, submissionCount: 0, cancelled: false, sentAt: '2026-11-01T12:00:00Z',
        }] } };
        return { data: { ...common, ...(fn === 'manage-writing-assignments' ? { version: 'writing-assignments-v1' } : {}), assignments: [] } };
      }
      return translate(await base(fn, { body: translate(body, reverse) }), ids);
    };
    const fixture = window.__teacherFixture;
    fixture.actor = '60000000-0000-4000-8000-000000000001';
    for (const listener of [...fixture.listeners]) listener('SIGNED_IN', { user: { id: fixture.actor, email: 'fixture@example.invalid' } });
  }, units);
  await expect.poll(async () => (await calls(page)).filter(row => row.fn === 'get-teacher-dashboard' && row.actor.startsWith('60000000')).length).toBeGreaterThan(0);
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').first().click();
  await expect(page.getByTestId('teacher-class-tabs')).toBeVisible();
  assert.equal(new URL(page.url()).searchParams.get('class'), '10000000-0000-4000-8000-000000000001');
  return { page, errors };
}

test('a numbered unit shows its book number once in the unit list, the class page and the sent work', async t => {
  const { page, errors } = await uuidSchool(t, { 'unit-1': Object.keys(unitNumbering.courses[0].units)[2] });
  const number = `${unitNumbering.courses[0].word} ${Object.values(unitNumbering.courses[0].units)[2]}`;
  const times = async locator => (await locator.innerText()).split(number + '.').length - 1;
  assert.equal(await times(page.locator('#teacherUnitFilter option:checked')), 1);
  assert.doesNotMatch(await page.locator('#teacherUnitFilter option:checked').innerText(), /^\d/);
  await tab(page, 'assignments').click();
  await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);
  assert.equal(await times(page.locator('[data-sent-context]')), 1, await page.locator('[data-sent-context]').innerText());
  assert.deepEqual(errors, []);
});

test('Assignments lazily loads all three exact-scope services and discards old-unit results', async t => {
  const { page, errors } = await uuidSchool(t);
  assert.equal(await page.evaluate(() => window.__classAssignmentFixture.calls.length), 0);
  await page.evaluate(() => { const state = window.__classAssignmentFixture; state.holds.push(state.ids['unit-1']); });
  await tab(page, 'assignments').click();
  await expect.poll(() => page.evaluate(() => window.__classAssignmentFixture.calls.length)).toBe(3);
  const requests = await page.evaluate(() => window.__classAssignmentFixture.calls);
  for (const request of requests) assert.deepEqual(request.body.context, {
    assignmentId: '20000000-0000-4000-8000-000000000001',
    curriculumReleaseId: '30000000-0000-4000-8000-000000000001',
    unitId: '40000000-0000-4000-8000-000000000001',
  });
  assert.deepEqual(requests.map(request => request.fn).sort(), ['manage-resource-assignments', 'manage-teacher-task-review', 'manage-writing-assignments']);
  await page.locator('#teacherUnitFilter').selectOption('30000000-0000-4000-8000-000000000001:40000000-0000-4000-8000-000000000002');
  await expect(page.locator('#teacherUnitFilter')).toHaveValue('30000000-0000-4000-8000-000000000001:40000000-0000-4000-8000-000000000002');
  await tab(page, 'assignments').click();
  await expect(page.getByTestId('sent-custom-item')).toContainText('Երկրորդ բաժնի ուղարկում');
  await page.evaluate(() => { const state = window.__classAssignmentFixture; state.release(state.ids['unit-1']); });
  await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);
  await expect(page.getByTestId('sent-custom-item')).toContainText('Երկրորդ բաժնի ուղարկում');
  await expect(panel(page, 'assignments')).not.toContainText('Առաջին բաժնի ուղարկում');
  await tab(page, 'students').click();
  await expect(page.getByTestId('teacher-class-sent')).toBeEmpty();
  assert.deepEqual(errors, []);
});

test('a pending one-time-code request blocks context changes and cannot expose its result after an account switch', async t => {
  const { page, errors } = await school(t);
  await page.evaluate(() => {
    const base = window.__haieduSupabaseClient.functions.invoke;
    const state = window.__heldClassMutation = { calls: [], release: null };
    window.__haieduSupabaseClient.functions.invoke = async (fn, options) => {
      if (fn !== 'manage-student-invitation' || options.body.action !== 'create_code') return base(fn, options);
      state.calls.push({ fn, body: structuredClone(options.body), actor: window.__teacherFixture.actor });
      await new Promise(resolve => { state.release = resolve; });
      return { data: { joinCode: 'SYNTHETIC-OLD-CODE' } };
    };
  });
  await tab(page, 'invites').click();
  await page.locator('#institutionalCodeOption > summary').click();
  await page.locator('#institutionalGenerateJoinCodeBtn').click();
  await expect.poll(() => page.evaluate(() => window.__heldClassMutation.calls.length)).toBe(1);
  await expect(page.locator('#institutionalGenerateJoinCodeBtn')).toBeDisabled();
  const request = await page.evaluate(() => window.__heldClassMutation.calls[0]);
  assert.deepEqual(request.body, { action: 'create_code', schoolId: 'school-a', classId: 'a', assignmentId: 'assignment-a' });
  // A second event cannot start a second mutation even if dispatched while the
  // request is pending; normal pointer activation is disabled as well.
  await page.locator('#institutionalGenerateJoinCodeBtn').dispatchEvent('click');
  assert.equal(await page.evaluate(() => window.__heldClassMutation.calls.length), 1);
  await tab(page, 'students').click();
  await expect(tab(page, 'invites')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#teacherUnitFilter').selectOption('release-a:unit-2');
  await expect(page.locator('#teacherUnitFilter')).toHaveValue('release-a:unit-1');
  await openTeacherNavigation(page, 'classes');
  assert.equal(new URL(page.url()).searchParams.get('view'), 'class');
  assert.equal(new URL(page.url()).searchParams.get('class'), 'a');
  await page.evaluate(() => {
    const state = window.__teacherFixture; state.actor = 'teacher-b';
    for (const listener of [...state.listeners]) listener('SIGNED_IN', { user: { id: state.actor, email: 'second@example.invalid' } });
  });
  await expect(page.locator('#teacherHomeView')).toBeVisible();
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').nth(1).click();
  await expect(page.locator('#institutionalSelectedName')).toHaveText('Բ Դասարան');
  await tab(page, 'invites').click();
  await page.locator('#institutionalCodeOption > summary').click();
  await page.evaluate(() => window.__heldClassMutation.release());
  await expect(page.locator('#institutionalGeneratedJoinCode')).toBeHidden();
  await expect(page.locator('#institutionalJoinCodeValue')).toHaveText('—');
  await expect(page.locator('#teacherClassDetailView')).not.toContainText('SYNTHETIC-OLD-CODE');
  assert.deepEqual(errors, []);
});

test('unavailable analytics retain enrolled names without invented evidence counts or an empty Assignments panel', async t => {
  const { page, errors } = await fixture(browser, t, { analytics: classAnalytics() });
  await page.evaluate(() => {
    const base = window.__haieduSupabaseClient.functions.invoke;
    window.__haieduSupabaseClient.functions.invoke = async (fn, options) => {
      const result = await base(fn, options);
      if (fn === 'get-teacher-dashboard' && options.body.readMode === 'class') {
        for (const row of result.data?.classes ?? []) Object.assign(row, { analyticsAvailable: false, selectedUnit: null, unitOptions: [], skills: [] });
      }
      return result;
    };
  });
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').first().click();
  await expect(page.getByTestId('teacher-class-tabs')).toBeVisible();
  await expect(tab(page, 'skills')).toBeDisabled();
  await expect(page.locator('[data-class-roster-filter="support"], [data-class-roster-filter="inactive"]')).toHaveCount(0);
  await expect(panel(page, 'students')).toContainText('Անի Օրինակ');
  await expect(page.locator('#teacherClassAssignLink')).toBeHidden();
  await tab(page, 'assignments').click();
  await expect(panel(page, 'assignments')).toContainText('Ընտրեք հասանելի դասարանն ու բաժինը։');
  assert.equal((await calls(page)).filter(row => ['manage-writing-assignments', 'manage-resource-assignments', 'manage-teacher-task-review'].includes(row.fn)).length, 0);
  assert.deepEqual(errors, []);
});

test('an empty school class starts with invitations and keeps unmeasured roster summaries hidden', async t => {
  const { page, errors } = await fixture(browser, t, { analytics: { students: [], studentCount: 0, skills: [] } });
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').first().click();
  await expect(tab(page, 'invites')).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page, 'invites')).toBeVisible();
  await expect(panel(page, 'invites')).toContainText('Դասարանում դեռ աշակերտ չկա։');
  await expect(tab(page, 'students')).toBeHidden();
  await expect(tab(page, 'skills')).toBeHidden();
  await expect(tab(page, 'assignments')).toBeVisible();
  await expect(page.locator('[data-class-roster-filter]').filter({ visible: true })).toHaveCount(0);
  await expect(page.locator('#institutionalStudentEmail')).toBeEnabled();
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-student-invitation').length, 0);
  assert.deepEqual(errors, []);
});

test('the pupil filters appear once, beside the list they filter', async t => {
  for (const width of [390, 1280]) {
    const { page, errors } = await school(t, { mobile: width < 500, viewport: { width, height: 1000 } });
    await expect(page.locator('[data-class-roster-filter]')).toHaveCount(4);
    await expect(panel(page, 'students').locator('[data-class-roster-filter]')).toHaveCount(4);
    await chip(page, 'support').click();
    await expect(chip(page, 'support')).toHaveAttribute('aria-pressed', 'true');
    await expect(rows(page)).toHaveCount(2);
    await tab(page, 'skills').click();
    await expect(page.locator('[data-class-roster-filter]').filter({ visible: true })).toHaveCount(0);
    await tab(page, 'students').click();
    await expect(rows(page)).toHaveCount(2);
    await assertPageFits(page, width);
    assert.deepEqual(errors, []);
  }
});

test('archived school classes retain readable history while new assignment and invitation actions stay unavailable', async t => {
  const { page, errors } = await fixture(browser, t, { analytics: classAnalytics(), archives: 1 });
  await openTeacherNavigation(page, 'archive');
  await page.locator('.archive-group > summary').click();
  await page.locator('#archivedClassList .teacher-class-button').click();
  await expect(page.getByTestId('teacher-class-tabs')).toBeVisible();
  await expect(page.locator('#institutionalClassBadge')).toHaveText('Արխիվացված');
  await expect(rows(page)).toHaveCount(6);
  await expect(page.locator('#teacherClassAssignLink')).toBeHidden();
  await expect(tab(page, 'assignments')).toBeVisible();
  await tab(page, 'invites').click();
  await expect(page.locator('#institutionalStudentEmail')).toBeDisabled();
  await expect(page.locator('#institutionalStudentInviteBtn')).toBeDisabled();
  await page.locator('#institutionalCodeOption > summary').click();
  await expect(page.locator('#institutionalGenerateJoinCodeBtn')).toBeDisabled();
  await page.locator('#teacherClassMore').click();
  await expect(page.locator('#institutionalClassToggle')).toHaveText('Վերակտիվացնել դասարանը');
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-student-invitation' && row.body.action !== 'list').length, 0);
  assert.deepEqual(errors, []);
});

test('leaving an inline class confirmation cancels it and detached controls cannot mutate a later class', async t => {
  const { page, errors } = await school(t);
  await page.locator('#teacherClassMore').click();
  await page.locator('#institutionalClassToggle').click();
  await expect(page.getByTestId('teacher-class-confirmation')).toBeVisible();
  await page.getByTestId('teacher-class-confirm-accept').evaluate(button => { window.__oldClassConfirmation = button; });
  await openTeacherNavigation(page, 'classes');
  await expect(page.getByTestId('teacher-class-confirmation')).toHaveCount(0);
  await page.locator('#classList .teacher-class-button').nth(1).click();
  await expect(page.locator('#institutionalSelectedName')).toHaveText('Բ Դասարան');
  await page.evaluate(() => window.__oldClassConfirmation.click());
  await expect(page.locator('#institutionalClassBadge')).toHaveText('Ակտիվ');
  assert.equal((await calls(page)).filter(row => row.fn === 'manage-institutional-teacher-class').length, 0);
  assert.deepEqual(errors, []);
});

test('TOKEN_REFRESHED keeps the same teacher controls live and allows a pending code request to finish', async t => {
  const { page, errors } = await school(t);
  await page.evaluate(() => {
    const state = window.__teacherFixture;
    for (const listener of [...state.listeners]) listener('TOKEN_REFRESHED', { user: { id: state.actor, email: 'fixture@example.invalid' } });
  });
  await chip(page, 'support').click();
  await expect(rows(page)).toHaveCount(2);
  await tab(page, 'skills').click();
  await expect(panel(page, 'skills')).toBeVisible();
  await tab(page, 'students').click();
  await chip(page, 'all').click();
  await expect(rows(page)).toHaveCount(6);
  await page.evaluate(() => {
    const base = window.__haieduSupabaseClient.functions.invoke;
    const state = window.__refreshClassMutation = { calls: 0, release: null };
    window.__haieduSupabaseClient.functions.invoke = async (fn, options) => {
      if (fn !== 'manage-student-invitation' || options.body.action !== 'create_code') return base(fn, options);
      state.calls += 1;
      await new Promise(resolve => { state.release = resolve; });
      return { data: { joinCode: 'SYNTHETIC-CURRENT-CODE' } };
    };
  });
  await tab(page, 'invites').click();
  await page.locator('#institutionalCodeOption > summary').click();
  await page.locator('#institutionalGenerateJoinCodeBtn').click();
  await expect.poll(() => page.evaluate(() => window.__refreshClassMutation.calls)).toBe(1);
  await page.evaluate(() => {
    const state = window.__teacherFixture;
    for (const listener of [...state.listeners]) listener('TOKEN_REFRESHED', { user: { id: state.actor, email: 'fixture@example.invalid' } });
    window.__refreshClassMutation.release();
  });
  await expect(page.locator('#institutionalGeneratedJoinCode')).toBeVisible();
  await expect(page.locator('#institutionalJoinCodeValue')).toHaveText('SYNTHETIC-CURRENT-CODE');
  await expect(page.locator('#institutionalGenerateJoinCodeBtn')).toBeEnabled();
  await tab(page, 'students').click();
  await expect(panel(page, 'students')).toBeVisible();
  assert.equal(await page.evaluate(() => window.__refreshClassMutation.calls), 1);
  assert.deepEqual(errors, []);
});


test('school skill rows, bars and legend fit at 390px and doubled text', async t => {
  const { page, errors } = await school(t, { viewport: { width: 390, height: 960 } });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await tab(page, 'skills').click();
  await expect(panel(page, 'skills')).toBeVisible();
  const clipped = await page.locator('#matrixAnalyticsCard .skill-overview-row,#matrixAnalyticsCard .skill-overview-lead').evaluateAll(cards => cards.flatMap(card => {
    const parent = card.getBoundingClientRect();
    return [...card.querySelectorAll('span,strong,p,button')].filter(node => {
      const range = document.createRange(); range.selectNodeContents(node);
      return [...range.getClientRects()].some(rect => rect.left < parent.left - 1 || rect.right > parent.right + 1);
    }).map(node => node.textContent);
  }));
  assert.notEqual(await page.locator('#matrixAnalyticsCard .skill-overview-row').count(), 0);
  assert.deepEqual(clipped, [], 'summary label text stays inside each visible card');
  await assertPageFits(page, 390);
  assert.deepEqual(errors, []);
});

test('selected school class tab is visually distinct before and after switching', async t => {
  const { page, errors } = await school(t);
  const colors = () => page.locator('[data-class-tab]').evaluateAll(buttons => buttons.map(button => ({
    selected: button.getAttribute('aria-selected') === 'true',
    background: getComputedStyle(button).backgroundColor, color: getComputedStyle(button).color,
  })));
  for (const target of ['students', 'skills']) {
    if (target === 'skills') await tab(page, target).click();
    for (const hover of [false, true]) {
      if (hover) await tab(page, target).hover(); else await page.mouse.move(0, 0);
      // Shared buttons animate colors for140ms. Measure the resting/hover
      // surface after native transitions finish, not an intermediate frame.
      await page.locator('[data-class-tab]').evaluateAll(async buttons => {
        await Promise.allSettled(buttons.flatMap(button => button.getAnimations()).map(animation => animation.finished));
      });
      const values = await colors(), selected = values.find(value => value.selected);
      assert.equal(values.filter(value => value.selected).length, 1, 'exactly one tab is selected');
      assert.ok(values.filter(value => !value.selected).every(value => value.background !== selected.background), `selected tab has a different surface from neutral tabs (hover=${hover})`);
    }
  }
  assert.deepEqual(errors, []);
});

for (const initiallySent of [false, true]) test(`school rename refreshes accessible and Sent class labels (${initiallySent ? 'already open' : 'opened later'}) without resetting reads`, async t => {
  const { page, errors } = await uuidSchool(t);
  await page.evaluate(() => {
    const base = window.__haieduSupabaseClient.functions.invoke;
    window.__haieduSupabaseClient.functions.invoke = (name, options) => name === 'manage-institutional-teacher-class' && options.body.action === 'rename'
      ? Promise.resolve({ data: { name: options.body.name } }) : base(name, options);
  });
  if (initiallySent) {
    await tab(page, 'assignments').click();
    await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);
  }
  const before = await page.evaluate(() => window.__classAssignmentFixture.calls.length);
  await page.getByTestId('teacher-class-more').click();
  await page.locator('#institutionalRenameClassBtn').click();
  await page.locator('#institutionalRenameClassNameInput').fill('Փոփոխված դասարան');
  await page.locator('#institutionalRenameClassSaveBtn').click();
  await expect(page.locator('#institutionalSelectedName')).toHaveText('Փոփոխված դասարան');
  await expect(page.locator('#teacherClassDetailView')).toHaveAccessibleName('Փոփոխված դասարան');
  if (!initiallySent) await tab(page, 'assignments').click();
  await expect(page.getByTestId('teacher-sent-overview')).toContainText('Փոփոխված դասարան');
  await expect(page.getByTestId('teacher-sent-overview')).not.toContainText('Ա Դասարան');
  await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);
  assert.equal(await page.evaluate(() => window.__classAssignmentFixture.calls.length), initiallySent ? before : 3);
  assert.deepEqual(errors, []);
});

test('personal rename Save is restored for a new account while the old pending reply remains ignored', async t => {
  const { page, errors } = await fixture(browser, t, { institutionalTeacher: false, analytics: classAnalytics() });
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').first().click();
  await page.evaluate(() => {
    const base = window.__haieduSupabaseClient.functions.invoke;
    window.__renameFixture = { calls: [], release: null };
    window.__haieduSupabaseClient.functions.invoke = async (name, options) => {
      if (name !== 'manage-teacher-class' || options.body.action !== 'rename') return base(name, options);
      const state = window.__renameFixture;
      state.calls.push({ actor: window.__teacherFixture.actor, ...options.body });
      if (state.calls.length === 1) await new Promise(resolve => { state.release = resolve; });
      return { data: { name: options.body.name } };
    };
  });
  await page.locator('#renameClassBtn').click();
  await page.locator('#renameClassNameInput').fill('Հին հաշվի փոփոխություն');
  await page.locator('#renameClassSaveBtn').click();
  await expect(page.locator('#renameClassSaveBtn')).toBeDisabled();
  await page.evaluate(() => {
    const state = window.__teacherFixture; state.actor = 'teacher-b';
    for (const listener of [...state.listeners]) listener('SIGNED_IN', { user: { id: state.actor, email: 'second@example.invalid' } });
  });
  await expect(page.locator('#teacherHomeView')).toBeVisible();
  await openTeacherNavigation(page, 'classes');
  await page.locator('#classList .teacher-class-button').nth(1).click();
  await page.locator('#renameClassBtn').click();
  await expect(page.locator('#renameClassSaveBtn')).toBeEnabled();
  await page.evaluate(() => window.__renameFixture.release());
  await expect(page.locator('#selectedClassName')).toHaveText('Բ Դասարան');
  await page.locator('#renameClassNameInput').fill('Նոր հաշվի փոփոխություն');
  await page.locator('#renameClassSaveBtn').click();
  await expect(page.locator('#selectedClassName')).toHaveText('Նոր հաշվի փոփոխություն');
  assert.deepEqual(await page.evaluate(() => window.__renameFixture.calls.map(call => [call.actor, call.classId])), [['teacher-a', 'a'], ['teacher-b', 'b']]);
  assert.deepEqual(errors, []);
});

test('the school list adds chosen pupils once, and stays away when it is empty or cannot be read', async t => {
  const {page, errors} = await school(t);
  const list = page.getByTestId('class-school-list'), box = name => list.getByRole('checkbox', {name});
  await page.evaluate(() => {
    const row = window.__teacherFixture;
    row.schoolPupils = [{membershipId: 'm1', name: 'Անի Օրինակ', classLabel: 'Ա', otherClass: null}, {membershipId: 'm2', name: 'Բենի Օրինակ', classLabel: 'Բ', otherClass: null},
      {membershipId: 'm3', name: 'Գայանե Օրինակ', classLabel: 'Ա', otherClass: '7Ա խումբ 2'}];
  });
  const reads = async action => (await calls(page)).filter(call => call.fn === 'manage-institutional-teacher-class' && call.body.action === action);
  await tab(page, 'students').waitFor();
  assert.equal((await reads('pupil_choices')).length, 0, 'not read before the tab is opened');
  await tab(page, 'invites').click();
  // Only the pupil the school named for this very class, and who has no other class for the subject.
  await expect(box(/Անի/)).toBeChecked();
  await expect(box(/Բենի/)).not.toBeChecked();
  await expect(box(/Գայանե.*7Ա խումբ 2/)).not.toBeChecked();
  if (process.env.HAIEDU_SHOTS) await page.screenshot({path: `${process.env.HAIEDU_SHOTS}/teacher-list.png`, fullPage: true});
  await box(/Բենի/).check();
  await list.getByRole('button', {name: 'Ավելացնել ընտրվածներին · 2'}).click();
  await tab(page, 'invites').waitFor();
  assert.deepEqual((await reads('add_pupils')).map(call => call.body.membershipIds), [['m1', 'm2']]);
  if (await tab(page, 'invites').getAttribute('aria-selected') !== 'true') await tab(page, 'invites').click();
  await expect(box(/Գայանե/)).toBeVisible();
  await expect(box(/Անի/)).toHaveCount(0);
  await expect(page.locator('#schoolListMessage')).toHaveText('Ավելացված աշակերտներ՝ 2։');
  await tab(page, 'students').click();
  await page.evaluate(() => window.__teacherFixture.fail.push('manage-institutional-teacher-class'));
  await tab(page, 'invites').click();
  await expect(list).toBeHidden();
  await expect(page.locator('#institutionalStudentEmail')).toBeVisible();
  assert.deepEqual(errors, []);
});
