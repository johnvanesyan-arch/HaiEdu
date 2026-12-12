-- LOCAL PROPOSAL ONLY. Mandatory exclusion for two unscoped learner resources.
-- This changes no mastery arithmetic, mirror write, exposure or generation.
-- The enclosing fixed105 guard MUST check the own-APPLY footprint first.
-- Shared form/item/pool kinds, DELETE and identity/routing changes stay global.

CREATE TABLE private.ct_learner_row_attestations (
 backend_pid integer NOT NULL,
 transaction_id bigint NOT NULL,
 trigger_depth integer NOT NULL CHECK(trigger_depth>0),
 relation_name text NOT NULL CHECK(relation_name IN
   ('public.student_skill_mastery','private.mastery_form_serialization_fences')),
 advisory_key bigint NOT NULL,
 PRIMARY KEY(backend_pid,transaction_id,trigger_depth,relation_name,advisory_key)
);
ALTER TABLE private.ct_learner_row_attestations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ct_learner_row_attestations FROM PUBLIC,anon,authenticated,service_role;

-- Entry/APPLY callers use this before context validation and existing blocking
-- learner locks. Keep the old learner key so same-person programmes serialize.
-- No learner key is added to the durable programme-gate registry: row proof is
-- transient below, and this helper grants exclusion only, never write authority.
CREATE OR REPLACE FUNCTION private.ct_gate_learner(p_learner uuid)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_key bigint;
BEGIN
 IF p_learner IS NULL THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 PERFORM private.ct_gate_global(false);
 ct_key:=hashtextextended('governed-mastery-form:'||p_learner::text,0);
 -- Unconditional xact acquisition: a session advisory lock or pg_locks row
 -- cannot stand in for the transaction-lifetime exclusion required here.
 IF NOT pg_try_advisory_xact_lock(ct_key)
 THEN RAISE EXCEPTION 'curriculum_transition_busy' USING ERRCODE='55P03'; END IF;
END;$function$;

-- TRUE means that this exact ordinary row mutation is handled by a learner
-- resource key. FALSE leaves all existing global-fallback/routing logic intact.
-- In particular, this callback must never run before the APPLY footprint check.
CREATE OR REPLACE FUNCTION private.ct_learner_resource_guard(
 p_relation text,p_op text,p_old jsonb,p_new jsonb,p_stage text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
DECLARE ct_learner uuid; ct_skill uuid; ct_key bigint; ct_global_key bigint;
 ct_global_exclusive boolean:=false;
 ct_depth integer:=pg_trigger_depth();
BEGIN
 IF p_stage IS NULL OR p_stage NOT IN ('before','after')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF p_op IS NULL OR p_op NOT IN ('INSERT','UPDATE') OR ct_depth<=0
   OR jsonb_typeof(p_new) IS DISTINCT FROM 'object'
 THEN RETURN false; END IF;
 IF p_op='UPDATE' AND jsonb_typeof(p_old) IS DISTINCT FROM 'object'
 THEN RETURN false; END IF;

 IF p_relation='public.student_skill_mastery' THEN
   IF jsonb_typeof(p_new->'student_id') IS DISTINCT FROM 'string'
     OR jsonb_typeof(p_new->'skill_id') IS DISTINCT FROM 'string'
     OR (p_op='UPDATE' AND (p_old->'student_id',p_old->'skill_id')
       IS DISTINCT FROM (p_new->'student_id',p_new->'skill_id'))
   THEN RETURN false; END IF;
   BEGIN
     ct_learner:=(p_new->>'student_id')::uuid;
     ct_skill:=(p_new->>'skill_id')::uuid;
   EXCEPTION WHEN invalid_text_representation THEN RETURN false;
   END;
 ELSIF p_relation='private.mastery_form_serialization_fences' THEN
   IF p_new->>'fence_kind' IS DISTINCT FROM 'learner'
     OR jsonb_typeof(p_new->'entity_id') IS DISTINCT FROM 'string'
     OR (p_op='UPDATE' AND (p_old->'fence_kind',p_old->'entity_id')
       IS DISTINCT FROM (p_new->'fence_kind',p_new->'entity_id'))
   THEN RETURN false; END IF;
   BEGIN ct_learner:=(p_new->>'entity_id')::uuid;
   EXCEPTION WHEN invalid_text_representation THEN RETURN false;
   END;
 ELSE RETURN false;
 END IF;

 -- G-S stabilizes the identity catalogue for the ordinary BEFORE path. AFTER
 -- must not acquire a missing lock. Its matching BEFORE proof already owns G-S.
 IF p_stage='before' THEN PERFORM private.ct_gate_global(false);
 ELSE
   ct_global_key:=hashtextextended('haiedu-curriculum-transition-global-writer-v1',0);
   SELECT ct_global_key=ANY(g.exclusive_keys) INTO ct_global_exclusive
   FROM private.ct_gate_registry g
     WHERE g.backend_pid=pg_backend_pid() AND g.transaction_id=txid_current()
       AND (ct_global_key=ANY(g.shared_keys) OR ct_global_key=ANY(g.exclusive_keys));
   IF NOT FOUND
   THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=ct_learner)
 THEN RETURN false; END IF;
 ct_key:=hashtextextended('governed-mastery-form:'||ct_learner::text,0);
 IF p_stage='before' THEN
   PERFORM private.ct_gate_learner(ct_learner);
   -- Record only after actual unconditional transaction-lock acquisition.
   INSERT INTO private.ct_learner_row_attestations(
     backend_pid,transaction_id,trigger_depth,relation_name,advisory_key)
   VALUES(pg_backend_pid(),txid_current(),ct_depth,p_relation,ct_key)
   ON CONFLICT(backend_pid,transaction_id,trigger_depth,relation_name,advisory_key) DO NOTHING;
 ELSE
   -- Existing global-X exclusion is stronger than the learner resource key.
   -- It also covers an early unknown/global row later stamped to a known owner.
   IF ct_global_exclusive THEN RETURN true; END IF;
   IF NOT EXISTS(SELECT 1 FROM private.ct_learner_row_attestations a
     WHERE a.backend_pid=pg_backend_pid() AND a.transaction_id=txid_current()
       AND a.trigger_depth=ct_depth AND a.relation_name=p_relation AND a.advisory_key=ct_key)
   THEN RAISE EXCEPTION 'curriculum_transition_scope_changed' USING ERRCODE='40001'; END IF;
 END IF;
 RETURN true;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_learner_resource_final_before()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
 SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_relation text:=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME; ct_old jsonb; ct_new jsonb;
BEGIN
 IF TG_LEVEL<>'ROW' OR TG_WHEN<>'BEFORE' OR TG_OP NOT IN ('INSERT','UPDATE')
   OR ct_relation NOT IN ('public.student_skill_mastery','private.mastery_form_serialization_fences')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 IF TG_OP='UPDATE' THEN ct_old:=to_jsonb(OLD); END IF;
 ct_new:=to_jsonb(NEW);
 -- This MUST precede the resource exception, including for a coarse writer.
 PERFORM private.ct_footprint_guard(ct_relation,TG_OP,ct_old,ct_new,'before');
 -- Verification only, before this row is stored or a later row can mint proof.
 -- Do not call the ordinary BEFORE guard here: it could acquire a late key.
 IF private.ct_learner_resource_guard(ct_relation,TG_OP,ct_old,ct_new,'after') IS DISTINCT FROM true
 THEN PERFORM private.ct_gate_assert_programmes(NULL::uuid[]); END IF;
 RETURN NEW;
END;$function$;

CREATE OR REPLACE FUNCTION private.ct_learner_resource_statement_cleanup()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF TG_LEVEL<>'STATEMENT' OR TG_WHEN<>'AFTER'
   OR (TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME) NOT IN
     ('public.student_skill_mastery','private.mastery_form_serialization_fences')
 THEN RAISE EXCEPTION 'curriculum_transition_invalid'; END IF;
 -- The same depth is used by this statement's BEFORE/AFTER row guards. Nested
 -- trigger SQL runs deeper and must not erase its caller's proof. Cleanup also
 -- removes BEFORE-INSERT proof for ON CONFLICT DO NOTHING's skipped rows.
 -- Relation identity preserves same-depth proofs for the OTHER resource table.
 -- Same-table sibling data-modifying CTEs may share depth: an early sibling
 -- cleanup can conservatively refuse a later AFTER proof, never admit a write.
 DELETE FROM private.ct_learner_row_attestations a
 WHERE a.backend_pid=pg_backend_pid() AND a.transaction_id=txid_current()
   AND a.trigger_depth=pg_trigger_depth()
   AND a.relation_name=TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME;
 RETURN NULL;
END;$function$;

CREATE TRIGGER "zzzzzy_ct_learner_cleanup"
 AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.student_skill_mastery
 FOR EACH STATEMENT EXECUTE FUNCTION private.ct_learner_resource_statement_cleanup();
CREATE TRIGGER "zzzzzy_ct_learner_cleanup"
 AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON private.mastery_form_serialization_fences
 FOR EACH STATEMENT EXECUTE FUNCTION private.ct_learner_resource_statement_cleanup();
ALTER TABLE public.student_skill_mastery ENABLE ALWAYS TRIGGER "zzzzzy_ct_learner_cleanup";
ALTER TABLE private.mastery_form_serialization_fences ENABLE ALWAYS TRIGGER "zzzzzy_ct_learner_cleanup";

DO $install_learner_final_before$
DECLARE ct_relation text; ct_columns text[]; ct_oid regclass; ct_count integer;
BEGIN
 FOREACH ct_relation IN ARRAY ARRAY['public.student_skill_mastery',
   'private.mastery_form_serialization_fences']::text[] LOOP
   ct_oid:=to_regclass(ct_relation);
   ct_columns:=CASE ct_relation WHEN 'public.student_skill_mastery' THEN ARRAY['student_id','skill_id']::text[]
     ELSE ARRAY['fence_kind','entity_id']::text[] END;
   SELECT count(*) INTO ct_count FROM pg_catalog.pg_attribute a
   WHERE a.attrelid=ct_oid AND a.attnum>0 AND NOT a.attisdropped AND a.attname::text=ANY(ct_columns)
     AND a.attgenerated='' AND a.attidentity='';
   -- Generated owner values are not available in their final form to BEFORE
   -- triggers, so they cannot participate in this early exclusion protocol.
   IF ct_oid IS NULL OR ct_count<>cardinality(ct_columns)
   THEN RAISE EXCEPTION 'curriculum_transition_learner_resource_schema_drift'; END IF;
   EXECUTE format('CREATE TRIGGER "zzzzzy_ct_learner_final_before" BEFORE INSERT OR UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION private.ct_learner_resource_final_before()',ct_relation);
   EXECUTE format('ALTER TABLE %s ENABLE ALWAYS TRIGGER "zzzzzy_ct_learner_final_before"',ct_relation);
   IF EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t WHERE t.tgrelid=ct_oid AND t.tgenabled<>'D'
     AND (t.tgtype&3)=3 AND t.tgname::text COLLATE "C">'zzzzzy_ct_learner_final_before' COLLATE "C")
   THEN RAISE EXCEPTION 'curriculum_transition_learner_resource_trigger_order'; END IF;
 END LOOP;
END;$install_learner_final_before$;

REVOKE ALL ON FUNCTION private.ct_gate_learner(uuid),
 private.ct_learner_resource_guard(text,text,jsonb,jsonb,text),
 private.ct_learner_resource_final_before(),
 private.ct_learner_resource_statement_cleanup()
 FROM PUBLIC,anon,authenticated,service_role;
