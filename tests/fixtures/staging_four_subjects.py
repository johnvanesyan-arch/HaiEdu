"""Four shared fictional programmes in both owned-local schools.

This extends seed_roles' controls without replacing their curricula or history.
Every row is synthetic. It proves shared service contracts, not qualification of
the real Physics/English/Algebra/Armenian content or educational policies.
"""
import hashlib
import secrets
import uuid

from fresh_baseline_stack import request
from staging_curriculum import seed_navigation_curriculum


SUBJECT_PROFILES = (
    ('physics', 'Synthetic Physics', False),
    ('english', 'Synthetic English', False),
    ('algebra', 'Synthetic Algebra', True),
    ('armenian', 'Synthetic Armenian', True),
)


def _id():
    return str(uuid.uuid4())


def _teacher(database, connection, school, subject, admin, key):
    """Real local Auth account plus the existing valid staff activation shape."""
    account = {'school': school['label'], 'role': 'teacher',
               'case': 'teacher_' + key,
               'email': secrets.token_hex(12) + '@example.invalid',
               'password': secrets.token_urlsafe(30)}
    status, user = request(database.stack['auth'], 'POST', '/admin/users', {
        'email': account['email'], 'password': account['password'],
        'email_confirm': True, 'role': 'authenticated',
        'user_metadata': {'display_name': 'Synthetic ' + school['label'] + ' ' + key}},
        database.stack['serviceToken'])
    assert status == 200, 'four_subject_local_teacher_creation_failed'
    account['id'] = user['id']
    assert connection.execute(
        'SELECT role::text,account_status FROM profiles WHERE id=%s',
        [account['id']]).fetchone() == ('student', 'active')
    invitation, membership = _id(), _id()
    connection.execute('''INSERT INTO staff_account_provisioning
      (id,recipient_id,issued_by,kind,school_id,subject_id,expires_at)
      VALUES (%s,%s,%s,'teacher',%s,%s,now()+interval '1 day')''',
      [invitation, account['id'], admin, school['school'], subject])
    connection.execute("UPDATE profiles SET role='teacher' WHERE id=%s", [account['id']])
    connection.execute('UPDATE staff_account_provisioning SET accepted_at=now() WHERE id=%s',
                       [invitation])
    connection.execute('''INSERT INTO institutional_memberships
      (id,school_id,person_id,role,valid_from,status,created_by)
      VALUES (%s,%s,%s,'teacher',now()-interval '1 day','active',%s)''',
      [membership, school['school'], account['id'], admin])
    return account, membership


def seed_four_subjects(database, fixture):
    """Add eight exact contexts; never seed learner sessions or responses."""
    assert len(fixture['schools']) == 2 and len(fixture['accounts']) == 6
    assert 'fourSubjects' not in fixture and 'fourContexts' not in fixture
    subjects, contexts, additional_accounts = [], [], []
    with database.connect() as connection:
        # seed_roles deliberately uses grades 5/6 for its independent controls.
        # The target programmes use one common grade/framework across schools.
        assert connection.execute('SELECT count(*) FROM grades WHERE grade_number=7').fetchone()[0] == 0
        grade, framework = _id(), _id()
        connection.execute('INSERT INTO grades(id,grade_number,label_en) VALUES (%s,7,%s)',
                           [grade, 'Synthetic four-subject grade 7'])
        connection.execute('''INSERT INTO curriculum_frameworks
          (id,country_code,title,version_label,status)
          VALUES (%s,'ZZ','Synthetic shared four-subject framework','four-subject-v1','published')''',
          [framework])
        for key, name, learning_only in SUBJECT_PROFILES:
            subject, programme = _id(), _id()
            connection.execute("INSERT INTO subjects(id,code,name_hy,status) VALUES (%s,%s,%s,'published')",
                               [subject, 'SYN4-' + key.upper(), name])
            connection.execute('''INSERT INTO subject_programs
              (id,curriculum_framework_id,subject_id,grade_id,version_label,status)
              VALUES (%s,%s,%s,%s,'four-subject-v1','published')''',
              [programme, framework, subject, grade])
            central = {'label': 'four_' + key, 'key': key, 'name': name,
                       'subject': subject, 'programme': programme,
                       'grade': grade, 'framework': framework,
                       'learningOnly': learning_only,
                       'modes': ['diagnostic', 'practice'] if learning_only else
                                ['diagnostic', 'practice', 'mastery_check', 'chapter_review']}
            seed_navigation_curriculum(connection, central, assessment_files=True,
                                       mastery=not learning_only, learning_only=learning_only)
            central['answerLabel'] = 'Correct ' + central['label']
            central['blueprints'] = {purpose: str(identity) for identity, purpose in
                connection.execute('''SELECT id,purpose FROM assessment_blueprints
                  WHERE curriculum_release_id=%s AND unit_id=%s ORDER BY purpose''',
                  [central['release'], central['unit']]).fetchall()}
            bindings = connection.execute('''SELECT id,learning_model_configuration_id,runtime_build_id
              FROM learning_model_runtime_bindings WHERE curriculum_release_id=%s AND status='active' ''',
              [central['release']]).fetchall()
            assert len(bindings) == 1
            central.update(runtimeBindingId=str(bindings[0][0]),
                           modelId=str(bindings[0][1]), runtimeId=str(bindings[0][2]))
            subjects.append(central)

        for school in fixture['schools']:
            actors = {a['role']: a for a in fixture['accounts'] if a['school'] == school['label']}
            admin, student = actors['school_admin']['id'], actors['student']['id']
            for ordinal, central in enumerate(subjects):
                key = central['key']
                if ordinal == 0:
                    teacher, teacher_member = actors['teacher'], school['teacherMember']
                else:
                    teacher, teacher_member = _teacher(database, connection, school,
                                                       central['subject'], admin, key)
                    additional_accounts.append(teacher)
                class_id, assignment, grant, invitation, enrollment = [_id() for _ in range(5)]
                class_name = 'Synthetic ' + school['label'] + ' ' + key + ' class'
                connection.execute('''INSERT INTO classes
                  (id,school_id,teacher_id,subject_id,grade_id,name,academic_year_id)
                  VALUES (%s,%s,%s,%s,%s,%s,%s)''',
                  [class_id, school['school'], teacher['id'], central['subject'],
                   central['grade'], class_name, school['year']])
                connection.execute('''INSERT INTO teacher_subject_authorizations
                  (id,school_id,teacher_membership_id,subject_id,status,valid_from,created_by)
                  VALUES (%s,%s,%s,%s,'active',now()-interval '1 day',%s)''',
                  [grant, school['school'], teacher_member, central['subject'], admin])
                connection.execute('''INSERT INTO teacher_assignments
                  (id,school_id,academic_year_id,class_id,teacher_membership_id,
                   subject_program_id,valid_from,status,created_by)
                  VALUES (%s,%s,%s,%s,%s,%s,now(),'active',%s)''',
                  [assignment, school['school'], school['year'], class_id,
                   teacher_member, central['programme'], admin])
                connection.execute('''INSERT INTO institutional_invitations
                  (id,school_id,academic_year_id,class_id,teacher_assignment_id,
                   subject_program_id,recipient_user_id,invited_role,token_digest,
                   issued_by,expires_at,used_at)
                  VALUES (%s,%s,%s,%s,%s,%s,%s,'student',%s,%s,now()+interval '1 day',now())''',
                  [invitation, school['school'], school['year'], class_id, assignment,
                   central['programme'], student, hashlib.sha256(secrets.token_bytes(32)).hexdigest(), admin])
                connection.execute('''INSERT INTO institutional_class_enrollments
                  (id,school_id,academic_year_id,class_id,student_membership_id,
                   student_id,invitation_id,teacher_assignment_id,subject_program_id,created_by)
                  VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
                  [enrollment, school['school'], school['year'], class_id,
                   school['studentMember'], student, invitation, assignment, central['programme'], admin])
                contexts.append({
                    **central, 'schoolLabel': school['label'], 'subjectKey': key,
                    'school': school['school'], 'year': school['year'],
                    'class': class_id, 'assignment': assignment, 'enrollment': enrollment,
                    'schoolId': school['school'], 'academicYearId': school['year'],
                    'studentId': student, 'studentMembershipId': school['studentMember'],
                    'teacherId': teacher['id'], 'teacherMembershipId': teacher_member,
                    'teacherCase': teacher.get('case', 'teacher'),
                    'classId': class_id, 'className': class_name,
                    'assignmentId': assignment, 'enrollmentId': enrollment,
                    'subjectId': central['subject'], 'gradeId': central['grade'],
                    'subjectProgramId': central['programme'],
                    'curriculumReleaseId': central['release'], 'unitId': central['unit'],
                    'skillId': central['skill'],
                })
        assert len(subjects) == 4 and len(contexts) == 8 and len(additional_accounts) == 6
        assert len({c['curriculumReleaseId'] for c in contexts}) == 4
        assert len({c['enrollmentId'] for c in contexts}) == 8
        connection.execute("NOTIFY pgrst,'reload schema'")
    fixture['accounts'].extend(additional_accounts)
    fixture['fourSubjects'], fixture['fourContexts'] = subjects, contexts
    assert len(fixture['accounts']) == 12
    return fixture
