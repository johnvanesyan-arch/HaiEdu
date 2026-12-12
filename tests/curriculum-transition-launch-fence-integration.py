#!/usr/bin/env python3
"""Qualify prebound ordinary native launches in one owned local provider.

Previous runners stay exact. Held transactions and rollback controls prove
functionality/exclusion only, never performance, production or release approval.
"""
import argparse
from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import traceback
from uuid import uuid4

import psycopg
from psycopg import sql
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, DoStmt, GrantStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_resume_helpers',ROOT/'tests/curriculum-transition-resume-fence-integration.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
s,q,core,require,g,a,compat,fixture=r.s,r.q,r.core,r.require,r.g,r.a,r.compat,r.fixture
OLD_SQL='tests/fixtures/curriculum-transition-launch-v1.sql'
OLD_SHA='e452834ed46ee765e3a9f4c4bcf21fd99604a6f54b56db6937624a5d827469e3'
SELF='tests/curriculum-transition-launch-fence-integration.py'
BASELINE=Path('/workspace/work/sprint-18/scoped-launch/evidence/baseline-manifest.json')
BASELINE_SHA='b35f22420aadb272b463d259a2a7acdf02fe652cf71d171d26f882c2bbc0d87e'
LAUNCH=r.LAUNCH
BIND='public.service_bind_assessment_policy(uuid)'
ATOMIC='public.service_start_governed_session_atomic(uuid,uuid,uuid,uuid,uuid,uuid,uuid[])'
PREFIXES={LAUNCH,BIND,ATOMIC}
HELPERS={'private.ct_new_launch_entry','private.ct_launch_binding_entry','private.ct_atomic_launch_entry'}
CHANGED=HELPERS|{'private.ct_row_programmes','private.ct_routing_changed'}
FILES=tuple(dict.fromkeys((*r.FILES,SELF,OLD_SQL)))
CLOCKS=s.CLOCK_FIELDS|{'started_at','startedAt','selected_at','selectedAt','exposed_at','exposedAt','recorded_at','recordedAt'}
ZERO='00000000-0000-0000-0000-000000000000'


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def protected(database):return r.protected(database)
def blueprints(c,context):return {mode:r.blueprint(c,context,mode) for mode in fixture.MODES}
def source(c,identity):return c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[identity]).fetchone()[0]
def bindings(c,context):
 return c.execute('SELECT b.id::text,b.assessment_blueprint_id::text FROM public.assessment_policy_bindings b WHERE b.curriculum_release_id=%s AND b.unit_id=%s ORDER BY b.id',[context['release'],context['unit']]).fetchall()


@contextmanager
def ordinary_native_seed():
 """Omit only B's opt-in form selector at its original unpublished INSERT."""
 import staging_assessments
 with fixture.seed_native_formats() as native:
  original=staging_assessments.seed_assessments;changed=[]
  def seed(connection,school,ids,insert,now,**options):
   def adapted(table,**row):
    if school['label']=='B' and table=='assessment_blueprints' and row['purpose']=='mastery_check':
     config=deepcopy(row['configuration_snapshot'].obj)
     require('masteryFormSelection' in config,'launch_fixture_expected_optin_selector_missing')
     removed=config.pop('masteryFormSelection')
     # Jsonb is a fixture INSERT parameter, not a stored configuration rewrite.
     from psycopg.types.json import Jsonb
     row['configuration_snapshot']=Jsonb(config)
     changed.append({'blueprintId':str(row['id']),'removedSelectorSha256':q.digest(removed)})
    return insert(table,**row)
   return original(connection,school,ids,adapted,now,**options)
  staging_assessments.seed_assessments=seed
  try:yield {'nativeFormats':native,'ordinaryDynamicMastery':changed,'publishedOrHistoricalRowsEdited':False,'unusedOriginalFormRowsRetained':True}
  finally:staging_assessments.seed_assessments=original
  require(len(changed)==1,'launch_fixture_changed_wrong_blueprint_count')


def snapshot(c,student,context):
 """Full learner effects plus binding and otherwise indirect review children."""
 sessions=[str(x[0]) for x in c.execute('SELECT id FROM public.learning_sessions WHERE student_id=%s ORDER BY id',[student])]
 result={}
 for session in sessions or [ZERO]:
  for table,rows in q.effect_snapshot(c,student,session).items():
   bucket=result.setdefault(table,{})
   for row in rows:bucket[json.dumps(row,sort_keys=True)]=row
 result={table:[rows[key] for key in sorted(rows)] for table,rows in result.items()}
 queries={
  'public.assessment_policy_bindings':('SELECT to_jsonb(t) FROM public.assessment_policy_bindings t WHERE curriculum_release_id=%s AND unit_id=%s',[context['release'],context['unit']]),
  'private.mastery_form_selection_bindings':('SELECT to_jsonb(t) FROM private.mastery_form_selection_bindings t WHERE assessment_policy_binding_id IN(SELECT id FROM public.assessment_policy_bindings WHERE curriculum_release_id=%s AND unit_id=%s)',[context['release'],context['unit']]),
  'public.chapter_review_item_exposures':('SELECT to_jsonb(t) FROM public.chapter_review_item_exposures t WHERE chapter_review_session_id IN(SELECT cr.id FROM public.chapter_review_sessions cr JOIN public.learning_sessions ls ON ls.id=cr.learning_session_id WHERE ls.student_id=%s)',[student]),
  'private.mastery_form_serialization_fences_nonlearner':("SELECT to_jsonb(t) FROM private.mastery_form_serialization_fences t WHERE fence_kind<>'learner'",[]),
 }
 for table,(query,args) in queries.items():result[table]=sorted([row[0] for row in c.execute(query,args)],key=lambda x:json.dumps(x,sort_keys=True))
 return result
def read_snapshot(database,token,context):
 with database.connect() as c:return snapshot(c,compat.claims(token)['sub'],context)
def clocks(value):
 if isinstance(value,dict):return {v for k,v in value.items() if k in CLOCKS and isinstance(v,str)}|set().union(*(clocks(v) for v in value.values()),set())
 if isinstance(value,list):return set().union(*(clocks(v) for v in value),set())
 return set()
def normalized(value,ids,preserved):
 if isinstance(value,dict):return {key:('@new-clock' if key in CLOCKS and isinstance(v,str) and v not in preserved else normalized(v,ids,preserved)) for key,v in value.items()}
 if isinstance(value,list):return [normalized(v,ids,preserved) for v in value]
 return ids.get(value,value) if isinstance(value,str) else value
def generated(before,after):
 # Assign semantic IDs in dependency order; preserve every prior identity.
 existing=q.uuid_values(before);mapping={}
 order=['public.assessment_policy_bindings','public.chapter_mastery_states','public.chapter_review_cycles','public.learning_sessions','public.learning_session_items','public.mastery_check_attempts','public.chapter_review_sessions','public.chapter_review_item_exposures']
 for table in [*order,*sorted(set(after)-set(order))]:
  rows=[row for row in after.get(table,[]) if isinstance(row.get('id'),str) and row['id'] not in existing]
  def semantic(row):return json.dumps(normalized({k:v for k,v in row.items() if k not in CLOCKS and k!='id'},mapping,set()),sort_keys=True)
  for number,row in enumerate(sorted(rows,key=semantic)):mapping[row['id']]='@new:'+table+':'+str(number)
 return mapping
def normalize_rows(rows,before,ids,preserved):
 result=deepcopy(rows);old_orders={row['session_item_id'] for row in before.get('private.learning_session_item_option_orders',[])}
 for row in result.get('private.learning_session_item_option_orders',[]):
  if row['session_item_id'] not in old_orders:row['canonical_option_order']=sorted(row['canonical_option_order'])
 return {table:sorted(normalized(values,ids,preserved),key=lambda x:json.dumps(x,sort_keys=True)) for table,values in result.items()}
def compare_control(control,response,after):
 before=control['before'];old_ids=generated(before,control['after']);new_ids=generated(before,after);preserved=clocks(before)
 require(normalized(control['response'],old_ids,preserved)==normalized(response,new_ids,preserved),'launch_full_original_response_changed')
 require(normalize_rows(control['after'],before,old_ids,preserved)==normalize_rows(after,before,new_ids,preserved),'launch_full_original_effects_changed')
def validate_orders(c,rows,before):
 old={row['session_item_id'] for row in before.get('private.learning_session_item_option_orders',[])}
 for row in rows.get('private.learning_session_item_option_orders',[]):
  if row['session_item_id'] in old:continue
  canonical=[x[0] for x in c.execute('SELECT option_key FROM public.item_options WHERE item_id=%s ORDER BY option_key',[row['item_id']])]
  require(len(row['canonical_option_order'])==len(canonical) and sorted(row['canonical_option_order'])==canonical,'launch_fresh_mcq_not_exact_permutation')
  li=c.execute('SELECT session_id,item_id FROM public.learning_session_items WHERE id=%s',[row['session_item_id']]).fetchone()
  require(li and str(li[0])==row['session_id'] and str(li[1])==row['item_id'],'launch_option_order_wrong_assignment')
def launch_sql(c,token,context,bp,*,target=None):
 claims=compat.claims(token)
 return c.execute('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,%s,NULL,false)',[claims['sub'],claims['session_id'],context['enrollment'],bp,target]).fetchone()[0]


def rollback_control(database,token,context,bp,old_overrides):
 protected_before=protected(database);student=compat.claims(token)['sub']
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'");c.execute('SET LOCAL search_path=pg_catalog')
  try:
   for definition in old_overrides:c.execute(definition)
   before=snapshot(c,student,context);require(not any(row['status']=='active' for row in before['public.learning_sessions']),'new_launch_control_has_active_session')
   c.execute('SET LOCAL ROLE service_role');response=launch_sql(c,token,context,bp);c.execute('RESET ROLE');after=snapshot(c,student,context)
   require(response.get('resumed') is False and response.get('session',{}).get('id'),'old_control_did_not_create_session');validate_orders(c,after,before)
  finally:c.execute('ROLLBACK')
 require(protected(database)==protected_before,'launch_old_control_not_fully_rolled_back')
 return {'before':before,'after':after,'response':response,'oldE452GuardedFunctionsAndScopeHelpersRestoredInsideRollback':bool(old_overrides),'actualOldFullCandidateInstalled':not old_overrides,'rolledBack':True}


def upgrade(database,originals,private):
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();left=s.definitions(old);right=s.definitions(new)
 changed={name for name in set(left)|set(right) if left.get(name)!=right.get(name)};require(changed==CHANGED,'launch_unexpected_function_delta:'+str(sorted(changed)))
 old_tree=parse_sql(old);new_tree=parse_sql(new);old_raw=old.encode();new_raw=new.encode()
 def body(raw,node):return raw[node.stmt_location:node.stmt_location+node.stmt_len].decode() if node.stmt_len else raw[node.stmt_location:].decode()
 def nonfn(tree):return [RawStream()(node.stmt) for node in tree if not isinstance(node.stmt,(CreateFunctionStmt,DoStmt,GrantStmt))]
 require(nonfn(old_tree)==nonfn(new_tree),'launch_schema_change_outside_function_or_assertion')
 old_dos=[body(old_raw,node) for node in old_tree if isinstance(node.stmt,DoStmt)];new_dos=[body(new_raw,node) for node in new_tree if isinstance(node.stmt,DoStmt)]
 old_install=next(x for x in old_dos if 'curriculum_transition_coordination_schema_drift' in x);new_install=next(x for x in new_dos if 'curriculum_transition_coordination_schema_drift' in x)
 added=[line for line in new_install.splitlines(keepends=True) if "('public.chapter_review_item_exposures',ARRAY" in line]
 require(len(added)==1 and new_install.replace(added[0],'')==old_install,'launch_coordination_installer_delta_not_exact_review_tuple')
 require([x for x in old_dos if '$install_entries$' not in x and x!=old_install]==[x for x in new_dos if '$install_entries$' not in x and x!=new_install],'launch_other_installer_changed')
 # Fresh-install leaf assertions intentionally forbid preexisting user
 # triggers. Old mandatory guards already exist here, so execute only the new
 # exact source tuple with the unchanged column/PK-FK assertion loop body.
 assertion_loop=new_install.split(' ) reviewed(relation_name,column_names,constrained_columns) LOOP',1)[1].split(' END LOOP;\n FOREACH ct_relation IN ARRAY ARRAY[',1)[0]
 assertion="DO $launch_schema$ DECLARE ct_oid regclass; ct_expected record; ct_actual text[]; BEGIN\n FOR ct_expected IN SELECT * FROM (VALUES\n"+added[0].strip().rstrip(',')+"\n ) reviewed(relation_name,column_names,constrained_columns) LOOP"+assertion_loop+' END LOOP; END;$launch_schema$;'
 parse_sql(assertion)
 before=protected(database)
 with database.connect() as c:
  old_bindings={identity:(oid,source_sha,guarded,metadata) for identity,oid,source_sha,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(len(old_bindings)==78,'launch_old78_missing');old_defs=r.definitions(c,PREFIXES)
  tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
 old_overrides=[s.raw_function(old,name) for name in sorted(CHANGED-HELPERS)]+[old_defs[name] for name in sorted(PREFIXES)]
 with database.connect() as c,c.transaction():
  c.execute("SET LOCAL statement_timeout='30s'");c.execute('SET LOCAL search_path=pg_catalog')
  for identity,definition in originals.items():
   require(g.entry_metadata(c,identity)['sourceSha256']==old_bindings[identity][2],'launch_old_binding_drift');c.execute(definition)
  c.execute('DELETE FROM private.curriculum_transition_entry_bindings')
  for node in new_tree:
   stmt=node.stmt;chunk=body(new_raw,node);name='.'.join(x.sval for x in stmt.funcname) if isinstance(stmt,CreateFunctionStmt) else None
   if name in CHANGED or isinstance(stmt,GrantStmt) and any(helper in chunk for helper in CHANGED):c.execute(chunk+';')
  c.execute(assertion)
  c.execute(next(x for x in new_dos if '$install_entries$' in x)+';');c.execute("NOTIFY pgrst,'reload schema'")
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  new_bindings={identity:(oid,source_sha,guarded,metadata) for identity,oid,source_sha,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(set(new_bindings)==set(old_bindings),'launch_changed78_identity_set');prefixes=[]
  for identity,bound in new_bindings.items():
   prior=old_bindings[identity];current=g.entry_metadata(c,identity)
   require(prior[0]==bound[0]==current['oid'] and prior[1]==bound[1] and prior[3]==bound[3]==current['metadata'],'launch_changed_original_business_or_metadata:'+identity)
   require(current['sourceSha256']==bound[2],'launch_current_source_not_bound')
   if prior[2]!=bound[2]:prefixes.append(identity)
  require(set(prefixes)==PREFIXES,'launch_changed_wrong_prefixes')
  require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'launch_changed_original105_catalogue')
  for identity in ('private.ct_new_launch_entry(uuid,uuid,uuid,uuid,boolean)','private.ct_launch_binding_entry(uuid)','private.ct_atomic_launch_entry(uuid,uuid,uuid)'):
   for role in ('anon','authenticated'):require(not c.execute("SELECT has_function_privilege(%s,%s,'EXECUTE')",[role,identity]).fetchone()[0],'launch_helper_runtime_acl_exposed')
   require(c.execute("SELECT has_function_privilege('service_role',%s,'EXECUTE')",[identity]).fetchone()[0],'launch_helper_service_execute_missing')
 require(protected(database)==before,'launch_upgrade_changed_application_rows')
 (private/'entry-bindings-after.json').write_text(json.dumps(new_bindings,indent=2,default=str)+'\n')
 return old_overrides,{'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(new_raw).hexdigest(),'entryBindings':78,'allOriginal78BusinessBodyHashesOidAclSettingsExact':True,'changedPrefixes':prefixes,
  'changedFunctions':sorted(CHANGED),'exactReviewExposureSchemaTupleAsserted':True,'all105TableAndTriggerMetadataExact':True,'noTriggersReinstalled':True,'applicationRowsUnchanged':True,'installationScope':'Atomic isolated fixture only.'}


def apply_payload(database,base,stack,admin,first,target):
 common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);return core.commit_payload(common,observed)
def missing_binding(database,base,stack,admin,first,target,token,context):
 before=read_snapshot(database,token,context);payload=apply_payload(database,base,stack,admin,first,target)
 require(before['public.assessment_policy_bindings']==[],'missing_binding_test_was_prebound')
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(c,admin,'commit',payload)
   status,value=fixture.call(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':'diagnostic'})
   require(status==503 and value=={'error':'learning_context_service_unavailable'},'first_binding_not_global')
   require(read_snapshot(database,token,context)==before,'first_binding_refusal_changed_B')
  finally:c.execute('ROLLBACK')
 return {'validSelectedNativeDiagnosticWithoutBinding':True,'actualHeldAApply':True,'httpStatus':status,'noBindingSessionOrLearnerMutation':True}
def warm_bindings(database,context):
 with database.connect() as c,c.transaction():
  bps=blueprints(c,context);c.execute('SET LOCAL ROLE service_role')
  rows={mode:str(c.execute('SELECT public.service_bind_assessment_policy(%s)',[bp]).fetchone()[0]) for mode,bp in bps.items()};c.execute('RESET ROLE')
  require(len(bindings(c,context))==4,'launch_warm_binding_count_wrong')
  require(c.execute('SELECT count(*) FROM private.mastery_form_selection_bindings WHERE assessment_policy_binding_id=ANY(%s::uuid[])',[list(rows.values())]).fetchone()==(0,),'ordinary_binding_has_optin_selection')
 return rows


def late_failure(database,base,stack,token,context,*,relation):
 before=read_snapshot(database,token,context);all_before=protected(database)
 with database.connect() as c,c.transaction():
  c.execute("CREATE FUNCTION private.owned_launch_late_failure() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $b$ BEGIN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03',DETAIL='owned_launch_late_failure_reached'; END;$b$")
  c.execute(sql.SQL('CREATE TRIGGER zzzzzy_owned_launch_late_failure AFTER INSERT ON {} FOR EACH ROW EXECUTE FUNCTION private.owned_launch_late_failure()').format(sql.Identifier(*relation.split('.'))))
 try:
  reached=None
  with database.connect() as c:
   g.begin(c)
   try:
    bp=r.blueprint(c,context,'diagnostic');c.execute('SET LOCAL ROLE service_role');launch_sql(c,token,context,bp)
   except psycopg.Error as failed:reached=failed.diag.message_detail
   finally:c.execute('ROLLBACK')
  require(reached=='owned_launch_late_failure_reached','launch_late_fault_not_actually_reached')
  status,value=fixture.call(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':'diagnostic'})
  require(status==503 and value=={'error':'learning_context_service_unavailable'},'launch_late_failure_not_safe')
  require(read_snapshot(database,token,context)==before and protected(database)==all_before,'launch_late_failure_leaked_rows')
 finally:
  with database.connect() as c,c.transaction():c.execute(sql.SQL('DROP TRIGGER zzzzzy_owned_launch_late_failure ON {}').format(sql.Identifier(*relation.split('.'))));c.execute('DROP FUNCTION private.owned_launch_late_failure()')
 return {'faultAfterNativeInsert':relation,'faultActuallyReachedInNativeRpc':True,'httpStatus':status,'allApplicationBindingHeaderAssignmentOptionsLifecycleAndGenerationRowsRolledBack':True,'businessGuardsEnabled':True}


def during_apply(database,base,stack,admin,first,target,token,context,mode,control):
 student=compat.claims(token)['sub'];before=read_snapshot(database,token,context);require(before==control['before'],'launch_control_initial_rows_differ')
 payload=apply_payload(database,base,stack,admin,first,target)
 with database.connect() as c:a_students=[str(x[0]) for x in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=q.originals(database,a_students)
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=core.service_in_transaction(c,admin,'commit',payload);c.execute('RESET ROLE');mark=g.marker(c);held=g.registry(c);global_key,a_key=g.gate_keys(c,first['programme'])
   require(global_key in held['sharedKeys'] and a_key in held['exclusiveKeys'] and global_key not in held['exclusiveKeys'],'launch_A_apply_not_scoped')
   response=fixture.positive(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':mode});session=response.get('session',{}).get('id')
   require(session and response.get('resumed') is False and response['session']['mode']==mode,'new_launch_did_not_create_requested_native_mode')
   after=read_snapshot(database,token,context);new_headers=[row for row in after['public.learning_sessions'] if row['id'] not in {row['id'] for row in before['public.learning_sessions']}]
   require(len(new_headers)==1 and new_headers[0]['id']==session,'native_launch_created_wrong_header_count');compare_control(control,response,after)
   with database.connect() as reader:validate_orders(reader,after,before)
   if mode=='practice':require(not any(row['session_id']==session for row in after['public.learning_session_items']),'practice_launch_no_longer_lazy')
   else:require(sum(row['session_id']==session for row in after['public.learning_session_items'])==response['session']['planned_item_count'],'launch_assigned_count_wrong')
   repeated=fixture.positive(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':mode})
   require(repeated.get('resumed') is True and repeated['session']==response['session'] and repeated.get('modeConflict') is False,'launch_repeat_not_exact_original_session')
   cross='practice' if mode!='practice' else 'mastery_check'
   conflict=fixture.positive(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':cross})
   require(conflict.get('resumed') is True and conflict['session']==response['session'] and conflict.get('modeConflict') is True,'launch_crossmode_resume_semantics_changed')
   require(read_snapshot(database,token,context)==after,'repeat_launch_changed_saved_rows_or_generation')
   require(c.execute('SELECT txid_current()').fetchone()[0]==mark['fullTransactionId'],'A_ended_before_B_newlaunch')
   c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(read_snapshot(database,token,context)==after and q.originals(database,a_students)==original,'launch_forward_reverse_changed_original_or_latest_B')
 return {'mode':mode,'sessionId':session,'createdHeaders':1,'preboundPolicyId':response['session']['assessment_policy_binding_id'],'fullOldResponseAndEffectRowsMatch':True,
  'declaredNormalization':'Only new generated identities/clocks and newly created MCQ canonical-option permutation; existing identities, source snapshots, policies, item/form selection and orders stay exact.',
  'repeatResumesExactOriginalHeaderAndNoMutations':True,'crossModeResumeRetainsOriginalAndModeConflict':True,'practiceAssignmentsRemainLazy':mode=='practice',
  'BLaunchCommittedWhileAApplyOpen':True,'latestBAndOriginalAResultsPreservedThroughForwardReverse':True,'forwardReceipt':result['receipt'],'reverseReceipt':back['receipt'],'functionalNotPerformance':True}


def complete_started_mode(base,stack,token,context,mode,session,*,correct=True):
 """Ordinary prerequisite progression outside APPLY, preserving draft CAS."""
 started=fixture.launch(base,stack,token,context,mode)
 require(started['session']['id']==session,'ordinary_progression_replaced_new_session')
 answers=0;draft_saves=0;formats=set()
 for ordinal in range(12):
  question=fixture.serve(base,stack,token,session)
  require(question['session']['mode']==mode,'ordinary_progression_changed_mode')
  if question.get('complete'):
   return {'mode':mode,'sessionId':session,'complete':True,'answersSubmitted':answers,'normalDraftSaves':draft_saves,'formats':sorted(formats),
    'progressedOutsideApply':True,'servedDraftRevisionUsed':True,'answerOrFormatQualificationRepeated':False}
  kind=question['item']['type'];formats.add(kind)
  use_correct=correct[ordinal] if isinstance(correct,(tuple,list)) else correct
  revision=None
  if kind in fixture.DEFINITIONS:
   revision=question.get('draftRevision')
   require(isinstance(revision,int) and not isinstance(revision,bool) and revision>=0,'ordinary_progression_missing_served_draft_revision')
   _,draft=fixture.save_draft(base,stack,token,session,question,correct=use_correct,revision=revision)
   revision=draft['draftRevision'];draft_saves+=1
  fixture.answer(base,stack,token,session,question,correct=use_correct,draft_revision=revision);answers+=1
 raise RuntimeError('ordinary_launch_progression_bound_exceeded')


def exclusions(database,base,stack,admin,first,target,tokens,token,context,control_context,optin_binding):
 before=protected(database);claims=compat.claims(token)['sub'];checks=[]
 with database.connect() as c:bps=blueprints(c,context);b_binding=dict((bp,bid) for bid,bp in bindings(c,context))[bps['diagnostic']]
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_global(false)')
  try:
   with database.connect() as c:a_bp=r.blueprint(c,first,'mastery_check')
   for label,operation in [
    ('preboundOptinFormsStillGlobal',lambda c:c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,false)',[first['studentId'],first['enrollment'],a_bp])),
    ('nullReadonlyStillGlobal',lambda c:c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,NULL)',[claims,context['enrollment'],bps['diagnostic']])),
    ('recommendationStillGlobal',lambda c:c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,%s,false)',[claims,context['enrollment'],bps['diagnostic'],str(uuid4())])),
    ('unknownBindingStillGlobal',lambda c:c.execute('SELECT private.ct_atomic_launch_entry(%s,%s,%s)',[claims,context['enrollment'],str(uuid4())]))]:
    checks.append({'case':label,**g.expect_error(database,operation,{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 # Pure admission itself takes programme and learner exclusion before business.
 for label,query,args in [
  ('outer','SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,false)',[claims,context['enrollment'],bps['diagnostic']]),
  ('atomic','SELECT private.ct_atomic_launch_entry(%s,%s,%s)',[claims,context['enrollment'],b_binding])]:
  with database.connect() as c:
   g.begin(c)
   try:
    c.execute(query,args);require(r.dml(c)==0,'launch_entry_wrote_protected_rows')
    checks.append({'case':label+'EarlyProgramme',**g.expect_error(database,lambda x:x.execute('SELECT private.ct_gate_programme(%s,true)',[context['programme']]),{'curriculum_transition_busy'})})
    checks.append({'case':label+'EarlyPerson',**g.expect_error(database,lambda x:x.execute('SELECT private.ct_gate_learner(%s)',[claims]),{'curriculum_transition_busy'})})
   finally:c.execute('ROLLBACK')
 # Actual same-person B selector is authorized; A's learner closure excludes it.
 same_token=tokens[control_context['studentId']];payload=apply_payload(database,base,stack,admin,first,target)
 with database.connect() as holder:
  g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(holder,admin,'commit',payload)
   status,value=fixture.call(base,stack,same_token,'start-learning-session',{**fixture.selection(control_context),'mode':'diagnostic'})
   require(status==503 and value=={'error':'learning_context_service_unavailable'},'same_person_new_launch_not_busy');checks.append({'case':'samePersonOtherProgramme','status':status})
  finally:holder.execute('ROLLBACK')
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_programme(%s,true)',[context['programme']])
  try:
   checks.append({'case':'sameProgramme',**g.expect_error(database,lambda c:c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,false)',[claims,context['enrollment'],bps['diagnostic']]),{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_global(true)')
  try:
   status,value=fixture.call(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':'diagnostic'})
   require(status==503 and value=={'error':'learning_context_service_unavailable'},'global_exclusive_holder_admitted_launch')
   checks.append({'case':'globalExclusiveHolder','status':status,
    'nativeOuterEntry':g.expect_error(database,lambda c:c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,false)',[claims,context['enrollment'],bps['diagnostic']]),{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 for label,actor,body in [
  ('foreignTenant',tokens[first['studentId']],{**fixture.selection(context),'mode':'diagnostic'}),
  ('mixedProgramme',token,{**fixture.selection(context),'unitId':first['unit'],'mode':'diagnostic'}),
  ('unsupportedMode',token,{**fixture.selection(context),'mode':'unsupported'})]:
  status,value=fixture.call(base,stack,actor,'start-learning-session',body);require(status==(400 if label=='unsupportedMode' else 403),'newlaunch_context_denial_changed:'+label);checks.append({'case':label,'status':status,'error':value.get('error')})
 require(protected(database)==before,'launch_exclusions_changed_application_rows')
 return {'checks':checks,'preboundOptinBindingVerified':bool(optin_binding),'optinFallbackUnderGlobalSharedOnlyNotConfoundedByProgrammeX':True,'allApplicationRowsUnchanged':True,
  'mediaTasksetAndLegacyFallback':'Current source branches reviewed; unchanged real media-delivery evidence reused. No new media journey or legacy launch claimed.'}


def own_firewall(database,base,stack,admin,first,target,token,context,bp):
 before=protected(database);payload=apply_payload(database,base,stack,admin,first,target);error=None
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(c,admin,'commit',payload);c.execute('RESET ROLE');c.execute('SET CONSTRAINTS ALL IMMEDIATE');require(g.marker(c)['phase']=='sealed','launch_marker_not_sealed')
   c.execute('SET LOCAL ROLE service_role');launch_sql(c,token,context,bp)
  except psycopg.Error as failed:error=failed.diag.message_primary
  finally:c.execute('ROLLBACK')
 require(error=='curriculum_transition_footprint_forbidden','own_APPLY_allowed_new_launch:'+str(error));require(protected(database)==before,'own_launch_firewall_not_fullrollback')
 return {'afterImmediateFinalizer':True,'error':error,'wholeApplyAndAttemptedNewLaunchRolledBack':True,'allApplicationRowsUnchanged':True}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'launch_old_pin_changed');require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'launch_baseline_changed')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source_commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source_commit,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],
  'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
  'scope':'Prebound ordinary native new launch in all4 modes. First binding, opt-in forms, media/shared sources, legacy, recommendations and NULL readonly remain globally excluded. No production/capacity/SLO acceptance.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-launch-fence-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with ordinary_native_seed() as seed_proof:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['seedOnlyOrdinaryNativeFixture']=seed_proof;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    b_account,b_context=core.add_fresh_learner(database,roles,control_context);admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    identities=re.findall(r"\('([^']+)','[a-f0-9]{64}','private\.",(ROOT/OLD_SQL).read_text());require(len(identities)==78,'launch_old78_source_count_wrong')
    with database.connect() as c:original_entries=r.definitions(c,identities)
    with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source_commit,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token;b_token=tokens[b_account['id']]
     saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,warmup=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=warmup
     with database.connect() as c,c.transaction():
      a_optin=r.blueprint(c,first,'mastery_check');require(c.execute("SELECT configuration_snapshot?'masteryFormSelection' FROM public.assessment_blueprints WHERE id=%s",[a_optin]).fetchone()==(True,),'A_optin_fixture_changed')
      c.execute('SET LOCAL ROLE service_role');optin_binding=str(c.execute('SELECT public.service_bind_assessment_policy(%s)',[a_optin]).fetchone()[0]);c.execute('RESET ROLE')
      require(not bindings(c,b_context),'B_fixture_unexpectedly_prebound')
     with database.connect() as c:old_b_diagnostic=r.blueprint(c,b_context,'diagnostic')
     actual_old_unbound=rollback_control(database,b_token,b_context,old_b_diagnostic,[])
     require(actual_old_unbound['before']['public.assessment_policy_bindings']==[] and len(actual_old_unbound['after']['public.assessment_policy_bindings'])==1,'actual_old_first_binding_control_not_first_binding')
     (private/'actual-old-e452-unbound-control.json').write_text(json.dumps(actual_old_unbound,indent=2,default=str)+'\n')
     proof['actualOldUnboundControl']={'fullOldCandidateInstalled':True,'createdOnePolicyBindingAndHeaderInsideRollback':True,'allRowsRolledBack':True,'notComparedAgainstPreboundBeforeState':True}
     old_overrides,proof['upgrade']=upgrade(database,original_entries,private)
     check('exact olde452 install upgrades only5 helpers and3 prefixes with all78 original business bodies and105 table/trigger metadata preserved')
     proof['firstBindingGlobal']=missing_binding(database,base,stack,admin_token,first,target,b_token,b_context);proof['prewarmedPolicyBindings']=warm_bindings(database,b_context)
     check('actual first-binding launch stays globally excluded without effects;4 ordinary native policies bind normally outside APPLY')
     proof['lateFailures']=[late_failure(database,base,stack,b_token,b_context,relation=relation) for relation in ('public.learning_sessions','public.learning_session_items')]
     with database.connect() as c:bps=blueprints(c,b_context)
     proof['ownApplyFirewall']=own_firewall(database,base,stack,admin_token,first,target,b_token,b_context,bps['diagnostic'])
     check('late native header/item failures roll back complete effects and sealed own APPLY cannot launch after immediate finalization')
     proof['launches']=[];proof['ordinaryProgression']=[]
     for mode,correct in [('diagnostic',True),('practice',True),('mastery_check',[True,False]),('chapter_review',True)]:
      control=rollback_control(database,b_token,b_context,bps[mode],old_overrides)
      (private/(mode+'-old-control.json')).write_text(json.dumps(control,indent=2,default=str)+'\n')
      proof['launches'].append(during_apply(database,base,stack,admin_token,first,target,b_token,b_context,mode,control))
      progress=complete_started_mode(base,stack,b_token,b_context,mode,proof['launches'][-1]['sessionId'],correct=correct)
      proof['ordinaryProgression'].append(progress)
     require({row['mode'] for row in proof['launches']}==set(fixture.MODES),'launch_native_mode_missing')
     check('all4 native ordinary modes create one realB session during heldA APPLY with full old controls, exact repeat/crossmode resume and forward/reverse preservation')
     proof['exclusions']=exclusions(database,base,stack,admin_token,first,target,tokens,b_token,b_context,control_context,optin_binding)
     check('pure launch entries take programme/person exclusion before business; first/shared/optin/NULL/rec and tenant/sameperson cases refuse safely')
     replay,_=q.call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'launch_old_receipt_replay_changed');proof['oldReceiptReplayExact']=True
     proof['mandatoryCatalogue']=q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78;expected_catalogue=s.catalogue(database)
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'launch_logout_failed')
    with database.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'launch_auth_or_learner_proof_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'launch_apply_permit_survived')
    require(s.catalogue(database)==expected_catalogue,'launch_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'launch_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'launch_owned_network_survived')
  require(not scratch.exists(),'launch_bundle_survived');require(proof['runnerSources']==hashes(),'launch_sources_changed_during_execution')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'launch_edge_sources_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('old receipt,315 mandatory guards,78 entries and source/catalogue/Auth/resource/owned-provider cleanup remain exact')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local launch-fence qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
