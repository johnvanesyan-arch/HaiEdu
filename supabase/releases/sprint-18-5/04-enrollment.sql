-- Local candidate after 01 and 03. A pending intent is the durable work item.
-- All ordinary invitation grants still pass the unchanged 14B validator.
begin;
alter table private.placement_subject_intents
  add column approved_by uuid references public.profiles(id),
  add column last_checked_at timestamptz,
  -- An independently reviewed invitation enrollment keeps its original
  -- authority. This private backlink never reissues the invitation or grant.
  add column legacy_enrollment_id uuid unique references public.institutional_class_enrollments(id),
  add constraint mapped_intent_terminal_185 check (legacy_enrollment_id is null or
    (status in ('fulfilled','ended') and approved_by is not null));
create index pending_intent_queue_185 on private.placement_subject_intents
  (school_id,academic_year_id,subject_id,last_checked_at nulls first,id) where status='pending';

alter table public.institutional_class_enrollments
  add column placement_intent_id uuid references private.placement_subject_intents(id),
  add column predecessor_id uuid references public.institutional_class_enrollments(id),
  alter column invitation_id drop not null,
  add constraint enrollment_one_authority_185 check (
    (invitation_id is null) <> (placement_intent_id is null)
    and (predecessor_id is null or placement_intent_id is not null)
  );
create unique index enrollment_one_live_intent_185 on public.institutional_class_enrollments(placement_intent_id)
  where placement_intent_id is not null and status='active';
create unique index enrollment_one_original_185 on public.institutional_class_enrollments(placement_intent_id)
  where placement_intent_id is not null and predecessor_id is null;
create unique index enrollment_one_successor_185 on public.institutional_class_enrollments(predecessor_id)
  where predecessor_id is not null;
create or replace trigger validate_institutional_enrollment_14b
  before insert or update on public.institutional_class_enrollments for each row
  when (new.invitation_id is not null)
  execute function public.validate_institutional_enrollment_14b();

-- A late placement needs an explicit school decision for each subject. Neither
-- an invitation nor school-class membership is a blanket enrollment authority.
create function public.service_approve_placement_subject_185(
  p_actor uuid,p_session uuid,p_school uuid,p_placement uuid,p_subject uuid
) returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  place private.school_placements%rowtype;
  intent private.placement_subject_intents%rowtype;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  select p.* into place from private.school_year_context ctx
    join public.academic_years y on y.school_id=ctx.school_id and y.id=ctx.current_year_id
    join private.school_placements p on p.academic_year_id=y.id and p.school_id=ctx.school_id
    where ctx.school_id=p_school and ctx.enabled and y.status='active'
      and clock_timestamp()::date between y.starts_on and y.ends_on
      and p.id=p_placement and p.ended_at is null
    for share of ctx,y for update of p;
  if not found or not exists(select 1 from public.subjects where id=p_subject) then
    raise exception 'placement_approval_denied';
  end if;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  select * into intent from private.placement_subject_intents where placement_id=p_placement and subject_id=p_subject for update;
  if found then
    if intent.status='ended' then raise exception 'placement_intent_ended'; end if;
    if intent.approved_by is null and place.plan_id is null then raise exception 'placement_approval_denied'; end if;
    perform private.assert_claim_admin_185(p_actor,p_session,p_school);
    return intent.id;
  end if;
  insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id,approved_by)
    values (p_school,place.academic_year_id,p_placement,p_subject,p_actor) returning * into intent;
  insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
    values (p_school,place.plan_id,'placement_subject_approved',p_actor,jsonb_build_object('intentId',intent.id));
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  return intent.id;
end $$;
revoke all on function public.service_approve_placement_subject_185(uuid,uuid,uuid,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.service_approve_placement_subject_185(uuid,uuid,uuid,uuid,uuid) to service_role;

-- An active, published release must actually own a deliverable unit. Validate
-- the grade and subject before deciding whether just a classroom is missing.
create function private.delivery_until_185(p_grade uuid,p_subject uuid,p_program uuid)
returns timestamptz language sql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  select least((sp.effective_to+1)::timestamptz,(r.effective_to+1)::timestamptz,'infinity'::timestamptz)
  from public.subject_programs sp
  join public.subjects s on s.id=sp.subject_id
  join public.curriculum_releases r on r.subject_program_id=sp.id
  join public.curriculum_release_units ru on ru.curriculum_release_id=r.id
  join public.units u on u.id=ru.unit_id and u.subject_program_id=sp.id
  join private.active_curriculum_release_units cl on cl.unit_id=u.id and cl.curriculum_release_id=r.id
  where sp.subject_id=p_subject and sp.grade_id=p_grade and (p_program is null or sp.id=p_program)
    and sp.status='published' and s.status='published' and u.status='published'
    and r.status in ('pilot','production') and r.activated_at is not null
    and btrim(ru.unit_code_snapshot)<>'' and btrim(ru.title_hy_snapshot)<>'' and ru.sequence_order_snapshot>0
    and (sp.effective_from is null or sp.effective_from<=clock_timestamp()::date)
    and (r.effective_from is null or r.effective_from<=clock_timestamp()::date)
    and (sp.effective_to is null or sp.effective_to>=clock_timestamp()::date)
    and (r.effective_to is null or r.effective_to>=clock_timestamp()::date)
  order by sp.id,r.id,u.id limit 1 for share of sp,s,r,ru,u,cl
$$;

-- Lock the exact witnesses and re-evaluate them again at commit. The teacher
-- helper takes the same membership and publication locks as classroom creation.
create type private.delivery_check_185 as (
  reason text,actor_id uuid,student_id uuid,membership_id uuid,school_id uuid,year_id uuid,
  class_id uuid,assignment_id uuid,program_id uuid,valid_until timestamptz,plan_id uuid
);
create function private.check_placement_delivery_185(p_intent uuid)
returns private.delivery_check_185 language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  d private.delivery_check_185;
  i private.placement_subject_intents%rowtype;
  p private.school_placements%rowtype;
  room private.subject_classrooms%rowtype;
  a public.teacher_assignments%rowtype;
  grade uuid; member_until timestamptz; year_end date;
begin
  select * into strict i from private.placement_subject_intents where id=p_intent for update;
  d.school_id:=i.school_id; d.year_id:=i.academic_year_id;
  select y.ends_on into year_end from private.school_year_context ctx
    join public.academic_years y on y.id=ctx.current_year_id and y.school_id=ctx.school_id
    where ctx.school_id=i.school_id and ctx.enabled and y.id=i.academic_year_id
      and y.status='active' and clock_timestamp()::date between y.starts_on and y.ends_on for share;
  if not found then d.reason:='year_inactive'; return d; end if;
  select * into strict p from private.school_placements where id=i.placement_id for share;
  d.plan_id:=p.plan_id; d.student_id:=p.student_id; d.membership_id:=p.student_membership_id;
  if p.ended_at is not null or i.status='ended' then d.reason:='placement_inactive'; return d; end if;
  if p.plan_id is not null then
    select plan.confirmed_by into d.actor_id from private.progression_plans plan
      join private.progression_decisions choice on choice.plan_id=plan.id
      where plan.id=p.plan_id and plan.status='activated' and plan.school_id=i.school_id
        and plan.target_year_id=i.academic_year_id and choice.student_id=p.student_id
        and choice.target_school_class_id=p.school_class_id and choice.staged_at is not null
        and (i.approved_by is not null or i.subject_id=any(choice.subject_ids)) for share;
    if not found then d.reason:='authorization_missing'; return d; end if;
  end if;
  d.actor_id:=coalesce(i.approved_by,d.actor_id);
  if d.actor_id is null then d.reason:='authorization_missing'; return d; end if;
  select grade_id into strict grade from private.school_classes where id=p.school_class_id for share;
  perform 1 from public.profiles pr join auth.users u on u.id=pr.id
    where pr.id=p.student_id and pr.role='student' and pr.account_status='active'
      and u.deleted_at is null and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of pr;
  if not found then d.reason:='student_unavailable'; return d; end if;
  select m.valid_to into member_until from public.institutional_memberships m
    where m.id=p.student_membership_id and m.role='student' and m.status='active'
      and m.school_id=i.school_id and m.person_id=p.student_id and m.valid_from<=clock_timestamp()
      and (m.valid_to is null or m.valid_to>clock_timestamp()) for share;
  if not found then d.reason:='membership_inactive'; return d; end if;
  select * into room from private.subject_classrooms c where c.school_id=i.school_id
    and c.academic_year_id=i.academic_year_id and c.school_class_id=p.school_class_id
    and c.subject_id=i.subject_id and c.grade_id=grade for share;
  d.valid_until:=private.delivery_until_185(grade,i.subject_id,room.subject_program_id);
  if d.valid_until is null then d.reason:='programme_unpublished'; return d; end if;
  if room.class_id is null then d.reason:='classroom_missing'; return d; end if;
  perform 1 from public.classes c where c.id=room.class_id and c.school_id=i.school_id
    and c.academic_year_id=i.academic_year_id and c.grade_id=grade and c.subject_id=i.subject_id and c.teacher_id=room.current_teacher_id and c.is_active for share;
  if not found then d.reason:='classroom_missing'; return d; end if;
  if exists(select 1 from private.teaching_claims where class_id=room.class_id and status='open') then
    d.reason:='teaching_claim_open'; return d;
  end if;
  begin
    a:=private.current_classroom_assignment_185(i.school_id,i.academic_year_id,room.class_id);
  exception when raise_exception then
    if sqlerrm not in ('classroom_teacher_unavailable','classroom_reconciliation_required') then raise; end if;
    d.reason:='teacher_unavailable'; return d;
  end;
  d.valid_until:=least(d.valid_until,(year_end+1)::timestamptz,a.valid_to,member_until);
  if d.valid_until<=clock_timestamp() then d.reason:='membership_inactive'; return d; end if;
  d.class_id:=a.class_id; d.assignment_id:=a.id; d.program_id:=a.subject_program_id;
  return d;
end $$;

create function private.write_placement_enrollment_185(
  p_intent uuid,d private.delivery_check_185,p_actor uuid,p_start timestamptz,p_previous uuid
) returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare enrollment uuid;
begin
  if d.reason is not null then raise exception 'enrollment_not_ready'; end if;
  insert into public.institutional_class_enrollments
    (placement_intent_id,predecessor_id,school_id,academic_year_id,class_id,student_id,student_membership_id,
     teacher_assignment_id,subject_program_id,valid_from,valid_to,created_by)
    values (p_intent,p_previous,d.school_id,d.year_id,d.class_id,d.student_id,d.membership_id,
            d.assignment_id,d.program_id,p_start,d.valid_until,p_actor) returning id into enrollment;
  update private.placement_subject_intents set status='fulfilled',reason=null,last_checked_at=clock_timestamp()
    where id=p_intent;
  insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
    values (d.school_id,d.plan_id,case when p_previous is null then 'subject_enrolled' else 'subject_reassigned' end,
      p_actor,jsonb_build_object('intentId',p_intent,'enrollmentId',enrollment,'previousEnrollmentId',p_previous,
                                'assignmentId',d.assignment_id,'effectiveAt',p_start));
  return enrollment;
end $$;

-- Both the normal approval path and a staged plan mark the target class for
-- reconciliation. When the class does not yet exist, 03 queues it on creation.
create function private.queue_placement_subject_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  update private.classroom_reconciliation q set pending=true
    from private.subject_classrooms room,private.school_placements p
    where room.class_id=q.class_id and room.school_id=new.school_id
      and p.id=new.placement_id and p.school_class_id=room.school_class_id
      and room.subject_id=new.subject_id;
  return new;
end $$;
create trigger queue_placement_subject_185 after insert on private.placement_subject_intents
  for each row when (new.status='pending') execute function private.queue_placement_subject_185();

-- Service worker accepts no actor, student, assignment, release or exception
-- override. Re-read the approved intentions, even for retried or stale jobs.
create function public.service_reconcile_placement_subjects_185(
  p_school uuid,p_year uuid,p_school_class uuid,p_subject uuid,p_limit integer default 50
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  i record; d private.delivery_check_185; checked integer:=0; enrolled integer:=0;
  remaining boolean; room_id uuid;
begin
  if p_limit is null or p_limit not between 1 and 100 then raise exception 'enrollment_limit_invalid'; end if;
  perform 1 from private.school_year_context ctx
    join public.academic_years y on y.id=ctx.current_year_id and y.school_id=ctx.school_id
    join private.school_classes g on g.school_id=ctx.school_id and g.academic_year_id=y.id
    where ctx.school_id=p_school and ctx.enabled and ctx.current_year_id=p_year
      and y.status='active' and clock_timestamp()::date between y.starts_on and y.ends_on
      and g.id=p_school_class for share;
  if not found then raise exception 'enrollment_scope_unavailable'; end if;
  select r.class_id into room_id from private.subject_classrooms r
    where r.school_class_id=p_school_class and r.subject_id=p_subject for share;
  perform 1 from private.classroom_reconciliation where class_id=room_id for update;
  for i in
    select intent.id,intent.reason from private.placement_subject_intents intent
    join private.school_placements p on p.id=intent.placement_id
    where intent.school_id=p_school and intent.academic_year_id=p_year and p.school_class_id=p_school_class
      and intent.subject_id=p_subject and intent.status='pending'
    order by intent.last_checked_at nulls first,intent.id limit p_limit for update of intent skip locked for share of p skip locked
  loop
    checked:=checked+1;
    d:=private.check_placement_delivery_185(i.id);
    if d.reason is null and exists(
      select 1 from public.institutional_class_enrollments e
      where e.class_id=d.class_id and e.student_id=d.student_id and
        (e.status='active' or e.placement_intent_id=i.id or e.invitation_id is not null)
    ) then d.reason:='enrollment_conflict'; end if;
    if d.reason is null then
      perform private.write_placement_enrollment_185(i.id,d,d.actor_id,clock_timestamp(),null);
      enrolled:=enrolled+1;
    else
      update private.placement_subject_intents set reason=d.reason,last_checked_at=clock_timestamp() where id=i.id;
      if d.reason is distinct from i.reason and d.actor_id is not null then
        insert into private.progression_audit(school_id,plan_id,event,actor_id,details)
          values(p_school,d.plan_id,'subject_pending',d.actor_id,jsonb_build_object('intentId',i.id,'reason',d.reason));
      end if;
    end if;
  end loop;
  select exists(
    select 1 from private.placement_subject_intents intent join private.school_placements p on p.id=intent.placement_id
    where p.school_class_id=p_school_class and intent.subject_id=p_subject and intent.status='pending'
  ) into remaining;
  update private.classroom_reconciliation set pending=remaining where class_id=room_id and pending<>remaining;
  return jsonb_build_object('checked',checked,'enrolled',enrolled,'pending',remaining);
end $$;
revoke all on function public.service_reconcile_placement_subjects_185(uuid,uuid,uuid,uuid,integer)
  from public,anon,authenticated;
grant execute on function public.service_reconcile_placement_subjects_185(uuid,uuid,uuid,uuid,integer) to service_role;

-- A changed placement is a new record. A revoked or transferred intent
-- cannot be rebound to another student, subject or classroom.
create function private.guard_placement_scope_185() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if tg_table_name='school_placements' then
    -- PostgreSQL computes the generated role after BEFORE ROW triggers.
    if (to_jsonb(new)-array['ended_at','membership_role']) is distinct from
         (to_jsonb(old)-array['ended_at','membership_role'])
       or (old.ended_at is not null and old.ended_at is distinct from new.ended_at)
    then raise exception 'placement_scope_immutable'; end if;
  elsif (to_jsonb(new)-array['status','reason','last_checked_at'])
         is distinct from (to_jsonb(old)-array['status','reason','last_checked_at'])
    or (old.status='ended' and new.status<>'ended')
    or (old.status='fulfilled' and new.status='pending')
  then raise exception 'placement_scope_immutable'; end if;
  return new;
end $$;
create trigger placement_scope_185 before update on private.school_placements
  for each row execute function private.guard_placement_scope_185();
create trigger intent_scope_185 before update on private.placement_subject_intents
  for each row execute function private.guard_placement_scope_185();

-- Do not edit an assignment in-place on an enrollment. Session evidence and
-- assignment-bound recipients keep the previous enrollment ID permanently.
create or replace function private.reassign_subject_enrollments_185(
  p_school uuid,p_class uuid,p_from uuid,p_to uuid,p_actor uuid,p_effective timestamptz
) returns void language plpgsql set search_path=pg_catalog,pg_temp as $$
declare
  e public.institutional_class_enrollments%rowtype;
  intent_id uuid;
  d private.delivery_check_185;
begin
  if not exists(select 1 from private.subject_classrooms r
                where r.school_id=p_school and r.class_id=p_class and r.current_assignment_id=p_to)
     or not private.active_school_admin_14b(p_actor,p_school) then raise exception 'enrollment_handover_denied'; end if;
  for e in select * from public.institutional_class_enrollments
      where school_id=p_school and class_id=p_class and status='active' order by student_id for update
  loop
    intent_id:=e.placement_intent_id;
    if intent_id is null then
      select i.id into intent_id from private.placement_subject_intents i
        join private.school_placements p on p.id=i.placement_id
        where i.legacy_enrollment_id=e.id and i.status='fulfilled' and i.school_id=p_school
          and p.student_id=e.student_id and p.student_membership_id=e.student_membership_id
          and e.invitation_id is not null for update of i;
    end if;
    if intent_id is null or e.teacher_assignment_id<>p_from
       or e.valid_from>=p_effective or e.valid_to<=p_effective
       or exists(select 1 from public.learning_sessions where school_id=p_school and class_id=p_class
                 and student_id=e.student_id and status='active' for share)
    then raise exception 'enrollment_handover_review_required'; end if;
    d:=private.check_placement_delivery_185(intent_id);
    if d.reason is not null or d.assignment_id is distinct from p_to or d.class_id is distinct from p_class
      or d.student_id is distinct from e.student_id or d.program_id is distinct from e.subject_program_id
    then raise exception 'enrollment_handover_review_required'; end if;
    -- A handover changes responsibility, never the approved access window.
    d.valid_until:=least(d.valid_until,e.valid_to);
    update public.institutional_class_enrollments
      set status='ended',valid_to=p_effective,ended_by=p_actor,end_reason='transfer' where id=e.id;
    perform private.write_placement_enrollment_185(intent_id,d,p_actor,p_effective,e.id);
  end loop;
end $$;

create function private.guard_placement_enrollment_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if tg_op='UPDATE' and (old.placement_intent_id is not null or new.placement_intent_id is not null or exists(
      select from private.placement_subject_intents i join private.school_year_context x on x.school_id=i.school_id
      where i.legacy_enrollment_id=old.id and x.enabled)) then
    if (to_jsonb(old)-array['status','valid_to','ended_by','end_reason'])
       is distinct from (to_jsonb(new)-array['status','valid_to','ended_by','end_reason'])
       or old.status<>'active' or new.status='active' or new.valid_to is null
    then raise exception 'enrollment_identity_immutable'; end if;
  end if;
  return new;
end $$;
create trigger guard_placement_enrollment_185 before update on public.institutional_class_enrollments
  for each row execute function private.guard_placement_enrollment_185();

-- A completed transfer has an exact same-student successor. Any other end is
-- terminal for this intent, including an end from an older membership service.
create function private.validate_placement_enrollment_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare d private.delivery_check_185; intent_id uuid:=new.placement_intent_id;
begin
  if new.status<>'active' then
    if intent_id is null then
      select id into intent_id from private.placement_subject_intents where legacy_enrollment_id=new.id;
      if not found then return null; end if;
    end if;
    if not exists(select 1 from public.institutional_class_enrollments e
                  where e.predecessor_id=new.id and e.placement_intent_id=intent_id) then
      update private.placement_subject_intents set status='ended',reason=null where id=intent_id and status<>'ended';
    end if;
    return null;
  end if;
  d:=private.check_placement_delivery_185(new.placement_intent_id);
  if d.reason is not null
    or row(d.school_id,d.year_id,d.student_id,d.membership_id,d.class_id,d.assignment_id,d.program_id)
       is distinct from row(new.school_id,new.academic_year_id,new.student_id,new.student_membership_id,
                            new.class_id,new.teacher_assignment_id,new.subject_program_id)
    or new.valid_to is null or new.valid_to>d.valid_until or new.valid_to<=clock_timestamp()
    or new.valid_from>clock_timestamp()
    or not exists(select 1 from private.placement_subject_intents where id=new.placement_intent_id and status='fulfilled')
    or (new.predecessor_id is not null and not exists(
      select 1 from public.institutional_class_enrollments old_enrollment
        where old_enrollment.id=new.predecessor_id and old_enrollment.status='ended'
          and (old_enrollment.placement_intent_id=new.placement_intent_id
            or exists(select from private.placement_subject_intents i
              where i.id=new.placement_intent_id and i.legacy_enrollment_id=old_enrollment.id))
          and (old_enrollment.school_id,old_enrollment.academic_year_id,old_enrollment.class_id,
            old_enrollment.student_id,old_enrollment.student_membership_id,old_enrollment.subject_program_id)
            = (new.school_id,new.academic_year_id,new.class_id,new.student_id,new.student_membership_id,new.subject_program_id)
          and old_enrollment.teacher_assignment_id<>new.teacher_assignment_id
          and old_enrollment.end_reason='transfer' and old_enrollment.valid_to=new.valid_from))
  then raise exception 'enrollment_commit_rejected'; end if;
  return null;
end $$;
create constraint trigger validate_placement_enrollment_185
  after insert or update on public.institutional_class_enrollments deferrable initially deferred
  for each row when (new.placement_intent_id is not null or new.status<>'active')
  execute function private.validate_placement_enrollment_185();

-- Parents already lock the affected rows before changing them. An earlier
-- delivery takes shared locks on those same rows, so a later termination
-- sees its enrollment. Deferred assignment closure allows the handover hook
-- to transfer exactly the old roster before invalidating old access.
create function private.end_placement_access_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior jsonb:=to_jsonb(old);
  changed_id uuid:=(prior->>'id')::uuid;
  affected_school uuid:=(prior->>'school_id')::uuid;
  at_time timestamptz:=clock_timestamp();
begin
  if tg_table_name='placement_subject_intents' then
    -- Never scan a school's roster for an already closed individual grant.
    update public.institutional_class_enrollments set status='ended',end_reason='administrative',
      valid_to=greatest(valid_from+interval '1 microsecond',least(at_time,valid_to))
      where (placement_intent_id=changed_id or (id=(prior->>'legacy_enrollment_id')::uuid and exists(
        select from private.school_year_context where school_id=affected_school and enabled))) and status='active';
    return null;
  elsif tg_table_name='school_placements' then
    update private.placement_subject_intents set status='ended',reason=null
      where placement_id=changed_id and status='pending';
  end if;
  update public.institutional_class_enrollments e
    set status='ended',end_reason=case when tg_table_name in ('academic_years','school_year_context')
      then 'year_end' else 'administrative' end,valid_to=greatest(e.valid_from+interval '1 microsecond',least(at_time,e.valid_to))
    from private.placement_subject_intents i,public.teacher_assignments a,public.institutional_memberships tm
    where e.status='active' and (e.placement_intent_id=i.id or
        (e.id=i.legacy_enrollment_id and exists(select from private.school_year_context ctx
          where ctx.school_id=i.school_id and (ctx.enabled or tg_table_name='school_year_context'))))
      and e.teacher_assignment_id=a.id
      and tm.id=a.teacher_membership_id and (affected_school is null or e.school_id=affected_school)
      and case tg_table_name
        when 'school_placements' then i.placement_id=changed_id
        when 'teacher_assignments' then e.teacher_assignment_id=changed_id
        when 'teacher_subject_authorizations' then i.subject_id=(prior->>'subject_id')::uuid
          and a.teacher_membership_id=(prior->>'teacher_membership_id')::uuid
        when 'institutional_memberships' then e.student_membership_id=changed_id or tm.id=changed_id
        when 'profiles' then e.student_id=changed_id or tm.person_id=changed_id
        when 'classes' then e.class_id=changed_id
        when 'academic_years' then e.academic_year_id=changed_id
        when 'school_year_context' then e.academic_year_id=(prior->>'current_year_id')::uuid
        else false end;
  return null;
end $$;
create trigger close_subject_intent_185 after update on private.placement_subject_intents for each row
  when (old.status='fulfilled' and new.status='ended') execute function private.end_placement_access_185();
create trigger close_placement_185 after update on private.school_placements for each row
  when (old.ended_at is null and new.ended_at is not null) execute function private.end_placement_access_185();
create trigger close_membership_185 after update on public.institutional_memberships for each row
  when (old.status='active' and (new.status<>'active' or new.valid_to<=clock_timestamp()))
  execute function private.end_placement_access_185();
create trigger close_authorization_185 after update on public.teacher_subject_authorizations for each row
  when (old.status='active' and (new.status<>'active' or new.valid_to<=clock_timestamp()))
  execute function private.end_placement_access_185();
create constraint trigger close_assignment_185 after update on public.teacher_assignments
  deferrable initially deferred for each row
  when (old.status='active' and (new.status<>'active' or new.valid_to<=clock_timestamp()))
  execute function private.end_placement_access_185();
create trigger close_profile_185 after update on public.profiles for each row
  when (old.account_status='active' and (new.account_status<>'active' or new.role<>old.role))
  execute function private.end_placement_access_185();
create trigger close_class_185 after update on public.classes for each row
  when (old.is_active and not new.is_active) execute function private.end_placement_access_185();
create trigger close_year_185 after update on public.academic_years for each row
  when (old.status='active' and new.status<>'active') execute function private.end_placement_access_185();
create trigger close_context_185 after update on private.school_year_context for each row
  when (old.enabled and (not new.enabled or new.current_year_id<>old.current_year_id))
  execute function private.end_placement_access_185();

revoke all on function private.delivery_until_185(uuid,uuid,uuid),
  private.check_placement_delivery_185(uuid),
  private.write_placement_enrollment_185(uuid,private.delivery_check_185,uuid,timestamptz,uuid),
  private.queue_placement_subject_185(),
  private.reassign_subject_enrollments_185(uuid,uuid,uuid,uuid,uuid,timestamptz),
  private.guard_placement_scope_185(),
  private.guard_placement_enrollment_185(),
  private.validate_placement_enrollment_185(),
  private.end_placement_access_185()
  from public,anon,authenticated,service_role;
commit;
