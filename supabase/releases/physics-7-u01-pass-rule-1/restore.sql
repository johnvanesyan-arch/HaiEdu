-- Undo of forward.sql. Possible only while the decided rule was never in force, and only after the seven functions
-- have been returned to their earlier versions, because the new versions read these records.
-- Later, use deactivate.sql instead. No saved result is changed.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
SET LOCAL transaction_timeout = '60s';

DO $guard$
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'unit_1_rule_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'unit_1_rule_busy' USING ERRCODE='55P03'; END IF;
 LOCK TABLE private.legacy_mastery_rule_activations IN ACCESS EXCLUSIVE MODE;
 IF EXISTS (SELECT FROM private.legacy_mastery_rule_activations WHERE rule_version<>'phy7-u01-v1')
 THEN RAISE EXCEPTION 'unit_1_rule_in_use'; END IF;
 -- A check that saved its rule is finished by reading that record.
 IF EXISTS (SELECT FROM learning_sessions WHERE mode='mastery_check' AND status='active' AND metadata ? 'scoringRuleVersion')
 THEN RAISE EXCEPTION 'unit_1_rule_check_open'; END IF;
END;
$guard$;

DO $change$
DECLARE
 fn record; after_fn record; definition text; step integer;
 old_text constant text[] := ARRAY[
   $edit$   'requiredForReadiness',case when modes#>'{mastery_check,scoringRuleVersion}' is not null or $edit$,
   $edit$       'learningModelConfigurationId',model.id);
     if legacy_rule is not null then
       spec:=spec||jsonb_strip_nulls(jsonb_build_object('scoringRuleVersion',legacy_rule->'ruleVersion','ruleTextHy',legacy_rule#>'{textsHy,rule}'))
         ||jsonb_build_object('readinessSkillIds',
         (select coalesce(jsonb_agg(rs.skill_id order by rs.sequence_order_snapshot,rs.skill_id),'[]') from public.curriculum_release_skills rs
           where rs.curriculum_release_id=p_release_id and rs.skill_id=any(skill_ids) and legacy_rule->'readinessSkillCodes' ? rs.skill_code_snapshot));
     end if;
$edit$,
   $edit$       'minimumCorrectBySkill',case when legacy_rule is not null then (select jsonb_object_agg(rs.skill_id::text,legacy_rule->'minimumCorrectPerScoredSkill')
         from public.curriculum_release_skills rs where rs.curriculum_release_id=p_release_id and rs.skill_id=any(skill_ids)
         and legacy_rule->'scoredSkillCodes' ? rs.skill_code_snapshot)
         when key='mastery_check' then (select$edit$,
   $edit$     -- A registered older unit may have a versioned pass rule. The rule in force names the skills
     -- that open the check and the skills that carry the per-skill minimum. Without one, unchanged.
     legacy_rule:=null;
     if key='mastery_check' then
       select v.criteria into legacy_rule from private.legacy_mastery_rule_activations a
         join private.legacy_mastery_rule_versions v on v.rule_version=a.rule_version
         where a.unit_code=u.unit_code_snapshot order by a.activation_sequence desc limit 1;
     end if;
     spec:=jsonb_build_object('status','registered_legacy',$edit$,
   $edit$hidden boolean; result jsonb; legacy_rule jsonb;$edit$];
 new_text constant text[] := ARRAY[
   $edit$   'requiredForReadiness',case when $edit$,
   $edit$       'learningModelConfigurationId',model.id);
$edit$,
   $edit$       'minimumCorrectBySkill',case when key='mastery_check' then (select$edit$,
   $edit$     spec:=jsonb_build_object('status','registered_legacy',$edit$,
   $edit$hidden boolean; result jsonb;$edit$];
BEGIN
 SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO STRICT fn FROM pg_proc p
  WHERE p.oid='public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)'::regprocedure;
 IF encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM '1539da54e0e1f6f31d866c6a51ea3fc0c86d004204ea380d12ac0a4e21174841'
 THEN RAISE EXCEPTION 'unit_1_rule_page_function_changed'; END IF;
 definition := pg_get_functiondef(fn.oid);
 FOR step IN 1..cardinality(old_text) LOOP
  IF length(definition)-length(replace(definition,old_text[step],''))<>length(old_text[step])
  THEN RAISE EXCEPTION 'unit_1_rule_page_function_shape'; END IF;
  definition := replace(definition,old_text[step],new_text[step]);
 END LOOP;
 EXECUTE definition;
 SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
 IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM 'f740106393ba940ae02a0e6f43a411c87d3420ab29c86cf5ff1234a31bb27ab0' OR after_fn.metadata IS DISTINCT FROM fn.metadata
 THEN RAISE EXCEPTION 'unit_1_rule_page_function_result'; END IF;
 UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256='f740106393ba940ae02a0e6f43a411c87d3420ab29c86cf5ff1234a31bb27ab0'
  WHERE function_oid=fn.oid AND guarded_sha256='1539da54e0e1f6f31d866c6a51ea3fc0c86d004204ea380d12ac0a4e21174841';
 IF NOT FOUND THEN RAISE EXCEPTION 'unit_1_rule_page_function_binding'; END IF;
END;
$change$;

DROP FUNCTION public.service_activate_legacy_mastery_rule(text,text,text,text);
DROP FUNCTION public.service_legacy_mastery_rule_version(text);
DROP FUNCTION public.service_legacy_mastery_active_rule(text);
DROP FUNCTION private.legacy_mastery_rule_row(private.legacy_mastery_rule_versions);
DROP TABLE private.legacy_mastery_rule_activations;
DROP TABLE private.legacy_mastery_rule_versions;
DROP FUNCTION private.legacy_mastery_rule_fingerprint();
DROP FUNCTION private.legacy_mastery_rule_activation_unit();
DROP FUNCTION private.legacy_mastery_rule_immutable();

COMMIT;
