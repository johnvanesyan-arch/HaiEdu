"""School code-entry fixture; all accounts and curriculum are fictional.

Call seed_roles first. This augmentation adds only two unjoined Auth students
and two expired negative-control codes. The browser must create the target
classes/assignments and redeem its own live codes through unchanged services.
"""
import hashlib
import secrets
import uuid

from fresh_baseline_stack import request


def seed_class_entry(database, fixture):
    assert len(fixture['accounts']) == 6
    for account in fixture['accounts']:
        account['case'] = account['role']
    with database.connect() as connection:
        for school in fixture['schools']:
            teacher = next(a['id'] for a in fixture['accounts']
                           if a['school'] == school['label'] and a['case'] == 'teacher')
            account = {'school': school['label'], 'role': 'student', 'case': 'new_student',
                       'email': secrets.token_hex(12) + '@example.invalid',
                       'password': secrets.token_urlsafe(30)}
            status, user = request(database.stack['auth'], 'POST', '/admin/users', {
                'email': account['email'], 'password': account['password'],
                'email_confirm': True, 'role': 'authenticated',
                'user_metadata': {'display_name': 'Synthetic new student ' + school['label']}
            }, database.stack['serviceToken'])
            assert status == 200, 'local_class_entry_student_creation_failed'
            account['id'] = user['id']
            assert connection.execute('SELECT role::text,account_status FROM profiles WHERE id=%s',
                                      [account['id']]).fetchone() == ('student', 'active')
            for table, column in (('institutional_memberships', 'person_id'),
                                  ('institutional_class_enrollments', 'student_id'),
                                  ('class_memberships', 'student_id')):
                assert connection.execute('SELECT count(*) FROM ' + table + ' WHERE ' + column + '=%s',
                                          [account['id']]).fetchone()[0] == 0
            fixture['accounts'].append(account)
            code = ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(8))
            code_id = str(uuid.uuid4())
            connection.execute('''INSERT INTO institutional_join_codes
              (id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,
               code_digest,issued_by,created_at,expires_at)
              VALUES (%s,%s,%s,%s,%s,%s,%s,%s,now()-interval '2 days',now()-interval '1 day')''',
              [code_id, school['school'], school['year'], school['class'], school['assignment'],
               school['programme'], hashlib.sha256(code.encode()).hexdigest(), teacher])
            school.update(classEntryName='Synthetic entry class ' + school['label'],
                          expiredJoinCode=code, expiredJoinCodeId=code_id)
        connection.execute("NOTIFY pgrst,'reload schema'")


def verify_class_entry(connection, fixture, *, learning=False, mastery=False):
    """Discover browser-created rows independently, without trusting its receipts."""
    assert not mastery or learning, 'class_mastery_requires_learning'
    expected = {'auth.users': 8, 'auth.sessions': 0, 'classes': 4,
                'teacher_assignments': 4, 'institutional_memberships': 8,
                'institutional_class_enrollments': 4, 'institutional_invitations': 4,
                'institutional_join_codes': 6, 'class_memberships': 0,
                'learning_sessions': 0, 'attempts': 0,
                'private.actor_rate_buckets': 0}
    if learning:
        expected.update(institutional_class_enrollments=6, institutional_invitations=6,
                        institutional_join_codes=8, learning_sessions=4, attempts=8)
    if mastery:
        expected.update(learning_sessions=14, attempts=28)
    counts = {table: connection.execute('SELECT count(*) FROM ' + table).fetchone()[0]
              for table in expected}
    assert counts == expected, counts
    for school in fixture['schools']:
        actors = {a['case']: a['id'] for a in fixture['accounts'] if a['school'] == school['label']}
        rows = connection.execute('''SELECT c.id,a.id FROM classes c
          JOIN teacher_assignments a ON a.class_id=c.id AND a.school_id=c.school_id
          AND a.academic_year_id=c.academic_year_id
          WHERE c.school_id=%s AND c.name=%s AND c.teacher_id=%s
          AND c.academic_year_id=%s AND c.subject_id=%s AND c.grade_id=%s AND c.is_active
          AND a.teacher_membership_id=%s AND a.subject_program_id=%s AND a.status='active' ''',
          [school['school'], school['classEntryName'], actors['teacher'], school['year'],
           school['subject'], school['grade'], school['teacherMember'], school['programme']]).fetchall()
        assert len(rows) == 1, 'class_entry_created_scope_mismatch'
        class_id, assignment_id = rows[0]
        enrollments = connection.execute('''SELECT e.class_id,e.teacher_assignment_id,
          e.school_id,e.academic_year_id,e.subject_program_id,m.person_id,m.school_id,
          m.role::text,m.status,e.status,i.recipient_user_id,i.class_id,i.teacher_assignment_id,
          i.subject_program_id,i.used_at,i.issued_by
          FROM institutional_class_enrollments e
          JOIN institutional_memberships m ON m.id=e.student_membership_id
          JOIN institutional_invitations i ON i.id=e.invitation_id
          WHERE e.student_id=%s''', [actors['new_student']]).fetchall()
        assert len(enrollments) == (2 if learning else 1), 'class_entry_unexpected_student_enrollment'
        target = [r for r in enrollments if str(r[0]) == str(class_id)]
        assert len(target) == 1, 'class_entry_target_enrollment_missing'
        row = target[0]
        if learning:
            control = [r for r in enrollments if str(r[0]) == school['class']]
            assert len(control) == 1, 'class_learning_control_enrollment_missing'
            other = control[0]
            assert tuple(str(v) for v in other[:7]) == (
                school['class'], school['assignment'], school['school'], school['year'],
                school['programme'], actors['new_student'], school['school'])
            assert other[7:10] == ('student', 'active', 'active')
            assert tuple(str(v) for v in other[10:14]) == (
                actors['new_student'], school['class'], school['assignment'], school['programme'])
            assert other[14] is not None and str(other[15]) == actors['teacher']
        assert tuple(str(value) for value in row[:7]) == (
            str(class_id), str(assignment_id), school['school'], school['year'],
            school['programme'], actors['new_student'], school['school'])
        assert row[7:10] == ('student', 'active', 'active')
        assert tuple(str(value) for value in row[10:14]) == (
            actors['new_student'], str(class_id), str(assignment_id), school['programme'])
        assert row[14] is not None and str(row[15]) == actors['teacher']
        original = connection.execute('''SELECT student_id FROM institutional_class_enrollments
          WHERE id=%s AND class_id=%s AND teacher_assignment_id=%s AND school_id=%s
          AND academic_year_id=%s AND subject_program_id=%s AND status='active' ''',
          [school['enrollment'], school['class'], school['assignment'], school['school'],
           school['year'], school['programme']]).fetchall()
        assert [(str(r[0]),) for r in original] == [(actors['student'],)]
        codes = connection.execute('''SELECT id,class_id,teacher_assignment_id,subject_program_id,
          issued_by,used_by,used_at,revoked_at,expires_at<=now() AS expired
          FROM institutional_join_codes WHERE school_id=%s AND academic_year_id=%s''',
          [school['school'], school['year']]).fetchall()
        assert len(codes) == (4 if learning else 3)
        expired = [r for r in codes if str(r[0]) == school['expiredJoinCodeId']]
        consumed = [r for r in codes if r[6] is not None]
        revoked = [r for r in codes if r[7] is not None]
        assert len(expired) == len(revoked) == 1
        assert len(consumed) == (2 if learning else 1)
        if learning:
            control_codes = [r for r in consumed if str(r[1]) == school['class']]
            assert len(control_codes) == 1
            control_code = control_codes[0]
            assert tuple(str(v) for v in control_code[1:6]) == (
                school['class'], school['assignment'], school['programme'],
                actors['teacher'], actors['new_student'])
            assert control_code[7] is None and not control_code[8]
            consumed = [r for r in consumed if str(r[1]) == str(class_id)]
            assert len(consumed) == 1
        assert expired[0][5:9] == (None, None, None, True)
        assert tuple(str(v) for v in expired[0][1:5]) == (
            school['class'], school['assignment'], school['programme'], actors['teacher'])
        for code in consumed + revoked:
            assert tuple(str(v) for v in code[1:5]) == (
                str(class_id), str(assignment_id), school['programme'], actors['teacher'])
        assert str(consumed[0][5]) == actors['new_student'] and consumed[0][7] is None
        assert revoked[0][5] is None and revoked[0][6] is None
    return {'classEntryDatabaseCounts': counts, 'actualSignedInAccounts': 6,
            'newSchoolClassEnrollmentsVerified': 2, 'exactSchoolYearProgrammeBindingsVerified': True,
            'consumedRevokedExpiredCodeStatesVerified': True,
            'existingStudentEnrollmentsPreserved': True, 'legacyMembershipsCreated': 0,
            'learningWritesCreated': 28 if mastery else 8 if learning else 0}
