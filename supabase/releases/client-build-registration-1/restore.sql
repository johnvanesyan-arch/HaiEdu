-- Requires separate approval. Removes automatic registration; registered builds stay until they expire.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
DROP FUNCTION public.service_register_client_failure_build(text);
COMMIT;
