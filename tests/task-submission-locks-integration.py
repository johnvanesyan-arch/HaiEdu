#!/usr/bin/env python3
"""Student task submission lock regression on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
import os
from pathlib import Path
import tempfile
from threading import Barrier
from uuid import uuid4

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('student_work', ROOT / 'tests/student-work-locks-integration.py')
work = importlib.util.module_from_spec(spec)
spec.loader.exec_module(work)
locks, managed, require, check, held, close = (work.locks, work.managed, work.require, work.check, work.held, work.close)
import staging_curriculum_revision as revision

FORWARD = 'supabase/releases/sprint-18-task-submission-locks/forward.sql'
RESTORE = 'supabase/releases/sprint-18-task-submission-locks/restore.sql'
TASK, WRITING, RESOURCE = work.TASK, work.WRITING, work.RESOURCE


def args(person, name, action, payload, context=None):
    context = context or {'enrollmentId': person['enrollment'], 'curriculumReleaseId': person['release'], 'unitId': person['unit']}
    return f'SELECT public.{name}(%s,%s,%s,%s,%s)', [person['studentId'], person['session'], action, Jsonb(context), Jsonb(payload)]


def call(c, *request):
    return c.execute(*args(*request)).fetchone()[0]


def text(value):
    return {'kind': 'text', 'text': value}


def save(person, task, expected, value):
    return person, TASK, 'save', {'id': task, 'expectedRevision': expected, 'content': text(value)}


def submit(person, task, expected, value, request=None):
    return person, TASK, 'submit', {'id': task, 'expectedRevision': expected, 'content': text(value),
                                    'requestId': request or str(uuid4())}


def denied(c, message, *request):
    try:
        with c.transaction(force_rollback=True):
            call(c, *request)
    except psycopg.Error as error:
        require(error.diag.message_primary == message, f'task_submission_wrong_error:{error.diag.message_primary}')
    else:
        raise RuntimeError('task_submission_missing_error:' + message)


def deliver(profile, context, document=False):
    """Send a real synthetic task to the class through the teacher services."""
    teacher = [context['teacherId'], work.new_session(profile, context['teacherId'])]
    scope = Jsonb({'assignmentId': context['assignment'], 'curriculumReleaseId': context['release'], 'unitId': context['unit']})
    definition = {'schemaVersion': 'teacher-task-v1', 'title': 'Synthetic submission task',
                  'instructions': 'Explain the fictional choice.', 'source': {'kind': 'text', 'text': 'Synthetic source.'},
                  'response': {'kind': 'document', 'allowedFormats': ['pdf']} if document else {'kind': 'text'},
                  'assessment': {'kind': 'feedback'}}
    with profile.connect() as c:
        run = lambda service, action, payload: c.execute(
            f'SELECT public.service_teacher_task_{service}(%s,%s,%s,%s,%s)', [*teacher, action, scope, Jsonb(payload)]).fetchone()[0]
        draft = run('drafts', 'create', {'requestId': str(uuid4()), 'definition': definition})['draft']
        preview = run('delivery', 'preview', {'id': draft['id']})
        return run('delivery', 'assign', {'id': draft['id'], 'expectedRevision': draft['revision'], 'definition': draft['definition'],
                   'requestId': str(uuid4()), 'rosterFingerprint': preview['rosterFingerprint'], 'mode': 'class',
                   'enrollmentIds': []})['delivery']['id']


def assign_resource(profile, context):
    """Publish and assign a real synthetic link through the teacher services."""
    teacher = [context['teacherId'], work.new_session(profile, context['teacherId'])]
    scope = Jsonb({'assignmentId': context['assignment'], 'curriculumReleaseId': context['release'], 'unitId': context['unit']})
    definition = {'title': 'Synthetic link', 'description': 'Disposable fixture', 'purpose': 'reading', 'format': 'link',
                  'url': 'https://example.org/fixture', 'locale': 'en', 'sourceReference': 'Synthetic author',
                  'rightsConfirmed': True, 'assessmentSafe': True}
    with profile.connect() as c:
        material = lambda action, payload: c.execute("SELECT public.service_supplementary_resources(%s,%s,'aal1',%s,%s,%s)",
                                                     [*teacher, action, scope, Jsonb(payload)]).fetchone()[0]
        assign = lambda action, payload: c.execute(f'SELECT public.{RESOURCE}(%s,%s,%s,%s,%s)',
                                                   [*teacher, action, scope, Jsonb(payload)]).fetchone()[0]
        made = material('create', {'definition': definition})['material']
        for action in ('qa', 'publish'):
            material(action, {'id': made['id'], 'fingerprint': made['fingerprint']})
        preview = assign('preview', {'materialId': made['id']})
        return assign('assign', {'materialId': made['id'], 'fingerprint': made['fingerprint'], 'requestId': str(uuid4()),
                                 'rosterFingerprint': preview['rosterFingerprint'], 'mode': 'class', 'enrollmentIds': [],
                                 'instructions': 'Synthetic'})['assignment']['id']


def enrol(profile, context, admin):
    student, member = managed.auth_create(profile)[0]['id'], str(uuid4())
    with profile.connect() as c, c.transaction():
        c.execute("""INSERT INTO institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
            VALUES (%s,%s,%s,'student',now()-interval '1 day','active',%s)""", [member, context['school'], student, admin])
        _, enrollment = revision._enrollment(c, context, student, member, admin)
    return {**context, 'studentId': student, 'studentMember': member, 'enrollment': enrollment,
            'session': work.new_session(profile, student)}


def work_rows(profile, task):
    with profile.connect() as c:
        return {str(r[0]): r[1:] for r in c.execute("""SELECT w.student_id,w.state,w.revision,w.content->>'text',
              (SELECT count(*) FROM public.teacher_task_submissions s WHERE s.delivery_id=w.delivery_id AND s.student_id=w.student_id),
              (SELECT count(*) FROM public.teacher_task_work_events e JOIN public.teacher_task_submissions s ON s.id=e.submission_id
                WHERE s.delivery_id=w.delivery_id AND s.student_id=w.student_id)
            FROM public.teacher_task_student_work w WHERE w.delivery_id=%s""", [task]).fetchall()}


def class_load(profile, people, task, rounds=8):
    """Everyone opens, saves repeatedly and submits while dashboards and work lists load."""
    barrier = Barrier(len(people) * 2, timeout=60)

    def attempt(c, request):
        try:
            with c.transaction():
                c.execute("SET LOCAL statement_timeout='20s'")
                work.service(c)
                return c.execute(*request).fetchone()[0]
        except psycopg.Error as error:
            # Deadlocks, timeouts and every other error must fail the test.
            if (error.sqlstate, error.diag.message_primary) != locks.BUSY:
                raise

    def writer(person):
        done = refused = saved = 0
        content = None
        with profile.connect() as c:
            for turn in range(rounds):
                barrier.wait()
                value = f'{person["studentId"]} draft {turn}'
                for request in (args(person, TASK, 'open', {'id': task}), args(*save(person, task, saved, value))):
                    result = attempt(c, request)
                    done, refused = done + (result is not None), refused + (result is None)
                if result is not None:
                    saved, content = saved + 1, value
            barrier.wait()
            submitted = saved > 0 and attempt(c, args(*submit(person, task, saved, content))) is not None
            done, refused = done + submitted, refused + (not submitted)
        return person['studentId'], done, refused, ('submitted' if submitted else 'draft', saved + submitted, content,
                                                    int(submitted), int(submitted)) if saved else None

    def reader(person):
        refused = 0
        with profile.connect() as c:
            for _ in range(rounds + 1):
                barrier.wait()
                refused += attempt(c, (work.DASHBOARD, [person[k] for k in ('studentId', 'session', 'enrollment', 'release', 'unit')])) is None
                for request in work.reads(person):
                    refused += attempt(c, request) is None
        return refused

    with ThreadPoolExecutor(max_workers=len(people) * 2) as pool:
        readers = [pool.submit(reader, p) for p in people]
        results = list(pool.map(writer, people))
        read_refused = sum(r.result() for r in readers)
    # Every accepted save and submission is stored exactly once, in its own student's row.
    stored = work_rows(profile, task)
    require(stored == {student: row for student, _, _, row in results if row}, 'task_submission_saved_work_mismatch')
    return {'done': sum(r[1] for r in results), 'refused': sum(r[2] for r in results),
            'submitted': sum(bool(r[3]) and r[3][0] == 'submitted' for r in results), 'readsRefused': read_refused}


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-task-submission-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


def run(profile):
    roles = managed.core.seed_roles(profile, assessment_files=True)
    setup = managed.core.seed_revision_contexts(profile, roles)
    first, second = setup['contexts']
    admin = managed.core.work.erasure.create_global_admin(profile)
    creator = next(a['id'] for a in roles['accounts'] if a['role'] == 'school_admin' and a['school'] == second['label'])
    with profile.deploy() as c, c.transaction():
        c.execute('SET LOCAL search_path=pg_catalog')
        for row in json.loads((ROOT / managed.MANIFEST).read_text())['localInstallOrder']:
            c.execute((ROOT / row['path']).read_text())
    locks.package(profile, locks.FORWARD)
    locks.package(profile, FORWARD, expected=(
        'P0001', 'task_submission_lock_source_drift: private.ct_native_entry(text,text,jsonb,jsonb)'))
    locks.package(profile, work.FORWARD)
    for person in (first, second):
        person['session'] = work.new_session(profile, person['studentId'])
    # Eight more students join the second class before its tasks are sent.
    people = [second, *[enrol(profile, second, creator) for _ in range(8)]]
    work.assign(profile, second, admin['id'])
    with profile.connect() as c:
        writing = c.execute(
            *work.reads(second)[1]).fetchone()[0]['assignments'][0]['id']
    tasks = [deliver(profile, second) for _ in range(5)]
    resource = assign_resource(profile, second)
    document, foreign = deliver(profile, second, document=True), deliver(profile, first)

    # Reproduce: any dashboard, even in another school, refuses every student action.
    actions = [(second, TASK, 'open', {'id': tasks[0]}), save(second, tasks[0], 0, 'text'), submit(second, tasks[0], 1, 'text'),
               (second, TASK, 'reserve_file', {'id': document, 'requestId': str(uuid4()), 'sha256': 'a' * 64, 'bytes': 10, 'format': 'pdf'}),
               (second, WRITING, 'open', {'id': writing}), (second, WRITING, 'get', {'id': writing}),
               (second, RESOURCE, 'open', {'id': resource}), (second, RESOURCE, 'get', {'id': resource})]
    holder = held(profile, lambda c: work.dashboard(c, first))
    with profile.connect() as c:
        for request in actions:
            locks.refused(c, *args(*request))
    locks.package(profile, FORWARD, expected=('55P03', 'task_submission_lock_install_busy'))
    close(holder)
    before = class_load(profile, people, tasks[0])
    require(before['refused'] > 0, 'task_submission_conflict_not_reproduced')
    check(f'original conflict reproduced; class of {len(people)}: {before}')

    start = work.signature(profile)
    locks.package(profile, FORWARD, expected=('P0001', 'forced_late_abort'), late_failure=True)
    require(work.signature(profile) == start, 'task_submission_partial_install')
    locks.package(profile, FORWARD)
    installed = work.signature(profile)
    require(sum(a != b for a, b in zip(start[0], installed[0], strict=True)) == 7 and start[1] == installed[1]
            and sum(a != b for a, b in zip(start[2], installed[2], strict=True)) == 6, 'task_submission_catalogue_change')
    # The earlier undo must refuse, unchanged, until this package is undone.
    locks.package(profile, work.RESTORE, expected=(
        'P0001', 'student_work_lock_source_drift: private.ct_native_entry(text,text,jsonb,jsonb)'))
    require(work.signature(profile) == installed, 'task_submission_undo_order')
    check('install is atomic, changes only seven functions and blocks an out-of-order undo')

    after = class_load(profile, people, tasks[1])
    require(after['refused'] == after['readsRefused'] == 0 and after['submitted'] == len(people), f'task_submission_still_refused:{after}')
    check(f'class of {len(people)} opens, saves and submits with every answer stored once: {after}')
    check_lifecycle(profile, first, second, tasks[2], document, writing, resource)
    check_races(profile, second, tasks[3])
    check_transition(profile, first, second, people[1], tasks[4], actions)
    check_strict(profile, first, second, tasks[4], foreign)

    locks.package(profile, RESTORE)
    require(work.signature(profile) == start, 'task_submission_restore_drift')
    locks.package(profile, work.RESTORE)
    check('undo is exact and the earlier undo then works')


def check_lifecycle(profile, first, second, task, document, writing, resource):
    holder = held(profile, lambda c: work.dashboard(c, first))
    with profile.connect() as c:
        require(call(c, second, TASK, 'open', {'id': task})['assignment']['id'] == task, 'task_submission_open')
        call(c, *save(second, task, 0, 'first'))
        denied(c, 'task_work_conflict', *save(second, task, 0, 'stale'))
        call(c, *save(second, task, 1, 'final'))
        request = str(uuid4())
        sent = call(c, *submit(second, task, 2, 'final', request))
        again = call(c, *submit(second, task, 2, 'final', request))
        require(not sent['replayed'] and again['replayed'] and sent['receipt']['id'] == again['receipt']['id'], 'task_submission_replay')
        denied(c, 'task_work_locked', *save(second, task, 3, 'late'))
        denied(c, 'task_work_locked', *submit(second, task, 3, 'final'))
        require(work_rows(profile, task) == {second['studentId']: ('submitted', 3, 'final', 1, 1)}, 'task_submission_stored')
        file = call(c, second, TASK, 'reserve_file', {'id': document, 'requestId': str(uuid4()), 'sha256': 'a' * 64,
                                                      'bytes': 10, 'format': 'pdf'})['file']
        chosen = {'id': document, 'fileId': file['id']}
        require(call(c, second, TASK, 'ready_file', chosen)['file']['status'] == 'ready', 'task_submission_file')
        call(c, second, TASK, 'open_file', chosen)
        content = {'kind': 'document', 'fileId': file['id']}
        call(c, second, TASK, 'save', {'id': document, 'expectedRevision': 0, 'content': content})
        call(c, second, TASK, 'submit', {'id': document, 'expectedRevision': 1, 'content': content, 'requestId': str(uuid4())})
        # A text task has no source file; reaching that answer shows the lock was granted.
        denied(c, 'task_file_unavailable', second, TASK, 'source', {'id': task})
        for name, item in ((WRITING, writing), (RESOURCE, resource)):
            for action in ('get', 'open'):
                require(call(c, second, name, action, {'id': item})['assignment']['id'] == item, 'task_submission_opened')
    close(holder)
    check('text and file submissions complete during another dashboard; stale, repeated and late writes behave as before')


def check_races(profile, person, task):
    """One student on two devices never loses or duplicates work."""
    def together(*requests):
        barrier = Barrier(len(requests), timeout=30)

        def one(request):
            with profile.connect() as c:
                barrier.wait()
                try:
                    with c.transaction():
                        return call(c, *request)
                except psycopg.Error as error:
                    return error.diag.message_primary
        with ThreadPoolExecutor(max_workers=len(requests)) as pool:
            return list(pool.map(one, requests))

    for turn in range(6):
        results = together(save(person, task, turn, f'device a {turn}'), save(person, task, turn, f'device b {turn}'))
        require(sum(r == 'task_work_conflict' for r in results) == 1 and sum(isinstance(r, dict) for r in results) == 1,
                f'task_submission_save_race:{results}')
        text_saved = work_rows(profile, task)[person['studentId']][2]
        require(text_saved == f'device {"ab"[[isinstance(r, dict) for r in results].index(True)]} {turn}', 'task_submission_lost_save')
    request = submit(person, task, 6, text_saved, str(uuid4()))
    results = together(request, request, request)
    require(sorted(r['replayed'] for r in results) == [False, True, True]
            and len({r['receipt']['id'] for r in results}) == 1, f'task_submission_submit_race:{results}')
    require(work_rows(profile, task) == {person['studentId']: ('submitted', 7, text_saved, 1, 1)}, 'task_submission_duplicate')
    check('two devices cannot overwrite or duplicate one student\'s work')


def check_transition(profile, first, second, peer, task, actions):
    programme = second['programme']
    write = save(peer, task, 0, 'held')
    with profile.connect() as other:
        holder = held(profile, lambda c: c.execute(locks.APPLY, [programme]))
        for request in (*actions, write):
            locks.refused(other, *args(*request))
        close(holder)
        require(peer['studentId'] not in work_rows(profile, task), 'task_submission_write_during_change')
        for request in ((second, TASK, 'open', {'id': task}), write, (second, *actions[4][1:]), (second, *actions[6][1:])):
            holder = held(profile, lambda c: call(c, *request))
            locks.refused(other, locks.APPLY, [programme])
            locks.refused(other, 'SELECT private.ct_gate_global(true)')
            for service in ('delivery', 'review'):
                locks.refused(other, f'SELECT public.service_teacher_task_{service}(%s,%s,%s,%s,%s)',
                              [second['teacherId'], str(uuid4()), 'list', Jsonb({}), Jsonb({})])
            target = str(uuid4())
            common = dict(subjectProgramId=str(programme), unitIds=[str(uuid4())], toReleaseId=target,
                          requestId=str(uuid4()), plannedGrants=[], reason='Isolated lock test', expectedStateSha256='0' * 64)
            for name, direction, source, status in (
                    ('transition', 'forward', str(uuid4()), 'pilot'), ('transition', 'rollback', str(uuid4()), 'pilot'),
                    ('first_activation', 'first_activation', None, 'pilot'), ('promotion', 'promotion', target, 'production')):
                payload = dict(common, direction=direction, fromReleaseId=source, targetStatus=status)
                locks.refused(other, f"SELECT public.service_curriculum_{name}(%s,%s,'aal1','commit',%s)",
                              [first['studentId'], first['session'], Jsonb(payload)])
            # Other programmes stay independent, as they already are for written work.
            with other.transaction(force_rollback=True):
                other.execute(locks.APPLY, [uuid4()])
            close(holder)
        # A write that started before a change commits; the change can then proceed.
        call(other, *write)
        with other.transaction(force_rollback=True):
            other.execute(locks.APPLY, [programme])
    check('student actions exclude curriculum changes at all four commit entries, and teacher task actions')


def check_strict(profile, first, second, task, foreign):
    """Teacher, unknown and malformed requests keep the exclusive lock; access rules are unchanged."""
    context = {'enrollmentId': second['enrollment'], 'curriculumReleaseId': second['release'], 'unitId': second['unit']}
    teaching = {'assignmentId': second['assignment'], 'curriculumReleaseId': second['release'], 'unitId': second['unit']}
    strict = [(second, TASK, 'open', {'id': str(uuid4())}), (second, TASK, 'open', {'id': 'invalid'}), (second, TASK, 'open', {}),
              (second, TASK, 'save', {'id': task}, {**context, 'enrollmentId': str(uuid4())}),
              (second, TASK, 'save', {'id': task}, teaching), (second, TASK, 'unknown', {'id': task}), (second, TASK, None, {'id': task})]
    strict += [(second, name, action, {'id': str(uuid4())}, teaching) for name in (WRITING, RESOURCE)
               for action in ('catalog', 'preview', 'assign', 'list', 'get', 'cancel', 'open')]
    holder = held(profile, lambda c: work.dashboard(c, first))
    with profile.connect() as c:
        for request in strict:
            locks.refused(c, *args(*request))
        for service in ('delivery', 'drafts', 'review', 'sources'):
            locks.refused(c, f'SELECT public.service_teacher_task_{service}(%s,%s,%s,%s,%s)',
                          [second['teacherId'], str(uuid4()), 'list', Jsonb(teaching), Jsonb({})])
        denied(c, 'task_work_unavailable', second, TASK, 'open', {'id': foreign})
        denied(c, 'task_work_unavailable', *save(second, foreign, 0, 'not mine'))
        intruder = {**second, 'studentId': first['studentId'], 'session': first['session']}
        denied(c, 'task_work_unavailable', *save(intruder, task, 0, 'not mine'))
        denied(c, 'resource_forbidden', *save({**second, 'session': first['session']}, task, 0, 'not mine'))
    close(holder)
    check('teacher, unknown and malformed requests stay strict; other students\' work stays inaccessible')


if __name__ == '__main__':
    main()
