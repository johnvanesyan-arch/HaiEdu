#!/usr/bin/env python3
"""Participation totals, on an owned local stack with the whole live schema; no target/DSN is accepted."""
import importlib.util
import os
from pathlib import Path
import tempfile

import psycopg

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('repeat_year', ROOT / 'tests/repeat-year-integration.py')
repeat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repeat)
years, names, handover, staff, work, locks = repeat.years, repeat.names, repeat.handover, repeat.staff, repeat.work, repeat.locks
require, check, value, p0001 = repeat.require, repeat.check, repeat.value, repeat.p0001
FORWARD, RESTORE = (f'supabase/releases/platform-learning-1/{n}.sql' for n in ('forward', 'restore'))
# The same pupils the school's own results page counts.
PUPILS = """SELECT count(DISTINCT e.student_id) FROM institutional_class_enrollments e JOIN academic_years y ON y.id=e.academic_year_id
  WHERE e.school_id=%s AND y.status='active' AND e.status IN ('active','ended')"""


def run(profile):
    roles, setup, master = staff.prepare(profile)
    for package in (staff.FORWARD, handover.FORWARD, names.FORWARD, years.FORWARD):
        locks.package(profile, package)
    people = {(a['school'], a['role']): a['id'] for a in roles['accounts'] if a.get('school')}
    first = setup['contexts'][0]
    before = repeat.catalogue(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == before, 'learning_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    after = repeat.catalogue(profile)
    require(before < after, 'learning_changed_a_released_object')
    locks.package(profile, RESTORE)
    require(repeat.catalogue(profile) == before, 'learning_restore_differs')
    locks.package(profile, FORWARD)
    require(repeat.catalogue(profile) == after, 'learning_reinstall_differs')
    check('the package is atomic, exactly undoable and changes no released object')

    answer = value(profile, 'SELECT public.service_platform_learning_v1(%s)', [master])
    require(len(answer['weeks']) == 8 and len(answer['schools']) == value(profile, 'SELECT count(*) FROM schools'), 'learning_shape')
    school = next(row for row in answer['schools'] if row['id'] == str(first['school']))
    require(school['pupils'] == value(profile, PUPILS, [first['school']]) and school['active'] <= school['pupils'], f'learning_pupils:{school}')
    try:
        value(profile, 'SELECT public.service_platform_learning_v1(%s)', [people[first['label'], 'school_admin']])
    except psycopg.Error as error:
        require(error.diag.message_primary == 'admin_required', 'learning_refusal')
    else:
        raise RuntimeError('learning_not_refused')
    check('the platform administrator gets totals that match the live tables, and nobody else is answered')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-platform-learning-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
