-- Isolated candidate after 06. Staff record that an institutional identity
-- check took place. A case ID grants no rights and is never a reset link.
-- Only the trusted worker may request delivery or acknowledge provider effects.
begin;

create table private.recovery_cases_185 (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  school_id uuid not null references public.schools(id),
  actor_id uuid not null references public.profiles(id),
  actor_membership_id uuid not null,
  actor_role text generated always as ('school_admin'::text) stored,
  student_id uuid not null references public.profiles(id),
  student_membership_id uuid not null,
  student_role text generated always as ('student'::text) stored,
  verified_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default clock_timestamp()+interval '10 minutes',
  phase text not null default 'issue' check (phase in ('issue','verify','cancel','revoke','notify','done')),
  cancel_requested boolean not null default false,
  notice text check (notice in ('pending','notified','unavailable')),
  next_attempt_at timestamptz not null default clock_timestamp(),
  lease_id uuid,
  lease_until timestamptz,
  check ((lease_id is null)=(lease_until is null)),
  check (student_id<>actor_id),
  unique (school_id,actor_id,request_id),
  foreign key (actor_membership_id,school_id,actor_id,actor_role)
    references public.institutional_memberships(id,school_id,person_id,role),
  foreign key (student_membership_id,school_id,student_id,student_role)
    references public.institutional_memberships(id,school_id,person_id,role)
);
-- A permanent identity can have only one unresolved recovery, even on transfer.
create unique index recovery_live_student_185 on private.recovery_cases_185(student_id) where phase<>'done';
create index recovery_history_185 on private.recovery_cases_185(school_id,student_membership_id,verified_at desc,id);
create index recovery_due_185 on private.recovery_cases_185(next_attempt_at,id) where phase<>'done';

-- Acknowledgments persist independent of an HTTP response. Only opaque IDs,
-- enumerated outcomes and small status receipts can enter these records.
create table private.recovery_attempts_185 (
  request_id uuid primary key,
  case_id uuid not null references private.recovery_cases_185(id),
  phase text not null check (phase in ('issue','verify','revoke','notify','cancel')),
  leased_at timestamptz not null default clock_timestamp(),
  outcome text,
  receipt jsonb,
  reported_at timestamptz,
  check ((outcome is null)=(receipt is null) and (outcome is null)=(reported_at is null))
);
create index recovery_attempt_history_185 on private.recovery_attempts_185(case_id,leased_at);
alter table private.recovery_cases_185 enable row level security;
alter table private.recovery_attempts_185 enable row level security;
revoke all on private.recovery_cases_185, private.recovery_attempts_185 from public,anon,authenticated,service_role;

-- Check active membership against the exact identity and role. No row lock
-- on provider-owned tables, including when an offboarding decision races.
create function private.recovery_member_185(school uuid,person uuid,required_role text)
returns uuid language sql set search_path=pg_catalog,pg_temp as $$
  select m.id from public.institutional_memberships m
    join public.profiles p on p.id=m.person_id and p.role::text=m.role and p.account_status='active'
    join auth.users u on u.id=p.id and u.deleted_at is null and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
    join private.school_year_context y on y.school_id=m.school_id and y.enabled
    join public.academic_years a on a.id=y.current_year_id and a.school_id=m.school_id and a.status='active'
  where m.school_id=school and m.person_id=person and m.role=required_role and m.status='active'
    and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
  for share of m,p,y
$$;

create function private.recovery_status_185(c private.recovery_cases_185)
returns jsonb language sql stable set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  select jsonb_build_object('caseId',c.id,'expiresAt',c.expires_at,'notice',c.notice,'status',
    case when c.id is null then 'none'
         when c.phase='done' then case when c.notice is null then 'cancelled' else 'completed' end
         when c.phase='revoke' then 'securing' when c.phase='notify' then 'notifying'
         when c.phase='cancel' or c.cancel_requested or c.expires_at<=statement_timestamp() then 'cancelling'
         when c.phase='verify' then 'issued' else 'pending' end)
$$;

create function private.staff_recovery_185(p_actor uuid,p_session uuid,p_school uuid,p_student uuid,
  p_action text,p_request uuid,p_verified boolean,p_case uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp
  set lock_timeout='750ms' as $$
declare
  admin_member uuid; student_member uuid; c private.recovery_cases_185;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  if p_action not in ('open','status','cancel') or p_action is null or p_student is null
    or (p_action='open' and (p_request is null or p_verified is not true))
    or (p_action='cancel' and p_case is null)
  then raise exception 'year_unavailable' using errcode='42501'; end if;
  if p_action<>'status' then
    perform pg_advisory_xact_lock(hashtextextended('recovery-student:'||p_student::text,0));
  end if;
  admin_member:=private.recovery_member_185(p_school,p_actor,'school_admin');
  student_member:=private.recovery_member_185(p_school,p_student,'student');
  if admin_member is null or student_member is null
  then raise exception 'year_unavailable' using errcode='42501'; end if;
  if p_action='open' then
    select * into c from private.recovery_cases_185
      where school_id=p_school and actor_id=p_actor and request_id=p_request;
    if found then
      if c.actor_membership_id<>admin_member or c.student_membership_id<>student_member
      then raise exception 'recovery_conflict'; end if;
    else
      if exists(select from private.recovery_cases_185 where student_id=p_student and phase<>'done')
      then raise exception 'recovery_pending'; end if;
      insert into private.recovery_cases_185(request_id,school_id,actor_id,actor_membership_id,student_id,student_membership_id)
        values(p_request,p_school,p_actor,admin_member,p_student,student_member)
        on conflict do nothing returning * into c;
      if not found then raise exception 'recovery_conflict'; end if;
      insert into private.progression_audit(school_id,actor_id,event,details)
        values (p_school,p_actor,'recovery_opened',jsonb_build_object(
          'caseId',c.id,'studentId',c.student_id,'membershipId',student_member,'verificationConfirmed',true));
    end if;
  elsif p_action='status' then
    select * into c from private.recovery_cases_185
      where school_id=p_school and student_membership_id=student_member
      order by verified_at desc,id desc limit 1;
  else
    select * into c from private.recovery_cases_185
      where id=p_case and school_id=p_school and student_membership_id=student_member for update;
    if not found then raise exception 'year_unavailable' using errcode='42501'; end if;
    if c.phase in ('issue','verify') and not c.cancel_requested then
      -- A provider may already have committed the change. A request to cancel
      -- cannot discard that fact or omit revocation of the previous sessions.
      update private.recovery_cases_185 set cancel_requested=true, next_attempt_at=clock_timestamp()
        where id=c.id returning * into c;
      insert into private.progression_audit(school_id,actor_id,event,details)
        values (p_school,p_actor,'recovery_cancel_requested',jsonb_build_object('caseId',c.id));
    elsif c.phase in ('revoke','notify') or c.notice is not null then
      raise exception 'recovery_conflict';
    end if;
  end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  return private.recovery_status_185(c);
end $$;

create function public.service_open_recovery_185(p_actor uuid,p_session uuid,p_school uuid,p_student uuid,p_request uuid,p_verified boolean)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.staff_recovery_185(p_actor,p_session,p_school,p_student,'open',p_request,p_verified,null)
$$;
create function public.service_recovery_status_185(p_actor uuid,p_session uuid,p_school uuid,p_student uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.staff_recovery_185(p_actor,p_session,p_school,p_student,'status',null,null,null)
$$;
create function public.service_cancel_recovery_185(p_actor uuid,p_session uuid,p_school uuid,p_student uuid,p_case uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.staff_recovery_185(p_actor,p_session,p_school,p_student,'cancel',null,null,p_case)
$$;

create function private.recovery_cancel_due_185(c private.recovery_cases_185)
returns boolean language sql set search_path=pg_catalog,pg_temp as $$
  select c.cancel_requested or c.expires_at<=clock_timestamp()
    or private.recovery_member_185(c.school_id,c.actor_id,'school_admin') is distinct from c.actor_membership_id
    or private.recovery_member_185(c.school_id,c.student_id,'student') is distinct from c.student_membership_id
$$;

-- Only a trusted provider checks this, alongside its own verified subject and
-- single-use grant. A lost delivery acknowledgement may still leave a valid
-- student handoff. Do not depend on the worker having observed delivery.
create function private.recovery_eligible_185(p_case uuid,p_school uuid,p_student uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp
  set lock_timeout='750ms' as $$
declare c private.recovery_cases_185;
begin
  select * into c from private.recovery_cases_185
    where id=p_case and school_id=p_school and student_id=p_student and phase in ('issue','verify')
    for share;
  if not found or not exists(select from private.recovery_attempts_185 a
      where a.case_id=p_case and a.phase='issue') then return false; end if;
  return not private.recovery_cancel_due_185(c) and c.expires_at>clock_timestamp();
end $$;

create function public.service_recovery_eligible_185(p_case uuid,p_school uuid,p_student uuid)
returns boolean language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.recovery_eligible_185(p_case,p_school,p_student)
$$;

create function private.lease_recovery_185(p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp
  set timezone='UTC' set lock_timeout='750ms' as $$
declare
  c private.recovery_cases_185; prev uuid; idle jsonb:='{"status":"idle"}';
begin
  if p_request is null then raise exception 'recovery_conflict'; end if;
  perform pg_advisory_xact_lock(hashtextextended('recovery-lease:'||p_request::text,0));
  select case_id into prev from private.recovery_attempts_185 where request_id=p_request;
  if found then
    select * into c from private.recovery_cases_185 where id=prev and lease_id=p_request
      and lease_until>clock_timestamp() for update;
    if not found then return idle; end if;
  else
    select q.* into c from private.recovery_cases_185 q
      where q.phase<>'done' and q.next_attempt_at<=statement_timestamp()
      and (q.lease_until is null or q.lease_until<=statement_timestamp())
      order by q.next_attempt_at,q.id limit 1 for update skip locked;
    if not found then return idle; end if;
  end if;
  if c.phase in ('issue','verify') and private.recovery_cancel_due_185(c) then
    if prev is not null then return idle; end if;
    c.phase:='cancel';
  end if;
  if prev is null then
    update private.recovery_cases_185 set phase=c.phase,lease_id=p_request,
      lease_until=clock_timestamp()+interval '30 seconds' where id=c.id returning * into c;
    insert into private.recovery_attempts_185(request_id,case_id,phase) values(p_request,c.id,c.phase);
  end if;
  return jsonb_build_object('status','leased','caseId',c.id,'studentId',c.student_id,'schoolId',c.school_id,
    'phase',c.phase,'expiresAt',c.expires_at,'requestId',p_request,'leaseUntil',c.lease_until);
end $$;

create function private.report_recovery_185(p_case uuid,p_request uuid,p_phase text,p_outcome text,p_subject uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp
  set timezone='UTC' set lock_timeout='750ms' as $$
declare
  c private.recovery_cases_185; attempt private.recovery_attempts_185;
  next_phase text; due timestamptz; result jsonb;
begin
  select * into c from private.recovery_cases_185 where id=p_case and student_id=p_subject for update;
  if not found then raise exception 'recovery_conflict'; end if;
  select * into attempt from private.recovery_attempts_185 where request_id=p_request and case_id=p_case and phase=p_phase;
  if not found or p_outcome is null then raise exception 'recovery_conflict'; end if;
  if attempt.receipt is not null then
    if attempt.outcome<>p_outcome then raise exception 'recovery_conflict'; end if;
    return attempt.receipt;
  end if;
  if c.lease_id is distinct from p_request or c.phase<>p_phase or c.lease_until<=clock_timestamp()
  then raise exception 'recovery_conflict'; end if;
  due:=clock_timestamp();
  if p_outcome='retry' then
    next_phase:=c.phase;
    due:=due+interval '30 seconds';
  elsif c.phase='issue' and p_outcome='issued' then next_phase:='verify';
  elsif c.phase='verify' and p_outcome='waiting' then
    next_phase:='verify';
    due:=due+interval '10 seconds';
  elsif c.phase='verify' and p_outcome='expired' then next_phase:='cancel';
  elsif c.phase in ('verify','cancel') and p_outcome='completed' then
    -- Prior account changes are irreversible even when the school withdraws
    -- authority or the case expires before the worker learns of completion.
    next_phase:='revoke'; c.notice:='pending';
  elsif c.phase='cancel' and p_outcome='cancelled' then next_phase:='done';
  elsif c.phase='revoke' and p_outcome='revoked' then next_phase:='notify';
  elsif c.phase='notify' and p_outcome in ('notified','unavailable') then
    next_phase:='done'; c.notice:=p_outcome;
  else raise exception 'recovery_conflict'; end if;
  if next_phase in ('issue','verify') then
    if private.recovery_cancel_due_185(c) then
      next_phase:='cancel'; due:=clock_timestamp();
    else due:=least(due,c.expires_at); end if;
  end if;
  update private.recovery_cases_185 set phase=next_phase,notice=c.notice,
    next_attempt_at=due,lease_id=null,lease_until=null where id=c.id returning * into c;
  result:=private.recovery_status_185(c)||jsonb_build_object('phase',c.phase);
  update private.recovery_attempts_185 set outcome=p_outcome,receipt=result,reported_at=clock_timestamp()
    where request_id=p_request;
  if p_outcome not in ('retry','waiting') or next_phase<>p_phase then
    insert into private.progression_audit(school_id,actor_id,event,details)
      values(c.school_id,c.actor_id,'recovery_provider',jsonb_build_object(
        'caseId',c.id,'phase',p_phase,'outcome',p_outcome,'nextPhase',next_phase));
  end if;
  return result;
end $$;

create function public.service_lease_recovery_185(p_request uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.lease_recovery_185(p_request)
$$;
create function public.service_report_recovery_185(p_case uuid,p_request uuid,p_phase text,p_outcome text,p_subject uuid)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.report_recovery_185(p_case,p_request,p_phase,p_outcome,p_subject)
$$;

revoke all on function private.recovery_member_185(uuid,uuid,text),
  private.recovery_status_185(private.recovery_cases_185),
  private.recovery_cancel_due_185(private.recovery_cases_185)
  from public,anon,authenticated,service_role;
revoke all on function private.staff_recovery_185(uuid,uuid,uuid,uuid,text,uuid,boolean,uuid),
  private.recovery_eligible_185(uuid,uuid,uuid),public.service_recovery_eligible_185(uuid,uuid,uuid),
  private.lease_recovery_185(uuid),private.report_recovery_185(uuid,uuid,text,text,uuid),
  public.service_open_recovery_185(uuid,uuid,uuid,uuid,uuid,boolean),
  public.service_recovery_status_185(uuid,uuid,uuid,uuid),
  public.service_cancel_recovery_185(uuid,uuid,uuid,uuid,uuid),
  public.service_lease_recovery_185(uuid), public.service_report_recovery_185(uuid,uuid,text,text,uuid)
  from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.staff_recovery_185(uuid,uuid,uuid,uuid,text,uuid,boolean,uuid),
  private.recovery_eligible_185(uuid,uuid,uuid),public.service_recovery_eligible_185(uuid,uuid,uuid),
  private.lease_recovery_185(uuid),private.report_recovery_185(uuid,uuid,text,text,uuid),
  public.service_open_recovery_185(uuid,uuid,uuid,uuid,uuid,boolean),
  public.service_recovery_status_185(uuid,uuid,uuid,uuid),
  public.service_cancel_recovery_185(uuid,uuid,uuid,uuid,uuid),
  public.service_lease_recovery_185(uuid), public.service_report_recovery_185(uuid,uuid,text,text,uuid)
  to service_role;
commit;
