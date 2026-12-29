-- Emergency restore only. Requires separate approval and a quiet window.
-- Returns starts and answers of registered older courses to the exclusive lock.
-- Changes no user data.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'legacy_learning_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'legacy_learning_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

DO $change$
DECLARE spec record; fn record; after_fn record; definition text; step integer;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
  ('public.service_legacy_answer_response(uuid,uuid,text,jsonb,jsonb,jsonb)',
   'b3b729b246db32b5aac913a486e2424892a6163f6de9893d1a122724b677e2ae',
   'a0fd99d6bd6a927fb72f8a0f27baac2596d811c1ac3f828b32664f6566ef1b09',
   ARRAY[$edit$ PERFORM private.ct_legacy_answer_entry($1,$4);$edit$],
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$]),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)',
   '78c9d1eb6426f6f8df8eecb640ab125dc1a799b397577fb09c3c5fc5680367a8',
   '8b50ddfc93d15b3a0c61394dcc52060981d7fe4fbe7bfcf1dd288569bc464803',
   ARRAY[$edit$ PERFORM private.ct_legacy_start_entry($1,$2,$3,$4);$edit$],
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$]),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',
   '9f92b63d1f27cd6cb4f0cd507cafefde1a719b7c5302736725681c4f89547bc4',
   '0137e706613ccf15146cc498c4f423f07cda9cdfe7223db266192227e2152d82',
   ARRAY[$edit$ PERFORM private.ct_legacy_start_entry($1,$2,$3,$4);$edit$],
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$]),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',
   '51bd7e3763c90d6df9df75d5ec8b5bb074f1275e6972588030ee390b2c3e7a37',
   '9b1b3555408e761b1607fa9e475295e5aea6132e9820b4dc8a9e52d9a83b2402',
   ARRAY[$edit$ PERFORM private.ct_legacy_start_entry($1,$3,$4,$2);$edit$],
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$]),
  ('private.ct_existing_session_entry(uuid,uuid)',
   '8be0ea116f6a28d6e2bbaa0828138b9181e9b2e80243e259b632a6cf7b405b70',
   'a3d55633d207797523c55e94ceeda114da3d2840ab84b61e6bcab852c7a2eb58',
   ARRAY[$edit$   -- A registered older session has no enrollment or policy binding to compare.
   OR ((ct_row->>'assessment_policy_binding_id' IS NOT NULL OR private.ct_legacy_programme(
     (ct_row->>'assessment_blueprint_id')::uuid,(ct_row->>'curriculum_release_id')::uuid,ct_row->>'unit_code') IS NULL)
    AND NOT EXISTS(
     SELECT 1 FROM public.institutional_class_enrollments e$edit$,
   $edit$IS NOT DISTINCT FROM (ct_row->>'teacher_assignment_id')::uuid))
 THEN$edit$],
   ARRAY[$edit$   OR NOT EXISTS(
     SELECT 1 FROM public.institutional_class_enrollments e$edit$,
   $edit$IS NOT DISTINCT FROM (ct_row->>'teacher_assignment_id')::uuid)
 THEN$edit$]),
  ('private.ct_row_programmes(text,jsonb)',
   '7c1a79affc1378221487a3ddc0718c8e5ec27996003e5bf09ef2472dd221988b',
   '58051334bc5911c8b7f0f24b6a4cfeea04e01b961eea39d40c69edb45b993466',
   ARRAY[$edit$   OR p_row->>'institutional_class_enrollment_id' IS NULL OR p_row->>'governed_unit_id' IS NULL)
   -- A session of a registered older course has one programme through its
   -- immutable registration. The saved release and blueprint must agree below.
   AND (p_row->>'assessment_policy_binding_id' IS NOT NULL OR private.ct_legacy_programme(
     (p_row->>'assessment_blueprint_id')::uuid,(p_row->>'curriculum_release_id')::uuid,p_row->>'unit_code') IS NULL)
 THEN RETURN NULL; END IF;$edit$],
   ARRAY[$edit$   OR p_row->>'institutional_class_enrollment_id' IS NULL OR p_row->>'governed_unit_id' IS NULL)
 THEN RETURN NULL; END IF;$edit$])
 ) AS specs(signature,before_hash,after_hash,old_text,new_text) LOOP
   SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF NOT FOUND OR encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.before_hash
   THEN RAISE EXCEPTION 'legacy_learning_source_drift: %',spec.signature; END IF;
   definition:=pg_get_functiondef(fn.oid);
   -- Exactly one place per edit; result hash and all other metadata are checked below.
   FOR step IN 1..cardinality(spec.old_text) LOOP
     IF length(definition)-length(replace(definition,spec.old_text[step],''))<>length(spec.old_text[step])
     THEN RAISE EXCEPTION 'legacy_learning_definition_shape: %',spec.signature; END IF;
     definition:=replace(definition,spec.old_text[step],spec.new_text[step]);
   END LOOP;
   EXECUTE definition;
   SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
   IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.after_hash
      OR after_fn.metadata IS DISTINCT FROM fn.metadata
   THEN RAISE EXCEPTION 'legacy_learning_result_changed: %',spec.signature; END IF;
   IF spec.signature LIKE 'public.%' THEN
     UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
       WHERE function_oid=fn.oid AND guarded_sha256=spec.before_hash;
     IF NOT FOUND THEN RAISE EXCEPTION 'legacy_learning_binding_drift: %',spec.signature; END IF;
   END IF;
 END LOOP;
END;
$change$;

DROP FUNCTION private.ct_legacy_start_entry(uuid,uuid,uuid,text);
DROP FUNCTION private.ct_legacy_answer_entry(uuid,jsonb);
DROP FUNCTION private.ct_legacy_programme(uuid,uuid,text);

COMMIT;
