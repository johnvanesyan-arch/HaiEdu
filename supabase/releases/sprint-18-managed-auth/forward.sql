-- MANAGED NORMAL-AUTH FORWARD PACKAGE. Root alone owns target approval/application.
-- Exactly12 local inputs, substituting only managed stage7. No historical replay/adoption or content activation.
-- Auth6 origin/local firing is the explicitly accepted profile; replica-mode Auth writes are outside its runtime guarantee.
BEGIN;SET LOCAL search_path=pg_catalog;SET LOCAL lock_timeout='1s';SET LOCAL statement_timeout='15s';SET LOCAL transaction_timeout='15s';SET LOCAL idle_in_transaction_session_timeout='20s';
DO $managed_mutex$ BEGIN IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))THEN RAISE EXCEPTION 'sprint18_managed_install_busy' USING ERRCODE='55P03';END IF;END;$managed_mutex$;
DO $managed_authority$
DECLARE is_super boolean;
BEGIN
 SELECT rolsuper INTO is_super FROM pg_catalog.pg_roles WHERE rolname=current_user;
 IF current_user<>'postgres' OR current_setting('server_version_num')<>'170006'
 THEN RAISE EXCEPTION 'sprint18_managed_execution_identity_required';END IF;
 IF NOT is_super AND NOT pg_catalog.pg_has_role(current_user,'postgres','USAGE')
 THEN RAISE EXCEPTION 'sprint18_managed_app_owner_authority_required';END IF;
 IF NOT (pg_catalog.has_schema_privilege('public','USAGE') AND pg_catalog.has_schema_privilege('public','CREATE')
   AND pg_catalog.has_schema_privilege('private','USAGE') AND pg_catalog.has_schema_privilege('private','CREATE')
   AND pg_catalog.has_schema_privilege('auth','USAGE') AND pg_catalog.has_database_privilege(current_database(),'TEMP'))
 THEN RAISE EXCEPTION 'sprint18_managed_schema_authority_required';END IF;
 IF NOT (pg_catalog.has_table_privilege('auth.users','SELECT') AND pg_catalog.has_table_privilege('auth.users','TRIGGER')
   AND pg_catalog.has_table_privilege('auth.sessions','SELECT') AND pg_catalog.has_table_privilege('auth.sessions','TRIGGER'))
 THEN RAISE EXCEPTION 'sprint18_managed_auth_install_privilege_required';END IF;
 IF NOT (pg_catalog.has_any_column_privilege('auth.users','UPDATE')
   AND pg_catalog.has_any_column_privilege('auth.sessions','UPDATE'))
 THEN RAISE EXCEPTION 'sprint18_managed_auth_runtime_row_lock_privilege_required';END IF;
 IF NOT pg_catalog.has_table_privilege('auth.sessions','DELETE')
 THEN RAISE EXCEPTION 'sprint18_managed_auth_session_erasure_privilege_required';END IF;
END;$managed_authority$;
LOCK TABLE auth.sessions IN ACCESS SHARE MODE NOWAIT;
LOCK TABLE auth.users IN ACCESS SHARE MODE NOWAIT;
LOCK TABLE private.active_curriculum_release_units IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.assessment_presentation_configuration IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.learning_answer_receipts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.learning_session_item_option_orders IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.mastery_form_selection_bindings IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.mastery_form_serialization_fences IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.teacher_feedback_drafts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.teacher_feedback_receipts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE private.teacher_task_privacy_scopes IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.academic_mastery_policy_activation IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.academic_mastery_policy_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.academic_years IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_blueprint_items IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_blueprints IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_form_items IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_forms IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_policy_bindings IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_pool_curriculum_reconciliations IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_pool_items IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.assessment_pools IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.attempts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.chapter_mastery_states IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.chapter_review_cycles IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.chapter_review_item_exposures IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.chapter_review_requirements IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.chapter_review_sessions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.classes IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_reconciliation_runs IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_release_gate_checks IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_release_item_families IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_release_outcomes IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_release_reconciliations IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_release_skills IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_release_units IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.curriculum_releases IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.institutional_class_enrollments IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.institutional_memberships IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.item_answer_keys IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.item_families IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.item_family_curriculum_reconciliations IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.item_misconception_mappings IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.item_options IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.item_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.items IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_assessed_audio IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_audio_deliveries IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_model_configurations IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_model_runtime_bindings IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_response_drafts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_session_items IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_sessions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_source_family_exposures IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.learning_task_set_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.legacy_learning_blueprint_mappings IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.mastery_check_attempts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.misconceptions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.recommendation_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.remediation_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.resource_assignment_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.resource_assignment_recipients IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.resource_assignments IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.runtime_builds IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.schools IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.student_item_exposure_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.student_skill_mastery IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.student_skill_mastery_by_release IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.subject_programs IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.subjects IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.supplementary_resource_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.supplementary_resource_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_assignments IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_subject_authorizations IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_cleanup_runs IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_deliveries IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_delivery_cancellations IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_delivery_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_delivery_recipients IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_drafts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_erasure_jobs IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_response_files IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_review_drafts IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_reviews IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_source_files IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_storage_deletions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_student_work IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_submissions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.teacher_task_work_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.unit_material_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.unit_material_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.units IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.writing_assignment_events IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.writing_assignment_recipients IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.writing_assignments IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.written_reviews IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.written_submissions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.written_task_versions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
LOCK TABLE public.written_work IN SHARE ROW EXCLUSIVE MODE NOWAIT;
DO $managed_provider$ DECLARE s jsonb;actual jsonb;rel oid;BEGIN FOR s IN SELECT value FROM jsonb_array_elements($auth$[{"name":"auth.sessions","owner":"supabase_auth_admin","columns":[["id","pg_catalog","uuid",-1,true,"",""],["user_id","pg_catalog","uuid",-1,true,"",""],["created_at","pg_catalog","timestamptz",-1,false,"",""],["updated_at","pg_catalog","timestamptz",-1,false,"",""],["factor_id","pg_catalog","uuid",-1,false,"",""],["aal","auth","aal_level",-1,false,"",""],["not_after","pg_catalog","timestamptz",-1,false,"",""],["refreshed_at","pg_catalog","timestamp",-1,false,"",""],["user_agent","pg_catalog","text",-1,false,"",""],["ip","pg_catalog","inet",-1,false,"",""],["tag","pg_catalog","text",-1,false,"",""],["oauth_client_id","pg_catalog","uuid",-1,false,"",""],["refresh_token_hmac_key","pg_catalog","text",-1,false,"",""],["refresh_token_counter","pg_catalog","int8",-1,false,"",""],["scopes","pg_catalog","text",-1,false,"",""]],"triggerCount":0},{"name":"auth.users","owner":"supabase_auth_admin","columns":[["instance_id","pg_catalog","uuid",-1,false,"",""],["id","pg_catalog","uuid",-1,true,"",""],["aud","pg_catalog","varchar",259,false,"",""],["role","pg_catalog","varchar",259,false,"",""],["email","pg_catalog","varchar",259,false,"",""],["encrypted_password","pg_catalog","varchar",259,false,"",""],["email_confirmed_at","pg_catalog","timestamptz",-1,false,"",""],["invited_at","pg_catalog","timestamptz",-1,false,"",""],["confirmation_token","pg_catalog","varchar",259,false,"",""],["confirmation_sent_at","pg_catalog","timestamptz",-1,false,"",""],["recovery_token","pg_catalog","varchar",259,false,"",""],["recovery_sent_at","pg_catalog","timestamptz",-1,false,"",""],["email_change_token_new","pg_catalog","varchar",259,false,"",""],["email_change","pg_catalog","varchar",259,false,"",""],["email_change_sent_at","pg_catalog","timestamptz",-1,false,"",""],["last_sign_in_at","pg_catalog","timestamptz",-1,false,"",""],["raw_app_meta_data","pg_catalog","jsonb",-1,false,"",""],["raw_user_meta_data","pg_catalog","jsonb",-1,false,"",""],["is_super_admin","pg_catalog","bool",-1,false,"",""],["created_at","pg_catalog","timestamptz",-1,false,"",""],["updated_at","pg_catalog","timestamptz",-1,false,"",""],["phone","pg_catalog","text",-1,false,"",""],["phone_confirmed_at","pg_catalog","timestamptz",-1,false,"",""],["phone_change","pg_catalog","text",-1,false,"",""],["phone_change_token","pg_catalog","varchar",259,false,"",""],["phone_change_sent_at","pg_catalog","timestamptz",-1,false,"",""],["confirmed_at","pg_catalog","timestamptz",-1,false,"","s"],["email_change_token_current","pg_catalog","varchar",259,false,"",""],["email_change_confirm_status","pg_catalog","int2",-1,false,"",""],["banned_until","pg_catalog","timestamptz",-1,false,"",""],["reauthentication_token","pg_catalog","varchar",259,false,"",""],["reauthentication_sent_at","pg_catalog","timestamptz",-1,false,"",""],["is_sso_user","pg_catalog","bool",-1,true,"",""],["deleted_at","pg_catalog","timestamptz",-1,false,"",""],["is_anonymous","pg_catalog","bool",-1,true,"",""]],"triggerCount":1}]$auth$::jsonb)LOOP SELECT c.oid INTO rel FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=split_part(s->>'name','.',1)AND c.relname=split_part(s->>'name','.',2);IF rel IS NULL OR(SELECT pg_catalog.pg_get_userbyid(relowner)FROM pg_catalog.pg_class WHERE oid=rel)IS DISTINCT FROM s->>'owner' THEN RAISE EXCEPTION 'sprint18_managed_provider_prerequisite_drift';END IF;SELECT jsonb_agg(jsonb_build_array(a.attname,n.nspname,t.typname,a.atttypmod,a.attnotnull,a.attidentity,a.attgenerated)ORDER BY a.attnum)INTO actual FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_type t ON t.oid=a.atttypid JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace WHERE a.attrelid=rel AND a.attnum>0 AND NOT a.attisdropped;IF actual IS DISTINCT FROM s->'columns' THEN RAISE EXCEPTION 'sprint18_managed_provider_column_drift';END IF;IF(SELECT count(*)FROM pg_catalog.pg_trigger WHERE tgrelid=rel AND NOT tgisinternal)IS DISTINCT FROM(s->>'triggerCount')::bigint THEN RAISE EXCEPTION 'sprint18_managed_provider_trigger_drift';END IF;END LOOP;END;$managed_provider$;
DO $managed_scope$ DECLARE actual text;BEGIN
-- READ ONLY. Application structure and permissions, never application rows.
-- Run with search_path=pg_catalog in a read-only transaction for canonical names.
WITH app_relations AS (
  SELECT c.*, n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE (n.nspname,c.relname) IN(('private','active_curriculum_release_units'),('private','assessment_presentation_configuration'),('private','baseline_compatibility_events'),('private','baseline_compatibility_mappings'),('private','baseline_compatibility_versions'),('private','ct_footprint_mapping_links'),('private','ct_footprint_permits'),('private','ct_footprint_transactions'),('private','ct_gate_registry'),('private','ct_learner_row_attestations'),('private','curriculum_transition_entry_bindings'),('private','curriculum_transition_participants'),('private','curriculum_transition_receipts'),('private','curriculum_transition_scopes'),('private','curriculum_work_holds'),('private','learning_answer_receipts'),('private','learning_session_item_option_orders'),('private','mastery_form_selection_bindings'),('private','mastery_form_serialization_fences'),('private','student_erasure_scopes'),('private','teacher_feedback_drafts'),('private','teacher_feedback_receipts'),('private','teacher_task_privacy_scopes'),('public','academic_mastery_policy_activation'),('public','academic_mastery_policy_versions'),('public','academic_years'),('public','assessment_blueprint_items'),('public','assessment_blueprints'),('public','assessment_form_items'),('public','assessment_forms'),('public','assessment_policy_bindings'),('public','assessment_pool_curriculum_reconciliations'),('public','assessment_pool_items'),('public','assessment_pools'),('public','attempts'),('public','chapter_mastery_states'),('public','chapter_review_cycles'),('public','chapter_review_item_exposures'),('public','chapter_review_requirements'),('public','chapter_review_sessions'),('public','classes'),('public','curriculum_reconciliation_runs'),('public','curriculum_release_gate_checks'),('public','curriculum_release_item_families'),('public','curriculum_release_outcomes'),('public','curriculum_release_reconciliations'),('public','curriculum_release_skills'),('public','curriculum_release_units'),('public','curriculum_releases'),('public','institutional_class_enrollments'),('public','institutional_memberships'),('public','item_answer_keys'),('public','item_families'),('public','item_family_curriculum_reconciliations'),('public','item_misconception_mappings'),('public','item_options'),('public','item_versions'),('public','items'),('public','learning_assessed_audio'),('public','learning_audio_deliveries'),('public','learning_model_configurations'),('public','learning_model_runtime_bindings'),('public','learning_response_drafts'),('public','learning_session_items'),('public','learning_sessions'),('public','learning_source_family_exposures'),('public','learning_task_set_versions'),('public','legacy_learning_blueprint_mappings'),('public','mastery_check_attempts'),('public','misconceptions'),('public','profiles'),('public','recommendation_events'),('public','remediation_events'),('public','resource_assignment_events'),('public','resource_assignment_recipients'),('public','resource_assignments'),('public','runtime_builds'),('public','schools'),('public','student_item_exposure_events'),('public','student_skill_mastery'),('public','student_skill_mastery_by_release'),('public','subject_programs'),('public','subjects'),('public','supplementary_resource_events'),('public','supplementary_resource_versions'),('public','teacher_assignments'),('public','teacher_subject_authorizations'),('public','teacher_task_cleanup_runs'),('public','teacher_task_deliveries'),('public','teacher_task_delivery_cancellations'),('public','teacher_task_delivery_events'),('public','teacher_task_delivery_recipients'),('public','teacher_task_drafts'),('public','teacher_task_erasure_jobs'),('public','teacher_task_response_files'),('public','teacher_task_review_drafts'),('public','teacher_task_reviews'),('public','teacher_task_source_files'),('public','teacher_task_storage_deletions'),('public','teacher_task_student_work'),('public','teacher_task_submissions'),('public','teacher_task_versions'),('public','teacher_task_work_events'),('public','unit_material_events'),('public','unit_material_versions'),('public','units'),('public','writing_assignment_events'),('public','writing_assignment_recipients'),('public','writing_assignments'),('public','written_reviews'),('public','written_submissions'),('public','written_task_versions'),('public','written_work')) AND c.relkind IN ('r','v','S')
), app_functions AS (
  SELECT p.*, n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname,p.proname) IN(('private','assert_baseline_compatibility_actor'),('private','baseline_compatibility_fingerprint'),('private','baseline_compatibility_provenance'),('private','baseline_source_evidence_fingerprint'),('private','ct_answer_link_update_safe'),('private','ct_atomic_launch_entry'),('private','ct_context_entry'),('private','ct_existing_help_entry'),('private','ct_existing_item_entry'),('private','ct_existing_operation_entry'),('private','ct_existing_session_entry'),('private','ct_first_activation_footprint_begin'),('private','ct_footprint_begin'),('private','ct_footprint_business_done'),('private','ct_footprint_digest'),('private','ct_footprint_expect'),('private','ct_footprint_guard'),('private','ct_footprint_metadata'),('private','ct_footprint_metadata_trigger'),('private','ct_footprint_row_hash'),('private','ct_footprint_seal'),('private','ct_gate_assert_programmes'),('private','ct_gate_attest'),('private','ct_gate_global'),('private','ct_gate_learner'),('private','ct_gate_programme'),('private','ct_launch_binding_entry'),('private','ct_launch_entry'),('private','ct_learner_resource_final_before'),('private','ct_learner_resource_guard'),('private','ct_learner_resource_statement_cleanup'),('private','ct_native_entry'),('private','ct_new_launch_entry'),('private','ct_promotion_footprint_begin'),('private','ct_routing_changed'),('private','ct_row_programmes'),('private','ct_writer_row_guard'),('private','ct_writer_statement_guard'),('private','curriculum_first_activation_history_present'),('private','curriculum_first_activation_normalize'),('private','curriculum_first_activation_observe'),('private','curriculum_first_activation_state'),('private','curriculum_promotion_normalize'),('private','curriculum_promotion_observe'),('private','curriculum_promotion_ready'),('private','curriculum_promotion_state'),('private','curriculum_transition_apply_state'),('private','curriculum_transition_assert_actor'),('private','curriculum_transition_assert_preview_actor'),('private','curriculum_transition_attempt_in_scope'),('private','curriculum_transition_context_active'),('private','curriculum_transition_finalize'),('private','curriculum_transition_lock_closure'),('private','curriculum_transition_normalize'),('private','curriculum_transition_observe'),('private','curriculum_transition_preflight_actor'),('private','curriculum_transition_preflight_rows'),('private','curriculum_transition_preview_state'),('private','curriculum_transition_receipt_json'),('private','curriculum_transition_session_in_scope'),('private','curriculum_transition_source_valid'),('private','curriculum_transition_state'),('private','curriculum_transition_try_learners'),('private','curriculum_work_blocks_transition'),('private','curriculum_work_can_continue'),('private','curriculum_work_fingerprint'),('private','curriculum_work_hold_json'),('private','curriculum_work_item'),('private','curriculum_work_session_context'),('private','curriculum_work_typed_text'),('private','curriculum_work_writing_context'),('private','erase_student_data_legacy'),('private','governed_operation_before_recovery'),('private','guard_baseline_compatibility_immutability'),('private','guard_curriculum_transition_receipt'),('private','guard_curriculum_transition_status'),('private','guard_curriculum_work_hold'),('private','guard_governed_learning_session'),('private','learning_response_draft_is_blank'),('private','lock_baseline_compatibility_mapping'),('private','lock_governed_learning_session'),('private','scoped_chapter_baseline'),('private','service_resource_assignments'),('private','service_supplementary_resources'),('private','service_teacher_feedback'),('private','service_teacher_task_delivery'),('private','service_teacher_task_drafts'),('private','service_teacher_task_privacy'),('private','service_teacher_task_retention'),('private','service_teacher_task_review'),('private','service_teacher_task_sources'),('private','service_teacher_task_student_work'),('private','service_unit_materials'),('private','service_writing_assignments'),('private','service_written_work'),('private','student_assignment_activity'),('private','student_erasure_scope_active'),('private','student_history_numeric_object'),('private','student_history_policy'),('private','student_history_reporting'),('private','student_history_score'),('private','student_history_session'),('private','student_history_writing'),('private','student_unit_guides'),('private','validate_baseline_compatibility'),('public','approve_item_if_family_qa_current'),('public','erase_student_data'),('public','finalize_chapter_review_atomic'),('public','finalize_mastery_check_atomic'),('public','guard_practice_diagnostic_attempt'),('public','guard_practice_diagnostic_item'),('public','guard_practice_diagnostic_session'),('public','record_graded_attempt'),('public','record_remediation_help_atomic'),('public','record_session_graded_attempt'),('public','reject_pilot_participant_history_mutation'),('public','reject_recommendation_event_mutation'),('public','reject_student_account_acceptance_mutation_14c'),('public','service_accept_staff_invite_14b'),('public','service_accept_student_invitation_14c'),('public','service_assessed_audio'),('public','service_baseline_compatibility'),('public','service_baseline_compatibility_privacy_counts'),('public','service_bind_assessment_policy'),('public','service_bootstrap_school_14b'),('public','service_create_school_year_14b'),('public','service_create_teacher_class_14b'),('public','service_curriculum_first_activation'),('public','service_curriculum_promotion'),('public','service_curriculum_transition'),('public','service_curriculum_transition_privacy_counts'),('public','service_curriculum_work'),('public','service_curriculum_work_privacy_counts'),('public','service_end_institutional_enrollment_14b'),('public','service_end_institutional_membership_14b'),('public','service_ensure_session_item_option_order'),('public','service_finalize_item_exposure'),('public','service_governed_learning_operation'),('public','service_grant_teacher_subject_14b'),('public','service_launch_governed_learning'),('public','service_learning_audio'),('public','service_learning_task_set'),('public','service_legacy_answer_response'),('public','service_materialize_item_variant'),('public','service_offboard_school_teacher_14b'),('public','service_record_answer_atomic'),('public','service_record_governed_recommendation_event'),('public','service_record_item_exposure'),('public','service_record_item_help'),('public','service_record_session_answer_atomic'),('public','service_redeem_institutional_invitation_14b'),('public','service_redeem_institutional_join_code_14c'),('public','service_rename_teacher_class_14b'),('public','service_resource_assignments'),('public','service_resume_governed_learning'),('public','service_review_misconception'),('public','service_revoke_teacher_subject_14b'),('public','service_save_item_content_revision'),('public','service_set_school_teacher_archived_14b'),('public','service_set_school_year_archived_14b'),('public','service_set_teacher_class_active_14b'),('public','service_start_governed_session_atomic'),('public','service_student_assignment_activity'),('public','service_student_history'),('public','service_student_learning_dashboard'),('public','service_supplementary_resources'),('public','service_teacher_feedback'),('public','service_teacher_task_delivery'),('public','service_teacher_task_drafts'),('public','service_teacher_task_privacy'),('public','service_teacher_task_retention'),('public','service_teacher_task_review'),('public','service_teacher_task_sources'),('public','service_teacher_task_student_work'),('public','service_unit_materials'),('public','service_writing_assignments'),('public','service_written_work'),('public','start_chapter_review_atomic'),('public','start_initial_diagnostic_atomic'),('public','start_mastery_check_atomic'))
)
SELECT encode(sha256(convert_to(jsonb_build_object(
  'schemas', (SELECT jsonb_agg(jsonb_build_object(
    'name',n.nspname,'owner',pg_get_userbyid(n.nspowner),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),
      'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
      'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type)
      FROM aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a)
    ) ORDER BY n.nspname) FROM pg_namespace n WHERE n.nspname IN ('public','private')),
  'enums',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'name',t.typname,
    'owner',pg_get_userbyid(t.typowner),'labels',(SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(coalesce(t.typacl,acldefault('T',t.typowner))) a)
    ) ORDER BY n.nspname,t.typname) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname IN ('public','private') AND t.typtype='e'),
  'relations',(SELECT jsonb_agg(jsonb_build_object(
    'schema',c.nspname,'name',c.relname,'kind',c.relkind,'owner',pg_get_userbyid(c.relowner),
    'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,'options',c.reloptions,
    'persistence',c.relpersistence,'replicaIdentity',c.relreplident,
    'comment',obj_description(c.oid,'pg_class'),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 'S'::"char" ELSE 'r'::"char" END,c.relowner))) a),
    'columns',(SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
      'notNull',a.attnotnull,'identity',a.attidentity,'generated',a.attgenerated,
      'default',pg_get_expr(d.adbin,d.adrelid),'collation',CASE WHEN a.attcollation<>t.typcollation THEN a.attcollation::regcollation::text END,
      'storage',a.attstorage,'compression',a.attcompression,'statistics',a.attstattarget,'options',a.attoptions,
      'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(ca.grantor),'grantee',CASE WHEN ca.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(ca.grantee) END,'privilege',ca.privilege_type,'grantable',ca.is_grantable) ORDER BY CASE WHEN ca.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(ca.grantee) END,ca.privilege_type) FROM aclexplode(a.attacl) ca),
      'comment',col_description(c.oid,a.attnum)) ORDER BY a.attnum)
      FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
    'constraints',(SELECT jsonb_agg(jsonb_build_object('name',k.conname,'type',k.contype,'definition',pg_get_constraintdef(k.oid,true),'validated',k.convalidated,'deferrable',k.condeferrable,'deferred',k.condeferred) ORDER BY k.conname) FROM pg_constraint k WHERE k.conrelid=c.oid),
    'indexes',(SELECT jsonb_agg(jsonb_build_object('name',ic.relname,'definition',pg_get_indexdef(i.indexrelid),
      'constraint',(SELECT k.conname FROM pg_constraint k WHERE k.conindid=i.indexrelid AND k.conrelid=c.oid AND k.contype IN ('p','u','x')),
      'valid',i.indisvalid,'ready',i.indisready,'replicaIdentity',i.indisreplident,'clustered',i.indisclustered,
      'comment',obj_description(ic.oid,'pg_class')) ORDER BY ic.relname) FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid WHERE i.indrelid=c.oid),
    'policies',(SELECT jsonb_agg(jsonb_build_object('name',p.polname,'command',p.polcmd,'permissive',p.polpermissive,
      'roles',(SELECT jsonb_agg(CASE WHEN x=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x) END ORDER BY CASE WHEN x=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x) END) FROM unnest(p.polroles) x),
      'using',pg_get_expr(p.polqual,p.polrelid),'check',pg_get_expr(p.polwithcheck,p.polrelid)) ORDER BY p.polname)
      FROM pg_policy p WHERE p.polrelid=c.oid),
    'viewDefinition',CASE WHEN c.relkind='v' THEN pg_get_viewdef(c.oid,false) END,
    'viewDependencies',CASE WHEN c.relkind='v' THEN (SELECT jsonb_agg(DISTINCT format('%I.%I',dn.nspname,dc.relname))
      FROM pg_rewrite r JOIN pg_depend d ON d.classid='pg_rewrite'::regclass AND d.objid=r.oid AND d.refclassid='pg_class'::regclass
      JOIN pg_class dc ON dc.oid=d.refobjid JOIN pg_namespace dn ON dn.oid=dc.relnamespace
      WHERE r.ev_class=c.oid AND dc.oid<>c.oid AND dc.relkind='v' AND dn.nspname IN('public','private')) END,
    'sequence',CASE WHEN c.relkind='S' THEN (SELECT jsonb_build_object('type',format_type(s.seqtypid,NULL),'start',s.seqstart::text,'increment',s.seqincrement::text,'min',s.seqmin::text,'max',s.seqmax::text,'cache',s.seqcache::text,'cycle',s.seqcycle,
      'ownedBy',(SELECT format('%I.%I.%I',rn.nspname,rc.relname,a.attname) FROM pg_depend dep JOIN pg_class rc ON rc.oid=dep.refobjid JOIN pg_namespace rn ON rn.oid=rc.relnamespace JOIN pg_attribute a ON a.attrelid=rc.oid AND a.attnum=dep.refobjsubid WHERE dep.classid='pg_class'::regclass AND dep.objid=c.oid AND dep.refclassid='pg_class'::regclass AND dep.deptype IN('a','i')),
      'dependencyType',(SELECT dep.deptype FROM pg_depend dep WHERE dep.classid='pg_class'::regclass AND dep.objid=c.oid AND dep.refclassid='pg_class'::regclass AND dep.deptype IN('a','i')))
      FROM pg_sequence s WHERE s.seqrelid=c.oid) END
    ) ORDER BY c.nspname,c.relname) FROM app_relations c),
  'functions',(SELECT jsonb_agg(jsonb_build_object('schema',p.nspname,'name',p.proname,
    'arguments',pg_get_function_identity_arguments(p.oid),'definition',pg_get_functiondef(p.oid),
    'owner',pg_get_userbyid(p.proowner),'comment',obj_description(p.oid,'pg_proc'),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a)
    ) ORDER BY p.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) FROM app_functions p),
  'triggers',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'table',c.relname,'name',t.tgname,
    'definition',pg_get_triggerdef(t.oid,false),'enabled',t.tgenabled,'comment',obj_description(t.oid,'pg_trigger')) ORDER BY n.nspname,c.relname,t.tgname)
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE NOT t.tgisinternal AND ((n.nspname,c.relname) IN(('auth','sessions'),('auth','users'),('private','active_curriculum_release_units'),('private','assessment_presentation_configuration'),('private','baseline_compatibility_events'),('private','baseline_compatibility_mappings'),('private','baseline_compatibility_versions'),('private','ct_footprint_mapping_links'),('private','ct_footprint_permits'),('private','ct_footprint_transactions'),('private','ct_gate_registry'),('private','ct_learner_row_attestations'),('private','curriculum_transition_entry_bindings'),('private','curriculum_transition_participants'),('private','curriculum_transition_receipts'),('private','curriculum_transition_scopes'),('private','curriculum_work_holds'),('private','learning_answer_receipts'),('private','learning_session_item_option_orders'),('private','mastery_form_selection_bindings'),('private','mastery_form_serialization_fences'),('private','student_erasure_scopes'),('private','teacher_feedback_drafts'),('private','teacher_feedback_receipts'),('private','teacher_task_privacy_scopes'),('public','academic_mastery_policy_activation'),('public','academic_mastery_policy_versions'),('public','academic_years'),('public','assessment_blueprint_items'),('public','assessment_blueprints'),('public','assessment_form_items'),('public','assessment_forms'),('public','assessment_policy_bindings'),('public','assessment_pool_curriculum_reconciliations'),('public','assessment_pool_items'),('public','assessment_pools'),('public','attempts'),('public','chapter_mastery_states'),('public','chapter_review_cycles'),('public','chapter_review_item_exposures'),('public','chapter_review_requirements'),('public','chapter_review_sessions'),('public','classes'),('public','curriculum_reconciliation_runs'),('public','curriculum_release_gate_checks'),('public','curriculum_release_item_families'),('public','curriculum_release_outcomes'),('public','curriculum_release_reconciliations'),('public','curriculum_release_skills'),('public','curriculum_release_units'),('public','curriculum_releases'),('public','institutional_class_enrollments'),('public','institutional_memberships'),('public','item_answer_keys'),('public','item_families'),('public','item_family_curriculum_reconciliations'),('public','item_misconception_mappings'),('public','item_options'),('public','item_versions'),('public','items'),('public','learning_assessed_audio'),('public','learning_audio_deliveries'),('public','learning_model_configurations'),('public','learning_model_runtime_bindings'),('public','learning_response_drafts'),('public','learning_session_items'),('public','learning_sessions'),('public','learning_source_family_exposures'),('public','learning_task_set_versions'),('public','legacy_learning_blueprint_mappings'),('public','mastery_check_attempts'),('public','misconceptions'),('public','profiles'),('public','recommendation_events'),('public','remediation_events'),('public','resource_assignment_events'),('public','resource_assignment_recipients'),('public','resource_assignments'),('public','runtime_builds'),('public','schools'),('public','student_item_exposure_events'),('public','student_skill_mastery'),('public','student_skill_mastery_by_release'),('public','subject_programs'),('public','subjects'),('public','supplementary_resource_events'),('public','supplementary_resource_versions'),('public','teacher_assignments'),('public','teacher_subject_authorizations'),('public','teacher_task_cleanup_runs'),('public','teacher_task_deliveries'),('public','teacher_task_delivery_cancellations'),('public','teacher_task_delivery_events'),('public','teacher_task_delivery_recipients'),('public','teacher_task_drafts'),('public','teacher_task_erasure_jobs'),('public','teacher_task_response_files'),('public','teacher_task_review_drafts'),('public','teacher_task_reviews'),('public','teacher_task_source_files'),('public','teacher_task_storage_deletions'),('public','teacher_task_student_work'),('public','teacher_task_submissions'),('public','teacher_task_versions'),('public','teacher_task_work_events'),('public','unit_material_events'),('public','unit_material_versions'),('public','units'),('public','writing_assignment_events'),('public','writing_assignment_recipients'),('public','writing_assignments'),('public','written_reviews'),('public','written_submissions'),('public','written_task_versions'),('public','written_work')))),
  'defaultPrivileges',(SELECT jsonb_agg(jsonb_build_object('owner',pg_get_userbyid(d.defaclrole),'schema',n.nspname,'type',d.defaclobjtype,
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(d.defaclacl) a)) ORDER BY pg_get_userbyid(d.defaclrole),n.nspname,d.defaclobjtype)
    FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE n.nspname IN('public','private') OR d.defaclnamespace=0)
)::text,'UTF8')),'hex') INTO actual;

IF actual IS DISTINCT FROM '377924c950c91e532b66e31d4ec60c92f6147f24930538bc2c07ee0e737e5ee6' THEN RAISE EXCEPTION 'sprint18_managed_before_catalogue_drift';END IF;END;$managed_scope$;
CREATE TEMP TABLE s18_managed_existing_function_oids ON COMMIT DROP AS SELECT n.nspname,p.proname,p.proargtypes,p.oid FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE(n.nspname,p.proname)IN(('private','assert_baseline_compatibility_actor'),('private','baseline_compatibility_fingerprint'),('private','baseline_compatibility_provenance'),('private','baseline_source_evidence_fingerprint'),('private','ct_answer_link_update_safe'),('private','ct_atomic_launch_entry'),('private','ct_context_entry'),('private','ct_existing_help_entry'),('private','ct_existing_item_entry'),('private','ct_existing_operation_entry'),('private','ct_existing_session_entry'),('private','ct_first_activation_footprint_begin'),('private','ct_footprint_begin'),('private','ct_footprint_business_done'),('private','ct_footprint_digest'),('private','ct_footprint_expect'),('private','ct_footprint_guard'),('private','ct_footprint_metadata'),('private','ct_footprint_metadata_trigger'),('private','ct_footprint_row_hash'),('private','ct_footprint_seal'),('private','ct_gate_assert_programmes'),('private','ct_gate_attest'),('private','ct_gate_global'),('private','ct_gate_learner'),('private','ct_gate_programme'),('private','ct_launch_binding_entry'),('private','ct_launch_entry'),('private','ct_learner_resource_final_before'),('private','ct_learner_resource_guard'),('private','ct_learner_resource_statement_cleanup'),('private','ct_native_entry'),('private','ct_new_launch_entry'),('private','ct_promotion_footprint_begin'),('private','ct_routing_changed'),('private','ct_row_programmes'),('private','ct_writer_row_guard'),('private','ct_writer_statement_guard'),('private','curriculum_first_activation_history_present'),('private','curriculum_first_activation_normalize'),('private','curriculum_first_activation_observe'),('private','curriculum_first_activation_state'),('private','curriculum_promotion_normalize'),('private','curriculum_promotion_observe'),('private','curriculum_promotion_ready'),('private','curriculum_promotion_state'),('private','curriculum_transition_apply_state'),('private','curriculum_transition_assert_actor'),('private','curriculum_transition_assert_preview_actor'),('private','curriculum_transition_attempt_in_scope'),('private','curriculum_transition_context_active'),('private','curriculum_transition_finalize'),('private','curriculum_transition_lock_closure'),('private','curriculum_transition_normalize'),('private','curriculum_transition_observe'),('private','curriculum_transition_preflight_actor'),('private','curriculum_transition_preflight_rows'),('private','curriculum_transition_preview_state'),('private','curriculum_transition_receipt_json'),('private','curriculum_transition_session_in_scope'),('private','curriculum_transition_source_valid'),('private','curriculum_transition_state'),('private','curriculum_transition_try_learners'),('private','curriculum_work_blocks_transition'),('private','curriculum_work_can_continue'),('private','curriculum_work_fingerprint'),('private','curriculum_work_hold_json'),('private','curriculum_work_item'),('private','curriculum_work_session_context'),('private','curriculum_work_typed_text'),('private','curriculum_work_writing_context'),('private','erase_student_data_legacy'),('private','governed_operation_before_recovery'),('private','guard_baseline_compatibility_immutability'),('private','guard_curriculum_transition_receipt'),('private','guard_curriculum_transition_status'),('private','guard_curriculum_work_hold'),('private','guard_governed_learning_session'),('private','learning_response_draft_is_blank'),('private','lock_baseline_compatibility_mapping'),('private','lock_governed_learning_session'),('private','scoped_chapter_baseline'),('private','service_resource_assignments'),('private','service_supplementary_resources'),('private','service_teacher_feedback'),('private','service_teacher_task_delivery'),('private','service_teacher_task_drafts'),('private','service_teacher_task_privacy'),('private','service_teacher_task_retention'),('private','service_teacher_task_review'),('private','service_teacher_task_sources'),('private','service_teacher_task_student_work'),('private','service_unit_materials'),('private','service_writing_assignments'),('private','service_written_work'),('private','student_assignment_activity'),('private','student_erasure_scope_active'),('private','student_history_numeric_object'),('private','student_history_policy'),('private','student_history_reporting'),('private','student_history_score'),('private','student_history_session'),('private','student_history_writing'),('private','student_unit_guides'),('private','validate_baseline_compatibility'),('public','approve_item_if_family_qa_current'),('public','erase_student_data'),('public','finalize_chapter_review_atomic'),('public','finalize_mastery_check_atomic'),('public','guard_practice_diagnostic_attempt'),('public','guard_practice_diagnostic_item'),('public','guard_practice_diagnostic_session'),('public','record_graded_attempt'),('public','record_remediation_help_atomic'),('public','record_session_graded_attempt'),('public','reject_pilot_participant_history_mutation'),('public','reject_recommendation_event_mutation'),('public','reject_student_account_acceptance_mutation_14c'),('public','service_accept_staff_invite_14b'),('public','service_accept_student_invitation_14c'),('public','service_assessed_audio'),('public','service_baseline_compatibility'),('public','service_baseline_compatibility_privacy_counts'),('public','service_bind_assessment_policy'),('public','service_bootstrap_school_14b'),('public','service_create_school_year_14b'),('public','service_create_teacher_class_14b'),('public','service_curriculum_first_activation'),('public','service_curriculum_promotion'),('public','service_curriculum_transition'),('public','service_curriculum_transition_privacy_counts'),('public','service_curriculum_work'),('public','service_curriculum_work_privacy_counts'),('public','service_end_institutional_enrollment_14b'),('public','service_end_institutional_membership_14b'),('public','service_ensure_session_item_option_order'),('public','service_finalize_item_exposure'),('public','service_governed_learning_operation'),('public','service_grant_teacher_subject_14b'),('public','service_launch_governed_learning'),('public','service_learning_audio'),('public','service_learning_task_set'),('public','service_legacy_answer_response'),('public','service_materialize_item_variant'),('public','service_offboard_school_teacher_14b'),('public','service_record_answer_atomic'),('public','service_record_governed_recommendation_event'),('public','service_record_item_exposure'),('public','service_record_item_help'),('public','service_record_session_answer_atomic'),('public','service_redeem_institutional_invitation_14b'),('public','service_redeem_institutional_join_code_14c'),('public','service_rename_teacher_class_14b'),('public','service_resource_assignments'),('public','service_resume_governed_learning'),('public','service_review_misconception'),('public','service_revoke_teacher_subject_14b'),('public','service_save_item_content_revision'),('public','service_set_school_teacher_archived_14b'),('public','service_set_school_year_archived_14b'),('public','service_set_teacher_class_active_14b'),('public','service_start_governed_session_atomic'),('public','service_student_assignment_activity'),('public','service_student_history'),('public','service_student_learning_dashboard'),('public','service_supplementary_resources'),('public','service_teacher_feedback'),('public','service_teacher_task_delivery'),('public','service_teacher_task_drafts'),('public','service_teacher_task_privacy'),('public','service_teacher_task_retention'),('public','service_teacher_task_review'),('public','service_teacher_task_sources'),('public','service_teacher_task_student_work'),('public','service_unit_materials'),('public','service_writing_assignments'),('public','service_written_work'),('public','start_chapter_review_atomic'),('public','start_initial_diagnostic_atomic'),('public','start_mastery_check_atomic'));

-- exact source supabase/proposals/baseline-compatibility/schema.sql sha256=eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- LOCAL CANDIDATE ONLY. Not part of the hosted migration ledger/update plan.
-- Preserve original Diagnostic evidence; recognize only an exact prerequisite.

CREATE TABLE private.baseline_compatibility_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  target_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  version_no integer NOT NULL CHECK (version_no>0),
  source_fingerprint text NOT NULL CHECK (source_fingerprint ~ '^[a-f0-9]{64}$'),
  target_fingerprint text NOT NULL CHECK (target_fingerprint ~ '^[a-f0-9]{64}$'),
  definition jsonb NOT NULL CHECK (jsonb_typeof(definition)='object'),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','qualified','accepted','revoked')),
  qualification jsonb NOT NULL DEFAULT '{}'::jsonb,
  decision_reference text,
  accepted_by uuid,
  accepted_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(source_release_id,target_release_id,unit_id,version_no),
  CHECK (source_release_id<>target_release_id),
  CHECK ((status='accepted' AND accepted_by IS NOT NULL AND accepted_at IS NOT NULL AND decision_reference IS NOT NULL
    AND length(btrim(decision_reference)) BETWEEN 1 AND 2000) OR status<>'accepted')
);
CREATE TABLE private.baseline_compatibility_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES private.baseline_compatibility_versions(id),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.institutional_class_enrollments(id) ON DELETE CASCADE,
  source_session_id uuid NOT NULL REFERENCES public.learning_sessions(id) ON DELETE CASCADE,
  source_evidence_fingerprint text NOT NULL CHECK (source_evidence_fingerprint ~ '^[a-f0-9]{64}$'),
  target_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX baseline_compatibility_one_active_mapping ON private.baseline_compatibility_mappings
  (student_id,enrollment_id,target_release_id,unit_id) WHERE status='active';
CREATE INDEX baseline_compatibility_mapping_version ON private.baseline_compatibility_mappings(version_id);
CREATE INDEX baseline_compatibility_mapping_source ON private.baseline_compatibility_mappings(source_session_id);
CREATE INDEX baseline_compatibility_mapping_enrollment ON private.baseline_compatibility_mappings(enrollment_id);
CREATE INDEX baseline_compatibility_mapping_school ON private.baseline_compatibility_mappings(school_id);
CREATE TABLE private.baseline_compatibility_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES private.baseline_compatibility_versions(id),
  mapping_id uuid REFERENCES private.baseline_compatibility_mappings(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('created','qualified','accepted','version_revoked','granted','mapping_revoked')),
  actor_id uuid NOT NULL,
  actor_session_id uuid NOT NULL,
  actor_aal text NOT NULL CHECK (actor_aal IN ('aal1','aal2')),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX baseline_compatibility_events_version ON private.baseline_compatibility_events(version_id);
CREATE INDEX baseline_compatibility_events_mapping ON private.baseline_compatibility_events(mapping_id);
ALTER TABLE private.baseline_compatibility_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.baseline_compatibility_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.baseline_compatibility_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.baseline_compatibility_versions,private.baseline_compatibility_mappings,
  private.baseline_compatibility_events FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.guard_baseline_compatibility_immutability()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
  IF TG_OP='DELETE' THEN
    -- Cascaded privacy erasure retains its existing authority; direct service
    -- callers have no table write/delete permission. History is never removed
    -- by compatibility grant/revocation operations.
    IF TG_TABLE_NAME='baseline_compatibility_versions' OR pg_trigger_depth()<=1 THEN
      RAISE EXCEPTION 'baseline_compatibility_immutable';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_TABLE_NAME='baseline_compatibility_versions' THEN
    IF (to_jsonb(NEW)-ARRAY['status','qualification','decision_reference','accepted_by','accepted_at'])
       IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','qualification','decision_reference','accepted_by','accepted_at'])
      OR (OLD.status='revoked' AND NEW IS DISTINCT FROM OLD)
      OR (OLD.status='accepted' AND NEW.status NOT IN ('accepted','revoked'))
      OR (OLD.status='qualified' AND NEW.status NOT IN ('qualified','accepted','revoked'))
      OR (OLD.status='accepted' AND (NEW.qualification,NEW.decision_reference,NEW.accepted_by,NEW.accepted_at)
          IS DISTINCT FROM (OLD.qualification,OLD.decision_reference,OLD.accepted_by,OLD.accepted_at))
    THEN RAISE EXCEPTION 'baseline_compatibility_immutable'; END IF;
  ELSIF TG_TABLE_NAME='baseline_compatibility_mappings' THEN
    IF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status')
      OR (OLD.status='revoked' AND NEW.status<>'revoked')
    THEN RAISE EXCEPTION 'baseline_compatibility_immutable'; END IF;
  ELSE RAISE EXCEPTION 'baseline_compatibility_immutable'; END IF;
  RETURN NEW;
END;$function$;
CREATE TRIGGER baseline_compatibility_versions_immutable BEFORE UPDATE OR DELETE ON private.baseline_compatibility_versions
  FOR EACH ROW EXECUTE FUNCTION private.guard_baseline_compatibility_immutability();
CREATE TRIGGER baseline_compatibility_mappings_immutable BEFORE UPDATE OR DELETE ON private.baseline_compatibility_mappings
  FOR EACH ROW EXECUTE FUNCTION private.guard_baseline_compatibility_immutability();
CREATE TRIGGER baseline_compatibility_events_immutable BEFORE UPDATE OR DELETE ON private.baseline_compatibility_events
  FOR EACH ROW EXECUTE FUNCTION private.guard_baseline_compatibility_immutability();

CREATE OR REPLACE FUNCTION private.baseline_compatibility_fingerprint(p_release uuid,p_unit uuid)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE package jsonb;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.curriculum_release_units WHERE curriculum_release_id=p_release AND unit_id=p_unit)
    THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
  package:=jsonb_build_object('format','baseline-compatibility-package-v1','unitId',p_unit,
    'release',(SELECT to_jsonb(r)-ARRAY['status','effective_from','effective_to','activated_at','activated_by','created_at','updated_at','notes']
      FROM public.curriculum_releases r WHERE r.id=p_release),
    'units',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.unit_id) FROM public.curriculum_release_units r WHERE r.curriculum_release_id=p_release),
    'outcomes',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.learning_outcome_id) FROM public.curriculum_release_outcomes r WHERE r.curriculum_release_id=p_release),
    'skills',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.skill_id) FROM public.curriculum_release_skills r WHERE r.curriculum_release_id=p_release),
    'families',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.item_family_id) FROM public.curriculum_release_item_families r WHERE r.curriculum_release_id=p_release),
    'reconciliations',(SELECT jsonb_agg(jsonb_build_object('link',to_jsonb(l)-'created_at','run',to_jsonb(r)-ARRAY['created_at','completed_at','reviewed_by']) ORDER BY l.unit_id,l.reconciliation_id)
      FROM public.curriculum_release_reconciliations l JOIN public.curriculum_reconciliation_runs r ON r.id=l.reconciliation_id WHERE l.curriculum_release_id=p_release),
    'blueprints',(SELECT jsonb_agg(to_jsonb(b)-ARRAY['status','published_at','published_by','created_at','updated_at'] ORDER BY b.id)
      FROM public.assessment_blueprints b WHERE b.curriculum_release_id=p_release AND b.unit_id=p_unit),
    'items',(SELECT jsonb_agg(jsonb_build_object('membership',to_jsonb(i),'snapshot',v.snapshot) ORDER BY i.assessment_blueprint_id,i.item_id)
      FROM public.assessment_blueprint_items i JOIN public.assessment_blueprints b ON b.id=i.assessment_blueprint_id
      JOIN public.item_versions v ON v.item_id=i.item_id AND v.version_no=i.item_version_snapshot WHERE b.curriculum_release_id=p_release AND b.unit_id=p_unit),
    'runtime',(SELECT jsonb_agg(jsonb_build_object('binding',to_jsonb(b)-ARRAY['status','created_at','updated_at','notes'],
        'model',to_jsonb(m)-ARRAY['created_at','updated_at','notes'],'build',to_jsonb(r)-ARRAY['created_at','updated_at','notes']) ORDER BY b.id)
      FROM public.learning_model_runtime_bindings b JOIN public.learning_model_configurations m ON m.id=b.learning_model_configuration_id
      JOIN public.runtime_builds r ON r.id=b.runtime_build_id WHERE b.curriculum_release_id=p_release
        AND b.unit_code=(SELECT unit_code_snapshot FROM public.curriculum_release_units WHERE curriculum_release_id=p_release AND unit_id=p_unit)));
  RETURN encode(sha256(convert_to(package::text,'UTF8')),'hex');
END;$function$;

CREATE OR REPLACE FUNCTION private.baseline_source_evidence_fingerprint(p_session uuid)
RETURNS text LANGUAGE sql SET search_path='' AS $function$
 SELECT encode(sha256(convert_to(jsonb_build_object('session',to_jsonb(s),
   'binding',(SELECT to_jsonb(b) FROM public.assessment_policy_bindings b WHERE b.id=s.assessment_policy_binding_id),
   'items',(SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM public.learning_session_items i WHERE i.session_id=s.id),
   'attempts',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM public.attempts a WHERE a.learning_session_id=s.id))::text,'UTF8')),'hex')
 FROM public.learning_sessions s WHERE s.id=p_session;
$function$;

CREATE OR REPLACE FUNCTION private.validate_baseline_compatibility(p_version uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE v private.baseline_compatibility_versions%rowtype; source public.curriculum_releases%rowtype;
 target public.curriculum_releases%rowtype; entry jsonb; n integer;
BEGIN
 SELECT * INTO STRICT v FROM private.baseline_compatibility_versions WHERE id=p_version;
 SELECT * INTO STRICT source FROM public.curriculum_releases WHERE id=v.source_release_id;
 SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=v.target_release_id;
 IF source.id=target.id OR source.status='draft' OR source.subject_program_id<>target.subject_program_id
   OR target.predecessor_release_id IS DISTINCT FROM source.id OR target.release_number<=source.release_number
   OR NOT EXISTS(SELECT 1 FROM public.units WHERE id=v.unit_id AND subject_program_id=source.subject_program_id)
 THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 IF v.source_fingerprint IS DISTINCT FROM private.baseline_compatibility_fingerprint(source.id,v.unit_id)
   OR v.target_fingerprint IS DISTINCT FROM private.baseline_compatibility_fingerprint(target.id,v.unit_id)
 THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
 IF v.definition->>'purpose' IS DISTINCT FROM 'baseline_prerequisite_only'
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(v.definition) k WHERE k NOT IN ('purpose','comparisonReference','sourceBlueprintIds','outcomeMappings','skillMappings'))
   OR length(btrim(coalesce(v.definition->>'comparisonReference',''))) NOT BETWEEN 1 AND 2000
   OR jsonb_typeof(v.definition->'outcomeMappings') IS DISTINCT FROM 'array'
   OR jsonb_typeof(v.definition->'skillMappings') IS DISTINCT FROM 'array'
   OR jsonb_typeof(v.definition->'sourceBlueprintIds') IS DISTINCT FROM 'array'
   OR jsonb_array_length(v.definition->'sourceBlueprintIds')=0
   OR jsonb_array_length(v.definition->'outcomeMappings')=0 OR jsonb_array_length(v.definition->'skillMappings')=0
 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(v.definition->'sourceBlueprintIds') LOOP
   IF jsonb_typeof(entry)<>'string' OR NOT EXISTS(SELECT 1 FROM public.assessment_blueprints
     WHERE id=(entry#>>'{}')::uuid AND curriculum_release_id=source.id AND unit_id=v.unit_id
       AND purpose='diagnostic' AND published_at IS NOT NULL)
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 END LOOP;
 FOR entry IN SELECT value FROM jsonb_array_elements(v.definition->'outcomeMappings') LOOP
   IF jsonb_typeof(entry)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(entry) k WHERE k NOT IN ('sourceOutcomeId','targetOutcomeId','reason'))
     OR length(btrim(coalesce(entry->>'reason',''))) NOT BETWEEN 1 AND 2000
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=source.id AND learning_outcome_id=(entry->>'sourceOutcomeId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id AND learning_outcome_id=(entry->>'targetOutcomeId')::uuid)
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 END LOOP;
 SELECT count(DISTINCT value->>'targetOutcomeId') INTO n FROM jsonb_array_elements(v.definition->'outcomeMappings');
 IF n<>jsonb_array_length(v.definition->'outcomeMappings') OR n<>(SELECT count(*) FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id)
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(v.definition->'skillMappings') LOOP
   IF jsonb_typeof(entry)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(entry) k WHERE k NOT IN ('sourceSkillId','targetSkillId','reason'))
     OR length(btrim(coalesce(entry->>'reason',''))) NOT BETWEEN 1 AND 2000
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=source.id AND skill_id=(entry->>'sourceSkillId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=target.id AND skill_id=(entry->>'targetSkillId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.assessment_blueprint_items bi JOIN public.assessment_blueprints bp ON bp.id=bi.assessment_blueprint_id
       JOIN public.items i ON i.id=bi.item_id WHERE bp.curriculum_release_id=target.id AND bp.unit_id=v.unit_id AND bp.purpose='diagnostic'
         AND i.skill_id=(entry->>'targetSkillId')::uuid)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v.definition->'sourceBlueprintIds') approved
       WHERE NOT EXISTS(SELECT 1 FROM public.assessment_blueprint_items bi JOIN public.items i ON i.id=bi.item_id
         WHERE bi.assessment_blueprint_id=approved::uuid AND i.skill_id=(entry->>'sourceSkillId')::uuid))
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 END LOOP;
 SELECT count(DISTINCT value->>'targetSkillId') INTO n FROM jsonb_array_elements(v.definition->'skillMappings');
 IF n<>jsonb_array_length(v.definition->'skillMappings') OR n<>(SELECT count(DISTINCT i.skill_id)
   FROM public.assessment_blueprint_items bi JOIN public.assessment_blueprints bp ON bp.id=bi.assessment_blueprint_id
   JOIN public.items i ON i.id=bi.item_id WHERE bp.curriculum_release_id=target.id AND bp.unit_id=v.unit_id AND bp.purpose='diagnostic')
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
END;$function$;

CREATE OR REPLACE FUNCTION private.lock_baseline_compatibility_mapping(p_student uuid,p_release uuid,p_unit uuid,p_enrollment uuid)
RETURNS private.baseline_compatibility_mappings LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE m private.baseline_compatibility_mappings%rowtype; v private.baseline_compatibility_versions%rowtype;
 s public.learning_sessions%rowtype; e public.institutional_class_enrollments%rowtype;
BEGIN
 SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE student_id=p_student AND enrollment_id=p_enrollment
   AND target_release_id=p_release AND unit_id=p_unit AND status='active' FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=m.version_id FOR SHARE;
 IF v.status<>'accepted' OR v.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
   OR v.qualification->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RETURN NULL; END IF;
 SELECT * INTO e FROM public.institutional_class_enrollments WHERE id=p_enrollment AND student_id=p_student;
 SELECT * INTO s FROM public.learning_sessions WHERE id=m.source_session_id FOR SHARE;
 IF e.id IS NULL OR s.id IS NULL OR e.school_id<>m.school_id OR s.student_id<>p_student
   OR s.institutional_class_enrollment_id IS DISTINCT FROM e.id OR s.school_id IS DISTINCT FROM e.school_id
   OR s.subject_program_id IS DISTINCT FROM e.subject_program_id OR s.governed_unit_id IS DISTINCT FROM p_unit
   OR s.curriculum_release_id<>v.source_release_id OR s.mode<>'diagnostic' OR s.status<>'completed'
   OR s.assessment_policy_binding_id IS NULL OR m.target_release_id<>v.target_release_id OR m.unit_id<>v.unit_id
   OR NOT (v.definition->'sourceBlueprintIds' ? s.assessment_blueprint_id::text)
   OR m.source_evidence_fingerprint IS DISTINCT FROM private.baseline_source_evidence_fingerprint(s.id)
 THEN RETURN NULL; END IF;
 BEGIN PERFORM private.validate_baseline_compatibility(v.id);
 EXCEPTION WHEN raise_exception OR invalid_text_representation THEN RETURN NULL; END;
 RETURN m;
END;$function$;

CREATE OR REPLACE FUNCTION private.scoped_chapter_baseline(p_student uuid,p_release uuid,p_unit uuid,p_enrollment uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE native uuid; m private.baseline_compatibility_mappings%rowtype;
BEGIN
 native:=private.scoped_chapter_baseline(p_student,p_release,p_unit);
 IF native IS NOT NULL THEN RETURN native; END IF;
 m:=private.lock_baseline_compatibility_mapping(p_student,p_release,p_unit,p_enrollment);
 RETURN m.source_session_id;
END;$function$;

CREATE OR REPLACE FUNCTION private.baseline_compatibility_provenance(p_student uuid,p_release uuid,p_unit uuid,p_enrollment uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE m private.baseline_compatibility_mappings%rowtype; source_release uuid;
BEGIN
 IF private.scoped_chapter_baseline(p_student,p_release,p_unit) IS NOT NULL THEN RETURN NULL; END IF;
 m:=private.lock_baseline_compatibility_mapping(p_student,p_release,p_unit,p_enrollment);
 IF m.id IS NULL THEN RETURN NULL; END IF;
 SELECT curriculum_release_id INTO source_release FROM public.learning_sessions WHERE id=m.source_session_id;
 RETURN jsonb_build_object('mappingId',m.id,'compatibilityVersionId',m.version_id,'sourceSessionId',m.source_session_id,
   'sourceReleaseId',source_release,'targetReleaseId',p_release,'sourceEnrollmentId',m.enrollment_id,'targetEnrollmentId',m.enrollment_id,
   'scope','baseline_prerequisite_only','carriesMastery',false);
END;$function$;

CREATE OR REPLACE FUNCTION private.assert_baseline_compatibility_actor(p_actor uuid,p_session uuid,p_aal text,p_mfa boolean)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 PERFORM 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id JOIN auth.sessions a ON a.user_id=p.id
   WHERE p.id=p_actor AND a.id=p_session FOR SHARE OF p,u,a;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id JOIN auth.sessions a ON a.user_id=p.id
   WHERE p.id=p_actor AND a.id=p_session AND p.role::text IN ('admin','content_admin') AND p.account_status='active'
     AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
     AND (a.not_after IS NULL OR a.not_after>clock_timestamp()) AND (p_aal<>'aal2' OR a.aal::text='aal2'))
   OR p_aal IS NULL OR p_aal NOT IN ('aal1','aal2')
 THEN RAISE EXCEPTION 'baseline_compatibility_forbidden'; END IF;
 IF p_mfa AND p_aal<>'aal2' THEN RAISE EXCEPTION 'baseline_compatibility_mfa_required'; END IF;
END;$function$;

CREATE OR REPLACE FUNCTION public.service_baseline_compatibility(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE v private.baseline_compatibility_versions%rowtype; m private.baseline_compatibility_mappings%rowtype;
 s public.learning_sessions%rowtype; e public.institutional_class_enrollments%rowtype;
 source uuid; target uuid; unt uuid; student uuid; enrollment uuid; identifier uuid; reason text; event_name text;
 source_hash text; target_hash text; v_definition jsonb; new_id uuid; source_programme uuid;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('preview','create','qualify','accept','revoke_version','grant','revoke_mapping')
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16000
 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 PERFORM private.require_curriculum_governance_transaction();
 IF p_action IN ('preview','create') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('sourceReleaseId','targetReleaseId','unitId','sourceFingerprint','targetFingerprint','definition','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   source:=(p_payload->>'sourceReleaseId')::uuid; target:=(p_payload->>'targetReleaseId')::uuid; unt:=(p_payload->>'unitId')::uuid;
   IF source IS NULL OR target IS NULL OR unt IS NULL OR source=target THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   PERFORM 1 FROM public.curriculum_releases WHERE id IN (source,target) ORDER BY id FOR SHARE;
   source_hash:=private.baseline_compatibility_fingerprint(source,unt); target_hash:=private.baseline_compatibility_fingerprint(target,unt);
   IF p_action='preview' THEN
     PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
     RETURN jsonb_build_object('sourceFingerprint',source_hash,'targetFingerprint',target_hash,
     'purpose','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false); END IF;
   IF p_payload->>'sourceFingerprint' IS DISTINCT FROM source_hash OR p_payload->>'targetFingerprint' IS DISTINCT FROM target_hash
     THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason';v_definition:=p_payload->'definition';
   IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 OR jsonb_typeof(v_definition) IS DISTINCT FROM 'object'
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('baseline-compatibility:'||source::text||':'||target::text||':'||unt::text,0));
   INSERT INTO private.baseline_compatibility_versions(source_release_id,target_release_id,unit_id,version_no,
     source_fingerprint,target_fingerprint,definition,fingerprint,created_by)
   SELECT source,target,unt,coalesce(max(version_no),0)+1,source_hash,target_hash,v_definition,
     encode(sha256(convert_to(jsonb_build_array('baseline-compatibility-v1',source,target,unt,source_hash,target_hash,v_definition)::text,'UTF8')),'hex'),p_actor_id
   FROM private.baseline_compatibility_versions WHERE source_release_id=source AND target_release_id=target AND unit_id=unt RETURNING * INTO v;
   PERFORM private.validate_baseline_compatibility(v.id);event_name:='created';
 ELSIF p_action IN ('qualify','accept','revoke_version') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','reason','decisionReference'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=(p_payload->>'versionId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason'; IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_version' THEN
     IF v.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_versions SET status='revoked' WHERE id=v.id RETURNING * INTO v;event_name:='version_revoked';
   ELSE
     IF v.status='revoked' THEN RAISE EXCEPTION 'baseline_compatibility_revoked'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     IF p_action='qualify' THEN
       IF v.status IN ('qualified','accepted') THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       UPDATE private.baseline_compatibility_versions SET status='qualified',qualification=jsonb_build_object('passed',true,
         'version','baseline-compatibility-technical-v1','fingerprint',v.fingerprint,'checkedAt',clock_timestamp(),
         'semanticApproval',false,'carriesMastery',false) WHERE id=v.id RETURNING * INTO v;event_name:='qualified';
     ELSE
       IF v.status='accepted' THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       IF v.status<>'qualified' OR v.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
         OR v.qualification->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_qualification_required'; END IF;
       IF length(btrim(coalesce(p_payload->>'decisionReference',''))) NOT BETWEEN 1 AND 2000
         THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
       UPDATE private.baseline_compatibility_versions SET status='accepted',decision_reference=p_payload->>'decisionReference',
         accepted_by=p_actor_id,accepted_at=clock_timestamp() WHERE id=v.id RETURNING * INTO v;event_name:='accepted';
     END IF;
   END IF;
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','studentId','enrollmentId','sourceSessionId','mappingId','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   reason:=p_payload->>'reason';IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=(p_payload->>'mappingId')::uuid;
     IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
     student:=m.student_id;enrollment:=m.enrollment_id;identifier:=m.version_id;
   ELSE
     student:=(p_payload->>'studentId')::uuid;enrollment:=(p_payload->>'enrollmentId')::uuid;identifier:=(p_payload->>'versionId')::uuid;
     IF student IS NULL OR enrollment IS NULL OR identifier IS NULL THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||student::text,0));
   SELECT * INTO e FROM public.institutional_class_enrollments WHERE id=enrollment AND student_id=student FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=identifier FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-diagnostic:'||student::text||':'||e.subject_program_id::text||':'||v.unit_id::text,0));
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=m.id FOR UPDATE;
     IF m.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_mappings SET status='revoked' WHERE id=m.id RETURNING * INTO m;event_name:='mapping_revoked';
   ELSE
     IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
     IF v.status<>'accepted' THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     SELECT * INTO s FROM public.learning_sessions WHERE id=(p_payload->>'sourceSessionId')::uuid FOR SHARE;
     SELECT subject_program_id INTO source_programme FROM public.curriculum_releases WHERE id=v.source_release_id;
     IF s.id IS NULL OR s.student_id<>student OR s.curriculum_release_id<>v.source_release_id OR s.mode<>'diagnostic'
       OR s.status<>'completed' OR s.assessment_policy_binding_id IS NULL OR s.institutional_class_enrollment_id IS DISTINCT FROM e.id
       OR s.school_id IS DISTINCT FROM e.school_id OR s.governed_unit_id IS DISTINCT FROM v.unit_id
       OR s.subject_program_id IS DISTINCT FROM source_programme OR e.subject_program_id<>source_programme OR e.status<>'active'
       OR NOT (v.definition->'sourceBlueprintIds' ? s.assessment_blueprint_id::text)
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(v.definition->'skillMappings') entry
         WHERE NOT EXISTS(SELECT 1 FROM public.learning_session_items si WHERE si.session_id=s.id AND si.skill_id=(entry->>'sourceSkillId')::uuid)
           OR NOT EXISTS(SELECT 1 FROM public.assessment_policy_bindings b WHERE b.id=s.assessment_policy_binding_id
             AND b.skill_scope_snapshot ? (entry->>'sourceSkillId')))
       OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=student AND role::text='student' AND account_status='active')
       OR NOT EXISTS(SELECT 1 FROM private.active_curriculum_release_units a WHERE a.unit_id=v.unit_id AND a.curriculum_release_id=v.target_release_id)
       OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases WHERE id=v.target_release_id AND status IN ('pilot','production'))
     THEN RAISE EXCEPTION 'baseline_compatibility_source_unavailable'; END IF;
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE student_id=student AND enrollment_id=e.id
       AND target_release_id=v.target_release_id AND unit_id=v.unit_id AND status='active' FOR UPDATE;
     IF FOUND THEN
       IF m.version_id=v.id AND m.source_session_id=s.id AND m.source_evidence_fingerprint=private.baseline_source_evidence_fingerprint(s.id) THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
       RAISE EXCEPTION 'baseline_compatibility_already_mapped';
     END IF;
     IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE student_id=student AND subject_program_id=e.subject_program_id
       AND governed_unit_id=v.unit_id AND status='active') THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
     IF private.scoped_chapter_baseline(student,v.target_release_id,v.unit_id) IS NOT NULL
       THEN RAISE EXCEPTION 'baseline_compatibility_native_baseline_exists'; END IF;
     INSERT INTO private.baseline_compatibility_mappings(version_id,student_id,school_id,enrollment_id,source_session_id,
       source_evidence_fingerprint,target_release_id,unit_id,created_by)
       VALUES(v.id,student,e.school_id,e.id,s.id,private.baseline_source_evidence_fingerprint(s.id),v.target_release_id,v.unit_id,p_actor_id) RETURNING * INTO m;
     event_name:='granted';
   END IF;
 END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 INSERT INTO private.baseline_compatibility_events(version_id,mapping_id,event,actor_id,actor_session_id,actor_aal,reason)
   VALUES(v.id,m.id,event_name,p_actor_id,p_auth_session_id,p_aal,reason);
 RETURN jsonb_build_object('version',to_jsonb(v),'mapping',case when m.id IS NULL THEN NULL ELSE to_jsonb(m) END,
   'scope','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR no_data_found OR invalid_parameter_value OR datatype_mismatch THEN
 RAISE EXCEPTION 'baseline_compatibility_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION public.service_baseline_compatibility_privacy_counts(p_user_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $function$
 SELECT jsonb_build_object(
   'baselineCompatibilityMappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_user_id),
   'compatibilityVersionsAuthored',(SELECT count(*) FROM private.baseline_compatibility_versions WHERE created_by=p_user_id),
   'compatibilityDecisions',(SELECT count(*) FROM private.baseline_compatibility_events WHERE actor_id=p_user_id));
$function$;

REVOKE ALL ON FUNCTION private.guard_baseline_compatibility_immutability(),private.baseline_compatibility_fingerprint(uuid,uuid),
 private.baseline_source_evidence_fingerprint(uuid),private.validate_baseline_compatibility(uuid),
 private.lock_baseline_compatibility_mapping(uuid,uuid,uuid,uuid),private.scoped_chapter_baseline(uuid,uuid,uuid,uuid),
 private.baseline_compatibility_provenance(uuid,uuid,uuid,uuid),
 private.assert_baseline_compatibility_actor(uuid,uuid,text,boolean),
 public.service_baseline_compatibility(uuid,uuid,text,text,jsonb),public.service_baseline_compatibility_privacy_counts(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_baseline_compatibility(uuid,uuid,text,text,jsonb),
 public.service_baseline_compatibility_privacy_counts(uuid) TO service_role;


-- exact source supabase/proposals/baseline-compatibility/consumers.sql sha256=49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- GENERATED by scripts/build-baseline-compatibility-consumers.py; do not edit.
-- Explicit local candidate only; not registered in the update plan or migrations.
-- Apply schema.sql first. No production promotion or human/content approval is conferred.
-- Preserve native three-argument lookup, original baseline results, history and mastery.
-- Browser labels and Edge projection remain unqualified; this is SQL consumer evidence only.
-- Inventory: 9 existing consumers / 11 sites, plus 1 common session revalidation gate.
-- Source ledger (SHA-256; baseline then update-plan order):
-- supabase/updates/plan.json: abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- supabase/baseline/schema.sql: ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql: 67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- supabase/updates/sql/20261124212613_assignment_activity_summary.sql: 297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- supabase/updates/sql/20261128130813_exact_number.sql: 014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- supabase/updates/sql/20261201180239_practice_skill_selection.sql: a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0

-- Effective source for private.guard_governed_learning_session: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION private.guard_governed_learning_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare b public.assessment_policy_bindings%rowtype; e public.institutional_class_enrollments%rowtype;
  policy jsonb; runtime public.learning_model_runtime_bindings%rowtype; code text;
begin
  if tg_op='UPDATE' then
    if (new.assessment_policy_binding_id,new.governed_unit_id,new.source_auth_session_id)
      is distinct from (old.assessment_policy_binding_id,old.governed_unit_id,old.source_auth_session_id)
      or (old.assessment_policy_binding_id is not null and
        (new.student_id,new.planned_item_count,new.metadata->'assessmentPolicyFingerprint',new.metadata->'assessmentFormId')
          is distinct from (old.student_id,old.planned_item_count,old.metadata->'assessmentPolicyFingerprint',old.metadata->'assessmentFormId'))
    then raise exception 'governed_session_identity_immutable'; end if;
    return new;
  end if;
  if new.assessment_policy_binding_id is null then
    if new.governed_unit_id is not null or new.source_auth_session_id is not null then raise exception 'governed_session_context_incomplete'; end if;
    return new;
  end if;
  select * into b from public.assessment_policy_bindings where id=new.assessment_policy_binding_id;
  if not found then raise exception 'assessment_policy_unavailable'; end if;
  policy:=private.validate_assessment_policy_v1(b.assessment_blueprint_id);
  if policy<>b.policy_snapshot or b.skill_scope_snapshot is distinct from
      (select jsonb_agg(distinct i.skill_id order by i.skill_id) from public.assessment_blueprint_items bi
       join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=b.assessment_blueprint_id)
    or new.curriculum_release_id is distinct from b.curriculum_release_id
    or new.assessment_blueprint_id is distinct from b.assessment_blueprint_id
    or new.governed_unit_id is distinct from b.unit_id
    or new.mode is distinct from policy->>'mode'
    or new.planned_item_count<>(policy->>'plannedQuestionCount')::integer
    or new.school_id is not null or new.academic_year_id is not null or new.class_id is not null
    or new.teacher_assignment_id is not null or new.subject_program_id is not null or new.academic_context_status is not null
  then raise exception 'governed_session_context_invalid'; end if;
  e:=private.lock_student_learning_context(new.student_id,new.source_auth_session_id,
    new.institutional_class_enrollment_id,b.curriculum_release_id,b.unit_id);
  select unit_code_snapshot into code from public.curriculum_release_units where curriculum_release_id=b.curriculum_release_id and unit_id=b.unit_id;
  if new.unit_code is distinct from code then raise exception 'governed_session_context_invalid'; end if;
  if new.target_skill_id is not null and not (b.skill_scope_snapshot ? new.target_skill_id::text) then
    raise exception 'assessment_policy_skill_scope_invalid'; end if;
  select * into runtime from public.learning_model_runtime_bindings
    where curriculum_release_id=b.curriculum_release_id and unit_code=code and status='active' for share;
  if not found or runtime.learning_model_configuration_id<>b.learning_model_configuration_id then
    raise exception 'assessment_policy_runtime_incompatible'; end if;
  if not exists (select 1 from public.runtime_builds where id=runtime.runtime_build_id) then
    raise exception 'assessment_policy_runtime_incompatible'; end if;
  new.learning_model_configuration_id:=b.learning_model_configuration_id;
  new.model_provenance_status:='exact'; new.runtime_build_id:=runtime.runtime_build_id;new.runtime_provenance_status:='exact';
  new.academic_mastery_policy_id:=b.academic_mastery_policy_id;
  new.school_id:=e.school_id;new.academic_year_id:=e.academic_year_id;new.class_id:=e.class_id;
  new.teacher_assignment_id:=e.teacher_assignment_id;new.subject_program_id:=e.subject_program_id;new.academic_context_status:='exact';
  if policy->'baselineRequired'='true'::jsonb and private.scoped_chapter_baseline(new.student_id,b.curriculum_release_id,b.unit_id,new.institutional_class_enrollment_id) is null then
    raise exception 'chapter_diagnostic_required'; end if;
  new.metadata:=new.metadata || jsonb_build_object('assessmentPolicyFingerprint',b.snapshot_fingerprint);
  return new;
end;
$function$;

-- Effective source for private.service_written_work: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION private.service_written_work(p_actor_id uuid, p_auth_session_id uuid, p_action text, p_context jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column
declare teacher boolean; ctx jsonb; e public.institutional_class_enrollments%rowtype;
 task public.written_task_versions%rowtype; w public.written_work%rowtype; sub public.written_submissions%rowtype;
 old_review public.written_reviews%rowtype; cr public.written_reviews%rowtype;
 rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
 assignment uuid:=(p_context->>'assignmentId')::uuid; enrollment uuid:=(p_context->>'enrollmentId')::uuid;
 mutating boolean:=p_action in ('save','submit','review'); result jsonb; entries jsonb; histories jsonb;
 c jsonb; scores jsonb; decision text; txt text; state_filter text; offset_n integer; revision_n integer;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or rel is null or unt is null or (assignment is null)=(enrollment is null)
 or p_action not in ('tasks','open','save','submit','queue','inspect','review') then raise exception 'written_request_invalid';end if;
 teacher:=assignment is not null;
 if teacher then
  if p_action not in ('queue','inspect','review') then raise exception 'written_context_unavailable';end if;
  ctx:=private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);
 else
  if p_action not in ('tasks','open','save','submit') then raise exception 'written_context_unavailable';end if;
  e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);
  ctx:=jsonb_build_object('schoolId',e.school_id,'academicYearId',e.academic_year_id,'classId',e.class_id,'subjectProgramId',e.subject_program_id,'readOnly',false);
 end if;
 if p_action='tasks' then
  if p_payload<>'{}'::jsonb then raise exception 'written_request_invalid';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.definition->>'title','locale',t.definition->>'locale','version',t.version_no,
   'state',coalesce(w.state,'not_started'),'workId',w.id,'available',t.status='approved',
   'baselineRequired',(t.definition->>'baselineRequired')::boolean,'baselineCompleted',private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is not null)
   order by t.task_key,t.version_no),'[]') into entries
  from public.written_task_versions t left join public.written_work w on w.task_version_id=t.id and w.student_id=p_actor_id and w.school_id=e.school_id and w.academic_year_id=e.academic_year_id and w.class_id=e.class_id
  where t.curriculum_release_id=rel and t.unit_id=unt and t.subject_program_id=e.subject_program_id and (t.status='approved' or w.id is not null);
  result:=jsonb_build_object('version','written-work-v1','tasks',entries);
 elsif p_action='queue' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('state','offset')) then raise exception 'written_request_invalid';end if;
  state_filter:=coalesce(p_payload->>'state','submitted');offset_n:=coalesce((p_payload->>'offset')::integer,0);
  if state_filter not in ('all','submitted','changes_requested','reviewed') or offset_n not between 0 and 100000 then raise exception 'written_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by updated_at desc,id),'[]') into entries from (
   select w.id,w.updated_at,jsonb_build_object('id',w.id,'studentName',coalesce(p.display_name,'Աշակերտ'),'taskTitle',t.definition->>'title',
    'state',w.state,'updatedAt',w.updated_at,'revision',w.revision,'taskVersion',t.version_no) entry
   from public.written_work w join public.written_task_versions t on t.id=w.task_version_id join public.profiles p on p.id=w.student_id
   where w.school_id=(ctx->>'schoolId')::uuid and w.academic_year_id=(ctx->>'academicYearId')::uuid and w.class_id=(ctx->>'classId')::uuid
   and w.subject_program_id=(ctx->>'subjectProgramId')::uuid and w.curriculum_release_id=rel and w.unit_id=unt and w.current_submission_id is not null
   and (state_filter='all' or w.state=state_filter)
   order by w.updated_at desc,w.id offset offset_n limit 51
  ) q;
  result:=jsonb_build_object('version','written-work-v1','queue',entries,'readOnly',ctx->'readOnly');
 else
  if p_action='open' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'taskId') then raise exception 'written_request_invalid';end if;
   select * into task from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=e.subject_program_id for share;
   if not found then raise exception 'written_task_unavailable';end if;
   select * into w from public.written_work where task_version_id=task.id and student_id=p_actor_id and school_id=e.school_id and academic_year_id=e.academic_year_id and class_id=e.class_id;
   if w.id is null and task.status<>'approved' then raise exception 'written_task_unavailable';end if;
   -- Opening is read-only. First save or submission creates the work record.
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('taskId','workId','expectedRevision','text','decision','scores','feedback','changeReason')) then raise exception 'written_request_invalid';end if;
   if teacher then
    select * into w from public.written_work where id=(p_payload->>'workId')::uuid and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt for update;
    if not found or w.current_submission_id is null then raise exception 'written_work_unavailable';end if;
    select * into task from public.written_task_versions where id=w.task_version_id for share;
   else
    select * into task from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=e.subject_program_id for share;
    if not found or task.status<>'approved' then raise exception 'written_task_unavailable';end if;
    if (task.definition->>'baselineRequired')::boolean and private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is null then raise exception 'chapter_diagnostic_required';end if;
    -- Unique key serializes concurrent first saves; no draft is visible to teachers.
    insert into public.written_work(task_version_id,student_id,enrollment_id,school_id,academic_year_id,class_id,subject_program_id,curriculum_release_id,unit_id)
     values(task.id,p_actor_id,e.id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,rel,unt) on conflict do nothing;
    select * into strict w from public.written_work where task_version_id=task.id and student_id=p_actor_id and school_id=e.school_id and academic_year_id=e.academic_year_id and class_id=e.class_id for update;
   end if;
   if mutating then
    if jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or coalesce(p_payload->>'expectedRevision','')!~ '^[0-9]+$' or (p_payload->>'expectedRevision')::numeric>2147483646 then raise exception 'written_request_invalid';end if;
    revision_n:=(p_payload->>'expectedRevision')::integer;
    if w.revision<>revision_n then raise exception 'written_conflict';end if;
   end if;
   if p_action in ('save','submit') then
    txt:=p_payload->>'text';
    if jsonb_typeof(p_payload->'text') is distinct from 'string' or length(txt)>20000 or (p_action='submit' and private.written_word_count(txt)=0) then raise exception 'written_text_invalid';end if;
    if w.state not in ('draft','changes_requested') then raise exception 'written_conflict';end if;
    if p_action='submit' then
     insert into public.written_submissions(work_id,version_no,response_text,word_count,assistance_snapshot)
      values(w.id,(select coalesce(max(version_no),0)+1 from public.written_submissions where work_id=w.id),txt,private.written_word_count(txt),task.definition->'assistance') returning * into sub;
    end if;
    update public.written_work set draft_text=txt,enrollment_id=e.id,revision=revision+1,updated_at=clock_timestamp(),
     state=case when p_action='submit' then 'submitted' else state end,current_submission_id=case when p_action='submit' then sub.id else current_submission_id end where id=w.id returning * into w;
   elsif p_action='review' then
    if w.state not in ('submitted','reviewed') then raise exception 'written_conflict';end if;
    decision:=p_payload->>'decision';scores:=p_payload->'scores';
    if decision not in ('assessed','return') or decision is null or jsonb_typeof(p_payload->'feedback') is distinct from 'string' or length(btrim(p_payload->>'feedback')) not between 1 and 4000 then raise exception 'written_review_invalid';end if;
    if decision='assessed' then
     if jsonb_typeof(scores) is distinct from 'object' or (select count(*) from jsonb_object_keys(scores))<>jsonb_array_length(task.definition->'criteria') then raise exception 'written_review_invalid';end if;
     for c in select value from jsonb_array_elements(task.definition->'criteria') loop
      if jsonb_typeof(scores->(c->>'key')) is distinct from 'number' or coalesce(scores->>(c->>'key'),'')!~ '^[0-9]+$' or (scores->>(c->>'key'))::numeric>=jsonb_array_length(c->'descriptors') then raise exception 'written_review_invalid';end if;
     end loop;
    elsif scores is not null and scores<>'null'::jsonb then raise exception 'written_review_invalid';end if;
    select * into old_review from public.written_reviews where submission_id=w.current_submission_id order by version_no desc limit 1;
    if old_review.id is not null and coalesce(length(btrim(p_payload->>'changeReason')),0) not between 3 and 1000 then raise exception 'written_review_invalid';end if;
    insert into public.written_reviews(submission_id,version_no,decision,criterion_scores,feedback,assessor_id,teacher_assignment_id,supersedes_review_id,change_reason)
     values(w.current_submission_id,coalesce(old_review.version_no,0)+1,decision,case when decision='assessed' then scores else null end,btrim(p_payload->>'feedback'),p_actor_id,assignment,old_review.id,case when old_review.id is not null then btrim(p_payload->>'changeReason') end) returning * into cr;
    update public.written_work set state=case when decision='assessed' then 'reviewed' else 'changes_requested' end,revision=revision+1,updated_at=clock_timestamp() where id=w.id returning * into w;
   end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'version',s.version_no,'text',s.response_text,'wordCount',s.word_count,'submittedAt',s.submitted_at,
   'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version_no,'decision',r.decision,'scores',r.criterion_scores,'feedback',r.feedback,'createdAt',r.created_at,'changeReason',r.change_reason,'supersedesReviewId',r.supersedes_review_id) order by r.version_no) from public.written_reviews r where r.submission_id=s.id),'[]')) order by s.version_no),'[]') into histories
   from public.written_submissions s where s.work_id=w.id;
  result:=jsonb_build_object('version','written-work-v1','task',jsonb_build_object('id',task.id,'version',task.version_no,'definition',task.definition,'available',task.status='approved'),
   'work',case when w.id is null then null else jsonb_build_object('id',w.id,'state',w.state,'revision',w.revision,'currentSubmissionId',w.current_submission_id,'updatedAt',w.updated_at) end,
   'submissions',histories,'readOnly',case when teacher then (ctx->>'readOnly')::boolean else task.status<>'approved' end);
  if teacher then result:=result||jsonb_build_object('studentName',(select coalesce(display_name,'Աշակերտ') from public.profiles where id=w.student_id));end if;
  if not teacher then result:=result||jsonb_build_object('draftText',coalesce(w.draft_text,''),'baselineCompleted',private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is not null);end if;
 end if;
 -- Lock waits cannot extend expired authority. Revalidate before returning any evidence.
 if teacher then perform private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);
 else perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);end if;
 return result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'written_request_invalid';
end;
$function$;

-- Effective source for private.student_unit_guides: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION private.student_unit_guides(p_student_id uuid, p_auth_session_id uuid, p_enrollment_id uuid, p_release_id uuid, p_unit_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e public.institutional_class_enrollments%rowtype; m public.unit_material_versions%rowtype;
 code text; programme uuid; availability text:='available'; guides jsonb:='[]';
begin
 select ru.unit_code_snapshot,r.subject_program_id into code,programme
 from public.curriculum_release_units ru join public.curriculum_releases r on r.id=ru.curriculum_release_id
 where ru.curriculum_release_id=p_release_id and ru.unit_id=p_unit_id;
 if not found then raise exception 'learning_context_unavailable';end if;
 -- Same order as assessment starts, including the registered legacy adapter.
 -- This serializes a guide read with a concurrent start, across enrollments.
 perform pg_advisory_xact_lock(hashtextextended('initial-diagnostic:'||p_student_id::text||':'||code,0));
 perform pg_advisory_xact_lock(hashtextextended('governed-diagnostic:'||p_student_id::text||':'||programme::text||':'||p_unit_id::text,0));
 e:=private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,p_release_id,p_unit_id);
 if exists(select 1 from public.learning_sessions s where s.student_id=p_student_id
  and s.status='active' and s.mode in ('diagnostic','mastery_check')
  and ((s.assessment_policy_binding_id is not null and s.subject_program_id=e.subject_program_id and s.governed_unit_id=p_unit_id)
   or (s.assessment_policy_binding_id is null and exists(select 1 from public.legacy_learning_blueprint_mappings lm
    where lm.assessment_blueprint_id=s.assessment_blueprint_id and lm.curriculum_release_id=s.curriculum_release_id
    and lm.subject_program_id=e.subject_program_id and lm.unit_id=p_unit_id and lm.unit_code_snapshot=s.unit_code))))
 then availability:='assessment_active';
 elsif private.scoped_chapter_baseline(p_student_id,p_release_id,p_unit_id,p_enrollment_id) is null
 then availability:='diagnostic_required';
 else
  for m in select * from public.unit_material_versions v
   where v.subject_program_id=e.subject_program_id and v.curriculum_release_id=p_release_id and v.unit_id=p_unit_id
    and v.kind='guide' and v.status='approved' and v.reviewed_at is not null
    and v.definition->>'schemaVersion'='teaching-guide-v1'
    and v.qa->'passed'='true'::jsonb and v.qa->>'fingerprint'=v.fingerprint
   order by v.sequence_order,v.material_key,v.id for share
  loop
   -- Explicit public projection: never send review packages, source references,
   -- comparison notes, staff identities, writing models or arbitrary JSON keys.
   guides:=guides||jsonb_build_array(jsonb_build_object('id',m.id,'version',m.version_no,
    'sequenceOrder',m.sequence_order,'schemaVersion','teaching-guide-v1',
    'title',m.definition->>'title','text',m.definition->>'text',
    'workedExample',m.definition->>'workedExample','locale',m.definition->>'locale'));
  end loop;
 end if;
 -- Recheck wall-clock validity after material locks, including empty/blocked reads.
 perform private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,p_release_id,p_unit_id);
 return jsonb_build_object('guidesVersion','unit-guides-v1','availability',availability,'guides',guides,'readOnly',true);
end;
$function$;

-- Effective source for public.guard_practice_diagnostic_attempt: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION public.guard_practice_diagnostic_attempt()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_unit text; v_mode text; v_session public.learning_sessions%rowtype;
begin
  if new.learning_session_id is not null then
    select * into v_session from public.learning_sessions where id=new.learning_session_id and student_id=new.student_id;
    if v_session.assessment_policy_binding_id is not null then
      if v_session.mode in ('practice','chapter_review') and private.scoped_chapter_baseline(new.student_id,v_session.curriculum_release_id,v_session.governed_unit_id,v_session.institutional_class_enrollment_id) is null then raise exception 'chapter_diagnostic_required'; end if;
      return new;
    end if;
    select unit_code,mode into v_unit,v_mode from public.learning_sessions
      where id = new.learning_session_id and student_id = new.student_id;
  else
    -- Legacy sessionless callers must still have an exact chapter and its diagnostic.
    select u.code,b.purpose into v_unit,v_mode from public.assessment_blueprints b
      join public.units u on u.id=b.unit_id where b.id=new.assessment_blueprint_id;
    v_mode := 'practice';
  end if;
  if v_unit is null then raise exception 'practice_chapter_context_required'; end if;
  if v_mode in ('practice', 'chapter_review') and
     not public.has_completed_chapter_diagnostic(new.student_id,v_unit) then
    raise exception 'chapter_diagnostic_required' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

-- Effective source for public.guard_practice_diagnostic_item: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION public.guard_practice_diagnostic_item()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_session public.learning_sessions%rowtype;
begin
  select * into v_session from public.learning_sessions where id = new.session_id;
  if v_session.assessment_policy_binding_id is not null then
    if v_session.mode in ('practice','chapter_review') and private.scoped_chapter_baseline(v_session.student_id,v_session.curriculum_release_id,v_session.governed_unit_id,v_session.institutional_class_enrollment_id) is null then raise exception 'chapter_diagnostic_required'; end if;
    return new;
  end if;
  if v_session.mode in ('practice', 'chapter_review') and
     not public.has_completed_chapter_diagnostic(v_session.student_id,v_session.unit_code) then
    raise exception 'chapter_diagnostic_required' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

-- Effective source for public.guard_practice_diagnostic_session: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION public.guard_practice_diagnostic_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.assessment_policy_binding_id is not null then
    if new.mode in ('practice','chapter_review') and private.scoped_chapter_baseline(new.student_id,new.curriculum_release_id,new.governed_unit_id,new.institutional_class_enrollment_id) is null then raise exception 'chapter_diagnostic_required'; end if;
    return new;
  end if;
  if new.mode in ('practice', 'chapter_review') and new.status in ('active', 'completed') then
    -- Do not reinterpret or prevent routine maintenance of historical completed records.
    if tg_op = 'UPDATE' and old.status = 'completed' and
      (new.student_id,new.unit_code,new.mode,new.status) is not distinct from
      (old.student_id,old.unit_code,old.mode,old.status) then return new; end if;
    if not public.has_completed_chapter_diagnostic(new.student_id,new.unit_code) then
      raise exception 'chapter_diagnostic_required' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$function$;

-- Effective source for public.service_launch_governed_learning: supabase/updates/sql/20261201180239_practice_skill_selection.sql (a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0)
-- Prospective subject-neutral Practice skill-start selection only.
-- CLI-generated in an isolated scratch workspace; no historic migration edits.
-- Preserve grading/readiness, immutable policies/scopes, existing sessions and locks.
-- No prerequisite routing, new admission gate, content or account changes.

create or replace function public.service_launch_governed_learning(p_student_id uuid,p_auth_session_id uuid,p_enrollment_id uuid,p_blueprint_id uuid,
 p_target_skill_id uuid default null,p_recommendation_instance_id uuid default null,p_read_only boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bp public.assessment_blueprints%rowtype; b public.assessment_policy_bindings%rowtype; policy jsonb; code text; selected_form_id uuid;
 picked uuid[]; details jsonb; result jsonb; target uuid; binding_id uuid; entry record; n integer; state public.chapter_mastery_states%rowtype; ready jsonb; form_selection jsonb; created_session public.learning_sessions%rowtype;
begin
 select * into bp from public.assessment_blueprints where id=p_blueprint_id;
 if not found then raise exception 'learning_context_unavailable'; end if;
 -- Every governed launch takes the learner lock before any pool lock, keeping
 -- old dynamic and opt-in blueprints in the same deadlock-free lock order.
 perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 if not p_read_only and bp.configuration_snapshot ? 'masteryFormSelection' then
   perform private.advance_mastery_form_fence('learner',p_student_id);
 end if;
 perform private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id);
 if not p_read_only then
   result:=public.service_resume_governed_learning(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,bp.purpose);
   if result->>'resumed'='true' then
     if p_recommendation_instance_id is not null then perform public.service_record_governed_recommendation_event(p_student_id,p_auth_session_id,p_recommendation_instance_id,'action_started','start_learning_session',(result#>>'{session,id}')::uuid); end if;
     return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,result);
   end if;
 end if;
 policy:=private.validate_assessment_policy_v1(bp.id);
 form_selection:=private.validate_mastery_form_selection(bp.id,policy);
 perform private.validate_governed_learning_model((policy->>'learningModelConfigurationId')::uuid);
 select unit_code_snapshot into strict code from public.curriculum_release_units where curriculum_release_id=bp.curriculum_release_id and unit_id=bp.unit_id;
 select * into state from public.chapter_mastery_states where student_id=p_student_id and curriculum_release_id=bp.curriculum_release_id and unit_code=code;
 select coalesce(jsonb_agg(jsonb_build_object('skillId',i.skill_id,'requiredForReadiness',case when policy->>'schemaVersion' in ('haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5') then coalesce(policy->'readinessSkillIds' ? i.skill_id::text,false) else true end,'ready',private.governed_skill_ready(p_student_id,bp.curriculum_release_id,i.skill_id,(policy->>'learningModelConfigurationId')::uuid)) order by i.skill_id),'[]') into ready
 from (select distinct skill_id from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=bp.id) i;
 if p_read_only then return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,jsonb_build_object('unitCode',code,'unitId',bp.unit_id,'curriculumReleaseId',bp.curriculum_release_id,'assessmentPolicy',policy,'readiness',ready,
 'baselineSessionId',private.scoped_chapter_baseline(p_student_id,bp.curriculum_release_id,bp.unit_id,p_enrollment_id),'baselineRecognition',private.baseline_compatibility_provenance(p_student_id,bp.curriculum_release_id,bp.unit_id,p_enrollment_id),'lifecycle',to_jsonb(state),'readOnly',true)); end if;
 binding_id:=public.service_bind_assessment_policy(bp.id);
 select * into strict b from public.assessment_policy_bindings where id=binding_id;
 -- Resume/completed baseline paths execute before selection, retaining bindings.
 result:=public.service_start_governed_session_atomic(p_student_id,p_auth_session_id,p_enrollment_id,b.id,null,p_target_skill_id,null);
 if p_recommendation_instance_id is not null and result#>>'{session,assessment_policy_binding_id}' is not null then perform public.service_record_governed_recommendation_event(p_student_id,p_auth_session_id,p_recommendation_instance_id,'action_started','start_learning_session',(result#>>'{session,id}')::uuid); end if;
 return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,result);
exception when raise_exception then
 if sqlerrm<>'governed_session_items_invalid' then raise; end if;
 -- This handler is only the launcher's selection phase. The failed nested call
 -- was a subtransaction, so it has not committed a partial header or lifecycle.
 -- Reacquire: PostgreSQL released locks obtained by the failed subtransaction.
 perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 if bp.configuration_snapshot ? 'masteryFormSelection' then
   perform private.advance_mastery_form_fence('learner',p_student_id);
 end if;
 perform private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id);
 binding_id:=public.service_bind_assessment_policy(bp.id);
 select * into strict b from public.assessment_policy_bindings where id=binding_id;
 picked:='{}'::uuid[];
 if bp.purpose='diagnostic' then
   select f.id into selected_form_id from public.assessment_forms f where f.pool_id=bp.assessment_pool_id and f.status='active'
   and not exists(select 1 from public.assessment_form_items fi where fi.form_id=f.id and private.source_family_seen(p_student_id,private.item_source_family(fi.item_id)))
   order by md5(p_student_id::text||':'||b.subject_program_id::text||':'||b.unit_id::text||':'||f.id::text),f.id limit 1;
   if selected_form_id is null then raise exception 'source_family_forms_exhausted'; end if;
   select array_agg(fi.item_id order by md5(p_student_id::text||':'||fi.item_id::text),fi.item_id) into picked from public.assessment_form_items fi where fi.form_id=selected_form_id;
 elsif bp.purpose='mastery_check' then
   form_selection:=private.validate_mastery_form_selection(bp.id,b.policy_snapshot);
   if form_selection is not null then
     -- No mixing or reserve substitution. An exposed constituent rejects the whole form.
     select (f.value->>'formId')::uuid into selected_form_id
     from jsonb_array_elements(form_selection->'forms') with ordinality f(value,ord)
     where not exists(select 1 from jsonb_array_elements(f.value->'items') i
       where private.mastery_form_item_seen(p_student_id,(i->>'itemId')::uuid))
     order by f.ord limit 1;
     if selected_form_id is null then raise exception 'governed_mastery_forms_exhausted'; end if;
     select array_agg(fi.item_id order by md5(p_student_id::text||':'||selected_form_id::text||':'||fi.item_id::text),fi.item_id)
       into picked from public.assessment_form_items fi where fi.form_id=selected_form_id;
   else
   for entry in select * from jsonb_each_text(b.policy_snapshot->'questionCountBySkill') loop
     picked:=picked||array(select i.id from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id
       where bi.assessment_blueprint_id=bp.id and i.skill_id=entry.key::uuid
       order by exists(select 1 from public.learning_session_items old join public.learning_sessions ls on ls.id=old.session_id
          where ls.student_id=p_student_id and ls.curriculum_release_id=b.curriculum_release_id and ls.governed_unit_id=b.unit_id and ls.mode='mastery_check' and ls.status='completed' and old.item_id=i.id),
       (select count(*) from public.student_item_exposure_events e where e.student_id=p_student_id and e.curriculum_release_id=b.curriculum_release_id and e.item_id=i.id),
       (select max(served_at) from public.student_item_exposure_events e where e.student_id=p_student_id and e.curriculum_release_id=b.curriculum_release_id and e.item_id=i.id) nulls first,i.code,i.id
       limit entry.value::integer);
   end loop;
   end if;
 elsif bp.purpose='practice' then
   if p_target_skill_id is not null and not (b.skill_scope_snapshot ? p_target_skill_id::text) then raise exception 'assessment_policy_skill_scope_invalid'; end if;
   target:=p_target_skill_id;
   if target is null then
     -- Preserve the immutable UUID-sorted scope/fingerprint. Curriculum order
     -- determines only a NEW automatic target; manual choices remain explicit.
     if b.skill_scope_snapshot is null or jsonb_array_length(b.skill_scope_snapshot)=0
       or exists(select 1 from jsonb_array_elements_text(b.skill_scope_snapshot) skill(value)
         left join public.curriculum_release_skills rs
           on rs.curriculum_release_id=b.curriculum_release_id and rs.skill_id=skill.value::uuid
         where rs.skill_id is null or rs.sequence_order_snapshot is null)
     then raise exception 'assessment_policy_skill_scope_invalid'; end if;
     select rs.skill_id into target
       from public.curriculum_release_skills rs
       where rs.curriculum_release_id=b.curriculum_release_id
         and b.skill_scope_snapshot ? rs.skill_id::text
         and not private.governed_skill_ready(p_student_id,b.curriculum_release_id,rs.skill_id,b.learning_model_configuration_id)
       order by rs.sequence_order_snapshot,rs.skill_id limit 1;
   end if;
   if target is null then
     -- This describes the selected Practice scope, never Mastery admission.
     return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,
       jsonb_build_object('practiceSelectionComplete',true,'selectionPolicyVersion','haiedu-practice-skill-order-v1','unitId',b.unit_id));
   end if;
   -- Assignments are re-selected adaptively on first delivery, then immutable.
   for n in 1..(b.policy_snapshot->>'plannedQuestionCount')::integer loop
     picked:=picked||array(select i.id from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id
     where bi.assessment_blueprint_id=bp.id and i.skill_id=target order by i.code,i.id offset ((n-1) % (select count(*) from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=bp.id and i.skill_id=target)) limit 1);
   end loop;
 elsif bp.purpose='chapter_review' then
   details:=private.prepare_governed_lifecycle(p_student_id,b.id);
   -- All unused chapter questions precede exact repeats, including across skills.
   -- Within each group preserve weak/failed-skill weight, spacing and diversity.
   with candidates as (
     select i.id,i.skill_id,
       exists(select 1 from public.chapter_review_item_exposures e where e.review_cycle_id=(details->>'reviewCycleId')::uuid and e.item_id=i.id) seen,
       exists(select 1 from public.learning_sessions previous where previous.student_id=p_student_id and previous.curriculum_release_id=b.curriculum_release_id and previous.governed_unit_id=b.unit_id
         and previous.mode='mastery_check' and previous.status='completed' and previous.id=(select last.id from public.learning_sessions last where last.student_id=p_student_id and last.curriculum_release_id=b.curriculum_release_id and last.governed_unit_id=b.unit_id and last.mode='mastery_check' and last.status='completed' order by completed_at desc,id desc limit 1)
         and previous.metadata->'failedSkillIds' ? i.skill_id::text) failed,
       coalesce((select count(*) filter(where recent.correct and not recent.hint_used)::numeric/nullif(count(*) filter(where not recent.hint_used),0) from
         (select a.correct,a.hint_used from public.attempts a join public.chapter_review_sessions cr on cr.learning_session_id=a.learning_session_id
         where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and a.skill_id=i.skill_id order by a.created_at desc,a.id desc limit (select (configuration#>>'{recentRecovery,recentWindow}')::integer from public.learning_model_configurations where id=b.learning_model_configuration_id)) recent),-1) skill_rank,
       (select count(*) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_id=i.id) exposures,
       (select count(*) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_template_id=i.item_template_id) template_exposures,
       (select count(*) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_family_id=t.item_family_id) family_exposures,
       (select max(selected_at) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_id=i.id) last_seen
     from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id join public.item_templates t on t.id=i.item_template_id where bi.assessment_blueprint_id=bp.id
   ), ranked as (select *,row_number() over(partition by skill_id order by seen,last_seen nulls first,template_exposures,family_exposures,exposures,id) skill_position from candidates),
   chosen as (select * from ranked order by seen,(skill_position=1) desc,failed desc,skill_rank,last_seen nulls first,template_exposures,family_exposures,exposures,id limit (b.policy_snapshot->>'plannedQuestionCount')::integer)
   select array_agg(id order by md5((details->>'stateId')||':'||(details->>'reviewCycleNumber')||':'||(details->>'reviewSessionNumber')||':'||id::text),id) into picked from chosen;
   if exists(select 1 from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=bp.id and i.stimulus->>'kind'='task_set') then
     -- Prefer the normal review candidates, then consider the complete bank.
     -- Pack whole blocks only; an impossible budget fails before a session exists.
     select private.pack_task_set_items(picked||array(select bi.item_id from public.assessment_blueprint_items bi where bi.assessment_blueprint_id=bp.id and not (bi.item_id=any(picked)) order by bi.item_id),(b.policy_snapshot->>'plannedQuestionCount')::integer) into picked;
   end if;
 end if;
 result:=public.service_start_governed_session_atomic(p_student_id,p_auth_session_id,p_enrollment_id,b.id,selected_form_id,target,picked);
 if bp.purpose='practice' and result->>'resumed'='false' and result#>>'{session,id}' is not null then
   -- Append provenance only to the header just created in this transaction.
   -- Resume returns the original binding, target, pending items and metadata.
   update public.learning_sessions
     set metadata=metadata||jsonb_build_object('practiceSkillSelection',jsonb_build_object(
       'selectionPolicyVersion','haiedu-practice-skill-order-v1',
       'source',case when p_target_skill_id is null then 'automatic' else 'explicit' end,
       'targetSkillId',target))
     where id=(result#>>'{session,id}')::uuid and student_id=p_student_id
       and assessment_policy_binding_id=b.id and target_skill_id=target
     returning * into created_session;
   if not found then raise exception 'learning_context_unavailable'; end if;
   result:=jsonb_set(result,'{session}',private.learner_governed_session(to_jsonb(created_session)));
 end if;
 if p_recommendation_instance_id is not null and result#>>'{session,assessment_policy_binding_id}' is not null then perform public.service_record_governed_recommendation_event(p_student_id,p_auth_session_id,p_recommendation_instance_id,'action_started','start_learning_session',(result#>>'{session,id}')::uuid); end if;
 return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,result);
end;
$$;

-- Effective source for public.service_start_governed_session_atomic: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION public.service_start_governed_session_atomic(p_student_id uuid, p_auth_session_id uuid, p_enrollment_id uuid, p_policy_binding_id uuid, p_form_id uuid, p_target_skill_id uuid, p_item_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b public.assessment_policy_bindings%rowtype; e public.institutional_class_enrollments%rowtype;
  s public.learning_sessions%rowtype; code text; v_mode text; baseline uuid; policy jsonb; entry record; details jsonb; form_selection jsonb; selected_form jsonb; form_fingerprint text;
begin
  select * into b from public.assessment_policy_bindings where id=p_policy_binding_id;
  if not found then raise exception 'assessment_policy_unavailable'; end if;
  -- Serialize assignments across every governed purpose/release, including an
  -- older dynamic blueprint that could otherwise reserve the same item.
  perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
  perform private.advance_mastery_form_fence('learner',p_student_id);
  perform private.validate_governed_learning_model(b.learning_model_configuration_id);
  v_mode:=b.policy_snapshot->>'mode';
  if v_mode not in ('diagnostic','practice','mastery_check','chapter_review') then raise exception 'unsupported_governed_mode'; end if;
  select unit_code_snapshot into code from public.curriculum_release_units where curriculum_release_id=b.curriculum_release_id and unit_id=b.unit_id;
  -- Coordinate legacy starts during migration, then lock lifetime governed identity.
  perform pg_advisory_xact_lock(hashtextextended('initial-diagnostic:'||p_student_id::text||':'||code,0));
  perform pg_advisory_xact_lock(hashtextextended('governed-diagnostic:'||p_student_id::text||':'||b.subject_program_id::text||':'||b.unit_id::text,0));
  perform pg_advisory_xact_lock(hashtextextended('governed-session:'||p_student_id::text||':'||p_enrollment_id::text||':'||b.curriculum_release_id::text||':'||b.unit_id::text,0));
  e:=private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,b.curriculum_release_id,b.unit_id);
  -- Resume is not a policy rewrite: retain the original binding even if a new
  -- blueprint is now selected. Only current authorization is revalidated here.
  select * into s from public.learning_sessions where student_id=p_student_id
    and institutional_class_enrollment_id=p_enrollment_id and curriculum_release_id=b.curriculum_release_id
    and ((assessment_policy_binding_id is not null and governed_unit_id=b.unit_id)
      or (assessment_policy_binding_id is null and exists(select 1 from public.legacy_learning_blueprint_mappings m where m.assessment_blueprint_id=learning_sessions.assessment_blueprint_id and m.unit_id=b.unit_id and m.curriculum_release_id=b.curriculum_release_id))) and status='active'
    and (v_mode<>'diagnostic' or learning_sessions.mode not in ('practice','chapter_review'))
    order by started_at,id limit 1 for update;
  if found then return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,b.curriculum_release_id,b.unit_id,jsonb_build_object('session',private.learner_governed_session(to_jsonb(s)),'resumed',true,'modeConflict',s.mode<>v_mode,
    'legacySession',s.assessment_policy_binding_id is null)); end if;
  baseline:=private.scoped_chapter_baseline(p_student_id,b.curriculum_release_id,b.unit_id,p_enrollment_id);
  if v_mode='diagnostic' then
    if baseline is not null then return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,b.curriculum_release_id,b.unit_id,jsonb_build_object('diagnosticCompleted',true,'baselineSessionId',baseline,'baselineRecognition',private.baseline_compatibility_provenance(p_student_id,b.curriculum_release_id,b.unit_id,p_enrollment_id))); end if;
    if exists (select 1 from public.learning_sessions prior where prior.student_id=p_student_id
      and prior.mode='diagnostic' and prior.status in ('active','completed')
      and ((prior.assessment_policy_binding_id is not null and prior.subject_program_id=b.subject_program_id and prior.governed_unit_id=b.unit_id)
        or (prior.assessment_policy_binding_id is null and prior.unit_code=code and (
          prior.curriculum_release_id is null or exists (
            select 1 from public.curriculum_releases r where r.id=prior.curriculum_release_id and r.subject_program_id=b.subject_program_id))))) then
      raise exception 'diagnostic_baseline_requires_governed_mapping'; end if;
  elsif baseline is null then raise exception 'chapter_diagnostic_required'; end if;
  policy:=private.validate_assessment_policy_v1(b.assessment_blueprint_id);
  if p_item_ids is null or cardinality(p_item_ids)<>(policy->>'plannedQuestionCount')::integer
    or (v_mode<>'practice' and (select count(distinct i) from unnest(p_item_ids) i)<>cardinality(p_item_ids))
    or array_position(p_item_ids,null) is not null then raise exception 'governed_session_items_invalid'; end if;
  -- Lock selected memberships/content before validating, preventing concurrent
  -- retirement or pool removal from winning between the check and the insert.
  perform 1 from public.items where id=any(p_item_ids) order by id for share;
  perform 1 from public.assessment_pool_items where pool_id=(select assessment_pool_id from public.assessment_blueprints where id=b.assessment_blueprint_id)
    and item_id=any(p_item_ids) order by item_id for share;
  if exists (select 1 from unnest(p_item_ids) picked(id) where not exists (
    select 1 from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id
    join public.assessment_pool_items pi on pi.item_id=i.id
    join public.assessment_blueprints bp on bp.id=bi.assessment_blueprint_id and bp.assessment_pool_id=pi.pool_id
    where bp.id=b.assessment_blueprint_id and i.id=picked.id and i.status='published' and pi.enabled
      and i.version_no=bi.item_version_snapshot and (p_target_skill_id is null or i.skill_id=p_target_skill_id)))
  then raise exception 'governed_session_items_invalid'; end if;
  if v_mode='diagnostic' then
    if p_target_skill_id is not null then raise exception 'governed_session_items_invalid'; end if;
    perform 1 from public.assessment_forms where id=p_form_id for share;
    perform 1 from public.assessment_form_items where form_id=p_form_id order by item_id for share;
    if not exists (select 1 from public.assessment_forms f join public.assessment_blueprints bp on bp.assessment_pool_id=f.pool_id
      where f.id=p_form_id and f.status='active' and bp.id=b.assessment_blueprint_id)
      or (select count(*) from public.assessment_form_items where form_id=p_form_id)<>cardinality(p_item_ids)
      or exists (select 1 from public.assessment_form_items where form_id=p_form_id and not (item_id=any(p_item_ids)))
    then raise exception 'governed_diagnostic_form_invalid'; end if;
    for entry in select * from jsonb_each_text(policy->'questionCountBySkill') loop
      if (select count(*) from public.items where id=any(p_item_ids) and skill_id=entry.key::uuid)<>entry.value::integer then
        raise exception 'governed_diagnostic_coverage_invalid'; end if;
    end loop;
    if exists (select 1 from public.items where id=any(p_item_ids) and not (policy->'questionCountBySkill' ? skill_id::text)) then
      raise exception 'governed_diagnostic_coverage_invalid'; end if;
  elsif v_mode<>'mastery_check' and p_form_id is not null then raise exception 'governed_session_items_invalid'; end if;
  if v_mode='mastery_check' then
    if p_target_skill_id is not null then raise exception 'governed_session_items_invalid'; end if;
    form_selection:=private.validate_mastery_form_selection(b.assessment_blueprint_id,policy);
    if form_selection is null then
      if p_form_id is not null then raise exception 'governed_session_items_invalid'; end if;
    else
      select snapshot_fingerprint into form_fingerprint from private.mastery_form_selection_bindings
        where assessment_policy_binding_id=b.id and selection_snapshot=form_selection;
      if not found then raise exception 'mastery_form_selection_unbound'; end if;
      select value into selected_form from jsonb_array_elements(form_selection->'forms')
        where value->>'formId'=p_form_id::text;
      if selected_form is null or jsonb_array_length(selected_form->'items')<>cardinality(p_item_ids)
        or exists(select 1 from jsonb_array_elements(selected_form->'items') x where not ((x->>'itemId')::uuid=any(p_item_ids)))
      then raise exception 'governed_mastery_form_invalid'; end if;
      if exists(select 1 from unnest(p_item_ids) x where private.mastery_form_item_seen(p_student_id,x))
      then raise exception 'governed_mastery_form_exposed'; end if;
    end if;
    for entry in select * from jsonb_each_text(policy->'questionCountBySkill') loop
      if (select count(*) from public.items where id=any(p_item_ids) and skill_id=entry.key::uuid)<>entry.value::integer then raise exception 'governed_mastery_coverage_invalid'; end if;
    end loop;
  end if;
  if v_mode<>'practice' then
    -- Retain existing standalone order; normalize only when a set is selected.
    if exists(select 1 from public.items where id=any(p_item_ids) and stimulus->>'kind'='task_set') then
      p_item_ids:=private.order_task_set_items(p_item_ids,p_student_id::text||':'||coalesce(p_form_id::text,b.id::text));
    end if;
    if v_mode in ('diagnostic','mastery_check') and exists(select 1 from unnest(p_item_ids) x where private.source_family_seen(p_student_id,private.item_source_family(x))) then raise exception 'source_family_exposed_or_reserved'; end if;
  end if;
  details:=private.prepare_governed_lifecycle(p_student_id,b.id);
  if form_fingerprint is not null then
    details:=details||jsonb_build_object('masteryFormSelectionFingerprint',form_fingerprint,
      'masteryFormSelectionSchema','haiedu-mastery-form-selection-v1');
  end if;
  insert into public.learning_sessions(student_id,unit_code,mode,planned_item_count,curriculum_release_id,
    assessment_blueprint_id,institutional_class_enrollment_id,assessment_policy_binding_id,governed_unit_id,
    source_auth_session_id,target_skill_id,metadata,mastery_attempt_number)
  values(p_student_id,code,v_mode,cardinality(p_item_ids),b.curriculum_release_id,b.assessment_blueprint_id,
    p_enrollment_id,b.id,b.unit_id,p_auth_session_id,p_target_skill_id,jsonb_build_object('assessmentFormId',p_form_id)||details,(details->>'attemptNumber')::smallint) returning * into s;
  insert into public.learning_session_items(session_id,ordinal,item_id,skill_id,selection_reason)
    select s.id,x.ordinal::integer,i.id,i.skill_id,'governed-policy-assignment-v1'
    from unnest(p_item_ids) with ordinality x(id,ordinal) join public.items i on i.id=x.id where v_mode<>'practice';
  perform private.attach_governed_lifecycle(s.id,details);
  return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,b.curriculum_release_id,b.unit_id,jsonb_build_object('session',private.learner_governed_session(to_jsonb(s)),'resumed',false)||details);
end;
$function$;

-- Effective source for public.service_student_learning_dashboard: supabase/updates/sql/20261128130813_exact_number.sql (014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b)
create or replace function public.service_student_learning_dashboard(p_student_id uuid,p_auth_session_id uuid,p_enrollment_id uuid,p_release_id uuid,p_unit_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.institutional_class_enrollments%rowtype; u public.curriculum_release_units%rowtype;
 bp public.assessment_blueprints%rowtype; model public.learning_model_configurations%rowtype;
 state public.chapter_mastery_states%rowtype; life public.academic_mastery_policy_versions%rowtype;
 baseline public.learning_sessions%rowtype; active public.learning_sessions%rowtype;
 modes jsonb:='{}'; policy jsonb; spec jsonb; skills jsonb; history jsonb; skill_ids uuid[];
 extension text; selected_model uuid; legacy boolean; n integer; key text; hidden boolean; result jsonb;
begin
 e:=private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,p_release_id,p_unit_id);
 select * into strict u from public.curriculum_release_units where curriculum_release_id=p_release_id and unit_id=p_unit_id;
 select * into state from public.chapter_mastery_states where student_id=p_student_id and curriculum_release_id=p_release_id and unit_code=u.unit_code_snapshot;
 select * into baseline from public.learning_sessions where id=private.scoped_chapter_baseline(p_student_id,p_release_id,p_unit_id,p_enrollment_id);
 select * into active from public.learning_sessions s where s.student_id=p_student_id and s.curriculum_release_id=p_release_id and s.status='active'
 and ((s.institutional_class_enrollment_id=p_enrollment_id and s.governed_unit_id=p_unit_id and s.assessment_policy_binding_id is not null)
 or (s.assessment_policy_binding_id is null and exists(select 1 from public.legacy_learning_blueprint_mappings m
     where m.assessment_blueprint_id=s.assessment_blueprint_id and m.curriculum_release_id=s.curriculum_release_id
     and m.unit_id=p_unit_id and m.subject_program_id=e.subject_program_id and m.unit_code_snapshot=s.unit_code)))
 order by case when baseline.id is null and s.mode='diagnostic' then 0 else 1 end,s.started_at,s.id limit 1;
 -- An active assessment must not reveal running correctness through mastery rows.
 hidden:=active.id is not null and active.mode in ('diagnostic','mastery_check');
 select array_agg(distinct i.skill_id order by i.skill_id) into skill_ids from public.assessment_blueprints b
 join public.assessment_blueprint_items bi on bi.assessment_blueprint_id=b.id
 join public.items i on i.id=bi.item_id
 where b.curriculum_release_id=p_release_id and b.unit_id=p_unit_id and b.status in ('pilot','production');
 for key in select unnest(array['diagnostic','practice','mastery_check','chapter_review']) loop
   select * into bp from public.assessment_blueprints b where b.curriculum_release_id=p_release_id and b.unit_id=p_unit_id
     and b.purpose=key and b.status in ('pilot','production') and b.published_at is not null order by b.version_number desc,b.id limit 1;
   if bp.id is null then modes:=modes||jsonb_build_object(key,jsonb_build_object('status','unconfigured'));continue;end if;
   if (select count(*) from public.assessment_blueprints b where b.curriculum_release_id=p_release_id and b.unit_id=p_unit_id
     and b.purpose=key and b.status in ('pilot','production') and b.version_number=bp.version_number)<>1 then
     raise exception 'assessment_blueprint_unavailable';end if;
   select m.extension_key into extension from public.legacy_learning_blueprint_mappings m where m.assessment_blueprint_id=bp.id
     and m.curriculum_release_id=p_release_id and m.unit_id=p_unit_id and m.subject_program_id=e.subject_program_id;
   legacy:=extension is not null and not (bp.configuration_snapshot ? 'assessmentPolicy');
   if legacy then
     select lm.* into strict model from public.learning_model_runtime_bindings rb join public.learning_model_configurations lm
       on lm.id=rb.learning_model_configuration_id where rb.curriculum_release_id=p_release_id and rb.unit_code=u.unit_code_snapshot and rb.status='active';
     -- The registered legacy extension reads its immutable model; no new policy
     -- is synthesized or attached to old sessions. Counts preserve this adapter.
     n:=case key when 'diagnostic' then cardinality(skill_ids)*(model.configuration#>>'{diagnostic,itemsPerSkill}')::integer
       when 'mastery_check' then cardinality(skill_ids)*(model.configuration#>>'{masteryCheck,itemsPerSkill}')::integer
       when 'practice' then (model.configuration#>>'{practice,plannedSessionLength}')::integer
       else (bp.configuration_snapshot->>'targetQuestions')::integer end;
     if n is null or n<1 then raise exception 'legacy_navigation_contract_unavailable';end if;
     spec:=jsonb_build_object('status','registered_legacy','extensionKey',extension,'questions',n,
       'hintsAllowed',case when key in ('diagnostic','mastery_check') then false else true end,
       'minimumPercent',case when key='mastery_check' then model.configuration#>'{masteryCheck,overallPassPercent}' else null end,
       'minimumCorrectBySkill',case when key='mastery_check' then (select jsonb_object_agg(k::text,model.configuration#>'{masteryCheck,minimumCorrectPerSkill}') from unnest(skill_ids) k) else null end,
       'learningModelConfigurationId',model.id);
     if key='mastery_check' then selected_model:=model.id;end if;
   elsif bp.configuration_snapshot ? 'assessmentPolicy' then
     policy:=private.validate_assessment_policy_v1(bp.id);
     perform private.validate_governed_learning_model((policy->>'learningModelConfigurationId')::uuid);
     spec:=jsonb_build_object('status','configured','questions',policy->'plannedQuestionCount','hintsAllowed',policy->'hintsAllowed',
       'responseTypes',policy->'responseTypes','scoringStrategy',policy->'scoringStrategy','minimumPercent',policy->'minimumPercent',
       'schemaVersion',policy->'schemaVersion','deliveredSkillIds',policy->'deliveredSkillIds','scoredSkillIds',policy->'scoredSkillIds','readinessSkillIds',policy->'readinessSkillIds','reportingGroups',policy->'reportingGroups','questionCountBySkill',policy->'questionCountBySkill',
       'minimumCorrectBySkill',policy->'minimumCorrectBySkill','policyVersion',policy->'version',
       'learningModelConfigurationId',policy->'learningModelConfigurationId','academicMasteryPolicyId',policy->'academicMasteryPolicyId');
     if key='mastery_check' then selected_model:=(policy->>'learningModelConfigurationId')::uuid;end if;
   else spec:=jsonb_build_object('status','unconfigured');end if;
   modes:=modes||jsonb_build_object(key,spec||jsonb_build_object('blueprintId',bp.id,'blueprintVersion',bp.version_number));
 end loop;
 select * into life from public.academic_mastery_policy_versions where id=coalesce(state.academic_mastery_policy_id,
   (modes#>>'{mastery_check,academicMasteryPolicyId}')::uuid);
 if life.id is null and modes#>>'{mastery_check,status}'='registered_legacy' then
   select * into strict life from public.academic_mastery_policy_versions where status='active';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',rs.skill_id,'code',rs.skill_code_snapshot,'nameHy',rs.name_hy_snapshot,
   'layer',rs.layer_snapshot,'sequenceOrder',rs.sequence_order_snapshot,
   'requiredForReadiness',case when modes#>>'{mastery_check,schemaVersion}' in ('haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5') then modes#>'{mastery_check,readinessSkillIds}' ? rs.skill_id::text else true end,
   'ready',case when selected_model is null or hidden then null else private.governed_skill_ready(p_student_id,p_release_id,rs.skill_id,selected_model) end,
   'mastery',case when hidden or m.skill_id is null then null else jsonb_build_object('score',m.mastery_score,'percent',round(100*m.mastery_score),
     'evidenceCount',m.evidence_count,'status',m.status,'scope','learner_release_skill','modelId',selected_model) end) order by rs.sequence_order_snapshot,rs.skill_id),'[]') into skills
 from public.curriculum_release_skills rs left join public.student_skill_mastery_by_release m
   on m.student_id=p_student_id and m.curriculum_release_id=rs.curriculum_release_id and m.skill_id=rs.skill_id
 where rs.curriculum_release_id=p_release_id and rs.skill_id=any(skill_ids);
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'mode',s.mode,'status',s.status,'answered',s.answered_count,'planned',s.planned_item_count,
   'assessmentResult',s.metadata->'assessmentResultReporting','correct',s.correct_count,'percent',coalesce((s.metadata#>>'{assessmentResultReporting,score,percent}')::numeric,(s.metadata#>>'{assessmentResultReporting,overallScore,percent}')::numeric,s.score_percent,round(100.0*s.correct_count/nullif(s.answered_count,0))),
   'result',s.assessment_result,'attemptNumber',s.mastery_attempt_number,'completedAt',s.completed_at,
   'curriculumReleaseId',s.curriculum_release_id,'blueprintId',s.assessment_blueprint_id,'policyBindingId',s.assessment_policy_binding_id,
   'modelId',s.learning_model_configuration_id,'runtimeBuildId',s.runtime_build_id,'academicMasteryPolicyId',s.academic_mastery_policy_id,
   'provenanceStatus',s.provenance_status,'modelProvenanceStatus',s.model_provenance_status,'runtimeProvenanceStatus',s.runtime_provenance_status)
   order by s.completed_at desc,s.id),'[]') into history from
 (select s.* from public.learning_sessions s where s.student_id=p_student_id and s.curriculum_release_id=p_release_id and s.status='completed'
 and ((s.institutional_class_enrollment_id=p_enrollment_id and s.governed_unit_id=p_unit_id)
 or (s.assessment_policy_binding_id is null and exists(select 1 from public.legacy_learning_blueprint_mappings m
   where m.assessment_blueprint_id=s.assessment_blueprint_id and m.unit_id=p_unit_id and m.subject_program_id=e.subject_program_id and m.curriculum_release_id=s.curriculum_release_id)))
 order by s.completed_at desc,s.id limit 50) s;
 result:=jsonb_build_object('dashboardVersion','authorized-learning-dashboard-v1','modes',modes,'skills',skills,
   'practiceAccess',jsonb_build_object('unlocked',baseline.id is not null,'reason',case when baseline.id is null then 'chapter_diagnostic_required' end),
   'baselineRecognition',private.baseline_compatibility_provenance(p_student_id,p_release_id,p_unit_id,p_enrollment_id),
   'baseline',case when baseline.id is null then null else jsonb_build_object('id',baseline.id,'assessmentResult',baseline.metadata->'assessmentResultReporting','correct',baseline.correct_count,'answered',baseline.answered_count,
     'percent',coalesce((baseline.metadata#>>'{assessmentResultReporting,overallScore,percent}')::numeric,round(100.0*baseline.correct_count/nullif(baseline.answered_count,0))),'completedAt',baseline.completed_at,
     'curriculumReleaseId',baseline.curriculum_release_id,'provenanceStatus',baseline.provenance_status,'policyBindingId',baseline.assessment_policy_binding_id) end,
   'activeSession',case when active.id is null then null else jsonb_build_object('id',active.id,'mode',active.mode,'answered',active.answered_count,
     'planned',active.planned_item_count,'policyBindingId',active.assessment_policy_binding_id,'targetSkillId',active.target_skill_id) end,
   'lifecycle',case when state.id is null then null else jsonb_build_object('state',state.lifecycle_state,'attemptsUsed',state.attempts_used,
     'passedOnAttempt',state.passed_on_attempt,'policyId',state.academic_mastery_policy_id,'historyProvenance',state.history_provenance) end,
   'maximumAttempts',life.maximum_mastery_attempts,'history',history,'readOnly',true);
 return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,p_release_id,p_unit_id,result);
end;
$$;

-- Effective source for private.lock_governed_learning_session: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION private.lock_governed_learning_session(p_student uuid, p_auth uuid, p_session uuid)
 RETURNS public.learning_sessions
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s public.learning_sessions%rowtype; b public.assessment_policy_bindings%rowtype;
begin
 select * into s from public.learning_sessions where id=p_session and student_id=p_student;
 if not found or s.assessment_policy_binding_id is null then raise exception 'learning_context_unavailable'; end if;
 -- Exposure serialization starts before a session row lock, including an older
 -- governed session resumed while a prospective form blueprint is selected.
 perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student::text,0));
 perform private.lock_student_learning_context(p_student,p_auth,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id);
 select * into strict s from public.learning_sessions where id=p_session and student_id=p_student for update;
 select * into strict b from public.assessment_policy_bindings where id=s.assessment_policy_binding_id;
 if (s.curriculum_release_id,s.governed_unit_id,s.subject_program_id,s.learning_model_configuration_id,s.academic_mastery_policy_id)
 is distinct from (b.curriculum_release_id,b.unit_id,b.subject_program_id,b.learning_model_configuration_id,b.academic_mastery_policy_id)
 or s.metadata->>'assessmentPolicyFingerprint' is distinct from b.snapshot_fingerprint
 then raise exception 'learning_context_unavailable'; end if;
 -- Revalidate recognition on every governed serve/help/status/resume/replay.
 -- Recognition grants only the prerequisite; it never copies mastery/history.
 if b.policy_snapshot->'baselineRequired'='true'::jsonb
 and private.scoped_chapter_baseline(s.student_id,s.curriculum_release_id,s.governed_unit_id,s.institutional_class_enrollment_id) is null
 then raise exception 'chapter_diagnostic_required'; end if;
 return s;
end;
$function$;


-- exact source supabase/proposals/baseline-compatibility/erasure.sql sha256=c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- LOCAL CANDIDATE ONLY. Apply after schema.sql and consumers.sql.
-- Effective source: fresh baseline + the four ordered updates in updates/plan.json.
-- Repairs the prepared student erasure path; does not alter historical migrations,
-- foreign keys, ordinary immutable-history guards, release gates or shared content.
-- The existing public.erase_student_data request/job/file gates and the actual
-- Auth ban/delete + service_teacher_task_privacy finish protocol remain in force.

CREATE TABLE private.student_erasure_scopes (
  transaction_id bigint NOT NULL,
  backend_pid integer NOT NULL,
  student_id uuid NOT NULL,
  request_id uuid NOT NULL,
  PRIMARY KEY(transaction_id,backend_pid,student_id)
);
ALTER TABLE private.student_erasure_scopes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.student_erasure_scopes FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.student_erasure_scope_active(p_student uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path='' AS $function$
 SELECT EXISTS(
   SELECT 1 FROM private.student_erasure_scopes s
   JOIN public.teacher_task_erasure_jobs j ON j.request_id=s.request_id AND j.target_id=s.student_id
   JOIN public.account_deletion_requests r ON r.id=j.request_id
   JOIN auth.users u ON u.id=s.student_id
   WHERE s.transaction_id=txid_current() AND s.backend_pid=pg_backend_pid()
     AND s.student_id=p_student AND j.phase='data_erased'
     AND r.status='processing' AND r.auth_user_id=s.student_id AND r.execution_started_at IS NOT NULL
     AND u.banned_until>clock_timestamp()
     AND NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=s.student_id)
     AND NOT EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions d
       WHERE d.request_id=r.id AND d.deleted_at IS NULL));
$function$;

CREATE OR REPLACE FUNCTION public.reject_recommendation_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='public' AS $function$
BEGIN
 IF TG_OP='DELETE' THEN
   IF private.student_erasure_scope_active(OLD.student_id) THEN RETURN OLD; END IF;
 END IF;
 RAISE EXCEPTION 'recommendation_events is append-only';
END;$function$;

CREATE OR REPLACE FUNCTION public.reject_student_account_acceptance_mutation_14c()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 IF TG_OP='DELETE' THEN
   IF private.student_erasure_scope_active(OLD.student_id) THEN RETURN OLD; END IF;
 END IF;
 RAISE EXCEPTION 'student account acceptances are immutable';
END;$function$;

CREATE OR REPLACE FUNCTION public.reject_pilot_participant_history_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path='public' AS $function$
DECLARE student uuid;
BEGIN
 IF TG_OP='DELETE' THEN
   IF TG_TABLE_NAME='pilot_participants' THEN student:=(to_jsonb(OLD)->>'student_id')::uuid;
   ELSIF TG_TABLE_NAME='pilot_participant_events' THEN
     SELECT student_id INTO student FROM public.pilot_participants
       WHERE id=(to_jsonb(OLD)->>'pilot_participant_id')::uuid;
   END IF;
   IF private.student_erasure_scope_active(student) THEN RETURN OLD; END IF;
 END IF;
 RAISE EXCEPTION '% is append-only',TG_TABLE_NAME;
END;$function$;

CREATE OR REPLACE FUNCTION private.erase_student_data_legacy(p_student_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 v_request_id uuid; req public.account_deletion_requests%rowtype;
 job public.teacher_task_erasure_jobs%rowtype; person public.profiles%rowtype;
 inv jsonb; fk record; has_rows boolean; key text;
 cycle_pass bigint:=0; cycle_limit bigint; removed bigint; step bigint;
 academic_membership uuid;
 enrollment_ids uuid[]; membership_ids uuid[]; invitation_ids uuid[]; join_code_ids uuid[];
 session_ids uuid[]; item_ids uuid[]; attempt_ids uuid[]; state_ids uuid[];
 candidate_audit_ids bigint[]; audit_event_ids bigint[]; mixed_audit boolean; staff_audit boolean;
 allowed_profile_refs text[]:=ARRAY[
   'private.baseline_compatibility_mappings.student_id',
   'private.client_failure_events.actor_id',
   'private.learning_answer_receipts.student_id',
   'private.learning_session_item_option_orders.student_id',
   'public.account_deletion_requests.requester_user_id','public.account_deletion_requests.resolved_by','public.account_deletion_requests.user_id',
   'public.attempts.student_id','public.chapter_mastery_states.student_id','public.class_memberships.student_id',
   'public.institutional_class_enrollments.student_id','public.institutional_invitations.recipient_user_id',
   'public.institutional_join_codes.used_by','public.institutional_memberships.person_id',
   'public.learning_assessed_audio.student_id','public.learning_audio_deliveries.student_id',
   'public.learning_response_drafts.student_id','public.learning_sessions.student_id','public.learning_source_family_exposures.student_id',
   'public.pilot_participants.student_id','public.privacy_preferences.user_id','public.recommendation_events.student_id',
   'public.remediation_events.student_id','public.resource_assignment_recipients.student_id',
   'public.security_audit_log.actor_user_id','public.security_audit_log.target_user_id',
   'public.student_account_acceptances.student_id','public.student_item_exposure_events.student_id',
   'public.student_skill_mastery.student_id','public.student_skill_mastery_by_release.student_id',
   'public.supplementary_resource_events.actor_id','public.resource_assignment_events.actor_id',
   'public.writing_assignment_events.actor_id','public.unit_material_events.actor_id',
   'public.writing_assignment_recipients.student_id','public.written_work.student_id'
 ];
BEGIN
 IF p_student_id IS NULL THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 -- The public wrapper already takes request -> job locks. Match that order
 -- even if this owner-only private function is invoked independently.
 IF (SELECT count(*) FROM public.teacher_task_erasure_jobs WHERE target_id=p_student_id)<>1
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 SELECT j.request_id INTO v_request_id FROM public.teacher_task_erasure_jobs j WHERE j.target_id=p_student_id;
 SELECT * INTO req FROM public.account_deletion_requests r WHERE r.id=v_request_id FOR UPDATE;
 SELECT * INTO job FROM public.teacher_task_erasure_jobs j WHERE j.request_id=v_request_id AND j.target_id=p_student_id FOR UPDATE;
 IF req.id IS NULL OR job.request_id IS NULL OR req.status<>'processing'
   OR req.auth_user_id IS DISTINCT FROM p_student_id OR req.user_id IS DISTINCT FROM p_student_id
   OR req.execution_started_at IS NULL OR job.phase<>'data_erased'
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 -- Same learner lock as governed start/recognition. Take it before the profile
 -- lock; ban + prior purge have already fenced new authenticated work.
 PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 PERFORM 1 FROM auth.users WHERE id=p_student_id AND banned_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'task_privacy_ban_required'; END IF;
 SELECT * INTO person FROM public.profiles WHERE id=p_student_id FOR UPDATE;
 IF NOT FOUND OR person.role::text<>'student' OR person.account_status<>'deletion_pending'
 THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 IF EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE request_id=req.id AND deleted_at IS NULL)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE owner_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_files_pending'; END IF;
 -- A supposedly purged job cannot authorize removal of teacher-task records
 -- through a different cascade; the established purge must dispose of them.
 IF EXISTS(SELECT 1 FROM public.teacher_task_student_work WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_submissions WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_response_files WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_delivery_recipients WHERE student_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;

 -- Current student role does not authorize erasing earlier staff authorship,
 -- review authority, schools, classes, sources, tasks or other learners' data.
 -- Inspect all profile FKs, including future ones: an unreviewed reference fails
 -- closed. Receipt/audit SET NULL edges below keep their existing FK behavior.
 FOR fk IN
   SELECT n.nspname AS schema_name,c.relname AS table_name,a.attname AS column_name,
          array_length(k.conkey,1) AS key_count
   FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
   JOIN pg_namespace n ON n.oid=c.relnamespace
   JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.conkey[1]
   WHERE k.contype='f' AND k.confrelid='public.profiles'::regclass
   ORDER BY n.nspname,c.relname,a.attname
 LOOP
   IF fk.key_count<>1 THEN RAISE EXCEPTION 'student_erasure_unhandled_reference'; END IF;
   key:=fk.schema_name||'.'||fk.table_name||'.'||fk.column_name;
   IF NOT (key=ANY(allowed_profile_refs)) THEN
     EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I=$1)',fk.schema_name,fk.table_name,fk.column_name)
       INTO has_rows USING p_student_id;
     IF has_rows THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;
   END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.institutional_memberships WHERE person_id=p_student_id AND role<>'student')
   OR EXISTS(SELECT 1 FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role<>'student')
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_versions WHERE created_by=p_student_id OR accepted_by=p_student_id)
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.misconception_review_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_authoring_versions WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_versions WHERE actor_id=p_student_id)
 THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Fence normal academic status/revocation APIs before capturing learner row
 -- identities or their audit events. Match membership offboarding's existing
 -- advisory -> membership -> child enrollment order; a waiting eraser then
 -- captures the committed late audit row instead of leaving a UUID snapshot.
 FOR academic_membership IN SELECT id FROM public.institutional_memberships
   WHERE person_id=p_student_id ORDER BY id
 LOOP
   PERFORM private.lock_teacher_offboarding_14b(academic_membership);
   PERFORM 1 FROM public.institutional_memberships
     WHERE id=academic_membership AND person_id=p_student_id FOR UPDATE;
 END LOOP;
 PERFORM 1 FROM public.institutional_class_enrollments
   WHERE student_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_invitations
   WHERE recipient_user_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_join_codes
   WHERE used_by=p_student_id AND used_at IS NOT NULL ORDER BY id FOR UPDATE;

 SELECT coalesce(array_agg(id),'{}') INTO enrollment_ids FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO membership_ids FROM public.institutional_memberships WHERE person_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO invitation_ids FROM public.institutional_invitations WHERE recipient_user_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO join_code_ids FROM public.institutional_join_codes WHERE used_by=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO session_ids FROM public.learning_sessions WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO item_ids FROM public.learning_session_items WHERE session_id=ANY(session_ids);
 SELECT coalesce(array_agg(id),'{}') INTO attempt_ids FROM public.attempts WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO state_ids FROM public.chapter_mastery_states WHERE student_id=p_student_id;

 -- Reject corrupt cross-learner edges before a parent cascade could erase a
 -- foreign child's data. Null legacy session/item references are permitted.
 IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE institutional_class_enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE student_membership_id=ANY(membership_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE invitation_id=ANY(invitation_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.written_work WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.attempts a WHERE
     (a.student_id=p_student_id AND ((a.learning_session_id IS NOT NULL AND NOT a.learning_session_id=ANY(session_ids))
        OR (a.learning_session_item_id IS NOT NULL AND NOT a.learning_session_item_id=ANY(item_ids))))
     OR (a.student_id<>p_student_id AND (a.learning_session_id=ANY(session_ids) OR a.learning_session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.remediation_events r WHERE
     (r.student_id=p_student_id AND ((r.session_id IS NOT NULL AND NOT r.session_id=ANY(session_ids))
       OR (r.session_item_id IS NOT NULL AND NOT r.session_item_id=ANY(item_ids))))
     OR (r.student_id<>p_student_id AND (r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.learning_assessed_audio a WHERE
     (a.student_id=p_student_id OR a.session_id=ANY(session_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_audio_deliveries a WHERE
     (a.student_id=p_student_id OR a.session_item_id=ANY(item_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_response_drafts d WHERE
     (d.student_id=p_student_id OR d.session_item_id=ANY(item_ids))
     AND (d.student_id<>p_student_id OR NOT d.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures e WHERE
     (e.student_id=p_student_id OR e.session_item_id=ANY(item_ids))
     AND (e.student_id<>p_student_id OR NOT e.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events e WHERE
     (e.student_id=p_student_id AND ((e.session_id IS NOT NULL AND NOT e.session_id=ANY(session_ids))
       OR (e.session_item_id IS NOT NULL AND NOT e.session_item_id=ANY(item_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.session_id=ANY(session_ids) OR e.session_item_id=ANY(item_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM public.recommendation_events e WHERE
     (e.student_id=p_student_id AND ((e.learning_session_id IS NOT NULL AND NOT e.learning_session_id=ANY(session_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.learning_session_id=ANY(session_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM private.learning_session_item_option_orders o WHERE
     (o.student_id=p_student_id OR o.session_id=ANY(session_ids) OR o.session_item_id=ANY(item_ids))
     AND (o.student_id<>p_student_id OR NOT o.session_id=ANY(session_ids) OR NOT o.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM private.learning_answer_receipts r WHERE
     (r.student_id=p_student_id OR r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids) OR r.attempt_id=ANY(attempt_ids))
     AND (r.student_id<>p_student_id OR NOT r.session_id=ANY(session_ids)
          OR NOT r.session_item_id=ANY(item_ids) OR NOT r.attempt_id=ANY(attempt_ids)))
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m WHERE
     (m.student_id=p_student_id OR m.enrollment_id=ANY(enrollment_ids) OR m.source_session_id=ANY(session_ids))
     AND (m.student_id<>p_student_id OR NOT m.enrollment_id=ANY(enrollment_ids) OR NOT m.source_session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.learning_sessions s ON s.id=a.learning_session_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions r JOIN public.learning_sessions s ON s.id=r.learning_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.mastery_check_attempts a ON a.id=r.originating_mastery_attempt_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR a.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>a.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.chapter_review_sessions s ON s.id=r.qualifying_review_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions s JOIN public.chapter_review_requirements r ON r.id=s.review_requirement_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.chapter_review_sessions s ON s.id=a.preceding_required_review_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND a.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_item_exposures e JOIN public.chapter_review_sessions r ON r.id=e.chapter_review_session_id
       JOIN public.chapter_review_cycles c ON c.id=e.review_cycle_id
       JOIN public.learning_session_items i ON i.id=e.learning_session_item_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR c.chapter_mastery_state_id=ANY(state_ids) OR i.session_id=ANY(session_ids))
       AND (r.chapter_mastery_state_id<>c.chapter_mastery_state_id OR NOT r.chapter_mastery_state_id=ANY(state_ids) OR NOT i.session_id=ANY(session_ids)))
 THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 -- Academic audit has no FK and may outlive a deleted institutional row. Use
 -- only its exact table-specific, top-level learner identity, never recursive
 -- JSON/string matching. Lock this bounded candidate set before classifying it.
 SELECT coalesce(array_agg(q.id),'{}'::bigint[]) INTO candidate_audit_ids FROM (
   SELECT e.id FROM public.academic_identity_events e
   WHERE e.actor_id=p_student_id
     OR (e.table_name='profiles' AND e.row_id=p_student_id)
     OR (e.table_name='institutional_class_enrollments' AND e.row_id=ANY(enrollment_ids))
     OR (e.table_name='institutional_memberships' AND e.row_id=ANY(membership_ids))
     OR (e.table_name='institutional_invitations' AND e.row_id=ANY(invitation_ids))
     OR (e.table_name='institutional_join_codes' AND e.row_id=ANY(join_code_ids))
     OR e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
     OR e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
   ORDER BY e.id FOR UPDATE
 ) q;
 WITH identities AS (
   SELECT e.id,e.actor_id,
     CASE e.table_name
       WHEN 'institutional_memberships' THEN
         (e.old_value->>'role' IS NOT NULL AND e.old_value->>'role'<>'student')
         OR (e.new_value->>'role' IS NOT NULL AND e.new_value->>'role'<>'student')
       WHEN 'institutional_invitations' THEN
         (e.old_value->>'invited_role' IS NOT NULL AND e.old_value->>'invited_role'<>'student')
         OR (e.new_value->>'invited_role' IS NOT NULL AND e.new_value->>'invited_role'<>'student')
       ELSE false END AS staff_role,
     CASE e.table_name
       WHEN 'profiles' THEN e.row_id=p_student_id
       WHEN 'institutional_class_enrollments' THEN e.row_id=ANY(enrollment_ids)
       WHEN 'institutional_memberships' THEN e.row_id=ANY(membership_ids)
       WHEN 'institutional_invitations' THEN e.row_id=ANY(invitation_ids)
       WHEN 'institutional_join_codes' THEN e.row_id=ANY(join_code_ids)
       ELSE false END AS captured,
     e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS old_learner,
     e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS new_learner
   FROM public.academic_identity_events e WHERE e.id=ANY(candidate_audit_ids)
 ), classified AS (
   SELECT *,coalesce(captured OR old_learner=p_student_id::text OR new_learner=p_student_id::text,false) AS targeted
   FROM identities
 )
 SELECT coalesce(array_agg(id ORDER BY id) FILTER(WHERE targeted),'{}'::bigint[]),
   coalesce(bool_or(targeted AND ((old_learner IS NOT NULL AND old_learner<>p_student_id::text)
     OR (new_learner IS NOT NULL AND new_learner<>p_student_id::text))),false),
   coalesce(bool_or((actor_id=p_student_id AND NOT targeted) OR (targeted AND staff_role)),false)
 INTO audit_event_ids,mixed_audit,staff_audit FROM classified;
 -- A reassigned live row or historical transition contains another person's
 -- history. Stop before any destructive statement; do not erase the other side.
 IF mixed_audit THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 IF staff_audit THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Only aggregate counts enter the retained privacy receipt: no UUIDs,
 -- original result snapshots, free text, mapping definitions or student name.
 inv:=jsonb_build_object(
   'attempts',cardinality(attempt_ids),'sessions',cardinality(session_ids),
   'mastery_rows',(SELECT count(*) FROM public.student_skill_mastery WHERE student_id=p_student_id),
   'release_mastery_rows',(SELECT count(*) FROM public.student_skill_mastery_by_release WHERE student_id=p_student_id),
   'class_memberships',(SELECT count(*) FROM public.class_memberships WHERE student_id=p_student_id),
   'remediation_events',(SELECT count(*) FROM public.remediation_events WHERE student_id=p_student_id),
   'institutional_enrollments',cardinality(enrollment_ids),'institutional_memberships',cardinality(membership_ids),
   'institutional_invitations',cardinality(invitation_ids),
   'account_acceptances',(SELECT count(*) FROM public.student_account_acceptances WHERE student_id=p_student_id),
   'consumed_join_codes',(SELECT count(*) FROM public.institutional_join_codes WHERE used_by=p_student_id),
   'written_work',(SELECT count(*) FROM public.written_work WHERE student_id=p_student_id),
   'mastery_states',cardinality(state_ids),
   'pilot_participants',(SELECT count(*) FROM public.pilot_participants WHERE student_id=p_student_id),
   'recommendation_events',(SELECT count(*) FROM public.recommendation_events WHERE student_id=p_student_id),
   'academic_identity_events',cardinality(audit_event_ids),
   'compatibility_mappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_student_id),
   'compatibility_linked_events',(SELECT count(*) FROM private.baseline_compatibility_events e
      JOIN private.baseline_compatibility_mappings m ON m.id=e.mapping_id WHERE m.student_id=p_student_id));

 INSERT INTO private.student_erasure_scopes(transaction_id,backend_pid,student_id,request_id)
   VALUES(txid_current(),pg_backend_pid(),p_student_id,req.id);
 -- Requirements' CHECK needs a cancelled state when its qualifying pointer is
 -- cleared. This transient, target-only cancellation is never committed: all
 -- these rows are deleted below or the complete erasure statement rolls back.
 -- Required review sessions retain their original context/requirement pointer;
 -- each terminal review -> requirement -> mastery attempt is removed in order.
 -- Bound progress from this learner's actual locked graph, not a curriculum,
 -- model, attempt-count or unit-size assumption. Every productive pass deletes
 -- at least one node; one additional pass detects a fixed point. The learner
 -- advisory/profile locks already fence new work; row locks bind this bound to
 -- the node set used by this transaction.
 PERFORM 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 SELECT (SELECT count(*) FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids)) + 1
   INTO cycle_limit;
 DELETE FROM public.chapter_review_item_exposures WHERE chapter_review_session_id IN
   (SELECT id FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids));
 UPDATE public.chapter_review_requirements SET qualifying_review_session_id=NULL,
   status='cancelled',cancelled_at=coalesce(cancelled_at,clock_timestamp()) WHERE chapter_mastery_state_id=ANY(state_ids);
 LOOP
   cycle_pass:=cycle_pass+1;
   EXIT WHEN cycle_pass>cycle_limit;
   removed:=0;
   DELETE FROM public.chapter_review_sessions r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.mastery_check_attempts a WHERE a.preceding_required_review_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.chapter_review_requirements r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_sessions s WHERE s.review_requirement_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.mastery_check_attempts a WHERE a.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_requirements r WHERE r.originating_mastery_attempt_id=a.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   EXIT WHEN removed=0;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids))
 THEN RAISE EXCEPTION 'student_erasure_unhandled_cycle'; END IF;
 DELETE FROM public.chapter_review_cycles WHERE chapter_mastery_state_id=ANY(state_ids);
 DELETE FROM public.chapter_mastery_states WHERE student_id=p_student_id;
 DELETE FROM public.recommendation_events WHERE student_id=p_student_id;
 DELETE FROM public.pilot_participant_events WHERE pilot_participant_id IN
   (SELECT id FROM public.pilot_participants WHERE student_id=p_student_id);
 DELETE FROM public.pilot_participants WHERE student_id=p_student_id;
 -- Sessions precede enrollment removal. Their private receipts/options,
 -- presentations and compatibility mappings/linked events cascade normally.
 DELETE FROM public.learning_sessions WHERE student_id=p_student_id;
 DELETE FROM public.attempts WHERE student_id=p_student_id;
 DELETE FROM public.student_account_acceptances WHERE student_id=p_student_id;
 DELETE FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 DELETE FROM public.institutional_join_codes WHERE used_by=p_student_id AND used_at IS NOT NULL;
 DELETE FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role='student';
 DELETE FROM public.institutional_memberships WHERE person_id=p_student_id AND role='student';
 DELETE FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=p_student_id;
 -- Exact locked event IDs include exclusively-target historical snapshots;
 -- mixed/reassigned events already failed closed, and staff/shared audit stays.
 DELETE FROM public.academic_identity_events WHERE id=ANY(audit_event_ids);
 DELETE FROM public.profiles WHERE id=p_student_id;
 DELETE FROM private.student_erasure_scopes WHERE transaction_id=txid_current()
   AND backend_pid=pg_backend_pid() AND student_id=p_student_id;
 RETURN inv;
END;$function$;

REVOKE ALL ON FUNCTION private.student_erasure_scope_active(uuid),private.erase_student_data_legacy(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
-- The existing owner-only legacy function remains owner-only; callers use the
-- unchanged public.erase_student_data prepared protocol, never this capability.
GRANT EXECUTE ON FUNCTION private.student_erasure_scope_active(uuid),private.erase_student_data_legacy(uuid) TO postgres;


-- exact source supabase/proposals/student-history/history.sql sha256=3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- LOCAL CANDIDATE ONLY: student-owned curriculum history, read-only.
-- Source contracts: fresh baseline + ordered updates/plan.json, especially
-- assert_student_dashboard_session, assessment_policy_bindings, immutable
-- written_submissions/public written_reviews and saved release-unit snapshots.
-- No migration/update registration, backfill, recognition lookup, current
-- enrollment selection, current policy recomputation or learning-row locks.

CREATE OR REPLACE FUNCTION private.student_history_numeric_object(p_value jsonb,p_criteria jsonb DEFAULT NULL,p_uuid_keys boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE e record; criterion jsonb;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
 IF octet_length(p_value::text)>16384 OR (SELECT count(*) FROM jsonb_object_keys(p_value))>100 THEN RETURN NULL; END IF;
 IF NOT p_uuid_keys THEN
   IF jsonb_typeof(p_criteria) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
   IF jsonb_array_length(p_criteria) NOT BETWEEN 1 AND 100 OR octet_length(p_criteria::text)>65536 THEN RETURN NULL; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_criteria) c WHERE jsonb_typeof(c) IS DISTINCT FROM 'object'
     OR jsonb_typeof(c->'key') IS DISTINCT FROM 'string' OR jsonb_typeof(c->'descriptors') IS DISTINCT FROM 'array')
   THEN RETURN NULL; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_criteria) c WHERE jsonb_array_length(c->'descriptors')=0
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(c->'descriptors') d WHERE jsonb_typeof(d)<>'string'))
   THEN RETURN NULL; END IF;
   IF (SELECT count(DISTINCT c->>'key') FROM jsonb_array_elements(p_criteria) c)<>jsonb_array_length(p_criteria) THEN RETURN NULL; END IF;
 END IF;
 FOR e IN SELECT key,value FROM jsonb_each(p_value) LOOP
   IF octet_length(e.key)>128 OR e.key='' OR jsonb_typeof(e.value)<>'number' THEN RETURN NULL; END IF;
   IF (e.value#>>'{}')::numeric<0 OR trunc((e.value#>>'{}')::numeric)<>(e.value#>>'{}')::numeric THEN RETURN NULL; END IF;
   IF p_uuid_keys THEN
     IF e.key!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN NULL; END IF;
   ELSE
     SELECT c INTO criterion FROM jsonb_array_elements(p_criteria) c WHERE c->>'key'=e.key;
     IF NOT FOUND THEN RETURN NULL; END IF;
     IF (e.value#>>'{}')::numeric>jsonb_array_length(criterion->'descriptors')-1 THEN RETURN NULL; END IF;
   END IF;
 END LOOP;
 RETURN p_value;
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_score(p_value jsonb,p_points boolean)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE result jsonb;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object'
   OR jsonb_typeof(p_value->'correct') IS DISTINCT FROM 'number'
   OR jsonb_typeof(p_value->'answered') IS DISTINCT FROM 'number'
   OR coalesce(jsonb_typeof(p_value->'percent'),'missing') NOT IN ('number','null')
 THEN RETURN NULL; END IF;
 IF (p_value->>'correct')::numeric<0 OR (p_value->>'answered')::numeric<0
   OR trunc((p_value->>'correct')::numeric)<>(p_value->>'correct')::numeric
   OR trunc((p_value->>'answered')::numeric)<>(p_value->>'answered')::numeric
   OR (p_value->>'correct')::numeric>(p_value->>'answered')::numeric
   OR (jsonb_typeof(p_value->'percent')='number' AND ((p_value->>'percent')::numeric<0 OR (p_value->>'percent')::numeric>100))
 THEN RETURN NULL; END IF;
 result:=jsonb_build_object('correct',p_value->'correct','answered',p_value->'answered','percent',p_value->'percent');
 IF p_points THEN
   IF jsonb_typeof(p_value->'earned') IS DISTINCT FROM 'number'
     OR jsonb_typeof(p_value->'possible') IS DISTINCT FROM 'number'
   THEN RETURN NULL; END IF;
   IF (p_value->>'earned')::numeric<0 OR (p_value->>'possible')::numeric<0
     OR (p_value->>'earned')::numeric>(p_value->>'possible')::numeric THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('earned',p_value->'earned','possible',p_value->'possible');
 END IF;
 RETURN result;
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_reporting(p_value jsonb,p_allowed_skills jsonb DEFAULT NULL,p_scope_known boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE points boolean; result jsonb; groups jsonb:='[]'; g jsonb; score jsonb; criteria jsonb; minima jsonb; denominator jsonb;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object'
   OR p_value->>'schemaVersion' NOT IN ('haiedu-assessment-result-v2','haiedu-assessment-result-v3')
   OR p_value->>'schemaVersion' IS NULL OR jsonb_typeof(p_value->'groups') IS DISTINCT FROM 'array'
   OR octet_length(p_value::text)>65536
 THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_value->'groups')>100 THEN RETURN NULL; END IF;
 IF p_scope_known THEN
   IF jsonb_typeof(p_allowed_skills) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
   IF jsonb_array_length(p_allowed_skills)>10000 OR octet_length(p_allowed_skills::text)>65536 THEN RETURN NULL; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_allowed_skills) v WHERE jsonb_typeof(v)<>'string'
     OR (v#>>'{}')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
   THEN RETURN NULL; END IF;
 END IF;
 points:=p_value->>'schemaVersion'='haiedu-assessment-result-v3';
 score:=private.student_history_score(p_value->'overallScore',points);
 IF score IS NULL THEN RETURN NULL; END IF;
 result:=jsonb_build_object('schemaVersion',p_value->'schemaVersion','overallScore',score);
 FOR g IN SELECT value FROM jsonb_array_elements(p_value->'groups') LOOP
   IF jsonb_typeof(g) IS DISTINCT FROM 'object' OR jsonb_typeof(g->'key') IS DISTINCT FROM 'string'
     OR jsonb_typeof(g->'label') IS DISTINCT FROM 'string' OR jsonb_typeof(g->'determinesPass') IS DISTINCT FROM 'boolean'
   THEN RETURN NULL; END IF;
   IF octet_length(g->>'key')>128 OR octet_length(g->>'label')>1024 THEN RETURN NULL; END IF;
   IF points THEN score:=private.student_history_score(g,true);
   ELSE
     -- Both actual saved v2 variants exist. Keep their original field names;
     -- this temporary denominator is for validation only, never recomputation.
     IF g ? 'answered' AND g ? 'total' AND g->'answered' IS DISTINCT FROM g->'total' THEN RETURN NULL; END IF;
     denominator:=coalesce(g->'answered',g->'total');
     score:=private.student_history_score(g||jsonb_build_object('answered',denominator),false);
     IF NOT (g ? 'answered') THEN score:=score-'answered'; END IF;
     IF g ? 'total' THEN score:=score||jsonb_build_object('total',g->'total'); END IF;
   END IF;
   IF score IS NULL THEN RETURN NULL; END IF;
   groups:=groups||jsonb_build_array(score||jsonb_build_object('key',g->'key','label',g->'label','determinesPass',g->'determinesPass'));
 END LOOP;
 result:=result||jsonb_build_object('groups',groups);
 IF points THEN
   IF p_value->>'scoringStrategy' IS DISTINCT FROM 'normalized-item-score-v1' THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('scoringStrategy','normalized-item-score-v1');
 END IF;
 IF p_value ? 'score' THEN
   score:=private.student_history_score(p_value->'score',points);
   IF score IS NULL THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('score',score);
 END IF;
 IF p_value ? 'passed' THEN
   IF jsonb_typeof(p_value->'passed') IS DISTINCT FROM 'boolean' THEN RETURN NULL; END IF;
   result:=result||jsonb_build_object('passed',p_value->'passed');
 END IF;
 IF p_value ? 'passCriteria' THEN
   criteria:=p_value->'passCriteria';
   IF jsonb_typeof(criteria) IS DISTINCT FROM 'object'
     OR jsonb_typeof(criteria->'minimumPercent') IS DISTINCT FROM 'number' THEN RETURN NULL; END IF;
   IF (criteria->>'minimumPercent')::numeric NOT BETWEEN 0 AND 100 THEN RETURN NULL; END IF;
   IF p_scope_known THEN
     minima:=private.student_history_numeric_object(criteria->'minimumCorrectBySkill',NULL,true);
     IF minima IS NULL THEN RETURN NULL; END IF;
     IF EXISTS(SELECT 1 FROM jsonb_object_keys(minima) k
       WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_allowed_skills) allowed WHERE lower(allowed)=lower(k)))
     THEN RETURN NULL; END IF;
     result:=result||jsonb_build_object('passCriteria',jsonb_build_object('minimumPercent',criteria->'minimumPercent','minimumCorrectBySkill',minima));
   ELSE
     -- A genuine legacy report can retain its recorded grades without an
     -- invented skill binding. Unbound minima maps are never returned.
     result:=result||jsonb_build_object('passCriteria',jsonb_build_object('minimumPercent',criteria->'minimumPercent'));
   END IF;
 END IF;
 RETURN result;
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_policy(p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object'
   OR p_value->>'schemaVersion' IS NULL OR p_value->>'schemaVersion' NOT IN
     ('haiedu-assessment-policy-v1','haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5')
   OR jsonb_typeof(p_value->'policyKey') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_value->'version') IS DISTINCT FROM 'number'
   OR jsonb_typeof(p_value->'mode') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_value->'scoringStrategy') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_value->'plannedQuestionCount') IS DISTINCT FROM 'number'
   OR (p_value ? 'minimumPercent' AND coalesce(jsonb_typeof(p_value->'minimumPercent'),'missing') NOT IN ('number','null'))
 THEN RETURN NULL; END IF;
 IF octet_length(p_value::text)>65536 OR octet_length(p_value->>'policyKey') NOT BETWEEN 1 AND 256
   OR octet_length(p_value->>'scoringStrategy') NOT BETWEEN 1 AND 128 OR octet_length(p_value->>'mode') NOT BETWEEN 1 AND 64
 THEN RETURN NULL; END IF;
 IF (p_value->>'version')::numeric NOT BETWEEN 1 AND 2147483647 OR trunc((p_value->>'version')::numeric)<>(p_value->>'version')::numeric
   OR (p_value->>'plannedQuestionCount')::numeric NOT BETWEEN 1 AND 2147483647
   OR trunc((p_value->>'plannedQuestionCount')::numeric)<>(p_value->>'plannedQuestionCount')::numeric
 THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('schemaVersion',p_value->'schemaVersion','policyKey',p_value->'policyKey',
   'version',p_value->'version','mode',p_value->'mode','scoringStrategy',p_value->'scoringStrategy',
   'plannedQuestionCount',p_value->'plannedQuestionCount','minimumPercent',p_value->'minimumPercent');
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_session(p_student uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; r record; exact boolean; context jsonb; provenance jsonb;
 policy jsonb; reporting jsonb; percent jsonb; title text:=''; grade jsonb; basis text;
 correct_n jsonb; answered_n jsonb; planned_n jsonb; outcome jsonb;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student AND status='completed';
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Validate only saved identities, never active/status/date entitlements.
 SELECT e.id enrollment_id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,
   cr.id release_id,cr.version_label release_label,cr.release_number,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot,
   bp.id blueprint_id,bp.version_number blueprint_version,b.id binding_id,b.snapshot_fingerprint,
   b.policy_snapshot,b.skill_scope_snapshot,m.id model_id,m.version_label model_version,rb.id runtime_id,ap.id mastery_id,ap.version_number mastery_version
 INTO r
 FROM public.institutional_class_enrollments e
 JOIN public.institutional_memberships sm ON sm.id=e.student_membership_id AND sm.school_id=e.school_id AND sm.person_id=p_student AND sm.role='student'
 JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.school_id=e.school_id
 JOIN public.classes cl ON cl.id=e.class_id AND cl.school_id=e.school_id AND cl.academic_year_id=e.academic_year_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id AND sp.subject_id=cl.subject_id AND sp.grade_id=cl.grade_id
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.school_id=e.school_id
   AND a.academic_year_id=e.academic_year_id AND a.class_id=e.class_id AND a.subject_program_id=e.subject_program_id
 JOIN public.institutional_memberships tm ON tm.id=a.teacher_membership_id AND tm.school_id=a.school_id AND tm.role='teacher'
 JOIN public.curriculum_releases cr ON cr.id=s.curriculum_release_id AND cr.subject_program_id=e.subject_program_id
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=cr.id AND ru.unit_id=s.governed_unit_id AND ru.unit_code_snapshot=s.unit_code
 JOIN public.units u ON u.id=ru.unit_id AND u.subject_program_id=e.subject_program_id
 JOIN public.assessment_policy_bindings b ON b.id=s.assessment_policy_binding_id
   AND (b.curriculum_release_id,b.unit_id,b.subject_program_id,b.learning_model_configuration_id,b.academic_mastery_policy_id)
     =(s.curriculum_release_id,s.governed_unit_id,s.subject_program_id,s.learning_model_configuration_id,s.academic_mastery_policy_id)
 JOIN public.assessment_blueprints bp ON bp.id=b.assessment_blueprint_id AND bp.id=s.assessment_blueprint_id
   AND bp.curriculum_release_id=b.curriculum_release_id AND bp.unit_id=b.unit_id AND bp.purpose=s.mode
 JOIN public.learning_model_configurations m ON m.id=b.learning_model_configuration_id
 JOIN public.runtime_builds rb ON rb.id=s.runtime_build_id
 JOIN public.academic_mastery_policy_versions ap ON ap.id=b.academic_mastery_policy_id
 WHERE e.id=s.institutional_class_enrollment_id AND e.student_id=p_student
   AND (e.school_id,e.academic_year_id,e.class_id,e.teacher_assignment_id,e.subject_program_id)
     =(s.school_id,s.academic_year_id,s.class_id,s.teacher_assignment_id,s.subject_program_id)
   AND s.academic_context_status='exact' AND s.provenance_status='exact'
   AND s.model_provenance_status='exact' AND s.runtime_provenance_status='exact'
   AND s.metadata->>'assessmentPolicyFingerprint'=b.snapshot_fingerprint
   AND b.policy_snapshot->>'curriculumReleaseId'=s.curriculum_release_id::text
   AND b.policy_snapshot->>'unitId'=s.governed_unit_id::text
   AND b.policy_snapshot->>'subjectProgramId'=s.subject_program_id::text
   AND b.policy_snapshot->>'learningModelConfigurationId'=s.learning_model_configuration_id::text
   AND b.policy_snapshot->>'academicMasteryPolicyId'=s.academic_mastery_policy_id::text
   AND b.policy_snapshot->>'mode'=s.mode;
 exact:=FOUND;
 IF NOT exact AND s.assessment_policy_binding_id IS NOT NULL THEN RETURN NULL; END IF;
 -- Result evidence is independent of institutional context. Recognized saved
 -- reporting is authoritative for its own scalar grades, including legacy
 -- reports; an explicitly unknown/malformed report never falls back to counters.
 IF s.metadata ? 'assessmentResultReporting' THEN
   reporting:=private.student_history_reporting(s.metadata->'assessmentResultReporting',
     CASE WHEN exact THEN r.skill_scope_snapshot END,exact);
   IF reporting IS NULL THEN basis:='unavailable';
   ELSE
     basis:='saved_reporting';
     grade:=coalesce(reporting->'score',reporting->'overallScore');
     correct_n:=grade->'correct'; answered_n:=grade->'answered'; percent:=grade->'percent';
     IF reporting ? 'passed' THEN
       outcome:=CASE WHEN reporting->'passed'='true'::jsonb THEN '"passed"'::jsonb ELSE '"failed"'::jsonb END;
     END IF;
   END IF;
 ELSE
   basis:='saved_summary'; correct_n:=to_jsonb(s.correct_count); answered_n:=to_jsonb(s.answered_count);
   planned_n:=to_jsonb(s.planned_item_count); percent:=to_jsonb(s.score_percent); outcome:=to_jsonb(s.assessment_result);
 END IF;
 IF exact THEN
   context:=jsonb_build_object('status','exact','bindingBasis','session_snapshot','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot);
   policy:=private.student_history_policy(r.policy_snapshot);
   title:=r.title_hy_snapshot;
   provenance:=jsonb_build_object('status',CASE WHEN policy IS NULL THEN 'unavailable' ELSE 'exact' END,
     'reason',CASE WHEN policy IS NULL THEN 'policy_snapshot_unavailable' END,'originalSubmissionEnrollmentUnavailable',false,
     'blueprintId',r.blueprint_id,'blueprintVersion',r.blueprint_version,'policyBindingId',r.binding_id,
     'policyFingerprint',r.snapshot_fingerprint,'learningModelId',r.model_id,'learningModelVersion',r.model_version,
     'runtimeBuildId',r.runtime_id,'academicMasteryPolicyId',r.mastery_id,'academicMasteryPolicyVersion',r.mastery_version);
 ELSE
   context:=jsonb_build_object('status','unavailable','bindingBasis','unavailable','enrollmentId',NULL,'schoolId',NULL,
     'academicYearId',NULL,'classId',NULL,'subjectProgramId',NULL,'curriculumReleaseId',s.curriculum_release_id,
     'releaseLabel',NULL,'releaseNumber',NULL,'unitId',NULL,'unitCode',s.unit_code,'unitTitle',NULL);
   provenance:=jsonb_build_object('status','unavailable','reason','saved_binding_unavailable','originalSubmissionEnrollmentUnavailable',false,
     'blueprintId',NULL,'blueprintVersion',NULL,'policyBindingId',NULL,'policyFingerprint',NULL,'learningModelId',NULL,
     'learningModelVersion',NULL,'runtimeBuildId',NULL,'academicMasteryPolicyId',NULL,'academicMasteryPolicyVersion',NULL);
 END IF;
 RETURN jsonb_build_object('kind','session','id',s.id,'occurredAt',s.completed_at,'title',title,'mode',s.mode,
   'context',context,'result',jsonb_build_object('status',CASE WHEN basis='unavailable' THEN 'unavailable' ELSE 'available' END,
     'basis',basis,'correct',correct_n,'answered',answered_n,'planned',planned_n,'percent',percent,
     'outcome',outcome,'reporting',reporting),'provenance',provenance,'policy',policy,'writing',NULL);
END;$function$;

CREATE OR REPLACE FUNCTION private.student_history_writing(p_student uuid,p_id uuid,p_detail boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE sub public.written_submissions%rowtype; w public.written_work%rowtype; t public.written_task_versions%rowtype;
 r record; exact boolean; context jsonb; result jsonb; outcome text; title text:=''; reviews jsonb:='[]';
BEGIN
 SELECT * INTO sub FROM public.written_submissions WHERE id=p_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO w FROM public.written_work WHERE id=sub.work_id AND student_id=p_student;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Every submitted version belongs to its actual work, not to the work's
 -- replaceable current_submission_id pointer. Task scope must agree exactly.
 SELECT * INTO t FROM public.written_task_versions WHERE id=w.task_version_id
   AND (subject_program_id,curriculum_release_id,unit_id)=(w.subject_program_id,w.curriculum_release_id,w.unit_id)
   AND reviewed_at IS NOT NULL AND status IN ('approved','retired');
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT e.id enrollment_id,e.teacher_assignment_id assignment_id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,
   cr.id release_id,cr.version_label release_label,cr.release_number,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot
 INTO r
 FROM public.institutional_class_enrollments e
 JOIN public.institutional_memberships sm ON sm.id=e.student_membership_id AND sm.school_id=e.school_id AND sm.person_id=p_student AND sm.role='student'
 JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.school_id=e.school_id
 JOIN public.classes cl ON cl.id=e.class_id AND cl.school_id=e.school_id AND cl.academic_year_id=e.academic_year_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id AND sp.subject_id=cl.subject_id AND sp.grade_id=cl.grade_id
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.school_id=e.school_id
   AND a.academic_year_id=e.academic_year_id AND a.class_id=e.class_id AND a.subject_program_id=e.subject_program_id
 JOIN public.institutional_memberships tm ON tm.id=a.teacher_membership_id AND tm.school_id=a.school_id AND tm.role='teacher'
 JOIN public.curriculum_releases cr ON cr.id=w.curriculum_release_id AND cr.subject_program_id=w.subject_program_id
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=cr.id AND ru.unit_id=w.unit_id
 JOIN public.units u ON u.id=ru.unit_id AND u.subject_program_id=w.subject_program_id
 WHERE e.id=w.enrollment_id AND e.student_id=p_student
   AND (e.school_id,e.academic_year_id,e.class_id,e.subject_program_id)=(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id);
 exact:=FOUND;
 IF NOT exact THEN RETURN NULL; END IF;
 IF exact THEN
   context:=jsonb_build_object('status','exact','bindingBasis','saved_work_context','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot);
   IF jsonb_typeof(t.definition->'title')='string' THEN title:=t.definition->>'title'; END IF;
   SELECT v.decision INTO outcome FROM public.written_reviews v WHERE v.submission_id=sub.id
     AND (v.teacher_assignment_id IS NULL OR EXISTS(SELECT 1 FROM public.teacher_assignments a
       WHERE a.id=v.teacher_assignment_id AND (a.school_id,a.academic_year_id,a.class_id,a.subject_program_id)
         =(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id)))
     ORDER BY v.version_no DESC,v.created_at DESC,v.id DESC LIMIT 1;
   IF p_detail THEN
     SELECT coalesce(jsonb_agg(jsonb_build_object('version',v.version_no,'decision',v.decision,
       'scores',private.student_history_numeric_object(v.criterion_scores,t.definition->'criteria',false),'feedback',v.feedback,'createdAt',v.created_at)
       ORDER BY v.version_no,v.created_at,v.id),'[]'::jsonb) INTO reviews
     FROM public.written_reviews v WHERE v.submission_id=sub.id
       AND (v.teacher_assignment_id IS NULL OR EXISTS(SELECT 1 FROM public.teacher_assignments a
         WHERE a.id=v.teacher_assignment_id AND (a.school_id,a.academic_year_id,a.class_id,a.subject_program_id)
           =(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id)));
   END IF;
 END IF;
 result:=jsonb_build_object('kind','writing','id',sub.id,'occurredAt',sub.submitted_at,'title',title,'mode','writing','context',context,
   'result',jsonb_build_object('status',CASE WHEN outcome IS NULL THEN 'unavailable' ELSE 'available' END,
     'basis',CASE WHEN outcome IS NULL THEN 'unavailable' ELSE 'published_review' END,
     'correct',NULL,'answered',NULL,'planned',NULL,'percent',NULL,'outcome',outcome,'reporting',NULL),
   'provenance',jsonb_build_object('status','unavailable','reason','submission_enrollment_not_snapshotted',
     'originalSubmissionEnrollmentUnavailable',true,'blueprintId',NULL,'blueprintVersion',NULL,'policyBindingId',NULL,
     'policyFingerprint',NULL,'learningModelId',NULL,'learningModelVersion',NULL,'runtimeBuildId',NULL,
     'academicMasteryPolicyId',NULL,'academicMasteryPolicyVersion',NULL),'policy',NULL,
   'writing',jsonb_build_object('taskVersionId',CASE WHEN exact THEN t.id END,'taskVersion',CASE WHEN exact THEN t.version_no END,
     'submissionVersion',sub.version_no,'wordCount',sub.word_count));
 IF p_detail THEN result:=result||jsonb_build_object('responseText',sub.response_text,'reviews',reviews); END IF;
 RETURN result;
END;$function$;

CREATE OR REPLACE FUNCTION public.service_student_history(p_student_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE offset_n integer:=0; enrollment uuid; unit uuid; identity uuid; entry record; item jsonb; items jsonb:='[]';
 n integer:=0; more boolean:=false; result jsonb;
BEGIN
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 IF p_action IS NULL OR p_action NOT IN ('list','detail') OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR octet_length(p_payload::text)>16384
 THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
 IF p_action='list' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('offset','enrollmentId','unitId'))
     OR (p_payload ? 'enrollmentId')<>(p_payload ? 'unitId') THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
   IF p_payload ? 'offset' THEN
     IF jsonb_typeof(p_payload->'offset') IS DISTINCT FROM 'number'
       OR (p_payload->>'offset')!~'^(0|[1-9][0-9]*)$' THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     IF (p_payload->>'offset')::numeric>100000 THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     offset_n:=(p_payload->>'offset')::integer;
   END IF;
   IF p_payload ? 'enrollmentId' THEN
     IF jsonb_typeof(p_payload->'enrollmentId') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'unitId') IS DISTINCT FROM 'string'
       OR (p_payload->>'enrollmentId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (p_payload->>'unitId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     enrollment:=(p_payload->>'enrollmentId')::uuid; unit:=(p_payload->>'unitId')::uuid;
   END IF;
   -- Fixed page size is an API transport bound, not a learning/content rule.
   FOR entry IN
     WITH candidates AS (
       SELECT 'session'::text kind,s.id,s.completed_at occurred_at,private.student_history_session(p_student_id,s.id) value
       FROM public.learning_sessions s WHERE s.student_id=p_student_id AND s.status='completed'
       UNION ALL
       SELECT 'writing'::text,sub.id,sub.submitted_at,private.student_history_writing(p_student_id,sub.id,false)
       FROM public.written_submissions sub JOIN public.written_work w ON w.id=sub.work_id WHERE w.student_id=p_student_id
     )
     SELECT kind,id,occurred_at,value FROM candidates WHERE value IS NOT NULL
       AND (enrollment IS NULL OR (value#>>'{context,enrollmentId}'=enrollment::text AND value#>>'{context,unitId}'=unit::text))
     ORDER BY occurred_at DESC NULLS LAST,kind,id DESC OFFSET offset_n LIMIT 26
   LOOP
     n:=n+1;
     IF n<=25 THEN items:=items||jsonb_build_array(entry.value); ELSE more:=true; END IF;
   END LOOP;
   result:=jsonb_build_object('version','student-curriculum-history-v1','readOnly',true,'items',items,
     'hasMore',more,'nextOffset',CASE WHEN more THEN offset_n+25 END);
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('kind','id'))
     OR jsonb_typeof(p_payload->'kind') IS DISTINCT FROM 'string'
     OR p_payload->>'kind' NOT IN ('session','writing') OR p_payload->>'kind' IS NULL
     OR jsonb_typeof(p_payload->'id') IS DISTINCT FROM 'string'
     OR (p_payload->>'id')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
   identity:=(p_payload->>'id')::uuid;
   IF p_payload->>'kind'='session' THEN item:=private.student_history_session(p_student_id,identity);
   ELSE item:=private.student_history_writing(p_student_id,identity,true); END IF;
   IF item IS NULL THEN RAISE EXCEPTION 'student_history_not_found'; END IF;
   result:=jsonb_build_object('version','student-curriculum-history-v1','readOnly',true,'item',item);
 END IF;
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 RETURN result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'student_history_invalid';
END;$function$;

REVOKE ALL ON FUNCTION private.student_history_numeric_object(jsonb,jsonb,boolean),private.student_history_score(jsonb,boolean),
 private.student_history_reporting(jsonb,jsonb,boolean),private.student_history_policy(jsonb),private.student_history_session(uuid,uuid),
 private.student_history_writing(uuid,uuid,boolean),public.service_student_history(uuid,uuid,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_student_history(uuid,uuid,text,jsonb) TO service_role;


-- exact source supabase/proposals/curriculum-work/work.sql sha256=ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- LOCAL CANDIDATE ONLY. Apply after student-history/history.sql and the
-- baseline-compatibility candidates. Not registered as a production update.
-- A hold is an immutable learner observation. It changes no learning state,
-- clears no prerequisite/open-work blocker and grants no retired delivery.

CREATE TABLE private.curriculum_work_holds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 session_id uuid REFERENCES public.learning_sessions(id) ON DELETE CASCADE,
 writing_work_id uuid REFERENCES public.written_work(id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 expected_fingerprint text NOT NULL CHECK(expected_fingerprint ~ '^[0-9a-f]{64}$'),
 expected_revision integer CHECK(expected_revision>=0),
 reason text NOT NULL CHECK(char_length(reason) BETWEEN 1 AND 1000 AND btrim(reason)<>''),
 actor_auth_session_id uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 disposition text NOT NULL DEFAULT 'held_unchanged' CHECK(disposition='held_unchanged'),
 CHECK((session_id IS NOT NULL AND writing_work_id IS NULL AND expected_revision IS NULL)
    OR (session_id IS NULL AND writing_work_id IS NOT NULL AND expected_revision IS NOT NULL)),
 UNIQUE(student_id,request_id)
);
CREATE INDEX curriculum_work_holds_session ON private.curriculum_work_holds(student_id,session_id,recorded_at DESC,id);
CREATE INDEX curriculum_work_holds_writing ON private.curriculum_work_holds(student_id,writing_work_id,recorded_at DESC,id);
ALTER TABLE private.curriculum_work_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.curriculum_work_holds FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.guard_curriculum_work_hold()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 IF TG_OP='DELETE' THEN
   IF pg_trigger_depth()<=1 THEN RAISE EXCEPTION 'curriculum_work_hold_immutable'; END IF;
   RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'curriculum_work_hold_immutable'; END IF;
 IF NEW.session_id IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=NEW.session_id AND s.student_id=NEW.student_id)
   THEN RAISE EXCEPTION 'curriculum_work_forbidden'; END IF;
 ELSE
   IF NOT EXISTS(SELECT 1 FROM public.written_work w WHERE w.id=NEW.writing_work_id AND w.student_id=NEW.student_id)
   THEN RAISE EXCEPTION 'curriculum_work_forbidden'; END IF;
 END IF;
 RETURN NEW;
END;$function$;

-- Called only after the outer RPC owns the learner advisory. This checks
-- existing original authority, never an exception for retired delivery.
CREATE OR REPLACE FUNCTION private.curriculum_work_can_continue(p_student uuid,p_auth uuid,p_kind text,p_id uuid,p_context jsonb)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; w public.written_work%rowtype; b public.assessment_policy_bindings%rowtype; baseline_required boolean;
BEGIN
 IF p_context->>'status' IS DISTINCT FROM 'exact' THEN RETURN false; END IF;
 IF p_kind='session' THEN
   SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student AND status='active';
   IF NOT FOUND OR s.assessment_policy_binding_id IS NULL THEN RETURN false; END IF;
   PERFORM private.lock_student_learning_context(p_student,p_auth,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id);
   SELECT * INTO b FROM public.assessment_policy_bindings WHERE id=s.assessment_policy_binding_id;
   IF NOT FOUND THEN RETURN false; END IF;
   IF b.policy_snapshot->'baselineRequired'='true'::jsonb
     AND private.scoped_chapter_baseline(p_student,s.curriculum_release_id,s.governed_unit_id,s.institutional_class_enrollment_id) IS NULL
   THEN RETURN false; END IF;
 ELSE
   SELECT * INTO w FROM public.written_work WHERE id=p_id AND student_id=p_student AND state IN ('draft','changes_requested');
   IF NOT FOUND THEN RETURN false; END IF;
   PERFORM private.lock_student_learning_context(p_student,p_auth,w.enrollment_id,w.curriculum_release_id,w.unit_id);
   SELECT t.definition->'baselineRequired'='true'::jsonb INTO baseline_required
     FROM public.written_task_versions t WHERE t.id=w.task_version_id AND t.status='approved';
   IF NOT FOUND OR (baseline_required AND private.scoped_chapter_baseline(p_student,w.curriculum_release_id,w.unit_id,w.enrollment_id) IS NULL)
   THEN RETURN false; END IF;
 END IF;
 RETURN true;
EXCEPTION WHEN raise_exception THEN
 IF SQLERRM IN ('learning_context_unavailable','chapter_diagnostic_required','baseline_compatibility_unavailable') THEN RETURN false; END IF;
 RAISE;
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_item(p_student uuid,p_auth uuid,p_kind text,p_id uuid,p_detail boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; w public.written_work%rowtype; context jsonb; fingerprint text; can_continue boolean;
 title text:=''; state text; mode text; occurred timestamptz; revision integer; progress jsonb; item jsonb; drafts jsonb;
BEGIN
 IF p_kind='session' THEN
   SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student;
   IF NOT FOUND THEN RETURN NULL; END IF;
   context:=private.curriculum_work_session_context(p_student,p_id);
   state:=s.status; mode:=s.mode; occurred:=s.updated_at;
   progress:=jsonb_build_object('answered',s.answered_count,'planned',s.planned_item_count,'wordCount',NULL,
     'savedDraftCount',(SELECT count(*) FROM public.learning_response_drafts d JOIN public.learning_session_items i ON i.id=d.session_item_id
       WHERE i.session_id=s.id AND d.student_id=p_student));
 ELSE
   SELECT * INTO w FROM public.written_work WHERE id=p_id AND student_id=p_student;
   IF NOT FOUND THEN RETURN NULL; END IF;
   context:=private.curriculum_work_writing_context(p_student,p_id);
   state:=w.state; mode:='writing'; occurred:=w.updated_at; revision:=w.revision;
   SELECT CASE WHEN jsonb_typeof(t.definition->'title')='string' THEN t.definition->>'title' ELSE '' END INTO title
     FROM public.written_task_versions t WHERE t.id=w.task_version_id;
   progress:=jsonb_build_object('answered',NULL,'planned',NULL,'savedDraftCount',CASE WHEN w.draft_text<>'' THEN 1 ELSE 0 END,
     'wordCount',private.written_word_count(w.draft_text));
 END IF;
 IF context IS NULL THEN RETURN NULL; END IF;
 IF p_kind='session' THEN title:=coalesce(context->>'unitTitle',''); END IF;
 fingerprint:=private.curriculum_work_fingerprint(p_student,p_kind,p_id);
 can_continue:=private.curriculum_work_can_continue(p_student,p_auth,p_kind,p_id,context);
 item:=jsonb_build_object('kind',p_kind,'id',p_id,'state',state,'mode',mode,'title',title,'occurredAt',occurred,
   'revision',revision,'fingerprint',fingerprint,'context',context,'progress',progress,'canContinue',can_continue,
   'continueReason',CASE WHEN can_continue THEN NULL WHEN state='submitted' THEN 'pending_review'
     WHEN context->>'status'<>'exact' THEN 'unsupported_legacy' ELSE 'source_context_unavailable' END,
   'hold',private.curriculum_work_hold_json(p_student,p_kind,p_id,fingerprint));
 IF p_detail THEN
   IF p_kind='writing' THEN item:=item||jsonb_build_object('draftText',w.draft_text);
   ELSE
     SELECT coalesce(jsonb_agg(jsonb_build_object('sessionItemId',d.session_item_id,'revision',d.revision,
       'response',private.curriculum_work_typed_text(d.response)) ORDER BY i.ordinal,d.session_item_id),'[]'::jsonb)
     INTO drafts FROM public.learning_response_drafts d JOIN public.learning_session_items i ON i.id=d.session_item_id
     WHERE i.session_id=s.id AND d.student_id=p_student AND private.curriculum_work_typed_text(d.response) IS NOT NULL;
     item:=item||jsonb_build_object('responseDrafts',drafts);
   END IF;
 END IF;
 RETURN item;
END;$function$;
CREATE TRIGGER curriculum_work_holds_guard BEFORE INSERT OR UPDATE OR DELETE ON private.curriculum_work_holds
 FOR EACH ROW EXECUTE FUNCTION private.guard_curriculum_work_hold();

-- Only the known saved typed-text envelope is projected. No item definitions,
-- prompts, scoring configuration, presentation maps or response keys are read.
CREATE OR REPLACE FUNCTION private.curriculum_work_typed_text(p_value jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'object' OR octet_length(p_value::text)>65536
   OR (SELECT count(*) FROM jsonb_object_keys(p_value))<>2
   OR NOT(p_value ?& ARRAY['schemaVersion','fields'])
   OR p_value->>'schemaVersion' IS DISTINCT FROM 'haiedu-typed-fields-v1'
   OR jsonb_typeof(p_value->'fields') IS DISTINCT FROM 'object'
 THEN RETURN NULL; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_value->'fields'))>100
   OR EXISTS(SELECT 1 FROM jsonb_each(p_value->'fields') e
     WHERE char_length(e.key) NOT BETWEEN 1 AND 128 OR jsonb_typeof(e.value) IS DISTINCT FROM 'string'
       OR char_length(e.value#>>'{}')>20000)
 THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('schemaVersion','haiedu-typed-fields-v1','fields',p_value->'fields');
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_fingerprint(p_student uuid,p_kind text,p_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE snapshot jsonb;
BEGIN
 IF p_kind='session' THEN
   SELECT jsonb_build_object('version','curriculum-work-snapshot-v1','kind','session','source',to_jsonb(s),
     'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM public.learning_session_items i WHERE i.session_id=s.id),'[]'::jsonb),
     'attempts',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM public.attempts a
       JOIN public.learning_session_items i ON i.attempt_id=a.id WHERE i.session_id=s.id AND a.student_id=p_student),'[]'::jsonb),
     'drafts',coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.session_item_id) FROM public.learning_response_drafts d
       JOIN public.learning_session_items i ON i.id=d.session_item_id WHERE i.session_id=s.id AND d.student_id=p_student),'[]'::jsonb))
   INTO snapshot FROM public.learning_sessions s WHERE s.id=p_id AND s.student_id=p_student;
 ELSIF p_kind='writing' THEN
   SELECT jsonb_build_object('version','curriculum-work-snapshot-v1','kind','writing','source',to_jsonb(w),
     'submissions',coalesce((SELECT jsonb_agg(to_jsonb(sub) ORDER BY sub.id) FROM public.written_submissions sub WHERE sub.work_id=w.id),'[]'::jsonb),
     'publishedReviews',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.written_reviews r
       JOIN public.written_submissions sub ON sub.id=r.submission_id WHERE sub.work_id=w.id),'[]'::jsonb))
   INTO snapshot FROM public.written_work w WHERE w.id=p_id AND w.student_id=p_student;
 END IF;
 IF snapshot IS NULL THEN RETURN NULL; END IF;
 -- Raw source state is hashed inside the database and is never returned or
 -- copied into the receipt; its only externally visible representation is SHA.
 RETURN encode(sha256(convert_to(snapshot::text,'UTF8')),'hex');
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_hold_json(p_student uuid,p_kind text,p_id uuid,p_fingerprint text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT jsonb_build_object('id',h.id,'disposition',h.disposition,'reason',h.reason,'recordedAt',h.recorded_at,
   'fingerprint',h.expected_fingerprint,'revision',h.expected_revision,'isStale',h.expected_fingerprint IS DISTINCT FROM p_fingerprint)
 FROM private.curriculum_work_holds h WHERE h.student_id=p_student
   AND ((p_kind='session' AND h.session_id=p_id) OR (p_kind='writing' AND h.writing_work_id=p_id))
 ORDER BY h.recorded_at DESC,h.id DESC LIMIT 1;
$function$;

-- Saved relational identity only. Ended/revoked membership and retired releases
-- remain readable; current delivery authority is checked separately below.
CREATE OR REPLACE FUNCTION private.curriculum_work_session_context(p_student uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE s public.learning_sessions%rowtype; r record;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_id AND student_id=p_student;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT e.id enrollment_id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,
   cr.id release_id,cr.version_label release_label,cr.release_number,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot,
   bp.id blueprint_id,bp.version_number blueprint_version,b.id binding_id,b.snapshot_fingerprint,
   b.policy_snapshot,b.skill_scope_snapshot,m.id model_id,m.version_label model_version,rb.id runtime_id,ap.id mastery_id,ap.version_number mastery_version
 INTO r
 FROM public.institutional_class_enrollments e
 JOIN public.institutional_memberships sm ON sm.id=e.student_membership_id AND sm.school_id=e.school_id AND sm.person_id=p_student AND sm.role='student'
 JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.school_id=e.school_id
 JOIN public.classes cl ON cl.id=e.class_id AND cl.school_id=e.school_id AND cl.academic_year_id=e.academic_year_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id AND sp.subject_id=cl.subject_id AND sp.grade_id=cl.grade_id
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.school_id=e.school_id
   AND a.academic_year_id=e.academic_year_id AND a.class_id=e.class_id AND a.subject_program_id=e.subject_program_id
 JOIN public.institutional_memberships tm ON tm.id=a.teacher_membership_id AND tm.school_id=a.school_id AND tm.role='teacher'
 JOIN public.curriculum_releases cr ON cr.id=s.curriculum_release_id AND cr.subject_program_id=e.subject_program_id
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=cr.id AND ru.unit_id=s.governed_unit_id AND ru.unit_code_snapshot=s.unit_code
 JOIN public.units u ON u.id=ru.unit_id AND u.subject_program_id=e.subject_program_id
 JOIN public.assessment_policy_bindings b ON b.id=s.assessment_policy_binding_id
   AND (b.curriculum_release_id,b.unit_id,b.subject_program_id,b.learning_model_configuration_id,b.academic_mastery_policy_id)
     =(s.curriculum_release_id,s.governed_unit_id,s.subject_program_id,s.learning_model_configuration_id,s.academic_mastery_policy_id)
 JOIN public.assessment_blueprints bp ON bp.id=b.assessment_blueprint_id AND bp.id=s.assessment_blueprint_id
   AND bp.curriculum_release_id=b.curriculum_release_id AND bp.unit_id=b.unit_id AND bp.purpose=s.mode
 JOIN public.learning_model_configurations m ON m.id=b.learning_model_configuration_id
 JOIN public.runtime_builds rb ON rb.id=s.runtime_build_id
 JOIN public.academic_mastery_policy_versions ap ON ap.id=b.academic_mastery_policy_id
 WHERE e.id=s.institutional_class_enrollment_id AND e.student_id=p_student
   AND (e.school_id,e.academic_year_id,e.class_id,e.teacher_assignment_id,e.subject_program_id)
     =(s.school_id,s.academic_year_id,s.class_id,s.teacher_assignment_id,s.subject_program_id)
   AND s.academic_context_status='exact' AND s.provenance_status='exact'
   AND s.model_provenance_status='exact' AND s.runtime_provenance_status='exact'
   AND s.metadata->>'assessmentPolicyFingerprint'=b.snapshot_fingerprint
   AND b.policy_snapshot->>'curriculumReleaseId'=s.curriculum_release_id::text
   AND b.policy_snapshot->>'unitId'=s.governed_unit_id::text
   AND b.policy_snapshot->>'subjectProgramId'=s.subject_program_id::text
   AND b.policy_snapshot->>'learningModelConfigurationId'=s.learning_model_configuration_id::text
   AND b.policy_snapshot->>'academicMasteryPolicyId'=s.academic_mastery_policy_id::text
   AND b.policy_snapshot->>'mode'=s.mode;
 IF FOUND THEN RETURN jsonb_build_object('status','exact','bindingBasis','session_snapshot','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot); END IF;
 IF s.assessment_policy_binding_id IS NOT NULL OR s.academic_context_status NOT IN ('unbound_legacy','unbound_noninstitutional') THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('status','unavailable','bindingBasis','unavailable','enrollmentId',NULL,'schoolId',NULL,
   'academicYearId',NULL,'classId',NULL,'subjectProgramId',NULL,'curriculumReleaseId',s.curriculum_release_id,
   'releaseLabel',NULL,'releaseNumber',NULL,'unitId',NULL,'unitCode',s.unit_code,'unitTitle',NULL);
END;$function$;

CREATE OR REPLACE FUNCTION private.curriculum_work_writing_context(p_student uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE w public.written_work%rowtype; t public.written_task_versions%rowtype; r record;
BEGIN
 SELECT * INTO w FROM public.written_work WHERE id=p_id AND student_id=p_student;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO t FROM public.written_task_versions WHERE id=w.task_version_id
   AND (subject_program_id,curriculum_release_id,unit_id)=(w.subject_program_id,w.curriculum_release_id,w.unit_id)
   AND reviewed_at IS NOT NULL AND status IN ('approved','retired');
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT e.id enrollment_id,e.teacher_assignment_id assignment_id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,
   cr.id release_id,cr.version_label release_label,cr.release_number,ru.unit_id,ru.unit_code_snapshot,ru.title_hy_snapshot
 INTO r
 FROM public.institutional_class_enrollments e
 JOIN public.institutional_memberships sm ON sm.id=e.student_membership_id AND sm.school_id=e.school_id AND sm.person_id=p_student AND sm.role='student'
 JOIN public.schools sch ON sch.id=e.school_id
 JOIN public.academic_years y ON y.id=e.academic_year_id AND y.school_id=e.school_id
 JOIN public.classes cl ON cl.id=e.class_id AND cl.school_id=e.school_id AND cl.academic_year_id=e.academic_year_id
 JOIN public.subject_programs sp ON sp.id=e.subject_program_id AND sp.subject_id=cl.subject_id AND sp.grade_id=cl.grade_id
 JOIN public.teacher_assignments a ON a.id=e.teacher_assignment_id AND a.school_id=e.school_id
   AND a.academic_year_id=e.academic_year_id AND a.class_id=e.class_id AND a.subject_program_id=e.subject_program_id
 JOIN public.institutional_memberships tm ON tm.id=a.teacher_membership_id AND tm.school_id=a.school_id AND tm.role='teacher'
 JOIN public.curriculum_releases cr ON cr.id=w.curriculum_release_id AND cr.subject_program_id=w.subject_program_id
 JOIN public.curriculum_release_units ru ON ru.curriculum_release_id=cr.id AND ru.unit_id=w.unit_id
 JOIN public.units u ON u.id=ru.unit_id AND u.subject_program_id=w.subject_program_id
 WHERE e.id=w.enrollment_id AND e.student_id=p_student
   AND (e.school_id,e.academic_year_id,e.class_id,e.subject_program_id)=(w.school_id,w.academic_year_id,w.class_id,w.subject_program_id);
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('status','exact','bindingBasis','saved_work_context','enrollmentId',r.enrollment_id,
     'schoolId',r.school_id,'academicYearId',r.academic_year_id,'classId',r.class_id,'subjectProgramId',r.subject_program_id,
     'curriculumReleaseId',r.release_id,'releaseLabel',r.release_label,'releaseNumber',r.release_number,
     'unitId',r.unit_id,'unitCode',r.unit_code_snapshot,'unitTitle',r.title_hy_snapshot);
END;$function$;

CREATE OR REPLACE FUNCTION public.service_curriculum_work(p_student_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE offset_n integer:=0; enrollment uuid; unit uuid; identity uuid; kind text; item jsonb; items jsonb:='[]';
 entry record; n integer:=0; more boolean:=false; result jsonb; expected text; revision_n integer; request uuid;
 receipt private.curriculum_work_holds%rowtype; receipt_json jsonb; duplicate boolean:=false;
 s public.learning_sessions%rowtype; w public.written_work%rowtype; safe_session jsonb; safe_writing jsonb; baseline_required boolean;
BEGIN
 -- Also used for read actions: never acquire this after profile/context locks.
 -- Normal answer/draft/writing writers and privacy erasure use this same fence.
 PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 IF p_action IS NULL OR p_action NOT IN ('list','detail','record_hold','resume')
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16384
 THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
 IF p_action='list' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('offset','enrollmentId','unitId'))
     OR (p_payload ? 'enrollmentId')<>(p_payload ? 'unitId') THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
   IF p_payload ? 'offset' THEN
     IF jsonb_typeof(p_payload->'offset') IS DISTINCT FROM 'number' OR (p_payload->>'offset')!~'^(0|[1-9][0-9]*)$'
       OR (p_payload->>'offset')::numeric>100000 THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     offset_n:=(p_payload->>'offset')::integer;
   END IF;
   IF p_payload ? 'enrollmentId' THEN
     IF jsonb_typeof(p_payload->'enrollmentId') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'unitId') IS DISTINCT FROM 'string'
       OR (p_payload->>'enrollmentId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (p_payload->>'unitId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     enrollment:=(p_payload->>'enrollmentId')::uuid; unit:=(p_payload->>'unitId')::uuid;
   END IF;
   FOR entry IN
     WITH candidates AS (
       SELECT 'session'::text kind,cw_session_source.id,cw_session_source.updated_at occurred_at,
         private.curriculum_work_item(p_student_id,p_auth_session_id,'session',cw_session_source.id,false) value
       FROM public.learning_sessions cw_session_source
       WHERE cw_session_source.student_id=p_student_id AND cw_session_source.status='active'
       UNION ALL
       SELECT 'writing'::text,cw_writing_source.id,cw_writing_source.updated_at,
         private.curriculum_work_item(p_student_id,p_auth_session_id,'writing',cw_writing_source.id,false)
       FROM public.written_work cw_writing_source WHERE cw_writing_source.student_id=p_student_id
         AND (cw_writing_source.state IN ('changes_requested','submitted')
           OR (cw_writing_source.state='draft' AND (cw_writing_source.draft_text<>'' OR cw_writing_source.current_submission_id IS NOT NULL)))
     )
     SELECT c.kind,c.id,c.occurred_at,c.value FROM candidates c WHERE c.value IS NOT NULL
       AND (enrollment IS NULL OR (c.value#>>'{context,enrollmentId}'=enrollment::text AND c.value#>>'{context,unitId}'=unit::text))
     ORDER BY c.occurred_at DESC NULLS LAST,c.kind,c.id DESC OFFSET offset_n LIMIT 26
   LOOP
     n:=n+1; IF n<=25 THEN items:=items||jsonb_build_array(entry.value); ELSE more:=true; END IF;
   END LOOP;
   result:=jsonb_build_object('version','curriculum-work-v1','readOnly',true,'items',items,
     'hasMore',more,'nextOffset',CASE WHEN more THEN offset_n+25 END);
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN
       ('kind','id','expectedFingerprint','expectedRevision','reason','requestId'))
     OR NOT(p_payload ?& ARRAY['kind','id']) OR jsonb_typeof(p_payload->'kind') IS DISTINCT FROM 'string'
     OR p_payload->>'kind' NOT IN ('session','writing')
     OR jsonb_typeof(p_payload->'id') IS DISTINCT FROM 'string'
     OR (p_payload->>'id')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
   kind:=p_payload->>'kind'; identity:=(p_payload->>'id')::uuid;
   IF p_action='detail' THEN
     IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('kind','id')) THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
   ELSE
     IF NOT(p_payload ?& ARRAY['expectedFingerprint','expectedRevision'])
       OR jsonb_typeof(p_payload->'expectedFingerprint') IS DISTINCT FROM 'string'
       OR (p_payload->>'expectedFingerprint')!~'^[0-9a-f]{64}$'
     THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     expected:=p_payload->>'expectedFingerprint';
     IF kind='session' THEN
       IF p_payload->'expectedRevision'<>'null'::jsonb THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     ELSE
       IF jsonb_typeof(p_payload->'expectedRevision') IS DISTINCT FROM 'number'
         OR (p_payload->>'expectedRevision')!~'^(0|[1-9][0-9]*)$'
         OR (p_payload->>'expectedRevision')::numeric>2147483647 THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
       revision_n:=(p_payload->>'expectedRevision')::integer;
     END IF;
     IF p_action='resume' THEN
       IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('kind','id','expectedFingerprint','expectedRevision'))
       THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
     ELSE
       IF NOT(p_payload ?& ARRAY['reason','requestId'])
         OR jsonb_typeof(p_payload->'reason') IS DISTINCT FROM 'string'
         OR char_length(p_payload->>'reason') NOT BETWEEN 1 AND 1000 OR btrim(p_payload->>'reason')=''
         OR jsonb_typeof(p_payload->'requestId') IS DISTINCT FROM 'string'
         OR (p_payload->>'requestId')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       THEN RAISE EXCEPTION 'curriculum_work_invalid'; END IF;
       request:=(p_payload->>'requestId')::uuid;
     END IF;
   END IF;
   -- Obtain any ordinary active-context locks before source work UPDATE locks.
   -- An unavailable/retired context returns a read-only item and does not veto
   -- observational holds. Corrupt saved relationships remain invisible.
   item:=private.curriculum_work_item(p_student_id,p_auth_session_id,kind,identity,true);
   IF item IS NULL THEN RAISE EXCEPTION 'curriculum_work_not_found'; END IF;
   IF p_action='detail' THEN
     result:=jsonb_build_object('version','curriculum-work-v1','readOnly',true,'item',item);
   ELSIF p_action='record_hold' THEN
     SELECT * INTO receipt FROM private.curriculum_work_holds h WHERE h.student_id=p_student_id AND h.request_id=request;
     IF FOUND THEN
       IF (receipt.session_id,receipt.writing_work_id,receipt.expected_fingerprint,receipt.expected_revision,receipt.reason)
         IS DISTINCT FROM (CASE WHEN kind='session' THEN identity END,CASE WHEN kind='writing' THEN identity END,
           expected,revision_n,p_payload->>'reason')
       THEN RAISE EXCEPTION 'curriculum_work_conflict'; END IF;
       duplicate:=true;
     ELSE
       -- Same release->source-row ordering as normal writers. Release status is
       -- deliberately not a new authority gate for recording an observation.
       IF kind='session' THEN
         SELECT * INTO s FROM public.learning_sessions WHERE id=identity AND student_id=p_student_id;
         PERFORM 1 FROM public.curriculum_releases WHERE id=s.curriculum_release_id FOR SHARE;
         SELECT * INTO s FROM public.learning_sessions WHERE id=identity AND student_id=p_student_id FOR UPDATE;
       ELSE
         SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id;
         PERFORM 1 FROM public.curriculum_releases WHERE id=w.curriculum_release_id FOR SHARE;
         PERFORM 1 FROM public.written_task_versions WHERE id=w.task_version_id FOR SHARE;
         SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id FOR UPDATE;
       END IF;
       IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_work_not_found'; END IF;
       -- A new observation concerns actual unfinished work. A committed receipt
       -- may still be replayed above after normal completion changes its source.
       IF (kind='session' AND s.status<>'active')
         OR (kind='writing' AND (w.state NOT IN ('draft','changes_requested','submitted')
           OR (w.state='draft' AND w.draft_text='' AND w.current_submission_id IS NULL)))
       THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
       IF private.curriculum_work_fingerprint(p_student_id,kind,identity) IS DISTINCT FROM expected
         OR (kind='writing' AND w.revision IS DISTINCT FROM revision_n)
       THEN RAISE EXCEPTION 'curriculum_work_conflict'; END IF;
       INSERT INTO private.curriculum_work_holds(student_id,session_id,writing_work_id,request_id,expected_fingerprint,
         expected_revision,reason,actor_auth_session_id)
       VALUES(p_student_id,CASE WHEN kind='session' THEN identity END,CASE WHEN kind='writing' THEN identity END,
         request,expected,revision_n,p_payload->>'reason',p_auth_session_id) RETURNING * INTO receipt;
     END IF;
     receipt_json:=jsonb_build_object('id',receipt.id,'disposition',receipt.disposition,'reason',receipt.reason,'recordedAt',receipt.recorded_at,
       'fingerprint',receipt.expected_fingerprint,'revision',receipt.expected_revision,
       'isStale',receipt.expected_fingerprint IS DISTINCT FROM item->>'fingerprint');
     item:=item||jsonb_build_object('hold',receipt_json);
     result:=jsonb_build_object('version','curriculum-work-v1','readOnly',false,'observational',true,
       'learningChanged',false,'blockersCleared',false,'hold',receipt_json,'item',item,'idempotent',duplicate);
   ELSE
     IF item->'canContinue' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     IF kind='session' THEN
       s:=private.lock_governed_learning_session(p_student_id,p_auth_session_id,identity);
       IF s.status<>'active' THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     ELSE
       SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id;
       PERFORM private.lock_student_learning_context(p_student_id,p_auth_session_id,w.enrollment_id,w.curriculum_release_id,w.unit_id);
       SELECT t.definition->'baselineRequired'='true'::jsonb INTO baseline_required
         FROM public.written_task_versions t WHERE t.id=w.task_version_id AND t.status='approved' FOR SHARE;
       IF NOT FOUND THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
       SELECT * INTO w FROM public.written_work WHERE id=identity AND student_id=p_student_id FOR UPDATE;
       IF NOT FOUND OR w.state NOT IN ('draft','changes_requested')
         OR (baseline_required AND private.scoped_chapter_baseline(p_student_id,w.curriculum_release_id,w.unit_id,w.enrollment_id) IS NULL)
       THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     END IF;
     IF private.curriculum_work_fingerprint(p_student_id,kind,identity) IS DISTINCT FROM expected
       OR (kind='writing' AND w.revision IS DISTINCT FROM revision_n)
     THEN RAISE EXCEPTION 'curriculum_work_conflict'; END IF;
     item:=private.curriculum_work_item(p_student_id,p_auth_session_id,kind,identity,true);
     IF item IS NULL OR item->'canContinue' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'curriculum_work_cannot_continue'; END IF;
     IF kind='session' THEN
       safe_session:=jsonb_build_object('id',s.id,'mode',s.mode,'status',s.status,
         'planned_item_count',s.planned_item_count,'answered_count',s.answered_count);
     ELSE
       safe_writing:=jsonb_build_object('workId',w.id,'taskId',w.task_version_id,'revision',w.revision,'context',item->'context');
     END IF;
     result:=jsonb_build_object('version','curriculum-work-v1','readOnly',true,'kind',kind,'id',identity,
       'session',safe_session,'writing',safe_writing,'item',item);
   END IF;
 END IF;
 -- Re-read wall time after every potential lock wait. No stale JWT/session
 -- check is relied on for a returned draft, receipt or resume authorization.
 PERFORM private.assert_student_dashboard_session(p_student_id,p_auth_session_id);
 RETURN result;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'curriculum_work_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION public.service_curriculum_work_privacy_counts(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $function$
 SELECT jsonb_build_object('holds',count(*)) FROM private.curriculum_work_holds WHERE student_id=p_user_id;
$function$;

REVOKE ALL ON FUNCTION private.guard_curriculum_work_hold(),private.curriculum_work_typed_text(jsonb),
 private.curriculum_work_fingerprint(uuid,text,uuid),private.curriculum_work_hold_json(uuid,text,uuid,text),
 private.curriculum_work_session_context(uuid,uuid),private.curriculum_work_writing_context(uuid,uuid),
 private.curriculum_work_can_continue(uuid,uuid,text,uuid,jsonb),private.curriculum_work_item(uuid,uuid,text,uuid,boolean),
 public.service_curriculum_work(uuid,uuid,text,jsonb),public.service_curriculum_work_privacy_counts(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_curriculum_work(uuid,uuid,text,jsonb),public.service_curriculum_work_privacy_counts(uuid) TO service_role;

-- Deliberate boundary: no global release activation/cutover guard is installed.
-- A receipt never changes eligibility, mastery lifetime, task criteria, answers,
-- draft revisions, review status or the existing compatibility grant blockers.


-- exact source supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- GENERATED LOCAL CANDIDATE ONLY. Do not edit historical SQL or deploy alone.
-- Apply after curriculum-work/work.sql; no global release-activation guard is added.
-- Reproduce: scripts/build-curriculum-work-patches.py --check
-- The source ledger pins each complete effective definition before bounded insertion.
-- private.service_written_work(uuid,uuid,text,jsonb,jsonb) <- supabase/proposals/baseline-compatibility/consumers.sql definition-sha256=50d14be99ad4dc17ad5bbfceaa637f33aa90a6bfbc62631925b200d1bf811761
-- private.service_teacher_feedback(uuid,uuid,text,jsonb,jsonb) <- supabase/baseline/schema.sql definition-sha256=8f850dee55e923eb1ecbc5c0c39414dcb5122db705ff7376115ecc177b1f2bc4
-- public.service_baseline_compatibility(uuid,uuid,text,text,jsonb) <- supabase/proposals/baseline-compatibility/schema.sql definition-sha256=90002e5c15dae86e254f02a7b7ef940b99df7cc360462d1ed6cc5b2ed4ca4db5
-- private.erase_student_data_legacy(uuid) <- supabase/proposals/baseline-compatibility/erasure.sql definition-sha256=d98655bf9076eed5b7170c363c9d2517aaaf90e1df38386e2a46574797ea845e

CREATE OR REPLACE FUNCTION private.curriculum_work_blocks_transition(p_student uuid,p_programme uuid,p_unit uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT EXISTS(
   SELECT 1 FROM public.learning_sessions s
   JOIN public.curriculum_releases cr ON cr.id=s.curriculum_release_id
   WHERE s.student_id=p_student AND s.status='active'
     AND (s.subject_program_id=p_programme OR cr.subject_program_id=p_programme)
     AND (s.governed_unit_id=p_unit OR (s.governed_unit_id IS NULL AND
       (EXISTS(SELECT 1 FROM public.curriculum_release_units ru
          WHERE ru.curriculum_release_id=s.curriculum_release_id AND ru.unit_id=p_unit AND ru.unit_code_snapshot=s.unit_code)
        OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_units ru
          WHERE ru.curriculum_release_id=s.curriculum_release_id AND ru.unit_code_snapshot=s.unit_code)))))
 OR EXISTS(SELECT 1 FROM public.written_work w
   WHERE w.student_id=p_student AND w.subject_program_id=p_programme AND w.unit_id=p_unit
     AND (w.state IN ('changes_requested','submitted')
       OR (w.state='draft' AND (w.draft_text<>'' OR w.current_submission_id IS NOT NULL))));
$function$;
REVOKE ALL ON FUNCTION private.curriculum_work_blocks_transition(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;


-- Effective source for private.service_written_work: supabase/baseline/schema.sql (ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e)
CREATE OR REPLACE FUNCTION private.service_written_work(p_actor_id uuid, p_auth_session_id uuid, p_action text, p_context jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column
declare teacher boolean; ctx jsonb; e public.institutional_class_enrollments%rowtype;
 task public.written_task_versions%rowtype; w public.written_work%rowtype; sub public.written_submissions%rowtype;
 old_review public.written_reviews%rowtype; cr public.written_reviews%rowtype;
 rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
 assignment uuid:=(p_context->>'assignmentId')::uuid; enrollment uuid:=(p_context->>'enrollmentId')::uuid;
 mutating boolean:=p_action in ('save','submit','review'); result jsonb; entries jsonb; histories jsonb;
 c jsonb; scores jsonb; decision text; txt text; state_filter text; offset_n integer; revision_n integer; cw_student uuid;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or rel is null or unt is null or (assignment is null)=(enrollment is null)
 or p_action not in ('tasks','open','save','submit','queue','inspect','review') then raise exception 'written_request_invalid';end if;
 teacher:=assignment is not null;
 if teacher then
  if p_action not in ('queue','inspect','review') then raise exception 'written_context_unavailable';end if;
  ctx:=private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);
  if p_action='review' then
   select student_id into cw_student from public.written_work
    where id=(p_payload->>'workId')::uuid
      and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid
      and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid
      and curriculum_release_id=rel and unit_id=unt and current_submission_id is not null;
   if not found then raise exception 'written_work_unavailable'; end if;
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||cw_student::text,0));
  end if;
 else
  if p_action not in ('tasks','open','save','submit') then raise exception 'written_context_unavailable';end if;
  -- Before own profile/context SHARE and before first work INSERT/row lock.
  if p_action in ('save','submit') then
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_actor_id::text,0));
  end if;
  e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);
  ctx:=jsonb_build_object('schoolId',e.school_id,'academicYearId',e.academic_year_id,'classId',e.class_id,'subjectProgramId',e.subject_program_id,'readOnly',false);
 end if;
 if p_action='tasks' then
  if p_payload<>'{}'::jsonb then raise exception 'written_request_invalid';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.definition->>'title','locale',t.definition->>'locale','version',t.version_no,
   'state',coalesce(w.state,'not_started'),'workId',w.id,'available',t.status='approved',
   'baselineRequired',(t.definition->>'baselineRequired')::boolean,'baselineCompleted',private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is not null)
   order by t.task_key,t.version_no),'[]') into entries
  from public.written_task_versions t left join public.written_work w on w.task_version_id=t.id and w.student_id=p_actor_id and w.school_id=e.school_id and w.academic_year_id=e.academic_year_id and w.class_id=e.class_id
  where t.curriculum_release_id=rel and t.unit_id=unt and t.subject_program_id=e.subject_program_id and (t.status='approved' or w.id is not null);
  result:=jsonb_build_object('version','written-work-v1','tasks',entries);
 elsif p_action='queue' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('state','offset')) then raise exception 'written_request_invalid';end if;
  state_filter:=coalesce(p_payload->>'state','submitted');offset_n:=coalesce((p_payload->>'offset')::integer,0);
  if state_filter not in ('all','submitted','changes_requested','reviewed') or offset_n not between 0 and 100000 then raise exception 'written_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by updated_at desc,id),'[]') into entries from (
   select w.id,w.updated_at,jsonb_build_object('id',w.id,'studentName',coalesce(p.display_name,'Աշակերտ'),'taskTitle',t.definition->>'title',
    'state',w.state,'updatedAt',w.updated_at,'revision',w.revision,'taskVersion',t.version_no) entry
   from public.written_work w join public.written_task_versions t on t.id=w.task_version_id join public.profiles p on p.id=w.student_id
   where w.school_id=(ctx->>'schoolId')::uuid and w.academic_year_id=(ctx->>'academicYearId')::uuid and w.class_id=(ctx->>'classId')::uuid
   and w.subject_program_id=(ctx->>'subjectProgramId')::uuid and w.curriculum_release_id=rel and w.unit_id=unt and w.current_submission_id is not null
   and (state_filter='all' or w.state=state_filter)
   order by w.updated_at desc,w.id offset offset_n limit 51
  ) q;
  result:=jsonb_build_object('version','written-work-v1','queue',entries,'readOnly',ctx->'readOnly');
 else
  if p_action='open' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'taskId') then raise exception 'written_request_invalid';end if;
   select * into task from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=e.subject_program_id for share;
   if not found then raise exception 'written_task_unavailable';end if;
   select * into w from public.written_work where task_version_id=task.id and student_id=p_actor_id and school_id=e.school_id and academic_year_id=e.academic_year_id and class_id=e.class_id;
   if w.id is null and task.status<>'approved' then raise exception 'written_task_unavailable';end if;
   -- Opening is read-only. First save or submission creates the work record.
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('taskId','workId','expectedRevision','text','decision','scores','feedback','changeReason')) then raise exception 'written_request_invalid';end if;
   if teacher then
    select * into w from public.written_work where id=(p_payload->>'workId')::uuid and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt for update;
    if not found or w.current_submission_id is null then raise exception 'written_work_unavailable';end if;
    select * into task from public.written_task_versions where id=w.task_version_id for share;
   else
    select * into task from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=e.subject_program_id for share;
    if not found or task.status<>'approved' then raise exception 'written_task_unavailable';end if;
    if (task.definition->>'baselineRequired')::boolean and private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is null then raise exception 'chapter_diagnostic_required';end if;
    -- Unique key serializes concurrent first saves; no draft is visible to teachers.
    insert into public.written_work(task_version_id,student_id,enrollment_id,school_id,academic_year_id,class_id,subject_program_id,curriculum_release_id,unit_id)
     values(task.id,p_actor_id,e.id,e.school_id,e.academic_year_id,e.class_id,e.subject_program_id,rel,unt) on conflict do nothing;
    select * into strict w from public.written_work where task_version_id=task.id and student_id=p_actor_id and school_id=e.school_id and academic_year_id=e.academic_year_id and class_id=e.class_id for update;
   end if;
   if mutating then
    if jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or coalesce(p_payload->>'expectedRevision','')!~ '^[0-9]+$' or (p_payload->>'expectedRevision')::numeric>2147483646 then raise exception 'written_request_invalid';end if;
    revision_n:=(p_payload->>'expectedRevision')::integer;
    if w.revision<>revision_n then raise exception 'written_conflict';end if;
   end if;
   if p_action in ('save','submit') then
    txt:=p_payload->>'text';
    if jsonb_typeof(p_payload->'text') is distinct from 'string' or length(txt)>20000 or (p_action='submit' and private.written_word_count(txt)=0) then raise exception 'written_text_invalid';end if;
    if w.state not in ('draft','changes_requested') then raise exception 'written_conflict';end if;
    if p_action='submit' then
     insert into public.written_submissions(work_id,version_no,response_text,word_count,assistance_snapshot)
      values(w.id,(select coalesce(max(version_no),0)+1 from public.written_submissions where work_id=w.id),txt,private.written_word_count(txt),task.definition->'assistance') returning * into sub;
    end if;
    update public.written_work set draft_text=txt,enrollment_id=e.id,revision=revision+1,updated_at=clock_timestamp(),
     state=case when p_action='submit' then 'submitted' else state end,current_submission_id=case when p_action='submit' then sub.id else current_submission_id end where id=w.id returning * into w;
   elsif p_action='review' then
    if w.state not in ('submitted','reviewed') then raise exception 'written_conflict';end if;
    decision:=p_payload->>'decision';scores:=p_payload->'scores';
    if decision not in ('assessed','return') or decision is null or jsonb_typeof(p_payload->'feedback') is distinct from 'string' or length(btrim(p_payload->>'feedback')) not between 1 and 4000 then raise exception 'written_review_invalid';end if;
    if decision='assessed' then
     if jsonb_typeof(scores) is distinct from 'object' or (select count(*) from jsonb_object_keys(scores))<>jsonb_array_length(task.definition->'criteria') then raise exception 'written_review_invalid';end if;
     for c in select value from jsonb_array_elements(task.definition->'criteria') loop
      if jsonb_typeof(scores->(c->>'key')) is distinct from 'number' or coalesce(scores->>(c->>'key'),'')!~ '^[0-9]+$' or (scores->>(c->>'key'))::numeric>=jsonb_array_length(c->'descriptors') then raise exception 'written_review_invalid';end if;
     end loop;
    elsif scores is not null and scores<>'null'::jsonb then raise exception 'written_review_invalid';end if;
    select * into old_review from public.written_reviews where submission_id=w.current_submission_id order by version_no desc limit 1;
    if old_review.id is not null and coalesce(length(btrim(p_payload->>'changeReason')),0) not between 3 and 1000 then raise exception 'written_review_invalid';end if;
    insert into public.written_reviews(submission_id,version_no,decision,criterion_scores,feedback,assessor_id,teacher_assignment_id,supersedes_review_id,change_reason)
     values(w.current_submission_id,coalesce(old_review.version_no,0)+1,decision,case when decision='assessed' then scores else null end,btrim(p_payload->>'feedback'),p_actor_id,assignment,old_review.id,case when old_review.id is not null then btrim(p_payload->>'changeReason') end) returning * into cr;
    update public.written_work set state=case when decision='assessed' then 'reviewed' else 'changes_requested' end,revision=revision+1,updated_at=clock_timestamp() where id=w.id returning * into w;
   end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'version',s.version_no,'text',s.response_text,'wordCount',s.word_count,'submittedAt',s.submitted_at,
   'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'version',r.version_no,'decision',r.decision,'scores',r.criterion_scores,'feedback',r.feedback,'createdAt',r.created_at,'changeReason',r.change_reason,'supersedesReviewId',r.supersedes_review_id) order by r.version_no) from public.written_reviews r where r.submission_id=s.id),'[]')) order by s.version_no),'[]') into histories
   from public.written_submissions s where s.work_id=w.id;
  result:=jsonb_build_object('version','written-work-v1','task',jsonb_build_object('id',task.id,'version',task.version_no,'definition',task.definition,'available',task.status='approved'),
   'work',case when w.id is null then null else jsonb_build_object('id',w.id,'state',w.state,'revision',w.revision,'currentSubmissionId',w.current_submission_id,'updatedAt',w.updated_at) end,
   'submissions',histories,'readOnly',case when teacher then (ctx->>'readOnly')::boolean else task.status<>'approved' end);
  if teacher then result:=result||jsonb_build_object('studentName',(select coalesce(display_name,'Աշակերտ') from public.profiles where id=w.student_id));end if;
  if not teacher then result:=result||jsonb_build_object('draftText',coalesce(w.draft_text,''),'baselineCompleted',private.scoped_chapter_baseline(p_actor_id,rel,unt,enrollment) is not null);end if;
 end if;
 -- Lock waits cannot extend expired authority. Revalidate before returning any evidence.
 if teacher then perform private.lock_written_teacher_context(p_actor_id,p_auth_session_id,assignment,rel,unt,mutating);
 else perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,enrollment,rel,unt);end if;
 return result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'written_request_invalid';
end;
$function$;

CREATE OR REPLACE FUNCTION private.service_teacher_feedback(p_actor uuid, p_auth uuid, p_action text, p_context jsonb DEFAULT '{}'::jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare ctx jsonb; result jsonb; written jsonb; w public.written_work%rowtype; d private.teacher_feedback_drafts%rowtype;
 sn private.teacher_feedback_snippets%rowtype; receipt private.teacher_feedback_receipts%rowtype;
 assignment uuid:=(p_context->>'assignmentId')::uuid; rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
 work uuid:=(p_payload->>'workId')::uuid; req uuid; expected integer; version_n integer; info jsonb; definition jsonb; c jsonb;
 is_archived boolean; skip_n integer; request_data jsonb; review uuid; cw_student uuid;
begin
 if p_actor is null or p_auth is null or jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or p_action not in ('open','save_draft','publish','snippets','save_snippet') then raise exception 'feedback_request_invalid';end if;
 if p_action in ('snippets','save_snippet') then
  if p_context<>'{}' then raise exception 'feedback_request_invalid';end if;
  perform private.lock_feedback_actor(p_actor,p_auth);
  if p_action='snippets' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('archived','offset')) then raise exception 'feedback_request_invalid';end if;
   is_archived:=coalesce((p_payload->>'archived')::boolean,false);skip_n:=coalesce((p_payload->>'offset')::integer,0);
   if skip_n not between 0 and 100000 then raise exception 'feedback_request_invalid';end if;
   select jsonb_build_object('snippets',coalesce(jsonb_agg(to_jsonb(q)-'teacher_id' order by updated_at desc,id),'[]'),'hasMore',count(*)>20)
   into result from(select * from private.teacher_feedback_snippets where teacher_id=p_actor and archived=is_archived order by updated_at desc,id offset skip_n limit 21) q;
   result:=jsonb_set(result,'{snippets}',coalesce((select jsonb_agg(v) from(select v from jsonb_array_elements(result->'snippets') v limit 20) z),'[]'));
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','expectedRevision','title','body','archived'))
   or jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or (p_payload->>'expectedRevision')!~'^[0-9]+$'
   or (p_payload->>'expectedRevision')::numeric>2147483646 or jsonb_typeof(p_payload->'title') is distinct from 'string'
   or length(btrim(p_payload->>'title')) not between 1 and 80 or jsonb_typeof(p_payload->'body') is distinct from 'string'
   or length(btrim(p_payload->>'body')) not between 1 and 2000 or jsonb_typeof(p_payload->'archived') is distinct from 'boolean' then raise exception 'feedback_request_invalid';end if;
   req:=(p_payload->>'id')::uuid;expected:=(p_payload->>'expectedRevision')::integer;if req is null then raise exception 'feedback_request_invalid';end if;
   perform pg_advisory_xact_lock(hashtextextended('feedback-snippets:'||p_actor::text,0));
   select * into sn from private.teacher_feedback_snippets where id=req for update;
   if found and sn.teacher_id<>p_actor then raise exception 'feedback_context_unavailable';end if;
   if sn.id is not null and sn.revision=expected+1 and sn.title=btrim(p_payload->>'title') and sn.body=btrim(p_payload->>'body') and sn.archived=(p_payload->>'archived')::boolean then
    result:=jsonb_build_object('snippet',to_jsonb(sn)-'teacher_id');
   else
    if coalesce(sn.revision,0)<>expected then raise exception 'feedback_conflict';end if;
    if not (p_payload->>'archived')::boolean and (sn.id is null or sn.archived)
    and (select count(*) from private.teacher_feedback_snippets where teacher_id=p_actor and not archived)>=50 then raise exception 'feedback_snippet_limit';end if;
    insert into private.teacher_feedback_snippets(id,teacher_id,title,body,archived,revision) values(req,p_actor,btrim(p_payload->>'title'),btrim(p_payload->>'body'),(p_payload->>'archived')::boolean,1)
    on conflict(id) do update set title=excluded.title,body=excluded.body,archived=excluded.archived,revision=private.teacher_feedback_snippets.revision+1,updated_at=clock_timestamp() returning * into sn;
    result:=jsonb_build_object('snippet',to_jsonb(sn)-'teacher_id');
   end if;
  end if;
  perform private.lock_feedback_actor(p_actor,p_auth);
 else
  if assignment is null or rel is null or unt is null or work is null or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('assignmentId','curriculumReleaseId','unitId')) then raise exception 'feedback_request_invalid';end if;
  ctx:=private.lock_written_teacher_context(p_actor,p_auth,assignment,rel,unt,p_action<>'open');
  -- The feedback workflow locks work before calling the private writer, so
  -- its mutating actions must obtain the same fence at this outer boundary.
  if p_action<>'open' then
   select student_id into cw_student from public.written_work
    where id=work and school_id=(ctx->>'schoolId')::uuid
      and academic_year_id=(ctx->>'academicYearId')::uuid and class_id=(ctx->>'classId')::uuid
      and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt
      and current_submission_id is not null;
   if not found then raise exception 'feedback_context_unavailable'; end if;
   perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||cw_student::text,0));
  end if;
  select * into w from public.written_work where id=work and school_id=(ctx->>'schoolId')::uuid and academic_year_id=(ctx->>'academicYearId')::uuid
   and class_id=(ctx->>'classId')::uuid and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt for update;
  if not found or w.current_submission_id is null then raise exception 'feedback_context_unavailable';end if;
  select * into d from private.teacher_feedback_drafts where teacher_id=p_actor and work_id=w.id for update;
  if p_action='open' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'workId') then raise exception 'feedback_request_invalid';end if;
   written:=private.service_written_work(p_actor,p_auth,'inspect',p_context,p_payload);
   select coalesce(jsonb_agg(to_jsonb(q)-'teacher_id' order by updated_at desc,id),'[]') into info from(select * from private.teacher_feedback_snippets where teacher_id=p_actor and not archived order by updated_at desc,id limit 20) q;
   result:=jsonb_build_object('writtenWork',written,'draft',case when d.work_id is null then null else to_jsonb(d)-array['teacher_id','work_id'] end,'snippets',info,'snippetsHasMore',(select count(*)>20 from private.teacher_feedback_snippets where teacher_id=p_actor and not archived));
  else
   if jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or (p_payload->>'expectedRevision')!~'^[0-9]+$'
   or jsonb_typeof(p_payload->'draftRevision') is distinct from 'number' or (p_payload->>'draftRevision')!~'^[0-9]+$'
   or (p_payload->>'expectedRevision')::numeric>2147483646 or (p_payload->>'draftRevision')::numeric>2147483646 then raise exception 'feedback_request_invalid';end if;
   expected:=(p_payload->>'expectedRevision')::integer;version_n:=(p_payload->>'draftRevision')::integer;
   if p_action='publish' then
    if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('workId','expectedRevision','draftRevision','decision','requestId'))
    or coalesce(p_payload->>'decision','') not in ('assessed','return') then raise exception 'feedback_request_invalid';end if;
    req:=(p_payload->>'requestId')::uuid;if req is null then raise exception 'feedback_request_invalid';end if;
    perform pg_advisory_xact_lock(hashtextextended('feedback-publish:'||p_actor::text||':'||req::text,0));
    request_data:=jsonb_build_object('context',p_context,'payload',p_payload-'requestId');
    select * into receipt from private.teacher_feedback_receipts where teacher_id=p_actor and request_id=req;
    if found then
     if receipt.work_id<>w.id or receipt.request_data<>request_data then raise exception 'feedback_conflict';end if;
     written:=private.service_written_work(p_actor,p_auth,'inspect',p_context,jsonb_build_object('workId',work));
     result:=jsonb_build_object('writtenWork',written,'receipt',jsonb_build_object('requestId',req,'reviewId',receipt.review_id,'replayed',true));
    end if;
   end if;
   if p_action='save_draft' and result is null and w.revision=expected and d.work_revision=w.revision and d.submission_id=w.current_submission_id and d.revision=version_n+1 and d.data=p_payload->'data' and not exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('workId','expectedRevision','draftRevision','data')) then result:=jsonb_build_object('draft',to_jsonb(d)-array['teacher_id','work_id']);end if;
   if result is null then
    if w.revision<>expected or w.state not in ('submitted','reviewed') or coalesce(d.revision,0)<>version_n or (d.work_id is not null and (d.work_revision<>w.revision or d.submission_id<>w.current_submission_id)) then raise exception 'feedback_conflict';end if;
    if p_action='save_draft' then
     if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('workId','expectedRevision','draftRevision','data')) then raise exception 'feedback_request_invalid';end if;
     info:=p_payload->'data';
     if jsonb_typeof(info) is distinct from 'object' or exists(select 1 from jsonb_object_keys(info) k where k not in ('scores','feedback','changeReason'))
     or jsonb_typeof(info->'scores') is distinct from 'object' or jsonb_typeof(info->'feedback') is distinct from 'string' or length(info->>'feedback')>4000
     or jsonb_typeof(info->'changeReason') is distinct from 'string' or length(info->>'changeReason')>1000 then raise exception 'feedback_request_invalid';end if;
     select definition into definition from public.written_task_versions where id=w.task_version_id;
     if exists(select 1 from jsonb_object_keys(info->'scores') k where not exists(select 1 from jsonb_array_elements(definition->'criteria') c where c->>'key'=k)) then raise exception 'feedback_request_invalid';end if;
     for c in select value from jsonb_array_elements(definition->'criteria') loop
      if info->'scores' ? (c->>'key') and info->'scores'->(c->>'key')<>'null'::jsonb and
       (jsonb_typeof(info->'scores'->(c->>'key'))<>'number' or coalesce(info->'scores'->>(c->>'key'),'')!~'^[0-9]+$' or (info->'scores'->>(c->>'key'))::numeric>=jsonb_array_length(c->'descriptors')) then raise exception 'feedback_request_invalid';end if;
     end loop;
     insert into private.teacher_feedback_drafts(teacher_id,work_id,submission_id,work_revision,revision,data) values(p_actor,w.id,w.current_submission_id,w.revision,1,info)
     on conflict(teacher_id,work_id) do update set revision=private.teacher_feedback_drafts.revision+1,data=excluded.data,updated_at=clock_timestamp() returning * into d;
     result:=jsonb_build_object('draft',to_jsonb(d)-array['teacher_id','work_id']);
    else
     if d.work_id is null then raise exception 'feedback_conflict';end if;
     written:=private.service_written_work(p_actor,p_auth,'review',p_context,jsonb_build_object('workId',work,'expectedRevision',expected,'decision',p_payload->>'decision',
      'scores',case when p_payload->>'decision'='assessed' then d.data->'scores' else 'null'::jsonb end,'feedback',d.data->>'feedback','changeReason',d.data->>'changeReason'));
     review:=((written->'submissions'->-1)->'reviews'->-1->>'id')::uuid;
     insert into private.teacher_feedback_receipts(teacher_id,request_id,work_id,review_id,request_data) values(p_actor,req,work,review,request_data);
     result:=jsonb_build_object('writtenWork',written,'receipt',jsonb_build_object('requestId',req,'reviewId',review,'replayed',false));
    end if;
   end if;
  end if;
  perform private.lock_written_teacher_context(p_actor,p_auth,assignment,rel,unt,p_action<>'open');
 end if;
 return result||jsonb_build_object('version','teacher-feedback-v1');
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'feedback_request_invalid';
end;$function$;

CREATE OR REPLACE FUNCTION public.service_baseline_compatibility(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE v private.baseline_compatibility_versions%rowtype; m private.baseline_compatibility_mappings%rowtype;
 s public.learning_sessions%rowtype; e public.institutional_class_enrollments%rowtype;
 source uuid; target uuid; unt uuid; student uuid; enrollment uuid; identifier uuid; reason text; event_name text;
 source_hash text; target_hash text; v_definition jsonb; new_id uuid; source_programme uuid;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('preview','create','qualify','accept','revoke_version','grant','revoke_mapping')
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16000
 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 PERFORM private.require_curriculum_governance_transaction();
 IF p_action IN ('preview','create') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('sourceReleaseId','targetReleaseId','unitId','sourceFingerprint','targetFingerprint','definition','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   source:=(p_payload->>'sourceReleaseId')::uuid; target:=(p_payload->>'targetReleaseId')::uuid; unt:=(p_payload->>'unitId')::uuid;
   IF source IS NULL OR target IS NULL OR unt IS NULL OR source=target THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   PERFORM 1 FROM public.curriculum_releases WHERE id IN (source,target) ORDER BY id FOR SHARE;
   source_hash:=private.baseline_compatibility_fingerprint(source,unt); target_hash:=private.baseline_compatibility_fingerprint(target,unt);
   IF p_action='preview' THEN
     PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
     RETURN jsonb_build_object('sourceFingerprint',source_hash,'targetFingerprint',target_hash,
     'purpose','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false); END IF;
   IF p_payload->>'sourceFingerprint' IS DISTINCT FROM source_hash OR p_payload->>'targetFingerprint' IS DISTINCT FROM target_hash
     THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason';v_definition:=p_payload->'definition';
   IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 OR jsonb_typeof(v_definition) IS DISTINCT FROM 'object'
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('baseline-compatibility:'||source::text||':'||target::text||':'||unt::text,0));
   INSERT INTO private.baseline_compatibility_versions(source_release_id,target_release_id,unit_id,version_no,
     source_fingerprint,target_fingerprint,definition,fingerprint,created_by)
   SELECT source,target,unt,coalesce(max(version_no),0)+1,source_hash,target_hash,v_definition,
     encode(sha256(convert_to(jsonb_build_array('baseline-compatibility-v1',source,target,unt,source_hash,target_hash,v_definition)::text,'UTF8')),'hex'),p_actor_id
   FROM private.baseline_compatibility_versions WHERE source_release_id=source AND target_release_id=target AND unit_id=unt RETURNING * INTO v;
   PERFORM private.validate_baseline_compatibility(v.id);event_name:='created';
 ELSIF p_action IN ('qualify','accept','revoke_version') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','reason','decisionReference'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=(p_payload->>'versionId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason'; IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_version' THEN
     IF v.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_versions SET status='revoked' WHERE id=v.id RETURNING * INTO v;event_name:='version_revoked';
   ELSE
     IF v.status='revoked' THEN RAISE EXCEPTION 'baseline_compatibility_revoked'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     IF p_action='qualify' THEN
       IF v.status IN ('qualified','accepted') THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       UPDATE private.baseline_compatibility_versions SET status='qualified',qualification=jsonb_build_object('passed',true,
         'version','baseline-compatibility-technical-v1','fingerprint',v.fingerprint,'checkedAt',clock_timestamp(),
         'semanticApproval',false,'carriesMastery',false) WHERE id=v.id RETURNING * INTO v;event_name:='qualified';
     ELSE
       IF v.status='accepted' THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       IF v.status<>'qualified' OR v.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
         OR v.qualification->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_qualification_required'; END IF;
       IF length(btrim(coalesce(p_payload->>'decisionReference',''))) NOT BETWEEN 1 AND 2000
         THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
       UPDATE private.baseline_compatibility_versions SET status='accepted',decision_reference=p_payload->>'decisionReference',
         accepted_by=p_actor_id,accepted_at=clock_timestamp() WHERE id=v.id RETURNING * INTO v;event_name:='accepted';
     END IF;
   END IF;
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','studentId','enrollmentId','sourceSessionId','mappingId','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   reason:=p_payload->>'reason';IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=(p_payload->>'mappingId')::uuid;
     IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
     student:=m.student_id;enrollment:=m.enrollment_id;identifier:=m.version_id;
   ELSE
     student:=(p_payload->>'studentId')::uuid;enrollment:=(p_payload->>'enrollmentId')::uuid;identifier:=(p_payload->>'versionId')::uuid;
     IF student IS NULL OR enrollment IS NULL OR identifier IS NULL THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||student::text,0));
   SELECT * INTO e FROM public.institutional_class_enrollments WHERE id=enrollment AND student_id=student FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=identifier FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-diagnostic:'||student::text||':'||e.subject_program_id::text||':'||v.unit_id::text,0));
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=m.id FOR UPDATE;
     IF m.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_mappings SET status='revoked' WHERE id=m.id RETURNING * INTO m;event_name:='mapping_revoked';
   ELSE
     IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
     IF v.status<>'accepted' THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     SELECT * INTO s FROM public.learning_sessions WHERE id=(p_payload->>'sourceSessionId')::uuid FOR SHARE;
     SELECT subject_program_id INTO source_programme FROM public.curriculum_releases WHERE id=v.source_release_id;
     IF s.id IS NULL OR s.student_id<>student OR s.curriculum_release_id<>v.source_release_id OR s.mode<>'diagnostic'
       OR s.status<>'completed' OR s.assessment_policy_binding_id IS NULL OR s.institutional_class_enrollment_id IS DISTINCT FROM e.id
       OR s.school_id IS DISTINCT FROM e.school_id OR s.governed_unit_id IS DISTINCT FROM v.unit_id
       OR s.subject_program_id IS DISTINCT FROM source_programme OR e.subject_program_id<>source_programme OR e.status<>'active'
       OR NOT (v.definition->'sourceBlueprintIds' ? s.assessment_blueprint_id::text)
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(v.definition->'skillMappings') entry
         WHERE NOT EXISTS(SELECT 1 FROM public.learning_session_items si WHERE si.session_id=s.id AND si.skill_id=(entry->>'sourceSkillId')::uuid)
           OR NOT EXISTS(SELECT 1 FROM public.assessment_policy_bindings b WHERE b.id=s.assessment_policy_binding_id
             AND b.skill_scope_snapshot ? (entry->>'sourceSkillId')))
       OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=student AND role::text='student' AND account_status='active')
       OR NOT EXISTS(SELECT 1 FROM private.active_curriculum_release_units a WHERE a.unit_id=v.unit_id AND a.curriculum_release_id=v.target_release_id)
       OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases WHERE id=v.target_release_id AND status IN ('pilot','production'))
     THEN RAISE EXCEPTION 'baseline_compatibility_source_unavailable'; END IF;
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE student_id=student AND enrollment_id=e.id
       AND target_release_id=v.target_release_id AND unit_id=v.unit_id AND status='active' FOR UPDATE;
     IF FOUND THEN
       IF m.version_id=v.id AND m.source_session_id=s.id AND m.source_evidence_fingerprint=private.baseline_source_evidence_fingerprint(s.id) THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
       RAISE EXCEPTION 'baseline_compatibility_already_mapped';
     END IF;
     IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE student_id=student AND subject_program_id=e.subject_program_id
       AND governed_unit_id=v.unit_id AND status='active') THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
     -- After the unchanged exact-mapping idempotency path. A hold is only
     -- an observation and never waives this initial-transition barrier.
     IF private.curriculum_work_blocks_transition(student,e.subject_program_id,v.unit_id)
       THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
     IF private.scoped_chapter_baseline(student,v.target_release_id,v.unit_id) IS NOT NULL
       THEN RAISE EXCEPTION 'baseline_compatibility_native_baseline_exists'; END IF;
     INSERT INTO private.baseline_compatibility_mappings(version_id,student_id,school_id,enrollment_id,source_session_id,
       source_evidence_fingerprint,target_release_id,unit_id,created_by)
       VALUES(v.id,student,e.school_id,e.id,s.id,private.baseline_source_evidence_fingerprint(s.id),v.target_release_id,v.unit_id,p_actor_id) RETURNING * INTO m;
     event_name:='granted';
   END IF;
 END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 INSERT INTO private.baseline_compatibility_events(version_id,mapping_id,event,actor_id,actor_session_id,actor_aal,reason)
   VALUES(v.id,m.id,event_name,p_actor_id,p_auth_session_id,p_aal,reason);
 RETURN jsonb_build_object('version',to_jsonb(v),'mapping',case when m.id IS NULL THEN NULL ELSE to_jsonb(m) END,
   'scope','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR no_data_found OR invalid_parameter_value OR datatype_mismatch THEN
 RAISE EXCEPTION 'baseline_compatibility_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION private.erase_student_data_legacy(p_student_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 v_request_id uuid; req public.account_deletion_requests%rowtype;
 job public.teacher_task_erasure_jobs%rowtype; person public.profiles%rowtype;
 inv jsonb; fk record; has_rows boolean; key text;
 cycle_pass bigint:=0; cycle_limit bigint; removed bigint; step bigint;
 academic_membership uuid;
 enrollment_ids uuid[]; membership_ids uuid[]; invitation_ids uuid[]; join_code_ids uuid[];
 session_ids uuid[]; item_ids uuid[]; attempt_ids uuid[]; state_ids uuid[];
 candidate_audit_ids bigint[]; audit_event_ids bigint[]; mixed_audit boolean; staff_audit boolean;
 allowed_profile_refs text[]:=ARRAY[
   'private.baseline_compatibility_mappings.student_id',
   'private.curriculum_work_holds.student_id',
   'private.client_failure_events.actor_id',
   'private.learning_answer_receipts.student_id',
   'private.learning_session_item_option_orders.student_id',
   'public.account_deletion_requests.requester_user_id','public.account_deletion_requests.resolved_by','public.account_deletion_requests.user_id',
   'public.attempts.student_id','public.chapter_mastery_states.student_id','public.class_memberships.student_id',
   'public.institutional_class_enrollments.student_id','public.institutional_invitations.recipient_user_id',
   'public.institutional_join_codes.used_by','public.institutional_memberships.person_id',
   'public.learning_assessed_audio.student_id','public.learning_audio_deliveries.student_id',
   'public.learning_response_drafts.student_id','public.learning_sessions.student_id','public.learning_source_family_exposures.student_id',
   'public.pilot_participants.student_id','public.privacy_preferences.user_id','public.recommendation_events.student_id',
   'public.remediation_events.student_id','public.resource_assignment_recipients.student_id',
   'public.security_audit_log.actor_user_id','public.security_audit_log.target_user_id',
   'public.student_account_acceptances.student_id','public.student_item_exposure_events.student_id',
   'public.student_skill_mastery.student_id','public.student_skill_mastery_by_release.student_id',
   'public.supplementary_resource_events.actor_id','public.resource_assignment_events.actor_id',
   'public.writing_assignment_events.actor_id','public.unit_material_events.actor_id',
   'public.writing_assignment_recipients.student_id','public.written_work.student_id'
 ];
BEGIN
 IF p_student_id IS NULL THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 -- The public wrapper already takes request -> job locks. Match that order
 -- even if this owner-only private function is invoked independently.
 IF (SELECT count(*) FROM public.teacher_task_erasure_jobs WHERE target_id=p_student_id)<>1
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 SELECT j.request_id INTO v_request_id FROM public.teacher_task_erasure_jobs j WHERE j.target_id=p_student_id;
 SELECT * INTO req FROM public.account_deletion_requests r WHERE r.id=v_request_id FOR UPDATE;
 SELECT * INTO job FROM public.teacher_task_erasure_jobs j WHERE j.request_id=v_request_id AND j.target_id=p_student_id FOR UPDATE;
 IF req.id IS NULL OR job.request_id IS NULL OR req.status<>'processing'
   OR req.auth_user_id IS DISTINCT FROM p_student_id OR req.user_id IS DISTINCT FROM p_student_id
   OR req.execution_started_at IS NULL OR job.phase<>'data_erased'
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 -- Same learner lock as governed start/recognition. Take it before the profile
 -- lock; ban + prior purge have already fenced new authenticated work.
 PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 PERFORM 1 FROM auth.users WHERE id=p_student_id AND banned_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'task_privacy_ban_required'; END IF;
 SELECT * INTO person FROM public.profiles WHERE id=p_student_id FOR UPDATE;
 IF NOT FOUND OR person.role::text<>'student' OR person.account_status<>'deletion_pending'
 THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 IF EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE request_id=req.id AND deleted_at IS NULL)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE owner_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_files_pending'; END IF;
 -- A supposedly purged job cannot authorize removal of teacher-task records
 -- through a different cascade; the established purge must dispose of them.
 IF EXISTS(SELECT 1 FROM public.teacher_task_student_work WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_submissions WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_response_files WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_delivery_recipients WHERE student_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;

 -- Current student role does not authorize erasing earlier staff authorship,
 -- review authority, schools, classes, sources, tasks or other learners' data.
 -- Inspect all profile FKs, including future ones: an unreviewed reference fails
 -- closed. Receipt/audit SET NULL edges below keep their existing FK behavior.
 FOR fk IN
   SELECT n.nspname AS schema_name,c.relname AS table_name,a.attname AS column_name,
          array_length(k.conkey,1) AS key_count
   FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
   JOIN pg_namespace n ON n.oid=c.relnamespace
   JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.conkey[1]
   WHERE k.contype='f' AND k.confrelid='public.profiles'::regclass
   ORDER BY n.nspname,c.relname,a.attname
 LOOP
   IF fk.key_count<>1 THEN RAISE EXCEPTION 'student_erasure_unhandled_reference'; END IF;
   key:=fk.schema_name||'.'||fk.table_name||'.'||fk.column_name;
   IF NOT (key=ANY(allowed_profile_refs)) THEN
     EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I=$1)',fk.schema_name,fk.table_name,fk.column_name)
       INTO has_rows USING p_student_id;
     IF has_rows THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;
   END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.institutional_memberships WHERE person_id=p_student_id AND role<>'student')
   OR EXISTS(SELECT 1 FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role<>'student')
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_versions WHERE created_by=p_student_id OR accepted_by=p_student_id)
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.misconception_review_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_authoring_versions WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_versions WHERE actor_id=p_student_id)
 THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Fence normal academic status/revocation APIs before capturing learner row
 -- identities or their audit events. Match membership offboarding's existing
 -- advisory -> membership -> child enrollment order; a waiting eraser then
 -- captures the committed late audit row instead of leaving a UUID snapshot.
 FOR academic_membership IN SELECT id FROM public.institutional_memberships
   WHERE person_id=p_student_id ORDER BY id
 LOOP
   PERFORM private.lock_teacher_offboarding_14b(academic_membership);
   PERFORM 1 FROM public.institutional_memberships
     WHERE id=academic_membership AND person_id=p_student_id FOR UPDATE;
 END LOOP;
 PERFORM 1 FROM public.institutional_class_enrollments
   WHERE student_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_invitations
   WHERE recipient_user_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_join_codes
   WHERE used_by=p_student_id AND used_at IS NOT NULL ORDER BY id FOR UPDATE;

 SELECT coalesce(array_agg(id),'{}') INTO enrollment_ids FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO membership_ids FROM public.institutional_memberships WHERE person_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO invitation_ids FROM public.institutional_invitations WHERE recipient_user_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO join_code_ids FROM public.institutional_join_codes WHERE used_by=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO session_ids FROM public.learning_sessions WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO item_ids FROM public.learning_session_items WHERE session_id=ANY(session_ids);
 SELECT coalesce(array_agg(id),'{}') INTO attempt_ids FROM public.attempts WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO state_ids FROM public.chapter_mastery_states WHERE student_id=p_student_id;

 -- Reject corrupt cross-learner edges before a parent cascade could erase a
 -- foreign child's data. Null legacy session/item references are permitted.
 IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE institutional_class_enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE student_membership_id=ANY(membership_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE invitation_id=ANY(invitation_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.written_work WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.attempts a WHERE
     (a.student_id=p_student_id AND ((a.learning_session_id IS NOT NULL AND NOT a.learning_session_id=ANY(session_ids))
        OR (a.learning_session_item_id IS NOT NULL AND NOT a.learning_session_item_id=ANY(item_ids))))
     OR (a.student_id<>p_student_id AND (a.learning_session_id=ANY(session_ids) OR a.learning_session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.remediation_events r WHERE
     (r.student_id=p_student_id AND ((r.session_id IS NOT NULL AND NOT r.session_id=ANY(session_ids))
       OR (r.session_item_id IS NOT NULL AND NOT r.session_item_id=ANY(item_ids))))
     OR (r.student_id<>p_student_id AND (r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.learning_assessed_audio a WHERE
     (a.student_id=p_student_id OR a.session_id=ANY(session_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_audio_deliveries a WHERE
     (a.student_id=p_student_id OR a.session_item_id=ANY(item_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_response_drafts d WHERE
     (d.student_id=p_student_id OR d.session_item_id=ANY(item_ids))
     AND (d.student_id<>p_student_id OR NOT d.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures e WHERE
     (e.student_id=p_student_id OR e.session_item_id=ANY(item_ids))
     AND (e.student_id<>p_student_id OR NOT e.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events e WHERE
     (e.student_id=p_student_id AND ((e.session_id IS NOT NULL AND NOT e.session_id=ANY(session_ids))
       OR (e.session_item_id IS NOT NULL AND NOT e.session_item_id=ANY(item_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.session_id=ANY(session_ids) OR e.session_item_id=ANY(item_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM public.recommendation_events e WHERE
     (e.student_id=p_student_id AND ((e.learning_session_id IS NOT NULL AND NOT e.learning_session_id=ANY(session_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.learning_session_id=ANY(session_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM private.learning_session_item_option_orders o WHERE
     (o.student_id=p_student_id OR o.session_id=ANY(session_ids) OR o.session_item_id=ANY(item_ids))
     AND (o.student_id<>p_student_id OR NOT o.session_id=ANY(session_ids) OR NOT o.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM private.learning_answer_receipts r WHERE
     (r.student_id=p_student_id OR r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids) OR r.attempt_id=ANY(attempt_ids))
     AND (r.student_id<>p_student_id OR NOT r.session_id=ANY(session_ids)
          OR NOT r.session_item_id=ANY(item_ids) OR NOT r.attempt_id=ANY(attempt_ids)))
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m WHERE
     (m.student_id=p_student_id OR m.enrollment_id=ANY(enrollment_ids) OR m.source_session_id=ANY(session_ids))
     AND (m.student_id<>p_student_id OR NOT m.enrollment_id=ANY(enrollment_ids) OR NOT m.source_session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.learning_sessions s ON s.id=a.learning_session_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions r JOIN public.learning_sessions s ON s.id=r.learning_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.mastery_check_attempts a ON a.id=r.originating_mastery_attempt_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR a.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>a.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.chapter_review_sessions s ON s.id=r.qualifying_review_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions s JOIN public.chapter_review_requirements r ON r.id=s.review_requirement_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.chapter_review_sessions s ON s.id=a.preceding_required_review_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND a.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_item_exposures e JOIN public.chapter_review_sessions r ON r.id=e.chapter_review_session_id
       JOIN public.chapter_review_cycles c ON c.id=e.review_cycle_id
       JOIN public.learning_session_items i ON i.id=e.learning_session_item_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR c.chapter_mastery_state_id=ANY(state_ids) OR i.session_id=ANY(session_ids))
       AND (r.chapter_mastery_state_id<>c.chapter_mastery_state_id OR NOT r.chapter_mastery_state_id=ANY(state_ids) OR NOT i.session_id=ANY(session_ids)))
 THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 -- Academic audit has no FK and may outlive a deleted institutional row. Use
 -- only its exact table-specific, top-level learner identity, never recursive
 -- JSON/string matching. Lock this bounded candidate set before classifying it.
 SELECT coalesce(array_agg(q.id),'{}'::bigint[]) INTO candidate_audit_ids FROM (
   SELECT e.id FROM public.academic_identity_events e
   WHERE e.actor_id=p_student_id
     OR (e.table_name='profiles' AND e.row_id=p_student_id)
     OR (e.table_name='institutional_class_enrollments' AND e.row_id=ANY(enrollment_ids))
     OR (e.table_name='institutional_memberships' AND e.row_id=ANY(membership_ids))
     OR (e.table_name='institutional_invitations' AND e.row_id=ANY(invitation_ids))
     OR (e.table_name='institutional_join_codes' AND e.row_id=ANY(join_code_ids))
     OR e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
     OR e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
   ORDER BY e.id FOR UPDATE
 ) q;
 WITH identities AS (
   SELECT e.id,e.actor_id,
     CASE e.table_name
       WHEN 'institutional_memberships' THEN
         (e.old_value->>'role' IS NOT NULL AND e.old_value->>'role'<>'student')
         OR (e.new_value->>'role' IS NOT NULL AND e.new_value->>'role'<>'student')
       WHEN 'institutional_invitations' THEN
         (e.old_value->>'invited_role' IS NOT NULL AND e.old_value->>'invited_role'<>'student')
         OR (e.new_value->>'invited_role' IS NOT NULL AND e.new_value->>'invited_role'<>'student')
       ELSE false END AS staff_role,
     CASE e.table_name
       WHEN 'profiles' THEN e.row_id=p_student_id
       WHEN 'institutional_class_enrollments' THEN e.row_id=ANY(enrollment_ids)
       WHEN 'institutional_memberships' THEN e.row_id=ANY(membership_ids)
       WHEN 'institutional_invitations' THEN e.row_id=ANY(invitation_ids)
       WHEN 'institutional_join_codes' THEN e.row_id=ANY(join_code_ids)
       ELSE false END AS captured,
     e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS old_learner,
     e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS new_learner
   FROM public.academic_identity_events e WHERE e.id=ANY(candidate_audit_ids)
 ), classified AS (
   SELECT *,coalesce(captured OR old_learner=p_student_id::text OR new_learner=p_student_id::text,false) AS targeted
   FROM identities
 )
 SELECT coalesce(array_agg(id ORDER BY id) FILTER(WHERE targeted),'{}'::bigint[]),
   coalesce(bool_or(targeted AND ((old_learner IS NOT NULL AND old_learner<>p_student_id::text)
     OR (new_learner IS NOT NULL AND new_learner<>p_student_id::text))),false),
   coalesce(bool_or((actor_id=p_student_id AND NOT targeted) OR (targeted AND staff_role)),false)
 INTO audit_event_ids,mixed_audit,staff_audit FROM classified;
 -- A reassigned live row or historical transition contains another person's
 -- history. Stop before any destructive statement; do not erase the other side.
 IF mixed_audit THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 IF staff_audit THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Only aggregate counts enter the retained privacy receipt: no UUIDs,
 -- original result snapshots, free text, mapping definitions or student name.
 inv:=jsonb_build_object(
   'attempts',cardinality(attempt_ids),'sessions',cardinality(session_ids),
   'mastery_rows',(SELECT count(*) FROM public.student_skill_mastery WHERE student_id=p_student_id),
   'release_mastery_rows',(SELECT count(*) FROM public.student_skill_mastery_by_release WHERE student_id=p_student_id),
   'class_memberships',(SELECT count(*) FROM public.class_memberships WHERE student_id=p_student_id),
   'remediation_events',(SELECT count(*) FROM public.remediation_events WHERE student_id=p_student_id),
   'institutional_enrollments',cardinality(enrollment_ids),'institutional_memberships',cardinality(membership_ids),
   'institutional_invitations',cardinality(invitation_ids),
   'account_acceptances',(SELECT count(*) FROM public.student_account_acceptances WHERE student_id=p_student_id),
   'consumed_join_codes',(SELECT count(*) FROM public.institutional_join_codes WHERE used_by=p_student_id),
   'written_work',(SELECT count(*) FROM public.written_work WHERE student_id=p_student_id),
   'mastery_states',cardinality(state_ids),
   'pilot_participants',(SELECT count(*) FROM public.pilot_participants WHERE student_id=p_student_id),
   'recommendation_events',(SELECT count(*) FROM public.recommendation_events WHERE student_id=p_student_id),
   'academic_identity_events',cardinality(audit_event_ids),
   'curriculum_work_holds',(SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=p_student_id),
   'compatibility_mappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_student_id),
   'compatibility_linked_events',(SELECT count(*) FROM private.baseline_compatibility_events e
      JOIN private.baseline_compatibility_mappings m ON m.id=e.mapping_id WHERE m.student_id=p_student_id));

 INSERT INTO private.student_erasure_scopes(transaction_id,backend_pid,student_id,request_id)
   VALUES(txid_current(),pg_backend_pid(),p_student_id,req.id);
 -- Requirements' CHECK needs a cancelled state when its qualifying pointer is
 -- cleared. This transient, target-only cancellation is never committed: all
 -- these rows are deleted below or the complete erasure statement rolls back.
 -- Required review sessions retain their original context/requirement pointer;
 -- each terminal review -> requirement -> mastery attempt is removed in order.
 -- Bound progress from this learner's actual locked graph, not a curriculum,
 -- model, attempt-count or unit-size assumption. Every productive pass deletes
 -- at least one node; one additional pass detects a fixed point. The learner
 -- advisory/profile locks already fence new work; row locks bind this bound to
 -- the node set used by this transaction.
 PERFORM 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 SELECT (SELECT count(*) FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids)) + 1
   INTO cycle_limit;
 DELETE FROM public.chapter_review_item_exposures WHERE chapter_review_session_id IN
   (SELECT id FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids));
 UPDATE public.chapter_review_requirements SET qualifying_review_session_id=NULL,
   status='cancelled',cancelled_at=coalesce(cancelled_at,clock_timestamp()) WHERE chapter_mastery_state_id=ANY(state_ids);
 LOOP
   cycle_pass:=cycle_pass+1;
   EXIT WHEN cycle_pass>cycle_limit;
   removed:=0;
   DELETE FROM public.chapter_review_sessions r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.mastery_check_attempts a WHERE a.preceding_required_review_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.chapter_review_requirements r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_sessions s WHERE s.review_requirement_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.mastery_check_attempts a WHERE a.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_requirements r WHERE r.originating_mastery_attempt_id=a.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   EXIT WHEN removed=0;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids))
 THEN RAISE EXCEPTION 'student_erasure_unhandled_cycle'; END IF;
 DELETE FROM public.chapter_review_cycles WHERE chapter_mastery_state_id=ANY(state_ids);
 DELETE FROM public.chapter_mastery_states WHERE student_id=p_student_id;
 DELETE FROM public.recommendation_events WHERE student_id=p_student_id;
 DELETE FROM public.pilot_participant_events WHERE pilot_participant_id IN
   (SELECT id FROM public.pilot_participants WHERE student_id=p_student_id);
 DELETE FROM public.pilot_participants WHERE student_id=p_student_id;
 -- Sessions precede enrollment removal. Their private receipts/options,
 -- presentations and compatibility mappings/linked events cascade normally.
 DELETE FROM public.learning_sessions WHERE student_id=p_student_id;
 DELETE FROM public.attempts WHERE student_id=p_student_id;
 DELETE FROM public.student_account_acceptances WHERE student_id=p_student_id;
 DELETE FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 DELETE FROM public.institutional_join_codes WHERE used_by=p_student_id AND used_at IS NOT NULL;
 DELETE FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role='student';
 DELETE FROM public.institutional_memberships WHERE person_id=p_student_id AND role='student';
 DELETE FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=p_student_id;
 -- Exact locked event IDs include exclusively-target historical snapshots;
 -- mixed/reassigned events already failed closed, and staff/shared audit stays.
 DELETE FROM public.academic_identity_events WHERE id=ANY(audit_event_ids);
 DELETE FROM public.profiles WHERE id=p_student_id;
 DELETE FROM private.student_erasure_scopes WHERE transaction_id=txid_current()
   AND backend_pid=pg_backend_pid() AND student_id=p_student_id;
 RETURN inv;
END;$function$;


-- exact source supabase/proposals/curriculum-transition/managed-auth-transition.sql sha256=b47d05be63271ebf542b94aa9ccab7eebc2d084748dbdbcd2c7a0ac4c3b654f3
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


-- exact source supabase/proposals/curriculum-transition/erasure.sql sha256=9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957
-- GENERATED LOCAL CANDIDATE ONLY; install after transition.sql.
-- Reproduce: python scripts/build-curriculum-transition-erasure.py --check
-- Source: supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- Adds the owned profile FK/count and preserves the staff-history offboarding gate.
-- Multi-learner operation headers are retained; owned participants cascade.

CREATE OR REPLACE FUNCTION private.erase_student_data_legacy(p_student_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 v_request_id uuid; req public.account_deletion_requests%rowtype;
 job public.teacher_task_erasure_jobs%rowtype; person public.profiles%rowtype;
 inv jsonb; fk record; has_rows boolean; key text;
 cycle_pass bigint:=0; cycle_limit bigint; removed bigint; step bigint;
 academic_membership uuid;
 enrollment_ids uuid[]; membership_ids uuid[]; invitation_ids uuid[]; join_code_ids uuid[];
 session_ids uuid[]; item_ids uuid[]; attempt_ids uuid[]; state_ids uuid[];
 candidate_audit_ids bigint[]; audit_event_ids bigint[]; mixed_audit boolean; staff_audit boolean;
 allowed_profile_refs text[]:=ARRAY[
   'private.baseline_compatibility_mappings.student_id',
   'private.curriculum_work_holds.student_id',
   'private.curriculum_transition_participants.student_id',
   'private.client_failure_events.actor_id',
   'private.learning_answer_receipts.student_id',
   'private.learning_session_item_option_orders.student_id',
   'public.account_deletion_requests.requester_user_id','public.account_deletion_requests.resolved_by','public.account_deletion_requests.user_id',
   'public.attempts.student_id','public.chapter_mastery_states.student_id','public.class_memberships.student_id',
   'public.institutional_class_enrollments.student_id','public.institutional_invitations.recipient_user_id',
   'public.institutional_join_codes.used_by','public.institutional_memberships.person_id',
   'public.learning_assessed_audio.student_id','public.learning_audio_deliveries.student_id',
   'public.learning_response_drafts.student_id','public.learning_sessions.student_id','public.learning_source_family_exposures.student_id',
   'public.pilot_participants.student_id','public.privacy_preferences.user_id','public.recommendation_events.student_id',
   'public.remediation_events.student_id','public.resource_assignment_recipients.student_id',
   'public.security_audit_log.actor_user_id','public.security_audit_log.target_user_id',
   'public.student_account_acceptances.student_id','public.student_item_exposure_events.student_id',
   'public.student_skill_mastery.student_id','public.student_skill_mastery_by_release.student_id',
   'public.supplementary_resource_events.actor_id','public.resource_assignment_events.actor_id',
   'public.writing_assignment_events.actor_id','public.unit_material_events.actor_id',
   'public.writing_assignment_recipients.student_id','public.written_work.student_id'
 ];
BEGIN
 IF p_student_id IS NULL THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 -- The public wrapper already takes request -> job locks. Match that order
 -- even if this owner-only private function is invoked independently.
 IF (SELECT count(*) FROM public.teacher_task_erasure_jobs WHERE target_id=p_student_id)<>1
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 SELECT j.request_id INTO v_request_id FROM public.teacher_task_erasure_jobs j WHERE j.target_id=p_student_id;
 SELECT * INTO req FROM public.account_deletion_requests r WHERE r.id=v_request_id FOR UPDATE;
 SELECT * INTO job FROM public.teacher_task_erasure_jobs j WHERE j.request_id=v_request_id AND j.target_id=p_student_id FOR UPDATE;
 IF req.id IS NULL OR job.request_id IS NULL OR req.status<>'processing'
   OR req.auth_user_id IS DISTINCT FROM p_student_id OR req.user_id IS DISTINCT FROM p_student_id
   OR req.execution_started_at IS NULL OR job.phase<>'data_erased'
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;
 -- Same learner lock as governed start/recognition. Take it before the profile
 -- lock; ban + prior purge have already fenced new authenticated work.
 PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 PERFORM 1 FROM auth.users WHERE id=p_student_id AND banned_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'task_privacy_ban_required'; END IF;
 SELECT * INTO person FROM public.profiles WHERE id=p_student_id FOR UPDATE;
 IF NOT FOUND OR person.role::text<>'student' OR person.account_status<>'deletion_pending'
 THEN RAISE EXCEPTION 'task_privacy_target'; END IF;
 IF EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE request_id=req.id AND deleted_at IS NULL)
   OR EXISTS(SELECT 1 FROM public.teacher_task_storage_deletions WHERE owner_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_files_pending'; END IF;
 -- A supposedly purged job cannot authorize removal of teacher-task records
 -- through a different cascade; the established purge must dispose of them.
 IF EXISTS(SELECT 1 FROM public.teacher_task_student_work WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_submissions WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_response_files WHERE student_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.teacher_task_delivery_recipients WHERE student_id=p_student_id)
 THEN RAISE EXCEPTION 'task_privacy_prepare_required'; END IF;

 -- Current student role does not authorize erasing earlier staff authorship,
 -- review authority, schools, classes, sources, tasks or other learners' data.
 -- Inspect all profile FKs, including future ones: an unreviewed reference fails
 -- closed. Receipt/audit SET NULL edges below keep their existing FK behavior.
 FOR fk IN
   SELECT n.nspname AS schema_name,c.relname AS table_name,a.attname AS column_name,
          array_length(k.conkey,1) AS key_count
   FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
   JOIN pg_namespace n ON n.oid=c.relnamespace
   JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.conkey[1]
   WHERE k.contype='f' AND k.confrelid='public.profiles'::regclass
   ORDER BY n.nspname,c.relname,a.attname
 LOOP
   IF fk.key_count<>1 THEN RAISE EXCEPTION 'student_erasure_unhandled_reference'; END IF;
   key:=fk.schema_name||'.'||fk.table_name||'.'||fk.column_name;
   IF NOT (key=ANY(allowed_profile_refs)) THEN
     EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I=$1)',fk.schema_name,fk.table_name,fk.column_name)
       INTO has_rows USING p_student_id;
     IF has_rows THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;
   END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.institutional_memberships WHERE person_id=p_student_id AND role<>'student')
   OR EXISTS(SELECT 1 FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role<>'student')
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_versions WHERE created_by=p_student_id OR accepted_by=p_student_id)
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.misconception_review_events WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_authoring_versions WHERE actor_id=p_student_id)
   OR EXISTS(SELECT 1 FROM public.remediation_guide_versions WHERE actor_id=p_student_id)
 THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Fence normal academic status/revocation APIs before capturing learner row
 -- identities or their audit events. Match membership offboarding's existing
 -- advisory -> membership -> child enrollment order; a waiting eraser then
 -- captures the committed late audit row instead of leaving a UUID snapshot.
 FOR academic_membership IN SELECT id FROM public.institutional_memberships
   WHERE person_id=p_student_id ORDER BY id
 LOOP
   PERFORM private.lock_teacher_offboarding_14b(academic_membership);
   PERFORM 1 FROM public.institutional_memberships
     WHERE id=academic_membership AND person_id=p_student_id FOR UPDATE;
 END LOOP;
 PERFORM 1 FROM public.institutional_class_enrollments
   WHERE student_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_invitations
   WHERE recipient_user_id=p_student_id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.institutional_join_codes
   WHERE used_by=p_student_id AND used_at IS NOT NULL ORDER BY id FOR UPDATE;

 SELECT coalesce(array_agg(id),'{}') INTO enrollment_ids FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO membership_ids FROM public.institutional_memberships WHERE person_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO invitation_ids FROM public.institutional_invitations WHERE recipient_user_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO join_code_ids FROM public.institutional_join_codes WHERE used_by=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO session_ids FROM public.learning_sessions WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO item_ids FROM public.learning_session_items WHERE session_id=ANY(session_ids);
 SELECT coalesce(array_agg(id),'{}') INTO attempt_ids FROM public.attempts WHERE student_id=p_student_id;
 SELECT coalesce(array_agg(id),'{}') INTO state_ids FROM public.chapter_mastery_states WHERE student_id=p_student_id;

 -- Reject corrupt cross-learner edges before a parent cascade could erase a
 -- foreign child's data. Null legacy session/item references are permitted.
 IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE institutional_class_enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE student_membership_id=ANY(membership_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.institutional_class_enrollments WHERE invitation_id=ANY(invitation_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.written_work WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients WHERE enrollment_id=ANY(enrollment_ids) AND student_id<>p_student_id)
   OR EXISTS(SELECT 1 FROM public.attempts a WHERE
     (a.student_id=p_student_id AND ((a.learning_session_id IS NOT NULL AND NOT a.learning_session_id=ANY(session_ids))
        OR (a.learning_session_item_id IS NOT NULL AND NOT a.learning_session_item_id=ANY(item_ids))))
     OR (a.student_id<>p_student_id AND (a.learning_session_id=ANY(session_ids) OR a.learning_session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.remediation_events r WHERE
     (r.student_id=p_student_id AND ((r.session_id IS NOT NULL AND NOT r.session_id=ANY(session_ids))
       OR (r.session_item_id IS NOT NULL AND NOT r.session_item_id=ANY(item_ids))))
     OR (r.student_id<>p_student_id AND (r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids))))
   OR EXISTS(SELECT 1 FROM public.learning_assessed_audio a WHERE
     (a.student_id=p_student_id OR a.session_id=ANY(session_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_audio_deliveries a WHERE
     (a.student_id=p_student_id OR a.session_item_id=ANY(item_ids))
     AND (a.student_id<>p_student_id OR NOT a.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_response_drafts d WHERE
     (d.student_id=p_student_id OR d.session_item_id=ANY(item_ids))
     AND (d.student_id<>p_student_id OR NOT d.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures e WHERE
     (e.student_id=p_student_id OR e.session_item_id=ANY(item_ids))
     AND (e.student_id<>p_student_id OR NOT e.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events e WHERE
     (e.student_id=p_student_id AND ((e.session_id IS NOT NULL AND NOT e.session_id=ANY(session_ids))
       OR (e.session_item_id IS NOT NULL AND NOT e.session_item_id=ANY(item_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.session_id=ANY(session_ids) OR e.session_item_id=ANY(item_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM public.recommendation_events e WHERE
     (e.student_id=p_student_id AND ((e.learning_session_id IS NOT NULL AND NOT e.learning_session_id=ANY(session_ids))
       OR (e.attempt_id IS NOT NULL AND NOT e.attempt_id=ANY(attempt_ids))))
     OR (e.student_id<>p_student_id AND (e.learning_session_id=ANY(session_ids) OR e.attempt_id=ANY(attempt_ids))))
   OR EXISTS(SELECT 1 FROM private.learning_session_item_option_orders o WHERE
     (o.student_id=p_student_id OR o.session_id=ANY(session_ids) OR o.session_item_id=ANY(item_ids))
     AND (o.student_id<>p_student_id OR NOT o.session_id=ANY(session_ids) OR NOT o.session_item_id=ANY(item_ids)))
   OR EXISTS(SELECT 1 FROM private.learning_answer_receipts r WHERE
     (r.student_id=p_student_id OR r.session_id=ANY(session_ids) OR r.session_item_id=ANY(item_ids) OR r.attempt_id=ANY(attempt_ids))
     AND (r.student_id<>p_student_id OR NOT r.session_id=ANY(session_ids)
          OR NOT r.session_item_id=ANY(item_ids) OR NOT r.attempt_id=ANY(attempt_ids)))
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m WHERE
     (m.student_id=p_student_id OR m.enrollment_id=ANY(enrollment_ids) OR m.source_session_id=ANY(session_ids))
     AND (m.student_id<>p_student_id OR NOT m.enrollment_id=ANY(enrollment_ids) OR NOT m.source_session_id=ANY(session_ids)))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.learning_sessions s ON s.id=a.learning_session_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT a.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions r JOIN public.learning_sessions s ON s.id=r.learning_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id=p_student_id)
       AND (NOT r.chapter_mastery_state_id=ANY(state_ids) OR s.student_id<>p_student_id))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.mastery_check_attempts a ON a.id=r.originating_mastery_attempt_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR a.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>a.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements r JOIN public.chapter_review_sessions s ON s.id=r.qualifying_review_session_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_sessions s JOIN public.chapter_review_requirements r ON r.id=s.review_requirement_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND r.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts a JOIN public.chapter_review_sessions s ON s.id=a.preceding_required_review_id
     WHERE (a.chapter_mastery_state_id=ANY(state_ids) OR s.chapter_mastery_state_id=ANY(state_ids))
       AND a.chapter_mastery_state_id<>s.chapter_mastery_state_id)
   OR EXISTS(SELECT 1 FROM public.chapter_review_item_exposures e JOIN public.chapter_review_sessions r ON r.id=e.chapter_review_session_id
       JOIN public.chapter_review_cycles c ON c.id=e.review_cycle_id
       JOIN public.learning_session_items i ON i.id=e.learning_session_item_id
     WHERE (r.chapter_mastery_state_id=ANY(state_ids) OR c.chapter_mastery_state_id=ANY(state_ids) OR i.session_id=ANY(session_ids))
       AND (r.chapter_mastery_state_id<>c.chapter_mastery_state_id OR NOT r.chapter_mastery_state_id=ANY(state_ids) OR NOT i.session_id=ANY(session_ids)))
 THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 -- Academic audit has no FK and may outlive a deleted institutional row. Use
 -- only its exact table-specific, top-level learner identity, never recursive
 -- JSON/string matching. Lock this bounded candidate set before classifying it.
 SELECT coalesce(array_agg(q.id),'{}'::bigint[]) INTO candidate_audit_ids FROM (
   SELECT e.id FROM public.academic_identity_events e
   WHERE e.actor_id=p_student_id
     OR (e.table_name='profiles' AND e.row_id=p_student_id)
     OR (e.table_name='institutional_class_enrollments' AND e.row_id=ANY(enrollment_ids))
     OR (e.table_name='institutional_memberships' AND e.row_id=ANY(membership_ids))
     OR (e.table_name='institutional_invitations' AND e.row_id=ANY(invitation_ids))
     OR (e.table_name='institutional_join_codes' AND e.row_id=ANY(join_code_ids))
     OR e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
     OR e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END=p_student_id::text
   ORDER BY e.id FOR UPDATE
 ) q;
 WITH identities AS (
   SELECT e.id,e.actor_id,
     CASE e.table_name
       WHEN 'institutional_memberships' THEN
         (e.old_value->>'role' IS NOT NULL AND e.old_value->>'role'<>'student')
         OR (e.new_value->>'role' IS NOT NULL AND e.new_value->>'role'<>'student')
       WHEN 'institutional_invitations' THEN
         (e.old_value->>'invited_role' IS NOT NULL AND e.old_value->>'invited_role'<>'student')
         OR (e.new_value->>'invited_role' IS NOT NULL AND e.new_value->>'invited_role'<>'student')
       ELSE false END AS staff_role,
     CASE e.table_name
       WHEN 'profiles' THEN e.row_id=p_student_id
       WHEN 'institutional_class_enrollments' THEN e.row_id=ANY(enrollment_ids)
       WHEN 'institutional_memberships' THEN e.row_id=ANY(membership_ids)
       WHEN 'institutional_invitations' THEN e.row_id=ANY(invitation_ids)
       WHEN 'institutional_join_codes' THEN e.row_id=ANY(join_code_ids)
       ELSE false END AS captured,
     e.old_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS old_learner,
     e.new_value->>CASE e.table_name
       WHEN 'profiles' THEN 'id'
       WHEN 'institutional_class_enrollments' THEN 'student_id'
       WHEN 'institutional_memberships' THEN 'person_id'
       WHEN 'institutional_invitations' THEN 'recipient_user_id'
       WHEN 'institutional_join_codes' THEN 'used_by' END AS new_learner
   FROM public.academic_identity_events e WHERE e.id=ANY(candidate_audit_ids)
 ), classified AS (
   SELECT *,coalesce(captured OR old_learner=p_student_id::text OR new_learner=p_student_id::text,false) AS targeted
   FROM identities
 )
 SELECT coalesce(array_agg(id ORDER BY id) FILTER(WHERE targeted),'{}'::bigint[]),
   coalesce(bool_or(targeted AND ((old_learner IS NOT NULL AND old_learner<>p_student_id::text)
     OR (new_learner IS NOT NULL AND new_learner<>p_student_id::text))),false),
   coalesce(bool_or((actor_id=p_student_id AND NOT targeted) OR (targeted AND staff_role)),false)
 INTO audit_event_ids,mixed_audit,staff_audit FROM classified;
 -- A reassigned live row or historical transition contains another person's
 -- history. Stop before any destructive statement; do not erase the other side.
 IF mixed_audit THEN RAISE EXCEPTION 'student_erasure_scope_invalid'; END IF;
 IF staff_audit THEN RAISE EXCEPTION 'staff_offboarding_required'; END IF;

 -- Only aggregate counts enter the retained privacy receipt: no UUIDs,
 -- original result snapshots, free text, mapping definitions or student name.
 inv:=jsonb_build_object(
   'attempts',cardinality(attempt_ids),'sessions',cardinality(session_ids),
   'mastery_rows',(SELECT count(*) FROM public.student_skill_mastery WHERE student_id=p_student_id),
   'release_mastery_rows',(SELECT count(*) FROM public.student_skill_mastery_by_release WHERE student_id=p_student_id),
   'class_memberships',(SELECT count(*) FROM public.class_memberships WHERE student_id=p_student_id),
   'remediation_events',(SELECT count(*) FROM public.remediation_events WHERE student_id=p_student_id),
   'institutional_enrollments',cardinality(enrollment_ids),'institutional_memberships',cardinality(membership_ids),
   'institutional_invitations',cardinality(invitation_ids),
   'account_acceptances',(SELECT count(*) FROM public.student_account_acceptances WHERE student_id=p_student_id),
   'consumed_join_codes',(SELECT count(*) FROM public.institutional_join_codes WHERE used_by=p_student_id),
   'written_work',(SELECT count(*) FROM public.written_work WHERE student_id=p_student_id),
   'mastery_states',cardinality(state_ids),
   'pilot_participants',(SELECT count(*) FROM public.pilot_participants WHERE student_id=p_student_id),
   'recommendation_events',(SELECT count(*) FROM public.recommendation_events WHERE student_id=p_student_id),
   'academic_identity_events',cardinality(audit_event_ids),
   'transition_participations',(SELECT count(*) FROM private.curriculum_transition_participants WHERE student_id=p_student_id),
   'curriculum_work_holds',(SELECT count(*) FROM private.curriculum_work_holds WHERE student_id=p_student_id),
   'compatibility_mappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_student_id),
   'compatibility_linked_events',(SELECT count(*) FROM private.baseline_compatibility_events e
      JOIN private.baseline_compatibility_mappings m ON m.id=e.mapping_id WHERE m.student_id=p_student_id));

 INSERT INTO private.student_erasure_scopes(transaction_id,backend_pid,student_id,request_id)
   VALUES(txid_current(),pg_backend_pid(),p_student_id,req.id);
 -- Requirements' CHECK needs a cancelled state when its qualifying pointer is
 -- cleared. This transient, target-only cancellation is never committed: all
 -- these rows are deleted below or the complete erasure statement rolls back.
 -- Required review sessions retain their original context/requirement pointer;
 -- each terminal review -> requirement -> mastery attempt is removed in order.
 -- Bound progress from this learner's actual locked graph, not a curriculum,
 -- model, attempt-count or unit-size assumption. Every productive pass deletes
 -- at least one node; one additional pass detects a fixed point. The learner
 -- advisory/profile locks already fence new work; row locks bind this bound to
 -- the node set used by this transaction.
 PERFORM 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids) ORDER BY id FOR UPDATE;
 SELECT (SELECT count(*) FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
      + (SELECT count(*) FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids)) + 1
   INTO cycle_limit;
 DELETE FROM public.chapter_review_item_exposures WHERE chapter_review_session_id IN
   (SELECT id FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids));
 UPDATE public.chapter_review_requirements SET qualifying_review_session_id=NULL,
   status='cancelled',cancelled_at=coalesce(cancelled_at,clock_timestamp()) WHERE chapter_mastery_state_id=ANY(state_ids);
 LOOP
   cycle_pass:=cycle_pass+1;
   EXIT WHEN cycle_pass>cycle_limit;
   removed:=0;
   DELETE FROM public.chapter_review_sessions r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.mastery_check_attempts a WHERE a.preceding_required_review_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.chapter_review_requirements r WHERE r.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_sessions s WHERE s.review_requirement_id=r.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   DELETE FROM public.mastery_check_attempts a WHERE a.chapter_mastery_state_id=ANY(state_ids)
     AND NOT EXISTS(SELECT 1 FROM public.chapter_review_requirements r WHERE r.originating_mastery_attempt_id=a.id);
   GET DIAGNOSTICS step=ROW_COUNT; removed:=removed+step;
   EXIT WHEN removed=0;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.chapter_review_sessions WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.chapter_review_requirements WHERE chapter_mastery_state_id=ANY(state_ids))
   OR EXISTS(SELECT 1 FROM public.mastery_check_attempts WHERE chapter_mastery_state_id=ANY(state_ids))
 THEN RAISE EXCEPTION 'student_erasure_unhandled_cycle'; END IF;
 DELETE FROM public.chapter_review_cycles WHERE chapter_mastery_state_id=ANY(state_ids);
 DELETE FROM public.chapter_mastery_states WHERE student_id=p_student_id;
 DELETE FROM public.recommendation_events WHERE student_id=p_student_id;
 DELETE FROM public.pilot_participant_events WHERE pilot_participant_id IN
   (SELECT id FROM public.pilot_participants WHERE student_id=p_student_id);
 DELETE FROM public.pilot_participants WHERE student_id=p_student_id;
 -- Sessions precede enrollment removal. Their private receipts/options,
 -- presentations and compatibility mappings/linked events cascade normally.
 DELETE FROM public.learning_sessions WHERE student_id=p_student_id;
 DELETE FROM public.attempts WHERE student_id=p_student_id;
 DELETE FROM public.student_account_acceptances WHERE student_id=p_student_id;
 DELETE FROM public.institutional_class_enrollments WHERE student_id=p_student_id;
 DELETE FROM public.institutional_join_codes WHERE used_by=p_student_id AND used_at IS NOT NULL;
 DELETE FROM public.institutional_invitations WHERE recipient_user_id=p_student_id AND invited_role='student';
 DELETE FROM public.institutional_memberships WHERE person_id=p_student_id AND role='student';
 DELETE FROM private.mastery_form_serialization_fences WHERE fence_kind='learner' AND entity_id=p_student_id;
 -- Exact locked event IDs include exclusively-target historical snapshots;
 -- mixed/reassigned events already failed closed, and staff/shared audit stays.
 DELETE FROM public.academic_identity_events WHERE id=ANY(audit_event_ids);
 DELETE FROM public.profiles WHERE id=p_student_id;
 DELETE FROM private.student_erasure_scopes WHERE transaction_id=txid_current()
   AND backend_pid=pg_backend_pid() AND student_id=p_student_id;
 RETURN inv;
END;$function$;


-- exact source supabase/proposals/learning-help/empty-draft.sql sha256=b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7
-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.
-- Reproduce: scripts/build-learning-help-empty-draft.py --check
-- Install only after the pinned compatibility/history/work/transition proposals.
-- Existing business-body changes: exactly one; all 78 entry bindings remain exact.
-- Effective target: private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb) <- supabase/updates/sql/20261128130813_exact_number.sql
-- Original prosrc sha256=9c9846aee9ff4f988bd5b45e8f9b5bdbcbb3f3d13043f0f512503353bb0fbc6c
-- Patched prosrc sha256=4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572
-- New owner-only blank helper prosrc sha256=20608f3821c62b613c8f83378bf7910d9a2774ada0d18d404cb5e86d4daa75a2
-- Source supabase/updates/plan.json sha256=abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- Source supabase/baseline/manifest.json sha256=a54b74a7470dcb65d7701b253866ed0d718adfde48cebd4de94e2318d9f45b37
-- Source supabase/baseline/schema.sql sha256=ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- Source supabase/baseline/technical-seed.sql sha256=4a3e08273685ad7fbf878c5a4743845da5f7a70f362fc596ab20e22c75760dc6
-- Source supabase/baseline/source-history-crosswalk.json sha256=fe7c15d49dc00e100538154d2acd8f8ed6bffc42679dff7d7bb5b5cd9c0b8706
-- Source supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql sha256=67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- Source supabase/updates/sql/20261124212613_assignment_activity_summary.sql sha256=297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- Source supabase/updates/sql/20261128130813_exact_number.sql sha256=014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- Source supabase/updates/sql/20261201180239_practice_skill_selection.sql sha256=a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0
-- Source supabase/proposals/baseline-compatibility/schema.sql sha256=eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- Source supabase/proposals/baseline-compatibility/consumers.sql sha256=49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- Source supabase/proposals/baseline-compatibility/erasure.sql sha256=c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- Source supabase/proposals/student-history/history.sql sha256=3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- Source supabase/proposals/curriculum-work/work.sql sha256=ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- Source supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- Source supabase/proposals/curriculum-transition/transition.sql sha256=eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2
-- Source supabase/proposals/curriculum-transition/erasure.sql sha256=9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957
-- Template sha256=4959c22a52cbde42bbd63122e3be00f0f72478db17ae5a9bff601007407f306a
-- Generator sha256=fae978f831c9f7ce907c5bc3a56cb5de3bd8e690274edbe5d54d981ad0ff2273

-- LOCAL PROPOSAL ONLY. Install after the pinned curriculum transition candidate.
-- No response, guide, learner, model or curriculum data is changed on install.
-- Only an exact pre-answer policy boolean enables the new refusal.

DO $existing_empty_draft_helper$
DECLARE eh_helper pg_catalog.pg_proc%rowtype; eh_oid oid;
BEGIN
 eh_oid:=to_regprocedure('private.learning_response_draft_is_blank(text,jsonb,jsonb)');
 IF eh_oid IS NULL THEN RETURN; END IF;
 SELECT * INTO eh_helper FROM pg_catalog.pg_proc WHERE oid=eh_oid;
 IF encode(sha256(convert_to(eh_helper.prosrc,'UTF8')),'hex') IS DISTINCT FROM '20608f3821c62b613c8f83378bf7910d9a2774ada0d18d404cb5e86d4daa75a2'
   OR pg_get_userbyid(eh_helper.proowner)<>'postgres'
   OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=eh_helper.prolang)<>'plpgsql'
   OR eh_helper.prosecdef OR eh_helper.proisstrict OR eh_helper.proleakproof
   OR eh_helper.provolatile<>'i' OR eh_helper.proparallel<>'u'
   OR eh_helper.proretset OR eh_helper.prokind<>'f' OR eh_helper.prorettype<>'boolean'::regtype
   OR eh_helper.pronargs<>3 OR eh_helper.proargtypes[0]<>'text'::regtype
   OR eh_helper.proargtypes[1]<>'jsonb'::regtype OR eh_helper.proargtypes[2]<>'jsonb'::regtype
   OR eh_helper.proargnames IS DISTINCT FROM ARRAY['p_kind','p_definition','p_response']::text[]
   OR eh_helper.proargmodes IS NOT NULL OR eh_helper.proallargtypes IS NOT NULL
   OR eh_helper.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
   OR eh_helper.pronargdefaults<>0 OR eh_helper.provariadic<>0
   OR eh_helper.procost<>100 OR eh_helper.prorows<>0
   OR eh_helper.proacl IS NULL
   OR (SELECT count(*) FROM aclexplode(eh_helper.proacl))<>1
   OR EXISTS(SELECT 1 FROM aclexplode(eh_helper.proacl) a
     WHERE a.grantee<>eh_helper.proowner OR a.grantor<>eh_helper.proowner
       OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
 THEN RAISE EXCEPTION 'learning_help_empty_draft_helper_drift'; END IF;
END;$existing_empty_draft_helper$;

CREATE OR REPLACE FUNCTION private.learning_response_draft_is_blank(
 p_kind text,p_definition jsonb,p_response jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $function$
DECLARE
 -- ECMAScript WhiteSpace and LineTerminator; locale/default SQL trim differs.
 eh_space constant text:=U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
BEGIN
 IF p_kind IS NULL OR p_definition IS NULL OR p_response IS NULL THEN RETURN false; END IF;
 IF p_kind='typed_fields' THEN
   PERFORM private.validate_typed_response(p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_response->'fields') f
     WHERE btrim(f.value,eh_space)<>'');
 ELSIF p_kind='matching' THEN
   PERFORM private.validate_arrangement_response(p_kind,p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_each(p_response->'pairs') f
     WHERE f.value IS DISTINCT FROM '""'::jsonb);
 ELSIF p_kind='ordering' THEN
   PERFORM private.validate_arrangement_response(p_kind,p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_response->'sequence') f(value)
     WHERE f.value IS DISTINCT FROM '""'::jsonb);
 ELSIF p_kind='exact_number' THEN
   -- Draft validation checks shape/length, preserving partial numeric input.
   PERFORM private.validate_exact_number_response(p_definition,p_response,true);
   RETURN btrim(p_response->>'value',eh_space)='';
 END IF;
 RETURN false;
EXCEPTION WHEN OTHERS THEN
 -- Invalid definition/shape/value is never permission to treat work as empty.
 -- PostgreSQL excludes query cancellation and assertion failure from OTHERS.
 RETURN false;
END;$function$;
ALTER FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

DO $install_empty_draft_help$
DECLARE eh_oid oid; eh_proc pg_catalog.pg_proc%rowtype; eh_metadata jsonb; eh_after jsonb;
 eh_source_sha text; eh_definition text; eh_position integer; eh_new_body constant text:='
declare s public.learning_sessions%rowtype; b public.assessment_policy_bindings%rowtype; li public.learning_session_items%rowtype;
 item public.items%rowtype; key public.item_answer_keys%rowtype; model jsonb; presentation jsonb; learner_options jsonb;
 actual text; canonical_actual text; expected text; is_correct boolean; error_code text; result jsonb; lifecycle jsonb; final_result jsonb; skill_results jsonb; reporting jsonb; passed boolean; percent numeric;
 choice uuid; desired integer; score numeric; wrong_count integer; band jsonb; practice jsonb; cooldown integer; hint jsonb; guide jsonb; scope text; next_level integer; stage text; post_answer boolean;
 evidence_count integer; recent_count integer; independent_count integer; unique_count integer; completion_reason text;
 title text; strategy text; content text; hint_keys jsonb; params jsonb; recommendation_id uuid; recommendation_action text;
 typed_grade jsonb; normalized_response jsonb; item_score numeric; draft public.learning_response_drafts%rowtype;
 prerequisite_target uuid; next_target uuid; recommendation_target uuid; recommendation_target_unit uuid;
audio public.learning_audio_versions%rowtype; effective_stimulus jsonb; task_block uuid[];
begin
 s:=private.lock_governed_learning_session(p_student_id,p_auth_session_id,p_session_id);
 select * into strict b from public.assessment_policy_bindings where id=s.assessment_policy_binding_id;
 select configuration into strict model from public.learning_model_configurations where id=b.learning_model_configuration_id;
 perform private.validate_governed_learning_model(b.learning_model_configuration_id);
 if p_payload->>''expectedMode'' is not null and s.mode<>p_payload->>''expectedMode'' then raise exception ''learning_context_unavailable''; end if;
 if p_action=''status'' then
   select to_jsonb(st) into lifecycle from public.chapter_mastery_states st where st.student_id=p_student_id and st.curriculum_release_id=s.curriculum_release_id and st.unit_code=s.unit_code;
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''session'',private.learner_governed_session(to_jsonb(s)),''assessmentPolicy'',b.policy_snapshot,''lifecycle'',lifecycle,''unitId'',s.governed_unit_id));
 end if;
 if s.status<>''active'' and not (p_action=''serve'' and s.status=''completed'') then raise exception ''session_not_active''; end if;
 if p_action=''serve'' and s.status=''completed'' then
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',true,''session'',to_jsonb(s),''assessmentResult'',s.metadata->''assessmentResultReporting'',''summary'',jsonb_build_object(''answered'',s.answered_count,''correct'',s.correct_count,''planned'',s.planned_item_count,''percent'',coalesce((s.metadata#>>''{assessmentResultReporting,score,percent}'')::numeric,(s.metadata#>>''{assessmentResultReporting,overallScore,percent}'')::numeric,round(100.0*s.correct_count/nullif(s.answered_count,0))))));
 end if;
 if p_payload->>''sessionItemId'' is not null then
 select * into li from public.learning_session_items where id=(p_payload->>''sessionItemId'')::uuid and session_id=s.id for update;
 else
   select * into li from public.learning_session_items where session_id=s.id and answered_at is null order by ordinal limit 1 for update;
 end if;
 if li.id is not null and li.answered_at is null and li.ordinal<>s.answered_count+1 then raise exception ''learning_context_unavailable''; end if;
 if li.id is null and p_action=''serve'' and s.mode=''practice'' then
   select mastery_score,m.evidence_count into score,evidence_count from public.student_skill_mastery_by_release m where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id;
   select count(distinct item_id) into unique_count from public.learning_session_items where session_id=s.id and answered_at is not null;
   select count(*),count(*) filter(where correct and hint_level_used=0) into recent_count,independent_count
   from (select correct,hint_level_used from public.learning_session_items where session_id=s.id and answered_at is not null order by ordinal desc limit (model#>>''{recentRecovery,recentWindow}'')::integer) recent;
   completion_reason:=case when evidence_count>=(model#>>''{mastery,minimumEvidenceCount}'')::integer and score>=(model#>>''{mastery,secureAtOrAbove}'')::numeric then ''mastery_reached''
     when unique_count>=(model#>>''{recentRecovery,minimumUniqueItems}'')::integer and recent_count>=(model#>>''{recentRecovery,recentWindow}'')::integer and independent_count>=(model#>>''{recentRecovery,minimumIndependentCorrect}'')::integer then ''independent_recovery'' else null end;
   if completion_reason is not null then
     update public.learning_sessions set status=''completed'',completed_at=clock_timestamp(),updated_at=clock_timestamp(),metadata=metadata||jsonb_build_object(''completionReason'',completion_reason) where id=s.id returning * into s;
     if b.policy_snapshot->>''schemaVersion'' in (''haiedu-assessment-policy-v2'',''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') then
       select private.assessment_result_v2(b.policy_snapshot,jsonb_agg(jsonb_build_object(''skillId'',skill_id,''correct'',correct,''total'',total,''earned'',earned))) into reporting from
         (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
       update public.learning_sessions set metadata=metadata||jsonb_build_object(''assessmentResultReporting'',reporting) where id=s.id returning * into s;
     end if;
     return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',true,''session'',to_jsonb(s),''assessmentResult'',s.metadata->''assessmentResultReporting'',''summary'',jsonb_build_object(''answered'',s.answered_count,''correct'',s.correct_count,''planned'',s.planned_item_count,''percent'',coalesce(round(100.0*s.correct_count/nullif(s.answered_count,0)),0),''reason'',completion_reason)));
   end if;
 end if;
 if li.id is null and not (p_action=''serve'' and s.mode=''practice'' and s.answered_count<s.planned_item_count) then raise exception ''learning_context_unavailable''; end if;
 if p_action=''serve'' and s.mode=''practice'' and li.id is null then
   practice:=model->''practice'';
   if not (practice ?& array[''desiredDifficultyBands'',''consecutiveWrongAdjustment'',''exactVariantCooldownRecentDistinctVariants'',''selectionPolicyVersion''])
   or practice->>''selectionPolicyVersion''<>''11B-v1'' then raise exception ''unsupported_practice_selection_contract''; end if;
   cooldown:=(practice->>''exactVariantCooldownRecentDistinctVariants'')::integer;
   if cooldown<0 then raise exception ''unsupported_practice_selection_contract''; end if;
   select mastery_score into score from public.student_skill_mastery_by_release where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id;
   if score is null then score:=(model#>>''{mastery,priorAlpha}'')::numeric/((model#>>''{mastery,priorAlpha}'')::numeric+(model#>>''{mastery,priorBeta}'')::numeric); end if;
   for band in select value from jsonb_array_elements(practice->''desiredDifficultyBands'') loop
     if ((band ? ''masteryBelow'') and score<(band->>''masteryBelow'')::numeric) or ((band ? ''masteryAtOrAbove'') and score>=(band->>''masteryAtOrAbove'')::numeric) then desired:=(band->>''difficulty'')::integer; exit; end if;
   end loop;
   if desired is null then raise exception ''unsupported_practice_selection_contract''; end if;
   select count(*) into wrong_count from (select correct from public.attempts where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id order by created_at desc,id desc limit 2) recent where not correct;
   -- Only a consecutive suffix counts; a newer correct answer resets recovery.
   if (select correct from public.attempts where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id order by created_at desc,id desc limit 1) then wrong_count:=0; end if;
   desired:=greatest((model#>>''{mastery,difficultyWeight,difficultyMin}'')::integer,least((model#>>''{mastery,difficultyWeight,difficultyMax}'')::integer,
     desired+case when wrong_count>=2 then (practice#>>''{consecutiveWrongAdjustment,twoOrMoreWrong}'')::integer when wrong_count=1 then (practice#>>''{consecutiveWrongAdjustment,oneWrong}'')::integer else 0 end));
   with history as (
     select e.*,row_number() over(partition by e.item_id order by e.served_at desc,e.id desc) rn
     from public.student_item_exposure_events e where e.student_id=p_student_id and e.curriculum_release_id=s.curriculum_release_id
   ), recent as (select item_id,max(served_at) last_seen from history group by item_id order by last_seen desc,item_id limit cooldown),
   candidates as (
     select i.id,i.code,i.difficulty,(select count(*) from history h where h.item_id=i.id) seen,
     exists(select 1 from public.learning_session_items old where old.session_id=s.id and (li.id is null or old.id<>li.id) and old.item_id=i.id and
       (old.answered_at is not null or exists(select 1 from public.student_item_exposure_events e where e.session_item_id=old.id))) used,
     exists(select 1 from recent r where r.item_id=i.id) cooling,
     (select correct from history h where h.item_id=i.id and h.answered_at is not null order by served_at desc,id desc limit 1) latest_correct,
     (select max(served_at) from history h where h.item_id=i.id) last_seen
     from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id join public.assessment_pool_items pi on pi.item_id=i.id
     join public.assessment_blueprints bp on bp.id=bi.assessment_blueprint_id and bp.assessment_pool_id=pi.pool_id
     where bp.id=s.assessment_blueprint_id and i.status=''published'' and pi.enabled and i.version_no=bi.item_version_snapshot
       and not private.source_family_reserved(p_student_id,private.item_source_family(i.id),s.id)
       and ((coalesce(i.stimulus->>''kind'','''')<>''task_set'' and i.skill_id=s.target_skill_id) or
        (i.stimulus->>''kind''=''task_set'' and exists(select 1 from public.learning_task_set_versions t where t.id::text=i.stimulus->>''taskSetVersionId''
          and t.members->0->>''itemId''=i.id::text and t.members @> jsonb_build_array(jsonb_build_object(''skillId'',s.target_skill_id))
          and jsonb_array_length(t.members)<=s.planned_item_count-s.answered_count)))
   ) select id into choice from candidates order by
     case when seen=0 and not used then 0 when not used and not cooling and latest_correct=false then 1 when not used and not cooling then 2 else 3 end,
     case when seen=0 then abs(difficulty-desired) end,last_seen nulls first,seen,abs(difficulty-desired),code,id limit 1;
   if choice is null and s.answered_count>0 then
     completion_reason:=''task_set_capacity_reached'';
     update public.learning_sessions set status=''completed'',completed_at=clock_timestamp(),updated_at=clock_timestamp(),metadata=metadata||jsonb_build_object(''completionReason'',completion_reason) where id=s.id returning * into s;
     if b.policy_snapshot->>''schemaVersion'' in (''haiedu-assessment-policy-v2'',''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') then
       select private.assessment_result_v2(b.policy_snapshot,jsonb_agg(jsonb_build_object(''skillId'',skill_id,''correct'',correct,''total'',total,''earned'',earned))) into reporting from
         (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
       update public.learning_sessions set metadata=metadata||jsonb_build_object(''assessmentResultReporting'',reporting) where id=s.id returning * into s;
     end if;
     return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',true,''session'',to_jsonb(s),''assessmentResult'',s.metadata->''assessmentResultReporting'',''summary'',jsonb_build_object(''answered'',s.answered_count,''correct'',s.correct_count,''planned'',s.planned_item_count,''percent'',coalesce(round(100.0*s.correct_count/nullif(s.answered_count,0)),0),''reason'',completion_reason)));
   end if;
   if choice is null then raise exception ''learning_context_unavailable''; end if;
   task_block:=private.task_set_item_block(choice);
   insert into public.learning_session_items(session_id,ordinal,item_id,skill_id,selection_reason)
     select s.id,s.answered_count+x.ord::integer,i.id,i.skill_id,case when cardinality(task_block)>1 then ''configured-shared-task-set-v1'' else ''configured-adaptive-exposure-v1'' end
     from unnest(task_block) with ordinality x(id,ord) join public.items i on i.id=x.id order by x.ord;
   select * into strict li from public.learning_session_items where session_id=s.id and ordinal=s.answered_count+1 for update;
 end if;
 select * into strict item from public.items where id=li.item_id for share;
 perform private.validate_assigned_source(li.id,item.id);
 -- Runtime delivery uses frozen item versions and live pool/content retirement.
 perform 1 from public.assessment_pool_items pi join public.assessment_blueprints bp on bp.assessment_pool_id=pi.pool_id join public.assessment_pools pool on pool.id=pi.pool_id
 where bp.id=s.assessment_blueprint_id and pi.item_id=item.id and pi.enabled and pool.status=''active'' for share of pi,pool;
 if not found or item.status<>''published'' or not (b.skill_scope_snapshot ? item.skill_id::text)
 or not (b.policy_snapshot->''responseTypes'' ? item.item_type::text)
 or not exists(select 1 from public.assessment_blueprint_items bi where bi.assessment_blueprint_id=s.assessment_blueprint_id and bi.item_id=item.id and bi.item_version_snapshot=item.version_no)
 then raise exception ''learning_context_unavailable''; end if;
 effective_stimulus:=private.task_set_stimulus(item.stimulus,item.id,s.curriculum_release_id,s.governed_unit_id);
 if effective_stimulus->>''kind''=''audio'' then
   if s.mode not in (''practice'',''chapter_review'') then perform private.assessed_audio_policy(s.id); end if;
   audio:=private.validate_audio_reference(effective_stimulus,item.id,s.curriculum_release_id,s.governed_unit_id);
 end if;
 if item.item_type::text in (''typed_fields'',''matching'',''ordering'',''exact_number'') then
   if item.item_type::text=''exact_number'' and b.policy_snapshot->>''schemaVersion'' is distinct from ''haiedu-assessment-policy-v5'' then raise exception ''unsupported_scoring_strategy''; end if;
   if b.policy_snapshot->>''schemaVersion'' not in (''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') or b.policy_snapshot#>>array[''responseCapabilities'',item.item_type::text] is distinct from (case when item.item_type::text=''typed_fields'' then ''haiedu-typed-fields-v1'' when item.item_type::text=''exact_number'' then ''haiedu-exact-number-v1'' else ''haiedu-''||item.item_type::text||''-v1'' end) then raise exception ''unsupported_scoring_strategy''; end if;
   if item.item_type::text=''exact_number'' then perform private.validate_exact_number_definition(item.config->''responseDefinition'');
   elsif item.item_type::text=''typed_fields'' then perform private.validate_typed_definition(item.config->''responseDefinition'');
   else perform private.validate_arrangement_definition(item.item_type::text,item.config->''responseDefinition''); end if;
   select * into draft from public.learning_response_drafts where session_item_id=li.id and student_id=p_student_id for update;
   if p_action in (''answer'',''draft'') then
     if li.answered_at is not null then raise exception ''session_item_already_answered''; end if;
     if item.id is distinct from (p_payload->>''itemId'')::uuid or not exists(select 1 from public.student_item_exposure_events where session_item_id=li.id) then raise exception ''learning_context_unavailable''; end if;
     if item.item_type::text=''exact_number'' then perform private.validate_exact_number_response(item.config->''responseDefinition'',p_payload->''response'',p_action=''draft'');
     elsif item.item_type::text=''typed_fields'' then perform private.validate_typed_response(item.config->''responseDefinition'',p_payload->''response'');
     else perform private.validate_arrangement_response(item.item_type::text,item.config->''responseDefinition'',p_payload->''response''); end if;
     if jsonb_typeof(p_payload->''draftRevision'') is distinct from ''number'' or coalesce(p_payload->>''draftRevision'','''') !~ ''^(0|[1-9][0-9]*)$'' then raise exception ''%'',case when item.item_type::text=''typed_fields'' then ''typed_fields_response_invalid'' when item.item_type::text=''exact_number'' then ''exact_number_response_invalid'' else ''arrangement_response_invalid'' end; end if;
     if (p_payload->>''draftRevision'')::numeric<>coalesce(draft.revision,0) then raise exception ''%'',case when item.item_type::text=''typed_fields'' then ''typed_fields_draft_conflict'' else ''response_draft_conflict'' end; end if;
     if p_action=''draft'' then
       insert into public.learning_response_drafts(session_item_id,student_id,response,revision) values(li.id,p_student_id,p_payload->''response'',1) on conflict(session_item_id) do update set response=excluded.response,revision=learning_response_drafts.revision+1,updated_at=clock_timestamp() returning * into draft;
       return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''saved'',true,''draftRevision'',draft.revision));
     end if;
   end if;
 elsif p_action=''draft'' then raise exception ''typed_fields_response_invalid'';
 end if;
 if p_action=''serve'' then
   if li.answered_at is not null then raise exception ''session_item_already_answered''; end if;
   if item.item_type=''single_choice'' then
     presentation:=public.service_ensure_session_item_option_order(li.id);
     select jsonb_agg(jsonb_build_object(''option_key'',private.governed_presentation_key(x.ordinal::integer),''content_hy'',o.content_hy,''display_order'',x.ordinal) order by x.ordinal) into learner_options
     from jsonb_array_elements_text(presentation->''canonicalOptionOrder'') with ordinality x(value,ordinal)
     join public.item_options o on o.item_id=item.id and o.option_key=x.value;
   else select jsonb_agg(jsonb_build_object(''option_key'',option_key,''content_hy'',content_hy,''display_order'',display_order) order by display_order) into learner_options from public.item_options where item_id=item.id; end if;
   perform public.service_record_item_exposure(p_student_id,s.id,li.id,item.id,clock_timestamp());
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',false,''session'',jsonb_build_object(''id'',s.id,''mode'',s.mode,''status'',s.status,''position'',li.ordinal,''total'',s.planned_item_count,''answered'',s.answered_count,''correct'',case when s.mode in (''diagnostic'',''mastery_check'') then null else s.correct_count end,''feedbackMode'',case when s.mode in (''diagnostic'',''mastery_check'') then ''deferred'' else ''immediate'' end),
   ''sessionItemId'',li.id,''skill'',(select jsonb_build_object(''id'',id,''code'',code,''nameHy'',name_hy,''layer'',layer) from public.skills where id=item.skill_id),
   ''item'',jsonb_build_object(''id'',item.id,''code'',item.code,''type'',item.item_type,''promptHy'',item.prompt_hy,''stimulus'',private.learner_shared_stimulus(item.id,li.id,s.curriculum_release_id,s.governed_unit_id),''taskSet'',private.learner_task_set_context(item.id),''difficulty'',item.difficulty,''options'',coalesce(learner_options,''[]''),''optionPresentationVersion'',presentation->>''algorithmVersion'',''responseDefinition'',case when item.item_type::text in (''typed_fields'',''exact_number'') then item.config->''responseDefinition'' when item.item_type::text in (''matching'',''ordering'') then private.present_arrangement_definition(item.item_type::text,item.config->''responseDefinition'',li.id::text) else null end,''responsePresentationVersion'',case when item.item_type::text in (''matching'',''ordering'') then ''haiedu-stable-arrangement-v1'' else null end),
   ''responseDraft'',draft.response,''draftRevision'',coalesce(draft.revision,0),
   ''remediation'',jsonb_build_object(''available'',(b.policy_snapshot->>''hintsAllowed'')::boolean,''hintLevelUsed'',li.hint_level_used,''selectionReason'',li.selection_reason)));
 elsif p_action=''answer'' then
   if li.answered_at is not null then raise exception ''session_item_already_answered''; end if;
   if item.id is distinct from (p_payload->>''itemId'')::uuid then raise exception ''learning_context_unavailable''; end if;
   if not exists(select 1 from public.student_item_exposure_events where session_item_id=li.id) then raise exception ''learning_context_unavailable''; end if;
   select * into strict key from public.item_answer_keys where item_id=item.id for share;
   expected:=lower(trim(coalesce(key.answer->>''value'',key.answer#>>''{}'')));
   actual:=lower(trim(p_payload#>>''{response,value}''));
   if item.item_type=''single_choice'' then
     presentation:=public.service_ensure_session_item_option_order(li.id);
     if private.governed_presentation_index(actual)>=jsonb_array_length(presentation->''canonicalOptionOrder'') then raise exception ''invalid_option_presentation_key''; end if;
     canonical_actual:=presentation->''canonicalOptionOrder''->>private.governed_presentation_index(actual);
     actual:=lower(canonical_actual);
     is_correct:=actual=expected; error_code:=case when is_correct then null else ''incorrect_choice'' end;
   elsif item.item_type=''true_false'' then
     if expected not in (''true'',''false'') then raise exception ''invalid_boolean_key''; end if;
     is_correct:=actual=expected; error_code:=case when actual not in (''true'',''false'') or actual is null then ''invalid_boolean'' when is_correct then null else ''incorrect_boolean'' end;
   elsif item.item_type::text=''exact_number'' then
     typed_grade:=private.grade_exact_number(item.config->''responseDefinition'',key.answer,p_payload->''response'');
     is_correct:=(typed_grade->>''correct'')::boolean;error_code:=typed_grade->>''errorCode'';
   elsif item.item_type::text=''typed_fields'' then
     typed_grade:=private.grade_typed_fields(item.config->''responseDefinition'',key.answer,p_payload->''response'');
     is_correct:=(typed_grade->>''correct'')::boolean;error_code:=typed_grade->>''errorCode'';
   elsif item.item_type::text in (''matching'',''ordering'') then
     typed_grade:=private.grade_arrangement_response(item.item_type::text,item.config->''responseDefinition'',key.answer,p_payload->''response'');
     is_correct:=(typed_grade->>''correct'')::boolean;error_code:=typed_grade->>''errorCode'';
   else raise exception ''unsupported_scoring_strategy''; end if;
   is_correct:=coalesce(is_correct,false);
   item_score:=coalesce((typed_grade->>''score'')::numeric,case when is_correct then 1 else 0 end);
   normalized_response:=coalesce(typed_grade->''normalizedResponse'',jsonb_build_object(''value'',coalesce(canonical_actual,actual),''presentationValue'',p_payload#>>''{response,value}'',''optionPresentationVersion'',presentation->>''algorithmVersion''));
   if item.item_type::text in (''matching'',''ordering'') then
     normalized_response:=normalized_response||jsonb_build_object(''presentationVersion'',''haiedu-stable-arrangement-v1'',''presentedIds'',
       (select jsonb_agg(value->''id'') from jsonb_array_elements(private.present_arrangement_definition(item.item_type::text,item.config->''responseDefinition'',li.id::text)->(case when item.item_type::text=''matching'' then ''targets'' else ''segments'' end))));
   end if;
   result:=public.service_record_session_answer_atomic(p_student_id,s.id,li.id,item.id,item.skill_id,p_payload->''response'',normalized_response,item_score,is_correct,error_code,false,(p_payload->>''responseTimeMs'')::integer,clock_timestamp());
   delete from public.learning_response_drafts where session_item_id=li.id and student_id=p_student_id;
   select * into strict s from public.learning_sessions where id=s.id;
   reporting:=s.metadata->''assessmentResultReporting'';
   if s.status=''completed'' and reporting is null and b.policy_snapshot->>''schemaVersion'' in (''haiedu-assessment-policy-v2'',''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') then
     select jsonb_agg(jsonb_build_object(''skillId'',skill_id,''correct'',correct,''total'',total,''earned'',earned) order by skill_id) into skill_results from
       (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
     reporting:=private.assessment_result_v2(b.policy_snapshot,skill_results);
     update public.learning_sessions set metadata=coalesce(metadata,''{}'')||jsonb_build_object(''assessmentResultReporting'',reporting) where id=s.id;
   end if;
   if s.status=''completed'' and s.mode=''mastery_check'' then
     select jsonb_agg(jsonb_build_object(''skillId'',q.skill_id,''correct'',q.correct,''total'',q.total,''earned'',q.earned) order by q.skill_id) into skill_results from
     (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
     percent:=round(100.0*s.correct_count/s.answered_count);
     passed:=percent>=(b.policy_snapshot->>''minimumPercent'')::numeric and not exists(select 1 from jsonb_each_text(b.policy_snapshot->''minimumCorrectBySkill'') minimum
       where (select count(*) from public.learning_session_items where session_id=s.id and skill_id=minimum.key::uuid and correct)<minimum.value::integer);
     if reporting is not null then passed:=(reporting->>''passed'')::boolean; percent:=(reporting#>>''{score,percent}'')::numeric; end if;
     lifecycle:=public.finalize_mastery_check_atomic(p_student_id,s.id,passed,percent,jsonb_build_object(''passed'',passed,''skillResults'',skill_results,''failedSkillIds'',
       (select coalesce(jsonb_agg(value->>''skillId''),''[]'') from jsonb_array_elements(skill_results) where (value->>''correct'')::integer<(value->>''total'')::integer and (reporting is null or b.policy_snapshot->''scoredSkillIds'' ? (value->>''skillId''))),''assessmentPolicyFingerprint'',b.snapshot_fingerprint));
     final_result:=jsonb_build_object(''passed'',passed,''score'',jsonb_build_object(''correct'',s.correct_count,''answered'',s.answered_count,''percent'',percent),''passCriteria'',jsonb_build_object(''overallPercent'',b.policy_snapshot->''minimumPercent'',''minimumCorrectBySkill'',b.policy_snapshot->''minimumCorrectBySkill''),''skillResults'',skill_results,''lifecycle'',lifecycle);
     if reporting is not null then final_result:=final_result||reporting; end if;
   elsif s.status=''completed'' and s.mode=''chapter_review'' then lifecycle:=public.finalize_chapter_review_atomic(p_student_id,s.id); end if;
   if s.status=''completed'' then select * into strict s from public.learning_sessions where id=s.id; end if;
   if s.mode in (''diagnostic'',''mastery_check'') then
     return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''accepted'',true,''revealCorrect'',false,''attemptId'',result->''attemptId'',''session'',private.learner_governed_session(to_jsonb(s)),''finalResult'',final_result,''curriculumReleaseId'',s.curriculum_release_id,''assessmentBlueprintId'',s.assessment_blueprint_id,''provenanceStatus'',s.provenance_status));
   end if;
   hint:=model#>''{recommendation,corePolicy}'';
   if not (hint ?& array[''default'',''insufficientEvidence'',''weakWithUnmetPrerequisite'',''secureWithNextSkill'']) then raise exception ''unsupported_recommendation_contract''; end if;
   select pre.prerequisite_skill_id into prerequisite_target from public.skill_prerequisites pre
       join public.curriculum_release_skills rs on rs.skill_id=pre.prerequisite_skill_id and rs.curriculum_release_id=s.curriculum_release_id
       left join public.student_skill_mastery_by_release m on m.student_id=p_student_id and m.curriculum_release_id=s.curriculum_release_id and m.skill_id=pre.prerequisite_skill_id
       where pre.skill_id=item.skill_id and (m.mastery_score is null or m.mastery_score<pre.required_mastery)
       order by rs.sequence_order_snapshot,rs.skill_id limit 1;
   select rs.skill_id into next_target from public.curriculum_release_skills rs
   where rs.curriculum_release_id=s.curriculum_release_id and b.skill_scope_snapshot ? rs.skill_id::text
   and rs.sequence_order_snapshot>(select sequence_order_snapshot from public.curriculum_release_skills where curriculum_release_id=s.curriculum_release_id and skill_id=item.skill_id)
   order by rs.sequence_order_snapshot,rs.skill_id limit 1;
   recommendation_action:=case
     when result#>>''{masteryAfter,status}'' in (''needs_support'',''developing'') and prerequisite_target is not null then hint->>''weakWithUnmetPrerequisite''
     when result#>>''{masteryAfter,status}''=''insufficient_evidence'' then hint->>''insufficientEvidence''
     when result#>>''{masteryAfter,status}''=''secure'' and next_target is not null then hint->>''secureWithNextSkill''
     else hint->>''default'' end;
   recommendation_target:=case when recommendation_action=hint->>''weakWithUnmetPrerequisite'' then prerequisite_target
     when recommendation_action=hint->>''secureWithNextSkill'' then next_target else item.skill_id end;
   select min(ic.unit_id::text)::uuid into recommendation_target_unit from public.item_curriculum_scopes ic
   join public.curriculum_release_units ru on ru.curriculum_release_id=s.curriculum_release_id and ru.unit_id=ic.unit_id
   join public.items ri on ri.id=ic.item_id
   where ri.skill_id=recommendation_target and ic.subject_program_id=s.subject_program_id and ic.is_primary
   having count(distinct ic.unit_id)=1;
   -- Ambiguous or unreleased action targets remain current-skill practice; no
   -- implicit chapter choice or catalogue code ordering is introduced.
   if recommendation_target_unit is null then recommendation_target:=item.skill_id;recommendation_target_unit:=s.governed_unit_id;recommendation_action:=hint->>''default'';end if;
   recommendation_id:=gen_random_uuid();
   insert into public.recommendation_events(recommendation_instance_id,student_id,event_type,policy_scope,surface,action,target_skill_id,curriculum_release_id,assessment_blueprint_id,learning_model_configuration_id,model_provenance_status,learning_session_id,attempt_id,state_snapshot,recommendation_snapshot)
   values(recommendation_id,p_student_id,''issued'',''core_after_attempt'',''submit_answer_api'',recommendation_action,recommendation_target,s.curriculum_release_id,s.assessment_blueprint_id,s.learning_model_configuration_id,s.model_provenance_status,s.id,(result->>''attemptId'')::uuid,
    jsonb_build_object(''unitId'',s.governed_unit_id,''enrollmentId'',s.institutional_class_enrollment_id,''assessmentPolicyBindingId'',b.id,''masteryBefore'',result->''masteryBefore'',''masteryAfter'',result->''masteryAfter''),jsonb_build_object(''action'',recommendation_action,''targetUnitId'',recommendation_target_unit));
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''attemptId'',result->''attemptId'',''session'',to_jsonb(s),''curriculumReleaseId'',s.curriculum_release_id,''assessmentBlueprintId'',s.assessment_blueprint_id,''itemId'',item.id,''skillId'',item.skill_id,
   ''grading'',jsonb_build_object(''correct'',is_correct,''score'',item_score,''components'',typed_grade->''components'',''correctComponents'',typed_grade->''correctComponents'',''requiredComponents'',typed_grade->''requiredComponents'',''errorCode'',error_code,''feedbackCode'',key.feedback_code,''usedHelp'',result->''hintUsed''),
   ''mastery'',jsonb_build_object(''score'',result#>''{masteryAfter,masteryScore}'',''evidenceCount'',result#>''{masteryAfter,evidenceCount}'',''status'',result#>''{masteryAfter,status}''),''recommendation'',jsonb_build_object(''action'',recommendation_action,''targetSkillId'',recommendation_target,''unitId'',recommendation_target_unit,''curriculumReleaseId'',s.curriculum_release_id,''enrollmentId'',s.institutional_class_enrollment_id,''instanceId'',recommendation_id,''policyScope'',''core_after_attempt'',''modelConfigurationId'',s.learning_model_configuration_id,''modelProvenanceStatus'',s.model_provenance_status),''chapterReview'',lifecycle));
 elsif p_action=''help'' then
   if not (b.policy_snapshot->>''hintsAllowed'')::boolean or s.mode not in (''practice'',''chapter_review'') then raise exception ''help_not_available_in_assessment''; end if;
   hint:=model->''hinting'';
   if hint->''levels''<>''["orient","strategy","analogous_worked_example"]''::jsonb or hint->>''liveAiGeneration''<>''false'' then raise exception ''unsupported_hinting_contract''; end if;
   post_answer:=li.answered_at is not null;
   if post_answer and li.correct then raise exception ''help_not_needed_after_correct_answer''; end if;
   if not post_answer and model#>''{hinting,preAnswerHelpRequiresBlankDraft}''=''true''::jsonb then
     -- Re-read the actual saved draft under the original session/assignment locks.
     -- A missing row is empty; malformed or unsupported persisted work is not.
     select * into draft from public.learning_response_drafts
       where session_item_id=li.id and student_id=p_student_id for update;
     if draft.session_item_id is not null and
       private.learning_response_draft_is_blank(item.item_type::text,item.config->''responseDefinition'',draft.response) is distinct from true
     then raise exception ''pre_answer_help_requires_blank_draft'' using errcode=''HNT02''; end if;
   end if;
   if post_answer then select a.error_code into error_code from public.attempts a where id=li.attempt_id; end if;
   select to_jsonb(g) into guide from public.item_template_remediation_guides g where g.item_template_id=item.item_template_id and g.status=''published''
   and (g.trigger_error_code is null or (post_answer and g.trigger_error_code=error_code)) order by (g.trigger_error_code=error_code) desc nulls last,g.guide_version desc,g.id limit 1 for share;
   scope:=''template'';
   if guide is null then select to_jsonb(g) into guide from public.skill_remediation_guides g where g.skill_id=item.skill_id and g.status=''published'' order by g.guide_version desc,g.id limit 1 for share; scope:=''skill''; end if;
   if guide is null then raise exception ''remediation_guide_missing''; end if;
   next_level:=least(jsonb_array_length(hint->''levels''),li.hint_level_used+1);
   stage:=case next_level when 1 then ''hint_1'' when 2 then ''hint_2'' else ''worked_example'' end;
   hint_keys:=case when scope=''template'' then guide->''allowed_parameter_keys'' else ''[]''::jsonb end;params:=coalesce(item.variant_parameters,''{}'');
   title:=private.render_governed_hint(guide->>''title_hy'',hint_keys,params);strategy:=private.render_governed_hint(guide->>''strategy_hy'',hint_keys,params);
   content:=private.render_governed_hint(guide->>case next_level when 1 then ''hint_1_hy'' when 2 then ''hint_2_hy'' else ''worked_example_hy'' end,hint_keys,params);
   perform public.record_remediation_help_atomic(p_student_id,s.id,li.id,item.skill_id,item.id,stage,case when post_answer then ''post_error'' else ''pre_answer'' end,next_level,scope,(guide->>''id'')::uuid,(guide->>''guide_version'')::integer,item.item_template_id,error_code,title,strategy,content,
   jsonb_build_object(''taskSpecific'',scope=''template'',''assessmentPolicyBindingId'',b.id,''unitId'',s.governed_unit_id));
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''stage'',stage,''level'',next_level,''titleHy'',title,''strategyHy'',strategy,''contentHy'',content,''guideScope'',scope,''guideVersion'',guide->''guide_version'',''taskSpecific'',scope=''template'',''errorCode'',error_code,''postAnswer'',post_answer,''moreHelpAvailable'',next_level<jsonb_array_length(hint->''levels'')));
 end if;
 raise exception ''unsupported_governed_operation'';
end;
';
BEGIN
 eh_oid:=to_regprocedure('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)');
 IF eh_oid IS NULL THEN RAISE EXCEPTION 'learning_help_empty_draft_target_missing'; END IF;
 SELECT * INTO eh_proc FROM pg_catalog.pg_proc WHERE oid=eh_oid;
 -- These are the exact effective source's owner, ABI, security and settings.
 -- Compare all pg_proc metadata, using deparsed argument defaults rather than
 -- pg_node_tree source locations, which change on a faithful reserialization.
 IF pg_get_userbyid(eh_proc.proowner)<>'postgres'
   OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=eh_proc.prolang)<>'plpgsql'
   OR NOT eh_proc.prosecdef OR eh_proc.proisstrict OR eh_proc.proleakproof
   OR eh_proc.provolatile<>'v' OR eh_proc.proparallel<>'u'
   OR eh_proc.proretset OR eh_proc.prokind<>'f' OR eh_proc.prorettype<>'jsonb'::regtype
   OR eh_proc.pronargs<>5 OR eh_proc.provariadic<>0
   OR eh_proc.proargtypes[0]<>'uuid'::regtype OR eh_proc.proargtypes[1]<>'uuid'::regtype
   OR eh_proc.proargtypes[2]<>'uuid'::regtype OR eh_proc.proargtypes[3]<>'text'::regtype
   OR eh_proc.proargtypes[4]<>'jsonb'::regtype
   OR eh_proc.proargnames IS DISTINCT FROM ARRAY['p_student_id','p_auth_session_id','p_session_id','p_action','p_payload']::text[]
   OR eh_proc.proargmodes IS NOT NULL OR eh_proc.proallargtypes IS NOT NULL
   OR eh_proc.pronargdefaults<>1 OR pg_get_expr(eh_proc.proargdefaults,0) IS DISTINCT FROM '''{}''::jsonb'
   OR eh_proc.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
   OR eh_proc.procost<>100 OR eh_proc.prorows<>0
   OR eh_proc.proacl IS NULL
   OR (SELECT count(*) FROM aclexplode(eh_proc.proacl))<>1
   OR EXISTS(SELECT 1 FROM aclexplode(eh_proc.proacl) a
     WHERE a.grantee<>eh_proc.proowner OR a.grantor<>eh_proc.proowner
       OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_metadata_drift'; END IF;
 eh_source_sha:=encode(sha256(convert_to(eh_proc.prosrc,'UTF8')),'hex');
 IF eh_source_sha='4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572' THEN RETURN; END IF;
 IF eh_source_sha IS DISTINCT FROM '9c9846aee9ff4f988bd5b45e8f9b5bdbcbb3f3d13043f0f512503353bb0fbc6c'
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_source_drift'; END IF;
 eh_metadata:=(to_jsonb(eh_proc)-'prosrc'-'proargdefaults')||
   jsonb_build_object('argumentDefaults',pg_get_expr(eh_proc.proargdefaults,0));
 eh_definition:=pg_get_functiondef(eh_oid);
 eh_position:=strpos(eh_definition,E'\nAS ');
 IF eh_position=0 THEN RAISE EXCEPTION 'learning_help_empty_draft_definition_shape'; END IF;
 EXECUTE left(eh_definition,eh_position-1)||E'\nAS '||quote_literal(eh_new_body)||';';
 IF to_regprocedure('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)')::oid IS DISTINCT FROM eh_oid
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_oid_changed'; END IF;
 SELECT (to_jsonb(p)-'prosrc'-'proargdefaults')||
   jsonb_build_object('argumentDefaults',pg_get_expr(p.proargdefaults,0))
 INTO eh_after FROM pg_catalog.pg_proc p WHERE p.oid=eh_oid;
 IF eh_after IS DISTINCT FROM eh_metadata
   OR (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_catalog.pg_proc WHERE oid=eh_oid)
     IS DISTINCT FROM '4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572'
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_replace_changed_metadata'; END IF;
END;$install_empty_draft_help$;


-- exact source supabase/proposals/curriculum-transition/query-cost.sql sha256=a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019
-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.
-- Reproduce: scripts/build-curriculum-query-cost.py --check
-- Install after the pinned transition eac and empty-draft help b01 proposals.
-- Atomic two-private-body query rewrite only; no helper, index, data or entry binding change.
-- Query shape changes preserve the original scope predicates and return documents.
-- No hosted, capacity, learner rollout or semantic approval is implied.
-- Target private.curriculum_transition_observe(jsonb) <- supabase/proposals/curriculum-transition/transition.sql
-- Original prosrc sha256=9b3290214534c35c629cfd96e94166ebbf6a667193a4c45146530ef1f583d5d7
-- Patched prosrc sha256=03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a
-- Profiled standalone candidate sha256=41d6a7031b98daf3dc1ed06c11862c012d3168a1ef84b15072f71491f15fc355
-- Target private.curriculum_transition_preview_state(jsonb,jsonb) <- supabase/proposals/curriculum-transition/transition.sql
-- Original prosrc sha256=12195fcb155774213767f2ffd40bee3bb5806e5f0de83789b1ff9b7b0fae7358
-- Patched prosrc sha256=5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8
-- Profiled standalone candidate sha256=cb6f5468a42b21877c37bb20385d222bd298a918dda0b76283c069ad32fd30a7
-- Source supabase/updates/plan.json sha256=abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- Source supabase/baseline/manifest.json sha256=a54b74a7470dcb65d7701b253866ed0d718adfde48cebd4de94e2318d9f45b37
-- Source supabase/baseline/schema.sql sha256=ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- Source supabase/baseline/technical-seed.sql sha256=4a3e08273685ad7fbf878c5a4743845da5f7a70f362fc596ab20e22c75760dc6
-- Source supabase/baseline/source-history-crosswalk.json sha256=fe7c15d49dc00e100538154d2acd8f8ed6bffc42679dff7d7bb5b5cd9c0b8706
-- Source supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql sha256=67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- Source supabase/updates/sql/20261124212613_assignment_activity_summary.sql sha256=297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- Source supabase/updates/sql/20261128130813_exact_number.sql sha256=014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- Source supabase/updates/sql/20261201180239_practice_skill_selection.sql sha256=a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0
-- Source supabase/proposals/baseline-compatibility/schema.sql sha256=eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- Source supabase/proposals/baseline-compatibility/consumers.sql sha256=49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- Source supabase/proposals/baseline-compatibility/erasure.sql sha256=c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- Source supabase/proposals/student-history/history.sql sha256=3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- Source supabase/proposals/curriculum-work/work.sql sha256=ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- Source supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- Source supabase/proposals/curriculum-transition/transition.sql sha256=eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2
-- Source supabase/proposals/curriculum-transition/erasure.sql sha256=9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957
-- Source supabase/proposals/learning-help/empty-draft.sql sha256=b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7
-- Template sha256=8d6a69297279496813489095e370ecd513bfb6f28457b7aa328e20f6a57bc2ca
-- Generator sha256=240adfd406c144478c581821779902bfce58f0c4cd1420d01e640842299547e1

-- LOCAL PROPOSAL ONLY. Both replacements share this statement's transaction.
-- Prevalidate both exact sources and metadata before replacing either body.
-- The existing definitions retain their owner, OID, ABI, ACL and canonical GUCs.

DO $install_curriculum_query_cost$
DECLARE qc_targets constant jsonb:='[{"target":"private.curriculum_transition_observe(jsonb)","argumentNames":["p_operation"],"configuration":["search_path=\"\"","TimeZone=UTC"],"originalSha256":"9b3290214534c35c629cfd96e94166ebbf6a667193a4c45146530ef1f583d5d7","patchedSha256":"03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a","patchedBody":"\nDECLARE obs_programme uuid:=(p_operation->>''subjectProgramId'')::uuid;\n obs_from uuid:=(p_operation->>''fromReleaseId'')::uuid; obs_to uuid:=(p_operation->>''toReleaseId'')::uuid;\n obs_source public.curriculum_releases%rowtype; obs_target public.curriculum_releases%rowtype;\n obs_units uuid[]; obs_before_units uuid[]; obs_after_units uuid[];\n obs_reasons text[]:=ARRAY[]::text[]; obs_required_gates text[];\n obs_contexts jsonb:=''[]''; obs_history jsonb:=''[]''; obs_used_plans jsonb:=''[]'';\n obs_context record; obs_plan jsonb; obs_native uuid; obs_mapping private.baseline_compatibility_mappings%rowtype;\n obs_existing_version private.baseline_compatibility_versions%rowtype; obs_baseline uuid; obs_mapping_id uuid;\n obs_historical boolean; obs_resolved boolean; obs_mapping_present boolean; obs_null_owner boolean;\n obs_unfinished bigint:=0; obs_n bigint; obs_plan_n integer:=0;\n obs_scoped_sessions uuid[]; obs_scoped_orphans uuid[];\nBEGIN\n -- Cache exact populations once using conservative materialized candidates.\n -- The unchanged scalar predicates retain all legacy and ambiguous cases.\n -- Preview stays advisory; commit uses its unchanged global preservation fence.\n WITH obs_candidates AS MATERIALIZED (\n   SELECT obs_s.id FROM public.learning_sessions obs_s\n   WHERE obs_s.curriculum_release_id IN ((p_operation->>''fromReleaseId'')::uuid,(p_operation->>''toReleaseId'')::uuid)\n   UNION SELECT obs_s.id FROM public.learning_sessions obs_s\n   WHERE obs_s.subject_program_id=(p_operation->>''subjectProgramId'')::uuid\n   UNION SELECT obs_s.id FROM public.learning_sessions obs_s\n   JOIN public.curriculum_releases obs_r ON obs_r.id=obs_s.curriculum_release_id\n   WHERE obs_r.subject_program_id=(p_operation->>''subjectProgramId'')::uuid\n   UNION SELECT obs_s.id FROM public.learning_sessions obs_s\n   WHERE obs_s.assessment_policy_binding_id IS NULL\n     AND EXISTS(SELECT 1 FROM public.curriculum_release_units obs_ru\n       WHERE obs_ru.curriculum_release_id IN ((p_operation->>''fromReleaseId'')::uuid,(p_operation->>''toReleaseId'')::uuid)\n         AND p_operation->''unitIds'' ? obs_ru.unit_id::text\n         AND obs_ru.unit_code_snapshot=obs_s.unit_code))\n SELECT coalesce(array_agg(obs_candidate.id ORDER BY obs_candidate.id),ARRAY[]::uuid[])\n INTO obs_scoped_sessions\n FROM obs_candidates obs_candidate\n WHERE private.curriculum_transition_session_in_scope(p_operation,obs_candidate.id);\n WITH obs_candidates AS MATERIALIZED (\n   SELECT obs_a.id,obs_a.learning_session_id FROM public.attempts obs_a\n   WHERE obs_a.curriculum_release_id IN ((p_operation->>''fromReleaseId'')::uuid,(p_operation->>''toReleaseId'')::uuid)\n   UNION SELECT obs_a.id,obs_a.learning_session_id FROM public.attempts obs_a\n   JOIN public.curriculum_releases obs_r ON obs_r.id=obs_a.curriculum_release_id\n   WHERE obs_r.subject_program_id=(p_operation->>''subjectProgramId'')::uuid\n   UNION SELECT obs_a.id,obs_a.learning_session_id FROM public.attempts obs_a\n   JOIN public.assessment_blueprints obs_bp ON obs_bp.id=obs_a.assessment_blueprint_id\n   JOIN public.curriculum_releases obs_r ON obs_r.id=obs_bp.curriculum_release_id\n   WHERE obs_r.subject_program_id=(p_operation->>''subjectProgramId'')::uuid\n   UNION SELECT obs_a.id,obs_a.learning_session_id FROM public.attempts obs_a\n   JOIN public.assessment_blueprint_items obs_bi ON obs_bi.item_id=obs_a.item_id\n   JOIN public.assessment_blueprints obs_bp ON obs_bp.id=obs_bi.assessment_blueprint_id\n   WHERE obs_bp.curriculum_release_id IN ((p_operation->>''fromReleaseId'')::uuid,(p_operation->>''toReleaseId'')::uuid)\n     AND p_operation->''unitIds'' ? obs_bp.unit_id::text),\n obs_orphans AS MATERIALIZED (\n   SELECT obs_candidate.id FROM obs_candidates obs_candidate\n   LEFT JOIN public.learning_sessions obs_parent ON obs_parent.id=obs_candidate.learning_session_id\n   WHERE obs_candidate.learning_session_id IS NULL OR obs_parent.id IS NULL)\n SELECT coalesce(array_agg(obs_orphan.id ORDER BY obs_orphan.id),ARRAY[]::uuid[])\n INTO obs_scoped_orphans\n FROM obs_orphans obs_orphan\n WHERE private.curriculum_transition_attempt_in_scope(p_operation,obs_orphan.id);\n\n SELECT array_agg(obs_u::uuid ORDER BY obs_u::uuid) INTO obs_units\n FROM jsonb_array_elements_text(p_operation->''unitIds'') obs_u;\n SELECT * INTO obs_source FROM public.curriculum_releases WHERE id=obs_from;\n SELECT * INTO obs_target FROM public.curriculum_releases WHERE id=obs_to;\n IF obs_source.id IS NULL OR obs_target.id IS NULL OR obs_from=obs_to\n   OR obs_source.subject_program_id<>obs_programme OR obs_target.subject_program_id<>obs_programme\n THEN obs_reasons:=array_append(obs_reasons,''release_scope_invalid''); END IF;\n SELECT array_agg(obs_ru.unit_id ORDER BY obs_ru.unit_id) INTO obs_before_units\n FROM public.curriculum_release_units obs_ru WHERE obs_ru.curriculum_release_id=obs_from;\n SELECT array_agg(obs_ru.unit_id ORDER BY obs_ru.unit_id) INTO obs_after_units\n FROM public.curriculum_release_units obs_ru WHERE obs_ru.curriculum_release_id=obs_to;\n IF obs_before_units IS DISTINCT FROM obs_units OR obs_after_units IS DISTINCT FROM obs_units OR obs_units IS NULL\n THEN obs_reasons:=array_append(obs_reasons,''whole_release_unit_scope_required''); END IF;\n IF obs_source.status NOT IN (''pilot'',''production'') OR obs_target.status NOT IN (''draft'',''retired'')\n   OR obs_source.id IS NULL OR obs_target.id IS NULL\n THEN obs_reasons:=array_append(obs_reasons,''release_status_invalid''); END IF;\n IF obs_target.status=''retired'' AND obs_target.activated_at IS NULL\n THEN obs_reasons:=array_append(obs_reasons,''incomplete_activation_metadata''); END IF;\n IF obs_target.status=''draft'' AND (obs_target.activated_at IS NOT NULL OR obs_target.activated_by IS NOT NULL)\n THEN obs_reasons:=array_append(obs_reasons,''prepopulated_activation_metadata''); END IF;\n IF (p_operation->>''direction''=''forward'' AND\n      (obs_target.predecessor_release_id IS DISTINCT FROM obs_from OR obs_target.release_number<=obs_source.release_number))\n   OR (p_operation->>''direction''=''rollback'' AND\n      (obs_source.predecessor_release_id IS DISTINCT FROM obs_to OR obs_source.release_number<=obs_target.release_number\n       OR obs_target.activated_at IS NULL))\n THEN obs_reasons:=array_append(obs_reasons,''release_lineage_invalid''); END IF;\n IF (SELECT count(*) FROM private.active_curriculum_release_units obs_claim\n     WHERE obs_claim.unit_id=ANY(obs_units) AND obs_claim.curriculum_release_id=obs_from)<>cardinality(obs_units)\n THEN obs_reasons:=array_append(obs_reasons,''active_delivery_claim_invalid''); END IF;\n\n -- Existing activation criteria are retained, including the original explicit\n -- required assessment purposes. The original trigger still independently\n -- validates the actual status update and deferred frozen-item constraints.\n obs_required_gates:=ARRAY[''official_programme_identified'',''normative_sources_registered'',''outcomes_reconciled'',\n   ''skills_mapped'',''assessment_scope_bound'',''content_qa_passed''];\n IF p_operation->>''targetStatus''=''production'' THEN obs_required_gates:=array_append(obs_required_gates,''external_sme_approved''); END IF;\n IF EXISTS(SELECT 1 FROM unnest(obs_required_gates) obs_gate WHERE NOT EXISTS(\n     SELECT 1 FROM public.curriculum_release_gate_checks obs_check\n     WHERE obs_check.curriculum_release_id=obs_to AND obs_check.gate_code=obs_gate AND obs_check.status=''passed''))\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=obs_to)\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=obs_to)\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_item_families WHERE curriculum_release_id=obs_to)\n   OR (SELECT count(*) FROM public.curriculum_release_reconciliations obs_rr\n       JOIN public.curriculum_reconciliation_runs obs_run ON obs_run.id=obs_rr.reconciliation_id AND obs_run.unit_id=obs_rr.unit_id\n       WHERE obs_rr.curriculum_release_id=obs_to AND obs_run.status=''complete'')<>coalesce(cardinality(obs_units),0)\n   OR EXISTS(SELECT 1 FROM unnest(obs_units) obs_unit CROSS JOIN (VALUES(''diagnostic''),(''practice''),(''mastery_check'')) obs_purpose(purpose)\n       WHERE (SELECT count(*) FROM public.assessment_blueprints obs_bp WHERE obs_bp.curriculum_release_id=obs_to\n         AND obs_bp.unit_id=obs_unit AND obs_bp.purpose=obs_purpose.purpose AND obs_bp.status=p_operation->>''targetStatus'')<>1)\n THEN obs_reasons:=array_append(obs_reasons,''activation_gates_incomplete''); END IF;\n IF obs_target.effective_from>clock_timestamp()::date OR obs_target.effective_to<clock_timestamp()::date\n THEN obs_reasons:=array_append(obs_reasons,''target_delivery_dates_invalid''); END IF;\n IF EXISTS(SELECT 1 FROM public.assessment_blueprints obs_bp\n   JOIN public.assessment_blueprint_items obs_member ON obs_member.assessment_blueprint_id=obs_bp.id\n   LEFT JOIN public.items obs_live ON obs_live.id=obs_member.item_id\n   LEFT JOIN public.item_versions obs_frozen ON obs_frozen.item_id=obs_member.item_id AND obs_frozen.version_no=obs_member.item_version_snapshot\n   WHERE obs_bp.curriculum_release_id IN (obs_from,obs_to) AND (\n     obs_live.id IS NULL OR obs_frozen.item_id IS NULL OR obs_live.version_no<>obs_member.item_version_snapshot\n     OR obs_live.status<>''published'' OR obs_live.review_status<>''approved'' OR obs_live.retired_at IS NOT NULL\n     OR private.item_snapshot_assessment_content(private.current_item_version_snapshot(obs_live.id))\n       IS DISTINCT FROM private.item_snapshot_assessment_content(obs_frozen.snapshot)))\n THEN obs_reasons:=array_append(obs_reasons,''frozen_content_reference_unavailable''); END IF;\n\n -- Include the complete programme roster and historical populations. Broader\n -- programme coverage is conservative; no historical learner is assigned a new\n -- active enrollment or granted reverse compatibility by this enumeration.\n SELECT coalesce(jsonb_agg(obs_people.student_id ORDER BY obs_people.student_id)\n     FILTER(WHERE obs_people.student_id IS NOT NULL),''[]''::jsonb),\n   coalesce(bool_or(obs_people.student_id IS NULL),false)\n INTO obs_history,obs_null_owner FROM (\n   SELECT obs_enr.student_id FROM public.institutional_class_enrollments obs_enr WHERE obs_enr.subject_program_id=obs_programme\n   UNION SELECT obs_s.student_id FROM public.learning_sessions obs_s\n     WHERE obs_s.id=ANY(obs_scoped_sessions)\n   UNION SELECT obs_attempt.student_id FROM public.attempts obs_attempt\n     WHERE obs_attempt.id=ANY(obs_scoped_orphans)\n   UNION SELECT obs_w.student_id FROM public.written_work obs_w WHERE obs_w.subject_program_id=obs_programme\n   UNION SELECT obs_recipient.student_id FROM public.teacher_task_delivery_recipients obs_recipient\n     JOIN public.teacher_task_deliveries obs_delivery ON obs_delivery.id=obs_recipient.delivery_id\n     JOIN public.curriculum_releases obs_r ON obs_r.id=obs_delivery.curriculum_release_id WHERE obs_r.subject_program_id=obs_programme\n   UNION SELECT obs_recipient.student_id FROM public.writing_assignment_recipients obs_recipient\n     JOIN public.writing_assignments obs_assignment ON obs_assignment.id=obs_recipient.assignment_id WHERE obs_assignment.subject_program_id=obs_programme\n   UNION SELECT obs_recipient.student_id FROM public.resource_assignment_recipients obs_recipient\n     JOIN public.resource_assignments obs_assignment ON obs_assignment.id=obs_recipient.assignment_id WHERE obs_assignment.subject_program_id=obs_programme\n ) obs_people;\n IF obs_null_owner THEN obs_reasons:=array_append(obs_reasons,''unbound_historical_provenance''); END IF;\n\n -- Read-only historical access may expose a provenance-unavailable record,\n -- but that does not authorize a transition. Preserve and explicitly block\n -- every scoped record whose original context/unit cannot be established.\n IF EXISTS(SELECT 1 FROM public.learning_sessions obs_unbound_session\n     WHERE obs_unbound_session.id=ANY(obs_scoped_sessions)\n       AND (obs_unbound_session.student_id IS NULL\n         OR (private.curriculum_work_session_context(obs_unbound_session.student_id,obs_unbound_session.id))->>''status'' IS DISTINCT FROM ''exact''\n         OR NOT((p_operation->''unitIds'') ? ((private.curriculum_work_session_context(obs_unbound_session.student_id,obs_unbound_session.id))->>''unitId''))))\n   OR EXISTS(SELECT 1 FROM public.written_work obs_unbound_work\n     WHERE (obs_unbound_work.subject_program_id=obs_programme OR obs_unbound_work.curriculum_release_id IN (obs_from,obs_to))\n       AND (obs_unbound_work.unit_id=ANY(obs_units) OR obs_unbound_work.curriculum_release_id IN (obs_from,obs_to))\n       AND (obs_unbound_work.student_id IS NULL\n         OR (private.curriculum_work_writing_context(obs_unbound_work.student_id,obs_unbound_work.id))->>''status'' IS DISTINCT FROM ''exact''\n         OR NOT((p_operation->''unitIds'') ? ((private.curriculum_work_writing_context(obs_unbound_work.student_id,obs_unbound_work.id))->>''unitId''))))\n   OR EXISTS(SELECT 1 FROM public.attempts obs_unbound_attempt\n     WHERE obs_unbound_attempt.id=ANY(obs_scoped_orphans))\n THEN obs_reasons:=array_append(obs_reasons,''unbound_historical_provenance''); END IF;\n\n SELECT count(*) INTO obs_unfinished FROM public.learning_sessions obs_s\n WHERE obs_s.status=''active'' AND obs_s.id=ANY(obs_scoped_sessions);\n SELECT count(*) INTO obs_n FROM public.written_work obs_w WHERE obs_w.subject_program_id=obs_programme\n   AND obs_w.unit_id=ANY(obs_units) AND (obs_w.state IN (''changes_requested'',''submitted'')\n     OR (obs_w.state=''draft'' AND (obs_w.draft_text<>'''' OR obs_w.current_submission_id IS NOT NULL)));\n obs_unfinished:=obs_unfinished+obs_n;\n\n -- Assigned-but-not-started work is real pending work. The normal cancellation\n -- services remain the only way to close an assignment without completion.\n SELECT count(*) INTO obs_n FROM public.writing_assignments obs_assignment\n JOIN public.writing_assignment_recipients obs_recipient ON obs_recipient.assignment_id=obs_assignment.id\n LEFT JOIN public.written_work obs_w ON obs_w.task_version_id=obs_assignment.task_version_id\n   AND obs_w.student_id=obs_recipient.student_id AND obs_w.school_id=obs_assignment.school_id\n   AND obs_w.academic_year_id=obs_assignment.academic_year_id AND obs_w.class_id=obs_assignment.class_id\n   AND obs_w.subject_program_id=obs_assignment.subject_program_id\n   AND obs_w.curriculum_release_id=obs_assignment.curriculum_release_id AND obs_w.unit_id=obs_assignment.unit_id\n WHERE obs_assignment.subject_program_id=obs_programme AND obs_assignment.unit_id=ANY(obs_units)\n   AND obs_assignment.status=''assigned'' AND (obs_w.id IS NULL OR obs_w.state<>''reviewed'');\n obs_unfinished:=obs_unfinished+obs_n;\n SELECT count(*) INTO obs_n FROM public.resource_assignments obs_assignment\n WHERE obs_assignment.subject_program_id=obs_programme AND obs_assignment.unit_id=ANY(obs_units) AND obs_assignment.status=''assigned'';\n obs_unfinished:=obs_unfinished+obs_n;\n SELECT count(*) INTO obs_n FROM public.teacher_task_delivery_recipients obs_recipient\n JOIN public.teacher_task_deliveries obs_delivery ON obs_delivery.id=obs_recipient.delivery_id\n JOIN public.curriculum_releases obs_r ON obs_r.id=obs_delivery.curriculum_release_id\n LEFT JOIN public.teacher_task_student_work obs_task_work ON obs_task_work.delivery_id=obs_recipient.delivery_id\n   AND obs_task_work.enrollment_id=obs_recipient.enrollment_id AND obs_task_work.student_id=obs_recipient.student_id\n WHERE obs_r.subject_program_id=obs_programme AND obs_delivery.unit_id=ANY(obs_units)\n   AND NOT EXISTS(SELECT 1 FROM public.teacher_task_delivery_cancellations obs_cancel WHERE obs_cancel.delivery_id=obs_delivery.id)\n   AND (obs_task_work.delivery_id IS NULL OR obs_task_work.state<>''reviewed'');\n obs_unfinished:=obs_unfinished+obs_n;\n SELECT count(*) INTO obs_n FROM public.teacher_task_drafts obs_draft\n WHERE obs_draft.subject_program_id=obs_programme AND obs_draft.unit_id=ANY(obs_units)\n   AND NOT EXISTS(SELECT 1 FROM public.teacher_task_versions obs_version\n     WHERE obs_version.draft_id=obs_draft.id AND obs_version.draft_revision=obs_draft.revision);\n obs_unfinished:=obs_unfinished+obs_n;\n IF obs_unfinished>0 THEN obs_reasons:=array_append(obs_reasons,''unfinished_work_requires_disposition''); END IF;\n SELECT count(*) INTO obs_n FROM (\n   SELECT obs_file.id FROM public.teacher_task_source_files obs_file JOIN public.teacher_task_drafts obs_draft ON obs_draft.id=obs_file.draft_id\n   WHERE obs_draft.subject_program_id=obs_programme AND obs_draft.unit_id=ANY(obs_units) AND obs_file.upload_lease_until>clock_timestamp()\n   UNION ALL SELECT obs_file.id FROM public.teacher_task_response_files obs_file\n     JOIN public.teacher_task_deliveries obs_delivery ON obs_delivery.id=obs_file.delivery_id\n     JOIN public.curriculum_releases obs_r ON obs_r.id=obs_delivery.curriculum_release_id\n   WHERE obs_r.subject_program_id=obs_programme AND obs_delivery.unit_id=ANY(obs_units) AND obs_file.upload_lease_until>clock_timestamp()\n ) obs_leases;\n IF obs_n>0 THEN obs_reasons:=array_append(obs_reasons,''outstanding_upload_lease''); END IF;\n obs_unfinished:=obs_unfinished+obs_n;\n\n FOR obs_context IN SELECT obs_enr.id enrollment_id,obs_enr.student_id,obs_enr.school_id,obs_unit.unit_id\n   FROM public.institutional_class_enrollments obs_enr CROSS JOIN unnest(obs_units) obs_unit(unit_id)\n   WHERE obs_enr.subject_program_id=obs_programme AND private.curriculum_transition_context_active(obs_enr.id)\n   ORDER BY obs_enr.student_id,obs_enr.id,obs_unit.unit_id\n LOOP\n   obs_baseline:=NULL; obs_mapping_id:=NULL; obs_resolved:=false; obs_plan:=NULL; obs_mapping_present:=false;\n   obs_native:=private.scoped_chapter_baseline(obs_context.student_id,obs_to,obs_context.unit_id);\n   IF obs_native IS NOT NULL THEN obs_baseline:=obs_native; obs_resolved:=true;\n   ELSE\n     SELECT * INTO obs_mapping FROM private.baseline_compatibility_mappings obs_candidate\n     WHERE obs_candidate.student_id=obs_context.student_id AND obs_candidate.enrollment_id=obs_context.enrollment_id\n       AND obs_candidate.target_release_id=obs_to AND obs_candidate.unit_id=obs_context.unit_id AND obs_candidate.status=''active'';\n     IF FOUND THEN\n       obs_mapping_present:=true;\n       SELECT * INTO obs_existing_version FROM private.baseline_compatibility_versions WHERE id=obs_mapping.version_id;\n       IF obs_mapping.school_id=obs_context.school_id\n         AND private.curriculum_transition_source_valid(obs_context.student_id,obs_context.enrollment_id,obs_context.unit_id,\n           obs_to,obs_mapping.version_id,obs_mapping.source_session_id,obs_existing_version.fingerprint)\n         AND obs_mapping.source_evidence_fingerprint IS NOT DISTINCT FROM private.baseline_source_evidence_fingerprint(obs_mapping.source_session_id)\n       THEN obs_baseline:=obs_mapping.source_session_id; obs_mapping_id:=obs_mapping.id; obs_resolved:=true; END IF;\n     END IF;\n   END IF;\n   IF NOT obs_resolved AND NOT obs_mapping_present THEN\n     SELECT EXISTS(SELECT 1 FROM public.learning_sessions obs_old\n       WHERE obs_old.student_id=obs_context.student_id AND obs_old.mode=''diagnostic'' AND obs_old.status IN (''active'',''completed'')\n         AND ((obs_old.assessment_policy_binding_id IS NOT NULL AND obs_old.subject_program_id=obs_programme AND obs_old.governed_unit_id=obs_context.unit_id)\n           OR (obs_old.assessment_policy_binding_id IS NULL AND EXISTS(SELECT 1 FROM public.curriculum_release_units obs_old_code\n             WHERE obs_old_code.curriculum_release_id IN (obs_from,obs_to) AND obs_old_code.unit_id=obs_context.unit_id\n               AND obs_old_code.unit_code_snapshot=obs_old.unit_code)\n             AND (obs_old.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases obs_known_release WHERE obs_known_release.id=obs_old.curriculum_release_id)\n               OR EXISTS(SELECT 1 FROM public.curriculum_releases obs_old_release WHERE obs_old_release.id=obs_old.curriculum_release_id AND obs_old_release.subject_program_id=obs_programme))))) INTO obs_historical;\n     IF NOT obs_historical THEN obs_resolved:=true;\n     ELSE\n       SELECT obs_grant INTO obs_plan FROM jsonb_array_elements(p_operation->''plannedGrants'') obs_grant\n       WHERE (obs_grant->>''studentId'')::uuid=obs_context.student_id\n         AND (obs_grant->>''enrollmentId'')::uuid=obs_context.enrollment_id AND (obs_grant->>''unitId'')::uuid=obs_context.unit_id;\n       IF FOUND AND private.curriculum_transition_source_valid(obs_context.student_id,obs_context.enrollment_id,\n         obs_context.unit_id,obs_to,(obs_plan->>''versionId'')::uuid,(obs_plan->>''sourceSessionId'')::uuid,obs_plan->>''fingerprint'')\n       THEN obs_baseline:=(obs_plan->>''sourceSessionId'')::uuid; obs_resolved:=true;\n         obs_used_plans:=obs_used_plans||jsonb_build_array(obs_plan); obs_plan_n:=obs_plan_n+1;\n       END IF;\n     END IF;\n   END IF;\n   IF obs_mapping_present AND NOT obs_resolved THEN obs_reasons:=array_append(obs_reasons,''existing_mapping_invalid''); END IF;\n   IF NOT obs_resolved THEN obs_reasons:=array_append(obs_reasons,''target_prerequisite_unresolved''); END IF;\n   obs_contexts:=obs_contexts||jsonb_build_array(jsonb_build_object(''studentId'',obs_context.student_id,''schoolId'',obs_context.school_id,\n     ''enrollmentId'',obs_context.enrollment_id,''unitId'',obs_context.unit_id,''sourceSessionId'',obs_baseline,''mappingId'',obs_mapping_id));\n END LOOP;\n IF obs_plan_n<>jsonb_array_length(p_operation->''plannedGrants'') THEN obs_reasons:=array_append(obs_reasons,''planned_grants_not_exact''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(obs_reason ORDER BY obs_reason),''[]''::jsonb)\n     FROM (SELECT DISTINCT unnest(obs_reasons) obs_reason) obs_distinct),\n   ''counts'',jsonb_build_object(''activeContexts'',jsonb_array_length(obs_contexts),''historicalLearners'',jsonb_array_length(obs_history),\n     ''unfinishedWork'',obs_unfinished,''plannedGrants'',jsonb_array_length(p_operation->''plannedGrants'')),\n   ''contexts'',obs_contexts,''historicalStudentIds'',obs_history);\nEND;"},{"target":"private.curriculum_transition_preview_state(jsonb,jsonb)","argumentNames":["p_operation","p_observation"],"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"originalSha256":"12195fcb155774213767f2ffd40bee3bb5806e5f0de83789b1ff9b7b0fae7358","patchedSha256":"5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8","patchedBody":"\nDECLARE ct_context jsonb; ct_relation text; ct_predicate text; ct_projection text;\n ct_rows jsonb; ct_count bigint; ct_entry jsonb; ct_relations jsonb:=''[]''; ct_history jsonb:=''[]'';\n ct_authority jsonb; ct_windows jsonb; ct_leases jsonb; ct_payload jsonb;\nBEGIN\n IF jsonb_typeof(p_operation) IS DISTINCT FROM ''object'' OR jsonb_typeof(p_observation) IS DISTINCT FROM ''object''\n   OR NOT(p_observation ?& ARRAY[''blockingReasons'',''counts'',''contexts'',''historicalStudentIds''])\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n WITH\n scope AS (SELECT (p_operation->>''subjectProgramId'')::uuid programme,\n   ARRAY[(p_operation->>''fromReleaseId'')::uuid,(p_operation->>''toReleaseId'')::uuid] pair,\n   ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(p_operation->''unitIds'')) units),\n releases AS MATERIALIZED (SELECT r.id FROM public.curriculum_releases r,scope s WHERE r.subject_program_id=s.programme OR r.id=ANY(s.pair)),\n programs AS (SELECT s.programme id FROM scope s UNION SELECT r.subject_program_id FROM public.curriculum_releases r JOIN releases x ON x.id=r.id),\n subjects AS (SELECT p.subject_id id FROM public.subject_programs p JOIN programs x ON x.id=p.id),\n codes AS (SELECT DISTINCT r.unit_code_snapshot code FROM public.curriculum_release_units r,scope s WHERE r.curriculum_release_id=ANY(s.pair) AND r.unit_id=ANY(s.units)),\n blueprints AS MATERIALIZED (SELECT b.id FROM public.assessment_blueprints b JOIN releases r ON r.id=b.curriculum_release_id),\n pools AS (SELECT DISTINCT b.assessment_pool_id id FROM public.assessment_blueprints b JOIN blueprints x ON x.id=b.id),\n forms AS (SELECT f.id FROM public.assessment_forms f JOIN pools x ON x.id=f.pool_id),\n blueprint_items AS MATERIALIZED (SELECT DISTINCT b.item_id id FROM public.assessment_blueprint_items b JOIN blueprints x ON x.id=b.assessment_blueprint_id),\n raw_session_candidates AS MATERIALIZED (\n   SELECT s.id FROM public.learning_sessions s,scope o WHERE s.subject_program_id=o.programme\n   UNION SELECT s.id FROM public.learning_sessions s JOIN releases r ON r.id=s.curriculum_release_id\n   UNION SELECT s.id FROM public.learning_sessions s JOIN codes c ON c.code=s.unit_code WHERE s.assessment_policy_binding_id IS NULL),\n sessions AS MATERIALIZED (SELECT s.id FROM raw_session_candidates s WHERE private.curriculum_transition_session_in_scope(p_operation,s.id)\n   UNION SELECT s.id FROM public.learning_sessions s WHERE s.id IN(SELECT (x->>''sourceSessionId'')::uuid FROM jsonb_array_elements(p_observation->''contexts'') x WHERE x->>''sourceSessionId'' IS NOT NULL)\n   UNION SELECT s.id FROM public.learning_sessions s WHERE s.id IN(SELECT (g->>''sourceSessionId'')::uuid FROM jsonb_array_elements(p_operation->''plannedGrants'') g)\n   UNION SELECT s.id FROM public.learning_sessions s JOIN private.baseline_compatibility_mappings m ON m.source_session_id=s.id JOIN releases r ON r.id=m.target_release_id,scope o WHERE m.unit_id=ANY(o.units)),\n session_items AS MATERIALIZED (SELECT i.id FROM public.learning_session_items i WHERE i.session_id=ANY(ARRAY(SELECT s.id FROM sessions s))),\n orphan_attempts AS MATERIALIZED (\n   SELECT a.id,a.curriculum_release_id,a.assessment_blueprint_id,a.item_id\n   FROM public.attempts a LEFT JOIN public.learning_sessions parent ON parent.id=a.learning_session_id\n   WHERE a.learning_session_id IS NULL OR parent.id IS NULL),\n orphan_candidates AS MATERIALIZED (\n   SELECT a.id FROM orphan_attempts a JOIN releases r ON r.id=a.curriculum_release_id\n   UNION SELECT a.id FROM orphan_attempts a JOIN blueprints b ON b.id=a.assessment_blueprint_id\n   UNION SELECT a.id FROM orphan_attempts a JOIN blueprint_items b ON b.id=a.item_id),\n attempts AS MATERIALIZED (SELECT a.id FROM public.attempts a WHERE a.learning_session_id=ANY(ARRAY(SELECT s.id FROM sessions s))\n   UNION SELECT a.id FROM orphan_candidates a WHERE private.curriculum_transition_attempt_in_scope(p_operation,a.id)),\n items AS MATERIALIZED (SELECT id FROM blueprint_items\n   UNION SELECT i.item_id FROM public.assessment_pool_items i JOIN pools p ON p.id=i.pool_id\n   UNION SELECT i.item_id FROM public.assessment_form_items i JOIN forms f ON f.id=i.form_id\n   UNION SELECT i.item_id FROM public.learning_session_items i WHERE i.id=ANY(ARRAY(SELECT x.id FROM session_items x))\n   UNION SELECT a.item_id FROM public.attempts a WHERE a.id=ANY(ARRAY(SELECT x.id FROM attempts x))),\n tasksets AS (SELECT t.id FROM public.learning_task_set_versions t JOIN releases r ON r.id=t.curriculum_release_id),\n families AS (SELECT f.item_family_id id FROM public.curriculum_release_item_families f JOIN releases r ON r.id=f.curriculum_release_id\n   UNION SELECT i.item_family_id FROM public.assessment_blueprint_items i JOIN blueprints b ON b.id=i.assessment_blueprint_id\n   UNION SELECT i.source_family_id_snapshot FROM public.learning_session_items i JOIN session_items x ON x.id=i.id WHERE i.source_family_id_snapshot IS NOT NULL\n   UNION SELECT t.source_family_id FROM public.learning_task_set_versions t JOIN tasksets x ON x.id=t.id),\n misconceptions AS (SELECT DISTINCT m.misconception_id id FROM public.item_misconception_mappings m JOIN items i ON i.id=m.item_id),\n reconciliations AS (SELECT r.id FROM public.curriculum_reconciliation_runs r,scope s WHERE r.subject_program_id=s.programme\n   UNION SELECT r.reconciliation_id FROM public.curriculum_release_reconciliations r JOIN releases x ON x.id=r.curriculum_release_id),\n documents AS (SELECT unnest(ARRAY[r.framework_document_id,r.subject_standard_document_id,r.programme_document_id]) id FROM public.curriculum_reconciliation_runs r JOIN reconciliations x ON x.id=r.id),\n policy_bindings AS (SELECT DISTINCT s.assessment_policy_binding_id id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.assessment_policy_binding_id IS NOT NULL\n   UNION SELECT b.id FROM public.assessment_policy_bindings b JOIN releases r ON r.id=b.curriculum_release_id\n   UNION SELECT b.id FROM public.assessment_policy_bindings b JOIN blueprints x ON x.id=b.assessment_blueprint_id),\n models AS (SELECT b.learning_model_configuration_id id FROM public.learning_model_runtime_bindings b JOIN releases r ON r.id=b.curriculum_release_id\n   UNION SELECT s.learning_model_configuration_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.learning_model_configuration_id IS NOT NULL\n   UNION SELECT b.learning_model_configuration_id FROM public.assessment_policy_bindings b JOIN policy_bindings x ON x.id=b.id),\n builds AS (SELECT b.runtime_build_id id FROM public.learning_model_runtime_bindings b JOIN releases r ON r.id=b.curriculum_release_id WHERE b.runtime_build_id IS NOT NULL\n   UNION SELECT s.runtime_build_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.runtime_build_id IS NOT NULL),\n policies AS (SELECT p.policy_id id FROM public.academic_mastery_policy_activation p\n   UNION SELECT b.academic_mastery_policy_id FROM public.assessment_policy_bindings b JOIN policy_bindings x ON x.id=b.id\n   UNION SELECT s.academic_mastery_policy_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.academic_mastery_policy_id IS NOT NULL),\n write_assignments AS (SELECT a.id FROM public.writing_assignments a,scope s WHERE a.subject_program_id=s.programme AND a.unit_id=ANY(s.units)),\n resource_assignments AS (SELECT a.id FROM public.resource_assignments a,scope s WHERE a.subject_program_id=s.programme AND a.unit_id=ANY(s.units)),\n work AS MATERIALIZED (SELECT w.id FROM public.written_work w,scope s WHERE\n   (w.subject_program_id=s.programme AND w.unit_id=ANY(s.units)) OR w.curriculum_release_id=ANY(s.pair)),\n submissions AS (SELECT x.id FROM public.written_submissions x JOIN work w ON w.id=x.work_id),\n written_tasks AS (SELECT t.id FROM public.written_task_versions t,scope s WHERE t.subject_program_id=s.programme AND t.unit_id=ANY(s.units)\n   UNION SELECT w.task_version_id FROM public.written_work w JOIN work x ON x.id=w.id\n   UNION SELECT a.task_version_id FROM public.writing_assignments a JOIN write_assignments x ON x.id=a.id),\n deliveries AS MATERIALIZED (SELECT d.id FROM public.teacher_task_deliveries d JOIN releases r ON r.id=d.curriculum_release_id,scope s WHERE d.unit_id=ANY(s.units)),\n custom_drafts AS MATERIALIZED (SELECT d.id FROM public.teacher_task_drafts d,scope s WHERE d.subject_program_id=s.programme AND d.unit_id=ANY(s.units)\n   UNION SELECT v.draft_id FROM public.teacher_task_versions v JOIN public.teacher_task_deliveries d ON d.task_version_id=v.id JOIN deliveries x ON x.id=d.id),\n custom_versions AS (SELECT v.id FROM public.teacher_task_versions v JOIN custom_drafts d ON d.id=v.draft_id\n   UNION SELECT d.task_version_id FROM public.teacher_task_deliveries d JOIN deliveries x ON x.id=d.id),\n custom_submissions AS (SELECT s.id FROM public.teacher_task_submissions s JOIN deliveries d ON d.id=s.delivery_id),\n materials AS (SELECT m.id FROM public.supplementary_resource_versions m,scope s WHERE m.subject_program_id=s.programme AND m.unit_id=ANY(s.units)\n   UNION SELECT a.material_version_id FROM public.resource_assignments a JOIN resource_assignments x ON x.id=a.id),\n enrollments AS MATERIALIZED (SELECT e.id FROM public.institutional_class_enrollments e,scope s WHERE e.subject_program_id=s.programme\n   UNION SELECT s.institutional_class_enrollment_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id WHERE s.institutional_class_enrollment_id IS NOT NULL\n   UNION SELECT (g->>''enrollmentId'')::uuid FROM jsonb_array_elements(p_operation->''plannedGrants'') g),\n assignments AS MATERIALIZED (SELECT a.id FROM public.teacher_assignments a,scope s WHERE a.subject_program_id=s.programme\n   UNION SELECT e.teacher_assignment_id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id\n   UNION SELECT a.teacher_assignment_id FROM public.writing_assignments a JOIN write_assignments x ON x.id=a.id\n   UNION SELECT a.teacher_assignment_id FROM public.resource_assignments a JOIN resource_assignments x ON x.id=a.id\n   UNION SELECT d.teacher_assignment_id FROM public.teacher_task_drafts d JOIN custom_drafts x ON x.id=d.id),\n teacher_members AS (SELECT DISTINCT a.teacher_membership_id id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),\n memberships AS (SELECT id FROM teacher_members UNION SELECT e.student_membership_id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id),\n people AS (SELECT (h#>>''{}'')::uuid id FROM jsonb_array_elements(p_observation->''historicalStudentIds'') h WHERE jsonb_typeof(h)=''string''\n   UNION SELECT e.student_id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id\n   UNION SELECT s.student_id FROM public.learning_sessions s JOIN sessions x ON x.id=s.id\n   UNION SELECT m.person_id FROM public.institutional_memberships m JOIN teacher_members x ON x.id=m.id\n   UNION SELECT (g->>''studentId'')::uuid FROM jsonb_array_elements(p_operation->''plannedGrants'') g),\n schools AS (SELECT e.school_id id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id\n   UNION SELECT a.school_id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),\n years AS (SELECT e.academic_year_id id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id\n   UNION SELECT a.academic_year_id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),\n classes AS (SELECT e.class_id id FROM public.institutional_class_enrollments e JOIN enrollments x ON x.id=e.id\n   UNION SELECT a.class_id FROM public.teacher_assignments a JOIN assignments x ON x.id=a.id),\n mastery AS (SELECT m.id FROM public.chapter_mastery_states m JOIN releases r ON r.id=m.curriculum_release_id,scope s WHERE m.unit_code IN(SELECT code FROM codes)),\n reviews AS (SELECT r.id FROM public.chapter_review_sessions r JOIN mastery m ON m.id=r.chapter_mastery_state_id),\n cycles AS (SELECT c.id FROM public.chapter_review_cycles c JOIN mastery m ON m.id=c.chapter_mastery_state_id),\n compat_mappings AS MATERIALIZED (SELECT m.id FROM private.baseline_compatibility_mappings m JOIN releases r ON r.id=m.target_release_id,scope s WHERE m.unit_id=ANY(s.units)),\n compat_versions AS (SELECT v.id FROM private.baseline_compatibility_versions v,scope s WHERE (v.source_release_id=ANY(s.pair) OR v.target_release_id=ANY(s.pair)) AND v.unit_id=ANY(s.units)\n   UNION SELECT m.version_id FROM private.baseline_compatibility_mappings m JOIN compat_mappings x ON x.id=m.id\n   UNION SELECT (g->>''versionId'')::uuid FROM jsonb_array_elements(p_operation->''plannedGrants'') g)\n SELECT jsonb_build_object(\n ''programme'',(p_operation->>''subjectProgramId''), ''units'',p_operation->''unitIds'',\n ''programs'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM programs WHERE id IS NOT NULL),\n ''subjects'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM subjects WHERE id IS NOT NULL),\n ''releases'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM releases WHERE id IS NOT NULL),\n ''blueprints'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM blueprints WHERE id IS NOT NULL),\n ''pools'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM pools WHERE id IS NOT NULL),\n ''forms'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM forms WHERE id IS NOT NULL),\n ''items'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM items WHERE id IS NOT NULL),\n ''families'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM families WHERE id IS NOT NULL),\n ''misconceptions'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM misconceptions WHERE id IS NOT NULL),\n ''reconciliations'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM reconciliations WHERE id IS NOT NULL),\n ''documents'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM documents WHERE id IS NOT NULL),\n ''models'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM models WHERE id IS NOT NULL),\n ''builds'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM builds WHERE id IS NOT NULL),\n ''policies'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM policies WHERE id IS NOT NULL),\n ''enrollments'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM enrollments WHERE id IS NOT NULL),\n ''assignments'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM assignments WHERE id IS NOT NULL),\n ''teacherMembers'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM teacher_members WHERE id IS NOT NULL),\n ''memberships'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM memberships WHERE id IS NOT NULL),\n ''people'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM people WHERE id IS NOT NULL),\n ''schools'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM schools WHERE id IS NOT NULL),\n ''years'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM years WHERE id IS NOT NULL),\n ''classes'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM classes WHERE id IS NOT NULL),\n ''sessions'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM sessions WHERE id IS NOT NULL),\n ''sessionItems'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM session_items WHERE id IS NOT NULL),\n ''attempts'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM attempts WHERE id IS NOT NULL),\n ''policyBindings'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM policy_bindings WHERE id IS NOT NULL),\n ''work'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM work WHERE id IS NOT NULL),\n ''submissions'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM submissions WHERE id IS NOT NULL),\n ''writtenTasks'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM written_tasks WHERE id IS NOT NULL),\n ''writeAssignments'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM write_assignments WHERE id IS NOT NULL),\n ''resourceAssignments'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM resource_assignments WHERE id IS NOT NULL),\n ''materials'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM materials WHERE id IS NOT NULL),\n ''customDrafts'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM custom_drafts WHERE id IS NOT NULL),\n ''customVersions'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM custom_versions WHERE id IS NOT NULL),\n ''deliveries'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM deliveries WHERE id IS NOT NULL),\n ''customSubmissions'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM custom_submissions WHERE id IS NOT NULL),\n ''tasksets'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM tasksets WHERE id IS NOT NULL),\n ''mastery'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM mastery WHERE id IS NOT NULL),\n ''reviews'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM reviews WHERE id IS NOT NULL),\n ''cycles'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM cycles WHERE id IS NOT NULL),\n ''compatMappings'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM compat_mappings WHERE id IS NOT NULL),\n ''compatVersions'',(SELECT coalesce(jsonb_agg(id ORDER BY id),''[]''::jsonb) FROM compat_versions WHERE id IS NOT NULL)) INTO ct_context;\n\n FOREACH ct_relation IN ARRAY ARRAY[\n   ''auth.users'',\n   ''private.active_curriculum_release_units'',\n   ''private.assessment_presentation_configuration'',\n   ''private.baseline_compatibility_mappings'',\n   ''private.baseline_compatibility_versions'',\n   ''private.curriculum_work_holds'',\n   ''private.learning_answer_receipts'',\n   ''private.learning_session_item_option_orders'',\n   ''private.mastery_form_selection_bindings'',\n   ''private.teacher_feedback_drafts'',\n   ''private.teacher_feedback_receipts'',\n   ''public.academic_mastery_policy_activation'',\n   ''public.academic_mastery_policy_versions'',\n   ''public.academic_years'',\n   ''public.assessment_blueprint_items'',\n   ''public.assessment_blueprints'',\n   ''public.assessment_form_items'',\n   ''public.assessment_forms'',\n   ''public.assessment_policy_bindings'',\n   ''public.assessment_pool_curriculum_reconciliations'',\n   ''public.assessment_pool_items'',\n   ''public.assessment_pools'',\n   ''public.attempts'',\n   ''public.chapter_mastery_states'',\n   ''public.chapter_review_cycles'',\n   ''public.chapter_review_item_exposures'',\n   ''public.chapter_review_requirements'',\n   ''public.chapter_review_sessions'',\n   ''public.classes'',\n   ''public.curriculum_reconciliation_runs'',\n   ''public.curriculum_release_gate_checks'',\n   ''public.curriculum_release_item_families'',\n   ''public.curriculum_release_outcomes'',\n   ''public.curriculum_release_reconciliations'',\n   ''public.curriculum_release_skills'',\n   ''public.curriculum_release_units'',\n   ''public.curriculum_releases'',\n   ''public.institutional_class_enrollments'',\n   ''public.institutional_memberships'',\n   ''public.item_answer_keys'',\n   ''public.item_families'',\n   ''public.item_family_curriculum_reconciliations'',\n   ''public.item_misconception_mappings'',\n   ''public.item_options'',\n   ''public.item_versions'',\n   ''public.items'',\n   ''public.learning_assessed_audio'',\n   ''public.learning_audio_deliveries'',\n   ''public.learning_model_configurations'',\n   ''public.learning_model_runtime_bindings'',\n   ''public.learning_response_drafts'',\n   ''public.learning_session_items'',\n   ''public.learning_sessions'',\n   ''public.learning_source_family_exposures'',\n   ''public.learning_task_set_versions'',\n   ''public.legacy_learning_blueprint_mappings'',\n   ''public.mastery_check_attempts'',\n   ''public.misconceptions'',\n   ''public.profiles'',\n   ''public.recommendation_events'',\n   ''public.remediation_events'',\n   ''public.resource_assignment_events'',\n   ''public.resource_assignment_recipients'',\n   ''public.resource_assignments'',\n   ''public.runtime_builds'',\n   ''public.schools'',\n   ''public.student_item_exposure_events'',\n   ''public.student_skill_mastery_by_release'',\n   ''public.subject_programs'',\n   ''public.subjects'',\n   ''public.supplementary_resource_events'',\n   ''public.supplementary_resource_versions'',\n   ''public.teacher_assignments'',\n   ''public.teacher_subject_authorizations'',\n   ''public.teacher_task_deliveries'',\n   ''public.teacher_task_delivery_cancellations'',\n   ''public.teacher_task_delivery_events'',\n   ''public.teacher_task_delivery_recipients'',\n   ''public.teacher_task_drafts'',\n   ''public.teacher_task_response_files'',\n   ''public.teacher_task_review_drafts'',\n   ''public.teacher_task_reviews'',\n   ''public.teacher_task_source_files'',\n   ''public.teacher_task_student_work'',\n   ''public.teacher_task_submissions'',\n   ''public.teacher_task_versions'',\n   ''public.teacher_task_work_events'',\n   ''public.unit_material_events'',\n   ''public.unit_material_versions'',\n   ''public.units'',\n   ''public.writing_assignment_events'',\n   ''public.writing_assignment_recipients'',\n   ''public.writing_assignments'',\n   ''public.written_reviews'',\n   ''public.written_submissions'',\n   ''public.written_task_versions'',\n   ''public.written_work'']::text[] LOOP\n   ct_predicate:=CASE ct_relation\n     WHEN ''auth.users'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''people''))::uuid[])$predicate$\n     WHEN ''private.active_curriculum_release_units'' THEN $predicate$ct_row.unit_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''units''))::uuid[])$predicate$\n     WHEN ''private.assessment_presentation_configuration'' THEN $predicate$true$predicate$\n     WHEN ''private.baseline_compatibility_mappings'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''compatMappings''))::uuid[])$predicate$\n     WHEN ''private.baseline_compatibility_versions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''compatVersions''))::uuid[])$predicate$\n     WHEN ''private.curriculum_work_holds'' THEN $predicate$(ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[]) OR ct_row.writing_work_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''work''))::uuid[]))$predicate$\n     WHEN ''private.learning_answer_receipts'' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[])$predicate$\n     WHEN ''private.learning_session_item_option_orders'' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[])$predicate$\n     WHEN ''private.mastery_form_selection_bindings'' THEN $predicate$ct_row.assessment_policy_binding_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''policyBindings''))::uuid[])$predicate$\n     WHEN ''private.teacher_feedback_drafts'' THEN $predicate$ct_row.work_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''work''))::uuid[])$predicate$\n     WHEN ''private.teacher_feedback_receipts'' THEN $predicate$ct_row.work_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''work''))::uuid[])$predicate$\n     WHEN ''public.academic_mastery_policy_activation'' THEN $predicate$true$predicate$\n     WHEN ''public.academic_mastery_policy_versions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''policies''))::uuid[])$predicate$\n     WHEN ''public.academic_years'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''years''))::uuid[])$predicate$\n     WHEN ''public.assessment_blueprint_items'' THEN $predicate$ct_row.assessment_blueprint_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''blueprints''))::uuid[])$predicate$\n     WHEN ''public.assessment_blueprints'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''blueprints''))::uuid[])$predicate$\n     WHEN ''public.assessment_form_items'' THEN $predicate$ct_row.form_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''forms''))::uuid[])$predicate$\n     WHEN ''public.assessment_forms'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''forms''))::uuid[])$predicate$\n     WHEN ''public.assessment_policy_bindings'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''policyBindings''))::uuid[])$predicate$\n     WHEN ''public.assessment_pool_curriculum_reconciliations'' THEN $predicate$(ct_row.reconciliation_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''reconciliations''))::uuid[]) OR ct_row.assessment_pool_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''pools''))::uuid[]))$predicate$\n     WHEN ''public.assessment_pool_items'' THEN $predicate$ct_row.pool_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''pools''))::uuid[])$predicate$\n     WHEN ''public.assessment_pools'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''pools''))::uuid[])$predicate$\n     WHEN ''public.attempts'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''attempts''))::uuid[])$predicate$\n     WHEN ''public.chapter_mastery_states'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''mastery''))::uuid[])$predicate$\n     WHEN ''public.chapter_review_cycles'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''cycles''))::uuid[])$predicate$\n     WHEN ''public.chapter_review_item_exposures'' THEN $predicate$ct_row.chapter_review_session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''reviews''))::uuid[])$predicate$\n     WHEN ''public.chapter_review_requirements'' THEN $predicate$ct_row.chapter_mastery_state_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''mastery''))::uuid[])$predicate$\n     WHEN ''public.chapter_review_sessions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''reviews''))::uuid[])$predicate$\n     WHEN ''public.classes'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''classes''))::uuid[])$predicate$\n     WHEN ''public.curriculum_reconciliation_runs'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''reconciliations''))::uuid[])$predicate$\n     WHEN ''public.curriculum_release_gate_checks'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.curriculum_release_item_families'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.curriculum_release_outcomes'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.curriculum_release_reconciliations'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.curriculum_release_skills'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.curriculum_release_units'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.curriculum_releases'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.institutional_class_enrollments'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''enrollments''))::uuid[])$predicate$\n     WHEN ''public.institutional_memberships'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''memberships''))::uuid[])$predicate$\n     WHEN ''public.item_answer_keys'' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''items''))::uuid[])$predicate$\n     WHEN ''public.item_families'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''families''))::uuid[])$predicate$\n     WHEN ''public.item_family_curriculum_reconciliations'' THEN $predicate$(ct_row.reconciliation_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''reconciliations''))::uuid[]) OR ct_row.item_family_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''families''))::uuid[]))$predicate$\n     WHEN ''public.item_misconception_mappings'' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''items''))::uuid[])$predicate$\n     WHEN ''public.item_options'' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''items''))::uuid[])$predicate$\n     WHEN ''public.item_versions'' THEN $predicate$ct_row.item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''items''))::uuid[])$predicate$\n     WHEN ''public.items'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''items''))::uuid[])$predicate$\n     WHEN ''public.learning_assessed_audio'' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[])$predicate$\n     WHEN ''public.learning_audio_deliveries'' THEN $predicate$ct_row.session_item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessionItems''))::uuid[])$predicate$\n     WHEN ''public.learning_model_configurations'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''models''))::uuid[])$predicate$\n     WHEN ''public.learning_model_runtime_bindings'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.learning_response_drafts'' THEN $predicate$ct_row.session_item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessionItems''))::uuid[])$predicate$\n     WHEN ''public.learning_session_items'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessionItems''))::uuid[])$predicate$\n     WHEN ''public.learning_sessions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[])$predicate$\n     WHEN ''public.learning_source_family_exposures'' THEN $predicate$ct_row.session_item_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessionItems''))::uuid[])$predicate$\n     WHEN ''public.learning_task_set_versions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''tasksets''))::uuid[])$predicate$\n     WHEN ''public.legacy_learning_blueprint_mappings'' THEN $predicate$ct_row.subject_program_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''programs''))::uuid[])$predicate$\n     WHEN ''public.mastery_check_attempts'' THEN $predicate$(ct_row.chapter_mastery_state_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''mastery''))::uuid[]) OR ct_row.learning_session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[]))$predicate$\n     WHEN ''public.misconceptions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''misconceptions''))::uuid[])$predicate$\n     WHEN ''public.profiles'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''people''))::uuid[])$predicate$\n     WHEN ''public.recommendation_events'' THEN $predicate$(ct_row.learning_session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[]) OR ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[]) OR ct_row.attempt_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''attempts''))::uuid[]))$predicate$\n     WHEN ''public.remediation_events'' THEN $predicate$ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[])$predicate$\n     WHEN ''public.resource_assignment_events'' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''resourceAssignments''))::uuid[])$predicate$\n     WHEN ''public.resource_assignment_recipients'' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''resourceAssignments''))::uuid[])$predicate$\n     WHEN ''public.resource_assignments'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''resourceAssignments''))::uuid[])$predicate$\n     WHEN ''public.runtime_builds'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''builds''))::uuid[])$predicate$\n     WHEN ''public.schools'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''schools''))::uuid[])$predicate$\n     WHEN ''public.student_item_exposure_events'' THEN $predicate$(ct_row.session_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''sessions''))::uuid[]) OR ct_row.attempt_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''attempts''))::uuid[]))$predicate$\n     WHEN ''public.student_skill_mastery_by_release'' THEN $predicate$ct_row.curriculum_release_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''releases''))::uuid[])$predicate$\n     WHEN ''public.subject_programs'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''programs''))::uuid[])$predicate$\n     WHEN ''public.subjects'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''subjects''))::uuid[])$predicate$\n     WHEN ''public.supplementary_resource_events'' THEN $predicate$ct_row.version_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''materials''))::uuid[])$predicate$\n     WHEN ''public.supplementary_resource_versions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''materials''))::uuid[])$predicate$\n     WHEN ''public.teacher_assignments'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''assignments''))::uuid[])$predicate$\n     WHEN ''public.teacher_subject_authorizations'' THEN $predicate$(ct_row.teacher_membership_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''teacherMembers''))::uuid[]) AND ct_row.subject_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''subjects''))::uuid[]))$predicate$\n     WHEN ''public.teacher_task_deliveries'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''deliveries''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_delivery_cancellations'' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''deliveries''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_delivery_events'' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''deliveries''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_delivery_recipients'' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''deliveries''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_drafts'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customDrafts''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_response_files'' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''deliveries''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_review_drafts'' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customSubmissions''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_reviews'' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customSubmissions''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_source_files'' THEN $predicate$ct_row.draft_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customDrafts''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_student_work'' THEN $predicate$ct_row.delivery_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''deliveries''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_submissions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customSubmissions''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_versions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customVersions''))::uuid[])$predicate$\n     WHEN ''public.teacher_task_work_events'' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''customSubmissions''))::uuid[])$predicate$\n     WHEN ''public.unit_material_events'' THEN $predicate$ct_row.material_version_id IN (SELECT ct_material.id FROM public.unit_material_versions ct_material WHERE ct_material.subject_program_id=($1->>''programme'')::uuid AND ct_material.unit_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''units''))::uuid[]))$predicate$\n     WHEN ''public.unit_material_versions'' THEN $predicate$ct_row.subject_program_id=($1->>''programme'')::uuid AND ct_row.unit_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''units''))::uuid[])$predicate$\n     WHEN ''public.units'' THEN $predicate$ct_row.subject_program_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''programs''))::uuid[])$predicate$\n     WHEN ''public.writing_assignment_events'' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''writeAssignments''))::uuid[])$predicate$\n     WHEN ''public.writing_assignment_recipients'' THEN $predicate$ct_row.assignment_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''writeAssignments''))::uuid[])$predicate$\n     WHEN ''public.writing_assignments'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''writeAssignments''))::uuid[])$predicate$\n     WHEN ''public.written_reviews'' THEN $predicate$ct_row.submission_id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''submissions''))::uuid[])$predicate$\n     WHEN ''public.written_submissions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''submissions''))::uuid[])$predicate$\n     WHEN ''public.written_task_versions'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''writtenTasks''))::uuid[])$predicate$\n     WHEN ''public.written_work'' THEN $predicate$ct_row.id = ANY(ARRAY(SELECT jsonb_array_elements_text($1->''work''))::uuid[])$predicate$\n     ELSE NULL END;\n   IF ct_predicate IS NULL THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n   ct_projection:=CASE ct_relation\n     WHEN ''auth.users'' THEN ''jsonb_build_object(''''id'''',ct_row.id,''''deleted_at'''',ct_row.deleted_at,''''banned_until'''',ct_row.banned_until)''\n     WHEN ''public.profiles'' THEN ''jsonb_build_object(''''id'''',ct_row.id,''''role'''',ct_row.role,''''account_status'''',ct_row.account_status)''\n     ELSE ''to_jsonb(ct_row)'' END;\n   EXECUTE format(''SELECT coalesce(jsonb_agg(%s ORDER BY (%s)::text COLLATE \"C\"),''''[]''''::jsonb),count(*) FROM %I.%I ct_row WHERE %s'',\n     ct_projection,ct_projection,split_part(ct_relation,''.'',1),split_part(ct_relation,''.'',2),ct_predicate)\n     INTO ct_rows,ct_count USING ct_context;\n   ct_entry:=jsonb_build_object(''relation'',ct_relation,''rowCount'',ct_count,\n     ''sha256'',encode(sha256(convert_to(ct_rows::text,''UTF8'')),''hex''));\n   ct_relations:=ct_relations||jsonb_build_array(ct_entry);\n   IF ct_relation=ANY(ARRAY[\n     ''private.curriculum_work_holds'',\n     ''private.learning_answer_receipts'',\n     ''private.learning_session_item_option_orders'',\n     ''private.mastery_form_selection_bindings'',\n     ''private.teacher_feedback_drafts'',\n     ''private.teacher_feedback_receipts'',\n     ''public.attempts'',\n     ''public.chapter_mastery_states'',\n     ''public.chapter_review_cycles'',\n     ''public.chapter_review_item_exposures'',\n     ''public.chapter_review_requirements'',\n     ''public.chapter_review_sessions'',\n     ''public.learning_assessed_audio'',\n     ''public.learning_audio_deliveries'',\n     ''public.learning_response_drafts'',\n     ''public.learning_session_items'',\n     ''public.learning_sessions'',\n     ''public.learning_source_family_exposures'',\n     ''public.mastery_check_attempts'',\n     ''public.recommendation_events'',\n     ''public.remediation_events'',\n     ''public.student_item_exposure_events'',\n     ''public.student_skill_mastery_by_release'',\n     ''public.teacher_task_reviews'',\n     ''public.teacher_task_student_work'',\n     ''public.teacher_task_submissions'',\n     ''public.teacher_task_work_events'',\n     ''public.written_reviews'',\n     ''public.written_submissions'',\n     ''public.written_work'']::text[]) THEN ct_history:=ct_history||jsonb_build_array(ct_entry); END IF;\n END LOOP;\n SELECT coalesce(jsonb_agg(jsonb_build_object(''enrollmentId'',e.id,\n   ''active'',private.curriculum_transition_context_active(e.id)) ORDER BY e.id),''[]''::jsonb)\n INTO ct_authority FROM public.institutional_class_enrollments e\n WHERE e.id=ANY(ARRAY(SELECT jsonb_array_elements_text(ct_context->''enrollments''))::uuid[]);\n SELECT coalesce(jsonb_agg(jsonb_build_object(''releaseId'',r.id,\n   ''effectiveWindow'',(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)\n     AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date)) ORDER BY r.id),''[]''::jsonb)\n INTO ct_windows FROM public.curriculum_releases r WHERE r.id IN((p_operation->>''fromReleaseId'')::uuid,(p_operation->>''toReleaseId'')::uuid);\n SELECT coalesce(jsonb_agg(jsonb_build_object(''kind'',f.kind,''id'',f.id,''outstanding'',f.upload_lease_until>clock_timestamp())\n   ORDER BY f.kind COLLATE \"C\",f.id),''[]''::jsonb) INTO ct_leases FROM (\n     SELECT ''source''::text kind,f.id,f.upload_lease_until FROM public.teacher_task_source_files f\n       WHERE f.draft_id=ANY(ARRAY(SELECT jsonb_array_elements_text(ct_context->''customDrafts''))::uuid[])\n     UNION ALL SELECT ''response'',f.id,f.upload_lease_until FROM public.teacher_task_response_files f\n       WHERE f.delivery_id=ANY(ARRAY(SELECT jsonb_array_elements_text(ct_context->''deliveries''))::uuid[])) f;\n ct_payload:=jsonb_build_object(''version'',''curriculum-transition-scoped-cas-v2'',''operation'',p_operation,\n   ''observation'',p_observation,''closureIds'',ct_context,''relations'',ct_relations,\n   ''derivedAuthority'',jsonb_build_object(''enrollments'',ct_authority,''releaseWindows'',ct_windows,''uploadLeases'',ct_leases));\n RETURN jsonb_build_object(''sha256'',encode(sha256(convert_to(ct_payload::text,''UTF8'')),''hex''),\n   ''historySha256'',encode(sha256(convert_to(jsonb_build_object(''version'',''curriculum-transition-preview-history-v2'',''relations'',ct_history)::text,''UTF8'')),''hex''),\n   -- Additional internal digests do not alter the existing CAS payload/domain\n   -- or the public preview. Receipt digest_version dispatches their meaning.\n   ''dataSha256'',encode(sha256(convert_to(jsonb_build_object(''version'',''curriculum-transition-scoped-data-v2'',''relations'',ct_relations,\n     ''derivedAuthority'',jsonb_build_object(''enrollments'',ct_authority,''releaseWindows'',ct_windows,''uploadLeases'',ct_leases))::text,''UTF8'')),''hex''),\n   ''preservationHistorySha256'',encode(sha256(convert_to(jsonb_build_object(''version'',''curriculum-transition-scoped-preservation-v2'',''relations'',ct_history)::text,''UTF8'')),''hex''),\n   ''authoritySha256'',encode(sha256(convert_to(jsonb_build_object(''version'',''curriculum-transition-scoped-authority-v2'',\n     ''enrollments'',ct_authority,''releaseWindows'',ct_windows,''uploadLeases'',ct_leases)::text,''UTF8'')),''hex''));\nEND;"}]'::jsonb;
 qc_target jsonb; qc_oid oid; qc_proc pg_catalog.pg_proc%rowtype;
 qc_metadata jsonb; qc_after jsonb; qc_snapshots jsonb:='{}'; qc_snapshot jsonb;
 qc_source_sha text; qc_definition text; qc_position integer; qc_arguments text[]; qc_config text[];
BEGIN
 FOR qc_target IN SELECT value FROM jsonb_array_elements(qc_targets) LOOP
   qc_oid:=to_regprocedure(qc_target->>'target');
   IF qc_oid IS NULL THEN RAISE EXCEPTION 'curriculum_query_cost_target_missing'; END IF;
   SELECT * INTO qc_proc FROM pg_catalog.pg_proc WHERE oid=qc_oid;
   SELECT array_agg(value ORDER BY ordinal) INTO qc_arguments
     FROM jsonb_array_elements_text(qc_target->'argumentNames') WITH ORDINALITY x(value,ordinal);
   SELECT array_agg(value ORDER BY ordinal) INTO qc_config
     FROM jsonb_array_elements_text(qc_target->'configuration') WITH ORDINALITY x(value,ordinal);
   IF pg_get_userbyid(qc_proc.proowner)<>'postgres'
     OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=qc_proc.prolang)<>'plpgsql'
     OR qc_proc.prosecdef OR qc_proc.proisstrict OR qc_proc.proleakproof
     OR qc_proc.provolatile<>'v' OR qc_proc.proparallel<>'u'
     OR qc_proc.proretset OR qc_proc.prokind<>'f' OR qc_proc.prorettype<>'jsonb'::regtype
     OR qc_proc.pronargs<>cardinality(qc_arguments) OR qc_proc.provariadic<>0
     OR EXISTS(SELECT 1 FROM unnest(qc_proc.proargtypes::oid[]) t WHERE t<>'jsonb'::regtype)
     OR qc_proc.proargnames IS DISTINCT FROM qc_arguments
     OR qc_proc.proargmodes IS NOT NULL OR qc_proc.proallargtypes IS NOT NULL
     OR qc_proc.prosupport<>0 OR qc_proc.probin IS NOT NULL
     OR qc_proc.prosqlbody IS NOT NULL OR qc_proc.protrftypes IS NOT NULL
     OR qc_proc.pronargdefaults<>0 OR pg_get_expr(qc_proc.proargdefaults,0) IS NOT NULL
     OR qc_proc.proconfig IS DISTINCT FROM qc_config
     OR qc_proc.procost<>100 OR qc_proc.prorows<>0
     OR qc_proc.proacl IS NULL
     OR (SELECT count(*) FROM aclexplode(qc_proc.proacl))<>1
     OR EXISTS(SELECT 1 FROM aclexplode(qc_proc.proacl) a
       WHERE a.grantee<>qc_proc.proowner OR a.grantor<>qc_proc.proowner
         OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_metadata_drift'; END IF;
   qc_source_sha:=encode(sha256(convert_to(qc_proc.prosrc,'UTF8')),'hex');
   IF qc_source_sha IS DISTINCT FROM qc_target->>'originalSha256'
     AND qc_source_sha IS DISTINCT FROM qc_target->>'patchedSha256'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_source_drift'; END IF;
   qc_metadata:=(to_jsonb(qc_proc)-'prosrc'-'proargdefaults')||
     jsonb_build_object('argumentDefaults',pg_get_expr(qc_proc.proargdefaults,0));
   qc_snapshots:=qc_snapshots||jsonb_build_object(qc_target->>'target',
     jsonb_build_object('oid',qc_oid,'metadata',qc_metadata,'sourceSha256',qc_source_sha));
 END LOOP;
 FOR qc_target IN SELECT value FROM jsonb_array_elements(qc_targets) LOOP
   qc_snapshot:=qc_snapshots->(qc_target->>'target');
   qc_oid:=to_regprocedure(qc_target->>'target');
   IF qc_oid IS DISTINCT FROM (qc_snapshot->>'oid')::oid
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_oid_changed'; END IF;
   SELECT * INTO qc_proc FROM pg_catalog.pg_proc WHERE oid=qc_oid;
   qc_metadata:=(to_jsonb(qc_proc)-'prosrc'-'proargdefaults')||
     jsonb_build_object('argumentDefaults',pg_get_expr(qc_proc.proargdefaults,0));
   IF qc_metadata IS DISTINCT FROM qc_snapshot->'metadata'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_metadata_drift'; END IF;
   qc_source_sha:=encode(sha256(convert_to(qc_proc.prosrc,'UTF8')),'hex');
   IF qc_source_sha IS DISTINCT FROM qc_snapshot->>'sourceSha256'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_source_drift'; END IF;
   IF qc_source_sha=qc_target->>'patchedSha256' THEN CONTINUE; END IF;
   qc_definition:=pg_get_functiondef(qc_oid);
   qc_position:=strpos(qc_definition,E'\nAS ');
   IF qc_position=0 THEN RAISE EXCEPTION 'curriculum_query_cost_definition_shape'; END IF;
   EXECUTE left(qc_definition,qc_position-1)||E'\nAS '||quote_literal(qc_target->>'patchedBody')||';';
   IF to_regprocedure(qc_target->>'target')::oid IS DISTINCT FROM qc_oid
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_oid_changed'; END IF;
   SELECT (to_jsonb(p)-'prosrc'-'proargdefaults')||
     jsonb_build_object('argumentDefaults',pg_get_expr(p.proargdefaults,0))
   INTO qc_after FROM pg_catalog.pg_proc p WHERE p.oid=qc_oid;
   IF qc_after IS DISTINCT FROM qc_metadata
     OR (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_catalog.pg_proc WHERE oid=qc_oid)
       IS DISTINCT FROM qc_target->>'patchedSha256'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_replace_changed_metadata'; END IF;
 END LOOP;
END;$install_curriculum_query_cost$;


-- exact source supabase/proposals/curriculum-transition/first-activation.sql sha256=67af48c08e0d0a01f19a4a7dfee988253fa20ec2ec0a7345e42335555d4ebe95
-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.
-- Build/check: scripts/build-curriculum-first-activation.py --check
-- Install after unchanged eac transition, b01 blank-draft and a23 query-cost proposals.
-- Six additive helpers/RPC; only existing apply_state body gains a first_activation dispatch.
-- No data/status/claim/role/entry-binding/trigger/table mutation during installation.
-- Source supabase/updates/plan.json sha256=abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- Source supabase/baseline/manifest.json sha256=a54b74a7470dcb65d7701b253866ed0d718adfde48cebd4de94e2318d9f45b37
-- Source supabase/baseline/schema.sql sha256=ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- Source supabase/baseline/technical-seed.sql sha256=4a3e08273685ad7fbf878c5a4743845da5f7a70f362fc596ab20e22c75760dc6
-- Source supabase/baseline/source-history-crosswalk.json sha256=fe7c15d49dc00e100538154d2acd8f8ed6bffc42679dff7d7bb5b5cd9c0b8706
-- Source supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql sha256=67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- Source supabase/updates/sql/20261124212613_assignment_activity_summary.sql sha256=297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- Source supabase/updates/sql/20261128130813_exact_number.sql sha256=014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- Source supabase/updates/sql/20261201180239_practice_skill_selection.sql sha256=a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0
-- Source supabase/proposals/baseline-compatibility/schema.sql sha256=eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- Source supabase/proposals/baseline-compatibility/consumers.sql sha256=49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- Source supabase/proposals/baseline-compatibility/erasure.sql sha256=c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- Source supabase/proposals/student-history/history.sql sha256=3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- Source supabase/proposals/curriculum-work/work.sql sha256=ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- Source supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- Source supabase/proposals/curriculum-transition/transition.sql sha256=eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2
-- Source supabase/proposals/curriculum-transition/erasure.sql sha256=9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957
-- Source supabase/proposals/learning-help/empty-draft.sql sha256=b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7
-- Source supabase/proposals/curriculum-transition/query-cost.sql sha256=a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019
-- Template sha256=a8a744ee5aada8d18d741519380ad712d1123ef00348f1e7aa23f9050593c1b2
-- Generator sha256=7bf49c547e3439a9d2350a9548966234ecdbfccfdf561dd2ef58a444cc8e25ad

DO $install_first_activation$
DECLARE specs constant jsonb:='[{"target":"private.curriculum_first_activation_normalize(text,jsonb)","name":"curriculum_first_activation_normalize","schema":"private","types":["text","jsonb"],"argumentNames":["p_action","p_payload"],"returnType":"jsonb","volatility":"i","securityDefiner":false,"configuration":["search_path=\"\""],"new":true,"definition":"-- LOCAL candidate definitions. The builder wraps these in a guarded atomic\n-- installer. No existing curriculum/learner row is changed by installation.\n\nCREATE FUNCTION private.curriculum_first_activation_normalize(p_action text,p_payload jsonb)\nRETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='''' AS $function$\nDECLARE key text; ids text[]; operation jsonb;\nBEGIN\n IF p_action IS NULL OR p_action NOT IN(''preview'',''commit'') OR jsonb_typeof(p_payload) IS DISTINCT FROM ''object''\n   OR octet_length(p_payload::text)>1048576\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF NOT(p_payload ?& ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants''])\n   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN(''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants'',''requestId'',''reason'',''expectedStateSha256''))\n   OR p_payload->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_payload->''direction'' IS DISTINCT FROM ''\"first_activation\"''::jsonb\n   OR p_payload->''targetStatus'' IS DISTINCT FROM ''\"pilot\"''::jsonb\n   OR p_payload->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n FOREACH key IN ARRAY ARRAY[''subjectProgramId'',''toReleaseId''] LOOP\n   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM ''string''\n     OR (p_payload->>key)!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END LOOP;\n IF jsonb_typeof(p_payload->''unitIds'') IS DISTINCT FROM ''array'' THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_array_length(p_payload->''unitIds'') NOT BETWEEN 1 AND 10000\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->''unitIds'') u WHERE jsonb_typeof(u) IS DISTINCT FROM ''string''\n     OR (u#>>''{}'')!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'')\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n SELECT array_agg(lower(u#>>''{}'') ORDER BY lower(u#>>''{}'')) INTO ids FROM jsonb_array_elements(p_payload->''unitIds'') u;\n IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n operation:=jsonb_build_object(''subjectProgramId'',lower(p_payload->>''subjectProgramId''),''fromReleaseId'',NULL,\n   ''toReleaseId'',lower(p_payload->>''toReleaseId''),''unitIds'',to_jsonb(ids),''direction'',''first_activation'',''targetStatus'',''pilot'',''plannedGrants'',''[]''::jsonb);\n IF p_action=''preview'' THEN\n   IF p_payload ?| ARRAY[''requestId'',''reason'',''expectedStateSha256''] THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n ELSE\n   IF NOT(p_payload ?& ARRAY[''requestId'',''reason'',''expectedStateSha256''])\n     OR jsonb_typeof(p_payload->''requestId'') IS DISTINCT FROM ''string'' OR p_payload->>''requestId''!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n     OR jsonb_typeof(p_payload->''reason'') IS DISTINCT FROM ''string'' OR char_length(btrim(p_payload->>''reason'')) NOT BETWEEN 1 AND 2000\n     OR jsonb_typeof(p_payload->''expectedStateSha256'') IS DISTINCT FROM ''string'' OR p_payload->>''expectedStateSha256''!~''^[a-f0-9]{64}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END IF;\n RETURN operation;\nEND;$function$","body":"\nDECLARE key text; ids text[]; operation jsonb;\nBEGIN\n IF p_action IS NULL OR p_action NOT IN(''preview'',''commit'') OR jsonb_typeof(p_payload) IS DISTINCT FROM ''object''\n   OR octet_length(p_payload::text)>1048576\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF NOT(p_payload ?& ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants''])\n   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN(''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants'',''requestId'',''reason'',''expectedStateSha256''))\n   OR p_payload->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_payload->''direction'' IS DISTINCT FROM ''\"first_activation\"''::jsonb\n   OR p_payload->''targetStatus'' IS DISTINCT FROM ''\"pilot\"''::jsonb\n   OR p_payload->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n FOREACH key IN ARRAY ARRAY[''subjectProgramId'',''toReleaseId''] LOOP\n   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM ''string''\n     OR (p_payload->>key)!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END LOOP;\n IF jsonb_typeof(p_payload->''unitIds'') IS DISTINCT FROM ''array'' THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_array_length(p_payload->''unitIds'') NOT BETWEEN 1 AND 10000\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->''unitIds'') u WHERE jsonb_typeof(u) IS DISTINCT FROM ''string''\n     OR (u#>>''{}'')!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'')\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n SELECT array_agg(lower(u#>>''{}'') ORDER BY lower(u#>>''{}'')) INTO ids FROM jsonb_array_elements(p_payload->''unitIds'') u;\n IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n operation:=jsonb_build_object(''subjectProgramId'',lower(p_payload->>''subjectProgramId''),''fromReleaseId'',NULL,\n   ''toReleaseId'',lower(p_payload->>''toReleaseId''),''unitIds'',to_jsonb(ids),''direction'',''first_activation'',''targetStatus'',''pilot'',''plannedGrants'',''[]''::jsonb);\n IF p_action=''preview'' THEN\n   IF p_payload ?| ARRAY[''requestId'',''reason'',''expectedStateSha256''] THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n ELSE\n   IF NOT(p_payload ?& ARRAY[''requestId'',''reason'',''expectedStateSha256''])\n     OR jsonb_typeof(p_payload->''requestId'') IS DISTINCT FROM ''string'' OR p_payload->>''requestId''!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n     OR jsonb_typeof(p_payload->''reason'') IS DISTINCT FROM ''string'' OR char_length(btrim(p_payload->>''reason'')) NOT BETWEEN 1 AND 2000\n     OR jsonb_typeof(p_payload->''expectedStateSha256'') IS DISTINCT FROM ''string'' OR p_payload->>''expectedStateSha256''!~''^[a-f0-9]{64}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END IF;\n RETURN operation;\nEND;","patchedSha256":"ea1408c037c8d1b789b1a76dd9e20ef88df2ade335054a513abc4827fc49d50d","serviceRole":false},{"target":"private.curriculum_first_activation_history_present(jsonb)","name":"curriculum_first_activation_history_present","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"pg_catalog.bool","volatility":"s","securityDefiner":false,"configuration":["search_path=\"\""],"new":true,"definition":"\n\nCREATE FUNCTION private.curriculum_first_activation_history_present(p_operation jsonb)\nRETURNS boolean LANGUAGE plpgsql STABLE SET search_path='''' AS $function$\nDECLARE programme uuid:=(p_operation->>''subjectProgramId'')::uuid; releases uuid[]; units uuid[]; codes text[];\n blueprints uuid[]; items uuid[]; sessions uuid[]; families uuid[];\nBEGIN\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO releases FROM public.curriculum_releases WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO units FROM public.units WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(DISTINCT code),ARRAY[]::text[]) INTO codes FROM(\n   SELECT u.code FROM public.units u WHERE u.id=ANY(units)\n   UNION SELECT ru.unit_code_snapshot FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(releases)) x;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO blueprints FROM public.assessment_blueprints WHERE curriculum_release_id=ANY(releases) OR unit_id=ANY(units);\n SELECT coalesce(array_agg(DISTINCT item_id),ARRAY[]::uuid[]) INTO items FROM public.assessment_blueprint_items WHERE assessment_blueprint_id=ANY(blueprints);\n -- Source-family UUIDs belong to shared stimulus provenance, not assessment\n -- item-family taxonomy. Stay inside the existing105 guarded relations: no\n -- live audio/passage metadata lookup is introduced by this history check.\n SELECT coalesce(array_agg(DISTINCT id),ARRAY[]::uuid[]) INTO families FROM(\n   SELECT t.source_family_id id FROM public.learning_task_set_versions t WHERE t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n   UNION SELECT li.source_family_id_snapshot FROM public.learning_session_items li LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     WHERE li.source_family_id_snapshot IS NOT NULL AND li.item_id=ANY(items)\n       AND(s.id IS NULL OR s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n         OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))) x;\n SELECT coalesce(array_agg(s.id),ARRAY[]::uuid[]) INTO sessions FROM public.learning_sessions s\n WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.assessment_blueprint_id=ANY(blueprints)\n   OR s.governed_unit_id=ANY(units)\n   OR(s.assessment_policy_binding_id IS NULL AND s.unit_code=ANY(codes)\n     AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id)\n       OR s.curriculum_release_id=ANY(releases)));\n IF cardinality(sessions)>0 THEN RETURN true; END IF;\n RETURN EXISTS(SELECT 1 FROM public.attempts a WHERE a.curriculum_release_id=ANY(releases) OR a.assessment_blueprint_id=ANY(blueprints)\n     OR(a.item_id=ANY(items) AND(a.learning_session_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=a.learning_session_id))))\n   OR EXISTS(SELECT 1 FROM public.written_work w WHERE w.subject_program_id=programme OR w.curriculum_release_id=ANY(releases) OR w.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.teacher_task_deliveries d WHERE d.curriculum_release_id=ANY(releases) OR d.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients x JOIN public.writing_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients x JOIN public.resource_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.student_skill_mastery_by_release x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.chapter_mastery_states x WHERE x.curriculum_release_id=ANY(releases)\n     OR(x.unit_code=ANY(codes) AND(x.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=x.curriculum_release_id))))\n   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures x\n     LEFT JOIN public.learning_session_items li ON li.id=x.session_item_id LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     LEFT JOIN public.learning_task_set_versions t ON t.id=x.task_set_version_id\n     WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n       OR t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n       OR((s.id IS NULL OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))\n         AND(x.source_family_id=ANY(families) OR li.item_id=ANY(items))))\n   OR EXISTS(SELECT 1 FROM public.recommendation_events x WHERE x.curriculum_release_id=ANY(releases) OR x.assessment_blueprint_id=ANY(blueprints))\n   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m JOIN private.baseline_compatibility_versions v ON v.id=m.version_id\n     WHERE m.target_release_id=ANY(releases) OR v.source_release_id=ANY(releases) OR v.target_release_id=ANY(releases));\nEND;$function$","body":"\nDECLARE programme uuid:=(p_operation->>''subjectProgramId'')::uuid; releases uuid[]; units uuid[]; codes text[];\n blueprints uuid[]; items uuid[]; sessions uuid[]; families uuid[];\nBEGIN\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO releases FROM public.curriculum_releases WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO units FROM public.units WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(DISTINCT code),ARRAY[]::text[]) INTO codes FROM(\n   SELECT u.code FROM public.units u WHERE u.id=ANY(units)\n   UNION SELECT ru.unit_code_snapshot FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(releases)) x;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO blueprints FROM public.assessment_blueprints WHERE curriculum_release_id=ANY(releases) OR unit_id=ANY(units);\n SELECT coalesce(array_agg(DISTINCT item_id),ARRAY[]::uuid[]) INTO items FROM public.assessment_blueprint_items WHERE assessment_blueprint_id=ANY(blueprints);\n -- Source-family UUIDs belong to shared stimulus provenance, not assessment\n -- item-family taxonomy. Stay inside the existing105 guarded relations: no\n -- live audio/passage metadata lookup is introduced by this history check.\n SELECT coalesce(array_agg(DISTINCT id),ARRAY[]::uuid[]) INTO families FROM(\n   SELECT t.source_family_id id FROM public.learning_task_set_versions t WHERE t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n   UNION SELECT li.source_family_id_snapshot FROM public.learning_session_items li LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     WHERE li.source_family_id_snapshot IS NOT NULL AND li.item_id=ANY(items)\n       AND(s.id IS NULL OR s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n         OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))) x;\n SELECT coalesce(array_agg(s.id),ARRAY[]::uuid[]) INTO sessions FROM public.learning_sessions s\n WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.assessment_blueprint_id=ANY(blueprints)\n   OR s.governed_unit_id=ANY(units)\n   OR(s.assessment_policy_binding_id IS NULL AND s.unit_code=ANY(codes)\n     AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id)\n       OR s.curriculum_release_id=ANY(releases)));\n IF cardinality(sessions)>0 THEN RETURN true; END IF;\n RETURN EXISTS(SELECT 1 FROM public.attempts a WHERE a.curriculum_release_id=ANY(releases) OR a.assessment_blueprint_id=ANY(blueprints)\n     OR(a.item_id=ANY(items) AND(a.learning_session_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=a.learning_session_id))))\n   OR EXISTS(SELECT 1 FROM public.written_work w WHERE w.subject_program_id=programme OR w.curriculum_release_id=ANY(releases) OR w.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.teacher_task_deliveries d WHERE d.curriculum_release_id=ANY(releases) OR d.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients x JOIN public.writing_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients x JOIN public.resource_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.student_skill_mastery_by_release x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.chapter_mastery_states x WHERE x.curriculum_release_id=ANY(releases)\n     OR(x.unit_code=ANY(codes) AND(x.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=x.curriculum_release_id))))\n   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures x\n     LEFT JOIN public.learning_session_items li ON li.id=x.session_item_id LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     LEFT JOIN public.learning_task_set_versions t ON t.id=x.task_set_version_id\n     WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n       OR t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n       OR((s.id IS NULL OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))\n         AND(x.source_family_id=ANY(families) OR li.item_id=ANY(items))))\n   OR EXISTS(SELECT 1 FROM public.recommendation_events x WHERE x.curriculum_release_id=ANY(releases) OR x.assessment_blueprint_id=ANY(blueprints))\n   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m JOIN private.baseline_compatibility_versions v ON v.id=m.version_id\n     WHERE m.target_release_id=ANY(releases) OR v.source_release_id=ANY(releases) OR v.target_release_id=ANY(releases));\nEND;","patchedSha256":"e6736da65ed2240d4121abacf8114df87ae5b22149d13f9669b34a0b1f6ff263","serviceRole":false},{"target":"private.curriculum_first_activation_observe(jsonb)","name":"curriculum_first_activation_observe","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION private.curriculum_first_activation_observe(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE observed jsonb; reasons text[]; programme uuid:=(p_operation->>''subjectProgramId'')::uuid;\n target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];\nBEGIN\n -- Reuse the current a23 scope/content/unfinished-work/provenance assessment.\n -- Only the four checks that inherently require an active source are replaced.\n observed:=private.curriculum_transition_observe(p_operation);\n SELECT coalesce(array_agg(value#>>''{}''),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->''blockingReasons'')\n WHERE value#>>''{}''<>ALL(ARRAY[''release_scope_invalid'',''whole_release_unit_scope_required'',''release_status_invalid'',''active_delivery_claim_invalid'']);\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM programme\n   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p WHERE p.id=programme)\n   OR EXISTS(SELECT 1 FROM public.curriculum_release_units ru JOIN public.units u ON u.id=ru.unit_id WHERE ru.curriculum_release_id=target.id AND u.subject_program_id<>programme)\n THEN reasons:=array_append(reasons,''release_scope_invalid''); END IF;\n IF target.status IS DISTINCT FROM ''draft'' THEN reasons:=array_append(reasons,''release_status_invalid''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,''whole_release_unit_scope_required''); END IF;\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n   WHERE p.id=programme AND p.status=''published'' AND s.status=''published''\n     AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date) AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM public.units u WHERE u.id=ANY(requested) AND u.status<>''published'')\n THEN reasons:=array_append(reasons,''activation_gates_incomplete''); END IF;\n IF EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.subject_program_id=programme\n      AND(r.status IN(''pilot'',''production'',''retired'') OR r.activated_at IS NOT NULL OR r.activated_by IS NOT NULL))\n   OR EXISTS(SELECT 1 FROM private.active_curriculum_release_units a LEFT JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id\n      LEFT JOIN public.units u ON u.id=a.unit_id WHERE r.subject_program_id=programme OR u.subject_program_id=programme)\n   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts r WHERE r.operation->>''subjectProgramId''=programme::text)\n THEN reasons:=array_append(reasons,''first_activation_not_first''); END IF;\n IF private.curriculum_first_activation_history_present(p_operation) THEN reasons:=array_append(reasons,''first_activation_history_present''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(x ORDER BY x),''[]''::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),\n   ''counts'',observed->''counts'',''contexts'',observed->''contexts'',''historicalStudentIds'',observed->''historicalStudentIds'');\nEND;$function$","body":"\nDECLARE observed jsonb; reasons text[]; programme uuid:=(p_operation->>''subjectProgramId'')::uuid;\n target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];\nBEGIN\n -- Reuse the current a23 scope/content/unfinished-work/provenance assessment.\n -- Only the four checks that inherently require an active source are replaced.\n observed:=private.curriculum_transition_observe(p_operation);\n SELECT coalesce(array_agg(value#>>''{}''),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->''blockingReasons'')\n WHERE value#>>''{}''<>ALL(ARRAY[''release_scope_invalid'',''whole_release_unit_scope_required'',''release_status_invalid'',''active_delivery_claim_invalid'']);\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM programme\n   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p WHERE p.id=programme)\n   OR EXISTS(SELECT 1 FROM public.curriculum_release_units ru JOIN public.units u ON u.id=ru.unit_id WHERE ru.curriculum_release_id=target.id AND u.subject_program_id<>programme)\n THEN reasons:=array_append(reasons,''release_scope_invalid''); END IF;\n IF target.status IS DISTINCT FROM ''draft'' THEN reasons:=array_append(reasons,''release_status_invalid''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,''whole_release_unit_scope_required''); END IF;\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n   WHERE p.id=programme AND p.status=''published'' AND s.status=''published''\n     AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date) AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM public.units u WHERE u.id=ANY(requested) AND u.status<>''published'')\n THEN reasons:=array_append(reasons,''activation_gates_incomplete''); END IF;\n IF EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.subject_program_id=programme\n      AND(r.status IN(''pilot'',''production'',''retired'') OR r.activated_at IS NOT NULL OR r.activated_by IS NOT NULL))\n   OR EXISTS(SELECT 1 FROM private.active_curriculum_release_units a LEFT JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id\n      LEFT JOIN public.units u ON u.id=a.unit_id WHERE r.subject_program_id=programme OR u.subject_program_id=programme)\n   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts r WHERE r.operation->>''subjectProgramId''=programme::text)\n THEN reasons:=array_append(reasons,''first_activation_not_first''); END IF;\n IF private.curriculum_first_activation_history_present(p_operation) THEN reasons:=array_append(reasons,''first_activation_history_present''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(x ORDER BY x),''[]''::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),\n   ''counts'',observed->''counts'',''contexts'',observed->''contexts'',''historicalStudentIds'',observed->''historicalStudentIds'');\nEND;","patchedSha256":"59fa49524d5feb541954420843df913a852729f6e2d633056e68efba22608878","serviceRole":false},{"target":"private.curriculum_first_activation_state(jsonb)","name":"curriculum_first_activation_state","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION private.curriculum_first_activation_state(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE facts jsonb;\nBEGIN\n -- A post-pilot observation may correctly report not-first/status blockers.\n -- State capture/finalization never requires the operation to remain ready.\n facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_first_activation_observe(p_operation));\n -- First-ever eligibility correctly becomes false after activation. Publication\n -- and effective-window authority must still be live AFTER the heavy capture,\n -- including when no active enrollment supplies an authority witness.\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n     JOIN public.curriculum_releases r ON r.subject_program_id=p.id\n     WHERE p.id=(p_operation->>''subjectProgramId'')::uuid AND r.id=(p_operation->>''toReleaseId'')::uuid\n       AND p.status=''published'' AND s.status=''published'' AND r.status IN(''draft'',''pilot'')\n       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)\n       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date)\n       AND(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)\n       AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_operation->''unitIds'') AS requested_unit(value)\n     LEFT JOIN public.units u ON u.id=requested_unit.value::uuid\n     WHERE u.id IS NULL OR u.status<>''published'' OR u.subject_program_id<>(p_operation->>''subjectProgramId'')::uuid)\n THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n RETURN jsonb_build_object(''dataSha256'',facts->>''dataSha256'',''historySha256'',facts->>''preservationHistorySha256'',''authoritySha256'',facts->>''authoritySha256'');\nEND;$function$","body":"\nDECLARE facts jsonb;\nBEGIN\n -- A post-pilot observation may correctly report not-first/status blockers.\n -- State capture/finalization never requires the operation to remain ready.\n facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_first_activation_observe(p_operation));\n -- First-ever eligibility correctly becomes false after activation. Publication\n -- and effective-window authority must still be live AFTER the heavy capture,\n -- including when no active enrollment supplies an authority witness.\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n     JOIN public.curriculum_releases r ON r.subject_program_id=p.id\n     WHERE p.id=(p_operation->>''subjectProgramId'')::uuid AND r.id=(p_operation->>''toReleaseId'')::uuid\n       AND p.status=''published'' AND s.status=''published'' AND r.status IN(''draft'',''pilot'')\n       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)\n       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date)\n       AND(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)\n       AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_operation->''unitIds'') AS requested_unit(value)\n     LEFT JOIN public.units u ON u.id=requested_unit.value::uuid\n     WHERE u.id IS NULL OR u.status<>''published'' OR u.subject_program_id<>(p_operation->>''subjectProgramId'')::uuid)\n THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n RETURN jsonb_build_object(''dataSha256'',facts->>''dataSha256'',''historySha256'',facts->>''preservationHistorySha256'',''authoritySha256'',facts->>''authoritySha256'');\nEND;","patchedSha256":"237568084904aa343019406695b70d61317d546cfab073289ae99f2b67ff7973","serviceRole":false},{"target":"private.ct_first_activation_footprint_begin(jsonb,uuid)","name":"ct_first_activation_footprint_begin","schema":"private","types":["jsonb","uuid"],"argumentNames":["p_operation","p_actor"],"returnType":"void","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION private.ct_first_activation_footprint_begin(p_operation jsonb,p_actor uuid)\nRETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; claim record; scope_row jsonb;\nBEGIN\n IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_operation->>''direction''<>''first_activation'' OR p_operation->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_operation->>''targetStatus''<>''pilot'' OR p_operation->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid OR target.status<>''draft''\n   OR target.activated_at IS NOT NULL OR target.activated_by IS NOT NULL OR requested IS NULL OR requested IS DISTINCT FROM actual\n   OR jsonb_array_length(private.curriculum_first_activation_observe(p_operation)->''blockingReasons'')<>0\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();\n DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();\n -- The unchanged private NONNULL permit schema uses target as its internal\n -- from/to sentinel. The public operation retains its genuine NULL source.\n INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)\n VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),''applying'',target.subject_program_id,target.id,target.id,requested,true,clock_timestamp(),repeat(''0'',64))\n ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,\n   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=true,started_at=excluded.started_at,operation_hash=excluded.operation_hash;\n UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-''plannedGrants'') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.ct_footprint_expect(''public.curriculum_releases'',''UPDATE'',to_jsonb(target),to_jsonb(target)||jsonb_build_object(''status'',''pilot'',''activated_by'',p_actor));\n FOR claim IN SELECT ru.unit_id,target.id curriculum_release_id FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=target.id ORDER BY ru.unit_id LOOP\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''INSERT'',NULL,to_jsonb(claim));\n END LOOP;\n scope_row:=jsonb_build_object(''backend_pid'',pg_backend_pid(),''transaction_id'',txid_current(),''from_release_id'',target.id,''to_release_id'',target.id,''from_status'',''draft'',''to_status'',''pilot'');\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''INSERT'',NULL,scope_row);\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''DELETE'',scope_row,NULL);\nEND;$function$","body":"\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; claim record; scope_row jsonb;\nBEGIN\n IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_operation->>''direction''<>''first_activation'' OR p_operation->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_operation->>''targetStatus''<>''pilot'' OR p_operation->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid OR target.status<>''draft''\n   OR target.activated_at IS NOT NULL OR target.activated_by IS NOT NULL OR requested IS NULL OR requested IS DISTINCT FROM actual\n   OR jsonb_array_length(private.curriculum_first_activation_observe(p_operation)->''blockingReasons'')<>0\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();\n DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();\n -- The unchanged private NONNULL permit schema uses target as its internal\n -- from/to sentinel. The public operation retains its genuine NULL source.\n INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)\n VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),''applying'',target.subject_program_id,target.id,target.id,requested,true,clock_timestamp(),repeat(''0'',64))\n ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,\n   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=true,started_at=excluded.started_at,operation_hash=excluded.operation_hash;\n UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-''plannedGrants'') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.ct_footprint_expect(''public.curriculum_releases'',''UPDATE'',to_jsonb(target),to_jsonb(target)||jsonb_build_object(''status'',''pilot'',''activated_by'',p_actor));\n FOR claim IN SELECT ru.unit_id,target.id curriculum_release_id FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=target.id ORDER BY ru.unit_id LOOP\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''INSERT'',NULL,to_jsonb(claim));\n END LOOP;\n scope_row:=jsonb_build_object(''backend_pid'',pg_backend_pid(),''transaction_id'',txid_current(),''from_release_id'',target.id,''to_release_id'',target.id,''from_status'',''draft'',''to_status'',''pilot'');\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''INSERT'',NULL,scope_row);\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''DELETE'',scope_row,NULL);\nEND;","patchedSha256":"74fefef85bb5aec4669dcdba3b7369d6d3d756bcdafcb7f9810b406a3f5a3965","serviceRole":false},{"target":"public.service_curriculum_first_activation(uuid,uuid,text,text,jsonb)","name":"service_curriculum_first_activation","schema":"public","types":["uuid","uuid","text","text","jsonb"],"argumentNames":["p_actor_id","p_auth_session_id","p_aal","p_action","p_payload"],"returnType":"jsonb","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION public.service_curriculum_first_activation(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)\nRETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;\n receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text;\nBEGIN\n IF current_setting(''transaction_isolation'')<>''read committed'' THEN RAISE EXCEPTION ''curriculum_transition_isolation_required''; END IF;\n operation:=private.curriculum_first_activation_normalize(p_action,p_payload);\n IF p_action=''preview'' THEN\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''preview'',''readOnly'',true,''executionAllowed'',false,''stateSha256'',preview->>''sha256'',''historySha256'',preview->>''historySha256'',\n     ''counts'',observed->''counts'',''blockingReasons'',observed->''blockingReasons'',''ready'',jsonb_array_length(observed->''blockingReasons'')=0);\n END IF;\n PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>''subjectProgramId'')::uuid,true);\n PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n request_hash:=encode(sha256(convert_to(jsonb_build_object(''operation'',operation,''expectedStateSha256'',p_payload->>''expectedStateSha256'',''reason'',p_payload->>''reason'')::text,''UTF8'')),''hex'');\n SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>''requestId'')::uuid;\n IF FOUND THEN\n   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION ''curriculum_transition_idempotency_conflict''; END IF;\n   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',true);\n END IF;\n PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);\n observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n before_state:=jsonb_build_object(''dataSha256'',preview->>''dataSha256'',''historySha256'',preview->>''preservationHistorySha256'',''authoritySha256'',preview->>''authoritySha256'');\n IF preview->>''sha256'' IS DISTINCT FROM p_payload->>''expectedStateSha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n IF jsonb_array_length(observed->''blockingReasons'')<>0 THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n PERFORM private.ct_first_activation_footprint_begin(operation,p_actor_id);\n INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)\n VALUES(pg_backend_pid(),txid_current(),(operation->>''toReleaseId'')::uuid,(operation->>''toReleaseId'')::uuid,''draft'',''pilot'');\n UPDATE public.curriculum_releases SET status=''pilot'',activated_by=p_actor_id WHERE id=(operation->>''toReleaseId'')::uuid;\n SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n IF(target_after-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by'']) IS DISTINCT FROM(target_before-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by''])\n   OR target_after->>''activated_by'' IS DISTINCT FROM p_actor_id::text OR target_after->>''activated_at'' IS NULL\n THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n after_state:=private.curriculum_first_activation_state(operation);\n IF after_state->>''authoritySha256'' IS DISTINCT FROM before_state->>''authoritySha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n IF after_state->>''historySha256'' IS DISTINCT FROM before_state->>''historySha256'' THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n PERFORM private.ct_footprint_business_done();\n SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object(''id'',gen_random_uuid(),''actor_id'',p_actor_id,''actor_session_id'',p_auth_session_id,\n   ''request_id'',p_payload->>''requestId'',''request_hash'',request_hash,''operation'',operation-''plannedGrants'',''counts'',observed->''counts'',''before_state_sha256'',preview->>''sha256'',\n   ''post_state_sha256'',after_state->>''dataSha256'',''history_sha256'',after_state->>''historySha256'',''digest_version'',''scoped-v2''));\n PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);\n INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)\n VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)\n   VALUES(receipt.id,(context_row->>''studentId'')::uuid,(context_row->>''enrollmentId'')::uuid,(context_row->>''unitId'')::uuid,NULL,NULL);\n END LOOP;\n FOR student IN SELECT value FROM jsonb_array_elements_text(observed->''historicalStudentIds'') LOOP\n   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN\n     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);\n   END IF;\n END LOOP;\n PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',false);\nEXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION ''curriculum_transition_invalid'';\nEND;$function$","body":"\nDECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;\n receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text;\nBEGIN\n IF current_setting(''transaction_isolation'')<>''read committed'' THEN RAISE EXCEPTION ''curriculum_transition_isolation_required''; END IF;\n operation:=private.curriculum_first_activation_normalize(p_action,p_payload);\n IF p_action=''preview'' THEN\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''preview'',''readOnly'',true,''executionAllowed'',false,''stateSha256'',preview->>''sha256'',''historySha256'',preview->>''historySha256'',\n     ''counts'',observed->''counts'',''blockingReasons'',observed->''blockingReasons'',''ready'',jsonb_array_length(observed->''blockingReasons'')=0);\n END IF;\n PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>''subjectProgramId'')::uuid,true);\n PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n request_hash:=encode(sha256(convert_to(jsonb_build_object(''operation'',operation,''expectedStateSha256'',p_payload->>''expectedStateSha256'',''reason'',p_payload->>''reason'')::text,''UTF8'')),''hex'');\n SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>''requestId'')::uuid;\n IF FOUND THEN\n   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION ''curriculum_transition_idempotency_conflict''; END IF;\n   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',true);\n END IF;\n PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);\n observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n before_state:=jsonb_build_object(''dataSha256'',preview->>''dataSha256'',''historySha256'',preview->>''preservationHistorySha256'',''authoritySha256'',preview->>''authoritySha256'');\n IF preview->>''sha256'' IS DISTINCT FROM p_payload->>''expectedStateSha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n IF jsonb_array_length(observed->''blockingReasons'')<>0 THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n PERFORM private.ct_first_activation_footprint_begin(operation,p_actor_id);\n INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)\n VALUES(pg_backend_pid(),txid_current(),(operation->>''toReleaseId'')::uuid,(operation->>''toReleaseId'')::uuid,''draft'',''pilot'');\n UPDATE public.curriculum_releases SET status=''pilot'',activated_by=p_actor_id WHERE id=(operation->>''toReleaseId'')::uuid;\n SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n IF(target_after-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by'']) IS DISTINCT FROM(target_before-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by''])\n   OR target_after->>''activated_by'' IS DISTINCT FROM p_actor_id::text OR target_after->>''activated_at'' IS NULL\n THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n after_state:=private.curriculum_first_activation_state(operation);\n IF after_state->>''authoritySha256'' IS DISTINCT FROM before_state->>''authoritySha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n IF after_state->>''historySha256'' IS DISTINCT FROM before_state->>''historySha256'' THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n PERFORM private.ct_footprint_business_done();\n SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object(''id'',gen_random_uuid(),''actor_id'',p_actor_id,''actor_session_id'',p_auth_session_id,\n   ''request_id'',p_payload->>''requestId'',''request_hash'',request_hash,''operation'',operation-''plannedGrants'',''counts'',observed->''counts'',''before_state_sha256'',preview->>''sha256'',\n   ''post_state_sha256'',after_state->>''dataSha256'',''history_sha256'',after_state->>''historySha256'',''digest_version'',''scoped-v2''));\n PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);\n INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)\n VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)\n   VALUES(receipt.id,(context_row->>''studentId'')::uuid,(context_row->>''enrollmentId'')::uuid,(context_row->>''unitId'')::uuid,NULL,NULL);\n END LOOP;\n FOR student IN SELECT value FROM jsonb_array_elements_text(observed->''historicalStudentIds'') LOOP\n   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN\n     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);\n   END IF;\n END LOOP;\n PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',false);\nEXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION ''curriculum_transition_invalid'';\nEND;","patchedSha256":"49a1504f58857ec31178c17ae88e5cb8db15543cf0050baa508d96a135a07813","serviceRole":true},{"target":"private.curriculum_transition_apply_state(jsonb)","name":"curriculum_transition_apply_state","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\""],"new":false,"originalSha256":"0155e718f1562b1fb938ffefd71aa3a0c32e88f93be42a102f61c42899fb5596","patchedSha256":"ad6464e1e09c14b158cb3bfb3ee644ca7d011e485d9be9eaf4a8bdc6306d8d43","body":"\nDECLARE ct_facts jsonb;\nBEGIN\n IF p_operation->>''direction''=''first_activation'' THEN RETURN private.curriculum_first_activation_state(p_operation); END IF;\n ct_facts:=private.curriculum_transition_preview_state(p_operation,\n   private.curriculum_transition_observe(p_operation));\n RETURN jsonb_build_object(''dataSha256'',ct_facts->>''dataSha256'',\n   ''historySha256'',ct_facts->>''preservationHistorySha256'',\n   ''authoritySha256'',ct_facts->>''authoritySha256'');\nEND;","serviceRole":false},{"target":"private.curriculum_transition_observe(jsonb)","name":"curriculum_transition_observe","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC"],"new":false,"originalSha256":"03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a","patchedSha256":"03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a","serviceRole":false,"prerequisiteOnly":true},{"target":"private.curriculum_transition_preview_state(jsonb,jsonb)","name":"curriculum_transition_preview_state","schema":"private","types":["jsonb","jsonb"],"argumentNames":["p_operation","p_observation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":false,"originalSha256":"5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8","patchedSha256":"5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8","serviceRole":false,"prerequisiteOnly":true}]'::jsonb; spec jsonb; stage text; proc pg_catalog.pg_proc%rowtype;
 identity oid; original_oid oid; actual jsonb; snapshots jsonb:='{}'; snapshot jsonb;
 source_sha text; expected_types oid[]; expected_names text[]; expected_config text[]; definition text; position integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'curriculum_first_activation_install_owner_required'; END IF;
 FOREACH stage IN ARRAY ARRAY['before','after'] LOOP
   FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
     identity:=to_regprocedure(spec->>'target');
     IF EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname=spec->>'schema' AND p.proname=spec->>'name' AND p.oid<>coalesce(identity,0))
     THEN RAISE EXCEPTION 'curriculum_first_activation_target_metadata_drift'; END IF;
     IF identity IS NULL THEN
       IF stage='before' AND(spec->>'new')::boolean THEN
         snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',NULL));CONTINUE;
       END IF;
       RAISE EXCEPTION 'curriculum_first_activation_target_missing';
     END IF;
     SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
     SELECT array_agg(to_regtype(value)::oid ORDER BY ordinal) INTO expected_types FROM jsonb_array_elements_text(spec->'types') WITH ORDINALITY x(value,ordinal);
     SELECT array_agg(value ORDER BY ordinal) INTO expected_names FROM jsonb_array_elements_text(spec->'argumentNames') WITH ORDINALITY x(value,ordinal);
     SELECT array_agg(value ORDER BY ordinal) INTO expected_config FROM jsonb_array_elements_text(spec->'configuration') WITH ORDINALITY x(value,ordinal);
     IF pg_get_userbyid(proc.proowner)<>'postgres' OR(SELECT lanname FROM pg_catalog.pg_language WHERE oid=proc.prolang)<>'plpgsql'
       OR proc.prokind<>'f' OR proc.proretset OR proc.prorettype<>to_regtype(spec->>'returnType')
       OR proc.prosecdef IS DISTINCT FROM(spec->>'securityDefiner')::boolean OR proc.provolatile::text<>spec->>'volatility'
       OR proc.proparallel<>'u' OR proc.proisstrict OR proc.proleakproof OR proc.provariadic<>0
       OR ARRAY(SELECT unnest(proc.proargtypes::oid[])) IS DISTINCT FROM expected_types OR proc.proargnames IS DISTINCT FROM expected_names
       OR proc.proargmodes IS NOT NULL OR proc.proallargtypes IS NOT NULL OR proc.pronargdefaults<>0 OR pg_get_expr(proc.proargdefaults,0) IS NOT NULL
       OR proc.prosupport<>0 OR proc.probin IS NOT NULL OR proc.prosqlbody IS NOT NULL OR proc.protrftypes IS NOT NULL
       OR proc.proconfig IS DISTINCT FROM expected_config OR proc.procost<>100 OR proc.prorows<>0 OR proc.proacl IS NULL
       OR(SELECT count(*) FROM aclexplode(proc.proacl))<>(CASE WHEN(spec->>'serviceRole')::boolean THEN 2 ELSE 1 END)
       OR EXISTS(SELECT 1 FROM aclexplode(proc.proacl) a WHERE a.grantor<>proc.proowner OR a.privilege_type<>'EXECUTE' OR a.is_grantable
          OR NOT(a.grantee=proc.proowner OR((spec->>'serviceRole')::boolean AND a.grantee='service_role'::regrole)))
     THEN RAISE EXCEPTION 'curriculum_first_activation_target_metadata_drift'; END IF;
     source_sha:=encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex');
     IF source_sha IS DISTINCT FROM spec->>'patchedSha256' AND NOT(stage='before' AND NOT(spec->>'new')::boolean AND source_sha=spec->>'originalSha256')
     THEN RAISE EXCEPTION 'curriculum_first_activation_target_source_drift'; END IF;
     actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
     IF stage='before' THEN snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',identity,'metadata',actual,'sourceSha256',source_sha));
     ELSE
       snapshot:=snapshots->(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF original_oid IS NOT NULL AND(identity<>original_oid OR actual IS DISTINCT FROM snapshot->'metadata')
       THEN RAISE EXCEPTION 'curriculum_first_activation_target_replace_changed_metadata'; END IF;
     END IF;
   END LOOP;
   IF stage='before' THEN
     FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
       snapshot:=snapshots->(spec->>'target');identity:=to_regprocedure(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF identity IS DISTINCT FROM original_oid THEN RAISE EXCEPTION 'curriculum_first_activation_target_oid_changed'; END IF;
       IF identity IS NULL THEN
         EXECUTE spec->>'definition';
         EXECUTE 'REVOKE ALL ON FUNCTION '||(spec->>'target')||' FROM PUBLIC,anon,authenticated,service_role';
         IF(spec->>'serviceRole')::boolean THEN EXECUTE 'GRANT EXECUTE ON FUNCTION '||(spec->>'target')||' TO service_role'; END IF;
       ELSIF snapshot->>'sourceSha256' IS DISTINCT FROM spec->>'patchedSha256' THEN
         SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
         actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
         IF actual IS DISTINCT FROM snapshot->'metadata' OR encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex') IS DISTINCT FROM snapshot->>'sourceSha256'
         THEN RAISE EXCEPTION 'curriculum_first_activation_target_source_drift'; END IF;
         definition:=pg_get_functiondef(identity);position:=strpos(definition,E'\nAS ');
         IF position=0 THEN RAISE EXCEPTION 'curriculum_first_activation_definition_shape'; END IF;
         EXECUTE left(definition,position-1)||E'\nAS '||quote_literal(spec->>'body')||';';
       END IF;
     END LOOP;
   END IF;
 END LOOP;
END;$install_first_activation$;


-- exact source supabase/proposals/curriculum-transition/promotion.sql sha256=eb1be16fd25a24e0b558a8df5ba2e3452773f314146997e51265188f78613a2e
-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.
-- Build/check: scripts/build-curriculum-promotion.py --check
-- Install after unchanged eac + b01 + a23 + 67af first-activation proposals.
-- Six additive helpers/RPC; only lifecycle guard, footprint guard and apply_state bodies change.
-- Atomic existing pilot blueprint status + same release promotion; external SME gate is mandatory.
-- No business data, role, entry binding, trigger or table mutation during installation.
-- Source supabase/updates/plan.json sha256=abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- Source supabase/baseline/manifest.json sha256=a54b74a7470dcb65d7701b253866ed0d718adfde48cebd4de94e2318d9f45b37
-- Source supabase/baseline/schema.sql sha256=ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- Source supabase/baseline/technical-seed.sql sha256=4a3e08273685ad7fbf878c5a4743845da5f7a70f362fc596ab20e22c75760dc6
-- Source supabase/baseline/source-history-crosswalk.json sha256=fe7c15d49dc00e100538154d2acd8f8ed6bffc42679dff7d7bb5b5cd9c0b8706
-- Source supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql sha256=67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- Source supabase/updates/sql/20261124212613_assignment_activity_summary.sql sha256=297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- Source supabase/updates/sql/20261128130813_exact_number.sql sha256=014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- Source supabase/updates/sql/20261201180239_practice_skill_selection.sql sha256=a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0
-- Source supabase/proposals/baseline-compatibility/schema.sql sha256=eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- Source supabase/proposals/baseline-compatibility/consumers.sql sha256=49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- Source supabase/proposals/baseline-compatibility/erasure.sql sha256=c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- Source supabase/proposals/student-history/history.sql sha256=3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- Source supabase/proposals/curriculum-work/work.sql sha256=ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- Source supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- Source supabase/proposals/curriculum-transition/transition.sql sha256=eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2
-- Source supabase/proposals/curriculum-transition/erasure.sql sha256=9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957
-- Source supabase/proposals/learning-help/empty-draft.sql sha256=b01baf8fa7484cff7a6ae50767a9f17f9e7cfe7ce18295eeec8ee5a04347cff7
-- Source supabase/proposals/curriculum-transition/query-cost.sql sha256=a23b05c795fb68ba8faa87730ae5c3b2e829d89456e375d9f8088d257c45b019
-- Source scripts/build-curriculum-first-activation.py sha256=7bf49c547e3439a9d2350a9548966234ecdbfccfdf561dd2ef58a444cc8e25ad
-- Source supabase/proposals/curriculum-transition/first-activation.template.sql sha256=a8a744ee5aada8d18d741519380ad712d1123ef00348f1e7aa23f9050593c1b2
-- Source supabase/proposals/curriculum-transition/first-activation.sql sha256=67af48c08e0d0a01f19a4a7dfee988253fa20ec2ec0a7345e42335555d4ebe95
-- Template sha256=28885814c98f8709055531521926d992de48ab67e1c9bf4ffa1e953a63c75b2c
-- Generator sha256=932bad5881752c7f183c01ca8d300c86533f8d2fa0014bac6434a926ba16680d

DO $install_promotion$
DECLARE specs constant jsonb:='[{"target":"private.curriculum_promotion_normalize(text,jsonb)","name":"curriculum_promotion_normalize","schema":"private","types":["text","jsonb"],"argumentNames":["p_action","p_payload"],"returnType":"jsonb","volatility":"i","securityDefiner":false,"configuration":["search_path=\"\""],"new":true,"definition":"-- LOCAL same-release promotion candidate. The builder wraps these definitions\n-- in an atomic drift-guarded installer; installation changes no business row.\n\nCREATE FUNCTION private.curriculum_promotion_normalize(p_action text,p_payload jsonb)\nRETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='''' AS $function$\nDECLARE key text; ids text[]; operation jsonb;\nBEGIN\n IF p_action IS NULL OR p_action NOT IN(''preview'',''commit'') OR jsonb_typeof(p_payload) IS DISTINCT FROM ''object''\n   OR octet_length(p_payload::text)>1048576\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF NOT(p_payload ?& ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants''])\n   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN(''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants'',''requestId'',''reason'',''expectedStateSha256''))\n   OR p_payload->''direction'' IS DISTINCT FROM ''\"promotion\"''::jsonb\n   OR p_payload->''targetStatus'' IS DISTINCT FROM ''\"production\"''::jsonb\n   OR p_payload->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n FOREACH key IN ARRAY ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId''] LOOP\n   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM ''string''\n     OR (p_payload->>key)!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END LOOP;\n IF (p_payload->>''fromReleaseId'')::uuid IS DISTINCT FROM (p_payload->>''toReleaseId'')::uuid THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_typeof(p_payload->''unitIds'') IS DISTINCT FROM ''array'' THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_array_length(p_payload->''unitIds'') NOT BETWEEN 1 AND 10000\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->''unitIds'') u WHERE jsonb_typeof(u) IS DISTINCT FROM ''string''\n     OR (u#>>''{}'')!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'')\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n SELECT array_agg(lower(u#>>''{}'') ORDER BY lower(u#>>''{}'')) INTO ids FROM jsonb_array_elements(p_payload->''unitIds'') u;\n IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n operation:=jsonb_build_object(''subjectProgramId'',lower(p_payload->>''subjectProgramId''),''fromReleaseId'',lower(p_payload->>''fromReleaseId''),\n   ''toReleaseId'',lower(p_payload->>''toReleaseId''),''unitIds'',to_jsonb(ids),''direction'',''promotion'',''targetStatus'',''production'',''plannedGrants'',''[]''::jsonb);\n IF p_action=''preview'' THEN\n   IF p_payload ?| ARRAY[''requestId'',''reason'',''expectedStateSha256''] THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n ELSE\n   IF NOT(p_payload ?& ARRAY[''requestId'',''reason'',''expectedStateSha256''])\n     OR jsonb_typeof(p_payload->''requestId'') IS DISTINCT FROM ''string'' OR p_payload->>''requestId''!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n     OR jsonb_typeof(p_payload->''reason'') IS DISTINCT FROM ''string'' OR char_length(btrim(p_payload->>''reason'')) NOT BETWEEN 1 AND 2000\n     OR jsonb_typeof(p_payload->''expectedStateSha256'') IS DISTINCT FROM ''string'' OR p_payload->>''expectedStateSha256''!~''^[a-f0-9]{64}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END IF;\n RETURN operation;\nEND;$function$","body":"\nDECLARE key text; ids text[]; operation jsonb;\nBEGIN\n IF p_action IS NULL OR p_action NOT IN(''preview'',''commit'') OR jsonb_typeof(p_payload) IS DISTINCT FROM ''object''\n   OR octet_length(p_payload::text)>1048576\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF NOT(p_payload ?& ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants''])\n   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN(''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants'',''requestId'',''reason'',''expectedStateSha256''))\n   OR p_payload->''direction'' IS DISTINCT FROM ''\"promotion\"''::jsonb\n   OR p_payload->''targetStatus'' IS DISTINCT FROM ''\"production\"''::jsonb\n   OR p_payload->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n FOREACH key IN ARRAY ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId''] LOOP\n   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM ''string''\n     OR (p_payload->>key)!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END LOOP;\n IF (p_payload->>''fromReleaseId'')::uuid IS DISTINCT FROM (p_payload->>''toReleaseId'')::uuid THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_typeof(p_payload->''unitIds'') IS DISTINCT FROM ''array'' THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_array_length(p_payload->''unitIds'') NOT BETWEEN 1 AND 10000\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->''unitIds'') u WHERE jsonb_typeof(u) IS DISTINCT FROM ''string''\n     OR (u#>>''{}'')!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'')\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n SELECT array_agg(lower(u#>>''{}'') ORDER BY lower(u#>>''{}'')) INTO ids FROM jsonb_array_elements(p_payload->''unitIds'') u;\n IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n operation:=jsonb_build_object(''subjectProgramId'',lower(p_payload->>''subjectProgramId''),''fromReleaseId'',lower(p_payload->>''fromReleaseId''),\n   ''toReleaseId'',lower(p_payload->>''toReleaseId''),''unitIds'',to_jsonb(ids),''direction'',''promotion'',''targetStatus'',''production'',''plannedGrants'',''[]''::jsonb);\n IF p_action=''preview'' THEN\n   IF p_payload ?| ARRAY[''requestId'',''reason'',''expectedStateSha256''] THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n ELSE\n   IF NOT(p_payload ?& ARRAY[''requestId'',''reason'',''expectedStateSha256''])\n     OR jsonb_typeof(p_payload->''requestId'') IS DISTINCT FROM ''string'' OR p_payload->>''requestId''!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n     OR jsonb_typeof(p_payload->''reason'') IS DISTINCT FROM ''string'' OR char_length(btrim(p_payload->>''reason'')) NOT BETWEEN 1 AND 2000\n     OR jsonb_typeof(p_payload->''expectedStateSha256'') IS DISTINCT FROM ''string'' OR p_payload->>''expectedStateSha256''!~''^[a-f0-9]{64}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END IF;\n RETURN operation;\nEND;","patchedSha256":"557ca58bedec3796707c53dc162b0f9ff085831bbd1a9f9244a682e1469eb541","originalSha256":"557ca58bedec3796707c53dc162b0f9ff085831bbd1a9f9244a682e1469eb541","serviceRole":false,"prerequisiteOnly":false},{"target":"private.curriculum_promotion_ready(jsonb,text)","name":"curriculum_promotion_ready","schema":"private","types":["jsonb","text"],"argumentNames":["p_operation","p_status"],"returnType":"pg_catalog.bool","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\n-- Read-only readiness for the real pre/post status. A complete active pilot\n-- header set is promoted in place; parallel production variants are forbidden.\n-- The original release activation and deferred frozen-content triggers remain\n-- independently enabled and execute on the actual status changes.\nCREATE FUNCTION private.curriculum_promotion_ready(p_operation jsonb,p_status text)\nRETURNS boolean LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];\n required_gates text[]:=ARRAY[''official_programme_identified'',''normative_sources_registered'',''outcomes_reconciled'',''skills_mapped'',''assessment_scope_bound'',''content_qa_passed'',''external_sme_approved''];\nBEGIN\n IF p_status IS NULL OR p_status NOT IN(''pilot'',''production'') THEN RETURN false; END IF;\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid\n   OR target.status IS DISTINCT FROM p_status OR target.activated_at IS NULL OR requested IS NULL OR requested IS DISTINCT FROM actual\n   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n     WHERE p.id=target.subject_program_id AND p.status=''published'' AND s.status=''published''\n       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)\n       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM unnest(requested) AS requested_unit(value) LEFT JOIN public.units u ON u.id=requested_unit.value\n     WHERE u.id IS NULL OR u.status<>''published'' OR u.subject_program_id IS DISTINCT FROM target.subject_program_id)\n   OR(target.effective_from IS NOT NULL AND target.effective_from>clock_timestamp()::date)\n   OR(target.effective_to IS NOT NULL AND target.effective_to<clock_timestamp()::date)\n THEN RETURN false; END IF;\n IF EXISTS(SELECT 1 FROM unnest(required_gates) AS required_gate(value) WHERE NOT EXISTS(\n     SELECT 1 FROM public.curriculum_release_gate_checks g WHERE g.curriculum_release_id=target.id AND g.gate_code=required_gate.value AND g.status=''passed''))\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id)\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=target.id)\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_item_families WHERE curriculum_release_id=target.id)\n   OR(SELECT count(*) FROM public.curriculum_release_reconciliations rr JOIN public.curriculum_reconciliation_runs r ON r.id=rr.reconciliation_id AND r.unit_id=rr.unit_id\n     WHERE rr.curriculum_release_id=target.id AND r.status=''complete'')<>cardinality(requested)\n   OR EXISTS(SELECT 1 FROM unnest(requested) AS requested_unit(value) CROSS JOIN(VALUES(''diagnostic''),(''practice''),(''mastery_check'')) AS required_purpose(value)\n     WHERE(SELECT count(*) FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.unit_id=requested_unit.value\n       AND b.purpose=required_purpose.value AND b.status=p_status)<>1)\n   OR EXISTS(SELECT 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status IN(''pilot'',''production'')\n     AND(b.status<>p_status OR NOT(b.unit_id=ANY(requested)) OR b.published_at IS NULL))\n   OR EXISTS(SELECT 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status IN(''pilot'',''production'')\n     GROUP BY b.unit_id,b.purpose HAVING count(*)<>1)\n THEN RETURN false; END IF;\n RETURN true;\nEND;$function$","body":"\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];\n required_gates text[]:=ARRAY[''official_programme_identified'',''normative_sources_registered'',''outcomes_reconciled'',''skills_mapped'',''assessment_scope_bound'',''content_qa_passed'',''external_sme_approved''];\nBEGIN\n IF p_status IS NULL OR p_status NOT IN(''pilot'',''production'') THEN RETURN false; END IF;\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid\n   OR target.status IS DISTINCT FROM p_status OR target.activated_at IS NULL OR requested IS NULL OR requested IS DISTINCT FROM actual\n   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n     WHERE p.id=target.subject_program_id AND p.status=''published'' AND s.status=''published''\n       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)\n       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM unnest(requested) AS requested_unit(value) LEFT JOIN public.units u ON u.id=requested_unit.value\n     WHERE u.id IS NULL OR u.status<>''published'' OR u.subject_program_id IS DISTINCT FROM target.subject_program_id)\n   OR(target.effective_from IS NOT NULL AND target.effective_from>clock_timestamp()::date)\n   OR(target.effective_to IS NOT NULL AND target.effective_to<clock_timestamp()::date)\n THEN RETURN false; END IF;\n IF EXISTS(SELECT 1 FROM unnest(required_gates) AS required_gate(value) WHERE NOT EXISTS(\n     SELECT 1 FROM public.curriculum_release_gate_checks g WHERE g.curriculum_release_id=target.id AND g.gate_code=required_gate.value AND g.status=''passed''))\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id)\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=target.id)\n   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_item_families WHERE curriculum_release_id=target.id)\n   OR(SELECT count(*) FROM public.curriculum_release_reconciliations rr JOIN public.curriculum_reconciliation_runs r ON r.id=rr.reconciliation_id AND r.unit_id=rr.unit_id\n     WHERE rr.curriculum_release_id=target.id AND r.status=''complete'')<>cardinality(requested)\n   OR EXISTS(SELECT 1 FROM unnest(requested) AS requested_unit(value) CROSS JOIN(VALUES(''diagnostic''),(''practice''),(''mastery_check'')) AS required_purpose(value)\n     WHERE(SELECT count(*) FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.unit_id=requested_unit.value\n       AND b.purpose=required_purpose.value AND b.status=p_status)<>1)\n   OR EXISTS(SELECT 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status IN(''pilot'',''production'')\n     AND(b.status<>p_status OR NOT(b.unit_id=ANY(requested)) OR b.published_at IS NULL))\n   OR EXISTS(SELECT 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status IN(''pilot'',''production'')\n     GROUP BY b.unit_id,b.purpose HAVING count(*)<>1)\n THEN RETURN false; END IF;\n RETURN true;\nEND;","patchedSha256":"9c49b60ae390aa243b27af5f75b6f2652cddaf1315891249e3a3556ab85740bf","originalSha256":"9c49b60ae390aa243b27af5f75b6f2652cddaf1315891249e3a3556ab85740bf","serviceRole":false,"prerequisiteOnly":false},{"target":"private.curriculum_promotion_observe(jsonb)","name":"curriculum_promotion_observe","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION private.curriculum_promotion_observe(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE observed jsonb; reasons text[]; target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; active uuid[];\nBEGIN\n observed:=private.curriculum_transition_observe(p_operation);\n -- Source replacement, migration and unfinished-work disposition do not occur\n -- for this same-release operation. Retain their measured counts, all original\n -- contexts/history and every unrelated provenance/content/mapping blocker.\n SELECT coalesce(array_agg(value#>>''{}''),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->''blockingReasons'')\n WHERE value#>>''{}''<>ALL(ARRAY[''release_scope_invalid'',''release_status_invalid'',''activation_gates_incomplete'',\n   ''unfinished_work_requires_disposition'',''outstanding_upload_lease'',''target_prerequisite_unresolved'']);\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n SELECT array_agg(unit_id ORDER BY unit_id) INTO active FROM private.active_curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.id IS DISTINCT FROM(p_operation->>''fromReleaseId'')::uuid\n   OR target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid\n THEN reasons:=array_append(reasons,''release_scope_invalid''); END IF;\n IF target.status IS DISTINCT FROM ''pilot'' THEN reasons:=array_append(reasons,''release_status_invalid''); END IF;\n IF target.activated_at IS NULL THEN reasons:=array_append(reasons,''incomplete_activation_metadata''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,''whole_release_unit_scope_required''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM active THEN reasons:=array_append(reasons,''active_delivery_claim_invalid''); END IF;\n IF NOT private.curriculum_promotion_ready(p_operation,coalesce(target.status,''''))\n THEN reasons:=array_append(reasons,''activation_gates_incomplete''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(x ORDER BY x),''[]''::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),\n   ''counts'',observed->''counts'',''contexts'',observed->''contexts'',''historicalStudentIds'',observed->''historicalStudentIds'');\nEND;$function$","body":"\nDECLARE observed jsonb; reasons text[]; target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; active uuid[];\nBEGIN\n observed:=private.curriculum_transition_observe(p_operation);\n -- Source replacement, migration and unfinished-work disposition do not occur\n -- for this same-release operation. Retain their measured counts, all original\n -- contexts/history and every unrelated provenance/content/mapping blocker.\n SELECT coalesce(array_agg(value#>>''{}''),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->''blockingReasons'')\n WHERE value#>>''{}''<>ALL(ARRAY[''release_scope_invalid'',''release_status_invalid'',''activation_gates_incomplete'',\n   ''unfinished_work_requires_disposition'',''outstanding_upload_lease'',''target_prerequisite_unresolved'']);\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n SELECT array_agg(unit_id ORDER BY unit_id) INTO active FROM private.active_curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.id IS DISTINCT FROM(p_operation->>''fromReleaseId'')::uuid\n   OR target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid\n THEN reasons:=array_append(reasons,''release_scope_invalid''); END IF;\n IF target.status IS DISTINCT FROM ''pilot'' THEN reasons:=array_append(reasons,''release_status_invalid''); END IF;\n IF target.activated_at IS NULL THEN reasons:=array_append(reasons,''incomplete_activation_metadata''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,''whole_release_unit_scope_required''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM active THEN reasons:=array_append(reasons,''active_delivery_claim_invalid''); END IF;\n IF NOT private.curriculum_promotion_ready(p_operation,coalesce(target.status,''''))\n THEN reasons:=array_append(reasons,''activation_gates_incomplete''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(x ORDER BY x),''[]''::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),\n   ''counts'',observed->''counts'',''contexts'',observed->''contexts'',''historicalStudentIds'',observed->''historicalStudentIds'');\nEND;","patchedSha256":"5323c9dc9de2fc76a1ee242ba890a082c0a4bb9f4e2f4479b374b6d5ef932818","originalSha256":"5323c9dc9de2fc76a1ee242ba890a082c0a4bb9f4e2f4479b374b6d5ef932818","serviceRole":false,"prerequisiteOnly":false},{"target":"private.curriculum_promotion_state(jsonb)","name":"curriculum_promotion_state","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION private.curriculum_promotion_state(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE facts jsonb; status text;\nBEGIN\n -- Post-promotion observation correctly reports release_status_invalid. State\n -- capture never requires the operation to remain in its pre-promotion phase.\n facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_promotion_observe(p_operation));\n SELECT r.status INTO status FROM public.curriculum_releases r WHERE r.id=(p_operation->>''toReleaseId'')::uuid;\n -- Recheck live publication, all original production gates including SME and\n -- effective windows AFTER heavy capture, even for an empty/inactive roster.\n IF NOT private.curriculum_promotion_ready(p_operation,status) THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n RETURN jsonb_build_object(''dataSha256'',facts->>''dataSha256'',''historySha256'',facts->>''preservationHistorySha256'',''authoritySha256'',facts->>''authoritySha256'');\nEND;$function$","body":"\nDECLARE facts jsonb; status text;\nBEGIN\n -- Post-promotion observation correctly reports release_status_invalid. State\n -- capture never requires the operation to remain in its pre-promotion phase.\n facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_promotion_observe(p_operation));\n SELECT r.status INTO status FROM public.curriculum_releases r WHERE r.id=(p_operation->>''toReleaseId'')::uuid;\n -- Recheck live publication, all original production gates including SME and\n -- effective windows AFTER heavy capture, even for an empty/inactive roster.\n IF NOT private.curriculum_promotion_ready(p_operation,status) THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n RETURN jsonb_build_object(''dataSha256'',facts->>''dataSha256'',''historySha256'',facts->>''preservationHistorySha256'',''authoritySha256'',facts->>''authoritySha256'');\nEND;","patchedSha256":"b13abc2851f70bc1da0b0e4905f6131ca74b42affc5a05f430b5b6dc1a029712","originalSha256":"b13abc2851f70bc1da0b0e4905f6131ca74b42affc5a05f430b5b6dc1a029712","serviceRole":false,"prerequisiteOnly":false},{"target":"private.ct_promotion_footprint_begin(jsonb)","name":"ct_promotion_footprint_begin","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"void","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION private.ct_promotion_footprint_begin(p_operation jsonb)\nRETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; active uuid[]; claim record; blueprint record; scope_row jsonb;\nBEGIN\n IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_operation->>''direction''<>''promotion'' OR p_operation->>''fromReleaseId'' IS DISTINCT FROM p_operation->>''toReleaseId''\n   OR p_operation->>''targetStatus''<>''production'' OR p_operation->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n SELECT array_agg(unit_id ORDER BY unit_id) INTO active FROM private.active_curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid OR target.status<>''pilot'' OR target.activated_at IS NULL\n   OR requested IS NULL OR requested IS DISTINCT FROM actual OR requested IS DISTINCT FROM active\n   OR jsonb_array_length(private.curriculum_promotion_observe(p_operation)->''blockingReasons'')<>0\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();\n DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();\n INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)\n VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),''applying'',target.subject_program_id,target.id,target.id,requested,false,clock_timestamp(),repeat(''0'',64))\n ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,\n   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=false,started_at=excluded.started_at,operation_hash=excluded.operation_hash;\n UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-''plannedGrants'') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n -- No blueprint mask is introduced: status is the sole permitted difference.\n FOR blueprint IN SELECT b.* FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status=''pilot'' ORDER BY b.id LOOP\n   PERFORM private.ct_footprint_expect(''public.assessment_blueprints'',''UPDATE'',to_jsonb(blueprint),to_jsonb(blueprint)||jsonb_build_object(''status'',''production''));\n END LOOP;\n PERFORM private.ct_footprint_expect(''public.curriculum_releases'',''UPDATE'',to_jsonb(target),to_jsonb(target)||jsonb_build_object(''status'',''production''));\n FOR claim IN SELECT a.* FROM private.active_curriculum_release_units a WHERE a.curriculum_release_id=target.id ORDER BY a.unit_id LOOP\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''DELETE'',to_jsonb(claim),NULL);\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''INSERT'',NULL,to_jsonb(claim));\n END LOOP;\n scope_row:=jsonb_build_object(''backend_pid'',pg_backend_pid(),''transaction_id'',txid_current(),''from_release_id'',target.id,''to_release_id'',target.id,''from_status'',''pilot'',''to_status'',''production'');\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''INSERT'',NULL,scope_row);\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''DELETE'',scope_row,NULL);\nEND;$function$","body":"\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; active uuid[]; claim record; blueprint record; scope_row jsonb;\nBEGIN\n IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_operation->>''direction''<>''promotion'' OR p_operation->>''fromReleaseId'' IS DISTINCT FROM p_operation->>''toReleaseId''\n   OR p_operation->>''targetStatus''<>''production'' OR p_operation->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n SELECT array_agg(unit_id ORDER BY unit_id) INTO active FROM private.active_curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid OR target.status<>''pilot'' OR target.activated_at IS NULL\n   OR requested IS NULL OR requested IS DISTINCT FROM actual OR requested IS DISTINCT FROM active\n   OR jsonb_array_length(private.curriculum_promotion_observe(p_operation)->''blockingReasons'')<>0\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();\n DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();\n INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)\n VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),''applying'',target.subject_program_id,target.id,target.id,requested,false,clock_timestamp(),repeat(''0'',64))\n ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,\n   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=false,started_at=excluded.started_at,operation_hash=excluded.operation_hash;\n UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-''plannedGrants'') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n -- No blueprint mask is introduced: status is the sole permitted difference.\n FOR blueprint IN SELECT b.* FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status=''pilot'' ORDER BY b.id LOOP\n   PERFORM private.ct_footprint_expect(''public.assessment_blueprints'',''UPDATE'',to_jsonb(blueprint),to_jsonb(blueprint)||jsonb_build_object(''status'',''production''));\n END LOOP;\n PERFORM private.ct_footprint_expect(''public.curriculum_releases'',''UPDATE'',to_jsonb(target),to_jsonb(target)||jsonb_build_object(''status'',''production''));\n FOR claim IN SELECT a.* FROM private.active_curriculum_release_units a WHERE a.curriculum_release_id=target.id ORDER BY a.unit_id LOOP\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''DELETE'',to_jsonb(claim),NULL);\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''INSERT'',NULL,to_jsonb(claim));\n END LOOP;\n scope_row:=jsonb_build_object(''backend_pid'',pg_backend_pid(),''transaction_id'',txid_current(),''from_release_id'',target.id,''to_release_id'',target.id,''from_status'',''pilot'',''to_status'',''production'');\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''INSERT'',NULL,scope_row);\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''DELETE'',scope_row,NULL);\nEND;","patchedSha256":"449fe70efba220b8ca9f84f311f6c04ec3a117a497c2bd7adc18652eb9a3717c","originalSha256":"449fe70efba220b8ca9f84f311f6c04ec3a117a497c2bd7adc18652eb9a3717c","serviceRole":false,"prerequisiteOnly":false},{"target":"public.service_curriculum_promotion(uuid,uuid,text,text,jsonb)","name":"service_curriculum_promotion","schema":"public","types":["uuid","uuid","text","text","jsonb"],"argumentNames":["p_actor_id","p_auth_session_id","p_aal","p_action","p_payload"],"returnType":"jsonb","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":true,"definition":"\n\nCREATE FUNCTION public.service_curriculum_promotion(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)\nRETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;\n receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text; mapping uuid;\nBEGIN\n IF current_setting(''transaction_isolation'')<>''read committed'' THEN RAISE EXCEPTION ''curriculum_transition_isolation_required''; END IF;\n operation:=private.curriculum_promotion_normalize(p_action,p_payload);\n IF p_action=''preview'' THEN\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   observed:=private.curriculum_promotion_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''preview'',''readOnly'',true,''executionAllowed'',false,''stateSha256'',preview->>''sha256'',''historySha256'',preview->>''historySha256'',\n     ''counts'',observed->''counts'',''blockingReasons'',observed->''blockingReasons'',''ready'',jsonb_array_length(observed->''blockingReasons'')=0);\n END IF;\n PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>''subjectProgramId'')::uuid,true);\n PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n request_hash:=encode(sha256(convert_to(jsonb_build_object(''operation'',operation,''expectedStateSha256'',p_payload->>''expectedStateSha256'',''reason'',p_payload->>''reason'')::text,''UTF8'')),''hex'');\n SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>''requestId'')::uuid;\n IF FOUND THEN\n   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION ''curriculum_transition_idempotency_conflict''; END IF;\n   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',true);\n END IF;\n PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);\n -- Ordinary programme writers are already excluded. Refuse raw tuple-locking\n -- readers before any header write, instead of waiting in the UPDATE itself.\n PERFORM 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=(operation->>''toReleaseId'')::uuid ORDER BY b.id FOR UPDATE NOWAIT;\n observed:=private.curriculum_promotion_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n before_state:=jsonb_build_object(''dataSha256'',preview->>''dataSha256'',''historySha256'',preview->>''preservationHistorySha256'',''authoritySha256'',preview->>''authoritySha256'');\n IF preview->>''sha256'' IS DISTINCT FROM p_payload->>''expectedStateSha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n IF jsonb_array_length(observed->''blockingReasons'')<>0 THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n PERFORM private.ct_promotion_footprint_begin(operation);\n INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)\n VALUES(pg_backend_pid(),txid_current(),(operation->>''toReleaseId'')::uuid,(operation->>''toReleaseId'')::uuid,''pilot'',''production'');\n UPDATE public.assessment_blueprints SET status=''production'' WHERE curriculum_release_id=(operation->>''toReleaseId'')::uuid AND status=''pilot'';\n UPDATE public.curriculum_releases SET status=''production'' WHERE id=(operation->>''toReleaseId'')::uuid;\n SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n IF(target_after-ARRAY[''status'',''updated_at'']) IS DISTINCT FROM(target_before-ARRAY[''status'',''updated_at''])\n THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n after_state:=private.curriculum_promotion_state(operation);\n IF after_state->>''authoritySha256'' IS DISTINCT FROM before_state->>''authoritySha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n IF after_state->>''historySha256'' IS DISTINCT FROM before_state->>''historySha256'' THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n -- Unchanged native and enrollment-specific compatibility results must remain\n -- usable through the effective consumer, not merely byte-identical in storage.\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   IF context_row->>''sourceSessionId'' IS NOT NULL AND private.scoped_chapter_baseline(\n     (context_row->>''studentId'')::uuid,(operation->>''toReleaseId'')::uuid,\n     (context_row->>''unitId'')::uuid,(context_row->>''enrollmentId'')::uuid)\n       IS DISTINCT FROM(context_row->>''sourceSessionId'')::uuid\n   THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n END LOOP;\n PERFORM private.ct_footprint_business_done();\n SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object(''id'',gen_random_uuid(),''actor_id'',p_actor_id,''actor_session_id'',p_auth_session_id,\n   ''request_id'',p_payload->>''requestId'',''request_hash'',request_hash,''operation'',operation-''plannedGrants'',''counts'',observed->''counts'',''before_state_sha256'',preview->>''sha256'',\n   ''post_state_sha256'',after_state->>''dataSha256'',''history_sha256'',after_state->>''historySha256'',''digest_version'',''scoped-v2''));\n PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);\n INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)\n VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   SELECT m.id INTO mapping FROM private.baseline_compatibility_mappings m WHERE m.student_id=(context_row->>''studentId'')::uuid\n     AND m.enrollment_id=(context_row->>''enrollmentId'')::uuid AND m.target_release_id=(operation->>''toReleaseId'')::uuid\n     AND m.unit_id=(context_row->>''unitId'')::uuid AND m.status=''active'';\n   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)\n   VALUES(receipt.id,(context_row->>''studentId'')::uuid,(context_row->>''enrollmentId'')::uuid,(context_row->>''unitId'')::uuid,(context_row->>''sourceSessionId'')::uuid,mapping);\n END LOOP;\n FOR student IN SELECT value FROM jsonb_array_elements_text(observed->''historicalStudentIds'') LOOP\n   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN\n     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);\n   END IF;\n END LOOP;\n PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',false);\nEXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION ''curriculum_transition_busy'' USING ERRCODE=''55P03'';\n WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION ''curriculum_transition_invalid'';\nEND;$function$","body":"\nDECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;\n receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text; mapping uuid;\nBEGIN\n IF current_setting(''transaction_isolation'')<>''read committed'' THEN RAISE EXCEPTION ''curriculum_transition_isolation_required''; END IF;\n operation:=private.curriculum_promotion_normalize(p_action,p_payload);\n IF p_action=''preview'' THEN\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   observed:=private.curriculum_promotion_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''preview'',''readOnly'',true,''executionAllowed'',false,''stateSha256'',preview->>''sha256'',''historySha256'',preview->>''historySha256'',\n     ''counts'',observed->''counts'',''blockingReasons'',observed->''blockingReasons'',''ready'',jsonb_array_length(observed->''blockingReasons'')=0);\n END IF;\n PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>''subjectProgramId'')::uuid,true);\n PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n request_hash:=encode(sha256(convert_to(jsonb_build_object(''operation'',operation,''expectedStateSha256'',p_payload->>''expectedStateSha256'',''reason'',p_payload->>''reason'')::text,''UTF8'')),''hex'');\n SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>''requestId'')::uuid;\n IF FOUND THEN\n   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION ''curriculum_transition_idempotency_conflict''; END IF;\n   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',true);\n END IF;\n PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);\n -- Ordinary programme writers are already excluded. Refuse raw tuple-locking\n -- readers before any header write, instead of waiting in the UPDATE itself.\n PERFORM 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=(operation->>''toReleaseId'')::uuid ORDER BY b.id FOR UPDATE NOWAIT;\n observed:=private.curriculum_promotion_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n before_state:=jsonb_build_object(''dataSha256'',preview->>''dataSha256'',''historySha256'',preview->>''preservationHistorySha256'',''authoritySha256'',preview->>''authoritySha256'');\n IF preview->>''sha256'' IS DISTINCT FROM p_payload->>''expectedStateSha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n IF jsonb_array_length(observed->''blockingReasons'')<>0 THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n PERFORM private.ct_promotion_footprint_begin(operation);\n INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)\n VALUES(pg_backend_pid(),txid_current(),(operation->>''toReleaseId'')::uuid,(operation->>''toReleaseId'')::uuid,''pilot'',''production'');\n UPDATE public.assessment_blueprints SET status=''production'' WHERE curriculum_release_id=(operation->>''toReleaseId'')::uuid AND status=''pilot'';\n UPDATE public.curriculum_releases SET status=''production'' WHERE id=(operation->>''toReleaseId'')::uuid;\n SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n IF(target_after-ARRAY[''status'',''updated_at'']) IS DISTINCT FROM(target_before-ARRAY[''status'',''updated_at''])\n THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n after_state:=private.curriculum_promotion_state(operation);\n IF after_state->>''authoritySha256'' IS DISTINCT FROM before_state->>''authoritySha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n IF after_state->>''historySha256'' IS DISTINCT FROM before_state->>''historySha256'' THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n -- Unchanged native and enrollment-specific compatibility results must remain\n -- usable through the effective consumer, not merely byte-identical in storage.\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   IF context_row->>''sourceSessionId'' IS NOT NULL AND private.scoped_chapter_baseline(\n     (context_row->>''studentId'')::uuid,(operation->>''toReleaseId'')::uuid,\n     (context_row->>''unitId'')::uuid,(context_row->>''enrollmentId'')::uuid)\n       IS DISTINCT FROM(context_row->>''sourceSessionId'')::uuid\n   THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n END LOOP;\n PERFORM private.ct_footprint_business_done();\n SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object(''id'',gen_random_uuid(),''actor_id'',p_actor_id,''actor_session_id'',p_auth_session_id,\n   ''request_id'',p_payload->>''requestId'',''request_hash'',request_hash,''operation'',operation-''plannedGrants'',''counts'',observed->''counts'',''before_state_sha256'',preview->>''sha256'',\n   ''post_state_sha256'',after_state->>''dataSha256'',''history_sha256'',after_state->>''historySha256'',''digest_version'',''scoped-v2''));\n PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);\n INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)\n VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   SELECT m.id INTO mapping FROM private.baseline_compatibility_mappings m WHERE m.student_id=(context_row->>''studentId'')::uuid\n     AND m.enrollment_id=(context_row->>''enrollmentId'')::uuid AND m.target_release_id=(operation->>''toReleaseId'')::uuid\n     AND m.unit_id=(context_row->>''unitId'')::uuid AND m.status=''active'';\n   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)\n   VALUES(receipt.id,(context_row->>''studentId'')::uuid,(context_row->>''enrollmentId'')::uuid,(context_row->>''unitId'')::uuid,(context_row->>''sourceSessionId'')::uuid,mapping);\n END LOOP;\n FOR student IN SELECT value FROM jsonb_array_elements_text(observed->''historicalStudentIds'') LOOP\n   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN\n     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);\n   END IF;\n END LOOP;\n PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',false);\nEXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION ''curriculum_transition_busy'' USING ERRCODE=''55P03'';\n WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION ''curriculum_transition_invalid'';\nEND;","patchedSha256":"0b19b5dcb3a672830af90dd2ca89f9072665dc5abbac740e78006d4ee807b09f","originalSha256":"0b19b5dcb3a672830af90dd2ca89f9072665dc5abbac740e78006d4ee807b09f","serviceRole":true,"prerequisiteOnly":false},{"target":"private.guard_curriculum_transition_status()","name":"guard_curriculum_transition_status","schema":"private","types":[],"argumentNames":[],"returnType":"trigger","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\""],"new":false,"definition":"\n\nCREATE OR REPLACE FUNCTION private.guard_curriculum_transition_status()\nRETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' AS $function$\nDECLARE permit private.curriculum_transition_scopes%rowtype; ct_status_changed boolean;\n ct_window_changed boolean; ct_stamp_changed boolean; ct_ever_activated boolean;\nBEGIN\n IF TG_OP=''INSERT'' THEN\n   IF NEW.activated_at IS NOT NULL OR NEW.activated_by IS NOT NULL\n   THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n   RETURN NEW;\n END IF;\n ct_status_changed:=NEW.status IS DISTINCT FROM OLD.status;\n ct_window_changed:=(NEW.effective_from,NEW.effective_to) IS DISTINCT FROM (OLD.effective_from,OLD.effective_to);\n ct_stamp_changed:=(NEW.activated_at,NEW.activated_by) IS DISTINCT FROM (OLD.activated_at,OLD.activated_by);\n ct_ever_activated:=OLD.activated_at IS NOT NULL OR OLD.status IN (''pilot'',''production'',''retired'');\n IF ct_ever_activated AND (ct_window_changed OR ct_stamp_changed)\n THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n IF NOT ct_status_changed THEN\n   IF ct_stamp_changed OR (ct_window_changed AND OLD.status<>''draft'')\n   THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n   RETURN NEW;\n END IF;\n SELECT * INTO permit FROM private.curriculum_transition_scopes cs\n WHERE cs.backend_pid=pg_backend_pid() AND cs.transaction_id=txid_current();\n IF NOT FOUND OR NOT (\n   (NEW.id=permit.from_release_id AND OLD.status=permit.from_status AND NEW.status=''retired'')\n   OR (NEW.id=permit.to_release_id AND OLD.status IN (''draft'',''retired'') AND NEW.status=permit.to_status)\n   OR (permit.from_release_id=permit.to_release_id AND NEW.id=permit.to_release_id\n     AND permit.from_status=''pilot'' AND permit.to_status=''production'' AND OLD.status=''pilot'' AND NEW.status=''production''))\n THEN RAISE EXCEPTION ''curriculum_transition_direct_status_forbidden''; END IF;\n -- Draft dates are prepared before preview. This status executor changes no\n -- effective window. First activation metadata can be stamped only on entry\n -- from an unactivated draft; the original activation trigger runs after this\n -- guard and supplies activated_at. Unknown older activation stays unknown.\n IF ct_window_changed OR (ct_stamp_changed AND NOT\n   (NEW.id=permit.to_release_id AND OLD.status=''draft'' AND OLD.activated_at IS NULL\n    AND NEW.status=permit.to_status))\n   OR (NEW.id=permit.to_release_id AND OLD.status=''retired'' AND OLD.activated_at IS NULL)\n   OR (NEW.id=permit.to_release_id AND OLD.status=''draft'' AND (OLD.activated_at IS NOT NULL OR OLD.activated_by IS NOT NULL))\n THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n RETURN NEW;\nEND;$function$","body":"\nDECLARE permit private.curriculum_transition_scopes%rowtype; ct_status_changed boolean;\n ct_window_changed boolean; ct_stamp_changed boolean; ct_ever_activated boolean;\nBEGIN\n IF TG_OP=''INSERT'' THEN\n   IF NEW.activated_at IS NOT NULL OR NEW.activated_by IS NOT NULL\n   THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n   RETURN NEW;\n END IF;\n ct_status_changed:=NEW.status IS DISTINCT FROM OLD.status;\n ct_window_changed:=(NEW.effective_from,NEW.effective_to) IS DISTINCT FROM (OLD.effective_from,OLD.effective_to);\n ct_stamp_changed:=(NEW.activated_at,NEW.activated_by) IS DISTINCT FROM (OLD.activated_at,OLD.activated_by);\n ct_ever_activated:=OLD.activated_at IS NOT NULL OR OLD.status IN (''pilot'',''production'',''retired'');\n IF ct_ever_activated AND (ct_window_changed OR ct_stamp_changed)\n THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n IF NOT ct_status_changed THEN\n   IF ct_stamp_changed OR (ct_window_changed AND OLD.status<>''draft'')\n   THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n   RETURN NEW;\n END IF;\n SELECT * INTO permit FROM private.curriculum_transition_scopes cs\n WHERE cs.backend_pid=pg_backend_pid() AND cs.transaction_id=txid_current();\n IF NOT FOUND OR NOT (\n   (NEW.id=permit.from_release_id AND OLD.status=permit.from_status AND NEW.status=''retired'')\n   OR (NEW.id=permit.to_release_id AND OLD.status IN (''draft'',''retired'') AND NEW.status=permit.to_status)\n   OR (permit.from_release_id=permit.to_release_id AND NEW.id=permit.to_release_id\n     AND permit.from_status=''pilot'' AND permit.to_status=''production'' AND OLD.status=''pilot'' AND NEW.status=''production''))\n THEN RAISE EXCEPTION ''curriculum_transition_direct_status_forbidden''; END IF;\n -- Draft dates are prepared before preview. This status executor changes no\n -- effective window. First activation metadata can be stamped only on entry\n -- from an unactivated draft; the original activation trigger runs after this\n -- guard and supplies activated_at. Unknown older activation stays unknown.\n IF ct_window_changed OR (ct_stamp_changed AND NOT\n   (NEW.id=permit.to_release_id AND OLD.status=''draft'' AND OLD.activated_at IS NULL\n    AND NEW.status=permit.to_status))\n   OR (NEW.id=permit.to_release_id AND OLD.status=''retired'' AND OLD.activated_at IS NULL)\n   OR (NEW.id=permit.to_release_id AND OLD.status=''draft'' AND (OLD.activated_at IS NOT NULL OR OLD.activated_by IS NOT NULL))\n THEN RAISE EXCEPTION ''curriculum_transition_lifecycle_metadata_forbidden''; END IF;\n RETURN NEW;\nEND;","patchedSha256":"f1f0b557d7dfdb74adf826d36d723f3a363afc36025bc153ae6dc706c7fbe418","originalSha256":"b71701ebb1785a15e9fc5023fff302935af523b2d9018ded6cc62805b5102eaa","serviceRole":false,"prerequisiteOnly":false},{"target":"private.ct_footprint_guard(text,text,jsonb,jsonb,text)","name":"ct_footprint_guard","schema":"private","types":["text","text","jsonb","jsonb","text"],"argumentNames":["p_relation","p_op","p_old","p_new","p_stage"],"returnType":"pg_catalog.bool","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\""],"new":false,"definition":"\n\n-- Called by the mandatory statement/before-row/after-row coordination triggers\n-- on all 105 relations. TRUE is a narrow APPLY footprint exemption from the\n-- ordinary deletion/routing global-X fallback, never from held-key checking.\nCREATE OR REPLACE FUNCTION private.ct_footprint_guard(p_relation text,p_op text,p_old jsonb,p_new jsonb,p_stage text)\nRETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' AS $function$\nDECLARE marker private.ct_footprint_transactions%rowtype; fingerprint text; mapping_link text;\nBEGIN\n SELECT * INTO marker FROM private.ct_footprint_transactions t\n WHERE t.backend_pid=pg_backend_pid() AND t.transaction_id=txid_current();\n IF NOT FOUND THEN RETURN false; END IF;\n IF coalesce(p_stage,'''') NOT IN (''statement'',''before'',''after'') OR marker.phase=''sealed''\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF marker.phase=''applying'' THEN\n   IF NOT ((p_relation=''public.curriculum_releases'' AND p_op=''UPDATE'')\n     OR (p_relation=''public.assessment_blueprints'' AND p_op=''UPDATE''\n       AND marker.from_release_id=marker.to_release_id AND NOT marker.target_first_activation)\n     OR (p_relation=''private.active_curriculum_release_units'' AND p_op IN (''INSERT'',''DELETE''))\n     OR (p_relation IN (''private.baseline_compatibility_mappings'',''private.baseline_compatibility_events'') AND p_op=''INSERT'')\n     OR (p_relation=''private.curriculum_transition_scopes'' AND p_op IN (''INSERT'',''DELETE'')))\n   THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n ELSIF marker.phase=''metadata'' THEN\n   IF p_relation NOT IN (''private.curriculum_transition_receipts'',''private.curriculum_transition_participants'') OR p_op<>''INSERT''\n   THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n ELSE RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_stage=''statement'' THEN RETURN true; END IF;\n fingerprint:=private.ct_footprint_row_hash(p_relation,p_op,p_old,p_new);\n IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()\n   AND p.transaction_id=txid_current() AND p.relation_name=p_relation AND p.operation=p_op\n   AND p.row_hash=fingerprint AND p.observed<p.expected)\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_relation=''public.curriculum_releases'' AND p_stage=''after'' AND marker.target_first_activation\n   AND p_new->>''id''=marker.to_release_id::text\n   AND (p_new->>''activated_at'')::timestamptz IS DISTINCT FROM transaction_timestamp()\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_stage=''after'' AND p_relation IN (''private.baseline_compatibility_mappings'',\n   ''private.baseline_compatibility_events'',''private.curriculum_transition_receipts'')\n   AND ((p_new->>''created_at'')::timestamptz IS NULL\n     OR (p_new->>''created_at'')::timestamptz<marker.started_at\n     OR (p_new->>''created_at'')::timestamptz>clock_timestamp())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_relation=''private.baseline_compatibility_events'' THEN\n   mapping_link:=private.ct_footprint_digest(jsonb_build_object(''mappingId'',p_new->''mapping_id''));\n   IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_mapping_links l\n     WHERE l.backend_pid=pg_backend_pid() AND l.transaction_id=txid_current()\n       AND l.mapping_hash=mapping_link AND NOT l.event_seen)\n     OR NOT EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m\n       WHERE m.id=(p_new->>''mapping_id'')::uuid AND m.version_id=(p_new->>''version_id'')::uuid)\n   THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n END IF;\n IF p_stage=''after'' THEN\n   UPDATE private.ct_footprint_permits SET observed=observed+1\n   WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND relation_name=p_relation\n     AND operation=p_op AND row_hash=fingerprint AND observed<expected;\n   IF NOT FOUND THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n   IF p_relation=''private.baseline_compatibility_mappings'' THEN\n     INSERT INTO private.ct_footprint_mapping_links(backend_pid,transaction_id,mapping_hash)\n     VALUES(pg_backend_pid(),txid_current(),private.ct_footprint_digest(jsonb_build_object(''mappingId'',p_new->''id'')));\n   ELSIF p_relation=''private.baseline_compatibility_events'' THEN\n     UPDATE private.ct_footprint_mapping_links SET event_seen=true\n     WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND mapping_hash=mapping_link AND NOT event_seen;\n     IF NOT FOUND THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n   END IF;\n END IF;\n RETURN true;\nEND;$function$","body":"\nDECLARE marker private.ct_footprint_transactions%rowtype; fingerprint text; mapping_link text;\nBEGIN\n SELECT * INTO marker FROM private.ct_footprint_transactions t\n WHERE t.backend_pid=pg_backend_pid() AND t.transaction_id=txid_current();\n IF NOT FOUND THEN RETURN false; END IF;\n IF coalesce(p_stage,'''') NOT IN (''statement'',''before'',''after'') OR marker.phase=''sealed''\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF marker.phase=''applying'' THEN\n   IF NOT ((p_relation=''public.curriculum_releases'' AND p_op=''UPDATE'')\n     OR (p_relation=''public.assessment_blueprints'' AND p_op=''UPDATE''\n       AND marker.from_release_id=marker.to_release_id AND NOT marker.target_first_activation)\n     OR (p_relation=''private.active_curriculum_release_units'' AND p_op IN (''INSERT'',''DELETE''))\n     OR (p_relation IN (''private.baseline_compatibility_mappings'',''private.baseline_compatibility_events'') AND p_op=''INSERT'')\n     OR (p_relation=''private.curriculum_transition_scopes'' AND p_op IN (''INSERT'',''DELETE'')))\n   THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n ELSIF marker.phase=''metadata'' THEN\n   IF p_relation NOT IN (''private.curriculum_transition_receipts'',''private.curriculum_transition_participants'') OR p_op<>''INSERT''\n   THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n ELSE RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_stage=''statement'' THEN RETURN true; END IF;\n fingerprint:=private.ct_footprint_row_hash(p_relation,p_op,p_old,p_new);\n IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_permits p WHERE p.backend_pid=pg_backend_pid()\n   AND p.transaction_id=txid_current() AND p.relation_name=p_relation AND p.operation=p_op\n   AND p.row_hash=fingerprint AND p.observed<p.expected)\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_relation=''public.curriculum_releases'' AND p_stage=''after'' AND marker.target_first_activation\n   AND p_new->>''id''=marker.to_release_id::text\n   AND (p_new->>''activated_at'')::timestamptz IS DISTINCT FROM transaction_timestamp()\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_stage=''after'' AND p_relation IN (''private.baseline_compatibility_mappings'',\n   ''private.baseline_compatibility_events'',''private.curriculum_transition_receipts'')\n   AND ((p_new->>''created_at'')::timestamptz IS NULL\n     OR (p_new->>''created_at'')::timestamptz<marker.started_at\n     OR (p_new->>''created_at'')::timestamptz>clock_timestamp())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_relation=''private.baseline_compatibility_events'' THEN\n   mapping_link:=private.ct_footprint_digest(jsonb_build_object(''mappingId'',p_new->''mapping_id''));\n   IF NOT EXISTS(SELECT 1 FROM private.ct_footprint_mapping_links l\n     WHERE l.backend_pid=pg_backend_pid() AND l.transaction_id=txid_current()\n       AND l.mapping_hash=mapping_link AND NOT l.event_seen)\n     OR NOT EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m\n       WHERE m.id=(p_new->>''mapping_id'')::uuid AND m.version_id=(p_new->>''version_id'')::uuid)\n   THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n END IF;\n IF p_stage=''after'' THEN\n   UPDATE private.ct_footprint_permits SET observed=observed+1\n   WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND relation_name=p_relation\n     AND operation=p_op AND row_hash=fingerprint AND observed<expected;\n   IF NOT FOUND THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n   IF p_relation=''private.baseline_compatibility_mappings'' THEN\n     INSERT INTO private.ct_footprint_mapping_links(backend_pid,transaction_id,mapping_hash)\n     VALUES(pg_backend_pid(),txid_current(),private.ct_footprint_digest(jsonb_build_object(''mappingId'',p_new->''id'')));\n   ELSIF p_relation=''private.baseline_compatibility_events'' THEN\n     UPDATE private.ct_footprint_mapping_links SET event_seen=true\n     WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current() AND mapping_hash=mapping_link AND NOT event_seen;\n     IF NOT FOUND THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n   END IF;\n END IF;\n RETURN true;\nEND;","patchedSha256":"438c61d2b67efdeed77c24f4ca119f79d3709bc17a55d04902a502196179b973","originalSha256":"624a395cf48abc21bd56a886b4df34e8d07356f87184b5a29ac6c330cc6353d0","serviceRole":false,"prerequisiteOnly":false},{"target":"private.curriculum_transition_apply_state(jsonb)","name":"curriculum_transition_apply_state","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\""],"new":false,"definition":"\n\nCREATE OR REPLACE FUNCTION private.curriculum_transition_apply_state(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' AS $function$\nDECLARE ct_facts jsonb;\nBEGIN\n IF p_operation->>''direction''=''promotion'' THEN RETURN private.curriculum_promotion_state(p_operation); END IF;\n IF p_operation->>''direction''=''first_activation'' THEN RETURN private.curriculum_first_activation_state(p_operation); END IF;\n ct_facts:=private.curriculum_transition_preview_state(p_operation,\n   private.curriculum_transition_observe(p_operation));\n RETURN jsonb_build_object(''dataSha256'',ct_facts->>''dataSha256'',\n   ''historySha256'',ct_facts->>''preservationHistorySha256'',\n   ''authoritySha256'',ct_facts->>''authoritySha256'');\nEND;$function$","body":"\nDECLARE ct_facts jsonb;\nBEGIN\n IF p_operation->>''direction''=''promotion'' THEN RETURN private.curriculum_promotion_state(p_operation); END IF;\n IF p_operation->>''direction''=''first_activation'' THEN RETURN private.curriculum_first_activation_state(p_operation); END IF;\n ct_facts:=private.curriculum_transition_preview_state(p_operation,\n   private.curriculum_transition_observe(p_operation));\n RETURN jsonb_build_object(''dataSha256'',ct_facts->>''dataSha256'',\n   ''historySha256'',ct_facts->>''preservationHistorySha256'',\n   ''authoritySha256'',ct_facts->>''authoritySha256'');\nEND;","patchedSha256":"abfc05951160735b67ab3d24dc905b505a29ca4530e85db9e928ce6f74b57fce","originalSha256":"ad6464e1e09c14b158cb3bfb3ee644ca7d011e485d9be9eaf4a8bdc6306d8d43","serviceRole":false,"prerequisiteOnly":false},{"target":"private.curriculum_first_activation_normalize(text,jsonb)","name":"curriculum_first_activation_normalize","schema":"private","types":["text","jsonb"],"argumentNames":["p_action","p_payload"],"returnType":"jsonb","volatility":"i","securityDefiner":false,"configuration":["search_path=\"\""],"new":false,"definition":"-- LOCAL candidate definitions. The builder wraps these in a guarded atomic\n-- installer. No existing curriculum/learner row is changed by installation.\n\nCREATE FUNCTION private.curriculum_first_activation_normalize(p_action text,p_payload jsonb)\nRETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='''' AS $function$\nDECLARE key text; ids text[]; operation jsonb;\nBEGIN\n IF p_action IS NULL OR p_action NOT IN(''preview'',''commit'') OR jsonb_typeof(p_payload) IS DISTINCT FROM ''object''\n   OR octet_length(p_payload::text)>1048576\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF NOT(p_payload ?& ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants''])\n   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN(''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants'',''requestId'',''reason'',''expectedStateSha256''))\n   OR p_payload->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_payload->''direction'' IS DISTINCT FROM ''\"first_activation\"''::jsonb\n   OR p_payload->''targetStatus'' IS DISTINCT FROM ''\"pilot\"''::jsonb\n   OR p_payload->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n FOREACH key IN ARRAY ARRAY[''subjectProgramId'',''toReleaseId''] LOOP\n   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM ''string''\n     OR (p_payload->>key)!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END LOOP;\n IF jsonb_typeof(p_payload->''unitIds'') IS DISTINCT FROM ''array'' THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_array_length(p_payload->''unitIds'') NOT BETWEEN 1 AND 10000\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->''unitIds'') u WHERE jsonb_typeof(u) IS DISTINCT FROM ''string''\n     OR (u#>>''{}'')!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'')\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n SELECT array_agg(lower(u#>>''{}'') ORDER BY lower(u#>>''{}'')) INTO ids FROM jsonb_array_elements(p_payload->''unitIds'') u;\n IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n operation:=jsonb_build_object(''subjectProgramId'',lower(p_payload->>''subjectProgramId''),''fromReleaseId'',NULL,\n   ''toReleaseId'',lower(p_payload->>''toReleaseId''),''unitIds'',to_jsonb(ids),''direction'',''first_activation'',''targetStatus'',''pilot'',''plannedGrants'',''[]''::jsonb);\n IF p_action=''preview'' THEN\n   IF p_payload ?| ARRAY[''requestId'',''reason'',''expectedStateSha256''] THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n ELSE\n   IF NOT(p_payload ?& ARRAY[''requestId'',''reason'',''expectedStateSha256''])\n     OR jsonb_typeof(p_payload->''requestId'') IS DISTINCT FROM ''string'' OR p_payload->>''requestId''!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n     OR jsonb_typeof(p_payload->''reason'') IS DISTINCT FROM ''string'' OR char_length(btrim(p_payload->>''reason'')) NOT BETWEEN 1 AND 2000\n     OR jsonb_typeof(p_payload->''expectedStateSha256'') IS DISTINCT FROM ''string'' OR p_payload->>''expectedStateSha256''!~''^[a-f0-9]{64}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END IF;\n RETURN operation;\nEND;$function$","body":"\nDECLARE key text; ids text[]; operation jsonb;\nBEGIN\n IF p_action IS NULL OR p_action NOT IN(''preview'',''commit'') OR jsonb_typeof(p_payload) IS DISTINCT FROM ''object''\n   OR octet_length(p_payload::text)>1048576\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF NOT(p_payload ?& ARRAY[''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants''])\n   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN(''subjectProgramId'',''fromReleaseId'',''toReleaseId'',''unitIds'',''direction'',''targetStatus'',''plannedGrants'',''requestId'',''reason'',''expectedStateSha256''))\n   OR p_payload->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_payload->''direction'' IS DISTINCT FROM ''\"first_activation\"''::jsonb\n   OR p_payload->''targetStatus'' IS DISTINCT FROM ''\"pilot\"''::jsonb\n   OR p_payload->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n FOREACH key IN ARRAY ARRAY[''subjectProgramId'',''toReleaseId''] LOOP\n   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM ''string''\n     OR (p_payload->>key)!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END LOOP;\n IF jsonb_typeof(p_payload->''unitIds'') IS DISTINCT FROM ''array'' THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n IF jsonb_array_length(p_payload->''unitIds'') NOT BETWEEN 1 AND 10000\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->''unitIds'') u WHERE jsonb_typeof(u) IS DISTINCT FROM ''string''\n     OR (u#>>''{}'')!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'')\n THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n SELECT array_agg(lower(u#>>''{}'') ORDER BY lower(u#>>''{}'')) INTO ids FROM jsonb_array_elements(p_payload->''unitIds'') u;\n IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n operation:=jsonb_build_object(''subjectProgramId'',lower(p_payload->>''subjectProgramId''),''fromReleaseId'',NULL,\n   ''toReleaseId'',lower(p_payload->>''toReleaseId''),''unitIds'',to_jsonb(ids),''direction'',''first_activation'',''targetStatus'',''pilot'',''plannedGrants'',''[]''::jsonb);\n IF p_action=''preview'' THEN\n   IF p_payload ?| ARRAY[''requestId'',''reason'',''expectedStateSha256''] THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n ELSE\n   IF NOT(p_payload ?& ARRAY[''requestId'',''reason'',''expectedStateSha256''])\n     OR jsonb_typeof(p_payload->''requestId'') IS DISTINCT FROM ''string'' OR p_payload->>''requestId''!~*''^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$''\n     OR jsonb_typeof(p_payload->''reason'') IS DISTINCT FROM ''string'' OR char_length(btrim(p_payload->>''reason'')) NOT BETWEEN 1 AND 2000\n     OR jsonb_typeof(p_payload->''expectedStateSha256'') IS DISTINCT FROM ''string'' OR p_payload->>''expectedStateSha256''!~''^[a-f0-9]{64}$''\n   THEN RAISE EXCEPTION ''curriculum_transition_invalid''; END IF;\n END IF;\n RETURN operation;\nEND;","patchedSha256":"ea1408c037c8d1b789b1a76dd9e20ef88df2ade335054a513abc4827fc49d50d","originalSha256":"ea1408c037c8d1b789b1a76dd9e20ef88df2ade335054a513abc4827fc49d50d","serviceRole":false,"prerequisiteOnly":true},{"target":"private.curriculum_first_activation_history_present(jsonb)","name":"curriculum_first_activation_history_present","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"pg_catalog.bool","volatility":"s","securityDefiner":false,"configuration":["search_path=\"\""],"new":false,"definition":"\n\nCREATE FUNCTION private.curriculum_first_activation_history_present(p_operation jsonb)\nRETURNS boolean LANGUAGE plpgsql STABLE SET search_path='''' AS $function$\nDECLARE programme uuid:=(p_operation->>''subjectProgramId'')::uuid; releases uuid[]; units uuid[]; codes text[];\n blueprints uuid[]; items uuid[]; sessions uuid[]; families uuid[];\nBEGIN\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO releases FROM public.curriculum_releases WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO units FROM public.units WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(DISTINCT code),ARRAY[]::text[]) INTO codes FROM(\n   SELECT u.code FROM public.units u WHERE u.id=ANY(units)\n   UNION SELECT ru.unit_code_snapshot FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(releases)) x;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO blueprints FROM public.assessment_blueprints WHERE curriculum_release_id=ANY(releases) OR unit_id=ANY(units);\n SELECT coalesce(array_agg(DISTINCT item_id),ARRAY[]::uuid[]) INTO items FROM public.assessment_blueprint_items WHERE assessment_blueprint_id=ANY(blueprints);\n -- Source-family UUIDs belong to shared stimulus provenance, not assessment\n -- item-family taxonomy. Stay inside the existing105 guarded relations: no\n -- live audio/passage metadata lookup is introduced by this history check.\n SELECT coalesce(array_agg(DISTINCT id),ARRAY[]::uuid[]) INTO families FROM(\n   SELECT t.source_family_id id FROM public.learning_task_set_versions t WHERE t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n   UNION SELECT li.source_family_id_snapshot FROM public.learning_session_items li LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     WHERE li.source_family_id_snapshot IS NOT NULL AND li.item_id=ANY(items)\n       AND(s.id IS NULL OR s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n         OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))) x;\n SELECT coalesce(array_agg(s.id),ARRAY[]::uuid[]) INTO sessions FROM public.learning_sessions s\n WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.assessment_blueprint_id=ANY(blueprints)\n   OR s.governed_unit_id=ANY(units)\n   OR(s.assessment_policy_binding_id IS NULL AND s.unit_code=ANY(codes)\n     AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id)\n       OR s.curriculum_release_id=ANY(releases)));\n IF cardinality(sessions)>0 THEN RETURN true; END IF;\n RETURN EXISTS(SELECT 1 FROM public.attempts a WHERE a.curriculum_release_id=ANY(releases) OR a.assessment_blueprint_id=ANY(blueprints)\n     OR(a.item_id=ANY(items) AND(a.learning_session_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=a.learning_session_id))))\n   OR EXISTS(SELECT 1 FROM public.written_work w WHERE w.subject_program_id=programme OR w.curriculum_release_id=ANY(releases) OR w.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.teacher_task_deliveries d WHERE d.curriculum_release_id=ANY(releases) OR d.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients x JOIN public.writing_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients x JOIN public.resource_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.student_skill_mastery_by_release x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.chapter_mastery_states x WHERE x.curriculum_release_id=ANY(releases)\n     OR(x.unit_code=ANY(codes) AND(x.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=x.curriculum_release_id))))\n   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures x\n     LEFT JOIN public.learning_session_items li ON li.id=x.session_item_id LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     LEFT JOIN public.learning_task_set_versions t ON t.id=x.task_set_version_id\n     WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n       OR t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n       OR((s.id IS NULL OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))\n         AND(x.source_family_id=ANY(families) OR li.item_id=ANY(items))))\n   OR EXISTS(SELECT 1 FROM public.recommendation_events x WHERE x.curriculum_release_id=ANY(releases) OR x.assessment_blueprint_id=ANY(blueprints))\n   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m JOIN private.baseline_compatibility_versions v ON v.id=m.version_id\n     WHERE m.target_release_id=ANY(releases) OR v.source_release_id=ANY(releases) OR v.target_release_id=ANY(releases));\nEND;$function$","body":"\nDECLARE programme uuid:=(p_operation->>''subjectProgramId'')::uuid; releases uuid[]; units uuid[]; codes text[];\n blueprints uuid[]; items uuid[]; sessions uuid[]; families uuid[];\nBEGIN\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO releases FROM public.curriculum_releases WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO units FROM public.units WHERE subject_program_id=programme;\n SELECT coalesce(array_agg(DISTINCT code),ARRAY[]::text[]) INTO codes FROM(\n   SELECT u.code FROM public.units u WHERE u.id=ANY(units)\n   UNION SELECT ru.unit_code_snapshot FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(releases)) x;\n SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO blueprints FROM public.assessment_blueprints WHERE curriculum_release_id=ANY(releases) OR unit_id=ANY(units);\n SELECT coalesce(array_agg(DISTINCT item_id),ARRAY[]::uuid[]) INTO items FROM public.assessment_blueprint_items WHERE assessment_blueprint_id=ANY(blueprints);\n -- Source-family UUIDs belong to shared stimulus provenance, not assessment\n -- item-family taxonomy. Stay inside the existing105 guarded relations: no\n -- live audio/passage metadata lookup is introduced by this history check.\n SELECT coalesce(array_agg(DISTINCT id),ARRAY[]::uuid[]) INTO families FROM(\n   SELECT t.source_family_id id FROM public.learning_task_set_versions t WHERE t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n   UNION SELECT li.source_family_id_snapshot FROM public.learning_session_items li LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     WHERE li.source_family_id_snapshot IS NOT NULL AND li.item_id=ANY(items)\n       AND(s.id IS NULL OR s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n         OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))) x;\n SELECT coalesce(array_agg(s.id),ARRAY[]::uuid[]) INTO sessions FROM public.learning_sessions s\n WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.assessment_blueprint_id=ANY(blueprints)\n   OR s.governed_unit_id=ANY(units)\n   OR(s.assessment_policy_binding_id IS NULL AND s.unit_code=ANY(codes)\n     AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id)\n       OR s.curriculum_release_id=ANY(releases)));\n IF cardinality(sessions)>0 THEN RETURN true; END IF;\n RETURN EXISTS(SELECT 1 FROM public.attempts a WHERE a.curriculum_release_id=ANY(releases) OR a.assessment_blueprint_id=ANY(blueprints)\n     OR(a.item_id=ANY(items) AND(a.learning_session_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=a.learning_session_id))))\n   OR EXISTS(SELECT 1 FROM public.written_work w WHERE w.subject_program_id=programme OR w.curriculum_release_id=ANY(releases) OR w.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.teacher_task_deliveries d WHERE d.curriculum_release_id=ANY(releases) OR d.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients x JOIN public.writing_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients x JOIN public.resource_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))\n   OR EXISTS(SELECT 1 FROM public.student_skill_mastery_by_release x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.chapter_mastery_states x WHERE x.curriculum_release_id=ANY(releases)\n     OR(x.unit_code=ANY(codes) AND(x.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=x.curriculum_release_id))))\n   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events x WHERE x.curriculum_release_id=ANY(releases))\n   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures x\n     LEFT JOIN public.learning_session_items li ON li.id=x.session_item_id LEFT JOIN public.learning_sessions s ON s.id=li.session_id\n     LEFT JOIN public.learning_task_set_versions t ON t.id=x.task_set_version_id\n     WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)\n       OR t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)\n       OR((s.id IS NULL OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))\n         AND(x.source_family_id=ANY(families) OR li.item_id=ANY(items))))\n   OR EXISTS(SELECT 1 FROM public.recommendation_events x WHERE x.curriculum_release_id=ANY(releases) OR x.assessment_blueprint_id=ANY(blueprints))\n   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m JOIN private.baseline_compatibility_versions v ON v.id=m.version_id\n     WHERE m.target_release_id=ANY(releases) OR v.source_release_id=ANY(releases) OR v.target_release_id=ANY(releases));\nEND;","patchedSha256":"e6736da65ed2240d4121abacf8114df87ae5b22149d13f9669b34a0b1f6ff263","originalSha256":"e6736da65ed2240d4121abacf8114df87ae5b22149d13f9669b34a0b1f6ff263","serviceRole":false,"prerequisiteOnly":true},{"target":"private.curriculum_first_activation_observe(jsonb)","name":"curriculum_first_activation_observe","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":false,"definition":"\n\nCREATE FUNCTION private.curriculum_first_activation_observe(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE observed jsonb; reasons text[]; programme uuid:=(p_operation->>''subjectProgramId'')::uuid;\n target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];\nBEGIN\n -- Reuse the current a23 scope/content/unfinished-work/provenance assessment.\n -- Only the four checks that inherently require an active source are replaced.\n observed:=private.curriculum_transition_observe(p_operation);\n SELECT coalesce(array_agg(value#>>''{}''),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->''blockingReasons'')\n WHERE value#>>''{}''<>ALL(ARRAY[''release_scope_invalid'',''whole_release_unit_scope_required'',''release_status_invalid'',''active_delivery_claim_invalid'']);\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM programme\n   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p WHERE p.id=programme)\n   OR EXISTS(SELECT 1 FROM public.curriculum_release_units ru JOIN public.units u ON u.id=ru.unit_id WHERE ru.curriculum_release_id=target.id AND u.subject_program_id<>programme)\n THEN reasons:=array_append(reasons,''release_scope_invalid''); END IF;\n IF target.status IS DISTINCT FROM ''draft'' THEN reasons:=array_append(reasons,''release_status_invalid''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,''whole_release_unit_scope_required''); END IF;\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n   WHERE p.id=programme AND p.status=''published'' AND s.status=''published''\n     AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date) AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM public.units u WHERE u.id=ANY(requested) AND u.status<>''published'')\n THEN reasons:=array_append(reasons,''activation_gates_incomplete''); END IF;\n IF EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.subject_program_id=programme\n      AND(r.status IN(''pilot'',''production'',''retired'') OR r.activated_at IS NOT NULL OR r.activated_by IS NOT NULL))\n   OR EXISTS(SELECT 1 FROM private.active_curriculum_release_units a LEFT JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id\n      LEFT JOIN public.units u ON u.id=a.unit_id WHERE r.subject_program_id=programme OR u.subject_program_id=programme)\n   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts r WHERE r.operation->>''subjectProgramId''=programme::text)\n THEN reasons:=array_append(reasons,''first_activation_not_first''); END IF;\n IF private.curriculum_first_activation_history_present(p_operation) THEN reasons:=array_append(reasons,''first_activation_history_present''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(x ORDER BY x),''[]''::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),\n   ''counts'',observed->''counts'',''contexts'',observed->''contexts'',''historicalStudentIds'',observed->''historicalStudentIds'');\nEND;$function$","body":"\nDECLARE observed jsonb; reasons text[]; programme uuid:=(p_operation->>''subjectProgramId'')::uuid;\n target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];\nBEGIN\n -- Reuse the current a23 scope/content/unfinished-work/provenance assessment.\n -- Only the four checks that inherently require an active source are replaced.\n observed:=private.curriculum_transition_observe(p_operation);\n SELECT coalesce(array_agg(value#>>''{}''),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->''blockingReasons'')\n WHERE value#>>''{}''<>ALL(ARRAY[''release_scope_invalid'',''whole_release_unit_scope_required'',''release_status_invalid'',''active_delivery_claim_invalid'']);\n SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM programme\n   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p WHERE p.id=programme)\n   OR EXISTS(SELECT 1 FROM public.curriculum_release_units ru JOIN public.units u ON u.id=ru.unit_id WHERE ru.curriculum_release_id=target.id AND u.subject_program_id<>programme)\n THEN reasons:=array_append(reasons,''release_scope_invalid''); END IF;\n IF target.status IS DISTINCT FROM ''draft'' THEN reasons:=array_append(reasons,''release_status_invalid''); END IF;\n IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,''whole_release_unit_scope_required''); END IF;\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n   WHERE p.id=programme AND p.status=''published'' AND s.status=''published''\n     AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date) AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM public.units u WHERE u.id=ANY(requested) AND u.status<>''published'')\n THEN reasons:=array_append(reasons,''activation_gates_incomplete''); END IF;\n IF EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.subject_program_id=programme\n      AND(r.status IN(''pilot'',''production'',''retired'') OR r.activated_at IS NOT NULL OR r.activated_by IS NOT NULL))\n   OR EXISTS(SELECT 1 FROM private.active_curriculum_release_units a LEFT JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id\n      LEFT JOIN public.units u ON u.id=a.unit_id WHERE r.subject_program_id=programme OR u.subject_program_id=programme)\n   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts r WHERE r.operation->>''subjectProgramId''=programme::text)\n THEN reasons:=array_append(reasons,''first_activation_not_first''); END IF;\n IF private.curriculum_first_activation_history_present(p_operation) THEN reasons:=array_append(reasons,''first_activation_history_present''); END IF;\n RETURN jsonb_build_object(''blockingReasons'',(SELECT coalesce(jsonb_agg(x ORDER BY x),''[]''::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),\n   ''counts'',observed->''counts'',''contexts'',observed->''contexts'',''historicalStudentIds'',observed->''historicalStudentIds'');\nEND;","patchedSha256":"59fa49524d5feb541954420843df913a852729f6e2d633056e68efba22608878","originalSha256":"59fa49524d5feb541954420843df913a852729f6e2d633056e68efba22608878","serviceRole":false,"prerequisiteOnly":true},{"target":"private.curriculum_first_activation_state(jsonb)","name":"curriculum_first_activation_state","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":false,"definition":"\n\nCREATE FUNCTION private.curriculum_first_activation_state(p_operation jsonb)\nRETURNS jsonb LANGUAGE plpgsql SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE facts jsonb;\nBEGIN\n -- A post-pilot observation may correctly report not-first/status blockers.\n -- State capture/finalization never requires the operation to remain ready.\n facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_first_activation_observe(p_operation));\n -- First-ever eligibility correctly becomes false after activation. Publication\n -- and effective-window authority must still be live AFTER the heavy capture,\n -- including when no active enrollment supplies an authority witness.\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n     JOIN public.curriculum_releases r ON r.subject_program_id=p.id\n     WHERE p.id=(p_operation->>''subjectProgramId'')::uuid AND r.id=(p_operation->>''toReleaseId'')::uuid\n       AND p.status=''published'' AND s.status=''published'' AND r.status IN(''draft'',''pilot'')\n       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)\n       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date)\n       AND(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)\n       AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_operation->''unitIds'') AS requested_unit(value)\n     LEFT JOIN public.units u ON u.id=requested_unit.value::uuid\n     WHERE u.id IS NULL OR u.status<>''published'' OR u.subject_program_id<>(p_operation->>''subjectProgramId'')::uuid)\n THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n RETURN jsonb_build_object(''dataSha256'',facts->>''dataSha256'',''historySha256'',facts->>''preservationHistorySha256'',''authoritySha256'',facts->>''authoritySha256'');\nEND;$function$","body":"\nDECLARE facts jsonb;\nBEGIN\n -- A post-pilot observation may correctly report not-first/status blockers.\n -- State capture/finalization never requires the operation to remain ready.\n facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_first_activation_observe(p_operation));\n -- First-ever eligibility correctly becomes false after activation. Publication\n -- and effective-window authority must still be live AFTER the heavy capture,\n -- including when no active enrollment supplies an authority witness.\n IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id\n     JOIN public.curriculum_releases r ON r.subject_program_id=p.id\n     WHERE p.id=(p_operation->>''subjectProgramId'')::uuid AND r.id=(p_operation->>''toReleaseId'')::uuid\n       AND p.status=''published'' AND s.status=''published'' AND r.status IN(''draft'',''pilot'')\n       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)\n       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date)\n       AND(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)\n       AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date))\n   OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_operation->''unitIds'') AS requested_unit(value)\n     LEFT JOIN public.units u ON u.id=requested_unit.value::uuid\n     WHERE u.id IS NULL OR u.status<>''published'' OR u.subject_program_id<>(p_operation->>''subjectProgramId'')::uuid)\n THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n RETURN jsonb_build_object(''dataSha256'',facts->>''dataSha256'',''historySha256'',facts->>''preservationHistorySha256'',''authoritySha256'',facts->>''authoritySha256'');\nEND;","patchedSha256":"237568084904aa343019406695b70d61317d546cfab073289ae99f2b67ff7973","originalSha256":"237568084904aa343019406695b70d61317d546cfab073289ae99f2b67ff7973","serviceRole":false,"prerequisiteOnly":true},{"target":"private.ct_first_activation_footprint_begin(jsonb,uuid)","name":"ct_first_activation_footprint_begin","schema":"private","types":["jsonb","uuid"],"argumentNames":["p_operation","p_actor"],"returnType":"void","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":false,"definition":"\n\nCREATE FUNCTION private.ct_first_activation_footprint_begin(p_operation jsonb,p_actor uuid)\nRETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; claim record; scope_row jsonb;\nBEGIN\n IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_operation->>''direction''<>''first_activation'' OR p_operation->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_operation->>''targetStatus''<>''pilot'' OR p_operation->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid OR target.status<>''draft''\n   OR target.activated_at IS NOT NULL OR target.activated_by IS NOT NULL OR requested IS NULL OR requested IS DISTINCT FROM actual\n   OR jsonb_array_length(private.curriculum_first_activation_observe(p_operation)->''blockingReasons'')<>0\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();\n DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();\n -- The unchanged private NONNULL permit schema uses target as its internal\n -- from/to sentinel. The public operation retains its genuine NULL source.\n INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)\n VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),''applying'',target.subject_program_id,target.id,target.id,requested,true,clock_timestamp(),repeat(''0'',64))\n ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,\n   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=true,started_at=excluded.started_at,operation_hash=excluded.operation_hash;\n UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-''plannedGrants'') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.ct_footprint_expect(''public.curriculum_releases'',''UPDATE'',to_jsonb(target),to_jsonb(target)||jsonb_build_object(''status'',''pilot'',''activated_by'',p_actor));\n FOR claim IN SELECT ru.unit_id,target.id curriculum_release_id FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=target.id ORDER BY ru.unit_id LOOP\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''INSERT'',NULL,to_jsonb(claim));\n END LOOP;\n scope_row:=jsonb_build_object(''backend_pid'',pg_backend_pid(),''transaction_id'',txid_current(),''from_release_id'',target.id,''to_release_id'',target.id,''from_status'',''draft'',''to_status'',''pilot'');\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''INSERT'',NULL,scope_row);\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''DELETE'',scope_row,NULL);\nEND;$function$","body":"\nDECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; claim record; scope_row jsonb;\nBEGIN\n IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n IF p_operation->>''direction''<>''first_activation'' OR p_operation->''fromReleaseId'' IS DISTINCT FROM ''null''::jsonb\n   OR p_operation->>''targetStatus''<>''pilot'' OR p_operation->''plannedGrants'' IS DISTINCT FROM ''[]''::jsonb\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>''toReleaseId'')::uuid;\n SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->''unitIds'');\n SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;\n IF target.subject_program_id IS DISTINCT FROM(p_operation->>''subjectProgramId'')::uuid OR target.status<>''draft''\n   OR target.activated_at IS NOT NULL OR target.activated_by IS NOT NULL OR requested IS NULL OR requested IS DISTINCT FROM actual\n   OR jsonb_array_length(private.curriculum_first_activation_observe(p_operation)->''blockingReasons'')<>0\n THEN RAISE EXCEPTION ''curriculum_transition_footprint_forbidden''; END IF;\n DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();\n DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();\n -- The unchanged private NONNULL permit schema uses target as its internal\n -- from/to sentinel. The public operation retains its genuine NULL source.\n INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)\n VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),''applying'',target.subject_program_id,target.id,target.id,requested,true,clock_timestamp(),repeat(''0'',64))\n ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,\n   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=true,started_at=excluded.started_at,operation_hash=excluded.operation_hash;\n UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-''plannedGrants'') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.ct_footprint_expect(''public.curriculum_releases'',''UPDATE'',to_jsonb(target),to_jsonb(target)||jsonb_build_object(''status'',''pilot'',''activated_by'',p_actor));\n FOR claim IN SELECT ru.unit_id,target.id curriculum_release_id FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=target.id ORDER BY ru.unit_id LOOP\n   PERFORM private.ct_footprint_expect(''private.active_curriculum_release_units'',''INSERT'',NULL,to_jsonb(claim));\n END LOOP;\n scope_row:=jsonb_build_object(''backend_pid'',pg_backend_pid(),''transaction_id'',txid_current(),''from_release_id'',target.id,''to_release_id'',target.id,''from_status'',''draft'',''to_status'',''pilot'');\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''INSERT'',NULL,scope_row);\n PERFORM private.ct_footprint_expect(''private.curriculum_transition_scopes'',''DELETE'',scope_row,NULL);\nEND;","patchedSha256":"74fefef85bb5aec4669dcdba3b7369d6d3d756bcdafcb7f9810b406a3f5a3965","originalSha256":"74fefef85bb5aec4669dcdba3b7369d6d3d756bcdafcb7f9810b406a3f5a3965","serviceRole":false,"prerequisiteOnly":true},{"target":"public.service_curriculum_first_activation(uuid,uuid,text,text,jsonb)","name":"service_curriculum_first_activation","schema":"public","types":["uuid","uuid","text","text","jsonb"],"argumentNames":["p_actor_id","p_auth_session_id","p_aal","p_action","p_payload"],"returnType":"jsonb","volatility":"v","securityDefiner":true,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":false,"definition":"\n\nCREATE FUNCTION public.service_curriculum_first_activation(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)\nRETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='''' SET timezone=''UTC'' SET datestyle=''ISO, YMD'' AS $function$\nDECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;\n receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text;\nBEGIN\n IF current_setting(''transaction_isolation'')<>''read committed'' THEN RAISE EXCEPTION ''curriculum_transition_isolation_required''; END IF;\n operation:=private.curriculum_first_activation_normalize(p_action,p_payload);\n IF p_action=''preview'' THEN\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''preview'',''readOnly'',true,''executionAllowed'',false,''stateSha256'',preview->>''sha256'',''historySha256'',preview->>''historySha256'',\n     ''counts'',observed->''counts'',''blockingReasons'',observed->''blockingReasons'',''ready'',jsonb_array_length(observed->''blockingReasons'')=0);\n END IF;\n PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>''subjectProgramId'')::uuid,true);\n PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n request_hash:=encode(sha256(convert_to(jsonb_build_object(''operation'',operation,''expectedStateSha256'',p_payload->>''expectedStateSha256'',''reason'',p_payload->>''reason'')::text,''UTF8'')),''hex'');\n SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>''requestId'')::uuid;\n IF FOUND THEN\n   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION ''curriculum_transition_idempotency_conflict''; END IF;\n   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',true);\n END IF;\n PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);\n observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n before_state:=jsonb_build_object(''dataSha256'',preview->>''dataSha256'',''historySha256'',preview->>''preservationHistorySha256'',''authoritySha256'',preview->>''authoritySha256'');\n IF preview->>''sha256'' IS DISTINCT FROM p_payload->>''expectedStateSha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n IF jsonb_array_length(observed->''blockingReasons'')<>0 THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n PERFORM private.ct_first_activation_footprint_begin(operation,p_actor_id);\n INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)\n VALUES(pg_backend_pid(),txid_current(),(operation->>''toReleaseId'')::uuid,(operation->>''toReleaseId'')::uuid,''draft'',''pilot'');\n UPDATE public.curriculum_releases SET status=''pilot'',activated_by=p_actor_id WHERE id=(operation->>''toReleaseId'')::uuid;\n SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n IF(target_after-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by'']) IS DISTINCT FROM(target_before-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by''])\n   OR target_after->>''activated_by'' IS DISTINCT FROM p_actor_id::text OR target_after->>''activated_at'' IS NULL\n THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n after_state:=private.curriculum_first_activation_state(operation);\n IF after_state->>''authoritySha256'' IS DISTINCT FROM before_state->>''authoritySha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n IF after_state->>''historySha256'' IS DISTINCT FROM before_state->>''historySha256'' THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n PERFORM private.ct_footprint_business_done();\n SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object(''id'',gen_random_uuid(),''actor_id'',p_actor_id,''actor_session_id'',p_auth_session_id,\n   ''request_id'',p_payload->>''requestId'',''request_hash'',request_hash,''operation'',operation-''plannedGrants'',''counts'',observed->''counts'',''before_state_sha256'',preview->>''sha256'',\n   ''post_state_sha256'',after_state->>''dataSha256'',''history_sha256'',after_state->>''historySha256'',''digest_version'',''scoped-v2''));\n PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);\n INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)\n VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)\n   VALUES(receipt.id,(context_row->>''studentId'')::uuid,(context_row->>''enrollmentId'')::uuid,(context_row->>''unitId'')::uuid,NULL,NULL);\n END LOOP;\n FOR student IN SELECT value FROM jsonb_array_elements_text(observed->''historicalStudentIds'') LOOP\n   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN\n     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);\n   END IF;\n END LOOP;\n PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',false);\nEXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION ''curriculum_transition_invalid'';\nEND;$function$","body":"\nDECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;\n receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text;\nBEGIN\n IF current_setting(''transaction_isolation'')<>''read committed'' THEN RAISE EXCEPTION ''curriculum_transition_isolation_required''; END IF;\n operation:=private.curriculum_first_activation_normalize(p_action,p_payload);\n IF p_action=''preview'' THEN\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''preview'',''readOnly'',true,''executionAllowed'',false,''stateSha256'',preview->>''sha256'',''historySha256'',preview->>''historySha256'',\n     ''counts'',observed->''counts'',''blockingReasons'',observed->''blockingReasons'',''ready'',jsonb_array_length(observed->''blockingReasons'')=0);\n END IF;\n PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>''subjectProgramId'')::uuid,true);\n PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n request_hash:=encode(sha256(convert_to(jsonb_build_object(''operation'',operation,''expectedStateSha256'',p_payload->>''expectedStateSha256'',''reason'',p_payload->>''reason'')::text,''UTF8'')),''hex'');\n SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>''requestId'')::uuid;\n IF FOUND THEN\n   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION ''curriculum_transition_idempotency_conflict''; END IF;\n   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n   RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',true);\n END IF;\n PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);\n observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);\n before_state:=jsonb_build_object(''dataSha256'',preview->>''dataSha256'',''historySha256'',preview->>''preservationHistorySha256'',''authoritySha256'',preview->>''authoritySha256'');\n IF preview->>''sha256'' IS DISTINCT FROM p_payload->>''expectedStateSha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n IF jsonb_array_length(observed->''blockingReasons'')<>0 THEN RAISE EXCEPTION ''curriculum_transition_blocked''; END IF;\n SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n PERFORM private.ct_first_activation_footprint_begin(operation,p_actor_id);\n INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)\n VALUES(pg_backend_pid(),txid_current(),(operation->>''toReleaseId'')::uuid,(operation->>''toReleaseId'')::uuid,''draft'',''pilot'');\n UPDATE public.curriculum_releases SET status=''pilot'',activated_by=p_actor_id WHERE id=(operation->>''toReleaseId'')::uuid;\n SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>''toReleaseId'')::uuid;\n IF(target_after-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by'']) IS DISTINCT FROM(target_before-ARRAY[''status'',''updated_at'',''activated_at'',''activated_by''])\n   OR target_after->>''activated_by'' IS DISTINCT FROM p_actor_id::text OR target_after->>''activated_at'' IS NULL\n THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();\n PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n after_state:=private.curriculum_first_activation_state(operation);\n IF after_state->>''authoritySha256'' IS DISTINCT FROM before_state->>''authoritySha256'' THEN RAISE EXCEPTION ''curriculum_transition_stale''; END IF;\n IF after_state->>''historySha256'' IS DISTINCT FROM before_state->>''historySha256'' THEN RAISE EXCEPTION ''curriculum_transition_history_changed''; END IF;\n PERFORM private.ct_footprint_business_done();\n SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object(''id'',gen_random_uuid(),''actor_id'',p_actor_id,''actor_session_id'',p_auth_session_id,\n   ''request_id'',p_payload->>''requestId'',''request_hash'',request_hash,''operation'',operation-''plannedGrants'',''counts'',observed->''counts'',''before_state_sha256'',preview->>''sha256'',\n   ''post_state_sha256'',after_state->>''dataSha256'',''history_sha256'',after_state->>''historySha256'',''digest_version'',''scoped-v2''));\n PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);\n INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)\n VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;\n FOR context_row IN SELECT value FROM jsonb_array_elements(observed->''contexts'') LOOP\n   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)\n   VALUES(receipt.id,(context_row->>''studentId'')::uuid,(context_row->>''enrollmentId'')::uuid,(context_row->>''unitId'')::uuid,NULL,NULL);\n END LOOP;\n FOR student IN SELECT value FROM jsonb_array_elements_text(observed->''historicalStudentIds'') LOOP\n   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN\n     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);\n   END IF;\n END LOOP;\n PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);\n RETURN jsonb_build_object(''version'',''curriculum-transition-v1'',''action'',''commit'',''receipt'',private.curriculum_transition_receipt_json(receipt),''idempotent'',false);\nEXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION ''curriculum_transition_invalid'';\nEND;","patchedSha256":"49a1504f58857ec31178c17ae88e5cb8db15543cf0050baa508d96a135a07813","originalSha256":"49a1504f58857ec31178c17ae88e5cb8db15543cf0050baa508d96a135a07813","serviceRole":true,"prerequisiteOnly":true},{"target":"private.curriculum_transition_observe(jsonb)","name":"curriculum_transition_observe","schema":"private","types":["jsonb"],"argumentNames":["p_operation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC"],"new":false,"originalSha256":"03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a","patchedSha256":"03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a","serviceRole":false,"prerequisiteOnly":true},{"target":"private.curriculum_transition_preview_state(jsonb,jsonb)","name":"curriculum_transition_preview_state","schema":"private","types":["jsonb","jsonb"],"argumentNames":["p_operation","p_observation"],"returnType":"jsonb","volatility":"v","securityDefiner":false,"configuration":["search_path=\"\"","TimeZone=UTC","DateStyle=ISO, YMD"],"new":false,"originalSha256":"5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8","patchedSha256":"5e2b6cb78184ed2c55d81f10c8bab96ae2e8f13391f64232f01bf79cad5055a8","serviceRole":false,"prerequisiteOnly":true}]'::jsonb; spec jsonb; stage text; proc pg_catalog.pg_proc%rowtype;
 identity oid; original_oid oid; actual jsonb; snapshots jsonb:='{}'; snapshot jsonb;
 source_sha text; expected_types oid[]; expected_names text[]; expected_config text[]; definition text; position integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'curriculum_promotion_install_owner_required'; END IF;
 FOREACH stage IN ARRAY ARRAY['before','after'] LOOP
   FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
     identity:=to_regprocedure(spec->>'target');
     IF EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname=spec->>'schema' AND p.proname=spec->>'name' AND p.oid<>coalesce(identity,0))
     THEN RAISE EXCEPTION 'curriculum_promotion_target_metadata_drift'; END IF;
     IF identity IS NULL THEN
       IF stage='before' AND(spec->>'new')::boolean THEN
         snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',NULL));CONTINUE;
       END IF;
       RAISE EXCEPTION 'curriculum_promotion_target_missing';
     END IF;
     SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
     SELECT coalesce(array_agg(to_regtype(value)::oid ORDER BY ordinal),ARRAY[]::oid[]) INTO expected_types FROM jsonb_array_elements_text(spec->'types') WITH ORDINALITY x(value,ordinal);
     SELECT array_agg(value ORDER BY ordinal) INTO expected_names FROM jsonb_array_elements_text(spec->'argumentNames') WITH ORDINALITY x(value,ordinal);
     SELECT array_agg(value ORDER BY ordinal) INTO expected_config FROM jsonb_array_elements_text(spec->'configuration') WITH ORDINALITY x(value,ordinal);
     IF pg_get_userbyid(proc.proowner)<>'postgres' OR(SELECT lanname FROM pg_catalog.pg_language WHERE oid=proc.prolang)<>'plpgsql'
       OR proc.prokind<>'f' OR proc.proretset OR proc.prorettype<>to_regtype(spec->>'returnType')
       OR proc.prosecdef IS DISTINCT FROM(spec->>'securityDefiner')::boolean OR proc.provolatile::text<>spec->>'volatility'
       OR proc.proparallel<>'u' OR proc.proisstrict OR proc.proleakproof OR proc.provariadic<>0
       OR ARRAY(SELECT unnest(proc.proargtypes::oid[])) IS DISTINCT FROM expected_types OR proc.proargnames IS DISTINCT FROM expected_names
       OR proc.proargmodes IS NOT NULL OR proc.proallargtypes IS NOT NULL OR proc.pronargdefaults<>0 OR pg_get_expr(proc.proargdefaults,0) IS NOT NULL
       OR proc.prosupport<>0 OR proc.probin IS NOT NULL OR proc.prosqlbody IS NOT NULL OR proc.protrftypes IS NOT NULL
       OR proc.proconfig IS DISTINCT FROM expected_config OR proc.procost<>100 OR proc.prorows<>0 OR proc.proacl IS NULL
       OR(SELECT count(*) FROM aclexplode(proc.proacl))<>(CASE WHEN(spec->>'serviceRole')::boolean THEN 2 ELSE 1 END)
       OR EXISTS(SELECT 1 FROM aclexplode(proc.proacl) a WHERE a.grantor<>proc.proowner OR a.privilege_type<>'EXECUTE' OR a.is_grantable
          OR NOT(a.grantee=proc.proowner OR((spec->>'serviceRole')::boolean AND a.grantee='service_role'::regrole)))
     THEN RAISE EXCEPTION 'curriculum_promotion_target_metadata_drift'; END IF;
     source_sha:=encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex');
     IF source_sha IS DISTINCT FROM spec->>'patchedSha256' AND NOT(stage='before' AND NOT(spec->>'new')::boolean AND source_sha=spec->>'originalSha256')
     THEN RAISE EXCEPTION 'curriculum_promotion_target_source_drift'; END IF;
     actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
     IF stage='before' THEN snapshots:=snapshots||jsonb_build_object(spec->>'target',jsonb_build_object('oid',identity,'metadata',actual,'sourceSha256',source_sha));
     ELSE
       snapshot:=snapshots->(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF original_oid IS NOT NULL AND(identity<>original_oid OR actual IS DISTINCT FROM snapshot->'metadata')
       THEN RAISE EXCEPTION 'curriculum_promotion_target_replace_changed_metadata'; END IF;
     END IF;
   END LOOP;
   IF stage='before' THEN
     FOR spec IN SELECT value FROM jsonb_array_elements(specs) LOOP
       snapshot:=snapshots->(spec->>'target');identity:=to_regprocedure(spec->>'target');original_oid:=(snapshot->>'oid')::oid;
       IF identity IS DISTINCT FROM original_oid THEN RAISE EXCEPTION 'curriculum_promotion_target_oid_changed'; END IF;
       IF identity IS NULL THEN
         EXECUTE spec->>'definition';
         EXECUTE 'REVOKE ALL ON FUNCTION '||(spec->>'target')||' FROM PUBLIC,anon,authenticated,service_role';
         IF(spec->>'serviceRole')::boolean THEN EXECUTE 'GRANT EXECUTE ON FUNCTION '||(spec->>'target')||' TO service_role'; END IF;
       ELSIF snapshot->>'sourceSha256' IS DISTINCT FROM spec->>'patchedSha256' THEN
         SELECT * INTO proc FROM pg_catalog.pg_proc WHERE oid=identity;
         actual:=(to_jsonb(proc)-'prosrc'-'proargdefaults')||jsonb_build_object('argumentDefaults',pg_get_expr(proc.proargdefaults,0));
         IF actual IS DISTINCT FROM snapshot->'metadata' OR encode(sha256(convert_to(proc.prosrc,'UTF8')),'hex') IS DISTINCT FROM snapshot->>'sourceSha256'
         THEN RAISE EXCEPTION 'curriculum_promotion_target_source_drift'; END IF;
         definition:=pg_get_functiondef(identity);position:=strpos(definition,E'\nAS ');
         IF position=0 THEN RAISE EXCEPTION 'curriculum_promotion_definition_shape'; END IF;
         EXECUTE left(definition,position-1)||E'\nAS '||quote_literal(spec->>'body')||';';
       END IF;
     END LOOP;
   END IF;
 END LOOP;
END;$install_promotion$;

DO $managed_oids$ BEGIN IF EXISTS(SELECT 1 FROM pg_temp.s18_managed_existing_function_oids b LEFT JOIN pg_catalog.pg_namespace n ON n.nspname=b.nspname LEFT JOIN pg_catalog.pg_proc p ON p.pronamespace=n.oid AND p.proname=b.proname AND p.proargtypes=b.proargtypes WHERE p.oid IS DISTINCT FROM b.oid)THEN RAISE EXCEPTION 'sprint18_managed_existing_oid_changed';END IF;END;$managed_oids$;
DO $managed_scope$ DECLARE actual text;BEGIN
-- READ ONLY. Application structure and permissions, never application rows.
-- Run with search_path=pg_catalog in a read-only transaction for canonical names.
WITH app_relations AS (
  SELECT c.*, n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE (n.nspname,c.relname) IN(('private','active_curriculum_release_units'),('private','assessment_presentation_configuration'),('private','baseline_compatibility_events'),('private','baseline_compatibility_mappings'),('private','baseline_compatibility_versions'),('private','ct_footprint_mapping_links'),('private','ct_footprint_permits'),('private','ct_footprint_transactions'),('private','ct_gate_registry'),('private','ct_learner_row_attestations'),('private','curriculum_transition_entry_bindings'),('private','curriculum_transition_participants'),('private','curriculum_transition_receipts'),('private','curriculum_transition_scopes'),('private','curriculum_work_holds'),('private','learning_answer_receipts'),('private','learning_session_item_option_orders'),('private','mastery_form_selection_bindings'),('private','mastery_form_serialization_fences'),('private','student_erasure_scopes'),('private','teacher_feedback_drafts'),('private','teacher_feedback_receipts'),('private','teacher_task_privacy_scopes'),('public','academic_mastery_policy_activation'),('public','academic_mastery_policy_versions'),('public','academic_years'),('public','assessment_blueprint_items'),('public','assessment_blueprints'),('public','assessment_form_items'),('public','assessment_forms'),('public','assessment_policy_bindings'),('public','assessment_pool_curriculum_reconciliations'),('public','assessment_pool_items'),('public','assessment_pools'),('public','attempts'),('public','chapter_mastery_states'),('public','chapter_review_cycles'),('public','chapter_review_item_exposures'),('public','chapter_review_requirements'),('public','chapter_review_sessions'),('public','classes'),('public','curriculum_reconciliation_runs'),('public','curriculum_release_gate_checks'),('public','curriculum_release_item_families'),('public','curriculum_release_outcomes'),('public','curriculum_release_reconciliations'),('public','curriculum_release_skills'),('public','curriculum_release_units'),('public','curriculum_releases'),('public','institutional_class_enrollments'),('public','institutional_memberships'),('public','item_answer_keys'),('public','item_families'),('public','item_family_curriculum_reconciliations'),('public','item_misconception_mappings'),('public','item_options'),('public','item_versions'),('public','items'),('public','learning_assessed_audio'),('public','learning_audio_deliveries'),('public','learning_model_configurations'),('public','learning_model_runtime_bindings'),('public','learning_response_drafts'),('public','learning_session_items'),('public','learning_sessions'),('public','learning_source_family_exposures'),('public','learning_task_set_versions'),('public','legacy_learning_blueprint_mappings'),('public','mastery_check_attempts'),('public','misconceptions'),('public','profiles'),('public','recommendation_events'),('public','remediation_events'),('public','resource_assignment_events'),('public','resource_assignment_recipients'),('public','resource_assignments'),('public','runtime_builds'),('public','schools'),('public','student_item_exposure_events'),('public','student_skill_mastery'),('public','student_skill_mastery_by_release'),('public','subject_programs'),('public','subjects'),('public','supplementary_resource_events'),('public','supplementary_resource_versions'),('public','teacher_assignments'),('public','teacher_subject_authorizations'),('public','teacher_task_cleanup_runs'),('public','teacher_task_deliveries'),('public','teacher_task_delivery_cancellations'),('public','teacher_task_delivery_events'),('public','teacher_task_delivery_recipients'),('public','teacher_task_drafts'),('public','teacher_task_erasure_jobs'),('public','teacher_task_response_files'),('public','teacher_task_review_drafts'),('public','teacher_task_reviews'),('public','teacher_task_source_files'),('public','teacher_task_storage_deletions'),('public','teacher_task_student_work'),('public','teacher_task_submissions'),('public','teacher_task_versions'),('public','teacher_task_work_events'),('public','unit_material_events'),('public','unit_material_versions'),('public','units'),('public','writing_assignment_events'),('public','writing_assignment_recipients'),('public','writing_assignments'),('public','written_reviews'),('public','written_submissions'),('public','written_task_versions'),('public','written_work')) AND c.relkind IN ('r','v','S')
), app_functions AS (
  SELECT p.*, n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname,p.proname) IN(('private','assert_baseline_compatibility_actor'),('private','baseline_compatibility_fingerprint'),('private','baseline_compatibility_provenance'),('private','baseline_source_evidence_fingerprint'),('private','ct_answer_link_update_safe'),('private','ct_atomic_launch_entry'),('private','ct_context_entry'),('private','ct_existing_help_entry'),('private','ct_existing_item_entry'),('private','ct_existing_operation_entry'),('private','ct_existing_session_entry'),('private','ct_first_activation_footprint_begin'),('private','ct_footprint_begin'),('private','ct_footprint_business_done'),('private','ct_footprint_digest'),('private','ct_footprint_expect'),('private','ct_footprint_guard'),('private','ct_footprint_metadata'),('private','ct_footprint_metadata_trigger'),('private','ct_footprint_row_hash'),('private','ct_footprint_seal'),('private','ct_gate_assert_programmes'),('private','ct_gate_attest'),('private','ct_gate_global'),('private','ct_gate_learner'),('private','ct_gate_programme'),('private','ct_launch_binding_entry'),('private','ct_launch_entry'),('private','ct_learner_resource_final_before'),('private','ct_learner_resource_guard'),('private','ct_learner_resource_statement_cleanup'),('private','ct_native_entry'),('private','ct_new_launch_entry'),('private','ct_promotion_footprint_begin'),('private','ct_routing_changed'),('private','ct_row_programmes'),('private','ct_writer_row_guard'),('private','ct_writer_statement_guard'),('private','curriculum_first_activation_history_present'),('private','curriculum_first_activation_normalize'),('private','curriculum_first_activation_observe'),('private','curriculum_first_activation_state'),('private','curriculum_promotion_normalize'),('private','curriculum_promotion_observe'),('private','curriculum_promotion_ready'),('private','curriculum_promotion_state'),('private','curriculum_transition_apply_state'),('private','curriculum_transition_assert_actor'),('private','curriculum_transition_assert_preview_actor'),('private','curriculum_transition_attempt_in_scope'),('private','curriculum_transition_context_active'),('private','curriculum_transition_finalize'),('private','curriculum_transition_lock_closure'),('private','curriculum_transition_normalize'),('private','curriculum_transition_observe'),('private','curriculum_transition_preflight_actor'),('private','curriculum_transition_preflight_rows'),('private','curriculum_transition_preview_state'),('private','curriculum_transition_receipt_json'),('private','curriculum_transition_session_in_scope'),('private','curriculum_transition_source_valid'),('private','curriculum_transition_state'),('private','curriculum_transition_try_learners'),('private','curriculum_work_blocks_transition'),('private','curriculum_work_can_continue'),('private','curriculum_work_fingerprint'),('private','curriculum_work_hold_json'),('private','curriculum_work_item'),('private','curriculum_work_session_context'),('private','curriculum_work_typed_text'),('private','curriculum_work_writing_context'),('private','erase_student_data_legacy'),('private','governed_operation_before_recovery'),('private','guard_baseline_compatibility_immutability'),('private','guard_curriculum_transition_receipt'),('private','guard_curriculum_transition_status'),('private','guard_curriculum_work_hold'),('private','guard_governed_learning_session'),('private','learning_response_draft_is_blank'),('private','lock_baseline_compatibility_mapping'),('private','lock_governed_learning_session'),('private','scoped_chapter_baseline'),('private','service_resource_assignments'),('private','service_supplementary_resources'),('private','service_teacher_feedback'),('private','service_teacher_task_delivery'),('private','service_teacher_task_drafts'),('private','service_teacher_task_privacy'),('private','service_teacher_task_retention'),('private','service_teacher_task_review'),('private','service_teacher_task_sources'),('private','service_teacher_task_student_work'),('private','service_unit_materials'),('private','service_writing_assignments'),('private','service_written_work'),('private','student_assignment_activity'),('private','student_erasure_scope_active'),('private','student_history_numeric_object'),('private','student_history_policy'),('private','student_history_reporting'),('private','student_history_score'),('private','student_history_session'),('private','student_history_writing'),('private','student_unit_guides'),('private','validate_baseline_compatibility'),('public','approve_item_if_family_qa_current'),('public','erase_student_data'),('public','finalize_chapter_review_atomic'),('public','finalize_mastery_check_atomic'),('public','guard_practice_diagnostic_attempt'),('public','guard_practice_diagnostic_item'),('public','guard_practice_diagnostic_session'),('public','record_graded_attempt'),('public','record_remediation_help_atomic'),('public','record_session_graded_attempt'),('public','reject_pilot_participant_history_mutation'),('public','reject_recommendation_event_mutation'),('public','reject_student_account_acceptance_mutation_14c'),('public','service_accept_staff_invite_14b'),('public','service_accept_student_invitation_14c'),('public','service_assessed_audio'),('public','service_baseline_compatibility'),('public','service_baseline_compatibility_privacy_counts'),('public','service_bind_assessment_policy'),('public','service_bootstrap_school_14b'),('public','service_create_school_year_14b'),('public','service_create_teacher_class_14b'),('public','service_curriculum_first_activation'),('public','service_curriculum_promotion'),('public','service_curriculum_transition'),('public','service_curriculum_transition_privacy_counts'),('public','service_curriculum_work'),('public','service_curriculum_work_privacy_counts'),('public','service_end_institutional_enrollment_14b'),('public','service_end_institutional_membership_14b'),('public','service_ensure_session_item_option_order'),('public','service_finalize_item_exposure'),('public','service_governed_learning_operation'),('public','service_grant_teacher_subject_14b'),('public','service_launch_governed_learning'),('public','service_learning_audio'),('public','service_learning_task_set'),('public','service_legacy_answer_response'),('public','service_materialize_item_variant'),('public','service_offboard_school_teacher_14b'),('public','service_record_answer_atomic'),('public','service_record_governed_recommendation_event'),('public','service_record_item_exposure'),('public','service_record_item_help'),('public','service_record_session_answer_atomic'),('public','service_redeem_institutional_invitation_14b'),('public','service_redeem_institutional_join_code_14c'),('public','service_rename_teacher_class_14b'),('public','service_resource_assignments'),('public','service_resume_governed_learning'),('public','service_review_misconception'),('public','service_revoke_teacher_subject_14b'),('public','service_save_item_content_revision'),('public','service_set_school_teacher_archived_14b'),('public','service_set_school_year_archived_14b'),('public','service_set_teacher_class_active_14b'),('public','service_start_governed_session_atomic'),('public','service_student_assignment_activity'),('public','service_student_history'),('public','service_student_learning_dashboard'),('public','service_supplementary_resources'),('public','service_teacher_feedback'),('public','service_teacher_task_delivery'),('public','service_teacher_task_drafts'),('public','service_teacher_task_privacy'),('public','service_teacher_task_retention'),('public','service_teacher_task_review'),('public','service_teacher_task_sources'),('public','service_teacher_task_student_work'),('public','service_unit_materials'),('public','service_writing_assignments'),('public','service_written_work'),('public','start_chapter_review_atomic'),('public','start_initial_diagnostic_atomic'),('public','start_mastery_check_atomic'))
)
SELECT encode(sha256(convert_to(jsonb_build_object(
  'schemas', (SELECT jsonb_agg(jsonb_build_object(
    'name',n.nspname,'owner',pg_get_userbyid(n.nspowner),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),
      'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
      'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type)
      FROM aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a)
    ) ORDER BY n.nspname) FROM pg_namespace n WHERE n.nspname IN ('public','private')),
  'enums',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'name',t.typname,
    'owner',pg_get_userbyid(t.typowner),'labels',(SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(coalesce(t.typacl,acldefault('T',t.typowner))) a)
    ) ORDER BY n.nspname,t.typname) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname IN ('public','private') AND t.typtype='e'),
  'relations',(SELECT jsonb_agg(jsonb_build_object(
    'schema',c.nspname,'name',c.relname,'kind',c.relkind,'owner',pg_get_userbyid(c.relowner),
    'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,'options',c.reloptions,
    'persistence',c.relpersistence,'replicaIdentity',c.relreplident,
    'comment',obj_description(c.oid,'pg_class'),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 'S'::"char" ELSE 'r'::"char" END,c.relowner))) a),
    'columns',(SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
      'notNull',a.attnotnull,'identity',a.attidentity,'generated',a.attgenerated,
      'default',pg_get_expr(d.adbin,d.adrelid),'collation',CASE WHEN a.attcollation<>t.typcollation THEN a.attcollation::regcollation::text END,
      'storage',a.attstorage,'compression',a.attcompression,'statistics',a.attstattarget,'options',a.attoptions,
      'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(ca.grantor),'grantee',CASE WHEN ca.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(ca.grantee) END,'privilege',ca.privilege_type,'grantable',ca.is_grantable) ORDER BY CASE WHEN ca.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(ca.grantee) END,ca.privilege_type) FROM aclexplode(a.attacl) ca),
      'comment',col_description(c.oid,a.attnum)) ORDER BY a.attnum)
      FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
    'constraints',(SELECT jsonb_agg(jsonb_build_object('name',k.conname,'type',k.contype,'definition',pg_get_constraintdef(k.oid,true),'validated',k.convalidated,'deferrable',k.condeferrable,'deferred',k.condeferred) ORDER BY k.conname) FROM pg_constraint k WHERE k.conrelid=c.oid),
    'indexes',(SELECT jsonb_agg(jsonb_build_object('name',ic.relname,'definition',pg_get_indexdef(i.indexrelid),
      'constraint',(SELECT k.conname FROM pg_constraint k WHERE k.conindid=i.indexrelid AND k.conrelid=c.oid AND k.contype IN ('p','u','x')),
      'valid',i.indisvalid,'ready',i.indisready,'replicaIdentity',i.indisreplident,'clustered',i.indisclustered,
      'comment',obj_description(ic.oid,'pg_class')) ORDER BY ic.relname) FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid WHERE i.indrelid=c.oid),
    'policies',(SELECT jsonb_agg(jsonb_build_object('name',p.polname,'command',p.polcmd,'permissive',p.polpermissive,
      'roles',(SELECT jsonb_agg(CASE WHEN x=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x) END ORDER BY CASE WHEN x=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x) END) FROM unnest(p.polroles) x),
      'using',pg_get_expr(p.polqual,p.polrelid),'check',pg_get_expr(p.polwithcheck,p.polrelid)) ORDER BY p.polname)
      FROM pg_policy p WHERE p.polrelid=c.oid),
    'viewDefinition',CASE WHEN c.relkind='v' THEN pg_get_viewdef(c.oid,false) END,
    'viewDependencies',CASE WHEN c.relkind='v' THEN (SELECT jsonb_agg(DISTINCT format('%I.%I',dn.nspname,dc.relname))
      FROM pg_rewrite r JOIN pg_depend d ON d.classid='pg_rewrite'::regclass AND d.objid=r.oid AND d.refclassid='pg_class'::regclass
      JOIN pg_class dc ON dc.oid=d.refobjid JOIN pg_namespace dn ON dn.oid=dc.relnamespace
      WHERE r.ev_class=c.oid AND dc.oid<>c.oid AND dc.relkind='v' AND dn.nspname IN('public','private')) END,
    'sequence',CASE WHEN c.relkind='S' THEN (SELECT jsonb_build_object('type',format_type(s.seqtypid,NULL),'start',s.seqstart::text,'increment',s.seqincrement::text,'min',s.seqmin::text,'max',s.seqmax::text,'cache',s.seqcache::text,'cycle',s.seqcycle,
      'ownedBy',(SELECT format('%I.%I.%I',rn.nspname,rc.relname,a.attname) FROM pg_depend dep JOIN pg_class rc ON rc.oid=dep.refobjid JOIN pg_namespace rn ON rn.oid=rc.relnamespace JOIN pg_attribute a ON a.attrelid=rc.oid AND a.attnum=dep.refobjsubid WHERE dep.classid='pg_class'::regclass AND dep.objid=c.oid AND dep.refclassid='pg_class'::regclass AND dep.deptype IN('a','i')),
      'dependencyType',(SELECT dep.deptype FROM pg_depend dep WHERE dep.classid='pg_class'::regclass AND dep.objid=c.oid AND dep.refclassid='pg_class'::regclass AND dep.deptype IN('a','i')))
      FROM pg_sequence s WHERE s.seqrelid=c.oid) END
    ) ORDER BY c.nspname,c.relname) FROM app_relations c),
  'functions',(SELECT jsonb_agg(jsonb_build_object('schema',p.nspname,'name',p.proname,
    'arguments',pg_get_function_identity_arguments(p.oid),'definition',pg_get_functiondef(p.oid),
    'owner',pg_get_userbyid(p.proowner),'comment',obj_description(p.oid,'pg_proc'),
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a)
    ) ORDER BY p.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) FROM app_functions p),
  'triggers',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'table',c.relname,'name',t.tgname,
    'definition',pg_get_triggerdef(t.oid,false),'enabled',t.tgenabled,'comment',obj_description(t.oid,'pg_trigger')) ORDER BY n.nspname,c.relname,t.tgname)
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE NOT t.tgisinternal AND ((n.nspname,c.relname) IN(('auth','sessions'),('auth','users'),('private','active_curriculum_release_units'),('private','assessment_presentation_configuration'),('private','baseline_compatibility_events'),('private','baseline_compatibility_mappings'),('private','baseline_compatibility_versions'),('private','ct_footprint_mapping_links'),('private','ct_footprint_permits'),('private','ct_footprint_transactions'),('private','ct_gate_registry'),('private','ct_learner_row_attestations'),('private','curriculum_transition_entry_bindings'),('private','curriculum_transition_participants'),('private','curriculum_transition_receipts'),('private','curriculum_transition_scopes'),('private','curriculum_work_holds'),('private','learning_answer_receipts'),('private','learning_session_item_option_orders'),('private','mastery_form_selection_bindings'),('private','mastery_form_serialization_fences'),('private','student_erasure_scopes'),('private','teacher_feedback_drafts'),('private','teacher_feedback_receipts'),('private','teacher_task_privacy_scopes'),('public','academic_mastery_policy_activation'),('public','academic_mastery_policy_versions'),('public','academic_years'),('public','assessment_blueprint_items'),('public','assessment_blueprints'),('public','assessment_form_items'),('public','assessment_forms'),('public','assessment_policy_bindings'),('public','assessment_pool_curriculum_reconciliations'),('public','assessment_pool_items'),('public','assessment_pools'),('public','attempts'),('public','chapter_mastery_states'),('public','chapter_review_cycles'),('public','chapter_review_item_exposures'),('public','chapter_review_requirements'),('public','chapter_review_sessions'),('public','classes'),('public','curriculum_reconciliation_runs'),('public','curriculum_release_gate_checks'),('public','curriculum_release_item_families'),('public','curriculum_release_outcomes'),('public','curriculum_release_reconciliations'),('public','curriculum_release_skills'),('public','curriculum_release_units'),('public','curriculum_releases'),('public','institutional_class_enrollments'),('public','institutional_memberships'),('public','item_answer_keys'),('public','item_families'),('public','item_family_curriculum_reconciliations'),('public','item_misconception_mappings'),('public','item_options'),('public','item_versions'),('public','items'),('public','learning_assessed_audio'),('public','learning_audio_deliveries'),('public','learning_model_configurations'),('public','learning_model_runtime_bindings'),('public','learning_response_drafts'),('public','learning_session_items'),('public','learning_sessions'),('public','learning_source_family_exposures'),('public','learning_task_set_versions'),('public','legacy_learning_blueprint_mappings'),('public','mastery_check_attempts'),('public','misconceptions'),('public','profiles'),('public','recommendation_events'),('public','remediation_events'),('public','resource_assignment_events'),('public','resource_assignment_recipients'),('public','resource_assignments'),('public','runtime_builds'),('public','schools'),('public','student_item_exposure_events'),('public','student_skill_mastery'),('public','student_skill_mastery_by_release'),('public','subject_programs'),('public','subjects'),('public','supplementary_resource_events'),('public','supplementary_resource_versions'),('public','teacher_assignments'),('public','teacher_subject_authorizations'),('public','teacher_task_cleanup_runs'),('public','teacher_task_deliveries'),('public','teacher_task_delivery_cancellations'),('public','teacher_task_delivery_events'),('public','teacher_task_delivery_recipients'),('public','teacher_task_drafts'),('public','teacher_task_erasure_jobs'),('public','teacher_task_response_files'),('public','teacher_task_review_drafts'),('public','teacher_task_reviews'),('public','teacher_task_source_files'),('public','teacher_task_storage_deletions'),('public','teacher_task_student_work'),('public','teacher_task_submissions'),('public','teacher_task_versions'),('public','teacher_task_work_events'),('public','unit_material_events'),('public','unit_material_versions'),('public','units'),('public','writing_assignment_events'),('public','writing_assignment_recipients'),('public','writing_assignments'),('public','written_reviews'),('public','written_submissions'),('public','written_task_versions'),('public','written_work')))),
  'defaultPrivileges',(SELECT jsonb_agg(jsonb_build_object('owner',pg_get_userbyid(d.defaclrole),'schema',n.nspname,'type',d.defaclobjtype,
    'acl',(SELECT jsonb_agg(jsonb_build_object('grantor',pg_get_userbyid(a.grantor),'grantee',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,a.privilege_type) FROM aclexplode(d.defaclacl) a)) ORDER BY pg_get_userbyid(d.defaclrole),n.nspname,d.defaclobjtype)
    FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE n.nspname IN('public','private') OR d.defaclnamespace=0)
)::text,'UTF8')),'hex') INTO actual;

IF actual IS DISTINCT FROM 'cd0bbcc7f96f11efd6b4e99757085e5c67362900f31ae2b974cb7817fe465689' THEN RAISE EXCEPTION 'sprint18_managed_after_catalogue_drift';END IF;END;$managed_scope$;
SET CONSTRAINTS ALL IMMEDIATE;NOTIFY pgrst,'reload schema';COMMIT;
