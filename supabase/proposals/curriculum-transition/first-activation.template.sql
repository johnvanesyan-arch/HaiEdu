-- LOCAL candidate definitions. The builder wraps these in a guarded atomic
-- installer. No existing curriculum/learner row is changed by installation.

CREATE FUNCTION private.curriculum_first_activation_normalize(p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE key text; ids text[]; operation jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN('preview','commit') OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR octet_length(p_payload::text)>1048576
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF NOT(p_payload ?& ARRAY['subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants'])
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN('subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants','requestId','reason','expectedStateSha256'))
   OR p_payload->'fromReleaseId' IS DISTINCT FROM 'null'::jsonb
   OR p_payload->'direction' IS DISTINCT FROM '"first_activation"'::jsonb
   OR p_payload->'targetStatus' IS DISTINCT FROM '"pilot"'::jsonb
   OR p_payload->'plannedGrants' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 FOREACH key IN ARRAY ARRAY['subjectProgramId','toReleaseId'] LOOP
   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM 'string'
     OR (p_payload->>key)!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 END LOOP;
 IF jsonb_typeof(p_payload->'unitIds') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF jsonb_array_length(p_payload->'unitIds') NOT BETWEEN 1 AND 10000
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'unitIds') u WHERE jsonb_typeof(u) IS DISTINCT FROM 'string'
     OR (u#>>'{}')!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 SELECT array_agg(lower(u#>>'{}') ORDER BY lower(u#>>'{}')) INTO ids FROM jsonb_array_elements(p_payload->'unitIds') u;
 IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 operation:=jsonb_build_object('subjectProgramId',lower(p_payload->>'subjectProgramId'),'fromReleaseId',NULL,
   'toReleaseId',lower(p_payload->>'toReleaseId'),'unitIds',to_jsonb(ids),'direction','first_activation','targetStatus','pilot','plannedGrants','[]'::jsonb);
 IF p_action='preview' THEN
   IF p_payload ?| ARRAY['requestId','reason','expectedStateSha256'] THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 ELSE
   IF NOT(p_payload ?& ARRAY['requestId','reason','expectedStateSha256'])
     OR jsonb_typeof(p_payload->'requestId') IS DISTINCT FROM 'string' OR p_payload->>'requestId'!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
     OR jsonb_typeof(p_payload->'reason') IS DISTINCT FROM 'string' OR char_length(btrim(p_payload->>'reason')) NOT BETWEEN 1 AND 2000
     OR jsonb_typeof(p_payload->'expectedStateSha256') IS DISTINCT FROM 'string' OR p_payload->>'expectedStateSha256'!~'^[a-f0-9]{64}$'
   THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 END IF;
 RETURN operation;
END;$function$;

CREATE FUNCTION private.curriculum_first_activation_history_present(p_operation jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path='' AS $function$
DECLARE programme uuid:=(p_operation->>'subjectProgramId')::uuid; releases uuid[]; units uuid[]; codes text[];
 blueprints uuid[]; items uuid[]; sessions uuid[]; families uuid[];
BEGIN
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO releases FROM public.curriculum_releases WHERE subject_program_id=programme;
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO units FROM public.units WHERE subject_program_id=programme;
 SELECT coalesce(array_agg(DISTINCT code),ARRAY[]::text[]) INTO codes FROM(
   SELECT u.code FROM public.units u WHERE u.id=ANY(units)
   UNION SELECT ru.unit_code_snapshot FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=ANY(releases)) x;
 SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO blueprints FROM public.assessment_blueprints WHERE curriculum_release_id=ANY(releases) OR unit_id=ANY(units);
 SELECT coalesce(array_agg(DISTINCT item_id),ARRAY[]::uuid[]) INTO items FROM public.assessment_blueprint_items WHERE assessment_blueprint_id=ANY(blueprints);
 -- Source-family UUIDs belong to shared stimulus provenance, not assessment
 -- item-family taxonomy. Stay inside the existing105 guarded relations: no
 -- live audio/passage metadata lookup is introduced by this history check.
 SELECT coalesce(array_agg(DISTINCT id),ARRAY[]::uuid[]) INTO families FROM(
   SELECT t.source_family_id id FROM public.learning_task_set_versions t WHERE t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)
   UNION SELECT li.source_family_id_snapshot FROM public.learning_session_items li LEFT JOIN public.learning_sessions s ON s.id=li.session_id
     WHERE li.source_family_id_snapshot IS NOT NULL AND li.item_id=ANY(items)
       AND(s.id IS NULL OR s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)
         OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))) x;
 SELECT coalesce(array_agg(s.id),ARRAY[]::uuid[]) INTO sessions FROM public.learning_sessions s
 WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.assessment_blueprint_id=ANY(blueprints)
   OR s.governed_unit_id=ANY(units)
   OR(s.assessment_policy_binding_id IS NULL AND s.unit_code=ANY(codes)
     AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id)
       OR s.curriculum_release_id=ANY(releases)));
 IF cardinality(sessions)>0 THEN RETURN true; END IF;
 RETURN EXISTS(SELECT 1 FROM public.attempts a WHERE a.curriculum_release_id=ANY(releases) OR a.assessment_blueprint_id=ANY(blueprints)
     OR(a.item_id=ANY(items) AND(a.learning_session_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.id=a.learning_session_id))))
   OR EXISTS(SELECT 1 FROM public.written_work w WHERE w.subject_program_id=programme OR w.curriculum_release_id=ANY(releases) OR w.unit_id=ANY(units))
   OR EXISTS(SELECT 1 FROM public.teacher_task_deliveries d WHERE d.curriculum_release_id=ANY(releases) OR d.unit_id=ANY(units))
   OR EXISTS(SELECT 1 FROM public.writing_assignment_recipients x JOIN public.writing_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))
   OR EXISTS(SELECT 1 FROM public.resource_assignment_recipients x JOIN public.resource_assignments a ON a.id=x.assignment_id WHERE a.subject_program_id=programme OR a.curriculum_release_id=ANY(releases) OR a.unit_id=ANY(units))
   OR EXISTS(SELECT 1 FROM public.student_skill_mastery_by_release x WHERE x.curriculum_release_id=ANY(releases))
   OR EXISTS(SELECT 1 FROM public.chapter_mastery_states x WHERE x.curriculum_release_id=ANY(releases)
     OR(x.unit_code=ANY(codes) AND(x.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=x.curriculum_release_id))))
   OR EXISTS(SELECT 1 FROM public.student_item_exposure_events x WHERE x.curriculum_release_id=ANY(releases))
   OR EXISTS(SELECT 1 FROM public.learning_source_family_exposures x
     LEFT JOIN public.learning_session_items li ON li.id=x.session_item_id LEFT JOIN public.learning_sessions s ON s.id=li.session_id
     LEFT JOIN public.learning_task_set_versions t ON t.id=x.task_set_version_id
     WHERE s.subject_program_id=programme OR s.curriculum_release_id=ANY(releases) OR s.governed_unit_id=ANY(units)
       OR t.curriculum_release_id=ANY(releases) OR t.unit_id=ANY(units)
       OR((s.id IS NULL OR(s.subject_program_id IS NULL AND(s.curriculum_release_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.id=s.curriculum_release_id))))
         AND(x.source_family_id=ANY(families) OR li.item_id=ANY(items))))
   OR EXISTS(SELECT 1 FROM public.recommendation_events x WHERE x.curriculum_release_id=ANY(releases) OR x.assessment_blueprint_id=ANY(blueprints))
   OR EXISTS(SELECT 1 FROM private.baseline_compatibility_mappings m JOIN private.baseline_compatibility_versions v ON v.id=m.version_id
     WHERE m.target_release_id=ANY(releases) OR v.source_release_id=ANY(releases) OR v.target_release_id=ANY(releases));
END;$function$;

CREATE FUNCTION private.curriculum_first_activation_observe(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE observed jsonb; reasons text[]; programme uuid:=(p_operation->>'subjectProgramId')::uuid;
 target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];
BEGIN
 -- Reuse the current a23 scope/content/unfinished-work/provenance assessment.
 -- Only the four checks that inherently require an active source are replaced.
 observed:=private.curriculum_transition_observe(p_operation);
 SELECT coalesce(array_agg(value#>>'{}'),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->'blockingReasons')
 WHERE value#>>'{}'<>ALL(ARRAY['release_scope_invalid','whole_release_unit_scope_required','release_status_invalid','active_delivery_claim_invalid']);
 SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>'toReleaseId')::uuid;
 SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->'unitIds');
 SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;
 IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM programme
   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p WHERE p.id=programme)
   OR EXISTS(SELECT 1 FROM public.curriculum_release_units ru JOIN public.units u ON u.id=ru.unit_id WHERE ru.curriculum_release_id=target.id AND u.subject_program_id<>programme)
 THEN reasons:=array_append(reasons,'release_scope_invalid'); END IF;
 IF target.status IS DISTINCT FROM 'draft' THEN reasons:=array_append(reasons,'release_status_invalid'); END IF;
 IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,'whole_release_unit_scope_required'); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id
   WHERE p.id=programme AND p.status='published' AND s.status='published'
     AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date) AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))
   OR EXISTS(SELECT 1 FROM public.units u WHERE u.id=ANY(requested) AND u.status<>'published')
 THEN reasons:=array_append(reasons,'activation_gates_incomplete'); END IF;
 IF EXISTS(SELECT 1 FROM public.curriculum_releases r WHERE r.subject_program_id=programme
      AND(r.status IN('pilot','production','retired') OR r.activated_at IS NOT NULL OR r.activated_by IS NOT NULL))
   OR EXISTS(SELECT 1 FROM private.active_curriculum_release_units a LEFT JOIN public.curriculum_releases r ON r.id=a.curriculum_release_id
      LEFT JOIN public.units u ON u.id=a.unit_id WHERE r.subject_program_id=programme OR u.subject_program_id=programme)
   OR EXISTS(SELECT 1 FROM private.curriculum_transition_receipts r WHERE r.operation->>'subjectProgramId'=programme::text)
 THEN reasons:=array_append(reasons,'first_activation_not_first'); END IF;
 IF private.curriculum_first_activation_history_present(p_operation) THEN reasons:=array_append(reasons,'first_activation_history_present'); END IF;
 RETURN jsonb_build_object('blockingReasons',(SELECT coalesce(jsonb_agg(x ORDER BY x),'[]'::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),
   'counts',observed->'counts','contexts',observed->'contexts','historicalStudentIds',observed->'historicalStudentIds');
END;$function$;

CREATE FUNCTION private.curriculum_first_activation_state(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE facts jsonb;
BEGIN
 -- A post-pilot observation may correctly report not-first/status blockers.
 -- State capture/finalization never requires the operation to remain ready.
 facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_first_activation_observe(p_operation));
 -- First-ever eligibility correctly becomes false after activation. Publication
 -- and effective-window authority must still be live AFTER the heavy capture,
 -- including when no active enrollment supplies an authority witness.
 IF NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id
     JOIN public.curriculum_releases r ON r.subject_program_id=p.id
     WHERE p.id=(p_operation->>'subjectProgramId')::uuid AND r.id=(p_operation->>'toReleaseId')::uuid
       AND p.status='published' AND s.status='published' AND r.status IN('draft','pilot')
       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)
       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date)
       AND(r.effective_from IS NULL OR r.effective_from<=clock_timestamp()::date)
       AND(r.effective_to IS NULL OR r.effective_to>=clock_timestamp()::date))
   OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_operation->'unitIds') AS requested_unit(value)
     LEFT JOIN public.units u ON u.id=requested_unit.value::uuid
     WHERE u.id IS NULL OR u.status<>'published' OR u.subject_program_id<>(p_operation->>'subjectProgramId')::uuid)
 THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
 RETURN jsonb_build_object('dataSha256',facts->>'dataSha256','historySha256',facts->>'preservationHistorySha256','authoritySha256',facts->>'authoritySha256');
END;$function$;

CREATE FUNCTION private.ct_first_activation_footprint_begin(p_operation jsonb,p_actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; claim record; scope_row jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF p_operation->>'direction'<>'first_activation' OR p_operation->'fromReleaseId' IS DISTINCT FROM 'null'::jsonb
   OR p_operation->>'targetStatus'<>'pilot' OR p_operation->'plannedGrants' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>'toReleaseId')::uuid;
 SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->'unitIds');
 SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;
 IF target.subject_program_id IS DISTINCT FROM(p_operation->>'subjectProgramId')::uuid OR target.status<>'draft'
   OR target.activated_at IS NOT NULL OR target.activated_by IS NOT NULL OR requested IS NULL OR requested IS DISTINCT FROM actual
   OR jsonb_array_length(private.curriculum_first_activation_observe(p_operation)->'blockingReasons')<>0
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();
 DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();
 -- The unchanged private NONNULL permit schema uses target as its internal
 -- from/to sentinel. The public operation retains its genuine NULL source.
 INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)
 VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),'applying',target.subject_program_id,target.id,target.id,requested,true,clock_timestamp(),repeat('0',64))
 ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,
   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=true,started_at=excluded.started_at,operation_hash=excluded.operation_hash;
 UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-'plannedGrants') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 PERFORM private.ct_footprint_expect('public.curriculum_releases','UPDATE',to_jsonb(target),to_jsonb(target)||jsonb_build_object('status','pilot','activated_by',p_actor));
 FOR claim IN SELECT ru.unit_id,target.id curriculum_release_id FROM public.curriculum_release_units ru WHERE ru.curriculum_release_id=target.id ORDER BY ru.unit_id LOOP
   PERFORM private.ct_footprint_expect('private.active_curriculum_release_units','INSERT',NULL,to_jsonb(claim));
 END LOOP;
 scope_row:=jsonb_build_object('backend_pid',pg_backend_pid(),'transaction_id',txid_current(),'from_release_id',target.id,'to_release_id',target.id,'from_status','draft','to_status','pilot');
 PERFORM private.ct_footprint_expect('private.curriculum_transition_scopes','INSERT',NULL,scope_row);
 PERFORM private.ct_footprint_expect('private.curriculum_transition_scopes','DELETE',scope_row,NULL);
END;$function$;

CREATE FUNCTION public.service_curriculum_first_activation(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;
 receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'curriculum_transition_isolation_required'; END IF;
 operation:=private.curriculum_first_activation_normalize(p_action,p_payload);
 IF p_action='preview' THEN
   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);
   observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);
   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);
   RETURN jsonb_build_object('version','curriculum-transition-v1','action','preview','readOnly',true,'executionAllowed',false,'stateSha256',preview->>'sha256','historySha256',preview->>'historySha256',
     'counts',observed->'counts','blockingReasons',observed->'blockingReasons','ready',jsonb_array_length(observed->'blockingReasons')=0);
 END IF;
 PERFORM private.ct_gate_global(false);PERFORM private.ct_gate_programme((operation->>'subjectProgramId')::uuid,true);
 PERFORM private.curriculum_transition_lock_closure();PERFORM private.curriculum_transition_preflight_actor(p_actor_id,p_auth_session_id);
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 request_hash:=encode(sha256(convert_to(jsonb_build_object('operation',operation,'expectedStateSha256',p_payload->>'expectedStateSha256','reason',p_payload->>'reason')::text,'UTF8')),'hex');
 SELECT * INTO receipt FROM private.curriculum_transition_receipts r WHERE r.actor_id=p_actor_id AND r.request_id=(p_payload->>'requestId')::uuid;
 IF FOUND THEN
   IF receipt.request_hash IS DISTINCT FROM request_hash THEN RAISE EXCEPTION 'curriculum_transition_idempotency_conflict'; END IF;
   PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
   RETURN jsonb_build_object('version','curriculum-transition-v1','action','commit','receipt',private.curriculum_transition_receipt_json(receipt),'idempotent',true);
 END IF;
 PERFORM private.curriculum_transition_try_learners(operation);PERFORM private.curriculum_transition_preflight_rows(operation);
 observed:=private.curriculum_first_activation_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);
 before_state:=jsonb_build_object('dataSha256',preview->>'dataSha256','historySha256',preview->>'preservationHistorySha256','authoritySha256',preview->>'authoritySha256');
 IF preview->>'sha256' IS DISTINCT FROM p_payload->>'expectedStateSha256' THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 IF jsonb_array_length(observed->'blockingReasons')<>0 THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
 SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>'toReleaseId')::uuid;
 PERFORM private.ct_first_activation_footprint_begin(operation,p_actor_id);
 INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)
 VALUES(pg_backend_pid(),txid_current(),(operation->>'toReleaseId')::uuid,(operation->>'toReleaseId')::uuid,'draft','pilot');
 UPDATE public.curriculum_releases SET status='pilot',activated_by=p_actor_id WHERE id=(operation->>'toReleaseId')::uuid;
 SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>'toReleaseId')::uuid;
 IF(target_after-ARRAY['status','updated_at','activated_at','activated_by']) IS DISTINCT FROM(target_before-ARRAY['status','updated_at','activated_at','activated_by'])
   OR target_after->>'activated_by' IS DISTINCT FROM p_actor_id::text OR target_after->>'activated_at' IS NULL
 THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 after_state:=private.curriculum_first_activation_state(operation);
 IF after_state->>'authoritySha256' IS DISTINCT FROM before_state->>'authoritySha256' THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 IF after_state->>'historySha256' IS DISTINCT FROM before_state->>'historySha256' THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 PERFORM private.ct_footprint_business_done();
 SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object('id',gen_random_uuid(),'actor_id',p_actor_id,'actor_session_id',p_auth_session_id,
   'request_id',p_payload->>'requestId','request_hash',request_hash,'operation',operation-'plannedGrants','counts',observed->'counts','before_state_sha256',preview->>'sha256',
   'post_state_sha256',after_state->>'dataSha256','history_sha256',after_state->>'historySha256','digest_version','scoped-v2'));
 PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);
 INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)
 VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;
 FOR context_row IN SELECT value FROM jsonb_array_elements(observed->'contexts') LOOP
   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)
   VALUES(receipt.id,(context_row->>'studentId')::uuid,(context_row->>'enrollmentId')::uuid,(context_row->>'unitId')::uuid,NULL,NULL);
 END LOOP;
 FOR student IN SELECT value FROM jsonb_array_elements_text(observed->'historicalStudentIds') LOOP
   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN
     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);
   END IF;
 END LOOP;
 PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 RETURN jsonb_build_object('version','curriculum-transition-v1','action','commit','receipt',private.curriculum_transition_receipt_json(receipt),'idempotent',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'curriculum_transition_invalid';
END;$function$;
