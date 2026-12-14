-- Local candidate after Sprint 18.5 foundation. A newly created school must
-- be able to request help before its first year or programme is configured.
begin;

create table private.beta_support_cases_19 (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  category text not null check (category in ('access','enrollment','content','technical','privacy','outage')),
  priority text generated always as
    (case when category in ('privacy','outage') then 'urgent' else 'normal' end) stored,
  status text not null check (status in ('open','triaged','escalated','investigating','resolved','closed')),
  revision integer not null default 1 check (revision>0),
  assignee uuid,
  assignee_membership uuid,
  resolution text check (resolution in ('guidance','corrected','restored','duplicate')),
  opened_at timestamptz not null,
  updated_at timestamptz not null,
  escalated_at timestamptz,
  unique(school_id,id),
  check ((status in ('triaged','investigating'))=(assignee is not null)),
  check ((status='triaged')=(assignee_membership is not null)),
  check ((status in ('resolved','closed'))=(resolution is not null)),
  check (status not in ('open','triaged') or escalated_at is null),
  check ((status not in ('escalated','investigating') and category not in ('privacy','outage'))
    or escalated_at is not null)
);
-- Oldest outstanding urgent cases first. Keep local-only cases out of the
-- platform queue entirely, even when platform operators know a case ID.
create index beta_school_queue_19 on private.beta_support_cases_19
  (school_id,(status='closed'),(priority='urgent') desc,opened_at,id);
create index beta_platform_queue_19 on private.beta_support_cases_19
  (school_id,(status='closed'),(priority='urgent') desc,opened_at,id) where escalated_at is not null;

-- One immutable event and replay receipt per committed revision. No request
-- body, session, contact information, provider details or open text is stored.
create table private.beta_support_events_19 (
  school_id uuid not null,
  case_id uuid not null,
  revision integer not null check (revision>0),
  actor_id uuid not null,
  actor_role text not null check (actor_role in ('admin','school_admin')),
  actor_membership uuid,
  action text not null check (action in ('supportOpen','supportClaim','supportEscalate',
    'supportResolve','supportClose','supportReopen')),
  request_id uuid not null,
  fingerprint bytea not null check (octet_length(fingerprint)=32),
  receipt jsonb not null check (jsonb_typeof(receipt)='object'),
  occurred_at timestamptz not null,
  primary key(school_id,case_id,revision),
  foreign key(school_id,case_id) references private.beta_support_cases_19(school_id,id),
  unique(school_id,actor_id,request_id),
  check ((actor_role='school_admin')=(actor_membership is not null))
);
alter table private.beta_support_cases_19 enable row level security;
alter table private.beta_support_events_19 enable row level security;
revoke all on private.beta_support_cases_19, private.beta_support_events_19
  from public,anon,authenticated,service_role;

create function private.protect_beta_events_19() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'beta_support_immutable' using errcode='55000';
end $$;
create trigger beta_support_events_immutable_19 before update or delete or truncate
  on private.beta_support_events_19 for each statement execute function private.protect_beta_events_19();

-- Use the same live session gate as the year workspace, including profile
-- suspension, AAL2 for both administrator roles and provider-side expiry.
-- Hold application rows, never provider-managed Auth rows.
create function private.beta_support_actor_19(p_actor uuid,p_session uuid,p_school uuid)
returns table(actor_role text,member_id uuid) language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  select p.role::text into actor_role from public.profiles p
    where p.id=p_actor and p.role::text in ('school_admin','admin');
  if actor_role='school_admin' then
    select m.id into member_id from public.institutional_memberships m
      where m.school_id=p_school and m.person_id=p_actor and m.role=actor_role
        and m.status='active' and m.valid_from<=clock_timestamp()
        and (m.valid_to is null or m.valid_to>clock_timestamp()) for share;
    if found then return next; return; end if;
  elsif actor_role='admin' and exists(select from public.schools where id=p_school) then
    return next; return;
  end if;
  raise exception 'beta_support_unavailable' using errcode='42501';
end $$;

-- A suspended or departed assignee cannot strand an incident. Claiming a
-- previously assigned case requires the same role, scope and current revision.
create function private.beta_can_claim_19(c private.beta_support_cases_19,r text)
returns boolean language sql set search_path=pg_catalog,pg_temp as $$
  select ((r='school_admin' and c.status in ('open','triaged'))
      or (r='admin' and c.status in ('escalated','investigating')))
    and (c.assignee is null or not exists (
      select from public.profiles p join auth.users u on u.id=p.id
      where p.id=c.assignee and p.role::text=r and p.account_status='active'
        and u.deleted_at is null and u.is_anonymous is false
        and (u.banned_until is null or u.banned_until<=clock_timestamp())
        and (r='admin' or exists (select from public.institutional_memberships m
          where m.id=c.assignee_membership and m.school_id=c.school_id and m.person_id=p.id
            and m.role=r and m.status='active' and m.valid_from<=clock_timestamp()
            and (m.valid_to is null or m.valid_to>clock_timestamp())))))
$$;

create function private.beta_case_view_19(c private.beta_support_cases_19,r text,actor uuid,member uuid)
returns jsonb language sql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  select jsonb_build_object('caseId',c.id,'category',c.category,'priority',c.priority,
    'status',c.status,'revision',c.revision,'resolution',c.resolution,
    'assignedToMe',coalesce(c.assignee=actor and c.assignee_membership is not distinct from member,false),
    'canClaim',private.beta_can_claim_19(c,r),'openedAt',c.opened_at,'updatedAt',c.updated_at,
    'escalatedAt',c.escalated_at)
$$;

create function private.beta_support_19(p_actor uuid,p_session uuid,p_school uuid,p_action text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC'
  set lock_timeout='1500ms' as $$
declare
  r text; member uuid; allowed text[]; skip integer; result jsonb;
  req uuid; digest bytea; event private.beta_support_events_19; c private.beta_support_cases_19;
  stamp timestamptz; urgent boolean;
  id_pattern constant text:='^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$';
begin
  select a.actor_role,a.member_id into r,member from private.beta_support_actor_19(p_actor,p_session,p_school) a;
  allowed:=case
    when p_action='supportList' then array['offset']
    when p_action='supportOpen' then array['category','requestId']
    when p_action='supportResolve' then array['caseId','revision','requestId','resolution']
    when p_action in ('supportClaim','supportEscalate','supportReopen','supportClose')
      then array['caseId','revision','requestId']
    end;
  if allowed is null or jsonb_typeof(p_fields) is distinct from 'object' or octet_length(p_fields::text)>512
    or not (p_fields ?& allowed) or (p_fields-allowed)<>'{}'::jsonb then
    raise exception 'beta_support_invalid' using errcode='22023';
  end if;
  if p_action='supportList' then
    if jsonb_typeof(p_fields->'offset')<>'number' or p_fields->>'offset' !~ '^[0-9]{1,6}$' then
      raise exception 'beta_support_invalid' using errcode='22023';
    end if;
    skip:=(p_fields->>'offset')::integer;
    if skip>100000 then raise exception 'beta_support_invalid' using errcode='22023'; end if;
    with page as materialized (
      select b as item,row_number() over w as n
      from private.beta_support_cases_19 b where b.school_id=p_school and (r='school_admin' or b.escalated_at is not null)
      window w as (order by b.status='closed',b.priority='urgent' desc,b.opened_at,b.id)
      order by b.status='closed',b.priority='urgent' desc,b.opened_at,b.id limit 21 offset skip
    )
    select jsonb_build_object('offset',skip,'hasMore',count(*)>20,'cases',
      coalesce(jsonb_agg(private.beta_case_view_19(item,r,p_actor,member) order by n)
        filter (where n<=skip+20),'[]'::jsonb)) into result from page;
  else
    if (p_fields->>'requestId' ~* id_pattern) is not true
      or (p_action='supportOpen' and (p_fields->>'category' in
        ('access','enrollment','content','technical','privacy','outage')) is not true)
      or (p_action='supportResolve' and (p_fields->>'resolution' in
        ('guidance','corrected','restored','duplicate')) is not true)
      or (p_action<>'supportOpen' and ((p_fields->>'caseId' ~* id_pattern) is not true
        or jsonb_typeof(p_fields->'revision')<>'number' or p_fields->>'revision' !~ '^[1-9][0-9]{0,8}$')) then
      raise exception 'beta_support_invalid' using errcode='22023';
    end if;
    if r='admin' and p_action not in ('supportClaim','supportResolve') then
      raise exception 'beta_support_unavailable' using errcode='42501';
    end if;
    req:=(p_fields->>'requestId')::uuid;
    digest:=sha256(convert_to(jsonb_build_array(p_action,p_fields)::text,'UTF8'));
    -- Serialize only duplicate request IDs. A claim and a resolution with
    -- distinct IDs meet at the specific school/case row, never a global lock.
    perform pg_advisory_xact_lock(hashtextextended('beta-support:'||p_school||':'||p_actor||':'||req,0));
    select * into event from private.beta_support_events_19 e
      where e.school_id=p_school and e.actor_id=p_actor and e.request_id=req;
    if found then
      if event.actor_role<>r or event.actor_membership is distinct from member or event.fingerprint<>digest then
        raise exception 'beta_support_conflict';
      end if;
      result:=event.receipt;
    else
      if p_action='supportOpen' then
        stamp:=clock_timestamp();
        urgent:=p_fields->>'category' in ('privacy','outage');
        insert into private.beta_support_cases_19(school_id,category,status,opened_at,updated_at,escalated_at)
          values(p_school,p_fields->>'category',case when urgent then 'escalated' else 'open' end,
            stamp,stamp,case when urgent then stamp end) returning * into c;
      else
        select * into c from private.beta_support_cases_19 b where b.id=(p_fields->>'caseId')::uuid
          and b.school_id=p_school and (r='school_admin' or b.escalated_at is not null) for update;
        if not found then raise exception 'beta_support_unavailable' using errcode='42501'; end if;
        if c.revision<>(p_fields->>'revision')::integer then raise exception 'beta_support_conflict'; end if;
        stamp:=clock_timestamp();
        if p_action='supportClaim' and private.beta_can_claim_19(c,r) then
          c.status:=case when r='admin' then 'investigating' else 'triaged' end;
          c.assignee:=p_actor;
          c.assignee_membership:=member;
        elsif (p_action='supportEscalate' and c.status in ('open','triaged'))
           or (p_action='supportReopen' and c.status='resolved') then
          c.status:='escalated';
          c.assignee:=null;
          c.assignee_membership:=null;
          c.escalated_at:=coalesce(c.escalated_at,stamp);
          c.resolution:=null;
        elsif p_action='supportResolve' and c.assignee=p_actor and c.assignee_membership is not distinct from member
           and ((r='admin' and c.status='investigating') or (r='school_admin' and c.status='triaged')) then
          c.status:='resolved';
          c.assignee:=null;
          c.assignee_membership:=null;
          c.resolution:=p_fields->>'resolution';
        elsif p_action='supportClose' and c.status='resolved' then
          c.status:='closed';
        else
          raise exception 'beta_support_conflict';
        end if;
        update private.beta_support_cases_19 b
          set status=c.status,assignee=c.assignee,assignee_membership=c.assignee_membership,
            resolution=c.resolution,escalated_at=c.escalated_at,revision=c.revision+1,updated_at=stamp
          where b.school_id=p_school and b.id=c.id returning * into c;
      end if;
      result:=private.beta_case_view_19(c,r,p_actor,member);
      insert into private.beta_support_events_19(school_id,case_id,revision,actor_id,actor_role,actor_membership,
        action,request_id,fingerprint,receipt,occurred_at)
        values(p_school,c.id,c.revision,p_actor,r,member,p_action,req,digest,result,stamp);
    end if;
  end if;
  -- Repeat after any wait and before a read, replay or write can return.
  if not exists (select from private.beta_support_actor_19(p_actor,p_session,p_school) a
    where a.actor_role=r and a.member_id is not distinct from member)
    then raise exception 'beta_support_unavailable' using errcode='42501'; end if;
  return result;
exception when insufficient_privilege then
  raise exception 'beta_support_unavailable' using errcode='42501';
end $$;

create function public.service_beta_support_19(p_actor uuid,p_session uuid,p_school uuid,p_action text,p_fields jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.beta_support_19(p_actor,p_session,p_school,p_action,p_fields)
$$;
revoke all on function private.protect_beta_events_19(),
  private.beta_support_actor_19(uuid,uuid,uuid),private.beta_can_claim_19(private.beta_support_cases_19,text),
  private.beta_case_view_19(private.beta_support_cases_19,text,uuid,uuid),
  private.beta_support_19(uuid,uuid,uuid,text,jsonb), public.service_beta_support_19(uuid,uuid,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant usage on schema private to service_role;
grant execute on function private.beta_support_19(uuid,uuid,uuid,text,jsonb),
  public.service_beta_support_19(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
