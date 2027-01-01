-- Undo of forward.sql: brings back the earlier function exactly. Possible at any time; no saved record is changed.
-- The course page works with or without this package; without it, the page shows no numbers.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
SET LOCAL transaction_timeout = '60s';

DO $guard$
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'answers_needed_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'answers_needed_busy' USING ERRCODE='55P03'; END IF;
 IF to_regprocedure('private.governed_skill_answers_needed(uuid,uuid,uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'answers_needed_not_installed'; END IF;
END;
$guard$;

DO $change$
DECLARE
 fn record; after_fn record; definition text;
 old_text text := $edit$is not distinct from 'needs_unaided',
   'answersNeeded',case when selected_model is null or hidden then null else private.governed_skill_answers_needed(p_student_id,p_release_id,rs.skill_id,selected_model) end,$edit$;
 new_text text := $edit$is not distinct from 'needs_unaided',$edit$;
BEGIN
 SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO STRICT fn FROM pg_proc p
  WHERE p.oid='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'::regprocedure;
 IF encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '416a87c9a3579147f236bca9ad6949e91fb5d3c2593f15ca79535538c92f5cf8'
 THEN RAISE EXCEPTION 'answers_needed_function_changed'; END IF;
 definition := pg_get_functiondef(fn.oid);
 IF length(definition)-length(replace(definition,old_text,''))<>length(old_text)
 THEN RAISE EXCEPTION 'answers_needed_function_shape'; END IF;
 EXECUTE replace(definition,old_text,new_text);
 SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
 IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '6a1cc7e3b85452ccbedaf8a847dc8f95e67b61a1e8097400075b4e35ce3161c5' OR after_fn.metadata IS DISTINCT FROM fn.metadata
 THEN RAISE EXCEPTION 'answers_needed_function_result'; END IF;
 UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256='6a1cc7e3b85452ccbedaf8a847dc8f95e67b61a1e8097400075b4e35ce3161c5'
  WHERE function_oid=fn.oid AND guarded_sha256='416a87c9a3579147f236bca9ad6949e91fb5d3c2593f15ca79535538c92f5cf8';
 IF NOT FOUND THEN RAISE EXCEPTION 'answers_needed_function_binding'; END IF;
END;
$change$;

drop function private.governed_skill_answers_needed(uuid,uuid,uuid,uuid);

COMMIT;
