-- LOCAL PROPOSAL ONLY: non-owning result backlinks for existing native answers.
-- This helper acquires no gates, grants no authority and performs no writes.
-- The caller must first enforce the unchanged APPLY footprint firewall, then
-- independently resolve OLD/NEW ownership and verify its already-held gates.
-- All other routing changes retain the ordinary global-exclusive policy.

CREATE OR REPLACE FUNCTION private.ct_answer_link_update_safe(
 p_relation text,p_old jsonb,p_new jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
 SET timezone='UTC' SET datestyle='ISO, YMD' AS $function$
DECLARE ct_keys text[]; ct_key text; ct_pointer uuid; ct_old_pointer uuid; ct_new_pointer uuid;
 ct_session public.learning_sessions%rowtype; ct_item public.learning_session_items%rowtype;
 ct_attempt public.attempts%rowtype; ct_state public.chapter_mastery_states%rowtype;
 ct_mastery public.mastery_check_attempts%rowtype; ct_review public.chapter_review_sessions%rowtype;
 ct_scope uuid[]; ct_related_scope uuid[];
BEGIN
 IF jsonb_typeof(p_old) IS DISTINCT FROM 'object' OR jsonb_typeof(p_new) IS DISTINCT FROM 'object'
 THEN RETURN false; END IF;
 CASE p_relation
 WHEN 'public.learning_session_items' THEN
   -- Exact current coordination routing array, excluding attempt_id only.
   ct_keys:=ARRAY['id','item_id','session_id','skill_id','task_set_version_id'];
 WHEN 'public.student_item_exposure_events' THEN
   -- Exact current coordination routing array, excluding attempt_id only.
   ct_keys:=ARRAY['assessment_blueprint_id','curriculum_release_id','id','item_family_id',
     'item_id','item_template_id','session_id','session_item_id','student_id'];
 WHEN 'public.chapter_review_requirements' THEN
   -- Exact reviewed PK/FK routing array, excluding the qualifying result link.
   ct_keys:=ARRAY['chapter_mastery_state_id','id','originating_mastery_attempt_id'];
 ELSE RETURN false;
 END CASE;
 FOREACH ct_key IN ARRAY ct_keys LOOP
   IF p_old->ct_key IS DISTINCT FROM p_new->ct_key THEN RETURN false; END IF;
 END LOOP;

 IF p_relation IN ('public.learning_session_items','public.student_item_exposure_events') THEN
   -- One-way fill only. Clearing or replacing an existing attempt stays global.
   IF p_old->>'attempt_id' IS NOT NULL OR p_new->>'attempt_id' IS NULL THEN RETURN false; END IF;
   ct_pointer:=(p_new->>'attempt_id')::uuid;
   SELECT * INTO ct_attempt FROM public.attempts WHERE id=ct_pointer;
   IF NOT FOUND THEN RETURN false; END IF;
   SELECT * INTO ct_session FROM public.learning_sessions WHERE id=(p_new->>'session_id')::uuid;
   IF NOT FOUND THEN RETURN false; END IF;
   IF ct_session.student_id IS NULL OR ct_session.assessment_blueprint_id IS NULL
     OR ct_attempt.learning_session_item_id IS NULL
     OR ct_attempt.item_id IS NULL OR ct_attempt.skill_id IS NULL THEN RETURN false; END IF;
   ct_scope:=private.ct_row_programmes('public.learning_sessions',to_jsonb(ct_session));
   IF cardinality(ct_scope) IS DISTINCT FROM 1 THEN RETURN false; END IF;
   IF ct_attempt.learning_session_id IS DISTINCT FROM ct_session.id
     OR ct_attempt.student_id IS DISTINCT FROM ct_session.student_id
     OR ct_attempt.curriculum_release_id IS DISTINCT FROM ct_session.curriculum_release_id
     OR ct_attempt.assessment_blueprint_id IS DISTINCT FROM ct_session.assessment_blueprint_id
   THEN RETURN false; END IF;
   ct_related_scope:=private.ct_row_programmes('public.attempts',to_jsonb(ct_attempt));
   IF ct_related_scope IS DISTINCT FROM ct_scope THEN RETURN false; END IF;

   IF p_relation='public.learning_session_items' THEN
     RETURN p_new->>'id' IS NOT NULL AND p_new->>'item_id' IS NOT NULL
       AND p_new->>'skill_id' IS NOT NULL
       AND ct_attempt.learning_session_item_id IS NOT DISTINCT FROM (p_new->>'id')::uuid
       AND ct_attempt.item_id IS NOT DISTINCT FROM (p_new->>'item_id')::uuid
       AND ct_attempt.skill_id IS NOT DISTINCT FROM (p_new->>'skill_id')::uuid;
   END IF;

   SELECT * INTO ct_item FROM public.learning_session_items WHERE id=(p_new->>'session_item_id')::uuid;
   IF NOT FOUND THEN RETURN false; END IF;
   -- The real recorder links LSI first, then finalizes that exact exposure.
   RETURN ct_item.session_id IS NOT DISTINCT FROM ct_session.id
     AND ct_item.item_id IS NOT DISTINCT FROM (p_new->>'item_id')::uuid
     AND ct_item.attempt_id IS NOT DISTINCT FROM ct_pointer
     AND ct_attempt.learning_session_item_id IS NOT DISTINCT FROM ct_item.id
     AND ct_attempt.item_id IS NOT DISTINCT FROM ct_item.item_id
     AND ct_attempt.skill_id IS NOT DISTINCT FROM ct_item.skill_id
     AND (p_new->>'student_id')::uuid IS NOT DISTINCT FROM ct_session.student_id
     AND (p_new->>'curriculum_release_id')::uuid IS NOT DISTINCT FROM ct_session.curriculum_release_id
     AND (p_new->>'assessment_blueprint_id')::uuid IS NOT DISTINCT FROM ct_session.assessment_blueprint_id;
 END IF;

 ct_old_pointer:=(p_old->>'qualifying_review_session_id')::uuid;
 ct_new_pointer:=(p_new->>'qualifying_review_session_id')::uuid;
 -- Permit setting a missing result or clearing the old same-state result on
 -- the existing mastery-failure UPSERT reset. Never replace one result by another.
 IF (ct_old_pointer IS NULL)=(ct_new_pointer IS NULL) THEN RETURN false; END IF;
 ct_pointer:=coalesce(ct_new_pointer,ct_old_pointer);
 SELECT * INTO ct_state FROM public.chapter_mastery_states
 WHERE id=(p_new->>'chapter_mastery_state_id')::uuid;
 IF NOT FOUND THEN RETURN false; END IF;
 IF ct_state.student_id IS NULL OR ct_state.curriculum_release_id IS NULL THEN RETURN false; END IF;
 ct_scope:=private.ct_row_programmes('public.chapter_mastery_states',to_jsonb(ct_state));
 IF cardinality(ct_scope) IS DISTINCT FROM 1 THEN RETURN false; END IF;
 SELECT * INTO ct_mastery FROM public.mastery_check_attempts
 WHERE id=(p_new->>'originating_mastery_attempt_id')::uuid;
 IF NOT FOUND OR ct_mastery.chapter_mastery_state_id IS DISTINCT FROM ct_state.id THEN RETURN false; END IF;
 SELECT * INTO ct_session FROM public.learning_sessions WHERE id=ct_mastery.learning_session_id;
 IF NOT FOUND OR ct_session.mode IS DISTINCT FROM 'mastery_check'
   OR ct_session.student_id IS DISTINCT FROM ct_state.student_id
   OR ct_session.curriculum_release_id IS DISTINCT FROM ct_state.curriculum_release_id
   OR ct_session.unit_code IS DISTINCT FROM ct_state.unit_code
 THEN RETURN false; END IF;
 ct_related_scope:=private.ct_row_programmes('public.learning_sessions',to_jsonb(ct_session));
 IF ct_related_scope IS DISTINCT FROM ct_scope THEN RETURN false; END IF;
 SELECT * INTO ct_review FROM public.chapter_review_sessions WHERE id=ct_pointer;
 IF NOT FOUND OR ct_review.chapter_mastery_state_id IS DISTINCT FROM ct_state.id
   OR ct_review.review_requirement_id IS DISTINCT FROM (p_new->>'id')::uuid THEN RETURN false; END IF;
 SELECT * INTO ct_session FROM public.learning_sessions WHERE id=ct_review.learning_session_id;
 IF NOT FOUND OR ct_session.mode IS DISTINCT FROM 'chapter_review'
   OR ct_session.student_id IS DISTINCT FROM ct_state.student_id
   OR ct_session.curriculum_release_id IS DISTINCT FROM ct_state.curriculum_release_id
   OR ct_session.unit_code IS DISTINCT FROM ct_state.unit_code
 THEN RETURN false; END IF;
 ct_related_scope:=private.ct_row_programmes('public.chapter_review_sessions',to_jsonb(ct_review));
 RETURN ct_related_scope IS NOT DISTINCT FROM ct_scope;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;$function$;

REVOKE ALL ON FUNCTION private.ct_answer_link_update_safe(text,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Coordination integration snippets (parent owns integration; not executed here):
-- Resolver CASE: review sessions already derive only from their state/session,
-- so these canonical requirement refs introduce no requirement/review cycle.
-- WHEN 'public.chapter_review_requirements' THEN ct_direct:=ARRAY[]::text[];
--   ct_refs:=ARRAY['chapter_mastery_state_id=public.chapter_mastery_states',
--     'originating_mastery_attempt_id=public.mastery_check_attempts',
--     'qualifying_review_session_id=public.chapter_review_sessions']::text[];
-- Routing CASE (all other columns must stay equal in this exception helper):
-- WHEN 'public.chapter_review_requirements' THEN ct_keys:=ARRAY[
--   'chapter_mastery_state_id','id','originating_mastery_attempt_id',
--   'qualifying_review_session_id']::text[];
-- Exact column/PK-FK installation assertion tuple:
-- ('public.chapter_review_requirements',ARRAY['cancelled_at','chapter_mastery_state_id',
--   'created_at','id','originating_mastery_attempt_id','qualifying_review_session_id',
--   'required_after_attempt','required_at','satisfied_at','status']::text[],
--   ARRAY['chapter_mastery_state_id','id','originating_mastery_attempt_id',
--   'qualifying_review_session_id']::text[])
