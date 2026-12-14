-- Rehearsal candidate, installed after 01-plans. Opening practice records a
-- first presentation, without creating an unfinished course session. Assigned
-- items and versions are immutable at this point. No request contains a
-- learner selector, trusted score, timing, learning model or answer key.
begin;
create table if not exists private.intervention_served_245 (
  plan_id uuid not null references private.intervention_plans_245(id),
  learner_id uuid not null references public.profiles(id),
  served_at timestamptz not null default clock_timestamp(),
  primary key(plan_id,learner_id)
);
alter table private.intervention_served_245 enable row level security;
revoke all on private.intervention_served_245 from public,anon,authenticated,service_role;
create or replace trigger intervention_served_immutable_245 before update or delete or truncate
  on private.intervention_served_245 for each statement execute function private.intervention_immutable_245();

-- Store the platform's generated order at presentation, not at grading.
-- The final session must refer to the letters the learner actually saw.
create table if not exists private.intervention_orders_245 (
  plan_id uuid not null,
  learner_id uuid not null,
  item_id uuid not null references public.items(id),
  canonical_option_order text[] not null check (cardinality(canonical_option_order)>=2),
  algorithm_version text not null,
  primary key(plan_id,learner_id,item_id),
  foreign key(plan_id,learner_id) references private.intervention_served_245(plan_id,learner_id)
);
alter table private.intervention_orders_245 enable row level security;
revoke all on private.intervention_orders_245 from public,anon,authenticated,service_role;
create or replace trigger intervention_orders_immutable_245 before update or delete or truncate
  on private.intervention_orders_245 for each statement execute function private.intervention_immutable_245();

-- Record one bounded formative session atomically. All four kinds are
-- practice. A reassessment is never a new baseline or a mastery attempt.
create or replace function private.intervention_submission_245(
  p private.intervention_plans_245,p_actor uuid,p_enrollment uuid,p_items jsonb,p_unit text,p_answers jsonb
) returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  work public.learning_sessions; n int:=cardinality(p.items); i int;
  entry jsonb; presented text; answer text; normalized jsonb; scored boolean; points int:=0;
  slot uuid; attempt uuid; skill uuid; opened timestamptz; submitted timestamptz;
begin
  if jsonb_typeof(p_answers) is distinct from 'array' then
    raise exception 'intervention_invalid' using errcode='22023';
  end if;
  if jsonb_array_length(p_answers)<>n or exists (
    select from jsonb_array_elements(p_answers) a where jsonb_typeof(a) is distinct from 'object'
      or jsonb_typeof(a->'value') is distinct from 'string' or length(a->>'value') not between 1 and 120
      or (a->>'itemId'=any(p.items::text[])) is not true or a-array['itemId','value']<>'{}'::jsonb
  ) or (select count(distinct a->>'itemId') from jsonb_array_elements(p_answers) a)<>n then
    raise exception 'intervention_invalid' using errcode='22023';
  end if;
  select served_at into opened from private.intervention_served_245 where plan_id=p.id and learner_id=p_actor;
  -- The server measures no per-item duration for a batch. A direct submit
  -- without a previous open contributes no invented response or study time.
  submitted:=clock_timestamp();
  opened:=coalesce(opened,submitted);
  insert into public.learning_sessions(student_id,unit_code,mode,status,planned_item_count,started_at,
      curriculum_release_id,assessment_blueprint_id,provenance_status,metadata)
    values(p_actor,p_unit,'practice','active',n,opened,p.release_id,p.blueprint_id,'exact',
      jsonb_build_object('selectionPolicyVersion','teacher-practice-v1','kind',p.kind))
    returning * into work;
  -- Require the existing server-side context/model stamps to match this
  -- exact placement. A fallback, transfer or ambiguous context rolls back.
  if (work.school_id,work.academic_year_id,work.teacher_assignment_id,work.institutional_class_enrollment_id,
      work.academic_context_status,work.curriculum_release_id,work.assessment_blueprint_id,
      work.provenance_status,work.model_provenance_status) is distinct from
     (p.school_id,p.year_id,p.assignment_id,p_enrollment,'exact'::text,p.release_id,p.blueprint_id,'exact'::text,'exact'::text)
     or work.learning_model_configuration_id is null then
    raise exception 'intervention_unavailable' using errcode='42501';
  end if;
  for i in 1..n loop
    entry:=p_items->(i-1);
    skill:=(entry->>'skillId')::uuid;
    select a->>'value' into presented from jsonb_array_elements(p_answers) a where a->>'itemId'=p.items[i]::text;
    answer:=private.intervention_value_245(entry,p_actor,p.id,presented);
    scored:=private.intervention_score_245(p.items[i],answer);
    if scored is null then raise exception 'intervention_invalid' using errcode='22023'; end if;
    insert into public.learning_session_items(session_id,ordinal,skill_id,item_id)
      values(work.id,i,skill,p.items[i]) returning id into slot;
    if entry->>'type'='choice' then
      -- The global AFTER INSERT hook created a new order for this fresh
      -- session slot. Replace it in the same transaction before exposure.
      update private.learning_session_item_option_orders dst
        set canonical_option_order=src.canonical_option_order,algorithm_version=src.algorithm_version
        from private.intervention_orders_245 src
        where dst.session_item_id=slot and dst.student_id=p_actor and dst.session_id=work.id
          and dst.item_id=p.items[i] and dst.item_version_no=p.versions[i]
          and src.plan_id=p.id and src.learner_id=p_actor and src.item_id=p.items[i]
        returning jsonb_build_object('value',answer,'presentationValue',presented,
          'optionPresentationVersion',dst.algorithm_version) into normalized;
      if not found then raise exception 'intervention_unavailable' using errcode='42501'; end if;
    else
      normalized:=to_jsonb(private.intervention_number_245(answer));
    end if;
    perform public.service_record_item_exposure(p_actor,work.id,slot,p.items[i],opened);
    insert into public.attempts(student_id,learning_session_id,learning_session_item_id,item_id,skill_id,
        assessment_blueprint_id,curriculum_release_id,provenance_status,response,normalized_response,
        score,correct,error_code,hint_used,created_at)
      values(p_actor,work.id,slot,p.items[i],skill,p.blueprint_id,p.release_id,'exact',
        -- Sprint 24 resolves reviewed misconceptions by canonical value.
        -- The original displayed choice and policy remain in normalized_response.
        jsonb_build_object('value',answer),normalized,scored::int,scored,
        case when not scored then case when entry->>'type'='choice' then 'incorrect_choice' else 'incorrect_value' end end,
        false,submitted) returning id into attempt;
    update public.learning_session_items set answered_at=submitted,correct=scored,attempt_id=attempt where id=slot;
    perform public.service_finalize_item_exposure(p_actor,work.id,slot,p.items[i],attempt,scored,false,null,submitted);
    points:=points+scored::int;
  end loop;
  update public.learning_sessions set answered_count=n,correct_count=points,status='completed',completed_at=submitted
    where id=work.id;
  insert into private.intervention_results_245(plan_id,learner_id,learning_session_id,correct,total,submitted_at)
    values(p.id,p_actor,work.id,points,n,submitted);
  return jsonb_build_object('planId',p.id,'correct',points,'total',n,'submittedAt',submitted);
end $$;

create or replace function private.intervention_student_245(
  p_actor uuid,p_session uuid,p_school uuid,p_command jsonb
) returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  op text:=p_command->>'op'; ctx jsonb; requested uuid; p private.intervention_plans_245;
  roster_scope jsonb; scope_key uuid[]; enrollment uuid; pin jsonb; items jsonb; unit_code text;
  ready boolean; prior jsonb; summary jsonb; receipt jsonb; inbox jsonb:='[]';
  page_start int:=0; has_more boolean:=false; candidate record; diagnostic_context jsonb;
begin
  ctx:=public.service_year_context_185(p_actor,p_session,p_school,null);
  if ctx->>'role' is distinct from 'student' then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  if op='inbox' then
    if p_command='{"op":"inbox"}' then
      page_start:=0;
    elsif p_command-'offset'='{"op":"inbox"}' and jsonb_typeof(p_command->'offset')='number'
      and p_command->>'offset' ~ '^[0-9]{1,10}$' then
      if (p_command->>'offset')::bigint>2147483550 or (p_command->>'offset')::bigint%50<>0
        then raise exception 'intervention_invalid' using errcode='22023'; end if;
      page_start:=(p_command->>'offset')::int;
    elsif p_command-'focusPlanId'='{"op":"inbox"}'
      and p_command->>'focusPlanId' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      -- A diagnostic return is still a personal list read, never a presentation.
      requested:=(p_command->>'focusPlanId')::uuid;
    else
      raise exception 'intervention_invalid' using errcode='22023';
    end if;
  elsif (op='open' and p_command-'planId'='{"op":"open"}')
     or (op='submit' and p_command-array['planId','answers','requestId']='{"op":"submit"}') then
    if (p_command->>'planId' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') is not true
      then raise exception 'intervention_invalid' using errcode='22023'; end if;
    requested:=(p_command->>'planId')::uuid;
    -- Serialize against teacher cancellation and a second submission by
    -- the same learner. Different learners in one plan can work in parallel.
    perform 1 from private.intervention_plans_245 where id=requested and school_id=p_school
      and year_id=(ctx->>'yearId')::uuid and status='assigned' and learners @> array[p_actor] for share;
    if not found then raise exception 'intervention_unavailable' using errcode='42501'; end if;
    perform pg_advisory_xact_lock(hashtextextended('intervention-work:'||requested||':'||p_actor,0));
  else
    raise exception 'intervention_invalid' using errcode='22023';
  end if;

  -- Order the entire personal candidate list before paging. Fetch one
  -- extra to signal continuation, then group this page for scope reuse.
  -- An ineligible candidate never exposes its ID or blocks a later page.
  for candidate in
    with page as materialized (
      select plan as item,r.plan_id is not null as finished
        from private.intervention_plans_245 plan
        left join private.intervention_results_245 r on r.plan_id=plan.id and r.learner_id=p_actor
        where plan.school_id=p_school and plan.year_id=(ctx->>'yearId')::uuid
          and plan.status='assigned' and plan.learners @> array[p_actor]
          and (requested is null or plan.id=requested)
        order by (r.plan_id is not null),plan.due_on,plan.id
        limit 51 offset page_start
    )
    select item,row_number() over (order by finished,(item).due_on,(item).id) as position
    from page order by (item).teacher_id,(item).assignment_id,(item).release_id
  loop
    if candidate.position>50 then has_more:=true; continue; end if;
    p:=candidate.item;
    if scope_key is distinct from array[p.teacher_id,p.assignment_id,p.release_id] then
      scope_key:=array[p.teacher_id,p.assignment_id,p.release_id];
      roster_scope:=private.intervention_scope_245(p.teacher_id,p_school,p.year_id,p.assignment_id,p.release_id);
    end if;
    enrollment:=p.enrollments[array_position(p.learners,p_actor)];
    pin:=jsonb_build_object('blueprintId',p.blueprint_id,'versions',p.versions,'enrollments',array[enrollment]);
    if private.intervention_pin_245(roster_scope,array[p_actor],p.items) is distinct from pin then continue; end if;

    -- The institutional unit is identified by the release and the approved
    -- blueprints, never by matching a free-standing chapter code alone.
    select u.unit_code_snapshot,exists(
      select from public.learning_sessions d join public.assessment_blueprints b
        on b.id=d.assessment_blueprint_id and b.curriculum_release_id=d.curriculum_release_id
          and b.purpose='diagnostic' and b.unit_id=u.unit_id
      where d.student_id=p_actor and d.status='completed' and d.mode='diagnostic'
        and d.curriculum_release_id=p.release_id and d.unit_code=u.unit_code_snapshot
        and d.provenance_status='exact' and d.completed_at between d.started_at and clock_timestamp())
      ,jsonb_build_object('enrollmentId',enrollment,'curriculumReleaseId',p.release_id,
        'unitId',u.unit_id,'unitTitle',u.title_hy_snapshot,'subject',sub.name_hy)
      into unit_code,ready,diagnostic_context
      from public.assessment_blueprints bp join public.curriculum_release_units u
        on u.curriculum_release_id=bp.curriculum_release_id and u.unit_id=bp.unit_id
      join public.curriculum_releases rel on rel.id=bp.curriculum_release_id
      join public.subject_programs sp on sp.id=rel.subject_program_id
      join public.subjects sub on sub.id=sp.subject_id
      where bp.id=p.blueprint_id and bp.curriculum_release_id=p.release_id and bp.purpose='practice';
    if unit_code is null then continue; end if;
    select jsonb_build_object('correct',r.correct,'total',r.total,'submittedAt',r.submitted_at)
      into prior from private.intervention_results_245 r where r.plan_id=p.id and r.learner_id=p_actor;
    summary:=jsonb_build_object('planId',p.id,'kind',p.kind,'title',p.title,'dueOn',p.due_on,'result',prior);
    if op='inbox' then
      if not ready then
        summary:=summary||jsonb_build_object('diagnosticRequired',true,'context',diagnostic_context);
      end if;
      inbox:=inbox||summary;
      continue;
    end if;
    if not ready then raise exception 'intervention_unavailable' using errcode='42501'; end if;
    select jsonb_agg(b order by n) into items from unnest(p.items) with ordinality s(item,n)
      join jsonb_array_elements(roster_scope->'bank') b on b->>'id'=item::text;
    if op='open' then
      insert into private.intervention_served_245(plan_id,learner_id) values(p.id,p_actor) on conflict do nothing;
      receipt:=summary||jsonb_build_object('items',private.intervention_present_245(items,p_actor,p.id));
    else
      receipt:=private.intervention_replay_245(p_actor,p_school,p_command);
      if receipt is null then
        if prior is not null then raise exception 'intervention_conflict' using errcode='PT409'; end if;
        receipt:=private.intervention_submission_245(p,p_actor,enrollment,items,unit_code,p_command->'answers');
        receipt:=private.intervention_record_245(p_actor,p_school,p_command,receipt);
      end if;
    end if;
    -- Recheck after waiting, generating the presentation or grading. A
    -- changed entitlement rolls back even an otherwise successful command.
    roster_scope:=private.intervention_scope_245(p.teacher_id,p_school,p.year_id,p.assignment_id,p.release_id);
    if private.intervention_pin_245(roster_scope,array[p_actor],p.items) is distinct from pin
      then raise exception 'intervention_unavailable' using errcode='42501'; end if;
    perform private.assert_year_actor_185(p_actor,p_session);
    return receipt;
  end loop;
  if op<>'inbox' then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  perform private.assert_year_actor_185(p_actor,p_session);
  return jsonb_build_object('role','student','today',current_date,'plans',coalesce((
    select jsonb_agg(plan order by (plan->'result'<>'null'::jsonb),plan->>'dueOn',plan->>'planId')
      from jsonb_array_elements(inbox) plan),'[]'::jsonb))
    ||case when has_more then jsonb_build_object('nextOffset',page_start+50) else '{}'::jsonb end;
end $$;
revoke all on function private.intervention_submission_245(private.intervention_plans_245,uuid,uuid,jsonb,text,jsonb),
  private.intervention_student_245(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
commit;
