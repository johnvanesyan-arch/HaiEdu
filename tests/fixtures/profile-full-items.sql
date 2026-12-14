-- Extend the synthetic grade 8 release while its blueprints are still drafts.
-- This input is scoped to year-full-schema-seed.sql's anonymous block.
  foreach purpose_value in array array['practice','diagnostic','mastery_check'] loop
    insert into assessment_pools(code,unit_code,purpose,name,is_protected,status,metadata)
      values ('syn_'||purpose_value,'SYN_U1',purpose_value,'Synthetic',purpose_value<>'practice','draft',evidence_value)
      returning id into pool;
    insert into assessment_blueprints(blueprint_key,curriculum_release_id,unit_id,assessment_pool_id,purpose,version_number,
      status,selection_policy_version,configuration_snapshot,item_set_fingerprint,published_at)
      values ('syn_'||purpose_value,rel,unit,pool,purpose_value,1,'draft','synthetic-unconfigured-v1',evidence_value,
        encode(sha256(convert_to(purpose_value,'UTF8')),'hex'),null);
  end loop;
  insert into skills(id,subject_id,grade_id,code,name_hy,layer,sequence_order,status)
    values (pg_temp.fid(801),pg_temp.fid(51),pg_temp.fid(42),'SYN_S2','Second skill','knowledge',2,'published');
  insert into item_families(id,skill_id,code,name_hy,metadata)
    values (pg_temp.fid(802),pg_temp.fid(801),'SYN_F2','Second family',evidence_value);
  insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot,name_hy_snapshot,layer_snapshot,
    sequence_order_snapshot,disposition_snapshot,rationale_snapshot,outcome_mapping_snapshot)
    values (rel,pg_temp.fid(801),'SYN_S2','Second skill','knowledge',2,'synthetic','Synthetic','[]');
  insert into curriculum_release_item_families(curriculum_release_id,item_family_id,skill_id,family_code_snapshot,
    primary_learning_outcome_id,disposition_snapshot,mapping_type_snapshot,rationale_snapshot)
    values (rel,pg_temp.fid(802),pg_temp.fid(801),'SYN_F2',outcome,'synthetic','synthetic','Synthetic');

  insert into item_templates(id,item_family_id,code,generation_config)
    select tid,fid,label,'{"authoringProfileVersion":"haiedu-evidence-blueprint-v1",
      "evidenceBlueprintPolicy":"distinct-purpose-v1","requiredEvidencePurposes":["core_understanding"]}'::jsonb
    from (values (pg_temp.fid(803),family,'SYN_T1'),(pg_temp.fid(804),pg_temp.fid(802),'SYN_T2')) t(tid,fid,label);
  insert into items(id,skill_id,item_type,prompt_hy,code,difficulty_band,item_family,item_template_id,variant_key,config)
    select iid,sid,'numeric',label,label,'core',fcode,tid,label,
      '{"authoringProfileVersion":"haiedu-evidence-blueprint-v1","evidencePurpose":"core_understanding"}'::jsonb
    from (values (pg_temp.fid(805),skill,'SYN_I1','SYN_F1',pg_temp.fid(803)),
                 (pg_temp.fid(806),pg_temp.fid(801),'SYN_I2','SYN_F2',pg_temp.fid(804))) t(iid,sid,label,fcode,tid);
  insert into item_answer_keys(item_id,answer) values (pg_temp.fid(805),'1'),(pg_temp.fid(806),'1');
  update items set status='published' where code in ('SYN_I1','SYN_I2');
  insert into item_versions(item_id,version_no,snapshot)
    select i.id,i.version_no,private.current_item_version_snapshot(i.id) from items i where code in ('SYN_I1','SYN_I2');
  insert into assessment_blueprint_items(assessment_blueprint_id,item_id,item_code_snapshot,item_version_snapshot,
    item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot)
    select b.id,i.id,i.code,i.version_no,t.id,t.template_version,t.item_family_id,i.variant_key
    from assessment_blueprints b cross join items i join item_templates t on t.id=i.item_template_id
    where b.curriculum_release_id=rel and b.purpose='diagnostic' and i.code in ('SYN_I1','SYN_I2');
  update assessment_blueprints set status='pilot',published_at=now() where curriculum_release_id=rel;
