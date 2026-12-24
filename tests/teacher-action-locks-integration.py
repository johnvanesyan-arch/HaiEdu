#!/usr/bin/env python3
"""Teacher action lock regression on an owned local stack; no target/DSN is accepted."""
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
spec = importlib.util.spec_from_file_location('task_submission', ROOT / 'tests/task-submission-locks-integration.py')
task = importlib.util.module_from_spec(spec)
spec.loader.exec_module(task)
work, locks, managed, require, check, held, close = (
    task.work, task.locks, task.managed, task.require, task.check, task.held, task.close)

FORWARD = 'supabase/releases/sprint-18-teacher-action-locks/forward.sql'
RESTORE = 'supabase/releases/sprint-18-teacher-action-locks/restore.sql'
DRAFTS, DELIVERY, REVIEW, SOURCES = ('service_teacher_task_' + s for s in ('drafts', 'delivery', 'review', 'sources'))
MATERIAL, COMMENTS = 'service_supplementary_resources', 'service_teacher_feedback'
LINK = {'title': 'Synthetic link', 'description': 'Disposable fixture', 'purpose': 'reading', 'format': 'link',
        'url': 'https://example.org/fixture', 'locale': 'en', 'sourceReference': 'Synthetic author',
        'rightsConfirmed': True, 'assessmentSafe': True}


def new(**extra):
    return {'requestId': str(uuid4()), **extra}


def definition(**source):
    return {'schemaVersion': 'teacher-task-v1', 'title': 'Synthetic teacher task', 'instructions': 'Explain the fictional choice.',
            'source': source or {'kind': 'text', 'text': 'Synthetic source.'}, 'response': {'kind': 'text'},
            'assessment': {'kind': 'feedback'}}


def feedback(decision, reason=''):
    return {'decision': decision, 'feedback': 'Synthetic feedback.', 'scores': {}, 'reason': reason}


def teacher(profile, context):
    return {'id': context['teacherId'], 'session': work.new_session(profile, context['teacherId']),
            'context': {'assignmentId': context['assignment'], 'curriculumReleaseId': context['release'], 'unitId': context['unit']}}


def args(actor, name, action, payload, context=None):
    context = actor['context'] if context is None else context
    aal = ["aal1"] if name == MATERIAL else []
    return (f"SELECT public.{name}({','.join(['%s'] * (5 + len(aal)))})",
            [actor['id'], actor['session'], *aal, action, Jsonb(context), Jsonb(payload)])


def call(c, *request):
    return c.execute(*args(*request)).fetchone()[0]


def attempt(c, query):
    """Return (outcome, value). Only the lock conflict and declared service errors are outcomes."""
    try:
        with c.transaction():
            c.execute("SET LOCAL statement_timeout='20s'")
            work.service(c)
            return 'ok', c.execute(*query).fetchone()[0]
    except psycopg.Error as error:
        if (error.sqlstate, error.diag.message_primary) == locks.BUSY:
            return 'busy', None
        if error.sqlstate == 'P0001':
            return error.diag.message_primary, None
        raise  # Deadlocks, timeouts and database errors always fail the test.


def together(profile, *queries):
    barrier = Barrier(len(queries), timeout=30)

    def one(query):
        with profile.connect() as c:
            barrier.wait()
            return attempt(c, query)
    with ThreadPoolExecutor(max_workers=len(queries)) as pool:
        return list(pool.map(one, queries))


def draft(c, actor, value=None):
    return call(c, actor, DRAFTS, 'create', new(definition=value or definition()))['draft']


def send(c, actor, made):
    preview = call(c, actor, DELIVERY, 'preview', {'id': made['id']})
    return new(id=made['id'], expectedRevision=made['revision'], definition=made['definition'],
               rosterFingerprint=preview['rosterFingerprint'], mode='class', enrollmentIds=[])


def deliver(c, actor):
    return call(c, actor, DELIVERY, 'assign', send(c, actor, draft(c, actor)))['delivery']['id']


def submit(c, person, item):
    task.call(c, *task.save(person, item, 0, 'answer'))
    return task.call(c, *task.submit(person, item, 1, 'answer'))['receipt']['id']


def attach(c, actor):
    """A draft whose source PDF metadata is ready."""
    made = draft(c, actor, definition(kind='pdf'))
    file = call(c, actor, SOURCES, 'reserve', new(draftId=made['id'], sha256='a' * 64, bytes=10))
    call(c, actor, SOURCES, 'ready', {'id': file['id']})
    value = definition(kind='pdf', attachmentId=file['id'])
    return call(c, actor, DRAFTS, 'save', {'id': made['id'], 'expectedRevision': 1, 'definition': value})['draft'], file['id']


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-teacher-action-') as temp:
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
    for package in (locks.FORWARD, work.FORWARD):
        locks.package(profile, package)
    locks.package(profile, FORWARD, expected=('P0001', 'teacher_action_lock_guard_drift'))
    locks.package(profile, task.FORWARD)
    for person in (first, second):
        person['session'] = work.new_session(profile, person['studentId'])
    people = [second, *[task.enrol(profile, second, creator) for _ in range(8)]]
    work.assign(profile, second, admin['id'])
    material = task.assign_resource(profile, second)
    mine, other = teacher(profile, second), teacher(profile, first)
    with profile.connect() as c:
        writing = c.execute(*work.reads(second)[1]).fetchone()[0]['assignments'][0]['id']
        written_task = str(c.execute('SELECT task_version_id FROM writing_assignments WHERE id=%s', [writing]).fetchone()[0])
        made = draft(c, mine)
        delivery = deliver(c, mine)
        submission = submit(c, second, delivery)
        source, _ = attach(c, mine)
    # Everyday requests from each service, with read and write actions.
    actions = [
        (mine, DRAFTS, 'list', {}), (mine, DRAFTS, 'get', {'id': made['id']}), (mine, DRAFTS, 'create', new(definition=definition())),
        (mine, DELIVERY, 'list', {}), (mine, DELIVERY, 'preview', {'id': made['id']}), (mine, DELIVERY, 'get', {'id': delivery}),
        (mine, SOURCES, 'open', {'id': source['definition']['source']['attachmentId']}),
        (mine, REVIEW, 'queue', {}), (mine, REVIEW, 'deliveries', {}), (mine, REVIEW, 'open', {'submissionId': submission}),
        (mine, REVIEW, 'save', {'submissionId': submission, 'expectedRevision': 0, 'review': feedback('returned')}),
        *[(mine, name, action, {}) for name in (task.WRITING, task.RESOURCE) for action in ('catalog', 'list')],
        (mine, task.WRITING, 'preview', {'taskId': written_task}), (mine, task.WRITING, 'get', {'id': writing}),
        (mine, task.RESOURCE, 'get', {'id': material}),
        (mine, MATERIAL, 'contexts', {}, {}), (mine, MATERIAL, 'list', {}), (mine, MATERIAL, 'create', {'definition': LINK}),
        (mine, COMMENTS, 'snippets', {}, {}),
        (mine, COMMENTS, 'save_snippet', {'id': str(uuid4()), 'expectedRevision': 0, 'title': 'Synthetic', 'body': 'Comment', 'archived': False}, {})]
    library = {'id': second['studentId'], 'session': second['session'], 'context': {
        'enrollmentId': second['enrollment'], 'curriculumReleaseId': second['release'], 'unitId': second['unit']}}
    actions += [(library, MATERIAL, 'list', {}), (library, MATERIAL, 'contexts', {}, {})]

    holder = held(profile, lambda c: work.dashboard(c, first))
    with profile.connect() as c:
        for request in actions:
            locks.refused(c, *args(*request))
    locks.package(profile, FORWARD, expected=('55P03', 'teacher_action_lock_install_busy'))
    close(holder)
    # The other direction: a teacher action refuses a student's save.
    write = task.args(*task.save(people[1], delivery, 0, 'answer'))
    holder = held(profile, lambda c: call(c, mine, REVIEW, 'queue', {}))
    with profile.connect() as c:
        locks.refused(c, *write)
    close(holder)
    with profile.connect() as c:
        lessons = [deliver(c, mine), deliver(c, mine)]
    before = lesson(profile, people, [mine, other], lessons[0])
    require(before['teacherRefused'] > 0, 'teacher_action_conflict_not_reproduced')
    check(f'original conflict reproduced for all {len(actions)} requests; lesson with {len(people)} students and 2 teachers: {before}')

    start = work.signature(profile)
    locks.package(profile, FORWARD, expected=('P0001', 'forced_late_abort'), late_failure=True)
    require(work.signature(profile) == start, 'teacher_action_partial_install')
    locks.package(profile, FORWARD)
    installed = work.signature(profile)
    require(sum(a != b for a, b in zip(start[0], installed[0], strict=True)) == 16 and start[1] == installed[1]
            and sum(a != b for a, b in zip(start[2], installed[2], strict=True)) == 16, 'teacher_action_catalogue_change')
    locks.package(profile, task.RESTORE, expected=(
        'P0001', 'task_submission_lock_source_drift: private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)'))
    require(work.signature(profile) == installed, 'teacher_action_undo_order')
    check('install is atomic, changes only sixteen functions and blocks an out-of-order undo')

    after = lesson(profile, people, [mine, other], lessons[1])
    require(after['teacherRefused'] == after['studentRefused'] == 0 and after['submitted'] == len(people), f'teacher_action_still_refused:{after}')
    check(f'the same lesson completes with no refusals and every answer stored once: {after}')
    holder = held(profile, lambda c: call(c, mine, REVIEW, 'queue', {}))
    with profile.connect() as c, c.transaction(force_rollback=True):
        require(c.execute(*write).fetchone()[0]['work'], 'teacher_action_blocks_student')
    close(holder)
    holder = held(profile, lambda c: work.dashboard(c, first))
    with profile.connect() as c:
        for request in actions:
            with c.transaction(force_rollback=True):
                work.service(c)
                require(call(c, *request), 'teacher_action_empty_result')
    check_workflow(profile, mine, second, written_task, writing)
    close(holder)
    check_races(profile, mine, second)
    check_transition(profile, first, second, mine, actions, made)
    check_strict(profile, first, mine, other, admin, delivery, submission, made)

    for package in (RESTORE, task.RESTORE, work.RESTORE):
        locks.package(profile, package)
        if package == RESTORE:
            require(work.signature(profile) == start, 'teacher_action_restore_drift')
    check('undo is exact and the earlier undos then work')


def lesson(profile, people, teachers, item, rounds=6):
    """Students work and load dashboards while two teachers author, assign and review."""
    barrier = Barrier(len(people) * 2 + len(teachers), timeout=60)

    def student(person):
        refused, revision, sent = 0, 0, False
        with profile.connect() as c:
            for turn in range(rounds):
                barrier.wait()
                outcomes = [attempt(c, task.args(person, task.TASK, 'open', {'id': item}))[0],
                            attempt(c, task.args(*task.save(person, item, revision, f'draft {turn}')))[0]]
                require(set(outcomes) <= {'ok', 'busy'}, f'teacher_action_student_outcome:{outcomes}')
                refused += outcomes.count('busy')
                if outcomes[1] == 'ok':
                    revision, last = revision + 1, f'draft {turn}'
            if revision:
                sent = attempt(c, task.args(*task.submit(person, item, revision, last)))[0] == 'ok'
                refused += not sent
        return person['studentId'], refused, sent, ('submitted' if sent else 'draft', revision + sent, last, int(sent), int(sent)) if revision else None

    def reader(person):
        refused = 0
        with profile.connect() as c:
            for _ in range(rounds):
                barrier.wait()
                for query in [(work.DASHBOARD, [person[k] for k in ('studentId', 'session', 'enrollment', 'release', 'unit')]), *work.reads(person)]:
                    refused += attempt(c, query)[0] == 'busy'
        return refused

    def author(actor):
        done = refused = 0

        def run_action(*request):
            nonlocal done, refused
            outcome, value = attempt(c, args(actor, *request))
            require(outcome in ('ok', 'busy'), f'teacher_action_outcome:{request[:2]}:{outcome}')
            done, refused = done + (outcome == 'ok'), refused + (outcome == 'busy')
            return value
        with profile.connect() as c:
            for _ in range(rounds):
                barrier.wait()
                made = run_action(DRAFTS, 'create', new(definition=definition()))
                if made:
                    made = made['draft']
                    run_action(DRAFTS, 'get', {'id': made['id']})
                    shown = run_action(DELIVERY, 'preview', {'id': made['id']})
                    if shown:
                        sent = run_action(DELIVERY, 'assign', new(
                            id=made['id'], expectedRevision=1, definition=made['definition'], mode='class', enrollmentIds=[],
                            rosterFingerprint=shown['rosterFingerprint']))
                        if sent:
                            run_action(REVIEW, 'cancel', new(deliveryId=sent['delivery']['id'], reason='Synthetic cancel'))
                for name, action in ((REVIEW, 'queue'), (task.WRITING, 'list'), (task.RESOURCE, 'catalog'), (MATERIAL, 'list')):
                    run_action(name, action, {})
        return done, refused

    with ThreadPoolExecutor(max_workers=len(people) * 2 + len(teachers)) as pool:
        readers, authors = [pool.submit(reader, p) for p in people], [pool.submit(author, t) for t in teachers]
        results = list(pool.map(student, people))
        reads = sum(r.result() for r in readers)
        teaching = [a.result() for a in authors]
    require(task.work_rows(profile, item) == {who: row for who, _, _, row in results if row}, 'teacher_action_saved_work_mismatch')
    return {'teacherDone': sum(t[0] for t in teaching), 'teacherRefused': sum(t[1] for t in teaching),
            'studentRefused': sum(r[1] for r in results) + reads, 'submitted': sum(r[2] for r in results)}


def check_workflow(profile, mine, person, written_task, writing):
    """The full teaching cycle during another dashboard."""
    with profile.connect() as c:
        pdf, file = attach(c, mine)
        call(c, mine, DELIVERY, 'assign', send(c, mine, pdf))
        copy = call(c, mine, DRAFTS, 'copy', new(id=pdf['id'], expectedRevision=pdf['revision']))['draft']
        require(copy['definition']['source']['attachmentId'] == file, 'teacher_action_copy')
        item = deliver(c, mine)
        sent = submit(c, person, item)
        for number, decision in enumerate(('returned', 'reviewed'), 1):
            review = feedback(decision)
            call(c, mine, REVIEW, 'save', {'submissionId': sent, 'expectedRevision': 0, 'review': review})
            request = new(submissionId=sent, expectedRevision=1, review=review)
            require([call(c, mine, REVIEW, 'publish', request)['replayed'] for _ in range(2)] == [False, True], 'teacher_action_publish')
            if decision == 'returned':
                task.call(c, *task.save(person, item, 3, 'improved'))
                sent = task.call(c, *task.submit(person, item, 4, 'improved'))['receipt']['id']
        require(task.work_rows(profile, item)[person['studentId']][:2] == ('reviewed', 6), 'teacher_action_review_state')
        made = call(c, mine, MATERIAL, 'create', {'definition': LINK})['material']
        key = {'id': made['id'], 'fingerprint': made['fingerprint']}
        for action in ('qa', 'publish'):
            call(c, mine, MATERIAL, action, key)
        # A class cannot hold the same writing task twice, so end the first assignment.
        call(c, mine, task.WRITING, 'cancel', {'id': writing, 'revision': 1, 'reason': 'Synthetic cancel'})
        for name, chosen, shown in ((task.RESOURCE, {'materialId': made['id']}, 'material'), (task.WRITING, {'taskId': written_task}, 'task')):
            preview = call(c, mine, name, 'preview', chosen)
            given = call(c, mine, name, 'assign', new(**chosen, fingerprint=preview[shown]['fingerprint'], mode='class',
                                                      rosterFingerprint=preview['rosterFingerprint']))['assignment']
            ended = call(c, mine, name, 'cancel', {'id': given['id'], 'revision': given['revision'], 'reason': 'Synthetic cancel'})
            require(ended['assignment']['status'] == 'canceled', 'teacher_action_cancel')
        call(c, mine, MATERIAL, 'withdraw', {**key, 'reason': 'Synthetic withdrawal'})
    check('create, attach, assign, return, resubmit, review, cancel and withdraw all complete during a dashboard')


def check_races(profile, mine, person):
    """Real simultaneous actions keep one correct result and never deadlock."""
    with profile.connect() as c:
        for turn in range(6):
            # Cancel against save and submit: the student write is either complete or refused as locked.
            item = deliver(c, mine)
            task.call(c, *task.save(person, item, 0, 'answer'))
            cancel, write = together(profile, args(mine, REVIEW, 'cancel', new(deliveryId=item, reason='Synthetic')),
                                     task.args(*(task.submit(person, item, 1, 'answer') if turn % 2 else task.save(person, item, 1, 'changed'))))
            require(cancel[0] == 'ok' and write[0] in ('ok', 'task_work_locked'), f'teacher_action_cancel_race:{cancel[0]}:{write[0]}')
            expected = ('draft', 1, 'answer', 0, 0) if write[0] != 'ok' else ('submitted', 2, 'answer', 1, 1) if turn % 2 else ('draft', 2, 'changed', 0, 0)
            require(task.work_rows(profile, item) == {person['studentId']: expected}, 'teacher_action_cancel_state')
            require(attempt(c, task.args(*task.save(person, item, expected[1], 'late')))[0] == 'task_work_locked', 'teacher_action_write_after_cancel')

            # The same send twice gives one task; a second send to the same class is refused.
            made = draft(c, mine)
            request = send(c, mine, made)
            results = together(profile, *[args(mine, DELIVERY, 'assign', r) for r in (request, request, {**request, 'requestId': str(uuid4())})])
            good = [value for outcome, value in results if outcome == 'ok']
            require({o for o, _ in results} <= {'ok', 'assignment_already_assigned'} and good
                    and len({v['delivery']['id'] for v in good}) == 1, f'teacher_action_assign_race:{[r[0] for r in results]}')
            require(c.execute("""SELECT count(*) FROM teacher_task_deliveries d JOIN teacher_task_versions v ON v.id=d.task_version_id
                WHERE v.draft_id=%s""", [made['id']]).fetchone()[0] == 1, 'teacher_action_duplicate_delivery')

            # Publishing twice, while the student tries to edit, gives one review.
            item = deliver(c, mine)
            sent, review = submit(c, person, item), feedback('returned')
            call(c, mine, REVIEW, 'save', {'submissionId': sent, 'expectedRevision': 0, 'review': review})
            publish = args(mine, REVIEW, 'publish', new(submissionId=sent, expectedRevision=1, review=review))
            one, two, edit = together(profile, publish, publish, task.args(*task.save(person, item, 3, 'improved')))
            require(one[0] == two[0] == 'ok' and one[1]['receipt']['id'] == two[1]['receipt']['id']
                    and edit[0] in ('ok', 'task_work_locked'), f'teacher_action_publish_race:{one[0]}:{two[0]}:{edit[0]}')
            require(task.work_rows(profile, item)[person['studentId']][:3] == (
                ('returned', 4, 'improved') if edit[0] == 'ok' else ('returned', 3, 'answer')), 'teacher_action_publish_state')

        # Opening and confirming the PDF locks file then draft; saving and sending lock draft then file.
        made, file = attach(c, mine)
        for turn in range(12):
            value = {**made['definition'], 'title': f'Synthetic title {turn}'}
            results = together(profile, args(mine, DRAFTS, 'save', {'id': made['id'], 'expectedRevision': made['revision'], 'definition': value}),
                               args(mine, SOURCES, 'open', {'id': file}), args(mine, SOURCES, 'ready', {'id': file}),
                               args(mine, DELIVERY, 'preview', {'id': made['id']}))
            require([r[0] for r in results] == ['ok'] * 4, f'teacher_action_author_race:{[r[0] for r in results]}')
            made = results[0][1]['draft']
        # Two tabs saving one draft: one succeeds and the other is told it is stale.
        results = together(profile, *[args(mine, DRAFTS, 'save', {'id': made['id'], 'expectedRevision': made['revision'],
                           'definition': {**made['definition'], 'title': f'Tab {n}'}}) for n in range(2)])
        require(sorted(r[0] for r in results) == ['ok', 'task_draft_conflict'], f'teacher_action_draft_race:{results}')
    check('cancel, send, publish and draft races keep one correct result with no deadlock')


def check_transition(profile, first, second, mine, actions, made):
    programme = second['programme']
    with profile.connect() as c:
        writes = [(mine, DELIVERY, 'assign', send(c, mine, draft(c, mine))),
                  (mine, REVIEW, 'cancel', new(deliveryId=deliver(c, mine), reason='Synthetic'))]
        holder = held(profile, lambda h: h.execute(locks.APPLY, [programme]))
        for request in (*actions, *writes):
            locks.refused(c, *args(*request))
        close(holder)
        for index, request in enumerate((*actions, *writes)):
            holder = held(profile, lambda h: call(h, *request))
            locks.refused(c, locks.APPLY, [programme])
            # Class, roster, account, privacy and unknown-scope writers still wait for teacher actions.
            locks.refused(c, 'SELECT private.ct_gate_global(true)')
            if index >= len(actions):
                target = str(uuid4())
                common = dict(subjectProgramId=str(programme), unitIds=[str(uuid4())], toReleaseId=target, requestId=str(uuid4()),
                              plannedGrants=[], reason='Isolated lock test', expectedStateSha256='0' * 64)
                for name, direction, source, status in (
                        ('transition', 'forward', str(uuid4()), 'pilot'), ('transition', 'rollback', str(uuid4()), 'pilot'),
                        ('first_activation', 'first_activation', None, 'pilot'), ('promotion', 'promotion', target, 'production')):
                    locks.refused(c, f"SELECT public.service_curriculum_{name}(%s,%s,'aal1','commit',%s)", [
                        first['studentId'], first['session'], Jsonb(dict(common, direction=direction, fromReleaseId=source, targetStatus=status))])
            close(holder)
        with c.transaction(force_rollback=True):
            c.execute(locks.APPLY, [programme])
    check('teacher actions exclude curriculum changes and unknown-scope writers in both orders')


def check_strict(profile, first, mine, other, admin, delivery, submission, made):
    scope = mine['context']
    administrator = {'id': admin['id'], 'session': work.new_session(profile, admin['id'])}
    broken = [{k: v for k, v in scope.items() if k != missing} for missing in scope]
    broken += [{**scope, key: value} for key in scope for value in (str(uuid4()), 'invalid', None)]
    broken.append({**scope, 'enrollmentId': str(uuid4())})
    strict = [(mine, name, 'list', {}, context) for name in (DRAFTS, DELIVERY, REVIEW, SOURCES, task.WRITING, task.RESOURCE, MATERIAL)
              for context in broken]
    # Platform materials are shared across schools and keep the exclusive lock.
    strict += [(administrator, MATERIAL, action, {}, {k: v for k, v in scope.items() if k != 'assignmentId'}) for action in ('list', 'create')]
    strict += [(mine, task.WRITING, 'preview', {'taskId': str(uuid4())})]
    holder = held(profile, lambda c: work.dashboard(c, first))
    with profile.connect() as c:
        for request in strict:
            locks.refused(c, *args(*request))
        for name, action, payload in ((DRAFTS, 'get', {'id': made['id']}), (DELIVERY, 'get', {'id': delivery}),
                                      (REVIEW, 'open', {'submissionId': submission}), (MATERIAL, 'list', {})):
            for request in ((other, name, action, payload, scope), ({**mine, 'session': other['session']}, name, action, payload)):
                outcome = attempt(c, args(*request))[0]
                require(outcome in ('written_context_unavailable', 'resource_forbidden'), f'teacher_action_foreign_access:{name}:{outcome}')
        for name, action, payload, message in ((DRAFTS, 'get', {'id': made['id']}, 'task_draft_unavailable'),
                                               (DELIVERY, 'get', {'id': delivery}, 'assignment_unavailable'),
                                               (REVIEW, 'open', {'submissionId': submission}, 'task_review_unavailable'),
                                               (REVIEW, 'cancel', new(deliveryId=delivery, reason='Not mine'), 'task_review_unavailable')):
            outcome = attempt(c, args(other, name, action, payload))[0]
            require(outcome == message, f'teacher_action_foreign_item:{name}:{outcome}')
    close(holder)
    check('malformed, unknown and shared-material requests stay strict; other teachers\' work stays inaccessible')


if __name__ == '__main__':
    main()
