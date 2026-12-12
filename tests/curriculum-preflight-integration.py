#!/usr/bin/env python3
"""Qualify a read-only preflight on a newly owned local DB/Auth/Edge fixture.

There is no existing target, DSN, credential or activation-plan input. Normal
fictional learner work supplies preservation evidence. Additional synthetic
imports are labelled and do not claim actual historical learner delivery.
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
from threading import Event
import traceback
from uuid import uuid4

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests/fixtures')]
from fresh_update_bridge import load_plan,owned_database,capture,comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles,service_runtime,EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts,create_successor,add_fresh_learner,insert_fixture_row
import curriculum_preflight_snapshot as collector
from curriculum_change_preflight import assess_preflight,render_markdown
from curriculum_transition_readiness import _fingerprint


def module(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value


work=module('preflight_work_helpers','tests/curriculum-work-integration.py')
history,compat,reversal=work.history,work.compat,work.reversal
require,digest=work.require,work.digest
CANDIDATES=(*work.PRIOR,*work.WORK_SQL)
FILES=tuple(dict.fromkeys((*work.FILES,'scripts/curriculum_preflight_snapshot.py','scripts/curriculum_change_preflight.py','scripts/curriculum_transition_readiness.py','tests/curriculum-preflight-integration.py')))
CANARY='PREFLIGHT_PRIVATE_TEXT_SCORE_REASON_KEY_CANARY_891aff'
READ_EVIDENCE=[]


def hashes():return {path:hashlib.sha256((ROOT/path).read_bytes()).hexdigest() for path in FILES}


def snapshot(database,first,target,*,direction='forward',target_status='pilot',unit_ids=None):
    return collector.collect_owned_snapshot(database,subject_program_id=first['programme'],unit_ids=unit_ids or[first['unit']],
        from_release_id=first['release'],to_release_id=target['release'],direction=direction,target_status=target_status)


def one_context(value,context):
    matches=[r for r in value['contexts'] if(r['studentId'],r['enrollmentId'],r['unitId'])==(context['studentId'],context['enrollment'],context['unit'])]
    require(len(matches)==1,'exact_collected_context_missing');return matches[0]


def checked_read(database,first,target,**options):
    before=work.app_hash(database)
    value=snapshot(database,first,target,**options);report=assess_preflight(value)
    # Independently bind the existing package helper on complete release
    # footprints, without any actor/delivery/locking helper or raw content.
    with database.connect() as connection:
        connection.execute('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
        try:
            packages=[{'releaseId':str(release),'unitId':str(unit),'fingerprint':fingerprint}
                for release,unit,fingerprint in connection.execute('''SELECT curriculum_release_id,unit_id,private.baseline_compatibility_fingerprint(curriculum_release_id,unit_id)
                    FROM public.curriculum_release_units WHERE curriculum_release_id IN(%s,%s) ORDER BY curriculum_release_id,unit_id''',[first['release'],target['release']])]
        finally:connection.execute('ROLLBACK')
    require(value['collection']['configurationSha256']==_fingerprint(packages),'configuration_package_fingerprint_mismatch')
    after=work.app_hash(database)
    require(after==before,'collector_wrote_application_contents')
    READ_EVIDENCE.append({'beforeSha256':before,'afterSha256':after})
    require(value['collection']['readOnly'] and value['collection']['isolation']=='repeatable read','snapshot_transaction_unverified')
    require(report['executionAllowed'] is False and report['productionPromotionAllowed'] is False and report['requiresFreshExecutionTimeRecheck'] is True,'preview_claimed_authority')
    encoded=json.dumps(value)+json.dumps(report)+render_markdown(report)
    require(CANARY not in encoded,'collector_exported_private_canary')
    # Independently reconcile simple coverage and hashes, rather than calling
    # the evaluator coverage function to verify its own output.
    contexts=sorted(value['contexts'],key=lambda r:(r['studentId'],r['enrollmentId'] or '',r['unitId']))
    population=[{k:r[k] for k in ('studentId','schoolId','enrollmentId','unitId','populationSources','enrollmentStatus','activeDeliveryContext')} for r in contexts]
    expected={'activeEnrollmentCount':len({r['enrollmentId'] for r in contexts if r['enrollmentStatus']=='active' and 'active_enrollment' in r['populationSources']}),
        'historyOnlyContextCount':sum(not r['activeDeliveryContext'] for r in contexts),
        'fromLearnerCount':len({r['studentId'] for r in contexts if 'from_history' in r['populationSources']}),
        'toLearnerCount':len({r['studentId'] for r in contexts if 'to_history' in r['populationSources']}),
        'unboundContextCount':sum(r['enrollmentId'] is None for r in contexts),'workCount':len(value['work']),
        'populationSha256':_fingerprint(population),
        'historySha256':_fingerprint({'contexts':[{k:r[k] for k in ('studentId','enrollmentId','unitId','history')} for r in contexts],
            'work':[{k:r[k] for k in ('kind','id','sha256')} for r in sorted(value['work'],key=lambda r:(r['kind'],r['id']))]})}
    require(value['coverage']==expected,'independent_collector_coverage_mismatch')
    return value,report


def finish_practice(base,stack,token,identity):
    for _ in range(3):
        if reversal.item(base,stack,token,identity).get('complete'):return
        reversal.answer(base,stack,token,identity)
    require(reversal.item(base,stack,token,identity).get('complete'),'original_practice_not_finished')


def synthetic_third_release_pending(database,context,reviewer,source_work,run):
    """Constraint-valid old pending import; never called actual delivery."""
    third=str(uuid4())
    with database.connect() as connection,connection.transaction():
        cursor=connection.execute('SELECT * FROM public.curriculum_releases WHERE id=%s',[context['release']]);original=dict(zip([c.name for c in cursor.description],cursor.fetchone()))
        original.update(id=third,release_key='synthetic_third_'+run,release_number=3,version_label='synthetic-third-import-'+run,status='draft',activated_at=None,predecessor_release_id=context['release'])
        insert_fixture_row(connection,'curriculum_releases',**original)
        cursor=connection.execute('SELECT * FROM public.curriculum_release_units WHERE curriculum_release_id=%s AND unit_id=%s',[context['release'],context['unit']]);unit=dict(zip([c.name for c in cursor.description],cursor.fetchone()))
        unit['curriculum_release_id']=third;insert_fixture_row(connection,'curriculum_release_units',**unit)
    third_context={**context,'release':third,'curriculumReleaseId':third}
    task=work.seed_task(database,third_context,reviewer,'synthetic_third_import_'+run,baseline=False)
    with database.connect() as connection,connection.transaction():
        cursor=connection.execute('SELECT * FROM public.written_work WHERE id=%s',[source_work]);row=dict(zip([c.name for c in cursor.description],cursor.fetchone()))
        row.update(id=str(uuid4()),task_version_id=task,curriculum_release_id=third,draft_text=CANARY,current_submission_id=None,revision=1,state='draft')
        columns=list(row)
        from psycopg import sql
        connection.execute(sql.SQL('INSERT INTO public.written_work ({}) VALUES ({})').format(sql.SQL(',').join(map(sql.Identifier,columns)),sql.SQL(',').join(sql.Placeholder() for _ in columns)),list(row.values()))
        connection.execute("UPDATE public.institutional_class_enrollments SET status='ended',valid_to=clock_timestamp() WHERE student_id=%s AND status='active'",[context['studentId']])
        # A second labelled import covers the existing conservative gate for
        # active old work whose original enrollment was never snapshotted.
        legacy=str(uuid4())
        connection.execute('''INSERT INTO public.learning_sessions(id,student_id,unit_code,mode,status,planned_item_count,answered_count,correct_count,metadata,curriculum_release_id,assessment_blueprint_id)
          VALUES(%s,%s,%s,'practice','active',2,0,0,%s::jsonb,%s,%s)''',
          [legacy,context['studentId'],unit['unit_code_snapshot'],json.dumps({'syntheticPreflightImport':True,'privateCanary':CANARY}),context['release'],context['blueprints']['practice']])
        # Model only the pre-existing registered legacy adapter contract. Its
        # schema has an explicit historical extension key; this fixture does
        # not assert a new subject-neutral compatibility approval.
        legacy_baseline=str(uuid4())
        connection.execute('''INSERT INTO public.legacy_learning_blueprint_mappings(assessment_blueprint_id,curriculum_release_id,subject_program_id,unit_id,unit_code_snapshot,source_configuration_fingerprint,extension_key)
          VALUES(%s,%s,%s,%s,%s,%s,'legacy-physics7-u01-v1')''',
          [context['blueprints']['diagnostic'],context['release'],context['programme'],context['unit'],unit['unit_code_snapshot'],digest({'syntheticAdapter':True,'run':run})])
        connection.execute('''INSERT INTO public.learning_sessions(id,student_id,unit_code,mode,status,planned_item_count,answered_count,correct_count,metadata,curriculum_release_id,assessment_blueprint_id,completed_at,started_at)
          VALUES(%s,%s,%s,'diagnostic','completed',2,2,1,%s::jsonb,%s,%s,clock_timestamp()-interval '2 days',clock_timestamp()-interval '3 days')''',
          [legacy_baseline,context['studentId'],unit['unit_code_snapshot'],json.dumps({'syntheticRegisteredLegacyImport':True,'privateCanary':CANARY}),context['release'],context['blueprints']['diagnostic']])
    return third,row['id'],legacy,legacy_baseline


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path);parser.add_argument('--validate-only',action='store_true');args=parser.parse_args()
    if args.validate_only:
        from pglast import parse_sql
        for path in CANDIDATES:require(bool(parse_sql((ROOT/path).read_text())),'invalid_candidate_sql')
        print('Parsed explicit local inputs; no services started.');return
    require(args.evidence_dir is not None,'evidence_directory_required');os.umask(0o077)
    output=args.evidence_dir.resolve();output.mkdir(parents=True,exist_ok=True);private=output/'private-diagnostics';private.mkdir(exist_ok=True)
    run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'startedAt':datetime.now(timezone.utc).isoformat(),
        'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
        'boundary':'Fresh owned local provider fixture; repeatable-read READ ONLY collector. No activation authorization or execution-time reservation. Normal learner work plus explicitly synthetic imports.',
        'runnerSources':hashes(),'checks':[]}
    def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
    try:
        try:collector.collect_owned_snapshot(object(),subject_program_id='',unit_ids=[],from_release_id='',to_release_id='',direction='forward',target_status='pilot')
        except collector.SnapshotRefusal as error:require(str(error)=='only_newly_owned_fixture_database_supported','wrong_owned_refusal')
        else:raise RuntimeError('arbitrary_database_object_accepted')
        plan=load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-preflight-') as temporary:
            scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
            with owned_database(plan,private,staging_gateway=True) as database:
                stack=database.stack;proof['componentImages']={**stack['images'],'database':stack['image'],'edge':EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan)
                with database.connect() as connection,connection.transaction():
                    require(comparison.baseline.digest(capture(connection))==plan['headCatalogueSha256'],'baseline_catalogue_mismatch')
                    for path in CANDIDATES:connection.execute((ROOT/path).read_text())
                    catalogue_hash=comparison.baseline.digest(capture(connection));proof['candidateCatalogueSha256']=catalogue_hash;connection.execute("NOTIFY pgrst,'reload schema'")
                fixture=seed_roles(database,assessment_files=True);setup=seed_revision_contexts(database,fixture)
                first,other=setup['contexts'];control=setup['control'];successor=create_successor(database,first);target=compat.target_context(first,successor)
                # Existing synthetic seed publishes items without an approval
                # label. Prepare an explicit fictional approval state for this
                # lifecycle-check fixture; no human/content acceptance claimed.
                with database.connect() as connection,connection.transaction():
                    connection.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
                proof['fixtureReviewState']='Fictional local source/target items labelled approved solely for lifecycle qualification; no human review or content acceptance claimed.'
                admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
                task=work.seed_task(database,first,admin['id'],'preflight_source_'+run)
                initial,initial_report=checked_read(database,first,target)
                require(all(initial['contentChecks'].values()),'initial_live_item_snapshot_mismatch')
                require(initial['coverage']['activeEnrollmentCount']==2 and len(initial['contexts'])==2 and not initial['work'],'all_school_active_enrollment_union_failed')
                require({r['schoolId'] for r in initial['contexts']}=={first['school'],other['school']},'second_school_omitted')
                require(all(r['activeDeliveryContext'] for r in initial['contexts']),'initial_delivery_context_incorrect')
                require(control['programme'] not in json.dumps(initial),'other_programme_exported')
                check('actual verified repeatable-read READ ONLY snapshot inventories both programme schools and excludes the separate programme without changing application rows')
                with service_runtime(database,bundle,run,source,private) as base:
                    tokens={a['id']:reversal.signin(stack,a) for a in fixture['accounts']};aal2=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=aal2
                    saved={c['studentId']:reversal.saved_work(base,stack,tokens[c['studentId']],c) for c in (first,other)}
                    drafts={c['studentId']:history.written(base,stack,tokens[c['studentId']],c,'save',{'taskId':task,'expectedRevision':0,'text':CANARY}) for c in (first,other)}
                    control_saved=reversal.saved_work(base,stack,tokens[control['studentId']],control)
                    before,report=checked_read(database,first,target)
                    require(len(before['work'])==4 and all(r['scopeStatus']=='exact' for r in before['work']),'normal_pending_scope_missing')
                    require(all(one_context(before,c)['baseline']['status']=='missing' for c in (first,other)),'source_baseline_not_detected')
                    require('unfinished_work_requires_disposition' in report['blockingReasons'] and report['history']['readerWritesLearnerHistory'] is False,'openwork_not_blocked')
                    original=work.readonly_snapshot(database,first['studentId'])
                    session_item=work.select_item(work.all_work(base,stack,tokens[first['studentId']]),'session',saved[first['studentId']]['practice'])
                    work.work(base,stack,tokens[first['studentId']],'record_hold',work.hold_payload(session_item))
                    held,held_report=checked_read(database,first,target)
                    require(next(r for r in held['work'] if r['id']==session_item['id'])['holdCount']==1 and held_report['learnerTransition']['holdsClearBlockers'] is False,'hold_not_observational')
                    require(work.readonly_snapshot(database,first['studentId'])==original,'observation_changed_original_work')
                    check('actual original baselines, partial Practice, writing and hold are inventoried by saved scope; private text remains hashed and holds clear no transition blocker')
                    # Complete one source learner normally before local cutover.
                    finish_practice(base,stack,tokens[first['studentId']],saved[first['studentId']]['practice'])
                    submitted=history.written(base,stack,tokens[first['studentId']],first,'submit',{'taskId':task,'expectedRevision':drafts[first['studentId']]['work']['revision'],'text':CANARY})
                    pending,_=checked_read(database,first,target);require(next(r for r in pending['work'] if r['id']==submitted['work']['id'])['state']=='submitted','pending_review_not_inventoried')
                    history.written(base,stack,tokens[first['teacherId']],first,'review',{'workId':submitted['work']['id'],'expectedRevision':submitted['work']['revision'],'decision':'assessed','scores':{'clarity':2},'feedback':CANARY},teacher=True)
                    scope={'sourceReleaseId':first['release'],'targetReleaseId':target['release'],'unitId':first['unit']}
                    preview=compat.manage(base,stack,aal2,'preview',scope)
                    version=compat.manage(base,stack,aal2,'create',{**scope,'sourceFingerprint':preview['sourceFingerprint'],'targetFingerprint':preview['targetFingerprint'],'definition':compat.mapping_definition(database,first['release'],target['release']),'reason':compat.FICTIONAL_REASON})['version']
                    decision={'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON}
                    compat.manage(base,stack,aal2,'qualify',decision);compat.manage(base,stack,aal2,'accept',{**decision,'decisionReference':compat.FICTIONAL_REASON})
                    accepted,_=checked_read(database,first,target)
                    require(one_context(accepted,first)['acceptedDefinitionAvailable'] is True and one_context(accepted,first)['baseline']['status']=='missing','draft_definition_confused_with_mapping')
                    third,third_work,legacy_work,legacy_baseline=synthetic_third_release_pending(database,other,admin['id'],drafts[other['studentId']]['work']['id'],run)
                    third_snapshot,third_report=checked_read(database,first,target)
                    third_context=one_context(third_snapshot,other)
                    require(third_context['enrollmentStatus']=='ended' and not third_context['activeDeliveryContext'] and 'other_work' in third_context['populationSources'],'ended_third_release_context_missing')
                    require(next(r for r in third_snapshot['work'] if r['id']==third_work)['curriculumReleaseId']==third,'third_release_pending_import_omitted')
                    legacy_row=next(r for r in third_snapshot['work'] if r['id']==legacy_work)
                    require(legacy_row['scopeStatus']=='known_programme_unbound' and legacy_row['enrollmentId'] is None,'unbound_import_context_invented')
                    registered=one_context(third_snapshot,other)['baseline']
                    require(registered['status']=='registered_legacy' and registered['sourceSessionId']==legacy_baseline and registered['sourceReleaseId']==first['release'] and registered['sourceEnrollmentId'] is None,'cross_release_legacy_adapter_provenance_incorrect')
                    with database.connect() as connection,connection.transaction():reversal.swap(connection,first['release'],target['release'])
                    grant={'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON,'studentId':first['studentId'],'enrollmentId':first['enrollment'],'sourceSessionId':saved[first['studentId']]['baseline']}
                    mapping=compat.manage(base,stack,aal2,'grant',grant)['mapping']
                    new_account,new_context=add_fresh_learner(database,fixture,target);tokens[new_account['id']]=reversal.signin(stack,new_account)
                    new_saved=reversal.saved_work(base,stack,tokens[new_account['id']],new_context)
                    rollback,rollback_report=checked_read(database,target,first,direction='rollback')
                    require(one_context(rollback,first)['baseline']['status']=='native','rollback_original_native_missing')
                    same_legacy=one_context(rollback,other)['baseline']
                    require(same_legacy['status']=='registered_legacy' and same_legacy['sourceReleaseId']==first['release'] and same_legacy['sourceSessionId']==legacy_baseline and same_legacy['sourceEnrollmentId'] is None,'same_release_legacy_mislabelled_native')
                    require(one_context(rollback,new_context)['baseline']['status']=='unsupported_reverse','successor_only_reverse_mapping_inferred')
                    require(rollback['coverage']['fromLearnerCount']>=1 and rollback['coverage']['toLearnerCount']>=2,'rollback_population_union_incomplete')
                    require(any(r['id']==saved[other['studentId']]['practice'] for r in rollback_report['history']['returningUnfinishedWorkRequiresRevalidation']),'returning_unfinished_work_missing')
                    check('accepted draft-target definition remains distinct from an actual mapping; ended third-release pending import stays visible; rollback distinguishes original-native and successor-only learners across both populations')
                    # Reverse back only in this disposable fixture, to inspect
                    # read-valid mapping and its revocation/staleness branches.
                    with database.connect() as connection,connection.transaction():reversal.swap(connection,target['release'],first['release'])
                    mapped,_=checked_read(database,first,target);require(one_context(mapped,first)['baseline']['status']=='mapped','exact_mapping_read_validation_failed')
                    original_hash=work.app_hash(database)
                    reversal.sql_refused(database,'UPDATE public.learning_sessions SET metadata=metadata||%s::jsonb WHERE id=%s',
                        [json.dumps({'syntheticPreflightCanary':CANARY}),saved[first['studentId']]['baseline']],'diagnostic_baseline_immutable')
                    require(work.app_hash(database)==original_hash,'refused_baseline_mutation_changed_history')
                    with database.connect() as connection,connection.transaction():
                        connection.execute("UPDATE public.learning_sessions SET metadata=metadata||%s::jsonb WHERE id=%s",[json.dumps({'syntheticPreflightCanary':CANARY}),saved[other['studentId']]['practice']])
                    changed,_=checked_read(database,first,target)
                    require(changed['coverage']['historySha256']!=mapped['coverage']['historySha256'],'history_drift_digest_unchanged')
                    require(one_context(changed,first)['baseline']['status']=='mapped','unrelated_unfinished_drift_invalidated_exact_mapping')
                    compat.manage(base,stack,aal2,'revoke_mapping',{'mappingId':mapping['id'],'reason':compat.FICTIONAL_REASON})
                    revoked,_=checked_read(database,first,target);require(one_context(revoked,first)['baseline']['failure']=='mapping_revoked','revoked_mapping_not_reported')
                    check('exact mapping validated without locking; revocation and stored-history drift are observed without transferring original results, text or mastery')
                    # Same-snapshot proof: pause after first table SELECT, then
                    # commit a fixture-only gate update from a second connection.
                    ready,release=Event(),Event();original_raw=collector.raw_rows;seen=[]
                    def paused(connection,schema,table):
                        result=original_raw(connection,schema,table)
                        if not seen:seen.append(True);ready.set();require(release.wait(10),'snapshot_pause_timeout')
                        return result
                    collector.raw_rows=paused
                    try:
                        with ThreadPoolExecutor(max_workers=1) as pool:
                            future=pool.submit(snapshot,database,first,target);require(ready.wait(10),'snapshot_not_started')
                            with database.connect() as connection,connection.transaction():connection.execute("UPDATE public.curriculum_release_gate_checks SET status='pending',checked_at=NULL WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']])
                            release.set();consistent=future.result(timeout=45)
                    finally:release.set();collector.raw_rows=original_raw
                    fresh,fresh_report=checked_read(database,first,target)
                    require(consistent['activationChecks']['pilotGatesPassed'] is True and fresh['activationChecks']['pilotGatesPassed'] is False,'repeatable_read_did_not_hold_one_snapshot')
                    production,production_report=checked_read(database,first,target,target_status='production')
                    require('activation_check_failed:externalSmeGatePassed' in production_report['blockingReasons'],'production_sme_gate_unreported')
                    with database.connect() as connection,connection.transaction():connection.execute("UPDATE public.items SET retired_at=clock_timestamp() WHERE id=%s",[successor['itemIds'][0]])
                    drift,drift_report=checked_read(database,first,target)
                    require(drift['contentChecks']['toLiveItemsMatchSnapshots'] is False and 'item_reference_unavailable:toLiveItemsMatchSnapshots' in drift_report['blockingReasons'],'live_item_retirement_unreported')
                    check('concurrent fixture mutation proves one repeatable snapshot; later recapture observes changed gates, production SME requirement and retired live item references')
                    proof['readOnlyApplicationBatches']=READ_EVIDENCE
                    proof['snapshotEvidence']={'initialSha256':digest(initial),'normalWorkSha256':digest(before),'rollbackSha256':digest(rollback),'finalSha256':digest(drift),
                        'initialContexts':len(initial['contexts']),'finalContexts':len(drift['contexts']),'finalWork':len(drift['work']),
                        'syntheticThirdReleasePendingImportCount':1,'syntheticUnboundActiveImportCount':1,'syntheticRegisteredLegacyCompletedImportCount':1,'sameReleaseRegisteredLegacyObserved':True,'crossReleaseRegisteredLegacyObserved':True,'normalLearnerContexts':3,'originalTwoSchoolBaselines':2,'successorOnlyBaseline':1,
                        'checkedReadBatchesUnchanged':True,'validatorDefinedConfigurationFingerprintIndependentlyVerified':True,'ordinaryHashCheckScope':'Each readOnlyApplicationBatches pair excludes the separate scheduled external fixture writer; both collector modes use server-enforced READ ONLY.','repeatableSnapshotConcurrentCommitObserved':True,'executionAllowed':False,'futurePreservationCertified':False}
                    (output/'snapshot.json').write_text(json.dumps(drift,indent=2)+'\n');(output/'report.json').write_text(json.dumps(drift_report,indent=2)+'\n');(output/'report.md').write_text(render_markdown(drift_report))
                    proof['artifacts']={name:hashlib.sha256((output/name).read_bytes()).hexdigest() for name in ('snapshot.json','report.json','report.md')}
                    proof['coverage']=drift['coverage']
                    for token in tokens.values():
                        status,_=request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in (200,204),'local_logout_failed')
                with database.connect() as connection,connection.transaction():
                    require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(connection))==catalogue_hash,'collector_changed_catalogue')
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'owned_container_survived')
            result=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True)
            require(result.returncode==1 and not result.stdout.strip(),'owned_network_survived')
        require(not scratch.exists(),'temporary_bundle_survived')
        require(proof['runnerSources']==hashes(),'source_changed_during_run')
        require(all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in proof['functionSources']['inputs'].items()),'edge_source_changed_during_run')
        proof['ownedCleanupVerified']=True;proof['runnerAndCandidateUnchangedDuringExecution']=True;proof['passed']=True
        check('all owned Auth sessions, containers, network and temporary bundles cleaned; source and catalogue hashes unchanged')
    except Exception as error:
        proof['failureType']=type(error).__name__; (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local preflight; private diagnosis retained',flush=True)
    finally:proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
