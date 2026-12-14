-- Read-only, exact evidence. Discovery and detail share one authorization
-- query. No historical write, new classroom entitlement or caller-selected
-- student. The surrounding service resolves actor and session from the caller.
begin;
-- This wrapper extends the existing access hint only after the actor checks
-- and immutable transition records from steps 07 and 10 are available.
do $$
begin
  if to_regprocedure('private.year_access_185(uuid,uuid,uuid)') is null
    or to_regclass('private.departures_185') is null then
    raise exception 'analytics_dependencies_missing';
  end if;
end $$;
create function public.service_year_analytics_185(
  p_actor uuid,p_session uuid,p_school uuid default null,p_year uuid default null,p_offset integer default 0
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare actor_role text; result jsonb; as_of timestamptz;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  select role::text into actor_role from public.profiles where id=p_actor;
  if actor_role not in ('school_admin','teacher','student') or (p_year is not null and p_school is null) then
    raise exception 'year_unavailable' using errcode='42501';
  end if;
  if p_offset is null or p_offset not between 0 and 100000 then
    raise exception 'analytics_invalid' using errcode='22023';
  end if;
  as_of:=clock_timestamp();
  with membership as materialized (
    select m.id,m.school_id,m.status
    from public.institutional_memberships m
    where m.person_id=p_actor and m.role=actor_role and (p_school is null or m.school_id=p_school)
      and m.valid_from<=as_of
      and ((m.status='active' and (m.valid_to is null or m.valid_to>as_of))
        or (actor_role='student' and m.status='ended' and m.end_reason in ('transfer','withdrawn')
          and m.valid_to<=as_of and exists(select from private.departures_185 d
            where d.school_id=m.school_id and d.membership_id=m.id and d.effective_at=m.valid_to)))
  ), candidates as materialized (
    select m.id member_id,m.school_id,s.name school_name,y.id year_id,y.label,y.starts_on,y.ends_on,
      case when y.status='active' and m.status='active' then 'current' else 'history' end scope
    from membership m
    join private.school_year_context c on c.school_id=m.school_id and c.enabled
    join public.schools s on s.id=c.school_id
    join public.academic_years y on y.school_id=c.school_id
    where (p_year is null or y.id=p_year)
      and ((y.id=c.current_year_id and y.status='active') or y.status in ('closed','archived'))
  ), teaching as materialized (
    -- Assignment, never creator or class title, is authoritative. A handover
    -- removes the previous teacher's current view. In a closed year a teacher
    -- sees their own segment only, while still authorized for that subject.
    select a.id,a.school_id,a.academic_year_id,a.teacher_membership_id
    from candidates c
    join public.teacher_assignments a on a.teacher_membership_id=c.member_id
      and a.school_id=c.school_id and a.academic_year_id=c.year_id
    join public.subject_programs sp on sp.id=a.subject_program_id
    join public.classes cl on cl.id=a.class_id and cl.school_id=c.school_id and cl.academic_year_id=c.year_id
      and cl.grade_id=sp.grade_id and cl.subject_id=sp.subject_id
    where actor_role='teacher' and a.valid_from<=as_of and a.valid_from::date<=c.ends_on
      and (a.valid_to is null or a.valid_to::date>=c.starts_on)
      and ((c.scope='history' and a.status in ('active','ended'))
        or (c.scope='current' and cl.is_active and a.status='active'
          and (a.valid_to is null or a.valid_to>as_of)
          and exists(select from private.subject_classrooms sc where sc.class_id=cl.id
            and sc.current_assignment_id=a.id and sc.current_teacher_id=p_actor)))
      and (select count(*) from public.teacher_subject_authorizations g
        where g.school_id=c.school_id and g.teacher_membership_id=c.member_id and g.subject_id=sp.subject_id
          and g.status='active' and g.valid_from<=as_of and (g.valid_to is null or g.valid_to>as_of))=1
  ), visible as materialized (
    select c.* from candidates c where actor_role='school_admin'
      or (actor_role='teacher' and exists(select from teaching t where t.school_id=c.school_id
        and t.academic_year_id=c.year_id and t.teacher_membership_id=c.member_id))
      or (actor_role='student' and (
        exists(select from private.school_placements p where p.student_id=p_actor
          and p.school_id=c.school_id and p.academic_year_id=c.year_id and p.student_membership_id=c.member_id
          and (p.plan_id is null or exists(select from private.progression_plans pl
            where pl.id=p.plan_id and pl.status='activated')))
        or exists(select from public.institutional_class_enrollments e where e.student_id=p_actor
          and e.school_id=c.school_id and e.academic_year_id=c.year_id and e.student_membership_id=c.member_id
          and e.valid_from<=as_of and e.status in ('active','ended'))))
  ), years as (
    -- A returning student may have two successive memberships in one school.
    select school_id,school_name,year_id,label,starts_on,ends_on,
      case when bool_or(scope='current') then 'current' else 'history' end scope
    from visible group by school_id,school_name,year_id,label,starts_on,ends_on
  ), selection as (
    select jsonb_build_object('schoolId',school_id,'schoolName',school_name,
      'yearId',year_id,'label',label,'scope',scope) head,starts_on,school_id,year_id
    from years order by starts_on desc,school_id,year_id limit 21 offset (case when p_year is null then p_offset else 0 end)
  ), page as (
    select *,row_number() over(order by starts_on desc,school_id,year_id) n from selection
  ), evidence as (
    -- Never fill a missing link using a current release, class name or roster.
    -- Governed unit and immutable blueprint must agree when both are present.
    select cl.id class_id,cl.name title,a.id assignment_id,g.grade_number grade,
      sub.id subject_id,sub.name_hy subject,sp.id programme_id,r.id release_id,r.release_number,
      u.unit_id,u.title_hy_snapshot unit_title,count(*) sessions,
      count(*) filter(where l.status='completed' and l.completed_at is not null) completed,
      count(*) filter(where l.mode='mastery_check' and l.status='completed' and l.completed_at is not null
        and l.assessment_result='passed' and exists(select from public.mastery_check_attempts ma
          where ma.learning_session_id=l.id and ma.status='completed' and ma.provenance_status='exact'
            and ma.completed_at is not null and ma.result='passed')) mastered
    from years y
    join public.learning_sessions l on l.school_id=y.school_id and l.academic_year_id=y.year_id
    join public.institutional_class_enrollments e on e.id=l.institutional_class_enrollment_id
      and e.school_id=l.school_id and e.academic_year_id=l.academic_year_id and e.student_id=l.student_id
      and e.class_id=l.class_id and e.teacher_assignment_id=l.teacher_assignment_id
      and e.subject_program_id=l.subject_program_id and e.status in ('active','ended')
    join public.institutional_memberships sm on sm.id=e.student_membership_id and sm.school_id=e.school_id
      and sm.person_id=l.student_id and sm.role='student'
    join public.teacher_assignments a on a.id=l.teacher_assignment_id and a.school_id=l.school_id
      and a.academic_year_id=l.academic_year_id and a.class_id=l.class_id and a.subject_program_id=l.subject_program_id
      and a.status in ('active','ended')
    join public.classes cl on cl.id=l.class_id and cl.school_id=l.school_id and cl.academic_year_id=l.academic_year_id
    join public.subject_programs sp on sp.id=l.subject_program_id and sp.grade_id=cl.grade_id and sp.subject_id=cl.subject_id
    join public.grades g on g.id=sp.grade_id
    join public.subjects sub on sub.id=sp.subject_id
    join public.curriculum_releases r on r.id=l.curriculum_release_id and r.subject_program_id=sp.id
    join public.assessment_blueprints b on b.id=l.assessment_blueprint_id and b.curriculum_release_id=r.id
      and b.purpose=l.mode and (l.governed_unit_id is null or l.governed_unit_id=b.unit_id)
    join public.curriculum_release_units u on u.curriculum_release_id=r.id and u.unit_id=b.unit_id
      and u.unit_code_snapshot=l.unit_code
    where p_year is not null and l.school_id=p_school and l.academic_year_id=p_year
      and l.academic_context_status='exact' and l.provenance_status='exact'
      and l.started_at::date between y.starts_on and y.ends_on and l.started_at<=as_of
      and l.started_at>=e.valid_from and (e.valid_to is null or l.started_at<e.valid_to)
      and l.started_at>=a.valid_from and (a.valid_to is null or l.started_at<a.valid_to)
      and l.started_at>=sm.valid_from and (sm.valid_to is null or l.started_at<sm.valid_to)
      and (actor_role='school_admin'
        or (actor_role='student' and l.student_id=p_actor
          and exists(select from visible v where v.member_id=e.student_membership_id))
        or (actor_role='teacher' and exists(select from teaching t where t.id=a.id)))
    group by cl.id,a.id,g.id,sub.id,sp.id,r.id,u.curriculum_release_id,u.unit_id
    order by cl.id,a.id,sp.id,r.id,u.unit_id limit 21 offset p_offset
  ), rows_page as (
    select *,row_number() over(order by class_id,assignment_id,programme_id,release_id,unit_id) n from evidence
  )
  select jsonb_build_object('role',actor_role,'readOnly',true,'offset',p_offset) ||
    case when p_year is null then jsonb_build_object('years',coalesce(
      (select jsonb_agg(head order by n) from page where n<=20),'[]'::jsonb),
      'hasMore',exists(select from page where n=21))
    else (select head from page limit 1) || jsonb_build_object('rows',coalesce(
      (select jsonb_agg(jsonb_build_object('classId',class_id,'title',title,'assignmentId',assignment_id,
        'grade',grade,'subjectId',subject_id,'subject',subject,'programmeId',programme_id,
        'releaseId',release_id,'releaseNumber',release_number,'unitId',unit_id,'unitTitle',unit_title,
        'sessions',sessions,'completed',completed,'mastered',mastered) order by n)
      from rows_page where n<=20),'[]'::jsonb),'hasMore',exists(select from rows_page where n=21)) end
  into result;
  if result is null then raise exception 'year_unavailable' using errcode='42501'; end if;
  return result;
end $$;
revoke all on function public.service_year_analytics_185(uuid,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.service_year_analytics_185(uuid,uuid,uuid,uuid,integer) to service_role;

-- The previous access check remains authoritative for every current school.
-- An exited learner can discover only the personal history surface. Explicit
-- school selection never goes through this fallback.
create function private.year_access_with_history_185(p_actor uuid,p_session uuid,p_school uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare hint jsonb; available jsonb;
begin
  hint:=private.year_access_185(p_actor,p_session,p_school);
  if p_school is null and hint='{}'::jsonb and exists(
    select from public.institutional_memberships m
    join public.profiles p on p.id=m.person_id and p.role='student' and p.account_status='active'
    join private.school_year_context c on c.school_id=m.school_id and c.enabled
    where m.person_id=p_actor and m.role='student' and m.status='ended' and m.end_reason in ('transfer','withdrawn')
  ) then
    available:=public.service_year_analytics_185(p_actor,p_session,null,null,0);
    if available->>'role'='student' and jsonb_array_length(available->'years')>0 then
      return jsonb_build_object('yearAccess',jsonb_build_object('actorId',p_actor,'historyOnly',true));
    end if;
  end if;
  return hint;
end $$;
revoke all on function private.year_access_with_history_185(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.year_access_with_history_185(uuid,uuid,uuid) to service_role;
create or replace function public.service_year_access_185(p_actor uuid,p_session uuid,p_school uuid default null)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.year_access_with_history_185(p_actor,p_session,p_school);
$$;
revoke all on function public.service_year_access_185(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.service_year_access_185(uuid,uuid,uuid) to service_role;
commit;
