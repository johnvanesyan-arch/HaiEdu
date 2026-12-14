-- Disposable school-by-school rehearsal after 06. No deployment or auto-enable.
-- Existing classes, assignments, memberships, invitation grants and work retain
-- their original IDs. The administrator supplies a separate reviewed roster.
begin;

create table private.year_mapping_plans_185 (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  year_id uuid not null,
  evidence_id uuid not null,
  manifest jsonb not null,
  revision text not null,
  snapshot jsonb not null,
  state text not null default 'preview' check(state in ('preview','confirmed','staged','enabled','withdrawn')),
  approved_by uuid references public.profiles(id),
  processed integer not null default 0 check(processed between 0 and 5000),
  foreign key(year_id,school_id) references public.academic_years(id,school_id)
);
create unique index one_year_mapping_185 on private.year_mapping_plans_185(school_id)
  where state<>'withdrawn';

create table private.year_mapping_receipts_185 (
  school_id uuid not null references public.schools(id),
  request_id uuid not null,
  request_hash text not null,
  result jsonb not null,
  primary key(school_id,request_id)
);
alter table private.year_mapping_plans_185 enable row level security;
alter table private.year_mapping_receipts_185 enable row level security;
revoke all on private.year_mapping_plans_185,private.year_mapping_receipts_185
  from public,anon,authenticated,service_role;

create type private.mapping_group_185 as (id uuid,"gradeId" uuid,designation text);
create type private.mapping_room_185 as ("classId" uuid,"groupId" uuid,"assignmentId" uuid,"creatorId" uuid);
create type private.mapping_student_185 as (id uuid,"studentId" uuid,"membershipId" uuid,"groupId" uuid);

create function private.mapping_digest_185(v jsonb)
returns text language sql immutable strict set search_path=pg_catalog,pg_temp as $$
  select encode(sha256(convert_to(v::text,'UTF8')),'hex')
$$;

-- Bind approval to exact source facts, including ended rows. Do not store names,
-- invitation tokens, answers or student submissions in the revision or the audit.
create function private.mapping_snapshot_185(s uuid,y uuid)
returns jsonb language sql stable set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
  with facts(kind,identity) as (
    select 'years',jsonb_build_array(id,label,starts_on,ends_on,status)
      from public.academic_years where school_id=s
    union all
    select 'memberships',jsonb_build_array(m.id,m.person_id,m.role,m.valid_from,m.valid_to,m.status,p.role,p.account_status)
      from public.institutional_memberships m join public.profiles p on p.id=m.person_id where m.school_id=s
    union all
    select 'grants',jsonb_build_array(id,subject_id,teacher_membership_id,status,valid_from,valid_to)
      from public.teacher_subject_authorizations where school_id=s
    union all
    select 'rooms',jsonb_build_array(id,grade_id,subject_id,teacher_id,created_at,is_active,
      private.mapping_digest_185(to_jsonb(name))) from public.classes where school_id=s and academic_year_id=y
    union all
    select 'assignments',jsonb_build_array(a.id,a.class_id,a.teacher_membership_id,a.subject_program_id,
        a.status,a.valid_from,a.valid_to,p.grade_id,p.subject_id,p.status,p.effective_from,p.effective_to)
      from public.teacher_assignments a join public.subject_programs p on p.id=a.subject_program_id
      where a.school_id=s and a.academic_year_id=y
    union all
    select 'enrollments',jsonb_build_array(e.id,e.class_id,e.student_id,e.student_membership_id,e.teacher_assignment_id,
        e.subject_program_id,e.status,e.valid_from,e.valid_to,e.invitation_id,i.used_at,i.revoked_at)
      from public.institutional_class_enrollments e left join public.institutional_invitations i on i.id=e.invitation_id
      where e.school_id=s and e.academic_year_id=y
    union all
    -- The minimal SQL fixture has fewer provenance columns than the full schema.
    select 'sessions',jsonb_build_array(l.id,l.student_id,l.class_id,l.status,l.mode,l.started_at,l.completed_at,
        to_jsonb(l)->'teacher_assignment_id',to_jsonb(l)->'subject_program_id',
        to_jsonb(l)->'institutional_class_enrollment_id',to_jsonb(l)->'academic_context_status')
      from public.learning_sessions l where l.school_id=s and l.academic_year_id=y
  ), summaries as (
    select kind,count(*) as total,private.mapping_digest_185(jsonb_agg(identity order by identity)) as digest
      from facts group by kind
  )
  select jsonb_object_agg(kind,jsonb_build_object('total',total,'digest',digest)) from summaries
$$;

-- No title parsing, letter normalization, or group inference from enrollment.
-- Only an exact match permits adoption. An ambiguous school stays on legacy
-- reads until the school submits a reconciled manifest in a new preview.
create function private.validate_mapping_185(s uuid,y uuid,b jsonb)
returns void language plpgsql set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  groups private.mapping_group_185[];
  rooms private.mapping_room_185[];
  roster private.mapping_student_185[];
  finish date;
  t timestamptz:=clock_timestamp();
begin
  select ends_on into finish from public.academic_years where school_id=s and id=y
    and status='active' and t::date between starts_on and ends_on;
  if not found or exists(select from public.academic_years where school_id=s and status='active' and id<>y)
    then raise exception 'mapping_year_unavailable'; end if;
  if jsonb_typeof(b->'groups') is distinct from 'array' or jsonb_typeof(b->'rooms') is distinct from 'array'
    or jsonb_typeof(b->'placements') is distinct from 'array' or (b->>'evidenceId')::uuid is null
    or jsonb_array_length(b->'groups') not between 1 and 100
    or jsonb_array_length(b->'rooms')>250 or jsonb_array_length(b->'placements') not between 1 and 5000
  then raise exception 'mapping_input_invalid'; end if;
  groups:=array(select g from jsonb_populate_recordset(null::private.mapping_group_185,b->'groups') g);
  rooms:=array(select c from jsonb_populate_recordset(null::private.mapping_room_185,b->'rooms') c);
  roster:=array(select p from jsonb_populate_recordset(null::private.mapping_student_185,b->'placements') p);
  -- Require the canonical JSON shape, including exact UUID representations.
  if b<>jsonb_build_object('evidenceId',(b->>'evidenceId')::uuid,'groups',groups,'rooms',rooms,'placements',roster)
    or (select count(distinct id) from unnest(groups))<>cardinality(groups)
    or (select count(distinct ("gradeId",designation)) from unnest(groups))<>cardinality(groups)
    or exists(select from unnest(groups) g left join public.grades d on d.id=g."gradeId"
      where d.id is null or g.designation is null or g.designation collate "C" not in ('A','B','C','D','E'))
    or (select count(distinct id) from unnest(roster))<>cardinality(roster)
    or (select count(distinct "studentId") from unnest(roster))<>cardinality(roster)
    or (select count(distinct "classId") from unnest(rooms))<>cardinality(rooms)
  then raise exception 'mapping_input_invalid'; end if;

  -- Never hide an unresolved active student by submitting only the easy
  -- classrooms. Membership supplies a completeness check, never a group.
  if (select count(*) from public.institutional_memberships where school_id=s
        and role='student' and status='active' and valid_from<=t and (valid_to is null or t<valid_to))
      <>cardinality(roster)
    or (select count(*) from unnest(roster) r join unnest(groups) g on g.id=r."groupId"
      join public.institutional_memberships m on m.id=r."membershipId" and m.school_id=s
        and m.person_id=r."studentId" and m.role='student' and m.status='active'
        and m.valid_from<=t and (m.valid_to is null or t<m.valid_to)
      join public.profiles p on p.id=m.person_id and p.role='student' and p.account_status in ('active','suspended'))
      <>cardinality(roster)
  then raise exception 'mapping_roster_unresolved'; end if;

  -- A verified creator must be a teacher with assignment history in this
  -- classroom. The compatibility teacher must match the sole active assignee.
  if (select count(*) from public.classes where school_id=s and academic_year_id=y and is_active)<>cardinality(rooms)
    or (select count(distinct (r."groupId",c.subject_id)) from unnest(rooms) r
          join public.classes c on c.id=r."classId" and c.school_id=s and c.academic_year_id=y)<>cardinality(rooms)
    or (select count(*) from unnest(rooms) r
      join unnest(groups) g on g.id=r."groupId"
      join public.classes c on c.id=r."classId" and c.school_id=s and c.academic_year_id=y and c.is_active
        and c.grade_id=g."gradeId" and length(c.name) between 2 and 120
      join public.teacher_assignments a on a.id=r."assignmentId" and a.class_id=c.id
        and a.school_id=s and a.academic_year_id=y and a.status='active'
        and a.valid_from<=t and a.valid_to>t and a.valid_to<=(finish+1)::timestamptz
      join public.subject_programs pr on pr.id=a.subject_program_id and pr.grade_id=c.grade_id
        and pr.subject_id=c.subject_id and pr.status='published'
      join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=s
        and m.role='teacher' and m.person_id=c.teacher_id and m.status='active'
        and m.valid_from<=t and (m.valid_to is null or a.valid_to<=m.valid_to)
      join public.profiles p on p.id=m.person_id and p.role='teacher' and p.account_status='active'
      where exists(select from public.teacher_subject_authorizations ta where ta.school_id=s
        and ta.teacher_membership_id=m.id and ta.subject_id=c.subject_id and ta.status='active'
        and ta.valid_from<=t and (ta.valid_to is null or a.valid_to<=ta.valid_to))
      and not exists(select from public.teacher_assignments other where other.class_id=c.id
        and other.id<>a.id and other.status='active')
      and exists(select from public.teacher_assignments old_a
        join public.institutional_memberships old_m on old_m.id=old_a.teacher_membership_id
        where old_a.class_id=c.id and old_a.school_id=s and old_m.school_id=s and old_m.role='teacher'
          and old_m.person_id=r."creatorId" and old_a.status in ('active','ended'))
    )<>cardinality(rooms)
  then raise exception 'mapping_classrooms_unresolved'; end if;

  -- An approved group cannot silently drop a current grant, move it to
  -- another subject or revive an expired invitation-backed enrollment.
  if exists(
    select from public.institutional_class_enrollments e where e.school_id=s and e.academic_year_id=y
    and e.status='active' and not exists(
      select from unnest(roster) p join unnest(rooms) r on r."groupId"=p."groupId"
      join public.teacher_assignments a on a.id=r."assignmentId"
      join public.institutional_invitations i on i.id=e.invitation_id and i.school_id=s
        and i.academic_year_id=y and i.class_id=e.class_id and i.invited_role='student'
        and i.recipient_user_id=e.student_id and i.teacher_assignment_id=a.id
        and i.subject_program_id=a.subject_program_id and i.used_at is not null and i.revoked_at is null
      where r."classId"=e.class_id and r."assignmentId"=e.teacher_assignment_id and a.subject_program_id=e.subject_program_id
        and p."studentId"=e.student_id and p."membershipId"=e.student_membership_id and e.placement_intent_id is null
        and e.valid_from<=t and (e.valid_to is null or t<e.valid_to)))
  then raise exception 'mapping_grants_unresolved'; end if;
end $$;

-- Verify both directions, including the exact enrollment-to-placement join.
-- A changed ID with the same count is still a failed comparison.
create function private.mapping_parity_185(s uuid,y uuid,b jsonb,approver uuid)
returns void language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if exists(
    with expected as (
      select * from jsonb_populate_recordset(null::private.mapping_group_185,b->'groups')
    ), actual as (
      select * from private.school_classes where school_id=s and academic_year_id=y
    )
    select from expected e full join actual a using(id) where e.id is null or a.id is null
       or (a.grade_id,a.designation,a.created_by) is distinct from (e."gradeId",e.designation,approver)
  ) or exists(
    with expected as (
      select * from jsonb_populate_recordset(null::private.mapping_student_185,b->'placements')
    ), actual as (
      select * from private.school_placements where school_id=s and academic_year_id=y
    )
    select from expected e full join actual a using(id) where e.id is null or a.id is null
       or (a.student_id,a.student_membership_id,a.school_class_id,a.created_by)
          is distinct from (e."studentId",e."membershipId",e."groupId",approver)
       or a.plan_id is not null or a.ended_at is not null
  ) or exists(
    with expected as (
      select e.id,p.id placement_id,c.subject_id
        from public.institutional_class_enrollments e join public.classes c on c.id=e.class_id
        join private.school_placements p on p.student_membership_id=e.student_membership_id
          and p.school_id=e.school_id and p.academic_year_id=e.academic_year_id
        where e.school_id=s and e.academic_year_id=y and e.status='active'
    ), actual as (
      select * from private.placement_subject_intents where school_id=s and academic_year_id=y
    )
    select from expected e full join actual a on a.legacy_enrollment_id=e.id where e.id is null or a.id is null
       or (a.placement_id,a.subject_id,a.approved_by,a.status)
          is distinct from (e.placement_id,e.subject_id,approver,'fulfilled'::text)
  ) then raise exception 'mapping_staging_mismatch'; end if;
end $$;

-- A legacy insert can see the disabled flag, then wait on a parent FK
-- during enablement. Synchronize that writer with the migration only for
-- its pending school. A waiter that missed cutover must reload its context.
create function private.guard_mapping_writer_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.school_id is not null and exists(
    select from private.year_mapping_plans_185 where school_id=new.school_id and state in ('confirmed','staged')
  ) then
    perform pg_advisory_xact_lock_shared(hashtextextended('school-year:'||new.school_id::text,0));
    if exists(select from private.school_year_context where school_id=new.school_id and enabled)
      then raise exception 'mapping_context_changed'; end if;
  end if;
  return new;
end $$;
revoke all on function private.guard_mapping_writer_185() from public,anon,authenticated,service_role;
create trigger mapping_room_writer_185 before insert or update of school_id,academic_year_id,is_active on public.classes
  for each row execute function private.guard_mapping_writer_185();
create trigger mapping_assignment_writer_185 before insert or update of school_id,academic_year_id,status on public.teacher_assignments
  for each row execute function private.guard_mapping_writer_185();
create trigger mapping_grant_writer_185 before insert or update of school_id,academic_year_id,status on public.institutional_class_enrollments
  for each row execute function private.guard_mapping_writer_185();
create trigger mapping_member_writer_185 before insert or update of school_id,status on public.institutional_memberships
  for each row execute function private.guard_mapping_writer_185();

-- A service worker supplies a verified actor and session. Every command,
-- including exact receipt replay, checks current school-admin membership.
create function public.service_year_mapping_185(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_action text,p_request uuid,p_body jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  h text;
  previous private.year_mapping_receipts_185;
  plan private.year_mapping_plans_185;
  source jsonb;
  result jsonb;
  n integer;
  total integer;
  batch uuid[];
  link record;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  if p_request is null or p_action is null or p_action not in ('preview','confirm','stage','withdraw','enable')
    or jsonb_typeof(p_body) is distinct from 'object' or p_year is null then raise exception 'mapping_input_invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  h:=private.mapping_digest_185(jsonb_build_array(p_actor,p_school,p_year,p_action,p_body));
  select * into previous from private.year_mapping_receipts_185 where school_id=p_school and request_id=p_request;
  if found then
    if previous.request_hash<>h then raise exception 'mapping_receipt_conflict'; end if;
    return previous.result;
  end if;

  if p_action='preview' then
    if exists(select from private.year_mapping_plans_185 where school_id=p_school and state<>'withdrawn')
      or exists(select from private.school_year_context where school_id=p_school and (enabled or current_year_id<>p_year))
      or exists(select from private.school_classes where school_id=p_school and academic_year_id=p_year)
    then raise exception 'mapping_school_already_configured'; end if;
    perform private.validate_mapping_185(p_school,p_year,p_body);
    source:=private.mapping_snapshot_185(p_school,p_year);
    insert into private.year_mapping_plans_185(school_id,year_id,evidence_id,manifest,revision,snapshot)
      values(p_school,p_year,(p_body->>'evidenceId')::uuid,p_body,
        private.mapping_digest_185(jsonb_build_array(p_school,p_year,p_body,source)),source)
      returning * into plan;
  else
    if p_body-(case when p_action='stage' then array['planId','revision','limit'] else array['planId','revision'] end)
      <> '{}'::jsonb then raise exception 'mapping_input_invalid'; end if;
    select * into plan from private.year_mapping_plans_185
      where id=(p_body->>'planId')::uuid and school_id=p_school and year_id=p_year for update;
    if not found or plan.revision is distinct from p_body->>'revision' or plan.state in ('withdrawn','enabled')
      or plan.revision<>private.mapping_digest_185(jsonb_build_array(p_school,p_year,plan.manifest,plan.snapshot))
    then raise exception 'mapping_plan_unavailable'; end if;

    if p_action='confirm' then
      insert into private.school_year_context(school_id,current_year_id)
        values(p_school,p_year) on conflict(school_id) do nothing;
    end if;
    if p_action<>'withdraw' or plan.state<>'preview' then
      perform 1 from private.school_year_context where school_id=p_school and current_year_id=p_year and not enabled for update;
      if not found then raise exception 'mapping_disabled_context_required'; end if;
    end if;

    if p_action='withdraw' then
      -- Only unpublished, unreferenced shadow rows may be discarded. Receipts,
      -- source fingerprints and all public records remain. No live rollback.
      if plan.state<>'preview' then
        delete from private.placement_subject_intents i using
          jsonb_populate_recordset(null::private.mapping_student_185,plan.manifest->'placements') r
          where i.school_id=p_school and i.academic_year_id=p_year and i.placement_id=r.id and i.legacy_enrollment_id is not null;
        delete from private.school_placements p using
          jsonb_populate_recordset(null::private.mapping_student_185,plan.manifest->'placements') r
          where p.school_id=p_school and p.academic_year_id=p_year and p.id=r.id and p.created_by=plan.approved_by;
        delete from private.school_classes c using
          jsonb_populate_recordset(null::private.mapping_group_185,plan.manifest->'groups') g
          where c.school_id=p_school and c.academic_year_id=p_year and c.id=g.id and c.created_by=plan.approved_by;
      end if;
      plan.state:='withdrawn';
    else
      if p_action='enable' then
        if plan.state<>'staged' then raise exception 'mapping_wrong_phase'; end if;
        -- Brief school-local final gate, no provider locks. Refuse a busy
        -- witness instead of waiting behind classroom or membership changes.
        perform 1 from public.schools where id=p_school for update nowait;
        perform 1 from public.academic_years where school_id=p_school for update nowait;
        perform 1 from public.institutional_memberships m join public.profiles p on p.id=m.person_id
          where m.school_id=p_school for update of m nowait for share of p nowait;
        perform 1 from public.classes where school_id=p_school and academic_year_id=p_year for update nowait;
        perform 1 from public.teacher_assignments where school_id=p_school and academic_year_id=p_year for update nowait;
        perform 1 from public.institutional_class_enrollments e join public.institutional_invitations i on i.id=e.invitation_id
          where e.school_id=p_school and e.academic_year_id=p_year for share nowait;
      end if;
      if private.mapping_snapshot_185(p_school,p_year) is distinct from plan.snapshot
        then raise exception 'mapping_source_changed'; end if;
      perform private.validate_mapping_185(p_school,p_year,plan.manifest);
      total:=jsonb_array_length(plan.manifest->'placements');

      if p_action='confirm' and plan.state='preview' then
        if exists(select from private.school_classes where school_id=p_school and academic_year_id=p_year)
          then raise exception 'mapping_staging_mismatch'; end if;
        insert into private.school_classes(id,school_id,academic_year_id,grade_id,designation,created_by)
          select g.id,p_school,p_year,g."gradeId",g.designation,p_actor from
            jsonb_populate_recordset(null::private.mapping_group_185,plan.manifest->'groups') g;
        plan.approved_by:=p_actor;
        plan.state:='confirmed';
      elsif p_action='stage' and plan.state='confirmed' then
        n:=(p_body->>'limit')::integer;
        if jsonb_typeof(p_body->'limit') is distinct from 'number' or n not between 1 and 100
          then raise exception 'mapping_limit_invalid'; end if;
        with added as (
          insert into private.school_placements(id,school_id,academic_year_id,school_class_id,
              student_id,student_membership_id,created_by)
            select r.id,p_school,p_year,r."groupId",r."studentId",r."membershipId",plan.approved_by
              from jsonb_populate_recordset(null::private.mapping_student_185,plan.manifest->'placements') r
              order by r.id limit n offset plan.processed returning id
        ) select array_agg(id) into batch from added;
        if batch is null then raise exception 'mapping_staging_mismatch'; end if;
        -- One verified enrollment gives precisely one fulfilled subject, with no
        -- pending worker authority and no change to the invitation grant itself.
        insert into private.placement_subject_intents(school_id,academic_year_id,placement_id,subject_id,
            approved_by,status,reason,legacy_enrollment_id)
          select p_school,p_year,p.id,c.subject_id,plan.approved_by,'fulfilled',null,e.id
          from private.school_placements p join public.institutional_class_enrollments e
            on e.student_id=p.student_id and e.student_membership_id=p.student_membership_id
            and e.academic_year_id=p_year and e.school_id=p_school and e.status='active'
          join public.classes c on c.id=e.class_id where p.id=any(batch);
        plan.processed:=plan.processed+cardinality(batch);
        if plan.processed=total then
          perform private.mapping_parity_185(p_school,p_year,plan.manifest,plan.approved_by);
          plan.state:='staged';
        end if;
      elsif p_action='enable' and plan.state='staged' then
        perform private.mapping_parity_185(p_school,p_year,plan.manifest,plan.approved_by);
        -- Only install compatibility links at cutover. Installing them during
        -- staging would change the legacy rename/assignment guards too early.
        insert into private.subject_classrooms(class_id,school_id,academic_year_id,school_class_id,grade_id,
            subject_id,subject_program_id,creator_id,current_teacher_id,current_assignment_id,generated_title)
          select c.id,p_school,p_year,r."groupId",c.grade_id,c.subject_id,a.subject_program_id,r."creatorId",
            c.teacher_id,a.id,c.name
          from jsonb_populate_recordset(null::private.mapping_room_185,plan.manifest->'rooms') r
            join public.classes c on c.id=r."classId" join public.teacher_assignments a on a.id=r."assignmentId";
        insert into private.classroom_reconciliation(class_id,school_id,pending)
          select class_id,p_school,false from private.subject_classrooms
            where school_id=p_school and academic_year_id=p_year;
        update private.school_year_context set enabled=true,revision=revision+1 where school_id=p_school;
        for link in select class_id from private.subject_classrooms where school_id=p_school and academic_year_id=p_year
          order by class_id
        loop
          perform private.current_classroom_assignment_185(p_school,p_year,link.class_id);
        end loop;
        if private.mapping_snapshot_185(p_school,p_year) is distinct from plan.snapshot
          or (select count(*) from private.current_school_placements_185 where school_id=p_school)<>total
        then raise exception 'mapping_parity_failed'; end if;
        plan.state:='enabled';
      else raise exception 'mapping_wrong_phase'; end if;
    end if;
    update private.year_mapping_plans_185 set state=plan.state,processed=plan.processed,approved_by=plan.approved_by
      where id=plan.id;
  end if;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  result:=jsonb_build_object('planId',plan.id,'revision',plan.revision,'status',plan.state,
    'processed',plan.processed,'total',jsonb_array_length(plan.manifest->'placements'),
    'classrooms',jsonb_array_length(plan.manifest->'rooms'));
  if p_action='preview' then result:=result||jsonb_build_object('source',plan.snapshot); end if;
  insert into private.year_mapping_receipts_185 values(p_school,p_request,h,result);
  insert into private.progression_audit(school_id,event,actor_id,details)
    values(p_school,'mapping_'||p_action,p_actor,result||jsonb_build_object('requestId',p_request,
      'yearId',p_year,'evidenceId',plan.evidence_id,'batchCount',coalesce(cardinality(batch),0)));
  return result;
end $$;

revoke all on function private.mapping_digest_185(jsonb),private.mapping_snapshot_185(uuid,uuid),
  private.validate_mapping_185(uuid,uuid,jsonb),private.mapping_parity_185(uuid,uuid,jsonb,uuid)
  from public,anon,authenticated,service_role;
revoke all on function public.service_year_mapping_185(uuid,uuid,uuid,uuid,text,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.service_year_mapping_185(uuid,uuid,uuid,uuid,text,uuid,jsonb) to service_role;
commit;
