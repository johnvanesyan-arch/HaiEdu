-- Local candidate after Sprint 18.5. Read the original session, assignment,
-- release and model. A subsequent placement cannot create evidence.
begin;
create function private.assert_learner_23(p_actor uuid,p_session uuid)
returns void language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
  perform private.assert_year_actor_185(p_actor,p_session);
  if not exists(select from public.profiles where id=p_actor and role='student' and account_status='active') then
    raise exception 'profile_unavailable' using errcode='42501';
  end if;
end $$;

-- The same source supplies both the timeline and the set of skill endpoints
-- for the prerequisite projection. NULL offset is internal only. It requests
-- all eligible endpoints, skipping the presentation and mastery lookup.
create function private.learner_evidence_23(p_actor uuid,p_as_of timestamptz,p_offset integer)
returns table(session_id uuid,completed_at timestamptz,release_id uuid,header jsonb,
  skill_ids uuid[],skills jsonb)
language sql stable security invoker set search_path=pg_catalog,pg_temp set timezone='UTC'
-- Limit join-order planning for the long chain of exact identity checks.
-- The session and every unrelated query keep their own planner settings.
set join_collapse_limit=4 as $$
  with page as materialized (
    select l.id,l.started_at,l.completed_at,l.curriculum_release_id,l.assessment_blueprint_id,
      case when p_offset is not null then jsonb_build_object(
        'schoolId',s.id,'schoolName',s.name,'yearId',y.id,'yearLabel',y.label,
        'scope',case when y.status='active' and m.status='active' then 'current' else 'history' end,
        'grade',g.grade_number,'subjectId',sub.id,'subject',sub.name_hy,
        'programmeId',sp.id,'releaseId',r.id,'releaseNumber',r.release_number,
        'unitId',u.unit_id,'unitTitle',u.title_hy_snapshot,'blueprintId',b.id,
        'modelId',lm.id,'modelVersion',lm.version_label,'mode',l.mode,'completedAt',l.completed_at,
        'passed',case when l.mode='mastery_check' and l.assessment_result in ('passed','failed')
          and exists(
            select from public.mastery_check_attempts ma
            join public.chapter_mastery_states ms on ms.id=ma.chapter_mastery_state_id
              and ms.student_id=l.student_id and ms.curriculum_release_id=l.curriculum_release_id
              and ms.unit_code=l.unit_code and ms.academic_mastery_policy_id=l.academic_mastery_policy_id
            where ma.learning_session_id=l.id and ma.attempt_number=l.mastery_attempt_number
              and ma.academic_mastery_policy_id=l.academic_mastery_policy_id
              and ma.provenance_status='exact' and ma.status='completed'
              and ma.completed_at between l.started_at and p_as_of and ma.result=l.assessment_result)
          then l.assessment_result='passed' end
      ) end header
    from public.learning_sessions l
    join public.institutional_class_enrollments e on e.id=l.institutional_class_enrollment_id
      and e.student_id=l.student_id and e.school_id=l.school_id and e.academic_year_id=l.academic_year_id
      and e.class_id=l.class_id and e.subject_program_id=l.subject_program_id
      and e.teacher_assignment_id=l.teacher_assignment_id and e.status in ('active','ended')
      and l.started_at>=e.valid_from and (e.valid_to is null or l.started_at<e.valid_to)
    join public.institutional_memberships m on m.id=e.student_membership_id and m.school_id=e.school_id
      and m.person_id=l.student_id and m.role='student'
      and l.started_at>=m.valid_from and (m.valid_to is null or l.started_at<m.valid_to)
    join private.school_year_context c on c.school_id=l.school_id and c.enabled
    join public.schools s on s.id=c.school_id
    join public.academic_years y on y.school_id=l.school_id and y.id=l.academic_year_id
      and ((y.status='active' and y.id=c.current_year_id) or y.status in ('closed','archived'))
      and l.started_at::date between y.starts_on and y.ends_on
    join public.teacher_assignments a on a.id=l.teacher_assignment_id and a.school_id=l.school_id
      and a.academic_year_id=l.academic_year_id and a.class_id=l.class_id and a.subject_program_id=l.subject_program_id
      and a.status in ('active','ended') and l.started_at>=a.valid_from and (a.valid_to is null or l.started_at<a.valid_to)
    join public.classes cl on cl.id=l.class_id and cl.school_id=l.school_id and cl.academic_year_id=l.academic_year_id
    join public.subject_programs sp on sp.id=l.subject_program_id and sp.grade_id=cl.grade_id and sp.subject_id=cl.subject_id
    join public.grades g on g.id=sp.grade_id
    join public.subjects sub on sub.id=sp.subject_id
    join public.curriculum_releases r on r.id=l.curriculum_release_id and r.subject_program_id=sp.id
      and r.status in ('pilot','production','retired','superseded') and r.provenance_quality='exact'
      and r.activated_at is not null
    join public.assessment_blueprints b on b.id=l.assessment_blueprint_id and b.curriculum_release_id=r.id
      and b.purpose=l.mode and (l.governed_unit_id is null or l.governed_unit_id=b.unit_id)
      and b.status in ('pilot','production','retired')
    join public.curriculum_release_units u on u.curriculum_release_id=r.id and u.unit_id=b.unit_id
      and u.unit_code_snapshot=l.unit_code
    join public.learning_model_configurations lm on lm.id=l.learning_model_configuration_id
      and (lm.reference_curriculum_release_id is null or lm.reference_curriculum_release_id=r.id)
    where l.student_id=p_actor and l.status='completed' and l.completed_at between l.started_at and p_as_of
      and l.academic_context_status='exact' and l.provenance_status='exact' and l.model_provenance_status='exact'
      and ((m.status='active' and (m.valid_to is null or m.valid_to>p_as_of))
        or (m.status='ended' and m.end_reason in ('transfer','withdrawn') and m.valid_to<=p_as_of
          and exists(select from private.departures_185 d where d.membership_id=m.id
            and d.school_id=m.school_id and d.effective_at=m.valid_to)))
    order by l.completed_at desc,l.id desc
    limit (case when p_offset is not null then 21 end) offset coalesce(p_offset,0)
  ), answers as (
    -- Only reciprocal, answered items on this exact blueprint and release.
    -- A missing skill or result leaves the original completion intact.
    select distinct p.id,sk.skill_id,sk.name_hy_snapshot,sk.sequence_order_snapshot
    from page p
    join public.learning_session_items i on i.session_id=p.id and i.answered_at between p.started_at and p.completed_at
    join public.attempts x on x.id=i.attempt_id and x.learning_session_id=p.id and x.learning_session_item_id=i.id
      and x.student_id=p_actor and x.skill_id=i.skill_id and x.item_id=i.item_id and x.provenance_status='exact'
      and x.curriculum_release_id=p.curriculum_release_id and x.assessment_blueprint_id=p.assessment_blueprint_id
    join public.assessment_blueprint_items bi on bi.assessment_blueprint_id=p.assessment_blueprint_id
      and bi.item_id=i.item_id
    join public.curriculum_release_item_families f on f.curriculum_release_id=p.curriculum_release_id
      and f.item_family_id=bi.item_family_id and f.skill_id=i.skill_id
    join public.curriculum_release_skills sk on sk.curriculum_release_id=f.curriculum_release_id and sk.skill_id=f.skill_id
  ), by_session as (
    select a.id,array_agg(a.skill_id) skill_ids,
      jsonb_agg(jsonb_build_object('skillId',a.skill_id,'name',a.name_hy_snapshot)
        order by a.sequence_order_snapshot,a.skill_id) filter(where p_offset is not null) skills
    from answers a group by a.id
  )
  select p.id,p.completed_at,p.curriculum_release_id,p.header,a.skill_ids,coalesce(a.skills,'[]'::jsonb)
  from page p left join by_session a on a.id=p.id
$$;

create function private.learner_evidence_pairs_23(p_actor uuid,p_session uuid)
returns table(release_id uuid,skill_id uuid)
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
  perform private.assert_learner_23(p_actor,p_session);
  return query
    select distinct e.release_id,k.skill_id
    from private.learner_evidence_23(p_actor,clock_timestamp(),null) e
    cross join lateral unnest(e.skill_ids) k(skill_id);
end $$;

create function private.learner_events_23(p_actor uuid,p_session uuid,p_offset integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
  perform private.assert_learner_23(p_actor,p_session);
  if p_offset is null or p_offset not between 0 and 100000 then
    raise exception 'profile_invalid' using errcode='22023';
  end if;
  with page as (
    select e.header,e.skills,row_number() over(order by e.completed_at desc,e.session_id desc) n
    from private.learner_evidence_23(p_actor,clock_timestamp(),p_offset) e
  )
  select jsonb_build_object('role','student','readOnly',true,'offset',p_offset,'hasMore',count(*)>20,
    'events',coalesce(jsonb_agg(header||jsonb_build_object('skills',skills) order by n)
      filter(where n<=20),'[]'::jsonb))
  into result from page;
  perform private.assert_learner_23(p_actor,p_session);
  return result;
end $$;

create function public.service_learner_profile_23(p_actor uuid,p_session uuid,p_offset integer)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.learner_events_23(p_actor,p_session,p_offset)
$$;
revoke all on function private.assert_learner_23(uuid,uuid),private.learner_evidence_23(uuid,timestamptz,integer),
  private.learner_evidence_pairs_23(uuid,uuid),private.learner_events_23(uuid,uuid,integer),
  public.service_learner_profile_23(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function private.learner_events_23(uuid,uuid,integer),
  public.service_learner_profile_23(uuid,uuid,integer) to service_role;
commit;
