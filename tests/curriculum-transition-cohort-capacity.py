#!/usr/bin/env python3
"""Fixed owned-local A62/B600/four-worker curriculum capacity qualification.

No DSN, existing provider, arbitrary size/duration, settings tuning or hosted
operation is accepted. SQL-cloned history is not native learner completions;
four signed-in draft/resume/status workers are not classroom/SLO acceptance.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import threading
import time
import traceback

import psycopg
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
SELF='tests/curriculum-transition-cohort-capacity.py'
CONFIRM='tests/curriculum-transition-query-cost-integration.py'
CONFIRM_SHA='a3df2e5d161e731c84d0983cff9460a34c5872ee50c951257e99bc13ed0891a8'
spec=importlib.util.spec_from_file_location('frozen_query_cost_cohort_helpers',ROOT/CONFIRM)
qc=importlib.util.module_from_spec(spec);spec.loader.exec_module(qc)
cap,core,require,g=qc.cap,qc.core,qc.require,qc.g
from curriculum_capacity_seed import expand_unrelated,expand_scoped
BASELINE=Path('/workspace/work/sprint-18/cohort-capacity/evidence/baseline-manifest.json')
BASELINE_SHA='107ab57fa1a0e1ec2800ddb5e6525e3b1d477e65d699c7c19446826010535004'
LEDGER='docs/evidence/sprint-18-query-cost-ledger-20261211.json'
PRIOR=('docs/evidence/sprint-18-query-cost-baseline-provider-20261211.json','docs/evidence/sprint-18-query-cost-elevated-provider-20261211.json')
FILES=tuple(dict.fromkeys((*qc.FILES,SELF,LEDGER,*PRIOR)))
PINS={**cap.PINS,qc.PROPOSAL:'a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019'}


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,default=str).encode()).hexdigest()
def ms(at):return round((time.perf_counter()-at)*1000,3)
def reused():
 result=[]
 for name in PRIOR:
  value=json.loads((ROOT/name).read_text());require(value['passed'] and value['qualificationComplete'],'cohort_prior_query_cost_incomplete')
  changed=[path for path,sha in value['runnerSources'].items() if hashlib.sha256((ROOT/path).read_bytes()).hexdigest()!=sha]
  require(not changed,'cohort_prior_execution_source_changed:'+str(changed))
  result.append({'path':name,'sha256':hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),'allPrior97ExecutionInputsExact':len(value['runnerSources'])==97,
   'scope':'Reuse current query semantics/installer/drift/relational/native2-context evidence. Larger cohort and four-worker counts are freshly qualified here; prior counts/timings are not added.'})
 return result
def install(database):
 _,blank=cap.e.install(database)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');old=qc.metadata(c,qc.TARGETS)
  bindings=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(bindings)==78,'cohort_expected78_entries')
  entries=qc.metadata(c,[r[0] for r in bindings]);tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/qc.PROPOSAL).read_text())
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');new=qc.metadata(c,qc.TARGETS)
  require(all(old[n]['sourceSha256']==qc.EXPECTED[n]['old'] and new[n]['sourceSha256']==qc.EXPECTED[n]['new'] and old[n]['oid']==new[n]['oid'] and old[n]['metadata']==new[n]['metadata'] for n in qc.TARGETS),'cohort_query_cost_target_mismatch')
  require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings and qc.metadata(c,[r[0] for r in bindings])==entries,'cohort_proposal_changed78_entries')
  require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'cohort_proposal_changed105_tables')
 return {'blankDraft':blank,'queryCostTargetsExact':True,'all78OidAclBusinessBindingsExact':True,'all105TableMetadataExact':True,'installerIdempotenceAndDrift':'Exact current97-input prior evidence reused; not repeated.'}
def ready(database,base,stack,admin,common,contexts,baselines,*,label):
 value,elapsed=cap.ready(database,base,stack,admin,common,label=label)
 require(value['counts']['activeContexts']==62 and value['counts']['historicalLearners']==62 and value['counts']['plannedGrants']==len(common['plannedGrants']),'cohort_scope_count_mismatch')
 with database.connect() as c:
  op=c.execute("SELECT private.curriculum_transition_normalize('preview',%s::jsonb)",[Jsonb(common)]).fetchone()[0];obs=c.execute('SELECT private.curriculum_transition_observe(%s::jsonb)',[Jsonb(op)]).fetchone()[0]
 expected={(x['studentId'],x['enrollment'],x['unit']) for x in contexts};actual={(x['studentId'],x['enrollmentId'],x['unitId']) for x in obs['contexts']}
 require(actual==expected and len(obs['contexts'])==62,'cohort_exact_context_set_mismatch')
 if common['direction']=='forward':require(all(x['sourceSessionId']==baselines[x['studentId']] for x in obs['contexts']),'cohort_wrong_baseline_source')
 return value,elapsed
def receipt(database,result,token,contexts,baselines,*,forward):
 require(result['idempotent'] is False and result['receipt']['beforeStateSha256']==token,'cohort_receipt_not_new_or_wrong_token')
 with database.connect() as c:
  row=c.execute('SELECT id FROM private.curriculum_transition_receipts WHERE id=%s',[result['receipt']['id']]).fetchone()
  rows=c.execute('''SELECT p.student_id::text,p.enrollment_id::text,p.unit_id::text,p.mapping_id::text,e.school_id::text,p.source_session_id::text,
   m.student_id::text,m.enrollment_id::text,m.unit_id::text,m.source_session_id::text
   FROM private.curriculum_transition_participants p JOIN public.institutional_class_enrollments e ON e.id=p.enrollment_id
   LEFT JOIN private.baseline_compatibility_mappings m ON m.id=p.mapping_id WHERE p.receipt_id=%s''',[result['receipt']['id']]).fetchall()
 require(row is not None and len(rows)==62 and {(x[0],x[1],x[2]) for x in rows}=={(x['studentId'],x['enrollment'],x['unit']) for x in contexts} and len({x[4] for x in rows})==2,'cohort_receipt_participant_or_school_mismatch')
 require(all(x[5]==baselines[x[0]] for x in rows),'cohort_receipt_wrong_original_source_baseline')
 if forward:require(all(x[3] is not None and (x[6],x[7],x[8],x[9])==(x[0],x[1],x[2],x[5]) for x in rows) and len({x[3] for x in rows})==62,'cohort_forward_missing_or_wrong_owned62_mappings')
 return {'durable':True,'participants':62,'schools':2,'resolvedMappings':sum(x[3] is not None for x in rows),'sourceBaselinesAndParticipantMappingOwnershipExact':True}
def mappings(database,version,target,contexts,baselines):
 with database.connect() as c:
  rows=[r[0] for r in c.execute('SELECT to_jsonb(m) FROM private.baseline_compatibility_mappings m WHERE version_id=%s ORDER BY id',[version['id']])]
  events=[r[0] for r in c.execute("SELECT to_jsonb(e) FROM private.baseline_compatibility_events e WHERE version_id=%s AND event='granted' ORDER BY id",[version['id']])]
 expected={x['studentId']:x for x in contexts}
 for row in rows:
  x=expected.get(row['student_id']);require(x is not None and row['enrollment_id']==x['enrollment'] and row['source_session_id']==baselines[x['studentId']] and row['target_release_id']==target['release'] and row['unit_id']==x['unit'] and row['school_id']==x['school'] and row['status']=='active','cohort_mapping_source_ownership_mismatch')
 require(len({r['student_id'] for r in rows})==len(rows),'cohort_mapping_duplicate_student')
 require(len(events)==len(rows) and {e['mapping_id'] for e in events}=={r['id'] for r in rows},'cohort_grant_events_not_exactly_one_per_mapping')
 return {'rows':rows,'grantEvents':len(events),'grantEventsSha256':digest(events)}
def resolve(database,contexts,release,baselines):
 with database.connect() as c:
  rows=c.execute('''SELECT x.student_id::text,private.scoped_chapter_baseline(x.student_id,%s::uuid,x.unit_id,x.enrollment_id)::text
   FROM jsonb_to_recordset(%s::jsonb) x(student_id uuid,unit_id uuid,enrollment_id uuid)''',[release,Jsonb([{'student_id':x['studentId'],'unit_id':x['unit'],'enrollment_id':x['enrollment']} for x in contexts])]).fetchall()
 actual=dict(rows)
 if actual!=baselines:
  differences=[{'studentId':student,'expectedSourceSessionId':expected,'actualSourceSessionId':actual.get(student)} for student,expected in baselines.items() if actual.get(student)!=expected]
  raise RuntimeError('cohort_resolved_baselines_not_original62_sources:'+json.dumps({'expectedCount':len(baselines),'actualCount':len(actual),'mismatchCount':len(differences),'boundedMismatchSample':differences[:4]},sort_keys=True))
def pair(database,base,stack,admin,first,target,contexts,baselines,*,plans=(),label,record=None):
 measured={} if record is None else record
 common=core.scope(first,target,plans);observed,p_ms=ready(database,base,stack,admin,common,contexts,baselines,label=label);payload=core.commit_payload(common,observed)
 measured.update(previewHttpMs=p_ms,stage='forwardCommit')
 result,f_ms=cap.transition(database,base,stack,admin,'commit',payload,label=label);measured.update(forwardHttpMs=f_ms,forwardReceipt=result['receipt'],stage='forwardReceiptAndResolution')
 proof=receipt(database,result,observed['stateSha256'],contexts,baselines,forward=True);measured['receiptReadback']=proof
 resolve(database,contexts,target['release'],baselines)
 back=core.scope(target,first,(),direction='rollback');obs,bp_ms=ready(database,base,stack,admin,back,contexts,baselines,label=label)
 measured.update(reversePreviewHttpMs=bp_ms,stage='reverseCommit')
 reversed_result,b_ms=cap.transition(database,base,stack,admin,'commit',core.commit_payload(back,obs),label=label);measured.update(reverseHttpMs=b_ms,reverseReceipt=reversed_result['receipt'],stage='reverseReceiptAndResolution');receipt(database,reversed_result,obs['stateSha256'],contexts,baselines,forward=False)
 resolve(database,contexts,first['release'],baselines)
 measured.update(stage='complete',all62OriginalSourcesResolvedOnTargetAndAfterReverse=True);return measured,payload,result
def history(database,programme,workers):
 excluded=[x['context']['studentId'] for x in workers];result={}
 with database.connect() as c:
  for table,predicate in (
   ('learning_sessions','t.subject_program_id=%s AND NOT(t.student_id=ANY(%s::uuid[]))'),
   ('learning_session_items','t.session_id IN(SELECT id FROM public.learning_sessions WHERE subject_program_id=%s AND NOT(student_id=ANY(%s::uuid[])))'),
   ('attempts','t.learning_session_id IN(SELECT id FROM public.learning_sessions WHERE subject_program_id=%s AND NOT(student_id=ANY(%s::uuid[])))')):
   row=c.execute('SELECT count(*),encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id)::text,\'[]\'),\'UTF8\')),\'hex\') FROM public.'+table+' t WHERE '+predicate,[programme,excluded]).fetchone();result[table]={'rows':row[0],'sha256':row[1]}
 return result
def baseline_rows(database,contexts,baselines):
 with database.connect() as c:
  rows=[r[0] for r in c.execute('SELECT to_jsonb(s) FROM public.learning_sessions s WHERE id=ANY(%s::uuid[]) ORDER BY id',[list(baselines.values())])]
 require(len(rows)==62 and len(set(baselines.values()))==62,'cohort_baselines_not_unique62')
 by_id={x['id']:x for x in rows}
 for x in contexts:
  s=by_id[baselines[x['studentId']]];require(s['student_id']==x['studentId'] and s['institutional_class_enrollment_id']==x['enrollment'] and s['subject_program_id']==x['programme'] and s['curriculum_release_id']==x['release'] and s['governed_unit_id']==x['unit'] and s['status']=='completed' and s['mode']=='diagnostic','cohort_baseline_wrong_owner_or_scope')
 return rows
def worker_snapshot(database,workers):return [cap.h.read_snapshot(database,x['token'],x['context']) for x in workers]
def marker_response(worker,phase,cycle):
 value=deepcopy(cap.e.representation(worker['question'],populated=True));field=worker['question']['item']['responseDefinition']['fields'][0]['id'];marker=str(1000+worker['index']*100+phase*10+cycle);value['fields'][field]=marker;return value,marker
def verify_draft(c,worker,response,revision):
 row=c.execute('''SELECT d.response,d.revision,s.student_id::text,s.id::text,li.item_id::text FROM public.learning_response_drafts d
  JOIN public.learning_session_items li ON li.id=d.session_item_id JOIN public.learning_sessions s ON s.id=li.session_id WHERE d.session_item_id=%s''',[worker['question']['sessionItemId']]).fetchone()
 require(row is not None and row==(response,revision,worker['context']['studentId'],worker['session'],worker['question']['item']['id']),'cohort_draft_wrong_payload_revision_or_owner')
def witness(c,pid,xid,start,key):
 c.execute('SELECT pg_stat_clear_snapshot()');high=(key>>32)&0xffffffff;low=key&0xffffffff
 row=c.execute('''SELECT a.backend_xid::text,a.xact_start,
  EXISTS(SELECT 1 FROM pg_locks l WHERE l.pid=a.pid AND l.locktype='advisory' AND l.classid::bigint=%s AND l.objid::bigint=%s AND l.objsubid=1 AND l.mode='ExclusiveLock' AND l.granted),
  (SELECT count(*) FROM pg_locks l WHERE l.pid=a.pid AND l.locktype='advisory'),
  (SELECT count(DISTINCT(classid,objid,objsubid)) FROM pg_locks l WHERE l.pid=a.pid AND l.locktype='advisory') FROM pg_stat_activity a WHERE a.pid=%s''',[high,low,pid]).fetchone()
 same=row is not None and row[0] is not None and int(row[0])==(xid&0xffffffff) and row[1]==start
 return {'sameExplicitATransaction':same,'programmeExclusiveHeld':bool(same and row[2]),'advisoryModeRows':row[3] if row else 0,'distinctAdvisoryKeys':row[4] if row else 0}
def peak_inflight(rows):
 events=[(x['requestStartMs'],1) for x in rows if 'requestSettleMs' in x]+[(x['requestSettleMs'],-1) for x in rows if 'requestSettleMs' in x];current=peak=0
 for _,delta in sorted(events,key=lambda x:(x[0],x[1])):current+=delta;peak=max(peak,current)
 return peak
def loaded_direction(database,base,stack,admin,common,contexts,baselines,workers,phase,record):
 observed,_=ready(database,base,stack,admin,common,contexts,baselines,label='loaded-preview');payload=core.commit_payload(common,observed);before=core.protected_hash(database)
 started=threading.Event();done=threading.Event();failed=threading.Event();identity={};observations=[];traffic=[[] for _ in workers];origin=time.perf_counter()
 record.update(direction=common['direction'],executorIdentity=identity,observerSamples=observations,workers=[{'worker':x['index'],'requests':traffic[x['index']]} for x in workers],outcome='started')
 with database.connect() as executor,database.connect() as observer:
  _,key=g.gate_keys(observer,common['subjectProgramId'])
  def observe():
   require(started.wait(20),'cohort_executor_start_timeout')
   while not done.is_set():
    begin=ms(origin);snap=witness(observer,identity['pid'],identity['xid'],identity['start'],key);observations.append({'queryStartMs':begin,'queryEndMs':ms(origin),**snap});done.wait(.005)
  def apply():
   at=time.perf_counter()
   try:
    executor.execute('BEGIN');executor.execute("SET LOCAL statement_timeout='15s'")
    xid,pid,start=executor.execute('SELECT txid_current(),pg_backend_pid(),xact_start FROM pg_stat_activity WHERE pid=pg_backend_pid()').fetchone();identity.update(xid=xid,pid=pid,start=start);started.set()
    record['stage']='rpcBody';begin=time.perf_counter();result=core.service_in_transaction(executor,admin,'commit',payload);body=ms(begin);record.update(rpcClientWallMs=body,stage='outerCommit');begin=time.perf_counter();executor.execute('COMMIT');outer=ms(begin)
    timing={'rpcClientWallMs':body,'outerCommitWallMs':outer,'totalTransactionClientWallMs':ms(at)};record.update(outcome='A_durable',receipt=result['receipt'],**timing);return result,timing
   except Exception as error:
    failed.set();record.update(outcome='A_failed',failureType=type(error).__name__,failureSqlstate=getattr(error,'sqlstate',None),totalTransactionClientWallMs=ms(at));executor.execute('ROLLBACK');identity['settlement']=cap.q.p.settle(database,cap.compat.claims(admin)['sub'],payload,before);raise
   finally:done.set();started.set();executor.execute('ROLLBACK')
  def work(worker):
   require(started.wait(20),'cohort_worker_start_timeout')
   if failed.is_set():return
   with database.connect() as read:
    for cycle in range(4):
     for route in ('draft','resume','status'):
      if failed.is_set():return
      gate_before=witness(read,identity['pid'],identity['xid'],identity['start'],key)
      if route=='draft':response,marker=marker_response(worker,phase,cycle);endpoint=cap.fixture.endpoint_for('practice');body=cap.e.draft_body(worker['session'],worker['question'],response,worker['revision'])
      else:endpoint='start-learning-session' if route=='resume' else 'get-mastery-check-status';body={**cap.fixture.selection(worker['context']),'mode':'practice'}
      begin_offset=ms(origin);begin=time.perf_counter();row={'worker':worker['index'],'direction':common['direction'],'cycle':cycle,'route':route,'requestStartMs':begin_offset,'AExclusiveBefore':gate_before['programmeExclusiveHeld']};traffic[worker['index']].append(row)
      try:status,value=cap.fixture.call(base,stack,worker['token'],endpoint,body)
      except Exception as error:row.update(requestSettleMs=ms(origin),wallMs=ms(begin),failureType=type(error).__name__);raise
      row.update(httpStatus=status,requestSettleMs=ms(origin),wallMs=ms(begin));gate_after=witness(read,identity['pid'],identity['xid'],identity['start'],key)
      row.update(AExclusiveAfter=gate_after['programmeExclusiveHeld'],sameATransactionBothWitnesses=gate_before['sameExplicitATransaction'] and gate_after['sameExplicitATransaction'])
      if status!=200:row['error']=value.get('error') if isinstance(value.get('error'),str) and len(value['error'])<120 else 'bounded_service_refusal'
      require(status==200,'cohort_B_traffic_refused:'+route+':'+str(status)+':'+str(value.get('error')))
      if route=='draft':
       require(value['draftRevision']==worker['revision']+1,'cohort_draft_revision_not_monotonic');worker['revision']=value['draftRevision'];worker['latestResponse']=response;verify_draft(read,worker,response,worker['revision']);row.update(syntheticDraftMarker=marker,payloadSha256=digest(response),savedRevision=worker['revision'],actualPayloadStudentSessionItemVerified=True)
      elif route=='resume':require(value.get('resumed') is True and value['session']['id']==worker['session'],'cohort_resume_replaced_session')
      else:require(value.get('readOnly') is True and value.get('unitId')==worker['context']['unit'] and value.get('curriculumReleaseId')==worker['context']['release'] and value.get('baselineSessionId')==worker['diagnostic'],'cohort_selected_status_wrong_context_or_baseline')
  with ThreadPoolExecutor(max_workers=6) as pool:
   watched=pool.submit(observe);streams=[pool.submit(work,x) for x in workers];applied=pool.submit(apply)
   result,timing=applied.result(timeout=40)
   for future in streams:future.result(timeout=90)
   watched.result(timeout=5)
 receipt(database,result,observed['stateSha256'],contexts,baselines,forward=common['direction']=='forward')
 held=[x for x in observations if x['programmeExclusiveHeld']]
 all_rows=[x for rows in traffic for x in rows];strong=[x for x in all_rows if x.get('AExclusiveBefore') and x.get('AExclusiveAfter') and x.get('sameATransactionBothWitnesses')]
 result_proof={**timing,'direction':common['direction'],'receipt':result['receipt'],'executorIdentity':{'pid':identity['pid'],'fullTransactionId':identity['xid'],'xactStart':str(identity['start'])},
  'observedOccupancyLowerBoundMs':round(max(0,held[-1]['queryStartMs']-held[0]['queryEndMs']),3) if len(held)>1 else None,'occupancyIsExact':False,'observerSamples':observations,
  'workers':[{'worker':i,'requests':rows,'successes':sum(x['httpStatus']==200 for x in rows),'busy':sum(x['httpStatus']==503 for x in rows),'stale':sum(x['httpStatus']==409 for x in rows),'strongWholeRequestOverlaps':sum(x['AExclusiveBefore'] and x['AExclusiveAfter'] and x['sameATransactionBothWitnesses'] for x in rows)} for i,rows in enumerate(traffic)],
  'peakBHttpRequestsInFlight':peak_inflight(all_rows),'peakBHttpRequestsWithStrongATransactionWitnessInFlight':peak_inflight(strong),
  'observerMayPerturbThisSample':True,'noArtificialHoldOrDelay':True,'scope':'Independent four-worker stream for this direction. RPC and deferred outer-COMMIT are separate; no ratio to pooled quiet HTTP timings or forced positive overlap.'}
 record.clear();record.update(outcome='complete',**result_proof);return record


def controls(database,base,stack,admin,first,target,contexts,baselines,workers,control_context,record):
 record.update(cases=[],workersJoinedBeforeControls=True,excludedFromLatencySamples=True,stage='busyControls');checks=record['cases']
 common=core.scope(first,target);obs,_=ready(database,base,stack,admin,common,contexts,baselines,label='functional');payload=core.commit_payload(common,obs)
 for name,query,params in (
  ('sameProgrammeReader', 'SELECT private.ct_gate_global(false),private.ct_gate_programme(%s,false)',[first['programme']]),
  ('samePersonOtherProgrammeResource','SELECT private.ct_gate_global(false),private.ct_gate_learner(%s)',[control_context['studentId']]),
  ('globalExclusive','SELECT private.ct_gate_global(true)',[])):
  before=cap.h.protected(database);case={'case':name,'expectedHttpStatus':503};checks.append(case)
  with database.connect() as c:
   c.execute('BEGIN')
   try:
    c.execute(query,params);busy_response,_=cap.transition(database,base,stack,admin,'commit',payload,expected=503,error='curriculum_transition_busy',label='functional');case.update(httpStatus=503,response=busy_response)
   finally:c.execute('ROLLBACK')
  case['applicationUnchanged']=cap.h.protected(database)==before;require(case['applicationUnchanged'],'cohort_busy_control_mutated_application')
 # These authorization controls run only after all legitimate workers joined.
 worker=workers[0];draft_response,_=marker_response(worker,9,0);request=cap.e.draft_body(worker['session'],worker['question'],draft_response,worker['revision'])
 foreign=next((x for x in contexts if x['school']!=worker['context']['school']),None);require(foreign is not None,'cohort_foreign_school_context_required')
 for name,token,endpoint,body,expected_status,expected_body in (
  ('peerSavedSession',workers[1]['token'],cap.fixture.endpoint_for('practice'),request,400,{'error':'invalid_session_request'}),
  ('foreignSchoolSelectedContext',worker['token'],'get-mastery-check-status',{**cap.fixture.selection(foreign),'mode':'practice'},403,{'error':'learning_context_unavailable'})):
  record['stage']=name;case={'case':name,'expectedHttpStatus':expected_status,'expectedResponse':expected_body};checks.append(case)
  before=cap.h.protected(database);status,actual_response=cap.fixture.call(base,stack,token,endpoint,body);error=actual_response.get('error') if isinstance(actual_response,dict) else None
  case.update(httpStatus=status,response={'error':error[:120]} if isinstance(error,str) else {'unexpectedBodyType':type(actual_response).__name__},applicationUnchanged=cap.h.protected(database)==before)
  require(status==expected_status and actual_response==expected_body,'cohort_tenant_or_peer_refusal_contract_changed:'+name+':'+str(status));require(case['applicationUnchanged'],'cohort_denied_request_mutated_application')
 # One real B save inside A's confirmation gap must leave the scoped token usable.
 record['stage']='confirmationGapSave';value=cap.fixture.positive(base,stack,worker['token'],cap.fixture.endpoint_for('practice'),request);worker['revision']=value['draftRevision'];worker['latestResponse']=draft_response
 with database.connect() as c:verify_draft(c,worker,draft_response,worker['revision'])
 again,_=ready(database,base,stack,admin,common,contexts,baselines,label='functional');require(again['stateSha256']==obs['stateSha256'],'cohort_unrelated_B_save_invalidated_A_token')
 latest=worker_snapshot(database,workers);result,_=cap.transition(database,base,stack,admin,'commit',payload,label='functional');receipt(database,result,obs['stateSha256'],contexts,baselines,forward=True)
 before=cap.h.protected(database);cap.transition(database,base,stack,admin,'commit',core.commit_payload(common,obs),expected=409,error='curriculum_transition_stale',label='functional');require(cap.h.protected(database)==before,'cohort_stale_commit_mutated_application')
 back=core.scope(target,first,(),direction='rollback');back_obs,_=ready(database,base,stack,admin,back,contexts,baselines,label='functional');back_result,_=cap.transition(database,base,stack,admin,'commit',core.commit_payload(back,back_obs),label='functional');receipt(database,back_result,back_obs['stateSha256'],contexts,baselines,forward=False)
 require(worker_snapshot(database,workers)==latest,'cohort_controls_changed_latest_B_work')
 record.update(stage='complete',unrelatedBEditRetainsAConfirmation=True,relevantChangedStateRejectsOldToken409=True,latestFourWorkerSnapshotsPreservedThroughDurablePair=True);return record


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'sourceCommit':source,'runId':run,'checks':[],
  'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
  'fixedScenario':{'operatedContexts':62,'originalNormallyCompletedLearners':2,'additionalSqlConstructedBaselineLearners':60,'firstFreshPlannedGrants':62,'retainedProgrammeBHistoryLearners':600,'additionalSignedInBOnlyWorkers':4,'workerCyclesPerDirection':4,'requestsPerWorkerPerDirection':12},
  'scope':'Local cohort and bounded four-worker HTTP observations with intact current eac+b01+a23 guards. SQL history is not native completions; no classroom, sustained-load, RPS, percentile, aggregate-memory, production SLO or rollout acceptance.',
  'timingBoundaries':'First fresh HTTP pair, three retained quiet HTTP pairs and one observed loaded direct-SQL pair are separate. Loaded SQL RPC and deferred outerCOMMIT differ from pooled HTTP end-to-end; no slowdown ratio claimed.',
  'timeouts':{'transitionHttpClientSeconds':45,'ownedRestSeconds':20,'directApplyStatementSeconds':15},
  'httpAttempts':cap.HTTP_ATTEMPTS,'loadedDirections':{}}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'cohort_preedit_baseline_changed');require(hashlib.sha256((ROOT/CONFIRM).read_bytes()).hexdigest()==CONFIRM_SHA,'cohort_confirmation_helpers_changed');require(all(proof['runnerSources'][n]==v for n,v in PINS.items()),'cohort_current_proposal_pin_changed')
  proof['reusedEvidence']=reused();g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-cohort-capacity-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':cap.q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan);proof['machine']=cap.capacity.machine(database)
    with database.connect() as c,c.transaction():
     for name in core.preflight.CANDIDATES:c.execute((ROOT/name).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with cap.l.ordinary_native_seed() as native:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['unchangedPrepublicationNativeFixture']=native;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=cap.compat.target_context(first,successor)
    admin=cap.q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={x['id']:cap.q.reversal.signin(stack,x) for x in roles['accounts']};admin_token=cap.compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token
     saved={x['studentId']:cap.q.reversal.saved_work(base,stack,tokens[x['studentId']],x) for x in(first,other)}
     for x in(first,other):core.preflight.finish_practice(base,stack,tokens[x['studentId']],saved[x['studentId']]['practice'])
     cap.fixture.complete_mode(base,stack,tokens[control_context['studentId']],control_context,'diagnostic');started=cap.fixture.launch(base,stack,tokens[control_context['studentId']],control_context,'practice');cap.l.complete_started_mode(base,stack,tokens[control_context['studentId']],control_context,'practice',started['session']['id'])
     b_volume=expand_unrelated(database,roles,control_context,600,20,1000);synthetic=b_volume.pop('syntheticAuthSessionIds');proof['retainedBConstruction']=b_volume
     a_volume=expand_scoped(database,roles,first,60);contexts=[first,other,*a_volume.pop('newContexts')];synthetic.extend(a_volume.pop('syntheticAuthSessionIds'));proof['cohortConstruction']=a_volume
     baselines={x['studentId']:(saved[x['studentId']]['baseline'] if x['studentId'] in saved else x['capacityBaselineId']) for x in contexts}
     accounts=[]
     for index in range(4):actor,context=core.add_fresh_learner(database,roles,control_context);accounts.append((actor,context));tokens[actor['id']]=cap.q.reversal.signin(stack,actor)
     # Original deferred item-version events finish in a separate approval TX.
     with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
     with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
     proof['installation']=install(database);workers=[]
     for index,(actor,context) in enumerate(accounts):
      token=tokens[actor['id']];diagnostic=cap.fixture.complete_mode(base,stack,token,context,'diagnostic')['sessionId'];session=cap.fixture.launch(base,stack,token,context,'practice')['session']['id'];question=cap.fixture.serve(base,stack,token,session);require(question['item']['type']=='typed_fields','cohort_worker_not_native_typed_practice')
      workers.append({'index':index,'token':token,'context':context,'diagnostic':diagnostic,'session':session,'question':question,'revision':question['draftRevision']})
     require(len({x['context']['studentId'] for x in workers})==4 and len({x['session'] for x in workers})==4 and len({x['diagnostic'] for x in workers})==4 and all(cap.compat.claims(x['token'])['sub']==x['context']['studentId'] for x in workers),'cohort_workers_not_four_distinct_native_owners')
     version=cap.q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(x,version,baselines[x['studentId']]) for x in contexts];require(len(plans)==62 and len({(x['studentId'],x['enrollmentId'],x['unitId'],x['sourceSessionId']) for x in plans})==62,'cohort_exact62_plans_required')
     people,obs=cap.closure(database,core.scope(first,target,plans));require(set(people)==set(baselines) and all(x['context']['studentId'] not in people for x in workers),'cohort_workers_not_disjoint_full_A_closure')
     with database.connect() as c:c.execute('ANALYZE')
     original=cap.q.originals(database,people);original_baselines=baseline_rows(database,contexts,baselines);original_b=history(database,control_context['programme'],workers);before_workers=worker_snapshot(database,workers)
     require([original_b[n]['rows'] for n in('learning_sessions','learning_session_items','attempts')]==[12600,25200,25200],'cohort_retained_B_history_wrong_volume')
     initial_graph=mappings(database,version,target,contexts,baselines);require(not initial_graph['rows'] and initial_graph['grantEvents']==0,'cohort_original62_mappings_already_exist')
     proof['metricsBefore']=cap.capacity.metrics(database);expected_catalogue=cap.s.catalogue(database)
     with database.connect() as c:
      c.execute('SET search_path=pg_catalog');entry_rows=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();entries=qc.metadata(c,[x[0] for x in entry_rows])
      actual_b=c.execute('SELECT count(DISTINCT student_id) FROM public.institutional_class_enrollments WHERE subject_program_id=%s',[control_context['programme']]).fetchone()[0]
     require(actual_b==604,'cohort_total_B_learners_not604');proof['exactPopulations']={'activeAContexts':len(obs['contexts']),'fullALearnerClosure':len(people),'BRetainedHistoryLearners':600,'BAdditionalRealWorkers':4,'BTotalEnrollmentLearners':actual_b,'allFourWorkersAbsentFromEveryCurrentAClosureSource':True,'baselineSources':{'normal':2,'sqlConstructedUnderIntactOriginalGuards':60},'original62BaselineRowsSha256':digest(original_baselines)}
     check('A62 exact original sources and B600 retained history plus four genuinely disjoint signed-in workers constructed before current guard installation')
     proof['firstFreshPair']={};_,old_payload,old_result=pair(database,base,stack,admin_token,first,target,contexts,baselines,plans=plans,label='first62-fresh',record=proof['firstFreshPair'])
     graph=mappings(database,version,target,contexts,baselines);require(len(graph['rows'])==62 and graph['grantEvents']==62,'cohort_first_pair_not62_fresh_mappings');require(cap.q.originals(database,people)==original and worker_snapshot(database,workers)==before_workers,'cohort_first_pair_changed_original_history')
     proof['firstFreshPair'].update(freshPlannedGrants=62,additionalSqlBaselineLearners=60,normalOriginalBaselines=2,createdMappings=62,createdGrantEvents=62,all62ExactMappingOwnershipAndSourceAssociations=True)
     check('first actual durable forward/reverse creates exactly62 fresh mappings/events and resolves every original baseline on target and restored source')
     quiet=[];proof['quietRetainedPairs']={'samples':quiet}
     for _ in range(3):
      value={};quiet.append(value);pair(database,base,stack,admin_token,first,target,contexts,baselines,label='quiet-retained62',record=value);require(mappings(database,version,target,contexts,baselines)==graph,'cohort_retained_pair_changed_mapping_or_event_graph')
     proof['quietRetainedPairs']={'samples':quiet,'previewHttp':cap.stats([x['previewHttpMs'] for x in quiet]),'forwardHttp':cap.stats([x['forwardHttpMs'] for x in quiet]),'reverseHttp':cap.stats([x['reverseHttpMs'] for x in quiet]),'newMappingsAndGrantEvents':0,'mappingIdsAndAllSourceAssociationsExact':True}
     check('three quiet retained62 durable pairs preserve mapping IDs and source links while creating zero additional grants/events')
     proof['loadedDirections']['forward']={};loaded_direction(database,base,stack,admin_token,core.scope(first,target),contexts,baselines,workers,1,proof['loadedDirections']['forward'])
     after_forward=worker_snapshot(database,workers);require([{k:v for k,v in x.items() if k!='public.learning_response_drafts'} for x in after_forward]==[{k:v for k,v in x.items() if k!='public.learning_response_drafts'} for x in before_workers],'cohort_loaded_forward_changed_B_beyond_authorized_drafts')
     require(mappings(database,version,target,contexts,baselines)==graph,'cohort_loaded_forward_changed_mapping_graph');resolve(database,contexts,target['release'],baselines)
     proof['loadedDirections']['rollback']={};loaded_direction(database,base,stack,admin_token,core.scope(target,first,(),direction='rollback'),contexts,baselines,workers,2,proof['loadedDirections']['rollback'])
     after_reverse=worker_snapshot(database,workers);require([{k:v for k,v in x.items() if k!='public.learning_response_drafts'} for x in after_reverse]==[{k:v for k,v in x.items() if k!='public.learning_response_drafts'} for x in before_workers],'cohort_loaded_reverse_changed_B_beyond_authorized_drafts')
     require(mappings(database,version,target,contexts,baselines)==graph,'cohort_loaded_reverse_changed_mapping_graph');resolve(database,contexts,first['release'],baselines)
     people_after,_=cap.closure(database,core.scope(first,target));require(set(people_after)==set(people) and all(x['context']['studentId'] not in people_after for x in workers),'cohort_loaded_workers_entered_A_closure')
     check('four independent signed-in workers exercise48 requests in each natural direction; real in-flight peaks and same-transaction A-X witnesses recorded without forced overlap')
     proof['controls']={};controls(database,base,stack,admin_token,first,target,contexts,baselines,workers,control_context,proof['controls'])
     require(cap.q.originals(database,people)==original and baseline_rows(database,contexts,baselines)==original_baselines,'cohort_original62_learning_or_starting_results_changed');require(history(database,control_context['programme'],workers)==original_b,'cohort_retained_B600_history_changed');require(mappings(database,version,target,contexts,baselines)==graph,'cohort_controls_changed_mapping_graph')
     before_replay=cap.h.protected(database);replay,_=cap.transition(database,base,stack,admin_token,'commit',old_payload,label='first62-receipt-replay');require(replay['idempotent'] and replay['receipt']==old_result['receipt'] and cap.h.protected(database)==before_replay,'cohort_original_first62_receipt_replay_changed')
     proof['preservation']={'all62OriginalLearningSnapshotsExact':True,'all62OriginalBaselineRowsExact':True,'retainedB600HistoryExact':original_b,'all62MappingsAndGrantEventsExact':True,'latestFourWorkerPayloadsAndOwnerLinksVerified':True,'firstFreshReceiptReplayExact':True}
     check('quiescent tenant/peer and busy/stale controls preserve all62 original results, all four latest worker drafts, retained B history and the original receipt')
     proof['metricsAfter']=cap.capacity.metrics(database);proof['mandatoryCatalogue']=cap.q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78
     with database.connect() as c:
      c.execute('SET search_path=pg_catalog');require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==entry_rows and qc.metadata(c,[x[0] for x in entry_rows])==entries,'cohort_entry_metadata_changed')
      for x in workers:verify_draft(c,x,x['latestResponse'],x['revision'])
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'cohort_logout_failed')
     with database.connect() as c,c.transaction():c.execute('SELECT private.ct_gate_global(true)');c.execute('DELETE FROM auth.sessions WHERE id=ANY(%s::uuid[])',[synthetic])
    with database.connect() as c:
     for table in('auth.sessions','private.ct_learner_row_attestations','private.ct_footprint_permits','private.ct_footprint_mapping_links','private.curriculum_transition_scopes'):require(c.execute('SELECT count(*) FROM '+table).fetchone()==(0,),'cohort_transient_row_survived:'+table)
    require(cap.s.catalogue(database)==expected_catalogue,'cohort_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'cohort_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'cohort_owned_network_survived')
  require(not scratch.exists(),'cohort_bundle_survived');require(proof['runnerSources']==hashes(),'cohort_sources_changed_during_execution');require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==value for name,value in proof['functionSources']['inputs'].items()),'cohort_edge_sources_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,allExecutionInputsExactAtFinalReadback=True)
  check('current78 entries/315+4 guards, source/catalogue/Auth/attestation checks and owned provider cleanup remain exact')
 except Exception as error:
  proof.update(failureType=type(error).__name__,failureSqlstate=getattr(error,'sqlstate',None));(private/'failure.txt').write_text(traceback.format_exc())
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  print('FAIL bounded local cohort capacity; source archive, partial attempts and private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
