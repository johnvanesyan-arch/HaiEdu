-- Apply once, separately, in a quiet window after sprint-18-auth-locks.
-- Student inbox and activity reads stop excluding ordinary concurrent work.
-- Open, save, submit, file and teacher actions keep their existing locks.
-- No table definition, trigger, grant, content or learner data changes.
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
 THEN RAISE EXCEPTION 'student_work_lock_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'student_work_lock_install_busy' USING ERRCODE='55P03'; END IF;
 -- The shared read relies on the installed fence and its exclusion of APPLY.
 IF to_regclass('private.ct_auth_transition_fence') IS NULL OR 2<>(SELECT count(*) FROM pg_proc p
    JOIN (VALUES
      ('private.ct_gate_auth(boolean)','a9102b1ee4e345a391b99d4940866c0c5081ef1fd713aac76560defd20669adb'),
      ('private.ct_gate_programme(uuid,boolean)','f5e418324d47871c701728a203e0858452e1bf2dbe4e25d27c9647263a6bb531')
    ) AS pins(signature,body_hash) ON p.oid=to_regprocedure(pins.signature)
      AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=pins.body_hash)
 THEN RAISE EXCEPTION 'student_work_lock_fence_required'; END IF;
 FOR spec IN SELECT * FROM (VALUES
  ('private.ct_native_entry(text,text,jsonb,jsonb)','entry',
   '1a68f62e95df9f9fbc442b37236c71e22c8d1f46c855f80e37405525937d236f',
   '99c93c4da08383418da43d2078e03a650f258da2e9eeb121eb5c92123ba5a57f'),
  ('private.service_teacher_task_student_work(uuid,uuid,text,jsonb,jsonb)','inbox',
   'fd46248a95a3b128210d42b350499c23c4e2c5d1f045ab37ca46b4148b6b3d08',
   '6a08a057dc6f73aabaa2bee331480df02ff33d8001250b7530ac98e7c99bd5b6'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','inbox',
   '66afb0caa83ebf5d693992a04d42e8ce4501f4aa7b5e4a868147062beedd26ea',
   '7eb9eada0a1a9949bd547a3a7d09dac969dc777a5652f21d0bf2c05c28850edf'),
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','inbox',
   '458b461f2649d2c63d00fe45494e45254cc4d6a191e38fa869643dc0d8f14adb',
   'fea9761f8dafef0b6fa3489f496f2445556b070716195c9ef41c6411a9402552'),
  ('private.student_assignment_activity(uuid,uuid)','activity',
   '8f9d128e91ce1cb5868a302675ecc1147ea22edeea9dbc81b7f64107c0338d6d',
   'ad5f76749a67e2ea30609b525c026579099a9c160f1d6c313d567e925c4a4928'),
  ('public.service_teacher_task_student_work(uuid,uuid,text,jsonb,jsonb)','inbox',
   'cf4e89ff999f38cce3f391481207b5bc645a636e4c673d82f45f600201fa67ff',
   'f5504f2eb78cd5f9b057b302c5f055e3e873927263dcecf98ff6f21fc62f7137'),
  ('public.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','inbox',
   '10959aa56614e6e2d421c7037eb425f03d3525ab1032fc14f17d76a8b07fa907',
   'a8ca3c5c1aaa80644800ec04f4c1259b1edd15ce0dc952e0a42803bc277753f1'),
  ('public.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','inbox',
   '4a191ca97fd3756157c35f5e28f13ce078944e74cb0846a5a084149a98319376',
   '8af1e47edc1b2361adf77ada1fb712c4ff7c28b9efa081917884e5a8bc10f039'),
  ('public.service_student_assignment_activity(uuid,uuid)','activity',
   '486dcf23266d3415619a4f36fd2541ffee8e8b278defeb2fc08d191b8fdfb46d',
   'c7c4d3c023a93945d71ffea68f1420602955d8cdd4c19d79e61965b0717c6a7b')
 ) AS specs(signature,kind,before_hash,after_hash) LOOP
   SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF NOT FOUND OR encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.before_hash
   THEN RAISE EXCEPTION 'student_work_lock_source_drift: %',spec.signature; END IF;
   CASE spec.kind
     WHEN 'entry' THEN
       old_text:=$old$ PERFORM private.ct_gate_global(false);
$old$;
       new_text:=$new$ PERFORM private.ct_gate_global(false);
 -- Student inbox and activity reads write nothing. Global-S admits other
 -- ordinary work. The Auth fence excludes APPLY for every programme, which
 -- takes the conflicting mode. Without that fence, keep the original lock.
 IF p_kind='student_inbox' THEN
   IF to_regprocedure('private.ct_gate_auth(boolean)') IS NULL THEN PERFORM private.ct_gate_global(true);
   ELSE PERFORM private.ct_gate_auth(false); END IF;
   RETURN;
 END IF;
$new$;
     WHEN 'inbox' THEN
       old_text:=$old$private.ct_native_entry('global',NULL,$old$;
       new_text:=$new$private.ct_native_entry(CASE WHEN $3='inbox' THEN 'student_inbox' ELSE 'global' END,NULL,$new$;
     WHEN 'activity' THEN
       old_text:=$old$private.ct_native_entry('global',NULL,$old$;
       new_text:=$new$private.ct_native_entry('student_inbox',NULL,$new$;
   END CASE;
   definition:=pg_get_functiondef(fn.oid);
   -- Exactly one replacement; result hash and all other metadata are checked below.
   IF length(definition)-length(replace(definition,old_text,''))<>length(old_text)
   THEN RAISE EXCEPTION 'student_work_lock_definition_shape: %',spec.signature; END IF;
   EXECUTE replace(definition,old_text,new_text);
   SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
   IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.after_hash
      OR after_fn.metadata IS DISTINCT FROM fn.metadata
   THEN RAISE EXCEPTION 'student_work_lock_result_changed: %',spec.signature; END IF;
   IF spec.kind<>'entry' THEN
     UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
       WHERE function_oid=fn.oid AND guarded_sha256=spec.before_hash;
     IF NOT FOUND THEN RAISE EXCEPTION 'student_work_lock_binding_drift: %',spec.signature; END IF;
   END IF;
 END LOOP;
END;
$change$;

COMMIT;
