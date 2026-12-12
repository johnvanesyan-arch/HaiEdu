-- GENERATED LOCAL PROPOSAL ONLY. Not a migration or registered update.
-- Reproduce: scripts/build-learning-help-empty-draft.py --check
-- Install only after the pinned compatibility/history/work/transition proposals.
-- Existing business-body changes: exactly one; all 78 entry bindings remain exact.
-- Effective target: private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb) <- supabase/updates/sql/20261128130813_exact_number.sql
-- Original prosrc sha256=9c9846aee9ff4f988bd5b45e8f9b5bdbcbb3f3d13043f0f512503353bb0fbc6c
-- Patched prosrc sha256=4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572
-- New owner-only blank helper prosrc sha256=20608f3821c62b613c8f83378bf7910d9a2774ada0d18d404cb5e86d4daa75a2
-- Source supabase/updates/plan.json sha256=abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d
-- Source supabase/baseline/manifest.json sha256=a54b74a7470dcb65d7701b253866ed0d718adfde48cebd4de94e2318d9f45b37
-- Source supabase/baseline/schema.sql sha256=ebb4b64573def624858ddc2b132e6d8623f31248669fe1958e722afb2c4df38e
-- Source supabase/baseline/technical-seed.sql sha256=4a3e08273685ad7fbf878c5a4743845da5f7a70f362fc596ab20e22c75760dc6
-- Source supabase/baseline/source-history-crosswalk.json sha256=fe7c15d49dc00e100538154d2acd8f8ed6bffc42679dff7d7bb5b5cd9c0b8706
-- Source supabase/updates/sql/20261116201934_bf22_client_failure_reports.sql sha256=67d744beaff31a0e64fb488356569637863fde5fb15836ba3f04775c19833a0f
-- Source supabase/updates/sql/20261124212613_assignment_activity_summary.sql sha256=297cd8803eb34a30bb532a172316c7aa0367fe528fd0a8f9575c2151385468b0
-- Source supabase/updates/sql/20261128130813_exact_number.sql sha256=014bfd009ba75b68500ffa999e587f384f62710b1b2260005096eca401b5305b
-- Source supabase/updates/sql/20261201180239_practice_skill_selection.sql sha256=a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0
-- Source supabase/proposals/baseline-compatibility/schema.sql sha256=eab2a14c2ce84c7e78b223bff876b5dc8b68589e4a6fc80ae4f1826fb0e073c7
-- Source supabase/proposals/baseline-compatibility/consumers.sql sha256=49c98522fce4a6c5178fb0307c25bd897999f2f4ad66424a6d8cef353d0fd280
-- Source supabase/proposals/baseline-compatibility/erasure.sql sha256=c398534a1ed150ae8ef68dd8aa9b90f30dd3f85844f4e1a419c53d19cf121f1b
-- Source supabase/proposals/student-history/history.sql sha256=3c5a9fbf29df17d42865749750d72e18f716d42c073fe90214275e18d64f9a6f
-- Source supabase/proposals/curriculum-work/work.sql sha256=ef06657d2542a93158988e64c338766814aac529ba66ea4257b64eeac69d9067
-- Source supabase/proposals/curriculum-work/serialization.sql sha256=9eaa281d9d6ab92b91cbf0c6a228112459043c8e35b49fbde9d3d8b693622bb2
-- Source supabase/proposals/curriculum-transition/transition.sql sha256=eac34e6c514295e2576b342545ea73cf3c7641bb50a9e9356f011de553edbec2
-- Source supabase/proposals/curriculum-transition/erasure.sql sha256=9b1500ccb8fda270a3677792e6ae09950889d339da79c933a7bda3b8550b5957
-- Template sha256=4959c22a52cbde42bbd63122e3be00f0f72478db17ae5a9bff601007407f306a
-- Generator sha256=fae978f831c9f7ce907c5bc3a56cb5de3bd8e690274edbe5d54d981ad0ff2273

-- LOCAL PROPOSAL ONLY. Install after the pinned curriculum transition candidate.
-- No response, guide, learner, model or curriculum data is changed on install.
-- Only an exact pre-answer policy boolean enables the new refusal.

DO $existing_empty_draft_helper$
DECLARE eh_helper pg_catalog.pg_proc%rowtype; eh_oid oid;
BEGIN
 eh_oid:=to_regprocedure('private.learning_response_draft_is_blank(text,jsonb,jsonb)');
 IF eh_oid IS NULL THEN RETURN; END IF;
 SELECT * INTO eh_helper FROM pg_catalog.pg_proc WHERE oid=eh_oid;
 IF encode(sha256(convert_to(eh_helper.prosrc,'UTF8')),'hex') IS DISTINCT FROM '20608f3821c62b613c8f83378bf7910d9a2774ada0d18d404cb5e86d4daa75a2'
   OR pg_get_userbyid(eh_helper.proowner)<>'postgres'
   OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=eh_helper.prolang)<>'plpgsql'
   OR eh_helper.prosecdef OR eh_helper.proisstrict OR eh_helper.proleakproof
   OR eh_helper.provolatile<>'i' OR eh_helper.proparallel<>'u'
   OR eh_helper.proretset OR eh_helper.prokind<>'f' OR eh_helper.prorettype<>'boolean'::regtype
   OR eh_helper.pronargs<>3 OR eh_helper.proargtypes[0]<>'text'::regtype
   OR eh_helper.proargtypes[1]<>'jsonb'::regtype OR eh_helper.proargtypes[2]<>'jsonb'::regtype
   OR eh_helper.proargnames IS DISTINCT FROM ARRAY['p_kind','p_definition','p_response']::text[]
   OR eh_helper.proargmodes IS NOT NULL OR eh_helper.proallargtypes IS NOT NULL
   OR eh_helper.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
   OR eh_helper.pronargdefaults<>0 OR eh_helper.provariadic<>0
   OR eh_helper.procost<>100 OR eh_helper.prorows<>0
   OR eh_helper.proacl IS NULL
   OR (SELECT count(*) FROM aclexplode(eh_helper.proacl))<>1
   OR EXISTS(SELECT 1 FROM aclexplode(eh_helper.proacl) a
     WHERE a.grantee<>eh_helper.proowner OR a.grantor<>eh_helper.proowner
       OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
 THEN RAISE EXCEPTION 'learning_help_empty_draft_helper_drift'; END IF;
END;$existing_empty_draft_helper$;

CREATE OR REPLACE FUNCTION private.learning_response_draft_is_blank(
 p_kind text,p_definition jsonb,p_response jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $function$
DECLARE
 -- ECMAScript WhiteSpace and LineTerminator; locale/default SQL trim differs.
 eh_space constant text:=U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
BEGIN
 IF p_kind IS NULL OR p_definition IS NULL OR p_response IS NULL THEN RETURN false; END IF;
 IF p_kind='typed_fields' THEN
   PERFORM private.validate_typed_response(p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_response->'fields') f
     WHERE btrim(f.value,eh_space)<>'');
 ELSIF p_kind='matching' THEN
   PERFORM private.validate_arrangement_response(p_kind,p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_each(p_response->'pairs') f
     WHERE f.value IS DISTINCT FROM '""'::jsonb);
 ELSIF p_kind='ordering' THEN
   PERFORM private.validate_arrangement_response(p_kind,p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_response->'sequence') f(value)
     WHERE f.value IS DISTINCT FROM '""'::jsonb);
 ELSIF p_kind='exact_number' THEN
   -- Draft validation checks shape/length, preserving partial numeric input.
   PERFORM private.validate_exact_number_response(p_definition,p_response,true);
   RETURN btrim(p_response->>'value',eh_space)='';
 END IF;
 RETURN false;
EXCEPTION WHEN OTHERS THEN
 -- Invalid definition/shape/value is never permission to treat work as empty.
 -- PostgreSQL excludes query cancellation and assertion failure from OTHERS.
 RETURN false;
END;$function$;
ALTER FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

DO $install_empty_draft_help$
DECLARE eh_oid oid; eh_proc pg_catalog.pg_proc%rowtype; eh_metadata jsonb; eh_after jsonb;
 eh_source_sha text; eh_definition text; eh_position integer; eh_new_body constant text:='
declare s public.learning_sessions%rowtype; b public.assessment_policy_bindings%rowtype; li public.learning_session_items%rowtype;
 item public.items%rowtype; key public.item_answer_keys%rowtype; model jsonb; presentation jsonb; learner_options jsonb;
 actual text; canonical_actual text; expected text; is_correct boolean; error_code text; result jsonb; lifecycle jsonb; final_result jsonb; skill_results jsonb; reporting jsonb; passed boolean; percent numeric;
 choice uuid; desired integer; score numeric; wrong_count integer; band jsonb; practice jsonb; cooldown integer; hint jsonb; guide jsonb; scope text; next_level integer; stage text; post_answer boolean;
 evidence_count integer; recent_count integer; independent_count integer; unique_count integer; completion_reason text;
 title text; strategy text; content text; hint_keys jsonb; params jsonb; recommendation_id uuid; recommendation_action text;
 typed_grade jsonb; normalized_response jsonb; item_score numeric; draft public.learning_response_drafts%rowtype;
 prerequisite_target uuid; next_target uuid; recommendation_target uuid; recommendation_target_unit uuid;
audio public.learning_audio_versions%rowtype; effective_stimulus jsonb; task_block uuid[];
begin
 s:=private.lock_governed_learning_session(p_student_id,p_auth_session_id,p_session_id);
 select * into strict b from public.assessment_policy_bindings where id=s.assessment_policy_binding_id;
 select configuration into strict model from public.learning_model_configurations where id=b.learning_model_configuration_id;
 perform private.validate_governed_learning_model(b.learning_model_configuration_id);
 if p_payload->>''expectedMode'' is not null and s.mode<>p_payload->>''expectedMode'' then raise exception ''learning_context_unavailable''; end if;
 if p_action=''status'' then
   select to_jsonb(st) into lifecycle from public.chapter_mastery_states st where st.student_id=p_student_id and st.curriculum_release_id=s.curriculum_release_id and st.unit_code=s.unit_code;
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''session'',private.learner_governed_session(to_jsonb(s)),''assessmentPolicy'',b.policy_snapshot,''lifecycle'',lifecycle,''unitId'',s.governed_unit_id));
 end if;
 if s.status<>''active'' and not (p_action=''serve'' and s.status=''completed'') then raise exception ''session_not_active''; end if;
 if p_action=''serve'' and s.status=''completed'' then
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',true,''session'',to_jsonb(s),''assessmentResult'',s.metadata->''assessmentResultReporting'',''summary'',jsonb_build_object(''answered'',s.answered_count,''correct'',s.correct_count,''planned'',s.planned_item_count,''percent'',coalesce((s.metadata#>>''{assessmentResultReporting,score,percent}'')::numeric,(s.metadata#>>''{assessmentResultReporting,overallScore,percent}'')::numeric,round(100.0*s.correct_count/nullif(s.answered_count,0))))));
 end if;
 if p_payload->>''sessionItemId'' is not null then
 select * into li from public.learning_session_items where id=(p_payload->>''sessionItemId'')::uuid and session_id=s.id for update;
 else
   select * into li from public.learning_session_items where session_id=s.id and answered_at is null order by ordinal limit 1 for update;
 end if;
 if li.id is not null and li.answered_at is null and li.ordinal<>s.answered_count+1 then raise exception ''learning_context_unavailable''; end if;
 if li.id is null and p_action=''serve'' and s.mode=''practice'' then
   select mastery_score,m.evidence_count into score,evidence_count from public.student_skill_mastery_by_release m where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id;
   select count(distinct item_id) into unique_count from public.learning_session_items where session_id=s.id and answered_at is not null;
   select count(*),count(*) filter(where correct and hint_level_used=0) into recent_count,independent_count
   from (select correct,hint_level_used from public.learning_session_items where session_id=s.id and answered_at is not null order by ordinal desc limit (model#>>''{recentRecovery,recentWindow}'')::integer) recent;
   completion_reason:=case when evidence_count>=(model#>>''{mastery,minimumEvidenceCount}'')::integer and score>=(model#>>''{mastery,secureAtOrAbove}'')::numeric then ''mastery_reached''
     when unique_count>=(model#>>''{recentRecovery,minimumUniqueItems}'')::integer and recent_count>=(model#>>''{recentRecovery,recentWindow}'')::integer and independent_count>=(model#>>''{recentRecovery,minimumIndependentCorrect}'')::integer then ''independent_recovery'' else null end;
   if completion_reason is not null then
     update public.learning_sessions set status=''completed'',completed_at=clock_timestamp(),updated_at=clock_timestamp(),metadata=metadata||jsonb_build_object(''completionReason'',completion_reason) where id=s.id returning * into s;
     if b.policy_snapshot->>''schemaVersion'' in (''haiedu-assessment-policy-v2'',''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') then
       select private.assessment_result_v2(b.policy_snapshot,jsonb_agg(jsonb_build_object(''skillId'',skill_id,''correct'',correct,''total'',total,''earned'',earned))) into reporting from
         (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
       update public.learning_sessions set metadata=metadata||jsonb_build_object(''assessmentResultReporting'',reporting) where id=s.id returning * into s;
     end if;
     return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',true,''session'',to_jsonb(s),''assessmentResult'',s.metadata->''assessmentResultReporting'',''summary'',jsonb_build_object(''answered'',s.answered_count,''correct'',s.correct_count,''planned'',s.planned_item_count,''percent'',coalesce(round(100.0*s.correct_count/nullif(s.answered_count,0)),0),''reason'',completion_reason)));
   end if;
 end if;
 if li.id is null and not (p_action=''serve'' and s.mode=''practice'' and s.answered_count<s.planned_item_count) then raise exception ''learning_context_unavailable''; end if;
 if p_action=''serve'' and s.mode=''practice'' and li.id is null then
   practice:=model->''practice'';
   if not (practice ?& array[''desiredDifficultyBands'',''consecutiveWrongAdjustment'',''exactVariantCooldownRecentDistinctVariants'',''selectionPolicyVersion''])
   or practice->>''selectionPolicyVersion''<>''11B-v1'' then raise exception ''unsupported_practice_selection_contract''; end if;
   cooldown:=(practice->>''exactVariantCooldownRecentDistinctVariants'')::integer;
   if cooldown<0 then raise exception ''unsupported_practice_selection_contract''; end if;
   select mastery_score into score from public.student_skill_mastery_by_release where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id;
   if score is null then score:=(model#>>''{mastery,priorAlpha}'')::numeric/((model#>>''{mastery,priorAlpha}'')::numeric+(model#>>''{mastery,priorBeta}'')::numeric); end if;
   for band in select value from jsonb_array_elements(practice->''desiredDifficultyBands'') loop
     if ((band ? ''masteryBelow'') and score<(band->>''masteryBelow'')::numeric) or ((band ? ''masteryAtOrAbove'') and score>=(band->>''masteryAtOrAbove'')::numeric) then desired:=(band->>''difficulty'')::integer; exit; end if;
   end loop;
   if desired is null then raise exception ''unsupported_practice_selection_contract''; end if;
   select count(*) into wrong_count from (select correct from public.attempts where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id order by created_at desc,id desc limit 2) recent where not correct;
   -- Only a consecutive suffix counts; a newer correct answer resets recovery.
   if (select correct from public.attempts where student_id=p_student_id and curriculum_release_id=s.curriculum_release_id and skill_id=s.target_skill_id order by created_at desc,id desc limit 1) then wrong_count:=0; end if;
   desired:=greatest((model#>>''{mastery,difficultyWeight,difficultyMin}'')::integer,least((model#>>''{mastery,difficultyWeight,difficultyMax}'')::integer,
     desired+case when wrong_count>=2 then (practice#>>''{consecutiveWrongAdjustment,twoOrMoreWrong}'')::integer when wrong_count=1 then (practice#>>''{consecutiveWrongAdjustment,oneWrong}'')::integer else 0 end));
   with history as (
     select e.*,row_number() over(partition by e.item_id order by e.served_at desc,e.id desc) rn
     from public.student_item_exposure_events e where e.student_id=p_student_id and e.curriculum_release_id=s.curriculum_release_id
   ), recent as (select item_id,max(served_at) last_seen from history group by item_id order by last_seen desc,item_id limit cooldown),
   candidates as (
     select i.id,i.code,i.difficulty,(select count(*) from history h where h.item_id=i.id) seen,
     exists(select 1 from public.learning_session_items old where old.session_id=s.id and (li.id is null or old.id<>li.id) and old.item_id=i.id and
       (old.answered_at is not null or exists(select 1 from public.student_item_exposure_events e where e.session_item_id=old.id))) used,
     exists(select 1 from recent r where r.item_id=i.id) cooling,
     (select correct from history h where h.item_id=i.id and h.answered_at is not null order by served_at desc,id desc limit 1) latest_correct,
     (select max(served_at) from history h where h.item_id=i.id) last_seen
     from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id join public.assessment_pool_items pi on pi.item_id=i.id
     join public.assessment_blueprints bp on bp.id=bi.assessment_blueprint_id and bp.assessment_pool_id=pi.pool_id
     where bp.id=s.assessment_blueprint_id and i.status=''published'' and pi.enabled and i.version_no=bi.item_version_snapshot
       and not private.source_family_reserved(p_student_id,private.item_source_family(i.id),s.id)
       and ((coalesce(i.stimulus->>''kind'','''')<>''task_set'' and i.skill_id=s.target_skill_id) or
        (i.stimulus->>''kind''=''task_set'' and exists(select 1 from public.learning_task_set_versions t where t.id::text=i.stimulus->>''taskSetVersionId''
          and t.members->0->>''itemId''=i.id::text and t.members @> jsonb_build_array(jsonb_build_object(''skillId'',s.target_skill_id))
          and jsonb_array_length(t.members)<=s.planned_item_count-s.answered_count)))
   ) select id into choice from candidates order by
     case when seen=0 and not used then 0 when not used and not cooling and latest_correct=false then 1 when not used and not cooling then 2 else 3 end,
     case when seen=0 then abs(difficulty-desired) end,last_seen nulls first,seen,abs(difficulty-desired),code,id limit 1;
   if choice is null and s.answered_count>0 then
     completion_reason:=''task_set_capacity_reached'';
     update public.learning_sessions set status=''completed'',completed_at=clock_timestamp(),updated_at=clock_timestamp(),metadata=metadata||jsonb_build_object(''completionReason'',completion_reason) where id=s.id returning * into s;
     if b.policy_snapshot->>''schemaVersion'' in (''haiedu-assessment-policy-v2'',''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') then
       select private.assessment_result_v2(b.policy_snapshot,jsonb_agg(jsonb_build_object(''skillId'',skill_id,''correct'',correct,''total'',total,''earned'',earned))) into reporting from
         (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
       update public.learning_sessions set metadata=metadata||jsonb_build_object(''assessmentResultReporting'',reporting) where id=s.id returning * into s;
     end if;
     return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',true,''session'',to_jsonb(s),''assessmentResult'',s.metadata->''assessmentResultReporting'',''summary'',jsonb_build_object(''answered'',s.answered_count,''correct'',s.correct_count,''planned'',s.planned_item_count,''percent'',coalesce(round(100.0*s.correct_count/nullif(s.answered_count,0)),0),''reason'',completion_reason)));
   end if;
   if choice is null then raise exception ''learning_context_unavailable''; end if;
   task_block:=private.task_set_item_block(choice);
   insert into public.learning_session_items(session_id,ordinal,item_id,skill_id,selection_reason)
     select s.id,s.answered_count+x.ord::integer,i.id,i.skill_id,case when cardinality(task_block)>1 then ''configured-shared-task-set-v1'' else ''configured-adaptive-exposure-v1'' end
     from unnest(task_block) with ordinality x(id,ord) join public.items i on i.id=x.id order by x.ord;
   select * into strict li from public.learning_session_items where session_id=s.id and ordinal=s.answered_count+1 for update;
 end if;
 select * into strict item from public.items where id=li.item_id for share;
 perform private.validate_assigned_source(li.id,item.id);
 -- Runtime delivery uses frozen item versions and live pool/content retirement.
 perform 1 from public.assessment_pool_items pi join public.assessment_blueprints bp on bp.assessment_pool_id=pi.pool_id join public.assessment_pools pool on pool.id=pi.pool_id
 where bp.id=s.assessment_blueprint_id and pi.item_id=item.id and pi.enabled and pool.status=''active'' for share of pi,pool;
 if not found or item.status<>''published'' or not (b.skill_scope_snapshot ? item.skill_id::text)
 or not (b.policy_snapshot->''responseTypes'' ? item.item_type::text)
 or not exists(select 1 from public.assessment_blueprint_items bi where bi.assessment_blueprint_id=s.assessment_blueprint_id and bi.item_id=item.id and bi.item_version_snapshot=item.version_no)
 then raise exception ''learning_context_unavailable''; end if;
 effective_stimulus:=private.task_set_stimulus(item.stimulus,item.id,s.curriculum_release_id,s.governed_unit_id);
 if effective_stimulus->>''kind''=''audio'' then
   if s.mode not in (''practice'',''chapter_review'') then perform private.assessed_audio_policy(s.id); end if;
   audio:=private.validate_audio_reference(effective_stimulus,item.id,s.curriculum_release_id,s.governed_unit_id);
 end if;
 if item.item_type::text in (''typed_fields'',''matching'',''ordering'',''exact_number'') then
   if item.item_type::text=''exact_number'' and b.policy_snapshot->>''schemaVersion'' is distinct from ''haiedu-assessment-policy-v5'' then raise exception ''unsupported_scoring_strategy''; end if;
   if b.policy_snapshot->>''schemaVersion'' not in (''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') or b.policy_snapshot#>>array[''responseCapabilities'',item.item_type::text] is distinct from (case when item.item_type::text=''typed_fields'' then ''haiedu-typed-fields-v1'' when item.item_type::text=''exact_number'' then ''haiedu-exact-number-v1'' else ''haiedu-''||item.item_type::text||''-v1'' end) then raise exception ''unsupported_scoring_strategy''; end if;
   if item.item_type::text=''exact_number'' then perform private.validate_exact_number_definition(item.config->''responseDefinition'');
   elsif item.item_type::text=''typed_fields'' then perform private.validate_typed_definition(item.config->''responseDefinition'');
   else perform private.validate_arrangement_definition(item.item_type::text,item.config->''responseDefinition''); end if;
   select * into draft from public.learning_response_drafts where session_item_id=li.id and student_id=p_student_id for update;
   if p_action in (''answer'',''draft'') then
     if li.answered_at is not null then raise exception ''session_item_already_answered''; end if;
     if item.id is distinct from (p_payload->>''itemId'')::uuid or not exists(select 1 from public.student_item_exposure_events where session_item_id=li.id) then raise exception ''learning_context_unavailable''; end if;
     if item.item_type::text=''exact_number'' then perform private.validate_exact_number_response(item.config->''responseDefinition'',p_payload->''response'',p_action=''draft'');
     elsif item.item_type::text=''typed_fields'' then perform private.validate_typed_response(item.config->''responseDefinition'',p_payload->''response'');
     else perform private.validate_arrangement_response(item.item_type::text,item.config->''responseDefinition'',p_payload->''response''); end if;
     if jsonb_typeof(p_payload->''draftRevision'') is distinct from ''number'' or coalesce(p_payload->>''draftRevision'','''') !~ ''^(0|[1-9][0-9]*)$'' then raise exception ''%'',case when item.item_type::text=''typed_fields'' then ''typed_fields_response_invalid'' when item.item_type::text=''exact_number'' then ''exact_number_response_invalid'' else ''arrangement_response_invalid'' end; end if;
     if (p_payload->>''draftRevision'')::numeric<>coalesce(draft.revision,0) then raise exception ''%'',case when item.item_type::text=''typed_fields'' then ''typed_fields_draft_conflict'' else ''response_draft_conflict'' end; end if;
     if p_action=''draft'' then
       insert into public.learning_response_drafts(session_item_id,student_id,response,revision) values(li.id,p_student_id,p_payload->''response'',1) on conflict(session_item_id) do update set response=excluded.response,revision=learning_response_drafts.revision+1,updated_at=clock_timestamp() returning * into draft;
       return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''saved'',true,''draftRevision'',draft.revision));
     end if;
   end if;
 elsif p_action=''draft'' then raise exception ''typed_fields_response_invalid'';
 end if;
 if p_action=''serve'' then
   if li.answered_at is not null then raise exception ''session_item_already_answered''; end if;
   if item.item_type=''single_choice'' then
     presentation:=public.service_ensure_session_item_option_order(li.id);
     select jsonb_agg(jsonb_build_object(''option_key'',private.governed_presentation_key(x.ordinal::integer),''content_hy'',o.content_hy,''display_order'',x.ordinal) order by x.ordinal) into learner_options
     from jsonb_array_elements_text(presentation->''canonicalOptionOrder'') with ordinality x(value,ordinal)
     join public.item_options o on o.item_id=item.id and o.option_key=x.value;
   else select jsonb_agg(jsonb_build_object(''option_key'',option_key,''content_hy'',content_hy,''display_order'',display_order) order by display_order) into learner_options from public.item_options where item_id=item.id; end if;
   perform public.service_record_item_exposure(p_student_id,s.id,li.id,item.id,clock_timestamp());
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''complete'',false,''session'',jsonb_build_object(''id'',s.id,''mode'',s.mode,''status'',s.status,''position'',li.ordinal,''total'',s.planned_item_count,''answered'',s.answered_count,''correct'',case when s.mode in (''diagnostic'',''mastery_check'') then null else s.correct_count end,''feedbackMode'',case when s.mode in (''diagnostic'',''mastery_check'') then ''deferred'' else ''immediate'' end),
   ''sessionItemId'',li.id,''skill'',(select jsonb_build_object(''id'',id,''code'',code,''nameHy'',name_hy,''layer'',layer) from public.skills where id=item.skill_id),
   ''item'',jsonb_build_object(''id'',item.id,''code'',item.code,''type'',item.item_type,''promptHy'',item.prompt_hy,''stimulus'',private.learner_shared_stimulus(item.id,li.id,s.curriculum_release_id,s.governed_unit_id),''taskSet'',private.learner_task_set_context(item.id),''difficulty'',item.difficulty,''options'',coalesce(learner_options,''[]''),''optionPresentationVersion'',presentation->>''algorithmVersion'',''responseDefinition'',case when item.item_type::text in (''typed_fields'',''exact_number'') then item.config->''responseDefinition'' when item.item_type::text in (''matching'',''ordering'') then private.present_arrangement_definition(item.item_type::text,item.config->''responseDefinition'',li.id::text) else null end,''responsePresentationVersion'',case when item.item_type::text in (''matching'',''ordering'') then ''haiedu-stable-arrangement-v1'' else null end),
   ''responseDraft'',draft.response,''draftRevision'',coalesce(draft.revision,0),
   ''remediation'',jsonb_build_object(''available'',(b.policy_snapshot->>''hintsAllowed'')::boolean,''hintLevelUsed'',li.hint_level_used,''selectionReason'',li.selection_reason)));
 elsif p_action=''answer'' then
   if li.answered_at is not null then raise exception ''session_item_already_answered''; end if;
   if item.id is distinct from (p_payload->>''itemId'')::uuid then raise exception ''learning_context_unavailable''; end if;
   if not exists(select 1 from public.student_item_exposure_events where session_item_id=li.id) then raise exception ''learning_context_unavailable''; end if;
   select * into strict key from public.item_answer_keys where item_id=item.id for share;
   expected:=lower(trim(coalesce(key.answer->>''value'',key.answer#>>''{}'')));
   actual:=lower(trim(p_payload#>>''{response,value}''));
   if item.item_type=''single_choice'' then
     presentation:=public.service_ensure_session_item_option_order(li.id);
     if private.governed_presentation_index(actual)>=jsonb_array_length(presentation->''canonicalOptionOrder'') then raise exception ''invalid_option_presentation_key''; end if;
     canonical_actual:=presentation->''canonicalOptionOrder''->>private.governed_presentation_index(actual);
     actual:=lower(canonical_actual);
     is_correct:=actual=expected; error_code:=case when is_correct then null else ''incorrect_choice'' end;
   elsif item.item_type=''true_false'' then
     if expected not in (''true'',''false'') then raise exception ''invalid_boolean_key''; end if;
     is_correct:=actual=expected; error_code:=case when actual not in (''true'',''false'') or actual is null then ''invalid_boolean'' when is_correct then null else ''incorrect_boolean'' end;
   elsif item.item_type::text=''exact_number'' then
     typed_grade:=private.grade_exact_number(item.config->''responseDefinition'',key.answer,p_payload->''response'');
     is_correct:=(typed_grade->>''correct'')::boolean;error_code:=typed_grade->>''errorCode'';
   elsif item.item_type::text=''typed_fields'' then
     typed_grade:=private.grade_typed_fields(item.config->''responseDefinition'',key.answer,p_payload->''response'');
     is_correct:=(typed_grade->>''correct'')::boolean;error_code:=typed_grade->>''errorCode'';
   elsif item.item_type::text in (''matching'',''ordering'') then
     typed_grade:=private.grade_arrangement_response(item.item_type::text,item.config->''responseDefinition'',key.answer,p_payload->''response'');
     is_correct:=(typed_grade->>''correct'')::boolean;error_code:=typed_grade->>''errorCode'';
   else raise exception ''unsupported_scoring_strategy''; end if;
   is_correct:=coalesce(is_correct,false);
   item_score:=coalesce((typed_grade->>''score'')::numeric,case when is_correct then 1 else 0 end);
   normalized_response:=coalesce(typed_grade->''normalizedResponse'',jsonb_build_object(''value'',coalesce(canonical_actual,actual),''presentationValue'',p_payload#>>''{response,value}'',''optionPresentationVersion'',presentation->>''algorithmVersion''));
   if item.item_type::text in (''matching'',''ordering'') then
     normalized_response:=normalized_response||jsonb_build_object(''presentationVersion'',''haiedu-stable-arrangement-v1'',''presentedIds'',
       (select jsonb_agg(value->''id'') from jsonb_array_elements(private.present_arrangement_definition(item.item_type::text,item.config->''responseDefinition'',li.id::text)->(case when item.item_type::text=''matching'' then ''targets'' else ''segments'' end))));
   end if;
   result:=public.service_record_session_answer_atomic(p_student_id,s.id,li.id,item.id,item.skill_id,p_payload->''response'',normalized_response,item_score,is_correct,error_code,false,(p_payload->>''responseTimeMs'')::integer,clock_timestamp());
   delete from public.learning_response_drafts where session_item_id=li.id and student_id=p_student_id;
   select * into strict s from public.learning_sessions where id=s.id;
   reporting:=s.metadata->''assessmentResultReporting'';
   if s.status=''completed'' and reporting is null and b.policy_snapshot->>''schemaVersion'' in (''haiedu-assessment-policy-v2'',''haiedu-assessment-policy-v3'',''haiedu-assessment-policy-v4'',''haiedu-assessment-policy-v5'') then
     select jsonb_agg(jsonb_build_object(''skillId'',skill_id,''correct'',correct,''total'',total,''earned'',earned) order by skill_id) into skill_results from
       (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
     reporting:=private.assessment_result_v2(b.policy_snapshot,skill_results);
     update public.learning_sessions set metadata=coalesce(metadata,''{}'')||jsonb_build_object(''assessmentResultReporting'',reporting) where id=s.id;
   end if;
   if s.status=''completed'' and s.mode=''mastery_check'' then
     select jsonb_agg(jsonb_build_object(''skillId'',q.skill_id,''correct'',q.correct,''total'',q.total,''earned'',q.earned) order by q.skill_id) into skill_results from
     (select lsi.skill_id,count(*) total,count(*) filter(where lsi.correct) correct,sum(a.score) earned from public.learning_session_items lsi join public.attempts a on a.id=lsi.attempt_id where lsi.session_id=s.id and lsi.answered_at is not null group by lsi.skill_id) q;
     percent:=round(100.0*s.correct_count/s.answered_count);
     passed:=percent>=(b.policy_snapshot->>''minimumPercent'')::numeric and not exists(select 1 from jsonb_each_text(b.policy_snapshot->''minimumCorrectBySkill'') minimum
       where (select count(*) from public.learning_session_items where session_id=s.id and skill_id=minimum.key::uuid and correct)<minimum.value::integer);
     if reporting is not null then passed:=(reporting->>''passed'')::boolean; percent:=(reporting#>>''{score,percent}'')::numeric; end if;
     lifecycle:=public.finalize_mastery_check_atomic(p_student_id,s.id,passed,percent,jsonb_build_object(''passed'',passed,''skillResults'',skill_results,''failedSkillIds'',
       (select coalesce(jsonb_agg(value->>''skillId''),''[]'') from jsonb_array_elements(skill_results) where (value->>''correct'')::integer<(value->>''total'')::integer and (reporting is null or b.policy_snapshot->''scoredSkillIds'' ? (value->>''skillId''))),''assessmentPolicyFingerprint'',b.snapshot_fingerprint));
     final_result:=jsonb_build_object(''passed'',passed,''score'',jsonb_build_object(''correct'',s.correct_count,''answered'',s.answered_count,''percent'',percent),''passCriteria'',jsonb_build_object(''overallPercent'',b.policy_snapshot->''minimumPercent'',''minimumCorrectBySkill'',b.policy_snapshot->''minimumCorrectBySkill''),''skillResults'',skill_results,''lifecycle'',lifecycle);
     if reporting is not null then final_result:=final_result||reporting; end if;
   elsif s.status=''completed'' and s.mode=''chapter_review'' then lifecycle:=public.finalize_chapter_review_atomic(p_student_id,s.id); end if;
   if s.status=''completed'' then select * into strict s from public.learning_sessions where id=s.id; end if;
   if s.mode in (''diagnostic'',''mastery_check'') then
     return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''accepted'',true,''revealCorrect'',false,''attemptId'',result->''attemptId'',''session'',private.learner_governed_session(to_jsonb(s)),''finalResult'',final_result,''curriculumReleaseId'',s.curriculum_release_id,''assessmentBlueprintId'',s.assessment_blueprint_id,''provenanceStatus'',s.provenance_status));
   end if;
   hint:=model#>''{recommendation,corePolicy}'';
   if not (hint ?& array[''default'',''insufficientEvidence'',''weakWithUnmetPrerequisite'',''secureWithNextSkill'']) then raise exception ''unsupported_recommendation_contract''; end if;
   select pre.prerequisite_skill_id into prerequisite_target from public.skill_prerequisites pre
       join public.curriculum_release_skills rs on rs.skill_id=pre.prerequisite_skill_id and rs.curriculum_release_id=s.curriculum_release_id
       left join public.student_skill_mastery_by_release m on m.student_id=p_student_id and m.curriculum_release_id=s.curriculum_release_id and m.skill_id=pre.prerequisite_skill_id
       where pre.skill_id=item.skill_id and (m.mastery_score is null or m.mastery_score<pre.required_mastery)
       order by rs.sequence_order_snapshot,rs.skill_id limit 1;
   select rs.skill_id into next_target from public.curriculum_release_skills rs
   where rs.curriculum_release_id=s.curriculum_release_id and b.skill_scope_snapshot ? rs.skill_id::text
   and rs.sequence_order_snapshot>(select sequence_order_snapshot from public.curriculum_release_skills where curriculum_release_id=s.curriculum_release_id and skill_id=item.skill_id)
   order by rs.sequence_order_snapshot,rs.skill_id limit 1;
   recommendation_action:=case
     when result#>>''{masteryAfter,status}'' in (''needs_support'',''developing'') and prerequisite_target is not null then hint->>''weakWithUnmetPrerequisite''
     when result#>>''{masteryAfter,status}''=''insufficient_evidence'' then hint->>''insufficientEvidence''
     when result#>>''{masteryAfter,status}''=''secure'' and next_target is not null then hint->>''secureWithNextSkill''
     else hint->>''default'' end;
   recommendation_target:=case when recommendation_action=hint->>''weakWithUnmetPrerequisite'' then prerequisite_target
     when recommendation_action=hint->>''secureWithNextSkill'' then next_target else item.skill_id end;
   select min(ic.unit_id::text)::uuid into recommendation_target_unit from public.item_curriculum_scopes ic
   join public.curriculum_release_units ru on ru.curriculum_release_id=s.curriculum_release_id and ru.unit_id=ic.unit_id
   join public.items ri on ri.id=ic.item_id
   where ri.skill_id=recommendation_target and ic.subject_program_id=s.subject_program_id and ic.is_primary
   having count(distinct ic.unit_id)=1;
   -- Ambiguous or unreleased action targets remain current-skill practice; no
   -- implicit chapter choice or catalogue code ordering is introduced.
   if recommendation_target_unit is null then recommendation_target:=item.skill_id;recommendation_target_unit:=s.governed_unit_id;recommendation_action:=hint->>''default'';end if;
   recommendation_id:=gen_random_uuid();
   insert into public.recommendation_events(recommendation_instance_id,student_id,event_type,policy_scope,surface,action,target_skill_id,curriculum_release_id,assessment_blueprint_id,learning_model_configuration_id,model_provenance_status,learning_session_id,attempt_id,state_snapshot,recommendation_snapshot)
   values(recommendation_id,p_student_id,''issued'',''core_after_attempt'',''submit_answer_api'',recommendation_action,recommendation_target,s.curriculum_release_id,s.assessment_blueprint_id,s.learning_model_configuration_id,s.model_provenance_status,s.id,(result->>''attemptId'')::uuid,
    jsonb_build_object(''unitId'',s.governed_unit_id,''enrollmentId'',s.institutional_class_enrollment_id,''assessmentPolicyBindingId'',b.id,''masteryBefore'',result->''masteryBefore'',''masteryAfter'',result->''masteryAfter''),jsonb_build_object(''action'',recommendation_action,''targetUnitId'',recommendation_target_unit));
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''attemptId'',result->''attemptId'',''session'',to_jsonb(s),''curriculumReleaseId'',s.curriculum_release_id,''assessmentBlueprintId'',s.assessment_blueprint_id,''itemId'',item.id,''skillId'',item.skill_id,
   ''grading'',jsonb_build_object(''correct'',is_correct,''score'',item_score,''components'',typed_grade->''components'',''correctComponents'',typed_grade->''correctComponents'',''requiredComponents'',typed_grade->''requiredComponents'',''errorCode'',error_code,''feedbackCode'',key.feedback_code,''usedHelp'',result->''hintUsed''),
   ''mastery'',jsonb_build_object(''score'',result#>''{masteryAfter,masteryScore}'',''evidenceCount'',result#>''{masteryAfter,evidenceCount}'',''status'',result#>''{masteryAfter,status}''),''recommendation'',jsonb_build_object(''action'',recommendation_action,''targetSkillId'',recommendation_target,''unitId'',recommendation_target_unit,''curriculumReleaseId'',s.curriculum_release_id,''enrollmentId'',s.institutional_class_enrollment_id,''instanceId'',recommendation_id,''policyScope'',''core_after_attempt'',''modelConfigurationId'',s.learning_model_configuration_id,''modelProvenanceStatus'',s.model_provenance_status),''chapterReview'',lifecycle));
 elsif p_action=''help'' then
   if not (b.policy_snapshot->>''hintsAllowed'')::boolean or s.mode not in (''practice'',''chapter_review'') then raise exception ''help_not_available_in_assessment''; end if;
   hint:=model->''hinting'';
   if hint->''levels''<>''["orient","strategy","analogous_worked_example"]''::jsonb or hint->>''liveAiGeneration''<>''false'' then raise exception ''unsupported_hinting_contract''; end if;
   post_answer:=li.answered_at is not null;
   if post_answer and li.correct then raise exception ''help_not_needed_after_correct_answer''; end if;
   if not post_answer and model#>''{hinting,preAnswerHelpRequiresBlankDraft}''=''true''::jsonb then
     -- Re-read the actual saved draft under the original session/assignment locks.
     -- A missing row is empty; malformed or unsupported persisted work is not.
     select * into draft from public.learning_response_drafts
       where session_item_id=li.id and student_id=p_student_id for update;
     if draft.session_item_id is not null and
       private.learning_response_draft_is_blank(item.item_type::text,item.config->''responseDefinition'',draft.response) is distinct from true
     then raise exception ''pre_answer_help_requires_blank_draft'' using errcode=''HNT02''; end if;
   end if;
   if post_answer then select a.error_code into error_code from public.attempts a where id=li.attempt_id; end if;
   select to_jsonb(g) into guide from public.item_template_remediation_guides g where g.item_template_id=item.item_template_id and g.status=''published''
   and (g.trigger_error_code is null or (post_answer and g.trigger_error_code=error_code)) order by (g.trigger_error_code=error_code) desc nulls last,g.guide_version desc,g.id limit 1 for share;
   scope:=''template'';
   if guide is null then select to_jsonb(g) into guide from public.skill_remediation_guides g where g.skill_id=item.skill_id and g.status=''published'' order by g.guide_version desc,g.id limit 1 for share; scope:=''skill''; end if;
   if guide is null then raise exception ''remediation_guide_missing''; end if;
   next_level:=least(jsonb_array_length(hint->''levels''),li.hint_level_used+1);
   stage:=case next_level when 1 then ''hint_1'' when 2 then ''hint_2'' else ''worked_example'' end;
   hint_keys:=case when scope=''template'' then guide->''allowed_parameter_keys'' else ''[]''::jsonb end;params:=coalesce(item.variant_parameters,''{}'');
   title:=private.render_governed_hint(guide->>''title_hy'',hint_keys,params);strategy:=private.render_governed_hint(guide->>''strategy_hy'',hint_keys,params);
   content:=private.render_governed_hint(guide->>case next_level when 1 then ''hint_1_hy'' when 2 then ''hint_2_hy'' else ''worked_example_hy'' end,hint_keys,params);
   perform public.record_remediation_help_atomic(p_student_id,s.id,li.id,item.skill_id,item.id,stage,case when post_answer then ''post_error'' else ''pre_answer'' end,next_level,scope,(guide->>''id'')::uuid,(guide->>''guide_version'')::integer,item.item_template_id,error_code,title,strategy,content,
   jsonb_build_object(''taskSpecific'',scope=''template'',''assessmentPolicyBindingId'',b.id,''unitId'',s.governed_unit_id));
   return private.authorized_governed_result(p_student_id,p_auth_session_id,s.institutional_class_enrollment_id,s.curriculum_release_id,s.governed_unit_id,jsonb_build_object(''stage'',stage,''level'',next_level,''titleHy'',title,''strategyHy'',strategy,''contentHy'',content,''guideScope'',scope,''guideVersion'',guide->''guide_version'',''taskSpecific'',scope=''template'',''errorCode'',error_code,''postAnswer'',post_answer,''moreHelpAvailable'',next_level<jsonb_array_length(hint->''levels'')));
 end if;
 raise exception ''unsupported_governed_operation'';
end;
';
BEGIN
 eh_oid:=to_regprocedure('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)');
 IF eh_oid IS NULL THEN RAISE EXCEPTION 'learning_help_empty_draft_target_missing'; END IF;
 SELECT * INTO eh_proc FROM pg_catalog.pg_proc WHERE oid=eh_oid;
 -- These are the exact effective source's owner, ABI, security and settings.
 -- Compare all pg_proc metadata, using deparsed argument defaults rather than
 -- pg_node_tree source locations, which change on a faithful reserialization.
 IF pg_get_userbyid(eh_proc.proowner)<>'postgres'
   OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=eh_proc.prolang)<>'plpgsql'
   OR NOT eh_proc.prosecdef OR eh_proc.proisstrict OR eh_proc.proleakproof
   OR eh_proc.provolatile<>'v' OR eh_proc.proparallel<>'u'
   OR eh_proc.proretset OR eh_proc.prokind<>'f' OR eh_proc.prorettype<>'jsonb'::regtype
   OR eh_proc.pronargs<>5 OR eh_proc.provariadic<>0
   OR eh_proc.proargtypes[0]<>'uuid'::regtype OR eh_proc.proargtypes[1]<>'uuid'::regtype
   OR eh_proc.proargtypes[2]<>'uuid'::regtype OR eh_proc.proargtypes[3]<>'text'::regtype
   OR eh_proc.proargtypes[4]<>'jsonb'::regtype
   OR eh_proc.proargnames IS DISTINCT FROM ARRAY['p_student_id','p_auth_session_id','p_session_id','p_action','p_payload']::text[]
   OR eh_proc.proargmodes IS NOT NULL OR eh_proc.proallargtypes IS NOT NULL
   OR eh_proc.pronargdefaults<>1 OR pg_get_expr(eh_proc.proargdefaults,0) IS DISTINCT FROM '''{}''::jsonb'
   OR eh_proc.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
   OR eh_proc.procost<>100 OR eh_proc.prorows<>0
   OR eh_proc.proacl IS NULL
   OR (SELECT count(*) FROM aclexplode(eh_proc.proacl))<>1
   OR EXISTS(SELECT 1 FROM aclexplode(eh_proc.proacl) a
     WHERE a.grantee<>eh_proc.proowner OR a.grantor<>eh_proc.proowner
       OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_metadata_drift'; END IF;
 eh_source_sha:=encode(sha256(convert_to(eh_proc.prosrc,'UTF8')),'hex');
 IF eh_source_sha='4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572' THEN RETURN; END IF;
 IF eh_source_sha IS DISTINCT FROM '9c9846aee9ff4f988bd5b45e8f9b5bdbcbb3f3d13043f0f512503353bb0fbc6c'
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_source_drift'; END IF;
 eh_metadata:=(to_jsonb(eh_proc)-'prosrc'-'proargdefaults')||
   jsonb_build_object('argumentDefaults',pg_get_expr(eh_proc.proargdefaults,0));
 eh_definition:=pg_get_functiondef(eh_oid);
 eh_position:=strpos(eh_definition,E'\nAS ');
 IF eh_position=0 THEN RAISE EXCEPTION 'learning_help_empty_draft_definition_shape'; END IF;
 EXECUTE left(eh_definition,eh_position-1)||E'\nAS '||quote_literal(eh_new_body)||';';
 IF to_regprocedure('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)')::oid IS DISTINCT FROM eh_oid
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_oid_changed'; END IF;
 SELECT (to_jsonb(p)-'prosrc'-'proargdefaults')||
   jsonb_build_object('argumentDefaults',pg_get_expr(p.proargdefaults,0))
 INTO eh_after FROM pg_catalog.pg_proc p WHERE p.oid=eh_oid;
 IF eh_after IS DISTINCT FROM eh_metadata
   OR (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_catalog.pg_proc WHERE oid=eh_oid)
     IS DISTINCT FROM '4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572'
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_replace_changed_metadata'; END IF;
END;$install_empty_draft_help$;
