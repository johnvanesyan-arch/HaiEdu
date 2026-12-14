// Offline only. Separate PostgreSQL processes use the cached image over Unix sockets.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

await withYearPostgres(async({race,sql,uuid})=>{
  sql(fixtureSQL+readFileSync('supabase/releases/sprint-19/02-support.sql','utf8'));
  sql(`insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values(${uuid(540)},${uuid(1)},${uuid(12)},'school_admin',now()-interval '1 day','active',${uuid(11)});`);
  const command=(n,action,fields)=>`set role service_role;
    select public.service_beta_support_19(${uuid(n)},${uuid(n+100)},${uuid(1)},'${action}','${JSON.stringify(fields)}'::jsonb);`;
  const open=(requestId,category='access')=>command(11,'supportOpen',{category,requestId:id(requestId)});
  const write=(n,action,{caseId,revision},request,fields={})=>
    command(n,action,{caseId,revision,requestId:id(request),...fields});
  const counts=()=>sql("select (select count(*) from private.beta_support_cases_19),count(*) from private.beta_support_events_19;");
  const [first,replay]=await race(open(310),open(310));
  assert.deepEqual(first,replay);
  assert.equal(counts(),'1|1');
  console.log('PASS concurrent case opening records one immutable event');

  await race(open(311),open(311,'privacy'),/beta_support_conflict/);
  assert.equal(counts(),'2|2');
  console.log('PASS conflicting request identifiers cannot change the incident category');

  const claim=write(11,'supportClaim',first,312);
  await race(claim,write(12,'supportClaim',first,313),/beta_support_conflict/);
  const owned=JSON.parse(sql(claim));
  assert.equal(owned.assignedToMe,true);
  assert.equal(owned.status,'triaged');
  assert.equal(counts(),'2|3');
  console.log('PASS competing claims resolve to a single owner');

  const resolve=write(11,'supportResolve',owned,314,{resolution:'corrected'});
  await race(write(12,'supportEscalate',owned,315),resolve,/beta_support_conflict/);
  assert.equal(counts(),'2|4');
  assert.equal(sql(`select status from private.beta_support_cases_19 where id='${first.caseId}'`),'escalated');
  console.log('PASS an escalation prevents a stale resolution');

  const second=JSON.parse(sql(open(311)));
  const resolveSecond=write(11,'supportResolve',JSON.parse(sql(write(11,'supportClaim',second,316))),317,{resolution:'guidance'});
  const [solved,retried]=await race(resolveSecond,resolveSecond);
  assert.deepEqual(solved,retried);
  assert.equal(counts(),'2|6');
  await race(write(12,'supportReopen',solved,318),write(11,'supportClose',solved,319),/beta_support_conflict/);
  assert.equal(counts(),'2|7');
  console.log('PASS resolution replay and competing reopen or close preserve the school decision');

  // The initial session read passes while session expiry is uncommitted. A
  // separate case-row lock holds the request until expiry becomes visible.
  const third=JSON.parse(sql(open(320)));
  await race(`update auth.sessions set not_after=clock_timestamp() where id=${uuid(112)};
    select id from private.beta_support_cases_19 where id='${third.caseId}' for update;`,
    write(12,'supportClaim',third,321),/beta_support_unavailable/);
  assert.equal(counts(),'3|8');
  assert.equal(sql(`select status from private.beta_support_cases_19 where id='${third.caseId}'`),'open');
  console.log('PASS expiry during a case lock wait rolls back the pending claim and event');

  await race(`update institutional_memberships set status='ended' where id=${uuid(21)};
    select 1;`,open(310),/beta_support_unavailable/);
  assert.equal(counts(),'3|8');
  console.log('PASS membership termination bars a pending receipt replay');
});
