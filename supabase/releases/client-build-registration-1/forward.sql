-- Lets the monitoring job register the page build that is live, for 30 days.
-- Adds one function. No table, row, existing function or browser access changes.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
 THEN RAISE EXCEPTION 'client_build_registration_execution_profile_required'; END IF;
 IF to_regclass('private.client_failure_builds') IS NULL
  OR to_regprocedure('public.service_register_client_failure_build(text)') IS NOT NULL
 THEN RAISE EXCEPTION 'client_build_registration_unexpected_state'; END IF;
END;
$guard$;

CREATE FUNCTION public.service_register_client_failure_build(p_build text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET lock_timeout TO '1s' AS $function$
begin
 if p_build is null or p_build !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
 -- A ceiling for a leaked key. Renewing a build that is already listed always works.
 if not exists(select 1 from private.client_failure_builds where build_id=p_build)
  and (select count(*) from private.client_failure_builds)>=200 then return 'limited'; end if;
 insert into private.client_failure_builds(build_id,expires_at) values(p_build,clock_timestamp()+interval '30 days')
 on conflict(build_id) do update set expires_at=greatest(private.client_failure_builds.expires_at,excluded.expires_at);
 return 'registered';
end;
$function$;
REVOKE ALL ON FUNCTION public.service_register_client_failure_build(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.service_register_client_failure_build(text) TO service_role;

DO $check$
BEGIN
 IF has_function_privilege('anon','public.service_register_client_failure_build(text)','EXECUTE')
  OR has_function_privilege('authenticated','public.service_register_client_failure_build(text)','EXECUTE')
  OR NOT has_function_privilege('service_role','public.service_register_client_failure_build(text)','EXECUTE')
 THEN RAISE EXCEPTION 'client_build_registration_access_wrong'; END IF;
END;
$check$;
COMMIT;
