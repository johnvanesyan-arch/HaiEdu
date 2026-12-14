-- Local candidate. Regions group schools for oversight only. A region link
-- never creates an enrollment, a school membership, or permission to read a
-- classroom. An existing link is immutable to preserve published boundaries.
begin;

create table if not exists private.regions_26 (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80 and name=btrim(name)),
  created_at timestamptz not null default clock_timestamp()
);
create unique index if not exists region_name_26 on private.regions_26(lower(name));

create table if not exists private.region_schools_26 (
  school_id uuid primary key references public.schools(id),
  region_id uuid not null references private.regions_26(id),
  linked_at timestamptz not null default clock_timestamp()
);
create index if not exists region_directory_26 on private.region_schools_26(region_id,school_id);

-- School administrators are a small fraction of the membership table.
-- This optional local index is the only change to an existing relation.
create index if not exists national_admin_directory_26 on public.institutional_memberships(id)
  include (school_id,valid_from,valid_to) where role='school_admin' and status='active';

-- A national grant has no region. A regional grant is bound to the region
-- of the exact qualifying membership. Replacing a membership cannot move
-- the permission to the replacement. Revocation is a separate permanent event.
create table if not exists private.delegations_26 (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  membership_id uuid not null,
  school_id uuid not null references private.region_schools_26(school_id),
  region_id uuid references private.regions_26(id),
  granted_by uuid not null references public.profiles(id),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  foreign key (membership_id,school_id) references public.institutional_memberships(id,school_id),
  check (expires_at>starts_at and expires_at<=starts_at+interval '8760 hours'),
  check (actor_id<>granted_by)
);
create index if not exists delegation_actor_26 on private.delegations_26(actor_id,expires_at desc);
create index if not exists delegation_membership_26 on private.delegations_26(membership_id,school_id,expires_at desc);

create table if not exists private.revocations_26 (
  delegation_id uuid primary key references private.delegations_26(id),
  revoked_by uuid not null references public.profiles(id),
  revoked_at timestamptz not null default clock_timestamp()
);
alter table private.regions_26 enable row level security;
alter table private.region_schools_26 enable row level security;
alter table private.delegations_26 enable row level security;
alter table private.revocations_26 enable row level security;
revoke all on private.regions_26,private.region_schools_26,
  private.delegations_26,private.revocations_26 from public,anon,authenticated,service_role;

create or replace function private.permanent_directory_26() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'directory_record_immutable' using errcode='55000';
end $$;
create or replace trigger preserve_regions_26 before update or delete or truncate
  on private.regions_26 for each statement execute function private.permanent_directory_26();
create or replace trigger preserve_region_schools_26 before update or delete or truncate
  on private.region_schools_26 for each statement execute function private.permanent_directory_26();
create or replace trigger preserve_delegations_26 before update or delete or truncate
  on private.delegations_26 for each statement execute function private.permanent_directory_26();
create or replace trigger preserve_revocations_26 before update or delete or truncate
  on private.revocations_26 for each statement execute function private.permanent_directory_26();

-- The dispatcher holds the hierarchy lock and verifies the live AAL2 session.
-- Pin the current membership for this transaction, never the provider tables.
-- An ambiguous set of grants fails closed instead of choosing the widest one.
create or replace function private.current_delegation_26(p_actor uuid)
returns private.delegations_26 language plpgsql set search_path=pg_catalog,pg_temp as $$
declare
  d private.delegations_26;
  active private.delegations_26;
  stamp timestamptz:=clock_timestamp();
begin
  for d in
    select g.* from private.delegations_26 g
    join public.profiles p on p.id=g.actor_id and p.role='school_admin' and p.account_status='active'
    join public.institutional_memberships m on m.id=g.membership_id and m.school_id=g.school_id
      and m.person_id=g.actor_id and m.role='school_admin' and m.status='active'
      and m.valid_from<=stamp and (m.valid_to is null or m.valid_to>stamp)
    join private.region_schools_26 s on s.school_id=g.school_id
      and (g.region_id is null or g.region_id=s.region_id)
    where g.actor_id=p_actor and g.starts_at<=stamp and g.expires_at>stamp
      and not exists(select from private.revocations_26 v where v.delegation_id=g.id)
    limit 2 for share of m
  loop
    if active.id is not null then raise exception 'scope_unavailable' using errcode='42501'; end if;
    active:=d;
  end loop;
  return active;
end $$;

-- Return a receipt binding, not an authorization hint for later calls.
create or replace function private.assert_scope_26(p_actor uuid,p_region uuid,p_master boolean)
returns text language plpgsql set search_path=pg_catalog,pg_temp as $$
declare d private.delegations_26;
begin
  if p_region is not null and not exists(select from private.regions_26 where id=p_region)
    then raise exception 'scope_unavailable' using errcode='42501'; end if;
  if exists(select from public.profiles where id=p_actor and role='admin' and account_status='active')
    then return 'master'; end if;
  if p_master is false then
    d:=private.current_delegation_26(p_actor);
    if d.id is not null and (d.region_id is null or d.region_id=p_region) then return d.id::text; end if;
  end if;
  raise exception 'scope_unavailable' using errcode='42501';
end $$;

create or replace function private.directory_26(p_actor uuid)
returns jsonb language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  d private.delegations_26;
  level_name text;
  unmapped bigint;
  regions jsonb;
begin
  if exists(select from public.profiles where id=p_actor and role='admin' and account_status='active') then
    level_name:='master';
    select count(*) into unmapped from public.schools s
      where not exists(select from private.region_schools_26 m where m.school_id=s.id);
  else
    d:=private.current_delegation_26(p_actor);
    if d.id is null then
      return jsonb_build_object('scope','none','regions','[]'::jsonb,'expiresAt',null,'unmapped',null);
    end if;
    level_name:=case when d.region_id is null then 'national' else 'regional' end;
  end if;
  select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'schools',r.schools) order by r.name,r.id)
    into regions from (
      select t.id,t.name,count(s.school_id) schools from private.regions_26 t
      left join private.region_schools_26 s on s.region_id=t.id
      where d.region_id is null or t.id=d.region_id group by t.id
    ) r;
  -- Discovery has no requested scope to revalidate in the dispatcher.
  -- A membership or delegation can expire while totals are being counted.
  if d.id is not null and (private.current_delegation_26(p_actor)).id is distinct from d.id
    then raise exception 'scope_unavailable' using errcode='42501'; end if;
  return jsonb_build_object('scope',level_name,'regions',coalesce(regions,'[]'::jsonb),
    'expiresAt',d.expires_at,'unmapped',unmapped);
end $$;

create or replace function private.hierarchy_26(p_actor uuid,p_command jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  op text:=p_command->>'op';
  school uuid:=(p_command->>'schoolId')::uuid;
  region uuid:=(p_command->>'regionId')::uuid;
  member uuid:=(p_command->>'membershipId')::uuid;
  delegation uuid:=(p_command->>'delegationId')::uuid;
  duration integer:=(p_command->>'days')::integer;
  skip integer:=(p_command->>'offset')::integer;
  title text;
  principal uuid;
  home uuid;
  stamp timestamptz:=clock_timestamp();
  expiry timestamptz;
  master boolean;
  result jsonb;
begin
  if op='directory' then return private.directory_26(p_actor); end if;
  if op='schools' then
    master:=private.assert_scope_26(p_actor,region,false)='master';
    -- Only the master sees unmapped schools. At regional scope start with
    -- indexed links so selecting one region need not scan every school.
    with page as (
      select s.id,s.name,m.region_id from public.schools s
      left join private.region_schools_26 m on m.school_id=s.id
      where (master or m.school_id is not null) and (region is null or m.region_id=region)
      order by (m.region_id is null) desc,s.id limit 26 offset skip
    ), numbered as (
      select *,row_number() over(order by (region_id is null) desc,id) n from page
    )
    select jsonb_build_object('schools',coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'name',name,'regionId',region_id) order by n) filter(where n<=25),'[]'::jsonb),
      'hasMore',count(*)>25) into result from numbered;
    return result;
  end if;
  perform private.assert_scope_26(p_actor,null,true);
  if op='delegates' then
    -- Keep a live membership listed even during account suspension so a
    -- master can still revoke it. Grants require a currently active account.
    -- delegates-query-begin
    with page as (
      select m.id,m.person_id,s.id school_id,s.name from public.institutional_memberships m
      join public.schools s on s.id=m.school_id
      where m.role='school_admin' and m.status='active'
        and m.valid_from<=stamp and (m.valid_to is null or m.valid_to>stamp)
      order by m.id limit 26 offset skip
    ), numbered as (
      select *,row_number() over(order by id) n from page
    )
    select jsonb_build_object('memberships',coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'schoolId',m.school_id,'schoolName',m.name,'delegationId',d.id,
      'regionId',d.region_id,'expiresAt',d.expires_at,
      -- An eligible home region also allows a national grant. Return no
      -- reason or identity for unavailable rows. Writes recheck eligibility.
      'grantRegionId',case when d.id is null and u.id is not null and home_region.region_id is not null
        and (private.current_delegation_26(m.person_id)).id is null then home_region.region_id end)
      order by m.n) filter(where m.n<=25),'[]'::jsonb),
      'hasMore',count(*)>25) into result
    from numbered m
    left join private.region_schools_26 home_region on home_region.school_id=m.school_id
    left join public.profiles p on p.id=m.person_id and p.role='school_admin' and p.account_status='active'
    left join auth.users u on u.id=p.id and u.is_anonymous is false and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=stamp)
    left join private.delegations_26 d on d.membership_id=m.id
      and d.school_id=m.school_id and d.starts_at<=stamp and d.expires_at>stamp
      and not exists(select from private.revocations_26 v where v.delegation_id=d.id);
    -- delegates-query-end
    return result;
  elsif op='createRegion' then
    title:=regexp_replace(btrim(p_command->>'name'),' +',' ','g');
    if title is null or length(title) not between 1 and 80 or title~'[[:cntrl:]]'
      or title~U&'[\200B-\200F\2028-\202E\2060-\206F\FEFF]' then
      raise exception 'invalid_region' using errcode='22023';
    end if;
    if (select count(*) from private.regions_26)>=100 then
      raise exception 'region_limit' using errcode='54000';
    end if;
    insert into private.regions_26(name) values(title) on conflict do nothing returning id into region;
    if not found then raise exception 'region_conflict' using errcode='PT409'; end if;
    return jsonb_build_object('regionId',region,'name',title);
  elsif op='linkSchool' then
    perform private.assert_scope_26(p_actor,region,true);
    insert into private.region_schools_26(school_id,region_id)
      select s.id,region from public.schools s where s.id=school on conflict do nothing;
    if not found then raise exception 'school_unavailable' using errcode='PT409'; end if;
    return jsonb_build_object('schoolId',school,'regionId',region);
  elsif op='delegate' then
    if duration is null or duration not between 1 and 365
      then raise exception 'invalid_duration' using errcode='22023'; end if;
    select m.person_id,m.school_id,s.region_id,least(stamp+make_interval(days=>duration),m.valid_to)
      into principal,school,home,expiry
    from public.institutional_memberships m
    join private.region_schools_26 s on s.school_id=m.school_id
    join public.profiles p on p.id=m.person_id and p.role='school_admin' and p.account_status='active'
    join auth.users u on u.id=p.id and u.is_anonymous is false and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=stamp)
    where m.id=member and m.role='school_admin' and m.status='active'
      and m.valid_from<=stamp and (m.valid_to is null or m.valid_to>stamp) for share of p,m;
    if not found or expiry<=clock_timestamp() or (region is not null and region<>home)
      then raise exception 'membership_unavailable' using errcode='PT409'; end if;
    if (private.current_delegation_26(principal)).id is not null
      then raise exception 'delegation_conflict' using errcode='PT409'; end if;
    insert into private.delegations_26(actor_id,membership_id,school_id,region_id,granted_by,starts_at,expires_at)
      values(principal,member,school,region,p_actor,stamp,expiry) returning id into delegation;
    return jsonb_build_object('delegationId',delegation,'regionId',region,'expiresAt',expiry);
  elsif op='revoke' then
    insert into private.revocations_26(delegation_id,revoked_by)
      select id,p_actor from private.delegations_26 where id=delegation and expires_at>stamp
      on conflict do nothing;
    if not found then raise exception 'delegation_unavailable' using errcode='PT409'; end if;
    return jsonb_build_object('delegationId',delegation,'revoked',true);
  end if;
  raise exception 'invalid_directory_operation' using errcode='22023';
end $$;
revoke all on function private.permanent_directory_26(),private.current_delegation_26(uuid),
  private.assert_scope_26(uuid,uuid,boolean),private.directory_26(uuid),private.hierarchy_26(uuid,jsonb)
  from public,anon,authenticated,service_role;
commit;
