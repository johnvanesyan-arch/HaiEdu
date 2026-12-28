#!/usr/bin/env python3
"""Regions and the yearly report, on an owned local stack with the whole live schema; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import os
from pathlib import Path
import tempfile
from threading import Barrier

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('repeat_year', ROOT / 'tests/repeat-year-integration.py')
repeat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repeat)
years, names, handover, staff, work, locks = repeat.years, repeat.names, repeat.handover, repeat.staff, repeat.work, repeat.locks
require, check, value, p0001 = repeat.require, repeat.check, repeat.value, repeat.p0001
FORWARD, RESTORE = (f'supabase/releases/regions-1/{n}.sql' for n in ('forward', 'restore'))


def act(profile, actor, action, body=None):
    return value(profile, 'SELECT public.service_regions_v1(%s,%s,%s)', [actor, action, Jsonb(body or {})])


def refused(profile, code, *args):
    try:
        act(profile, *args)
    except psycopg.Error as error:
        require(error.diag.message_primary == code, f'regions_refusal:{code}:{error.diag.message_primary}')
        return
    raise RuntimeError('regions_not_refused:' + code)


def together(profile, first, second):
    """Two changes sent at the same moment: what each one answered."""
    gate = Barrier(2)

    def send(args):
        gate.wait(10)
        try:
            return act(profile, *args)
        except psycopg.Error as error:
            return error.diag.message_primary
    with ThreadPoolExecutor(2) as pool:
        return list(pool.map(send, (first, second)))


def run(profile):
    roles, setup, master = staff.prepare(profile)
    for package in (staff.FORWARD, handover.FORWARD, names.FORWARD, years.FORWARD):
        locks.package(profile, package)
    people = {(a['school'], a['role']): a['id'] for a in roles['accounts'] if a.get('school')}
    first, second = setup['contexts']
    admin, school, other = people[first['label'], 'school_admin'], first['school'], second['school']

    before = repeat.catalogue(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == before, 'regions_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    after = repeat.catalogue(profile)
    require(before < after, 'regions_changed_a_released_object')
    locks.package(profile, RESTORE)
    require(repeat.catalogue(profile) == before, 'regions_restore_differs')
    locks.package(profile, FORWARD)
    require(repeat.catalogue(profile) == after, 'regions_reinstall_differs')
    with profile.connect() as c:
        browser, tables = c.execute("""SELECT
            (SELECT count(*) FROM pg_proc p,unnest(ARRAY['anon','authenticated']) r WHERE p.proname ~ 'region' AND has_function_privilege(r,p.oid,'EXECUTE')
              AND p.pronamespace IN ('public'::regnamespace,'private'::regnamespace)),
            (SELECT count(*) FROM pg_class c,unnest(ARRAY['anon','authenticated','service_role']) r WHERE c.relnamespace='private'::regnamespace
              AND c.relkind='r' AND c.relname LIKE 'region%%' AND has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE'))""", []).fetchone()
    require(browser == 0 and tables == 0, 'regions_rights')
    check('the package is atomic, exactly undoable, changes no released object and gives a browser no access')

    refused(profile, 'admin_required', admin, 'overview')
    results = together(profile, (master, 'create', {'name': 'North'}), (master, 'create', {'name': 'NORTH'}))
    require('region_name_taken' in results and sum(isinstance(r, dict) for r in results) == 1, f'regions_same_name:{results}')
    north = next(r['regionId'] for r in results if isinstance(r, dict))
    south = act(profile, master, 'create', {'name': 'South'})['regionId']
    results = together(profile, (master, 'set_school', {'schoolId': school, 'regionId': north}), (master, 'set_school', {'schoolId': school, 'regionId': south}))
    require(all(isinstance(r, dict) for r in results), f'regions_move:{results}')
    require(value(profile, 'SELECT count(*) FROM private.region_schools WHERE school_id=%s', [school]) == 1, 'regions_two_regions')
    act(profile, master, 'set_school', {'schoolId': school, 'regionId': north})
    act(profile, master, 'set_school', {'schoolId': other, 'regionId': north})
    check('two changes at once leave one region with a name and one region for a school')

    region = act(profile, master, 'region', {'regionId': north})
    member = next(c['membershipId'] for c in region['candidates']
                  if value(profile, 'SELECT person_id::text FROM institutional_memberships WHERE id=%s', [c['membershipId']]) == str(admin))
    results = together(profile, *[(master, 'grant', {'membershipId': member, 'days': 30})] * 2)
    require('region_viewer_exists' in results and sum(isinstance(r, dict) for r in results) == 1, f'regions_two_permissions:{results}')
    report = value(profile, 'SELECT public.service_region_report_v1(%s,%s)', [admin, school])
    require(report['access'] and report['year'] is None and report['rows'] == [], 'regions_waiting_report')
    preview = act(profile, master, 'preview')
    require(not any(row['shown'] for row in preview['rows']), 'regions_small_groups_shown')
    refused(profile, 'region_report_empty', master, 'publish', {'year': preview['year']})
    require(value(profile, 'SELECT count(*) FROM private.region_reports') == 0, 'regions_year_used_up')
    locks.package(profile, RESTORE, expected=p0001('regions_restore_in_use'))
    check('small groups stay hidden, an empty report does not use up the year, and undo refuses after use')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-regions-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
