// Native Chromium, actual operator UI/model/auth source, and explicit local
// Auth/REST/Edge doubles. No hosted endpoint or real provider write is used.
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium, expect} from '@playwright/test';
import {installTransitionBrowserFixture, transitionPlan, firstActivationPlan, promotionPlan, transitionId as id} from '../fixtures/curriculum-transition-browser.mjs';
import {validateClientFailure} from '../../web/client-failure-contract.mjs';

const origin = 'https://curriculum-transition.test';
const backend = 'https://operator-fixture.invalid';
let browser;
before(async () => { browser = await chromium.launch({headless: true,
  ...(process.env.WRITING_QA_CHROMIUM ? {executablePath: process.env.WRITING_QA_CHROMIUM} : {})}); });
after(async () => { await browser?.close(); });

async function fixture(t, seed = {}, width = 1280) {
  const context = await browser.newContext({viewport: {width, height: 900}, acceptDownloads: true, serviceWorkers: 'block'});
  t.after(() => context.close());
  const page = await context.newPage(), errors = [], messages = [], external = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => messages.push(message.text()));
  await page.addInitScript(installTransitionBrowserFixture, seed);
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin || u.pathname.includes('..')) { external.push(u.origin + u.pathname); return route.abort('blockedbyclient'); }
    if (u.pathname === '/supabase-browser.bundle.mjs') return route.fulfill({contentType: 'text/javascript',
      body: `import {installClientFailureReporter} from './client-failure-reporter.mjs';
        export const createClient=(url,key,options)=>{const client=window.__transitionCreateClient(options);
          if(window.__transitionFixture.reporting)window.__transitionReporter=installClientFailureReporter(client,url,key,{enabled:true,fetchImpl:(...args)=>window.__transitionFixture.collect(...args)});return client;};
        export const createReadOnlyClient=(_url,_key,options)=>window.__transitionCreateClient(options,true);`});
    if (u.pathname === '/config.js') return route.fulfill({contentType: 'text/javascript',
      body: `export const SUPABASE_URL=${JSON.stringify(backend)};export const SUPABASE_PUBLISHABLE_KEY="synthetic-public";`});
    try {
      const file = path.resolve('web', '.' + u.pathname);
      if (!file.startsWith(path.resolve('web') + path.sep)) throw Error('outside_fixture');
      const mime = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
        '.svg': 'image/svg+xml', '.woff2': 'font/woff2'}[path.extname(file)] || 'application/octet-stream';
      const override = u.pathname === '/curriculum-transition.js' ? process.env.CURRICULUM_TRANSITION_SOURCE_OVERRIDE
        : u.pathname === '/rate-budget-feedback.mjs' ? process.env.RATE_BUDGET_FEEDBACK_SOURCE_OVERRIDE : null;
      let body = await readFile(override || file);
      if (seed.reporting && u.pathname === '/curriculum-transition.html') body = Buffer.from(body.toString().replace('<head>', '<head><meta name="haiedu-build" content="' + 'd'.repeat(64) + '">'));
      return route.fulfill({contentType: mime, body});
    } catch { return route.fulfill({status: 404, body: ''}); }
  });
  await page.goto(origin + '/curriculum-transition.html');
  if (seed.holdUserOnce || seed.holdProfileOnce) await page.waitForFunction(() => window.__transitionFixture.pendingAuth.length === 1);
  else await page.waitForFunction(() => !document.querySelector('#console')?.classList.contains('hidden')
    || (() => { const e = document.getElementById('mfaPanel'); return e && !e.hidden && !e.classList.contains('hidden'); })()
    || (() => { const e = document.getElementById('authPanel'); return e && !e.hidden && !e.classList.contains('hidden')
      && document.getElementById('authMessage').textContent !== 'Մուտքը ստուգվում է…'; })());
  if (seed.reporting) await page.waitForFunction(() => window.__transitionReporter?.active());
  return {page, errors, messages, external, calls: () => page.evaluate(() => window.__transitionFixture.calls)};
}
const hooks = {'preview-btn': 'preview', 'prepare-btn': 'prepare-request', 'recovery-download': 'download-recovery',
  'apply-btn': 'apply-change', 'continue-btn': 'continue-request', 'new-plan-btn': 'new-plan'};
const hook = (f, name) => f.page.getByTestId(hooks[name] || name);
async function loadPlan(f, plan = transitionPlan()) {
  await hook(f, 'plan-file').setInputFiles({name: 'fictional-change-plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan))});
  await expect(hook(f, 'scope-summary')).toBeVisible();
  await expect(hook(f, 'preview-btn')).toBeEnabled();
}
async function preview(f) {
  await hook(f, 'preview-btn').click();
  await expect(hook(f, 'prepare-btn')).toBeVisible();
}
async function prepare(f, reason = 'Հորինված տեղային փոփոխության պատճառ PRIVATE_REASON_CANARY', plan = transitionPlan()) {
  await loadPlan(f, plan); await preview(f);
  await hook(f, 'reason').fill(reason);
  await hook(f, 'confirm-change').check();
  await hook(f, 'prepare-btn').click();
  await expect(hook(f, 'recovery-download')).toBeVisible();
}
async function downloadPacket(f) {
  const waiting = f.page.waitForEvent('download');
  await hook(f, 'recovery-download').click();
  const download = await waiting;
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}
async function readyToApply(f, plan = transitionPlan()) {
  await prepare(f, undefined, plan); const packet = await downloadPacket(f);
  await hook(f, 'saved-recovery').check();
  await expect(hook(f, 'apply-btn')).toBeEnabled();
  return packet;
}
async function privateSafe(f) {
  assert.deepEqual(f.errors, []);
  assert.deepEqual(f.external, []);
  assert.doesNotMatch(f.messages.join('\n'), /PRIVATE_REASON_CANARY|private .*canary|synthetic-only|fictional-refresh/);
  assert.equal(await f.page.evaluate(() => location.search + location.hash), '');
  assert.deepEqual(await f.page.evaluate(() => window.__transitionFixture.storageWrites), []);
}
async function capture(f, name) {
  if (!process.env.CURRICULUM_TRANSITION_SCREENSHOTS_DIR) return;
  const directory = path.resolve(process.env.CURRICULUM_TRANSITION_SCREENSHOTS_DIR); await mkdir(directory, {recursive: true});
  await f.page.evaluate(async () => { document.activeElement?.blur(); scrollTo(0, 0); await document.fonts.ready; });
  await f.page.screenshot({path: path.join(directory, name + '.png'), fullPage: true});
  await f.page.screenshot({path: path.join(directory, name + '-viewport.png'), fullPage: false});
}
async function doubleText(page) {
  await page.evaluate(() => {
    const fonts = [...document.querySelectorAll('*')].map(el => ({el, font: parseFloat(getComputedStyle(el).fontSize), line: parseFloat(getComputedStyle(el).lineHeight)}));
    for (const {el, font, line} of fonts) { if (Number.isFinite(font)) el.style.fontSize = font * 2 + 'px'; if (Number.isFinite(line)) el.style.lineHeight = line * 2 + 'px'; }
  });
}

test('signed-out, nonstaff, inactive and AAL1 accounts never expose the operator console', async t => {
  for (const seed of [{signedOut: true}, {role: 'student'}, {role: 'teacher'}, {accountStatus: 'suspended'}, {aal: 'aal1'}, {role: 'content_admin', aal: 'aal1'}]) {
    const f = await fixture(t, seed);
    await expect(f.page.locator('#console')).toBeHidden();
    await expect(f.page.locator(seed.aal ? '#mfaPanel' : '#authPanel')).toBeVisible();
    if (seed.role === 'content_admin' && seed.aal) await expect(f.page.locator('#mfaPanel a[href*="admin-security"]')).toBeHidden();
    assert.deepEqual(await f.calls(), []); await privateSafe(f);
  }
});

test('both authorized roles review four independent programmes and both change directions', async t => {
  for (let programme = 0; programme < 4; programme++) {
    const f = await fixture(t, {role: programme % 2 ? 'content_admin' : 'admin'});
    // Only the platform administrator comes here from Home; the content team has its own menu.
    await expect(f.page.getByTestId('admin-home-link')).toBeVisible({visible: programme % 2 === 0});
    const plan = transitionPlan(programme, programme % 2 ? 'rollback' : 'forward');
    await loadPlan(f, plan); await preview(f);
    assert.deepEqual((await f.calls()).map(call => call.body), [{action: 'preview', payload: plan}]);
    await expect(hook(f, 'scope-summary')).toContainText('Տարբերակ');
    assert.equal((await f.calls())[0].headers.Authorization, 'Bearer ' + await f.page.evaluate(() => window.__transitionFixture.token()));
    await privateSafe(f);
  }
});

test('first pilot activation reviews each programme using only target metadata and the pinned bearer', async t => {
  for (let programme = 0; programme < 4; programme++) {
    const f = await fixture(t, {firstActivation: true, role: programme % 2 ? 'content_admin' : 'admin'}), plan = firstActivationPlan(programme);
    await loadPlan(f, plan); await preview(f);
    await expect(f.page.locator('h1')).toHaveText('Ծրագրի առաջին ակտիվացում');
    await expect(hook(f, 'scope-summary')).toContainText('Առաջին ակտիվացում՝ առանց աղբյուր տարբերակի');
    await expect(f.page.locator('#scopeSummary .transition-release')).toHaveCount(1);
    await expect(f.page.locator('#scopeSummary .transition-release-path > span')).toHaveCount(0);
    await expect(f.page.locator('#confirmChange + span')).toContainText('առաջին անգամ ակտիվացնել');
    assert.deepEqual((await f.calls()).map(call => call.body), [{action: 'preview', payload: plan}]);
    const reads = await f.page.evaluate(() => window.__transitionFixture.reads.filter(read => ['curriculum_releases','curriculum_release_units'].includes(read.table)));
    assert.equal(reads.length, 2);
    assert.deepEqual(reads.find(read => read.table === 'curriculum_releases').filters, [['id', [plan.toReleaseId]]]);
    assert.deepEqual(reads.find(read => read.table === 'curriculum_release_units').filters, [['curriculum_release_id', plan.toReleaseId]]);
    const bearer = await f.page.evaluate(() => window.__transitionFixture.token());
    assert.ok(reads.every(read => read.headers.Authorization === 'Bearer ' + bearer));
    await f.page.locator('#planDetails').evaluate(element => { element.open = true; });
    await expect(f.page.locator('#planIdentity')).not.toContainText('Աղբյուր տարբերակ');
    await privateSafe(f);
  }
});

test('invalid first-activation source, grants, production and unknown operation never reach preview', async t => {
  const f = await fixture(t, {firstActivation: true}), plan = firstActivationPlan();
  for (const change of [{fromReleaseId: id(200)}, {fromReleaseId: '00000000-0000-0000-0000-000000000000'},
    {plannedGrants: transitionPlan().plannedGrants}, {targetStatus: 'production'}, {direction: 'activate'}, {operation: 'first_activation'}]) {
    await hook(f, 'plan-file').setInputFiles({name: 'invalid-first-plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({...plan, ...change}))});
    await expect(hook(f, 'preview-btn')).toBeDisabled();
    await expect(hook(f, 'operation-message')).toContainText('չեն համապատասխանում');
  }
  assert.deepEqual(await f.calls(), []); await privateSafe(f);
});

test('first activation still requires the target whole-unit metadata before a preview', async t => {
  for (const seed of [{truncatedMetadata: true}, {metadataCountMismatch: true}, {metadataError: true}]) {
    const f = await fixture(t, {firstActivation: true, ...seed});
    await hook(f, 'plan-file').setInputFiles({name: 'first-plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(firstActivationPlan()))});
    await expect(hook(f, 'operation-message')).toContainText('չեն հաստատվել');
    await expect(hook(f, 'preview-btn')).toBeDisabled();assert.deepEqual(await f.calls(), []);await privateSafe(f);
  }
});

test('first-activation blockers explain existing activation or learner history without opening apply controls', async t => {
  for (const [code, text] of [['first_activation_not_first', 'նախկին կամ գործող ակտիվացում'],
    ['first_activation_history_present', 'սովորողների արդյունքներ կամ աշխատանքներ']]) {
    const f = await fixture(t, {firstActivation: true, firstActivationBlocker: code});
    await loadPlan(f, firstActivationPlan());await hook(f, 'preview-btn').click();
    await expect(hook(f, 'blocker-list')).toContainText(text);
    await expect(hook(f, 'prepare-btn')).toBeHidden();await expect(hook(f, 'apply-btn')).toBeHidden();
    assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview']);await privateSafe(f);
  }
});

test('first-activation lost outcome retains null-source exact recovery and explicitly replays once under current MFA', async t => {
  const f = await fixture(t, {firstActivation: true}), packet = await readyToApply(f, firstActivationPlan());
  assert.equal(packet.payload.fromReleaseId, null);assert.equal(packet.payload.direction, 'first_activation');assert.deepEqual(packet.payload.plannedGrants, []);
  await expect(f.page.locator('#preparedPanel p')).toContainText('առաջին ակտիվացման պլանն ու պատճառը');
  await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'lost'}));await hook(f, 'apply-btn').click();
  await expect(hook(f, 'confirm-recovery')).toBeVisible();await expect(hook(f, 'plan-file')).toBeDisabled();
  await f.page.evaluate(() => {window.__transitionFixture.refresh();dispatchEvent(new Event('online'));});
  await f.page.waitForTimeout(50);assert.equal((await f.calls()).length, 2);
  await hook(f, 'confirm-recovery').check();await hook(f, 'continue-btn').click();await expect(hook(f, 'receipt-panel')).toBeVisible();
  const calls = await f.calls();assert.equal(calls.length, 3);assert.deepEqual(calls[1].body, calls[2].body);assert.deepEqual(calls[2].body.payload, packet.payload);
  assert.equal(calls[2].headers.Authorization, 'Bearer ' + await f.page.evaluate(() => window.__transitionFixture.token()));
  await expect(f.page.locator('#receiptTitle')).toHaveText('Ծրագրի առաջին ակտիվացումը գրանցվել է');
  await expect(hook(f, 'receipt-summary')).toContainText('Կրկնակի ակտիվացում չի կատարվել');await privateSafe(f);
  const resumed = await fixture(t, {firstActivation: true});
  await hook(resumed, 'recovery-file').setInputFiles({name: 'first-recovery.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(packet))});
  await expect(hook(resumed, 'confirm-recovery')).toBeVisible();assert.deepEqual(await resumed.calls(), []);
  await hook(resumed, 'confirm-recovery').check();await hook(resumed, 'continue-btn').click();await expect(hook(resumed, 'receipt-panel')).toBeVisible();
  assert.deepEqual((await resumed.calls())[0].body.payload, packet.payload);await privateSafe(resumed);
});

test('first pilot activation keeps the existing keyboard confirmation flow readable on a narrow screen at doubled text', async t => {
  const f = await fixture(t, {firstActivation: true, longLabels: true}, 390);
  await loadPlan(f, firstActivationPlan());await preview(f);await doubleText(f.page);
  assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await hook(f, 'reason').fill('Հորինված տեղային առաջին ակտիվացում');await hook(f, 'confirm-change').focus();await f.page.keyboard.press('Space');
  await hook(f, 'prepare-btn').focus();await f.page.keyboard.press('Enter');await expect(hook(f, 'recovery-download')).toBeFocused();
  await downloadPacket(f);await hook(f, 'saved-recovery').check();await hook(f, 'apply-btn').focus();await f.page.keyboard.press('Enter');
  await expect(hook(f, 'receipt-panel')).toBeVisible();await expect(f.page.locator('#receiptTitle')).toBeFocused();
  assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview', 'commit']);await privateSafe(f);
});

test('promotion reviews one current release per programme with pinned reads and retained open-work/history counts', async t => {
  for (let programme = 0; programme < 4; programme++) {
    const f = await fixture(t, {role: programme % 2 ? 'content_admin' : 'admin'}), plan = promotionPlan(programme);
    await loadPlan(f, plan);await preview(f);
    await expect(f.page.locator('h1')).toHaveText('Անցում հիմնական տրամադրման');
    await expect(hook(f, 'scope-summary')).toContainText('Նույն տարբերակ՝ փորձնականից հիմնական տրամադրման');
    await expect(f.page.locator('#scopeSummary .transition-release')).toHaveCount(1);
    await expect(f.page.locator('#scopeSummary .transition-release')).toContainText('Գործող տարբերակ');
    await expect(f.page.locator('#scopeSummary .transition-release-path > span')).toHaveCount(0);
    await expect(f.page.locator('#confirmChange + span')).toContainText('նույն տարբերակի տրամադրումը փոխել փորձնականից հիմնականի');
    assert.deepEqual((await f.calls()).map(call => call.body), [{action:'preview',payload:plan}]);
    const reads=await f.page.evaluate(()=>window.__transitionFixture.reads.filter(read=>['curriculum_releases','curriculum_release_units'].includes(read.table)));
    assert.equal(reads.length,2);assert.deepEqual(reads.find(read=>read.table==='curriculum_releases').filters,[['id',[plan.toReleaseId]]]);
    assert.deepEqual(reads.find(read=>read.table==='curriculum_release_units').filters,[['curriculum_release_id',plan.toReleaseId]]);
    const token=await f.page.evaluate(()=>window.__transitionFixture.token());assert.ok(reads.every(read=>read.headers.Authorization==='Bearer '+token));
    assert.deepEqual(await f.page.locator('#previewCounts dd').allTextContents(),['2','4','3','0']);
    await expect(hook(f,'prepare-btn')).toBeEnabled();await privateSafe(f);
  }
});

test('promotion rejects different-release/pilot/grant plans and incomplete target metadata before admission', async t => {
  const f=await fixture(t),plan=promotionPlan();
  for(const change of [{fromReleaseId:id(201)},{fromReleaseId:null},{toReleaseId:id(201)},{targetStatus:'pilot'},
    {plannedGrants:transitionPlan().plannedGrants},{direction:'promote'},{operation:'promotion'}]){
    await hook(f,'plan-file').setInputFiles({name:'invalid-promotion.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...plan,...change}))});
    await expect(hook(f,'preview-btn')).toBeDisabled();await expect(hook(f,'operation-message')).toContainText('չեն համապատասխանում');
  }
  assert.deepEqual(await f.calls(),[]);await privateSafe(f);
  const missing=await fixture(t,{truncatedMetadata:true});
  await hook(missing,'plan-file').setInputFiles({name:'promotion.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(plan))});
  await expect(hook(missing,'operation-message')).toContainText('չեն հաստատվել');await expect(hook(missing,'preview-btn')).toBeDisabled();
  assert.deepEqual(await missing.calls(),[]);await privateSafe(missing);
});

test('promotion keeps production gates mandatory while displaying a safe fixed blocker', async t => {
  for(const [code,text] of [['activation_gates_incomplete','պարտադիր ստուգումները'],['release_status_invalid','ընթացիկ վիճակը']]){
    const f=await fixture(t,{promotionBlocker:code});await loadPlan(f,promotionPlan());await hook(f,'preview-btn').click();
    await expect(hook(f,'blocker-list')).toContainText(text);await expect(hook(f,'prepare-btn')).toBeHidden();await expect(hook(f,'apply-btn')).toBeHidden();
    assert.deepEqual((await f.calls()).map(call=>call.body.action),['preview']);await privateSafe(f);
  }
});

test('promotion lost outcome retains exact same-release recovery and replays explicitly under current MFA', async t => {
  const f=await fixture(t),packet=await readyToApply(f,promotionPlan());
  assert.equal(packet.payload.fromReleaseId,packet.payload.toReleaseId);assert.equal(packet.payload.direction,'promotion');assert.deepEqual(packet.payload.plannedGrants,[]);
  await expect(f.page.locator('#preparedPanel p')).toContainText('տրամադրման կարգավիճակի փոփոխության պլանն ու պատճառը');
  await f.page.evaluate(()=>window.__transitionFixture.next('commit',{kind:'lost'}));await hook(f,'apply-btn').click();
  await expect(hook(f,'confirm-recovery')).toBeVisible();await expect(hook(f,'plan-file')).toBeDisabled();
  await f.page.evaluate(()=>{window.__transitionFixture.refresh();dispatchEvent(new Event('online'));});await f.page.waitForTimeout(50);
  assert.equal((await f.calls()).length,2);await hook(f,'confirm-recovery').check();await hook(f,'continue-btn').click();await expect(hook(f,'receipt-panel')).toBeVisible();
  const calls=await f.calls();assert.equal(calls.length,3);assert.deepEqual(calls[1].body,calls[2].body);assert.deepEqual(calls[2].body.payload,packet.payload);
  assert.equal(calls[2].headers.Authorization,'Bearer '+await f.page.evaluate(()=>window.__transitionFixture.token()));
  await expect(f.page.locator('#receiptTitle')).toHaveText('Հիմնական տրամադրման անցումը գրանցվել է');await privateSafe(f);
  const resumed=await fixture(t);await hook(resumed,'recovery-file').setInputFiles({name:'promotion-recovery.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
  await expect(hook(resumed,'confirm-recovery')).toBeVisible();assert.deepEqual(await resumed.calls(),[]);
  await hook(resumed,'confirm-recovery').check();await hook(resumed,'continue-btn').click();await expect(hook(resumed,'receipt-panel')).toBeVisible();
  assert.deepEqual((await resumed.calls())[0].body.payload,packet.payload);await expect(hook(resumed,'receipt-summary')).toContainText('Նույն տարբերակն անցել է հիմնական տրամադրման');await privateSafe(resumed);
});

test('promotion delayed responses stay with their original account and pinned request bearer', async t => {
  for(const action of ['preview','commit']){
    const f=await fixture(t);if(action==='preview')await loadPlan(f,promotionPlan());else await readyToApply(f,promotionPlan());
    const token=await f.page.evaluate(()=>window.__transitionFixture.token());await f.page.evaluate(action=>window.__transitionFixture.next(action,{kind:'hold'}),action);
    await hook(f,action==='preview'?'preview-btn':'apply-btn').click();await f.page.waitForFunction(()=>window.__transitionFixture.pending.length===1);
    await f.page.evaluate(()=>window.__transitionFixture.change({actorId:'78000000-0000-4000-8000-000000000002'}));
    await f.page.evaluate(action=>window.__transitionFixture.release(action),action);await f.page.waitForTimeout(30);
    await expect(hook(f,'receipt-panel')).toBeHidden();await expect(hook(f,'scope-summary')).toBeHidden();
    const call=(await f.calls()).findLast(call=>call.body.action===action);assert.equal(call.headers.Authorization,'Bearer '+token);
    assert.equal(call.body.payload.direction,'promotion');await privateSafe(f);
  }
});

test('promotion status confirmation remains operable at phone width and doubled text', async t => {
  const f=await fixture(t,{longLabels:true},390);await loadPlan(f,promotionPlan());await preview(f);await doubleText(f.page);
  assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await hook(f,'reason').fill('Հորինված տեղային հիմնական տրամադրման անցում');await hook(f,'confirm-change').focus();await f.page.keyboard.press('Space');
  await hook(f,'prepare-btn').focus();await f.page.keyboard.press('Enter');await expect(hook(f,'recovery-download')).toBeFocused();
  await downloadPacket(f);await hook(f,'saved-recovery').check();await hook(f,'apply-btn').focus();await f.page.keyboard.press('Enter');
  await expect(hook(f,'receipt-panel')).toBeVisible();await expect(f.page.locator('#receiptTitle')).toBeFocused();
  assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.deepEqual((await f.calls()).map(call=>call.body.action),['preview','commit']);await privateSafe(f);
});

test('malformed and oversized plan files are refused before preview or business admission', async t => {
  const f = await fixture(t);
  for (const buffer of [Buffer.from('{'), Buffer.from(JSON.stringify({...transitionPlan(), actorId: id(2)})), Buffer.alloc(1048577, 'x')]) {
    await hook(f, 'plan-file').setInputFiles({name: 'invalid-plan.json', mimeType: 'application/json', buffer});
    await expect(hook(f, 'preview-btn')).toBeDisabled();
    await expect(hook(f, 'operation-message')).toContainText('չեն համապատասխանում');
  }
  assert.deepEqual(await f.calls(), []); await privateSafe(f);
});

test('untrusted labels render as text and failed or incomplete metadata cannot approve a scope', async t => {
  const safe = await fixture(t, {unsafeLabel: true}); await loadPlan(safe);
  assert.equal(await safe.page.evaluate(() => Boolean(window.__transitionInjected)), false);
  await expect(safe.page.locator('#scopeSummary img[src="x"]')).toHaveCount(0); await privateSafe(safe);
  for (const seed of [{metadataError: true}, {truncatedMetadata: true}, {metadataCountMismatch: true}]) {
    const f = await fixture(t, seed);
    await hook(f, 'plan-file').setInputFiles({name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(transitionPlan()))});
    await expect(hook(f, 'operation-message')).toContainText('չեն հաստատվել');
    await expect(hook(f, 'preview-btn')).toBeDisabled();
    assert.deepEqual(await f.calls(), []); await privateSafe(f);
  }
});

test('blocked preview explains unfinished work and cannot prepare or commit', async t => {
  const f = await fixture(t, {blocked: true}); await loadPlan(f);
  await hook(f, 'preview-btn').click();
  await expect(hook(f, 'blocker-list')).not.toBeEmpty();
  await expect(hook(f, 'prepare-btn')).toBeDisabled();
  assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview']); await privateSafe(f);
});

test('loading another plan invalidates the old preview before a new request can be prepared', async t => {
  const f = await fixture(t); await loadPlan(f); await preview(f);
  await loadPlan(f, transitionPlan(3));
  await expect(hook(f, 'prepare-btn')).toBeDisabled();
  await expect(hook(f, 'preview-summary')).toBeHidden();
  await preview(f);
  assert.deepEqual((await f.calls()).map(call => call.body.payload.subjectProgramId), [id(100), id(103)]);
  assert.equal((await f.calls()).some(call => call.body.action === 'commit'), false); await privateSafe(f);
});

test('a corrupted replacement file invalidates an already-ready plan instead of retaining its apply controls', async t => {
  const f = await fixture(t); await loadPlan(f); await preview(f);
  await hook(f, 'reason').fill('Պատճառ, որը պատկանում է հին պլանին'); await hook(f, 'confirm-change').check();
  await hook(f, 'plan-file').setInputFiles({name: 'corrupt-plan.json', mimeType: 'application/json', buffer: Buffer.from([0xc3, 0x28])});
  await expect(hook(f, 'operation-message')).toContainText('չեն համապատասխանում');
  await expect(hook(f, 'preview-btn')).toBeDisabled(); await expect(hook(f, 'prepare-btn')).toBeHidden();
  await expect(hook(f, 'reason')).toHaveValue('');
  assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview']); await privateSafe(f);
});

test('reason, explicit confirmation and recovery acknowledgement gate one immutable commit', async t => {
  const f = await fixture(t); await loadPlan(f); await preview(f);
  if (await hook(f, 'prepare-btn').isEnabled()) await hook(f, 'prepare-btn').click();
  await expect(hook(f, 'recovery-download')).toBeHidden();
  await hook(f, 'reason').fill('Հորինված տեղային պատճառ PRIVATE_REASON_CANARY');
  if (await hook(f, 'prepare-btn').isEnabled()) await hook(f, 'prepare-btn').click();
  await expect(hook(f, 'recovery-download')).toBeHidden();
  await hook(f, 'confirm-change').check(); await hook(f, 'prepare-btn').click();
  await expect(hook(f, 'apply-btn')).toBeDisabled();
  const packet = await downloadPacket(f);
  assert.equal(packet.actorId, id(1)); assert.match(packet.projectId, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(packet), /synthetic-only|fictional-refresh|https?:|authorization/i);
  await hook(f, 'saved-recovery').check();
  await f.page.evaluate(() => { const button = document.querySelector('[data-testid="apply-change"]'); button.click(); button.click(); });
  await expect(hook(f, 'receipt-panel')).toBeVisible();
  const calls = await f.calls(); assert.deepEqual(calls.map(call => call.body.action), ['preview', 'commit']);
  assert.deepEqual(calls[1].body.payload, packet.payload);
  assert.doesNotMatch(await hook(f, 'receipt-summary').innerText(), /PRIVATE_REASON_CANARY|78000000-0000-4000-8000-000000000400/);
  const receiptDownload = f.page.waitForEvent('download'); await hook(f, 'download-receipt').click();
  const header = JSON.parse(await readFile(await (await receiptDownload).path(), 'utf8'));
  assert.equal(header.requestId, packet.payload.requestId);
  assert.doesNotMatch(JSON.stringify(header), /PRIVATE_REASON_CANARY|synthetic-only|fictional-refresh/);
  assert.equal(JSON.stringify(header).includes(id(400)), false, 'Shared receipt export excludes the learner manifest');
  await privateSafe(f);
});

test('a lost committed response freezes edits and explicit continuation replays the original exact request', async t => {
  const f = await fixture(t); const packet = await readyToApply(f);
  await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'lost'}));
  await hook(f, 'apply-btn').click();
  await expect(hook(f, 'confirm-recovery')).toBeVisible();
  await expect(hook(f, 'plan-file')).toBeDisabled(); await expect(hook(f, 'preview-btn')).toBeDisabled();
  await expect(hook(f, 'continue-btn')).toBeDisabled();
  await f.page.evaluate(() => { dispatchEvent(new Event('focus')); dispatchEvent(new Event('online')); window.__transitionFixture.refresh(); });
  await f.page.waitForTimeout(100);
  assert.equal((await f.calls()).length, 2);
  await hook(f, 'confirm-recovery').check(); await hook(f, 'continue-btn').click();
  await expect(hook(f, 'receipt-panel')).toBeVisible();
  const calls = await f.calls(); assert.equal(calls.length, 3);
  assert.deepEqual(calls[1].body, calls[2].body); assert.deepEqual(calls[2].body.payload, packet.payload);
  await privateSafe(f);
});

test('a downloaded recovery packet requires same owner/project and explicit continuation under a new session', async t => {
  const first = await fixture(t); const packet = await readyToApply(first);
  const f = await fixture(t); await f.page.evaluate(() => window.__transitionFixture.change({aal: 'aal2'}));
  await hook(f, 'recovery-file').setInputFiles({name: 'recovery.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(packet))});
  await expect(hook(f, 'confirm-recovery')).toBeVisible(); assert.deepEqual(await f.calls(), []);
  await hook(f, 'confirm-recovery').check(); await hook(f, 'continue-btn').click();
  await expect(hook(f, 'receipt-panel')).toBeVisible(); assert.deepEqual((await f.calls())[0].body.payload, packet.payload);
  for (const changed of [{...packet, actorId: id(2)}, {...packet, projectId: 'e'.repeat(64)}]) {
    const denied = await fixture(t);
    await hook(denied, 'recovery-file').setInputFiles({name: 'wrong-recovery.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(changed))});
    await expect(hook(denied, 'operation-message')).not.toBeEmpty();
    assert.deepEqual(await denied.calls(), []); await privateSafe(denied);
  }
  await privateSafe(first); await privateSafe(f);
});

test('late recovery metadata cannot unlock a pending send or overwrite a durable result', async t => {
  const source = await fixture(t); const packet = await readyToApply(source);
  for (const failAfterSuccess of [false, true]) {
    const f = await fixture(t, {holdMetadataOnce: true});
    await hook(f, 'recovery-file').setInputFiles({name: 'recovery.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(packet))});
    await f.page.waitForFunction(() => window.__transitionFixture.pendingMetadata.length === 1);
    await expect(hook(f, 'confirm-recovery')).toBeVisible();
    if (!failAfterSuccess) await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'hold'}));
    await hook(f, 'confirm-recovery').check(); await hook(f, 'continue-btn').click();
    if (failAfterSuccess) {
      await expect(hook(f, 'receipt-panel')).toBeVisible();
      const message = await hook(f, 'operation-message').innerText();
      await f.page.evaluate(() => window.__transitionFixture.failMetadata());
      await f.page.waitForTimeout(50); await expect(hook(f, 'operation-message')).toHaveText(message);
    } else {
      await f.page.waitForFunction(() => window.__transitionFixture.pending.length === 1);
      await f.page.evaluate(() => window.__transitionFixture.releaseMetadata());
      await f.page.evaluate(() => { const button = document.querySelector('[data-testid="continue-request"]'); button.click(); button.click(); });
      assert.equal((await f.calls()).length, 1);
      await f.page.evaluate(() => window.__transitionFixture.release('commit'));
      await expect(hook(f, 'receipt-panel')).toBeVisible();
    }
    assert.equal((await f.calls()).length, 1); await privateSafe(f);
  }
  await privateSafe(source);
});

test('busy, stale, rate and conflicting responses are fixed and never retried automatically', async t => {
  for (const [code, status] of [['curriculum_transition_busy', 503], ['curriculum_transition_stale', 409], ['rate_limit_exceeded', 429], ['curriculum_transition_idempotency_conflict', 409]]) {
    const f = await fixture(t); await readyToApply(f);
    await f.page.evaluate(({code, status}) => window.__transitionFixture.next('commit', {kind: 'error', code, status}), {code, status});
    await hook(f, 'apply-btn').click(); await expect(hook(f, 'operation-message')).not.toBeEmpty();
    await f.page.waitForTimeout(100); assert.equal((await f.calls()).length, 2);
    assert.doesNotMatch(await hook(f, 'operation-message').innerText(), /private|diagnostic|canary/i);
    if (code === 'rate_limit_exceeded') await expect(hook(f, 'operation-message')).toContainText('5');
    if (code === 'curriculum_transition_idempotency_conflict') await expect(hook(f, 'new-plan-btn')).toBeDisabled();
    await privateSafe(f);
  }
});

test('an unknown original outcome remains locked after a later definite busy refusal', async t => {
  const f = await fixture(t); await readyToApply(f);
  await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'throw'}));
  await hook(f, 'apply-btn').click(); await expect(hook(f, 'confirm-recovery')).toBeVisible();
  await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'error', code: 'curriculum_transition_busy', status: 503}));
  await hook(f, 'confirm-recovery').check(); await hook(f, 'continue-btn').click();
  await expect(hook(f, 'new-plan-btn')).toBeDisabled(); await expect(hook(f, 'plan-file')).toBeDisabled();
  const calls = await f.calls(); assert.equal(calls.length, 3); assert.deepEqual(calls[1].body, calls[2].body);
  await privateSafe(f);
});

test('generic service errors and malformed success remain unknown instead of producing a fresh request', async t => {
  for (const behavior of [{kind: 'error', code: 'curriculum_transition_service_unavailable', status: 503}, {kind: 'malformed'}]) {
    const f = await fixture(t); await readyToApply(f);
    await f.page.evaluate(behavior => window.__transitionFixture.next('commit', behavior), behavior);
    await hook(f, 'apply-btn').click(); await expect(hook(f, 'confirm-recovery')).toBeVisible();
    await expect(hook(f, 'new-plan-btn')).toBeDisabled(); await expect(hook(f, 'receipt-panel')).toBeHidden();
    assert.equal((await f.calls()).length, 2); await privateSafe(f);
  }
});

test('same-owner permission loss hides but retains the original unknown request for restored access', async t => {
  const f = await fixture(t); const packet = await readyToApply(f);
  await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'throw'}));
  await hook(f, 'apply-btn').click(); await expect(hook(f, 'confirm-recovery')).toBeVisible();
  await f.page.evaluate(() => window.__transitionFixture.change({accountStatus: 'suspended'}));
  await expect(f.page.locator('#console')).toBeHidden(); await expect(f.page.locator('#authPanel')).toBeVisible();
  await f.page.evaluate(() => window.__transitionFixture.change({accountStatus: 'active'}));
  await expect(hook(f, 'confirm-recovery')).toBeVisible(); await expect(hook(f, 'new-plan-btn')).toBeDisabled();
  const recovered = await downloadPacket(f); assert.deepEqual(recovered, packet);
  await hook(f, 'confirm-recovery').check(); await hook(f, 'continue-btn').click(); await expect(hook(f, 'receipt-panel')).toBeVisible();
  const calls = await f.calls(); assert.deepEqual(calls[1].body, calls[2].body); await privateSafe(f);
});

test('account switches discard delayed preview/commit responses and preserve the sent bearer', async t => {
  const f = await fixture(t); await loadPlan(f);
  await f.page.evaluate(() => window.__transitionFixture.next('preview', {kind: 'hold'}));
  await hook(f, 'preview-btn').click(); await f.page.waitForFunction(() => window.__transitionFixture.pending.length === 1);
  await f.page.evaluate(actorId => window.__transitionFixture.change({actorId, role: 'content_admin'}), id(2));
  await f.page.evaluate(() => window.__transitionFixture.release('preview'));
  await expect(hook(f, 'prepare-btn')).toBeDisabled();
  await expect(hook(f, 'scope-summary')).not.toContainText(id(100));
  const committed = await fixture(t); await readyToApply(committed);
  const token = await committed.page.evaluate(() => window.__transitionFixture.token());
  await committed.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'hold'}));
  await hook(committed, 'apply-btn').click(); await committed.page.waitForFunction(() => window.__transitionFixture.pending.length === 1);
  await committed.page.evaluate(actorId => window.__transitionFixture.change({actorId, role: 'content_admin'}), id(2));
  await committed.page.evaluate(() => window.__transitionFixture.release('commit'));
  await expect(hook(committed, 'receipt-panel')).toBeHidden();
  await expect(hook(committed, 'reason')).toHaveValue('');
  assert.equal((await committed.calls())[1].headers.Authorization, 'Bearer ' + token);
  await privateSafe(f); await privateSafe(committed);
});

test('a durable commit arriving during same-owner revalidation is retained until the owner is ready', async t => {
  const f = await fixture(t); await readyToApply(f);
  await f.page.evaluate(() => window.__transitionFixture.next('commit', {kind: 'hold'}));
  await hook(f, 'apply-btn').click(); await f.page.waitForFunction(() => window.__transitionFixture.pending.length === 1);
  await f.page.evaluate(() => { window.__transitionFixture.holdNextUser(); window.__transitionFixture.refresh(); });
  await f.page.waitForFunction(() => window.__transitionFixture.pendingAuth.length === 1);
  await f.page.evaluate(() => window.__transitionFixture.release('commit'));
  await expect(f.page.locator('#console')).toBeHidden();
  await f.page.evaluate(() => window.__transitionFixture.releaseAuth());
  await expect(hook(f, 'receipt-panel')).toBeVisible();
  assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview', 'commit']); await privateSafe(f);
});

test('a delayed identity read cannot open the previous account after sign-out', async t => {
  for (const seed of [{holdUserOnce: true}, {holdProfileOnce: true}]) {
    const f = await fixture(t, seed);
    await f.page.waitForFunction(() => window.__transitionFixture.pendingAuth.length === 1);
    await f.page.evaluate(() => { window.__transitionFixture.change({signedOut: true}); window.__transitionFixture.releaseAuth(); });
    await expect(f.page.locator('#authPanel')).toBeVisible(); await expect(f.page.locator('#console')).toBeHidden();
    assert.deepEqual(await f.calls(), []); await privateSafe(f);
  }
});

test('same-owner token refresh during preview or metadata reads does not strand the current plan', async t => {
  const f = await fixture(t); await loadPlan(f);
  await f.page.evaluate(() => window.__transitionFixture.next('preview', {kind: 'hold'}));
  await hook(f, 'preview-btn').click(); await f.page.waitForFunction(() => window.__transitionFixture.pending.length === 1);
  await f.page.evaluate(() => { window.__transitionFixture.holdNextUser(); window.__transitionFixture.refresh(); });
  await f.page.waitForFunction(() => window.__transitionFixture.pendingAuth.length === 1);
  await f.page.evaluate(() => window.__transitionFixture.release('preview'));
  await f.page.evaluate(() => window.__transitionFixture.releaseAuth());
  await expect(hook(f, 'preview-btn')).toBeEnabled();
  assert.equal((await f.calls()).length, 1, 'Token refresh does not replay a business request');
  const metadata = await fixture(t, {holdMetadataOnce: true});
  await hook(metadata, 'plan-file').setInputFiles({name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(transitionPlan()))});
  await metadata.page.waitForFunction(() => window.__transitionFixture.pendingMetadata.length === 1);
  await metadata.page.evaluate(() => { window.__transitionFixture.holdNextUser(); window.__transitionFixture.refresh(); });
  await metadata.page.waitForFunction(() => window.__transitionFixture.pendingAuth.length === 1);
  await metadata.page.evaluate(() => window.__transitionFixture.releaseMetadata());
  await metadata.page.evaluate(() => window.__transitionFixture.releaseAuth());
  await expect(hook(metadata, 'preview-btn')).toBeEnabled();
  assert.deepEqual(await metadata.calls(), []);
  await privateSafe(f); await privateSafe(metadata);
});

test('repeated mounting does not multiply handlers and pagehide removes identity subscriptions/private inputs', async t => {
  const f = await fixture(t); const packet = await readyToApply(f);
  const result = await f.page.evaluate(async projectId => {
    const module = await import('/curriculum-transition.js');
    const before = window.__transitionFixture.listeners();
    const authority = {read: async () => null, verify: async () => {}, subscribe: () => () => {}, destroy() {}};
    const a = await module.mountCurriculumTransition({client: window.__client, authority, projectId});
    const b = await module.mountCurriculumTransition({client: window.__client, authority, projectId});
    return {same: a === b, before, after: window.__transitionFixture.listeners()};
  }, packet.projectId);
  assert.equal(result.same, true); assert.equal(result.after, result.before);
  assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview']);
  await f.page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', {persisted: false})));
  assert.equal(await f.page.evaluate(() => window.__transitionFixture.listeners()), 0);
  await expect(hook(f, 'reason')).toHaveValue(''); await expect(hook(f, 'receipt-panel')).toBeHidden();
  await privateSafe(f);
});

test('desktop and phone at200percent text preserve readable scope, controls and long receipt hashes', async t => {
  for (const width of [390, 1365]) {
    const f = await fixture(t, {longLabels: true}, width); await loadPlan(f); await preview(f);
    await f.page.locator('#planDetails').evaluate(element => { element.open = true; });
    for (const scale of [100, 200]) {
      if (scale === 200) await doubleText(f.page);
      const overflow = await f.page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), textOffenders = []; let item;
        while ((item = walker.nextNode())) {
          const range = document.createRange(); range.selectNodeContents(item); const r = range.getBoundingClientRect();
          if (r.right > innerWidth + 1) textOffenders.push({tag: item.parentElement.tagName, id: item.parentElement.id, length: item.length, right: r.right});
        }
        return {width: innerWidth, documentWidth: document.documentElement.scrollWidth, textOffenders: textOffenders.slice(0, 15),
          offenders: [...document.querySelectorAll('*')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)
            .map(el => ({tag: el.tagName, id: el.id, class: String(el.className), width: el.getBoundingClientRect().width, right: el.getBoundingClientRect().right})).slice(0, 15)};
      });
      if (overflow.documentWidth > width + 1) await capture(f, `overflow-${width}-${scale}`);
      assert.equal(overflow.documentWidth > width + 1, false, JSON.stringify(overflow));
      await expect(hook(f, 'preview-summary')).toBeVisible(); await capture(f, `review-${width}-${scale}`);
    }
    const receipt = await fixture(t, {longLabels: true}, width); await readyToApply(receipt);
    await hook(receipt, 'apply-btn').click(); await expect(hook(receipt, 'receipt-panel')).toBeVisible();
    await receipt.page.locator('#planDetails').evaluate(element => { element.open = true; });
    for (const scale of [100, 200]) {
      if (scale === 200) await doubleText(receipt.page);
      assert.equal(await receipt.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${width}/receipt${scale}`);
      await capture(receipt, `receipt-${width}-${scale}`);
    }
    await privateSafe(f); await privateSafe(receipt);
  }
});

test('the explicit confirmation and apply flow is operable using the keyboard', async t => {
  const f = await fixture(t); await loadPlan(f); await preview(f);
  await hook(f, 'reason').fill('Հորինված տեղային ստեղնաշարային ստուգում');
  await hook(f, 'confirm-change').focus(); await f.page.keyboard.press('Space');
  await expect(hook(f, 'confirm-change')).toBeChecked();
  await hook(f, 'prepare-btn').focus(); await f.page.keyboard.press('Enter');
  await expect(hook(f, 'recovery-download')).toBeFocused(); await downloadPacket(f);
  await hook(f, 'saved-recovery').focus(); await f.page.keyboard.press('Space');
  await hook(f, 'apply-btn').focus(); await f.page.keyboard.press('Enter');
  await expect(hook(f, 'receipt-panel')).toBeVisible(); await expect(f.page.locator('#receiptTitle')).toBeFocused();
  assert.deepEqual((await f.calls()).map(call => call.body.action), ['preview', 'commit']); await privateSafe(f);
});

async function monitoringReports(f) {
  const reports=await f.page.evaluate(async()=>{await window.__transitionReporter.settled();return window.__transitionFixture.reports;});
  assert.ok(reports.every(validateClientFailure));assert.ok(reports.every(report=>report.page==='content'&&report.operation==='admin_action'));
  assert.doesNotMatch(JSON.stringify(reports),/PRIVATE_REASON_CANARY|private |synthetic|fictional-refresh|78000000|session_id|access_token|requestId|fingerprint/);
  await privateSafe(f);return reports;
}
const reportingFixture=(t,seed={})=>fixture(t,{...seed,reporting:true});

test('monitoring known refusals and local input gates stay silent without retrying',async t=>{
  const cases=[['curriculum_transition_busy',503],['curriculum_transition_stale',409],['curriculum_transition_blocked',409],
    ['curriculum_transition_forbidden',403],['curriculum_transition_mfa_required',403],['rate_budget_unavailable',503],
    ['rate_limit_exceeded',429],['curriculum_transition_idempotency_conflict',409]];
  for(const action of ['preview','commit'])for(const[code,status]of cases){
    const f=await reportingFixture(t);if(action==='preview')await loadPlan(f);else await readyToApply(f);
    await f.page.evaluate(({action,code,status})=>window.__transitionFixture.next(action,{kind:'error',code,status}),{action,code,status});
    await hook(f,action==='preview'?'preview-btn':'apply-btn').click();
    if(action==='preview')await expect(hook(f,'preview-btn')).toBeEnabled();
    else await expect(hook(f,'confirm-recovery')).toBeVisible();
    assert.deepEqual(await monitoringReports(f),[]);assert.equal((await f.calls()).length,action==='preview'?1:2);
  }
  const f=await reportingFixture(t,{blocked:true});
  await hook(f,'plan-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await expect(hook(f,'operation-message')).toContainText('չեն համապատասխանում');
  await loadPlan(f);await hook(f,'preview-btn').click();await expect(hook(f,'blocker-list')).not.toBeEmpty();
  assert.deepEqual(await monitoringReports(f),[]);assert.equal((await f.calls()).length,1);
});

test('monitoring malformed successful preview reports only invalid response200',async t=>{
  const f=await reportingFixture(t);await loadPlan(f);await f.page.evaluate(()=>window.__transitionFixture.next('preview',{kind:'malformed'}));
  await hook(f,'preview-btn').click();await expect(hook(f,'operation-message')).not.toHaveText('Փոփոխությունը ստուգվում է…');
  await expect(hook(f,'preview-btn')).toBeEnabled();
  const reports=await monitoringReports(f);assert.equal(reports.length,1);assert.deepEqual(reports.map(({category,status})=>({category,status})),[{category:'invalid_response',status:200}]);
  await expect(hook(f,'prepare-btn')).toBeHidden();assert.equal((await f.calls()).length,1);
});

test('monitoring unexpected preview service and transport failures retain safe observed statuses',async t=>{
  for(const[behavior,category,status]of [[{kind:'error',code:'curriculum_transition_service_unavailable',status:503},'service_failure',503],[{kind:'throw'},'request_failed',0]]){
    const f=await reportingFixture(t);await loadPlan(f);await f.page.evaluate(behavior=>window.__transitionFixture.next('preview',behavior),behavior);
    await hook(f,'preview-btn').click();await expect(hook(f,'operation-message')).not.toHaveText('Փոփոխությունը ստուգվում է…');
    await expect(hook(f,'preview-btn')).toBeEnabled();
    assert.deepEqual((await monitoringReports(f)).map(({category,status})=>({category,status})),[{category,status}]);assert.equal((await f.calls()).length,1);
  }
});

test('monitoring uncertain commit outcomes report once and keep exact explicit recovery sticky through later busy refusal',async t=>{
  for(const[behavior,status]of [[{kind:'malformed'},200],[{kind:'error',code:'curriculum_transition_service_unavailable',status:503},503],[{kind:'throw'},0],[{kind:'lost'},0]]){
    const f=await reportingFixture(t),packet=await readyToApply(f);await f.page.evaluate(behavior=>window.__transitionFixture.next('commit',behavior),behavior);
    await hook(f,'apply-btn').click();await expect(hook(f,'confirm-recovery')).toBeVisible();await expect(hook(f,'plan-file')).toBeDisabled();
    let reports=await monitoringReports(f);assert.deepEqual(reports.map(({category,status})=>({category,status})),[{category:'write_unconfirmed',status}]);
    assert.equal((await f.calls()).length,2);
    await f.page.evaluate(()=>window.__transitionFixture.next('commit',{kind:'error',code:'curriculum_transition_busy',status:503}));
    await hook(f,'confirm-recovery').check();await hook(f,'continue-btn').click();await expect(hook(f,'confirm-recovery')).toBeVisible();
    await expect(hook(f,'new-plan-btn')).toBeDisabled();assert.equal((await monitoringReports(f)).length,1);
    await hook(f,'confirm-recovery').check();await hook(f,'continue-btn').click();await expect(hook(f,'receipt-panel')).toBeVisible();
    assert.equal((await monitoringReports(f)).length,1);const calls=await f.calls();assert.equal(calls.length,4);
    assert.deepEqual(calls[1].body,calls[2].body);assert.deepEqual(calls[2].body,calls[3].body);assert.deepEqual(calls[3].body.payload,packet.payload);
  }
});

test('monitoring aggregate metadata failures report one safe event and keep permission refusals silent',async t=>{
  const cases=[[{metadataError:true,metadataStatus:503},'service_failure',503],[{metadataThrow:true},'request_failed',0],
    [{metadataError:true,metadataStatus:403},null,403],[{metadataMalformed:true},'invalid_response',200],
    [{metadataCountMismatch:true},'invalid_response',200],[{metadataScopeMismatch:true},'invalid_response',200]];
  for(const[seed,category,status]of cases){
    const f=await reportingFixture(t,seed);await hook(f,'plan-file').setInputFiles({name:'plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(transitionPlan()))});
    await expect(hook(f,'operation-message')).toContainText('չեն հաստատվել');await expect(hook(f,'preview-btn')).toBeDisabled();
    const reports=await monitoringReports(f);assert.deepEqual(reports.map(({category,status})=>({category,status})),category?[{category,status}]:[]);
    assert.deepEqual(await f.calls(),[]);
  }
});

test('monitoring late metadata and business failures are discarded after account change or pagehide',async t=>{
  for(const phase of ['metadata','preview','commit'])for(const change of ['account','pagehide']){
    const f=await reportingFixture(t,{holdMetadataOnce:phase==='metadata'});
    if(phase==='metadata'){
      await hook(f,'plan-file').setInputFiles({name:'plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(transitionPlan()))});
      await f.page.waitForFunction(()=>window.__transitionFixture.pendingMetadata.length===1);
    }else{
      if(phase==='preview')await loadPlan(f);else await readyToApply(f);
      await f.page.evaluate(phase=>window.__transitionFixture.next(phase,{kind:'hold'}),phase);
      await hook(f,phase==='preview'?'preview-btn':'apply-btn').click();await f.page.waitForFunction(()=>window.__transitionFixture.pending.length===1);
    }
    await f.page.evaluate(change=>{if(change==='account')window.__transitionFixture.change({actorId:'78000000-0000-4000-8000-000000000002'});else dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));},change);
    await f.page.evaluate(phase=>{if(phase==='metadata')window.__transitionFixture.failMetadata();else window.__transitionFixture.reject(phase);},phase);
    await f.page.waitForTimeout(30);assert.deepEqual(await monitoringReports(f),[]);
  }
});

test('monitoring collector faults do not delay business state or multiply reporter listeners on metadata readers',async t=>{
  for(const seed of [{collectorFailure:true},{collectorStall:true}]){
    const f=await reportingFixture(t,seed);
    assert.equal(await f.page.evaluate(()=>window.__client===window.__haieduSupabaseClient),true);
    for(let programme=0;programme<3;programme++)await loadPlan(f,transitionPlan(programme));
    assert.deepEqual(await f.page.evaluate(()=>({reporters:globalThis[Symbol.for('haiedu.client-failure-reporters.v1')].reporters.size,listeners:window.__transitionFixture.listeners()})),{reporters:1,listeners:2});
    await f.page.evaluate(()=>window.__transitionFixture.next('preview',{kind:'error',code:'curriculum_transition_service_unavailable',status:503}));
    await hook(f,'preview-btn').click();await expect(hook(f,'operation-message')).not.toHaveText('Փոփոխությունը ստուգվում է…');
    await expect(hook(f,'preview-btn')).toBeEnabled();
    await expect.poll(()=>f.page.evaluate(()=>window.__transitionFixture.collectorAttempts.length)).toBe(1);
    assert.equal((await f.calls()).length,1);await f.page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    const reports=await monitoringReports(f);assert.equal(reports.length,1);
    assert.equal(await f.page.evaluate(()=>window.__transitionFixture.listeners()),1);
    assert.equal(await f.page.evaluate(()=>window.__transitionFixture.collectorAttempts.length),1);
  }
});

test('monitoring valid receipts and exact replay stay silent across every operation kind',async t=>{
  for(const[seed,plan]of [[{},transitionPlan()],[{},transitionPlan(1,'rollback')],[{firstActivation:true},firstActivationPlan()],[{},promotionPlan()]]){
    const f=await reportingFixture(t,seed),packet=await readyToApply(f,plan);await hook(f,'apply-btn').click();await expect(hook(f,'receipt-panel')).toBeVisible();
    assert.deepEqual(await monitoringReports(f),[]);
    await hook(f,'new-plan-btn').click();
    await hook(f,'recovery-file').setInputFiles({name:'replay.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
    await expect(hook(f,'confirm-recovery')).toBeVisible();await hook(f,'confirm-recovery').check();await hook(f,'continue-btn').click();
    await expect(hook(f,'receipt-panel')).toBeVisible();assert.deepEqual(await monitoringReports(f),[]);
    const calls=await f.calls();assert.equal(calls.length,3);assert.deepEqual(calls[1].body,calls[2].body);
  }
});
