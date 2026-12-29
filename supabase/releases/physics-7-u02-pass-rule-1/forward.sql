-- Apply once, separately and with John's approval. No function deploy and no page change with it.
-- Physics 7 Unit 2 final check, owner decision II-2 of 20 November 2026.
--   Still 16 questions, two per lesson, from the same three sets.
--   Pass: at least 80% of the 12 questions on S02, S03, S04, S05, S06 and S08 (10 of 12), with one or more right in each.
--   S07 and S09 are reported separately. They block neither the pass nor the start.
-- Rules in use cannot be edited, so all four parts of the unit move to version 2 together. The questions and the
-- rules of the starting check, practice and review stay the same. Saved results are not recalculated.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
SET LOCAL transaction_timeout = '60s';

DO $rule$
DECLARE
 release constant uuid := 'b83dc4a4-f5c2-486a-82a6-d7489e7e6407';
 pointer constant uuid := '9f07896a-be65-5c8f-bb2a-cf2d3d511311';
 old_model constant uuid := '413d1e30-8368-5bb3-bd2d-67b0f73243d9';
 new_model constant uuid := 'a35584bc-01d8-4f5f-9d7d-a5582915b427';
 old constant jsonb := jsonb_build_object(
  'diagnostic','89e9f260-64e2-59f1-bfba-3176e8950aab','practice','ebcf0382-5dd2-5e3f-b706-b01b65867326',
  'mastery_check','866ca9f2-6611-5918-afa1-8b54119b381a','chapter_review','ce2f88d8-ddac-585a-8346-962c4667471e');
 new constant jsonb := jsonb_build_object(
  'diagnostic','fec81c8e-e813-40cf-a82a-19327bfebdda','practice','477d555d-3c11-4cbd-bd44-da51611bc4b1',
  'mastery_check','a5b68e29-31e6-48e7-bc44-f9fbb29344d2','chapter_review','04c6fd34-a9fc-4cfe-9e73-adaf891af96b');
 separate constant jsonb := '["c1e57a2d-d843-45ea-adf1-891837d12d6c","802bce7e-7ede-4138-b2b2-35c4c1b68a32"]'; -- S07, S09
 supporting constant text := '739d70f3-d0d9-49d5-8ef9-f0cb85a9cf3d'; -- S03
 mode text; config jsonb; configs jsonb := '{}'; policy jsonb; every_skill jsonb; required jsonb;
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'unit_2_rule_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'unit_2_rule_busy' USING ERRCODE='55P03'; END IF;

 -- The unit must be exactly the one this was written and rehearsed for.
 PERFORM 1 FROM curriculum_releases WHERE id=release AND status='pilot' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unit_2_rule_release_changed'; END IF;
 PERFORM 1 FROM assessment_blueprints WHERE curriculum_release_id=release ORDER BY id FOR UPDATE;
 IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=release AND status='pilot') IS DISTINCT FROM old
  OR (SELECT count(*) FROM assessment_blueprints WHERE curriculum_release_id=release)<>4
  OR (SELECT jsonb_object_agg(purpose,md5(configuration_snapshot::text)) FROM assessment_blueprints WHERE curriculum_release_id=release) IS DISTINCT FROM
   '{"diagnostic":"c7b6a99041864e60ffa859214f39bf37","practice":"48c3e8f77e0e9b8042ff0f12777680df",
     "mastery_check":"de20f7dea2c9a76931505f68b82ddb9c","chapter_review":"2f80ad31ec22e4907a0e26aa37a9d251"}'::jsonb
  OR (SELECT md5(configuration::text) FROM learning_model_configurations WHERE id=old_model) IS DISTINCT FROM 'c7f3c1e4b7aa07dde0a2c91233f54c25'
 THEN RAISE EXCEPTION 'unit_2_rule_already_changed'; END IF;
 PERFORM 1 FROM learning_model_runtime_bindings WHERE id=pointer AND curriculum_release_id=release AND unit_code='PHY7-U02'
  AND status='active' AND learning_model_configuration_id=old_model FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unit_2_rule_pointer_changed'; END IF;
 SELECT jsonb_agg(skill_id ORDER BY sequence_order_snapshot),
  jsonb_agg(skill_id ORDER BY sequence_order_snapshot) FILTER (WHERE NOT separate ? skill_id::text)
  INTO every_skill,required FROM curriculum_release_skills WHERE curriculum_release_id=release;
 IF (SELECT string_agg(right(skill_code_snapshot,3),',' ORDER BY sequence_order_snapshot) FROM curriculum_release_skills
   WHERE curriculum_release_id=release AND required ? skill_id::text) IS DISTINCT FROM 'S02,S03,S04,S05,S06,S08'
  OR jsonb_array_length(every_skill)<>8
 THEN RAISE EXCEPTION 'unit_2_rule_skills_changed'; END IF;

 FOR mode,config IN SELECT purpose,configuration_snapshot FROM assessment_blueprints WHERE curriculum_release_id=release LOOP
  policy := config->'assessmentPolicy'||jsonb_build_object('version',2,'learningModelConfigurationId',new_model);
  IF mode='mastery_check' THEN
   policy := policy||jsonb_build_object('schemaVersion','haiedu-assessment-policy-v2',
    'deliveredSkillIds',every_skill,'scoredSkillIds',required,'readinessSkillIds',required,
    'minimumCorrectBySkill',(SELECT jsonb_object_agg(s,1) FROM jsonb_array_elements_text(required) s),
    'reportingGroups',jsonb_build_array(
     jsonb_build_object('key','mandatory','label','Պարտադիր վերջնարդյունքներ','skillIds',required-supporting),
     jsonb_build_object('key','supporting','label','Օժանդակ հմտություններ','skillIds',jsonb_build_array(supporting)),
     jsonb_build_object('key','additional','label','Լրացուցիչ վերջնարդյունքներ','skillIds',separate)));
  ELSIF mode='chapter_review' THEN config := config||jsonb_build_object('sourceBlueprintId',new->>'practice');
  END IF;
  configs := configs||jsonb_build_object(mode,config||jsonb_build_object('assessmentPolicy',policy));
 END LOOP;

 INSERT INTO learning_model_configurations(id,model_key,version_label,configuration_kind,reference_curriculum_release_id,source_commit,configuration,deployment_manifest,notes,predecessor_id)
  SELECT new_model,model_key,'chapter-ii-pilot-2026-12-29-r3',configuration_kind,release,source_commit,
   jsonb_set(configuration,'{assessmentPolicyContracts}',(SELECT jsonb_agg(v->'assessmentPolicy' ORDER BY k) FROM jsonb_each(configs) e(k,v))),
   deployment_manifest,'Owner decision II-2: final check passes and opens on six lessons; S07 and S09 reported separately. Learning settings unchanged. Independent SME review and empirical validation are not asserted.',id
  FROM learning_model_configurations WHERE id=old_model;
 SET CONSTRAINTS ALL IMMEDIATE;
 SET CONSTRAINTS ALL DEFERRED;
 UPDATE assessment_blueprints SET status='retired' WHERE curriculum_release_id=release;
 UPDATE learning_model_runtime_bindings SET learning_model_configuration_id=new_model,updated_at=now() WHERE id=pointer;
 FOREACH mode IN ARRAY ARRAY['diagnostic','practice','mastery_check','chapter_review'] LOOP
  INSERT INTO assessment_blueprints(id,blueprint_key,curriculum_release_id,unit_id,assessment_pool_id,purpose,version_number,status,selection_policy_version,configuration_snapshot,item_set_fingerprint)
   SELECT (new->>mode)::uuid,'physics7_u02_20261229_r3_'||mode,release,unit_id,assessment_pool_id,mode,2,'draft',
    configs#>>ARRAY[mode,'assessmentPolicy','schemaVersion'],configs->mode,item_set_fingerprint
   FROM assessment_blueprints WHERE id=(old->>mode)::uuid;
  INSERT INTO assessment_blueprint_items(assessment_blueprint_id,item_id,item_code_snapshot,item_version_snapshot,item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot)
   SELECT (new->>mode)::uuid,item_id,item_code_snapshot,item_version_snapshot,item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot
   FROM assessment_blueprint_items WHERE assessment_blueprint_id=(old->>mode)::uuid;
  UPDATE assessment_blueprints SET status='pilot',published_at=now() WHERE id=(new->>mode)::uuid;
 END LOOP;
 SET CONSTRAINTS ALL IMMEDIATE;

 -- The database's own checks, saved now so that the first pupil does not have to do it.
 PERFORM private.validate_governed_learning_model(new_model);
 FOREACH mode IN ARRAY ARRAY['diagnostic','practice','mastery_check','chapter_review'] LOOP
  PERFORM public.service_bind_assessment_policy((new->>mode)::uuid);
 END LOOP;

 IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=release AND status='pilot') IS DISTINCT FROM new
  OR EXISTS (SELECT FROM jsonb_object_keys(new) m WHERE (SELECT array_agg((item_id,item_version_snapshot) ORDER BY item_id) FROM assessment_blueprint_items WHERE assessment_blueprint_id=(new->>m)::uuid)
    IS DISTINCT FROM (SELECT array_agg((item_id,item_version_snapshot) ORDER BY item_id) FROM assessment_blueprint_items WHERE assessment_blueprint_id=(old->>m)::uuid))
  OR (SELECT a.configuration-'assessmentPolicyContracts' FROM learning_model_configurations a WHERE id=new_model)
    IS DISTINCT FROM (SELECT a.configuration-'assessmentPolicyContracts' FROM learning_model_configurations a WHERE id=old_model)
 THEN RAISE EXCEPTION 'unit_2_rule_result_invalid'; END IF;
END;
$rule$;

COMMIT;
