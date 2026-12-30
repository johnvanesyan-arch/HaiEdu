-- Undo for the Physics 7 Units 4, 5 and 6 pass rule, all three together. Possible only until a pupil starts work in any of them
-- under it; later changes go forward. The version 2 records stay as retired history, so installing again needs a new package with new identities.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
SET LOCAL transaction_timeout = '60s';

DO $rule$
DECLARE
 units constant jsonb := '[
  {"code": "PHY7-U04", "release": "18eb78e8-79f7-5307-bef2-38c4baa1d809", "pointer": "92963492-cf09-5832-8d1b-fb88afa8dadd", "oldModel": "232fe3fd-ddac-503c-9a55-99a4e866a7f4", "newModel": "160a82bb-a1a2-40bc-ad89-c9eaeac25700", "old": {"practice": "b98cdb98-b695-57a0-9c16-55db4a4d3fef", "diagnostic": "fac2012d-e49f-5e67-be0c-082ac2b28058", "mastery_check": "615d72f2-f973-5e11-ad25-64164d4cadbd", "chapter_review": "54d14a6b-0e2f-5222-a569-a4b2cc55edee"}, "new": {"diagnostic": "77c04df0-fb6f-4815-b546-a3f497392277", "practice": "1d5b7304-3247-4fb9-845a-da48ad6d0c83", "mastery_check": "d23ffc9c-904a-4fe6-9a3f-2a5bf3435970", "chapter_review": "19d63118-1fc0-461d-94de-b24b88862dbe"}},
  {"code": "PHY7-U05", "release": "a2d0c2da-c04f-5900-a45d-dd325fe24324", "pointer": "0c909281-1b38-5098-8582-8698dbd4047a", "oldModel": "a57c0430-7f37-5eaf-820f-b7c0711da2ad", "newModel": "d2edbf43-cc88-41d5-bf9f-590e13d56827", "old": {"practice": "430e6d2b-5ac3-5408-90d3-2f6d085ea76a", "diagnostic": "d3fce45e-97e5-58aa-bccc-6bfce27959f1", "mastery_check": "0b570e04-c2d9-5692-914a-e88fc3769806", "chapter_review": "20d78561-048d-5925-a77e-e716def45b3e"}, "new": {"diagnostic": "e6c44421-e5ab-477d-ba81-5c1c10fae32b", "practice": "9f5a4def-4dbd-41d9-ad40-4ad0fcc05881", "mastery_check": "45fbb430-91f7-47e9-a5f4-772dab8e94f3", "chapter_review": "88c1d130-d968-49e3-bec2-34ba61dffeba"}},
  {"code": "PHY7-U06", "release": "44e5e99a-43bc-5937-8793-b2c614e38700", "pointer": "679836b9-f7aa-51d9-94dc-6edbd7580ee0", "oldModel": "46632f38-1c09-5575-b362-ac6b81c1c3af", "newModel": "cdca6771-0373-414e-80aa-6137f8fc3cb6", "old": {"practice": "223e7868-4d0d-5255-9c51-be848a359b34", "diagnostic": "a2a3ca7e-f9c6-5183-a3d7-12dd77db3d34", "mastery_check": "e4eb4c9a-a3ef-54dc-a363-5ea95f351221", "chapter_review": "ff796974-ab1b-5494-8a92-e7d95a37f81d"}, "new": {"diagnostic": "642a8401-2e94-49a8-a049-305e1f6c612e", "practice": "8efa36f9-4783-451a-ac7f-c948e87e08ea", "mastery_check": "8cc1e63b-0a62-4e1a-bf43-dad53a81bca6", "chapter_review": "24052251-3229-4e3e-ab0e-77bbaec37561"}}
 ]';
 u jsonb; old jsonb; new jsonb;
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'units_4_6_rule_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'units_4_6_rule_busy' USING ERRCODE='55P03'; END IF;
 FOR u IN SELECT value FROM jsonb_array_elements(units) LOOP
  old := u->'old'; new := u->'new';
  PERFORM 1 FROM assessment_blueprints WHERE curriculum_release_id=(u->>'release')::uuid ORDER BY id FOR UPDATE;
  IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=(u->>'release')::uuid AND status='pilot') IS DISTINCT FROM new
   OR NOT EXISTS (SELECT FROM learning_model_runtime_bindings WHERE id=(u->>'pointer')::uuid AND status='active' AND learning_model_configuration_id=(u->>'newModel')::uuid)
  THEN RAISE EXCEPTION 'units_4_6_rule_not_current: %',u->>'code'; END IF;
  IF EXISTS (SELECT FROM learning_sessions WHERE learning_model_configuration_id=(u->>'newModel')::uuid
    OR assessment_blueprint_id IN (SELECT v::uuid FROM jsonb_each_text(new) e(k,v)))
  THEN RAISE EXCEPTION 'units_4_6_rule_in_use: %',u->>'code'; END IF;
  UPDATE assessment_blueprints SET status='retired' WHERE id IN (SELECT v::uuid FROM jsonb_each_text(new) e(k,v));
  UPDATE learning_model_runtime_bindings SET learning_model_configuration_id=(u->>'oldModel')::uuid,updated_at=now() WHERE id=(u->>'pointer')::uuid;
  UPDATE assessment_blueprints SET status='pilot' WHERE id IN (SELECT v::uuid FROM jsonb_each_text(old) e(k,v));
 END LOOP;
END;
$rule$;

COMMIT;
