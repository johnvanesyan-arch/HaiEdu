#!/usr/bin/env python3
"""Real existing-session answers under an owned programme-scoped APPLY.

No DSN/target/credentials accepted. Historical evidence and runners stay exact.
Rollback controls are independent from actual signed-in HTTP answers. Held
APPLY transactions are functional concurrency proofs, never latency samples.
"""
import argparse
from datetime import datetime,timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import time
import traceback
from types import SimpleNamespace
from uuid import uuid4
import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateStmt,CreateFunctionStmt,GrantStmt,DoStmt
from pglast.enums import ObjectType
from pglast.stream import RawStream
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('answer_programme_helpers',ROOT/'tests/curriculum-transition-programme-fence-integration.py')
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
a,p,core,require,digest=g.a,g.p,g.core,g.require,g.digest
compat,reversal,history,work,capacity=g.compat,g.reversal,g.history,g.work,g.capacity
OLD_SQL='tests/fixtures/curriculum-transition-programme-v1.sql'
OLD_SHA='19f3d3c07b362dd42cda24cdc297ac9cea20a98f520129067b46dd995a823619'
FIXTURE='tests/fixtures/curriculum_answer_scenarios.py'
RESOURCE_FIXTURE='tests/fixtures/curriculum_answer_resources.py'
HISTORY_FIXTURE='tests/fixtures/curriculum_answer_history.py'
NEW=('supabase/proposals/curriculum-transition/answer-links.sql','supabase/proposals/curriculum-transition/learner-coordination.sql',OLD_SQL,FIXTURE,'tests/curriculum-transition-answer-fence-integration.py')
FILES=tuple(dict.fromkeys((*g.FILES,*NEW,RESOURCE_FIXTURE,HISTORY_FIXTURE,'tests/fixtures/typed-fields-db.mjs','tests/fixtures/arrangement-db.mjs','tests/fixtures/exact-number-db.mjs')))
INTERNAL=(*g.INTERNAL,'private.ct_learner_row_attestations')
BASELINE=Path('/workspace/work/sprint-18/scoped-answers/evidence/baseline-manifest.json')
CLOCK_FIELDS={'created_at','updated_at','last_attempt_at','last_answered_at','answered_at','completed_at','last_activity_at','classified_at','checked_at','createdAt','updatedAt','completedAt','answeredAt','lastActivityAt','required_at','satisfied_at','cancelled_at','requiredAt','satisfiedAt','cancelledAt'}

def hashes():return {n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in FILES}
def ms(at):return round((time.perf_counter()-at)*1000,3)
def protected(database):return work.app_hash(database,exclude=('private.actor_rate_buckets',*INTERNAL))
def ready(*args):return p.ready(*args)
def call(*args,**kwargs):return p.call(*args,**kwargs)
def originals(database,students):return core.unchanged_learning(database,students)
def archive(out,bindings):g.archive_sources(out,bindings)
def scenario_module():
 spec=importlib.util.spec_from_file_location('owned_native_answer_scenarios',ROOT/FIXTURE);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def entry_specs():
 values=re.findall(r"\('([^']+)','([a-f0-9]{64})','private\.",(ROOT/g.ENTRY_FILE).read_text())
 require(len(values)==76 and len(dict(values))==76,'answer_entry_spec_count_changed');return dict(values)
def capture_original_entries(database):
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog')
  return {name:c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[name]).fetchone()[0] for name in entry_specs()}

def upgrade(database,original_definitions,private):
 """Isolated upgrade machinery, not a production hot-upgrade protocol.

 The old76 roots are restored to their captured pre-prefix definitions only
 inside this single owner-controlled installation transaction; all new prefixes
 are installed before it commits. Existing table/trigger declarations are not
 replayed. New helper tables/functions/trigger changes are applied explicitly.
 """
 old_ast=parse_sql((ROOT/OLD_SQL).read_text());new_text=(ROOT/core.TRANSITION_SQL).read_text();new_ast=parse_sql(new_text);raw=new_text.encode()
 old_objects={RawStream()(r.stmt) for r in old_ast if not isinstance(r.stmt,CreateFunctionStmt)}
 old_tables={r.stmt.relation.schemaname+'.'+r.stmt.relation.relname for r in old_ast if isinstance(r.stmt,CreateStmt)}
 old_names=g.old_rows_snapshot(database)
 for name in (*INTERNAL,'private.curriculum_transition_entry_bindings'):old_names.pop(name,None)
 before=g.old_rows_hash(database,old_names)
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='30s'")
  old_bindings={identity:(oid,source,guarded,metadata) for identity,oid,source,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(len(old_bindings)==76,'old_programme_entry_binding_gap')
  for identity,definition in original_definitions.items():
   require(g.entry_metadata(c,identity)['sourceSha256']==old_bindings[identity][2],'old_guarded_source_drift')
   c.execute(definition)
  c.execute('DELETE FROM private.curriculum_transition_entry_bindings')
  for name in g.relation_names():
   for trigger in g.TRIGGERS:c.execute(sql.SQL('DROP TRIGGER {} ON {}').format(sql.Identifier(trigger),sql.Identifier(*name.split('.'))))
  applied=[]
  for node in new_ast:
   stmt=node.stmt;canonical=RawStream()(stmt)
   if isinstance(stmt,CreateStmt) and stmt.relation.schemaname+'.'+stmt.relation.relname in old_tables:continue
   # Old installation DO blocks are not safely repeatable; the new entry
   # installer must run after the originals above are restored. A changed
   # coordination installer is reviewed separately below before application.
   if canonical in old_objects and not isinstance(stmt,DoStmt):continue
   if isinstance(stmt,DoStmt) and 'install_entries' not in raw[node.stmt_location:node.stmt_location+node.stmt_len].decode() and canonical in old_objects:continue
   end=node.stmt_location+node.stmt_len if node.stmt_len else len(raw)
   c.execute(raw[node.stmt_location:end].decode()+';');applied.append(type(stmt).__name__)
  c.execute("NOTIFY pgrst,'reload schema'")
 require(g.old_rows_hash(database,old_names)==before,'answer_upgrade_changed_learner_or_configuration_rows')
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog')
  bindings={identity:(oid,source,guarded,metadata) for identity,oid,source,guarded,metadata in c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings')}
  require(set(bindings)==set(old_bindings),'answer_upgrade_entry_identity_changed')
  changed=[]
  for identity,bound in bindings.items():
   current=g.entry_metadata(c,identity);old=old_bindings[identity]
   require(old[1]==bound[1],'native_original_business_body_changed:'+identity)
   require(current['oid']==old[0]==bound[0] and current['metadata']==old[3]==bound[3],'answer_entry_abi_acl_changed:'+identity)
   if bound[2]!=old[2]:changed.append(identity)
   require(current['sourceSha256']==bound[2],'answer_current_entry_hash_not_bound')
  require(len(changed)==7,'unexpected_number_of_native_entry_changes')
  (private/'entry-delta.json').write_text(json.dumps({'changed':changed,'bindings':bindings},indent=2)+'\n')
 return {'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(raw).hexdigest(),'applicationRowsUnchanged':True,'all76OidAclSettingsPreserved':True,'all76OriginalBusinessBodyHashesPreserved':True,
 'changedEntryIdentities':changed,'appliedStatementTypes':applied,'scope':'Captured originals restored/re-prefixed atomically in an isolated fixture; no open-transaction production upgrade claim.'}

def effect_snapshot(c,student,session):
 """All current direct learner/session/lifecycle effect rows, kept private.

 Shared data is protected by mandatory global exclusion; this projection also
 covers prospective classification tables outside the fixed105 when they have
 the native student/session/lifecycle identity. No answer keys are returned.
 """
 states=[r[0] for r in c.execute('SELECT id FROM public.chapter_mastery_states WHERE student_id=%s',[student])]
 rows={}
 columns=c.execute("SELECT n.nspname,t.relname,array_agg(a.attname ORDER BY a.attnum) FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped WHERE n.nspname IN('public','private') AND t.relkind='r' GROUP BY n.nspname,t.relname ORDER BY1,2".replace('ORDER BY1','ORDER BY 1')).fetchall()
 for schema,table,names in columns:
  relation=schema+'.'+table
  if relation in INTERNAL:continue
  predicates=[];params=[]
  for field,value in [('student_id',student),('session_id',session),('learning_session_id',session)]:
   if field in names:predicates.append(sql.SQL('{}=%s::uuid').format(sql.Identifier(field)));params.append(value)
  if table=='learning_sessions':predicates.append(sql.SQL('id=%s::uuid'));params.append(session)
  if 'chapter_mastery_state_id' in names and states:predicates.append(sql.SQL('chapter_mastery_state_id=ANY(%s::uuid[])'));params.append(states)
  if relation=='private.mastery_form_serialization_fences':predicates.append(sql.SQL("fence_kind='learner' AND entity_id=%s::uuid"));params.append(student)
  if not predicates:continue
  query=sql.SQL('SELECT to_jsonb(t) FROM {} t WHERE {} ORDER BY to_jsonb(t)::text COLLATE "C"').format(sql.Identifier(schema,table),sql.SQL(' OR ').join(predicates))
  rows[relation]=[r[0] for r in c.execute(query,params)]
 return rows

def normalize(value,attempt,*,row=False,preserved_clocks=frozenset(),identities=None):
 if isinstance(value,dict):
  return {k:('@generated-clock' if row and k in CLOCK_FIELDS and isinstance(v,str) and v not in preserved_clocks else normalize(v,attempt,row=row,preserved_clocks=preserved_clocks,identities=identities)) for k,v in value.items()}
 if isinstance(value,list):return [normalize(v,attempt,row=row,preserved_clocks=preserved_clocks,identities=identities) for v in value]
 if isinstance(value,str) and identities and value in identities:return identities[value]
 if isinstance(value,str) and value==attempt:return '@generated-attempt'
 return value

def rollback_control(database,student_token,session,body,db_payload,*,old_entry_definitions=None,prepare_draft=False,comparison_scope='same unchanged business without concurrent APPLY'):
 claims=compat.claims(student_token);before=protected(database)
 with database.connect() as c:
  g.begin(c);c.execute("SET LOCAL statement_timeout='15s'")
  try:
   if old_entry_definitions:
    for definition in old_entry_definitions.values():c.execute(definition)
   initial=effect_snapshot(c,claims['sub'],session);start=c.execute('SELECT clock_timestamp()').fetchone()[0]
   c.execute('SET LOCAL ROLE service_role')
   request=dict(db_payload)
   if prepare_draft:
    draft={**request,'saveDraft':True,'draftRevision':0}
    returned=c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],session,'draft',Jsonb(draft)]).fetchone()[0]
    require(returned.get('draftRevision')==1,'rollback_draft_control_revision_invalid');request['draftRevision']=returned['draftRevision']
   response=c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],session,'answer',Jsonb(request)]).fetchone()[0]
   c.execute('RESET ROLE');after=effect_snapshot(c,claims['sub'],session);end=c.execute('SELECT clock_timestamp()').fetchone()[0]
  finally:c.execute('ROLLBACK')
 require(protected(database)==before,'rollback_answer_control_left_data')
 require(response.get('attemptId'),'old_answer_control_no_attempt')
 return {'response':response,'before':initial,'after':after,'startedAt':start.isoformat(),'endedAt':end.isoformat(),
 'draftThenAnswerControl':prepare_draft,'answerRequest':request,'realSavedSessionAndAuthClaims':True,'controlTransactionRolledBack':True,'oldEntryDefinitionsUsed':bool(old_entry_definitions),'comparisonScope':comparison_scope}

def clock_values(value):
 found=set()
 if isinstance(value,dict):
  for k,v in value.items():
   if k in CLOCK_FIELDS and isinstance(v,str):found.add(v)
   found.update(clock_values(v))
 elif isinstance(value,list):
  for v in value:found.update(clock_values(v))
 return found

def uuid_values(value):
 found=set()
 if isinstance(value,dict):
  for v in value.values():found.update(uuid_values(v))
 elif isinstance(value,list):
  for v in value:found.update(uuid_values(v))
 elif isinstance(value,str) and re.fullmatch('[a-f0-9-]{36}',value):found.add(value)
 return found

def generated_id_map(before,after):
 existing=uuid_values(before);mapping={}
 for table,rows in after.items():
  for field in ('id','recommendation_instance_id'):
   generated=[r for r in rows if isinstance(r.get(field),str) and re.fullmatch('[a-f0-9-]{36}',r[field]) and r[field] not in existing]
   def semantic(row):return json.dumps({k:v for k,v in row.items() if k not in CLOCK_FIELDS and k not in ('id','recommendation_instance_id')},sort_keys=True)
   for number,row in enumerate(sorted(generated,key=semantic)):mapping[row[field]]='@generated:'+table+':'+field+':'+str(number)
 return mapping

def normalized_effects(rows,attempt,preserved_clocks,identities):
 return {table:sorted([normalize(row,attempt,row=True,preserved_clocks=preserved_clocks,identities=identities) for row in values],key=lambda x:json.dumps(x,sort_keys=True)) for table,values in rows.items()}


def snapshot(database,student,session):
 with database.connect() as c:return effect_snapshot(c,student,session)
def proof_count(c):return c.execute('SELECT count(*) FROM private.ct_learner_row_attestations WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current()').fetchone()[0]

def answer_during_apply(database,base,stack,admin,first,target,student_token,context,pending,fixture,control,*,correct=True,save_draft=False,existing_draft_revision=None,record=None,diagnostic_file=None):
 if record is None:record={}
 record['stage']='starting'
 session=pending['sessionId'];question=pending['question'];student=compat.claims(student_token)['sub'];mode=question['session']['mode']
 common=core.scope(first,target);preview,_=ready(base,stack,admin,common);payload=core.commit_payload(common,preview)
 body=fixture.answer_payload(session,question,correct=correct,draft_revision=existing_draft_revision);endpoint=fixture.endpoint_for(mode)
 before=snapshot(database,student,session)
 with database.connect() as c:a_students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
 starting=originals(database,a_students);preserved_clocks=clock_values(control['before'])
 with database.connect() as executor:
  g.begin(executor);executor.execute("SET LOCAL statement_timeout='15s'")
  try:
   result=core.service_in_transaction(executor,admin,'commit',payload);executor.execute('RESET ROLE')
   held=g.registry(executor);mark=g.marker(executor);global_key,a_key=g.gate_keys(executor,first['programme']);_,b_key=g.gate_keys(executor,context['programme'])
   require(global_key in held['sharedKeys'] and a_key in held['exclusiveKeys'] and global_key not in held['exclusiveKeys'],'answer_apply_not_programme_exclusive')
   require(mark['phase']=='sealed','answer_apply_not_sealed')
   draft=None
   if save_draft:
    draft,returned=fixture.save_draft(base,stack,student_token,session,question,correct=correct)
    body=fixture.answer_payload(session,question,correct=correct,draft_revision=returned['draftRevision'])
   started=time.perf_counter();status,response=fixture.call(base,stack,student_token,endpoint,body);http_ms=ms(started)
   record.update(stage='answer_response',answerHttpStatus=status,answerHttpMs=http_ms,mode=mode,publicType=question['item']['type'])
   require(status==200 and response.get('attemptId'),'scoped_native_answer_failed:'+str(status)+':'+str(response.get('error')))
   after=snapshot(database,student,session)
   if diagnostic_file:diagnostic_file.write_text(json.dumps({'request':body,'response':response,'before':before,'after':after,'control':control},indent=2,default=str)+'\n')
   replay_status,replay=fixture.call(base,stack,student_token,endpoint,body)
   record.update(stage='replay_response',replayHttpStatus=replay_status,replayedFlag=replay.get('replayed'))
   require(replay_status==200 and replay=={**response,'replayed':True},'native_answer_exact_replay_changed_response')
   require(snapshot(database,student,session)==after,'native_answer_replay_mutated_rows_or_generation')
   wrong={**body,'response':fixture.response_for(question,correct=not correct)}
   conflict_status,conflict=fixture.call(base,stack,student_token,endpoint,wrong)
   require(conflict_status==409 and conflict.get('error')=='answer_response_conflict','native_answer_conflict_contract_changed')
   require(snapshot(database,student,session)==after,'conflicting_answer_mutated_rows_or_draft')
   require(executor.execute('SELECT txid_current()').fetchone()[0]==mark['fullTransactionId'],'A_apply_ended_before_B_answer')
   new_ids=generated_id_map(before,after);old_ids=generated_id_map(control['before'],control['after'])
   require(normalize(response,response['attemptId'],row=True,preserved_clocks=preserved_clocks,identities=new_ids)==normalize(control['response'],control['response']['attemptId'],row=True,preserved_clocks=preserved_clocks,identities=old_ids),'old_new_full_answer_response_differs')
   require(normalized_effects(after,response['attemptId'],preserved_clocks,new_ids)==normalized_effects(control['after'],control['response']['attemptId'],preserved_clocks,old_ids),'old_new_answer_effect_rows_differ')
   require(executor.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'answer_left_resource_attestation_rows')
   executor.execute('COMMIT')
  finally:executor.execute('ROLLBACK')
 a.durable_receipt(database,result,payload['expectedStateSha256']);back=a.reverse(database,base,stack,admin,target,first)
 require(snapshot(database,student,session)==after,'A_forward_reverse_changed_latest_B_answer')
 require(originals(database,a_students)==starting,'A_forward_reverse_changed_original_results')
 record.update(stage='complete')
 return {**record,'mode':mode,'publicType':question['item']['type'],'endpoint':endpoint,'response':response,'answerHttpMs':http_ms,
 'beforeCounts':{k:len(v) for k,v in before.items()},'afterCounts':{k:len(v) for k,v in after.items()},
 'fullOldNewResponseEqualExceptDeclaredGeneratedIdsAndNewClocks':True,'fullEffectRowsEqualExceptDeclaredGeneratedIdsAndNewClocks':True,'normalizationGeneratedIdentityFields':['id','recommendation_instance_id'],'normalizationClockFields':sorted(CLOCK_FIELDS),
 'exactReplaySavedResponsePlusOriginalReplayedFlagAndAllRowsUnchanged':True,'conflictingReplay409AndAllRowsUnchanged':True,
 'typedArrangementDraftSavedDuringApply':bool(draft) or existing_draft_revision is not None,'BAnswerCommittedBeforeACommit':True,'latestBPreservedThroughAForwardReverse':True,
 'AOriginalResultsPreserved':True,'originalAStudentCount':len(a_students),'learnerAttestationsCleared':True,'functionalHeldApplyOnly':True,'naturalLatencyClaimed':False,
 'AApplyReceipt':result['receipt'],'reverseReceipt':back['receipt']}



def pending_question(fixture,base,stack,token,session):
 question=fixture.serve(base,stack,token,session);require(not question.get('complete'),'native_expected_pending_question')
 return {'sessionId':session,'question':question,'mode':question['session']['mode'],'publicType':question['item']['type']}


def failed_answer_keeps_draft(database,base,stack,admin,first,target,token,pending,fixture):
 session=pending['sessionId'];student=compat.claims(token)['sub'];question=pending['question'];catalogue=None
 with database.connect() as c,c.transaction():
  catalogue=core.comparison.baseline.digest(core.capture(c))
  c.execute("CREATE FUNCTION private.answer_fixture_late_refusal() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$BEGIN IF NEW.session_id='"+session+"'::uuid AND NEW.kind='governed' THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';END IF;RETURN NEW;END;$f$")
  c.execute('REVOKE ALL ON FUNCTION private.answer_fixture_late_refusal() FROM PUBLIC,anon,authenticated,service_role')
  c.execute('CREATE TRIGGER zzzzzy_answer_fixture_late_refusal AFTER INSERT ON private.learning_answer_receipts FOR EACH ROW EXECUTE FUNCTION private.answer_fixture_late_refusal()')
 try:
  common=core.scope(first,target);observed,_=ready(base,stack,admin,common)
  with database.connect() as holder:
   g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
   try:
    core.service_in_transaction(holder,admin,'commit',core.commit_payload(common,observed))
    _,draft=fixture.save_draft(base,stack,token,session,question)
    before=snapshot(database,student,session);body=fixture.answer_payload(session,question,draft_revision=draft['draftRevision'])
    status,value=fixture.call(base,stack,token,fixture.endpoint_for(question['session']['mode']),body)
    require(status==503 and value=={'error':'learning_context_service_unavailable'},'late_answer_fault_not_safely_refused:'+str(status)+':'+str(value.get('error')))
    require(snapshot(database,student,session)==before,'late_failed_answer_changed_effects_or_deleted_draft')
   finally:holder.execute('ROLLBACK')
  return {'controlledLateReceiptTriggerFault':True,'httpStatus':status,'error':value.get('error'),'draftRevision':draft['draftRevision'],
   'savedDraftRetainedExactly':True,'allAttemptMasteryExposureGenerationSessionReceiptRowsRolledBack':True,'AApplyAlsoRolledBackForSeamCleanup':True,'existingGuardsDisabled':False,'performanceSample':False}
 finally:
  with database.connect() as c,c.transaction():
   c.execute('DROP TRIGGER zzzzzy_answer_fixture_late_refusal ON private.learning_answer_receipts');c.execute('DROP FUNCTION private.answer_fixture_late_refusal()')
   require(core.comparison.baseline.digest(core.capture(c))==catalogue,'late_answer_fault_catalogue_not_restored')

def mode_matrix(database,base,stack,admin,first,target,student_token,context,fixture,initial_session,records,private):
 cases=[];completed=[]
 def one(pending,*,correct=True,draft=False,label):
  existing_revision=None
  if label=='practice-1' and draft:
   fault=failed_answer_keeps_draft(database,base,stack,admin,first,target,student_token,pending,fixture);existing_revision=fault['draftRevision']
   cases.append({'controlledFailedAnswer':fault})
  body=fixture.answer_payload(pending['sessionId'],pending['question'],correct=correct,draft_revision=existing_revision)
  control=rollback_control(database,student_token,pending['sessionId'],body,fixture.sql_payload(body,pending['mode']),prepare_draft=draft and existing_revision is None)
  (private/(label+'-control.json')).write_text(json.dumps(control,indent=2,default=str)+'\n')
  record={'label':label};records.append(record)
  result=answer_during_apply(database,base,stack,admin,first,target,student_token,context,pending,fixture,control,correct=correct,save_draft=draft and existing_revision is None,existing_draft_revision=existing_revision,record=record,diagnostic_file=private/(label+'-actual.json'))
  record.update(result);cases.append(record)
  return result
 # First diagnostic answer was qualified against prechange19f3 above.
 pending=pending_question(fixture,base,stack,student_token,initial_session)
 one(pending,label='diagnostic-final')
 done=fixture.serve(base,stack,student_token,initial_session);require(done.get('complete'),'diagnostic_not_completed_after_final_answer');completed.append({'mode':'diagnostic','complete':True})
 for mode,successes in [('practice',[True,True]),('mastery_check',[True,False]),('chapter_review',[True,True]),('mastery_check',[True,True])]:
  pending=fixture.prepare_pending(base,stack,student_token,context,mode)
  session=pending['sessionId'];round_label='mastery-retry' if mode=='mastery_check' and successes==[True,True] else mode
  for index,correct in enumerate(successes):
   if index:pending=pending_question(fixture,base,stack,student_token,session)
   kind=pending['question']['item']['type'];draft=kind in fixture.DEFINITIONS
   one(pending,correct=correct,draft=draft,label=round_label+'-'+str(index+1))
  done=fixture.serve(base,stack,student_token,session);require(done.get('complete'),'mode_not_completed_after_answers:'+mode)
  state=fixture.lifecycle(base,stack,student_token,context)
  if mode=='mastery_check':
   expected='mastery_passed' if successes==[True,True] else 'review_required_attempt_2'
   require(state.get('lifecycle',{}).get('lifecycle_state')==expected,'actual_mastery_completion_state_wrong')
  if mode=='chapter_review':require(state.get('lifecycle',{}).get('lifecycle_state')=='mastery_retry_2_ready','actual_required_review_did_not_unlock_retry')
  completed.append({'mode':mode,'completionObservedOutsideApply':True,'sessionStatus':done.get('session',{}).get('status'),'lifecycleState':state.get('lifecycle',{}).get('lifecycle_state')})
 kinds={record['publicType'] for record in records};modes={record['mode'] for record in records}
 require(kinds==set(fixture.SUPPORTED_NATIVE_FORMATS) and modes==set(fixture.MODES),'configured_native_mode_or_format_uncovered')
 return {'answerCasesDuringApply':len(records),'coveredModes':sorted(modes),'coveredFormats':sorted(kinds),'formatModeCrossProductClaimed':False,
 'completionObservations':completed,'failedAnswerDraftProbe':[case['controlledFailedAnswer'] for case in cases if 'controlledFailedAnswer' in case],'masteryFailAndPassAndRequiredReviewQualified':True,'scope':'All questions are served/launched outside APPLY; draft/answer/replay occur while APPLY is held. Completion observation after serving is not assigned to the answer when the business implementation finalizes on serve.'}

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path,required=True);parser.add_argument('--smoke',action='store_true');parser.add_argument('--modes',action='store_true');parser.add_argument('--full',action='store_true');args=parser.parse_args()
 require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'answer_old_sql_not_pinned')
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir()
 run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'qualificationComplete':False,'smokeOnly':args.smoke,'modeMatrixRequested':args.modes,'startedAt':datetime.now(timezone.utc).isoformat(),
 'runnerSources':hashes(),'checks':[],'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
 'baselineManifestSha256':hashlib.sha256(BASELINE.read_bytes()).hexdigest(),'scope':'Owned real Auth/Edge/native saved sessions. No new launches/serving/media concurrency,600/SLO or production qualification.'}
 def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
 try:
  archive(out,proof['runnerSources']);fixture_module=scenario_module();plan=core.load_plan()
  with tempfile.TemporaryDirectory(prefix='haiedu-answer-fence-') as temporary:
   scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
   functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
   with core.owned_database(plan,private,staging_gateway=True) as database:
    stack=database.stack;proof['ownedResourceIdentity']={'fixtureRun':stack['diagnostics'].run_id,'network':stack['network']};proof['forwardUpdates']=database.apply(plan);proof['machine']=capacity.machine(database)
    proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE}
    with database.connect() as c,c.transaction():
     for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
     c.execute("NOTIFY pgrst,'reload schema'")
    with fixture_module.seed_native_formats() as seed_proof:fixture=core.seed_roles(database,assessment_files=True,mastery=True)
    proof['nativeFormatFixture']=seed_proof
    setup=core.seed_revision_contexts(database,fixture);first,other=setup['contexts'];control_context=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
    b_account,b_context=core.add_fresh_learner(database,fixture,control_context)
    admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
    with database.connect() as c,c.transaction():
     c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
    unwrapped=capture_original_entries(database)
    with database.connect() as c,c.transaction():
     c.execute('SET LOCAL search_path=pg_catalog');c.execute((ROOT/OLD_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
    with core.service_runtime(database,bundle,run,source,private) as base:
     tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']};admin_token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=admin_token
     saved={ctx['studentId']:reversal.saved_work(base,stack,tokens[ctx['studentId']],ctx) for ctx in(first,other)}
     for ctx in(first,other):core.preflight.finish_practice(base,stack,tokens[ctx['studentId']],saved[ctx['studentId']]['practice'])
     version=p.accepted_version(database,base,stack,admin_token,first,target);plans=[core.planned_grant(ctx,version,saved[ctx['studentId']]['baseline']) for ctx in(first,other)]
     old_payload,old_result,initial=p.durable_pair(database,base,stack,admin_token,first,target,core.scope(first,target,plans));proof['oldApplyWarmup']=initial
     pending=fixture_module.prepare_pending(base,stack,tokens[b_account['id']],b_context,'diagnostic')
     body=fixture_module.answer_payload(pending['sessionId'],pending['question'])
     old_control=rollback_control(database,tokens[b_account['id']],pending['sessionId'],body,fixture_module.sql_payload(body,'diagnostic'),comparison_scope='actual prechange19f3 protocol, control transaction rolled back')
     (private/'old-diagnostic-control.json').write_text(json.dumps(old_control,indent=2,default=str)+'\n')
     proof['upgrade']=upgrade(database,unwrapped,private)
     check('captured native bodies are atomically re-prefixed with unchanged76OIDs/ACL/settings and existing learner rows; old19f3 diagnostic answer control rolls back')
     proof['answers']=[{}]
     completed=answer_during_apply(database,base,stack,admin_token,first,target,tokens[b_account['id']],b_context,pending,fixture_module,old_control,record=proof['answers'][0]);proof['answers'][0].update(completed)
     check('real signed-in pre-served B diagnostic answer and exact replay commit while A remains open with equal original control response/mastery/generation/exposure effects')
     if args.modes or args.full:
      proof['modeMatrix']=mode_matrix(database,base,stack,admin_token,first,target,tokens[b_account['id']],b_context,fixture_module,pending['sessionId'],proof['answers'],private)
      proof['nativeCoverage']=fixture_module.describe_coverage()
      check('real native questions cover four modes and six formats including saved drafts, diagnostic/mastery/review completion, mastery failure/retry/pass and exact unchanged answer effects')
     if args.full:
      proof['entryReplay']=replay_entry_excludes_apply(database,base,stack,admin_token,first,target,tokens[first['studentId']])
      proof['excludedRoutes']=denied_routes(database,base,stack,admin_token,first,target,other,tokens,b_context,tokens[b_account['id']],pending,control_context,fixture_module)
      check('completed A answer replay holds programme and learner protection before DML; same-programme, same-person and excluded operations are refused without mutation')
      resource_spec=importlib.util.spec_from_file_location('owned_answer_resources',ROOT/RESOURCE_FIXTURE);resources=importlib.util.module_from_spec(resource_spec);resource_spec.loader.exec_module(resources)
      fresh=[core.add_fresh_learner(database,fixture,control_context)[0] for _ in range(2)]
      with database.connect() as c:mirror=c.execute('SELECT to_jsonb(m) FROM public.student_skill_mastery m WHERE student_id=%s ORDER BY skill_id LIMIT 1',[b_account['id']]).fetchone()[0]
      proof['learnerResources']=resources.qualify_resources(database,operated_programme=first['programme'],learner_ids=[actor['id'] for actor in fresh],skill_ids=[first['skill'],b_context['skill']],mirror_template=mirror,helpers=SimpleNamespace(core=core,require=require,protected=protected))
      check('conditional learner resources support insert/upsert/multirow/nested statements and refuse shared/routing/unknown or unavailable learner identities with cleared transient proofs')
      proof['answerBacklinks']=backlink_refusals(database,base,stack,admin_token,first,target,b_account['id'],pending)
      proof['sealedApplyResources']=sealed_resource_refusals(database,base,stack,admin_token,first,target,b_account['id'])
      check('nonqualified answer backlinks remain global and new learner resources retain the sealed APPLY write prohibition')
      history_spec=importlib.util.spec_from_file_location('owned_answer_history',ROOT/HISTORY_FIXTURE);historical=importlib.util.module_from_spec(history_spec);history_spec.loader.exec_module(historical)
      proof['historicalLearnerClosure']=historical.qualify_history(database,base,stack,admin_token,first,target,b_context,b_account['id'],pending['sessionId'],helpers=SimpleNamespace(core=core,require=require,compat=compat,p=p,a=a,g=g,protected=protected,snapshot=snapshot,originals=originals,ready=ready,call=call))
      check('derived release-mastery history adds an otherwise absent learner to APPLY exclusion and survives forward/reversal with latest answer state intact')
     replay,_=call(base,stack,admin_token,'commit',old_payload,database=database);require(replay['idempotent'] and replay['receipt']==old_result['receipt'],'old_programme_apply_receipt_changed')
     proof['oldApplyReceiptReplayExact']=True
     with database.connect() as c,c.transaction():catalogue=core.comparison.baseline.digest(core.capture(c))
     proof['candidateCatalogueSha256']=catalogue;proof['mandatoryCatalogue']=catalogue_assertions(database)
     for value in tokens.values():
      status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=value);require(status in(200,204),'answer_auth_logout_failed')
    with database.connect() as c,c.transaction():
     require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'answer_auth_session_left')
     require(c.execute('SELECT count(*) FROM private.ct_learner_row_attestations').fetchone()==(0,),'answer_resource_proofs_left')
     require(c.execute('SELECT count(*) FROM private.ct_footprint_permits').fetchone()==(0,) and c.execute('SELECT count(*) FROM private.ct_footprint_mapping_links').fetchone()==(0,),'answer_apply_personal_journal_left')
     require(core.comparison.baseline.digest(core.capture(c))==catalogue,'answer_catalogue_drift')
    docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
   require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'answer_owned_container_survived')
   gone=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True);require(gone.returncode==1,'answer_network_survived')
  require(not scratch.exists(),'answer_bundles_survived');require(proof['runnerSources']==hashes(),'answer_sources_changed')
  require(all(hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==h for name,h in proof['functionSources']['inputs'].items()),'answer_edge_sources_changed')
  proof.update(passed=True,qualificationComplete=bool(args.full),ownedCleanupVerified=True,runnerAndCandidateUnchangedDuringExecution=True)
  check('owned sessions/resources and transient learner proofs are removed; original sources and canonical catalogue stay frozen')
 except Exception as failed:
  if 'stack' in locals():
   proof['ownedCleanupVerified']=not stack['docker']('ps','-aq','--filter','label=haiedu.fixture-run='+stack['diagnostics'].run_id) and stack['docker']('network','inspect','--format','{{.Name}}',stack['network'],check=False,return_result=True).returncode==1
  proof['failureType']=type(failed).__name__
  if isinstance(failed,psycopg.Error):proof['failureSqlstate']=failed.sqlstate
  (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local answer-fence qualification; private diagnosis retained',flush=True)
 finally:
  proof['finishedAt']=datetime.now(timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 raise SystemExit(0 if proof['passed'] else 1)

def replay_entry_excludes_apply(database,base,stack,admin,first,target,student_token):
 claims=compat.claims(student_token);before=protected(database);common=core.scope(first,target)
 observed,_=ready(base,stack,admin,common)
 with database.connect() as c:saved=c.execute("SELECT session_id,request,response FROM private.learning_answer_receipts WHERE student_id=%s AND kind='governed' ORDER BY session_item_id LIMIT 1",[claims['sub']]).fetchone()
 require(saved is not None,'A_committed_native_answer_receipt_missing')
 with database.connect() as c:
  g.begin(c)
  try:
   c.execute('SET LOCAL ROLE service_role')
   result=c.execute('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s::jsonb)',[claims['sub'],claims['session_id'],saved[0],'answer',Jsonb(saved[1])]).fetchone()[0]
   require(result=={**saved[2],'replayed':True},'A_replay_changed_original_response');c.execute('RESET ROLE')
   held=g.registry(c);global_key,a_key=g.gate_keys(c,first['programme'])
   require(global_key in held['sharedKeys'] and a_key in held['sharedKeys'] and not held['exclusiveKeys'],'A_replay_did_not_hold_shared_programme_gate')
   dml=c.execute("SELECT coalesce(sum(n_tup_ins+n_tup_upd+n_tup_del),0)::bigint FROM pg_stat_xact_all_tables WHERE schemaname||'.'||relname=ANY(%s::text[])",[g.relation_names()]).fetchone()[0]
   require(dml==0,'completed_A_replay_wrote_protected_rows')
   key_denied=g.expect_error(database,lambda other:other.execute('SELECT private.ct_gate_learner(%s)',[claims['sub']]),{'curriculum_transition_busy'})
   call(base,stack,admin,'commit',core.commit_payload(common,observed),database=database,expected=503,error='curriculum_transition_busy')
  finally:c.execute('ROLLBACK')
 require(protected(database)==before,'A_entry_replay_changed_application_data')
 return {'actualCompletedAReplayEqual':True,'ownSharedAttestation':held,'protectedDml':0,'learnerKeyHeld':key_denied,'actualApplyBusy503':True,'transactionRolledBack':True}

def denied_routes(database,base,stack,admin,first,target,other,student_tokens,b_context,b_token,pending,control_context,fixture):
 same=fixture.prepare_pending(base,stack,student_tokens[control_context['studentId']],control_context,'diagnostic')
 with database.connect() as c:a_request=c.execute("SELECT request FROM private.learning_answer_receipts WHERE student_id=%s AND kind='governed' ORDER BY session_item_id LIMIT 1",[first['studentId']]).fetchone()[0]
 results=[];common=core.scope(first,target);observed,_=ready(base,stack,admin,common);before=protected(database)
 with database.connect() as holder:
  g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(holder,admin,'commit',core.commit_payload(common,observed))
   probes=[('sameProgrammeBeforeInvalidItem','submit-answer',student_tokens[first['studentId']],{k:v for k,v in {**a_request,'sessionItemId':str(uuid4())}.items() if k!='expectedMode'}),
    ('samePersonOtherProgramme','submit-answer',student_tokens[control_context['studentId']],same['answerPayload']),
    ('launchRemainsGlobal','start-learning-session',b_token,{**fixture.selection(b_context),'mode':'practice'}),
    ('serveRemainsGlobal','get-session-item',b_token,{'sessionId':pending['sessionId']}),
    ('helpRemainsGlobal','get-remediation-help',b_token,{'sessionId':pending['sessionId'],'sessionItemId':pending['question']['sessionItemId'],'hintState':{'level':0,'afterAnswer':True}})]
   for label,endpoint,token,body in probes:
    status,value=fixture.call(base,stack,token,endpoint,body)
    require(status==503 and value=={'error':'learning_context_service_unavailable'},'native_excluded_route_not_busy:'+label+':'+str(status)+':'+str(value.get('error')))
    results.append({'case':label,'status':status,'error':value['error']})
   foreign_status,foreign=fixture.call(base,stack,student_tokens[first['studentId']],fixture.endpoint_for(pending['mode']),fixture.answer_payload(pending['sessionId'],pending['question']))
   require(foreign_status in(403,404,503),'foreign_person_answer_not_refused')
   results.append({'case':'foreignPerson','status':foreign_status,'error':foreign.get('error')})
  finally:holder.execute('ROLLBACK')
 require(protected(database)==before,'denied_answer_routes_changed_application_rows')
 return {'cases':results,'allApplicationRowsUnchanged':True,'AApplyRolledBack':True,'samePersonAvailabilityNotClaimed':True}

def backlink_refusals(database,base,stack,admin,first,target,student,pending):
 with database.connect() as c:
  item=c.execute('SELECT id,attempt_id FROM public.learning_session_items WHERE session_id=%s AND attempt_id IS NOT NULL ORDER BY id LIMIT 1',[pending['sessionId']]).fetchone()
  exposure=c.execute('SELECT id FROM public.student_item_exposure_events WHERE student_id=%s AND attempt_id IS NOT NULL ORDER BY id LIMIT 1',[student]).fetchone()
  requirement=c.execute('SELECT r.id FROM public.chapter_review_requirements r JOIN public.chapter_mastery_states s ON s.id=r.chapter_mastery_state_id WHERE s.student_id=%s AND r.qualifying_review_session_id IS NOT NULL ORDER BY r.id LIMIT 1',[student]).fetchone()
 require(item is not None and exposure is not None and requirement is not None,'actual_answer_backlinks_not_present')
 common=core.scope(first,target);observed,_=ready(base,stack,admin,common);values=[]
 probes=[('linkedSessionItemClear',lambda c:c.execute('UPDATE public.learning_session_items SET attempt_id=NULL WHERE id=%s',[item[0]])),
  ('linkedSessionItemReplace',lambda c:c.execute('UPDATE public.learning_session_items SET attempt_id=%s WHERE id=%s',[uuid4(),item[0]])),
  ('linkedExposureClear',lambda c:c.execute('UPDATE public.student_item_exposure_events SET attempt_id=NULL WHERE id=%s',[exposure[0]])),
  ('linkedExposureReplace',lambda c:c.execute('UPDATE public.student_item_exposure_events SET attempt_id=%s WHERE id=%s',[uuid4(),exposure[0]])),
  ('qualifyingReviewReplace',lambda c:c.execute('UPDATE public.chapter_review_requirements SET qualifying_review_session_id=%s WHERE id=%s',[uuid4(),requirement[0]]))]
 with database.connect() as holder:
  g.begin(holder);holder.execute("SET LOCAL statement_timeout='15s'")
  try:
   core.service_in_transaction(holder,admin,'commit',core.commit_payload(common,observed))
   for name,operation in probes:values.append({'case':name,**g.expect_error(database,operation,{'curriculum_transition_busy'})})
  finally:holder.execute('ROLLBACK')
 return {'cases':values,'realPositiveBacklinkFillsCoveredByAnswers':True,'qualifyingReviewClearResetBranchNotSeparatelyExercised':True,'existingGuardsDisabled':False,'allRefusedTransactionsRolledBack':True}

def sealed_resource_refusals(database,base,stack,admin,first,target,student):
 common=core.scope(first,target);values=[]
 operations=[('mirror',lambda c:c.execute('UPDATE public.student_skill_mastery SET mastery_score=mastery_score WHERE student_id=%s',[student])),
  ('learnerCounter',lambda c:c.execute("UPDATE private.mastery_form_serialization_fences SET generation=generation WHERE fence_kind='learner' AND entity_id=%s",[student]))]
 for name,operation in operations:
  for timing in ('normal','immediateBefore','immediateAfter'):
   observed,_=ready(base,stack,admin,common)
   result=g.own_transaction_denial(database,admin,core.commit_payload(common,observed),operation,immediate_before=timing=='immediateBefore',immediate_after=timing=='immediateAfter')
   values.append({'resource':name,'timing':timing,**result})
 return {'cases':values,'newResourcePolicyDoesNotGrantOwnApplyWrites':True}

def catalogue_assertions(database):
 with database.connect() as c:
  ordinary=[]
  for relation in g.relation_names():
   rows=c.execute('SELECT tgname,tgtype,tgenabled FROM pg_trigger WHERE tgrelid=%s::regclass AND tgname=ANY(%s::text[]) ORDER BY tgname',[relation,list(g.TRIGGERS)]).fetchall()
   require(len(rows)==3 and all(g.TRIGGERS[name]==kind and enabled=='A' for name,kind,enabled in rows),'answer_mandatory_guard_changed:'+relation);ordinary.extend(rows)
  extra=[]
  for relation in ('public.student_skill_mastery','private.mastery_form_serialization_fences'):
   rows=c.execute("SELECT tgname,tgtype,tgenabled FROM pg_trigger WHERE tgrelid=%s::regclass AND tgname IN('zzzzzy_ct_learner_final_before','zzzzzy_ct_learner_cleanup') ORDER BY tgname",[relation]).fetchall()
   require(len(rows)==2 and all(enabled=='A' and kind==({'zzzzzy_ct_learner_final_before':23,'zzzzzy_ct_learner_cleanup':60}[name]) for name,kind,enabled in rows),'answer_extra_learner_guard_gap');extra.extend(rows)
  table=c.execute("SELECT c.relrowsecurity,c.relforcerowsecurity,(SELECT count(*) FROM private.ct_learner_row_attestations) FROM pg_class c WHERE c.oid='private.ct_learner_row_attestations'::regclass").fetchone()
  require(table[0] and table[2]==0,'answer_private_attestation_table_not_empty_or_rls')
  for role in ('anon','authenticated','service_role'):
   require(not c.execute("SELECT has_table_privilege(%s,'private.ct_learner_row_attestations','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')",[role]).fetchone()[0],'answer_attestation_runtime_privilege')
 return {'protectedRelations':105,'originalAlwaysGuards':len(ordinary),'newAlwaysLearnerGuards':len(extra),'originalPublicEntries':76,'changedAnswerPrefixes':7,'privateAttestationRls':table[0],'privateAttestationRows':0,'runtimeTablePrivilegesAbsent':True}

if __name__=='__main__':main()
