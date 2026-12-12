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
