-- Emergency restore only. Requires separate approval. Returns the previous rules, functions and views.
-- Refuses once any pupil has started a course again, because the previous rules cannot hold two starts.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '15s';
SET LOCAL transaction_timeout = '15s';

DO $guard$
BEGIN
 IF current_user <> 'postgres' OR current_setting('server_version_num')::int / 10000 <> 17
    OR current_setting('session_replication_role') <> 'origin'
 THEN RAISE EXCEPTION 'repeat_year_execution_profile_required'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-sprint18-hosted-forward-v1',0))
    OR NOT pg_try_advisory_xact_lock(hashtextextended('haiedu-curriculum-transition-global-writer-v1',0))
 THEN RAISE EXCEPTION 'repeat_year_install_busy' USING ERRCODE='55P03'; END IF;
 LOCK TABLE private.course_starts,private.school_pupil_places IN ACCESS EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM private.course_starts) OR EXISTS(SELECT 1 FROM private.earlier_skill_records)
    OR EXISTS(SELECT 1 FROM private.school_pupil_places WHERE start_again)
    OR EXISTS(SELECT 1 FROM private.school_pupil_place_history WHERE start_again)
 THEN RAISE EXCEPTION 'repeat_year_in_use'; END IF;
END;
$guard$;

DO $edits$
DECLARE pin record; edit record; source text;
BEGIN
 CREATE TEMP TABLE repeat_year_pins ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.scoped_chapter_baseline(uuid,uuid,uuid)',
   '7d56bfdd25b8776ec4e9df857bb21223c49b7924694bef45abdc6b35c15c2c0a',
   '997ab14909a138798b5a865983ddf0e542303f54ea834af73ea45e7645637b09'),
  ('private.governed_skill_ready(uuid,uuid,uuid,uuid)',
   '4c38d74dd92d323f2d9d92f227ca6d44d2c7e5fcfdc64b3d638071dbe9dc1082',
   '195fbe27ff9ca4b6d672fb55ccbaa6c224a519a744dbfee8bc34334f3e364699'),
  ('private.prepare_governed_lifecycle(uuid,uuid)',
   '82e788e061b85e2c6a0b741331758a36a82ce6d538e8d4bfae640d9aa26c3f6d',
   '7bb6b8993d80bb256812b63ea54a610a731363987380d2e324f59829634c6742'),
  ('private.mastery_form_item_seen(uuid,uuid)',
   '30808fd2bd7e31e6d53bece0c3bd93fda6d4e59a3b39f34de72639ffd43f49b0',
   '897804d4d1a9dc23dc6f66115871edb2354cbb1d0a35d91716875d70beaa8cc6'),
  ('private.source_family_seen(uuid,uuid,uuid)',
   '31cf6677f8b982e9c872a234b47782688f53db8c16bed03711a21c7453affcb5',
   '2406778e242db9459967d70b7fbf7603557db8a4320808997773c58c0aea8d50'),
  ('private.source_family_reserved(uuid,uuid,uuid)',
   '3a194cff342dc817e07918e86c0207b366af0658a4a219a5931cc438d2928197',
   'daeec1e3e10e6b72da0bdc4209496c42dafd3f4df270e74e3fc5086dde87cd3b'),
  ('private.guard_registered_mastery_form_exposure()',
   'b10ca37f2e1e14e18462ea6ae29603c7a52fd3a33a8169702bd1754ad5cd1313',
   '7f45816c80de81e1ca124566deed0a2ac0965a688c406d6107ee3facbb46387b'),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',
   '0df2e917f6676b0f3cec7d42bcdeec980ee8da914c9966330208ba0f9afd61ce',
   '4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572'),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',
   '9d20b194d29b85f86b8314c96196b0b36dd9a9fa447d5c8fc6e8291899ea0df7',
   '41b61c41d260159135cd18dc5a2b2847e2ea2b10fdf3671097b39752f9fe413f'),
  ('public.service_start_governed_session_atomic(uuid,uuid,uuid,uuid,uuid,uuid,uuid[])',
   'e75e31610ca140040a68005e1145afa12dfff09f784c6b7ba91f18ecc09d4718',
   '06358916501e9b7d2ea2046703b5edb6d347193357cdff16ae85e9fdcbf48f50'),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',
   'f740106393ba940ae02a0e6f43a411c87d3420ab29c86cf5ff1234a31bb27ab0',
   'c37415c6388f956b6ed5703493c8f001a9c3a0cdbed18fa712efc2aa70c8ea9a'),
  ('private.student_unit_guides(uuid,uuid,uuid,uuid,uuid)',
   '97bbd56ab1d6aa29e1ce331ba286314baa20d74e5b399dd23b479232860de62c',
   '71acff7e0ee6db36de0a7e3beb97f1b25d6b58a69650eab9271f62da72946214'),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',
   '9b1b3555408e761b1607fa9e475295e5aea6132e9820b4dc8a9e52d9a83b2402',
   'dd9e93d7658b7dd47a083ebe3c7dd797b20115a517b686ef8d5fd3f8cd731ce5'),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',
   '0137e706613ccf15146cc498c4f423f07cda9cdfe7223db266192227e2152d82',
   '7d7ed1bba29fb3c3223d073df568949146ce2a6d62d4ee39f0b072226ddab7d1'),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb)',
   'bbde5a4961f7300ff9368c41e46edd0446eb527052f659c86fc4775b1e29e17e',
   '9a4191d176ed30992c3069ec410e562f2341b527b499360d10aecc41c59311d2'),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)',
   '8b50ddfc93d15b3a0c61394dcc52060981d7fe4fbe7bfcf1dd288569bc464803',
   'ca2b7d4884d908d66600a709c460dd1f5735451eb74ca5277cfbabbd9e50502b'),
  ('public.guard_initial_diagnostic()',
   '0bd70308c6c6e2b370445470980f2cd0e32ff469dcbe6fb6bd079f095a313d51',
   '8ae6414914c9bb46a8653db3d3d19c1d93da67653633458dadbab38ffe9f065e'),
  ('public.has_completed_chapter_diagnostic(uuid,text)',
   'd6750e234c3e89325e6def1db19aab394fae8375023e507fbeb823e8808cb2a1',
   '0ac5eaa57d411775950961913cd279c7b75c6e05feb6300510319f40937f6458'),
  ('private.curriculum_work_fingerprint(uuid,text,uuid)',
   'bf945b253b518bfd5f06419590853fb5ffda19d23c1377bba7dd2cbb3f8e16a3',
   '756dc4a052ab8937931fd66a916c05f6f1222e306dbb9816a83a6bd903b03ad5'),
  ('private.baseline_source_evidence_fingerprint(uuid)',
   '8e18021ed35508e9ecf7dfafce3efde58dd235265a282f9e0c9a1168bff4dd9f',
   '89ca47d9dfd7f761c8b70f8ef79f724c9265c727b2c271b809da8d9db2fef01b'),
  ('private.curriculum_transition_observe(jsonb)',
   '4d79c35ba72845f45e5f20eb7c90274b6ff3ac4cac490c291a4b687054952a05',
   '03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a'),
  ('private.erase_student_data_legacy(uuid)',
   '5dafdc4a87f6fd90340aff26c68531c7296899f944515b5e3705b2bc25348c1f',
   '137d75416a319e9e475f62c06bf86cd290d0b88a1187aa852729ea4528188fe8'),
  ('private.keep_school_pupil_place()',
   'b20c58c4e50a77ed6c6de58c15b31e44813e521c9196d9521cf5af798c8f4e5c',
   '5be55c4d9ef6c85a6c9e7eb547ab1a45a55d5d40cd63ccc1ce6336e3e45f498f'),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',
   'dc34a9c49a4aa9f07d47a906424c93329326589ac95b21737fd774c9d9db97ab',
   'dfb137c7f33e91a0a4fb4a7f2b518d0138c41f79ccd0f70914da84af6db40ef6'),
  ('public.service_school_pupils_v1(uuid,uuid,uuid)',
   '7620f4e68c3902f685d4119c5be28e7e30aa3241d1e58eceb41fe5f68006da62',
   'dddcc059e96c350e96ed94e5e5404c12312f774d94ea89c67472e3f980ea785d')
 ) AS v(signature,before_hash,after_hash);
 FOR pin IN SELECT * FROM pg_temp.repeat_year_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.before_hash THEN RAISE EXCEPTION 'repeat_year_source_drift: %',pin.signature; END IF;
 END LOOP;
 FOR edit IN SELECT * FROM (VALUES
  ('public.service_school_pupils_v1(uuid,uuid,uuid)',1,
   $t$'version',coalesce(p.version,0),'startAgain',coalesce(p.start_again,false),
     'earlierGradeIds',private.earlier_course_grades(n.membership_id,p_year),$t$,
   $t$'version',coalesce(p.version,0),$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$  perform private.apply_course_starts(v_member,p_year,true);
  v_done:=v_done+1;$t$,
   $t$  v_done:=v_done+1;$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$class_label=excluded.class_label,start_again=excluded.start_again,version=$t$,
   $t$class_label=excluded.class_label,version=$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$   -- A page that does not send the choice leaves it as it was.
   v_again:=v_outcome<>'leaving' and coalesce((change->>'startAgain')::boolean,v_again,false);
   insert into private.school_pupil_places as p(academic_year_id,school_id,membership_id,outcome,grade_id,class_label,start_again,decided_by)
   values(p_year,p_school,v_member,v_outcome,v_grade.id,v_label,v_again,p_actor)$t$,
   $t$   insert into private.school_pupil_places as p(academic_year_id,school_id,membership_id,outcome,grade_id,class_label,decided_by)
   values(p_year,p_school,v_member,v_outcome,v_grade.id,v_label,p_actor)$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$select version,start_again into v_now,v_again from$t$,
   $t$select version into v_now from$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$v_done integer:=0; v_again boolean;$t$,
   $t$v_done integer:=0;$t$),
  ('private.keep_school_pupil_place()',1,
   $t$outcome,grade_id,class_label,start_again,decided_by,decided_at)
 values(old.membership_id,old.academic_year_id,old.outcome,old.grade_id,old.class_label,old.start_again,$t$,
   $t$outcome,grade_id,class_label,decided_by,decided_at)
 values(old.membership_id,old.academic_year_id,old.outcome,old.grade_id,old.class_label,$t$),
  ('private.keep_school_pupil_place()',1,
   $t$(new.outcome,new.grade_id,new.class_label,new.start_again) is not distinct from (old.outcome,old.grade_id,old.class_label,old.start_again)$t$,
   $t$(new.outcome,new.grade_id,new.class_label) is not distinct from (old.outcome,old.grade_id,old.class_label)$t$),
  ('private.erase_student_data_legacy(uuid)',1,
   $t$   'private.curriculum_work_holds.student_id',
   'private.course_starts.student_id','private.earlier_skill_records.student_id',
$t$,
   $t$   'private.curriculum_work_holds.student_id',
$t$),
  ('private.curriculum_transition_observe(jsonb)',1,
   $t$FROM public.current_learning_sessions_v obs_old$t$,
   $t$FROM public.learning_sessions obs_old$t$),
  ('private.baseline_source_evidence_fingerprint(uuid)',1,
   $t$to_jsonb(s)-'course_start'$t$,
   $t$to_jsonb(s)$t$),
  ('private.curriculum_work_fingerprint(uuid,text,uuid)',1,
   $t$'source',to_jsonb(s)-'course_start'$t$,
   $t$'source',to_jsonb(s)$t$),
  ('public.has_completed_chapter_diagnostic(uuid,text)',1,
   $t$public.current_learning_sessions_v$t$,
   $t$public.learning_sessions$t$),
  ('public.guard_initial_diagnostic()',2,
   $t$s.status='completed' and s.course_start=new.course_start and s.id<>new.id$t$,
   $t$s.status='completed' and s.id<>new.id$t$),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)',1,
   $t$curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code and course_start=private.current_course_start(p_student_id,p_curriculum_release_id) for update;$t$,
   $t$curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code for update;$t$),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb)',1,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
    and course_start=private.current_course_start(p_student_id,p_curriculum_release_id)
$t$,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
$t$),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',1,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
    and course_start=private.current_course_start(p_student_id,p_curriculum_release_id)
$t$,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
$t$),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',1,
   $t$unit_code=p_unit_code and course_start=private.current_course_start(p_student_id,p_curriculum_release_id) and mode='mastery_check' and status='active'$t$,
   $t$unit_code=p_unit_code and mode='mastery_check' and status='active'$t$),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',1,
   $t$unit_code = p_unit_code and course_start = private.current_course_start(p_student_id,p_curriculum_release_id) and status = 'active'$t$,
   $t$unit_code = p_unit_code and status = 'active'$t$),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',1,
   $t$unit_code = p_unit_code and course_start = private.current_course_start(p_student_id,p_curriculum_release_id) and mode = 'diagnostic' and status = 'completed'$t$,
   $t$unit_code = p_unit_code and mode = 'diagnostic' and status = 'completed'$t$),
  ('private.student_unit_guides(uuid,uuid,uuid,uuid,uuid)',1,
   $t$public.current_learning_sessions_v s$t$,
   $t$public.learning_sessions s$t$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',1,
   $t$s.curriculum_release_id=p_release_id and s.course_start=private.current_course_start(p_student_id,p_release_id) and s.status='completed'$t$,
   $t$s.curriculum_release_id=p_release_id and s.status='completed'$t$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',1,
   $t$s.curriculum_release_id=p_release_id and s.course_start=private.current_course_start(p_student_id,p_release_id) and s.status='active'$t$,
   $t$s.curriculum_release_id=p_release_id and s.status='active'$t$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',1,
   $t$curriculum_release_id=p_release_id and unit_code=u.unit_code_snapshot and course_start=private.current_course_start(p_student_id,p_release_id);$t$,
   $t$curriculum_release_id=p_release_id and unit_code=u.unit_code_snapshot;$t$),
  ('public.service_start_governed_session_atomic(uuid,uuid,uuid,uuid,uuid,uuid,uuid[])',1,
   $t$public.current_learning_sessions_v prior$t$,
   $t$public.learning_sessions prior$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$public.current_learning_sessions_v last$t$,
   $t$public.learning_sessions last$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$public.current_learning_sessions_v previous$t$,
   $t$public.learning_sessions previous$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',2,
   $t$public.current_item_exposures_v e$t$,
   $t$public.student_item_exposure_events e$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$join public.current_learning_sessions_v ls on ls.id=old.session_id$t$,
   $t$join public.learning_sessions ls on ls.id=old.session_id$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$curriculum_release_id=bp.curriculum_release_id and unit_code=code and course_start=private.current_course_start(p_student_id,bp.curriculum_release_id);$t$,
   $t$curriculum_release_id=bp.curriculum_release_id and unit_code=code;$t$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',1,
   $t$from public.current_item_exposures_v e where e.student_id=p_student_id$t$,
   $t$from public.student_item_exposure_events e where e.student_id=p_student_id$t$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',2,
   $t$from public.current_attempts_v where student_id=p_student_id$t$,
   $t$from public.attempts where student_id=p_student_id$t$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',1,
   $t$st.curriculum_release_id=s.curriculum_release_id and st.unit_code=s.unit_code and st.course_start=s.course_start$t$,
   $t$st.curriculum_release_id=s.curriculum_release_id and st.unit_code=s.unit_code$t$),
  ('private.guard_registered_mastery_form_exposure()',1,
   $t$public.current_learning_sessions_v s$t$,
   $t$public.learning_sessions s$t$),
  ('private.source_family_reserved(uuid,uuid,uuid)',1,
   $t$public.current_learning_sessions_v s$t$,
   $t$public.learning_sessions s$t$),
  ('private.source_family_seen(uuid,uuid,uuid)',1,
   $t$public.current_attempts_v a$t$,
   $t$public.attempts a$t$),
  ('private.source_family_seen(uuid,uuid,uuid)',1,
   $t$public.current_learning_sessions_v s$t$,
   $t$public.learning_sessions s$t$),
  ('private.source_family_seen(uuid,uuid,uuid)',1,
   $t$join public.learning_session_items li on li.id=e.session_item_id join public.current_learning_sessions_v es on es.id=li.session_id$t$,
   $t$join public.learning_session_items li on li.id=e.session_item_id$t$),
  ('private.mastery_form_item_seen(uuid,uuid)',1,
   $t$public.current_attempts_v$t$,
   $t$public.attempts$t$),
  ('private.mastery_form_item_seen(uuid,uuid)',1,
   $t$public.current_learning_sessions_v s$t$,
   $t$public.learning_sessions s$t$),
  ('private.mastery_form_item_seen(uuid,uuid)',1,
   $t$public.current_item_exposures_v$t$,
   $t$public.student_item_exposure_events$t$),
  ('private.prepare_governed_lifecycle(uuid,uuid)',1,
   $t$curriculum_release_id=b.curriculum_release_id and unit_code=code and course_start=private.current_course_start(p_student,b.curriculum_release_id) for update$t$,
   $t$curriculum_release_id=b.curriculum_release_id and unit_code=code for update$t$),
  ('private.governed_skill_ready(uuid,uuid,uuid,uuid)',2,
   $t$from public.current_attempts_v$t$,
   $t$from public.attempts$t$),
  ('private.scoped_chapter_baseline(uuid,uuid,uuid)',1,
   $t$where s.student_id=p_student and s.course_start=private.current_course_start(p_student,p_release) and s.mode='diagnostic' and s.status='completed'$t$,
   $t$where s.student_id=p_student and s.mode='diagnostic' and s.status='completed'$t$)
 ) AS v(signature,places,old_text,new_text) LOOP
  source:=pg_get_functiondef(to_regprocedure(edit.signature));
  IF length(source)-length(replace(source,edit.old_text,''))<>edit.places*length(edit.old_text)
  THEN RAISE EXCEPTION 'repeat_year_place_changed: %',edit.signature; END IF;
  EXECUTE replace(source,edit.old_text,edit.new_text);
 END LOOP;
 FOR pin IN SELECT * FROM pg_temp.repeat_year_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.after_hash THEN RAISE EXCEPTION 'repeat_year_result_changed: %',pin.signature; END IF;
  UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=pin.after_hash
   WHERE function_oid=to_regprocedure(pin.signature) AND guarded_sha256=pin.before_hash;
 END LOOP;
END;
$edits$;

DO $views$
DECLARE pin record; source text;
BEGIN
 FOR pin IN SELECT * FROM (VALUES
  ('public.chapter_review_summary_v','921175fb379a8059273dc348c1786f966928606b7cf39edd47193ac218309e19',
   $t$LEFT JOIN current_cycle c ON ((c.chapter_mastery_state_id = s.id)));$t$,
   $t$LEFT JOIN current_cycle c ON ((c.chapter_mastery_state_id = s.id)))
  WHERE (s.course_start = private.current_course_start(s.student_id, s.curriculum_release_id));$t$),
  ('public.chapter_review_coverage_v','cbf833397e37bd4fcc8bcc32b818d4c4f6761252aab6d9cb9721f27ec8397814',
   $t$LEFT JOIN current_cycle c ON ((c.chapter_mastery_state_id = s.id)));$t$,
   $t$LEFT JOIN current_cycle c ON ((c.chapter_mastery_state_id = s.id)))
  WHERE (s.course_start = private.current_course_start(s.student_id, s.curriculum_release_id));$t$),
  ('public.chapter_review_skill_attention_inputs_v','8326fcda403079a302d9027a15f5c084b7a7e1020d874ccf870d5052690417d9',
   $t$(f.skill_id = r.skill_id))))$t$,
   $t$(f.skill_id = r.skill_id))))
  WHERE (s.course_start = private.current_course_start(s.student_id, s.curriculum_release_id))$t$)
 ) AS v(name,before_hash,old_text,new_text) LOOP
  source:=pg_get_viewdef(to_regclass(pin.name));
  IF length(source)-length(replace(source,pin.new_text,''))<>length(pin.new_text)
  THEN RAISE EXCEPTION 'repeat_year_view_drift: %',pin.name; END IF;
  EXECUTE format('CREATE OR REPLACE VIEW %s WITH (security_invoker = true) AS %s',pin.name,replace(source,pin.new_text,pin.old_text));
  IF encode(sha256(convert_to(pg_get_viewdef(to_regclass(pin.name)),'UTF8')),'hex') IS DISTINCT FROM pin.before_hash
  THEN RAISE EXCEPTION 'repeat_year_view_result_changed: %',pin.name; END IF;
 END LOOP;
END;
$views$;

DROP TRIGGER start_course_on_joining ON public.institutional_class_enrollments;
DROP TRIGGER attempts_course_start ON public.attempts;
DROP TRIGGER learning_sessions_course_start ON public.learning_sessions;
DROP TRIGGER chapter_mastery_states_course_start ON public.chapter_mastery_states;
DROP VIEW public.current_learning_sessions_v,public.current_chapter_mastery_states_v,
  public.current_attempts_v,public.current_item_exposures_v;
DROP FUNCTION private.start_course_on_joining();
DROP FUNCTION private.apply_course_starts(uuid,uuid,boolean);
DROP FUNCTION private.earlier_course_grades(uuid,uuid);
DROP FUNCTION private.guard_attempt_course_start();
DROP FUNCTION private.stamp_course_start();
DROP FUNCTION private.current_course_start(uuid,uuid);

-- Dropping the column also removes the rules that include it. The previous rules return below.
ALTER TABLE public.chapter_mastery_states DROP COLUMN course_start;
ALTER TABLE public.chapter_mastery_states ADD CONSTRAINT chapter_mastery_states_student_id_curriculum_release_id_uni_key
  UNIQUE (student_id, curriculum_release_id, unit_code);
ALTER TABLE public.learning_sessions DROP COLUMN course_start;
CREATE UNIQUE INDEX learning_sessions_governed_active_diagnostic_idx ON public.learning_sessions
  (student_id, subject_program_id, governed_unit_id)
  WHERE mode = 'diagnostic' AND status = 'active' AND assessment_policy_binding_id IS NOT NULL;
CREATE UNIQUE INDEX learning_sessions_governed_completed_diagnostic_idx ON public.learning_sessions
  (student_id, subject_program_id, governed_unit_id)
  WHERE mode = 'diagnostic' AND status = 'completed' AND assessment_policy_binding_id IS NOT NULL;
CREATE UNIQUE INDEX learning_sessions_one_active_diagnostic_idx ON public.learning_sessions
  (student_id, unit_code)
  WHERE mode = 'diagnostic' AND status = 'active' AND assessment_policy_binding_id IS NULL;
CREATE UNIQUE INDEX learning_sessions_one_completed_diagnostic_idx ON public.learning_sessions
  (student_id, unit_code)
  WHERE mode = 'diagnostic' AND status = 'completed' AND assessment_policy_binding_id IS NULL;
CREATE UNIQUE INDEX learning_sessions_one_active_mastery_check_idx ON public.learning_sessions
  (student_id, curriculum_release_id, unit_code)
  WHERE mode = 'mastery_check' AND status = 'active';
ALTER TABLE private.school_pupil_places DROP COLUMN start_again;
ALTER TABLE private.school_pupil_place_history DROP COLUMN start_again;
DROP TABLE private.earlier_skill_records;
DROP TABLE private.course_starts;

COMMIT;
