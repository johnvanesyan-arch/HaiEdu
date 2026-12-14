// Synthetic, disposable PostgreSQL input only. Reuse the reviewed full-schema
// fixture's curriculum without importing any pre-created schools or rosters.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {id} from './year-lifecycle-db.mjs';

const read = file => readFileSync(file,'utf8');
const sha = value => createHash('sha256').update(value).digest('hex');
const plan = JSON.parse(read('supabase/updates/plan.json'));
function checked(file,digest=plan.baselineFiles[file]){
  const source=read(file);
  assert.equal(sha(source),digest,file);
  return source;
}
function curriculum() {
  const fixture = read('tests/fixtures/year-full-schema-seed.sql');
  function section(start,end){
    const a=fixture.indexOf(start), b=fixture.indexOf(end,a);
    assert.ok(a>=0 && b>a);
    return fixture.slice(a,b);
  }
  // Two independent units in the same programme. The second release sorts
  // last by ID, but expires before the first. Reuse the governed publication
  // checks and source documents for both units.
  const first=section('do $seed$','-- School B already')
    .replace('rel uuid:=gen_random_uuid()', 'rel uuid:=pg_temp.fid(801)');
  const second=section('  insert into units','end $seed$;')
    .replaceAll('fixture:1','fixture:2').replaceAll('SYN_U1','SYN_U2').replaceAll('SYN_F1','SYN_F2').replaceAll('SYN_S1','SYN_S2')
    .replaceAll("'syn_'","'syn2_'").replaceAll("'syn'","'syn2'")
    .replaceAll("'Synthetic unit',1","'Synthetic unit two',2")
    .replace("pg_temp.fid(83),1,'Fixture'", "pg_temp.fid(83),2,'Fixture two'")
    .replace("repeat('a',64)", "repeat('b',64)")
    .replace('content_fingerprint,notes)', 'content_fingerprint,notes,effective_to)')
    .replace("'Synthetic local fixture');", "'Synthetic local fixture',current_date+2);");
  const prepare=`
    unit:=gen_random_uuid(); topic:=gen_random_uuid(); outcome:=gen_random_uuid();
    skill:=gen_random_uuid(); family:=gen_random_uuid(); reconciliation:=gen_random_uuid();
    rel:=pg_temp.fid(802);`;
  return [
    'begin;',
    section('create function pg_temp.fid','insert into auth.users'),
    section('insert into subjects','-- Keep the existing account type'),
    first.replace('end $seed$;',()=>prepare+'\n'+second+'end $seed$;'),
    'commit;',
  ].join('\n');
}
// Optional additional fictional curriculum joins this historical fixture
// before later release transitions and school onboarding are installed.
export function installBetaOnboarding(sql,extraProgramme='') {
  assert.equal(sql('show server_version_num'),'170006');
  assert.equal(sql('show listen_addresses'),'');
  const baseline=checked('supabase/baseline/schema.sql');
  const cron='CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;';
  assert.equal(baseline.split(cron).length,2);
  // Seed exactly one synthetic platform identity as the existing administrator.
  // All actual recipients start as ordinary signup placeholders.
  sql([
    'set client_min_messages=warning;',
    read('tests/fixtures/fresh-baseline-provider.sql'),
    read('tests/fixtures/year-full-schema-providers.sql'),
    "set haiedu.fresh_baseline='local-empty-v1';",
    baseline.replace(cron,''),
    checked('supabase/baseline/technical-seed.sql'),
    ...plan.updates.map(({file,sha256})=>'begin;\n'+checked(file,sha256)+'\ncommit;'),
    `with seed as (insert into auth.users(id,created_at,email_confirmed_at)
      values ('${id(10)}',now(),now()) returning id)
      insert into public.profiles(id,role) select id,'admin' from seed;`,
    curriculum()+extraProgramme,
  ].join('\n'));
  for(const name of ['sprint-18-managed-auth','sprint-18-auth-locks']){
    sql('set client_min_messages=warning;\n'+read('supabase/releases/'+name+'/forward.sql'));
  }
  const steps=['00-legacy-inventory','01-foundation','02-progression','02-setup','03-classrooms',
    '04-enrollment','05-year-context','06-workspace','07-backend','08-legacy-mapping','09-worker',
    '10-transitions','11-history','12-recovery','13-claim-closure'].map(name=>read('supabase/releases/sprint-18-5/'+name+'.sql'));
  assert.equal(sha(steps.join('')),'04e05dc5fb54fdf955f4be49b5e55de0f852336c41df4263006f21e3c0da52ab');
  sql(steps.slice(1).join('\n')); // Step 00 is a read-only inventory.
  assert.equal(sql('select count(*) from public.schools'),'0');
  sql(`
    insert into auth.users(id,email,created_at)
    select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'fixture'||i||chr(64)||'example.invalid',now()
      from generate_series(11,24) i;
    update auth.users set email_confirmed_at=now() where id not in ('${id(11)}','${id(12)}','${id(13)}','${id(14)}','${id(21)}','${id(23)}');
    insert into auth.sessions(id,user_id,aal)
      select ('00000000-0000-4000-8000-'||lpad((100+i)::text,12,'0'))::uuid,
        ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'aal2'
      from generate_series(10,24) i;
  `);
  assert.equal(sql("select count(*) from public.profiles where role='student'"),'14');
}
