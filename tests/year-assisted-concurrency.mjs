// Independent PostgreSQL connections. No network or provider traffic.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fixtureSQL} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';

await withYearPostgres(async({race,sql,uuid})=>{
  sql(fixtureSQL+readFileSync('supabase/releases/sprint-18-5/12-recovery.sql','utf8'));
  const svc=(name,args)=>'set role service_role;select public.service_'+name+'_185('+args.join(',')+');';
  const open=(student,request)=>svc('open_recovery',[...[11,111,1,student,request].map(uuid),'true']);
  const lease=n=>svc('lease_recovery',[uuid(n)]);
  const quote=id=>"'"+id+"'";
  const report=(job,outcome)=>svc('report_recovery',
    [job.caseId,job.requestId,job.phase,outcome,job.studentId].map(quote));
  const [first,second]=await race(open(16,210),open(16,210));
  assert.deepEqual(first,second);
  assert.equal(first.status,'pending');
  assert.equal(sql("select count(*) from private.progression_audit where event='recovery_opened'"),'1');
  console.log('PASS overlapping identical case requests return one audited case');

  await race(open(17,211),open(17,212),/recovery_pending/);
  assert.equal(sql("select count(*) from private.recovery_cases_185 where phase='issue'"),'2');
  console.log('PASS competing case requests cannot issue twice for one account');

  const [leaseA,leaseB]=await race(lease(310),lease(310));
  assert.deepEqual(leaseA,leaseB);
  assert.equal(leaseA.caseId,first.caseId);
  const other=JSON.parse(sql(lease(311)));
  assert.notEqual(other.caseId,first.caseId);
  assert.deepEqual(JSON.parse(sql(lease(312))),{status:'idle'});
  console.log('PASS lease replay remains bound to one subject and other due work can progress');

  const [a,b]=await race(report(leaseA,'issued'),report(leaseA,'issued'));
  assert.deepEqual(a,b);
  assert.equal(a.status,'issued');
  assert.equal(sql("select count(*) from private.progression_audit where event='recovery_provider'"),'1');
  console.log('PASS overlapping acknowledgements record delivery exactly once');

  const verify=JSON.parse(sql(lease(313)));
  assert.equal(verify.phase,'verify');
  const cancel=svc('cancel_recovery',[...[11,111,1,16].map(uuid),quote(verify.caseId)]);
  const [requested,changed]=await race(cancel,report(verify,'completed'));
  assert.equal(requested.status,'cancelling');
  assert.equal(changed.phase,'revoke');
  assert.equal(JSON.parse(sql(lease(314))).phase,'revoke');
  console.log('PASS an accepted cancellation request cannot discard a concurrent completed change');

  const check=svc('recovery_eligible',[other.caseId,other.schoolId,other.studentId].map(quote));
  assert.equal(sql(check),'t');
  const departure="update public.institutional_memberships set status='ended' where id="+uuid(27)+";select true::int;";
  const [,allowed]=await race(departure,check.replace(');',')::int;'));
  assert.equal(allowed,0);
  assert.equal(sql(check),'f');
  console.log('PASS a provider eligibility read waiting on offboarding observes the committed departure');
});
