-- Synthetic institutional data only. The publication fixture follows the
-- navigation-only profile in tests/fixtures/staging_curriculum.py. This is
-- database input for isolated tests and conveys no real curriculum approval.
begin;
set local timezone='UTC';
create function pg_temp.fid(i integer) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid
$$;
insert into auth.users(id) select pg_temp.fid(i) from generate_series(11,19) i;
insert into auth.sessions(id,user_id,aal)
  select pg_temp.fid(i+100),pg_temp.fid(i),'aal2' from generate_series(11,19) i;
insert into schools(id,name,school_code,created_by)
  select pg_temp.fid(i),'Synthetic school '||i,'SYN-'||i,pg_temp.fid(i+10) from generate_series(1,2) i;
insert into subjects(id,code,name_hy,status) values (pg_temp.fid(51),'SYN','Synthetic','published');
insert into grades(id,grade_number,label_hy) values (pg_temp.fid(41),7,'7'),(pg_temp.fid(42),8,'8');
insert into curriculum_frameworks(id,title,country_code,version_label,status)
  values (pg_temp.fid(50),'Synthetic','ZZ','Fixture','published');
insert into subject_programs(id,curriculum_framework_id,subject_id,grade_id,version_label,status)
  values (pg_temp.fid(83),pg_temp.fid(50),pg_temp.fid(51),pg_temp.fid(42),'Fixture','published');

-- Keep the existing account type and staff provisioning guards enabled.
insert into staff_account_provisioning(recipient_id,issued_by,kind,school_id,subject_id,school_name,expires_at)
  select pg_temp.fid(i),pg_temp.fid(s+10),case when i<=12 then 'school_admin' else 'teacher' end,
    case when i>12 then pg_temp.fid(s) end,case when i>12 then pg_temp.fid(51) end,
    case when i<=12 then 'Synthetic school '||s end,now()+interval '1 day'
  from (values (11,1),(12,2),(13,1),(14,1),(15,2)) t(i,s);
update profiles p set role=a.kind::user_role from staff_account_provisioning a where a.recipient_id=p.id;
update staff_account_provisioning set accepted_at=now();
update profiles set account_status='suspended' where id=pg_temp.fid(18);
insert into institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
  select pg_temp.fid(i+10),pg_temp.fid(s),p.id,p.role::text,now()-interval '2 years','active',pg_temp.fid(s+10)
    from (values (11,1),(12,2),(13,1),(14,1),(15,2),(16,1),(17,1),(18,1),(19,2)) t(i,s)
    join profiles p on p.id=pg_temp.fid(i);
insert into teacher_subject_authorizations(school_id,teacher_membership_id,subject_id,valid_from,status,created_by)
  select pg_temp.fid(s),pg_temp.fid(i+10),pg_temp.fid(51),now()-interval '1 year','active',pg_temp.fid(s+10)
  from (values (13,1),(14,1),(15,2)) t(i,s);
insert into academic_years(id,school_id,label,starts_on,ends_on,status,created_by) values
  (pg_temp.fid(31),pg_temp.fid(1),'Previous',current_date-365,current_date-1,'active',pg_temp.fid(11)),
  (pg_temp.fid(33),pg_temp.fid(2),'Current',current_date-30,current_date+300,'active',pg_temp.fid(12));

do $seed$
declare
  authority uuid:=gen_random_uuid(); framework uuid:=gen_random_uuid();
  standard uuid:=gen_random_uuid(); programme uuid:=gen_random_uuid();
  unit uuid:=gen_random_uuid(); topic uuid:=gen_random_uuid(); outcome uuid:=gen_random_uuid();
  skill uuid:=gen_random_uuid(); family uuid:=gen_random_uuid(); reconciliation uuid:=gen_random_uuid();
  rel uuid:=gen_random_uuid(); pool uuid; purpose_value text;
  evidence_value jsonb:='{"synthetic":true,"purpose":"local navigation fixture"}';
begin
  insert into curriculum_authorities(id,code,name_hy,country_code,authority_type,lifecycle_status)
    values (authority,'syn','Synthetic authority','ZZ','other','active');
  insert into curriculum_source_documents(id,source_key,authority_id,source_class,document_type,subject_id,grade_id,
    title_hy,version_label,official_url,revision_status,verification_status,notes)
    select doc,kind,authority,'normative',kind,s,g,'Synthetic '||kind,'Fixture','https://example.invalid/',
      'current','verified','Synthetic source for local testing only.'
    from (values (framework,'national_framework',null,null),
      (standard,'subject_standard',pg_temp.fid(51),null),
      (programme,'grade_programme',pg_temp.fid(51),pg_temp.fid(42))) t(doc,kind,s,g);
  insert into units(id,subject_program_id,code,title_hy,sequence_order,status)
    values (unit,pg_temp.fid(83),'SYN_U1','Synthetic unit',1,'published');
  insert into topics(id,unit_id,title_hy,sequence_order,status) values (topic,unit,'Synthetic',1,'published');
  insert into learning_outcomes(id,topic_id,statement_hy,sequence_order,status,source_document_id,source_locator,requirement_level)
    values (outcome,topic,'Synthetic',1,'published',programme,'fixture:1','mandatory');
  insert into skills(id,subject_id,grade_id,code,name_hy,layer,sequence_order,status)
    values (skill,pg_temp.fid(51),pg_temp.fid(42),'SYN_S1','Synthetic','knowledge',1,'published');
  insert into item_families(id,skill_id,code,name_hy,metadata) values (family,skill,'SYN_F1','Synthetic',evidence_value);
  insert into curriculum_reconciliation_runs(id,reconciliation_key,subject_program_id,unit_id,framework_document_id,
    subject_standard_document_id,programme_document_id,status,completed_at,source_snapshot,notes)
    values (reconciliation,'syn',pg_temp.fid(83),unit,framework,standard,programme,'complete',now(),evidence_value,'Synthetic');
  insert into curriculum_releases(id,release_key,subject_program_id,release_number,version_label,status,
    provenance_quality,source_snapshot,content_fingerprint,notes)
    values (rel,'syn',pg_temp.fid(83),1,'Fixture','draft','exact',evidence_value,repeat('a',64),'Synthetic local fixture');
  insert into curriculum_release_units(curriculum_release_id,unit_id,unit_code_snapshot,title_hy_snapshot,sequence_order_snapshot)
    values (rel,unit,'SYN_U1','Synthetic unit',1);
  insert into curriculum_release_reconciliations(curriculum_release_id,reconciliation_id,unit_id) values(rel,reconciliation,unit);
  insert into curriculum_release_outcomes(curriculum_release_id,learning_outcome_id,source_document_id,statement_hy_snapshot,
    source_locator_snapshot,requirement_level_snapshot,framework_references_snapshot,subject_standard_references_snapshot,
    mapping_notes_snapshot,sequence_order_snapshot)
    values (rel,outcome,programme,'Synthetic','fixture:1','mandatory','{}','{}','Synthetic',1);
  insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot,name_hy_snapshot,layer_snapshot,
    sequence_order_snapshot,disposition_snapshot,rationale_snapshot,outcome_mapping_snapshot)
    values (rel,skill,'SYN_S1','Synthetic','knowledge',1,'synthetic','Synthetic','[]');
  insert into curriculum_release_item_families(curriculum_release_id,item_family_id,skill_id,family_code_snapshot,
    primary_learning_outcome_id,disposition_snapshot,mapping_type_snapshot,rationale_snapshot)
    values (rel,family,skill,'SYN_F1',outcome,'synthetic','synthetic','Synthetic');
  foreach purpose_value in array array['practice','diagnostic','mastery_check'] loop
    insert into assessment_pools(code,unit_code,purpose,name,is_protected,status,metadata)
      values ('syn_'||purpose_value,'SYN_U1',purpose_value,'Synthetic',purpose_value<>'practice','draft',evidence_value)
      returning id into pool;
    insert into assessment_blueprints(blueprint_key,curriculum_release_id,unit_id,assessment_pool_id,purpose,version_number,
      status,selection_policy_version,configuration_snapshot,item_set_fingerprint,published_at)
      values ('syn_'||purpose_value,rel,unit,pool,purpose_value,1,'pilot','synthetic-unconfigured-v1',evidence_value,
        encode(sha256(convert_to(purpose_value,'UTF8')),'hex'),now());
  end loop;
  insert into curriculum_release_gate_checks(curriculum_release_id,gate_code,status,evidence,notes,checked_at)
    select rel,code,'passed',evidence_value,'Synthetic local fixture only',now()
    from unnest(array['official_programme_identified','normative_sources_registered','outcomes_reconciled',
      'skills_mapped','assessment_scope_bound','content_qa_passed']) code;
  update curriculum_releases set status='pilot' where id=rel;
end $seed$;

-- School B already has a class, assignment, invitation and matching enrollment.
insert into classes(id,school_id,teacher_id,subject_id,grade_id,name,academic_year_id)
  values (pg_temp.fid(201),pg_temp.fid(2),pg_temp.fid(15),pg_temp.fid(51),pg_temp.fid(42),'Original name',pg_temp.fid(33));
insert into teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,subject_program_id,
    valid_from,valid_to,status,created_by)
  values (pg_temp.fid(202),pg_temp.fid(2),pg_temp.fid(33),pg_temp.fid(201),pg_temp.fid(25),pg_temp.fid(83),
    now()-interval '1 day',now()+interval '180 days','active',pg_temp.fid(12));
insert into institutional_invitations(id,school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,
    recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
  values (pg_temp.fid(203),pg_temp.fid(2),pg_temp.fid(33),pg_temp.fid(201),pg_temp.fid(202),pg_temp.fid(83),
    pg_temp.fid(19),'student',repeat('d',64),pg_temp.fid(12),now()+interval '1 day',now());
insert into institutional_class_enrollments(id,school_id,academic_year_id,class_id,student_membership_id,
    student_id,invitation_id,teacher_assignment_id,subject_program_id,created_by)
  values (pg_temp.fid(204),pg_temp.fid(2),pg_temp.fid(33),pg_temp.fid(201),pg_temp.fid(29),
    pg_temp.fid(19),pg_temp.fid(203),pg_temp.fid(202),pg_temp.fid(83),pg_temp.fid(12));

-- One existing, in-progress diagnostic. Use the real server-side assignment,
-- release, model and runtime provenance triggers. No answers or scores.
insert into runtime_builds(id,build_key,source_commit,implementation_manifest,notes)
  values(pg_temp.fid(205),'syn',repeat('b',40),'{"synthetic":true}','Synthetic local runtime binding');
insert into learning_model_configurations(id,model_key,version_label,configuration_kind,reference_curriculum_release_id,
  source_commit,configuration,deployment_manifest,notes)
  select pg_temp.fid(206),'syn','Fixture','baseline',id,repeat('b',40),'{"synthetic":true}','{"synthetic":true}',
    'Synthetic local binding' from curriculum_releases where release_key='syn';
insert into learning_model_runtime_bindings(binding_key,curriculum_release_id,unit_code,learning_model_configuration_id,
  runtime_build_id,status,notes)
  select 'syn',id,'SYN_U1',pg_temp.fid(206),pg_temp.fid(205),'active','Synthetic local binding'
    from curriculum_releases where release_key='syn';
insert into learning_sessions(id,student_id,unit_code,mode,status,planned_item_count,
    curriculum_release_id,assessment_blueprint_id,provenance_status)
  select pg_temp.fid(207),pg_temp.fid(19),'SYN_U1','diagnostic','active',2,curriculum_release_id,id,'exact'
    from assessment_blueprints where blueprint_key='syn_diagnostic';
commit;
