-- Apply once, separately, with John's approval, before deploying the matching functions.
-- 1. A school admin can give an open class to another teacher of the same school and subject.
-- 2. The class's current teacher can use work and published materials that an earlier teacher sent.
--    Unsent drafts, unfinished reviews and private notes stay with the person who wrote them.
-- 3. A teacher's work at a school cannot be ended while the teacher still has an open class.
-- Changes no user data.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
DECLARE spec record; fn record;
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'class_handover_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'class_handover_install_busy' USING ERRCODE='55P03'; END IF;
 FOR spec IN SELECT * FROM (VALUES
  ('public.validate_teacher_assignment_14a()',
   'd228f4b53d42c642ca6a96f8e42ce4f9e9d5129d583c2119144ed4e4cac153fd'),
  ('public.service_offboard_school_teacher_14b(uuid,uuid,uuid,text,text,text)',
   'f56f6ed99ba369cc6dc6dca540283cabec5b0dbc64932a78bbd9b56da15620fb'),
  ('public.service_list_school_teachers_14b(uuid,uuid)',
   '641baef1b04d07955b836f2f3b45c79fbf6711d08110c60734dd884632b1d3f2'),
  ('private.service_supplementary_resources(uuid,uuid,text,text,jsonb,jsonb)',
   '345851306b6e57f1a2be9fe5d8a4c3784f61f244c81d13fe35a4eef226156989'),
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)',
   'de736adf8c373a584e886891904353f5271d99f57dc40d156fc38d98ebcd64f2'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)',
   'df49ba16960a0cc503f969ef3c2d80ea52cf08bc7c26879a9928a89640c582cf'),
  ('private.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)',
   'b6106d70792f9b50169d67d3453946bd65dc3f2f2a86688665fa0a845c21ea3f'),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)',
   '013f7333ede2aff41b6884fc078b9289e6264cd7a2715321cbcef2ddb816ea22'),
  ('private.teacher_assignment_activity(uuid,uuid)',
   '4c323137909f70ff4ec60f24a1a228059234963ff24e39b00e8a1b69a210da84')
 ) AS pins(signature,body_hash) LOOP
   SELECT p.prosecdef,p.proacl::text acl,pg_get_userbyid(p.proowner) owner,
     encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') body_hash INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF fn.body_hash IS DISTINCT FROM spec.body_hash OR NOT fn.prosecdef OR fn.owner<>'postgres'
      OR fn.acl<>'{postgres=X/postgres,service_role=X/postgres}'
   THEN RAISE EXCEPTION 'class_handover_source_drift: %',spec.signature; END IF;
 END LOOP;
END;
$guard$;

CREATE TABLE private.class_handovers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_assignment_id uuid NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE RESTRICT,
  from_membership_id uuid NOT NULL REFERENCES public.institutional_memberships(id) ON DELETE RESTRICT,
  to_membership_id uuid NOT NULL REFERENCES public.institutional_memberships(id) ON DELETE RESTRICT,
  handed_over_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  handed_over_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT class_handover_changes_teacher CHECK (from_membership_id <> to_membership_id)
);
CREATE INDEX class_handovers_assignment ON private.class_handovers (teacher_assignment_id, to_membership_id);
ALTER TABLE private.class_handovers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.class_handovers FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.class_handover_immutable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Only the removal of the admin's own account may clear the name.
  if tg_op='UPDATE' and new.handed_over_by is null and old.handed_over_by is not null
     and not exists(select 1 from public.profiles where id=old.handed_over_by)
     and (to_jsonb(new)-'handed_over_by')=(to_jsonb(old)-'handed_over_by') then return new; end if;
  raise exception 'class_handover_immutable';
end;
$function$;
REVOKE ALL ON FUNCTION private.class_handover_immutable() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER class_handover_immutable BEFORE UPDATE OR DELETE ON private.class_handovers
  FOR EACH ROW EXECUTE FUNCTION private.class_handover_immutable();

-- Teachers who can take the class now: same school, active, exactly one active grant for its subject.
CREATE FUNCTION private.class_handover_teachers(p_assignment uuid)
 RETURNS TABLE(membership_id uuid, person_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id,m.person_id
  from public.teacher_assignments a
  join public.institutional_memberships cur on cur.id=a.teacher_membership_id
  join public.subject_programs p on p.id=a.subject_program_id
  join public.institutional_memberships m on m.school_id=a.school_id and m.role='teacher'
    and m.id<>cur.id and m.person_id<>cur.person_id
  join public.profiles pr on pr.id=m.person_id and pr.role='teacher' and pr.account_status='active'
  where a.id=p_assignment and m.status='active' and m.valid_from<=now()
    and (m.valid_to is null or (m.valid_to>now() and a.valid_to<=m.valid_to))
    and (select count(*) from public.teacher_subject_authorizations g
      where g.teacher_membership_id=m.id and g.school_id=m.school_id and g.subject_id=p.subject_id
        and g.status='active')=1
    and exists(select 1 from public.teacher_subject_authorizations g
      where g.teacher_membership_id=m.id and g.school_id=m.school_id and g.subject_id=p.subject_id
        and g.status='active' and g.valid_from<=now() and (g.valid_to is null or g.valid_to>now()))
    and not exists(select 1 from public.teacher_assignments o
      where o.id<>a.id and o.class_id=a.class_id and o.teacher_membership_id=m.id
        and o.subject_program_id=a.subject_program_id and o.status='active');
$function$;
REVOKE ALL ON FUNCTION private.class_handover_teachers(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- What the page shows before the change, with a revision that the change must match.
-- NULL unless the class is open and its two teacher records agree.
CREATE FUNCTION private.class_handover_state(p_school uuid, p_assignment uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('assignmentId',a.id,'membershipId',m.id,'className',c.name,
    'students',(select count(*) from public.institutional_class_enrollments e
      where e.teacher_assignment_id=a.id and e.status='active'),
    'unusedInvitations',i.live,'unusedJoinCodes',j.live,
    'revision',md5(jsonb_build_array(a.id,m.id,c.name,i.ids,j.ids)::text))
  from public.teacher_assignments a
  join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=a.school_id
  join public.classes c on c.id=a.class_id and c.school_id=a.school_id and c.teacher_id=m.person_id
  join public.academic_years y on y.id=a.academic_year_id and y.school_id=a.school_id
  cross join lateral (select coalesce(jsonb_agg(v.id order by v.id),'[]'::jsonb) ids,
      count(*) filter (where v.expires_at>now()) live
    from public.institutional_invitations v where v.teacher_assignment_id=a.id and v.issued_by=m.person_id
      and v.used_at is null and v.revoked_at is null) i
  cross join lateral (select coalesce(jsonb_agg(v.id order by v.id),'[]'::jsonb) ids,
      count(*) filter (where v.expires_at>now()) live
    from public.institutional_join_codes v where v.teacher_assignment_id=a.id and v.issued_by=m.person_id
      and v.used_at is null and v.revoked_at is null) j
  where a.id=p_assignment and a.school_id=p_school and a.status='active'
    and c.is_active and y.status='active' and y.ends_on>=current_date;
$function$;
REVOKE ALL ON FUNCTION private.class_handover_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.service_preview_class_handover_14b(p_actor uuid, p_school uuid, p_assignment uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_state jsonb;
begin
  if p_actor is null or p_school is null or p_assignment is null
     or not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'class_handover_unavailable' using errcode='P0001'; end if;
  v_state:=private.class_handover_state(p_school,p_assignment);
  if v_state is null then raise exception 'class_handover_unavailable' using errcode='P0001'; end if;
  return v_state||jsonb_build_object('teachers',(select coalesce(jsonb_agg(jsonb_build_object(
      'membershipId',t.membership_id,'displayName',p.display_name,'email',u.email)
      order by p.display_name,u.email),'[]'::jsonb)
    from private.class_handover_teachers(p_assignment) t
    join public.profiles p on p.id=t.person_id left join auth.users u on u.id=t.person_id));
end;
$function$;
REVOKE ALL ON FUNCTION public.service_preview_class_handover_14b(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_preview_class_handover_14b(uuid,uuid,uuid) TO service_role;

-- Keeps the class's teaching record, so enrolments, sessions, sent work and results stay connected.
CREATE FUNCTION public.service_hand_over_class_14b(p_actor uuid, p_school uuid, p_assignment uuid, p_to_membership uuid, p_expected_revision text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_from uuid; v_old uuid; v_new uuid; v_class uuid; v_state jsonb; v_id uuid;
begin
  perform private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);
  if p_actor is null or p_school is null or p_assignment is null or p_to_membership is null
     or not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'class_handover_unavailable' using errcode='P0001'; end if;
  select teacher_membership_id into v_from from public.teacher_assignments
    where id=p_assignment and school_id=p_school;
  if not found then raise exception 'class_handover_unavailable' using errcode='P0001'; end if;
  -- Same fence as ending a teacher's work, for both teachers and always in one order.
  perform private.lock_teacher_offboarding_14b(least(v_from,p_to_membership));
  perform private.lock_teacher_offboarding_14b(greatest(v_from,p_to_membership));
  perform 1 from public.institutional_memberships where id in (v_from,p_to_membership) order by id for update;
  select class_id into v_class from public.teacher_assignments
    where id=p_assignment and teacher_membership_id=v_from for update;
  if not found then raise exception 'class_handover_preview_changed' using errcode='P0001'; end if;
  perform 1 from public.classes where id=v_class for update;
  if not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'class_handover_unavailable' using errcode='P0001'; end if;
  v_state:=private.class_handover_state(p_school,p_assignment);
  if v_state is null then raise exception 'class_handover_unavailable' using errcode='P0001'; end if;
  if p_expected_revision is distinct from v_state->>'revision' then
    raise exception 'class_handover_preview_changed' using errcode='P0001'; end if;
  select person_id into v_new from private.class_handover_teachers(p_assignment)
    where membership_id=p_to_membership;
  if not found then raise exception 'class_handover_teacher_unavailable' using errcode='P0001'; end if;
  select person_id into strict v_old from public.institutional_memberships where id=v_from;

  update public.institutional_invitations set revoked_at=now() where teacher_assignment_id=p_assignment
    and issued_by=v_old and used_at is null and revoked_at is null;
  update public.institutional_join_codes set revoked_at=now() where teacher_assignment_id=p_assignment
    and issued_by=v_old and used_at is null and revoked_at is null;
  insert into private.class_handovers(teacher_assignment_id,from_membership_id,to_membership_id,handed_over_by)
    values(p_assignment,v_from,p_to_membership,p_actor) returning id into v_id;
  update public.teacher_assignments set teacher_membership_id=p_to_membership where id=p_assignment;
  update public.classes set teacher_id=v_new where id=v_class;
  insert into public.academic_identity_events(table_name,row_id,operation,old_value,new_value,actor_id)
    values('class_handovers',v_id,'HANDOVER',jsonb_build_object('teacherMembershipId',v_from),
      jsonb_build_object('teacherMembershipId',p_to_membership,'teacherAssignmentId',p_assignment,
        'classId',v_class,'schoolId',p_school),p_actor);
  return v_state||jsonb_build_object('handedOver',true);
end;
$function$;
REVOKE ALL ON FUNCTION public.service_hand_over_class_14b(uuid,uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_hand_over_class_14b(uuid,uuid,uuid,uuid,text) TO service_role;

-- Each teacher keeps their own review draft, so an earlier teacher's draft cannot block the next one.
ALTER TABLE public.teacher_task_review_drafts DROP CONSTRAINT teacher_task_review_drafts_pkey;
ALTER TABLE public.teacher_task_review_drafts ADD CONSTRAINT teacher_task_review_drafts_pkey PRIMARY KEY (submission_id, teacher_id);
ALTER TABLE public.teacher_task_reviews DROP CONSTRAINT teacher_task_reviews_submission_id_draft_revision_key;
ALTER TABLE public.teacher_task_reviews ADD CONSTRAINT teacher_task_reviews_submission_id_draft_revision_key UNIQUE (submission_id, teacher_id, draft_revision);

CREATE OR REPLACE FUNCTION public.validate_teacher_assignment_14a()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare m record; c record; p record; v_grant uuid;
begin
  select role,status,valid_from,valid_to into m from public.institutional_memberships
    where id=new.teacher_membership_id and school_id=new.school_id for share;
  select subject_id,grade_id into c from public.classes
    where id=new.class_id and school_id=new.school_id and academic_year_id=new.academic_year_id;
  select subject_id,grade_id into p from public.subject_programs where id=new.subject_program_id;
  if m.role is distinct from 'teacher' or c.subject_id is distinct from p.subject_id
     or c.grade_id is distinct from p.grade_id or c.subject_id is null then
    raise exception 'assignment_identity_mismatch' using errcode='23514'; end if;
  if new.status='active' then
    if m.status is distinct from 'active' or m.valid_from>now()
       or (m.valid_to is not null and m.valid_to<=now()) or (new.valid_from<m.valid_from and not exists(
         -- A teacher who takes over a class may have joined the school after it began.
         select 1 from private.class_handovers h where h.teacher_assignment_id=new.id
           and h.to_membership_id=new.teacher_membership_id))
       or (m.valid_to is not null and (new.valid_to is null or new.valid_to>m.valid_to)) then
      raise exception 'assignment_outside_teacher_membership' using errcode='23514'; end if;
    select id into v_grant from public.teacher_subject_authorizations
      where teacher_membership_id=new.teacher_membership_id
        and school_id=new.school_id and subject_id=p.subject_id
        and status='active' and valid_from<=now()
        and (valid_to is null or valid_to>now()) for share;
    if v_grant is null then
      raise exception 'assignment_outside_subject_authorization' using errcode='23514'; end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.service_offboard_school_teacher_14b(p_actor uuid, p_school uuid, p_membership uuid, p_action text, p_reason text DEFAULT 'administrative'::text, p_expected_revision text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);

declare v_member public.institutional_memberships%rowtype;
  v_assignments jsonb; v_subjects jsonb; v_invitations jsonb; v_codes jsonb; v_revision text; v_summary jsonb; v_open integer;
begin
  if p_actor is null or p_school is null or p_membership is null
     or p_action is null or p_action not in ('preview','offboard')
     or p_reason is null or p_reason not in ('withdrawn','transfer','year_end','role_change','administrative')
     or not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'school_teacher_unavailable' using errcode='P0001';
  end if;
  perform private.lock_teacher_offboarding_14b(p_membership);
  select * into v_member from public.institutional_memberships
    where id=p_membership and school_id=p_school and role='teacher' for update;
  if not found or v_member.person_id=p_actor or v_member.status not in ('active','archived')
     or not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'school_teacher_unavailable' using errcode='P0001';
  end if;
  -- Locking the membership also serializes assignment/subject creation through existing guards.
  select coalesce(jsonb_agg(a.id order by a.id),'[]'::jsonb) into v_assignments
    from public.teacher_assignments a where a.teacher_membership_id=p_membership
      and a.school_id=p_school and a.status='active';
  select coalesce(jsonb_agg(g.id order by g.id),'[]'::jsonb) into v_subjects
    from public.teacher_subject_authorizations g where g.teacher_membership_id=p_membership
      and g.school_id=p_school and g.status='active';
  select coalesce(jsonb_agg(i.id order by i.id),'[]'::jsonb) into v_invitations
    from public.institutional_invitations i join public.teacher_assignments a on a.id=i.teacher_assignment_id
    where a.teacher_membership_id=p_membership and i.school_id=p_school
      and i.issued_by=v_member.person_id and i.invited_role='student'
      and i.used_at is null and i.revoked_at is null;
  select coalesce(jsonb_agg(c.id order by c.id),'[]'::jsonb) into v_codes
    from public.institutional_join_codes c join public.teacher_assignments a on a.id=c.teacher_assignment_id
    where a.teacher_membership_id=p_membership and c.school_id=p_school
      and c.issued_by=v_member.person_id and c.used_at is null and c.revoked_at is null;
  select count(*) into v_open from public.teacher_assignments a
    join public.classes c on c.id=a.class_id and c.school_id=a.school_id
    join public.academic_years y on y.id=a.academic_year_id and y.school_id=a.school_id
    where a.teacher_membership_id=p_membership and a.school_id=p_school and a.status='active'
      and c.is_active and y.status='active' and y.ends_on>=current_date;
  v_revision:=md5(jsonb_build_array(v_member.id,v_member.status,v_member.valid_from,v_member.valid_to,
    v_assignments,v_subjects,v_invitations,v_codes)::text);
  v_summary:=jsonb_build_object('membershipId',v_member.id,'schoolId',p_school,'revision',v_revision,
    'activeAssignments',jsonb_array_length(v_assignments),'openClasses',v_open,'activeSubjectGrants',jsonb_array_length(v_subjects),
    'unusedInvitations',jsonb_array_length(v_invitations),'unusedJoinCodes',jsonb_array_length(v_codes));
  if p_action='preview' then return v_summary; end if;
  if p_expected_revision is distinct from v_revision then
    raise exception 'teacher_offboarding_preview_changed' using errcode='P0001';
  end if;
  -- Students of an open class cannot work without its teacher. Hand the class over or close it first.
  if v_open>0 then raise exception 'teacher_has_open_classes' using errcode='P0001'; end if;

  update public.institutional_invitations set revoked_at=now()
    where id in (select value::uuid from jsonb_array_elements_text(v_invitations));
  update public.institutional_join_codes set revoked_at=now()
    where id in (select value::uuid from jsonb_array_elements_text(v_codes));
  update public.teacher_assignments set status='ended',
    valid_to=greatest(now(),valid_from+interval '1 microsecond'),ended_by=p_actor,end_reason=p_reason
    where id in (select value::uuid from jsonb_array_elements_text(v_assignments));
  update public.teacher_subject_authorizations set status='revoked',
    valid_to=greatest(now(),valid_from+interval '1 microsecond'),ended_by=p_actor
    where id in (select value::uuid from jsonb_array_elements_text(v_subjects));
  update public.institutional_memberships set status='ended',
    valid_to=greatest(now(),valid_from+interval '1 microsecond'),ended_by=p_actor,end_reason=p_reason
    where id=p_membership;
  insert into public.academic_identity_events(table_name,row_id,operation,old_value,new_value,actor_id)
    values('teacher_offboarding',p_membership,'OFFBOARD',null,v_summary||jsonb_build_object('reason',p_reason),p_actor);
  return v_summary||jsonb_build_object('ended',true);
end;
END;
$function$;

CREATE OR REPLACE FUNCTION public.service_list_school_teachers_14b(p_actor uuid, p_school uuid)
 RETURNS TABLE(person_id uuid, membership_id uuid, display_name text, email text, account_status text, membership_status text, subjects jsonb, classes jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_actor is null or p_school is null
     or not private.active_school_admin_14b(p_actor,p_school) then
    raise exception 'school_teachers_unavailable' using errcode='P0001';
  end if;

  return query
  with selected_memberships as (
    select distinct on (m.person_id) m.*
    from public.institutional_memberships m
    where m.school_id=p_school and m.role='teacher'
    order by m.person_id,
      (m.status='active' and m.valid_from<=now()
       and (m.valid_to is null or m.valid_to>now())) desc,
      (m.status='archived') desc,m.created_at desc
  )
  select m.person_id,m.id,p.display_name,u.email::text,p.account_status,
    case
      when m.status='active' and m.valid_from<=now()
        and (m.valid_to is null or m.valid_to>now()) then 'active'
      when m.status='archived' then 'archived'
      else 'ended'
    end,
    coalesce(grants.subjects,'[]'::jsonb),
    coalesce(assigned.classes,'[]'::jsonb)
  from selected_memberships m
  left join public.profiles p on p.id=m.person_id
  left join auth.users u on u.id=m.person_id
  left join lateral (
    select jsonb_agg(jsonb_build_object('nameHy',s.name_hy,
      'authorizationId',g.id,'openClasses',private.open_subject_classes(m.id,g.subject_id))
      order by s.name_hy) as subjects
    from public.teacher_subject_authorizations g
    join public.subjects s on s.id=g.subject_id
    where g.teacher_membership_id=m.id and g.school_id=m.school_id
      and g.status='active' and g.valid_from<=now()
      and (g.valid_to is null or g.valid_to>now())
  ) grants on true
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'classId',c.id,'assignmentId',a.id,'canHandOver',(c.is_active and y.status='active' and y.ends_on>=current_date),
      'name',c.name,'subjectName',s.name_hy,'gradeNumber',gr.grade_number,
      'isActive',(c.is_active and y.status='active'
        and y.starts_on<=current_date and y.ends_on>=current_date),
      'academicYear',y.label)
      order by c.created_at desc) as classes
    from public.teacher_assignments a
    join public.classes c on c.id=a.class_id and c.school_id=m.school_id
      and c.teacher_id=m.person_id
    join public.academic_years y on y.id=c.academic_year_id and y.school_id=m.school_id
    join public.subjects s on s.id=c.subject_id
    join public.grades gr on gr.id=c.grade_id
    where a.teacher_membership_id=m.id and a.school_id=m.school_id
      and a.status='active' and a.valid_from<=now()
      and (a.valid_to is null or a.valid_to>now())
  ) assigned on true
  order by (m.status='active' and m.valid_from<=now()
    and (m.valid_to is null or m.valid_to>now())) desc,
    (m.status='archived') desc,u.email;
end $function$;

CREATE OR REPLACE FUNCTION private.service_supplementary_resources(p_actor_id uuid, p_auth_session_id uuid, p_aal text, p_action text, p_context jsonb DEFAULT '{}'::jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column

BEGIN
 PERFORM private.ct_native_entry(CASE WHEN $4='contexts' THEN 'student_inbox' ELSE 'written' END,$4,$5,$6);
declare role_name text;ctx jsonb;result jsonb;entries jsonb:='[]';r record;m public.supplementary_resource_versions%rowtype;n public.supplementary_resource_versions%rowtype;
 rel uuid:=(p_context->>'curriculumReleaseId')::uuid;unt uuid:=(p_context->>'unitId')::uuid;teacher boolean;is_student boolean;off integer;reason text;issues jsonb;
begin
 if p_aal not in ('aal1','aal2') or p_aal is null or jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('curriculumReleaseId','unitId','assignmentId','enrollmentId'))
 or p_action not in ('contexts','list','get','create','revise','qa','publish','withdraw','upload_check','attach','open') then raise exception 'resource_request_invalid';end if;
 role_name:=private.supplementary_session(p_actor_id,p_auth_session_id);teacher:=role_name='teacher';is_student:=role_name='student';
 if role_name not in ('teacher','student','admin','content_admin') then raise exception 'resource_forbidden';end if;
 if p_action='contexts' then
  if p_context<>'{}' or p_payload<>'{}' then raise exception 'resource_request_invalid';end if;
  if is_student then return public.service_student_learning_navigation(p_actor_id,p_auth_session_id)||jsonb_build_object('role',role_name);end if;
  for r in select distinct cr.id release_id,ru.unit_id,a.id assignment_id,sp.id programme_id,s.name_hy subject_name,g.label_hy grade_label,
    ru.title_hy_snapshot unit_title,ru.sequence_order_snapshot seq,cl.name class_name,sch.name school_name,y.label year_label
   from public.curriculum_releases cr join public.curriculum_release_units ru on ru.curriculum_release_id=cr.id
   join public.subject_programs sp on sp.id=cr.subject_program_id join public.subjects s on s.id=sp.subject_id join public.grades g on g.id=sp.grade_id
   left join public.teacher_assignments a on teacher and a.subject_program_id=sp.id
   left join public.institutional_memberships im on im.id=a.teacher_membership_id
   left join public.classes cl on cl.id=a.class_id left join public.schools sch on sch.id=a.school_id left join public.academic_years y on y.id=a.academic_year_id
   where cr.status in ('pilot','production') and (not teacher or im.person_id=p_actor_id)
   order by subject_name,grade_label,programme_id,school_name,class_name,year_label,assignment_id,seq,unit_id,release_id
  loop
   ctx:=jsonb_build_object('curriculumReleaseId',r.release_id,'unitId',r.unit_id)||case when teacher then jsonb_build_object('assignmentId',r.assignment_id) else '{}'::jsonb end;
   begin perform private.supplementary_context(p_actor_id,p_auth_session_id,role_name,ctx);
   exception when raise_exception then if sqlerrm not in ('resource_forbidden','written_context_unavailable','written_read_only') then raise;end if;continue;end;
   entries:=entries||jsonb_build_array(ctx||jsonb_build_object('subjectProgramId',r.programme_id,'subjectNameHy',r.subject_name,'gradeLabelHy',r.grade_label,'unitTitleHy',r.unit_title,'className',r.class_name,'schoolName',r.school_name,'academicYearLabel',r.year_label));
  end loop;
  for ctx in select value from jsonb_array_elements(entries) loop
   perform private.supplementary_context(p_actor_id,p_auth_session_id,role_name,ctx);
  end loop;
  perform private.supplementary_session(p_actor_id,p_auth_session_id);
  return jsonb_build_object('role',role_name,'contexts',entries);
 end if;
 ctx:=private.supplementary_context(p_actor_id,p_auth_session_id,role_name,p_context);
 if is_student and p_action not in ('list','get','open') then raise exception 'resource_forbidden';end if;
 if p_action='list' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'offset') then raise exception 'resource_request_invalid';end if;
  off:=coalesce((p_payload->>'offset')::integer,0);if off not between 0 and 100000 then raise exception 'resource_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by created_at desc,id),'[]') into entries from (
   select m.id,m.created_at,private.supplementary_public(m)||case when is_student then '{}'::jsonb else jsonb_build_object('qa',m.qa) end entry
   from public.supplementary_resource_versions m where m.curriculum_release_id=rel and m.unit_id=unt
   and m.subject_program_id=(ctx->>'subjectProgramId')::uuid
   and ((is_student and m.status='published' and (m.provider='platform' or m.assignment_id=(ctx->>'assignmentId')::uuid))
     or (not is_student and ((teacher and m.provider='teacher' and m.assignment_id=(ctx->>'assignmentId')::uuid and (m.created_by=p_actor_id or m.published_at is not null)) or (not teacher and m.provider='platform'))
       and not exists(select 1 from public.supplementary_resource_versions newer where newer.resource_id=m.resource_id and newer.version_no>m.version_no
        -- Another teacher's unpublished version stays private and does not hide the published one.
        and (not teacher or (newer.created_by=p_actor_id or newer.published_at is not null)))))
   order by m.created_at desc,m.id offset off limit 51
  ) q;
  result:=jsonb_build_object('materials',entries,'hasMore',jsonb_array_length(entries)>50);
  if jsonb_array_length(entries)>50 then result:=jsonb_set(result,'{materials}',entries-50);end if;
 elsif p_action='create' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'definition') then raise exception 'resource_request_invalid';end if;
  perform private.supplementary_definition(p_payload->'definition',teacher);
  insert into public.supplementary_resource_versions(version_no,subject_program_id,curriculum_release_id,unit_id,assignment_id,provider,created_by,definition,fingerprint)
   values(1,(ctx->>'subjectProgramId')::uuid,rel,unt,(ctx->>'assignmentId')::uuid,case when teacher then 'teacher' else 'platform' end,p_actor_id,p_payload->'definition','') returning * into m;
  insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal) values(m.id,p_actor_id,'created',p_aal);
  result:=jsonb_build_object('material',private.supplementary_public(m)||jsonb_build_object('definition',m.definition,'qa',m.qa));
 else
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','fingerprint','definition','reason','objectPath','fileBytes','fileSha256')) then raise exception 'resource_request_invalid';end if;
  select * into m from public.supplementary_resource_versions where id=(p_payload->>'id')::uuid and curriculum_release_id=rel and unit_id=unt and subject_program_id=(ctx->>'subjectProgramId')::uuid
   and ((is_student and (provider='platform' or assignment_id=(ctx->>'assignmentId')::uuid)) or
       (not is_student and ((teacher and provider='teacher' and assignment_id=(ctx->>'assignmentId')::uuid and (created_by=p_actor_id or published_at is not null)) or (not teacher and provider='platform'))));
  if not found then raise exception 'resource_unavailable';end if;
  perform pg_advisory_xact_lock(hashtextextended('supplementary:'||m.resource_id::text,0));
  select * into strict m from public.supplementary_resource_versions where id=m.id for update;
  if is_student and m.status<>'published' then raise exception 'resource_unavailable';end if;
  if p_action not in ('get','open') then
   if p_payload->>'fingerprint' is distinct from m.fingerprint or exists(select 1 from public.supplementary_resource_versions where resource_id=m.resource_id and version_no>m.version_no and (not teacher or (created_by=p_actor_id or published_at is not null))) then raise exception 'resource_conflict';end if;
   if p_action in ('publish','withdraw') and not teacher and p_aal<>'aal2' then raise exception 'resource_mfa_required';end if;
  end if;
  reason:=btrim(coalesce(p_payload->>'reason',''));
  if p_action='revise' then
   if length(reason) not between 1 and 2000 then raise exception 'resource_reason_required';end if;
   perform private.supplementary_definition(p_payload->'definition',teacher);
   insert into public.supplementary_resource_versions(resource_id,version_no,subject_program_id,curriculum_release_id,unit_id,assignment_id,provider,created_by,definition,fingerprint)
    values(m.resource_id,(select max(v.version_no)+1 from public.supplementary_resource_versions v where v.resource_id=m.resource_id),m.subject_program_id,rel,unt,m.assignment_id,m.provider,p_actor_id,p_payload->'definition','') returning * into n;
   insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal,detail) values(n.id,p_actor_id,'revised',p_aal,jsonb_build_object('from',m.id,'reason',reason));m:=n;
  elsif p_action in ('upload_check','attach','qa') then
   if m.status<>'draft' then raise exception 'resource_read_only';end if;
   if p_action in ('upload_check','attach') then
    if m.definition->>'format'<>'pdf' or m.object_path is not null then raise exception 'resource_conflict';end if;
    if p_action='attach' then
     if p_payload->>'objectPath' !~ ('^'||m.id::text||'/[0-9a-f-]{36}\.pdf$') or p_payload->>'objectPath' is null
      or (p_payload->>'fileBytes')::integer not between 1 and 5242880 or p_payload->>'fileBytes' is null
      or p_payload->>'fileSha256' !~ '^[a-f0-9]{64}$' or p_payload->>'fileSha256' is null then raise exception 'resource_file_invalid';end if;
     update public.supplementary_resource_versions set object_path=p_payload->>'objectPath',file_bytes=(p_payload->>'fileBytes')::integer,file_sha256=p_payload->>'fileSha256',qa=null where id=m.id returning * into m;
     insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal) values(m.id,p_actor_id,'file_attached',p_aal);
    end if;
   else
    perform private.supplementary_definition(m.definition,teacher);issues:=case when m.definition->>'format'='pdf' and m.object_path is null then '["file_required"]'::jsonb else '[]'::jsonb end;
    update public.supplementary_resource_versions set qa=jsonb_build_object('passed',issues='[]'::jsonb,'issues',issues,'fingerprint',m.fingerprint,'checkedAt',clock_timestamp()) where id=m.id returning * into m;
    insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal,detail) values(m.id,p_actor_id,'qa',p_aal,m.qa);
   end if;
  elsif p_action='publish' and m.status<>'published' then
   if m.status<>'draft' then raise exception 'resource_read_only';end if;
   if m.qa->>'passed' is distinct from 'true' or m.qa->>'fingerprint' is distinct from m.fingerprint then raise exception 'resource_qa_required';end if;
   with old as (update public.supplementary_resource_versions set status='superseded' where resource_id=m.resource_id and status='published' returning id)
    insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal,detail) select id,p_actor_id,'superseded',p_aal,jsonb_build_object('replacement',m.id) from old;
   update public.supplementary_resource_versions set status='published',published_at=clock_timestamp() where id=m.id returning * into m;
   insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal) values(m.id,p_actor_id,'published',p_aal);
  elsif p_action='withdraw' then
   if length(reason) not between 1 and 2000 then raise exception 'resource_reason_required';end if;
   -- Withdraw the logical resource, including its published predecessor while a revision is pending.
   with old as (update public.supplementary_resource_versions set status='withdrawn' where resource_id=m.resource_id and status in ('draft','published') returning id)
    insert into public.supplementary_resource_events(version_id,actor_id,event,actor_aal,detail) select id,p_actor_id,'withdrawn',p_aal,jsonb_build_object('reason',reason) from old;
   select * into m from public.supplementary_resource_versions where id=m.id;
  end if;
  result:=jsonb_build_object('material',private.supplementary_public(m)||case when is_student then '{}'::jsonb else jsonb_build_object('definition',m.definition,'qa',m.qa) end);
  if p_action='get' and not is_student then
   result:=result||jsonb_build_object('history',(select coalesce(jsonb_agg(private.supplementary_public(v) order by v.version_no desc),'[]') from public.supplementary_resource_versions v where v.resource_id=m.resource_id and (not teacher or (v.created_by=p_actor_id or v.published_at is not null))),
    'events',(select coalesce(jsonb_agg(jsonb_build_object('event',ev.event,'version',v.version_no,'at',ev.created_at,'detail',ev.detail) order by ev.created_at desc),'[]') from public.supplementary_resource_events ev join public.supplementary_resource_versions v on v.id=ev.version_id where v.resource_id=m.resource_id and (not teacher or (v.created_by=p_actor_id or v.published_at is not null))));
  end if;
  if p_action='open' then
   if m.definition->>'format'='pdf' and m.object_path is null then raise exception 'resource_unavailable';end if;
   result:=result||jsonb_build_object('delivery',jsonb_build_object('path',m.object_path,'sha256',m.file_sha256,'bytes',m.file_bytes,'url',m.definition->>'url'));
  end if;
 end if;
 perform private.supplementary_context(p_actor_id,p_auth_session_id,role_name,p_context);
 perform private.supplementary_session(p_actor_id,p_auth_session_id);
 return result;
end;
END;
$function$;

CREATE OR REPLACE FUNCTION private.service_resource_assignments(p_actor_id uuid, p_auth_session_id uuid, p_action text, p_context jsonb DEFAULT '{}'::jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column

BEGIN
 PERFORM private.ct_native_entry(CASE WHEN $3='inbox' THEN 'student_inbox'
   WHEN $3 IN ('get','open') AND $4->>'enrollmentId' IS NOT NULL THEN 'resource_read' ELSE 'written' END,$3,$4,$5);
declare role_name text;ctx jsonb;roster jsonb;stamp text;entries jsonb:='[]';result jsonb;entry jsonb;r record;
 a public.resource_assignments%rowtype;m public.supplementary_resource_versions%rowtype;e public.institutional_class_enrollments%rowtype;
 rel uuid;unt uuid;ta uuid;enr uuid;off integer;state_filter text;search_text text;rows_n integer;selected_ids uuid[];request_hash text;reason text;material_id uuid;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('assignmentId','enrollmentId','curriculumReleaseId','unitId'))
 or p_action not in ('catalog','preview','assign','list','inbox','get','cancel','open') then raise exception 'assignment_request_invalid';end if;
 role_name:=private.supplementary_session(p_actor_id,p_auth_session_id);
 if role_name not in ('teacher','student') then raise exception 'assignment_forbidden';end if;
 off:=coalesce((p_payload->>'offset')::integer,0);state_filter:=coalesce(p_payload->>'state','current');
 if off not between 0 and 100000 or state_filter not in ('current','history') then raise exception 'assignment_request_invalid';end if;
 if p_action='inbox' then
  if role_name<>'student' or p_context<>'{}' or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('offset','state')) then raise exception 'assignment_forbidden';end if;
  rows_n:=0;
  for r in select a.id,rp.enrollment_id from public.resource_assignment_recipients rp join public.resource_assignments a on a.id=rp.assignment_id
   join public.institutional_class_enrollments ie on ie.id=rp.enrollment_id and ie.student_id=p_actor_id
   where rp.student_id=p_actor_id and (case when state_filter='current' then a.status='assigned' else a.status='canceled' end)
   order by a.created_at desc,a.id,rp.enrollment_id offset off limit 51
  loop
   rows_n:=rows_n+1;if rows_n=51 then exit;end if;
   select * into strict a from public.resource_assignments where id=r.id;
   begin
    e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,r.enrollment_id,a.curriculum_release_id,a.unit_id);
   exception when raise_exception then if sqlerrm<>'learning_context_unavailable' then raise;end if;continue;end;
   if e.teacher_assignment_id<>a.teacher_assignment_id or e.school_id<>a.school_id or e.academic_year_id<>a.academic_year_id or e.class_id<>a.class_id or e.subject_program_id<>a.subject_program_id then continue;end if;
   select * into strict m from public.supplementary_resource_versions where id=a.material_version_id;
   entry:=private.resource_assignment_public(a,m);
   entry:=entry-'recipientCount'||jsonb_build_object('context',jsonb_build_object('enrollmentId',r.enrollment_id,'curriculumReleaseId',a.curriculum_release_id,'unitId',a.unit_id));
   entries:=entries||jsonb_build_array(entry);
  end loop;
  -- Recheck clocks/session/context after the bounded list, not only its first row.
  for entry in select value from jsonb_array_elements(entries) loop
   perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,(entry->'context'->>'enrollmentId')::uuid,(entry->'context'->>'curriculumReleaseId')::uuid,(entry->'context'->>'unitId')::uuid);
  end loop;
  perform private.supplementary_session(p_actor_id,p_auth_session_id);
  return jsonb_build_object('assignments',entries,'hasMore',rows_n>50,'nextOffset',off+50);
 end if;
 rel:=(p_context->>'curriculumReleaseId')::uuid;unt:=(p_context->>'unitId')::uuid;ta:=(p_context->>'assignmentId')::uuid;enr:=(p_context->>'enrollmentId')::uuid;
 if rel is null or unt is null then raise exception 'assignment_request_invalid';end if;
 if role_name='teacher' then
  if ta is null or enr is not null then raise exception 'assignment_forbidden';end if;
  ctx:=private.lock_written_teacher_context(p_actor_id,p_auth_session_id,ta,rel,unt,p_action in ('preview','assign','cancel'));
 else
  if enr is null or ta is not null or p_action not in ('get','open') then raise exception 'assignment_forbidden';end if;
  e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,enr,rel,unt);ta:=e.teacher_assignment_id;
  ctx:=jsonb_build_object('schoolId',e.school_id,'academicYearId',e.academic_year_id,'classId',e.class_id,'subjectProgramId',e.subject_program_id,'readOnly',false);
 end if;
 if p_action='catalog' then
  if role_name<>'teacher' or exists(select 1 from jsonb_object_keys(p_payload) k where k<>'offset') then raise exception 'assignment_request_invalid';end if;
  rows_n:=0;
  for m in select * from public.supplementary_resource_versions where provider='platform' and status='published'
   and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt
   and qa->>'passed'='true' and qa->>'fingerprint'=fingerprint order by published_at desc,id offset off limit 51
  loop
   rows_n:=rows_n+1;if rows_n>50 then exit;end if;entries:=entries||jsonb_build_array(private.supplementary_public(m));
  end loop;
  result:=jsonb_build_object('materials',entries,'hasMore',rows_n>50,'nextOffset',off+50);
 elsif p_action in ('preview','assign') then
  if role_name<>'teacher' then raise exception 'assignment_forbidden';end if;
  if p_action='assign' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('materialId','fingerprint','requestId','rosterFingerprint','mode','enrollmentIds','instructions'))
    or p_payload->>'mode' not in ('class','selected') or p_payload->>'mode' is null
    or jsonb_typeof(coalesce(p_payload->'enrollmentIds','[]'))<>'array' or jsonb_array_length(coalesce(p_payload->'enrollmentIds','[]'))>500
    or (p_payload ? 'instructions' and jsonb_typeof(p_payload->'instructions')<>'string')
    or length(coalesce(p_payload->>'instructions',''))>2000 or p_payload->>'requestId' is null then raise exception 'assignment_request_invalid';end if;
   select coalesce(array_agg(v::uuid order by v::uuid),array[]::uuid[]) into selected_ids from jsonb_array_elements_text(coalesce(p_payload->'enrollmentIds','[]')) v;
   if cardinality(selected_ids)<>(select count(distinct v) from unnest(selected_ids) v) or
    (p_payload->>'mode'='selected' and cardinality(selected_ids)=0) or (p_payload->>'mode'='class' and cardinality(selected_ids)>0) then raise exception 'assignment_recipients_invalid';end if;
   request_hash:=encode(sha256(convert_to(jsonb_build_array(p_context,p_payload-'enrollmentIds',to_jsonb(selected_ids))::text,'UTF8')),'hex');
   perform pg_advisory_xact_lock(hashtextextended('resource-assignment-request:'||p_actor_id::text||':'||(p_payload->>'requestId')::uuid::text,0));
   select * into a from public.resource_assignments where created_by=p_actor_id and request_id=(p_payload->>'requestId')::uuid;
   if found then
    if a.request_hash<>request_hash then raise exception 'assignment_conflict';end if;
    select * into strict m from public.supplementary_resource_versions where id=a.material_version_id;
    result:=jsonb_build_object('assignment',private.resource_assignment_public(a,m),'replayed',true);
   end if;
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('materialId','offset','search')) then raise exception 'assignment_request_invalid';end if;
  end if;
  if result is null then
   select * into m from public.supplementary_resource_versions where id=(p_payload->>'materialId')::uuid and curriculum_release_id=rel and unit_id=unt
    and subject_program_id=(ctx->>'subjectProgramId')::uuid and (provider='platform' or assignment_id=ta);
   if not found then raise exception 'assignment_unavailable';end if;
   perform pg_advisory_xact_lock(hashtextextended('supplementary:'||m.resource_id::text,0));
   select * into strict m from public.supplementary_resource_versions where id=m.id for share;
   if m.status<>'published' or m.qa->>'passed' is distinct from 'true' or m.qa->>'fingerprint' is distinct from m.fingerprint then raise exception 'assignment_unavailable';end if;
   roster:=private.resource_assignment_roster(ta,ctx);
   stamp:=encode(sha256(convert_to(roster::text,'UTF8')),'hex');
   if p_action='preview' then
    search_text:=btrim(coalesce(p_payload->>'search',''));if length(search_text)>120 then raise exception 'assignment_request_invalid';end if;
    select count(*) into rows_n from jsonb_array_elements(roster) v where position(lower(search_text) in lower(v->>'studentName'))>0;
    select coalesce(jsonb_agg(v order by v->>'enrollmentId'),'[]') into entries from
     (select v from jsonb_array_elements(roster) v where position(lower(search_text) in lower(v->>'studentName'))>0 order by v->>'enrollmentId' offset off limit 50) q;
    result:=jsonb_build_object('material',private.supplementary_public(m),'roster',entries,'rosterFingerprint',stamp,'total',jsonb_array_length(roster),'matched',rows_n,'hasMore',rows_n>off+50,'nextOffset',off+50);
   else
    if p_payload->>'fingerprint' is distinct from m.fingerprint or p_payload->>'rosterFingerprint' is distinct from stamp then raise exception 'assignment_preview_stale';end if;
    if p_payload->>'mode'='class' then select coalesce(array_agg((v->>'enrollmentId')::uuid order by v->>'enrollmentId'),array[]::uuid[]) into selected_ids from jsonb_array_elements(roster) v;end if;
    if cardinality(selected_ids)=0 or exists(select 1 from unnest(selected_ids) id where not exists(select 1 from jsonb_array_elements(roster) v where (v->>'enrollmentId')::uuid=id)) then raise exception 'assignment_recipients_invalid';end if;
    insert into public.resource_assignments(material_version_id,teacher_assignment_id,school_id,academic_year_id,class_id,subject_program_id,curriculum_release_id,unit_id,created_by,request_id,request_hash,recipient_mode,recipient_count,instructions)
     values(m.id,ta,(ctx->>'schoolId')::uuid,(ctx->>'academicYearId')::uuid,(ctx->>'classId')::uuid,(ctx->>'subjectProgramId')::uuid,rel,unt,p_actor_id,(p_payload->>'requestId')::uuid,request_hash,p_payload->>'mode',cardinality(selected_ids),btrim(coalesce(p_payload->>'instructions',''))) returning * into a;
    insert into public.resource_assignment_recipients(assignment_id,enrollment_id,student_id)
     select a.id,(v->>'enrollmentId')::uuid,(v->>'studentId')::uuid from jsonb_array_elements(roster) v where (v->>'enrollmentId')::uuid=any(selected_ids);
    insert into public.resource_assignment_events(assignment_id,actor_id,event,detail)
     values(a.id,p_actor_id,'assigned',jsonb_build_object('mode',a.recipient_mode,'recipientCount',a.recipient_count,'materialVersionId',m.id,'fingerprint',m.fingerprint));
    if stamp<>encode(sha256(convert_to(private.resource_assignment_roster(ta,ctx)::text,'UTF8')),'hex') then raise exception 'assignment_preview_stale';end if;
    result:=jsonb_build_object('assignment',private.resource_assignment_public(a,m),'replayed',false);
   end if;
  end if;
 elsif p_action='list' then
  if role_name<>'teacher' or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('offset','state')) then raise exception 'assignment_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by created_at desc,id),'[]') into entries from (
   select a.created_at,a.id,private.resource_assignment_public(a,m) entry from public.resource_assignments a
   join public.supplementary_resource_versions m on m.id=a.material_version_id
   where a.teacher_assignment_id=ta and a.curriculum_release_id=rel and a.unit_id=unt
   and (case when state_filter='current' then a.status='assigned' else a.status='canceled' end)
   order by a.created_at desc,a.id offset off limit 51) q;
  result:=jsonb_build_object('assignments',case when jsonb_array_length(entries)>50 then entries-50 else entries end,'hasMore',jsonb_array_length(entries)>50,'nextOffset',off+50,'readOnly',ctx->'readOnly');
 else
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','revision','reason')) or p_payload->>'id' is null then raise exception 'assignment_request_invalid';end if;
  select * into a from public.resource_assignments where id=(p_payload->>'id')::uuid and teacher_assignment_id=ta and curriculum_release_id=rel and unit_id=unt
   and school_id=(ctx->>'schoolId')::uuid and class_id=(ctx->>'classId')::uuid
   and (role_name='teacher' or exists(select 1 from public.resource_assignment_recipients rp where rp.assignment_id=resource_assignments.id and rp.enrollment_id=enr and rp.student_id=p_actor_id));
  if not found then raise exception 'assignment_unavailable';end if;
  select * into strict m from public.supplementary_resource_versions where id=a.material_version_id;
  -- Same order as resource publication and withdrawal; re-read state after lock waits.
  perform pg_advisory_xact_lock(hashtextextended('supplementary:'||m.resource_id::text,0));
  select * into strict m from public.supplementary_resource_versions where id=m.id for share;
  select * into strict a from public.resource_assignments where id=a.id for update;
  if p_action='cancel' then
   if role_name<>'teacher' then raise exception 'assignment_forbidden';end if;
   reason:=btrim(coalesce(p_payload->>'reason',''));
   if length(reason) not between 1 and 1000 then raise exception 'assignment_reason_required';end if;
   if (p_payload->>'revision')::integer is null then raise exception 'assignment_request_invalid';end if;
   if a.status='canceled' then
    if a.cancel_reason<>reason or (p_payload->>'revision')::integer not in (a.revision,a.revision-1) then raise exception 'assignment_conflict';end if;
   else
    if (p_payload->>'revision')::integer is distinct from a.revision then raise exception 'assignment_conflict';end if;
    update public.resource_assignments set status='canceled',revision=revision+1,canceled_at=clock_timestamp(),cancel_reason=reason where id=a.id returning * into a;
    insert into public.resource_assignment_events(assignment_id,actor_id,event,detail) values(a.id,p_actor_id,'canceled',jsonb_build_object('reason',reason));
   end if;
  end if;
  entry:=private.resource_assignment_public(a,m);
  if role_name='student' then entry:=entry-'recipientCount'||jsonb_build_object('context',p_context);end if;
  result:=jsonb_build_object('assignment',entry,'readOnly',ctx->'readOnly');
  if p_action in ('get','cancel') and role_name='teacher' then
   result:=result||jsonb_build_object('recipients',(select coalesce(jsonb_agg(jsonb_build_object('enrollmentId',rp.enrollment_id,'studentName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')) order by rp.enrollment_id),'[]')
    from public.resource_assignment_recipients rp join public.profiles p on p.id=rp.student_id where rp.assignment_id=a.id),
    'events',(select coalesce(jsonb_agg(jsonb_build_object('event',event,'at',created_at,'detail',detail) order by created_at,id),'[]') from public.resource_assignment_events where assignment_id=a.id));
  end if;
  if p_action='open' then
   if not coalesce(private.resource_assignment_available(a,m),false) or (m.definition->>'format'='pdf' and m.object_path is null) then raise exception 'assignment_unavailable';end if;
   result:=result||jsonb_build_object('delivery',jsonb_build_object('path',m.object_path,'sha256',m.file_sha256,'bytes',m.file_bytes,'url',m.definition->>'url'));
  end if;
 end if;
 if role_name='teacher' then
  perform private.lock_written_teacher_context(p_actor_id,p_auth_session_id,ta,rel,unt,p_action in ('preview','assign','cancel'));
 else perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,enr,rel,unt);end if;
 perform private.supplementary_session(p_actor_id,p_auth_session_id);
 return result;
end;
END;
$function$;

CREATE OR REPLACE FUNCTION private.service_writing_assignments(p_actor_id uuid, p_auth_session_id uuid, p_action text, p_context jsonb DEFAULT '{}'::jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column

BEGIN
 PERFORM private.ct_native_entry(CASE WHEN $3='inbox' THEN 'student_inbox'
   WHEN $3 IN ('get','open') AND $4->>'enrollmentId' IS NOT NULL THEN 'writing_read' ELSE 'written' END,$3,$4,$5);
declare role_name text;ctx jsonb;roster jsonb;stamp text;entries jsonb:='[]';result jsonb;entry jsonb;r record;
 a public.writing_assignments%rowtype;m public.written_task_versions%rowtype;e public.institutional_class_enrollments%rowtype;
 rel uuid;unt uuid;ta uuid;enr uuid;off integer;state_filter text;search_text text;rows_n integer;selected_ids uuid[];request_hash text;reason text;task_id uuid;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object'
 or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('assignmentId','enrollmentId','curriculumReleaseId','unitId'))
 or p_action not in ('catalog','preview','assign','list','inbox','get','cancel','open') then raise exception 'assignment_request_invalid';end if;
 role_name:=private.supplementary_session(p_actor_id,p_auth_session_id);
 if role_name not in ('teacher','student') then raise exception 'assignment_forbidden';end if;
 off:=coalesce((p_payload->>'offset')::integer,0);state_filter:=coalesce(p_payload->>'state','current');
 if off not between 0 and 100000 or state_filter not in ('current','history') then raise exception 'assignment_request_invalid';end if;
 if p_action='inbox' then
  if role_name<>'student' or p_context<>'{}' or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('offset','state')) then raise exception 'assignment_forbidden';end if;
  rows_n:=0;
  for r in select a.id,rp.enrollment_id from public.writing_assignment_recipients rp join public.writing_assignments a on a.id=rp.assignment_id
   join public.institutional_class_enrollments ie on ie.id=rp.enrollment_id and ie.student_id=p_actor_id
   where rp.student_id=p_actor_id and (case when state_filter='current' then a.status='assigned' else a.status='canceled' end)
   order by a.created_at desc,a.id,rp.enrollment_id offset off limit 51
  loop
   rows_n:=rows_n+1;if rows_n=51 then exit;end if;
   select * into strict a from public.writing_assignments where id=r.id;
   begin
    e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,r.enrollment_id,a.curriculum_release_id,a.unit_id);
   exception when raise_exception then if sqlerrm<>'learning_context_unavailable' then raise;end if;continue;end;
   if e.teacher_assignment_id<>a.teacher_assignment_id or e.school_id<>a.school_id or e.academic_year_id<>a.academic_year_id or e.class_id<>a.class_id or e.subject_program_id<>a.subject_program_id then continue;end if;
   select * into strict m from public.written_task_versions where id=a.task_version_id;
   entry:=private.writing_assignment_public(a,m);
   entry:=entry-'recipientCount'||jsonb_build_object('context',jsonb_build_object('enrollmentId',r.enrollment_id,'curriculumReleaseId',a.curriculum_release_id,'unitId',a.unit_id),'workState',coalesce((select w.state from public.written_work w where w.task_version_id=a.task_version_id and w.student_id=p_actor_id and w.class_id=a.class_id and w.school_id=a.school_id and w.academic_year_id=a.academic_year_id),'not_started'));
   entries:=entries||jsonb_build_array(entry);
  end loop;
  -- Recheck clocks/session/context after the bounded list, not only its first row.
  for entry in select value from jsonb_array_elements(entries) loop
   perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,(entry->'context'->>'enrollmentId')::uuid,(entry->'context'->>'curriculumReleaseId')::uuid,(entry->'context'->>'unitId')::uuid);
  end loop;
  perform private.supplementary_session(p_actor_id,p_auth_session_id);
  return jsonb_build_object('version','writing-assignments-v1','assignments',entries,'hasMore',rows_n>50,'nextOffset',off+50);
 end if;
 rel:=(p_context->>'curriculumReleaseId')::uuid;unt:=(p_context->>'unitId')::uuid;ta:=(p_context->>'assignmentId')::uuid;enr:=(p_context->>'enrollmentId')::uuid;
 if rel is null or unt is null then raise exception 'assignment_request_invalid';end if;
 if role_name='teacher' then
  if ta is null or enr is not null then raise exception 'assignment_forbidden';end if;
  ctx:=private.lock_written_teacher_context(p_actor_id,p_auth_session_id,ta,rel,unt,p_action in ('preview','assign','cancel'));
 else
  if enr is null or ta is not null or p_action not in ('get','open') then raise exception 'assignment_forbidden';end if;
  e:=private.lock_student_learning_context(p_actor_id,p_auth_session_id,enr,rel,unt);ta:=e.teacher_assignment_id;
  ctx:=jsonb_build_object('schoolId',e.school_id,'academicYearId',e.academic_year_id,'classId',e.class_id,'subjectProgramId',e.subject_program_id,'readOnly',false);
 end if;
 if p_action='catalog' then
  if role_name<>'teacher' or exists(select 1 from jsonb_object_keys(p_payload) k where k<>'offset') then raise exception 'assignment_request_invalid';end if;
  rows_n:=0;
  for m in select * from public.written_task_versions where status='approved'
   and subject_program_id=(ctx->>'subjectProgramId')::uuid and curriculum_release_id=rel and unit_id=unt
   order by task_key,version_no,id offset off limit 51
  loop
   rows_n:=rows_n+1;if rows_n>50 then exit;end if;entries:=entries||jsonb_build_array(private.writing_task_public(m));
  end loop;
  result:=jsonb_build_object('tasks',entries,'hasMore',rows_n>50,'nextOffset',off+50,'readOnly',ctx->'readOnly');
 elsif p_action in ('preview','assign') then
  if role_name<>'teacher' then raise exception 'assignment_forbidden';end if;
  if p_action='assign' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('taskId','fingerprint','requestId','rosterFingerprint','mode','enrollmentIds','instructions'))
    or p_payload->>'mode' not in ('class','selected') or p_payload->>'mode' is null
    or jsonb_typeof(coalesce(p_payload->'enrollmentIds','[]'))<>'array' or jsonb_array_length(coalesce(p_payload->'enrollmentIds','[]'))>500
    or (p_payload ? 'instructions' and jsonb_typeof(p_payload->'instructions')<>'string')
    or length(coalesce(p_payload->>'instructions',''))>2000 or p_payload->>'requestId' is null then raise exception 'assignment_request_invalid';end if;
   select coalesce(array_agg(v::uuid order by v::uuid),array[]::uuid[]) into selected_ids from jsonb_array_elements_text(coalesce(p_payload->'enrollmentIds','[]')) v;
   if cardinality(selected_ids)<>(select count(distinct v) from unnest(selected_ids) v) or
    (p_payload->>'mode'='selected' and cardinality(selected_ids)=0) or (p_payload->>'mode'='class' and cardinality(selected_ids)>0) then raise exception 'assignment_recipients_invalid';end if;
   request_hash:=encode(sha256(convert_to(jsonb_build_array(p_context,p_payload-'enrollmentIds',to_jsonb(selected_ids))::text,'UTF8')),'hex');
   perform pg_advisory_xact_lock(hashtextextended('resource-assignment-request:'||p_actor_id::text||':'||(p_payload->>'requestId')::uuid::text,0));
   select * into a from public.writing_assignments where created_by=p_actor_id and request_id=(p_payload->>'requestId')::uuid;
   if found then
    if a.request_hash<>request_hash then raise exception 'assignment_conflict';end if;
    select * into strict m from public.written_task_versions where id=a.task_version_id;
    result:=jsonb_build_object('assignment',private.writing_assignment_public(a,m),'replayed',true);
   end if;
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('taskId','offset','search')) then raise exception 'assignment_request_invalid';end if;
  end if;
  if result is null then
   select * into m from public.written_task_versions where id=(p_payload->>'taskId')::uuid and curriculum_release_id=rel and unit_id=unt
    and subject_program_id=(ctx->>'subjectProgramId')::uuid;
   if not found then raise exception 'assignment_unavailable';end if;
   perform pg_advisory_xact_lock(hashtextextended('writing-task-delivery:'||m.id::text,0));
   select * into strict m from public.written_task_versions where id=m.id for share;
   if m.status<>'approved' then raise exception 'assignment_unavailable';end if;
   roster:=private.resource_assignment_roster(ta,ctx);
   stamp:=encode(sha256(convert_to(roster::text,'UTF8')),'hex');
   if p_action='preview' then
    search_text:=btrim(coalesce(p_payload->>'search',''));if length(search_text)>120 then raise exception 'assignment_request_invalid';end if;
    select count(*) into rows_n from jsonb_array_elements(roster) v where position(lower(search_text) in lower(v->>'studentName'))>0;
    select coalesce(jsonb_agg(v order by v->>'enrollmentId'),'[]') into entries from
     (select v from jsonb_array_elements(roster) v where position(lower(search_text) in lower(v->>'studentName'))>0 order by v->>'enrollmentId' offset off limit 50) q;
    result:=jsonb_build_object('task',private.writing_task_public(m)||jsonb_build_object('definition',m.definition),'roster',entries,'rosterFingerprint',stamp,'total',jsonb_array_length(roster),'matched',rows_n,'hasMore',rows_n>off+50,'nextOffset',off+50,'alreadyAssigned',(select coalesce(jsonb_agg(rp.enrollment_id order by rp.enrollment_id),'[]') from public.writing_assignment_recipients rp join public.writing_assignments old on old.id=rp.assignment_id where old.teacher_assignment_id=ta and old.task_version_id=m.id and old.status='assigned' and exists(select 1 from jsonb_array_elements(roster) member where (member->>'enrollmentId')::uuid=rp.enrollment_id)));
   else
    if p_payload->>'fingerprint' is distinct from private.writing_task_fingerprint(m) or p_payload->>'rosterFingerprint' is distinct from stamp then raise exception 'assignment_preview_stale';end if;
    if p_payload->>'mode'='class' then select coalesce(array_agg((v->>'enrollmentId')::uuid order by v->>'enrollmentId'),array[]::uuid[]) into selected_ids from jsonb_array_elements(roster) v;end if;
    if cardinality(selected_ids)=0 or exists(select 1 from unnest(selected_ids) id where not exists(select 1 from jsonb_array_elements(roster) v where (v->>'enrollmentId')::uuid=id)) then raise exception 'assignment_recipients_invalid';end if;
    if exists(select 1 from public.writing_assignment_recipients rp join public.writing_assignments old on old.id=rp.assignment_id
      where old.teacher_assignment_id=ta and old.task_version_id=m.id and old.status='assigned' and rp.enrollment_id=any(selected_ids))
     then raise exception 'assignment_already_assigned';end if;
    insert into public.writing_assignments(task_version_id,teacher_assignment_id,school_id,academic_year_id,class_id,subject_program_id,curriculum_release_id,unit_id,created_by,request_id,request_hash,recipient_mode,recipient_count,instructions)
     values(m.id,ta,(ctx->>'schoolId')::uuid,(ctx->>'academicYearId')::uuid,(ctx->>'classId')::uuid,(ctx->>'subjectProgramId')::uuid,rel,unt,p_actor_id,(p_payload->>'requestId')::uuid,request_hash,p_payload->>'mode',cardinality(selected_ids),btrim(coalesce(p_payload->>'instructions',''))) returning * into a;
    insert into public.writing_assignment_recipients(assignment_id,enrollment_id,student_id)
     select a.id,(v->>'enrollmentId')::uuid,(v->>'studentId')::uuid from jsonb_array_elements(roster) v where (v->>'enrollmentId')::uuid=any(selected_ids);
    insert into public.writing_assignment_events(assignment_id,actor_id,event,detail)
     values(a.id,p_actor_id,'assigned',jsonb_build_object('mode',a.recipient_mode,'recipientCount',a.recipient_count,'taskVersionId',m.id,'fingerprint',private.writing_task_fingerprint(m)));
    if stamp<>encode(sha256(convert_to(private.resource_assignment_roster(ta,ctx)::text,'UTF8')),'hex') then raise exception 'assignment_preview_stale';end if;
    result:=jsonb_build_object('assignment',private.writing_assignment_public(a,m),'replayed',false);
   end if;
  end if;
 elsif p_action='list' then
  if role_name<>'teacher' or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('offset','state')) then raise exception 'assignment_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by created_at desc,id),'[]') into entries from (
   select a.created_at,a.id,private.writing_assignment_public(a,m) entry from public.writing_assignments a
   join public.written_task_versions m on m.id=a.task_version_id
   where a.teacher_assignment_id=ta and a.curriculum_release_id=rel and a.unit_id=unt
   and (case when state_filter='current' then a.status='assigned' else a.status='canceled' end)
   order by a.created_at desc,a.id offset off limit 51) q;
  result:=jsonb_build_object('assignments',case when jsonb_array_length(entries)>50 then entries-50 else entries end,'hasMore',jsonb_array_length(entries)>50,'nextOffset',off+50,'readOnly',ctx->'readOnly');
 else
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','revision','reason')) or p_payload->>'id' is null then raise exception 'assignment_request_invalid';end if;
  select * into a from public.writing_assignments where id=(p_payload->>'id')::uuid and teacher_assignment_id=ta and curriculum_release_id=rel and unit_id=unt
   and school_id=(ctx->>'schoolId')::uuid and class_id=(ctx->>'classId')::uuid
   and (role_name='teacher' or exists(select 1 from public.writing_assignment_recipients rp where rp.assignment_id=writing_assignments.id and rp.enrollment_id=enr and rp.student_id=p_actor_id));
  if not found then raise exception 'assignment_unavailable';end if;
  select * into strict m from public.written_task_versions where id=a.task_version_id;
  -- Serialize delivery/cancellation for a pinned task; re-read after lock waits.
  perform pg_advisory_xact_lock(hashtextextended('writing-task-delivery:'||m.id::text,0));
  select * into strict m from public.written_task_versions where id=m.id for share;
  select * into strict a from public.writing_assignments where id=a.id for update;
  if p_action='cancel' then
   if role_name<>'teacher' then raise exception 'assignment_forbidden';end if;
   reason:=btrim(coalesce(p_payload->>'reason',''));
   if length(reason) not between 1 and 1000 then raise exception 'assignment_reason_required';end if;
   if (p_payload->>'revision')::integer is null then raise exception 'assignment_request_invalid';end if;
   if a.status='canceled' then
    if a.cancel_reason<>reason or (p_payload->>'revision')::integer not in (a.revision,a.revision-1) then raise exception 'assignment_conflict';end if;
   else
    if (p_payload->>'revision')::integer is distinct from a.revision then raise exception 'assignment_conflict';end if;
    update public.writing_assignments set status='canceled',revision=revision+1,canceled_at=clock_timestamp(),cancel_reason=reason where id=a.id returning * into a;
    insert into public.writing_assignment_events(assignment_id,actor_id,event,detail) values(a.id,p_actor_id,'canceled',jsonb_build_object('reason',reason));
   end if;
  end if;
  entry:=private.writing_assignment_public(a,m);
  if role_name='student' then entry:=entry-'recipientCount'||jsonb_build_object('context',p_context);end if;
  result:=jsonb_build_object('assignment',entry,'readOnly',ctx->'readOnly');
  if p_action in ('get','cancel') and role_name='teacher' then
   result:=result||jsonb_build_object('recipients',(select coalesce(jsonb_agg(jsonb_build_object('enrollmentId',rp.enrollment_id,'studentName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ')) order by rp.enrollment_id),'[]')
    from public.writing_assignment_recipients rp join public.profiles p on p.id=rp.student_id where rp.assignment_id=a.id),
    'events',(select coalesce(jsonb_agg(jsonb_build_object('event',event,'at',created_at,'detail',detail) order by created_at,id),'[]') from public.writing_assignment_events where assignment_id=a.id));
  end if;
  if p_action='open' and not coalesce(private.writing_assignment_available(a,m),false) then raise exception 'assignment_unavailable';end if;
 end if;
 if role_name='teacher' then
  perform private.lock_written_teacher_context(p_actor_id,p_auth_session_id,ta,rel,unt,p_action in ('preview','assign','cancel'));
 else perform private.lock_student_learning_context(p_actor_id,p_auth_session_id,enr,rel,unt);end if;
 perform private.supplementary_session(p_actor_id,p_auth_session_id);
 return jsonb_build_object('version','writing-assignments-v1')||result;
end;
END;
$function$;

CREATE OR REPLACE FUNCTION private.service_teacher_task_delivery(p_actor uuid, p_auth uuid, p_action text, p_context jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column

BEGIN
 PERFORM private.ct_native_entry('written',$3,$4,$5);
 -- One teacher's authoring steps lock drafts and files in different orders.
 PERFORM pg_advisory_xact_lock(hashtextextended('teacher-task-author:'||$1::text,0));
declare ctx jsonb; d public.teacher_task_drafts%rowtype; a public.teacher_task_deliveries%rowtype; v public.teacher_task_versions%rowtype;
 roster jsonb; stamp text; selected_ids uuid[]; request_hash text; result jsonb; entries jsonb; off integer; needle text; n integer;
 ta uuid:=(p_context->>'assignmentId')::uuid; rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object' or ta is null or rel is null or unt is null
 or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('assignmentId','curriculumReleaseId','unitId')) or p_action not in ('preview','assign','get','list') then raise exception 'assignment_request_invalid';end if;
 ctx:=private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,p_action in ('preview','assign'));
 if p_action='assign' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','expectedRevision','definition','requestId','rosterFingerprint','mode','enrollmentIds'))
  or p_payload->>'requestId' is null or p_payload->>'mode' is null or p_payload->>'mode' not in ('class','selected') or jsonb_typeof(p_payload->'definition') is distinct from 'object'
  or jsonb_typeof(p_payload->'enrollmentIds') is distinct from 'array' or jsonb_array_length(p_payload->'enrollmentIds')>500
  then raise exception 'assignment_request_invalid';end if;
  select coalesce(array_agg(x::uuid order by x::uuid),array[]::uuid[]) into selected_ids from jsonb_array_elements_text(p_payload->'enrollmentIds') x;
  if cardinality(selected_ids)<>(select count(distinct x) from unnest(selected_ids) x) or (p_payload->>'mode'='class' and cardinality(selected_ids)>0) or (p_payload->>'mode'='selected' and cardinality(selected_ids)=0) then raise exception 'assignment_recipients_invalid';end if;
  request_hash:=encode(sha256(convert_to(jsonb_build_array(p_context,p_payload-'enrollmentIds',to_jsonb(selected_ids))::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended('teacher-task-send:'||p_actor::text||':'||(p_payload->>'requestId')::uuid::text,0));
  select * into a from public.teacher_task_deliveries where created_by=p_actor and request_id=(p_payload->>'requestId')::uuid;
  if found then
   if a.request_hash<>request_hash then raise exception 'assignment_conflict';end if;
   result:=jsonb_build_object('delivery',private.teacher_task_delivery_public(a),'replayed',true);
  end if;
 end if;
 if p_action in ('preview','assign') and result is null then
  select * into d from public.teacher_task_drafts where id=(p_payload->>'id')::uuid and created_by=p_actor and teacher_assignment_id=ta and curriculum_release_id=rel and unit_id=unt for update;
  if not found then raise exception 'task_draft_unavailable';end if;
  roster:=private.resource_assignment_roster(ta,ctx);stamp:=encode(sha256(convert_to(roster::text,'UTF8')),'hex');
  if p_action='preview' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','offset','search')) then raise exception 'assignment_request_invalid';end if;
   off:=coalesce((p_payload->>'offset')::integer,0);needle:=btrim(coalesce(p_payload->>'search',''));
   if off not between 0 and 100000 or length(needle)>120 then raise exception 'assignment_request_invalid';end if;
   select count(*) into n from jsonb_array_elements(roster) x where position(lower(needle) in lower(x->>'studentName'))>0;
   select coalesce(jsonb_agg(x order by x->>'enrollmentId'),'[]') into entries from (select x from jsonb_array_elements(roster) x where position(lower(needle) in lower(x->>'studentName'))>0 order by x->>'enrollmentId' offset off limit 50) q;
   result:=jsonb_build_object('draft',jsonb_build_object('id',d.id,'revision',d.revision,'definition',d.definition),'roster',entries,'total',jsonb_array_length(roster),'hasMore',n>off+50,'nextOffset',off+50,'rosterFingerprint',stamp,'alreadyAssigned',(select coalesce(jsonb_agg(rp.enrollment_id order by rp.enrollment_id),'[]') from public.teacher_task_delivery_recipients rp join public.teacher_task_deliveries old on old.id=rp.delivery_id join public.teacher_task_versions frozen on frozen.id=old.task_version_id where frozen.draft_id=d.id and frozen.draft_revision=d.revision and exists(select 1 from jsonb_array_elements(roster) member where (member->>'enrollmentId')::uuid=rp.enrollment_id)));
  else
   if (p_payload->>'expectedRevision')::integer is distinct from d.revision or p_payload->'definition' is distinct from d.definition or p_payload->>'rosterFingerprint' is distinct from stamp then raise exception 'assignment_preview_stale';end if;
   if p_payload->>'mode'='class' then select coalesce(array_agg((x->>'enrollmentId')::uuid order by x->>'enrollmentId'),array[]::uuid[]) into selected_ids from jsonb_array_elements(roster) x;end if;
   if cardinality(selected_ids)=0 or exists(select 1 from unnest(selected_ids) member where not exists(select 1 from jsonb_array_elements(roster) x where (x->>'enrollmentId')::uuid=member)) then raise exception 'assignment_recipients_invalid';end if;
   select * into v from public.teacher_task_versions where draft_id=d.id and draft_revision=d.revision;
   if not found then
    insert into public.teacher_task_versions(draft_id,draft_revision,definition,source_file_id) values(d.id,d.revision,d.definition,case when d.definition->'source'->>'kind'='pdf' then (d.definition->'source'->>'attachmentId')::uuid end) returning * into v;
   end if;
   if exists(select 1 from public.teacher_task_deliveries old join public.teacher_task_delivery_recipients rp on rp.delivery_id=old.id where old.task_version_id=v.id and rp.enrollment_id=any(selected_ids)) then raise exception 'assignment_already_assigned';end if;
   insert into public.teacher_task_deliveries(task_version_id,teacher_assignment_id,created_by,curriculum_release_id,unit_id,request_id,request_hash,recipient_mode,recipient_count)
   values(v.id,ta,p_actor,rel,unt,(p_payload->>'requestId')::uuid,request_hash,p_payload->>'mode',cardinality(selected_ids)) returning * into a;
   insert into public.teacher_task_delivery_recipients(delivery_id,enrollment_id,student_id) select a.id,(x->>'enrollmentId')::uuid,(x->>'studentId')::uuid from jsonb_array_elements(roster) x where (x->>'enrollmentId')::uuid=any(selected_ids);
   insert into public.teacher_task_delivery_events(delivery_id,actor_id,event) values(a.id,p_actor,'sent');
   if stamp<>encode(sha256(convert_to(private.resource_assignment_roster(ta,ctx)::text,'UTF8')),'hex') then raise exception 'assignment_preview_stale';end if;
   result:=jsonb_build_object('delivery',private.teacher_task_delivery_public(a),'replayed',false);
  end if;
 elsif p_action='get' then
  if p_payload<>jsonb_build_object('id',p_payload->'id') then raise exception 'assignment_request_invalid';end if;
  select * into a from public.teacher_task_deliveries where id=(p_payload->>'id')::uuid and teacher_assignment_id=ta and curriculum_release_id=rel and unit_id=unt;
  if not found then raise exception 'assignment_unavailable';end if;
  result:=jsonb_build_object('delivery',private.teacher_task_delivery_public(a));
 elsif p_action='list' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k<>'offset') then raise exception 'assignment_request_invalid';end if;
  off:=coalesce((p_payload->>'offset')::integer,0);if off not between 0 and 100000 then raise exception 'assignment_request_invalid';end if;
  select coalesce(jsonb_agg(entry order by created_at desc,id),'[]') into entries from (select id,created_at,jsonb_build_object('id',id,'taskVersionId',task_version_id,'recipientCount',recipient_count,'sentAt',created_at) entry from public.teacher_task_deliveries where teacher_assignment_id=ta and curriculum_release_id=rel and unit_id=unt order by created_at desc,id offset off limit 51) q;
  result:=jsonb_build_object('deliveries',case when jsonb_array_length(entries)>50 then entries-50 else entries end,'hasMore',jsonb_array_length(entries)>50,'nextOffset',off+50);
 end if;
 perform private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,p_action in ('preview','assign'));
 return jsonb_build_object('version','teacher-task-delivery-v1','readOnly',ctx->'readOnly')||result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'assignment_request_invalid';
end;
END;
$function$;

CREATE OR REPLACE FUNCTION private.service_teacher_task_review(p_actor uuid, p_auth uuid, p_action text, p_context jsonb, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
#variable_conflict use_column

BEGIN
 PERFORM private.ct_native_entry('written',$3,$4,$5);
declare ctx jsonb; result jsonb; entries jsonb; off integer; state_filter text; definition jsonb;
 a public.teacher_task_deliveries%rowtype; s public.teacher_task_submissions%rowtype; w public.teacher_task_student_work%rowtype;
 d public.teacher_task_review_drafts%rowtype; published public.teacher_task_reviews%rowtype; cancellation public.teacher_task_delivery_cancellations%rowtype;
 file jsonb; fingerprint text; can_edit boolean; latest uuid; prior integer;
 ta uuid:=(p_context->>'assignmentId')::uuid; rel uuid:=(p_context->>'curriculumReleaseId')::uuid; unt uuid:=(p_context->>'unitId')::uuid;
begin
 if jsonb_typeof(p_context) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_context))<>3
 or exists(select 1 from jsonb_object_keys(p_context) k where k not in ('assignmentId','curriculumReleaseId','unitId'))
 or ta is null or rel is null or unt is null or jsonb_typeof(p_payload) is distinct from 'object'
 or p_action not in ('queue','deliveries','open','save','publish','cancel','file','source') then raise exception 'task_review_invalid';end if;
 ctx:=private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,false);
 if p_action in ('queue','deliveries') then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('offset','state')) or p_action='deliveries' and p_payload ? 'state' then raise exception 'task_review_invalid';end if;
  off:=coalesce((p_payload->>'offset')::integer,0);state_filter:=coalesce(p_payload->>'state','submitted');
  if off not between 0 and 100000 or state_filter not in ('submitted','returned','reviewed','all') then raise exception 'task_review_invalid';end if;
  if p_action='queue' then
   select coalesce(jsonb_agg(entry order by submitted_at,id),'[]') into entries from (
    select s.id,s.submitted_at,jsonb_build_object('id',s.id,'deliveryId',a.id,'title',v.definition->>'title','studentName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ'),
     'state',w.state,'submittedAt',s.submitted_at,'cancelled',exists(select 1 from public.teacher_task_delivery_cancellations c where c.delivery_id=a.id)) entry
    from public.teacher_task_submissions s join public.teacher_task_deliveries a on a.id=s.delivery_id
    join public.teacher_task_versions v on v.id=a.task_version_id join public.profiles p on p.id=s.student_id
    join public.teacher_task_student_work w on w.delivery_id=s.delivery_id and w.enrollment_id=s.enrollment_id
    where a.teacher_assignment_id=ta and a.curriculum_release_id=rel and a.unit_id=unt
    and s.id=(select s2.id from public.teacher_task_submissions s2 where s2.delivery_id=s.delivery_id and s2.enrollment_id=s.enrollment_id order by s2.submitted_at desc,s2.id desc limit 1)
    and (state_filter='all' or w.state=state_filter)
    order by s.submitted_at,s.id offset off limit 51
   ) q;
  else
   select coalesce(jsonb_agg(entry order by created_at desc,id),'[]') into entries from (
    select a.id,a.created_at,jsonb_build_object('id',a.id,'title',v.definition->>'title','recipientCount',a.recipient_count,'sentAt',a.created_at,
     'cancelled',exists(select 1 from public.teacher_task_delivery_cancellations c where c.delivery_id=a.id),
     'submissionCount',(select count(distinct s.enrollment_id) from public.teacher_task_submissions s where s.delivery_id=a.id)) entry
    from public.teacher_task_deliveries a join public.teacher_task_versions v on v.id=a.task_version_id
    where a.teacher_assignment_id=ta and a.curriculum_release_id=rel and a.unit_id=unt
    order by a.created_at desc,a.id offset off limit 51
   ) q;
  end if;
  result:=jsonb_build_object('entries',case when jsonb_array_length(entries)>50 then entries-50 else entries end,'hasMore',jsonb_array_length(entries)>50,'nextOffset',off+50);
 else
  if p_action='cancel' then
   if p_payload<>jsonb_build_object('deliveryId',p_payload->'deliveryId','requestId',p_payload->'requestId','reason',p_payload->'reason') or jsonb_typeof(p_payload->'reason') is distinct from 'string' or length(btrim(p_payload->>'reason')) not between 1 and 1000 then raise exception 'task_review_invalid';end if;
   select * into a from public.teacher_task_deliveries where id=(p_payload->>'deliveryId')::uuid;
  else
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('submissionId','expectedRevision','review','requestId')) or p_payload->>'submissionId' is null then raise exception 'task_review_invalid';end if;
   select * into s from public.teacher_task_submissions where id=(p_payload->>'submissionId')::uuid;
   select * into a from public.teacher_task_deliveries where id=s.delivery_id;
  end if;
  if a.id is null or a.teacher_assignment_id<>ta or a.curriculum_release_id<>rel or a.unit_id<>unt then raise exception 'task_review_unavailable';end if;
  -- Same order as the student service: delivery cancellation fence, then work.
  if p_action='cancel' then perform pg_advisory_xact_lock(hashtextextended('teacher-task-delivery:'||a.id::text,0));else perform pg_advisory_xact_lock_shared(hashtextextended('teacher-task-delivery:'||a.id::text,0));end if;
  if p_action='cancel' then
   fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_context,p_payload)::text,'UTF8')),'hex');
   perform pg_advisory_xact_lock(hashtextextended('task-cancel:'||p_actor::text||':'||(p_payload->>'requestId')::uuid::text,0));
   select * into cancellation from public.teacher_task_delivery_cancellations where actor_id=p_actor and request_id=(p_payload->>'requestId')::uuid;
   if found then if cancellation.request_hash<>fingerprint then raise exception 'task_review_conflict';end if;
   else
    perform private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,true);
    if exists(select 1 from public.teacher_task_delivery_cancellations where delivery_id=a.id) then raise exception 'task_review_locked';end if;
    insert into public.teacher_task_delivery_cancellations(delivery_id,actor_id,request_id,request_hash,reason) values(a.id,p_actor,(p_payload->>'requestId')::uuid,fingerprint,p_payload->>'reason') returning * into cancellation;
   end if;
   result:=jsonb_build_object('cancellation',jsonb_build_object('deliveryId',a.id,'cancelledAt',cancellation.cancelled_at,'reason',cancellation.reason));
  else
   perform pg_advisory_xact_lock(hashtextextended('teacher-task-work:'||a.id::text||':'||s.enrollment_id::text,0));
   select * into w from public.teacher_task_student_work where delivery_id=a.id and enrollment_id=s.enrollment_id for update;
   select s2.id into latest from public.teacher_task_submissions s2 where s2.delivery_id=a.id and s2.enrollment_id=s.enrollment_id order by s2.submitted_at desc,s2.id desc limit 1;
   select v.definition into definition from public.teacher_task_versions v where v.id=a.task_version_id;
   select * into d from public.teacher_task_review_drafts where submission_id=s.id and teacher_id=p_actor;
   can_edit:=not (ctx->>'readOnly')::boolean and latest=s.id and w.state in ('submitted','reviewed') and not exists(select 1 from public.teacher_task_delivery_cancellations where delivery_id=a.id);
   if p_action in ('save','publish') then
    if jsonb_typeof(p_payload->'expectedRevision') is distinct from 'number' or coalesce(p_payload->>'expectedRevision','')!~'^[0-9]+$' or not coalesce(private.teacher_task_review_valid(definition,p_payload->'review',p_action='publish'),false) then raise exception 'task_review_invalid';end if;
    if p_action='publish' then
     if p_payload->>'requestId' is null then raise exception 'task_review_invalid';end if;
     fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_context,p_payload)::text,'UTF8')),'hex');
     perform pg_advisory_xact_lock(hashtextextended('task-review-publish:'||p_actor::text||':'||(p_payload->>'requestId')::uuid::text,0));
     select * into published from public.teacher_task_reviews where teacher_id=p_actor and request_id=(p_payload->>'requestId')::uuid;
     if found then
      if published.request_hash<>fingerprint then raise exception 'task_review_conflict';end if;
      result:=jsonb_build_object('receipt',jsonb_build_object('id',published.id,'version',published.version,'publishedAt',published.published_at),'replayed',true);
     end if;
    elsif p_payload ? 'requestId' then raise exception 'task_review_invalid';end if;
    if result is null then
     if p_action='save' and d.review is not distinct from p_payload->'review' then null;
     else
      if not can_edit then raise exception 'task_review_locked';end if;
      perform private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,true);
      if coalesce(d.revision,0)<>(p_payload->>'expectedRevision')::integer then raise exception 'task_review_conflict';end if;
      if p_action='save' then
       if d.submission_id is null then insert into public.teacher_task_review_drafts(submission_id,teacher_id,revision,review) values(s.id,p_actor,1,p_payload->'review') returning * into d;
       else update public.teacher_task_review_drafts set review=p_payload->'review',revision=revision+1,updated_at=clock_timestamp() where submission_id=s.id and teacher_id=p_actor returning * into d;end if;
      else
       if d.review is distinct from p_payload->'review' then raise exception 'task_review_conflict';end if;
       if exists(select 1 from public.teacher_task_reviews where submission_id=s.id and teacher_id=p_actor and draft_revision=d.revision) then raise exception 'task_review_conflict';end if;
       select count(*) into prior from public.teacher_task_reviews where submission_id=s.id;
       if prior>0 and length(btrim(p_payload->'review'->>'reason'))=0 then raise exception 'task_review_reason_required';end if;
       insert into public.teacher_task_reviews(submission_id,teacher_id,version,draft_revision,request_id,request_hash,review) values(s.id,p_actor,prior+1,d.revision,(p_payload->>'requestId')::uuid,fingerprint,d.review) returning * into published;
       update public.teacher_task_student_work set state=d.review->>'decision',revision=revision+1,updated_at=clock_timestamp() where delivery_id=a.id and enrollment_id=s.enrollment_id;
       insert into public.teacher_task_work_events(submission_id,actor_id,event) values(s.id,p_actor,d.review->>'decision');
       result:=jsonb_build_object('receipt',jsonb_build_object('id',published.id,'version',published.version,'publishedAt',published.published_at),'replayed',false);
       can_edit:=can_edit and d.review->>'decision'='reviewed';
      end if;
     end if;
    end if;
   elsif p_payload<>jsonb_build_object('submissionId',p_payload->'submissionId') then raise exception 'task_review_invalid';end if;
   if p_action in ('file','source') then
    if p_action='file' then select jsonb_build_object('path',f.object_path,'sha256',f.file_sha256,'bytes',f.file_bytes,'format',f.format) into file from public.teacher_task_response_files f where f.id=s.file_id and f.delivery_id=s.delivery_id and f.enrollment_id=s.enrollment_id and f.student_id=s.student_id and f.status='ready';
    else select jsonb_build_object('path',f.object_path,'sha256',f.file_sha256,'bytes',f.file_bytes,'format','pdf') into file from public.teacher_task_source_files f join public.teacher_task_versions v on v.source_file_id=f.id where v.id=a.task_version_id and f.status='ready';end if;
    if file is null then raise exception 'task_file_unavailable';end if;result:=jsonb_build_object('file',file);
   else
    result:=coalesce(result,'{}')||jsonb_build_object('submission',jsonb_build_object('id',s.id,'deliveryId',a.id,'content',s.content,'submittedAt',s.submitted_at,'studentName',(select coalesce(nullif(btrim(display_name),''),'Աշակերտ') from public.profiles where id=s.student_id),'definition',definition,
     'state',(select state from public.teacher_task_student_work where delivery_id=a.id and enrollment_id=s.enrollment_id),'editable',can_edit,
     'cancelled',exists(select 1 from public.teacher_task_delivery_cancellations where delivery_id=a.id),
     'history',(select coalesce(jsonb_agg(jsonb_build_object('id',s2.id,'submittedAt',s2.submitted_at) order by s2.submitted_at,s2.id),'[]') from public.teacher_task_submissions s2 where s2.delivery_id=a.id and s2.enrollment_id=s.enrollment_id),
     'reviews',private.teacher_task_reviews_public(s.id)),
     'draft',jsonb_build_object('revision',coalesce(d.revision,0),'review',d.review));
   end if;
  end if;
 end if;
 perform private.lock_written_teacher_context(p_actor,p_auth,ta,rel,unt,false);
 return jsonb_build_object('version','teacher-task-review-v1','readOnly',ctx->'readOnly')||result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'task_review_invalid';
end;
END;
$function$;

CREATE OR REPLACE FUNCTION private.teacher_assignment_activity(p_actor uuid, p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
 declare course jsonb; ctx jsonb; r record; item jsonb; items jsonb:='[]';
 custom_count integer:=0; course_count integer:=0; contexts jsonb:='[]';
begin
 course:=private.service_teacher_workspace(p_actor,p_session,null,null,null,'[]');
 if course->>'coverage'<>'active_writable_school_contexts' or not exists(select 1 from public.institutional_memberships m where m.person_id=p_actor and m.role='teacher') then
  return jsonb_build_object('version','assignment-activity-v1','role','teacher','supported',false,'snapshotAt',clock_timestamp(),'items','[]'::jsonb,'counts',null,'complete',false);
 end if;
 -- Validate each distinct pending-task context once, not once per learner.
 for r in select distinct d.teacher_assignment_id,d.curriculum_release_id,d.unit_id
  from public.teacher_task_deliveries d join public.teacher_task_student_work w on w.delivery_id=d.id and w.state='submitted'
  join public.teacher_assignments a on a.id=d.teacher_assignment_id
  join public.institutional_memberships m on m.id=a.teacher_membership_id and m.person_id=p_actor
  where not exists(select 1 from public.teacher_task_delivery_cancellations x where x.delivery_id=d.id)
  union
  select distinct a.id,w.curriculum_release_id,w.unit_id
  from public.teacher_assignments a join public.institutional_memberships m on m.id=a.teacher_membership_id and m.person_id=p_actor
  join public.written_work w on w.class_id=a.class_id and w.school_id=a.school_id and w.academic_year_id=a.academic_year_id and w.subject_program_id=a.subject_program_id
  where w.state='submitted'
 loop
  begin
   ctx:=private.lock_written_teacher_context(p_actor,p_session,r.teacher_assignment_id,r.curriculum_release_id,r.unit_id,false);
  exception when raise_exception then
   if sqlerrm<>'written_context_unavailable' then raise;end if;continue;
  end;
  if (ctx->>'readOnly')::boolean then continue;end if;
  contexts:=contexts||jsonb_build_array(jsonb_build_object('assignmentId',r.teacher_assignment_id,'curriculumReleaseId',r.curriculum_release_id,'unitId',r.unit_id));
 end loop;
 -- Read the newest current submissions directly after the same authoritative
 -- context gate. Reusing Today's oldest-first page would hide new work once
 -- more than twelve submissions were already pending.
 for r in select * from (
  select distinct on(w.id) w.id work_id,su.submitted_at,a.id assignment_id,a.class_id,c.name class_name,sub.name_hy subject_name,
   w.curriculum_release_id,w.unit_id,ru.title_hy_snapshot unit_title,t.definition->>'title' title,
   coalesce(nullif(btrim(p.display_name),''),'Աշակերտ') student_name
  from jsonb_array_elements(contexts) x join public.teacher_assignments a on a.id=(x->>'assignmentId')::uuid
  join public.written_work w on w.class_id=a.class_id and w.school_id=a.school_id and w.academic_year_id=a.academic_year_id and w.subject_program_id=a.subject_program_id
   and w.curriculum_release_id=(x->>'curriculumReleaseId')::uuid and w.unit_id=(x->>'unitId')::uuid and w.state='submitted'
  join public.written_submissions su on su.id=w.current_submission_id and su.work_id=w.id
  join public.written_task_versions t on t.id=w.task_version_id and t.curriculum_release_id=w.curriculum_release_id and t.unit_id=w.unit_id and t.subject_program_id=w.subject_program_id
  join public.classes c on c.id=a.class_id join public.subject_programs sp on sp.id=a.subject_program_id join public.subjects sub on sub.id=sp.subject_id
  join public.curriculum_release_units ru on ru.curriculum_release_id=w.curriculum_release_id and ru.unit_id=w.unit_id
  join public.profiles p on p.id=w.student_id order by w.id,a.id
 ) q order by submitted_at desc,work_id
 loop
  course_count:=course_count+1;
  if course_count<=20 then
   items:=items||jsonb_build_array(jsonb_build_object('source','course','kind','submission','id',r.work_id,'eventId','course:'||r.work_id||':'||r.submitted_at,
    'title',r.title,'at',r.submitted_at,'studentName',r.student_name,'className',r.class_name,'subjectName',r.subject_name,'unitTitle',r.unit_title,
    'context',jsonb_build_object('classId',r.class_id,'assignmentId',r.assignment_id,'curriculumReleaseId',r.curriculum_release_id,'unitId',r.unit_id)));
  end if;
 end loop;
 for r in select s.id submission_id,s.submitted_at,d.id delivery_id,d.teacher_assignment_id,d.curriculum_release_id,d.unit_id,
  a.class_id,c.name class_name,sub.name_hy subject_name,ru.title_hy_snapshot unit_title,
  v.definition->>'title' title,coalesce(nullif(btrim(p.display_name),''),'Աշակերտ') student_name
  from jsonb_array_elements(contexts) x
  join public.teacher_task_deliveries d on d.teacher_assignment_id=(x->>'assignmentId')::uuid and d.curriculum_release_id=(x->>'curriculumReleaseId')::uuid and d.unit_id=(x->>'unitId')::uuid
  join public.teacher_assignments a on a.id=d.teacher_assignment_id
  join public.classes c on c.id=a.class_id
  join public.subject_programs sp on sp.id=a.subject_program_id join public.subjects sub on sub.id=sp.subject_id
  join public.curriculum_release_units ru on ru.curriculum_release_id=d.curriculum_release_id and ru.unit_id=d.unit_id
  join public.teacher_task_versions v on v.id=d.task_version_id
  join public.teacher_task_student_work w on w.delivery_id=d.id and w.state='submitted'
  join public.profiles p on p.id=w.student_id
  join lateral(select ss.id,ss.submitted_at from public.teacher_task_submissions ss where ss.delivery_id=w.delivery_id and ss.enrollment_id=w.enrollment_id order by ss.submitted_at desc,ss.id desc limit 1) s on true
  where not exists(select 1 from public.teacher_task_delivery_cancellations z where z.delivery_id=d.id)
  order by s.submitted_at desc,s.id
 loop
  custom_count:=custom_count+1;
  if custom_count<=20 then
   items:=items||jsonb_build_array(jsonb_build_object('source','custom','kind','submission','id',r.submission_id,'eventId','custom:'||r.submission_id,
    'title',r.title,'at',r.submitted_at,'studentName',r.student_name,'className',r.class_name,'subjectName',r.subject_name,'unitTitle',r.unit_title,
    'context',jsonb_build_object('classId',r.class_id,'assignmentId',r.teacher_assignment_id,'curriculumReleaseId',r.curriculum_release_id,'unitId',r.unit_id)));
  end if;
 end loop;
 -- Recheck clocks and authority after the projection, including empty results.
 for item in select value from jsonb_array_elements(contexts) loop
  ctx:=private.lock_written_teacher_context(p_actor,p_session,(item->>'assignmentId')::uuid,(item->>'curriculumReleaseId')::uuid,(item->>'unitId')::uuid,false);
  if (ctx->>'readOnly')::boolean then raise exception 'workspace_context_unavailable' using errcode='42501';end if;
 end loop;
 if private.supplementary_session(p_actor,p_session)<>'teacher' then raise exception 'workspace_context_unavailable' using errcode='42501';end if;
 return jsonb_build_object('version','assignment-activity-v1','role','teacher','supported',true,'snapshotAt',clock_timestamp(),
  'counts',jsonb_build_object('course',course_count,'custom',custom_count),'countsComplete',true,
  'complete',course_count<=20 and custom_count<=20 and jsonb_array_length(items)<=20,
  'items',coalesce((select jsonb_agg(value order by value->>'at' desc,value->>'eventId') from(select value from jsonb_array_elements(items) order by value->>'at' desc,value->>'eventId' limit 20) q),'[]'::jsonb));
end;$function$;

-- The curriculum-change guard records the exact body of these functions.
DO $bind$
DECLARE spec record;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
  ('public.service_offboard_school_teacher_14b(uuid,uuid,uuid,text,text,text)',
   'f56f6ed99ba369cc6dc6dca540283cabec5b0dbc64932a78bbd9b56da15620fb',
   '86508e7c045869ec60e7a92ee32dda07ed812a2a6d1ee6caac987e5eea818015'),
  ('private.service_supplementary_resources(uuid,uuid,text,text,jsonb,jsonb)',
   '345851306b6e57f1a2be9fe5d8a4c3784f61f244c81d13fe35a4eef226156989',
   '6fc45380520869e7ed0798562452fdd6cebc01aa35b4b2b53ffe6bd28f1f2583'),
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)',
   'de736adf8c373a584e886891904353f5271d99f57dc40d156fc38d98ebcd64f2',
   'e754cb2b41e46ee3232bda44479d600a6c6c986950384c4eb74f6ecac8b3c97a'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)',
   'df49ba16960a0cc503f969ef3c2d80ea52cf08bc7c26879a9928a89640c582cf',
   'a1df0d6812239d47f1148b9d83d87b65cf0cb585c225eccce9b962f5b981e38c'),
  ('private.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)',
   'b6106d70792f9b50169d67d3453946bd65dc3f2f2a86688665fa0a845c21ea3f',
   '04c4007eac32dc49647de2b02d2555da0c0b34d3da35028a45161a245e7dfdb5'),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)',
   '013f7333ede2aff41b6884fc078b9289e6264cd7a2715321cbcef2ddb816ea22',
   '05398cc2e7cc69d64e6c2e8ecd421d0153789dad7953c7b72b1f0159d7500b2f')
 ) AS pins(signature,before_hash,after_hash) LOOP
   IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(spec.signature))
      IS DISTINCT FROM spec.after_hash THEN RAISE EXCEPTION 'class_handover_result_changed: %',spec.signature; END IF;
   UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
     WHERE function_oid=to_regprocedure(spec.signature) AND guarded_sha256=spec.before_hash;
   IF NOT FOUND THEN RAISE EXCEPTION 'class_handover_binding_drift: %',spec.signature; END IF;
 END LOOP;
END;
$bind$;

COMMIT;
