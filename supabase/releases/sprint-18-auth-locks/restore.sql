-- Emergency restore only. Requires separate approval and a quiet window.
-- Returns to the original Sprint 18 lock conflict. Does not undo any user data.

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
 BEGIN
   LOCK TABLE private.ct_auth_transition_fence IN ACCESS EXCLUSIVE MODE NOWAIT;
 EXCEPTION WHEN lock_not_available THEN
   RAISE EXCEPTION 'auth_lock_install_busy' USING ERRCODE='55P03';
 END;
 IF EXISTS (SELECT FROM private.ct_auth_transition_fence)
    OR (SELECT relowner FROM pg_class WHERE oid='private.ct_auth_transition_fence'::regclass)<>'postgres'::regrole
 THEN RAISE EXCEPTION 'auth_lock_fence_changed'; END IF;
 FOR expected IN SELECT * FROM (VALUES
   ('private.ct_gate_programme(uuid,boolean)', 'f5e418324d47871c701728a203e0858452e1bf2dbe4e25d27c9647263a6bb531'),
   ('private.ct_writer_statement_guard()', '678008997df1de4f2a9beb46f6fbc61f9b49caea996f0aef1c7acb6f5c6314a0'),
   ('private.ct_writer_row_guard()', '4648908f1c8c7db07c1bc74ca19a528cb1640b05a0c49603a80b881abe49b2de'),
   ('private.ct_gate_auth(boolean)', 'a9102b1ee4e345a391b99d4940866c0c5081ef1fd713aac76560defd20669adb')
 ) AS pins(signature,body_hash) LOOP
   IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature)
       AND p.proowner='postgres'::regrole AND p.prosecdef AND 'search_path=""'=ANY(p.proconfig)
       AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=expected.body_hash)
   THEN RAISE EXCEPTION 'auth_lock_source_drift: %',expected.signature; END IF;
 END LOOP;

END;
$preflight$;

CREATE OR REPLACE FUNCTION private.ct_gate_programme(p_programme uuid,p_exclusive boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_key bigint; ct_ok boolean;
BEGIN
 IF p_programme IS NULL OR p_exclusive IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- The global key is acquired first even for direct internal programme calls.
 PERFORM private.ct_gate_global(false);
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
 PERFORM private.ct_gate_global(false);
 ct_permitted:=private.ct_footprint_guard(ct_relation,TG_OP,NULL,NULL,'statement');
 IF TG_OP='TRUNCATE' THEN PERFORM private.ct_gate_global(true); END IF;
 RETURN NULL;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_writer_row_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_old jsonb; ct_new jsonb;
 ct_old_scope uuid[]; ct_new_scope uuid[]; ct_scope uuid[]:=ARRAY[]::uuid[];
 ct_global boolean:=false; ct_permitted boolean; ct_programme uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN ct_old:=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN ct_new:=to_jsonb(NEW); END IF;
 -- BEFORE is validation-only, including this permission lookup in AFTER.
 -- Count/record AFTER effects only after final held-scope verification succeeds.
 ct_permitted:=private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'before');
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

DROP FUNCTION private.ct_gate_auth(boolean);
DROP TABLE private.ct_auth_transition_fence;
COMMIT;
