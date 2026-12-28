-- Apply once, after sent-practice-3, separately and with John's approval. No function deploy with it.
-- When a pupil has finished a sent practice, each mistake also carries the published hint and worked example for that
-- question. Adds one function, changes one, and changes no records.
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

-- The published help for a question: its own if there is one, else its skill's, chosen as course practice chooses it.
-- A question edited since it was sent gets none, because the help may now describe the new version.
CREATE FUNCTION private.sent_practice_help(p_item uuid,p_version integer)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $function$
 SELECT nullif(jsonb_strip_nulls(jsonb_build_object('hint',CASE WHEN g.hint NOT LIKE '%{{%' THEN nullif(btrim(g.hint),'') END,
   'example',CASE WHEN g.example NOT LIKE '%{{%' THEN nullif(btrim(g.example),'') END)),'{}'::jsonb)
 FROM public.items i CROSS JOIN LATERAL (
  SELECT t.strategy_hy AS hint,t.worked_example_hy AS example,1 AS place,t.guide_version,t.id FROM public.item_template_remediation_guides t
   WHERE t.item_template_id=i.item_template_id AND t.status='published' AND t.trigger_error_code IS NULL
  UNION ALL SELECT s.strategy_hy,s.worked_example_hy,2,s.guide_version,s.id FROM public.skill_remediation_guides s
   WHERE s.skill_id=i.skill_id AND s.status='published'
  ORDER BY place,guide_version DESC,id LIMIT 1) g
 WHERE i.id=p_item AND i.version_no=p_version;
$function$;
REVOKE ALL ON FUNCTION private.sent_practice_help(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;

DO $edit$
DECLARE target constant regprocedure:='private.sent_practice_sheet(private.sent_practice,private.sent_practice_recipients)'; source text;
 old_text constant text:=$t$     'right',private.sent_practice_answer_text(v.snapshot,v.snapshot#>>'{answerKey,answer}')) ORDER BY q.n)
$t$;
 new_text constant text:=$t$     'right',private.sent_practice_answer_text(v.snapshot,v.snapshot#>>'{answerKey,answer}'))
     ||coalesce(private.sent_practice_help(q.item,q.version),'{}'::jsonb) ORDER BY q.n)
$t$;
BEGIN
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM 'f5a2f1096eff597d92cca2fe5be1483decc281a0711da6ec1a5c6258ae96155c'
 THEN RAISE EXCEPTION 'sent_practice_source_drift'; END IF;
 source:=pg_get_functiondef(target);
 IF length(source)-length(replace(source,old_text,''))<>length(old_text) THEN RAISE EXCEPTION 'sent_practice_place_changed'; END IF;
 EXECUTE replace(source,old_text,new_text);
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '144910374c3790f256b6e10048ff43d8be4d9420627865a2123e3e7f893c2f8d'
 THEN RAISE EXCEPTION 'sent_practice_result_changed'; END IF;
END;
$edit$;

COMMIT;
