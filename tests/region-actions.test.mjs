import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {changeRegions, readRegionReport, readRegions} from '../supabase/functions/_shared/region-actions.mjs';
const id = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const database = reply => { const calls = []; return {calls, rpc: async (name, args) => { calls.push([name, args]); return reply; }}; };

test('region requests are checked first, and the actor and extra fields never come from the request', async () => {
  const admin = database({data: {ok: true}, error: null});
  for (const body of [{}, {operation: 'constructor'}, {operation: 'create'}, {operation: 'set_school', schoolId: id(1)}, {operation: 'set_school', schoolId: 'x', regionId: null},
    {operation: 'grant', membershipId: id(1), days: 30}, {operation: 'revoke'}, {operation: 'publish', year: '2026'}, {operation: 'overview'}])
    assert.equal((await changeRegions(admin, id(8), body)).status, 400, JSON.stringify(body));
  for (const body of [{operation: 'publish', year: 2026}, {operation: 'schools', regionId: 'x'}, {operation: 'schools', page: 0}, {operation: 'region'}])
    assert.equal((await readRegions(admin, id(8), body)).status, 400, JSON.stringify(body));
  assert.equal(admin.calls.length, 0);
  await changeRegions(admin, id(8), {operation: 'set_school', schoolId: id(1), regionId: null, p_actor: id(7), extra: 1});
  await readRegions(admin, id(8), {operation: 'schools'});
  await readRegionReport(admin, id(8), id(9));
  assert.deepEqual(admin.calls, [['service_regions_v1', {p_actor: id(8), p_action: 'set_school', p_input: {schoolId: id(1), regionId: null}}],
    ['service_regions_v1', {p_actor: id(8), p_action: 'schools', p_input: {regionId: null, page: 1, search: ''}}], ['service_region_report_v1', {p_actor: id(8), p_school: id(9)}]]);
});

test('known refusals are passed on, and other failures reveal nothing', async t => {
  t.mock.method(console, 'error', () => {});
  const ask = error => changeRegions(database({data: null, error}), id(8), {operation: 'create', name: 'A'});
  assert.deepEqual(await ask({message: 'region_name_taken'}), {status: 409, body: {error: 'region_name_taken'}});
  assert.deepEqual(await ask({message: 'relation secret'}), {status: 500, body: {error: 'region_request_failed'}});
  assert.deepEqual(await readRegions(database({data: null, error: null}), id(8), {operation: 'region', regionId: id(1)}), {status: 404, body: {error: 'region_unavailable'}});
  const sql = await read('supabase/releases/regions-1/forward.sql'), handler = await read('supabase/functions/_shared/region-actions.mjs');
  const raised = new Set([...sql.matchAll(/raise exception '([a-z_]+)'/g)].map(match => match[1]));
  for (const internal of ['region_report_fixed', 'region_action_unknown']) raised.delete(internal);
  assert.equal(raised.size, 13);
  for (const name of raised) assert.ok(handler.includes(name + ':'), name);
});

test('regions sit behind the existing gates: second step for the master admin, school membership for the report', async () => {
  for (const [file, call] of [['get-admin-dashboard', 'readRegions('], ['manage-admin-account', 'changeRegions(']]) {
    const source = await read(`supabase/functions/${file}/index.ts`);
    assert.ok(source.indexOf('"mfa_required"') < source.indexOf(call + 'admin, actorId, body)') && source.includes(call + 'admin, actorId, body)'), file);
  }
  const school = await read('supabase/functions/manage-school-academic-year/index.ts');
  assert.ok(school.indexOf('"school_unavailable"') < school.indexOf('readRegionReport(admin, actor, body.schoolId)') && school.includes('readRegionReport(admin, actor, body.schoolId)'));
});
