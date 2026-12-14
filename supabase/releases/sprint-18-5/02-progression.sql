-- Local candidate only. Install after 01 in a disposable database.
-- Every public entry is service-only. Actor and session come from verified claims.
begin;

alter table private.progression_plans
  add column preserve_unfinished boolean not null default false;
alter table private.progression_batches
  add column requested_size integer check (requested_size between 1 and 250);

create function private.lock_progression_185(p_actor uuid,p_session uuid,p_school uuid)
returns private.school_year_context language plpgsql set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  if not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'year_unavailable' using errcode='42501';
  end if;
  -- Same school-scoped lock as existing year management. Never lock all schools.
  perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
  select * into ctx from private.school_year_context where school_id=p_school and enabled for update;
  if not found then raise exception 'year_unavailable' using errcode='42501'; end if;
  perform 1 from public.institutional_memberships m where m.school_id=p_school and m.person_id=p_actor
    and m.role='school_admin' and m.status='active' and m.valid_from<=clock_timestamp()
    and (m.valid_to is null or m.valid_to>clock_timestamp()) for share;
  if not found then raise exception 'year_unavailable' using errcode='42501'; end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  return ctx;
end $$;

-- Commit the preview to the complete placement roster, both years, destinations,
-- continuations, membership eligibility, approved subjects and open work.
-- Never hash display names, credentials, answers or any student-authored text.
create function private.progression_hash_185(p_plan uuid) returns text
language sql stable set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  select encode(sha256(convert_to(jsonb_build_array(
    c.current_year_id,c.revision,p.school_id,p.source_year_id,p.target_year_id,
    (select jsonb_agg(jsonb_build_array(y.id,y.status,y.starts_on,y.ends_on,y.label) order by y.id)
       from public.academic_years y where y.school_id=p.school_id and
       (y.id in (p.source_year_id,p.target_year_id) or y.status='active')),
    (select jsonb_agg(jsonb_build_array(k.id,k.academic_year_id,k.grade_id,g.grade_number,k.designation) order by k.id)
       from private.school_classes k join public.grades g on g.id=k.grade_id
       where k.school_id=p.school_id and k.academic_year_id in (p.source_year_id,p.target_year_id)),
    (select jsonb_agg(jsonb_build_array(k.source_school_class_id,k.target_school_class_id) order by k.source_school_class_id)
       from private.school_class_continuations k where k.school_id=p.school_id
       and k.source_year_id=p.source_year_id and k.target_year_id=p.target_year_id),
    (select jsonb_agg(jsonb_build_array(r.id,r.student_id,r.school_class_id,r.student_membership_id,m.status,
        m.valid_from,m.valid_to,m.valid_from<=statement_timestamp() and (m.valid_to is null or m.valid_to>statement_timestamp()),
        s.role,s.account_status,d.outcome,d.target_school_class_id,d.subject_ids) order by r.id)
       from private.school_placements r join public.institutional_memberships m on m.id=r.student_membership_id
       join public.profiles s on s.id=r.student_id
       left join private.progression_decisions d on d.source_placement_id=r.id and d.plan_id=p.id
       where r.school_id=p.school_id and r.academic_year_id=p.source_year_id and r.ended_at is null),
    (select jsonb_agg(jsonb_build_array(l.id,l.student_id,l.class_id,l.mode,l.started_at) order by l.id)
       from public.learning_sessions l where l.school_id=p.school_id and l.academic_year_id=p.source_year_id
       and l.status='active')
  )::text,'UTF8')),'hex')
  from private.progression_plans p join private.school_year_context c on c.school_id=p.school_id where p.id=p_plan
$$;

create function public.service_preview_progression_185(
  p_actor uuid,p_session uuid,p_school uuid,p_target uuid,p_choices jsonb default '[]'
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context; plan uuid; revision text; n integer; ongoing integer;
begin
  ctx:=private.lock_progression_185(p_actor,p_session,p_school);
  if not exists (select 1 from public.academic_years a join public.academic_years b on b.school_id=a.school_id
      where a.id=ctx.current_year_id and a.school_id=p_school and a.status='active'
      and b.id=p_target and b.status='draft' and b.starts_on>a.ends_on)
      or exists(select 1 from public.academic_years where school_id=p_school and status='active' and id<>ctx.current_year_id)
      or exists(select 1 from private.school_placements where school_id=p_school and academic_year_id=p_target and ended_at is null)
    then raise exception 'year_setup_unavailable'; end if;
  if jsonb_typeof(p_choices) is distinct from 'array' then raise exception 'invalid_choices'; end if;
  if exists(select from jsonb_array_elements(p_choices) j where jsonb_typeof(j)<>'object'
       or not j?'placementId' or jsonb_typeof(j->'placementId')<>'string'
       or j - array['placementId','outcome','targetClassId','subjectIds'] <> '{}'::jsonb
       or (j?'outcome' and jsonb_typeof(j->'outcome')<>'string')
       or (j?'subjectIds' and jsonb_typeof(j->'subjectIds')<>'array')
       or not exists(select from private.school_placements r where r.id=(j->>'placementId')::uuid
          and r.school_id=p_school and r.academic_year_id=ctx.current_year_id and r.ended_at is null))
     or (select count(distinct (j->>'placementId')::uuid) from jsonb_array_elements(p_choices) j)<>jsonb_array_length(p_choices)
  then raise exception 'invalid_choices';end if;
  insert into private.progression_plans(school_id,source_year_id,target_year_id,source_revision,created_by)
    values (p_school,ctx.current_year_id,p_target,ctx.revision,p_actor) returning id into plan;

  -- The default proposal follows an explicit continuation only. Missing mappings
  -- remain pending. An approved placement never implies every subject.
  with choices as (
    select (j->>'placementId')::uuid placement_id, j->>'outcome' outcome, j->>'targetClassId' target_id,
      array(select s::uuid from jsonb_array_elements_text(j->'subjectIds') s order by s::uuid) subjects
    from jsonb_array_elements(p_choices) j
  ), proposal as (
    select r.*,coalesce(ch.outcome,case when k.target_school_class_id is null then 'pending' else 'promote' end) decision,
      ch.target_id,k.target_school_class_id continued,coalesce(ch.subjects,'{}') subjects
    from private.school_placements r
    left join private.school_class_continuations k on k.source_school_class_id=r.school_class_id
      and k.target_year_id=p_target and k.school_id=p_school
    left join choices ch on ch.placement_id=r.id
    where r.school_id=p_school and r.academic_year_id=ctx.current_year_id and r.ended_at is null
  )
  insert into private.progression_decisions(plan_id,school_id,source_year_id,target_year_id,source_placement_id,
    student_id,student_membership_id,outcome,target_school_class_id,subject_ids)
  select plan,p_school,ctx.current_year_id,p_target,id,student_id,student_membership_id,decision,
    coalesce(target_id::uuid,case when decision='promote' then continued end),subjects from proposal;
  get diagnostics n=row_count;
  if n=0 then raise exception 'placement_roster_empty';end if;
  if exists(select 1 from private.progression_decisions d
     join private.school_placements r on r.id=d.source_placement_id
     join private.school_classes old_class on old_class.id=r.school_class_id
     join public.grades old_grade on old_grade.id=old_class.grade_id
     join public.institutional_memberships m on m.id=d.student_membership_id
     join public.profiles a on a.id=d.student_id
     left join private.school_classes new_class on new_class.id=d.target_school_class_id
     left join public.grades new_grade on new_grade.id=new_class.grade_id
     where d.plan_id=plan and (a.role<>'student'
      or (d.outcome='promote' and new_grade.grade_number is distinct from old_grade.grade_number+1)
      or (d.outcome='repeat' and new_class.grade_id is distinct from old_class.grade_id)
      or (d.target_school_class_id is not null and (m.status<>'active' or m.valid_from>clock_timestamp()
        or m.valid_to<=clock_timestamp() or a.account_status not in ('active','suspended')))))
  then raise exception 'placement_invalid';end if;
  revision:=private.progression_hash_185(plan);
  update private.progression_plans set preview_hash=revision where id=plan;
  select count(*) into ongoing from public.learning_sessions where school_id=p_school
    and academic_year_id=ctx.current_year_id and status='active';
  insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
    values(p_school,plan,'preview',p_actor,jsonb_build_object('count',n,'unfinished',ongoing,'hash',revision));
  return jsonb_build_object('planId',plan,'revision',revision,'total',n,'unfinished',ongoing,
     'sourceYearId',ctx.current_year_id,'targetYearId',p_target,
     'outcomes',(select jsonb_object_agg(outcome,num) from (select outcome,count(*) num
       from private.progression_decisions where plan_id=plan group by outcome) counts),
     'pendingSubjects',(select count(*) from private.progression_decision_subjects where plan_id=plan));
end $$;

create function public.service_progression_page_185(
 p_actor uuid,p_session uuid,p_school uuid,p_plan uuid,p_after uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform private.lock_progression_185(p_actor,p_session,p_school);
  return coalesce((select jsonb_agg(to_jsonb(item) order by item."placementId") from (
    select d.source_placement_id "placementId",d.student_id "studentId",r.school_class_id "sourceClassId",
     d.target_school_class_id "targetClassId",d.outcome,d.subject_ids "subjectIds",d.staged_at is not null staged
    from private.progression_decisions d join private.school_placements r on r.id=d.source_placement_id
    where d.plan_id=p_plan and d.school_id=p_school and (p_after is null or d.source_placement_id>p_after)
    order by d.source_placement_id limit 100) item),'[]'::jsonb);
end $$;

create function public.service_confirm_progression_185(
 p_actor uuid,p_session uuid,p_school uuid,p_plan uuid,p_revision text,p_preserve_unfinished boolean
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare plan private.progression_plans;
begin
  perform private.lock_progression_185(p_actor,p_session,p_school);
  select * into plan from private.progression_plans where id=p_plan and school_id=p_school for update;
  if not found or plan.preview_hash is distinct from p_revision or p_revision is null or p_preserve_unfinished is null
    or plan.status='superseded' then raise exception 'preview_stale'; end if;
  if plan.status<>'draft' then
    if plan.preserve_unfinished<>p_preserve_unfinished then raise exception 'confirmation_conflict';end if;
    return jsonb_build_object('planId',p_plan,'status',plan.status);
  end if;
  if private.progression_hash_185(p_plan)<>p_revision then raise exception 'preview_stale'; end if;
  if not p_preserve_unfinished and exists(select 1 from public.learning_sessions where school_id=p_school
       and academic_year_id=plan.source_year_id and status='active')
    then raise exception 'unfinished_work_unresolved';end if;
  update private.progression_plans set confirmed_by=p_actor,confirmed_at=clock_timestamp(),status='confirmed',
    preserve_unfinished=p_preserve_unfinished where id=p_plan;
  insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
    values(p_school,p_plan,'confirm',p_actor,jsonb_build_object('preserveReadOnly',p_preserve_unfinished,'hash',p_revision));
  return jsonb_build_object('planId',p_plan,'status','confirmed');
end $$;

create function public.service_stage_progression_185(
 p_actor uuid,p_session uuid,p_school uuid,p_plan uuid,p_request uuid,p_limit integer default 100
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare plan private.progression_plans; batch private.progression_batches; chosen uuid[];
begin
  perform private.lock_progression_185(p_actor,p_session,p_school);
  select * into plan from private.progression_plans where id=p_plan and school_id=p_school for update;
  if not found or plan.status not in ('confirmed','staged','activated') or p_request is null
    or p_limit is null or p_limit not between 1 and 250 then raise exception 'batch_unavailable'; end if;
  select * into batch from private.progression_batches where plan_id=p_plan and request_id=p_request;
  if found then
    if batch.requested_size is distinct from p_limit then raise exception 'batch_replay_conflict'; end if;
    return jsonb_build_object('batchId',batch.id,'processed',batch.item_count);
  end if;
  if plan.status in ('staged','activated') then return jsonb_build_object('processed',0,'status',plan.status); end if;
  if private.progression_hash_185(p_plan) is distinct from plan.preview_hash then raise exception 'preview_stale'; end if;

  select array(select student_id from private.progression_decisions where plan_id=p_plan
    and batch_id is null order by student_id limit p_limit for update) into chosen;
  insert into private.progression_batches(plan_id,school_id,request_id,item_count,requested_size,created_by)
    values (p_plan,p_school,p_request,cardinality(chosen),p_limit,p_actor) returning * into batch;
  update private.progression_decisions set batch_id=batch.id,staged_at=clock_timestamp()
    where plan_id=p_plan and student_id=any(chosen);
  insert into private.school_placements(school_id,academic_year_id,school_class_id,student_id,
    student_membership_id,source_placement_id,plan_id,created_by)
    select p_school,plan.target_year_id,d.target_school_class_id,d.student_id,
      d.student_membership_id,d.source_placement_id,p_plan,p_actor
    from private.progression_decisions d where d.batch_id=batch.id and d.target_school_class_id is not null;
  insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id,reason)
    select p_school,plan.target_year_id,r.id,s.subject_id,
      case when a.account_status<>'active' then 'student_unavailable' else 'classroom_missing' end
    from private.progression_decisions d join private.school_placements r
      on r.plan_id=p_plan and r.source_placement_id=d.source_placement_id
    join private.progression_decision_subjects s on s.plan_id=p_plan and s.student_id=d.student_id
    join public.profiles a on a.id=d.student_id where d.batch_id=batch.id;
  insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
    select p_school,p_plan,'stage_decision',p_actor,jsonb_build_object('batchId',batch.id,
       'sourcePlacementId',d.source_placement_id,'outcome',d.outcome,'targetClassId',d.target_school_class_id,
       'sourceYearId',plan.source_year_id,'targetYearId',plan.target_year_id)
    from private.progression_decisions d where d.batch_id=batch.id;
  if not exists(select 1 from private.progression_decisions where plan_id=p_plan and batch_id is null)
    then update private.progression_plans set status='staged' where id=p_plan; end if;
  return jsonb_build_object('batchId',batch.id,'processed',batch.item_count);
end $$;

-- Abandon only unactivated proposals. Keep decisions, batches and the history of
-- withdrawn placements so the next reviewed plan can use the same target year.
create function public.service_withdraw_progression_185(
 p_actor uuid,p_session uuid,p_school uuid,p_plan uuid
) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare plan private.progression_plans;
begin
  perform private.lock_progression_185(p_actor,p_session,p_school);
  select * into plan from private.progression_plans where id=p_plan and school_id=p_school for update;
  if not found or plan.status='activated' then raise exception 'plan_unavailable';end if;
  if plan.status='superseded' then return; end if;
  update private.placement_subject_intents i set status='ended',reason=null
    from private.school_placements r where r.id=i.placement_id and r.plan_id=p_plan and i.status='pending';
  update private.school_placements set ended_at=clock_timestamp() where plan_id=p_plan and ended_at is null;
  update private.progression_plans set status='superseded' where id=p_plan;
  insert into private.progression_audit(school_id,plan_id,event,actor_id) values(p_school,p_plan,'withdraw',p_actor);
end $$;

-- A shared row lock is compatible with unrelated in-school delivery writes.
-- The exclusive school cutover waits for earlier work, then fences stale writers.
create function private.year_write_fence_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context;
begin
  if tg_op='UPDATE' and old.academic_year_id is not null and
     (old.academic_year_id,old.school_id) is distinct from (new.academic_year_id,new.school_id)
     and exists(select 1 from private.school_year_context where school_id=old.school_id and enabled)
  then raise exception 'year_identity_changed';end if;
  if new.academic_year_id is null or new.school_id is null then return new;end if;
  if tg_table_name='institutional_class_enrollments' then
    if new.status<>'active' then return new;end if;
  end if;
  if tg_table_name in ('institutional_invitations','institutional_join_codes') then
    if new.revoked_at is not null then return new;end if;
  end if;
  select * into ctx from private.school_year_context where school_id=new.school_id and enabled for share;
  if found and (ctx.current_year_id<>new.academic_year_id or not exists(
     select 1 from public.academic_years where id=new.academic_year_id and school_id=new.school_id and status='active'))
  then raise exception 'year_read_only'; end if;
  return new;
end $$;

create trigger year_session_185 before insert or update on public.learning_sessions
  for each row execute function private.year_write_fence_185();
create trigger year_invitation_185 before insert or update on public.institutional_invitations
  for each row execute function private.year_write_fence_185();
create trigger year_join_185 before insert or update on public.institutional_join_codes
  for each row execute function private.year_write_fence_185();
create trigger year_enrollment_185 before insert or update on public.institutional_class_enrollments
  for each row execute function private.year_write_fence_185();

create function public.service_activate_progression_185(
 p_actor uuid,p_session uuid,p_school uuid,p_plan uuid,p_revision text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare plan private.progression_plans; ctx private.school_year_context; activated timestamptz; ongoing integer;
begin
  ctx:=private.lock_progression_185(p_actor,p_session,p_school);
  select * into plan from private.progression_plans where id=p_plan and school_id=p_school for update;
  if not found or p_revision is null or plan.preview_hash is distinct from p_revision then raise exception 'plan_unavailable'; end if;
  if plan.status='activated' then
    return jsonb_build_object('yearId',plan.target_year_id,'revision',plan.source_revision+1,'activatedAt',plan.activated_at);
  end if;
  if plan.status<>'staged' or plan.source_year_id<>ctx.current_year_id or plan.source_revision<>ctx.revision
    then raise exception 'plan_not_ready'; end if;
  perform 1 from public.academic_years y where y.school_id=p_school
    and y.id in (plan.source_year_id,plan.target_year_id) order by y.id for update;
  perform 1 from public.institutional_memberships m join private.progression_decisions d
    on m.id=d.student_membership_id where d.plan_id=p_plan order by m.id for share of m;
  perform 1 from public.profiles a join private.progression_decisions d
    on a.id=d.student_id where d.plan_id=p_plan order by a.id for share of a;
  if private.progression_hash_185(p_plan) is distinct from p_revision then raise exception 'preview_stale';end if;
  -- The exact active target set and every intent must still match the signed preview.
  if exists(select from private.progression_decisions d left join private.school_placements r
      on r.plan_id=p_plan and r.student_id=d.student_id and r.ended_at is null
      where d.plan_id=p_plan and (d.batch_id is null or r.school_class_id is distinct from d.target_school_class_id
        or d.subject_ids is distinct from array(select i.subject_id from private.placement_subject_intents i
             where i.placement_id=r.id and i.status='pending' order by i.subject_id)))
    or exists(select from private.school_placements r where school_id=p_school and academic_year_id=plan.target_year_id
        and ended_at is null and plan_id is distinct from p_plan)
    then raise exception 'staging_mismatch'; end if;
  select count(*) into ongoing from public.learning_sessions where school_id=p_school
     and academic_year_id=plan.source_year_id and status='active';
  if ongoing>0 and not plan.preserve_unfinished then raise exception 'unfinished_work_unresolved'; end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  activated:=clock_timestamp();
  update public.academic_years set status='closed' where id=plan.source_year_id and school_id=p_school and status='active';
  if not found then raise exception 'preview_stale'; end if;
  update public.academic_years set status='active' where id=plan.target_year_id and school_id=p_school and status='draft';
  if not found then raise exception 'preview_stale'; end if;
  update private.school_year_context set current_year_id=plan.target_year_id,revision=ctx.revision+1 where school_id=p_school;
  update private.progression_plans set status='activated',activated_at=activated where id=p_plan;
  insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
    values(p_school,p_plan,'activate',p_actor,jsonb_build_object('previousYearId',ctx.current_year_id,
      'yearId',plan.target_year_id,'preservedUnfinished',ongoing,'revision',ctx.revision+1));
  return jsonb_build_object('yearId',plan.target_year_id,'revision',ctx.revision+1,'activatedAt',activated);
end $$;

revoke all on function private.lock_progression_185(uuid,uuid,uuid),
 private.progression_hash_185(uuid),private.year_write_fence_185() from public,anon,authenticated,service_role;
do $$
declare fn regprocedure;
begin
  foreach fn in array array[
   'public.service_preview_progression_185(uuid,uuid,uuid,uuid,jsonb)'::regprocedure,
   'public.service_progression_page_185(uuid,uuid,uuid,uuid,uuid)'::regprocedure,
   'public.service_confirm_progression_185(uuid,uuid,uuid,uuid,text,boolean)'::regprocedure,
   'public.service_stage_progression_185(uuid,uuid,uuid,uuid,uuid,integer)'::regprocedure,
   'public.service_withdraw_progression_185(uuid,uuid,uuid,uuid)'::regprocedure,
   'public.service_activate_progression_185(uuid,uuid,uuid,uuid,text)'::regprocedure]
  loop
    execute format('revoke all on function %s from public,anon,authenticated',fn);
    execute format('grant execute on function %s to service_role',fn);
  end loop;
end $$;
commit;
