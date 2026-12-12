-- LOCAL PROPOSAL ONLY. Install after the pinned curriculum transition candidate.
-- No response, guide, learner, model or curriculum data is changed on install.
-- Only an exact pre-answer policy boolean enables the new refusal.

DO $existing_empty_draft_helper$
DECLARE eh_helper pg_catalog.pg_proc%rowtype; eh_oid oid;
BEGIN
 eh_oid:=to_regprocedure('private.learning_response_draft_is_blank(text,jsonb,jsonb)');
 IF eh_oid IS NULL THEN RETURN; END IF;
 SELECT * INTO eh_helper FROM pg_catalog.pg_proc WHERE oid=eh_oid;
 IF encode(sha256(convert_to(eh_helper.prosrc,'UTF8')),'hex') IS DISTINCT FROM '@@HELPER_BODY_SHA256@@'
   OR pg_get_userbyid(eh_helper.proowner)<>'postgres'
   OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=eh_helper.prolang)<>'plpgsql'
   OR eh_helper.prosecdef OR eh_helper.proisstrict OR eh_helper.proleakproof
   OR eh_helper.provolatile<>'i' OR eh_helper.proparallel<>'u'
   OR eh_helper.proretset OR eh_helper.prokind<>'f' OR eh_helper.prorettype<>'boolean'::regtype
   OR eh_helper.pronargs<>3 OR eh_helper.proargtypes[0]<>'text'::regtype
   OR eh_helper.proargtypes[1]<>'jsonb'::regtype OR eh_helper.proargtypes[2]<>'jsonb'::regtype
   OR eh_helper.proargnames IS DISTINCT FROM ARRAY['p_kind','p_definition','p_response']::text[]
   OR eh_helper.proargmodes IS NOT NULL OR eh_helper.proallargtypes IS NOT NULL
   OR eh_helper.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
   OR eh_helper.pronargdefaults<>0 OR eh_helper.provariadic<>0
   OR eh_helper.procost<>100 OR eh_helper.prorows<>0
   OR eh_helper.proacl IS NULL
   OR (SELECT count(*) FROM aclexplode(eh_helper.proacl))<>1
   OR EXISTS(SELECT 1 FROM aclexplode(eh_helper.proacl) a
     WHERE a.grantee<>eh_helper.proowner OR a.grantor<>eh_helper.proowner
       OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
 THEN RAISE EXCEPTION 'learning_help_empty_draft_helper_drift'; END IF;
END;$existing_empty_draft_helper$;

CREATE OR REPLACE FUNCTION private.learning_response_draft_is_blank(
 p_kind text,p_definition jsonb,p_response jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $function$
DECLARE
 -- ECMAScript WhiteSpace and LineTerminator; locale/default SQL trim differs.
 eh_space constant text:=U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
BEGIN
 IF p_kind IS NULL OR p_definition IS NULL OR p_response IS NULL THEN RETURN false; END IF;
 IF p_kind='typed_fields' THEN
   PERFORM private.validate_typed_response(p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_response->'fields') f
     WHERE btrim(f.value,eh_space)<>'');
 ELSIF p_kind='matching' THEN
   PERFORM private.validate_arrangement_response(p_kind,p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_each(p_response->'pairs') f
     WHERE f.value IS DISTINCT FROM '""'::jsonb);
 ELSIF p_kind='ordering' THEN
   PERFORM private.validate_arrangement_response(p_kind,p_definition,p_response);
   RETURN NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_response->'sequence') f(value)
     WHERE f.value IS DISTINCT FROM '""'::jsonb);
 ELSIF p_kind='exact_number' THEN
   -- Draft validation checks shape/length, preserving partial numeric input.
   PERFORM private.validate_exact_number_response(p_definition,p_response,true);
   RETURN btrim(p_response->>'value',eh_space)='';
 END IF;
 RETURN false;
EXCEPTION WHEN OTHERS THEN
 -- Invalid definition/shape/value is never permission to treat work as empty.
 -- PostgreSQL excludes query cancellation and assertion failure from OTHERS.
 RETURN false;
END;$function$;
ALTER FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.learning_response_draft_is_blank(text,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

DO $install_empty_draft_help$
DECLARE eh_oid oid; eh_proc pg_catalog.pg_proc%rowtype; eh_metadata jsonb; eh_after jsonb;
 eh_source_sha text; eh_definition text; eh_position integer; eh_new_body constant text:=@@PATCHED_BODY_LITERAL@@;
BEGIN
 eh_oid:=to_regprocedure('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)');
 IF eh_oid IS NULL THEN RAISE EXCEPTION 'learning_help_empty_draft_target_missing'; END IF;
 SELECT * INTO eh_proc FROM pg_catalog.pg_proc WHERE oid=eh_oid;
 -- These are the exact effective source's owner, ABI, security and settings.
 -- Compare all pg_proc metadata, using deparsed argument defaults rather than
 -- pg_node_tree source locations, which change on a faithful reserialization.
 IF pg_get_userbyid(eh_proc.proowner)<>'postgres'
   OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=eh_proc.prolang)<>'plpgsql'
   OR NOT eh_proc.prosecdef OR eh_proc.proisstrict OR eh_proc.proleakproof
   OR eh_proc.provolatile<>'v' OR eh_proc.proparallel<>'u'
   OR eh_proc.proretset OR eh_proc.prokind<>'f' OR eh_proc.prorettype<>'jsonb'::regtype
   OR eh_proc.pronargs<>5 OR eh_proc.provariadic<>0
   OR eh_proc.proargtypes[0]<>'uuid'::regtype OR eh_proc.proargtypes[1]<>'uuid'::regtype
   OR eh_proc.proargtypes[2]<>'uuid'::regtype OR eh_proc.proargtypes[3]<>'text'::regtype
   OR eh_proc.proargtypes[4]<>'jsonb'::regtype
   OR eh_proc.proargnames IS DISTINCT FROM ARRAY['p_student_id','p_auth_session_id','p_session_id','p_action','p_payload']::text[]
   OR eh_proc.proargmodes IS NOT NULL OR eh_proc.proallargtypes IS NOT NULL
   OR eh_proc.pronargdefaults<>1 OR pg_get_expr(eh_proc.proargdefaults,0) IS DISTINCT FROM '''{}''::jsonb'
   OR eh_proc.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
   OR eh_proc.procost<>100 OR eh_proc.prorows<>0
   OR eh_proc.proacl IS NULL
   OR (SELECT count(*) FROM aclexplode(eh_proc.proacl))<>1
   OR EXISTS(SELECT 1 FROM aclexplode(eh_proc.proacl) a
     WHERE a.grantee<>eh_proc.proowner OR a.grantor<>eh_proc.proowner
       OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_metadata_drift'; END IF;
 eh_source_sha:=encode(sha256(convert_to(eh_proc.prosrc,'UTF8')),'hex');
 IF eh_source_sha='@@PATCHED_BODY_SHA256@@' THEN RETURN; END IF;
 IF eh_source_sha IS DISTINCT FROM '@@ORIGINAL_BODY_SHA256@@'
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_source_drift'; END IF;
 eh_metadata:=(to_jsonb(eh_proc)-'prosrc'-'proargdefaults')||
   jsonb_build_object('argumentDefaults',pg_get_expr(eh_proc.proargdefaults,0));
 eh_definition:=pg_get_functiondef(eh_oid);
 eh_position:=strpos(eh_definition,E'\nAS ');
 IF eh_position=0 THEN RAISE EXCEPTION 'learning_help_empty_draft_definition_shape'; END IF;
 EXECUTE left(eh_definition,eh_position-1)||E'\nAS '||quote_literal(eh_new_body)||';';
 IF to_regprocedure('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)')::oid IS DISTINCT FROM eh_oid
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_oid_changed'; END IF;
 SELECT (to_jsonb(p)-'prosrc'-'proargdefaults')||
   jsonb_build_object('argumentDefaults',pg_get_expr(p.proargdefaults,0))
 INTO eh_after FROM pg_catalog.pg_proc p WHERE p.oid=eh_oid;
 IF eh_after IS DISTINCT FROM eh_metadata
   OR (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_catalog.pg_proc WHERE oid=eh_oid)
     IS DISTINCT FROM '@@PATCHED_BODY_SHA256@@'
 THEN RAISE EXCEPTION 'learning_help_empty_draft_target_replace_changed_metadata'; END IF;
END;$install_empty_draft_help$;
