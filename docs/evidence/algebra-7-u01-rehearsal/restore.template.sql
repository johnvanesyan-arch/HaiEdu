BEGIN;
SET LOCAL search_path = pg_catalog, public;
DO $step$
DECLARE d jsonb := $data$@@DATA@@$data$; r uuid := d->>'release';
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0)) THEN RAISE EXCEPTION 'final_check_busy' USING ERRCODE='55P03'; END IF;
 IF EXISTS (SELECT FROM learning_sessions WHERE learning_model_configuration_id=(d#>>'{new,model}')::uuid) THEN RAISE EXCEPTION 'final_check_in_use'; END IF;
 UPDATE assessment_blueprints SET status='retired' WHERE id IN (SELECT (d#>>ARRAY['new',m])::uuid FROM unnest(ARRAY['diagnostic','practice','mastery_check','chapter_review']) m);
 UPDATE assessment_blueprints SET status='pilot' WHERE id IN (SELECT v::uuid FROM jsonb_each_text(d->'old') o(k,v));
 UPDATE learning_model_runtime_bindings SET learning_model_configuration_id=(d->>'old_model')::uuid,updated_at=now() WHERE id=(d->>'binding')::uuid;
END;
$step$;
COMMIT;
