#!/usr/bin/env python3
"""Bounded current programme-transition observations on newly owned local providers.

Independent baseline/elevated receipts. No target, DSN, credentials, existing
container, GUC tuning, stress duration or production operation is accepted.
Synthetic retained history is not concurrent learners or a production SLO.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import statistics
import subprocess
import tempfile
import threading
import time
import traceback

import psycopg
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_empty_draft_helpers',ROOT/'tests/curriculum-empty-draft-hints-integration.py')
e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e)
h,l,r,s,q,core,require,g,a,compat,fixture=e.h,e.l,e.r,e.s,e.q,e.core,e.require,e.g,e.a,e.compat,e.fixture
capacity=q.p.capacity
from curriculum_capacity_seed import expand_unrelated

SELF='tests/curriculum-transition-scoped-capacity.py'
TIERS={'baseline':(1,1,0),'elevated':(600,20,1000)}
PINS={core.TRANSITION_SQL:'eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2',
 e.PROPOSAL:'b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7'}
OLD_CAPACITY='docs/evidence/sprint-18-curriculum-transition-capacity-baseline-20261210.json'
ELEVATED_CAPACITY='docs/evidence/sprint-18-curriculum-transition-capacity-elevated-20261210.json'
CURRENT_FUNCTIONAL='docs/evidence/sprint-18-empty-draft-hints-provider-20261211.json'
BASELINE=Path('/workspace/work/sprint-18/scoped-capacity/evidence/baseline-manifest.json')
BASELINE_SHA='37b0ad1f8523fc590ef4138d0b74b21f8640319344c6d6c811ee8aad20628661'
FILES=tuple(dict.fromkeys((*e.FILES,SELF,'tests/fixtures/curriculum_capacity_seed.py',OLD_CAPACITY,ELEVATED_CAPACITY,CURRENT_FUNCTIONAL)))
HTTP_ATTEMPTS=[]
SQL_ATTEMPTS=[]


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def ms(start):return round((time.perf_counter()-start)*1000,3)
def stats(values):
 return {'n':len(values),'minMs':min(values),'medianMs':statistics.median(values),'maxMs':max(values),'samplesMs':values,'percentileGuarantee':False}
def function_text(path,name):
 values=[RawStream()(x.stmt) for x in parse_sql((ROOT/path).read_text()) if isinstance(x.stmt,CreateFunctionStmt) and '.'.join(v.sval for v in x.stmt.funcname)==name]
 require(len(values)==1,'capacity_reused_function_not_unique');return values[0]
def reused():
 old=json.loads((ROOT/OLD_CAPACITY).read_text());current=json.loads((ROOT/CURRENT_FUNCTIONAL).read_text());large=json.loads((ROOT/ELEVATED_CAPACITY).read_text())
 require(old['passed'] and old['payloadShapeQualificationComplete'] and large['passed'] and current['passed'] and current['qualificationComplete'],'capacity_prior_receipt_incomplete')
 old_sql=q.p.OLD_SQL
 require(old['runnerSources'][core.TRANSITION_SQL]==hashlib.sha256((ROOT/old_sql).read_bytes()).hexdigest(),'capacity_old_payload_candidate_not_bound')
 require(function_text(old_sql,'private.curriculum_transition_normalize')==function_text(core.TRANSITION_SQL,'private.curriculum_transition_normalize'),'capacity_normalizer_changed_no_shape_reuse')
 require(old['runnerSources']['tests/fixtures/curriculum_capacity_payload.py']==hashlib.sha256((ROOT/'tests/fixtures/curriculum_capacity_payload.py').read_bytes()).hexdigest(),'capacity_payload_helper_changed')
 require(large['runnerSources']['tests/fixtures/curriculum_capacity_seed.py']==hashlib.sha256((ROOT/'tests/fixtures/curriculum_capacity_seed.py').read_bytes()).hexdigest(),'capacity_volume_helper_changed')
 require(all(current['runnerSources'][name]==value for name,value in PINS.items()),'capacity_current_functional_candidate_mismatch')
 changed=[name for name,value in current['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=value]
 require(not changed,'capacity_prior_functional_input_drift:'+str(sorted(changed)))
 return {'payloadShape':{'path':OLD_CAPACITY,'receiptSha256':hashlib.sha256((ROOT/OLD_CAPACITY).read_bytes()).hexdigest(),'normalizerDefinitionExact':True,'payloadHelperExact':True,'freshlyRepeated':False,'scope':'Pure PostgreSQL JSON-byte/shape envelope only; no learner authority or current performance reuse.'},
  'retainedHistory':{'path':ELEVATED_CAPACITY,'receiptSha256':hashlib.sha256((ROOT/ELEVATED_CAPACITY).read_bytes()).hexdigest(),'seedHelperExact':True,'oldTimingIsCurrentTiming':False},
  'functional':{'path':CURRENT_FUNCTIONAL,'receiptSha256':hashlib.sha256((ROOT/CURRENT_FUNCTIONAL).read_bytes()).hexdigest(),'currentCandidatesExact':True,'allPriorExecutionInputHashesExact':True,'priorExecutionInputs':len(current['runnerSources']),'scope':'Reuse unchanged capability, help, original grading, firewall, catalogue, history and owned-cleanup qualification; this run samples draft/resume/status only.'}}


def transition(database,base,stack,token,action,payload,*,expected=200,error=None,label='quiet'):
 attempt={'action':action,'phase':label,'outcome':'started'};HTTP_ATTEMPTS.append(attempt);started=time.perf_counter()
 try:
  value,elapsed=q.call(base,stack,token,action,payload,database=database,expected=expected,error=error)
  attempt.update(outcome='response',status=expected,wallMs=elapsed)
  return value,elapsed
 except Exception as failed:
  attempt.update(outcome='failed',exceptionType=type(failed).__name__,wallMs=ms(started));raise
def ready(database,base,stack,token,common,*,label='quiet'):
 value,elapsed=transition(database,base,stack,token,'preview',common,label=label);core.require_ready(value);return value,elapsed
def pair(database,base,stack,admin,first,target,*,label):
 common=core.scope(first,target);preview,p_ms=ready(database,base,stack,admin,common,label=label)
 require(preview['counts']['activeContexts']==2 and preview['counts']['historicalLearners']==2,'capacity_operated_cohort_not_fixed2')
 payload=core.commit_payload(common,preview);result,f_ms=transition(database,base,stack,admin,'commit',payload,label=label)
 a.durable_receipt(database,result,preview['stateSha256'])
 reverse_common=core.scope(target,first,(),direction='rollback');back_preview,bp_ms=ready(database,base,stack,admin,reverse_common,label=label)
 back,back_ms=transition(database,base,stack,admin,'commit',core.commit_payload(reverse_common,back_preview),label=label);a.durable_receipt(database,back,back_preview['stateSha256'],require_mappings=False)
 return {'previewHttpMs':p_ms,'forwardHttpMs':f_ms,'reversePreviewHttpMs':bp_ms,'reverseHttpMs':back_ms,'durableReadBack':True,'forwardReceipt':result['receipt'],'reverseReceipt':back['receipt']},payload,result


def closure(database,common):
 """Exact current try_learners population, plus observation historical IDs."""
 with database.connect() as c:
  operation=c.execute("SELECT private.curriculum_transition_normalize('preview',%s::jsonb)",[Jsonb(common)]).fetchone()[0]
  observation=c.execute('SELECT private.curriculum_transition_observe(%s::jsonb)',[Jsonb(operation)]).fetchone()[0]
  rows=c.execute('''SELECT DISTINCT student_id::text FROM (
   SELECT value::uuid student_id FROM jsonb_array_elements_text(%s::jsonb)
   UNION SELECT student_id FROM public.institutional_class_enrollments WHERE subject_program_id=%s
   UNION SELECT x.student_id FROM public.learning_sessions x JOIN public.curriculum_releases cr ON cr.id=x.curriculum_release_id WHERE cr.subject_program_id=%s
   UNION SELECT student_id FROM public.written_work WHERE subject_program_id=%s
   UNION SELECT x.student_id FROM public.teacher_task_delivery_recipients x JOIN public.teacher_task_deliveries d ON d.id=x.delivery_id JOIN public.curriculum_releases cr ON cr.id=d.curriculum_release_id WHERE cr.subject_program_id=%s
   UNION SELECT x.student_id FROM public.chapter_mastery_states x JOIN public.curriculum_releases cr ON cr.id=x.curriculum_release_id WHERE cr.subject_program_id=%s
   UNION SELECT x.student_id FROM public.student_skill_mastery_by_release x JOIN public.curriculum_releases cr ON cr.id=x.curriculum_release_id WHERE cr.subject_program_id=%s
   UNION SELECT x.student_id FROM public.student_item_exposure_events x JOIN public.curriculum_releases cr ON cr.id=x.curriculum_release_id WHERE cr.subject_program_id=%s
   UNION SELECT x.student_id FROM private.baseline_compatibility_mappings x JOIN public.curriculum_releases cr ON cr.id=x.target_release_id WHERE cr.subject_program_id=%s
   ) all_people WHERE student_id IS NOT NULL ORDER BY 1''',[Jsonb(observation['historicalStudentIds']),*([common['subjectProgramId']]*8)]).fetchall()
 return [row[0] for row in rows],observation
def retained_history(database,programme,worker):
 """Hash complete existing closed history; exclude only the declared fresh worker."""
 result={}
 with database.connect() as c:
  for relation,predicate in (
   ('learning_sessions','t.subject_program_id=%s AND t.student_id<>%s'),
   ('learning_session_items','t.session_id IN(SELECT id FROM public.learning_sessions WHERE subject_program_id=%s AND student_id<>%s)'),
   ('attempts','t.student_id<>%s AND t.curriculum_release_id IN(SELECT id FROM public.curriculum_releases WHERE subject_program_id=%s)')):
   args=[programme,worker] if relation!='attempts' else [worker,programme]
   row=c.execute('SELECT count(*),encode(extensions.digest(coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id)::text,\'[]\'),\'sha256\'),\'hex\') FROM public.'+relation+' t WHERE '+predicate,args).fetchone()
   result[relation]={'rows':row[0],'sha256':row[1]}
 return result
def gate_snapshot(c,pid,key):
 high=(key>>32)&0xffffffff;low=key&0xffffffff
 c.execute('SELECT pg_stat_clear_snapshot()')
 row=c.execute('''SELECT coalesce(bool_or(classid::bigint=%s AND objid::bigint=%s AND objsubid=1 AND mode='ExclusiveLock' AND granted),false),
  count(*),count(DISTINCT (classid,objid,objsubid)) FROM pg_locks WHERE pid=%s AND locktype='advisory' ''',[high,low,pid]).fetchone()
 return {'programmeExclusiveHeld':row[0],'advisoryModeRows':row[1],'distinctAdvisoryKeys':row[2]}


def natural(database,base,stack,admin,first,target,worker=None):
 """One natural SQL forward+HTTP reverse; no artificial executor hold/delay."""
 preview,_=ready(database,base,stack,admin,core.scope(first,target),label='natural-loaded' if worker else 'natural-instrumented')
 settlement_before=core.protected_hash(database)
 payload=core.commit_payload(core.scope(first,target),preview);done=threading.Event();started=threading.Event();samples=[];traffic=[];origin=time.perf_counter()
 with database.connect() as executor,database.connect() as observer:
  pid=executor.execute('SELECT pg_backend_pid()').fetchone()[0];_,key=g.gate_keys(observer,first['programme'])
  def monitor():
   require(started.wait(20),'capacity_executor_start_timeout')
   def sample():
    at=ms(origin);snap=gate_snapshot(observer,pid,key);samples.append({'queryStartOffsetMs':at,'queryEndOffsetMs':ms(origin),**snap})
   while not done.is_set():
    sample();done.wait(.005)
   sample()
  def commit():
   attempt={'phase':'natural-loaded' if worker else 'natural-instrumented','outcome':'started'};SQL_ATTEMPTS.append(attempt);whole=time.perf_counter()
   try:
    executor.execute('BEGIN')
    executor.execute("SET LOCAL statement_timeout='15s'");started.set();at=time.perf_counter();value=core.service_in_transaction(executor,admin,'commit',payload);body=ms(at)
    at=time.perf_counter();executor.execute('COMMIT');outer=ms(at);attempt.update(outcome='durable',rpcClientWallMs=body,outerCommitWallMs=outer,totalWallMs=ms(whole));return value,body,outer
   except Exception as failed:
    executor.execute('ROLLBACK')
    attempt.update(outcome='failed',exceptionType=type(failed).__name__,sqlstate=getattr(failed,'sqlstate',None),totalWallMs=ms(whole))
    attempt['settlement']=q.p.settle(database,compat.claims(admin)['sub'],payload,settlement_before)
    raise
   finally:
    done.set();started.set()
    executor.execute('ROLLBACK')
  def work():
   require(started.wait(20),'capacity_executor_start_timeout')
   with database.connect() as witness:
    for cycle in range(4):
     for route in ('draft','resume','status'):
      begin=ms(origin);gate_before=gate_snapshot(witness,pid,key)['programmeExclusiveHeld'];at=time.perf_counter()
      if route=='draft':
       body=e.draft_body(worker['session'],worker['question'],worker['response'],worker['revision']);endpoint=fixture.endpoint_for('practice')
      elif route=='resume':body={**fixture.selection(worker['context']),'mode':'practice'};endpoint='start-learning-session'
      else:body={**fixture.selection(worker['context']),'mode':'practice'};endpoint='get-mastery-check-status'
      status,value=fixture.call(base,stack,worker['token'],endpoint,body);elapsed=ms(at);gate_after=gate_snapshot(witness,pid,key)['programmeExclusiveHeld']
      row={'route':route,'cycle':cycle,'startOffsetMs':begin,'settledOffsetMs':ms(origin),'wallMs':elapsed,'status':status,'AExclusiveAtRequestStart':gate_before,'AExclusiveAtRequestSettle':gate_after,'AExecutionFutureNotYetSignalledDone':not done.is_set()};traffic.append(row)
      if status!=200:row['error']=value.get('error');raise RuntimeError('capacity_normal_B_traffic_refused:'+route+':'+str(status)+':'+str(value.get('error')))
      if route=='draft':require(value['draftRevision']==worker['revision']+1,'capacity_draft_revision_not_monotonic');worker['revision']=value['draftRevision']
      elif route=='resume':require(value.get('resumed') is True and value['session']['id']==worker['session'],'capacity_resume_created_or_changed_session')
  with ThreadPoolExecutor(max_workers=3) as pool:
   watched=pool.submit(monitor);traffic_future=pool.submit(work) if worker else None;applied=pool.submit(commit)
   result,body,outer=applied.result(timeout=25)
   if traffic_future:traffic_future.result(timeout=90)
   watched.result(timeout=5)
 a.durable_receipt(database,result,payload['expectedStateSha256']);latest=h.read_snapshot(database,worker['token'],worker['context']) if worker else None
 back=a.reverse(database,base,stack,admin,target,first)
 if worker:require(h.read_snapshot(database,worker['token'],worker['context'])==latest,'capacity_reverse_changed_latest_B')
 held=[row for row in samples if row['programmeExclusiveHeld']]
 return {'rpcClientWallMs':body,'outerCommitWallMs':outer,'rpcIncludesPreflightObservationAndApplyCaptures':True,'outerCommitIncludesOriginalDeferredFinalizer':True,'directSqlBackend':'New backend; relation data warmed by setup/quiet probes; no EXPLAIN or settings tuning.',
  'programmeExclusiveObserved':bool(held),'observedOccupancyLowerBoundMs':round(max(0,held[-1]['queryStartOffsetMs']-held[0]['queryEndOffsetMs']),3) if len(held)>1 else None,
  'occupancyIsExactDuration':False,'observerSamples':samples,'observerMayPerturbThisSeparateSample':True,'forwardReceipt':result['receipt'],'reverse':back,
  'traffic':traffic,'trafficRequests':len(traffic),'trafficSuccessful':sum(x['status']==200 for x in traffic),'trafficBusy':sum(x['status']==503 for x in traffic),'trafficStale':sum(x['status']==409 for x in traffic),
  'BRequestsWithAExclusiveObservedBeforeAndAfter':sum(x['AExclusiveAtRequestStart'] and x['AExclusiveAtRequestSettle'] for x in traffic),
  'BRequestsWithPostResponseAExclusiveWitnessOnly':sum(x['AExclusiveAtRequestSettle'] and not x['AExclusiveAtRequestStart'] for x in traffic),
  'noArtificialHoldOrDelay':True,'scope':'One sequential signed-in learner: draft save, resume and selected status only. Only before-and-after witnesses prove full request overlap with the same A transaction. Limited natural lock observation is reported, not a failure or classroom capacity guarantee.'}


def functional_controls(database,base,stack,admin,first,target,worker,control,tokens):
 common=core.scope(first,target);observed,_=ready(database,base,stack,admin,common,label='functional')
 payload=core.commit_payload(common,observed);out=[]
 for name,gate,params in (
  ('sameProgrammeReader','SELECT private.ct_gate_global(false),private.ct_gate_programme(%s,false)',[first['programme']]),
  ('samePersonResource','SELECT private.ct_gate_global(false),private.ct_gate_learner(%s)',[control['studentId']]),
  ('globalExclusive','SELECT private.ct_gate_global(true)',[])):
  before=h.protected(database)
  with database.connect() as c:
   c.execute('BEGIN')
   try:
    c.execute(gate,params);transition(database,base,stack,admin,'commit',payload,expected=503,error='curriculum_transition_busy',label='functional')
   finally:c.execute('ROLLBACK')
  require(h.protected(database)==before,'capacity_busy_probe_mutated_application');out.append({'case':name,'commitStatus':503,'fixedBusyError':True,'applicationUnchanged':True})
 # B-only normal writes in the confirmation gap must not invalidate A's token.
 initial=worker['revision'];body=e.draft_body(worker['session'],worker['question'],worker['response'],initial)
 value=fixture.positive(base,stack,worker['token'],fixture.endpoint_for('practice'),body);worker['revision']=value['draftRevision'];require(worker['revision']==initial+1,'capacity_gap_draft_revision_wrong')
 again,_=ready(database,base,stack,admin,common,label='functional');require(again['stateSha256']==observed['stateSha256'],'capacity_unrelated_draft_invalidated_preview')
 result,_=transition(database,base,stack,admin,'commit',payload,label='functional');a.durable_receipt(database,result,payload['expectedStateSha256'])
 before=h.protected(database);transition(database,base,stack,admin,'commit',core.commit_payload(common,observed),expected=409,error='curriculum_transition_stale',label='functional')
 require(h.protected(database)==before,'capacity_stale_probe_mutated_application')
 a.reverse(database,base,stack,admin,target,first)
 return {'busy':out,'unrelatedBSavePreservesAConfirmation':True,'relevantDurableStateChangeRejectsOldToken409':True,'functionalControlsExcludedFromQuietTimings':True}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--tier',choices=tuple(TIERS),required=True);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'tier':args.tier,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],'httpAttempts':HTTP_ATTEMPTS,'sqlAttempts':SQL_ATTEMPTS,
  'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
  'scope':'Local tmpfs/provider observations of current fixed2-context programme APPLY. Retained SQL history plus one separate genuine B-only HTTP worker; no production SLO, classroom concurrency, media, opt-in form or legacy qualification.',
  'openDimensions':['Operated-cohort growth beyond2 contexts/retained mappings','Hosted persistent-storage/network capacity','Multiple simultaneous normal learners','Media/opt-in/legacy resource paths'],
  'timeouts':{'transitionHttpClientSeconds':45,'ownedRestSeconds':20,'directApplyStatementSeconds':15},'quietSamples':{'previews':5,'durablePairs':3,'coldStartMeasured':False,'percentileClaim':False}}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'capacity_preedit_baseline_changed');proof['baselineManifestSha256']=BASELINE_SHA
  require(all(proof['runnerSources'][name]==value for name,value in PINS.items()),'capacity_current_candidate_pin_changed');proof['reusedEvidence']=reused();g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-scoped-capacity-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan);proof['machine']=capacity.machine(database)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with l.ordinary_native_seed() as native:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['prepublicationOrdinaryNativeFixture']=native;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token
     saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     fixture.complete_mode(base,stack,tokens[control['studentId']],control,'diagnostic');started=fixture.launch(base,stack,tokens[control['studentId']],control,'practice');l.complete_started_mode(base,stack,tokens[control['studentId']],control,'practice',started['session']['id'])
     volume=expand_unrelated(database,roles,control,*TIERS[args.tier]);synthetic=volume.pop('syntheticAuthSessionIds');proof['retainedHistoryVolumeBeforeWorker']=volume
     b_actor,b_context=core.add_fresh_learner(database,roles,control);b_token=q.reversal.signin(stack,b_actor);tokens[b_actor['id']]=b_token
     # Flush real item-version deferred events before installing trigger DDL.
     with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
     with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
     _,proof['emptyDraftInstallation']=e.install(database)
     fixture.complete_mode(base,stack,b_token,b_context,'diagnostic');b_session=fixture.launch(base,stack,b_token,b_context,'practice')['session']['id'];question=fixture.serve(base,stack,b_token,b_session)
     require(question['item']['type']=='typed_fields','capacity_worker_not_native_typed_practice');worker={'token':b_token,'context':b_context,'session':b_session,'question':question,'response':e.representation(question,populated=True),'revision':question['draftRevision']}
     version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,proof['retainedMappingWarmup']=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans))
     people,observation=closure(database,core.scope(first,target));require(set(people)=={first['studentId'],other['studentId']} and b_actor['id'] not in people,'capacity_worker_not_disjoint_full_A_closure');proof['operatedScope']={'activeContexts':observation['counts']['activeContexts'],'historicalLearners':len(observation['historicalStudentIds']),'fullCurrentApplyLearnerClosure':len(people),'workerAbsentFromEveryClosureSource':True,'freshWorkerAdditionalToRetainedHistoryStudents':1}
     with database.connect() as c:
      counts=c.execute('''SELECT (SELECT count(DISTINCT student_id) FROM public.institutional_class_enrollments WHERE subject_program_id=%s),
       (SELECT count(*) FROM public.learning_sessions WHERE subject_program_id=%s),
       (SELECT count(*) FROM public.learning_sessions WHERE subject_program_id=%s AND status='completed'),
       (SELECT count(*) FROM public.attempts WHERE curriculum_release_id=%s)''',[control['programme']]*3+[control['release']]).fetchone()
     proof['programmeBAfterWorker']={'enrolledLearners':counts[0],'allSessions':counts[1],'completedSessions':counts[2],'answers':counts[3],
      'historyVolumeLabel':'Unrelated-programme retained history; original control person also belongs to A. The fresh active HTTP worker alone is verified wholly disjoint.',
      'workerAdditionalLearners':1,'workerAdditionalCompletedDiagnosticSessions':1,'workerAdditionalActivePracticeSessions':1}
     require(counts==(TIERS[args.tier][0]+1,volume['completedSessions']+2,volume['completedSessions']+1,volume['answers']+2),'capacity_actual_B_worker_volume_wrong')
     with database.connect() as c:c.execute('ANALYZE')
     original=q.originals(database,people);retained=retained_history(database,control['programme'],b_actor['id']);proof['metricsBefore']=capacity.metrics(database);expected_catalogue=s.catalogue(database)
     with database.connect() as c:
      c.execute('SET search_path=pg_catalog');entry_rows=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(entry_rows)==78,'capacity_current_entry_binding_count');entries={x[0]:g.entry_metadata(c,x[0]) for x in entry_rows}
     check('exact retained-history tier plus separate genuine B-only worker; original2-context cohort and mandatory current candidates/guards are intact')
     previews=[ready(database,base,stack,admin_token,core.scope(first,target))[1] for _ in range(5)];quiet=[]
     for _ in range(3):measured,_,_=pair(database,base,stack,admin_token,first,target,label='quiet');quiet.append(measured)
     proof['quietMeasurement']={'previewHttp':stats(previews),'forwardHttp':stats([x['forwardHttpMs'] for x in quiet]),'reverseHttp':stats([x['reverseHttpMs'] for x in quiet]),'pairs':quiet,'scope':'Warm serial local HTTP calls, separate pooled backend choices unspecified; no cold-start, percentile, sustained-load or hosted SLO claim.'}
     check('five warm previews and three quiet actual durable forward/reverse pairs measured separately from controls and traffic')
     proof['naturalApply']=natural(database,base,stack,admin_token,first,target)
     check('natural programme-X occupancy lower bound and RPC/deferred outer-COMMIT boundaries recorded without intentional holds')
     proof['normalBTraffic']=natural(database,base,stack,admin_token,first,target,worker)
     check('one genuine signed-in B-only worker saves monotonic drafts and resumes/statuses during a natural durable A pair; latest B rows survive reverse')
     proof['functionalControls']=functional_controls(database,base,stack,admin_token,first,target,worker,control,tokens)
     require(q.originals(database,people)==original,'capacity_A_original_results_changed');require(retained_history(database,control['programme'],b_actor['id'])==retained,'capacity_closed_B_history_changed')
     replay,_=transition(database,base,stack,admin_token,'commit',old_payload,label='receipt-replay');require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'capacity_old_receipt_replay_changed')
     proof['preservation']={'AOriginalStartingResultsAndAllOriginalLearningRowsExact':True,'retainedBClosedHistoryRowsExact':retained,'oldDurableReceiptReplayExact':True,'latestBWorkRetainedThroughActualReverse':True}
     check('fixed busy/stale safeguards and irrelevant-B confirmation behavior preserve original A results, retained B history and prior receipt replay')
     proof['metricsAfter']=capacity.metrics(database);proof['mandatoryCatalogue']=q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78
     with database.connect() as c:
      c.execute('SET search_path=pg_catalog');require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==entry_rows and {x[0]:g.entry_metadata(c,x[0]) for x in entry_rows}==entries,'capacity_entry_metadata_drift')
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'capacity_logout_failed')
     with database.connect() as c,c.transaction():
      c.execute('SELECT private.ct_gate_global(true)');c.execute('DELETE FROM auth.sessions WHERE id=ANY(%s::uuid[])',[synthetic])
    with database.connect() as c:
     for relation in ('auth.sessions','private.ct_learner_row_attestations','private.ct_footprint_permits','private.ct_footprint_mapping_links','private.curriculum_transition_scopes'):require(c.execute('SELECT count(*) FROM '+relation).fetchone()==(0,),'capacity_transient_row_survived:'+relation)
    require(s.catalogue(database)==expected_catalogue,'capacity_catalogue_changed');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'capacity_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'capacity_owned_network_survived')
  require(not scratch.exists(),'capacity_bundle_survived');require(proof['runnerSources']==hashes(),'capacity_sources_changed_during_execution');require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==value for name,value in proof['functionSources']['inputs'].items()),'capacity_edge_inputs_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('78 exact entry metadata/315 guards, catalogue, source archive, Auth/resource proofs and owned provider cleanup remain intact')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local scoped-capacity qualification; private diagnosis and attempted-source archive retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
