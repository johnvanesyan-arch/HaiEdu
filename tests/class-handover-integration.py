#!/usr/bin/env python3
"""Giving a class to another teacher, on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import os
from pathlib import Path
import tempfile
from threading import Barrier
from uuid import uuid4

import psycopg

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('staff_changes', ROOT / 'tests/staff-changes-integration.py')
staff = importlib.util.module_from_spec(spec)
spec.loader.exec_module(staff)
act, task, work, locks, require, check = (staff.teacher_action, staff.task, staff.work, staff.locks, staff.require, staff.check)
call, one, value, execute = staff.call, staff.one, staff.value, staff.execute
DELIVERY, REVIEW, DRAFTS, MATERIAL = act.DELIVERY, act.REVIEW, act.DRAFTS, act.MATERIAL

FORWARD = 'supabase/releases/staff-changes-2/forward.sql'
RESTORE = 'supabase/releases/staff-changes-2/restore.sql'
PREVIEW, HAND_OVER, OFFBOARD = 'service_preview_class_handover_14b', 'service_hand_over_class_14b', 'service_offboard_school_teacher_14b'
NO_CONTEXT = 'written_context_unavailable'
KEPT = ('institutional_class_enrollments', 'learning_sessions', 'attempts', 'written_work', 'written_submissions',
        'teacher_task_deliveries', 'teacher_task_student_work', 'teacher_task_submissions', 'teacher_task_reviews',
        'teacher_task_review_drafts', 'teacher_task_drafts', 'writing_assignments', 'resource_assignments',
        'supplementary_resource_versions')


def p0001(code):
    return 'P0001', code


def join_teacher(profile, admin, school, subject):
    person, email = staff.recipient(profile, confirmed=True)
    staff.accept(profile, person, staff.register(profile, admin, person, email, kind='teacher', school=school, subject=subject))
    member = value(profile, "SELECT id FROM institutional_memberships WHERE person_id=%s AND role='teacher'", [person])
    return {'id': person, 'member': member}


def actor(profile, person, context):
    return {'id': person, 'session': work.new_session(profile, person),
            'context': {'assignmentId': context['assignment'], 'curriculumReleaseId': context['release'], 'unitId': context['unit']}}


def denied(c, code, *request):
    try:
        with c.transaction(force_rollback=True):
            act.call(c, *request)
    except psycopg.Error as error:
        require(error.diag.message_primary == code, f'handover_wrong_error:{request[1:3]}:{error.diag.message_primary}')
    else:
        raise RuntimeError(f'handover_missing_error:{request[1:3]}:{code}')


def kept(profile):
    return [value(profile, staff.DIGEST.format('public.' + table)) for table in KEPT]


def keys(c, mine):
    made = act.call(c, mine, MATERIAL, 'create', {'definition': act.LINK})['material']
    return {'id': made['id'], 'fingerprint': made['fingerprint']}


def publish(c, mine, key):
    for action in ('qa', 'publish'):
        act.call(c, mine, MATERIAL, action, key)


def open_credentials(profile, admin, row):
    """One unused invitation and join code from the teacher, and one invitation from the admin."""
    ids = []
    with profile.connect() as c:
        for table, digest, extra in (('institutional_invitations', 'token_digest', row['teacherId']),
                                     ('institutional_join_codes', 'code_digest', row['teacherId']),
                                     ('institutional_invitations', 'token_digest', admin)):
            invited = table == 'institutional_invitations'
            columns = 'school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,issued_by,expires_at,' + digest
            marks = "%s,%s,%s,%s,%s,%s,now()+interval '1 day',%s"
            args = [*c.execute("""SELECT school_id,academic_year_id,class_id,id,subject_program_id FROM teacher_assignments
                WHERE id=%s""", [row['assignment']]).fetchone(), extra, uuid4().hex * 2]
            if invited:
                columns, marks, args = columns + ',recipient_user_id,invited_role', marks + ",%s,'student'", [*args, row['studentId']]
            ids.append(c.execute(f'INSERT INTO {table}({columns}) VALUES({marks}) RETURNING id', args).fetchone()[0])
    return ids


def run(profile):
    roles, setup, master = staff.prepare(profile)
    locks.package(profile, staff.FORWARD)
    first, second = setup['contexts']
    people = {(a['school'], a['role']): a['id'] for a in roles['accounts'] if a.get('school')}
    admin, stranger = people[second['label'], 'school_admin'], people[first['label'], 'school_admin']
    school = second['school']
    subject = value(profile, """SELECT p.subject_id FROM teacher_assignments a JOIN subject_programs p ON p.id=a.subject_program_id
        WHERE a.id=%s""", [second['assignment']])
    for person in (first, second):
        person['session'] = work.new_session(profile, person['studentId'])
    old = actor(profile, second['teacherId'], second)
    old_member = value(profile, 'SELECT teacher_membership_id FROM teacher_assignments WHERE id=%s', [second['assignment']])

    # Install, failed install and undo.
    before, metadata = staff.digest(profile) + kept(profile), work.signature(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(work.signature(profile) == metadata, 'handover_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    require(staff.digest(profile) + kept(profile) == before, 'handover_install_changed_data')
    installed = work.signature(profile)
    locks.package(profile, RESTORE)
    require(staff.sources(work.signature(profile)) == staff.sources(metadata), 'handover_restore_differs')
    locks.package(profile, FORWARD)
    require(staff.sources(work.signature(profile)) == staff.sources(installed)
            and staff.digest(profile) + kept(profile) == before, 'handover_reinstall_differs')
    check('install is atomic, changes no data and can be undone exactly')

    with profile.connect() as c:
        rights = c.execute("""SELECT p.proname,has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'),
            has_function_privilege('service_role',p.oid,'EXECUTE') FROM pg_proc p WHERE p.proname LIKE '%%class_handover%%'
            OR p.proname='service_hand_over_class_14b' ORDER BY 1""".replace('%%', '%')).fetchall()
        table = c.execute("""SELECT bool_or(has_table_privilege(r,'private.class_handovers','SELECT,INSERT,UPDATE,DELETE'))
            FROM unnest(ARRAY['anon','authenticated','service_role']) r""").fetchone()[0]
        stale = c.execute("""SELECT count(*) FROM private.curriculum_transition_entry_bindings b JOIN pg_proc p ON p.oid=b.function_oid
            WHERE b.guarded_sha256<>encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')""").fetchone()[0]
    require(len(rights) == 5 and not any(r[1] for r in rights) and sum(r[2] for r in rights) == 2 and not table and stale == 0,
            f'handover_rights_wrong:{rights}:{table}:{stale}')
    check('browser roles reach neither the new functions nor the table, and the curriculum guard is current')

    # The old teacher's work: one item waiting, one half reviewed, one returned; own drafts and materials.
    with profile.connect() as c:
        waiting, half, done = (act.deliver(c, old) for _ in range(3))
        sent = {item: act.submit(c, second, item) for item in (waiting, half, done)}
        act.call(c, old, REVIEW, 'save', {'submissionId': sent[half], 'expectedRevision': 0, 'review': act.feedback('returned')})
        act.call(c, old, REVIEW, 'save', {'submissionId': sent[done], 'expectedRevision': 0, 'review': act.feedback('reviewed')})
        act.call(c, old, REVIEW, 'publish', act.new(submissionId=sent[done], expectedRevision=1, review=act.feedback('reviewed')))
        unsent = act.draft(c, old)
        shared, hidden = keys(c, old), keys(c, old)
        publish(c, old, shared)
        revised = act.call(c, old, MATERIAL, 'revise', {**shared, 'definition': {**act.LINK, 'title': 'Private revision'}, 'reason': 'Later'})['material']
    resource = task.assign_resource(profile, second)
    work.assign(profile, second, master)
    with profile.connect() as c:
        writing = c.execute(*work.reads(second)[1]).fetchone()[0]['assignments'][0]['id']
    seen = library(profile, second)
    require(shared['id'] in seen, 'handover_material_missing_before')

    # Who can take the class.
    show = lambda who=admin, where=school, what=second['assignment']: one(profile, PREVIEW, who, where, what)
    give = lambda to, revision, who=admin, where=school, expected=None: call(
        profile, HAND_OVER, who, where, second['assignment'], to, revision, expected=expected)
    require(show()['teachers'] == [], 'handover_unqualified_teacher_offered')
    new = join_teacher(profile, admin, school, subject)
    other_subject = value(profile, "SELECT id FROM subjects WHERE id<>%s AND status='published' LIMIT 1", [subject])
    wrong = join_teacher(profile, admin, school, other_subject) if other_subject else None
    foreign = value(profile, 'SELECT teacher_membership_id FROM teacher_assignments WHERE id=%s', [first['assignment']])
    invitation, code, admins_own = open_credentials(profile, admin, second)
    shown = show()
    require([t['membershipId'] for t in shown['teachers']] == [str(new['member'])] and shown['unusedInvitations'] == 1
            and shown['unusedJoinCodes'] == 1 and shown['students'] >= 1, f'handover_preview_wrong:{shown}')
    for who, where in ((stranger, school), (stranger, first['school']), (admin, first['school']), (old['id'], school),
                       (new['id'], school), (second['studentId'], school), (master, school)):
        call(profile, PREVIEW, who, where, second['assignment'], expected=p0001('class_handover_unavailable'))
        give(new['member'], shown['revision'], who, where, expected=p0001('class_handover_unavailable'))
    for target in filter(None, (old_member, foreign, wrong and wrong['member'], str(uuid4()))):
        give(target, shown['revision'], expected=p0001('class_handover_teacher_unavailable'))
    give(new['member'], '0' * 32, expected=p0001('class_handover_preview_changed'))
    for off, on, args in (("UPDATE profiles SET account_status='suspended' WHERE id=%s", "UPDATE profiles SET account_status='active' WHERE id=%s", [new['id']]),
                          ("UPDATE institutional_memberships SET status='archived' WHERE id=%s", "UPDATE institutional_memberships SET status='active' WHERE id=%s", [new['member']])):
        execute(profile, off, args)
        give(new['member'], shown['revision'], expected=p0001('class_handover_teacher_unavailable'))
        execute(profile, on, args)
        if 'archived' in off:  # Closing access ends the subject as well.
            if not value(profile, "SELECT count(*) FROM teacher_subject_authorizations WHERE teacher_membership_id=%s AND status='active'", args):
                one(profile, 'service_grant_teacher_subject_14b', admin, new['member'], subject)
    check('only the school\'s admin can hand over, and only to an active teacher of that school and subject')

    # A teacher with an open class cannot leave; a stale preview is still reported first.
    preview = one(profile, OFFBOARD, admin, school, old_member, 'preview', 'administrative', None)
    require(preview['openClasses'] >= 1, 'handover_open_classes_not_counted')
    call(profile, OFFBOARD, admin, school, old_member, 'offboard', 'administrative', '0' * 32, expected=p0001('teacher_offboarding_preview_changed'))
    call(profile, OFFBOARD, admin, school, old_member, 'offboard', 'administrative', preview['revision'], expected=p0001('teacher_has_open_classes'))
    call(profile, 'service_end_institutional_membership_14b', admin, old_member, 'administrative', expected=p0001('teacher_has_open_classes'))
    check('ending a teacher\'s work is refused while a class is open')

    # A student's save in progress and a handover never overlap.
    holder = profile.connect()
    holder.execute('BEGIN')
    work.service(holder)
    holder.execute(*task.args(second, task.TASK, 'open', {'id': waiting}))
    give(new['member'], shown['revision'], expected=('55P03', 'curriculum_transition_busy'))
    holder.execute('ROLLBACK')
    holder.close()

    barrier, before = Barrier(2, timeout=30), kept(profile)

    def race(_):
        barrier.wait()
        try:
            return give(new['member'], shown['revision'])[0][0]
        except psycopg.Error as error:
            return error.diag.message_primary
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(race, range(2)))
    won = [r for r in results if isinstance(r, dict)]
    require(all(isinstance(r, dict) or r in ('curriculum_transition_busy', 'class_handover_preview_changed', 'class_handover_teacher_unavailable')
                for r in results) and len(won) <= 1, f'handover_race:{results}')
    if not won:
        give(new['member'], shown['revision'])
    require(kept(profile) == before, 'handover_changed_student_records')
    with profile.connect() as c:
        row = c.execute("""SELECT a.teacher_membership_id,c.teacher_id,a.status,(SELECT count(*) FROM private.class_handovers),
              (SELECT array_agg(handed_over_by) FROM private.class_handovers),
              (SELECT count(*) FROM academic_identity_events WHERE operation='HANDOVER' AND actor_id=%s)
            FROM teacher_assignments a JOIN classes c ON c.id=a.class_id WHERE a.id=%s""", [admin, second['assignment']]).fetchone()
        revoked = [c.execute(f'SELECT revoked_at IS NOT NULL FROM {t} WHERE id=%s', [i]).fetchone()[0] for t, i in (
            ('institutional_invitations', invitation), ('institutional_join_codes', code), ('institutional_invitations', admins_own))]
    require(list(map(str, row[:2])) == [str(new['member']), str(new['id'])] and row[2] == 'active' and row[3] == 1
            and list(map(str, row[4])) == [admin] and row[5] == 1 and revoked == [True, True, False], f'handover_result:{row}:{revoked}')
    check('two simultaneous handovers make one change, and enrolments, sessions, work and results are untouched')

    mine = actor(profile, new['id'], second)
    with profile.connect() as c:
        # The previous teacher loses the class at once.
        for name, action, payload in ((REVIEW, 'queue', {}), (REVIEW, 'open', {'submissionId': sent[waiting]}), (DELIVERY, 'list', {}),
                                      (DRAFTS, 'get', {'id': unsent['id']}), (MATERIAL, 'list', {}), (task.WRITING, 'list', {}),
                                      (task.RESOURCE, 'get', {'id': resource})):
            denied(c, NO_CONTEXT, old, name, action, payload)
        # The new teacher sees all sent work, and none of the previous teacher's unsent work.
        require({e['id'] for e in act.call(c, mine, REVIEW, 'queue', {})['entries']} == {sent[waiting], sent[half]}, 'handover_queue')
        require({waiting, half, done} <= {e['id'] for e in act.call(c, mine, REVIEW, 'deliveries', {})['entries']}, 'handover_deliveries')
        require(act.call(c, mine, DELIVERY, 'get', {'id': waiting}), 'handover_delivery_get')
        require({waiting, half, done} <= {e['id'] for e in listed(act.call(c, mine, DELIVERY, 'list', {}))}, 'handover_delivery_list')
        require(not listed(act.call(c, mine, DRAFTS, 'list', {})), 'handover_drafts_visible')
        denied(c, 'task_draft_unavailable', mine, DRAFTS, 'get', {'id': unsent['id']})
        opened = act.call(c, mine, REVIEW, 'open', {'submissionId': sent[half]})
        require(opened['draft'] == {'revision': 0, 'review': None}, 'handover_unfinished_review_visible')
        # The previous teacher's unfinished review does not block a new one; a published one stays and can be corrected.
        for item, prior, reason in ((half, 0, ''), (done, 1, 'Synthetic correction')):
            review = act.feedback('reviewed', reason)
            act.call(c, mine, REVIEW, 'save', {'submissionId': sent[item], 'expectedRevision': 0, 'review': review})
            result = act.call(c, mine, REVIEW, 'publish', act.new(submissionId=sent[item], expectedRevision=1, review=review))
            require(result['receipt']['version'] == prior + 1 and len(result['submission']['reviews']) == prior + 1, 'handover_review')
        names = c.execute('SELECT array_agg(teacher_id::text ORDER BY version) FROM teacher_task_reviews WHERE submission_id=%s', [sent[done]]).fetchone()[0]
        require(names == [old['id'], str(new['id'])], 'handover_review_author_changed')
        act.call(c, mine, REVIEW, 'cancel', act.new(deliveryId=waiting, reason='Synthetic cancel'))
        for name, item in ((task.WRITING, writing), (task.RESOURCE, resource)):
            require(item in [a['id'] for a in act.call(c, mine, name, 'list', {})['assignments']], 'handover_assignment_list')
            given = act.call(c, mine, name, 'get', {'id': item})['assignment']
            if name == task.WRITING:
                act.call(c, mine, name, 'cancel', {'id': item, 'revision': given['revision'], 'reason': 'Synthetic cancel'})
        activity = c.execute('SELECT private.teacher_assignment_activity(%s,%s)', [mine['id'], mine['session']]).fetchone()[0]
        require(activity['supported'], 'handover_activity')
    check('the new teacher can review, correct, list and cancel earlier work; unsent work stays private')

    with profile.connect() as c:
        # Published materials stay with the class; the private revision neither shows nor blocks.
        found = {m['id'] for m in act.call(c, mine, MATERIAL, 'list', {})['materials']}
        require(shared['id'] in found and not found & {hidden['id'], revised['id']}, 'handover_material_list')
        denied(c, 'resource_unavailable', mine, MATERIAL, 'get', {'id': revised['id']})
        detail = act.call(c, mine, MATERIAL, 'get', {'id': shared['id']})
        require('Private revision' not in str(detail) and len(detail['history']) == 1
                and 'revised' not in [e['event'] for e in detail['events']], 'handover_private_revision_leaked')
        made = act.call(c, mine, MATERIAL, 'revise', {**shared, 'definition': {**act.LINK, 'title': 'New version'}, 'reason': 'Update'})['material']
        require(made['version'] == 3, 'handover_material_version')
        publish(c, mine, {'id': made['id'], 'fingerprint': made['fingerprint']})
        denied(c, 'resource_conflict', mine, MATERIAL, 'withdraw', {**shared, 'reason': 'Old version'})
    now = library(profile, second)
    require(made['id'] in now and seen - {shared['id']} <= now, 'handover_student_lost_material')
    with profile.connect() as c:
        next_task = act.deliver(c, mine)
        act.submit(c, second, next_task)
        activity = c.execute('SELECT private.teacher_assignment_activity(%s,%s)', [mine['id'], mine['session']]).fetchone()[0]
        require(activity['counts']['custom'] == 1, 'handover_activity_count')
        require(c.execute(work.DASHBOARD,
                          [second[k] for k in ('studentId', 'session', 'enrollment', 'release', 'unit')]).fetchone()[0], 'handover_student_dashboard')
    check('students keep every published material and go on working')

    # The other school and other classes are unaffected; the lists agree.
    entries = {str(r[1]): r for r in call(profile, 'service_list_school_teachers_14b', admin, school)}
    has = lambda member: [k for k in entries[str(member)][7] if k['assignmentId'] == second['assignment']]
    require(has(new['member']) and has(new['member'])[0]['canHandOver'] is True and not has(old_member), 'handover_roster')

    # With no other class open, the old teacher can now leave.
    execute(profile, """UPDATE classes SET is_active=false WHERE id IN (SELECT class_id FROM teacher_assignments
        WHERE teacher_membership_id=%s)""", [old_member])
    preview = one(profile, OFFBOARD, admin, school, old_member, 'preview', 'administrative', None)
    require(preview['openClasses'] == 0, 'handover_closed_class_counted')
    with profile.connect() as c, c.transaction(force_rollback=True):
        work.service(c)
        ended = c.execute(f'SELECT public.{OFFBOARD}(%s,%s,%s,%s,%s,%s)',
                          [admin, school, old_member, 'offboard', 'administrative', preview['revision']]).fetchone()[0]
        require(ended['ended'], 'handover_teacher_cannot_leave')
        require(c.execute('SELECT status FROM teacher_assignments WHERE id=%s', [second['assignment']]).fetchone()[0] == 'active',
                'handover_class_ended')
    check('after the handover the previous teacher can leave and the class goes on')

    # Handing back corrects a mistake, and everyone keeps their own drafts.
    shown = show()
    give(old_member, shown['revision'])
    with profile.connect() as c:
        require(act.call(c, old, DRAFTS, 'get', {'id': unsent['id']}), 'handover_back_draft')
        mine_again = act.call(c, old, REVIEW, 'open', {'submissionId': sent[half]})
        require(mine_again['draft']['revision'] == 1 and len(mine_again['submission']['reviews']) == 1, 'handover_back_review')
        denied(c, NO_CONTEXT, mine, REVIEW, 'queue', {})
        for statement in ('UPDATE private.class_handovers SET handed_over_at=now()', 'DELETE FROM private.class_handovers'):
            try:
                with c.transaction():
                    c.execute(statement)
            except psycopg.Error as error:
                require(error.diag.message_primary == 'class_handover_immutable', 'handover_history_wrong_error')
            else:
                raise RuntimeError('handover_history_editable')
    require(value(profile, 'SELECT count(*) FROM private.class_handovers') == 2, 'handover_history')
    check('a wrong handover is corrected by handing the class back, and the history cannot be edited')

    execute(profile, 'UPDATE classes SET is_active=false WHERE id=(SELECT class_id FROM teacher_assignments WHERE id=%s)', [second['assignment']])
    call(profile, PREVIEW, admin, school, second['assignment'], expected=p0001('class_handover_unavailable'))
    preview = one(profile, OFFBOARD, admin, school, old_member, 'preview', 'administrative', None)
    require(preview['openClasses'] == 0, 'handover_closed_class_counted')
    check('a closed class is not handed over and does not keep a teacher')
    locks.package(profile, RESTORE, expected=p0001('class_handover_restore_has_handovers'))
    check('undo refuses once a class was handed over')


def listed(result):
    return next(v for v in result.values() if isinstance(v, list))


def library(profile, person):
    student = {'id': person['studentId'], 'session': person['session'], 'context': {
        'enrollmentId': person['enrollment'], 'curriculumReleaseId': person['release'], 'unitId': person['unit']}}
    with profile.connect() as c:
        return {m['id'] for m in act.call(c, student, MATERIAL, 'list', {})['materials']}


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-class-handover-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
