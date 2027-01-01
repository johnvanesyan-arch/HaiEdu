// Native Chromium with explicit Auth/read-service doubles. No real accounts,
// storage, server writes or hosted endpoints are used by this display fixture.
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium, expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';

const origin = 'https://student-history.test';
const id = n => `76000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const version = 'student-curriculum-history-v1';
const sourceContext = () => ({
  status: 'exact', bindingBasis: 'session_snapshot', enrollmentId: id(6),
  schoolId: id(101), academicYearId: id(102), classId: id(103),
  subjectProgramId: id(9), curriculumReleaseId: id(96),
  releaseLabel: 'Ծրագրի սկզբնական տարբերակ', releaseNumber: 1,
  unitId: id(8), unitCode: 'SYN-ORIGINAL-UNIT', unitTitle: 'Պահպանված սկզբնական բաժին',
});
const sessionItem = (number = 501, title = 'Սկզբնական ստուգում') => ({
  kind: 'session', id: id(number), occurredAt: '2026-11-10T08:30:00Z', title, mode: 'mastery_check',
  context: sourceContext(),
  result: {status: 'available', correct: 8, answered: 10, planned: 10, percent: 80, outcome: 'passed',
    reporting: {schemaVersion: 'haiedu-assessment-result-v3', passed: true,
      score: {earned: 7.5, possible: 10, percent: 75}, groups: []}},
  provenance: {status: 'exact', reason: null, curriculumReleaseId: id(96),
    assessmentBlueprintId: id(701), policyBindingId: id(702)},
  policy: {schemaVersion: 'haiedu-assessment-policy-v3', policyKey: 'synthetic-original-policy',
    version: 1, mode: 'mastery_check', scoringStrategy: 'points', plannedQuestionCount: 10, minimumPercent: 70},
  writing: null,
});
const writingItem = () => ({
  kind: 'writing', id: id(601), occurredAt: '2026-11-11T09:45:00Z', title: 'Նախորդ գրավոր աշխատանք', mode: 'writing',
  context: {...sourceContext(), bindingBasis: 'saved_work_context'},
  result: {status: 'unavailable', correct: null, answered: null, planned: null, percent: null, outcome: null, reporting: null},
  provenance: {status: 'unavailable', reason: 'submission_enrollment_not_snapshotted', curriculumReleaseId: id(96)}, policy: null,
  writing: {taskVersionId: id(801), taskVersion: 2, submissionVersion: 3, wordCount: 36},
});
const legacyItem = () => ({
  ...sessionItem(901, 'Պահպանված հին աշխատանք'),
  context: {status: 'unavailable', bindingBasis: 'unavailable', enrollmentId: null, schoolId: null,
    academicYearId: null, classId: null, subjectProgramId: null, curriculumReleaseId: null,
    releaseLabel: null, releaseNumber: null, unitId: null, unitCode: null, unitTitle: null},
  provenance: {status: 'unavailable', reason: 'original_context_unavailable'}, policy: null,
});
let browser;
before(async () => { browser = await chromium.launch({headless: true,
  ...(process.env.WRITING_QA_CHROMIUM ? {executablePath: process.env.WRITING_QA_CHROMIUM} : {})}); });
after(async () => { await browser?.close(); });

async function fixture(t, {width = 390, course = false, tab = 'progress', empty = false, pages, items,
  holdList = false, holdDetail = false, failList = false, detailOverride = null} = {}) {
  const context = await browser.newContext({viewport: {width, height: 900}});
  t.after(() => context.close());
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  const rows = items ?? [sessionItem(), writingItem(), legacyItem()];
  const options = {active: false, ...(empty ? {contexts: []} : {})};
  const seed = {pages: pages ?? [{items: rows, hasMore: false, nextOffset: null}],
    holdList, holdDetail, failList, detailOverride};
  await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})(${JSON.stringify(options)});
    {const seed=${JSON.stringify(seed)},calls=[],pending=[];let fail=seed.failList;
     const original=window.__client.functions.invoke;
     window.__client.functions.invoke=async(name,args)=>{
       if(name!=='get-student-history')return original(name,args);
       const body=args?.body??{};calls.push(JSON.parse(JSON.stringify(body)));
       if(body.action==='list'&&fail){fail=false;return{data:null,error:Object.assign(new Error('private diagnostic must not escape'),{context:{status:503}})};}
       let data;
       if(body.action==='list')data={version:'${version}',readOnly:true,...(seed.pages[Math.floor((body.payload?.offset??0)/25)]??{items:[],hasMore:false,nextOffset:null})};
       else if(body.action==='detail'){
         const row=seed.pages.flatMap(p=>p.items).find(i=>i.id===body.payload?.id&&i.kind===body.payload?.kind);
         const item=seed.detailOverride??(row?.kind==='writing'?{...row,
           responseText:'Իմ պահպանված պատասխանը <img src=x onerror="window.__historyInjected=true">',
           reviews:[{version:1,decision:'assessed',scores:{raw_criterion_canary:999},feedback:'Հրապարակված արձագանք <script>window.__historyInjected=true</script>',createdAt:'2026-11-12T10:00:00Z'}]}:row);
         data={version:'${version}',readOnly:true,item};
       }else throw Error('Unreviewed history action');
       if(body.action==='list'&&seed.holdList||body.action==='detail'&&seed.holdDetail)return new Promise(resolve=>pending.push(()=>resolve({data})));
       return{data};
     };
     window.__historyFixture={calls,pending,release(){pending.splice(0).forEach(fn=>fn());},failNext(){fail=true;}};
    }`);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/supabase-browser.bundle.mjs') return route.fulfill({contentType: 'text/javascript', body: 'export const createClient=()=>window.__client;'});
    if (url.pathname === '/config.js') return route.fulfill({contentType: 'text/javascript', body: 'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
    if (url.origin !== origin || url.pathname.includes('..')) return route.abort();
    try {
      return route.fulfill({body: await readFile(new URL('../../web' + url.pathname, import.meta.url)),
        contentType: url.pathname.endsWith('.html') ? 'text/html' : /\.(js|mjs)$/.test(url.pathname) ? 'text/javascript'
          : url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.ttf') ? 'font/ttf' : 'image/svg+xml'});
    } catch { return route.fulfill({status: 404, body: 'Not found'}); }
  });
  const params = new URLSearchParams(course ? {enrollment: id(6), release: id(7), unit: id(8), tab} : {view: 'work'});
  await page.goto(origin + (course ? '/course.html?' : '/index.html?') + params);
  await page.locator(course ? '#coursePreviousHistory [data-history-archive]' : '#studentHistoryArchive [data-testid=all-results]').waitFor({state: 'attached'});
  await page.evaluate(() => document.fonts.ready);
  return {page, errors, course, archive: page.locator(course ? '#coursePreviousHistory' : '#studentHistoryArchive'),
    calls: () => page.evaluate(() => window.__historyFixture.calls)};
}
// My work opens every result with one tap; without an active class the list has its own fold.
async function openFold(f) {
  if (f.course) {
    const fold = f.page.locator('summary#courseHistoryTitle'); if (await fold.count()) await fold.click();
    await f.page.getByTestId('past-work-versions').click(); return;
  }
  const fold = f.page.getByTestId('work-past');
  await (await fold.count() ? fold.locator(':scope > summary') : f.archive.locator('[data-history-archive] > summary')).click();
}
async function openArchive(f) {
  await openFold(f);
  await expect(f.archive.locator('[data-history-key]').first()).toBeVisible();
}
async function noWrites(page) {
  assert.equal(await page.evaluate(() => window.__homeFixture.calls.some(call =>
    ['start-learning-session', 'submit-answer', 'submit-mastery-answer'].includes(call.name)
    || ['save', 'submit', 'review', 'publish'].includes(call.body?.action))), false);
  assert.equal(await page.evaluate(() => window.__historyFixture.calls.some(call => !['list', 'detail'].includes(call.action))), false);
}
async function capture(page, name) {
  if (!process.env.STUDENT_HISTORY_SCREENSHOTS_DIR) return;
  const directory = path.resolve(process.env.STUDENT_HISTORY_SCREENSHOTS_DIR);
  await mkdir(directory, {recursive: true});
  await page.evaluate(async () => {
    document.activeElement?.blur();
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'Full-page captures start at the document origin');
  await page.screenshot({path: path.join(directory, name + '.png'), fullPage: true});
}

test('global My-work archive survives zero active contexts and stays lazy at phone/desktop and 200% text', async t => {
  for (const width of [390, 1280]) {
    const f = await fixture(t, {width, empty: true});
    assert.deepEqual(await f.calls(), []);
    await expect(f.page.locator('#multiSubjectHome')).toContainText('Հասանելի դասընթացներ դեռ չկան');
    await openArchive(f);
    assert.deepEqual(await f.calls(), [{action: 'list', payload: {offset: 0}}]);
    await expect(f.archive).toContainText('Ծրագրի սկզբնական տարբերակ');
    await expect(f.archive).toContainText('7.5/10');
    assert.doesNotMatch(await f.archive.innerText(), /76000000|80%/);
    for (const scale of [100, 200]) {
      await f.page.evaluate(async scale => { document.documentElement.style.fontSize = scale + '%'; await document.fonts.ready; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${width}/${scale}`);
      await expect(f.archive.locator('[data-history-key]').first()).toBeVisible();
      await capture(f.page, `my-work-zero-context-${width}-${scale}`);
    }
    assert.deepEqual(await f.calls(), [{action: 'list', payload: {offset: 0}}]);
    await noWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('course archive uses the exact original enrollment/unit filter and never selects the retired release for learning', async t => {
  for (const {width, tab} of [{width: 390, tab: 'course'}, {width: 390, tab: 'assessment'},
    {width: 390, tab: 'progress'}, {width: 1280, tab: 'progress'}]) {
    const f = await fixture(t, {course: true, width, tab, items: [sessionItem(), writingItem()]}), originalUrl = f.page.url();
    assert.deepEqual(await f.calls(), []);
    await openArchive(f);
    assert.deepEqual(await f.calls(), [{action: 'list', payload: {offset: 0, enrollmentId: id(6), unitId: id(8)}}]);
    assert.equal(f.page.url(), originalUrl);
    await expect(f.page.locator('#courseTitle')).toContainText('Ես աշխարհում');
    assert.equal(await f.archive.locator('a[href*="action="]').count(), 0);
    assert.equal(await f.archive.getByRole('button', {name: /Սկսել|Շարունակել|Պատասխանել/}).count(), 0);
    for (const scale of [100, 200]) {
      await f.page.evaluate(async scale => { document.documentElement.style.fontSize = scale + '%'; await document.fonts.ready; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      if (tab === 'progress') await capture(f.page, `course-archive-${width}-${scale}`);
    }
    await noWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('saved v2 score and total-based groups retain the original assessed scales rather than raw aggregate', async t => {
  const item = sessionItem();
  item.result = {status: 'available', correct: 12, answered: 16, planned: 16, percent: 75, outcome: 'passed',
    reporting: {schemaVersion: 'haiedu-assessment-result-v2', passed: true,
      overallScore: {correct: 12, answered: 16, percent: 75}, score: {correct: 8, answered: 10, percent: 80},
      groups: [{label: 'Պահպանված պարտադիր խումբ', correct: 8, total: 10, percent: 80, determinesPass: true},
        {label: 'Պահպանված լրացուցիչ խումբ', correct: 4, total: 6, percent: 67, determinesPass: false}]}};
  for (const width of [390, 1280]) {
    const f = await fixture(t, {width, items: [item]}); await openArchive(f);
    await expect(f.archive).toContainText('8/10'); await expect(f.archive).toContainText('80%');
    await expect(f.archive).toContainText('Պահպանված լրացուցիչ խումբ');
    await expect(f.archive).toContainText('4/6'); await expect(f.archive).toContainText('67%');
    assert.doesNotMatch(await f.archive.innerText(), /12\/16|75%/);
    for (const scale of [100, 200]) {
      await f.page.evaluate(async scale => { document.documentElement.style.fontSize = scale + '%'; await document.fonts.ready; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await capture(f.page, `my-work-v2-${width}-${scale}`);
    }
    await noWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('session detail preserves saved point score and original policy without replaying an assessment', async t => {
  const f = await fixture(t, {items: [sessionItem()]}); await openArchive(f);
  assert.equal((await f.calls()).length, 1);
  const detail = f.archive.locator('[data-history-detail]').first();
  await detail.locator('summary').click();
  await expect(detail.locator('xpath=..')).toContainText('7.5/10');
  await expect(detail.locator('xpath=..')).toContainText('75%');
  await expect(detail.locator('[data-history-detail-body]')).toContainText('70%');
  assert.deepEqual((await f.calls())[1], {action: 'detail', payload: {kind: 'session', id: id(501)}});
  assert.doesNotMatch(await detail.innerText(), /76000000|80%|answerKey|stimulus/);
  await detail.locator('summary').click(); await detail.locator('summary').click();
  assert.equal((await f.calls()).filter(call => call.action === 'detail').length, 1);
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('submitted writing opens escaped own response and published feedback without raw criterion codes or a total', async t => {
  const f = await fixture(t, {items: [writingItem()]}); await openArchive(f);
  const detail = f.archive.locator('[data-history-detail]').first(); await detail.locator('summary').click();
  const body = detail.locator('[data-history-detail-body]');
  await expect(body).toContainText('Իմ պահպանված պատասխանը <img');
  await expect(body).toContainText('Հրապարակված արձագանք <script>');
  await expect(body).toContainText('Դասարանն ու ուսումնական տարին նշված են ըստ պահպանված աշխատանքի։');
  await expect(f.archive).toContainText('Նախորդ գրավոր աշխատանք');
  await expect(f.archive).toContainText('Առաջադրանքի տարբերակ 2');
  await expect(f.archive).toContainText('Ներկայացում 3');
  await expect(f.archive).toContainText('Ներկայացված գրավոր աշխատանք');
  assert.doesNotMatch(await f.archive.innerText(), /Արդյունքի տվյալները հասանելի չեն/);
  assert.equal(await body.locator('img,script,iframe,input,textarea').count(), 0);
  assert.equal(await f.page.evaluate(() => Boolean(window.__historyInjected)), false);
  assert.doesNotMatch(await body.innerText(), /76000000|raw_criterion_canary|999|ընդհանուր գնահատական/);
  assert.deepEqual((await f.calls())[1], {action: 'detail', payload: {kind: 'writing', id: id(601)}});
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('legacy history with unavailable origin never borrows the selected curriculum version or context', async t => {
  const f = await fixture(t, {items: [legacyItem()]}); await openArchive(f);
  await expect(f.archive).toContainText('Պահպանված հին աշխատանք');
  assert.match(await f.archive.innerText(), /Դասընթացը նշված չէ|հասանելի չ(?:է|են)|չեն պահպանվել|բացակայում|հայտնի չէ/);
  assert.doesNotMatch(await f.archive.innerText(), /Ծրագրի սկզբնական տարբերակ|Թողարկում 1|Տարբերակ 1|Ես աշխարհում|76000000/);
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('legacy history without a saved date shows date unavailable without inventing a timestamp or version', async t => {
  const item = legacyItem(); item.occurredAt = null;
  const f = await fixture(t, {items: [item]}); await openArchive(f);
  await expect(f.archive).toContainText('Պահպանված հին աշխատանք');
  await expect(f.archive).toContainText('Ամսաթիվը հասանելի չէ');
  assert.equal(await f.archive.locator('[data-history-key] time').count(), 0);
  assert.doesNotMatch(await f.archive.innerText(), /Ծրագրի սկզբնական տարբերակ|Թողարկում 1|Տարբերակ 1|Ես աշխարհում|1970|76000000/);
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('list failures retry safely and pagination appends once without losing earlier results', async t => {
  const first = Array.from({length: 25}, (_, index) => sessionItem(501 + index, `Սկզբնական աշխատանք ${index + 1}`));
  const f = await fixture(t, {width: 1280, failList: true, pages: [
    {items: first, hasMore: true, nextOffset: 25}, {items: [writingItem()], hasMore: false, nextOffset: null},
  ]});
  await openFold(f);
  await expect(f.archive.locator('[data-history-retry]')).toBeVisible();
  assert.doesNotMatch(await f.archive.innerText(), /private diagnostic/);
  await f.archive.locator('[data-history-retry]').click();
  await expect(f.archive.locator('[data-history-key]')).toHaveCount(25);
  await f.archive.locator('[data-history-more]').click();
  await expect(f.archive.locator('[data-history-key]')).toHaveCount(26);
  await expect(f.archive).toContainText('Սկզբնական աշխատանք 1'); await expect(f.archive).toContainText('Նախորդ գրավոր աշխատանք');
  assert.deepEqual((await f.calls()).filter(call => call.action === 'list').map(call => call.payload.offset), [0, 0, 25]);
  await expect(f.archive.locator('[data-history-more]')).toBeHidden();
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('a held global archive response cannot reappear after account switch', async t => {
  const f = await fixture(t, {empty: true, holdList: true, items: [sessionItem(501, 'OLD ACCOUNT PRIVATE HISTORY')]});
  await openFold(f);
  await expect.poll(async () => (await f.calls()).length).toBe(1);
  await f.page.evaluate(() => window.__homeFixture.switchAccount());
  await f.page.waitForFunction(() => document.querySelector('#multiSubjectHome')?.textContent.includes('Մաթեմատիկա'));
  await f.page.evaluate(() => window.__historyFixture.release());
  await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.doesNotMatch(await f.page.locator('#multiSubjectHome').innerText(), /OLD ACCOUNT PRIVATE HISTORY/);
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('pagination does not invalidate an already pending detail or leave it stuck loading', async t => {
  const first = Array.from({length: 25}, (_, index) => sessionItem(501 + index, `Սկզբնական աշխատանք ${index + 1}`));
  const f = await fixture(t, {width: 1280, holdDetail: true, pages: [
    {items: first, hasMore: true, nextOffset: 25}, {items: [writingItem()], hasMore: false, nextOffset: null},
  ]});
  await openArchive(f);
  const detail = f.archive.locator('[data-history-detail]').first();
  await detail.locator('summary').click();
  await expect.poll(async () => (await f.calls()).filter(call => call.action === 'detail').length).toBe(1);
  await f.archive.locator('[data-history-more]').click();
  await expect(f.archive.locator('[data-history-key]')).toHaveCount(26);
  await f.page.evaluate(() => window.__historyFixture.release());
  await expect(detail.locator('[data-history-detail-body]')).toContainText('70%');
  assert.doesNotMatch(await detail.locator('[data-history-detail-body]').innerText(), /բեռնվում է/);
  await detail.locator('summary').click(); await detail.locator('summary').click();
  assert.equal((await f.calls()).filter(call => call.action === 'detail').length, 1);
  assert.deepEqual((await f.calls()).filter(call => call.action === 'list').map(call => call.payload.offset), [0, 25]);
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('a held detail response cannot populate another unit after current-page navigation', async t => {
  const f = await fixture(t, {course: true, holdDetail: true, items: [writingItem()],
    detailOverride: {...writingItem(), responseText: 'OLD UNIT PRIVATE RESPONSE', reviews: []}});
  await openArchive(f); await f.archive.locator('[data-history-detail] summary').first().click();
  await expect.poll(async () => (await f.calls()).filter(call => call.action === 'detail').length).toBe(1);
  await f.page.evaluate(unit => {
    const url = new URL(location.href); url.searchParams.set('unit', unit);
    history.pushState({}, '', url); window.dispatchEvent(new PopStateEvent('popstate'));
  }, id(10));
  await expect(f.page.locator('#courseTitle')).toContainText('Երաժշտությունը');
  await f.page.evaluate(() => window.__historyFixture.release());
  await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.doesNotMatch(await f.page.locator('#courseContent').innerText(), /OLD UNIT PRIVATE RESPONSE/);
  assert.equal(new URL(f.page.url()).searchParams.get('unit'), id(10));
  await noWrites(f.page); assert.deepEqual(f.errors, []);
});

test('My work shows every result with one tap, under its school year, and narrows by year and subject', async t => {
  const labelled = (n, yearLabel, gradeLabel, subjectId, subjectName, change = {}) => {
    const item = {...sessionItem(n), ...change}; item.context = {...item.context, yearLabel, gradeLabel, subjectId, subjectName}; return item;
  };
  const practice = {title: 'Վարժանք', mode: 'practice', result: {status: 'available', correct: 6, answered: 8, planned: 8, percent: 75, outcome: null, reporting: null}};
  const items = [labelled(501, '2026–2027', '7-րդ դասարան', id(301), 'Հանրահաշիվ', practice),
    labelled(502, '2026–2027', '7-րդ դասարան', id(302), 'Ֆիզիկա'), labelled(503, '2025–2026', '6-րդ դասարան', id(303), 'Մաթեմատիկա'), legacyItem()];
  const choices = {years: ['2026–2027', '2025–2026'], subjects: [{id: id(301), name: 'Հանրահաշիվ'}, {id: id(302), name: 'Ֆիզիկա'}, {id: id(303), name: 'Մաթեմատիկա'}]};
  for (const width of [390, 1280]) {
    const f = await fixture(t, {width, pages: [{items, hasMore: false, nextOffset: null, choices}]});
    assert.deepEqual(await f.calls(), [], 'Nothing is read before the pupil opens the list');
    await f.page.getByText('Իմ բոլոր արդյունքները', {exact: true}).click();
    await expect(f.archive.getByRole('heading', {level: 3})).toHaveText(['2026–2027 · 7-րդ դասարան', '2025–2026 · 6-րդ դասարան', 'Ուսումնական տարին նշված չէ']);
    await expect(f.archive.locator('[data-history-key]').first()).toContainText('Հանրահաշիվ · Վարժանք');
    await expect(f.archive.locator('[data-history-key]').first()).toContainText('6/8 · 75%');
    await expect(f.archive.locator('[data-history-key]').nth(1)).toContainText('Հանձնված է · 75%');
    for (const scale of [100, 200]) {
      await f.page.evaluate(scale => { document.documentElement.style.fontSize = scale + '%'; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await capture(f.page, `all-results-${width}-${scale}`);
    }
    await f.page.getByLabel('Ուսումնական տարի').selectOption('2025–2026');
    await expect.poll(async () => (await f.calls()).length).toBe(2);
    await f.page.getByLabel('Առարկա').selectOption(id(303));
    await expect.poll(async () => (await f.calls()).at(-1).payload).toEqual({offset: 0, yearLabel: '2025–2026', subjectId: id(303)});
    await expect(f.page.getByLabel('Ուսումնական տարի')).toHaveValue('2025–2026');
    await expect(f.archive.locator('[data-history-key]')).toHaveCount(items.length);
    await noWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('My work still lists results from a service that sends no years or choices, without empty filters', async t => {
  const f = await fixture(t); await openArchive(f);
  await expect(f.archive.locator('[data-history-key]')).toHaveCount(3);
  await expect(f.archive.locator('select:visible')).toHaveCount(0);
  await expect(f.archive.getByRole('heading', {level: 3})).toHaveCount(0);
});
