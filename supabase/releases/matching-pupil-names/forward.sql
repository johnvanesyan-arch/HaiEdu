-- Apply once, separately, with John's approval, after staff-changes-2. Needs no Edge Function deploy.
-- Teachers see a short code after a pupil's name only when two pupils of one class have the same name.
-- Changes no user data.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'matching_names_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'matching_names_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

-- The name a teacher sees. A short code follows it only when another pupil of the same class,
-- current or former, has the same name. The code is a reading aid: never use it to find or authorize anyone.
CREATE FUNCTION private.classroom_pupil_name(p_class uuid, p_student uuid)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $function$
 with me as (
  select p.id,coalesce(nullif(btrim(p.display_name),''),'Աշակերտ') name,
   upper(encode(sha256(convert_to('classroom-name-v1/'||p.id,'UTF8')),'hex')) code
  from public.profiles p where p.id=p_student
 ), others as (
  select upper(encode(sha256(convert_to('classroom-name-v1/'||p.id,'UTF8')),'hex')) code
  from me join public.institutional_class_enrollments e on e.class_id=p_class and e.student_id<>me.id
  join public.profiles p on p.id=e.student_id
  where lower(regexp_replace(coalesce(nullif(btrim(p.display_name),''),'Աշակերտ'),'\s+',' ','g'))
   =lower(regexp_replace(me.name,'\s+',' ','g'))
 )
 select case when not exists(select 1 from others) then me.name
  else me.name||' · № '||left(me.code,case when exists(select 1 from others o where left(o.code,4)=left(me.code,4)) then 12 else 4 end) end
 from me;
$function$;
REVOKE ALL ON FUNCTION private.classroom_pupil_name(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.classroom_pupil_name(uuid,uuid) TO service_role;

DO $names$
DECLARE pin record; edit record; source text;
BEGIN
 CREATE TEMP TABLE matching_names_pins ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.resource_assignment_roster(uuid,jsonb)',
   'b25253a3b8b5af28c3e25fd898c1291686544d40bb2ab2c56f831179d9149e1c',
   '4aff081efa31607be5f05304ab6598b108c3bd2e451be2c38d352beeffba7f61'),
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)',
   'e754cb2b41e46ee3232bda44479d600a6c6c986950384c4eb74f6ecac8b3c97a',
   'c9453f4b16429d4039e7eb6f92a60d8b779db0370fc1b0c231bd1be8bf835600'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)',
   'a1df0d6812239d47f1148b9d83d87b65cf0cb585c225eccce9b962f5b981e38c',
   '8afaf49c1c7af34f7c76c7be3ff00a659a3d2e442e36908e81c819c96daa68d9'),
  ('private.service_written_work(uuid,uuid,text,jsonb,jsonb)',
   '7997e2e1b53c1fdebee7f9647b79c2d718c41298351c2d6616e5e534962713e8',
   'e7ad35aab0416b6c9bfed62a5613ef000e938021cba8f1fff52b3560f097e4c1'),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)',
   '05398cc2e7cc69d64e6c2e8ecd421d0153789dad7953c7b72b1f0159d7500b2f',
   'acf2dd4d073f671b3105aa993dede649fb324f51c5f50a13444ba3eff5499336'),
  ('private.teacher_task_delivery_public(public.teacher_task_deliveries)',
   'c30d1b12e9017dfd867f3b5e4754f8624d4f3aad6d8614604b5f85cb900af16d',
   '318352b2b17442fcf424987bc58b6e03d07913e41c196dcb99d892219f334f9c'),
  ('private.service_teacher_workspace(uuid,uuid,uuid,jsonb,uuid,jsonb)',
   '154801b7d8fc7905805b738c34a16e797d93604d72de221451798db7029b6adb',
   '18f87d813d184ebea8b44a56a73b29b2277c58a7a48a3c936449fcd6ca57f03c'),
  ('private.teacher_assignment_activity(uuid,uuid)',
   'dae7a841b0c8ec7cf7eb2ab72f4624866592f8b18e27e297e0210adebb574880',
   '4510bf08cc8c0de566e82ef22284aaacbe9c83767e5049dafef1c2935685dea0'),
  ('public.service_teacher_dashboard_rows(uuid,uuid,uuid,uuid)',
   '392f62ad47a852c42c3501f91c8cbbd5754aa96f95ecc3c9b16f862262a6bd56',
   'e316cf6bbe5ed3ad62a07f68e24fe6b96d0db08837e75c6b05799074f6722412')
 ) AS v(signature,before_hash,after_hash);
 FOR pin IN SELECT * FROM pg_temp.matching_names_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.before_hash THEN RAISE EXCEPTION 'matching_names_source_drift: %',pin.signature; END IF;
 END LOOP;
 -- Only the projected name changes. Arguments, rights, locks and checks stay as they are.
 FOR edit IN SELECT * FROM (VALUES
  ('private.resource_assignment_roster(uuid,jsonb)',1,
   $t$coalesce(nullif(btrim(r.display_name),''),'Աշակերտ')$t$,
   $t$private.classroom_pupil_name((p_ctx->>'classId')::uuid,r.student_id)$t$),
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)',1,
   $t$coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$t$,
   $t$private.classroom_pupil_name((ctx->>'classId')::uuid,rp.student_id)$t$),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)',1,
   $t$coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$t$,
   $t$private.classroom_pupil_name((ctx->>'classId')::uuid,rp.student_id)$t$),
  ('private.service_written_work(uuid,uuid,text,jsonb,jsonb)',1,
   $t$'studentName',coalesce(p.display_name,'Աշակերտ')$t$,
   $t$'studentName',private.classroom_pupil_name(w.class_id,w.student_id)$t$),
  ('private.service_written_work(uuid,uuid,text,jsonb,jsonb)',1,
   $t$'studentName',(select coalesce(display_name,'Աշակերտ') from public.profiles where id=w.student_id)$t$,
   $t$'studentName',private.classroom_pupil_name((ctx->>'classId')::uuid,w.student_id)$t$),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)',1,
   $t$v.definition->>'title','studentName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$t$,
   $t$v.definition->>'title','studentName',private.classroom_pupil_name((ctx->>'classId')::uuid,s.student_id)$t$),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)',1,
   $t$'submittedAt',s.submitted_at,'studentName',(select coalesce(nullif(btrim(display_name),''),'Աշակերտ') from public.profiles where id=s.student_id)$t$,
   $t$'submittedAt',s.submitted_at,'studentName',private.classroom_pupil_name((ctx->>'classId')::uuid,s.student_id)$t$),
  ('private.teacher_task_delivery_public(public.teacher_task_deliveries)',1,
   $t$coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$t$,
   $t$private.classroom_pupil_name((select t.class_id from public.teacher_assignments t where t.id=a.teacher_assignment_id),rp.student_id)$t$),
  ('private.service_teacher_workspace(uuid,uuid,uuid,jsonb,uuid,jsonb)',1,
   $t$coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$t$,
   $t$private.classroom_pupil_name(a.class_id,w.student_id)$t$),
  ('private.teacher_assignment_activity(uuid,uuid)',2,
   $t$coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')$t$,
   $t$private.classroom_pupil_name(a.class_id,w.student_id)$t$),
  ('public.service_teacher_dashboard_rows(uuid,uuid,uuid,uuid)',1,
   $t$(select id,display_name,account_status,role from public.profiles where id in(select student_id from enrollments) and role='student')$t$,
   $t$(select id,coalesce((select max(n.label) from (select private.classroom_pupil_name(e.class_id,e.student_id) label from enrollments e where e.student_id=s.id) n where n.label like '% · № %'),s.display_name) display_name,account_status,role from public.profiles s where id in(select student_id from enrollments) and role='student')$t$)
 ) AS v(signature,places,old_text,new_text) LOOP
  source:=pg_get_functiondef(to_regprocedure(edit.signature));
  IF length(source)-length(replace(source,edit.old_text,''))<>edit.places*length(edit.old_text)
  THEN RAISE EXCEPTION 'matching_names_place_changed: %',edit.signature; END IF;
  EXECUTE replace(source,edit.old_text,edit.new_text);
 END LOOP;
 FOR pin IN SELECT * FROM pg_temp.matching_names_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.after_hash THEN RAISE EXCEPTION 'matching_names_result_changed: %',pin.signature; END IF;
  -- The curriculum-change guard records the exact body of some of these functions.
  UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=pin.after_hash
   WHERE function_oid=to_regprocedure(pin.signature) AND guarded_sha256=pin.before_hash;
 END LOOP;
 IF EXISTS(SELECT 1 FROM private.curriculum_transition_entry_bindings b
   JOIN pg_temp.matching_names_pins p ON to_regprocedure(p.signature)=b.function_oid WHERE b.guarded_sha256<>p.after_hash)
 THEN RAISE EXCEPTION 'matching_names_binding_drift'; END IF;
END;
$names$;

COMMIT;
