// Native Chromium UI checks with explicit synthetic Auth/read-service doubles.
// No hosted endpoints, real accounts, or real learning/storage writes are used.
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium, expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';

const origin = 'https://curriculum-work.test';
const id = n => `76000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const version = 'curriculum-work-v1';
const scope = (extra = {}) => ({status: 'exact', bindingBasis: 'session_snapshot',
  enrollmentId: id(6), schoolId: id(101), academicYearId: id(102), classId: id(103),
  subjectProgramId: id(9), curriculumReleaseId: id(7), releaseLabel: 'Ծրագրի սկզբնական տարբերակ',
  releaseNumber: 1, unitId: id(8), unitCode: 'SYNTHETIC-UNIT', unitTitle: 'Սկզբնական բաժին', ...extra});
const sessionItem = (extra = {}) => ({kind: 'session', id: id(501), state: 'active', mode: 'practice',
  title: 'Պահպանված վարժանք', occurredAt: '2026-11-10T08:30:00Z', revision: null, fingerprint: 'a'.repeat(64),
  context: scope(), progress: {answered: 3, planned: 8, savedDraftCount: 1, wordCount: null},
  canContinue: true, continueReason: null, hold: null, ...extra});
const blockedSession = () => sessionItem({id: id(502), title: 'Նախորդ ծրագրի չավարտված վարժանք',
  fingerprint: 'b'.repeat(64), context: scope({curriculumReleaseId: id(96)}),
  canContinue: false, continueReason: 'source_context_unavailable'});
const writingItem = (extra = {}) => ({kind: 'writing', id: id(601), state: 'draft', mode: 'writing',
  title: 'Պահպանված գրավոր սևագիր', occurredAt: '2026-11-11T09:45:00Z', revision: 2, fingerprint: 'c'.repeat(64),
  context: scope({bindingBasis: 'saved_work_context', curriculumReleaseId: id(96)}),
  progress: {answered: null, planned: null, savedDraftCount: 0, wordCount: 9},
  canContinue: false, continueReason: 'source_context_unavailable', hold: null, ...extra});
const pendingReview = () => writingItem({id: id(602), title: 'Ստուգման սպասող գրավոր աշխատանք', state: 'submitted',
  fingerprint: 'd'.repeat(64), continueReason: 'pending_review'});
const legacyItem = () => sessionItem({id: id(503), title: 'Պահպանված հին վարժանք', revision: null,
  fingerprint: 'f'.repeat(64), canContinue: false, continueReason: 'unsupported_legacy',
  context: scope({status: 'unavailable', bindingBasis: 'unavailable', enrollmentId: null, schoolId: null,
    academicYearId: null, classId: null, subjectProgramId: null, curriculumReleaseId: null,
    releaseLabel: null, releaseNumber: null, unitId: null, unitCode: null, unitTitle: null})});
const listReply = (items, more = false, nextOffset = null) => ({version, readOnly: true, items, hasMore: more, nextOffset});
const detailReply = item => ({version, readOnly: true, item});
const detailsFor = items => Object.fromEntries(items.map(item => [item.id, detailReply(item.kind === 'writing'
  ? {...item, draftText: 'Իմ չներկայացված սևագիրը <img src=x onerror="window.__cwInjected=true">'}
  : {...item, responseDrafts: [{sessionItemId: id(701), revision: 3,
    response: {schemaVersion: 'haiedu-typed-fields-v1', fields: {
      private_field_key_canary: 'Իմ պահպանված պատասխանը <img src=x onerror="window.__cwInjected=true">'}}}]})]));
let browser;
before(async () => { browser = await chromium.launch({headless: true,
  ...(process.env.WRITING_QA_CHROMIUM ? {executablePath: process.env.WRITING_QA_CHROMIUM} : {})}); });
after(async () => { await browser?.close(); });

async function routeSource(page, documentBody = null) {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.includes('..')) return route.abort();
    if (url.pathname === '/fixture.html' && documentBody !== null) return route.fulfill({contentType: 'text/html', body: documentBody});
    if (url.pathname === '/supabase-browser.bundle.mjs') return route.fulfill({contentType: 'text/javascript',
      body: 'export const createClient=()=>window.__client;'});
    if (url.pathname === '/config.js') return route.fulfill({contentType: 'text/javascript',
      body: 'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
    try {
      return route.fulfill({body: await readFile(new URL('../../web' + url.pathname, import.meta.url)),
        contentType: url.pathname.endsWith('.html') ? 'text/html' : /\.(js|mjs)$/.test(url.pathname) ? 'text/javascript'
          : url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.ttf') ? 'font/ttf' : 'image/svg+xml'});
    } catch { return route.fulfill({status: 404, body: 'Not found'}); }
  });
}

async function fixture(t, {width = 390, surface = 'work', tab = 'course', empty = false,
  responses = {}, pages = null, details = {}, holdActions = []} = {}) {
  const context = await browser.newContext({viewport: {width, height: 900}});
  t.after(() => context.close());
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  const seed = {responses, pages, details, holdActions};
  await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})(${JSON.stringify({active: false, ...(empty ? {contexts: []} : {})})});
    {const seed=${JSON.stringify(seed)},calls=[],pending=[],holds=new Set(seed.holdActions);
     const original=window.__client.functions.invoke;
     window.__client.functions.invoke=async(name,args)=>{
       if(name==='manage-written-work'&&args?.body?.action==='open'&&seed.responses.writing_open){window.__homeFixture.calls.push({name,body:args.body});return{data:seed.responses.writing_open};}
       if(name==='get-mastery-check-status'){window.__homeFixture.calls.push({name,body:args?.body});return{data:{error:'service_unavailable'}};}
       if(name!=='manage-curriculum-work')return original(name,args);
       const body=args?.body??{};calls.push(JSON.parse(JSON.stringify(body)));
       const data=body.action==='list'&&seed.pages?seed.pages[Math.floor((body.payload?.offset??0)/25)]
         :body.action==='detail'?seed.details[body.payload?.id]??seed.responses.detail:seed.responses[body.action];
       if(!data)throw Error('Unreviewed curriculum-work fixture action '+body.action);
       const reply=data.__transportError?{data:null,error:Object.assign(new Error('private diagnostic must stay hidden'),{context:{status:503}})}:{data};
       if(holds.delete(body.action))return new Promise(resolve=>pending.push({action:body.action,resolve:()=>resolve(reply)}));
       return reply;
     };
     window.__cwFixture={calls,pending,
       holdNext(action){holds.add(action);},
       release(action){for(let i=pending.length-1;i>=0;i--)if(!action||pending[i].action===action){pending.splice(i,1)[0].resolve();}},
       set(action,data){seed.responses[action]=data;},
       detail(id,data){seed.details[id]=data;}
     };
     window.addEventListener('beforeunload',()=>sessionStorage.setItem('__cwNavigationReceipt',JSON.stringify({calls,other:window.__homeFixture.calls})));
    }`);
  let documentBody = null;
  if (surface === 'module') documentBody = `<link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/student-shell.css"><main id="fixtureRoot"></main><script type="module">
    import {mountCurriculumWork} from '/curriculum-work.mjs';
    window.__cwActor='${id(90)}';window.__cwGeneration=0;
    window.__cwRemount=(filter)=>{window.__cwDispose?.dispose();const epoch=++window.__cwGeneration;
      window.__cwDispose=mountCurriculumWork({root:document.getElementById('fixtureRoot'),client:window.__client,actorId:window.__cwActor,filter,isCurrent:()=>epoch===window.__cwGeneration});};
    window.__cwRemount();</script>`;
  if (surface === 'player') documentBody = `<main id="fixtureRoot"></main><script type="module">
    import {mountLearningPlayer} from '/learning-player.mjs';
    window.__playerDispose=mountLearningPlayer({root:document.getElementById('fixtureRoot'),supabase:window.__client,
      context:${JSON.stringify(scope())},mode:'practice',expectedSessionId:'${id(501)}',isCurrent:()=>true,onComplete:()=>{throw Error('Unexpected completion');}});
    window.__playerMounted=true;</script>`;
  if (surface === 'writer') documentBody = `<main id="fixtureRoot"></main><script type="module">
    import {mountWrittenWork} from '/written-work.mjs';
    window.__writerDispose=mountWrittenWork({root:document.getElementById('fixtureRoot'),supabase:window.__client,
      context:${JSON.stringify(scope())},actorId:'${id(90)}',initialTaskId:'${id(400)}',expectedWork:{id:'${id(601)}',revision:2},isCurrent:()=>true});
    window.__writerMounted=true;</script>`;
  await routeSource(page, documentBody);
  const params = new URLSearchParams(surface === 'course' ? {enrollment: id(6), release: id(7), unit: id(8), tab} : {view: 'work'});
  await page.goto(origin + (['module', 'player', 'writer'].includes(surface) ? '/fixture.html' : surface === 'course' ? '/course.html?' + params : '/index.html?' + params));
  if (surface === 'player') await page.waitForFunction(() => window.__playerMounted);
  else if (surface === 'writer') await page.locator('[data-writing-form], [data-writing-message].written-error').waitFor();
  else {
    await page.locator('[data-curriculum-work]').waitFor({state: 'attached'});
    // My work folds earlier work once the student has a course.
    const past = page.getByTestId('work-past');
    if (surface !== 'course' && await past.count()) await past.locator(':scope > summary').click();
  }
  return {page, errors, archive: page.locator('[data-curriculum-work]'),
    calls: () => page.evaluate(() => window.__cwFixture.calls)};
}

async function openList(f) {
  const chosen = f.page.getByTestId('past-work-unfinished');
  if (await chosen.count()) {
    const fold = f.page.locator('summary#courseHistoryTitle'); if (await fold.count()) await fold.click();
    await chosen.click();
  } else await f.archive.locator(':scope > summary').click();
  await f.archive.locator('[data-cw-list]').waitFor();
}

async function openDetail(f, key) {
  const row = key ? f.archive.locator(`[data-cw-key="${key}"]`) : f.archive.locator('[data-cw-key]').first();
  await row.locator('[data-cw-detail] > summary').click();
  return row;
}

async function noLearningWrites(page) {
  const calls = await page.evaluate(() => window.__homeFixture.calls);
  assert.equal(calls.some(call => ['start-learning-session', 'get-session-item', 'submit-answer', 'submit-mastery-answer'].includes(call.name)
    || ['save', 'submit', 'review', 'publish', 'save_draft', 'upload', 'delete'].includes(call.body?.action)), false);
}

async function capture(page, name) {
  if (!process.env.CURRICULUM_WORK_SCREENSHOTS_DIR) return;
  const directory = path.resolve(process.env.CURRICULUM_WORK_SCREENSHOTS_DIR);
  await mkdir(directory, {recursive: true});
  await page.evaluate(async () => {
    document.activeElement?.blur();
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  await page.screenshot({path: path.join(directory, name + '.png'), fullPage: true});
}

test('global unfinished work remains available without active contexts and reads only on opening at phone/desktop/200%', async t => {
  for (const width of [390, 1280]) {
    const items = [blockedSession(), pendingReview(), legacyItem()];
    const f = await fixture(t, {width, empty: true, responses: {list: listReply(items)}, details: detailsFor(items)});
    assert.deepEqual(await f.calls(), []);
    await expect(f.page.locator('#multiSubjectHome')).toContainText('Հասանելի դասընթացներ դեռ չկան');
    await expect(f.page.locator('#studentCurriculumWork')).toContainText('Չավարտված աշխատանքներ');
    await openList(f); await expect(f.archive.locator('[data-cw-key]')).toHaveCount(3);
    assert.deepEqual(await f.calls(), [{action: 'list', payload: {offset: 0}}]);
    await expect(f.archive.locator(`[data-cw-key="session:${id(503)}"]`)).toContainText('Սկզբնական ծրագրի տվյալները հասանելի չեն');
    assert.doesNotMatch(await f.archive.locator(`[data-cw-key="session:${id(503)}"]`).innerText(), /Ծրագրի տարբերակ/);
    for (const scale of [100, 200]) {
      await f.page.evaluate(scale => { document.documentElement.style.fontSize = scale + '%'; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await capture(f.page, `my-work-zero-context-${width}-${scale}`);
    }
    assert.equal(await f.archive.locator('[data-cw-resume]').count(), 0);
    const pending = await openDetail(f, 'writing:' + id(602));
    await expect(pending.locator('[data-cw-detail-body]')).toContainText('Սպասեք ուսուցչի ստուգմանը');
    assert.equal(await pending.locator('[data-cw-reason], [data-cw-resume]').count(), 0);
    await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('course unfinished work uses the exact enrollment/unit filter on all three tabs without changing the selected release', async t => {
  for (const {width, tab} of [{width: 390, tab: 'course'}, {width: 1280, tab: 'course'},
    {width: 390, tab: 'assessment'}, {width: 390, tab: 'progress'}]) {
    const items = [sessionItem(), blockedSession()];
    const f = await fixture(t, {width, surface: 'course', tab, responses: {list: listReply(items)}, details: detailsFor(items)});
    const originalUrl = f.page.url();
    assert.deepEqual(await f.calls(), []);
    await expect(f.page.getByTestId('past-work-unfinished')).toHaveText('Չավարտված');
    await openList(f); await expect(f.archive.locator('[data-cw-key]')).toHaveCount(2);
    assert.deepEqual(await f.calls(), [{action: 'list', payload: {offset: 0, enrollmentId: id(6), unitId: id(8)}}]);
    assert.equal(f.page.url(), originalUrl);
    if (tab === 'course') for (const scale of [100, 200]) {
      await f.page.evaluate(scale => { document.documentElement.style.fontSize = scale + '%'; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await capture(f.page, `course-unfinished-${width}-${scale}`);
    }
    await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('blocked own writing draft stays visible as escaped read-only text without editor or submit controls', async t => {
  for (const width of [390, 1280]) {
    const item = writingItem(), f = await fixture(t, {width, empty: true,
      responses: {list: listReply([item])}, details: detailsFor([item])});
    await openList(f); const row = await openDetail(f);
    await expect(row.locator('[data-cw-detail-body]')).toContainText('Իմ չներկայացված սևագիրը <img');
    assert.equal(await row.locator('[data-cw-detail-body] img, [data-writing-text], [data-writing-submit], [data-cw-resume]').count(), 0);
    assert.equal(await f.page.evaluate(() => window.__cwInjected), undefined);
    for (const scale of [100, 200]) {
      await f.page.evaluate(scale => { document.documentElement.style.fontSize = scale + '%'; }, scale);
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await capture(f.page, `readonly-writing-draft-${width}-${scale}`);
    }
    assert.deepEqual((await f.calls()).map(call => call.action), ['list', 'detail']);
    await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('an observational hold requires a reason and freezes the same request/snapshot for unknown-outcome retry without enabling learning', async t => {
  const item = writingItem(), hold = {id: id(801), disposition: 'held_unchanged', reason: 'Պահպանել սկզբնական սևագիրը մինչև ծրագրի համապատասխանության որոշումը։',
    recordedAt: '2026-12-07T10:00:00Z', fingerprint: item.fingerprint, revision: item.revision, isStale: false};
  const f = await fixture(t, {surface: 'module', responses: {list: listReply([item]), record_hold: {__transportError: true}}, details: detailsFor([item])});
  await openList(f); const row = await openDetail(f); await row.locator('[data-cw-reason]').waitFor();
  await row.locator('[data-cw-record-hold]').click();
  assert.equal((await f.calls()).some(call => call.action === 'record_hold'), false);
  await row.locator('[data-cw-reason]').fill(hold.reason);
  await row.locator('[data-cw-record-hold]').click();
  await row.locator('[data-cw-hold-retry]').waitFor();
  const original = (await f.calls()).find(call => call.action === 'record_hold');
  assert.deepEqual({...original.payload, requestId: null}, {kind: 'writing', id: item.id,
    expectedFingerprint: item.fingerprint, expectedRevision: item.revision, reason: hold.reason, requestId: null});
  assert.match(original.payload.requestId, /^[0-9a-f]{8}-[0-9a-f-]{27}$/i);
  assert.equal(await row.locator('[data-cw-reason]').isEditable(), false);
  await f.page.evaluate(reply => window.__cwFixture.set('record_hold', reply), {version, readOnly: false, observational: true,
    learningChanged: false, blockersCleared: false, hold, item: {...item, hold}, idempotent: true});
  await row.locator('[data-cw-hold-retry]').click();
  await expect.poll(async () => (await f.calls()).filter(call => call.action === 'record_hold').length).toBe(2);
  const mutations = (await f.calls()).filter(call => call.action === 'record_hold');
  assert.deepEqual(mutations[1], mutations[0]);
  await expect(row.locator('[data-cw-detail-body]')).toContainText(hold.reason);
  assert.equal(await row.locator('[data-cw-resume], [data-writing-submit]').count(), 0);
  await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
});

test('a stale observational hold remains stale and a new explicit hold binds the refreshed fingerprint/revision', async t => {
  const old = writingItem(), hold = {id: id(802), disposition: 'held_unchanged', reason: 'Նախորդ պահպանման դիտարկումը։',
    recordedAt: '2026-12-06T09:00:00Z', fingerprint: old.fingerprint, revision: old.revision, isStale: true};
  const item = {...old, revision: 3, fingerprint: 'e'.repeat(64), hold}, reason = 'Գրանցել այժմ ցուցադրված սևագրի պահպանումը։';
  const nextHold = {...hold, id: id(803), reason, fingerprint: item.fingerprint, revision: item.revision, isStale: false};
  const f = await fixture(t, {surface: 'module', responses: {list: listReply([item]), record_hold: {version, readOnly: false,
    observational: true, learningChanged: false, blockersCleared: false, hold: nextHold, item: {...item, hold: nextHold}, idempotent: false}}, details: detailsFor([item])});
  await openList(f); const row = await openDetail(f); await row.locator('[data-cw-reason]').waitFor();
  await expect(row.locator('[data-cw-detail-body]')).toContainText(hold.reason);
  assert.equal((await f.calls()).some(call => call.action === 'record_hold'), false);
  await row.locator('[data-cw-reason]').fill(reason); await row.locator('[data-cw-record-hold]').click();
  await expect.poll(async () => (await f.calls()).filter(call => call.action === 'record_hold').length).toBe(1);
  const call = (await f.calls()).find(call => call.action === 'record_hold');
  assert.equal(call.payload.expectedFingerprint, item.fingerprint); assert.equal(call.payload.expectedRevision, 3);
  assert.equal(await row.locator('[data-cw-resume]').count(), 0);
  await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
});

test('an unknown hold replay may return a now-completed item and preserves the stale observational receipt without reopening work', async t => {
  const item = blockedSession(), reason = 'Սկզբնական աշխատանքի պահպանման մասին դիտարկում։';
  const hold = {id: id(804), disposition: 'held_unchanged', reason, recordedAt: '2026-12-07T10:30:00Z',
    fingerprint: item.fingerprint, revision: null, isStale: true};
  const closed = {...item, state: 'completed', fingerprint: 'e'.repeat(64), canContinue: false, hold};
  const f = await fixture(t, {surface: 'module', responses: {list: listReply([item]), record_hold: {__transportError: true}}, details: detailsFor([item])});
  await openList(f); const row = await openDetail(f); await row.locator('[data-cw-reason]').waitFor();
  await row.locator('[data-cw-reason]').fill(reason); await row.locator('[data-cw-record-hold]').click();
  await row.locator('[data-cw-hold-retry]').waitFor();
  await f.page.evaluate(reply => window.__cwFixture.set('record_hold', reply), {version, readOnly: false,
    observational: true, learningChanged: false, blockersCleared: false, hold, item: closed, idempotent: true});
  await row.locator('[data-cw-hold-retry]').click();
  await expect(row.locator('[data-cw-hold]')).toContainText('Այդ գրառումից հետո աշխատանքի վիճակը փոխվել է');
  await expect(row).toContainText('Ավարտված է');
  assert.equal(await row.locator('[data-cw-reason], [data-cw-record-hold], [data-cw-resume]').count(), 0);
  const calls = (await f.calls()).filter(call => call.action === 'record_hold');
  assert.equal(calls.length, 2); assert.deepEqual(calls[1], calls[0]);
  await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
});

test('pagination preserves a pending original detail and does not reread it after collapse/reopen', async t => {
  const items = Array.from({length: 25}, (_, n) => sessionItem({id: id(1000 + n), title: `Պահպանված վարժանք ${n + 1}`}));
  const last = blockedSession();
  const f = await fixture(t, {surface: 'module', pages: [listReply(items, true, 25), listReply([last])],
    details: detailsFor(items), holdActions: ['detail']});
  await openList(f); await expect(f.archive.locator('[data-cw-key]')).toHaveCount(25);
  const row = await openDetail(f, 'session:' + items[0].id);
  await expect.poll(() => f.page.evaluate(() => window.__cwFixture.pending.length)).toBe(1);
  await f.archive.locator('[data-cw-more]').click(); await expect(f.archive.locator('[data-cw-key]')).toHaveCount(26);
  await f.page.evaluate(() => window.__cwFixture.release('detail'));
  await expect(row.locator('[data-cw-detail-body]')).toContainText('Իմ պահպանված պատասխանը <img');
  assert.doesNotMatch(await row.locator('[data-cw-detail-body]').innerText(), /private_field_key_canary|76000000|sessionItemId|schemaVersion|haiedu-typed-fields-v1|\{"/);
  assert.equal(await row.locator('[data-cw-detail-body] img').count(), 0);
  assert.equal(await f.page.evaluate(() => window.__cwInjected), undefined);
  await row.locator('[data-cw-detail] > summary').click(); await row.locator('[data-cw-detail] > summary').click();
  assert.equal((await f.calls()).filter(call => call.action === 'detail').length, 1);
  assert.deepEqual((await f.calls()).filter(call => call.action === 'list').map(call => call.payload.offset), [0, 25]);
  await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
});

test('a late unfinished-work list cannot disclose the previous account after a real Home Auth event', async t => {
  const item = writingItem({title: 'Նախորդ հաշվի անձնական սևագիր'});
  const f = await fixture(t, {responses: {list: listReply([item])}, holdActions: ['list']});
  await f.archive.locator(':scope > summary').click();
  await expect.poll(() => f.page.evaluate(() => window.__cwFixture.pending.length)).toBe(1);
  await f.page.evaluate(reply => {window.__cwFixture.set('list', reply); window.__homeFixture.switchAccount();}, listReply([]));
  await expect(f.page.locator('.amp-subject-card')).toHaveCount(1);
  await f.page.evaluate(() => window.__cwFixture.release('list'));
  await f.page.getByTestId('work-past').locator(':scope > summary').click();
  await f.page.locator('[data-curriculum-work] > summary').click();
  await expect.poll(async () => (await f.calls()).filter(call => call.action === 'list').length).toBe(2);
  assert.doesNotMatch(await f.page.locator('#multiSubjectHome').innerText(), /Նախորդ հաշվի անձնական սևագիր/);
  assert.equal(await f.page.locator('[data-cw-key]').count(), 0);
  await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
});

test('a late detail cannot restore the previous unit after the shared module is disposed and remounted', async t => {
  const item = writingItem();
  const f = await fixture(t, {surface: 'module', responses: {list: listReply([item])}, details: detailsFor([item]), holdActions: ['detail']});
  await openList(f); await openDetail(f);
  await expect.poll(() => f.page.evaluate(() => window.__cwFixture.pending.length)).toBe(1);
  await f.page.evaluate(({reply, filter}) => {window.__cwFixture.set('list', reply); window.__cwRemount(filter);},
    {reply: listReply([]), filter: {enrollmentId: id(11), unitId: id(13)}});
  await f.page.locator('[data-curriculum-work] > summary').click();
  await expect.poll(async () => (await f.calls()).filter(call => call.action === 'list').length).toBe(2);
  await f.page.evaluate(() => window.__cwFixture.release('detail'));
  assert.equal(await f.page.locator('[data-cw-key]').count(), 0);
  assert.doesNotMatch(await f.page.locator('#fixtureRoot').innerText(), /Իմ չներկայացված սևագիրը/);
  assert.deepEqual((await f.calls()).filter(call => call.action === 'list').at(-1).payload,
    {offset: 0, enrollmentId: id(11), unitId: id(13)});
  await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
});

test('an explicit session resume takes the exact detail/fingerprint route and never starts a new session, including a foreign resume reply', async t => {
  for (const foreign of [false, true]) {
    const item = sessionItem(), response = {version, readOnly: true, kind: 'session', id: item.id,
      session: {id: foreign ? id(999) : item.id, mode: item.mode, status: 'active'}, item};
    const f = await fixture(t, {surface: 'player', responses: {resume: response}, details: detailsFor([item])});
    await expect.poll(async () => (await f.calls()).length).toBe(2);
    assert.deepEqual(await f.calls(), [{action: 'detail', payload: {kind: 'session', id: item.id}},
      {action: 'resume', payload: {kind: 'session', id: item.id, expectedFingerprint: item.fingerprint, expectedRevision: item.revision}}]);
    await expect.poll(() => f.page.evaluate(() => document.getElementById('fixtureRoot').innerText.includes('Թարմացրեք'))).toBe(true);
    const otherCalls = await f.page.evaluate(() => window.__homeFixture.calls);
    assert.equal(otherCalls.filter(call => call.name === 'get-mastery-check-status').length, foreign ? 0 : 1);
    await noLearningWrites(f.page); assert.deepEqual(f.errors, []);
  }
});

test('session continuation navigates with the exact original session id and writing continuation verifies its saved snapshot first', async t => {
  for (const kind of ['session', 'writing']) {
    const item = kind === 'session' ? sessionItem() : writingItem({canContinue: true, continueReason: null,
      context: scope({bindingBasis: 'saved_work_context'})});
    const responses = {list: listReply([item]), resume: {version, readOnly: true, kind, id: item.id, item,
      writing: {workId: item.id, taskId: id(400), revision: item.revision, context: item.context}}};
    const f = await fixture(t, {surface: 'module', responses, details: detailsFor([item])});
    await openList(f); const row = await openDetail(f); await row.locator('[data-cw-resume]').waitFor();
    await f.page.route(origin + '/course.html?**', route => route.fulfill({contentType: 'text/html', body: '<main>Controlled navigation target; no player/editor launched.</main>'}));
    await row.locator('[data-cw-resume]').click(); await f.page.waitForURL('**/course.html?**');
    const url = new URL(f.page.url());
    assert.equal(url.searchParams.get('enrollment'), item.context.enrollmentId);
    assert.equal(url.searchParams.get('release'), item.context.curriculumReleaseId);
    assert.equal(url.searchParams.get('unit'), item.context.unitId);
    if (kind === 'session') {
      assert.equal(url.searchParams.get('expectedSessionId'), item.id);
      assert.equal(url.searchParams.get('action'), item.mode);
    } else {
      assert.equal(url.searchParams.get('tab'), 'writing');
      assert.equal(url.searchParams.get('writingTask'), id(400));
      assert.equal(url.searchParams.get('expectedWorkId'), item.id);
      assert.equal(url.searchParams.get('expectedWorkRevision'), String(item.revision));
    }
    const receipt = await f.page.evaluate(() => JSON.parse(sessionStorage.getItem('__cwNavigationReceipt')));
    assert.deepEqual(receipt.calls.map(call => call.action), kind === 'session' ? ['list', 'detail'] : ['list', 'detail', 'resume']);
    if (kind === 'writing') assert.deepEqual(receipt.calls.at(-1), {action: 'resume', payload: {
      kind: 'writing', id: item.id, expectedFingerprint: item.fingerprint, expectedRevision: item.revision}});
    assert.equal(receipt.other.some(call => ['start-learning-session', 'get-session-item', 'submit-answer'].includes(call.name)), false);
    assert.deepEqual(f.errors, []);
  }
});

test('the real writing editor accepts only the expected existing editable work/revision and never saves an invalid initial handoff', async t => {
  const definition = {title: 'Սկզբնական գրավոր աշխատանք', locale: 'hy', prompt: 'Նկարագրեք ձեր ընտրությունը։',
    minWords: 20, maxWords: 100, baselineRequired: false, assistance: {spellcheck: false},
    criteria: [{key: 'task', label: 'Բովանդակություն', descriptors: ['Դեռ չի ներկայացվել', 'Հստակ պատասխան']} ]};
  const work = {id: id(601), revision: 2, state: 'draft', currentSubmissionId: null};
  const cases = [
    {label: 'matching draft', work, editable: true},
    {label: 'matching returned draft', work: {...work, state: 'changes_requested'}, editable: true},
    {label: 'missing work', work: null, editable: false},
    {label: 'different work', work: {...work, id: id(699)}, editable: false},
    {label: 'stale revision', work: {...work, revision: 3}, editable: false},
    {label: 'submitted work', work: {...work, state: 'submitted'}, editable: false},
    {label: 'read-only context', work, readOnly: true, editable: false},
  ];
  for (const scenario of cases) {
    const reply = {version: 'written-work-v1', task: {id: id(400), definition}, work: scenario.work,
      readOnly: scenario.readOnly ?? false, baselineCompleted: true,
      draftText: 'Իմ սկզբնական սևագիրը <img src=x onerror="window.__writerInjected=true">', submissions: []};
    const f = await fixture(t, {surface: 'writer', responses: {writing_open: reply}});
    assert.equal(await f.page.locator('[data-writing-text]').count(), scenario.editable ? 1 : 0, scenario.label);
    if (scenario.editable) {
      assert.equal(await f.page.locator('[data-writing-text]').inputValue(), reply.draftText, scenario.label);
      assert.equal(await f.page.locator('[data-writing-text]').isEditable(), true);
    } else {
      assert.equal(await f.page.locator('[data-writing-save], [data-writing-submit], [data-writing-form]').count(), 0, scenario.label);
      assert.ok((await f.page.locator('[data-writing-message]').innerText()).trim(), scenario.label);
    }
    assert.equal(await f.page.evaluate(() => window.__writerInjected), undefined);
    await noLearningWrites(f.page);
    assert.deepEqual(await f.page.evaluate(() => window.__homeFixture.calls.map(c => ({name: c.name, action: c.body?.action}))),
      [{name: 'manage-written-work', action: 'open'}], scenario.label);
    assert.deepEqual(f.errors, []);
  }
});
