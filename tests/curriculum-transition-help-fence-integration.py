#!/usr/bin/env python3
"""Focused ordinary saved-session help in one newly owned local provider.

Prior runners/evidence remain exact. Synthetic guide INSERTs use real immutable
version triggers. Held transactions prove exclusion, never production capacity.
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

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, DoStmt, GrantStmt
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('unchanged_first_binding_helpers',ROOT/'tests/curriculum-transition-first-binding-integration.py')
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
l,r,s,q,core,require,g,a,compat,fixture=f.l,f.r,f.s,f.q,f.core,f.require,f.g,f.a,f.compat,f.fixture
OLD_SQL='tests/fixtures/curriculum-transition-help-v1.sql'
OLD_SHA='cada4984ec60aa96ddcdd005864b6fc0998421a0a94ebad689fb2edfb181e42c'
SELF='tests/curriculum-transition-help-fence-integration.py'
BASELINE=Path('/workspace/work/sprint-18/scoped-help/evidence/baseline-manifest.json')
BASELINE_SHA='1a0438fbe923c2bb8778491e9d6bd3741d6e33aa8e6d0cfe4ebd7c3587c04213'
PRIOR='docs/evidence/sprint-18-first-binding-provider-20261211.json'
PRIOR_SHA='113b187c2c175e78ca1698a1913dc21bfa41132eb4bbae2a2caef46917339e2b'
HELPER='private.ct_existing_operation_entry'
TUPLE='private.ct_existing_help_entry'
ATOMIC='public.record_remediation_help_atomic(uuid,uuid,uuid,uuid,uuid,text,text,integer,text,uuid,integer,uuid,text,text,text,text,jsonb)'
ITEM_HELP='public.service_record_item_help(uuid,uuid,uuid,uuid,integer)'
PREFIXES={ATOMIC,ITEM_HELP}
FILES=tuple(dict.fromkeys((*f.FILES,SELF,OLD_SQL,PRIOR)))


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def protected(database):return l.protected(database)
def reused():
 data=(ROOT/PRIOR).read_bytes();require(hashlib.sha256(data).hexdigest()==PRIOR_SHA,'help_prior_receipt_changed');prior=json.loads(data)
 require(prior['passed'] and len(prior['runnerSources'])==85,'help_prior_first_binding_incomplete')
 changed={name for name,h in prior['runnerSources'].items() if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=h}
 require(changed=={'supabase/proposals/curriculum-transition/entries.sql',core.TRANSITION_SQL},'help_unexpected_prior_input_drift:'+str(sorted(changed)))
 return {'path':PRIOR,'sha256':PRIOR_SHA,'priorInputs':85,'unchangedInputs':83,'declaredChangedInputs':sorted(changed),
  'scope':'Reuse unchanged serving/answer/draft/lifecycle/first-binding and ordinary launch algorithms. Prior help-global refusal is superseded for ordinary native saved sessions; media/legacy help remains source-qualified, not a fresh journey.'}


def seed_guides(database,context):
 """New technical-fixture guides only; existing content and histories exact."""
 with database.connect() as c,c.transaction():
  templates={}
  for mode in ('practice','chapter_review'):
   rows=c.execute('SELECT DISTINCT i.item_template_id FROM public.assessment_blueprints b JOIN public.assessment_blueprint_items bi ON bi.assessment_blueprint_id=b.id JOIN public.items i ON i.id=bi.item_id WHERE b.curriculum_release_id=%s AND b.unit_id=%s AND b.purpose=%s',[context['release'],context['unit'],mode]).fetchall()
   require(len(rows)==1,'help_fixture_expected_one_template_per_mode');templates[mode]=str(rows[0][0])
  require(templates['practice']!=templates['chapter_review'],'help_fixture_mode_templates_not_distinct')
  require(c.execute('SELECT count(*) FROM public.item_template_remediation_guides WHERE item_template_id=ANY(%s::uuid[])',[list(templates.values())]).fetchone()==(0,),'help_fixture_existing_template_guide')
  require(c.execute('SELECT count(*) FROM public.skill_remediation_guides WHERE skill_id=%s',[context['skill']]).fetchone()==(0,),'help_fixture_existing_skill_guide')
  metadata=Jsonb({'synthetic':True,'purpose':'owned programme-scoped help qualification','noCurriculumOrSmeApprovalClaim':True})
  content=['Փորձնական ուղեցույց','Կարդա առաջադրանքի պահանջը և ստուգիր քայլերդ։','Նախ պարզիր՝ ինչ է պահանջվում առաջադրանքում։','Ընտրիր քայլերի հերթականությունը և ստուգիր այն։','Օրինակ՝ օրացույցում նախ գտիր նշված օրը, ապա ստուգիր ամիսը։']
  skill=str(c.execute('INSERT INTO public.skill_remediation_guides(skill_id,misconception_code,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,status,guide_version,metadata) VALUES(%s,%s,%s,%s,%s,%s,%s,\'published\',1,%s) RETURNING id',[context['skill'],'synthetic_scoped_help',*content,metadata]).fetchone()[0])
  template=str(c.execute('INSERT INTO public.item_template_remediation_guides(item_template_id,trigger_error_code,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,allowed_parameter_keys,status,guide_version,metadata) VALUES(%s,NULL,%s,%s,%s,%s,%s,\'{}\'::text[],\'published\',1,%s) RETURNING id',[templates['chapter_review'],*content,metadata]).fetchone()[0])
  versions=c.execute('SELECT guide_scope,guide_source_id::text,guide_version,id::text FROM public.remediation_guide_versions WHERE guide_source_id=ANY(%s::uuid[]) ORDER BY guide_scope',[[skill,template]]).fetchall()
  require(len(versions)==2 and {x[0] for x in versions}=={'skill','template'} and all(x[2]==1 for x in versions),'help_fixture_immutable_versions_not_created')
 return {'newSkillGuideId':skill,'newReviewTemplateGuideId':template,'immutableGuideVersionsCreatedByOriginalTriggers':2,'modeTemplatesDistinct':True,'existingPublishedOrHistoricalRowsEdited':False,'syntheticTechnicalContentOnly':True}
def guide_rows(c,context):
 skills=[str(row[0]) for row in c.execute('SELECT id FROM public.skill_remediation_guides WHERE skill_id=%s',[context['skill']])]
 templates=[str(row[0]) for row in c.execute('SELECT g.id FROM public.item_template_remediation_guides g WHERE g.item_template_id IN(SELECT i.item_template_id FROM public.items i JOIN public.assessment_blueprint_items bi ON bi.item_id=i.id JOIN public.assessment_blueprints b ON b.id=bi.assessment_blueprint_id WHERE b.curriculum_release_id=%s AND b.unit_id=%s)',[context['release'],context['unit']])]
 result={}
 for table,ids in [('public.skill_remediation_guides',skills),('public.item_template_remediation_guides',templates)]:
  result[table]=[row[0] for row in c.execute(sql.SQL('SELECT to_jsonb(t) FROM {} t WHERE id=ANY(%s::uuid[]) ORDER BY id').format(sql.Identifier(*table.split('.'))),[ids])]
 result['public.remediation_guide_versions']=[row[0] for row in c.execute('SELECT to_jsonb(t) FROM public.remediation_guide_versions t WHERE guide_source_id=ANY(%s::uuid[]) ORDER BY guide_scope,guide_source_id,guide_version',[skills+templates])]
 return result
def snapshot(c,student,context):return {**l.snapshot(c,student,context),**guide_rows(c,context)}
def read_snapshot(database,token,context):
 with database.connect() as c:return snapshot(c,compat.claims(token)['sub'],context)
def body(session,item,level=None,after=False):
 value={'sessionId':session,'sessionItemId':item}
 if level is not None:value['hintState']={'level':level,'afterAnswer':after}
 return value
def help_sql(c,token,request):
 claims=compat.claims(token)
 return c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,\'help\',%s::jsonb)',[claims['sub'],claims['session_id'],request['sessionId'],Jsonb({**request,'expectedMode':None})]).fetchone()[0]
def pre_steps(session,item):
 return [('level1',body(session,item,0),200),('duplicateLevel0',body(session,item,0),409),('wrongPhase1',body(session,item,1,True),409),
  ('missingStateLevel2',body(session,item),200),('level3',body(session,item,2),200),('atCap',body(session,item,3),409)]
def post_steps(session,item):
 return [('postErrorLevel2',body(session,item,1,True),200),('duplicatePostLevel1',body(session,item,1,True),409),('wrongPrePhase2',body(session,item,2,False),409),
  ('missingStatePostLevel3',body(session,item),200),('postCap',body(session,item,3,True),409)]
def sql_control(database,token,context,steps,overrides):
 before_hash=protected(database);student=compat.claims(token)['sub']
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'");c.execute('SET LOCAL search_path=pg_catalog')
  try:
   for definition in overrides:c.execute(definition)
   before=snapshot(c,student,context);records=[]
   for name,request,expected in steps:
    c.execute('SAVEPOINT help_request');c.execute('SET LOCAL ROLE service_role')
    try:response=help_sql(c,token,request);status=200
    except psycopg.Error as error:
     c.execute('ROLLBACK TO SAVEPOINT help_request')
     require(error.sqlstate=='HNT01' and error.diag.message_primary=='hint_state_conflict','help_control_unexpected_error:'+str(error.sqlstate));status=409;response={'error':'hint_state_conflict'}
    c.execute('RESET ROLE');c.execute('RELEASE SAVEPOINT help_request');require(status==expected,'help_control_status_changed:'+name)
    records.append({'name':name,'status':status,'response':response,'rows':snapshot(c,student,context)})
  finally:c.execute('ROLLBACK')
 require(protected(database)==before_hash,'help_original_control_not_rolled_back')
 return {'before':before,'steps':records,'actualOldCadaCandidateInstalled':not overrides,'oldCadaHelperAndGuardedRecordersRestoredInsideRollback':bool(overrides),'rolledBack':True}


def upgrade(database,originals,private):
 old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text();left=s.definitions(old);right=s.definitions(new)
 require({n for n in set(left)|set(right) if left.get(n)!=right.get(n)}=={HELPER,TUPLE},'help_unexpected_function_delta')
 old_ast=parse_sql(old);new_ast=parse_sql(new);raw=new.encode()
 def chunk(node):return raw[node.stmt_location:node.stmt_location+node.stmt_len].decode() if node.stmt_len else raw[node.stmt_location:].decode()
 def unchanged(text,tree):
  source=text.encode();result=[]
  for node in tree:
   if isinstance(node.stmt,(CreateFunctionStmt,GrantStmt)):continue
   block=source[node.stmt_location:node.stmt_location+node.stmt_len].decode() if node.stmt_len else source[node.stmt_location:].decode()
   if isinstance(node.stmt,DoStmt) and '$install_entries$' in block:continue
   result.append(RawStream()(node.stmt))
  return result
 require(unchanged(old,old_ast)==unchanged(new,new_ast),'help_changed_other_schema_or_installers')
 before=protected(database)
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');rows=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(rows)==78,'help_old78_gap')
  prior={row[0]:row for row in rows};old_defs=r.definitions(c,PREFIXES);tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
 overrides=[s.raw_function(old,HELPER)]+[old_defs[name] for name in sorted(PREFIXES)]
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog')
  for identity,definition in originals.items():
   require(g.entry_metadata(c,identity)['sourceSha256']==prior[identity][3],'help_old_prefix_drift');c.execute(definition)
  c.execute('DELETE FROM private.curriculum_transition_entry_bindings')
  for node in new_ast:
   stmt=node.stmt;text=chunk(node);name='.'.join(x.sval for x in stmt.funcname) if isinstance(stmt,CreateFunctionStmt) else None
   if name in (HELPER,TUPLE) or isinstance(stmt,GrantStmt) and TUPLE in text or isinstance(stmt,DoStmt) and '$install_entries$' in text:c.execute(text+';')
  c.execute("NOTIFY pgrst,'reload schema'")
 with database.connect() as c:
  c.execute('SET search_path=pg_catalog');current=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(current)==78 and {x[0] for x in current}==set(prior),'help_new78_gap');changed=[]
  for identity,oid,business,guarded,metadata in current:
   old_row=prior[identity];actual=g.entry_metadata(c,identity)
   require(oid==old_row[1]==actual['oid'] and business==old_row[2] and metadata==old_row[4]==actual['metadata'] and guarded==actual['sourceSha256'],'help_changed_original_body_or_metadata:'+identity)
   if guarded!=old_row[3]:changed.append(identity)
  require(set(changed)==PREFIXES,'help_changed_wrong_recorders');require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'help_changed_original105_metadata')
  for role in ('anon','authenticated'):require(not c.execute("SELECT has_function_privilege(%s,'private.ct_existing_help_entry(uuid,uuid,uuid,uuid)','EXECUTE')",[role]).fetchone()[0],'help_new_helper_exposed')
  require(c.execute("SELECT has_function_privilege('service_role','private.ct_existing_help_entry(uuid,uuid,uuid,uuid)','EXECUTE')").fetchone()[0],'help_tuple_service_execute_missing')
 require(protected(database)==before,'help_upgrade_changed_rows')
 (private/'entry-binding-delta.json').write_text(json.dumps({'changedPrefixes':changed,'all78CurrentBindings':current},indent=2,default=str)+'\n')
 return overrides,{'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(new.encode()).hexdigest(),'changedExistingHelper':HELPER,'newTupleHelper':TUPLE,'changedPrefixes':changed,
  'all78BusinessBodiesOidAclSettingsDefaultsExact':True,'all105TableAndTriggerMetadataExact':True,'applicationRowsUnchanged':True,'noGuardSchemaReinstallation':True,'fixtureAtomicUpgradeOnly':True}


def tuple_gates(database,token,context,session,item,item_id):
 before=protected(database);student=compat.claims(token)['sub']
 with database.connect() as c:
  other_item=c.execute('SELECT bi.item_id::text FROM public.assessment_blueprint_items bi JOIN public.assessment_blueprints b ON b.id=bi.assessment_blueprint_id WHERE b.curriculum_release_id=%s AND bi.item_id<>%s ORDER BY bi.item_id LIMIT 1',[context['release'],item_id]).fetchone()
  require(other_item is not None,'help_tuple_fixture_needs_distinct_real_item')
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SELECT private.ct_existing_help_entry(%s,%s,%s,%s)',[student,session,item,item_id]);require(r.dml(c)==0,'help_tuple_entry_wrote_rows')
   programme=g.expect_error(database,lambda x:x.execute('SELECT private.ct_gate_programme(%s,true)',[context['programme']]),{'curriculum_transition_busy'})
   person=g.expect_error(database,lambda x:x.execute('SELECT private.ct_gate_learner(%s)',[student]),{'curriculum_transition_busy'})
  finally:c.execute('ROLLBACK')
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_global(false)')
  try:mixed=g.expect_error(database,lambda x:x.execute('SELECT private.ct_existing_help_entry(%s,%s,%s,%s)',[student,session,item,other_item[0]]),{'curriculum_transition_busy'})
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'help_tuple_probes_changed_rows')
 return {'validSavedTupleProtectedDml':0,'programmeBeforeBusiness':programme,'personBeforeBusiness':person,'mixedItemRequiresGlobalExclusive':mixed,'allApplicationRowsUnchanged':True}


def verify_charge(c,before,after,request,response,scope):
 events_before=before['public.remediation_events'];events_after=after['public.remediation_events']
 require(len(events_after)==len(events_before)+1,'help_did_not_add_exactly_one_event')
 old_ids={row['id'] for row in events_before};event=next(row for row in events_after if row['id'] not in old_ids)
 require(event['session_item_id']==request['sessionItemId'] and event['hint_level']==response['level'] and event['guide_scope']==scope,'help_event_wrong_scope_or_level')
 require(event['stage']==response['stage'] and event['context']==('post_error' if response['postAnswer'] else 'pre_answer'),'help_event_phase_or_stage_wrong')
 require(event['rendered_title_hy']==response['titleHy'] and event['rendered_strategy_hy']==response['strategyHy'] and event['rendered_content_hy']==response['contentHy'],'help_rendered_event_does_not_match_response')
 require(c.execute('SELECT count(*) FROM public.remediation_guide_versions WHERE id=%s AND guide_source_id=%s AND guide_version=%s AND guide_scope=%s',[event['guide_snapshot_id'],event['guide_source_id'],event['guide_version'],event['guide_scope']]).fetchone()==(1,),'help_immutable_guide_link_missing')
 li=next(row for row in after['public.learning_session_items'] if row['id']==request['sessionItemId']);require(li['hint_level_used']==response['level'],'help_saved_level_wrong')
 exposure=next(row for row in after['public.student_item_exposure_events'] if row['session_item_id']==request['sessionItemId']);require(exposure['help_used'] and exposure['hint_level_used']==response['level'],'help_exposure_not_synced')
 require(after['public.attempts']==before['public.attempts'],'help_changed_answer_grading_rows')
 for table in ('public.skill_remediation_guides','public.item_template_remediation_guides','public.remediation_guide_versions'):require(after[table]==before[table],'help_changed_guide_source_or_version')


def during_apply(database,base,stack,admin,first,target,token,context,steps,old_control,*,label,scope):
 before=read_snapshot(database,token,context);require(before==old_control['before'],'help_control_initial_rows_differ');payload=l.apply_payload(database,base,stack,admin,first,target)
 with database.connect() as c:a_students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 originals=q.originals(database,a_students);success=0;conflicts=0;previous=before
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=core.service_in_transaction(c,admin,'commit',payload);c.execute('RESET ROLE');mark=g.marker(c)
   for (name,request,expected),old_step in zip(steps,old_control['steps']):
    status,response=fixture.call(base,stack,token,'get-remediation-help',request);require(status==expected,'native_help_status_wrong:'+label+':'+name+':'+str(status)+':'+str(response.get('error')))
    after=read_snapshot(database,token,context);l.compare_control({'before':before,'after':old_step['rows'],'response':old_step['response']},response,after)
    if status==200:
     require(response['guideScope']==scope,'help_resolver_scope_wrong')
     with database.connect() as reader:verify_charge(reader,previous,after,request,response,scope)
     success+=1
    else:require(after==previous and response=={'error':'hint_state_conflict'},'stale_help_charged_again');conflicts+=1
    previous=after
   require(c.execute('SELECT txid_current()').fetchone()[0]==mark['fullTransactionId'],'A_ended_before_B_help');c.execute('COMMIT')
  finally:c.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(read_snapshot(database,token,context)==previous and q.originals(database,a_students)==originals,'help_forward_reverse_changed_latest_B_or_original_A')
 return {'label':label,'successfulHelpCharges':success,'stalePhaseOrCapConflicts':conflicts,'guideScope':scope,'fullOriginalResponsesAndAllEffectsMatch':True,
  'includesLearnerGenerationExposureMetadataAndRenderedImmutableGuideEvents':True,'staleRepeatIs409AndNoDmlNotIdempotentSuccess':True,'missingHintStateRetainsOriginalAdvanceSemantics':any('hintState' not in request for _,request,_ in steps),
  'answerRowsUnchangedByHelp':True,'guideVersionsUnchanged':True,'BHelpCommittedWhileAApplyOpen':True,'latestBAndOriginalAPreservedThroughForwardReverse':True,
  'forwardReceipt':result['receipt'],'reverseReceipt':back['receipt'],'functionalNotPerformance':True}


def late_failure(database,base,stack,token,context,request,*,relation):
 before=protected(database);rows=read_snapshot(database,token,context)
 with database.connect() as c,c.transaction():
  c.execute("CREATE FUNCTION private.owned_help_late_failure() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $b$ BEGIN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03',DETAIL='owned_help_late_failure_reached'; END;$b$")
  event='UPDATE' if relation=='public.learning_session_items' else 'INSERT'
  c.execute(sql.SQL('CREATE TRIGGER zzzzzy_owned_help_late_failure AFTER {} ON {} FOR EACH ROW EXECUTE FUNCTION private.owned_help_late_failure()').format(sql.SQL(event),sql.Identifier(*relation.split('.'))))
 try:
  detail=None
  with database.connect() as c:
   g.begin(c)
   try:c.execute('SET LOCAL ROLE service_role');help_sql(c,token,request)
   except psycopg.Error as error:detail=error.diag.message_detail
   finally:c.execute('ROLLBACK')
  require(detail=='owned_help_late_failure_reached','help_fault_not_actually_reached')
  status,response=fixture.call(base,stack,token,'get-remediation-help',request);require(status==503 and response=={'error':'learning_context_service_unavailable'},'help_late_failure_not_sanitized')
  require(read_snapshot(database,token,context)==rows and protected(database)==before,'help_late_failure_leaked_charge_or_event')
 finally:
  with database.connect() as c,c.transaction():c.execute(sql.SQL('DROP TRIGGER zzzzzy_owned_help_late_failure ON {}').format(sql.Identifier(*relation.split('.'))));c.execute('DROP FUNCTION private.owned_help_late_failure()')
 return {'afterNativeMutation':relation,'faultActuallyReached':True,'httpStatus':503,'hintEventExposureGenerationAndAllApplicationRowsRolledBack':True}


def own_firewall(database,base,stack,admin,first,target,token,request):
 before=protected(database);payload=l.apply_payload(database,base,stack,admin,first,target);error=None
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(c,admin,'commit',payload);c.execute('RESET ROLE');c.execute('SET CONSTRAINTS ALL IMMEDIATE');c.execute('SET LOCAL ROLE service_role');help_sql(c,token,request)
  except psycopg.Error as failed:error=failed.diag.message_primary
  finally:c.execute('ROLLBACK')
 require(error=='curriculum_transition_footprint_forbidden','sealed_APPLY_permitted_help_charge:'+str(error));require(protected(database)==before,'sealed_help_not_fullrollback')
 return {'afterImmediateFinalizer':True,'error':error,'wholeApplyAndHelpChargeRolledBack':True}
def answer_question(base,stack,token,session,question,*,correct):
 revision=None
 if question['item']['type'] in fixture.DEFINITIONS:
  _,draft=fixture.save_draft(base,stack,token,session,question,correct=correct,revision=question['draftRevision']);revision=draft['draftRevision']
 return fixture.answer(base,stack,token,session,question,correct=correct,draft_revision=revision)[1]
def ensure_ready(base,stack,token,context):
 progress=[]
 for count in range(4):
  status=fixture.positive(base,stack,token,'get-mastery-check-status',{**fixture.selection(context),'mode':'mastery_check'})
  if status['readiness'] and all(row['ready'] for row in status['readiness']):return {'additionalPracticeSessions':len(progress),'naturallyReady':True,'progression':progress}
  require(count<3,'help_fixture_natural_readiness_bound_exceeded')
  started=fixture.launch(base,stack,token,context,'practice');progress.append(l.complete_started_mode(base,stack,token,context,'practice',started['session']['id']))
 raise RuntimeError('help_readiness_unreachable')


def exclusions(database,base,stack,admin,first,target,tokens,token,context,request,control_context,diagnostic,mastery):
 before=protected(database);checks=[]
 for session,item in (diagnostic,mastery):
  status,response=fixture.call(base,stack,token,'get-remediation-help',body(session,item,0));require(status==409 and response=={'error':'help_not_available_in_assessment'},'assessment_help_denial_changed');checks.append({'case':'assessmentHelpDenied','status':status})
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_global(true)')
  try:
   status,response=fixture.call(base,stack,token,'get-remediation-help',request);require(status==503 and response=={'error':'learning_context_service_unavailable'},'global_holder_admitted_help');checks.append({'case':'globalExclusiveHolder','status':status})
  finally:holder.execute('ROLLBACK')
 with database.connect() as holder:
  g.begin(holder);holder.execute('SELECT private.ct_gate_programme(%s,true)',[context['programme']])
  try:
   status,response=fixture.call(base,stack,token,'get-remediation-help',request);require(status==503 and response=={'error':'learning_context_service_unavailable'},'same_programme_admitted_help');checks.append({'case':'sameProgramme','status':status})
  finally:holder.execute('ROLLBACK')
 status,response=fixture.call(base,stack,tokens[first['studentId']],'get-remediation-help',request);require(status in(403,404),'foreign_school_help_not_refused');checks.append({'case':'foreignSchool','status':status})
 with database.connect() as c:
  first_item=c.execute('SELECT id::text,item_id::text FROM public.learning_session_items WHERE session_id=%s ORDER BY ordinal LIMIT 1',[request['sessionId']]).fetchone()
  mixed=c.execute('SELECT id::text FROM public.learning_session_items WHERE session_id=%s AND id<>%s ORDER BY ordinal LIMIT 1',[request['sessionId'],first_item[0]]).fetchone()
 if mixed:
  wrong={**request,'sessionItemId':mixed[0]};status,response=fixture.call(base,stack,token,'get-remediation-help',wrong);require(status in(403,409),'wrong_question_help_not_refused');checks.append({'case':'wrongQuestionContext','status':status})
 require(protected(database)==before,'earlier_help_exclusions_changed_rows')
 # The same authorized B person as A is refused before any hint state check.
 same_token=tokens[control_context['studentId']];fixture.complete_mode(base,stack,same_token,control_context,'diagnostic')
 same_session=fixture.launch(base,stack,same_token,control_context,'practice')['session']['id'];question=fixture.serve(base,stack,same_token,same_session);same_request=body(same_session,question['sessionItemId'],0)
 payload=l.apply_payload(database,base,stack,admin,first,target);before_same=protected(database)
 with database.connect() as holder:
  g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(holder,admin,'commit',payload);status,response=fixture.call(base,stack,same_token,'get-remediation-help',same_request)
   require(status==503 and response=={'error':'learning_context_service_unavailable'},'same_person_help_not_busy');checks.append({'case':'samePersonOtherProgramme','status':status})
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before_same,'same_person_refusal_changed_rows')
 return {'checks':checks,'earlierExclusionsApplicationRowsUnchanged':True,
  'samePersonSetupUsesOrdinaryNativeBaselinePractice':True,'refusedSamePersonApplicationRowsUnchanged':True,
  'legacyAndMedia':'Source-qualified native/unbound fallback and identical serve/help media predicate; prior real media exclusion reused. No fresh legacy/media-help journey.'}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'help_old_pin_changed');require(hashlib.sha256(BASELINE.read_bytes()).hexdigest()==BASELINE_SHA,'help_baseline_changed')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir();run=secrets.token_hex(12);source_commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source_commit,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],
  'baselineManifestSha256':BASELINE_SHA,'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
  'sourceOnlyFollowup':'Original configuration declares preAnswerHelpRequiresBlankDraft; current native help does not enforce it. This concurrency slice preserves original behavior and asserts no invented draft denial.',
  'scope':'Ordinary saved-session Practice/Review hints; canonical original grading and3level hint policy. Legacy/media exclusions source-qualified; no production, media journey, content approval or capacity qualification.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  proof['reusedEvidence']=reused();g.archive_sources(out,proof['runnerSources']);plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-help-fence-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':q.digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan)
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with l.ordinary_native_seed() as seed_proof:roles=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['unchangedOrdinaryFixture']=seed_proof;setup=core.seed_revision_contexts(database,roles);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    b_account,b_context=core.add_fresh_learner(database,roles,control_context);proof['guideFixture']=seed_guides(database,b_context);admin=q.work.erasure.create_global_admin(database);admin['school']=None;roles['accounts'].append(admin)
    identities=re.findall(r"\('([^']+)','[a-f0-9]{64}','private\.",(ROOT/OLD_SQL).read_text());require(len(identities)==78,'help_old78_source_gap')
    with database.connect() as c:original_entries=r.definitions(c,identities);original_guides=guide_rows(c,b_context)
    with database.connect() as c,c.transaction():c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source_commit,private) as base:
     tokens={actor['id']:q.reversal.signin(stack,actor) for actor in roles['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token;b_token=tokens[b_account['id']]
     saved={ctx['studentId']:q.reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     version=q.p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,warmup=q.p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=warmup
     diagnostic=fixture.complete_mode(base,stack,b_token,b_context,'diagnostic')['sessionId']
     started=fixture.launch(base,stack,b_token,b_context,'practice');practice=started['session']['id'];question=fixture.serve(base,stack,b_token,practice);steps=pre_steps(practice,question['sessionItemId'])
     old_control=sql_control(database,b_token,b_context,steps,[]);(private/'actual-old-cada-practice-help-control.json').write_text(json.dumps(old_control,indent=2,default=str)+'\n')
     overrides,proof['upgrade']=upgrade(database,original_entries,private)
     check('actual original Practice hint control and native immutable guides retained; only help admission/tuple helper and2 prefixes change with78 original bodies/315guards exact')
     proof['tupleGates']=tuple_gates(database,b_token,b_context,practice,question['sessionItemId'],question['item']['id'])
     proof['lateFailures']=[late_failure(database,base,stack,b_token,b_context,steps[0][1],relation=relation) for relation in ('public.learning_session_items','public.remediation_events')]
     proof['ownApplyFirewall']=own_firewall(database,base,stack,admin_token,first,target,b_token,steps[0][1])
     check('exact saved tuple takes programme/person keys before0DML; mixed tuples stayglobal; late hint/event failures and sealedAPPLY roll back all charges')
     proof['helpCases']=[during_apply(database,base,stack,admin_token,first,target,b_token,b_context,steps,old_control,label='Practice pre-answer levels1to3',scope='skill')]
     answer_question(base,stack,b_token,practice,question,correct=True);proof['practiceCompletion']=l.complete_started_mode(base,stack,b_token,b_context,'practice',practice)
     proof['naturallyEarnedMasteryReadiness']=ensure_ready(base,stack,b_token,b_context)
     mastery=fixture.launch(base,stack,b_token,b_context,'mastery_check')['session']['id'];mastery_question=fixture.serve(base,stack,b_token,mastery)
     proof['masteryCompletion']=l.complete_started_mode(base,stack,b_token,b_context,'mastery_check',mastery,correct=[True,False])
     review=fixture.launch(base,stack,b_token,b_context,'chapter_review')['session']['id'];review_question=fixture.serve(base,stack,b_token,review)
     review_pre=[('reviewLevel1',body(review,review_question['sessionItemId'],0),200)]
     review_control=sql_control(database,b_token,b_context,review_pre,overrides);(private/'review-pre-control.json').write_text(json.dumps(review_control,indent=2,default=str)+'\n')
     proof['helpCases'].append(during_apply(database,base,stack,admin_token,first,target,b_token,b_context,review_pre,review_control,label='Review pre-answer level1',scope='template'))
     answer_question(base,stack,b_token,review,review_question,correct=False)
     review_post=post_steps(review,review_question['sessionItemId']);post_control=sql_control(database,b_token,b_context,review_post,overrides);(private/'review-post-control.json').write_text(json.dumps(post_control,indent=2,default=str)+'\n')
     proof['helpCases'].append(during_apply(database,base,stack,admin_token,first,target,b_token,b_context,review_post,post_control,label='Review post-error levels2to3',scope='template'))
     check('Practice and Review pre/post-error help match original responses/generations/events; stale phase/duplicate/cap409 nevercharge and missingstate advances normally')
     with database.connect() as c:
      diag_item=c.execute('SELECT id::text FROM public.learning_session_items WHERE session_id=%s ORDER BY ordinal LIMIT 1',[diagnostic]).fetchone()[0]
     proof['exclusions']=exclusions(database,base,stack,admin_token,first,target,tokens,b_token,b_context,review_post[0][1],control_context,(diagnostic,diag_item),(mastery,mastery_question['sessionItemId']))
     proof['reviewCompletion']=l.complete_started_mode(base,stack,b_token,b_context,'chapter_review',review)
     replay,_=q.call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'help_old_receipt_changed');proof['oldReceiptReplayExact']=True
     with database.connect() as c:require(guide_rows(c,b_context)==original_guides,'help_guide_versions_changed_during_run')
     proof['mandatoryCatalogue']=q.catalogue_assertions(database);proof['mandatoryCatalogue']['currentEntryBindings']=78;expected_catalogue=s.catalogue(database)
     for token in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in(200,204),'help_logout_failed')
    with database.connect() as c:
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'help_auth_or_resource_proof_survived')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'help_apply_permit_survived')
    require(s.catalogue(database)==expected_catalogue,'help_catalogue_drift');docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'help_owned_container_survived');require(docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True).returncode==1,'help_owned_network_survived')
  require(not scratch.exists(),'help_bundle_survived');require(proof['runnerSources']==hashes(),'help_sources_changed_during_run')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'help_edge_source_changed')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('assessment/tenant/person/global refusals, immutable guides, oldreceipt, latestwork/history and source/catalogue/Auth/owned cleanup remain exact')
 except Exception as failed:
  if 'stack' in locals():proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local help qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
