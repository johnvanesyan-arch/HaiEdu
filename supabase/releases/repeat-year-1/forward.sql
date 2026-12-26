-- Apply once, separately, with John's approval, before deploying the matching functions and pages.
-- A pupil who repeats a grade can start the course again. Every pupil has a numbered start for each programme;
-- all existing work is start 1. A repeating pupil's new work carries the next number and learning reads only that
-- start. Earlier sessions, answers and results are not changed. Their skill totals are kept as earlier records.
-- The school admin decides this for each pupil. Nothing changes for any other pupil.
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
 IF to_regclass('private.school_pupil_places') IS NULL
 THEN RAISE EXCEPTION 'repeat_year_source_drift'; END IF;
END;
$guard$;

-- One row for each time a pupil starts a programme again. The first start has no row.
CREATE TABLE private.course_starts (
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_program_id uuid NOT NULL REFERENCES public.subject_programs(id) ON DELETE RESTRICT,
  start_number smallint NOT NULL CHECK (start_number >= 2),
  academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (student_id, subject_program_id, start_number),
  UNIQUE (student_id, subject_program_id, academic_year_id)
);
CREATE INDEX course_starts_programme_idx ON private.course_starts (subject_program_id);
CREATE INDEX course_starts_year_idx ON private.course_starts (academic_year_id);

-- The skill totals of an earlier start, exactly as they were.
CREATE TABLE private.earlier_skill_records (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_program_id uuid NOT NULL REFERENCES public.subject_programs(id) ON DELETE RESTRICT,
  start_number smallint NOT NULL CHECK (start_number >= 1),
  source text NOT NULL CHECK (source IN ('release','overall')),
  record jsonb NOT NULL,
  kept_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX earlier_skill_records_student_idx ON private.earlier_skill_records (student_id, subject_program_id, start_number);
CREATE INDEX earlier_skill_records_programme_idx ON private.earlier_skill_records (subject_program_id);

ALTER TABLE private.course_starts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.earlier_skill_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.course_starts,private.earlier_skill_records FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON private.course_starts TO service_role;

ALTER TABLE private.school_pupil_places ADD COLUMN start_again boolean NOT NULL DEFAULT false;
ALTER TABLE private.school_pupil_place_history ADD COLUMN start_again boolean NOT NULL DEFAULT false;
ALTER TABLE public.learning_sessions ADD COLUMN course_start smallint NOT NULL DEFAULT 1 CHECK (course_start >= 1);
ALTER TABLE public.chapter_mastery_states ADD COLUMN course_start smallint NOT NULL DEFAULT 1 CHECK (course_start >= 1);

-- The rules that allow one starting check, one open final check and one unit result now apply within one start.
ALTER TABLE public.chapter_mastery_states DROP CONSTRAINT chapter_mastery_states_student_id_curriculum_release_id_uni_key;
ALTER TABLE public.chapter_mastery_states ADD CONSTRAINT chapter_mastery_states_student_release_unit_start_key
  UNIQUE (student_id, curriculum_release_id, unit_code, course_start);
DROP INDEX public.learning_sessions_governed_active_diagnostic_idx;
CREATE UNIQUE INDEX learning_sessions_governed_active_diagnostic_idx ON public.learning_sessions
  (student_id, subject_program_id, governed_unit_id, course_start)
  WHERE mode = 'diagnostic' AND status = 'active' AND assessment_policy_binding_id IS NOT NULL;
DROP INDEX public.learning_sessions_governed_completed_diagnostic_idx;
CREATE UNIQUE INDEX learning_sessions_governed_completed_diagnostic_idx ON public.learning_sessions
  (student_id, subject_program_id, governed_unit_id, course_start)
  WHERE mode = 'diagnostic' AND status = 'completed' AND assessment_policy_binding_id IS NOT NULL;
DROP INDEX public.learning_sessions_one_active_diagnostic_idx;
CREATE UNIQUE INDEX learning_sessions_one_active_diagnostic_idx ON public.learning_sessions
  (student_id, unit_code, course_start)
  WHERE mode = 'diagnostic' AND status = 'active' AND assessment_policy_binding_id IS NULL;
DROP INDEX public.learning_sessions_one_completed_diagnostic_idx;
CREATE UNIQUE INDEX learning_sessions_one_completed_diagnostic_idx ON public.learning_sessions
  (student_id, unit_code, course_start)
  WHERE mode = 'diagnostic' AND status = 'completed' AND assessment_policy_binding_id IS NULL;
DROP INDEX public.learning_sessions_one_active_mastery_check_idx;
CREATE UNIQUE INDEX learning_sessions_one_active_mastery_check_idx ON public.learning_sessions
  (student_id, curriculum_release_id, unit_code, course_start)
  WHERE mode = 'mastery_check' AND status = 'active';

-- The start a pupil is on now, in the programme this release belongs to.
CREATE FUNCTION private.current_course_start(p_student uuid, p_release uuid)
RETURNS smallint LANGUAGE sql STABLE AS $function$
 select coalesce((select max(cs.start_number) from private.course_starts cs
   where cs.student_id=p_student
     and cs.subject_program_id=(select r.subject_program_id from public.curriculum_releases r where r.id=p_release)),1::smallint);
$function$;

CREATE FUNCTION private.stamp_course_start()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
begin
 if tg_op='INSERT' then
  new.course_start:=private.current_course_start(new.student_id,new.curriculum_release_id);
 elsif new.course_start is distinct from old.course_start then raise exception 'course_start_immutable';
 end if;
 return new;
end;
$function$;
-- The name keeps this after the triggers that fill in the release and before those that check starting checks.
CREATE TRIGGER learning_sessions_course_start BEFORE INSERT OR UPDATE OF course_start ON public.learning_sessions
  FOR EACH ROW EXECUTE FUNCTION private.stamp_course_start();
CREATE TRIGGER chapter_mastery_states_course_start BEFORE INSERT OR UPDATE OF course_start ON public.chapter_mastery_states
  FOR EACH ROW EXECUTE FUNCTION private.stamp_course_start();

-- Unfinished work from an earlier start stays readable but takes no more answers.
CREATE FUNCTION private.guard_attempt_course_start()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
begin
 if exists(select 1 from public.learning_sessions s where s.id=new.learning_session_id
   and s.course_start<>private.current_course_start(s.student_id,s.curriculum_release_id))
 then raise exception 'learning_context_unavailable'; end if;
 return new;
end;
$function$;
CREATE TRIGGER attempts_course_start BEFORE INSERT ON public.attempts
  FOR EACH ROW EXECUTE FUNCTION private.guard_attempt_course_start();

-- What the pupil has done in the start they are on now. Services read these; no signed-in user can.
CREATE VIEW public.current_learning_sessions_v WITH (security_invoker = true) AS
 SELECT s.* FROM public.learning_sessions s
 WHERE s.course_start=private.current_course_start(s.student_id,s.curriculum_release_id);
CREATE VIEW public.current_chapter_mastery_states_v WITH (security_invoker = true) AS
 SELECT s.* FROM public.chapter_mastery_states s
 WHERE s.course_start=private.current_course_start(s.student_id,s.curriculum_release_id);
CREATE VIEW public.current_attempts_v WITH (security_invoker = true) AS
 SELECT a.* FROM public.attempts a
 WHERE coalesce((SELECT s.course_start FROM public.learning_sessions s WHERE s.id=a.learning_session_id),1)
  =private.current_course_start(a.student_id,a.curriculum_release_id);
CREATE VIEW public.current_item_exposures_v WITH (security_invoker = true) AS
 SELECT e.* FROM public.student_item_exposure_events e
 WHERE coalesce((SELECT s.course_start FROM public.learning_sessions s WHERE s.id=e.session_id),1)
  =private.current_course_start(e.student_id,e.curriculum_release_id);
REVOKE ALL ON public.current_learning_sessions_v,public.current_chapter_mastery_states_v,
  public.current_attempts_v,public.current_item_exposures_v FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.current_learning_sessions_v,public.current_chapter_mastery_states_v,
  public.current_attempts_v,public.current_item_exposures_v TO service_role;

-- The three unit review views show one row for each pupil and unit, so they show the start the pupil is on now.
DO $views$
DECLARE pin record; source text; final text;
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
  IF encode(sha256(convert_to(source,'UTF8')),'hex') IS DISTINCT FROM pin.before_hash
     OR length(source)-length(replace(source,pin.old_text,''))<>length(pin.old_text)
  THEN RAISE EXCEPTION 'repeat_year_view_drift: %',pin.name; END IF;
  EXECUTE format('CREATE OR REPLACE VIEW %s WITH (security_invoker = true) AS %s',pin.name,replace(source,pin.old_text,pin.new_text));
 END LOOP;
END;
$views$;

-- Grades in which the pupil already worked before the year being planned. Work in that same year does not count.
CREATE FUNCTION private.earlier_course_grades(p_membership uuid, p_year uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $function$
 select coalesce(jsonb_agg(distinct sp.grade_id),'[]'::jsonb)
 from public.institutional_memberships m
 join public.learning_sessions s on s.student_id=m.person_id and s.academic_year_id is distinct from p_year
 join public.curriculum_releases r on r.id=s.curriculum_release_id
 join public.subject_programs sp on sp.id=r.subject_program_id
 where m.id=p_membership;
$function$;

-- Makes the pupil's starts match the school's decision for one year. Runs when the decision is saved and
-- when the pupil joins a class, whichever comes last. Once the pupil has worked, the decision can no longer change.
CREATE FUNCTION private.apply_course_starts(p_membership uuid, p_year uuid, p_decision boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare v_student uuid; v_again boolean; v_grade uuid; v_program uuid; v_start private.course_starts%rowtype; v_next smallint; v_worked boolean;
begin
 select person_id into v_student from public.institutional_memberships where id=p_membership;
 select start_again,grade_id into v_again,v_grade from private.school_pupil_places
  where academic_year_id=p_year and membership_id=p_membership;
 for v_program in select distinct e.subject_program_id from public.institutional_class_enrollments e
   where e.student_membership_id=p_membership and e.academic_year_id=p_year and e.status='active' order by 1 loop
  select * into v_start from private.course_starts where student_id=v_student and subject_program_id=v_program and academic_year_id=p_year;
  if (v_start.student_id is not null)=(coalesce(v_again,false)
    and exists(select 1 from public.subject_programs where id=v_program and grade_id=v_grade)) then continue; end if;
  -- Nothing earlier to set aside: the pupil is simply on their first start.
  if v_start.student_id is null and not exists(select 1 from public.learning_sessions s join public.curriculum_releases r
     on r.id=s.curriculum_release_id where s.student_id=v_student and r.subject_program_id=v_program
     and s.academic_year_id is distinct from p_year) then continue; end if;
  perform private.ct_native_entry('global',NULL,'{}'::jsonb,'{}'::jsonb);
  perform pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||v_student::text,0));
  select exists(select 1 from public.learning_sessions s join public.curriculum_releases r on r.id=s.curriculum_release_id
    where s.student_id=v_student and r.subject_program_id=v_program
     and (s.academic_year_id=p_year or s.course_start=v_start.start_number))
   or exists(select 1 from public.written_work w where w.student_id=v_student and w.subject_program_id=v_program
    and w.academic_year_id=p_year) into v_worked;
  if v_worked then
   if p_decision then raise exception 'school_place_work_started'; end if;
   continue;
  end if;
  if v_start.student_id is null then
   select (coalesce(max(start_number),1)+1)::smallint into v_next from private.course_starts
    where student_id=v_student and subject_program_id=v_program;
   insert into private.earlier_skill_records(student_id,subject_program_id,start_number,source,record)
    select v_student,v_program,v_next-1,'release',to_jsonb(m) from public.student_skill_mastery_by_release m
     join public.curriculum_releases r on r.id=m.curriculum_release_id
     where m.student_id=v_student and r.subject_program_id=v_program;
   insert into private.earlier_skill_records(student_id,subject_program_id,start_number,source,record)
    select v_student,v_program,v_next-1,'overall',to_jsonb(m) from public.student_skill_mastery m
     where m.student_id=v_student and m.skill_id in(select (e.record->>'skill_id')::uuid from private.earlier_skill_records e
      where e.student_id=v_student and e.subject_program_id=v_program and e.start_number=v_next-1 and e.source='release');
   delete from public.student_skill_mastery m where m.student_id=v_student and m.skill_id in(select (e.record->>'skill_id')::uuid
     from private.earlier_skill_records e where e.student_id=v_student and e.subject_program_id=v_program
      and e.start_number=v_next-1 and e.source='overall');
   delete from public.student_skill_mastery_by_release m using public.curriculum_releases r
    where r.id=m.curriculum_release_id and m.student_id=v_student and r.subject_program_id=v_program;
   insert into private.course_starts(student_id,subject_program_id,start_number,academic_year_id)
    values(v_student,v_program,v_next,p_year);
  else
   -- The decision was corrected before any work: put everything back as it was.
   delete from private.course_starts where student_id=v_student and subject_program_id=v_program and start_number=v_start.start_number;
   insert into public.student_skill_mastery_by_release select k.* from private.earlier_skill_records e,
     jsonb_populate_record(null::public.student_skill_mastery_by_release,e.record) k
    where e.student_id=v_student and e.subject_program_id=v_program and e.start_number=v_start.start_number-1 and e.source='release';
   insert into public.student_skill_mastery select k.* from private.earlier_skill_records e,
     jsonb_populate_record(null::public.student_skill_mastery,e.record) k
    where e.student_id=v_student and e.subject_program_id=v_program and e.start_number=v_start.start_number-1 and e.source='overall';
   delete from private.earlier_skill_records where student_id=v_student and subject_program_id=v_program and start_number=v_start.start_number-1;
  end if;
 end loop;
end;
$function$;

CREATE FUNCTION private.start_course_on_joining()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
begin
 if new.status='active' then perform private.apply_course_starts(new.student_membership_id,new.academic_year_id,false); end if;
 return null;
end;
$function$;
CREATE TRIGGER start_course_on_joining AFTER INSERT ON public.institutional_class_enrollments
  FOR EACH ROW EXECUTE FUNCTION private.start_course_on_joining();

DO $edits$
DECLARE pin record; edit record; source text;
BEGIN
 CREATE TEMP TABLE repeat_year_pins ON COMMIT DROP AS SELECT * FROM (VALUES
  ('private.scoped_chapter_baseline(uuid,uuid,uuid)',
   '997ab14909a138798b5a865983ddf0e542303f54ea834af73ea45e7645637b09',
   '7d56bfdd25b8776ec4e9df857bb21223c49b7924694bef45abdc6b35c15c2c0a'),
  ('private.governed_skill_ready(uuid,uuid,uuid,uuid)',
   '195fbe27ff9ca4b6d672fb55ccbaa6c224a519a744dbfee8bc34334f3e364699',
   '4c38d74dd92d323f2d9d92f227ca6d44d2c7e5fcfdc64b3d638071dbe9dc1082'),
  ('private.prepare_governed_lifecycle(uuid,uuid)',
   '7bb6b8993d80bb256812b63ea54a610a731363987380d2e324f59829634c6742',
   '82e788e061b85e2c6a0b741331758a36a82ce6d538e8d4bfae640d9aa26c3f6d'),
  ('private.mastery_form_item_seen(uuid,uuid)',
   '897804d4d1a9dc23dc6f66115871edb2354cbb1d0a35d91716875d70beaa8cc6',
   '30808fd2bd7e31e6d53bece0c3bd93fda6d4e59a3b39f34de72639ffd43f49b0'),
  ('private.source_family_seen(uuid,uuid,uuid)',
   '2406778e242db9459967d70b7fbf7603557db8a4320808997773c58c0aea8d50',
   '31cf6677f8b982e9c872a234b47782688f53db8c16bed03711a21c7453affcb5'),
  ('private.source_family_reserved(uuid,uuid,uuid)',
   'daeec1e3e10e6b72da0bdc4209496c42dafd3f4df270e74e3fc5086dde87cd3b',
   '3a194cff342dc817e07918e86c0207b366af0658a4a219a5931cc438d2928197'),
  ('private.guard_registered_mastery_form_exposure()',
   '7f45816c80de81e1ca124566deed0a2ac0965a688c406d6107ee3facbb46387b',
   'b10ca37f2e1e14e18462ea6ae29603c7a52fd3a33a8169702bd1754ad5cd1313'),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',
   '4c5d030e199e9fae34af27ba8a674a0910dfaa939b0e0af5e127b3bd8639a572',
   '0df2e917f6676b0f3cec7d42bcdeec980ee8da914c9966330208ba0f9afd61ce'),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',
   '41b61c41d260159135cd18dc5a2b2847e2ea2b10fdf3671097b39752f9fe413f',
   '9d20b194d29b85f86b8314c96196b0b36dd9a9fa447d5c8fc6e8291899ea0df7'),
  ('public.service_start_governed_session_atomic(uuid,uuid,uuid,uuid,uuid,uuid,uuid[])',
   '06358916501e9b7d2ea2046703b5edb6d347193357cdff16ae85e9fdcbf48f50',
   'e75e31610ca140040a68005e1145afa12dfff09f784c6b7ba91f18ecc09d4718'),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',
   'c37415c6388f956b6ed5703493c8f001a9c3a0cdbed18fa712efc2aa70c8ea9a',
   'f740106393ba940ae02a0e6f43a411c87d3420ab29c86cf5ff1234a31bb27ab0'),
  ('private.student_unit_guides(uuid,uuid,uuid,uuid,uuid)',
   '71acff7e0ee6db36de0a7e3beb97f1b25d6b58a69650eab9271f62da72946214',
   '97bbd56ab1d6aa29e1ce331ba286314baa20d74e5b399dd23b479232860de62c'),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',
   'dd9e93d7658b7dd47a083ebe3c7dd797b20115a517b686ef8d5fd3f8cd731ce5',
   '9b1b3555408e761b1607fa9e475295e5aea6132e9820b4dc8a9e52d9a83b2402'),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',
   '7d7ed1bba29fb3c3223d073df568949146ce2a6d62d4ee39f0b072226ddab7d1',
   '0137e706613ccf15146cc498c4f423f07cda9cdfe7223db266192227e2152d82'),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb)',
   '9a4191d176ed30992c3069ec410e562f2341b527b499360d10aecc41c59311d2',
   'bbde5a4961f7300ff9368c41e46edd0446eb527052f659c86fc4775b1e29e17e'),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)',
   'ca2b7d4884d908d66600a709c460dd1f5735451eb74ca5277cfbabbd9e50502b',
   '8b50ddfc93d15b3a0c61394dcc52060981d7fe4fbe7bfcf1dd288569bc464803'),
  ('public.guard_initial_diagnostic()',
   '8ae6414914c9bb46a8653db3d3d19c1d93da67653633458dadbab38ffe9f065e',
   '0bd70308c6c6e2b370445470980f2cd0e32ff469dcbe6fb6bd079f095a313d51'),
  ('public.has_completed_chapter_diagnostic(uuid,text)',
   '0ac5eaa57d411775950961913cd279c7b75c6e05feb6300510319f40937f6458',
   'd6750e234c3e89325e6def1db19aab394fae8375023e507fbeb823e8808cb2a1'),
  ('private.curriculum_work_fingerprint(uuid,text,uuid)',
   '756dc4a052ab8937931fd66a916c05f6f1222e306dbb9816a83a6bd903b03ad5',
   'bf945b253b518bfd5f06419590853fb5ffda19d23c1377bba7dd2cbb3f8e16a3'),
  ('private.baseline_source_evidence_fingerprint(uuid)',
   '89ca47d9dfd7f761c8b70f8ef79f724c9265c727b2c271b809da8d9db2fef01b',
   '8e18021ed35508e9ecf7dfafce3efde58dd235265a282f9e0c9a1168bff4dd9f'),
  ('private.curriculum_transition_observe(jsonb)',
   '03531bd7276ee26c472425bb6bf2a37c41e8f07448d556698430c8bb36d4539a',
   '4d79c35ba72845f45e5f20eb7c90274b6ff3ac4cac490c291a4b687054952a05'),
  ('private.erase_student_data_legacy(uuid)',
   '137d75416a319e9e475f62c06bf86cd290d0b88a1187aa852729ea4528188fe8',
   '5dafdc4a87f6fd90340aff26c68531c7296899f944515b5e3705b2bc25348c1f'),
  ('private.keep_school_pupil_place()',
   '5be55c4d9ef6c85a6c9e7eb547ab1a45a55d5d40cd63ccc1ce6336e3e45f498f',
   'b20c58c4e50a77ed6c6de58c15b31e44813e521c9196d9521cf5af798c8f4e5c'),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',
   'dfb137c7f33e91a0a4fb4a7f2b518d0138c41f79ccd0f70914da84af6db40ef6',
   'dc34a9c49a4aa9f07d47a906424c93329326589ac95b21737fd774c9d9db97ab'),
  ('public.service_school_pupils_v1(uuid,uuid,uuid)',
   'dddcc059e96c350e96ed94e5e5404c12312f774d94ea89c67472e3f980ea785d',
   '7620f4e68c3902f685d4119c5be28e7e30aa3241d1e58eceb41fe5f68006da62')
 ) AS v(signature,before_hash,after_hash);
 FOR pin IN SELECT * FROM pg_temp.repeat_year_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.before_hash THEN RAISE EXCEPTION 'repeat_year_source_drift: %',pin.signature; END IF;
 END LOOP;
 -- Each edit makes one read use the current start. Rights, locks and checks stay as they are.
 FOR edit IN SELECT * FROM (VALUES
  ('private.scoped_chapter_baseline(uuid,uuid,uuid)',1,
   $t$where s.student_id=p_student and s.mode='diagnostic' and s.status='completed'$t$,
   $t$where s.student_id=p_student and s.course_start=private.current_course_start(p_student,p_release) and s.mode='diagnostic' and s.status='completed'$t$),
  ('private.governed_skill_ready(uuid,uuid,uuid,uuid)',2,
   $t$from public.attempts$t$,
   $t$from public.current_attempts_v$t$),
  ('private.prepare_governed_lifecycle(uuid,uuid)',1,
   $t$curriculum_release_id=b.curriculum_release_id and unit_code=code for update$t$,
   $t$curriculum_release_id=b.curriculum_release_id and unit_code=code and course_start=private.current_course_start(p_student,b.curriculum_release_id) for update$t$),
  ('private.mastery_form_item_seen(uuid,uuid)',1,
   $t$public.student_item_exposure_events$t$,
   $t$public.current_item_exposures_v$t$),
  ('private.mastery_form_item_seen(uuid,uuid)',1,
   $t$public.learning_sessions s$t$,
   $t$public.current_learning_sessions_v s$t$),
  ('private.mastery_form_item_seen(uuid,uuid)',1,
   $t$public.attempts$t$,
   $t$public.current_attempts_v$t$),
  ('private.source_family_seen(uuid,uuid,uuid)',1,
   $t$join public.learning_session_items li on li.id=e.session_item_id$t$,
   $t$join public.learning_session_items li on li.id=e.session_item_id join public.current_learning_sessions_v es on es.id=li.session_id$t$),
  ('private.source_family_seen(uuid,uuid,uuid)',1,
   $t$public.learning_sessions s$t$,
   $t$public.current_learning_sessions_v s$t$),
  ('private.source_family_seen(uuid,uuid,uuid)',1,
   $t$public.attempts a$t$,
   $t$public.current_attempts_v a$t$),
  ('private.source_family_reserved(uuid,uuid,uuid)',1,
   $t$public.learning_sessions s$t$,
   $t$public.current_learning_sessions_v s$t$),
  ('private.guard_registered_mastery_form_exposure()',1,
   $t$public.learning_sessions s$t$,
   $t$public.current_learning_sessions_v s$t$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',1,
   $t$st.curriculum_release_id=s.curriculum_release_id and st.unit_code=s.unit_code$t$,
   $t$st.curriculum_release_id=s.curriculum_release_id and st.unit_code=s.unit_code and st.course_start=s.course_start$t$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',2,
   $t$from public.attempts where student_id=p_student_id$t$,
   $t$from public.current_attempts_v where student_id=p_student_id$t$),
  ('private.governed_operation_before_recovery(uuid,uuid,uuid,text,jsonb)',1,
   $t$from public.student_item_exposure_events e where e.student_id=p_student_id$t$,
   $t$from public.current_item_exposures_v e where e.student_id=p_student_id$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$curriculum_release_id=bp.curriculum_release_id and unit_code=code;$t$,
   $t$curriculum_release_id=bp.curriculum_release_id and unit_code=code and course_start=private.current_course_start(p_student_id,bp.curriculum_release_id);$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$join public.learning_sessions ls on ls.id=old.session_id$t$,
   $t$join public.current_learning_sessions_v ls on ls.id=old.session_id$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',2,
   $t$public.student_item_exposure_events e$t$,
   $t$public.current_item_exposures_v e$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$public.learning_sessions previous$t$,
   $t$public.current_learning_sessions_v previous$t$),
  ('public.service_launch_governed_learning(uuid,uuid,uuid,uuid,uuid,uuid,boolean)',1,
   $t$public.learning_sessions last$t$,
   $t$public.current_learning_sessions_v last$t$),
  ('public.service_start_governed_session_atomic(uuid,uuid,uuid,uuid,uuid,uuid,uuid[])',1,
   $t$public.learning_sessions prior$t$,
   $t$public.current_learning_sessions_v prior$t$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',1,
   $t$curriculum_release_id=p_release_id and unit_code=u.unit_code_snapshot;$t$,
   $t$curriculum_release_id=p_release_id and unit_code=u.unit_code_snapshot and course_start=private.current_course_start(p_student_id,p_release_id);$t$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',1,
   $t$s.curriculum_release_id=p_release_id and s.status='active'$t$,
   $t$s.curriculum_release_id=p_release_id and s.course_start=private.current_course_start(p_student_id,p_release_id) and s.status='active'$t$),
  ('public.service_student_learning_dashboard(uuid,uuid,uuid,uuid,uuid)',1,
   $t$s.curriculum_release_id=p_release_id and s.status='completed'$t$,
   $t$s.curriculum_release_id=p_release_id and s.course_start=private.current_course_start(p_student_id,p_release_id) and s.status='completed'$t$),
  ('private.student_unit_guides(uuid,uuid,uuid,uuid,uuid)',1,
   $t$public.learning_sessions s$t$,
   $t$public.current_learning_sessions_v s$t$),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',1,
   $t$unit_code = p_unit_code and mode = 'diagnostic' and status = 'completed'$t$,
   $t$unit_code = p_unit_code and course_start = private.current_course_start(p_student_id,p_curriculum_release_id) and mode = 'diagnostic' and status = 'completed'$t$),
  ('public.start_initial_diagnostic_atomic(uuid,text,uuid,uuid,uuid,jsonb)',1,
   $t$unit_code = p_unit_code and status = 'active'$t$,
   $t$unit_code = p_unit_code and course_start = private.current_course_start(p_student_id,p_curriculum_release_id) and status = 'active'$t$),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',1,
   $t$unit_code=p_unit_code and mode='mastery_check' and status='active'$t$,
   $t$unit_code=p_unit_code and course_start=private.current_course_start(p_student_id,p_curriculum_release_id) and mode='mastery_check' and status='active'$t$),
  ('public.start_mastery_check_atomic(uuid,uuid,uuid,text,integer,jsonb,jsonb)',1,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
$t$,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
    and course_start=private.current_course_start(p_student_id,p_curriculum_release_id)
$t$),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb)',1,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
$t$,
   $t$where student_id=p_student_id and curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code
    and course_start=private.current_course_start(p_student_id,p_curriculum_release_id)
$t$),
  ('public.start_chapter_review_atomic(uuid,uuid,uuid,text,jsonb,jsonb,integer,integer,integer)',1,
   $t$curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code for update;$t$,
   $t$curriculum_release_id=p_curriculum_release_id and unit_code=p_unit_code and course_start=private.current_course_start(p_student_id,p_curriculum_release_id) for update;$t$),
  ('public.guard_initial_diagnostic()',2,
   $t$s.status='completed' and s.id<>new.id$t$,
   $t$s.status='completed' and s.course_start=new.course_start and s.id<>new.id$t$),
  ('public.has_completed_chapter_diagnostic(uuid,text)',1,
   $t$public.learning_sessions$t$,
   $t$public.current_learning_sessions_v$t$),
  ('private.curriculum_work_fingerprint(uuid,text,uuid)',1,
   $t$'source',to_jsonb(s)$t$,
   $t$'source',to_jsonb(s)-'course_start'$t$),
  ('private.baseline_source_evidence_fingerprint(uuid)',1,
   $t$to_jsonb(s)$t$,
   $t$to_jsonb(s)-'course_start'$t$),
  ('private.curriculum_transition_observe(jsonb)',1,
   $t$FROM public.learning_sessions obs_old$t$,
   $t$FROM public.current_learning_sessions_v obs_old$t$),
  ('private.erase_student_data_legacy(uuid)',1,
   $t$   'private.curriculum_work_holds.student_id',
$t$,
   $t$   'private.curriculum_work_holds.student_id',
   'private.course_starts.student_id','private.earlier_skill_records.student_id',
$t$),
  ('private.keep_school_pupil_place()',1,
   $t$(new.outcome,new.grade_id,new.class_label) is not distinct from (old.outcome,old.grade_id,old.class_label)$t$,
   $t$(new.outcome,new.grade_id,new.class_label,new.start_again) is not distinct from (old.outcome,old.grade_id,old.class_label,old.start_again)$t$),
  ('private.keep_school_pupil_place()',1,
   $t$outcome,grade_id,class_label,decided_by,decided_at)
 values(old.membership_id,old.academic_year_id,old.outcome,old.grade_id,old.class_label,$t$,
   $t$outcome,grade_id,class_label,start_again,decided_by,decided_at)
 values(old.membership_id,old.academic_year_id,old.outcome,old.grade_id,old.class_label,old.start_again,$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$v_done integer:=0;$t$,
   $t$v_done integer:=0; v_again boolean;$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$select version into v_now from$t$,
   $t$select version,start_again into v_now,v_again from$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$   insert into private.school_pupil_places as p(academic_year_id,school_id,membership_id,outcome,grade_id,class_label,decided_by)
   values(p_year,p_school,v_member,v_outcome,v_grade.id,v_label,p_actor)$t$,
   $t$   -- A page that does not send the choice leaves it as it was.
   v_again:=v_outcome<>'leaving' and coalesce((change->>'startAgain')::boolean,v_again,false);
   insert into private.school_pupil_places as p(academic_year_id,school_id,membership_id,outcome,grade_id,class_label,start_again,decided_by)
   values(p_year,p_school,v_member,v_outcome,v_grade.id,v_label,v_again,p_actor)$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$class_label=excluded.class_label,version=$t$,
   $t$class_label=excluded.class_label,start_again=excluded.start_again,version=$t$),
  ('public.service_place_school_pupils_v1(uuid,uuid,uuid,jsonb)',1,
   $t$  v_done:=v_done+1;$t$,
   $t$  perform private.apply_course_starts(v_member,p_year,true);
  v_done:=v_done+1;$t$),
  ('public.service_school_pupils_v1(uuid,uuid,uuid)',1,
   $t$'version',coalesce(p.version,0),$t$,
   $t$'version',coalesce(p.version,0),'startAgain',coalesce(p.start_again,false),
     'earlierGradeIds',private.earlier_course_grades(n.membership_id,p_year),$t$)
 ) AS v(signature,places,old_text,new_text) LOOP
  source:=pg_get_functiondef(to_regprocedure(edit.signature));
  IF length(source)-length(replace(source,edit.old_text,''))<>edit.places*length(edit.old_text)
  THEN RAISE EXCEPTION 'repeat_year_place_changed: %',edit.signature; END IF;
  EXECUTE replace(source,edit.old_text,edit.new_text);
 END LOOP;
 FOR pin IN SELECT * FROM pg_temp.repeat_year_pins LOOP
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure(pin.signature))
     IS DISTINCT FROM pin.after_hash THEN RAISE EXCEPTION 'repeat_year_result_changed: %',pin.signature; END IF;
  -- The curriculum-change guard records the exact body of some of these functions.
  UPDATE private.curriculum_transition_entry_bindings SET guarded_sha256=pin.after_hash
   WHERE function_oid=to_regprocedure(pin.signature) AND guarded_sha256=pin.before_hash;
 END LOOP;
 IF EXISTS(SELECT 1 FROM private.curriculum_transition_entry_bindings b
   JOIN pg_temp.repeat_year_pins p ON to_regprocedure(p.signature)=b.function_oid WHERE b.guarded_sha256<>p.after_hash)
 THEN RAISE EXCEPTION 'repeat_year_binding_drift'; END IF;
END;
$edits$;

DO $rights$
DECLARE fn regprocedure;
BEGIN
 FOR fn IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='private' AND p.proname IN ('current_course_start','stamp_course_start','guard_attempt_course_start',
   'earlier_course_grades','apply_course_starts','start_course_on_joining')
 LOOP
  EXECUTE format('ALTER FUNCTION %s OWNER TO postgres',fn);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',fn);
 END LOOP;
 -- The service views call this one with the service's own rights.
 GRANT EXECUTE ON FUNCTION private.current_course_start(uuid,uuid) TO service_role;
END;
$rights$;

COMMIT;
