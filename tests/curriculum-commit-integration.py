#!/usr/bin/env python3
"""Qualify atomic curriculum transitions on a newly owned local fixture only.

No DSN, hosted target, existing container, credentials or activation plan is
accepted. Earlier preflight evidence and source are retained unchanged. Normal
fictional learner work and actual current Auth/MFA supply execution evidence;
fixture-only status preparation is complete before the new fence is installed.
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
from uuid import uuid4

import psycopg
from psycopg import sql
from pglast import parse_sql

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests/fixtures')]
from fresh_update_bridge import load_plan,owned_database,capture,comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles,service_runtime,EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts,create_successor,add_fresh_learner,insert_fixture_row


def module(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value


preflight=module('commit_preflight_helpers','tests/curriculum-preflight-integration.py')
work,history,compat,reversal=preflight.work,preflight.history,preflight.compat,preflight.reversal
require,digest=preflight.require,preflight.digest
VERSION='curriculum-transition-v1'
TRANSITION_SQL='supabase/proposals/curriculum-transition/transition.sql'
REASON='Synthetic owned-local transition only; no production or human acceptance.'
CANARY='COMMIT_PRIVATE_TEXT_REASON_SOURCE_CANARY_1d8db8'
API_ROUTES=work.ROUTES|{'manage-teacher-task-drafts','manage-teacher-task-delivery','manage-teacher-task-student-work','manage-teacher-task-review'}


def api(base,stack,token,route,body):
    require(route in API_ROUTES,'unreviewed_fixture_route')
    old=history.ROUTES;history.ROUTES=API_ROUTES
    try:return history.call(base,stack,token,route,body)
    finally:history.ROUTES=old


def service_in_transaction(connection,token,action,payload):
    claims=compat.claims(token)
    connection.execute('SET LOCAL ROLE service_role')
    return rpc_sql(connection,claims['sub'],claims['session_id'],claims['aal'],action,payload)


def service(database,token,action,payload,*,error=None):
    before=protected_hash(database) if error else None
    try:
        with database.connect() as connection,connection.transaction():
            value=service_in_transaction(connection,token,action,payload)
    except psycopg.Error as failed:
        if error is None:raise
        require(failed.sqlstate in (('P0001','55P03') if error=='curriculum_transition_busy' else ('P0001',)) and failed.diag.message_primary==error,'transition_refusal_mismatch:'+str(failed.diag.message_primary))
        require(protected_hash(database)==before,'failed_transition_mutated_protected_contents')
        return {'error':error}
    require(error is None,'expected_transition_refusal_missing')
    require(value.get('version')==VERSION and value.get('action')==action,'transition_contract_mismatch')
    require(CANARY not in json.dumps(value),'transition_receipt_disclosed_private_canary')
    return value


def scope(first,target,planned=(),direction='forward'):
    return {'subjectProgramId':first['programme'],'fromReleaseId':first['release'],'toReleaseId':target['release'],
        'unitIds':[first['unit']],'direction':direction,'targetStatus':'pilot','plannedGrants':list(planned)}


def planned_grant(context,version,source):
    return {'studentId':context['studentId'],'enrollmentId':context['enrollment'],'unitId':context['unit'],
        'versionId':version['id'],'fingerprint':version['fingerprint'],'sourceSessionId':source}


def commit_payload(common,observed,*,request_id=None):
    return {**common,'requestId':request_id or str(uuid4()),'reason':REASON+' '+CANARY,'expectedStateSha256':observed['stateSha256']}


def require_ready(value,expected=True):
    require(value.get('readOnly') is True and value.get('executionAllowed') is False and value.get('ready') is expected,'unexpected_transition_readiness')
    require(bool(value.get('blockingReasons')) is not expected,'transition_barriers_disagree')


def teaching_context(context):
    return {'assignmentId':context['assignment'],'curriculumReleaseId':context['release'],'unitId':context['unit']}


def custom_call(base,stack,token,part,action,context,payload):
    actual,value=api(base,stack,token,'manage-teacher-task-'+part,{'action':action,'context':context,'payload':payload})
    require(actual==200,'custom_fixture_operation_failed:'+part+':'+action+':'+str(actual)+':'+str(value.get('error')))
    return value


def assign_custom_task(base,stack,tokens,context,*,document=False):
    selected=teaching_context(context)
    definition={'schemaVersion':'teacher-task-v1','title':'Synthetic curriculum transition work',
        'instructions':'Explain the fictional classroom choice.','source':{'kind':'text','text':'Synthetic local task source.'},
        'response':{'kind':'document','allowedFormats':['pdf']} if document else {'kind':'text'},'assessment':{'kind':'feedback'}}
    draft=custom_call(base,stack,tokens[context['teacherId']],'drafts','create',selected,{'requestId':str(uuid4()),'definition':definition})['draft']
    preview=custom_call(base,stack,tokens[context['teacherId']],'delivery','preview',selected,{'id':draft['id']})
    assigned=custom_call(base,stack,tokens[context['teacherId']],'delivery','assign',selected,{'id':draft['id'],'expectedRevision':draft['revision'],
        'definition':draft['definition'],'requestId':str(uuid4()),'rosterFingerprint':preview['rosterFingerprint'],'mode':'selected','enrollmentIds':[context['enrollment']]})
    return assigned['delivery']['id']


def publish_custom_review(base,stack,tokens,context,submission,decision):
    selected=teaching_context(context)
    review={'decision':decision,'feedback':'Synthetic published feedback.','scores':{},'reason':'Synthetic local review only.'}
    draft=custom_call(base,stack,tokens[context['teacherId']],'review','save',selected,{'submissionId':submission,'expectedRevision':0,'review':review})
    revision=draft['draft']['revision']
    return custom_call(base,stack,tokens[context['teacherId']],'review','publish',selected,{'submissionId':submission,'expectedRevision':revision,'review':review,'requestId':str(uuid4())})


def finish_written(base,stack,tokens,context,task,revision,text=work.DRAFT_A):
    submitted=history.written(base,stack,tokens[context['studentId']],context,'submit',{'taskId':task,'expectedRevision':revision,'text':text})
    assessed=history.written(base,stack,tokens[context['teacherId']],context,'review',{'workId':submitted['work']['id'],
        'expectedRevision':submitted['work']['revision'],'decision':'assessed','scores':{'clarity':2},'feedback':'Synthetic assessed response.'},teacher=True)
    return assessed


def protected_hash(database):
    """All public/private rows except normal separate admission accounting."""
    return work.app_hash(database,exclude=('private.actor_rate_buckets',))


def preserved_hash(database):
    return work.app_hash(database,exclude=('private.actor_rate_buckets','public.curriculum_releases','private.active_curriculum_release_units',
        'private.baseline_compatibility_mappings','private.baseline_compatibility_events','private.curriculum_transition_receipts',
        'private.curriculum_transition_participants','private.curriculum_transition_scopes'))


def activation_headers(database,releases):
    with database.connect() as c:
        return {str(identity):value for identity,value in c.execute('''SELECT id,jsonb_build_object('activatedAt',activated_at,'activatedBy',activated_by,
            'effectiveFrom',effective_from,'effectiveTo',effective_to) FROM public.curriculum_releases WHERE id=ANY(%s::uuid[]) ORDER BY id''',[list(releases)])}


def unchanged_learning(database,students):
    return {student:work.readonly_snapshot(database,student) for student in sorted(students)}


def rpc_sql(connection,actor,session,aal,action,payload):
    return connection.execute('SELECT public.service_curriculum_transition(%s,%s,%s,%s,%s::jsonb)',
        [actor,session,aal,action,json.dumps(payload)]).fetchone()[0]


def sql_error(operation):
    try:return {'response':operation()}
    except psycopg.Error as error:
        return {'error':error.diag.message_primary,'sqlstate':error.sqlstate}


def observe_api_wait(observer,blocker,fragment,*,seconds=5):
    """Require a real provider backend blocked by our exact owned transaction."""
    deadline=time.monotonic()+seconds
    while time.monotonic()<deadline:
        rows=observer.execute('''SELECT pid,wait_event_type,pg_blocking_pids(pid)
          FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND query LIKE %s''',['%'+fragment+'%']).fetchall()
        for pid,kind,blockers in rows:
            if kind=='Lock' and blocker in blockers:return pid
        time.sleep(.02)
    raise RuntimeError('normal_api_transaction_wait_not_observed')


def executor_first_race(database,execute,normal_api,*,commit,expected_status):
    """Hold the successful executor transaction while a real HTTP writer waits.

    execute performs the normal new executor RPC in the holder transaction.
    normal_api calls a previously authorized owned-fixture HTTP operation. No
    test-only trigger, sleep gate or patched normal writer establishes ordering.
    """
    with database.connect() as holder,database.connect() as observer:
        holder.execute('BEGIN');held=True
        try:
            holder.execute("SET LOCAL statement_timeout='15s'")
            result=execute(holder)
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending=pool.submit(normal_api)
                try:
                    writer=observe_api_wait(observer,holder.info.backend_pid,'service_written_work')
                finally:
                    holder.execute('COMMIT' if commit else 'ROLLBACK');held=False
                actual,response=pending.result(timeout=20)
            require(actual==expected_status,'post_executor_writer_status_invalid:'+str(actual))
            return result,response,{'independentProviderWaitObserved':True,'writerBackendObserved':bool(writer),
                'executorCommitted':commit,'postReleaseWriterStatus':actual}
        finally:
            if held:holder.execute('ROLLBACK')


def bounded_busy_call(database,hold,execute,expected_error):
    """An existing ordinary writer/advisory must cause immediate safe refusal."""
    with database.connect() as holder:
        holder.execute('BEGIN')
        try:
            hold(holder);started=time.monotonic()
            with database.connect() as caller,caller.transaction():
                caller.execute("SET LOCAL statement_timeout='3s'")
                result=sql_error(lambda:execute(caller))
            elapsed=time.monotonic()-started
            require(result.get('error')==expected_error and result.get('sqlstate') in ('P0001','55P03'),'busy_refusal_not_fixed_or_immediate')
            require(elapsed<2.5,'busy_refusal_waited_for_writer')
            return {'ordinaryWriterOrAdvisoryHeld':True,'fixedBusyRefusal':True,'elapsedMilliseconds':round(elapsed*1000)}
        finally:holder.execute('ROLLBACK')


ERASURE_SQL='supabase/proposals/curriculum-transition/erasure.sql'
NEW_FILES=(TRANSITION_SQL,ERASURE_SQL,'supabase/proposals/curriculum-transition/state.sql',
    'supabase/proposals/curriculum-transition/observe.sql','supabase/proposals/curriculum-transition/transition.template.sql',
    'scripts/build-curriculum-transition.py','scripts/build-curriculum-transition-erasure.py','tests/curriculum-commit-integration.py')
FILES=tuple(dict.fromkeys((*preflight.FILES,*NEW_FILES)))


def hashes():return {path:hashlib.sha256((ROOT/path).read_bytes()).hexdigest() for path in FILES}


def failed_outer_commit(database,token,payload,after,error):
    before=protected_hash(database);returned=False
    try:
        with database.connect() as connection:
            connection.execute('BEGIN')
            try:
                after(connection,'before')
                value=service_in_transaction(connection,token,'commit',payload);returned=True
                require(value['idempotent'] is False,'finalizer_probe_replayed')
                after(connection,'after')
                connection.execute('COMMIT')
            finally:connection.execute('ROLLBACK')
    except psycopg.Error as failure:
        require(returned and failure.sqlstate=='P0001' and failure.diag.message_primary==error,'outer_commit_refusal_mismatch:'+str(failure.diag.message_primary))
    else:raise RuntimeError('outer_commit_not_refused')
    require(protected_hash(database)==before,'deferred_refusal_left_partial_data')
    return {'rpcReturnedBeforeCommit':True,'outerCommitRefused':True,'fullProtectedStateRestored':True,'error':error}


def lease_only_probe(database,admin_token,student_token,context,delivery,common):
    file_id=None;checked=False
    try:
        with database.connect() as connection:
            connection.execute('BEGIN')
            try:
                claims=compat.claims(student_token);connection.execute('SET LOCAL ROLE service_role')
                reserved=connection.execute('SELECT public.service_teacher_task_student_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
                    [claims['sub'],claims['session_id'],'reserve_file',json.dumps(reversal.selection(context)),
                     json.dumps({'id':delivery,'requestId':str(uuid4()),'sha256':'a'*64,'bytes':40,'format':'pdf'})]).fetchone()[0]
                file_id=reserved['file']['id'];connection.execute('RESET ROLE')
                row=connection.execute('''SELECT f.status,f.upload_lease_until>clock_timestamp(),
                  (SELECT count(*) FROM public.teacher_task_student_work w WHERE w.delivery_id=f.delivery_id AND w.student_id=f.student_id)
                  FROM public.teacher_task_response_files f WHERE f.id=%s''',[file_id]).fetchone()
                require(row==('pending',True,0),'lease_only_fixture_not_pending_without_work')
                observed=service_in_transaction(connection,admin_token,'preview',common)
                require_ready(observed,False);require('outstanding_upload_lease' in observed['blockingReasons'],'lease_only_barrier_omitted')
                checked=True
                service_in_transaction(connection,admin_token,'commit',commit_payload(common,observed))
            finally:connection.execute('ROLLBACK')
    except psycopg.Error as failure:
        require(checked and failure.sqlstate=='P0001' and failure.diag.message_primary=='curriculum_transition_blocked','lease_only_commit_refusal_mismatch')
    else:raise RuntimeError('live_upload_lease_did_not_block_commit')
    with database.connect() as connection:require(connection.execute('SELECT count(*) FROM public.teacher_task_response_files WHERE id=%s',[file_id]).fetchone()==(0,),'rolled_back_reservation_survived')
    return {'normalServiceSqlReservation':True,'pendingRowWithoutWorkObserved':True,'noStorageUpload':True,
        'previewAndCommitBlocked':True,'ownedReservationTransactionRolledBack':True,'naturalLeaseWaitRepeated':False}


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence-dir',type=Path);parser.add_argument('--validate-only',action='store_true');args=parser.parse_args()
    for path in (*preflight.CANDIDATES,TRANSITION_SQL,ERASURE_SQL):require(bool(parse_sql((ROOT/path).read_text())),'candidate_sql_empty')
    if args.validate_only:print('Parsed explicit local candidates; no services started.');return
    require(args.evidence_dir is not None,'evidence_directory_required');os.umask(0o077)
    output=args.evidence_dir.resolve();output.mkdir(parents=True,exist_ok=True);private=output/'private-diagnostics';private.mkdir(exist_ok=True)
    run=secrets.token_hex(12);source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'passed':False,'startedAt':datetime.now(timezone.utc).isoformat(),
        'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,'humanReview':'deferred',
        'boundary':'Newly owned local provider only. Service-role SQL proposal uses verified values extracted from actual fictional Auth/MFA tokens. No new Edge adapter/UI is implemented. Normal competing writers use existing HTTP routes.',
        'runnerSources':hashes(),'checks':[]}
    def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
    try:
        plan=load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-commit-') as temporary:
            scratch=Path(temporary);bundle=scratch/'functions';subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
            with owned_database(plan,private,staging_gateway=True) as database:
                stack=database.stack;proof['componentImages']={**stack['images'],'database':stack['image'],'edge':EDGE_IMAGE};proof['forwardUpdates']=database.apply(plan)
                with database.connect() as connection,connection.transaction():
                    require(comparison.baseline.digest(capture(connection))==plan['headCatalogueSha256'],'baseline_catalogue_mismatch')
                    for path in preflight.CANDIDATES:connection.execute((ROOT/path).read_text())
                    connection.execute("NOTIFY pgrst,'reload schema'")
                # Initial release activation is fixture preparation, before the
                # new status fence. Every subsequent swap uses the executor.
                fixture=seed_roles(database,assessment_files=True);setup=seed_revision_contexts(database,fixture)
                first,other=setup['contexts'];control=setup['control'];successor=create_successor(database,first);target=compat.target_context(first,successor)
                admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
                source_task=work.seed_task(database,first,admin['id'],'commit_source_'+run)
                writer_task=work.seed_task(database,first,admin['id'],'commit_writer_'+run,baseline=False)
                target_task=work.seed_task(database,target,admin['id'],'commit_target_'+run,baseline=False)
                with database.connect() as connection,connection.transaction():
                    connection.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
                    connection.execute((ROOT/TRANSITION_SQL).read_text());connection.execute((ROOT/ERASURE_SQL).read_text())
                    catalogue_hash=comparison.baseline.digest(capture(connection));proof['candidateCatalogueSha256']=catalogue_hash
                    connection.execute("NOTIFY pgrst,'reload schema'")
                proof['fixtureReviewState']='Fictional published/approved local source and target items; no human or content acceptance claimed.'
                with service_runtime(database,bundle,run,source,private) as base:
                    tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']};aal1=tokens[admin['id']]
                    aal2=compat.elevate_mfa(database,admin,aal1);tokens[admin['id']]=aal2
                    common=scope(first,target)
                    # Privilege, live Auth and actual MFA apply even to preview.
                    service(database,aal1,'preview',common,error='curriculum_transition_mfa_required')
                    for actor in fixture['accounts']:
                        if actor['id']!=admin['id']:service(database,tokens[actor['id']],'preview',common,error='curriculum_transition_forbidden')
                    with database.connect() as connection:
                        for role in ('anon','authenticated'):
                            try:
                                with connection.transaction():
                                    connection.execute(sql.SQL('SET LOCAL ROLE {}').format(sql.Identifier(role)))
                                    claims=compat.claims(aal2);rpc_sql(connection,claims['sub'],claims['session_id'],'aal2','preview',common)
                            except psycopg.Error as error:require(error.sqlstate=='42501','untrusted_role_wrong_denial')
                            else:raise RuntimeError('untrusted_role_executed_transition')
                    status,_=request(stack['rest'],'POST','/rpc/service_curriculum_transition',{'p_actor_id':admin['id'],'p_auth_session_id':compat.claims(aal2)['session_id'],'p_aal':'aal2','p_action':'preview','p_payload':common},token=aal2)
                    require(status in (401,403,404),'authenticated_rest_executed_service_rpc')
                    before_direct=protected_hash(database)
                    reversal.sql_refused(database,"UPDATE public.curriculum_releases SET status='retired' WHERE id=%s",[first['release']],'curriculum_transition_direct_status_forbidden')
                    require(protected_hash(database)==before_direct,'direct_status_refusal_changed_data')
                    with database.connect() as c:future_date=c.execute('SELECT (current_date+7)::text').fetchone()[0]
                    for change in ({'effective_to':future_date},{'activated_by':first['teacherId']}):
                        status,denied=request(stack['rest'],'PATCH','/curriculum_releases?id=eq.'+first['release'],change,token=aal2)
                        require(status in (400,403) and denied.get('message')=='curriculum_transition_lifecycle_metadata_forbidden','ordinary_rest_lifecycle_metadata_bypass')
                        require(protected_hash(database)==before_direct,'lifecycle_metadata_denial_changed_data')
                    with database.connect() as c:
                        cursor=c.execute('SELECT * FROM public.curriculum_releases WHERE id=%s',[target['release']])
                        forged=dict(zip([column.name for column in cursor.description],cursor.fetchone()))
                        forged.update(id=str(uuid4()),release_key='commit_forbidden_'+run,release_number=3,version_label='forbidden-fixture-'+run,
                            predecessor_release_id=target['release'],activated_at=datetime.now(timezone.utc),activated_by=admin['id'])
                        try:
                            with c.transaction():insert_fixture_row(c,'curriculum_releases',**forged)
                        except psycopg.Error as error:require(error.sqlstate=='P0001' and error.diag.message_primary=='curriculum_transition_lifecycle_metadata_forbidden','forged_first_activation_stamp_not_denied')
                        else:raise RuntimeError('forged_first_activation_stamp_inserted')
                    require(protected_hash(database)==before_direct,'forged_activation_stamp_refusal_changed_data')
                    proof['ordinaryRestLifecycleFence']={'activeDatePatchDenied':True,'originalActivationActorPatchDenied':True,'forgedDraftStampInsertDenied':True,'exactGuardErrorObserved':True}
                    check('actual MFA/current-role and service-only boundaries hold; direct status/date/original-activation updates cannot bypass the installed guard')

                    saved={c['studentId']:reversal.saved_work(base,stack,tokens[c['studentId']],c) for c in (first,other)}
                    control_saved=reversal.saved_work(base,stack,tokens[control['studentId']],control)
                    drafts={c['studentId']:history.written(base,stack,tokens[c['studentId']],c,'save',{'taskId':source_task,'expectedRevision':0,'text':work.DRAFT_A}) for c in (first,other)}
                    blocked=service(database,aal2,'preview',common);require_ready(blocked,False);require(blocked['counts']['unfinishedWork']>=4,'ordinary_openwork_omitted')
                    active=work.select_item(work.all_work(base,stack,tokens[first['studentId']]),'session',saved[first['studentId']]['practice'])
                    work.work(base,stack,tokens[first['studentId']],'record_hold',work.hold_payload(active))
                    held=service(database,aal2,'preview',common);require_ready(held,False)
                    service(database,aal2,'commit',commit_payload(common,held),error='curriculum_transition_blocked')
                    for context in (first,other):
                        preflight.finish_practice(base,stack,tokens[context['studentId']],saved[context['studentId']]['practice'])
                        finish_written(base,stack,tokens,context,source_task,drafts[context['studentId']]['work']['revision'])
                    compatibility_scope={'sourceReleaseId':first['release'],'targetReleaseId':target['release'],'unitId':first['unit']}
                    preview=compat.manage(base,stack,aal2,'preview',compatibility_scope)
                    version=compat.manage(base,stack,aal2,'create',{**compatibility_scope,'sourceFingerprint':preview['sourceFingerprint'],'targetFingerprint':preview['targetFingerprint'],
                        'definition':compat.mapping_definition(database,first['release'],target['release']),'reason':compat.FICTIONAL_REASON})['version']
                    decision={'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON}
                    compat.manage(base,stack,aal2,'qualify',decision);compat.manage(base,stack,aal2,'accept',{**decision,'decisionReference':compat.FICTIONAL_REASON})
                    plans=[planned_grant(c,version,saved[c['studentId']]['baseline']) for c in (first,other)];common=scope(first,target,plans)
                    ready=service(database,aal2,'preview',common);require_ready(ready)
                    require(ready['counts']['activeContexts']==2 and ready['counts']['plannedGrants']==2,'two_school_stage_scope_wrong')
                    check('normal original learning/writing completes under R1; observational hold never clears pending work; exact accepted grants cover both schools while separate-programme work remains isolated')

                    custom=assign_custom_task(base,stack,tokens,first);selected=reversal.selection(first);content={'kind':'text','text':work.DRAFT_A}
                    custom_draft=custom_call(base,stack,tokens[first['studentId']],'student-work','save',selected,{'id':custom,'expectedRevision':0,'content':content})
                    require_ready(service(database,aal2,'preview',common),False)
                    custom_submission=custom_call(base,stack,tokens[first['studentId']],'student-work','submit',selected,{'id':custom,'expectedRevision':custom_draft['work']['revision'],'content':content,'requestId':str(uuid4())})['receipt']['id']
                    require_ready(service(database,aal2,'preview',common),False)
                    publish_custom_review(base,stack,tokens,first,custom_submission,'returned')
                    returned=custom_call(base,stack,tokens[first['studentId']],'student-work','open',selected,{'id':custom})['work']
                    require(returned['state']=='returned','normal_custom_return_missing');require_ready(service(database,aal2,'preview',common),False)
                    revised_content={'kind':'text','text':work.DRAFT_CHANGED}
                    revised=custom_call(base,stack,tokens[first['studentId']],'student-work','save',selected,{'id':custom,'expectedRevision':returned['revision'],'content':revised_content})['work']
                    resubmitted=custom_call(base,stack,tokens[first['studentId']],'student-work','submit',selected,{'id':custom,'expectedRevision':revised['revision'],'content':revised_content,'requestId':str(uuid4())})['receipt']['id']
                    publish_custom_review(base,stack,tokens,first,resubmitted,'reviewed');require_ready(service(database,aal2,'preview',common))
                    document=assign_custom_task(base,stack,tokens,first,document=True)
                    proof['leaseOnly']=lease_only_probe(database,aal2,tokens[first['studentId']],first,document,common)
                    custom_call(base,stack,tokens[first['teacherId']],'review','cancel',teaching_context(first),{'deliveryId':document,'requestId':str(uuid4()),'reason':'Cancel unused fictional no-upload fixture.'})
                    require_ready(service(database,aal2,'preview',common))
                    check('actual custom text draft/submitted/returned states and normal pending upload reservation block; normal review/cancellation closes work and no Storage upload or lease wait is performed')

                    ready=service(database,aal2,'preview',common);payload=commit_payload(common,ready)
                    # Busy while an existing writer owns a table/row or only an
                    # advisory; no waits or partial release/grant/receipt state.
                    before_busy=protected_hash(database)
                    def execute(connection):return service_in_transaction(connection,aal2,'commit',payload)
                    proof['busyAdvisory']=bounded_busy_call(database,lambda c:c.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,0))",['governed-mastery-form:'+first['studentId']]),execute,'curriculum_transition_busy')
                    def hold_writer(c):
                        student_claims=compat.claims(tokens[first['studentId']]);c.execute('SET LOCAL ROLE service_role')
                        c.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',[first['studentId'],student_claims['session_id'],'save',json.dumps(reversal.selection(first)),json.dumps({'taskId':writer_task,'expectedRevision':0,'text':work.DRAFT_A})])
                    proof['busyWriter']=bounded_busy_call(database,hold_writer,execute,'curriculum_transition_busy')
                    require(protected_hash(database)==before_busy,'busy_probe_left_partial_data')
                    # A committed config/roster edit invalidates the observed CAS.
                    for kind in ('configuration','roster'):
                        observed=service(database,aal2,'preview',common);old=commit_payload(common,observed)
                        with database.connect() as connection,connection.transaction():
                            if kind=='configuration':connection.execute("UPDATE public.curriculum_release_gate_checks SET status='failed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']])
                            else:connection.execute("UPDATE public.institutional_class_enrollments SET status='ended',valid_to=clock_timestamp() WHERE id=%s",[other['enrollment']])
                        service(database,aal2,'commit',old,error='curriculum_transition_stale')
                        with database.connect() as connection,connection.transaction():
                            if kind=='configuration':connection.execute("UPDATE public.curriculum_release_gate_checks SET status='passed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']])
                            else:connection.execute("UPDATE public.institutional_class_enrollments SET status='active',valid_to=NULL WHERE id=%s",[other['enrollment']])
                    check('existing ordinary writer/advisory locks cause bounded busy refusals; committed configuration and roster changes invalidate stale expected state without partial writes')

                    ready=service(database,aal2,'preview',common);require_ready(ready);payload=commit_payload(common,ready)
                    # Function success alone is insufficient: deferred finalizer
                    # must reject same-transaction changes before outer COMMIT.
                    def target_after(c,phase):
                        if phase=='after':
                            claims=compat.claims(tokens[first['studentId']]);c.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
                                [first['studentId'],claims['session_id'],'save',json.dumps(reversal.selection(target)),json.dumps({'taskId':target_task,'expectedRevision':0,'text':work.DRAFT_A})])
                    proof['finalizerWrite']=failed_outer_commit(database,aal2,payload,target_after,'curriculum_transition_finalizer_state_changed')
                    def expiry(c,phase):
                        if phase=='before':c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '3 seconds' WHERE id=%s",[compat.claims(aal2)['session_id']])
                        else:time.sleep(3.2)
                    # The temporary deadline changes the CAS; obtain it inside
                    # the same controlled transaction before executing.
                    before_expiry=protected_hash(database);returned=False
                    try:
                        with database.connect() as c:
                            c.execute('BEGIN')
                            try:
                                expiry(c,'before');observed=service_in_transaction(c,aal2,'preview',common)
                                service_in_transaction(c,aal2,'commit',commit_payload(common,observed));returned=True;expiry(c,'after');c.execute('COMMIT')
                            finally:c.execute('ROLLBACK')
                    except psycopg.Error as error:require(returned and error.diag.message_primary=='curriculum_transition_forbidden','commit_time_expiry_not_refused')
                    else:raise RuntimeError('expired_actor_outer_commit_succeeded')
                    require(protected_hash(database)==before_expiry,'expiry_refusal_left_partial_data')
                    with database.connect() as c:
                        try:
                            c.execute('BEGIN ISOLATION LEVEL REPEATABLE READ');service_in_transaction(c,aal2,'commit',payload)
                        except psycopg.Error as error:require(error.diag.message_primary=='curriculum_transition_isolation_required','unsafe_isolation_not_refused')
                        else:raise RuntimeError('unsafe_isolation_accepted')
                        finally:c.execute('ROLLBACK')
                    check('outer COMMIT revalidates post-RPC work and natural actor expiry; both roll back the entire operation, and unsafe snapshot isolation is refused')

                    # Executor-first rollback: a real HTTP source writer waits,
                    # then succeeds normally because the release did not change.
                    observed=service(database,aal2,'preview',common);payload=commit_payload(common,observed)
                    writer_body={'action':'save','context':reversal.selection(first),'payload':{'taskId':writer_task,'expectedRevision':0,'text':work.DRAFT_A}}
                    _,writer_saved,proof['executorRollbackRace']=executor_first_race(database,lambda c:service_in_transaction(c,aal2,'commit',payload),
                        lambda:api(base,stack,tokens[first['studentId']],'manage-written-work',writer_body),commit=False,expected_status=200)
                    service(database,aal2,'commit',payload,error='curriculum_transition_stale')
                    finish_written(base,stack,tokens,first,writer_task,writer_saved['work']['revision'])
                    # Executor-first commit: same normal old-context writer must
                    # wait and then freshly reject retirement, without a draft.
                    with database.connect() as c:writer_revision=c.execute('SELECT revision FROM public.written_work WHERE id=%s',[writer_saved['work']['id']]).fetchone()[0]
                    observed=service(database,aal2,'preview',common);require_ready(observed);payload=commit_payload(common,observed)
                    before_learning=unchanged_learning(database,(first['studentId'],other['studentId']));before_preserved=preserved_hash(database)
                    original_headers=activation_headers(database,(first['release'],target['release']))
                    old_read=preflight.snapshot(database,first,target)
                    writer_body['payload']['expectedRevision']=writer_revision
                    committed,_,proof['executorCommitRace']=executor_first_race(database,lambda c:service_in_transaction(c,aal2,'commit',payload),
                        lambda:api(base,stack,tokens[first['studentId']],'manage-written-work',writer_body),commit=True,expected_status=403)
                    require(committed['idempotent'] is False and unchanged_learning(database,before_learning)==before_learning,'atomic_forward_changed_original_learning')
                    require(preserved_hash(database)==before_preserved,'atomic_forward_changed_unapproved_existing_rows')
                    forward_headers=activation_headers(database,(first['release'],target['release']))
                    require(forward_headers[first['release']]==original_headers[first['release']] and forward_headers[target['release']]['activatedAt'] is not None and forward_headers[target['release']]['activatedBy']==admin['id'],'first_activation_header_not_preserved_or_attributed')
                    require(preflight.snapshot(database,first,target)['coverage']['historySha256']==old_read['coverage']['historySha256'],'forward_changed_readonly_history_digest')
                    reversal.assert_claim(database,first['unit'],target['release'])
                    with database.connect() as c:
                        require(c.execute("SELECT count(*) FROM private.baseline_compatibility_mappings WHERE target_release_id=%s AND status='active'",[target['release']]).fetchone()==(2,),'atomic_forward_missing_exact_grants')
                        require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'transition_capability_survived')
                    check('actual HTTP writer waits in both executor schedules; rollback permits original save, commit retires source and creates both exact grants atomically while preserving all other learning/configuration rows')

                    receipt=committed['receipt'];encoded=json.dumps(receipt)
                    require(all(c['studentId'] not in encoded for c in (first,other)) and CANARY not in encoded and 'plannedGrants' not in receipt['scope'],'receipt_contains_learner_plan_or_reason')
                    practice=reversal.launch(base,stack,tokens[first['studentId']],target,'practice')['session']['id'];reversal.answer(base,stack,tokens[first['studentId']],practice)
                    replay=service(database,aal2,'commit',payload);require(replay['idempotent'] is True and replay['receipt']==receipt,'immutable_receipt_replay_changed')
                    drift=service(database,aal2,'preview',common);require(drift['stateSha256']!=observed['stateSha256'],'fresh_preview_did_not_show_target_work_drift')
                    service(database,aal2,'commit',{**payload,'reason':payload['reason']+' changed'},error='curriculum_transition_idempotency_conflict')
                    preflight.finish_practice(base,stack,tokens[first['studentId']],practice)
                    fresh_account,fresh_context=add_fresh_learner(database,fixture,target);tokens[fresh_account['id']]=reversal.signin(stack,fresh_account)
                    fresh_saved=reversal.saved_work(base,stack,tokens[fresh_account['id']],fresh_context);preflight.finish_practice(base,stack,tokens[fresh_account['id']],fresh_saved['practice'])
                    backward=scope(target,first,direction='rollback');back_preview=service(database,aal2,'preview',backward);require_ready(back_preview,False)
                    require('target_prerequisite_unresolved' in back_preview['blockingReasons'],'rollback_inferred_reverse_mapping')
                    service(database,aal2,'commit',commit_payload(backward,back_preview),error='curriculum_transition_blocked')
                    with database.connect() as c,c.transaction():c.execute("UPDATE public.institutional_class_enrollments SET status='ended',valid_to=clock_timestamp() WHERE id=%s",[fresh_context['enrollment']])
                    back_ready=service(database,aal2,'preview',backward);require_ready(back_ready)
                    with database.connect() as c:mapping=str(c.execute("SELECT id FROM private.baseline_compatibility_mappings WHERE student_id=%s AND target_release_id=%s AND status='active'",[first['studentId'],target['release']]).fetchone()[0])
                    old_back=commit_payload(backward,back_ready)
                    compat.manage(base,stack,aal2,'revoke_mapping',{'mappingId':mapping,'reason':compat.FICTIONAL_REASON})
                    service(database,aal2,'commit',old_back,error='curriculum_transition_stale')
                    final_back=service(database,aal2,'preview',backward);require_ready(final_back)
                    before_back=preserved_hash(database);rollback=service(database,aal2,'commit',commit_payload(backward,final_back))
                    require(rollback['idempotent'] is False and preserved_hash(database)==before_back,'rollback_changed_preserved_rows')
                    reversal.assert_claim(database,first['unit'],first['release'])
                    require(activation_headers(database,(first['release'],target['release']))==forward_headers,'rollback_overwrote_original_activation_headers')
                    check('durable receipt replay is immutable despite fresh drift; changed nonce payload conflicts; rollback preserves both populations, refuses active successor-only reverse inference and accepts original-native contexts after the successor-only enrollment ends')

                    # Actual aggregate inventory and normal no-file erasure for
                    # an owned participant. Multi-learner headers stay intact.
                    with database.connect() as c:participations=c.execute('SELECT count(*) FROM private.curriculum_transition_participants WHERE student_id=%s',[other['studentId']]).fetchone()[0]
                    status,privacy=api(base,stack,tokens[other['studentId']],'get-my-privacy',{})
                    require(status==200 and privacy['dataInventory']['curriculumTransitions']['participations']==participations and participations>=2,'participant_privacy_inventory_wrong')
                    headers_before=None
                    with database.connect() as c:headers_before=digest([r[0] for r in c.execute('SELECT to_jsonb(r) FROM private.curriculum_transition_receipts r ORDER BY id')])
                    owned=work.erasure.owned_ids(database,other['studentId'])
                    with database.connect() as c:
                        owned.update(str(r[0]) for r in c.execute('SELECT sub.id FROM public.written_submissions sub JOIN public.written_work w ON w.id=sub.work_id WHERE w.student_id=%s',[other['studentId']]))
                    retained=work.erasure.retained_rows(work.application_rows(database),owned)
                    status,requested=api(base,stack,tokens[other['studentId']],'manage-my-privacy',{'action':'request_deletion'});require(status==200,'participant_deletion_request_failed')
                    request_id=requested['request']['id'];status,_=api(base,stack,aal2,'manage-admin-account',{'action':'approve_deletion','requestId':request_id});require(status==200,'participant_deletion_approval_failed')
                    executor={'action':'execute_deletion','requestId':request_id,'executionProtocol':'teacher-task-privacy-v1'}
                    status,erased=api(base,stack,aal2,'manage-admin-account',executor)
                    require(status==200 and erased.get('completed') is True and erased['erasedInventory']['transition_participations']==participations,'participant_erasure_failed')
                    with database.connect() as c:
                        require(c.execute('SELECT count(*) FROM private.curriculum_transition_participants WHERE student_id=%s',[other['studentId']]).fetchone()==(0,),'participant_reference_survived')
                        require(c.execute('SELECT count(*) FROM auth.users WHERE id=%s',[other['studentId']]).fetchone()==(0,),'participant_auth_survived')
                        require(digest([r[0] for r in c.execute('SELECT to_jsonb(r) FROM private.curriculum_transition_receipts r ORDER BY id')])==headers_before,'multi_learner_receipt_header_rewritten')
                    work.erasure.check_retention(retained,work.application_rows(database))
                    proof['participantErasure']={'normalMfaApprovedNoFileProtocol':True,'aggregateParticipationsErased':participations,'headersRetainedUnchanged':True,'unrelatedRowsRetained':True,'newUploads':0,'naturalFileLeaseWaitRepeated':False}
                    check('actual own privacy inventory and normal MFA-approved no-file erasure remove participant references/Auth while preserving immutable multi-learner receipt headers and unrelated data')
                    # Current live actor is required even to replay a prior
                    # successful request: a revoked actual session cannot act.
                    for actor,token in tokens.items():
                        if actor==other['studentId']:continue
                        status,_=request(stack['auth'],'POST','/logout?scope=global',token=token);require(status in (200,204),'local_logout_failed')
                    service(database,aal2,'commit',payload,error='curriculum_transition_forbidden')
                    proof['evidence']={'forwardReceipt':receipt,'rollbackReceipt':rollback['receipt'],'replayReceiptUnchanged':True,
                        'originalRowsPreservedByForwardAndRollback':True,'originalActivationHeadersPreserved':True,'normalTwoSchoolBaselines':2,'normalSuccessorOnlyBaseline':1,
                        'separateProgrammeOpenWorkControl':True,'serviceSqlIdentityBoundary':'Actual provider tokens supply verified actor/session/AAL; future trusted server adapter is not implemented.',
                        'fixtureInitialActivationBeforeFence':True,'postFenceDirectStatusBypassUsed':False}
                with database.connect() as c,c.transaction():
                    require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(c))==catalogue_hash,'candidate_catalogue_changed')
                    require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'transition_capability_not_cleaned')
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'owned_container_survived')
            result=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True);require(result.returncode==1 and not result.stdout.strip(),'owned_network_survived')
        require(not scratch.exists(),'temporary_bundle_survived');require(proof['runnerSources']==hashes(),'source_changed_during_run')
        require(all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in proof['functionSources']['inputs'].items()),'edge_source_changed_during_run')
        proof['ownedCleanupVerified']=True;proof['runnerAndCandidateUnchangedDuringExecution']=True;proof['passed']=True
        check('all actual Auth sessions and owned services/containers/network/bundles cleaned; source and catalogue fingerprints remain unchanged')
    except Exception as error:
        proof['failureType']=type(error).__name__; (private/'failure.txt').write_text(traceback.format_exc());print('FAIL local curriculum commit guard; private diagnosis retained',flush=True)
    finally:proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__=='__main__':main()
