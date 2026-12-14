// Opt-in only. Exercise the *same ordered bytes* verified by the candidate
// inventory. The longer national-full scenario separately exercises live
// transactions on populated synthetic school records between installations.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {inventory, verify} from '../scripts/check-local-release.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {classroomNames} from '../supabase/functions/_shared/classroom-reference.mjs';

const current = inventory();
verify(undefined, current);
const read = file => readFileSync(file, 'utf8');
function checked(file, hash) {
  const source = read(file);
  assert.equal(createHash('sha256').update(source).digest('hex'), hash, file);
  return source;
}
const plan = JSON.parse(checked(current.prerequisite.plan, current.prerequisite.sha256));
const baseline = checked('supabase/baseline/schema.sql', plan.baselineFiles['supabase/baseline/schema.sql']);
const cron = 'CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;';
assert.equal(baseline.split(cron).length, 2);
const provider = read('tests/fixtures/fresh-baseline-provider.sql');
// Like the transition fixture, supply only local provider shapes and pg_cron
// stand-ins. Install the validated historical updates before fictional records.
const setup = [
  'set client_min_messages=warning;', provider, read('tests/fixtures/year-full-schema-providers.sql'),
  "set haiedu.fresh_baseline='local-empty-v1';", baseline.replace(cron, ''),
  checked('supabase/baseline/technical-seed.sql', plan.baselineFiles['supabase/baseline/technical-seed.sql']),
  ...plan.updates.map(({file, sha256}) => 'begin;\n' + checked(file, sha256) + '\ncommit;'),
  read('tests/fixtures/year-full-schema-seed.sql'),
].join('\n');
const steps = current.steps.map(step => ({...step, source:checked('supabase/releases/' + step.file, step.sha256)}));

// Compare names and content instead of cluster-specific object IDs. Only
// digests leave the temporary database, including for stored function bodies.
function fingerprint(query) {
  return query(String.raw`
    begin isolation level repeatable read read only;
    set local timezone='UTC';
    set local search_path=pg_catalog;
    select format($q$select 'table', %L, count(*), encode(sha256(convert_to(
      coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text collate "C"),'[]')::text,'UTF8')),'hex')
      from %I.%I r$q$,schemaname||'.'||tablename,schemaname,tablename)
    from pg_tables where schemaname not in ('pg_catalog','information_schema') and schemaname not like 'pg_%'
    order by schemaname,tablename
    \gexec
    select 'columns', c.oid::regclass, encode(sha256(convert_to(jsonb_agg(
        jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated)
        order by a.attnum)::text,'UTF8')),'hex')
    from pg_class c join pg_attribute a on a.attrelid=c.oid
    where c.relnamespace in ('public'::regnamespace,'private'::regnamespace)
      and c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped
    group by c.oid order by c.oid::regclass::text collate "C";
    select 'routine', oid::regprocedure, encode(sha256(convert_to(pg_get_functiondef(oid),'UTF8')),'hex')
    from pg_proc where pronamespace in ('public'::regnamespace,'private'::regnamespace) and prokind in ('f','p')
    order by oid::regprocedure::text collate "C";
    commit;`).split('\n');
}

await withYearPostgres(async ({sql, uuid, restoreInFreshCluster}) => {
  assert.equal(sql('show server_version_num'), '170006');
  assert.equal(sql('show listen_addresses'), '');
  sql(setup);
  let before, inventoryQuery;
  for (const step of steps) {
    if (step.purpose === 'read-only') {
      assert.equal(before, undefined);
      inventoryQuery = 'begin read only; prepare inventory(uuid,uuid) as ' + step.source +
        '\nexecute inventory(' + uuid(2) + ',' + uuid(33) + '); commit;';
      before = sql(inventoryQuery);
      assert.match(before, /^years\|1\|[a-f0-9]{64}$/m);
    } else {
      assert.equal(step.purpose, 'forward');
      sql('set client_min_messages=warning;\n' + step.source);
    }
    console.log('PASS ' + step.purpose + ' ' + step.file);
  }

  const labels = await classroomNames(id(202), [{id:id(19), name:'Fixture'}]);
  function check(query) {
    assert.ok(before);
    assert.equal(query(inventoryQuery), before, 'Legacy school changed');
    const services = ['service_year_access_185', 'service_beta_admission_19',
      'service_intervention_245', 'service_national_26'];
    assert.equal(query(`select count(distinct proname) from pg_proc where pronamespace='public'::regnamespace
      and proname in ('${services.join("','")}')`), String(services.length));
    // Beta discovery is independent of these installed database triggers.
    assert.equal(query(`select count(*) from pg_trigger where tgrelid='public.institutional_class_enrollments'::regclass
      and tgname in ('beta_prepare_admission_19','beta_consume_admission_19','beta_validate_admission_19')
      and tgenabled in ('O','A')`), '3');
    const navigation = JSON.parse(query(`set role service_role;
      select public.service_student_learning_navigation(${uuid(19)},${uuid(119)});`));
    assert.equal(navigation.contexts.length, 1);
    assert.equal(navigation.contexts[0].classId, id(201));
    assert.equal(query(`select private.classroom_label_w3(${uuid(202)},${uuid(19)},'Fixture');`), labels.get(id(19)));
  }
  check(sql);
  const roles = provider.split('\n').filter(line =>
    /^(CREATE ROLE |ALTER ROLE |GRANT .* TO authenticator;|GRANT CREATE ON DATABASE )/.test(line)).join('\n');
  const snapshot = fingerprint(sql);
  const count = kind => snapshot.filter(row => row.startsWith(kind + '|')).length;
  assert.ok(count('table') && count('columns') && count('routine'));
  restoreInFreshCluster(roles, restored => {
    assert.deepEqual(fingerprint(restored), snapshot, 'Rows or application definitions changed on restore');
    check(restored);
  });
  console.log('PASS restored parity for', count('table'), 'tables,', count('columns'),
    'application table layouts and', count('routine'), 'routine definitions');
  console.log('PASS ordered candidate, legacy school, enrollment triggers, student navigation and teacher labels after restore');
});
