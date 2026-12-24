-- Apply once, separately, with John's approval, before deploying the matching functions.
-- 1. A master admin can invite an admin to an existing school.
-- 2. An address whose staff invitation lapsed or was cancelled can be invited again.
-- 3. A teacher's subject can be removed only while no open class uses it.
-- 4. The read rule on the empty legacy assignments table compares the right class.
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
 THEN RAISE EXCEPTION 'staff_changes_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'staff_changes_install_busy' USING ERRCODE='55P03'; END IF;
 IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname='staff_provisioning_scope'
      AND conrelid='public.staff_account_provisioning'::regclass) IS DISTINCT FROM
    $c$CHECK ((((kind = 'school_admin'::text) AND (school_id IS NULL) AND (subject_id IS NULL) AND (school_name IS NOT NULL)) OR ((kind = 'teacher'::text) AND (school_id IS NOT NULL) AND (subject_id IS NOT NULL) AND (school_name IS NULL) AND (school_code IS NULL))))$c$
 THEN RAISE EXCEPTION 'staff_changes_constraint_drift'; END IF;
 FOR spec IN SELECT * FROM (VALUES
  ('public.service_authorize_staff_invite_14b(uuid,text,uuid,uuid)',
   'ebc6189113406f10a96bbbb5604fa1d5bcbc534b064797f668c523107d2bb511'),
  ('public.service_register_staff_invite_14b(uuid,uuid,text,text,uuid,uuid,text,text)',
   'a59852fcae108008d6a3a8e05e84b6e04aff9b063148f15163653fde118b2b5c'),
  ('public.service_accept_staff_invite_14b(uuid,uuid)',
   'dd70b3ef5d73dca11ff6522e9c3c222170c7fa29e847c22882ea38df6e325ede'),
  ('public.service_claim_staff_invite_resend_14b(uuid,uuid)',
   'a75781e40ab57bbb2ab935a88aa2349b5c89fb03c1917ea2e7921c544f614a2b'),
  ('public.service_list_school_teachers_14b(uuid,uuid)',
   'b84036659227be395e3f85b5eaebdd7c69caac5302ee73d8bd0ba420b795b5ca'),
  ('public.service_revoke_teacher_subject_14b(uuid,uuid)',
   '7bb77e81e00b73dcaea969649b41fe5573d6a5e1b0b861c494a4ec21be0de7e8')
 ) AS pins(signature,body_hash) LOOP
   SELECT p.prosecdef,p.proacl::text acl,pg_get_userbyid(p.proowner) owner,
     encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') body_hash INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF fn.body_hash IS DISTINCT FROM spec.body_hash OR NOT fn.prosecdef OR fn.owner<>'postgres'
      OR fn.acl<>'{postgres=X/postgres,service_role=X/postgres}'
   THEN RAISE EXCEPTION 'staff_changes_source_drift: %',spec.signature; END IF;
 END LOOP;
END;
$guard$;

ALTER TABLE public.staff_account_provisioning DROP CONSTRAINT staff_provisioning_scope;
ALTER TABLE public.staff_account_provisioning ADD CONSTRAINT staff_provisioning_scope CHECK ((((kind = 'school_admin'::text) AND (subject_id IS NULL) AND ((school_id IS NULL) <> (school_name IS NULL))) OR ((kind = 'teacher'::text) AND (school_id IS NOT NULL) AND (subject_id IS NOT NULL) AND (school_name IS NULL) AND (school_code IS NULL))));

-- A person whose staff invitation lapsed or was cancelled may be invited again only
-- while the account is still an unused placeholder that never held any place.
CREATE FUNCTION private.staff_reinvite_eligible(p_recipient uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists(select 1 from public.staff_account_provisioning i where i.recipient_id=p_recipient)
    and not exists(select 1 from public.staff_account_provisioning i
      where i.recipient_id=p_recipient and i.accepted_at is not null)
    and exists(select 1 from public.profiles p where p.id=p_recipient
      and p.role::text='student' and p.account_status='active')
    and not exists(select 1 from public.learning_sessions where student_id=p_recipient)
    and not exists(select 1 from public.class_memberships where student_id=p_recipient)
    and not exists(select 1 from public.institutional_memberships where person_id=p_recipient)
    and not exists(select 1 from public.institutional_invitations where recipient_user_id=p_recipient);
$function$;

-- Classes a teacher can still teach now or later this year, in one subject.
CREATE FUNCTION private.open_subject_classes(p_membership uuid, p_subject uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(*)::integer from public.teacher_assignments a
    join public.classes c on c.id=a.class_id and c.school_id=a.school_id
    join public.academic_years y on y.id=a.academic_year_id and y.school_id=a.school_id
    join public.subject_programs p on p.id=a.subject_program_id
    where a.teacher_membership_id=p_membership and p.subject_id=p_subject and a.status='active'
      and c.is_active and y.status='active' and y.ends_on>=current_date;
$function$;

-- Finds the unused account behind an address whose invitation email was already opened.
CREATE FUNCTION public.service_find_staff_reinvite_14b(p_actor uuid, p_kind text, p_school uuid, p_subject uuid, p_email text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select u.id from auth.users u
    where public.service_authorize_staff_invite_14b(p_actor,p_kind,p_school,p_subject)
      and lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null
      and private.staff_reinvite_eligible(u.id);
$function$;

REVOKE ALL ON FUNCTION private.staff_reinvite_eligible(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.open_subject_classes(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.service_find_staff_reinvite_14b(uuid,text,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.service_find_staff_reinvite_14b(uuid,text,uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.service_authorize_staff_invite_14b(p_actor uuid, p_kind text, p_school uuid, p_subject uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_kind='school_admin' then
    return p_subject is null
      and (p_school is null or exists(select 1 from public.schools where id=p_school))
      and exists(
      select 1 from public.profiles where id=p_actor and role='admin' and account_status='active');
  elsif p_kind='teacher' then
    return p_school is not null and p_subject is not null
      and private.active_school_admin_14b(p_actor,p_school)
      and exists(select 1 from public.subjects where id=p_subject and status::text='published');
  end if;
  return false;
end $function$;

CREATE OR REPLACE FUNCTION public.service_register_staff_invite_14b(p_actor uuid, p_recipient uuid, p_email text, p_kind text, p_school uuid, p_subject uuid, p_school_name text, p_school_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_id uuid; v_role text;
begin
  if not public.service_authorize_staff_invite_14b(p_actor,p_kind,p_school,p_subject)
    or p_recipient is null or p_email is null or length(btrim(p_email))<3 then
    raise exception 'staff_invite_unavailable' using errcode='P0001'; end if;
  -- A school admin joins one existing school or opens one new school, never both.
  if p_kind='school_admin' and (case when p_school is null
      then p_school_name is null or length(btrim(p_school_name)) not between 3 and 160
      else p_school_name is not null end) then
    raise exception 'staff_invite_unavailable' using errcode='P0001'; end if;
  if p_school_code is not null or (p_kind='teacher' and p_school_name is not null) then
    raise exception 'staff_invite_unavailable' using errcode='P0001'; end if;
  select p.role::text into v_role from public.profiles p join auth.users u on u.id=p.id
   where p.id=p_recipient and p.account_status='active'
     and lower(u.email)=lower(btrim(p_email))
     and (u.created_at>now()-interval '1 hour' or private.staff_reinvite_eligible(p_recipient))
   for update of p;
  if v_role is distinct from 'student' or
    exists(select 1 from public.learning_sessions where student_id=p_recipient) or
    exists(select 1 from public.class_memberships where student_id=p_recipient) or
    exists(select 1 from public.institutional_memberships where person_id=p_recipient) then
    raise exception 'staff_invite_unavailable' using errcode='P0001'; end if;
  update public.staff_account_provisioning set revoked_at=now()
    where recipient_id=p_recipient and accepted_at is null and revoked_at is null
      and expires_at<=now();
  insert into public.staff_account_provisioning
    (recipient_id,issued_by,kind,school_id,subject_id,school_name,school_code,expires_at)
  values(p_recipient,p_actor,p_kind,p_school,p_subject,
    case when p_kind='school_admin' then btrim(p_school_name) end,
    null,now()+interval '7 days')
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.service_accept_staff_invite_14b(p_recipient uuid, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);

declare v record; v_result jsonb; v_membership uuid;
begin
  select * into v from public.staff_account_provisioning where id=p_request for update;
  if not found or v.recipient_id is distinct from p_recipient
    or v.accepted_at is not null or v.revoked_at is not null or v.expires_at<=now()
    or not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
      where p.id=p_recipient and p.role='student' and p.account_status='active'
        and u.email_confirmed_at is not null) then
    raise exception 'staff_invite_unavailable' using errcode='P0001'; end if;
  if v.kind='school_admin' and v.school_id is null then
    v_result:=public.service_bootstrap_school_14b(
      v.issued_by,p_recipient,v.school_name,null);
  else
    -- The inviter must still hold the right that allowed this exact invitation.
    if not public.service_authorize_staff_invite_14b(v.issued_by,v.kind,v.school_id,v.subject_id)
       or exists(select 1 from public.learning_sessions where student_id=p_recipient)
       or exists(select 1 from public.attempts where student_id=p_recipient)
       or exists(select 1 from public.chapter_mastery_states where student_id=p_recipient)
       or exists(select 1 from public.student_skill_mastery where student_id=p_recipient)
       or exists(select 1 from public.student_skill_mastery_by_release where student_id=p_recipient)
       or exists(select 1 from public.student_item_exposure_events where student_id=p_recipient)
       or exists(select 1 from public.remediation_events where student_id=p_recipient)
       or exists(select 1 from public.recommendation_events where student_id=p_recipient)
       or exists(select 1 from public.pilot_participants where student_id=p_recipient)
       or exists(select 1 from public.institutional_class_enrollments where student_id=p_recipient)
       or exists(select 1 from private.learning_session_item_option_orders where student_id=p_recipient)
       or exists(select 1 from public.class_memberships where student_id=p_recipient)
       or exists(select 1 from public.institutional_memberships where person_id=p_recipient)
       or exists(select 1 from public.institutional_invitations where recipient_user_id=p_recipient) then
      raise exception 'staff_invite_unavailable' using errcode='P0001'; end if;
    update public.profiles set role=v.kind::public.user_role,updated_at=now() where id=p_recipient;
    insert into public.institutional_memberships
      (school_id,person_id,role,valid_from,status,created_by)
    values(v.school_id,p_recipient,v.kind,now(),'active',v.issued_by)
    returning id into v_membership;
    if v.kind='teacher' then
      insert into public.teacher_subject_authorizations
        (school_id,teacher_membership_id,subject_id,created_by)
      values(v.school_id,v_membership,v.subject_id,v.issued_by);
    end if;
    insert into public.academic_identity_events
      (table_name,row_id,operation,old_value,new_value,actor_id)
    values('profiles',p_recipient,
      case when v.kind='teacher' then 'TEACHER_ACCOUNT_ACTIVATION' else 'SCHOOL_ADMIN_ACCOUNT_ACTIVATION' end,
      jsonb_build_object('role','student'),
      jsonb_strip_nulls(jsonb_build_object('role',v.kind,'school_id',v.school_id,'subject_id',v.subject_id)),v.issued_by);
    v_result:=jsonb_build_object('schoolId',v.school_id,'membershipId',v_membership);
  end if;
  update public.staff_account_provisioning set accepted_at=now() where id=p_request;
  return v_result;
end;
END;
$function$;

CREATE OR REPLACE FUNCTION public.service_claim_staff_invite_resend_14b(p_actor uuid, p_invitation uuid)
 RETURNS TABLE(recipient_id uuid, recipient_email text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v record;
begin
  select i.*,u.email::text as contact_email,u.email_confirmed_at,
         p.role::text as profile_role,p.account_status as profile_status
    into v
    from public.staff_account_provisioning i
    join auth.users u on u.id=i.recipient_id
    join public.profiles p on p.id=i.recipient_id
    where i.id=p_invitation for update of i;
  if not found or v.accepted_at is not null or v.revoked_at is not null
     or v.profile_role is distinct from 'student'
     or v.profile_status is distinct from 'active'
     or not public.service_authorize_staff_invite_14b(
       p_actor,v.kind,v.school_id,v.subject_id) then
    return;
  end if;
  -- An expired invitation is replaced by a new one from the person asking.
  if v.expires_at<=now() then
    if not private.staff_reinvite_eligible(v.recipient_id) then return; end if;
    begin
      perform public.service_register_staff_invite_14b(
        p_actor,v.recipient_id,v.contact_email,v.kind,v.school_id,v.subject_id,v.school_name,null);
    exception when raise_exception or unique_violation then return;
    end;
    return query select v.recipient_id,v.contact_email;
    return;
  end if;
  if not public.service_authorize_staff_invite_14b(
       v.issued_by,v.kind,v.school_id,v.subject_id) then
    return;
  end if;
  if v.resend_attempts>=3
     or now()<v.created_at+interval '2 minutes'
     or (v.last_resend_attempt_at is not null
         and now()<v.last_resend_attempt_at+interval '15 minutes') then
    return;
  end if;
  update public.staff_account_provisioning
    set resend_attempts=resend_attempts+1,last_resend_attempt_at=now()
    where id=p_invitation;
  insert into public.academic_identity_events
    (table_name,row_id,operation,old_value,new_value,actor_id)
  values('staff_account_provisioning',p_invitation,'RESEND_REQUESTED',
    jsonb_build_object('resend_attempts',v.resend_attempts),
    jsonb_build_object('resend_attempts',v.resend_attempts+1),p_actor);
  return query select v.recipient_id,v.contact_email;
end $function$;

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

CREATE OR REPLACE FUNCTION public.service_revoke_teacher_subject_14b(p_actor uuid, p_authorization uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);

declare v record;
begin
  select * into v from public.teacher_subject_authorizations
    where id=p_authorization for update;
  if not found or v.status<>'active' or
     not private.active_school_admin_14b(p_actor,v.school_id) then return false; end if;
  -- Students of an open class cannot work without its teacher, so it is never ended here.
  -- Closed classes keep their records; granting the subject again reopens them to the teacher.
  if private.open_subject_classes(v.teacher_membership_id,v.subject_id)>0 then
    raise exception 'teacher_subject_in_use' using errcode='P0001'; end if;
  update public.teacher_subject_authorizations
    set status='revoked',valid_to=greatest(now(),valid_from+interval '1 microsecond'),
      ended_by=p_actor where id=p_authorization;
  return true;
end;
END;
$function$;

-- The old rule compared cm.class_id with itself.
ALTER POLICY assignments_class_access ON public.assignments USING (
  EXISTS (SELECT 1 FROM public.classes c
    WHERE c.id = assignments.class_id AND c.teacher_id = (SELECT auth.uid()))
  OR EXISTS (SELECT 1 FROM public.class_memberships cm
    WHERE cm.class_id = assignments.class_id AND cm.student_id = (SELECT auth.uid()))
  OR private.current_user_role() = 'admin'::public.user_role);

-- The curriculum-change guard records the exact body of these two functions.
DO $bind$
DECLARE spec record;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
  ('public.service_accept_staff_invite_14b(uuid,uuid)',
   'dd70b3ef5d73dca11ff6522e9c3c222170c7fa29e847c22882ea38df6e325ede',
   'bfb3c275a14be134a25c10f6176877d754db29f1124f361f2659bd8fc99f3a62'),
  ('public.service_revoke_teacher_subject_14b(uuid,uuid)',
   '7bb77e81e00b73dcaea969649b41fe5573d6a5e1b0b861c494a4ec21be0de7e8',
   '78b0af455124355a05b37735049bef3c1adf692ccbe416e8990e27ebbf1ee5ff')
 ) AS pins(signature,before_hash,after_hash) LOOP
   IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(spec.signature))
      IS DISTINCT FROM spec.after_hash THEN RAISE EXCEPTION 'staff_changes_result_changed: %',spec.signature; END IF;
   UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
     WHERE function_oid=to_regprocedure(spec.signature) AND guarded_sha256=spec.before_hash;
   IF NOT FOUND THEN RAISE EXCEPTION 'staff_changes_binding_drift: %',spec.signature; END IF;
 END LOOP;
END;
$bind$;

COMMIT;
