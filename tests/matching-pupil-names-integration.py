#!/usr/bin/env python3
"""Pupils of one class with the same name, on an owned local stack; no target/DSN is accepted."""
import importlib.util
import os
from pathlib import Path
import re
import tempfile
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('class_handover', ROOT / 'tests/class-handover-integration.py')
handover = importlib.util.module_from_spec(spec)
spec.loader.exec_module(handover)
staff, act, task, work, locks, require, check = (handover.staff, handover.act, handover.task, handover.work,
                                                 handover.locks, handover.require, handover.check)
value, execute, p0001 = staff.value, staff.execute, handover.p0001
FORWARD = 'supabase/releases/matching-pupil-names/forward.sql'
RESTORE = 'supabase/releases/matching-pupil-names/restore.sql'
CODED = re.compile(r'^(.+) · № ([0-9A-F]{4}|[0-9A-F]{12})$')


def second_pupil(profile, person):
    """Enrol a fictional pupil in the same class by copying the first pupil's rows."""
    new, _ = staff.recipient(profile, confirmed=True)
    with profile.connect() as c:
        c.execute("UPDATE profiles SET role='student',account_status='active' WHERE id=%s", [new])
        member = c.execute("""INSERT INTO institutional_memberships SELECT (jsonb_populate_record(m,
            jsonb_build_object('id',gen_random_uuid(),'person_id',%s::text))).* FROM institutional_memberships m
            WHERE m.id=(SELECT student_membership_id FROM institutional_class_enrollments WHERE id=%s) RETURNING id""",
                           [new, person['enrollment']]).fetchone()[0]
        invitation = c.execute("""INSERT INTO institutional_invitations SELECT (jsonb_populate_record(i,
            jsonb_build_object('id',gen_random_uuid(),'recipient_user_id',%s::text,'token_digest',%s::text))).* FROM institutional_invitations i
            WHERE i.id=(SELECT invitation_id FROM institutional_class_enrollments WHERE id=%s) RETURNING id""",
                               [new, uuid4().hex * 2, person['enrollment']]).fetchone()[0]
        enrollment = c.execute("""INSERT INTO institutional_class_enrollments SELECT (jsonb_populate_record(e,
            jsonb_build_object('id',gen_random_uuid(),'student_id',%s::text,'student_membership_id',%s::text,'invitation_id',%s::text))).*
            FROM institutional_class_enrollments e WHERE e.id=%s RETURNING id""", [new, str(member), str(invitation), person['enrollment']]).fetchone()[0]
    return {**person, 'studentId': new, 'enrollment': str(enrollment), 'session': work.new_session(profile, new)}


def shown(profile, mine, class_id, items):
    """Every name the teacher's pages receive, by place."""
    with profile.connect() as c:
        call = lambda *request: act.call(c, mine, *request)
        rows = c.execute('SELECT public.service_teacher_dashboard_rows(%s,%s,%s,%s)',
                         [mine['id'], mine['session'], class_id, mine['context']['assignmentId']]).fetchone()[0]
        today = c.execute('SELECT private.service_teacher_workspace(%s,%s)', [mine['id'], mine['session']]).fetchone()[0]
        activity = c.execute('SELECT private.teacher_assignment_activity(%s,%s)', [mine['id'], mine['session']]).fetchone()[0]
        names = lambda entries: sorted({e['studentName'] for e in entries})
        return {
            'class list': sorted(p['display_name'] for p in rows['studentProfiles']),
            'send': names(call(act.DELIVERY, 'preview', {'id': items['draft']})['roster']),
            'sent': names(call(act.DELIVERY, 'get', {'id': items['delivery']})['delivery']['recipients']),
            'review list': names(call(act.REVIEW, 'queue', {})['entries']),
            'review': sorted(call(act.REVIEW, 'open', {'submissionId': s})['submission']['studentName'] for s in items['submissions']),
            'writing sent': names(call(task.WRITING, 'get', {'id': items['writing']})['recipients']),
            'material sent': names(call(task.RESOURCE, 'get', {'id': items['resource']})['recipients']),
            'writing review': names(call('service_written_work', 'queue', {})['queue']),
            'writing open': sorted(call('service_written_work', 'inspect', {'workId': w})['studentName'] for w in items['written']),
            'today': names(today['queue']),
            'activity': names(e for e in activity['items'] if e['source'] == 'custom'),
            'activity writing': names(e for e in activity['items'] if e['source'] == 'course'),
        }


def run(profile):
    roles, setup, master = staff.prepare(profile)
    locks.package(profile, staff.FORWARD)
    locks.package(profile, handover.FORWARD)
    first, second = setup['contexts']
    first_pupil = second
    first_pupil['session'] = work.new_session(profile, second['studentId'])
    other = second_pupil(profile, first_pupil)
    pupils = [first_pupil, other]
    for person, name in zip(pupils, ('Անի Փորձնական', 'Մարի Փորձնական')):
        execute(profile, 'UPDATE profiles SET display_name=%s WHERE id=%s', [name, person['studentId']])
    mine = handover.actor(profile, second['teacherId'], second)
    class_id = value(profile, 'SELECT class_id FROM teacher_assignments WHERE id=%s', [second['assignment']])

    with profile.connect() as c:
        draft, delivery = act.draft(c, mine)['id'], act.deliver(c, mine)
        submissions = [act.submit(c, person, delivery) for person in pupils]
    resource = task.assign_resource(profile, second)
    work.assign(profile, second, master)
    with profile.connect() as c:
        writing = act.call(c, mine, task.WRITING, 'list', {})['assignments'][0]['id']
    # Course writing that needs no completed diagnostic.
    definition = work.managed.module('matching_names_seed', 'tests/curriculum-work-integration.py').seed_task(
        profile, second, master, 'matching-pupil-names', baseline=False)
    written = [submit_writing(profile, person, definition) for person in pupils]
    items = {'draft': draft, 'delivery': delivery, 'submissions': submissions, 'writing': writing, 'resource': resource, 'written': written}
    before = shown(profile, mine, class_id, items)
    require(all(names == ['Անի Փորձնական', 'Մարի Փորձնական'] for names in before.values()), f'names_fixture:{before}')

    data, metadata = staff.digest(profile) + handover.kept(profile), work.signature(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(work.signature(profile) == metadata, 'names_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    require(shown(profile, mine, class_id, items) == before, 'names_changed_without_a_match')
    check('different names look exactly as before in every place a teacher reads them')

    # Same name, written with other spacing and letter case.
    execute(profile, 'UPDATE profiles SET display_name=%s WHERE id=%s', ['անի  Փորձնական', other['studentId']])
    after = shown(profile, mine, class_id, items)
    expected = after['class list']
    require(len(expected) == 2 and all(CODED.match(n) for n in expected)
            and len({CODED.match(n)[2] for n in expected}) == 2, f'names_not_told_apart:{after}')
    require(all(names == expected for names in after.values()), f'names_differ_between_places:{after}')
    raw = [str(p['studentId'])[:4].upper() for p in pupils]
    require(not any(code in n for code in raw for n in expected), 'names_show_account_id')
    check('two pupils with one name get the same short codes in all twelve places')

    # A pupil who left still has work there, so both stay distinguishable; other classes are unaffected.
    execute(profile, "UPDATE institutional_class_enrollments SET status='ended',valid_to=now(),ended_by=%s,end_reason='administrative' WHERE id=%s",
            [mine['id'], other['enrollment']])
    with profile.connect() as c:
        kept = c.execute('SELECT private.classroom_pupil_name(%s,%s)', [class_id, first_pupil['studentId']]).fetchone()[0]
        elsewhere = c.execute("""SELECT private.classroom_pupil_name((SELECT class_id FROM teacher_assignments WHERE id=%s),%s)""",
                              [first['assignment'], other['studentId']]).fetchone()[0]
        rights = c.execute("""SELECT has_function_privilege(r,'private.classroom_pupil_name(uuid,uuid)','EXECUTE')
            FROM unnest(ARRAY['anon','authenticated','service_role']) WITH ORDINALITY x(r,n) ORDER BY n""").fetchall()
        stale = c.execute("""SELECT count(*) FROM private.curriculum_transition_entry_bindings b JOIN pg_proc p ON p.oid=b.function_oid
            WHERE b.guarded_sha256<>encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')""").fetchone()[0]
    require(kept in expected and elsewhere == 'անի  Փորձնական', f'names_scope:{kept}:{elsewhere}')
    require([r[0] for r in rights] == [False, False, True] and stale == 0, f'names_rights:{rights}:{stale}')
    check('codes stay after a pupil leaves, stop at the class, and browsers cannot call the function')

    data = staff.digest(profile) + handover.kept(profile)
    installed = work.signature(profile)
    locks.package(profile, RESTORE)
    require(staff.sources(work.signature(profile)) == staff.sources(metadata), 'names_restore_differs')
    locks.package(profile, FORWARD)
    require(staff.sources(work.signature(profile)) == staff.sources(installed)
            and staff.digest(profile) + handover.kept(profile) == data, 'names_reinstall_differs')
    locks.package(profile, FORWARD, expected=('42723', 'function "classroom_pupil_name" already exists with same argument types'))
    check('install is atomic, changes no data and can be undone exactly')


def submit_writing(profile, person, definition):
    student = {'id': person['studentId'], 'session': person['session'], 'context': {
        'enrollmentId': person['enrollment'], 'curriculumReleaseId': person['release'], 'unitId': person['unit']}}
    text = 'This is a fictional written answer with enough words for the synthetic task to accept it today.'
    with profile.connect() as c:
        saved = act.call(c, student, 'service_written_work', 'save', {'taskId': definition, 'expectedRevision': 0, 'text': text})
        act.call(c, student, 'service_written_work', 'submit',
                 {'taskId': definition, 'expectedRevision': saved['work']['revision'], 'text': text})
        return saved['work']['id']


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-matching-names-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
