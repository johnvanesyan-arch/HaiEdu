-- Emergency restore only. Requires separate approval. Restore the previous Edge Functions first.
-- Refuses once a school has used any part of it, because removal would lose those decisions.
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
 IF EXISTS(SELECT 1 FROM private.school_pupil_places) OR EXISTS(SELECT 1 FROM private.school_pupil_place_history)
    OR EXISTS(SELECT 1 FROM private.school_transfers) OR EXISTS(SELECT 1 FROM private.school_list_enrollments)
    OR EXISTS(SELECT 1 FROM public.academic_years WHERE status='draft')
 THEN RAISE EXCEPTION 'school_years_restore_in_use'; END IF;
END;
$guard$;

DROP FUNCTION public.service_accept_school_transfer_v1(uuid,uuid,uuid,text);
DROP FUNCTION public.service_close_school_transfer_v1(uuid,uuid,uuid);
DROP FUNCTION public.service_offer_school_transfer_v1(uuid,uuid,uuid,text);
DROP FUNCTION public.service_school_transfers_v1(uuid,uuid);
DROP FUNCTION public.service_student_school_place_v1(uuid);
DROP FUNCTION public.service_add_class_pupils_v1(uuid,uuid,uuid,uuid[]);
DROP FUNCTION public.service_class_pupil_choices_v1(uuid,uuid,uuid);
DROP FUNCTION public.service_start_school_year_v1(uuid,uuid,uuid,integer);
DROP FUNCTION public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb);
DROP FUNCTION public.service_school_pupils_v1(uuid,uuid,uuid);
DROP FUNCTION public.service_prepare_school_year_v1(uuid,uuid,uuid,text,date,date);
DROP FUNCTION private.school_list_choices(uuid,uuid,uuid,uuid);
DROP FUNCTION private.school_list_class(uuid,uuid,uuid);
DROP FUNCTION private.school_pupil_names(uuid);
DROP FUNCTION private.school_year_is_open(public.academic_years);
DROP FUNCTION private.previous_school_year(uuid);
DROP FUNCTION private.school_pupil_grade(uuid,uuid);
DROP TABLE private.school_transfers,private.school_list_enrollments,private.school_pupil_place_history,private.school_pupil_places;
DROP FUNCTION private.keep_school_pupil_place();
COMMIT;
