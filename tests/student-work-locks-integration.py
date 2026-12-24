#!/usr/bin/env python3
"""Student inbox lock regression on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
from threading import Barrier
from uuid import uuid4

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]
import managed_auth_locks as locks
from fresh_update_bridge import load_plan, owned_database
from managed_auth_profile import managed_auth, require

spec = importlib.util.spec_from_file_location('managed_profile', ROOT / 'tests/managed-auth-profile-integration.py')
managed = importlib.util.module_from_spec(spec)
spec.loader.exec_module(managed)

FORWARD = 'supabase/releases/sprint-18-student-work-locks/forward.sql'
RESTORE = 'supabase/releases/sprint-18-student-work-locks/restore.sql'
BUSY_INSTALL = ('55P03', 'student_work_lock_install_busy')
TASK, WRITING, RESOURCE = ('service_teacher_task_student_work', 'service_writing_assignments',
                           'service_resource_assignments')
DASHBOARD = 'SELECT public.service_student_learning_dashboard(%s,%s,%s,%s,%s)'
ENTRY = "SELECT private.ct_native_entry('student_inbox',NULL,'{}','{}')"


def check(name):
    print('PASS ' + name, flush=True)


def service(c):
    c.execute('SET LOCAL ROLE service_role')


def reads(person):
    """The four database calls made by the student home page."""
    ids = [person['studentId'], person['session']]
    return [(f"SELECT public.{TASK}(%s,%s,'inbox','{{}}','{{\"offset\":0}}')", ids),
            *[(f"SELECT public.{name}(%s,%s,'inbox','{{}}','{{\"offset\":0,\"state\":\"current\"}}')", ids)
              for name in (WRITING, RESOURCE)],
            ('SELECT public.service_student_assignment_activity(%s,%s)', ids)]


def read_all(c, person):
    return [c.execute(query, args).fetchone()[0] for query, args in reads(person)]


def dashboard(c, person):
    service(c)
    value = c.execute(DASHBOARD, [person[k] for k in ('studentId', 'session', 'enrollment', 'release', 'unit')]).fetchone()[0]
    require(value, 'student_work_dashboard_missing')


def signature(profile):
    with profile.connect() as c:
        return (c.execute("""SELECT p.oid::regprocedure::text,to_jsonb(p) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                    WHERE n.nspname IN ('public','private') ORDER BY p.oid""").fetchall(),
                c.execute("""SELECT oid,tgrelid,tgname,tgfoid,tgenabled,tgtype FROM pg_trigger
                    WHERE NOT tgisinternal ORDER BY oid""").fetchall(),
                c.execute('SELECT to_jsonb(b) FROM private.curriculum_transition_entry_bindings b ORDER BY identity').fetchall())


def new_session(profile, user):
    with profile.auth_connection() as c:
        return str(c.execute(locks.NEW_SESSION + ' RETURNING id', [user]).fetchone()[0])


def assign(profile, context, reviewer):
    """Deliver a real synthetic writing assignment through the teacher service."""
    history = managed.module('student_work_seed', 'tests/curriculum-work-integration.py')
    task = history.seed_task(profile, context, reviewer, 'student-work-locks-' + context['label'].lower())
    teacher = context['teacherId']
    scope = Jsonb({'assignmentId': context['assignment'], 'curriculumReleaseId': context['release'], 'unitId': context['unit']})
    session = new_session(profile, teacher)
    query = f'SELECT public.{WRITING}(%s,%s,%s,%s,%s)'
    with profile.connect() as c:
        shown = c.execute(query, [teacher, session, 'preview', scope, Jsonb({'taskId': task})]).fetchone()[0]
        c.execute(query, [teacher, session, 'assign', scope, Jsonb({
            'taskId': task, 'fingerprint': shown['task']['fingerprint'], 'requestId': str(uuid4()),
            'rosterFingerprint': shown['rosterFingerprint'], 'mode': 'class'})])


def page_loads(profile, people, rounds):
    """Overlap real dashboards, inboxes, activity and sign-in writes. Return outcomes."""
    jobs = [(kind, person) for person in people for kind in ('work', 'dashboard', 'login')
            if kind != 'dashboard' or 'enrollment' in person]
    barrier = Barrier(len(jobs), timeout=30)

    def worker(job):
        kind, person = job
        failed = done = 0
        connect = profile.auth_connection if kind == 'login' else profile.connect
        with connect() as c:
            for _ in range(rounds):
                barrier.wait()
                calls = reads(person) if kind == 'work' else [None]
                for call in calls:
                    try:
                        with c.transaction():
                            c.execute("SET LOCAL statement_timeout='10s'")
                            if kind == 'work':
                                service(c)
                                c.execute(*call)
                            elif kind == 'login':
                                c.execute(locks.LOGIN, [person['studentId']])
                            else:
                                dashboard(c, person)
                        done += 1
                    except psycopg.Error as error:
                        # Only the reported conflict is an expected outcome. Deadlocks and timeouts fail the test.
                        if (error.sqlstate, error.diag.message_primary) != locks.BUSY:
                            raise
                        failed += 1
        return kind, done, failed

    total = {}
    with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
        for kind, done, failed in pool.map(worker, jobs):
            old = total.get(kind, (0, 0))
            total[kind] = (old[0] + done, old[1] + failed)
    return total


def held(profile, action):
    """Hold one transaction open while the caller tests others."""
    c = profile.connect()
    c.execute('BEGIN')
    action(c)
    return c


def close(c):
    c.execute('ROLLBACK')
    c.close()


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-student-work-') as temp:
        private = Path(temp)
        plan = load_plan()
        with owned_database(plan, private, staging_gateway=True) as original:
            original.apply(plan)
            with managed_auth(original, private) as profile:
                run(profile)
    check('owned containers removed')


def run(profile):
    roles = managed.core.seed_roles(profile, assessment_files=True)
    setup = managed.core.seed_revision_contexts(profile, roles)
    first, second = setup['contexts']
    admin = managed.core.work.erasure.create_global_admin(profile)
    with profile.deploy() as c, c.transaction():
        c.execute("SET LOCAL search_path=pg_catalog")
        for row in json.loads((ROOT / managed.MANIFEST).read_text())['localInstallOrder']:
            c.execute((ROOT / row['path']).read_text())
    locks.package(profile, FORWARD, expected=('P0001', 'student_work_lock_fence_required'))
    locks.package(profile, locks.FORWARD)
    for person in (first, second):
        person['session'] = new_session(profile, person['studentId'])
        assign(profile, person, admin['id'])
    # Eight more students without a class overlap their empty inboxes and sign-ins.
    others = [{'studentId': managed.auth_create(profile)[0]['id']} for _ in range(8)]
    for person in others:
        person['session'] = new_session(profile, person['studentId'])
    programme = first['programme']
    require(second['programme'] == programme, 'student_work_shared_programme_required')

    # Original behaviour: one student's dashboard blocks every work read, for that student and another.
    with profile.connect() as c:
        expected = {p['studentId']: read_all(c, p)[:3] for p in (first, second)}
        require(all(len(v[1]['assignments']) == 1 for v in expected.values()), 'student_work_assignment_missing')
    holder = held(profile, lambda c: dashboard(c, first))
    with profile.connect() as c:
        for person in (first, second):
            for query in reads(person):
                locks.refused(c, *query)
    locks.package(profile, FORWARD, expected=BUSY_INSTALL)
    close(holder)
    before = page_loads(profile, [first, second, *others], 15)
    require(before['work'][1] > 0, 'student_work_old_conflict_not_reproduced')
    check(f'original conflict reproduced; overlapping loads (done, refused): {before}')

    start = signature(profile)
    locks.package(profile, FORWARD, expected=('P0001', 'forced_late_abort'), late_failure=True)
    require(signature(profile) == start, 'student_work_partial_install')
    locks.package(profile, FORWARD)
    installed = signature(profile)
    changed = [a[0] for a, b in zip(start[0], installed[0], strict=True) if a != b]
    require(len(changed) == 9 and start[1] == installed[1], 'student_work_unexpected_catalogue_change')
    require(sum(a != b for a, b in zip(start[2], installed[2], strict=True)) == 8, 'student_work_binding_change')
    locks.package(profile, FORWARD, expected=(
        'P0001', 'student_work_lock_source_drift: private.ct_native_entry(text,text,jsonb,jsonb)'))
    check('install is atomic, changes only nine functions and refuses a second run')

    for held_by in (first, second):
        holder = held(profile, lambda c: dashboard(c, held_by))
        with profile.connect() as c:
            for person in (first, second):
                with c.transaction(force_rollback=True):
                    service(c)
                    require(read_all(c, person)[:3] == expected[person['studentId']], 'student_work_result_changed')
        close(holder)
    with profile.connect() as c, c.transaction(force_rollback=True):
        read_all(c, first)
        written = c.execute("""SELECT schemaname||'.'||relname FROM pg_stat_xact_all_tables
            WHERE n_tup_ins+n_tup_upd+n_tup_del>0""").fetchall()
        require(written == [('private.ct_gate_registry',)], f'student_work_read_wrote:{written}')
    after = page_loads(profile, [first, second, *others], 15)
    require(all(failed == 0 for _, failed in after.values()), f'student_work_still_refused:{after}')
    check(f'same results during a dashboard, reads write only the lock register; overlapping loads: {after}')

    check_transition(profile, first, second, programme)
    check_other_actions(profile, first, second)

    # Restoring the sign-in locks first must fall back to the original exclusive read.
    locks.package(profile, locks.RESTORE)
    with profile.connect() as c:
        require(read_all(c, first)[:3] == expected[first['studentId']], 'student_work_fallback_failed')
    holder = held(profile, lambda c: read_all(c, first))
    with profile.connect() as c:
        locks.refused(c, locks.APPLY, [programme])
    close(holder)
    holder = held(profile, lambda c: c.execute(locks.APPLY, [programme]))
    with profile.connect() as c:
        for query in reads(first):
            locks.refused(c, *query)
    close(holder)
    locks.package(profile, RESTORE)
    locks.package(profile, locks.FORWARD)
    locks.package(profile, FORWARD)
    require([r[0] for r in signature(profile)[2]] == [r[0] for r in installed[2]], 'student_work_reinstall_changed')
    locks.package(profile, RESTORE)
    final = signature(profile)
    # Only the sign-in helper was recreated above, so compare everything else exactly.
    stable = lambda rows: [r for r in rows if r[0] != 'private.ct_gate_auth(boolean)']
    # Catalogue rows carry no version columns; an exact match proves restoration of the original bodies.
    require(stable(final[0]) == stable(start[0]) and final[1:] == start[1:], 'student_work_restore_drift')
    check('either restore order is safe and the final restore is exact')


def check_transition(profile, first, second, programme):
    with profile.connect() as other:
        # A curriculum change blocks every student read, including other programmes' changes.
        for scope in (programme, uuid4()):
            holder = held(profile, lambda c: c.execute(locks.APPLY, [scope]))
            for person in (first, second):
                for query in reads(person):
                    locks.refused(other, *query)
            close(holder)
        # Each student read blocks a curriculum change at every real commit entry.
        for query in reads(first):
            holder = held(profile, lambda c: c.execute(*query))
            locks.refused(other, locks.APPLY, [programme])
            locks.refused(other, locks.APPLY, [uuid4()])
            target = str(uuid4())
            common = dict(subjectProgramId=str(programme), unitIds=[str(uuid4())], toReleaseId=target,
                          requestId=str(uuid4()), plannedGrants=[], reason='Isolated lock test', expectedStateSha256='0' * 64)
            for name, direction, source, status in (
                    ('transition', 'forward', str(uuid4()), 'pilot'), ('transition', 'rollback', str(uuid4()), 'pilot'),
                    ('first_activation', 'first_activation', None, 'pilot'), ('promotion', 'promotion', target, 'production')):
                payload = dict(common, direction=direction, fromReleaseId=source, targetStatus=status)
                locks.refused(other, f"SELECT public.service_curriculum_{name}(%s,%s,'aal1','commit',%s)",
                              [second['studentId'], second['session'], Jsonb(payload)])
            close(holder)
        # Reads still exclude, and are excluded by, writers with unknown scope.
        holder = held(profile, lambda c: c.execute(ENTRY))
        locks.refused(other, 'SELECT private.ct_gate_global(true)')
        close(holder)
        holder = held(profile, lambda c: c.execute('SELECT private.ct_gate_global(true)'))
        for query in reads(first):
            locks.refused(other, *query)
        close(holder)
        # A rolled-back change releases both sides.
        other.execute(locks.APPLY, [programme])
    check('curriculum changes and unknown-scope writers exclude student reads in both lock orders at all four commit entries')


def check_other_actions(profile, first, second):
    """Everything except inbox and activity keeps the original exclusive lock."""
    scope = Jsonb({'enrollmentId': second['enrollment'], 'curriculumReleaseId': second['release'], 'unitId': second['unit']})
    ids = [second['studentId'], second['session']]
    actions = [(TASK, a) for a in ('open', 'save', 'submit', 'reserve_file', 'ready_file', 'open_file', 'source')]
    actions += [(name, a) for name in (WRITING, RESOURCE)
                for a in ('catalog', 'preview', 'assign', 'list', 'get', 'cancel', 'open', None, 'INBOX')]
    holder = held(profile, lambda c: dashboard(c, first))
    with profile.connect() as c:
        for name, action in actions:
            locks.refused(c, f'SELECT public.{name}(%s,%s,%s,%s,%s)', [*ids, action, scope, Jsonb({'id': str(uuid4())})])
        # Access checks still run for a read that no longer conflicts.
        for user, session in ((ids[0], first['session']), (ids[0], str(uuid4()))):
            for query, _ in reads(second):
                try:
                    with c.transaction(force_rollback=True):
                        c.execute(query, [user, session])
                except psycopg.Error as error:
                    require(error.diag.message_primary == 'resource_forbidden', 'student_work_wrong_denial')
                else:
                    raise RuntimeError('student_work_foreign_session_allowed')
        for role in ('anon', 'authenticated'):
            for query in reads(second):
                try:
                    with c.transaction(force_rollback=True):
                        c.execute('SET LOCAL ROLE ' + role)
                        c.execute(*query)
                except psycopg.errors.InsufficientPrivilege:
                    continue
                raise RuntimeError('student_work_runtime_role_allowed')
    close(holder)
    check('other actions keep the strict lock; foreign sessions and browser roles stay denied')


if __name__ == '__main__':
    main()
