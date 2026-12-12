#!/usr/bin/env python3
"""Same-release pilot→production qualification on one fixed owned provider.

No DSN/hosted target, arbitrary release, scale or credentials accepted. Old
runners/evidence remain immutable. Original source constraints, guards and Auth
stay enabled. Root alone executes providers after source freeze.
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

ROOT=Path(__file__).resolve().parents[1]
SELF='tests/curriculum-promotion-integration.py'
PROPOSAL='supabase/proposals/curriculum-transition/promotion.sql'
TEMPLATE='supabase/proposals/curriculum-transition/promotion.template.sql'
BUILDER='scripts/build-curriculum-promotion.py'
FIRST='tests/curriculum-first-activation-integration.py'
spec=importlib.util.spec_from_file_location('frozen_first_activation_promotion_helpers',ROOT/FIRST)
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
cc,cap,core,require,g,compat,reversal,work,api=f.cc,f.cap,f.core,f.require,f.g,f.compat,f.reversal,f.work,f.api
from programme_fresh_target import create_fresh_target
BASELINE=Path('/workspace/work/sprint-18/promotion/evidence/manifests/96a1de79dff680a7f1a307675e690dc511b4b9a9fcd207db1d07a252c592af20.json')
BASELINE_SHA='96a1de79dff680a7f1a307675e690dc511b4b9a9fcd207db1d07a252c592af20'
PRIOR='docs/evidence/sprint-18-first-activation-provider-20261212.json'
PRIOR_SHA='e4deb17954a5ffcc0f206d47d8970e86689c39120e9556dba20603cb3180ba00'
RPC='service_curriculum_promotion'
PATCHED=('private.guard_curriculum_transition_status()','private.ct_footprint_guard(text,text,jsonb,jsonb,text)','private.curriculum_transition_apply_state(jsonb)')
FILES=tuple(dict.fromkeys((*f.FILES,SELF,PROPOSAL,TEMPLATE,BUILDER,PRIOR)))
PINS={PROPOSAL:'eb1be16fd25a24e0b558a8df5ba2e3452773f314146997e51265188f78613a2e',
 TEMPLATE:'28885814c98f8709055531521926d992de48ab67e1c9bf4ffa1e953a63c75b2c',
 BUILDER:'932bad5881752c7f183c01ca8d300c86533f8d2fa0014bac6434a926ba16680d',
 'supabase/functions/_shared/curriculum-transition-handler.mjs':'5dad6c2386c858c9e89a5ace4afeda4f2a15b2dfb83dfcfb18f63dc147de5276',
 'web/curriculum-transition-model.mjs':'562b6939ce7bb0d1fb19bec32fab482df73927a83e870c44f563e72addd7557b'}
EXCLUDES=('private.actor_rate_buckets',*f.cap.h.INTERNAL) if hasattr(f.cap.h,'INTERNAL') else ('private.actor_rate_buckets',*g.INTERNAL,'private.ct_learner_row_attestations')

def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def digest(value):return f.digest(value)
def protected(database):return f.protected(database)
def catalogue(database):return f.catalogue(database)
def scope(context):return {'subjectProgramId':context['programme'],'fromReleaseId':context['release'],'toReleaseId':context['release'],'unitIds':[context['unit']],'direction':'promotion','targetStatus':'production','plannedGrants':[]}
def payload(common,observed):return {**common,'requestId':str(uuid4()),'reason':'Synthetic local same-release promotion only; no real SME or production acceptance. '+api.CANARY,'expectedStateSha256':observed['stateSha256']}
def sql_rpc(c,token,action,common):
 identity=compat.claims(token);c.execute('SET LOCAL ROLE service_role')
 return c.execute('SELECT public.'+RPC+'(%s,%s,%s,%s,%s::jsonb)',[identity['sub'],identity['session_id'],identity['aal'],action,Jsonb(common)]).fetchone()[0]

def reused():
 require(hashlib.sha256((ROOT/PRIOR).read_bytes()).hexdigest()==PRIOR_SHA,'promotion_prior_receipt_changed')
 value=json.loads((ROOT/PRIOR).read_text());require(value['passed'] and value['qualificationComplete'] and len(value['runnerSources'])==110,'promotion_prior_incomplete')
 changed={name for name,sha in value['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=sha}
 require(changed<={'supabase/functions/_shared/curriculum-transition-handler.mjs','web/curriculum-transition-model.mjs'},'promotion_unexpected_prior_source_delta:'+str(sorted(changed)))
 return {'path':PRIOR,'sha256':PRIOR_SHA,'priorGroups':len(value['checks']),'priorInputsExact':110-len(changed),'declaredApiModelChanges':sorted(changed),
  'scope':'Reuse unchanged first activation, native grading, original-history, guard and cleanup qualification. Promotion/private dispatch changes are fresh; no old counts or capacity observations are added.'}

class Record:
 def __init__(self,out,proof):self.out=out;self.proof=proof;self.lock=threading.Lock();self.database=None
 def save(self):
  with self.lock:
   temporary=self.out/'result.pending.json';temporary.write_text(json.dumps(self.proof,indent=2,default=str)+'\n');temporary.replace(self.out/'result.json')
 def exchange(self,base,stack,token,action,body,*,label):
  attempt={'label':label,'action':action,'outcome':'started','requestId':body.get('requestId'),'payloadSha256':digest(body)}
  with self.lock:self.proof['httpAttempts'].append(attempt)
  self.save();started=time.perf_counter()
  try:status,value=api.call(base,stack,token,action,body)
  except Exception as failed:
   attempt.update(outcome='exception',exceptionType=type(failed).__name__,wallMs=round((time.perf_counter()-started)*1000,3))
   if action=='commit' and self.database is not None:attempt['settlement']=f.settle(self.database,token,body)
   self.save();raise
  attempt.update(outcome='response',status=status,body=value,wallMs=round((time.perf_counter()-started)*1000,3));self.save();return status,value
 def http(self,base,stack,token,action,body,*,label,status=200,error=None):
  actual,value=self.exchange(base,stack,token,action,body,label=label)
  require(actual==status,'promotion_unexpected_http:'+label+':'+str(actual)+':'+str(value.get('error')))
  if error is not None:require(value=={'error':error},'promotion_unsafe_or_unexpected_error:'+label)
  else:require(value.get('version')==core.VERSION and value.get('action')==action,'promotion_http_contract:'+label)
  return value
 def ready(self,base,stack,token,common,*,label,expected=True):
  value=self.http(base,stack,token,'preview',common,label=label);core.require_ready(value,expected);return value
 def check(self,name):self.proof['checks'].append({'name':name,'passed':True});self.save();print('PASS '+name,flush=True)

def rows(c,table,predicate,parameters):
 return [row[0] for row in c.execute(sql.SQL('SELECT to_jsonb(r) FROM {} r WHERE '+predicate+' ORDER BY to_jsonb(r)::text COLLATE "C"').format(sql.Identifier(*table.split('.'))),parameters)]
def graph(database,context):
 release=context['release'];value={}
 with database.connect() as c:
  value['release']=rows(c,'public.curriculum_releases','id=%s',[release]);value['blueprints']=rows(c,'public.assessment_blueprints','curriculum_release_id=%s',[release]);bp=[x['id'] for x in value['blueprints']];pools=list({x['assessment_pool_id'] for x in value['blueprints']})
  for table,key,ids in[('public.assessment_blueprint_items','assessment_blueprint_id',bp),('public.assessment_pools','id',pools),('public.assessment_pool_items','pool_id',pools),('public.assessment_forms','pool_id',pools),('public.assessment_policy_bindings','curriculum_release_id',[release]),('public.learning_model_runtime_bindings','curriculum_release_id',[release])]:value[table]=rows(c,table,key+'=ANY(%s::uuid[])',[ids])
  forms=[x['id'] for x in value['public.assessment_forms']];bindings=[x['id'] for x in value['public.assessment_policy_bindings']]
  value['public.assessment_form_items']=rows(c,'public.assessment_form_items','form_id=ANY(%s::uuid[])',[forms]);value['private.mastery_form_selection_bindings']=rows(c,'private.mastery_form_selection_bindings','assessment_policy_binding_id=ANY(%s::uuid[])',[bindings])
  value['claims']=rows(c,'private.active_curriculum_release_units','curriculum_release_id=%s',[release])
 return value

def assert_graph(before,after,*,promoted):
 require({k:v for k,v in before.items() if k not in('release','blueprints')}=={k:v for k,v in after.items() if k not in('release','blueprints')},'promotion_changed_pool_form_policy_runtime_or_claim_graph')
 require(len(before['release'])==len(after['release'])==1,'promotion_release_count_changed')
 old,new=before['release'][0],after['release'][0]
 require({k:v for k,v in old.items() if k not in('status','updated_at')}=={k:v for k,v in new.items() if k not in('status','updated_at')},'promotion_changed_release_identity_dates_or_activation_stamps')
 require(old['status']=='pilot' and new['status']==('production' if promoted else 'pilot'),'promotion_release_status_wrong')
 require(len(before['blueprints'])==len(after['blueprints']),'promotion_blueprint_set_changed')
 a={x['id']:x for x in before['blueprints']};b={x['id']:x for x in after['blueprints']};require(set(a)==set(b),'promotion_blueprint_ids_changed')
 for identity,old in a.items():
  new=b[identity];require({k:v for k,v in old.items() if k!='status'}=={k:v for k,v in new.items() if k!='status'},'promotion_changed_blueprint_snapshot_or_publication_metadata')
  require(new['status']==('production' if promoted and old['status']=='pilot' else old['status']),'promotion_blueprint_status_wrong')

def preserved_except_metadata(database):
 return work.app_hash(database,exclude=(*EXCLUDES,'public.curriculum_releases','public.assessment_blueprints','private.active_curriculum_release_units','private.curriculum_transition_receipts','private.curriculum_transition_participants','private.curriculum_transition_scopes'))

def installation(database):
 old_rows=g.old_rows_snapshot(database);before=f.exact_old_rows(database,old_rows)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');old={str(r[0]):r[1] for r in c.execute("SELECT p.oid,to_jsonb(p) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN('public','private') AND p.prokind='f'")};expected={str(c.execute('SELECT %s::regprocedure::oid',[identity]).fetchone()[0]) for identity in PATCHED}
  bindings=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();entries=cc.qc.metadata(c,[row[0] for row in bindings]);tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/PROPOSAL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
 require(f.exact_old_rows(database,old_rows)==before,'promotion_install_changed_old_rows')
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');new={str(r[0]):r[1] for r in c.execute("SELECT p.oid,to_jsonb(p) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN('public','private') AND p.prokind='f'")};actual={oid for oid,definition in old.items() if new.get(oid)!=definition}
  require(actual==expected,'promotion_unexpected_existing_function_delta:'+str(actual));require(len(bindings)==78 and c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings and cc.qc.metadata(c,[row[0] for row in bindings])==entries,'promotion_native_entry_metadata_changed')
  require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'promotion_changed105_table_catalogue')
 installed=catalogue(database)
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/PROPOSAL).read_text())
 require(catalogue(database)==installed and f.exact_old_rows(database,old_rows)==before,'promotion_repeated_install_changed_rows_or_catalogue')
 drift=[]
 for kind,target in[('source','public.service_curriculum_promotion(uuid,uuid,text,text,jsonb)'),('acl','public.service_curriculum_promotion(uuid,uuid,text,text,jsonb)'),('runtimePrerequisite','private.curriculum_transition_preview_state(jsonb,jsonb)')]:
  error=None
  with database.connect() as c:
   g.begin(c)
   try:
    c.execute('SET LOCAL search_path=pg_catalog')
    if kind=='acl':c.execute('REVOKE EXECUTE ON FUNCTION public.service_curriculum_promotion(uuid,uuid,text,text,jsonb) FROM service_role')
    else:
     definition,body=c.execute('SELECT pg_get_functiondef(p.oid),p.prosrc FROM pg_proc p WHERE p.oid=%s::regprocedure',[target]).fetchone();require(definition.count(body)==1,'promotion_fixture_definition_shape');c.execute(definition.replace(body,body+'\n-- controlled promotion fixture drift\n',1))
    try:c.execute((ROOT/PROPOSAL).read_text())
    except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
   finally:c.execute('ROLLBACK')
  require(error is not None and error['message']==('curriculum_promotion_target_metadata_drift' if kind=='acl' else 'curriculum_promotion_target_source_drift'),'promotion_installer_drift_not_refused:'+str(error))
  require(catalogue(database)==installed and f.exact_old_rows(database,old_rows)==before,'promotion_installer_fault_not_restored');drift.append({'case':kind,'error':error,'controlledAlterationAndInstallRolledBack':True})
 return {'allOldRowsExactIncludingDigestVersion':True,'all78NativeEntriesExact':True,'all105ProtectedTableCataloguesExact':True,'existingFunctionBodyChanges':list(PATCHED),'secondInstallIdempotent':True,'controlledInstallerDriftRefusals':drift,'proposalSha256':hashlib.sha256((ROOT/PROPOSAL).read_bytes()).hexdigest()}

def native(record,base,stack,token,route,body,*,label):
 item={'label':label,'route':route,'outcome':'started','payloadSha256':digest(body)};record.proof.setdefault('nativeHttpAttempts',[]).append(item);record.save()
 try:status,value=cap.fixture.call(base,stack,token,route,body)
 except Exception as failed:item.update(outcome='exception',exceptionType=type(failed).__name__);record.save();raise
 item.update(outcome='response',status=status,body=value);record.save();require(status==200,'promotion_native_failed:'+label+':'+str(status)+':'+str(value.get('error')));return value

def setup_open_work(database,base,stack,record,tokens,contexts):
 workers=[];baselines={}
 for index,context in enumerate(contexts):
  token=tokens[context['studentId']];diagnostic=cap.fixture.complete_mode(base,stack,token,context,'diagnostic')['sessionId'];baselines[context['studentId']]=diagnostic
  session=cap.fixture.launch(base,stack,token,context,'practice')['session']['id'];question=cap.fixture.serve(base,stack,token,session);require(question['item']['type']=='typed_fields','promotion_fixture_expected_native_typed_practice')
  revision=question['draftRevision'];body={**cap.fixture.answer_payload(session,question,draft_revision=revision),'saveDraft':True};saved=native(record,base,stack,token,'submit-answer',body,label='pilot-practice-draft-'+str(index));require(saved.get('saved') is True and saved['draftRevision']==revision+1,'promotion_initial_practice_draft_not_saved')
  delivery=core.assign_custom_task(base,stack,tokens,context);text='Synthetic unfinished pilot text '+str(index)
  work_value=core.custom_call(base,stack,token,'student-work','save',reversal.selection(context),{'id':delivery,'expectedRevision':0,'content':{'kind':'text','text':text}})['work'];require(work_value['state']=='draft','promotion_writing_not_unfinished')
  workers.append({'context':context,'token':token,'session':session,'question':question,'draftRevision':saved['draftRevision'],'draftResponse':body['response'],'delivery':delivery,'writingRevision':work_value['revision'],'writingText':text})
  record.proof['openWorkSetup']={'preparedWorkers':len(workers),'actualNativePracticeSessions':len(workers),'actualTeacherTaskTextDrafts':len(workers)};record.save()
 return workers,baselines

def pending_lease(database,base,stack,tokens,context):
 delivery=core.assign_custom_task(base,stack,tokens,context,document=True);identity=compat.claims(tokens[context['studentId']]);request_id=str(uuid4())
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL ROLE service_role');returned=c.execute('SELECT public.service_teacher_task_student_work(%s,%s,%s,%s::jsonb,%s::jsonb)',[identity['sub'],identity['session_id'],'reserve_file',Jsonb(reversal.selection(context)),Jsonb({'id':delivery,'requestId':request_id,'sha256':'a'*64,'bytes':40,'format':'pdf'})]).fetchone()[0]
 with database.connect() as c:
  rows=c.execute('SELECT id::text,student_id::text,enrollment_id::text,request_id::text,file_sha256,file_bytes,format,status,upload_lease_until>clock_timestamp() FROM public.teacher_task_response_files WHERE delivery_id=%s',[delivery]).fetchall()
 require(len(rows)==1 and rows[0]==(returned['file']['id'],context['studentId'],context['enrollment'],request_id,'a'*64,40,'pdf','pending',True),'promotion_controlled_pending_file_lease_owner_or_metadata_wrong')
 return {'deliveryId':delivery,'fileId':rows[0][0],'realServiceRoleRpcWithActualStudentAuthClaims':True,'pendingLeaseLiveAtCreation':True,'ownershipRequestHashSizeAndFormatExact':True,'scopeCount':{'documentDeliveries':1,'schools':1},'fileUploaded':False,'signedUploadCredentialsRecorded':False,'scope':'One school document reservation through normal reserve_file SQL; no upload/media or binary storage qualification.'}

def work_rows(database,workers):
 with database.connect() as c:
  deliveries=[x['delivery'] for x in workers];students=[x['context']['studentId'] for x in workers]
  result={table:rows(c,table,'delivery_id=ANY(%s::uuid[])',[deliveries]) for table in('public.teacher_task_student_work','public.teacher_task_submissions','public.teacher_task_delivery_recipients','public.teacher_task_response_files')}
  result.update({str(index):{name:value for name,value in cap.h.read_snapshot(database,worker['token'],worker['context']).items() if name not in('private.curriculum_transition_receipts','private.curriculum_transition_participants')} for index,worker in enumerate(workers)})
  result['headers']=rows(c,'public.teacher_task_deliveries','id=ANY(%s::uuid[])',[deliveries])
 return result

def check_baselines(database,context,contexts,baselines):
 with database.connect() as c:
  for current in contexts:
   resolved=c.execute('SELECT private.scoped_chapter_baseline(%s,%s,%s,%s)::text',[current['studentId'],context['release'],current['unit'],current['enrollment']]).fetchone()[0];require(resolved==baselines[current['studentId']],'promotion_retested_or_remapped_starting_result')
  require(c.execute('SELECT count(*) FROM private.baseline_compatibility_mappings WHERE target_release_id=%s',[context['release']]).fetchone()==(0,),'promotion_invented_compatibility_mapping')

def receipt(database,record,result,request,admin,context,contexts,baselines,observed):
 value=result['receipt'];require(not result['idempotent'] and value['beforeStateSha256']==request['expectedStateSha256'] and value['counts']==observed['counts'],'promotion_receipt_not_new_or_wrong_counts')
 require(value['scope']['fromReleaseId']==value['scope']['toReleaseId']==context['release'] and value['scope']['direction']=='promotion','promotion_receipt_scope_changed')
 with database.connect() as c:
  durable=c.execute('SELECT actor_id::text,actor_session_id::text,request_id::text,digest_version FROM private.curriculum_transition_receipts WHERE id=%s',[value['id']]).fetchone();expected=(compat.claims(admin)['sub'],compat.claims(admin)['session_id'],request['requestId'],'scoped-v2');require(durable==expected,'promotion_receipt_not_durable_actor_bound')
  participants=c.execute('SELECT student_id::text,enrollment_id::text,unit_id::text,source_session_id::text,mapping_id::text FROM private.curriculum_transition_participants WHERE receipt_id=%s',[value['id']]).fetchall()
 expected_people={(x['studentId'],x['enrollment'],x['unit'],baselines[x['studentId']],None) for x in contexts};require(set(participants)==expected_people and len(participants)==len(expected_people),'promotion_participant_native_source_ownership_wrong')
 check_baselines(database,context,contexts,baselines)
 return {'durable':True,'participants':len(participants),'schools':2,'originalNativeSourceBaselinesExact':True,'mappingRowsCreated':0,'activationStampRewritten':False}

def gate_and_freshness(database,base,stack,record,admin,context):
 common=scope(context);blocked=record.ready(base,stack,admin,common,label='missing-SME-preview',expected=False);require('activation_gates_incomplete' in blocked['blockingReasons'],'promotion_missing_SME_not_reported')
 require(blocked['counts']['unfinishedWork']>0,'promotion_native_open_work_not_counted')
 before=protected(database);record.http(base,stack,admin,'commit',payload(common,blocked),label='missing-SME-blocked',status=409,error='curriculum_transition_blocked');require(protected(database)==before,'promotion_missing_SME_mutated_rows')
 with database.connect() as c,c.transaction():
  require(c.execute("SELECT count(*) FROM public.curriculum_release_gate_checks WHERE curriculum_release_id=%s AND gate_code='external_sme_approved'",[context['release']]).fetchone()==(0,),'promotion_fixture_expected_missing_SME_gate_row')
  evidence={'synthetic':True,'purpose':'owned local promotion qualification only; no real SME, human or curriculum acceptance'}
  notes='Synthetic local SME gate input only; no real human or curriculum acceptance.'
  core.insert_fixture_row(c,'curriculum_release_gate_checks',curriculum_release_id=context['release'],gate_code='external_sme_approved',status='passed',evidence=evidence,notes=notes,checked_at=datetime.now(timezone.utc))
  installed=c.execute("SELECT status,evidence,notes FROM public.curriculum_release_gate_checks WHERE curriculum_release_id=%s AND gate_code='external_sme_approved'",[context['release']]).fetchall()
  require(installed==[('passed',evidence,notes)],'promotion_synthetic_SME_gate_not_exactly_one_passed_row')
 ready=record.ready(base,stack,admin,common,label='SME-ready-with-live-learning-writing-and-lease');require(ready['counts']['activeContexts']==2 and ready['counts']['historicalLearners']==2 and ready['counts']['plannedGrants']==0 and ready['counts']['unfinishedWork']>0,'promotion_open_work_or_population_count_wrong')
 previous=payload(common,ready)
 with database.connect() as c,c.transaction():c.execute("UPDATE public.curriculum_release_gate_checks SET status='failed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[context['release']])
 before=protected(database);record.http(base,stack,admin,'commit',previous,label='relevant-gate-stale',status=409,error='curriculum_transition_stale');require(protected(database)==before,'promotion_gate_stale_mutated_rows')
 blocked=record.ready(base,stack,admin,common,label='content-gate-failed-preview',expected=False);record.http(base,stack,admin,'commit',payload(common,blocked),label='content-gate-blocked',status=409,error='curriculum_transition_blocked');require(protected(database)==before,'promotion_failed_content_gate_mutated_rows')
 with database.connect() as c,c.transaction():c.execute("UPDATE public.curriculum_release_gate_checks SET status='passed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[context['release']])
 ready=record.ready(base,stack,admin,common,label='after-normal-gate-restore');before=protected(database)
 with database.connect() as holder:
  g.begin(holder)
  try:holder.execute('SELECT private.ct_gate_programme(%s,false)',[context['programme']]);record.http(base,stack,admin,'commit',payload(common,ready),label='programme-gate-busy',status=503,error='curriculum_transition_busy')
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'promotion_busy_mutated_rows')
 with database.connect() as holder:
  g.begin(holder)
  try:
   holder.execute("SELECT id FROM public.assessment_blueprints WHERE curriculum_release_id=%s AND purpose='practice' FOR UPDATE",[context['release']])
   record.http(base,stack,admin,'commit',payload(common,ready),label='blueprint-row-preflight-busy',status=503,error='curriculum_transition_busy')
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'promotion_blueprint_row_busy_mutated_rows')
 return {'syntheticSMEGateRequired':True,'actualMissingGateRefusedBeforeSyntheticFixtureInsert':True,'exactlyOnePassedSMEFixtureRowReadBack':True,'originalContentGateRequired':True,'readyDespiteCountedOpenLearningWritingAndLease':True,'relevantGateStaleBeforeDml':True,'normalProgrammeBusyRefusal':True,'newBlueprintNowaitPreflightBusy503':True,'gateFixtureUpdatedAtMayAdvance':True}

def authority(database,base,stack,record,admin,aal1,content,contexts,tokens):
 common=scope(contexts[0]);before=protected(database)
 for label,token,status,error in [('missing',None,401,'curriculum_transition_unauthorized'),('badSignature','invalid.jwt.signature',401,'curriculum_transition_unauthorized'),('AAL1',aal1,403,'curriculum_transition_mfa_required'),('learner',tokens[contexts[0]['studentId']],403,'curriculum_transition_forbidden'),('teacher',tokens[contexts[0]['teacherId']],403,'curriculum_transition_forbidden')]:record.http(base,stack,token,'preview',common,label='authority-'+label,status=status,error=error)
 for index,value in enumerate([{**common,'fromReleaseId':None},{**common,'fromReleaseId':str(uuid4())},{**common,'targetStatus':'pilot'},{**common,'plannedGrants':[{}]},{**common,'unitIds':common['unitIds']*2},{**common,'rpc':RPC}]):record.http(base,stack,admin,'preview',value,label='shape-'+str(index),status=400,error='curriculum_transition_request_invalid')
 identity=compat.claims(admin);request={'p_actor_id':identity['sub'],'p_auth_session_id':identity['session_id'],'p_aal':'aal2','p_action':'preview','p_payload':common};status,value=core.request(stack['rest'],'POST','/rpc/'+RPC,request,token=admin)
 record.proof['directAuthenticatedRpc']={'status':status,'body':value};record.save();require(status in(401,403,404),'promotion_direct_authenticated_service_executed')
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role');error=core.sql_error(lambda:c.execute('SELECT public.'+RPC+'(%s,%s,%s,%s,%s::jsonb)',[identity['sub'],compat.claims(content)['session_id'],'aal2','preview',Jsonb(common)]).fetchone())
  finally:c.execute('ROLLBACK')
 require(error.get('error')=='curriculum_transition_forbidden','promotion_mismatched_actor_session_admitted');require(protected(database)==before,'promotion_authority_denial_changed_rows')
 record.http(base,stack,content,'preview',common,label='valid-content-admin-preview')
 return {'realMfaAdminAndContentAdmin':True,'directAuthenticatedRpcDenied':True,'actorSessionMismatchDenied':error,'invalidSourceStatusPlanAndIdentityFieldsRejected':True,'allApplicationRowsUnchanged':True}

def own_transaction_seal(database,base,stack,record,admin,context,foreign_student):
 common=scope(context);results=[]
 for immediate in(False,True):
  observed=record.ready(base,stack,admin,common,label='sealed-preview-'+str(immediate));request=payload(common,observed);before=protected(database);returned=False;error=None
  with database.connect() as c:
   g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
   try:
    sql_rpc(c,admin,'commit',request);returned=True;c.execute('RESET ROLE')
    if immediate:c.execute('SET CONSTRAINTS ALL IMMEDIATE')
    c.execute('UPDATE public.profiles SET display_name=display_name WHERE id=%s',[foreign_student]);c.execute('COMMIT')
   except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
   finally:c.execute('ROLLBACK')
  results.append({'rpcReturned':returned,'setConstraintsImmediateAfterRpc':immediate,'error':error});record.proof['sameTransactionSeal']=results;record.save()
  require(returned and error is not None and error['message']=='curriculum_transition_footprint_forbidden' and protected(database)==before,'promotion_sealed_transaction_not_rolled_back:'+str(error))
 return {'cases':results,'completeHeaderClaimReceiptAndHistoryRollback':True}

def deferred_checks(database,base,stack,record,admin,context,*,expiry):
 name='promotion_fixture_expiry' if expiry else 'promotion_fixture_deferred_failure';before_catalogue=catalogue(database);session=compat.claims(admin)['session_id']
 with database.connect() as c,c.transaction():
  original=c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()[0]
  body="IF NEW.operation->>'direction'='promotion' THEN "+('PERFORM pg_catalog.pg_sleep(9);' if expiry else "RAISE EXCEPTION 'promotion_fixture_private_failure';")+' END IF;RETURN NEW;'
  c.execute('CREATE FUNCTION private.'+name+"()RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $body$ BEGIN "+body+'END;$body$');c.execute('REVOKE ALL ON FUNCTION private.'+name+'() FROM PUBLIC,anon,authenticated,service_role')
  c.execute('CREATE CONSTRAINT TRIGGER '+('a_' if expiry else 'zzzzzzzz_')+name+' AFTER INSERT ON private.curriculum_transition_receipts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.'+name+'()')
  if expiry:c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '8 seconds' WHERE id=%s",[session])
 try:
  common=scope(context);observed=record.ready(base,stack,admin,common,label=name+'-preview');request=payload(common,observed);before=protected(database);wait=None
  if expiry:
   with ThreadPoolExecutor(max_workers=1) as pool:
    future=pool.submit(record.http,base,stack,admin,'commit',request,label=name+'-commit',status=403,error='curriculum_transition_forbidden');deadline=time.monotonic()+7
    with database.connect() as observer:
     while time.monotonic()<deadline:
      row=observer.execute("SELECT upper(btrim(a.query)) LIKE 'COMMIT%%',clock_timestamp()<s.not_after FROM pg_stat_activity a CROSS JOIN auth.sessions s WHERE a.pid<>pg_backend_pid() AND a.backend_type='client backend' AND a.wait_event='PgSleep' AND s.id=%s",[session]).fetchone()
      if row and row[0] and row[1]:wait={'queryIsCommit':True,'actorStillLiveWhenObserved':True};break
      time.sleep(.02)
    future.result(timeout=20)
   require(wait is not None,'promotion_expiry_wait_not_seen_at_live_commit')
  else:record.http(base,stack,admin,'commit',request,label=name+'-commit',status=503,error='curriculum_transition_service_unavailable')
  require(protected(database)==before,'promotion_deferred_failure_or_expiry_left_partial_rows')
  with database.connect() as c:require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',[compat.claims(admin)['sub'],request['requestId']]).fetchone()==(0,),'promotion_failed_receipt_persisted')
  return {'temporaryAdditionalDeferredTrigger':True,'naturalExpiry':expiry,'observedWait':wait,'httpStatus':403 if expiry else 503,'allProtectedRowsRolledBack':True,'receiptAbsent':True,'performanceSample':False,'originalGuardsDisabled':False}
 finally:
  with database.connect() as c,c.transaction():
   if expiry:c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s',[original,session])
   c.execute('DROP TRIGGER '+('a_' if expiry else 'zzzzzzzz_')+name+' ON private.curriculum_transition_receipts');c.execute('DROP FUNCTION private.'+name+'()')
  require(catalogue(database)==before_catalogue,'promotion_deferred_fixture_catalogue_drift')

def promotion_race(database,base,stack,record,admin,context,contexts,baselines,workers,foreign):
 common=scope(context);observed=record.ready(base,stack,admin,common,label='promotion-race-preview');requests=[payload(common,observed),payload(common,observed)]
 before=graph(database,context);outside=graph(database,foreign);work_before=work_rows(database,workers);preserved=preserved_except_metadata(database)
 with ThreadPoolExecutor(max_workers=2) as pool:
  futures=[pool.submit(record.exchange,base,stack,admin,'commit',request,label='promotion-race-'+str(index)) for index,request in enumerate(requests)];responses=[future.result(timeout=45) for future in futures]
 winners=[(index,response[1]) for index,response in enumerate(responses) if response[0]==200];losers=[response for response in responses if response[0]!=200]
 require(len(winners)==len(losers)==1,'promotion_race_not_one_winner');require(losers[0] in[(503,{'error':'curriculum_transition_busy'}),(409,{'error':'curriculum_transition_stale'}),(409,{'error':'curriculum_transition_blocked'})],'promotion_race_unsafe_loser')
 index,result=winners[0];request=requests[index];after=graph(database,context);assert_graph(before,after,promoted=True)
 require(graph(database,foreign)==outside and work_rows(database,workers)==work_before and preserved_except_metadata(database)==preserved,'promotion_mutated_old_work_history_or_foreign_programme')
 readback=receipt(database,record,result,request,admin,context,contexts,baselines,observed)
 with database.connect() as c:require(c.execute("SELECT count(*) FROM private.curriculum_transition_receipts WHERE operation->>'direction'='promotion' AND operation->>'subjectProgramId'=%s",[context['programme']]).fetchone()==(1,),'promotion_race_duplicate_receipt')
 replay=record.http(base,stack,admin,'commit',request,label='exact-promotion-replay');require(replay['idempotent'] and replay['receipt']==result['receipt'],'promotion_replay_changed_receipt')
 before_replay=protected(database);record.http(base,stack,admin,'commit',{**request,'reason':request['reason']+' changed'},label='promotion-request-conflict',status=409,error='curriculum_transition_idempotency_conflict');require(protected(database)==before_replay,'promotion_conflict_mutated_rows')
 return request,result,{'oneDurableHttpWinner':True,'loserStatus':losers[0][0],'allBlueprintHeadersDifferOnlyByStatus':True,'activationStampsPublicationMetadataAndClaimSetExact':True,'oldPolicyPoolFormBindingGraphExact':True,'allOpenPracticeWritingAndLeaseRowsExact':True,'allOtherPublicPrivateRowsExactOutsideDeclaredAuditMetadata':True,'foreignProgrammeGraphExact':True,'receipt':readback,'existingBlueprintIds':[row['id'] for row in before['blueprints']]}

def closed_results(database,session_ids):
 with database.connect() as c:
  return {'sessions':rows(c,'public.learning_sessions','id=ANY(%s::uuid[])',[session_ids]),
   'items':rows(c,'public.learning_session_items','session_id=ANY(%s::uuid[])',[session_ids]),
   'answers':rows(c,'public.attempts','learning_session_id=ANY(%s::uuid[])',[session_ids])}

def custom(record,base,stack,token,context,delivery,revision,text,*,label):
 route='manage-teacher-task-student-work';body={'action':'save','context':reversal.selection(context),'payload':{'id':delivery,'expectedRevision':revision,'content':{'kind':'text','text':text}}}
 item={'route':route,'label':label,'outcome':'started'};record.proof.setdefault('nativeHttpAttempts',[]).append(item);record.save();status,value=core.api(base,stack,token,route,body);item.update(outcome='response',status=status,body=value);record.save();require(status==200,'promotion_old_writing_cannot_save:'+str(status)+':'+str(value.get('error')));return value['work']

def continuation(database,base,stack,record,context,contexts,tokens,roles,workers,baselines,old_sessions):
 originals=closed_results(database,old_sessions);policy_before=graph(database,context);proof={'oldSessions':[]};record.proof['continuation']=proof;record.save()
 for index,worker in enumerate(workers):
  current=worker['context'];token=worker['token'];resumed=native(record,base,stack,token,'start-learning-session',{**cap.fixture.selection(current),'mode':'practice'},label='old-practice-resume-'+str(index));require(resumed.get('resumed') is True and resumed['session']['id']==worker['session'],'promotion_replaced_old_active_session')
  question=native(record,base,stack,token,'get-session-item',{'sessionId':worker['session']},label='old-practice-serve-'+str(index));require(question['sessionItemId']==worker['question']['sessionItemId'] and question['draftRevision']==worker['draftRevision'],'promotion_lost_old_pending_item_or_draft')
  body={**cap.fixture.answer_payload(worker['session'],question,draft_revision=question['draftRevision']),'saveDraft':True};draft=native(record,base,stack,token,'submit-answer',body,label='old-practice-save-'+str(index));require(draft.get('saved') is True and draft['draftRevision']==worker['draftRevision']+1,'promotion_old_draft_cannot_advance')
  answer=cap.fixture.answer_payload(worker['session'],question,draft_revision=draft['draftRevision']);answered=native(record,base,stack,token,'submit-answer',answer,label='old-practice-answer-'+str(index));require(answered.get('attemptId'),'promotion_old_practice_cannot_answer')
  text=worker['writingText']+' after promotion';saved=custom(record,base,stack,token,current,worker['delivery'],worker['writingRevision'],text,label='old-writing-save-'+str(index));require(saved['state']=='draft' and saved['revision']==worker['writingRevision']+1 and saved['content']=={'kind':'text','text':text},'promotion_old_writing_changed_identity_or_state')
  with database.connect() as c:
   stored=c.execute('SELECT student_id::text,state,revision,content FROM public.teacher_task_student_work WHERE delivery_id=%s AND enrollment_id=%s',[worker['delivery'],current['enrollment']]).fetchone();require(stored==(current['studentId'],'draft',worker['writingRevision']+1,{'kind':'text','text':text}),'promotion_writing_owner_payload_wrong')
   require(c.execute('SELECT count(*) FROM public.teacher_task_submissions WHERE delivery_id=%s',[worker['delivery']]).fetchone()==(0,),'promotion_writing_save_submitted_work')
   session=c.execute('SELECT curriculum_release_id::text,assessment_blueprint_id::text,assessment_policy_binding_id::text FROM public.learning_sessions WHERE id=%s',[worker['session']]).fetchone()
   old_binding=[row for row in policy_before['public.assessment_policy_bindings'] if row['id']==session[2]];require(session[0]==context['release'] and len(old_binding)==1 and old_binding[0]['assessment_blueprint_id']==session[1],'promotion_old_session_policy_binding_replaced')
  proof['oldSessions'].append({'sameSessionAndPendingItem':True,'oldDraftAdvanced':True,'nativeAnswerAccepted':True,'samePolicyBindingAndBlueprint':True,'unfinishedWritingSameCompositeOwnerAndDraftState':True,'writingRevisionAdvanced':True});record.save()
 check_baselines(database,context,contexts,baselines);require(closed_results(database,old_sessions)==originals,'promotion_continuation_rewrote_original_closed_results')
 # A normal newly enrolled student supplies a genuinely fresh production launch.
 actor,fresh=core.add_fresh_learner(database,roles,context);token=reversal.signin(stack,actor);tokens[actor['id']]=token
 started=native(record,base,stack,token,'start-learning-session',{**cap.fixture.selection(fresh),'mode':'diagnostic'},label='fresh-production-diagnostic-launch');new_session=started['session']['id'];question=native(record,base,stack,token,'get-session-item',{'sessionId':new_session},label='fresh-production-diagnostic-serve')
 with database.connect() as c:
  live=c.execute('SELECT curriculum_release_id::text,assessment_blueprint_id::text,assessment_policy_binding_id IS NOT NULL,status FROM public.learning_sessions WHERE id=%s',[new_session]).fetchone();require(live[0]==context['release'] and live[1] in{row['id'] for row in policy_before['blueprints'] if row['purpose']=='diagnostic'} and live[2] and live[3]=='active','promotion_fresh_production_launch_not_same_existing_blueprint')
 policy_after=graph(database,context);require(policy_after==policy_before,'promotion_continuation_or_new_launch_changed_existing_policy_pool_form_or_header_graph');require(closed_results(database,old_sessions)==originals,'promotion_fresh_launch_rewrote_original_closed_results')
 proof.update(freshPostProductionLaunchAndServe=True,freshLaunchUsesSamePromotedBlueprintId=True,allExistingPolicySnapshotsAndPublishedMetadataExact=True,originalStartingResultsStillNative=True,noRetestOrRemapping=True,
  originalClosedSessionsPreserved=len(originals['sessions']),scope='Two existing Practice sessions resume/save/answer and native text drafts save. One new Diagnostic launch+serve only; new authorized answer/draft/session rows are separated from promotion-time preservation. No full mode/format or capacity journey.')
 record.save();return proof

def recover(database,base,stack,record,admin_account,admin,factor,content,request,result,tokens,out):
 identity=compat.claims(admin);project=hashlib.sha256(('haiedu-curriculum-transition-project-v1\n'+base).encode()).hexdigest();packet={'version':'curriculum-transition-recovery-v1','actorId':identity['sub'],'projectId':project,'payload':request};text=json.dumps(packet,separators=(',',':'))
 require(all(token not in text for token in tokens.values()),'promotion_packet_contains_auth_material');path=out/'promotion-recovery.json';path.write_text(text+'\n')
 script="import {parseRecovery,serializePacket} from './web/curriculum-transition-model.mjs';let s='';for await(const c of process.stdin)s+=c;const v=JSON.parse(s),p=parseRecovery(v.text,{actorId:v.actorId,projectId:v.projectId});if(serializePacket(p)!==v.text)throw Error('packet_drift');"
 subprocess.run(['node','--input-type=module','-e',script],input=json.dumps({'text':text,'actorId':identity['sub'],'projectId':project}),text=True,cwd=ROOT,check=True)
 status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=admin);require(status in(200,204),'promotion_old_admin_logout_failed')
 status,value=record.exchange(base,stack,admin,'commit',request,label='revoked-promotion-replay');require(status in(401,403) and value.get('error') in('curriculum_transition_unauthorized','curriculum_transition_forbidden'),'promotion_revoked_actor_recovered')
 elevated,_=f.auth_fixture.elevate_full(database,admin_account,f.auth_fixture.signin_full(stack,admin_account),factor);new=elevated['access_token'];tokens[admin_account['id']]=new;require(compat.claims(new)['session_id']!=identity['session_id'],'promotion_recovery_not_new_session')
 before=protected(database);replayed=record.http(base,stack,new,'commit',request,label='same-actor-new-MFA-promotion-recovery');require(replayed['idempotent'] and replayed['receipt']==result['receipt'] and protected(database)==before,'promotion_new_session_recovery_changed_receipt_or_rows')
 record.http(base,stack,content,'commit',request,label='different-MFA-actor-no-receipt',status=409,error='curriculum_transition_stale');require(protected(database)==before,'promotion_different_actor_recovery_mutated_rows')
 return new,{'tokenFreePacket':path.name,'packetSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'currentParserAccepted':True,'sameActorNewMfaSessionExactReceipt':True,'revokedOrDifferentActorDenied':True,'allProtectedRowsUnchanged':True}

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args();os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir()
 run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip();proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'startedAt':datetime.now(timezone.utc).isoformat(),'passed':False,'qualificationComplete':False,'checks':[],'httpAttempts':[],
  'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
  'scope':'Fixed owned real Auth/Edge/PostgREST same-release promotion, existing-work continuation and one fresh production launch. Fictional SME gate input is not human/content/production acceptance. No load or mode/format sweep.',
  'controlledSchedules':'Additional deferred failure/expiry triggers and held open transactions are functional probes, not latency/SLO samples.'}
 record=Record(out,proof);record.save()
 try:
  require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'promotion_baseline_manifest_changed');require(PINS,'promotion_driver_not_frozen');proof['runnerSources']=hashes();require(all(proof['runnerSources'][name]==sha for name,sha in PINS.items()),'promotion_source_pin_changed');proof['sourcePins']=PINS;proof['reusedEvidence']=reused();g.archive_sources(out,proof['runnerSources']);record.save();plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-promotion-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True);functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({name:sha for row in functions for name,sha in row['inputs'].items()}.items()))};record.save()
   with core.owned_database(plan,private,staging_gateway=True) as database:
    record.database=database;stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan);record.save()
    with database.connect() as c,c.transaction():
     for name in core.preflight.CANDIDATES:c.execute((ROOT/name).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with cap.l.ordinary_native_seed() as seeded:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['unchangedNativeFixture']=seeded
    old_setup=core.seed_revision_contexts(database,roles);old_first,old_other=old_setup['contexts'];successor=core.create_successor(database,old_first);old_target=compat.target_context(old_first,successor)
    # The same unchanged helper adds the other school to B when its two normal
    # school inputs are reversed. No subject/course special case enters product.
    operated=core.seed_revision_contexts(database,{'accounts':roles['accounts'],'schools':list(reversed(roles['schools']))});context,other=operated['contexts'];contexts=[context,other]
    b_successor=create_fresh_target(database,context,number=3);b_target=compat.target_context(context,b_successor)
    admin=work.erasure.create_global_admin(database);content=compat.create_admin(database);aal1_actor=work.erasure.create_global_admin(database)
    for actor in(admin,content,aal1_actor):actor['school']=None;roles['accounts'].append(actor)
    with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[old_first['itemIds']+successor['itemIds']+context['itemIds']+b_successor['itemIds']])
    # Original deferred item events commit BEFORE any guard/trigger DDL.
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    proof['currentStackInstallation']=cc.install(database)
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/f.PROPOSAL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    first_target=f.fixture_module().create_first_activation_target(database,roles,old_first,label='promotion_first_smoke')
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:reversal.signin(stack,actor) for actor in roles['accounts']};elevated,factor=f.auth_fixture.elevate_full(database,admin,{'access_token':tokens[admin['id']]});admin_token=elevated['access_token'];tokens[admin['id']]=admin_token;content_token=compat.elevate_mfa(database,content,tokens[content['id']]);tokens[content['id']]=content_token
     saved={x['studentId']:reversal.saved_work(base,stack,tokens[x['studentId']],x) for x in(old_first,old_other)}
     for x in(old_first,old_other):core.preflight.finish_practice(base,stack,tokens[x['studentId']],saved[x['studentId']]['practice'])
     old_version=cap.q.p.accepted_version(database,base,stack,admin_token,old_first,old_target);plans=[core.planned_grant(x,old_version,saved[x['studentId']]['baseline']) for x in(old_first,old_other)]
     legacy_request,legacy_result,_=f.existing_pair(database,base,stack,record,admin_token,old_first,old_target,core.scope(old_first,old_target,plans),label='prePromotionOldReplacementControl')
     workers,baselines=setup_open_work(database,base,stack,record,tokens,contexts);proof['pendingLease']=pending_lease(database,base,stack,tokens,context);record.save()
     compatibility_before=compat.manage(base,stack,admin_token,'preview',{'sourceReleaseId':context['release'],'targetReleaseId':b_target['release'],'unitId':context['unit']});b_version=cap.q.p.accepted_version(database,base,stack,admin_token,context,b_target)
     with database.connect() as c:b_version_row=c.execute('SELECT to_jsonb(v) FROM private.baseline_compatibility_versions v WHERE id=%s',[b_version['id']]).fetchone()[0]
     proof['installation']=installation(database);expected_catalogue=catalogue(database);record.save();record.check('additive promotion installer preserves old rows,78 entries,105 table catalogues and all old functions except three exact private patches')
     proof['authority']=authority(database,base,stack,record,admin_token,tokens[aal1_actor['id']],content_token,contexts,tokens);record.check('real MFA roles admitted; AAL1,learner,teacher,invalid promotion plans,direct authenticated RPC and actor-session mismatch denied')
     proof['readiness']=gate_and_freshness(database,base,stack,record,admin_token,context);record.check('synthetic SME and all production gates required; live Practice,writing and upload lease remain counted and eligible; stale and busy refuse before DML')
     proof['sealed']=own_transaction_seal(database,base,stack,record,admin_token,context,old_first['studentId']);proof['deferredFailure']=deferred_checks(database,base,stack,record,admin_token,context,expiry=False);proof['naturalExpiry']=deferred_checks(database,base,stack,record,admin_token,context,expiry=True);record.check('same-transaction sealed writes and actual deferred failure or natural authority expiry roll back complete status,claims,audit and history')
     # Shared status/footprint/apply dispatch must preserve the old first path.
     first_common=f.scope(first_target);first_seen=record.ready(base,stack,admin_token,first_common,label='old-first-pilot-preview');first_request=f.payload(first_common,first_seen);first_result=record.http(base,stack,admin_token,'commit',first_request,label='old-first-pilot-commit');proof['oldFirstActivationSmoke']=f.durable_receipt(database,first_target,first_result,first_request,admin_token)
     before_legacy=protected(database);old_replay=record.http(base,stack,admin_token,'commit',legacy_request,label='prePromotion-old-replacement-receipt-replay');require(old_replay['idempotent'] and old_replay['receipt']==legacy_result['receipt'] and protected(database)==before_legacy,'promotion_changed_legacy_receipt_recovery')
     _,_,old_smoke=f.existing_pair(database,base,stack,record,admin_token,old_first,old_target,core.scope(old_first,old_target),label='postPromotionProposalOldReplacementControl');proof['oldReplacementSmoke']=old_smoke;record.check('old first-pilot activation and old explicit-mapping replacement/rollback still commit; pre-additive replacement receipt replays exactly')
     request,result,proof['promotion']=promotion_race(database,base,stack,record,admin_token,context,contexts,baselines,workers,old_first);record.check('two real same-release HTTP promotions have one durable winner; only intended statuses change while every old policy,binding,claim,history and open-work row stays exact')
     old_sessions=[*baselines.values(),*(value['baseline'] for value in saved.values())];proof['continuation']=continuation(database,base,stack,record,context,contexts,tokens,roles,workers,baselines,old_sessions)
     compatibility_after=compat.manage(base,stack,admin_token,'preview',{'sourceReleaseId':context['release'],'targetReleaseId':b_target['release'],'unitId':context['unit']});require(compatibility_after['sourceFingerprint']==compatibility_before['sourceFingerprint'] and compatibility_after['targetFingerprint']==compatibility_before['targetFingerprint'],'promotion_invalidated_accepted_mapping_fingerprints')
     with database.connect() as c:
      require(c.execute('SELECT to_jsonb(v) FROM private.baseline_compatibility_versions v WHERE id=%s',[b_version['id']]).fetchone()[0]==b_version_row,'promotion_rewrote_old_accepted_mapping_version');c.execute('SELECT private.validate_baseline_compatibility(%s)',[b_version['id']]).fetchone()
     proof['oldCompatibilityAfterPromotion']={'sameSourceAndTargetFingerprints':True,'acceptedVersionRowExact':True,'originalDefinitionStillValid':True,'newMappingOrRetestPerformed':False};record.check('existing two-school Practice and teacher-task text drafts continue with same bindings,original starting results remain native,and a fresh production launch uses the same blueprint IDs')
     admin_token,proof['recovery']=recover(database,base,stack,record,admin,admin_token,factor,content_token,request,result,tokens,out)
     before_replay=protected(database);first_replay=record.http(base,stack,admin_token,'commit',first_request,label='old-first-pilot-receipt-after-promotion');require(first_replay['idempotent'] and first_replay['receipt']==first_result['receipt'] and protected(database)==before_replay,'promotion_changed_old_first_receipt_recovery');record.check('token-free recovery packet and same actor new MFA session recover the exact promotion receipt; different or revoked actors are refused and old first receipt remains exact')
     require(catalogue(database)==expected_catalogue,'promotion_catalogue_drift');proof['mandatoryCatalogue']=cap.q.catalogue_assertions(database);record.save()
     for token in tokens.values():status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'promotion_logout_failed')
    with database.connect() as c:
     for table in('auth.sessions','private.ct_learner_row_attestations','private.ct_footprint_permits','private.ct_footprint_mapping_links','private.curriculum_transition_scopes'):require(c.execute('SELECT count(*) FROM '+table).fetchone()==(0,),'promotion_transient_rows_survived:'+table)
    require(catalogue(database)==expected_catalogue,'promotion_cleanup_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'promotion_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'promotion_owned_network_survived')
  require(not scratch.exists(),'promotion_bundle_survived');require(proof['runnerSources']==hashes(),'promotion_sources_changed_during_execution');require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==sha for name,sha in proof['functionSources']['inputs'].items()),'promotion_edge_sources_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True);record.check('original catalogue and frozen sources remain exact; Auth sessions,personal journals,containers,network and temporary bundles are removed')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local promotion qualification; private diagnosis retained',flush=True)
 finally:proof['finishedAt']=datetime.now(timezone.utc).isoformat();record.save()
 raise SystemExit(0 if proof['passed'] else 1)

if __name__=='__main__':main()
