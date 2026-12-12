#!/usr/bin/env python3
"""Confirm a guarded local query-cost proposal on the frozen capacity fixture.

Old/new durable HTTP pairs share one populated provider, then the unchanged
capacity runner executes its full groups with the new body installed. No DSN,
existing provider, source edits, settings tuning or hosted operation is accepted.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import sys
import traceback

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parents[1]
SELF='tests/curriculum-transition-query-cost-integration.py'
CAPACITY='tests/curriculum-transition-scoped-capacity.py'
CAPACITY_SHA='df9613d386fbb09a4380392f7e5c54ec226a7a0ea0c9dcf7f20473efc7c593b5'
PROPOSAL='supabase/proposals/curriculum-transition/query-cost.sql'
SOURCE_ERROR='curriculum_query_cost_target_source_drift'
METADATA_ERROR='curriculum_query_cost_target_metadata_drift'
spec=importlib.util.spec_from_file_location('unchanged_capacity_query_cost_confirmation',ROOT/CAPACITY)
cap=importlib.util.module_from_spec(spec);spec.loader.exec_module(cap)
core,require,g=cap.core,cap.require,cap.g
TARGETS=('private.curriculum_transition_observe(jsonb)','private.curriculum_transition_preview_state(jsonb,jsonb)')
EXPECTED={
 TARGETS[0]:{'old':'9b3290214534c35c629cfd96e94166ebbf6a667193a4c45146530ef1f583d5d7','new':'03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a'},
 TARGETS[1]:{'old':'12195fcb155774213767f2ffd40bee3bb5806e5f0de83789b1ff9b7b0fae7358','new':'5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8'}}
FILES=tuple(dict.fromkeys((*cap.FILES,SELF,PROPOSAL)))


def hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in FILES}
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,default=str).encode()).hexdigest()
def definitions(c,identities):return {name:c.execute('SELECT pg_get_functiondef(%s::regprocedure)',[name]).fetchone()[0] for name in identities}
def metadata(c,identities):return {name:g.entry_metadata(c,name) for name in identities}
def replace(database,definition):
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'")
  for body in (definition.values() if isinstance(definition,dict) else (definition,)):c.execute(body)
def components(database,common):
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL TRANSACTION READ ONLY');c.execute("SET LOCAL statement_timeout='15s'");c.execute("SELECT set_config('TimeZone','UTC',true),set_config('DateStyle','ISO, YMD',true)")
  operation=c.execute("SELECT private.curriculum_transition_normalize('preview',%s::jsonb)",[Jsonb(common)]).fetchone()[0]
  observation=c.execute('SELECT private.curriculum_transition_observe(%s::jsonb)',[Jsonb(operation)]).fetchone()[0]
  state=c.execute('SELECT private.curriculum_transition_preview_state(%s::jsonb,%s::jsonb)',[Jsonb(operation),Jsonb(observation)]).fetchone()[0]
  apply_state=c.execute('SELECT private.curriculum_transition_apply_state(%s::jsonb)',[Jsonb(operation)]).fetchone()[0]
  definition=c.execute("SELECT pg_get_functiondef('private.curriculum_transition_preview_state(jsonb,jsonb)'::regprocedure)").fetchone()[0]
  begin=definition.index(' WITH\n scope AS');end=definition.index(' INTO ct_context;',begin);query=definition[begin:end]
  for name,value in (('p_operation',operation),('p_observation',observation)):query=re.sub(r'\b'+name+r'\b',lambda _m:sql.Literal(Jsonb(value)).as_string(c),query)
  context=c.execute(query).fetchone()[0]
 return {'operation':operation,'observation':observation,'context':context,'state':state,'applyState':apply_state,
  'all97SelectorsProjectionOrderingAndDigestTailSha256':hashlib.sha256(definition[end:].encode()).hexdigest()}
def model_orphan_matrix(database):
 """Pure typed relational model; never creates orphans in application tables."""
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL TRANSACTION READ ONLY')
  rows=c.execute('''WITH input_cases AS (
   SELECT row_number() OVER(ORDER BY parent_state,mask,final_scope)::bigint id,parent_state,mask,final_scope
   FROM unnest(ARRAY['null','missing','existing']::text[]) parent_state
   CROSS JOIN generate_series(0,7) mask CROSS JOIN unnest(ARRAY[false,true]) final_scope),
  cases AS (SELECT *,CASE parent_state WHEN 'null' THEN NULL::bigint WHEN 'missing' THEN id+100000 ELSE id END learning_session_id FROM input_cases),
  parents AS(SELECT learning_session_id id FROM cases WHERE parent_state='existing'),
  old_orphans AS MATERIALIZED (SELECT * FROM cases c WHERE c.learning_session_id IS NULL OR NOT EXISTS(SELECT 1 FROM parents p WHERE p.id=c.learning_session_id)),
  old_candidates AS (SELECT id FROM old_orphans WHERE(mask&1)<>0 UNION SELECT id FROM old_orphans WHERE(mask&1)<>0 UNION SELECT id FROM old_orphans WHERE(mask&2)<>0 UNION SELECT id FROM old_orphans WHERE(mask&4)<>0),
  old_result AS (SELECT id FROM old_candidates JOIN cases USING(id) WHERE final_scope),
  new_candidates AS MATERIALIZED (SELECT id,learning_session_id FROM cases WHERE(mask&1)<>0 UNION SELECT id,learning_session_id FROM cases WHERE(mask&1)<>0 UNION SELECT id,learning_session_id FROM cases WHERE(mask&2)<>0 UNION SELECT id,learning_session_id FROM cases WHERE(mask&4)<>0),
  new_orphans AS MATERIALIZED (SELECT x.id FROM new_candidates x LEFT JOIN parents p ON p.id=x.learning_session_id WHERE x.learning_session_id IS NULL OR p.id IS NULL),
  new_result AS (SELECT id FROM new_orphans JOIN cases USING(id) WHERE final_scope),
  expected AS (SELECT id FROM cases WHERE parent_state IN('null','missing') AND mask<>0 AND final_scope)
  SELECT (SELECT count(*) FROM cases),
   ARRAY(SELECT id FROM old_result ORDER BY id),ARRAY(SELECT id FROM new_result ORDER BY id),ARRAY(SELECT id FROM expected ORDER BY id)''').fetchone()
 require(rows[0]==48 and len(rows[1])==14 and rows[1]==rows[2]==rows[3],'query_cost_relational_orphan_matrix_differs')
 return {'typedValuesCases':48,'oldNewIndependentExpectedSetsExact':True,'matchingRows':len(rows[1]),'dimensions':'NULL/missing/existing parent ×8 release/blueprint/item membership masks ×final-scope false/true.',
  'includesItemOnlyAndBlueprintOnlyLegacyShapesAndDuplicateBranchAdmission':True,'nativeOrphanAcceptanceClaimed':False,'scope':'Pure one-statement relational algebra only; no invalid native row insertion, guard disabling or invented learner evidence.'}
def model_keyed_membership(database):
 with database.connect() as c,c.transaction():
  c.execute('SET LOCAL TRANSACTION READ ONLY')
  rows=c.execute('''WITH cases(name,ids) AS (VALUES
   ('empty',ARRAY[]::bigint[]),('multiple',ARRAY[1,2]::bigint[]),('duplicate_admissions',ARRAY[1,1,2]::bigint[]),
   ('null_admission',ARRAY[NULL,1]::bigint[]),('missing_child',ARRAY[9]::bigint[])),
  children(row_id,parent_id) AS(VALUES(1,1::bigint),(2,1::bigint),(3,2::bigint),(4,NULL::bigint),(5,8::bigint)),
  unique_ids AS MATERIALIZED(SELECT name,unnest(ids) id FROM cases UNION SELECT name,unnest(ids) id FROM cases),
  old_result AS(SELECT s.name,c.row_id FROM unique_ids s JOIN children c ON c.parent_id=s.id),
  new_result AS(SELECT s.name,c.row_id FROM cases s CROSS JOIN children c WHERE c.parent_id=ANY(ARRAY(SELECT id FROM unique_ids x WHERE x.name=s.name))),
  unsafe_bag AS(SELECT s.name,c.row_id FROM cases s CROSS JOIN LATERAL unnest(s.ids) id JOIN children c ON c.parent_id=id)
  SELECT (SELECT count(*) FROM cases),ARRAY(SELECT name||':'||row_id FROM old_result ORDER BY name,row_id),
   ARRAY(SELECT name||':'||row_id FROM new_result ORDER BY name,row_id),
   (SELECT count(*) FROM unsafe_bag WHERE name='duplicate_admissions'),(SELECT count(*) FROM old_result WHERE name='duplicate_admissions')''').fetchone()
 expected=[*(f'duplicate_admissions:{n}' for n in (1,2,3)),*(f'multiple:{n}' for n in (1,2,3)),*(f'null_admission:{n}' for n in (1,2))]
 require(rows[0]==5 and rows[1]==rows[2]==expected and rows[3]>rows[4],'query_cost_unique_join_any_model_differs')
 return {'typedValuesCases':5,'uniqueUnionJoinAndAnyRowSetsExact':True,'bagJoinWouldDuplicateRows':True,
  'precondition':'Source IDs first pass through the original UNION/physical-PK uniqueness; generic bag JOIN to membership is not equivalent.',
  'dimensions':'Empty/multiple IDs, repeated branch admissions, NULL parent/admission and missing children. No application rows inserted.'}


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--tier',choices=tuple(cap.TIERS),required=True);parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
 os.umask(0o077);out=args.evidence_dir.resolve();out.mkdir(parents=True,exist_ok=False);private=out/'private-diagnostics';private.mkdir()
 proof={'schemaVersion':1,'passed':False,'qualificationComplete':False,'startedAt':datetime.now(timezone.utc).isoformat(),'tier':args.tier,'runnerSources':hashes(),
  'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
  'scope':'Sidecar query-cost proposal only. Counterbalanced old/new actual durable HTTP pairs on one dataset, then full unchanged scoped-capacity qualification. No production capacity or release acceptance.',
  'fixtureReuse':'Exact df9613 capacity source and its95 inputs remain unchanged. Only e.install and first quiet-ready callbacks are wrapped in memory by this separately bound driver; full native capacity groups run after the callbacks.',
  'timingLimits':'Three pairs per version; ordered raw samples retained. Dataset stays warm, CPO invalidates function caches symmetrically and each version receives one untimed HTTP preview warmup. No percentile or hardware equivalence.',
  'semanticLimits':'Native A2/B tier/worker fixture is real. Legacy/orphan absent-parent buckets use pure relational VALUES/source equivalence, not invalid application rows.'}
 state={};original_install=cap.e.install;original_ready=cap.ready
 def save():(out/'result.json').write_text(json.dumps(proof,indent=2,default=str)+'\n')
 def install(database):
  value,base_proof=original_install(database);before=cap.h.protected(database);old_catalogue=cap.s.catalogue(database)
  with database.connect() as c:
   c.execute('SET search_path=pg_catalog');old_metadata=metadata(c,TARGETS);old_definitions=definitions(c,TARGETS)
   require(all(old_metadata[name]['sourceSha256']==EXPECTED[name]['old'] for name in TARGETS),'query_cost_original_selected_target_source_mismatch')
   bindings=c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall();require(len(bindings)==78,'query_cost_existing78_gap')
   entries=metadata(c,[row[0] for row in bindings]);tables={name:g.table_catalogue(c,name) for name in g.relation_names()}
  with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'");c.execute((ROOT/PROPOSAL).read_text())
  with database.connect() as c:
   c.execute('SET search_path=pg_catalog');new_metadata=metadata(c,TARGETS);new_definitions=definitions(c,TARGETS)
  changed=[name for name in TARGETS if old_metadata[name]['sourceSha256']!=new_metadata[name]['sourceSha256']];require(set(changed)==set(EXPECTED) and all(new_metadata[name]['sourceSha256']==EXPECTED[name]['new'] for name in EXPECTED),'query_cost_expected_selected_target_body_changes')
  require(all(old_metadata[name]['oid']==new_metadata[name]['oid'] and old_metadata[name]['metadata']==new_metadata[name]['metadata'] for name in TARGETS),'query_cost_target_oid_acl_abi_settings_drift')
  old_changed={name:old_definitions[name] for name in changed};new_changed={name:new_definitions[name] for name in changed}
  new_catalogue=cap.s.catalogue(database);replace(database,old_changed);require(cap.s.catalogue(database)==old_catalogue,'query_cost_installer_changed_more_than_selected_target_bodies');replace(database,new_changed);require(cap.s.catalogue(database)==new_catalogue,'query_cost_new_catalogue_roundtrip_not_exact')
  with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'");c.execute((ROOT/PROPOSAL).read_text())
  with database.connect() as c:
   c.execute('SET search_path=pg_catalog');require(metadata(c,TARGETS)==new_metadata,'query_cost_installer_not_exactly_idempotent')
   require(c.execute('SELECT identity,function_oid,source_sha256,guarded_sha256,metadata FROM private.curriculum_transition_entry_bindings ORDER BY identity').fetchall()==bindings and metadata(c,[row[0] for row in bindings])==entries,'query_cost_changed78_entry_binding_rows_or_business_metadata')
   require({name:g.table_catalogue(c,name) for name in g.relation_names()}==tables,'query_cost_changed105_tables_or_guards')
  require(cap.h.protected(database)==before,'query_cost_install_changed_application_rows')
  cases=[]
  for target,case,error_message in [*((name,'unknownSource',SOURCE_ERROR) for name in changed),(changed[0],'metadataCost',METADATA_ERROR)]:
   error=None
   with database.connect() as c:
    c.execute('BEGIN');c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'")
    try:
     if case=='unknownSource':
      definition=new_definitions[target];source=c.execute('SELECT prosrc FROM pg_proc WHERE oid=%s::regprocedure',[target]).fetchone()[0];require('\nAS ' in definition,'query_cost_drift_header_shape')
      c.execute(sql.SQL('{}\nAS {};').format(sql.SQL(definition.split('\nAS ',1)[0]),sql.Literal(source+'\n-- Owned rollback-only query-cost source drift probe.\n')))
     else:c.execute(sql.SQL('ALTER FUNCTION {} COST 101').format(sql.SQL(target)))
     c.execute((ROOT/PROPOSAL).read_text())
    except psycopg.Error as failed:error={'message':failed.diag.message_primary,'sqlstate':failed.sqlstate}
    finally:c.execute('ROLLBACK')
   require(error is not None and error['message']==error_message,'query_cost_installer_drift_not_refused:'+str(error))
   with database.connect() as c:c.execute('SET search_path=pg_catalog');require(metadata(c,TARGETS)==new_metadata,'query_cost_drift_target_not_restored')
   require(cap.s.catalogue(database)==new_catalogue and cap.h.protected(database)==before,'query_cost_drift_application_or_catalogue_not_restored');cases.append({'target':target,'case':case,'fixedRefusal':error,'fullRollback':True})
  state.update(targets=changed,oldDefinitions=old_changed,newDefinitions=new_changed,oldMetadata={name:old_metadata[name] for name in changed},newMetadata={name:new_metadata[name] for name in changed})
  proof['proposalInstallation']={'targets':changed,'oldSourceSha256':{name:old_metadata[name]['sourceSha256'] for name in changed},'newSourceSha256':{name:new_metadata[name]['sourceSha256'] for name in changed},'oidAclAbiSettingsExact':True,'all78BindingsAndBusinessMetadataExact':True,'all105TablesAndGuardsExact':True,'onlySelectedCatalogueBodiesChanged':True,'secondInstallIdempotent':True,'applicationRowsUnchanged':True,'rollbackOnlyDriftControls':cases}
  proof['relationalOrphanMatrix']=model_orphan_matrix(database);proof['uniqueKeyMembershipMatrix']=model_keyed_membership(database);save()
  return value,{**base_proof,'sidecarQueryCostProposal':proof['proposalInstallation']}
 def first_ready(database,base,stack,admin,common,**kwargs):
  cap.ready=original_ready;proof['pairedMeasurement']=[];old=state['oldDefinitions'];new=state['newDefinitions'];people,_=cap.closure(database,common);original=cap.q.originals(database,people)
  first={'programme':common['subjectProgramId'],'release':common['fromReleaseId'],'unit':common['unitIds'][0]};other={'programme':common['subjectProgramId'],'release':common['toReleaseId'],'unit':common['unitIds'][0]}
  with database.connect() as c:
   active=c.execute("""SELECT s.student_id::text,s.subject_program_id::text,s.curriculum_release_id::text,s.governed_unit_id::text,
    ARRAY(SELECT DISTINCT i.skill_id::text FROM public.learning_session_items li JOIN public.items i ON i.id=li.item_id WHERE li.session_id=s.id ORDER BY i.skill_id::text)
    FROM public.learning_sessions s WHERE s.subject_program_id<>%s AND s.status='active' ORDER BY s.id""",[common['subjectProgramId']]).fetchall();require(len(active)==1,'query_cost_expected_one_disjoint_active_worker')
   student,programme,release,unit,skills=active[0];require(len(skills)==1 and skills[0] is not None,'query_cost_expected_one_saved_worker_skill')
   worker_context={'programme':programme,'release':release,'unit':unit,'skill':skills[0]};worker_before=cap.h.snapshot(c,student,worker_context)
  retained_before=cap.retained_history(database,programme,student)
  fixed_catalogue=cap.s.catalogue(database)
  try:
   # A body-only compatible replacement must retain an already issued CAS token.
   replace(database,old);old_preview,_=original_ready(database,base,stack,admin,common,label='old-token-compatibility');payload=core.commit_payload(common,old_preview)
   with database.connect() as c,c.transaction():c.execute('SET LOCAL search_path=pg_catalog');c.execute("SET LOCAL statement_timeout='15s'");c.execute((ROOT/PROPOSAL).read_text())
   result,_=cap.transition(database,base,stack,admin,'commit',payload,label='old-token-compatibility');cap.a.durable_receipt(database,result,old_preview['stateSha256']);reverse=cap.a.reverse(database,base,stack,admin,other,first)
   proof['oldPreviewTokenCompatibility']={'oldBodyPreviewThenGuardedNewInstall':True,'actualDurableCommitAcceptedWithoutNewPreview':True,'actualDurableReverse':True,'forwardReceipt':result['receipt'],'reverseReceipt':reverse['receipt'],'excludedFromTimingSamples':True}
   for round_number in range(3):
    for version in (('old','new') if round_number%2==0 else ('new','old')):
     # Compare complete output on the same current state, outside measured calls.
     replace(database,old);old_output=components(database,common);replace(database,new);new_output=components(database,common);require(old_output==new_output,'query_cost_complete_observation_or_digest_changed')
     replace(database,old if version=='old' else new)
     _,warmup_ms=original_ready(database,base,stack,admin,common,label='paired-untimed-warmup')
     measured,pair_payload,pair_result=cap.pair(database,base,stack,admin,first,other,label='paired-'+version)
     if version=='old':state['oldReceiptReplay']=(pair_payload,pair_result)
     with database.connect() as c:require(cap.h.snapshot(c,student,worker_context)==worker_before,'query_cost_paired_commits_changed_latest_B_worker')
     proof['pairedMeasurement'].append({'round':round_number,'version':version,'sourceSha256ByTarget':{name:value['sourceSha256'] for name,value in state['oldMetadata' if version=='old' else 'newMetadata'].items()},'untimedPreviewWarmupMs':warmup_ms,'completeObservationStateApplyStateExact':True,**measured});save()
   proof['pairedSummary']={version:{'previewHttp':cap.stats([x['previewHttpMs'] for x in proof['pairedMeasurement'] if x['version']==version]),'forwardHttp':cap.stats([x['forwardHttpMs'] for x in proof['pairedMeasurement'] if x['version']==version]),'reverseHttp':cap.stats([x['reverseHttpMs'] for x in proof['pairedMeasurement'] if x['version']==version])} for version in ('old','new')}
   require(cap.q.originals(database,people)==original,'query_cost_paired_commits_changed_original_A_results')
   require(cap.retained_history(database,programme,student)==retained_before,'query_cost_paired_commits_changed_retained_B_history')
   proof['pairedPreservation']={'originalAResultsExact':True,'latestActiveBWorkerSnapshotExactAfterEachPair':True,'retainedBClosedHistoryExact':True}
   replace(database,new);before_replay=cap.h.protected(database);old_payload,old_result=state['oldReceiptReplay']
   replay,_=cap.transition(database,base,stack,admin,'commit',old_payload,label='old-body-receipt-replay')
   require(replay['idempotent'] and replay['receipt']==old_result['receipt'] and cap.h.protected(database)==before_replay,'query_cost_old_body_receipt_replay_changed')
   proof['oldBodyReceiptReplay']={'actualOldBodyDurableReceiptReplayedUnderFixedBodies':True,'exactOriginalReceipt':True,'applicationRowsUnchanged':True,'excludedFromTimingSamples':True}
  finally:replace(database,new)
  require(cap.s.catalogue(database)==fixed_catalogue,'query_cost_fixed_catalogue_not_restored_before_capacity_groups');proof['fixedBodyRestoredBeforeFullCapacityGroups']=True;save()
  return original_ready(database,base,stack,admin,common,**kwargs)
 try:
  require(hashlib.sha256((ROOT/CAPACITY).read_bytes()).hexdigest()==CAPACITY_SHA,'query_cost_frozen_capacity_driver_changed');cap.reused();g.archive_sources(out,proof['runnerSources'])
  cap.e.install=install;cap.ready=first_ready;previous_argv=sys.argv;sys.argv=[str(ROOT/CAPACITY),'--tier',args.tier,'--evidence-dir',str(out/'capacity')]
  try:
   try:cap.main()
   except SystemExit:pass
  finally:sys.argv=previous_argv;cap.e.install=original_install;cap.ready=original_ready
  nested=json.loads((out/'capacity/result.json').read_text());proof['capacityReceiptSha256']=hashlib.sha256((out/'capacity/result.json').read_bytes()).hexdigest();proof['fullCapacityQualification']=nested
  require(nested['passed'] and nested['qualificationComplete'] and nested['ownedCleanupVerified'],'query_cost_full_capacity_qualification_failed');require(proof['runnerSources']==hashes(),'query_cost_sources_changed_during_execution')
  proof.update(passed=True,qualificationComplete=True,ownedCleanupVerified=True);print('PASS guarded query-cost proposal, paired durable measurements and full current scoped-capacity qualification',flush=True)
 except Exception as failed:
  proof['failureType']=type(failed).__name__;proof['failureSqlstate']=getattr(failed,'sqlstate',None);(private/'failure.txt').write_text(traceback.format_exc())
  nested_path=out/'capacity/result.json'
  if nested_path.exists():proof['fullCapacityQualification']=json.loads(nested_path.read_text());proof['ownedCleanupVerified']=proof['fullCapacityQualification'].get('ownedCleanupVerified',False)
  print('FAIL owned query-cost confirmation; private diagnosis retained',flush=True)
 finally:proof['finishedAt']=datetime.now(timezone.utc).isoformat();save()
 raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
