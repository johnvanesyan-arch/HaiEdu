-- GENERATED LOCAL FIRST-INSTALL CANDIDATE ONLY. No migration/update registration.
-- Profile: haiedu-curriculum-transition-managed-auth-origin-v1
-- Reproduce: python3 scripts/build-managed-auth-transition.py --check
-- Replace only the original transition.sql input after the six prerequisite proposals.
-- The caller must install all inputs within one explicit transaction.
-- Six Auth coordination triggers fire in origin/local only; replica-mode Auth writes
-- are outside this profile. Do not claim 315 ALWAYS coordination guards.
-- The other 309 original coordination guards and all extra app ALWAYS guards remain.
-- No Auth ownership/membership/permission change, trigger DROP or existing-guard adoption.
-- No curriculum activation, learner migration, compatibility grant or rate activation.
-- Original qualified proposal inputs and evidence remain unchanged.
-- Source transition.sql sha256=eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2
-- Source coordination.sql sha256=ab0ae89187ce8a884cf92f1723d5d00c62fc6298a98e18ad8b09c1b54d6d7f79

DO $managed_auth_preflight$
DECLARE relation_name text; relation_oid oid; relation_owner text;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY['auth.sessions','auth.users'] LOOP
  SELECT c.oid,r.rolname INTO relation_oid,relation_owner
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_catalog.pg_roles r ON r.oid=c.relowner
  WHERE n.nspname=pg_catalog.split_part(relation_name,'.',1)
    AND c.relname=pg_catalog.split_part(relation_name,'.',2) AND c.relkind='r';
  IF relation_oid IS NULL THEN
   RAISE EXCEPTION 'managed_auth_transition_auth_relation_unavailable';
  END IF;
  IF relation_owner IS DISTINCT FROM 'supabase_auth_admin' THEN
   RAISE EXCEPTION 'managed_auth_transition_auth_owner_drift';
  END IF;
  IF NOT pg_catalog.has_table_privilege(current_user,relation_oid,'TRIGGER') THEN
   RAISE EXCEPTION 'managed_auth_transition_auth_trigger_privilege_required';
  END IF;
  -- First install only. Never replace/drop/reconfigure an existing Auth guard.
  IF EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=relation_oid
    AND t.tgname IN('000000_ct_gate_statement','000000_ct_gate_before','zzzzzz_ct_gate_after')) THEN
   RAISE EXCEPTION 'managed_auth_transition_existing_auth_guard';
  END IF;
 END LOOP;
END;$managed_auth_preflight$;

-- GENERATED LOCAL CANDIDATE ONLY. Not registered in migrations or update plan.
-- Reproduce with scripts/build-curriculum-transition.py --check.
-- Apply after the pinned compatibility/history/unfinished-work candidates.
-- Preview is optimistic; commit uses programme gates and an exact own-write firewall.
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
-- state.sql: 6ed3e43015c36321a18104a37844bbc94d2a170574c685fc168f53086020991e
-- observe.sql: 971925c029bd46358a059a1037964ba0905d11abce0b210cd1b4edbef1932c52
-- preview.sql: 3e40ca56d78e1b4c1983699f0f4fafb484d55ecd3652fa995ba159dea2a65fbf
-- coordination.sql: ab0ae89187ce8a884cf92f1723d5d00c62fc6298a98e18ad8b09c1b54d6d7f79
-- learner-coordination.sql: 6e651e084cb884543a69fb25b931dbdf4ca988eb32ba98f427336a183d3d3cc0
-- answer-links.sql: 36efd24386712e265e494957adb1fac756b83a9c4a4acfcc50d57e835b0c28fb
-- apply-scope.sql: 9420b396768e95969a017fa7c72c04277cb9d559486a24b7586c59a46f5d43a1
-- transition.template.sql: 53995a3eb1cedbea19d10104b4bb59ba554bfb4c383def46b2e39a1eeccf5aa5
-- footprint.sql: bc5d8962e0018f783f0f9452ee20f55794013d8d70b50025b524d4759b415d3d
-- entries.sql: 9613392eee608455a368ea2dd4c39f15d7ea934278a7fb2829ee453c22d0c624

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
-- Commit independently acquires its programme gate, recaptures these facts and
-- the exact observation, and enforces the all-relation own-write firewall.
-- Full canonical observation is bound because optimistic READ COMMITTED reads
-- may be mixed. No single-MVCC-snapshot claim is made; commit must match both.
-- Deliberate omissions: other-programme closed work (even for the same person),
-- Auth session inventory (request actor is checked separately), serialization
-- generations, audit/cleanup journals and unscoped learner mastery counters.
-- The transition cannot write omitted data: the mandatory footprint firewall
-- covers the complete original 105 relations through transaction end.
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
   'historySha256',encode(sha256(convert_to(jsonb_build_object('version','curriculum-transition-preview-history-v2','relations',ct_history)::text,'UTF8')),'hex'),
   -- Additional internal digests do not alter the existing CAS payload/domain
   -- or the public preview. Receipt digest_version dispatches their meaning.
   'dataSha256',encode(sha256(convert_to(jsonb_build_object('version','curriculum-transition-scoped-data-v2','relations',ct_relations,
     'derivedAuthority',jsonb_build_object('enrollments',ct_authority,'releaseWindows',ct_windows,'uploadLeases',ct_leases))::text,'UTF8')),'hex'),
   'preservationHistorySha256',encode(sha256(convert_to(jsonb_build_object('version','curriculum-transition-scoped-preservation-v2','relations',ct_history)::text,'UTF8')),'hex'),
   'authoritySha256',encode(sha256(convert_to(jsonb_build_object('version','curriculum-transition-scoped-authority-v2',
     'enrollments',ct_authority,'releaseWindows',ct_windows,'uploadLeases',ct_leases)::text,'UTF8')),'hex'));
END;$function$;

REVOKE ALL ON FUNCTION private.curriculum_transition_preview_state(jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;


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
   -- Only the two provider-owned Auth tables use ordinary origin/local firing.
   -- No Auth ALTER TABLE or owner/role change is performed by this profile.
   IF ct_relation NOT IN('auth.sessions','auth.users') THEN
   EXECUTE format('ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "000000_ct_gate_statement"',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "000000_ct_gate_before"',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   EXECUTE format('ALTER TABLE %I.%I ENABLE ALWAYS TRIGGER "zzzzzz_ct_gate_after"',split_part(ct_relation,'.',1),split_part(ct_relation,'.',2));
   END IF;
   IF (SELECT count(*) FROM pg_catalog.pg_trigger t WHERE t.tgrelid=ct_oid
     AND NOT t.tgisinternal
     AND t.tgenabled=CASE WHEN ct_relation IN('auth.sessions','auth.users') THEN 'O'::"char" ELSE 'A'::"char" END
     AND ((t.tgname='000000_ct_gate_statement' AND t.tgtype=62)
       OR (t.tgname='000000_ct_gate_before' AND t.tgtype=31)
       OR (t.tgname='zzzzzz_ct_gate_after' AND t.tgtype=29)))<>3
   THEN RAISE EXCEPTION 'managed_auth_transition_guard_profile_drift'; END IF;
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


-- LOCAL PROPOSAL ONLY. Mandatory exclusion for two unscoped learner resources.
-- This changes no mastery arithmetic, mirror write, exposure or generation.
-- The enclosing fixed105 guard MUST check the own-APPLY footprint first.
-- Shared form/item/pool kinds, DELETE and identity/routing changes stay global.

CREATE TABLE private.ct_learner_row_attestations (
 backend_pid integer NOT NULL,
 transaction_id bigint NOT NULL,
 trigger_depth integer NOT NULL CHECK(trigger_depth>0),
 relation_name text NOT NULL CHECK(relation_name IN
   ('public.student_skill_mastery','private.mastery_form_serialization_fences')),
 advisory_key bigint NOT NULL,
 PRIMARY KEY(backend_pid,transaction_id,trigger_depth,relation_name,advisory_key)
);
ALTER TABLE private.ct_learner_row_attestations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ct_learner_row_attestations FROM PUBLIC,anon,authenticated,service_role;

-- Entry/APPLY callers use this before context validation and existing blocking
-- learner locks. Keep the old learner key so same-person programmes serialize.
-- No learner key is added to the durable programme-gate registry: row proof is
-- transient below, and this helper grants exclusion only, never write authority.
CREATE OR REPLACE FUNCTION private.ct_gate_learner(p_learner uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_key bigint;
BEGIN
 IF p_learner IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 PERFORM private.ct_gate_global(false);
 ct_key:=hashtextextended('governed-mastery-form:'||p_learner::text,0);
 -- Unconditional xact acquisition: a session advisory lock or pg_locks row
 -- cannot stand in for the transaction-lifetime exclusion required here.
 IF NOT pg_try_advisory_xact_lock(ct_key)
 THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03'; END IF;
END;$function$;

-- TRUE means that this exact ordinary row mutation is handled by a learner
-- resource key. FALSE leaves all existing global-fallback/routing logic intact.
-- In particular, this callback must never run before the APPLY footprint check.
CREATE OR REPLACE FUNCTION private.ct_learner_resource_guard(
 p_relation text,p_op text,p_old jsonb,p_new jsonb,p_stage text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_learner uuid; ct_skill uuid; ct_key bigint; ct_global_key bigint;
 ct_global_exclusive boolean:=false;
 ct_depth integer:=pg_trigger_depth();
BEGIN
 IF p_stage IS NULL OR p_stage NOT IN ('before','after')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF p_op IS NULL OR p_op NOT IN ('INSERT','UPDATE') OR ct_depth<=0
   OR jsonb_typeof(p_new) IS DISTINCT FROM 'object'
 THEN RETURN false; END IF;
 IF p_op='UPDATE' AND jsonb_typeof(p_old) IS DISTINCT FROM 'object'
 THEN RETURN false; END IF;

 IF p_relation='public.student_skill_mastery' THEN
   IF jsonb_typeof(p_new->'student_id') IS DISTINCT FROM 'string'
     OR jsonb_typeof(p_new->'skill_id') IS DISTINCT FROM 'string'
     OR (p_op='UPDATE' AND (p_old->'student_id',p_old->'skill_id')
       IS DISTINCT FROM (p_new->'student_id',p_new->'skill_id'))
   THEN RETURN false; END IF;
   BEGIN
     ct_learner:=(p_new->>'student_id')::uuid;
     ct_skill:=(p_new->>'skill_id')::uuid;
   EXCEPTION WHEN invalid_text_representation THEN RETURN false;
   END;
 ELSIF p_relation='private.mastery_form_serialization_fences' THEN
   IF p_new->>'fence_kind' IS DISTINCT FROM 'learner'
     OR jsonb_typeof(p_new->'entity_id') IS DISTINCT FROM 'string'
     OR (p_op='UPDATE' AND (p_old->'fence_kind',p_old->'entity_id')
       IS DISTINCT FROM (p_new->'fence_kind',p_new->'entity_id'))
   THEN RETURN false; END IF;
   BEGIN ct_learner:=(p_new->>'entity_id')::uuid;
   EXCEPTION WHEN invalid_text_representation THEN RETURN false;
   END;
 ELSE RETURN false;
 END IF;

 -- G-S stabilizes the identity catalogue for the ordinary BEFORE path. AFTER
 -- must not acquire a missing lock. Its matching BEFORE proof already owns G-S.
 IF p_stage='before' THEN PERFORM private.ct_gate_global(false);
 ELSE
   ct_global_key:=hashtextextended('haiedu-curriculum-transition-global-writer-v1',0);
   SELECT ct_global_key=ANY(g.exclusive_keys) INTO ct_global_exclusive
   FROM private.ct_gate_registry g
     WHERE g.backend_pid=pg_backend_pid() AND g.transaction_id=txid_current()
       AND (ct_global_key=ANY(g.shared_keys) OR ct_global_key=ANY(g.exclusive_keys));
   IF NOT FOUND
   THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=ct_learner)
 THEN RETURN false; END IF;
 ct_key:=hashtextextended('governed-mastery-form:'||ct_learner::text,0);
 IF p_stage='before' THEN
   PERFORM private.ct_gate_learner(ct_learner);
   -- Record only after actual unconditional transaction-lock acquisition.
   INSERT INTO private.ct_learner_row_attestations(
     backend_pid,transaction_id,trigger_depth,relation_name,advisory_key)
   VALUES(pg_backend_pid(),txid_current(),ct_depth,p_relation,ct_key)
   ON CONFLICT(backend_pid,transaction_id,trigger_depth,relation_name,advisory_key) DO NOTHING;
 ELSE
   -- Existing global-X exclusion is stronger than the learner resource key.
   -- It also covers an early unknown/global row later stamped to a known owner.
   IF ct_global_exclusive THEN RETURN true; END IF;
   IF NOT EXISTS(SELECT 1 FROM private.ct_learner_row_attestations a
     WHERE a.backend_pid=pg_backend_pid() AND a.transaction_id=txid_current()
       AND a.trigger_depth=ct_depth AND a.relation_name=p_relation AND a.advisory_key=ct_key)
   THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 END IF;
 RETURN true;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_learner_resource_final_before()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
 SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_old jsonb; ct_new jsonb;
BEGIN
 IF TG_LEVEL<>'ROW' OR TG_WHEN<>'BEFORE' OR TG_OP NOT IN ('INSERT','UPDATE')
   OR ct_relation NOT IN ('public.student_skill_mastery','private.mastery_form_serialization_fences')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF TG_OP='UPDATE' THEN ct_old:=to_jsonb(OLD); END IF;
 ct_new:=to_jsonb(NEW);
 -- This MUST precede the resource exception, including for a coarse writer.
 PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'before');
 -- Verification only, before this row is stored or a later row can mint proof.
 -- Do not call the ordinary BEFORE guard here: it could acquire a late key.
 IF private.ct_learner_resource_guard(ct_relation,TG_OP,ct_old,ct_new,'after') IS DISTINCT FROM true
 THEN PERFORM private.ct_gate_assert_programmes(NULL::uuid[]); END IF;
 RETURN NEW;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_learner_resource_statement_cleanup()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF TG_LEVEL<>'STATEMENT' OR TG_WHEN<>'AFTER'
   OR (TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME) NOT IN
     ('public.student_skill_mastery','private.mastery_form_serialization_fences')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- The same depth is used by this statement's BEFORE/AFTER row guards. Nested
 -- trigger SQL runs deeper and must not erase its caller's proof. Cleanup also
 -- removes BEFORE-INSERT proof for ON CONFLICT DO NOTHING's skipped rows.
 -- Relation identity preserves same-depth proofs for the OTHER resource table.
 -- Same-table sibling data-modifying CTEs may share depth: an early sibling
 -- cleanup can conservatively refuse a later AFTER proof, never admit a write.
 DELETE FROM private.ct_learner_row_attestations a
 WHERE a.backend_pid=pg_backend_pid() AND a.transaction_id=txid_current()
   AND a.trigger_depth=pg_trigger_depth()
   AND a.relation_name=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME;
 RETURN NULL;
END;$function$;

CREATE TRIGGER "zzzzzy_ct_learner_cleanup"
 AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.student_skill_mastery
 FOR EACH STATEMENT EXECUTE FUNCTION private.ct_learner_resource_statement_cleanup();
CREATE TRIGGER "zzzzzy_ct_learner_cleanup"
 AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON private.mastery_form_serialization_fences
 FOR EACH STATEMENT EXECUTE FUNCTION private.ct_learner_resource_statement_cleanup();
ALTER TABLE public.student_skill_mastery ENABLE ALWAYS TRIGGER "zzzzzy_ct_learner_cleanup";
ALTER TABLE private.mastery_form_serialization_fences ENABLE ALWAYS TRIGGER "zzzzzy_ct_learner_cleanup";

DO $install_learner_final_before$
DECLARE ct_relation text; ct_columns text[]; ct_oid regclass; ct_count integer;
BEGIN
 FOREACH ct_relation IN ARRAY ARRAY['public.student_skill_mastery',
   'private.mastery_form_serialization_fences']::text[] LOOP
   ct_oid:=to_regclass(ct_relation);
   ct_columns:=CASE ct_relation WHEN 'public.student_skill_mastery' THEN ARRAY['student_id','skill_id']::text[]
     ELSE ARRAY['fence_kind','entity_id']::text[] END;
   SELECT count(*) INTO ct_count FROM pg_catalog.pg_attribute a
   WHERE a.attrelid=ct_oid AND a.attnum>0 AND NOT a.attisdropped AND a.attname::text=ANY(ct_columns)
     AND a.attgenerated='' AND a.attidentity='';
   -- Generated owner values are not available in their final form to BEFORE
   -- triggers, so they cannot participate in this early exclusion protocol.
   IF ct_oid IS NULL OR ct_count<>cardinality(ct_columns)
   THEN RAISE EXCEPTION 'curriculum_transition_learner_resource_schema_drift'; END IF;
   EXECUTE format('CREATE TRIGGER "zzzzzy_ct_learner_final_before" BEFORE INSERT OR UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION private.ct_learner_resource_final_before()',ct_relation);
   EXECUTE format('ALTER TABLE %s ENABLE ALWAYS TRIGGER "zzzzzy_ct_learner_final_before"',ct_relation);
   IF EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=ct_oid AND t.tgenabled<>'D'
     AND (t.tgtype&3)=3 AND t.tgname::text COLLATE "C">'zzzzzy_ct_learner_final_before' COLLATE "C")
   THEN RAISE EXCEPTION 'curriculum_transition_learner_resource_trigger_order'; END IF;
 END LOOP;
END;$install_learner_final_before$;

REVOKE ALL ON FUNCTION private.ct_gate_learner(uuid),
 private.ct_learner_resource_guard(text,text,jsonb,jsonb,text),
 private.ct_learner_resource_final_before(),
 private.ct_learner_resource_statement_cleanup()
 FROM PUBLIC,anon,authenticated,service_role;


-- LOCAL PROPOSAL ONLY: non-owning result backlinks for existing native answers.
-- This helper acquires no gates, grants no authority and performs no writes.
-- The caller must first enforce the unchanged APPLY footprint firewall, then
-- independently resolve OLD/NEW ownership and verify its already-held gates.
-- All other routing changes retain the ordinary global-exclusive policy.

CREATE OR REPLACE FUNCTION private.ct_answer_link_update_safe(
 p_relation text,p_old jsonb,p_new jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
 SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_keys text[]; ct_key text; ct_pointer uuid; ct_old_pointer uuid; ct_new_pointer uuid;
 ct_session public.learning_sessions%rowtype; ct_item public.learning_session_items%rowtype;
 ct_attempt public.attempts%rowtype; ct_state public.chapter_mastery_states%rowtype;
 ct_mastery public.mastery_check_attempts%rowtype; ct_review public.chapter_review_sessions%rowtype;
 ct_scope uuid[]; ct_related_scope uuid[];
BEGIN
 IF jsonb_typeof(p_old) IS DISTINCT FROM 'object' OR jsonb_typeof(p_new) IS DISTINCT FROM 'object'
 THEN RETURN false; END IF;
 CASE p_relation
 WHEN 'public.learning_session_items' THEN
   -- Exact current coordination routing array, excluding attempt_id only.
   ct_keys:=ARRAY['id','item_id','session_id','skill_id','task_set_version_id'];
 WHEN 'public.student_item_exposure_events' THEN
   -- Exact current coordination routing array, excluding attempt_id only.
   ct_keys:=ARRAY['assessment_blueprint_id','curriculum_release_id','id','item_family_id',
     'item_id','item_template_id','session_id','session_item_id','student_id'];
 WHEN 'public.chapter_review_requirements' THEN
   -- Exact reviewed PK/FK routing array, excluding the qualifying result link.
   ct_keys:=ARRAY['chapter_mastery_state_id','id','originating_mastery_attempt_id'];
 ELSE RETURN false;
 END CASE;
 FOREACH ct_key IN ARRAY ct_keys LOOP
   IF p_old->ct_key IS DISTINCT FROM p_new->ct_key THEN RETURN false; END IF;
 END LOOP;

 IF p_relation IN ('public.learning_session_items','public.student_item_exposure_events') THEN
   -- One-way fill only. Clearing or replacing an existing attempt stays global.
   IF p_old->>'attempt_id' IS NOT NULL OR p_new->>'attempt_id' IS NULL THEN RETURN false; END IF;
   ct_pointer:=(p_new->>'attempt_id')::uuid;
   SELECT * INTO ct_attempt FROM public.attempts WHERE id=ct_pointer;
   IF NOT FOUND THEN RETURN false; END IF;
   SELECT * INTO ct_session FROM public.learning_sessions WHERE id=(p_new->>'session_id')::uuid;
   IF NOT FOUND THEN RETURN false; END IF;
   IF ct_session.student_id IS NULL OR ct_session.assessment_blueprint_id IS NULL
     OR ct_attempt.learning_session_item_id IS NULL
     OR ct_attempt.item_id IS NULL OR ct_attempt.skill_id IS NULL THEN RETURN false; END IF;
   ct_scope:=private.ct_row_programmes('public.learning_sessions',to_jsonb(ct_session));
   IF cardinality(ct_scope) IS DISTINCT FROM 1 THEN RETURN false; END IF;
   IF ct_attempt.learning_session_id IS DISTINCT FROM ct_session.id
     OR ct_attempt.student_id IS DISTINCT FROM ct_session.student_id
     OR ct_attempt.curriculum_release_id IS DISTINCT FROM ct_session.curriculum_release_id
     OR ct_attempt.assessment_blueprint_id IS DISTINCT FROM ct_session.assessment_blueprint_id
   THEN RETURN false; END IF;
   ct_related_scope:=private.ct_row_programmes('public.attempts',to_jsonb(ct_attempt));
   IF ct_related_scope IS DISTINCT FROM ct_scope THEN RETURN false; END IF;

   IF p_relation='public.learning_session_items' THEN
     RETURN p_new->>'id' IS NOT NULL AND p_new->>'item_id' IS NOT NULL
       AND p_new->>'skill_id' IS NOT NULL
       AND ct_attempt.learning_session_item_id IS NOT DISTINCT FROM (p_new->>'id')::uuid
       AND ct_attempt.item_id IS NOT DISTINCT FROM (p_new->>'item_id')::uuid
       AND ct_attempt.skill_id IS NOT DISTINCT FROM (p_new->>'skill_id')::uuid;
   END IF;

   SELECT * INTO ct_item FROM public.learning_session_items WHERE id=(p_new->>'session_item_id')::uuid;
   IF NOT FOUND THEN RETURN false; END IF;
   -- The real recorder links LSI first, then finalizes that exact exposure.
   RETURN ct_item.session_id IS NOT DISTINCT FROM ct_session.id
     AND ct_item.item_id IS NOT DISTINCT FROM (p_new->>'item_id')::uuid
     AND ct_item.attempt_id IS NOT DISTINCT FROM ct_pointer
     AND ct_attempt.learning_session_item_id IS NOT DISTINCT FROM ct_item.id
     AND ct_attempt.item_id IS NOT DISTINCT FROM ct_item.item_id
     AND ct_attempt.skill_id IS NOT DISTINCT FROM ct_item.skill_id
     AND (p_new->>'student_id')::uuid IS NOT DISTINCT FROM ct_session.student_id
     AND (p_new->>'curriculum_release_id')::uuid IS NOT DISTINCT FROM ct_session.curriculum_release_id
     AND (p_new->>'assessment_blueprint_id')::uuid IS NOT DISTINCT FROM ct_session.assessment_blueprint_id;
 END IF;

 ct_old_pointer:=(p_old->>'qualifying_review_session_id')::uuid;
 ct_new_pointer:=(p_new->>'qualifying_review_session_id')::uuid;
 -- Permit setting a missing result or clearing the old same-state result on
 -- the existing mastery-failure UPSERT reset. Never replace one result by another.
 IF (ct_old_pointer IS NULL)=(ct_new_pointer IS NULL) THEN RETURN false; END IF;
 ct_pointer:=coalesce(ct_new_pointer,ct_old_pointer);
 SELECT * INTO ct_state FROM public.chapter_mastery_states
 WHERE id=(p_new->>'chapter_mastery_state_id')::uuid;
 IF NOT FOUND THEN RETURN false; END IF;
 IF ct_state.student_id IS NULL OR ct_state.curriculum_release_id IS NULL THEN RETURN false; END IF;
 ct_scope:=private.ct_row_programmes('public.chapter_mastery_states',to_jsonb(ct_state));
 IF cardinality(ct_scope) IS DISTINCT FROM 1 THEN RETURN false; END IF;
 SELECT * INTO ct_mastery FROM public.mastery_check_attempts
 WHERE id=(p_new->>'originating_mastery_attempt_id')::uuid;
 IF NOT FOUND OR ct_mastery.chapter_mastery_state_id IS DISTINCT FROM ct_state.id THEN RETURN false; END IF;
 SELECT * INTO ct_session FROM public.learning_sessions WHERE id=ct_mastery.learning_session_id;
 IF NOT FOUND OR ct_session.mode IS DISTINCT FROM 'mastery_check'
   OR ct_session.student_id IS DISTINCT FROM ct_state.student_id
   OR ct_session.curriculum_release_id IS DISTINCT FROM ct_state.curriculum_release_id
   OR ct_session.unit_code IS DISTINCT FROM ct_state.unit_code
 THEN RETURN false; END IF;
 ct_related_scope:=private.ct_row_programmes('public.learning_sessions',to_jsonb(ct_session));
 IF ct_related_scope IS DISTINCT FROM ct_scope THEN RETURN false; END IF;
 SELECT * INTO ct_review FROM public.chapter_review_sessions WHERE id=ct_pointer;
 IF NOT FOUND OR ct_review.chapter_mastery_state_id IS DISTINCT FROM ct_state.id
   OR ct_review.review_requirement_id IS DISTINCT FROM (p_new->>'id')::uuid THEN RETURN false; END IF;
 SELECT * INTO ct_session FROM public.learning_sessions WHERE id=ct_review.learning_session_id;
 IF NOT FOUND OR ct_session.mode IS DISTINCT FROM 'chapter_review'
   OR ct_session.student_id IS DISTINCT FROM ct_state.student_id
   OR ct_session.curriculum_release_id IS DISTINCT FROM ct_state.curriculum_release_id
   OR ct_session.unit_code IS DISTINCT FROM ct_state.unit_code
 THEN RETURN false; END IF;
 ct_related_scope:=private.ct_row_programmes('public.chapter_review_sessions',to_jsonb(ct_review));
 RETURN ct_related_scope IS NOT DISTINCT FROM ct_scope;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;$function$;

REVOKE ALL ON FUNCTION private.ct_answer_link_update_safe(text,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Coordination integration snippets (parent owns integration; not executed here):
-- Resolver CASE: review sessions already derive only from their state/session,
-- so these canonical requirement refs introduce no requirement/review cycle.
-- WHEN 'public.chapter_review_requirements' THEN ct_direct:=ARRAY[]::text[];
--   ct_refs:=ARRAY['chapter_mastery_state_id=public.chapter_mastery_states',
--     'originating_mastery_attempt_id=public.mastery_check_attempts',
--     'qualifying_review_session_id=public.chapter_review_sessions']::text[];
-- Routing CASE (all other columns must stay equal in this exception helper):
-- WHEN 'public.chapter_review_requirements' THEN ct_keys:=ARRAY[
--   'chapter_mastery_state_id','id','originating_mastery_attempt_id',
--   'qualifying_review_session_id']::text[];
-- Exact column/PK-FK installation assertion tuple:
-- ('public.chapter_review_requirements',ARRAY['cancelled_at','chapter_mastery_state_id',
--   'created_at','id','originating_mastery_attempt_id','qualifying_review_session_id',
--   'required_after_attempt','required_at','satisfied_at','status']::text[],
--   ARRAY['chapter_mastery_state_id','id','originating_mastery_attempt_id',
--   'qualifying_review_session_id']::text[])


-- LOCAL CANDIDATE ONLY. Gates are mandatory; these row locks additionally
-- handle SQL readers which use FOR UPDATE without performing protected DML.
-- All locks are NOWAIT so tuple/advisory order inversions fail closed.
CREATE OR REPLACE FUNCTION private.curriculum_transition_preflight_actor(p_actor uuid,p_auth uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 PERFORM 1 FROM public.profiles p WHERE p.id=p_actor FOR SHARE NOWAIT;
 PERFORM 1 FROM auth.users u WHERE u.id=p_actor FOR SHARE NOWAIT;
 PERFORM 1 FROM auth.sessions a WHERE a.id=p_auth AND a.user_id=p_actor FOR SHARE NOWAIT;
EXCEPTION WHEN lock_not_available THEN
 RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_preflight_rows(p_operation jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE ct_programme uuid:=(p_operation->>'subjectProgramId')::uuid;
 ct_pair uuid[]:=ARRAY[(p_operation->>'fromReleaseId')::uuid,(p_operation->>'toReleaseId')::uuid];
BEGIN
 -- These headers are read/locked by lifecycle and baseline consumers. Gate
 -- ownership is acquired first, before any actor, context or tuple assertion.
 PERFORM 1 FROM public.subject_programs p WHERE p.id=ct_programme ORDER BY p.id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.curriculum_releases r WHERE r.id=ANY(ct_pair) ORDER BY r.id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.units u WHERE u.id IN(SELECT ru.unit_id FROM public.curriculum_release_units ru
   WHERE ru.curriculum_release_id=ANY(ct_pair)) ORDER BY u.id FOR SHARE NOWAIT;
 -- The active-claim INSERT checks its composite FK on release-unit rows.
 -- Locking public.units alone does not exclude an arbitrary FOR UPDATE reader
 -- of that FK parent, which would otherwise make the nested INSERT wait.
 PERFORM 1 FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(ct_pair)
   ORDER BY ru.curriculum_release_id,ru.unit_id FOR KEY SHARE NOWAIT;
 PERFORM 1 FROM private.active_curriculum_release_units a WHERE a.curriculum_release_id=ANY(ct_pair)
   ORDER BY a.unit_id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.institutional_class_enrollments e WHERE e.subject_program_id=ct_programme
   ORDER BY e.id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.profiles p WHERE p.id IN(SELECT e.student_id FROM public.institutional_class_enrollments e
   WHERE e.subject_program_id=ct_programme) ORDER BY p.id FOR SHARE NOWAIT;
 PERFORM 1 FROM public.schools s WHERE s.id IN(SELECT e.school_id FROM public.institutional_class_enrollments e
   WHERE e.subject_program_id=ct_programme) ORDER BY s.id FOR KEY SHARE NOWAIT;
 PERFORM 1 FROM private.baseline_compatibility_versions v WHERE v.source_release_id=ANY(ct_pair)
   OR v.target_release_id=ANY(ct_pair) ORDER BY v.id FOR SHARE NOWAIT;
 PERFORM 1 FROM private.baseline_compatibility_mappings m WHERE m.target_release_id IN(
   SELECT r.id FROM public.curriculum_releases r WHERE r.subject_program_id=ct_programme)
   ORDER BY m.id FOR UPDATE NOWAIT;
 -- Baseline consumers can lock historical sources as well as declared grants.
 PERFORM 1 FROM public.learning_sessions s WHERE s.subject_program_id=ct_programme
   OR s.curriculum_release_id IN(SELECT r.id FROM public.curriculum_releases r WHERE r.subject_program_id=ct_programme)
   OR s.id IN(SELECT (g->>'sourceSessionId')::uuid FROM jsonb_array_elements(p_operation->'plannedGrants') g)
   ORDER BY s.id FOR SHARE NOWAIT;
EXCEPTION WHEN lock_not_available THEN
 RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_transition_apply_state(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE ct_facts jsonb;
BEGIN
 ct_facts:=private.curriculum_transition_preview_state(p_operation,
   private.curriculum_transition_observe(p_operation));
 RETURN jsonb_build_object('dataSha256',ct_facts->>'dataSha256',
   'historySha256',ct_facts->>'preservationHistorySha256',
   'authoritySha256',ct_facts->>'authoritySha256');
END;$function$;

REVOKE ALL ON FUNCTION private.curriculum_transition_preflight_actor(uuid,uuid),
 private.curriculum_transition_preflight_rows(jsonb),private.curriculum_transition_apply_state(jsonb)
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
 digest_version text NOT NULL DEFAULT 'global-v1' CHECK(digest_version IN ('global-v1','scoped-v2')),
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
DECLARE ct_student uuid; ct_unit text; ct_code text; ct_observed jsonb;
BEGIN
 -- Programme-X and global-S are already held. No writer can introduce a new
 -- operated-programme affiliation while we collect and fence its people.
 -- Include the actual observation's historical population, not just current
 -- rosters/sessions: learner-wide mirrors also serve older assignment/history
 -- populations. Broader release-owned learner rows are conservative additions.
 ct_observed:=private.curriculum_transition_observe(p_operation);
 FOR ct_student IN
   SELECT DISTINCT ct_ids.student_id FROM (
     SELECT value::uuid student_id FROM jsonb_array_elements_text(ct_observed->'historicalStudentIds')
     UNION
     SELECT ce.student_id FROM public.institutional_class_enrollments ce WHERE ce.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT ls.student_id FROM public.learning_sessions ls JOIN public.curriculum_releases cr ON cr.id=ls.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT ww.student_id FROM public.written_work ww WHERE ww.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT tr.student_id FROM public.teacher_task_delivery_recipients tr
       JOIN public.teacher_task_deliveries td ON td.id=tr.delivery_id JOIN public.curriculum_releases cr ON cr.id=td.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT ms.student_id FROM public.chapter_mastery_states ms
       JOIN public.curriculum_releases cr ON cr.id=ms.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT sm.student_id FROM public.student_skill_mastery_by_release sm
       JOIN public.curriculum_releases cr ON cr.id=sm.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT ex.student_id FROM public.student_item_exposure_events ex
       JOIN public.curriculum_releases cr ON cr.id=ex.curriculum_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
     UNION SELECT bm.student_id FROM private.baseline_compatibility_mappings bm
       JOIN public.curriculum_releases cr ON cr.id=bm.target_release_id
       WHERE cr.subject_program_id=(p_operation->>'subjectProgramId')::uuid
   ) ct_ids WHERE ct_ids.student_id IS NOT NULL ORDER BY ct_ids.student_id
 LOOP
   PERFORM private.ct_gate_learner(ct_student);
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
 IF NEW.digest_version='global-v1' THEN
   ct_state:=private.curriculum_transition_state('{}'::jsonb);
 ELSIF NEW.digest_version='scoped-v2' THEN
   ct_state:=private.curriculum_transition_apply_state(NEW.operation||jsonb_build_object('plannedGrants','[]'::jsonb));
 ELSE RAISE EXCEPTION 'curriculum_transition_digest_version_invalid'; END IF;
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
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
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
 PERFORM private.ct_gate_global(false);
 PERFORM private.ct_gate_programme((ct_operation->>'subjectProgramId')::uuid,true);
 PERFORM private.curriculum_transition_lock_closure();
 PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);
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
 PERFORM private.curriculum_transition_preflight_rows(ct_operation);
 ct_observation:=private.curriculum_transition_observe(ct_operation);
 ct_preview:=private.curriculum_transition_preview_state(ct_operation,ct_observation);
 ct_state:=jsonb_build_object('dataSha256',ct_preview->>'dataSha256',
   'historySha256',ct_preview->>'preservationHistorySha256','authoritySha256',ct_preview->>'authoritySha256');
 IF ct_preview->>'sha256' IS DISTINCT FROM p_payload->>'expectedStateSha256'
 THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 IF jsonb_array_length(ct_observation->'blockingReasons')<>0 THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
 SELECT to_jsonb(cr) INTO ct_source_header FROM public.curriculum_releases cr WHERE cr.id=(ct_operation->>'fromReleaseId')::uuid;
 SELECT to_jsonb(cr) INTO ct_target_header FROM public.curriculum_releases cr WHERE cr.id=(ct_operation->>'toReleaseId')::uuid;
 ct_source_status:=ct_source_header->>'status';
 PERFORM private.ct_footprint_begin(ct_operation,p_actor_id,p_auth_session_id,p_aal,p_payload->>'reason');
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
 ct_after:=private.curriculum_transition_apply_state(ct_operation);
 IF ct_after->>'authoritySha256' IS DISTINCT FROM ct_state->>'authoritySha256'
 THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 IF ct_after->>'historySha256' IS DISTINCT FROM ct_state->>'historySha256'
 THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 PERFORM private.ct_footprint_business_done();
 SELECT * INTO ct_receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,
   jsonb_build_object('id',gen_random_uuid(),'actor_id',p_actor_id,'actor_session_id',p_auth_session_id,
     'request_id',p_payload->>'requestId','request_hash',ct_request_hash,'operation',ct_operation-'plannedGrants',
     'counts',ct_observation->'counts','before_state_sha256',ct_preview->>'sha256',
     'post_state_sha256',ct_after->>'dataSha256','history_sha256',ct_after->>'historySha256','digest_version','scoped-v2'));
 PERFORM private.ct_footprint_metadata(to_jsonb(ct_receipt),ct_observation);
 INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,
   before_state_sha256,post_state_sha256,history_sha256,digest_version)
 VALUES(ct_receipt.id,ct_receipt.actor_id,ct_receipt.actor_session_id,ct_receipt.request_id,ct_receipt.request_hash,
   ct_receipt.operation,ct_receipt.counts,ct_receipt.before_state_sha256,ct_receipt.post_state_sha256,ct_receipt.history_sha256,ct_receipt.digest_version)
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
 PERFORM private.ct_footprint_seal();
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


-- LOCAL CANDIDATE ONLY. Exact APPLY write footprint; no deployment/update registration.
-- These private rows contain scope IDs, salted row digests and cardinalities only.
-- Successful sealing removes row digests/cardinalities and retains only its
-- nonpersonal scope marker. The full xid prevents PID reuse or a later
-- transaction from inheriting an old permit.
-- Sealing persists through COMMIT, including SET CONSTRAINTS ... IMMEDIATE.
CREATE TABLE private.ct_footprint_transactions (
 backend_pid integer PRIMARY KEY,
 transaction_id bigint NOT NULL,
 nonce uuid NOT NULL,
 phase text NOT NULL CHECK(phase IN ('applying','metadata','sealed')),
 programme_id uuid NOT NULL,
 from_release_id uuid NOT NULL,
 to_release_id uuid NOT NULL,
 unit_ids uuid[] NOT NULL,
 target_first_activation boolean NOT NULL,
 started_at timestamptz NOT NULL,
 operation_hash text NOT NULL CHECK(operation_hash ~ '^[a-f0-9]{64}$')
);
CREATE TABLE private.ct_footprint_permits (
 backend_pid integer NOT NULL,
 transaction_id bigint NOT NULL,
 relation_name text NOT NULL,
 operation text NOT NULL CHECK(operation IN ('INSERT','UPDATE','DELETE')),
 row_hash text NOT NULL CHECK(row_hash ~ '^[a-f0-9]{64}$'),
 expected integer NOT NULL CHECK(expected > 0),
 observed integer NOT NULL DEFAULT 0 CHECK(observed >= 0 AND observed <= expected),
 PRIMARY KEY(backend_pid,transaction_id,relation_name,operation,row_hash)
);
CREATE TABLE private.ct_footprint_mapping_links (
 backend_pid integer NOT NULL,
 transaction_id bigint NOT NULL,
 mapping_hash text NOT NULL CHECK(mapping_hash ~ '^[a-f0-9]{64}$'),
 event_seen boolean NOT NULL DEFAULT false,
 PRIMARY KEY(backend_pid,transaction_id,mapping_hash)
);
ALTER TABLE private.ct_footprint_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ct_footprint_permits ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ct_footprint_mapping_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ct_footprint_transactions,private.ct_footprint_permits,
 private.ct_footprint_mapping_links FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.ct_footprint_digest(p_value jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE salt uuid;
BEGIN
 SELECT t.nonce INTO salt FROM private.ct_footprint_transactions t
 WHERE t.backend_pid=pg_backend_pid() AND t.transaction_id=txid_current();
 IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 RETURN encode(sha256(convert_to(jsonb_build_object('version','curriculum-transition-footprint-v1',
   'nonce',salt,'value',p_value)::text,'UTF8')),'hex');
END;$function$;

-- Mask only values generated by the unchanged INSERT/default/stamp path. In
-- particular, no ownership, status, evidence, actor, reason or linkage field is
-- silently removed. Release activation attribution is exact; its first clock
-- stamp is checked separately after the original activation trigger has run.
CREATE OR REPLACE FUNCTION private.ct_footprint_row_hash(p_relation text,p_op text,p_old jsonb,p_new jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE old_mask jsonb:=p_old; new_mask jsonb:=p_new; first_activation boolean; target uuid;
BEGIN
 IF p_relation='public.curriculum_releases' THEN
   SELECT t.target_first_activation,t.to_release_id INTO first_activation,target
   FROM private.ct_footprint_transactions t
   WHERE t.backend_pid=pg_backend_pid() AND t.transaction_id=txid_current();
   old_mask:=p_old-'updated_at'; new_mask:=p_new-'updated_at';
   IF first_activation AND p_new->>'id'=target::text THEN new_mask:=new_mask-'activated_at'; END IF;
 ELSIF p_relation='private.baseline_compatibility_mappings' THEN
   new_mask:=p_new-ARRAY['id','created_at'];
 ELSIF p_relation='private.baseline_compatibility_events' THEN
   new_mask:=p_new-ARRAY['id','created_at','mapping_id'];
 ELSIF p_relation='private.curriculum_transition_receipts' THEN
   new_mask:=p_new-'created_at';
 ELSIF p_relation='private.curriculum_transition_participants' THEN
   new_mask:=p_new-'id';
 END IF;
 RETURN private.ct_footprint_digest(jsonb_build_object('relation',p_relation,'operation',p_op,
   'old',old_mask,'new',new_mask));
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_footprint_expect(p_relation text,p_op text,p_old jsonb,p_new jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 INSERT INTO private.ct_footprint_permits(backend_pid,transaction_id,relation_name,operation,row_hash,expected)
 VALUES(pg_backend_pid(),txid_current(),p_relation,p_op,
   private.ct_footprint_row_hash(p_relation,p_op,p_old,p_new),1)
 ON CONFLICT(backend_pid,transaction_id,relation_name,operation,row_hash)
 DO UPDATE SET expected=private.ct_footprint_permits.expected+1;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_footprint_begin(p_operation jsonb,p_actor uuid,p_auth uuid,p_aal text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE source public.curriculum_releases%rowtype; target public.curriculum_releases%rowtype;
 grant_row jsonb; enrollment public.institutional_class_enrollments%rowtype;
 version private.baseline_compatibility_versions%rowtype; old_row jsonb; new_row jsonb; claim record;
 requested_units uuid[]; source_units uuid[]; target_units uuid[]; active_units uuid[];
BEGIN
 IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions t
   WHERE t.backend_pid=pg_backend_pid() AND t.transaction_id=txid_current())
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 SELECT * INTO STRICT source FROM public.curriculum_releases WHERE id=(p_operation->>'fromReleaseId')::uuid;
 SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>'toReleaseId')::uuid;
 SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested_units
 FROM jsonb_array_elements_text(p_operation->'unitIds');
 SELECT array_agg(r.unit_id ORDER BY r.unit_id) INTO source_units
 FROM public.curriculum_release_units r WHERE r.curriculum_release_id=source.id;
 SELECT array_agg(r.unit_id ORDER BY r.unit_id) INTO target_units
 FROM public.curriculum_release_units r WHERE r.curriculum_release_id=target.id;
 SELECT array_agg(a.unit_id ORDER BY a.unit_id) INTO active_units
 FROM private.active_curriculum_release_units a WHERE a.curriculum_release_id=source.id;
 IF source.id=target.id OR source.subject_program_id IS DISTINCT FROM (p_operation->>'subjectProgramId')::uuid
   OR target.subject_program_id IS DISTINCT FROM source.subject_program_id
   OR source.status NOT IN ('pilot','production') OR target.status NOT IN ('draft','retired')
   OR coalesce(p_operation->>'targetStatus','') NOT IN ('pilot','production') OR requested_units IS NULL
   OR requested_units IS DISTINCT FROM source_units OR requested_units IS DISTINCT FROM target_units
   OR requested_units IS DISTINCT FROM active_units
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 -- Per-backend replacement touches only inert older-xid metadata. It never
 -- clears a current transaction's sealed marker, even after early finalization.
 DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();
 DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();
 INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,
   from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)
 VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),'applying',(p_operation->>'subjectProgramId')::uuid,
   source.id,target.id,requested_units,
   target.activated_at IS NULL,clock_timestamp(),repeat('0',64))
 ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,
   phase=excluded.phase,programme_id=excluded.programme_id,from_release_id=excluded.from_release_id,
   to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,
   target_first_activation=excluded.target_first_activation,started_at=excluded.started_at,operation_hash=excluded.operation_hash;
 UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-'plannedGrants')
 WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();

 old_row:=to_jsonb(source);new_row:=old_row||jsonb_build_object('status','retired');
 PERFORM private.ct_footprint_expect('public.curriculum_releases','UPDATE',old_row,new_row);
 old_row:=to_jsonb(target);new_row:=old_row||jsonb_build_object('status',p_operation->>'targetStatus',
   'activated_by',CASE WHEN target.activated_at IS NULL THEN to_jsonb(p_actor) ELSE to_jsonb(target.activated_by) END);
 PERFORM private.ct_footprint_expect('public.curriculum_releases','UPDATE',old_row,new_row);
 FOR claim IN SELECT a.* FROM private.active_curriculum_release_units a
   WHERE a.curriculum_release_id=source.id ORDER BY a.unit_id LOOP
   PERFORM private.ct_footprint_expect('private.active_curriculum_release_units','DELETE',to_jsonb(claim),NULL);
 END LOOP;
 FOR claim IN SELECT r.unit_id,target.id curriculum_release_id FROM public.curriculum_release_units r
   WHERE r.curriculum_release_id=target.id ORDER BY r.unit_id LOOP
   PERFORM private.ct_footprint_expect('private.active_curriculum_release_units','INSERT',NULL,to_jsonb(claim));
 END LOOP;
 new_row:=jsonb_build_object('backend_pid',pg_backend_pid(),'transaction_id',txid_current(),
   'from_release_id',source.id,'to_release_id',target.id,'from_status',source.status,'to_status',p_operation->>'targetStatus');
 PERFORM private.ct_footprint_expect('private.curriculum_transition_scopes','INSERT',NULL,new_row);
 PERFORM private.ct_footprint_expect('private.curriculum_transition_scopes','DELETE',new_row,NULL);

 FOR grant_row IN SELECT value FROM jsonb_array_elements(p_operation->'plannedGrants') LOOP
   SELECT * INTO STRICT enrollment FROM public.institutional_class_enrollments WHERE id=(grant_row->>'enrollmentId')::uuid;
   SELECT * INTO STRICT version FROM private.baseline_compatibility_versions WHERE id=(grant_row->>'versionId')::uuid;
   IF enrollment.student_id IS DISTINCT FROM (grant_row->>'studentId')::uuid
     OR enrollment.subject_program_id IS DISTINCT FROM source.subject_program_id
     OR version.source_release_id IS DISTINCT FROM source.id OR version.target_release_id IS DISTINCT FROM target.id
     OR version.unit_id IS DISTINCT FROM (grant_row->>'unitId')::uuid OR NOT(version.unit_id=ANY(requested_units))
     OR version.status<>'accepted' OR version.fingerprint IS DISTINCT FROM grant_row->>'fingerprint'
   THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
   -- Preserve the real service's exact idempotency branch. The operation's
   -- source/fingerprint/authority qualification remains enforced by observe
   -- and by that service; this omission grants no mutation authority.
   IF EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m
     WHERE m.student_id=(grant_row->>'studentId')::uuid AND m.enrollment_id=enrollment.id
       AND m.target_release_id=version.target_release_id AND m.unit_id=version.unit_id AND m.status='active'
       AND m.version_id=version.id AND m.source_session_id=(grant_row->>'sourceSessionId')::uuid
       AND m.source_evidence_fingerprint=private.baseline_source_evidence_fingerprint((grant_row->>'sourceSessionId')::uuid))
   THEN CONTINUE; END IF;
   new_row:=jsonb_build_object('version_id',version.id,'student_id',(grant_row->>'studentId')::uuid,
     'school_id',enrollment.school_id,'enrollment_id',enrollment.id,
     'source_session_id',(grant_row->>'sourceSessionId')::uuid,
     'source_evidence_fingerprint',private.baseline_source_evidence_fingerprint((grant_row->>'sourceSessionId')::uuid),
     'target_release_id',version.target_release_id,'unit_id',version.unit_id,'status','active','created_by',p_actor);
   PERFORM private.ct_footprint_expect('private.baseline_compatibility_mappings','INSERT',NULL,new_row);
   new_row:=jsonb_build_object('version_id',version.id,'event','granted','actor_id',p_actor,
     'actor_session_id',p_auth,'actor_aal',p_aal,'reason',p_reason);
   PERFORM private.ct_footprint_expect('private.baseline_compatibility_events','INSERT',NULL,new_row);
 END LOOP;
END;$function$;

-- Called by the mandatory statement/before-row/after-row coordination triggers
-- on all 105 relations. TRUE is a narrow APPLY footprint exemption from the
-- ordinary deletion/routing global-X fallback, never from held-key checking.
CREATE OR REPLACE FUNCTION private.ct_footprint_guard(p_relation text,p_op text,p_old jsonb,p_new jsonb,p_stage text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE marker private.ct_footprint_transactions%rowtype; fingerprint text; mapping_link text;
BEGIN
 SELECT * INTO marker FROM private.ct_footprint_transactions t
 WHERE t.backend_pid=pg_backend_pid() AND t.transaction_id=txid_current();
 IF NOT FOUND THEN RETURN false; END IF;
 IF coalesce(p_stage,'') NOT IN ('statement','before','after') OR marker.phase='sealed'
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF marker.phase='applying' THEN
   IF NOT ((p_relation='public.curriculum_releases' AND p_op='UPDATE')
     OR (p_relation='private.active_curriculum_release_units' AND p_op IN ('INSERT','DELETE'))
     OR (p_relation IN ('private.baseline_compatibility_mappings','private.baseline_compatibility_events') AND p_op='INSERT')
     OR (p_relation='private.curriculum_transition_scopes' AND p_op IN ('INSERT','DELETE')))
   THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 ELSIF marker.phase='metadata' THEN
   IF p_relation NOT IN ('private.curriculum_transition_receipts','private.curriculum_transition_participants') OR p_op<>'INSERT'
   THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 ELSE RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF p_stage='statement' THEN RETURN true; END IF;
 fingerprint:=private.ct_footprint_row_hash(p_relation,p_op,p_old,p_new);
 IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()
   AND p.transaction_id=txid_current() AND p.relation_name=p_relation AND p.operation=p_op
   AND p.row_hash=fingerprint AND p.observed<p.expected)
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF p_relation='public.curriculum_releases' AND p_stage='after' AND marker.target_first_activation
   AND p_new->>'id'=marker.to_release_id::text
   AND (p_new->>'activated_at')::timestamptz IS DISTINCT FROM transaction_timestamp()
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF p_stage='after' AND p_relation IN ('private.baseline_compatibility_mappings',
   'private.baseline_compatibility_events','private.curriculum_transition_receipts')
   AND ((p_new->>'created_at')::timestamptz IS NULL
     OR (p_new->>'created_at')::timestamptz<marker.started_at
     OR (p_new->>'created_at')::timestamptz>clock_timestamp())
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF p_relation='private.baseline_compatibility_events' THEN
   mapping_link:=private.ct_footprint_digest(jsonb_build_object('mappingId',p_new->'mapping_id'));
   IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_mapping_links l
     WHERE l.backend_pid=pg_backend_pid() AND l.transaction_id=txid_current()
       AND l.mapping_hash=mapping_link AND NOT l.event_seen)
     OR NOT EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m
       WHERE m.id=(p_new->>'mapping_id')::uuid AND m.version_id=(p_new->>'version_id')::uuid)
   THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 END IF;
 IF p_stage='after' THEN
   UPDATE private.ct_footprint_permits SET observed=observed+1
   WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND relation_name=p_relation
     AND operation=p_op AND row_hash=fingerprint AND observed<expected;
   IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
   IF p_relation='private.baseline_compatibility_mappings' THEN
     INSERT INTO private.ct_footprint_mapping_links(backend_pid,transaction_id,mapping_hash)
     VALUES(pg_backend_pid(),txid_current(),private.ct_footprint_digest(jsonb_build_object('mappingId',p_new->'id')));
   ELSIF p_relation='private.baseline_compatibility_events' THEN
     UPDATE private.ct_footprint_mapping_links SET event_seen=true
     WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND mapping_hash=mapping_link AND NOT event_seen;
     IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
   END IF;
 END IF;
 RETURN true;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_footprint_business_done()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_transactions t WHERE t.backend_pid=pg_backend_pid()
   AND t.transaction_id=txid_current() AND t.phase='applying')
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()
   AND p.transaction_id=txid_current() AND p.expected<>p.observed)
   OR EXISTS(SELECT 1 FROM private.ct_footprint_mapping_links l WHERE l.backend_pid=pg_backend_pid()
     AND l.transaction_id=txid_current() AND NOT l.event_seen)
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_incomplete'; END IF;
 UPDATE private.ct_footprint_transactions SET phase='metadata'
 WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_footprint_metadata(p_receipt jsonb,p_observation jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE marker private.ct_footprint_transactions%rowtype; context_row jsonb; student text;
 participant jsonb; mapping uuid;
BEGIN
 SELECT * INTO marker FROM private.ct_footprint_transactions t WHERE t.backend_pid=pg_backend_pid()
   AND t.transaction_id=txid_current() AND t.phase='metadata';
 IF NOT FOUND OR EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()
   AND p.transaction_id=txid_current() AND p.relation_name='private.curriculum_transition_receipts')
   OR private.ct_footprint_digest(p_receipt->'operation') IS DISTINCT FROM marker.operation_hash
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 PERFORM private.ct_footprint_expect('private.curriculum_transition_receipts','INSERT',NULL,p_receipt);
 FOR context_row IN SELECT value FROM jsonb_array_elements(p_observation->'contexts') LOOP
   SELECT m.id INTO mapping FROM private.baseline_compatibility_mappings m
   WHERE m.student_id=(context_row->>'studentId')::uuid AND m.enrollment_id=(context_row->>'enrollmentId')::uuid
     AND m.unit_id=(context_row->>'unitId')::uuid AND m.target_release_id=marker.to_release_id AND m.status='active';
   participant:=jsonb_build_object('receipt_id',(p_receipt->>'id')::uuid,
     'student_id',(context_row->>'studentId')::uuid,'enrollment_id',(context_row->>'enrollmentId')::uuid,
     'unit_id',(context_row->>'unitId')::uuid,'source_session_id',(context_row->>'sourceSessionId')::uuid,'mapping_id',mapping);
   PERFORM private.ct_footprint_expect('private.curriculum_transition_participants','INSERT',NULL,participant);
 END LOOP;
 FOR student IN SELECT value FROM jsonb_array_elements_text(p_observation->'historicalStudentIds') LOOP
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_observation->'contexts') c WHERE c->>'studentId'=student) THEN
     participant:=jsonb_build_object('receipt_id',(p_receipt->>'id')::uuid,'student_id',student::uuid,
       'enrollment_id',NULL,'unit_id',NULL,'source_session_id',NULL,'mapping_id',NULL);
     PERFORM private.ct_footprint_expect('private.curriculum_transition_participants','INSERT',NULL,participant);
   END IF;
 END LOOP;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_footprint_seal()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_transactions t WHERE t.backend_pid=pg_backend_pid()
   AND t.transaction_id=txid_current() AND t.phase='metadata')
   OR NOT EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()
     AND p.transaction_id=txid_current() AND p.relation_name='private.curriculum_transition_receipts')
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()
   AND p.transaction_id=txid_current() AND p.expected<>p.observed)
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_incomplete'; END IF;
 UPDATE private.ct_footprint_transactions SET phase='sealed'
 WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 -- Exact counts have been validated atomically. Hashes of personal-row masks
 -- and random mapping IDs need not survive successful sealing. Only the
 -- nonpersonal marker persists and rejects every later protected mutation.
 DELETE FROM private.ct_footprint_permits
 WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 DELETE FROM private.ct_footprint_mapping_links
 WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 -- Never clear/unseal this marker from a finalizer: constraints can be forced
 -- early and followed by more SQL before the actual transaction ends.
END;$function$;

-- Metadata is outside the old 105-table closure but has no arbitrary bypass.
-- Ordinary privacy cascades retain the existing immutability guard and take
-- global-X. APPLY gets only the exact hash permits above under its global-S.
CREATE OR REPLACE FUNCTION private.ct_footprint_metadata_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE permitted boolean; old_row jsonb; new_row jsonb; stage text;
BEGIN
 IF TG_LEVEL='ROW' THEN
   IF TG_OP<>'INSERT' THEN old_row:=to_jsonb(OLD); END IF;
   IF TG_OP<>'DELETE' THEN new_row:=to_jsonb(NEW); END IF;
 END IF;
 stage:=CASE WHEN TG_LEVEL='STATEMENT' THEN 'statement' WHEN TG_WHEN='BEFORE' THEN 'before' ELSE 'after' END;
 PERFORM private.ct_gate_global(false);
 permitted:=private.ct_footprint_guard(TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,TG_OP,old_row,new_row,stage);
 IF NOT permitted THEN PERFORM private.ct_gate_global(true); END IF;
 IF TG_LEVEL='STATEMENT' THEN RETURN NULL; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;$function$;

DO $block$
DECLARE relation_name text;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY['private.curriculum_transition_participants',
   'private.curriculum_transition_receipts','private.curriculum_transition_scopes'] LOOP
   EXECUTE format('CREATE TRIGGER "!ct_footprint_statement" BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION private.ct_footprint_metadata_trigger()',relation_name);
   EXECUTE format('CREATE TRIGGER "!ct_footprint_before" BEFORE INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION private.ct_footprint_metadata_trigger()',relation_name);
   EXECUTE format('CREATE TRIGGER "~ct_footprint_after" AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION private.ct_footprint_metadata_trigger()',relation_name);
   EXECUTE format('ALTER TABLE %s ENABLE ALWAYS TRIGGER "!ct_footprint_statement"',relation_name);
   EXECUTE format('ALTER TABLE %s ENABLE ALWAYS TRIGGER "!ct_footprint_before"',relation_name);
   EXECUTE format('ALTER TABLE %s ENABLE ALWAYS TRIGGER "~ct_footprint_after"',relation_name);
 END LOOP;
END;$block$;

REVOKE ALL ON FUNCTION private.ct_footprint_digest(jsonb),private.ct_footprint_row_hash(text,text,jsonb,jsonb),
 private.ct_footprint_expect(text,text,jsonb,jsonb),private.ct_footprint_begin(jsonb,uuid,uuid,text,text),
 private.ct_footprint_guard(text,text,jsonb,jsonb,text),private.ct_footprint_business_done(),
 private.ct_footprint_metadata(jsonb,jsonb),private.ct_footprint_seal(),private.ct_footprint_metadata_trigger()
 FROM PUBLIC,anon,authenticated,service_role;


-- LOCAL CANDIDATE ONLY: mandatory service-entry exclusion, no authority token.
-- Exact fixed body fingerprints bind these in-place prefixes to reviewed sources.
-- No original function is renamed or left reachable as an unguarded delegate.
-- SQL facades execute a separate first statement; PL/pgSQL functions execute an
-- outer block before the original DECLARE initializers. Existing OIDs, ACLs,
-- owner, security mode, argument defaults, settings and return types are retained.
-- Unknown, malformed, unbound, cross-programme and shared entries use global-X.
-- Native entries still run the unchanged actor, tenant, MFA and business checks.

CREATE TABLE private.curriculum_transition_entry_bindings (
 identity text PRIMARY KEY, function_oid oid NOT NULL,
 source_sha256 text NOT NULL CHECK(source_sha256~'^[a-f0-9]{64}$'),
 guarded_sha256 text NOT NULL CHECK(guarded_sha256~'^[a-f0-9]{64}$'),
 metadata jsonb NOT NULL
);
ALTER TABLE private.curriculum_transition_entry_bindings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.curriculum_transition_entry_bindings FROM PUBLIC,anon,authenticated,service_role;

-- Scope only already saved native sessions. Starts, legacy/unbound records,
-- unknown ownership and other governed actions retain conservative global-X.
-- The unchanged services still validate actor/session, policy, tenant, status,
-- response format and replay identity after these exclusion locks are held.
CREATE OR REPLACE FUNCTION private.ct_existing_session_entry(p_student uuid,p_session uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_row jsonb; ct_scopes uuid[]; ct_student uuid;
BEGIN
 PERFORM private.ct_gate_global(false);
 SELECT to_jsonb(s) INTO ct_row FROM public.learning_sessions s WHERE s.id=p_session;
 IF ct_row IS NULL OR ct_row->>'student_id' IS NULL
   OR (p_student IS NOT NULL AND (ct_row->>'student_id')::uuid<>p_student)
   OR ct_row->>'status' NOT IN ('active','completed')
   OR NOT EXISTS(
     SELECT 1 FROM public.institutional_class_enrollments e
     JOIN public.curriculum_releases r ON r.id=(ct_row->>'curriculum_release_id')::uuid
     JOIN public.units u ON u.id=(ct_row->>'governed_unit_id')::uuid
     JOIN public.assessment_policy_bindings b ON b.id=(ct_row->>'assessment_policy_binding_id')::uuid
     WHERE e.id=(ct_row->>'institutional_class_enrollment_id')::uuid
       AND e.student_id=(ct_row->>'student_id')::uuid
       AND e.subject_program_id=(ct_row->>'subject_program_id')::uuid
       AND r.subject_program_id=e.subject_program_id AND u.subject_program_id=e.subject_program_id
       AND b.subject_program_id=e.subject_program_id AND b.curriculum_release_id=r.id AND b.unit_id=u.id
       AND b.assessment_blueprint_id IS NOT DISTINCT FROM (ct_row->>'assessment_blueprint_id')::uuid
       AND e.school_id IS NOT DISTINCT FROM (ct_row->>'school_id')::uuid
       AND e.academic_year_id IS NOT DISTINCT FROM (ct_row->>'academic_year_id')::uuid
       AND e.class_id IS NOT DISTINCT FROM (ct_row->>'class_id')::uuid
       AND e.teacher_assignment_id IS NOT DISTINCT FROM (ct_row->>'teacher_assignment_id')::uuid)
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 ct_scopes:=private.ct_row_programmes('public.learning_sessions',ct_row);
 IF cardinality(ct_scopes) IS DISTINCT FROM 1 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 ct_student:=(ct_row->>'student_id')::uuid;
 PERFORM private.ct_gate_programme(ct_scopes[1],false);
 -- This is the existing person-wide serialization lock, acquired before any
 -- original declaration initializer, actor/context read or tuple lock.
 PERFORM private.ct_gate_learner(ct_student);
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_existing_operation_entry(p_student uuid,p_session uuid,p_action text)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF p_action IN ('answer','draft','status','serve','help') THEN
   PERFORM private.ct_existing_session_entry(p_student,p_session);
   -- Delivery/help with audio or a shared task source retains global exclusion.
   -- Practice can append a question before it has a current assignment, so
   -- inspect the saved blueprint's whole candidate set as well as all saved
   -- assignments. Saved source-family snapshots identify audio/task-set
   -- provenance; ordinary item families do not populate that snapshot column.
   IF p_action IN ('serve','help') AND (
     EXISTS(SELECT 1 FROM public.learning_sessions s
       JOIN public.assessment_blueprint_items bi ON bi.assessment_blueprint_id=s.assessment_blueprint_id
       JOIN public.items i ON i.id=bi.item_id
       WHERE s.id=p_session AND i.stimulus->>'kind' IN ('audio','task_set'))
     OR EXISTS(SELECT 1 FROM public.learning_session_items li
       JOIN public.items i ON i.id=li.item_id
       WHERE li.session_id=p_session AND
         (li.source_family_id_snapshot IS NOT NULL OR li.task_set_version_id IS NOT NULL
           OR i.stimulus->>'kind' IN ('audio','task_set'))))
   THEN PERFORM private.ct_gate_global(true); END IF;
 ELSE
   -- Starts/selectors and unsupported actions keep their original gate.
   PERFORM private.ct_gate_global(true);
 END IF;
END;$function$;

-- Help has a saved assignment tuple in both recorder APIs. Exclude malformed
-- or mixed roots before either original recorder reads guide/CAS state; the
-- unchanged business body still supplies all authorization and validation.
CREATE OR REPLACE FUNCTION private.ct_existing_help_entry(
 p_student uuid,p_session uuid,p_session_item uuid,p_item uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 PERFORM private.ct_gate_global(false);
 IF p_student IS NULL OR p_session IS NULL OR p_session_item IS NULL OR p_item IS NULL
   OR NOT EXISTS(SELECT 1 FROM public.learning_session_items li
     WHERE li.id=p_session_item AND li.session_id=p_session AND li.item_id=p_item)
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_existing_operation_entry(p_student,p_session,'help');
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_existing_item_entry(p_session_item uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_row jsonb; ct_scopes uuid[];
BEGIN
 PERFORM private.ct_gate_global(false);
 SELECT to_jsonb(i) INTO ct_row FROM public.learning_session_items i WHERE i.id=p_session_item;
 IF ct_row IS NULL THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 ct_scopes:=private.ct_row_programmes('public.learning_session_items',ct_row);
 IF cardinality(ct_scopes) IS DISTINCT FROM 1 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_existing_session_entry(NULL,(ct_row->>'session_id')::uuid);
END;$function$;

-- Selected context reads need no existing session. Derive exclusion only from
-- the exact saved enrollment/release/unit, never a current enrollment guess or
-- caller-selected programme hint. Original services retain all authority,
-- tenant, date, policy, baseline and legacy-projection validation unchanged.
CREATE OR REPLACE FUNCTION private.ct_context_entry(
 p_student uuid,p_enrollment uuid,p_release uuid,p_unit uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_enrollment jsonb; ct_release jsonb; ct_unit jsonb; ct_scopes uuid[];
BEGIN
 PERFORM private.ct_gate_global(false);
 SELECT to_jsonb(e) INTO ct_enrollment FROM public.institutional_class_enrollments e
 WHERE e.id=p_enrollment;
 SELECT to_jsonb(r) INTO ct_release FROM public.curriculum_releases r WHERE r.id=p_release;
 SELECT to_jsonb(u) INTO ct_unit FROM public.units u WHERE u.id=p_unit;
 IF ct_enrollment IS NULL OR ct_release IS NULL OR ct_unit IS NULL
   OR ct_enrollment->>'student_id' IS DISTINCT FROM p_student::text
   OR ct_enrollment->>'subject_program_id' IS NULL
   OR ct_release->>'subject_program_id' IS DISTINCT FROM ct_enrollment->>'subject_program_id'
   OR ct_unit->>'subject_program_id' IS DISTINCT FROM ct_enrollment->>'subject_program_id'
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_units ru
     WHERE ru.curriculum_release_id=p_release AND ru.unit_id=p_unit)
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 ct_scopes:=private.ct_row_programmes('public.institutional_class_enrollments',ct_enrollment);
 IF cardinality(ct_scopes) IS DISTINCT FROM 1
   OR ct_scopes[1] IS DISTINCT FROM (ct_enrollment->>'subject_program_id')::uuid
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_gate_programme(ct_scopes[1],false);
 PERFORM private.ct_gate_learner(p_student);
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_launch_entry(
 p_student uuid,p_enrollment uuid,p_blueprint uuid,p_read_only boolean)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_blueprint public.assessment_blueprints%rowtype;
BEGIN
 -- NULL is not a read-only request: the original launcher's boolean control
 -- flow can otherwise fall through to its mutating branch. Keep real launches
 -- and all ambiguous boolean calls under the existing global exclusion.
 IF p_read_only IS DISTINCT FROM true THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_gate_global(false);
 SELECT * INTO ct_blueprint FROM public.assessment_blueprints b WHERE b.id=p_blueprint;
 IF NOT FOUND OR ct_blueprint.curriculum_release_id IS NULL OR ct_blueprint.unit_id IS NULL
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_context_entry(p_student,p_enrollment,
   ct_blueprint.curriculum_release_id,ct_blueprint.unit_id);
END;$function$;

-- New ordinary launches may create or reuse a native policy binding. This is
-- exclusion admission, not policy validation: use plain ownership/snapshot
-- reads here, leaving the original validator's content/pool/form locks and all
-- business checks after the entry's programme and learner locks.
CREATE OR REPLACE FUNCTION private.ct_launch_binding_entry(p_blueprint uuid)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_blueprint public.assessment_blueprints%rowtype;
 ct_binding public.assessment_policy_bindings%rowtype;
 ct_release public.curriculum_releases%rowtype; ct_unit public.units%rowtype;
 ct_policy jsonb; ct_skills jsonb; ct_scopes uuid[];
BEGIN
 PERFORM private.ct_gate_global(false);
 SELECT * INTO ct_blueprint FROM public.assessment_blueprints b WHERE b.id=p_blueprint;
 SELECT * INTO ct_binding FROM public.assessment_policy_bindings b WHERE b.assessment_blueprint_id=p_blueprint;
 SELECT * INTO ct_release FROM public.curriculum_releases r WHERE r.id=ct_blueprint.curriculum_release_id;
 SELECT * INTO ct_unit FROM public.units u WHERE u.id=ct_blueprint.unit_id;
 ct_policy:=ct_blueprint.configuration_snapshot->'assessmentPolicy';
 SELECT jsonb_agg(DISTINCT i.skill_id ORDER BY i.skill_id) INTO ct_skills
 FROM public.assessment_blueprint_items bi JOIN public.items i ON i.id=bi.item_id
 WHERE bi.assessment_blueprint_id=p_blueprint;
 IF ct_blueprint.id IS NULL OR ct_release.id IS NULL OR ct_unit.id IS NULL
   OR ct_blueprint.status NOT IN ('pilot','production')
   OR ct_blueprint.status IS DISTINCT FROM ct_release.status
   OR ct_blueprint.purpose NOT IN ('diagnostic','practice','mastery_check','chapter_review')
   OR ct_release.subject_program_id IS DISTINCT FROM ct_unit.subject_program_id
   OR jsonb_typeof(ct_policy) IS DISTINCT FROM 'object'
   OR coalesce(ct_policy->>'schemaVersion','') NOT IN
     ('haiedu-assessment-policy-v1','haiedu-assessment-policy-v2','haiedu-assessment-policy-v3',
      'haiedu-assessment-policy-v4','haiedu-assessment-policy-v5')
   OR ct_policy->>'mode' IS DISTINCT FROM ct_blueprint.purpose
   OR ct_policy->>'subjectProgramId' IS DISTINCT FROM ct_release.subject_program_id::text
   OR ct_policy->>'curriculumReleaseId' IS DISTINCT FROM ct_blueprint.curriculum_release_id::text
   OR ct_policy->>'unitId' IS DISTINCT FROM ct_blueprint.unit_id::text
   OR ct_skills IS NULL
   -- A saved binding remains immutable and must agree in every previously
   -- checked ownership/model/policy/skill field. Absence is not unknown scope:
   -- the actual blueprint roots above own the ordinary first INSERT.
   OR (ct_binding.id IS NOT NULL AND (
     ct_binding.curriculum_release_id IS DISTINCT FROM ct_blueprint.curriculum_release_id
     OR ct_binding.unit_id IS DISTINCT FROM ct_blueprint.unit_id
     OR ct_binding.subject_program_id IS DISTINCT FROM ct_release.subject_program_id
     OR ct_policy->>'learningModelConfigurationId' IS DISTINCT FROM ct_binding.learning_model_configuration_id::text
     OR ct_policy->>'academicMasteryPolicyId' IS DISTINCT FROM ct_binding.academic_mastery_policy_id::text
     OR ct_binding.policy_snapshot IS DISTINCT FROM ct_policy
     OR ct_binding.skill_scope_snapshot IS DISTINCT FROM ct_skills))
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_units ru
     WHERE ru.curriculum_release_id=ct_release.id AND ru.unit_id=ct_unit.id)
   -- Even an existing opt-in binding advances shared form/item generation
   -- counters in the unchanged binder. Those writes retain global exclusion.
   OR ct_blueprint.configuration_snapshot ? 'masteryFormSelection'
   OR EXISTS(SELECT 1 FROM private.mastery_form_selection_bindings fb
     WHERE fb.assessment_policy_binding_id=ct_binding.id)
   OR EXISTS(SELECT 1 FROM public.legacy_learning_blueprint_mappings m
     WHERE m.assessment_blueprint_id=ct_blueprint.id)
   OR EXISTS(SELECT 1 FROM public.assessment_blueprint_items bi JOIN public.items i ON i.id=bi.item_id
     WHERE bi.assessment_blueprint_id=ct_blueprint.id AND i.stimulus->>'kind' IN ('audio','task_set'))
 THEN PERFORM private.ct_gate_global(true); RETURN NULL; END IF;
 IF ct_binding.id IS NULL THEN
   ct_scopes:=private.ct_row_programmes('public.assessment_blueprints',to_jsonb(ct_blueprint));
 ELSE
   ct_scopes:=private.ct_row_programmes('public.assessment_policy_bindings',to_jsonb(ct_binding));
 END IF;
 IF cardinality(ct_scopes) IS DISTINCT FROM 1
   OR ct_scopes[1] IS DISTINCT FROM ct_release.subject_program_id
 THEN PERFORM private.ct_gate_global(true); RETURN NULL; END IF;
 PERFORM private.ct_gate_programme(ct_scopes[1],false);
 -- The public binder ignores this result and still performs its original
 -- INSERT/ON CONFLICT and full revalidation. NULL also means an admitted first
 -- binding, so outer entry callers must always acquire exact context/person.
 RETURN ct_binding.id;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_atomic_launch_entry(p_student uuid,p_enrollment uuid,p_binding uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_binding public.assessment_policy_bindings%rowtype; ct_admitted uuid; ct_code text;
BEGIN
 PERFORM private.ct_gate_global(false);
 SELECT * INTO ct_binding FROM public.assessment_policy_bindings b WHERE b.id=p_binding;
 IF NOT FOUND THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 ct_admitted:=private.ct_launch_binding_entry(ct_binding.assessment_blueprint_id);
 IF ct_admitted IS DISTINCT FROM p_binding
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_context_entry(p_student,p_enrollment,ct_binding.curriculum_release_id,ct_binding.unit_id);
 SELECT ru.unit_code_snapshot INTO ct_code FROM public.curriculum_release_units ru
 WHERE ru.curriculum_release_id=ct_binding.curriculum_release_id AND ru.unit_id=ct_binding.unit_id;
 -- The original start can project an active legacy session or coordinate a
 -- legacy diagnostic by unit code. Preserve conservative exclusion for either.
 IF EXISTS(SELECT 1 FROM public.learning_sessions s
   WHERE s.student_id=p_student AND s.status='active' AND s.assessment_policy_binding_id IS NULL
     AND (s.unit_code=ct_code OR EXISTS(SELECT 1 FROM public.legacy_learning_blueprint_mappings m
       WHERE m.assessment_blueprint_id=s.assessment_blueprint_id
         AND m.curriculum_release_id=ct_binding.curriculum_release_id AND m.unit_id=ct_binding.unit_id)))
 THEN PERFORM private.ct_gate_global(true); END IF;
 -- Deliberately no item/form arguments: NULL items are the unchanged launcher's
 -- normal sentinel before its selection handler, not missing scope evidence.
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_new_launch_entry(
 p_student uuid,p_enrollment uuid,p_blueprint uuid,p_recommendation uuid,p_read_only boolean)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_blueprint public.assessment_blueprints%rowtype; ct_code text;
BEGIN
 IF p_read_only IS TRUE THEN
   PERFORM private.ct_launch_entry(p_student,p_enrollment,p_blueprint,p_read_only); RETURN;
 END IF;
 -- NULL can fall through the original mutating boolean flow. Recommendation
 -- launches keep their separate saved-event provenance root under global-X.
 IF p_read_only IS NULL OR p_recommendation IS NOT NULL
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_launch_binding_entry(p_blueprint);
 -- NULL admission can mean a legitimate first binding. Derive the context
 -- independently and gate its learner before any original body initializer,
 -- selection, learner-generation mutation or binding INSERT.
 SELECT * INTO ct_blueprint FROM public.assessment_blueprints b WHERE b.id=p_blueprint;
 PERFORM private.ct_context_entry(p_student,p_enrollment,ct_blueprint.curriculum_release_id,ct_blueprint.unit_id);
 SELECT ru.unit_code_snapshot INTO ct_code FROM public.curriculum_release_units ru
 WHERE ru.curriculum_release_id=ct_blueprint.curriculum_release_id AND ru.unit_id=ct_blueprint.unit_id;
 IF EXISTS(SELECT 1 FROM public.learning_sessions s
   WHERE s.student_id=p_student AND s.status='active' AND s.assessment_policy_binding_id IS NULL
     AND (s.unit_code=ct_code OR EXISTS(SELECT 1 FROM public.legacy_learning_blueprint_mappings m
       WHERE m.assessment_blueprint_id=s.assessment_blueprint_id
         AND m.curriculum_release_id=ct_blueprint.curriculum_release_id AND m.unit_id=ct_blueprint.unit_id)))
 THEN PERFORM private.ct_gate_global(true); END IF;
END;$function$;

REVOKE ALL ON FUNCTION private.ct_existing_session_entry(uuid,uuid),
 private.ct_existing_operation_entry(uuid,uuid,text),private.ct_existing_help_entry(uuid,uuid,uuid,uuid),
 private.ct_existing_item_entry(uuid),
 private.ct_context_entry(uuid,uuid,uuid,uuid),private.ct_launch_entry(uuid,uuid,uuid,boolean),
 private.ct_launch_binding_entry(uuid),private.ct_atomic_launch_entry(uuid,uuid,uuid),
 private.ct_new_launch_entry(uuid,uuid,uuid,uuid,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.ct_existing_session_entry(uuid,uuid),
 private.ct_existing_operation_entry(uuid,uuid,text),private.ct_existing_help_entry(uuid,uuid,uuid,uuid),
 private.ct_existing_item_entry(uuid),
 private.ct_context_entry(uuid,uuid,uuid,uuid),private.ct_launch_entry(uuid,uuid,uuid,boolean),
 private.ct_launch_binding_entry(uuid),private.ct_atomic_launch_entry(uuid,uuid,uuid),
 private.ct_new_launch_entry(uuid,uuid,uuid,uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION private.ct_native_entry(p_kind text,p_action text,p_context jsonb,p_payload jsonb)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_refs jsonb:='[]'; ct_ref jsonb; ct_row jsonb; ct_scopes uuid[]; ct_all uuid[]:='{}'; ct_programme uuid; ct_relation text;
BEGIN
 PERFORM private.ct_gate_global(false);
 -- This function only excludes concurrent APPLY. It grants no write/phase or
 -- authorization capability, and caller-supplied IDs are always dereferenced.
 IF jsonb_typeof(p_context) IS DISTINCT FROM 'object' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 IF p_kind IN ('written','feedback') THEN
   IF p_context->>'curriculumReleaseId' IS NULL OR p_context->>'unitId' IS NULL
     OR ((p_context->>'enrollmentId' IS NULL)=(p_context->>'assignmentId' IS NULL))
     OR (p_kind='feedback' AND p_action IN ('snippets','save_snippet'))
   THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
   ct_refs:=jsonb_build_array(jsonb_build_array('public.curriculum_releases',p_context->>'curriculumReleaseId'),
     jsonb_build_array('public.units',p_context->>'unitId'));
   IF p_context->>'enrollmentId' IS NOT NULL THEN
     ct_refs:=ct_refs||jsonb_build_array(jsonb_build_array('public.institutional_class_enrollments',p_context->>'enrollmentId'));
   ELSE
     ct_refs:=ct_refs||jsonb_build_array(jsonb_build_array('public.teacher_assignments',p_context->>'assignmentId'));
   END IF;
   IF p_payload ? 'taskId' THEN ct_refs:=ct_refs||jsonb_build_array(jsonb_build_array('public.written_task_versions',p_payload->>'taskId')); END IF;
   IF p_payload ? 'workId' THEN ct_refs:=ct_refs||jsonb_build_array(jsonb_build_array('public.written_work',p_payload->>'workId')); END IF;
 ELSIF p_kind='curriculum_work' AND p_action IN ('detail','record_hold','resume') AND p_payload->>'kind' IN ('session','writing') THEN
   ct_refs:=jsonb_build_array(jsonb_build_array(CASE p_payload->>'kind' WHEN 'session' THEN 'public.learning_sessions' ELSE 'public.written_work' END,p_payload->>'id'));
 ELSIF p_kind='compatibility' AND p_action='grant' THEN
   ct_refs:=jsonb_build_array(jsonb_build_array('private.baseline_compatibility_versions',p_payload->>'versionId'),
     jsonb_build_array('public.institutional_class_enrollments',p_payload->>'enrollmentId'),
     jsonb_build_array('public.learning_sessions',p_payload->>'sourceSessionId'));
 ELSE PERFORM private.ct_gate_global(true); RETURN;
 END IF;
 FOR ct_ref IN SELECT value FROM jsonb_array_elements(ct_refs) LOOP
   ct_relation:=ct_ref->>0;
   -- All relation identities originate above, not from a caller-controlled SQL
   -- identifier. Missing/malformed roots never silently narrow the lock set.
   EXECUTE format('SELECT to_jsonb(ct_row) FROM %s ct_row WHERE id=$1',ct_relation)
     INTO ct_row USING (ct_ref->>1)::uuid;
   IF ct_row IS NULL THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
   ct_scopes:=private.ct_row_programmes(ct_relation,ct_row);
   IF ct_scopes IS NULL OR cardinality(ct_scopes)=0 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
   ct_all:=ct_all||ct_scopes;
 END LOOP;
 SELECT array_agg(DISTINCT u ORDER BY u) INTO ct_all FROM unnest(ct_all) u;
 IF cardinality(ct_all) IS DISTINCT FROM 1 THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 FOREACH ct_programme IN ARRAY ct_all LOOP PERFORM private.ct_gate_programme(ct_programme,false); END LOOP;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 -- Preserve the original service's validation/error contract after excluding
 -- APPLY. Invalid route hints are never permission to proceed without a gate.
 PERFORM private.ct_gate_global(true);
END;$function$;
REVOKE ALL ON FUNCTION private.ct_native_entry(text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.ct_native_entry(text,text,jsonb,jsonb) TO service_role;

DO $install_entries$
DECLARE ct_spec record; ct_oid oid; ct_source text; ct_guarded text; ct_definition text; ct_header text; ct_directives text;
 ct_language text; ct_metadata jsonb; ct_after_metadata jsonb; ct_position integer;
BEGIN
 FOR ct_spec IN SELECT * FROM (VALUES
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','6cbfb98393823a82952bb2a0099f9a31870bad759722fbc9ceb58f15c04f3bde','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_supplementary_resources(uuid,uuid,text,text,jsonb,jsonb)','8210526b4c94a6b00a1a380fa0ba18a1d22a721a582d6d327aadbd972c4f65c7','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_feedback(uuid,uuid,text,jsonb,jsonb)','ffe1e96fc8116c797e48997f7a65a8f02ef6b1694fb0ef9b6174bf3a1aaf3657','private.ct_native_entry(''feedback'',$3,$4,$5)'),
  ('private.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)','c37dedcba262140a40a4e13a06e3ebf779bc3785871f25242fc2bffdd4563866','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_task_drafts(uuid,uuid,text,jsonb,jsonb)','0136c4d1344637f6f0c28663a706c7e458894247d697e48424ce20be22d2c9f5','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_task_privacy(uuid,uuid,text,jsonb)','d82c5da9959e0ad7012178100a527d90bcc562d5b3fea8d1da36304b98bac3ba','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_task_retention(uuid,uuid,text,jsonb)','6d2847ee19872db1a85c5ec5c10413ee92b0bdabd606d8ff0d46c4d95e3a15e8','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)','448ffde5b82036d977c85cc29d901b1f4c2762046646443ca12df29425aac86f','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_task_sources(uuid,uuid,text,jsonb,jsonb)','06313f39defef2b44c73aa895e2c8b99eff9da4a7c13f448f7f6ea01d13a8b6a','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_teacher_task_student_work(uuid,uuid,text,jsonb,jsonb)','3da0aff2d807993b34f83453bb1d9aafa9f021b4a0dcfaafce28542c5127a6c2','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_unit_materials(uuid,uuid,text,text,jsonb)','9af15d514ff2dd8a448e7f2f5941e2a38ce0dd279dbfe65edcd84fa16d64ce1f','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','1431bfeabc195318cb923338a6b65ea05fe7d0e74baf4c3314d78579a9c3781c','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('private.service_written_work(uuid,uuid,text,jsonb,jsonb)','df1699bd671f253929eab2114b61737b4c62bdfede8fd1086b0a8ee4e869ef7e','private.ct_native_entry(''written'',$3,$4,$5)'),
  ('private.student_assignment_activity(uuid,uuid)','b8e07112f6cb53b376e611cb3fa178a17c33d710a3aeedbe3c38eb991750e2a1','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.approve_item_if_family_qa_current(uuid,uuid,text,text)','b10862917f383bd174cd7e2945654e9c2c7b9fccbd6ef012af3834f23aa3f9f9','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.erase_student_data(uuid)','d854c77fe96009c7c66e5d963fd2d302287b10156132316d1affe0ff68db60cf','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.finalize_chapter_review_atomic(uuid,uuid)','09d834ebc6aa7184720e83d9201582697e2918db97b58b4cd846c1dd152c265d','private.ct_existing_session_entry($1,$2)'),
  ('public.finalize_mastery_check_atomic(uuid,uuid,boolean,numeric,jsonb)','d1525a9c658403bd65ff92ecd3f236149547eb3e31e8b98da1e26c545be4c167','private.ct_existing_session_entry($1,$2)'),
  ('public.record_graded_attempt(uuid,uuid,uuid,jsonb,jsonb,numeric,boolean,text,boolean,integer,numeric,numeric,numeric,integer,public.mastery_status,timestamp with time zone)','57213296d8bb0684fc9634ca0cb41d87ef225385bab4e9d04644cc1cd0dc972e','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.record_remediation_help_atomic(uuid,uuid,uuid,uuid,uuid,text,text,integer,text,uuid,integer,uuid,text,text,text,text,jsonb)','b6c1eb39cd67bacd7fd4fe03cbba5fb8d09a93b28aef5aaed9a07900672e2cbb','private.ct_existing_help_entry($1,$2,$3,$5)'),
  ('public.record_session_graded_attempt(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,numeric,boolean,text,boolean,integer,numeric,numeric,numeric,integer,public.mastery_status,timestamp with time zone)','483c63629b014495a16ecc7f2aaff691f7043eafa4f13e2c62d4dbea78425537','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_accept_staff_invite_14b(uuid)','42768a5544d07b74d2cf8272fbaecf8de1a7a64e4a033a149cae511b10ef2ea2','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_accept_staff_invite_14b(uuid,uuid)','2947ded35284c69ebe80f51d726a1373b7e515bde55ad7b25273642522cea592','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_accept_student_invitation_14c(uuid,text,text,text)','85676859ebcdb6659e5361fb172f2c9f907e5c7f22489ce5db700e41a54fe0e4','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_assessed_audio(uuid,uuid,text,uuid,uuid,jsonb)','977cea189e777e43fc978adc8d7f7fd87ac29cc94b6b7bf6e7af8bf327a8afc0','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_baseline_compatibility(uuid,uuid,text,text,jsonb)','20e8977ee01b394451be297789364b2171580cec149acf28829622117eb01d3d','private.ct_native_entry(''compatibility'',$4,''{}''::jsonb,$5)'),
  ('public.service_bind_assessment_policy(uuid)','fb395d21645a62a7d0f78e4b741ec86d54c0ebc184b0b9808ec75192b61445f3','private.ct_launch_binding_entry($1)'),
  ('public.service_bootstrap_school_14b(uuid,uuid,text,text)','e17ca0e5edef7327bbb7a3cdc3022a32d52acf10154dcae1c9c1241c446bdead','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_create_school_year_14b(uuid,uuid,text,date,date)','f5ab17c7b416fc5bc74a3e543ab06a443b5c1560ad5152e16780e7124d9660fb','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_create_teacher_class_14b(uuid,uuid,uuid,uuid,text)','47d9685122d620ef22cdb3e4b27eea8ef2e5af1474a81ec7e8ba261777e5aafe','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_curriculum_work(uuid,uuid,text,jsonb)','80cf71bc764e88de96837aca12480a79bff8890d0ce9d18e3a89be7581f3cfac','private.ct_native_entry(''curriculum_work'',$3,''{}''::jsonb,$4)'),
  ('public.service_end_institutional_enrollment_14b(uuid,uuid,text)','6c7c8b4f0e5da223671a29f9b88cf427effc7aef21b3aa24f985cbd159534617','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_end_institutional_membership_14b(uuid,uuid,text)','250bb0c608c3834d4044c47a0c2f66776dd4b99aab4eed07d6ba9b8b7d3da908','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_ensure_session_item_option_order(uuid)','203c82ad65bf5ff25ebb3b6ed2b6a467388aa298ad0fe25fcb7c343e6fc86aac','private.ct_existing_item_entry($1)'),
  ('public.service_finalize_item_exposure(uuid,uuid,uuid,uuid,uuid,boolean,boolean,integer,timestamp with time zone)','f34dd5fe437ea22d3e72ed2f7b64d619dd9ec4e2d994274c756d4a549882973b','private.ct_existing_session_entry($1,$2)'),
  ('public.service_governed_learning_operation(uuid,uuid,uuid,text,jsonb)','2c3fd0af921517c1323bb988831ae1cc71fb91a7cb87dab65e2a60289f179afd','private.ct_existing_operation_entry($1,$3,$4)'),
  ('public.service_grant_teacher_subject_14b(uuid,uuid,uuid)','4e977f18c3de0bf73a0cba947e654a674c6318e79c6cca7fc47084d6bfe1b5a0','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)','d2aa3ac7070cee5634c488345fb853d45dd84d48fe107af6e96b6c0f3b4bdd15','private.ct_new_launch_entry($1,$3,$4,$6,$7)'),
  ('public.service_learning_audio(uuid,uuid,text,uuid,uuid,uuid)','dd5dc80eacf8ad219dda87245aafd00f35cf4bd26699231192343e9687df8805','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_learning_task_set(uuid,uuid,text,uuid)','f78c35f24e80bfd08ba948a592f9ea1a7735377828195d6c2764787d40cce13a','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_legacy_answer_response(uuid,uuid,text,jsonb,jsonb,jsonb)','dcfbf6a47264462c9ef4021339c34b6a3c2ae6787143f40191cd63d8c4b6d49c','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_materialize_item_variant(text,text)','79756f7caa6c79065a9da80d77906060dee6381ac8be098da1f02ac438861538','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_offboard_school_teacher_14b(uuid,uuid,uuid,text,text,text)','7dcec77fd19652e7747dd1593857f71a6a368c805541b22cd8692d50e9f66e4a','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_record_answer_atomic(uuid,uuid,uuid,jsonb,jsonb,numeric,boolean,text,boolean,integer,timestamp with time zone)','b987f826f7ccf1fa38b8251b9c64b11f6a3546e1bc9439314c397c9f86bff678','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_record_governed_recommendation_event(uuid,uuid,uuid,text,text,uuid)','1ea33cfac7d8a56b499ae7abe1054031e12e8e0116cd6939ba86bf1ff5a3d3c2','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_record_item_exposure(uuid,uuid,uuid,uuid,timestamp with time zone)','1fce55013f21d74167866eddefea3b9a945722923a8ffa802712706101c3ffc5','private.ct_existing_session_entry($1,$2)'),
  ('public.service_record_item_help(uuid,uuid,uuid,uuid,integer)','9f31fa8ed660071705da5965cc1ff771c43c33e030b886caeacd9ed18a9d0728','private.ct_existing_help_entry($1,$2,$3,$4)'),
  ('public.service_record_session_answer_atomic(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,numeric,boolean,text,boolean,integer,timestamp with time zone)','ab066613452a19d1d9307edd9af3c3cc9f276ddbc233daf87ef5bb9d98146691','private.ct_existing_session_entry($1,$2)'),
  ('public.service_redeem_institutional_invitation_14b(uuid,text)','67a86cdc8a8d21c487c02dc3f259a1fa0c3e0da5204b3f5b95ba7258cc729e0b','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_redeem_institutional_join_code_14c(uuid,text)','4a3da135e5d2f2c85bcc946347dc8c99a18fca8b6be8ab49c14081e89f17aa19','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_rename_teacher_class_14b(uuid,uuid,text)','c136f9bfab08c2c2cda101e961086f9487240d12e51c5f7f6e88a6be45e20b63','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','27e770702c64a3d0ecb57d98911248a3c47441b69940a55d5b9270b9ff4ecccc','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_resume_governed_learning(uuid,uuid,uuid,uuid,uuid,text)','2db6756756d188797c02d0b20b506c02d2d37a1b1b35c4361f5906064983b4a4','private.ct_context_entry($1,$3,$4,$5)'),
  ('public.service_review_misconception(uuid,text,text,text,text,text,uuid,uuid,text)','d6ad560ab10a32d2cafe601fa48ebeba3156666a9abcf724ba9df436ef178575','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_revoke_teacher_subject_14b(uuid,uuid)','cfb2a40f15e9c3e2329bf0dc76f005a3f3300b15e3ca9a7d2d4816fa1e9e2d1d','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_save_item_content_revision(uuid,uuid,jsonb)','4d9ddbb7085755fbdefb00d5051509db3fcbd52e0f4ee2bd2a0369f51fdcbbd7','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_set_school_teacher_archived_14b(uuid,uuid,uuid,boolean)','e588c0d9dfdfead9674b86710a7255297efbbd54196bfe35dcd8c519865b38c0','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_set_school_year_archived_14b(uuid,uuid,uuid,boolean)','7c394c01764a959da8a02c0c2695f609f1e88a3e93049c8638bcbbb29a4b6944','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_set_teacher_class_active_14b(uuid,uuid,boolean)','bd8bf33ca87efc53a94a05a5197fcecb838a3b620b66ea3bf2741da69c71e5d6','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_start_governed_session_atomic(uuid,uuid,uuid,uuid,uuid,uuid,uuid[])','486d5eda84aae9d97df8dc37dc409a6fcc6987c6a6643d9888e4be6117a75a5f','private.ct_atomic_launch_entry($1,$3,$4)'),
  ('public.service_student_assignment_activity(uuid,uuid)','1f167da727a419cc4e50a1d23b1f482369b08d47c0aeebdce83b7fab1ee1745b','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)','0004752477c7a63aa564544672442b669bed629d892eb934f5032f6614c7ee07','private.ct_context_entry($1,$3,$4,$5)'),
  ('public.service_supplementary_resources(uuid,uuid,text,text,jsonb,jsonb)','9706a1188c4c33ed915417d72db0c457b96ab852bf185abc4d009cabe901b407','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_feedback(uuid,uuid,text,jsonb,jsonb)','6f8029bd8b758d43216ae445e9598a113cfb8eaa5edba86d53c99da7c090f3d2','private.ct_native_entry(''feedback'',$3,$4,$5)'),
  ('public.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)','487b9725309a31fc19f89f10dfc32ced6a9e94b21acbbcc232bd57318c3bb48a','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_task_drafts(uuid,uuid,text,jsonb,jsonb)','0088cd2451438bf1bcfe3196671252f50fffcbe6c34e2f3c3c31d8057d498ed9','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_task_privacy(uuid,uuid,text,jsonb)','4a94764cd11b8a7e8a021710e277c57458dd445d9bfd51842c216e77e7fd2b4f','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_task_retention(uuid,uuid,text,jsonb)','0c394c2b1444eab1f928fd44ad821afc1b1a042d1a4208f24ed77fba12868a06','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)','4179d9d0435d142b9c895bae9c65ff4c11fd6bc49a942eaa56cbaa840644cb34','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_task_sources(uuid,uuid,text,jsonb,jsonb)','a8f197887b03367577d5321d88dd8e0855e0e967506ea330a1e40d02890d5bb0','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_teacher_task_student_work(uuid,uuid,text,jsonb,jsonb)','b2de54f4091286fb4eb4d2c1722ee6f59e07b0b6856d204b15ca3db02477ef8b','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_unit_materials(uuid,uuid,text,text,jsonb)','3e091324fe07ed8f6eac0a8b773f1c42257f1e7c47ecdf8a95e7674895a0e790','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','3f0d89a484426a6a2506678cf950ce9195319fdac9b99c70340bbf5ab71382dd','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.service_written_work(uuid,uuid,text,jsonb,jsonb)','681a24f433bdbe3b15d4aaee7ba78432e2d5e21471a87a1e009c37171a28722f','private.ct_native_entry(''written'',$3,$4,$5)'),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb)','63df6f402c14e4ed84e53449802dd4029688f6e7e76e32fefe90072665a388f1','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)','6003d36114237d281663b9a62b4a21676cbb44b7e7c9113340e5ce0d1023fa97','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)','c103892e10700d95485d784dffc90e58a521cdb0ce2f99ff834634857c98913c','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)'),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)','1d6bca497de518f9d218f74a96a1715234305b7ffc4ee0912686ee931005a396','private.ct_native_entry(''global'',NULL,''{}''::jsonb,''{}''::jsonb)')
 ) AS spec(identity,source_sha256,guard_sql) LOOP
   ct_oid:=to_regprocedure(ct_spec.identity);
   IF ct_oid IS NULL THEN RAISE EXCEPTION 'curriculum_transition_entry_missing:%',ct_spec.identity; END IF;
   SELECT p.prosrc,l.lanname,jsonb_build_object('owner',p.proowner,'securityDefiner',p.prosecdef,
     'volatility',p.provolatile,'parallel',p.proparallel,'strict',p.proisstrict,'leakproof',p.proleakproof,
     'arguments',pg_get_function_arguments(p.oid),'result',pg_get_function_result(p.oid),'returnsSet',p.proretset,
     'config',p.proconfig,'acl',p.proacl,'cost',p.procost,'rows',p.prorows)
   INTO ct_source,ct_language,ct_metadata FROM pg_proc p JOIN pg_language l ON l.oid=p.prolang WHERE p.oid=ct_oid;
   IF encode(sha256(convert_to(ct_source,'UTF8')),'hex') IS DISTINCT FROM ct_spec.source_sha256
     OR ct_language NOT IN ('sql','plpgsql') OR ct_metadata->>'volatility'<>'v'
   THEN RAISE EXCEPTION 'curriculum_transition_entry_source_changed:%',ct_spec.identity; END IF;
   IF ct_language='plpgsql' THEN
     ct_directives:=coalesce(substring(ct_source from '^([[:space:]]*#[^\n]+\n)+'),'');
     -- Normalize only the final whitespace/delimiter run. rtrim(text)
     -- alone removes spaces, not newlines, and can append a second standalone
     -- semicolon. The reviewed bodies end in END plus this delimiter run.
     ct_guarded:=rtrim(substr(ct_source,length(ct_directives)+1),E' \t\r\n;')||';';
     ct_guarded:=ct_directives||E'\nBEGIN\n PERFORM '||ct_spec.guard_sql||E';\n'||ct_guarded||E'\nEND;\n';
   ELSE
     ct_guarded:='SELECT '||ct_spec.guard_sql||E';\n'||ct_source;
   END IF;
   ct_definition:=pg_get_functiondef(ct_oid);
   ct_position:=strpos(ct_definition,E'\nAS ');
   IF ct_position=0 THEN RAISE EXCEPTION 'curriculum_transition_entry_definition_shape:%',ct_spec.identity; END IF;
   ct_header:=left(ct_definition,ct_position-1);
   EXECUTE ct_header||E'\nAS '||quote_literal(ct_guarded)||E';\n';
   IF to_regprocedure(ct_spec.identity)::oid IS DISTINCT FROM ct_oid THEN RAISE EXCEPTION 'curriculum_transition_entry_oid_changed'; END IF;
   SELECT jsonb_build_object('owner',p.proowner,'securityDefiner',p.prosecdef,
     'volatility',p.provolatile,'parallel',p.proparallel,'strict',p.proisstrict,'leakproof',p.proleakproof,
     'arguments',pg_get_function_arguments(p.oid),'result',pg_get_function_result(p.oid),'returnsSet',p.proretset,
     'config',p.proconfig,'acl',p.proacl,'cost',p.procost,'rows',p.prorows)
   INTO ct_after_metadata FROM pg_proc p WHERE p.oid=ct_oid;
   IF ct_after_metadata IS DISTINCT FROM ct_metadata THEN RAISE EXCEPTION 'curriculum_transition_entry_metadata_changed:%',ct_spec.identity; END IF;
   INSERT INTO private.curriculum_transition_entry_bindings(identity,function_oid,source_sha256,guarded_sha256,metadata)
   VALUES(ct_spec.identity,ct_oid,ct_spec.source_sha256,encode(sha256(convert_to(ct_guarded,'UTF8')),'hex'),ct_metadata);
 END LOOP;
END;$install_entries$;
