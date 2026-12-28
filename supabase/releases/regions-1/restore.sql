-- Emergency restore only. Requires separate approval. Restore the previous Edge Functions first.
-- Refuses once a region exists, because removal would lose it.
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
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-regions-v1',0))
 THEN RAISE EXCEPTION 'regions_install_busy' USING ERRCODE='55P03'; END IF;
 IF EXISTS(SELECT 1 FROM private.regions) OR EXISTS(SELECT 1 FROM private.region_reports) OR EXISTS(SELECT 1 FROM private.region_report_viewers)
 THEN RAISE EXCEPTION 'regions_restore_in_use'; END IF;
END;
$guard$;

DROP FUNCTION public.service_region_report_v1(uuid,uuid);
DROP FUNCTION public.service_regions_v1(uuid,text,jsonb);
DROP FUNCTION private.region_report_rows(integer,uuid,boolean);
DROP FUNCTION private.measure_regions();
DROP FUNCTION private.region_total_is_safe(bigint,bigint,bigint,bigint,bigint);
DROP FUNCTION private.region_report_year();
DROP FUNCTION private.region_school_year(date);
DROP TABLE private.region_report_totals,private.region_reports,private.region_report_viewers,private.region_schools,private.regions;
DROP FUNCTION private.keep_region_report();
COMMIT;
