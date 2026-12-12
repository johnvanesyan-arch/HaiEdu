"""Explicit synthetic release-history coverage for an already owned provider.

The added row is a constrained SQL fixture, not a claim that the B learner
answered A content. It copies a real A result's typed values, changing only its
student FK. No service result, algorithm, constraint or trigger is replaced.
"""
from uuid import UUID

from psycopg.types.json import Jsonb


LABEL = 'synthetic_A_release_mastery_only_history'
RELATION = 'public.student_skill_mastery_by_release'
OLD_FOUR = '''SELECT DISTINCT student_id FROM (
 SELECT e.student_id FROM public.institutional_class_enrollments e WHERE e.subject_program_id=%s
 UNION SELECT s.student_id FROM public.learning_sessions s JOIN public.curriculum_releases r
   ON r.id=s.curriculum_release_id WHERE r.subject_program_id=%s
 UNION SELECT w.student_id FROM public.written_work w WHERE w.subject_program_id=%s
 UNION SELECT x.student_id FROM public.teacher_task_delivery_recipients x
   JOIN public.teacher_task_deliveries d ON d.id=x.delivery_id
   JOIN public.curriculum_releases r ON r.id=d.curriculum_release_id WHERE r.subject_program_id=%s
 ) prior WHERE student_id IS NOT NULL ORDER BY student_id'''
CLONE = '''INSERT INTO public.student_skill_mastery_by_release(
 curriculum_release_id,student_id,skill_id,alpha_evidence,beta_evidence,
 mastery_score,evidence_count,status,last_attempt_at,updated_at)
 SELECT curriculum_release_id,%s::uuid,skill_id,alpha_evidence,beta_evidence,
 mastery_score,evidence_count,status,last_attempt_at,updated_at
 FROM public.student_skill_mastery_by_release
 WHERE curriculum_release_id=%s::uuid AND student_id=%s::uuid AND skill_id=%s::uuid'''
ROW = '''SELECT to_jsonb(m) FROM public.student_skill_mastery_by_release m
 WHERE curriculum_release_id=%s::uuid AND student_id=%s::uuid AND skill_id=%s::uuid'''


def _uuid(value):
    return str(UUID(str(value)))


def _population(connection, programme, common):
    prior = {str(row[0]) for row in connection.execute(OLD_FOUR, [programme] * 4)}
    observed = connection.execute('''SELECT private.curriculum_transition_observe(
      private.curriculum_transition_normalize('preview',%s::jsonb))''', [Jsonb(common)]).fetchone()[0]
    return prior, set(observed['historicalStudentIds'])


def _row(connection, release, student, skill):
    found = connection.execute(ROW, [release, student, skill]).fetchone()
    return None if found is None else found[0]


def qualify_history(database, base, stack, admin, first, target, b_context,
                    b_student, b_session, *, helpers):
    """Qualify a release-mastery-only learner outside the old four/observer sets.

    ``b_student`` and ``b_session`` are UUID strings from the real native B
    fixture; ``admin`` is its existing elevated token. ``helpers`` supplies
    core, require, compat, p, a, g, protected, snapshot, originals, ready, call.
    The driver owns provider creation, source freezing and final teardown.

    A typed construction control first rolls back with all constraints checked.
    Then exactly one labelled synthetic row remains in the owned fixture and
    must survive busy refusal and durable A forward/reverse. No cleanup deletes
    that evidence row before the driver tears down its owned provider.
    """
    h = helpers
    student, session = _uuid(b_student), _uuid(b_session)
    programme, release = _uuid(first['programme']), _uuid(first['release'])
    source_student = _uuid(first['studentId'])
    h.require(student == _uuid(b_context['studentId'])
              and _uuid(b_context['programme']) != programme,
              'history_fixture_disjoint_native_B_context_required')
    common = h.core.scope(first, target)
    before_fixture = h.protected(database)
    latest_b_before = h.snapshot(database, student, session)
    with database.connect() as c:
        h.require(c.execute("SELECT role::text,account_status FROM public.profiles WHERE id=%s", [student]).fetchone()
                  == ('student', 'active'), 'history_fixture_normal_B_student_required')
        native = c.execute('''SELECT subject_program_id,curriculum_release_id,assessment_policy_binding_id
          FROM public.learning_sessions WHERE id=%s AND student_id=%s''', [session, student]).fetchone()
        h.require(native is not None and str(native[0]) == _uuid(b_context['programme'])
                  and native[2] is not None, 'history_fixture_real_native_B_session_required')
        prior, observed = _population(c, programme, common)
        h.require(student not in prior and student not in observed,
                  'history_fixture_B_already_in_old_or_observed_A_population')
        template = c.execute('''SELECT m.skill_id FROM public.student_skill_mastery_by_release m
          JOIN public.curriculum_release_skills rs ON rs.curriculum_release_id=m.curriculum_release_id
            AND rs.skill_id=m.skill_id
          WHERE m.curriculum_release_id=%s AND m.student_id=%s AND EXISTS(
            SELECT 1 FROM public.attempts a JOIN public.learning_sessions s ON s.id=a.learning_session_id
            WHERE a.student_id=m.student_id AND a.curriculum_release_id=m.curriculum_release_id
              AND a.skill_id=m.skill_id AND s.assessment_policy_binding_id IS NOT NULL)
          ORDER BY m.skill_id LIMIT 1''', [release, source_student]).fetchone()
        h.require(template is not None, 'history_fixture_real_A_mastery_template_missing')
        skill = str(template[0])
        h.require(_row(c, release, student, skill) is None,
                  'history_fixture_release_mastery_key_already_used')
    a_students = sorted(prior | {source_student})
    original_a = h.originals(database, a_students)

    # Construction is typed SELECT, with real FK/check/coordination guards.
    # Validate it once inside a rollback control before preserving the fixture.
    with database.connect() as c:
        h.g.begin(c)
        try:
            h.require(c.execute(CLONE, [student, release, source_student, skill]).rowcount == 1,
                      'history_fixture_template_clone_not_exact')
            c.execute('SET CONSTRAINTS ALL IMMEDIATE')
            controlled = _row(c, release, student, skill)
            h.require(controlled is not None, 'history_fixture_control_row_missing')
        finally:
            c.execute('ROLLBACK')
    h.require(h.protected(database) == before_fixture,
              'history_fixture_rollback_control_left_application_data')

    with database.connect() as c, c.transaction():
        h.require(c.execute(CLONE, [student, release, source_student, skill]).rowcount == 1,
                  'history_fixture_durable_clone_not_exact')
        c.execute('SET CONSTRAINTS ALL IMMEDIATE')
        synthetic = _row(c, release, student, skill)
        h.require(synthetic == controlled, 'history_fixture_typed_clone_changed_values')
        after_prior, after_observed = _population(c, programme, common)
        h.require(after_prior == prior and after_observed == observed
                  and student not in after_prior and student not in after_observed,
                  'history_fixture_changed_original_population_instead_of_broader_closure')

    latest_b = h.snapshot(database, student, session)
    h.require(set(latest_b) == set(latest_b_before), 'history_fixture_B_snapshot_relations_changed')
    for table, rows in latest_b_before.items():
        if table == RELATION:
            addition = [row for row in latest_b[table]
                        if row.get('curriculum_release_id') == release and row.get('skill_id') == skill]
            h.require(addition == [synthetic] and len(latest_b[table]) == len(rows) + 1,
                      'history_fixture_B_mastery_delta_not_exactly_one_row')
            h.require([row for row in latest_b[table] if row not in addition] == rows,
                      'history_fixture_changed_original_B_mastery')
        else:
            h.require(latest_b[table] == rows, 'history_fixture_changed_other_B_data:' + table)
    h.require(h.originals(database, a_students) == original_a,
              'history_fixture_setup_changed_original_A_results')

    observed_preview, _ = h.ready(base, stack, admin, common)
    payload = h.core.commit_payload(common, observed_preview)
    before_busy = h.protected(database)
    with database.connect() as holder:
        h.g.begin(holder)
        try:
            holder.execute('SELECT private.ct_gate_learner(%s::uuid)', [student])
            held = h.g.registry(holder)
            global_key, _ = h.g.gate_keys(holder, programme)
            h.require(global_key in held['sharedKeys'] and not held['exclusiveKeys'],
                      'history_fixture_holder_not_only_global_shared_plus_learner')
            busy, _ = h.call(base, stack, admin, 'commit', payload, database=database,
                            expected=503, error='curriculum_transition_busy')
            h.require(h.protected(database) == before_busy,
                      'history_fixture_busy_apply_changed_application_rows')
            h.require(h.snapshot(database, student, session) == latest_b,
                      'history_fixture_busy_apply_changed_B_rows')
        finally:
            holder.execute('ROLLBACK')
    h.require(h.protected(database) == before_busy,
              'history_fixture_holder_rollback_changed_application_rows')

    # Reuse the same failed request: busy must not have created a receipt or
    # changed the preview, and release of this one learner key must unblock it.
    forward, _ = h.call(base, stack, admin, 'commit', payload, database=database)
    durable = h.a.durable_receipt(database, forward, payload['expectedStateSha256'])
    reverse = h.a.reverse(database, base, stack, admin, target, first)
    with database.connect() as c:
        h.require(_row(c, release, student, skill) == synthetic,
                  'history_fixture_A_forward_reverse_changed_synthetic_history')
    h.require(h.snapshot(database, student, session) == latest_b,
              'history_fixture_A_forward_reverse_changed_latest_B_snapshot')
    h.require(h.originals(database, a_students) == original_a,
              'history_fixture_A_forward_reverse_changed_original_A_results')
    return {
        'fixtureLabel': LABEL, 'relation': RELATION,
        'construction': 'Typed SELECT clone of a real A answer-produced mastery row; only student FK changes to real B student.',
        'syntheticNotRealALearnerEvidence': True, 'nativeConstraintsAndTriggersEnabled': True,
        'constructionRollbackControlPassed': True, 'oldFourPopulationLearners': len(prior),
        'observedHistoricalLearners': len(observed), 'BAbsentOldFourAndObservationBeforeAndAfter': True,
        'onlySetupApplicationDeltaOneConstrainedReleaseMasteryRow': True,
        'heldOnlyBResourceAndGlobalShared': True, 'busyHttpStatus': 503, 'busyResponse': busy,
        'busyApplicationRowsUnchanged': True, 'sameRequestSucceededAfterLearnerRelease': True,
        'forwardReceipt': forward['receipt'], 'forwardDurable': durable,
        'reverseReceipt': reverse['receipt'], 'syntheticHistoryRowPreserved': True,
        'originalAResultsPreserved': True, 'latestBFullSnapshotPreserved': True,
        'functionalHeldLearnerProbeOnly': True, 'naturalLatencyClaimed': False,
    }
