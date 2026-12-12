-- LOCAL PROPOSAL ONLY: mandatory fixed105 database writer coordination.
-- No migrations/update registration or hosted deployment. Ordinary native
-- writers share their programme gate; APPLY exclusively owns its programme.
-- Shared/unknown/legacy/deletion/routing mutations retain global exclusion.
-- This does not replace existing authorization, lifecycle or tenant guards.

CREATE TABLE private.ct_gate_registry (
 backend_pid integer NOT NULL,
 transaction_id bigint NOT NULL,
 shared_keys bigint[] NOT NULL DEFAULT ARRAY[]::bigint[],
 exclusive_keys bigint[] NOT NULL DEFAULT ARRAY[]::bigint[],
 PRIMARY KEY(backend_pid,transaction_id), UNIQUE(backend_pid)
);
ALTER TABLE private.ct_gate_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ct_gate_registry FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.ct_gate_attest(p_key bigint,p_exclusive boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_xid bigint:=txid_current();
BEGIN
 -- Caller must have just acquired the transaction lock unconditionally.
 -- Old backend PID entries are replaced only after that successful acquisition.
 INSERT INTO private.ct_gate_registry(backend_pid,transaction_id,shared_keys,exclusive_keys)
 VALUES(pg_backend_pid(),ct_xid,
   CASE WHEN p_exclusive THEN ARRAY[]::bigint[] ELSE ARRAY[p_key] END,
   CASE WHEN p_exclusive THEN ARRAY[p_key] ELSE ARRAY[]::bigint[] END)
 ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=EXCLUDED.transaction_id,
   shared_keys=CASE WHEN ct_gate_registry.transaction_id<>EXCLUDED.transaction_id THEN EXCLUDED.shared_keys
     ELSE ARRAY(SELECT DISTINCT k FROM unnest(ct_gate_registry.shared_keys||EXCLUDED.shared_keys) k ORDER BY k) END,
   exclusive_keys=CASE WHEN ct_gate_registry.transaction_id<>EXCLUDED.transaction_id THEN EXCLUDED.exclusive_keys
     ELSE ARRAY(SELECT DISTINCT k FROM unnest(ct_gate_registry.exclusive_keys||EXCLUDED.exclusive_keys) k ORDER BY k) END;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_gate_global(p_exclusive boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_key bigint:=hashtextextended('haiedu-curriculum-transition-global-writer-v1',0); ct_ok boolean;
BEGIN
 IF p_exclusive IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- Never trust an old registry row instead of performing the current lock call.
 IF p_exclusive THEN ct_ok:=pg_try_advisory_xact_lock(ct_key);
 ELSE ct_ok:=pg_try_advisory_xact_lock_shared(ct_key); END IF;
 IF NOT ct_ok THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03'; END IF;
 PERFORM private.ct_gate_attest(ct_key,p_exclusive);
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_gate_programme(p_programme uuid,p_exclusive boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_key bigint; ct_ok boolean;
BEGIN
 IF p_programme IS NULL OR p_exclusive IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- The global key is acquired first even for direct internal programme calls.
 PERFORM private.ct_gate_global(false);
 ct_key:=hashtextextended('haiedu-curriculum-transition-programme-writer-v1:'||p_programme::text,0);
 IF p_exclusive THEN ct_ok:=pg_try_advisory_xact_lock(ct_key);
 ELSE ct_ok:=pg_try_advisory_xact_lock_shared(ct_key); END IF;
 IF NOT ct_ok THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03'; END IF;
 PERFORM private.ct_gate_attest(ct_key,p_exclusive);
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_gate_assert_programmes(p_programmes uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_attestation private.ct_gate_registry%rowtype; ct_global bigint;
 ct_programme uuid; ct_key bigint;
BEGIN
 ct_global:=hashtextextended('haiedu-curriculum-transition-global-writer-v1',0);
 SELECT * INTO ct_attestation FROM private.ct_gate_registry
 WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 IF NOT FOUND OR NOT(ct_global=ANY(ct_attestation.shared_keys) OR ct_global=ANY(ct_attestation.exclusive_keys))
 THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 IF ct_global=ANY(ct_attestation.exclusive_keys) THEN RETURN; END IF;
 IF coalesce(cardinality(p_programmes),0)=0 OR array_position(p_programmes,NULL) IS NOT NULL
 THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 FOREACH ct_programme IN ARRAY p_programmes LOOP
   ct_key:=hashtextextended('haiedu-curriculum-transition-programme-writer-v1:'||ct_programme::text,0);
   IF NOT(ct_key=ANY(ct_attestation.shared_keys) OR ct_key=ANY(ct_attestation.exclusive_keys))
   THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 END LOOP;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_row_programmes(p_relation text,p_row jsonb)
RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_direct text[]; ct_refs text[]; ct_field text; ct_ref text; ct_parent text;
 ct_id uuid; ct_parent_row jsonb; ct_parent_scope uuid[]; ct_scope uuid[]:=ARRAY[]::uuid[];
BEGIN
 IF p_relation IS NULL OR jsonb_typeof(p_row) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
 -- Only known native session/attempt provenance receives programme scope.
 IF p_relation='public.learning_sessions' AND (
   p_row->>'assessment_policy_binding_id' IS NULL OR p_row->>'curriculum_release_id' IS NULL
   OR p_row->>'institutional_class_enrollment_id' IS NULL OR p_row->>'governed_unit_id' IS NULL)
 THEN RETURN NULL; END IF;
 IF p_relation='public.attempts' AND p_row->>'learning_session_id' IS NULL THEN RETURN NULL; END IF;
 -- A native Review exposure must agree through all three saved ownership
 -- parents; shared item/template/family identifiers never supply its scope.
 IF p_relation='public.chapter_review_item_exposures' AND (
   p_row->>'chapter_review_session_id' IS NULL OR p_row->>'review_cycle_id' IS NULL
   OR p_row->>'learning_session_item_id' IS NULL) THEN RETURN NULL; END IF;
 CASE p_relation
  WHEN 'private.active_curriculum_release_units' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'private.baseline_compatibility_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['version_id=private.baseline_compatibility_versions','mapping_id=private.baseline_compatibility_mappings']::text[];
  WHEN 'private.baseline_compatibility_mappings' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['version_id=private.baseline_compatibility_versions','target_release_id=public.curriculum_releases','unit_id=public.units','enrollment_id=public.institutional_class_enrollments','source_session_id=public.learning_sessions']::text[];
  WHEN 'private.baseline_compatibility_versions' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['source_release_id=public.curriculum_releases','target_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'private.curriculum_work_holds' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_id=public.learning_sessions','writing_work_id=public.written_work']::text[];
  WHEN 'private.learning_answer_receipts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_id=public.learning_sessions','session_item_id=public.learning_session_items','attempt_id=public.attempts']::text[];
  WHEN 'private.learning_session_item_option_orders' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_id=public.learning_sessions','session_item_id=public.learning_session_items']::text[];
  WHEN 'private.mastery_form_selection_bindings' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['assessment_policy_binding_id=public.assessment_policy_bindings']::text[];
  WHEN 'private.teacher_feedback_drafts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['work_id=public.written_work','submission_id=public.written_submissions']::text[];
  WHEN 'private.teacher_feedback_receipts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['work_id=public.written_work','review_id=public.written_reviews']::text[];
  WHEN 'public.assessment_blueprint_items' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['assessment_blueprint_id=public.assessment_blueprints']::text[];
  WHEN 'public.assessment_blueprints' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'public.assessment_policy_bindings' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','assessment_blueprint_id=public.assessment_blueprints']::text[];
  WHEN 'public.attempts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['learning_session_id=public.learning_sessions','learning_session_item_id=public.learning_session_items','curriculum_release_id=public.curriculum_releases','assessment_blueprint_id=public.assessment_blueprints']::text[];
  WHEN 'public.chapter_mastery_states' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.chapter_review_cycles' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['chapter_mastery_state_id=public.chapter_mastery_states','curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.chapter_review_item_exposures' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['chapter_review_session_id=public.chapter_review_sessions','review_cycle_id=public.chapter_review_cycles','learning_session_item_id=public.learning_session_items']::text[];
  WHEN 'public.chapter_review_requirements' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['chapter_mastery_state_id=public.chapter_mastery_states','originating_mastery_attempt_id=public.mastery_check_attempts','qualifying_review_session_id=public.chapter_review_sessions']::text[];
  WHEN 'public.chapter_review_sessions' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['learning_session_id=public.learning_sessions','chapter_mastery_state_id=public.chapter_mastery_states']::text[];
  WHEN 'public.curriculum_reconciliation_runs' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['unit_id=public.units']::text[];
  WHEN 'public.curriculum_release_gate_checks' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.curriculum_release_item_families' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.curriculum_release_outcomes' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.curriculum_release_reconciliations' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','reconciliation_id=public.curriculum_reconciliation_runs','unit_id=public.units']::text[];
  WHEN 'public.curriculum_release_skills' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.curriculum_release_units' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'public.curriculum_releases' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY[]::text[];
  WHEN 'public.institutional_class_enrollments' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['teacher_assignment_id=public.teacher_assignments']::text[];
  WHEN 'public.learning_assessed_audio' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_id=public.learning_sessions']::text[];
  WHEN 'public.learning_audio_deliveries' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_item_id=public.learning_session_items']::text[];
  WHEN 'public.learning_model_runtime_bindings' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.learning_response_drafts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_item_id=public.learning_session_items']::text[];
  WHEN 'public.learning_session_items' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_id=public.learning_sessions']::text[];
  WHEN 'public.learning_sessions' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','assessment_blueprint_id=public.assessment_blueprints','institutional_class_enrollment_id=public.institutional_class_enrollments','assessment_policy_binding_id=public.assessment_policy_bindings','governed_unit_id=public.units']::text[];
  WHEN 'public.learning_source_family_exposures' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_item_id=public.learning_session_items']::text[];
  WHEN 'public.learning_task_set_versions' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'public.legacy_learning_blueprint_mappings' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','assessment_blueprint_id=public.assessment_blueprints']::text[];
  WHEN 'public.mastery_check_attempts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['chapter_mastery_state_id=public.chapter_mastery_states','learning_session_id=public.learning_sessions']::text[];
  WHEN 'public.recommendation_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','assessment_blueprint_id=public.assessment_blueprints','learning_session_id=public.learning_sessions','attempt_id=public.attempts']::text[];
  WHEN 'public.remediation_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['session_id=public.learning_sessions','session_item_id=public.learning_session_items']::text[];
  WHEN 'public.resource_assignment_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['assignment_id=public.resource_assignments']::text[];
  WHEN 'public.resource_assignment_recipients' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['assignment_id=public.resource_assignments']::text[];
  WHEN 'public.resource_assignments' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','teacher_assignment_id=public.teacher_assignments']::text[];
  WHEN 'public.student_item_exposure_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','assessment_blueprint_id=public.assessment_blueprints','session_id=public.learning_sessions','session_item_id=public.learning_session_items','attempt_id=public.attempts']::text[];
  WHEN 'public.student_skill_mastery_by_release' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases']::text[];
  WHEN 'public.subject_programs' THEN ct_direct:=ARRAY['id']::text[]; ct_refs:=ARRAY[]::text[];
  WHEN 'public.supplementary_resource_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['version_id=public.supplementary_resource_versions']::text[];
  WHEN 'public.supplementary_resource_versions' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','assignment_id=public.teacher_assignments']::text[];
  WHEN 'public.teacher_assignments' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY[]::text[];
  WHEN 'public.teacher_task_deliveries' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','teacher_assignment_id=public.teacher_assignments','task_version_id=public.teacher_task_versions']::text[];
  WHEN 'public.teacher_task_delivery_cancellations' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['delivery_id=public.teacher_task_deliveries']::text[];
  WHEN 'public.teacher_task_delivery_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['delivery_id=public.teacher_task_deliveries']::text[];
  WHEN 'public.teacher_task_delivery_recipients' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['delivery_id=public.teacher_task_deliveries']::text[];
  WHEN 'public.teacher_task_drafts' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','teacher_assignment_id=public.teacher_assignments']::text[];
  WHEN 'public.teacher_task_response_files' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['delivery_id=public.teacher_task_deliveries']::text[];
  WHEN 'public.teacher_task_review_drafts' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['submission_id=public.teacher_task_submissions']::text[];
  WHEN 'public.teacher_task_reviews' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['submission_id=public.teacher_task_submissions']::text[];
  WHEN 'public.teacher_task_source_files' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['draft_id=public.teacher_task_drafts']::text[];
  WHEN 'public.teacher_task_student_work' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['delivery_id=public.teacher_task_deliveries']::text[];
  WHEN 'public.teacher_task_submissions' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['delivery_id=public.teacher_task_deliveries']::text[];
  WHEN 'public.teacher_task_versions' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['draft_id=public.teacher_task_drafts']::text[];
  WHEN 'public.teacher_task_work_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['submission_id=public.teacher_task_submissions']::text[];
  WHEN 'public.unit_material_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['material_version_id=public.unit_material_versions']::text[];
  WHEN 'public.unit_material_versions' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'public.units' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY[]::text[];
  WHEN 'public.writing_assignment_events' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['assignment_id=public.writing_assignments']::text[];
  WHEN 'public.writing_assignment_recipients' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['assignment_id=public.writing_assignments']::text[];
  WHEN 'public.writing_assignments' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','teacher_assignment_id=public.teacher_assignments']::text[];
  WHEN 'public.written_reviews' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['submission_id=public.written_submissions','teacher_assignment_id=public.teacher_assignments']::text[];
  WHEN 'public.written_submissions' THEN ct_direct:=ARRAY[]::text[]; ct_refs:=ARRAY['work_id=public.written_work']::text[];
  WHEN 'public.written_task_versions' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units']::text[];
  WHEN 'public.written_work' THEN ct_direct:=ARRAY['subject_program_id']::text[]; ct_refs:=ARRAY['curriculum_release_id=public.curriculum_releases','unit_id=public.units','enrollment_id=public.institutional_class_enrollments','task_version_id=public.written_task_versions']::text[];
  ELSE RETURN NULL;
 END CASE;
 FOREACH ct_field IN ARRAY ct_direct LOOP
   IF p_row->>ct_field IS NOT NULL THEN ct_scope:=array_append(ct_scope,(p_row->>ct_field)::uuid); END IF;
 END LOOP;
 FOREACH ct_ref IN ARRAY ct_refs LOOP
   ct_field:=split_part(ct_ref,'=',1); ct_parent:=split_part(ct_ref,'=',2);
   IF p_row->>ct_field IS NULL THEN CONTINUE; END IF;
   ct_id:=(p_row->>ct_field)::uuid;
   -- Both identifiers come solely from the fixed CASE above. No supplied
   -- relation name or arbitrary column is interpolated as an SQL identifier.
   EXECUTE format('SELECT to_jsonb(ct_parent) FROM %I.%I ct_parent WHERE id=$1',
     split_part(ct_parent,'.',1),split_part(ct_parent,'.',2)) INTO ct_parent_row USING ct_id;
   IF ct_parent_row IS NULL THEN RETURN NULL; END IF;
   ct_parent_scope:=private.ct_row_programmes(ct_parent,ct_parent_row);
   IF coalesce(cardinality(ct_parent_scope),0)=0 THEN RETURN NULL; END IF;
   ct_scope:=ct_scope||ct_parent_scope;
 END LOOP;
 SELECT array_agg(DISTINCT p ORDER BY p) INTO ct_scope FROM unnest(ct_scope) p;
 -- Cross-root disagreement is ambiguous in this first bounded build.
 IF cardinality(ct_scope) IS DISTINCT FROM 1 THEN RETURN NULL; END IF;
 RETURN ct_scope;
EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_routing_changed(p_relation text,p_old jsonb,p_new jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE ct_keys text[]; ct_key text;
BEGIN
 CASE p_relation
  WHEN 'private.active_curriculum_release_units' THEN ct_keys:=ARRAY['curriculum_release_id','unit_id']::text[];
  WHEN 'private.baseline_compatibility_events' THEN ct_keys:=ARRAY['id','mapping_id','version_id']::text[];
  WHEN 'private.baseline_compatibility_mappings' THEN ct_keys:=ARRAY['enrollment_id','id','school_id','source_session_id','student_id','target_release_id','unit_id','version_id']::text[];
  WHEN 'private.baseline_compatibility_versions' THEN ct_keys:=ARRAY['id','source_release_id','target_release_id','unit_id']::text[];
  WHEN 'private.curriculum_work_holds' THEN ct_keys:=ARRAY['id','session_id','student_id','writing_work_id']::text[];
  WHEN 'private.learning_answer_receipts' THEN ct_keys:=ARRAY['attempt_id','item_id','kind','session_id','session_item_id','student_id']::text[];
  WHEN 'private.learning_session_item_option_orders' THEN ct_keys:=ARRAY['item_id','session_id','session_item_id','student_id']::text[];
  WHEN 'private.mastery_form_selection_bindings' THEN ct_keys:=ARRAY['assessment_policy_binding_id']::text[];
  WHEN 'private.teacher_feedback_drafts' THEN ct_keys:=ARRAY['submission_id','teacher_id','work_id']::text[];
  WHEN 'private.teacher_feedback_receipts' THEN ct_keys:=ARRAY['request_id','review_id','teacher_id','work_id']::text[];
  WHEN 'public.assessment_blueprint_items' THEN ct_keys:=ARRAY['assessment_blueprint_id','item_family_id','item_id','item_template_id']::text[];
  WHEN 'public.assessment_blueprints' THEN ct_keys:=ARRAY['assessment_pool_id','curriculum_release_id','id','published_by','unit_id']::text[];
  WHEN 'public.assessment_policy_bindings' THEN ct_keys:=ARRAY['academic_mastery_policy_id','assessment_blueprint_id','curriculum_release_id','id','learning_model_configuration_id','subject_program_id','unit_id']::text[];
  WHEN 'public.attempts' THEN ct_keys:=ARRAY['assessment_blueprint_id','curriculum_release_id','id','item_id','learning_session_id','learning_session_item_id','skill_id','student_id']::text[];
  WHEN 'public.chapter_mastery_states' THEN ct_keys:=ARRAY['academic_mastery_policy_id','curriculum_release_id','id','student_id','unit_code']::text[];
  WHEN 'public.chapter_review_cycles' THEN ct_keys:=ARRAY['chapter_mastery_state_id','curriculum_release_id','id','unit_code']::text[];
  WHEN 'public.chapter_review_item_exposures' THEN ct_keys:=ARRAY['chapter_review_session_id','id','item_family_id','item_id','item_template_id','learning_session_item_id','review_cycle_id','skill_id']::text[];
  WHEN 'public.chapter_review_requirements' THEN ct_keys:=ARRAY['chapter_mastery_state_id','id','originating_mastery_attempt_id','qualifying_review_session_id']::text[];
  WHEN 'public.chapter_review_sessions' THEN ct_keys:=ARRAY['academic_mastery_policy_id','chapter_mastery_state_id','id','learning_session_id','review_cycle_id','review_requirement_id']::text[];
  WHEN 'public.curriculum_reconciliation_runs' THEN ct_keys:=ARRAY['framework_document_id','id','programme_document_id','reviewed_by','subject_program_id','subject_standard_document_id','unit_id']::text[];
  WHEN 'public.curriculum_release_gate_checks' THEN ct_keys:=ARRAY['checked_by','curriculum_release_id','gate_code']::text[];
  WHEN 'public.curriculum_release_item_families' THEN ct_keys:=ARRAY['curriculum_release_id','item_family_id','primary_learning_outcome_id','skill_id']::text[];
  WHEN 'public.curriculum_release_outcomes' THEN ct_keys:=ARRAY['curriculum_release_id','learning_outcome_id','source_document_id']::text[];
  WHEN 'public.curriculum_release_reconciliations' THEN ct_keys:=ARRAY['curriculum_release_id','reconciliation_id','unit_id']::text[];
  WHEN 'public.curriculum_release_skills' THEN ct_keys:=ARRAY['curriculum_release_id','skill_id']::text[];
  WHEN 'public.curriculum_release_units' THEN ct_keys:=ARRAY['curriculum_release_id','unit_code_snapshot','unit_id']::text[];
  WHEN 'public.curriculum_releases' THEN ct_keys:=ARRAY['activated_by','id','predecessor_release_id','reconciliation_id','subject_program_id']::text[];
  WHEN 'public.institutional_class_enrollments' THEN ct_keys:=ARRAY['academic_year_id','class_id','created_by','ended_by','id','invitation_id','school_id','student_id','student_membership_id','subject_program_id','teacher_assignment_id']::text[];
  WHEN 'public.learning_assessed_audio' THEN ct_keys:=ARRAY['audio_version_id','session_id','student_id']::text[];
  WHEN 'public.learning_audio_deliveries' THEN ct_keys:=ARRAY['audio_version_id','session_item_id','student_id']::text[];
  WHEN 'public.learning_model_runtime_bindings' THEN ct_keys:=ARRAY['curriculum_release_id','id','learning_model_configuration_id','runtime_build_id','unit_code']::text[];
  WHEN 'public.learning_response_drafts' THEN ct_keys:=ARRAY['session_item_id','student_id']::text[];
  WHEN 'public.learning_session_items' THEN ct_keys:=ARRAY['attempt_id','id','item_id','session_id','skill_id','task_set_version_id']::text[];
  WHEN 'public.learning_sessions' THEN ct_keys:=ARRAY['academic_mastery_policy_id','academic_year_id','assessment_blueprint_id','assessment_policy_binding_id','class_id','curriculum_release_id','governed_unit_id','id','institutional_class_enrollment_id','learning_model_configuration_id','runtime_build_id','school_id','student_id','subject_program_id','target_skill_id','teacher_assignment_id','unit_code']::text[];
  WHEN 'public.learning_source_family_exposures' THEN ct_keys:=ARRAY['session_item_id','student_id','task_set_version_id']::text[];
  WHEN 'public.learning_task_set_versions' THEN ct_keys:=ARRAY['curriculum_release_id','id','reviewed_by','unit_id']::text[];
  WHEN 'public.legacy_learning_blueprint_mappings' THEN ct_keys:=ARRAY['assessment_blueprint_id','curriculum_release_id','subject_program_id','unit_code_snapshot','unit_id']::text[];
  WHEN 'public.mastery_check_attempts' THEN ct_keys:=ARRAY['academic_mastery_policy_id','chapter_mastery_state_id','id','learning_session_id','preceding_required_review_id']::text[];
  WHEN 'public.recommendation_events' THEN ct_keys:=ARRAY['assessment_blueprint_id','attempt_id','curriculum_release_id','id','learning_model_configuration_id','learning_session_id','student_id','target_skill_id']::text[];
  WHEN 'public.remediation_events' THEN ct_keys:=ARRAY['guide_snapshot_id','id','item_id','item_template_id','session_id','session_item_id','skill_id','student_id']::text[];
  WHEN 'public.resource_assignment_events' THEN ct_keys:=ARRAY['actor_id','assignment_id','id']::text[];
  WHEN 'public.resource_assignment_recipients' THEN ct_keys:=ARRAY['assignment_id','enrollment_id','student_id']::text[];
  WHEN 'public.resource_assignments' THEN ct_keys:=ARRAY['academic_year_id','class_id','created_by','curriculum_release_id','id','material_version_id','school_id','subject_program_id','teacher_assignment_id','unit_id']::text[];
  WHEN 'public.student_item_exposure_events' THEN ct_keys:=ARRAY['assessment_blueprint_id','attempt_id','curriculum_release_id','id','item_family_id','item_id','item_template_id','session_id','session_item_id','student_id']::text[];
  WHEN 'public.student_skill_mastery_by_release' THEN ct_keys:=ARRAY['curriculum_release_id','skill_id','student_id']::text[];
  WHEN 'public.subject_programs' THEN ct_keys:=ARRAY['curriculum_framework_id','grade_id','id','subject_id']::text[];
  WHEN 'public.supplementary_resource_events' THEN ct_keys:=ARRAY['actor_id','id','version_id']::text[];
  WHEN 'public.supplementary_resource_versions' THEN ct_keys:=ARRAY['assignment_id','created_by','curriculum_release_id','id','subject_program_id','unit_id']::text[];
  WHEN 'public.teacher_assignments' THEN ct_keys:=ARRAY['academic_year_id','class_id','created_by','ended_by','id','school_id','subject_program_id','teacher_membership_id']::text[];
  WHEN 'public.teacher_task_deliveries' THEN ct_keys:=ARRAY['created_by','curriculum_release_id','id','task_version_id','teacher_assignment_id','unit_id']::text[];
  WHEN 'public.teacher_task_delivery_cancellations' THEN ct_keys:=ARRAY['actor_id','delivery_id']::text[];
  WHEN 'public.teacher_task_delivery_events' THEN ct_keys:=ARRAY['actor_id','delivery_id','id']::text[];
  WHEN 'public.teacher_task_delivery_recipients' THEN ct_keys:=ARRAY['delivery_id','enrollment_id','student_id']::text[];
  WHEN 'public.teacher_task_drafts' THEN ct_keys:=ARRAY['academic_year_id','class_id','copied_from_id','created_by','curriculum_release_id','id','school_id','subject_program_id','teacher_assignment_id','unit_id']::text[];
  WHEN 'public.teacher_task_response_files' THEN ct_keys:=ARRAY['delivery_id','enrollment_id','id','student_id']::text[];
  WHEN 'public.teacher_task_review_drafts' THEN ct_keys:=ARRAY['submission_id','teacher_id']::text[];
  WHEN 'public.teacher_task_reviews' THEN ct_keys:=ARRAY['id','submission_id','teacher_id']::text[];
  WHEN 'public.teacher_task_source_files' THEN ct_keys:=ARRAY['created_by','draft_id','id']::text[];
  WHEN 'public.teacher_task_student_work' THEN ct_keys:=ARRAY['delivery_id','enrollment_id','student_id']::text[];
  WHEN 'public.teacher_task_submissions' THEN ct_keys:=ARRAY['delivery_id','enrollment_id','file_id','id','student_id']::text[];
  WHEN 'public.teacher_task_versions' THEN ct_keys:=ARRAY['draft_id','id','source_file_id']::text[];
  WHEN 'public.teacher_task_work_events' THEN ct_keys:=ARRAY['actor_id','id','submission_id']::text[];
  WHEN 'public.unit_material_events' THEN ct_keys:=ARRAY['actor_id','id','material_version_id']::text[];
  WHEN 'public.unit_material_versions' THEN ct_keys:=ARRAY['created_by','curriculum_release_id','id','reviewed_by','subject_program_id','unit_id']::text[];
  WHEN 'public.units' THEN ct_keys:=ARRAY['id','subject_program_id']::text[];
  WHEN 'public.writing_assignment_events' THEN ct_keys:=ARRAY['actor_id','assignment_id','id']::text[];
  WHEN 'public.writing_assignment_recipients' THEN ct_keys:=ARRAY['assignment_id','enrollment_id','student_id']::text[];
  WHEN 'public.writing_assignments' THEN ct_keys:=ARRAY['academic_year_id','class_id','created_by','curriculum_release_id','id','school_id','subject_program_id','task_version_id','teacher_assignment_id','unit_id']::text[];
  WHEN 'public.written_reviews' THEN ct_keys:=ARRAY['assessor_id','id','submission_id','supersedes_review_id','teacher_assignment_id']::text[];
  WHEN 'public.written_submissions' THEN ct_keys:=ARRAY['id','work_id']::text[];
  WHEN 'public.written_task_versions' THEN ct_keys:=ARRAY['curriculum_release_id','id','reviewed_by','subject_program_id','unit_id']::text[];
  WHEN 'public.written_work' THEN ct_keys:=ARRAY['academic_year_id','class_id','current_submission_id','curriculum_release_id','enrollment_id','id','school_id','student_id','subject_program_id','task_version_id','unit_id']::text[];
  ELSE RETURN true;
 END CASE;
 FOREACH ct_key IN ARRAY ct_keys LOOP
   IF p_old->ct_key IS DISTINCT FROM p_new->ct_key THEN RETURN true; END IF;
 END LOOP;
 RETURN false;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_writer_statement_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_permitted boolean;
BEGIN
 PERFORM private.ct_gate_global(false);
 ct_permitted:=private.ct_footprint_guard(ct_relation,TG_OP,NULL,NULL,'statement');
 IF TG_OP='TRUNCATE' THEN PERFORM private.ct_gate_global(true); END IF;
 RETURN NULL;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_writer_row_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_old jsonb; ct_new jsonb;
 ct_old_scope uuid[]; ct_new_scope uuid[]; ct_scope uuid[]:=ARRAY[]::uuid[];
 ct_global boolean:=false; ct_permitted boolean; ct_programme uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN ct_old:=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN ct_new:=to_jsonb(NEW); END IF;
 -- BEFORE is validation-only, including this permission lookup in AFTER.
 -- Count/record AFTER effects only after final held-scope verification succeeds.
 ct_permitted:=private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'before');
 -- Learner-wide coordination resources are fenced by their actual person key,
 -- not guessed programme affiliation. The own-APPLY firewall above always
 -- wins; an APPLY transaction cannot use this ordinary-writer exception.
 IF private.ct_learner_resource_guard(ct_relation,TG_OP,ct_old,ct_new,
     CASE WHEN TG_WHEN='BEFORE' THEN 'before' ELSE 'after' END) THEN
   IF TG_WHEN='AFTER' THEN
     PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'after');
   END IF;
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP<>'INSERT' THEN
   ct_old_scope:=private.ct_row_programmes(ct_relation,ct_old);
   IF ct_old_scope IS NULL THEN ct_global:=true; ELSE ct_scope:=ct_scope||ct_old_scope; END IF;
 END IF;
 IF TG_OP<>'DELETE' THEN
   ct_new_scope:=private.ct_row_programmes(ct_relation,ct_new);
   IF ct_new_scope IS NULL THEN ct_global:=true; ELSE ct_scope:=ct_scope||ct_new_scope; END IF;
 END IF;
 -- Only these reviewed native leaves may be invalidated by an ordinary B
 -- operation. They are never ownership parents and have no incoming FKs or
 -- other row triggers; install-time checks below fail on such future drift.
 -- Unknown leaf provenance still requires global-X; APPLY's firewall is first.
 IF NOT coalesce(ct_permitted,false) AND ((TG_OP='DELETE' AND ct_relation NOT IN
   ('private.teacher_feedback_drafts','public.learning_response_drafts')) OR
   (TG_OP='UPDATE' AND private.ct_routing_changed(ct_relation,ct_old,ct_new)
     AND NOT private.ct_answer_link_update_safe(ct_relation,ct_old,ct_new)))
 THEN ct_global:=true; END IF;
 SELECT array_agg(DISTINCT p ORDER BY p) INTO ct_scope FROM unnest(ct_scope) p;
 IF coalesce(cardinality(ct_scope),0)=0 THEN ct_global:=true; END IF;
 IF TG_WHEN='BEFORE' THEN
   IF ct_global THEN PERFORM private.ct_gate_global(true);
   ELSE
     FOREACH ct_programme IN ARRAY ct_scope LOOP PERFORM private.ct_gate_programme(ct_programme,false); END LOOP;
   END IF;
 ELSE
   -- Verification only: NEVER acquire a newly stamped scope after validation.
   PERFORM private.ct_gate_assert_programmes(CASE WHEN ct_global THEN NULL::uuid[] ELSE ct_scope END);
   PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'after');
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;$function$;

-- Current reviewed native ownership columns and PK/FK sets must match exactly.
-- Global-only Auth/shared rows need no guessed metadata-derived routing scope.
DO $install$
DECLARE ct_relation text; ct_oid regclass; ct_expected record; ct_actual text[]; ct_leaf text;
BEGIN
 FOREACH ct_leaf IN ARRAY ARRAY['private.teacher_feedback_drafts','public.learning_response_drafts']::text[] LOOP
   ct_oid:=to_regclass(ct_leaf);
   IF ct_oid IS NULL OR EXISTS(SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.contype='f' AND c.confrelid=ct_oid)
     OR EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=ct_oid AND NOT t.tgisinternal AND t.tgenabled<>'D')
     OR EXISTS(SELECT 1 FROM regexp_matches(pg_get_functiondef('private.ct_row_programmes(text,jsonb)'::regprocedure),
       '=([a-z_]+\.[a-z_]+)','g') AS matches(parts) WHERE parts[1]=ct_leaf)
   THEN RAISE EXCEPTION 'curriculum_transition_coordination_leaf_drift'; END IF;
 END LOOP;
 FOR ct_expected IN SELECT * FROM (VALUES
  ('private.active_curriculum_release_units',ARRAY['curriculum_release_id','unit_id']::text[],ARRAY['curriculum_release_id','unit_id']::text[]),
  ('private.baseline_compatibility_events',ARRAY['actor_aal','actor_id','actor_session_id','created_at','event','id','mapping_id','reason','version_id']::text[],ARRAY['id','mapping_id','version_id']::text[]),
  ('private.baseline_compatibility_mappings',ARRAY['created_at','created_by','enrollment_id','id','school_id','source_evidence_fingerprint','source_session_id','status','student_id','target_release_id','unit_id','version_id']::text[],ARRAY['enrollment_id','id','school_id','source_session_id','student_id','target_release_id','unit_id','version_id']::text[]),
  ('private.baseline_compatibility_versions',ARRAY['accepted_at','accepted_by','created_at','created_by','decision_reference','definition','fingerprint','id','qualification','source_fingerprint','source_release_id','status','target_fingerprint','target_release_id','unit_id','version_no']::text[],ARRAY['id','source_release_id','target_release_id','unit_id']::text[]),
  ('private.curriculum_work_holds',ARRAY['actor_auth_session_id','disposition','expected_fingerprint','expected_revision','id','reason','recorded_at','request_id','session_id','student_id','writing_work_id']::text[],ARRAY['id','session_id','student_id','writing_work_id']::text[]),
  ('private.learning_answer_receipts',ARRAY['attempt_id','core_result','created_at','item_id','kind','request','response','session_id','session_item_id','student_id']::text[],ARRAY['attempt_id','item_id','kind','session_id','session_item_id','student_id']::text[]),
  ('private.learning_session_item_option_orders',ARRAY['algorithm_version','canonical_option_order','created_at','item_id','item_version_no','session_id','session_item_id','student_id']::text[],ARRAY['item_id','session_id','session_item_id','student_id']::text[]),
  ('private.mastery_form_selection_bindings',ARRAY['assessment_policy_binding_id','created_at','selection_snapshot','snapshot_fingerprint']::text[],ARRAY['assessment_policy_binding_id']::text[]),
  ('private.teacher_feedback_drafts',ARRAY['data','revision','submission_id','teacher_id','updated_at','work_id','work_revision']::text[],ARRAY['submission_id','teacher_id','work_id']::text[]),
  ('private.teacher_feedback_receipts',ARRAY['created_at','request_data','request_id','review_id','teacher_id','work_id']::text[],ARRAY['request_id','review_id','teacher_id','work_id']::text[]),
  ('public.assessment_blueprint_items',ARRAY['assessment_blueprint_id','item_code_snapshot','item_family_id','item_id','item_template_id','item_version_snapshot','template_version_snapshot','variant_fingerprint_snapshot','variant_key_snapshot']::text[],ARRAY['assessment_blueprint_id','item_family_id','item_id','item_template_id']::text[]),
  ('public.assessment_blueprints',ARRAY['assessment_pool_id','blueprint_key','configuration_snapshot','created_at','curriculum_release_id','id','item_set_fingerprint','published_at','published_by','purpose','selection_policy_version','status','unit_id','updated_at','version_number']::text[],ARRAY['assessment_pool_id','curriculum_release_id','id','published_by','unit_id']::text[]),
  ('public.assessment_policy_bindings',ARRAY['academic_mastery_policy_id','assessment_blueprint_id','created_at','curriculum_release_id','id','learning_model_configuration_id','policy_snapshot','skill_scope_snapshot','snapshot_fingerprint','subject_program_id','unit_id']::text[],ARRAY['academic_mastery_policy_id','assessment_blueprint_id','curriculum_release_id','id','learning_model_configuration_id','subject_program_id','unit_id']::text[]),
  ('public.attempts',ARRAY['assessment_blueprint_id','correct','created_at','curriculum_release_id','error_code','hint_used','id','item_id','learning_session_id','learning_session_item_id','normalized_response','provenance_status','response','response_time_ms','score','skill_id','student_id']::text[],ARRAY['assessment_blueprint_id','curriculum_release_id','id','item_id','learning_session_id','learning_session_item_id','skill_id','student_id']::text[]),
  ('public.chapter_mastery_states',ARRAY['academic_mastery_policy_id','attempts_used','created_at','curriculum_release_id','history_provenance','id','lifecycle_state','passed_on_attempt','student_id','unit_code','updated_at']::text[],ARRAY['academic_mastery_policy_id','curriculum_release_id','id','student_id']::text[]),
  ('public.chapter_review_cycles',ARRAY['chapter_mastery_state_id','completed_at','created_at','curriculum_release_id','cycle_number','eligible_pool_size','id','started_at','status','unit_code']::text[],ARRAY['chapter_mastery_state_id','curriculum_release_id','id']::text[]),
  ('public.chapter_review_item_exposures',ARRAY['chapter_review_session_id','exact_repeat','family_code','id','item_code','item_family_id','item_id','item_template_id','item_version','learning_session_item_id','pool_exhausted','prior_exposure_count','review_cycle_id','seen_in_current_cycle','selected_at','selection_reason','skill_id','template_code','variant_key']::text[],ARRAY['chapter_review_session_id','id','item_family_id','item_id','item_template_id','learning_session_item_id','review_cycle_id','skill_id']::text[]),
  ('public.chapter_review_requirements',ARRAY['cancelled_at','chapter_mastery_state_id','created_at','id','originating_mastery_attempt_id','qualifying_review_session_id','required_after_attempt','required_at','satisfied_at','status']::text[],ARRAY['chapter_mastery_state_id','id','originating_mastery_attempt_id','qualifying_review_session_id']::text[]),
  ('public.chapter_review_sessions',ARRAY['academic_mastery_policy_id','chapter_mastery_state_id','completed_at','created_at','eligible_pool_size','id','learning_session_id','preceding_mastery_attempt_number','qualifying','review_context','review_cycle_id','review_cycle_number','review_requirement_id','review_session_number','status','target_question_count']::text[],ARRAY['academic_mastery_policy_id','chapter_mastery_state_id','id','learning_session_id','review_cycle_id','review_requirement_id']::text[]),
  ('public.curriculum_reconciliation_runs',ARRAY['completed_at','created_at','framework_document_id','id','notes','programme_document_id','reconciliation_key','reviewed_by','source_snapshot','status','subject_program_id','subject_standard_document_id','unit_id']::text[],ARRAY['framework_document_id','id','programme_document_id','reviewed_by','subject_program_id','subject_standard_document_id','unit_id']::text[]),
  ('public.curriculum_release_gate_checks',ARRAY['checked_at','checked_by','curriculum_release_id','evidence','gate_code','notes','status','updated_at']::text[],ARRAY['checked_by','curriculum_release_id','gate_code']::text[]),
  ('public.curriculum_release_item_families',ARRAY['curriculum_release_id','description_snapshot','disposition_snapshot','family_code_snapshot','item_family_id','mapping_type_snapshot','name_hy_snapshot','primary_learning_outcome_id','rationale_snapshot','skill_id']::text[],ARRAY['curriculum_release_id','item_family_id','primary_learning_outcome_id','skill_id']::text[]),
  ('public.curriculum_release_outcomes',ARRAY['curriculum_release_id','framework_references_snapshot','learning_outcome_id','mapping_notes_snapshot','official_code_snapshot','requirement_level_snapshot','sequence_order_snapshot','source_document_id','source_locator_snapshot','source_transcription_notes_snapshot','statement_en_snapshot','statement_hy_snapshot','subject_standard_references_snapshot']::text[],ARRAY['curriculum_release_id','learning_outcome_id','source_document_id']::text[]),
  ('public.curriculum_release_reconciliations',ARRAY['created_at','curriculum_release_id','reconciliation_id','unit_id']::text[],ARRAY['curriculum_release_id','reconciliation_id','unit_id']::text[]),
  ('public.curriculum_release_skills',ARRAY['curriculum_release_id','description_en_snapshot','description_hy_snapshot','disposition_snapshot','layer_snapshot','name_en_snapshot','name_hy_snapshot','outcome_mapping_snapshot','rationale_snapshot','sequence_order_snapshot','skill_code_snapshot','skill_id']::text[],ARRAY['curriculum_release_id','skill_id']::text[]),
  ('public.curriculum_release_units',ARRAY['curriculum_release_id','sequence_order_snapshot','title_en_snapshot','title_hy_snapshot','unit_code_snapshot','unit_id']::text[],ARRAY['curriculum_release_id','unit_id']::text[]),
  ('public.curriculum_releases',ARRAY['activated_at','activated_by','content_fingerprint','created_at','effective_from','effective_to','id','notes','predecessor_release_id','provenance_quality','reconciliation_id','release_key','release_number','source_snapshot','status','subject_program_id','updated_at','version_label']::text[],ARRAY['activated_by','id','predecessor_release_id','reconciliation_id','subject_program_id']::text[]),
  ('public.institutional_class_enrollments',ARRAY['academic_year_id','class_id','created_at','created_by','end_reason','ended_by','id','invitation_id','school_id','status','student_id','student_membership_id','subject_program_id','teacher_assignment_id','valid_from','valid_to']::text[],ARRAY['academic_year_id','class_id','created_by','ended_by','id','invitation_id','school_id','student_id','student_membership_id','subject_program_id','teacher_assignment_id']::text[]),
  ('public.learning_assessed_audio',ARRAY['audio_version_id','client_id','completed_at','completed_plays','failed_at','failure_origin','fetched_at','last_completed_play_id','last_event_at','lease_until','play_id','playback_anchor_at','playback_anchor_position_ms','position_ms','session_id','started_at','student_id','updated_at']::text[],ARRAY['audio_version_id','session_id','student_id']::text[]),
  ('public.learning_audio_deliveries',ARRAY['audio_version_id','authorized_at','completed_at','failed_at','fetched_at','session_item_id','started_at','student_id','updated_at']::text[],ARRAY['audio_version_id','session_item_id','student_id']::text[]),
  ('public.learning_model_runtime_bindings',ARRAY['activated_at','binding_key','curriculum_release_id','id','learning_model_configuration_id','notes','runtime_build_id','status','unit_code','updated_at']::text[],ARRAY['curriculum_release_id','id','learning_model_configuration_id','runtime_build_id']::text[]),
  ('public.learning_response_drafts',ARRAY['response','revision','session_item_id','student_id','updated_at']::text[],ARRAY['session_item_id','student_id']::text[]),
  ('public.learning_session_items',ARRAY['answered_at','attempt_id','correct','created_at','hint_level_used','id','item_id','ordinal','selection_reason','session_id','skill_id','source_family_id_snapshot','task_set_member_ordinal','task_set_version_id']::text[],ARRAY['attempt_id','id','item_id','session_id','skill_id','task_set_version_id']::text[]),
  ('public.learning_sessions',ARRAY['academic_context_status','academic_mastery_policy_id','academic_year_id','answered_count','assessment_blueprint_id','assessment_policy_binding_id','assessment_result','class_id','completed_at','correct_count','created_at','curriculum_release_id','governed_unit_id','id','institutional_class_enrollment_id','learning_model_configuration_id','mastery_attempt_number','metadata','mode','model_provenance_status','planned_item_count','provenance_status','runtime_build_id','runtime_provenance_status','school_id','score_percent','source_auth_session_id','started_at','status','student_id','subject_program_id','target_skill_id','teacher_assignment_id','unit_code','updated_at']::text[],ARRAY['academic_mastery_policy_id','academic_year_id','assessment_blueprint_id','assessment_policy_binding_id','class_id','curriculum_release_id','governed_unit_id','id','institutional_class_enrollment_id','learning_model_configuration_id','runtime_build_id','school_id','student_id','subject_program_id','target_skill_id','teacher_assignment_id']::text[]),
  ('public.learning_source_family_exposures',ARRAY['exposed_at','modality','session_item_id','source_family_id','student_id','task_set_version_id']::text[],ARRAY['session_item_id','student_id','task_set_version_id']::text[]),
  ('public.learning_task_set_versions',ARRAY['created_at','curriculum_release_id','id','locale','members','permission_reference','review_reference','reviewed_at','reviewed_by','revocation_reason','revoked_at','source_family_id','source_reference','stimulus','title','unit_id']::text[],ARRAY['curriculum_release_id','id','reviewed_by','unit_id']::text[]),
  ('public.legacy_learning_blueprint_mappings',ARRAY['assessment_blueprint_id','created_at','curriculum_release_id','extension_key','source_configuration_fingerprint','subject_program_id','unit_code_snapshot','unit_id']::text[],ARRAY['assessment_blueprint_id','curriculum_release_id','subject_program_id','unit_id']::text[]),
  ('public.mastery_check_attempts',ARRAY['academic_mastery_policy_id','attempt_number','chapter_mastery_state_id','completed_at','created_at','id','learning_session_id','preceding_required_review_id','provenance_status','result','score_percent','started_at','status']::text[],ARRAY['academic_mastery_policy_id','chapter_mastery_state_id','id','learning_session_id','preceding_required_review_id']::text[]),
  ('public.recommendation_events',ARRAY['action','assessment_blueprint_id','attempt_id','created_at','curriculum_release_id','event_type','id','learning_model_configuration_id','learning_session_id','model_provenance_status','policy_scope','recommendation_instance_id','recommendation_snapshot','state_snapshot','student_id','surface','target_skill_id']::text[],ARRAY['assessment_blueprint_id','attempt_id','curriculum_release_id','id','learning_model_configuration_id','learning_session_id','student_id','target_skill_id']::text[]),
  ('public.remediation_events',ARRAY['context','created_at','error_code','guide_scope','guide_snapshot_id','guide_source_id','guide_version','hint_level','id','item_id','item_template_id','metadata','rendered_content_hy','rendered_strategy_hy','rendered_title_hy','session_id','session_item_id','skill_id','stage','student_id']::text[],ARRAY['guide_snapshot_id','id','item_id','item_template_id','session_id','session_item_id','skill_id','student_id']::text[]),
  ('public.resource_assignment_events',ARRAY['actor_id','assignment_id','created_at','detail','event','id']::text[],ARRAY['actor_id','assignment_id','id']::text[]),
  ('public.resource_assignment_recipients',ARRAY['assignment_id','enrollment_id','student_id']::text[],ARRAY['assignment_id','enrollment_id','student_id']::text[]),
  ('public.resource_assignments',ARRAY['academic_year_id','cancel_reason','canceled_at','class_id','created_at','created_by','curriculum_release_id','id','instructions','material_version_id','recipient_count','recipient_mode','request_hash','request_id','revision','school_id','status','subject_program_id','teacher_assignment_id','unit_id']::text[],ARRAY['academic_year_id','class_id','created_by','curriculum_release_id','id','material_version_id','school_id','subject_program_id','teacher_assignment_id','unit_id']::text[]),
  ('public.student_item_exposure_events',ARRAY['answered_at','assessment_blueprint_id','attempt_id','correct','created_at','curriculum_release_id','family_code','help_used','hint_level_used','id','item_code','item_family_id','item_id','item_template_id','metadata','provenance_status','purpose','response_time_ms','served_at','session_id','session_item_id','student_id','template_code','updated_at','variant_key']::text[],ARRAY['assessment_blueprint_id','attempt_id','curriculum_release_id','id','item_family_id','item_id','item_template_id','session_id','session_item_id','student_id']::text[]),
  ('public.student_skill_mastery_by_release',ARRAY['alpha_evidence','beta_evidence','curriculum_release_id','evidence_count','last_attempt_at','mastery_score','skill_id','status','student_id','updated_at']::text[],ARRAY['curriculum_release_id','skill_id','student_id']::text[]),
  ('public.subject_programs',ARRAY['curriculum_framework_id','effective_from','effective_to','grade_id','id','source_url','status','subject_id','version_label']::text[],ARRAY['curriculum_framework_id','grade_id','id','subject_id']::text[]),
  ('public.supplementary_resource_events',ARRAY['actor_aal','actor_id','created_at','detail','event','id','version_id']::text[],ARRAY['actor_id','id','version_id']::text[]),
  ('public.supplementary_resource_versions',ARRAY['assignment_id','created_at','created_by','curriculum_release_id','definition','file_bytes','file_sha256','fingerprint','id','object_path','provider','published_at','qa','resource_id','status','subject_program_id','unit_id','version_no']::text[],ARRAY['assignment_id','created_by','curriculum_release_id','id','subject_program_id','unit_id']::text[]),
  ('public.teacher_assignments',ARRAY['academic_year_id','class_id','created_at','created_by','end_reason','ended_by','id','school_id','status','subject_program_id','teacher_membership_id','valid_from','valid_to']::text[],ARRAY['academic_year_id','class_id','created_by','ended_by','id','school_id','subject_program_id','teacher_membership_id']::text[]),
  ('public.teacher_task_deliveries',ARRAY['created_at','created_by','curriculum_release_id','id','recipient_count','recipient_mode','request_hash','request_id','task_version_id','teacher_assignment_id','unit_id']::text[],ARRAY['created_by','curriculum_release_id','id','task_version_id','teacher_assignment_id','unit_id']::text[]),
  ('public.teacher_task_delivery_cancellations',ARRAY['actor_id','cancelled_at','delivery_id','reason','request_hash','request_id']::text[],ARRAY['actor_id','delivery_id']::text[]),
  ('public.teacher_task_delivery_events',ARRAY['actor_id','created_at','delivery_id','event','id']::text[],ARRAY['actor_id','delivery_id','id']::text[]),
  ('public.teacher_task_delivery_recipients',ARRAY['delivery_id','enrollment_id','student_id']::text[],ARRAY['delivery_id','enrollment_id','student_id']::text[]),
  ('public.teacher_task_drafts',ARRAY['academic_year_id','class_id','copied_from_id','copied_from_revision','created_at','created_by','curriculum_release_id','definition','id','initial_definition','request_id','revision','school_id','subject_program_id','teacher_assignment_id','unit_id','updated_at']::text[],ARRAY['academic_year_id','class_id','copied_from_id','created_by','curriculum_release_id','id','school_id','subject_program_id','teacher_assignment_id','unit_id']::text[]),
  ('public.teacher_task_response_files',ARRAY['created_at','delivery_id','enrollment_id','file_bytes','file_sha256','format','id','object_path','request_id','status','student_id','upload_lease_until']::text[],ARRAY['delivery_id','enrollment_id','id','student_id']::text[]),
  ('public.teacher_task_review_drafts',ARRAY['review','revision','submission_id','teacher_id','updated_at']::text[],ARRAY['submission_id','teacher_id']::text[]),
  ('public.teacher_task_reviews',ARRAY['draft_revision','id','published_at','request_hash','request_id','review','submission_id','teacher_id','version']::text[],ARRAY['id','submission_id','teacher_id']::text[]),
  ('public.teacher_task_source_files',ARRAY['created_at','created_by','draft_id','file_bytes','file_sha256','id','object_path','request_id','status','upload_lease_until']::text[],ARRAY['created_by','draft_id','id']::text[]),
  ('public.teacher_task_student_work',ARRAY['content','delivery_id','enrollment_id','revision','state','student_id','updated_at']::text[],ARRAY['delivery_id','enrollment_id','student_id']::text[]),
  ('public.teacher_task_submissions',ARRAY['content','delivery_id','enrollment_id','file_id','id','request_hash','request_id','student_id','submitted_at']::text[],ARRAY['delivery_id','enrollment_id','file_id','id','student_id']::text[]),
  ('public.teacher_task_versions',ARRAY['created_at','definition','draft_id','draft_revision','id','source_file_id']::text[],ARRAY['draft_id','id','source_file_id']::text[]),
  ('public.teacher_task_work_events',ARRAY['actor_id','created_at','event','id','submission_id']::text[],ARRAY['actor_id','id','submission_id']::text[]),
  ('public.unit_material_events',ARRAY['aal','actor_id','created_at','detail','event','id','material_version_id']::text[],ARRAY['actor_id','id','material_version_id']::text[]),
  ('public.unit_material_versions',ARRAY['created_at','created_by','curriculum_release_id','definition','fingerprint','id','kind','material_key','qa','review_package','reviewed_at','reviewed_by','sequence_order','status','subject_program_id','unit_id','version_no']::text[],ARRAY['created_by','curriculum_release_id','id','reviewed_by','subject_program_id','unit_id']::text[]),
  ('public.units',ARRAY['code','id','sequence_order','status','subject_program_id','title_en','title_hy']::text[],ARRAY['id','subject_program_id']::text[]),
  ('public.writing_assignment_events',ARRAY['actor_id','assignment_id','created_at','detail','event','id']::text[],ARRAY['actor_id','assignment_id','id']::text[]),
  ('public.writing_assignment_recipients',ARRAY['assignment_id','enrollment_id','student_id']::text[],ARRAY['assignment_id','enrollment_id','student_id']::text[]),
  ('public.writing_assignments',ARRAY['academic_year_id','cancel_reason','canceled_at','class_id','created_at','created_by','curriculum_release_id','id','instructions','recipient_count','recipient_mode','request_hash','request_id','revision','school_id','status','subject_program_id','task_version_id','teacher_assignment_id','unit_id']::text[],ARRAY['academic_year_id','class_id','created_by','curriculum_release_id','id','school_id','subject_program_id','task_version_id','teacher_assignment_id','unit_id']::text[]),
  ('public.written_reviews',ARRAY['assessor_id','change_reason','created_at','criterion_scores','decision','feedback','id','submission_id','supersedes_review_id','teacher_assignment_id','version_no']::text[],ARRAY['assessor_id','id','submission_id','supersedes_review_id','teacher_assignment_id']::text[]),
  ('public.written_submissions',ARRAY['assistance_snapshot','id','response_text','submitted_at','version_no','word_count','work_id']::text[],ARRAY['id','work_id']::text[]),
  ('public.written_task_versions',ARRAY['created_at','curriculum_release_id','definition','id','review_evidence','reviewed_at','reviewed_by','status','subject_program_id','task_key','unit_id','version_no']::text[],ARRAY['curriculum_release_id','id','reviewed_by','subject_program_id','unit_id']::text[]),
  ('public.written_work',ARRAY['academic_year_id','class_id','created_at','current_submission_id','curriculum_release_id','draft_text','enrollment_id','id','revision','school_id','state','student_id','subject_program_id','task_version_id','unit_id','updated_at']::text[],ARRAY['academic_year_id','class_id','current_submission_id','curriculum_release_id','enrollment_id','id','school_id','student_id','subject_program_id','task_version_id','unit_id']::text[])
 ) reviewed(relation_name,column_names,constrained_columns) LOOP
   ct_oid:=to_regclass(ct_expected.relation_name);
   IF ct_oid IS NULL THEN RAISE EXCEPTION 'curriculum_transition_coordination_schema_drift'; END IF;
   SELECT array_agg(a.attname::text ORDER BY a.attname::text COLLATE "C") INTO ct_actual
   FROM pg_catalog.pg_attribute a WHERE a.attrelid=ct_oid AND a.attnum>0 AND NOT a.attisdropped;
   IF ct_actual IS DISTINCT FROM ct_expected.column_names THEN RAISE EXCEPTION 'curriculum_transition_coordination_schema_drift'; END IF;
   SELECT array_agg(DISTINCT a.attname::text COLLATE "C" ORDER BY a.attname::text COLLATE "C") INTO ct_actual
   FROM pg_catalog.pg_constraint c CROSS JOIN LATERAL unnest(c.conkey) k(attnum)
   JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.attnum
   WHERE c.conrelid=ct_oid AND c.contype IN ('p','f');
   IF coalesce(ct_actual,ARRAY[]::text[]) IS DISTINCT FROM ct_expected.constrained_columns
   THEN RAISE EXCEPTION 'curriculum_transition_coordination_schema_drift'; END IF;
 END LOOP;
 FOREACH ct_relation IN ARRAY ARRAY['auth.sessions','auth.users','private.active_curriculum_release_units','private.assessment_presentation_configuration','private.baseline_compatibility_events','private.baseline_compatibility_mappings','private.baseline_compatibility_versions','private.curriculum_work_holds','private.learning_answer_receipts','private.learning_session_item_option_orders','private.mastery_form_selection_bindings','private.mastery_form_serialization_fences','private.teacher_feedback_drafts','private.teacher_feedback_receipts','private.teacher_task_privacy_scopes','public.academic_mastery_policy_activation','public.academic_mastery_policy_versions','public.academic_years','public.assessment_blueprint_items','public.assessment_blueprints','public.assessment_form_items','public.assessment_forms','public.assessment_policy_bindings','public.assessment_pool_curriculum_reconciliations','public.assessment_pool_items','public.assessment_pools','public.attempts','public.chapter_mastery_states','public.chapter_review_cycles','public.chapter_review_item_exposures','public.chapter_review_requirements','public.chapter_review_sessions','public.classes','public.curriculum_reconciliation_runs','public.curriculum_release_gate_checks','public.curriculum_release_item_families','public.curriculum_release_outcomes','public.curriculum_release_reconciliations','public.curriculum_release_skills','public.curriculum_release_units','public.curriculum_releases','public.institutional_class_enrollments','public.institutional_memberships','public.item_answer_keys','public.item_families','public.item_family_curriculum_reconciliations','public.item_misconception_mappings','public.item_options','public.item_versions','public.items','public.learning_assessed_audio','public.learning_audio_deliveries','public.learning_model_configurations','public.learning_model_runtime_bindings','public.learning_response_drafts','public.learning_session_items','public.learning_sessions','public.learning_source_family_exposures','public.learning_task_set_versions','public.legacy_learning_blueprint_mappings','public.mastery_check_attempts','public.misconceptions','public.profiles','public.recommendation_events','public.remediation_events','public.resource_assignment_events','public.resource_assignment_recipients','public.resource_assignments','public.runtime_builds','public.schools','public.student_item_exposure_events','public.student_skill_mastery','public.student_skill_mastery_by_release','public.subject_programs','public.subjects','public.supplementary_resource_events','public.supplementary_resource_versions','public.teacher_assignments','public.teacher_subject_authorizations','public.teacher_task_cleanup_runs','public.teacher_task_deliveries','public.teacher_task_delivery_cancellations','public.teacher_task_delivery_events','public.teacher_task_delivery_recipients','public.teacher_task_drafts','public.teacher_task_erasure_jobs','public.teacher_task_response_files','public.teacher_task_review_drafts','public.teacher_task_reviews','public.teacher_task_source_files','public.teacher_task_storage_deletions','public.teacher_task_student_work','public.teacher_task_submissions','public.teacher_task_versions','public.teacher_task_work_events','public.unit_material_events','public.unit_material_versions','public.units','public.writing_assignment_events','public.writing_assignment_recipients','public.writing_assignments','public.written_reviews','public.written_submissions','public.written_task_versions','public.written_work']::text[] LOOP
   ct_oid:=to_regclass(ct_relation);
   IF ct_oid IS NULL THEN RAISE EXCEPTION 'curriculum_transition_coordination_schema_drift'; END IF;
   EXECUTE format('CREATE TRIGGER "000000_ct_gate_statement" BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON %I.%I FOR EACH STATEMENT EXECUTE FUNCTION private.ct_writer_statement_guard()',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('CREATE TRIGGER "000000_ct_gate_before" BEFORE INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION private.ct_writer_row_guard()',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('CREATE TRIGGER "zzzzzz_ct_gate_after" AFTER INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION private.ct_writer_row_guard()',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "000000_ct_gate_statement"',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "000000_ct_gate_before"',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "zzzzzz_ct_gate_after"',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   IF EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=ct_oid AND NOT t.tgisinternal AND t.tgenabled<>'D'
     AND (((t.tgtype&3)=2 AND (t.tgtype&60)<>0 AND t.tgname::text COLLATE "C"<'000000_ct_gate_statement' COLLATE "C")
       OR ((t.tgtype&3)=3 AND (t.tgtype&60)<>0 AND t.tgname::text COLLATE "C"<'000000_ct_gate_before' COLLATE "C")
       OR ((t.tgtype&3)=1 AND t.tgname::text COLLATE "C">'zzzzzz_ct_gate_after' COLLATE "C")))
   THEN RAISE EXCEPTION 'curriculum_transition_coordination_trigger_order'; END IF;
 END LOOP;
END;$install$;

REVOKE ALL ON FUNCTION private.ct_gate_attest(bigint,boolean),private.ct_gate_global(boolean),
 private.ct_gate_programme(uuid,boolean),private.ct_gate_assert_programmes(uuid[]),
 private.ct_row_programmes(text,jsonb),private.ct_routing_changed(text,jsonb,jsonb),
 private.ct_writer_statement_guard(),private.ct_writer_row_guard()
 FROM PUBLIC,anon,authenticated,service_role;
