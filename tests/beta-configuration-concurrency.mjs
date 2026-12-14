// Real commit boundaries in disposable PostgreSQL. No DSN or hosted target.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {transitionSQL} from './fixtures/year-transitions-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

await withYearPostgres(async({race,sql,uuid})=>{
  const file=path=>readFileSync(path,'utf8');
  sql(transitionSQL+file('tests/fixtures/year-analytics-columns.sql')+file('supabase/releases/sprint-19/01-configuration.sql'));
  const ids=(...ns)=>ns.map(uuid).join(',');
  const asService=call=>'set role service_role;select public.service_'+call+';';
  const scope=ids(11,111,1);
  const action=(name='configuration',fields={})=>asService(
    `beta_configuration_19(${scope},'${name}','${JSON.stringify(fields)}')`);
  const current=()=>JSON.parse(sql(action()));
  const review=(view,n)=>action('reviewConfiguration',{revision:view.revision,requestId:id(n)});
  const hold=(view,n)=>action('holdConfiguration',{revision:view.revision,requestId:id(n)});
  const total=()=>Number(sql("select count(*) from private.beta_configuration_log_19;"));
  const approve=n=>asService('approve_placement_subject_185('+scope+','+ids(n,51)+')');
  const deliver=asService('reconcile_placement_subjects_185('+ids(1,31,61,51)+',50)');
  sql(asService('create_subject_classroom_185('+ids(13,113,1,31,81)+",'A')"));
  sql(approve(71));
  sql(deliver);
  const first=current();
  assert.equal(first.reviewable,true);
  const [a,b]=await race(review(first,501),review(first,501));
  assert.deepEqual(a,b);
  assert.equal(total(),1);
  assert.equal(a.status,'reviewed');
  console.log('PASS two identical decisions wait and return a single committed review');

  const held=JSON.parse(sql(hold(a,502)));
  await race(review(held,503),review(held,504),/beta_changed/);
  assert.equal(total(),3);
  const reviewed=current();
  await race(hold(reviewed,505),hold(reviewed,506),/beta_changed/);
  assert.equal(total(),4);
  assert.equal(JSON.parse(sql(review(first,501))).status,'held');
  console.log('PASS competing decisions cannot both consume a revision or reverse a later hold');

  const p=current();
  await race(approve(72),review(p,507),/beta_changed/);
  assert.equal(total(),4);
  assert.deepEqual(current().missing,['enrollment']);
  sql(deliver);
  const after=current();
  assert.equal(after.routes[0].enrolled,2);
  console.log('PASS a waiting approval detects a newly authorized learner before recording a review');

  // A second group of identically labelled learners, all explicitly approved.
  // Exercise batch edges and the two-way match without returning a roster.
  sql(`
    insert into auth.users(id) select md5('person'||n)::uuid from generate_series(1,128) n;
    insert into profiles(id,role,display_name)
      select md5('person'||n)::uuid,'student','Same synthetic name' from generate_series(1,128) n;
    insert into institutional_memberships(id,school_id,person_id,role,status,valid_from,created_by)
      select md5('membership'||n)::uuid,${uuid(1)},md5('person'||n)::uuid,'student','active',
        now()-interval '1 year',${uuid(11)} from generate_series(1,128) n;
    insert into private.school_placements(id,school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
      select md5('place'||n)::uuid,${ids(1,31,61)},md5('person'||n)::uuid,md5('membership'||n)::uuid,
        ${uuid(11)} from generate_series(1,128) n;
    set role service_role;
    select public.service_approve_placement_subject_185(${scope},md5('place'||n)::uuid,${uuid(51)}) from generate_series(1,128) n;
  `);
  assert.equal(current().reviewable,false);
  for (const expected of [50,50,28]){
    assert.equal(JSON.parse(sql(deliver)).enrolled,expected);
    assert.equal(current().reviewable,expected===28);
  }
  const large=current();
  assert.equal(large.routes[0].approved,130);
  assert.equal(large.routes[0].enrolled,130);
  assert.ok(JSON.stringify(large).length<1500);
  assert.equal(JSON.parse(sql(review(large,509))).status,'reviewed');
  console.log('PASS 130 approvals match exact delivered seats after three batches without returning learner records');

  // The first transaction holds the administrator row while changing the
  // live session. The queued reviewer must check the session again.
  const expire=`update profiles set display_name='Synthetic' where id=${uuid(11)};
    update auth.sessions set not_after=clock_timestamp() where id=${uuid(111)};`;
  await race(expire,hold(current(),508),/beta_unavailable/);
  assert.equal(total(),5);
  console.log('PASS expired session refuses an in-flight confirmation after lock wait');
});
