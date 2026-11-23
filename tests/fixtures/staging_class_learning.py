"""Synthetic governed learning after native class joining; owned local stack only.

The caller seeds roles with mastery=True. No enrollment or learner history is
created here: both target and same-release control joins belong to the browser.
"""
from staging_class_entry import seed_class_entry, verify_class_entry


def seed_class_learning(database, fixture):
    assert all(s.get('skill') and len(s.get('masteryForms', [])) == 4
               for s in fixture['schools']), 'class_learning_runtime_fixture_required'
    seed_class_entry(database, fixture)


def verify_class_learning(connection, fixture):
    """Discover enrollments and evidence independently of browser receipts."""
    proof = verify_class_entry(connection, fixture, learning=True)
    expected = {'learning_session_items': 8, 'student_skill_mastery_by_release': 2,
                'mastery_check_attempts': 0, 'chapter_review_sessions': 0,
                'chapter_review_requirements': 0, 'storage.objects': 0,
                'teacher_task_submissions': 0}
    for table, count in expected.items():
        assert connection.execute('SELECT count(*) FROM ' + table).fetchone()[0] == count, table
    verified_sessions = set()
    for school in fixture['schools']:
        student = next(a['id'] for a in fixture['accounts']
                       if a['school'] == school['label'] and a['case'] == 'new_student')
        # Discover the created target and the original-class control separately.
        scopes = connection.execute('''SELECT e.id,e.class_id,e.teacher_assignment_id
          FROM institutional_class_enrollments e JOIN classes c ON c.id=e.class_id
          WHERE e.student_id=%s AND e.school_id=%s AND e.academic_year_id=%s
          AND e.subject_program_id=%s AND e.status='active' AND c.is_active
          AND (c.name=%s OR c.id=%s)''',
          [student, school['school'], school['year'], school['programme'],
           school['classEntryName'], school['class']]).fetchall()
        target = [r for r in scopes if str(r[1]) != school['class']]
        control = [r for r in scopes if str(r[1]) == school['class']]
        assert len(target) == len(control) == 1
        enrollment = target[0][0]
        assert str(control[0][2]) == school['assignment']
        assert connection.execute('''SELECT count(*) FROM learning_sessions
          WHERE institutional_class_enrollment_id=%s''', [control[0][0]]).fetchone()[0] == 0
        sessions = connection.execute('''SELECT s.id,s.mode,s.planned_item_count,
          s.answered_count,s.correct_count,s.status,s.completed_at IS NOT NULL,
          s.source_auth_session_id IS NOT NULL,
          b.curriculum_release_id=s.curriculum_release_id AND b.unit_id=s.governed_unit_id
          AND b.subject_program_id=%s AND b.learning_model_configuration_id=s.learning_model_configuration_id
          AND b.academic_mastery_policy_id=s.academic_mastery_policy_id
          AND b.assessment_blueprint_id=s.assessment_blueprint_id,
          rb.learning_model_configuration_id=s.learning_model_configuration_id
          AND rb.runtime_build_id=s.runtime_build_id,
          build.source_commit=%s,
          b.policy_snapshot->>'mode'=s.mode
          FROM learning_sessions s
          JOIN assessment_policy_bindings b ON b.id=s.assessment_policy_binding_id
          JOIN curriculum_release_units u ON u.curriculum_release_id=s.curriculum_release_id
            AND u.unit_id=s.governed_unit_id
          JOIN learning_model_runtime_bindings rb ON rb.curriculum_release_id=s.curriculum_release_id
            AND rb.unit_code=u.unit_code_snapshot AND rb.status='active'
          JOIN runtime_builds build ON build.id=s.runtime_build_id
          WHERE s.student_id=%s AND s.school_id=%s
          AND s.institutional_class_enrollment_id=%s AND s.curriculum_release_id=%s
          AND s.governed_unit_id=%s AND s.academic_context_status='exact'
          AND s.class_id=%s AND s.teacher_assignment_id=%s
          AND s.academic_year_id=%s AND s.subject_program_id=%s ORDER BY s.mode''',
          [school['programme'], fixture['sourceCommit'], student, school['school'],
           enrollment, school['release'], school['unit'], target[0][1], target[0][2],
           school['year'], school['programme']]).fetchall()
        assert len(sessions) == 2
        assert [r[1] for r in sessions] == ['diagnostic', 'practice']
        for row in sessions:
            assert row[2:] == (2, 2, 2, 'completed', True, True, True, True, True, True)
            session_id = row[0]
            verified_sessions.add(str(session_id))
            items = connection.execute('''SELECT li.ordinal,li.correct,li.answered_at IS NOT NULL,
              a.correct,a.student_id=%s AND a.curriculum_release_id=%s AND a.skill_id=%s,
              a.learning_session_id=li.session_id AND a.item_id=li.item_id,
              bi.item_version_snapshot=v.version_no
              FROM learning_session_items li
              JOIN attempts a ON a.id=li.attempt_id AND a.learning_session_item_id=li.id
              JOIN learning_sessions s ON s.id=li.session_id
              JOIN assessment_blueprint_items bi ON bi.assessment_blueprint_id=s.assessment_blueprint_id
                AND bi.item_id=li.item_id
              JOIN item_versions v ON v.item_id=li.item_id AND v.version_no=bi.item_version_snapshot
              WHERE li.session_id=%s ORDER BY li.ordinal''',
              [student, school['release'], school['skill'], session_id]).fetchall()
            assert items == [(1, True, True, True, True, True, True),
                             (2, True, True, True, True, True, True)]
        assert connection.execute('''SELECT count(*),count(DISTINCT learning_session_item_id)
          FROM attempts WHERE student_id=%s AND curriculum_release_id=%s''',
          [student, school['release']]).fetchone() == (4, 4)
        mastery = connection.execute('''SELECT curriculum_release_id,skill_id,evidence_count
          FROM student_skill_mastery_by_release WHERE student_id=%s''', [student]).fetchall()
        assert [(str(r[0]), str(r[1]), r[2]) for r in mastery] == [
            (school['release'], school['skill'], 4)]
    # Exact global coverage rules out extra sessions/answers for any actor/scope.
    assert {str(r[0]) for r in connection.execute('SELECT id FROM learning_sessions')} == verified_sessions
    assert connection.execute('SELECT count(DISTINCT learning_session_item_id) FROM attempts').fetchone()[0] == 8
    proof.update(classLearningDatabaseCounts=expected, learningSessionsCreated=4,
                 assessmentAttemptsCreated=8, freshLearnerProgressBindingsVerified=True,
                 sameReleaseControlEnrollmentsVerified=2, controlEnrollmentLearningWrites=0,
                 independentRuntimePolicyAndItemVersionsVerified=True)
    return proof
