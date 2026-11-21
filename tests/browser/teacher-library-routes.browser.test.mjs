import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium, expect} from '@playwright/test';
import {fixture} from '../fixtures/teacher-performance-browser.mjs';
import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';

let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => { await browser?.close(); });

// Actual teacher document/router/Library controller. Bounded response adapter;
// publication/authorization correctness belongs to the real local-provider run.
function libraryResponses({personal = false} = {}) {
  const client = window.__haieduSupabaseClient, original = client.functions.invoke;
  const state = window.__libraryRouteFixture = {calls: [], holds: [], resolvers: {}, personal,
    release(key) { this.holds = this.holds.filter(value => value !== key); for (const resolve of this.resolvers[key] ?? []) resolve(); delete this.resolvers[key]; }};
  const material = (unit, title) => ({id: 'material-' + unit, resourceId: 'resource-' + unit, version: 1,
    fingerprint: 'fixture-fingerprint', provider: 'teacher', status: 'draft',
    definition: {title, description: 'Synthetic Library route fixture', topic: 'Topic', goal: '', purpose: 'reading',
      format: 'link', url: 'https://example.invalid/fixture', sourceReference: 'Synthetic', locale: 'hy', rightsConfirmed: true, assessmentSafe: true},
  });
  client.functions.invoke = async (name, {body}) => {
    if (name !== 'manage-supplementary-resources' && name !== 'manage-resource-assignments') return original(name, {body});
    const actor = window.__teacherFixture.actor, key = name + ':' + body.action;
    state.calls.push({name, body, actor});
    if (state.holds.includes(key)) await new Promise(resolve => (state.resolvers[key] ??= []).push(resolve));
    if (name === 'manage-resource-assignments') return {data: {materials: [], hasMore: false, nextOffset: 50}};
    if (body.action === 'contexts') return {data: {role: 'teacher', contexts: state.personal ? [] : [1, 2].map(n => ({
      assignmentId: 'assignment-a', curriculumReleaseId: 'release-a', unitId: 'unit-' + n,
      className: 'Ա Դասարան', subjectNameHy: 'Առարկա', unitTitleHy: 'Բաժին ' + n, schoolName: 'Դպրոց',
    }))}};
    if (body.action === 'list') return {data: {materials: [material(body.context.unitId, actor + ' ' + body.context.unitId)], hasMore: false}};
    if (body.action === 'create') return {data: {material: {...material(body.context.unitId, body.payload.definition.title), definition: body.payload.definition}}};
    throw Error('Unexpected Library route fixture action: ' + body.action);
  };
}

async function surface(t, options = {}) {
  const f = await fixture(browser, t, options);
  const settings = {personal: options.institutionalTeacher === false};
  await f.page.addInitScript(libraryResponses, settings);
  await f.page.evaluate(libraryResponses, settings);
  return f;
}
const library = page => openTeacherNavigation(page, 'library');
const choose = async (page, value = '0') => {
  await expect(page.locator('[data-resource-context]')).toBeVisible();
  await page.locator('[data-resource-context]').selectOption(value);
  await expect(page.locator('[data-resource-list]')).toContainText('teacher-a unit-' + (Number(value) + 1));
};

test('Library stays in the teacher shell and reloads its exact context; leaving does not retain stale class/work routes', async t => {
  const {page, errors} = await surface(t);
  await library(page); await choose(page, '1');
  await expect(page.getByTestId('teacher-nav-library')).toHaveAttribute('aria-current', 'page');
  let url = new URL(page.url());
  assert.equal(url.searchParams.get('view'), 'library');
  assert.equal(url.searchParams.get('assignment'), 'assignment-a');
  assert.equal(url.searchParams.get('release'), 'release-a');
  assert.equal(url.searchParams.get('unit'), 'unit-2');
  assert.equal(url.searchParams.get('class'), null);
  await page.reload();
  await expect(page.locator('[data-resource-list]')).toContainText('teacher-a unit-2');
  await expect(page.locator('#teacherPageTitle')).toHaveText('Նյութերի գրադարան');
  assert.equal(new URL(page.url()).searchParams.get('view'), 'library');
  const reads = await page.evaluate(() => window.__libraryRouteFixture.calls.filter(call => call.body.action === 'list'));
  assert.deepEqual(reads.map(call => call.body.context), [{assignmentId: 'assignment-a', curriculumReleaseId: 'release-a', unitId: 'unit-2'}]);
  await openTeacherNavigation(page, 'home');
  await expect(page.locator('#teacherLibraryRoot')).toBeEmpty();
  await page.goBack();
  await expect(page.locator('[data-resource-list]')).toContainText('teacher-a unit-2');
  assert.deepEqual(errors, []);
});

test('teacher navigation respects a dirty Library form and blocks departure while saving', async t => {
  const {page, errors} = await surface(t);
  await library(page); await choose(page);
  await page.locator('[data-resource-new]').click();
  await page.locator('[name=format]').selectOption('link');
  await page.locator('[name=title]').fill('Unfinished Library draft');
  page.once('dialog', dialog => dialog.dismiss());
  await openTeacherNavigation(page, 'home');
  assert.equal(new URL(page.url()).searchParams.get('view'), 'library');
  await expect(page.locator('[name=title]')).toHaveValue('Unfinished Library draft');
  page.once('dialog', dialog => dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL(/view=library/);
  await expect(page.locator('[name=title]')).toHaveValue('Unfinished Library draft');
  await expect(page.getByTestId('teacher-nav-library')).toHaveAttribute('aria-current', 'page');
  await page.locator('[name=url]').fill('https://example.invalid/new');
  await page.locator('[name=sourceReference]').fill('Synthetic fixture');
  await page.locator('[name=rightsConfirmed]').check();
  await page.locator('[name=assessmentSafe]').check();
  await page.evaluate(() => window.__libraryRouteFixture.holds.push('manage-supplementary-resources:create'));
  await page.locator('[data-resource-form] button[value=draft]').click();
  await expect.poll(() => page.evaluate(() => window.__libraryRouteFixture.calls.filter(call => call.body.action === 'create').length)).toBe(1);
  await openTeacherNavigation(page, 'home');
  assert.equal(new URL(page.url()).searchParams.get('view'), 'library');
  await expect(page.locator('[data-resource-message]')).toContainText('Սպասեք');
  await page.evaluate(() => {
    const state = window.__teacherFixture;
    state.listeners.slice().forEach(fn => fn('TOKEN_REFRESHED', {user: {id: state.actor, email: 'fixture@example.invalid'}}));
  });
  await page.evaluate(() => window.__libraryRouteFixture.release('manage-supplementary-resources:create'));
  await expect(page.locator('[data-resource-compose-status]')).toContainText('պահպանված');
  await openTeacherNavigation(page, 'home');
  await expect(page.locator('#teacherHomeView')).toBeVisible();
  assert.deepEqual(errors, []);
});

test('a held Library response cannot restore private work after navigation or account change', async t => {
  const {page, errors} = await surface(t);
  await library(page); await choose(page);
  await page.evaluate(() => window.__libraryRouteFixture.holds.push('manage-supplementary-resources:list'));
  await page.locator('[data-resource-refresh]').click();
  await expect.poll(() => page.evaluate(() => (window.__libraryRouteFixture.resolvers['manage-supplementary-resources:list'] ?? []).length)).toBe(1);
  await openTeacherNavigation(page, 'home');
  await page.evaluate(() => window.__libraryRouteFixture.release('manage-supplementary-resources:list'));
  await expect(page.locator('#teacherLibraryRoot')).toBeEmpty();
  await library(page); await choose(page);
  await page.evaluate(() => window.__libraryRouteFixture.holds.push('manage-supplementary-resources:list'));
  await page.locator('[data-resource-refresh]').click();
  await expect.poll(() => page.evaluate(() => (window.__libraryRouteFixture.resolvers['manage-supplementary-resources:list'] ?? []).length)).toBe(1);
  await page.evaluate(() => {
    const state = window.__teacherFixture; state.actor = 'teacher-b';
    state.listeners.slice().forEach(fn => fn('SIGNED_IN', {user: {id: state.actor, email: 'other@example.invalid'}}));
  });
  await expect(page.locator('#teacherHomeView')).toBeVisible();
  await page.evaluate(() => window.__libraryRouteFixture.release('manage-supplementary-resources:list'));
  await expect(page.locator('#teacherLibraryRoot')).toBeEmpty();
  assert.deepEqual(errors, []);
});

test('personal Library has no fabricated catalogue and its unavailable state fits enlarged phone text', async t => {
  const {page, errors} = await surface(t, {institutionalTeacher: false, viewport: {width: 390, height: 950}});
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  await library(page);
  await expect(page.locator('#teacherLibraryRoot')).toContainText('Հասանելի');
  await expect(page.locator('[data-resource-new]')).not.toBeVisible();
  await expect(page.locator('[data-resource-list] .resource-card')).toHaveCount(0);
  assert.deepEqual(await page.evaluate(() => window.__libraryRouteFixture.calls.filter(call => call.body.action !== 'contexts')), []);
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(errors, []);
});
