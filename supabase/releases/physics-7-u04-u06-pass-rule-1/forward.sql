-- Apply once, separately and with John's approval. No function deploy and no page change with it.
-- Physics 7 Units 4, 5 and 6 final checks, owner decision of 30 December 2026 (option A).
--   The questions, the three sets and the 80% limit stay: 12 of 15, 10 of 12 and 14 of 17.
--   A skill with two questions still needs one or more right.
--   A skill with one question now counts only in the total. Until now, missing that one question failed the whole check.
--   Every scored skill must still be ready before the check opens.
-- Rules in use cannot be edited, so all four parts of each unit move to version 2 together. The rules of the starting
-- check, practice and review stay the same. Saved results are not recalculated. The three units change together or not at all.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '60s';
SET LOCAL transaction_timeout = '120s';

DO $rule$
DECLARE
 units constant jsonb := '[
  {"code": "PHY7-U04", "release": "18eb78e8-79f7-5307-bef2-38c4baa1d809", "pointer": "92963492-cf09-5832-8d1b-fb88afa8dadd", "oldModel": "232fe3fd-ddac-503c-9a55-99a4e866a7f4", "newModel": "160a82bb-a1a2-40bc-ad89-c9eaeac25700", "old": {"practice": "b98cdb98-b695-57a0-9c16-55db4a4d3fef", "diagnostic": "fac2012d-e49f-5e67-be0c-082ac2b28058", "mastery_check": "615d72f2-f973-5e11-ad25-64164d4cadbd", "chapter_review": "54d14a6b-0e2f-5222-a569-a4b2cc55edee"}, "new": {"diagnostic": "77c04df0-fb6f-4815-b546-a3f497392277", "practice": "1d5b7304-3247-4fb9-845a-da48ad6d0c83", "mastery_check": "d23ffc9c-904a-4fe6-9a3f-2a5bf3435970", "chapter_review": "19d63118-1fc0-461d-94de-b24b88862dbe"}, "rules": {"practice": "98cf118234e2a68ae22f5792e8be79f6", "diagnostic": "66b3331319a487e8b5c452edadea80aa", "mastery_check": "55b36ad84d2a8a32e0b2f7976975b6ac", "chapter_review": "b0955d16abd581b86a9e6e087bcf275b"}, "modelRule": "a632de5f492e671d2bf3d79b5e7272b3", "one": "S01,S02,S04,S06,S07", "two": "S05,S08,S10,S11,S13", "label": "chapter-iv-pilot-2026-12-30-v2", "key": "physics7_u04_20261230_v2_"},
  {"code": "PHY7-U05", "release": "a2d0c2da-c04f-5900-a45d-dd325fe24324", "pointer": "0c909281-1b38-5098-8582-8698dbd4047a", "oldModel": "a57c0430-7f37-5eaf-820f-b7c0711da2ad", "newModel": "d2edbf43-cc88-41d5-bf9f-590e13d56827", "old": {"practice": "430e6d2b-5ac3-5408-90d3-2f6d085ea76a", "diagnostic": "d3fce45e-97e5-58aa-bccc-6bfce27959f1", "mastery_check": "0b570e04-c2d9-5692-914a-e88fc3769806", "chapter_review": "20d78561-048d-5925-a77e-e716def45b3e"}, "new": {"diagnostic": "e6c44421-e5ab-477d-ba81-5c1c10fae32b", "practice": "9f5a4def-4dbd-41d9-ad40-4ad0fcc05881", "mastery_check": "45fbb430-91f7-47e9-a5f4-772dab8e94f3", "chapter_review": "88c1d130-d968-49e3-bec2-34ba61dffeba"}, "rules": {"practice": "6e64c7c3f9ae54e735ea414a3fe79008", "diagnostic": "afc3ef4291ef96d64247bd2cdc668b1a", "mastery_check": "19e446b940b04197583c3ab1e1b0c8db", "chapter_review": "2cb876408a96189dde5865b21f56c1f7"}, "modelRule": "6543e6aafece7f8405bb06f49bb62647", "one": "S01,S02,S04,S07", "two": "S03,S05,S06,S08", "label": "chapter-v-pilot-2026-12-30-v2", "key": "physics7_u05_20261230_v2_"},
  {"code": "PHY7-U06", "release": "44e5e99a-43bc-5937-8793-b2c614e38700", "pointer": "679836b9-f7aa-51d9-94dc-6edbd7580ee0", "oldModel": "46632f38-1c09-5575-b362-ac6b81c1c3af", "newModel": "cdca6771-0373-414e-80aa-6137f8fc3cb6", "old": {"practice": "223e7868-4d0d-5255-9c51-be848a359b34", "diagnostic": "a2a3ca7e-f9c6-5183-a3d7-12dd77db3d34", "mastery_check": "e4eb4c9a-a3ef-54dc-a363-5ea95f351221", "chapter_review": "ff796974-ab1b-5494-8a92-e7d95a37f81d"}, "new": {"diagnostic": "642a8401-2e94-49a8-a049-305e1f6c612e", "practice": "8efa36f9-4783-451a-ac7f-c948e87e08ea", "mastery_check": "8cc1e63b-0a62-4e1a-bf43-dad53a81bca6", "chapter_review": "24052251-3229-4e3e-ab0e-77bbaec37561"}, "rules": {"practice": "6ae52f7a05b32e97234844919bc8ad70", "diagnostic": "316632dd54b83ec0c55e33304b65cf76", "mastery_check": "b15e9fe8c37fd22b858bec54dab007f3", "chapter_review": "6a40ca07ab79d475495d3ea3319d47e6"}, "modelRule": "c0ba05302d55558447b9780ff9f4e944", "one": "S01,S02,S03,S04,S08,S09,S12", "two": "S05,S06,S07,S10,S11", "label": "chapter-vi-pilot-2026-12-30-v2", "key": "physics7_u06_20261230_v2_"}
 ]';
 u jsonb; old jsonb; new jsonb; release uuid; old_model uuid; new_model uuid;
 mode text; config jsonb; configs jsonb; policy jsonb; counts jsonb;
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'units_4_6_rule_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'units_4_6_rule_busy' USING ERRCODE='55P03'; END IF;

 FOR u IN SELECT value FROM jsonb_array_elements(units) LOOP
  old := u->'old'; new := u->'new'; configs := '{}';
  release := (u->>'release')::uuid; old_model := (u->>'oldModel')::uuid; new_model := (u->>'newModel')::uuid;

  -- The unit must be exactly the one this was written and rehearsed for.
  PERFORM 1 FROM curriculum_releases WHERE id=release AND status='pilot' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'units_4_6_rule_release_changed: %',u->>'code'; END IF;
  PERFORM 1 FROM assessment_blueprints WHERE curriculum_release_id=release ORDER BY id FOR UPDATE;
  IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=release AND status='pilot') IS DISTINCT FROM old
   OR (SELECT count(*) FROM assessment_blueprints WHERE curriculum_release_id=release)<>4
   OR (SELECT jsonb_object_agg(purpose,md5(configuration_snapshot::text)) FROM assessment_blueprints WHERE curriculum_release_id=release) IS DISTINCT FROM u->'rules'
   OR (SELECT md5(configuration::text) FROM learning_model_configurations WHERE id=old_model) IS DISTINCT FROM u->>'modelRule'
  THEN RAISE EXCEPTION 'units_4_6_rule_already_changed: %',u->>'code'; END IF;
  PERFORM 1 FROM learning_model_runtime_bindings WHERE id=(u->>'pointer')::uuid AND curriculum_release_id=release AND unit_code=u->>'code'
   AND status='active' AND learning_model_configuration_id=old_model FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'units_4_6_rule_pointer_changed: %',u->>'code'; END IF;
  SELECT configuration_snapshot#>'{assessmentPolicy,questionCountBySkill}' INTO counts FROM assessment_blueprints WHERE id=(old->>'mastery_check')::uuid;
  IF (SELECT jsonb_object_agg(q,names) FROM (SELECT counts->>s.skill_id::text q,string_agg(right(s.skill_code_snapshot,3),',' ORDER BY s.sequence_order_snapshot) names
     FROM curriculum_release_skills s WHERE s.curriculum_release_id=release AND counts ? s.skill_id::text GROUP BY 1) g)
   IS DISTINCT FROM jsonb_build_object('1',u->'one','2',u->'two')
  THEN RAISE EXCEPTION 'units_4_6_rule_skills_changed: %',u->>'code'; END IF;

  FOR mode,config IN SELECT purpose,configuration_snapshot FROM assessment_blueprints WHERE curriculum_release_id=release LOOP
   policy := config->'assessmentPolicy'||jsonb_build_object('version',2,'learningModelConfigurationId',new_model);
   IF mode='mastery_check' THEN
    policy := policy||jsonb_build_object('minimumCorrectBySkill',(SELECT jsonb_object_agg(k,1) FROM jsonb_each_text(counts) e(k,n) WHERE n='2'));
   ELSIF mode='chapter_review' THEN config := config||jsonb_build_object('sourceBlueprintId',new->>'practice');
   END IF;
   configs := configs||jsonb_build_object(mode,config||jsonb_build_object('assessmentPolicy',policy));
  END LOOP;

  INSERT INTO learning_model_configurations(id,model_key,version_label,configuration_kind,reference_curriculum_release_id,source_commit,configuration,deployment_manifest,notes,predecessor_id)
   SELECT new_model,model_key,u->>'label',configuration_kind,release,source_commit,
    jsonb_set(configuration,'{assessmentPolicyContracts}',(SELECT jsonb_agg(v->'assessmentPolicy' ORDER BY k) FROM jsonb_each(configs) e(k,v))),
    deployment_manifest,'Owner decision of 30 December 2026: a skill with one final-check question counts only in the total. Learning settings unchanged. Independent SME review and empirical validation are not asserted.',id
   FROM learning_model_configurations WHERE id=old_model;
  SET CONSTRAINTS ALL IMMEDIATE;
  SET CONSTRAINTS ALL DEFERRED;
  UPDATE assessment_blueprints SET status='retired' WHERE curriculum_release_id=release;
  UPDATE learning_model_runtime_bindings SET learning_model_configuration_id=new_model,updated_at=now() WHERE id=(u->>'pointer')::uuid;
  FOREACH mode IN ARRAY ARRAY['diagnostic','practice','mastery_check','chapter_review'] LOOP
   INSERT INTO assessment_blueprints(id,blueprint_key,curriculum_release_id,unit_id,assessment_pool_id,purpose,version_number,status,selection_policy_version,configuration_snapshot,item_set_fingerprint)
    SELECT (new->>mode)::uuid,(u->>'key')||mode,release,unit_id,assessment_pool_id,mode,2,'draft',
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

  -- Nothing but the version, the model reference and the final check's minimums may differ.
  IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=release AND status='pilot') IS DISTINCT FROM new
   OR EXISTS (SELECT FROM jsonb_object_keys(new) m WHERE (SELECT array_agg((item_id,item_version_snapshot) ORDER BY item_id) FROM assessment_blueprint_items WHERE assessment_blueprint_id=(new->>m)::uuid)
     IS DISTINCT FROM (SELECT array_agg((item_id,item_version_snapshot) ORDER BY item_id) FROM assessment_blueprint_items WHERE assessment_blueprint_id=(old->>m)::uuid))
   OR EXISTS (SELECT FROM assessment_blueprints a JOIN assessment_blueprints b ON b.purpose=a.purpose AND b.id=(old->>b.purpose)::uuid WHERE a.id=(new->>a.purpose)::uuid
     AND ((a.configuration_snapshot-'sourceBlueprintId') #- '{assessmentPolicy,version}' #- '{assessmentPolicy,learningModelConfigurationId}' #- '{assessmentPolicy,minimumCorrectBySkill}')
      IS DISTINCT FROM ((b.configuration_snapshot-'sourceBlueprintId') #- '{assessmentPolicy,version}' #- '{assessmentPolicy,learningModelConfigurationId}' #- '{assessmentPolicy,minimumCorrectBySkill}'))
   OR (SELECT a.configuration-'assessmentPolicyContracts' FROM learning_model_configurations a WHERE id=new_model)
     IS DISTINCT FROM (SELECT a.configuration-'assessmentPolicyContracts' FROM learning_model_configurations a WHERE id=old_model)
  THEN RAISE EXCEPTION 'units_4_6_rule_result_invalid: %',u->>'code'; END IF;
  SET CONSTRAINTS ALL DEFERRED;
 END LOOP;
END;
$rule$;

COMMIT;
