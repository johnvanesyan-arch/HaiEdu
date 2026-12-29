-- Apply once, separately, in a quiet window after final-check-start-1.
-- Older courses keep their sessions without an assessment policy. Starting,
-- opening and answering in a registered older course takes the shared lock of
-- its programme plus the pupil's own lock, as every other course already does.
-- Unregistered or disagreeing sessions and answers without a session keep the
-- exclusive lock.
-- No table definition, trigger, content, scoring or learner data changes.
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
 -- Writes stay safe only while these guards resolve and recheck each row, and
 -- a registration can be neither changed nor removed.
 IF 9<>(SELECT count(*) FROM pg_proc p JOIN (VALUES
      ('private.ct_gate_global(boolean)','edad0ea4be081915993dcf49c9067a0326b9c4fa91590ca43f2c7277d22da119'),
      ('private.ct_gate_programme(uuid,boolean)','f5e418324d47871c701728a203e0858452e1bf2dbe4e25d27c9647263a6bb531'),
      ('private.ct_gate_learner(uuid)','62827ec59915be466dbea25d644fddd81dd74e622a6e288b6e8c7fd9fb194708'),
      ('private.ct_gate_assert_programmes(uuid[])','2c74b5992836dacad26a8d03bc5b6eb2c45135e4e4144de856743f352577d745'),
      ('private.ct_writer_row_guard()','4648908f1c8c7db07c1bc74ca19a528cb1640b05a0c49603a80b881abe49b2de'),
      ('private.ct_routing_changed(text,jsonb,jsonb)','b2c07a3882dc28902824db329f16292423ee780ef9298d858a2354d4c031702c'),
      ('private.ct_answer_link_update_safe(text,jsonb,jsonb)','bd3ca3d740cf3a2321ab39bb6a54fb9553b6ec856af0c52ddc19d52a16a010e2'),
      ('private.ct_learner_resource_guard(text,text,jsonb,jsonb,text)','99704c39b1ef6ae027b2df15624a2126809d8b5c77a21f7b3e81b097c38b1c6a'),
      ('private.record_session_answer_before_recovery(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,numeric,boolean,text,boolean,integer,timestamp with time zone)','66bc6e8b76046c4d8e7a9e00a6db2287213f6b85e029c659453e3ea6e6836008')
    ) AS pins(signature,body_hash) ON p.oid=to_regprocedure(pins.signature)
      AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=pins.body_hash)
    OR 1<>(SELECT count(*) FROM pg_trigger WHERE tgenabled<>'D'
      AND tgrelid='public.legacy_learning_blueprint_mappings'::regclass AND tgname='legacy_learning_mapping_immutable')
    OR 12<>(SELECT count(*) FROM pg_trigger WHERE tgenabled='A'
      AND tgname IN ('000000_ct_gate_before','000000_ct_gate_statement','zzzzzz_ct_gate_after')
      AND tgrelid IN ('public.legacy_learning_blueprint_mappings'::regclass,'public.learning_sessions'::regclass,
        'public.learning_session_items'::regclass,'public.recommendation_events'::regclass))
 THEN RAISE EXCEPTION 'legacy_learning_guard_drift'; END IF;
END;
$guard$;

-- The programme of a registered older course, or NULL when anything disagrees.
-- A registration can be added but never changed or removed, so a request can
-- only move from the exclusive lock to this narrower one, never back.
CREATE FUNCTION private.ct_legacy_programme(p_blueprint uuid,p_release uuid,p_unit_code text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $function$
 SELECT m.subject_program_id FROM public.legacy_learning_blueprint_mappings m
 JOIN public.assessment_blueprints b ON b.id=m.assessment_blueprint_id
 JOIN public.curriculum_releases r ON r.id=m.curriculum_release_id
 JOIN public.units u ON u.id=m.unit_id
 WHERE m.assessment_blueprint_id=p_blueprint AND m.curriculum_release_id=p_release AND m.unit_code_snapshot=p_unit_code
   AND b.curriculum_release_id=m.curriculum_release_id AND b.unit_id=m.unit_id AND u.code=m.unit_code_snapshot
   AND r.subject_program_id=m.subject_program_id AND u.subject_program_id=m.subject_program_id;
$function$;

-- Lock order is unchanged: everyone's shared lock, the programme, the pupil.
CREATE FUNCTION private.ct_legacy_start_entry(p_student uuid,p_release uuid,p_blueprint uuid,p_unit_code text)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_programme uuid;
BEGIN
 PERFORM private.ct_gate_global(false);
 ct_programme:=private.ct_legacy_programme(p_blueprint,p_release,p_unit_code);
 IF p_student IS NULL OR ct_programme IS NULL THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_gate_programme(ct_programme,false);
 PERFORM private.ct_gate_learner(p_student);
END;$function$;

CREATE FUNCTION private.ct_legacy_answer_entry(p_student uuid,p_request jsonb)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_session uuid;
BEGIN
 PERFORM private.ct_gate_global(false);
 BEGIN ct_session:=(p_request->>'sessionId')::uuid;
 EXCEPTION WHEN invalid_text_representation THEN ct_session:=NULL; END;
 IF p_student IS NULL OR ct_session IS NULL THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
 PERFORM private.ct_existing_session_entry(p_student,ct_session);
END;$function$;

REVOKE ALL ON FUNCTION private.ct_legacy_programme(uuid,uuid,text),private.ct_legacy_start_entry(uuid,uuid,uuid,text),
 private.ct_legacy_answer_entry(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.ct_legacy_start_entry(uuid,uuid,uuid,text),private.ct_legacy_answer_entry(uuid,jsonb) TO service_role;

DO $change$
DECLARE spec record; fn record; after_fn record; definition text; step integer;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
  ('private.ct_row_programmes(text,jsonb)',
   '58051334bc5911c8b7f0f24b6a4cfeea04e01b961eea39d40c69edb45b993466',
   '7c1a79affc1378221487a3ddc0718c8e5ec27996003e5bf09ef2472dd221988b',
   ARRAY[$edit$   OR p_row->>'institutional_class_enrollment_id' IS NULL OR p_row->>'governed_unit_id' IS NULL)
 THEN RETURN NULL; END IF;$edit$],
   ARRAY[$edit$   OR p_row->>'institutional_class_enrollment_id' IS NULL OR p_row->>'governed_unit_id' IS NULL)
   -- A session of a registered older course has one programme through its
   -- immutable registration. The saved release and blueprint must agree below.
   AND (p_row->>'assessment_policy_binding_id' IS NOT NULL OR private.ct_legacy_programme(
     (p_row->>'assessment_blueprint_id')::uuid,(p_row->>'curriculum_release_id')::uuid,p_row->>'unit_code') IS NULL)
 THEN RETURN NULL; END IF;$edit$]),
  ('private.ct_existing_session_entry(uuid,uuid)',
   'a3d55633d207797523c55e94ceeda114da3d2840ab84b61e6bcab852c7a2eb58',
   '8be0ea116f6a28d6e2bbaa0828138b9181e9b2e80243e259b632a6cf7b405b70',
   ARRAY[$edit$   OR NOT EXISTS(
     SELECT 1 FROM public.institutional_class_enrollments e$edit$,
   $edit$IS NOT DISTINCT FROM (ct_row->>'teacher_assignment_id')::uuid)
 THEN$edit$],
   ARRAY[$edit$   -- A registered older session has no enrollment or policy binding to compare.
   OR ((ct_row->>'assessment_policy_binding_id' IS NOT NULL OR private.ct_legacy_programme(
     (ct_row->>'assessment_blueprint_id')::uuid,(ct_row->>'curriculum_release_id')::uuid,ct_row->>'unit_code') IS NULL)
    AND NOT EXISTS(
     SELECT 1 FROM public.institutional_class_enrollments e$edit$,
   $edit$IS NOT DISTINCT FROM (ct_row->>'teacher_assignment_id')::uuid))
 THEN$edit$]),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',
   '9b1b3555408e761b1607fa9e475295e5aea6132e9820b4dc8a9e52d9a83b2402',
   '51bd7e3763c90d6df9df75d5ec8b5bb074f1275e6972588030ee390b2c3e7a37',
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$],
   ARRAY[$edit$ PERFORM private.ct_legacy_start_entry($1,$3,$4,$2);$edit$]),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',
   '0137e706613ccf15146cc498c4f423f07cda9cdfe7223db266192227e2152d82',
   '9f92b63d1f27cd6cb4f0cd507cafefde1a719b7c5302736725681c4f89547bc4',
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$],
   ARRAY[$edit$ PERFORM private.ct_legacy_start_entry($1,$2,$3,$4);$edit$]),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)',
   '8b50ddfc93d15b3a0c61394dcc52060981d7fe4fbe7bfcf1dd288569bc464803',
   '78c9d1eb6426f6f8df8eecb640ab125dc1a799b397577fb09c3c5fc5680367a8',
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$],
   ARRAY[$edit$ PERFORM private.ct_legacy_start_entry($1,$2,$3,$4);$edit$]),
  ('public.service_legacy_answer_response(uuid,uuid,text,jsonb,jsonb,jsonb)',
   'a0fd99d6bd6a927fb72f8a0f27baac2596d811c1ac3f828b32664f6566ef1b09',
   'b3b729b246db32b5aac913a486e2424892a6163f6de9893d1a122724b677e2ae',
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$],
   ARRAY[$edit$ PERFORM private.ct_legacy_answer_entry($1,$4);$edit$])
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

COMMIT;
