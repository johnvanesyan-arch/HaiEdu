-- Local release candidate after 06. School membership changes never replace a
-- profile. Inter-school placement requires two separately authorized decisions.
begin;

create table private.school_transfers_185(
  id uuid primary key default gen_random_uuid(),
  origin uuid not null references public.schools(id),
  destination uuid not null references public.schools(id),
  membership_id uuid not null,
  offered_by uuid not null,
  administrator_id uuid not null,
  origin_code text not null,
  destination_code text not null,
  revision text not null,
  status text not null default 'offered' check(status in ('offered','accepted','cancelled','expired')),
  expires_at timestamptz not null default clock_timestamp()+interval '7 days',
  accepted_membership_id uuid references public.institutional_memberships(id) deferrable initially deferred,
  foreign key(membership_id,origin) references public.institutional_memberships(id,school_id),
  foreign key(administrator_id,origin) references public.institutional_memberships(id,school_id),
  check(origin<>destination),
  check((status='accepted')=(accepted_membership_id is not null))
);
create unique index one_pending_transfer_185 on private.school_transfers_185(membership_id) where status='offered';
create index incoming_transfer_185 on private.school_transfers_185(destination,expires_at) where status='offered';
create index outgoing_transfer_185 on private.school_transfers_185(origin,expires_at) where status='offered';

create table private.departures_185(
  membership_id uuid primary key,
  school_id uuid not null,
  actor_id uuid not null references public.profiles(id),
  effective_at timestamptz not null,
  case_id uuid unique references private.school_transfers_185(id),
  foreign key(membership_id,school_id) references public.institutional_memberships(id,school_id)
);
create table private.transition_receipts_185(
  school_id uuid not null references public.schools(id),
  request_id uuid not null,
  payload_hash text not null,
  result jsonb not null,
  primary key(school_id,request_id)
);
alter table private.school_transfers_185 enable row level security;
alter table private.departures_185 enable row level security;
alter table private.transition_receipts_185 enable row level security;
revoke all on private.school_transfers_185,private.departures_185,private.transition_receipts_185
  from public,anon,authenticated,service_role;

create function private.transition_hash_185(v jsonb) returns text language sql immutable strict
  set search_path=pg_catalog,pg_temp as $$ select encode(sha256(convert_to(v::text,'UTF8')),'hex') $$;

-- Lock both schools in UUID order, using the existing progression lock. Ordinary
-- single-school enrollment still locks only its membership and subject witnesses.
create function private.transition_lock_185(a uuid,b uuid default null) returns void language plpgsql
  set search_path=pg_catalog,pg_temp as $$
declare school uuid;
begin
  for school in select distinct x from unnest(array[a,b]) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended('school-year:'||school::text,0));
  end loop;
end $$;

create function private.transition_context_185(s uuid)
returns private.school_year_context language plpgsql set search_path=pg_catalog,pg_temp as $$
declare ctx private.school_year_context;
begin
  select x.* into ctx from private.school_year_context x join public.academic_years y
    on y.school_id=x.school_id and y.id=x.current_year_id and y.status='active'
    where x.school_id=s and x.enabled for share of x,y;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  return ctx;
end $$;

create function public.service_transition_directory_185(p_actor uuid,p_session uuid,p_school uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare ctx private.school_year_context; result jsonb;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  ctx:=private.transition_context_185(p_school);
  select jsonb_build_object(
    'schoolCode',(select school_code from public.schools where id=p_school),
    'members',coalesce((
      select jsonb_agg(jsonb_build_object('membershipId',m.id,'name',p.display_name,'role',m.role)
        ||case when m.role='student' then jsonb_build_object('studentId',p.id,'recoveryEligible',p.account_status='active') else '{}'::jsonb end
        order by m.role,p.display_name,m.id)
      from public.institutional_memberships m join public.profiles p on p.id=m.person_id and p.role::text=m.role
      where m.school_id=p_school and m.role in ('student','teacher') and m.status='active'
        and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
        and p.account_status in ('active','suspended')),'[]'::jsonb),
    'groups',coalesce((
      select jsonb_agg(jsonb_build_object('groupId',g.id,'grade',d.grade_number,'designation',g.designation)
        order by d.grade_number,g.designation)
      from private.school_classes g join public.grades d on d.id=g.grade_id
      where g.school_id=p_school and g.academic_year_id=ctx.current_year_id),'[]'::jsonb),
    'incoming',coalesce((
      select jsonb_agg(jsonb_build_object('caseId',id,'schoolCode',origin_code,'expiresAt',expires_at) order by id)
      from private.school_transfers_185 where destination=p_school and status='offered'
        and expires_at>clock_timestamp()),'[]'::jsonb),
    'outgoing',coalesce((
      select jsonb_agg(jsonb_build_object('caseId',id,'schoolCode',destination_code,'expiresAt',expires_at,
        'membershipId',membership_id) order by id)
      from private.school_transfers_185 where origin=p_school and status='offered'
        and expires_at>clock_timestamp()),'[]'::jsonb)) into result;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  return result;
end $$;

-- Calculate the approved scope again on confirmation and on receiving-school
-- acceptance. No foreign student, roster, teacher identity or evidence is returned.
create function private.departure_185(s uuid,member_id uuid,destination_code text)
returns jsonb language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  ctx private.school_year_context; target private.school_year_context;
  m public.institutional_memberships; person record; destination_id uuid; active_year uuid;
  places jsonb; assignments jsonb; teaching jsonb; grants jsonb; seats jsonb; invitations jsonb; codes jsonb;
  staff jsonb:='[]'; work jsonb; claims jsonb; intents jsonb; blocked boolean; origin_code text;
begin
  ctx:=private.transition_context_185(s);
  active_year:=ctx.current_year_id;
  select school_code into origin_code from public.schools where id=s for share;
  -- The teacher lock precedes row locks, matching creation, handover and 14B.
  if exists(select from public.institutional_memberships where id=member_id and school_id=s and role='teacher') then
    perform pg_advisory_xact_lock(hashtextextended('teacher-offboarding:'||member_id::text,0));
  end if;
  perform pg_advisory_xact_lock(hashtextextended('departure-invite:'||s::text||':'||person_id::text,0))
    from public.institutional_memberships where id=member_id and school_id=s;
  select * into m from public.institutional_memberships where id=member_id and school_id=s
    and role in ('student','teacher') and status='active' and valid_from<=clock_timestamp()
    and (valid_to is null or valid_to>clock_timestamp()) for update;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  select id,display_name,account_status into person from public.profiles where id=m.person_id
    and role::text=m.role and account_status in ('active','suspended') for share;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  if destination_code is not null then
    if m.role<>'student' or destination_code!~'^[A-Z0-9][A-Z0-9-]{2,31}$' or destination_code=origin_code
      then raise exception 'transition_invalid' using errcode='22023'; end if;
    select id into destination_id from public.schools where school_code=destination_code and id<>s for share;
    if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
    target:=private.transition_context_185(destination_id);
    perform pg_advisory_xact_lock(hashtextextended('student-school:'||m.person_id::text,0));
    if exists(select from public.institutional_memberships where person_id=m.person_id and role='student'
      and id<>member_id and status in ('active','pending','archived') for share)
      then raise exception 'transition_conflict'; end if;
  end if;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into places from (
    select id,school_class_id from private.school_placements where school_id=s and student_membership_id=m.id
      and academic_year_id=active_year and ended_at is null for update) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into intents from (
    select i.id,i.subject_id,i.status from private.placement_subject_intents i
      join private.school_placements p on p.id=i.placement_id
      where p.school_id=s and p.student_membership_id=m.id and p.academic_year_id=active_year
        and p.ended_at is null and i.status<>'ended' for update of i) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into assignments from (
    select id,class_id,subject_program_id,valid_to from public.teacher_assignments where school_id=s
      and teacher_membership_id=m.id and status='active' for update) x;
  select coalesce(jsonb_agg(id order by id),'[]') into teaching from (
    select c.id from public.classes c where c.school_id=s and c.academic_year_id=active_year
      and c.is_active and m.role='teacher' and (c.teacher_id=m.person_id or exists(
        select from public.teacher_assignments a where a.class_id=c.id and a.teacher_membership_id=m.id and a.status='active'))
      for share) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into grants from (
    select id,subject_id,valid_to from public.teacher_subject_authorizations where school_id=s
      and teacher_membership_id=m.id and status='active' for update) x;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into seats from (
    select e.id,e.class_id,e.teacher_assignment_id,e.valid_to from public.institutional_class_enrollments e
    join public.teacher_assignments a on a.id=e.teacher_assignment_id
    where e.school_id=s and e.status='active' and (e.student_membership_id=m.id or a.teacher_membership_id=m.id)
      for update of e) x;
  select coalesce(jsonb_agg(id order by id),'[]') into invitations from (
    select i.id from public.institutional_invitations i where i.school_id=s and i.revoked_at is null
      and i.used_at is null and (i.recipient_user_id=m.person_id or i.issued_by=m.person_id
        or i.teacher_assignment_id in (select id from public.teacher_assignments where teacher_membership_id=m.id))
      for update) x;
  select coalesce(jsonb_agg(id order by id),'[]') into codes from (
    select c.id from public.institutional_join_codes c where c.school_id=s and c.used_at is null and c.revoked_at is null
      and (c.issued_by=m.person_id or c.teacher_assignment_id in (
        select id from public.teacher_assignments where teacher_membership_id=m.id))
      for update) x;
  if m.role='teacher' and to_regclass('public.staff_account_provisioning') is not null then
    select coalesce(jsonb_agg(id order by id),'[]') into staff from (
      select id from public.staff_account_provisioning where school_id=s and recipient_id=m.person_id
        and kind='teacher' and accepted_at is null and revoked_at is null for update) x;
  end if;
  select coalesce(jsonb_agg(id order by id),'[]') into claims from (
    select id from private.teaching_claims where school_id=s and requester_membership_id=m.id and status='open'
      for update) x;
  select coalesce(jsonb_agg(id order by id),'[]') into work from (
    select id from public.learning_sessions where student_id=m.person_id and school_id=s
      and academic_year_id=active_year and status='active' for share) x;
  blocked:=jsonb_array_length(work)>0 or jsonb_array_length(teaching)>0 or exists(
    select from private.progression_plans where school_id in (s,destination_id) and status in ('confirmed','staged'));
  if m.valid_to<=clock_timestamp() then raise exception 'transition_unavailable' using errcode='42501'; end if;
  return jsonb_build_object('membershipId',m.id,'role',m.role,'name',person.display_name,
    'destination',destination_code,'blocked',blocked,'assignments',jsonb_array_length(assignments),
    'placements',jsonb_array_length(places),'enrollments',jsonb_array_length(seats),
    'grants',jsonb_array_length(grants),'invitations',jsonb_array_length(invitations)+jsonb_array_length(staff),
    'joinCodes',jsonb_array_length(codes),'unfinished',jsonb_array_length(work),
    'revision',private.transition_hash_185(jsonb_build_array(ctx,target,m,person,destination_code,origin_code,
      places,intents,assignments,teaching,grants,seats,invitations,codes,staff,claims,work,blocked)));
end $$;

create function public.service_preview_departure_185(
  p_actor uuid,p_session uuid,p_school uuid,p_membership uuid,p_destination text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  perform private.transition_lock_185(p_school);
  result:=private.departure_185(p_school,p_membership,p_destination);
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  return result;
end $$;

-- All identity and scope checks have already been repeated under row locks.
-- End only the exact outgoing membership. Historical sessions and submissions
-- keep their authorship, source placement and teacher assignment identifiers.
create function private.release_member_185(
  actor uuid,s uuid,mid uuid,case_key uuid,effective timestamptz,preview jsonb
) returns void language plpgsql set search_path=pg_catalog,pg_temp as $$
declare m public.institutional_memberships; reason text:=case when case_key is null then 'withdrawn' else 'transfer' end;
begin
  select * into strict m from public.institutional_memberships where id=mid and school_id=s
    and role in ('student','teacher') and status='active' for update;
  if m.valid_from>=effective or m.valid_to<=effective or (preview->>'blocked')::boolean is not false
    then raise exception 'transition_blocked'; end if;
  insert into private.departures_185 values(mid,s,actor,effective,case_key);
  update public.institutional_invitations i set revoked_at=effective where i.school_id=s and i.revoked_at is null
    and i.used_at is null and (i.recipient_user_id=m.person_id or i.issued_by=m.person_id
      or i.teacher_assignment_id in (select id from public.teacher_assignments where teacher_membership_id=mid));
  update public.institutional_join_codes c set revoked_at=effective where c.school_id=s and c.used_at is null
    and c.revoked_at is null and (c.issued_by=m.person_id
      or c.teacher_assignment_id in (select id from public.teacher_assignments where teacher_membership_id=mid));
  if m.role='teacher' and to_regclass('public.staff_account_provisioning') is not null then
    update public.staff_account_provisioning set revoked_at=effective where school_id=s and recipient_id=m.person_id
      and kind='teacher' and accepted_at is null and revoked_at is null;
  end if;
  update public.institutional_class_enrollments e set status='ended',end_reason=reason,ended_by=actor,
      valid_to=greatest(e.valid_from+interval '1 microsecond',least(effective,e.valid_to))
    where e.school_id=s and e.status='active' and (e.student_membership_id=mid or
      e.teacher_assignment_id in (select id from public.teacher_assignments where teacher_membership_id=mid));
  update private.school_placements p set ended_at=effective from private.school_year_context ctx
    where ctx.school_id=s and p.school_id=s and p.academic_year_id=ctx.current_year_id
      and p.student_membership_id=mid and p.ended_at is null;
  update public.teacher_assignments set status='ended',ended_by=actor,end_reason=reason,
      valid_to=greatest(valid_from+interval '1 microsecond',least(effective,valid_to))
    where school_id=s and teacher_membership_id=mid and status='active';
  update public.teacher_subject_authorizations set status='revoked',ended_by=actor,
      valid_to=greatest(valid_from+interval '1 microsecond',least(effective,valid_to))
    where school_id=s and teacher_membership_id=mid and status='active';
  update public.institutional_memberships set status='ended',valid_to=effective,ended_by=actor,end_reason=reason
    where id=mid and school_id=s and status='active';
  if not found then raise exception 'transition_changed'; end if;
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(s,'membership_departure',actor,(preview-'name'-'destination')||
      jsonb_build_object('caseId',case_key,'reason',reason,'effectiveAt',effective));
end $$;

create function private.transition_replay_185(s uuid,req uuid,h text) returns jsonb
language plpgsql set search_path=pg_catalog,pg_temp as $$
declare prior private.transition_receipts_185;
begin
  if req is null then raise exception 'transition_invalid' using errcode='22023';end if;
  select * into prior from private.transition_receipts_185 where school_id=s and request_id=req;
  if found and prior.payload_hash<>h then raise exception 'transition_conflict'; end if;
  return prior.result;
end $$;

create function public.service_confirm_departure_185(
  p_actor uuid,p_session uuid,p_school uuid,p_membership uuid,p_destination text,p_revision text,p_request uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  h text:=private.transition_hash_185(jsonb_build_array('departure',p_actor,p_membership,p_destination,p_revision));
  result jsonb; preview jsonb; case_key uuid; offered_until timestamptz;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  perform private.transition_lock_185(p_school);
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  result:=private.transition_replay_185(p_school,p_request,h);
  if result is not null then return result; end if;
  preview:=private.departure_185(p_school,p_membership,p_destination);
  if p_revision is distinct from preview->>'revision' then raise exception 'transition_changed'; end if;
  if (preview->>'blocked')::boolean then raise exception 'transition_blocked'; end if;
  update private.school_transfers_185 set status='expired'
    where membership_id=p_membership and status='offered' and expires_at<=clock_timestamp();
  if exists(select from private.school_transfers_185 where membership_id=p_membership and status='offered')
    then raise exception 'transition_conflict'; end if;
  if p_destination is null then
    perform private.release_member_185(p_actor,p_school,p_membership,null,clock_timestamp(),preview);
  else
    -- Offering a place change never terminates the source membership.
    insert into private.school_transfers_185(origin,destination,membership_id,offered_by,
      administrator_id,origin_code,destination_code,revision)
    select o.id,d.id,p_membership,p_actor,m.id,o.school_code,d.school_code,p_revision
      from public.schools o join public.institutional_memberships m on m.school_id=o.id
        join public.schools d on d.school_code=p_destination
      where o.id=p_school and m.person_id=p_actor and m.role='school_admin' and m.status='active'
        and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
      returning id,expires_at into case_key,offered_until;
    if not found then raise exception 'transition_unavailable' using errcode='42501';end if;
    insert into private.progression_audit(school_id,event,actor_id,details)
      values(p_school,'transfer_offered',p_actor,jsonb_build_object('caseId',case_key,
        'membershipId',p_membership,'revision',p_revision,'expiresAt',offered_until));
  end if;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  result:=jsonb_build_object('status',case when case_key is null then 'ended' else 'offered' end,'caseId',case_key);
  insert into private.transition_receipts_185 values(p_school,p_request,h,result);
  return result;
end $$;

-- The receiving school sees only its own target group, a case reference and
-- school code. The two administrators must verify the reference independently.
create function private.review_transfer_185(actor uuid,s uuid,case_key uuid,g uuid)
returns jsonb language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare offer private.school_transfers_185; target private.school_classes; ctx private.school_year_context;
  preview jsonb;
begin
  select * into offer from private.school_transfers_185 where id=case_key and destination=s
    and status='offered' and expires_at>clock_timestamp() and offered_by<>actor for update;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  -- The audited source approval survives logout, but not replacement of
  -- the approving administrator's membership or account suspension.
  perform 1 from public.institutional_memberships m join public.profiles p on p.id=m.person_id
    where m.id=offer.administrator_id and m.school_id=offer.origin and m.person_id=offer.offered_by
      and p.role='school_admin' and p.account_status='active' and m.role='school_admin' and m.status='active'
      and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp()) for share;
  if not found then raise exception 'transition_changed'; end if;
  ctx:=private.transition_context_185(s);
  select * into target from private.school_classes where id=g and school_id=s and academic_year_id=ctx.current_year_id
    for share;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  preview:=private.departure_185(offer.origin,offer.membership_id,offer.destination_code);
  if preview->>'revision' is distinct from offer.revision or (preview->>'blocked')::boolean
    or offer.expires_at<=clock_timestamp()
    or not exists(select from public.schools where id=s and school_code=offer.destination_code)
    then raise exception 'transition_changed'; end if;
  return jsonb_build_object('summary',jsonb_build_object('caseId',case_key,'schoolCode',offer.origin_code,
      'groupId',target.id,'revision',private.transition_hash_185(jsonb_build_array(offer,target,ctx,actor))),
    'source',preview);
end $$;

create function public.service_preview_transfer_185(
  p_actor uuid,p_session uuid,p_school uuid,p_case uuid,p_group uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare origin_id uuid; result jsonb;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  select origin into origin_id from private.school_transfers_185 where id=p_case and destination=p_school;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  perform private.transition_lock_185(p_school,origin_id);
  result:=private.review_transfer_185(p_actor,p_school,p_case,p_group);
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  return result->'summary';
end $$;

create function public.service_accept_transfer_185(
  p_actor uuid,p_session uuid,p_school uuid,p_case uuid,p_group uuid,p_revision text,p_request uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  h text:=private.transition_hash_185(jsonb_build_array('accept',p_actor,p_case,p_group,p_revision));
  result jsonb; preview jsonb; offer private.school_transfers_185;
  effective timestamptz; student uuid; incoming uuid:=gen_random_uuid();
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  select * into offer from private.school_transfers_185 where id=p_case and destination=p_school;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  perform private.transition_lock_185(p_school,offer.origin);
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  result:=private.transition_replay_185(p_school,p_request,h);
  if result is not null then return result; end if;
  preview:=private.review_transfer_185(p_actor,p_school,p_case,p_group);
  if preview#>>'{summary,revision}' is distinct from p_revision then raise exception 'transition_changed'; end if;
  select person_id into strict student from public.institutional_memberships
    where id=offer.membership_id and school_id=offer.origin and role='student' and status='active';
  effective:=clock_timestamp();
  if offer.expires_at<=effective then raise exception 'transition_changed'; end if;
  perform private.release_member_185(offer.offered_by,offer.origin,offer.membership_id,p_case,effective,preview->'source');
  insert into public.institutional_memberships(id,school_id,person_id,role,valid_from,status,created_by)
    values(incoming,p_school,student,'student',effective,'active',p_actor);
  update private.school_transfers_185 set status='accepted',accepted_membership_id=incoming where id=p_case;
  insert into private.school_placements(school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
    select p_school,academic_year_id,p_group,student,incoming,p_actor from private.school_classes
      where school_id=p_school and id=p_group;
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(p_school,'transfer_received',p_actor,jsonb_build_object('caseId',p_case,'groupId',p_group,
      'membershipId',incoming,'effectiveAt',effective,'revision',p_revision));
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  result:=jsonb_build_object('status','accepted','caseId',p_case);
  insert into private.transition_receipts_185 values(p_school,p_request,h,result);
  return result;
end $$;

create function public.service_cancel_transfer_185(
  p_actor uuid,p_session uuid,p_school uuid,p_case uuid,p_request uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  h text:=private.transition_hash_185(jsonb_build_array('cancel',p_actor,p_case));
  result jsonb; offer private.school_transfers_185;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  select * into offer from private.school_transfers_185 where id=p_case and p_school in (origin,destination);
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  perform private.transition_lock_185(offer.origin,offer.destination);
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  result:=private.transition_replay_185(p_school,p_request,h);
  if result is not null then return result; end if;
  update private.school_transfers_185 set status='cancelled' where id=p_case and status='offered';
  if not found then raise exception 'transition_changed'; end if;
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(p_school,'transfer_cancelled',p_actor,jsonb_build_object('caseId',p_case));
  result:=jsonb_build_object('status','cancelled','caseId',p_case);
  insert into private.transition_receipts_185 values(p_school,p_request,h,result);
  return result;
end $$;

-- A retired membership is historical. A later readmission uses a new, approved
-- membership ID. Unmanaged schools retain their existing paths.
create trigger departures_immutable_185 before update or delete or truncate on private.departures_185
  for each statement execute function private.reject_progression_audit_change_185();
create function private.transition_membership_185() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
begin
  if tg_op='UPDATE' and old.role in ('student','teacher') and exists(
    select from private.school_year_context where school_id=old.school_id and enabled for share)
  then
    if (new.id,new.school_id,new.person_id,new.role) is distinct from (old.id,old.school_id,old.person_id,old.role)
      or (old.status='ended' and exists(select from private.departures_185 where membership_id=old.id))
      then raise exception 'transition_changed'; end if;
    if old.status='active' and new.status='archived' and old.role='teacher' then
      if exists(select from public.classes c join private.school_year_context ctx on ctx.school_id=c.school_id
          and c.academic_year_id=ctx.current_year_id
        where c.school_id=old.school_id and c.teacher_id=old.person_id and c.is_active)
        then raise exception 'transition_blocked'; end if;
    elsif old.status in ('active','archived') and (new.status<>'active' or new.valid_to is distinct from old.valid_to
        or new.valid_from<>old.valid_from) and not exists(
      select from private.departures_185 where membership_id=old.id and school_id=old.school_id
        and actor_id=new.ended_by and effective_at=new.valid_to and new.status='ended')
      then raise exception 'transition_blocked'; end if;
  end if;
  if new.role='student' and new.status='active' and (tg_op='INSERT' or old.status<>'active') and exists(
    select from private.school_year_context where school_id=new.school_id and enabled for share)
  then
    perform pg_advisory_xact_lock(hashtextextended('student-school:'||new.person_id::text,0));
    if exists(select from public.institutional_memberships m where m.person_id=new.person_id
      and m.id<>new.id and m.role='student' and m.status in ('active','pending','archived'))
    or (exists(select from private.departures_185 d join public.institutional_memberships m on m.id=d.membership_id
          where m.person_id=new.person_id and m.role='student')
      and not exists(select from private.school_transfers_185 x join private.departures_185 d on d.case_id=x.id
          join public.institutional_memberships prev on prev.id=x.membership_id
          where x.destination=new.school_id and x.status='offered' and prev.person_id=new.person_id
            and d.effective_at=new.valid_from))
    then raise exception 'transition_conflict'; end if;
  end if;
  return new;
end $$;
create trigger transition_membership_185 before insert or update on public.institutional_memberships
  for each row execute function private.transition_membership_185();

-- Invitation issue may already be running when the administrator confirms.
-- Serialize recipient-specific offers, including provider-backed staff invites,
-- and reject a delayed write which would reopen a terminated school relationship.
create function private.transition_invite_185() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare recipient uuid;
begin
  if new.school_id is null or new.revoked_at is not null or not exists(
    select from private.school_year_context where school_id=new.school_id and enabled for share)
    then return new; end if;
  if tg_table_name='staff_account_provisioning' then
    if new.accepted_at is not null or new.kind<>'teacher' then return new; end if;
    recipient:=new.recipient_id;
  else
    if new.used_at is not null then return new; end if;
    if new.teacher_assignment_id is not null then
      perform 1 from public.teacher_assignments a join public.institutional_memberships m on m.id=a.teacher_membership_id
        where a.id=new.teacher_assignment_id and a.school_id=new.school_id and a.status='active'
          and m.status='active' and m.school_id=new.school_id for share;
      if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
    end if;
    if tg_table_name='institutional_invitations' then recipient:=new.recipient_user_id; end if;
  end if;
  if recipient is not null then
    perform pg_advisory_xact_lock_shared(hashtextextended('departure-invite:'||new.school_id::text||':'||recipient::text,0));
    if exists(select from private.departures_185 d join public.institutional_memberships m on m.id=d.membership_id
         where m.person_id=recipient and d.school_id=new.school_id)
      and not exists(select from public.institutional_memberships m where m.person_id=recipient
        and m.school_id=new.school_id and m.status='active' and m.valid_from<=clock_timestamp()
        and (m.valid_to is null or m.valid_to>clock_timestamp()))
      then raise exception 'transition_unavailable' using errcode='42501'; end if;
  end if;
  return new;
end $$;
create trigger transition_invite_185 before insert on public.institutional_invitations
  for each row execute function private.transition_invite_185();
create trigger transition_code_185 before insert on public.institutional_join_codes
  for each row execute function private.transition_invite_185();
do $$
begin
  if to_regclass('public.staff_account_provisioning') is not null then
    create trigger transition_staff_185 before insert on public.staff_account_provisioning
      for each row execute function private.transition_invite_185();
  end if;
end $$;

-- The lock in this trigger serializes a new session with departure even if an
-- earlier legacy reader already resolved the student's academic context.
create function private.transition_session_185() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare eid uuid;
begin
  if new.school_id is null or not exists(select from private.school_year_context
      where school_id=new.school_id and enabled for share) then return new; end if;
  eid:=(to_jsonb(new)->>'institutional_class_enrollment_id')::uuid;
  perform 1 from public.institutional_memberships m
    where m.school_id=new.school_id and m.person_id=new.student_id and m.role='student' and m.status='active'
      and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
      and (eid is null or exists(select from public.institutional_class_enrollments e where e.id=eid
          and e.student_membership_id=m.id and e.status='active'))
    for share;
  if not found then raise exception 'transition_unavailable' using errcode='42501'; end if;
  return new;
end $$;
create trigger transition_session_185 before insert or update on public.learning_sessions
  for each row execute function private.transition_session_185();

revoke all on function private.transition_hash_185(jsonb),
  private.transition_lock_185(uuid,uuid),private.transition_context_185(uuid),
  private.departure_185(uuid,uuid,text),private.release_member_185(uuid,uuid,uuid,uuid,timestamptz,jsonb),
  private.transition_replay_185(uuid,uuid,text),private.review_transfer_185(uuid,uuid,uuid,uuid),
  private.transition_membership_185(),private.transition_session_185(),private.transition_invite_185()
  from public,anon,authenticated,service_role;
do $$
declare fn regprocedure;
begin
  foreach fn in array array[
    'public.service_transition_directory_185(uuid,uuid,uuid)'::regprocedure,
    'public.service_preview_departure_185(uuid,uuid,uuid,uuid,text)'::regprocedure,
    'public.service_confirm_departure_185(uuid,uuid,uuid,uuid,text,text,uuid)'::regprocedure,
    'public.service_preview_transfer_185(uuid,uuid,uuid,uuid,uuid)'::regprocedure,
    'public.service_accept_transfer_185(uuid,uuid,uuid,uuid,uuid,text,uuid)'::regprocedure,
    'public.service_cancel_transfer_185(uuid,uuid,uuid,uuid,uuid)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public,anon,authenticated',fn);
    execute format('grant execute on function %s to service_role',fn);
  end loop;
end $$;
commit;
