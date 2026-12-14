-- Optional dashboard discovery. Never infer a school from a course, previous
-- year or first row. A hint selects a view only. Every read/write authorizes
-- the actor and school again at the point of use.
begin;
create function private.year_access_185(p_actor uuid,p_session uuid,p_school uuid)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare selected uuid; member record;
begin
  if public.service_validate_active_session(p_actor,p_session) is not true then
    raise exception 'year_unavailable' using errcode='42501';
  end if;
  for member in
    select m.school_id,m.valid_to,c.current_year_id,y.status
    from public.institutional_memberships m
      join public.profiles p on p.id=m.person_id and p.role::text=m.role
      join private.school_year_context c on c.school_id=m.school_id and c.enabled
      join public.academic_years y on y.id=c.current_year_id and y.school_id=c.school_id
    where m.person_id=p_actor and m.role in ('teacher','student','school_admin')
      and m.status='active' and m.valid_from<=clock_timestamp()
      and (m.valid_to is null or m.valid_to>clock_timestamp())
      and (p_school is null or m.school_id=p_school)
    order by m.school_id limit 2
  loop
    if selected is not null or member.status<>'active' or member.valid_to<=clock_timestamp() then
      raise exception 'year_unavailable' using errcode='42501';
    end if;
    selected:=member.school_id;
  end loop;
  if selected is null then
    -- An explicit administrator selection must still be an active membership.
    if p_school is not null and not exists (
      select from public.institutional_memberships m join public.profiles p on p.id=m.person_id
      where m.school_id=p_school and m.person_id=p_actor and m.role=p.role::text
        and m.status='active' and m.valid_from<=clock_timestamp()
        and (m.valid_to is null or m.valid_to>clock_timestamp())
    ) then raise exception 'year_unavailable' using errcode='42501'; end if;
    return '{}'::jsonb;
  end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  return jsonb_build_object('yearAccess',jsonb_build_object('actorId',p_actor,'schoolId',selected));
end $$;

create function public.service_year_access_185(p_actor uuid,p_session uuid,p_school uuid default null)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.year_access_185(p_actor,p_session,p_school);
$$;
revoke all on function private.year_access_185(uuid,uuid,uuid),
  public.service_year_access_185(uuid,uuid,uuid) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.year_access_185(uuid,uuid,uuid),
  public.service_year_access_185(uuid,uuid,uuid) to service_role;
commit;
