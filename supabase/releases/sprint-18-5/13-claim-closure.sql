-- After 09. An open teaching dispute cannot carry over a lost entitlement.
-- Keep the case and its prior audit. A system closure is never a human decision.
begin;

alter table private.teaching_claims
  add column eligibility_until timestamptz,
  drop constraint teaching_claim_actor_185,
  drop constraint teaching_claim_once_185,
  add constraint teaching_claim_actor_185 check (
    (status='open')=(decided_by is null) or
    (status='superseded' and decided_by is null and
      resolution_reason is not distinct from 'eligibility_ended'));
alter table private.progression_audit
  alter column actor_id drop not null,
  add constraint progression_event_actor_185 check (actor_id is not null or
    (event='teaching_claim_superseded' and details->>'source' is not distinct from 'lifecycle'
      and details ? 'caseId' and details ? 'assignmentId'));
-- Existing, decided retain/correction requests still replay their decision.
-- A new authorization after automatic closure gets its own case ID.
create unique index teaching_claim_once_185 on private.teaching_claims(class_id,assignment_id,requester_membership_id)
  where status<>'superseded';
create index teaching_claim_expiry_185 on private.teaching_claims(eligibility_until,id) where status='open';
create index teaching_claim_requester_185 on private.teaching_claims(requester_membership_id) where status='open';
create index teaching_claim_assignment_185 on private.teaching_claims(assignment_id) where status='open';

-- Compare both parties to the exact classroom and assignment. No name lookup,
-- permission grant or replacement teacher selection. A concurrent administrator
-- who holds the claim lock makes a conflicting lifecycle write fail atomically.
create function private.recheck_claim_185(p_case uuid) returns boolean
language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  claim private.teaching_claims;
  deadline timestamptz;
  ts timestamptz;
begin
  select * into claim from private.teaching_claims where id=p_case and status='open' for update nowait;
  if not found then return false; end if;
  ts:=clock_timestamp();
  select least((y.ends_on+1)::timestamptz,a.valid_to,
               incumbent.valid_to,requester.valid_to,ig.valid_to,rg.valid_to)
    into deadline
    from private.subject_classrooms r
    join private.school_year_context ctx on ctx.school_id=r.school_id and ctx.current_year_id=r.academic_year_id
    join public.academic_years y on y.id=r.academic_year_id and y.school_id=r.school_id
    join public.classes c on c.id=r.class_id and c.teacher_id=r.current_teacher_id and c.is_active
    join public.teacher_assignments a on a.id=r.current_assignment_id and a.class_id=r.class_id
      and a.school_id=r.school_id and a.academic_year_id=y.id and a.subject_program_id=r.subject_program_id
    join public.institutional_memberships incumbent on incumbent.id=a.teacher_membership_id
      and incumbent.person_id=r.current_teacher_id and incumbent.school_id=r.school_id
    join public.institutional_memberships requester on requester.id=claim.requester_membership_id
      and requester.school_id=r.school_id
    join public.profiles ip on ip.id=incumbent.person_id and ip.role='teacher' and ip.account_status='active'
    join public.profiles rp on rp.id=requester.person_id and rp.role='teacher' and rp.account_status='active'
    join public.teacher_subject_authorizations ig on ig.teacher_membership_id=incumbent.id
      and ig.school_id=r.school_id and ig.subject_id=r.subject_id
    join public.teacher_subject_authorizations rg on rg.teacher_membership_id=requester.id
      and rg.school_id=r.school_id and rg.subject_id=r.subject_id
    where r.class_id=claim.class_id and r.school_id=claim.school_id and y.id=claim.academic_year_id
      and ctx.enabled and y.status='active' and ts::date between y.starts_on and y.ends_on
      and a.id=claim.assignment_id and a.status='active' and a.valid_from<=ts and a.valid_to>ts
      and incumbent.role='teacher' and requester.role='teacher'
      and incumbent.status='active' and requester.status='active'
      and incumbent.valid_from<=ts and requester.valid_from<=ts
      and ig.status='active' and rg.status='active' and ig.valid_from<=ts and rg.valid_from<=ts;
  if deadline>ts then
    update private.teaching_claims set eligibility_until=deadline
      where id=p_case and eligibility_until is distinct from deadline;
    return false;
  end if;
  update private.teaching_claims set status='superseded',decided_at=ts,resolution_reason='eligibility_ended'
    where id=p_case;
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(claim.school_id,'teaching_claim_superseded',null,jsonb_build_object(
      'source','lifecycle','caseId',p_case,'classId',claim.class_id,'assignmentId',claim.assignment_id,
      'cause','eligibility_ended'));
  -- Only a still-current group needs its pending students rechecked.
  update private.classroom_reconciliation q set pending=true,revision=q.revision+1
    from private.school_year_context ctx join public.academic_years y on y.id=ctx.current_year_id
    where q.class_id=claim.class_id and q.school_id=claim.school_id and ctx.school_id=q.school_id
      and ctx.enabled and ctx.current_year_id=claim.academic_year_id and y.status='active';
  return true;
end $$;

create function private.recheck_affected_claims_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  scope jsonb;
  target uuid;
  school uuid;
  candidate uuid;
begin
  if tg_op='INSERT' then
    if private.recheck_claim_185(new.id) then raise exception 'teaching_claim_changed'; end if;
    return null;
  end if;
  scope:=to_jsonb(old);
  target:=(scope->>'id')::uuid;
  school:=(scope->>'school_id')::uuid;
  if tg_table_name='teacher_assignments' and not exists(
    select from private.subject_classrooms where current_assignment_id=target
  ) then
    -- 03 owns a deliberate handover and supersedes competing cases itself.
    return null;
  end if;
  for candidate in
    select c.id from private.teaching_claims c
      join private.subject_classrooms r on r.class_id=c.class_id
      join public.teacher_assignments a on a.id=c.assignment_id
      join public.institutional_memberships m on m.id=c.requester_membership_id
      where c.status='open' and (school is null or c.school_id=school)
        and case tg_table_name
          when 'academic_years' then c.academic_year_id=target
          when 'school_year_context' then c.academic_year_id=(scope->>'current_year_id')::uuid
          when 'teacher_assignments' then c.assignment_id=target
          when 'classes' then c.class_id=target
          when 'profiles' then target in (m.person_id,r.current_teacher_id)
          when 'institutional_memberships' then target in (m.id,a.teacher_membership_id)
          when 'teacher_subject_authorizations' then r.subject_id=(scope->>'subject_id')::uuid
            and (scope->>'teacher_membership_id')::uuid in (m.id,a.teacher_membership_id)
          else false end
      order by c.id
  loop
    perform private.recheck_claim_185(candidate);
  end loop;
  return null;
end $$;

create trigger teaching_claim_deadline_185 after insert on private.teaching_claims
  for each row when (new.status='open') execute function private.recheck_affected_claims_185();
create trigger teaching_claim_year_185 after update of status,starts_on,ends_on on public.academic_years
  for each row when (old.status='active') execute function private.recheck_affected_claims_185();
create trigger teaching_claim_switch_185 after update of current_year_id,enabled on private.school_year_context
  for each row when (old.enabled) execute function private.recheck_affected_claims_185();
-- A deliberate handover ends the incumbent before writing the successor
-- and the human decision. Observe the completed transition at commit.
create constraint trigger teaching_claim_assignment_ended_185 after update on public.teacher_assignments
  deferrable initially deferred
  for each row when (old.status='active') execute function private.recheck_affected_claims_185();
create trigger teaching_claim_class_185 after update of is_active on public.classes
  for each row when (old.is_active and not new.is_active) execute function private.recheck_affected_claims_185();
create trigger teaching_claim_account_185 after update of account_status,role on public.profiles
  for each row when (old.role='teacher' and (new.account_status<>'active' or new.role<>'teacher'))
  execute function private.recheck_affected_claims_185();
create trigger teaching_claim_member_185 after update of status,valid_from,valid_to on public.institutional_memberships
  for each row when (old.role='teacher' and old.status='active') execute function private.recheck_affected_claims_185();
create trigger teaching_claim_grant_185 after update of status,valid_from,valid_to on public.teacher_subject_authorizations
  for each row when (old.status='active') execute function private.recheck_affected_claims_185();

-- A fixed end time can pass with no database writes. Let the internal schedule
-- recheck one indexed deadline per transaction, skipping another worker's case.
create or replace function private.expire_one_claim_185() returns boolean
language plpgsql set search_path=pg_catalog,pg_temp as $$
declare candidate uuid;
begin
  select id into candidate from private.teaching_claims
    where status='open' and eligibility_until<=statement_timestamp()
    order by eligibility_until,id limit 1 for update skip locked;
  if not found then return false; end if;
  perform private.recheck_claim_185(candidate);
  return true;
exception when lock_not_available then return false;
end $$;
revoke all on function private.recheck_claim_185(uuid),private.recheck_affected_claims_185(),
  private.expire_one_claim_185() from public,anon,authenticated,service_role;

-- Initialize existing open cases against the same witnesses as new ones.
do $$ declare candidate uuid; begin
  for candidate in select id from private.teaching_claims where status='open' order by id loop
    perform private.recheck_claim_185(candidate);
  end loop;
end $$;
commit;
