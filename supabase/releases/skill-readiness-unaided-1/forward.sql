-- Apply once, separately and with John's approval.
-- Skill readiness, owner decision of 30 December 2026: a high enough score opens a skill only when at least one of
-- the pupil's latest answers in it was right without help. "Latest" is the course's own recentWindow setting.
--   private.governed_skill_score_route    new: 'ready', 'needs_unaided' or null for the score route
--   private.governed_skill_ready          the score route uses it; the recovery route is unchanged
--   private.governed_operation_before_recovery  practice ends early by the same rule
--   public.service_student_learning_dashboard   tells the page when only an unaided answer is missing
-- No saved answer, score, session, check or attempt is changed.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
SET LOCAL transaction_timeout = '60s';

DO $guard$
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'skill_readiness_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'skill_readiness_busy' USING ERRCODE='55P03'; END IF;
 IF to_regprocedure('private.governed_skill_score_route(uuid,uuid,uuid,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'skill_readiness_already_installed'; END IF;
END;
$guard$;

create function private.governed_skill_score_route(p_student uuid, p_release uuid, p_skill uuid, p_model uuid)
returns text language plpgsql stable set search_path = '' as $$
declare rules jsonb; recent_window integer;
begin
 select configuration->'mastery',(configuration#>>'{recentRecovery,recentWindow}')::integer into rules,recent_window
 from public.learning_model_configurations where id=p_model;
 if not exists(select from public.student_skill_mastery_by_release m where m.student_id=p_student and m.curriculum_release_id=p_release and m.skill_id=p_skill
   and m.mastery_score>=(rules->>'secureAtOrAbove')::numeric and m.evidence_count>=(rules->>'minimumEvidenceCount')::integer) then return null; end if;
 return case when exists(select from (select correct,hint_used from public.current_attempts_v
   where student_id=p_student and curriculum_release_id=p_release and skill_id=p_skill order by created_at desc,id desc limit recent_window) recent
   where correct and not hint_used) then 'ready' else 'needs_unaided' end;
end;
$$;
revoke all on function private.governed_skill_score_route(uuid,uuid,uuid,uuid) from public, anon, authenticated, service_role;

DO $change$
DECLARE
 edit record; fn record; after_fn record; definition text;
BEGIN
 FOR edit IN SELECT * FROM (VALUES
  ('private.governed_skill_ready(uuid,uuid,uuid,uuid)',
   '4c38d74dd92d323f2d9d92f227ca6d44d2c7e5fcfdc64b3d638071dbe9dc1082','6bfb847d9c4825b4b3088fc1933b6f6c411c8a0cf70062b9cf7b7eca79f9fc8d',
   $edit$ if m.mastery_score >= (rules->>'secureAtOrAbove')::numeric and m.evidence_count >= (rules->>'minimumEvidenceCount')::integer then return true; end if;$edit$,
   $edit$ if private.governed_skill_score_route(p_student,p_release,p_skill,p_model)='ready' then return true; end if;$edit$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',
   '0df2e917f6676b0f3cec7d42bcdeec980ee8da914c9966330208ba0f9afd61ce','7704377fb5ec3dc6e1e9b22e86defd751a33a773613897817cea7df60679b1e0',
   $edit$case when evidence_count>=(model#>>'{mastery,minimumEvidenceCount}')::integer and score>=(model#>>'{mastery,secureAtOrAbove}')::numeric then 'mastery_reached'$edit$,
   $edit$case when private.governed_skill_score_route(p_student_id,s.curriculum_release_id,s.target_skill_id,b.learning_model_configuration_id)='ready' then 'mastery_reached'$edit$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',
   '1539da54e0e1f6f31d866c6a51ea3fc0c86d004204ea380d12ac0a4e21174841','6a1cc7e3b85452ccbedaf8a847dc8f95e67b61a1e8097400075b4e35ce3161c5',
   $edit$private.governed_skill_ready(p_student_id,p_release_id,rs.skill_id,selected_model) end,$edit$,
   $edit$private.governed_skill_ready(p_student_id,p_release_id,rs.skill_id,selected_model) end,
   'needsUnaidedAnswer',selected_model is not null and not hidden and private.governed_skill_score_route(p_student_id,p_release_id,rs.skill_id,selected_model) is not distinct from 'needs_unaided',$edit$)
 ) v(signature,sha_before,sha_after,old_text,new_text)
 LOOP
  SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO STRICT fn FROM pg_proc p WHERE p.oid=edit.signature::regprocedure;
  IF encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM edit.sha_before
  THEN RAISE EXCEPTION 'skill_readiness_function_changed' USING DETAIL=edit.signature; END IF;
  definition := pg_get_functiondef(fn.oid);
  IF length(definition)-length(replace(definition,edit.old_text,''))<>length(edit.old_text)
  THEN RAISE EXCEPTION 'skill_readiness_function_shape' USING DETAIL=edit.signature; END IF;
  EXECUTE replace(definition,edit.old_text,edit.new_text);
  SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
  IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM edit.sha_after OR after_fn.metadata IS DISTINCT FROM fn.metadata
  THEN RAISE EXCEPTION 'skill_readiness_function_result' USING DETAIL=edit.signature; END IF;
 END LOOP;
 UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256='6a1cc7e3b85452ccbedaf8a847dc8f95e67b61a1e8097400075b4e35ce3161c5'
  WHERE function_oid='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'::regprocedure
  AND guarded_sha256='1539da54e0e1f6f31d866c6a51ea3fc0c86d004204ea380d12ac0a4e21174841';
 IF NOT FOUND THEN RAISE EXCEPTION 'skill_readiness_function_binding'; END IF;
END;
$change$;

COMMIT;
