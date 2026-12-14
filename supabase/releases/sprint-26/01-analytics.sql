-- Local rehearsal. One frozen census for each academic start year. No
-- drill-through, caller-selected subgroups, mutable windows or raw exports.
begin;

create table if not exists private.analytics_snapshots_26 (
  start_year integer primary key check (start_year between 1900 and 2199),
  as_of timestamptz not null
);
create table if not exists private.analytics_totals_26 (
  start_year integer not null references private.analytics_snapshots_26(start_year),
  region_id uuid references private.regions_26(id),
  schools bigint,
  learners bigint,
  participation smallint,
  -- NULL is the single national row. Regional reads and national reads
  -- never need to scan enrollments, sessions, or even other regions.
  unique nulls not distinct (start_year,region_id),
  check ((schools is null and learners is null and participation is null) or
         (schools is not null and learners is not null and participation is not null
          and schools>=3 and learners>=20 and learners%5=0
          and participation between 0 and 100 and participation%5=0))
);
create index if not exists analytics_region_26 on private.analytics_totals_26(region_id);
alter table private.analytics_snapshots_26 enable row level security;
alter table private.analytics_totals_26 enable row level security;
revoke all on private.analytics_snapshots_26,private.analytics_totals_26
  from public,anon,authenticated,service_role;

create or replace function private.freeze_snapshot_26() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  raise exception 'national_snapshot_immutable' using errcode='55000';
end $$;
revoke all on function private.freeze_snapshot_26() from public,anon,authenticated,service_role;
create or replace trigger freeze_snapshot_26 before update or delete or truncate
  on private.analytics_snapshots_26 for each statement execute function private.freeze_snapshot_26();
create or replace trigger freeze_totals_26 before update or delete or truncate
  on private.analytics_totals_26 for each statement execute function private.freeze_snapshot_26();

-- Regional totals must remain safe even to a delegate who already knows
-- the detailed figures of ONE school. Protect both sides of participation.
create or replace function private.publishable_26(
  schools bigint,learners bigint,participants bigint,largest_active bigint,largest_inactive bigint
) returns boolean language sql immutable strict set search_path=pg_catalog,pg_temp as $$
  select schools>=3 and learners>=20
     and participants-largest_active>=5 and learners-participants-largest_inactive>=5
$$;
revoke all on function private.publishable_26(bigint,bigint,bigint,bigint,bigint)
  from public,anon,authenticated,service_role;

-- This is always a national scan. Enrollment, student, class, year and
-- school keys are strongly correlated. Ordinary per-table estimates
-- severely undercount the joins and can repeat a school's entire session
-- scan per enrollment. Discourage loops only inside this publication
-- query. Interactive reads, delivery and sign-in keep their own plans.
create or replace function private.measure_26(p_year integer,p_as_of timestamptz)
returns table(census_year integer,territory uuid,campuses bigint,population bigint,participation_rate integer)
language sql stable security invoker set search_path=pg_catalog,pg_temp
set timezone='UTC' set join_collapse_limit=4 set enable_nestloop=off as $$
  -- BEGIN METRICS 26
  with scope_years as materialized (
    select y.id,y.school_id,y.starts_on
      from public.academic_years y
      join private.school_year_context c on c.school_id=y.school_id and c.current_year_id=y.id and c.enabled
      where y.status='active' and y.starts_on>=make_date(p_year,1,1) and y.starts_on<make_date(p_year+1,1,1)
        and p_as_of::date between y.starts_on and y.ends_on
  ), placements as (
    select p.student_id,p.student_membership_id,p.school_id,p.academic_year_id,
      count(*) over (partition by p.student_id) places
      from private.current_school_placements_185 p
      join scope_years y on y.id=p.academic_year_id and y.school_id=p.school_id
      join public.institutional_memberships m on m.id=p.student_membership_id
        and m.person_id=p.student_id and m.school_id=p.school_id and m.role='student'
        and m.status='active' and m.valid_from<=p_as_of and (m.valid_to is null or m.valid_to>p_as_of)
      join public.profiles pr on pr.id=p.student_id and pr.role='student'
        and pr.account_status in ('active','suspended')
  ), roster as materialized (
    select p.student_id,p.student_membership_id,p.school_id,p.academic_year_id,r.region_id
      from placements p join private.region_schools_26 r on r.school_id=p.school_id
      where places=1
  ), work as (
    -- Counting participation requires a valid completion, never a pass,
    -- an item response, a mastery inference or a subject-specific rule.
    select l.student_id,l.school_id,l.academic_year_id,e.student_membership_id
      from scope_years y
      join public.learning_sessions l on l.school_id=y.school_id and l.academic_year_id=y.id
        and l.status='completed' and l.academic_context_status='exact' and l.provenance_status='exact'
        and l.model_provenance_status='exact' and l.started_at>=y.starts_on::timestamptz
        and l.completed_at between l.started_at and p_as_of
      join public.institutional_class_enrollments e on e.id=l.institutional_class_enrollment_id
        and e.school_id=l.school_id and e.academic_year_id=l.academic_year_id and e.student_id=l.student_id
        and e.class_id=l.class_id and e.teacher_assignment_id=l.teacher_assignment_id
        and e.subject_program_id=l.subject_program_id and e.status in ('active','ended')
        and l.started_at>=e.valid_from and (e.valid_to is null or l.started_at<e.valid_to)
      join public.teacher_assignments a on a.id=e.teacher_assignment_id and a.class_id=e.class_id
        and a.school_id=e.school_id and a.academic_year_id=e.academic_year_id
        and a.subject_program_id=e.subject_program_id and a.status in ('active','ended')
        and l.started_at>=a.valid_from and (a.valid_to is null or l.started_at<a.valid_to)
      join public.institutional_memberships m on m.id=e.student_membership_id and m.valid_from<=l.started_at
      join public.curriculum_releases r on r.id=l.curriculum_release_id and r.subject_program_id=e.subject_program_id
        and r.provenance_quality='exact' and r.activated_at<=l.started_at
        and r.status in ('pilot','production','retired','superseded')
      join public.learning_model_configurations lm on lm.id=l.learning_model_configuration_id
        and (lm.reference_curriculum_release_id is null or lm.reference_curriculum_release_id=r.id)
      join public.assessment_blueprints b on b.id=l.assessment_blueprint_id and b.purpose=l.mode
        and b.curriculum_release_id=r.id and b.status in ('pilot','production','retired')
        and (l.governed_unit_id is null or l.governed_unit_id=b.unit_id)
      join public.curriculum_release_units u on u.curriculum_release_id=r.id and u.unit_id=b.unit_id
        and u.unit_code_snapshot=l.unit_code
      group by l.student_id,l.school_id,l.academic_year_id,e.student_membership_id
  ), school as (
    select r.region_id,r.school_id,count(*) n,count(w.student_id) active
      from roster r left join work w using(student_id,school_id,academic_year_id,student_membership_id)
      group by r.region_id,r.school_id
  ), regional as (
    select region_id,count(*) schools,sum(n)::bigint n,sum(active)::bigint active,
      max(active) largest_active,max(n-active) largest_inactive,
      private.publishable_26(count(*),sum(n)::bigint,sum(active)::bigint,max(active),max(n-active)) safe
      from school group by region_id
  ), reports as (
    select region_id,schools,n,active,safe from regional
    union all
    -- If subtracting visible regions would expose an unsafe residual,
    -- also suppress the national row. Never emit a partial national total.
    select null::uuid,sum(schools)::bigint,sum(n)::bigint,sum(active)::bigint,
      bool_and(safe) or private.publishable_26(
        (sum(schools) filter(where not safe))::bigint,
        (sum(n) filter(where not safe))::bigint,
        (sum(active) filter(where not safe))::bigint,
        max(largest_active) filter(where not safe),max(largest_inactive) filter(where not safe))
      from regional having count(*)>0
  )
  select p_year,region_id,case when safe then schools end,
    case when safe then round(n::numeric/5)::bigint*5 end,
    case when safe then round(20::numeric*active/n)::smallint*5 end
    from reports
  -- END METRICS 26
  ;
$$;
revoke all on function private.measure_26(integer,timestamptz) from public,anon,authenticated,service_role;

-- Called only after 05-api checks the live principal, AAL2 and current
-- territorial scope. Only the master may publish across regions.
create or replace function private.analytics_26(p_actor uuid,p_command jsonb)
returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  p_year integer:=(p_command->>'year')::integer;
  p_region uuid:=(p_command->>'regionId')::uuid;
  p_as_of timestamptz;
  totals private.analytics_totals_26%rowtype;
begin
  if p_command->>'op'='analytics' then
    select as_of into p_as_of from private.analytics_snapshots_26 where start_year=p_year;
    -- If publication commits after the lookup, keep this reply pending.
    -- A published snapshot and all its totals commit together and freeze.
    if p_as_of is not null and p_region is null then
      select * into totals from private.analytics_totals_26 where start_year=p_year and region_id is null;
    elsif p_as_of is not null then
      select * into totals from private.analytics_totals_26 where start_year=p_year and region_id=p_region;
    end if;
    return jsonb_build_object('year',p_year,'regionId',p_region,'asOf',p_as_of,
      'state',case when p_as_of is null then 'pending' when totals.learners is null then 'suppressed'
                   else 'published' end,
      'schools',totals.schools,'learners',totals.learners,'participation',totals.participation);
  end if;
  if p_command->>'op' is distinct from 'publishSnapshot' then
    raise exception 'invalid_operation' using errcode='22023';
  end if;

  p_as_of:=clock_timestamp();
  insert into private.analytics_snapshots_26 values (p_year,p_as_of)
    on conflict (start_year) do nothing;
  if not found then raise exception 'snapshot_already_exists' using errcode='PT409'; end if;

  -- One statement, one MVCC snapshot. Every student contributes to at
  -- most one school. Unresolved simultaneous placements are excluded
  -- before geographic assignment, including placements outside the map.
  insert into private.analytics_totals_26(start_year,region_id,schools,learners,participation)
  select * from private.measure_26(p_year,p_as_of);
  if not found then raise exception 'snapshot_not_ready' using errcode='PT409'; end if;
  return jsonb_build_object('year',p_year,'asOf',p_as_of);
end $$;
revoke all on function private.analytics_26(uuid,jsonb) from public,anon,authenticated,service_role;
commit;
