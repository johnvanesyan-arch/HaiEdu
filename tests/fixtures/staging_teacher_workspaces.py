"""Synthetic text-only correction journey; no submissions/reviews are seeded."""
import hashlib
import secrets
import uuid
from fresh_baseline_stack import request
from staging_pilot import seed_writing


def seed_teacher_workspaces(database, fixture):
    for account in fixture['accounts']:
        account['case'] = account['role']
    with database.connect() as connection:
        reviewer = str(uuid.uuid4())
        # Same legitimate non-login fixture reviewer as the pilot journey.
        connection.execute('INSERT INTO auth.users(id) VALUES (%s)', [reviewer])
        connection.execute('DELETE FROM profiles WHERE id=%s', [reviewer])
        connection.execute("INSERT INTO profiles(id,role,display_name) VALUES (%s,'content_admin','Synthetic non-login reviewer')", [reviewer])
        for school in fixture['schools']:
            school['reviewer'] = reviewer
            seed_writing(connection, school)
            # A real unselected classmate proves that class access does not grant
            # access to a selected-recipient task, its answer or teacher notes.
            admin = next(a['id'] for a in fixture['accounts']
                         if a['school'] == school['label'] and a['role'] == 'school_admin')
            peer = {'school': school['label'], 'role': 'student', 'case': 'peer',
                    'email': secrets.token_hex(12) + '@example.invalid',
                    'password': secrets.token_urlsafe(30)}
            status, user = request(database.stack['auth'], 'POST', '/admin/users', {
                'email': peer['email'], 'password': peer['password'], 'email_confirm': True,
                'role': 'authenticated', 'user_metadata': {'display_name': 'Synthetic unselected classmate'}},
                database.stack['serviceToken'])
            assert status == 200, 'local_teacher_workspace_peer_creation_failed'
            member, invitation, enrollment = [str(uuid.uuid4()) for _ in range(3)]
            peer.update(id=user['id'], enrollment=enrollment)
            connection.execute("INSERT INTO institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by) VALUES (%s,%s,%s,'student',now()-interval '1 day','active',%s)",
                               [member, school['school'], peer['id'], admin])
            connection.execute("INSERT INTO institutional_invitations(id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at) VALUES (%s,%s,%s,%s,%s,%s,%s,'student',%s,%s,now()+interval '1 day',now())",
                               [invitation, school['school'], school['year'], school['class'], school['assignment'], school['programme'], peer['id'], hashlib.sha256(secrets.token_bytes(32)).hexdigest(), admin])
            connection.execute('INSERT INTO institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,student_id,invitation_id,teacher_assignment_id,subject_program_id,created_by) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',
                               [enrollment, school['school'], school['year'], school['class'], member, peer['id'], invitation, school['assignment'], school['programme'], admin])
            school['unselectedEnrollment'] = enrollment
            fixture['accounts'].append(peer)
        connection.execute("NOTIFY pgrst,'reload schema'")


def verify_teacher_workspaces(connection, fixture):
    expected = {'auth.sessions': 0, 'teacher_task_drafts': 2,
                'teacher_task_deliveries': 2, 'teacher_task_delivery_recipients': 2,
                'teacher_task_student_work': 2, 'teacher_task_submissions': 4,
                'teacher_task_review_drafts': 4, 'teacher_task_reviews': 4,
                'teacher_task_work_events': 8, 'writing_assignments': 2,
                'written_work': 2, 'written_submissions': 2, 'written_reviews': 2,
                'learning_sessions': 0, 'attempts': 0, 'private.actor_rate_buckets': 0}
    counts = {table: connection.execute('SELECT count(*) FROM ' + table).fetchone()[0]
              for table in expected}
    assert counts == expected, counts
    for school in fixture['schools']:
        actors = {a['case']: a['id'] for a in fixture['accounts'] if a['school'] == school['label']}
        deliveries = connection.execute('''SELECT id,recipient_count FROM teacher_task_deliveries
          WHERE teacher_assignment_id=%s AND curriculum_release_id=%s AND unit_id=%s''',
          [school['assignment'], school['release'], school['unit']]).fetchall()
        assert len(deliveries) == 1 and deliveries[0][1] == 1
        delivery = deliveries[0][0]
        recipients = connection.execute('SELECT student_id,enrollment_id FROM teacher_task_delivery_recipients WHERE delivery_id=%s', [delivery]).fetchall()
        assert [(str(student), str(enrollment)) for student, enrollment in recipients] == [(actors['student'], school['enrollment'])]
        work = connection.execute('SELECT student_id,state,content FROM teacher_task_student_work WHERE delivery_id=%s AND enrollment_id=%s', [delivery, school['enrollment']]).fetchone()
        assert str(work[0]) == actors['student'] and work[1] == 'reviewed'
        submissions = connection.execute('''SELECT s.id,s.content,r.review,r.teacher_id,r.version
          FROM teacher_task_submissions s JOIN teacher_task_reviews r ON r.submission_id=s.id
          WHERE s.delivery_id=%s AND s.enrollment_id=%s AND s.student_id=%s
          ORDER BY s.submitted_at,s.id''', [delivery, school['enrollment'], actors['student']]).fetchall()
        assert len(submissions) == 2 and submissions[0][0] != submissions[1][0]
        assert [row[2]['decision'] for row in submissions] == ['returned', 'reviewed']
        assert all(str(row[3]) == actors['teacher'] and row[4] == 1 for row in submissions)
        assert submissions[0][1]['text'] == 'Synthetic ' + school['label'] + ' response about the fictional reading corner.'
        assert submissions[1][1] == work[2]
        assert submissions[1][1]['text'] == 'Synthetic ' + school['label'] + ' revised answer with evidence from the fictional reading corner.'
        events = connection.execute('''SELECT e.event FROM teacher_task_work_events e
          JOIN teacher_task_submissions s ON s.id=e.submission_id WHERE s.delivery_id=%s
          ORDER BY e.created_at,e.id''', [delivery]).fetchall()
        assert events == [('submitted',), ('returned',), ('submitted',), ('reviewed',)]
        assert connection.execute('SELECT count(*) FROM teacher_task_submissions WHERE student_id=%s', [actors['peer']]).fetchone()[0] == 0
    return {'teacherWorkspaceDatabaseCounts': counts, 'nonLoginSyntheticReviewers': 1,
            'actualSignedInAccounts': 6, 'storageHttpAcceptanceClaimed': False,
            'customCorrectionLoopsVerified': 2, 'immutableSubmissionHistoryVerified': True,
            'selectedRecipientBindingsVerified': True}
