#!/usr/bin/env python3
"""Qualify scoped optimistic previews on a newly owned local provider only.

No DSN, hosted target, credentials or existing container is accepted. The exact
old SQL fixture is pinned, and upgrade qualification accepts function-only DDL
changes. Existing capacity/API/UI runners and historical receipts stay intact.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import statistics
import subprocess
import sys
import tempfile
import time
import traceback
from uuid import uuid4

import psycopg
from psycopg.types.json import Jsonb
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt, GrantStmt
from pglast.enums import ObjectType
from pglast.stream import RawStream

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests/fixtures')]

def module(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

api=module('scoped_preview_api_helpers','tests/curriculum-transition-api-integration.py')
capacity=module('scoped_preview_capacity_helpers','tests/curriculum-transition-capacity.py')
core,require,digest=api.core,api.require,api.digest
work,history,compat,reversal=core.work,core.history,core.compat,core.reversal
from curriculum_capacity_seed import expand_unrelated

OLD_SQL='tests/fixtures/curriculum-transition-v1.sql'
OLD_SHA='cd388a6b1b5ff4e501f4235733cef6819f8f681ca14cd0aee09c4d39d5519b94'
PREVIEW_SQL='supabase/proposals/curriculum-transition/preview.sql'
FILES=tuple(dict.fromkeys((*api.FILES,OLD_SQL,PREVIEW_SQL,
    'tests/curriculum-transition-preview-integration.py','tests/curriculum-transition-capacity.py',
    'tests/fixtures/curriculum_capacity_seed.py','tests/fixtures/curriculum_capacity_payload.py')))
HTTP_ATTEMPTS=[]

def hashes():return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in FILES}
def ms(start):return round((time.perf_counter()-start)*1000,3)
def summary(values):return {'n':len(values),'minMs':min(values),'medianMs':statistics.median(values),'maxMs':max(values),'samplesMs':values,'percentileGuarantee':False}

def settle(database,actor,payload,before):
    """Bound an uncertain mutation outcome before owned-resource cleanup."""
    deadline=time.monotonic()+5;last=None
    while time.monotonic()<deadline:
        with database.connect() as c:
            receipt=c.execute('SELECT id::text FROM private.curriculum_transition_receipts WHERE actor_id=%s AND request_id=%s',
                [actor,payload['requestId']]).fetchone()
            active=c.execute("SELECT count(*) FROM pg_stat_activity WHERE usename='authenticator' AND state='active'").fetchone()[0]
            statuses=c.execute('SELECT id::text,status FROM public.curriculum_releases WHERE id=ANY(%s::uuid[]) ORDER BY id',
                [[payload['fromReleaseId'],payload['toReleaseId']]]).fetchall()
        last={'receiptPresent':receipt is not None,'activePostgrestBackends':active,'releaseStatuses':[status for _,status in statuses]}
        if receipt:return {**last,'classification':'durable','scope':'Receipt and release-state readback; no automatic retry.'}
        if not active and core.protected_hash(database)==before:
            return {**last,'classification':'rolled_back','protectedStateUnchanged':True}
        time.sleep(.1)
    return {**(last or {}),'classification':'unknown','boundedSettlementSeconds':5,'automaticRetry':False}

def call(base,stack,token,action,payload,*,database=None,expected=200,error=None):
    attempt={'action':action,'outcome':'started'};HTTP_ATTEMPTS.append(attempt)
    before=core.protected_hash(database) if action=='commit' and database else None
    started=time.perf_counter()
    try:status,value=api.call(base,stack,token,action,payload)
    except Exception as failed:
        attempt.update(outcome='transport_or_decode_error',exceptionType=type(failed).__name__,wallMs=ms(started))
        if action=='commit' and database:attempt['settlement']=settle(database,compat.claims(token)['sub'],payload,before)
        raise
    elapsed=ms(started);attempt.update(outcome='response',status=status,wallMs=elapsed)
    if status>=500 and value.get('error') not in ('curriculum_transition_busy',) and action=='commit' and database:
        attempt['settlement']=settle(database,compat.claims(token)['sub'],payload,before)
    require(status==expected,'scoped_preview_unexpected_status:'+action+':'+str(status)+':'+str(value.get('error')))
    if error:require(value=={'error':error},'scoped_preview_unexpected_public_error')
    else:require(value.get('version')==core.VERSION and value.get('action')==action,'scoped_preview_contract_invalid')
    return value,elapsed

def ready(base,stack,token,common):
    value,elapsed=call(base,stack,token,'preview',common)
    core.require_ready(value);return value,elapsed

def accepted_version(database,base,stack,token,first,target):
    scope={'sourceReleaseId':first['release'],'targetReleaseId':target['release'],'unitId':first['unit']}
    observed=compat.manage(base,stack,token,'preview',scope)
    version=compat.manage(base,stack,token,'create',{**scope,'sourceFingerprint':observed['sourceFingerprint'],
        'targetFingerprint':observed['targetFingerprint'],'definition':compat.mapping_definition(database,first['release'],target['release']),
        'reason':compat.FICTIONAL_REASON})['version']
    decision={'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON}
    compat.manage(base,stack,token,'qualify',decision);compat.manage(base,stack,token,'accept',{**decision,'decisionReference':compat.FICTIONAL_REASON})
    return version

def durable_pair(database,base,stack,token,first,target,common):
    observed,_=ready(base,stack,token,common);payload=core.commit_payload(common,observed)
    with database.connect() as c:
        students=[str(row[0]) for row in c.execute('SELECT DISTINCT student_id FROM public.learning_sessions WHERE subject_program_id=%s',[first['programme']])]
    original=core.unchanged_learning(database,students)
    result,elapsed=call(base,stack,token,'commit',payload,database=database)
    require(result['idempotent'] is False,'scoped_forward_replayed')
    require(core.unchanged_learning(database,students)==original,'scoped_forward_rewrote_original_rows')
    back=core.scope(target,first,(),direction='rollback');observed,_=ready(base,stack,token,back)
    reversed_result,reverse_ms=call(base,stack,token,'commit',core.commit_payload(back,observed),database=database)
    require(reversed_result['idempotent'] is False,'scoped_reverse_replayed')
    require(core.unchanged_learning(database,students)==original,'scoped_reverse_rewrote_original_rows')
    with database.connect() as c:
        require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s',[first['release']]).fetchone()==('pilot',),'scoped_reverse_not_durable')
    return payload,result,{'forwardHttpMs':elapsed,'reverseHttpMs':reverse_ms,'receiptsReadBackDurable':True,'originalRowsUnchanged':True}

def function_upgrade(database):
    old=(ROOT/OLD_SQL).read_text();new=(ROOT/core.TRANSITION_SQL).read_text()
    def function_statement(stmt):return isinstance(stmt,CreateFunctionStmt) or isinstance(stmt,GrantStmt) and stmt.objtype==ObjectType.OBJECT_FUNCTION
    old_ast=parse_sql(old);new_ast=parse_sql(new)
    require([RawStream()(r.stmt) for r in old_ast if not function_statement(r.stmt)]==
        [RawStream()(r.stmt) for r in new_ast if not function_statement(r.stmt)],'scoped_upgrade_non_function_ddl_changed')
    before=core.protected_hash(database);count=0;raw=new.encode()
    with database.connect() as c,c.transaction():
        for node in new_ast:
            if function_statement(node.stmt):
                if isinstance(node.stmt,CreateFunctionStmt):require(node.stmt.replace is True,'scoped_upgrade_not_replace')
                start=node.stmt_location;end=start+node.stmt_len if node.stmt_len else len(raw)
                c.execute(raw[start:end].decode()+';');count+=1
        c.execute("NOTIFY pgrst,'reload schema'")
    require(core.protected_hash(database)==before,'scoped_function_upgrade_wrote_application_rows')
    return {'oldSqlSha256':OLD_SHA,'newSqlSha256':hashlib.sha256(raw).hexdigest(),
        'nonFunctionDdlIdentical':True,'functionStatementsApplied':count,'applicationRowsUnchanged':True}

def held_writer_preview(database,base,stack,admin,student,common,context,task,state):
    before=core.protected_hash(database)
    with database.connect() as c:
        c.execute('BEGIN')
        try:
            c.execute("SET LOCAL statement_timeout='10s'");c.execute('SET LOCAL ROLE service_role')
            capacity.writer_sql(c,student,context,task,state['revision'],'Synthetic held unrelated work.')
            observed,elapsed=ready(base,stack,admin,common)
            call(base,stack,admin,'commit',core.commit_payload(common,observed),database=database,
                expected=503,error='curriculum_transition_busy')
        finally:c.execute('ROLLBACK')
    require(core.protected_hash(database)==before,'held_writer_preview_or_busy_commit_changed_data')
    return {'actualUnrelatedNormalWriterHeld':True,'previewHttpStatus':200,'previewHttpMs':elapsed,
        'commitStillBusy503':True,'protectedStateUnchanged':True,'scope':'Other programme, same person as one scoped learner.'}

def readonly_hold_proof(database,base,stack,admin,student,common,context,task,state):
    with database.connect() as holder,database.connect() as reader:
        holder.execute('BEGIN READ ONLY');holder.execute("SET LOCAL statement_timeout='10s'")
        try:
            observed=core.service_in_transaction(holder,admin,'preview',common);core.require_ready(observed)
            advisory=holder.execute("SELECT count(*) FROM pg_locks WHERE pid=pg_backend_pid() AND locktype='advisory'").fetchone()[0]
            fences=holder.execute('''SELECT n.nspname,c.relname,l.mode FROM pg_locks l
                JOIN pg_class c ON c.oid=l.relation JOIN pg_namespace n ON n.oid=c.relnamespace
                WHERE l.pid=pg_backend_pid() AND n.nspname IN ('auth','public','private') AND l.mode<>'AccessShareLock' ''').fetchall()
            require(advisory==0 and not fences,'optimistic_preview_retained_fence_or_row_mark')
            def write():
                return history.written(base,stack,student,context,'save',{'taskId':task,
                    'expectedRevision':state['revision'],'text':'Synthetic unrelated save while preview transaction stays open.'})
            def row_lock():
                at=time.perf_counter();reader.execute('BEGIN');reader.execute("SET LOCAL lock_timeout='2s'")
                try:
                    require(reader.execute('SELECT id FROM public.profiles WHERE id=%s FOR UPDATE',[compat.claims(admin)['sub']]).fetchone() is not None,'actor_profile_missing')
                    return ms(at)
                finally:reader.execute('ROLLBACK')
            with ThreadPoolExecutor(max_workers=2) as pool:
                write_future=pool.submit(write);read_future=pool.submit(row_lock)
                written=write_future.result(timeout=10);row_ms=read_future.result(timeout=5)
            state['revision']=written['work']['revision']
            again=core.service_in_transaction(holder,admin,'preview',common)
            require(again['stateSha256']==observed['stateSha256'],'unrelated_save_changed_scoped_confirmation')
            require(holder.execute('SELECT current_setting(\'transaction_read_only\')').fetchone()==('on',),'preview_proof_not_readonly')
            return {'readOnlyTransactionAccepted':True,'advisoryKeys':advisory,'nonAccessShareApplicationRelationLocks':len(fences),
                'normalUnrelatedWriterCompletedBeforePreviewTransactionEnded':True,
                'actorProfileForUpdateCompletedBeforePreviewTransactionEnded':True,'rowLockReadMs':row_ms,
                'scopedTokenUnchangedAfterOtherProgrammeSave':True,
                'scope':'Deliberately held-open post-RPC read-only transaction; functional lock proof, not natural latency.'}
        finally:holder.execute('ROLLBACK')

def refuse_changed(database,base,stack,token,common,payload):
    current,_=call(base,stack,token,'preview',common)
    require(current['stateSha256']!=payload['expectedStateSha256'],'relevant_mutation_not_bound_to_scoped_token')
    before=core.protected_hash(database)
    call(base,stack,token,'commit',payload,database=database,expected=409,error='curriculum_transition_stale')
    require(core.protected_hash(database)==before,'stale_relevant_commit_wrote_data')
    return current

def transactional_change(database,base,stack,token,common,mutate,*,allow_blocked_baseline=False):
    observed,_=call(base,stack,token,'preview',common)
    if not allow_blocked_baseline:core.require_ready(observed)
    payload=core.commit_payload(common,observed)
    before=core.protected_hash(database);changed=False
    try:
        with database.connect() as c:
            c.execute('BEGIN')
            try:
                c.execute("SET LOCAL statement_timeout='15s'");c.execute('SET LOCAL ROLE service_role');mutate(c)
                now=core.service_in_transaction(c,token,'preview',common)
                require(now['stateSha256']!=observed['stateSha256'],'transactional_scoped_change_not_bound')
                changed=True;core.service_in_transaction(c,token,'commit',payload)
            finally:c.execute('ROLLBACK')
    except psycopg.Error as error:
        require(changed and error.diag.message_primary=='curriculum_transition_stale','transactional_change_refusal_mismatch')
    else:raise RuntimeError('transactional_relevant_change_committed')
    require(core.protected_hash(database)==before,'transactional_fixture_change_not_rolled_back')
    return {'normalServiceMutationObservedInSameTransaction':True,'initialPreviewReady':observed['ready'],
        'oldTokenStale':True,'entireFixtureTransactionRolledBack':True,'protectedStateUnchanged':True}

def observation_binding(database,base,stack,token,common):
    """Disclosed read-only observer fault seam; never used for a commit."""
    with database.connect() as c,c.transaction():
        original=c.execute("SELECT pg_get_functiondef('private.curriculum_transition_observe(jsonb)'::regprocedure)").fetchone()[0]
        catalogue_before=core.comparison.baseline.digest(core.capture(c))
    before=core.protected_hash(database);changed=None
    clone=original.replace('private.curriculum_transition_observe(',
        'private.curriculum_transition_observe_fixture_original(',1)
    try:
        with database.connect() as c,c.transaction():
            c.execute(clone)
            c.execute('''REVOKE ALL ON FUNCTION private.curriculum_transition_observe_fixture_original(jsonb)
                FROM PUBLIC,anon,authenticated,service_role''')
            c.execute('''CREATE OR REPLACE FUNCTION private.curriculum_transition_observe(p_operation jsonb)
                RETURNS jsonb LANGUAGE sql VOLATILE SET search_path='' AS $fixture$
                WITH observed AS MATERIALIZED(SELECT private.curriculum_transition_observe_fixture_original(p_operation) value)
                SELECT jsonb_set(value,'{counts,activeContexts}',to_jsonb((value#>>'{counts,activeContexts}')::integer+1)) FROM observed;
                $fixture$''')
        changed,_=ready(base,stack,token,common)
    finally:
        with database.connect() as c,c.transaction():
            c.execute(original)
            c.execute('DROP FUNCTION IF EXISTS private.curriculum_transition_observe_fixture_original(jsonb)')
        with database.connect() as c,c.transaction():
            require(core.comparison.baseline.digest(core.capture(c))==catalogue_before,'observer_fault_catalogue_not_restored')
    require(core.protected_hash(database)==before,'read_only_observer_fault_changed_application_rows')
    actual,_=ready(base,stack,token,common)
    require(changed['counts']['activeContexts']==actual['counts']['activeContexts']+1,'observer_fault_not_observed')
    require(changed['stateSha256']!=actual['stateSha256'],'observation_not_bound_into_token')
    before=core.protected_hash(database)
    call(base,stack,token,'commit',core.commit_payload(common,changed),database=database,
        expected=409,error='curriculum_transition_stale')
    require(core.protected_hash(database)==before,'observation_fault_confirmation_wrote_data')
    return {'explicitFaultInjection':'Temporary read-only observer wrapper altered only reviewed active-context count; source facts and application rows stayed unchanged.',
        'actualHttpPreviewCapturedChangedSummary':True,'originalFunctionAndCatalogueRestoredBeforeCommit':True,
        'actualCommitStale409':True,'protectedStateUnchanged':True,'naturalMvccRaceClaimed':False}

def relational_orphan_semantics(database):
    """Typed relational edge cases only, without bypassing native constraints."""
    with database.connect() as c,c.transaction():
        c.execute('SET LOCAL TRANSACTION READ ONLY')
        value=c.execute('''WITH parents(id) AS (VALUES
            ('00000000-0000-4000-8000-000000000001'::uuid),
            ('00000000-0000-4000-8000-000000000002'::uuid)),
          attempts(id,learning_session_id) AS (VALUES
            ('null_fk',NULL::uuid),
            ('missing_parent','00000000-0000-4000-8000-000000000099'::uuid),
            ('existing_parent','00000000-0000-4000-8000-000000000001'::uuid))
          SELECT jsonb_build_object(
            'parentsNonNullUnique',(SELECT count(*)=count(id) AND count(*)=count(DISTINCT id) FROM parents),
            'oldIds',ARRAY(SELECT a.id FROM attempts a WHERE a.learning_session_id IS NULL
              OR NOT EXISTS(SELECT 1 FROM parents p WHERE p.id=a.learning_session_id) ORDER BY a.id),
            'newIds',ARRAY(SELECT a.id FROM attempts a LEFT JOIN parents p ON p.id=a.learning_session_id
              WHERE p.id IS NULL ORDER BY a.id))''').fetchone()[0]
    expected=['missing_parent','null_fk']
    require(value['parentsNonNullUnique'] is True and value['oldIds']==expected and value['newIds']==expected,
        'relational_orphan_null_or_missing_parent_semantics_changed')
    return {'postgresReadOnlyValuesQuery':True,'uuidParentIdsNonNullAndUnique':True,
        'cases':['null foreign key','nonnull missing parent','existing parent'],
        'oldAndNewMatchIndependentExpectedSet':True,'applicationDataWrites':False,
        'scope':'Relational NULL/missing-parent predicate equivalence only; not a native legacy-orphan fixture or full unbound-provenance business qualification.'}

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--tier',choices=('baseline','elevated'),required=True)
    parser.add_argument('--evidence-dir',type=Path,required=True);args=parser.parse_args()
    require(hashlib.sha256((ROOT/OLD_SQL).read_bytes()).hexdigest()==OLD_SHA,'prior_transition_fixture_hash_mismatch')
    os.umask(0o077);output=args.evidence_dir.resolve();output.mkdir(parents=True,exist_ok=False)
    private=output/'private-diagnostics';private.mkdir();run=secrets.token_hex(12)
    source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    proof={'schemaVersion':1,'runId':run,'sourceCommit':source,'tier':args.tier,'passed':False,
        'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'httpAttempts':HTTP_ATTEMPTS,'checks':[],
        'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,'productionQaDispatched':False,
        'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
        'scope':'Actual owned PostgreSQL/Auth/MFA/Edge only. Optimistic preview is advisory; commit retains the global fence and deferred global preservation. No production SLO or classroom concurrency acceptance.'}
    def check(name):proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
    try:
        plan=core.load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-scoped-preview-') as temporary:
            scratch=Path(temporary);bundle=scratch/'functions'
            subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions=json.loads((bundle/'source-manifest.json').read_text());proof['functionSources']={'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
            with core.owned_database(plan,private,staging_gateway=True) as database:
                stack=database.stack;proof['forwardUpdates']=database.apply(plan);proof['machine']=capacity.machine(database)
                proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE}
                with database.connect() as c,c.transaction():
                    for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
                    c.execute("NOTIFY pgrst,'reload schema'")
                fixture=core.seed_roles(database,assessment_files=True);setup=core.seed_revision_contexts(database,fixture)
                first,other=setup['contexts'];control=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
                admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
                content_admin=compat.create_admin(database);content_admin['school']=None;fixture['accounts'].append(content_admin)
                b_task=work.seed_task(database,control,admin['id'],'scoped_b_'+run,baseline=False)
                a_task=work.seed_task(database,first,admin['id'],'scoped_a_'+run,baseline=False)
                target_task=work.seed_task(database,target,admin['id'],'scoped_target_'+run,baseline=False)
                with database.connect() as c,c.transaction():
                    c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
                    c.execute((ROOT/(OLD_SQL if args.tier=='baseline' else core.TRANSITION_SQL)).read_text())
                    c.execute((ROOT/core.ERASURE_SQL).read_text());c.execute("NOTIFY pgrst,'reload schema'")
                with core.service_runtime(database,bundle,run,source,private) as base:
                    tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']};aal1=tokens[admin['id']]
                    token=compat.elevate_mfa(database,admin,aal1);tokens[admin['id']]=token
                    content2=compat.elevate_mfa(database,content_admin,tokens[content_admin['id']]);tokens[content_admin['id']]=content2
                    saved={c['studentId']:reversal.saved_work(base,stack,tokens[c['studentId']],c) for c in (first,other)}
                    for c in (first,other):core.preflight.finish_practice(base,stack,tokens[c['studentId']],saved[c['studentId']]['practice'])
                    control_saved=reversal.saved_work(base,stack,tokens[control['studentId']],control)
                    core.preflight.finish_practice(base,stack,tokens[control['studentId']],control_saved['practice'])
                    version=accepted_version(database,base,stack,token,first,target)
                    plans=[core.planned_grant(c,version,saved[c['studentId']]['baseline']) for c in (first,other)]
                    synthetic=[]
                    if args.tier=='elevated':
                        volume=expand_unrelated(database,fixture,control,600,20,1000);synthetic=volume.pop('syntheticAuthSessionIds');proof['volume']=volume
                    with database.connect() as c:c.execute('ANALYZE')
                    old_payload,old_result,warmup=durable_pair(database,base,stack,token,first,target,core.scope(first,target,plans))
                    common=core.scope(first,target)
                    if args.tier=='baseline':
                        pending,_=ready(base,stack,token,common);pending_payload=core.commit_payload(common,pending)
                        proof['upgrade']=function_upgrade(database)
                        fresh,_=ready(base,stack,token,common)
                        require(fresh['stateSha256']!=pending['stateSha256'],'v1_and_scoped_tokens_not_separated')
                        before=core.protected_hash(database)
                        call(base,stack,token,'commit',pending_payload,database=database,expected=409,error='curriculum_transition_stale')
                        require(core.protected_hash(database)==before,'old_pending_v1_token_changed_data')
                        replay,_=call(base,stack,token,'commit',old_payload,database=database)
                        require(replay['idempotent'] is True and replay['receipt']==old_result['receipt'],'committed_v1_receipt_compatibility_lost')
                        proof['upgrade'].update(oldPendingTokenRejectedWithoutDataChange=True,actualCommittedV1ReceiptReplayedExactly=True)
                        check('function-only upgrade preserves rows and actual committed v1 receipt replay, while an unchanged pending v1 token is stale')
                    proof['warmup']=warmup
                    with database.connect() as c,c.transaction():catalogue_hash=core.comparison.baseline.digest(core.capture(c))
                    proof['candidateCatalogueSha256']=catalogue_hash
                    samples=[]
                    for _ in range(5):observed,elapsed=ready(base,stack,token,common);samples.append(elapsed)
                    proof['previewHttp']=summary(samples);proof['dataset']=capacity.metrics(database)
                    proof['oldComparisonReceipt']='docs/evidence/sprint-18-curriculum-transition-capacity-'+args.tier+'-20261210.json'
                    previous_path=ROOT/proof['oldComparisonReceipt'];previous=json.loads(previous_path.read_text())
                    require(previous.get('passed') is True and previous['runnerSources'][core.TRANSITION_SQL]==OLD_SHA,'old_capacity_reference_not_qualified')
                    proof['oldComparison']={'receiptSha256':hashlib.sha256(previous_path.read_bytes()).hexdigest(),
                        'oldPreviewHttp':previous['measurement']['warmPreviewHttp'],
                        'scope':'Descriptive same unrelated-history tier, not a simultaneous hardware trial or SLA. This regression fixture also has two small scoped writing-task definitions.'}
                    check('five actual scoped preview HTTP observations recorded against the fixed old-capacity comparison tier')
                    state={'revision':0}
                    proof['heldWriter']=held_writer_preview(database,base,stack,token,tokens[control['studentId']],common,control,b_task,state)
                    proof['readOnlyHold']=readonly_hold_proof(database,base,stack,token,tokens[control['studentId']],common,control,b_task,state)
                    check('preview succeeds under an existing other-programme writer and retains no row/global/advisory fence in a held READ ONLY transaction; other work progresses')
                    if args.tier=='baseline':
                        proof['orphanRelationalEdges']=relational_orphan_semantics(database)
                        check('read-only PostgreSQL UUID-parent edge cases preserve NULL/missing/existing-parent orphan semantics without native data or trigger bypass')
                        call(base,stack,aal1,'preview',common,expected=403,error='curriculum_transition_mfa_required')
                        call(base,stack,tokens[first['studentId']],'preview',common,expected=403,error='curriculum_transition_forbidden')
                        core.service(database,aal1,'preview',common,error='curriculum_transition_mfa_required')
                        core.service(database,tokens[first['studentId']],'preview',common,error='curriculum_transition_forbidden')
                        ready(base,stack,content2,common)
                        unknown={**common,'fromReleaseId':str(uuid4()),'toReleaseId':str(uuid4())}
                        blocked,_=call(base,stack,token,'preview',unknown);require(blocked['ready'] is False and re.fullmatch('[0-9a-f]{64}',blocked['stateSha256']),'empty_scope_preview_invalid')
                        before=core.protected_hash(database)
                        call(base,stack,token,'commit',core.commit_payload(unknown,blocked),database=database,expected=409,error='curriculum_transition_blocked')
                        require(core.protected_hash(database)==before,'blocked_unknown_scope_mutated_data')
                        proof['emptyScope']={'preview200':True,'blocked':True,'validSha256':True,'commit409WithoutDml':True}
                        # Actual role/session denial after provider-verified JWT.
                        session=compat.claims(token)['session_id']
                        with database.connect() as c,c.transaction():
                            expiry=c.execute('SELECT not_after FROM auth.sessions WHERE id=%s',[session]).fetchone()[0]
                            c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id=%s",[session])
                        status,value=api.call(base,stack,token,'preview',common);require(status in (401,403),'expired_preview_actor_authorized')
                        core.service(database,token,'preview',common,error='curriculum_transition_forbidden')
                        with database.connect() as c,c.transaction():c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s',[expiry,session])
                        check('actual MFA, live-session and role authority remain required; valid nonexistent release references yield a bounded blocked preview and no-DML commit refusal')
                        proof['observationBinding']=observation_binding(database,base,stack,token,common)
                        check('a changed read-only reviewed summary is bound to the token; after exact function restoration the real commit refuses it without DML')
                        mutations={}
                        observed,_=ready(base,stack,token,common);old=core.commit_payload(common,observed)
                        with database.connect() as c,c.transaction():
                            original_gate=c.execute("SELECT status,checked_at FROM public.curriculum_release_gate_checks WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']]).fetchone()
                            c.execute("UPDATE public.curriculum_release_gate_checks SET status='failed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[target['release']])
                        refuse_changed(database,base,stack,token,common,old)
                        with database.connect() as c,c.transaction():c.execute("UPDATE public.curriculum_release_gate_checks SET status=%s,checked_at=%s WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'",[*original_gate,target['release']])
                        mutations['committedTargetGateChangeStale']=True
                        observed,_=ready(base,stack,token,common);old=core.commit_payload(common,observed)
                        account,new_context=core.add_fresh_learner(database,fixture,first);tokens[account['id']]=reversal.signin(stack,account)
                        changed=refuse_changed(database,base,stack,token,common,old);require(changed['counts']['activeContexts']==3,'new_roster_phantom_missing')
                        with database.connect() as c,c.transaction():c.execute("UPDATE public.institutional_class_enrollments SET status='ended',valid_to=clock_timestamp() WHERE id=%s",[new_context['enrollment']])
                        mutations['committedNewEnrollmentPhantomStale']=True
                        def revoke(c):
                            claims=compat.claims(token)
                            c.execute('SELECT public.service_baseline_compatibility(%s,%s,%s,%s,%s::jsonb)',
                                [claims['sub'],claims['session_id'],claims['aal'],'revoke_version',Jsonb({'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON})]).fetchone()
                        mutations['acceptedVersionRevocation']=transactional_change(database,base,stack,token,common,revoke)
                        observed,_=ready(base,stack,token,common);old=core.commit_payload(common,observed)
                        draft=history.written(base,stack,tokens[first['studentId']],first,'save',{'taskId':a_task,'expectedRevision':0,'text':work.DRAFT_A})
                        changed=refuse_changed(database,base,stack,token,common,old);require(changed['ready'] is False,'new_unfinished_work_not_blocking')
                        core.finish_written(base,stack,tokens,first,a_task,draft['work']['revision'])
                        mutations['committedNewUnfinishedWorkStale']=True
                        delivery=core.assign_custom_task(base,stack,tokens,first,document=True)
                        def reserve(c):
                            claims=compat.claims(tokens[first['studentId']])
                            c.execute('SELECT public.service_teacher_task_student_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
                                [claims['sub'],claims['session_id'],'reserve_file',Jsonb(reversal.selection(first)),
                                 Jsonb({'id':delivery,'requestId':str(uuid4()),'sha256':'a'*64,'bytes':40,'format':'pdf'})]).fetchone()
                        mutations['newPendingUploadLease']=transactional_change(database,base,stack,token,common,reserve,allow_blocked_baseline=True)
                        mutations['newPendingUploadLease']['scope']='Lease phantom added to an already-blocked pending delivery; no upload or natural lease wait. Independent original lease barrier evidence is reused.'
                        core.custom_call(base,stack,tokens[first['teacherId']],'review','cancel',core.teaching_context(first),
                            {'deliveryId':delivery,'requestId':str(uuid4()),'reason':'Cancel unused synthetic no-upload fixture.'})
                        proof['relevantChanges']=mutations
                        check('committed scoped gate/roster/unfinished-work changes and transactional accepted-version/lease phantoms invalidate old tokens without transition DML')
                        observed,_=ready(base,stack,token,common)
                        def after(c,phase):
                            if phase=='after':
                                claims=compat.claims(tokens[first['studentId']])
                                c.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
                                    [claims['sub'],claims['session_id'],'save',Jsonb(reversal.selection(target)),Jsonb({'taskId':target_task,'expectedRevision':0,'text':work.DRAFT_A})]).fetchone()
                        proof['deferredFinalizer']=core.failed_outer_commit(database,token,core.commit_payload(common,observed),after,'curriculum_transition_finalizer_state_changed')
                        check('same-transaction post-RPC target work still makes the original deferred global finalizer roll back the entire mutation')
                    observed,_=ready(base,stack,token,common);payload=core.commit_payload(common,observed)
                    capacity.writer_http(base,stack,tokens[control['studentId']],control,b_task,state,'Synthetic committed B save after scoped preview.')
                    again,_=ready(base,stack,token,common);require(again['stateSha256']==observed['stateSha256'],'committed_other_programme_save_staled_scoped_token')
                    with database.connect() as c:b_before=c.execute('SELECT to_jsonb(w)::text FROM public.written_work w WHERE task_version_id=%s AND student_id=%s',[b_task,control['studentId']]).fetchone()
                    original=core.unchanged_learning(database,(first['studentId'],other['studentId']))
                    result,commit_ms=call(base,stack,token,'commit',payload,database=database);require(result['idempotent'] is False,'new_scoped_forward_replayed')
                    replay,_=call(base,stack,token,'commit',payload,database=database);require(replay['idempotent'] is True and replay['receipt']==result['receipt'],'scoped_receipt_replay_changed')
                    with database.connect() as c:b_after=c.execute('SELECT to_jsonb(w)::text FROM public.written_work w WHERE task_version_id=%s AND student_id=%s',[b_task,control['studentId']]).fetchone()
                    require(b_before==b_after and core.unchanged_learning(database,(first['studentId'],other['studentId']))==original,'scoped_commit_rewound_latest_other_work_or_originals')
                    back=core.scope(target,first,(),direction='rollback');reverse_observed,_=ready(base,stack,token,back)
                    reversed_result,reverse_ms=call(base,stack,token,'commit',core.commit_payload(back,reverse_observed),database=database)
                    require(reversed_result['idempotent'] is False,'scoped_reverse_replayed')
                    require(core.unchanged_learning(database,(first['studentId'],other['studentId']))==original,'scoped_reverse_rewrote_latest_history')
                    proof['durableAfterUnrelatedSave']={'forwardReceipt':result['receipt'],'reverseReceipt':reversed_result['receipt'],
                        'forwardHttpMs':commit_ms,'reverseHttpMs':reverse_ms,'scopedTokenUnchanged':True,
                        'latestBWorkPreserved':True,'originalRowsPreserved':True,'exactReplayOriginalReceipt':True}
                    check('a committed other-programme save between preview and apply is accepted while latest B work, original results, durable forward/reverse and exact receipt replay remain intact')
                    for token_value in tokens.values():
                        status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=token_value);require(status in (200,204),'scoped_preview_logout_failed')
                    with database.connect() as c,c.transaction():c.execute('DELETE FROM auth.sessions WHERE id=ANY(%s::uuid[])',[synthetic])
                with database.connect() as c,c.transaction():
                    require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'scoped_preview_sessions_left_open')
                    require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'scoped_preview_capability_leaked')
                    require(core.comparison.baseline.digest(core.capture(c))==catalogue_hash,'scoped_preview_catalogue_drift')
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'scoped_preview_container_survived')
            cleaned=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True)
            require(cleaned.returncode==1 and not cleaned.stdout.strip(),'scoped_preview_network_survived')
        require(not scratch.exists(),'scoped_preview_bundle_survived');require(proof['runnerSources']==hashes(),'scoped_preview_source_changed')
        require(all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in proof['functionSources']['inputs'].items()),'scoped_preview_edge_source_changed')
        proof['ownedCleanupVerified']=True;proof['runnerAndCandidateUnchangedDuringExecution']=True;proof['passed']=True
        check('all actual/synthetic sessions and owned services, containers, network and bundles are removed; source and canonical catalogue remain frozen')
    except Exception as error:
        proof['failureType']=type(error).__name__;(private/'failure.txt').write_text(traceback.format_exc())
        if isinstance(error,psycopg.Error):proof['failureSqlstate']=error.sqlstate
        print('FAIL local scoped preview qualification; private diagnosis retained',flush=True)
    finally:
        proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)

if __name__=='__main__':main()
