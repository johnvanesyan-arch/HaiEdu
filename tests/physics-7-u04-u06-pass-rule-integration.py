#!/usr/bin/env python3
"""The Physics 7 Units 4 to 6 pass-rule package, run unchanged on an owned local stack; no target/DSN is accepted.

The three units have their live identities, rules, sets and question counts, in one programme and class, with invented
questions and pupils. HAIEDU_RULE_EVIDENCE=<directory> also saves the pages' data for the page checks.
"""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
import math
import os
from pathlib import Path
import tempfile

import psycopg

ROOT = Path(__file__).resolve().parents[1]


def module(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'tests' / file)
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


two, one = module('unit_two_rule', 'physics-7-u02-pass-rule-integration.py'), module('unit_one_rule', 'physics-7-u01-pass-rule-integration.py')
final, names, staff, work, locks, years, repeat = two.final, two.names, two.staff, two.work, two.locks, two.years, two.repeat
require, check, p0001, wrong, saved, difference, save, CURRENT, MODES = (
    two.require, two.check, two.p0001, two.wrong, two.saved, two.difference, two.save, two.CURRENT, two.MODES)
FORWARD, RESTORE = (f'supabase/releases/physics-7-u04-u06-pass-rule-1/{name}.sql' for name in ('forward', 'restore'))
PLANS = json.loads((ROOT / 'tests/fixtures/physics-7-u04-u06-live-rules.json').read_text())
COUNTERS = 'private.mastery_form_serialization_fences'


class Pupil(two.Pupil):
    """A pupil working in one unit; `at` moves the same pupil to another unit."""

    def __init__(self, profile, course, person):
        super().__init__(profile, course, person)
        self.at(course)

    def at(self, course):
        self.course, self.release, self.unit = course, course['release'], course['unit']
        return self.refresh()

    def begin(self, mode, skill=None):
        started = self.ask('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,%s,NULL,false)',
                           [self.person['studentId'], self.session, self.enrollment, self.blueprints[mode], skill and self.course['skill'][skill]])
        require(started.get('resumed') is False, f'rule_launch:{mode}:{str(started)[:200]}')
        return started['session']['id']

    def ready(self):
        self.go('diagnostic')
        return self.practise(self.course['scored'])

    def check(self, right, state, correct):
        """One final check from start to finish, compared with the expected result."""
        seen = self.go('mastery_check', right)
        got, score = self.state(), self.result()['assessmentResult']['score']
        require((got, score['correct'], score['answered']) == (state, correct, self.course['size']), f"rule_score:{self.course['code']}:{got}:{score}")
        require(len(set(seen)) == self.course['size'] and set(seen) in self.course['sets'], 'rule_form')
        return seen


def prepared(profile):
    courses = {}
    seed = staff.managed.core.seed_revision_contexts

    def with_courses(database, roles):
        result = seed(database, roles)
        reviewer = staff.managed.core.work.erasure.create_global_admin(database)['id']
        final.course_fixture.seed(database, roles, reviewer, 'unitone', legacy=True, named=(one.UNIT, one.CODES))
        first = None
        for plan in PLANS:
            course = courses[plan['code']] = final.course_fixture.seed(database, roles, reviewer, plan['code'][-3:].lower() + 'course', plan=plan, beside=first)
            first = first or course
        courses['other'] = final.course_fixture.seed(database, roles, reviewer, 'othercourse')
        return result
    staff.managed.core.seed_revision_contexts = with_courses
    try:
        staff.prepare(profile)
    finally:
        staff.managed.core.seed_revision_contexts = seed
    for package in (staff.FORWARD, final.handover.FORWARD, names.FORWARD, years.FORWARD, repeat.FORWARD, *final.LATER, final.FORWARD,
                    'supabase/releases/legacy-learning-locks-1/forward.sql', one.FORWARD, one.ACTIVATE,
                    'supabase/releases/skill-readiness-unaided-1/forward.sql'):
        locks.package(profile, package)
    # The live site registered the original rules long ago; the first use of an unregistered rule briefly refuses others.
    for plan in PLANS:
        for mode in MODES:
            with profile.connect() as c:
                work.service(c)
                c.execute('SELECT public.service_bind_assessment_policy(%s)', [plan['blueprints'][mode]])
    for plan in PLANS:
        course, counts = courses[plan['code']], plan['counts']['mastery_check']
        course.update(plan=plan, skill={code[-3:]: identity for code, identity, _ in plan['skills']}, scored=set(counts),
                      single=sorted(s for s, n in counts.items() if n == 3), double=sorted(s for s, n in counts.items() if n == 6))
        short = {identity: code for code, identity in course['skill'].items()}
        course['skill_of'] = {item: short[skill] for members in course['questions'].values() for skill, item in members}
        course['size'] = len(course['single']) + 2 * len(course['double'])
        course['needed'] = math.ceil(course['size'] * .8)
        course['sets'] = [{str(r[0]) for r in years.profile_rows(profile, 'SELECT item_id FROM assessment_form_items WHERE form_id=%s', [f])} for f in plan['forms']]
    return courses


def slips(course, number, of='single'):
    """One wrong answer in each of the first `number` skills of a kind; more than there are go on to the other kind."""
    pool = course['single'] + course['double'] if of == 'single' else course['double']
    return wrong(**{code: 1 for code in pool[:number]})


def run(profile):
    courses = prepared(profile)
    units, other = [courses[p['code']] for p in PLANS], courses['other']
    require([(u['size'], u['needed'], len(u['single']), len(u['double'])) for u in units] == [(15, 12, 5, 5), (12, 10, 4, 4), (17, 14, 7, 5)], 'rule_plan')
    person = units[0]['people']['A']
    # Every unit gets the scoring and open-check pupils; the ones whose path does not depend on the unit's numbers run once, in Unit 4.
    before_names, once = ('slip', 'open', 'passed', 'start', 'practice'), ('passed', 'practice', 'zero', 'three', 'unready')
    pupils = {(u['code'], name): Pupil(profile, u, names.second_pupil(profile, person)) for u in units
              for name in ('slip', 'open', 'start', 'edge', 'low', *(once if u is units[0] else ()))}
    walker = Pupil(profile, units[0], names.second_pupil(profile, person))
    school_b = Pupil(profile, units[0], units[0]['people']['B'])

    # Pupils in every position before the change.
    def before(key):
        p, name = pupils[key], key[1]
        u = p.course
        if name == 'start':  # The one open piece of work on the live site: a starting check in Unit 4.
            p.open = p.begin('diagnostic')
            return [p.reply(p.open, wrong()) for _ in range(3)]
        if name == 'practice':
            p.go('diagnostic')
            p.open = p.begin('practice', u['double'][0])  # Wrong answers: practice ends early once the skill is ready.
            return [p.reply(p.open, lambda code: False) for _ in range(3)]
        p.ready()
        if name == 'slip':
            p.first = p.check(slips(u, 1), 'review_required_attempt_2', u['size'] - 1)
        elif name == 'passed':
            p.go('mastery_check')
            require(p.state() == 'mastery_passed', 'rule_before_pass')
        else:
            p.open, p.pattern = p.begin('mastery_check'), slips(u, 1)
            return [p.reply(p.open, p.pattern) for _ in range(3)]
        return None
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(before, [k for k in pupils if k[1] in before_names]))
    check('before: a single wrong answer on a one-question skill fails the whole check, with 14 of 15, 11 of 12 and 16 of 17')
    save('u04-before', pupils['PHY7-U04', 'slip'].dashboard())
    save('functions', dict(years.profile_rows(profile, "SELECT p.oid::regprocedure::text,md5(p.prosrc) FROM pg_proc p WHERE p.pronamespace IN ('public'::regnamespace,'private'::regnamespace)", [])))

    # Installing, undoing and installing again.
    rows = saved(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(difference(rows, saved(profile)) == ({}, {}), 'rule_failed_install_left_changes')
    locks.package(profile, FORWARD)
    lost, gained = difference(rows, saved(profile))
    print('  changed', lost, 'new', gained)
    # The counters belong to the 132 questions and nine sets: internal lock numbers, raised by registering the sets.
    require(lost == {COUNTERS: 141, 'public.assessment_blueprints': 12, 'public.learning_model_runtime_bindings': 3}, f'rule_unexpected_change:{lost}')
    locks.package(profile, FORWARD, expected=p0001('units_4_6_rule_already_changed: PHY7-U04'))
    check('a failed install changes nothing; the install changes twelve version-1 records and three pointers; a second install is refused')
    locks.package(profile, RESTORE)
    lost, _ = difference(rows, saved(profile))
    require(lost == {COUNTERS: 141, 'public.learning_model_runtime_bindings': 3}, f'rule_restore:{lost}')
    for u in units:
        require({m: str(v) for m, v in years.profile_rows(profile, CURRENT, [u['release']])} == u['plan']['blueprints'], 'rule_restore_versions')
    # The package cannot run twice; clear the retired records so that the rest uses the same file.
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        releases, models = [u['release'] for u in units], [u['plan']['model'] for u in units]
        new = [r[0] for r in c.execute('SELECT id FROM assessment_blueprints WHERE curriculum_release_id=ANY(%s::uuid[]) AND version_number=2', [releases]).fetchall()]
        require(len(new) == 12, 'rule_retired_versions')
        c.execute('DELETE FROM private.mastery_form_selection_bindings WHERE assessment_policy_binding_id IN (SELECT id FROM assessment_policy_bindings WHERE assessment_blueprint_id=ANY(%s))', [new])
        for table, column in (('assessment_policy_bindings', 'assessment_blueprint_id'), ('assessment_blueprint_items', 'assessment_blueprint_id'), ('assessment_blueprints', 'id')):
            c.execute(f'DELETE FROM {table} WHERE {column}=ANY(%s)', [new])
        c.execute('DELETE FROM learning_model_configurations WHERE predecessor_id=ANY(%s::uuid[])', [models])
    # One changed unit stops all three.
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        c.execute("UPDATE learning_model_runtime_bindings SET unit_code='CHANGED' WHERE id=%s", [PLANS[2]['pointer']])
    held = saved(profile)
    locks.package(profile, FORWARD, expected=p0001('units_4_6_rule_pointer_changed: PHY7-U06'))
    require(difference(held, saved(profile)) == ({}, {}), 'rule_partial_install')
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        c.execute("UPDATE learning_model_runtime_bindings SET unit_code='PHY7-U06' WHERE id=%s", [PLANS[2]['pointer']])
    locks.package(profile, FORWARD)
    check('undo before first use brings the old rules back; if one unit differs, none of the three changes')

    refusals = len(two.BUSY)
    require(pupils['PHY7-U04', 'slip'].error('practice') == 'assessment_policy_unavailable', 'rule_open_page')
    for p in (*pupils.values(), walker, school_b):
        p.refresh()
    for u in units:
        final_mode = pupils[u['code'], 'slip'].dashboard()['modes']['mastery_check']
        require(final_mode['minimumCorrectBySkill'] == {u['skill'][s]: 1 for s in u['double']} and final_mode['minimumPercent'] == 80
                and set(final_mode['scoredSkillIds']) == set(final_mode['readinessSkillIds']) == {u['skill'][s] for s in u['scored']}, 'rule_page_contract')
    check('a page left open is refused cleanly and works after reloading; the page receives the new rule')

    def after(key):
        p, name = pupils[key], key[1]
        u = p.course
        spare = u['size'] - u['needed']
        if name == 'slip':
            require(p.state() == 'review_required_attempt_2' and p.error('mastery_check') == 'mastery_check_not_allowed', 'rule_owed_review')
            p.go('chapter_review')
            second = p.check(slips(u, 1), 'mastery_passed', u['size'] - 1)
            require(not set(second) & set(p.first) and p.dashboard()['lifecycle']['attemptsUsed'] == 2, 'rule_attempts_or_repeat')
            save(f"{key[0][-3:].lower()}-after", p.dashboard())
        elif name == 'open':
            started = p.launch('mastery_check')
            require(started['resumed'] is True and started['session']['id'] == p.open, 'rule_open_check_not_resumed')
            p.finish(p.open, p.pattern)
            require(p.state() == 'review_required_attempt_2' and p.result()['correct'] == u['size'] - 1, 'rule_open_check_wrong_rule')
        elif name == 'passed':
            require(p.state() == 'mastery_passed', 'rule_pass_lost')
        elif name == 'start':
            again = p.launch('diagnostic')
            require(again['resumed'] is True and again['session']['id'] == p.open, 'rule_open_starting_check')
            rest = p.finish(p.open)
            require(len(rest) + 3 == u['plan']['snapshots']['diagnostic']['assessmentPolicy']['plannedQuestionCount'], 'rule_open_starting_check_size')
            p.practise(u['scored']).check(wrong(), 'mastery_passed', u['size'])
        elif name == 'practice':
            again, rest = p.launch('practice')['session'], p.finish(p.open, lambda code: False)
            row = years.profile_rows(profile, 'SELECT status,answered_count,learning_model_configuration_id::text FROM learning_sessions WHERE id=%s', [p.open])[0]
            require(again['id'] == p.open and row == ('completed', len(rest) + 3, u['plan']['model']), f'rule_open_practice:{len(rest)}:{row}')
        elif name == 'unready':
            p.go('diagnostic', lambda code: False)
            p.practise(u['scored'] - {u['single'][0]})
            require(p.error('mastery_check') == 'skills_not_ready', 'rule_single_skill_not_needed_to_start')
        else:
            p.ready()
            if name == 'edge':
                p.check(slips(u, spare), 'mastery_passed', u['needed'])
                results = years.profile_rows(profile, "SELECT metadata->'skillResults' FROM learning_sessions WHERE id=%s", [p.result()['id']])[0][0]
                require({r['skillId'] for r in results if r['correct'] < r['total']} == {u['skill'][s] for s in u['single'][:spare]}, 'rule_missed_skills_lost')
            elif name == 'low':
                p.check(slips(u, spare + 1), 'review_required_attempt_2', u['needed'] - 1)
            elif name == 'zero':
                p.check(wrong(**{u['double'][0]: 2}), 'review_required_attempt_2', u['size'] - 2)
            else:
                seen = []
                for number in range(3):
                    seen += p.go('mastery_check', lambda code: code in u['single'])
                    if number < 2:
                        p.go('chapter_review')
                require(p.state() == 'mastery_failed_final' and len(set(seen)) == 3 * u['size'] and p.error('mastery_check') != 'started', 'rule_three_attempts')
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(after, pupils))
    check('new rule: exactly 12 of 15, 10 of 12 and 14 of 17 pass with one-question skills wrong; one right answer fewer fails')
    check('both answers wrong on a two-question skill still fail, even above the total; three failures still end the attempts')
    check('a one-question skill that is not ready still keeps the check closed')
    check('work left open is finished under its own rules; owed reviews, used attempts and earlier passes stay; no question repeats')

    # One pupil goes through all three units; the second school stays separate.
    def through(way):
        p, number = way
        for u in units:
            p.at(u).ready().check(slips(u, number or u['size'] - u['needed']), 'mastery_passed', u['size'] - number if number else u['needed'])
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(through, [(walker, 0), (school_b, 1)]))
    for u in units:
        mine = two.evidence(profile, {**u, 'people': units[0]['people']}, f"teacher-{u['code'][-3:].lower()}")
        require(school_b.person['studentId'] not in json.dumps(mine) and walker.person['studentId'] in json.dumps(mine), 'rule_teacher_scope')
    require(len(two.BUSY) == refusals, f'rule_refused_after_install:{len(two.BUSY) - refusals}')
    check('one pupil passes all three units in turn; a second school works the same and stays separate for the teacher')

    kept = saved(profile)
    done = [r for r in rows['public.learning_sessions'] if json.loads(r)['status'] == 'completed']
    require(done and set(done) <= kept['public.learning_sessions'] and rows['public.attempts'] <= kept['public.attempts'], 'rule_history_changed')
    other_pupil = final.Pupil(profile, other, other['people']['A'])
    other_pupil.prepare().go('mastery_check')
    require(other_pupil.state() == 'mastery_passed', 'rule_other_course')
    locks.package(profile, RESTORE, expected=p0001('units_4_6_rule_in_use: PHY7-U04'))
    check('results saved earlier are unchanged, another course is unaffected, and undo is refused after first use')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-rule-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
