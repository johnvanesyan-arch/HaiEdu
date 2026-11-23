"""Independent evidence for joined learners' synthetic Mastery/Review lifecycle.

No learning or enrollment history is seeded. The browser creates both target
and same-release control enrollments through unchanged local services.
"""
from staging_class_entry import verify_class_entry
from staging_class_learning import seed_class_learning
from staging_mastery import verify_mastery


def seed_class_mastery(database, fixture):
    seed_class_learning(database, fixture)


def verify_class_mastery(connection, fixture):
    proof = verify_class_entry(connection, fixture, learning=True, mastery=True)
    scoped_schools, scoped_accounts, verified_sessions = [], [], set()
    for school in fixture['schools']:
        student = next(a for a in fixture['accounts']
                       if a['school'] == school['label'] and a['case'] == 'new_student')
        scoped_accounts.append(student)
        scopes = connection.execute('''SELECT e.id,e.class_id,e.teacher_assignment_id
          FROM institutional_class_enrollments e JOIN classes c ON c.id=e.class_id
          WHERE e.student_id=%s AND e.school_id=%s AND e.academic_year_id=%s
          AND e.subject_program_id=%s AND e.status='active' AND c.is_active
          AND (c.name=%s OR c.id=%s)''',
          [student['id'], school['school'], school['year'], school['programme'],
           school['classEntryName'], school['class']]).fetchall()
        target = [r for r in scopes if str(r[1]) != school['class']]
        control = [r for r in scopes if str(r[1]) == school['class']]
        assert len(target) == len(control) == 1, 'class_mastery_scope_mismatch'
        enrollment, class_id, assignment = target[0]
        assert str(control[0][2]) == school['assignment']
        assert connection.execute('''SELECT count(*) FROM learning_sessions
          WHERE institutional_class_enrollment_id=%s''', [control[0][0]]).fetchone()[0] == 0
        mastery = connection.execute('''SELECT curriculum_release_id,skill_id,evidence_count
          FROM student_skill_mastery_by_release WHERE student_id=%s''', [student['id']]).fetchall()
        assert [(str(r[0]), str(r[1]), r[2]) for r in mastery] == [
            (school['release'], school['skill'], 12 if school['label'] == 'A' else 16)]
        for table, mode in (('mastery_check_attempts', 'mastery_check'),
                            ('chapter_review_sessions', 'chapter_review')):
            linked = connection.execute('''SELECT count(*) FROM ''' + table + ''' r
              JOIN learning_sessions s ON s.id=r.learning_session_id
              JOIN chapter_mastery_states st ON st.id=r.chapter_mastery_state_id
              WHERE s.student_id=%s AND s.institutional_class_enrollment_id=%s
              AND st.student_id=s.student_id AND st.curriculum_release_id=s.curriculum_release_id
              AND st.unit_code=s.unit_code AND st.academic_mastery_policy_id=s.academic_mastery_policy_id
              AND r.academic_mastery_policy_id=s.academic_mastery_policy_id
              AND s.mode=%s AND r.status='completed' ''',
              [student['id'], enrollment, mode]).fetchone()[0]
            assert linked == (2 if school['label'] == 'A' else 3)
        scoped_schools.append({**school, 'enrollment': str(enrollment)})
        sessions = connection.execute('''SELECT s.id,s.mode,s.planned_item_count,
          s.answered_count,s.status,s.completed_at IS NOT NULL,
          s.source_auth_session_id IS NOT NULL,
          b.curriculum_release_id=s.curriculum_release_id AND b.unit_id=s.governed_unit_id
          AND b.subject_program_id=%s AND b.learning_model_configuration_id=s.learning_model_configuration_id
          AND b.academic_mastery_policy_id=s.academic_mastery_policy_id
          AND b.assessment_blueprint_id=s.assessment_blueprint_id,
          rb.learning_model_configuration_id=s.learning_model_configuration_id
          AND rb.runtime_build_id=s.runtime_build_id, build.source_commit=%s,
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
          AND s.academic_year_id=%s AND s.subject_program_id=%s''',
          [school['programme'], fixture['sourceCommit'], student['id'], school['school'],
           enrollment, school['release'], school['unit'], class_id, assignment,
           school['year'], school['programme']]).fetchall()
        assert len(sessions) == (6 if school['label'] == 'A' else 8)
        for row in sessions:
            assert row[2:] == (2, 2, 'completed', True, True, True, True, True, True)
            session_id = row[0]
            verified_sessions.add(str(session_id))
            items = connection.execute('''SELECT li.ordinal,
              a.student_id=%s AND a.curriculum_release_id=%s AND a.skill_id=%s,
              a.learning_session_id=li.session_id AND a.item_id=li.item_id,
              li.correct=a.correct AND li.answered_at IS NOT NULL,
              bi.item_version_snapshot=v.version_no,
              x.student_id=a.student_id AND x.item_id=a.item_id
              AND x.session_id=li.session_id AND x.attempt_id=a.id
              AND x.curriculum_release_id=s.curriculum_release_id
              AND x.assessment_blueprint_id=s.assessment_blueprint_id
              AND x.correct=a.correct AND x.answered_at IS NOT NULL
              FROM learning_session_items li
              JOIN attempts a ON a.id=li.attempt_id AND a.learning_session_item_id=li.id
              JOIN learning_sessions s ON s.id=li.session_id
              JOIN assessment_blueprint_items bi ON bi.assessment_blueprint_id=s.assessment_blueprint_id
                AND bi.item_id=li.item_id
              JOIN item_versions v ON v.item_id=li.item_id AND v.version_no=bi.item_version_snapshot
              JOIN student_item_exposure_events x ON x.session_item_id=li.id
              WHERE li.session_id=%s ORDER BY li.ordinal''',
              [student['id'], school['release'], school['skill'], session_id]).fetchall()
            assert items == [(1, True, True, True, True, True),
                             (2, True, True, True, True, True)]
    # Reuse the qualified independent lifecycle/form/review assertions using only
    # discovered new learner scopes. Neither the original fixture nor receipts
    # are modified, and seeded students cannot be selected by role accidentally.
    proof.update(verify_mastery(connection, {**fixture, 'accounts': scoped_accounts,
                                             'schools': scoped_schools}))
    assert {str(r[0]) for r in connection.execute('SELECT id FROM learning_sessions')} == verified_sessions
    for table, count in (('learning_session_items', 28), ('student_item_exposure_events', 28),
                         ('student_skill_mastery_by_release', 2)):
        assert connection.execute('SELECT count(*) FROM ' + table).fetchone()[0] == count, table
    proof.update(learningSessionsCreated=14, assessmentAttemptsCreated=28,
                 joinedMasteryReviewBindingsVerified=True,
                 sameReleaseControlEnrollmentsVerified=2, controlEnrollmentLearningWrites=0,
                 independentRuntimePolicyItemVersionsAndExposureVerified=True,
                 baselineFixtureStudentsLearningWrites=0)
    return proof
