#!/usr/bin/env python3
"""Focused selected-context read qualification on one newly owned provider.

Old serving/answer runners remain exact. Controlled gates and held APPLY are
functional exclusion checks, never latency or production-capacity evidence.
"""
import argparse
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
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, DoStmt, GrantStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_serving_helpers',ROOT/'tests/curriculum-transition-serving-fence-integration.py')
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
q,core,require,g,a,compat,fixture=s.q,s.core,s.require,s.g,s.a,s.compat,s.fixture
# Reuse the owned loopback/no-redirect transport with this one newly reviewed
# endpoint; the historical scenario source and its on-disk whitelist stay exact.
fixture.ENDPOINTS = {*fixture.ENDPOINTS, 'get-student-dashboard'}
OLD_SQL='tests/fixtures/curriculum-transition-resume-v1.sql'
OLD_SHA='109492e350154eed18acd7410616bcf941996f31fdc69d45668c14a10fc3b234'
SELF='tests/curriculum-transition-resume-fence-integration.py'
BASELINE=Path('/workspace/work/sprint-18/scoped-resume/evidence/baseline-manifest.json')
BASELINE_SHA='27f25b9e386ab824011bd1c75847ef260e659450da46b489b9f0b799b1402c35'
RESUME='public.service_resume_governed_learning(uuid,uuid,uuid,uuid,uuid,text)'
LAUNCH='public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)'
DASHBOARD='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'
READERS=(RESUME,DASHBOARD)
READ_ROOTS=(RESUME,LAUNCH,DASHBOARD)
FILES=tuple(dict.fromkeys((*s.FILES,SELF,OLD_SQL,'supabase/functions/_shared/student-dashboard-handler.mjs',
 'supabase/functions/_shared/governed-learning-runtime.mjs','supabase/functions/_shared/student-learning-context.mjs',
 'supabase/functions/start-learning-session/index.ts','supabase/functions/get-student-dashboard/index.ts',
 'supabase/functions/get-mastery-check-status/index.ts','supabase/functions/get-chapter-mastery-lifecycle/index.ts',
 'tests/student-dashboard-handler.test.mjs','tests/fixtures/learning-context.mjs')))


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def protected(database):return q.work.app_hash(database,exclude=('private.actor_rate_buckets',*q.INTERNAL,'private.curriculum_transition_entry_bindings'))
def definitions(c,names):
 # Keep enum/row argument types qualified when definitions are restored in the
 # installation transaction, whose search_path intentionally excludes public.
 c.execute('SET search_path=pg_catalog')
 return {name:c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[name]).fetchone()[0] for name in names}
def dml(c):return c.execute("SELECT coalesce(sum(n_tup_ins+n_tup_upd+n_tup_del),0)::bigint FROM pg_stat_xact_all_tables WHERE schemaname||'.'||relname=ANY(%s::text[])",[g.relation_names()]).fetchone()[0]
def blueprint(c,context,mode):
 rows=c.execute("SELECT id::text FROM public.assessment_blueprints WHERE curriculum_release_id=%s AND unit_id=%s AND purpose=%s AND status IN('pilot','production') ORDER BY version_number DESC,id LIMIT 2",[context['release'],context['unit'],mode]).fetchall()
 require(len(rows)==1,'read_fixture_unique_native_blueprint_required');return rows[0][0]
def rpc(c,token,context,kind,mode='diagnostic'):
 claims=compat.claims(token);args=[claims['sub'],claims['session_id'],context['enrollment']]
 if kind=='resume':
  return c.execute('SELECT public.service_resume_governed_learning(%s,%s,%s,%s,%s,%s)',args+[context['release'],context['unit'],mode]).fetchone()[0]
 if kind=='selected':
  bp=blueprint(c,context,mode)
  return c.execute('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,NULL,NULL,true)',args+[bp]).fetchone()[0]
 if kind=='dashboard':return c.execute('SELECT public.service_student_learning_dashboard(%s,%s,%s,%s,%s)',args+[context['release'],context['unit']]).fetchone()[0]
 raise RuntimeError('unknown_read_fixture_kind')
def requests(context):
 selection=fixture.selection(context)
 return [('start','start-learning-session',{**selection,'mode':'diagnostic'}),
         ('status','get-mastery-check-status',{**selection,'mode':'diagnostic'}),
         ('lifecycle','get-chapter-mastery-lifecycle',{**selection,'mode':'mastery_check'}),
         ('dashboard','get-student-dashboard',selection)]
def edge_reads(base,stack,token,context,*,include_start):
 values={}
 for key,endpoint,body in requests(context):
  if key=='start' and not include_start:continue
  status,value=fixture.call(base,stack,token,endpoint,body)
  require(status==200,'selected_read_refused:'+key+':'+str(status)+':'+str(value.get('error')));values[key]=value
 return values
def expected_edges(control,context_data,*,include_start):
 values=control['values'];result={'status':values['selected']['diagnostic'],'lifecycle':values['selected']['mastery_check'],
  'dashboard':{**values['dashboard'],'context':context_data}}
 if include_start:result['start']=values['resume']
 return result
def sql_control(database,token,context,*,old_definitions=None,label):
 before=protected(database);values={}
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   if old_definitions:
    for definition in old_definitions.values():c.execute(definition)
   c.execute('SET LOCAL ROLE service_role')
   values['resume']=rpc(c,token,context,'resume')
   values['modeConflictResume']=rpc(c,token,context,'resume','practice')
   values['selected']={mode:rpc(c,token,context,'selected',mode) for mode in fixture.MODES}
   values['dashboard']=rpc(c,token,context,'dashboard')
   c.execute('RESET ROLE');require(dml(c)==0,'selected_read_control_wrote_protected_rows')
  finally:c.execute('ROLLBACK')
 require(protected(database)==before,'read_control_not_rolled_back')
 return {'label':label,'values':values,'protectedDml':0,'applicationRowsUnchanged':True,'old109492DefinitionsUsed':bool(old_definitions)}


def upgrade(database,originals,private):
 """Atomic fixture-only restoration/re-prefix; not a production rollout."""
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();old_functions=s.definitions(old);new_functions=s.definitions(new)
 changed=[name for name in sorted(set(old_functions)|set(new_functions)) if old_functions.get(name)!=new_functions.get(name)]
 require(set(changed)=={'private.ct_context_entry','private.ct_launch_entry'},'read_upgrade_unexpected_function_delta:'+str(changed))
 before=protected(database)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  old_bindings={identity:(oid,source,guarded,metadata) for identity,oid,source,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(len(old_bindings)==76 and not set(READERS)&set(old_bindings),'read_old_binding_contract_changed')
  before_meta={name:g.entry_metadata(c,name) for name in (*old_bindings,*READERS)}
  old_read_defs=definitions(c,READ_ROOTS)
 old_nonfn={RawStream()(x.stmt) for x in parse_sql(old) if not isinstance(x.stmt,(CreateFunctionStmt,GrantStmt,DoStmt))}
 new_nonfn={RawStream()(x.stmt) for x in parse_sql(new) if not isinstance(x.stmt,(CreateFunctionStmt,GrantStmt,DoStmt))}
 require(old_nonfn==new_nonfn,'read_upgrade_changed_nonfunction_schema')
 def other_do(text):
  raw=text.encode()
  return [RawStream()(node.stmt) for node in parse_sql(text) if isinstance(node.stmt,DoStmt)
          and '$install_entries$' not in raw[node.stmt_location:node.stmt_location+node.stmt_len].decode()]
 require(other_do(old)==other_do(new),'read_upgrade_changed_other_installers')
 raw=new.encode();applied=[]
 with database.connect() as c,c.transaction():
  c.execute("SET LOCAL statement_timeout='30s'");c.execute('SET LOCAL search_path=pg_catalog')
  for identity,definition in originals.items():
   require(g.entry_metadata(c,identity)['sourceSha256']==old_bindings[identity][2],'read_old_entry_drift');c.execute(definition)
  c.execute('DELETE FROM private.curriculum_transition_entry_bindings')
  for node in parse_sql(new):
   stmt=node.stmt;body=raw[node.stmt_location:node.stmt_location+node.stmt_len].decode() if node.stmt_len else raw[node.stmt_location:].decode()
   name='.'.join(x.sval for x in stmt.funcname) if isinstance(stmt,CreateFunctionStmt) else None
   if name in changed or isinstance(stmt,GrantStmt) and any(name in body for name in changed) or isinstance(stmt,DoStmt) and '$install_entries$' in body:
    c.execute(body+';');applied.append(name or type(stmt).__name__)
  c.execute("NOTIFY pgrst,'reload schema'")
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog')
  bindings={identity:(oid,source,guarded,metadata) for identity,oid,source,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(len(bindings)==78 and set(bindings)==set(old_bindings)|set(READERS),'read_78_entry_identity_gap')
  changed_prefix=[]
  for identity,bound in bindings.items():
   current=g.entry_metadata(c,identity);prior=before_meta[identity]
   require(current['oid']==prior['oid']==bound[0] and current['metadata']==prior['metadata']==bound[3],'read_entry_metadata_changed:'+identity)
   require(current['sourceSha256']==bound[2],'read_guarded_source_not_bound:'+identity)
   if identity in old_bindings:
    require(bound[1]==old_bindings[identity][1],'read_original_76_business_source_changed:'+identity)
    if bound[2]!=old_bindings[identity][2]:changed_prefix.append(identity)
   else:require(bound[1]==prior['sourceSha256'],'new_read_root_original_body_changed')
  require(changed_prefix==[LAUNCH],'read_existing_prefix_delta_wrong')
  for name in changed:
   signature=name+('(uuid,uuid,uuid,uuid)' if name.endswith('ct_context_entry') else '(uuid,uuid,uuid,boolean)')
   for role in ('anon','authenticated'):require(not c.execute('SELECT has_function_privilege(%s,%s,\'EXECUTE\')',[role,signature]).fetchone()[0],'read_private_helper_exposed')
 require(protected(database)==before,'read_upgrade_changed_application_rows')
 (private/'entry-bindings-after.json').write_text(json.dumps(bindings,indent=2,default=str)+'\n')
 return old_read_defs,{'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(raw).hexdigest(),'changedHelpers':changed,'newReadRoots':list(READERS),'entryBindings':78,
  'original76BusinessBodyHashesAndOidAclSettingsExact':True,'new2BusinessBodiesAndOidAclSettingsExact':True,'changedExistingPrefixes':changed_prefix,'applicationRowsUnchanged':True,'appliedStatements':applied,
  'installationScope':'Atomic owner-controlled fixture only; no concurrent production hot-upgrade claim.'}


def old_availability(database,base,stack,admin,first,target,token,context,expected):
 before=protected(database);common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);values={}
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(c,admin,'commit',core.commit_payload(common,observed))
   for key,endpoint,body in requests(context):
    status,value=fixture.call(base,stack,token,endpoint,body);values[key]={'status':status}
    if key in ('start','dashboard'):require(status==200 and value==expected[key],'old_read_availability_changed:'+key)
    else:require(status==503 and value=={'error':'learning_context_service_unavailable'},'old_readonly_launch_not_global')
  finally:c.execute('ROLLBACK')
 require(protected(database)==before,'old_read_availability_changed_rows')
 return {'actualOld109492UnderHeldApply':values,'resumeAndDashboardAlreadyAvailableNotClaimedNew':True,'selectedReadonlyLaunchPreviouslyGlobal':True,'applyRolledBack':True}


def held_reads(database,base,stack,admin,first,target,token,context,expected,control,*,label,include_start):
 common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);payload=core.commit_payload(common,observed)
 student=compat.claims(token)['sub'];snapshot_session=control['values']['resume'].get('session',{}).get('id') or (control['values']['dashboard'].get('baseline') or {}).get('id') or str(uuid4())
 before=q.snapshot(database,student,snapshot_session)
 with database.connect() as c:a_students=[str(x[0]) for x in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 original=q.originals(database,a_students)
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=core.service_in_transaction(c,admin,'commit',payload);c.execute('RESET ROLE');marker=g.marker(c);held=g.registry(c);global_key,a_key=g.gate_keys(c,first['programme'])
   require(a_key in held['exclusiveKeys'] and global_key in held['sharedKeys'] and global_key not in held['exclusiveKeys'],'read_A_apply_not_scoped')
   actual=edge_reads(base,stack,token,context,include_start=include_start)
   require(actual==expected,'selected_read_full_edge_response_changed:'+label)
   apply_dml=dml(c);c.execute('SET LOCAL ROLE service_role')
   own={kind:rpc(c,token,context,kind) for kind in ('resume','dashboard')};c.execute('RESET ROLE')
   require(own['resume']==control['values']['resume'] and own['dashboard']==control['values']['dashboard'],'sealed_read_response_changed')
   require(dml(c)==apply_dml,'sealed_own_reads_wrote_protected_rows')
   require(g.marker(c)['phase']=='sealed' and g.marker(c)['fullTransactionId']==marker['fullTransactionId'],'read_reopened_sealed_apply')
   require(q.snapshot(database,student,snapshot_session)==before,'selected_reads_wrote_B_rows')
   c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(q.originals(database,a_students)==original and q.snapshot(database,student,snapshot_session)==before,'read_forward_reverse_changed_originals_or_B')
 return {'label':label,'edgeRoutes':list(actual),'fullOldControlResponsesExact':True,'zeroBApplicationMutations':True,'noNewSessionCreated':True,'BReadsSucceededWhileAApplyOpen':True,
  'sealedOwnResumeAndDashboardReadAllowed':True,'markerRemainedSealed':True,'originalAAndLatestBPreservedThroughForwardReverse':True,'forwardReceipt':result['receipt'],'reverseReceipt':back['receipt'],'performanceClaimed':False}


def entry_and_refusal_matrix(database,base,stack,admin,first,target,tokens,b_token,b_context,fresh_token,fresh_context,control_context):
 before=protected(database);common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);checks=[]
 # Every pure entry must acquire exclusion before its original business body.
 for kind in ('resume','selected','dashboard'):
  with database.connect() as c:
   g.begin(c)
   try:
    c.execute('SET LOCAL ROLE service_role');rpc(c,tokens[first['studentId']],first,kind);c.execute('RESET ROLE')
    require(dml(c)==0,'pure_A_read_did_not_remain_read_only')
    held=g.registry(c);_,a_key=g.gate_keys(c,first['programme']);require(a_key in held['sharedKeys'],'read_A_programme_not_attested')
    q.call(base,stack,admin,'commit',core.commit_payload(common,observed),database=database,expected=503,error='curriculum_transition_busy')
   finally:c.execute('ROLLBACK')
  checks.append({'case':kind+'EarlyPureRead','protectedDml':0,'excludedAApply':True})
 with database.connect() as holder:
  g.begin(holder)
  try:
   holder.execute('SELECT private.ct_gate_programme(%s,true)',[first['programme']])
   for key,endpoint,body in requests(first):
    status,value=fixture.call(base,stack,tokens[first['studentId']],endpoint,body)
    require(status==503 and value=={'error':'learning_context_service_unavailable'},'same_programme_read_not_busy:'+key);checks.append({'case':'sameProgramme:'+key,'status':status})
   status,value=fixture.call(base,stack,fresh_token,'start-learning-session',{**fixture.selection(fresh_context),'mode':'diagnostic'})
   require(status==503 and value=={'error':'learning_context_service_unavailable'},'fresh_start_bypassed_global');checks.append({'case':'freshStartStillGlobal','status':status})
   checks.append({'case':'unknownContextGlobalFallback',**g.expect_error(database,lambda c:c.execute('SELECT private.ct_context_entry(%s,%s,%s,%s)',[compat.claims(b_token)['sub'],str(uuid4()),b_context['release'],b_context['unit']]),{'curriculum_transition_busy'})})
   with database.connect() as c:known_blueprint=blueprint(c,b_context,'diagnostic')
   for readonly in (False,None):
    checks.append({'case':'launchFlagFalse' if readonly is False else 'launchFlagNull',**g.expect_error(database,lambda c,flag=readonly:c.execute('SELECT private.ct_launch_entry(%s,%s,%s,%s)',[compat.claims(b_token)['sub'],b_context['enrollment'],known_blueprint,flag]),{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 # Same person B is a genuine authorized B context, not a foreign-token test.
 same_token=tokens[control_context['studentId']]
 edge_reads(base,stack,same_token,control_context,include_start=False)
 with database.connect() as holder:
  g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(holder,admin,'commit',core.commit_payload(common,observed))
   for key,endpoint,body in requests(control_context):
    if key=='start':continue
    status,value=fixture.call(base,stack,same_token,endpoint,body);require(status==503 and value=={'error':'learning_context_service_unavailable'},'same_person_read_not_busy:'+key);checks.append({'case':'samePersonOtherProgramme:'+key,'status':status})
  finally:holder.execute('ROLLBACK')
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_global(true)')
  try:
   for key,endpoint,body in requests(b_context):
    if key=='start':continue
    status,value=fixture.call(base,stack,b_token,endpoint,body);require(status==503 and value=={'error':'learning_context_service_unavailable'},'global_read_not_busy:'+key);checks.append({'case':'globalHolder:'+key,'status':status})
  finally:holder.execute('ROLLBACK')
 for key,endpoint,body in requests(b_context):
  status,value=fixture.call(base,stack,tokens[first['studentId']],endpoint,body);require(status==403 and value=={'error':'learning_context_unavailable'},'foreign_context_not_refused:'+key);checks.append({'case':'foreignTenant:'+key,'status':status})
 bad={**fixture.selection(b_context),'unitId':first['unit'],'mode':'diagnostic'}
 status,value=fixture.call(base,stack,b_token,'get-mastery-check-status',bad);require(status==403 and value=={'error':'learning_context_unavailable'},'mixed_context_not_refused');checks.append({'case':'mixedProgrammeSelector','status':status})
 require(protected(database)==before,'read_refusals_or_entry_checks_changed_rows')
 return {'checks':checks,'applicationRowsUnchanged':True,'samePersonBRefusedUnderActualAApply':True,'samePersonAvailabilityNotClaimed':True,'validFreshLaunchRemainsGlobal':True}


def sealed_denial(database,base,stack,admin,first,target,token,context):
 before=protected(database);common=core.scope(first,target);observed,_=q.ready(base,stack,admin,common);error=None
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(c,admin,'commit',core.commit_payload(common,observed));c.execute('RESET ROLE');c.execute('SET CONSTRAINTS ALL IMMEDIATE')
   c.execute('SET LOCAL ROLE service_role')
   for kind in ('resume','selected','dashboard'):rpc(c,token,context,kind)
   c.execute('RESET ROLE');require(g.marker(c)['phase']=='sealed','read_reopened_after_finalizer')
   c.execute('UPDATE public.units SET code=code WHERE id=%s',[first['unit']])
  except psycopg.Error as failed:error=failed.diag.message_primary
  finally:c.execute('ROLLBACK')
 require(error=='curriculum_transition_footprint_forbidden','sealed_read_permitted_sideeffect:'+str(error));require(protected(database)==before,'sealed_read_denial_not_fullrollback')
 return {'all3PureReadRootsAllowedAfterImmediateFinalizer':True,'markerRemainsSealed':True,'subsequentProtectedWriteError':error,'wholeApplyAndReadTransactionRolledBack':True,'applicationRowsUnchanged':True}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'resume_old_pin_changed');require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'resume_baseline_changed')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],
  'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
  'scope':'Selected-context native resume and course/status reads only. Original answers/serving/media and wider mode-format qualification reused; no production, capacity or usability approval.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-resume-fence-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with fixture.seed_native_formats() as seed_proof:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['nativeFormatFixture']=seed_proof;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    b_account,b_context=core.add_fresh_learner(database,roles,control_context);fresh_account,fresh_context=core.add_fresh_learner(database,roles,control_context)
    admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    old_entries=re.findall(r"\('([^']+)','[a-f0-9]{64}','private\.",(ROOT/OLD_SQL).read_text());require(len(old_entries)==76 and len(set(old_entries))==76,'old76_source_count_invalid')
    with database.connect() as c:original_entries=definitions(c,old_entries)
    with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token;b_token=tokens[b_account['id']];fresh_token=tokens[fresh_account['id']]
     saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,warmup=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=warmup
     session=fixture.launch(base,stack,b_token,b_context,'diagnostic')['session']['id'];before=protected(database)
     active_control=sql_control(database,b_token,b_context,label='actual old109492 active native context before upgrade');active_edges=edge_reads(base,stack,b_token,b_context,include_start=True)
     fresh_control=sql_control(database,fresh_token,fresh_context,label='actual old109492 no-session context before upgrade');fresh_edges=edge_reads(base,stack,fresh_token,fresh_context,include_start=False)
     require(active_edges==expected_edges(active_control,active_edges['dashboard']['context'],include_start=True),'old_active_Edge_RPC_contract_differs')
     require(fresh_edges==expected_edges(fresh_control,fresh_edges['dashboard']['context'],include_start=False),'old_empty_Edge_RPC_contract_differs')
     require(protected(database)==before,'old_edge_reads_wrote_application_rows');require(active_control['values']['resume']['resumed'] and active_control['values']['resume']['session']['id']==session,'old_active_resume_not_actual_session')
     require(active_control['values']['modeConflictResume']['modeConflict'] is True,'original_crossmode_resume_semantics_not_exercised');require(fresh_control['values']['resume']['resumed'] is False,'fresh_context_has_unexpected_active_session')
     proof['oldAvailability']=old_availability(database,base,stack,admin_token,first,target,b_token,b_context,active_edges)
     old_read_definitions,proof['upgrade']=upgrade(database,original_entries,private)
     for label,record in [('old-active-control',active_control),('old-no-session-control',fresh_control)]: (private/(label+'.json')).write_text(json.dumps(record,indent=2,default=str)+'\n')
     check('actual old109492 read controls and preexisting resume/dashboard availability are recorded; atomic upgrade preserves old76 and adds2 readers')
     require(sql_control(database,b_token,b_context,label='new active')['values']==active_control['values'],'new_active_SQL_reads_changed');require(sql_control(database,fresh_token,fresh_context,label='new no-session')['values']==fresh_control['values'],'new_empty_SQL_reads_changed')
     proof['activeReads']=held_reads(database,base,stack,admin_token,first,target,b_token,b_context,active_edges,active_control,label='active native saved context',include_start=True)
     check('active native resume and selected status/lifecycle/dashboard remain exact and read-only during real disjoint APPLY and forward/reverse')
     proof['noSessionReads']=held_reads(database,base,stack,admin_token,first,target,fresh_token,fresh_context,fresh_edges,fresh_control,label='valid native context without sessions',include_start=False)
     check('selected readiness and course reads need no session and create none during real APPLY')
     completion=fixture.complete_mode(base,stack,b_token,b_context,'diagnostic');require(completion['sessionId']==session,'diagnostic_progression_replaced_saved_session')
     completed_control=sql_control(database,b_token,b_context,old_definitions=old_read_definitions,label='old109492 definitions restored inside rollback after actual completion');require(completed_control['values']['resume']['resumed'] is False,'completed_session_incorrectly_resumed')
     completed_edges=expected_edges(completed_control,active_edges['dashboard']['context'],include_start=False)
     require(edge_reads(base,stack,b_token,b_context,include_start=False)==completed_edges,'completed_Edge_old_RPC_contract_changed')
     proof['completedReads']=held_reads(database,base,stack,admin_token,first,target,b_token,b_context,completed_edges,completed_control,label='completed native baseline',include_start=False)
     with database.connect() as holder:
      g.begin(holder);holder.execute('SELECT private.ct_gate_programme(%s,true)',[first['programme']])
      try:
       before_fallback=protected(database);status,value=fixture.call(base,stack,b_token,'start-learning-session',{**fixture.selection(b_context),'mode':'diagnostic'})
       require(status==503 and value=={'error':'learning_context_service_unavailable'},'completed_resume_start_fallback_not_global');require(protected(database)==before_fallback,'completed_fallback_created_or_changed_session')
      finally:holder.execute('ROLLBACK')
     proof['completedStartFallback']={'resumeReturnedFalse':True,'edgeStartFallbackHttpStatus':503,'noApplicationMutationOrNewSession':True}
     check('completed native resume returns false; selected reads remain exact while Edge start fallback retains global exclusion')
     proof['refusals']=entry_and_refusal_matrix(database,base,stack,admin_token,first,target,tokens,b_token,b_context,fresh_token,fresh_context,control_context)
     check('all3 read entries exclude same-programme APPLY before0DML; same-person, global, foreign and mixed routes refuse safely and fresh launch stays global')
     proof['sealedReadFirewall']=sealed_denial(database,base,stack,admin_token,first,target,b_token,b_context)
     check('sealed APPLY admits pure reads after finalization but rejects protected side effects and rolls the whole transaction back')
     replay,_=q.call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'resume_changed_old_receipt_replay');proof['oldReceiptReplayExact']=True
     proof['mandatoryCatalogue']=q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78;expected_catalogue=s.catalogue(database)
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'resume_logout_failed')
    with database.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'resume_auth_or_resource_proofs_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'resume_apply_permits_survived')
    require(s.catalogue(database)==expected_catalogue,'resume_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'resume_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'resume_owned_network_survived')
  require(not scratch.exists(),'resume_bundle_survived');require(proof['runnerSources']==hashes(),'resume_sources_changed_during_execution')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'resume_edge_input_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('old receipt,315 mandatory guards,78 bound entries, source/catalogue/auth/resource and owned-provider cleanup remain exact')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local resume-fence qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
