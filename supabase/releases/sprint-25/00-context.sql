-- Isolated candidate after Sprint 24.5. Context is always computed from the
-- current authenticated actor. No prompts, teacher text, names, item content,
-- responses, answer keys or identifiers are returned as provider facts.
begin;

-- Optional concept cue for a completed practice submission. Only one current
-- published first hint may match, with its exact human publication record.
-- Never interpolate parameters, disclose a worked example or guess a mapping.
create or replace function private.ai_tip_25(p_skill uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
  select jsonb_build_object('text',min(g.hint_1_hy),'version',min(g.guide_version),'source',min(g.id::text))
  from public.skill_remediation_guides g
  left join public.remediation_guide_authoring_versions v
    on v.guide_scope='skill' and v.guide_source_id=g.id and v.lifecycle_status='published'
    and v.actor_aal='aal2' and v.published_runtime_version=g.guide_version
    and v.content_snapshot->>'skillId'=g.skill_id::text and v.content_snapshot->>'hint1Hy'=g.hint_1_hy
  where g.skill_id=p_skill and g.status='published'
  having count(*)=1 and count(v.guide_source_id)=1
    and length(min(g.hint_1_hy)) between 1 and 240
    and min(g.hint_1_hy) ~ '[Ա-Ֆա-և]'
    and min(g.hint_1_hy) !~ '[^Ա-Ֆա-և՚-՟ ։՝«»,.?!․—-]'
$$;

-- p_student is the verified actor for a learner request, null for the
-- assigned teacher. This helper never opens a worksheet or changes exposure.
create or replace function private.ai_work_25(
  p private.intervention_plans_245,board jsonb,p_student uuid
) returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp set timezone='UTC' set join_collapse_limit=4 as $$
declare
  people uuid[]; enrollments uuid[]; pin jsonb; cue jsonb;
  skill uuid; skill_name text; unit_name text; misses int; submitted int; expected int;
  points int; total int; evidence jsonb; facts jsonb;
begin
  -- The original enrollment is mandatory even after a learner rejoins.
  select array_agg(person order by n),array_agg(enrollment order by n)
    into people,enrollments
    from unnest(p.learners,p.enrollments) with ordinality s(person,enrollment,n)
    join jsonb_array_elements(board->'roster') r on r->>'id'=person::text and r->>'enrollmentId'=enrollment::text
    where p_student is null or person=p_student;
  if people is null then raise exception 'ai_unavailable' using errcode='42501'; end if;
  pin:=private.intervention_pin_245(board,people,p.items);
  if pin is distinct from jsonb_build_object('blueprintId',p.blueprint_id,'versions',p.versions,'enrollments',enrollments)
    then raise exception 'ai_unavailable' using errcode='42501'; end if;

  -- Keep the prerequisite used for assigned learner work. Access to a
  -- receipt alone never grants access to advice when the diagnostic is lost.
  if p_student is not null and not exists (
    select from public.assessment_blueprints b
    join public.curriculum_release_units u on u.curriculum_release_id=b.curriculum_release_id and u.unit_id=b.unit_id
    join public.assessment_blueprints d on d.unit_id=u.unit_id and d.curriculum_release_id=p.release_id and d.purpose='diagnostic'
    join public.learning_sessions l on l.student_id=p_student and l.curriculum_release_id=p.release_id
      and l.assessment_blueprint_id=d.id and l.status='completed' and l.mode='diagnostic'
      and l.provenance_status='exact' and l.unit_code=u.unit_code_snapshot
      and l.completed_at between l.started_at and clock_timestamp()
    where b.id=p.blueprint_id and b.purpose='practice' and b.curriculum_release_id=p.release_id
  ) then raise exception 'ai_unavailable' using errcode='42501'; end if;

  -- Validate reciprocal attempts against the pinned plan and result. If a
  -- single link is inconsistent refuse the whole projection. At most 100
  -- current recipients times 20 questions contribute to a plan.
  with recipients as materialized (
    select r.*,s.enrollment from private.intervention_results_245 r
    join unnest(people,enrollments) s(person,enrollment) on r.learner_id=s.person
    where r.plan_id=p.id
  ), questions as materialized (
    select item,n,b->>'skill' label,(b->>'skillId')::uuid sid,b->>'unitTitle' unit_label
    from unnest(p.items) with ordinality s(item,n)
    join jsonb_array_elements(board->'bank') b on b->>'id'=item::text
  ), observed as materialized (
    select r.learner_id,r.learning_session_id,l.learning_model_configuration_id model,
      r.total,r.correct,q.n,q.sid,q.label,q.unit_label,a.id attempt,a.correct ok
    from recipients r
    join public.learning_sessions l on l.id=r.learning_session_id and l.student_id=r.learner_id
      and l.school_id=p.school_id and l.academic_year_id=p.year_id and l.teacher_assignment_id=p.assignment_id
      and l.institutional_class_enrollment_id=r.enrollment and l.academic_context_status='exact'
      and l.curriculum_release_id=p.release_id and l.assessment_blueprint_id=p.blueprint_id
      and l.status='completed' and l.mode='practice' and l.provenance_status='exact'
      and l.model_provenance_status='exact' and l.learning_model_configuration_id is not null
      and l.completed_at=r.submitted_at and l.completed_at between l.started_at and clock_timestamp()
      and l.planned_item_count=cardinality(p.items) and l.answered_count=r.total and l.correct_count=r.correct
    join public.learning_session_items i on i.session_id=l.id and i.answered_at between l.started_at and l.completed_at
    join questions q on q.item=i.item_id and i.ordinal=q.n and q.sid=i.skill_id
    join public.attempts a on a.id=i.attempt_id and a.learning_session_id=l.id and a.learning_session_item_id=i.id
      and a.student_id=l.student_id and a.item_id=i.item_id and a.skill_id=i.skill_id and a.correct=i.correct
      and a.assessment_blueprint_id=p.blueprint_id and a.curriculum_release_id=p.release_id and a.provenance_status='exact'
  ), checked as (
    select o.learning_session_id,o.model,o.correct,o.total,
      jsonb_agg(jsonb_build_array(o.attempt,o.ok) order by o.n) attempts
    from observed o group by o.learning_session_id,o.model,o.total,o.correct
    having count(*)=o.total and count(distinct o.n)=cardinality(p.items) and count(*) filter(where o.ok)=o.correct
  ), focus as (
    select o.sid,o.label,o.unit_label,count(*) filter(where not o.ok) missed
    from observed o group by o.sid,o.label,o.unit_label
    order by case when p_student is null then count(*) filter(where not o.ok) end desc,
      min(o.n) filter(where not o.ok) nulls last,min(o.n) limit 1
  )
  select (select count(*) from recipients),count(*),sum(c.correct),sum(c.total),
    jsonb_agg(jsonb_build_array(c.learning_session_id,c.model,c.attempts) order by c.learning_session_id),
    (select sid from focus),(select label from focus),(select unit_label from focus),(select missed from focus)
    into expected,submitted,points,total,evidence,skill,skill_name,unit_name,misses from checked c;
  if submitted=0 or submitted<>expected or skill is null then raise exception 'ai_unavailable' using errcode='42501'; end if;
  facts:=jsonb_build_object('correct',points,'total',total,'skill',skill_name);
  if p_student is null then
    facts:=facts||jsonb_build_object('submitted',submitted,'assigned',cardinality(people));
  else
    cue:=private.ai_tip_25(skill);
    facts:=facts||jsonb_build_object('missed',misses,'unit',unit_name,'tip',cue->>'text');
  end if;
  return jsonb_build_object('facts',facts,'binding',jsonb_build_array(
    p.teacher_id,p.assignment_id,p.year_id,p.release_id,p.revision,pin,evidence,cue));
end $$;

-- Both the Edge read and the durable budget/review service use this same
-- authority. scopeKey binds the original selection to the current evidence.
create or replace function private.ai_context_25(p_actor uuid,p_session uuid,p_school uuid,p_selector jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp
set timezone='UTC' set lock_timeout='1500ms' as $$
declare
  task text:=p_selector->>'task'; fields text[]:=array['task']; key_name text;
  student boolean:=task in ('explanation','hint'); year_id_ uuid; assignment uuid; release_ uuid;
  board jsonb; ctx jsonb; plan private.intervention_plans_245; projection jsonb;
  pin jsonb; roster jsonb; facts jsonb:='{}'; scope_key text;
begin
  if jsonb_typeof(p_selector) is distinct from 'object' or octet_length(p_selector::text)>1024
    or task is null or task not in ('explanation','hint','summary','remediation','feedback','author','drafts')
    then raise exception 'ai_invalid' using errcode='22023'; end if;
  if not student then fields:=fields||array['yearId','assignmentId','releaseId']; end if;
  if task in ('author','remediation') then fields:=fields||array['skillId']; end if;
  if student or task='feedback' then fields:=fields||array['planId']; end if;
  if not (p_selector ?& fields) or p_selector-fields<>'{}'::jsonb then raise exception 'ai_invalid' using errcode='22023'; end if;
  foreach key_name in array fields loop
    if key_name<>'task' and (p_selector->>key_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') is not true
      then raise exception 'ai_invalid' using errcode='22023'; end if;
  end loop;
  if student then
    ctx:=public.service_year_context_185(p_actor,p_session,p_school,null);
    if ctx->>'role' is distinct from 'student' then raise exception 'ai_unavailable' using errcode='42501'; end if;
    year_id_:=(ctx->>'yearId')::uuid;
  else
    year_id_:=(p_selector->>'yearId')::uuid;
    assignment:=(p_selector->>'assignmentId')::uuid;
    release_:=(p_selector->>'releaseId')::uuid;
    board:=private.intervention_board_245(p_actor,p_session,p_school,year_id_,assignment,release_);
  end if;

  if student or task='feedback' then
    select * into plan from private.intervention_plans_245
      where id=(p_selector->>'planId')::uuid and school_id=p_school and year_id=year_id_ and status='assigned'
        and case when student then learners @> array[p_actor]
          else teacher_id=p_actor and assignment_id=assignment and release_id=release_ end;
    if not found then raise exception 'ai_unavailable' using errcode='42501'; end if;
    if student then
      board:=private.intervention_scope_245(plan.teacher_id,p_school,year_id_,plan.assignment_id,plan.release_id);
      if board is null then raise exception 'ai_unavailable' using errcode='42501'; end if;
    end if;
    projection:=private.ai_work_25(plan,board,case when student then p_actor end);
    facts:=projection->'facts';
    pin:=projection->'binding';
  elsif task in ('author','remediation') then
    -- For remediation only, a reviewed direct prerequisite may have the
    -- only eligible questions. Match the same release and preserve the
    -- target skill label. Edge separately checks the current suggestion
    -- and the actual overlap of learners with both recurring difficulties.
    with sources as (
      select (p_selector->>'skillId')::uuid skill_id,0 version
      union all
      select a.source_skill,a.version from private.active_prerequisites_23 a
      where task='remediation' and a.source_release=release_ and a.target_release=release_
        and a.target_skill=(p_selector->>'skillId')::uuid
    ), eligible as materialized (
      select b,n,s.version from jsonb_array_elements(board->'bank') with ordinality q(b,n)
      join sources s on b->>'skillId'=s.skill_id::text
    )
    select jsonb_build_object('skill',k.name_hy_snapshot,'unit',
        (select b->>'unitTitle' from eligible order by version>0,n limit 1)),
      (select jsonb_agg(jsonb_build_array(b->'blueprintId',b->'id',b->'version',b->'skillId',version)
        order by b->>'id') from eligible)
      into facts,pin from public.curriculum_release_skills k
      where k.curriculum_release_id=release_ and k.skill_id=(p_selector->>'skillId')::uuid;
    if facts is null or pin is null then raise exception 'ai_unavailable' using errcode='42501'; end if;
  end if;
  -- Class analytics are further bound to the server-computed facts revision.
  -- Drafts deliberately survive changes in the class roster.
  if task in ('summary','remediation') then
    select jsonb_agg(r->'enrollmentId' order by r->>'enrollmentId') into roster
      from jsonb_array_elements(board->'roster') r;
  end if;
  scope_key:=encode(sha256(convert_to(jsonb_build_array('ai-context-v1',
      p_actor,p_school,p_selector,pin,roster,facts)::text,'UTF8')),'hex');
  perform private.assert_year_actor_185(p_actor,p_session);
  return facts||jsonb_build_object('role',case when student then 'student' else 'teacher' end,
    'task',task,'scopeKey',scope_key);
end $$;

create or replace function public.service_ai_context_25(p_actor uuid,p_session uuid,p_school uuid,p_selector jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.ai_context_25(p_actor,p_session,p_school,p_selector)
$$;

revoke all on function private.ai_tip_25(uuid),
  private.ai_work_25(private.intervention_plans_245,jsonb,uuid),
  private.ai_context_25(uuid,uuid,uuid,jsonb),public.service_ai_context_25(uuid,uuid,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function private.ai_context_25(uuid,uuid,uuid,jsonb),
  public.service_ai_context_25(uuid,uuid,uuid,jsonb) to service_role;
commit;
