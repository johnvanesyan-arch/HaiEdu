-- Sprint 18.5 isolated candidate, after 01. No legacy mapping, rollout or browser grant.
begin;

-- One canonical subject per group, independent of teacher, programme version or title.
-- Reserve the two IDs before writing compatibility rows. The deferred links are
-- checked in the same transaction. Neither link permits a dangling committed row.
create table private.subject_classrooms (
  class_id uuid primary key,
  school_id uuid not null,
  academic_year_id uuid not null,
  school_class_id uuid not null,
  grade_id uuid not null,
  subject_id uuid not null references public.subjects(id),
  subject_program_id uuid not null references public.subject_programs(id),
  creator_id uuid not null references public.profiles(id),
  current_teacher_id uuid not null references public.profiles(id),
  current_assignment_id uuid not null unique,
  generated_title text not null check (length(generated_title) between 2 and 120),
  revision bigint not null default 1 check (revision > 0),
  unique (school_class_id,subject_id),
  unique (class_id,school_id,academic_year_id),
  foreign key (school_class_id,school_id,academic_year_id,grade_id)
    references private.school_classes(id,school_id,academic_year_id,grade_id),
  foreign key (class_id,school_id,academic_year_id)
    references public.classes(id,school_id,academic_year_id) deferrable initially deferred,
  foreign key (current_assignment_id)
    references public.teacher_assignments(id) deferrable initially deferred
);

create table private.teaching_claims (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  assignment_id uuid not null references public.teacher_assignments(id),
  requester_membership_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  status text not null default 'open' check (status in ('open','retain','correction','handover','superseded')),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  resolution_reason text,
  preview_revision text,
  replacement_id uuid references public.teacher_assignments(id),
  check ((status='open')=(decided_at is null)),
  constraint teaching_claim_actor_185 check ((status='open')=(decided_by is null)),
  check ((status='handover')=(replacement_id is not null)),
  constraint teaching_claim_once_185 unique (class_id,assignment_id,requester_membership_id),
  foreign key (requester_membership_id,school_id) references public.institutional_memberships(id,school_id),
  foreign key (class_id,school_id,academic_year_id) references private.subject_classrooms(class_id,school_id,academic_year_id)
);
create index teaching_claim_inbox_185 on private.teaching_claims(school_id,status,created_at,id);

create table private.classroom_reconciliation (
  class_id uuid primary key references private.subject_classrooms(class_id),
  school_id uuid not null references public.schools(id),
  revision bigint not null default 1,
  pending boolean not null default true
);
alter table private.subject_classrooms enable row level security;
alter table private.teaching_claims enable row level security;
alter table private.classroom_reconciliation enable row level security;
revoke all on private.subject_classrooms,private.teaching_claims,private.classroom_reconciliation
  from public,anon,authenticated,service_role;

-- On enabled schools a legacy create cannot bypass the controlled selector,
-- and legacy rename/assignment writes cannot undo the generated identity.
create function private.guard_classroom_identity_185() returns trigger
language plpgsql security definer set search_path='' as $$
declare room private.subject_classrooms%rowtype;
begin
  if tg_table_name='classes' then
    if new.school_id is null then return new; end if;
    select * into room from private.subject_classrooms where class_id=new.id;
    if found then
      if row(new.school_id,new.academic_year_id,new.grade_id,new.subject_id,new.name,new.teacher_id)
         is distinct from row(room.school_id,room.academic_year_id,room.grade_id,room.subject_id,
                              room.generated_title,room.current_teacher_id)
      then raise exception 'classroom_identity_changed'; end if;
    elsif tg_op='INSERT' and exists(select 1 from private.school_year_context
                                   where school_id=new.school_id and enabled for share) then
      raise exception 'classroom_controlled_creation_required';
    end if;
  else
    if tg_op='UPDATE' and row(old.class_id,old.teacher_membership_id,old.subject_program_id,old.valid_from)
      is distinct from row(new.class_id,new.teacher_membership_id,new.subject_program_id,new.valid_from)
      and exists(select 1 from private.subject_classrooms where class_id=old.class_id) then
      raise exception 'assignment_identity_changed';
    end if;
    select * into room from private.subject_classrooms where class_id=new.class_id;
    if found and new.status='active' and (
      row(new.school_id,new.academic_year_id,new.id,new.subject_program_id) is distinct from
      row(room.school_id,room.academic_year_id,room.current_assignment_id,room.subject_program_id)
      or not exists(select 1 from public.institutional_memberships m
        where m.id=new.teacher_membership_id and m.school_id=room.school_id
          and m.role='teacher' and m.person_id=room.current_teacher_id)
      or (tg_op='UPDATE' and old.status<>'active')
    ) then raise exception 'assignment_identity_changed'; end if;
  end if;
  return new;
end $$;
create trigger classroom_identity_185 before insert or update on public.classes
  for each row execute function private.guard_classroom_identity_185();
create trigger assignment_identity_185 before insert or update on public.teacher_assignments
  for each row execute function private.guard_classroom_identity_185();

-- The caller takes the school/year lock before the group lock. At most one
-- coherent published release/unit is needed. No request chooses a release
-- or gains access to individual units by creating a classroom.
create function private.classroom_teacher_185(p_school uuid,p_year uuid,p_member uuid,p_program uuid)
returns table(person_id uuid,subject_id uuid,grade_id uuid,title text,valid_to timestamptz)
language plpgsql set search_path='' set timezone='UTC' as $$
declare v record; t timestamptz;
begin
  perform pg_advisory_xact_lock_shared(hashtextextended('teacher-offboarding:'||p_member::text,0));
  select m.person_id,sp.subject_id,sp.grade_id,s.name_hy,g.grade_number,
         m.valid_from member_from,m.valid_to member_to,ta.valid_from grant_from,ta.valid_to grant_to,
         y.starts_on,y.ends_on,u.banned_until,sp.effective_from program_from,sp.effective_to program_to,
         r.effective_from release_from,r.effective_to release_to
    into v
    from private.school_year_context ctx
    join public.academic_years y on y.id=ctx.current_year_id and y.school_id=ctx.school_id
    join public.institutional_memberships m on m.id=p_member and m.school_id=y.school_id
    join public.profiles p on p.id=m.person_id and p.role='teacher' and p.account_status='active'
    join auth.users u on u.id=m.person_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    join public.teacher_subject_authorizations ta on ta.teacher_membership_id=m.id and ta.school_id=m.school_id
    join public.subject_programs sp on sp.id=p_program and sp.subject_id=ta.subject_id
    join public.subjects s on s.id=sp.subject_id and s.status='published'
    join public.grades g on g.id=sp.grade_id and g.grade_number>0
    join public.curriculum_releases r on r.subject_program_id=sp.id and r.status in ('pilot','production')
    join public.curriculum_release_units ru on ru.curriculum_release_id=r.id
    join public.units unit on unit.id=ru.unit_id and unit.subject_program_id=sp.id and unit.status='published'
    join private.active_curriculum_release_units live on live.unit_id=unit.id and live.curriculum_release_id=r.id
    where ctx.school_id=p_school and ctx.enabled and y.id=p_year and y.status='active'
      and m.role='teacher' and m.status='active' and ta.status='active' and sp.status='published'
      and btrim(s.name_hy)<>'' and btrim(ru.unit_code_snapshot)<>'' and btrim(ru.title_hy_snapshot)<>''
      and ru.sequence_order_snapshot>0
      and (r.effective_from is null or r.effective_from<=clock_timestamp()::date)
      and (r.effective_to is null or r.effective_to>=clock_timestamp()::date)
    order by r.id,ru.unit_id limit 1 for share of ctx,y,m,p,ta,sp,s,g,r,ru,unit,live;
  if not found then raise exception 'classroom_teacher_unavailable'; end if;
  t:=clock_timestamp();
  if t<v.member_from or t<v.grant_from or t>=v.member_to or t>=v.grant_to or t<v.banned_until
     or t::date not between v.starts_on and v.ends_on
     or t::date<v.program_from or t::date>v.program_to
     or t::date<v.release_from or t::date>v.release_to
  then raise exception 'classroom_teacher_unavailable'; end if;
  return query select v.person_id,v.subject_id,v.grade_id,
    btrim(v.name_hy)||' · '||v.grade_number::text,
    least((v.ends_on+1)::timestamptz,v.member_to,v.grant_to);
end $$;

-- Single resolver for controlled classrooms. An identity mismatch with the
-- legacy projection blocks adoption, it never selects an arbitrary teacher.
create function private.current_classroom_assignment_185(p_school uuid,p_year uuid,p_class uuid)
returns public.teacher_assignments language plpgsql set search_path='' as $$
declare
  room private.subject_classrooms%rowtype;
  assignment public.teacher_assignments%rowtype;
  faculty record;
begin
  select * into room from private.subject_classrooms
    where school_id=p_school and academic_year_id=p_year and class_id=p_class for share;
  if not found then raise exception 'classroom_reconciliation_required'; end if;
  -- Existing offboarding orders the teacher lock before assignment rows.
  -- Read the immutable membership ID without taking an assignment lock first.
  perform pg_advisory_xact_lock_shared(hashtextextended('teacher-offboarding:'||a.teacher_membership_id::text,0))
    from public.teacher_assignments a where a.id=room.current_assignment_id;
  select a.* into assignment from public.teacher_assignments a
    join public.classes c on c.id=a.class_id and c.school_id=a.school_id and c.academic_year_id=a.academic_year_id
    where a.id=room.current_assignment_id and a.class_id=room.class_id and a.school_id=p_school
      and a.academic_year_id=p_year and a.subject_program_id=room.subject_program_id
      and a.status='active' and c.is_active and c.teacher_id=room.current_teacher_id
      and c.subject_id=room.subject_id and c.grade_id=room.grade_id for share;
  if not found then raise exception 'classroom_reconciliation_required'; end if;
  select * into faculty from private.classroom_teacher_185(p_school,p_year,
    assignment.teacher_membership_id,room.subject_program_id);
  if faculty.person_id is distinct from room.current_teacher_id or faculty.subject_id<>room.subject_id
     or faculty.grade_id<>room.grade_id or assignment.valid_from>clock_timestamp()
     or assignment.valid_to is null or assignment.valid_to>faculty.valid_to
     or assignment.valid_to<=clock_timestamp()
  then raise exception 'classroom_reconciliation_required'; end if;
  return assignment;
end $$;

create function public.service_create_subject_classroom_185(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_program uuid,p_designation text
) returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  v_member uuid; v_group uuid; v_label text; v_teacher record;
  room private.subject_classrooms%rowtype; v_assignment public.teacher_assignments%rowtype;
  v_case uuid; v_time timestamptz;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  if p_designation is null or p_designation collate "C" not in ('A','B','C','D','E')
  then raise exception 'classroom_selector_invalid'; end if;
  select y.label into v_label from private.school_year_context ctx
    join public.academic_years y on y.school_id=ctx.school_id and y.id=ctx.current_year_id
    where ctx.school_id=p_school and ctx.enabled and ctx.current_year_id=p_year and y.status='active'
    for share;
  if not found then raise exception 'classroom_unavailable'; end if;
  select m.id into v_member from public.institutional_memberships m
    where m.person_id=p_actor and m.school_id=p_school and m.role='teacher' and m.status='active'
      and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp());
  if not found then raise exception 'classroom_unavailable'; end if;
  select sc.id into v_group from private.school_classes sc
    join public.subject_programs sp on sp.id=p_program and sp.grade_id=sc.grade_id
    where sc.school_id=p_school and sc.academic_year_id=p_year and sc.designation=p_designation
    for update of sc;
  if not found then raise exception 'classroom_unavailable'; end if;
  select * into v_teacher from private.classroom_teacher_185(p_school,p_year,v_member,p_program);
  if v_teacher.person_id is distinct from p_actor then raise exception 'classroom_unavailable'; end if;
  select * into room from private.subject_classrooms
    where school_class_id=v_group and subject_id=v_teacher.subject_id for update;
  if found then
    v_assignment:=private.current_classroom_assignment_185(p_school,p_year,room.class_id);
    perform private.assert_year_actor_185(p_actor,p_session);
    perform private.classroom_teacher_185(p_school,p_year,v_member,p_program);
    if v_assignment.teacher_membership_id=v_member then
      return jsonb_build_object('status','existing','classId',room.class_id,
        'assignmentId',room.current_assignment_id,'roster',
        case when exists(select 1 from private.classroom_reconciliation q
                         where q.class_id=room.class_id and not q.pending)
             then 'reconciled' else 'pending' end);
    end if;
    -- Never disclose an incumbent, classroom, assignment, roster or evidence to the claimant.
    insert into private.teaching_claims(school_id,academic_year_id,class_id,assignment_id,requester_membership_id)
      values(p_school,p_year,room.class_id,room.current_assignment_id,v_member)
      on conflict(class_id,assignment_id,requester_membership_id) where status<>'superseded'
      do nothing returning id into v_case;
    if v_case is null then
      select id into strict v_case from private.teaching_claims
        where class_id=room.class_id and assignment_id=room.current_assignment_id and requester_membership_id=v_member and status<>'superseded';
    else
      insert into private.progression_audit(school_id,event,actor_id,details)
        values(p_school,'teaching_claim_opened',p_actor,
          jsonb_build_object('caseId',v_case,'classId',room.class_id,'assignmentId',room.current_assignment_id));
    end if;
    perform private.assert_year_actor_185(p_actor,p_session);
    return jsonb_build_object('status','conflict','caseId',v_case);
  end if;

  -- Unreviewed same-scope legacy classes cannot be safely mapped from their names.
  if exists(select 1 from public.classes c where c.school_id=p_school and c.academic_year_id=p_year
        and c.subject_id=v_teacher.subject_id and c.grade_id=v_teacher.grade_id
        and not exists(select 1 from private.subject_classrooms linked where linked.class_id=c.id))
  then raise exception 'classroom_reconciliation_required'; end if;

  insert into private.subject_classrooms(class_id,school_id,academic_year_id,school_class_id,grade_id,subject_id,
    subject_program_id,creator_id,current_teacher_id,current_assignment_id,generated_title)
    values(gen_random_uuid(),p_school,p_year,v_group,v_teacher.grade_id,v_teacher.subject_id,p_program,
           p_actor,p_actor,gen_random_uuid(),v_teacher.title||p_designation)
    returning * into room;
  insert into public.classes(id,school_id,academic_year_id,teacher_id,subject_id,grade_id,name,academic_year,join_code,is_active)
    values(room.class_id,p_school,p_year,p_actor,room.subject_id,room.grade_id,room.generated_title,v_label,null,true);
  v_time:=clock_timestamp();
  insert into public.teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,
                                         subject_program_id,status,valid_from,valid_to,created_by)
    values(room.current_assignment_id,p_school,p_year,room.class_id,v_member,p_program,
           'active',v_time,v_teacher.valid_to,p_actor);
  insert into private.classroom_reconciliation(class_id,school_id) values(room.class_id,p_school);
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(p_school,'subject_classroom_created',p_actor,jsonb_build_object(
      'classId',room.class_id,'schoolClassId',v_group,'assignmentId',room.current_assignment_id,
      'subjectProgramId',p_program,'subjectId',room.subject_id));
  perform private.assert_year_actor_185(p_actor,p_session);
  perform private.current_classroom_assignment_185(p_school,p_year,room.class_id);
  return jsonb_build_object('status','created','classId',room.class_id,
    'assignmentId',room.current_assignment_id,'roster','pending');
end $$;

create function private.assert_claim_admin_185(p_actor uuid,p_session uuid,p_school uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  perform 1 from public.institutional_memberships m
    where m.school_id=p_school and m.person_id=p_actor and m.role='school_admin' and m.status='active'
      and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp()) for share;
  if not found or private.active_school_admin_14b(p_actor,p_school) is not true
  then raise exception 'teaching_claim_unavailable'; end if;
end $$;

-- Own-school case references only. A later page request rechecks authority.
create function public.service_list_teaching_claims_185(
  p_actor uuid,p_session uuid,p_school uuid,p_status text,p_after uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  if p_status is null or p_status not in ('open','retain','correction','handover','superseded') then
    raise exception 'teaching_claim_unavailable';
  end if;
  select coalesce(jsonb_agg(to_jsonb(page) order by page.id),'[]') into result from (
    select c.id,c.created_at,c.status,c.academic_year_id,sc.designation,sc.grade_id,room.subject_id,
           room.generated_title,c.requester_membership_id,c.assignment_id,c.decided_at
      from private.teaching_claims c
      join private.subject_classrooms room on room.class_id=c.class_id
      join private.school_classes sc on sc.id=room.school_class_id
      join private.school_year_context ctx on ctx.school_id=c.school_id and ctx.enabled
      where c.school_id=p_school and c.status=p_status and (p_after is null or c.id>p_after)
      order by c.id limit 50
  ) page;
  return result;
end $$;

-- Reads only the specific claim. The confirmation revision includes exact affected
-- IDs, without returning learner identities or invitation data in the preview.
create function public.service_review_teaching_claim_185(
  p_actor uuid,p_session uuid,p_school uuid,p_case uuid
) returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  claim private.teaching_claims%rowtype; room private.subject_classrooms%rowtype;
  grp private.school_classes%rowtype; assignment public.teacher_assignments%rowtype;
  yr public.academic_years%rowtype; current_ctx private.school_year_context%rowtype;
  v_invitations uuid[]; v_codes uuid[]; v_enrollments uuid[]; v_others uuid[];
  v_incumbent uuid; v_requester uuid; v_rev text; v_history jsonb; v_authority jsonb;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  select * into current_ctx from private.school_year_context where school_id=p_school and enabled for share;
  if not found then raise exception 'teaching_claim_unavailable'; end if;
  select sc.* into grp from private.teaching_claims c
    join private.subject_classrooms r on r.class_id=c.class_id
    join private.school_classes sc on sc.id=r.school_class_id
    where c.id=p_case and c.school_id=p_school for update of sc;
  if not found then raise exception 'teaching_claim_unavailable'; end if;
  select * into strict claim from private.teaching_claims where id=p_case and school_id=p_school for update;
  select * into strict room from private.subject_classrooms where class_id=claim.class_id for update;
  select * into strict yr from public.academic_years where id=claim.academic_year_id and school_id=p_school for share;
  select * into strict assignment from public.teacher_assignments
    where id=claim.assignment_id and class_id=room.class_id and school_id=p_school
      and academic_year_id=yr.id and subject_program_id=room.subject_program_id;
  select person_id into strict v_requester from public.institutional_memberships
    where id=claim.requester_membership_id and school_id=p_school and role='teacher';
  select person_id into strict v_incumbent from public.institutional_memberships
    where id=assignment.teacher_membership_id and school_id=p_school and role='teacher';
  if claim.status='open' then
    if current_ctx.current_year_id<>yr.id or yr.status<>'active' or clock_timestamp()::date not between yr.starts_on and yr.ends_on
       or room.current_assignment_id<>claim.assignment_id or v_incumbent<>room.current_teacher_id
    then raise exception 'teaching_claim_changed'; end if;
    -- Follow the existing offboarding locks before locking invitation and assignment rows.
    perform pg_advisory_xact_lock(hashtextextended('teacher-offboarding:'||m.id::text,0))
      from public.institutional_memberships m
      where m.id in (assignment.teacher_membership_id,claim.requester_membership_id) order by m.id;
    perform 1 from public.classes where id=room.class_id and teacher_id=v_incumbent and is_active for update;
    if not found then raise exception 'teaching_claim_changed'; end if;
    select * into assignment from public.teacher_assignments
      where id=claim.assignment_id and status='active' and valid_from<=clock_timestamp()
        and valid_to>clock_timestamp() for update;
    if not found then raise exception 'teaching_claim_changed'; end if;
    v_invitations:=array(select id from public.institutional_invitations
      where teacher_assignment_id=assignment.id and used_at is null and revoked_at is null order by id for update);
    v_codes:=array(select id from public.institutional_join_codes
      where teacher_assignment_id=assignment.id and used_at is null and revoked_at is null order by id for update);
    v_enrollments:=array(select id from public.institutional_class_enrollments
      where class_id=room.class_id and status='active' order by id for update);
    v_others:=array(select id from private.teaching_claims
      where class_id=room.class_id and status='open' and id<>p_case order by id for update);
    select jsonb_agg(to_jsonb(witness) order by witness.id) into v_authority from (
      select m.id,m.person_id,m.status,m.valid_from,m.valid_to,
             ta.id grant_id,ta.valid_from grant_from,ta.valid_to grant_to
      from public.institutional_memberships m
      join public.teacher_subject_authorizations ta on ta.teacher_membership_id=m.id
        and ta.school_id=m.school_id and ta.subject_id=room.subject_id and ta.status='active'
      where m.id in (assignment.teacher_membership_id,claim.requester_membership_id)
        and m.school_id=p_school for share
    ) witness;
    v_rev:=encode(sha256(convert_to(jsonb_build_array(current_ctx.revision,yr,grp,claim,room,assignment,v_authority,
      v_invitations,v_codes,v_enrollments,v_others)::text,'UTF8')),'hex');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('event',a.event,'actorId',a.actor_id,
      'actorName',(select display_name from public.profiles p where p.id=a.actor_id and exists (
        select from public.institutional_memberships m where m.person_id=p.id and m.school_id=p_school
          and m.role in ('teacher','school_admin'))),
      'time',a.created_at,'details',a.details) order by a.created_at,a.id),'[]')
    into v_history from private.progression_audit a
    where a.school_id=p_school and a.details->>'caseId'=p_case::text;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  return jsonb_build_object('caseId',claim.id,'status',claim.status,'classId',room.class_id,
    'yearId',yr.id,'year',yr.label,'subjectId',room.subject_id,'gradeId',grp.grade_id,
    'designation',grp.designation,'title',room.generated_title,'assignmentId',claim.assignment_id,
    'incumbentId',v_incumbent,'requesterId',v_requester,'createdAt',claim.created_at,
    'incumbentName',(select display_name from public.profiles where id=v_incumbent),
    'requesterName',(select display_name from public.profiles where id=v_requester),
    'reason','occupied_subject','decidedAt',claim.decided_at,'revision',v_rev,'history',v_history,
    'impact',case when v_rev is not null then jsonb_build_object('activeEnrollments',cardinality(v_enrollments),
      'pendingInvitations',cardinality(v_invitations),'pendingJoinCodes',cardinality(v_codes),
      'otherOpenClaims',cardinality(v_others),'handoverFrom',v_incumbent,'handoverTo',v_requester) end);
end $$;

-- 04 replaces this function transactionally. Until then, never split a live
-- roster from its assignment or repoint historical enrollment/evidence IDs.
create function private.reassign_subject_enrollments_185(
  p_school uuid,p_class uuid,p_from uuid,p_to uuid,p_actor uuid,p_effective timestamptz
) returns void language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.institutional_class_enrollments where class_id=p_class and status='active')
  then raise exception 'classroom_roster_reconciliation_required'; end if;
end $$;

create function public.service_resolve_teaching_claim_185(
  p_actor uuid,p_session uuid,p_school uuid,p_case uuid,p_revision text,p_decision text,p_reason text
) returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  claim private.teaching_claims%rowtype; room private.subject_classrooms%rowtype;
  preview jsonb; next_teacher record; v_now timestamptz; v_replacement uuid; v_other uuid;
begin
  if p_decision is null or p_decision not in ('retain','correction','handover')
     or p_revision is null or p_reason is null or length(btrim(p_reason)) not between 1 and 500
     or p_reason !~ '[^[:space:]]'
  then raise exception 'teaching_claim_decision_invalid'; end if;
  preview:=public.service_review_teaching_claim_185(p_actor,p_session,p_school,p_case);
  select * into strict claim from private.teaching_claims where id=p_case and school_id=p_school;
  if claim.status<>'open' then
    if claim.status=p_decision and claim.decided_by=p_actor and claim.preview_revision=p_revision
       and claim.resolution_reason=btrim(p_reason) then
      return jsonb_build_object('caseId',p_case,'status',claim.status,'replacementId',claim.replacement_id);
    end if;
    raise exception 'teaching_claim_changed';
  end if;
  if p_revision is distinct from (preview->>'revision') then raise exception 'teaching_claim_changed'; end if;
  select * into strict room from private.subject_classrooms where class_id=claim.class_id;
  if p_decision='handover' then
    select * into next_teacher from private.classroom_teacher_185(p_school,room.academic_year_id,
      claim.requester_membership_id,room.subject_program_id);
    if next_teacher.person_id=room.current_teacher_id or next_teacher.person_id<>(preview->>'requesterId')::uuid
       or next_teacher.grade_id<>room.grade_id or next_teacher.subject_id<>room.subject_id
    then raise exception 'teaching_claim_changed'; end if;
    v_replacement:=gen_random_uuid();
  end if;
  v_now:=clock_timestamp();
  if p_decision='handover' then
    update public.institutional_invitations set revoked_at=v_now
      where teacher_assignment_id=claim.assignment_id and revoked_at is null and used_at is null;
    update public.institutional_join_codes set revoked_at=v_now
      where teacher_assignment_id=claim.assignment_id and revoked_at is null and used_at is null;
    update public.teacher_assignments set valid_to=v_now,status='ended',ended_by=p_actor,end_reason='transfer'
      where id=claim.assignment_id and status='active' and valid_from<v_now and valid_to>v_now;
    if not found then raise exception 'teaching_claim_changed'; end if;
    update private.subject_classrooms set current_assignment_id=v_replacement,
      current_teacher_id=next_teacher.person_id,revision=revision+1 where class_id=room.class_id;
    -- Only the current compatibility projection changes. The creator and old
    -- assignment, enrollment, response and private draft identities remain intact.
    update public.classes set teacher_id=next_teacher.person_id where id=room.class_id;
    insert into public.teacher_assignments(id,school_id,academic_year_id,class_id,teacher_membership_id,
           subject_program_id,status,valid_from,valid_to,created_by)
      values(v_replacement,p_school,room.academic_year_id,room.class_id,claim.requester_membership_id,
        room.subject_program_id,'active',v_now,next_teacher.valid_to,p_actor);
  end if;
  update private.teaching_claims set status=p_decision,resolution_reason=btrim(p_reason),
    decided_at=v_now,decided_by=p_actor,preview_revision=p_revision,replacement_id=v_replacement where id=claim.id;
  if p_decision='handover' then
    for v_other in
      update private.teaching_claims set status='superseded',decided_by=p_actor,decided_at=v_now,
        resolution_reason='assignment_changed'
        where class_id=room.class_id and id<>p_case and status='open' returning id
    loop
      insert into private.progression_audit(school_id,event,actor_id,details)
        values(p_school,'teaching_claim_superseded',p_actor,jsonb_build_object('caseId',v_other,'byCaseId',p_case));
    end loop;
    perform private.reassign_subject_enrollments_185(p_school,room.class_id,claim.assignment_id,v_replacement,p_actor,v_now);
    perform private.current_classroom_assignment_185(p_school,room.academic_year_id,room.class_id);
  end if;
  update private.classroom_reconciliation set pending=true,revision=revision+1 where class_id=room.class_id;
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(p_school,'teaching_claim_resolved',p_actor,jsonb_build_object('caseId',p_case,
      'classId',room.class_id,'decision',p_decision,'reason',btrim(p_reason),'effectiveAt',v_now,
      'beforeAssignmentId',claim.assignment_id,'afterAssignmentId',coalesce(v_replacement,claim.assignment_id),
      'impact',preview->'impact'));
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  return jsonb_build_object('caseId',p_case,'status',p_decision,'replacementId',v_replacement);
end $$;

revoke all on function private.guard_classroom_identity_185(),
  private.classroom_teacher_185(uuid,uuid,uuid,uuid),
  private.current_classroom_assignment_185(uuid,uuid,uuid),
  private.assert_claim_admin_185(uuid,uuid,uuid),
  private.reassign_subject_enrollments_185(uuid,uuid,uuid,uuid,uuid,timestamptz)
  from public,anon,authenticated,service_role;
revoke all on function public.service_create_subject_classroom_185(uuid,uuid,uuid,uuid,uuid,text),
  public.service_list_teaching_claims_185(uuid,uuid,uuid,text,uuid),
  public.service_review_teaching_claim_185(uuid,uuid,uuid,uuid),
  public.service_resolve_teaching_claim_185(uuid,uuid,uuid,uuid,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.service_create_subject_classroom_185(uuid,uuid,uuid,uuid,uuid,text),
  public.service_list_teaching_claims_185(uuid,uuid,uuid,text,uuid),
  public.service_review_teaching_claim_185(uuid,uuid,uuid,uuid),
  public.service_resolve_teaching_claim_185(uuid,uuid,uuid,uuid,text,text,text)
  to service_role;
commit;
