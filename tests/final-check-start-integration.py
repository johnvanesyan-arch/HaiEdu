#!/usr/bin/env python3
"""Pupils start final checks and hear recordings at the same time, on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import os
from pathlib import Path
import sys
import tempfile
from threading import Barrier
import time
from uuid import uuid4

import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests/fixtures'))
import final_check_course as course_fixture

spec = importlib.util.spec_from_file_location('repeat_year', ROOT / 'tests/repeat-year-integration.py')
repeat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repeat)
names, handover, staff, work, locks, years = repeat.names, repeat.handover, repeat.staff, repeat.work, repeat.locks, repeat.years
require, check, held, close, value, p0001 = repeat.require, repeat.check, work.held, work.close, repeat.value, repeat.p0001
FORWARD = 'supabase/releases/final-check-start-1/forward.sql'
RESTORE = 'supabase/releases/final-check-start-1/restore.sql'
LATER = [f'supabase/releases/{name}/forward.sql' for name in ('pupil-results-1', 'sent-practice-1', 'sent-practice-2', 'sent-practice-3',
                                                              'sent-practice-4', 'sent-practice-5', 'regions-1', 'platform-learning-1')]
CLASS = 6
ASSESSED, PRACTICE = ('SELECT public.service_assessed_audio(%s,%s,%s,%s,%s,%s)', 'SELECT public.service_learning_audio(%s,%s,%s,%s,%s,NULL)')


class Pupil(repeat.Pupil):
    def __init__(self, profile, course, person):
        super().__init__(profile, person)
        self.course = course
        self.blueprints = course['blueprints']

    def start(self, mode='mastery_check'):
        return ('SELECT public.service_launch_governed_learning(%s,%s,%s,%s,NULL,NULL,false)',
                [self.person['studentId'], self.session, self.enrollment, self.blueprints[mode]])

    def open(self, session):
        return ('SELECT public.service_governed_learning_operation(%s,%s,%s,%s,%s)',
                [self.person['studentId'], self.session, session, 'serve', Jsonb({})])

    def sound(self, mode, session, item, action, payload=None):
        if mode in ('diagnostic', 'mastery_check'):
            return ASSESSED, [self.person['studentId'], self.session, action, session, item, Jsonb(payload or {})]
        return PRACTICE, [self.person['studentId'], self.session, action, session, item]

    def listen(self, mode, session, item):
        """Play the whole recording once, as the player reports it."""
        self.ask(*self.sound(mode, session, item, 'load'))
        self.ask(*self.sound(mode, session, item, 'fetched'))
        if mode in ('diagnostic', 'mastery_check'):
            play = {'clientId': str(uuid4()), 'playId': str(uuid4())}
            for action, position in (('begin', 0), ('progress', 100), ('complete', course_fixture.RECORDING_MS - 80)):
                state = self.ask(*self.sound(mode, session, item, action, {**play, 'positionMs': position}))
            require(state['completed'] is True, 'final_check_recording_not_completed')
        else:
            self.ask(*self.sound(mode, session, item, 'started'))
            time.sleep(course_fixture.RECORDING_MS / 1000 + 0.05)
            self.ask(*self.sound(mode, session, item, 'completed'))

    def finish(self, mode, session, correct=True):
        seen, heard = [], set()
        while not (question := self.operation(session, 'serve')).get('complete'):
            item = question['item']['id']
            seen.append(item)
            if self.course['items'][item] == 'audio' and (mode in ('practice', 'chapter_review') or 'once' not in heard):
                self.listen(mode, session, question['sessionItemId'])
                heard.add('once')
            option = next(o for o in question['item']['options'] if o['content_hy'].startswith('Correct') == correct)
            self.operation(session, 'answer', {'sessionItemId': question['sessionItemId'], 'itemId': item, 'response': {'value': option['option_key']}})
        return seen

    def until_audio(self, session):
        """The first question with a recording, answering any before it."""
        while self.course['items'][(question := self.operation(session, 'serve'))['item']['id']] != 'audio':
            self.operation(session, 'answer', {'sessionItemId': question['sessionItemId'], 'itemId': question['item']['id'], 'response': {'value': 'A'}})
        return question

    def go(self, mode, correct=True):
        started = self.launch(mode)
        require(started.get('resumed') is False, f'final_check_launch:{mode}:{str(started)[:200]}')
        return self.finish(mode, started['session']['id'], correct)

    def prepare(self):
        """The starting check and enough practice for the final check."""
        self.go('diagnostic')
        for _ in range(12):
            if all(s['ready'] for s in self.dashboard()['skills']):
                return self
            self.go('practice')
        raise AssertionError('final_check_pupil_never_ready')

    def state(self):
        return self.dashboard()['lifecycle']['state']


def attempt(profile, query, barrier=None):
    """Return (outcome, value) of one service request. Only the lock conflict and declared service errors are outcomes."""
    with profile.connect() as c:
        if barrier:
            barrier.wait()
        try:
            with c.transaction():
                c.execute("SET LOCAL statement_timeout='20s'")
                work.service(c)
                return 'ok', c.execute(*query).fetchone()[0]
        except psycopg.Error as error:
            if (error.sqlstate, error.diag.message_primary) == locks.BUSY:
                return 'busy', None
            if error.sqlstate == 'P0001':
                return error.diag.message_primary, None
            raise  # Deadlocks, timeouts and database errors always fail the test.


def waits(profile, query):
    """Whether the request waits for another open request, which live gives up after eight seconds."""
    with profile.connect() as c:
        try:
            with c.transaction(force_rollback=True):
                c.execute("SET LOCAL lock_timeout='1s'")
                work.service(c)
                c.execute(*query)
        except psycopg.errors.LockNotAvailable as error:
            require(error.diag.message_primary == 'canceling statement due to lock timeout', 'final_check_refused_instead_of_waiting')
            return True
    return False


def together(profile, queries):
    barrier = Barrier(len(queries), timeout=30)
    with ThreadPoolExecutor(len(queries)) as pool:
        return list(pool.map(lambda q: attempt(profile, q, barrier), queries))


def holding(profile, query):
    """An uncommitted request of someone else, as when two requests overlap."""
    def begin(c):
        work.service(c)
        return c.execute(*query).fetchone()
    return held(profile, begin)


def shared_counters(profile):
    return value(profile, "SELECT coalesce(jsonb_object_agg(fence_kind||entity_id,generation),'{}') FROM private.mastery_form_serialization_fences WHERE fence_kind<>'learner'")


def sources(profile):
    return repeat.catalogue(profile)


def run(profile):
    courses = {}
    seed = staff.managed.core.seed_revision_contexts

    def with_courses(database, roles):
        result = seed(database, roles)
        reviewer = staff.managed.core.work.erasure.create_global_admin(database)['id']
        courses['plain'] = course_fixture.seed(database, roles, reviewer, 'plaincourse')
        courses['media'] = course_fixture.seed(database, roles, reviewer, 'mediacourse', media=True)
        courses['unused'] = course_fixture.seed(database, roles, reviewer, 'unusedcourse', media=True)
        courses['reviewer'] = reviewer
        return result
    staff.managed.core.seed_revision_contexts = with_courses
    try:
        staff.prepare(profile)
    finally:
        staff.managed.core.seed_revision_contexts = seed
    for package in (staff.FORWARD, handover.FORWARD, names.FORWARD, years.FORWARD, repeat.FORWARD, *LATER):
        locks.package(profile, package)
    reviewer = courses.pop('reviewer')
    everyone = {}
    for key in ('plain', 'media'):
        course = courses[key]
        people = [names.second_pupil(profile, course['people']['A']) for _ in range(2 * CLASS + 2)]
        everyone[key] = [Pupil(profile, course, person) for person in people]
        everyone[key][0].prepare()
        everyone[key][0].go('mastery_check')  # First use registers the forms and their recordings.
    bystander = Pupil(profile, courses['plain'], courses['plain']['people']['B'])
    dashboard = (repeat.DASHBOARD, [bystander.person['studentId'], bystander.session, bystander.enrollment, bystander.release, bystander.unit])

    # One at a time: before the change these preparations refuse one another.
    before = {key: [pupil.prepare() for pupil in pupils[1:CLASS + 1]] for key, pupils in everyone.items()}
    counts = {}
    for key, pupils in before.items():
        outcomes = [o for o, _ in together(profile, [p.start() for p in pupils])]
        require(set(outcomes) <= {'ok', 'busy'} and 'busy' in outcomes, f'final_check_problem_not_reproduced:{key}:{outcomes}')
        counts[key] = outcomes.count('busy')
        pupils.insert(0, pupils.pop(outcomes.index('busy')))  # First: a pupil who was refused, so has nothing open.
    listener = everyone['media'][-1]
    practice = listener.launch('diagnostic')['session']['id']
    question = listener.until_audio(practice)
    overlap = {'start': before['plain'][0].start(), 'start with audio': before['media'][0].start(), 'open audio question': listener.open(practice),
               'play recording': listener.sound('diagnostic', practice, question['sessionItemId'], 'load')}
    holder = holding(profile, dashboard)
    for name, query in overlap.items():
        require(attempt(profile, query)[0] == 'busy', f'final_check_overlap_not_reproduced:{name}')
    classmate = before['plain'][0]
    same_page = (repeat.DASHBOARD, [classmate.person['studentId'], classmate.session, classmate.enrollment, classmate.release, classmate.unit])
    require(waits(profile, same_page) and waits(profile, classmate.start('practice')), 'final_check_queue_not_reproduced')
    close(holder)
    check(f"before: of {CLASS} pupils starting together {counts['plain']} (plain) and {counts['media']} (audio) are refused, one open page refuses every start and holds up the same page for others")

    original = sources(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(sources(profile) == original, 'final_check_failed_install_left_changes')
    locks.package(profile, FORWARD)
    changed = sources(profile) ^ original
    require(len(changed) == 16, f'final_check_unexpected_catalogue_change:{len(changed)}')  # 6 functions and 2 hashes, old and new.
    locks.package(profile, FORWARD, expected=p0001('final_check_start_source_drift: private.bind_mastery_form_selection(uuid)'))
    check('a failed install changes nothing, a second install is refused, and only six functions and two recorded hashes change')

    counters = shared_counters(profile)
    holder = holding(profile, dashboard)
    require(not waits(profile, same_page) and not waits(profile, classmate.start('practice')), 'final_check_still_queues')
    for name, query in overlap.items():
        outcome = attempt(profile, query)[0]
        require(outcome == 'ok', f'final_check_overlap_still_refused:{name}:{outcome}')
    everything(profile, everyone, courses)
    close(holder)
    require(shared_counters(profile) == counters, 'final_check_start_still_writes_shared_counters')
    check('a class works through both courses at once while another page is open: nothing is refused')

    check_same_pupil(profile, everyone)
    check_transition(profile, courses, everyone)
    check_strict(profile, courses, everyone, reviewer, bystander, listener, practice, question)
    locks.package(profile, RESTORE)
    require(sources(profile) == original, 'final_check_restore_not_exact')
    holder = holding(profile, dashboard)
    require(attempt(profile, listener.open(practice))[0] == 'busy', 'final_check_restore_not_effective')
    close(holder)
    locks.package(profile, FORWARD)
    require(sources(profile) ^ original == changed, 'final_check_reinstall_not_exact')
    check('undo is exact and the change installs again')


def everything(profile, everyone, courses):
    """Starting check, practice, a failed final check, the review and a pass, all pupils of both courses at once."""
    pupils = [p for group in everyone.values() for p in group[CLASS + 1:2 * CLASS + 1]]

    def learn(pupil):
        pupil.prepare()
        first = pupil.go('mastery_check', correct=False)
        failed = pupil.state()
        pupil.go('chapter_review')
        second = pupil.go('mastery_check')
        return failed, pupil.state(), first, second
    with ThreadPoolExecutor(len(pupils)) as pool:
        results = list(pool.map(learn, pupils))
    for pupil, (failed, passed, first, second) in zip(pupils, results):
        forms = [set(r[0] for r in years.profile_rows(profile, 'SELECT item_id::text FROM assessment_form_items WHERE form_id=%s', [f]))
                 for f in pupil.course['forms']]
        require((failed, passed) == ('review_required_attempt_2', 'mastery_passed'), f'final_check_wrong_state:{failed}:{passed}')
        require((set(first), set(second)) == (forms[0], forms[1]) and len(first) == len(second) == 4, 'final_check_wrong_form')
    waiting = [p for group in everyone.values() for p in group[1:CLASS + 1]]
    outcomes = together(profile, [p.start() for p in waiting])
    require([o for o, _ in outcomes] == ['ok'] * len(waiting), f'final_check_start_refused:{outcomes}')
    require(len({r['session']['id'] for _, r in outcomes}) == len(waiting), 'final_check_sessions_mixed')


def check_same_pupil(profile, everyone):
    """Two tabs of one pupil: one session, and one set of reserved questions."""
    for key, pupils in everyone.items():
        pupil = pupils[0]
        pupil.go('chapter_review')
        fresh = Pupil(profile, pupil.course, names.second_pupil(profile, pupil.person)).prepare()
        outcomes = together(profile, [fresh.start()] * 4)
        started = {r['session']['id'] for o, r in outcomes if o == 'ok'}
        require({o for o, _ in outcomes} <= {'ok', 'busy'} and len(started) == 1, f'final_check_two_tabs:{key}:{outcomes}')
        rows = years.profile_rows(profile, """SELECT count(DISTINCT s.id),count(li.id),count(DISTINCT li.item_id) FROM learning_sessions s
            JOIN learning_session_items li ON li.session_id=s.id WHERE s.student_id=%s AND s.mode='mastery_check'""", [fresh.person['studentId']])
        require(rows == [(1, 4, 4)], f'final_check_two_tabs_rows:{key}:{rows}')
    check('one pupil starting twice at once still gets one final check')


def check_transition(profile, courses, everyone):
    """A curriculum change and these requests still exclude each other within a programme, and only there."""
    media = Pupil(profile, courses['media'], names.second_pupil(profile, courses['media']['people']['A'])).prepare()
    plain = Pupil(profile, courses['plain'], names.second_pupil(profile, courses['plain']['people']['A'])).prepare()
    programme, elsewhere = courses['media']['programme'], courses['plain']['programme']

    def both_orders(query):
        holder = held(profile, lambda c: c.execute(locks.APPLY, [programme]))
        require(attempt(profile, query)[0] == 'busy', 'final_check_change_not_excluded')
        close(holder)
        holder = holding(profile, query)
        with profile.connect() as c:
            locks.refused(c, locks.APPLY, [programme])
            locks.refused(c, 'SELECT private.ct_gate_global(true)')
            with c.transaction(force_rollback=True):
                c.execute(locks.APPLY, [elsewhere])
        close(holder)
    both_orders(media.start())
    session = media.launch('mastery_check')['session']['id']
    both_orders(media.open(session))
    question = media.until_audio(session)
    both_orders(media.sound('mastery_check', session, question['sessionItemId'], 'load'))
    holder = held(profile, lambda c: c.execute(locks.APPLY, [programme]))
    require(attempt(profile, plain.start())[0] == 'ok', 'final_check_other_programme_refused')
    close(holder)
    check('starting, opening and playing still exclude a curriculum change of the same programme in both orders')


def check_strict(profile, courses, everyone, reviewer, bystander, listener, practice, question):
    media, plain = courses['media'], courses['plain']
    item = question['sessionItemId']
    staff_session = work.new_session(profile, reviewer)
    preview = (PRACTICE.replace('%s,%s,NULL)', 'NULL,NULL,%s)'), [reviewer, staff_session, 'preview', question['item']['id']])
    stranger = Pupil(profile, media, media['people']['B'])
    foreign = [stranger.open(practice), stranger.sound('diagnostic', practice, item, 'load'), stranger.sound('practice', practice, item, 'load')]
    unknown = [listener.open(str(uuid4())), listener.sound('diagnostic', str(uuid4()), item, 'load'), listener.sound('practice', None, None, 'load')]
    holder = holding(profile, (repeat.DASHBOARD, [bystander.person['studentId'], bystander.session, bystander.enrollment, bystander.release, bystander.unit]))
    for query in (preview, *foreign, *unknown):
        require(attempt(profile, query)[0] == 'busy', 'final_check_unknown_scope_admitted')
    close(holder)
    require(attempt(profile, preview)[0] == 'ok', 'final_check_staff_preview_broken')
    for query in (*foreign, *unknown):
        outcome = attempt(profile, query)[0]
        require(outcome not in ('ok', 'busy'), f'final_check_foreign_access:{outcome}')
    # Forms stay closed to edits: refused while a pupil starts, and refused for good because the forms are registered.
    fresh = Pupil(profile, plain, names.second_pupil(profile, plain['people']['A'])).prepare()
    form = plain['forms'][0]
    edits = ((p0001('mastery_form_membership_immutable'), 'DELETE FROM assessment_form_items WHERE form_id=%s', [form]),
             (p0001('mastery_form_pool_overlap'), """INSERT INTO assessment_pool_items(pool_id,item_id,enabled,metadata)
                SELECT %s,item_id,true,'{}' FROM assessment_form_items WHERE form_id=%s LIMIT 1""", [plain['practicePool'], form]))
    holder = holding(profile, fresh.start())
    with profile.connect() as c:
        for _, query, args in edits:  # Held out by the pupil's row locks or by the gate.
            try:
                with c.transaction(force_rollback=True):
                    c.execute("SET LOCAL lock_timeout='1s'")
                    c.execute(query, args)
            except psycopg.errors.LockNotAvailable:
                continue
            raise AssertionError('final_check_form_edit_during_start')
    close(holder)
    with profile.connect() as c:
        for expected, query, args in edits:
            locks.refused(c, query, args, expected)
    # The first use of a new form set writes shared rows, so it keeps the exclusive lock.
    entry = 'SELECT private.ct_launch_binding_entry(%s)'
    holder = holding(profile, listener.open(practice))
    with profile.connect() as c:
        locks.refused(c, entry, [courses['unused']['blueprints']['mastery_check']])
        for blueprint in (plain['blueprints']['mastery_check'], media['blueprints']['mastery_check'], courses['unused']['blueprints']['practice']):
            c.execute(entry, [blueprint])
    close(holder)
    check('unknown, foreign and staff requests and first registration stay strict; registered forms stay closed to edits')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-final-check-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
