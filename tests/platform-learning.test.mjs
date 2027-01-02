import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {learningOf, readPlatformLearning, sortSchools} from '../supabase/functions/_shared/platform-learning.mjs';
import {aggregateSchoolPerformanceAnalytics} from '../supabase/functions/_shared/school-performance-analytics.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const baseline = read('supabase/baseline/schema.sql');
// The package insists on the live version, 17. This engine is newer, so only that one number is changed here.
const [forward, restore] = ['forward', 'restore'].map(name => read(`supabase/releases/platform-learning-1/${name}.sql`).replace('/ 10000 <> 17', '/ 10000 < 17'));
const id = (kind, n = 0) => `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const master = id(1);

// The baseline's own tables without the keys and triggers of other features, and made-up people.
async function database(t) {
  const db = new PGlite();
  t.after(() => db.close());
  const table = name => baseline.match(new RegExp(`CREATE TABLE "public"\\."${name}" \\([\\s\\S]*?\\n\\);`))[0].replace(/ NOT NULL/g, '');
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema private;
    create type public.user_role as enum('student','teacher','parent','content_admin','admin','school_admin');
    ${['profiles', 'schools', 'academic_years', 'institutional_class_enrollments', 'learning_sessions'].map(table).join('\n')}
    insert into profiles(id,role,account_status) values('${master}','admin','active'),('${id(1, 2)}','school_admin','active');`);
  return db;
}
async function school(db, n, {starts = '-60 days', ends = '200 days', status = 'active'} = {}) {
  await db.query('insert into schools(id,name) values($1,$2)', [id(2, n), `School ${n}`]);
  await db.query('insert into academic_years(id,school_id,status,starts_on,ends_on) values($1,$2,$3,(now()+$4::interval)::date,(now()+$5::interval)::date)', [id(3, n), id(2, n), status, starts, ends]);
}
const enrol = (db, n, pupil, {key = pupil, klass = n, status = 'active', from = '-30 days'} = {}) => db.query(`insert into institutional_class_enrollments(id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,student_id,status,valid_from)
  values($1,$2,$3,$4,$4,$4,$5,$6,now()+$7::interval)`, [id(8, key), id(2, n), id(3, n), id(9, klass), id(6, pupil), status, from]);
const work = (db, n, pupil, started, {key = pupil, klass = n, context = 'exact', completed = null} = {}) => db.query(`insert into learning_sessions(id,student_id,institutional_class_enrollment_id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,academic_context_status,started_at,completed_at)
  values(gen_random_uuid(),$1,$2,$3,$4,$5,$5,$5,$6,now()+$7::interval,now()+$8::interval)`, [id(6, pupil), id(8, key), id(2, n), id(3, n), id(9, klass), context, started, completed]);
const learning = async (db, schools = null, actor = master) => (await db.query('select service_platform_learning_v1($1,$2) r', [actor, schools])).rows[0].r;

test('install and undo are exact, and only the service may call the function', async t => {
  const db = await database(t);
  const functions = async () => (await db.query("select p.oid::regprocedure::text f from pg_proc p where pronamespace in('public'::regnamespace,'private'::regnamespace) order by 1")).rows.map(row => row.f);
  const before = await functions();
  await assert.rejects(db.exec(forward.replace(/COMMIT;\s*$/, () => "DO $$BEGIN RAISE EXCEPTION 'late'; END$$;COMMIT;")), /late/); await db.exec('rollback');
  assert.deepEqual(await functions(), before);
  await db.exec(forward);
  assert.equal((await functions()).length, before.length + 1);
  const {rows: [rights]} = await db.query(`select has_function_privilege('anon',oid,'EXECUTE') or has_function_privilege('authenticated',oid,'EXECUTE') browser,
    has_function_privilege('service_role',oid,'EXECUTE') service, prosecdef, provolatile from pg_proc where proname='service_platform_learning_v1'`);
  assert.deepEqual(rights, {browser: false, service: true, prosecdef: true, provolatile: 's'});
  await assert.rejects(db.exec(forward)); await db.exec('rollback');
  await db.exec(restore);
  assert.deepEqual(await functions(), before);
});

test('only an active platform admin is answered, and the answer holds totals only', async t => {
  const db = await database(t);
  await db.exec(forward);
  await school(db, 1); await enrol(db, 1, 1);
  await assert.rejects(learning(db, null, id(1, 2)), /admin_required/);
  await db.query("update profiles set account_status='suspended' where id=$1", [master]);
  await assert.rejects(learning(db), /admin_required/);
  await db.query("update profiles set account_status='active' where id=$1", [master]);
  const answer = await learning(db);
  assert.deepEqual(Object.keys(answer.schools[0]).sort(), ['active', 'id', 'lastActivityAt', 'name', 'pupils', 'quiet']);
  assert.ok(!JSON.stringify(answer).includes(id(6, 1)));
});

test('participation counts each pupil once, and only real work of the current year', async t => {
  const db = await database(t);
  await db.exec(forward);
  await school(db, 1); await school(db, 2); await school(db, 3); await school(db, 4, {status: 'completed'});
  await enrol(db, 1, 1); await enrol(db, 1, 1, {key: 101, klass: 11}); await enrol(db, 1, 2); await enrol(db, 1, 3, {status: 'ended'}); await enrol(db, 1, 4, {status: 'revoked'});
  await work(db, 1, 1, '-3 days'); await work(db, 1, 1, '-2 days', {key: 101, klass: 11}); await work(db, 1, 2, '-1 day', {context: 'unbound_legacy'});
  await work(db, 1, 4, '-1 day');
  await work(db, 1, 3, '-20 days', {klass: 99});
  // The same pupil in a second school is one pupil of the platform.
  await enrol(db, 2, 1, {key: 201}); await work(db, 2, 1, '-9 days', {key: 201});
  await enrol(db, 4, 9); await work(db, 4, 9, '-1 day');
  const {schools, total} = await learning(db);
  assert.deepEqual(schools.map(row => [row.name, row.pupils, row.active, row.quiet]), [['School 1', 3, 1, false], ['School 2', 1, 1, true], ['School 3', 0, 0, false], ['School 4', null, null, false]]);
  assert.deepEqual(total, {pupils: 3, active: 1});
  assert.equal(schools[2].lastActivityAt, null);
  const one = await learning(db, [id(2, 2)]);
  assert.deepEqual(Object.keys(one), ['schools']);
  assert.deepEqual(one.schools, [schools[1]]);
});

test('a school is quiet only while its year runs, and finishing a piece of work counts as work', async t => {
  const db = await database(t);
  await db.exec(forward);
  await school(db, 1); await enrol(db, 1, 1);
  await school(db, 2, {ends: '-2 days'}); await enrol(db, 2, 2);
  await school(db, 3); await enrol(db, 3, 3); await work(db, 3, 3, '-12 days', {completed: '-1 day'});
  assert.deepEqual((await learning(db)).schools.map(row => row.quiet), [true, false, false]);
});

test('eight weeks from Monday in Armenia, each pupil once in a week', async t => {
  const db = await database(t);
  await db.exec(forward);
  await school(db, 1); await enrol(db, 1, 1); await enrol(db, 1, 2);
  const {rows: [{monday}]} = await db.query("select date_trunc('week',now() at time zone 'Asia/Yerevan')::date::text monday");
  const at = (pupil, moment) => db.query(`insert into learning_sessions(id,student_id,academic_context_status,started_at) values(gen_random_uuid(),$1,'exact',($2::timestamp at time zone 'Asia/Yerevan'))`, [id(6, pupil), moment]);
  await at(1, `${monday} 00:00:00`); await at(1, `${monday} 00:00:00`);
  const day = days => new Date(Date.parse(monday) + days * 864e5).toISOString().slice(0, 10);
  // One second earlier in Armenia belongs to the week before, although the date in UTC is the same.
  await at(2, `${day(-1)} 23:59:59`); await at(1, `${day(-49)} 00:00:00`); await at(2, `${day(-50)} 23:00:00`);
  const {weeks} = await learning(db);
  assert.deepEqual(weeks.map(row => row.pupils), [1, 0, 0, 0, 0, 0, 1, 1]);
  assert.equal(weeks.at(-1).startsOn, monday);
  assert.equal(weeks[0].startsOn, day(-49));
});

test('numbers that cannot be read are unavailable, and the reason stays in the record of the service', async t => {
  const logged = t.mock.method(console, 'error', () => {});
  const admin = reply => ({rpc: async () => reply});
  assert.equal(await readPlatformLearning(admin({data: null, error: {code: 'PGRST202', message: 'missing'}}), master), null);
  assert.equal(await readPlatformLearning(admin({data: {}, error: null}), master), null);
  assert.equal(logged.mock.callCount(), 2);
  assert.equal(learningOf({id: 'x', pupils: null, active: null}), null);
  const source = read('supabase/functions/get-admin-dashboard/index.ts');
  assert.ok(source.indexOf('"mfa_required"') < source.indexOf('json(await overview(admin'));
});

test('the school list puts what may need attention first and keeps schools without pupils last', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'].map(id => ({id}));
  const learning = {schools: [{id: 'a', pupils: 10, active: 9, lastActivityAt: '2027-01-01T10:00:00Z'}, {id: 'b', pupils: 10, active: 2, lastActivityAt: '2027-01-02T10:00:00Z'},
    {id: 'c', pupils: 0, active: 0, lastActivityAt: null}, {id: 'd', pupils: 5, active: 0, lastActivityAt: null}, {id: 'e', pupils: null, active: null, lastActivityAt: null}]};
  assert.deepEqual(sortSchools(rows, learning, 'participation').map(row => row.id), ['d', 'b', 'a', 'c', 'e']);
  assert.deepEqual(sortSchools(rows, learning, 'activity').map(row => row.id), ['d', 'a', 'b', 'c', 'e']);
});

test('a class shows how many of its pupils started work, for each programme', () => {
  const enrollment = (key, student, klass, programme) => ({id: key, student_id: student, class_id: klass, subject_program_id: programme});
  const session = (key, enrolment) => ({id: key, institutional_class_enrollment_id: enrolment.id, student_id: enrolment.student_id, class_id: enrolment.class_id, subject_program_id: enrolment.subject_program_id,
    academic_context_status: 'exact', mode: 'practice', status: 'active', started_at: '2026-12-01T10:00:00Z'});
  const rows = [enrollment('e1', 's1', 'c1', 'p1'), enrollment('e2', 's2', 'c1', 'p1'), enrollment('e3', 's1', 'c1', 'p2'), enrollment('e4', 's3', 'c2', 'p1')];
  const {classes} = aggregateSchoolPerformanceAnalytics({enrollments: rows, sessions: [session('w1', rows[0]), session('w2', rows[0]), session('w3', rows[2]), {...session('w4', rows[3]), academic_context_status: 'unbound_legacy'}], reviewSessions: []});
  assert.deepEqual(classes.map(({classId, subjectProgramId, students, participating}) => ({classId, subjectProgramId, students, participating})), [{classId: 'c1', subjectProgramId: 'p1', students: 2, participating: 1}, {classId: 'c1', subjectProgramId: 'p2', students: 1, participating: 1}, {classId: 'c2', subjectProgramId: 'p1', students: 1, participating: 0}]);
});
