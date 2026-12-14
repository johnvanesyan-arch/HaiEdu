-- Local rehearsal after Sprint 18.5. Existing staff invitations can leave the
-- teacher membership open-ended. The legacy class creator inherits that window.
-- Only the explicitly reviewed active assignments may be shortened here.
begin;
create unique index assignment_window_request_19 on private.progression_audit
  (school_id,(details->>'requestId')) where event='assignment_window_reviewed';

create function public.service_beta_bound_assignments_19(
  p_actor uuid,p_session uuid,p_school uuid,p_year uuid,
  p_revision text default null,p_request uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='UTC' as $$
declare
  last_day date;
  changes jsonb;
  revision text;
  receipt jsonb;
  expected integer;
  changed integer;
begin
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  if p_year is null or (p_revision is null)<>(p_request is null) or p_revision !~ '^[a-f0-9]{64}$'
    then raise exception 'assignment_window_invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  if p_request is not null then
    select details into receipt from private.progression_audit where event='assignment_window_reviewed'
      and school_id=p_school and details->>'requestId'=p_request::text;
    if found then
      if receipt->>'yearId'<>p_year::text or receipt->>'actorId'<>p_actor::text or receipt->>'revision'<>p_revision
        then raise exception 'assignment_window_conflict'; end if;
      return receipt->'result';
    end if;
  end if;
  -- Lock the selected year, never an entire school network or provider table.
  select ends_on into last_day from public.academic_years where id=p_year and school_id=p_school
    and status='active' and clock_timestamp()::date between starts_on and ends_on for update;
  if not found or exists(select from private.school_year_context where school_id=p_school and enabled)
    or exists(select from private.year_mapping_plans_185 where school_id=p_school and state<>'withdrawn')
    or exists(select from public.academic_years where school_id=p_school and status='active' and id<>p_year)
    then raise exception 'assignment_window_unavailable'; end if;
  -- Same ceiling as the reviewed classroom mapping. All three expiry sources
  -- are binding, and an earlier end is never extended.
  with proposed as (
    select a.id,a.class_id,a.teacher_membership_id,a.subject_program_id,a.valid_from,a.valid_to,
      least((last_day+1)::timestamptz,m.valid_to,g.valid_to) until_time,
      m.valid_from member_from,m.valid_to member_to,g.id grant_id,g.valid_from grant_from,g.valid_to grant_to
    from public.teacher_assignments a join public.classes c on c.id=a.class_id
      and c.school_id=a.school_id and c.academic_year_id=a.academic_year_id and c.is_active
    join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=a.school_id
      and m.role='teacher' and m.person_id=c.teacher_id and m.status='active'
    join public.profiles p on p.id=m.person_id and p.role='teacher' and p.account_status='active'
    join public.teacher_subject_authorizations g on g.school_id=a.school_id and g.teacher_membership_id=m.id
      and g.subject_id=c.subject_id and g.status='active'
    where a.school_id=p_school and a.academic_year_id=p_year and a.status='active'
      and (a.valid_to is null or a.valid_to>least((last_day+1)::timestamptz,m.valid_to,g.valid_to))
    order by a.id limit 251 for update of a for share of c,m,p,g
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]'::jsonb),count(distinct id) into changes,expected
    from proposed t;
  if expected>250 or expected<>jsonb_array_length(changes) or exists(
    select from jsonb_to_recordset(changes) t(valid_from timestamptz,member_from timestamptz,
      grant_from timestamptz,until_time timestamptz)
    where greatest(valid_from,member_from,grant_from)>clock_timestamp() or until_time<=clock_timestamp()
  ) then raise exception 'assignment_window_unavailable'; end if;
  revision:=private.mapping_digest_185(jsonb_build_array(p_actor,p_school,p_year,last_day,changes));
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  if p_revision is null then
    return jsonb_build_object('status','preview','schoolId',p_school,'yearId',p_year,'revision',revision,
      'total',expected,'changes',changes);
  end if;
  if p_revision<>revision or expected=0 then raise exception 'assignment_window_stale'; end if;
  update public.teacher_assignments a set valid_to=review.until_time
    from jsonb_to_recordset(changes) review(id uuid,valid_to timestamptz,until_time timestamptz)
    where a.id=review.id and a.school_id=p_school and a.academic_year_id=p_year and a.status='active'
      and a.valid_to is not distinct from review.valid_to and review.until_time>clock_timestamp();
  get diagnostics changed=row_count;
  if changed<>expected then raise exception 'assignment_window_stale'; end if;
  perform private.assert_claim_admin_185(p_actor,p_session,p_school);
  receipt:=jsonb_build_object('status','bounded','schoolId',p_school,'yearId',p_year,'total',changed);
  insert into private.progression_audit(school_id,event,actor_id,details) values
    (p_school,'assignment_window_reviewed',p_actor,jsonb_build_object('requestId',p_request,'actorId',p_actor,
      'yearId',p_year,'revision',revision,'changes',changes,'result',receipt));
  return receipt;
end $$;
revoke all on function public.service_beta_bound_assignments_19(uuid,uuid,uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.service_beta_bound_assignments_19(uuid,uuid,uuid,uuid,text,uuid) to service_role;
commit;
