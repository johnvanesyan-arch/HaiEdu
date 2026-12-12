-- LOCAL CANDIDATE read-only helper source. Optimistic preview calls this without
-- the commit fence; its exact returned observation is bound into the freshness
-- token and recomputed under the global fence before any commit writes. Separate
-- queries can observe different READ COMMITTED snapshots, so preview alone never
-- authorizes execution. No learning, roster or approval row is changed here.

-- Unit/release scope is recognized only from saved identity or the actual
-- source/target snapshot codes. Missing legacy release/blueprint provenance is
-- retained conservatively; it is never assigned a convenient enrollment.
CREATE OR REPLACE FUNCTION private.curriculum_transition_session_in_scope(p_operation jsonb,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT coalesce((obs_scope_session.curriculum_release_id IN
     ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid))
   OR ((obs_scope_session.subject_program_id=(p_operation->>'subjectProgramId')::uuid
       OR obs_scope_release.subject_program_id=(p_operation->>'subjectProgramId')::uuid)
     AND (coalesce(obs_scope_session.governed_unit_id,obs_scope_blueprint.unit_id,
       (SELECT obs_scope_ru.unit_id FROM public.curriculum_release_units obs_scope_ru
        WHERE obs_scope_ru.curriculum_release_id=obs_scope_session.curriculum_release_id
          AND obs_scope_ru.unit_code_snapshot=obs_scope_session.unit_code ORDER BY obs_scope_ru.unit_id LIMIT 1)) IS NULL
       OR p_operation->'unitIds' ? coalesce(obs_scope_session.governed_unit_id,obs_scope_blueprint.unit_id,
         (SELECT obs_scope_ru.unit_id FROM public.curriculum_release_units obs_scope_ru
          WHERE obs_scope_ru.curriculum_release_id=obs_scope_session.curriculum_release_id
            AND obs_scope_ru.unit_code_snapshot=obs_scope_session.unit_code ORDER BY obs_scope_ru.unit_id LIMIT 1))::text))
   OR (obs_scope_session.assessment_policy_binding_id IS NULL
     AND (obs_scope_session.curriculum_release_id IS NULL OR obs_scope_release.id IS NULL
       OR obs_scope_release.subject_program_id=(p_operation->>'subjectProgramId')::uuid)
     AND EXISTS(SELECT 1 FROM public.curriculum_release_units obs_scope_code
       WHERE obs_scope_code.curriculum_release_id IN ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
         AND p_operation->'unitIds' ? obs_scope_code.unit_id::text
         AND obs_scope_code.unit_code_snapshot=obs_scope_session.unit_code)),false)
 FROM public.learning_sessions obs_scope_session
 LEFT JOIN public.curriculum_releases obs_scope_release ON obs_scope_release.id=obs_scope_session.curriculum_release_id
 LEFT JOIN public.assessment_blueprints obs_scope_blueprint ON obs_scope_blueprint.id=obs_scope_session.assessment_blueprint_id
 WHERE obs_scope_session.id=p_session;
$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_attempt_in_scope(p_operation jsonb,p_attempt uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT coalesce(obs_attempt.curriculum_release_id IN ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
   OR ((obs_attempt_release.subject_program_id=(p_operation->>'subjectProgramId')::uuid
         OR obs_blueprint_release.subject_program_id=(p_operation->>'subjectProgramId')::uuid)
     AND (obs_attempt_blueprint.unit_id IS NULL OR p_operation->'unitIds' ? obs_attempt_blueprint.unit_id::text))
   OR EXISTS(SELECT 1 FROM public.assessment_blueprint_items obs_attempt_member
     JOIN public.assessment_blueprints obs_known_blueprint ON obs_known_blueprint.id=obs_attempt_member.assessment_blueprint_id
     WHERE obs_attempt_member.item_id=obs_attempt.item_id AND obs_known_blueprint.curriculum_release_id IN
       ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
       AND p_operation->'unitIds' ? obs_known_blueprint.unit_id::text),false)
 FROM public.attempts obs_attempt
 LEFT JOIN public.curriculum_releases obs_attempt_release ON obs_attempt_release.id=obs_attempt.curriculum_release_id
 LEFT JOIN public.assessment_blueprints obs_attempt_blueprint ON obs_attempt_blueprint.id=obs_attempt.assessment_blueprint_id
 LEFT JOIN public.curriculum_releases obs_blueprint_release ON obs_blueprint_release.id=obs_attempt_blueprint.curriculum_release_id
 WHERE obs_attempt.id=p_attempt;
$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_source_valid(
 p_student uuid,p_enrollment uuid,p_unit uuid,p_target uuid,p_version uuid,p_session uuid,p_fingerprint text)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE obs_version private.baseline_compatibility_versions%rowtype;
 obs_session public.learning_sessions%rowtype; obs_enrollment public.institutional_class_enrollments%rowtype;
 obs_target public.curriculum_releases%rowtype;
BEGIN
 SELECT * INTO obs_version FROM private.baseline_compatibility_versions WHERE id=p_version;
 SELECT * INTO obs_session FROM public.learning_sessions WHERE id=p_session;
 SELECT * INTO obs_enrollment FROM public.institutional_class_enrollments WHERE id=p_enrollment;
 SELECT * INTO obs_target FROM public.curriculum_releases WHERE id=p_target;
 IF obs_version.id IS NULL OR obs_session.id IS NULL OR obs_enrollment.id IS NULL OR obs_target.id IS NULL
   OR obs_version.status<>'accepted' OR obs_version.fingerprint IS DISTINCT FROM p_fingerprint
   OR obs_version.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
   OR obs_version.qualification->>'fingerprint' IS DISTINCT FROM obs_version.fingerprint
   OR obs_version.target_release_id<>p_target OR obs_version.unit_id<>p_unit
   OR obs_version.source_release_id IS DISTINCT FROM obs_target.predecessor_release_id
   OR obs_enrollment.student_id<>p_student OR obs_enrollment.subject_program_id<>obs_target.subject_program_id
   OR (obs_session.student_id,obs_session.institutional_class_enrollment_id,obs_session.school_id,
       obs_session.subject_program_id,obs_session.governed_unit_id)
      IS DISTINCT FROM (p_student,p_enrollment,obs_enrollment.school_id,obs_enrollment.subject_program_id,p_unit)
   OR obs_session.curriculum_release_id<>obs_version.source_release_id
   OR obs_session.mode<>'diagnostic' OR obs_session.status<>'completed' OR obs_session.assessment_policy_binding_id IS NULL
   OR NOT(obs_version.definition->'sourceBlueprintIds' ? obs_session.assessment_blueprint_id::text)
 THEN RETURN false; END IF;
 PERFORM private.validate_baseline_compatibility(obs_version.id);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(obs_version.definition->'skillMappings') obs_skill
   WHERE NOT EXISTS(SELECT 1 FROM public.learning_session_items obs_item
       WHERE obs_item.session_id=obs_session.id AND obs_item.skill_id=(obs_skill->>'sourceSkillId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.assessment_policy_bindings obs_binding
       WHERE obs_binding.id=obs_session.assessment_policy_binding_id AND obs_binding.skill_scope_snapshot ? (obs_skill->>'sourceSkillId')))
 THEN RETURN false; END IF;
 RETURN true;
EXCEPTION WHEN raise_exception OR invalid_text_representation OR no_data_found THEN
 RETURN false;
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_observe(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' AS $function$
DECLARE obs_programme uuid:=(p_operation->>'subjectProgramId')::uuid;
 obs_from uuid:=(p_operation->>'fromReleaseId')::uuid; obs_to uuid:=(p_operation->>'toReleaseId')::uuid;
 obs_source public.curriculum_releases%rowtype; obs_target public.curriculum_releases%rowtype;
 obs_units uuid[]; obs_before_units uuid[]; obs_after_units uuid[];
 obs_reasons text[]:=ARRAY[]::text[]; obs_required_gates text[];
 obs_contexts jsonb:='[]'; obs_history jsonb:='[]'; obs_used_plans jsonb:='[]';
 obs_context record; obs_plan jsonb; obs_native uuid; obs_mapping private.baseline_compatibility_mappings%rowtype;
 obs_existing_version private.baseline_compatibility_versions%rowtype; obs_baseline uuid; obs_mapping_id uuid;
 obs_historical boolean; obs_resolved boolean; obs_mapping_present boolean; obs_null_owner boolean;
 obs_unfinished bigint:=0; obs_n bigint; obs_plan_n integer:=0;
 obs_scoped_sessions uuid[]; obs_scoped_orphans uuid[];
BEGIN
 -- Cache exact populations once using conservative materialized candidates.
 -- The unchanged scalar predicates retain all legacy and ambiguous cases.
 -- Preview stays advisory; commit uses its unchanged global preservation fence.
 WITH obs_candidates AS MATERIALIZED (
   SELECT obs_s.id FROM public.learning_sessions obs_s
   WHERE obs_s.curriculum_release_id IN ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
   UNION SELECT obs_s.id FROM public.learning_sessions obs_s
   WHERE obs_s.subject_program_id=(p_operation->>'subjectProgramId')::uuid
   UNION SELECT obs_s.id FROM public.learning_sessions obs_s
   JOIN public.curriculum_releases obs_r ON obs_r.id=obs_s.curriculum_release_id
   WHERE obs_r.subject_program_id=(p_operation->>'subjectProgramId')::uuid
   UNION SELECT obs_s.id FROM public.learning_sessions obs_s
   WHERE obs_s.assessment_policy_binding_id IS NULL
     AND EXISTS(SELECT 1 FROM public.curriculum_release_units obs_ru
       WHERE obs_ru.curriculum_release_id IN ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
         AND p_operation->'unitIds' ? obs_ru.unit_id::text
         AND obs_ru.unit_code_snapshot=obs_s.unit_code))
 SELECT coalesce(array_agg(obs_candidate.id ORDER BY obs_candidate.id),ARRAY[]::uuid[])
 INTO obs_scoped_sessions
 FROM obs_candidates obs_candidate
 WHERE private.curriculum_transition_session_in_scope(p_operation,obs_candidate.id);
 WITH obs_candidates AS MATERIALIZED (
   SELECT obs_a.id FROM public.attempts obs_a
   WHERE obs_a.curriculum_release_id IN ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
   UNION SELECT obs_a.id FROM public.attempts obs_a
   JOIN public.curriculum_releases obs_r ON obs_r.id=obs_a.curriculum_release_id
   WHERE obs_r.subject_program_id=(p_operation->>'subjectProgramId')::uuid
   UNION SELECT obs_a.id FROM public.attempts obs_a
   JOIN public.assessment_blueprints obs_bp ON obs_bp.id=obs_a.assessment_blueprint_id
   JOIN public.curriculum_releases obs_r ON obs_r.id=obs_bp.curriculum_release_id
   WHERE obs_r.subject_program_id=(p_operation->>'subjectProgramId')::uuid
   UNION SELECT obs_a.id FROM public.attempts obs_a
   JOIN public.assessment_blueprint_items obs_bi ON obs_bi.item_id=obs_a.item_id
   JOIN public.assessment_blueprints obs_bp ON obs_bp.id=obs_bi.assessment_blueprint_id
   WHERE obs_bp.curriculum_release_id IN ((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid)
     AND p_operation->'unitIds' ? obs_bp.unit_id::text),
 obs_orphans AS MATERIALIZED (
   SELECT obs_candidate.id FROM obs_candidates obs_candidate
   JOIN public.attempts obs_a ON obs_a.id=obs_candidate.id
   WHERE obs_a.learning_session_id IS NULL
     OR NOT EXISTS(SELECT 1 FROM public.learning_sessions obs_parent WHERE obs_parent.id=obs_a.learning_session_id))
 SELECT coalesce(array_agg(obs_orphan.id ORDER BY obs_orphan.id),ARRAY[]::uuid[])
 INTO obs_scoped_orphans
 FROM obs_orphans obs_orphan
 WHERE private.curriculum_transition_attempt_in_scope(p_operation,obs_orphan.id);

 SELECT array_agg(obs_u::uuid ORDER BY obs_u::uuid) INTO obs_units
 FROM jsonb_array_elements_text(p_operation->'unitIds') obs_u;
 SELECT * INTO obs_source FROM public.curriculum_releases WHERE id=obs_from;
 SELECT * INTO obs_target FROM public.curriculum_releases WHERE id=obs_to;
 IF obs_source.id IS NULL OR obs_target.id IS NULL OR obs_from=obs_to
   OR obs_source.subject_program_id<>obs_programme OR obs_target.subject_program_id<>obs_programme
 THEN obs_reasons:=array_append(obs_reasons,'release_scope_invalid'); END IF;
 SELECT array_agg(obs_ru.unit_id ORDER BY obs_ru.unit_id) INTO obs_before_units
 FROM public.curriculum_release_units obs_ru WHERE obs_ru.curriculum_release_id=obs_from;
 SELECT array_agg(obs_ru.unit_id ORDER BY obs_ru.unit_id) INTO obs_after_units
 FROM public.curriculum_release_units obs_ru WHERE obs_ru.curriculum_release_id=obs_to;
 IF obs_before_units IS DISTINCT FROM obs_units OR obs_after_units IS DISTINCT FROM obs_units OR obs_units IS NULL
 THEN obs_reasons:=array_append(obs_reasons,'whole_release_unit_scope_required'); END IF;
 IF obs_source.status NOT IN ('pilot','production') OR obs_target.status NOT IN ('draft','retired')
   OR obs_source.id IS NULL OR obs_target.id IS NULL
 THEN obs_reasons:=array_append(obs_reasons,'release_status_invalid'); END IF;
 IF obs_target.status='retired' AND obs_target.activated_at IS NULL
 THEN obs_reasons:=array_append(obs_reasons,'incomplete_activation_metadata'); END IF;
 IF obs_target.status='draft' AND (obs_target.activated_at IS NOT NULL OR obs_target.activated_by IS NOT NULL)
 THEN obs_reasons:=array_append(obs_reasons,'prepopulated_activation_metadata'); END IF;
 IF (p_operation->>'direction'='forward' AND
      (obs_target.predecessor_release_id IS DISTINCT FROM obs_from OR obs_target.release_number<=obs_source.release_number))
   OR (p_operation->>'direction'='rollback' AND
      (obs_source.predecessor_release_id IS DISTINCT FROM obs_to OR obs_source.release_number<=obs_target.release_number
       OR obs_target.activated_at IS NULL))
 THEN obs_reasons:=array_append(obs_reasons,'release_lineage_invalid'); END IF;
 IF (SELECT count(*) FROM private.active_curriculum_release_units obs_claim
     WHERE obs_claim.unit_id=ANY(obs_units) AND obs_claim.curriculum_release_id=obs_from)<>cardinality(obs_units)
 THEN obs_reasons:=array_append(obs_reasons,'active_delivery_claim_invalid'); END IF;

 -- Existing activation criteria are retained, including the original explicit
 -- required assessment purposes. The original trigger still independently
 -- validates the actual status update and deferred frozen-item constraints.
 obs_required_gates:=ARRAY['official_programme_identified','normative_sources_registered','outcomes_reconciled',
   'skills_mapped','assessment_scope_bound','content_qa_passed'];
 IF p_operation->>'targetStatus'='production' THEN obs_required_gates:=array_append(obs_required_gates,'external_sme_approved'); END IF;
 IF EXISTS(SELECT 1 FROM unnest(obs_required_gates) obs_gate WHERE NOT EXISTS(
     SELECT 1 FROM public.curriculum_release_gate_checks obs_check
     WHERE obs_check.curriculum_release_id=obs_to AND obs_check.gate_code=obs_gate AND obs_check.status='passed'))
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=obs_to)
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=obs_to)
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_item_families WHERE curriculum_release_id=obs_to)
   OR (SELECT count(*) FROM public.curriculum_release_reconciliations obs_rr
       JOIN public.curriculum_reconciliation_runs obs_run ON obs_run.id=obs_rr.reconciliation_id AND obs_run.unit_id=obs_rr.unit_id
       WHERE obs_rr.curriculum_release_id=obs_to AND obs_run.status='complete')<>coalesce(cardinality(obs_units),0)
   OR EXISTS(SELECT 1 FROM unnest(obs_units) obs_unit CROSS JOIN (VALUES('diagnostic'),('practice'),('mastery_check')) obs_purpose(purpose)
       WHERE (SELECT count(*) FROM public.assessment_blueprints obs_bp WHERE obs_bp.curriculum_release_id=obs_to
         AND obs_bp.unit_id=obs_unit AND obs_bp.purpose=obs_purpose.purpose AND obs_bp.status=p_operation->>'targetStatus')<>1)
 THEN obs_reasons:=array_append(obs_reasons,'activation_gates_incomplete'); END IF;
 IF obs_target.effective_from>clock_timestamp()::date OR obs_target.effective_to<clock_timestamp()::date
 THEN obs_reasons:=array_append(obs_reasons,'target_delivery_dates_invalid'); END IF;
 IF EXISTS(SELECT 1 FROM public.assessment_blueprints obs_bp
   JOIN public.assessment_blueprint_items obs_member ON obs_member.assessment_blueprint_id=obs_bp.id
   LEFT JOIN public.items obs_live ON obs_live.id=obs_member.item_id
   LEFT JOIN public.item_versions obs_frozen ON obs_frozen.item_id=obs_member.item_id AND obs_frozen.version_no=obs_member.item_version_snapshot
   WHERE obs_bp.curriculum_release_id IN (obs_from,obs_to) AND (
     obs_live.id IS NULL OR obs_frozen.item_id IS NULL OR obs_live.version_no<>obs_member.item_version_snapshot
     OR obs_live.status<>'published' OR obs_live.review_status<>'approved' OR obs_live.retired_at IS NOT NULL
     OR private.item_snapshot_assessment_content(private.current_item_version_snapshot(obs_live.id))
       IS DISTINCT FROM private.item_snapshot_assessment_content(obs_frozen.snapshot)))
 THEN obs_reasons:=array_append(obs_reasons,'frozen_content_reference_unavailable'); END IF;

 -- Include the complete programme roster and historical populations. Broader
 -- programme coverage is conservative; no historical learner is assigned a new
 -- active enrollment or granted reverse compatibility by this enumeration.
 SELECT coalesce(jsonb_agg(obs_people.student_id ORDER BY obs_people.student_id)
     FILTER(WHERE obs_people.student_id IS NOT NULL),'[]'::jsonb),
   coalesce(bool_or(obs_people.student_id IS NULL),false)
 INTO obs_history,obs_null_owner FROM (
   SELECT obs_enr.student_id FROM public.institutional_class_enrollments obs_enr WHERE obs_enr.subject_program_id=obs_programme
   UNION SELECT obs_s.student_id FROM public.learning_sessions obs_s
     WHERE obs_s.id=ANY(obs_scoped_sessions)
   UNION SELECT obs_attempt.student_id FROM public.attempts obs_attempt
     WHERE obs_attempt.id=ANY(obs_scoped_orphans)
   UNION SELECT obs_w.student_id FROM public.written_work obs_w WHERE obs_w.subject_program_id=obs_programme
   UNION SELECT obs_recipient.student_id FROM public.teacher_task_delivery_recipients obs_recipient
     JOIN public.teacher_task_deliveries obs_delivery ON obs_delivery.id=obs_recipient.delivery_id
     JOIN public.curriculum_releases obs_r ON obs_r.id=obs_delivery.curriculum_release_id WHERE obs_r.subject_program_id=obs_programme
   UNION SELECT obs_recipient.student_id FROM public.writing_assignment_recipients obs_recipient
     JOIN public.writing_assignments obs_assignment ON obs_assignment.id=obs_recipient.assignment_id WHERE obs_assignment.subject_program_id=obs_programme
   UNION SELECT obs_recipient.student_id FROM public.resource_assignment_recipients obs_recipient
     JOIN public.resource_assignments obs_assignment ON obs_assignment.id=obs_recipient.assignment_id WHERE obs_assignment.subject_program_id=obs_programme
 ) obs_people;
 IF obs_null_owner THEN obs_reasons:=array_append(obs_reasons,'unbound_historical_provenance'); END IF;

 -- Read-only historical access may expose a provenance-unavailable record,
 -- but that does not authorize a transition. Preserve and explicitly block
 -- every scoped record whose original context/unit cannot be established.
 IF EXISTS(SELECT 1 FROM public.learning_sessions obs_unbound_session
     WHERE obs_unbound_session.id=ANY(obs_scoped_sessions)
       AND (obs_unbound_session.student_id IS NULL
         OR (private.curriculum_work_session_context(obs_unbound_session.student_id,obs_unbound_session.id))->>'status' IS DISTINCT FROM 'exact'
         OR NOT((p_operation->'unitIds') ? ((private.curriculum_work_session_context(obs_unbound_session.student_id,obs_unbound_session.id))->>'unitId'))))
   OR EXISTS(SELECT 1 FROM public.written_work obs_unbound_work
     WHERE (obs_unbound_work.subject_program_id=obs_programme OR obs_unbound_work.curriculum_release_id IN (obs_from,obs_to))
       AND (obs_unbound_work.unit_id=ANY(obs_units) OR obs_unbound_work.curriculum_release_id IN (obs_from,obs_to))
       AND (obs_unbound_work.student_id IS NULL
         OR (private.curriculum_work_writing_context(obs_unbound_work.student_id,obs_unbound_work.id))->>'status' IS DISTINCT FROM 'exact'
         OR NOT((p_operation->'unitIds') ? ((private.curriculum_work_writing_context(obs_unbound_work.student_id,obs_unbound_work.id))->>'unitId'))))
   OR EXISTS(SELECT 1 FROM public.attempts obs_unbound_attempt
     WHERE obs_unbound_attempt.id=ANY(obs_scoped_orphans))
 THEN obs_reasons:=array_append(obs_reasons,'unbound_historical_provenance'); END IF;

 SELECT count(*) INTO obs_unfinished FROM public.learning_sessions obs_s
 WHERE obs_s.status='active' AND obs_s.id=ANY(obs_scoped_sessions);
 SELECT count(*) INTO obs_n FROM public.written_work obs_w WHERE obs_w.subject_program_id=obs_programme
   AND obs_w.unit_id=ANY(obs_units) AND (obs_w.state IN ('changes_requested','submitted')
     OR (obs_w.state='draft' AND (obs_w.draft_text<>'' OR obs_w.current_submission_id IS NOT NULL)));
 obs_unfinished:=obs_unfinished+obs_n;

 -- Assigned-but-not-started work is real pending work. The normal cancellation
 -- services remain the only way to close an assignment without completion.
 SELECT count(*) INTO obs_n FROM public.writing_assignments obs_assignment
 JOIN public.writing_assignment_recipients obs_recipient ON obs_recipient.assignment_id=obs_assignment.id
 LEFT JOIN public.written_work obs_w ON obs_w.task_version_id=obs_assignment.task_version_id
   AND obs_w.student_id=obs_recipient.student_id AND obs_w.school_id=obs_assignment.school_id
   AND obs_w.academic_year_id=obs_assignment.academic_year_id AND obs_w.class_id=obs_assignment.class_id
   AND obs_w.subject_program_id=obs_assignment.subject_program_id
   AND obs_w.curriculum_release_id=obs_assignment.curriculum_release_id AND obs_w.unit_id=obs_assignment.unit_id
 WHERE obs_assignment.subject_program_id=obs_programme AND obs_assignment.unit_id=ANY(obs_units)
   AND obs_assignment.status='assigned' AND (obs_w.id IS NULL OR obs_w.state<>'reviewed');
 obs_unfinished:=obs_unfinished+obs_n;
 SELECT count(*) INTO obs_n FROM public.resource_assignments obs_assignment
 WHERE obs_assignment.subject_program_id=obs_programme AND obs_assignment.unit_id=ANY(obs_units) AND obs_assignment.status='assigned';
 obs_unfinished:=obs_unfinished+obs_n;
 SELECT count(*) INTO obs_n FROM public.teacher_task_delivery_recipients obs_recipient
 JOIN public.teacher_task_deliveries obs_delivery ON obs_delivery.id=obs_recipient.delivery_id
 JOIN public.curriculum_releases obs_r ON obs_r.id=obs_delivery.curriculum_release_id
 LEFT JOIN public.teacher_task_student_work obs_task_work ON obs_task_work.delivery_id=obs_recipient.delivery_id
   AND obs_task_work.enrollment_id=obs_recipient.enrollment_id AND obs_task_work.student_id=obs_recipient.student_id
 WHERE obs_r.subject_program_id=obs_programme AND obs_delivery.unit_id=ANY(obs_units)
   AND NOT EXISTS(SELECT 1 FROM public.teacher_task_delivery_cancellations obs_cancel WHERE obs_cancel.delivery_id=obs_delivery.id)
   AND (obs_task_work.delivery_id IS NULL OR obs_task_work.state<>'reviewed');
 obs_unfinished:=obs_unfinished+obs_n;
 SELECT count(*) INTO obs_n FROM public.teacher_task_drafts obs_draft
 WHERE obs_draft.subject_program_id=obs_programme AND obs_draft.unit_id=ANY(obs_units)
   AND NOT EXISTS(SELECT 1 FROM public.teacher_task_versions obs_version
     WHERE obs_version.draft_id=obs_draft.id AND obs_version.draft_revision=obs_draft.revision);
 obs_unfinished:=obs_unfinished+obs_n;
 IF obs_unfinished>0 THEN obs_reasons:=array_append(obs_reasons,'unfinished_work_requires_disposition'); END IF;
 SELECT count(*) INTO obs_n FROM (
   SELECT obs_file.id FROM public.teacher_task_source_files obs_file JOIN public.teacher_task_drafts obs_draft ON obs_draft.id=obs_file.draft_id
   WHERE obs_draft.subject_program_id=obs_programme AND obs_draft.unit_id=ANY(obs_units) AND obs_file.upload_lease_until>clock_timestamp()
   UNION ALL SELECT obs_file.id FROM public.teacher_task_response_files obs_file
     JOIN public.teacher_task_deliveries obs_delivery ON obs_delivery.id=obs_file.delivery_id
     JOIN public.curriculum_releases obs_r ON obs_r.id=obs_delivery.curriculum_release_id
   WHERE obs_r.subject_program_id=obs_programme AND obs_delivery.unit_id=ANY(obs_units) AND obs_file.upload_lease_until>clock_timestamp()
 ) obs_leases;
 IF obs_n>0 THEN obs_reasons:=array_append(obs_reasons,'outstanding_upload_lease'); END IF;
 obs_unfinished:=obs_unfinished+obs_n;

 FOR obs_context IN SELECT obs_enr.id enrollment_id,obs_enr.student_id,obs_enr.school_id,obs_unit.unit_id
   FROM public.institutional_class_enrollments obs_enr CROSS JOIN unnest(obs_units) obs_unit(unit_id)
   WHERE obs_enr.subject_program_id=obs_programme AND private.curriculum_transition_context_active(obs_enr.id)
   ORDER BY obs_enr.student_id,obs_enr.id,obs_unit.unit_id
 LOOP
   obs_baseline:=NULL; obs_mapping_id:=NULL; obs_resolved:=false; obs_plan:=NULL; obs_mapping_present:=false;
   obs_native:=private.scoped_chapter_baseline(obs_context.student_id,obs_to,obs_context.unit_id);
   IF obs_native IS NOT NULL THEN obs_baseline:=obs_native; obs_resolved:=true;
   ELSE
     SELECT * INTO obs_mapping FROM private.baseline_compatibility_mappings obs_candidate
     WHERE obs_candidate.student_id=obs_context.student_id AND obs_candidate.enrollment_id=obs_context.enrollment_id
       AND obs_candidate.target_release_id=obs_to AND obs_candidate.unit_id=obs_context.unit_id AND obs_candidate.status='active';
     IF FOUND THEN
       obs_mapping_present:=true;
       SELECT * INTO obs_existing_version FROM private.baseline_compatibility_versions WHERE id=obs_mapping.version_id;
       IF obs_mapping.school_id=obs_context.school_id
         AND private.curriculum_transition_source_valid(obs_context.student_id,obs_context.enrollment_id,obs_context.unit_id,
           obs_to,obs_mapping.version_id,obs_mapping.source_session_id,obs_existing_version.fingerprint)
         AND obs_mapping.source_evidence_fingerprint IS NOT DISTINCT FROM private.baseline_source_evidence_fingerprint(obs_mapping.source_session_id)
       THEN obs_baseline:=obs_mapping.source_session_id; obs_mapping_id:=obs_mapping.id; obs_resolved:=true; END IF;
     END IF;
   END IF;
   IF NOT obs_resolved AND NOT obs_mapping_present THEN
     SELECT EXISTS(SELECT 1 FROM public.learning_sessions obs_old
       WHERE obs_old.student_id=obs_context.student_id AND obs_old.mode='diagnostic' AND obs_old.status IN ('active','completed')
         AND ((obs_old.assessment_policy_binding_id IS NOT NULL AND obs_old.subject_program_id=obs_programme AND obs_old.governed_unit_id=obs_context.unit_id)
           OR (obs_old.assessment_policy_binding_id IS NULL AND EXISTS(SELECT 1 FROM public.curriculum_release_units obs_old_code
             WHERE obs_old_code.curriculum_release_id IN (obs_from,obs_to) AND obs_old_code.unit_id=obs_context.unit_id
               AND obs_old_code.unit_code_snapshot=obs_old.unit_code)
             AND (obs_old.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases obs_known_release WHERE obs_known_release.id=obs_old.curriculum_release_id)
               OR EXISTS(SELECT 1 FROM public.curriculum_releases obs_old_release WHERE obs_old_release.id=obs_old.curriculum_release_id AND obs_old_release.subject_program_id=obs_programme))))) INTO obs_historical;
     IF NOT obs_historical THEN obs_resolved:=true;
     ELSE
       SELECT obs_grant INTO obs_plan FROM jsonb_array_elements(p_operation->'plannedGrants') obs_grant
       WHERE (obs_grant->>'studentId')::uuid=obs_context.student_id
         AND (obs_grant->>'enrollmentId')::uuid=obs_context.enrollment_id AND (obs_grant->>'unitId')::uuid=obs_context.unit_id;
       IF FOUND AND private.curriculum_transition_source_valid(obs_context.student_id,obs_context.enrollment_id,
         obs_context.unit_id,obs_to,(obs_plan->>'versionId')::uuid,(obs_plan->>'sourceSessionId')::uuid,obs_plan->>'fingerprint')
       THEN obs_baseline:=(obs_plan->>'sourceSessionId')::uuid; obs_resolved:=true;
         obs_used_plans:=obs_used_plans||jsonb_build_array(obs_plan); obs_plan_n:=obs_plan_n+1;
       END IF;
     END IF;
   END IF;
   IF obs_mapping_present AND NOT obs_resolved THEN obs_reasons:=array_append(obs_reasons,'existing_mapping_invalid'); END IF;
   IF NOT obs_resolved THEN obs_reasons:=array_append(obs_reasons,'target_prerequisite_unresolved'); END IF;
   obs_contexts:=obs_contexts||jsonb_build_array(jsonb_build_object('studentId',obs_context.student_id,'schoolId',obs_context.school_id,
     'enrollmentId',obs_context.enrollment_id,'unitId',obs_context.unit_id,'sourceSessionId',obs_baseline,'mappingId',obs_mapping_id));
 END LOOP;
 IF obs_plan_n<>jsonb_array_length(p_operation->'plannedGrants') THEN obs_reasons:=array_append(obs_reasons,'planned_grants_not_exact'); END IF;
 RETURN jsonb_build_object('blockingReasons',(SELECT coalesce(jsonb_agg(obs_reason ORDER BY obs_reason),'[]'::jsonb)
     FROM (SELECT DISTINCT unnest(obs_reasons) obs_reason) obs_distinct),
   'counts',jsonb_build_object('activeContexts',jsonb_array_length(obs_contexts),'historicalLearners',jsonb_array_length(obs_history),
     'unfinishedWork',obs_unfinished,'plannedGrants',jsonb_array_length(p_operation->'plannedGrants')),
   'contexts',obs_contexts,'historicalStudentIds',obs_history);
END;$function$;

REVOKE ALL ON FUNCTION private.curriculum_transition_session_in_scope(jsonb,uuid),private.curriculum_transition_attempt_in_scope(jsonb,uuid),
 private.curriculum_transition_source_valid(uuid,uuid,uuid,uuid,uuid,uuid,text),
 private.curriculum_transition_observe(jsonb) FROM PUBLIC,anon,authenticated,service_role;
