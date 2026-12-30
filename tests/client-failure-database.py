"""Owned local database qualification; no supplied DSN or hosted project is accepted."""
from pathlib import Path
from datetime import timedelta
import sys,json,uuid,concurrent.futures,tempfile,time
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from fresh_update_bridge import load_plan,owned_database,capture,comparison
import psycopg
OPERATIONS=('dashboard_load','learning_load','draft_save','file_load','audio_load')

def expected_summary(counts,category='service_failure'):
 return [{'category':category,'operation':op,'count':count} for op,count in sorted(counts.items())]

def assert_summary(connection,expected):
 summary=connection.execute('select public.service_read_client_failure_summary()').fetchone()[0]
 assert summary==expected,summary

plan=load_plan();proof={'passed':False,'productionTouched':False,'update':plan['entries'][-1]['id']}
with tempfile.TemporaryDirectory(prefix='haiedu-client-sql-') as scratch, owned_database(plan,Path(scratch),staging_gateway=True) as db:
 db.apply(plan)
 with db.connect() as c,c.transaction():
  proof['catalogueSha256']=comparison.baseline.digest(capture(c))
  c.execute("insert into private.client_failure_builds values (%s,clock_timestamp()+interval '30 days')",['a'*64])
  actors=[]
  for _ in range(101):
   actor,session=str(uuid.uuid4()),str(uuid.uuid4())
   c.execute('insert into auth.users(id) values (%s)',[actor])
   c.execute('insert into auth.sessions(id,user_id) values (%s,%s)',[session,actor])
   actors.append((actor,session))
 print('PASS schema and synthetic actors created',flush=True)
 def report(operation='dashboard_load',**changes):
  return {'schemaVersion':1,'buildId':'a'*64,'page':'student','operation':operation,'category':'service_failure','status':503,'durationMs':100,'eventId':str(uuid.uuid4()),**changes}
 def record(actor,value):
  with psycopg.connect(db.stack['uri'],autocommit=True) as c:
   c.execute('set role service_role')
   return c.execute('select public.service_record_client_failure(%s,%s,%s::jsonb)',[*actor,json.dumps(value)]).fetchone()[0]
 # Automatic registration: a report from a new build is refused until the job registers it.
 release=ROOT/'supabase/releases/client-build-registration-1'
 def register(connection,build):
  connection.execute('set local role service_role')
  outcome=connection.execute('select public.service_register_client_failure_build(%s)',[build]).fetchone()[0]
  connection.execute('reset role')
  return outcome
 assert record(actors[100],report(buildId='d'*64))=='invalid'
 with db.connect() as c:
  before=c.execute('select count(*) from pg_proc').fetchone()[0]
  c.execute((release/'forward.sql').read_text())
  try:c.execute((release/'forward.sql').read_text());raise AssertionError('second install accepted')
  except psycopg.errors.RaiseException as error:assert 'client_build_registration_unexpected_state' in str(error);c.execute('rollback')
  with c.transaction(force_rollback=True):
   assert register(c,'d'*64)=='registered'
   c.execute('set local role service_role')
   assert c.execute('select public.service_record_client_failure(%s,%s,%s::jsonb)',[*actors[100],json.dumps(report(buildId='d'*64))]).fetchone()[0]=='accepted'
   c.execute('reset role')
   days=c.execute("select extract(epoch from expires_at-clock_timestamp())/86400 from private.client_failure_builds where build_id=%s",['d'*64]).fetchone()[0]
   assert 29.9<days<=30,days
   c.execute("update private.client_failure_builds set expires_at=clock_timestamp()+interval '90 days' where build_id=%s",['a'*64])
   assert register(c,'a'*64)=='registered'
   assert c.execute("select expires_at>clock_timestamp()+interval '89 days' from private.client_failure_builds where build_id=%s",['a'*64]).fetchone()[0],'registration must never shorten'
   for bad in [None,'','A'*64,'a'*63,'a'*64+'\n']:assert register(c,bad)=='invalid',bad
   c.execute("insert into private.client_failure_builds select lpad(to_hex(n),64,'0'),clock_timestamp()+interval '1 day' from generate_series(1,198) n")
   assert register(c,'e'*64)=='limited' and register(c,'d'*64)=='registered'
  for role in ['anon','authenticated']:
   assert c.execute('select has_function_privilege(%s,%s,%s)',[role,'public.service_register_client_failure_build(text)','EXECUTE']).fetchone()[0] is False
  c.execute((release/'restore.sql').read_text())
  assert c.execute('select count(*) from pg_proc').fetchone()[0]==before
  assert c.execute('select count(*) from private.client_failure_builds').fetchone()[0]==1
 proof['automaticBuildRegistrationVerified']=True
 print('PASS automatic build registration, ceiling, renewal, access and removal',flush=True)
 # Fixed two-bucket evidence, independent of when this process starts. These
 # owner-seeded aggregates exercise the real summary without changing its SQL.
 with db.connect() as c:
  with c.transaction(force_rollback=True):
   anchor=c.execute("select date_bin(interval '10 minutes',clock_timestamp(),'2000-01-01'::timestamptz)").fetchone()[0]
   insert='insert into private.client_failure_buckets(bucket,build_id,operation,category,reports,actors,admin_reports) values (%s,%s,%s,%s,%s,%s,%s)'
   for op in OPERATIONS:
    for minutes,count in [(20,60),(10,40)]:
     c.execute(insert,[anchor-timedelta(minutes=minutes),'a'*64,op,'service_failure',count,count,0])
   assert c.execute('select sum(reports) from private.client_failure_buckets').fetchone()[0]==500
   assert dict(c.execute('select operation,sum(reports) from private.client_failure_buckets group by operation').fetchall())==dict.fromkeys(OPERATIONS,100)
   # A summary is the largest qualifying bucket, never the 100-report sum.
   expected=expected_summary(dict.fromkeys(OPERATIONS,60))
   assert_summary(c,expected)
   for minutes,op,reports,actors_count,admin_reports in [
    (20,'auth_action',2,2,0),(10,'auth_action',2,2,0), # Four in total cannot meet three in one bucket.
    (10,'page_execution',5,1,0),(10,'content_action',3,1,2), # One actor is private; two admin reports are insufficient.
    (10,'answer_submit',3,2,0),(10,'admin_action',3,1,3), # Exact public and administrator thresholds.
    (80,'feedback_publish',99,99,0), # Outside the 70-minute summary window.
   ]:
    c.execute(insert,[anchor-timedelta(minutes=minutes),'a'*64,op,'request_failed',reports,actors_count,admin_reports])
   assert_summary(c,expected_summary({'answer_submit':3,'admin_action':3},'request_failed')+expected)
  assert c.execute('select count(*) from private.client_failure_buckets').fetchone()[0]==0
 proof.update({'crossBucketMaximumVerified':True,'summaryPrivacyThresholdsVerified':True})
 print('PASS deterministic 60/40 buckets, maximum rather than sum, and summary privacy thresholds',flush=True)
 for invalid in [report(page=None),report(answer='canary'),report(buildId='b'*64),report(status='503')]:
  assert record(actors[0],invalid)=='invalid'
 first=report();assert record(actors[0],first)=='accepted';assert record(actors[0],first)=='duplicate'
 for op in OPERATIONS[1:]:assert record(actors[0],report(op))=='accepted'
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  outcomes=list(pool.map(lambda actor:record(actor,report()),actors[1:100]))
 assert set(outcomes)<= {'accepted','limited'}, {x:outcomes.count(x) for x in set(outcomes)}
 for actor,outcome in zip(actors[1:100],outcomes):
  if outcome=='limited':assert record(actor,report())=='accepted'
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
  outcomes=list(pool.map(lambda pair:record(pair[0],report(pair[1])),[(a,op) for a in actors[1:100] for op in OPERATIONS[1:]]))
 assert set(outcomes)<= {'accepted','limited'}, {x:outcomes.count(x) for x in set(outcomes)}
 proof['concurrentAdmissionRefusals']=outcomes.count('limited')
 # A busy diagnostic lock may drop reports, never business actions. Explicit
 # test-only sequential calls complete the exact ingestion totals; separate probes
 # below verify each hourly ceiling independently of boundary timing.
 for (actor,op),outcome in zip([(a,op) for a in actors[1:100] for op in OPERATIONS[1:]],outcomes):
  if outcome=='limited':assert record(actor,report(op))=='accepted'
 with db.connect() as c:
  assert c.execute('select sum(accepted) from private.client_failure_hours').fetchone()[0]==500
  assert c.execute('select count(*) from private.client_failure_events').fetchone()[0]==500
  totals=dict.fromkeys(OPERATIONS,100)
  assert dict(c.execute('select operation,count(*) from private.client_failure_events group by operation').fetchall())==totals
  assert dict(c.execute('select operation,sum(reports) from private.client_failure_buckets group by operation').fetchall())==totals
  maxima=dict(c.execute('select operation,max(reports) from private.client_failure_buckets group by operation').fetchall())
  assert_summary(c,expected_summary(maxima))
  # Admission can legitimately cross an hour. Prove each hard ceiling in its
  # own rolled-back fixture, calling the real collector as service_role. Retry
  # only if the wall-clock hour changed during the probe, never for a refusal.
  for cap in ['actor','global']:
   stable=False
   for _ in range(3):
    with c.transaction(force_rollback=True):
     hour=c.execute("select date_trunc('hour',clock_timestamp())").fetchone()[0]
     accepted=5 if cap=='actor' else 500
     c.execute('insert into private.client_failure_hours(hour,accepted) values (%s,%s) on conflict(hour) do update set accepted=excluded.accepted',[hour,accepted])
     if cap=='actor':
      for op in OPERATIONS:
       c.execute('insert into private.client_failure_events(actor_id,event_id,received_at,build_id,operation,category) values (%s,%s,%s,%s,%s,%s)',[actors[100][0],str(uuid.uuid4()),hour,'a'*64,op,'service_failure'])
     c.execute('set local role service_role')
     outcome=c.execute('select public.service_record_client_failure(%s,%s,%s::jsonb)',[*actors[100],json.dumps(report('auth_action'))]).fetchone()[0]
     c.execute('reset role')
     if c.execute("select date_trunc('hour',clock_timestamp())").fetchone()[0]!=hour:
      continue
     assert outcome=='limited',(cap,outcome)
     assert c.execute('select accepted from private.client_failure_hours where hour=%s',[hour]).fetchone()[0]==accepted
     stable=True
    if stable:break
   assert stable,'no stable hour for quota probe'
  assert c.execute('select sum(accepted) from private.client_failure_hours').fetchone()[0]==500
  assert c.execute('select count(*) from private.client_failure_events').fetchone()[0]==500
  proof['perOperationTotalsVerified']=True
  for role in ['anon','authenticated']:
   assert c.execute('select has_function_privilege(%s,%s,%s)',[role,'public.service_record_client_failure(uuid,uuid,jsonb)','EXECUTE']).fetchone()[0] is False
   assert c.execute('select has_function_privilege(%s,%s,%s)',[role,'public.service_read_client_failure_summary()','EXECUTE']).fetchone()[0] is False
   assert c.execute("select count(*) from pg_class t join pg_namespace n on n.oid=t.relnamespace where n.nspname='private' and t.relname like 'client_failure_%%' and t.relkind='r' and (not t.relrowsecurity or has_table_privilege(%s,t.oid,'SELECT,INSERT,UPDATE,DELETE'))",[role]).fetchone()[0]==0
  c.execute('delete from auth.sessions where id=%s',[actors[0][1]])
  assert record(actors[0],first)=='inactive'
  c.execute("update public.profiles set account_status='suspended' where id=%s",[actors[1][0]])
  assert record(actors[1],report())=='inactive'
  c.execute("update public.profiles set account_status='active' where id=%s",[actors[1][0]])
  c.execute('delete from public.profiles where id=%s',[actors[0][0]])
  assert c.execute('select count(*) from private.client_failure_events where actor_id=%s',[actors[0][0]]).fetchone()[0]==0
  c.execute("update private.client_failure_events set received_at=clock_timestamp()-interval '24 hours'")
  c.execute("update private.client_failure_buckets set bucket=bucket-interval '8 days'")
  existing_jobs=c.execute('select jobname,schedule,command,active from cron.job order by jobname').fetchall()
  c.execute((ROOT/'supabase/updates/activation/bf22_client_failure_retention.sql').read_text())
  job,command=c.execute("select jobid,command from cron.job where jobname='haiedu-bf22-client-failure-retention'").fetchone()
  c.execute("select cron.schedule('haiedu-bf22-client-failure-retention','1 second',%s)",[command])
  deadline=time.monotonic()+20
  # The scheduler records 'succeeded' in a separate commit after the job's deletions, so wait for both.
  def retention_state():
   return (c.execute('select count(*) from private.client_failure_events').fetchone()[0],
    c.execute("select count(*) from cron.job_run_details where jobid=%s and status='succeeded'",[job]).fetchone()[0])
  while time.monotonic()<deadline:
   remaining,succeeded=retention_state()
   if remaining==0 and succeeded:break
   time.sleep(.2)
  remaining,succeeded=retention_state()
  assert remaining==0 and succeeded>=1,(remaining,succeeded)
  c.execute('select cron.unschedule(%s)',[job])
  assert c.execute('select jobname,schedule,command,active from cron.job order by jobname').fetchall()==existing_jobs
  proof['realRetentionSchedulerVerified']=True
  assert c.execute('select count(*) from private.client_failure_events').fetchone()[0]==0
  assert c.execute('select count(*) from private.client_failure_buckets').fetchone()[0]==0
 proof.update({'passed':True,'concurrentActors':100,'admittedReports':500,'perActorAndGlobalCaps':True,'privacyAndErasure':True,'revokedSessionRejected':True,'expiryVerified':True})
 print('PASS 100 actors, atomic 500-report ceiling, private grants, revocation, erasure and expiry',flush=True)
print(json.dumps(proof,sort_keys=True),flush=True)
print('PASS owned local stack removed',flush=True)
