#!/usr/bin/env python3
"""The skill-readiness package, run unchanged on an owned local stack; no target/DSN is accepted.

Invented questions and pupils. Help is opened and answers are given through the real database functions; the older-format
course goes through its real Edge handlers. HAIEDU_READINESS_EVIDENCE=<directory> also saves the course page's data.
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
spec = importlib.util.spec_from_file_location('unit_one_rule', ROOT / 'tests/physics-7-u01-pass-rule-integration.py')
rule = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rule)
final, names, work, locks, years, repeat = rule.final, rule.names, rule.work, rule.locks, rule.years, rule.repeat
require, check, value, p0001 = rule.require, rule.check, rule.value, rule.p0001
FORWARD, RESTORE = (f'supabase/releases/skill-readiness-unaided-1/{n}.sql' for n in ('forward', 'restore'))
WINDOW = 5
DASHBOARD = 'public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'


class Pupil(final.Pupil):
    def ask(self, query, args):
        """The first use of protected forms registers them and briefly refuses others."""
        for _ in range(400):
            try:
                return super().ask(query, args)
            except psycopg.errors.LockNotAvailable:
                time.sleep(.05)
        raise AssertionError('readiness_busy_for_ever')

    def reply(self, session, correct=True, help=False):
        question = self.operation(session, 'serve')
        if question.get('complete'):
            return question
        if help:
            self.operation(session, 'help', {'sessionItemId': question['sessionItemId']})
        option = next(o for o in question['item']['options'] if o['content_hy'].startswith('Correct') == correct)
        self.operation(session, 'answer', {'sessionItemId': question['sessionItemId'], 'itemId': question['item']['id'], 'response': {'value': option['option_key']}})
        return None

    def skill(self, number=0):
        return next(s for s in self.dashboard()['skills'] if s['id'] == self.course['skills'][number])

    def begin(self, number=0):
        started = self.ask('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,%s,NULL,false)',
                           [self.person['studentId'], self.session, self.enrollment, self.blueprints['practice'], self.course['skills'][number]])
        return started['session']['id']

    def practise(self, number=0, **how):
        """One practice session, always answering in the same way."""
        session = self.begin(number)
        while not (end := self.reply(session, **how)):
            pass
        return end['summary']

    def refusal(self):
        try:
            self.ask(*self.start())
        except psycopg.Error as error:
            return error.diag.message_primary
        return 'started'


def guides(profile, course):
    """Every invented skill gets one published help text, so that help can really be opened."""
    with profile.connect() as c:
        for skill in course['skills']:
            c.execute("""INSERT INTO skill_remediation_guides(skill_id,misconception_code,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,status,guide_version)
                SELECT %s,'invented','Invented','Invented','Invented','Invented','Invented','published',1
                WHERE NOT EXISTS (SELECT FROM skill_remediation_guides WHERE skill_id=%s AND status='published')""", [skill, skill])


def seen(skill):
    return skill['ready'], skill.get('needsUnaidedAnswer')


def run(profile):
    courses = rule.prepared(profile)
    locks.package(profile, rule.FORWARD)
    locks.package(profile, rule.ACTIVATE)
    course, one = courses['other'], courses['one']
    guides(profile, course)
    pupil = lambda: Pupil(profile, course, names.second_pupil(profile, course['people']['A']))
    p = {name: pupil() for name in ('helped', 'open', 'checked', 'earlier', 'alone', 'fresh', 'again')}

    def before(name):
        """Every starting answer wrong (but for one pupil), so nothing yet counts as right without help."""
        x = p[name]
        x.go('diagnostic', correct=name == 'again')
        if name in ('helped', 'checked', 'earlier'):
            for number in range(len(course['skills'])):
                for _ in range(6):
                    if x.skill(number)['ready']:
                        break
                    x.practise(number, help=True)
                require(x.skill(number)['ready'], f'readiness_never_ready:{name}')
        if name == 'open':
            x.practice = x.begin()
            x.reply(x.practice, help=True)
        if name == 'checked':
            x.check = x.launch('mastery_check')['session']['id']
        if name == 'earlier':
            x.go('mastery_check', correct=False)
    with ThreadPoolExecutor(7) as pool:
        list(pool.map(before, p))
    unaided = value(profile, 'SELECT count(*) FROM attempts WHERE student_id=ANY(%s::uuid[]) AND correct AND NOT hint_used', [[p[n].person['studentId'] for n in ('helped', 'checked')]])
    require(unaided == 0 and p['helped'].skill()['ready'] is True, 'readiness_problem_not_reproduced')
    check('before: a pupil who opened help on every question and never answered alone is ready for the final check')

    # Installing, undoing and installing again.
    catalogue, rows = repeat.catalogue(profile), rule.rows(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == catalogue and rule.difference(rows, rule.rows(profile)) == ({}, {}), 'readiness_failed_install_left_changes')
    locks.package(profile, FORWARD)
    lost, gained = rule.difference(rows, rule.rows(profile))
    require(lost == gained == {'private.curriculum_transition_entry_bindings': 1}, f'readiness_unexpected_change:{lost}:{gained}')
    locks.package(profile, FORWARD, expected=p0001('skill_readiness_already_installed'))
    require(value(profile, """SELECT count(*) FROM unnest(ARRAY['anon','authenticated','service_role']) r
        WHERE has_function_privilege(r,'private.governed_skill_score_route(uuid,uuid,uuid,uuid)','EXECUTE')""") == 0, 'readiness_helper_open')
    locks.package(profile, RESTORE)
    require(repeat.catalogue(profile) == catalogue and rule.difference(rows, rule.rows(profile)) == ({}, {}), 'readiness_restore_not_exact')
    locks.package(profile, RESTORE, expected=p0001('skill_readiness_not_installed'))
    locks.package(profile, FORWARD)
    check('a failed install leaves nothing, undo is exact, and only three functions, one new helper and one recorded hash change')

    # The pupil who always used help.
    x = p['helped']
    require(seen(x.skill()) == (False, True), f'readiness_page:{x.skill()}')
    require(x.refusal() == 'skills_not_ready', 'readiness_start_not_refused')
    save('course-needs-unaided', x.dashboard())
    summary = x.practise(0)
    require((summary['answered'], summary['reason']) == (1, 'mastery_reached'), f'readiness_one_answer:{summary}')
    require(seen(x.skill()) == (True, False) and seen(x.skill(1)) == (False, True), 'readiness_after_one_answer')
    for number in range(1, len(course['skills'])):
        x.practise(number)
    require(x.refusal() == 'started', 'readiness_start_after')
    check('after: that pupil sees what is missing, one right answer without help per skill is enough, and the final check opens')

    # "Latest" means the last five answers.
    x = p['again']
    x.practise(0)
    require(seen(x.skill()) == (True, False), 'readiness_unaided_pupil')
    for answered in range(1, WINDOW + 1):
        write_helped(profile, x)
        require(seen(x.skill()) == ((True, False) if answered < WINDOW else (False, True)), f'readiness_window:{answered}:{x.skill()}')
    check('an answer without help counts while it is among the last five answers, and not after five newer answers with help')

    # Practice goes on until the rule is met or its questions run out.
    x = p['open']
    while not (end := x.reply(x.practice, help=True)):
        pass
    require(end['summary']['answered'] == end['summary']['planned'] and x.skill()['ready'] is False, f"readiness_open_practice:{end['summary']}")
    x = p['alone']
    x.practise(0)
    require(seen(x.skill()) == (True, False), 'readiness_alone')
    x = p['fresh']
    x.practise(0, correct=False)
    require(seen(x.skill()) == (False, False), 'readiness_low_score')
    check('practice with help on every question runs to its last question; answering alone makes the skill ready; a low score is not called almost ready')

    # Work and results from before the change.
    x = p['checked']
    require(x.launch('mastery_check')['session']['id'] == x.check, 'readiness_open_check')
    x.finish('mastery_check', x.check)
    require(x.state() == 'mastery_passed', 'readiness_open_check_result')
    x = p['earlier']
    require(x.state() == 'review_required_attempt_2' and x.skill()['ready'] is False, 'readiness_earlier_state')
    x.go('chapter_review', correct=False)
    x.go('mastery_check')
    require(x.state() == 'mastery_passed', 'readiness_second_attempt')
    check('a final check already open is finished, and the second attempt after a review needs no new readiness')

    old = rule.Pupil(profile, one, names.second_pupil(profile, one['people']['A']))
    old.good = False
    old.go('diagnostic')
    old.practise(rule.NINE)
    first = rule.CODES[0]
    rule.in_force(profile, one)
    require(old.status()['eligible'] is True, 'readiness_old_course_ready')
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        c.execute('UPDATE attempts SET hint_used=true WHERE student_id=%s AND skill_id=%s', [old.id, one['skills'][0]])
    status = old.status()
    require(status['eligible'] is False and [(s['code'], s['needsUnaidedAnswer']) for s in status['requiredSkills']] == [(first, True)], f'readiness_old_status:{status}')
    code, body = old.call('start-learning-session', mode='mastery_check')
    require([(s['code'], s['needsUnaidedAnswer']) for s in body['requiredSkills']] == [(first, True)], f'readiness_old_start:{code}:{body}')
    page = next(s for s in old.page.dashboard()['skills'] if s['code'] == first)
    require(seen(page) == (False, True), 'readiness_old_page')
    code, body = old.call('start-learning-session', mode='practice', targetSkillId=one['skills'][0])
    require(code == 200, f'readiness_old_practice:{code}:{body}:{old.logs}')
    practice = body['session']['id']
    code, body = old.call('get-session-item', sessionId=practice)
    require(code == 200 and not body.get('complete'), f'readiness_old_practice_ended:{code}:{body}:{old.logs}')
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        c.execute('UPDATE attempts SET hint_used=false WHERE student_id=%s AND skill_id=%s', [old.id, one['skills'][0]])
        c.execute('DELETE FROM learning_session_items WHERE session_id=%s', [practice])
    code, body = old.call('get-session-item', sessionId=practice)
    require(code == 200 and body['complete'] and body['summary']['reason'] == 'mastery_reached', f'readiness_old_practice_goes_on:{code}:{body}')
    require(old.status()['eligible'] is True, 'readiness_old_course_opens')
    old.close()
    check('the older-format course decides the same way in its own functions and in the database, and its practice ends by the same rule')
    kept = rule.rows(profile)
    require(rows['public.attempts'] - kept['public.attempts'] == {r for r in rows['public.attempts'] if json.loads(r)['student_id'] == old.id}, 'readiness_history_changed')
    check('saved answers from before the change are unchanged')


def write_helped(profile, pupil):
    """One more right answer with help, newer than the rest."""
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        c.execute("""INSERT INTO attempts SELECT (jsonb_populate_record(a,jsonb_build_object('id',gen_random_uuid(),'hint_used',true,'correct',true,
            'learning_session_item_id',NULL,'created_at',clock_timestamp()))).* FROM attempts a WHERE a.student_id=%s AND a.skill_id=%s ORDER BY created_at DESC LIMIT 1""",
                  [pupil.person['studentId'], pupil.course['skills'][0]])


def save(name, data):
    if target := os.environ.get('HAIEDU_READINESS_EVIDENCE'):
        (Path(target) / f'{name}.json').write_text(json.dumps(data, ensure_ascii=False, default=str))


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-readiness-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
