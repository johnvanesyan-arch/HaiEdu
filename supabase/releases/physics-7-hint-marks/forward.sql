-- Apply once, separately and with John's approval. No function deploy and no page change with it.
-- Removes the stray ** marks around "0 °C" in one published Physics 7 help entry, which serves four questions.
-- Not one word changes. The earlier text stays in the history. No question, answer or student record changes.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';

DO $edit$
DECLARE guide public.item_template_remediation_guides%ROWTYPE; latest public.remediation_guide_authoring_versions%ROWTYPE; text_now text;
 why constant text := 'Removed stray ** marks around 0 °C by owner decision; wording unchanged.';
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'hint_marks_busy' USING ERRCODE='55P03'; END IF;
 SELECT g.* INTO guide FROM public.item_template_remediation_guides g JOIN public.item_templates t ON t.id=g.item_template_id
  WHERE t.code='PHY7-U02-S08-T01-RELATE-TEMPERATURE-MOTION' AND g.trigger_error_code IS NULL AND g.status='published' FOR UPDATE OF g;
 IF NOT FOUND OR encode(sha256(convert_to(guide.strategy_hy,'UTF8')),'hex')<>'619cde6dffb9e045725feb42138c521a47aeffa28d14806f0f3706517f196638'
 THEN RAISE EXCEPTION 'hint_marks_text_changed'; END IF;
 SELECT a.* INTO latest FROM public.remediation_guide_authoring_versions a
  WHERE a.guide_scope='template' AND a.guide_source_id=guide.id ORDER BY a.authoring_version DESC LIMIT 1;
 -- The editor opens the latest saved version; an unpublished edit there must not be overwritten.
 IF NOT FOUND OR latest.lifecycle_status<>'published' OR latest.content_snapshot->>'strategyHy' IS DISTINCT FROM guide.strategy_hy
 THEN RAISE EXCEPTION 'hint_marks_editor_changed'; END IF;
 text_now := replace(guide.strategy_hy,'**0 °C**','0 °C');
 IF encode(sha256(convert_to(text_now,'UTF8')),'hex')<>'c38431278711f60332fc90dd0e4438f32bc24bdfb5d3c8d52cdf8254ff013a04' THEN RAISE EXCEPTION 'hint_marks_result_changed'; END IF;

 -- Nobody is recorded as a reviewer: the change is made by the system on the owner's decision.
 PERFORM set_config('app.remediation_actor_id','',true), set_config('app.remediation_actor_role','system',true),
  set_config('app.remediation_change_rationale',why,true), set_config('app.remediation_lifecycle_action','published',true);
 UPDATE public.item_template_remediation_guides SET strategy_hy=text_now WHERE id=guide.id RETURNING * INTO guide;
 INSERT INTO public.remediation_guide_authoring_versions(id,guide_scope,guide_source_id,authoring_version,lifecycle_status,content_snapshot,
   reference_metadata,change_rationale,actor_id,actor_role,actor_aal,parent_version_id,published_runtime_version,created_at)
 VALUES (gen_random_uuid(),'template',guide.id,latest.authoring_version+1,'published',jsonb_set(latest.content_snapshot,'{strategyHy}',to_jsonb(text_now)),
   latest.reference_metadata,why,NULL,'system','system',latest.id,guide.guide_version,now());
END;
$edit$;

COMMIT;
