BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '20s';
DO $load$
DECLARE p text := $q$@@PAYLOAD@@$q$; d jsonb; n integer; k constant text := 'haiedu/alg7-u01-final-check-1/';
BEGIN
 IF encode(sha256(convert_to(p,'UTF8')),'hex') <> '@@HASH@@' THEN RAISE EXCEPTION 'final_check_drafts_content_changed'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0)) THEN RAISE EXCEPTION 'final_check_drafts_busy' USING ERRCODE='55P03'; END IF;
 IF EXISTS (SELECT FROM items WHERE code ~ '^ALG7-U01-S0[1-8]-M') OR (SELECT count(*) FROM items WHERE code LIKE 'ALG7-U01-%')<>80
 THEN RAISE EXCEPTION 'final_check_drafts_bank_changed'; END IF;
 d := p::jsonb;
 CREATE TEMP TABLE q ON COMMIT DROP AS
  SELECT 'ALG7-U01-'||(r->>0) code, r, r->>1 form, s.id skill, jsonb_typeof(r->3)='array' choice,
   (ref.config->'sourceProvenance') || jsonb_build_object('printedPages',r->6,
     'pdfPages',(SELECT jsonb_agg(v::int+1 ORDER BY o) FROM jsonb_array_elements_text(r->6) WITH ORDINALITY z(v,o)),
     'exactAnchor',r->7,'exactAnchors',jsonb_build_array(r->7)) src
  FROM jsonb_array_elements(d) r
  JOIN skills s ON s.code='ALG7-U01-'||left(r->>0,3)
  JOIN items ref ON ref.code='ALG7-U01-'||left(r->>0,3)||'-DA01' AND ref.skill_id=s.id;
 IF (SELECT count(*) FROM q)<>48 OR EXISTS (SELECT FROM q WHERE src->>'bookSha256' IS DISTINCT FROM 'c65064d0b04fddf1779b0fc99290568e48d1141e77808d01b4c96131299a578a')
 THEN RAISE EXCEPTION 'final_check_drafts_source_missing'; END IF;
 INSERT INTO item_families(id,skill_id,code,name_hy,description,metadata)
  SELECT md5(k||'family/'||code)::uuid,skill,code||'-F1',code,'Final check draft; accepted by the owner, not published; no specialist review claimed.',
   jsonb_build_object('source',src,'purpose','mastery_check','sourceUnit','ALG7-U01','form',form,'approvalPending',true,'independentNewReasoning',false,
    'nearestQuestion','ALG7-U01-'||(r->>8),'relation',r->>9,'ownerAcceptance','2026-12-29 owner accepted all 48, including the seven close to existing questions') FROM q;
 INSERT INTO item_templates(id,item_family_id,code,template_kind,template_version,status,generation_config)
  SELECT md5(k||'template/'||code)::uuid,md5(k||'family/'||code)::uuid,code||'-T1','fixed',1,'draft',
   '{"authoringProfileVersion":"haiedu-evidence-blueprint-v1","evidenceBlueprintPolicy":"distinct-purpose-v1","requiredEvidencePurposes":["core_understanding"],"misconceptionMappingPolicy":"review_notes_only","enforceUniqueEvidencePurposes":true}' FROM q;
 INSERT INTO items(id,skill_id,item_type,prompt_hy,code,difficulty,difficulty_band,item_family,source_reference,status,review_status,version_no,item_template_id,variant_key,config)
  SELECT md5(k||'item/'||code)::uuid,skill,(CASE WHEN choice THEN 'single_choice' ELSE 'exact_number' END)::item_type,r->>2,code,2,'core','core_understanding',src::text,'draft','needs_review',1,md5(k||'template/'||code)::uuid,'authored_v1',
   jsonb_build_object('feedback',r->>5,'shuffleOptions',true,'evidencePurpose','core_understanding','sprint11dBucket','mastery_check','sourceProvenance',src,'authoringProfileVersion','haiedu-evidence-blueprint-v1')
   ||CASE WHEN choice THEN '{}'::jsonb ELSE '{"responseDefinition":{"label":"Պատասխան","locale":"hy","maxLength":160,"schemaVersion":"haiedu-exact-number-v1"}}'::jsonb END FROM q;
 INSERT INTO item_options(id,item_id,option_key,content_hy,display_order)
  SELECT md5(k||'option/'||code||'/'||o)::uuid,md5(k||'item/'||code)::uuid,substr('ABCD',o::int,1),v,o FROM q, jsonb_array_elements_text(CASE WHEN choice THEN r->3 ELSE '[]' END) WITH ORDINALITY z(v,o);
 INSERT INTO item_answer_keys(item_id,answer)
  SELECT md5(k||'item/'||code)::uuid,CASE WHEN choice THEN r->4 ELSE jsonb_build_object('value',r->>4,'schemaVersion','haiedu-exact-number-v1') END FROM q;
 SET CONSTRAINTS ALL IMMEDIATE;
 SELECT count(*) INTO n FROM q JOIN items i ON i.code=q.code JOIN item_answer_keys a ON a.item_id=i.id
  WHERE i.status='draft' AND i.review_status='needs_review' AND i.prompt_hy=r->>2
   AND CASE WHEN choice THEN (SELECT jsonb_agg(content_hy ORDER BY display_order) FROM item_options WHERE item_id=i.id)=r->3 AND EXISTS(SELECT FROM item_options WHERE item_id=i.id AND to_jsonb(option_key)=a.answer)
        ELSE a.answer->>'value'=r->>4 END;
 IF n<>48 THEN RAISE EXCEPTION 'final_check_drafts_readback_failed:%',n; END IF;
END;
$load$;
COMMIT;
