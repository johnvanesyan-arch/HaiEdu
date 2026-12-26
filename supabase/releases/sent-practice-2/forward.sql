-- Apply once, after sent-practice-1, separately and with John's approval. No function or page changes with it.
-- A pupil can open sent practice after one of its questions was edited. Changes one function and no records.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'sent_practice_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'sent_practice_install_busy' USING ERRCODE='55P03'; END IF;
END;
$guard$;

DO $edit$
DECLARE target constant regprocedure:='public.service_sent_practice_student(uuid,uuid,text,jsonb,jsonb)'; source text;
 old_text constant text:=$t$   -- The first opening fixes the order of the options, as course practice does.
   SELECT coalesce(jsonb_object_agg(q.item,g.option_order),'{}'::jsonb) INTO orders
   FROM unnest(p.item_ids,p.item_versions) q(item,version) JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version
    AND v.snapshot#>>'{item,item_type}'='single_choice' CROSS JOIN LATERAL private.generate_mcq_option_order(p_actor,q.item) g;
   IF EXISTS(SELECT 1 FROM unnest(p.item_ids,p.item_versions) q(item,version) JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version
     WHERE v.snapshot#>>'{item,item_type}'='single_choice' AND (SELECT array_agg(k ORDER BY k) FROM jsonb_array_elements_text(orders->q.item::text) k)
      IS DISTINCT FROM (SELECT array_agg(o->>'option_key' ORDER BY o->>'option_key') FROM jsonb_array_elements(v.snapshot->'options') o))
   THEN RAISE EXCEPTION 'task_work_unavailable'; END IF;
$t$;
 new_text constant text:=$t$   -- The first opening fixes the order of the options, as course practice does. The options are those of the
   -- question as it was sent: a later edit of the question must not stop a pupil from opening the practice.
   SELECT coalesce(jsonb_object_agg(q.item,CASE WHEN g.shuffled AND g.keys=g.previous THEN g.keys[2:]||g.keys[1:1] ELSE g.keys END),'{}'::jsonb) INTO orders
   FROM unnest(p.item_ids,p.item_versions) q(item,version) JOIN public.item_versions v ON v.item_id=q.item AND v.version_no=q.version
    AND v.snapshot#>>'{item,item_type}'='single_choice'
   CROSS JOIN LATERAL (SELECT coalesce((SELECT c.enabled FROM private.assessment_presentation_configuration c WHERE c.config_key='mcq_option_order'),false)
     AND coalesce((v.snapshot#>>'{item,config,shuffleOptions}')::boolean,true) shuffled) m
   CROSS JOIN LATERAL (SELECT m.shuffled,array_agg(o->>'option_key' ORDER BY CASE WHEN m.shuffled THEN gen_random_uuid() END,(o->>'display_order')::integer,o->>'option_key') keys,
     (SELECT s.canonical_option_order FROM private.learning_session_item_option_orders s WHERE s.student_id=p_actor AND s.item_id=q.item
       ORDER BY s.created_at DESC,s.session_item_id DESC LIMIT 1) previous
    FROM jsonb_array_elements(v.snapshot->'options') o) g;
$t$;
BEGIN
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '9967685a36f4e2ec45a9123ce6dc5a034bcc973934e1824af6b13bc1218d6536'
 THEN RAISE EXCEPTION 'sent_practice_source_drift'; END IF;
 source:=pg_get_functiondef(target);
 IF length(source)-length(replace(source,old_text,''))<>length(old_text) THEN RAISE EXCEPTION 'sent_practice_place_changed'; END IF;
 EXECUTE replace(source,old_text,new_text);
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '3f1b2c4bf43d47fe06c0bba846eec5c92f62df715eb2b32253be2ebd5fa00220'
 THEN RAISE EXCEPTION 'sent_practice_result_changed'; END IF;
END;
$edit$;

COMMIT;
