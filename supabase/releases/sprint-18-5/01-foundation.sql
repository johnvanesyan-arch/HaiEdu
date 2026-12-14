-- Isolated Sprint 18.5 candidate. No rollout, backfill, new public API or default enablement.
-- public.academic_years.draft is setup. Existing memberships, subjects, teacher
-- subject authorizations, subject programmes and assignments remain authoritative.
begin;

-- Identities are resolved server-side from a verified request. The caller must
-- still authorize the exact school and operation. Avoid row locking provider tables.
create function private.assert_year_actor_185(p_actor uuid, p_session uuid) returns void
language plpgsql set search_path = pg_catalog, pg_temp as $$
declare v_role text;
begin
  select p.role::text into v_role from public.profiles p
    where p.id = p_actor and p.account_status = 'active' for share;
  if not found or public.service_validate_active_session(p_actor, p_session) is not true
     or not exists (select 1 from auth.sessions s join auth.users u on u.id = s.user_id
       where s.id = p_session and s.user_id = p_actor
         and (s.not_after is null or s.not_after > clock_timestamp())
         and u.is_anonymous is false
         and (v_role not in ('school_admin','admin') or s.aal::text = 'aal2')) then
    raise exception 'year_actor_unavailable' using errcode = '42501';
  end if;
end $$;
revoke all on function private.assert_year_actor_185(uuid,uuid) from public, anon, authenticated, service_role;

create table private.school_year_context (
  school_id uuid primary key references public.schools(id),
  current_year_id uuid not null,
  revision bigint not null default 1 check (revision > 0),
  enabled boolean not null default false,
  foreign key (current_year_id, school_id) references public.academic_years(id, school_id)
);

-- A school class groups learners. The public.classes table holds subject classrooms.
create table private.school_classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  grade_id uuid not null references public.grades(id),
  designation text collate "C" not null check (designation in ('A','B','C','D','E')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (academic_year_id, school_id) references public.academic_years(id, school_id),
  unique (school_id, academic_year_id, grade_id, designation),
  unique (id, school_id, academic_year_id),
  unique (id, school_id, academic_year_id, grade_id)
);

-- Only an explicitly recorded mapping can continue a group into another year.
create table private.school_class_continuations (
  school_id uuid not null,
  source_year_id uuid not null,
  target_year_id uuid not null,
  source_school_class_id uuid not null,
  target_school_class_id uuid not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (school_id, source_school_class_id, target_year_id),
  unique (school_id, source_year_id, target_school_class_id),
  check (source_year_id <> target_year_id),
  foreign key (source_school_class_id, school_id, source_year_id)
    references private.school_classes(id, school_id, academic_year_id),
  foreign key (target_school_class_id, school_id, target_year_id)
    references private.school_classes(id, school_id, academic_year_id)
);

create table private.progression_plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  source_year_id uuid not null,
  target_year_id uuid not null,
  source_revision bigint not null check (source_revision > 0),
  preview_hash text check (length(preview_hash) > 0),
  status text not null default 'draft' check (status in ('draft','confirmed','staged','activated','superseded')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles(id),
  confirmed_at timestamptz,
  activated_at timestamptz,
  check (source_year_id <> target_year_id),
  check ((confirmed_by is null) = (confirmed_at is null)),
  check (status in ('draft','superseded') or (preview_hash is not null and confirmed_by is not null)),
  check ((status = 'activated') = (activated_at is not null)),
  foreign key (source_year_id, school_id) references public.academic_years(id, school_id),
  foreign key (target_year_id, school_id) references public.academic_years(id, school_id),
  unique (id, school_id),
  unique (id, school_id, source_year_id, target_year_id)
);

create unique index one_confirmed_progression_per_source
  on private.progression_plans(school_id, source_year_id)
  where status in ('confirmed','staged','activated');
create unique index one_committed_progression_per_target
  on private.progression_plans(school_id, target_year_id)
  where status in ('confirmed','staged','activated');

-- Foreign-key target for a permanent person, exact membership, role and tenant.
-- This additional index does not rewrite or infer any existing membership.
create unique index institutional_membership_identity_185
  on public.institutional_memberships(id, school_id, person_id, role);

create table private.school_placements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  school_class_id uuid not null,
  student_id uuid not null references public.profiles(id),
  student_membership_id uuid not null,
  membership_role text generated always as ('student'::text) stored,
  source_placement_id uuid,
  plan_id uuid,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (ended_at is null or ended_at >= created_at),
  check ((plan_id is null) = (source_placement_id is null)),
  foreign key (school_class_id, school_id, academic_year_id)
    references private.school_classes(id, school_id, academic_year_id),
  foreign key (student_membership_id, school_id, student_id, membership_role)
    references public.institutional_memberships(id, school_id, person_id, role),
  unique (id, school_id, academic_year_id),
  unique (id, school_id, academic_year_id, student_id, student_membership_id)
);

create unique index one_open_primary_placement
  on private.school_placements(school_id, academic_year_id, student_id)
  where ended_at is null;
create index placement_roster_185
  on private.school_placements(school_class_id, student_id) where ended_at is null;
create index placement_membership_185 on private.school_placements(student_membership_id);

create table private.progression_batches (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  school_id uuid not null,
  request_id uuid not null,
  item_count integer not null check (item_count > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (plan_id, request_id),
  unique (id, plan_id, school_id),
  foreign key (plan_id, school_id) references private.progression_plans(id, school_id)
);

create table private.progression_decisions (
  plan_id uuid not null,
  school_id uuid not null,
  source_year_id uuid not null,
  target_year_id uuid not null,
  source_placement_id uuid not null,
  student_id uuid not null,
  student_membership_id uuid not null,
  outcome text not null check (outcome in ('promote','repeat','transfer','leave','graduate','pending')),
  target_school_class_id uuid,
  subject_ids uuid[] not null default '{}',
  batch_id uuid,
  staged_at timestamptz,
  primary key (plan_id, student_id),
  unique (plan_id, source_placement_id),
  unique (plan_id, source_placement_id, student_id, student_membership_id, target_school_class_id),
  check ((outcome in ('promote','repeat','transfer')) = (target_school_class_id is not null)),
  check (cardinality(subject_ids) = 0 or (target_school_class_id is not null and array_ndims(subject_ids) = 1)),
  check ((batch_id is null) = (staged_at is null)),
  foreign key (plan_id, school_id, source_year_id, target_year_id)
    references private.progression_plans(id, school_id, source_year_id, target_year_id),
  foreign key (source_placement_id, school_id, source_year_id, student_id, student_membership_id)
    references private.school_placements(id, school_id, academic_year_id, student_id, student_membership_id),
  foreign key (target_school_class_id, school_id, target_year_id)
    references private.school_classes(id, school_id, academic_year_id),
  foreign key (batch_id, plan_id, school_id) references private.progression_batches(id, plan_id, school_id)
);
create index unstaged_decisions_185 on private.progression_decisions(plan_id, student_id) where batch_id is null;
create index staged_decisions_185 on private.progression_decisions(batch_id) where batch_id is not null;

-- Every staged placement points back to its exact decision. A leave, graduation
-- or pending decision has no target and therefore cannot generate a placement.
alter table private.school_placements add constraint placement_decision_185
  foreign key (plan_id, source_placement_id, student_id, student_membership_id, school_class_id)
  references private.progression_decisions(plan_id, source_placement_id, student_id, student_membership_id, target_school_class_id);
create unique index one_placement_per_decision on private.school_placements(plan_id, student_id)
  where plan_id is not null;

-- Normalize the bounded subject list from each preview into actual FK rows.
-- Reject duplicates and nulls instead of silently repairing the selected set.
create table private.progression_decision_subjects (
  plan_id uuid not null,
  student_id uuid not null,
  subject_id uuid not null references public.subjects(id),
  primary key (plan_id, student_id, subject_id),
  foreign key (plan_id, student_id) references private.progression_decisions(plan_id, student_id) on delete cascade
);
create index decision_subject_185 on private.progression_decision_subjects(subject_id);

create function private.sync_decision_subjects_185() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    delete from private.progression_decision_subjects where plan_id = old.plan_id and student_id = old.student_id;
  end if;
  insert into private.progression_decision_subjects(plan_id, student_id, subject_id)
    select new.plan_id, new.student_id, s from unnest(new.subject_ids) s;
  return new;
end $$;
revoke all on function private.sync_decision_subjects_185() from public, anon, authenticated, service_role;
create trigger decision_subjects_185 after insert or update of subject_ids on private.progression_decisions
  for each row execute function private.sync_decision_subjects_185();

-- An intent is a pending dependency, never an enrollment or permission.
create table private.placement_subject_intents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  placement_id uuid not null,
  subject_id uuid not null references public.subjects(id),
  status text not null default 'pending' check (status in ('pending','fulfilled','ended')),
  reason text default 'classroom_missing',
  created_at timestamptz not null default now(),
  check ((status = 'pending') = (reason is not null)),
  check (reason is null or length(btrim(reason)) > 0),
  unique (placement_id, subject_id),
  foreign key (placement_id, school_id, academic_year_id)
    references private.school_placements(id, school_id, academic_year_id)
);
create index pending_subject_185 on private.placement_subject_intents(school_id, academic_year_id, subject_id)
  where status = 'pending';

create table private.progression_audit (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  plan_id uuid,
  event text not null check (length(btrim(event)) > 0),
  actor_id uuid not null references public.profiles(id),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (plan_id, school_id) references private.progression_plans(id, school_id)
);
create index progression_audit_context_185 on private.progression_audit(school_id, plan_id, created_at);

create function private.reject_progression_audit_change_185() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'progression_audit_immutable' using errcode = '55000';
end $$;
revoke all on function private.reject_progression_audit_change_185() from public, anon, authenticated, service_role;
create trigger progression_audit_append_only
  before update or delete or truncate on private.progression_audit
  for each statement execute function private.reject_progression_audit_change_185();

-- Canonical placement identity only. Delivery, enrollment, account access and
-- authorization to read a particular student's history are separate checks.
create view private.current_school_placements_185 with (security_invoker = true) as
select p.id, p.school_id, p.academic_year_id, p.student_id, p.student_membership_id,
       p.school_class_id, c.grade_id, c.designation, p.source_placement_id, p.plan_id,
       d.outcome, y.revision
  from private.school_placements p
  join private.school_year_context y on y.school_id = p.school_id and y.current_year_id = p.academic_year_id
  join public.academic_years a on a.id = y.current_year_id and a.school_id = y.school_id
  join private.school_classes c on c.id = p.school_class_id and c.school_id = p.school_id
    and c.academic_year_id = p.academic_year_id
  left join private.progression_plans r on r.id = p.plan_id and r.school_id = p.school_id
    and r.target_year_id = p.academic_year_id
  left join private.progression_decisions d on d.plan_id = r.id and d.student_id = p.student_id
 where y.enabled and a.status = 'active' and p.ended_at is null
   and (p.plan_id is null or (r.status = 'activated' and d.staged_at is not null));
revoke all on private.current_school_placements_185 from public, anon, authenticated, service_role;

-- No direct API grants. A school flag does not grant access to tables.
do $$
declare rel regclass;
begin
  foreach rel in array array[
    'private.school_year_context'::regclass, 'private.school_classes'::regclass,
    'private.school_class_continuations'::regclass, 'private.progression_plans'::regclass,
    'private.school_placements'::regclass, 'private.progression_batches'::regclass,
    'private.progression_decisions'::regclass, 'private.progression_decision_subjects'::regclass,
    'private.placement_subject_intents'::regclass, 'private.progression_audit'::regclass
  ] loop
    execute format('alter table %s enable row level security', rel);
    execute format('revoke all on table %s from public, anon, authenticated, service_role', rel);
  end loop;
end $$;
commit;
