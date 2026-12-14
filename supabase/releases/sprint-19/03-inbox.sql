-- The cross-school queue is a platform administrator work list. It contains
-- no local-only cases. A separate role check protects each school detail.
begin;
create index beta_pending_schools_19 on private.beta_support_cases_19(school_id,priority,escalated_at)
  where escalated_at is not null and status in ('escalated','investigating');

create function private.beta_inbox_19(p_actor uuid,p_session uuid,p_school uuid,p_action text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare n integer; result jsonb;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  if not exists (select from public.profiles where id=p_actor and role='admin' and account_status='active')
    then raise exception 'beta_unavailable' using errcode='42501'; end if;
  if p_school is not null or p_action is distinct from 'supportSchools'
    or jsonb_typeof(p_fields->'offset') is distinct from 'number'
    or p_fields is distinct from jsonb_build_object('offset',p_fields->'offset')
    or (p_fields->>'offset') !~ '^[0-9]{1,6}$'
    then raise exception 'beta_invalid' using errcode='22023'; end if;
  n:=(p_fields->>'offset')::int;
  if n>100000 then raise exception 'beta_invalid' using errcode='22023'; end if;
  with waiting as (
    select school_id, count(*) pending, count(*) filter(where priority='urgent') urgent,
      min(escalated_at) since
    from private.beta_support_cases_19
    where escalated_at is not null and status in ('escalated','investigating')
    group by school_id
  ), subset as (
    select *,row_number() over(order by (urgent>0) desc,since,school_id) seq
    from waiting order by seq limit 21 offset n
  )
  select jsonb_build_object('offset',n,'hasMore',count(*)>20,
    'schools',coalesce(jsonb_agg(jsonb_build_object('schoolId',q.school_id,
      'schoolName',s.name,'schoolCode',s.school_code,'pending',q.pending,'urgent',q.urgent,
      'since',q.since) order by q.seq) filter(where q.seq<=n+20),'[]'::jsonb))
  into result from subset q join public.schools s on s.id=q.school_id;
  perform private.assert_year_actor_185(p_actor,p_session);
  return result;
end $$;

create function public.service_beta_inbox_19(p_actor uuid,p_session uuid,p_school uuid,p_action text,p_fields jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.beta_inbox_19(p_actor,p_session,p_school,p_action,p_fields)
$$;
revoke all on function private.beta_inbox_19(uuid,uuid,uuid,text,jsonb),
  public.service_beta_inbox_19(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.beta_inbox_19(uuid,uuid,uuid,text,jsonb),
  public.service_beta_inbox_19(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
