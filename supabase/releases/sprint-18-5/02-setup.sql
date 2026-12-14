-- Apply after 02-progression.sql in the isolated stack. Reuse the same
-- school-scoped lock for setup, preview, placement staging and cutover.
begin;

create function public.service_setup_year_185(
  p_actor uuid, p_session uuid, p_school uuid, p_label text, p_starts date, p_ends date
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  ctx private.school_year_context;
  y public.academic_years;
  label_value text := btrim(p_label);
begin
  ctx := private.lock_progression_185(p_actor,p_session,p_school);
  if label_value is null or length(label_value) not between 4 and 32
     or p_starts is null or p_ends is null or not isfinite(p_starts) or not isfinite(p_ends)
     or p_ends <= p_starts or p_ends - p_starts > 400 then
    raise exception 'year_setup_invalid';
  end if;
  select * into y from public.academic_years
    where school_id = p_school and label = label_value;
  if found then
    if y.starts_on <> p_starts or y.ends_on <> p_ends or y.status <> 'draft' then
      raise exception 'year_setup_conflict';
    end if;
  else
    if not exists(select from public.academic_years where school_id=p_school
          and id=ctx.current_year_id and status='active' and ends_on<p_starts)
       or exists(select from public.academic_years where school_id=p_school
          and starts_on<=p_ends and ends_on>=p_starts) then
      raise exception 'year_setup_conflict';
    end if;
    insert into public.academic_years(school_id,label,starts_on,ends_on,status,created_by)
      values(p_school,label_value,p_starts,p_ends,'draft',p_actor) returning * into y;
    insert into private.progression_audit(school_id,event,actor_id,details)
      values(p_school,'setup_year',p_actor,jsonb_build_object('yearId',y.id,'sourceYearId',ctx.current_year_id));
  end if;
  return jsonb_build_object('yearId',y.id,'status',y.status);
end $$;

-- Omit the source ID for an incoming group. To continue a group, provide
-- its exact identity. No subject classroom, assignment or roster is copied.
create function public.service_setup_school_class_185(
  p_actor uuid, p_session uuid, p_school uuid, p_target uuid, p_grade uuid,
  p_designation text, p_source_class uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  ctx private.school_year_context;
  group_id uuid;
  mapped_id uuid;
  source_id uuid;
  created boolean := false;
  continued boolean := false;
begin
  ctx := private.lock_progression_185(p_actor,p_session,p_school);
  if p_designation is null or p_designation collate "C" not in ('A','B','C','D','E')
     or not exists(select from public.grades where id=p_grade)
     or not exists(select from public.academic_years a join public.academic_years b on b.school_id=a.school_id
          where a.id=ctx.current_year_id and a.school_id=p_school and a.status='active'
            and b.id=p_target and b.status='draft' and b.starts_on>a.ends_on)
  then raise exception 'school_class_unavailable'; end if;
  if p_source_class is not null and not exists(
    select from private.school_classes c
      join public.grades old_grade on old_grade.id=c.grade_id
      join public.grades new_grade on new_grade.id=p_grade
    where c.id=p_source_class and c.school_id=p_school and c.academic_year_id=ctx.current_year_id
      and new_grade.grade_number=old_grade.grade_number+1
  ) then raise exception 'continuation_unavailable'; end if;
  select id into group_id from private.school_classes
    where school_id=p_school and academic_year_id=p_target and grade_id=p_grade and designation=p_designation;
  if p_source_class is not null then
    select target_school_class_id into mapped_id from private.school_class_continuations
      where school_id=p_school and source_school_class_id=p_source_class and target_year_id=p_target;
    if (mapped_id is not null and mapped_id is distinct from group_id)
       or exists(select from private.school_class_continuations where school_id=p_school
         and source_year_id=ctx.current_year_id and target_school_class_id=group_id and source_school_class_id<>p_source_class)
    then raise exception 'continuation_conflict'; end if;
  end if;
  if (group_id is null or (p_source_class is not null and mapped_id is null))
     and exists (select from private.progression_plans where school_id=p_school
       and target_year_id=p_target and status in ('confirmed','staged')) then
    raise exception 'setup_already_confirmed';
  end if;
  if group_id is null then
    insert into private.school_classes(school_id,academic_year_id,grade_id,designation,created_by)
      values(p_school,p_target,p_grade,p_designation,p_actor) returning id into group_id;
    created := true;
  end if;
  if p_source_class is not null and mapped_id is null then
    insert into private.school_class_continuations(school_id,source_year_id,target_year_id,
      source_school_class_id,target_school_class_id,created_by)
      values(p_school,ctx.current_year_id,p_target,p_source_class,group_id,p_actor);
    continued := true;
  end if;
  if created or continued then
    insert into private.progression_audit(school_id,event,actor_id,details)
      values(p_school,'setup_school_class',p_actor,jsonb_build_object('yearId',p_target,
        'schoolClassId',group_id,'sourceClassId',p_source_class,'created',created,'continued',continued));
  end if;
  select source_school_class_id into source_id from private.school_class_continuations
    where school_id=p_school and source_year_id=ctx.current_year_id and target_school_class_id=group_id;
  return jsonb_build_object('schoolClassId',group_id,'yearId',p_target,'sourceClassId',source_id);
end $$;

-- The old active-year creation and restore operations must not bypass a
-- school's reviewed cutover. A disabled or unconfigured school is unchanged.
create function private.guard_year_changes_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context;
begin
  if tg_op='UPDATE' and old.school_id<>new.school_id and exists(
    select from private.school_year_context where school_id=old.school_id and enabled)
  then raise exception 'year_identity_changed'; end if;
  select * into ctx from private.school_year_context
    where school_id=(case when tg_op='DELETE' then old.school_id else new.school_id end)
    and enabled for share nowait;
  if not found then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;
  if tg_op='INSERT' and new.status='draft' then return new; end if;
  if tg_op='UPDATE' and (to_jsonb(new)-'status')=(to_jsonb(old)-'status')
     and ((old.status='active' and old.id=ctx.current_year_id and new.status='closed')
        or (old.status='draft' and new.status='active')) then return new; end if;
  raise exception 'year_controlled_change_required';
end $$;
create trigger year_changes_185 before insert or update or delete on public.academic_years
  for each row execute function private.guard_year_changes_185();

-- The year and context rows are changed by separate statements inside one
-- transaction. Validate the combined result at commit, including plan provenance.
create function private.validate_year_cutover_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context;
begin
  select * into ctx from private.school_year_context where school_id=new.school_id and enabled;
  if not found then return null; end if;
  if not exists (select from public.academic_years
           where school_id=ctx.school_id and id=ctx.current_year_id and status='active')
     or exists (select from public.academic_years
           where school_id=ctx.school_id and id<>ctx.current_year_id and status='active')
  then raise exception 'year_context_inconsistent'; end if;
  if tg_table_name='school_year_context' then
    if tg_op='UPDATE' and old.enabled and new.current_year_id<>old.current_year_id
       and (new.revision<>old.revision+1 or not exists (
        select from private.progression_plans p join public.academic_years a on a.id=p.source_year_id
        where p.school_id=ctx.school_id and p.source_year_id=old.current_year_id
          and p.target_year_id=new.current_year_id and p.status='activated'
          and p.source_revision=old.revision and a.status='closed'))
    then raise exception 'year_activation_required'; end if;
  elsif tg_op='INSERT' and not exists (
    select from private.progression_audit a where a.school_id=new.school_id and a.event='setup_year'
      and a.actor_id=new.created_by and a.details->>'yearId'=new.id::text
  ) then raise exception 'year_controlled_change_required'; end if;
  return null;
end $$;
create constraint trigger year_cutover_185 after insert or update on public.academic_years
  deferrable initially deferred for each row execute function private.validate_year_cutover_185();
create constraint trigger year_context_185 after insert or update on private.school_year_context
  deferrable initially deferred for each row execute function private.validate_year_cutover_185();

-- Also protect schools while only the setup and progression candidates are
-- installed. The later classroom service adds its own creation/assignment checks.
create function private.guard_setup_classroom_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context;
begin
  if tg_op='UPDATE' and (old.school_id,old.academic_year_id) is distinct from (new.school_id,new.academic_year_id)
     and exists(select from private.school_year_context where school_id=old.school_id and enabled)
  then raise exception 'year_identity_changed';end if;
  select * into ctx from private.school_year_context where school_id=new.school_id and enabled for share nowait;
  if found and (new.academic_year_id is distinct from ctx.current_year_id
       or not exists(select from public.academic_years where id=ctx.current_year_id and school_id=ctx.school_id and status='active'))
  then raise exception 'classroom_year_unavailable';end if;
  return new;
end $$;
create trigger setup_classroom_185 before insert or update of school_id,academic_year_id on public.classes
  for each row execute function private.guard_setup_classroom_185();

revoke all on function private.guard_year_changes_185(), private.validate_year_cutover_185(),
  private.guard_setup_classroom_185() from public,anon,authenticated,service_role;
revoke all on function public.service_setup_year_185(uuid,uuid,uuid,text,date,date),
  public.service_setup_school_class_185(uuid,uuid,uuid,uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.service_setup_year_185(uuid,uuid,uuid,text,date,date),
  public.service_setup_school_class_185(uuid,uuid,uuid,uuid,uuid,text,uuid) to service_role;
commit;
