import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {inventory, runStages, stages, verify} from '../scripts/check-local-release.mjs';
import {yearBrowserBackend} from './fixtures/year-browser-backend.mjs';
import {yearEdge, installYearBackend, endpoint} from './fixtures/year-edge.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {rateEndpoint} from './fixtures/rate-budget-endpoint.mjs';

test('candidate pins include all SQL in order and classify inventory separately', () => {
  const current = inventory();
  verify(undefined, current);
  assert.deepEqual(current.steps.filter(step => step.purpose === 'read-only').map(step => step.file),
    ['sprint-18-5/00-legacy-inventory.sql']);
  assert.ok(current.steps.every(step => !/template|restore/.test(step.file)));
  for (const edit of [
    steps => steps.pop(),
    steps => steps.splice(1, 0, steps[0]),
    steps => steps.reverse(),
    steps => { steps.find(step => step.purpose === 'read-only').purpose = 'forward'; },
    steps => { steps.at(-1).sha256 = '0'.repeat(64); },
  ]) {
    const wrong = structuredClone(current);
    edit(wrong.steps);
    assert.throws(() => verify(wrong, current), /candidate|release SQL|purpose/);
  }
});

test('staging resolution keeps source declarations distinct from offline pins', () => {
  const current = inventory();
  const {handlersBySourceVersion:handlers, stagingResolution:versions} = current.sdk;
  assert.equal(versions['2'], '2.118.0');
  assert.equal(versions['2.95.0'], '2.95.0');
  assert.deepEqual(handlers['2.95.0'], ['get-learning-context']);
  for (const route of ['academic-year-workspace', 'institutional-beta'])
    assert.ok(handlers['2.118.0'].includes(route));
  const names = Object.values(handlers).flat();
  assert.equal(names.length, new Set(names).size);
  const missing = structuredClone(current);
  missing.sdk.handlersBySourceVersion['2.118.0'].pop();
  assert.throws(() => verify(missing, current), /release inputs/);
});

test('the local runner stops at the first failure and compiles before role journeys', () => {
  const completed = [];
  assert.throws(() => runStages(stage => {
    completed.push(stage);
    if (stage.args.includes('tests/local-release-ordered.mjs')) throw Error('failed install');
  }), /failed install/);
  assert.ok(!completed.some(stage => stage.compiled));
  const commands = stages.flatMap(stage => stage.args.filter(file => file.endsWith('.mjs')));
  for (const file of commands) assert.ok(existsSync(file), file);
  for (const file of ['tests/local-release-bundles.mjs', 'tests/intervention-postgrest.mjs', 'tests/analytics24-postgrest.mjs', 'tests/national-full.mjs', 'tests/year-postgrest.mjs', 'tests/beta-postgrest.mjs',
    'tests/beta-onboarding.mjs', 'tests/national-postgrest.mjs']) assert.ok(commands.includes(file));
  const compile = stages.findIndex(stage => stage.args.includes('scripts/build-web-assets.mjs'));
  assert.ok(compile >= 0);
  for (const role of ['year-roles', 'beta-onboarding', 'student-year-navigation', 'written-work',
    'phase3-course-return', 'phase3-subjects', 'phase3-content', 'phase3-administration']) {
    const i = stages.findIndex(stage => stage.args.includes('tests/browser/' + role + '.browser.test.mjs'));
    assert.ok(i > compile && stages[i].compiled);
  }
});

test('the same school crosses missing year RPC, installed service and disabled discovery without losing its legacy dashboard', async t => {
  const backend = await yearBrowserBackend({conflict:false});
  t.after(() => backend.close());
  const {db} = backend;
  const dashboards = [
    [16, 'get-student-dashboard', {navigation:true}],
    [13, 'get-teacher-dashboard', {readMode:'directory'}],
    [11, 'manage-school-academic-year', {action:'list', schoolId:id(1)}],
  ];
  const original = new Map();
  const lookup = 'service_year_access_185';
  for (const [actor, name, body] of dashboards) {
    const old = yearEdge(db, actor, {mode:'off'});
    const response = await old.post(name, body);
    assert.equal(response.status, 200, name);
    assert.ok(!old.calls.includes(lookup));
    original.set(name, response);

    // No injected error. This database is still at the pre-backend milestone.
    const early = yearEdge(db, actor);
    assert.equal((await early.post(name, body)).status, 503, name);
    assert.ok(early.calls.includes(lookup));
  }
  await installYearBackend(db);
  for (const [actor, name, body] of dashboards) {
    const ready = yearEdge(db, actor);
    const result = await ready.post(name, body);
    assert.equal(result.status, 200, name);
    assert.deepEqual(result.body.yearAccess, {actorId:id(actor), schoolId:id(1)});
    assert.equal((await ready.post(endpoint, {action:'workspace', schoolId:id(1)})).status, 200);
    const disabled = yearEdge(db, actor, {mode:'off'});
    assert.deepEqual(await disabled.post(name, body), original.get(name));
    assert.equal((await disabled.post(endpoint, {action:'workspace', schoolId:id(1)})).status, 503);
    assert.ok(!disabled.calls.includes(lookup));
  }
});

// This dashboard is outside the staging registry. Exercise its real handler
// with the existing local provider double and a synthetic, empty audit page.
test('the platform administrator can load an empty audit view in the local handler', async () => {
  const api = rateEndpoint('get-admin-dashboard', {from(table) {
    if (table === 'profiles') return {
      select(){return this;}, eq(){return this;},
      maybeSingle:async () => ({data:{role:'admin', account_status:'active'}}),
    };
    assert.equal(table, 'security_audit_log');
    return {select(){return this;}, order(){return this;}, limit:async () => ({data:[]})};
  }}, {mode:'off'});
  const response = await api.call({view:'audit'});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.actor.role, 'admin');
  assert.deepEqual(body.auditEvents, []);
  assert.deepEqual(api.messages, []);
});
