// Two independent PostgreSQL connections in one disposable, network-disabled
// cluster. The second connection is an internal Unix socket via dblink.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
await withYearPostgres(async({sql,uuid})=>{
  const ids=(...values)=>values.map(uuid).join(',');
  sql(fixtureSQL+candidate('02-progression')+classroomSQL+candidate('04-enrollment')+candidate('09-worker'));
  sql('create extension dblink;');
  const awake="update private.year_enrollment_queue_185 set due_at=clock_timestamp() where due_at is not null;";
  const timer='select public.service_run_year_enrollment_185(5)';
  const approval=(n,subject=51,school=1)=>'select public.service_approve_placement_subject_185('+
    ids(school+10,school+110,school,n,subject)+')';
  const room=(teacher,school,year,programme=81)=>
    "select public.service_create_subject_classroom_185("+ids(teacher,teacher+100,school,year,programme)+",'A')";
  const setup=`
    do $$ begin
      perform dblink_connect('other','dbname=postgres user=postgres application_name=year_worker_other');
      perform dblink_exec('other','set role service_role');
      perform dblink_exec('other','set statement_timeout=10000');
    end $$;`;
  const remote="select result from dblink('other',$statement$"+timer+"$statement$) t(result jsonb)";
  const batch=script=>sql(setup+script).split('\n').map(line=>JSON.parse(line));
  const stats=()=>sql("select count(*)::int,count(distinct placement_intent_id)::int from institutional_class_enrollments where status='active'");
  const delivered={status:'processed',checked:1,enrolled:1,pending:false};
  const idle={status:'idle',checked:0,enrolled:0,pending:false};
  const blocked={status:'processed',checked:0,enrolled:0,pending:true};

  sql(`set role service_role;
    ${room(13,1,31)};
    ${approval(71)};
    ${room(15,2,33)};
    ${approval(74,51,2)};`);
  const overlap=batch(`
    begin;
    set local role service_role;
    ${timer};
    reset role;
    ${remote};
    ${remote};
    rollback;`);
  assert.deepEqual(overlap,[delivered,delivered,idle]);
  assert.equal(sql('select school_id from institutional_class_enrollments'),id(2));
  assert.deepEqual(JSON.parse(sql('set role service_role;'+timer)),delivered);
  assert.equal(stats(),'2|2');
  console.log('PASS a second worker skips the first school, commits its own delivery and cannot duplicate the in-flight grant. A rolled-back batch resumes.');

  sql(`set role service_role; ${room(13,1,31,82)}; ${approval(71,52)};`);
  // A concurrent late grant must not disappear behind a worker clearing the
  // classroom's final pending flag. Prove the writer actually waited.
  const late=batch(`
    begin;
    set local role service_role;
    ${timer};
    reset role;
    do $$ begin
      perform dblink_send_query('other',$statement$${approval(72,52)}$statement$);
      for j in 1..100 loop
        perform pg_stat_clear_snapshot();
        if exists(select from pg_stat_activity where application_name='year_worker_other' and wait_event_type='Lock') then
          return;
        end if;
        perform pg_sleep(.01);
      end loop;
      raise exception 'no waiting approval observed';
    end $$;
    commit;
    select count(*) from dblink_get_result('other') t(intent uuid);
    set role service_role;
    ${timer}; ${timer};`);
  assert.deepEqual(late,[delivered,1,delivered,idle]);
  assert.equal(stats(),'4|4');
  console.log('PASS an overlapping late approval wakes a just-drained scope, with both grants enrolled once.');

  sql('set role service_role;'+approval(72)+';');
  const stall=batch(`
    begin;
    update profiles set display_name='Temporary' where id=${uuid(17)};
    ${remote};
    rollback;
    ${remote};`);
  assert.deepEqual(stall,[{status:'retry',checked:0,enrolled:0,pending:true},idle]);
  assert.equal(stats(),'4|4');
  sql(awake);
  const skip=batch(`
    begin;
    update private.placement_subject_intents set last_checked_at=clock_timestamp()
      where placement_id=${uuid(72)} and status='pending';
    ${remote};
    rollback;
    ${remote};`);
  assert.deepEqual(skip,[blocked,idle]);
  assert.equal(stats(),'4|4');
  assert.deepEqual(JSON.parse(sql(awake+'set role service_role;'+timer)),delivered);
  assert.equal(stats(),'5|5');
  assert.equal(sql("select count(*) from private.progression_audit where event='subject_enrolled'"),'5');
  console.log('PASS contention on a profile backs off. A locked intent is skipped, retained and fulfilled once after retry.');
});
