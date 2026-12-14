-- Local candidate after Sprint 23. Only the trusted analytics adapter may
-- request this projection. The browser receives the governed report instead.
begin;

-- Re-evaluate the same scope both before and after the bounded evidence read.
-- A current teacher must still hold the room. In history the exact assignment
-- and a still-effective subject grant are required, as for year results.
create function private.staff_scope_24(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_assignment uuid,p_release uuid
) returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp set timezone='UTC' set join_collapse_limit=4 as $$
declare ctx jsonb; as_of timestamptz;
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  as_of:=clock_timestamp();
  select jsonb_build_object('role',m.role,'schoolId',m.school_id,'yearId',y.id,
      'assignmentId',p_assignment,'releaseId',r.id,'releaseNumber',r.release_number,
      'grade',g.grade_number,'subject',sub.name_hy,'yearLabel',y.label,
      'scope',case when y.status='active' then 'current' else 'history' end,
      'programme',sp.id,'membership',m.id)
    into ctx
    from public.profiles p
    join public.institutional_memberships m on m.person_id=p.id and m.role=p.role::text
      and m.school_id=p_school and m.status='active' and m.valid_from<=as_of
      and (m.valid_to is null or m.valid_to>as_of)
    join private.school_year_context c on c.school_id=m.school_id and c.enabled
    join public.academic_years y on y.school_id=c.school_id and y.id=p_year
      and ((y.id=c.current_year_id and y.status='active') or y.status in ('closed','archived'))
    join public.curriculum_releases r on r.id=p_release and r.activated_at<=as_of
      and r.status in ('pilot','production','retired','superseded') and r.provenance_quality='exact'
    join public.subject_programs sp on sp.id=r.subject_program_id
    join public.grades g on g.id=sp.grade_id
    join public.subjects sub on sub.id=sp.subject_id
    where p.id=p_actor and p.account_status='active'
      and ((m.role='school_admin' and p_assignment is null) or
           (m.role='teacher' and p_assignment is not null and exists(
        select from public.teacher_assignments a
        join public.classes cl on cl.id=a.class_id and cl.school_id=a.school_id
          and cl.academic_year_id=a.academic_year_id and cl.subject_id=sp.subject_id and cl.grade_id=sp.grade_id
        where a.id=p_assignment and a.school_id=p_school and a.academic_year_id=p_year
          and a.subject_program_id=sp.id and a.teacher_membership_id=m.id
          and a.status in ('active','ended') and a.valid_from<=as_of and a.valid_from::date<=y.ends_on
          and (a.valid_to is null or a.valid_to::date>=y.starts_on)
          and (y.status in ('closed','archived') or (a.status='active' and cl.is_active
            and (a.valid_to is null or a.valid_to>as_of) and exists(
              select from private.subject_classrooms sc where sc.class_id=a.class_id
                and sc.school_id=p_school and sc.academic_year_id=p_year and sc.subject_program_id=sp.id
                and sc.current_assignment_id=a.id and sc.current_teacher_id=p_actor)))
          and (select count(*) from public.teacher_subject_authorizations t
            where t.school_id=p_school and t.teacher_membership_id=m.id and t.subject_id=sp.subject_id
              and t.status='active' and t.valid_from<=as_of and (t.valid_to is null or t.valid_to>as_of))=1
      )));
  if ctx is null then raise exception 'analytics_unavailable' using errcode='42501'; end if;
  return ctx;
end $$;

create function private.staff_evidence_24(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_assignment uuid,p_release uuid
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,pg_temp set timezone='UTC' set join_collapse_limit=4 as $$
declare
  ctx jsonb; programme uuid; as_of timestamptz; result jsonb; overflowed boolean;
begin
  ctx:=private.staff_scope_24(p_actor,p_session,p_school,p_year,p_assignment,p_release);
  programme:=(ctx->>'programme')::uuid;
  as_of:=clock_timestamp();

  -- Retain learners with no completions in the participation denominator.
  -- A re-enrollment counts once per assignment, but each session must match
  -- the exact historical enrollment and period during which it started.
  with enrollment as materialized (
    select e.id,e.student_id,e.class_id,e.teacher_assignment_id,
      greatest(e.valid_from,m.valid_from,a.valid_from) valid_from,
      least(e.valid_to,m.valid_to,a.valid_to) valid_to,y.starts_on,y.ends_on,
      case when ctx->>'role'='teacher' and ctx->>'scope'='current'
        and m.status='active' and e.status='active' and p.account_status='active'
        and (m.valid_to is null or m.valid_to>as_of) and (e.valid_to is null or e.valid_to>as_of)
        then nullif(btrim(p.display_name),'') end learner_name
    from public.institutional_class_enrollments e
    join public.institutional_memberships m on m.id=e.student_membership_id and m.school_id=e.school_id
      and m.person_id=e.student_id and m.role='student' and m.status in ('active','ended')
    join public.profiles p on p.id=e.student_id and p.role='student' and p.account_status in ('active','suspended')
    join public.academic_years y on y.id=e.academic_year_id and y.school_id=e.school_id
    join public.teacher_assignments a on a.id=e.teacher_assignment_id and a.school_id=e.school_id
      and a.academic_year_id=e.academic_year_id and a.subject_program_id=e.subject_program_id
      and a.class_id=e.class_id and a.status in ('active','ended')
    join public.classes cl on cl.id=e.class_id and cl.school_id=e.school_id and cl.academic_year_id=e.academic_year_id
    join public.subject_programs sp on sp.id=e.subject_program_id and sp.grade_id=cl.grade_id and sp.subject_id=cl.subject_id
    where e.school_id=p_school and e.academic_year_id=p_year and e.subject_program_id=programme
      and (p_assignment is null or e.teacher_assignment_id=p_assignment) and e.status in ('active','ended')
      and greatest(e.valid_from,m.valid_from,a.valid_from)<=as_of
      and greatest(e.valid_from,m.valid_from,a.valid_from)::date<=y.ends_on
      and coalesce(least(e.valid_to,m.valid_to,a.valid_to),'infinity'::timestamptz)>
        greatest(e.valid_from,m.valid_from,a.valid_from,y.starts_on::timestamptz)
  ), roster as (
    select student_id,teacher_assignment_id,max(learner_name) learner_name
    from enrollment group by student_id,teacher_assignment_id
  ), units as materialized (
    select unit_id,unit_code_snapshot,title_hy_snapshot,sequence_order_snapshot
    from public.curriculum_release_units where curriculum_release_id=p_release
  ), skills as materialized (
    select skill_id,name_hy_snapshot,sequence_order_snapshot
    from public.curriculum_release_skills where curriculum_release_id=p_release
  ), outcomes as materialized (
    select learning_outcome_id,coalesce(nullif(btrim(official_code_snapshot),''),left(statement_hy_snapshot,160)) code
    from public.curriculum_release_outcomes where curriculum_release_id=p_release
  ), blueprints as materialized (
    select b.id,b.purpose,b.unit_id,u.unit_code_snapshot
    from public.assessment_blueprints b join units u on u.unit_id=b.unit_id
    where b.curriculum_release_id=p_release and b.status in ('pilot','production','retired')
      and b.purpose in ('diagnostic','practice','chapter_review','mastery_check')
  ), observed as materialized (
    select l.id,l.status,l.mode,l.student_id,l.started_at,l.completed_at,l.teacher_assignment_id,
      l.learning_model_configuration_id,l.model_provenance_status,l.assessment_result,l.unit_code,
      l.academic_mastery_policy_id,l.mastery_attempt_number,b.unit_id,b.id blueprint_id
    from enrollment e
    join public.learning_sessions l on l.institutional_class_enrollment_id=e.id
      and l.student_id=e.student_id and l.class_id=e.class_id and l.teacher_assignment_id=e.teacher_assignment_id
      and l.school_id=p_school and l.academic_year_id=p_year and l.subject_program_id=programme
      and l.academic_context_status='exact' and l.curriculum_release_id=p_release and l.provenance_status='exact'
      and l.started_at between e.valid_from and as_of and (e.valid_to is null or l.started_at<e.valid_to)
      and l.started_at::date between e.starts_on and e.ends_on
    join blueprints b on b.id=l.assessment_blueprint_id and b.purpose=l.mode
      and b.unit_code_snapshot=l.unit_code and (l.governed_unit_id is null or b.unit_id=l.governed_unit_id)
  ), completed as materialized (
    select l.*,
      case when l.mode='mastery_check' and l.assessment_result in ('passed','failed') and exists(
        select from public.mastery_check_attempts ma
        join public.chapter_mastery_states ms on ms.id=ma.chapter_mastery_state_id
          and ms.student_id=l.student_id and ms.curriculum_release_id=p_release
          and ms.unit_code=l.unit_code and ms.academic_mastery_policy_id=l.academic_mastery_policy_id
        where ma.learning_session_id=l.id and ma.attempt_number=l.mastery_attempt_number
          and ma.academic_mastery_policy_id=l.academic_mastery_policy_id
          and ma.provenance_status='exact' and ma.status='completed'
          and ma.completed_at between l.started_at and as_of and ma.result=l.assessment_result)
        then l.assessment_result='passed' end passed
    from observed l join public.learning_model_configurations lm on lm.id=l.learning_model_configuration_id
      and (lm.reference_curriculum_release_id is null or lm.reference_curriculum_release_id=p_release)
    where l.model_provenance_status='exact' and l.status='completed' and l.completed_at between l.started_at and as_of
    limit 10001
  ), items as materialized (
    select b.id blueprint_id,b.unit_id,b.purpose,i.item_id,i.item_code_snapshot,i.item_version_snapshot,
      f.skill_id,o.learning_outcome_id
    from blueprints b join public.assessment_blueprint_items i on i.assessment_blueprint_id=b.id
    join public.curriculum_release_item_families f on f.curriculum_release_id=p_release and f.item_family_id=i.item_family_id
    join skills s on s.skill_id=f.skill_id
    left join outcomes o on o.learning_outcome_id=f.primary_learning_outcome_id
  ), answers as materialized (
    select i.session_id,i.id,i.item_id,i.answered_at,x.correct,x.hint_used,x.response_time_ms,
      -- Match the pinned item's reviewed mapping, never a later edit or a
      -- catch-all. The response itself never leaves the database.
      case when not x.correct then (
        select case when count(*)=1 then min(mc.title_hy) end
        from public.item_versions v cross join lateral jsonb_array_elements(
          case when jsonb_typeof(v.snapshot->'misconceptions')='array'
               then v.snapshot->'misconceptions' else '[]'::jsonb end) mapping
        join public.misconceptions mc on mc.skill_id=i.skill_id and mc.code=mapping->>'code' and mc.status='active'
        where v.item_id=i.item_id and v.version_no=it.item_version_snapshot
          and mapping->>'responseKey' not in ('*','') and mapping->>'responseKey'=x.response->>'value'
      ) end misconception
    from completed l
    join public.learning_session_items i on i.session_id=l.id and i.answered_at between l.started_at and l.completed_at
    join public.attempts x on x.id=i.attempt_id and x.learning_session_id=l.id and x.learning_session_item_id=i.id
      and x.student_id=l.student_id and x.item_id=i.item_id and x.skill_id=i.skill_id and x.correct=i.correct
      and x.provenance_status='exact' and x.curriculum_release_id=p_release and x.assessment_blueprint_id=l.blueprint_id
    join items it on it.blueprint_id=l.blueprint_id and it.item_id=i.item_id and it.skill_id=i.skill_id
    limit 50001
  ), counts as (
    select (select count(*) from completed)>10000 or (select count(*) from answers)>50000 too_large
  ), by_session as materialized (
    select session_id,jsonb_agg(jsonb_build_object('itemId',item_id,'correct',correct,'at',answered_at,
      'ms',case when response_time_ms>=0 then response_time_ms end,'hint',hint_used,
      'misconception',misconception) order by answered_at,id) entries
    from answers group by session_id
  )
  select too_large,case when not too_large and exists(select from observed)
    then (ctx-'programme'-'membership')||jsonb_build_object(
      'learners',coalesce((select jsonb_agg(jsonb_build_object('id',student_id,'groupId',teacher_assignment_id,
        'name',learner_name) order by teacher_assignment_id,student_id) from roster),'[]'::jsonb),
      'units',coalesce((select jsonb_agg(jsonb_build_object('id',unit_id,'title',title_hy_snapshot)
        order by sequence_order_snapshot,unit_id) from units),'[]'::jsonb),
      'skills',coalesce((select jsonb_agg(jsonb_build_object('id',skill_id,'name',name_hy_snapshot)
        order by sequence_order_snapshot,skill_id) from skills),'[]'::jsonb),
      'outcomes',coalesce((select jsonb_agg(jsonb_build_object('id',learning_outcome_id,'code',code)
        order by code,learning_outcome_id) from outcomes),'[]'::jsonb),
      'links',coalesce((select jsonb_agg(jsonb_build_object('sourceId',source_skill,'targetId',target_skill)
        order by source_skill,target_skill) from private.active_prerequisites_23
        where source_release=p_release and target_release=p_release),'[]'::jsonb),
      'items',coalesce((select jsonb_agg(jsonb_build_object('id',item_id,'code',item_code_snapshot,
        'unitId',unit_id,'skillId',skill_id,'outcomeId',learning_outcome_id,'mode',purpose,'blueprintId',blueprint_id)
        order by blueprint_id,item_id) from items),'[]'::jsonb),
      'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'learnerId',l.student_id,
        'groupId',l.teacher_assignment_id,'unitId',l.unit_id,'modelId',l.learning_model_configuration_id,
        'blueprintId',l.blueprint_id,'mode',l.mode,'start',l.started_at,'end',l.completed_at,
        'passed',l.passed,'answers',coalesce(a.entries,'[]'::jsonb)) order by l.completed_at,l.id)
        -- Every answer came from completed, so there can be no orphan
        -- right row. FULL JOIN avoids a nested scan of all answer groups
        -- per session when the planner estimates a one-session result.
        from completed l full join by_session a on a.session_id=l.id),'[]'::jsonb)
    ) end into overflowed,result from counts;

  if overflowed then raise exception 'analytics_limit' using errcode='54000'; end if;
  if result is null or ctx is distinct from private.staff_scope_24(p_actor,p_session,p_school,p_year,p_assignment,p_release)
    then raise exception 'analytics_unavailable' using errcode='42501'; end if;
  return result;
end $$;

create function public.service_staff_evidence_24(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,p_assignment uuid,p_release uuid
) returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.staff_evidence_24(p_actor,p_session,p_school,p_year,p_assignment,p_release)
$$;
revoke all on function private.staff_scope_24(uuid,uuid,uuid,uuid,uuid,uuid),
  private.staff_evidence_24(uuid,uuid,uuid,uuid,uuid,uuid),
  public.service_staff_evidence_24(uuid,uuid,uuid,uuid,uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function private.staff_evidence_24(uuid,uuid,uuid,uuid,uuid,uuid),
  public.service_staff_evidence_24(uuid,uuid,uuid,uuid,uuid,uuid) to service_role;
commit;
