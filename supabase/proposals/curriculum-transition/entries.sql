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
