#!/usr/bin/env python3
"""The skill-readiness package, run unchanged on an owned local stack; no target/DSN is accepted.

Invented questions and pupils. Help is opened and answers are given through the real database functions; the older-format
course goes through its real Edge handlers. HAIEDU_READINESS_EVIDENCE=<directory> also saves the course page's data.
"""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import itertools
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
NEEDED_FORWARD, NEEDED_RESTORE = (f'supabase/releases/skill-answers-needed-1/{n}.sql' for n in ('forward', 'restore'))
HISTORY_FORWARD, HISTORY_RESTORE = (f'supabase/releases/work-history-skills-1/{n}.sql' for n in ('forward', 'restore'))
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

    answers_needed(profile, course, pupil)
    history_skills(profile, course, pupil)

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


def answers_needed(profile, course, pupil):
    """The page's «how many more right answers» is exactly what the unchanged readiness rule then asks for."""
    x, y = pupil(), pupil()
    for each in (x, y):
        each.go('diagnostic', correct=False)
    require('answersNeeded' not in x.skill(), 'needed_before')
    catalogue, rows = repeat.catalogue(profile), rule.rows(profile)
    locks.package(profile, NEEDED_FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == catalogue and rule.difference(rows, rule.rows(profile)) == ({}, {}), 'needed_failed_install_left_changes')
    locks.package(profile, NEEDED_FORWARD)
    lost, gained = rule.difference(rows, rule.rows(profile))
    require(lost == gained == {'private.curriculum_transition_entry_bindings': 1}, f'needed_unexpected_change:{lost}:{gained}')
    locks.package(profile, NEEDED_FORWARD, expected=p0001('answers_needed_already_installed'))
    require(value(profile, """SELECT count(*) FROM unnest(ARRAY['anon','authenticated','service_role']) r
        WHERE has_function_privilege(r,'private.governed_skill_answers_needed(uuid,uuid,uuid,uuid)','EXECUTE')""") == 0, 'needed_helper_open')
    locks.package(profile, NEEDED_RESTORE)
    require(repeat.catalogue(profile) == catalogue and rule.difference(rows, rule.rows(profile)) == ({}, {}), 'needed_restore_not_exact')
    locks.package(profile, NEEDED_RESTORE, expected=p0001('answers_needed_not_installed'))
    locks.package(profile, NEEDED_FORWARD)
    check('answers needed: a failed install leaves nothing, undo is exact, and only one new helper and one recorded hash change')

    # Every pattern of up to six earlier answers, each replayed through the real rule in a transaction that is undone.
    # A zero score keeps the score route out, so the number is exact and not only an upper bound.
    with profile.connect() as c:
        c.autocommit = False
        c.execute('SET session_replication_role=replica')
        student, skill = x.person['studentId'], course['skills'][0]
        release = value(profile, 'SELECT curriculum_release_id FROM attempts WHERE student_id=%s LIMIT 1', [student])
        model = value(profile, 'SELECT learning_model_configuration_id FROM learning_sessions WHERE student_id=%s LIMIT 1', [student])
        sample = value(profile, 'SELECT id FROM attempts WHERE student_id=%s AND skill_id=%s LIMIT 1', [student, skill])
        c.execute('CREATE TEMP TABLE sample_attempt AS SELECT * FROM attempts WHERE id=%s', [sample])
        c.execute('UPDATE student_skill_mastery_by_release SET mastery_score=0 WHERE student_id=%s AND skill_id=%s', [student, skill])
        ask = lambda name: c.execute(f'SELECT private.{name}(%s,%s,%s,%s)', [student, release, skill, model]).fetchone()[0]
        clock = 0

        def write(kind):
            nonlocal clock
            clock += 1
            c.execute("""INSERT INTO attempts SELECT (jsonb_populate_record(a,jsonb_build_object('id',gen_random_uuid(),'item_id',gen_random_uuid(),
                'learning_session_item_id',NULL,'correct',%s::boolean,'hint_used',%s::boolean,'created_at',clock_timestamp()+%s*interval '1 second'))).* FROM sample_attempt a""",
                      [kind != 'wrong', kind == 'helped', clock])
        seen_numbers = set()
        for length in range(0, 7):
            for pattern in itertools.product(('alone', 'helped', 'wrong') if length < 4 else ('alone', 'wrong'), repeat=length):
                c.execute('DELETE FROM attempts WHERE student_id=%s AND skill_id=%s', [student, skill])
                for kind in pattern:
                    write(kind)
                needed = ask('governed_skill_answers_needed')
                seen_numbers.add(needed)
                require(ask('governed_skill_ready') is (needed == 0), f'needed_ready:{pattern}:{needed}')
                for left in range(needed, 0, -1):
                    write('alone')
                    require(ask('governed_skill_ready') is (left == 1) and ask('governed_skill_answers_needed') == left - 1, f'needed_number:{pattern}:{needed}:{left}')
        c.rollback()
    require(seen_numbers == {0, 1, 2, 3, 4}, f'needed_numbers:{seen_numbers}')
    check('answers needed: for every pattern of earlier answers, that many right answers without help open the skill and one fewer does not')

    # Through real sessions: the number on the page falls with each right answer and is hidden during an assessment.
    need = y.skill()['answersNeeded']
    require(need and y.skill()['ready'] is False, f'needed_page:{y.skill()}')
    practice = y.begin()
    y.reply(practice)
    require(y.skill()['answersNeeded'] < need, 'needed_page_falls')
    while not y.reply(practice):
        pass
    require((y.skill()['ready'], y.skill()['answersNeeded']) == (True, 0), f'needed_page_ready:{y.skill()}')
    for number in range(1, len(course['skills'])):
        y.practise(number)
    y.launch('mastery_check')
    require(all(s['answersNeeded'] is None and s['ready'] is None for s in y.dashboard()['skills']), 'needed_shown_during_check')
    check('answers needed: the page number falls with each right answer, reaches 0 when ready and is hidden during a check')


def history_skills(profile, course, pupil):
    """Each finished practice names its own skill, and a failed final check the skills the server itself saved as weak."""
    z = pupil()
    z.prepare()
    z.practise(1)
    z.go('mastery_check', correct=False)
    before = z.dashboard()
    require(not any('targetSkillId' in work or 'weakSkillIds' in work for work in before['history']), 'history_skills_before')
    catalogue, rows = repeat.catalogue(profile), rule.rows(profile)
    locks.package(profile, HISTORY_FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == catalogue and rule.difference(rows, rule.rows(profile)) == ({}, {}), 'history_skills_failed_install_left_changes')
    locks.package(profile, HISTORY_FORWARD)
    lost, gained = rule.difference(rows, rule.rows(profile))
    require(lost == gained == {'private.curriculum_transition_entry_bindings': 1}, f'history_skills_unexpected_change:{lost}:{gained}')
    locks.package(profile, HISTORY_FORWARD, expected=p0001('work_history_skills_already_installed'))
    after = z.dashboard()
    check_work = next(work for work in after['history'] if work['mode'] == 'mastery_check')
    saved = value(profile, "SELECT metadata->'failedSkillIds' FROM learning_sessions WHERE id=%s", [check_work['id']])
    require(saved and check_work['weakSkillIds'] == saved and set(saved) <= {s['id'] for s in after['skills']}, f'history_skills_weak:{check_work}')
    practised = [work for work in after['history'] if work['mode'] == 'practice']
    require(practised and practised[0]['targetSkillId'] == course['skills'][1], f'history_skills_target:{practised[:1]}')
    require(all(work['weakSkillIds'] is None for work in after['history'] if work['mode'] != 'mastery_check'), 'history_skills_extra')
    stripped = {**after, 'history': [{k: v for k, v in work.items() if k not in ('targetSkillId', 'weakSkillIds')} for work in after['history']]}
    require(stripped == before, 'history_skills_changed_something_else')
    locks.package(profile, HISTORY_RESTORE)
    require(repeat.catalogue(profile) == catalogue and rule.difference(rows, rule.rows(profile)) == ({}, {}), 'history_skills_restore_not_exact')
    locks.package(profile, HISTORY_RESTORE, expected=p0001('work_history_skills_not_installed'))
    locks.package(profile, HISTORY_FORWARD)
    check('finished work names the practised skill and a failed check its weak skills; nothing else in the reply changes, and undo is exact')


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
