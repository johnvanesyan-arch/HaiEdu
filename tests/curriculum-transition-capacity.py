#!/usr/bin/env python3
"""Measure the unchanged transition guard on a newly owned local provider.

Fixed bounded tiers only; no DSN, credentials, remote target, existing container,
runtime setting override or production operation is accepted. These observations
are not a production SLO or a concurrent-classroom capacity certification.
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
import statistics
import subprocess
import sys
import tempfile
import time
import traceback

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]

def module(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value); return value

api = module('capacity_api_helpers', 'tests/curriculum-transition-api-integration.py')
core, require, digest = api.core, api.require, api.digest
work, history, compat, reversal = core.work, core.history, core.compat, core.reversal
from curriculum_capacity_payload import measure_payload

TIERS = {'baseline': {'students': 1, 'practice': 1, 'archives': 0},
    'moderate': {'students': 60, 'practice': 20, 'archives': 1000},
    'elevated': {'students': 600, 'practice': 20, 'archives': 1000}}
REPEATS = 5
HTTP_ATTEMPTS = []
SQL_ATTEMPTS = []
FILES = tuple(dict.fromkeys((*api.FILES, 'tests/curriculum-transition-capacity.py',
    'tests/fixtures/curriculum_capacity_payload.py')))
USE_SEED = False

def hashes():
    paths=(*FILES, *(('tests/fixtures/curriculum_capacity_seed.py',) if USE_SEED else ()))
    return {path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in paths}

def ms(start): return round((time.perf_counter() - start) * 1000, 3)

def summary(values):
    return {'n': len(values), 'minMs': min(values), 'medianMs': statistics.median(values),
        'maxMs': max(values), 'samplesMs': values, 'percentileGuarantee': False}

def http(base, stack, token, action, payload):
    started=time.perf_counter();attempt={'action':action,'outcome':'started'};HTTP_ATTEMPTS.append(attempt)
    try:
        status,value=api.call(base,stack,token,action,payload);elapsed=ms(started)
        attempt.update(outcome='response',status=status,wallMs=elapsed,
            error=value.get('error') if isinstance(value.get('error'),str) and value['error'].startswith(('curriculum_transition_','rate_')) else None)
        return status,value,elapsed
    except Exception as error:
        attempt.update(outcome='transportOrDecodeError',exceptionType=type(error).__name__,wallMs=ms(started))
        raise

def preview(base, stack, token, common):
    status, value, elapsed = http(base, stack, token, 'preview', common)
    require(status == 200 and value.get('action') == 'preview' and value.get('ready') is True,
        'capacity_preview_not_ready:' + str(value.get('error')))
    return value, elapsed

def explain(connection, token, action, payload, *, durable):
    """Server body time is EXPLAIN's Execution Time; COMMIT is separate.

    A durable commit runs the original default-deferred finalizer. ROLLBACK
    body-only diagnostics never represent the deferred finalizer or COMMIT.
    """
    attempt={'action':action,'durable':durable,'outcome':'started','stage':'rpcBody'};SQL_ATTEMPTS.append(attempt)
    overall=time.perf_counter();connection.execute('BEGIN'); opened = True
    try:
        connection.execute("SET LOCAL statement_timeout='15s'")
        connection.execute('SET LOCAL ROLE service_role')
        claims = compat.claims(token)
        started = time.perf_counter()
        plan = connection.execute('''EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON)
            SELECT public.service_curriculum_transition(%s,%s,%s,%s,%s::jsonb)''',
            [claims['sub'], claims['session_id'], claims['aal'], action, Jsonb(payload)]).fetchone()[0][0]
        rpc_wall = ms(started); started = time.perf_counter()
        attempt.update(serverExecutionMs=plan['Execution Time'],rpcClientWallMs=rpc_wall,stage='outerCommit' if durable else 'rollback')
        connection.execute('COMMIT' if durable else 'ROLLBACK'); opened = False
        end_wall = ms(started)
        attempt.update(outcome='completed',outerStatementWallMs=end_wall,totalWallMs=ms(overall))
        return {'serverExecutionMs': plan['Execution Time'], 'serverPlanningMs': plan['Planning Time'],
            'rpcClientWallMs': rpc_wall, 'outerCommitWallMs': end_wall if durable else None,
            'rollbackWallMs': None if durable else end_wall, 'durable': durable,
            'sharedHitBlocks': plan['Plan'].get('Shared Hit Blocks', 0),
            'sharedReadBlocks': plan['Plan'].get('Shared Read Blocks', 0),
            'tempReadBlocks': plan['Plan'].get('Temp Read Blocks', 0),
            'tempWrittenBlocks': plan['Plan'].get('Temp Written Blocks', 0)}
    except psycopg.Error as error:
        message=error.diag.message_primary or ''
        attempt.update(outcome='databaseError',sqlstate=error.sqlstate,totalWallMs=ms(overall),
            error=message if message.startswith('curriculum_transition_') else 'bounded_database_refusal')
        raise
    finally:
        if opened: connection.execute('ROLLBACK')

def metrics(database):
    with database.connect() as c:
        c.execute('SELECT pg_stat_clear_snapshot()')
        rows = c.execute('''SELECT relname,pg_total_relation_size(c.oid),
            (SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted)
            FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND relname IN ('learning_sessions','learning_session_items','attempts') ORDER BY relname''').fetchall()
        stats = c.execute('SELECT temp_files,temp_bytes,blks_read,blks_hit FROM pg_stat_database WHERE datname=current_database()').fetchone()
        counts = c.execute('''SELECT (SELECT count(*) FROM public.profiles WHERE role='student'),
            (SELECT count(*) FROM public.institutional_class_enrollments),(SELECT count(*) FROM public.classes),
            (SELECT count(*) FROM public.learning_sessions),(SELECT count(*) FROM public.learning_session_items),
            (SELECT count(*) FROM public.attempts)''').fetchone()
        widths = c.execute('''SELECT 'learning_sessions',coalesce(sum(octet_length(to_jsonb(t)::text)),0),coalesce(max(octet_length(to_jsonb(t)::text)),0),coalesce(sum(pg_column_size(to_jsonb(t))),0) FROM public.learning_sessions t
            UNION ALL SELECT 'learning_session_items',coalesce(sum(octet_length(to_jsonb(t)::text)),0),coalesce(max(octet_length(to_jsonb(t)::text)),0),coalesce(sum(pg_column_size(to_jsonb(t))),0) FROM public.learning_session_items t
            UNION ALL SELECT 'attempts',coalesce(sum(octet_length(to_jsonb(t)::text)),0),coalesce(max(octet_length(to_jsonb(t)::text)),0),coalesce(sum(pg_column_size(to_jsonb(t))),0) FROM public.attempts t''').fetchall()
    return {'counts': dict(zip(('studentProfiles','enrollments','classes','sessions','sessionItems','answers'),counts)),
        'relationBytes': {name: size for name, size, _ in rows},
        'projectedJsonTextBytes': {row[0]:row[1] for row in widths},
        'maximumProjectedRowJsonTextBytes': {row[0]:row[2] for row in widths},
        'sumMaterializedRowJsonbBytes': {row[0]:row[3] for row in widths},
        'databaseStats': dict(zip(('tempFiles','tempBytes','blocksRead','blocksHit'),stats)),
        'statsScope': 'Cumulative owned database counters; statistics may lag and include setup/other measured probes.'}

def machine(database):
    with database.connect() as c:
        names = ('server_version','work_mem','shared_buffers','max_connections','max_prepared_transactions',
            'max_locks_per_transaction','max_worker_processes','max_parallel_workers','statement_timeout',
            'jit','jit_above_cost','plan_cache_mode')
        settings = {name: c.execute('SELECT current_setting(%s)',[name]).fetchone()[0] for name in names}
        role_settings=c.execute('''SELECT r.rolname,cfg FROM pg_db_role_setting d JOIN pg_roles r ON r.oid=d.setrole
            CROSS JOIN unnest(d.setconfig) cfg WHERE cfg LIKE 'jit%%' OR cfg LIKE 'plan_cache_mode=%%'
            OR cfg LIKE 'work_mem=%%' OR cfg LIKE 'statement_timeout=%%' ORDER BY r.rolname,cfg''').fetchall()
    limits = database.stack['docker']('inspect','--format',
        '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NanoCpus}} {{.HostConfig.CpuQuota}} {{.HostConfig.CpuPeriod}}',
        database.stack['container']).split()
    mounts = database.stack['docker']('inspect','--format',
        '{{range .Mounts}}{{.Type}}:{{.Destination}};{{end}}', database.stack['container'])
    tmpfs = database.stack['docker']('inspect','--format','{{json .HostConfig.Tmpfs}}',database.stack['container'])
    mem = {}
    for line in Path('/proc/meminfo').read_text().splitlines():
        if line.split(':',1)[0] in ('MemTotal','MemAvailable'): mem[line.split(':',1)[0]] = int(line.split()[1]) * 1024
    cgroups = {}
    for name in ('cpu.max','memory.max','memory.high'):
        path = Path('/sys/fs/cgroup') / name
        if path.exists(): cgroups[name] = path.read_text().strip()
    return {'osMachine': os.uname().machine, 'visibleLogicalCpus': os.cpu_count(), 'memoryBytes': mem,
        'loadAverage': list(os.getloadavg()), 'cgroupLimits': cgroups, 'postgresSettings': settings,
        'filteredRoleGucSettings':role_settings,
        'dockerExplicitLimits': dict(zip(('memoryBytes','memorySwapBytes','nanoCpus','cpuQuota','cpuPeriod'),limits)),
        'dockerMountTypesAndDestinations': mounts,'dockerTmpfs':json.loads(tmpfs),
        'databaseDurabilityScope': 'Owned PostgreSQL PGDATA is tmpfs; not hosted persistent-storage latency.',
        'clock': {'implementation': time.get_clock_info('perf_counter').implementation,
            'resolutionSeconds': time.get_clock_info('perf_counter').resolution, 'monotonic': True},
        'hostEquivalence': 'Shared local Cloud fixture; no production hardware/network equivalence claimed.'}

def writer_sql(connection, token, context, task, revision, text):
    claims = compat.claims(token)
    return connection.execute('SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)',
        [claims['sub'], claims['session_id'], 'save', Jsonb(reversal.selection(context)),
         Jsonb({'taskId': task, 'expectedRevision': revision, 'text': text})]).fetchone()[0]

def writer_http(base, stack, token, context, task, state, text):
    started = time.perf_counter()
    value = history.written(base, stack, token, context, 'save',
        {'taskId': task, 'expectedRevision': state['revision'], 'text': text})
    state['revision'] = value['work']['revision']
    return ms(started)

def busy_probe(database, base, stack, admin_token, student_token, common, context, task, state):
    before = core.protected_hash(database)
    with database.connect() as holder:
        holder.execute('BEGIN')
        try:
            holder.execute("SET LOCAL statement_timeout='15s'"); holder.execute('SET LOCAL ROLE service_role')
            writer_sql(holder, student_token, context, task, state['revision'], 'Synthetic held unrelated writer; transaction rolls back.')
            status, value, elapsed = http(base, stack, admin_token, 'preview', common)
            require((status, value) == (503, {'error':'curriculum_transition_busy'}), 'capacity_existing_writer_not_busy')
        finally: holder.execute('ROLLBACK')
    require(core.protected_hash(database) == before, 'capacity_busy_mutated_protected_state')
    return {'unrelatedNormalWriterHeld': True, 'httpStatus': status, 'httpWallMs': elapsed,
        'fixedBusyError': True, 'protectedStateUnchanged': True}

def disjoint_student(connection, common, context):
    row=connection.execute('''SELECT b.student_id FROM public.institutional_class_enrollments b
        WHERE b.subject_program_id=%s AND NOT EXISTS(SELECT 1 FROM public.institutional_class_enrollments a
            WHERE a.student_id=b.student_id AND a.subject_program_id=%s) ORDER BY b.student_id LIMIT 1''',
        [context['programme'],common['subjectProgramId']]).fetchone()
    require(row is not None,'capacity_disjoint_fixture_learner_missing');return row[0]

def disjoint_existing_row_lock(database,base,stack,token,common,context):
    before=core.protected_hash(database)
    with database.connect() as holder:
        student=disjoint_student(holder,common,context);holder.execute('BEGIN')
        try:
            holder.execute("SET LOCAL statement_timeout='15s'")
            require(holder.execute('SELECT id FROM public.profiles WHERE id=%s FOR UPDATE',[student]).fetchone() is not None,'capacity_fixture_profile_missing')
            advisory=holder.execute("SELECT count(*) FROM pg_locks WHERE pid=pg_backend_pid() AND locktype='advisory'").fetchone()[0]
            status,value,elapsed=http(base,stack,token,'preview',common)
            require((status,value)==(503,{'error':'curriculum_transition_busy'}),'disjoint_row_lock_not_busy')
            require(advisory==0,'disjoint_row_lock_used_learner_advisory')
        finally:holder.execute('ROLLBACK')
    require(core.protected_hash(database)==before,'disjoint_row_lock_changed_data')
    return {'scope':'Controlled owned-database row-locking read on a different learner in the other programme, not a business API call.',
        'relation':'public.profiles','tableLockMode':'RowShareLock','advisoryKeys':0,
        'httpPreviewStatus':status,'httpWallMs':elapsed,'fixedBusyError':True,'protectedStateUnchanged':True}

def natural_contention(database, admin_token, student_token, common, context, task, state, *, expected_advisory_keys=6, include_disjoint_row_lock=False):
    """Observe natural preview lock occupancy, without an artificial hold.

    Polling perturbs this one extra sample; it is separate from warm latency
    samples. The observed interval is only a lower bound. Total transaction
    wall time bounds it above and includes local client overhead.
    """
    with database.connect() as executor, database.connect() as writer, database.connect() as observer, database.connect() as fixture_writer:
        executor.execute('BEGIN'); executor.execute("SET LOCAL statement_timeout='15s'"); executor.execute('SET LOCAL ROLE service_role')
        writer.execute('BEGIN'); writer.execute("SET LOCAL statement_timeout='15s'"); writer.execute('SET LOCAL ROLE service_role')
        if include_disjoint_row_lock:
            fixture_writer.execute('BEGIN');fixture_writer.execute("SET LOCAL statement_timeout='15s'")
        disjoint=disjoint_student(observer,common,context) if include_disjoint_row_lock else None
        started = time.perf_counter(); first = last = None; writer_wait = False; reader_overlap = False
        advisory_max = 0; writer_future = None; fixture_future=None; read_ms = None
        business_wait_locks=set();fixture_wait_locks=set();polls=0
        def waiting_locks(pid):
            return observer.execute('''SELECT l.locktype,l.mode,n.nspname||'.'||c.relname
                FROM pg_locks l LEFT JOIN pg_class c ON c.oid=l.relation
                LEFT JOIN pg_namespace n ON n.oid=c.relnamespace
                WHERE l.pid=%s AND NOT l.granted''',[pid]).fetchall()
        def run_executor():
            transaction_start=time.perf_counter()
            at = time.perf_counter(); result = core.service_in_transaction(executor, admin_token, 'preview', common)
            body = ms(at); at = time.perf_counter(); executor.execute('COMMIT')
            return result, body, ms(at), ms(transaction_start)
        def run_writer():
            at = time.perf_counter(); result = writer_sql(writer, student_token, context, task, state['revision'], 'Synthetic natural concurrent unrelated writer.')
            writer.execute('COMMIT'); return result, ms(at)
        def run_fixture_writer():
            at=time.perf_counter()
            row=fixture_writer.execute('SELECT id FROM public.profiles WHERE id=%s FOR UPDATE',[disjoint]).fetchone()
            count=1 if row else 0
            fixture_writer.execute('ROLLBACK');return count,ms(at)
        try:
            with ThreadPoolExecutor(max_workers=3) as pool:
                future = pool.submit(run_executor)
                while not future.done():
                    polls+=1
                    locked, advisory = observer.execute('''SELECT
                        EXISTS(SELECT 1 FROM pg_locks WHERE pid=%s AND relation='public.attempts'::regclass AND mode='ExclusiveLock' AND granted),
                        (SELECT count(*) FROM pg_locks WHERE pid=%s AND locktype='advisory' AND granted)''',
                        [executor.info.backend_pid,executor.info.backend_pid]).fetchone()
                    advisory_max = max(advisory_max, advisory)
                    if locked:
                        now = time.perf_counter(); first = first or now; last = now
                        # The first table fence precedes try_learners. A
                        # normal writer can otherwise acquire a learner key
                        # first and correctly make the executor busy. This
                        # probe specifically measures executor-first blocking.
                        if advisory>=expected_advisory_keys and writer_future is None:
                            writer_future = pool.submit(run_writer)
                            if include_disjoint_row_lock:fixture_future=pool.submit(run_fixture_writer)
                        if advisory>=expected_advisory_keys and read_ms is None:
                            at = time.perf_counter(); observer.execute('SELECT count(*) FROM public.attempts').fetchone(); read_ms = ms(at)
                            reader_overlap = observer.execute("SELECT EXISTS(SELECT 1 FROM pg_locks WHERE pid=%s AND relation='public.attempts'::regclass AND mode='ExclusiveLock' AND granted)",[executor.info.backend_pid]).fetchone()[0]
                    if writer_future is not None and not writer_future.done():
                        writer_wait = writer_wait or observer.execute('SELECT %s=ANY(pg_blocking_pids(%s))',
                            [executor.info.backend_pid,writer.info.backend_pid]).fetchone()[0]
                        business_wait_locks.update(waiting_locks(writer.info.backend_pid))
                    if fixture_future is not None and not fixture_future.done():
                        fixture_wait_locks.update(waiting_locks(fixture_writer.info.backend_pid))
                    time.sleep(.002)
                result, body, commit, executor_total = future.result(timeout=20)
                require(result.get('ready') is True, 'natural_preview_not_ready')
                if writer_future is not None:
                    value, writer_ms = writer_future.result(timeout=20); state['revision'] = value['work']['revision']
                else:
                    writer.execute('ROLLBACK'); writer_ms = None
                if fixture_future is not None:
                    fixture_rows,fixture_ms=fixture_future.result(timeout=20)
                    require(fixture_rows==1,'disjoint_fixture_gate_row_missing')
                else:fixture_ms=None
            return {'pollSeconds': .002, 'noArtificialHold': True, 'previewRpcWallMs': body,
                'observerPollCount':polls,
                'observedRelation':'public.attempts','observedLockMode':'ExclusiveLock',
                'lockScopeWarning':'Observed relation interval is a lower bound within the fixed closure, not the exact first-to-last hold time of all 105 relations.',
                'previewCommitWallMs': commit, 'executorRpcAndCommitWallMs': executor_total,
                'wholeProbeIncludingWriterTailWallMs': ms(started),
                'exclusiveLockObserved': first is not None,
                'observedLockLowerBoundMs': round((last-first)*1000,3) if first else None,
                'maximumObservedGrantedAdvisoryKeys': advisory_max,
                'expectedFixtureLearnerAdvisoryKeys':expected_advisory_keys,
                'writerScheduledAfterAllFixtureLearnerKeys':writer_future is not None,
                'unrelatedWriterStartedDuringObservedLock': writer_future is not None,
                'unrelatedWriterBlockerObserved': writer_wait, 'unrelatedWriterWallMs': writer_ms,
                'businessWriterScope':'Different programme, same fictional person as one scoped learner; shared learner advisory and table fences can both apply.',
                'businessWriterObservedUngrantedLocks':[{'lockType':kind,'mode':mode,'relation':relation} for kind,mode,relation in sorted(business_wait_locks,key=str)],
                'disjointControlledRowLockingRead':{'enabled':include_disjoint_row_lock,
                    'scope':'Owned database fixture SELECT FOR UPDATE on a different learner in the other programme, no learner advisory or business API; entire transaction rolls back without DML.',
                    'wallMs':fixture_ms,'observedUngrantedLocks':[{'lockType':kind,'mode':mode,'relation':relation} for kind,mode,relation in sorted(fixture_wait_locks,key=str)],
                    'applicationDataDml':False},
                'plainReadWallMs': read_ms, 'plainReadCompletedWhileExclusiveStillGranted': reader_overlap,
                'scope': 'One instrumented natural SQL-service preview; not a percentile or controlled hold.'}
        finally:
            executor.execute('ROLLBACK'); writer.execute('ROLLBACK');fixture_writer.execute('ROLLBACK')

def gap_probes(database, base, stack, admin_token, student_token, common, context, task, state):
    results = []
    for delay in (0,1,5):
        observed, _ = preview(base, stack, admin_token, common)
        payload = core.commit_payload(common, observed); started = time.perf_counter()
        if delay: time.sleep(delay)
        writer_ms = writer_http(base, stack, student_token, context, task, state,
            'Synthetic unrelated edit inside observed-to-confirm gap ' + str(delay))
        before = core.protected_hash(database); gap = ms(started)
        status, value, elapsed = http(base, stack, admin_token, 'commit', payload)
        require((status, value) == (409, {'error':'curriculum_transition_stale'}), 'unrelated_gap_edit_not_stale')
        require(core.protected_hash(database) == before, 'stale_gap_commit_changed_state')
        results.append({'scheduledOutsideExecutionDelaySeconds': delay, 'actualPreviewToCommitGapMs': gap,
            'gapIncludesDelayWriterAndVerificationOverhead':True,
            'oneUnrelatedNormalHttpWriter': True, 'writerHttpWallMs': writer_ms,
            'commitHttpWallMs': elapsed, 'httpStatus': status, 'fixedStaleError': True,
            'protectedStateUnchanged': True})
    return results

def rollback_scope(first, target): return core.scope(target, first, (), direction='rollback')

def commit_pair(database, base, stack, token, common, back):
    observed, _ = preview(base, stack, token, common)
    status, result, elapsed = http(base, stack, token, 'commit', core.commit_payload(common, observed))
    require(status == 200 and result.get('idempotent') is False, 'capacity_forward_not_durable')
    observed_back, _ = preview(base, stack, token, back)
    with database.connect() as c:
        measured = explain(c, token, 'commit', core.commit_payload(back, observed_back), durable=True)
    with database.connect() as c:
        require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s',[common['fromReleaseId']]).fetchone() == ('pilot',), 'capacity_pair_did_not_restore_source')
        require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s',[common['toReleaseId']]).fetchone() == ('retired',), 'capacity_pair_target_not_retired')
    return {'forwardHttpWallMs': elapsed, 'rollbackSql': measured, 'forwardReceipt': result['receipt'],
        'rollbackBackendScope':'New direct SQL backend per pair, with warmed relation data; session/function plans start fresh. Not the pooled HTTP path.'}

def benchmark(database, base, stack, token, first, target, plans, context, task, writer_token, state, record, *, disjoint_row_lock=False):
    common = core.scope(first, target, plans); back = rollback_scope(first, target)
    before = metrics(database)
    record['before']=before
    cold, cold_ms = preview(base, stack, token, common)
    require(cold['counts']['plannedGrants'] == len(plans), 'capacity_scope_count_unexpected')
    require(cold['counts']['activeContexts']==2 and cold['counts']['historicalLearners']==2,'unrelated_capacity_scope_changed')
    # Initial durable pair creates explicit accepted grants and first activation
    # stamps. Later samples keep the existing mapping plan and two contexts
    # constant, rather than accidentally replaying an already-committed request.
    initial = commit_pair(database, base, stack, token, common, back)
    record.update(scopeCounts=cold['counts'],firstMeasuredPreviewHttpMs=cold_ms,initialDurablePair=initial)
    steady = core.scope(first, target)
    http_previews = []; sql_previews = []; pairs = []
    record.update(partialWarmPreviewHttpMs=http_previews,partialWarmPreviewSql=sql_previews,partialWarmDurablePairs=pairs)
    with database.connect() as c:
        for number in range(REPEATS):
            _, elapsed = preview(base, stack, token, steady); http_previews.append(elapsed)
            sql_previews.append(explain(c, token, 'preview', steady, durable=True))
            pairs.append(commit_pair(database, base, stack, token, steady, back))
            print('PASS warm capacity pair ' + str(number+1) + '/' + str(REPEATS), flush=True)
    concurrency = natural_contention(database, token, writer_token, steady, context, task, state,include_disjoint_row_lock=disjoint_row_lock)
    busy = busy_probe(database, base, stack, token, writer_token, steady, context, task, state)
    disjoint_busy=disjoint_existing_row_lock(database,base,stack,token,steady,context) if disjoint_row_lock else None
    gaps = gap_probes(database, base, stack, token, writer_token, steady, context, task, state)
    after = metrics(database)
    return {'scopeCounts': cold['counts'], 'initialExplicitPlannedGrants': len(plans),
        'steadyPlannedGrants': 0, 'existingAcceptedMappingsRetained': True,
        'before': before, 'after': after, 'firstMeasuredPreviewHttpMs': cold_ms,
        'cacheScope': 'Fixture setup, prior native services and metrics have warmed data; first measured is not a cold-cache observation.',
        'initialDurablePair': initial, 'warmPreviewHttp': summary(http_previews),
        'sqlPreviewPersistentBackendSamples': sql_previews, 'warmDurablePairs': pairs,
        'warmForwardHttp': summary([pair['forwardHttpWallMs'] for pair in pairs]),
        'rollbackFreshBackendServerBody': summary([pair['rollbackSql']['serverExecutionMs'] for pair in pairs]),
        'rollbackFreshBackendOuterCommit': summary([pair['rollbackSql']['outerCommitWallMs'] for pair in pairs]),
        'naturalConcurrency': concurrency, 'existingWriterBusy': busy,'disjointExistingRowLock':disjoint_busy, 'confirmationGap': gaps,
        'timingBoundary': 'HTTP includes verified Auth/role/admission and PostgREST COMMIT. EXPLAIN Execution Time is RPC body only. Direct COMMIT client wall includes deferred finalizer and local round trip. Delays/fixture setup are excluded.'}

def main():
    global USE_SEED
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path, required=True)
    parser.add_argument('--tier', choices=tuple(TIERS), required=True)
    parser.add_argument('--include-cohort', action='store_true')
    args = parser.parse_args(); require(not args.include_cohort or args.tier == 'elevated', 'cohort_only_after_elevated')
    USE_SEED = args.tier != 'baseline'
    if USE_SEED:
        from curriculum_capacity_seed import expand_unrelated, expand_scoped
    os.umask(0o077); output = args.evidence_dir.resolve(); output.mkdir(parents=True, exist_ok=False)
    private = output / 'private-diagnostics'; private.mkdir()
    run = secrets.token_hex(12); source = subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    proof = {'schemaVersion':1,'runId':run,'sourceCommit':source,'tier':args.tier,'passed':False,
        'startedAt':datetime.now(timezone.utc).isoformat(),'runnerSources':hashes(),'checks':[],
        'httpAttempts':HTTP_ATTEMPTS,'sqlAttempts':SQL_ATTEMPTS,
        'productionTouched':False,'hostedTargetTouched':False,'githubActionsTriggered':False,
        'productionQaDispatched':False,'humanReview':'deferred','ownerUsabilityAcceptance':'not given',
        'scope':'Bounded local observations of unchanged guard. Fictional controlled SQL volume with intact triggers; not concurrent students, production hardware equivalence, SLO acceptance or rollout approval.'}
    def check(name): proof['checks'].append({'name':name,'passed':True});print('PASS '+name,flush=True)
    try:
        plan = core.load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-capacity-') as temporary:
            scratch = Path(temporary); bundle = scratch / 'functions'
            subprocess.run(['node','scripts/build-staging-functions.mjs',str(bundle)],cwd=ROOT,check=True)
            functions = json.loads((bundle/'source-manifest.json').read_text())
            proof['functionSources'] = {'manifestSha256':digest(functions),'inputs':dict(sorted({k:v for f in functions for k,v in f['inputs'].items()}.items()))}
            with core.owned_database(plan,private,staging_gateway=True) as database:
                stack = database.stack;proof['componentImages']={**stack['images'],'database':stack['image'],'edge':core.EDGE_IMAGE}
                proof['forwardUpdates']=database.apply(plan);proof['machine']=machine(database)
                with database.connect() as c,c.transaction():
                    require(core.comparison.baseline.digest(core.capture(c))==plan['headCatalogueSha256'],'capacity_baseline_catalogue_mismatch')
                    for path in core.preflight.CANDIDATES:c.execute((ROOT/path).read_text())
                    c.execute("NOTIFY pgrst,'reload schema'")
                fixture = core.seed_roles(database,assessment_files=True);setup=core.seed_revision_contexts(database,fixture)
                first,other=setup['contexts'];control=setup['control'];successor=core.create_successor(database,first);target=compat.target_context(first,successor)
                admin=work.erasure.create_global_admin(database);admin['school']=None;fixture['accounts'].append(admin)
                task=work.seed_task(database,control,admin['id'],'capacity_unrelated_'+run,baseline=False)
                with database.connect() as c,c.transaction():
                    c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",[first['itemIds']+successor['itemIds']])
                    c.execute((ROOT/core.TRANSITION_SQL).read_text());c.execute((ROOT/core.ERASURE_SQL).read_text())
                    catalogue_hash=core.comparison.baseline.digest(core.capture(c));proof['candidateCatalogueSha256']=catalogue_hash
                    c.execute("NOTIFY pgrst,'reload schema'")
                with core.service_runtime(database,bundle,run,source,private) as base:
                    tokens={actor['id']:reversal.signin(stack,actor) for actor in fixture['accounts']}
                    token=compat.elevate_mfa(database,admin,tokens[admin['id']]);tokens[admin['id']]=token
                    saved={c['studentId']:reversal.saved_work(base,stack,tokens[c['studentId']],c) for c in (first,other)}
                    for c in (first,other):core.preflight.finish_practice(base,stack,tokens[c['studentId']],saved[c['studentId']]['practice'])
                    control_saved=reversal.saved_work(base,stack,tokens[control['studentId']],control)
                    core.preflight.finish_practice(base,stack,tokens[control['studentId']],control_saved['practice'])
                    compatibility_scope={'sourceReleaseId':first['release'],'targetReleaseId':target['release'],'unitId':first['unit']}
                    observed=compat.manage(base,stack,token,'preview',compatibility_scope)
                    version=compat.manage(base,stack,token,'create',{**compatibility_scope,'sourceFingerprint':observed['sourceFingerprint'],
                        'targetFingerprint':observed['targetFingerprint'],'definition':compat.mapping_definition(database,first['release'],target['release']),
                        'reason':compat.FICTIONAL_REASON})['version']
                    decision={'versionId':version['id'],'fingerprint':version['fingerprint'],'reason':compat.FICTIONAL_REASON}
                    compat.manage(base,stack,token,'qualify',decision);compat.manage(base,stack,token,'accept',{**decision,'decisionReference':compat.FICTIONAL_REASON})
                    plans=[core.planned_grant(c,version,saved[c['studentId']]['baseline']) for c in (first,other)]
                    tier=TIERS[args.tier]
                    synthetic_sessions=[]
                    if USE_SEED:
                        volume=expand_unrelated(database,fixture,control,tier['students'],tier['practice'],tier['archives'])
                        synthetic_sessions.extend(volume.pop('syntheticAuthSessionIds',[]));proof['volume']=volume
                    else:
                        with database.connect() as c:
                            counts=c.execute('''SELECT
                                (SELECT count(DISTINCT student_id) FROM public.institutional_class_enrollments WHERE subject_program_id=%s),
                                (SELECT count(*) FROM public.learning_sessions WHERE curriculum_release_id=%s AND status='completed'),
                                (SELECT count(*) FROM public.attempts WHERE curriculum_release_id=%s)''',
                                [control['programme'],control['release'],control['release']]).fetchone()
                        require(counts==(1,2,4),'native_capacity_baseline_counts_changed')
                        proof['volume']={'unrelatedStudents':1,'unrelatedCompletedSessions':2,'unrelatedAnswers':4,
                            'unrelatedArchivesAdded':0,
                            'bulkSeedHelperUsed':False,'construction':'Native service-created baseline only; no bulk SQL volume.'}
                    with database.connect() as c:c.execute('ANALYZE')
                    check('fictional volume has exact scoped/unrelated counts; all original constraints and triggers remain enabled')
                    if args.tier=='baseline':
                        with database.connect() as c:proof['payloadShapeOnly']=measure_payload(c,repeats=3,timeout_ms=5000)
                    else:
                        reused_path=ROOT/'docs/evidence/sprint-18-curriculum-transition-capacity-baseline-20261210.json'
                        reused=json.loads(reused_path.read_text())
                        require(reused.get('passed') is True and reused.get('payloadShapeQualificationComplete') is True,'capacity_payload_baseline_unqualified')
                        for source_path in ('tests/fixtures/curriculum_capacity_payload.py',core.TRANSITION_SQL):
                            require(reused['runnerSources'][source_path]==hashlib.sha256((ROOT/source_path).read_bytes()).hexdigest(),'capacity_payload_reuse_source_changed')
                        proof['payloadShapeOnly']={**reused['payloadShapeOnly'],'reusedFrom':str(reused_path.relative_to(ROOT)),
                            'reusedReceiptSha256':hashlib.sha256(reused_path.read_bytes()).hexdigest(),
                            'measuredAtTier':'baseline','freshlyRepeatedForThisTier':False}
                    proof['payloadShapeQualificationComplete']=proof['payloadShapeOnly'].get('allExpectedShapeOutcomesObserved') is True
                    check('actual PostgreSQL JSON-byte envelope and bounded pre-lock normalization outcomes recorded with shape-only synthetic UUIDs, not learner authority')
                    writer_state={'revision':0}
                    proof['measurement']={}
                    proof['measurement'].update(benchmark(database,base,stack,token,first,target,plans,control,task,tokens[control['studentId']],writer_state,proof['measurement'],disjoint_row_lock=args.tier=='elevated'))
                    require(proof['measurement']['scopeCounts']['activeContexts']==2 and proof['measurement']['scopeCounts']['historicalLearners']==2,'unrelated_volume_changed_transition_cohort')
                    check('five warm durable forward/rollback pairs and previews measured; RPC body, deferred COMMIT and HTTP boundaries remain separate')
                    check('unrelated writer busy/blocking, concurrent plain reads and confirmation-gap stale behavior recorded without weakening guard')
                    if args.include_cohort:
                        scoped=expand_scoped(database,fixture,first,60)
                        with database.connect() as c:c.execute('ANALYZE')
                        new_contexts=scoped.pop('newContexts');synthetic_sessions.extend(scoped.pop('syntheticAuthSessionIds',[]))
                        proof['scopedCohortVolume']=scoped
                        cohort_plans=[core.planned_grant(c,version,c['capacityBaselineId']) for c in new_contexts]
                        cohort_common=core.scope(first,target,cohort_plans)
                        cohort_observed,cohort_preview_ms=preview(base,stack,token,cohort_common)
                        require(cohort_observed['counts']['activeContexts']==62 and cohort_observed['counts']['plannedGrants']==60,'capacity_cohort_exact_scope_wrong')
                        with database.connect() as c:
                            body_only=explain(c,token,'commit',core.commit_payload(cohort_common,cohort_observed),durable=False)
                        cohort_pair=commit_pair(database,base,stack,token,cohort_common,rollback_scope(first,target))
                        proof['scopedCohortMeasurement']={'scopeCounts':cohort_observed['counts'],
                            'freshPlannedGrants':60,'retainedMappings':2,'previewHttpMs':cohort_preview_ms,
                            'freshGrantSqlBodyOnlyRolledBack':body_only,'oneActualDurablePair':cohort_pair,
                            'naturalConcurrencyAfterMappings':natural_contention(database,token,tokens[control['studentId']],
                                core.scope(first,target),control,task,writer_state,expected_advisory_keys=186),
                            'scope':'62 total active contexts: 60 new exact accepted grants plus 2 retained mappings. One durable forward/rollback pair, not 600 scoped learners or a multi-unit lock-pool test.'}
                        # Public evidence exports aggregate counts only.
                        check('sixty fresh scoped grants plus two retained mappings separately measure real cohort/advisory cost after unrelated-volume qualification')
                    for value in tokens.values():
                        status,_=core.request(stack['auth'],'POST','/logout?scope=global',token=value);require(status in (200,204),'capacity_logout_failed')
                    with database.connect() as c,c.transaction():
                        c.execute('DELETE FROM auth.sessions WHERE id=ANY(%s::uuid[])',[synthetic_sessions])
                with database.connect() as c,c.transaction():
                    require(c.execute('SELECT count(*) FROM auth.sessions').fetchone()==(0,),'capacity_sessions_left_open')
                    require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone()==(0,),'capacity_capability_left_open')
                    require(core.comparison.baseline.digest(core.capture(c))==catalogue_hash,'capacity_candidate_catalogue_changed')
                docker,network,fixture_run=stack['docker'],stack['network'],stack['diagnostics'].run_id
            require(not docker('ps','-aq','--filter','label=haiedu.fixture-run='+fixture_run),'capacity_owned_container_survived')
            cleanup=docker('network','inspect','--format','{{.Name}}',network,check=False,return_result=True)
            require(cleanup.returncode==1 and not cleanup.stdout.strip(),'capacity_owned_network_survived')
        require(not scratch.exists(),'capacity_bundle_survived');require(proof['runnerSources']==hashes(),'capacity_source_changed')
        require(all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in proof['functionSources']['inputs'].items()),'capacity_edge_source_changed')
        proof['ownedCleanupVerified']=True;proof['runnerAndCandidateUnchangedDuringExecution']=True;proof['passed']=True
        check('owned actual Auth sessions, synthetic source sessions, containers, network and bundles cleaned; source and canonical SQL catalogue remain unchanged')
    except Exception as error:
        proof['failureType']=type(error).__name__; (private/'failure.txt').write_text(traceback.format_exc())
        if isinstance(error,psycopg.Error):
            message=error.diag.message_primary or ''
            proof['failureSqlstate']=error.sqlstate
            if message.startswith('curriculum_transition_') and all(c.islower() or c=='_' for c in message):proof['failureCode']=message
        print('FAIL local transition capacity observation; private diagnosis retained',flush=True)
    finally:
        proof['finishedAt']=datetime.now(timezone.utc).isoformat();(output/'result.json').write_text(json.dumps(proof,indent=2)+'\n')
    raise SystemExit(0 if proof['passed'] else 1)

if __name__=='__main__':main()
