import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const baseline = read('supabase/baseline/schema.sql');
// The packages insist on the live version, 17. This engine is newer, so only that one number is changed here.
const [forward, restore] = ['forward', 'restore'].map(n => read(`supabase/releases/regions-1/${n}.sql`).replace('/ 10000 <> 17', '/ 10000 < 17'));
const id = (kind, n = 0) => `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const master = id(1);

// Isolated database: the baseline's own tables, defaults and keys, with made-up people. Triggers of other features are left out.
async function database() {
  const db = new PGlite();
  const names = 'profiles|schools|academic_years|institutional_memberships|institutional_class_enrollments|learning_sessions|security_audit_log';
  const table = n => baseline.match(new RegExp(`CREATE TABLE "public"\\."${n}" \\([\\s\\S]*?\\n\\);`))[0];
  const rules = baseline.split('\n').filter(l => new RegExp(`^ALTER TABLE "public"\\."(${names})" (ALTER COLUMN "\\w+" SET DEFAULT|ADD CONSTRAINT "\\w+" (PRIMARY KEY|UNIQUE|CHECK))`).test(l));
  const start = baseline.indexOf('CREATE OR REPLACE FUNCTION private.active_school_admin_14b(');
  const open = baseline.indexOf('$function$', start);
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema private;
    create type public.user_role as enum('student','teacher','parent','content_admin','admin','school_admin');
    ${names.split('|').map(table).join('\n')}\n${rules.join('\n')}
    alter table learning_sessions ${['assessment_blueprint_id', 'curriculum_release_id', 'provenance_status', 'model_provenance_status', 'runtime_provenance_status', 'unit_code', 'mode', 'status', 'planned_item_count', 'metadata', 'answered_count', 'correct_count', 'started_at', 'created_at', 'updated_at'].map(c => `alter ${c} drop not null`).join(',')};
    ${baseline.slice(start, baseline.indexOf('$function$', open + 10) + 10)};
    insert into profiles(id,role,display_name) values('${master}','admin','Master');`);
  return db;
}
const person = async (db, person, role, school, membership) => {
  await db.query('insert into profiles(id,role,display_name) values($1,$2,$3)', [person, role, `Person ${person.slice(-4)}`]);
  await db.query("insert into institutional_memberships(id,school_id,person_id,role,status,valid_from) values($1,$2,$3,$4,'active',now()-interval '1 day')", [membership, school, person, role]);
};
// Each school: its admin, a running year, and `pupils` in one class, of whom the first `active` started work.
async function addSchool(db, n, pupils, active) {
  const school = id(2, n), year = id(3, n);
  await db.query('insert into schools(id,name,school_code,created_by) values($1,$2,$3,$4)', [school, `School ${n}`, `CODE-${n}`, master]);
  await db.query("insert into academic_years(id,school_id,label,starts_on,ends_on,status) values($1,$2,'Year',current_date-30,current_date+200,'active')", [year, school]);
  await person(db, id(4, n), 'school_admin', school, id(5, n));
  for (let i = 0; i < pupils; i++) await enrol(db, n, n * 1000 + i, i < active);
}
async function enrol(db, n, pupil, active, status = 'active', key = pupil) {
  const known = (await db.query('select 1 from profiles where id=$1', [id(6, pupil)])).rows.length;
  if (!known) await person(db, id(6, pupil), 'student', id(2, n), id(7, key));
  await db.query(`insert into institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,student_id,invitation_id,status,valid_from,created_by,teacher_assignment_id,subject_program_id)
    values($1,$2,$3,$4,$5,$6,$1,$7,now()-interval '1 hour',$8,$4,$4)`, [id(8, key), id(2, n), id(3, n), id(9, n), id(7, key), id(6, pupil), status, master]);
  if (active) await db.query(`insert into learning_sessions(id,student_id,institutional_class_enrollment_id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,academic_context_status) values($1,$2,$1,$3,$4,$5,$5,$5,'exact')`, [id(8, key), id(6, pupil), id(2, n), id(3, n), id(9, n)]);
}
const act = async (db, action, input = {}, actor = master) => (await db.query('select service_regions_v1($1,$2,$3) r', [actor, action, JSON.stringify(input)])).rows[0].r;
const report = async (db, n) => (await db.query('select service_region_report_v1($1,$2) r', [id(4, n), id(2, n)])).rows[0].r;
const refuses = (promise, code) => assert.rejects(promise, error => error.message === code);
const country = async (db, regions) => {
  const made = {};
  for (const [name, schools] of Object.entries(regions)) {
    made[name] = (await act(db, 'create', {name})).regionId;
    for (const n of schools) await act(db, 'set_school', {schoolId: id(2, n), regionId: made[name]});
  }
  return made;
};

test('install and undo are exact, and nothing but the two service functions can be reached', async t => {
  const db = await database(); t.after(() => db.close());
  const objects = async () => (await db.query(`select n.nspname||'.'||c.relname o from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('public','private')
    union all select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','private') order by 1`)).rows.map(r => r.o);
  const before = await objects();
  await assert.rejects(db.exec(forward.replace(/COMMIT;\s*$/, () => "DO $$BEGIN RAISE EXCEPTION 'late'; END$$;COMMIT;")), /late/); await db.exec('rollback');
  assert.deepEqual(await objects(), before);
  await db.exec(forward);
  const rights = (await db.query(`select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') browser,has_function_privilege('service_role',p.oid,'EXECUTE') service
    from pg_proc p where p.proname ~ 'region'`)).rows;
  assert.equal(rights.length, 8);
  assert.ok(rights.every(r => !r.browser && r.service === r.proname.startsWith('service_')));
  const tables = (await db.query(`select relname,relrowsecurity,has_table_privilege('service_role',oid,'SELECT') r from pg_class where relkind='r' and relname like 'region%'`)).rows;
  assert.equal(tables.length, 5); assert.ok(tables.every(r => r.relrowsecurity && !r.r));
  await assert.rejects(db.exec(forward)); await db.exec('rollback');
  await db.exec(restore);
  assert.deepEqual(await objects(), before);
  await db.exec(forward); await act(db, 'create', {name: 'North'});
  await assert.rejects(db.exec(restore), /regions_restore_in_use/); await db.exec('rollback');
});

test('only an active master admin can use the regions, and every change is in the history', async t => {
  const db = await database(); t.after(() => db.close()); await db.exec(forward);
  await addSchool(db, 1, 0, 0); await addSchool(db, 2, 0, 0);
  for (const actor of [id(4, 1), id(99)]) for (const action of ['overview', 'create', 'publish']) await refuses(act(db, action, {name: 'X'}, actor), 'admin_required');
  const {regionId} = await act(db, 'create', {name: '  North   Side '});
  assert.equal((await act(db, 'overview')).regions[0].name, 'North Side');
  await refuses(act(db, 'create', {name: 'north side'}), 'region_name_taken');
  await refuses(act(db, 'create', {name: ' '}), 'region_name_invalid');
  await act(db, 'rename', {regionId, name: 'North'});
  assert.equal((await act(db, 'schools')).total, 2);
  assert.deepEqual([(await act(db, 'schools', {page: 9})).page, (await act(db, 'schools', {page: 9})).schools.length], [1, 2]);
  await act(db, 'set_school', {schoolId: id(2, 1), regionId});
  assert.deepEqual(await act(db, 'set_school', {schoolId: id(2, 1), regionId}), {changed: false});
  assert.equal((await act(db, 'schools')).total, 1);
  assert.equal((await act(db, 'schools', {search: 'code-1', regionId})).schools[0].name, 'School 1');
  await refuses(act(db, 'remove', {regionId}), 'region_in_use');
  await refuses(act(db, 'set_school', {schoolId: id(2, 9), regionId}), 'region_school_unavailable');
  await refuses(act(db, 'set_school', {schoolId: id(2, 2), regionId: id(77)}), 'region_unavailable');
  await act(db, 'set_school', {schoolId: id(2, 1), regionId: null});
  await act(db, 'remove', {regionId});
  await refuses(act(db, 'nothing'), 'region_action_unknown');
  assert.deepEqual((await db.query('select action from security_audit_log order by id')).rows.map(r => r.action),
    ['admin.region_created', 'admin.region_renamed', 'admin.region_school_changed', 'admin.region_school_changed', 'admin.region_removed']);
});

test('a permission lasts only while its school, membership and time do', async t => {
  const db = await database(); t.after(() => db.close()); await db.exec(forward);
  for (const n of [1, 2]) await addSchool(db, n, 0, 0);
  await refuses(act(db, 'grant', {membershipId: id(5, 1), days: 30}), 'region_viewer_unavailable');
  const {North, South} = await country(db, {North: [1], South: [2]});
  assert.deepEqual(await report(db, 1), {access: false});
  await refuses(act(db, 'grant', {membershipId: id(5, 1), days: 31}), 'region_viewer_unavailable');
  await act(db, 'grant', {membershipId: id(5, 1), days: 30});
  await refuses(act(db, 'grant', {membershipId: id(5, 1), days: 30, country: true}), 'region_viewer_exists');
  assert.equal((await act(db, 'region', {regionId: North})).candidates.length, 0);
  const seen = await report(db, 1);
  assert.equal(seen.access, true); assert.equal(seen.regionName, 'North'); assert.deepEqual(seen.rows, []); assert.equal(seen.year, null);
  // The permission is for this school only, and for this person only.
  await refuses(db.query('select service_region_report_v1($1,$2)', [id(4, 1), id(2, 2)]), 'school_year_unavailable');
  assert.deepEqual(await report(db, 2), {access: false});
  // Moving the school ends the permission for its old region.
  await act(db, 'set_school', {schoolId: id(2, 1), regionId: South});
  assert.deepEqual(await report(db, 1), {access: false});
  await act(db, 'grant', {membershipId: id(5, 1), days: 30, country: true});
  await act(db, 'set_school', {schoolId: id(2, 1), regionId: North});
  assert.equal((await report(db, 1)).country, true);
  const [viewer] = (await act(db, 'region', {regionId: North})).viewers;
  assert.equal(viewer.country, true);
  await act(db, 'revoke', {viewerId: viewer.id});
  await refuses(act(db, 'revoke', {viewerId: viewer.id}), 'region_viewer_unavailable');
  assert.deepEqual(await report(db, 1), {access: false});
  await act(db, 'grant', {membershipId: id(5, 1), days: 365});
  await db.query("update private.region_report_viewers set granted_at=now()-interval '3 days',expires_at=now()-interval '1 day' where revoked_at is null");
  assert.deepEqual(await report(db, 1), {access: false});
  await db.query("update institutional_memberships set valid_to=now()+interval '5 days' where id=$1", [id(5, 1)]);
  const {expiresAt} = await act(db, 'grant', {membershipId: id(5, 1), days: 365});
  assert.ok(Date.parse(expiresAt) - Date.now() < 5.1 * 864e5);
  await db.query("update profiles set account_status='suspended' where id=$1", [id(4, 1)]);
  await refuses(report(db, 1), 'school_year_unavailable');
});

test('the report shows rounded totals, hides small groups, and is published once', async t => {
  const db = await database(); t.after(() => db.close()); await db.exec(forward);
  // North is large enough; South has three schools but one of them did nearly all the work.
  const schools = {1: [12, 6], 2: [11, 5], 3: [10, 4], 4: [20, 15], 5: [8, 1], 6: [8, 1], 7: [12, 6], 8: [11, 5], 9: [10, 4]};
  for (const [n, [pupils, active]] of Object.entries(schools)) {
    await addSchool(db, Number(n), pupils, active);
    if (n === '2') await refuses(act(db, 'publish', {year: (await act(db, 'overview')).year}), 'region_report_empty');
  }
  assert.equal((await db.query('select count(*)::int n from private.region_reports')).rows[0].n, 0);
  const {North} = await country(db, {North: [1, 2, 3], South: [4, 5, 6], East: [7, 8, 9], Empty: []});
  const preview = await act(db, 'preview');
  const row = (rows, name) => rows.find(r => r.name === name);
  assert.deepEqual(row(preview.rows, 'North'), {regionId: North, name: 'North', schools: 3, pupils: 33, shown: true});
  assert.equal(row(preview.rows, 'South').shown, false);
  // Only one region is hidden, so a country total would reveal it by subtraction.
  assert.equal(row(preview.rows, null).shown, false);
  await refuses(act(db, 'publish', {year: preview.year - 1}), 'region_report_changed');
  await act(db, 'grant', {membershipId: id(5, 1), days: 30});
  await act(db, 'grant', {membershipId: id(5, 7), days: 30, country: true});
  await act(db, 'publish', {year: preview.year});
  await refuses(act(db, 'publish', {year: preview.year}), 'region_report_exists');
  const {report: published} = await act(db, 'overview');
  assert.deepEqual(row(published.rows, 'North'), {regionId: North, name: 'North', schools: 3, pupils: 35, participation: 45});
  for (const name of ['South', 'Empty', null]) assert.deepEqual([row(published.rows, name).schools, row(published.rows, name).pupils, row(published.rows, name).participation], [null, null, null], String(name));
  assert.deepEqual((await report(db, 1)).rows.map(r => r.name), ['North']);
  assert.equal((await report(db, 7)).rows.length, 5);
  for (const change of ['update private.region_report_totals set schools=9', 'delete from private.region_report_totals', "update private.region_reports set published_at=now()+interval '1 day'"])
    await assert.rejects(db.query(change), /region_report_fixed/);
  // Later work and a new name change nothing in the published report.
  await act(db, 'rename', {regionId: North, name: 'Far North'});
  assert.equal((await report(db, 1)).rows[0].name, 'North');
  await db.query('update private.region_reports set published_by=null');
});

test('the country is shown when every region is, and pupils are counted once in classes of the running year', async t => {
  const db = await database(); t.after(() => db.close()); await db.exec(forward);
  for (const n of [1, 2, 3]) await addSchool(db, n, 12, 5);
  await country(db, {North: [1, 2, 3]});
  // Moved from school 1 to school 2 during the year: counted once, in the new school, with the earlier work.
  await db.query("update institutional_class_enrollments set status='ended',valid_to=now() where student_id=$1", [id(6, 1000)]);
  await enrol(db, 2, 1000, false, 'active', 50001);
  await enrol(db, 3, 3500, true, 'revoked');
  const north = async () => (await act(db, 'preview')).rows.find(r => r.name === 'North');
  assert.equal((await north()).pupils, 36);
  assert.equal((await db.query("select active::int n from private.measure_regions() where region_name='North'")).rows[0].n, 15);
  assert.deepEqual((await act(db, 'preview')).rows.map(r => [r.name, r.shown]), [[null, true], ['North', true]]);
  await db.query("update academic_years set status='closed' where school_id=$1", [id(2, 3)]);
  const now = await north();
  assert.deepEqual([now.schools, now.shown], [2, false]);
});

test('the country includes schools without a region, and is hidden when it would reveal them', async t => {
  const db = await database(); t.after(() => db.close()); await db.exec(forward);
  for (const n of [1, 2, 3]) await addSchool(db, n, 12, 5);
  await addSchool(db, 4, 9, 4);
  await country(db, {North: [1, 2, 3]});
  const rows = async () => (await act(db, 'preview')).rows.map(r => [r.name, r.schools, r.pupils, r.shown]);
  // The country less North is exactly school 4.
  assert.deepEqual(await rows(), [[null, 4, 45, false], ['North', 3, 36, true]]);
  for (const n of [5, 6]) await addSchool(db, n, 12, 6);
  assert.deepEqual(await rows(), [[null, 6, 69, true], ['North', 3, 36, true]]);
});

test('a report is named after the school year it measures, so one year cannot be published twice', async t => {
  const db = await database(); t.after(() => db.close()); await db.exec(forward);
  const named = async date => (await db.query('select private.region_school_year($1::date) y', [date])).rows[0].y;
  assert.deepEqual([await named('2026-09-01'), await named('2027-01-15'), await named('2027-07-20')], [2026, 2026, 2027]);
  for (const n of [1, 2, 3, 4]) await addSchool(db, n, 12, 5);
  // A long year: it began over a year ago and still runs, whatever today's date is.
  const begins = async (n, start) => db.query(`update academic_years set starts_on=${start} where school_id=$1`, [id(2, n)]);
  for (const n of [1, 2, 3]) await begins(n, "current_date-400");
  await country(db, {North: [1, 2, 3, 4]});
  const expected = (await db.query('select private.region_school_year(current_date-400) y')).rows[0].y;
  const preview = await act(db, 'preview');
  assert.equal(preview.year, expected);
  // School 4 is already in the next year, so its pupils wait for that report.
  assert.deepEqual(preview.rows.map(r => r.schools), [3, 3]);
  await act(db, 'publish', {year: expected});
  assert.equal((await act(db, 'overview')).year, expected);
  await refuses(act(db, 'publish', {year: expected}), 'region_report_exists');
  // Most schools move on: the next report is free, and holds only them.
  for (const n of [1, 2]) await begins(n, 'current_date-30');
  assert.deepEqual([(await act(db, 'overview')).year > expected, (await act(db, 'preview')).rows[1].schools], [true, 3]);
});
