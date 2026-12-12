#!/usr/bin/env python3
"""Qualify saved-empty-draft hint admission on owned local providers only.

Main and --policy-disabled-only produce independent receipts. Prior source and
evidence stay exact. Native API overlap uses NOWAIT person exclusion, not a
claim of blocking latency, browser behavior or production acceptance.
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
import secrets
import subprocess
import tempfile
import traceback

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_scoped_help_helpers',ROOT/'tests/curriculum-transition-help-fence-integration.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
l,r,s,q,core,require,g,a,compat,fixture=h.l,h.r,h.s,h.q,h.core,h.require,h.g,h.a,h.compat,h.fixture
SELF='tests/curriculum-empty-draft-hints-integration.py'
PROPOSAL='supabase/proposals/learning-help/empty-draft.sql'
PRIVATE='private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)'
PURE='private.learning_response_draft_is_blank(text,jsonb,jsonb)'
BASELINE=Path('/workspace/work/sprint-18/empty-draft-hints/evidence/baseline-manifest.json')
BASELINE_SHA='7740f9bdb069a508fb051b2189c76d1b677e6b9e20e33c7b36e8f0794a212007'
PRIOR='docs/evidence/sprint-18-scoped-help-provider-20261211.json'
PRIOR_SHA='d618af4eea74140a068d0c60cb955d4be2c6349600d0ceef0db5cf8ed5349bfa'
RUNTIME='supabase/functions/_shared/governed-learning-runtime.mjs'
ERROR='pre_answer_help_requires_blank_draft'
FILES=tuple(dict.fromkeys((*h.FILES,SELF,PROPOSAL,PRIOR)))
WHITESPACE=' \t\n\u00a0\ufeff'


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def protected(database):return h.protected(database)
def snap(database,token,context):return h.read_snapshot(database,token,context)
def model_rows(database,context):
 with database.connect() as c:return [row[0] for row in c.execute('SELECT to_jsonb(t) FROM public.learning_model_configurations t WHERE id IN(SELECT learning_model_configuration_id FROM public.learning_model_runtime_bindings WHERE curriculum_release_id=%s)',[context['release']])]
def reused():
 data=(ROOT/PRIOR).read_bytes();require(hashlib.sha256(data).hexdigest()==PRIOR_SHA,'empty_draft_prior_help_receipt_changed');prior=json.loads(data)
 require(prior['passed'] and len(prior['runnerSources'])==88,'empty_draft_prior_help_incomplete')
 changed={name for name,value in prior['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=value}
 require(changed=={RUNTIME},'empty_draft_unexpected_previous_input_drift:'+str(sorted(changed)))
 return {'path':PRIOR,'sha256':PRIOR_SHA,'priorPassedGroups':len(prior['checks']),'priorInputs':88,'unchangedInputs':87,'declaredChangedInputs':sorted(changed),
  'superseded':'The old configured-but-unenforced saved-draft gap is deliberately fixed. Unchanged guide/charge/grading, programme exclusion, media/legacy limits and history evidence are reused.'}


@contextmanager
def seeded_policy(disabled):
 import staging_assessments
 with l.ordinary_native_seed() as native:
  original=staging_assessments.seed_assessments;changed=[]
  def seed(connection,school,ids,insert,now,**options):
   def adapted(table,**row):
    if disabled and school['label']=='B' and table=='learning_model_configurations':
     value=deepcopy(row['configuration'].obj);require(value['hinting']['preAnswerHelpRequiresBlankDraft'] is True,'false_policy_fixture_original_flag_changed')
     value['hinting']['preAnswerHelpRequiresBlankDraft']=False;row['configuration']=Jsonb(value);changed.append(str(row['id']))
    return insert(table,**row)
   return original(connection,school,ids,adapted,now,**options)
  staging_assessments.seed_assessments=seed
  try:yield {'ordinaryFixture':native,'policyDisabledBeforeOriginalInsert':disabled,'changedModelIds':changed,'publishedModelsRewritten':False}
  finally:staging_assessments.seed_assessments=original
  require(len(changed)==(1 if disabled else 0),'false_policy_fixture_wrong_insert_count')


def representation(question,*,populated=False,whitespace=False,zero=False):
 kind=question['item']['type'];definition=question['item']['responseDefinition'];blank=WHITESPACE if whitespace else ''
 if kind=='typed_fields':
  values={field['id']:blank for field in definition['fields']}
  if populated:values[definition['fields'][0]['id']]='0'
  return {'schemaVersion':definition['schemaVersion'],'fields':values}
 if kind=='matching':
  values={field['id']:'' for field in definition['sources']}
  if populated:values[definition['sources'][0]['id']]=definition['targets'][0]['id']
  return {'schemaVersion':definition['schemaVersion'],'pairs':values}
 if kind=='ordering':
  values=['']*len(definition['segments'])
  if populated:values[0]=definition['segments'][0]['id']
  return {'schemaVersion':definition['schemaVersion'],'sequence':values}
 if kind=='exact_number':return {'schemaVersion':definition['schemaVersion'],'value':('0' if zero else '-') if populated else blank}
 raise RuntimeError('empty_draft_fixture_unknown_capability')
def saved_state(database,question):
 with database.connect() as c:
  li=c.execute('SELECT hint_level_used,answered_at IS NOT NULL FROM public.learning_session_items WHERE id=%s',[question['sessionItemId']]).fetchone()
  row=c.execute('SELECT response,revision FROM public.learning_response_drafts WHERE session_item_id=%s',[question['sessionItemId']]).fetchone()
 return {'level':li[0],'after':li[1],'response':row[0] if row else None,'revision':row[1] if row else 0,'exists':row is not None}
def draft_body(session,question,response,revision):
 return {'sessionId':session,'sessionItemId':question['sessionItemId'],'itemId':question['item']['id'],'response':response,'saveDraft':True,'draftRevision':revision}
def draft_sql(c,token,session,question,response,revision):
 claims=compat.claims(token);payload=fixture.sql_payload(draft_body(session,question,response,revision),question['session']['mode'])
 return c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,\'draft\',%s::jsonb)',[claims['sub'],claims['session_id'],session,Jsonb(payload)]).fetchone()[0]
def save(database,base,stack,token,session,question,response):
 old=saved_state(database,question);value=fixture.positive(base,stack,token,fixture.endpoint_for(question['session']['mode']),draft_body(session,question,response,old['revision']))
 actual=saved_state(database,question);require(value['draftRevision']==old['revision']+1==actual['revision'] and actual['response']==response,'ordinary_clear_or_populated_draft_not_saved_exactly')
 return actual
def deny(database,base,stack,token,context,request,*,error=ERROR):
 before=snap(database,token,context);status,response=fixture.call(base,stack,token,'get-remediation-help',request)
 require(status==409 and response=={'error':error},'saved_draft_help_not_refused:'+str(status)+':'+str(response.get('error')))
 require(snap(database,token,context)==before,'refused_saved_draft_help_changed_draft_charge_exposure_generation_or_history')
 return {'httpStatus':409,'error':error,'allDraftHintEventExposureGenerationAttemptGuideAndHistoryRowsUnchanged':True}
def control(database,token,context,steps,old_body=None):
 result=h.sql_control(database,token,context,steps,[old_body] if old_body else [])
 result.pop('actualOldCadaCandidateInstalled',None);result.pop('oldCadaHelperAndGuardedRecordersRestoredInsideRollback',None)
 result['originalOwnerPrivateBodyRestoredInsideRollback']=bool(old_body)
 result['currentProposalBodyActuallyUsed']=not bool(old_body)
 return result
def blank_control(database,token,context,request,old_body):return control(database,token,context,[('blankOrPostError',request,200)],old_body)
def compare_success(database,token,context,request,response,control,before):
 after=snap(database,token,context);l.compare_control({'before':control['before'],'after':control['steps'][0]['rows'],'response':control['steps'][0]['response']},response,after)
 with database.connect() as c:h.verify_charge(c,before,after,request,response,'skill' if response['guideScope']=='skill' else 'template')
 return after


def old_counterexample(database,token,context,session,question):
 before=protected(database);student=compat.claims(token)['sub']
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role');draft_sql(c,token,session,question,representation(question,populated=True),0);c.execute('RESET ROLE')
   populated=h.snapshot(c,student,context);c.execute('SET LOCAL ROLE service_role');response=h.help_sql(c,token,h.body(session,question['sessionItemId'],0));c.execute('RESET ROLE')
   after=h.snapshot(c,student,context);require(response['level']==1 and populated['public.learning_response_drafts'],'old_populated_draft_counterexample_missing');h.verify_charge(c,populated,after,h.body(session,question['sessionItemId'],0),response,'skill')
  finally:c.execute('ROLLBACK')
 require(protected(database)==before,'old_populated_counterexample_not_rolled_back')
 return {'actualOldOwnerPrivateBodyBeforeProposal':True,'nativePublicDraftAndHelpRpc':True,'storedPopulatedDraftPreviouslyAllowedHelp':True,'oneRealChargeInsideRollback':True,'wholeTransactionRolledBack':True}


def install(database):
 before=protected(database)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');old_body=c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[PRIVATE]).fetchone()[0];old_private=g.entry_metadata(c,PRIVATE)
  bindings=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(bindings)==78,'empty_draft_existing78_gap')
  entries={row[0]:g.entry_metadata(c,row[0]) for row in bindings};tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/PROPOSAL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');current=g.entry_metadata(c,PRIVATE)
  require(current['oid']==old_private['oid'] and current['metadata']==old_private['metadata'] and current['sourceSha256']!=old_private['sourceSha256'],'empty_draft_private_body_metadata_or_delta_wrong')
  require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings,'empty_draft_changed78_binding_rows')
  require({row[0]:g.entry_metadata(c,row[0]) for row in bindings}==entries,'empty_draft_changed78_guarded_business_bodies_or_metadata')
  require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'empty_draft_changed_original105_schema_guards')
  for role in ('anon','authenticated','service_role'):require(not c.execute("SELECT has_function_privilege(%s,%s,'EXECUTE')",[role,PURE]).fetchone()[0],'blank_predicate_exposed_to_runtime')
  installed_private=current
 with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/PROPOSAL).read_text())
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  require(g.entry_metadata(c,PRIVATE)==installed_private,'empty_draft_installer_not_idempotent')
  require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings,'empty_draft_second_install_changed_entry_bindings')
 require(protected(database)==before,'empty_draft_install_changed_application_rows')
 return old_body,{'ownerPrivateBody':PRIVATE,'oldBodySha256':old_private['sourceSha256'],'newBodySha256':current['sourceSha256'],'ownerPrivateOidAclSettingsDefaultsExact':True,
  'all78OriginalGuardedAndBusinessHashesBindingRowsOidAclExact':True,'all105TableAndTriggerMetadataExact':True,'applicationRowsUnchanged':True,'newPurePredicateOwnerOnly':True,'secondInstallIdempotentWithExactPrivateBodyAndEntryRows':True}


def installer_drift_controls(database):
 """Two owner-only rollback probes; no altered body/metadata survives."""
 before=protected(database);catalogue=s.catalogue(database)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');metadata={identity:g.entry_metadata(c,identity) for identity in (PRIVATE,PURE)}
 cases=[]
 for kind,expected in [('targetSource','learning_help_empty_draft_target_source_drift'),('helperMetadata','learning_help_empty_draft_helper_drift')]:
  error=None
  with database.connect() as c:
   g.begin(c);c.execute('SET LOCAL search_path=pg_catalog')
   try:
    if kind=='targetSource':
     definition=c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[PRIVATE]).fetchone()[0]
     source=c.execute('SELECT prosrc FROM pg_proc WHERE oid=%s::regprocedure',[PRIVATE]).fetchone()[0]
     require('\nAS ' in definition,'installer_drift_function_header_shape_changed')
     header=definition.split('\nAS ',1)[0]
     c.execute(sql.SQL('{}\nAS {};').format(sql.SQL(header),sql.Literal(source+'\n-- Owned rollback-only installer source drift probe.\n')))
    else:c.execute('ALTER FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb) VOLATILE')
    c.execute((ROOT/PROPOSAL).read_text())
   except psycopg.Error as failed:error={'sqlstate':failed.sqlstate,'message':failed.diag.message_primary}
   finally:c.execute('ROLLBACK')
  require(error is not None and error['message']==expected,'installer_drift_not_refused:'+str(error))
  with database.connect() as c:
   c.execute('SET search_path=pg_catalog');require({identity:g.entry_metadata(c,identity) for identity in (PRIVATE,PURE)}==metadata,'installer_drift_probe_changed_function_metadata')
  require(protected(database)==before and s.catalogue(database)==catalogue,'installer_drift_probe_not_full_restore')
  cases.append({'case':kind,'error':error,'unknownSourceOrMetadataRefused':True,'allApplicationAndCatalogueMetadataRestored':True})
 return {'mainModeOnly':True,'rollbackControls':cases,'publishedOrRuntimeDataChanged':False}


def predicates(database,questions):
 spaces=['\u0009','\u000a','\u000b','\u000c','\u000d',' ','\u00a0','\u1680',*[chr(x) for x in range(0x2000,0x200b)],'\u2028','\u2029','\u202f','\u205f','\u3000','\ufeff']
 cases=0
 with database.connect() as c:
  for question in questions:
   kind=question['item']['type'];definition=question['item']['responseDefinition']
   for response,expected in [(representation(question),True),(representation(question,populated=True),False)]:
    require(c.execute('SELECT private.learning_response_draft_is_blank(%s,%s::jsonb,%s::jsonb)',[kind,Jsonb(definition),Jsonb(response)]).fetchone()[0] is expected,'blank_predicate_wrong_for_valid_draft');cases+=1
   if kind in ('typed_fields','exact_number'):
    for space in spaces:
     response=representation(question,whitespace=True)
     if kind=='typed_fields':response['fields']={key:space for key in response['fields']}
     else:response['value']=space
     require(c.execute('SELECT private.learning_response_draft_is_blank(%s,%s::jsonb,%s::jsonb)',[kind,Jsonb(definition),Jsonb(response)]).fetchone()[0] is True,'blank_predicate_js_trim_mismatch');cases+=1
 return {'ownerSqlPredicateCases':cases,'allEcmAscriptTrimCharactersCovered':True,'validPartialPopulatedDraftsAreNotBlank':True,'notANativeEndpointCrossProduct':True}


def save_first_overlap(database,base,stack,token,context,session,question):
 before=snap(database,token,context);state=saved_state(database,question)
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role');result=draft_sql(c,token,session,question,representation(question,populated=True),state['revision']);c.execute('RESET ROLE')
   status,response=fixture.call(base,stack,token,'get-remediation-help',h.body(session,question['sessionItemId'],state['level']))
   require(status==503 and response=={'error':'learning_context_service_unavailable'},'draft_first_overlap_not_person_busy');require(snap(database,token,context)==before,'refused_overlap_help_mutated_committed_rows');c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 denied=deny(database,base,stack,token,context,h.body(session,question['sessionItemId'],state['level']))
 return {'nativeDraftCreatorCommitted':True,'overlappingEdgeHelpHttpStatus':503,'thenPersistedPopulatedHelpRefusal':denied,'draftRevision':result['draftRevision'],'controlledPersonExclusionNotBlockingWait':True}


def help_first_overlap(database,base,stack,token,context,session,question,old_body):
 state=save(database,base,stack,token,session,question,representation(question,whitespace=True));request=h.body(session,question['sessionItemId'],state['level']);before=snap(database,token,context);control=blank_control(database,token,context,request,old_body)
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role');response=h.help_sql(c,token,request);c.execute('RESET ROLE')
   status,value=fixture.call(base,stack,token,fixture.endpoint_for(question['session']['mode']),draft_body(session,question,representation(question,populated=True),state['revision']))
   require(status==503 and value=={'error':'learning_context_service_unavailable'},'help_first_overlap_draft_not_person_busy');require(snap(database,token,context)==before,'refused_overlap_draft_mutated_committed_rows');c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 after=compare_success(database,token,context,request,response,control,before);require(saved_state(database,question)['revision']==state['revision'],'help_changed_whitespace_draft_revision')
 saved=save(database,base,stack,token,session,question,representation(question,populated=True));require(saved['revision']==state['revision']+1,'draft_retry_revision_not_preserved')
 refused=deny(database,base,stack,token,context,h.body(session,question['sessionItemId'],response['level']))
 return {'nativeEmptyWhitespaceHelpCreatorCommitted':True,'overlappingEdgeDraftHttpStatus':503,'retryDraftAcceptedAtOriginalRevision':True,'subsequentPopulatedHelpRefused':refused,'fullBlankOldControlEffectsMatch':True,'controlledPersonExclusionNotBlockingWait':True}


def format_case(database,base,stack,admin,first,target,token,context,session,question,old_body,*,already_populated=False):
 kind=question['item']['type'];initial=saved_state(database,question)
 absent_tested=False
 if not initial['exists']:
  control(database,token,context,[('currentGuardNoSavedDraft',h.body(session,question['sessionItemId'],initial['level']),200)]);absent_tested=True
 if not already_populated:save(database,base,stack,token,session,question,representation(question,populated=True))
 current=saved_state(database,question);payload=l.apply_payload(database,base,stack,admin,first,target)
 with database.connect() as c:a_students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=q.originals(database,a_students);checks=[]
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='20s'")
  try:
   applied=core.service_in_transaction(c,admin,'commit',payload);c.execute('RESET ROLE');mark=g.marker(c)
   checks.append(deny(database,base,stack,token,context,h.body(session,question['sessionItemId'],current['level'])))
   checks.append(deny(database,base,stack,token,context,h.body(session,question['sessionItemId'])))
   if kind=='typed_fields':checks.append(deny(database,base,stack,token,context,{**h.body(session,question['sessionItemId'],current['level']),'response':{},'draftRevision':0}))
   if kind=='exact_number':
    current=save(database,base,stack,token,session,question,representation(question,populated=True,zero=True));checks.append(deny(database,base,stack,token,context,h.body(session,question['sessionItemId'],current['level'])))
   cleared=save(database,base,stack,token,session,question,representation(question));before=snap(database,token,context);request=h.body(session,question['sessionItemId'],cleared['level']);old_control=blank_control(database,token,context,request,old_body)
   response=fixture.positive(base,stack,token,'get-remediation-help',request);after=compare_success(database,token,context,request,response,old_control,before)
   unchanged=saved_state(database,question);require(unchanged['exists'] and unchanged['revision']==cleared['revision'] and unchanged['response']==cleared['response'],'empty_draft_help_deleted_or_revised_saved_row')
   checks.append(deny(database,base,stack,token,context,request,error='hint_state_conflict'))
   whitespace_case=False
   if kind=='exact_number':
    white=save(database,base,stack,token,session,question,representation(question,whitespace=True));white_request=h.body(session,question['sessionItemId'],white['level']);white_before=snap(database,token,context);old=blank_control(database,token,context,white_request,old_body)
    white_response=fixture.positive(base,stack,token,'get-remediation-help',white_request);after=compare_success(database,token,context,white_request,white_response,old,white_before);whitespace_case=True
   require(c.execute('SELECT txid_current()').fetchone()[0]==mark['fullTransactionId'],'A_ended_before_draft_guard_case');c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 a.durable_receipt(database,applied,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(snap(database,token,context)==after and q.originals(database,a_students)==original,'empty_draft_case_forward_reverse_changed_history_or_latest_B')
 return {'format':kind,'partialPopulatedDraftPersistedNormally':True,'absentDraftAllowedInNativeRollbackControl':absent_tested,'refusals':checks,'clearSavedWithIncreasingRevision':True,'sameHintStateAllowsChargeAfterClear':True,
  'emptyRowAndRevisionPreservedByHelp':True,'blankHelpFullOldPrivateBodyEffectsMatch':True,'whitespaceEmptyNativeSuccess':whitespace_case,
  'actualHeldDisjointAApply':True,'latestBAndOriginalResultsPreservedThroughForwardReverse':True,'forwardReceipt':applied['receipt'],'reverseReceipt':back['receipt']}


def answer_refreshed(database,base,stack,token,session,question,*,correct):
 fresh=fixture.serve(base,stack,token,session);require(fresh['sessionItemId']==question['sessionItemId'],'draft_guard_progression_changed_pending_question')
 return h.answer_question(base,stack,token,session,fresh,correct=correct)
def finish_mastery_without_choice_drafts(database,base,stack,token,context):
 session=fixture.launch(base,stack,token,context,'mastery_check')['session']['id'];formats=[]
 for correct in (True,False):
  question=fixture.serve(base,stack,token,session);kind=question['item']['type'];require(kind in ('single_choice','true_false'),'choice_draft_control_wrong_fixture_format');formats.append(kind)
  before=snap(database,token,context)
  status,value=fixture.call(base,stack,token,'submit-mastery-answer',draft_body(session,question,fixture.response_for(question,correct=correct),0))
  require(status==409 and value=={'error':'typed_fields_response_invalid'},'unsupported_choice_draft_behavior_changed');require(snap(database,token,context)==before,'choice_draft_request_created_saved_state_or_evidence')
  h.answer_question(base,stack,token,session,question,correct=correct)
 require(set(formats)=={'single_choice','true_false'},'choice_nondraft_types_not_both_exercised')
 completed=fixture.serve(base,stack,token,session);require(completed.get('complete'),'mastery_fixture_not_completed')
 return {'sessionId':session,'formats':formats,'unsupportedDraftRequests409AndZeroDml':True,'ordinaryAnswersRetained':True,'complete':True}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);parser.add_argument('--policy-disabled-only',action='store_true');args=parser.parse_args()
 require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'empty_draft_baseline_changed')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source_commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip();disabled=args.policy_disabled_only
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source_commit,'mode':'policy-disabled-only' if disabled else 'main','passed':False,'qualificationComplete':False,'mainQualificationComplete':False,
  'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],'baselineManifestSha256':BASELINE_SHA,
  'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
  'scope':'Representative false-model populated typed draft only; separate provider and receipt, no main qualification claim.' if disabled else 'Stored blank-draft enforcement for4 structured native capabilities, revision-preserving clears, two NOWAIT API overlaps and original help/history preservation. Browser flushing is qualified separately.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  proof['reusedEvidence']=reused();g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-empty-draft-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with seeded_policy(disabled) as seed_proof:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['seedOnlyPolicyFixture']=seed_proof;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control']
    target=None
    if not disabled:successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    b_account,b_context=core.add_fresh_learner(database,roles,control_context);proof['unchangedGuideFixture']=h.seed_guides(database,b_context)
    admin=None
    if not disabled:admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    if not disabled:
     # Flush the real deferred item-version events before candidate trigger DDL.
     # The false-policy path has no item approval update and stays identical.
     with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    with database.connect() as c,c.transaction():
     c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    original_models=model_rows(database,b_context)
    with database.connect() as c:original_guides=h.guide_rows(c,b_context)
    require(original_models and all(row['configuration']['hinting']['preAnswerHelpRequiresBlankDraft'] is (not disabled) for row in original_models),'fixture_bound_hint_policy_wrong')
    with core.service_runtime(database,bundle,run,source_commit,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};b_token=tokens[b_account['id']];admin_token=None
     if not disabled:
      admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token
      saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
      for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
      version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
      old_payload,old_result,warmup=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=warmup
     fixture.complete_mode(base,stack,b_token,b_context,'diagnostic')
     practice=fixture.launch(base,stack,b_token,b_context,'practice')['session']['id'];question=fixture.serve(base,stack,b_token,practice);require(question['item']['type']=='typed_fields','empty_draft_first_fixture_not_typed')
     if not disabled:proof['actualOldPopulatedCounterexample']=old_counterexample(database,b_token,b_context,practice,question)
     old_body,proof['proposalInstallation']=install(database)
     if not disabled:proof['installerDriftControls']=installer_drift_controls(database)
     check('standalone proposal preserves78 guarded/public bodies and105guards while changing only the pinned owner-private body and adding an owner-only predicate')
     if disabled:
      state=save(database,base,stack,b_token,practice,question,representation(question,populated=True));request=h.body(practice,question['sessionItemId'],state['level']);before=snap(database,b_token,b_context);old=blank_control(database,b_token,b_context,request,old_body)
      response=fixture.positive(base,stack,b_token,'get-remediation-help',request);compare_success(database,b_token,b_context,request,response,old,before)
      actual=saved_state(database,question);require(actual['response']==state['response'] and actual['revision']==state['revision'],'false_policy_help_changed_populated_saved_draft')
      proof['disabledPolicyPopulatedDraft']={'modelFlagFalseBeforeOriginalInsert':True,'publishedModelUnchanged':True,'actualSignedInPopulatedTypedHelpHttpStatus':200,'originalHelpChargeEffectsExact':True,'populatedDraftAndRevisionRetained':True}
      check('explicit false-policy model retains populated-draft help and exact original charge effects without editing a published model')
     else:
      absent=control(database,b_token,b_context,[('candidateAbsentDraft',h.body(practice,question['sessionItemId'],0),200)])
      proof['candidateAbsentDraft']={'actualNativeRollbackControl':True,'allowedWithNoSavedDraftRow':not absent['before']['public.learning_response_drafts'],'wholeControlRolledBack':True}
      proof['draftFirstOverlap']=save_first_overlap(database,base,stack,b_token,b_context,practice,question)
      questions=[question];proof['formatCases']=[format_case(database,base,stack,admin_token,first,target,b_token,b_context,practice,question,old_body,already_populated=True)]
      proof['helpFirstOverlap']=help_first_overlap(database,base,stack,b_token,b_context,practice,question,old_body)
      answer_refreshed(database,base,stack,b_token,practice,question,correct=True)
      matching=fixture.serve(base,stack,b_token,practice);require(matching['item']['type']=='matching','second_practice_capability_not_matching');questions.append(matching)
      proof['formatCases'].append(format_case(database,base,stack,admin_token,first,target,b_token,b_context,practice,matching,old_body))
      state=saved_state(database,matching);proof['sealedApplyFirewall']=h.own_firewall(database,base,stack,admin_token,first,target,b_token,h.body(practice,matching['sessionItemId'],state['level']))
      answer_refreshed(database,base,stack,b_token,practice,matching,correct=True);require(fixture.serve(base,stack,b_token,practice).get('complete'),'draft_fixture_practice_not_complete')
      proof['naturallyEarnedReadiness']=h.ensure_ready(base,stack,b_token,b_context);proof['choiceTypesNoDraftPersistence']=finish_mastery_without_choice_drafts(database,base,stack,b_token,b_context)
      review=fixture.launch(base,stack,b_token,b_context,'chapter_review')['session']['id'];first_review=fixture.serve(base,stack,b_token,review)
      first_kind=first_review['item']['type'];require(first_kind in ('ordering','exact_number'),'first_review_capability_not_supported');questions.append(first_review)
      proof['formatCases'].append(format_case(database,base,stack,admin_token,first,target,b_token,b_context,review,first_review,old_body));answer_refreshed(database,base,stack,b_token,review,first_review,correct=False)
      post_state=saved_state(database,first_review);require(post_state['after'] and post_state['level'] in (1,2),'review_post_error_starting_state_unexpected')
      if post_state['level']==1:post=h.post_steps(review,first_review['sessionItemId'])
      else:post=[('missingStatePostErrorLevel3',h.body(review,first_review['sessionItemId']),200),('stalePostErrorLevel2',h.body(review,first_review['sessionItemId'],2,True),409),('postErrorCap',h.body(review,first_review['sessionItemId'],3,True),409)]
      proof['postErrorStartingState']={'actualFirstServedFormat':first_kind,'actualStartingHintLevel':post_state['level'],'expectedSuccessfulPostErrorCharges':3-post_state['level'],'beforeNextQuestionServe':True}
      old=control(database,b_token,b_context,post,old_body)
      proof['postErrorHelp']=h.during_apply(database,base,stack,admin_token,first,target,b_token,b_context,post,old,label='post-error after ordinary wrong answer removed its draft',scope='template')
      second_review=fixture.serve(base,stack,b_token,review);second_kind=second_review['item']['type']
      require({first_kind,second_kind}=={'ordering','exact_number'},'review_capability_set_incomplete');questions.append(second_review);proof['actualReviewQuestionFormats']=[first_kind,second_kind]
      proof['formatCases'].append(format_case(database,base,stack,admin_token,first,target,b_token,b_context,review,second_review,old_body));answer_refreshed(database,base,stack,b_token,review,second_review,correct=True)
      require(fixture.serve(base,stack,b_token,review).get('complete'),'draft_fixture_review_not_complete')
      proof['purePredicateBoundary']=predicates(database,questions)
      require({row['format'] for row in proof['formatCases']}==set(fixture.DEFINITIONS),'empty_draft_native_capability_missing')
      replay,_=q.call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'empty_draft_changed_old_receipt');proof['oldTransitionReceiptReplayExact']=True
      check('all4 native saved capabilities reject populated/missingstate/spoofed requests without mutation and ordinary clears allow original help during real disjoint APPLY')
      check('two API overlaps fail fast503 before commit; normal draft retry/clears, stale409, post-error help and original learner results remain intact')
     require(model_rows(database,b_context)==original_models,'empty_draft_rewrote_bound_model')
     with database.connect() as c:require(h.guide_rows(c,b_context)==original_guides,'empty_draft_changed_immutable_guides')
     proof['mandatoryCatalogue']=q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78;expected_catalogue=s.catalogue(database)
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'empty_draft_logout_failed')
    with database.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'empty_draft_auth_or_resource_proof_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'empty_draft_apply_permit_survived')
    require(s.catalogue(database)==expected_catalogue,'empty_draft_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'empty_draft_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'empty_draft_owned_network_survived')
  require(not scratch.exists(),'empty_draft_bundle_survived');require(proof['runnerSources']==hashes(),'empty_draft_sources_changed_during_run')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==value for name,value in proof['functionSources']['inputs'].items()),'empty_draft_edge_input_changed')
  proof.update(passed=True,qualificationComplete=True,mainQualificationComplete=not disabled,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('bound model/guide/history,78metadata/315guards and source/catalogue/Auth/resource/owned cleanup remain exact for this independent mode')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local empty-draft qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
