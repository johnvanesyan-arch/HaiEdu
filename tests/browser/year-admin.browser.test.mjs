import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';
import {yearBrowserBackend} from '../fixtures/year-browser-backend.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';

// Real Chromium and the candidate commands backed by synthetic local PostgreSQL.
// No hosted dashboard, external API or signed-in session is involved.
const origin = 'https://school-year.test';
const documentHtml = `<!doctype html>
<html lang="hy">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Ուսումնական տարիներ · Դպրոցի ադմինիստրատոր</title>
  ${['tokens','base','styles','school-admin','year-workspace'].map(name =>
    `<link rel="stylesheet" href="./${name}.css">`).join('\n')}
</head>
<body class="school-admin-page" data-role-workspace="school">
  <main class="shell school-admin-shell"><section id="root" class="year-slot"></section></main>
  <script type="module">
    import {mountYearWorkspace} from './year-workspace.mjs';
    window.disposeYear = await mountYearWorkspace({
      root: document.querySelector('#root'), role: 'school_admin', schoolId: '${id(1)}',
      command: body => window.yearRequest(body)
    });
  </script>
</body></html>`;
let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => { await browser?.close(); });

async function adminPage(t, {loseReceipt, conflict = false} = {}) {
  const backend = await yearBrowserBackend({conflict});
  const failures = [], calls = [];
  let context;
  t.after(async () => {
    try { await context?.close(); }
    finally { await backend.close(); }
    assert.deepEqual(failures, []);
  });
  context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => failures.push(error.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/fixture')
      return route.fulfill({contentType: 'text/html', body: documentHtml});
    if (url.origin === origin && /^\/[a-z0-9_.-]+\.(css|mjs)$/.test(url.pathname)) {
      const body = await readFile(new URL('../../web' + url.pathname, import.meta.url)).catch(() => null);
      if (body) return route.fulfill({contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', body});
    }
    failures.push('Unexpected or missing resource ' + url.origin + url.pathname);
    return route.abort();
  });
  await page.exposeFunction('yearRequest', async body => {
    const result = await backend.command(11, body);
    calls.push({body, result});
    if (body.action === loseReceipt && result.status === 200) {
      loseReceipt = undefined; // The write committed, but the first response never arrived.
      return {status: 503, error: 'year_service_unavailable'};
    }
    return result;
  });
  await page.goto(origin + '/fixture');
  const control = name => page.getByTestId(name);
  await expect(control('year-create')).toBeVisible();
  const callsFor = action => calls.filter(c => c.body.action === action);
  async function read(actor, action, args = {}) {
    const result = await backend.command(actor, {action, schoolId: id(1), ...args});
    assert.equal(result.status, 200, action + ' ' + result.error);
    return result.data;
  }
  return {page, control, callsFor, read, db: backend.db};
}

// Double each computed font and line height together, including fixed-pixel
// styles. Restore the exact inline styles before continuing the interaction.
async function checkReflow(page, screen) {
  for (const width of [320, 1280]) {
    await page.setViewportSize({width, height: 900});
    const measurements = await page.evaluate(async () => {
      await document.fonts.ready;
      const snapshot = () => ({
        viewport: innerWidth, document: document.documentElement.scrollWidth,
        root: document.querySelector('#root').clientWidth, content: document.querySelector('#root').scrollWidth,
        overflow: [...document.querySelectorAll('#root *')]
          .filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 1 && !n.matches('select,input,textarea'))
          .map(n => [n.dataset.testid || n.className || n.tagName, n.clientWidth, n.scrollWidth]).slice(-15)
      });
      const normal = snapshot();
      const sizes = [...document.querySelectorAll('body, body *')].filter(n => n instanceof HTMLElement)
        .map(n => ({n, css: n.style.cssText, font: parseFloat(getComputedStyle(n).fontSize),
          line: parseFloat(getComputedStyle(n).lineHeight)}));
      for (const {n, font, line} of sizes) {
        n.style.setProperty('font-size', font * 2 + 'px', 'important');
        if (Number.isFinite(line)) n.style.setProperty('line-height', line * 2 + 'px', 'important');
      }
      const doubled = snapshot();
      for (const {n, css} of sizes) n.style.cssText = css;
      return {normal, doubled};
    });
    for (const [size, m] of Object.entries(measurements)) {
      assert.ok(m.root > 0 && m.document <= m.viewport + 1 && m.content <= m.root + 1,
        `${screen}, ${width}px, ${size} text: ${JSON.stringify(m)}`);
    }
  }
}

test('School admin · create a draft year and link a continuing class without changing current placements', async t => {
  const {page, control, callsFor, read} = await adminPage(t);
  const original = await read(11, 'workspace');
  const end = Date.parse(original.drafts.at(-1).endsOn);
  const afterEnd = days => new Date(end + days * 86400000).toISOString().slice(0, 10);
  // The last date still belongs to the existing draft. Correcting the start
  // date must keep the same school and leave just one new draft.
  await control('year-label').fill('Նոր ուսումնական տարի');
  await control('year-start').fill(afterEnd(0));
  await control('year-end').fill(afterEnd(365));
  await control('year-create').click();
  await expect(page.getByRole('status')).toContainText('համընկնում');
  await expect(control('year-target').locator('option')).toHaveCount(original.drafts.length);
  await expect(control('year-label')).toHaveValue('Նոր ուսումնական տարի');
  await control('year-start').fill(afterEnd(1));
  await checkReflow(page, 'Draft year setup');
  await control('year-create').click();
  await expect(control('year-target').locator('option')).toHaveCount(original.drafts.length + 1);
  assert.deepEqual(callsFor('setupYear').map(call => call.result.status), [409, 200]);
  const {yearId} = callsFor('setupYear')[1].result.data;
  await expect(control('year-target')).toHaveValue(yearId);
  await control('year-grade').selectOption(id(42));
  await control('year-designation').selectOption('C');
  await control('year-source').selectOption(id(61));
  await control('year-add-class').click();
  await expect(page.getByText('7A → 8C', {exact: true})).toBeVisible();
  assert.equal(callsFor('setupClass').length, 1);
  const updated = await read(11, 'workspace');
  assert.equal(updated.context.yearId, id(31));
  assert.deepEqual(updated.students, original.students);
  assert.deepEqual(updated.groups.filter(g => g.yearId === yearId), [{
    id: callsFor('setupClass')[0].result.data.schoolClassId, yearId,
    gradeId: id(42), grade: 8, designation: 'C', sourceClassId: id(61)
  }]);
});

test('School admin · preview a classroom conflict, edit the decision and hand over the enrolled class once', async t => {
  const {page, control, callsFor, read} = await adminPage(t, {conflict: true});
  await control('year-claims').click();
  await expect(control('claim-review')).toHaveCount(1);
  await checkReflow(page, 'Classroom conflict list');
  const [claim] = callsFor('claims')[0].result.data;
  await control('claim-search').fill('չկա');
  await expect(control('claim-review')).toHaveCount(0);
  await control('claim-search').fill('Մաթեմատիկա');
  await control('claim-review').click();
  await expect(control('claim-decision')).toBeVisible();
  const detail = callsFor('reviewClaim')[0].result.data;
  assert.equal(detail.caseId, claim.id);
  assert.equal(detail.impact.activeEnrollments, 1);
  await expect(page.getByText(detail.incumbentName, {exact: true})).toBeVisible();
  await expect(page.getByText(detail.requesterName, {exact: true})).toBeVisible();
  await checkReflow(page, 'Classroom conflict review');

  await control('claim-decision').selectOption('retain');
  await control('claim-reason').fill('   ');
  await control('claim-preview').click();
  await expect(control('claim-confirm')).toHaveCount(0);
  const reason = 'Հաստատված դասաբաշխման համաձայն';
  await control('claim-reason').fill(reason);
  await control('claim-preview').click();
  await control('claim-edit').click();
  await expect(control('claim-reason')).toHaveValue(reason);
  await control('claim-decision').selectOption('handover');
  await control('claim-preview').click();
  await expect(page.getByText(reason, {exact: true})).toBeVisible();
  await expect(page.getByText(/Ակտիվ գրանցումները կփոխանցվեն/)).toBeVisible();
  await checkReflow(page, 'Teacher handover confirmation');
  assert.equal(callsFor('resolveClaim').length, 0);
  await control('claim-confirm').click();
  await expect(page.getByText('Այս կարգավիճակով դեպքեր չկան։')).toBeVisible();
  assert.deepEqual(callsFor('resolveClaim').map(call => call.body), [{
    action: 'resolveClaim', schoolId: id(1), caseId: claim.id, revision: detail.revision, decision: 'handover', reason
  }]);
  await control('claim-status').selectOption('handover');
  await control('claim-review').click();
  await expect(page.getByText(reason, {exact: true})).toBeVisible();
  await expect(control('claim-confirm')).toHaveCount(0);
  await expect(control('claim-decision')).toHaveCount(0);
  assert.equal((await read(13, 'workspace')).context.summary.classes.length, 0);
  assert.equal((await read(14, 'workspace')).context.summary.classes.length, 1);
  const {subjects} = (await read(16, 'workspace')).context.summary;
  assert.equal(subjects.find(s => s.subjectId === id(51)).state, 'enrolled');
});

test('School admin · after a lost conflict receipt, recheck the decided case without repeating the mutation', async t => {
  const {page, control, callsFor} = await adminPage(t, {conflict: true, loseReceipt: 'resolveClaim'});
  await control('year-claims').click();
  await control('claim-review').click();
  await control('claim-decision').selectOption('retain');
  const reason = 'Դասավանդող ուսուցիչը հաստատված է';
  await control('claim-reason').fill(reason);
  await control('claim-preview').click();
  await control('claim-confirm').click();
  await expect(control('claim-retry')).toBeVisible();
  await expect(control('claim-confirm')).toHaveCount(0);
  await control('claim-retry').click();
  await expect(page.getByText(reason, {exact: true})).toBeVisible();
  await expect(control('claim-decision')).toHaveCount(0);
  assert.equal(callsFor('resolveClaim').length, 1);
  assert.deepEqual(callsFor('reviewClaim').map(call => call.result.data.status), ['open', 'retain']);
});

test('School admin · preview mixed progression, recover a staged batch and activate with an outstanding subject', async t => {
  const {page, control, callsFor, read, db} = await adminPage(t, {loseReceipt: 'stage'});
  await db.query(`insert into public.learning_sessions(id,school_id,academic_year_id,student_id,mode,status)
    values ($1,$2,$3,$4,'diagnostic','active')`, [id(170), id(1), id(31), id(16)]);
  await control('year-progress').click();
  await expect(control('year-outcome')).toHaveCount(3);
  const {students} = callsFor('workspace')[0].result.data;
  const student = n => students.find(s => s.id === id(n));
  const row = n => page.getByRole('group').filter({hasText: student(n).name});
  await expect(row(16).getByTestId('year-outcome')).toHaveValue('promote');
  await expect(row(16).getByTestId('year-destination')).toHaveValue(id(62));
  await row(16).getByText('Առարկաներ (0)', {exact: true}).click();
  await row(16).getByRole('checkbox', {name: 'Մաթեմատիկա'}).check();
  await row(17).getByTestId('year-outcome').selectOption('repeat');
  await row(17).getByTestId('year-destination').selectOption(id(63));
  await row(18).getByTestId('year-outcome').selectOption('pending');
  await expect(row(18).getByTestId('year-destination')).toHaveCount(0);
  await checkReflow(page, 'Progression decisions and subject selection');

  // A search affects only the visible list. All decisions still reach review.
  await control('year-search').fill(student(18).name);
  await expect(control('year-outcome')).toHaveCount(1);
  await control('year-preview').click();
  await expect(control('year-preserve')).toBeVisible();
  const plan = callsFor('preview')[0].result.data;
  assert.deepEqual(plan.outcomes, {promote: 1, repeat: 1, pending: 1});
  assert.equal(plan.pendingSubjects, 1);
  assert.equal(callsFor('page')[0].result.data.length, 3);
  await expect(page.getByText('Առարկաներ՝ Մաթեմատիկա', {exact: true})).toBeVisible();
  await expect(page.getByText(/Դեռ որոշում չունեցող սովորողներ՝ 1/)).toBeVisible();
  await expect(page.getByText(/ընդգրկվելու սպասող հայտեր՝ 1/)).toBeVisible();
  await expect(control('year-confirm')).toBeDisabled();
  await checkReflow(page, 'Progression preview and unfinished work');
  await control('year-preserve').check();
  await control('year-confirm').click();
  await expect(control('year-stage')).toBeEnabled();
  assert.equal(callsFor('confirm')[0].body.revision, plan.revision);
  assert.equal(callsFor('confirm')[0].body.preserveUnfinished, true);
  await control('year-stage').click();
  await expect(control('year-stage')).toHaveText('Կրկին ստուգել նույն խումբը');
  await expect(control('year-stage')).toBeEnabled();
  await expect(control('year-activate')).toHaveCount(0);
  assert.equal(callsFor('stage').length, 1);
  await control('year-stage').click();
  await expect(control('year-activate')).toBeDisabled();
  const attempts = callsFor('stage');
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].body.limit, 100);
  assert.equal(attempts[0].result.data.processed, 3);
  assert.deepEqual(attempts[1], attempts[0], 'Manual retry reuses the same request ID and receives the same batch');
  assert.equal((await read(16, 'workspace')).context.yearId, id(31));
  await checkReflow(page, 'Staged year awaiting activation');
  await control('year-activation-check').check();
  await control('year-activate').click();
  await expect(control('year-create')).toBeVisible();
  assert.equal(callsFor('activate').length, 1);
  assert.equal(callsFor('activate')[0].body.revision, plan.revision);
  const {context, activePlan} = await read(11, 'workspace');
  assert.equal(context.yearId, id(32));
  assert.equal(context.summary.placementCount, 2);
  assert.equal(context.summary.pendingDecisions, 1);
  assert.equal(activePlan, null);
  await expect(page.getByRole('heading', {name: context.label, exact: true})).toBeVisible();
  assert.equal((await read(16, 'workspace')).context.summary.grade, 8);
  assert.equal((await read(17, 'workspace')).context.summary.grade, 7);
  assert.equal((await read(16, 'context', {historyYearId: id(31)})).readOnly, true);
  assert.deepEqual((await db.query(`select subject_id, status, reason from private.placement_subject_intents
    where academic_year_id=$1`, [id(32)])).rows, [{subject_id: id(51), status: 'pending', reason: 'classroom_missing'}]);
  assert.deepEqual((await db.query(`select event, count(*)::int n from private.progression_audit
    where plan_id=$1 and event in ('activate','stage_decision') group by event order by event`, [plan.planId])).rows,
    [{event: 'activate', n: 1}, {event: 'stage_decision', n: 3}]);
  assert.equal((await db.query('select status from learning_sessions where id=$1', [id(170)])).rows[0].status, 'active');
});

test('School admin · resume a staged plan after reload and explicitly withdraw it with the current roster intact', async t => {
  const {page, control, callsFor, read} = await adminPage(t);
  const original = await read(11, 'workspace');
  await control('year-progress').click();
  await control('year-preview').click();
  await control('year-confirm').click();
  await control('year-stage').click();
  await expect(control('year-activate')).toBeVisible();
  await page.reload();
  await expect(control('year-activate')).toBeDisabled();
  await control('year-inspect').click();
  await expect(page.getByRole('heading', {name: 'Փոխադրման նախադիտում'})).toBeVisible();
  assert.equal(callsFor('preview').length, 1);
  assert.equal(callsFor('page').length, 2);
  await expect(control('year-withdraw')).toBeDisabled();
  await control('year-withdraw-check').check();
  await control('year-withdraw').click();
  await expect(control('year-preview')).toBeVisible();
  assert.equal(callsFor('withdraw').length, 1);
  assert.equal(callsFor('activate').length, 0);
  const updated = await read(11, 'workspace');
  assert.equal(updated.activePlan, null);
  assert.equal(updated.context.yearId, original.context.yearId);
  assert.deepEqual(updated.students, original.students);
});
