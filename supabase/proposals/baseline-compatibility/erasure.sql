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
