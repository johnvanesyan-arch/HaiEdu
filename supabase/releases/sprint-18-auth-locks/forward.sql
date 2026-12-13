-- Post-Sprint 18 follow-on. Apply once, separately, under a quiet maintenance window.
-- No change to Auth roles, grants, tables or triggers. No content or data changes.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $preflight$
DECLARE
 expected record;
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'auth_lock_execution_profile_required'; END IF;
 -- Refuse an installer or an existing writer. Do not leave registry rows on install.
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'auth_lock_install_busy' USING ERRCODE='55P03'; END IF;
 IF to_regclass('private.ct_auth_transition_fence') IS NOT NULL
    OR to_regprocedure('private.ct_gate_auth(boolean)') IS NOT NULL
 THEN RAISE EXCEPTION 'auth_lock_already_present'; END IF;

 -- Pin the reviewed trigger bodies, lock protocol, firewall and all three APPLY callers.
 FOR expected IN SELECT * FROM (VALUES
  ('private.ct_writer_statement_guard()', '0679e115742aa31e5a7020c1f394a36010fda4d3a4c9e20db2f3be001531de2b'),
  ('private.ct_writer_row_guard()', '0648b2688d7c0791edcc9ef5581ac76c3da478c3ec86665118f7d66c1106e62e'),
  ('private.ct_gate_programme(uuid,boolean)', 'd5d5afcb81e1b0282e172df47b27383951b23b4ae21cef8593036b20c265d0f5'),
  ('private.ct_gate_global(boolean)', 'edad0ea4be081915993dcf49c9067a0326b9c4fa91590ca43f2c7277d22da119'),
  ('private.ct_gate_assert_programmes(uuid[])', '2c74b5992836dacad26a8d03bc5b6eb2c45135e4e4144de856743f352577d745'),
  ('private.ct_gate_attest(bigint,boolean)', '957c6b4dd937c848d9b41ae0c5a5da17725552f511601a46a3b690ddbaaf8bc7'),
  ('private.ct_footprint_guard(text,text,jsonb,jsonb,text)', '438c61d2b67efdeed77c24f4ca119f79d3709bc17a55d04902a502196179b973'),
  ('public.service_curriculum_transition(uuid,uuid,text,text,jsonb)', 'a387c82d59911b29f0e3a814916fbe25a1b41597c82fbba968289edfe3d13f3f'),
  ('public.service_curriculum_first_activation(uuid,uuid,text,text,jsonb)', '49a1504f58857ec31178c17ae88e5cb8db15543cf0050baa508d96a135a07813'),
  ('public.service_curriculum_promotion(uuid,uuid,text,text,jsonb)', '0b19b5dcb3a672830af90dd2ca89f9072665dc5abbac740e78006d4ee807b09f')
 ) AS pins(signature,body_hash) LOOP
   IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature)
       AND p.proowner='postgres'::regrole AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig)
       AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=expected.body_hash)
   THEN RAISE EXCEPTION 'auth_lock_source_drift: %',expected.signature; END IF;
 END LOOP;

 IF (SELECT count(*) FROM pg_class WHERE oid IN ('auth.users'::regclass,'auth.sessions'::regclass)
     AND relowner='supabase_auth_admin'::regrole) <> 2
    OR (SELECT count(*) FROM pg_trigger t WHERE t.tgrelid IN ('auth.users'::regclass,'auth.sessions'::regclass)
        AND NOT t.tgisinternal) <> 7
    OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND tgname='on_auth_user_created'
        AND tgtype=5 AND tgenabled='O' AND tgfoid='public.handle_new_user()'::regprocedure)
 THEN RAISE EXCEPTION 'auth_lock_managed_profile_drift'; END IF;
 FOR expected IN SELECT * FROM (VALUES
    ('000000_ct_gate_statement',62,'private.ct_writer_statement_guard()'),
    ('000000_ct_gate_before',31,'private.ct_writer_row_guard()'),
    ('zzzzzz_ct_gate_after',29,'private.ct_writer_row_guard()')
 ) AS guards(name,kind,signature) LOOP
   IF (SELECT count(*) FROM pg_trigger t WHERE t.tgname=expected.name AND t.tgtype=expected.kind
       AND t.tgfoid=expected.signature::regprocedure AND t.tgenabled='O' AND t.tgqual IS NULL
       AND t.tgnargs=0 AND t.tgattr=''::int2vector AND NOT t.tgisinternal
       AND t.tgrelid IN ('auth.users'::regclass,'auth.sessions'::regclass)) <> 2
     OR (SELECT count(*) FROM pg_trigger t WHERE t.tgname=expected.name AND t.tgtype=expected.kind
       AND t.tgfoid=expected.signature::regprocedure AND t.tgenabled='A' AND NOT t.tgisinternal) <> 103
   THEN RAISE EXCEPTION 'auth_lock_trigger_drift: %',expected.name; END IF;
 END LOOP;
END;
$preflight$;

-- A zero-row relation gives us two self-compatible but mutually conflicting
-- transaction lock modes. No Auth table lock or data access is needed here.
CREATE TABLE private.ct_auth_transition_fence (unused boolean CHECK (false));
ALTER TABLE private.ct_auth_transition_fence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ct_auth_transition_fence FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;

CREATE FUNCTION private.ct_gate_auth(p_restrict boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF p_restrict IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 BEGIN
   IF p_restrict THEN
     LOCK TABLE private.ct_auth_transition_fence IN SHARE MODE NOWAIT;
   ELSE
     LOCK TABLE private.ct_auth_transition_fence IN ROW EXCLUSIVE MODE NOWAIT;
   END IF;
 EXCEPTION WHEN lock_not_available THEN
   RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03';
 END;
 -- This key records the successful relation lock, never substitutes for it.
 PERFORM private.ct_gate_attest(hashtextextended('haiedu-ct-auth-fence-v1',0),p_restrict);
END;$function$;
REVOKE ALL ON FUNCTION private.ct_gate_auth(boolean) FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;

CREATE OR REPLACE FUNCTION private.ct_gate_programme(p_programme uuid,p_exclusive boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_key bigint; ct_ok boolean;
BEGIN
 IF p_programme IS NULL OR p_exclusive IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- The global key is acquired first even for direct internal programme calls.
 PERFORM private.ct_gate_global(false);
 -- Real APPLY callers exclude login writes but SHARE is compatible across programmes.
 IF p_exclusive THEN PERFORM private.ct_gate_auth(true); END IF;
 ct_key:=hashtextextended('haiedu-curriculum-transition-programme-writer-v1:'||p_programme::text,0);
 IF p_exclusive THEN ct_ok:=pg_try_advisory_xact_lock(ct_key);
 ELSE ct_ok:=pg_try_advisory_xact_lock_shared(ct_key); END IF;
 IF NOT ct_ok THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03'; END IF;
 PERFORM private.ct_gate_attest(ct_key,p_exclusive);
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_writer_statement_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_permitted boolean;
BEGIN
 IF TG_TABLE_SCHEMA='auth' AND TG_TABLE_NAME IN ('users','sessions') THEN
   -- Only these statements can consist entirely of sign-in or refresh writes.
   -- A row that changes anything else must also obtain the original global-X.
   IF TG_OP='UPDATE' OR (TG_TABLE_NAME='sessions' AND TG_OP='INSERT') THEN
     PERFORM private.ct_gate_auth(false);
   ELSE
     PERFORM private.ct_gate_global(false);
     PERFORM private.ct_gate_auth(true);
   END IF;
 ELSE
   PERFORM private.ct_gate_global(false);
 END IF;
 ct_permitted:=private.ct_footprint_guard(ct_relation,TG_OP,NULL,NULL,'statement');
 IF TG_OP='TRUNCATE' THEN PERFORM private.ct_gate_global(true); END IF;
 RETURN NULL;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_writer_row_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_old jsonb; ct_new jsonb;
 ct_old_scope uuid[]; ct_new_scope uuid[]; ct_scope uuid[]:=ARRAY[]::uuid[];
 ct_login boolean:=false; ct_auth_key bigint;
 ct_global boolean:=false; ct_permitted boolean; ct_programme uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN ct_old:=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN ct_new:=to_jsonb(NEW); END IF;
 -- BEFORE is validation-only, including this permission lookup in AFTER.
 -- Count/record AFTER effects only after final held-scope verification succeeds.
 ct_permitted:=private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'before');
 IF TG_TABLE_SCHEMA='auth' AND TG_TABLE_NAME IN ('users','sessions') THEN
   -- Compare complete rows minus an allowlist. New fields default to protected.
   -- BEFORE cannot read the new stored generated confirmed_at. Its source
   -- fields remain protected, and AFTER compares the generated value too.
   IF TG_TABLE_NAME='users' AND TG_OP='UPDATE' THEN
     ct_login:=(ct_old->'last_sign_in_at' IS DISTINCT FROM ct_new->'last_sign_in_at'
                OR ct_old->'updated_at' IS DISTINCT FROM ct_new->'updated_at')
       AND (ct_old - ARRAY['last_sign_in_at','updated_at','confirmed_at'])
         =(ct_new - ARRAY['last_sign_in_at','updated_at','confirmed_at'])
       AND (TG_WHEN='BEFORE' OR ct_old->'confirmed_at' IS NOT DISTINCT FROM ct_new->'confirmed_at');
   ELSIF TG_TABLE_NAME='sessions' AND TG_OP='INSERT' THEN
     ct_login:=coalesce(ct_new->>'aal'='aal1',false) AND ct_new->>'factor_id' IS NULL;
   ELSIF TG_TABLE_NAME='sessions' AND TG_OP='UPDATE' THEN
     ct_login:=(ct_old->'refreshed_at' IS DISTINCT FROM ct_new->'refreshed_at'
                OR ct_old->'updated_at' IS DISTINCT FROM ct_new->'updated_at')
       AND (ct_old - ARRAY['refreshed_at','updated_at','user_agent','ip'])
         =(ct_new - ARRAY['refreshed_at','updated_at','user_agent','ip']);
   END IF;
   IF TG_WHEN='BEFORE' THEN
     IF NOT ct_login THEN
       PERFORM private.ct_gate_global(true);
       PERFORM private.ct_gate_auth(true);
     END IF;
   ELSE
     -- Never widen scope in AFTER. A late trigger changing authority must
     -- prove the stronger locks were already acquired by this transaction.
     ct_auth_key:=hashtextextended('haiedu-ct-auth-fence-v1',0);
     IF NOT EXISTS (SELECT FROM private.ct_gate_registry g
        WHERE g.backend_pid=pg_backend_pid() AND g.transaction_id=txid_current()
          AND (ct_auth_key=ANY(g.exclusive_keys) OR (ct_login AND ct_auth_key=ANY(g.shared_keys))))
     THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
     IF NOT ct_login THEN PERFORM private.ct_gate_assert_programmes(NULL::uuid[]); END IF;
     PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'after');
   END IF;
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 -- Learner-wide coordination resources are fenced by their actual person key,
 -- not guessed programme affiliation. The own-APPLY firewall above always
 -- wins; an APPLY transaction cannot use this ordinary-writer exception.
 IF private.ct_learner_resource_guard(ct_relation,TG_OP,ct_old,ct_new,
     CASE WHEN TG_WHEN='BEFORE' THEN 'before' ELSE 'after' END) THEN
   IF TG_WHEN='AFTER' THEN
     PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'after');
   END IF;
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP<>'INSERT' THEN
   ct_old_scope:=private.ct_row_programmes(ct_relation,ct_old);
   IF ct_old_scope IS NULL THEN ct_global:=true; ELSE ct_scope:=ct_scope||ct_old_scope; END IF;
 END IF;
 IF TG_OP<>'DELETE' THEN
   ct_new_scope:=private.ct_row_programmes(ct_relation,ct_new);
   IF ct_new_scope IS NULL THEN ct_global:=true; ELSE ct_scope:=ct_scope||ct_new_scope; END IF;
 END IF;
 -- Only these reviewed native leaves may be invalidated by an ordinary B
 -- operation. They are never ownership parents and have no incoming FKs or
 -- other row triggers; install-time checks below fail on such future drift.
 -- Unknown leaf provenance still requires global-X; APPLY's firewall is first.
 IF NOT coalesce(ct_permitted,false) AND ((TG_OP='DELETE' AND ct_relation NOT IN
   ('private.teacher_feedback_drafts','public.learning_response_drafts')) OR
   (TG_OP='UPDATE' AND private.ct_routing_changed(ct_relation,ct_old,ct_new)
     AND NOT private.ct_answer_link_update_safe(ct_relation,ct_old,ct_new)))
 THEN ct_global:=true; END IF;
 SELECT array_agg(DISTINCT p ORDER BY p) INTO ct_scope FROM unnest(ct_scope) p;
 IF coalesce(cardinality(ct_scope),0)=0 THEN ct_global:=true; END IF;
 IF TG_WHEN='BEFORE' THEN
   IF ct_global THEN PERFORM private.ct_gate_global(true);
   ELSE
     FOREACH ct_programme IN ARRAY ct_scope LOOP PERFORM private.ct_gate_programme(ct_programme,false); END LOOP;
   END IF;
 ELSE
   -- Verification only: NEVER acquire a newly stamped scope after validation.
   PERFORM private.ct_gate_assert_programmes(CASE WHEN ct_global THEN NULL::uuid[] ELSE ct_scope END);
   PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'after');
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;$function$;

COMMIT;
