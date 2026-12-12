#!/usr/bin/env python3
"""Qualify exact-v1 apply hashing on a newly owned local provider.

Old evidence/runners stay unchanged. Actual f49 function-only upgrade, durable
mutations, natural lock observation and HTTP samples are separate evidence.
No DSN, hosted target, credentials or existing container is accepted.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import statistics
import subprocess
import tempfile
import time
import traceback
import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt,GrantStmt
from pglast.enums import ObjectType
from pglast.stream import RawStream
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('apply_scoped_helpers',ROOT/'tests/curriculum-transition-preview-integration.py')
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
core,require,digest=p.core,p.require,p.digest
capacity,work,compat,reversal,history=p.capacity,p.work,p.compat,p.reversal,p.history
OLD_SQL='tests/fixtures/curriculum-transition-scoped-preview-v1.sql'
OLD_SHA='f49ebc78b8b1e5fc369ce0eb515c9713548376782d6fcb867cc2610270d93bd1'
STATE_SQL='supabase/proposals/curriculum-transition/state.sql'
FILES=tuple(dict.fromkeys((*p.FILES,OLD_SQL,'tests/curriculum-transition-apply-integration.py')))
REUSED={
 'baseline':('docs/evidence/sprint-18-curriculum-transition-preview-optimized-baseline-20261210.json','68b5137b5f5ffd4853e1aa5620f66e81d84815a6a0ecf77441fb45bfe94ba572'),
 'elevated':('docs/evidence/sprint-18-curriculum-transition-preview-optimized-elevated-20261210.json','f4d2d6c8f24a38545cdb17b3da067a59889aad30aed7f970fdbd30f52de0e654')}

def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def ms(start):return round((time.perf_counter()-start)*1000,3)
def stats(values):return {'n':len(values),'minMs':min(values),'medianMs':statistics.median(values),'maxMs':max(values),'samplesMs':values,'percentileGuarantee':False}
def call(*args,**kwargs):return p.call(*args,**kwargs)
def ready(*args):return p.ready(*args)

def reused_evidence(tier):
 path,expected=REUSED[tier];data=(ROOT/path).read_bytes();require(hashlib.sha256(data).hexdigest()==expected,'prior_preview_receipt_changed')
 prior=json.loads(data);require(prior['passed'] is True,'prior_preview_not_passed')
 changes=[name for name,value in prior['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=value]
 require(set(changes)=={STATE_SQL,core.TRANSITION_SQL,'supabase/proposals/curriculum-transition/transition.template.sql'},'unexpected_prior_preview_source_delta')
 return {'path':path,'sha256':expected,'priorCompletedGroupsReferenced':len(prior['checks']),
 'unchangedRunnerInputs':len(prior['runnerSources'])-len(changes),'declaredChangedInputs':sorted(changes),
 'scope':'Prior scoped-preview behavior reused for unchanged observer/token/actor/API/locks sources. New state hashing and late finalizer authority are qualified here; groups are not counted twice.'}

def auth_rows_hash(database):
 """Hash complete owned Auth rows inside PostgreSQL, returning no row content."""
 with database.connect() as c:
  entries=[]
  relations=c.execute("SELECT tablename FROM pg_tables WHERE schemaname='auth' ORDER BY tablename").fetchall()
  for (name,) in relations:
   query=sql.SQL('SELECT count(*),encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(s) ORDER BY to_jsonb(s)::text COLLATE "C"),\'[]\'::jsonb)::text,\'UTF8\')),\'hex\') FROM {}.{} s').format(sql.Identifier('auth'),sql.Identifier(name))
   count,value=c.execute(query).fetchone();entries.append({'relation':'auth.'+name,'rowCount':count,'sha256':value})
 return digest(entries)

def exact_state(database,operation):
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL TRANSACTION READ ONLY');c.execute("SET LOCAL statement_timeout='20s'")
  return c.execute('SELECT private.curriculum_transition_state(%s::jsonb)',[Jsonb(operation)]).fetchone()[0]

def upgrade(database,common):
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();old_ast=parse_sql(old);new_ast=parse_sql(new)
 def fn(stmt):return isinstance(stmt,CreateFunctionStmt) or isinstance(stmt,GrantStmt) and stmt.objtype==ObjectType.OBJECT_FUNCTION
 def definitions(tree):return {'.'.join(x.sval for x in r.stmt.funcname):RawStream()(r.stmt) for r in tree if isinstance(r.stmt,CreateFunctionStmt)}
 require([RawStream()(r.stmt) for r in old_ast if not fn(r.stmt)]==[RawStream()(r.stmt) for r in new_ast if not fn(r.stmt)],'apply_upgrade_nonfunction_ddl_changed')
 a,b=definitions(old_ast),definitions(new_ast);changed=[name for name in sorted(set(a)|set(b)) if a.get(name)!=b.get(name)]
 require(changed==['private.curriculum_transition_finalize','private.curriculum_transition_state'],'apply_upgrade_unrelated_function_changed')
 with database.connect() as c:op=c.execute("SELECT private.curriculum_transition_normalize('preview',%s::jsonb)",[Jsonb(common)]).fetchone()[0]
 before_rows=core.protected_hash(database);before_auth=auth_rows_hash(database)
 before={'normalizedOperation':exact_state(database,op),'emptyOperation':exact_state(database,{})}
 raw=new.encode();count=0
 with database.connect() as c,c.transaction():
  for node in new_ast:
   if fn(node.stmt):
    if isinstance(node.stmt,CreateFunctionStmt):require(node.stmt.replace is True,'apply_upgrade_not_replace')
    end=node.stmt_location+node.stmt_len if node.stmt_len else len(raw)
    c.execute(raw[node.stmt_location:end].decode()+';');count+=1
  c.execute("NOTIFY pgrst,'reload schema'")
 after={'normalizedOperation':exact_state(database,op),'emptyOperation':exact_state(database,{})}
 require(before==after,'apply_upgrade_complete_v1_state_changed')
 require(core.protected_hash(database)==before_rows and auth_rows_hash(database)==before_auth,'apply_upgrade_changed_row_data')
 return {'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(raw).hexdigest(),'changedFunctions':changed,
 'nonFunctionDdlIdentical':True,'functionStatementsApplied':count,'applicationAndCompleteAuthRowsUnchanged':True,
 'wholeStateExactForNormalizedOperation':True,'wholeStateExactForEmptyObject':True,'before':before,'after':after}

EDGE_SQL='''WITH cases(name) AS (VALUES ('empty'),('null_fields'),('escaping_unicode'),('numeric_nested'),('duplicates')),
 data(name,t,n,b,j) AS (VALUES
 ('null_fields',NULL::text,NULL::numeric,NULL::boolean,NULL::jsonb),
 ('escaping_unicode','quote '||chr(34)||' slash '||chr(92)||chr(10)||chr(9)||' text '||chr(1344)||chr(128512),-1.2300::numeric,false,jsonb_build_object('array',jsonb_build_array('x] , [ y',NULL,chr(34)))),
 ('numeric_nested','brackets ] } , [ {',1000000000000000000000000000000000.000001::numeric,true,jsonb_build_object('obj',jsonb_build_object('a',NULL,'z',jsonb_build_array(0.0000::numeric,true,false)))),
 ('duplicates','same',1.00::numeric,true,'{}'::jsonb),('duplicates','same',1.00::numeric,true,'{}'::jsonb)),
 results AS (SELECT c.name,r.* FROM cases c CROSS JOIN LATERAL(
 SELECT count(*) row_count,
 coalesce(jsonb_agg(to_jsonb(projected) ORDER BY to_jsonb(projected)::text COLLATE "C"),'[]'::jsonb)::text old_text,
 '['||coalesce(string_agg(to_jsonb(projected)::text COLLATE "C",', ' ORDER BY to_jsonb(projected)::text COLLATE "C"),'')||']' new_text
 FROM (SELECT d.t,d.n,d.b,d.j FROM data d WHERE d.name=c.name) projected) r)
 SELECT jsonb_build_object('allBytesEqual',bool_and(convert_to(old_text,'UTF8')=convert_to(new_text,'UTF8')),
 'allHashesEqual',bool_and(sha256(convert_to(old_text,'UTF8'))=sha256(convert_to(new_text,'UTF8'))),
 'cases',jsonb_agg(jsonb_build_object('case',name,'rowCount',row_count,'bytesEqual',old_text=new_text) ORDER BY name)) FROM results'''
def edge_matrix(database):
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL TRANSACTION READ ONLY');actual=c.execute(EDGE_SQL).fetchone()[0]
 expected={'allBytesEqual':True,'allHashesEqual':True,'cases':[{'case':name,'rowCount':count,'bytesEqual':True} for name,count in [('duplicates',2),('empty',0),('escaping_unicode',1),('null_fields',1),('numeric_nested',1)]]}
 require(actual==expected,'apply_canonical_text_edge_semantics_changed')
 return {'readOnlyPostgresQuery':True,'querySha256':hashlib.sha256(EDGE_SQL.encode()).hexdigest(),'actual':actual,
 'scope':'Typed canonical serialization edge cases; no application data writes or guard bypass.'}

def current_b(database,context,task):
 with database.connect() as c:return c.execute('SELECT to_jsonb(w)::text FROM public.written_work w WHERE task_version_id=%s AND student_id=%s',[task,context['studentId']]).fetchone()

def durable_receipt(database,result,expected_token,*,require_mappings=True):
 require(result['action']=='commit' and result['idempotent'] is False,'apply_mutation_not_new_commit')
 receipt=result['receipt'];require(receipt['beforeStateSha256']==expected_token,'apply_receipt_lost_scoped_expected_token')
 with database.connect() as c:
  row=c.execute('SELECT to_jsonb(r) FROM private.curriculum_transition_receipts r WHERE id=%s',[receipt['id']]).fetchone()
  schools=c.execute('''SELECT count(*),count(DISTINCT e.school_id),count(DISTINCT m.id)
   FROM private.curriculum_transition_participants p JOIN public.institutional_class_enrollments e ON e.id=p.enrollment_id
   LEFT JOIN private.baseline_compatibility_mappings m ON m.id=p.mapping_id
   WHERE p.receipt_id=%s''',[receipt['id']]).fetchone()
 require(row is not None and schools[:2]==(2,2) and (not require_mappings or schools[2]==2),'apply_two_school_receipt_or_mappings_not_durable')
 return {'parentReceiptDurable':True,'participants':2,'schools':2,'mappingRows':schools[2],'beforeStateMatchesScopedToken':True}

def reverse(database,base,stack,token,target,first):
 common=core.scope(target,first,(),direction='rollback');observed,_=ready(base,stack,token,common)
 result,elapsed=call(base,stack,token,'commit',core.commit_payload(common,observed),database=database)
 durable_receipt(database,result,observed['stateSha256'],require_mappings=False)
 with database.connect() as c:
  require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s',[first['release']]).fetchone()==('pilot',),'apply_reverse_source_not_pilot')
  require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s',[target['release']]).fetchone()==('retired',),'apply_reverse_target_not_retired')
 return {'httpMs':elapsed,'receipt':result['receipt'],'durable':True}

def natural_apply(database,token,payload,writer_token,context,task,revision,record):
 """One natural direct-service commit; never holds or sleeps in executor.

 RPC and outer COMMIT are client wall boundaries. Polling perturbs this extra
 sample. The attempts ExclusiveLock interval is only a lower bound, not exact
 occupancy of all105relations. The normal business writer always rolls back.
 """
 before=core.preserved_hash(database);b_before=current_b(database,context,task)
 record.update(outcome='started',pollSeconds=.002,noArtificialExecutorHold=True,
  observedRelation='public.attempts',observedLockMode='ExclusiveLock',expectedClosureRelations=105,expectedLearnerAdvisoryKeys=6)
 with database.connect() as executor,database.connect() as writer,database.connect() as observer:
  executor.execute('BEGIN');executor.execute("SET LOCAL statement_timeout='20s'")
  writer.execute('BEGIN');writer.execute("SET LOCAL statement_timeout='20s'");writer.execute('SET LOCAL ROLE service_role')
  first=last=None;maximum_advisory=maximum_closure=0;writer_future=None;blocked=False;wait_locks=set();polls=0
  timing={};writer_done=None;commit_phase_seen=False
  def execute():
   timing['started']=time.perf_counter();timing['phase']='rpc'
   try:
    at=time.perf_counter();value=core.service_in_transaction(executor,token,'commit',payload);body=ms(at);record['rpcClientWallMs']=body
    timing['phase']='commit';at=time.perf_counter();executor.execute('COMMIT');outer=ms(at)
    timing['finished']=time.perf_counter();timing['phase']='finished'
    return value,body,outer,round((timing['finished']-timing['started'])*1000,3)
   except Exception as failed:
    executor.execute('ROLLBACK');timing['phase']='failed';record.update(outcome='database_or_contract_refusal',failureType=type(failed).__name__,elapsedClientWallMs=ms(timing['started']))
    if isinstance(failed,psycopg.Error):record.update(sqlstate=failed.sqlstate,error=failed.diag.message_primary if (failed.diag.message_primary or '').startswith('curriculum_transition_') else 'bounded_database_refusal')
    raise
  def write():
   at=time.perf_counter()
   try:
    value=capacity.writer_sql(writer,writer_token,context,task,revision,'Synthetic concurrent B save rolled back after natural apply fence.')
    require(value.get('work') is not None,'natural_normal_writer_no_work')
    return ms(at),time.perf_counter()
   finally:writer.execute('ROLLBACK')
  try:
   with ThreadPoolExecutor(max_workers=2) as pool:
    future=pool.submit(execute)
    while not future.done():
     polls+=1
     locked,advisory,closure=observer.execute('''SELECT
      EXISTS(SELECT 1 FROM pg_locks WHERE pid=%s AND relation='public.attempts'::regclass AND mode='ExclusiveLock' AND granted),
      (SELECT count(*) FROM pg_locks WHERE pid=%s AND locktype='advisory' AND granted),
      (SELECT count(*) FROM pg_locks l JOIN pg_class c ON c.oid=l.relation JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE l.pid=%s AND l.mode='ExclusiveLock' AND l.granted AND n.nspname IN ('auth','public','private'))''',
       [executor.info.backend_pid]*3).fetchone()
     maximum_advisory=max(maximum_advisory,advisory);maximum_closure=max(maximum_closure,closure)
     if locked:
      now=time.perf_counter();first=first or now;last=now
      if timing.get('phase')=='commit':commit_phase_seen=True
      if advisory>=6 and closure>=105 and writer_future is None:writer_future=pool.submit(write)
     if writer_future is not None and not writer_future.done():
      blocked=blocked or observer.execute('SELECT %s=ANY(pg_blocking_pids(%s))',[executor.info.backend_pid,writer.info.backend_pid]).fetchone()[0]
      wait_locks.update(observer.execute('''SELECT l.locktype,l.mode,n.nspname||'.'||c.relname
       FROM pg_locks l LEFT JOIN pg_class c ON c.oid=l.relation LEFT JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE l.pid=%s AND NOT l.granted''',[writer.info.backend_pid]).fetchall())
     time.sleep(.002)
    value,body,outer,total=future.result(timeout=25)
    require(writer_future is not None,'natural_apply_writer_never_scheduled')
    writer_ms,writer_done=writer_future.result(timeout=25)
   record.update(outcome='committed',rpcClientWallMs=body,outerCommitClientWallMs=outer,rpcAndCommitClientWallMs=total,
    observerPollCount=polls,exclusiveLockObserved=first is not None,
    observedExclusiveLowerBoundMs=round((last-first)*1000,3) if first else None,
    exclusiveObservedDuringClientCommitPhase=commit_phase_seen,maximumObservedGrantedAdvisoryKeys=maximum_advisory,
    maximumObservedApplicationExclusiveRelations=maximum_closure,normalBWriterScheduledAfterFullClosureAndLearnerKeys=True,
    normalBWriterBlockerObserved=blocked,normalBWriterClientWallMs=writer_ms,
    normalBWriterCompletedAfterLastObservedExclusive=writer_done>=last if last else False,
    normalBWriterTransactionRolledBack=True,
    normalBWriterObservedUngrantedLocks=[{'lockType':kind,'mode':mode,'relation':relation} for kind,mode,relation in sorted(wait_locks,key=str)],
    writerScope='Other programme, same fictional person as one scoped learner; global table and shared learner advisory fences can both apply.',
    timingScope='Instrumented natural SQL service RPC plus ordinary deferred COMMIT, distinct from unobserved HTTP samples. Public.attempts interval is a lower bound within105closure; client RPC/COMMIT wall is not exact whole-fence duration.')
   require(first is not None and maximum_closure>=105 and maximum_advisory>=6 and blocked and writer_done>=last,'natural_apply_fence_or_writer_block_not_observed')
   receipt=durable_receipt(database,value,payload['expectedStateSha256']);record['durableReceipt']=receipt
  finally:executor.execute('ROLLBACK');writer.execute('ROLLBACK')
 require(core.preserved_hash(database)==before,'natural_apply_changed_preserved_history')
 require(current_b(database,context,task)==b_before,'rolled_back_natural_writer_changed_latest_b')
 record.update(allPreservedApplicationRowsUnchanged=True,latestBWorkUnchanged=True)
 return value

def http_pairs(database,base,stack,token,first,target,context,task,record):
 forward=[];back=[];record.update(partialForwardHttpMs=forward,partialReverseHttpMs=back,nRequested=3,
  scope='Unobserved pooled HTTP paths after prior setup and durable cycles; no lock polling. Retained compatibility mappings, plannedGrants empty. Warm data, no cold-cache claim.')
 with database.connect() as c:students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=core.unchanged_learning(database,students);b_before=current_b(database,context,task)
 for _ in range(3):
  common=core.scope(first,target);observed,_=ready(base,stack,token,common)
  before=core.preserved_hash(database);result,elapsed=call(base,stack,token,'commit',core.commit_payload(common,observed),database=database)
  durable_receipt(database,result,observed['stateSha256']);forward.append(elapsed)
  require(core.preserved_hash(database)==before,'http_apply_changed_preserved_rows')
  reversed_result=reverse(database,base,stack,token,target,first);back.append(reversed_result['httpMs'])
 require(core.unchanged_learning(database,students)==original,'http_apply_changed_original_results')
 require(current_b(database,context,task)==b_before,'http_apply_changed_latest_b')
 record.update(forwardHttp=stats(forward),reverseHttp=stats(back),latestBAndOriginalResultsUnchanged=True)


def deferred_expiry(database,base,stack,token,common):
 """Disclosed timing seam only for the functional finalizer denial.

 Eight seconds of actual live provider authority allow the real RPC to reach
 PostgREST COMMIT. A new additive deferred nine-second wait then lets the
 candidate actor/finalizer reject natural expiry. Never a performance sample.
 """
 session=compat.claims(token)['session_id']
 with database.connect() as c,c.transaction():
  catalogue=core.comparison.baseline.digest(core.capture(c))
  original=c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()[0]
  c.execute('''CREATE FUNCTION private.apply_fixture_deferred_wait() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $body$
   BEGIN PERFORM pg_catalog.pg_sleep(9);RETURN NEW;END;$body$;
   CREATE CONSTRAINT TRIGGER a_apply_fixture_deferred_wait AFTER INSERT ON private.curriculum_transition_receipts
   DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.apply_fixture_deferred_wait();''')
  c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '8 seconds' WHERE id=%s",[session])
 try:
  observed,_=ready(base,stack,token,common);payload=core.commit_payload(common,observed);before=core.protected_hash(database)
  with ThreadPoolExecutor(max_workers=1) as pool:
   pending=pool.submit(call,base,stack,token,'commit',payload,database=database,expected=403,error='curriculum_transition_forbidden');deadline=time.monotonic()+7;wait=None
   with database.connect() as observer:
    while time.monotonic()<deadline:
     row=observer.execute("""SELECT upper(btrim(a.query)) LIKE 'COMMIT%%',a.backend_type,clock_timestamp()<s.not_after
      FROM pg_stat_activity a CROSS JOIN auth.sessions s WHERE a.pid<>pg_backend_pid() AND a.backend_type='client backend'
      AND a.wait_event='PgSleep' AND s.id=%s""",[session]).fetchone()
     if row and row[0] and row[2]:wait={'queryIsCommit':True,'backendType':row[1],'waitEvent':'PgSleep','actorStillLiveWhenObserved':True};break
     time.sleep(.02)
   value,http_ms=pending.result(timeout=18);status=403
  require(wait is not None,'natural_expiry_commit_wait_not_observed_while_live')
  require((status,value)==(403,{'error':'curriculum_transition_forbidden'}),'natural_expiry_not_fixed_http403')
  require(core.protected_hash(database)==before,'natural_expiry_left_partial_transition')
  with database.connect() as c:
   require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',[compat.claims(token)['sub'],payload['requestId']]).fetchone()==(0,),'natural_expiry_receipt_persisted')
  return {'controlledFixtureTimingSeam':'Temporary additive9second deferred trigger precedes candidate finalizer with retained initial authority check; actual provider session expires naturally after8seconds.',
   'httpStatus':403,'httpClientWallMs':http_ms,'observedWait':wait,'refusalAtOuterPostgrestCommit':True,'fullProtectedStateRolledBack':True,'receiptAbsent':True,
   'existingTriggersDisabled':False,'fixtureActorDeadlineRestoredSeparately':True,'performanceSample':False}
 finally:
  with database.connect() as c,c.transaction():
   c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s',[original,session])
   c.execute('DROP TRIGGER a_apply_fixture_deferred_wait ON private.curriculum_transition_receipts');c.execute('DROP FUNCTION private.apply_fixture_deferred_wait()')
   require(core.comparison.baseline.digest(core.capture(c))==catalogue,'natural_expiry_seam_catalogue_not_restored')

def expiry_inside_capture(database,token,common,*,old_control):
 """Only '{}' capture sleeps after reading its real result; no row rewrite.

 This isolated functional seam exposes authority expiring during the final
 preservation scan. Its deliberate wait is excluded from every timing sample.
 """
 session=compat.claims(token)['session_id'];before=core.protected_hash(database)
 with database.connect() as c,c.transaction():
  catalogue=core.comparison.baseline.digest(core.capture(c))
  original=c.execute("SELECT pg_get_functiondef('private.curriculum_transition_state(jsonb)'::regprocedure)").fetchone()[0]
  original_deadline=c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()[0]
  clone=original.replace('private.curriculum_transition_state(','private.apply_fixture_state_original(',1)
  require(clone!=original,'state_delay_clone_not_named')
  c.execute(clone);c.execute('REVOKE ALL ON FUNCTION private.apply_fixture_state_original(jsonb) FROM PUBLIC,anon,authenticated,service_role')
  c.execute('''CREATE OR REPLACE FUNCTION private.curriculum_transition_state(p_operation jsonb) RETURNS jsonb
   LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $fixture$
   DECLARE captured jsonb;
   BEGIN captured:=private.apply_fixture_state_original(p_operation);
    IF p_operation='{}'::jsonb THEN PERFORM pg_sleep(3.5);END IF;
    RETURN captured;
   END;$fixture$''')
 result=None;returned=False;error=None;wait=None;after_deadline=False
 try:
  observed=core.service(database,token,'preview',common);core.require_ready(observed);payload=core.commit_payload(common,observed)
  with database.connect() as c:c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '3 seconds' WHERE id=%s",[session])
  def execute():
   nonlocal returned
   with database.connect() as executor:
    executor.execute('BEGIN');executor.execute("SET LOCAL statement_timeout='10s'")
    try:
     value=core.service_in_transaction(executor,token,'commit',payload);returned=True;executor.execute('COMMIT');return value
    finally:executor.execute('ROLLBACK')
  with ThreadPoolExecutor(max_workers=1) as pool:
   future=pool.submit(execute);deadline=time.monotonic()+2.8
   with database.connect() as observer:
    while time.monotonic()<deadline:
     row=observer.execute("""SELECT upper(btrim(a.query)) LIKE 'COMMIT%%',clock_timestamp()<s.not_after
      FROM pg_stat_activity a CROSS JOIN auth.sessions s WHERE a.pid<>pg_backend_pid() AND a.backend_type='client backend'
      AND a.wait_event='PgSleep' AND s.id=%s""",[session]).fetchone()
     if row and row[0] and row[1]:wait={'queryIsCommit':True,'waitEvent':'PgSleep','actorLiveAtCaptureDelay':True};break
     time.sleep(.01)
   try:result=future.result(timeout=10)
   except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
  with database.connect() as c:after_deadline=c.execute('SELECT clock_timestamp()>=not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()[0]
  require(wait is not None and returned and after_deadline,'capture_expiry_schedule_not_observed')
  if old_control:
   require(error is None and result is not None,'old_capture_expiry_counterexample_not_reproduced')
   durable_receipt(database,result,payload['expectedStateSha256'])
  else:
   require(error=={'sqlstate':'P0001','message':'curriculum_transition_forbidden'},'late_capture_expiry_not_refused')
   require(core.protected_hash(database)==before,'late_capture_expiry_left_partial_commit')
   with database.connect() as c:
    require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',[compat.claims(token)['sub'],payload['requestId']]).fetchone()==(0,),'late_capture_expiry_receipt_persisted')
    require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'late_capture_expiry_scope_persisted')
  return {'oldControl':old_control,'rpcReturnedBeforeCommit':True,'observedWait':wait,
   'providerAuthorityNaturallyExpiredDuringDelayedFinalCapture':True,'oldControlCommittedAfterDeadline':old_control,
   'newOuterCommitRefusedAndFullyRolledBack':not old_control,'fixtureActorDeadlineRestoredSeparately':True,'newReceiptAbsent':not old_control,'error':error,
   'oldControlDurableReceipt':result['receipt'] if old_control else None,
   'controlledFixtureTimingSeam':'Temporary read-only state wrapper captures real result then sleeps3.5seconds only for empty operation; provider deadline preset3seconds. No existing trigger disabled.',
   'scope':'Late logical authorization before durability, not an exact WAL/fsync instant guarantee. Deliberate delay is never a performance sample.'}
 finally:
  with database.connect() as c,c.transaction():
   c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s',[original_deadline,session])
   c.execute(original);c.execute('DROP FUNCTION private.apply_fixture_state_original(jsonb)')
   require(core.comparison.baseline.digest(core.capture(c))==catalogue,'capture_expiry_seam_catalogue_not_restored')
  with database.connect() as c:require(c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()==(original_deadline,),'capture_expiry_actor_deadline_not_restored')

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--tier',choices=('baseline','elevated'),required=True)
 parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'old_scoped_sql_fixture_changed')
 os.umask(0o077);output=args.evidence_dir.resolve();output.mkdir(parents=True,exist_ok=False);private=output/'private-diagnostics';private.mkdir()
 run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'tier':args.tier,'passed':False,'startedAt':datetime.now(timezone.utc).isoformat(),
 'runnerSources':hashes(),'httpAttempts':p.HTTP_ATTEMPTS,'checks':[],'productionTouched':False,'hostedTargetTouched':False,
 'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
 'scope':'Owned real PostgreSQL/Auth/MFA/Edge. Exact-v1 canonical text apply hashing retains105globalfence and adds a late pre-durable actor recheck. Local bounded evidence, not production SLO/concurrency/WAL-time acceptance.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  proof['reusedPreviewEvidence']=reused_evidence(args.tier);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-apply-hash-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['forwardUpdates']=database.apply(plan);proof['machine']=capacity.machine(database)
    proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE}
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    fixture=core.seed_roles(database,assessment_files=True);setup=core.seed_revision_contexts(database,fixture)
    first,other=setup['contexts'];control=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
    b_task=work.seed_task(database,control,admin['id'],'apply_b_'+run,baseline=False)
    target_task=work.seed_task(database,target,admin['id'],'apply_target_'+run,baseline=False)
    with database.connect() as c,c.transaction():
     c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
     c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']}
     token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=token
     saved={ctx['studentId']:reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in (first,other)}
     for ctx in (first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     control_saved=reversal.saved_work(base,stack,tokens[control['studentId']],control)
     core.preflight.finish_practice(base,stack,tokens[control['studentId']],control_saved['practice'])
     version=p.accepted_version(database,base,stack,token,first,target)
     plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in (first,other)]
     synthetic=[]
     if args.tier=='elevated':
      volume=p.expand_unrelated(database,fixture,control,600,20,1000);synthetic=volume.pop('syntheticAuthSessionIds');proof['volume']=volume
     with database.connect() as c:c.execute('ANALYZE')
     old_payload,old_result,initial=p.durable_pair(database,base,stack,token,first,target,core.scope(first,target,plans))
     proof['oldCommittedReceipt']={'payload':old_payload,'result':old_result,'initialPair':initial}
     state={'revision':0};capacity.writer_http(base,stack,tokens[control['studentId']],control,b_task,state,'Synthetic latest B work committed before apply qualification.')
     original=core.unchanged_learning(database,[first['studentId'],other['studentId']]);latest_b=current_b(database,control,b_task)
     steady=core.scope(first,target)
     if args.tier=='baseline':
      proof['oldCaptureExpiryControl']=expiry_inside_capture(database,token,steady,old_control=True)
      proof['oldCaptureExpiryControl']['normalReverseAfterRestoringDeadline']=reverse(database,base,stack,token,target,first)
      check('actual old finalizer control commits after authority expires inside a delayed final capture; fixture authority/functions and ordinary reverse restore the source release')
     else:
      observed,_=ready(base,stack,token,steady);proof['pairedNaturalApply']={'scope':'One old/new natural direct-SQL pair in the same owned600dataset; each forward has a successful ordinary reversal to R1. Receipt/audit/timestamp cycles differ, not a simultaneous hardware/SLO trial.'}
      proof['pairedNaturalApply']['old']={};natural_apply(database,token,core.commit_payload(steady,observed),tokens[control['studentId']],control,b_task,state['revision'],proof['pairedNaturalApply']['old'])
      proof['pairedNaturalApply']['oldReverse']=reverse(database,base,stack,token,target,first)
     pending_common=steady
     if args.tier=='baseline':
      with database.connect() as c:
       old_mapping_ids=[str(row[0]) for row in c.execute("SELECT id FROM private.baseline_compatibility_mappings WHERE target_release_id=%s AND status='active' ORDER BY id",[target['release']])]
      require(len(old_mapping_ids)==2,'old_two_school_mapping_count_mismatch')
      for identity in old_mapping_ids:compat.manage(base,stack,token,'revoke_mapping',{'mappingId':identity,'reason':compat.FICTIONAL_REASON})
      pending_common=core.scope(first,target,plans)
     observed,_=ready(base,stack,token,pending_common);pending=core.commit_payload(pending_common,observed)
     proof['upgrade']=upgrade(database,pending_common)
     after,_=ready(base,stack,token,pending_common);require(after==observed,'scoped_preview_changed_on_v1_hash_upgrade')
     before_preserved=core.preserved_hash(database)
     result,elapsed=call(base,stack,token,'commit',pending,database=database);details=durable_receipt(database,result,pending['expectedStateSha256'])
     require(core.preserved_hash(database)==before_preserved,'upgraded_apply_rewrote_preserved_rows')
     if args.tier=='baseline':
      with database.connect() as c:new_ids=[str(row[0]) for row in c.execute("SELECT id FROM private.baseline_compatibility_mappings WHERE target_release_id=%s AND status='active' ORDER BY id",[target['release']])]
      require(len(new_ids)==2 and not set(new_ids)&set(old_mapping_ids),'candidate_did_not_create_fresh_two_school_mappings')
     replay,_=call(base,stack,token,'commit',old_payload,database=database)
     require(replay['idempotent'] is True and replay['receipt']==old_result['receipt'],'old_committed_receipt_replay_changed')
     proof['pendingUpgradeApply']={'oldScopedTokenUnchanged':True,'completePreviewUnchanged':True,'actualPendingHttpApplySucceeded':True,
      'httpMs':elapsed,'receipt':result['receipt'],'durable':details,'oldCommittedReceiptReplayedExactly':True,
      'freshTwoSchoolMappingsCreated':args.tier=='baseline','plannedGrants':len(pending_common['plannedGrants'])}
     proof['pendingUpgradeApply']['reverse']=reverse(database,base,stack,token,target,first)
     require(core.unchanged_learning(database,[first['studentId'],other['studentId']])==original and current_b(database,control,b_task)==latest_b,'upgraded_apply_changed_original_or_latest_b')
     check('function-only upgrade preserves all application/Auth rows and complete v1 states; current scoped token actually applies, two-school mappings are durable, and old receipt replay stays exact')
     if args.tier=='baseline':
      proof['canonicalTextEdges']=edge_matrix(database);check('five typed PostgreSQL serialization cases preserve exact canonical UTF8 bytes and SHA256 including empty/null/Unicode/numeric/duplicate values')
     with database.connect() as c,c.transaction():catalogue_hash=core.comparison.baseline.digest(core.capture(c))
     proof['candidateCatalogueSha256']=catalogue_hash;proof['dataset']=capacity.metrics(database)
     observed,_=ready(base,stack,token,steady);record={}
     if args.tier=='elevated':proof['pairedNaturalApply']['new']=record
     else:proof['naturalApply']=record
     natural_apply(database,token,core.commit_payload(steady,observed),tokens[control['studentId']],control,b_task,state['revision'],record)
     record['normalReverse']=reverse(database,base,stack,token,target,first)
     check('natural apply retains105global fence and learner keys, blocks a real B writer until release, rolls that writer back and preserves latest B/original history')
     proof['unobservedHttpApply']={};http_pairs(database,base,stack,token,first,target,control,b_task,proof['unobservedHttpApply'])
     check('three unobserved actual HTTP forward/reverse pairs commit durably with retained mappings and preserve original results/latest B work')
     if args.tier=='baseline':
      proof['existingWriterBusy']=p.held_writer_preview(database,base,stack,token,tokens[control['studentId']],steady,control,b_task,state)
      observed,_=ready(base,stack,token,steady)
      def after(c,phase):
       if phase=='after':
        claims=compat.claims(tokens[first['studentId']])
        c.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
         [claims['sub'],claims['session_id'],'save',Jsonb(reversal.selection(target)),Jsonb({'taskId':target_task,'expectedRevision':0,'text':'Synthetic post-RPC target mutation must roll back.'})])
      proof['sameTransactionMutation']=core.failed_outer_commit(database,token,core.commit_payload(steady,observed),after,'curriculum_transition_finalizer_state_changed')
      proof['captureExpiry']=expiry_inside_capture(database,token,steady,old_control=False)
      proof['deferredHttpExpiry']=deferred_expiry(database,base,stack,token,steady)
      check('existing-writer busy refusal, post-RPC data mutation, authority expiry inside final capture and actual deferred HTTP expiry all refuse without partial transition')
     require(core.unchanged_learning(database,[first['studentId'],other['studentId']])==original and current_b(database,control,b_task)==latest_b,'final_original_or_latest_b_changed')
     for value in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=value);require(status in (200,204),'apply_fixture_logout_failed')
     with database.connect() as c,c.transaction():c.execute('DELETE FROM auth.sessions WHERE id=ANY(%s::uuid[])',[synthetic])
    with database.connect() as c,c.transaction():
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'apply_auth_sessions_left_open')
     require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'apply_capability_scope_leaked')
     require(core.comparison.baseline.digest(core.capture(c))==catalogue_hash,'apply_catalogue_not_restored')
    docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'apply_container_survived')
   cleaned=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True);require(cleaned.returncode==1 and not cleaned.stdout.strip(),'apply_network_survived')
  require(not scratch.exists(),'apply_bundle_survived');require(proof['runnerSources']==hashes(),'apply_source_changed_during_execution')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==value for name,value in proof['functionSources']['inputs'].items()),'apply_edge_source_changed')
  proof['ownedCleanupVerified']=True;proof['runnerAndCandidateUnchangedDuringExecution']=True;proof['passed']=True
  check('all sessions and owned containers/network/bundles are removed and exact sources/canonical catalogue remain frozen')
 except Exception as failed:
  proof['failureType']=type(failed).__name__;(private/'failure.txt').write_text(traceback.format_exc())
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  print('FAIL local apply qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)

if __name__=='__main__':main()
