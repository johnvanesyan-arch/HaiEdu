-- Apply once, separately, with John's approval, before deploying the matching functions.
-- 1. A school admin can prepare the next school year early, and start it when the old one is over.
-- 2. A school admin decides each pupil's grade and class for a year: up a grade, same grade, or leaving.
-- 3. A teacher adds pupils the school placed in the class's grade, without e-mail invitations.
-- 4. A pupil moves to another school when an admin of each school agrees.
-- Adds tables and functions only. Changes no released function and no user data.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'school_years_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'school_years_install_busy' USING ERRCODE='55P03'; END IF;
 IF to_regprocedure('private.active_school_admin_14b(uuid,uuid)') IS NULL
    OR to_regprocedure('private.ct_native_entry(text,text,jsonb,jsonb)') IS NULL
    OR to_regprocedure('private.lock_teacher_offboarding_14b(uuid)') IS NULL
    -- An unstarted year relies on this existing status, which every released reader ignores.
    OR (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname='academic_years_status_check')
       NOT LIKE '%draft%'
    -- The enrolment check this package relies on when a teacher adds a pupil from the school list.
    OR (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc
        WHERE oid=to_regprocedure('public.validate_institutional_enrollment_14b()'))
       IS DISTINCT FROM '510747b9b3429aa494916b5ea1d79264909c3939a2aba845f931ed98677bb0ad'
 THEN RAISE EXCEPTION 'school_years_source_drift'; END IF;
END;
$guard$;

-- Where the school placed a pupil in one school year.
CREATE TABLE private.school_pupil_places (
  academic_year_id uuid NOT NULL,
  school_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('promoted','repeated','placed','leaving')),
  grade_id uuid REFERENCES public.grades(id) ON DELETE RESTRICT,
  class_label text NOT NULL DEFAULT '' CHECK (length(class_label) <= 12),
  version integer NOT NULL DEFAULT 1,
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (academic_year_id, membership_id),
  CHECK ((outcome='leaving') = (grade_id IS NULL)),
  FOREIGN KEY (academic_year_id, school_id) REFERENCES public.academic_years(id, school_id) ON DELETE RESTRICT,
  FOREIGN KEY (membership_id, school_id) REFERENCES public.institutional_memberships(id, school_id) ON DELETE CASCADE
);
CREATE INDEX school_pupil_places_membership_idx ON private.school_pupil_places (membership_id, school_id);
CREATE INDEX school_pupil_places_grade_idx ON private.school_pupil_places (grade_id);
CREATE INDEX school_pupil_places_decided_by_idx ON private.school_pupil_places (decided_by);

-- Every earlier decision stays readable after a correction.
CREATE TABLE private.school_pupil_place_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  membership_id uuid NOT NULL REFERENCES public.institutional_memberships(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  outcome text NOT NULL,
  grade_id uuid REFERENCES public.grades(id) ON DELETE RESTRICT,
  class_label text NOT NULL,
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at timestamptz NOT NULL,
  replaced_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX school_pupil_place_history_membership_idx ON private.school_pupil_place_history (membership_id);
CREATE INDEX school_pupil_place_history_year_idx ON private.school_pupil_place_history (academic_year_id);
CREATE INDEX school_pupil_place_history_grade_idx ON private.school_pupil_place_history (grade_id);
CREATE INDEX school_pupil_place_history_decided_by_idx ON private.school_pupil_place_history (decided_by);

-- Marks the enrolments a teacher added from the school's own list instead of an accepted invitation.
CREATE TABLE private.school_list_enrollments (
  enrollment_id uuid PRIMARY KEY REFERENCES public.institutional_class_enrollments(id) ON DELETE CASCADE,
  added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  added_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX school_list_enrollments_added_by_idx ON private.school_list_enrollments (added_by);

CREATE TABLE private.school_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  from_school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  from_membership_id uuid NOT NULL REFERENCES public.institutional_memberships(id) ON DELETE CASCADE,
  to_school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  to_membership_id uuid REFERENCES public.institutional_memberships(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'offered' CHECK (status IN ('offered','accepted','cancelled','declined','expired')),
  attempts integer NOT NULL DEFAULT 0,
  offered_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  offered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  CHECK (from_school_id <> to_school_id),
  CHECK ((status='offered') = (resolved_at IS NULL)),
  CHECK (status <> 'accepted' OR to_membership_id IS NOT NULL)
);
CREATE UNIQUE INDEX school_transfers_one_open ON private.school_transfers (from_membership_id) WHERE status='offered';
CREATE INDEX school_transfers_from_idx ON private.school_transfers (from_school_id, status);
CREATE INDEX school_transfers_to_idx ON private.school_transfers (to_school_id, status);
CREATE INDEX school_transfers_from_membership_idx ON private.school_transfers (from_membership_id);
CREATE INDEX school_transfers_to_membership_idx ON private.school_transfers (to_membership_id);
CREATE INDEX school_transfers_offered_by_idx ON private.school_transfers (offered_by);
CREATE INDEX school_transfers_resolved_by_idx ON private.school_transfers (resolved_by);

ALTER TABLE private.school_pupil_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.school_pupil_place_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.school_list_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.school_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.school_pupil_places,private.school_pupil_place_history,
  private.school_list_enrollments,private.school_transfers FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.keep_school_pupil_place()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $function$
begin
 if tg_op='UPDATE' and (new.outcome,new.grade_id,new.class_label) is not distinct from (old.outcome,old.grade_id,old.class_label)
 then return new; end if;
 -- Removing the pupil's own membership removes the history with it.
 if tg_op='DELETE' and not exists(select 1 from public.institutional_memberships where id=old.membership_id) then return old; end if;
 insert into private.school_pupil_place_history(membership_id,academic_year_id,outcome,grade_id,class_label,decided_by,decided_at)
 values(old.membership_id,old.academic_year_id,old.outcome,old.grade_id,old.class_label,
  (select id from public.profiles where id=old.decided_by),old.decided_at);
 return case when tg_op='DELETE' then old else new end;
end;
$function$;
CREATE TRIGGER keep_school_pupil_place BEFORE UPDATE OR DELETE ON private.school_pupil_places
  FOR EACH ROW EXECUTE FUNCTION private.keep_school_pupil_place();

-- Grade and class of one pupil in one year: the school's decision, or else what the pupil's classes say.
-- A class name gives the letter only when it is the grade number followed by a short label.
CREATE FUNCTION private.school_pupil_grade(p_membership uuid, p_year uuid)
RETURNS TABLE(grade_id uuid, class_label text, decided boolean)
LANGUAGE sql STABLE SET search_path = '' AS $function$
 with mine as (
  select e.status,c.grade_id,g.grade_number,
   coalesce(upper(substring(btrim(c.name) from ('^'||g.grade_number||'\s*[-–]?\s*([[:alpha:]]{1,2})$'))),'') label
  from public.institutional_class_enrollments e
  join public.classes c on c.id=e.class_id join public.grades g on g.id=c.grade_id
  where e.student_membership_id=p_membership and e.academic_year_id=p_year and e.status in('active','ended')
 ), ranked as (
  select m.grade_id,case when count(distinct m.label)=1 then min(m.label) else '' end label
  from mine m where m.status='active' or not exists(select 1 from mine a where a.status='active')
  group by m.grade_id,m.grade_number order by count(*) desc,m.grade_number desc limit 1
 )
 select p.grade_id,p.class_label,true from private.school_pupil_places p
  where p.academic_year_id=p_year and p.membership_id=p_membership and p.outcome<>'leaving'
 union all
 select r.grade_id,r.label,false from ranked r
  where not exists(select 1 from private.school_pupil_places p
   where p.academic_year_id=p_year and p.membership_id=p_membership);
$function$;

-- The school year before this one. A year that was only prepared does not count.
CREATE FUNCTION private.previous_school_year(p_year uuid)
RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $function$
 select o.id from public.academic_years y join public.academic_years o on o.school_id=y.school_id and o.id<>y.id
 where y.id=p_year and o.status<>'draft' and o.starts_on<y.starts_on order by o.starts_on desc,o.id limit 1;
$function$;

CREATE FUNCTION private.school_year_is_open(p_year public.academic_years)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $function$
 select p_year.status='draft' or (p_year.status='active' and current_date between p_year.starts_on and p_year.ends_on);
$function$;

-- Same short code as the teacher pages, so both roles read the same name for pupils who share one.
CREATE FUNCTION private.school_pupil_names(p_school uuid)
RETURNS TABLE(membership_id uuid, person_id uuid, account_status text, name text)
LANGUAGE sql STABLE SET search_path = '' AS $function$
 with pupils as (
  select m.id,m.person_id,p.account_status::text account_status,coalesce(nullif(btrim(p.display_name),''),'Աշակերտ') name
  from public.institutional_memberships m join public.profiles p on p.id=m.person_id
  where m.school_id=p_school and m.role='student' and m.status='active'
   and m.valid_from<=now() and (m.valid_to is null or m.valid_to>now())
 )
 select x.id,x.person_id,x.account_status,
  case when count(*) over(partition by lower(regexp_replace(x.name,'\s+',' ','g')))>1
   then x.name||' · № '||left(upper(encode(sha256(convert_to('classroom-name-v1/'||x.person_id,'UTF8')),'hex')),4) else x.name end
 from pupils x;
$function$;

CREATE FUNCTION public.service_prepare_school_year_v1(p_actor uuid, p_school uuid, p_year uuid, p_label text, p_starts date, p_ends date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v_id uuid; v_label text:=btrim(coalesce(p_label,''));
begin
 if p_school is null or p_starts is null or p_ends is null or length(v_label) not between 4 and 32
  or p_starts<=current_date or p_ends<=p_starts or p_ends-p_starts>400
  or not private.active_school_admin_14b(p_actor,p_school) then
  raise exception 'school_year_unavailable'; end if;
 perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
 select id into v_id from public.academic_years where school_id=p_school and status='draft' for update;
 if v_id is distinct from p_year then
  if p_year is null then raise exception 'school_year_already_prepared'; end if;
  raise exception 'school_year_unavailable';
 end if;
 if exists(select 1 from public.academic_years where school_id=p_school and status='active'
   and daterange(starts_on,ends_on,'[]') && daterange(p_starts,p_ends,'[]')) then raise exception 'school_year_overlap'; end if;
 if exists(select 1 from public.academic_years where school_id=p_school and label=v_label and id is distinct from p_year)
  then raise exception 'school_year_label_taken'; end if;
 if v_id is null then
  insert into public.academic_years(school_id,label,starts_on,ends_on,status,created_by)
  values(p_school,v_label,p_starts,p_ends,'draft',p_actor) returning id into v_id;
 else
  update public.academic_years set label=v_label,starts_on=p_starts,ends_on=p_ends where id=v_id;
 end if;
 return v_id;
end;
$function$;

CREATE FUNCTION public.service_school_pupils_v1(p_actor uuid, p_school uuid, p_year uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
declare v_year public.academic_years%rowtype; v_before uuid;
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_year_unavailable'; end if;
 select * into v_year from public.academic_years where id=p_year and school_id=p_school;
 if not found or not private.school_year_is_open(v_year) then raise exception 'school_year_unavailable'; end if;
 v_before:=private.previous_school_year(p_year);
 return jsonb_build_object(
  'year',jsonb_build_object('id',v_year.id,'label',v_year.label,'startsOn',v_year.starts_on,'endsOn',v_year.ends_on,'status',v_year.status),
  'previousYear',(select jsonb_build_object('id',id,'label',label) from public.academic_years where id=v_before),
  -- "ready" says whether teachers can open any class for the grade today.
  'grades',(select jsonb_agg(jsonb_build_object('id',g.id,'number',g.grade_number,'label',coalesce(g.label_hy,g.grade_number::text),
    'ready',exists(select 1 from public.subject_programs sp join public.subjects s on s.id=sp.subject_id
      where sp.grade_id=g.id and sp.status::text='published' and s.status::text='published')) order by g.grade_number) from public.grades g),
  'pupils',coalesce((select jsonb_agg(jsonb_build_object('membershipId',n.membership_id,'name',n.name,
     'active',n.account_status='active','fromGradeId',b.grade_id,'fromLabel',coalesce(b.class_label,''),
     'outcome',p.outcome,'gradeId',coalesce(p.grade_id,c.grade_id),'classLabel',coalesce(p.class_label,c.class_label,''),
     'version',coalesce(p.version,0),'transferOffered',t.id is not null) order by n.name,n.membership_id)
    from private.school_pupil_names(p_school) n
    left join private.school_pupil_places p on p.academic_year_id=p_year and p.membership_id=n.membership_id
    left join lateral private.school_pupil_grade(n.membership_id,v_before) b on true
    left join lateral private.school_pupil_grade(n.membership_id,p_year) c on p.membership_id is null
    left join private.school_transfers t on t.from_membership_id=n.membership_id and t.status='offered' and t.expires_at>now()),'[]'::jsonb));
end;
$function$;

-- Each change names the version it was made from, so two admins cannot silently overwrite each other.
CREATE FUNCTION public.service_place_school_pupils_v1(p_actor uuid, p_school uuid, p_year uuid, p_changes jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v_year public.academic_years%rowtype; v_before uuid; change jsonb; v_member uuid; v_version integer; v_now integer;
 v_grade public.grades%rowtype; v_from integer; v_label text; v_outcome text; v_done integer:=0;
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_year_unavailable'; end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 200
  then raise exception 'school_place_invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
 select * into v_year from public.academic_years where id=p_year and school_id=p_school for share;
 if not found or not private.school_year_is_open(v_year) then raise exception 'school_year_unavailable'; end if;
 v_before:=private.previous_school_year(p_year);
 for change in select value from jsonb_array_elements(p_changes) order by value->>'membershipId' loop
  v_member:=(change->>'membershipId')::uuid; v_version:=(change->>'version')::integer; v_outcome:=change->>'outcome';
  v_label:=upper(regexp_replace(btrim(coalesce(change->>'classLabel','')),'\s+',' ','g'));
  if v_member is null or v_version is null or length(v_label)>12 or v_label ~ '[[:cntrl:]<>]'
   or (v_outcome is not null and v_outcome not in('grade','leaving')) then raise exception 'school_place_invalid'; end if;
  perform 1 from public.institutional_memberships where id=v_member and school_id=p_school and role='student'
   and status='active' and valid_from<=now() and (valid_to is null or valid_to>now()) for share;
  if not found then raise exception 'school_place_changed'; end if;
  select version into v_now from private.school_pupil_places where academic_year_id=p_year and membership_id=v_member for update;
  if coalesce(v_now,0)<>v_version then raise exception 'school_place_changed'; end if;
  if v_outcome is null then
   delete from private.school_pupil_places where academic_year_id=p_year and membership_id=v_member;
  else
   if v_outcome='grade' then
    select * into v_grade from public.grades where id=(change->>'gradeId')::uuid;
    if not found then raise exception 'school_place_invalid'; end if;
    select g.grade_number into v_from from private.school_pupil_grade(v_member,v_before) b join public.grades g on g.id=b.grade_id;
    v_outcome:=case when v_from=v_grade.grade_number then 'repeated' when v_from+1=v_grade.grade_number then 'promoted' else 'placed' end;
   else
    -- Leaving takes effect when the prepared year starts. During a year, a pupil's access is ended directly.
    if v_year.status<>'draft' then raise exception 'school_place_invalid'; end if;
    v_grade:=null; v_label:='';
   end if;
   insert into private.school_pupil_places as p(academic_year_id,school_id,membership_id,outcome,grade_id,class_label,decided_by)
   values(p_year,p_school,v_member,v_outcome,v_grade.id,v_label,p_actor)
   on conflict(academic_year_id,membership_id) do update set outcome=excluded.outcome,grade_id=excluded.grade_id,
    class_label=excluded.class_label,version=p.version+1,decided_by=excluded.decided_by,decided_at=clock_timestamp();
  end if;
  v_done:=v_done+1;
 end loop;
 return v_done;
end;
$function$;

-- Starts the prepared year today: closes the finished one, and ends school access for pupils marked as leaving.
CREATE FUNCTION public.service_start_school_year_v1(p_actor uuid, p_school uuid, p_year uuid, p_undecided integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v_year public.academic_years%rowtype; v_undecided integer; v_leaving uuid[];
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_year_unavailable'; end if;
 perform private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);
 perform pg_advisory_xact_lock(hashtextextended('school-year:'||p_school::text,0));
 select * into v_year from public.academic_years where id=p_year and school_id=p_school for update;
 if not found or v_year.status<>'draft' or v_year.ends_on<=current_date then raise exception 'school_year_unavailable'; end if;
 if exists(select 1 from public.academic_years where school_id=p_school and status='active' and ends_on>=current_date)
  then raise exception 'school_year_still_open'; end if;
 select count(*) into v_undecided from private.school_pupil_names(p_school) n
  where not exists(select 1 from private.school_pupil_places p where p.academic_year_id=p_year and p.membership_id=n.membership_id);
 if v_undecided is distinct from p_undecided then raise exception 'school_place_changed'; end if;
 select coalesce(array_agg(m.id order by m.id),'{}') into v_leaving from private.school_pupil_places p
  join public.institutional_memberships m on m.id=p.membership_id and m.status='active'
  where p.academic_year_id=p_year and p.outcome='leaving';
 update public.institutional_class_enrollments set status='ended',valid_to=greatest(now(),valid_from+interval '1 microsecond'),
  ended_by=p_actor,end_reason='year_end' where student_membership_id=any(v_leaving) and status='active';
 update public.institutional_memberships set status='ended',valid_to=greatest(now(),valid_from+interval '1 microsecond'),
  ended_by=p_actor,end_reason='year_end' where id=any(v_leaving);
 update public.academic_years set status='closed' where school_id=p_school and status='active';
 update public.academic_years set status='active',starts_on=least(starts_on,current_date) where id=p_year;
 return jsonb_build_object('started',true,'left',cardinality(v_leaving),'undecided',v_undecided);
end;
$function$;

-- The same conditions as a class invitation: the class's own working teacher, in the running year.
CREATE FUNCTION private.school_list_class(p_actor uuid, p_class uuid, p_assignment uuid)
RETURNS TABLE(school_id uuid, year_id uuid, grade_id uuid, program_id uuid, teacher_membership_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $function$
 select c.school_id,c.academic_year_id,c.grade_id,a.subject_program_id,a.teacher_membership_id
 from public.classes c
 join public.academic_years y on y.id=c.academic_year_id and y.school_id=c.school_id
 join public.teacher_assignments a on a.id=p_assignment and a.class_id=c.id and a.school_id=c.school_id
  and a.academic_year_id=c.academic_year_id
 join public.subject_programs sp on sp.id=a.subject_program_id and sp.subject_id=c.subject_id and sp.grade_id=c.grade_id
 join public.subjects s on s.id=sp.subject_id
 join public.institutional_memberships m on m.id=a.teacher_membership_id and m.school_id=a.school_id
 join public.profiles p on p.id=m.person_id
 where c.id=p_class and c.is_active and p.id=p_actor and p.role='teacher' and p.account_status='active'
  and y.status='active' and current_date between y.starts_on and y.ends_on
  and a.status='active' and a.valid_from<=now() and (a.valid_to is null or a.valid_to>now())
  and m.role='teacher' and m.status='active' and m.valid_from<=now() and (m.valid_to is null or m.valid_to>now())
  and sp.status::text='published' and s.status::text='published';
$function$;

CREATE FUNCTION private.school_list_choices(p_class uuid, p_school uuid, p_year uuid, p_grade uuid)
RETURNS TABLE(membership_id uuid, person_id uuid, name text, class_label text)
LANGUAGE sql STABLE SET search_path = '' AS $function$
 select n.membership_id,n.person_id,n.name,g.class_label from private.school_pupil_names(p_school) n
 cross join lateral private.school_pupil_grade(n.membership_id,p_year) g
 where g.grade_id=p_grade and n.account_status='active'
  and not exists(select 1 from public.institutional_class_enrollments e
   where e.class_id=p_class and e.student_id=n.person_id and e.status='active');
$function$;

CREATE FUNCTION public.service_class_pupil_choices_v1(p_actor uuid, p_class uuid, p_assignment uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
declare v record;
begin
 select * into v from private.school_list_class(p_actor,p_class,p_assignment);
 if not found then raise exception 'teacher_class_unavailable'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('membershipId',c.membership_id,'name',c.name,'classLabel',c.class_label,
   'otherClass',(select min(o.name) from public.institutional_class_enrollments e join public.classes o on o.id=e.class_id
     where e.student_id=c.person_id and e.academic_year_id=v.year_id and e.subject_program_id=v.program_id
      and e.status='active' and o.is_active)) order by c.class_label,c.name,c.membership_id)
  from private.school_list_choices(p_class,v.school_id,v.year_id,v.grade_id) c),'[]'::jsonb);
end;
$function$;

CREATE FUNCTION public.service_add_class_pupils_v1(p_actor uuid, p_class uuid, p_assignment uuid, p_memberships uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v record; pupil record; v_invitation uuid; v_enrollment uuid; v_added integer:=0;
begin
 if coalesce(cardinality(p_memberships),0) not between 1 and 60 then raise exception 'class_pupils_invalid'; end if;
 perform private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);
 perform private.lock_teacher_offboarding_14b((select a.teacher_membership_id from public.teacher_assignments a where a.id=p_assignment));
 perform 1 from public.classes where id=p_class for update;
 select * into v from private.school_list_class(p_actor,p_class,p_assignment);
 if not found then raise exception 'teacher_class_unavailable'; end if;
 perform 1 from public.institutional_memberships where id=any(p_memberships) order by id for share;
 for pupil in select * from private.school_list_choices(p_class,v.school_id,v.year_id,v.grade_id) c
   where c.membership_id=any(p_memberships) order by c.membership_id loop
  update public.institutional_invitations set revoked_at=now() where class_id=p_class and recipient_user_id=pupil.person_id
   and used_at is null and revoked_at is null;
  -- Every enrolment keeps its invitation record. This one is used at once; its token was never shown to anyone.
  insert into public.institutional_invitations(school_id,academic_year_id,class_id,teacher_assignment_id,subject_program_id,
   recipient_user_id,invited_role,token_digest,issued_by,expires_at,used_at)
  values(v.school_id,v.year_id,p_class,p_assignment,v.program_id,pupil.person_id,'student',
   encode(sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),'hex'),p_actor,now()+interval '1 minute',now())
  returning id into v_invitation;
  insert into public.institutional_class_enrollments(school_id,academic_year_id,class_id,student_membership_id,student_id,
   invitation_id,teacher_assignment_id,subject_program_id,created_by)
  values(v.school_id,v.year_id,p_class,pupil.membership_id,pupil.person_id,v_invitation,p_assignment,v.program_id,p_actor)
  returning id into v_enrollment;
  insert into private.school_list_enrollments(enrollment_id,added_by) values(v_enrollment,p_actor);
  v_added:=v_added+1;
 end loop;
 return v_added;
end;
$function$;

-- What a pupil without open courses may know: the school's own decision for the running year, never a prepared one.
CREATE FUNCTION public.service_student_school_place_v1(p_student uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $function$
 select jsonb_build_object('schoolName',s.name,'yearLabel',y.label,'gradeNumber',g.grade_number,
  'gradeLabelHy',coalesce(g.label_hy,g.grade_number::text),'classLabel',coalesce(p.class_label,''),
  'gradeReady',g.id is null or exists(select 1 from public.subject_programs sp join public.subjects b on b.id=sp.subject_id
    where sp.grade_id=g.id and sp.status::text='published' and b.status::text='published'))
 from public.institutional_memberships m join public.schools s on s.id=m.school_id
 join public.academic_years y on y.school_id=m.school_id and y.status='active' and current_date between y.starts_on and y.ends_on
 left join private.school_pupil_places p on p.academic_year_id=y.id and p.membership_id=m.id
 left join public.grades g on g.id=p.grade_id
 where m.person_id=p_student and m.role='student' and m.status='active' and m.valid_from<=now()
  and (m.valid_to is null or m.valid_to>now())
 order by p.decided_at desc nulls last,m.valid_from desc,m.id limit 1;
$function$;

CREATE FUNCTION public.service_school_transfers_v1(p_actor uuid, p_school uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_transfer_unavailable'; end if;
 return jsonb_build_object(
  'outgoing',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'pupilName',coalesce(nullif(btrim(p.display_name),''),'Աշակերտ'),
     'schoolName',s.name,'reference',case when t.state='offered' then t.reference end,'status',t.state,
     'expiresAt',t.expires_at,'resolvedAt',t.resolved_at) order by t.offered_at desc,t.id)
    from (select x.*,case when x.status='offered' and x.expires_at<=now() then 'expired' else x.status end state
      from private.school_transfers x where x.from_school_id=p_school) t
    join public.institutional_memberships m on m.id=t.from_membership_id join public.profiles p on p.id=m.person_id
    join public.schools s on s.id=t.to_school_id
    where (t.state='offered' and m.status='active')
     or (t.state in('accepted','declined','expired') and coalesce(t.resolved_at,t.expires_at)>now()-interval '30 days')),'[]'::jsonb),
  -- The receiving school learns that an offer exists, and nothing about the pupil.
  'incoming',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'schoolName',s.name,'offeredAt',t.offered_at,'expiresAt',t.expires_at)
     order by t.offered_at,t.id) from private.school_transfers t join public.schools s on s.id=t.from_school_id
    join public.institutional_memberships m on m.id=t.from_membership_id and m.status='active'
    where t.to_school_id=p_school and t.status='offered' and t.expires_at>now()),'[]'::jsonb));
end;
$function$;

CREATE FUNCTION public.service_offer_school_transfer_v1(p_actor uuid, p_school uuid, p_membership uuid, p_school_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v_to public.schools%rowtype; v_reference text; v_id uuid;
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_transfer_unavailable'; end if;
 perform 1 from public.institutional_memberships where id=p_membership and school_id=p_school and role='student'
  and status='active' and valid_from<=now() and (valid_to is null or valid_to>now()) for update;
 if not found then raise exception 'school_transfer_unavailable'; end if;
 select * into v_to from public.schools where upper(btrim(school_code))=upper(btrim(p_school_code)) and id<>p_school;
 if not found then raise exception 'school_transfer_school_unknown'; end if;
 update private.school_transfers set status='expired',resolved_at=now()
  where from_membership_id=p_membership and status='offered' and expires_at<=now();
 if exists(select 1 from private.school_transfers where from_membership_id=p_membership and status='offered')
  then raise exception 'school_transfer_already_offered'; end if;
 -- Ten hexadecimal characters: easy to read out, and far too many to guess in ten tries.
 v_reference:=upper(left(encode(sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),'hex'),10));
 insert into private.school_transfers(reference,from_school_id,from_membership_id,to_school_id,offered_by,expires_at)
 values(v_reference,p_school,p_membership,v_to.id,p_actor,now()+interval '14 days') returning id into v_id;
 return jsonb_build_object('id',v_id,'reference',v_reference,'schoolName',v_to.name);
end;
$function$;

CREATE FUNCTION public.service_close_school_transfer_v1(p_actor uuid, p_school uuid, p_transfer uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v private.school_transfers%rowtype;
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_transfer_unavailable'; end if;
 select * into v from private.school_transfers where id=p_transfer and p_school in(from_school_id,to_school_id) for update;
 if not found or v.status<>'offered' or v.expires_at<=now() then raise exception 'school_transfer_unavailable'; end if;
 update private.school_transfers set status=case when p_school=v.from_school_id then 'cancelled' else 'declined' end,
  resolved_by=p_actor,resolved_at=now() where id=v.id;
 return true;
end;
$function$;

-- One transaction: the pupil leaves the first school and joins the second. Work and results stay with the first.
-- A wrong code is an answer, not an error, so that the count of tries is kept.
CREATE FUNCTION public.service_accept_school_transfer_v1(p_actor uuid, p_school uuid, p_transfer uuid, p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v private.school_transfers%rowtype; v_person uuid; v_member uuid; v_from uuid;
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_transfer_unavailable'; end if;
 perform private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);
 -- The pupil's place first, as everywhere else, then the offer.
 select from_membership_id into v_from from private.school_transfers where id=p_transfer and to_school_id=p_school;
 select person_id into v_person from public.institutional_memberships where id=v_from and status='active' for update;
 select * into v from private.school_transfers where id=p_transfer and to_school_id=p_school for update;
 if v_person is null or v.id is null or v.status<>'offered' or v.expires_at<=now() then raise exception 'school_transfer_unavailable'; end if;
 -- Two people take part, even when one person administers both schools.
 if v.offered_by is not distinct from p_actor or private.active_school_admin_14b(p_actor,v.from_school_id)
  then raise exception 'school_transfer_second_admin_required'; end if;
 if upper(regexp_replace(coalesce(p_reference,''),'[^0-9A-Za-z]','','g'))<>v.reference then
  update private.school_transfers set attempts=attempts+1,
   status=case when attempts>=9 then 'cancelled' else status end,
   resolved_at=case when attempts>=9 then now() end where id=v.id returning * into v;
  return jsonb_build_object('accepted',false,'open',v.status='offered');
 end if;
 update public.institutional_class_enrollments set status='ended',valid_to=greatest(now(),valid_from+interval '1 microsecond'),
  ended_by=v.offered_by,end_reason='transfer' where student_membership_id=v_from and status='active';
 update public.institutional_memberships set status='ended',valid_to=greatest(now(),valid_from+interval '1 microsecond'),
  ended_by=v.offered_by,end_reason='transfer' where id=v_from;
 select id into v_member from public.institutional_memberships where school_id=p_school and person_id=v_person and role='student'
  and status='active' and valid_from<=now() and (valid_to is null or valid_to>now()) order by valid_from desc limit 1;
 if v_member is null then
  insert into public.institutional_memberships(school_id,person_id,role,valid_from,status,created_by)
  values(p_school,v_person,'student',now(),'active',p_actor) returning id into v_member;
 end if;
 update private.school_transfers set status='accepted',to_membership_id=v_member,resolved_by=p_actor,resolved_at=now() where id=v.id;
 return jsonb_build_object('accepted',true,'membershipId',v_member,
  'pupilName',(select coalesce(nullif(btrim(display_name),''),'Աշակերտ') from public.profiles where id=v_person));
end;
$function$;

DO $rights$
DECLARE fn regprocedure;
BEGIN
 FOR fn IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname='private' AND p.proname IN ('keep_school_pupil_place','school_pupil_grade','previous_school_year',
    'school_year_is_open','school_pupil_names','school_list_class','school_list_choices'))
   OR (n.nspname='public' AND p.proname IN ('service_prepare_school_year_v1','service_school_pupils_v1','service_place_school_pupils_v1',
    'service_start_school_year_v1','service_class_pupil_choices_v1','service_add_class_pupils_v1','service_student_school_place_v1',
    'service_school_transfers_v1','service_offer_school_transfer_v1','service_close_school_transfer_v1','service_accept_school_transfer_v1'))
 LOOP
  EXECUTE format('ALTER FUNCTION %s OWNER TO postgres',fn);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',fn);
  IF fn::text LIKE '%service\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',fn); END IF;
 END LOOP;
END;
$rights$;

COMMIT;
