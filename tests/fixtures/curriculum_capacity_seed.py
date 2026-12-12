"""Bounded SQL volume for the owned curriculum-capacity fixture only.

Rows are explicitly fictional copies of normally completed local templates.
Every original constraint and trigger runs. This is data-shape construction,
not browser activity, learner scoring evidence or real-content approval.
"""
import hashlib
import re
import uuid

from psycopg import sql
from psycopg.types.json import Jsonb

_CLONE_COLUMNS = {}


def require(value, code):
    if not value:
        raise RuntimeError(code)


def _id():
    return str(uuid.uuid4())


def _owned(database):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', database.stack.get('auth', '')),
            'capacity_owned_local_database_required')


def _actors(fixture, context):
    label = context.get('schoolLabel', context.get('label'))
    accounts = {a['role']: a['id'] for a in fixture['accounts'] if a.get('school') == label}
    require('school_admin' in accounts, 'capacity_fixture_school_admin_required')
    return accounts


def _row(c, table, identity):
    q = c.execute(sql.SQL('SELECT * FROM public.{} WHERE id=%s').format(sql.Identifier(table)), [identity])
    values = q.fetchone()
    require(values is not None, 'capacity_fixture_template_required')
    return dict(zip((x.name for x in q.description), values))


def _clone(c, table, source, changes):
    require(table in ('learning_sessions', 'learning_session_items', 'attempts', 'classes', 'teacher_assignments'),
            'capacity_fixture_clone_table_refused')
    cache_key = (c.info.host, c.info.port, c.info.dbname, table)
    columns = _CLONE_COLUMNS.get(cache_key)
    if columns is None:
        columns = [r[0] for r in c.execute('''SELECT a.attname FROM pg_attribute a
            JOIN pg_class t ON t.oid=a.attrelid JOIN pg_namespace n ON n.oid=t.relnamespace
            WHERE n.nspname='public' AND t.relname=%s AND a.attnum>0 AND NOT a.attisdropped
              AND a.attgenerated='' AND a.attidentity='' ORDER BY a.attnum''', [table]).fetchall()]
        _CLONE_COLUMNS[cache_key] = columns
    names = sql.SQL(',').join(map(sql.Identifier, columns))
    c.execute(sql.SQL('''INSERT INTO public.{} ({})
        SELECT {} FROM (SELECT (jsonb_populate_record(NULL::public.{},to_jsonb(t)||%s)).*
        FROM public.{} t WHERE t.id=%s) copied''').format(
        sql.Identifier(table), names, names, sql.Identifier(table), sql.Identifier(table)),
        [Jsonb(changes), source])


def _new_student(c, fixture, context):
    actor = _actors(fixture, context)['school_admin']
    student, member, invitation, enrollment, auth_session = (_id() for _ in range(5))
    c.execute('INSERT INTO auth.users(id) VALUES (%s)', [student])
    profile = _row(c, 'profiles', student)
    require(profile['role'] == 'student' and profile['account_status'] == 'active',
            'capacity_fixture_student_profile_required')
    c.execute('''INSERT INTO public.institutional_memberships
        (id,school_id,person_id,role,valid_from,status,created_by)
        VALUES (%s,%s,%s,'student',clock_timestamp()-interval '1 day','active',%s)''',
        [member, context['school'], student, actor])
    c.execute('''INSERT INTO public.institutional_invitations
        (id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,
         recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
        VALUES (%s,%s,%s,%s,%s,%s,%s,'student',%s,%s,clock_timestamp()+interval '1 day',clock_timestamp())''',
        [invitation, context['school'], context['year'], context['class'], context['assignment'],
         context['programme'], student, hashlib.sha256(uuid.uuid4().bytes).hexdigest(), actor])
    c.execute('''INSERT INTO public.institutional_class_enrollments
        (id,school_id,academic_year_id,class_id,student_membership_id,student_id,invitation_id,
         teacher_assignment_id,subject_program_id,created_by)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
        [enrollment, context['school'], context['year'], context['class'], member, student,
         invitation, context['assignment'], context['programme'], actor])
    c.execute("INSERT INTO auth.sessions(id,user_id,aal) VALUES (%s,%s,'aal1')", [auth_session, student])
    return {**context, 'studentId': student, 'studentMember': member,
            'enrollment': enrollment, 'enrollmentId': enrollment,
            'invitation': invitation, 'capacityAuthSessionId': auth_session}


def _templates(c, context):
    result = {}
    for mode in ('diagnostic', 'practice'):
        rows = c.execute('''SELECT id FROM public.learning_sessions WHERE student_id=%s
            AND subject_program_id=%s AND curriculum_release_id=%s AND mode=%s
            AND status='completed' ORDER BY created_at,id''',
            [context['studentId'], context['programme'], context['release'], mode]).fetchall()
        require(len(rows) == 1, 'capacity_fixture_one_native_template_per_mode_required')
        session = str(rows[0][0])
        items = [(str(a), str(b)) for a, b in c.execute('''SELECT id,attempt_id
            FROM public.learning_session_items WHERE session_id=%s ORDER BY ordinal''', [session]).fetchall()]
        require(len(items) == 2 and all(b != 'None' for _, b in items),
                'capacity_fixture_two_answer_template_required')
        result[mode] = (session, items)
    return result


def _copy_session(c, template, context, auth_session):
    session, item_rows = template
    new_session = _id()
    # The existing governed-session trigger requires NULL academic columns and
    # stamps them from the exact new enrollment and the native policy binding.
    overrides = {'id': new_session, 'student_id': context['studentId'],
                 'institutional_class_enrollment_id': context['enrollment'],
                 'source_auth_session_id': auth_session,
                 **{key: None for key in ('school_id', 'academic_year_id', 'class_id',
                    'teacher_assignment_id', 'subject_program_id', 'academic_context_status')}}
    _clone(c, 'learning_sessions', session, overrides)
    for old_item, old_attempt in item_rows:
        item, attempt = _id(), _id()
        _clone(c, 'learning_session_items', old_item,
               {'id': item, 'session_id': new_session, 'attempt_id': None})
        _clone(c, 'attempts', old_attempt, {'id': attempt, 'student_id': context['studentId'],
               'learning_session_id': new_session, 'learning_session_item_id': item})
        c.execute('UPDATE public.learning_session_items SET attempt_id=%s WHERE id=%s', [attempt, item])
    return new_session


def _counts(c, programme):
    return dict(zip(('students', 'completedSessions', 'answers'), c.execute('''SELECT
        (SELECT count(DISTINCT student_id) FROM public.institutional_class_enrollments WHERE subject_program_id=%s),
        (SELECT count(*) FROM public.learning_sessions WHERE subject_program_id=%s AND status='completed'),
        (SELECT count(*) FROM public.attempts a JOIN public.learning_sessions s ON s.id=a.learning_session_id
            WHERE s.subject_program_id=%s)''', [programme, programme, programme]).fetchone()))


def expand_unrelated(database, fixture, control, student_count, practice_count, archives):
    """Reach fixed total B volume, leaving the separate A transition cohort alone."""
    _owned(database)
    require((student_count, practice_count, archives) in ((1, 1, 0), (60, 20, 1000), (600, 20, 1000)),
            'capacity_fixture_tier_refused')
    synthetic = []
    with database.connect() as c, c.transaction():
        before = _counts(c, control['programme'])
        require(before == {'students': 1, 'completedSessions': 2, 'answers': 4},
                'capacity_fixture_control_native_counts_required')
        if student_count > 1:
            templates = _templates(c, control)
            original_auth = _id()
            c.execute("INSERT INTO auth.sessions(id,user_id,aal) VALUES (%s,%s,'aal1')", [original_auth, control['studentId']])
            synthetic.append(original_auth)
            for _ in range(practice_count - 1):
                _copy_session(c, templates['practice'], control, original_auth)
            for _ in range(student_count - 1):
                fresh = _new_student(c, fixture, control); synthetic.append(fresh['capacityAuthSessionId'])
                _copy_session(c, templates['diagnostic'], fresh, fresh['capacityAuthSessionId'])
                for _ in range(practice_count):
                    _copy_session(c, templates['practice'], fresh, fresh['capacityAuthSessionId'])
            for _ in range(archives):
                archive_class, assignment = _id(), _id()
                _clone(c, 'classes', control['class'], {'id': archive_class,
                       'name': 'Fictional capacity archive', 'is_active': False})
                _clone(c, 'teacher_assignments', control['assignment'],
                       {'id': assignment, 'class_id': archive_class})
        counts = _counts(c, control['programme'])
        require(counts == {'students': student_count, 'completedSessions': student_count * (practice_count + 1),
                          'answers': student_count * (practice_count + 1) * 2}, 'capacity_fixture_volume_count_mismatch')
        actual_archives = c.execute('SELECT count(*) FROM public.classes WHERE school_id=%s AND NOT is_active',
                                    [control['school']]).fetchone()[0]
        require(actual_archives == archives, 'capacity_fixture_archive_count_mismatch')
    return {**counts, 'archivedClasses': actual_archives, 'syntheticAuthSessionIds': synthetic,
            'construction': 'Fictional SQL volume cloned from normally completed two-answer native templates, with original triggers and constraints intact.',
            'normalConcurrentLearnersClaimed': False, 'transitionProgrammeUnchanged': True}


def expand_scoped(database, fixture, first, student_count):
    """Add sixty new A learners/baselines; the original two contexts stay exact."""
    _owned(database); require(student_count == 60, 'capacity_fixture_fresh_cohort_refused')
    contexts, synthetic = [], []
    with database.connect() as c, c.transaction():
        original = _counts(c, first['programme'])
        require(original['students'] == 2, 'capacity_fixture_original_two_scoped_learners_required')
        templates = _templates(c, first)
        for _ in range(student_count):
            fresh = _new_student(c, fixture, first); synthetic.append(fresh['capacityAuthSessionId'])
            fresh['capacityBaselineId'] = _copy_session(c, templates['diagnostic'], fresh, fresh['capacityAuthSessionId'])
            contexts.append(fresh)
        counts = _counts(c, first['programme'])
        require(counts['students'] == 62 and counts['completedSessions'] == original['completedSessions'] + 60
                and counts['answers'] == original['answers'] + 120, 'capacity_fixture_fresh_cohort_count_mismatch')
    return {'addedStudents': 60, 'totalActiveContextsExpected': 62, 'freshBaselines': 60,
            'retainedOriginalContexts': 2, 'newContexts': contexts, 'syntheticAuthSessionIds': synthetic,
            'construction': 'Sixty fictional SQL-constructed learners with cloned normally completed Diagnostic baselines; all original guards run.',
            'normalConcurrentLearnersClaimed': False}
