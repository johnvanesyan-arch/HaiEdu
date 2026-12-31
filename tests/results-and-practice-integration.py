#!/usr/bin/env python3
"""A pupil's past results by year, and practice a teacher sends, on an owned local stack; no target/DSN is accepted."""
import importlib.util
import os
from pathlib import Path
import tempfile
from uuid import uuid4

from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('repeat_year', ROOT / 'tests/repeat-year-integration.py')
repeat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repeat)
years, names, handover, staff, work, locks = repeat.years, repeat.names, repeat.handover, repeat.staff, repeat.work, repeat.locks
require, check, value, execute, p0001, Pupil = repeat.require, repeat.check, repeat.value, repeat.execute, repeat.p0001, repeat.Pupil
RESULTS, PRACTICE, EDITED, SKILLS, HELP, PUPILS = (f'supabase/releases/{n}/' for n in ('pupil-results-1', 'sent-practice-1', 'sent-practice-2', 'sent-practice-3', 'sent-practice-4', 'sent-practice-5'))
HISTORY, TEACHER, STUDENT = 'service_student_history', 'service_sent_practice_teacher', 'service_sent_practice_student'
BAD, STALE = p0001('assignment_request_invalid'), p0001('assignment_preview_stale')


def install(profile, folder):
    """Atomic, exactly undoable, and the curriculum guard keeps matching the function bodies."""
    before = repeat.catalogue(profile)
    locks.package(profile, folder + 'forward.sql', late_failure=True, expected=p0001('forced_late_abort'))
    require(repeat.catalogue(profile) == before, 'failed_install_changed_schema')
    locks.package(profile, folder + 'forward.sql')
    after = repeat.catalogue(profile)
    locks.package(profile, folder + 'restore.sql')
    require(repeat.catalogue(profile) == before, 'restore_differs')
    locks.package(profile, folder + 'forward.sql')
    require(repeat.catalogue(profile) == after, 'reinstall_differs')
    with profile.connect() as c:
        stale, reach = c.execute("""SELECT (SELECT count(*) FROM private.curriculum_transition_entry_bindings b JOIN pg_proc p ON p.oid=b.function_oid
              WHERE b.guarded_sha256<>encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')),
            (SELECT count(*) FROM pg_proc p,unnest(ARRAY['anon','authenticated']) r WHERE has_function_privilege(r,p.oid,'EXECUTE')
              AND (p.proname ~ 'sent_practice' OR p.proname ~ '^(service_)?student_history')
              AND p.pronamespace IN ('public'::regnamespace,'private'::regnamespace))""").fetchone()
    require(stale == 0 and reach == 0, f'install_rights:{stale}:{reach}')


def questions(profile, pupil):
    """Fictional questions copied from a course practice question, so that every real publishing guard still runs."""
    made = {}
    with profile.connect() as c:
        for table in ('assessment_blueprints', 'assessment_blueprint_items', 'assessment_pool_items', 'assessment_pools'):
            c.execute(f'ALTER TABLE {table} DISABLE TRIGGER USER')
        source, pool = c.execute("""SELECT bi.item_id,b.assessment_pool_id FROM assessment_blueprints b JOIN assessment_blueprint_items bi ON bi.assessment_blueprint_id=b.id
            WHERE b.id=%s ORDER BY bi.item_id LIMIT 1""", [pupil.blueprints['practice']]).fetchone()
        checked = c.execute('SELECT assessment_pool_id FROM assessment_blueprints WHERE id=%s', [pupil.blueprints['mastery_check']]).fetchone()[0]
        for name, kind, answer, changes in (
                ('choice', 'single_choice', 'B', {}), ('second', 'single_choice', 'A', {}), ('number', 'numeric', -0.25, {}), ('thousands', 'numeric', 1200, {}),
                ('picture', 'single_choice', 'A', {'stimulus': {'type': 'text', 'textHy': 'x'}}), ('checked', 'single_choice', 'A', {}),
                ('unapproved', 'single_choice', 'A', {}), ('switched_off', 'single_choice', 'A', {}), ('retired', 'single_choice', 'A', {}),
                ('small', 'single_choice', 'b', {})):
            item, code = str(uuid4()), 'zz_' + name
            c.execute("""INSERT INTO items SELECT (jsonb_populate_record(i,%s)).* FROM items i WHERE i.id=%s""",
                      [Jsonb({'id': item, 'code': code, 'variant_key': code, 'item_type': kind, 'status': 'draft', 'prompt_hy': 'Question ' + name,
                              'published_at': None, **changes}), source])
            if kind == 'single_choice':
                for order, key in enumerate('abc' if name == 'small' else 'ABC', 1):
                    c.execute('INSERT INTO item_options(item_id,option_key,content_hy,display_order) VALUES (%s,%s,%s,%s)', [item, key, f'{name} option {key}', order])
            c.execute('INSERT INTO item_answer_keys(item_id,answer,tolerance) VALUES (%s,%s,%s)', [item, Jsonb(answer), 0.000001 if kind == 'numeric' else None])
            c.execute("""INSERT INTO item_curriculum_scopes SELECT (jsonb_populate_record(s,jsonb_build_object('id',gen_random_uuid(),'item_id',%s::text))).* FROM item_curriculum_scopes s WHERE s.item_id=%s""", [item, source])
            c.execute("UPDATE items SET status='published' WHERE id=%s", [item])
            c.execute('INSERT INTO assessment_pool_items(pool_id,item_id,enabled) VALUES (%s,%s,%s)', [pool, item, name != 'switched_off'])
            if name == 'checked':
                c.execute('INSERT INTO assessment_pool_items(pool_id,item_id,enabled) VALUES (%s,%s,true)', [checked, item])
            c.execute("""INSERT INTO assessment_blueprint_items SELECT (jsonb_populate_record(b,jsonb_build_object('id',gen_random_uuid(),'item_id',%s::text,'item_code_snapshot',%s::text,
                'variant_key_snapshot',%s::text))).* FROM assessment_blueprint_items b WHERE b.item_id=%s""", [item, code, code, source])
            if name == 'retired':
                c.execute('UPDATE items SET retired_at=now() WHERE id=%s', [item])
            made[name] = item
        c.execute('SET CONSTRAINTS ALL IMMEDIATE')
        c.execute('ALTER TABLE items DISABLE TRIGGER USER')  # Approval has its own service; only its result matters here.
        c.execute("UPDATE items SET review_status='approved' WHERE id=ANY(%s)", [[made[n] for n in made if n != 'unapproved']])
        c.execute('ALTER TABLE items ENABLE TRIGGER USER')
        for table in ('assessment_blueprints', 'assessment_blueprint_items', 'assessment_pool_items', 'assessment_pools'):
            c.execute(f'ALTER TABLE {table} ENABLE TRIGGER USER')
        skill = str(c.execute('SELECT skill_id FROM items WHERE id=%s', [source]).fetchone()[0])
    return made, skill


def run(profile):
    _, setup, master = staff.prepare(profile)
    for package in (staff.FORWARD, handover.FORWARD, names.FORWARD, years.FORWARD, repeat.FORWARD):
        locks.package(profile, package)
    first, second = setup['contexts']
    execute(profile, "UPDATE institutional_class_enrollments SET status='revoked' WHERE student_id=%s AND id<>%s", [second['studentId'], second['enrollment']])
    execute(profile, "INSERT INTO academic_mastery_policy_activation(policy_id) SELECT id FROM academic_mastery_policy_versions WHERE policy_key='bf21_synthetic'")
    people = [second] + [names.second_pupil(profile, second) for _ in range(4)]
    for index, person in enumerate(people):
        execute(profile, 'UPDATE profiles SET display_name=%s WHERE id=%s', [f'Pupil {index}', person['studentId']])
    group = [Pupil(profile, p) for p in people]
    learner, helped, slow, idle, fresh = group
    for pupil in group[:4]:
        pupil.work('diagnostic')

    # ---- Past results by year and subject.
    past = lambda pupil, payload=None, expected=None: staff.call(profile, HISTORY, pupil.person['studentId'], pupil.session, 'list', Jsonb(payload or {}), expected=expected)
    history = lambda *args: past(*args)[0][0]
    plain = history(learner)
    install(profile, RESULTS)
    shown = history(learner)
    label, grade, subject, subject_name = (value(profile, f"""SELECT {column} FROM institutional_class_enrollments e JOIN academic_years y ON y.id=e.academic_year_id
        JOIN subject_programs sp ON sp.id=e.subject_program_id JOIN grades g ON g.id=sp.grade_id JOIN subjects s ON s.id=sp.subject_id WHERE e.id=%s""",
                                                   [learner.enrollment]) for column in ('y.label', 'g.label_hy', 's.id', 's.name_hy'))
    require(shown['choices'] == {'years': [label], 'subjects': [{'id': str(subject), 'name': subject_name}]}, f'results_choices:{shown["choices"]}')
    added = {'yearLabel': label, 'gradeLabel': grade, 'subjectId': str(subject), 'subjectName': subject_name}
    require(len(shown['items']) == 1 and all(i['context'] | added == i['context'] for i in shown['items']), 'results_labels')
    for item in shown['items']:
        for key in added:
            del item['context'][key]
    del shown['choices']
    require(shown == plain, 'results_changed_something_else')
    require(len(history(learner, {'yearLabel': label, 'subjectId': str(subject)})['items']) == 1
            and history(learner, {'yearLabel': label + 'x'})['items'] == [] and history(learner, {'subjectId': str(uuid4())})['items'] == []
            and 'choices' not in history(learner, {'offset': 25}), 'results_filters')
    require(history(fresh)['choices'] == {'years': [], 'subjects': []}, 'results_of_another_pupil')
    for bad in ({'yearLabel': ''}, {'yearLabel': 7}, {'yearLabel': None}, {'subjectId': 'x'}, {'subjectId': None}, {'school': 'x'}):
        past(learner, bad, p0001('student_history_invalid'))
    check('past results name their year, grade and subject, can be narrowed, and are otherwise unchanged')

    # ---- Sending practice.
    install(profile, PRACTICE)
    made, skill = questions(profile, learner)
    teacher = second['teacherId']
    signed = work.new_session(profile, teacher)
    scope = {'assignmentId': str(second['assignment']), 'curriculumReleaseId': str(learner.release), 'unitId': str(learner.unit)}

    def teach(action, payload=None, expected=None, who=teacher, session=signed, where=scope):
        rows = staff.call(profile, TEACHER, who, session, action, Jsonb(where), Jsonb(payload or {}), expected=expected)
        return rows and rows[0][0]

    def learn(pupil, action, payload=None, expected=None, where=None):
        where = {'enrollmentId': str(pupil.enrollment), 'curriculumReleaseId': str(pupil.release), 'unitId': str(pupil.unit)} if where is None else where
        rows = staff.call(profile, STUDENT, pupil.person['studentId'], pupil.session, action, Jsonb(where), Jsonb(payload or {}), expected=expected)
        return rows and rows[0][0]

    enrolled = [str(p.enrollment) for p in group]
    choices = teach('choices', {'skillId': skill})
    offered = {q['id']: q for q in choices['questions']}
    allowed = {made[n] for n in ('choice', 'second', 'number', 'thousands')}
    require(set(offered) == allowed, f'practice_bank:{[k for k, v in made.items() if (v in offered) != (v in allowed)]}')
    require('answerKey' not in str(choices) and {p['studentId'] for p in choices['pupils']} == {str(p['studentId']) for p in people}, 'practice_choices_leak')
    ready = {p['enrollmentId']: p['ready'] for p in choices['pupils']}
    require([ready[e] for e in enrolled] == [True] * 4 + [False], f'practice_ready:{ready}')
    teach('choices', {'skillId': str(uuid4())}, p0001('assignment_unavailable'))
    check('a teacher is offered only approved practice questions that no check uses, and sees who cannot start yet')

    # The list names exactly the skills that have a question to send, and nothing else in it changes.
    listed = teach('list')
    require('skillIds' not in listed, 'practice_skills_too_early')
    install(profile, SKILLS)
    allowed.add(made['small'])  # Its options are labelled a, b, c.
    require({q['id'] for q in teach('choices', {'skillId': skill})['questions']} == allowed, 'practice_small_letters_missing')
    require(teach('list') == {**listed, 'skillIds': [skill]}, f'practice_skills:{teach("list")}')
    execute(profile, 'UPDATE items SET retired_at=now() WHERE id=ANY(%s)', [sorted(allowed)])
    require(teach('choices', {'skillId': skill})['questions'] == [] and teach('list')['skillIds'] == [], 'practice_skills_without_questions')
    execute(profile, 'UPDATE items SET retired_at=NULL WHERE id=ANY(%s)', [sorted(allowed)])
    require(teach('list')['skillIds'] == [skill], 'practice_skills_back')
    check('the page is told which skills have a question to send, and options labelled with small letters can be sent')

    items = [made[n] for n in ('choice', 'number', 'thousands')]
    due = value(profile, "SELECT ((now() AT TIME ZONE 'Asia/Yerevan')::date+3)::text")
    order = lambda **change: {'skillId': skill, 'itemIds': items, 'enrollmentIds': enrolled[:4], 'dueOn': due, 'requestId': str(uuid4()), **change}
    records = [repeat.kept(profile, p) for p in people]
    totals = [repeat.skills(profile, p) for p in people]
    for change, refusal in (({'itemIds': []}, BAD), ({'itemIds': items + items[:1]}, BAD), ({'itemIds': [made['checked']]}, STALE), ({'itemIds': [made['retired']]}, STALE),
                            ({'enrollmentIds': []}, p0001('assignment_recipients_invalid')), ({'enrollmentIds': enrolled}, p0001('assignment_recipients_invalid')),
                            ({'enrollmentIds': [str(first['enrollment'])]}, p0001('assignment_recipients_invalid')),
                            ({'dueOn': '2020-01-01'}, BAD), ({'dueOn': '2999-01-01'}, BAD), ({'dueOn': 'soon'}, BAD), ({'extra': 1}, BAD), ({'requestId': None}, BAD)):
        teach('send', order(**change), refusal)
    asked = order()
    sent = repeat.together(*[lambda: teach('send', asked)] * 2)
    require(sent[0] == sent[1] and sent[0]['pupilCount'] == 4 and value(profile, 'SELECT count(*) FROM private.sent_practice') == 1, f'practice_send_twice:{sent}')
    teach('send', {**asked, 'dueOn': None}, p0001('assignment_conflict'))
    practice = sent[0]['id']
    other = staff.value(profile, 'SELECT person_id FROM institutional_memberships m JOIN teacher_assignments a ON a.teacher_membership_id=m.id WHERE a.id=%s', [first['assignment']])
    for action, payload in (('choices', {'skillId': skill}), ('list', {}), ('results', {'id': practice}), ('cancel', {'id': practice})):
        for who in (other, learner.person['studentId'], master):
            try:
                teach(action, payload, who=who, session=work.new_session(profile, who))
            except repeat.psycopg.Error as error:
                require(error.sqlstate == 'P0001', f'practice_outsider_error:{error}')
            else:
                raise AssertionError('practice_outsider_allowed:' + action)
    check('sending is checked, a double tap sends once, and only the class teacher can use it')

    # ---- The pupils' side.
    inbox = lambda pupil, state='current': learn(pupil, 'inbox', {'state': state}, where={})['assignments']
    require([len(inbox(p)) for p in group] == [1, 1, 1, 1, 0], 'practice_inbox')
    waiting = lambda pupil: staff.one(profile, 'service_student_assignment_activity', pupil.person['studentId'], pupil.session)['counts']['todo']
    require([waiting(p) for p in group] == [1, 1, 1, 1, 0], 'practice_home_count')
    card = inbox(learner)[0]
    require(card['state'] == 'not_started' and card['questionCount'] == 3 and card['dueOn'] == due and card['context']['enrollmentId'] == enrolled[0], f'practice_card:{card}')
    learn(fresh, 'open', {'id': practice}, p0001('task_work_unavailable'))
    learn(learner, 'answer', {'id': practice, 'itemId': made['choice'], 'value': 'A'}, p0001('task_work_invalid'))
    sheet = learn(learner, 'open', {'id': practice})['practice']
    require(sheet['question']['id'] == made['choice'] and sheet['mistakes'] is None and sheet['correct'] is None and 'answerKey' not in str(sheet), f'practice_sheet:{sheet}')
    require(learn(learner, 'open', {'id': practice})['practice'] == sheet, 'practice_options_moved')
    pick = lambda shown, key: next(o['id'] for o in shown['question']['options'] if o['text'] == f'choice option {key}')
    say = lambda pupil, name, given, expected=None: learn(pupil, 'answer', {'id': practice, 'itemId': made[name], 'value': given}, expected)
    say(learner, 'choice', 'Z', p0001('task_work_format'))
    say(learner, 'second', 'A', p0001('task_work_invalid'))
    wrong = pick(sheet, 'C')
    results = repeat.together(*[lambda: say(learner, 'choice', wrong)] * 2)
    require(results[0] == results[1] and results[0]['practice']['answered'] == 1 and 'correct option' not in str(results[0]), f'practice_answer_twice:{results}')
    say(learner, 'choice', pick(sheet, 'B'), p0001('task_work_conflict'))
    say(learner, 'number', 'many', p0001('task_work_format'))
    say(learner, 'number', ' −0,25 ')
    done = say(learner, 'thousands', '1 200')['practice']
    require(done['correct'] == 2 and done['question'] is None and done['mistakes'] == [
        {'prompt': 'Question choice', 'given': 'choice option C', 'right': 'choice option B'}], f'practice_done:{done}')
    require(say(learner, 'thousands', '1 200')['practice'] == done and learn(learner, 'open', {'id': practice})['practice'] == done, 'practice_after_finish')
    require(waiting(learner) == 0 and inbox(learner)[0]['state'] == 'finished' and inbox(learner)[0]['correct'] == 2, 'practice_finished_card')
    second_sheet = learn(helped, 'open', {'id': practice})['practice']
    say(helped, 'choice', pick(second_sheet, 'B'))
    require(say(helped, 'number', '0,25')['practice']['answered'] == 2, 'practice_second_pupil')
    last = say(helped, 'thousands', '1200')['practice']
    require(last['mistakes'] == [{'prompt': 'Question number', 'given': '0,25', 'right': '-0,25'}], f'practice_number_text:{last}')
    learn(slow, 'open', {'id': practice})
    check('answers are saved one by one and once, and the right answers appear only when the pupil has finished')

    result = teach('results', {'id': practice})
    require([(p['name'], p['state'], p['correct']) for p in result['pupils']] == [('Pupil 0', 'finished', 2), ('Pupil 1', 'finished', 2), ('Pupil 2', 'started', None),
            ('Pupil 3', 'not_started', None)], f'practice_results:{result["pupils"]}')
    require([(q['answered'], q['correct'], q['right']) for q in result['questions']] == [(2, 1, 'choice option B'), (2, 1, '-0,25'), (2, 2, '1200')], f'practice_questions:{result["questions"]}')
    result = teach('cancel', {'id': practice})
    require([p['state'] for p in result['pupils']] == ['finished', 'finished', 'started', 'cancelled'] and teach('cancel', {'id': practice}) == result, 'practice_cancel')
    require(inbox(idle) == [] and [i['cancelled'] for i in inbox(idle, 'history')] == [True] and waiting(idle) == 0, 'practice_cancelled_card')
    learn(idle, 'open', {'id': practice}, p0001('task_work_unavailable'))
    say(slow, 'choice', 'A')
    row = teach('list')['sent'][0]
    require((row['pupilCount'], row['finishedCount'], row['cancelledCount'], row['questionCount']) == (3, 2, 1, 3), f'practice_list:{row}')
    answered = {q['id']: q['answeredBy'] for q in teach('choices', {'skillId': skill})['questions']}
    require(sorted(answered[made['choice']]) == sorted(enrolled[:3]) and answered[made['second']] == [], f'practice_answered_by:{answered}')
    require([repeat.kept(profile, p) for p in people] == records and [repeat.skills(profile, p) for p in people] == totals, 'practice_changed_course_records')
    for query in ("UPDATE private.sent_practice SET title='x'", "UPDATE private.sent_practice_recipients SET answers='{}' WHERE finished_at IS NOT NULL"):
        try:
            execute(profile, query)
        except repeat.psycopg.Error as error:
            require(error.diag.message_primary == 'sent_practice_final', 'practice_immutable')
        else:
            raise AssertionError('practice_was_changed')
    check('the teacher sees who finished and where they went wrong, cancels only for pupils who have not started, and no course result moves')

    # A question edited after sending: a pupil who has not opened the practice still gets it exactly as it was sent.
    later = teach('send', order(itemIds=[made['second']], enrollmentIds=[enrolled[1], enrolled[3]]))['id']
    revision = {'promptHy': 'Edited question', 'difficulty': 2, 'itemFamily': 'zz_edited', 'options': [{'key': k, 'contentHy': 'edited ' + k} for k in 'ABD'],
                'answerKey': {'answer': 'D'}, 'misconceptions': [], 'changeSummary': 'Fictional edit after sending'}
    staff.call(profile, 'service_save_item_content_revision', made['second'], master, Jsonb(revision))
    require(value(profile, 'SELECT array_agg(option_key ORDER BY option_key) FROM item_options WHERE item_id=%s', [made['second']]) == ['A', 'B', 'D'], 'practice_edit_missing')
    learn(helped, 'open', {'id': later}, p0001('task_work_unavailable'))  # The defect in sent-practice-1.
    install(profile, EDITED)
    seen = learn(helped, 'open', {'id': later})['practice']
    texts = [o['text'] for o in seen['question']['options']]
    require(seen['question']['prompt'] == 'Question second' and sorted(texts) == [f'second option {k}' for k in 'ABC'], f'practice_edited_sheet:{seen}')
    require(learn(helped, 'open', {'id': later})['practice'] == seen, 'practice_edited_options_moved')
    first_choice = next(o['id'] for o in seen['question']['options'] if o['text'] == 'second option A')
    require(learn(helped, 'answer', {'id': later, 'itemId': made['second'], 'value': first_choice})['practice']['correct'] == 1, 'practice_edited_mark')
    # Small letters: chosen by place, marked by the saved label, and still opened after the package is undone.
    for picked, right in (('b', 1), ('c', 0)):
        small = teach('send', order(itemIds=[made['small']], enrollmentIds=[enrolled[0]]))['id']
        locks.package(profile, SKILLS + 'restore.sql')
        sheet = learn(learner, 'open', {'id': small})['practice']['question']
        locks.package(profile, SKILLS + 'forward.sql')
        require([o['id'] for o in sheet['options']] == ['A', 'B', 'C'] and sorted(o['text'] for o in sheet['options']) == [f'small option {k}' for k in 'abc'], f'practice_small_sheet:{sheet}')
        chosen = next(o['id'] for o in sheet['options'] if o['text'] == f'small option {picked}')
        done = learn(learner, 'answer', {'id': small, 'itemId': made['small'], 'value': chosen})['practice']
        require(done['correct'] == right and [m['right'] for m in done['mistakes']] == ['small option b'] * (1 - right), f'practice_small_mark:{done}')
    check('a question with small-letter options is opened, chosen and marked correctly')

    # ---- Where each pupil's newest practice stands, for the teacher's pupil list.
    listed = teach('list')
    install(profile, PUPILS)
    require('pupils' not in listed and {k: v for k, v in teach('list').items() if k != 'pupils'} == listed, 'practice_pupils_changed_the_list')
    number = lambda pupil: str(pupil.person['studentId'])
    stands = lambda: {p['studentId']: p for p in teach('list')['pupils']}
    now = stands()
    # Pupil 3's cancelled practice is not named; the newer one, which was not opened, is.
    require({k: (v['id'], v['state'], v['correct'], v['questionCount']) for k, v in now.items()} == {
        number(learner): (small, 'finished', 0, 1), number(helped): (later, 'finished', 1, 1),
        number(slow): (practice, 'started', None, 3), number(idle): (later, 'not_started', None, 1)}, f'practice_pupils:{now}')
    require(all(p['skillId'] == skill and p['overdue'] is False for p in now.values()) and now[number(learner)]['workedAt'] == now[number(learner)]['finishedAt']
            and now[number(slow)]['workedAt'] and now[number(slow)]['finishedAt'] is None and now[number(idle)]['workedAt'] is None, f'practice_pupils_times:{now}')
    unopened = teach('send', order(itemIds=[made['number']], enrollmentIds=[enrolled[0]], dueOn=None))['id']
    # A newer practice speaks for the pupil, and the day they last worked stays.
    require((stands()[number(learner)]['id'], stands()[number(learner)]['state']) == (unopened, 'not_started')
            and stands()[number(learner)]['workedAt'] == now[number(learner)]['workedAt'], 'practice_pupils_newest')
    teach('cancel', {'id': unopened})
    require(stands() == now, 'practice_pupils_after_cancel')

    def with_change(table, change, where, wanted):
        with profile.connect() as c:
            c.execute(f'ALTER TABLE {table} DISABLE TRIGGER USER')
            before = c.execute(f'SELECT {change[0]} FROM {table} WHERE {where[0]}=%s', [where[1]]).fetchone()[0]
            c.execute(f'UPDATE {table} SET {change[0]}=%s WHERE {where[0]}=%s', [change[1], where[1]])
        seen = stands()
        with profile.connect() as c:
            c.execute(f'UPDATE {table} SET {change[0]}=%s WHERE {where[0]}=%s', [before, where[1]])
            c.execute(f'ALTER TABLE {table} ENABLE TRIGGER USER')
        require(wanted(seen) and stands() == now, f'practice_pupils_{change[0]}:{seen}')
    with_change('private.sent_practice', ('due_on', '2020-01-01'), ('id', practice), lambda seen: seen[number(slow)]['overdue'] is True and seen[number(learner)]['overdue'] is False)
    with_change('public.institutional_class_enrollments', ('status', 'ended'), ('id', enrolled[2]), lambda seen: number(slow) not in seen and len(seen) == 3)
    require([repeat.kept(profile, p) for p in people] == records and [repeat.skills(profile, p) for p in people] == totals, 'practice_pupils_changed_course_records')
    check('the class list says where each pupil stands with their newest practice, and forgets cancelled practice and pupils who left')

    # ---- The published help beside a mistake.
    plain = learn(learner, 'open', {'id': practice})['practice']
    missed = lambda who=learner, which=practice: learn(who, 'open', {'id': which})['practice']['mistakes']
    question = plain['mistakes'][0]
    template, wanted = str(uuid4()), {'hint': 'Own hint', 'example': 'Own example'}
    install(profile, HELP)

    def guides(rows):
        with profile.connect() as c:
            for table in ('items', 'item_template_remediation_guides', 'skill_remediation_guides'):
                c.execute(f'ALTER TABLE {table} DISABLE TRIGGER USER')
            c.execute('DELETE FROM item_template_remediation_guides WHERE item_template_id=%s', [template])
            c.execute('DELETE FROM skill_remediation_guides WHERE skill_id=%s', [skill])
            for scope_name, status, error, hint, example in rows:
                if scope_name == 'skill':
                    c.execute("""INSERT INTO skill_remediation_guides(skill_id,misconception_code,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,status)
                        VALUES (%s,%s,'T',%s,'Not shown','Not shown',%s,%s)""", [skill, 'zz_' + status, hint, example, status])
                else:
                    c.execute("""INSERT INTO item_template_remediation_guides(item_template_id,trigger_error_code,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,status)
                        VALUES (%s,%s,'T',%s,'Not shown','Not shown',%s,%s)""", [template, error, hint, example, status])
            for table in ('items', 'item_template_remediation_guides', 'skill_remediation_guides'):
                c.execute(f'ALTER TABLE {table} ENABLE TRIGGER USER')
    with profile.connect() as c:
        c.execute('ALTER TABLE items DISABLE TRIGGER USER')
        c.execute("""INSERT INTO item_templates SELECT (jsonb_populate_record(t,jsonb_build_object('id',%s::text,'code','zz_template'))).* FROM item_templates t
            WHERE t.id=(SELECT item_template_id FROM items WHERE id=%s)""", [template, made['choice']])
        c.execute('UPDATE items SET item_template_id=%s WHERE id=%s', [template, made['choice']])
        c.execute('ALTER TABLE items ENABLE TRIGGER USER')
    own, shared = ('own', 'published', None, 'Own hint', 'Own example'), ('skill', 'published', None, 'Skill hint', ' Skill example ')
    for rows, expected in (
            ([], {}), ([own, shared], wanted), ([shared], {'hint': 'Skill hint', 'example': 'Skill example'}),
            ([('own', 'draft', None, 'Draft', 'Draft'), ('own', 'published', 'some_error', 'Other', 'Other')], {}),
            ([('own', 'published', None, 'Take {{a}}', 'Own example')], {'example': 'Own example'})):
        guides(rows)
        require(missed() == [question | expected], f'practice_help:{rows}:{missed()}')
    guides([own, shared])
    require(learn(learner, 'open', {'id': practice})['practice'] == plain | {'mistakes': [question | wanted]}, 'practice_help_changed_something_else')
    require(missed(slow) is None and 'Own hint' not in str(learn(slow, 'open', {'id': practice})) and 'Skill hint' not in str(learn(slow, 'open', {'id': practice})), 'practice_help_before_finish')
    execute(profile, 'ALTER TABLE items DISABLE TRIGGER USER')
    execute(profile, 'UPDATE items SET version_no=version_no+1 WHERE id=%s', [made['choice']])
    require(missed() == [question], 'practice_help_for_an_edited_question')
    execute(profile, 'UPDATE items SET version_no=version_no-1 WHERE id=%s', [made['choice']])
    execute(profile, 'ALTER TABLE items ENABLE TRIGGER USER')
    locks.package(profile, HELP + 'restore.sql')
    require(learn(learner, 'open', {'id': practice})['practice'] == plain, 'practice_help_undo')
    locks.package(profile, HELP + 'forward.sql')
    check('a finished practice carries the published help for each mistake, never before the end and never for an edited question')
    # The order is still mixed, and the platform setting for a fixed order still applies.
    openings = lambda: {tuple(o['text'][-1] for o in again()['question']['options']) for _ in range(40)}

    def again():
        execute(profile, "UPDATE private.sent_practice_recipients SET started_at=NULL,option_orders='{}' WHERE practice_id=%s AND enrollment_id=%s", [later, enrolled[3]])
        return learn(idle, 'open', {'id': later})['practice']
    mixing = lambda on: value(profile, """INSERT INTO private.assessment_presentation_configuration(config_key,enabled,algorithm_version) VALUES ('mcq_option_order',%s,'mcq-option-order-v1')
        ON CONFLICT (config_key) DO UPDATE SET enabled=excluded.enabled RETURNING enabled""", [on])
    require(mixing(False) is False and openings() == {('A', 'B', 'C')}, 'practice_fixed_order')
    require(mixing(True) is True and len(openings()) > 1, 'practice_options_not_shuffled')
    check('a question edited after sending is opened, shown and marked as it was sent')

    # A sent practice keeps its questions even when one is withdrawn later, and follows the class to a new teacher or none.
    execute(profile, 'UPDATE items SET retired_at=now() WHERE id=%s', [made['number']])
    require(teach('results', {'id': practice})['questions'][1]['prompt'] == 'Question number' and say(slow, 'number', '1')['practice']['answered'] == 2, 'practice_withdrawn_question')
    execute(profile, "UPDATE institutional_class_enrollments SET status='revoked' WHERE id=%s", [slow.enrollment])
    require(inbox(slow) == [], 'practice_after_leaving')
    try:
        learn(slow, 'open', {'id': practice})
    except repeat.psycopg.Error as error:
        require(error.sqlstate == 'P0001', 'practice_left_error')
    else:
        raise AssertionError('practice_open_after_leaving')
    person = learner.person['studentId']
    request = value(profile, "INSERT INTO account_deletion_requests(user_id,auth_user_id,requester_user_id,status) VALUES (%s,%s,%s,'processing') RETURNING id", [person] * 3)
    execute(profile, "UPDATE profiles SET account_status='deletion_pending' WHERE id=%s", [person])
    with profile.auth_connection() as c:
        c.execute("UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=%s", [person])
    admin = work.new_session(profile, master)
    for step in ('prepare', 'purge'):
        execute(profile, 'SELECT service_teacher_task_privacy(%s,%s,%s,%s)', [master, admin, step, Jsonb({'requestId': str(request)})])
    execute(profile, 'SELECT public.erase_student_data(%s)', [person])
    require(value(profile, 'SELECT count(*) FROM private.sent_practice_recipients WHERE student_id=%s', [person]) == 0
            and value(profile, 'SELECT count(*) FROM private.sent_practice_recipients') == 5, 'practice_erasure')
    locks.package(profile, PRACTICE + 'restore.sql', expected=p0001('sent_practice_in_use'))
    check('sent questions stay as sent, access ends with the class, erasing a pupil removes their answers, and undo refuses after use')


def main():
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='haiedu-sent-practice-') as temp:
        plan = work.load_plan()
        with work.owned_database(plan, Path(temp), staging_gateway=True) as original:
            original.apply(plan)
            with work.managed_auth(original, Path(temp)) as profile:
                run(profile)
    check('owned containers removed')


if __name__ == '__main__':
    main()
