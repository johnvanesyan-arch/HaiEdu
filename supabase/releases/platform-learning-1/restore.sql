-- Emergency restore only. Requires separate approval. It holds no data, so nothing is lost:
-- the master admin's pages then say that these numbers are unavailable.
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

DROP FUNCTION public.service_platform_learning_v1(uuid,uuid[]);
COMMIT;
