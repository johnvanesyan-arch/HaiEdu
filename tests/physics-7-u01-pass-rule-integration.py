#!/usr/bin/env python3
"""The Physics 7 Unit 1 pass-rule package, run unchanged on an owned local stack; no target/DSN is accepted.

The course is registered as the older format, with the unit's code, its ten skill codes and invented questions and pupils.
Final checks and reviews are started, answered and scored by the real Edge handlers (tests/fixtures/legacy-chapter-i-local.mjs)
against the real database functions. HAIEDU_RULE_EVIDENCE=<directory> also saves the pages' data for the page checks.
"""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('legacy_locks', ROOT / 'tests/legacy-learning-locks-integration.py')
legacy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(legacy)
final, repeat, names, staff, work, locks, years = legacy.final, legacy.repeat, legacy.names, legacy.staff, legacy.work, legacy.locks, legacy.years
require, check, value, p0001 = legacy.require, legacy.check, legacy.value, legacy.p0001
FORWARD, RESTORE, ACTIVATE, DEACTIVATE = (f'supabase/releases/physics-7-u01-pass-rule-1/{n}.sql' for n in ('forward', 'restore', 'activate', 'deactivate'))
UNIT, CODES = 'PHY7-U01', [f'PHY7-U01-S{n:02}' for n in range(1, 11)]
TODAY, DECIDED = 'phy7-u01-v1', 'phy7-u01-i2-v1'
NINE = [n for n in range(1, 11) if n != 7]


def marks(**exact):
    """Right answers per skill, two each unless named: marks(S07=0)."""
    return [exact.get(f'S{n:02}', 2) for n in range(1, 11)]


# 15 and 14 of the 18 counted questions; the raw totals are 15 and 16 of 20.
PASS_15 = marks(S05=1, S07=0, S08=1, S09=1)
FAIL_14 = marks(S02=1, S05=1, S08=1, S09=1)


def encode(item):
    if hasattr(item, 'isoformat'):
        return item.isoformat()
    return float(item) if type(item).__name__ == 'Decimal' else str(item)


class Pupil(legacy.Old):
    """One pupil; practice is written as the released functions write it, the rest goes through the real handlers."""

    def __init__(self, profile, course, person):
        super().__init__(profile, course, person)
        self.page = final.Pupil(profile, course, person)
        self.node = None

    def items(self, mode, count=20, skip=0):
        return super().items(mode, count, skip)

    def practise(self, numbers, correct=True):
        for n in numbers:
            skill = self.course['skills'][n - 1]
            session = self.ask("""INSERT INTO public.learning_sessions(student_id,curriculum_release_id,assessment_blueprint_id,unit_code,mode,target_skill_id,
                planned_item_count,metadata) VALUES (%s,%s,%s,%s,'practice',%s,4,'{}') RETURNING id""", [self.id, self.release, self.blueprints['practice'], self.code, skill])
            for ordinal, item in enumerate([i for s, i in self.course['questions']['practice'] if s == skill][:4], 1):
                self.ask("INSERT INTO public.learning_session_items(session_id,ordinal,skill_id,item_id,selection_reason) VALUES (%s,%s,%s,%s,'test') RETURNING id",
                         [session, ordinal, skill, item])
                self.answer('practice', session, self.questions(session)[-1], correct)
        return self

    def ready(self, numbers=NINE):
        self.go('diagnostic')
        return self.practise(numbers)

    # The real handlers.
    def query(self, request):
        """One database call of a handler, as the service role and in its own transaction, like the service API."""
        given = [('{' + ','.join(p) + '}') if isinstance(p, list) else p for p in request['params']]
        bound = []

        def placeholder(match):
            bound.append(given[int(match[1]) - 1])
            return '%s'
        text = re.sub(r'\$(\d+)', placeholder, request['query'].replace('%', '%%'))
        try:
            with self.profile.connect() as c:
                work.service(c)
                cursor = c.cursor(row_factory=dict_row).execute(text, bound)
                return {'rows': cursor.fetchall()}
        except psycopg.Error as error:
            return {'error': error.diag.message_primary or str(error)}

    def grade(self, body):
        """What the separate grading function writes for one answer."""
        question = next(q for q in self.questions(body['sessionId']) if str(q[0]) == body['sessionItemId'])
        self.ask(*self.receipt(body['sessionId'], question))
        self.ask(*self.record(body['sessionId'], question, self.good))
        return self.ask(*self.receipt(body['sessionId'], question, {'correct': self.good}))['response']

    def say(self, message):
        self.node.stdin.write(json.dumps(message, default=encode) + '\n')
        self.node.stdin.flush()

    def call(self, name, **body):
        if not self.node:
            self.node = subprocess.Popen(['node', 'tests/fixtures/legacy-chapter-i-local.mjs'], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
            self.say({'release': self.release, 'model': self.course['model'], 'blueprints': self.blueprints,
                      'items': {mode: [i for _, i in rows] for mode, rows in self.course['questions'].items()}})
            require(json.loads(self.node.stdout.readline())['ready'], 'unit_1_handlers_not_started')
        self.say({'name': name, 'body': body, 'actor': self.id, 'session': str(self.session)})
        while True:
            message = json.loads(self.node.stdout.readline())
            if 'result' in message:
                self.logs = message['logs']
                return message['result']['status'], message['result']['body']
            self.say(self.query(message) if 'query' in message else self.grade(message['grade']))

    def close(self):
        if self.node:
            self.node.stdin.close()
            require(self.node.wait(20) == 0, 'unit_1_handlers_failed')
            self.node = None

    def status(self):
        code, body = self.call('get-mastery-check-status')
        require(code == 200, f'unit_1_status:{code}:{body}:{self.logs}')
        return body

    def begin_check(self):
        code, body = self.call('start-learning-session', mode='mastery_check')
        require(code == 200 and body.get('session'), f'unit_1_start:{code}:{body}:{self.logs}')
        return body['session']

    def reply(self, session, right, only=None):
        """Answer the open questions, with `right` right answers per skill; `only` stops after that many."""
        given, last = {}, None
        for ordinal, question in enumerate(self.questions(session), 1):
            n = self.course['skills'].index(str(question[2]))
            given[n] = given.get(n, 0) + 1
            if value(self.profile, 'SELECT answered_at IS NOT NULL FROM learning_session_items WHERE id=%s', [question[0]]):
                continue
            if only and ordinal > only:
                break
            for query in self.open(session, question):
                self.ask(*query)
            self.good = given[n] <= right[n]
            last = self.call('submit-mastery-answer', **self.request(session, question))
            if last[0] != 200:
                return last
        return last

    def take(self, right):
        """A whole final check; returns its session and the result the pupil is shown."""
        session = self.begin_check()
        code, body = self.reply(session['id'], right)
        require(code == 200 and body['finalResult'], f'unit_1_finish:{code}:{body}:{self.logs}')
        return session, body['finalResult']

    def review(self):
        code, body = self.call('start-learning-session', mode='chapter_review')
        require(code == 200 and body.get('session'), f'unit_1_review:{code}:{body}:{self.logs}')
        session = body['session']['id']
        for question in self.questions(session):
            self.answer('chapter_review', session, question)
        self.ask('SELECT public.finalize_chapter_review_atomic(%s,%s)', [self.id, session])
        return body['session']

    def saved(self, session):
        return years.profile_rows(self.profile, 'SELECT assessment_result,score_percent::int,metadata FROM learning_sessions WHERE id=%s', [session['id']])[0]

    def history(self, session):
        return self.ask('SELECT public.service_student_history(%s,%s,%s,%s)', [self.id, self.session, 'detail', Jsonb({'kind': 'session', 'id': session['id']})])


def save(name, value):
    if target := os.environ.get('HAIEDU_RULE_EVIDENCE'):
        (Path(target) / f'{name}.json').write_text(json.dumps(value, ensure_ascii=False, default=str))


def rows(profile):
    """Every row of every application table, except the lock register."""
    with profile.connect() as c:
        tables = c.execute("SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN ('public','private') AND tablename<>'ct_gate_registry'").fetchall()
        return {f'{s}.{t}': {r[0] for r in c.execute(f'SELECT to_jsonb(r)::text FROM "{s}"."{t}" r').fetchall()} for s, t in tables}


def difference(before, after):
    return ({t: len(before[t] - after.get(t, set())) for t in before if before[t] - after.get(t, set())},
            {t: len(after[t] - before.get(t, set())) for t in after if after[t] - before.get(t, set())})


def prepared(profile):
    courses = {}
    seed = staff.managed.core.seed_revision_contexts

    def with_courses(database, roles):
        result = seed(database, roles)
        reviewer = staff.managed.core.work.erasure.create_global_admin(database)['id']
        courses['one'] = final.course_fixture.seed(database, roles, reviewer, 'unitone', legacy=True, named=(UNIT, CODES))
        courses['other'] = final.course_fixture.seed(database, roles, reviewer, 'othercourse')
        return result
    staff.managed.core.seed_revision_contexts = with_courses
    try:
        staff.prepare(profile)
    finally:
        staff.managed.core.seed_revision_contexts = seed
    for package in (staff.FORWARD, final.handover.FORWARD, names.FORWARD, years.FORWARD, repeat.FORWARD, *final.LATER, final.FORWARD, legacy.FORWARD):
        locks.package(profile, package)
    return courses


def in_force(profile, *courses):
    """The live site has one attempt policy in force, but each test course adds its own; keep only these."""
    with profile.connect() as c:
        c.execute('SET session_replication_role=replica')
        c.execute("UPDATE academic_mastery_policy_versions SET status=CASE WHEN id=ANY(%s::uuid[]) THEN 'active' ELSE 'retired' END",
                  [[x['lifecycle'] for x in courses]])


def rule_of(dashboard):
    """What the course page receives about the final check."""
    mode = next(m for m in [dashboard.get('modes') or dashboard['modeSpecifications']])['mastery_check']
    return {k: mode.get(k) for k in ('scoringRuleVersion', 'ruleTextHy', 'minimumPercent', 'minimumCorrectBySkill', 'plannedQuestionCount')}


def needed(dashboard):
    return {s['code'] for s in dashboard['skills'] if s['requiredForReadiness']}


def run(profile):
    courses = prepared(profile)
    one = courses['one']
    pupil = lambda: Pupil(profile, one, names.second_pupil(profile, one['people']['A']))
    p = {name: pupil() for name in ('open', 'owed', 'edge', 'low', 'zero', 'rollback', 'three', 'tampered')}
    neighbour = Pupil(profile, one, one['people']['B'])
    other = final.Pupil(profile, courses['other'], courses['other']['people']['A'])
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda x: x[1].ready(range(1, 11) if x[0] in ('open', 'owed') else NINE), p.items()))
    other.prepare()
    in_force(profile, one)
    page = p['edge'].page.dashboard()
    save('course-before', page)
    require(needed(page) == set(CODES), 'unit_1_before_needed')

    # Installing changes no behaviour.
    catalogue, before = repeat.catalogue(profile), rows(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == catalogue and difference(before, rows(profile)) == ({}, {}), 'unit_1_failed_install_left_changes')
    locks.package(profile, FORWARD)
    lost, gained = difference(before, rows(profile))
    print('  changed', lost, 'new', gained)
    require(lost == {'private.curriculum_transition_entry_bindings': 1}, f'unit_1_unexpected_change:{lost}')
    installed = p['edge'].page.dashboard()
    save('course-installed', installed)
    print('  page', rule_of(page), rule_of(installed))
    require(needed(installed) == set(CODES), 'unit_1_install_changed_readiness')
    require(value(profile, """SELECT count(*) FROM pg_proc f CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r
        WHERE f.proname='service_activate_legacy_mastery_rule' AND has_function_privilege(r,f.oid,'EXECUTE')""") == 0, 'unit_1_switch_open')
    locks.package(profile, RESTORE)
    require(repeat.catalogue(profile) == catalogue and difference(before, rows(profile)) == ({}, {}), 'unit_1_restore_not_exact')
    locks.package(profile, FORWARD)
    check('a failed install leaves nothing, undo before use is exact, and installing keeps the rule and the page as they were')

    # Under the earlier rule.
    require([s['code'] for s in p['edge'].status()['requiredSkills']] == [CODES[6]], 'unit_1_today_readiness')
    code, body = p['edge'].call('start-learning-session', mode='mastery_check')
    require(body.get('reason') == 'skills_not_ready', f'unit_1_today_start:{code}:{body}')
    first, result = p['owed'].take(PASS_15)
    require(result['passed'] is False and result['score']['percent'] == 75 and result['scoringRuleVersion'] == TODAY, f'unit_1_today_rule:{result}')
    p['open'].check = p['open'].begin_check()
    p['open'].reply(p['open'].check['id'], PASS_15, only=6)
    check('before the switch: S07 is still needed to start, and 15 of 20 with no S07 answer right fails')

    locks.package(profile, RESTORE, expected=p0001('unit_1_rule_check_open'))
    kept = rows(profile)
    locks.package(profile, ACTIVATE)
    lost, gained = difference(kept, rows(profile))
    require((lost, gained) == ({}, {'private.legacy_mastery_rule_activations': 1}), f'unit_1_switch_changed:{lost}:{gained}')
    locks.package(profile, ACTIVATE, expected=p0001('unit_1_rule_already_switched'))
    locks.package(profile, RESTORE, expected=p0001('unit_1_rule_in_use'))
    page = p['edge'].page.dashboard()
    save('course-after', page)
    print('  page', rule_of(page))
    require(needed(page) == set(CODES) - {CODES[6]}, 'unit_1_page_readiness')
    check('the switch adds one line and changes nothing else; it cannot run twice, and undoing the install is refused while a check is open or after the switch')

    def after(name):
        x = p.get(name, neighbour)
        if name == 'open':
            require(x.begin_check()['id'] == x.check['id'] and x.status()['rule']['version'] == TODAY, 'unit_1_open_check')
            result = x.reply(x.check['id'], PASS_15)[1]['finalResult']
            require(result['passed'] is False and result['scoringRuleVersion'] == TODAY and result['assessmentResult'] is None, 'unit_1_open_check_rule')
            require(x.state() == 'review_required_attempt_2', 'unit_1_open_check_state')
        elif name == 'owed':
            code, body = x.call('start-learning-session', mode='mastery_check')
            require((code, body['reason']) == (409, 'chapter_review_required'), 'unit_1_owed_review_skipped')
            x.review()
            second, result = x.take(PASS_15)
            require(result['passed'] is True and x.state() == 'mastery_passed', 'unit_1_second_attempt')
            seen = [{str(q[1]) for q in x.questions(s['id'])} for s in (first, second)]
            require(not seen[0] & seen[1], 'unit_1_question_repeated')
        elif name in ('edge', 'neighbour'):
            session, result = x.take(PASS_15)
            require(len(x.questions(session['id'])) == 20 and result['passed'] is True, f'unit_1_15_of_18:{result}')
            require(result['assessmentResult']['score'] == {'correct': 15, 'answered': 18, 'percent': 83}, 'unit_1_shown_score')
            outcome, raw, metadata = x.saved(session)
            require((outcome, raw, metadata['scoringRuleVersion']) == ('passed', 75, DECIDED), 'unit_1_saved')
            shown = x.history(session)
            if name == 'edge':
                save('history-passed', shown)
                save('status-passed', x.status())
                save('course-passed', x.page.dashboard())
            require('"percent": 83' in json.dumps(shown) and '"answered": 18' in json.dumps(shown), f'unit_1_history:{json.dumps(shown)[:900]}')
        elif name in ('low', 'zero'):
            _, result = x.take(FAIL_14 if name == 'low' else marks(S03=0))
            counted = result['assessmentResult']['score']['correct']
            require(result['passed'] is False and counted == (14 if name == 'low' else 16), f'unit_1_{name}:{result}')
            require(x.state() == 'review_required_attempt_2' and CODES[6] not in [s['code'] for s in result['failedSkills']], 'unit_1_review_target')
            save(f'status-{name}', x.status())
            questions = [str(q[2]) for q in x.questions(x.review()['id'])]
            require(one['skills'][6] in questions, 'unit_1_review_left_s07_out')
        elif name == 'rollback':
            x.check = x.begin_check()
            x.reply(x.check['id'], PASS_15, only=5)
        elif name == 'three':
            seen = []
            for number in range(3):
                session, result = x.take(marks(**{f'S{n:02}': 0 for n in NINE}))
                seen += [str(q[1]) for q in x.questions(session['id'])]
                require(result['passed'] is False and result['score']['correct'] == 2, 'unit_1_s07_rescued')
                if number < 2:
                    x.review()
            code, body = x.call('start-learning-session', mode='mastery_check')
            require(x.state() == 'mastery_failed_final' and len(set(seen)) == 60 and body['reason'] == 'mastery_failed_final', 'unit_1_three_attempts')
        elif name == 'tampered':
            session = x.begin_check()
            with profile.connect() as c:
                c.execute("UPDATE learning_sessions SET metadata=jsonb_set(metadata,'{scoringRuleCriteria,minimumPercent}','10') WHERE id=%s", [session['id']])
            code, body = x.reply(session['id'], marks(**{f'S{n:02}': 0 for n in NINE}))
            require((code, body['error'], x.saved(session)[0], x.state()) == (409, 'legacy_mastery_rule_mismatch', None, 'mastery_ready'),
                    f'unit_1_tampered:{code}:{body}:{x.saved(session)[0]}:{x.state()}')
    neighbour.ready()
    with ThreadPoolExecutor(5) as pool:
        running = {name: pool.submit(after, name) for name in [*p, 'neighbour']}
    failed = {name: str(job.exception())[:900] for name, job in running.items() if job.exception()}
    require(not failed, f'unit_1_after:{failed}')
    check('new rule: 15 of 18 passes with no S07 answer right, 14 of 18 fails with both right, and a counted skill with none right fails')
    check('all 20 questions are still given; the pupil is shown 15 of 18, and the result history shows the same')
    check('a check open at the switch is scored by the rule it started with; owed reviews, used attempts and unseen questions stay')
    check('S07 is never a target after a failed check but stays in the review; three failures still end the attempts')
    check('a changed saved rule is refused and nothing is scored; a second school works the same')

    kept = rows(profile)
    locks.package(profile, DEACTIVATE)
    require(difference(kept, rows(profile)) == ({}, {'private.legacy_mastery_rule_activations': 1}), 'unit_1_return_changed')
    result = p['rollback'].reply(p['rollback'].check['id'], PASS_15)[1]['finalResult']
    require(result['passed'] is True and result['scoringRuleVersion'] == DECIDED, 'unit_1_return_open_check')
    require(p['rollback'].saved(p['rollback'].check)[2]['scoringRuleVersion'] == DECIDED, 'unit_1_return_saved')
    last = pupil().ready()
    require(needed(last.page.dashboard()) == set(CODES) and last.status()['eligible'] is False, 'unit_1_return_readiness')
    now = rows(profile)
    done = {r for r in kept['public.learning_sessions'] if json.loads(r)['status'] == 'completed'}
    require(done <= now['public.learning_sessions'] and kept['public.attempts'] <= now['public.attempts'], 'unit_1_history_changed')
    locks.package(profile, ACTIVATE)
    require(last.status()['eligible'] is True, 'unit_1_switch_again')
    in_force(profile, one, courses['other'])
    other.go('mastery_check')
    require(other.state() == 'mastery_passed', 'unit_1_other_course')
    for x in (*p.values(), neighbour, last):
        x.close()
    check('returning to the earlier rule works at any time; open checks and saved results keep their rule; other courses are unaffected')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-rule-one-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
