#!/usr/bin/env python3
"""Next school year, moving pupils up and moving schools, on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import os
from pathlib import Path
import tempfile
from threading import Barrier
from uuid import UUID, uuid4

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('matching_names', ROOT / 'tests/matching-pupil-names-integration.py')
names = importlib.util.module_from_spec(spec)
spec.loader.exec_module(names)
handover, staff, work, locks, require, check = names.handover, names.staff, names.work, names.locks, names.require, names.check
call, one, value, execute, p0001 = staff.call, staff.one, staff.value, staff.execute, handover.p0001
FORWARD = 'supabase/releases/school-years-1/forward.sql'
RESTORE = 'supabase/releases/school-years-1/restore.sql'
PREPARE, START, PUPILS, PLACE = ('service_prepare_school_year_v1', 'service_start_school_year_v1',
                                 'service_school_pupils_v1', 'service_place_school_pupils_v1')
CHOICES, ADD, MINE = 'service_class_pupil_choices_v1', 'service_add_class_pupils_v1', 'service_student_school_place_v1'
OFFERS, OFFER, CLOSE, ACCEPT = ('service_school_transfers_v1', 'service_offer_school_transfer_v1',
                                'service_close_school_transfer_v1', 'service_accept_school_transfer_v1')
TABLES = ('school_pupil_places', 'school_pupil_place_history', 'school_list_enrollments', 'school_transfers')
UNAVAILABLE = p0001('school_year_unavailable')


def day(profile, offset):
    return value(profile, 'SELECT current_date+%s', [offset])


def school_admin(profile, master, school, subject=None):
    person, email = staff.recipient(profile, confirmed=True)
    staff.accept(profile, person, staff.register(profile, master, person, email, school=school))
    return person


def run(profile):
    roles, setup, master = staff.prepare(profile)
    for package in (staff.FORWARD, handover.FORWARD, names.FORWARD):
        locks.package(profile, package)
    first, second = setup['contexts']
    people = {(a['school'], a['role']): a['id'] for a in roles['accounts'] if a.get('school')}
    admin, other_admin = people[second['label'], 'school_admin'], people[first['label'], 'school_admin']
    school, other = second['school'], first['school']
    for person in (first, second):
        person['session'] = work.new_session(profile, person['studentId'])

    before, metadata = staff.digest(profile) + handover.kept(profile), work.signature(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(work.signature(profile) == metadata, 'years_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    installed = work.signature(profile)
    locks.package(profile, RESTORE)
    require(staff.sources(work.signature(profile)) == staff.sources(metadata), 'years_restore_differs')
    locks.package(profile, FORWARD)
    require(staff.sources(work.signature(profile)) == staff.sources(installed)
            and staff.digest(profile) + handover.kept(profile) == before, 'years_reinstall_differs')
    with profile.connect() as c:
        rights = c.execute("""SELECT p.proname,has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'),
            has_function_privilege('service_role',p.oid,'EXECUTE') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE p.proname = ANY(%s) OR (n.nspname='private' AND p.proname ~ '^(school_(pupil|year|list)|previous_school|keep_school)')""",
                           [[PREPARE, START, PUPILS, PLACE, CHOICES, ADD, MINE, OFFERS, OFFER, CLOSE, ACCEPT]]).fetchall()
        reach = [c.execute("""SELECT bool_or(has_table_privilege(r,%s,'SELECT,INSERT,UPDATE,DELETE'))
            FROM unnest(ARRAY['anon','authenticated','service_role']) r""", ['private.' + t]).fetchone()[0] for t in TABLES]
        stale = c.execute("""SELECT count(*) FROM private.curriculum_transition_entry_bindings b JOIN pg_proc p ON p.oid=b.function_oid
            WHERE b.guarded_sha256<>encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')""").fetchone()[0]
    require(len(rights) == 18 and not any(r[1] for r in rights) and sum(r[2] for r in rights) == 11 and not any(reach) and stale == 0,
            f'years_rights:{rights}:{reach}:{stale}')
    check('install is atomic, changes no data and no released function, can be undone, and browsers reach none of it')

    # The class is called by its grade and letter, so the school list can read both.
    class_id, old_year, grade = (value(profile, f'SELECT {column} FROM classes c JOIN teacher_assignments a ON a.class_id=c.id WHERE a.id=%s',
                                       [second['assignment']]) for column in ('c.id', 'c.academic_year_id', 'c.grade_id'))
    number = value(profile, 'SELECT grade_number FROM grades WHERE id=%s', [grade])
    # The fixture publishes the next grade too; move it away so that the next grade has no published subject.
    execute(profile, 'UPDATE grades SET grade_number=12 WHERE grade_number=%s', [number + 1])
    execute(profile, """INSERT INTO grades(id,grade_number,label_hy) SELECT gen_random_uuid(),n,n||'-րդ դասարան' FROM generate_series(1,12) n
        WHERE NOT EXISTS(SELECT 1 FROM grades g WHERE g.grade_number=n)""")
    up = value(profile, 'SELECT id FROM grades WHERE grade_number=%s', [number + 1])
    execute(profile, 'UPDATE classes SET name=%s WHERE id=%s', [f'{number}Ա', class_id])
    # The fixture pupil also has a class of another grade; without it the grade is unambiguous.
    execute(profile, "UPDATE institutional_class_enrollments SET status='revoked' WHERE student_id=%s AND id<>%s",
            [second['studentId'], second['enrollment']])
    group = [second] + [names.second_pupil(profile, second) for _ in range(4)]
    for index, person in enumerate(group):
        execute(profile, 'UPDATE profiles SET display_name=%s WHERE id=%s', [f'Աշակերտ {index}', person['studentId']])
        person['member'] = str(value(profile, 'SELECT student_membership_id FROM institutional_class_enrollments WHERE id=%s', [person['enrollment']]))
    # Any other fixture year of this school belongs to the past.
    execute(profile, "UPDATE academic_years SET starts_on=current_date-600,ends_on=current_date-300,status='closed' WHERE school_id=%s AND id<>%s", [school, old_year])
    execute(profile, 'UPDATE academic_years SET starts_on=current_date-200,ends_on=current_date+5 WHERE id=%s', [old_year])
    past = value(profile, 'SELECT count(*) FROM academic_years WHERE school_id=%s', [school])

    # Preparing early.
    make = lambda who=admin, year=None, label='Next year', a=20, b=300, where=school, expected=None: call(
        profile, PREPARE, who, where, year, label, day(profile, a), day(profile, b), expected=expected)
    for who, where in ((other_admin, school), (admin, other), (second['teacherId'], school), (second['studentId'], school), (master, school)):
        make(who, where=where, expected=UNAVAILABLE)
    make(a=0, expected=UNAVAILABLE)
    make(b=430, expected=UNAVAILABLE)
    make(a=3, expected=p0001('school_year_overlap'))
    year = make()[0][0]
    make(expected=p0001('school_year_already_prepared'))
    require(make(year=year, label='Next year 2', a=15)[0][0] == year, 'years_edit')
    make(who=other_admin, year=year, expected=UNAVAILABLE)
    require(value(profile, 'SELECT count(*) FROM academic_years WHERE school_id=%s', [school]) == past + 1, 'years_count')
    call(profile, 'service_create_teacher_class_14b', second['teacherId'],
         value(profile, 'SELECT teacher_membership_id FROM teacher_assignments WHERE id=%s', [second['assignment']]), year,
         value(profile, 'SELECT subject_program_id FROM teacher_assignments WHERE id=%s', [second['assignment']]), 'Too early', expected=UNAVAILABLE)
    check('only the school\'s admin prepares one next year; it can be corrected, overlaps nothing and opens nothing early')

    listed = lambda y=year, who=admin, where=school: one(profile, PUPILS, who, where, y)
    row = lambda person, y=year: next(p for p in listed(y)['pupils'] if p['membershipId'] == person['member'])
    shown = listed()
    require(len(shown['pupils']) == 5 and all(p['fromGradeId'] == str(grade) and p['fromLabel'] == 'Ա' and p['outcome'] is None
            and p['version'] == 0 for p in shown['pupils']), f'years_list:{shown["pupils"]}')
    ready = {g['number']: g['ready'] for g in shown['grades']}
    require(ready[number] is True and ready[number + 1] is False and shown['previousYear']['id'] == str(old_year), f'years_ready:{ready}')
    for who, where in ((other_admin, school), (admin, other), (second['teacherId'], school)):
        call(profile, PUPILS, who, where, year, expected=UNAVAILABLE)
        call(profile, PLACE, who, where, year, Jsonb([{'membershipId': second['member'], 'version': 0, 'outcome': 'leaving'}]), expected=UNAVAILABLE)
    change = lambda person, version, outcome='grade', to=None, label='': {
        'membershipId': person['member'], 'version': version, 'outcome': outcome, 'gradeId': to and str(to), 'classLabel': label}
    place = lambda *changes, y=year, expected=None: call(profile, PLACE, admin, school, y, Jsonb(list(changes)), expected=expected)
    promoted, repeated, leaver, undecided, late = group
    place(change(promoted, 0, to=up, label=' ա '), change(repeated, 0, to=grade, label='Բ'), change(leaver, 0, 'leaving'),
          change(undecided, 0, to=up))
    require([row(p)['outcome'] for p in group] == ['promoted', 'repeated', 'leaving', 'promoted', None], 'years_outcomes')
    require(row(promoted)['classLabel'] == 'Ա' and row(promoted)['gradeId'] == str(up), 'years_label')
    place(change(promoted, 0, to=grade), expected=p0001('school_place_changed'))
    place(change(repeated, 1, to=up), change(promoted, 9, to=up), expected=p0001('school_place_changed'))
    require(row(repeated)['outcome'] == 'repeated', 'years_partial_save')
    place(change(undecided, 1, None))
    require(row(undecided)['outcome'] is None and value(profile, 'SELECT count(*) FROM private.school_pupil_place_history') == 1, 'years_undo')
    for bad in ({**change(late, 0), 'gradeId': str(uuid4())}, change(late, 0, 'other'), change(late, 0, to=up, label='x' * 13), change(late, 0, to=up, label='<b>')):
        place(bad, expected=p0001('school_place_invalid'))
    require(value(profile, 'SELECT count(*) FROM institutional_class_enrollments WHERE status=%s AND class_id=%s', ['active', class_id]) == 5,
            'years_early_effect')
    check('each pupil is moved up, kept in the grade, marked as leaving or left undecided; two admins cannot overwrite each other')

    # Someone who joins by invitation after the decisions is on the list, not silently missing.
    joined = names.second_pupil(profile, second)
    joined['member'] = str(value(profile, 'SELECT student_membership_id FROM institutional_class_enrollments WHERE id=%s', [joined['enrollment']]))
    require(row(joined)['outcome'] is None and row(joined)['fromLabel'] == 'Ա', 'years_late_joiner_missing')
    start = lambda count, who=admin, expected=None: call(profile, START, who, school, year, count, expected=expected)
    start(3, expected=p0001('school_year_still_open'))
    execute(profile, 'UPDATE academic_years SET ends_on=current_date-1 WHERE id=%s', [old_year])
    start(2, expected=p0001('school_place_changed'))
    start(3, who=other_admin, expected=UNAVAILABLE)
    evidence = handover.kept(profile)[1:]
    barrier = Barrier(2, timeout=30)

    def race(run_one):
        barrier.wait()
        try:
            return run_one()
        except psycopg.Error as error:
            return error.diag.message_primary
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(race, [lambda: start(3)[0][0]] * 2))
    won = [r for r in results if isinstance(r, dict)] or [start(3)[0][0]]
    require(len(won) == 1 and won[0] == {'started': True, 'left': 1, 'undecided': 3}, f'years_start:{results}')
    states = dict(profile_rows(profile, 'SELECT id,status FROM academic_years WHERE school_id=%s', [school]))
    require(states[old_year] == 'closed' and states[value_uuid(year)] == 'active', f'years_states:{states}')
    require(value(profile, 'SELECT starts_on=current_date FROM academic_years WHERE id=%s', [year]), 'years_start_date')
    require([value(profile, 'SELECT status FROM institutional_memberships WHERE id=%s', [p['member']]) for p in group]
            == ['active', 'active', 'ended', 'active', 'active'] and handover.kept(profile)[1:] == evidence, 'years_start_effects')
    check('two starts make one change: the old year closes, leavers lose access, and all work and results stay')

    # The new year: the teacher opens a class and adds the pupils the school placed in that grade.
    teacher, member = second['teacherId'], value(profile, 'SELECT teacher_membership_id FROM teacher_assignments WHERE id=%s', [second['assignment']])
    program = value(profile, 'SELECT subject_program_id FROM teacher_assignments WHERE id=%s', [second['assignment']])
    new_class = one(profile, 'service_create_teacher_class_14b', teacher, member, year, program, f'{number}Բ')
    assignment = value(profile, 'SELECT id FROM teacher_assignments WHERE class_id=%s', [new_class])
    choices = lambda who=teacher, klass=new_class, given=assignment: one(profile, CHOICES, who, klass, given)
    require([(p['membershipId'], p['classLabel'], p['otherClass']) for p in choices()] == [(repeated['member'], 'Բ', None)], f'years_choices:{choices()}')
    place(change(joined, 0, to=grade, label='Բ'), change(late, 0, to=up, label='Բ'))
    require(row(joined)['outcome'] == 'repeated' and len(choices()) == 2, 'years_place_after_start')
    place(change(undecided, 0, 'leaving'), expected=p0001('school_place_invalid'))
    for who, klass, given in ((admin, new_class, assignment), (first['teacherId'], new_class, assignment),
                              (teacher, class_id, second['assignment']), (teacher, new_class, second['assignment'])):
        call(profile, CHOICES, who, klass, given, expected=p0001('teacher_class_unavailable'))
        call(profile, ADD, who, klass, given, [repeated['member']], expected=p0001('teacher_class_unavailable'))
    foreign = value(profile, 'SELECT student_membership_id FROM institutional_class_enrollments WHERE id=%s', [first['enrollment']])
    require(one(profile, ADD, teacher, new_class, assignment, [promoted['member'], str(foreign), leaver['member']]) == 0, 'years_added_wrong_pupil')
    add = lambda: one(profile, ADD, teacher, new_class, assignment, [repeated['member'], joined['member'], repeated['member']])
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(race, [add] * 2))
    added = sum(r for r in results if isinstance(r, int)) or add()
    require(added == 2 and add() == 0 and choices() == [], f'years_add:{results}')
    enrolled = value(profile, 'SELECT id FROM institutional_class_enrollments WHERE class_id=%s AND student_membership_id=%s', [new_class, repeated['member']])
    require(value(profile, 'SELECT count(*) FROM private.school_list_enrollments') == 2 and value(
        profile, 'SELECT count(*) FROM institutional_invitations WHERE class_id=%s AND used_at IS NULL', [new_class]) == 0, 'years_add_records')
    with profile.connect() as c:
        work.service(c)
        session = work.new_session(profile, repeated['studentId'])
        seen = c.execute('SELECT public.service_student_learning_navigation(%s,%s)', [repeated['studentId'], session]).fetchone()[0]['contexts']
    require({x['enrollmentId'] for x in seen} == {str(enrolled)}, f'years_navigation:{seen}')
    second_class = one(profile, 'service_create_teacher_class_14b', teacher, member, year, program, f'{number}Գ')
    second_assignment = value(profile, 'SELECT id FROM teacher_assignments WHERE class_id=%s', [second_class])
    require({p['otherClass'] for p in choices(klass=second_class, given=second_assignment)} == {f'{number}Բ'}, 'years_other_class')
    check('the class\'s own teacher adds only pupils placed in its grade, once each, without e-mails, and they can start learning')

    mine = one(profile, MINE, promoted['studentId'])
    require(mine['gradeNumber'] == number + 1 and mine['classLabel'] == 'Ա' and mine['gradeReady'] is False, f'years_student:{mine}')
    require(one(profile, MINE, undecided['studentId'])['gradeNumber'] is None and one(profile, MINE, leaver['studentId']) is None, 'years_student_other')
    check('a pupil moved to a grade with no published subject is told the grade, and gets no old-grade course')

    # Moving to another school.
    execute(profile, 'UPDATE academic_years SET starts_on=current_date-200,ends_on=current_date+100 WHERE school_id=%s', [other])
    code = value(profile, 'SELECT school_code FROM schools WHERE id=%s', [other])
    mover = repeated
    offer = lambda who=admin, where=school, person=mover, to=code, expected=None: call(profile, OFFER, who, where, person['member'], to, expected=expected)
    for who, where in ((other_admin, school), (other_admin, other), (admin, other), (teacher, school)):
        offer(who, where, expected=p0001('school_transfer_unavailable'))
    offer(to='NO-SUCH', expected=p0001('school_transfer_school_unknown'))
    offer(to=value(profile, 'SELECT school_code FROM schools WHERE id=%s', [school]), expected=p0001('school_transfer_school_unknown'))
    offer(person=leaver, expected=p0001('school_transfer_unavailable'))
    made = offer(to=f' {code.lower()} ')[0][0]
    offer(expected=p0001('school_transfer_already_offered'))
    incoming = one(profile, OFFERS, other_admin, other)['incoming']
    require(len(incoming) == 1 and set(incoming[0]) == {'id', 'schoolName', 'offeredAt', 'expiresAt'}, f'years_offer_tells_too_much:{incoming}')
    require(row(mover, year)['transferOffered'] and one(profile, OFFERS, admin, school)['outgoing'][0]['reference'] == made['reference'], 'years_outgoing')
    call(profile, OFFERS, admin, other, expected=p0001('school_transfer_unavailable'))
    accept = lambda who=other_admin, where=other, ref=made['reference'], item=made['id'], expected=None: call(
        profile, ACCEPT, who, where, item, ref, expected=expected)
    accept(admin, school, expected=p0001('school_transfer_unavailable'))
    accept(admin, other, expected=p0001('school_transfer_unavailable'))
    # One person who administers both schools cannot do both halves.
    both = school_admin(profile, master, school)
    execute(profile, "INSERT INTO institutional_memberships(school_id,person_id,role,valid_from,status) VALUES(%s,%s,'school_admin',now(),'active')", [other, both])
    accept(both, expected=p0001('school_transfer_second_admin_required'))
    require(accept(ref='0000000000')[0][0] == {'accepted': False, 'open': True}, 'years_wrong_reference')
    call(profile, CLOSE, admin, school, made['id'])
    accept(expected=p0001('school_transfer_unavailable'))
    made = offer()[0][0]
    for attempt in range(10):
        last = accept(ref='0000000000', item=made['id'])[0][0]
    require(last == {'accepted': False, 'open': False}, 'years_guessing_not_stopped')
    made = offer()[0][0]
    require(call(profile, CLOSE, other_admin, other, made['id'])[0][0], 'years_decline')
    made = offer()[0][0]
    execute(profile, "UPDATE private.school_transfers SET offered_at=now()-interval '15 days',expires_at=now()-interval '1 day' WHERE id=%s", [made['id']])
    accept(ref=made['reference'], item=made['id'], expected=p0001('school_transfer_unavailable'))
    require(one(profile, OFFERS, other_admin, other)['incoming'] == [], 'years_expired_offer_shown')
    made = offer()[0][0]
    check('an offer names no pupil, needs the code and a second admin, stops guessing, and can be cancelled, declined or expire')

    evidence = handover.kept(profile)[1:]
    spaced = made['reference'][:5].lower() + '-' + made['reference'][5:]
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(race, [lambda: accept(ref=spaced, item=made['id'])[0][0]] * 2))
    won = [r for r in results if isinstance(r, dict)] or [accept(ref=spaced, item=made['id'])[0][0]]
    require(len(won) == 1 and won[0]['accepted'], f'years_accept:{results}')
    with profile.connect() as c:
        members = dict(c.execute("SELECT school_id::text,status FROM institutional_memberships WHERE person_id=%s", [mover['studentId']]).fetchall())
        active = c.execute("SELECT count(*) FROM institutional_class_enrollments WHERE student_id=%s AND status='active'", [mover['studentId']]).fetchone()[0]
    require(members == {str(school): 'ended', str(other): 'active'} and active == 0 and handover.kept(profile)[1:] == evidence, f'years_moved:{members}')
    require(mover['member'] not in {p['membershipId'] for p in listed()['pupils']}, 'years_origin_still_lists')
    other_year = value(profile, "SELECT id FROM academic_years WHERE school_id=%s AND status='active'", [other])
    arrived = [p for p in one(profile, PUPILS, other_admin, other, other_year)['pupils'] if p['membershipId'] == won[0]['membershipId']]
    require(len(arrived) == 1 and arrived[0]['gradeId'] is None and arrived[0]['fromGradeId'] is None, f'years_arrival:{arrived}')
    require(one(profile, OFFERS, admin, school)['outgoing'][0]['status'] == 'accepted', 'years_outgoing_done')
    check('two acceptances make one move: the pupil changes school, and work, results and the old grade stay with the first school')

    # Removing a pupil's account removes these records too.
    with profile.connect() as c, c.transaction(force_rollback=True):
        for statement, args in (('DELETE FROM learning_sessions WHERE student_id=%s', [mover['studentId']]),
                                ('DELETE FROM institutional_class_enrollments WHERE student_id=%s', [mover['studentId']]),
                                ('DELETE FROM institutional_invitations WHERE recipient_user_id=%s', [mover['studentId']]),
                                ('DELETE FROM institutional_memberships WHERE person_id=%s', [mover['studentId']])):
            c.execute(statement, args)
        left = [c.execute(f'SELECT count(*) FROM private.{table} WHERE {column}=%s', [mover['member']]).fetchone()[0]
                for table, column in (('school_pupil_places', 'membership_id'), ('school_pupil_place_history', 'membership_id'),
                                      ('school_transfers', 'from_membership_id'))]
    require(left == [0, 0, 0], f'years_erasure:{left}')
    locks.package(profile, RESTORE, expected=p0001('school_years_restore_in_use'))
    check('a pupil\'s records here go with the account, and undo refuses once a school has used the package')


def profile_rows(profile, query, args):
    with profile.connect() as c:
        return c.execute(query, args).fetchall()


def value_uuid(item):
    return item if not isinstance(item, str) else UUID(item)


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-school-years-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
