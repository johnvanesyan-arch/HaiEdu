-- Question and answer rows, and the lists of questions in each assessment form,
-- are read directly only by administrators and content administrators.
-- Teacher pages receive pupil results and sent practice from server functions,
-- which use the service role and are not affected.
-- No row, grant, function or learner access changes.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
 THEN RAISE EXCEPTION 'teacher_question_access_execution_profile_required'; END IF;
 IF 4<>(SELECT count(*) FROM pg_policies p JOIN (VALUES
      ('items','items_staff_read'),
      ('item_answer_keys','answer_keys_staff_only'),
      ('assessment_forms','assessment_forms_staff_read'),
      ('assessment_form_items','assessment_form_items_staff_read')
    ) AS pins(t,n) ON p.schemaname='public' AND p.tablename=pins.t AND p.policyname=pins.n
    WHERE p.cmd='SELECT' AND p.permissive='PERMISSIVE' AND p.roles='{authenticated}' AND md5(p.qual)='6b11a9bc0cdca65a36528b8aa79105e2')
 THEN RAISE EXCEPTION 'teacher_question_access_rules_changed'; END IF;
END;
$guard$;

ALTER POLICY items_staff_read ON public.items USING (private.current_user_role() = ANY (ARRAY['admin'::public.user_role,'content_admin'::public.user_role]));
ALTER POLICY answer_keys_staff_only ON public.item_answer_keys USING (private.current_user_role() = ANY (ARRAY['admin'::public.user_role,'content_admin'::public.user_role]));
ALTER POLICY assessment_forms_staff_read ON public.assessment_forms USING (private.current_user_role() = ANY (ARRAY['admin'::public.user_role,'content_admin'::public.user_role]));
ALTER POLICY assessment_form_items_staff_read ON public.assessment_form_items USING (private.current_user_role() = ANY (ARRAY['admin'::public.user_role,'content_admin'::public.user_role]));

DO $check$
BEGIN
 IF 4<>(SELECT count(*) FROM pg_policies p JOIN (VALUES
      ('items','items_staff_read'),
      ('item_answer_keys','answer_keys_staff_only'),
      ('assessment_forms','assessment_forms_staff_read'),
      ('assessment_form_items','assessment_form_items_staff_read')
    ) AS pins(t,n) ON p.schemaname='public' AND p.tablename=pins.t AND p.policyname=pins.n
    WHERE p.cmd='SELECT' AND p.permissive='PERMISSIVE' AND p.roles='{authenticated}' AND md5(p.qual)='8d3c1a3d5c859d60db4c209b54ca35a9')
 THEN RAISE EXCEPTION 'teacher_question_access_not_applied'; END IF;
END;
$check$;
COMMIT;
