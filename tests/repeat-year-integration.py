#!/usr/bin/env python3
"""A pupil who repeats a grade starts the course again, on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
import os
from pathlib import Path
import tempfile
from threading import Barrier

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('school_years', ROOT / 'tests/school-years-integration.py')
years = importlib.util.module_from_spec(spec)
spec.loader.exec_module(years)
names, handover, staff, work, locks = years.names, years.handover, years.staff, years.work, years.locks
require, check, call, one, value, execute, p0001 = (years.require, years.check, years.call, years.one, years.value,
                                                    years.execute, years.p0001)
FORWARD = 'supabase/releases/repeat-year-1/forward.sql'
RESTORE = 'supabase/releases/repeat-year-1/restore.sql'
DASHBOARD = 'SELECT public.service_student_learning_dashboard(%s,%s,%s,%s,%s)'
# Everything a pupil's learning writes. A later start must leave each earlier row exactly as it was.
RECORDS = ('learning_sessions', 'learning_session_items', 'attempts', 'chapter_mastery_states', 'mastery_check_attempts',
           'student_item_exposure_events', 'learning_source_family_exposures', 'recommendation_events')
SKILLS = ('student_skill_mastery', 'student_skill_mastery_by_release')


def catalogue(profile):
    """Functions, rights, columns, rules, indexes, triggers and views, as text."""
    with profile.connect() as c:
        c.execute('SET LOCAL search_path=pg_catalog')
        return {r[0] for r in c.execute("""
          SELECT p.oid::regprocedure::text||pg_get_functiondef(p.oid)||coalesce(p.proacl::text,'') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE p.prokind='f' AND n.nspname IN('public','private')
          UNION ALL SELECT indexdef FROM pg_indexes WHERE schemaname IN('public','private')
          UNION ALL SELECT conrelid::regclass||conname||pg_get_constraintdef(oid) FROM pg_constraint
            WHERE connamespace IN('public'::regnamespace,'private'::regnamespace)
          UNION ALL SELECT c.oid::regclass||'.'||a.attname||format_type(a.atttypid,a.atttypmod)||coalesce(c.relacl::text,'')||coalesce(c.reloptions::text,'')
            FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
            WHERE c.relnamespace IN('public'::regnamespace,'private'::regnamespace)
          UNION ALL SELECT pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal
          UNION ALL SELECT oid::regclass||pg_get_viewdef(oid) FROM pg_class WHERE relkind='v' AND relnamespace IN('public'::regnamespace,'private'::regnamespace)
          UNION ALL SELECT function_oid::regprocedure||guarded_sha256 FROM private.curriculum_transition_entry_bindings""").fetchall()}


def kept(profile, person, before=None):
    """Every learning record of one pupil by identity; with `before`, only those that existed then."""
    with profile.connect() as c:
        rows = {}
        for table in RECORDS:
            owner = {'learning_session_items': 'r.session_id IN(SELECT id FROM learning_sessions WHERE student_id=%s)',
                     'mastery_check_attempts': 'r.learning_session_id IN(SELECT id FROM learning_sessions WHERE student_id=%s)'}.get(table, 'r.student_id=%s')
            for item in c.execute(f"SELECT to_jsonb(r)-'course_start' FROM {table} r WHERE {owner}", [person['studentId']]).fetchall():
                rows[table, item[0]['id']] = item[0]
    return rows if before is None else {key: rows.get(key) for key in before}


def skills(profile, person):
    return [years.profile_rows(profile, f'SELECT to_jsonb(r) FROM {table} r WHERE student_id=%s ORDER BY r.skill_id', [person['studentId']]) for table in SKILLS]


class Pupil:
    """One pupil in one class, learning only through the released services."""

    def __init__(self, profile, person, enrollment=None):
        self.profile, self.person = profile, person
        self.enrollment = enrollment or person['enrollment']
        self.session = work.new_session(profile, person['studentId'])
        with profile.connect() as c:
            self.release, self.unit = c.execute("""SELECT r.id,b.unit_id FROM institutional_class_enrollments e
                JOIN curriculum_releases r ON r.subject_program_id=e.subject_program_id
                JOIN assessment_blueprints b ON b.curriculum_release_id=r.id WHERE e.id=%s LIMIT 1""", [self.enrollment]).fetchone()
            self.blueprints = dict(c.execute("""SELECT purpose::text,id FROM assessment_blueprints WHERE curriculum_release_id=%s AND unit_id=%s""",
                                             [self.release, self.unit]).fetchall())

    def ask(self, query, args):
        with self.profile.connect() as c:
            work.service(c)
            return c.execute(query, args).fetchone()[0]

    def dashboard(self):
        return self.ask(DASHBOARD, [self.person['studentId'], self.session, self.enrollment, self.release, self.unit])

    def launch(self, mode):
        return self.ask('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,NULL,NULL,false)',
                        [self.person['studentId'], self.session, self.enrollment, self.blueprints[mode]])

    def operation(self, session, action, payload=None):
        return self.ask('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s)',
                        [self.person['studentId'], self.session, session, action, Jsonb(payload or {})])

    def answer(self, session, correct=True):
        item = self.operation(session, 'serve')
        if item.get('complete'):
            return None
        option = next(o for o in item['item']['options'] if o['content_hy'].startswith('Correct') == correct)
        return self.operation(session, 'answer', {'sessionItemId': item['sessionItemId'], 'itemId': item['item']['id'],
                                                  'response': {'value': option['option_key']}})

    def work(self, mode, correct=True):
        started = self.launch(mode)
        require(started.get('resumed') is False, f'repeat_launch:{mode}:{str(started)[:300]}')
        while self.answer(started['session']['id'], correct):
            pass
        return started['session']['id']

    def refused(self, mode, message):
        try:
            result = self.launch(mode)
        except psycopg.Error as error:
            require(error.diag.message_primary == message, f'repeat_refusal:{mode}:{error.diag.message_primary}')
            return
        raise AssertionError(f'repeat_not_refused:{mode}:{str(result)[:200]}')

    def pass_unit(self):
        """The starting check, enough practice, and the final check."""
        self.work('diagnostic')
        for _ in range(12):
            if all(s['ready'] for s in self.dashboard()['skills'] if s['requiredForReadiness']):
                break
            self.work('practice')
        self.work('mastery_check')
        shown = self.dashboard()
        require(shown['lifecycle']['state'] == 'mastery_passed', f'repeat_not_passed:{shown["lifecycle"]}')
        return shown


class EarlierPath(Pupil):
    """The functions behind units without an assessment policy, called with the arguments start-learning-session sends."""

    def __init__(self, *args):
        super().__init__(*args)
        with self.profile.connect() as c:
            self.code = c.execute('SELECT code FROM units WHERE id=%s', [self.unit]).fetchone()[0]
            self.form = c.execute('SELECT f.id FROM assessment_forms f JOIN assessment_blueprints b ON b.assessment_pool_id=f.pool_id WHERE b.id=%s',
                                  [self.blueprints['diagnostic']]).fetchone()[0]
            self.items = {mode: Jsonb([{'ordinal': n + 1, 'skill_id': str(skill), 'item_id': str(item), 'selection_reason': 'synthetic', 'pool_exhausted': False} for n, (item, skill) in enumerate(
                c.execute('SELECT i.id,i.skill_id FROM assessment_blueprint_items b JOIN items i ON i.id=b.item_id WHERE b.assessment_blueprint_id=%s ORDER BY i.id', [blueprint]).fetchall())])
                for mode, blueprint in self.blueprints.items()}
        self.context = [self.person['studentId'], self.release]

    def starting_check(self):
        return self.ask('SELECT start_initial_diagnostic_atomic(%s,%s,%s,%s,%s,%s)', [self.context[0], self.code, self.release, self.blueprints['diagnostic'], self.form, self.items['diagnostic']])

    def close(self, session):
        execute(self.profile, "UPDATE learning_sessions SET status='completed',answered_count=2,correct_count=0,completed_at=now() WHERE id=%s", [session])

    def final_check(self):
        return self.ask('SELECT start_mastery_check_atomic(%s,%s,%s,%s,2,%s,%s)', [*self.context, self.blueprints['mastery_check'], self.code, Jsonb({}), self.items['mastery_check']])

    def fail_final_check(self):
        started = self.final_check()
        require(started['resumed'] is False and started['attemptNumber'] == 1, f'repeat_earlier_path_check:{started}')
        self.close(started['sessionId'])
        return self.ask('SELECT finalize_mastery_check_atomic(%s,%s,false,0,%s)', [self.context[0], started['sessionId'], Jsonb({})])['lifecycleState']

    def review(self):
        return self.ask('SELECT start_chapter_review_atomic(%s,%s,%s,%s,%s,%s,2,1,1)', [*self.context, self.blueprints['chapter_review'], self.code, Jsonb({}), self.items['practice']])

    def whole_unit(self):
        begun = self.starting_check()
        require(begun['resumed'] is False, f'repeat_earlier_path_start:{str(begun)[:200]}')
        self.close(begun['session']['id'])
        require(self.fail_final_check() == 'review_required_attempt_2', 'repeat_earlier_path_result')
        review = self.review()
        require(review['resumed'] is False and review['required'] is True, f'repeat_earlier_path_review:{review}')
        return begun['session']['id'], review['sessionId']

    def says(self, call_it):
        try:
            return call_it()
        except psycopg.Error as error:
            return error.diag.message_primary


def fresh(shown):
    return (shown['baseline'] is None and shown['lifecycle'] is None and shown['activeSession'] is None and shown['history'] == []
            and shown['practiceAccess']['unlocked'] is False and all(s['mastery'] is None and s['ready'] is False for s in shown['skills']))


def together(*jobs):
    """Runs the jobs at the same moment; a refusal is returned as its message."""
    barrier = Barrier(len(jobs), timeout=30)

    def run_one(job):
        barrier.wait()
        try:
            return job()
        except psycopg.Error as error:
            return error.diag.message_primary
    with ThreadPoolExecutor(len(jobs)) as pool:
        return list(pool.map(run_one, jobs))


def run(profile):
    roles, setup, master = staff.prepare(profile)
    for package in (staff.FORWARD, handover.FORWARD, names.FORWARD, years.FORWARD):
        locks.package(profile, package)
    first, second = setup['contexts']
    people = {(a['school'], a['role']): a['id'] for a in roles['accounts'] if a.get('school')}
    admin, other_admin = people[second['label'], 'school_admin'], people[first['label'], 'school_admin']
    school, other = second['school'], first['school']
    old_class, old_year, grade, program = (value(profile, f'SELECT {column} FROM classes c JOIN teacher_assignments a ON a.class_id=c.id WHERE a.id=%s',
                                                 [second['assignment']]) for column in ('c.id', 'c.academic_year_id', 'c.grade_id', 'a.subject_program_id'))
    number = value(profile, 'SELECT grade_number FROM grades WHERE id=%s', [grade])
    execute(profile, 'UPDATE classes SET name=%s WHERE id=%s', [f'{number}Ա', old_class])
    execute(profile, "UPDATE institutional_class_enrollments SET status='revoked' WHERE student_id=%s AND id<>%s", [second['studentId'], second['enrollment']])
    group = [second] + [names.second_pupil(profile, second) for _ in range(8)]
    for index, person in enumerate(group):
        execute(profile, 'UPDATE profiles SET display_name=%s WHERE id=%s', [f'Աշակերտ {index}', person['studentId']])
        person['member'] = str(value(profile, 'SELECT student_membership_id FROM institutional_class_enrollments WHERE id=%s', [person['enrollment']]))
    repeater, keeper, late, corrected, mover, newcomer, unworked, old_repeat, old_keep = group

    # Last year. One pupil passed the unit; others got part of the way; one never worked.
    last = {id(p): Pupil(profile, p) for p in group}
    passed = last[id(repeater)].pass_unit()
    for person in (keeper, late, corrected, mover, newcomer):
        last[id(person)].work('diagnostic')
        last[id(person)].work('practice', correct=person is not late and person is not corrected)
    unfinished = last[id(late)].launch('practice')['session']['id']
    last[id(late)].answer(unfinished)
    require(value(profile, 'SELECT count(*) FROM attempts WHERE learning_session_id=%s', [unfinished]) == 1, 'repeat_unfinished_missing')
    execute(profile, "INSERT INTO academic_mastery_policy_activation(policy_id) SELECT id FROM academic_mastery_policy_versions WHERE policy_key='bf21_synthetic'")
    # The synthetic programme has no review set; copy the practice one, as a draft so that dashboards keep ignoring it.
    execute(profile, """WITH pool AS (INSERT INTO assessment_pools SELECT (jsonb_populate_record(p,jsonb_build_object('id',gen_random_uuid(),'code',p.code||'_review',
          'purpose','chapter_review'))).* FROM assessment_pools p JOIN assessment_blueprints b ON b.assessment_pool_id=p.id WHERE b.id=%s RETURNING id)
        INSERT INTO assessment_blueprints SELECT (jsonb_populate_record(b,jsonb_build_object('id',gen_random_uuid(),'purpose','chapter_review',
          'status','draft','published_at',NULL,'assessment_pool_id',pool.id,'blueprint_key',b.blueprint_key||'_review'))).* FROM assessment_blueprints b,pool WHERE b.id=%s""",
            [last[id(old_repeat)].blueprints['practice']] * 2)
    for person in (old_repeat, old_keep):
        last[id(person)] = EarlierPath(profile, person)
        person['work'] = last[id(person)].whole_unit()
    shown_before = {id(p): last[id(p)].dashboard() for p in group}
    records, totals = {id(p): kept(profile, p) for p in group}, {id(p): skills(profile, p) for p in group}

    before = catalogue(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(catalogue(profile) == before, 'repeat_failed_install_changed_schema')
    locks.package(profile, FORWARD)
    installed = catalogue(profile)
    locks.package(profile, RESTORE)
    require(catalogue(profile) == before, 'repeat_restore_differs')
    locks.package(profile, FORWARD)
    require(catalogue(profile) == installed, 'repeat_reinstall_differs')
    require(all(kept(profile, p) == records[id(p)] and skills(profile, p) == totals[id(p)] and last[id(p)].dashboard() == shown_before[id(p)]
                for p in group), 'repeat_install_changed_a_pupil')
    with profile.connect() as c:
        reach = c.execute("""SELECT bool_or(has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE')) FROM unnest(ARRAY['anon','authenticated']) r,
            unnest(ARRAY['private.course_starts','private.earlier_skill_records','public.current_learning_sessions_v','public.current_attempts_v',
             'public.current_chapter_mastery_states_v','public.current_item_exposures_v']) t""").fetchone()[0]
        inside = c.execute("""SELECT bool_or(has_function_privilege(r,p.oid,'EXECUTE')) FROM pg_proc p,unnest(ARRAY['anon','authenticated']) r
            WHERE p.proname IN('current_course_start','stamp_course_start','guard_attempt_course_start','earlier_course_grades','apply_course_starts',
             'start_course_on_joining')""").fetchone()[0]
        stale = c.execute("""SELECT count(*) FROM private.curriculum_transition_entry_bindings b JOIN pg_proc p ON p.oid=b.function_oid
            WHERE b.guarded_sha256<>encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')""").fetchone()[0]
        work.service(c)
        served = c.execute('SELECT count(*),(SELECT count(*) FROM public.current_attempts_v) FROM public.current_learning_sessions_v').fetchone()
    require(not reach and not inside and stale == 0 and all(served), f'repeat_rights:{reach}:{inside}:{stale}:{served}')
    check('install is atomic, can be undone exactly, changes no pupil\'s records or pages, and browsers reach none of it')

    # The new year. The school decides for each pupil; nothing happens until the pupil joins a class.
    execute(profile, "UPDATE academic_years SET starts_on=current_date-600,ends_on=current_date-300,status='closed' WHERE school_id=%s AND id<>%s", [school, old_year])
    execute(profile, 'UPDATE academic_years SET starts_on=current_date-200,ends_on=current_date-1 WHERE id=%s', [old_year])
    year = one(profile, years.PREPARE, admin, school, None, 'Next year', years.day(profile, 1), years.day(profile, 300))
    year = year[0] if isinstance(year, (list, tuple)) else year
    listed = lambda y, who=admin, where=school: one(profile, years.PUPILS, who, where, y)['pupils']
    row = lambda person, y=None, who=admin, where=school: next(p for p in listed(y or year, who, where) if p['membershipId'] == str(person['member']))
    require(all(row(p)['earlierGradeIds'] == [str(grade)] and row(p)['startAgain'] is False for p in group if p is not unworked)
            and row(unworked)['earlierGradeIds'] == [], f'repeat_list:{listed(year)}')

    def place(person, again=None, who=admin, where=school, y=None, expected=None):
        now = row(person, y, who, where)
        change = {'membershipId': str(person['member']), 'version': now['version'], 'outcome': 'grade', 'gradeId': str(grade), 'classLabel': 'Բ'}
        if again is not None:
            change['startAgain'] = again
        call(profile, years.PLACE, who, where, y or year, Jsonb([change]), expected=expected)
        return row(person, y, who, where)

    require(place(repeater, True)['startAgain'] is True and place(repeater)['startAgain'] is True, 'repeat_choice_lost')
    require(place(keeper)['startAgain'] is False and place(late, False)['startAgain'] is False, 'repeat_choice_assumed')
    place(corrected, True)
    place(mover, False)
    place(newcomer, False)
    place(unworked, True)
    place(old_repeat, True)
    place(old_keep, False)
    starts = lambda person=None: years.profile_rows(profile, 'SELECT start_number,academic_year_id::text FROM private.course_starts WHERE student_id=coalesce(%s,student_id) ORDER BY 1',
                                                    [person and person['studentId']])
    require(starts() == [] and skills(profile, repeater) == totals[id(repeater)], 'repeat_started_too_early')
    one(profile, years.START, admin, school, year, 0)
    teacher, member = second['teacherId'], value(profile, 'SELECT teacher_membership_id FROM teacher_assignments WHERE id=%s', [second['assignment']])
    new_class = one(profile, 'service_create_teacher_class_14b', teacher, member, year, program, f'{number}Բ')
    assignment = value(profile, 'SELECT id FROM teacher_assignments WHERE class_id=%s', [new_class])
    everyone = [p['member'] for p in group if p is not newcomer]
    added = together(*[lambda: one(profile, years.ADD, teacher, new_class, assignment, everyone)] * 2)
    require(sum(a for a in added if isinstance(a, int)) or one(profile, years.ADD, teacher, new_class, assignment, everyone), f'repeat_add:{added}')
    enrolled = lambda person, klass=None: value(profile, "SELECT id FROM institutional_class_enrollments WHERE class_id=%s AND student_id=%s AND status='active'",
                                                [klass or new_class, person['studentId']])
    now = {id(p): Pupil(profile, p, enrolled(p)) for p in group if p is not newcomer}
    require(starts(repeater) == [(2, str(year))] and starts(corrected) == [(2, str(year))]
            and all(starts(p) == [] for p in (keeper, late, mover, unworked)), 'repeat_starts')
    check('only the pupils the school chose start again, when they join a class, once, and a pupil with no earlier work needs no new start')

    # The repeating pupil meets the course as new, and can do every step of it again.
    me, started = now[id(repeater)], len(kept(profile, repeater))
    require(fresh(me.dashboard()), f'repeat_not_fresh:{str(me.dashboard())[:600]}')
    me.refused('practice', 'chapter_diagnostic_required')
    me.refused('mastery_check', 'chapter_diagnostic_required')
    old_items = {r['item_id'] for (table, _), r in records[id(repeater)].items() if table == 'attempts'}
    check_again = me.work('diagnostic')
    shown = me.dashboard()
    require(shown['baseline']['id'] == check_again and len(shown['history']) == 1 and shown['lifecycle'] is None, 'repeat_baseline')
    require(me.launch('diagnostic')['diagnosticCompleted'] is True, 'repeat_second_starting_check')
    me.refused('mastery_check', 'skills_not_ready')
    for _ in range(12):
        if all(s['ready'] for s in me.dashboard()['skills'] if s['requiredForReadiness']):
            break
        me.work('practice')
    me.work('mastery_check')
    shown = me.dashboard()
    require(shown['lifecycle']['state'] == 'mastery_passed' and shown['lifecycle']['attemptsUsed'] == 1, f'repeat_second_pass:{shown["lifecycle"]}')
    counts = lambda d: [(s['id'], s['mastery']['evidenceCount'], s['mastery']['score']) for s in d['skills']]
    require(counts(shown) == counts(passed), f'repeat_totals_mixed:{counts(shown)}:{counts(passed)}')
    seen = {r['item_id'] for (table, key), r in kept(profile, repeater).items() if table == 'attempts' and (table, key) not in records[id(repeater)]}
    require(seen & old_items, 'repeat_questions_refused')
    require(kept(profile, repeater, records[id(repeater)]) == records[id(repeater)] and len(kept(profile, repeater)) > started, 'repeat_changed_history')
    with profile.connect() as c:
        saved = [c.execute("SELECT record FROM private.earlier_skill_records WHERE student_id=%s AND source=%s ORDER BY record->>'skill_id'",
                           [repeater['studentId'], source]).fetchall() for source in ('overall', 'release')]
        marks = dict(c.execute('SELECT course_start,count(*) FROM learning_sessions WHERE student_id=%s GROUP BY 1', [repeater['studentId']]).fetchall())
    require(saved == totals[id(repeater)] and set(marks) == {1, 2}, f'repeat_earlier_totals:{marks}')
    # What the server functions read: this year's records and no earlier one; every record for a pupil who carries on.
    for view, table in (('current_learning_sessions_v', 'learning_sessions'), ('current_attempts_v', 'attempts'),
                        ('current_chapter_mastery_states_v', 'chapter_mastery_states'), ('current_item_exposures_v', 'student_item_exposure_events')):
        ids = lambda person, source: {str(r[0]) for r in years.profile_rows(profile, f'SELECT id FROM {source} WHERE student_id=%s', [person['studentId']])}
        old = {str(key) for name, key in records[id(repeater)] if name == table}
        require(old and ids(repeater, view) == ids(repeater, table) - old and ids(repeater, view), f'repeat_view:{view}')
        require(ids(keeper, view) == ids(keeper, table), f'repeat_view_kept:{view}')
    check('the repeating pupil does the starting check, practice and final check again, with last year\'s questions, and last year\'s records do not change')

    # Everyone else keeps their progress.
    for person in (keeper, late, mover):
        shown = now[id(person)].dashboard()
        require(shown['baseline']['id'] == shown_before[id(person)]['baseline']['id'] and shown['skills'] == shown_before[id(person)]['skills'],
                'repeat_kept_progress_lost')
    require(fresh(now[id(unworked)].dashboard()) and skills(profile, keeper) == totals[id(keeper)], 'repeat_other_pupils')
    check('a pupil the school did not choose carries on with last year\'s progress')

    # Units on the earlier path (no assessment policy) follow the same rule: starting check, final-check attempts and required review.
    again, same = (EarlierPath(profile, p, enrolled(p)) for p in (old_repeat, old_keep))
    require(again.says(again.review) == 'chapter_mastery_state_not_found', 'repeat_earlier_path_old_review')
    summary = 'SELECT count(*) FROM chapter_review_summary_v WHERE student_id=%s'
    listed_reviews = value(profile, summary, [old_repeat['studentId']]), value(profile, summary, [old_keep['studentId']])
    second_work = again.whole_unit()
    require(not set(second_work) & set(old_repeat['work']) and kept(profile, old_repeat, records[id(old_repeat)]) == records[id(old_repeat)], 'repeat_earlier_path')
    require(listed_reviews == (0, 1), f'repeat_earlier_path_summary:{listed_reviews}')
    require(same.starting_check() == {'diagnosticCompleted': True, 'baselineSessionId': str(old_keep['work'][0])}
            and same.says(same.final_check) == 'mastery_check_not_allowed:review_required_attempt_2'
            and same.review()['sessionId'] == old_keep['work'][1], 'repeat_earlier_path_kept')
    check('units on the earlier learning path start again in the same way, and carry on for everyone else')

    # The school corrects its decision before the pupil works, in both directions; afterwards it cannot.
    require(fresh(now[id(corrected)].dashboard()), 'repeat_corrected_not_fresh')
    place(corrected, False)
    require(starts(corrected) == [] and skills(profile, corrected) == totals[id(corrected)]
            and value(profile, 'SELECT count(*) FROM private.earlier_skill_records WHERE student_id=%s', [corrected['studentId']]) == 0
            and now[id(corrected)].dashboard()['baseline'] == shown_before[id(corrected)]['baseline'], 'repeat_withdraw')
    place(late, True)
    require(starts(late) == [(2, str(year))] and fresh(now[id(late)].dashboard()), 'repeat_late_choice')
    version = row(repeater)['version']
    place(repeater, False, expected=p0001('school_place_work_started'))
    require(row(repeater)['version'] == version and row(repeater)['startAgain'] is True and len(starts(repeater)) == 1, 'repeat_changed_after_work')
    now[id(corrected)].work('practice')
    place(corrected, True, expected=p0001('school_place_work_started'))
    require(row(corrected)['startAgain'] is False and starts(corrected) == [], 'repeat_chosen_after_work')
    require(place(repeater, True)['version'] == version + 1, 'repeat_other_edit_blocked')
    check('the choice can be corrected until the pupil works, with nothing lost, and is fixed after that')

    # An answer can no longer reach last year's unfinished work, by any route.
    with profile.connect() as c:
        try:
            c.execute("""INSERT INTO attempts SELECT (jsonb_populate_record(a,jsonb_build_object('id',gen_random_uuid(),'learning_session_item_id',NULL))).*
                FROM attempts a WHERE a.learning_session_id=%s LIMIT 1""", [unfinished])
            raise AssertionError('repeat_old_answer_accepted')
        except psycopg.Error as error:
            require(error.diag.message_primary == 'learning_context_unavailable', f'repeat_old_answer:{error}')
    try:
        execute(profile, 'UPDATE learning_sessions SET course_start=1 WHERE id=%s', [check_again])
        raise AssertionError('repeat_start_changed')
    except psycopg.Error as error:
        require(error.diag.message_primary == 'course_start_immutable', f'repeat_start_changed:{error}')
    check('last year\'s unfinished work takes no answers, and a record cannot be moved to another start')

    # The decision and the pupil's first step at the same moment: one of them wins, never half of each.
    winners = []
    for _ in range(6):
        person = names.second_pupil(profile, second)
        person['member'] = str(value(profile, 'SELECT student_membership_id FROM institutional_class_enrollments WHERE id=%s', [person['enrollment']]))
        # The copied row belongs to last year, which is over; its pupil worked then.
        place(person, False)
        execute(profile, "UPDATE academic_years SET status='active',ends_on=current_date+1 WHERE id=%s", [old_year])
        Pupil(profile, person).work('diagnostic')
        execute(profile, "UPDATE academic_years SET status='closed',ends_on=current_date-1 WHERE id=%s", [old_year])
        one(profile, years.ADD, teacher, new_class, assignment, [person['member']])
        pupil = Pupil(profile, person, enrolled(person))
        together(lambda: place(person, True), lambda: pupil.launch('diagnostic'), lambda: pupil.launch('practice'))
        sessions = years.profile_rows(profile, 'SELECT course_start FROM learning_sessions WHERE student_id=%s AND academic_year_id=%s', [person['studentId'], year])
        expected = 2 if starts(person) else 1
        require(all(s == (expected,) for s in sessions) and row(person)['startAgain'] is (expected == 2), f'repeat_race:{sessions}:{starts(person)}')
        winners.append(expected)
    check(f'a decision and a first step made together never leave a pupil between two starts (start won by each: {winners})')

    # Changing school. During a year progress stays; a pupil who repeats after changing school can start again.
    execute(profile, 'UPDATE academic_years SET starts_on=current_date-200,ends_on=current_date+100 WHERE school_id=%s', [other])
    code = value(profile, 'SELECT school_code FROM schools WHERE id=%s', [other])
    other_year = value(profile, "SELECT id FROM academic_years WHERE school_id=%s AND status='active'", [other])
    other_teacher, other_member, other_program = first['teacherId'], *profile_one(profile, 'SELECT teacher_membership_id,subject_program_id FROM teacher_assignments WHERE id=%s', [first['assignment']])
    require(other_program == program, 'repeat_shared_programme_required')
    other_class = one(profile, 'service_create_teacher_class_14b', other_teacher, other_member, other_year, program, f'{number}Գ')
    other_assignment = value(profile, 'SELECT id FROM teacher_assignments WHERE class_id=%s', [other_class])
    for person, again in ((mover, False), (newcomer, True)):
        made = one(profile, years.OFFER, admin, school, person['member'], code)
        taken = one(profile, years.ACCEPT, other_admin, other, made['id'], made['reference'])
        person['member'] = taken['membershipId']
        arrived = row(person, other_year, other_admin, other)
        require(arrived['earlierGradeIds'] == [str(grade)] and arrived['startAgain'] is False and arrived['fromGradeId'] is None, f'repeat_arrival:{arrived}')
        require(place(person, again, other_admin, other, other_year)['outcome'] == 'placed', 'repeat_arrival_place')
        require(one(profile, years.ADD, other_teacher, other_class, other_assignment, [person['member']]) == 1, 'repeat_arrival_add')
        now[id(person)] = Pupil(profile, person, enrolled(person, other_class))
    require(starts(mover) == [] and now[id(mover)].dashboard()['baseline'] == shown_before[id(mover)]['baseline'], 'repeat_transfer_lost_progress')
    require(starts(newcomer) == [(2, str(other_year))] and fresh(now[id(newcomer)].dashboard()), 'repeat_after_transfer')
    now[id(newcomer)].pass_unit()
    require(kept(profile, newcomer, records[id(newcomer)]) == records[id(newcomer)], 'repeat_after_transfer_history')
    call(profile, years.PUPILS, admin, other, other_year, expected=years.UNAVAILABLE)
    call(profile, years.PUPILS, other_teacher, other, other_year, expected=years.UNAVAILABLE)
    check('changing school keeps progress, the new school can choose a fresh start, and only its own admin sees the earlier work')

    # Erasing a pupil removes every start, last year's saved totals included, and touches nobody else.
    neighbour, person = kept(profile, keeper), repeater['studentId']
    request = value(profile, '''INSERT INTO account_deletion_requests(user_id,auth_user_id,requester_user_id,status) VALUES (%s,%s,%s,'processing') RETURNING id''', [person] * 3)
    execute(profile, "UPDATE profiles SET account_status='deletion_pending' WHERE id=%s", [person])
    with profile.auth_connection() as c:
        c.execute("UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=%s", [person])
    signed_in = work.new_session(profile, master)
    for step in ('prepare', 'purge'):
        execute(profile, 'SELECT service_teacher_task_privacy(%s,%s,%s,%s)', [master, signed_in, step, Jsonb({'requestId': str(request)})])
    execute(profile, 'SELECT public.erase_student_data(%s)', [person])
    left = {table: value(profile, f'SELECT count(*) FROM {table} WHERE student_id=%s', [person])
            for table in ('private.course_starts', 'private.earlier_skill_records', 'learning_sessions', 'attempts', 'chapter_mastery_states', *SKILLS)}
    require(not any(left.values()) and starts() and kept(profile, keeper) == neighbour, f'repeat_erasure:{left}')
    locks.package(profile, RESTORE, expected=p0001('repeat_year_in_use'))
    check('erasing a pupil removes every start and its saved totals, and undo refuses once a school has used the package')


def profile_one(profile, query, args):
    return years.profile_rows(profile, query, args)[0]


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-repeat-year-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
