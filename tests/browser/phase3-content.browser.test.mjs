// Run YEAR_COMPILED=1 after build:web to test the exact current browser release.
// All connections stay on loopback. The final test runs the real mutation handler
// against in-memory SQL. Auth and transport remain local doubles throughout.
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {mkdir, readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {dashboardFixture} from '../fixtures/content-dashboard-endpoint.mjs';
import {database,ids} from '../fixtures/phase3-db-harness.mjs';
import {endpoint} from '../fixtures/phase3-endpoint-harness.mjs';

const compiled = process.env.YEAR_COMPILED === '1';
const images = process.env.PHASE3_CONTENT_DIR;
let browser, server, buildId;
before(async () => {
  if (images) await mkdir(images, {recursive:true});
  if (compiled) ({buildId} = JSON.parse(await readFile('web-build/current.json', 'utf8')));
  server = await serveWeb(compiled ? 'dist-web' : 'web');
  browser = await chromium.launch({headless:true});
});
after(async () => { await browser?.close(); await server?.close(); });

function catalog() {
  const grade = {id:'g7', number:7, labelHy:'7-րդ դասարան'};
  const subject = {id:'s1', nameHy:'Փորձնական առարկա'};
  const program = {id:'p1', subjectId:subject.id, gradeId:grade.id, gradeNumber:grade.number,
    gradeLabelHy:grade.labelHy, subjectNameHy:subject.nameHy, versionLabel:'2026'};
  const units = ['Թվեր', 'Պատկերներ'].map((titleHy,i) => ({
    id:'u'+i, programId:program.id, code:'U'+i, titleHy, sequenceOrder:i+1,
  }));
  const items = units.flatMap((unit, i) => [1,2,3].map(j => ({
    id:unit.id+'i'+j, code:unit.code+'-Q0'+j, promptHy:'Փորձնական հարց '+j,
    type:'single_choice', versionNo:1, difficulty:2, itemFamily:'fixture', config:{},
    skill:{code:'SK-'+i, nameHy:'Հմտություն'}, reviewStatus:'needs_review', latestQa:null,
    curriculum:{program, unit, subject, grade},
  })));
  return {catalog:{programs:[program],units,subjects:[subject],grades:[grade]},items};
}

async function workspace(t, width, size, {dashboard,respond} = {}) {
  const page = await browser.newPage({viewport:{width, height:900}, reducedMotion:'reduce', serviceWorkers:'block'});
  const errors = [], writes = [], layout = [], {catalog:meta,items} = dashboard ?? catalog();
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === server.origin) return route.continue();
    errors.push('Nonlocal request');
    return route.abort();
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(layout, []);
  });
  let pending;
  function hold(action) {
    const gate = Promise.withResolvers();
    pending = {action, gate};
    return {started:() => expect.poll(() => pending === null).toBe(true), release:gate.resolve};
  }
  await page.exposeFunction('contentReply', async (name,body) => {
    if (respond) {
      try { return await respond(name,body); }
      catch (error) { errors.push(error.message); throw error; }
    }
    const action = body?.action ?? name;
    const item = items.find(i => i.id === body?.itemId);
    let result;
    if (name === 'get-content-quality-dashboard') {
      result = dashboard ?? {catalog:meta, items, stats:{totalItems:items.length,
        reviewQueue:items.filter(x => x.reviewStatus === 'needs_review').length}};
    } else if (name === 'get-content-review-history') {
      result = {item, reviews:[]};
    } else if (name === 'manage-content-quality' && action === 'get_item_detail') {
      result = {detail:{item, options:[{key:'A',contentHy:'Առաջին'},{key:'B',contentHy:'Երկրորդ'}],
        answerKey:{answer:'A'}, editing:{contentEditable:true}, misconceptions:[]}};
    } else if (name === 'manage-content-quality' && item &&
               ['save_content_revision','run_qa','approve'].includes(action)) {
      writes.push([action,item.id,item.versionNo]);
      if (action === 'save_content_revision') {
        item.promptHy = body.payload.promptHy;
        item.versionNo++;
        item.latestQa = null;
      } else if (action === 'run_qa') item.latestQa = {versionNo:item.versionNo,passed:true};
      else item.reviewStatus = 'approved';
      result = action === 'run_qa' ? {qa:{passed:true}} : {};
    } else {
      errors.push('Unexpected fixture request '+name+' '+action);
      throw Error('Unexpected content action');
    }
    const snapshot = structuredClone(result);
    if (pending?.action === action) {
      const slot = pending;
      pending = null;
      await slot.gate.promise;
    }
    return snapshot;
  });
  await page.addInitScript(({size,actor}) => {
    document.addEventListener('DOMContentLoaded', () => document.documentElement.style.fontSize = size+'px');
    let session = {user:{id:actor}};
    const listeners = [];
    window.endReview = () => {
      session = null;
      for (const fn of listeners) fn('SIGNED_OUT', null);
    };
    window.__haieduSupabaseClient = {
      auth:{
        getSession:async () => ({data:{session}}), getUser:async () => ({data:{user:session?.user}}),
        onAuthStateChange(fn) {
          listeners.push(fn);
          queueMicrotask(() => fn('INITIAL_SESSION',session));
          return {data:{subscription:{unsubscribe(){}}}};
        },
      },
      functions:{invoke:async (name,{body}) => {
        const data = await window.contentReply(name,body);
        window.replied = body?.action ?? name;
        return {data};
      }},
    };
  }, {size,actor:respond ? ids.actor : dashboard?.actor?.id ?? 'fictional-reviewer'});
  async function capture(stage, target) {
    const control = page.locator(target);
    await expect(control).toBeVisible();
    if (compiled) await expect(page.locator('meta[name=haiedu-build]')).toHaveAttribute('content',buildId);
    const bounds = await page.evaluate(async () => {
      await document.fonts.ready;
      return {width:document.documentElement.scrollWidth, size:getComputedStyle(document.documentElement).fontSize};
    });
    assert.equal(bounds.size, size+'px');
    if (bounds.width > width+1) layout.push({stage, ...bounds});
    if (images) {
      await control.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.screenshot({path:images+'/'+width+'-'+size+'-'+stage+'.png'});
    }
  }
  async function enter(selector) {
    const target = page.locator(selector);
    await expect(target).toBeVisible();
    await target.focus();
    await expect(target).toBeFocused();
    await page.keyboard.press('Enter');
  }
  return {page,hold,enter,writes,capture,items};
}

for (const [width,size] of [[1280,16],[390,16],[1280,32],[320,32]]) {
  test('content queue → revision → QA → decision → return and resume at '+width+'px/'+size+'px text',async t => {
    const {page,enter,hold,capture,items,writes} = await workspace(t,width,size);
    await page.goto(server.origin+'/content.html');
    await capture('home','#startReviewLink');
    await enter('#startReviewLink');
    await expect(page.locator('#queueList a')).toHaveCount(6);
    await enter('[data-queue=needs_review]');
    await page.locator('#queueSearch').fill('U0-');
    await expect(page.locator('#queueList a')).toHaveCount(3);
    await capture('queue','[data-review-item=u0i1]');
    const first = page.locator('[data-review-item=u0i1]');
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#queueSearch')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#reviewListPosition')).toContainText('1 / 3');
    await expect(page.locator('#approveBtn')).toBeDisabled();
    await enter('[data-item-tab-button=content]');
    const changed = 'Փորձնական հարցի երկրորդ տարբերակը';
    await page.locator('#editPromptHy').fill(changed);
    await expect(page.locator('#runQaBtn')).toBeDisabled();
    await capture('editor','#editPromptHy');
    let prompted = false;
    page.once('dialog', dialog => { prompted = true; return dialog.dismiss(); });
    await enter('#nextReviewItem');
    await expect(page.locator('#editPromptHy')).toHaveValue(changed);
    assert.ok(prompted);
    const save = hold('save_content_revision');
    await enter('#saveRevisionBtn');
    await save.started();
    await expect(page.locator('#saveRevisionBtn')).toBeDisabled();
    await expect(page.locator('#nextReviewItem')).toBeDisabled();
    await page.keyboard.press('Enter');
    save.release();
    await expect(page.locator('#runQaBtn')).toBeEnabled();
    await expect(page.locator('#approveBtn')).toBeDisabled();
    await enter('#runQaBtn');
    await expect(page.locator('#approveBtn')).toBeEnabled();
    await capture('qa','#approveBtn');
    await enter('#approveBtn');
    await expect(page.locator('#actionStatusTitle')).toContainText('բովանդակային հաստատում ունի');
    await expect(page.locator('#approveBtn')).toBeDisabled();
    assert.deepEqual(writes,[['save_content_revision','u0i1',1],['run_qa','u0i1',2],['approve','u0i1',2]]);
    assert.equal(items[0].promptHy,changed);
    await enter('#nextReviewItem');
    await expect(page.locator('.detail-heading h2')).toHaveText('U0-Q02');
    await expect(page.locator('#reviewListPosition')).toContainText('2 / 3');
    await expect(page.locator('#approveBtn')).toBeDisabled();
    await enter('#returnToReviewList');
    await expect(page.locator('#queueSearch')).toHaveValue('U0-');
    await expect(page.locator('[data-queue=needs_review]')).toHaveClass(/active/);
    await expect(page.locator('#queueList a')).toHaveCount(2);
    await expect(page.locator('[data-review-item=u0i1]')).toHaveCount(0);
    await page.goto(server.origin+'/content.html');
    await expect(page.locator('.content-resume-code')).toHaveText('U0-Q02');
    await capture('resume','#resumeReviewLink');
    await enter('#resumeReviewLink');
    await expect(page.locator('.detail-heading h2')).toHaveText('U0-Q02');
    await expect(page.locator('#reviewListPosition')).toContainText('2 / 3');
  });
}

test('late content QA reply cannot restore the signed-out item or enable approval',async t => {
  const {page,enter,hold,writes} = await workspace(t,390,16);
  await page.goto(server.origin+'/content-review.html');
  await enter('[data-review-item=u0i1]');
  await expect(page.locator('#runQaBtn')).toBeEnabled();
  const qa = hold('run_qa');
  await enter('#runQaBtn');
  await qa.started();
  await expect(page.locator('#nextReviewItem')).toBeDisabled();
  await page.evaluate(() => window.endReview());
  await expect(page.locator('#console')).toBeHidden();
  qa.release();
  await page.waitForFunction(() => window.replied === 'run_qa');
  await expect(page.locator('#console')).toBeHidden();
  await expect(page.locator('#approveBtn')).toBeHidden();
  await expect(page.locator('#detailPanel')).not.toContainText('U0-Q01');
  assert.deepEqual(writes,[['run_qa','u0i1',1]]);
});

test('the bank opens the last item from a paged 1,105-row dashboard and restores the search',async t => {
  // Exercise the real handler with local PostgREST substitutes. Its response
  // crosses the browser fixture boundary unchanged. Details remain synthetic.
  const fixture = dashboardFixture({count:1105});
  const {status,body} = await fixture.call();
  assert.equal(status,200);
  assert.equal(body.items.length,1105);
  const {page,enter,capture,writes} = await workspace(t,390,16,{dashboard:body});
  await page.goto(server.origin+'/content-bank.html');
  await expect(page.locator('#itemRows tr')).toHaveCount(1105);
  await page.locator('#searchInput').fill('QA-01104');
  const rows = page.locator('#itemRows tr:visible');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('QA-01104');
  await capture('bank','#searchInput');
  await rows.first().focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.detail-heading h2')).toHaveText('QA-01104');
  await expect(page.locator('#reviewListPosition')).toContainText('1 / 1');
  await expect(page.locator('#nextReviewItem')).toBeDisabled();
  await enter('#returnToReviewList');
  await expect(page.locator('#searchInput')).toHaveValue('QA-01104');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('QA-01104');
  assert.deepEqual(writes,[]);
});

test('editor preserves the release hold through SQL revision, QA, approval and reload',async t => {
  const db = await database();
  t.after(() => db.close());
  const editor = await endpoint(db,'manage-content-quality');
  const dashboard = dashboardFixture({count:0});
  const changes = [];
  async function respond(name,body) {
    if (name === 'manage-content-quality') {
      assert.equal(body.itemId,ids.item);
      if (body.action !== 'get_item_detail') changes.push(body.action);
      const result = await editor.call(body);
      assert.equal(result.status,200,body.action+' '+result.body?.error);
      return result.body;
    }
    if (name === 'get-content-quality-dashboard') {
      // Translate just the fixture's PostgREST join. The dashboard handler
      // determines the current QA and review on every forced refresh.
      const query = async sql => (await db.query(sql,[ids.item])).rows;
      dashboard.rows.items = await query('select i.*,to_jsonb(s) as skills from items i join skills s on s.id=i.skill_id where i.id=$1');
      for (const table of ['item_reviews','item_versions','item_qa_runs']) {
        dashboard.rows[table] = await query('select * from '+table+' where item_id=$1');
      }
      const result = await dashboard.call();
      assert.equal(result.status,200);
      return result.body;
    }
    assert.equal(name,'get-content-review-history');
    return {item:{reviewStatus:dashboard.rows.items[0].review_status},reviews:[]};
  }
  const {page,enter,capture} = await workspace(t,1280,16,{respond});
  const prompt = 'Փորձնական փոփոխված հարց';
  await page.goto(server.origin+'/content-item.html?id='+ids.item);
  await enter('[data-item-tab-button=content]');
  await page.locator('#editPromptHy').fill(prompt);
  await enter('#saveRevisionBtn');
  await expect(page.locator('#runQaBtn')).toBeEnabled();
  await expect(page.locator('#approveBtn')).toBeDisabled();
  await enter('#runQaBtn');
  await expect(page.locator('#approveBtn')).toBeEnabled();
  await enter('#approveBtn');
  await expect(page.locator('#actionStatusTitle')).toContainText('բովանդակային հաստատում ունի');
  await page.reload();
  await enter('[data-item-tab-button=content]');
  await expect(page.locator('#editPromptHy')).toHaveValue(prompt);
  await expect(page.locator('#approveBtn')).toBeDisabled();
  await capture('reloaded','#actionStatusTitle');
  await expect(page.locator('#actionStatusTitle')).toContainText('բովանդակային հաստատում ունի');
  assert.deepEqual(changes,['save_content_revision','run_qa','approve']);
  const [row] = (await db.query('select * from items where id=$1',[ids.item])).rows;
  assert.equal(row.version_no,5);
  assert.equal(row.prompt_hy,prompt);
  assert.equal(row.validation_state,'sme_reviewed');
  assert.equal(row.review_status,'approved');
  assert.equal(row.config.pilot_ready,false);
  assert.equal(row.config.learnerVisible,false);
  const runs = (await db.query('select passed from item_qa_runs where item_id=$1 and version_no=5',[ids.item])).rows;
  assert.deepEqual(runs,[{passed:true}]);
  const reviews = (await db.query('select * from item_reviews where item_id=$1 and version_no=5',[ids.item])).rows;
  assert.equal(reviews.length,1);
});
