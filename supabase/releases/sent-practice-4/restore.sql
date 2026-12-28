-- Undoes sent-practice-4 exactly. Changes no records, so it can run at any time; practice already sent still opens.
-- The page then shows each mistake without a hint or example.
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
DECLARE target constant regprocedure:='private.sent_practice_sheet(private.sent_practice,private.sent_practice_recipients)'; source text;
 old_text constant text:=$t$     'right',private.sent_practice_answer_text(v.snapshot,v.snapshot#>>'{answerKey,answer}'))
     ||coalesce(private.sent_practice_help(q.item,q.version),'{}'::jsonb) ORDER BY q.n)
$t$;
 new_text constant text:=$t$     'right',private.sent_practice_answer_text(v.snapshot,v.snapshot#>>'{answerKey,answer}')) ORDER BY q.n)
$t$;
BEGIN
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM '144910374c3790f256b6e10048ff43d8be4d9420627865a2123e3e7f893c2f8d'
 THEN RAISE EXCEPTION 'sent_practice_source_drift'; END IF;
 source:=pg_get_functiondef(target);
 IF length(source)-length(replace(source,old_text,''))<>length(old_text) THEN RAISE EXCEPTION 'sent_practice_place_changed'; END IF;
 EXECUTE replace(source,old_text,new_text);
 IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=target) IS DISTINCT FROM 'f5a2f1096eff597d92cca2fe5be1483decc281a0711da6ec1a5c6258ae96155c'
 THEN RAISE EXCEPTION 'sent_practice_result_changed'; END IF;
END;
$edit$;

DROP FUNCTION private.sent_practice_help(uuid,integer);

COMMIT;
