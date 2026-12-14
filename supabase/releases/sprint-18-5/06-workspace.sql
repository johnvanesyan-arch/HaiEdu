-- Read-only workspace bootstrap after 05. This procedure grants no delivery or
-- edit rights. Each command still resolves the caller and its own prerequisites.
begin;

create function public.service_year_workspace_185(p_actor uuid, p_session uuid, p_school uuid)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  ctx jsonb;
  current_id uuid;
  member public.institutional_memberships;
  result jsonb;
  options jsonb;
begin
  -- The context service checks the verified actor, session, exact membership,
  -- school flag and active year. The role never comes from the request body.
  ctx := public.service_year_context_185(p_actor,p_session,p_school,null);
  current_id := (ctx->>'yearId')::uuid;
  select m.* into member
    from public.institutional_memberships m
    where m.person_id=p_actor and m.school_id=p_school and m.role=ctx->>'role'
      and m.status='active' and m.valid_from<=clock_timestamp()
      and (m.valid_to is null or clock_timestamp()<m.valid_to)
    for share;
  if not found then raise exception 'year_unavailable' using errcode='42501'; end if;

  -- Mirror the personal history predicates of service_year_context_185 in one
  -- query. A closed year alone does not establish a learner or teacher link.
  select jsonb_build_object('schoolName',school.name,'context',ctx,'history',coalesce((
    select jsonb_agg(jsonb_build_object('id',y.id,'label',y.label) order by y.starts_on desc,y.id)
    from public.academic_years y
    where y.school_id=school.id and y.status='closed' and (
      member.role='school_admin'
      or (member.role='student' and exists (
        select from private.school_placements r
        where r.school_id=y.school_id and r.academic_year_id=y.id
          and r.student_id=p_actor and r.student_membership_id=member.id
          and (r.plan_id is null or exists (
            select from private.progression_plans p
            where p.id=r.plan_id and p.school_id=y.school_id and p.target_year_id=y.id and p.status='activated'
          ))
      ))
      or (member.role='teacher' and exists (
        select from private.subject_classrooms r
          join public.classes c on c.id=r.class_id and c.school_id=r.school_id and c.academic_year_id=r.academic_year_id
          join public.teacher_assignments a on a.class_id=r.class_id and a.school_id=r.school_id
            and a.academic_year_id=r.academic_year_id and a.teacher_membership_id=member.id
        where r.school_id=y.school_id and r.academic_year_id=y.id
      ))
    )
  ),'[]'::jsonb)) into result from public.schools school where school.id=p_school;
  if not found then raise exception 'year_unavailable' using errcode='42501'; end if;

  if member.role='teacher' then
    -- Intersect the current school's prepared groups, this teacher's effective
    -- subject grants and the same live publication gate used by fulfillment.
    with prepared as (
      select c.grade_id, y.ends_on, jsonb_agg(c.designation order by c.designation) as designations
      from private.school_classes c
        join public.academic_years y on y.id=c.academic_year_id and y.school_id=c.school_id
      where c.school_id=p_school and c.academic_year_id=current_id and y.status='active'
        and clock_timestamp()::date between y.starts_on and y.ends_on
      group by c.grade_id,y.ends_on
    ), candidates as materialized (
      select sp.id, s.id as subject_id, btrim(s.name_hy) as subject_name, g.id as grade_id,
        g.grade_number, k.designations, k.ends_on, a.valid_to
      from public.teacher_subject_authorizations a
        join public.subjects s on s.id=a.subject_id and s.status='published' and btrim(s.name_hy)<>''
        join public.subject_programs sp on sp.subject_id=s.id and sp.status='published'
        join public.grades g on g.id=sp.grade_id and g.grade_number>0
        join prepared k on k.grade_id=g.id
      where a.school_id=p_school and a.teacher_membership_id=member.id and a.status='active'
        and a.valid_from<=clock_timestamp() and (a.valid_to is null or clock_timestamp()<a.valid_to)
      for share of a
    ), eligible as materialized (
      -- Check delivery only for this teacher's candidates. Recheck grant expiry
      -- after the publication checks, which can wait for concurrent writers.
      select c.*,private.delivery_until_185(c.grade_id,c.subject_id,c.id) as delivery_until
      from candidates c
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',e.id,'subjectId',e.subject_id,'subjectName',e.subject_name,
      'gradeId',e.grade_id,'grade',e.grade_number,'designations',e.designations
    ) order by e.subject_name,e.grade_number,e.id),'[]'::jsonb)
    into options
    from eligible e
    where e.delivery_until>clock_timestamp() and (e.valid_to is null or clock_timestamp()<e.valid_to)
      and clock_timestamp()::date<=e.ends_on;
    result := result || jsonb_build_object('programmes',options);
  elsif member.role='school_admin' then
    -- Keep each list on the same school/year snapshot. The roster is sourced
    -- from canonical placements, never inferred from subject enrollments.
    select jsonb_build_object(
      'drafts',coalesce((
        select jsonb_agg(jsonb_build_object('id',y.id,'label',y.label,'startsOn',y.starts_on,'endsOn',y.ends_on)
          order by y.starts_on,y.id)
        from public.academic_years y where y.school_id=p_school and y.status='draft'
      ),'[]'::jsonb),
      'grades',coalesce((
        select jsonb_agg(jsonb_build_object('id',g.id,'grade',g.grade_number) order by g.grade_number,g.id)
        from public.grades g where g.grade_number>0
      ),'[]'::jsonb),
      'subjects',coalesce((
        select jsonb_agg(jsonb_build_object('id',s.id,'name',btrim(s.name_hy)) order by s.name_hy,s.id)
        from public.subjects s where s.status='published' and btrim(s.name_hy)<>''
      ),'[]'::jsonb),
      'groups',coalesce((
        select jsonb_agg(jsonb_build_object('id',k.id,'yearId',y.id,'gradeId',g.id,'grade',g.grade_number,
          'designation',k.designation,'sourceClassId',link.source_school_class_id)
          order by y.starts_on,g.grade_number,k.designation,k.id)
        from private.school_classes k
          join public.academic_years y on y.id=k.academic_year_id and y.school_id=k.school_id
          join public.grades g on g.id=k.grade_id
          left join private.school_class_continuations link on link.school_id=k.school_id
            and link.target_year_id=y.id and link.target_school_class_id=k.id and link.source_year_id=current_id
        where k.school_id=p_school and (y.id=current_id or y.status='draft')
      ),'[]'::jsonb),
      'students',coalesce((
        select jsonb_agg(jsonb_build_object('id',r.student_id,'name',p.display_name,
          'placementId',r.id,'groupId',r.school_class_id) order by r.school_class_id,p.display_name,r.student_id)
        from private.current_school_placements_185 r
          join public.profiles p on p.id=r.student_id and p.role='student' and p.account_status in ('active','suspended')
          join public.institutional_memberships m on m.id=r.student_membership_id
            and m.school_id=r.school_id and m.person_id=r.student_id and m.role='student'
        where r.school_id=p_school and r.academic_year_id=current_id and m.status='active'
          and m.valid_from<=clock_timestamp() and (m.valid_to is null or clock_timestamp()<m.valid_to)
      ),'[]'::jsonb),
      'activePlan',(
        select jsonb_build_object('planId',p.id,'revision',p.preview_hash,'yearId',p.target_year_id,'status',p.status,
          'total',count(d.student_id),'processed',count(d.staged_at),'preserveUnfinished',p.preserve_unfinished)
        from private.progression_plans p
          join public.academic_years y on y.school_id=p.school_id and y.id=p.target_year_id and y.status='draft'
          left join private.progression_decisions d on d.plan_id=p.id and d.school_id=p.school_id
        where p.school_id=p_school and p.source_year_id=current_id and p.status in ('confirmed','staged')
        group by p.id
      )
    ) into options;
    result := result || options;
  elsif member.role<>'student' then
    raise exception 'year_unavailable' using errcode='42501';
  end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  if member.valid_to<=clock_timestamp() then raise exception 'year_unavailable' using errcode='42501'; end if;
  return result;
end $$;

revoke all on function public.service_year_workspace_185(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.service_year_workspace_185(uuid,uuid,uuid) to service_role;
commit;
