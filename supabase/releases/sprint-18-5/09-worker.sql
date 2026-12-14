-- Local candidate after 04. The queue schedules work, it never grants access.
-- The service must commit one RPC at a time. No timer or hosted cron is installed.
begin;

create table private.year_enrollment_queue_185 (
  school_class_id uuid not null,
  school_id uuid not null,
  academic_year_id uuid not null,
  subject_id uuid not null references public.subjects(id),
  due_at timestamptz,
  sweep_started_at timestamptz,
  failures integer not null default 0 check (failures between 0 and 5),
  primary key (school_class_id,subject_id),
  foreign key (school_class_id,school_id,academic_year_id)
    references private.school_classes(id,school_id,academic_year_id)
);
alter table private.year_enrollment_queue_185 enable row level security;
revoke all on private.year_enrollment_queue_185 from public,anon,authenticated,service_role;
create index year_enrollment_due_185 on private.year_enrollment_queue_185
  (due_at,school_class_id,subject_id) where due_at is not null;

-- The initial plan or late approval may arrive before the teacher creates a
-- room. Conversely, room creation or a claim decision wakes a sleeping queue.
create function private.wake_year_enrollment_185() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  group_id uuid; subject uuid; school_year uuid;
begin
  if tg_table_name='placement_subject_intents' then
    select p.school_class_id into strict group_id
      from private.school_placements p where p.id=new.placement_id;
    school_year:=new.academic_year_id;
    subject:=new.subject_id;
  else
    select r.school_class_id,r.academic_year_id,r.subject_id into strict group_id,school_year,subject
      from private.subject_classrooms r where r.class_id=new.class_id and r.school_id=new.school_id;
  end if;
  insert into private.year_enrollment_queue_185 as job
    (school_class_id,school_id,academic_year_id,subject_id,due_at)
    values (group_id,new.school_id,school_year,subject,clock_timestamp())
    on conflict (school_class_id,subject_id) do update
      -- A room becoming available midway through a sweep must also retry
      -- the students checked before it existed. Keep the older queue position.
      set due_at=least(job.due_at,excluded.due_at),failures=0,
        sweep_started_at=case when tg_table_name='classroom_reconciliation' then null else job.sweep_started_at end
      where job.due_at is null or job.due_at>excluded.due_at
        or (tg_table_name='classroom_reconciliation' and job.sweep_started_at is not null);
  return null;
end $$;
revoke all on function private.wake_year_enrollment_185() from public,anon,authenticated,service_role;
create trigger wake_year_intent_185 after insert on private.placement_subject_intents
  for each row when (new.status='pending') execute function private.wake_year_enrollment_185();
create trigger wake_year_room_185 after insert or update of revision on private.classroom_reconciliation
  for each row when (new.pending) execute function private.wake_year_enrollment_185();

-- Pick up grants and initial classroom work that pre-date the worker.
insert into private.year_enrollment_queue_185(school_class_id,school_id,academic_year_id,subject_id,due_at)
  select p.school_class_id,p.school_id,p.academic_year_id,i.subject_id,statement_timestamp()
    from private.placement_subject_intents i join private.school_placements p on p.id=i.placement_id
    where i.status='pending'
  union
  select r.school_class_id,r.school_id,r.academic_year_id,r.subject_id,statement_timestamp()
    from private.classroom_reconciliation q join private.subject_classrooms r on r.class_id=q.class_id
    where q.pending;

-- Step 13 supplies bounded claim expiry. Earlier candidates have no such work.
create function private.expire_one_claim_185() returns boolean language sql
set search_path=pg_catalog,pg_temp as $$ select false $$;
revoke all on function private.expire_one_claim_185() from public,anon,authenticated,service_role;

create function public.service_run_year_enrollment_185(p_limit integer default 50)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,pg_temp set timezone='UTC' set lock_timeout='150ms' as $$
declare
  job private.year_enrollment_queue_185;
  started timestamptz := clock_timestamp();
  sweep timestamptz;
  result jsonb;
  has_more boolean := false;
  due_count integer;
begin
  if p_limit is null or p_limit not between 1 and 100 then raise exception 'enrollment_limit_invalid'; end if;
  if private.expire_one_claim_185() then
    -- Commit this scope before the next RPC picks up its enrollment work.
    return jsonb_build_object('status','processed','checked',0,'enrolled',0,'pending',true);
  end if;
  -- Skip other workers' scopes. Never hold locks for multiple schools in one
  -- request. The existing reconciliation service rechecks these conditions.
  select q.* into job
    from private.year_enrollment_queue_185 q
    join private.school_year_context ctx on ctx.school_id=q.school_id and ctx.current_year_id=q.academic_year_id
    join public.academic_years y on y.id=ctx.current_year_id and y.school_id=q.school_id
    where ctx.enabled and y.status='active' and started::date between y.starts_on and y.ends_on
      and q.due_at<=started
    order by q.due_at,q.school_class_id,q.subject_id
    limit 1 for update of q skip locked;
  if not found then
    return jsonb_build_object('status','idle','checked',0,'enrolled',0,'pending',false);
  end if;
  sweep:=coalesce(job.sweep_started_at,started);
  begin
    -- The existing service works oldest first. Avoid repeatedly checking
    -- suspended or waiting students while finishing a multi-batch sweep.
    select count(*) into due_count from (
      select 1 from private.placement_subject_intents i
        join private.school_placements p on p.id=i.placement_id
        where i.school_id=job.school_id and i.academic_year_id=job.academic_year_id
          and i.subject_id=job.subject_id and p.school_class_id=job.school_class_id
          and i.status='pending' and (i.last_checked_at is null or i.last_checked_at<sweep)
        limit p_limit+1
    ) due;
    -- A newly created classroom with no intents still needs to clear its
    -- reconciliation flag. The service always checks the exact approval.
    result:=public.service_reconcile_placement_subjects_185(job.school_id,job.academic_year_id,
      job.school_class_id,job.subject_id,least(p_limit,greatest(1,due_count)));
    if (result->>'pending')::boolean then
      select exists(
        select 1 from private.placement_subject_intents i
          join private.school_placements p on p.id=i.placement_id
          where i.school_id=job.school_id and i.academic_year_id=job.academic_year_id
            and i.subject_id=job.subject_id and p.school_class_id=job.school_class_id
            and i.status='pending' and (i.last_checked_at is null or i.last_checked_at<sweep)
      ) into has_more;
    end if;
  exception when others then
    -- Roll back every enrollment and audit write in this batch together.
    -- Only the work clock changes. Never disclose raw diagnostics or IDs.
    update private.year_enrollment_queue_185
      set due_at=clock_timestamp()+interval '15 seconds' * (1 << failures),failures=least(failures+1,5)
      where school_class_id=job.school_class_id and subject_id=job.subject_id;
    return jsonb_build_object('status','retry','checked',0,'enrolled',0,'pending',true);
  end;
  update private.year_enrollment_queue_185 set failures=0,
    sweep_started_at=case when has_more then sweep end,
    due_at=case
      when not (result->>'pending')::boolean then null
      when not has_more then clock_timestamp()+interval '5 minutes'
      -- If the entire remaining set fit in one batch, a still-due grant
      -- was skipped for contention. Back off instead of spinning on it.
      when due_count<=p_limit or (result->>'checked')::integer<p_limit then clock_timestamp()+interval '15 seconds'
      else clock_timestamp() end
    where school_class_id=job.school_class_id and subject_id=job.subject_id;
  return result || jsonb_build_object('status','processed');
end $$;
revoke all on function public.service_run_year_enrollment_185(integer) from public,anon,authenticated;
grant execute on function public.service_run_year_enrollment_185(integer) to service_role;
commit;
