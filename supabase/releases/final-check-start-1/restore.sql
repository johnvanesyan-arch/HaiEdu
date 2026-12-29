-- Emergency restore only. Requires separate approval and a quiet window.
-- Returns final checks, audio and shared-text questions to the exclusive lock,
-- and course checks to update locks.
-- Changes no user data.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $change$
DECLARE spec record; fn record; after_fn record; definition text; step integer;
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'final_check_start_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'final_check_start_install_busy' USING ERRCODE='55P03'; END IF;
 FOR spec IN SELECT * FROM (VALUES
  ('private.bind_mastery_form_selection(uuid)',
   'b6a57b70b4c2a04283ace1c0f6f231963eed81cd40ebecd01561f7439f2f39b1',
   'c0bfa540304b33e284c2de84f2c459d1caafb436f8eb44d36719e7edf6d2a1e8',
   ARRAY[$edit$ -- Validation is read-only; only actual binding advances durable mutation fences.
 -- A saved selection is immutable and already visible to every form and pool
 -- guard, so later starts have nothing left to fence and write no shared row.
 if not exists(select 1 from private.mastery_form_selection_bindings where assessment_policy_binding_id=b.id) then
$edit$,
   $edit$   perform private.advance_mastery_form_fence('item',protected_id);
 end loop;
 end if;
$edit$],
   ARRAY[$edit$ -- Validation is read-only; only actual binding advances durable mutation fences.
$edit$,
   $edit$   perform private.advance_mastery_form_fence('item',protected_id);
 end loop;
$edit$]),
  ('private.ct_launch_binding_entry(uuid)',
   'c4ad7da12ff16ad122924803696515a3fb7295866bef2ca498ba098c24098f5f',
   '6ab09adbe62f8599736e0d4a3159c41f43e77cd816a26ed321d98484dccb234f',
   ARRAY[$edit$   -- Only the first binding of protected forms advances shared form/item
   -- counters. It keeps global exclusion, as does any configured/saved mismatch.
   OR ct_blueprint.configuration_snapshot ? 'masteryFormSelection'
     IS DISTINCT FROM EXISTS(SELECT 1 FROM private.mastery_form_selection_bindings fb
       WHERE fb.assessment_policy_binding_id=ct_binding.id)
$edit$,
   $edit$     WHERE m.assessment_blueprint_id=ct_blueprint.id)
   -- Audio and shared-text questions need no wider lock: a start writes their
   -- source rows for this pupil only, in order, under the pupil lock.
$edit$],
   ARRAY[$edit$   -- Even an existing opt-in binding advances shared form/item generation
   -- counters in the unchanged binder. Those writes retain global exclusion.
   OR ct_blueprint.configuration_snapshot ? 'masteryFormSelection'
   OR EXISTS(SELECT 1 FROM private.mastery_form_selection_bindings fb
     WHERE fb.assessment_policy_binding_id=ct_binding.id)
$edit$,
   $edit$     WHERE m.assessment_blueprint_id=ct_blueprint.id)
   OR EXISTS(SELECT 1 FROM public.assessment_blueprint_items bi JOIN public.items i ON i.id=bi.item_id
     WHERE bi.assessment_blueprint_id=ct_blueprint.id AND i.stimulus->>'kind' IN ('audio','task_set'))
$edit$]),
  ('private.ct_existing_operation_entry(uuid,uuid,text)',
   '756549c3c9268c22386fc2deee172735c7f01968ba8930bbb48ca06d3b78f99f',
   '578fb3395f346f4f3a6123648c0c81da0313c898f5ee614648ab5e92eea66632',
   ARRAY[$edit$   -- Audio and shared-source questions write rows owned by this same session.
   -- The row guards resolve and recheck their programme, like any question.
$edit$],
   ARRAY[$edit$   -- Delivery/help with audio or a shared task source retains global exclusion.
   -- Practice can append a question before it has a current assignment, so
   -- inspect the saved blueprint's whole candidate set as well as all saved
   -- assignments. Saved source-family snapshots identify audio/task-set
   -- provenance; ordinary item families do not populate that snapshot column.
   IF p_action IN ('serve','help') AND (
     EXISTS(SELECT 1 FROM public.learning_sessions s
       JOIN public.assessment_blueprint_items bi ON bi.assessment_blueprint_id=s.assessment_blueprint_id
       JOIN public.items i ON i.id=bi.item_id
       WHERE s.id=p_session AND i.stimulus->>'kind' IN ('audio','task_set'))
     OR EXISTS(SELECT 1 FROM public.learning_session_items li
       JOIN public.items i ON i.id=li.item_id
       WHERE li.session_id=p_session AND
         (li.source_family_id_snapshot IS NOT NULL OR li.task_set_version_id IS NOT NULL
           OR i.stimulus->>'kind' IN ('audio','task_set'))))
   THEN PERFORM private.ct_gate_global(true); END IF;
$edit$]),
  ('public.service_assessed_audio(uuid,uuid,text,uuid,uuid,jsonb)',
   'f2279ab5730a987107d149a6a0a89bbb7781f264dcd2230d35297a29c107b3d8',
   'fca4788d52e818b97e4bd9b9c4cd1b79c7ce25d3ac3d22a936bfe257e4eb228e',
   ARRAY[$edit$ PERFORM private.ct_existing_session_entry($1,$4);$edit$],
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$]),
  ('public.service_learning_audio(uuid,uuid,text,uuid,uuid,uuid)',
   '4284a16737c4cf719aee538f402b580a659355df57f1c629b6e129da7e2dbda3',
   '38f6c500f50b7519911c3615c9c1a8296ae839d73a6cc459c775c95daae4b01c',
   ARRAY[$edit$ IF $3 IN ('load','fetched','started','completed','failed') THEN PERFORM private.ct_existing_session_entry($1,$4);
 ELSE PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb); END IF;$edit$],
   ARRAY[$edit$ PERFORM private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$edit$]),
  ('private.validate_assessment_policy_v1(uuid)',
   '8ba5e7373963ffbe5af0e636bea7ab63a340461e38f7cb9e1b23f465e93d7525',
   '82e2cabf4036f38c71a06a80de03a0bf8d8c7c9eb97067e5bd65937ffcd5465b',
   ARRAY[$edit$  -- Every pool and form edit needs the global exclusive gate, which this reader
  -- shares. A share lock is enough, and classmates do not queue for it.
  select * into pool from public.assessment_pools where id=b.assessment_pool_id for share;
$edit$,
   $edit$f.status='active' order by f.id for share loop$edit$],
   ARRAY[$edit$  select * into pool from public.assessment_pools where id=b.assessment_pool_id for update;
$edit$,
   $edit$f.status='active' order by f.id for update loop$edit$])
 ) AS specs(signature,before_hash,after_hash,old_text,new_text) LOOP
   SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF NOT FOUND OR encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.before_hash
   THEN RAISE EXCEPTION 'final_check_start_source_drift: %',spec.signature; END IF;
   definition:=pg_get_functiondef(fn.oid);
   -- Exactly one place per edit; result hash and all other metadata are checked below.
   FOR step IN 1..cardinality(spec.old_text) LOOP
     IF length(definition)-length(replace(definition,spec.old_text[step],''))<>length(spec.old_text[step])
     THEN RAISE EXCEPTION 'final_check_start_definition_shape: %',spec.signature; END IF;
     definition:=replace(definition,spec.old_text[step],spec.new_text[step]);
   END LOOP;
   EXECUTE definition;
   SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
   IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.after_hash
      OR after_fn.metadata IS DISTINCT FROM fn.metadata
   THEN RAISE EXCEPTION 'final_check_start_result_changed: %',spec.signature; END IF;
   IF spec.signature LIKE 'public.%' THEN
     UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
       WHERE function_oid=fn.oid AND guarded_sha256=spec.before_hash;
     IF NOT FOUND THEN RAISE EXCEPTION 'final_check_start_binding_drift: %',spec.signature; END IF;
   END IF;
 END LOOP;
END;
$change$;

COMMIT;
