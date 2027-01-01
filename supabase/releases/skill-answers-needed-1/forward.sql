-- Apply once, separately and with John's approval.
-- The pupil's course page can say how many more right answers without help make a skill ready.
--   private.governed_skill_answers_needed       new: 0 when ready, otherwise the fewest new right answers without help,
--                                               on questions the pupil has not answered yet, with no mistake between them
--   public.service_student_learning_dashboard   each skill gains "answersNeeded"; null while an assessment is open
-- It only reads. The readiness rule, answers, scores, sessions and checks are unchanged.
-- A rising score can make a skill ready sooner; the number never promises more than the recent-answers rule.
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
 IF to_regprocedure('private.governed_skill_answers_needed(uuid,uuid,uuid,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'answers_needed_already_installed'; END IF;
END;
$guard$;

create function private.governed_skill_answers_needed(p_student uuid, p_release uuid, p_skill uuid, p_model uuid)
returns integer language plpgsql stable set search_path = '' as $$
declare recovery jsonb; recent boolean[]; different integer; recent_window integer; needed integer; kept integer;
begin
 if private.governed_skill_ready(p_student,p_release,p_skill,p_model) then return 0; end if;
 -- The score is high enough: one right answer without help is all that is missing.
 if private.governed_skill_score_route(p_student,p_release,p_skill,p_model)='needs_unaided' then return 1; end if;
 select configuration->'recentRecovery' into recovery from public.learning_model_configurations where id=p_model;
 recent_window:=(recovery->>'recentWindow')::integer;
 select array_agg(r.correct and not r.hint_used order by r.created_at desc,r.id desc) into recent
 from (select id,created_at,correct,hint_used from public.current_attempts_v
   where student_id=p_student and curriculum_release_id=p_release and skill_id=p_skill order by created_at desc,id desc limit recent_window) r;
 select count(distinct item_id) into different from public.current_attempts_v
 where student_id=p_student and curriculum_release_id=p_release and skill_id=p_skill;
 -- Each new right answer pushes the oldest one out of the window.
 for needed in 1..greatest(recent_window,(recovery->>'minimumUniqueItems')::integer) loop
  select count(*) into kept from unnest(recent[1:greatest(recent_window-needed,0)]) right_alone where right_alone;
  if kept+least(needed,recent_window)>=(recovery->>'minimumIndependentCorrect')::integer
   and different+needed>=(recovery->>'minimumUniqueItems')::integer then return needed; end if;
 end loop;
 return null;
end;
$$;
revoke all on function private.governed_skill_answers_needed(uuid,uuid,uuid,uuid) from public, anon, authenticated, service_role;

DO $change$
DECLARE
 fn record; after_fn record; definition text;
 old_text text := $edit$is not distinct from 'needs_unaided',$edit$;
 new_text text := $edit$is not distinct from 'needs_unaided',
   'answersNeeded',case when selected_model is null or hidden then null else private.governed_skill_answers_needed(p_student_id,p_release_id,rs.skill_id,selected_model) end,$edit$;
BEGIN
 SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO STRICT fn FROM pg_proc p
  WHERE p.oid='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'::regprocedure;
 IF encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '6a1cc7e3b85452ccbedaf8a847dc8f95e67b61a1e8097400075b4e35ce3161c5'
 THEN RAISE EXCEPTION 'answers_needed_function_changed'; END IF;
 definition := pg_get_functiondef(fn.oid);
 IF length(definition)-length(replace(definition,old_text,''))<>length(old_text)
 THEN RAISE EXCEPTION 'answers_needed_function_shape'; END IF;
 EXECUTE replace(definition,old_text,new_text);
 SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
 IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '416a87c9a3579147f236bca9ad6949e91fb5d3c2593f15ca79535538c92f5cf8' OR after_fn.metadata IS DISTINCT FROM fn.metadata
 THEN RAISE EXCEPTION 'answers_needed_function_result'; END IF;
 UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256='416a87c9a3579147f236bca9ad6949e91fb5d3c2593f15ca79535538c92f5cf8'
  WHERE function_oid=fn.oid AND guarded_sha256='6a1cc7e3b85452ccbedaf8a847dc8f95e67b61a1e8097400075b4e35ce3161c5';
 IF NOT FOUND THEN RAISE EXCEPTION 'answers_needed_function_binding'; END IF;
END;
$change$;

COMMIT;
