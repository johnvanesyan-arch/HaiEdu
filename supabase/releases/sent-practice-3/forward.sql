-- Apply once, after sent-practice-1, separately and with John's approval. No function deploy with it.
-- The list of sent practice also names the skills that have a question to send, and questions
-- whose options are labelled a, b, c can be sent like those labelled A, B, C. Changes two functions and no records.
-- The page released before it ignores the addition, and the page released after it works without it.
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
DECLARE target constant regprocedure:='public.service_sent_practice_teacher(uuid,uuid,text,jsonb,jsonb)'; source text;
 old_text constant text:=$t$  result:=jsonb_build_object('sent',result,'hasMore',n>50);
$t$;
 new_text constant text:=$t$  -- The skills that 'choices' would offer at least one question for, so that the page offers sending only there.
  result:=jsonb_build_object('sent',result,'hasMore',n>50,'skillIds',(SELECT coalesce(jsonb_agg(k.skill_id ORDER BY k.skill_id),'[]'::jsonb)
   FROM (SELECT DISTINCT i.skill_id FROM public.assessment_blueprints b JOIN public.assessment_blueprint_items bi ON bi.assessment_blueprint_id=b.id
     JOIN public.items i ON i.id=bi.item_id WHERE b.curriculum_release_id=rel AND b.unit_id=unt AND b.purpose='practice') k
   WHERE EXISTS(SELECT 1 FROM private.sent_practice_bank(rel,unt,k.skill_id))));
$t$;
BEGIN
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '6ddff55f899b29f2501c02efb0b5c4c54bbbad945c81671fcf89fd8aba564755'
 THEN RAISE EXCEPTION 'sent_practice_source_drift'; END IF;
 source:=pg_get_functiondef(target);
 IF length(source)-length(replace(source,old_text,''))<>length(old_text) THEN RAISE EXCEPTION 'sent_practice_place_changed'; END IF;
 EXECUTE replace(source,old_text,new_text);
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '4cb1f99b7240c50b7c0a07acbda0f2df5d26c10e802a1263d5df4b4491613ad7'
 THEN RAISE EXCEPTION 'sent_practice_result_changed'; END IF;
END;
$edit$;

-- The label only names the option. Pupils choose by place in their own order, and marking compares the label as saved.
DO $edit$
DECLARE target constant regprocedure:='private.sent_practice_options(jsonb)'; source text;
 old_text constant text:=$t$COLLATE "C" ~ '^[A-Z]$' AND$t$;
 new_text constant text:=$t$COLLATE "C" ~ '^[A-Za-z]$' AND$t$;
BEGIN
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '923465adf00837894ee26ca5fa5f1f03ba7ca2d8f2313b173e7b91e7993ab85d'
 THEN RAISE EXCEPTION 'sent_practice_source_drift'; END IF;
 source:=pg_get_functiondef(target);
 IF length(source)-length(replace(source,old_text,''))<>length(old_text) THEN RAISE EXCEPTION 'sent_practice_place_changed'; END IF;
 EXECUTE replace(source,old_text,new_text);
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM 'b2f826a8f0b30e4802806a3ea3c4801c211310f73a5a7e7c918e0a6387756859'
 THEN RAISE EXCEPTION 'sent_practice_result_changed'; END IF;
END;
$edit$;

COMMIT;
