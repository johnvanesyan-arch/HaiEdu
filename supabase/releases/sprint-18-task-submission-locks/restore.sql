-- Emergency restore only. Requires separate approval and a quiet window.
-- Returns student task actions and assignment opening to the exclusive lock.
-- Changes no user data. Run before the student-work-locks restore.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $change$
DECLARE
 spec record; fn record; after_fn record; old_text text; new_text text; definition text;
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'task_submission_lock_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'task_submission_lock_install_busy' USING ERRCODE='55P03'; END IF;
 FOR spec IN SELECT * FROM (VALUES
  ('private.ct_native_entry(text,text,jsonb,jsonb)','entry',
   'ef724e0cba555794ad96943a08059f1bed740e466dc4e5855456ab7bca74322e',
   '99c93c4da08383418da43d2078e03a650f258da2e9eeb121eb5c92123ba5a57f'),
  ('private.service_teacher_task_student_work(uuid,uuid,text,jsonb,jsonb)','task',
   '5ece92ca8b43d4bd87266d9485aef2c7cd121f9746df3368ea0ba340616f4cc4',
   '6a08a057dc6f73aabaa2bee331480df02ff33d8001250b7530ac98e7c99bd5b6'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','writing',
   'c994a2a4d363e98206e0b10fa362d458163ef07abadb98599aa814bdf9a7cb10',
   '7eb9eada0a1a9949bd547a3a7d09dac969dc777a5652f21d0bf2c05c28850edf'),
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','resource',
   '5d84326528ab0b91d2df8a35874814672f58e9d288ae16c697f5f98b35a56bf1',
   'fea9761f8dafef0b6fa3489f496f2445556b070716195c9ef41c6411a9402552'),
  ('public.service_teacher_task_student_work(uuid,uuid,text,jsonb,jsonb)','task',
   'f8b8c73645803a7c51c9a5b35e69a897b6bb7293a8e747e1430ec24363620b34',
   'f5504f2eb78cd5f9b057b302c5f055e3e873927263dcecf98ff6f21fc62f7137'),
  ('public.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','writing',
   '80d37333dc1703da123fa23e66f0a099702170ba0a3a6d4f3fff69ebd06d5d5d',
   'a8ca3c5c1aaa80644800ec04f4c1259b1edd15ce0dc952e0a42803bc277753f1'),
  ('public.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','resource',
   '8f658c258368cc35ac8c81025eef36c551044dc172403642a2dfe0098e22c977',
   '8af1e47edc1b2361adf77ada1fb712c4ff7c28b9efa081917884e5a8bc10f039')
 ) AS specs(signature,kind,before_hash,after_hash) LOOP
   SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF NOT FOUND OR encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.before_hash
   THEN RAISE EXCEPTION 'task_submission_lock_source_drift: %',spec.signature; END IF;
   CASE spec.kind
     WHEN 'entry' THEN
       old_text:=$old$ -- A student's own delivered item and enrollment must name one programme.
 -- That is also the scope every row they write resolves to. Anything
 -- missing, malformed or ambiguous keeps the original exclusive lock.
 IF p_kind IN ('task_work','writing_read','resource_read') THEN
   IF p_context->>'enrollmentId' IS NULL OR p_payload->>'id' IS NULL
   THEN PERFORM private.ct_gate_global(true); RETURN; END IF;
   ct_refs:=jsonb_build_array(
     jsonb_build_array('public.institutional_class_enrollments',p_context->>'enrollmentId'),
     jsonb_build_array(CASE p_kind WHEN 'task_work' THEN 'public.teacher_task_deliveries'
       WHEN 'writing_read' THEN 'public.writing_assignments' ELSE 'public.resource_assignments' END,p_payload->>'id'));
 ELSIF p_kind IN ('written','feedback') THEN
$old$;
       new_text:=$new$ IF p_kind IN ('written','feedback') THEN
$new$;
     WHEN 'task' THEN
       old_text:=$old$CASE WHEN $3='inbox' THEN 'student_inbox'
   WHEN $3 IN ('open','save','submit','reserve_file','ready_file','open_file','source') THEN 'task_work' ELSE 'global' END,$3,$4,$5)$old$;
       new_text:=$new$CASE WHEN $3='inbox' THEN 'student_inbox' ELSE 'global' END,NULL,'{}'::jsonb,'{}'::jsonb)$new$;
     WHEN 'writing' THEN
       old_text:=$old$CASE WHEN $3='inbox' THEN 'student_inbox'
   WHEN $3 IN ('get','open') AND $4->>'enrollmentId' IS NOT NULL THEN 'writing_read' ELSE 'global' END,$3,$4,$5)$old$;
       new_text:=$new$CASE WHEN $3='inbox' THEN 'student_inbox' ELSE 'global' END,NULL,'{}'::jsonb,'{}'::jsonb)$new$;
     WHEN 'resource' THEN
       old_text:=$old$CASE WHEN $3='inbox' THEN 'student_inbox'
   WHEN $3 IN ('get','open') AND $4->>'enrollmentId' IS NOT NULL THEN 'resource_read' ELSE 'global' END,$3,$4,$5)$old$;
       new_text:=$new$CASE WHEN $3='inbox' THEN 'student_inbox' ELSE 'global' END,NULL,'{}'::jsonb,'{}'::jsonb)$new$;
   END CASE;
   definition:=pg_get_functiondef(fn.oid);
   -- Exactly one replacement; result hash and all other metadata are checked below.
   IF length(definition)-length(replace(definition,old_text,''))<>length(old_text)
   THEN RAISE EXCEPTION 'task_submission_lock_definition_shape: %',spec.signature; END IF;
   EXECUTE replace(definition,old_text,new_text);
   SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
   IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.after_hash
      OR after_fn.metadata IS DISTINCT FROM fn.metadata
   THEN RAISE EXCEPTION 'task_submission_lock_result_changed: %',spec.signature; END IF;
   IF spec.kind<>'entry' THEN
     UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
       WHERE function_oid=fn.oid AND guarded_sha256=spec.before_hash;
     IF NOT FOUND THEN RAISE EXCEPTION 'task_submission_lock_binding_drift: %',spec.signature; END IF;
   END IF;
 END LOOP;
END;
$change$;

COMMIT;
