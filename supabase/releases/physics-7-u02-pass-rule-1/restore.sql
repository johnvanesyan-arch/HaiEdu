-- Undo for the Physics 7 Unit 2 pass rule. Possible only until a pupil starts work under it; later changes go forward.
-- The version 2 records stay as retired history, so installing again needs a new package with new identities.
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
BEGIN
 IF current_user<>'postgres' OR current_setting('server_version_num')::integer/10000<>17 THEN RAISE EXCEPTION 'unit_2_rule_wrong_target'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'unit_2_rule_busy' USING ERRCODE='55P03'; END IF;
 PERFORM 1 FROM assessment_blueprints WHERE curriculum_release_id=release ORDER BY id FOR UPDATE;
 IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=release AND status='pilot') IS DISTINCT FROM new
  OR NOT EXISTS (SELECT FROM learning_model_runtime_bindings WHERE id=pointer AND status='active' AND learning_model_configuration_id=new_model)
 THEN RAISE EXCEPTION 'unit_2_rule_not_current'; END IF;
 IF EXISTS (SELECT FROM learning_sessions WHERE learning_model_configuration_id=new_model
   OR assessment_blueprint_id IN (SELECT v::uuid FROM jsonb_each_text(new) e(k,v)))
 THEN RAISE EXCEPTION 'unit_2_rule_in_use'; END IF;
 UPDATE assessment_blueprints SET status='retired' WHERE id IN (SELECT v::uuid FROM jsonb_each_text(new) e(k,v));
 UPDATE learning_model_runtime_bindings SET learning_model_configuration_id=old_model,updated_at=now() WHERE id=pointer;
 UPDATE assessment_blueprints SET status='pilot' WHERE id IN (SELECT v::uuid FROM jsonb_each_text(old) e(k,v));
END;
$rule$;

COMMIT;
