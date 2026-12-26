import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runClassPupilAction, runSchoolYearAction} from '../supabase/functions/_shared/school-year-actions.mjs';
const id = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const database = (...replies) => { const calls = []; return {calls, rpc: async (name, args) => { calls.push([name, args]); return replies.length > 1 ? replies.shift() : replies[0]; }}; };
const pause = async () => {};

test('requests are checked before the database, and the actor and school never come from the request', async () => {
  const admin = database({data: 1, error: null});
  const change = {membershipId: id(1), version: 0, outcome: 'grade', gradeId: id(2), classLabel: 'Ա'};
  for (const body of [{action: 'place', yearId: id(3), changes: []}, {action: 'place', yearId: id(3), changes: [{...change, version: -1}]},
    {action: 'place', yearId: id(3), changes: [{...change, gradeId: undefined}]}, {action: 'place', yearId: id(3), changes: Array(201).fill(change)},
    {action: 'place', yearId: id(3), changes: [null]}, {action: 'start', yearId: id(3)}, {action: 'prepare', label: 'x', startsOn: 'soon', endsOn: '2027-05-31'},
    {action: 'offer_transfer', membershipId: 'x', schoolCode: 'A'}, {action: 'accept_transfer', transferId: id(4), reference: ''}])
    assert.equal((await runSchoolYearAction(admin, id(8), id(9), body, pause)).status, 400, JSON.stringify(body).slice(0, 80));
  assert.equal(admin.calls.length, 0);
  const result = await runSchoolYearAction(admin, id(8), id(9), {action: 'place', yearId: id(3), changes: [change], p_actor: id(7), schoolId: id(6)}, pause);
  assert.deepEqual(result, {status: 200, body: {saved: 1}});
  assert.deepEqual(admin.calls, [['service_place_school_pupils_v1', {p_actor: id(8), p_school: id(9), p_year: id(3), p_changes: [change]}]]);
  for (const action of ['list', 'create', 'archive', 'constructor', undefined]) assert.equal(await runSchoolYearAction(admin, id(8), id(9), {action}, pause), null);
  assert.equal((await runClassPupilAction(admin, id(8), {action: 'add_pupils', classId: id(1), assignmentId: id(2), membershipIds: Array(61).fill(id(3))}, pause)).status, 400);
  for (const action of ['create', 'rename', 'archive', 'activate']) assert.equal(await runClassPupilAction(admin, id(8), {action}, pause), null);
});

test('the choice to start a course again reaches the database only when it was made', async () => {
  const change = {membershipId: id(1), version: 0, outcome: 'grade', gradeId: id(2), classLabel: ''}, admin = database({data: 1, error: null});
  const place = extra => runSchoolYearAction(admin, id(8), id(9), {action: 'place', yearId: id(3), changes: [{...change, ...extra}]}, pause);
  assert.equal((await place({startAgain: 'yes'})).status, 400);
  for (const extra of [{startAgain: true}, {startAgain: false}, {}]) assert.equal((await place(extra)).status, 200);
  assert.deepEqual(admin.calls.map(([, args]) => args.p_changes[0]), [{...change, startAgain: true}, {...change, startAgain: false}, change]);
});

test('a pupil who starts again is never measured by earlier work', async () => {
  // Reads of everything a pupil did use the current-start views; reads of one named session keep using the table.
  const tables = 'learning_sessions|attempts|chapter_mastery_states|student_item_exposure_events';
  for (const file of ['get-student-dashboard/index.ts', 'get-mastery-check-status/index.ts', 'get-chapter-mastery-lifecycle/index.ts', 'start-learning-session/index.ts',
    'get-remediation-help/index.ts', 'get-teacher-student/index.ts', 'get-teacher-dashboard/index.ts', '_shared/practice-diagnostic-gate.ts', '_shared/initial-diagnostic.ts', '_shared/assessment-integrity.ts']) {
    const source = await read('supabase/functions/' + file);
    for (const [read] of source.matchAll(new RegExp(`from\\("(?:${tables})"\\)[^;]*;`, 'g')))
      assert.ok(/\.insert\(|\.update\(|\.eq\("(?:id|session_id|learning_session_id)"/.test(read), `${file}: ${read.slice(0, 160)}`);
    assert.match(source, /from\("current_[a-z_]+_v"\)/, file);
  }
});

test('a short busy moment is retried, a lasting one is said plainly, and other failures reveal nothing', async t => {
  t.mock.method(console, 'error', () => {});
  const busy = {data: null, error: {message: 'curriculum_transition_busy', code: '55P03'}}, body = {action: 'start', yearId: id(3), undecided: 0};
  const once = database(busy, {data: {started: true}, error: null});
  assert.deepEqual(await runSchoolYearAction(once, id(8), id(9), body, pause), {status: 200, body: {year: {started: true}}});
  assert.equal(once.calls.length, 2);
  assert.deepEqual(await runSchoolYearAction(database(busy), id(8), id(9), body, pause), {status: 503, body: {error: 'school_change_busy'}});
  assert.deepEqual(await runSchoolYearAction(database({error: {message: 'school_place_changed'}}), id(8), id(9), body, pause), {status: 409, body: {error: 'school_place_changed'}});
  assert.deepEqual(await runSchoolYearAction(database({error: {message: 'relation secret'}}), id(8), id(9), body, pause), {status: 500, body: {error: 'school_request_failed'}});
});

test('every refusal of the database package is known to the function', async () => {
  const sql = await read('supabase/releases/school-years-1/forward.sql'), handler = await read('supabase/functions/_shared/school-year-actions.mjs');
  const raised = new Set([...sql.slice(sql.indexOf('CREATE FUNCTION public.service_prepare')).matchAll(/raise exception '([a-z_]+)'/g)].map(match => match[1]));
  assert.ok(raised.size >= 10);
  assert.match(await read('supabase/releases/repeat-year-1/forward.sql'), /raise exception 'school_place_work_started'/);
  raised.add('school_place_work_started');
  for (const name of raised) assert.ok(handler.includes(name + ':'), name);
});

test('Results leaves out a year that is only prepared', async () => {
  assert.match(await read('supabase/functions/get-school-performance-analytics/index.ts'), /from\("academic_years"\)[\s\S]{0,240}\.neq\("status", "draft"\)/);
});
