BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '20s';
DO $undo$
DECLARE ids uuid[]; tpl uuid[]; fam uuid[];
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0)) THEN RAISE EXCEPTION 'final_check_drafts_busy' USING ERRCODE='55P03'; END IF;
 SELECT array_agg(i.id),array_agg(t.id),array_agg(t.item_family_id) INTO ids,tpl,fam FROM items i JOIN item_templates t ON t.id=i.item_template_id
  WHERE i.code ~ '^ALG7-U01-S0[1-8]-M' AND i.id=md5('haiedu/alg7-u01-final-check-1/item/'||i.code)::uuid;
 IF coalesce(cardinality(ids),0)<>48 THEN RAISE EXCEPTION 'final_check_drafts_not_loaded'; END IF;
 IF EXISTS (SELECT FROM items WHERE id=ANY(ids) AND (status<>'draft' OR version_no<>1))
  OR EXISTS (SELECT FROM item_versions WHERE item_id=ANY(ids)) OR EXISTS (SELECT FROM item_reviews WHERE item_id=ANY(ids))
  OR EXISTS (SELECT FROM assessment_pool_items WHERE item_id=ANY(ids)) OR EXISTS (SELECT FROM assessment_form_items WHERE item_id=ANY(ids))
  OR EXISTS (SELECT FROM assessment_blueprint_items WHERE item_id=ANY(ids)) OR EXISTS (SELECT FROM attempts WHERE item_id=ANY(ids))
 THEN RAISE EXCEPTION 'final_check_drafts_in_use'; END IF;
 DELETE FROM item_answer_keys WHERE item_id=ANY(ids);
 DELETE FROM item_options WHERE item_id=ANY(ids);
 DELETE FROM items WHERE id=ANY(ids);
 DELETE FROM item_templates WHERE id=ANY(tpl);
 DELETE FROM item_families WHERE id=ANY(fam);
END;
$undo$;
COMMIT;
