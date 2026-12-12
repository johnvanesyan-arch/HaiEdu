"""Synthetic curriculum successor fixtures for an already owned local stack.

No helper activates a release, copies learner evidence, disables a constraint,
or accepts a hosted target. Account credentials remain in the private fixture.
"""
from datetime import datetime, timedelta, timezone
import hashlib
import json
import secrets
import uuid

from psycopg import sql
from psycopg.types.json import Jsonb

from fresh_baseline_stack import request
from staging_assessments import seed_assessments


TABLES = frozenset((
    'classes', 'institutional_memberships', 'teacher_subject_authorizations',
    'teacher_assignments', 'institutional_invitations', 'institutional_class_enrollments',
    'curriculum_source_documents', 'curriculum_reconciliation_runs', 'curriculum_releases',
    'curriculum_release_units', 'curriculum_release_reconciliations',
    'curriculum_release_outcomes', 'curriculum_release_skills',
    'curriculum_release_item_families', 'curriculum_release_gate_checks',
    'academic_mastery_policy_versions', 'runtime_builds', 'learning_model_configurations',
    'learning_model_runtime_bindings', 'item_templates', 'assessment_pools',
    'assessment_blueprints', 'assessment_forms', 'items', 'item_options',
    'item_answer_keys', 'item_curriculum_scopes', 'assessment_pool_items',
    'assessment_blueprint_items', 'assessment_form_items',
))
PILOT_GATES = ('official_programme_identified', 'normative_sources_registered',
               'outcomes_reconciled', 'skills_mapped', 'assessment_scope_bound',
               'content_qa_passed')


def _require(condition, code):
    if not condition:
        raise RuntimeError(code)


def _id():
    return str(uuid.uuid4())


def insert_fixture_row(connection, table, **row):
    """Allowlisted fixture insert preserving native array versus JSON types."""
    _require(table in TABLES and bool(row), 'revision_fixture_table_refused')
    columns = dict(connection.execute('''SELECT column_name,data_type
      FROM information_schema.columns WHERE table_schema='public' AND table_name=%s''',
      [table]).fetchall())
    _require(set(row) <= set(columns), 'revision_fixture_columns_refused')
    values = [Jsonb(value) if columns[key] in ('json', 'jsonb') and value is not None
              and not isinstance(value, Jsonb) else value
              for key, value in row.items()]
    connection.execute(sql.SQL('INSERT INTO public.{} ({}) VALUES ({})').format(
        sql.Identifier(table), sql.SQL(',').join(map(sql.Identifier, row)),
        sql.SQL(',').join(sql.Placeholder() for _ in row)), values)


def _rows(connection, table, **selection):
    _require(table in TABLES and bool(selection), 'revision_fixture_table_refused')
    query = sql.SQL('SELECT * FROM public.{} WHERE {}').format(sql.Identifier(table),
        sql.SQL(' AND ').join(sql.SQL('{}=%s').format(sql.Identifier(key)) for key in selection))
    cursor = connection.execute(query, list(selection.values()))
    columns = [column.name for column in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def _one(connection, table, **selection):
    rows = _rows(connection, table, **selection)
    _require(len(rows) == 1, 'revision_fixture_exact_row_required')
    return rows[0]


def _context(school, student, teacher):
    return {**school, 'schoolLabel': school['label'], 'studentId': student['id'],
            'teacherId': teacher['id'], 'schoolId': school['school'],
            'academicYearId': school['year'], 'classId': school['class'],
            'assignmentId': school['assignment'], 'enrollmentId': school['enrollment'],
            'subjectProgramId': school['programme'], 'curriculumReleaseId': school['release'],
            'unitId': school['unit'], 'skillId': school['skill']}


def _enrollment(connection, context, student_id, membership, admin):
    invitation, enrollment = _id(), _id()
    insert_fixture_row(connection, 'institutional_invitations', id=invitation,
        school_id=context['school'], academic_year_id=context['year'],
        class_id=context['class'], teacher_assignment_id=context['assignment'],
        subject_program_id=context['programme'], recipient_user_id=student_id,
        invited_role='student', token_digest=hashlib.sha256(secrets.token_bytes(32)).hexdigest(),
        issued_by=admin, expires_at=datetime.now(timezone.utc) + timedelta(days=1),
        used_at=datetime.now(timezone.utc))
    insert_fixture_row(connection, 'institutional_class_enrollments', id=enrollment,
        school_id=context['school'], academic_year_id=context['year'],
        class_id=context['class'], student_membership_id=membership, student_id=student_id,
        invitation_id=invitation, teacher_assignment_id=context['assignment'],
        subject_program_id=context['programme'], created_by=admin)
    return invitation, enrollment


def seed_revision_contexts(database, fixture):
    """Preserve both base controls; add school B to school A's curriculum."""
    _require(len(fixture['schools']) == 2 and len(fixture['accounts']) == 6,
             'revision_base_fixture_required')
    first, second = fixture['schools']
    actors = {label: {a['role']: a for a in fixture['accounts'] if a['school'] == label}
              for label in (first['label'], second['label'])}
    a = _context(first, actors[first['label']]['student'], actors[first['label']]['teacher'])
    control = _context(second, actors[second['label']]['student'], actors[second['label']]['teacher'])
    with database.connect() as connection, connection.transaction():
        family = _one(connection, 'curriculum_release_item_families', curriculum_release_id=a['release'])
        a['family'] = str(family['item_family_id'])
        a['blueprints'] = {row['purpose']: str(row['id']) for row in
                          _rows(connection, 'assessment_blueprints', curriculum_release_id=a['release'])}
        a['itemIds'] = [str(row[0]) for row in connection.execute('''SELECT DISTINCT bi.item_id
          FROM assessment_blueprint_items bi JOIN assessment_blueprints b ON b.id=bi.assessment_blueprint_id
          WHERE b.curriculum_release_id=%s ORDER BY bi.item_id''', [a['release']]).fetchall()]
        admin = actors[second['label']]['school_admin']['id']
        teacher = actors[second['label']]['teacher']['id']
        b = {**a, 'label': second['label'], 'schoolLabel': second['label'],
             'school': second['school'], 'year': second['year'],
             'teacherMember': second['teacherMember'], 'studentMember': second['studentMember'],
             'adminMember': second['adminMember'], 'studentId': actors[second['label']]['student']['id'],
             'teacherId': teacher, 'class': _id(), 'assignment': _id(), 'grant': _id()}
        insert_fixture_row(connection, 'classes', id=b['class'], school_id=b['school'],
            teacher_id=teacher, subject_id=b['subject'], grade_id=b['grade'],
            name='Synthetic B shared revision class', academic_year_id=b['year'])
        insert_fixture_row(connection, 'teacher_subject_authorizations', id=b['grant'],
            school_id=b['school'], teacher_membership_id=b['teacherMember'],
            subject_id=b['subject'], status='active',
            valid_from=datetime.now(timezone.utc) - timedelta(days=1), created_by=admin)
        insert_fixture_row(connection, 'teacher_assignments', id=b['assignment'],
            school_id=b['school'], academic_year_id=b['year'], class_id=b['class'],
            teacher_membership_id=b['teacherMember'], subject_program_id=b['programme'],
            status='active', valid_from=datetime.now(timezone.utc), created_by=admin)
        b['invitation'], b['enrollment'] = _enrollment(connection, b, b['studentId'], b['studentMember'], admin)
        b.update(schoolId=b['school'], academicYearId=b['year'], classId=b['class'],
                 assignmentId=b['assignment'], enrollmentId=b['enrollment'])
        connection.execute("NOTIFY pgrst,'reload schema'")
    return {'contexts': [a, b], 'control': control, 'oldRelease': a['release'],
            'unit': a['unit'], 'programme': a['programme']}


def create_successor(database, old_context):
    """Prepare a draft R2; original source rows/items/evidence remain untouched."""
    now, release_id, document_id, reconciliation_id = datetime.now(timezone.utc), _id(), _id(), _id()
    with database.connect() as connection, connection.transaction():
        previous = _one(connection, 'curriculum_releases', id=old_context['release'])
        _require(previous['status'] in ('pilot', 'production') and previous['release_number'] == 1,
                 'revision_first_active_release_required')
        original_link = _one(connection, 'curriculum_release_reconciliations',
                             curriculum_release_id=previous['id'], unit_id=old_context['unit'])
        original_run = _one(connection, 'curriculum_reconciliation_runs', id=original_link['reconciliation_id'])
        original_doc = _one(connection, 'curriculum_source_documents', id=original_run['programme_document_id'])
        document = {**original_doc, 'id': document_id, 'source_key': 'revision_r2_programme',
                    'version_label': 'synthetic-revision-r2', 'supersedes_document_id': original_doc['id'],
                    'title_hy': 'Synthetic revised programme R2',
                    'official_url': 'https://example.invalid/revision-r2',
                    'notes': 'Synthetic local successor only; no real official-source or SME claim.',
                    'created_at': now, 'updated_at': now}
        insert_fixture_row(connection, 'curriculum_source_documents', **document)
        evidence = {'synthetic': True, 'purpose': 'owned local curriculum revision/reversal rehearsal',
                    'predecessorReleaseId': str(previous['id']), 'programmeDocumentId': document_id,
                    'change': 'revised synthetic outcome, skill label and new selected-response items'}
        reconciliation = {**original_run, 'id': reconciliation_id, 'reconciliation_key': 'revision_r2',
                          'programme_document_id': document_id, 'source_snapshot': evidence,
                          'notes': 'Fictional source reconciliation; independent review remains deferred.',
                          'status': 'complete', 'completed_at': now, 'reviewed_by': None, 'created_at': now}
        insert_fixture_row(connection, 'curriculum_reconciliation_runs', **reconciliation)
        successor = {**previous, 'id': release_id, 'release_key': 'revision_r2', 'release_number': 2,
                     'version_label': 'synthetic-revision-r2', 'status': 'draft',
                     'reconciliation_id': reconciliation_id, 'predecessor_release_id': previous['id'],
                     'source_snapshot': evidence,
                     'content_fingerprint': hashlib.sha256(json.dumps(evidence, sort_keys=True).encode()).hexdigest(),
                     'activated_at': None, 'activated_by': None,
                     'notes': 'Synthetic draft successor; no learner activation or human review.',
                     'created_at': now, 'updated_at': now}
        insert_fixture_row(connection, 'curriculum_releases', **successor)
        for table in ('curriculum_release_units', 'curriculum_release_reconciliations',
                      'curriculum_release_outcomes', 'curriculum_release_skills', 'curriculum_release_item_families'):
            for original in _rows(connection, table, curriculum_release_id=previous['id']):
                row = {**original, 'curriculum_release_id': release_id}
                if table == 'curriculum_release_reconciliations':
                    row.update(reconciliation_id=reconciliation_id, created_at=now)
                elif table == 'curriculum_release_outcomes':
                    row.update(source_document_id=document_id,
                               statement_hy_snapshot='Synthetic revised R2 outcome; historical R1 retained.',
                               source_locator_snapshot='fixture:revision-r2', mapping_notes_snapshot='Synthetic R2 mapping')
                elif table == 'curriculum_release_skills':
                    row.update(name_hy_snapshot='Synthetic revised R2 skill',
                               rationale_snapshot='Synthetic successor; R1 skill snapshot remains unchanged.')
                insert_fixture_row(connection, table, **row)
        context = {**old_context, 'label': 'revision_r2', 'release': release_id,
                   'curriculumReleaseId': release_id, 'predecessorRelease': str(previous['id']),
                   'sourceDocument': document_id, 'reconciliation': reconciliation_id}
        ids = {'release': release_id, 'unit': old_context['unit'], 'skill': old_context['skill'],
               'family': old_context['family']}
        seed_assessments(connection, context, ids,
                         lambda table, **row: insert_fixture_row(connection, table, **row), now)
        unit = _one(connection, 'curriculum_release_units', curriculum_release_id=release_id,
                    unit_id=old_context['unit'])
        # The seeder's label makes new IDs/codes, while this revision still owns
        # the same existing unit. Its runtime/pools retain that unit's identity.
        connection.execute('UPDATE learning_model_runtime_bindings SET unit_code=%s WHERE curriculum_release_id=%s',
                           [unit['unit_code_snapshot'], release_id])
        connection.execute('''UPDATE assessment_pools SET unit_code=%s WHERE id IN
          (SELECT assessment_pool_id FROM assessment_blueprints WHERE curriculum_release_id=%s)''',
          [unit['unit_code_snapshot'], release_id])
        for gate in (*PILOT_GATES, 'external_sme_approved'):
            insert_fixture_row(connection, 'curriculum_release_gate_checks',
                curriculum_release_id=release_id, gate_code=gate,
                status='pending' if gate == 'external_sme_approved' else 'passed',
                evidence=evidence, notes='Synthetic fixture gate only; no real curriculum/SME approval.',
                checked_at=now if gate != 'external_sme_approved' else None)
        context['blueprints'] = {row['purpose']: str(row['id']) for row in
                                _rows(connection, 'assessment_blueprints', curriculum_release_id=release_id)}
        context['itemIds'] = list(context['assessmentItems'])
        _require(set(context['itemIds']).isdisjoint(old_context['itemIds']), 'successor_reused_old_item')
        _require(_one(connection, 'curriculum_releases', id=release_id)['status'] == 'draft',
                 'successor_must_remain_draft')
        connection.execute("NOTIFY pgrst,'reload schema'")
    return context


def add_fresh_learner(database, fixture, context):
    """Create a normal local student, then join its exact school/class context."""
    account = {'school': context['schoolLabel'], 'role': 'student',
               'case': 'revision_fresh_' + secrets.token_hex(4),
               'email': secrets.token_hex(12) + '@example.invalid',
               'password': secrets.token_urlsafe(30)}
    status, user = request(database.stack['auth'], 'POST', '/admin/users', {
        'email': account['email'], 'password': account['password'], 'email_confirm': True,
        'role': 'authenticated', 'user_metadata': {'display_name': 'Synthetic fresh revision learner'}},
        database.stack['serviceToken'])
    _require(status == 200, 'revision_local_learner_creation_failed')
    account['id'] = user['id']
    admin = next(a['id'] for a in fixture['accounts']
                 if a['school'] == account['school'] and a['role'] == 'school_admin')
    membership = _id()
    with database.connect() as connection, connection.transaction():
        _require(connection.execute('SELECT role::text,account_status FROM profiles WHERE id=%s',
                 [account['id']]).fetchone() == ('student', 'active'), 'revision_normal_student_profile_required')
        insert_fixture_row(connection, 'institutional_memberships', id=membership,
            school_id=context['school'], person_id=account['id'], role='student', status='active',
            valid_from=datetime.now(timezone.utc) - timedelta(days=1), created_by=admin)
        invitation, enrollment = _enrollment(connection, context, account['id'], membership, admin)
        connection.execute("NOTIFY pgrst,'reload schema'")
    fresh_context = {**context, 'studentId': account['id'], 'studentMember': membership,
                     'studentMembershipId': membership,
                     'invitation': invitation, 'enrollment': enrollment, 'enrollmentId': enrollment}
    fixture['accounts'].append(account)
    return account, fresh_context
