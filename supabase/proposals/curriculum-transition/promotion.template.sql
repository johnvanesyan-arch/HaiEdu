-- LOCAL same-release promotion candidate. The builder wraps these definitions
-- in an atomic drift-guarded installer; installation changes no business row.

CREATE FUNCTION private.curriculum_promotion_normalize(p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $function$
DECLARE key text; ids text[]; operation jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN('preview','commit') OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR octet_length(p_payload::text)>1048576
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF NOT(p_payload ?& ARRAY['subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants'])
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN('subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants','requestId','reason','expectedStateSha256'))
   OR p_payload->'direction' IS DISTINCT FROM '"promotion"'::jsonb
   OR p_payload->'targetStatus' IS DISTINCT FROM '"production"'::jsonb
   OR p_payload->'plannedGrants' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 FOREACH key IN ARRAY ARRAY['subjectProgramId','fromReleaseId','toReleaseId'] LOOP
   IF jsonb_typeof(p_payload->key) IS DISTINCT FROM 'string'
     OR (p_payload->>key)!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 END LOOP;
 IF (p_payload->>'fromReleaseId')::uuid IS DISTINCT FROM (p_payload->>'toReleaseId')::uuid THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF jsonb_typeof(p_payload->'unitIds') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF jsonb_array_length(p_payload->'unitIds') NOT BETWEEN 1 AND 10000
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'unitIds') u WHERE jsonb_typeof(u) IS DISTINCT FROM 'string'
     OR (u#>>'{}')!~*'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 SELECT array_agg(lower(u#>>'{}') ORDER BY lower(u#>>'{}')) INTO ids FROM jsonb_array_elements(p_payload->'unitIds') u;
 IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 operation:=jsonb_build_object('subjectProgramId',lower(p_payload->>'subjectProgramId'),'fromReleaseId',lower(p_payload->>'fromReleaseId'),
   'toReleaseId',lower(p_payload->>'toReleaseId'),'unitIds',to_jsonb(ids),'direction','promotion','targetStatus','production','plannedGrants','[]'::jsonb);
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

-- Read-only readiness for the real pre/post status. A complete active pilot
-- header set is promoted in place; parallel production variants are forbidden.
-- The original release activation and deferred frozen-content triggers remain
-- independently enabled and execute on the actual status changes.
CREATE FUNCTION private.curriculum_promotion_ready(p_operation jsonb,p_status text)
RETURNS boolean LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[];
 required_gates text[]:=ARRAY['official_programme_identified','normative_sources_registered','outcomes_reconciled','skills_mapped','assessment_scope_bound','content_qa_passed','external_sme_approved'];
BEGIN
 IF p_status IS NULL OR p_status NOT IN('pilot','production') THEN RETURN false; END IF;
 SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>'toReleaseId')::uuid;
 SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->'unitIds');
 SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;
 IF target.id IS NULL OR target.subject_program_id IS DISTINCT FROM(p_operation->>'subjectProgramId')::uuid
   OR target.status IS DISTINCT FROM p_status OR target.activated_at IS NULL OR requested IS NULL OR requested IS DISTINCT FROM actual
   OR NOT EXISTS(SELECT 1 FROM public.subject_programs p JOIN public.subjects s ON s.id=p.subject_id
     WHERE p.id=target.subject_program_id AND p.status='published' AND s.status='published'
       AND(p.effective_from IS NULL OR p.effective_from<=clock_timestamp()::date)
       AND(p.effective_to IS NULL OR p.effective_to>=clock_timestamp()::date))
   OR EXISTS(SELECT 1 FROM unnest(requested) AS requested_unit(value) LEFT JOIN public.units u ON u.id=requested_unit.value
     WHERE u.id IS NULL OR u.status<>'published' OR u.subject_program_id IS DISTINCT FROM target.subject_program_id)
   OR(target.effective_from IS NOT NULL AND target.effective_from>clock_timestamp()::date)
   OR(target.effective_to IS NOT NULL AND target.effective_to<clock_timestamp()::date)
 THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM unnest(required_gates) AS required_gate(value) WHERE NOT EXISTS(
     SELECT 1 FROM public.curriculum_release_gate_checks g WHERE g.curriculum_release_id=target.id AND g.gate_code=required_gate.value AND g.status='passed'))
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id)
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=target.id)
   OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_item_families WHERE curriculum_release_id=target.id)
   OR(SELECT count(*) FROM public.curriculum_release_reconciliations rr JOIN public.curriculum_reconciliation_runs r ON r.id=rr.reconciliation_id AND r.unit_id=rr.unit_id
     WHERE rr.curriculum_release_id=target.id AND r.status='complete')<>cardinality(requested)
   OR EXISTS(SELECT 1 FROM unnest(requested) AS requested_unit(value) CROSS JOIN(VALUES('diagnostic'),('practice'),('mastery_check')) AS required_purpose(value)
     WHERE(SELECT count(*) FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.unit_id=requested_unit.value
       AND b.purpose=required_purpose.value AND b.status=p_status)<>1)
   OR EXISTS(SELECT 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status IN('pilot','production')
     AND(b.status<>p_status OR NOT(b.unit_id=ANY(requested)) OR b.published_at IS NULL))
   OR EXISTS(SELECT 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status IN('pilot','production')
     GROUP BY b.unit_id,b.purpose HAVING count(*)<>1)
 THEN RETURN false; END IF;
 RETURN true;
END;$function$;

CREATE FUNCTION private.curriculum_promotion_observe(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE observed jsonb; reasons text[]; target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; active uuid[];
BEGIN
 observed:=private.curriculum_transition_observe(p_operation);
 -- Source replacement, migration and unfinished-work disposition do not occur
 -- for this same-release operation. Retain their measured counts, all original
 -- contexts/history and every unrelated provenance/content/mapping blocker.
 SELECT coalesce(array_agg(value#>>'{}'),ARRAY[]::text[]) INTO reasons FROM jsonb_array_elements(observed->'blockingReasons')
 WHERE value#>>'{}'<>ALL(ARRAY['release_scope_invalid','release_status_invalid','activation_gates_incomplete',
   'unfinished_work_requires_disposition','outstanding_upload_lease','target_prerequisite_unresolved']);
 SELECT * INTO target FROM public.curriculum_releases WHERE id=(p_operation->>'toReleaseId')::uuid;
 SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->'unitIds');
 SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;
 SELECT array_agg(unit_id ORDER BY unit_id) INTO active FROM private.active_curriculum_release_units WHERE curriculum_release_id=target.id;
 IF target.id IS NULL OR target.id IS DISTINCT FROM(p_operation->>'fromReleaseId')::uuid
   OR target.subject_program_id IS DISTINCT FROM(p_operation->>'subjectProgramId')::uuid
 THEN reasons:=array_append(reasons,'release_scope_invalid'); END IF;
 IF target.status IS DISTINCT FROM 'pilot' THEN reasons:=array_append(reasons,'release_status_invalid'); END IF;
 IF target.activated_at IS NULL THEN reasons:=array_append(reasons,'incomplete_activation_metadata'); END IF;
 IF requested IS NULL OR requested IS DISTINCT FROM actual THEN reasons:=array_append(reasons,'whole_release_unit_scope_required'); END IF;
 IF requested IS NULL OR requested IS DISTINCT FROM active THEN reasons:=array_append(reasons,'active_delivery_claim_invalid'); END IF;
 IF NOT private.curriculum_promotion_ready(p_operation,coalesce(target.status,''))
 THEN reasons:=array_append(reasons,'activation_gates_incomplete'); END IF;
 RETURN jsonb_build_object('blockingReasons',(SELECT coalesce(jsonb_agg(x ORDER BY x),'[]'::jsonb) FROM(SELECT DISTINCT unnest(reasons) x) r),
   'counts',observed->'counts','contexts',observed->'contexts','historicalStudentIds',observed->'historicalStudentIds');
END;$function$;

CREATE FUNCTION private.curriculum_promotion_state(p_operation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE facts jsonb; status text;
BEGIN
 -- Post-promotion observation correctly reports release_status_invalid. State
 -- capture never requires the operation to remain in its pre-promotion phase.
 facts:=private.curriculum_transition_preview_state(p_operation,private.curriculum_promotion_observe(p_operation));
 SELECT r.status INTO status FROM public.curriculum_releases r WHERE r.id=(p_operation->>'toReleaseId')::uuid;
 -- Recheck live publication, all original production gates including SME and
 -- effective windows AFTER heavy capture, even for an empty/inactive roster.
 IF NOT private.curriculum_promotion_ready(p_operation,status) THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
 RETURN jsonb_build_object('dataSha256',facts->>'dataSha256','historySha256',facts->>'preservationHistorySha256','authoritySha256',facts->>'authoritySha256');
END;$function$;

CREATE FUNCTION private.ct_promotion_footprint_begin(p_operation jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE target public.curriculum_releases%rowtype; requested uuid[]; actual uuid[]; active uuid[]; claim record; blueprint record; scope_row jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM private.ct_footprint_transactions WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current())
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 IF p_operation->>'direction'<>'promotion' OR p_operation->>'fromReleaseId' IS DISTINCT FROM p_operation->>'toReleaseId'
   OR p_operation->>'targetStatus'<>'production' OR p_operation->'plannedGrants' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=(p_operation->>'toReleaseId')::uuid;
 SELECT array_agg(value::uuid ORDER BY value::uuid) INTO requested FROM jsonb_array_elements_text(p_operation->'unitIds');
 SELECT array_agg(unit_id ORDER BY unit_id) INTO actual FROM public.curriculum_release_units WHERE curriculum_release_id=target.id;
 SELECT array_agg(unit_id ORDER BY unit_id) INTO active FROM private.active_curriculum_release_units WHERE curriculum_release_id=target.id;
 IF target.subject_program_id IS DISTINCT FROM(p_operation->>'subjectProgramId')::uuid OR target.status<>'pilot' OR target.activated_at IS NULL
   OR requested IS NULL OR requested IS DISTINCT FROM actual OR requested IS DISTINCT FROM active
   OR jsonb_array_length(private.curriculum_promotion_observe(p_operation)->'blockingReasons')<>0
 THEN RAISE EXCEPTION 'curriculum_transition_footprint_forbidden'; END IF;
 DELETE FROM private.ct_footprint_permits WHERE backend_pid=pg_backend_pid();
 DELETE FROM private.ct_footprint_mapping_links WHERE backend_pid=pg_backend_pid();
 INSERT INTO private.ct_footprint_transactions(backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,unit_ids,target_first_activation,started_at,operation_hash)
 VALUES(pg_backend_pid(),txid_current(),gen_random_uuid(),'applying',target.subject_program_id,target.id,target.id,requested,false,clock_timestamp(),repeat('0',64))
 ON CONFLICT(backend_pid) DO UPDATE SET transaction_id=excluded.transaction_id,nonce=excluded.nonce,phase=excluded.phase,programme_id=excluded.programme_id,
   from_release_id=excluded.from_release_id,to_release_id=excluded.to_release_id,unit_ids=excluded.unit_ids,target_first_activation=false,started_at=excluded.started_at,operation_hash=excluded.operation_hash;
 UPDATE private.ct_footprint_transactions SET operation_hash=private.ct_footprint_digest(p_operation-'plannedGrants') WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 -- No blueprint mask is introduced: status is the sole permitted difference.
 FOR blueprint IN SELECT b.* FROM public.assessment_blueprints b WHERE b.curriculum_release_id=target.id AND b.status='pilot' ORDER BY b.id LOOP
   PERFORM private.ct_footprint_expect('public.assessment_blueprints','UPDATE',to_jsonb(blueprint),to_jsonb(blueprint)||jsonb_build_object('status','production'));
 END LOOP;
 PERFORM private.ct_footprint_expect('public.curriculum_releases','UPDATE',to_jsonb(target),to_jsonb(target)||jsonb_build_object('status','production'));
 FOR claim IN SELECT a.* FROM private.active_curriculum_release_units a WHERE a.curriculum_release_id=target.id ORDER BY a.unit_id LOOP
   PERFORM private.ct_footprint_expect('private.active_curriculum_release_units','DELETE',to_jsonb(claim),NULL);
   PERFORM private.ct_footprint_expect('private.active_curriculum_release_units','INSERT',NULL,to_jsonb(claim));
 END LOOP;
 scope_row:=jsonb_build_object('backend_pid',pg_backend_pid(),'transaction_id',txid_current(),'from_release_id',target.id,'to_release_id',target.id,'from_status','pilot','to_status','production');
 PERFORM private.ct_footprint_expect('private.curriculum_transition_scopes','INSERT',NULL,scope_row);
 PERFORM private.ct_footprint_expect('private.curriculum_transition_scopes','DELETE',scope_row,NULL);
END;$function$;

CREATE FUNCTION public.service_curriculum_promotion(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE operation jsonb; observed jsonb; preview jsonb; before_state jsonb; after_state jsonb; request_hash text;
 receipt private.curriculum_transition_receipts%rowtype; target_before jsonb; target_after jsonb; context_row jsonb; student text; mapping uuid;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'curriculum_transition_isolation_required'; END IF;
 operation:=private.curriculum_promotion_normalize(p_action,p_payload);
 IF p_action='preview' THEN
   PERFORM private.curriculum_transition_assert_preview_actor(p_actor_id,p_auth_session_id,p_aal);
   observed:=private.curriculum_promotion_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);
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
 -- Ordinary programme writers are already excluded. Refuse raw tuple-locking
 -- readers before any header write, instead of waiting in the UPDATE itself.
 PERFORM 1 FROM public.assessment_blueprints b WHERE b.curriculum_release_id=(operation->>'toReleaseId')::uuid ORDER BY b.id FOR UPDATE NOWAIT;
 observed:=private.curriculum_promotion_observe(operation);preview:=private.curriculum_transition_preview_state(operation,observed);
 before_state:=jsonb_build_object('dataSha256',preview->>'dataSha256','historySha256',preview->>'preservationHistorySha256','authoritySha256',preview->>'authoritySha256');
 IF preview->>'sha256' IS DISTINCT FROM p_payload->>'expectedStateSha256' THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 IF jsonb_array_length(observed->'blockingReasons')<>0 THEN RAISE EXCEPTION 'curriculum_transition_blocked'; END IF;
 SELECT to_jsonb(r) INTO target_before FROM public.curriculum_releases r WHERE r.id=(operation->>'toReleaseId')::uuid;
 PERFORM private.ct_promotion_footprint_begin(operation);
 INSERT INTO private.curriculum_transition_scopes(backend_pid,transaction_id,from_release_id,to_release_id,from_status,to_status)
 VALUES(pg_backend_pid(),txid_current(),(operation->>'toReleaseId')::uuid,(operation->>'toReleaseId')::uuid,'pilot','production');
 UPDATE public.assessment_blueprints SET status='production' WHERE curriculum_release_id=(operation->>'toReleaseId')::uuid AND status='pilot';
 UPDATE public.curriculum_releases SET status='production' WHERE id=(operation->>'toReleaseId')::uuid;
 SELECT to_jsonb(r) INTO target_after FROM public.curriculum_releases r WHERE r.id=(operation->>'toReleaseId')::uuid;
 IF(target_after-ARRAY['status','updated_at']) IS DISTINCT FROM(target_before-ARRAY['status','updated_at'])
 THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 DELETE FROM private.curriculum_transition_scopes WHERE backend_pid=pg_backend_pid() AND transaction_id=txid_current();
 PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 after_state:=private.curriculum_promotion_state(operation);
 IF after_state->>'authoritySha256' IS DISTINCT FROM before_state->>'authoritySha256' THEN RAISE EXCEPTION 'curriculum_transition_stale'; END IF;
 IF after_state->>'historySha256' IS DISTINCT FROM before_state->>'historySha256' THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 -- Unchanged native and enrollment-specific compatibility results must remain
 -- usable through the effective consumer, not merely byte-identical in storage.
 FOR context_row IN SELECT value FROM jsonb_array_elements(observed->'contexts') LOOP
   IF context_row->>'sourceSessionId' IS NOT NULL AND private.scoped_chapter_baseline(
     (context_row->>'studentId')::uuid,(operation->>'toReleaseId')::uuid,
     (context_row->>'unitId')::uuid,(context_row->>'enrollmentId')::uuid)
       IS DISTINCT FROM(context_row->>'sourceSessionId')::uuid
   THEN RAISE EXCEPTION 'curriculum_transition_history_changed'; END IF;
 END LOOP;
 PERFORM private.ct_footprint_business_done();
 SELECT * INTO receipt FROM jsonb_populate_record(NULL::private.curriculum_transition_receipts,jsonb_build_object('id',gen_random_uuid(),'actor_id',p_actor_id,'actor_session_id',p_auth_session_id,
   'request_id',p_payload->>'requestId','request_hash',request_hash,'operation',operation-'plannedGrants','counts',observed->'counts','before_state_sha256',preview->>'sha256',
   'post_state_sha256',after_state->>'dataSha256','history_sha256',after_state->>'historySha256','digest_version','scoped-v2'));
 PERFORM private.ct_footprint_metadata(to_jsonb(receipt),observed);
 INSERT INTO private.curriculum_transition_receipts(id,actor_id,actor_session_id,request_id,request_hash,operation,counts,before_state_sha256,post_state_sha256,history_sha256,digest_version)
 VALUES(receipt.id,receipt.actor_id,receipt.actor_session_id,receipt.request_id,receipt.request_hash,receipt.operation,receipt.counts,receipt.before_state_sha256,receipt.post_state_sha256,receipt.history_sha256,receipt.digest_version) RETURNING * INTO receipt;
 FOR context_row IN SELECT value FROM jsonb_array_elements(observed->'contexts') LOOP
   SELECT m.id INTO mapping FROM private.baseline_compatibility_mappings m WHERE m.student_id=(context_row->>'studentId')::uuid
     AND m.enrollment_id=(context_row->>'enrollmentId')::uuid AND m.target_release_id=(operation->>'toReleaseId')::uuid
     AND m.unit_id=(context_row->>'unitId')::uuid AND m.status='active';
   INSERT INTO private.curriculum_transition_participants(receipt_id,student_id,enrollment_id,unit_id,source_session_id,mapping_id)
   VALUES(receipt.id,(context_row->>'studentId')::uuid,(context_row->>'enrollmentId')::uuid,(context_row->>'unitId')::uuid,(context_row->>'sourceSessionId')::uuid,mapping);
 END LOOP;
 FOR student IN SELECT value FROM jsonb_array_elements_text(observed->'historicalStudentIds') LOOP
   IF NOT EXISTS(SELECT 1 FROM private.curriculum_transition_participants p WHERE p.receipt_id=receipt.id AND p.student_id=student::uuid) THEN
     INSERT INTO private.curriculum_transition_participants(receipt_id,student_id) VALUES(receipt.id,student::uuid);
   END IF;
 END LOOP;
 PERFORM private.ct_footprint_seal();PERFORM private.curriculum_transition_assert_actor(p_actor_id,p_auth_session_id,p_aal);
 RETURN jsonb_build_object('version','curriculum-transition-v1','action','commit','receipt',private.curriculum_transition_receipt_json(receipt),'idempotent',false);
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
 WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE EXCEPTION 'curriculum_transition_invalid';
END;$function$;
