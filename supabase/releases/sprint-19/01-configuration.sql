-- Local candidate after the school-year package through step 13. A review is
-- evidence of configuration at an instant. It never grants deployment, school
-- activation, membership, classroom access or approval of curriculum content.
begin;

-- Decisions form one append-only log. Only the scoped route identities and
-- aggregate counts are retained. Exact roster and grant IDs feed the digest.
create table private.beta_configuration_log_19 (
  school_id uuid not null,
  decision_no bigint not null check (decision_no>0),
  year_id uuid not null,
  actor_id uuid not null references public.profiles(id),
  administrator_id uuid not null,
  request_id uuid not null,
  preview_revision text not null check (preview_revision ~ '^[0-9a-f]{64}$'),
  manifest_hash text not null check (manifest_hash ~ '^[0-9a-f]{64}$'),
  decision text not null check (decision in ('reviewed','held')),
  routes jsonb not null check (jsonb_typeof(routes)='array'),
  missing jsonb not null check (jsonb_typeof(missing)='array'),
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (school_id,decision_no),
  unique (school_id,request_id),
  foreign key (year_id,school_id) references public.academic_years(id,school_id),
  foreign key (administrator_id,school_id) references public.institutional_memberships(id,school_id)
);
alter table private.beta_configuration_log_19 enable row level security;
revoke all on private.beta_configuration_log_19 from public,anon,authenticated,service_role;
create trigger beta_configuration_immutable_19 before update or delete or truncate
  on private.beta_configuration_log_19 for each statement
  execute function private.reject_progression_audit_change_185();

-- Authenticate twice, including after lock waits. Provider-owned tables are
-- read only. An inactive or ambiguous scope reveals no configuration.
create function private.beta_administrator_19(actor uuid,session_id uuid,school uuid)
returns uuid language plpgsql set search_path=pg_catalog,pg_temp as $$
declare membership uuid;
begin
  perform private.assert_year_actor_185(actor,session_id);
  select m.id into strict membership
    from public.institutional_memberships m join public.profiles p on p.id=m.person_id
    where m.school_id=school and m.person_id=actor and m.role='school_admin'
      and p.role='school_admin' and p.account_status='active'
      and m.status='active' and m.valid_from<=clock_timestamp()
      and (m.valid_to is null or m.valid_to>clock_timestamp()) for share of m;
  return membership;
exception when no_data_found or too_many_rows or insufficient_privilege then
  raise exception 'beta_unavailable' using errcode='42501';
end $$;

-- One snapshot for all route identities, validation and digests. Avoid a
-- separate enrollment or release query per learner. Re-evaluate the original
-- enrollment authority rather than inferring a roster from the current class.
create function private.beta_manifest_19(s uuid,y uuid,t timestamptz)
returns jsonb language sql stable set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
with scope as materialized (
  select school.id,school.name,school.school_code,yr.id year_id,yr.label,yr.starts_on,yr.ends_on,c.revision
  from public.schools school
  join private.school_year_context c on c.school_id=school.id and c.enabled
  join public.academic_years yr on yr.school_id=c.school_id and yr.id=c.current_year_id
  where school.id=s and yr.id=y and yr.status='active' and t::date between yr.starts_on and yr.ends_on
    and not exists(select from public.academic_years other where other.school_id=s and other.id<>y and other.status='active')
), rooms as materialized (
  select room.class_id,room.school_class_id,room.current_assignment_id,room.subject_program_id,
    room.grade_id,room.subject_id,room.revision,room.current_teacher_id,c.name title,sub.name_hy subject,
    c.grade_id=room.grade_id and c.subject_id=room.subject_id and c.name=room.generated_title aligned,
    c.teacher_id=room.current_teacher_id and teacher.n=1
      and not exists(select from public.teacher_assignments x where x.class_id=c.id
        and x.school_id=s and x.academic_year_id=y and x.status='active' and x.id<>room.current_assignment_id) staffed,
    teacher.evidence
  from private.subject_classrooms room
  join public.classes c on c.id=room.class_id and c.school_id=s and c.academic_year_id=y and c.is_active
  join public.subjects sub on sub.id=room.subject_id
  cross join lateral (
    select count(*) n,jsonb_agg(jsonb_build_array(m.id,m.valid_from,m.valid_to,g.id,g.valid_from,g.valid_to,
      a.id,a.valid_from,a.valid_to) order by g.id) evidence
    from public.teacher_assignments a
    join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=s
      and m.role='teacher' and m.person_id=room.current_teacher_id and m.status='active'
    join public.profiles p on p.id=m.person_id and p.role='teacher' and p.account_status='active'
    join auth.users u on u.id=p.id and u.deleted_at is null and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until<=t)
    join public.teacher_subject_authorizations g on g.teacher_membership_id=m.id and g.school_id=s
      and g.subject_id=room.subject_id and g.status='active'
    where a.id=room.current_assignment_id and a.school_id=s and a.academic_year_id=y
      and a.class_id=room.class_id and a.subject_program_id=room.subject_program_id and a.status='active'
      and a.valid_from<=t and a.valid_to>t and a.valid_to<=(select ends_on+1 from scope)
      and m.valid_from<=t and (m.valid_to is null or m.valid_to>=a.valid_to)
      and g.valid_from<=t and (g.valid_to is null or g.valid_to>=a.valid_to)
  ) teacher
  where room.school_id=s and room.academic_year_id=y
), programmes as (
  select distinct subject_program_id,grade_id,subject_id from rooms
), publications as materialized (
  -- Multiple releases are legitimate only for disjoint, explicitly bound
  -- units. Never choose the first matching release of a programme.
  select cfg.*,r.id release_id,r.release_number,r.status,r.activated_at,r.effective_from,r.effective_to,
    sp.effective_from programme_from,sp.effective_to programme_to,
    r.activated_at<=t and r.release_number>0 and btrim(sub.name_hy)<>''
      and count(ru.unit_id)>0 and bool_and((live.unit_id is not null and u.id is not null
        and btrim(ru.unit_code_snapshot)<>'' and btrim(ru.title_hy_snapshot)<>'' and ru.sequence_order_snapshot>0) is true) available,
    jsonb_agg(ru.unit_id order by ru.unit_id) units
  from programmes cfg
  join public.subject_programs sp on sp.id=cfg.subject_program_id and sp.grade_id=cfg.grade_id
    and sp.subject_id=cfg.subject_id and sp.status='published'
  join public.subjects sub on sub.id=sp.subject_id and sub.status='published'
  join public.curriculum_releases r on r.subject_program_id=sp.id and r.status in ('pilot','production')
  left join public.curriculum_release_units ru on ru.curriculum_release_id=r.id
  left join public.units u on u.id=ru.unit_id and u.subject_program_id=sp.id and u.status='published'
  left join private.active_curriculum_release_units live on live.unit_id=ru.unit_id and live.curriculum_release_id=r.id
  where (sp.effective_from is null or sp.effective_from<=t::date) and (sp.effective_to is null or sp.effective_to>=t::date)
    and (r.effective_from is null or r.effective_from<=t::date) and (r.effective_to is null or r.effective_to>=t::date)
  group by cfg.subject_program_id,cfg.grade_id,cfg.subject_id,r.id,sp.id,sub.id
), intents as materialized (
  select i.id,i.status,i.approved_by,i.legacy_enrollment_id,i.subject_id,i.placement_id,
    pl.student_id,pl.student_membership_id,pl.plan_id,room.class_id,room.current_assignment_id,room.subject_program_id,
    m.valid_from,m.valid_to,
    pr.id is not null and u.id is not null and m.id is not null and
      (i.approved_by is not null or approved.subject_id is not null) eligible
  from private.placement_subject_intents i
  left join private.current_school_placements_185 pl on pl.id=i.placement_id and pl.school_id=s and pl.academic_year_id=y
  left join private.progression_decision_subjects approved on approved.plan_id=pl.plan_id
    and approved.student_id=pl.student_id and approved.subject_id=i.subject_id
  left join public.institutional_memberships m on m.id=pl.student_membership_id and m.school_id=s
    and m.person_id=pl.student_id and m.role='student' and m.status='active'
    and m.valid_from<=t and (m.valid_to is null or m.valid_to>t)
  left join public.profiles pr on pr.id=m.person_id and pr.role='student' and pr.account_status='active'
  left join auth.users u on u.id=pr.id and u.deleted_at is null and u.is_anonymous is false
    and (u.banned_until is null or u.banned_until<=t)
  left join rooms room on room.school_class_id=pl.school_class_id and room.subject_id=i.subject_id
  where i.school_id=s and i.academic_year_id=y and i.status<>'ended'
), seats as materialized (
  select e.id,e.class_id,e.student_id,e.student_membership_id,e.teacher_assignment_id,
    e.subject_program_id,e.placement_intent_id,e.valid_from,e.valid_to,e.invitation_id,
    inv.id is not null mapped
  from public.institutional_class_enrollments e
  left join public.institutional_invitations inv on inv.id=e.invitation_id and inv.school_id=s
    and inv.academic_year_id=y and inv.class_id=e.class_id and inv.recipient_user_id=e.student_id
    and inv.teacher_assignment_id=e.teacher_assignment_id and inv.subject_program_id=e.subject_program_id
    and inv.used_at is not null and inv.revoked_at is null and inv.invited_role='student'
  where e.school_id=s and e.academic_year_id=y and e.status='active'
), matched as materialized (
  select i.id intent_id,e.id seat_id,i.class_id from intents i
  join seats e on e.class_id=i.class_id and e.teacher_assignment_id=i.current_assignment_id
    and e.subject_program_id=i.subject_program_id and e.student_membership_id=i.student_membership_id
    and e.student_id=i.student_id and e.valid_from<=t and (e.valid_to is null or e.valid_to>t)
    and (e.placement_intent_id=i.id or (e.mapped and e.id=i.legacy_enrollment_id))
  where i.status='fulfilled' and i.eligible
), totals as materialized (
  select room.class_id,count(i.id) approved,count(matches.seat_id) enrolled
  from rooms room left join intents i on i.class_id=room.class_id
  left join matched matches on matches.intent_id=i.id
  group by room.class_id
), routes as (
  select room.class_id,room.title,room.subject,room.subject_program_id,
    p.release_id,p.release_number,p.available,p.units,total.approved,total.enrolled
  from rooms room join totals total on total.class_id=room.class_id
  left join publications p on p.subject_program_id=room.subject_program_id
    and p.grade_id=room.grade_id and p.subject_id=room.subject_id
), claims as (
  select id,class_id,assignment_id from private.teaching_claims where school_id=s and academic_year_id=y and status='open'
), checks as (
  select array_remove(array[
    case when not exists(select from rooms)
       or exists(select from rooms where aligned is not true)
       or exists(select from intents where class_id is null)
       or exists(select from public.classes c where c.school_id=s and c.academic_year_id=y and c.is_active
         and not exists(select from rooms where class_id=c.id)) then 'classroom' end,
    case when exists(select from rooms where staffed is not true) then 'teacher' end,
    case when exists(select from claims) then 'claim' end,
    case when exists(select from routes where available is not true) then 'release' end,
    case when not exists(select from intents) or exists(select from intents where eligible is not true)
       or exists(select from totals where approved=0) then 'roster' end,
    -- Validate a one-to-one match in both directions without two per-seat scans.
    case when (select count(*)<>count(distinct intent_id) or count(*)<>count(distinct seat_id)
                      or count(*)<>(select count(*) from intents) or count(*)<>(select count(*) from seats)
                 from matched) then 'enrollment' end
  ],null) missing
)
select jsonb_build_object(
  'schoolId',s,'schoolCode',sc.school_code,'schoolName',sc.name,'yearId',y,'yearLabel',sc.label,
  'missing',checks.missing,'reviewable',cardinality(checks.missing)=0,'launchAllowed',false,
  'routes',coalesce((select jsonb_agg(jsonb_build_object(
      'classId',class_id,'title',title,'subject',subject,'programmeId',subject_program_id,
      'releaseId',case when available then release_id end,
      'releaseNumber',case when available then release_number end,
      'unitIds',case when available then units else '[]'::jsonb end,
      'approved',approved,'enrolled',enrolled) order by class_id,release_id) from routes),'[]'::jsonb),
  'evidence',private.transition_hash_185(jsonb_build_array(sc,
    (select jsonb_agg(v order by class_id) from rooms v),
    (select jsonb_agg(v order by release_id) from publications v),
    (select jsonb_agg(v order by id) from intents v),
    (select jsonb_agg(v order by id) from seats v),
    (select jsonb_agg(v order by id) from claims v),
    (select jsonb_agg(v order by intent_id,seat_id) from matched v),
    checks.missing)))
from scope sc cross join checks
$$;

create function public.service_beta_configuration_19(
  p_actor uuid,p_session uuid,p_school uuid,p_action text,p_fields jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  mode text; req uuid; administrator uuid; context private.school_year_context;
  previous private.beta_configuration_log_19; replay private.beta_configuration_log_19;
  snapshot jsonb; fingerprint text; revision text; state text;
begin
  if p_action is null or p_action not in ('configuration','reviewConfiguration','holdConfiguration')
    or jsonb_typeof(p_fields) is distinct from 'object'
  then raise exception 'beta_invalid' using errcode='22023'; end if;
  if p_action='configuration' then
    if p_fields<>'{}'::jsonb then raise exception 'beta_invalid' using errcode='22023'; end if;
    administrator:=private.beta_administrator_19(p_actor,p_session,p_school);
    context:=private.transition_context_185(p_school);
  else
    if p_fields-array['requestId','revision']<>'{}'::jsonb
      or jsonb_typeof(p_fields->'requestId') is distinct from 'string'
      or jsonb_typeof(p_fields->'revision') is distinct from 'string'
      or p_fields->>'requestId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      or p_fields->>'revision' !~ '^[0-9a-f]{64}$'
    then raise exception 'beta_invalid' using errcode='22023'; end if;
    mode:=case p_action when 'reviewConfiguration' then 'reviewed' else 'held' end;
    req:=(p_fields->>'requestId')::uuid;
    -- Serialize reviews with approval, school transitions and year changes.
    -- Reads take no approval lock. Neither path locks an Auth row.
    context:=private.lock_progression_185(p_actor,p_session,p_school);
    administrator:=private.beta_administrator_19(p_actor,p_session,p_school);
    select * into replay from private.beta_configuration_log_19
      where school_id=p_school and request_id=req;
    if found and (replay.actor_id<>p_actor or replay.administrator_id<>administrator
      or replay.preview_revision<>p_fields->>'revision' or replay.decision<>mode)
    then raise exception 'beta_conflict'; end if;
  end if;
  select * into previous from private.beta_configuration_log_19
    where school_id=p_school order by decision_no desc limit 1;
  snapshot:=private.beta_manifest_19(p_school,context.current_year_id,clock_timestamp());
  if snapshot is null then raise exception 'beta_unavailable' using errcode='42501'; end if;
  fingerprint:=snapshot->>'evidence';
  revision:=private.transition_hash_185(jsonb_build_array(administrator,fingerprint,previous.decision_no));
  state:=case
    when previous.decision_no is null then 'unreviewed'
    when previous.decision='held' then 'held'
    when previous.manifest_hash<>fingerprint or not (snapshot->>'reviewable')::boolean
      or not private.active_school_admin_14b(previous.actor_id,p_school)
      or not exists(select from public.institutional_memberships m
        join auth.users u on u.id=m.person_id and u.is_anonymous is false and u.deleted_at is null
          and (u.banned_until is null or u.banned_until<=clock_timestamp())
        where m.id=previous.administrator_id and m.school_id=p_school and m.person_id=previous.actor_id
          and m.role='school_admin' and m.status='active' and m.valid_from<=clock_timestamp()
          and (m.valid_to is null or m.valid_to>clock_timestamp())) then 'stale'
    else 'reviewed' end;
  -- Replaying an old request never undoes a later hold. Return the current
  -- snapshot, even if a deadline passed since the decision was committed.
  if mode is not null and replay.decision_no is null then
    if p_fields->>'revision'<>revision then raise exception 'beta_changed'; end if;
    if mode='reviewed' and not (snapshot->>'reviewable')::boolean then raise exception 'beta_incomplete'; end if;
    if mode=state then raise exception 'beta_conflict'; end if;
    insert into private.beta_configuration_log_19(
      school_id,decision_no,year_id,actor_id,administrator_id,request_id,
      preview_revision,manifest_hash,decision,routes,missing)
    values(p_school,coalesce(previous.decision_no,0)+1,context.current_year_id,p_actor,administrator,req,
      revision,fingerprint,mode,
      (select coalesce(jsonb_agg(item-array['title','subject'] order by pos),'[]'::jsonb)
       from jsonb_array_elements(snapshot->'routes') with ordinality route(item,pos)),
      snapshot->'missing')
    returning * into previous;
    state:=mode;
    revision:=private.transition_hash_185(jsonb_build_array(administrator,fingerprint,previous.decision_no));
    if private.beta_manifest_19(p_school,context.current_year_id,clock_timestamp()) is distinct from snapshot
    then raise exception 'beta_changed'; end if;
  end if;
  if administrator<>private.beta_administrator_19(p_actor,p_session,p_school)
  then raise exception 'beta_unavailable' using errcode='42501'; end if;
  return (snapshot-'evidence')||jsonb_build_object('status',state,'revision',revision);
exception when insufficient_privilege then
  raise exception 'beta_unavailable' using errcode='42501';
end $$;

revoke all on function private.beta_administrator_19(uuid,uuid,uuid),
  private.beta_manifest_19(uuid,uuid,timestamptz),
  public.service_beta_configuration_19(uuid,uuid,uuid,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.service_beta_configuration_19(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
