-- Apply once, separately and with John's approval.
-- The pupil's list of finished work can name the skill each practice was for, and the skills a final check found weak.
--   public.service_student_learning_dashboard   each finished work gains "targetSkillId" and, for a final check, "weakSkillIds"
-- It only reads values already saved with the finished work. Answers, scores, sessions, checks and rules are unchanged.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
SET LOCAL transaction_timeout = '60s';

DO $guard$
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'work_history_skills_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'work_history_skills_busy' USING ERRCODE='55P03'; END IF;
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'::regprocedure)='824abcfeac13e6f5298198f95476ea712304f06991bbf8d2fe284c5c6559668e'
 THEN RAISE EXCEPTION 'work_history_skills_already_installed'; END IF;
END;
$guard$;

DO $change$
DECLARE
 fn record; after_fn record; definition text;
 old_text text := $edit$'result',s.assessment_result,'attemptNumber',s.mastery_attempt_number,$edit$;
 new_text text := $edit$'result',s.assessment_result,'attemptNumber',s.mastery_attempt_number,
   'targetSkillId',s.target_skill_id,'weakSkillIds',case when s.mode='mastery_check' then s.metadata->'failedSkillIds' end,$edit$;
BEGIN
 SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO STRICT fn FROM pg_proc p
  WHERE p.oid='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'::regprocedure;
 IF encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '416a87c9a3579147f236bca9ad6949e91fb5d3c2593f15ca79535538c92f5cf8'
 THEN RAISE EXCEPTION 'work_history_skills_function_changed'; END IF;
 definition := pg_get_functiondef(fn.oid);
 IF length(definition)-length(replace(definition,old_text,''))<>length(old_text)
 THEN RAISE EXCEPTION 'work_history_skills_function_shape'; END IF;
 EXECUTE replace(definition,old_text,new_text);
 SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
 IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '824abcfeac13e6f5298198f95476ea712304f06991bbf8d2fe284c5c6559668e' OR after_fn.metadata IS DISTINCT FROM fn.metadata
 THEN RAISE EXCEPTION 'work_history_skills_function_result'; END IF;
 UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256='824abcfeac13e6f5298198f95476ea712304f06991bbf8d2fe284c5c6559668e'
  WHERE function_oid=fn.oid AND guarded_sha256='416a87c9a3579147f236bca9ad6949e91fb5d3c2593f15ca79535538c92f5cf8';
 IF NOT FOUND THEN RAISE EXCEPTION 'work_history_skills_function_binding'; END IF;
END;
$change$;

COMMIT;
