-- Local candidate after Sprint 18.5. The existing invitation is the single
-- classroom grant. In an enabled year, the administrator must also approve
-- the student's exact placement and subject before redemption.
begin;
create table private.beta_admissions_19 (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  year_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  group_id uuid not null,
  assignment_id uuid not null references public.teacher_assignments(id),
  approver_id uuid not null references public.profiles(id),
  approver_membership_id uuid not null,
  binding jsonb not null,
  approved_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  cancelled_at timestamptz,
  consumed_at timestamptz,
  enrollment_id uuid unique references public.institutional_class_enrollments(id),
  foreign key (group_id,school_id,year_id) references private.school_classes(id,school_id,academic_year_id),
  foreign key (class_id,school_id,year_id) references private.subject_classrooms(class_id,school_id,academic_year_id),
  foreign key (approver_membership_id,school_id) references public.institutional_memberships(id,school_id),
  check (expires_at>approved_at),
  check ((consumed_at is null)=(enrollment_id is null)),
  check (cancelled_at is null or consumed_at is null)
);
create unique index beta_pending_admission_19 on private.beta_admissions_19(school_id,student_id,class_id)
  where cancelled_at is null and consumed_at is null;
alter table private.beta_admissions_19 enable row level security;
revoke all on private.beta_admissions_19 from public,anon,authenticated,service_role;
create unique index beta_admission_request_19 on private.progression_audit(school_id,(details->>'requestId'))
  where event='admission_decision';

-- No lookup of a foreign school's roster or global account directory. An
-- operator supplies the permanent ID from the verified external school record.
-- A typo cannot create or disclose an account. No name or address is accepted.
create function private.beta_admission_binding_19(
  s uuid,approver uuid,student uuid,grp uuid,room uuid
) returns jsonb language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  link private.subject_classrooms;
  seat private.school_placements;
  assignment public.teacher_assignments;
  admin_member uuid;
  publications jsonb;
  delivery_until timestamptz;
begin
  select m.id into admin_member from public.institutional_memberships m
    join public.profiles p on p.id=m.person_id and p.role='school_admin' and p.account_status='active'
    join auth.users u on u.id=p.id and u.deleted_at is null and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
    where m.school_id=s and m.person_id=approver and m.role='school_admin' and m.status='active'
      and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
    for share of m,p;
  if not found then raise exception 'admission_unavailable' using errcode='42501'; end if;
  select c.* into link from private.subject_classrooms c join private.school_year_context ctx
    on ctx.school_id=c.school_id and ctx.enabled and ctx.current_year_id=c.academic_year_id
    where c.school_id=s and c.school_class_id=grp and c.class_id=room for share;
  if not found or exists(select from private.teaching_claims where class_id=room and status='open')
    or exists(select from private.progression_plans where school_id=s and source_year_id=link.academic_year_id
      and status in ('confirmed','staged')) then raise exception 'admission_unavailable' using errcode='42501'; end if;
  assignment:=private.current_classroom_assignment_185(s,link.academic_year_id,room);
  select * into seat from private.school_placements where school_id=s and academic_year_id=link.academic_year_id
    and student_id=student and ended_at is null for share;
  if (seat.id is not null and (seat.school_class_id<>grp or exists(
        select from private.placement_subject_intents where placement_id=seat.id and subject_id=link.subject_id)))
    or (seat.id is null and exists(select from private.school_placements where school_id=s
      and academic_year_id=link.academic_year_id and student_id=student))
    then raise exception 'admission_unavailable' using errcode='42501'; end if;
  -- Bind every currently deliverable unit. A new release between review and
  -- redemption requires a new approval. No first-programme fallback.
  with releases as materialized (
    select r.id rel,least((sp.effective_to+1)::timestamptz,(r.effective_to+1)::timestamptz,
      assignment.valid_to) until_time,
      r.activated_at<=clock_timestamp() and r.release_number>0 and btrim(sub.name_hy)<>'' ready
    from public.subject_programs sp join public.subjects sub on sub.id=sp.subject_id and sub.status='published'
    join public.curriculum_releases r on r.subject_program_id=sp.id and r.status in ('pilot','production')
    where sp.id=link.subject_program_id and sp.grade_id=link.grade_id and sp.subject_id=link.subject_id
      and sp.status='published' and (sp.effective_from is null or sp.effective_from<=clock_timestamp()::date)
      and (sp.effective_to is null or sp.effective_to>=clock_timestamp()::date)
      and (r.effective_from is null or r.effective_from<=clock_timestamp()::date)
      and (r.effective_to is null or r.effective_to>=clock_timestamp()::date)
    for share of sp,sub,r
  ), units as materialized (
    select r.rel,ru.unit_id unit,btrim(ru.unit_code_snapshot)<>'' and btrim(ru.title_hy_snapshot)<>''
      and ru.sequence_order_snapshot>0 complete
    from releases r join public.curriculum_release_units ru on ru.curriculum_release_id=r.rel for share of ru
  ), active as (
    select u.rel,u.unit from units u
    join public.units item on item.id=u.unit and item.subject_program_id=link.subject_program_id and item.status='published'
    join private.active_curriculum_release_units a on a.unit_id=u.unit and a.curriculum_release_id=u.rel
    for share of item,a
  )
  select jsonb_agg(jsonb_build_array(r.rel,u.unit) order by r.rel,u.unit),min(r.until_time)
    into publications,delivery_until from releases r left join units u on u.rel=r.rel
    left join active a on a.rel=r.rel and a.unit=u.unit
    having bool_and((r.ready and u.complete and a.unit is not null) is true)
      and count(*)=count(distinct u.unit);
  if publications is null then raise exception 'admission_unavailable' using errcode='42501'; end if;
  return jsonb_build_object('schoolId',s,'yearId',link.academic_year_id,'classId',room,'groupId',grp,
    'studentId',student,'placementId',seat.id,'subjectId',link.subject_id,'programmeId',link.subject_program_id,
    'assignmentId',assignment.id,'assignmentUntil',assignment.valid_to,'deliveryUntil',delivery_until,
    'approverMembershipId',admin_member,
    'releaseUnits',publications);
end $$;

create function public.service_beta_admission_19(
  p_actor uuid,p_session uuid,p_school uuid,p_action text,p_fields jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  student uuid; grp uuid; room uuid; req uuid;
  proposal jsonb; binding jsonb; revision text; payload text;
  approval private.beta_admissions_19;
  response jsonb; prior jsonb;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  if p_action is null or p_action not in ('preview','approve','cancel')
    or jsonb_typeof(p_fields) is distinct from 'object' or octet_length(p_fields::text)>768
    then raise exception 'admission_invalid' using errcode='22023'; end if;
  if p_action<>'cancel' then
    student:=(p_fields->>'studentId')::uuid;
    grp:=(p_fields->>'groupId')::uuid;
    room:=(p_fields->>'classId')::uuid;
    proposal:=jsonb_build_object('studentId',student,'groupId',grp,'classId',room);
    if student is null or grp is null or room is null then raise exception 'admission_invalid' using errcode='22023'; end if;
  end if;
  if p_action='preview' then
    if p_fields<>proposal then raise exception 'admission_invalid' using errcode='22023'; end if;
  else
    req:=(p_fields->>'requestId')::uuid;
    if req is null or (p_action='approve' and ((p_fields->>'revision' ~ '^[a-f0-9]{64}$') is not true
      or p_fields<>proposal||jsonb_build_object('revision',p_fields->>'revision','requestId',req)))
      or (p_action='cancel' and ((p_fields->>'admissionId') is null or
         p_fields<>jsonb_build_object('admissionId',(p_fields->>'admissionId')::uuid,'requestId',req)))
      then raise exception 'admission_invalid' using errcode='22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
    perform private.assert_claim_admin_185(p_actor,p_session,p_school);
    payload:=private.mapping_digest_185(jsonb_build_array(p_actor,p_school,p_action,p_fields));
    select details into prior from private.progression_audit where school_id=p_school
      and event='admission_decision' and details->>'requestId'=req::text;
    if found then
      if prior->>'payload'<>payload then raise exception 'admission_conflict'; end if;
      return prior->'result';
    end if;
  end if;
  if p_action='cancel' then
    update private.beta_admissions_19 set cancelled_at=clock_timestamp()
      where school_id=p_school and id=(p_fields->>'admissionId')::uuid and consumed_at is null and cancelled_at is null
      returning * into approval;
    if not found then raise exception 'admission_unavailable' using errcode='42501'; end if;
    response:=jsonb_build_object('status','cancelled','admissionId',approval.id);
  else
    binding:=private.beta_admission_binding_19(p_school,p_actor,student,grp,room);
    revision:=private.mapping_digest_185(binding);
    if p_action='preview' then
      perform private.assert_claim_admin_185(p_actor,p_session,p_school);
      return (binding-'approverMembershipId')||jsonb_build_object('status','preview','revision',revision);
    end if;
    if revision<>p_fields->>'revision' then raise exception 'admission_stale'; end if;
    update private.beta_admissions_19 set cancelled_at=clock_timestamp() where school_id=p_school and student_id=student
      and class_id=room and consumed_at is null and cancelled_at is null and expires_at<=clock_timestamp();
    insert into private.beta_admissions_19(school_id,year_id,class_id,student_id,group_id,assignment_id,
        approver_id,approver_membership_id,binding,expires_at)
      values(p_school,(binding->>'yearId')::uuid,room,student,grp,(binding->>'assignmentId')::uuid,
        p_actor,(binding->>'approverMembershipId')::uuid,binding,
        least(clock_timestamp()+interval '7 days',(binding->>'deliveryUntil')::timestamptz))
      on conflict do nothing returning * into approval;
    if not found then raise exception 'admission_conflict'; end if;
    response:=jsonb_build_object('status','approved','admissionId',approval.id,'expiresAt',approval.expires_at);
  end if;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  insert into private.progression_audit(school_id,event,actor_id,details) values
    (p_school,'admission_decision',p_actor,jsonb_build_object('requestId',req,'payload',payload,'result',response));
  return response;
end $$;

-- Only the established 14B invitation redemption writes the classroom grant.
-- One-use codes generate a recipient-bound invitation on the same transaction.
-- Approving or cancelling never creates a membership or grants student access.
create function private.beta_prepare_admission_19() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  approval private.beta_admissions_19;
  proposed jsonb;
  member_until timestamptz;
  delivery_until timestamptz;
begin
  if not exists(select from private.school_year_context where school_id=new.school_id and enabled for share)
    then return new; end if;
  select * into approval from private.beta_admissions_19 where school_id=new.school_id
    and class_id=new.class_id and year_id=new.academic_year_id and assignment_id=new.teacher_assignment_id
    and student_id=new.student_id and cancelled_at is null and consumed_at is null
    and expires_at>clock_timestamp() for update;
  if not found then raise exception 'institutional_join_code_unavailable'; end if;
  proposed:=private.beta_admission_binding_19(new.school_id,approval.approver_id,new.student_id,approval.group_id,new.class_id);
  if proposed is distinct from approval.binding or new.subject_program_id<>(proposed->>'programmeId')::uuid
    or approval.expires_at<=clock_timestamp() or not exists(
      select from public.institutional_invitations i where i.id=new.invitation_id
        and i.teacher_assignment_id=approval.assignment_id and i.subject_program_id=new.subject_program_id
        and i.issued_by=new.created_by and i.used_at is null and i.revoked_at is null and i.expires_at>clock_timestamp()
      for share)
  then raise exception 'institutional_join_code_unavailable'; end if;
  select m.valid_to into member_until from public.institutional_memberships m where m.id=new.student_membership_id
    and m.school_id=new.school_id and m.person_id=new.student_id and m.role='student' and m.status='active' for share;
  if not found then raise exception 'institutional_join_code_unavailable'; end if;
  select private.delivery_until_185(c.grade_id,c.subject_id,new.subject_program_id) into delivery_until
    from private.subject_classrooms c where c.class_id=new.class_id;
  if delivery_until is null then raise exception 'institutional_join_code_unavailable'; end if;
  new.valid_to:=least(new.valid_to,member_until,delivery_until,(proposed->>'deliveryUntil')::timestamptz);
  if new.valid_to<=clock_timestamp() then raise exception 'institutional_join_code_unavailable'; end if;
  return new;
end $$;
create trigger beta_prepare_admission_19 before insert on public.institutional_class_enrollments
  for each row when (new.invitation_id is not null and new.status='active')
  execute function private.beta_prepare_admission_19();

create function private.beta_consume_admission_19() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  approval private.beta_admissions_19;
  placement uuid;
begin
  if not exists(select from private.school_year_context where school_id=new.school_id and enabled)
    then return null; end if;
  update private.beta_admissions_19 set consumed_at=clock_timestamp(),enrollment_id=new.id
    where school_id=new.school_id and class_id=new.class_id and student_id=new.student_id
      and assignment_id=new.teacher_assignment_id and cancelled_at is null and consumed_at is null
      and expires_at>clock_timestamp() returning * into approval;
  if not found then raise exception 'institutional_join_code_unavailable'; end if;
  placement:=(approval.binding->>'placementId')::uuid;
  if placement is null then
    insert into private.school_placements(school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
      values(new.school_id,new.academic_year_id,approval.group_id,new.student_id,new.student_membership_id,approval.approver_id)
      returning id into placement;
  end if;
  insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id,approved_by,
      legacy_enrollment_id,status,reason)
    values(new.school_id,new.academic_year_id,placement,(approval.binding->>'subjectId')::uuid,approval.approver_id,
      new.id,'fulfilled',null);
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(new.school_id,'admission_consumed',new.student_id,jsonb_build_object(
      'admissionId',approval.id,'placementId',placement,'enrollmentId',new.id));
  return null;
end $$;
create trigger beta_consume_admission_19 after insert on public.institutional_class_enrollments
  for each row when (new.invitation_id is not null and new.status='active')
  execute function private.beta_consume_admission_19();

-- At commit the invitation must have actually been consumed and the new link
-- must pass the same checks as a delivered Sprint 18.5 placement subject.
create function private.beta_validate_admission_19() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  intent uuid;
  delivery private.delivery_check_185;
begin
  if not exists(select from private.school_year_context where school_id=new.school_id and enabled)
    then return null; end if;
  select i.id into intent from private.placement_subject_intents i
    join private.beta_admissions_19 b on b.enrollment_id=i.legacy_enrollment_id and b.approver_id=i.approved_by
    join public.institutional_memberships m on m.id=b.approver_membership_id and m.person_id=b.approver_id
      and m.school_id=b.school_id and m.role='school_admin' and m.status='active'
      and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
    join public.institutional_invitations inv on inv.id=new.invitation_id and inv.used_at is not null and inv.revoked_at is null
    where i.school_id=new.school_id and i.legacy_enrollment_id=new.id and i.status='fulfilled'
      and b.expires_at>clock_timestamp() and inv.expires_at>clock_timestamp()
      and private.active_school_admin_14b(b.approver_id,new.school_id);
  if not found then raise exception 'institutional_join_code_unavailable'; end if;
  delivery:=private.check_placement_delivery_185(intent);
  if delivery.reason is not null or
    (delivery.school_id,delivery.year_id,delivery.student_id,delivery.membership_id,
     delivery.class_id,delivery.assignment_id,delivery.program_id)
    is distinct from (new.school_id,new.academic_year_id,new.student_id,new.student_membership_id,
      new.class_id,new.teacher_assignment_id,new.subject_program_id)
    or new.valid_to is null or new.valid_to>delivery.valid_until or new.valid_to<=clock_timestamp()
    or new.valid_from>clock_timestamp() then raise exception 'institutional_join_code_unavailable'; end if;
  return null;
end $$;
create constraint trigger beta_validate_admission_19 after insert on public.institutional_class_enrollments
  deferrable initially deferred for each row when (new.invitation_id is not null and new.status='active')
  execute function private.beta_validate_admission_19();
revoke all on function private.beta_admission_binding_19(uuid,uuid,uuid,uuid,uuid),
  private.beta_prepare_admission_19(),private.beta_consume_admission_19(),private.beta_validate_admission_19(),
  public.service_beta_admission_19(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.service_beta_admission_19(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
