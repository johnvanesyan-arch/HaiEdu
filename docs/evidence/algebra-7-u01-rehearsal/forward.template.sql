BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '30s';
DO $step$
DECLARE d jsonb := $data$@@DATA@@$data$; r uuid := d->>'release'; u uuid := d->>'unit'; m text; src uuid; tgt uuid; n integer; x jsonb;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0)) THEN RAISE EXCEPTION 'final_check_busy' USING ERRCODE='55P03'; END IF;
 PERFORM 1 FROM curriculum_releases WHERE id=r AND status='pilot' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'final_check_release_changed'; END IF;
 IF (SELECT jsonb_object_agg(purpose,id) FROM assessment_blueprints WHERE curriculum_release_id=r) IS DISTINCT FROM d->'old'
    OR (SELECT count(*) FROM assessment_blueprints WHERE curriculum_release_id=r AND status='pilot' AND version_number=1)<>3
    OR NOT EXISTS (SELECT FROM learning_model_runtime_bindings WHERE id=(d->>'binding')::uuid AND curriculum_release_id=r AND status='active' AND learning_model_configuration_id=(d->>'old_model')::uuid)
 THEN RAISE EXCEPTION 'final_check_already_changed'; END IF;
 --@@OPEN@@
 INSERT INTO item_templates(id,item_family_id,code,template_kind,template_version,status,generation_config)
  SELECT (i->>'template')::uuid,(i->>'family')::uuid,i->>'code','fixed',1,'active',d->'gen' FROM jsonb_array_elements(d->'items') i;
 INSERT INTO items(id,skill_id,item_type,prompt_hy,code,difficulty,difficulty_band,item_family,source_reference,status,version_no,item_template_id,variant_key,config)
  SELECT (i->>'id')::uuid,(i->>'skill')::uuid,(i->>'kind')::item_type,'Invented final-check question',i->>'code',2,'foundation',i->>'code','Invented','draft',1,(i->>'template')::uuid,i->>'code',
   d->'config'||CASE WHEN i->>'kind'='exact_number' THEN jsonb_build_object('responseDefinition',d->'definition') ELSE '{}' END FROM jsonb_array_elements(d->'items') i;
 INSERT INTO item_options(item_id,option_key,content_hy,display_order)
  SELECT (i->>'id')::uuid,o.k,o.t,o.n FROM jsonb_array_elements(d->'items') i CROSS JOIN (VALUES('A','Correct',1),('B','Other',2)) o(k,t,n) WHERE i->>'kind'='single_choice';
 INSERT INTO item_answer_keys(item_id,answer) SELECT (i->>'id')::uuid,CASE WHEN i->>'kind'='exact_number' THEN d->'key' ELSE '{"value":"A"}' END FROM jsonb_array_elements(d->'items') i;
 UPDATE items SET status='published' WHERE id IN (SELECT (i->>'id')::uuid FROM jsonb_array_elements(d->'items') i);
 INSERT INTO item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary) SELECT (i->>'id')::uuid,(d->>'programme')::uuid,u,true FROM jsonb_array_elements(d->'items') i;
 INSERT INTO assessment_pools(id,code,unit_code,purpose,name,is_protected,status,metadata) VALUES((d#>>'{new,pool}')::uuid,'reh_final_v2',d->>'code','mastery_check','Final check',true,'active','{}');
 INSERT INTO assessment_forms(id,pool_id,code,name,form_version,status,metadata)
  SELECT f.v::uuid,(d#>>'{new,pool}')::uuid,'reh_final_'||f.o,'Form '||f.o,1,'active','{}' FROM jsonb_array_elements_text(d#>'{new,forms}') WITH ORDINALITY f(v,o);
 INSERT INTO assessment_pool_items(pool_id,item_id,enabled,metadata) SELECT (d#>>'{new,pool}')::uuid,(i->>'id')::uuid,true,'{}' FROM jsonb_array_elements(d->'items') i;
 INSERT INTO assessment_form_items(form_id,item_id,slot_order,metadata) SELECT (i->>'form')::uuid,(i->>'id')::uuid,(i->>'slot')::integer,'{}' FROM jsonb_array_elements(d->'items') i;
 INSERT INTO learning_model_configurations(id,model_key,version_label,configuration_kind,reference_curriculum_release_id,source_commit,configuration,deployment_manifest,notes,predecessor_id)
  SELECT (d#>>'{new,model}')::uuid,model_key||'_v2','v2','approved',r,source_commit,jsonb_set(configuration,'{assessmentPolicyContracts}',d->'contracts'),deployment_manifest,'Adds the final check',id
  FROM learning_model_configurations WHERE id=(d->>'old_model')::uuid;
 SET CONSTRAINTS ALL IMMEDIATE;
 SET CONSTRAINTS ALL DEFERRED;
 UPDATE assessment_blueprints SET status='retired' WHERE curriculum_release_id=r AND version_number=1;
 UPDATE learning_model_runtime_bindings SET learning_model_configuration_id=(d#>>'{new,model}')::uuid,updated_at=now() WHERE id=(d->>'binding')::uuid;
 FOREACH m IN ARRAY ARRAY['diagnostic','practice','mastery_check','chapter_review'] LOOP
  tgt:=(d#>>ARRAY['new',m])::uuid; src:=(d#>>ARRAY['old',CASE m WHEN 'chapter_review' THEN 'practice' ELSE m END])::uuid;
  INSERT INTO assessment_blueprints(id,blueprint_key,curriculum_release_id,unit_id,assessment_pool_id,purpose,version_number,status,selection_policy_version,configuration_snapshot,item_set_fingerprint)
   SELECT tgt,'reh_'||m||'_v2',r,u,CASE m WHEN 'mastery_check' THEN (d#>>'{new,pool}')::uuid ELSE b.assessment_pool_id END,m,CASE m WHEN 'chapter_review' THEN 1 ELSE 2 END,'draft','x',d->'conf'->m,
    CASE m WHEN 'mastery_check' THEN md5(d->>'items')||md5(d->>'items') ELSE b.item_set_fingerprint END FROM assessment_blueprints b WHERE b.id=src;
  IF m='mastery_check' THEN
   INSERT INTO assessment_blueprint_items(assessment_blueprint_id,item_id,item_code_snapshot,item_version_snapshot,item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot)
    SELECT tgt,(i->>'id')::uuid,i->>'code',1,(i->>'template')::uuid,1,(i->>'family')::uuid,i->>'code' FROM jsonb_array_elements(d->'items') i;
  ELSE
   INSERT INTO assessment_blueprint_items(assessment_blueprint_id,item_id,item_code_snapshot,item_version_snapshot,item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot)
    SELECT tgt,item_id,item_code_snapshot,item_version_snapshot,item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot FROM assessment_blueprint_items WHERE assessment_blueprint_id=src;
  END IF;
  UPDATE assessment_blueprints SET status='pilot',published_at=now() WHERE id=tgt;
 END LOOP;
 SET CONSTRAINTS ALL IMMEDIATE;
 FOREACH m IN ARRAY ARRAY['diagnostic','practice','mastery_check','chapter_review'] LOOP
  x:=private.validate_assessment_policy_v1((d#>>ARRAY['new',m])::uuid); PERFORM private.validate_mastery_form_selection((d#>>ARRAY['new',m])::uuid,x);
 END LOOP;
 -- Saved now, so the first pupils do not have to do it.
 FOREACH m IN ARRAY ARRAY['diagnostic','practice','mastery_check','chapter_review'] LOOP PERFORM public.service_bind_assessment_policy((d#>>ARRAY['new',m])::uuid); END LOOP;
 PERFORM private.validate_governed_learning_model((d#>>'{new,model}')::uuid);
END;
$step$;
COMMIT;
