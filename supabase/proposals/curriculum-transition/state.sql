-- LOCAL CANDIDATE ONLY: fixed reviewed transition closure and internal digests.
-- Concatenated before transition.template.sql by the local proposal generator.
-- No update/migration registration, remote calls, telemetry or rate-budget rows.
-- All source and learner text stays inside PostgreSQL; only hashes are returned.
-- Locked pool/form/presentation/task-set configuration is pinned for drift only;
-- this does not certify future pool capacity, media or serving availability.
-- The fixed set includes all existing public teacher_task_* tables and private
-- teacher_task_privacy_scopes. A future relation is NOT silently trusted/added.

CREATE OR REPLACE FUNCTION private.curriculum_transition_lock_closure()
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE cw_relation text;
BEGIN
 -- The list is canonical schema.table order. NOWAIT applies to EVERY relation.
 -- An exception rolls back locks from this block; callers must abort the entire
 -- transition on failure, never continue with a partial closure or wait for a
 -- learner lock held by a writer that is itself waiting on one of these tables.
 FOREACH cw_relation IN ARRAY ARRAY[
   'auth.sessions',
   'auth.users',
   'private.active_curriculum_release_units',
   'private.assessment_presentation_configuration',
   'private.baseline_compatibility_events',
   'private.baseline_compatibility_mappings',
   'private.baseline_compatibility_versions',
   'private.curriculum_work_holds',
   'private.learning_answer_receipts',
   'private.learning_session_item_option_orders',
   'private.mastery_form_selection_bindings',
   'private.mastery_form_serialization_fences',
   'private.teacher_feedback_drafts',
   'private.teacher_feedback_receipts',
   'private.teacher_task_privacy_scopes',
   'public.academic_mastery_policy_activation',
   'public.academic_mastery_policy_versions',
   'public.academic_years',
   'public.assessment_blueprint_items',
   'public.assessment_blueprints',
   'public.assessment_form_items',
   'public.assessment_forms',
   'public.assessment_policy_bindings',
   'public.assessment_pool_curriculum_reconciliations',
   'public.assessment_pool_items',
   'public.assessment_pools',
   'public.attempts',
   'public.chapter_mastery_states',
   'public.chapter_review_cycles',
   'public.chapter_review_item_exposures',
   'public.chapter_review_requirements',
   'public.chapter_review_sessions',
   'public.classes',
   'public.curriculum_reconciliation_runs',
   'public.curriculum_release_gate_checks',
   'public.curriculum_release_item_families',
   'public.curriculum_release_outcomes',
   'public.curriculum_release_reconciliations',
   'public.curriculum_release_skills',
   'public.curriculum_release_units',
   'public.curriculum_releases',
   'public.institutional_class_enrollments',
   'public.institutional_memberships',
   'public.item_answer_keys',
   'public.item_families',
   'public.item_family_curriculum_reconciliations',
   'public.item_misconception_mappings',
   'public.item_options',
   'public.item_versions',
   'public.items',
   'public.learning_assessed_audio',
   'public.learning_audio_deliveries',
   'public.learning_model_configurations',
   'public.learning_model_runtime_bindings',
   'public.learning_response_drafts',
   'public.learning_session_items',
   'public.learning_sessions',
   'public.learning_source_family_exposures',
   'public.learning_task_set_versions',
   'public.legacy_learning_blueprint_mappings',
   'public.mastery_check_attempts',
   'public.misconceptions',
   'public.profiles',
   'public.recommendation_events',
   'public.remediation_events',
   'public.resource_assignment_events',
   'public.resource_assignment_recipients',
   'public.resource_assignments',
   'public.runtime_builds',
   'public.schools',
   'public.student_item_exposure_events',
   'public.student_skill_mastery',
   'public.student_skill_mastery_by_release',
   'public.subject_programs',
   'public.subjects',
   'public.supplementary_resource_events',
   'public.supplementary_resource_versions',
   'public.teacher_assignments',
   'public.teacher_subject_authorizations',
   'public.teacher_task_cleanup_runs',
   'public.teacher_task_deliveries',
   'public.teacher_task_delivery_cancellations',
   'public.teacher_task_delivery_events',
   'public.teacher_task_delivery_recipients',
   'public.teacher_task_drafts',
   'public.teacher_task_erasure_jobs',
   'public.teacher_task_response_files',
   'public.teacher_task_review_drafts',
   'public.teacher_task_reviews',
   'public.teacher_task_source_files',
   'public.teacher_task_storage_deletions',
   'public.teacher_task_student_work',
   'public.teacher_task_submissions',
   'public.teacher_task_versions',
   'public.teacher_task_work_events',
   'public.unit_material_events',
   'public.unit_material_versions',
   'public.units',
   'public.writing_assignment_events',
   'public.writing_assignment_recipients',
   'public.writing_assignments',
   'public.written_reviews',
   'public.written_submissions',
   'public.written_task_versions',
   'public.written_work'
 ]::text[] LOOP
   -- DDL/TRUNCATE protection only. Mandatory entry and tuple guards in
   -- coordination.sql provide transaction-scoped DML exclusion.
   EXECUTE pg_catalog.format('LOCK TABLE %I.%I IN ACCESS SHARE MODE NOWAIT',
     pg_catalog.split_part(cw_relation,'.',1),pg_catalog.split_part(cw_relation,'.',2));
 END LOOP;
EXCEPTION WHEN lock_not_available THEN
 RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
END;$function$;

-- Pure enrollment authority observation. This intentionally does not select an
-- active release, claim, learner Auth session or baseline, and takes no row or
-- advisory lock. It matches the collector's normal roster/teacher predicates;
-- the executor separately checks its live actor and the actual release change.
CREATE OR REPLACE FUNCTION private.curriculum_transition_context_active(p_enrollment uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path='' SET timezone='UTC' AS $function$
DECLARE cw_now timestamptz:=clock_timestamp();
BEGIN
 RETURN EXISTS(
   SELECT 1 FROM public.institutional_class_enrollments cw_enrollment
   JOIN public.institutional_memberships cw_student_membership
     ON cw_student_membership.id=cw_enrollment.student_membership_id
     AND cw_student_membership.person_id=cw_enrollment.student_id
     AND cw_student_membership.school_id=cw_enrollment.school_id AND cw_student_membership.role='student'
   JOIN public.teacher_assignments cw_assignment ON cw_assignment.id=cw_enrollment.teacher_assignment_id
     AND (cw_assignment.school_id,cw_assignment.academic_year_id,cw_assignment.class_id,cw_assignment.subject_program_id)
       =(cw_enrollment.school_id,cw_enrollment.academic_year_id,cw_enrollment.class_id,cw_enrollment.subject_program_id)
   JOIN public.institutional_memberships cw_teacher_membership ON cw_teacher_membership.id=cw_assignment.teacher_membership_id
     AND cw_teacher_membership.school_id=cw_enrollment.school_id AND cw_teacher_membership.role='teacher'
   JOIN public.classes cw_class ON cw_class.id=cw_enrollment.class_id
     AND cw_class.school_id=cw_enrollment.school_id AND cw_class.academic_year_id=cw_enrollment.academic_year_id
   JOIN public.academic_years cw_year ON cw_year.id=cw_enrollment.academic_year_id AND cw_year.school_id=cw_enrollment.school_id
   JOIN public.subject_programs cw_programme ON cw_programme.id=cw_enrollment.subject_program_id
     AND (cw_programme.subject_id,cw_programme.grade_id)=(cw_class.subject_id,cw_class.grade_id)
   JOIN public.subjects cw_subject ON cw_subject.id=cw_programme.subject_id
   JOIN public.profiles cw_student_profile ON cw_student_profile.id=cw_enrollment.student_id AND cw_student_profile.role='student'
   JOIN public.profiles cw_teacher_profile ON cw_teacher_profile.id=cw_teacher_membership.person_id AND cw_teacher_profile.role='teacher'
   JOIN auth.users cw_student_auth ON cw_student_auth.id=cw_enrollment.student_id
   JOIN public.teacher_subject_authorizations cw_grant ON cw_grant.school_id=cw_enrollment.school_id
     AND cw_grant.teacher_membership_id=cw_teacher_membership.id AND cw_grant.subject_id=cw_programme.subject_id
     AND cw_grant.status='active'
   WHERE cw_enrollment.id=p_enrollment AND cw_enrollment.status='active'
     AND cw_enrollment.valid_from<=cw_now AND (cw_enrollment.valid_to IS NULL OR cw_enrollment.valid_to>cw_now)
     AND cw_student_membership.status='active' AND cw_student_membership.valid_from<=cw_now
       AND (cw_student_membership.valid_to IS NULL OR cw_student_membership.valid_to>cw_now)
     AND cw_assignment.status='active' AND cw_assignment.valid_from<=cw_now
       AND (cw_assignment.valid_to IS NULL OR cw_assignment.valid_to>cw_now)
     AND cw_teacher_membership.status='active' AND cw_teacher_membership.valid_from<=cw_now
       AND (cw_teacher_membership.valid_to IS NULL OR cw_teacher_membership.valid_to>cw_now)
     AND cw_grant.valid_from<=cw_now AND (cw_grant.valid_to IS NULL OR cw_grant.valid_to>cw_now)
     AND (SELECT count(*) FROM public.teacher_subject_authorizations cw_other_grant
       WHERE cw_other_grant.school_id=cw_enrollment.school_id AND cw_other_grant.teacher_membership_id=cw_teacher_membership.id
         AND cw_other_grant.subject_id=cw_programme.subject_id AND cw_other_grant.status='active')=1
     AND cw_class.is_active AND cw_year.status='active' AND cw_now::date BETWEEN cw_year.starts_on AND cw_year.ends_on
     AND cw_programme.status='published' AND cw_subject.status='published'
     AND (cw_programme.effective_from IS NULL OR cw_programme.effective_from<=cw_now::date)
     AND (cw_programme.effective_to IS NULL OR cw_programme.effective_to>=cw_now::date)
     AND cw_student_profile.account_status='active' AND cw_teacher_profile.account_status='active'
     AND cw_student_auth.deleted_at IS NULL AND (cw_student_auth.banned_until IS NULL OR cw_student_auth.banned_until<=cw_now)
 );
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_state(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE cw_relation text; cw_rows text; cw_count bigint; cw_hash text; cw_entry jsonb;
 cw_relations jsonb:='[]'; cw_history jsonb:='[]'; cw_payload jsonb; cw_history_payload jsonb;
 cw_now timestamptz; cw_enrollment_authority jsonb; cw_release_windows jsonb; cw_upload_leases jsonb;
 cw_derived_authority jsonb; cw_data_payload jsonb; cw_data_hash text;
BEGIN
 IF jsonb_typeof(p_operation) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- The caller supplies the normalized operation: programme, source, target,
 -- unit set, direction, target status and planned grants. It excludes request ID,
 -- actor/session ID, reason and observation time. JSONB canonicalizes object
 -- keys; the caller canonicalizes semantic sets before reaching this helper.
 FOREACH cw_relation IN ARRAY ARRAY[
   'auth.sessions',
   'auth.users',
   'private.active_curriculum_release_units',
   'private.assessment_presentation_configuration',
   'private.baseline_compatibility_events',
   'private.baseline_compatibility_mappings',
   'private.baseline_compatibility_versions',
   'private.curriculum_work_holds',
   'private.learning_answer_receipts',
   'private.learning_session_item_option_orders',
   'private.mastery_form_selection_bindings',
   'private.mastery_form_serialization_fences',
   'private.teacher_feedback_drafts',
   'private.teacher_feedback_receipts',
   'private.teacher_task_privacy_scopes',
   'public.academic_mastery_policy_activation',
   'public.academic_mastery_policy_versions',
   'public.academic_years',
   'public.assessment_blueprint_items',
   'public.assessment_blueprints',
   'public.assessment_form_items',
   'public.assessment_forms',
   'public.assessment_policy_bindings',
   'public.assessment_pool_curriculum_reconciliations',
   'public.assessment_pool_items',
   'public.assessment_pools',
   'public.attempts',
   'public.chapter_mastery_states',
   'public.chapter_review_cycles',
   'public.chapter_review_item_exposures',
   'public.chapter_review_requirements',
   'public.chapter_review_sessions',
   'public.classes',
   'public.curriculum_reconciliation_runs',
   'public.curriculum_release_gate_checks',
   'public.curriculum_release_item_families',
   'public.curriculum_release_outcomes',
   'public.curriculum_release_reconciliations',
   'public.curriculum_release_skills',
   'public.curriculum_release_units',
   'public.curriculum_releases',
   'public.institutional_class_enrollments',
   'public.institutional_memberships',
   'public.item_answer_keys',
   'public.item_families',
   'public.item_family_curriculum_reconciliations',
   'public.item_misconception_mappings',
   'public.item_options',
   'public.item_versions',
   'public.items',
   'public.learning_assessed_audio',
   'public.learning_audio_deliveries',
   'public.learning_model_configurations',
   'public.learning_model_runtime_bindings',
   'public.learning_response_drafts',
   'public.learning_session_items',
   'public.learning_sessions',
   'public.learning_source_family_exposures',
   'public.learning_task_set_versions',
   'public.legacy_learning_blueprint_mappings',
   'public.mastery_check_attempts',
   'public.misconceptions',
   'public.profiles',
   'public.recommendation_events',
   'public.remediation_events',
   'public.resource_assignment_events',
   'public.resource_assignment_recipients',
   'public.resource_assignments',
   'public.runtime_builds',
   'public.schools',
   'public.student_item_exposure_events',
   'public.student_skill_mastery',
   'public.student_skill_mastery_by_release',
   'public.subject_programs',
   'public.subjects',
   'public.supplementary_resource_events',
   'public.supplementary_resource_versions',
   'public.teacher_assignments',
   'public.teacher_subject_authorizations',
   'public.teacher_task_cleanup_runs',
   'public.teacher_task_deliveries',
   'public.teacher_task_delivery_cancellations',
   'public.teacher_task_delivery_events',
   'public.teacher_task_delivery_recipients',
   'public.teacher_task_drafts',
   'public.teacher_task_erasure_jobs',
   'public.teacher_task_response_files',
   'public.teacher_task_review_drafts',
   'public.teacher_task_reviews',
   'public.teacher_task_source_files',
   'public.teacher_task_storage_deletions',
   'public.teacher_task_student_work',
   'public.teacher_task_submissions',
   'public.teacher_task_versions',
   'public.teacher_task_work_events',
   'public.unit_material_events',
   'public.unit_material_versions',
   'public.units',
   'public.writing_assignment_events',
   'public.writing_assignment_recipients',
   'public.writing_assignments',
   'public.written_reviews',
   'public.written_submissions',
   'public.written_task_versions',
   'public.written_work'
 ]::text[] LOOP
   IF cw_relation='auth.users' THEN
     SELECT coalesce(jsonb_agg(jsonb_build_object('id',cw_auth_user.id,'deleted_at',cw_auth_user.deleted_at,
       'banned_until',cw_auth_user.banned_until) ORDER BY cw_auth_user.id),'[]'::jsonb)::text,count(*)
     INTO cw_rows,cw_count FROM auth.users cw_auth_user;
   ELSIF cw_relation='auth.sessions' THEN
     SELECT coalesce(jsonb_agg(jsonb_build_object('id',cw_auth_session.id,'user_id',cw_auth_session.user_id,
       'aal',cw_auth_session.aal,'not_after',cw_auth_session.not_after) ORDER BY cw_auth_session.id),'[]'::jsonb)::text,count(*)
     INTO cw_rows,cw_count FROM auth.sessions cw_auth_session;
   ELSE
     -- Direct relation records are physical rows, so to_jsonb(cw_source)
     -- is non-NULL; NULL columns remain JSON null. The aggregate input
     -- and its C sort key are the same canonical JSONB row text.
     EXECUTE pg_catalog.format(
       'SELECT ''[''||coalesce(string_agg(to_jsonb(cw_source)::text COLLATE "C",'', '' ORDER BY to_jsonb(cw_source)::text COLLATE "C"),'''')||'']'',count(*) FROM %I.%I cw_source',
       pg_catalog.split_part(cw_relation,'.',1),pg_catalog.split_part(cw_relation,'.',2)) INTO cw_rows,cw_count;
   END IF;
   cw_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(cw_rows::text,'UTF8')),'hex');
   cw_entry:=jsonb_build_object('relation',cw_relation,'rowCount',cw_count,'sha256',cw_hash);
   cw_relations:=cw_relations||jsonb_build_array(cw_entry);
   -- Only these existing rows may change under the explicitly approved
   -- transition. New receipt/scope/participant tables are absent from the fixed
   -- list. ALL remaining config, roster, minimal Auth and history rows must stay
   -- byte-for-byte equivalent under this canonical projection.
   IF cw_relation NOT IN ('public.curriculum_releases','private.active_curriculum_release_units',
     'private.baseline_compatibility_mappings','private.baseline_compatibility_events') THEN
     cw_history:=cw_history||jsonb_build_array(cw_entry);
   END IF;
 END LOOP;
 -- Row locks cannot freeze time. Bind deterministic predicate RESULTS, never
 -- the observation clock/xid itself, so the deferred finalizer can detect an
 -- authority/date/lease boundary crossing while the outer transaction is held.
 -- The source/response lease gate applies to every file, pending OR ready: a
 -- in-flight Storage upload must not be treated as quiesced merely by status.
 cw_now:=clock_timestamp();
 SELECT coalesce(jsonb_agg(jsonb_build_object('enrollmentId',cw_enrollment_source.id,
   'active',private.curriculum_transition_context_active(cw_enrollment_source.id)) ORDER BY cw_enrollment_source.id),'[]'::jsonb)
 INTO cw_enrollment_authority FROM public.institutional_class_enrollments cw_enrollment_source;
 SELECT coalesce(jsonb_agg(jsonb_build_object('releaseId',cw_release_source.id,
   'effectiveWindow',(cw_release_source.effective_from IS NULL OR cw_release_source.effective_from<=cw_now::date)
     AND (cw_release_source.effective_to IS NULL OR cw_release_source.effective_to>=cw_now::date)) ORDER BY cw_release_source.id),'[]'::jsonb)
 INTO cw_release_windows FROM public.curriculum_releases cw_release_source;
 SELECT coalesce(jsonb_agg(jsonb_build_object('kind',cw_lease_source.kind,'id',cw_lease_source.id,
   'outstanding',cw_lease_source.upload_lease_until>cw_now) ORDER BY cw_lease_source.kind COLLATE "C",cw_lease_source.id),'[]'::jsonb)
 INTO cw_upload_leases FROM (
   SELECT 'source'::text kind,cw_source_file.id,cw_source_file.upload_lease_until FROM public.teacher_task_source_files cw_source_file
   UNION ALL
   SELECT 'response'::text,cw_response_file.id,cw_response_file.upload_lease_until FROM public.teacher_task_response_files cw_response_file
 ) cw_lease_source;
 cw_derived_authority:=jsonb_build_object('enrollments',cw_enrollment_authority,'releaseEffectiveWindows',cw_release_windows,
   'uploadLeases',cw_upload_leases);
 cw_data_payload:=jsonb_build_object('version','curriculum-transition-data-v1','relations',cw_relations,
   'derivedAuthority',cw_derived_authority);
 cw_data_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(cw_data_payload::text,'UTF8')),'hex');
 cw_payload:=jsonb_build_object('version','curriculum-transition-state-v1','operation',p_operation,'dataSha256',cw_data_hash);
 -- The preservation check intentionally remains ROWS ONLY. A clock-only gate
 -- flip changes dataSha256/sha256 but never rewrites learner history or makes
 -- its row-preservation digest appear to have changed.
 cw_history_payload:=jsonb_build_object('version','curriculum-transition-history-v1','relations',cw_history);
 RETURN jsonb_build_object('sha256',pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(cw_payload::text,'UTF8')),'hex'),
   'dataSha256',cw_data_hash,
   'authoritySha256',pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(cw_derived_authority::text,'UTF8')),'hex'),
   'historySha256',pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(cw_history_payload::text,'UTF8')),'hex'),
   'relationCount',jsonb_array_length(cw_relations));
END;$function$;

REVOKE ALL ON FUNCTION private.curriculum_transition_lock_closure(),
 private.curriculum_transition_state(jsonb),private.curriculum_transition_context_active(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
