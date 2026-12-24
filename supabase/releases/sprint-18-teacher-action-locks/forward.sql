-- Apply once, separately, in a quiet window after sprint-18-task-submission-locks.
-- Teacher task, assignment, material and saved-comment actions take the shared
-- lock of their class programme, as written work already does.
-- Class, roster, account, privacy and shared-material administration stay exclusive.
-- No table definition, trigger, grant, content or learner data changes.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $change$
DECLARE
 spec record; fn record; after_fn record; old_text text; new_text text; definition text;
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'teacher_action_lock_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'teacher_action_lock_install_busy' USING ERRCODE='55P03'; END IF;
 -- Safe only while the entry lock names one programme and every written row is rechecked.
 IF 5<>(SELECT count(*) FROM pg_proc p JOIN (VALUES
      ('private.ct_native_entry(text,text,jsonb,jsonb)','ef724e0cba555794ad96943a08059f1bed740e466dc4e5855456ab7bca74322e'),
      ('private.ct_row_programmes(text,jsonb)','58051334bc5911c8b7f0f24b6a4cfeea04e01b961eea39d40c69edb45b993466'),
      ('private.ct_routing_changed(text,jsonb,jsonb)','b2c07a3882dc28902824db329f16292423ee780ef9298d858a2354d4c031702c'),
      ('private.ct_writer_row_guard()','4648908f1c8c7db07c1bc74ca19a528cb1640b05a0c49603a80b881abe49b2de'),
      ('private.ct_gate_programme(uuid,boolean)','f5e418324d47871c701728a203e0858452e1bf2dbe4e25d27c9647263a6bb531')
    ) AS pins(signature,body_hash) ON p.oid=to_regprocedure(pins.signature)
      AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=pins.body_hash)
 THEN RAISE EXCEPTION 'teacher_action_lock_guard_drift'; END IF;
 FOR spec IN SELECT * FROM (VALUES
  ('private.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','resource',
   '5d84326528ab0b91d2df8a35874814672f58e9d288ae16c697f5f98b35a56bf1',
   'de736adf8c373a584e886891904353f5271d99f57dc40d156fc38d98ebcd64f2'),
  ('private.service_supplementary_resources(uuid,uuid,text,text,jsonb,jsonb)','material',
   '99bade9c8f4208e2f4df8f8ae0ccc9a0d7bdb7ec5780b4fdc5cfd32c63cfb4b6',
   '345851306b6e57f1a2be9fe5d8a4c3784f61f244c81d13fe35a4eef226156989'),
  ('private.service_teacher_feedback(uuid,uuid,text,jsonb,jsonb)','feedback',
   'd5f5553a7422823d1a06071592f02df38a95f3152340d49af6453c6ea049e2fb',
   '2243556a46d3c4c4a877576fb5dd758f5dd06de9a18c444cd66b42c4de9cb235'),
  ('private.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)','author',
   '4b9ad26062dd769c3e25cba3256e5d90529792ad31dce2eb6ddbaab28d0ee161',
   'b6106d70792f9b50169d67d3453946bd65dc3f2f2a86688665fa0a845c21ea3f'),
  ('private.service_teacher_task_drafts(uuid,uuid,text,jsonb,jsonb)','author',
   '7d6a527a9633d1796bbe33ccc948b8bd57bc91ec578971283600029b7f560a2c',
   '06450c5ee536a4adeca164d59406d1a1bac47fb0c39d4e2dd61a9a3480ec24dd'),
  ('private.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)','teacher',
   '021abb8824e6201be324c01e22c1044bfc3ea269a671734100eab71aa5385812',
   '013f7333ede2aff41b6884fc078b9289e6264cd7a2715321cbcef2ddb816ea22'),
  ('private.service_teacher_task_sources(uuid,uuid,text,jsonb,jsonb)','author',
   '2620d9658f8f5d7411a39ac8a11b4f62b1c6a8963815409ea3ca7691c3e4705b',
   '501d78700dc54217c1e79d2bea14dfeaf1b1b7904b0a8ad4f85c5968fba87bd0'),
  ('private.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','writing',
   'c994a2a4d363e98206e0b10fa362d458163ef07abadb98599aa814bdf9a7cb10',
   'df49ba16960a0cc503f969ef3c2d80ea52cf08bc7c26879a9928a89640c582cf'),
  ('public.service_resource_assignments(uuid,uuid,text,jsonb,jsonb)','resource',
   '8f658c258368cc35ac8c81025eef36c551044dc172403642a2dfe0098e22c977',
   'b0fcd6948ae9cb5625e0064c834b09724f07d501c47e9edf7790907eb084c14b'),
  ('public.service_supplementary_resources(uuid,uuid,text,text,jsonb,jsonb)','material',
   '1276b30b420744ac9372176043f455f1bade73135c623a4add0827cfdf55a87e',
   '34908bb69f750c69b492931d843b9dddbbba36f71e7e1e93673fe233285d735d'),
  ('public.service_teacher_feedback(uuid,uuid,text,jsonb,jsonb)','feedback',
   '74f015f698241da52a996f69bba3a5e88e0f3acc16306d528cf076568577ca29',
   '119c8b0a69eecceb5c66ca1b17381cc69c7ac2224350cc4eeb3e0241b30f0762'),
  ('public.service_teacher_task_delivery(uuid,uuid,text,jsonb,jsonb)','teacher',
   'c8ba61983a5a08f88e2b51ba834e50854f0fd7505d891555228534b4d10538bf',
   'a2f8b4306a9b37005fbb154d9d3c9721126419193dbe970fc97b42c0e089058c'),
  ('public.service_teacher_task_drafts(uuid,uuid,text,jsonb,jsonb)','teacher',
   'dfc3b95ebe6a84b89a2d90789a994bd8f251f4ab9ea1010652d84565613458ae',
   '98828da523a7b62786c8aa4a4a01af35afda52280613c6c83709cdb36cb95ceb'),
  ('public.service_teacher_task_review(uuid,uuid,text,jsonb,jsonb)','teacher',
   'ec01ca3d822e450410b31da960e98952502fb8ac0a40ac6812df47a162166d1c',
   '3ff0bb12275610f2b3058f4565c1d252174bfc777ef0b7eff8152780986eb6c1'),
  ('public.service_teacher_task_sources(uuid,uuid,text,jsonb,jsonb)','teacher',
   '56800a5e2dd188256059fdf4c8fab1de5e12097499abfa7d9a32db698ad999c3',
   '46ca1365e58b8170aacbc26b60e486100ae022a992c80af13efc8f6a14211990'),
  ('public.service_writing_assignments(uuid,uuid,text,jsonb,jsonb)','writing',
   '80d37333dc1703da123fa23e66f0a099702170ba0a3a6d4f3fff69ebd06d5d5d',
   'b5bfbd2329ae352d0756fd48371ccd368b65722f76740bd0026581aee9006de2')
 ) AS specs(signature,kind,before_hash,after_hash) LOOP
   SELECT p.oid,p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO fn
     FROM pg_proc p WHERE p.oid=to_regprocedure(spec.signature);
   IF NOT FOUND OR encode(sha256(convert_to(fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.before_hash
   THEN RAISE EXCEPTION 'teacher_action_lock_source_drift: %',spec.signature; END IF;
   CASE spec.kind
     WHEN 'author' THEN
       old_text:=$old$ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$old$;
       new_text:=$new$ct_native_entry('written',$3,$4,$5);
 -- One teacher's authoring steps lock drafts and files in different orders.
 PERFORM pg_advisory_xact_lock(hashtextextended('teacher-task-author:'||$1::text,0));$new$;
     WHEN 'teacher' THEN
       old_text:=$old$ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$old$;
       new_text:=$new$ct_native_entry('written',$3,$4,$5);$new$;
     WHEN 'material' THEN
       old_text:=$old$ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);$old$;
       new_text:=$new$ct_native_entry(CASE WHEN $4='contexts' THEN 'student_inbox' ELSE 'written' END,$4,$5,$6);$new$;
     WHEN 'writing' THEN
       old_text:=$old$THEN 'writing_read' ELSE 'global' END$old$;
       new_text:=$new$THEN 'writing_read' ELSE 'written' END$new$;
     WHEN 'resource' THEN
       old_text:=$old$THEN 'resource_read' ELSE 'global' END$old$;
       new_text:=$new$THEN 'resource_read' ELSE 'written' END$new$;
     WHEN 'feedback' THEN
       old_text:=$old$ct_native_entry('feedback',$3,$4,$5);$old$;
       new_text:=$new$ct_native_entry(CASE WHEN $3 IN ('snippets','save_snippet') THEN 'student_inbox' ELSE 'feedback' END,$3,$4,$5);$new$;
   END CASE;
   definition:=pg_get_functiondef(fn.oid);
   -- Exactly one replacement; result hash and all other metadata are checked below.
   IF length(definition)-length(replace(definition,old_text,''))<>length(old_text)
   THEN RAISE EXCEPTION 'teacher_action_lock_definition_shape: %',spec.signature; END IF;
   EXECUTE replace(definition,old_text,new_text);
   SELECT p.prosrc,to_jsonb(p)-'prosrc' AS metadata INTO after_fn FROM pg_proc p WHERE p.oid=fn.oid;
   IF encode(sha256(convert_to(after_fn.prosrc,'UTF8')),'hex') IS DISTINCT FROM spec.after_hash
      OR after_fn.metadata IS DISTINCT FROM fn.metadata
   THEN RAISE EXCEPTION 'teacher_action_lock_result_changed: %',spec.signature; END IF;
   UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=spec.after_hash
     WHERE function_oid=fn.oid AND guarded_sha256=spec.before_hash;
   IF NOT FOUND THEN RAISE EXCEPTION 'teacher_action_lock_binding_drift: %',spec.signature; END IF;
 END LOOP;
END;
$change$;

COMMIT;
