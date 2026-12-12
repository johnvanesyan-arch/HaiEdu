"""Never-active fictional curriculum for an already owned local provider.

The unchanged navigation seeder is intercepted *before* its one draft-to-pilot
statement. No activated release is reset, no learner evidence is copied, and
every original constraint and trigger remains enabled. These fixture gates and
questions are synthetic; they confer no real curriculum or human approval.
"""
from collections import Counter
from datetime import datetime, timedelta, timezone
import hashlib
import inspect
import re
import uuid

from psycopg import sql

import staging_assessments
import staging_curriculum
from staging_curriculum_revision import _enrollment, insert_fixture_row


def _require(condition, code):
    if not condition:
        raise RuntimeError(code)


def _id():
    return str(uuid.uuid4())


class _NeverActivateConnection:
    """Skip only two exact, counted seeder statements; delegate all other SQL."""

    ACTIVATION = "UPDATE curriculum_releases SET status='pilot' WHERE id=%s"
    PRESENTATION = ("UPDATE private.assessment_presentation_configuration "
                    "SET enabled=true WHERE config_key='mcq_option_order'")

    def __init__(self, connection, programme):
        self.connection = connection
        self.programme = programme
        self.activation_skips = 0
        self.presentation_skips = 0
        self.release = None

    def __getattr__(self, name):
        return getattr(self.connection, name)

    def execute(self, query, params=None, *args, **kwargs):
        if isinstance(query, str) and query == self.ACTIVATION:
            _require(not args and not kwargs and self.activation_skips == 0
                     and isinstance(params, (tuple, list)) and len(params) == 1,
                     'first_activation_seed_activation_shape_changed')
            release = str(params[0])
            _require(str(uuid.UUID(release)) == release,
                     'first_activation_seed_release_invalid')
            header = self.connection.execute('''SELECT subject_program_id::text,
              status::text,activated_at,activated_by FROM public.curriculum_releases
              WHERE id=%s''', [release]).fetchone()
            _require(header == (self.programme, 'draft', None, None),
                     'first_activation_seed_release_not_fresh_draft')
            self.release = release
            self.activation_skips += 1
            return self.connection.execute('SELECT 1 WHERE false')
        if isinstance(query, str) and query == self.PRESENTATION:
            _require(params is None and not args and not kwargs
                     and self.presentation_skips == 0,
                     'first_activation_seed_presentation_shape_changed')
            self.presentation_skips += 1
            return self.connection.execute('SELECT 1 WHERE false')
        rendered = query if isinstance(query, str) else query.as_string(self.connection)
        # Unexpected versions of either intercepted write must fail closed.
        _require('assessment_presentation_configuration' not in rendered.casefold(),
                 'first_activation_seed_unexpected_presentation_sql')
        _require(not re.search(r'\bUPDATE\s+(?:public\.)?curriculum_releases\b',
                               rendered, re.IGNORECASE),
                 'first_activation_seed_unexpected_release_update')
        return self.connection.execute(query, params, *args, **kwargs)


def _presentation(connection):
    return connection.execute('''SELECT to_jsonb(c) FROM
      private.assessment_presentation_configuration c ORDER BY config_key''').fetchall()


def _existing_rows(connection, tables=None):
    """Keep only row-hash multiplicities, never learner rows, in Python memory.

    Coordination journals are transaction bookkeeping and may be restamped by
    legitimate authoring DML. All other preexisting public/private rows must
    remain present byte-for-byte under PostgreSQL's JSONB text representation.
    """
    if tables is None:
        tables = connection.execute('''SELECT n.nspname,c.relname
          FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
          WHERE c.relkind='r' AND n.nspname IN ('public','private')
            AND NOT (n.nspname='private' AND left(c.relname,3)='ct_')
          ORDER BY n.nspname,c.relname''').fetchall()
    result = {}
    for schema, table in tables:
        rows = connection.execute(sql.SQL('''SELECT
          encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'),count(*)
          FROM {}.{} r GROUP BY 1''').format(
              sql.Identifier(schema), sql.Identifier(table))).fetchall()
        result[(schema, table)] = Counter({digest: count for digest, count in rows})
    return result


def _preserved_rows(connection, before):
    after = _existing_rows(connection, list(before))
    _require(all(not (rows - after[table]) for table, rows in before.items()),
             'first_activation_fixture_changed_preexisting_row')
    return {'checkedTables': len(before),
            'checkedPreexistingRows': sum(sum(rows.values()) for rows in before.values()),
            'allPreexistingRowsRetainedExactly': True,
            'excludedBookkeeping': 'private.ct_* transaction coordination journals'}


def _member(connection, school, key, role):
    row = connection.execute('''SELECT m.person_id::text FROM
      public.institutional_memberships m JOIN public.profiles p ON p.id=m.person_id
      WHERE m.id=%s AND m.school_id=%s AND m.role=%s AND m.status='active'
        AND m.valid_from<=now() AND (m.valid_to IS NULL OR m.valid_to>now())
        AND p.account_status='active' AND p.role::text=%s''',
      [school[key], school['school'], role, role]).fetchall()
    _require(len(row) == 1, 'first_activation_fixture_live_member_required')
    return row[0][0]


def _context(connection, school, curriculum):
    student = _member(connection, school, 'studentMember', 'student')
    teacher = _member(connection, school, 'teacherMember', 'teacher')
    admin = _member(connection, school, 'adminMember', 'school_admin')
    context = {**school, **curriculum, 'label': school['label'],
               'fixtureLabel': curriculum['label'], 'schoolLabel': school['label'],
               'class': _id(), 'assignment': _id(), 'grant': _id(),
               'studentId': student, 'teacherId': teacher,
               'studentMembershipId': school['studentMember']}
    insert_fixture_row(connection, 'classes', id=context['class'],
        school_id=school['school'], teacher_id=teacher,
        subject_id=curriculum['subject'], grade_id=curriculum['grade'],
        name='Synthetic never-active ' + curriculum['label'] + ' ' + school['label'],
        academic_year_id=school['year'])
    insert_fixture_row(connection, 'teacher_subject_authorizations', id=context['grant'],
        school_id=school['school'], teacher_membership_id=school['teacherMember'],
        subject_id=curriculum['subject'], status='active',
        valid_from=datetime.now(timezone.utc) - timedelta(days=1), created_by=admin)
    insert_fixture_row(connection, 'teacher_assignments', id=context['assignment'],
        school_id=school['school'], academic_year_id=school['year'],
        class_id=context['class'], teacher_membership_id=school['teacherMember'],
        subject_program_id=curriculum['programme'], status='active',
        valid_from=datetime.now(timezone.utc), created_by=admin)
    context['invitation'], context['enrollment'] = _enrollment(
        connection, context, student, school['studentMember'], admin)
    context.update(schoolId=school['school'], academicYearId=school['year'],
        classId=context['class'], assignmentId=context['assignment'],
        enrollmentId=context['enrollment'], subjectProgramId=curriculum['programme'],
        curriculumReleaseId=curriculum['release'], unitId=curriculum['unit'],
        skillId=curriculum['skill'])
    return context


def _never_activated(connection, curriculum):
    programme, release, unit = (curriculum[key] for key in ('programme', 'release', 'unit'))
    headers = connection.execute('''SELECT id::text,status::text,activated_at,activated_by,
      predecessor_release_id FROM public.curriculum_releases
      WHERE subject_program_id=%s ORDER BY id''', [programme]).fetchall()
    _require(headers == [(release, 'draft', None, None, None)],
             'first_activation_fixture_not_never_active')
    counts = {}
    queries = {
        'activeClaims': ('''SELECT count(*) FROM private.active_curriculum_release_units
          WHERE unit_id=%s OR curriculum_release_id=%s''', [unit, release]),
        'learningSessions': ('''SELECT count(*) FROM public.learning_sessions s
          WHERE s.subject_program_id=%s OR s.curriculum_release_id=%s
            OR s.assessment_blueprint_id IN(SELECT id FROM public.assessment_blueprints
              WHERE curriculum_release_id=%s)
            OR s.unit_code IN(SELECT unit_code_snapshot FROM public.curriculum_release_units
              WHERE curriculum_release_id=%s)''', [programme, release, release, release]),
        'attempts': ('''SELECT count(*) FROM public.attempts a
          WHERE a.curriculum_release_id=%s
            OR a.assessment_blueprint_id IN(SELECT id FROM public.assessment_blueprints
              WHERE curriculum_release_id=%s)
            OR a.item_id=ANY(%s::uuid[])''', [release, release, curriculum['itemIds']]),
        'writtenWork': ('''SELECT count(*) FROM public.written_work
          WHERE subject_program_id=%s OR curriculum_release_id=%s OR unit_id=%s''',
                       [programme, release, unit]),
        'writingAssignments': ('''SELECT count(*) FROM public.writing_assignments
          WHERE subject_program_id=%s OR curriculum_release_id=%s OR unit_id=%s''',
                              [programme, release, unit]),
        'resourceAssignments': ('''SELECT count(*) FROM public.resource_assignments
          WHERE subject_program_id=%s OR curriculum_release_id=%s OR unit_id=%s''',
                               [programme, release, unit]),
        'teacherTaskDrafts': ('''SELECT count(*) FROM public.teacher_task_drafts
          WHERE subject_program_id=%s OR unit_id=%s''', [programme, unit]),
        'teacherTaskDeliveries': ('''SELECT count(*) FROM public.teacher_task_deliveries
          WHERE curriculum_release_id=%s OR unit_id=%s''', [release, unit]),
        'chapterMasteryStates': ('''SELECT count(*) FROM public.chapter_mastery_states
          WHERE curriculum_release_id=%s OR unit_code IN(SELECT unit_code_snapshot
            FROM public.curriculum_release_units WHERE curriculum_release_id=%s)''',
                               [release, release]),
        'compatibilityVersions': ('''SELECT count(*) FROM private.baseline_compatibility_versions
          WHERE source_release_id=%s OR target_release_id=%s OR unit_id=%s''',
                                  [release, release, unit]),
        'compatibilityMappings': ('''SELECT count(*) FROM private.baseline_compatibility_mappings
          WHERE target_release_id=%s OR unit_id=%s''', [release, unit]),
        'transitionReceipts': ('''SELECT count(*) FROM private.curriculum_transition_receipts
          WHERE operation->>'subjectProgramId'=%s''', [programme]),
    }
    for name, (query, values) in queries.items():
        counts[name] = connection.execute(query, values).fetchone()[0]
    _require(not any(counts.values()), 'first_activation_fixture_has_history_or_active_claim')
    enrollments = connection.execute('''SELECT count(*),count(DISTINCT school_id),
      count(DISTINCT student_id) FROM public.institutional_class_enrollments
      WHERE subject_program_id=%s''', [programme]).fetchone()
    _require(enrollments == (2, 2, 2), 'first_activation_fixture_two_school_roster_required')
    return {'releaseCount': 1, 'status': 'draft', 'activatedAt': None,
            'activatedBy': None, 'predecessorReleaseId': None,
            'zeroDeliveredHistoryCounts': counts, 'preparedEnrollments': 2,
            'preparedSchools': 2, 'distinctExistingStudents': 2,
            'readbackScope': 'inside fixture transaction; caller verifies durable provider state'}


def create_first_activation_target(database, roles, template_context, *, label):
    """Prepare one new published programme, gated draft release and two rosters.

    Existing legitimate school staff and students are reused without altering
    their identities, memberships, histories or old classes. Calling twice is
    safe: all new governance/content keys include a fresh random suffix.
    """
    _require(isinstance(label, str) and re.fullmatch(r'[a-z][a-z0-9_]{0,23}', label),
             'first_activation_fixture_label_invalid')
    _require(isinstance(roles, dict) and len(roles.get('schools', [])) == 2
             and len({str(s['school']) for s in roles['schools']}) == 2,
             'first_activation_fixture_two_owned_schools_required')
    grade = str(uuid.UUID(str(template_context['grade'])))
    unique = label + '_' + uuid.uuid4().hex[:12]
    curriculum = {'label': unique, 'subject': _id(), 'framework': _id(),
                  'programme': _id(), 'grade': grade}
    with database.connect() as connection, connection.transaction():
        _require(connection.execute('SELECT count(*) FROM public.grades WHERE id=%s',
                                    [grade]).fetchone()[0] == 1,
                 'first_activation_fixture_existing_grade_required')
        before = _existing_rows(connection)
        presentation = _presentation(connection)
        connection.execute('''INSERT INTO public.subjects(id,code,name_hy,name_en,status)
          VALUES(%s,%s,%s,%s,'published')''',
          [curriculum['subject'], 'FA_' + unique.upper(),
           'Synthetic never-active subject ' + unique,
           'Synthetic never-active subject ' + unique])
        connection.execute('''INSERT INTO public.curriculum_frameworks
          (id,country_code,title,version_label,status)
          VALUES(%s,'ZZ',%s,%s,'published')''',
          [curriculum['framework'], 'Synthetic never-active framework ' + unique, unique])
        connection.execute('''INSERT INTO public.subject_programs
          (id,curriculum_framework_id,subject_id,grade_id,version_label,status)
          VALUES(%s,%s,%s,%s,%s,'published')''',
          [curriculum['programme'], curriculum['framework'], curriculum['subject'], grade, unique])
        seed_connection = _NeverActivateConnection(connection, curriculum['programme'])
        staging_curriculum.seed_navigation_curriculum(seed_connection, curriculum,
                                                       assessment_files=True, mastery=True)
        _require(seed_connection.activation_skips == 1
                 and seed_connection.presentation_skips == 1
                 and seed_connection.release == curriculum['release'],
                 'first_activation_fixture_seed_skip_counts_not_exact')
        _require(_presentation(connection) == presentation,
                 'first_activation_fixture_changed_presentation_config')
        curriculum['unitIds'] = [curriculum['unit']]
        curriculum['family'] = str(connection.execute('''SELECT item_family_id FROM
          public.curriculum_release_item_families WHERE curriculum_release_id=%s''',
          [curriculum['release']]).fetchone()[0])
        curriculum['blueprints'] = {purpose: str(identity) for purpose, identity in
          connection.execute('''SELECT purpose,id FROM public.assessment_blueprints
            WHERE curriculum_release_id=%s ORDER BY purpose''', [curriculum['release']]).fetchall()}
        curriculum['itemIds'] = list(curriculum['assessmentItems'])
        # Only new fictional items are marked approved, as in the existing
        # isolated transition fixture. This is not real-bank/human acceptance.
        connection.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])",
                           [curriculum['itemIds']])
        contexts = [_context(connection, school, curriculum) for school in roles['schools']]
        never_activated = _never_activated(connection, curriculum)
        preserved = _preserved_rows(connection, before)
        connection.execute("NOTIFY pgrst,'reload schema'")
    return {**curriculum, 'contexts': contexts, 'context': contexts[0],
            'neverActivated': never_activated,
            'proof': {'activationStatementSkippedBeforeExecution': True,
                      'activationSkipCount': seed_connection.activation_skips,
                      'presentationInitializationSkipCount': seed_connection.presentation_skips,
                      'presentationConfigurationUnchanged': True,
                      'preexistingData': preserved,
                      'navigationSeederSha256': hashlib.sha256(inspect.getsource(
                          staging_curriculum.seed_navigation_curriculum).encode()).hexdigest(),
                      'assessmentSeederSha256': hashlib.sha256(inspect.getsource(
                          staging_assessments.seed_assessments).encode()).hexdigest(),
                      'syntheticFixtureOnly': True}}
