-- Apply once, separately, with John's approval, before deploying the matching functions.
-- Sprint 26, rebuilt on the live school years:
-- 1. The master admin groups schools into regions, and can rename a region or move a school.
-- 2. The master admin lets a school's admin read the yearly report of its region, or of the whole country.
-- 3. The yearly report holds rounded totals only. A total that could reveal one school or pupil is never stored.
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
 THEN RAISE EXCEPTION 'regions_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'regions_install_busy' USING ERRCODE='55P03'; END IF;
 IF to_regprocedure('private.active_school_admin_14b(uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'regions_source_drift'; END IF;
END;
$guard$;

CREATE TABLE private.regions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND name = btrim(name)),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX regions_name_idx ON private.regions (lower(name));
CREATE INDEX regions_created_by_idx ON private.regions (created_by);

-- A school belongs to one region at most. A region gives no access to a school, a class or a pupil.
CREATE TABLE private.region_schools (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  region_id uuid NOT NULL REFERENCES private.regions(id) ON DELETE RESTRICT,
  linked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  linked_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX region_schools_region_idx ON private.region_schools (region_id);
CREATE INDEX region_schools_linked_by_idx ON private.region_schools (linked_by);

-- Who may read the yearly report. No region means the whole country. It ends with the membership it was given to.
CREATE TABLE private.region_report_viewers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id uuid NOT NULL,
  school_id uuid NOT NULL,
  region_id uuid REFERENCES private.regions(id) ON DELETE RESTRICT,
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  revoked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  CHECK (expires_at > granted_at AND expires_at <= granted_at + interval '8784 hours'),
  FOREIGN KEY (membership_id, school_id) REFERENCES public.institutional_memberships(id, school_id) ON DELETE CASCADE
);
CREATE INDEX region_report_viewers_membership_idx ON private.region_report_viewers (membership_id, school_id);
CREATE INDEX region_report_viewers_region_idx ON private.region_report_viewers (region_id);
CREATE INDEX region_report_viewers_granted_by_idx ON private.region_report_viewers (granted_by);
CREATE INDEX region_report_viewers_revoked_by_idx ON private.region_report_viewers (revoked_by);

-- One report for each school year. Publishing twice would let someone subtract one report from the other.
CREATE TABLE private.region_reports (
  start_year integer PRIMARY KEY CHECK (start_year BETWEEN 2000 AND 2199),
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX region_reports_published_by_idx ON private.region_reports (published_by);

-- The row without a region is the whole country. Empty numbers mean that the group was too small to show.
CREATE TABLE private.region_report_totals (
  start_year integer NOT NULL REFERENCES private.region_reports(start_year) ON DELETE RESTRICT,
  region_id uuid REFERENCES private.regions(id) ON DELETE RESTRICT,
  region_name text,
  schools integer,
  pupils integer,
  participation integer,
  UNIQUE NULLS NOT DISTINCT (start_year, region_id),
  CHECK ((region_id IS NULL) = (region_name IS NULL)),
  CHECK ((schools IS NULL AND pupils IS NULL AND participation IS NULL)
      OR (schools >= 3 AND pupils >= 20 AND pupils % 5 = 0
          AND participation BETWEEN 0 AND 100 AND participation % 5 = 0
          AND schools IS NOT NULL AND pupils IS NOT NULL AND participation IS NOT NULL))
);
CREATE INDEX region_report_totals_region_idx ON private.region_report_totals (region_id);

ALTER TABLE private.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.region_schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.region_report_viewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.region_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.region_report_totals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.regions,private.region_schools,private.region_report_viewers,
  private.region_reports,private.region_report_totals FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.keep_region_report()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $function$
begin
 -- Only the link to a deleted publisher's account may change.
 if tg_table_name='region_reports' and tg_op='UPDATE' then
  if new.published_by is null and (new.start_year,new.published_at) is not distinct from (old.start_year,old.published_at) then return new; end if;
 end if;
 raise exception 'region_report_fixed';
end;
$function$;
CREATE TRIGGER keep_region_report BEFORE UPDATE OR DELETE ON private.region_reports
  FOR EACH ROW EXECUTE FUNCTION private.keep_region_report();
CREATE TRIGGER keep_region_report_totals BEFORE UPDATE OR DELETE ON private.region_report_totals
  FOR EACH ROW EXECUTE FUNCTION private.keep_region_report();

-- A school year is named by the autumn it belongs to. One that starts between January and June began late.
CREATE FUNCTION private.region_school_year(p_start date)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $function$
 select extract(year from p_start)::integer-case when extract(month from p_start)<7 then 1 else 0 end;
$function$;

-- The year most schools are in today, by their own dates; the earlier one when equal. The calendar alone would let
-- the same school year be published twice, under two names.
CREATE FUNCTION private.region_report_year()
RETURNS integer LANGUAGE sql STABLE SET search_path = '' SET timezone = 'UTC' AS $function$
 select coalesce((select private.region_school_year(starts_on) from public.academic_years
   where status='active' and current_date between starts_on and ends_on group by 1 order by count(*) desc,1 limit 1),
  private.region_school_year(current_date));
$function$;

-- Someone who knows every number of one school must still learn nothing about a few pupils of the others.
CREATE FUNCTION private.region_total_is_safe(p_schools bigint, p_pupils bigint, p_active bigint, p_top_active bigint, p_top_inactive bigint)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $function$
 select coalesce(p_schools>=3 and p_pupils>=20 and p_active-p_top_active>=5 and p_pupils-p_active-p_top_inactive>=5,false);
$function$;

-- Pupils in a class of the reported year, while it is running, and how many of them started at least one piece of work.
-- The same two numbers as on the school's own Results page. A pupil who changed school counts once, in the latest school.
CREATE FUNCTION private.measure_regions()
RETURNS TABLE(region_id uuid, region_name text, schools bigint, pupils bigint, active bigint, safe boolean)
LANGUAGE sql STABLE SET search_path = '' SET timezone = 'UTC' AS $function$
 with years as (
  select id,school_id,starts_on,ends_on from public.academic_years
  where status='active' and current_date between starts_on and ends_on
   and private.region_school_year(starts_on)=(select private.region_report_year())
 ), places as (
  select e.id,e.student_id,e.school_id,e.academic_year_id,e.status,e.valid_from from public.institutional_class_enrollments e
  join years y on y.id=e.academic_year_id and y.school_id=e.school_id
  where e.status in('active','ended') and e.valid_from::date<=y.ends_on and (e.valid_to is null or e.valid_to::date>=y.starts_on)
 ), pupils as materialized (
  select distinct on (p.student_id) p.student_id,p.school_id from places p
  order by p.student_id,(p.status='active') desc,p.valid_from desc,p.id
), workers as materialized (
  select distinct p.student_id from places p
  join public.learning_sessions l on l.institutional_class_enrollment_id=p.id and l.student_id=p.student_id
   and l.school_id=p.school_id and l.academic_year_id=p.academic_year_id and l.academic_context_status='exact'
 ), by_school as (
  select r.region_id,p.school_id,count(*) n,count(w.student_id) active from pupils p
  left join private.region_schools r on r.school_id=p.school_id left join workers w on w.student_id=p.student_id
  group by r.region_id,p.school_id
 ), by_region as (
  select b.region_id,count(*) schools,sum(b.n)::bigint n,sum(b.active)::bigint active,max(b.active) top_active,max(b.n-b.active) top_inactive,
   -- Schools without a region count for the country only, as one more group that is not shown.
   b.region_id is not null and private.region_total_is_safe(count(*),sum(b.n)::bigint,sum(b.active)::bigint,max(b.active),max(b.n-b.active)) safe
  from by_school b group by b.region_id
 )
 select g.id,g.name,coalesce(b.schools,0),coalesce(b.n,0),coalesce(b.active,0),coalesce(b.safe,false)
 from private.regions g left join by_region b on b.region_id=g.id
 union all
 -- The country minus the regions shown is the hidden regions together, so they must be safe together too.
 select null,null,coalesce(sum(schools),0)::bigint,coalesce(sum(n),0)::bigint,coalesce(sum(active),0)::bigint,
  coalesce(bool_and(safe) or private.region_total_is_safe(
   (sum(schools) filter(where not safe))::bigint,(sum(n) filter(where not safe))::bigint,(sum(active) filter(where not safe))::bigint,
   max(top_active) filter(where not safe),max(top_inactive) filter(where not safe)),false) from by_region;
$function$;

CREATE FUNCTION private.region_report_rows(p_year integer, p_region uuid, p_country boolean)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('regionId',region_id,'name',region_name,'schools',schools,'pupils',pupils,
  'participation',participation) order by region_name nulls first),'[]'::jsonb)
 from private.region_report_totals where start_year=p_year and (p_country or region_id=p_region);
$function$;

CREATE FUNCTION public.service_regions_v1(p_actor uuid, p_action text, p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare
 v_region uuid:=(p_input->>'regionId')::uuid; v_school uuid:=(p_input->>'schoolId')::uuid;
 v_member uuid:=(p_input->>'membershipId')::uuid; v_viewer uuid:=(p_input->>'viewerId')::uuid;
 v_page integer:=greatest(coalesce((p_input->>'page')::integer,1),1); v_days integer:=(p_input->>'days')::integer;
 v_search text:=lower(btrim(coalesce(p_input->>'search','')));
 v_name text:=regexp_replace(btrim(coalesce(p_input->>'name','')),'\s+',' ','g');
 v_year integer:=private.region_report_year(); v_old uuid; v_until timestamptz; v_action text; v_target text; v_details jsonb:='{}'; v_answer jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin' and account_status='active')
  then raise exception 'admin_required'; end if;

 if p_action='overview' then
  return jsonb_build_object('year',v_year,
   'regions',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,
      'schools',(select count(*) from private.region_schools s where s.region_id=g.id)) order by g.name) from private.regions g),'[]'::jsonb),
   'report',(select jsonb_build_object('year',r.start_year,'publishedAt',r.published_at,'rows',private.region_report_rows(r.start_year,null,true))
     from private.region_reports r order by r.start_year desc limit 1));
 elsif p_action='schools' then
  -- Without a region: the schools that no region holds yet.
  if v_region is not null and not exists(select 1 from private.regions where id=v_region) then raise exception 'region_unavailable'; end if;
  return (with found as (
    select s.id,s.name,s.school_code from public.schools s left join private.region_schools r on r.school_id=s.id
    where r.region_id is not distinct from v_region
     and (v_search='' or strpos(lower(s.name),v_search)>0 or strpos(lower(s.school_code),v_search)>0)
   -- Moving the last school off the last page shows the page before it.
   ), pages as (select count(*) total,least(v_page,greatest(ceil(count(*)/20.0),1))::integer page from found)
   select jsonb_build_object('page',n.page,'pageSize',20,'total',n.total,
    'schools',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'schoolCode',f.school_code) order by f.name,f.id)
     from (select * from found order by name,id limit 20 offset (n.page-1)*20) f),'[]'::jsonb)) from pages n);
 elsif p_action='region' then
  return (select jsonb_build_object('id',g.id,'name',g.name,
    'removable',not exists(select 1 from private.region_schools s where s.region_id=g.id)
      and not exists(select 1 from private.region_report_totals t where t.region_id=g.id),
    'viewers',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'membershipId',v.membership_id,'name',p.display_name,'schoolName',s.name,
       'country',v.region_id is null,'expiresAt',v.expires_at) order by s.name,p.display_name,v.id)
      from private.region_report_viewers v join private.region_schools r on r.school_id=v.school_id and r.region_id=g.id
      join public.institutional_memberships m on m.id=v.membership_id join public.profiles p on p.id=m.person_id
      join public.schools s on s.id=v.school_id where v.revoked_at is null and v.expires_at>now()),'[]'::jsonb),
    'candidates',coalesce((select jsonb_agg(jsonb_build_object('membershipId',c.id,'name',c.display_name,'schoolName',c.name) order by c.name,c.display_name,c.id)
      from (select m.id,p.display_name,s.name from private.region_schools r join public.schools s on s.id=r.school_id
       join public.institutional_memberships m on m.school_id=s.id and m.role='school_admin'
       join public.profiles p on p.id=m.person_id
       where r.region_id=g.id and m.status='active' and private.active_school_admin_14b(m.person_id,m.school_id)
        and m.valid_from<=now() and (m.valid_to is null or m.valid_to>now())
        and not exists(select 1 from private.region_report_viewers v where v.membership_id=m.id and v.revoked_at is null and v.expires_at>now())
       order by s.name,p.display_name,m.id limit 300) c),'[]'::jsonb))
   from private.regions g where g.id=v_region);
 elsif p_action='preview' then
  return jsonb_build_object('year',v_year,'published',exists(select 1 from private.region_reports where start_year=v_year),
   'rows',(select jsonb_agg(jsonb_build_object('regionId',x.region_id,'name',x.region_name,'schools',x.schools,'pupils',x.pupils,'shown',x.safe)
     order by x.region_name nulls first) from private.measure_regions() x));
 end if;

 -- One change at a time, so that two open pages cannot contradict each other.
 perform pg_advisory_xact_lock(hashtextextended('haiedu-regions-v1',0));
 if p_action in('create','rename') then
  if length(v_name) not between 1 and 80 or v_name~'[[:cntrl:]]' then raise exception 'region_name_invalid'; end if;
  if exists(select 1 from private.regions where lower(name)=lower(v_name) and id is distinct from v_region) then raise exception 'region_name_taken'; end if;
  if p_action='create' then
   if (select count(*) from private.regions)>=100 then raise exception 'region_limit'; end if;
   insert into private.regions(name,created_by) values(v_name,p_actor) returning id into v_region;
  else
   select name into v_target from private.regions where id=v_region for update;
   if not found then raise exception 'region_unavailable'; end if;
   update private.regions set name=v_name where id=v_region;
   v_details:=jsonb_build_object('oldName',v_target);
  end if;
  v_action:=case p_action when 'create' then 'admin.region_created' else 'admin.region_renamed' end;
  v_target:=v_region::text; v_details:=v_details||jsonb_build_object('name',v_name); v_answer:=jsonb_build_object('regionId',v_region);
 elsif p_action='remove' then
  select name into v_name from private.regions where id=v_region for update;
  if not found then raise exception 'region_unavailable'; end if;
  if exists(select 1 from private.region_schools where region_id=v_region) or exists(select 1 from private.region_report_totals where region_id=v_region)
   then raise exception 'region_in_use'; end if;
  -- Only ended access can still name an empty region.
  delete from private.region_report_viewers where region_id=v_region;
  delete from private.regions where id=v_region;
  v_action:='admin.region_removed'; v_target:=v_region::text; v_details:=jsonb_build_object('name',v_name); v_answer:=jsonb_build_object('removed',true);
 elsif p_action='set_school' then
  if not exists(select 1 from public.schools where id=v_school) then raise exception 'region_school_unavailable'; end if;
  if v_region is not null and not exists(select 1 from private.regions where id=v_region) then raise exception 'region_unavailable'; end if;
  select region_id into v_old from private.region_schools where school_id=v_school for update;
  if v_old is not distinct from v_region then return jsonb_build_object('changed',false); end if;
  if v_region is null then delete from private.region_schools where school_id=v_school;
  else insert into private.region_schools(school_id,region_id,linked_by) values(v_school,v_region,p_actor)
   on conflict(school_id) do update set region_id=excluded.region_id,linked_by=excluded.linked_by,linked_at=clock_timestamp(); end if;
  -- Leaving a region ends the access its admins had. Only a whole-country permission moves along with the school.
  update private.region_report_viewers set revoked_at=clock_timestamp(),revoked_by=p_actor
   where school_id=v_school and revoked_at is null and (region_id is not null or v_region is null);
  v_action:='admin.region_school_changed'; v_target:=v_school::text;
  v_details:=jsonb_build_object('school',(select name from public.schools where id=v_school),
   'from',(select name from private.regions where id=v_old),'to',(select name from private.regions where id=v_region));
  v_answer:=jsonb_build_object('changed',true);
 elsif p_action='grant' then
  if v_days is null or v_days not in(30,90,365) then raise exception 'region_viewer_unavailable'; end if;
  select m.school_id,r.region_id,m.person_id,least(clock_timestamp()+make_interval(days=>v_days),m.valid_to) into v_school,v_old,v_viewer,v_until
   from public.institutional_memberships m join private.region_schools r on r.school_id=m.school_id
   where m.id=v_member and m.role='school_admin' and m.status='active' and m.valid_from<=now() and (m.valid_to is null or m.valid_to>now())
   for share of m;
  if not found or not private.active_school_admin_14b(v_viewer,v_school) then raise exception 'region_viewer_unavailable'; end if;
  if exists(select 1 from private.region_report_viewers where membership_id=v_member and revoked_at is null and expires_at>now())
   then raise exception 'region_viewer_exists'; end if;
  insert into private.region_report_viewers(membership_id,school_id,region_id,granted_by,expires_at)
   values(v_member,v_school,case when (p_input->>'country')::boolean then null else v_old end,p_actor,v_until);
  v_action:='admin.region_viewer_added'; v_target:=v_member::text;
  v_details:=jsonb_build_object('country',coalesce((p_input->>'country')::boolean,false),'expiresAt',v_until);
  v_answer:=jsonb_build_object('expiresAt',v_until);
 elsif p_action='revoke' then
  update private.region_report_viewers set revoked_at=clock_timestamp(),revoked_by=p_actor
   where id=v_viewer and revoked_at is null returning membership_id into v_member;
  if not found then raise exception 'region_viewer_unavailable'; end if;
  v_action:='admin.region_viewer_removed'; v_target:=v_member::text; v_answer:=jsonb_build_object('revoked',true);
  select person_id into v_viewer from public.institutional_memberships where id=v_member;
 elsif p_action='publish' then
  -- The page names the year it showed, so a page left open cannot publish another year.
  if (p_input->>'year')::integer is distinct from v_year then raise exception 'region_report_changed'; end if;
  if exists(select 1 from private.region_reports where start_year=v_year) then raise exception 'region_report_exists'; end if;
  insert into private.region_reports(start_year,published_by) values(v_year,p_actor);
  insert into private.region_report_totals(start_year,region_id,region_name,schools,pupils,participation)
   select v_year,x.region_id,x.region_name,case when x.safe then x.schools end,case when x.safe then round(x.pupils/5.0)*5 end,
    case when x.safe then round(20.0*x.active/x.pupils)*5 end from private.measure_regions() x;
  -- A report without one number would use up the year for nothing.
  if not exists(select 1 from private.region_report_totals where start_year=v_year and pupils is not null) then raise exception 'region_report_empty'; end if;
  v_action:='admin.region_report_published'; v_target:=v_year::text; v_answer:=jsonb_build_object('year',v_year);
 else raise exception 'region_action_unknown';
 end if;
 insert into public.security_audit_log(actor_user_id,actor_role,action,outcome,target_user_id,target_type,target_key,details)
 values(p_actor,'admin',v_action,'success',case when p_action in('grant','revoke') then v_viewer end,'region',v_target,v_details);
 return v_answer;
end;
$function$;

-- What one school admin may read: totals only, and only while the permission and the membership both last.
CREATE FUNCTION public.service_region_report_v1(p_actor uuid, p_school uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
declare v private.region_report_viewers%rowtype; v_report private.region_reports%rowtype;
begin
 if not private.active_school_admin_14b(p_actor,p_school) then raise exception 'school_year_unavailable'; end if;
 select g.* into v from private.region_report_viewers g
  join public.institutional_memberships m on m.id=g.membership_id and m.person_id=p_actor and m.role='school_admin' and m.status='active'
   and m.valid_from<=now() and (m.valid_to is null or m.valid_to>now())
  join private.region_schools r on r.school_id=g.school_id and (g.region_id is null or g.region_id=r.region_id)
  where g.school_id=p_school and g.revoked_at is null and g.expires_at>now() order by g.region_id nulls first,g.granted_at limit 1;
 if not found then return jsonb_build_object('access',false); end if;
 select * into v_report from private.region_reports order by start_year desc limit 1;
 return jsonb_build_object('access',true,'country',v.region_id is null,'expiresAt',v.expires_at,
  'regionName',(select name from private.regions where id=v.region_id),'year',v_report.start_year,'publishedAt',v_report.published_at,
  'rows',case when v_report.start_year is null then '[]'::jsonb else private.region_report_rows(v_report.start_year,v.region_id,v.region_id is null) end);
end;
$function$;

DO $rights$
DECLARE fn regprocedure;
BEGIN
 FOR fn IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname='private' AND p.proname IN ('keep_region_report','region_school_year','region_report_year','region_total_is_safe','measure_regions','region_report_rows'))
   OR (n.nspname='public' AND p.proname IN ('service_regions_v1','service_region_report_v1'))
 LOOP
  EXECUTE format('ALTER FUNCTION %s OWNER TO postgres',fn);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',fn);
  IF fn::text LIKE '%service\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',fn); END IF;
 END LOOP;
END;
$rights$;

COMMIT;
