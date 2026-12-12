-- LOCAL PROPOSAL ONLY. Both replacements share this statement's transaction.
-- Prevalidate both exact sources and metadata before replacing either body.
-- The existing definitions retain their owner, OID, ABI, ACL and canonical GUCs.

DO $install_curriculum_query_cost$
DECLARE qc_targets constant jsonb:=@@TARGET_SPECS_LITERAL@@::jsonb;
 qc_target jsonb; qc_oid oid; qc_proc pg_catalog.pg_proc%rowtype;
 qc_metadata jsonb; qc_after jsonb; qc_snapshots jsonb:='{}'; qc_snapshot jsonb;
 qc_source_sha text; qc_definition text; qc_position integer; qc_arguments text[]; qc_config text[];
BEGIN
 FOR qc_target IN SELECT value FROM jsonb_array_elements(qc_targets) LOOP
   qc_oid:=to_regprocedure(qc_target->>'target');
   IF qc_oid IS NULL THEN RAISE EXCEPTION 'curriculum_query_cost_target_missing'; END IF;
   SELECT * INTO qc_proc FROM pg_catalog.pg_proc WHERE oid=qc_oid;
   SELECT array_agg(value ORDER BY ordinal) INTO qc_arguments
     FROM jsonb_array_elements_text(qc_target->'argumentNames') WITH ORDINALITY x(value,ordinal);
   SELECT array_agg(value ORDER BY ordinal) INTO qc_config
     FROM jsonb_array_elements_text(qc_target->'configuration') WITH ORDINALITY x(value,ordinal);
   IF pg_get_userbyid(qc_proc.proowner)<>'postgres'
     OR (SELECT lanname FROM pg_catalog.pg_language WHERE oid=qc_proc.prolang)<>'plpgsql'
     OR qc_proc.prosecdef OR qc_proc.proisstrict OR qc_proc.proleakproof
     OR qc_proc.provolatile<>'v' OR qc_proc.proparallel<>'u'
     OR qc_proc.proretset OR qc_proc.prokind<>'f' OR qc_proc.prorettype<>'jsonb'::regtype
     OR qc_proc.pronargs<>cardinality(qc_arguments) OR qc_proc.provariadic<>0
     OR EXISTS(SELECT 1 FROM unnest(qc_proc.proargtypes::oid[]) t WHERE t<>'jsonb'::regtype)
     OR qc_proc.proargnames IS DISTINCT FROM qc_arguments
     OR qc_proc.proargmodes IS NOT NULL OR qc_proc.proallargtypes IS NOT NULL
     OR qc_proc.prosupport<>0 OR qc_proc.probin IS NOT NULL
     OR qc_proc.prosqlbody IS NOT NULL OR qc_proc.protrftypes IS NOT NULL
     OR qc_proc.pronargdefaults<>0 OR pg_get_expr(qc_proc.proargdefaults,0) IS NOT NULL
     OR qc_proc.proconfig IS DISTINCT FROM qc_config
     OR qc_proc.procost<>100 OR qc_proc.prorows<>0
     OR qc_proc.proacl IS NULL
     OR (SELECT count(*) FROM aclexplode(qc_proc.proacl))<>1
     OR EXISTS(SELECT 1 FROM aclexplode(qc_proc.proacl) a
       WHERE a.grantee<>qc_proc.proowner OR a.grantor<>qc_proc.proowner
         OR a.privilege_type<>'EXECUTE' OR a.is_grantable)
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_metadata_drift'; END IF;
   qc_source_sha:=encode(sha256(convert_to(qc_proc.prosrc,'UTF8')),'hex');
   IF qc_source_sha IS DISTINCT FROM qc_target->>'originalSha256'
     AND qc_source_sha IS DISTINCT FROM qc_target->>'patchedSha256'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_source_drift'; END IF;
   qc_metadata:=(to_jsonb(qc_proc)-'prosrc'-'proargdefaults')||
     jsonb_build_object('argumentDefaults',pg_get_expr(qc_proc.proargdefaults,0));
   qc_snapshots:=qc_snapshots||jsonb_build_object(qc_target->>'target',
     jsonb_build_object('oid',qc_oid,'metadata',qc_metadata,'sourceSha256',qc_source_sha));
 END LOOP;
 FOR qc_target IN SELECT value FROM jsonb_array_elements(qc_targets) LOOP
   qc_snapshot:=qc_snapshots->(qc_target->>'target');
   qc_oid:=to_regprocedure(qc_target->>'target');
   IF qc_oid IS DISTINCT FROM (qc_snapshot->>'oid')::oid
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_oid_changed'; END IF;
   SELECT * INTO qc_proc FROM pg_catalog.pg_proc WHERE oid=qc_oid;
   qc_metadata:=(to_jsonb(qc_proc)-'prosrc'-'proargdefaults')||
     jsonb_build_object('argumentDefaults',pg_get_expr(qc_proc.proargdefaults,0));
   IF qc_metadata IS DISTINCT FROM qc_snapshot->'metadata'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_metadata_drift'; END IF;
   qc_source_sha:=encode(sha256(convert_to(qc_proc.prosrc,'UTF8')),'hex');
   IF qc_source_sha IS DISTINCT FROM qc_snapshot->>'sourceSha256'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_source_drift'; END IF;
   IF qc_source_sha=qc_target->>'patchedSha256' THEN CONTINUE; END IF;
   qc_definition:=pg_get_functiondef(qc_oid);
   qc_position:=strpos(qc_definition,E'\nAS ');
   IF qc_position=0 THEN RAISE EXCEPTION 'curriculum_query_cost_definition_shape'; END IF;
   EXECUTE left(qc_definition,qc_position-1)||E'\nAS '||quote_literal(qc_target->>'patchedBody')||';';
   IF to_regprocedure(qc_target->>'target')::oid IS DISTINCT FROM qc_oid
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_oid_changed'; END IF;
   SELECT (to_jsonb(p)-'prosrc'-'proargdefaults')||
     jsonb_build_object('argumentDefaults',pg_get_expr(p.proargdefaults,0))
   INTO qc_after FROM pg_catalog.pg_proc p WHERE p.oid=qc_oid;
   IF qc_after IS DISTINCT FROM qc_metadata
     OR (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_catalog.pg_proc WHERE oid=qc_oid)
       IS DISTINCT FROM qc_target->>'patchedSha256'
   THEN RAISE EXCEPTION 'curriculum_query_cost_target_replace_changed_metadata'; END IF;
 END LOOP;
END;$install_curriculum_query_cost$;
