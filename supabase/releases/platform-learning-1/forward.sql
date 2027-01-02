-- Apply once, separately, with John's approval, before deploying get-admin-dashboard.
-- One read for the master admin's Home and school list: how many pupils of each school started work this year,
-- when the school last worked, and how many pupils worked in each of the last eight weeks.
-- Totals only: no name, pupil or result leaves the database. Adds one function; changes no table, released function or data.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'platform_learning_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'platform_learning_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

-- p_schools null: every school, the platform total and the weeks. Otherwise only the named schools.
CREATE FUNCTION public.service_platform_learning_v1(p_actor uuid, p_schools uuid[] DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' SET timezone = 'UTC' AS $function$
declare v_schools jsonb; v_total jsonb; v_weeks jsonb; v_week date:=date_trunc('week',now() at time zone 'Asia/Yerevan')::date;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin' and account_status='active')
  then raise exception 'admin_required'; end if;
 -- The same pupils and the same work as on the school's own Results page for its current year.
 with years as (
  select distinct on (y.school_id) y.id,y.school_id,y.starts_on,y.ends_on from public.academic_years y
  where y.status='active' and (p_schools is null or y.school_id=any(p_schools)) order by y.school_id,y.starts_on desc,y.id
 ), places as (
  select e.*,y.starts_on,y.ends_on from public.institutional_class_enrollments e
  join years y on y.id=e.academic_year_id and y.school_id=e.school_id
  where e.status in('active','ended') and e.valid_from::date<=y.ends_on and (e.valid_to is null or e.valid_to::date>=y.starts_on)
 ), work as materialized (
  select p.school_id,p.student_id,max(greatest(l.started_at,l.completed_at)) last_at from places p
  join public.learning_sessions l on l.institutional_class_enrollment_id=p.id and l.student_id=p.student_id
   and l.school_id=p.school_id and l.academic_year_id=p.academic_year_id and l.class_id=p.class_id
   and l.teacher_assignment_id=p.teacher_assignment_id and l.subject_program_id=p.subject_program_id and l.academic_context_status='exact'
  group by p.school_id,p.student_id
 ), pupils as (select distinct school_id,student_id from places
 ), by_school as (
  select y.school_id,(select count(*) from pupils p where p.school_id=y.school_id) pupils,
   count(w.student_id) active,max(w.last_at) last_at,
   -- A school is quiet only while its year runs and it has pupils who could work.
   current_date between y.starts_on and y.ends_on and exists(select 1 from pupils p where p.school_id=y.school_id)
    and coalesce(max(w.last_at)<now()-interval '7 days',true) quiet
  from years y left join work w on w.school_id=y.school_id group by y.school_id,y.starts_on,y.ends_on
 )
 select coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'pupils',b.pupils,'active',b.active,
   'lastActivityAt',b.last_at,'quiet',coalesce(b.quiet,false)) order by s.name,s.id)
   from public.schools s left join by_school b on b.school_id=s.id where p_schools is null or s.id=any(p_schools)),'[]'::jsonb),
  jsonb_build_object('pupils',(select count(distinct student_id) from pupils),'active',(select count(distinct student_id) from work))
 into v_schools,v_total;
 if p_schools is not null then return jsonb_build_object('schools',v_schools); end if;

 -- Weeks run from Monday in Armenia. A pupil counts once in every week in which a piece of work was started or finished.
 with weeks as (select (v_week-7*n)::date starts_on from generate_series(0,7) n
 ), moments as (
  select l.student_id,m.at from public.learning_sessions l cross join lateral (values(l.started_at),(l.completed_at)) m(at)
  where l.academic_context_status='exact'
   and greatest(l.started_at,l.completed_at)>=((v_week-49)::timestamp at time zone 'Asia/Yerevan')
 ), worked as (
  select distinct date_trunc('week',at at time zone 'Asia/Yerevan')::date starts_on,student_id from moments where at is not null
 )
 select jsonb_agg(jsonb_build_object('startsOn',w.starts_on,'pupils',(select count(*) from worked d where d.starts_on=w.starts_on)) order by w.starts_on)
 into v_weeks from weeks w;
 return jsonb_build_object('schools',v_schools,'total',v_total,'weeks',v_weeks);
end;
$function$;

ALTER FUNCTION public.service_platform_learning_v1(uuid,uuid[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.service_platform_learning_v1(uuid,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_platform_learning_v1(uuid,uuid[]) TO service_role;

COMMIT;
