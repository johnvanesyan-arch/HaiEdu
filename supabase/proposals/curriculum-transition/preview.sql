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
