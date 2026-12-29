#!/usr/bin/env python3
"""The Physics 7 Unit 2 pass-rule package, run unchanged on an owned local stack; no target/DSN is accepted.

The course has the live identities and rules of the unit with invented questions and pupils.
HAIEDU_RULE_EVIDENCE=<directory> also saves the pages' data for the page checks.
"""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import time

import psycopg

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('final_check', ROOT / 'tests/final-check-start-integration.py')
final = importlib.util.module_from_spec(spec)
spec.loader.exec_module(final)
repeat, names, staff, work, locks, years = final.repeat, final.names, final.staff, final.work, final.locks, final.years
require, check, p0001 = final.require, final.check, final.p0001
FORWARD, RESTORE = (f'supabase/releases/physics-7-u02-pass-rule-1/{name}.sql' for name in ('forward', 'restore'))
PLAN = json.loads((ROOT / 'tests/fixtures/physics-7-u02-live-rules.json').read_text())
SKILL = {code[-3:]: identity for code, identity, _ in PLAN['skills']}
SEPARATE = {'S07', 'S09'}
REQUIRED = set(SKILL) - SEPARATE
MODES = ('diagnostic', 'practice', 'mastery_check', 'chapter_review')
BUSY = []
CURRENT = "SELECT purpose,id FROM assessment_blueprints WHERE curriculum_release_id=%s AND status='pilot'"


def wrong(**mistakes):
    """An answering pattern: how many answers are wrong in each named skill."""
    left = dict(mistakes)

    def right(code):
        if left.get(code):
            left[code] -= 1
            return False
        return True
    return right


SEPARATE_WRONG = dict(S07=2, S09=2)


class Pupil(final.Pupil):
    def __init__(self, profile, course, person):
        super().__init__(profile, course, person)
        self.refresh()

    def ask(self, query, args):
        """The first use of protected forms registers them and briefly refuses others; the count shows when that happens."""
        for _ in range(400):
            try:
                return super().ask(query, args)
            except psycopg.errors.LockNotAvailable:
                BUSY.append(query)
                time.sleep(.05)
        raise AssertionError('rule_busy_for_ever')

    def refresh(self):
        """What opening the page again does: the newest published version of each part."""
        self.blueprints = dict(years.profile_rows(self.profile, CURRENT, [self.release]))
        return self

    def reply(self, session, right):
        question = self.operation(session, 'serve')
        if question.get('complete'):
            return None
        item = question['item']['id']
        good = right(self.course['skill_of'][item])
        option = next(o for o in question['item']['options'] if o['content_hy'].startswith('Correct') == good)
        self.operation(session, 'answer', {'sessionItemId': question['sessionItemId'], 'itemId': item, 'response': {'value': option['option_key']}})
        return item

    def finish(self, session, right=wrong()):
        seen = []
        while item := self.reply(session, right):
            seen.append(item)
        return seen

    def go(self, mode, right=wrong(), skill=None):
        started = self.begin(mode, skill)
        return self.finish(started, right)

    def begin(self, mode, skill=None):
        started = self.ask('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,%s,NULL,false)',
                           [self.person['studentId'], self.session, self.enrollment, self.blueprints[mode], skill and SKILL[skill]])
        require(started.get('resumed') is False, f'rule_launch:{mode}:{str(started)[:200]}')
        return started['session']['id']

    def error(self, mode):
        try:
            self.begin(mode)
        except psycopg.Error as error:
            return error.diag.message_primary
        return 'started'

    def skills(self):
        return {s['code'][-3:]: s for s in self.dashboard()['skills']}

    def practise(self, codes):
        """Practice on the named skills only, until each is ready."""
        for code in sorted(codes):
            for _ in range(4):
                if self.skills()[code]['ready']:
                    break
                self.go('practice', skill=code)
            require(self.skills()[code]['ready'], f'rule_never_ready:{code}')
        return self

    def result(self):
        return next(h for h in self.dashboard()['history'] if h['mode'] == 'mastery_check')


def saved(profile):
    """Every row of every application table, except the lock register."""
    with profile.connect() as c:
        tables = c.execute("SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN ('public','private') AND tablename<>'ct_gate_registry'").fetchall()
        return {f'{s}.{t}': {r[0] for r in c.execute(f'SELECT to_jsonb(r)::text FROM "{s}"."{t}" r').fetchall()} for s, t in tables}


def difference(before, after):
    return ({t: len(before[t] - after[t]) for t in before if before[t] - after[t]}, {t: len(after[t] - before[t]) for t in after if after[t] - before[t]})


def evidence(profile, course, name):
    """What the teacher page reads for the class."""
    person = course['people']['A']
    teacher, assignment = years.profile_rows(profile, """SELECT m.person_id,a.id FROM institutional_class_enrollments e
        JOIN teacher_assignments a ON a.id=e.teacher_assignment_id JOIN institutional_memberships m ON m.id=a.teacher_membership_id WHERE e.id=%s""", [person['enrollment']])[0]
    with profile.connect() as c:
        session = work.new_session(profile, str(teacher))
        work.service(c)
        rows = c.execute('SELECT public.service_teacher_dashboard_evidence(%s,%s,%s,%s,%s)', [teacher, session, assignment, course['release'], course['unit']]).fetchone()[0]
    save(name, rows)
    return rows


def save(name, value):
    if target := os.environ.get('HAIEDU_RULE_EVIDENCE'):
        (Path(target) / f'{name}.json').write_text(json.dumps(value, ensure_ascii=False, default=str))


def prepared(profile, course):
    courses = {}
    seed = staff.managed.core.seed_revision_contexts

    def with_course(database, roles):
        result = seed(database, roles)
        reviewer = staff.managed.core.work.erasure.create_global_admin(database)['id']
        course.update(final.course_fixture.seed(database, roles, reviewer, 'unittwo', plan=PLAN))
        courses['other'] = final.course_fixture.seed(database, roles, reviewer, 'othercourse')
        return result
    staff.managed.core.seed_revision_contexts = with_course
    try:
        staff.prepare(profile)
    finally:
        staff.managed.core.seed_revision_contexts = seed
    for package in (staff.FORWARD, final.handover.FORWARD, names.FORWARD, years.FORWARD, repeat.FORWARD, *final.LATER, final.FORWARD,
                    'supabase/releases/legacy-learning-locks-1/forward.sql'):
        locks.package(profile, package)
    code = {identity: short for short, identity in SKILL.items()}
    course['skill_of'] = {item: code[skill] for members in course['questions'].values() for skill, item in members}
    return courses['other']


def forms(profile):
    return [{str(r[0]) for r in years.profile_rows(profile, 'SELECT item_id FROM assessment_form_items WHERE form_id=%s', [f])} for f in PLAN['forms']]


def run(profile):
    course = {}
    other = prepared(profile, course)
    in_form = forms(profile)
    person = course['people']['A']
    pupil = lambda: Pupil(profile, course, names.second_pupil(profile, person))
    old = {name: pupil() for name in ('page', 'final', 'owed', 'review', 'passed', 'practice', 'check')}
    fresh = {name: pupil() for name in ('edge', 'nine', 'zero', 'three', 'unready')}
    school_b = Pupil(profile, course, course['people']['B'])

    # Pupils in every position before the change.
    def ready(p):
        p.go('diagnostic')
        return p.practise(SKILL)

    def before(name):
        p = old[name]
        if name == 'check':
            p.open = p.begin('diagnostic')
            return [p.reply(p.open, wrong()) for _ in range(3)]
        if name == 'practice':
            p.go('diagnostic')
            p.open = p.begin('practice', 'S02')  # Wrong answers: practice ends early once the skill is ready.
            return [p.reply(p.open, lambda code: False) for _ in range(3)]
        if name == 'page':
            p.go('diagnostic')
            p.practise(REQUIRED)
            now, said = p.skills(), p.error('mastery_check')
            require(all(s['requiredForReadiness'] for s in now.values()) and said == 'skills_not_ready',
                    f"rule_before_readiness:{said}:{ {c: (s['requiredForReadiness'], s['ready'], s['mastery']) for c, s in now.items()} }")
            return None
        ready(p)
        if name == 'final':
            p.open, p.pattern = p.begin('mastery_check'), wrong(S02=1, S04=1, **{'S07': 1, 'S09': 1})
            return [p.reply(p.open, p.pattern) for _ in range(3)]
        p.first = p.go('mastery_check', wrong() if name == 'passed' else wrong(**SEPARATE_WRONG))
        if name == 'review':
            p.open = p.begin('chapter_review')
            p.reply(p.open, wrong())
        return None
    with ThreadPoolExecutor(7) as pool:
        list(pool.map(before, old))
    require((old['passed'].state(), old['owed'].state()) == ('mastery_passed', 'review_required_attempt_2'), 'rule_before_states')
    require(old['owed'].result()['correct'] == 12, 'rule_before_score')
    check('before: 12 of 16 with only S07 and S09 wrong fails, and S07 and S09 are needed to start')
    save('page-before', old['page'].dashboard())

    save('functions', dict(years.profile_rows(profile, "SELECT p.oid::regprocedure::text,md5(p.prosrc) FROM pg_proc p WHERE p.pronamespace IN ('public'::regnamespace,'private'::regnamespace)", [])))

    # Installing.
    rows = saved(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(difference(rows, saved(profile)) == ({}, {}), 'rule_failed_install_left_changes')
    locks.package(profile, FORWARD)
    lost, gained = difference(rows, saved(profile))
    print('  changed', lost, 'new', gained)
    # The counters belong to the 48 questions and three forms: internal lock numbers, raised by registering forms.
    counters = 'private.mastery_form_serialization_fences'
    require(lost == {counters: 51, 'public.assessment_blueprints': 4, 'public.learning_model_runtime_bindings': 1}, f'rule_unexpected_change:{lost}')
    locks.package(profile, FORWARD, expected=p0001('unit_2_rule_already_changed'))
    check('a failed install changes nothing; the install changes four version-1 records and one pointer; a second install is refused')
    for config, in years.profile_rows(profile, "SELECT configuration_snapshot FROM assessment_blueprints WHERE curriculum_release_id=%s AND status='pilot'", [course['release']]):
        save('rule-' + config['assessmentPolicy']['mode'], config)
    locks.package(profile, RESTORE)
    lost, _ = difference(rows, saved(profile))
    require(lost == {counters: 51, 'public.learning_model_runtime_bindings': 1}, f'rule_restore:{lost}')
    require(dict(years.profile_rows(profile, CURRENT, [course['release']])).keys() == set(MODES)
            and {str(v) for _, v in years.profile_rows(profile, CURRENT, [course['release']])} == set(PLAN['blueprints'].values()), 'rule_restore_versions')
    old['page'].refresh()
    require(old['page'].error('mastery_check') == 'skills_not_ready', 'rule_restore_not_effective')
    # The package cannot run twice; clear the retired records so that the rest uses the same file.
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        new = [r[0] for r in c.execute("SELECT id FROM assessment_blueprints WHERE curriculum_release_id=%s AND version_number=2", [course['release']]).fetchall()]
        model = c.execute("SELECT id FROM learning_model_configurations WHERE predecessor_id=%s", [PLAN['model']]).fetchone()[0]
        c.execute('DELETE FROM private.mastery_form_selection_bindings WHERE assessment_policy_binding_id IN (SELECT id FROM assessment_policy_bindings WHERE assessment_blueprint_id=ANY(%s))', [new])
        for table, column in (('assessment_policy_bindings', 'assessment_blueprint_id'), ('assessment_blueprint_items', 'assessment_blueprint_id'), ('assessment_blueprints', 'id')):
            c.execute(f'DELETE FROM {table} WHERE {column}=ANY(%s)', [new])
        c.execute('DELETE FROM learning_model_configurations WHERE id=%s', [model])
    locks.package(profile, FORWARD)
    check('undo before first use brings the old rule back')

    # A page opened before the change. The install registers the new rules, so no pupil meets a refusal.
    refusals = len(BUSY)
    require(old['page'].error('practice') == 'assessment_policy_unavailable', old['page'].error('practice'))
    everyone = [*old.values(), *fresh.values(), school_b]
    for p in everyone:
        p.refresh()
    now = old['page'].skills()
    require({c for c, s in now.items() if not s['requiredForReadiness']} == SEPARATE, 'rule_readiness_skills')
    require(not now['S07']['ready'] and not now['S09']['ready'], 'rule_page_pupil_not_representative')
    save('page-after', old['page'].dashboard())
    check('a page left open is refused cleanly; after reloading, S07 and S09 are shown but not needed to start')

    def scored(p, right, state, correct, attempt=None):
        seen = p.go('mastery_check', right)
        result = p.result()
        require((p.state(), result['assessmentResult']['score']['correct'], result['assessmentResult']['score']['answered']) == (state, correct, 12),
                f"rule_score:{p.state()}:{result['assessmentResult']['score']}")
        require(len(seen) == 16 and set(seen) in in_form, 'rule_form')
        return seen

    def after(name):
        p = {**old, **fresh}[name]
        if name == 'page':
            scored(p, wrong(S02=1, S04=1, **SEPARATE_WRONG), 'mastery_passed', 10)
            save('page-passed', p.dashboard())
        elif name == 'final':
            started = p.launch('mastery_check')
            require(started['resumed'] is True and started['session']['id'] == p.open, 'rule_open_check_not_resumed')
            p.finish(p.open, p.pattern)
            require(p.state() == 'review_required_attempt_2' and p.result()['correct'] == 12, 'rule_open_check_wrong_rule')
            p.go('chapter_review')
            scored(p, wrong(S02=1, S04=1, **SEPARATE_WRONG), 'mastery_passed', 10)
            save('mixed-results', p.dashboard())
        elif name in ('owed', 'review'):
            require(p.state() == 'review_required_attempt_2', 'rule_owed_review')
            if name == 'owed':  # An open review is simply opened again instead.
                require(p.error('mastery_check') == 'mastery_check_not_allowed', 'rule_review_skipped')
            p.finish(p.open) if name == 'review' else p.go('chapter_review')
            second = scored(p, wrong(**SEPARATE_WRONG), 'mastery_passed', 12)
            require(not set(second) & set(p.first), 'rule_question_repeated')
            require(p.dashboard()['lifecycle']['attemptsUsed'] == 2, 'rule_attempts_lost')
        elif name == 'passed':
            require(p.state() == 'mastery_passed', 'rule_pass_lost')
        elif name == 'practice':
            again, rest = p.launch('practice')['session'], p.finish(p.open, lambda code: False)
            row = years.profile_rows(profile, 'SELECT status,answered_count,learning_model_configuration_id::text FROM learning_sessions WHERE id=%s', [p.open])[0]
            require(again['id'] == p.open and len(rest) == 5 and row == ('completed', 8, PLAN['model']), f'rule_open_practice:{len(rest)}:{row}')
        elif name == 'check':
            require(p.launch('diagnostic')['session']['id'] == p.open and len(p.finish(p.open)) == 13, 'rule_open_starting_check')
            p.go('practice')
        elif name == 'unready':
            require(p.error('practice') == 'chapter_diagnostic_required', 'rule_starting_check_needed')
            p.go('diagnostic', lambda code: False)
            p.practise(set(SKILL) - {'S03'})
            require(p.error('mastery_check') == 'skills_not_ready', 'rule_supporting_skill_not_needed')
        else:
            p.go('diagnostic')
            p.practise(REQUIRED)
            if name == 'edge':
                scored(p, wrong(S03=1, S08=1), 'mastery_passed', 10)
            elif name == 'nine':
                scored(p, wrong(S02=1, S04=1, S08=1), 'review_required_attempt_2', 9)
            elif name == 'zero':
                scored(p, wrong(S03=2), 'review_required_attempt_2', 10)
            else:
                seen = []
                for number in range(3):
                    seen += p.go('mastery_check', lambda code: code in SEPARATE)
                    if number < 2:
                        p.go('chapter_review')
                require(p.state() == 'mastery_failed_final' and len(set(seen)) == 48 and p.error('mastery_check') != 'started', 'rule_three_attempts')
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(after, [*old, *fresh]))
    check('new rule: 10 of 12 passes whatever S07 and S09 are; 9 of 12 fails even with 13 of 16; both S03 answers wrong fails')
    check('work left open is finished under its own rules; owed reviews, used attempts and earlier passes stay; no question repeats')
    check('three failures still end the attempts; S03 is still needed to start')
    school_b.go('diagnostic')
    school_b.practise(REQUIRED)
    scored(school_b, wrong(**SEPARATE_WRONG), 'mastery_passed', 12)
    mine = evidence(profile, course, 'teacher-evidence')
    require(school_b.person['studentId'] not in json.dumps(mine) and old['page'].person['studentId'] in json.dumps(mine), 'rule_teacher_scope')
    require(len(BUSY) == refusals, f'rule_refused_after_install:{len(BUSY) - refusals}')
    check('a second school works the same and stays separate for the teacher')

    # Results saved before the change are untouched.
    kept = saved(profile)
    done = [r for r in rows['public.learning_sessions'] if json.loads(r)['status'] == 'completed']
    require(done and set(done) <= kept['public.learning_sessions'] and rows['public.attempts'] <= kept['public.attempts'], 'rule_history_changed')
    other_pupil = final.Pupil(profile, other, other['people']['A'])
    other_pupil.prepare().go('mastery_check')
    require(other_pupil.state() == 'mastery_passed', 'rule_other_course')
    locks.package(profile, RESTORE, expected=p0001('unit_2_rule_in_use'))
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
