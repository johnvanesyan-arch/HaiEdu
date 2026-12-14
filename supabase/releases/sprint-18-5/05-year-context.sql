-- Read-only projections for the staged year model. They confer no delivery rights.
-- Personal history is resolved by actor. There is no caller-supplied learner ID.
begin;
create function public.service_year_context_185(
  p_actor uuid,p_session uuid,p_school uuid,p_history_year uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  ctx private.school_year_context; y public.academic_years; member public.institutional_memberships;
  projection jsonb; history boolean:=p_history_year is not null; placement record;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  select m.* into member from public.institutional_memberships m join public.profiles a on a.id=m.person_id
    where m.school_id=p_school and m.person_id=p_actor and m.role=a.role::text
      and m.status='active' and m.valid_from<=clock_timestamp()
      and (m.valid_to is null or m.valid_to>clock_timestamp()) for share of m;
  if not found then raise exception 'year_unavailable' using errcode='42501';end if;
  select * into ctx from private.school_year_context where school_id=p_school and enabled for share;
  if not found then raise exception 'year_unavailable' using errcode='42501';end if;
  select * into y from public.academic_years where school_id=p_school and id=coalesce(p_history_year,ctx.current_year_id)
     and status=case when history then 'closed' else 'active' end;
  if not found then raise exception 'year_unavailable' using errcode='42501';end if;

  if member.role='student' then
    select r.id,k.grade_id,k.designation,g.grade_number into placement
    from private.school_placements r
    join private.school_classes k on k.id=r.school_class_id
    join public.grades g on g.id=k.grade_id
    where r.school_id=p_school and r.academic_year_id=y.id and r.student_id=p_actor
      and r.student_membership_id=member.id
      and (r.plan_id is null or exists(select from private.progression_plans p where p.id=r.plan_id and p.status='activated'))
      and (history or r.ended_at is null)
    order by r.created_at desc,r.id desc limit 1;
    if not found then
      if history then raise exception 'year_unavailable' using errcode='42501';end if;
      projection:=jsonb_build_object('placement','pending','subjects','[]'::jsonb);
    else
      -- Do not fill gaps with previous-year data. A classroom name never grants
      -- learning access. Report only this student's approved subject states.
      select jsonb_build_object('grade',placement.grade_number,'designation',placement.designation,
        'placement',case when history then 'archived'
          when not exists(select from public.subject_programs sp where sp.grade_id=placement.grade_id
              and private.delivery_until_185(placement.grade_id,sp.subject_id,sp.id)>clock_timestamp())
            then 'programme_unpublished' else 'placed' end,
        'subjects',coalesce(jsonb_agg(jsonb_build_object('subjectId',s.id,'name',s.name_hy,
          'state',case when history then 'archived'
            when i.status='ended' then 'ended'
            when current_date not between y.starts_on and y.ends_on then 'year_inactive'
            when private.delivery_until_185(placement.grade_id,i.subject_id,null) is null then 'programme_unpublished'
            when i.status='pending' then i.reason
            when exists(select 1 from public.institutional_class_enrollments e
              join private.subject_classrooms sc on sc.class_id=e.class_id and sc.current_assignment_id=e.teacher_assignment_id
              join public.classes c on c.id=sc.class_id and c.is_active
              where (e.placement_intent_id=i.id or e.id=i.legacy_enrollment_id) and e.student_id=p_actor and e.student_membership_id=member.id
                and e.school_id=p_school and e.academic_year_id=y.id and e.status='active'
                and e.valid_from<=clock_timestamp() and (e.valid_to is null or e.valid_to>clock_timestamp())
                and sc.subject_id=i.subject_id and private.delivery_until_185(placement.grade_id,i.subject_id,sc.subject_program_id)>clock_timestamp())
              then 'enrolled' else 'pending' end) order by s.id),'[]'::jsonb))
      into projection from private.placement_subject_intents i join public.subjects s on s.id=i.subject_id
      where i.placement_id=placement.id and i.school_id=p_school and i.academic_year_id=y.id;
    end if;
  elsif member.role='teacher' then
    select jsonb_build_object('classes',coalesce(jsonb_agg(jsonb_build_object('classId',r.class_id,
        'assignmentId',a.id,'title',r.generated_title,'subjectId',r.subject_id) order by r.class_id),'[]'::jsonb))
    into projection from private.subject_classrooms r
    join public.teacher_assignments a on a.class_id=r.class_id and a.teacher_membership_id=member.id
    join public.classes c on r.class_id=c.id
    where r.school_id=p_school and r.academic_year_id=y.id
      and (history or (c.is_active and a.id=r.current_assignment_id and r.current_teacher_id=p_actor
        and a.status='active' and a.valid_from<=clock_timestamp() and (a.valid_to is null or a.valid_to>clock_timestamp())
        and exists(select from public.teacher_subject_authorizations g where g.school_id=p_school
          and g.teacher_membership_id=member.id and g.subject_id=r.subject_id and g.status='active'
          and g.valid_from<=clock_timestamp() and (g.valid_to is null or g.valid_to>clock_timestamp()))
        and private.delivery_until_185(r.grade_id,r.subject_id,r.subject_program_id)>clock_timestamp()));
    if history and jsonb_array_length(projection->'classes')=0 then raise exception 'year_unavailable' using errcode='42501';end if;
  elsif member.role='school_admin' then
    select jsonb_build_object('placementCount',count(distinct r.student_id),
      'classCount',(select count(*) from private.subject_classrooms sc where sc.school_id=p_school and sc.academic_year_id=y.id),
      'pendingDecisions',(select count(*) from private.progression_decisions d join private.progression_plans p on p.id=d.plan_id
        where d.school_id=p_school and d.target_year_id=y.id and p.status='activated' and d.outcome='pending'))
    into projection from private.school_placements r where r.school_id=p_school and r.academic_year_id=y.id
      and (r.plan_id is null or exists(select from private.progression_plans p where p.id=r.plan_id and p.status='activated'))
      and (history or r.ended_at is null);
  else raise exception 'year_unavailable' using errcode='42501';end if;
  return jsonb_build_object('schoolId',p_school,'yearId',y.id,'label',y.label,'role',member.role,
    'revision',ctx.revision,'readOnly',history,'summary',projection);
end $$;
revoke all on function public.service_year_context_185(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.service_year_context_185(uuid,uuid,uuid,uuid) to service_role;
commit;
