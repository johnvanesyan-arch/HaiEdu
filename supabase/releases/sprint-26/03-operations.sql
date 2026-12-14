-- Local rehearsal. The service wrapper checks the live actor, exact command,
-- territorial scope and request replay. It records each change in its audit.
-- This monitor never claims, changes or closes an individual school case.
begin;

create table if not exists private.operations_incidents_26 (
  region_id uuid references private.regions_26(id),
  kind text not null check (kind in ('support','recovery')),
  revision integer not null check (revision>0),
  status text not null check (status in ('acknowledged','escalated','resolved')),
  updated_at timestamptz not null,
  check (region_id is null or kind='support'),
  unique nulls not distinct (region_id,kind)
);

-- This is an operator's local restore attestation. No backup or log payload
-- belongs here. Sequence order breaks ties independently of the system clock.
create table if not exists private.recovery_drills_26 (
  sequence_no bigint generated always as identity primary key,
  passed boolean not null,
  seconds integer not null check (seconds between 1 and 86400),
  tables integer not null check (tables between 0 and 1000000 and (not passed or tables>0)),
  recorded_at timestamptz not null
);
alter table private.operations_incidents_26 enable row level security;
alter table private.recovery_drills_26 enable row level security;
revoke all on private.operations_incidents_26,private.recovery_drills_26 from public,anon,authenticated,service_role;
revoke all on sequence private.recovery_drills_26_sequence_no_seq from public,anon,authenticated,service_role;

create or replace function private.guard_drills_26() returns trigger
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'drill_immutable' using errcode='55000';
end $$;
create or replace trigger recovery_drills_immutable_26 before update or delete or truncate
  on private.recovery_drills_26 for each statement execute function private.guard_drills_26();

-- A single statement gives one snapshot of queue, drills and current incidents.
-- Measure this episode. Reopening resets the queue clock in Sprint 19.
create or replace function private.operations_snapshot_26(p_region uuid,p_at timestamptz)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  with queue as (
    select count(*) as pending,
      count(*) filter (where c.priority='urgent') as urgent,
      count(*) filter (where c.priority='urgent' and c.updated_at<=p_at-
        case c.status when 'escalated' then interval '15 minutes' else interval '4 hours' end) as overdue
    from private.beta_support_cases_19 c
    where c.escalated_at is not null and c.status in ('escalated','investigating')
      and (p_region is null or exists (
        select from private.region_schools_26 r where r.region_id=p_region and r.school_id=c.school_id))
  ), drill as (
    select passed,recorded_at from private.recovery_drills_26
      where p_region is null order by sequence_no desc limit 1
  ), active as (
    select i.*,i.region_id is distinct from p_region as forwarded
    from private.operations_incidents_26 i
    where i.status<>'resolved' and (i.region_id is not distinct from p_region
      or (p_region is null and i.status='escalated'))
  ), incidents as (
    select coalesce(jsonb_agg(jsonb_build_object('regionId',region_id,'kind',kind,
      'status',status,'revision',revision) order by forwarded,position)
      filter (where position<=20),'[]'::jsonb) as items,
      count(*) filter (where forwarded) as escalations
    from (select a.*,row_number() over (partition by forwarded order by updated_at,kind,region_id)
            as position from active a) ranked
  )
  select jsonb_build_object(
    'regionId',p_region,'asOf',p_at,'open',q.pending,'urgent',q.urgent,'overdue',q.overdue,
    'recovery',case when p_region is not null then null
       when d.recorded_at is null then 'missing' when not d.passed then 'failed'
       when d.recorded_at<=p_at-interval '30 days' or d.recorded_at>p_at then 'stale' else 'passed' end,
    'lastDrillAt',d.recorded_at,'incidents',i.items,'regionalEscalations',i.escalations)
  from queue q cross join incidents i left join drill d on true
$$;

create or replace function private.operations_26(p_actor uuid,p_command jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  op text:=p_command->>'op';
  region uuid:=(p_command->>'regionId')::uuid;
  target text:=p_command->>'kind';
  decision text:=p_command->>'decision';
  expected integer:=(p_command->>'revision')::integer;
  passed boolean:=(p_command->>'passed')::boolean;
  elapsed integer:=(p_command->>'seconds')::integer;
  restored integer:=(p_command->>'tables')::integer;
  item private.operations_incidents_26;
  report jsonb;
  signal boolean;
  stamp timestamptz;
begin
  if op='operations' then
    return private.operations_snapshot_26(region,clock_timestamp());
  elsif op='recordDrill' then
    if region is not null or passed is null or (elapsed between 1 and 86400) is not true
       or (restored between 0 and 1000000) is not true or (passed and restored=0) then
      raise exception 'drill_invalid' using errcode='22023';
    end if;
    stamp:=clock_timestamp();
    insert into private.recovery_drills_26(passed,seconds,tables,recorded_at)
      values(passed,elapsed,restored,stamp);
    return jsonb_build_object('recovery',case when passed then 'passed' else 'failed' end,'lastDrillAt',stamp);
  elsif op is distinct from 'incident' or (target in ('support','recovery')) is not true
    or (target='recovery' and region is not null) or expected is null
    or (decision in ('acknowledge','escalate','resolve')) is not true then
    raise exception 'incident_invalid' using errcode='22023';
  end if;

  select * into item from private.operations_incidents_26 i
    where i.region_id is not distinct from region and i.kind=target for update;
  -- Only the master can close a forwarded incident, even if a regional
  -- administrator can now see that the underlying signal has cleared.
  if decision='resolve' and item.status='escalated' then
    if private.assert_scope_26(p_actor,region,true) is distinct from 'master' then
      raise exception 'incident_unavailable' using errcode='42501';
    end if;
  end if;

  stamp:=clock_timestamp();
  report:=private.operations_snapshot_26(region,stamp);
  signal:=case target when 'support' then (report->>'urgent')::bigint>0
                       else report->>'recovery'<>'passed' end;
  if decision='acknowledge' and expected=0 and (item.status is null or item.status='resolved') and signal then
    item.status:='acknowledged';
  elsif decision='escalate' and expected=item.revision and item.status='acknowledged' and signal then
    item.status:='escalated';
  elsif decision='resolve' and expected=item.revision and item.status in ('acknowledged','escalated') and not signal then
    item.status:='resolved';
  else
    raise exception 'incident_changed' using errcode='PT409';
  end if;

  -- Reopening increments the old revision, so a decision from an earlier
  -- incident cannot close or escalate a new one in the same scope.
  if item.revision is null then
    insert into private.operations_incidents_26(region_id,kind,status,revision,updated_at)
      values(region,target,item.status,1,stamp) on conflict do nothing returning * into item;
    if not found then raise exception 'incident_changed' using errcode='PT409'; end if;
  else
    update private.operations_incidents_26 i
      set status=item.status,revision=i.revision+1,updated_at=stamp
      where i.region_id is not distinct from region and i.kind=target returning * into item;
  end if;
  return jsonb_build_object('regionId',region,'kind',target,'status',item.status,'revision',item.revision);
end $$;

revoke all on function private.guard_drills_26(), private.operations_snapshot_26(uuid,timestamptz),
  private.operations_26(uuid,jsonb) from public,anon,authenticated,service_role;
commit;
