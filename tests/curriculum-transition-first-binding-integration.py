#!/usr/bin/env python3
"""Qualify first ordinary policy binding on one newly owned local provider.

Prior launch sources/evidence remain exact. Two controlled races exercise
transaction commit/rollback, not latency or production-capacity qualification.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
import traceback

import psycopg
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_prebound_launch_helpers',ROOT/'tests/curriculum-transition-launch-fence-integration.py')
l=importlib.util.module_from_spec(spec);spec.loader.exec_module(l)
r,s,q,core,require,g,a,compat,fixture=l.r,l.s,l.q,l.core,l.require,l.g,l.a,l.compat,l.fixture
OLD_SQL='tests/fixtures/curriculum-transition-first-binding-v1.sql'
OLD_SHA='4ab2473c6b9251e4c41505ab5ec93640e754383cd93b3db587e2376e049cc3ba'
SELF='tests/curriculum-transition-first-binding-integration.py'
BASELINE=Path('/workspace/work/sprint-18/scoped-first-binding/evidence/baseline-manifest.json')
BASELINE_SHA='1ebddb991f283e7d731f3ab89edb835a8f045205f814d4f261bdcd518899a4c3'
CHANGED={'private.ct_launch_binding_entry','private.ct_new_launch_entry'}
PRIOR='docs/evidence/sprint-18-scoped-launch-provider-20261211.json'
PRIOR_SHA='34be2ad3bd13549b87b3ab57429929be5e7a03fdb7e452742326bc3449b24053'
FILES=tuple(dict.fromkeys((*l.FILES,SELF,OLD_SQL,PRIOR)))


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def protected(database):return l.protected(database)
def personal(rows):return {name:values for name,values in rows.items() if name not in ('public.assessment_policy_bindings','private.mastery_form_selection_bindings')}
def binding_rows(c,bp):return [row[0] for row in c.execute('SELECT to_jsonb(t) FROM public.assessment_policy_bindings t WHERE assessment_blueprint_id=%s ORDER BY id',[bp])]
def control(database,token,context,bp,overrides):
 result=l.rollback_control(database,token,context,bp,overrides)
 result.pop('oldE452GuardedFunctionsAndScopeHelpersRestoredInsideRollback',None)
 result['old4abPrivateAdmissionHelpersRestoredInsideRollback']=bool(overrides)
 return result
def reused():
 data=(ROOT/PRIOR).read_bytes();require(hashlib.sha256(data).hexdigest()==PRIOR_SHA,'prior_prebound_receipt_changed');prior=json.loads(data)
 require(prior['passed'] and len(prior['runnerSources'])==82 and {row['mode'] for row in prior['launches']}==set(fixture.MODES),'prior_prebound_evidence_incomplete')
 changed={name for name,h in prior['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=h}
 require(changed=={'supabase/proposals/curriculum-transition/entries.sql',core.TRANSITION_SQL},'first_binding_unexpected_prior_input_drift:'+str(sorted(changed)))
 return {'path':PRIOR,'sha256':PRIOR_SHA,'priorPassedGroups':len(prior['checks']),'priorInputs':82,'unchangedInputs':80,'declaredChangedInputs':sorted(changed),
  'supersededNotReused':['firstBindingGlobal: the old missing-binding global refusal is deliberately replaced by this new qualification'],
  'scope':'Reuse unchanged prebound launch, all4 mode/six-format ordinary progression and optin/media/legacy/recommendation/NULL/tenant/person exclusion algorithms. New evidence targets first-use admission and transaction races; no repeated answer qualification.'}


def upgrade(database):
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();left=s.definitions(old);right=s.definitions(new)
 require({name for name in set(left)|set(right) if left.get(name)!=right.get(name)}==CHANGED,'first_binding_function_delta_wrong')
 require([RawStream()(node.stmt) for node in parse_sql(old) if not isinstance(node.stmt,CreateFunctionStmt)]==[RawStream()(node.stmt) for node in parse_sql(new) if not isinstance(node.stmt,CreateFunctionStmt)],'first_binding_nonfunction_delta')
 before=protected(database)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  rows=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(rows)==78,'first_binding_old78_missing')
  entries={row[0]:g.entry_metadata(c,row[0]) for row in rows}
  helpers={identity:g.entry_metadata(c,identity) for identity in ('private.ct_launch_binding_entry(uuid)','private.ct_new_launch_entry(uuid,uuid,uuid,uuid,boolean)')}
  tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
 overrides=[s.raw_function(old,name) for name in sorted(CHANGED)]
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog')
  for name in sorted(CHANGED):c.execute(s.raw_function(new,name))
  c.execute("NOTIFY pgrst,'reload schema'")
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==rows,'first_binding_changed78_binding_rows')
  require({row[0]:g.entry_metadata(c,row[0]) for row in rows}==entries,'first_binding_changed78_business_body_oid_or_metadata')
  require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'first_binding_changed105_table_metadata')
  for identity,before_helper in helpers.items():
   after=g.entry_metadata(c,identity)
   require(after['oid']==before_helper['oid'] and after['metadata']==before_helper['metadata'],'first_binding_changed_helper_abi_acl')
 require(protected(database)==before,'first_binding_upgrade_changed_rows')
 return overrides,{'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(new.encode()).hexdigest(),'changedPrivateHelpers':sorted(CHANGED),
  'all78GuardedAndBusinessHashesOidAclDefaultsSettingsAndBindingRowsExact':True,'all105TableAndTriggerMetadataExact':True,'helperOidSignatureAndAclExact':True,
  'applicationRowsUnchanged':True,'twoFunctionOnlyUpgrade':True,'concurrentProductionHotUpgradeClaimed':False}


def unbound_readiness(database,base,stack,token,context):
 before=l.read_snapshot(database,token,context)
 require(before['public.assessment_policy_bindings']==[],'first_binding_readiness_not_unbound')
 for mode in fixture.MODES:
  value=fixture.positive(base,stack,token,'get-mastery-check-status',{**fixture.selection(context),'mode':mode})
  require(value.get('readOnly') is True,'unbound_status_not_read_only')
 require(l.read_snapshot(database,token,context)==before,'unbound_readiness_created_binding_or_learning_rows')
 return {'nativeModes':list(fixture.MODES),'readOnly':True,'bindingsBefore':0,'bindingsAfter':0,'allLearnerAndSharedFenceRowsExact':True}


def first_entry_keys(database,token,context,bp):
 before=protected(database);student=compat.claims(token)['sub']
 with database.connect() as c:
  g.begin(c)
  try:
   require(binding_rows(c,bp)==[],'first_entry_already_bound')
   c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,false)',[student,context['enrollment'],bp])
   require(r.dml(c)==0 and binding_rows(c,bp)==[],'first_entry_wrote_protected_rows');held=g.registry(c);global_key,b_key=g.gate_keys(c,context['programme'])
   require(global_key in held['sharedKeys'] and b_key in held['sharedKeys'] and global_key not in held['exclusiveKeys'],'unbound_native_entry_not_programme_shared')
   programme=g.expect_error(database,lambda x:x.execute('SELECT private.ct_gate_programme(%s,true)',[context['programme']]),{'curriculum_transition_busy'})
   learner=g.expect_error(database,lambda x:x.execute('SELECT private.ct_gate_learner(%s)',[student]),{'curriculum_transition_busy'})
  finally:c.execute('ROLLBACK')
 require(protected(database)==before,'unbound_entry_probe_changed_rows')
 return {'bindingAbsent':True,'protectedDml':0,'programmeSharedBeforeBusiness':True,'learnerExclusiveBeforeBusiness':True,'programmeProbe':programme,'learnerProbe':learner}


def observe_follower(database,creator_pid,future):
 deadline=time.monotonic()+5;seen=[]
 with database.connect() as c:
  c.autocommit=True
  while time.monotonic()<deadline:
   rows=c.execute("SELECT pid,wait_event_type,wait_event FROM pg_stat_activity WHERE datname=current_database() AND usename='authenticator' AND state='active' AND query LIKE '%%service_launch_governed_learning%%' AND %s=ANY(pg_blocking_pids(pid))",[creator_pid]).fetchall()
   seen=[{'pid':row[0],'type':row[1],'event':row[2]} for row in rows]
   if any(row['type']=='Lock' and row['event']=='transactionid' for row in seen):return seen
   if future.done():break
   time.sleep(.025)
 raise RuntimeError('first_binding_follower_not_observed_waiting:'+str(seen)+':done='+str(future.done()))


def repeat(database,base,stack,token,context,mode,response):
 before=l.read_snapshot(database,token,context)
 actual=fixture.positive(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':mode})
 require(actual.get('resumed') is True and actual['session']==response['session'] and actual.get('modeConflict') is False,'first_binding_repeat_changed_original_header')
 cross='practice' if mode!='practice' else 'mastery_check'
 conflict=fixture.positive(base,stack,token,'start-learning-session',{**fixture.selection(context),'mode':cross})
 require(conflict.get('resumed') is True and conflict['session']==response['session'] and conflict.get('modeConflict') is True,'first_binding_crossmode_resume_changed')
 require(l.read_snapshot(database,token,context)==before,'first_binding_repeat_changed_rows_or_generation')


def race(database,base,stack,admin,first,target,creator_token,creator_context,follower_token,follower_context,mode,bp,creator_control,follower_control,*,commit_creator):
 before1=l.read_snapshot(database,creator_token,creator_context);before2=l.read_snapshot(database,follower_token,follower_context)
 require(before1==creator_control['before'] and before2==follower_control['before'],'first_binding_race_control_initial_rows_differ')
 with database.connect() as c:require(binding_rows(c,bp)==[],'first_binding_race_blueprint_already_bound')
 payload=l.apply_payload(database,base,stack,admin,first,target)
 with database.connect() as c:a_students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=q.originals(database,a_students)
 with database.connect() as executor:
  g.begin(executor);executor.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=core.service_in_transaction(executor,admin,'commit',payload);executor.execute('RESET ROLE');mark=g.marker(executor);a_held=g.registry(executor);global_key,a_key=g.gate_keys(executor,first['programme'])
   require(global_key in a_held['sharedKeys'] and a_key in a_held['exclusiveKeys'] and global_key not in a_held['exclusiveKeys'],'first_binding_race_A_not_programme_scoped')
   with ThreadPoolExecutor(max_workers=1) as pool:
    with database.connect() as creator:
     g.begin(creator);creator.execute("SET LOCAL statement_timeout='15s'");creator_pid=creator.execute('SELECT pg_backend_pid()').fetchone()[0]
     try:
      creator.execute('SET LOCAL ROLE service_role');created=l.launch_sql(creator,creator_token,creator_context,bp);creator.execute('RESET ROLE')
      require(created.get('resumed') is False and created['session']['mode']==mode,'first_binding_creator_did_not_launch_native_mode')
      provisional=l.snapshot(creator,compat.claims(creator_token)['sub'],creator_context);l.compare_control(creator_control,created,provisional);l.validate_orders(creator,provisional,before1)
      held=g.registry(creator);_,b_key=g.gate_keys(creator,creator_context['programme'])
      require(global_key in held['sharedKeys'] and b_key in held['sharedKeys'] and global_key not in held['exclusiveKeys'],'first_binding_creator_used_global_exclusive')
      creator_binding=created['session']['assessment_policy_binding_id'];creator_session=created['session']['id']
      require(len(binding_rows(creator,bp))==1,'first_binding_creator_duplicate_binding')
      future=pool.submit(fixture.call,base,stack,follower_token,'start-learning-session',{**fixture.selection(follower_context),'mode':mode})
      waits=observe_follower(database,creator_pid,future)
      early_learner=g.expect_error(database,lambda c:c.execute('SELECT private.ct_gate_learner(%s)',[compat.claims(follower_token)['sub']]),{'curriculum_transition_busy'})
      creator.execute('COMMIT' if commit_creator else 'ROLLBACK')
      status,followed=future.result(timeout=15)
      require(status==200 and followed.get('resumed') is False and followed.get('session',{}).get('mode')==mode,'first_binding_follower_not_native_success:'+str(status)+':'+str(followed.get('error')))
     finally:
      creator.execute('ROLLBACK')
      # Release both blockers before ThreadPoolExecutor joins a running HTTP
      # worker on any failed proof. A Future.cancel cannot stop active I/O.
      if sys.exc_info()[0] is not None:executor.execute('ROLLBACK')
   after1=l.read_snapshot(database,creator_token,creator_context);after2=l.read_snapshot(database,follower_token,follower_context)
   l.compare_control(follower_control,followed,after2)
   with database.connect() as c:
    actual_binding=binding_rows(c,bp);require(len(actual_binding)==1,'first_binding_race_not_one_final_binding');l.validate_orders(c,after2,before2)
    require(followed['session']['assessment_policy_binding_id']==actual_binding[0]['id'],'follower_not_bound_to_unique_policy')
    if commit_creator:
     require(creator_binding==actual_binding[0]['id'] and creator_session!=followed['session']['id'],'committed_binding_not_shared_by_distinct_headers')
     require(after1==provisional,'concurrent_follower_changed_committed_creator_rows')
    else:
     require(creator_binding!=actual_binding[0]['id'],'rolled_back_binding_identity_survived')
     require(c.execute('SELECT count(*) FROM public.learning_sessions WHERE id=%s OR assessment_policy_binding_id=%s',[creator_session,creator_binding]).fetchone()==(0,),'rolled_back_creator_header_or_binding_reference_survived')
     require(personal(after1)==personal(before1),'rolled_back_creator_personal_rows_or_generation_changed')
   repeat(database,base,stack,follower_token,follower_context,mode,followed)
   if commit_creator:repeat(database,base,stack,creator_token,creator_context,mode,created)
   require(executor.execute('SELECT txid_current()').fetchone()[0]==mark['fullTransactionId'],'A_ended_before_first_binding_race_completed')
   executor.execute('COMMIT')
  finally:executor.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(l.read_snapshot(database,creator_token,creator_context)==after1 and l.read_snapshot(database,follower_token,follower_context)==after2 and q.originals(database,a_students)==original,'first_binding_race_forward_reverse_changed_rows')
 return {'mode':mode,'sessionId':followed['session']['id'],'firstPolicyBindingId':followed['session']['assessment_policy_binding_id'],'creatorTransaction':'committed' if commit_creator else 'rolled_back',
  'creatorNativePublicRpc':True,'followerActualSignedInEdge':True,'blueprintInitiallyUnbound':True,'followerObservedWaitingOnCreatorTransaction':True,'waitEvents':waits,
  'waitDoesNotIdentifyUniqueIndexOrInsertStage':True,'simultaneousInsertExecutionClaimed':False,
  'followerAlreadyHeldLearnerExclusionWhileWaiting':early_learner,'finalImmutableBindingCount':1,'creatorAndFollowerShareCommittedBinding':commit_creator,
  'rolledBackCreatorIdsAndGenerationAbsent':not commit_creator,'creatorSessionId':creator_session if commit_creator else None,
  'fullOldCreatorProvisionalAndFollowerResponseEffectsMatch':True,'repeatAndCrossModeResumeExactNoDml':True,'bothLearnersAndOriginalAPreservedThroughForwardReverse':True,
  'forwardReceipt':result['receipt'],'reverseReceipt':back['receipt'],'controlledFunctionalOverlapOnlyNotPerformance':True}


def unbound_optin(database,first,token):
 before=protected(database)
 with database.connect() as c:
  bp=r.blueprint(c,first,'mastery_check');require(binding_rows(c,bp)==[],'optin_first_binding_already_created')
  require(c.execute("SELECT configuration_snapshot?'masteryFormSelection' FROM public.assessment_blueprints WHERE id=%s",[bp]).fetchone()==(True,),'optin_fixture_missing')
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_global(false)')
  try:
   cases=[g.expect_error(database,lambda c:c.execute('SELECT public.service_bind_assessment_policy(%s)',[bp]),{'curriculum_transition_busy'}),
    g.expect_error(database,lambda c:c.execute('SELECT private.ct_new_launch_entry(%s,%s,%s,NULL,false)',[first['studentId'],first['enrollment'],bp]),{'curriculum_transition_busy'})]
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'unbound_optin_created_rows')
 return {'bindingAbsent':True,'realOptinBlueprint':True,'globalSharedOnlyHolderNotProgrammeConfounded':True,'binderAndOuterLaunchRefused':cases,'allApplicationRowsUnchanged':True}


def first_mode(database,base,stack,admin,first,target,token,context,mode,bp,old_control):
 with database.connect() as c:require(binding_rows(c,bp)==[],'mode_first_binding_was_prewarmed')
 result=l.during_apply(database,base,stack,admin,first,target,token,context,mode,old_control)
 result['firstPolicyBindingId']=result.pop('preboundPolicyId');result['blueprintInitiallyUnbound']=True;result['actualSignedInEdgeFirstCreator']=True
 with database.connect() as c:require(len(binding_rows(c,bp))==1,'mode_first_binding_not_one')
 return result


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'first_binding_old_pin_changed');require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'first_binding_baseline_changed')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source_commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source_commit,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],
  'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
  'scope':'First ordinary native binding/header in all4 modes; diagnostic creator COMMIT and practice creator ROLLBACK races use native SQL creator plus actual Edge follower. Mastery/review first creators use Edge. No new content/media/legacy or performance approval.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  proof['reusedPreboundEvidence']=reused();g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-first-binding-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with l.ordinary_native_seed() as seed_proof:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['unchangedSeedOnlyOrdinaryFixture']=seed_proof;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    creator_account,creator_context=core.add_fresh_learner(database,roles,control_context);follower_account,follower_context=core.add_fresh_learner(database,roles,control_context)
    admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source_commit,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token;token1=tokens[creator_account['id']];token2=tokens[follower_account['id']]
     saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,warmup=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=warmup
     with database.connect() as c:bps=l.blueprints(c,follower_context)
     proof['unboundReadonlyBeforeUpgrade']=unbound_readiness(database,base,stack,token2,follower_context)
     initial1=control(database,token1,creator_context,bps['diagnostic'],[]);initial2=control(database,token2,follower_context,bps['diagnostic'],[])
     for label,record in [('actual-old4ab-unbound-creator',initial1),('actual-old4ab-unbound-follower',initial2)]: (private/(label+'.json')).write_text(json.dumps(record,indent=2,default=str)+'\n')
     old_overrides,proof['upgrade']=upgrade(database)
     check('actual old4ab unbound controls and readonly0binding behavior retained; only2 private helpers change with all78 bodies/bindings/OID/ACL and315guards exact')
     proof['unboundReadonlyAfterUpgrade']=unbound_readiness(database,base,stack,token2,follower_context)
     proof['earlyUnboundEntry']=first_entry_keys(database,token2,follower_context,bps['diagnostic'])
     proof['unboundOptinFallback']=unbound_optin(database,first,tokens[first['studentId']])
     proof['lateFailures']=[l.late_failure(database,base,stack,token2,follower_context,relation=relation) for relation in ('public.learning_sessions','public.learning_session_items')]
     require(l.read_snapshot(database,token2,follower_context)['public.assessment_policy_bindings']==[],'failed_first_launch_left_binding')
     proof['ownApplyFirewall']=l.own_firewall(database,base,stack,admin_token,first,target,token2,follower_context,bps['diagnostic'])
     check('unbound entry holds programme/person keys before0DML; optin stillglobal and late header/items plus sealedAPPLY rollback newbindings with all effects')
     proof['firstLaunches']=[];proof['ordinaryProgression']=[]
     diag=race(database,base,stack,admin_token,first,target,token1,creator_context,token2,follower_context,'diagnostic',bps['diagnostic'],initial1,initial2,commit_creator=True);proof['firstLaunches'].append(diag)
     for token,context,session in [(token1,creator_context,diag['creatorSessionId']),(token2,follower_context,diag['sessionId'])]:proof['ordinaryProgression'].append(l.complete_started_mode(base,stack,token,context,'diagnostic',session))
     check('distinct native learners overlap firstDiagnostic; committed creator and Edge follower share exactly1 immutablebinding and retain separate originalheaders/counters')
     practice1=control(database,token1,creator_context,bps['practice'],old_overrides);practice2=control(database,token2,follower_context,bps['practice'],old_overrides)
     for label,record in [('practice-creator-control',practice1),('practice-follower-control',practice2)]: (private/(label+'.json')).write_text(json.dumps(record,indent=2,default=str)+'\n')
     practice=race(database,base,stack,admin_token,first,target,token1,creator_context,token2,follower_context,'practice',bps['practice'],practice1,practice2,commit_creator=False);proof['firstLaunches'].append(practice)
     proof['ordinaryProgression'].append(l.complete_started_mode(base,stack,token2,follower_context,'practice',practice['sessionId']))
     check('firstPractice creator rollsback while Edge follower waits; follower creates1 freshbinding/header and aborted creator IDs/counters disappear')
     for mode,correct in [('mastery_check',[True,False]),('chapter_review',True)]:
      old_control=control(database,token2,follower_context,bps[mode],old_overrides);(private/(mode+'-old-control.json')).write_text(json.dumps(old_control,indent=2,default=str)+'\n')
      record=first_mode(database,base,stack,admin_token,first,target,token2,follower_context,mode,bps[mode],old_control);proof['firstLaunches'].append(record)
      proof['ordinaryProgression'].append(l.complete_started_mode(base,stack,token2,follower_context,mode,record['sessionId'],correct=correct))
     require({row['mode'] for row in proof['firstLaunches']}==set(fixture.MODES),'first_binding_mode_missing')
     check('Mastery and Review create genuine first ordinarybindings via Edge; all4mode originalcontrol effects/repeats/lifecycle and forwardreverse history remain exact')
     with database.connect() as c,c.transaction():
      bp=r.blueprint(c,first,'mastery_check');c.execute('SET LOCAL ROLE service_role');optin_binding=str(c.execute('SELECT public.service_bind_assessment_policy(%s)',[bp]).fetchone()[0]);c.execute('RESET ROLE')
     proof['exclusions']=l.exclusions(database,base,stack,admin_token,first,target,tokens,token2,follower_context,control_context,optin_binding)
     replay,_=q.call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'first_binding_old_receipt_changed');proof['oldReceiptReplayExact']=True
     proof['mandatoryCatalogue']=q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78;expected_catalogue=s.catalogue(database)
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'first_binding_logout_failed')
    with database.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'first_binding_auth_or_learner_proof_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'first_binding_apply_permit_survived')
    require(s.catalogue(database)==expected_catalogue,'first_binding_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'first_binding_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'first_binding_owned_network_survived')
  require(not scratch.exists(),'first_binding_bundle_survived');require(proof['runnerSources']==hashes(),'first_binding_sources_changed_during_execution')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'first_binding_edge_sources_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('sameprogramme/person/global/tenant refusals, sharedoptin fallback, oldreceipt and source/catalogue/Auth/resource/owned cleanup remain exact')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local first-binding qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
