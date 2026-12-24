#!/usr/bin/env python3
"""Staff invitation and subject changes on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import importlib.util
import secrets
import tempfile
from threading import Barrier

import psycopg

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('teacher_action', ROOT / 'tests/teacher-action-locks-integration.py')
teacher_action = importlib.util.module_from_spec(spec)
spec.loader.exec_module(teacher_action)
task, work, locks, managed, require, check = (getattr(teacher_action, name) for name in
                                             ('task', 'work', 'locks', 'managed', 'require', 'check'))
from fresh_baseline_stack import request  # noqa: E402  (path set by the shared fixtures)

FORWARD = 'supabase/releases/staff-changes-1/forward.sql'
RESTORE = 'supabase/releases/staff-changes-1/restore.sql'
REFUSED = ('P0001', 'staff_invite_unavailable')
DIGEST = """SELECT md5(coalesce(string_agg(row::text,'|' ORDER BY row::text),''))
    FROM (SELECT to_jsonb(t) AS row FROM {} t) rows"""
DATA = ('profiles', 'schools', 'institutional_memberships', 'teacher_subject_authorizations',
        'teacher_assignments', 'classes', 'staff_account_provisioning', 'academic_identity_events')


def call(profile, name, *args, expected=None):
    """Call one service function the way the Edge Functions do."""
    marks = ','.join(['%s'] * len(args))
    try:
        with profile.connect() as c, c.transaction():
            work.service(c)
            rows = c.execute(f'SELECT * FROM public.{name}({marks})', args).fetchall()
    except psycopg.Error as error:
        if expected and (error.sqlstate, error.diag.message_primary) == expected:
            return None
        raise
    require(expected is None, 'staff_expected_refusal_missing:' + name)
    return rows


def one(profile, name, *args):
    return call(profile, name, *args)[0][0]


def value(profile, query, args=()):
    with profile.connect() as c:
        return c.execute(query, args).fetchone()[0]


def execute(profile, query, args=()):
    with profile.connect() as c:
        c.execute(query, args)


def invite_email(profile, email):
    return request(profile.stack['auth'], 'POST', '/invite', {'email': email}, profile.stack['serviceToken'])


def recipient(profile, *, confirmed=False):
    email = secrets.token_hex(8) + '@example.invalid'
    status, user = invite_email(profile, email)
    require(status == 200, 'staff_local_invite_failed')
    if confirmed:
        confirm(profile, user['id'])
    return user['id'], email


def confirm(profile, person):
    status, _ = request(profile.stack['auth'], 'PUT', '/admin/users/' + person, {'email_confirm': True}, profile.stack['serviceToken'])
    require(status == 200, 'staff_local_confirm_failed')


def expire(profile, invitation):
    execute(profile, """UPDATE staff_account_provisioning SET created_at=now()-interval '8 days',
        expires_at=now()-interval '1 day' WHERE id=%s""", [invitation])


def age(profile, person):
    with profile.auth_connection() as c:
        c.execute("UPDATE auth.users SET created_at=now()-interval '8 days' WHERE id=%s", [person])


def register(profile, actor, person, email, *, school=None, subject=None, name=None, kind='school_admin', expected=None):
    args = [actor, person, email, kind, school, subject, name, None]
    rows = call(profile, 'service_register_staff_invite_14b', *args, expected=expected)
    return rows and rows[0][0]


def accept(profile, person, invitation, expected=None):
    rows = call(profile, 'service_accept_staff_invite_14b', person, invitation, expected=expected)
    return rows and rows[0][0]


def digest(profile):
    return [value(profile, DIGEST.format('public.' + table)) for table in DATA]


def sources(signature):
    return sorted((name, row['prosrc'], str(row['proacl'])) for name, row in signature[0])


def prepare(profile):
    roles = managed.core.seed_roles(profile, assessment_files=True)
    setup = managed.core.seed_revision_contexts(profile, roles)
    admin = managed.core.work.erasure.create_global_admin(profile)['id']
    with profile.deploy() as c, c.transaction():
        c.execute('SET LOCAL search_path=pg_catalog')
        for row in json.loads((ROOT / managed.MANIFEST).read_text())['localInstallOrder']:
            c.execute((ROOT / row['path']).read_text())
    for package in (locks.FORWARD, work.FORWARD, task.FORWARD, teacher_action.FORWARD):
        locks.package(profile, package)
    return roles, setup, admin


def run(profile):
    roles, setup, master = prepare(profile)
    people = {(a['school'], a['role']): a['id'] for a in roles['accounts'] if a.get('school')}
    schools = {row['label']: row for row in roles['schools']}
    school, other = schools['A']['school'], schools['B']['school']
    admin, teacher, student = (people['A', role] for role in ('school_admin', 'teacher', 'student'))

    # On the previous source, the three gaps this package closes.
    person, email = recipient(profile)
    register(profile, master, person, email, school=school, expected=REFUSED)
    legacy = register(profile, master, person, email, name='Synthetic new school')
    expire(profile, legacy)
    age(profile, person)
    register(profile, master, person, email, name='Synthetic new school', expected=REFUSED)
    check('previous source refuses a second admin and a lapsed address')

    before, metadata = digest(profile), work.signature(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=('P0001', 'forced_late_abort'))
    require(work.signature(profile) == metadata, 'staff_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    require(digest(profile) == before, 'staff_install_changed_data')
    locks.package(profile, FORWARD, expected=('P0001', 'staff_changes_constraint_drift'))
    installed = work.signature(profile)
    locks.package(profile, RESTORE)
    require(digest(profile) == before, 'staff_restore_changed_data')
    locks.package(profile, FORWARD)
    require(sources(work.signature(profile)) == sources(installed), 'staff_reinstall_differs')
    check('install is atomic, changes no data, refuses a second run and can be undone')

    with profile.connect() as c:
        rights = c.execute("""SELECT p.oid::regprocedure::text,
            has_function_privilege('anon',p.oid,'EXECUTE'),has_function_privilege('authenticated',p.oid,'EXECUTE'),
            has_function_privilege('service_role',p.oid,'EXECUTE') FROM pg_proc p
            WHERE p.proname IN ('staff_reinvite_eligible','open_subject_classes','service_find_staff_reinvite_14b')
            ORDER BY 1""").fetchall()
        stale = c.execute("""SELECT count(*) FROM private.curriculum_transition_entry_bindings b JOIN pg_proc p ON p.oid=b.function_oid
            WHERE p.proname IN ('service_accept_staff_invite_14b','service_revoke_teacher_subject_14b')
            AND b.guarded_sha256<>encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')""").fetchone()[0]
    require(len(rights) == 3 and all(row[1:3] == (False, False) for row in rights)
            and sum(row[3] for row in rights) == 1 and stale == 0, 'staff_function_rights_wrong')
    check('browser roles cannot call the new functions and the curriculum guard is current')

    invitations(profile, master, admin, teacher, student, school, other, schools['A']['subject'], person, email, legacy)
    subjects(profile, admin, people['B', 'school_admin'], schools['A'])
    opened_meanwhile(profile, admin, schools['A'], teacher)
    policy(profile, schools)
    locks.package(profile, RESTORE, expected=('P0001', 'staff_changes_restore_has_school_admin_invitations'))
    check('undo refuses once an admin was invited to an existing school')


def invitations(profile, master, admin, teacher, student, school, other, subject, lapsed, lapsed_email, legacy):
    # A second admin for an existing school.
    second, second_email = recipient(profile)
    for actor in (admin, teacher, student):
        register(profile, actor, second, second_email, school=school, expected=REFUSED)
    register(profile, master, second, second_email, school=secrets.token_hex(16), expected=REFUSED)
    register(profile, master, second, second_email, school=school, name='Synthetic', expected=REFUSED)
    register(profile, master, second, second_email, expected=REFUSED)
    invitation = register(profile, master, second, second_email, school=school)
    listed = [row for row in call(profile, 'service_list_staff_invites_14b', master) if row[0] == invitation]
    require(len(listed) == 1 and str(listed[0][5]) == school, 'staff_invitation_not_listed')
    require(not [row for row in call(profile, 'service_list_staff_invites_14b', admin) if row[0] == invitation],
            'staff_admin_invitation_visible_to_school_admin')
    accept(profile, second, invitation, expected=REFUSED)
    confirm(profile, second)
    accept(profile, student, invitation, expected=REFUSED)
    counts = 'SELECT count(*) FROM schools'
    admins = "SELECT count(*) FROM institutional_memberships WHERE school_id=%s AND role='school_admin' AND status='active'"
    held, first = value(profile, counts), value(profile, admins, [school])
    barrier = Barrier(2, timeout=30)

    def race(_):
        barrier.wait()
        try:
            return accept(profile, second, invitation)
        except psycopg.Error as error:
            return error.diag.message_primary
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(race, range(2)))
    done = [row for row in results if isinstance(row, dict)]
    # Two at once can both be told the platform is busy; the Edge Function then asks again.
    require(all(isinstance(row, dict) or row in ('curriculum_transition_busy', REFUSED[1]) for row in results), 'staff_acceptance_race_error')
    if not done:
        done = [accept(profile, second, invitation)]
    accept(profile, second, invitation, expected=REFUSED)
    require(len(done) == 1 and done[0]['schoolId'] == school, 'staff_second_admin_not_joined_once')
    require(value(profile, counts) == held and value(profile, admins, [school]) == first + 1, 'staff_second_admin_wrong_scope')
    require(value(profile, 'SELECT role::text FROM profiles WHERE id=%s', [second]) == 'school_admin'
            and value(profile, 'SELECT private.active_school_admin_14b(%s,%s)', [second, school])
            and not value(profile, 'SELECT private.active_school_admin_14b(%s,%s)', [second, other])
            and value(profile, 'SELECT private.active_school_admin_14b(%s,%s)', [admin, school]), 'staff_second_admin_wrong_rights')
    require(value(profile, "SELECT count(*) FROM academic_identity_events WHERE row_id=%s AND operation='SCHOOL_ADMIN_ACCOUNT_ACTIVATION'",
                  [second]) == 1, 'staff_second_admin_not_recorded')
    check('a second admin joins only that school, once, beside the first admin')

    # The new school path and an ordinary teacher still work.
    owner, owner_email = recipient(profile, confirmed=True)
    joined = accept(profile, owner, register(profile, master, owner, owner_email, name='Synthetic fresh school'))
    require(value(profile, counts) == held + 1 and joined['schoolId'] != school, 'staff_new_school_missing')
    person, email = recipient(profile, confirmed=True)
    accept(profile, person, register(profile, admin, person, email, kind='teacher', school=school, subject=subject))
    require(value(profile, 'SELECT role::text FROM profiles WHERE id=%s', [person]) == 'teacher', 'staff_teacher_missing')
    check('new school and teacher invitations still work')

    # An inviter who lost the right cannot be the reason somebody joins.
    late, late_email = recipient(profile, confirmed=True)
    waiting = register(profile, second, late, late_email, kind='teacher', school=school, subject=subject)
    execute(profile, "UPDATE profiles SET account_status='suspended' WHERE id=%s", [second])
    accept(profile, late, waiting, expected=REFUSED)
    execute(profile, "UPDATE profiles SET account_status='active' WHERE id=%s", [second])
    check('an invitation stops working when its sender loses the right')

    # Invite again: lapsed.
    renew = 'service_claim_staff_invite_resend_14b'
    for actor in (admin, teacher, student):
        require(call(profile, renew, actor, legacy) == [], 'staff_renewal_wrong_actor')
    barrier = Barrier(2, timeout=30)

    def again(_):
        barrier.wait()
        return call(profile, renew, master, legacy)
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(again, range(2)))
    require(sorted(map(len, results)) == [0, 1], 'staff_renewal_not_single')
    pending = "SELECT count(*) FROM staff_account_provisioning WHERE recipient_id=%s AND accepted_at IS NULL AND revoked_at IS NULL"
    require(value(profile, pending, [lapsed]) == 1, 'staff_renewal_duplicated')
    status, user = invite_email(profile, lapsed_email)
    require(status == 200 and user['id'] == lapsed, 'staff_renewal_new_identity')
    fresh = value(profile, 'SELECT id FROM staff_account_provisioning WHERE recipient_id=%s AND revoked_at IS NULL', [lapsed])
    require(call(profile, renew, master, fresh) == [], 'staff_fresh_invitation_resent_at_once')

    # Invite again: cancelled, and the first email had already been opened.
    require(one(profile, 'service_revoke_staff_invite_14b', master, fresh) is True, 'staff_revoke_failed')
    confirm(profile, lapsed)
    status, error = invite_email(profile, lapsed_email)
    require(status == 422 and (error.get('error_code') or error.get('code')) == 'email_exists', 'staff_confirmed_address_code_changed')
    find = 'service_find_staff_reinvite_14b'
    require(str(one(profile, find, master, 'school_admin', other, None, lapsed_email.upper())) == lapsed, 'staff_lookup_missing')
    require(one(profile, find, admin, 'school_admin', other, None, lapsed_email) is None, 'staff_lookup_wrong_actor')
    again = register(profile, master, lapsed, lapsed_email, school=other)
    status, _ = request(profile.stack['auth'], 'POST', '/recover', {'email': lapsed_email}, profile.stack['serviceToken'])
    require(status == 200, 'staff_password_link_failed')
    require(value(profile, "SELECT recovery_token<>'' FROM auth.users WHERE id=%s", [lapsed]), 'staff_password_link_not_issued')
    accept(profile, lapsed, again)
    check('lapsed and cancelled addresses can be invited again, also after the email was opened')

    # Everybody else with an old account stays refused.
    register(profile, master, lapsed, lapsed_email, school=school, expected=REFUSED)
    require(one(profile, find, master, 'school_admin', other, None, lapsed_email) is None, 'staff_accepted_address_found')
    pupil = value(profile, 'SELECT email FROM auth.users WHERE id=%s', [student])
    require(one(profile, find, master, 'school_admin', other, None, pupil) is None, 'staff_student_address_found')
    register(profile, master, student, pupil, school=other, expected=REFUSED)
    loner, loner_email = recipient(profile, confirmed=True)
    age(profile, loner)
    register(profile, master, loner, loner_email, school=other, expected=REFUSED)
    used, used_email = recipient(profile, confirmed=True)
    row = register(profile, master, used, used_email, school=other)
    expire(profile, row)
    age(profile, used)
    require(value(profile, 'SELECT private.staff_reinvite_eligible(%s)', [used]) is True, 'staff_placeholder_not_eligible')
    execute(profile, "UPDATE profiles SET account_status='suspended' WHERE id=%s", [used])
    require(call(profile, renew, master, row) == [], 'staff_suspended_account_renewed')
    register(profile, master, used, used_email, school=other, expected=REFUSED)
    check('accepted, learner, suspended and unrelated accounts stay refused')


def subjects(profile, admin, stranger, row):
    listing = 'service_list_school_teachers_14b'
    entry = lambda: next(r for r in call(profile, listing, admin, row['school']) if str(r[1]) == row['teacherMember'])
    shown = entry()[6]
    mine = next(s for s in shown if s['authorizationId'] == row['grant'])
    require(mine['openClasses'] >= 1, 'staff_open_classes_missing')
    remove = 'service_revoke_teacher_subject_14b'
    state = digest(profile)
    call(profile, remove, admin, row['grant'], expected=('P0001', 'teacher_subject_in_use'))
    require(digest(profile) == state, 'staff_refused_removal_changed_data')
    check('a subject with an open class is refused and nothing changes')
    execute(profile, 'UPDATE classes SET is_active=false WHERE teacher_id=(SELECT person_id FROM institutional_memberships WHERE id=%s)',
            [row['teacherMember']])
    require(next(s for s in entry()[6] if s['authorizationId'] == row['grant'])['openClasses'] == 0, 'staff_closed_class_counted')
    try:
        refused = not one(profile, remove, stranger, row['grant'])
    except psycopg.Error:
        refused = True
    require(refused, 'staff_other_school_removed_subject')
    assignments = value(profile, DIGEST.format('public.teacher_assignments'))
    require(one(profile, remove, admin, row['grant']) is True, 'staff_removal_failed')
    require(value(profile, DIGEST.format('public.teacher_assignments')) == assignments, 'staff_removal_ended_class_records')
    require(all(s['authorizationId'] != row['grant'] for s in entry()[6]), 'staff_removed_subject_listed')
    check('a subject without an open class is removed and class records stay')


def opened_meanwhile(profile, admin, row, teacher):
    """A class being opened blocks the removal, and once it is open the removal is refused."""
    grant = one(profile, 'service_grant_teacher_subject_14b', admin, row['teacherMember'], row['subject'])
    name = 'Synthetic late class'
    opening = profile.connect()
    opening.execute('BEGIN')
    work.service(opening)
    opening.execute('SELECT public.service_create_teacher_class_14b(%s,%s,%s,%s,%s)',
                    [teacher, row['teacherMember'], row['year'], row['programme'], name])
    remove = 'service_revoke_teacher_subject_14b'
    call(profile, remove, admin, grant, expected=('55P03', 'curriculum_transition_busy'))
    opening.execute('COMMIT')
    opening.close()
    call(profile, remove, admin, grant, expected=('P0001', 'teacher_subject_in_use'))
    require(value(profile, 'SELECT status FROM teacher_subject_authorizations WHERE id=%s', [grant]) == 'active', 'staff_late_class_orphaned')
    check('a removed subject can be added again, and a class opened at the same moment keeps it')


def policy(profile, schools):
    rule = value(profile, "SELECT qual FROM pg_policies WHERE tablename='assignments' AND policyname='assignments_class_access'")
    require('cm.class_id = assignments.class_id' in rule and 'cm.class_id = cm.class_id' not in rule, 'staff_policy_not_fixed')
    check('the legacy assignments rule compares the right class')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-staff-changes-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
