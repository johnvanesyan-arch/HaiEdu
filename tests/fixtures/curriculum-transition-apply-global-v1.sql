-- GENERATED LOCAL CANDIDATE ONLY. Not registered in migrations or update plan.
-- Reproduce with scripts/build-curriculum-transition.py --check.
-- Apply after the pinned compatibility/history/unfinished-work candidates.
-- Preview is optimistic and scoped; commit retains its coarse global preservation fence.
-- No scale/performance approval is implied.
-- Standard deferred constraints must remain deferred to the outer COMMIT.
-- Trusted owner DDL/constraint-mode/trigger bypass is outside this app boundary.
-- supabase/baseline/schema.sql: ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- supabase/updates/plan.json: abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql: 67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- supabase/updates/sql/20261124212613_assignment_activity_summary.sql: 297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- supabase/updates/sql/20261128130813_exact_number.sql: 014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- supabase/updates/sql/20261201180239_practice_skill_selection.sql: a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0
-- supabase/proposals/baseline-compatibility/schema.sql: eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- supabase/proposals/baseline-compatibility/consumers.sql: 49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- supabase/proposals/baseline-compatibility/erasure.sql: c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- supabase/proposals/student-history/history.sql: 3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- supabase/proposals/curriculum-work/work.sql: ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- supabase/proposals/curriculum-work/serialization.sql: 9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- state.sql: 9890ffd32caaf8368a5cc7e11452162b255ce2fb641fb6fdd7ae62e2f6bf00fe
-- observe.sql: 971925c029bd46358a059a1037964ba0905d11abce0b210cd1b4edbef1932c52
-- preview.sql: a4374955e58183707986276b0389a7d7e1017ed090473440f3d588b4079334ea
-- transition.template.sql: 2cfdebce0f30e7e9237484c72b7b86dbc93212c16f92a69c9898cf45606bfa5d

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
   EXECUTE pg_catalog.format('LOCK TABLE %I.%I IN EXCLUSIVE MODE NOWAIT',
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


-- LOCAL CANDIDATE: optimistic programme-scoped preview/CAS facts only.
-- No explicit table/row/advisory locks, DML, actor-selected endpoint, or calls
-- to delivery/locking helpers. Ordinary SELECT AccessShare locks still apply.
-- Commit independently acquires its original 105-table global fence, recaptures
-- these facts plus the exact observation, and keeps all three global history/
-- state preservation captures and deferred finalization unchanged.
-- Full canonical observation is bound because optimistic READ COMMITTED reads
-- may be mixed. No single-MVCC-snapshot claim is made; commit must match both.
-- Deliberate omissions: other-programme closed work (even for the same person),
-- Auth session inventory (request actor is checked separately), serialization
-- generations, audit/cleanup journals and unscoped learner mastery counters.
-- They remain protected as-of-COMMIT by the original global preservation guard.
-- Shared presentation/active-policy singletons are genuine common config.

CREATE OR REPLACE FUNCTION private.curriculum_transition_preview_state(p_operation jsonb,p_observation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_context jsonb; ct_relation text; ct_predicate text; ct_projection text;
 ct_rows jsonb; ct_count bigint; ct_entry jsonb; ct_relations jsonb:='[]'; ct_history jsonb:='[]';
 ct_authority jsonb; ct_windows jsonb; ct_leases jsonb; ct_payload jsonb;
BEGIN
 IF jsonb_typeof(p_operation) IS DISTINCT FROM 'object' OR jsonb_typeof(p_observation) IS DISTINCT FROM 'object'
   OR NOT(p_observation ?& ARRAY['blockingReasons','counts','contexts','historicalStudentIds'])
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 WITH
 scope AS (SELECT (p_operation->>'subjectProgramId')::uuid programme,
   ARRAY[(p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid] pair,
   ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(p_operation->'unitIds')) units),
 releases AS MATERIALIZED (SELECT r.id FROM public.curriculum_releases r,scope s WHERE r.subject_program_id=s.programme OR r.id=ANY(s.pair)),
 programs AS (SELECT s.programme id FROM scope s UNION SELECT r.subject_program_id FROM public.curriculum_releases r JOIN releases x ON x.id=r.id),
 subjects AS (SELECT p.subject_id id FROM public.subject_programs p JOIN programs x ON x.id=p.id),
 codes AS (SELECT DISTINCT r.unit_code_snapshot code FROM public.curriculum_release_units r,scope s WHERE r.curriculum_release_id=ANY(s.pair) AND r.unit_id=ANY(s.units)),
 blueprints AS MATERIALIZED (SELECT b.id FROM public.assessment_blueprints b JOIN releases r ON r.id=b.curriculum_release_id),
 pools AS (SELECT DISTINCT b.assessment_pool_id id FROM public.assessment_blueprints b JOIN blueprints x ON x.id=b.id),
 forms AS (SELECT f.id FROM public.assessment_forms f JOIN pools x ON x.id=f.pool_id),
 blueprint_items AS MATERIALIZED (SELECT DISTINCT b.item_id id FROM public.assessment_blueprint_items b JOIN blueprints x ON x.id=b.assessment_blueprint_id),
 raw_session_candidates AS MATERIALIZED (
   SELECT s.id FROM public.learning_sessions s,scope o WHERE s.subject_program_id=o.programme
   UNION SELECT s.id FROM public.learning_sessions s JOIN releases r ON r.id=s.curriculum_release_id
   UNION SELECT s.id FROM public.learning_sessions s JOIN codes c ON c.code=s.unit_code WHERE s.assessment_policy_binding_id IS NULL),
 sessions AS MATERIALIZED (SELECT s.id FROM raw_session_candidates s WHERE private.curriculum_transition_session_in_scope(p_operation,s.id)
   UNION SELECT s.id FROM public.learning_sessions s WHERE s.id IN(SELECT (x->>'sourceSessionId')::uuid FROM jsonb_array_elements(p_observation->'contexts') x WHERE x->>'sourceSessionId' IS NOT NULL)
   UNION SELECT s.id FROM public.learning_sessions s WHERE s.id IN(SELECT (g->>'sourceSessionId')::uuid FROM jsonb_array_elements(p_operation->'plannedGrants') g)
   UNION SELECT s.id FROM public.learning_sessions s JOIN private.baseline_compatibility_mappings m ON m.source_session_id=s.id JOIN releases r ON r.id=m.target_release_id,scope o WHERE m.unit_id=ANY(o.units)),
 session_items AS MATERIALIZED (SELECT i.id FROM public.learning_session_items i JOIN sessions s ON s.id=i.session_id),
 orphan_attempts AS MATERIALIZED (
   SELECT a.id,a.curriculum_release_id,a.assessment_blueprint_id,a.item_id
   FROM public.attempts a LEFT JOIN public.learning_sessions parent ON parent.id=a.learning_session_id
   WHERE a.learning_session_id IS NULL OR parent.id IS NULL),
 orphan_candidates AS MATERIALIZED (
   SELECT a.id FROM orphan_attempts a JOIN releases r ON r.id=a.curriculum_release_id
   UNION SELECT a.id FROM orphan_attempts a JOIN blueprints b ON b.id=a.assessment_blueprint_id
   UNION SELECT a.id FROM orphan_attempts a JOIN blueprint_items b ON b.id=a.item_id),
 attempts AS MATERIALIZED (SELECT a.id FROM public.attempts a JOIN sessions s ON s.id=a.learning_session_id
   UNION SELECT a.id FROM orphan_candidates a WHERE private.curriculum_transition_attempt_in_scope(p_operation,a.id)),
 items AS MATERIALIZED (SELECT id FROM blueprint_items
   UNION SELECT i.item_id FROM public.assessment_pool_items i JOIN pools p ON p.id=i.pool_id
   UNION SELECT i.item_id FROM public.assessment_form_items i JOIN forms f ON f.id=i.form_id
   UNION SELECT i.item_id FROM public.learning_session_items i JOIN session_items x ON x.id=i.id
   UNION SELECT a.item_id FROM public.attempts a JOIN attempts x ON x.id=a.id),
 tasksets AS (SELECT t.id FROM public.learning_task_set_versions t JOIN releases r ON r.id=t.curriculum_release_id),
 families AS (SELECT f.item_family_id id FROM public.curriculum_release_item_families f JOIN releases r ON r.id=f.curriculum_release_id
   UNION SELECT i.item_family_id FROM public.assessment_blueprint_items i JOIN blueprints b ON b.id=i.assessment_blueprint_id
   UNION SELECT i.source_family_id_snapshot FROM public.learning_session_items i JOIN session_items x ON x.id=i.id WHERE i.source_family_id_snapshot IS NOT NULL
   UNION SELECT t.source_family_id FROM public.learning_task_set_versions t JOIN tasksets x ON x.id=t.id),
 misconceptions AS (SELECT DISTINCT m.misconception_id id FROM public.item_misconception_mappings m JOIN items i ON i.id=m.item_id),
 reconciliations AS (SELECT r.id FROM public.curriculum_reconciliation_runs r,scope s WHERE r.subject_program_id=s.programme
   UNION SELECT r.reconciliation_id FROM public.curriculum_release_reconciliations r JOIN releases x ON x.id=r.curriculum_release_id),
 documents AS (SELECT unnest(ARRAY[r.framework_document_id,r.subject_standard_document_id,r.programme_document_id]) id FROM public.curriculum_reconciliation_runs r JOIN reconciliations x ON x.id=r.id),
 policy_bindings AS (SELECT DISTINCT s.assessment_policy_binding_id id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.assessment_policy_binding_id IS NOT NULL
   UNION SELECT b.id FROM public.assessment_policy_bindings b JOIN releases r ON r.id=b.curriculum_release_id
   UNION SELECT b.id FROM public.assessment_policy_bindings b JOIN blueprints x ON x.id=b.assessment_blueprint_id),
 models AS (SELECT b.learning_model_configuration_id id FROM public.learning_model_runtime_bindings b JOIN releases r ON r.id=b.curriculum_release_id
   UNION SELECT s.learning_model_configuration_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.learning_model_configuration_id IS NOT NULL
   UNION SELECT b.learning_model_configuration_id FROM public.assessment_policy_bindings b JOIN policy_bindings x ON x.id=b.id),
 builds AS (SELECT b.runtime_build_id id FROM public.learning_model_runtime_bindings b JOIN releases r ON r.id=b.curriculum_release_id WHERE b.runtime_build_id IS NOT NULL
   UNION SELECT s.runtime_build_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.runtime_build_id IS NOT NULL),
 policies AS (SELECT p.policy_id id FROM public.academic_mastery_policy_activation p
   UNION SELECT b.academic_mastery_policy_id FROM public.assessment_policy_bindings b JOIN policy_bindings x ON x.id=b.id
   UNION SELECT s.academic_mastery_policy_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.academic_mastery_policy_id IS NOT NULL),
 write_assignments AS (SELECT a.id FROM public.writing_assignments a,scope s WHERE a.subject_program_id=s.programme AND a.unit_id=ANY(s.units)),
 resource_assignments AS (SELECT a.id FROM public.resource_assignments a,scope s WHERE a.subject_program_id=s.programme AND a.unit_id=ANY(s.units)),
 work AS MATERIALIZED (SELECT w.id FROM public.written_work w,scope s WHERE
   (w.subject_program_id=s.programme AND w.unit_id=ANY(s.units)) OR w.curriculum_release_id=ANY(s.pair)),
 submissions AS (SELECT x.id FROM public.written_submissions x JOIN work w ON w.id=x.work_id),
 written_tasks AS (SELECT t.id FROM public.written_task_versions t,scope s WHERE t.subject_program_id=s.programme AND t.unit_id=ANY(s.units)
   UNION SELECT w.task_version_id FROM public.written_work w JOIN work x ON x.id=w.id
   UNION SELECT a.task_version_id FROM public.writing_assignments a JOIN write_assignments x ON x.id=a.id),
 deliveries AS MATERIALIZED (SELECT d.id FROM public.teacher_task_deliveries d JOIN releases r ON r.id=d.curriculum_release_id,scope s WHERE d.unit_id=ANY(s.units)),
 custom_drafts AS MATERIALIZED (SELECT d.id FROM public.teacher_task_drafts d,scope s WHERE d.subject_program_id=s.programme AND d.unit_id=ANY(s.units)
   UNION SELECT v.draft_id FROM public.teacher_task_versions v JOIN public.teacher_task_deliveries d ON d.task_version_id=v.id JOIN deliveries x ON x.id=d.id),
 custom_versions AS (SELECT v.id FROM public.teacher_task_versions v JOIN custom_drafts d ON d.id=v.draft_id
   UNION SELECT d.task_version_id FROM public.teacher_task_deliveries d JOIN deliveries x ON x.id=d.id),
 custom_submissions AS (SELECT s.id FROM public.teacher_task_submissions s JOIN deliveries d ON d.id=s.delivery_id),
 materials AS (SELECT m.id FROM public.supplementary_resource_versions m,scope s WHERE m.subject_program_id=s.programme AND m.unit_id=ANY(s.units)
   UNION SELECT a.material_version_id FROM public.resource_assignments a JOIN resource_assignments x ON x.id=a.id),
 enrollments AS MATERIALIZED (SELECT e.id FROM public.institutional_class_enrollments e,scope s WHERE e.subject_program_id=s.programme
   UNION SELECT s.institutional_class_enrollment_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.institutional_class_enrollment_id IS NOT NULL
   UNION SELECT (g->>'enrollmentId')::uuid FROM jsonb_array_elements(p_operation->'plannedGrants') g),
 assignments AS MATERIALIZED (SELECT a.id FROM public.teacher_assignments a,scope s WHERE a.subject_program_id=s.programme
   UNION SELECT e.teacher_assignment_id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id
   UNION SELECT a.teacher_assignment_id FROM public.writing_assignments a JOIN write_assignments x ON x.id=a.id
   UNION SELECT a.teacher_assignment_id FROM public.resource_assignments a JOIN resource_assignments x ON x.id=a.id
   UNION SELECT d.teacher_assignment_id FROM public.teacher_task_drafts d JOIN custom_drafts x ON x.id=d.id),
 teacher_members AS (SELECT DISTINCT a.teacher_membership_id id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),
 memberships AS (SELECT id FROM teacher_members UNION SELECT e.student_membership_id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id),
 people AS (SELECT (h#>>'{}')::uuid id FROM jsonb_array_elements(p_observation->'historicalStudentIds') h WHERE jsonb_typeof(h)='string'
   UNION SELECT e.student_id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id
   UNION SELECT s.student_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id
   UNION SELECT m.person_id FROM public.institutional_memberships m JOIN teacher_members x ON x.id=m.id
   UNION SELECT (g->>'studentId')::uuid FROM jsonb_array_elements(p_operation->'plannedGrants') g),
 schools AS (SELECT e.school_id id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id
   UNION SELECT a.school_id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),
 years AS (SELECT e.academic_year_id id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id
   UNION SELECT a.academic_year_id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),
 classes AS (SELECT e.class_id id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id
   UNION SELECT a.class_id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),
 mastery AS (SELECT m.id FROM public.chapter_mastery_states m JOIN releases r ON r.id=m.curriculum_release_id,scope s WHERE m.unit_code IN(SELECT code FROM codes)),
 reviews AS (SELECT r.id FROM public.chapter_review_sessions r JOIN mastery m ON m.id=r.chapter_mastery_state_id),
 cycles AS (SELECT c.id FROM public.chapter_review_cycles c JOIN mastery m ON m.id=c.chapter_mastery_state_id),
 compat_mappings AS MATERIALIZED (SELECT m.id FROM private.baseline_compatibility_mappings m JOIN releases r ON r.id=m.target_release_id,scope s WHERE m.unit_id=ANY(s.units)),
 compat_versions AS (SELECT v.id FROM private.baseline_compatibility_versions v,scope s WHERE (v.source_release_id=ANY(s.pair) OR v.target_release_id=ANY(s.pair)) AND v.unit_id=ANY(s.units)
   UNION SELECT m.version_id FROM private.baseline_compatibility_mappings m JOIN compat_mappings x ON x.id=m.id
   UNION SELECT (g->>'versionId')::uuid FROM jsonb_array_elements(p_operation->'plannedGrants') g)
 SELECT jsonb_build_object(
 'programme',(p_operation->>'subjectProgramId'), 'units',p_operation->'unitIds',
 'programs',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM programs WHERE id IS NOT NULL),
 'subjects',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM subjects WHERE id IS NOT NULL),
 'releases',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM releases WHERE id IS NOT NULL),
 'blueprints',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM blueprints WHERE id IS NOT NULL),
 'pools',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM pools WHERE id IS NOT NULL),
 'forms',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM forms WHERE id IS NOT NULL),
 'items',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM items WHERE id IS NOT NULL),
 'families',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM families WHERE id IS NOT NULL),
 'misconceptions',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM misconceptions WHERE id IS NOT NULL),
 'reconciliations',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM reconciliations WHERE id IS NOT NULL),
 'documents',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM documents WHERE id IS NOT NULL),
 'models',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM models WHERE id IS NOT NULL),
 'builds',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM builds WHERE id IS NOT NULL),
 'policies',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM policies WHERE id IS NOT NULL),
 'enrollments',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM enrollments WHERE id IS NOT NULL),
 'assignments',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM assignments WHERE id IS NOT NULL),
 'teacherMembers',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM teacher_members WHERE id IS NOT NULL),
 'memberships',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM memberships WHERE id IS NOT NULL),
 'people',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM people WHERE id IS NOT NULL),
 'schools',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM schools WHERE id IS NOT NULL),
 'years',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM years WHERE id IS NOT NULL),
 'classes',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM classes WHERE id IS NOT NULL),
 'sessions',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM sessions WHERE id IS NOT NULL),
 'sessionItems',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM session_items WHERE id IS NOT NULL),
 'attempts',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM attempts WHERE id IS NOT NULL),
 'policyBindings',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM policy_bindings WHERE id IS NOT NULL),
 'work',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM work WHERE id IS NOT NULL),
 'submissions',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM submissions WHERE id IS NOT NULL),
 'writtenTasks',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM written_tasks WHERE id IS NOT NULL),
 'writeAssignments',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM write_assignments WHERE id IS NOT NULL),
 'resourceAssignments',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM resource_assignments WHERE id IS NOT NULL),
 'materials',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM materials WHERE id IS NOT NULL),
 'customDrafts',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM custom_drafts WHERE id IS NOT NULL),
 'customVersions',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM custom_versions WHERE id IS NOT NULL),
 'deliveries',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM deliveries WHERE id IS NOT NULL),
 'customSubmissions',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM custom_submissions WHERE id IS NOT NULL),
 'tasksets',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM tasksets WHERE id IS NOT NULL),
 'mastery',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM mastery WHERE id IS NOT NULL),
 'reviews',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM reviews WHERE id IS NOT NULL),
 'cycles',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM cycles WHERE id IS NOT NULL),
 'compatMappings',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM compat_mappings WHERE id IS NOT NULL),
 'compatVersions',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb) FROM compat_versions WHERE id IS NOT NULL)) INTO ct_context;

 FOREACH ct_relation IN ARRAY ARRAY[
   'auth.users',
   'private.active_curriculum_release_units',
   'private.assessment_presentation_configuration',
   'private.baseline_compatibility_mappings',
   'private.baseline_compatibility_versions',
   'private.curriculum_work_holds',
   'private.learning_answer_receipts',
   'private.learning_session_item_option_orders',
   'private.mastery_form_selection_bindings',
   'private.teacher_feedback_drafts',
   'private.teacher_feedback_receipts',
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
   'public.student_skill_mastery_by_release',
   'public.subject_programs',
   'public.subjects',
   'public.supplementary_resource_events',
   'public.supplementary_resource_versions',
   'public.teacher_assignments',
   'public.teacher_subject_authorizations',
   'public.teacher_task_deliveries',
   'public.teacher_task_delivery_cancellations',
   'public.teacher_task_delivery_events',
   'public.teacher_task_delivery_recipients',
   'public.teacher_task_drafts',
   'public.teacher_task_response_files',
   'public.teacher_task_review_drafts',
   'public.teacher_task_reviews',
   'public.teacher_task_source_files',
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
   'public.written_work']::text[] LOOP
   ct_predicate:=CASE ct_relation
     WHEN 'auth.users' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'people'))::uuid[])$predicate$
     WHEN 'private.active_curriculum_release_units' THEN $predicate$ct_row.unit_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'units'))::uuid[])$predicate$
     WHEN 'private.assessment_presentation_configuration' THEN $predicate$true$predicate$
     WHEN 'private.baseline_compatibility_mappings' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'compatMappings'))::uuid[])$predicate$
     WHEN 'private.baseline_compatibility_versions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'compatVersions'))::uuid[])$predicate$
     WHEN 'private.curriculum_work_holds' THEN $predicate$(ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[]) OR ct_row.writing_work_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'work'))::uuid[]))$predicate$
     WHEN 'private.learning_answer_receipts' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[])$predicate$
     WHEN 'private.learning_session_item_option_orders' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[])$predicate$
     WHEN 'private.mastery_form_selection_bindings' THEN $predicate$ct_row.assessment_policy_binding_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'policyBindings'))::uuid[])$predicate$
     WHEN 'private.teacher_feedback_drafts' THEN $predicate$ct_row.work_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'work'))::uuid[])$predicate$
     WHEN 'private.teacher_feedback_receipts' THEN $predicate$ct_row.work_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'work'))::uuid[])$predicate$
     WHEN 'public.academic_mastery_policy_activation' THEN $predicate$true$predicate$
     WHEN 'public.academic_mastery_policy_versions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'policies'))::uuid[])$predicate$
     WHEN 'public.academic_years' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'years'))::uuid[])$predicate$
     WHEN 'public.assessment_blueprint_items' THEN $predicate$ct_row.assessment_blueprint_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'blueprints'))::uuid[])$predicate$
     WHEN 'public.assessment_blueprints' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'blueprints'))::uuid[])$predicate$
     WHEN 'public.assessment_form_items' THEN $predicate$ct_row.form_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'forms'))::uuid[])$predicate$
     WHEN 'public.assessment_forms' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'forms'))::uuid[])$predicate$
     WHEN 'public.assessment_policy_bindings' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'policyBindings'))::uuid[])$predicate$
     WHEN 'public.assessment_pool_curriculum_reconciliations' THEN $predicate$(ct_row.reconciliation_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'reconciliations'))::uuid[]) OR ct_row.assessment_pool_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'pools'))::uuid[]))$predicate$
     WHEN 'public.assessment_pool_items' THEN $predicate$ct_row.pool_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'pools'))::uuid[])$predicate$
     WHEN 'public.assessment_pools' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'pools'))::uuid[])$predicate$
     WHEN 'public.attempts' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'attempts'))::uuid[])$predicate$
     WHEN 'public.chapter_mastery_states' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'mastery'))::uuid[])$predicate$
     WHEN 'public.chapter_review_cycles' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'cycles'))::uuid[])$predicate$
     WHEN 'public.chapter_review_item_exposures' THEN $predicate$ct_row.chapter_review_session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'reviews'))::uuid[])$predicate$
     WHEN 'public.chapter_review_requirements' THEN $predicate$ct_row.chapter_mastery_state_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'mastery'))::uuid[])$predicate$
     WHEN 'public.chapter_review_sessions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'reviews'))::uuid[])$predicate$
     WHEN 'public.classes' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'classes'))::uuid[])$predicate$
     WHEN 'public.curriculum_reconciliation_runs' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'reconciliations'))::uuid[])$predicate$
     WHEN 'public.curriculum_release_gate_checks' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.curriculum_release_item_families' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.curriculum_release_outcomes' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.curriculum_release_reconciliations' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.curriculum_release_skills' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.curriculum_release_units' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.curriculum_releases' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.institutional_class_enrollments' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'enrollments'))::uuid[])$predicate$
     WHEN 'public.institutional_memberships' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'memberships'))::uuid[])$predicate$
     WHEN 'public.item_answer_keys' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'items'))::uuid[])$predicate$
     WHEN 'public.item_families' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'families'))::uuid[])$predicate$
     WHEN 'public.item_family_curriculum_reconciliations' THEN $predicate$(ct_row.reconciliation_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'reconciliations'))::uuid[]) OR ct_row.item_family_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'families'))::uuid[]))$predicate$
     WHEN 'public.item_misconception_mappings' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'items'))::uuid[])$predicate$
     WHEN 'public.item_options' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'items'))::uuid[])$predicate$
     WHEN 'public.item_versions' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'items'))::uuid[])$predicate$
     WHEN 'public.items' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'items'))::uuid[])$predicate$
     WHEN 'public.learning_assessed_audio' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[])$predicate$
     WHEN 'public.learning_audio_deliveries' THEN $predicate$ct_row.session_item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessionItems'))::uuid[])$predicate$
     WHEN 'public.learning_model_configurations' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'models'))::uuid[])$predicate$
     WHEN 'public.learning_model_runtime_bindings' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.learning_response_drafts' THEN $predicate$ct_row.session_item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessionItems'))::uuid[])$predicate$
     WHEN 'public.learning_session_items' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessionItems'))::uuid[])$predicate$
     WHEN 'public.learning_sessions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[])$predicate$
     WHEN 'public.learning_source_family_exposures' THEN $predicate$ct_row.session_item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessionItems'))::uuid[])$predicate$
     WHEN 'public.learning_task_set_versions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'tasksets'))::uuid[])$predicate$
     WHEN 'public.legacy_learning_blueprint_mappings' THEN $predicate$ct_row.subject_program_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'programs'))::uuid[])$predicate$
     WHEN 'public.mastery_check_attempts' THEN $predicate$(ct_row.chapter_mastery_state_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'mastery'))::uuid[]) OR ct_row.learning_session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[]))$predicate$
     WHEN 'public.misconceptions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'misconceptions'))::uuid[])$predicate$
     WHEN 'public.profiles' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'people'))::uuid[])$predicate$
     WHEN 'public.recommendation_events' THEN $predicate$(ct_row.learning_session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[]) OR ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[]) OR ct_row.attempt_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'attempts'))::uuid[]))$predicate$
     WHEN 'public.remediation_events' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[])$predicate$
     WHEN 'public.resource_assignment_events' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'resourceAssignments'))::uuid[])$predicate$
     WHEN 'public.resource_assignment_recipients' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'resourceAssignments'))::uuid[])$predicate$
     WHEN 'public.resource_assignments' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'resourceAssignments'))::uuid[])$predicate$
     WHEN 'public.runtime_builds' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'builds'))::uuid[])$predicate$
     WHEN 'public.schools' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'schools'))::uuid[])$predicate$
     WHEN 'public.student_item_exposure_events' THEN $predicate$(ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'sessions'))::uuid[]) OR ct_row.attempt_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'attempts'))::uuid[]))$predicate$
     WHEN 'public.student_skill_mastery_by_release' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'releases'))::uuid[])$predicate$
     WHEN 'public.subject_programs' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'programs'))::uuid[])$predicate$
     WHEN 'public.subjects' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'subjects'))::uuid[])$predicate$
     WHEN 'public.supplementary_resource_events' THEN $predicate$ct_row.version_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'materials'))::uuid[])$predicate$
     WHEN 'public.supplementary_resource_versions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'materials'))::uuid[])$predicate$
     WHEN 'public.teacher_assignments' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'assignments'))::uuid[])$predicate$
     WHEN 'public.teacher_subject_authorizations' THEN $predicate$(ct_row.teacher_membership_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'teacherMembers'))::uuid[]) AND ct_row.subject_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'subjects'))::uuid[]))$predicate$
     WHEN 'public.teacher_task_deliveries' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'deliveries'))::uuid[])$predicate$
     WHEN 'public.teacher_task_delivery_cancellations' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'deliveries'))::uuid[])$predicate$
     WHEN 'public.teacher_task_delivery_events' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'deliveries'))::uuid[])$predicate$
     WHEN 'public.teacher_task_delivery_recipients' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'deliveries'))::uuid[])$predicate$
     WHEN 'public.teacher_task_drafts' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customDrafts'))::uuid[])$predicate$
     WHEN 'public.teacher_task_response_files' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'deliveries'))::uuid[])$predicate$
     WHEN 'public.teacher_task_review_drafts' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customSubmissions'))::uuid[])$predicate$
     WHEN 'public.teacher_task_reviews' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customSubmissions'))::uuid[])$predicate$
     WHEN 'public.teacher_task_source_files' THEN $predicate$ct_row.draft_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customDrafts'))::uuid[])$predicate$
     WHEN 'public.teacher_task_student_work' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'deliveries'))::uuid[])$predicate$
     WHEN 'public.teacher_task_submissions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customSubmissions'))::uuid[])$predicate$
     WHEN 'public.teacher_task_versions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customVersions'))::uuid[])$predicate$
     WHEN 'public.teacher_task_work_events' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'customSubmissions'))::uuid[])$predicate$
     WHEN 'public.unit_material_events' THEN $predicate$ct_row.material_version_id IN (SELECT ct_material.id FROM public.unit_material_versions ct_material WHERE ct_material.subject_program_id=($1->>'programme')::uuid AND ct_material.unit_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'units'))::uuid[]))$predicate$
     WHEN 'public.unit_material_versions' THEN $predicate$ct_row.subject_program_id=($1->>'programme')::uuid AND ct_row.unit_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'units'))::uuid[])$predicate$
     WHEN 'public.units' THEN $predicate$ct_row.subject_program_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'programs'))::uuid[])$predicate$
     WHEN 'public.writing_assignment_events' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'writeAssignments'))::uuid[])$predicate$
     WHEN 'public.writing_assignment_recipients' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'writeAssignments'))::uuid[])$predicate$
     WHEN 'public.writing_assignments' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'writeAssignments'))::uuid[])$predicate$
     WHEN 'public.written_reviews' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'submissions'))::uuid[])$predicate$
     WHEN 'public.written_submissions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'submissions'))::uuid[])$predicate$
     WHEN 'public.written_task_versions' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'writtenTasks'))::uuid[])$predicate$
     WHEN 'public.written_work' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->'work'))::uuid[])$predicate$
     ELSE NULL END;
   IF ct_predicate IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
   ct_projection:=CASE ct_relation
     WHEN 'auth.users' THEN 'jsonb_build_object(''id'',ct_row.id,''deleted_at'',ct_row.deleted_at,''banned_until'',ct_row.banned_until)'
     WHEN 'public.profiles' THEN 'jsonb_build_object(''id'',ct_row.id,''role'',ct_row.role,''account_status'',ct_row.account_status)'
     ELSE 'to_jsonb(ct_row)' END;
   EXECUTE format('SELECT coalesce(jsonb_agg(%s ORDER BY (%s)::text COLLATE "C"),''[]''::jsonb),count(*) FROM %I.%I ct_row WHERE %s',
     ct_projection,ct_projection,split_part(ct_relation,'.',1),split_part(ct_relation,'.',2),ct_predicate)
     INTO ct_rows,ct_count USING ct_context;
   ct_entry:=jsonb_build_object('relation',ct_relation,'rowCount',ct_count,
     'sha256',encode(sha256(convert_to(ct_rows::text,'UTF8')),'hex'));
   ct_relations:=ct_relations||jsonb_build_array(ct_entry);
   IF ct_relation=ANY(ARRAY[
     'private.curriculum_work_holds',
     'private.learning_answer_receipts',
     'private.learning_session_item_option_orders',
     'private.mastery_form_selection_bindings',
     'private.teacher_feedback_drafts',
     'private.teacher_feedback_receipts',
     'public.attempts',
     'public.chapter_mastery_states',
     'public.chapter_review_cycles',
     'public.chapter_review_item_exposures',
     'public.chapter_review_requirements',
     'public.chapter_review_sessions',
     'public.learning_assessed_audio',
     'public.learning_audio_deliveries',
     'public.learning_response_drafts',
     'public.learning_session_items',
     'public.learning_sessions',
     'public.learning_source_family_exposures',
     'public.mastery_check_attempts',
     'public.recommendation_events',
     'public.remediation_events',
     'public.student_item_exposure_events',
     'public.student_skill_mastery_by_release',
     'public.teacher_task_reviews',
     'public.teacher_task_student_work',
     'public.teacher_task_submissions',
     'public.teacher_task_work_events',
     'public.written_reviews',
     'public.written_submissions',
     'public.written_work']::text[]) THEN ct_history:=ct_history||jsonb_build_array(ct_entry); END IF;
 END LOOP;
 SELECT coalesce(jsonb_agg(jsonb_build_object('enrollmentId',e.id,
   'active',private.curriculum_transition_context_active(e.id)) ORDER BY e.id),'[]'::jsonb)
 INTO ct_authority FROM public.institutional_class_enrollments e
 WHERE e.id=ANY(ARRAY(SELECT jsonb_array_elements_text(ct_context->'enrollments'))::uuid[]);
 SELECT coalesce(jsonb_agg(jsonb_build_object('releaseId',r.id,
   'effectiveWindow',(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)
     AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date)) ORDER BY r.id),'[]'::jsonb)
 INTO ct_windows FROM public.curriculum_releases r WHERE r.id IN((p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid);
 SELECT coalesce(jsonb_agg(jsonb_build_object('kind',f.kind,'id',f.id,'outstanding',f.upload_lease_until>clock_timestamp())
   ORDER BY f.kind COLLATE "C",f.id),'[]'::jsonb) INTO ct_leases FROM (
     SELECT 'source'::text kind,f.id,f.upload_lease_until FROM public.teacher_task_source_files f
       WHERE f.draft_id=ANY(ARRAY(SELECT jsonb_array_elements_text(ct_context->'customDrafts'))::uuid[])
     UNION ALL SELECT 'response',f.id,f.upload_lease_until FROM public.teacher_task_response_files f
       WHERE f.delivery_id=ANY(ARRAY(SELECT jsonb_array_elements_text(ct_context->'deliveries'))::uuid[])) f;
 ct_payload:=jsonb_build_object('version','curriculum-transition-scoped-cas-v2','operation',p_operation,
   'observation',p_observation,'closureIds',ct_context,'relations',ct_relations,
   'derivedAuthority',jsonb_build_object('enrollments',ct_authority,'releaseWindows',ct_windows,'uploadLeases',ct_leases));
 RETURN jsonb_build_object('sha256',encode(sha256(convert_to(ct_payload::text,'UTF8')),'hex'),
   'historySha256',encode(sha256(convert_to(jsonb_build_object('version','curriculum-transition-preview-history-v2','relations',ct_history)::text,'UTF8')),'hex'));
END;$function$;

REVOKE ALL ON FUNCTION private.curriculum_transition_preview_state(jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;


-- LOCAL CANDIDATE SOURCE. The generator prepends state.sql. Not a migration.
-- RPC return alone is not a committed receipt: its deferred finalizer and all
-- original deferred curriculum constraints must succeed at outer COMMIT.
CREATE TABLE private.curriculum_transition_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL, actor_session_id uuid NOT NULL,
 request_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash~'^[a-f0-9]{64}$'),
 operation jsonb NOT NULL CHECK(jsonb_typeof(operation)='object'),
 counts jsonb NOT NULL CHECK(jsonb_typeof(counts)='object'),
 before_state_sha256 text NOT NULL CHECK(before_state_sha256~'^[a-f0-9]{64}$'),
 post_state_sha256 text NOT NULL CHECK(post_state_sha256~'^[a-f0-9]{64}$'),
 history_sha256 text NOT NULL CHECK(history_sha256~'^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,request_id)
);
CREATE TABLE private.curriculum_transition_participants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 receipt_id uuid NOT NULL REFERENCES private.curriculum_transition_receipts(id),
 student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 enrollment_id uuid, unit_id uuid, source_session_id uuid, mapping_id uuid
);
CREATE INDEX curriculum_transition_participants_student ON private.curriculum_transition_participants(student_id);
CREATE TABLE private.curriculum_transition_scopes (
 backend_pid integer NOT NULL, transaction_id bigint NOT NULL,
 from_release_id uuid NOT NULL, to_release_id uuid NOT NULL,
 from_status text NOT NULL, to_status text NOT NULL,
 PRIMARY KEY(backend_pid,transaction_id)
);
ALTER TABLE private.curriculum_transition_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.curriculum_transition_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.curriculum_transition_scopes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.curriculum_transition_receipts,private.curriculum_transition_participants,
 private.curriculum_transition_scopes FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.guard_curriculum_transition_receipt()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 IF TG_TABLE_NAME='curriculum_transition_participants' AND TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'curriculum_transition_receipt_immutable';
END;$function$;
CREATE TRIGGER curriculum_transition_receipts_immutable BEFORE UPDATE OR DELETE ON private.curriculum_transition_receipts
 FOR EACH ROW EXECUTE FUNCTION private.guard_curriculum_transition_receipt();
CREATE TRIGGER curriculum_transition_participants_immutable BEFORE UPDATE OR DELETE ON private.curriculum_transition_participants
 FOR EACH ROW EXECUTE FUNCTION private.guard_curriculum_transition_receipt();

CREATE OR REPLACE FUNCTION private.guard_curriculum_transition_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE permit private.curriculum_transition_scopes%rowtype; ct_status_changed boolean;
 ct_window_changed boolean; ct_stamp_changed boolean; ct_ever_activated boolean;
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.activated_at IS NOT NULL OR NEW.activated_by IS NOT NULL
   THEN RAISE EXCEPTION 'curriculum_transition_lifecycle_metadata_forbidden'; END IF;
   RETURN NEW;
 END IF;
 ct_status_changed:=NEW.status IS DISTINCT FROM OLD.status;
 ct_window_changed:=(NEW.effective_from,NEW.effective_to) IS DISTINCT FROM (OLD.effective_from,OLD.effective_to);
 ct_stamp_changed:=(NEW.activated_at,NEW.activated_by) IS DISTINCT FROM (OLD.activated_at,OLD.activated_by);
 ct_ever_activated:=OLD.activated_at IS NOT NULL OR OLD.status IN ('pilot','production','retired');
 IF ct_ever_activated AND (ct_window_changed OR ct_stamp_changed)
 THEN RAISE EXCEPTION 'curriculum_transition_lifecycle_metadata_forbidden'; END IF;
 IF NOT ct_status_changed THEN
   IF ct_stamp_changed OR (ct_window_changed AND OLD.status<>'draft')
   THEN RAISE EXCEPTION 'curriculum_transition_lifecycle_metadata_forbidden'; END IF;
   RETURN NEW;
 END IF;
 SELECT * INTO permit FROM private.curriculum_transition_scopes cs
 WHERE cs.backend_pid=pg_backend_pid() AND cs.transaction_id=txid_current();
 IF NOT FOUND OR NOT (
   (NEW.id=permit.from_release_id AND OLD.status=permit.from_status AND NEW.status='retired')
   OR (NEW.id=permit.to_release_id AND OLD.status IN ('draft','retired') AND NEW.status=permit.to_status))
 THEN RAISE EXCEPTION 'curriculum_transition_direct_status_forbidden'; END IF;
 -- Draft dates are prepared before preview. This status executor changes no
 -- effective window. First activation metadata can be stamped only on entry
 -- from an unactivated draft; the original activation trigger runs after this
 -- guard and supplies activated_at. Unknown older activation stays unknown.
 IF ct_window_changed OR (ct_stamp_changed AND NOT
   (NEW.id=permit.to_release_id AND OLD.status='draft' AND OLD.activated_at IS NULL
    AND NEW.status=permit.to_status))
   OR (NEW.id=permit.to_release_id AND OLD.status='retired' AND OLD.activated_at IS NULL)
   OR (NEW.id=permit.to_release_id AND OLD.status='draft' AND (OLD.activated_at IS NOT NULL OR OLD.activated_by IS NOT NULL))
 THEN RAISE EXCEPTION 'curriculum_transition_lifecycle_metadata_forbidden'; END IF;
 RETURN NEW;
END;$function$;
CREATE TRIGGER curriculum_releases_01_transition BEFORE INSERT OR UPDATE OF status,effective_from,effective_to,activated_at,activated_by ON public.curriculum_releases
 FOR EACH ROW EXECUTE FUNCTION private.guard_curriculum_transition_status();

CREATE OR REPLACE FUNCTION private.curriculum_transition_assert_actor(p_actor uuid,p_auth uuid,p_aal text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 PERFORM private.assert_baseline_compatibility_actor(p_actor,p_auth,p_aal,true);
EXCEPTION WHEN raise_exception THEN
 IF SQLERRM='baseline_compatibility_mfa_required' THEN RAISE EXCEPTION 'curriculum_transition_mfa_required'; END IF;
 IF SQLERRM='baseline_compatibility_forbidden' THEN RAISE EXCEPTION 'curriculum_transition_forbidden'; END IF;
 RAISE;
END;$function$;

-- Optimistic preview must not freeze Auth/profile rows or contend with learner
-- advisory keys. Repeat this live read before returning; only commit uses the
-- existing locking assertion and deferred authority revalidation. A preview is
-- advisory and cannot authorize a write, including if authority changes later.
CREATE OR REPLACE FUNCTION private.curriculum_transition_assert_preview_actor(p_actor uuid,p_auth uuid,p_aal text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id JOIN auth.sessions a ON a.user_id=p.id
   WHERE p.id=p_actor AND a.id=p_auth AND p.role::text IN ('admin','content_admin') AND p.account_status='active'
     AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
     AND (a.not_after IS NULL OR a.not_after>clock_timestamp()) AND (p_aal<>'aal2' OR a.aal::text='aal2'))
   OR p_aal IS NULL OR p_aal NOT IN ('aal1','aal2')
 THEN RAISE EXCEPTION 'curriculum_transition_forbidden'; END IF;
 IF p_aal<>'aal2' THEN RAISE EXCEPTION 'curriculum_transition_mfa_required'; END IF;
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_normalize(p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE operation jsonb; grant_row jsonb; grant_rows jsonb:='[]'; ids text[]; key text;
BEGIN
 IF p_action NOT IN ('preview','commit') OR p_action IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR octet_length(p_payload::text)>1048576
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN
   ('subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants','requestId','reason','expectedStateSha256'))
   OR NOT(p_payload ?& ARRAY['subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants'])
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 FOREACH key IN ARRAY ARRAY['subjectProgramId','fromReleaseId','toReleaseId'] LOOP
   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM 'string' OR (p_payload->>key)!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 END LOOP;
 IF jsonb_typeof(p_payload->'direction') IS DISTINCT FROM 'string' OR p_payload->>'direction' NOT IN ('forward','rollback')
   OR jsonb_typeof(p_payload->'targetStatus') IS DISTINCT FROM 'string' OR p_payload->>'targetStatus' NOT IN ('pilot','production')
   OR jsonb_typeof(p_payload->'unitIds') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'unitIds') NOT BETWEEN 1 AND 10000
   OR jsonb_typeof(p_payload->'plannedGrants') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'plannedGrants')>10000
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'unitIds') u WHERE jsonb_typeof(u) IS DISTINCT FROM 'string'
   OR (u#>>'{}')!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 SELECT array_agg(lower(u#>>'{}') ORDER BY lower(u#>>'{}')) INTO ids FROM jsonb_array_elements(p_payload->'unitIds') u;
 IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 FOR grant_row IN SELECT value FROM jsonb_array_elements(p_payload->'plannedGrants') LOOP
   IF jsonb_typeof(grant_row) IS DISTINCT FROM 'object'
     OR NOT(grant_row ?& ARRAY['studentId','enrollmentId','unitId','versionId','fingerprint','sourceSessionId'])
     OR (SELECT count(*) FROM jsonb_object_keys(grant_row))<>6
   THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
   FOREACH key IN ARRAY ARRAY['studentId','enrollmentId','unitId','versionId','sourceSessionId'] LOOP
     IF jsonb_typeof(grant_row->key) IS DISTINCT FROM 'string' OR (grant_row->>key)!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
     THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
   END LOOP;
   IF jsonb_typeof(grant_row->'fingerprint') IS DISTINCT FROM 'string' OR grant_row->>'fingerprint'!~'^[a-f0-9]{64}$'
     OR NOT(lower(grant_row->>'unitId')=ANY(ids)) THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
   grant_rows:=grant_rows||jsonb_build_array(jsonb_build_object('studentId',lower(grant_row->>'studentId'),
     'enrollmentId',lower(grant_row->>'enrollmentId'),'unitId',lower(grant_row->>'unitId'),
     'versionId',lower(grant_row->>'versionId'),'sourceSessionId',lower(grant_row->>'sourceSessionId'),'fingerprint',grant_row->>'fingerprint'));
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(grant_rows) g GROUP BY g->>'studentId',g->>'enrollmentId',g->>'unitId' HAVING count(*)>1)
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 SELECT coalesce(jsonb_agg(g ORDER BY g->>'studentId',g->>'enrollmentId',g->>'unitId'),'[]'::jsonb)
 INTO grant_rows FROM jsonb_array_elements(grant_rows) g;
 operation:=jsonb_build_object('subjectProgramId',lower(p_payload->>'subjectProgramId'),'fromReleaseId',lower(p_payload->>'fromReleaseId'),
   'toReleaseId',lower(p_payload->>'toReleaseId'),'unitIds',to_jsonb(ids),'direction',p_payload->>'direction',
   'targetStatus',p_payload->>'targetStatus','plannedGrants',grant_rows);
 IF p_action='preview' THEN
   IF p_payload ?| ARRAY['requestId','reason','expectedStateSha256'] THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 ELSE
   IF NOT(p_payload ?& ARRAY['requestId','reason','expectedStateSha256'])
     OR jsonb_typeof(p_payload->'requestId') IS DISTINCT FROM 'string'
     OR p_payload->>'requestId'!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
     OR jsonb_typeof(p_payload->'reason') IS DISTINCT FROM 'string' OR char_length(btrim(p_payload->>'reason')) NOT BETWEEN 1 AND 2000
     OR jsonb_typeof(p_payload->'expectedStateSha256') IS DISTINCT FROM 'string' OR p_payload->>'expectedStateSha256'!~'^[a-f0-9]{64}$'
   THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 END IF;
 RETURN operation;
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_receipt_json(p_receipt private.curriculum_transition_receipts)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $function$
 SELECT jsonb_build_object('id',(p_receipt).id,'requestId',(p_receipt).request_id,'scope',(p_receipt).operation,
 'counts',(p_receipt).counts,'beforeStateSha256',(p_receipt).before_state_sha256,'postStateSha256',(p_receipt).post_state_sha256,
 'historySha256',(p_receipt).history_sha256,'createdAt',(p_receipt).created_at);
$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_try_learners(p_operation jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE ct_student uuid; ct_unit text; ct_code text;
BEGIN
 -- Existing writers acquire these keys before their row/table locks. Try them
 -- rather than waiting while this executor owns the coarse table closure.
 FOR ct_student IN
   SELECT DISTINCT ct_ids.student_id FROM (
     SELECT ce.student_id FROM public.institutional_class_enrollments ce WHERE ce.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT ls.student_id FROM public.learning_sessions ls JOIN public.curriculum_releases cr ON cr.id=ls.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT ww.student_id FROM public.written_work ww WHERE ww.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT tr.student_id FROM public.teacher_task_delivery_recipients tr
       JOIN public.teacher_task_deliveries td ON td.id=tr.delivery_id JOIN public.curriculum_releases cr ON cr.id=td.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
   ) ct_ids ORDER BY ct_ids.student_id
 LOOP
   IF NOT pg_try_advisory_xact_lock(hashtextextended('governed-mastery-form:'||ct_student::text,0))
   THEN RAISE EXCEPTION 'curriculum_transition_busy'; END IF;
   FOR ct_unit IN SELECT value#>>'{}' FROM jsonb_array_elements(p_operation->'unitIds') ORDER BY value#>>'{}' LOOP
     IF NOT pg_try_advisory_xact_lock(hashtextextended('governed-diagnostic:'||ct_student::text||':'||
       (p_operation->>'subjectProgramId')||':'||ct_unit,0)) THEN RAISE EXCEPTION 'curriculum_transition_busy'; END IF;
   END LOOP;
   FOR ct_code IN
     SELECT DISTINCT ct_codes.code FROM (
       SELECT ru.unit_code_snapshot code FROM public.curriculum_release_units ru JOIN public.curriculum_releases cr ON cr.id=ru.curriculum_release_id
         WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
       UNION SELECT ls.unit_code FROM public.learning_sessions ls JOIN public.curriculum_releases cr ON cr.id=ls.curriculum_release_id
         WHERE ls.student_id=ct_student AND cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
       UNION SELECT u.code FROM public.units u WHERE u.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     ) ct_codes ORDER BY ct_codes.code
   LOOP
     IF NOT pg_try_advisory_xact_lock(hashtextextended('initial-diagnostic:'||ct_student::text||':'||ct_code,0))
     THEN RAISE EXCEPTION 'curriculum_transition_busy'; END IF;
   END LOOP;
 END LOOP;
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_finalize()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET "TimeZone"='UTC' AS $function$
DECLARE ct_state jsonb;
BEGIN
 -- Deferred until the ordinary outer COMMIT. A caller may not mutate captured
 -- data, revoke the live actor or outwait its MFA session after RPC return.
 PERFORM private.curriculum_transition_assert_actor(NEW.actor_id,NEW.actor_session_id,'aal2');
 ct_state:=private.curriculum_transition_state('{}'::jsonb);
 IF ct_state->>'dataSha256' IS DISTINCT FROM NEW.post_state_sha256
   OR ct_state->>'historySha256' IS DISTINCT FROM NEW.history_sha256
 THEN RAISE EXCEPTION 'curriculum_transition_finalizer_state_changed'; END IF;
 -- Hashing can outlast the actor's session deadline. Recheck after that work,
 -- at the late pre-durable authorization point, rather than relying on the
 -- assertion taken before the capture. This still runs before outer COMMIT.
 PERFORM private.curriculum_transition_assert_actor(NEW.actor_id,NEW.actor_session_id,'aal2');
 RETURN NEW;
END;$function$;
CREATE CONSTRAINT TRIGGER curriculum_transition_receipt_finalizer AFTER INSERT ON private.curriculum_transition_receipts
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.curriculum_transition_finalize();

CREATE OR REPLACE FUNCTION public.service_curriculum_transition(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET "TimeZone"='UTC' AS $function$
DECLARE ct_operation jsonb; ct_state jsonb; ct_after jsonb; ct_observation jsonb; ct_preview jsonb; ct_request_hash text;
 ct_receipt private.curriculum_transition_receipts%rowtype; ct_grant jsonb; ct_result jsonb; ct_context jsonb;
 ct_source_status text; ct_participant text; ct_actual uuid;
 ct_source_header jsonb; ct_target_header jsonb; ct_header jsonb;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'curriculum_transition_isolation_required'; END IF;
 ct_operation:=private.curriculum_transition_normalize(p_action,p_payload);
 IF p_action='preview' THEN
   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);
   ct_observation:=private.curriculum_transition_observe(ct_operation);
   ct_preview:=private.curriculum_transition_preview_state(ct_operation,ct_observation);
   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);
   RETURN jsonb_build_object('version','curriculum-transition-v1','action','preview','readOnly',true,'executionAllowed',false,
     'stateSha256',ct_preview->>'sha256','historySha256',ct_preview->>'historySha256','counts',ct_observation->'counts',
     'blockingReasons',ct_observation->'blockingReasons','ready',jsonb_array_length(ct_observation->'blockingReasons')=0);
 END IF;
 PERFORM private.curriculum_transition_lock_closure();
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 IF p_action='commit' THEN
   ct_request_hash:=encode(sha256(convert_to(jsonb_build_object('operation',ct_operation,
     'expectedStateSha256',p_payload->>'expectedStateSha256','reason',p_payload->>'reason')::text,'UTF8')),'hex');
   SELECT * INTO ct_receipt FROM private.curriculum_transition_receipts rr
     WHERE rr.actor_id=p_actor_id AND rr.request_id=(p_payload->>'requestId')::uuid;
   IF FOUND THEN
     IF ct_receipt.request_hash IS DISTINCT FROM ct_request_hash THEN RAISE EXCEPTION 'curriculum_transition_idempotency_conflict'; END IF;
     PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
     RETURN jsonb_build_object('version','curriculum-transition-v1','action','commit',
       'receipt',private.curriculum_transition_receipt_json(ct_receipt),'idempotent',true);
   END IF;
 END IF;
 PERFORM private.curriculum_transition_try_learners(ct_operation);
 ct_state:=private.curriculum_transition_state(ct_operation);
 ct_observation:=private.curriculum_transition_observe(ct_operation);
 ct_preview:=private.curriculum_transition_preview_state(ct_operation,ct_observation);
 IF ct_preview->>'sha256' IS DISTINCT FROM p_payload->>'expectedStateSha256'
 THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 IF jsonb_array_length(ct_observation->'blockingReasons')<>0 THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
 SELECT to_jsonb(cr) INTO ct_source_header FROM public.curriculum_releases cr WHERE cr.id=(ct_operation->>'fromReleaseId')::uuid;
 SELECT to_jsonb(cr) INTO ct_target_header FROM public.curriculum_releases cr WHERE cr.id=(ct_operation->>'toReleaseId')::uuid;
 ct_source_status:=ct_source_header->>'status';
 INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)
 VALUES(pg_backend_pid(),txid_current(),(ct_operation->>'fromReleaseId')::uuid,(ct_operation->>'toReleaseId')::uuid,ct_source_status,ct_operation->>'targetStatus');
 UPDATE public.curriculum_releases SET status='retired' WHERE id=(ct_operation->>'fromReleaseId')::uuid;
 UPDATE public.curriculum_releases SET status=ct_operation->>'targetStatus',
   activated_by=CASE WHEN activated_at IS NULL THEN p_actor_id ELSE activated_by END
   WHERE id=(ct_operation->>'toReleaseId')::uuid;
 -- Reversal does not rewrite the original activation attribution or any
 -- frozen release header. The new actor belongs to the operation receipt.
 SELECT to_jsonb(cr) INTO ct_header FROM public.curriculum_releases cr WHERE cr.id=(ct_operation->>'fromReleaseId')::uuid;
 IF (ct_header-ARRAY['status','updated_at']) IS DISTINCT FROM (ct_source_header-ARRAY['status','updated_at'])
 THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 SELECT to_jsonb(cr) INTO ct_header FROM public.curriculum_releases cr WHERE cr.id=(ct_operation->>'toReleaseId')::uuid;
 IF (ct_header-ARRAY['status','updated_at','activated_at','activated_by']) IS DISTINCT FROM
      (ct_target_header-ARRAY['status','updated_at','activated_at','activated_by'])
   OR (ct_target_header->>'activated_at' IS NOT NULL AND ct_header->'activated_at' IS DISTINCT FROM ct_target_header->'activated_at')
   OR ct_header->'activated_by' IS DISTINCT FROM (CASE WHEN ct_target_header->>'activated_at' IS NULL
      THEN to_jsonb(p_actor_id) ELSE ct_target_header->'activated_by' END)
   OR ct_header->>'activated_at' IS NULL
 THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 FOR ct_grant IN SELECT value FROM jsonb_array_elements(ct_operation->'plannedGrants') LOOP
   ct_result:=public.service_baseline_compatibility(p_actor_id,p_auth_session_id,p_aal,'grant',
     jsonb_build_object('studentId',ct_grant->>'studentId','enrollmentId',ct_grant->>'enrollmentId',
       'versionId',ct_grant->>'versionId','fingerprint',ct_grant->>'fingerprint',
       'sourceSessionId',ct_grant->>'sourceSessionId','reason',p_payload->>'reason'));
 END LOOP;
 -- Every previously resolved or explicitly planned prerequisite must resolve
 -- through the unchanged real consumer now that the target is active.
 FOR ct_context IN SELECT value FROM jsonb_array_elements(ct_observation->'contexts') LOOP
   IF ct_context->>'sourceSessionId' IS NOT NULL THEN
     ct_actual:=private.scoped_chapter_baseline((ct_context->>'studentId')::uuid,(ct_operation->>'toReleaseId')::uuid,
       (ct_context->>'unitId')::uuid,(ct_context->>'enrollmentId')::uuid);
     IF ct_actual IS DISTINCT FROM (ct_context->>'sourceSessionId')::uuid THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
   END IF;
 END LOOP;
 DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 ct_after:=private.curriculum_transition_state(ct_operation);
 IF ct_after->>'authoritySha256' IS DISTINCT FROM ct_state->>'authoritySha256'
 THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 IF ct_after->>'historySha256' IS DISTINCT FROM ct_state->>'historySha256'
 THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 INSERT INTO private.curriculum_transition_receipts(actor_id,actor_session_id,request_id,request_hash,operation,counts,
   before_state_sha256,post_state_sha256,history_sha256)
 VALUES(p_actor_id,p_auth_session_id,(p_payload->>'requestId')::uuid,ct_request_hash,
   ct_operation-'plannedGrants',ct_observation->'counts',ct_preview->>'sha256',ct_after->>'dataSha256',ct_after->>'historySha256')
 RETURNING * INTO ct_receipt;
 FOR ct_context IN SELECT value FROM jsonb_array_elements(ct_observation->'contexts') LOOP
   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)
   SELECT ct_receipt.id,(ct_context->>'studentId')::uuid,(ct_context->>'enrollmentId')::uuid,(ct_context->>'unitId')::uuid,
     (ct_context->>'sourceSessionId')::uuid,mm.id FROM (SELECT 1) one_row
   LEFT JOIN private.baseline_compatibility_mappings mm ON mm.student_id=(ct_context->>'studentId')::uuid
     AND mm.enrollment_id=(ct_context->>'enrollmentId')::uuid AND mm.unit_id=(ct_context->>'unitId')::uuid
     AND mm.target_release_id=(ct_operation->>'toReleaseId')::uuid AND mm.status='active';
 END LOOP;
 FOR ct_participant IN SELECT value#>>'{}' FROM jsonb_array_elements(ct_observation->'historicalStudentIds') LOOP
   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants pp WHERE pp.receipt_id=ct_receipt.id AND pp.student_id=ct_participant::uuid) THEN
     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(ct_receipt.id,ct_participant::uuid);
   END IF;
 END LOOP;
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 RETURN jsonb_build_object('version','curriculum-transition-v1','action','commit',
   'receipt',private.curriculum_transition_receipt_json(ct_receipt),'idempotent',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'curriculum_transition_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION public.service_curriculum_transition_privacy_counts(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $function$
 SELECT jsonb_build_object('participations',(SELECT count(*) FROM private.curriculum_transition_participants pp WHERE pp.student_id=p_user_id),
 'operationsAsActor',(SELECT count(*) FROM private.curriculum_transition_receipts rr WHERE rr.actor_id=p_user_id));
$function$;

REVOKE ALL ON FUNCTION private.guard_curriculum_transition_receipt(),private.guard_curriculum_transition_status(),
 private.curriculum_transition_assert_actor(uuid,uuid,text),private.curriculum_transition_assert_preview_actor(uuid,uuid,text),
 private.curriculum_transition_normalize(text,jsonb),
 private.curriculum_transition_receipt_json(private.curriculum_transition_receipts),private.curriculum_transition_try_learners(jsonb),
 private.curriculum_transition_finalize(),public.service_curriculum_transition(uuid,uuid,text,text,jsonb),
 public.service_curriculum_transition_privacy_counts(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_curriculum_transition(uuid,uuid,text,text,jsonb),
 public.service_curriculum_transition_privacy_counts(uuid) TO service_role;
