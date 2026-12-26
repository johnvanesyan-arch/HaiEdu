-- Undoes pupil-results-1 exactly. Changes no pupil's records.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'pupil_results_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'pupil_results_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

DO $edits$
DECLARE pin record; edit record; source text;
BEGIN
 CREATE TEMP TABLE pupil_results_pins ON COMMIT DROP AS SELECT * FROM (VALUES
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   '86959087eedbb68b99ec3cacb039ede7f0ab95d279d9621367e17021c67a8907',
   'a4e7cf06e27c9f91c5ce39d9c4461b8d7e800908072629339e5274a31284d74a')
 ) AS v(signature,before_hash,after_hash);
 FOR pin IN SELECT * FROM pg_temp.pupil_results_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.before_hash THEN RAISE EXCEPTION 'pupil_results_source_drift: %',pin.signature; END IF;
 END LOOP;
 CREATE TEMP TABLE pupil_results_edits ON COMMIT DROP AS SELECT * FROM (VALUES
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   $t$offset_n integer:=0; year_label text; subject uuid; enrollment uuid;$t$,
   $t$offset_n integer:=0; enrollment uuid;$t$),
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   $t$k NOT IN ('offset','enrollmentId','unitId','yearLabel','subjectId'))$t$,
   $t$k NOT IN ('offset','enrollmentId','unitId'))$t$),
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   $t$   IF p_payload ? 'yearLabel' THEN
     IF jsonb_typeof(p_payload->'yearLabel') IS DISTINCT FROM 'string' OR length(p_payload->>'yearLabel') NOT BETWEEN 1 AND 120
     THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     year_label:=p_payload->>'yearLabel';
   END IF;
   IF p_payload ? 'subjectId' THEN
     IF jsonb_typeof(p_payload->'subjectId') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'student_history_invalid'; END IF;
     subject:=(p_payload->>'subjectId')::uuid;
   END IF;
   -- Fixed page size is an API transport bound$t$,
   $t$   -- Fixed page size is an API transport bound$t$),
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   $t$value#>>'{context,unitId}'=unit::text))
       AND (year_label IS NULL OR EXISTS(SELECT 1 FROM public.academic_years y
         WHERE y.id=(value#>>'{context,academicYearId}')::uuid AND y.label=year_label))
       AND (subject IS NULL OR EXISTS(SELECT 1 FROM public.subject_programs sp
         WHERE sp.id=(value#>>'{context,subjectProgramId}')::uuid AND sp.subject_id=subject))$t$,
   $t$value#>>'{context,unitId}'=unit::text))$t$),
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   $t$items:=items||jsonb_build_array(private.student_history_labels(entry.value));$t$,
   $t$items:=items||jsonb_build_array(entry.value);$t$),
  ('public.service_student_history(uuid,uuid,text,jsonb)',
   $t$CASE WHEN more THEN offset_n+25 END);
   IF offset_n=0 AND enrollment IS NULL THEN
     result:=result||jsonb_build_object('choices',private.student_history_choices(p_student_id));
   END IF;
$t$,
   $t$CASE WHEN more THEN offset_n+25 END);
$t$)
 ) AS v(signature,old_text,new_text);
 FOR pin IN SELECT * FROM pg_temp.pupil_results_pins LOOP
  source:=pg_get_functiondef(to_regprocedure(pin.signature));
  FOR edit IN SELECT * FROM pg_temp.pupil_results_edits e WHERE e.signature=pin.signature LOOP
   IF length(source)-length(replace(source,edit.old_text,''))<>length(edit.old_text)
   THEN RAISE EXCEPTION 'pupil_results_place_changed: %',edit.signature; END IF;
   source:=replace(source,edit.old_text,edit.new_text);
  END LOOP;
  EXECUTE source;
 END LOOP;
 FOR pin IN SELECT * FROM pg_temp.pupil_results_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.after_hash THEN RAISE EXCEPTION 'pupil_results_result_changed: %',pin.signature; END IF;
  -- The curriculum-change guard records the exact body of some functions.
  UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=pin.after_hash
   WHERE function_oid=to_regprocedure(pin.signature) AND guarded_sha256=pin.before_hash;
 END LOOP;
END;
$edits$;

DROP FUNCTION private.student_history_labels(jsonb);
DROP FUNCTION private.student_history_choices(uuid);

COMMIT;
