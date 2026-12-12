#!/usr/bin/env python3
"""First pilot activation on a newly owned, fixed local provider only.

No DSN, hosted target, arbitrary release, workload or credentials are accepted.
Never-active targets are prepared through intact original guards. Existing
replace/rollback evidence is reused by exact source binding; this runner does
not rerun the cohort/load suite. Root controls execution after source freeze.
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
import subprocess
import tempfile
import threading
import time
import traceback
from uuid import uuid4

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt

ROOT=Path(__file__).resolve().parents[1]
SELF='tests/curriculum-first-activation-integration.py'
FIXTURE='tests/fixtures/curriculum_first_activation.py'
PROPOSAL='supabase/proposals/curriculum-transition/first-activation.sql'
PRIOR='docs/evidence/sprint-18-cohort-capacity-provider-20261212.json'
PRIOR_SHA='419620c1ea0b84277994b8ad0cd71b51d7248a6a12425774aacb922c0fbe5f1f'
BASELINE=Path('/workspace/work/sprint-18/first-activation/evidence/manifests/ce2e9ca87e8f656b346f3f7011887be399b7af2df842d7b41a4368452a5651c1.json')
BASELINE_SHA='ce2e9ca87e8f656b346f3f7011887be399b7af2df842d7b41a4368452a5651c1'
RPC='service_curriculum_first_activation'
spec=importlib.util.spec_from_file_location('frozen_cohort_activation_helpers',ROOT/'tests/curriculum-transition-cohort-capacity.py')
cc=importlib.util.module_from_spec(spec);spec.loader.exec_module(cc)
cap,core,require,g=cc.cap,cc.core,cc.require,cc.g
compat,reversal,work=cap.compat,cap.q.reversal,cap.q.work
api=core.module('first_activation_http_helpers','tests/curriculum-transition-api-integration.py')
auth_fixture=core.module('first_activation_real_auth_helpers','tests/curriculum-transition-ui-integration.py')
FILES=tuple(dict.fromkeys((*cc.FILES,SELF,FIXTURE,PROPOSAL,'supabase/proposals/curriculum-transition/first-activation.template.sql','scripts/build-curriculum-first-activation.py',PRIOR,'web/curriculum-transition-model.mjs','tests/curriculum-transition-ui-integration.py','scripts/build-curriculum-query-cost.py')))
PINS={PROPOSAL:'67af48c08e0d0a01f19a4a7dfee988253fa20ec2ec0a7345e42335555d4ebe95',
 'supabase/proposals/curriculum-transition/first-activation.template.sql':'a8a744ee5aada8d18d741519380ad712d1123ef00348f1e7aa23f9050593c1b2',
 'scripts/build-curriculum-first-activation.py':'7bf49c547e3439a9d2350a9548966234ecdbfccfdf561dd2ef58a444cc8e25ad',
 FIXTURE:'fec6dbe3b0435259d8e6fad16f9820682a4a9024e32770efa3a903f22feec31d',
 'supabase/functions/_shared/curriculum-transition-handler.mjs':'3557b31fff0386e62080cf5f96189c7b9c387f46416c6ac272295b8cf86524c6',
 'web/curriculum-transition-model.mjs':'6d4b244e0a4f72bb4031360c180128396e3701cfa79c791582d3cbe2aa6aebf2',
 'tests/curriculum-transition-ui-integration.py':'ff16f45b94b770f3a9d5428a316d04a4389dbbccec4e55ad4f31e8a0354627a7',
 'scripts/build-curriculum-query-cost.py':'240adfd406c144478c581821779902bfce58f0c4cd1420d01e640842299547e1'}
ALLOWED_PRIOR_SOURCE_DELTAS={'supabase/functions/_shared/curriculum-transition-handler.mjs'}
ERRORS={400:'curriculum_transition_request_invalid',401:'curriculum_transition_unauthorized',403:'curriculum_transition_forbidden',409:'curriculum_transition_blocked',503:'curriculum_transition_busy'}

def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,default=str).encode()).hexdigest()
def protected(database):return cap.h.protected(database)
def catalogue(database):
 with database.connect() as c,c.transaction():return core.comparison.baseline.digest(core.capture(c))
def scope(target):return {'subjectProgramId':target['programme'],'fromReleaseId':None,'toReleaseId':target['release'],'unitIds':target['unitIds'],'direction':'first_activation','targetStatus':'pilot','plannedGrants':[]}
def payload(common,observed):return {**common,'requestId':str(uuid4()),'reason':'Synthetic local first pilot activation; no production or human acceptance. '+api.CANARY,'expectedStateSha256':observed['stateSha256']}
def fixture_module():
 spec=importlib.util.spec_from_file_location('owned_first_activation_fixture',ROOT/FIXTURE);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

class Record:
 """Persist each safe actual response or exception before the next assertion."""
 def __init__(self,out,proof):self.out=out;self.proof=proof;self.lock=threading.Lock();self.database=None
 def save(self):
  with self.lock:
   temporary=self.out/'result.pending.json';temporary.write_text(json.dumps(self.proof,indent=2,default=str)+'\n');temporary.replace(self.out/'result.json')
 def http(self,base,stack,token,action,common,*,label,status=200,error=None,body=None):
  attempt={'label':label,'action':action,'outcome':'started','requestId':common.get('requestId'),'payloadSha256':digest(common)}
  with self.lock:self.proof['httpAttempts'].append(attempt)
  self.save();started=time.perf_counter()
  try:actual,value=api.call(base,stack,token,action,common,body=body)
  except Exception as failed:
   attempt.update(outcome='exception',exceptionType=type(failed).__name__,wallMs=round((time.perf_counter()-started)*1000,3))
   if action=='commit' and self.database is not None:attempt['settlement']=settle(self.database,token,common)
   self.save();raise
  attempt.update(outcome='response',status=actual,body=value,wallMs=round((time.perf_counter()-started)*1000,3));self.save()
  require(actual==status,'first_activation_unexpected_http:'+label+':'+str(actual)+':'+str(value.get('error')))
  if error is not None:require(value=={'error':error},'first_activation_unsafe_or_unexpected_error:'+label)
  else:require(value.get('version')==core.VERSION and value.get('action')==action,'first_activation_http_contract:'+label)
  return value
 def ready(self,base,stack,token,common,*,label,expected=True):
  value=self.http(base,stack,token,'preview',common,label=label)
  core.require_ready(value,expected);require(isinstance(value.get('stateSha256'),str) and len(value['stateSha256'])==64,'first_activation_missing_freshness_token')
  return value
 def check(self,name):
  self.proof['checks'].append({'name':name,'passed':True});self.save();print('PASS '+name,flush=True)

def settle(database,token,request):
 """No retry: classify an observed durable receipt after a transport failure.

 A missing receipt is explicitly an observation rather than a rollback claim.
 The owned provider is subsequently torn down regardless of this outcome.
 """
 try:
  actor=compat.claims(token)['sub']
  with database.connect() as c:
   c.execute("SET statement_timeout='5s'")
   row=c.execute('SELECT id::text FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',[actor,request.get('requestId')]).fetchone()
   header=c.execute('SELECT status::text FROM public.curriculum_releases WHERE id=%s',[request.get('toReleaseId')]).fetchone()
  return {'classification':'durable-receipt-observed' if row else 'receipt-not-observed-rollback-not-inferred','receiptId':None if row is None else row[0],'targetStatus':None if header is None else header[0],'retried':False}
 except Exception as failed:return {'classification':'unknown','exceptionType':type(failed).__name__,'retried':False}

def native_rpc(c,token,action,common):
 claims=compat.claims(token);c.execute('SET LOCAL ROLE service_role')
 return c.execute('SELECT public.'+RPC+'(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],claims['aal'],action,Jsonb(common)]).fetchone()[0]

def reused():
 require(hashlib.sha256((ROOT/PRIOR).read_bytes()).hexdigest()==PRIOR_SHA,'first_activation_prior_receipt_changed')
 value=json.loads((ROOT/PRIOR).read_text());require(value['passed'] and value['qualificationComplete'] and len(value['runnerSources'])==101,'first_activation_prior_incomplete')
 delta={name for name,sha in value['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=sha}
 require(delta<=ALLOWED_PRIOR_SOURCE_DELTAS,'first_activation_prior_source_drift:'+str(sorted(delta)))
 return {'path':PRIOR,'sha256':PRIOR_SHA,'priorGroups':len(value['checks']),'exactPriorExecutionInputs':101-len(delta),'declaredApiAdapterChanges':sorted(delta),
  'scope':'Reuse unchanged current SQL/native guard/scoring/history/query-cost and cohort observations. First activation and changed HTTP adapter are newly qualified; old groups/counts/timings are not added.'}

def exact_old_rows(database,names):
 with database.connect() as c:
  values={}
  for name in names:
   query=sql.SQL("SELECT encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text COLLATE \"C\"),'[]'::jsonb)::text,'UTF8')),'hex') FROM {} r").format(sql.Identifier(*name.split('.')))
   values[name]=c.execute(query).fetchone()[0]
 return digest(values)

def installation(database):
 names=g.old_rows_snapshot(database);before=exact_old_rows(database,names)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');bindings=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()
  entries=cc.qc.metadata(c,[r[0] for r in bindings]);tables={n:g.table_catalogue(c,n) for n in g.relation_names()}
  old_rpc=cc.qc.metadata(c,['public.service_curriculum_transition(uuid,uuid,text,text,jsonb)'])
  old_functions={str(row[0]):row[1] for row in c.execute("SELECT p.oid,to_jsonb(p) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN('public','private') AND p.prokind='f'")}
  require(len(bindings)==78,'first_activation_expected78_entry_bindings')
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'");c.execute((ROOT/PROPOSAL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
 require(exact_old_rows(database,names)==before,'first_activation_install_changed_existing_rows')
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings and cc.qc.metadata(c,[r[0] for r in bindings])==entries,'first_activation_changed_native_entry_bindings')
  require(cc.qc.metadata(c,['public.service_curriculum_transition(uuid,uuid,text,text,jsonb)'])==old_rpc,'first_activation_changed_existing_public_transition')
  after={n:g.table_catalogue(c,n) for n in g.relation_names()}
  changes=[n for n in tables if after[n]!=tables[n]]
  new_functions={str(row[0]):row[1] for row in c.execute("SELECT p.oid,to_jsonb(p) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN('public','private') AND p.prokind='f'")}
  changed_functions=[oid for oid,definition in old_functions.items() if new_functions.get(oid)!=definition]
  expected_oid=str(c.execute("SELECT 'private.curriculum_transition_apply_state(jsonb)'::regprocedure::oid").fetchone()[0])
  require(changed_functions==[expected_oid],'first_activation_unexpected_existing_function_delta:'+str(changed_functions))
  require(not changes,'first_activation_changed_existing_table_catalogue:'+str(changes))
 installed_catalogue=catalogue(database)
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/PROPOSAL).read_text())
 require(catalogue(database)==installed_catalogue and exact_old_rows(database,names)==before,'first_activation_idempotent_install_changed_catalogue_or_rows')
 drift=[]
 for kind in('source','metadata'):
  error=None
  with database.connect() as c:
   g.begin(c)
   try:
    c.execute('SET LOCAL search_path=pg_catalog')
    if kind=='source':
     definition,body=c.execute("SELECT pg_get_functiondef(p.oid),p.prosrc FROM pg_proc p WHERE p.oid='public.service_curriculum_first_activation(uuid,uuid,text,text,jsonb)'::regprocedure").fetchone()
     require(definition.count(body)==1,'first_activation_fixture_definition_shape');c.execute(definition.replace(body,body+'\n-- controlled fixture source drift\n',1))
    else:c.execute('ALTER FUNCTION public.service_curriculum_first_activation(uuid,uuid,text,text,jsonb) COST 1001')
    try:c.execute((ROOT/PROPOSAL).read_text())
    except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
   finally:c.execute('ROLLBACK')
  require(error is not None and error['message']=='curriculum_first_activation_target_'+kind+'_drift','first_activation_installer_drift_not_refused:'+str(error))
  require(catalogue(database)==installed_catalogue and exact_old_rows(database,names)==before,'first_activation_fixture_drift_not_restored')
  drift.append({'kind':kind,'error':error,'fixtureAlterationAndInstallRolledBack':True})
 return {'existingRowsExact':True,'all78NativeEntryBindingsExact':len(bindings)==78,'existingPublicTransitionExact':True,'oldTableCatalogueChangedRelations':changes,'onlyExistingFunctionChanged':'private.curriculum_transition_apply_state(jsonb)','idempotentInstallerCatalogueAndDataExact':True,'controlledInstallerDriftRefusals':drift,
  'proposalSha256':hashlib.sha256((ROOT/PROPOSAL).read_bytes()).hexdigest(),'canonicalCatalogueSha256':catalogue(database)}

def durable_receipt(database,target,result,request,actor):
 require(not result.get('idempotent') and result['receipt']['beforeStateSha256']==request['expectedStateSha256'],'first_activation_new_receipt_token_wrong')
 with database.connect() as c:
  header=c.execute('SELECT status::text,activated_at,activated_by::text FROM public.curriculum_releases WHERE id=%s',[target['release']]).fetchone()
  claims=c.execute('SELECT a.unit_id::text,a.curriculum_release_id::text FROM private.active_curriculum_release_units a JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id WHERE r.subject_program_id=%s ORDER BY a.unit_id',[target['programme']]).fetchall()
  receipt=c.execute('SELECT actor_id::text,actor_session_id::text,request_id::text,operation,counts,digest_version FROM private.curriculum_transition_receipts WHERE id=%s',[result['receipt']['id']]).fetchone()
  participants=c.execute('SELECT student_id::text,enrollment_id::text,unit_id::text,source_session_id::text,mapping_id::text FROM private.curriculum_transition_participants WHERE receipt_id=%s',[result['receipt']['id']]).fetchall()
 require(header[0]=='pilot' and header[1] is not None and header[2]==compat.claims(actor)['sub'],'first_activation_header_attribution_wrong')
 require(set(claims)=={(unit,target['release']) for unit in target['unitIds']},'first_activation_claim_set_wrong')
 require(receipt is not None and receipt[:3]==(compat.claims(actor)['sub'],compat.claims(actor)['session_id'],request['requestId']),'first_activation_durable_receipt_owner_wrong')
 require(receipt[3]['direction']=='first_activation' and receipt[3]['fromReleaseId'] is None and receipt[5]=='scoped-v2','first_activation_durable_operation_wrong')
 expected={(context['studentId'],context['enrollment'],unit,None,None) for context in target['contexts'] for unit in target['unitIds']}
 require(set(participants)==expected and len(participants)==len(expected) and len({context['school'] for context in target['contexts']})==2,'first_activation_prepared_participant_ownership_wrong')
 require(result['receipt']['counts']=={'activeContexts':len(expected),'historicalLearners':len({context['studentId'] for context in target['contexts']}),'unfinishedWork':0,'plannedGrants':0},'first_activation_prepared_roster_counts_wrong')
 return {'durableHeaderPilot':True,'activationAttributionExact':True,'activeClaims':len(claims),'receiptReadbackExact':True,'digestVersion':receipt[5],'participantRows':len(participants),'preparedEnrollmentOwnershipExact':True,'noSourceSessionsOrMappingsInvented':True}

def auth_and_shape(database,base,stack,record,admin,aal1,other_admin,learner,teacher,school_admin,common):
 before=protected(database)
 for label,token,status,error in [('missing',None,401,'curriculum_transition_unauthorized'),('badSignature','invalid.jwt.signature',401,'curriculum_transition_unauthorized'),('aal1',aal1,403,'curriculum_transition_mfa_required'),('learner',learner,403,'curriculum_transition_forbidden'),('teacher',teacher,403,'curriculum_transition_forbidden'),('schoolAdmin',school_admin,403,'curriculum_transition_forbidden')]:
  record.http(base,stack,token,'preview',common,label='authority-'+label,status=status,error=error)
 forged=api.forged_payload(learner,{'sub':compat.claims(admin)['sub'],'session_id':compat.claims(admin)['session_id'],'aal':'aal2'})
 record.http(base,stack,forged,'preview',common,label='authority-forged',status=401,error='curriculum_transition_unauthorized')
 invalid=[{**common,'fromReleaseId':str(uuid4())},{**common,'targetStatus':'production'},{k:v for k,v in common.items() if k!='fromReleaseId'},
  {**common,'plannedGrants':[{'studentId':str(uuid4())}]},{**common,'unitIds':common['unitIds']*2},{**common,'actorId':compat.claims(admin)['sub']}]
 for index,value in enumerate(invalid):record.http(base,stack,admin,'preview',value,label='shape-'+str(index),status=400,error='curriculum_transition_request_invalid')
 for index,value in enumerate([{'action':'preview','payload':common,'actorId':compat.claims(admin)['sub']},{'action':'preview','payload':{**common,'reason':None}}]):record.http(base,stack,admin,'preview',common,label='envelope-'+str(index),body=value,status=400,error='curriculum_transition_request_invalid')
 identity=compat.claims(admin)
 direct={'p_actor_id':identity['sub'],'p_auth_session_id':identity['session_id'],'p_aal':'aal2','p_action':'preview','p_payload':common}
 record.proof['directAuthenticatedRpc']={'outcome':'started'};record.save()
 actual,value=core.request(stack['rest'],'POST','/rpc/'+RPC,direct,token=admin)
 record.proof['directAuthenticatedRpc']={'outcome':'response','status':actual,'body':value};record.save()
 require(actual in(401,403,404),'first_activation_authenticated_direct_rpc_executed')
 record.proof['directAuthenticatedRpc'].update(denied=True)
 # SQL callers cannot turn a valid AAL1 session into AAL2 by changing p_aal.
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role');error=core.sql_error(lambda:c.execute('SELECT public.'+RPC+'(%s,%s,%s,%s,%s::jsonb)',[compat.claims(aal1)['sub'],compat.claims(aal1)['session_id'],'aal2','preview',Jsonb(common)]).fetchone()[0])
  finally:c.execute('ROLLBACK')
 require(error.get('error') in('curriculum_transition_forbidden','curriculum_transition_mfa_required'),'first_activation_sql_aal_spoof_admitted')
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role');mismatch=core.sql_error(lambda:c.execute('SELECT public.'+RPC+'(%s,%s,%s,%s,%s::jsonb)',[identity['sub'],compat.claims(other_admin)['session_id'],'aal2','preview',Jsonb(common)]).fetchone()[0])
  finally:c.execute('ROLLBACK')
 require(mismatch.get('error')=='curriculum_transition_forbidden','first_activation_sql_actor_session_mismatch_admitted')
 require(protected(database)==before,'first_activation_authority_or_shape_denial_wrote_rows')
 record.proof['authorityAndShape']={'directAuthenticatedRpcDenied':True,'sqlAalSpoofDenied':error,'sqlActorSessionMismatchDenied':mismatch,'allApplicationRowsUnchanged':True}
 # A real second MFA administrator supplies valid caller-owned receipt recovery
 # later; it is not an injected JWT or a privilege derived from JSON.
 record.ready(base,stack,other_admin,common,label='second-mfa-admin-preview')

def stale_and_busy(database,base,stack,record,admin,target):
 common=scope(target)
 window_seen=record.ready(base,stack,admin,common,label='before-still-active-programme-window-drift');window_request=payload(common,window_seen)
 with database.connect() as c,c.transaction():
  window=c.execute('SELECT effective_from FROM public.subject_programs WHERE id=%s',[target['programme']]).fetchone()[0]
  c.execute('UPDATE public.subject_programs SET effective_from=current_date-1 WHERE id=%s',[target['programme']])
 try:
  still_ready=record.ready(base,stack,admin,common,label='changed-programme-window-still-ready')
  require(still_ready['counts']==window_seen['counts'] and still_ready['stateSha256']!=window_seen['stateSha256'],'first_activation_still_active_programme_window_not_bound')
  before=protected(database);record.http(base,stack,admin,'commit',window_request,label='still-active-programme-window-stale',status=409,error='curriculum_transition_stale');require(protected(database)==before,'first_activation_programme_window_stale_wrote_rows')
 finally:
  with database.connect() as c,c.transaction():c.execute('UPDATE public.subject_programs SET effective_from=%s WHERE id=%s',[window,target['programme']])
 observed=record.ready(base,stack,admin,common,label='before-gate-drift');request=payload(common,observed)
 with database.connect() as c,c.transaction():
  row=c.execute("SELECT to_jsonb(g) FROM public.curriculum_release_gate_checks g WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']]).fetchone()[0]
  c.execute("UPDATE public.curriculum_release_gate_checks SET status='failed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']])
 try:
  before=protected(database);record.http(base,stack,admin,'commit',request,label='gate-drift-stale',status=409,error='curriculum_transition_stale');require(protected(database)==before,'first_activation_stale_gate_wrote_rows')
  blocked=record.ready(base,stack,admin,common,label='failed-gate-preview',expected=False)
  record.http(base,stack,admin,'commit',payload(common,blocked),label='failed-gate-blocked',status=409,error='curriculum_transition_blocked');require(protected(database)==before,'first_activation_blocked_gate_wrote_rows')
 finally:
  with database.connect() as c,c.transaction():
   c.execute('UPDATE public.curriculum_release_gate_checks SET status=%s,checked_at=%s,evidence=%s::jsonb,notes=%s WHERE curriculum_release_id=%s AND gate_code=%s',[row['status'],row['checked_at'],Jsonb(row['evidence']),row['notes'],target['release'],row['gate_code']])
 restored=record.ready(base,stack,admin,common,label='after-gate-restore')
 before=protected(database)
 with database.connect() as holder:
  g.begin(holder)
  try:
   holder.execute('SELECT private.ct_gate_programme(%s,false)',[target['programme']])
   record.http(base,stack,admin,'commit',payload(common,restored),label='programme-gate-busy',status=503,error='curriculum_transition_busy')
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'first_activation_gate_busy_wrote_rows')
 with database.connect() as holder:
  g.begin(holder)
  try:
   holder.execute('SELECT 1 FROM public.curriculum_release_units WHERE curriculum_release_id=%s FOR UPDATE',[target['release']])
   record.http(base,stack,admin,'commit',payload(common,restored),label='release-unit-row-busy',status=503,error='curriculum_transition_busy')
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'first_activation_row_busy_wrote_rows')
 return {'stillActiveProgrammeWindowDriftStale409':True,'relevantGateDriftStale409':True,'CurrentFailedGateBlocked409':True,'programmeSharedGateBusy503':True,'releaseUnitRowLockBusy503':True,'allRefusalsBeforeDml':True,'originalGateStatusEvidenceAndCheckedAtRestored':True,'normalFixtureGateUpdatedAtMayAdvance':True}

def own_transaction_firewall(database,base,stack,record,admin,target,b_student,second_target):
 common=scope(target);cases=[]
 for kind in('unrelatedProfileWrite','secondFreshActivation'):
  for immediate in(False,True):
   observed=record.ready(base,stack,admin,common,label='own-transaction-preview-'+kind+'-'+str(immediate));request=payload(common,observed)
   second_common=scope(second_target);second_seen=record.ready(base,stack,admin,second_common,label='second-own-transaction-preview-'+str(immediate)) if kind=='secondFreshActivation' else None
   before=protected(database);returned=False;error=None
   with database.connect() as c:
    g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
    try:
     native_rpc(c,admin,'commit',request);returned=True;c.execute('RESET ROLE')
     if immediate:c.execute('SET CONSTRAINTS ALL IMMEDIATE')
     if kind=='secondFreshActivation':native_rpc(c,admin,'commit',payload(second_common,second_seen))
     else:c.execute('UPDATE public.profiles SET display_name=display_name WHERE id=%s',[b_student])
     c.execute('COMMIT')
    except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
    finally:c.execute('ROLLBACK')
   cases.append({'case':kind,'rpcReturned':returned,'setConstraintsImmediateAfterRpc':immediate,'error':error});record.proof['ownTransactionFirewall']=cases;record.save()
   require(returned and error is not None and error['message']=='curriculum_transition_footprint_forbidden','first_activation_after_return_write_or_reset_not_denied:'+str(error));require(protected(database)==before,'first_activation_same_tx_failure_not_rolled_back')
 return {'cases':cases,'wholeTransactionAndReceiptRolledBack':True,'sealedMarkerNotResetByAnotherFreshApply':True,'guardDisabled':False}

def deferred_failure(database,base,stack,record,admin,target):
 """An additive owned trigger fails only at real PostgREST outer COMMIT."""
 original_catalogue=catalogue(database);name='first_activation_fixture_deferred_failure'
 with database.connect() as c,c.transaction():
  c.execute('CREATE FUNCTION private.'+name+"()RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $body$ BEGIN IF NEW.operation->>'direction'='first_activation' THEN RAISE EXCEPTION 'first_activation_fixture_private_failure';END IF;RETURN NEW;END;$body$")
  c.execute('REVOKE ALL ON FUNCTION private.'+name+'() FROM PUBLIC,anon,authenticated,service_role')
  c.execute('CREATE CONSTRAINT TRIGGER zzzzzzzz_'+name+' AFTER INSERT ON private.curriculum_transition_receipts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.'+name+'()')
 try:
  common=scope(target);observed=record.ready(base,stack,admin,common,label='deferred-failure-preview');request=payload(common,observed);before=protected(database)
  record.http(base,stack,admin,'commit',request,label='actual-postgrest-deferred-failure',status=503,error='curriculum_transition_service_unavailable')
  require(protected(database)==before,'first_activation_deferred_failure_left_partial_rows')
  with database.connect() as c:require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',[compat.claims(admin)['sub'],request['requestId']]).fetchone()==(0,),'first_activation_failed_receipt_survived')
  return {'controlledAdditionalDeferredTrigger':True,'actualHttp503SafeError':True,'privateDiagnosticNotLeaked':True,'allRowsRolledBack':True,'receiptAbsent':True,'performanceSample':False,'originalGuardsDisabled':False}
 finally:
  with database.connect() as c,c.transaction():c.execute('DROP TRIGGER zzzzzzzz_'+name+' ON private.curriculum_transition_receipts');c.execute('DROP FUNCTION private.'+name+'()')
  require(catalogue(database)==original_catalogue,'first_activation_deferred_fault_catalogue_drift')

def natural_expiry(database,base,stack,record,admin,target):
 """Controlled timing schedule, excluded from all latency interpretations."""
 identity=compat.claims(admin);session=identity['session_id'];name='first_activation_fixture_expiry_wait';original_catalogue=catalogue(database)
 with database.connect() as c,c.transaction():
  original=c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()[0]
  c.execute('CREATE FUNCTION private.'+name+"()RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $body$ BEGIN IF NEW.operation->>'direction'='first_activation' THEN PERFORM pg_catalog.pg_sleep(9);END IF;RETURN NEW;END;$body$")
  c.execute('REVOKE ALL ON FUNCTION private.'+name+'() FROM PUBLIC,anon,authenticated,service_role')
  c.execute('CREATE CONSTRAINT TRIGGER a_'+name+' AFTER INSERT ON private.curriculum_transition_receipts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.'+name+'()')
  c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '8 seconds' WHERE id=%s",[session])
 try:
  common=scope(target);observed=record.ready(base,stack,admin,common,label='natural-expiry-preview');request=payload(common,observed);before=protected(database);wait=None
  with ThreadPoolExecutor(max_workers=1) as pool:
   future=pool.submit(record.http,base,stack,admin,'commit',request,label='natural-expiry-commit',status=403,error='curriculum_transition_forbidden');deadline=time.monotonic()+7
   with database.connect() as observer:
    while time.monotonic()<deadline:
     row=observer.execute("""SELECT upper(btrim(a.query)) LIKE 'COMMIT%%',clock_timestamp()<s.not_after
      FROM pg_stat_activity a CROSS JOIN auth.sessions s WHERE a.pid<>pg_backend_pid() AND a.backend_type='client backend'
      AND a.wait_event='PgSleep' AND s.id=%s""",[session]).fetchone()
     if row and row[0] and row[1]:wait={'queryIsCommit':True,'waitEvent':'PgSleep','actorStillLiveWhenObserved':True};break
     time.sleep(.02)
   future.result(timeout=20)
  require(wait is not None,'first_activation_natural_expiry_not_observed_at_live_outer_commit');require(protected(database)==before,'first_activation_natural_expiry_left_partial_rows')
  with database.connect() as c:require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',[identity['sub'],request['requestId']]).fetchone()==(0,),'first_activation_natural_expiry_receipt_survived')
  return {'controlledAdditionalNineSecondDeferredWait':True,'actualAuthorityExpiresNaturallyAfterEightSeconds':True,'observedWait':wait,'http403AtActualPostgrestCommit':True,'applicationStateRolledBack':True,'receiptAbsent':True,'fixtureDeadlineRestoredSeparately':True,'originalTriggersDisabled':False,'performanceSample':False}
 finally:
  with database.connect() as c,c.transaction():
   c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s',[original,session]);c.execute('DROP TRIGGER a_'+name+' ON private.curriculum_transition_receipts');c.execute('DROP FUNCTION private.'+name+'()')
  require(catalogue(database)==original_catalogue,'first_activation_expiry_catalogue_not_restored')

def eligibility(database,base,stack,record,admin,old_context,target):
 # The existing normally delivered programme has both real closed learning
 # history and a past activation; no native orphan or false history is created.
 old=scope({'programme':old_context['programme'],'release':old_context['release'],'unitIds':[old_context['unit']]})
 observed=record.ready(base,stack,admin,old,label='previously-active-with-real-history',expected=False)
 require({'first_activation_not_first','first_activation_history_present'}<=set(observed['blockingReasons']),'first_activation_actual_prior_history_blockers_missing')
 before=protected(database);record.http(base,stack,admin,'commit',payload(old,observed),label='previously-active-blocked',status=409,error='curriculum_transition_blocked');require(protected(database)==before,'first_activation_history_refusal_wrote_rows')
 missing=scope(target);missing['toReleaseId']=str(uuid4())
 invalid=record.ready(base,stack,admin,missing,label='missing-target',expected=False)
 record.http(base,stack,admin,'commit',payload(missing,invalid),label='missing-target-blocked',status=409,error='curriculum_transition_blocked')
 wrong=scope(target);wrong['subjectProgramId']=old_context['programme']
 invalid=record.ready(base,stack,admin,wrong,label='wrong-programme-target',expected=False)
 record.http(base,stack,admin,'commit',payload(wrong,invalid),label='wrong-programme-blocked',status=409,error='curriculum_transition_blocked')
 extra=scope(target);extra['unitIds']=[*extra['unitIds'],old_context['unit']]
 invalid=record.ready(base,stack,admin,extra,label='whole-target-unit-set-required',expected=False)
 require('whole_release_unit_scope_required' in invalid['blockingReasons'],'first_activation_whole_unit_blocker_missing')
 record.http(base,stack,admin,'commit',payload(extra,invalid),label='whole-target-unit-set-blocked',status=409,error='curriculum_transition_blocked')
 with database.connect() as c:
  real_closed=c.execute("SELECT count(*) FROM public.learning_sessions WHERE subject_program_id=%s AND status='completed'",[old_context['programme']]).fetchone()[0]
  require(real_closed>0,'first_activation_history_control_not_real_closed_learning')
  prior=c.execute("SELECT count(*) FILTER(WHERE status='retired'),count(*) FILTER(WHERE activated_at IS NOT NULL OR activated_by IS NOT NULL) FROM public.curriculum_releases WHERE subject_program_id=%s",[old_context['programme']]).fetchone()
  prior_claims=c.execute('SELECT count(*) FROM private.active_curriculum_release_units a JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id WHERE r.subject_program_id=%s',[old_context['programme']]).fetchone()[0]
  prior_receipts=c.execute("SELECT count(*) FROM private.curriculum_transition_receipts WHERE operation->>'subjectProgramId'=%s",[old_context['programme']]).fetchone()[0]
  require(prior[0]>0 and prior[1]>0 and prior_claims>0 and prior_receipts>0,'first_activation_prior_lifecycle_control_not_genuine')
 return {'previouslyActivatedProgrammeAndActualClosedHistoryBlocked':True,'realCompletedSessionCount':real_closed,'priorRetiredHeaders':prior[0],'priorActivationStamps':prior[1],'priorActiveClaims':prior_claims,'priorTransitionReceipts':prior_receipts,'missingAndWrongScopeBlocked':True,'nativeOrphansFabricated':False,
  'limit':'Closed-history rejection is exercised on an actually previously activated programme; orphan/ambiguous imported histories are covered by the bound eligibility query/source audit, not fabricated native rows.'}

def activation_race(database,base,stack,record,admin,target):
 common=scope(target);observed=record.ready(base,stack,admin,common,label='race-preview');requests=[payload(common,observed),payload(common,observed)];attempts=[]
 def execute(index):
  response={'label':'competing-activation-'+str(index),'action':'commit','outcome':'started'}
  with record.lock:record.proof['httpAttempts'].append(response)
  record.save();start=time.perf_counter()
  try:status,value=api.call(base,stack,admin,'commit',requests[index])
  except Exception as failed:
   response.update(outcome='exception',exceptionType=type(failed).__name__,wallMs=round((time.perf_counter()-start)*1000,3));record.save();raise
  response.update(outcome='response',status=status,body=value,wallMs=round((time.perf_counter()-start)*1000,3));record.save();return index,status,value
 with ThreadPoolExecutor(max_workers=2) as pool:
  futures=[pool.submit(execute,index) for index in range(2)]
  for future in futures:attempts.append(future.result(timeout=45))
 winners=[x for x in attempts if x[1]==200];losers=[x for x in attempts if x[1]!=200]
 require(len(winners)==len(losers)==1,'first_activation_race_not_one_winner')
 loser=losers[0];require((loser[1],loser[2]) in[(503,{'error':'curriculum_transition_busy'}),(409,{'error':'curriculum_transition_stale'}),(409,{'error':'curriculum_transition_blocked'})],'first_activation_race_unsafe_loser')
 index,_,result=winners[0];request=requests[index];readback=durable_receipt(database,target,result,request,admin)
 with database.connect() as c:
  require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE operation->>\'subjectProgramId\'=%s',[target['programme']]).fetchone()==(1,),'first_activation_race_duplicate_receipt')
 replay=record.http(base,stack,admin,'commit',request,label='same-session-exact-replay');require(replay['idempotent'] and replay['receipt']==result['receipt'],'first_activation_exact_replay_changed_receipt')
 conflict={**request,'reason':request['reason']+' changed'};before=protected(database)
 record.http(base,stack,admin,'commit',conflict,label='same-id-reason-conflict',status=409,error='curriculum_transition_idempotency_conflict');require(protected(database)==before,'first_activation_replay_conflict_wrote_rows')
 return request,result,{'actualHttpCalls':2,'oneDurableWinner':True,'loserStatus':loser[1],'loserError':loser[2]['error'],'readback':readback,'exactReplayReceiptUnchanged':True,'conflictingRequestIdDenied':True}

def held_activation_and_b_save(database,base,stack,record,admin,target,worker):
 common=scope(target);observed=record.ready(base,stack,admin,common,label='held-activation-preview');request=payload(common,observed)
 before=cap.h.read_snapshot(database,worker['token'],worker['context']);result=None
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=native_rpc(c,admin,'commit',request);c.execute('RESET ROLE');held=g.registry(c);global_key,target_key=g.gate_keys(c,target['programme'])
   require(global_key in held['sharedKeys'] and target_key in held['exclusiveKeys'] and global_key not in held['exclusiveKeys'],'first_activation_did_not_hold_own_programme_exclusion')
   body={**cap.fixture.answer_payload(worker['session'],worker['question']),'saveDraft':True,'draftRevision':worker['question']['draftRevision']}
   record.proof['heldActivationBWrite']={'outcome':'started'};record.save()
   status,value=cap.fixture.call(base,stack,worker['token'],'submit-answer',body)
   record.proof['heldActivationBWrite']={'status':status,'body':value};record.save();require(status==200 and value.get('saved') is True and value.get('draftRevision')==worker['question']['draftRevision']+1,'first_activation_disjoint_B_draft_did_not_progress')
   cc.verify_draft(c,worker,body['response'],value['draftRevision'])
   after=cap.h.read_snapshot(database,worker['token'],worker['context'])
   require({k:v for k,v in after.items() if k!='public.learning_response_drafts'}=={k:v for k,v in before.items() if k!='public.learning_response_drafts'},'first_activation_B_draft_changed_other_history')
   c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 require(cap.h.read_snapshot(database,worker['token'],worker['context'])==after,'first_activation_durable_commit_changed_latest_B_save')
 readback=durable_receipt(database,target,result,request,admin)
 return {'realDisjointSignedInNativeBDraftWhileApplyOpen':True,'latestBSnapshotDurableAndExact':True,'ownGateAttestation':held,'receiptReadback':readback,'controlledHeldOpenTransaction':True,'performanceSample':False}

def readiness_barriers(database,base,stack,record,admin,target):
 common=scope(target);results=[]
 cases=[('programmeUnpublished','public.subject_programs','status',target['programme'],'draft'),
  ('subjectUnpublished','public.subjects','status',target['subject'],'draft'),
  ('unitUnpublished','public.units','status',target['unit'],'draft'),
  ('futureEffectiveRelease','public.curriculum_releases','effective_from',target['release'],datetime(2099,1,1,tzinfo=timezone.utc)),
  ('futureEffectiveProgramme','public.subject_programs','effective_from',target['programme'],datetime(2099,1,1,tzinfo=timezone.utc))]
 for label,table,column,identity,value in cases:
  with database.connect() as c,c.transaction():
   original=c.execute(sql.SQL('SELECT {} FROM {} WHERE id=%s').format(sql.Identifier(column),sql.Identifier(*table.split('.'))),[identity]).fetchone()[0]
   c.execute(sql.SQL('UPDATE {} SET {}=%s WHERE id=%s').format(sql.Identifier(*table.split('.')),sql.Identifier(column)),[value,identity])
  try:
   observed=record.ready(base,stack,admin,common,label='readiness-'+label,expected=False);before=protected(database)
   record.http(base,stack,admin,'commit',payload(common,observed),label='readiness-'+label+'-commit',status=409,error='curriculum_transition_blocked');require(protected(database)==before,'first_activation_readiness_refusal_wrote_rows:'+label)
   results.append({'case':label,'blockers':observed['blockingReasons'],'fixedCommit409':True,'noDml':True});record.proof['readinessBarriers']=results;record.save()
  finally:
   with database.connect() as c,c.transaction():c.execute(sql.SQL('UPDATE {} SET {}=%s WHERE id=%s').format(sql.Identifier(*table.split('.')),sql.Identifier(column)),[original,identity])
 return results

def roster_phantom(database,base,stack,record,admin,target,roles,tokens):
 common=scope(target);observed=record.ready(base,stack,admin,common,label='before-new-roster-member');request=payload(common,observed)
 account,context=core.add_fresh_learner(database,roles,target['contexts'][0]);target['contexts'].append(context);tokens[account['id']]=reversal.signin(stack,account)
 before=protected(database);record.http(base,stack,admin,'commit',request,label='new-roster-member-stale',status=409,error='curriculum_transition_stale');require(protected(database)==before,'first_activation_roster_stale_wrote_rows')
 refreshed=record.ready(base,stack,admin,common,label='new-roster-valid-without-history')
 require(refreshed['stateSha256']!=observed['stateSha256'],'first_activation_roster_phantom_not_bound')
 return {'normalAuthAndEnrollmentAddedAfterPreview':True,'oldTokenStale409':True,'freshPreparedRosterStillEligible':True,'preparedEnrollmentSchools':2,'learnerHistoryFabricated':False}

def recovery(database,base,stack,record,admin_account,admin,other_admin,request,result,out,tokens,factor_state):
 identity=compat.claims(admin);project=hashlib.sha256(('haiedu-curriculum-transition-project-v1\n'+base).encode()).hexdigest()
 packet={'version':'curriculum-transition-recovery-v1','actorId':identity['sub'],'projectId':project,'payload':request}
 text=json.dumps(packet,separators=(',',':'));require('Bearer' not in text and all(value not in text for value in tokens.values()),'first_activation_recovery_contains_auth_material')
 path=out/'first-activation-recovery.json';path.write_text(text+'\n')
 script="import {parseRecovery,serializePacket} from './web/curriculum-transition-model.mjs';let s='';for await(const c of process.stdin)s+=c;const v=JSON.parse(s);const p=parseRecovery(v.text,{actorId:v.actorId,projectId:v.projectId});if(serializePacket(p)!==v.text)throw Error('packet_drift');"
 subprocess.run(['node','--input-type=module','-e',script],input=json.dumps({'text':text,'actorId':identity['sub'],'projectId':project}),text=True,cwd=ROOT,check=True)
 status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=admin);require(status in(200,204),'first_activation_recovery_old_logout_failed')
 record.proof['revokedReplay']={'outcome':'started'};record.save()
 denied,body=api.call(base,stack,admin,'commit',request)
 record.proof['revokedReplay']={'outcome':'response','status':denied,'body':body};record.save()
 require(denied in(401,403) and body.get('error') in('curriculum_transition_unauthorized','curriculum_transition_forbidden'),'first_activation_revoked_actor_recovered')
 elevated,_=auth_fixture.elevate_full(database,admin_account,auth_fixture.signin_full(stack,admin_account),factor_state);new_session=elevated['access_token'];tokens[admin_account['id']]=new_session
 require(compat.claims(new_session)['session_id']!=identity['session_id'],'first_activation_recovery_not_new_auth_session')
 before=protected(database);value=record.http(base,stack,new_session,'commit',packet['payload'],label='recovery-same-actor-new-MFA-session')
 require(value['idempotent'] and value['receipt']==result['receipt'] and protected(database)==before,'first_activation_cross_session_exact_receipt_changed')
 # Another live MFA administrator cannot retrieve the first actor's receipt.
 record.http(base,stack,other_admin,'commit',request,label='recovery-different-actor',status=409,error='curriculum_transition_stale');require(protected(database)==before,'first_activation_other_actor_replay_wrote_rows')
 return new_session,{'tokenFreePacketFile':path.name,'packetSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'actualCurrentRecoveryParserAccepted':True,'revokedOldSessionDenied':True,'newSameActorMfaSessionExactReceipt':True,'differentValidMfaActorNotGivenReceipt':True,'applicationRowsUnchanged':True}

def original_result_rows(database,students):
 filters={
  'public.learning_sessions':('student_id','id'),
  'public.attempts':('student_id','id'),
  'public.written_work':('student_id','id'),
  'public.learning_response_drafts':('student_id','session_item_id'),
  'public.student_skill_mastery_by_release':('student_id',None)}
 result={}
 with database.connect() as c:
  for table,(field,key) in filters.items():
   query=sql.SQL('SELECT to_jsonb(r) FROM {} r WHERE {}=ANY(%s::uuid[]) ORDER BY to_jsonb(r)::text COLLATE "C"').format(sql.Identifier(*table.split('.')),sql.Identifier(field));rows=[r[0] for r in c.execute(query,[students])]
   columns=[key] if key is not None else ['student_id','curriculum_release_id','skill_id']
   result[table]={'keys':[{name:row[name] for name in columns} for row in rows],'rows':rows}
  for table,where,key in[
   ('public.learning_session_items','session_id IN(SELECT id FROM public.learning_sessions WHERE student_id=ANY(%s::uuid[]))','id'),
   ('public.written_submissions','work_id IN(SELECT id FROM public.written_work WHERE student_id=ANY(%s::uuid[]))','id')]:
   rows=[r[0] for r in c.execute(sql.SQL('SELECT to_jsonb(r) FROM {} r WHERE '+where+' ORDER BY to_jsonb(r)::text COLLATE "C"').format(sql.Identifier(*table.split('.'))),[students])]
   result[table]={'keys':[{key:row[key]} for row in rows],'rows':rows}
 return result

def assert_original_result_rows(database,original):
 with database.connect() as c:
  for table,saved in original.items():
   query=sql.SQL('SELECT to_jsonb(r) FROM {} r WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(%s::jsonb) key WHERE to_jsonb(r)@>key) ORDER BY to_jsonb(r)::text COLLATE "C"').format(sql.Identifier(*table.split('.')))
   actual=[r[0] for r in c.execute(query,[Jsonb(saved['keys'])])]
   require(actual==saved['rows'],'first_activation_authorized_new_diagnostic_rewrote_original_rows:'+table)


def native_http(record,base,stack,token,route,body,*,label):
 attempt={'route':route,'label':label,'outcome':'started','payloadSha256':digest(body)}
 record.proof.setdefault('nativeHttpAttempts',[]).append(attempt);record.save();started=time.perf_counter()
 try:status,value=cap.fixture.call(base,stack,token,route,body)
 except Exception as failed:
  attempt.update(outcome='exception',exceptionType=type(failed).__name__,wallMs=round((time.perf_counter()-started)*1000,3));record.save();raise
 attempt.update(outcome='response',status=status,body=value,wallMs=round((time.perf_counter()-started)*1000,3));record.save()
 require(status==200,'first_activation_native_delivery_unexpected_status:'+label+':'+str(status)+':'+str(value.get('error')))
 return value

def first_native_delivery(database,base,stack,record,admin,target,student_tokens,request,result,old_students):
 original=original_result_rows(database,old_students);context=target['contexts'][0];token=student_tokens[context['studentId']]
 progress={'stage':'launch','questionCountBound':2};record.proof['firstNativeDelivery']=progress;record.save()
 started=native_http(record,base,stack,token,'start-learning-session',{**cap.fixture.selection(context),'mode':'diagnostic'},label='first-native-diagnostic-launch');session=started['session']['id'];progress.update(stage='answer',sessionId=session);record.save();answers=[]
 for ordinal in range(2):
  question=native_http(record,base,stack,token,'get-session-item',{'sessionId':session},label='first-native-diagnostic-serve-'+str(ordinal+1));require(not question.get('complete') and question['item']['type']=='single_choice','first_activation_first_diagnostic_not_fixture_selected_response')
  body=cap.fixture.answer_payload(session,question);progress.update(stage='answer-'+str(ordinal+1));record.save();value=native_http(record,base,stack,token,'submit-answer',body,label='first-native-diagnostic-answer-'+str(ordinal+1))
  answers.append({'status':200,'body':value});progress['answers']=answers;record.save();require(value.get('attemptId'),'first_activation_new_native_answer_failed')
 completed=native_http(record,base,stack,token,'get-session-item',{'sessionId':session},label='first-native-diagnostic-completion');require(completed.get('complete'),'first_activation_first_native_diagnostic_not_completed')
 with database.connect() as c:
  native=c.execute('SELECT subject_program_id::text,curriculum_release_id::text,governed_unit_id::text,institutional_class_enrollment_id::text,assessment_policy_binding_id IS NOT NULL,status::text,source_auth_session_id::text FROM public.learning_sessions WHERE id=%s',[session]).fetchone()
  expected=(target['programme'],target['release'],context['unit'],context['enrollment'],True,'completed',compat.claims(token)['session_id'])
  require(native==expected,'first_activation_new_diagnostic_not_actual_native_owner_binding')
  baseline=c.execute('SELECT private.scoped_chapter_baseline(%s,%s,%s,%s)::text',[context['studentId'],target['release'],context['unit'],context['enrollment']]).fetchone()[0]
  require(baseline==session,'first_activation_new_baseline_not_native_result')
  mapping_count=c.execute('SELECT count(*) FROM private.baseline_compatibility_mappings WHERE target_release_id=%s',[target['release']]).fetchone()[0]
  event_count=c.execute('SELECT count(*) FROM private.baseline_compatibility_events e JOIN private.baseline_compatibility_versions v ON v.id=e.version_id WHERE v.source_release_id=%s OR v.target_release_id=%s',[target['release'],target['release']]).fetchone()[0]
  require(mapping_count==event_count==0,'first_activation_new_native_baseline_fabricated_compatibility')
 assert_original_result_rows(database,original)
 before=protected(database);replayed=record.http(base,stack,admin,'commit',request,label='first-activation-replay-after-new-native-baseline')
 require(replayed['idempotent'] and replayed['receipt']==result['receipt'] and protected(database)==before,'first_activation_receipt_replay_after_real_learning_changed_rows')
 progress.update(stage='complete',nativeDiagnosticCompleted=True,normalQuestionsAnswered=2,nativeBaselineResolverReturnsNewSession=True,compatibilityMappings=0,compatibilityEvents=0,
  originalResultRowsPreservedBySavedIdsAndCompositeKeys={table:len(saved['rows']) for table,saved in original.items()},originalActivationReceiptReplayExact=True,
  scope='One bounded first Diagnostic only; its newly authorized rows and ordinary derived learner counters are intentional. All saved original result rows remain exact. No other-mode or capacity qualification.')
 record.save();return progress

def existing_pair(database,base,stack,record,admin,first,target,common,*,label):
 measured={'stage':'preview','freshPlannedGrants':len(common['plannedGrants'])};record.proof[label]=measured;record.save()
 with database.connect() as c:students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=core.unchanged_learning(database,students);observed=record.ready(base,stack,admin,common,label=label+'-forward-preview');request=core.commit_payload(common,observed)
 measured['stage']='forward';record.save();result=record.http(base,stack,admin,'commit',request,label=label+'-forward-commit')
 require(result['idempotent'] is False and core.unchanged_learning(database,students)==original,'first_activation_existing_forward_changed_history')
 measured.update(forwardReceipt=result['receipt'],stage='rollback-preview');record.save();back=core.scope(target,first,(),direction='rollback');seen=record.ready(base,stack,admin,back,label=label+'-rollback-preview')
 measured['stage']='rollback-commit';record.save();returned=record.http(base,stack,admin,'commit',core.commit_payload(back,seen),label=label+'-rollback-commit')
 require(returned['idempotent'] is False and core.unchanged_learning(database,students)==original,'first_activation_existing_rollback_changed_history')
 with database.connect() as c:
  require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s',[first['release']]).fetchone()==('pilot',),'first_activation_existing_source_not_restored')
  for receipt in(result['receipt'],returned['receipt']):
   stored=c.execute('SELECT actor_id::text,request_id::text,operation FROM private.curriculum_transition_receipts WHERE id=%s',[receipt['id']]).fetchone()
   people=c.execute('SELECT student_id::text,source_session_id::text FROM private.curriculum_transition_participants WHERE receipt_id=%s',[receipt['id']]).fetchall()
   require(stored is not None and stored[:2]==(compat.claims(admin)['sub'],receipt['requestId']) and {person[0] for person in people}==set(students),'first_activation_existing_receipt_not_durable')
 measured.update(stage='complete',reverseReceipt=returned['receipt'],originalTwoSchoolHistoryExact=True,sourcePilotRestored=True,receiptReadbackDurable=True);record.save();return request,result,measured

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir()
 run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'checks':[],'httpAttempts':[],
  'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
  'baselineManifestSha256':BASELINE_SHA,'scope':'Fixed owned real Auth/Edge/PostgREST first-pilot activation and one existing replacement smoke. No hosted operation, learner/content approval, arbitrary scale, capacity/SLO or production qualification.',
  'controlledSchedules':'Held-open APPLY, additional deferred failure and natural-expiry delay are disclosed functional probes. No latency acceptance is inferred.'}
 record=Record(out,proof);record.save()
 try:
  require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'first_activation_baseline_manifest_changed')
  proof['runnerSources']=hashes();require(all(proof['runnerSources'][name]==sha for name,sha in PINS.items()),'first_activation_frozen_source_pin_changed');proof['sourcePins']=PINS;proof['reusedEvidence']=reused();g.archive_sources(out,proof['runnerSources']);record.save();fixture=fixture_module();plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-first-activation-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for row in functions for k,v in row['inputs'].items()}.items()))};record.save()
   with core.owned_database(plan,private,staging_gateway=True) as database:
    record.database=database;stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan);record.save()
    with database.connect() as c,c.transaction():
     for name in core.preflight.CANDIDATES:c.execute((ROOT/name).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with cap.l.ordinary_native_seed() as seeded:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['unchangedNativeControlFixture']=seeded
    setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control=setup['control'];successor=core.create_successor(database,first);old_target=compat.target_context(first,successor)
    admin=work.erasure.create_global_admin(database);content=compat.create_admin(database);only_aal1=work.erasure.create_global_admin(database)
    for actor in(admin,content,only_aal1):actor['school']=None;roles['accounts'].append(actor)
    worker_account,worker_context=core.add_fresh_learner(database,roles,control)
    with database.connect() as c,c.transaction():
     c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    # Original deferred item-version events must commit before guard DDL.
    with database.connect() as c,c.transaction():
     c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    primary=fixture.create_first_activation_target(database,roles,first,label='first_primary');secondary=fixture.create_first_activation_target(database,roles,first,label='first_secondary')
    proof['neverActiveFixtures']={'primary':primary['proof'],'secondary':secondary['proof']};record.save()
    proof['currentStackInstallation']=cc.install(database);record.save()
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={x['id']:reversal.signin(stack,x) for x in roles['accounts']}
     elevated,admin_factor=auth_fixture.elevate_full(database,admin,{'access_token':tokens[admin['id']]});admin_token=elevated['access_token'];tokens[admin['id']]=admin_token
     content_token=compat.elevate_mfa(database,content,tokens[content['id']]);tokens[content['id']]=content_token
     saved={x['studentId']:reversal.saved_work(base,stack,tokens[x['studentId']],x) for x in(first,other)}
     for x in(first,other):core.preflight.finish_practice(base,stack,tokens[x['studentId']],saved[x['studentId']]['practice'])
     cap.fixture.complete_mode(base,stack,tokens[control['studentId']],control,'diagnostic')
     b_practice=cap.fixture.launch(base,stack,tokens[control['studentId']],control,'practice')['session']['id'];cap.l.complete_started_mode(base,stack,tokens[control['studentId']],control,'practice',b_practice)
     worker_token=tokens[worker_account['id']];cap.fixture.complete_mode(base,stack,worker_token,worker_context,'diagnostic')
     worker_session=cap.fixture.launch(base,stack,worker_token,worker_context,'practice')['session']['id'];question=cap.fixture.serve(base,stack,worker_token,worker_session)
     require(question['item']['type']=='typed_fields','first_activation_B_control_not_actual_native_draft_format')
     worker={'token':worker_token,'context':worker_context,'session':worker_session,'question':question}
     original=core.unchanged_learning(database,[first['studentId'],other['studentId']]);original_worker=cap.h.read_snapshot(database,worker_token,worker_context)
     old_version=cap.q.p.accepted_version(database,base,stack,admin_token,first,old_target);old_plans=[core.planned_grant(x,old_version,saved[x['studentId']]['baseline']) for x in(first,other)]
     old_request,old_result,_=existing_pair(database,base,stack,record,admin_token,first,old_target,core.scope(first,old_target,old_plans),label='prechangeOldServiceControl')
     require(core.unchanged_learning(database,[first['studentId'],other['studentId']])==original,'first_activation_old_control_changed_original_history')
     proof['installation']=installation(database);expected_catalogue=catalogue(database);record.save()
     record.check('additive activation proposal preserves existing learner rows,78 native entry bindings and original public transition service on current frozen stack')
     proof['stage']='authority-shape';record.save();auth_and_shape(database,base,stack,record,admin_token,tokens[only_aal1['id']],content_token,tokens[first['studentId']],tokens[first['teacherId']],tokens[next(actor['id'] for actor in roles['accounts'] if actor['role']=='school_admin' and actor['school']==first['schoolLabel'])],scope(primary))
     record.check('real MFA roles admitted while missing/forged/AAL1/learner/teacher identities, invalid first-pilot envelopes and direct authenticated RPC are refused')
     proof['stage']='readiness-and-freshness';record.save();proof['readinessBarriers']=readiness_barriers(database,base,stack,record,admin_token,primary)
     proof['staleAndBusy']=stale_and_busy(database,base,stack,record,admin_token,primary);proof['rosterPhantom']=roster_phantom(database,base,stack,record,admin_token,primary,roles,tokens)
     proof['eligibility']=eligibility(database,base,stack,record,admin_token,first,primary)
     record.check('published programme/subject/unit and effective dates, original content gates, relevant roster freshness, first-ever history and NOWAIT protections refuse before mutation')
     proof['stage']='sealed-and-deferred';record.save();proof['ownTransactionFirewall']=own_transaction_firewall(database,base,stack,record,admin_token,primary,control['studentId'],secondary)
     proof['deferredFailure']=deferred_failure(database,base,stack,record,admin_token,primary);proof['naturalExpiry']=natural_expiry(database,base,stack,record,admin_token,primary)
     record.check('sealed same-transaction writes and real deferred provider failure or natural MFA expiry roll back complete activation and receipt')
     proof['stage']='durable-race-and-recovery';record.save();request,result,proof['activationRace']=activation_race(database,base,stack,record,admin_token,primary)
     admin_token,proof['recovery']=recovery(database,base,stack,record,admin,admin_token,content_token,request,result,out,tokens,admin_factor)
     record.check('actual competing HTTP first-pilot activation has one durable winner, exact claim/receipt attribution and actor-bound token-free new-session recovery')
     proof['stage']='disjoint-save-and-existing-smoke';record.save();proof['heldActivationAndBSave']=held_activation_and_b_save(database,base,stack,record,admin_token,secondary,worker)
     require(core.unchanged_learning(database,[first['studentId'],other['studentId']])==original,'first_activation_changed_two_school_original_learning')
     require({k:v for k,v in cap.h.read_snapshot(database,worker_token,worker_context).items() if k!='public.learning_response_drafts'}=={k:v for k,v in original_worker.items() if k!='public.learning_response_drafts'},'first_activation_changed_B_worker_history_beyond_save')
     before_old_replay=protected(database);old_replay=record.http(base,stack,admin_token,'commit',old_request,label='pre-additive-existing-service-receipt-replay')
     require(old_replay['idempotent'] and old_replay['receipt']==old_result['receipt'] and protected(database)==before_old_replay,'first_activation_changed_pre_additive_receipt_recovery')
     _,_,smoke=existing_pair(database,base,stack,record,admin_token,first,old_target,core.scope(first,old_target),label='postAdditiveOldServiceControl');proof['existingReplacementRollbackSmoke']={'retainedMappingPair':smoke,'preAdditiveReceiptReplayExact':True}
     require(core.unchanged_learning(database,[first['studentId'],other['studentId']])==original,'first_activation_dispatch_changed_original_replace_history')
     record.check('second first-pilot activation permits disjoint native B save and preserves two-school original history; existing explicit-mapping forward/rollback still works')
     latest_b=cap.h.read_snapshot(database,worker_token,worker_context)
     proof['firstNativeDelivery']=first_native_delivery(database,base,stack,record,admin_token,primary,tokens,request,result,[first['studentId'],other['studentId']])
     require(cap.h.read_snapshot(database,worker_token,worker_context)==latest_b,'first_activation_new_diagnostic_changed_latest_B_work');proof['firstNativeDelivery']['latestUnrelatedBWorkExact']=True
     record.check('prepared learner completes one real first Diagnostic and resolves its native baseline without compatibility grants while original saved results and activation receipt remain exact')
     require(catalogue(database)==expected_catalogue,'first_activation_catalogue_drift_before_logout')
     proof['mandatoryCatalogue']=cap.q.catalogue_assertions(database);record.save()
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'first_activation_logout_failed')
    with database.connect() as c:
     for table in('auth.sessions','private.ct_learner_row_attestations','private.ct_footprint_permits','private.ct_footprint_mapping_links','private.curriculum_transition_scopes'):require(c.execute('SELECT count(*) FROM '+table).fetchone()==(0,),'first_activation_transient_rows_survived:'+table)
    require(catalogue(database)==expected_catalogue,'first_activation_final_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'first_activation_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'first_activation_owned_network_survived')
  require(not scratch.exists(),'first_activation_bundle_survived');require(proof['runnerSources']==hashes(),'first_activation_sources_changed_during_execution');require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==value for name,value in proof['functionSources']['inputs'].items()),'first_activation_edge_sources_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True,stage='complete')
  record.check('catalogue, mandatory guards and frozen sources remain exact; owned sessions, transient journals, containers, network and bundles are removed')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local first-activation qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();record.save()
 raise SystemExit(0 if proof['passed'] else 1)

if __name__=='__main__':main()
