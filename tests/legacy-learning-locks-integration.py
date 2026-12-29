#!/usr/bin/env python3
"""Pupils of a registered older course learn at the same time, on an owned local stack; no target/DSN is accepted."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import os
from pathlib import Path
import tempfile
from uuid import uuid4

from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('final_check', ROOT / 'tests/final-check-start-integration.py')
final = importlib.util.module_from_spec(spec)
spec.loader.exec_module(final)
repeat, names, staff, work, locks, years = final.repeat, final.names, final.staff, final.work, final.locks, final.years
require, check, held, close, value, p0001 = final.require, final.check, final.held, final.close, final.value, final.p0001
attempt, together, holding = final.attempt, final.together, final.holding
FORWARD = 'supabase/releases/legacy-learning-locks-1/forward.sql'
RESTORE = 'supabase/releases/legacy-learning-locks-1/restore.sql'
CLASS = 6
HELPERS = ('ct_legacy_programme', 'ct_legacy_start_entry', 'ct_legacy_answer_entry')


class Old:
    """One pupil of the older course, making the same service calls and direct writes as its Edge functions."""

    def __init__(self, profile, course, person):
        self.profile, self.course, self.person = profile, course, person
        self.id = person['studentId']
        self.session = work.new_session(profile, self.id)
        self.blueprints, self.release, self.code = course['blueprints'], course['release'], course['code']

    def ask(self, query, args):
        with self.profile.connect() as c:
            work.service(c)
            row = c.execute(query, args).fetchone()
            return row[0] if row else None

    def items(self, mode, count=4, skip=0):
        """`count` questions, two per skill, never one that `skip` moves past."""
        chosen, by_skill = [], {}
        for skill, item in self.course['questions'][mode]:
            by_skill.setdefault(skill, []).append(item)
        for skill, members in by_skill.items():
            chosen += [(skill, item) for item in members[skip:skip + count // len(by_skill)]]
        return [{'ordinal': n, 'skill_id': s, 'item_id': i, 'selection_reason': 'test', 'pool_exhausted': False} for n, (s, i) in enumerate(chosen, 1)]

    def start(self, mode, skip=0, cycle=(1, 1)):
        if mode == 'diagnostic':
            form = value(self.profile, "SELECT id FROM assessment_forms WHERE code=%s", [f"{self.course['key']}_diagnostic_0"])
            return ('SELECT public.start_initial_diagnostic_atomic(%s,%s,%s,%s,%s,%s)',
                    [self.id, self.code, self.release, self.blueprints[mode], form, Jsonb(self.items(mode))])
        if mode == 'mastery_check':
            return ('SELECT public.start_mastery_check_atomic(%s,%s,%s,%s,4,%s,%s)',
                    [self.id, self.release, self.blueprints[mode], self.code, Jsonb({}), Jsonb(self.items(mode, skip=skip))])
        if mode == 'chapter_review':
            return ('SELECT public.start_chapter_review_atomic(%s,%s,%s,%s,%s,%s,%s,%s,%s)',
                    [self.id, self.release, self.blueprints[mode], self.code, Jsonb({}), Jsonb(self.items(mode, skip=skip)), 16, *cycle])
        return ("""INSERT INTO public.learning_sessions(student_id,curriculum_release_id,assessment_blueprint_id,unit_code,mode,target_skill_id,planned_item_count,metadata)
                   VALUES (%s,%s,%s,%s,'practice',%s,4,%s) RETURNING id""",
                [self.id, self.release, self.blueprints[mode], self.code, self.course['skills'][0], Jsonb({})])

    def begin(self, mode, **options):
        started = self.ask(*self.start(mode, **options))
        if mode == 'practice':
            return started
        require(started['resumed'] is False, f'legacy_resumed:{mode}')
        return started['session']['id'] if mode == 'diagnostic' else started['sessionId']

    def add_question(self, session, number):
        """Practice picks its questions one by one and writes them directly."""
        skill, item = [q for q in self.course['questions']['practice'] if q[0] == self.course['skills'][0]][number]
        return ("INSERT INTO public.learning_session_items(session_id,ordinal,skill_id,item_id,selection_reason) VALUES (%s,%s,%s,%s,'test') RETURNING id",
                [session, number + 1, skill, item])

    def questions(self, session):
        return years.profile_rows(self.profile, 'SELECT id,item_id,skill_id FROM learning_session_items WHERE session_id=%s ORDER BY ordinal', [session])

    def open(self, session, question):
        """What opening a question writes: its option order and that it was shown."""
        return [('SELECT public.service_ensure_session_item_option_order(%s)', [question[0]]),
                ('SELECT public.service_record_item_exposure(%s,%s,%s,%s)', [self.id, session, question[0], question[1]])]

    def request(self, session, question):
        return {'sessionId': str(session), 'sessionItemId': str(question[0]), 'itemId': str(question[1]), 'response': {'value': 'A'},
                'responseTimeMs': 900, 'hintUsed': False}

    def receipt(self, session, question, response=None, telemetry=None, kind='legacy-answer'):
        return ('SELECT public.service_legacy_answer_response(%s,%s,%s,%s,%s,%s)',
                [self.id, self.session, kind, Jsonb(self.request(session, question)), Jsonb(response) if response else None,
                 Jsonb(telemetry) if telemetry else None])

    def record(self, session, question, correct=True):
        return ("SELECT public.service_record_session_answer_atomic(%s,%s,%s,%s,%s,%s,NULL,%s,%s,NULL,false,900,now())",
                [self.id, session, question[0], question[1], question[2], Jsonb({'value': 'A'}), int(correct), correct])

    def help(self, session, question):
        return ("SELECT public.record_remediation_help_atomic(%s,%s,%s,%s,%s,'hint_1','pre_answer',1,'skill',%s,1,NULL,NULL,'t','s','c',%s)",
                [self.id, session, question[0], question[2], question[1], question[2], Jsonb({})])

    def answer(self, mode, session, question, correct=True):
        for query in self.open(session, question):
            self.ask(*query)
        if mode == 'practice':
            self.ask(*self.help(session, question))
        require(self.ask(*self.receipt(session, question))['response'] is None, 'legacy_answer_already_given')
        attempt_id = self.ask(*self.record(session, question, correct))['attemptId']
        kind, telemetry, response = 'legacy-answer', None, {'correct': correct}
        if mode in ('practice', 'chapter_review'):
            response['recommendation'] = {'action': 'continue'}
            telemetry = {'policyScope': 'core_after_attempt', 'surface': 'practice_feedback', 'action': 'continue', 'targetSkillId': str(question[2]),
                         'stateSnapshot': {}, 'recommendationSnapshot': {'action': 'continue'}}
        first = self.ask(*self.receipt(session, question, response, telemetry, kind))
        require(first['replayed'] is False, 'legacy_answer_not_saved')
        if telemetry:
            instance = first['response']['recommendation']['instanceId']
            require(instance is not None, 'legacy_recommendation_not_saved')
            self.ask(*self.shown(instance))
        if mode == 'mastery_check':
            self.ask(*self.receipt(session, question, response, None, 'legacy-mastery'))
        again = self.ask(*self.receipt(session, question))
        require(again['replayed'] is True and again['response'] == first['response'], 'legacy_answer_not_replayed')
        return attempt_id

    def shown(self, instance):
        """The browser reports that the advice was shown; the Edge function copies the issued row."""
        return ("""INSERT INTO public.recommendation_events(recommendation_instance_id,student_id,event_type,policy_scope,surface,action,target_skill_id,
                     curriculum_release_id,assessment_blueprint_id,learning_model_configuration_id,model_provenance_status,learning_session_id,attempt_id,
                     state_snapshot,recommendation_snapshot)
                   SELECT recommendation_instance_id,student_id,'shown',policy_scope,surface,action,target_skill_id,curriculum_release_id,
                     assessment_blueprint_id,learning_model_configuration_id,model_provenance_status,learning_session_id,attempt_id,state_snapshot,
                     recommendation_snapshot FROM public.recommendation_events WHERE recommendation_instance_id=%s AND event_type='issued' RETURNING id""", [instance])

    def go(self, mode, correct=True, **options):
        session = self.begin(mode, **options)
        if mode == 'practice':
            for number in range(4):
                self.ask(*self.add_question(session, number))
                self.answer(mode, session, self.questions(session)[-1], correct)
        else:
            for question in self.questions(session):
                self.answer(mode, session, question, correct)
        status = value(self.profile, 'SELECT status FROM learning_sessions WHERE id=%s', [session])
        require(status == 'completed', f'legacy_not_completed:{mode}:{status}')
        if mode == 'mastery_check':
            self.ask('SELECT public.finalize_mastery_check_atomic(%s,%s,%s,%s,%s)', [self.id, session, correct, 100 if correct else 0, Jsonb({})])
        if mode == 'chapter_review':
            self.ask('SELECT public.finalize_chapter_review_atomic(%s,%s)', [self.id, session])
        return session

    def state(self):
        return value(self.profile, 'SELECT lifecycle_state FROM chapter_mastery_states WHERE student_id=%s AND curriculum_release_id=%s', [self.id, self.release])

    def journey(self):
        """Starting check, practice, a failed final check, the review, a pass and a voluntary review."""
        self.go('diagnostic')
        self.go('practice')
        self.go('mastery_check', correct=False)
        failed = self.state()
        self.go('chapter_review')
        ready = self.state()
        self.go('mastery_check', skip=2)
        passed = self.state()
        self.go('chapter_review', skip=2, cycle=(1, 2))
        return failed, ready, passed, self.state()

    def records(self):
        """Everything saved for this pupil, without identities and times."""
        return years.profile_rows(self.profile, """
          SELECT 'session',s.mode,s.status,s.answered_count,s.correct_count,s.assessment_result,s.provenance_status,s.academic_context_status,s.assessment_policy_binding_id::text
            FROM learning_sessions s WHERE s.student_id=%(p)s
          UNION ALL SELECT 'attempt',s.mode,i.code,a.score::int,a.correct::int,a.hint_used::text,a.provenance_status,NULL,NULL
            FROM attempts a JOIN learning_sessions s ON s.id=a.learning_session_id JOIN items i ON i.id=a.item_id WHERE a.student_id=%(p)s
          UNION ALL SELECT 'exposure',e.purpose,e.item_code,(e.attempt_id IS NOT NULL)::int,0,NULL,NULL,NULL,NULL FROM student_item_exposure_events e WHERE e.student_id=%(p)s
          UNION ALL SELECT 'advice',r.event_type,r.surface,0,0,r.action,NULL,NULL,NULL FROM recommendation_events r WHERE r.student_id=%(p)s
          UNION ALL SELECT 'skill',k.code,m.status::text,round(m.mastery_score*1000)::int,m.evidence_count::int,NULL,NULL,NULL,NULL
            FROM student_skill_mastery_by_release m JOIN skills k ON k.id=m.skill_id WHERE m.student_id=%(p)s
          UNION ALL SELECT 'receipt',l.kind,NULL,(l.response IS NOT NULL)::int,0,NULL,NULL,NULL,NULL FROM private.learning_answer_receipts l WHERE l.student_id=%(p)s
          ORDER BY 1,2,3,4,5,6""", {'p': self.id})


def run(profile):
    courses = {}
    seed = staff.managed.core.seed_revision_contexts

    def with_courses(database, roles):
        result = seed(database, roles)
        reviewer = staff.managed.core.work.erasure.create_global_admin(database)['id']
        courses['old'] = final.course_fixture.seed(database, roles, reviewer, 'oldcourse', legacy=True)
        courses['plain'] = final.course_fixture.seed(database, roles, reviewer, 'plaincourse')
        return result
    staff.managed.core.seed_revision_contexts = with_courses
    try:
        staff.prepare(profile)
    finally:
        staff.managed.core.seed_revision_contexts = seed
    for package in (staff.FORWARD, final.handover.FORWARD, names.FORWARD, years.FORWARD, repeat.FORWARD, *final.LATER, final.FORWARD):
        locks.package(profile, package)
    old = courses['old']
    pupils = [Old(profile, old, names.second_pupil(profile, old['people']['A'])) for _ in range(3 * CLASS + 2)]
    plain = [final.Pupil(profile, courses['plain'], names.second_pupil(profile, courses['plain']['people']['A'])) for _ in range(3)]
    bystander = final.Pupil(profile, courses['plain'], courses['plain']['people']['B'])
    dashboard = (repeat.DASHBOARD, [bystander.person['studentId'], bystander.session, bystander.enrollment, bystander.release, bystander.unit])

    # One at a time, before the change: the results to keep.
    reference = pupils.pop()
    expected = ('review_required_attempt_2', 'mastery_retry_2_ready', 'mastery_passed', 'mastery_passed')
    require(reference.journey() == expected, 'legacy_reference_journey')
    saved = reference.records()
    solo = pupils.pop()
    solo.go('diagnostic')
    practice = solo.begin('practice')
    solo.ask(*solo.add_question(practice, 0))
    question = solo.questions(practice)[0]
    fresh, group, working = pupils[0], pupils[:CLASS], pupils[CLASS:]
    overlap = {'start the starting check': fresh.start('diagnostic'), 'start a final check': solo.start('mastery_check'),
               'start practice': solo.start('practice'), 'add a practice question': solo.add_question(practice, 1),
               'show a question': solo.open(practice, question)[1], 'order its options': solo.open(practice, question)[0],
               'check for a saved answer': solo.receipt(practice, question), 'save an answer': solo.record(practice, question),
               'get help': solo.help(practice, question)}

    def undone(query):
        """The outcome of one request, taken back so that each request sees the same start."""
        try:
            with profile.connect() as c, c.transaction(force_rollback=True):
                work.service(c)
                c.execute(*query)
        except final.psycopg.Error as error:
            return 'busy' if (error.sqlstate, error.diag.message_primary) == locks.BUSY else error.diag.message_primary
        return 'ok'
    holder = holding(profile, dashboard)
    for name, query in overlap.items():
        require(undone(query) == 'busy', f'legacy_problem_not_reproduced:{name}')
    close(holder)
    holder = holding(profile, solo.receipt(practice, question))
    require(attempt(profile, dashboard)[0] == 'busy', 'legacy_answer_did_not_block_others')
    close(holder)
    outcomes = [o for o, _ in together(profile, [p.start('diagnostic') for p in group])]
    require(set(outcomes) <= {'ok', 'busy'} and 'busy' in outcomes, f'legacy_group_not_reproduced:{outcomes}')
    check(f"before: another pupil's open page refuses all {len(overlap)} steps, one answer refuses that page, and {outcomes.count('busy')} of {CLASS} starting together are refused")

    original = repeat.catalogue(profile)
    locks.package(profile, FORWARD, late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == original, 'legacy_failed_install_left_changes')
    locks.package(profile, FORWARD)
    changed = repeat.catalogue(profile) ^ original
    # Six functions and four recorded hashes, old and new, and three new helpers.
    require(len(changed) == 23 and sum(x.startswith(tuple(f'private.{h}' for h in HELPERS)) for x in changed) == 3,
            f'legacy_unexpected_catalogue_change:{len(changed)}')
    locks.package(profile, FORWARD, expected=('42723', 'function "ct_legacy_programme" already exists with same argument types'))
    require(value(profile, """SELECT count(*) FROM pg_proc p CROSS JOIN unnest(ARRAY['anon','authenticated']) r
        WHERE p.pronamespace='private'::regnamespace AND p.proname LIKE 'ct_legacy%%' AND has_function_privilege(r,p.oid,'EXECUTE')""") == 0, 'legacy_helper_open')
    check('a failed install changes nothing, a second install is refused, and only six functions, four recorded hashes and three closed helpers change')

    holder = holding(profile, dashboard)
    for name, query in overlap.items():
        outcome = undone(query)
        require(outcome == 'ok', f'legacy_still_refused:{name}:{outcome}')
    learners = working[:CLASS]
    with ThreadPoolExecutor(len(learners) + len(plain)) as pool:
        others = [pool.submit(p.prepare) for p in plain]
        results = list(pool.map(lambda p: p.journey(), learners))
        [o.result() for o in others]
    require(results == [expected] * len(learners), f'legacy_journeys:{results}')
    for pupil in learners:
        require(pupil.records() == saved, 'legacy_records_changed')
    close(holder)
    check(f'{len(learners)} pupils work through the older course and {len(plain)} through another one while a page is open: nothing is refused, and each saves exactly what one pupil alone saved before')

    check_same_pupil(profile, working[CLASS:])
    check_transition(profile, courses, solo, practice, question)
    check_strict(profile, courses, solo, practice, question, holding, dashboard)
    locks.package(profile, RESTORE)
    require(repeat.catalogue(profile) == original, 'legacy_restore_not_exact')
    holder = holding(profile, dashboard)
    require(undone(overlap['check for a saved answer']) == 'busy', 'legacy_restore_not_effective')
    close(holder)
    locks.package(profile, FORWARD)
    require(repeat.catalogue(profile) ^ original == changed, 'legacy_reinstall_not_exact')
    check('undo is exact and the change installs again')


def check_same_pupil(profile, pupils):
    """Two tabs of one pupil: one session of each kind, and one saved answer."""
    for pupil in pupils[:3]:
        def twice(query, count, args):
            outcomes = together(profile, [query] * 4)
            require({o for o, _ in outcomes} <= {'ok', 'busy'} and 'ok' in {o for o, _ in outcomes}, f'legacy_two_tabs:{outcomes}')
            require(value(profile, count, args) == 1, 'legacy_two_tabs_rows')
        sessions = 'SELECT count(*) FROM learning_sessions WHERE student_id=%s AND mode=%s'
        twice(pupil.start('diagnostic'), sessions, [pupil.id, 'diagnostic'])
        session = value(profile, 'SELECT id FROM learning_sessions WHERE student_id=%s', [pupil.id])
        questions = pupil.questions(session)
        twice(pupil.record(session, questions[0]), 'SELECT count(*) FROM attempts WHERE student_id=%s', [pupil.id])
        for query in pupil.open(session, questions[0]):
            pupil.ask(*query)
        for question in questions[1:]:
            pupil.answer('diagnostic', session, question)
        twice(pupil.start('mastery_check'), sessions, [pupil.id, 'mastery_check'])
        final_check = value(profile, "SELECT id FROM learning_sessions WHERE student_id=%s AND mode='mastery_check'", [pupil.id])
        for question in pupil.questions(final_check):
            pupil.answer('mastery_check', final_check, question, correct=False)
        pupil.ask('SELECT public.finalize_mastery_check_atomic(%s,%s,false,0,%s)', [pupil.id, final_check, Jsonb({})])
        twice(pupil.start('chapter_review'), sessions, [pupil.id, 'chapter_review'])
    check('one pupil starting or answering twice at once still gets one check, one answer and one review')


def check_transition(profile, courses, solo, practice, question):
    """A curriculum change and each step still exclude each other within the programme, and only there."""
    programme, elsewhere = courses['old']['programme'], courses['plain']['programme']
    beginner = Old(profile, courses['old'], names.second_pupil(profile, courses['old']['people']['A']))
    steps = (beginner.start('diagnostic'), solo.start('practice'), solo.add_question(practice, 1), *solo.open(practice, question),
             solo.help(practice, question), solo.receipt(practice, question), solo.record(practice, question))
    for query in steps:
        holder = held(profile, lambda c: c.execute(locks.APPLY, [programme]))
        require(attempt(profile, query)[0] == 'busy', 'legacy_change_not_excluded')
        close(holder)
        holder = holding(profile, query)
        with profile.connect() as c:
            locks.refused(c, locks.APPLY, [programme])
            locks.refused(c, 'SELECT private.ct_gate_global(true)')
            with c.transaction(force_rollback=True):
                c.execute(locks.APPLY, [elsewhere])
        close(holder)
    holder = held(profile, lambda c: c.execute(locks.APPLY, [elsewhere]))
    require(attempt(profile, solo.receipt(practice, question))[0] == 'ok', 'legacy_other_programme_refused')
    close(holder)
    check(f'all {len(steps)} kinds of write still exclude a curriculum change of the same programme in both orders')


def check_strict(profile, courses, solo, practice, question, holding, dashboard):
    """Anything that does not match one registration keeps the exclusive lock."""
    old, plain = courses['old'], courses['plain']
    stranger = Old(profile, old, old['people']['B'])

    def wrong(position, replacement):
        query, args = stranger.start('mastery_check')
        return query, [replacement if n == position else a for n, a in enumerate(args)]
    broken = {**solo.request(practice, question), 'sessionId': 'none'}
    refused = [wrong(1, plain['release']), wrong(2, plain['blueprints']['mastery_check']), wrong(3, 'OTHER'), wrong(0, None),
               stranger.receipt(practice, question), stranger.record(practice, question), stranger.receipt(uuid4(), question),
               stranger.help(practice, question), ('SELECT public.service_legacy_answer_response(%s,%s,%s,%s,NULL,NULL)', [solo.id, solo.session, 'legacy-answer', Jsonb(broken)]),
               ("""INSERT INTO public.recommendation_events(student_id,event_type,policy_scope,surface,action) VALUES (%s,'issued','x','home','x') RETURNING id""", [solo.id])]
    holder = holding(profile, dashboard)
    for query in refused:
        require(attempt(profile, query)[0] == 'busy', f'legacy_unknown_scope_admitted:{query[0][:60]}')
    close(holder)
    with profile.connect() as c, c.transaction(force_rollback=True):  # Work that began before a registration holds the exclusive lock throughout.
        lacking = [courses['plain']['blueprints']['practice'], courses['plain']['release'], courses['plain']['code']]
        c.execute('SELECT private.ct_legacy_start_entry(%s,%s,%s,%s)', [solo.id, lacking[1], lacking[0], lacking[2]])
        with profile.connect() as other:
            locks.refused(other, """INSERT INTO legacy_learning_blueprint_mappings SELECT (jsonb_populate_record(m,jsonb_build_object('assessment_blueprint_id',%s::text,
                'curriculum_release_id',%s::text,'subject_program_id',%s::text,'unit_id',%s::text,'unit_code_snapshot',%s::text))).*
                FROM legacy_learning_blueprint_mappings m LIMIT 1""",
                          [*lacking[:2], plain['programme'], plain['unit'], lacking[2]])
    for query in (stranger.receipt(practice, question), stranger.record(practice, question), stranger.receipt(uuid4(), question)):
        outcome = attempt(profile, query)[0]
        require(outcome not in ('ok', 'busy'), f'legacy_foreign_access:{outcome}')
    with profile.connect() as c:
        locks.refused(c, "UPDATE legacy_learning_blueprint_mappings SET unit_code_snapshot='OTHER'", None, p0001('assessment_policy_binding_immutable'))
    check('foreign, unknown and disagreeing requests stay strict, and a registration cannot be changed')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-legacy-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
