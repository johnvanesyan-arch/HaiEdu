-- Undoes sent-practice-1. Refuses once a teacher has sent practice, so no pupil's answers are lost.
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

DO $used$
BEGIN
 LOCK TABLE private.sent_practice IN ACCESS EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM private.sent_practice) THEN RAISE EXCEPTION 'sent_practice_in_use'; END IF;
END;
$used$;

DO $edits$
DECLARE pin record; edit record; source text;
BEGIN
 CREATE TEMP TABLE sent_practice_pins ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.student_assignment_activity(uuid,uuid)',
   'eed2040b7c7f449ed4eeae196065ed16b097a783670ddc9a95a9893709273f99',
   'ad5f76749a67e2ea30609b525c026579099a9c160f1d6c313d567e925c4a4928'),
  ('private.erase_student_data_legacy(uuid)',
   'a49c897e815a3301942edb4587da9275182e4c7c27598d827230197854883d43',
   '5dafdc4a87f6fd90340aff26c68531c7296899f944515b5e3705b2bc25348c1f')
 ) AS v(signature,before_hash,after_hash);
 FOR pin IN SELECT * FROM pg_temp.sent_practice_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.before_hash THEN RAISE EXCEPTION 'sent_practice_source_drift: %',pin.signature; END IF;
 END LOOP;
 CREATE TEMP TABLE sent_practice_edits ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.student_assignment_activity(uuid,uuid)',
   $t$ todo:=todo+private.sent_practice_waiting(p_actor);
 for item in select value from jsonb_array_elements(items) order by$t$,
   $t$ for item in select value from jsonb_array_elements(items) order by$t$),
  ('private.erase_student_data_legacy(uuid)',
   $t$   'private.sent_practice_recipients.student_id',
   'private.course_starts.student_id',$t$,
   $t$   'private.course_starts.student_id',$t$)
 ) AS v(signature,old_text,new_text);
 FOR pin IN SELECT * FROM pg_temp.sent_practice_pins LOOP
  source:=pg_get_functiondef(to_regprocedure(pin.signature));
  FOR edit IN SELECT * FROM pg_temp.sent_practice_edits e WHERE e.signature=pin.signature LOOP
   IF length(source)-length(replace(source,edit.old_text,''))<>length(edit.old_text)
   THEN RAISE EXCEPTION 'sent_practice_place_changed: %',edit.signature; END IF;
   source:=replace(source,edit.old_text,edit.new_text);
  END LOOP;
  EXECUTE source;
 END LOOP;
 FOR pin IN SELECT * FROM pg_temp.sent_practice_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.after_hash THEN RAISE EXCEPTION 'sent_practice_result_changed: %',pin.signature; END IF;
  -- The curriculum-change guard records the exact body of some functions.
  UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=pin.after_hash
   WHERE function_oid=to_regprocedure(pin.signature) AND guarded_sha256=pin.before_hash;
 END LOOP;
END;
$edits$;

DROP FUNCTION public.service_sent_practice_teacher(uuid,uuid,text,jsonb,jsonb);
DROP FUNCTION public.service_sent_practice_student(uuid,uuid,text,jsonb,jsonb);
DROP FUNCTION private.sent_practice_waiting(uuid);
DROP FUNCTION private.sent_practice_rows(uuid,text);
DROP FUNCTION private.sent_practice_sheet(private.sent_practice,private.sent_practice_recipients);
DROP FUNCTION private.sent_practice_correct(jsonb,text);
DROP FUNCTION private.sent_practice_bank(uuid,uuid,uuid);
DROP FUNCTION private.sent_practice_answer_text(jsonb,text);
DROP FUNCTION private.sent_practice_options(jsonb);
DROP FUNCTION private.sent_practice_number(text);
DROP TABLE private.sent_practice_recipients;
DROP TABLE private.sent_practice;
DROP FUNCTION private.sent_practice_final();

COMMIT;
