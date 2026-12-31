-- Apply once, after sent-practice-3, separately and with John's approval. No function deploy with it.
-- The list of sent practice also says, for each pupil in the class, where their newest practice on each skill stands.
-- Changes one function and no records. No course result or score reads it.
-- The page released before it ignores the addition, and the page released after it works without it.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'sent_practice_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'sent_practice_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

DO $edit$
DECLARE target constant regprocedure:='public.service_sent_practice_teacher(uuid,uuid,text,jsonb,jsonb)'; source text;
 old_text constant text:=$t$  result:=jsonb_build_object('sent',result,'hasMore',n>50,'skillIds',$t$;
 new_text constant text:=$t$  -- For each pupil still in the class, the newest practice sent on each skill, and when they last worked on one.
  result:=jsonb_build_object('sent',result,'hasMore',n>50,'pupils',(SELECT coalesce(jsonb_agg(jsonb_build_object('studentId',q.student_id,'skillId',q.skill_id,
    'id',q.id,'state',CASE WHEN q.finished_at IS NOT NULL THEN 'finished' WHEN q.started_at IS NOT NULL THEN 'started' ELSE 'not_started' END,
    'correct',CASE WHEN q.finished_at IS NOT NULL THEN cardinality(q.correct_ids) END,'questionCount',q.question_count,'dueOn',q.due_on,
    'overdue',coalesce(q.finished_at IS NULL AND q.due_on<today,false),'finishedAt',q.finished_at,'workedAt',q.worked_at) ORDER BY q.student_id,q.skill_id),'[]'::jsonb)
   FROM (SELECT DISTINCT ON (r.student_id,s.skill_id) r.student_id,s.skill_id,s.id,r.started_at,r.finished_at,r.correct_ids,cardinality(s.item_ids) question_count,s.due_on,
      max(coalesce(r.finished_at,r.started_at)) OVER (PARTITION BY r.student_id,s.skill_id) worked_at
     FROM private.sent_practice s JOIN private.sent_practice_recipients r ON r.practice_id=s.id
     JOIN public.institutional_class_enrollments e ON e.id=r.enrollment_id AND e.status='active'
     WHERE s.teacher_assignment_id=ta AND s.curriculum_release_id=rel AND s.unit_id=unt AND r.cancelled_at IS NULL
     ORDER BY r.student_id,s.skill_id,s.sent_at DESC,s.id) q),'skillIds',$t$;
BEGIN
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '4cb1f99b7240c50b7c0a07acbda0f2df5d26c10e802a1263d5df4b4491613ad7'
 THEN RAISE EXCEPTION 'sent_practice_source_drift'; END IF;
 source:=pg_get_functiondef(target);
 IF length(source)-length(replace(source,old_text,''))<>length(old_text) THEN RAISE EXCEPTION 'sent_practice_place_changed'; END IF;
 EXECUTE replace(source,old_text,new_text);
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM 'f25950d55faff8d92206c3a92b613e066e87c7620e9abadd85383b06ea1e0815'
 THEN RAISE EXCEPTION 'sent_practice_result_changed'; END IF;
END;
$edit$;

COMMIT;
