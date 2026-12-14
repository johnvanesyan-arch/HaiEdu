-- Candidate for isolated rehearsal after 00-bank. Never change the underlying
-- assessment, mastery decision or diagnostic when a teacher changes a plan.
begin;

create table if not exists private.intervention_plans_245 (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  school_id uuid not null references public.schools(id),
  year_id uuid not null references public.academic_years(id),
  assignment_id uuid not null references public.teacher_assignments(id),
  release_id uuid not null references public.curriculum_releases(id),
  blueprint_id uuid not null references public.assessment_blueprints(id),
  parent_id uuid references private.intervention_plans_245(id),
  kind text not null check (kind in ('assessment','homework','remediation','reassessment')),
  title text not null check (length(title) between 1 and 120),
  status text not null check (status in ('draft','approved','assigned','rejected','cancelled')),
  revision integer not null check (revision>0),
  items uuid[] not null check (cardinality(items) between 1 and 20),
  versions integer[] not null check (cardinality(versions)=cardinality(items)),
  learners uuid[] not null check (cardinality(learners) between 1 and 100),
  enrollments uuid[] not null check (cardinality(enrollments)=cardinality(learners)),
  due_on date not null,
  review_on date check (review_on>=due_on),
  reason text not null check (length(reason)<=300),
  evidence jsonb,
  evidence_enrollments uuid[],
  created_at timestamptz not null,
  updated_at timestamptz not null,
  check ((evidence is null)=(evidence_enrollments is null)),
  check (parent_id is null or (kind='reassessment' and parent_id<>id))
);
create index if not exists intervention_class_245 on private.intervention_plans_245
  (school_id,year_id,assignment_id,release_id,teacher_id,updated_at desc);
create index if not exists intervention_inbox_245 on private.intervention_plans_245
  using gin(learners) where status='assigned';

-- Immutable record of each decision, including the original proposal and
-- revisions, independent of the mutable draft and of learner submissions.
create table if not exists private.intervention_events_245 (
  plan_id uuid not null references private.intervention_plans_245(id),
  revision integer not null,
  actor_id uuid not null,
  op text not null check (op in ('save','approve','reject','assign','cancel')),
  reason text not null,
  occurred_at timestamptz not null,
  snapshot jsonb not null,
  primary key (plan_id,revision)
);
create table if not exists private.intervention_results_245 (
  plan_id uuid not null references private.intervention_plans_245(id),
  learner_id uuid not null references public.profiles(id),
  learning_session_id uuid not null unique references public.learning_sessions(id),
  correct integer not null check (correct between 0 and total),
  total integer not null check (total between 1 and 20),
  submitted_at timestamptz not null default clock_timestamp(),
  primary key (plan_id,learner_id)
);
create table if not exists private.intervention_receipts_245 (
  school_id uuid not null,
  actor_id uuid not null,
  request_id uuid not null,
  fingerprint bytea not null check (octet_length(fingerprint)=32),
  result jsonb not null,
  primary key (school_id,actor_id,request_id)
);
alter table private.intervention_plans_245 enable row level security;
alter table private.intervention_events_245 enable row level security;
alter table private.intervention_results_245 enable row level security;
alter table private.intervention_receipts_245 enable row level security;
revoke all on private.intervention_plans_245,private.intervention_events_245,
  private.intervention_results_245,private.intervention_receipts_245 from public,anon,authenticated,service_role;

create or replace function private.intervention_immutable_245() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'intervention_immutable' using errcode='55000';
end $$;
create or replace trigger intervention_events_immutable_245 before update or delete or truncate
  on private.intervention_events_245 for each statement execute function private.intervention_immutable_245();
create or replace trigger intervention_results_immutable_245 before update or delete or truncate
  on private.intervention_results_245 for each statement execute function private.intervention_immutable_245();
create or replace trigger intervention_receipts_immutable_245 before update or delete or truncate
  on private.intervention_receipts_245 for each statement execute function private.intervention_immutable_245();

-- The observable teacher request includes the suggestion key, not the current
-- server-computed evidence. A retry after a new submission must not silently
-- replace the original evidence. Learner answers are hashed, never copied.
create or replace function private.intervention_digest_245(cmd jsonb) returns bytea
language sql immutable set search_path=pg_catalog,pg_temp as $$
  select sha256(convert_to((case when cmd->>'op'='save'
    then (cmd-'evidence')||jsonb_build_object('suggestionId',cmd#>>'{evidence,skillId}',
        'suggestionRevision',cmd#>>'{evidence,revision}')
    else cmd end)::text,'UTF8'))
$$;
create or replace function private.intervention_replay_245(p_actor uuid,p_school uuid,p_command jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,pg_temp as $$
declare req uuid; receipt private.intervention_receipts_245;
begin
  if (p_command->>'requestId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') is not true
    then raise exception 'intervention_invalid' using errcode='22023'; end if;
  req:=(p_command->>'requestId')::uuid;
  perform pg_advisory_xact_lock(hashtextextended('intervention:'||p_school||':'||p_actor||':'||req,0));
  select * into receipt from private.intervention_receipts_245
    where school_id=p_school and actor_id=p_actor and request_id=req;
  if found and receipt.fingerprint<>private.intervention_digest_245(p_command)
    then raise exception 'intervention_conflict' using errcode='PT409'; end if;
  return receipt.result;
end $$;
create or replace function private.intervention_record_245(p_actor uuid,p_school uuid,p_command jsonb,p_result jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  insert into private.intervention_receipts_245(school_id,actor_id,request_id,fingerprint,result)
    values(p_school,p_actor,(p_command->>'requestId')::uuid,private.intervention_digest_245(p_command),p_result);
  return p_result;
end $$;

create or replace function private.intervention_ids_245(ids jsonb,cap integer)
returns uuid[] language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare result uuid[];
begin
  if jsonb_typeof(ids) is distinct from 'array' then raise exception 'intervention_invalid' using errcode='22023'; end if;
  select array_agg(v::uuid order by n) into result from jsonb_array_elements_text(ids) with ordinality s(v,n)
    having count(*) between 1 and cap and count(distinct v::uuid)=count(*);
  if result is null then raise exception 'intervention_invalid' using errcode='22023'; end if;
  return result;
end $$;

-- Resolve every selected learner and every ordered item exactly once. An
-- enrollment replacement, retired item or mixed blueprint invalidates a pin.
create or replace function private.intervention_pin_245(p_board jsonb,p_learners uuid[],p_items uuid[])
returns jsonb language sql immutable set search_path=pg_catalog,pg_temp as $$
  with recipients as (
    select array_agg((r->>'enrollmentId')::uuid order by n) enrollments
    from unnest(p_learners) with ordinality s(learner,n)
    join jsonb_array_elements(p_board->'roster') r on r->>'id'=learner::text
    having count(*)=cardinality(p_learners) and count(distinct r->>'enrollmentId')=count(*)
      and count(distinct learner)=count(*)
  ), questions as (
    select min(b->>'blueprintId') blueprint,array_agg((b->>'version')::int order by n) versions
    from unnest(p_items) with ordinality s(item,n)
    join jsonb_array_elements(p_board->'bank') b on b->>'id'=item::text
    having count(*)=cardinality(p_items) and count(distinct b->>'blueprintId')=1
      and count(b->>'version')=count(*) and count(distinct item)=count(*)
  )
  select jsonb_build_object('blueprintId',blueprint,'versions',versions,'enrollments',enrollments)
    from recipients cross join questions
$$;

-- Hide departed learners, including those who rejoined on a new enrollment.
-- Event snapshots, internal enrollment IDs and session IDs stay private.
create or replace function private.intervention_view_245(p private.intervention_plans_245,roster jsonb)
returns jsonb language sql stable set search_path=pg_catalog,pg_temp as $$
  with current_members as (
    select (r->>'id')::uuid learner,(r->>'enrollmentId')::uuid enrollment from jsonb_array_elements(roster) r
  ), visible as (
    select learner,n from unnest(p.learners,p.enrollments) with ordinality s(learner,enrollment,n)
    join current_members using(learner,enrollment)
  )
  select jsonb_build_object('planId',p.id,'revision',p.revision,'status',p.status,'kind',p.kind,'title',p.title,
    'items',p.items,'learners',array(select learner from visible order by n),
    'unavailableCount',cardinality(p.learners)-(select count(*) from visible),
    'dueOn',p.due_on,'reviewOn',p.review_on,'parentId',p.parent_id,'reason',p.reason,'blueprintId',p.blueprint_id,
    'evidence',case when p.evidence is not null then p.evidence||jsonb_build_object('learners',
      array(select learner from unnest(p.evidence_enrollments) with ordinality s(enrollment,n)
        join current_members using(enrollment) order by n)) end,
    'events',coalesce((select jsonb_agg(jsonb_build_object('op',op,'at',occurred_at,'reason',reason)
      order by revision) from private.intervention_events_245 where plan_id=p.id),'[]'::jsonb),
    'results',coalesce((select jsonb_agg(jsonb_build_object('learnerId',learner_id,'correct',correct,
      'total',total,'submittedAt',submitted_at) order by submitted_at,learner_id)
      from private.intervention_results_245 join visible on learner=learner_id where plan_id=p.id),'[]'::jsonb))
$$;

create or replace function private.intervention_draft_245(
  p private.intervention_plans_245,cmd jsonb,board jsonb
) returns private.intervention_plans_245 language plpgsql set search_path=pg_catalog,pg_temp as $$
declare
  pin jsonb; suggested_items uuid[]; suggested_learners uuid[]; override_required boolean:=false;
begin
  if jsonb_typeof(cmd->'title') is distinct from 'string' or length(btrim(cmd->>'title')) not between 1 and 120
    or cmd->>'title' ~ '[[:cntrl:]]' or btrim(cmd->>'title') !~ '[^[:space:]]'
    or (cmd->>'kind' in ('assessment','homework','remediation','reassessment')) is not true
    or (cmd->>'dueOn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') is not true
    or (cmd->>'reviewOn' is not null and cmd->>'reviewOn' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    or (cmd->>'parentId' is not null and cmd->>'kind'<>'reassessment')
    or (p.id is not null and cmd->'evidence'<>'null'::jsonb)
    then raise exception 'intervention_invalid' using errcode='22023'; end if;
  p.kind:=cmd->>'kind';
  p.title:=btrim(cmd->>'title');
  p.due_on:=(cmd->>'dueOn')::date;
  p.review_on:=(cmd->>'reviewOn')::date;
  p.parent_id:=(cmd->>'parentId')::uuid;
  p.items:=private.intervention_ids_245(cmd->'items',20);
  p.learners:=private.intervention_ids_245(cmd->'learners',100);
  pin:=private.intervention_pin_245(board,p.learners,p.items);
  if pin is null then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  p.blueprint_id:=(pin->>'blueprintId')::uuid;
  p.versions:=array(select value::integer from jsonb_array_elements_text(pin->'versions'));
  p.enrollments:=array(select value::uuid from jsonb_array_elements_text(pin->'enrollments'));
  -- Only the trusted analytics adapter sends a proposal. It is pinned on
  -- creation. Editing a draft never recalculates or replaces that evidence.
  if p.id is null and cmd->'evidence'<>'null'::jsonb then
    p.evidence:=cmd->'evidence';
    if jsonb_typeof(p.evidence)<>'object'
      or (p.evidence-array['skillId','skill','prerequisiteId','prerequisite','confidence','kind',
          'learners','items','revision','count'])<>'{}'::jsonb
      or (p.evidence->>'skillId')::uuid is null or jsonb_typeof(p.evidence->'skill') is distinct from 'string'
      or (p.evidence->>'kind' in ('remediation','homework')) is not true
      or (p.evidence->>'confidence' in ('strong','moderate')) is not true
      or (p.evidence ? 'revision' and (p.evidence->>'revision' ~ '^[0-9a-f]{64}$') is not true)
      then raise exception 'intervention_invalid' using errcode='22023'; end if;
    suggested_items:=private.intervention_ids_245(p.evidence->'items',20);
    suggested_learners:=private.intervention_ids_245(p.evidence->'learners',100);
    pin:=private.intervention_pin_245(board,suggested_learners,suggested_items);
    if pin is null then raise exception 'intervention_unavailable' using errcode='42501'; end if;
    p.evidence_enrollments:=array(select value::uuid from jsonb_array_elements_text(pin->'enrollments'));
    override_required:=p.kind<>p.evidence->>'kind'
      or not (p.items @> suggested_items and p.items <@ suggested_items)
      or not (p.learners @> suggested_learners and p.learners <@ suggested_learners);
  elsif p.evidence is not null then
    override_required:=true;
  end if;
  if override_required and btrim(cmd->>'reason')='' then
    raise exception 'intervention_reason_required' using errcode='22023';
  end if;
  return p;
end $$;

-- Validate both on draft save and again at approval and assignment. A
-- reassessment links to completed, same-enrollment work, never an open
-- invitation or a result from another class or release.
create or replace function private.intervention_check_245(p private.intervention_plans_245,board jsonb)
returns void language plpgsql set search_path=pg_catalog,pg_temp as $$
declare parent private.intervention_plans_245;
begin
  if p.due_on<(board->>'today')::date or p.due_on>(board->>'endsOn')::date
    or p.review_on<p.due_on or p.review_on>(board->>'endsOn')::date
    then raise exception 'intervention_invalid' using errcode='22023'; end if;
  if private.intervention_pin_245(board,p.learners,p.items) is distinct from
    jsonb_build_object('blueprintId',p.blueprint_id,'versions',p.versions,'enrollments',p.enrollments)
    then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  if p.parent_id is not null then
    select * into parent from private.intervention_plans_245
      where id=p.parent_id and school_id=p.school_id and teacher_id=p.teacher_id and year_id=p.year_id
        and assignment_id=p.assignment_id and release_id=p.release_id and status='assigned' for share;
    if not found or exists (
      select from unnest(p.learners,p.enrollments) s(learner,enrollment)
      where parent.enrollments[array_position(parent.learners,learner)] is distinct from enrollment
        or not exists(select from private.intervention_results_245 where plan_id=parent.id and learner_id=learner)
    ) then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  end if;
end $$;

create or replace function private.intervention_245(p_actor uuid,p_session uuid,p_school uuid,p_command jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp
  set timezone='UTC' set lock_timeout='1500ms' as $$
declare
  action text:=p_command->>'op'; fields text[]:=array['op','yearId','assignmentId','releaseId'];
  p_year uuid; p_assignment uuid; p_release uuid; plan private.intervention_plans_245;
  board jsonb; reply jsonb; note text; stamp timestamptz;
begin
  if jsonb_typeof(p_command) is distinct from 'object' or octet_length(p_command::text)>32768
    or action is null then raise exception 'intervention_invalid' using errcode='22023'; end if;
  if action in ('inbox','open','submit') then
    return private.intervention_student_245(p_actor,p_session,p_school,p_command);
  end if;
  if action='directory' then
    if jsonb_typeof(p_command->'yearId') is distinct from 'string'
      or jsonb_typeof(p_command->'classId') is distinct from 'string'
      or p_command-array['op','yearId','classId']<>'{}'::jsonb
      then raise exception 'intervention_invalid' using errcode='22023'; end if;
    return private.intervention_directory_245(p_actor,p_session,p_school,
      (p_command->>'yearId')::uuid,(p_command->>'classId')::uuid);
  end if;
  if action not in ('board','save','approve','reject','assign','cancel')
    then raise exception 'intervention_invalid' using errcode='22023'; end if;
  if action<>'board' then fields:=fields||array['requestId','planId','revision','reason']; end if;
  if action='save' then
    fields:=fields||array['kind','title','items','learners','dueOn','reviewOn','parentId','evidence'];
  end if;
  if not (p_command ?& fields) or (p_command-fields)<>'{}'::jsonb
    then raise exception 'intervention_invalid' using errcode='22023'; end if;
  p_year:=(p_command->>'yearId')::uuid;
  p_assignment:=(p_command->>'assignmentId')::uuid;
  p_release:=(p_command->>'releaseId')::uuid;
  board:=private.intervention_board_245(p_actor,p_session,p_school,p_year,p_assignment,p_release);
  if board->>'role' is distinct from 'teacher' then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  if action='board' then
    select board||jsonb_build_object(
      'roster',coalesce((select jsonb_agg(r-'enrollmentId' order by n)
        from jsonb_array_elements(board->'roster') with ordinality entries(r,n)),'[]'::jsonb),
      'plans',coalesce(jsonb_agg(private.intervention_view_245(c,board->'roster')
        order by c.updated_at desc,c.id),'[]'::jsonb))
    into reply from private.intervention_plans_245 c
    where c.teacher_id=p_actor and c.school_id=p_school and c.year_id=p_year
      and c.assignment_id=p_assignment and c.release_id=p_release;
  else
    note:=btrim(p_command->>'reason');
    if jsonb_typeof(p_command->'reason')<>'string' or length(note)>300 or note ~ '[[:cntrl:]]'
      or (note !~ '[^[:space:]]' and (note<>'' or action in ('reject','cancel')))
      or jsonb_typeof(p_command->'revision')<>'number' or p_command->>'revision' !~ '^[0-9]{1,9}$'
      then raise exception 'intervention_invalid' using errcode='22023'; end if;
    reply:=private.intervention_replay_245(p_actor,p_school,p_command);
    if reply is null then
      if p_command->>'planId' is null then
        if action<>'save' or p_command->>'revision'<>'0'
          then raise exception 'intervention_invalid' using errcode='22023'; end if;
        plan.teacher_id:=p_actor;
        plan.school_id:=p_school;
        plan.year_id:=p_year;
        plan.assignment_id:=p_assignment;
        plan.release_id:=p_release;
        plan.revision:=0;
        plan.status:='draft';
      else
        select * into plan from private.intervention_plans_245
          where id=(p_command->>'planId')::uuid and school_id=p_school and teacher_id=p_actor
            and year_id=p_year and assignment_id=p_assignment and release_id=p_release for update;
        if not found then raise exception 'intervention_unavailable' using errcode='42501'; end if;
        if plan.revision<>(p_command->>'revision')::integer then
          raise exception 'intervention_conflict' using errcode='PT409';
        end if;
      end if;
      if action='save' and plan.status='draft' then
        plan:=private.intervention_draft_245(plan,p_command,board);
      elsif action='approve' and plan.status='draft' then plan.status:='approved';
      elsif action='reject' and plan.status='draft' then plan.status:='rejected';
      elsif action='assign' and plan.status='approved' then plan.status:='assigned';
      elsif action='cancel' and plan.status in ('approved','assigned') then plan.status:='cancelled';
      else raise exception 'intervention_conflict' using errcode='PT409';
      end if;
      if action in ('save','approve','assign') then perform private.intervention_check_245(plan,board); end if;
      stamp:=clock_timestamp();
      plan.revision:=plan.revision+1;
      plan.updated_at:=stamp;
      if note<>'' or action='save' then plan.reason:=note; end if;
      if plan.id is null then
        plan.id:=gen_random_uuid();
        plan.created_at:=stamp;
        insert into private.intervention_plans_245 select plan.*;
      else
        update private.intervention_plans_245
          set kind=plan.kind,title=plan.title,due_on=plan.due_on,review_on=plan.review_on,
            parent_id=plan.parent_id,blueprint_id=plan.blueprint_id,items=plan.items,versions=plan.versions,
            learners=plan.learners,enrollments=plan.enrollments,reason=plan.reason,status=plan.status,
            revision=plan.revision,updated_at=stamp
          where id=plan.id;
      end if;
      insert into private.intervention_events_245(plan_id,revision,actor_id,op,reason,occurred_at,snapshot)
        values(plan.id,plan.revision,p_actor,action,note,stamp,to_jsonb(plan));
      reply:=private.intervention_record_245(p_actor,p_school,p_command,
        jsonb_build_object('planId',plan.id,'revision',plan.revision,'status',plan.status));
    end if;
  end if;
  -- A session expiry, roster change or stale bank while waiting rolls back
  -- the entire decision, including its audit entry and replay receipt.
  if board is distinct from private.intervention_board_245(p_actor,p_session,p_school,p_year,p_assignment,p_release)
    then raise exception 'intervention_unavailable' using errcode='42501'; end if;
  return reply;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
  raise exception 'intervention_invalid' using errcode='22023';
end $$;

create or replace function public.service_intervention_245(p_actor uuid,p_session uuid,p_school uuid,p_command jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select private.intervention_245(p_actor,p_session,p_school,p_command)
$$;
revoke all on function private.intervention_immutable_245(),private.intervention_digest_245(jsonb),
  private.intervention_replay_245(uuid,uuid,jsonb),private.intervention_record_245(uuid,uuid,jsonb,jsonb),
  private.intervention_ids_245(jsonb,integer),private.intervention_pin_245(jsonb,uuid[],uuid[]),
  private.intervention_view_245(private.intervention_plans_245,jsonb),
  private.intervention_draft_245(private.intervention_plans_245,jsonb,jsonb),
  private.intervention_check_245(private.intervention_plans_245,jsonb),
  private.intervention_245(uuid,uuid,uuid,jsonb),public.service_intervention_245(uuid,uuid,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function private.intervention_245(uuid,uuid,uuid,jsonb),
  public.service_intervention_245(uuid,uuid,uuid,jsonb) to service_role;
commit;
