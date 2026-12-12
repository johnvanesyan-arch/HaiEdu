#!/usr/bin/env python3
"""Focused owned-provider qualification for existing-session next-question delivery.

No DSN/hosted target or existing provider is accepted. Prior runners stay exact.
Held APPLY and rollback controls are functional proofs, never latency samples.
"""
import argparse
from copy import deepcopy
from datetime import datetime,timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import traceback
from types import SimpleNamespace
from uuid import uuid4

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_answer_helpers',ROOT/'tests/curriculum-transition-answer-fence-integration.py')
q=importlib.util.module_from_spec(spec);spec.loader.exec_module(q)
core,require,g,a,compat=q.core,q.require,q.g,q.a,q.compat
fixture=q.scenario_module()
OLD_SQL='tests/fixtures/curriculum-transition-serving-v1.sql'
OLD_SHA='4968b370a25b0d495aa8d0db5a9f9221fedc6108e68f250762d6334876be35d7'
SELF='tests/curriculum-transition-serving-fence-integration.py'
MEDIA='tests/fixtures/curriculum_serving_media.py'
BASELINE=Path('/workspace/work/sprint-18/scoped-serving/evidence/baseline-manifest.json')
BASELINE_SHA='6dbdd16c4e04efa2a9cd67f8fb9e4c07eddb2e4ef8462bf3fe59926c13b04e4f'
HELPER='private.ct_existing_operation_entry'
FILES=tuple(dict.fromkeys((*q.FILES,OLD_SQL,SELF,MEDIA,'tests/fixtures/staging_pilot.py')))
CLOCK_FIELDS=q.CLOCK_FIELDS|{'served_at','selected_at','exposed_at'}


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def raw_function(text,name):
 raw=text.encode()
 for node in parse_sql(text):
  if isinstance(node.stmt,CreateFunctionStmt) and '.'.join(x.sval for x in node.stmt.funcname)==name:
   return raw[node.stmt_location:node.stmt_location+node.stmt_len].decode()+';'
 raise RuntimeError('serving_helper_definition_missing')
def definitions(text):
 return {'.'.join(x.sval for x in node.stmt.funcname):RawStream()(node.stmt) for node in parse_sql(text) if isinstance(node.stmt,CreateFunctionStmt)}
def helper_hash(c):return c.execute("SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid='private.ct_existing_operation_entry(uuid,uuid,text)'::regprocedure").fetchone()[0]
def catalogue(database):
 with database.connect() as c,c.transaction():return core.comparison.baseline.digest(core.capture(c))
def clocks(value):
 found=set()
 if isinstance(value,dict):
  for key,v in value.items():
   if key in CLOCK_FIELDS and isinstance(v,str):found.add(v)
   found.update(clocks(v))
 elif isinstance(value,list):
  for v in value:found.update(clocks(v))
 return found
def normalized(value,ids,preserved):
 if isinstance(value,dict):
  return {key:('@new-clock' if key in CLOCK_FIELDS and isinstance(v,str) and v not in preserved else normalized(v,ids,preserved)) for key,v in value.items()}
 if isinstance(value,list):return [normalized(v,ids,preserved) for v in value]
 if isinstance(value,str) and value in ids:return ids[value]
 return value
def presentation_normalized(response,before):
 value=deepcopy(response);item=value.get('item') or {};kind=item.get('type')
 saved_orders={row['session_item_id'] for row in before.get('private.learning_session_item_option_orders',[])}
 if kind=='single_choice' and value.get('sessionItemId') not in saved_orders:
  # New order creation legitimately uses fresh RNG. Positions and persisted
  # canonical mapping are independently checked before this comparison.
  item['options']=sorted([{k:v for k,v in option.items() if k not in ('option_key','display_order')} for option in item['options']],key=lambda x:json.dumps(x,sort_keys=True))
 known={row['id'] for row in before.get('public.learning_session_items',[])}
 if value.get('sessionItemId') not in known and kind in ('matching','ordering'):
  definition=item.get('responseDefinition') or {}
  for key in ('targets','segments'):
   if key in definition:definition[key]=sorted(definition[key],key=lambda x:x['id'])
 return value
def effects_normalized(rows,before):
 value=deepcopy(rows);old_orders={row['session_item_id'] for row in before.get('private.learning_session_item_option_orders',[])}
 for row in value.get('private.learning_session_item_option_orders',[]):
  if row['session_item_id'] not in old_orders:row['canonical_option_order']=sorted(row['canonical_option_order'])
 return value
def compare_control(control,actual):
 require(control['before']==actual['before'],'serving_control_initial_rows_differ')
 preserved=clocks(control['before'])
 for old,new in zip(control['steps'],actual['steps']):
  old_ids=q.generated_id_map(control['before'],old['rows']);new_ids=q.generated_id_map(actual['before'],new['rows'])
  lhs=normalized(presentation_normalized(old['response'],control['before']),old_ids,preserved)
  rhs=normalized(presentation_normalized(new['response'],actual['before']),new_ids,preserved)
  require(lhs==rhs,'serving_original_response_changed:'+new['action'])
  def rows(value,before,ids):
   return {table:sorted(normalized(values,ids,preserved),key=lambda x:json.dumps(x,sort_keys=True)) for table,values in effects_normalized(value,before).items()}
  require(rows(old['rows'],control['before'],old_ids)==rows(new['rows'],actual['before'],new_ids),'serving_original_effects_changed:'+new['action'])


def control(database,token,session,*,old_helper=None,label):
 claims=compat.claims(token);before=q.protected(database)
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  before_helper=helper_hash(c)
  try:
   if old_helper:c.execute(old_helper)
   initial=q.effect_snapshot(c,claims['sub'],session);steps=[]
   c.execute('SET LOCAL ROLE service_role')
   for action in ('serve','serve','serve','status'):
    response=c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],session,action,Jsonb({'sessionId':session,'expectedMode':None})]).fetchone()[0]
    c.execute('RESET ROLE');rows=q.effect_snapshot(c,claims['sub'],session);steps.append({'action':action,'response':response,'rows':rows});c.execute('SET LOCAL ROLE service_role')
  finally:c.execute('ROLLBACK')
 with database.connect() as c:require(helper_hash(c)==before_helper,'serving_control_helper_not_restored')
 require(q.protected(database)==before,'serving_control_not_fully_rolled_back')
 return {'label':label,'before':initial,'steps':steps,'rolledBack':True,'old4968HelperActuallyUsed':bool(old_helper)}


def upgrade(database):
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();left,right=definitions(old),definitions(new)
 require([name for name in sorted(set(left)|set(right)) if left.get(name)!=right.get(name)]==[HELPER],'serving_upgrade_not_one_helper_only')
 require([RawStream()(x.stmt) for x in parse_sql(old) if not isinstance(x.stmt,CreateFunctionStmt)]==[RawStream()(x.stmt) for x in parse_sql(new) if not isinstance(x.stmt,CreateFunctionStmt)],'serving_upgrade_nonfunction_change')
 before=q.protected(database)
 with database.connect() as c:
  bindings=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()
  actual={row[0]:g.entry_metadata(c,row[0]) for row in bindings}
 with database.connect() as c,c.transaction():c.execute(raw_function(new,HELPER));c.execute("NOTIFY pgrst,'reload schema'")
 with database.connect() as c:
  require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings,'serving_upgrade_changed_entry_binding_rows')
  require(len(bindings)==76 and {row[0]:g.entry_metadata(c,row[0]) for row in bindings}==actual,'serving_upgrade_changed_76_prefixed_entries')
 require(q.protected(database)==before,'serving_upgrade_changed_application_rows')
 return {'oldSqlSha256':OLD_SHA,'changedFunctions':[HELPER],'changedEntryPrefixes':0,'all76BindingRowsOidAclSettingsBodiesUnchanged':True,'allApplicationRowsUnchanged':True,'helperOnlyUpgrade':True}


def verify_question(database,response):
 if response.get('complete'):return
 item=response['item'];kind=item['type'];sid=response['sessionItemId']
 require(response['session']['position']>=1 and response['session']['answered']<response['session']['total'],'serving_position_contract_invalid')
 with database.connect() as c:
  require(c.execute('SELECT count(*) FROM public.student_item_exposure_events WHERE session_item_id=%s',[sid]).fetchone()==(1,),'serving_exposure_not_exactly_one')
  if kind=='single_choice':
   row=c.execute('SELECT canonical_option_order FROM private.learning_session_item_option_orders WHERE session_item_id=%s',[sid]).fetchone();require(row is not None,'serving_canonical_order_not_persisted')
   canonical={key:content for key,content in c.execute('SELECT option_key,content_hy FROM public.item_options WHERE item_id=%s',[item['id']])}
   options=item['options'];require(len(options)==len(canonical)==len(row[0]) and set(row[0])==set(canonical),'serving_option_permutation_invalid')
   require([o['display_order'] for o in options]==list(range(1,len(options)+1)),'serving_option_positions_invalid')
   require([o['content_hy'] for o in options]==[canonical[key] for key in row[0]],'serving_public_options_do_not_match_saved_mapping')
   require([o['option_key'] for o in options]==[chr(65+n) for n in range(len(options))],'serving_public_option_keys_invalid')
  if kind in fixture.DEFINITIONS:
   definition=item.get('responseDefinition');require(definition and definition['schemaVersion']==fixture.DEFINITIONS[kind]['schemaVersion'],'serving_response_contract_missing')
   if kind in ('matching','ordering'):
    expected=c.execute('SELECT private.present_arrangement_definition(%s,%s::jsonb,%s)',[kind,Jsonb(fixture.DEFINITIONS[kind]),sid]).fetchone()[0]
    require(definition==expected,'serving_arrangement_not_stable_for_its_actual_assignment')


def during_apply(database,base,stack,admin,first,target,token,session,expected,*,label,own_status=False):
 student=compat.claims(token)['sub'];common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);payload=core.commit_payload(common,observed)
 before=q.snapshot(database,student,session)
 with database.connect() as c:a_students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 originals=q.originals(database,a_students);steps=[]
 with database.connect() as executor:
  g.begin(executor);executor.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=core.service_in_transaction(executor,admin,'commit',payload);executor.execute('RESET ROLE');held=g.registry(executor);marker=g.marker(executor)
   global_key,a_key=g.gate_keys(executor,first['programme']);require(global_key in held['sharedKeys'] and a_key in held['exclusiveKeys'] and global_key not in held['exclusiveKeys'],'serving_A_gate_not_scoped')
   for action in ('serve','serve','serve','status'):
    endpoint='get-session-item' if action=='serve' else 'get-mastery-check-status'
    status,response=fixture.call(base,stack,token,endpoint,{'sessionId':session});require(status==200,'native_serving_refused:'+label+':'+action+':'+str(status)+':'+str(response.get('error')))
    if action=='serve':verify_question(database,response)
    steps.append({'action':action,'response':response,'rows':q.snapshot(database,student,session)})
   current_session=next(row for row in before['public.learning_sessions'] if row['id']==session)
   already_complete=current_session['status']=='completed'
   serve_completed=bool(steps[0]['response'].get('complete')) and not already_complete
   if not serve_completed:require(steps[0]['response']==steps[1]['response'],'serving_repeat_changed_actual_question_or_presentation')
   else:require(steps[1]['response'].get('complete'),'serve_completion_not_retained_on_poll')
   require(steps[1]['response']==steps[2]['response'],'later_completed_or_pending_poll_changed_response')
   for table in ('public.learning_session_items','public.student_item_exposure_events','private.learning_session_item_option_orders','public.learning_response_drafts'):
    require(steps[0]['rows'][table]==steps[1]['rows'][table]==steps[2]['rows'][table],'serving_repeat_duplicated_or_changed_assignment:'+table)
   actual={'before':before,'steps':steps};compare_control(expected,actual)
   require(executor.execute('SELECT txid_current()').fetchone()[0]==marker['fullTransactionId'],'A_ended_before_B_delivery')
   require(executor.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'serving_left_learner_attestations')
   if own_status:
    claims=compat.claims(token);executor.execute('SET LOCAL ROLE service_role')
    value=executor.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],session,'status',Jsonb({'sessionId':session,'expectedMode':None})]).fetchone()[0]
    executor.execute('RESET ROLE');require(value['session']['id']==session and q.snapshot(database,student,session)==steps[-1]['rows'],'sealed_own_status_changed_B_rows')
    require(g.marker(executor)['phase']=='sealed','own_status_reopened_apply_marker')
   executor.execute('COMMIT')
  finally:executor.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(q.snapshot(database,student,session)==steps[-1]['rows'] and q.originals(database,a_students)==originals,'serving_forward_reverse_changed_original_or_latest_B')
 complete=bool(steps[0]['response'].get('complete'))
 if complete and already_complete:require(all(step['rows']==before for step in steps),'completed_serve_or_status_mutated_rows')
 if serve_completed:require(all(step['rows']==steps[0]['rows'] for step in steps[1:]),'serve_terminal_poll_mutated_completed_state')
 return {'label':label,'mode':steps[0]['response']['session'].get('mode'),'publicType':steps[0]['response'].get('item',{}).get('type'),
 'complete':complete,'response':steps[0]['response'],'fullOriginalControlResponseAndEffectsMatchWithDeclaredPresentationNormalizations':True,
 'freshOptionComparison':'Content/permutation/position plus exact persisted canonical mapping; fresh RNG order not equated across rollback and actual.',
 'dynamicArrangementComparison':'Only targets/segments array order for newly generated LSI may differ across controls; actual assignment definition and repeated response are exact.',
 'actualRepeatedResponseExact':not serve_completed,'subsequentCompletedOrPendingPollResponsesExact':True,'serveDrivenCompletionHasOriginalDistinctFirstAndCompletedPollShapes':serve_completed,
 'repeatedAssignmentExposureOptionsAndDraftRowsExact':True,'generationMatchesOriginalNotClaimedReadOnly':not complete,
 'completedPollProtectedRowsUnchanged':complete and already_complete,'sealedOwnStatusAllowedWithoutMutation':own_status,'BCommittedWhileAOuterTransactionOpen':True,
 'originalAAndLatestBPreservedThroughForwardReverse':True,'forwardReceipt':result['receipt'],'reverseReceipt':back['receipt'],
 'functionalHeldApplyOnly':True,'latencyOrConcurrencySloClaimed':False}


def late_failure_and_own_firewall(database,base,stack,admin,first,target,token,session):
 student=compat.claims(token)['sub'];before_catalogue=catalogue(database)
 with database.connect() as c,c.transaction():
  c.execute("CREATE FUNCTION private.serving_fixture_late_refusal() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$BEGIN IF NEW.session_id='"+session+"'::uuid THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';END IF;RETURN NEW;END;$f$")
  c.execute('REVOKE ALL ON FUNCTION private.serving_fixture_late_refusal() FROM PUBLIC,anon,authenticated,service_role')
  c.execute('CREATE TRIGGER zzzzzy_serving_fixture_late_refusal AFTER INSERT ON public.student_item_exposure_events FOR EACH ROW EXECUTE FUNCTION private.serving_fixture_late_refusal()')
 try:
  common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);before=q.snapshot(database,student,session)
  with database.connect() as holder:
   g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
   try:
    core.service_in_transaction(holder,admin,'commit',core.commit_payload(common,observed))
    status,value=fixture.call(base,stack,token,'get-session-item',{'sessionId':session})
    require(status==503 and value=={'error':'learning_context_service_unavailable'},'serving_late_fault_not_sanitized_busy')
    require(q.snapshot(database,student,session)==before,'late_failed_serve_left_assignment_exposure_order_or_generation')
   finally:holder.execute('ROLLBACK')
 finally:
  with database.connect() as c,c.transaction():c.execute('DROP TRIGGER zzzzzy_serving_fixture_late_refusal ON public.student_item_exposure_events');c.execute('DROP FUNCTION private.serving_fixture_late_refusal()')
  require(catalogue(database)==before_catalogue,'serving_fault_catalogue_not_restored')
 claims=compat.claims(token);common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common)
 def own(c):
  c.execute('SET LOCAL ROLE service_role')
  c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],session,'serve',Jsonb({'sessionId':session,'expectedMode':None})])
 own_denied=g.own_transaction_denial(database,admin,core.commit_payload(common,observed),own,immediate_after=True)
 return {'controlledAfterExposureInsertRefusal':True,'failedServeAllBRowsRolledBack':True,'existingGuardsDisabled':False,'catalogueRestored':True,'ownSealedApplyServeDeniedAfterImmediateFinalizer':own_denied}


def exclusions(database,base,stack,admin,first,target,tokens,other,b_token,b_session,b_context,control_context,saved):
 same_token=tokens[control_context['studentId']]
 same=fixture.launch(base,stack,same_token,control_context,'diagnostic')['session']['id']
 common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);before=q.protected(database);results=[]
 with database.connect() as holder:
  g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(holder,admin,'commit',core.commit_payload(common,observed))
   for label,token,endpoint,body in [
    ('sameProgramme',tokens[first['studentId']],'get-session-item',{'sessionId':saved[first['studentId']]['baseline']}),
    ('samePersonOtherProgramme',same_token,'get-session-item',{'sessionId':same}),
    ('launchStillGlobal',b_token,'start-learning-session',{**fixture.selection(b_context),'mode':'practice'}),
    ('helpStillGlobal',b_token,'get-remediation-help',{'sessionId':b_session,'sessionItemId':str(uuid4()),'hintState':{'level':0,'afterAnswer':False}})]:
    status,value=fixture.call(base,stack,token,endpoint,body);require(status==503 and value=={'error':'learning_context_service_unavailable'},'serving_excluded_route_not_busy:'+label+':'+str(status));results.append({'case':label,'status':status,'error':value['error']})
   status,value=fixture.call(base,stack,tokens[first['studentId']],'get-session-item',{'sessionId':b_session});require(status in(403,404,503),'foreign_serving_not_refused');results.append({'case':'foreignStudent','status':status,'error':value.get('error')})
   results.append({'case':'missingSavedRoot',**g.expect_error(database,lambda c:c.execute('SELECT private.ct_existing_operation_entry(%s,%s,%s)',[compat.claims(b_token)['sub'],str(uuid4()),'serve']),{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 require(q.protected(database)==before,'serving_exclusions_mutated_application_rows')
 # A completed read is still an admitted A operation, although it writes zero
 # protected rows. It must exclude an A APPLY before that APPLY's mutations.
 claims=compat.claims(tokens[first['studentId']]);session=saved[first['studentId']]['baseline'];observed,_=q.ready(base,stack,admin,common)
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role')
   for action in ('serve','status'):
    value=c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],session,action,Jsonb({'sessionId':session,'expectedMode':None})]).fetchone()[0]
    if action=='serve':require(value.get('complete'),'A_completed_serve_not_complete')
   c.execute('RESET ROLE')
   dml=c.execute("SELECT coalesce(sum(n_tup_ins+n_tup_upd+n_tup_del),0)::bigint FROM pg_stat_xact_all_tables WHERE schemaname||'.'||relname=ANY(%s::text[])",[g.relation_names()]).fetchone()[0]
   require(dml==0,'completed_read_entry_wrote_protected_rows')
   q.call(base,stack,admin,'commit',core.commit_payload(common,observed),database=database,expected=503,error='curriculum_transition_busy')
  finally:c.execute('ROLLBACK')
 require(q.protected(database)==before,'completed_read_entry_changed_application_rows')
 return {'cases':results,'allApplicationRowsUnchanged':True,'completedServeAndStatusEntryProtectedDml':0,'completedAReadExcludedAApply':True,'samePersonAvailabilityNotClaimed':True}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'serving_old_pin_changed');require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'serving_baseline_manifest_changed')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir()
 run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip();old_helper=raw_function((ROOT/OLD_SQL).read_text(),HELPER)
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],
 'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
 'scope':'Existing native next-question/status only. Answers used as ordinary fixture progression reuse prior qualification. No launches/media journeys/600/SLO/production clearance.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-serving-fence-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan);proof['machine']=q.capacity.machine(database)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with fixture.seed_native_formats() as seed_proof:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['nativeFormatFixture']=seed_proof;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    b_account,b_context=core.add_fresh_learner(database,roles,control_context);admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token;b_token=tokens[b_account['id']]
     saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,warmup=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=warmup
     session=fixture.launch(base,stack,b_token,b_context,'diagnostic')['session']['id']
     with database.connect() as c,c.transaction():
      config=c.execute('SELECT to_jsonb(t) FROM private.assessment_presentation_configuration t ORDER BY config_key').fetchall()
      first_lsi=c.execute('SELECT id FROM public.learning_session_items WHERE session_id=%s ORDER BY ordinal LIMIT 1',[session]).fetchone()[0]
      require(c.execute('SELECT count(*) FROM public.student_item_exposure_events WHERE session_item_id=%s',[first_lsi]).fetchone()==(0,),'fresh_presentation_question_already_exposed')
      reset=c.execute('DELETE FROM private.learning_session_item_option_orders WHERE session_item_id=%s',[first_lsi]).rowcount
      require(c.execute('SELECT count(*) FROM private.learning_session_item_option_orders WHERE session_item_id=%s',[first_lsi]).fetchone()==(0,),'guarded_owned_presentation_reset_failed')
     initial=control(database,b_token,session,label='actual old4968 fresh first-question/repeat/status before helper upgrade')
     (private/'old-first-control.json').write_text(json.dumps(initial,indent=2,default=str)+'\n');proof['upgrade']=upgrade(database);proof['ownedUnservedPresentationReset']={'rowsRemoved':reset,'originalGuardsEnabled':True,'rngConfigurationChanged':False}
     check('actual old4968 serving control rolls back; only operation helper upgrades with all76 entry bindings and application rows unchanged')
     proof['lateFailureAndOwnFirewall']=late_failure_and_own_firewall(database,base,stack,admin_token,first,target,b_token,session)
     check('late serving failure rolls back option/exposure/generation rows and sealed own APPLY still denies delivery writes')
     proof['deliveries']=[];proof['completionObservations']=[]
     def deliver(sid,label,expected=None,own_status=False):
      expected=expected or control(database,b_token,sid,old_helper=old_helper,label='old4968 helper restored only inside rollback transaction')
      record=during_apply(database,base,stack,admin_token,first,target,b_token,sid,expected,label=label,own_status=own_status);proof['deliveries'].append(record)
      (private/(label+'-control.json')).write_text(json.dumps(expected,indent=2,default=str)+'\n');return record['response']
     def mode(sid,name,correctness,initial_control=None):
      for index,correct in enumerate(correctness):
       question=deliver(sid,name+'-'+str(index+1),expected=initial_control if index==0 else None,own_status=name=='diagnostic' and index==0)
       require(not question.get('complete'),'serving_mode_completed_before_expected_question:'+name)
       revision=None
       if question['item']['type'] in fixture.DEFINITIONS:
        _,draft=fixture.save_draft(base,stack,b_token,sid,question,correct=correct);revision=draft['draftRevision']
       fixture.answer(base,stack,b_token,sid,question,correct=correct,draft_revision=revision)
      completed=deliver(sid,name+'-completed');require(completed.get('complete'),'native_serving_mode_not_completed:'+name);proof['completionObservations'].append({'mode':completed['session']['mode'],'complete':True})
     mode(session,'diagnostic',[True,True],initial)
     for name,answers in [('practice',[True,True]),('mastery_check',[True,False]),('chapter_review',[True,True]),('mastery-retry',[True,True])]:
      actual='mastery_check' if name=='mastery-retry' else name;sid=fixture.launch(base,stack,b_token,b_context,actual)['session']['id']
      if name=='practice':
       with database.connect() as c:require(c.execute('SELECT count(*) FROM public.learning_session_items WHERE session_id=%s',[sid]).fetchone()==(0,),'practice_fault_requires_real_lazy_unassigned_session')
       proof['practiceLateFailureAndOwnFirewall']=late_failure_and_own_firewall(database,base,stack,admin_token,first,target,b_token,sid)
      mode(sid,name,answers)
     kinds={row['publicType'] for row in proof['deliveries'] if row['publicType']};modes={row['mode'] for row in proof['deliveries']}
     require(kinds==set(fixture.SUPPORTED_NATIVE_FORMATS) and modes==set(fixture.MODES),'serving_modes_or_formats_uncovered')
     proof['nativeCoverage']={'modes':sorted(modes),'formats':sorted(kinds),'fullCrossProductClaimed':False,'answersAreReusedOrdinaryProgressionNotNewAnswerQualification':True}
     check('real held-A first/current/next/completed serving covers four native modes and six formats with stable actual presentation and original rollback-control effects')
     terminal=fixture.positive(base,stack,b_token,'start-learning-session',{**fixture.selection(b_context),'mode':'practice','targetSkillId':b_context['skill']})
     require(terminal.get('session',{}).get('id'),'serving_terminal_real_practice_session_not_created')
     terminal_question=deliver(terminal['session']['id'],'practice-earned-mastery-terminal');require(terminal_question.get('complete') and terminal_question.get('summary',{}).get('reason')=='mastery_reached','serving_terminal_did_not_use_naturally_earned_mastery')
     proof['practiceServeDrivenCompletion']={'realExplicitTargetLaunchOutsideApply':True,'naturallyEarnedMasteryOnly':True,'complete':True,'reason':'mastery_reached'}
     proof['excludedRoutes']=exclusions(database,base,stack,admin_token,first,target,tokens,other,b_token,session,b_context,control_context,saved)
     check('naturally earned practice completion works on serve; completed zero-DML reads and same-programme/person/global fallback entries retain exclusion')
     with database.connect() as c:require(c.execute('SELECT to_jsonb(t) FROM private.assessment_presentation_configuration t ORDER BY config_key').fetchall()==config,'serving_changed_original_rng_configuration')
     replay,_=q.call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'serving_upgrade_changed_old_committed_receipt')
     proof['oldApplyReceiptReplayExact']=True;proof['mandatoryCatalogue']=q.catalogue_assertions(database);expected_catalogue=catalogue(database)
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'serving_auth_logout_failed')
    with database.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'serving_auth_or_resource_proofs_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'serving_apply_personal_permits_survived')
    require(catalogue(database)==expected_catalogue,'serving_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'serving_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'serving_owned_network_survived')
   media_spec=importlib.util.spec_from_file_location('owned_serving_media',ROOT/MEDIA);media=importlib.util.module_from_spec(media_spec);media_spec.loader.exec_module(media)
   proof['mediaFallback']=media.qualify_media_fallback(plan,bundle,private/'media',run,source,helpers=SimpleNamespace(core=core,require=require,g=g,a=a,compat=compat,reversal=q.reversal,protected=q.protected,scenario=fixture))
   check('separate real pilot media fixture keeps serving globally excluded while native status remains available without a playback journey')
  require(not scratch.exists(),'serving_bundle_survived');require(proof['runnerSources']==hashes(),'serving_sources_changed_during_execution')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'serving_edge_input_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('owned source/catalogue/session/resource cleanup is exact; no prior suite or production activity was run')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local serving-fence qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
