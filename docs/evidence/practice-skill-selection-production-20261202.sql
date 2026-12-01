-- Reviewed PR560 release. Execute only after exact-head CI/merge, public frontend
-- identity verification and start-learning-session v37 source/JWT readback.
-- One existing function replacement; one new runtime,14 pointer/timestamp updates,
-- one exact browser reporting registration. No reset or content/model activation.
begin;
set local transaction isolation level repeatable read;
set local lock_timeout='10s';
set local statement_timeout='60s';
select pg_advisory_xact_lock(hashtextextended('haiedu-practice-skill-order-v1-release',0));
lock table public.learning_model_runtime_bindings,public.runtime_builds,private.client_failure_builds in share row exclusive mode;
create temp table practice_expected_binding as
 select * from jsonb_populate_recordset(null::public.learning_model_runtime_bindings,$bindings$[{"id":"0c909281-1b38-5098-8582-8698dbd4047a","notes":"Chapter V only. Existing v2 runtime reused; specialist review deferred.","status":"active","unit_code":"PHY7-U05","updated_at":"2026-10-19T14:01:19.796321+00:00","binding_key":"physics7_u05_current","activated_at":"2026-10-19T14:01:19.796321+00:00","runtime_build_id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","curriculum_release_id":"a2d0c2da-c04f-5900-a45d-dd325fe24324","learning_model_configuration_id":"a57c0430-7f37-5eaf-820f-b7c0711da2ad"},{"id":"1b462e9f-2bef-573b-b411-c865cfa43f27","notes":"Activate only after guarded rehearsal and publication acceptance.","status":"active","unit_code":"ENG7-U05","updated_at":"2026-11-27T19:31:41.334219+00:00","binding_key":"english7_u05_nonaudio_pilot","activated_at":"2026-11-27T19:31:41.334219+00:00","runtime_build_id":"e1b9a20f-d19b-53f6-bc4a-3aedd3e411cd","curriculum_release_id":"550c022d-c80d-53cc-bd07-b9cf7209c1bd","learning_model_configuration_id":"935c2422-5f48-50ff-85a0-7fe3455bda91"},{"id":"1e484d77-1e46-5dc1-90a8-189f7e226256","notes":"C26 assessed-audio progress timing correction; numerical policy and learning model unchanged.","status":"active","unit_code":"ENG7-U01","updated_at":"2026-10-23T07:05:16.992026+00:00","binding_key":"english7_u01_current","activated_at":"2026-10-22T20:37:45.552404+00:00","runtime_build_id":"ae2126d8-7b45-455b-a09b-80dcea0f5586","curriculum_release_id":"e40991ee-ca0b-5666-a9f2-a3453de8fccb","learning_model_configuration_id":"8302d372-9070-5d51-9793-0af7405ce3ad"},{"id":"679836b9-f7aa-51d9-94dc-6edbd7580ee0","notes":"Chapter VI only. Existing v2 runtime reused; specialist review deferred.","status":"active","unit_code":"PHY7-U06","updated_at":"2026-10-20T08:33:35.863599+00:00","binding_key":"physics7_u06_current","activated_at":"2026-10-20T08:33:35.863599+00:00","runtime_build_id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","curriculum_release_id":"44e5e99a-43bc-5937-8793-b2c614e38700","learning_model_configuration_id":"46632f38-1c09-5575-b362-ac6b81c1c3af"},{"id":"6ad81ab5-c322-51e1-a457-56651e08922a","notes":"Chapter III only. Existing v2 runtime reused; specialist review deferred.","status":"active","unit_code":"PHY7-U03","updated_at":"2026-10-17T07:40:29.428154+00:00","binding_key":"physics7_u03_current","activated_at":"2026-10-17T07:40:29.428154+00:00","runtime_build_id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","curriculum_release_id":"b626705a-a355-5937-b20b-38550dc5b0fe","learning_model_configuration_id":"e8c1b36b-ee6e-57a3-aede-755d8fd9b2b7"},{"id":"7ea42440-ce8e-56d8-9f31-7a9cc1352e3c","notes":"Explicit English model and existing immutable lifecycle; global lifecycle pointer unchanged.","status":"active","unit_code":"ENG7-U03","updated_at":"2026-10-26T15:01:42.291068+00:00","binding_key":"english7_u03_current","activated_at":"2026-10-26T15:01:42.291068+00:00","runtime_build_id":"e1b9a20f-d19b-53f6-bc4a-3aedd3e411cd","curriculum_release_id":"e17ab807-a531-5099-aeb7-d10206c26de4","learning_model_configuration_id":"a8f25073-7795-56ab-97de-b89c95fe4a6b"},{"id":"8cfe9fc8-7d69-542c-a67e-20be1baac34a","notes":"Owner-authorized Unit6 non-audio pilot; existing runtime unchanged.","status":"active","unit_code":"ENG7-U06","updated_at":"2026-11-28T08:08:12.974806+00:00","binding_key":"english7_u06_nonaudio_candidate","activated_at":"2026-11-28T08:08:12.974806+00:00","runtime_build_id":"e1b9a20f-d19b-53f6-bc4a-3aedd3e411cd","curriculum_release_id":"91e7c736-c544-527c-9957-54f220b8bf74","learning_model_configuration_id":"305846ce-d300-55bb-8c58-b12b5bcc9486"},{"id":"92963492-cf09-5832-8d1b-fb88afa8dadd","notes":"Chapter IV only. Existing v2 runtime reused; specialist review deferred.","status":"active","unit_code":"PHY7-U04","updated_at":"2026-10-18T10:38:33.757642+00:00","binding_key":"physics7_u04_current","activated_at":"2026-10-18T10:38:33.757642+00:00","runtime_build_id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","curriculum_release_id":"18eb78e8-79f7-5307-bef2-38c4baa1d809","learning_model_configuration_id":"232fe3fd-ddac-503c-9a55-99a4e866a7f4"},{"id":"9b8b4c24-0650-5df3-94d9-78bdbae5cc45","notes":"Content-only Chapter2 binding to unchanged verified deployed runtime; inactive until exact current QA and guarded activation.","status":"active","unit_code":"ALG7-U02","updated_at":"2026-11-30T16:50:35.074231+00:00","binding_key":"algebra7_u02_learning_only_pilot","activated_at":"2026-11-30T16:50:35.074231+00:00","runtime_build_id":"52ab64f0-2800-5fa3-95ae-7e70ed95bcc1","curriculum_release_id":"a46a5e6f-dc26-5551-8439-856cbccd2de3","learning_model_configuration_id":"908bfa5b-d5bd-57af-a44a-0146000b7543"},{"id":"9f07896a-be65-5c8f-bb2a-cf2d3d511311","notes":"Versioned assessment scope capability; existing v1 learning rules unchanged.","status":"active","unit_code":"PHY7-U02","updated_at":"2026-10-15T17:05:11.665755+00:00","binding_key":"physics7_u02_current","activated_at":"2026-10-13T17:38:42.811795+00:00","runtime_build_id":"260d1f11-f725-4b7f-b078-d660a11f62be","curriculum_release_id":"b83dc4a4-f5c2-486a-82a6-d7489e7e6407","learning_model_configuration_id":"413d1e30-8368-5bb3-bd2d-67b0f73243d9"},{"id":"a31c01cc-a68c-5282-a4e5-dce94aa62545","notes":"Explicit English model and existing approved immutable lifecycle; global lifecycle pointer unchanged.","status":"active","unit_code":"ENG7-U02","updated_at":"2026-10-24T07:12:08.783275+00:00","binding_key":"english7_u02_current","activated_at":"2026-10-24T07:12:08.783275+00:00","runtime_build_id":"89fa788a-0fe6-5452-8a9d-181d7f4cac69","curriculum_release_id":"633ef1f7-080b-5500-9be0-9a53dadfcbf4","learning_model_configuration_id":"1ac0186b-7421-5954-8684-6c925da80f9a"},{"id":"bdc9a463-4465-567a-93f0-0f987e961111","notes":"Owner-accepted pilot; verified actual deployment provenance pinned; activated only with exact current QA.","status":"active","unit_code":"ALG7-U01","updated_at":"2026-11-29T20:28:47.537464+00:00","binding_key":"algebra7_u01_learning_only_pilot","activated_at":"2026-11-29T20:28:47.537464+00:00","runtime_build_id":"52ab64f0-2800-5fa3-95ae-7e70ed95bcc1","curriculum_release_id":"f4820e1d-db8e-56d5-896d-954edf14a3f4","learning_model_configuration_id":"a2d534fc-d53d-5a93-96c6-07e142a6e4e8"},{"id":"c362cdb8-56d9-571e-a56c-4589a34eee3c","notes":"Activate only after guarded rehearsal and publication acceptance.","status":"active","unit_code":"ENG7-U04","updated_at":"2026-11-27T19:31:41.334219+00:00","binding_key":"english7_u04_nonaudio_pilot","activated_at":"2026-11-27T19:31:41.334219+00:00","runtime_build_id":"e1b9a20f-d19b-53f6-bc4a-3aedd3e411cd","curriculum_release_id":"0f2274fa-70ad-583d-a441-4adb68434781","learning_model_configuration_id":"b537101d-b82e-57fc-8bfb-7c1e8e642173"},{"id":"c6696133-dd47-43b7-84a5-ae166e4846d5","notes":"Versioned assessment scope capability; existing v1 learning rules unchanged.","status":"active","unit_code":"PHY7-U01","updated_at":"2026-10-15T17:05:11.665755+00:00","binding_key":"physics7_u01_current","activated_at":"2026-09-20T17:29:52.466437+00:00","runtime_build_id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","curriculum_release_id":"80bbe575-ad49-4a7f-881a-e55726b1eaeb","learning_model_configuration_id":"bf84b5bb-88a4-4f55-986f-0c06ce5b0b3f"}]$bindings$::jsonb);
create temp table practice_preserved(schema_name text,table_name text,digest jsonb);
create temp table practice_function_before as
 select proowner,prosecdef,proconfig,proacl,proargtypes,prorettype from pg_proc
 where oid='public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)'::regprocedure;
create function pg_temp.practice_release_digest(p_schema text,p_table text) returns jsonb language plpgsql set search_path='' as $digest$
declare val jsonb; projection text:='to_jsonb(t)'; predicate text:='true';
begin
 if p_schema='public' and p_table='runtime_builds' then predicate:='id <> ''dedd5829-51f9-5fc1-a9ca-c109218d644a''::uuid';
 elsif p_schema='public' and p_table='learning_model_runtime_bindings' then
  projection:='case when id=any(array[''0c909281-1b38-5098-8582-8698dbd4047a''::uuid,''1b462e9f-2bef-573b-b411-c865cfa43f27''::uuid,''1e484d77-1e46-5dc1-90a8-189f7e226256''::uuid,''679836b9-f7aa-51d9-94dc-6edbd7580ee0''::uuid,''6ad81ab5-c322-51e1-a457-56651e08922a''::uuid,''7ea42440-ce8e-56d8-9f31-7a9cc1352e3c''::uuid,''8cfe9fc8-7d69-542c-a67e-20be1baac34a''::uuid,''92963492-cf09-5832-8d1b-fb88afa8dadd''::uuid,''9b8b4c24-0650-5df3-94d9-78bdbae5cc45''::uuid,''9f07896a-be65-5c8f-bb2a-cf2d3d511311''::uuid,''a31c01cc-a68c-5282-a4e5-dce94aa62545''::uuid,''bdc9a463-4465-567a-93f0-0f987e961111''::uuid,''c362cdb8-56d9-571e-a56c-4589a34eee3c''::uuid,''c6696133-dd47-43b7-84a5-ae166e4846d5''::uuid]) then to_jsonb(t)-''runtime_build_id''-''updated_at'' else to_jsonb(t) end';
 elsif p_schema='private' and p_table='client_failure_builds' then predicate:='build_id <> ''25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c'''; end if;
 execute format('select jsonb_build_object(''count'',count(*),''md5'',md5(coalesce(string_agg(row_value::text,''|'' order by row_value::text),''''))) from (select %s as row_value from %I.%I t where %s) d',projection,p_schema,p_table,predicate) into val;
 return val;
end $digest$;
do $guard$ declare n integer; row record; begin
 if (select md5(prosrc) from pg_proc where oid='public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)'::regprocedure) is distinct from 'a1aa8d28261844894821b022e3f6b28d' then raise exception 'reviewed_launcher_drift'; end if;
 if (select jsonb_agg(to_jsonb(b) order by b.id) from public.learning_model_runtime_bindings b where b.status='active')
  is distinct from (select jsonb_agg(to_jsonb(b) order by b.id) from practice_expected_binding b) then raise exception 'reviewed_binding_inventory_drift'; end if;
 if (select count(*) from public.learning_sessions)<>37 or (select count(*) from public.attempts)<>332 then raise exception 'activity_changed_since_release_preflight'; end if;
 if exists(select 1 from public.runtime_builds where id='dedd5829-51f9-5fc1-a9ca-c109218d644a' or build_key='shared-practice-skill-order-v1-20261201') then raise exception 'runtime_already_registered'; end if;
 if exists(select 1 from private.client_failure_builds where build_id='25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c') then raise exception 'browser_already_registered'; end if;
 for row in select * from jsonb_to_recordset($parents$[{"id":"260d1f11-f725-4b7f-b078-d660a11f62be","buildKey":"runtime-2026-10-15-assessment-v2-9f07896a-be65-5c8f-bb2a-cf2d3d511311","fingerprint":"480716c5fd8f811c863d8093b6deabf0","sourceCommit":"cced20d97879d9a616aaf42981e4637c365f614f"},{"id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","buildKey":"runtime-2026-10-15-assessment-v2-c6696133-dd47-43b7-84a5-ae166e4846d5","fingerprint":"1c2bb13e5c35c9038e011273537bfe33","sourceCommit":"cced20d97879d9a616aaf42981e4637c365f614f"},{"id":"52ab64f0-2800-5fa3-95ae-7e70ed95bcc1","buildKey":"algebra7-u01-exact-number-v5-20261129","fingerprint":"d1d5aa689f0c36ff71d834200445db99","sourceCommit":"a9b9c0a1acefaa87fb4cc7e0ec80708903671a12"},{"id":"89fa788a-0fe6-5452-8a9d-181d7f4cac69","buildKey":"english7-u02-v3-v4-20261024","fingerprint":"b00a7dcb4ddfc7c6e268572a4cb20499","sourceCommit":"2e623314b9a78e78b7402bff7409a627ef173db9"},{"id":"ae2126d8-7b45-455b-a09b-80dcea0f5586","buildKey":"assessed-audio-progress-20261023-1e484d77-1e46-5dc1-90a8-189f7e226256","fingerprint":"06033f6d18aac921dbb40367f3112c06","sourceCommit":"af1bcf12f2156a7c5e30716e38714da8d9d8558e"},{"id":"e1b9a20f-d19b-53f6-bc4a-3aedd3e411cd","buildKey":"english7-u03-v3-v4-20261026","fingerprint":"1d541693d5627917ef8fb45b083e6cf3","sourceCommit":"69dc34776565537a4c05f0db59e877cde83e3ee3"}]$parents$::jsonb) as p(id uuid,fingerprint text) loop
  if not exists(select 1 from public.runtime_builds where id=row.id and snapshot_fingerprint=row.fingerprint) then raise exception 'parent_runtime_drift'; end if;
 end loop;
 select count(*) into n from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname in ('public','private') and c.relkind='r';
 if n<>152 then raise exception 'application_table_inventory_drift'; end if;
 for row in select s.nspname,c.relname from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname in ('public','private','auth','storage') and c.relkind='r' order by s.nspname,c.relname loop
  insert into practice_preserved values(row.nspname,row.relname,pg_temp.practice_release_digest(row.nspname,row.relname));
 end loop;
end $guard$;
-- Prospective subject-neutral Practice skill-start selection only.
-- CLI-generated in an isolated scratch workspace; no historic migration edits.
-- Preserve grading/readiness, immutable policies/scopes, existing sessions and locks.
-- No prerequisite routing, new admission gate, content or account changes.

create or replace function public.service_launch_governed_learning(p_student_id uuid,p_auth_session_id uuid,p_enrollment_id uuid,p_blueprint_id uuid,
 p_target_skill_id uuid default null,p_recommendation_instance_id uuid default null,p_read_only boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bp public.assessment_blueprints%rowtype; b public.assessment_policy_bindings%rowtype; policy jsonb; code text; selected_form_id uuid;
 picked uuid[]; details jsonb; result jsonb; target uuid; binding_id uuid; entry record; n integer; state public.chapter_mastery_states%rowtype; ready jsonb; form_selection jsonb; created_session public.learning_sessions%rowtype;
begin
 select * into bp from public.assessment_blueprints where id=p_blueprint_id;
 if not found then raise exception 'learning_context_unavailable'; end if;
 -- Every governed launch takes the learner lock before any pool lock, keeping
 -- old dynamic and opt-in blueprints in the same deadlock-free lock order.
 perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 if not p_read_only and bp.configuration_snapshot ? 'masteryFormSelection' then
   perform private.advance_mastery_form_fence('learner',p_student_id);
 end if;
 perform private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id);
 if not p_read_only then
   result:=public.service_resume_governed_learning(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,bp.purpose);
   if result->>'resumed'='true' then
     if p_recommendation_instance_id is not null then perform public.service_record_governed_recommendation_event(p_student_id,p_auth_session_id,p_recommendation_instance_id,'action_started','start_learning_session',(result#>>'{session,id}')::uuid); end if;
     return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,result);
   end if;
 end if;
 policy:=private.validate_assessment_policy_v1(bp.id);
 form_selection:=private.validate_mastery_form_selection(bp.id,policy);
 perform private.validate_governed_learning_model((policy->>'learningModelConfigurationId')::uuid);
 select unit_code_snapshot into strict code from public.curriculum_release_units where curriculum_release_id=bp.curriculum_release_id and unit_id=bp.unit_id;
 select * into state from public.chapter_mastery_states where student_id=p_student_id and curriculum_release_id=bp.curriculum_release_id and unit_code=code;
 select coalesce(jsonb_agg(jsonb_build_object('skillId',i.skill_id,'requiredForReadiness',case when policy->>'schemaVersion' in ('haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5') then coalesce(policy->'readinessSkillIds' ? i.skill_id::text,false) else true end,'ready',private.governed_skill_ready(p_student_id,bp.curriculum_release_id,i.skill_id,(policy->>'learningModelConfigurationId')::uuid)) order by i.skill_id),'[]') into ready
 from (select distinct skill_id from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=bp.id) i;
 if p_read_only then return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,jsonb_build_object('unitCode',code,'unitId',bp.unit_id,'curriculumReleaseId',bp.curriculum_release_id,'assessmentPolicy',policy,'readiness',ready,
 'baselineSessionId',private.scoped_chapter_baseline(p_student_id,bp.curriculum_release_id,bp.unit_id),'lifecycle',to_jsonb(state),'readOnly',true)); end if;
 binding_id:=public.service_bind_assessment_policy(bp.id);
 select * into strict b from public.assessment_policy_bindings where id=binding_id;
 -- Resume/completed baseline paths execute before selection, retaining bindings.
 result:=public.service_start_governed_session_atomic(p_student_id,p_auth_session_id,p_enrollment_id,b.id,null,p_target_skill_id,null);
 if p_recommendation_instance_id is not null and result#>>'{session,assessment_policy_binding_id}' is not null then perform public.service_record_governed_recommendation_event(p_student_id,p_auth_session_id,p_recommendation_instance_id,'action_started','start_learning_session',(result#>>'{session,id}')::uuid); end if;
 return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,result);
exception when raise_exception then
 if sqlerrm<>'governed_session_items_invalid' then raise; end if;
 -- This handler is only the launcher's selection phase. The failed nested call
 -- was a subtransaction, so it has not committed a partial header or lifecycle.
 -- Reacquire: PostgreSQL released locks obtained by the failed subtransaction.
 perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||p_student_id::text,0));
 if bp.configuration_snapshot ? 'masteryFormSelection' then
   perform private.advance_mastery_form_fence('learner',p_student_id);
 end if;
 perform private.lock_student_learning_context(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id);
 binding_id:=public.service_bind_assessment_policy(bp.id);
 select * into strict b from public.assessment_policy_bindings where id=binding_id;
 picked:='{}'::uuid[];
 if bp.purpose='diagnostic' then
   select f.id into selected_form_id from public.assessment_forms f where f.pool_id=bp.assessment_pool_id and f.status='active'
   and not exists(select 1 from public.assessment_form_items fi where fi.form_id=f.id and private.source_family_seen(p_student_id,private.item_source_family(fi.item_id)))
   order by md5(p_student_id::text||':'||b.subject_program_id::text||':'||b.unit_id::text||':'||f.id::text),f.id limit 1;
   if selected_form_id is null then raise exception 'source_family_forms_exhausted'; end if;
   select array_agg(fi.item_id order by md5(p_student_id::text||':'||fi.item_id::text),fi.item_id) into picked from public.assessment_form_items fi where fi.form_id=selected_form_id;
 elsif bp.purpose='mastery_check' then
   form_selection:=private.validate_mastery_form_selection(bp.id,b.policy_snapshot);
   if form_selection is not null then
     -- No mixing or reserve substitution. An exposed constituent rejects the whole form.
     select (f.value->>'formId')::uuid into selected_form_id
     from jsonb_array_elements(form_selection->'forms') with ordinality f(value,ord)
     where not exists(select 1 from jsonb_array_elements(f.value->'items') i
       where private.mastery_form_item_seen(p_student_id,(i->>'itemId')::uuid))
     order by f.ord limit 1;
     if selected_form_id is null then raise exception 'governed_mastery_forms_exhausted'; end if;
     select array_agg(fi.item_id order by md5(p_student_id::text||':'||selected_form_id::text||':'||fi.item_id::text),fi.item_id)
       into picked from public.assessment_form_items fi where fi.form_id=selected_form_id;
   else
   for entry in select * from jsonb_each_text(b.policy_snapshot->'questionCountBySkill') loop
     picked:=picked||array(select i.id from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id
       where bi.assessment_blueprint_id=bp.id and i.skill_id=entry.key::uuid
       order by exists(select 1 from public.learning_session_items old join public.learning_sessions ls on ls.id=old.session_id
          where ls.student_id=p_student_id and ls.curriculum_release_id=b.curriculum_release_id and ls.governed_unit_id=b.unit_id and ls.mode='mastery_check' and ls.status='completed' and old.item_id=i.id),
       (select count(*) from public.student_item_exposure_events e where e.student_id=p_student_id and e.curriculum_release_id=b.curriculum_release_id and e.item_id=i.id),
       (select max(served_at) from public.student_item_exposure_events e where e.student_id=p_student_id and e.curriculum_release_id=b.curriculum_release_id and e.item_id=i.id) nulls first,i.code,i.id
       limit entry.value::integer);
   end loop;
   end if;
 elsif bp.purpose='practice' then
   if p_target_skill_id is not null and not (b.skill_scope_snapshot ? p_target_skill_id::text) then raise exception 'assessment_policy_skill_scope_invalid'; end if;
   target:=p_target_skill_id;
   if target is null then
     -- Preserve the immutable UUID-sorted scope/fingerprint. Curriculum order
     -- determines only a NEW automatic target; manual choices remain explicit.
     if b.skill_scope_snapshot is null or jsonb_array_length(b.skill_scope_snapshot)=0
       or exists(select 1 from jsonb_array_elements_text(b.skill_scope_snapshot) skill(value)
         left join public.curriculum_release_skills rs
           on rs.curriculum_release_id=b.curriculum_release_id and rs.skill_id=skill.value::uuid
         where rs.skill_id is null or rs.sequence_order_snapshot is null)
     then raise exception 'assessment_policy_skill_scope_invalid'; end if;
     select rs.skill_id into target
       from public.curriculum_release_skills rs
       where rs.curriculum_release_id=b.curriculum_release_id
         and b.skill_scope_snapshot ? rs.skill_id::text
         and not private.governed_skill_ready(p_student_id,b.curriculum_release_id,rs.skill_id,b.learning_model_configuration_id)
       order by rs.sequence_order_snapshot,rs.skill_id limit 1;
   end if;
   if target is null then
     -- This describes the selected Practice scope, never Mastery admission.
     return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,
       jsonb_build_object('practiceSelectionComplete',true,'selectionPolicyVersion','haiedu-practice-skill-order-v1','unitId',b.unit_id));
   end if;
   -- Assignments are re-selected adaptively on first delivery, then immutable.
   for n in 1..(b.policy_snapshot->>'plannedQuestionCount')::integer loop
     picked:=picked||array(select i.id from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id
     where bi.assessment_blueprint_id=bp.id and i.skill_id=target order by i.code,i.id offset ((n-1) % (select count(*) from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=bp.id and i.skill_id=target)) limit 1);
   end loop;
 elsif bp.purpose='chapter_review' then
   details:=private.prepare_governed_lifecycle(p_student_id,b.id);
   -- All unused chapter questions precede exact repeats, including across skills.
   -- Within each group preserve weak/failed-skill weight, spacing and diversity.
   with candidates as (
     select i.id,i.skill_id,
       exists(select 1 from public.chapter_review_item_exposures e where e.review_cycle_id=(details->>'reviewCycleId')::uuid and e.item_id=i.id) seen,
       exists(select 1 from public.learning_sessions previous where previous.student_id=p_student_id and previous.curriculum_release_id=b.curriculum_release_id and previous.governed_unit_id=b.unit_id
         and previous.mode='mastery_check' and previous.status='completed' and previous.id=(select last.id from public.learning_sessions last where last.student_id=p_student_id and last.curriculum_release_id=b.curriculum_release_id and last.governed_unit_id=b.unit_id and last.mode='mastery_check' and last.status='completed' order by completed_at desc,id desc limit 1)
         and previous.metadata->'failedSkillIds' ? i.skill_id::text) failed,
       coalesce((select count(*) filter(where recent.correct and not recent.hint_used)::numeric/nullif(count(*) filter(where not recent.hint_used),0) from
         (select a.correct,a.hint_used from public.attempts a join public.chapter_review_sessions cr on cr.learning_session_id=a.learning_session_id
         where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and a.skill_id=i.skill_id order by a.created_at desc,a.id desc limit (select (configuration#>>'{recentRecovery,recentWindow}')::integer from public.learning_model_configurations where id=b.learning_model_configuration_id)) recent),-1) skill_rank,
       (select count(*) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_id=i.id) exposures,
       (select count(*) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_template_id=i.item_template_id) template_exposures,
       (select count(*) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_family_id=t.item_family_id) family_exposures,
       (select max(selected_at) from public.chapter_review_item_exposures e join public.chapter_review_sessions cr on cr.id=e.chapter_review_session_id where cr.chapter_mastery_state_id=(details->>'stateId')::uuid and e.item_id=i.id) last_seen
     from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id join public.item_templates t on t.id=i.item_template_id where bi.assessment_blueprint_id=bp.id
   ), ranked as (select *,row_number() over(partition by skill_id order by seen,last_seen nulls first,template_exposures,family_exposures,exposures,id) skill_position from candidates),
   chosen as (select * from ranked order by seen,(skill_position=1) desc,failed desc,skill_rank,last_seen nulls first,template_exposures,family_exposures,exposures,id limit (b.policy_snapshot->>'plannedQuestionCount')::integer)
   select array_agg(id order by md5((details->>'stateId')||':'||(details->>'reviewCycleNumber')||':'||(details->>'reviewSessionNumber')||':'||id::text),id) into picked from chosen;
   if exists(select 1 from public.assessment_blueprint_items bi join public.items i on i.id=bi.item_id where bi.assessment_blueprint_id=bp.id and i.stimulus->>'kind'='task_set') then
     -- Prefer the normal review candidates, then consider the complete bank.
     -- Pack whole blocks only; an impossible budget fails before a session exists.
     select private.pack_task_set_items(picked||array(select bi.item_id from public.assessment_blueprint_items bi where bi.assessment_blueprint_id=bp.id and not (bi.item_id=any(picked)) order by bi.item_id),(b.policy_snapshot->>'plannedQuestionCount')::integer) into picked;
   end if;
 end if;
 result:=public.service_start_governed_session_atomic(p_student_id,p_auth_session_id,p_enrollment_id,b.id,selected_form_id,target,picked);
 if bp.purpose='practice' and result->>'resumed'='false' and result#>>'{session,id}' is not null then
   -- Append provenance only to the header just created in this transaction.
   -- Resume returns the original binding, target, pending items and metadata.
   update public.learning_sessions
     set metadata=metadata||jsonb_build_object('practiceSkillSelection',jsonb_build_object(
       'selectionPolicyVersion','haiedu-practice-skill-order-v1',
       'source',case when p_target_skill_id is null then 'automatic' else 'explicit' end,
       'targetSkillId',target))
     where id=(result#>>'{session,id}')::uuid and student_id=p_student_id
       and assessment_policy_binding_id=b.id and target_skill_id=target
     returning * into created_session;
   if not found then raise exception 'learning_context_unavailable'; end if;
   result:=jsonb_set(result,'{session}',private.learner_governed_session(to_jsonb(created_session)));
 end if;
 if p_recommendation_instance_id is not null and result#>>'{session,assessment_policy_binding_id}' is not null then perform public.service_record_governed_recommendation_event(p_student_id,p_auth_session_id,p_recommendation_instance_id,'action_started','start_learning_session',(result#>>'{session,id}')::uuid); end if;
 return private.authorized_governed_result(p_student_id,p_auth_session_id,p_enrollment_id,bp.curriculum_release_id,bp.unit_id,result);
end;
$$;

insert into public.runtime_builds(id,build_key,source_commit,implementation_manifest,notes)
 values('dedd5829-51f9-5fc1-a9ca-c109218d644a','shared-practice-skill-order-v1-20261201','d9bd7e3518346266e36dbb4ee6644705f49a7dc6',$manifest${"schemaVersion":"haiedu-shared-practice-selection-runtime-v1","scope":"Shared new-session Practice skill selection and neutral terminal response; other runtime capabilities inherited unchanged from listed parents. Not full deployed-source equivalence for unrelated services.","implementationCommit":"d9bd7e3518346266e36dbb4ee6644705f49a7dc6","selectionPolicyVersion":"haiedu-practice-skill-order-v1","functions":{"start-learning-session":37},"verifyJwt":true,"sourceFiles":{"supabase/functions/start-learning-session/index.ts":"4082fc237651e9a2cb2e210463c28760a248d103d38eb552c578882e48b160b5","supabase/functions/_shared/rate-budget.mjs":"d194bbb4a00b03a151dd7c019d9769af83f5e272684f213d87027d7d124a3b8e","supabase/functions/_shared/governed-learning-runtime.mjs":"c3df4ad6c7df6142b1b7772b662a66cc5ce51f70cccbd95c82aa76fd0ca09216","supabase/functions/_shared/student-learning-context.mjs":"b509c63114250a3f0ab059a9cb172b7efd304204c905a9d645663dfd336d4576","supabase/functions/_shared/assessment-policy.mjs":"d3f6b18280617811dfa8a2d5810d2b3a7c305dbdb90ec5ee81356b3f11a193d7","supabase/functions/_shared/assessed-audio-policy.mjs":"e01d001459359f8b0d6440104b9ef4d5c7d529158adeb79fe550656a1e251472","supabase/functions/_shared/practice-diagnostic-gate.ts":"e031c1193433ce694a5b41ff6134b9a4d678313610b6fb0950379743406c5929","supabase/functions/_shared/initial-diagnostic.ts":"d0c82d221e6bfd32fe1de126f71a7baa127de91fe2c3ebdfe86ba82a79a7bd07","supabase/functions/_shared/auth.ts":"5595e91bfac44077715a4401b1243b68e221930ac09ca0e2cd08009d42e62dd0","supabase/functions/_shared/course-access.ts":"11b120dd7be983314dc9e8c72ee11119024c39f0b2fae55345034b1865c3d3cc","supabase/functions/_shared/recommendation-telemetry.ts":"13afe6f8d836e4a016796dbbe8be7e04fbec6e55109687d4792d0e1f3564124e","supabase/functions/_shared/curriculum-release.ts":"0872d80e13ee45b367fd188bf648bc28bfde74198764df39fed6dc2cc85aa031","supabase/functions/_shared/assessment-integrity.ts":"8aac4251c800aee4bf060f5ee5e93a230074e2765ef8165e72a165ca921de1b6","supabase/updates/sql/20261201180239_practice_skill_selection.sql":"a8c772aa29868dfd4d8c7241e415abbd20bb48ffb913581cc0c7e51a53605db0"},"launcherBodyMd5":"f8c39d90cda6bd7fa6b4d8dea8db4839","browserBuildId":"25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c","parentRuntimeReferences":[{"id":"260d1f11-f725-4b7f-b078-d660a11f62be","buildKey":"runtime-2026-10-15-assessment-v2-9f07896a-be65-5c8f-bb2a-cf2d3d511311","fingerprint":"480716c5fd8f811c863d8093b6deabf0","sourceCommit":"cced20d97879d9a616aaf42981e4637c365f614f"},{"id":"269cb4ff-ad87-48fc-8c05-563b803d1d2b","buildKey":"runtime-2026-10-15-assessment-v2-c6696133-dd47-43b7-84a5-ae166e4846d5","fingerprint":"1c2bb13e5c35c9038e011273537bfe33","sourceCommit":"cced20d97879d9a616aaf42981e4637c365f614f"},{"id":"52ab64f0-2800-5fa3-95ae-7e70ed95bcc1","buildKey":"algebra7-u01-exact-number-v5-20261129","fingerprint":"d1d5aa689f0c36ff71d834200445db99","sourceCommit":"a9b9c0a1acefaa87fb4cc7e0ec80708903671a12"},{"id":"89fa788a-0fe6-5452-8a9d-181d7f4cac69","buildKey":"english7-u02-v3-v4-20261024","fingerprint":"b00a7dcb4ddfc7c6e268572a4cb20499","sourceCommit":"2e623314b9a78e78b7402bff7409a627ef173db9"},{"id":"ae2126d8-7b45-455b-a09b-80dcea0f5586","buildKey":"assessed-audio-progress-20261023-1e484d77-1e46-5dc1-90a8-189f7e226256","fingerprint":"06033f6d18aac921dbb40367f3112c06","sourceCommit":"af1bcf12f2156a7c5e30716e38714da8d9d8558e"},{"id":"e1b9a20f-d19b-53f6-bc4a-3aedd3e411cd","buildKey":"english7-u03-v3-v4-20261026","fingerprint":"1d541693d5627917ef8fb45b083e6cf3","sourceCommit":"69dc34776565537a4c05f0db59e877cde83e3ee3"}],"modelAndGradingChanged":false,"readinessChanged":false,"oldSessionsRewritten":false,"newContentActivated":false,"qualification":{"sourceCommit":"d9bd7e3518346266e36dbb4ee6644705f49a7dc6","codeTests":1972,"nativeCases":166,"actualLocalBackendDriverExit":0,"productionBrowserQa":"not run (paused by owner)"}}$manifest$::jsonb,
 'Owner-approved shared Practice start selection. Existing scoring/readiness,model IDs,release scopes and old sessions retained. New-runtime estimates retain separate evidence contracts. Production browser QA paused by owner.');
update public.learning_model_runtime_bindings b set runtime_build_id='dedd5829-51f9-5fc1-a9ca-c109218d644a',updated_at=transaction_timestamp()
 from practice_expected_binding e where b.id=e.id and b.runtime_build_id=e.runtime_build_id;
insert into private.client_failure_builds(build_id,expires_at) values('25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c',clock_timestamp()+interval '30 days');
do $verify$ declare row record; begin
 if (select md5(prosrc) from pg_proc where oid='public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)'::regprocedure) is distinct from 'f8c39d90cda6bd7fa6b4d8dea8db4839' then raise exception 'candidate_launcher_mismatch'; end if;
 if (select to_jsonb(v) from (select proowner,prosecdef,proconfig,proacl,proargtypes,prorettype from pg_proc where oid='public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)'::regprocedure) v)
  is distinct from (select to_jsonb(v) from practice_function_before v) then raise exception 'launcher_security_or_signature_changed'; end if;
 if (select count(*) from public.learning_model_runtime_bindings where id=any(array['0c909281-1b38-5098-8582-8698dbd4047a'::uuid,'1b462e9f-2bef-573b-b411-c865cfa43f27'::uuid,'1e484d77-1e46-5dc1-90a8-189f7e226256'::uuid,'679836b9-f7aa-51d9-94dc-6edbd7580ee0'::uuid,'6ad81ab5-c322-51e1-a457-56651e08922a'::uuid,'7ea42440-ce8e-56d8-9f31-7a9cc1352e3c'::uuid,'8cfe9fc8-7d69-542c-a67e-20be1baac34a'::uuid,'92963492-cf09-5832-8d1b-fb88afa8dadd'::uuid,'9b8b4c24-0650-5df3-94d9-78bdbae5cc45'::uuid,'9f07896a-be65-5c8f-bb2a-cf2d3d511311'::uuid,'a31c01cc-a68c-5282-a4e5-dce94aa62545'::uuid,'bdc9a463-4465-567a-93f0-0f987e961111'::uuid,'c362cdb8-56d9-571e-a56c-4589a34eee3c'::uuid,'c6696133-dd47-43b7-84a5-ae166e4846d5'::uuid]) and runtime_build_id='dedd5829-51f9-5fc1-a9ca-c109218d644a' and updated_at=transaction_timestamp())<>14 then raise exception 'binding_update_count_mismatch'; end if;
 if (select count(*) from public.learning_model_runtime_bindings where runtime_build_id='dedd5829-51f9-5fc1-a9ca-c109218d644a')<>14 then raise exception 'unexpected_new_runtime_consumer'; end if;
 for row in select * from practice_preserved loop
  if pg_temp.practice_release_digest(row.schema_name,row.table_name) is distinct from row.digest then raise exception 'unapproved_row_change:%.%',row.schema_name,row.table_name; end if;
 end loop;
end $verify$;
commit;
select jsonb_build_object('committed',true,'implementationCommit','d9bd7e3518346266e36dbb4ee6644705f49a7dc6','runtimeId','dedd5829-51f9-5fc1-a9ca-c109218d644a','updatedBindings',14,'launcherBodyMd5',
 (select md5(prosrc) from pg_proc where oid='public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)'::regprocedure),
 'browserBuild','25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c','registration',(select jsonb_build_object('registeredAt',expires_at-interval '30 days','expiresAt',expires_at) from private.client_failure_builds where build_id='25e7306bf9d71afea2307d2e7a50a614748887c3fc148639bd468af11ac7690c'),
 'preservedTables',(select count(*) from practice_preserved),'existingApplicationTables',152,'sessions',(select count(*) from public.learning_sessions),'answers',(select count(*) from public.attempts)) as release_receipt;
