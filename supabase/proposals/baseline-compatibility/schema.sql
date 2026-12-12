-- LOCAL CANDIDATE ONLY. Not part of the hosted migration ledger/update plan.
-- Preserve original Diagnostic evidence; recognize only an exact prerequisite.

CREATE TABLE private.baseline_compatibility_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  target_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  version_no integer NOT NULL CHECK (version_no>0),
  source_fingerprint text NOT NULL CHECK (source_fingerprint ~ '^[a-f0-9]{64}$'),
  target_fingerprint text NOT NULL CHECK (target_fingerprint ~ '^[a-f0-9]{64}$'),
  definition jsonb NOT NULL CHECK (jsonb_typeof(definition)='object'),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','qualified','accepted','revoked')),
  qualification jsonb NOT NULL DEFAULT '{}'::jsonb,
  decision_reference text,
  accepted_by uuid,
  accepted_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(source_release_id,target_release_id,unit_id,version_no),
  CHECK (source_release_id<>target_release_id),
  CHECK ((status='accepted' AND accepted_by IS NOT NULL AND accepted_at IS NOT NULL AND decision_reference IS NOT NULL
    AND length(btrim(decision_reference)) BETWEEN 1 AND 2000) OR status<>'accepted')
);
CREATE TABLE private.baseline_compatibility_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES private.baseline_compatibility_versions(id),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.institutional_class_enrollments(id) ON DELETE CASCADE,
  source_session_id uuid NOT NULL REFERENCES public.learning_sessions(id) ON DELETE CASCADE,
  source_evidence_fingerprint text NOT NULL CHECK (source_evidence_fingerprint ~ '^[a-f0-9]{64}$'),
  target_release_id uuid NOT NULL REFERENCES public.curriculum_releases(id),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX baseline_compatibility_one_active_mapping ON private.baseline_compatibility_mappings
  (student_id,enrollment_id,target_release_id,unit_id) WHERE status='active';
CREATE INDEX baseline_compatibility_mapping_version ON private.baseline_compatibility_mappings(version_id);
CREATE INDEX baseline_compatibility_mapping_source ON private.baseline_compatibility_mappings(source_session_id);
CREATE INDEX baseline_compatibility_mapping_enrollment ON private.baseline_compatibility_mappings(enrollment_id);
CREATE INDEX baseline_compatibility_mapping_school ON private.baseline_compatibility_mappings(school_id);
CREATE TABLE private.baseline_compatibility_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES private.baseline_compatibility_versions(id),
  mapping_id uuid REFERENCES private.baseline_compatibility_mappings(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('created','qualified','accepted','version_revoked','granted','mapping_revoked')),
  actor_id uuid NOT NULL,
  actor_session_id uuid NOT NULL,
  actor_aal text NOT NULL CHECK (actor_aal IN ('aal1','aal2')),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX baseline_compatibility_events_version ON private.baseline_compatibility_events(version_id);
CREATE INDEX baseline_compatibility_events_mapping ON private.baseline_compatibility_events(mapping_id);
ALTER TABLE private.baseline_compatibility_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.baseline_compatibility_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.baseline_compatibility_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.baseline_compatibility_versions,private.baseline_compatibility_mappings,
  private.baseline_compatibility_events FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.guard_baseline_compatibility_immutability()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
  IF TG_OP='DELETE' THEN
    -- Cascaded privacy erasure retains its existing authority; direct service
    -- callers have no table write/delete permission. History is never removed
    -- by compatibility grant/revocation operations.
    IF TG_TABLE_NAME='baseline_compatibility_versions' OR pg_trigger_depth()<=1 THEN
      RAISE EXCEPTION 'baseline_compatibility_immutable';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_TABLE_NAME='baseline_compatibility_versions' THEN
    IF (to_jsonb(NEW)-ARRAY['status','qualification','decision_reference','accepted_by','accepted_at'])
       IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','qualification','decision_reference','accepted_by','accepted_at'])
      OR (OLD.status='revoked' AND NEW IS DISTINCT FROM OLD)
      OR (OLD.status='accepted' AND NEW.status NOT IN ('accepted','revoked'))
      OR (OLD.status='qualified' AND NEW.status NOT IN ('qualified','accepted','revoked'))
      OR (OLD.status='accepted' AND (NEW.qualification,NEW.decision_reference,NEW.accepted_by,NEW.accepted_at)
          IS DISTINCT FROM (OLD.qualification,OLD.decision_reference,OLD.accepted_by,OLD.accepted_at))
    THEN RAISE EXCEPTION 'baseline_compatibility_immutable'; END IF;
  ELSIF TG_TABLE_NAME='baseline_compatibility_mappings' THEN
    IF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status')
      OR (OLD.status='revoked' AND NEW.status<>'revoked')
    THEN RAISE EXCEPTION 'baseline_compatibility_immutable'; END IF;
  ELSE RAISE EXCEPTION 'baseline_compatibility_immutable'; END IF;
  RETURN NEW;
END;$function$;
CREATE TRIGGER baseline_compatibility_versions_immutable BEFORE UPDATE OR DELETE ON private.baseline_compatibility_versions
  FOR EACH ROW EXECUTE FUNCTION private.guard_baseline_compatibility_immutability();
CREATE TRIGGER baseline_compatibility_mappings_immutable BEFORE UPDATE OR DELETE ON private.baseline_compatibility_mappings
  FOR EACH ROW EXECUTE FUNCTION private.guard_baseline_compatibility_immutability();
CREATE TRIGGER baseline_compatibility_events_immutable BEFORE UPDATE OR DELETE ON private.baseline_compatibility_events
  FOR EACH ROW EXECUTE FUNCTION private.guard_baseline_compatibility_immutability();

CREATE OR REPLACE FUNCTION private.baseline_compatibility_fingerprint(p_release uuid,p_unit uuid)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE package jsonb;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.curriculum_release_units WHERE curriculum_release_id=p_release AND unit_id=p_unit)
    THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
  package:=jsonb_build_object('format','baseline-compatibility-package-v1','unitId',p_unit,
    'release',(SELECT to_jsonb(r)-ARRAY['status','effective_from','effective_to','activated_at','activated_by','created_at','updated_at','notes']
      FROM public.curriculum_releases r WHERE r.id=p_release),
    'units',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.unit_id) FROM public.curriculum_release_units r WHERE r.curriculum_release_id=p_release),
    'outcomes',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.learning_outcome_id) FROM public.curriculum_release_outcomes r WHERE r.curriculum_release_id=p_release),
    'skills',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.skill_id) FROM public.curriculum_release_skills r WHERE r.curriculum_release_id=p_release),
    'families',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.item_family_id) FROM public.curriculum_release_item_families r WHERE r.curriculum_release_id=p_release),
    'reconciliations',(SELECT jsonb_agg(jsonb_build_object('link',to_jsonb(l)-'created_at','run',to_jsonb(r)-ARRAY['created_at','completed_at','reviewed_by']) ORDER BY l.unit_id,l.reconciliation_id)
      FROM public.curriculum_release_reconciliations l JOIN public.curriculum_reconciliation_runs r ON r.id=l.reconciliation_id WHERE l.curriculum_release_id=p_release),
    'blueprints',(SELECT jsonb_agg(to_jsonb(b)-ARRAY['status','published_at','published_by','created_at','updated_at'] ORDER BY b.id)
      FROM public.assessment_blueprints b WHERE b.curriculum_release_id=p_release AND b.unit_id=p_unit),
    'items',(SELECT jsonb_agg(jsonb_build_object('membership',to_jsonb(i),'snapshot',v.snapshot) ORDER BY i.assessment_blueprint_id,i.item_id)
      FROM public.assessment_blueprint_items i JOIN public.assessment_blueprints b ON b.id=i.assessment_blueprint_id
      JOIN public.item_versions v ON v.item_id=i.item_id AND v.version_no=i.item_version_snapshot WHERE b.curriculum_release_id=p_release AND b.unit_id=p_unit),
    'runtime',(SELECT jsonb_agg(jsonb_build_object('binding',to_jsonb(b)-ARRAY['status','created_at','updated_at','notes'],
        'model',to_jsonb(m)-ARRAY['created_at','updated_at','notes'],'build',to_jsonb(r)-ARRAY['created_at','updated_at','notes']) ORDER BY b.id)
      FROM public.learning_model_runtime_bindings b JOIN public.learning_model_configurations m ON m.id=b.learning_model_configuration_id
      JOIN public.runtime_builds r ON r.id=b.runtime_build_id WHERE b.curriculum_release_id=p_release
        AND b.unit_code=(SELECT unit_code_snapshot FROM public.curriculum_release_units WHERE curriculum_release_id=p_release AND unit_id=p_unit)));
  RETURN encode(sha256(convert_to(package::text,'UTF8')),'hex');
END;$function$;

CREATE OR REPLACE FUNCTION private.baseline_source_evidence_fingerprint(p_session uuid)
RETURNS text LANGUAGE sql SET search_path='' AS $function$
 SELECT encode(sha256(convert_to(jsonb_build_object('session',to_jsonb(s),
   'binding',(SELECT to_jsonb(b) FROM public.assessment_policy_bindings b WHERE b.id=s.assessment_policy_binding_id),
   'items',(SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM public.learning_session_items i WHERE i.session_id=s.id),
   'attempts',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM public.attempts a WHERE a.learning_session_id=s.id))::text,'UTF8')),'hex')
 FROM public.learning_sessions s WHERE s.id=p_session;
$function$;

CREATE OR REPLACE FUNCTION private.validate_baseline_compatibility(p_version uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE v private.baseline_compatibility_versions%rowtype; source public.curriculum_releases%rowtype;
 target public.curriculum_releases%rowtype; entry jsonb; n integer;
BEGIN
 SELECT * INTO STRICT v FROM private.baseline_compatibility_versions WHERE id=p_version;
 SELECT * INTO STRICT source FROM public.curriculum_releases WHERE id=v.source_release_id;
 SELECT * INTO STRICT target FROM public.curriculum_releases WHERE id=v.target_release_id;
 IF source.id=target.id OR source.status='draft' OR source.subject_program_id<>target.subject_program_id
   OR target.predecessor_release_id IS DISTINCT FROM source.id OR target.release_number<=source.release_number
   OR NOT EXISTS(SELECT 1 FROM public.units WHERE id=v.unit_id AND subject_program_id=source.subject_program_id)
 THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 IF v.source_fingerprint IS DISTINCT FROM private.baseline_compatibility_fingerprint(source.id,v.unit_id)
   OR v.target_fingerprint IS DISTINCT FROM private.baseline_compatibility_fingerprint(target.id,v.unit_id)
 THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
 IF v.definition->>'purpose' IS DISTINCT FROM 'baseline_prerequisite_only'
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(v.definition) k WHERE k NOT IN ('purpose','comparisonReference','sourceBlueprintIds','outcomeMappings','skillMappings'))
   OR length(btrim(coalesce(v.definition->>'comparisonReference',''))) NOT BETWEEN 1 AND 2000
   OR jsonb_typeof(v.definition->'outcomeMappings') IS DISTINCT FROM 'array'
   OR jsonb_typeof(v.definition->'skillMappings') IS DISTINCT FROM 'array'
   OR jsonb_typeof(v.definition->'sourceBlueprintIds') IS DISTINCT FROM 'array'
   OR jsonb_array_length(v.definition->'sourceBlueprintIds')=0
   OR jsonb_array_length(v.definition->'outcomeMappings')=0 OR jsonb_array_length(v.definition->'skillMappings')=0
 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(v.definition->'sourceBlueprintIds') LOOP
   IF jsonb_typeof(entry)<>'string' OR NOT EXISTS(SELECT 1 FROM public.assessment_blueprints
     WHERE id=(entry#>>'{}')::uuid AND curriculum_release_id=source.id AND unit_id=v.unit_id
       AND purpose='diagnostic' AND published_at IS NOT NULL)
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 END LOOP;
 FOR entry IN SELECT value FROM jsonb_array_elements(v.definition->'outcomeMappings') LOOP
   IF jsonb_typeof(entry)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(entry) k WHERE k NOT IN ('sourceOutcomeId','targetOutcomeId','reason'))
     OR length(btrim(coalesce(entry->>'reason',''))) NOT BETWEEN 1 AND 2000
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=source.id AND learning_outcome_id=(entry->>'sourceOutcomeId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id AND learning_outcome_id=(entry->>'targetOutcomeId')::uuid)
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 END LOOP;
 SELECT count(DISTINCT value->>'targetOutcomeId') INTO n FROM jsonb_array_elements(v.definition->'outcomeMappings');
 IF n<>jsonb_array_length(v.definition->'outcomeMappings') OR n<>(SELECT count(*) FROM public.curriculum_release_outcomes WHERE curriculum_release_id=target.id)
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(v.definition->'skillMappings') LOOP
   IF jsonb_typeof(entry)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(entry) k WHERE k NOT IN ('sourceSkillId','targetSkillId','reason'))
     OR length(btrim(coalesce(entry->>'reason',''))) NOT BETWEEN 1 AND 2000
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=source.id AND skill_id=(entry->>'sourceSkillId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.curriculum_release_skills WHERE curriculum_release_id=target.id AND skill_id=(entry->>'targetSkillId')::uuid)
     OR NOT EXISTS(SELECT 1 FROM public.assessment_blueprint_items bi JOIN public.assessment_blueprints bp ON bp.id=bi.assessment_blueprint_id
       JOIN public.items i ON i.id=bi.item_id WHERE bp.curriculum_release_id=target.id AND bp.unit_id=v.unit_id AND bp.purpose='diagnostic'
         AND i.skill_id=(entry->>'targetSkillId')::uuid)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v.definition->'sourceBlueprintIds') approved
       WHERE NOT EXISTS(SELECT 1 FROM public.assessment_blueprint_items bi JOIN public.items i ON i.id=bi.item_id
         WHERE bi.assessment_blueprint_id=approved::uuid AND i.skill_id=(entry->>'sourceSkillId')::uuid))
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
 END LOOP;
 SELECT count(DISTINCT value->>'targetSkillId') INTO n FROM jsonb_array_elements(v.definition->'skillMappings');
 IF n<>jsonb_array_length(v.definition->'skillMappings') OR n<>(SELECT count(DISTINCT i.skill_id)
   FROM public.assessment_blueprint_items bi JOIN public.assessment_blueprints bp ON bp.id=bi.assessment_blueprint_id
   JOIN public.items i ON i.id=bi.item_id WHERE bp.curriculum_release_id=target.id AND bp.unit_id=v.unit_id AND bp.purpose='diagnostic')
   THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
END;$function$;

CREATE OR REPLACE FUNCTION private.lock_baseline_compatibility_mapping(p_student uuid,p_release uuid,p_unit uuid,p_enrollment uuid)
RETURNS private.baseline_compatibility_mappings LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE m private.baseline_compatibility_mappings%rowtype; v private.baseline_compatibility_versions%rowtype;
 s public.learning_sessions%rowtype; e public.institutional_class_enrollments%rowtype;
BEGIN
 SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE student_id=p_student AND enrollment_id=p_enrollment
   AND target_release_id=p_release AND unit_id=p_unit AND status='active' FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=m.version_id FOR SHARE;
 IF v.status<>'accepted' OR v.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
   OR v.qualification->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RETURN NULL; END IF;
 SELECT * INTO e FROM public.institutional_class_enrollments WHERE id=p_enrollment AND student_id=p_student;
 SELECT * INTO s FROM public.learning_sessions WHERE id=m.source_session_id FOR SHARE;
 IF e.id IS NULL OR s.id IS NULL OR e.school_id<>m.school_id OR s.student_id<>p_student
   OR s.institutional_class_enrollment_id IS DISTINCT FROM e.id OR s.school_id IS DISTINCT FROM e.school_id
   OR s.subject_program_id IS DISTINCT FROM e.subject_program_id OR s.governed_unit_id IS DISTINCT FROM p_unit
   OR s.curriculum_release_id<>v.source_release_id OR s.mode<>'diagnostic' OR s.status<>'completed'
   OR s.assessment_policy_binding_id IS NULL OR m.target_release_id<>v.target_release_id OR m.unit_id<>v.unit_id
   OR NOT (v.definition->'sourceBlueprintIds' ? s.assessment_blueprint_id::text)
   OR m.source_evidence_fingerprint IS DISTINCT FROM private.baseline_source_evidence_fingerprint(s.id)
 THEN RETURN NULL; END IF;
 BEGIN PERFORM private.validate_baseline_compatibility(v.id);
 EXCEPTION WHEN raise_exception OR invalid_text_representation THEN RETURN NULL; END;
 RETURN m;
END;$function$;

CREATE OR REPLACE FUNCTION private.scoped_chapter_baseline(p_student uuid,p_release uuid,p_unit uuid,p_enrollment uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE native uuid; m private.baseline_compatibility_mappings%rowtype;
BEGIN
 native:=private.scoped_chapter_baseline(p_student,p_release,p_unit);
 IF native IS NOT NULL THEN RETURN native; END IF;
 m:=private.lock_baseline_compatibility_mapping(p_student,p_release,p_unit,p_enrollment);
 RETURN m.source_session_id;
END;$function$;

CREATE OR REPLACE FUNCTION private.baseline_compatibility_provenance(p_student uuid,p_release uuid,p_unit uuid,p_enrollment uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $function$
DECLARE m private.baseline_compatibility_mappings%rowtype; source_release uuid;
BEGIN
 IF private.scoped_chapter_baseline(p_student,p_release,p_unit) IS NOT NULL THEN RETURN NULL; END IF;
 m:=private.lock_baseline_compatibility_mapping(p_student,p_release,p_unit,p_enrollment);
 IF m.id IS NULL THEN RETURN NULL; END IF;
 SELECT curriculum_release_id INTO source_release FROM public.learning_sessions WHERE id=m.source_session_id;
 RETURN jsonb_build_object('mappingId',m.id,'compatibilityVersionId',m.version_id,'sourceSessionId',m.source_session_id,
   'sourceReleaseId',source_release,'targetReleaseId',p_release,'sourceEnrollmentId',m.enrollment_id,'targetEnrollmentId',m.enrollment_id,
   'scope','baseline_prerequisite_only','carriesMastery',false);
END;$function$;

CREATE OR REPLACE FUNCTION private.assert_baseline_compatibility_actor(p_actor uuid,p_session uuid,p_aal text,p_mfa boolean)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 PERFORM 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id JOIN auth.sessions a ON a.user_id=p.id
   WHERE p.id=p_actor AND a.id=p_session FOR SHARE OF p,u,a;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id JOIN auth.sessions a ON a.user_id=p.id
   WHERE p.id=p_actor AND a.id=p_session AND p.role::text IN ('admin','content_admin') AND p.account_status='active'
     AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
     AND (a.not_after IS NULL OR a.not_after>clock_timestamp()) AND (p_aal<>'aal2' OR a.aal::text='aal2'))
   OR p_aal IS NULL OR p_aal NOT IN ('aal1','aal2')
 THEN RAISE EXCEPTION 'baseline_compatibility_forbidden'; END IF;
 IF p_mfa AND p_aal<>'aal2' THEN RAISE EXCEPTION 'baseline_compatibility_mfa_required'; END IF;
END;$function$;

CREATE OR REPLACE FUNCTION public.service_baseline_compatibility(p_actor_id uuid,p_auth_session_id uuid,p_aal text,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE v private.baseline_compatibility_versions%rowtype; m private.baseline_compatibility_mappings%rowtype;
 s public.learning_sessions%rowtype; e public.institutional_class_enrollments%rowtype;
 source uuid; target uuid; unt uuid; student uuid; enrollment uuid; identifier uuid; reason text; event_name text;
 source_hash text; target_hash text; v_definition jsonb; new_id uuid; source_programme uuid;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('preview','create','qualify','accept','revoke_version','grant','revoke_mapping')
   OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>16000
 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 PERFORM private.require_curriculum_governance_transaction();
 IF p_action IN ('preview','create') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('sourceReleaseId','targetReleaseId','unitId','sourceFingerprint','targetFingerprint','definition','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   source:=(p_payload->>'sourceReleaseId')::uuid; target:=(p_payload->>'targetReleaseId')::uuid; unt:=(p_payload->>'unitId')::uuid;
   IF source IS NULL OR target IS NULL OR unt IS NULL OR source=target THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   PERFORM 1 FROM public.curriculum_releases WHERE id IN (source,target) ORDER BY id FOR SHARE;
   source_hash:=private.baseline_compatibility_fingerprint(source,unt); target_hash:=private.baseline_compatibility_fingerprint(target,unt);
   IF p_action='preview' THEN
     PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
     RETURN jsonb_build_object('sourceFingerprint',source_hash,'targetFingerprint',target_hash,
     'purpose','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false); END IF;
   IF p_payload->>'sourceFingerprint' IS DISTINCT FROM source_hash OR p_payload->>'targetFingerprint' IS DISTINCT FROM target_hash
     THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason';v_definition:=p_payload->'definition';
   IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 OR jsonb_typeof(v_definition) IS DISTINCT FROM 'object'
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('baseline-compatibility:'||source::text||':'||target::text||':'||unt::text,0));
   INSERT INTO private.baseline_compatibility_versions(source_release_id,target_release_id,unit_id,version_no,
     source_fingerprint,target_fingerprint,definition,fingerprint,created_by)
   SELECT source,target,unt,coalesce(max(version_no),0)+1,source_hash,target_hash,v_definition,
     encode(sha256(convert_to(jsonb_build_array('baseline-compatibility-v1',source,target,unt,source_hash,target_hash,v_definition)::text,'UTF8')),'hex'),p_actor_id
   FROM private.baseline_compatibility_versions WHERE source_release_id=source AND target_release_id=target AND unit_id=unt RETURNING * INTO v;
   PERFORM private.validate_baseline_compatibility(v.id);event_name:='created';
 ELSIF p_action IN ('qualify','accept','revoke_version') THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','reason','decisionReference'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   PERFORM private.require_curriculum_governance_transaction();
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=(p_payload->>'versionId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
   reason:=p_payload->>'reason'; IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_version' THEN
     IF v.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_versions SET status='revoked' WHERE id=v.id RETURNING * INTO v;event_name:='version_revoked';
   ELSE
     IF v.status='revoked' THEN RAISE EXCEPTION 'baseline_compatibility_revoked'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     IF p_action='qualify' THEN
       IF v.status IN ('qualified','accepted') THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,false);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       UPDATE private.baseline_compatibility_versions SET status='qualified',qualification=jsonb_build_object('passed',true,
         'version','baseline-compatibility-technical-v1','fingerprint',v.fingerprint,'checkedAt',clock_timestamp(),
         'semanticApproval',false,'carriesMastery',false) WHERE id=v.id RETURNING * INTO v;event_name:='qualified';
     ELSE
       IF v.status='accepted' THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('version',to_jsonb(v),'idempotent',true); END IF;
       IF v.status<>'qualified' OR v.qualification->'passed' IS DISTINCT FROM 'true'::jsonb
         OR v.qualification->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_qualification_required'; END IF;
       IF length(btrim(coalesce(p_payload->>'decisionReference',''))) NOT BETWEEN 1 AND 2000
         THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
       UPDATE private.baseline_compatibility_versions SET status='accepted',decision_reference=p_payload->>'decisionReference',
         accepted_by=p_actor_id,accepted_at=clock_timestamp() WHERE id=v.id RETURNING * INTO v;event_name:='accepted';
     END IF;
   END IF;
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('versionId','fingerprint','studentId','enrollmentId','sourceSessionId','mappingId','reason'))
     THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   reason:=p_payload->>'reason';IF length(btrim(coalesce(reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=(p_payload->>'mappingId')::uuid;
     IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
     student:=m.student_id;enrollment:=m.enrollment_id;identifier:=m.version_id;
   ELSE
     student:=(p_payload->>'studentId')::uuid;enrollment:=(p_payload->>'enrollmentId')::uuid;identifier:=(p_payload->>'versionId')::uuid;
     IF student IS NULL OR enrollment IS NULL OR identifier IS NULL THEN RAISE EXCEPTION 'baseline_compatibility_invalid'; END IF;
   END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||student::text,0));
   SELECT * INTO e FROM public.institutional_class_enrollments WHERE id=enrollment AND student_id=student FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_scope_invalid'; END IF;
   SELECT * INTO v FROM private.baseline_compatibility_versions WHERE id=identifier FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'baseline_compatibility_unavailable'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('governed-diagnostic:'||student::text||':'||e.subject_program_id::text||':'||v.unit_id::text,0));
   IF p_action='revoke_mapping' THEN
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE id=m.id FOR UPDATE;
     IF m.status='revoked' THEN
       PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
       RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
     UPDATE private.baseline_compatibility_mappings SET status='revoked' WHERE id=m.id RETURNING * INTO m;event_name:='mapping_revoked';
   ELSE
     IF p_payload->>'fingerprint' IS DISTINCT FROM v.fingerprint THEN RAISE EXCEPTION 'baseline_compatibility_stale'; END IF;
     IF v.status<>'accepted' THEN RAISE EXCEPTION 'baseline_compatibility_decision_required'; END IF;
     PERFORM private.validate_baseline_compatibility(v.id);
     SELECT * INTO s FROM public.learning_sessions WHERE id=(p_payload->>'sourceSessionId')::uuid FOR SHARE;
     SELECT subject_program_id INTO source_programme FROM public.curriculum_releases WHERE id=v.source_release_id;
     IF s.id IS NULL OR s.student_id<>student OR s.curriculum_release_id<>v.source_release_id OR s.mode<>'diagnostic'
       OR s.status<>'completed' OR s.assessment_policy_binding_id IS NULL OR s.institutional_class_enrollment_id IS DISTINCT FROM e.id
       OR s.school_id IS DISTINCT FROM e.school_id OR s.governed_unit_id IS DISTINCT FROM v.unit_id
       OR s.subject_program_id IS DISTINCT FROM source_programme OR e.subject_program_id<>source_programme OR e.status<>'active'
       OR NOT (v.definition->'sourceBlueprintIds' ? s.assessment_blueprint_id::text)
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(v.definition->'skillMappings') entry
         WHERE NOT EXISTS(SELECT 1 FROM public.learning_session_items si WHERE si.session_id=s.id AND si.skill_id=(entry->>'sourceSkillId')::uuid)
           OR NOT EXISTS(SELECT 1 FROM public.assessment_policy_bindings b WHERE b.id=s.assessment_policy_binding_id
             AND b.skill_scope_snapshot ? (entry->>'sourceSkillId')))
       OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=student AND role::text='student' AND account_status='active')
       OR NOT EXISTS(SELECT 1 FROM private.active_curriculum_release_units a WHERE a.unit_id=v.unit_id AND a.curriculum_release_id=v.target_release_id)
       OR NOT EXISTS(SELECT 1 FROM public.curriculum_releases WHERE id=v.target_release_id AND status IN ('pilot','production'))
     THEN RAISE EXCEPTION 'baseline_compatibility_source_unavailable'; END IF;
     SELECT * INTO m FROM private.baseline_compatibility_mappings WHERE student_id=student AND enrollment_id=e.id
       AND target_release_id=v.target_release_id AND unit_id=v.unit_id AND status='active' FOR UPDATE;
     IF FOUND THEN
       IF m.version_id=v.id AND m.source_session_id=s.id AND m.source_evidence_fingerprint=private.baseline_source_evidence_fingerprint(s.id) THEN
         PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,true);
         RETURN jsonb_build_object('mapping',to_jsonb(m),'idempotent',true); END IF;
       RAISE EXCEPTION 'baseline_compatibility_already_mapped';
     END IF;
     IF EXISTS(SELECT 1 FROM public.learning_sessions WHERE student_id=student AND subject_program_id=e.subject_program_id
       AND governed_unit_id=v.unit_id AND status='active') THEN RAISE EXCEPTION 'baseline_compatibility_open_work'; END IF;
     IF private.scoped_chapter_baseline(student,v.target_release_id,v.unit_id) IS NOT NULL
       THEN RAISE EXCEPTION 'baseline_compatibility_native_baseline_exists'; END IF;
     INSERT INTO private.baseline_compatibility_mappings(version_id,student_id,school_id,enrollment_id,source_session_id,
       source_evidence_fingerprint,target_release_id,unit_id,created_by)
       VALUES(v.id,student,e.school_id,e.id,s.id,private.baseline_source_evidence_fingerprint(s.id),v.target_release_id,v.unit_id,p_actor_id) RETURNING * INTO m;
     event_name:='granted';
   END IF;
 END IF;
 PERFORM private.assert_baseline_compatibility_actor(p_actor_id,p_auth_session_id,p_aal,
   p_action IN ('accept','revoke_version','grant','revoke_mapping'));
 INSERT INTO private.baseline_compatibility_events(version_id,mapping_id,event,actor_id,actor_session_id,actor_aal,reason)
   VALUES(v.id,m.id,event_name,p_actor_id,p_auth_session_id,p_aal,reason);
 RETURN jsonb_build_object('version',to_jsonb(v),'mapping',case when m.id IS NULL THEN NULL ELSE to_jsonb(m) END,
   'scope','baseline_prerequisite_only','carriesMastery',false,'productionPromotionAllowed',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR no_data_found OR invalid_parameter_value OR datatype_mismatch THEN
 RAISE EXCEPTION 'baseline_compatibility_invalid';
END;$function$;

CREATE OR REPLACE FUNCTION public.service_baseline_compatibility_privacy_counts(p_user_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $function$
 SELECT jsonb_build_object(
   'baselineCompatibilityMappings',(SELECT count(*) FROM private.baseline_compatibility_mappings WHERE student_id=p_user_id),
   'compatibilityVersionsAuthored',(SELECT count(*) FROM private.baseline_compatibility_versions WHERE created_by=p_user_id),
   'compatibilityDecisions',(SELECT count(*) FROM private.baseline_compatibility_events WHERE actor_id=p_user_id));
$function$;

REVOKE ALL ON FUNCTION private.guard_baseline_compatibility_immutability(),private.baseline_compatibility_fingerprint(uuid,uuid),
 private.baseline_source_evidence_fingerprint(uuid),private.validate_baseline_compatibility(uuid),
 private.lock_baseline_compatibility_mapping(uuid,uuid,uuid,uuid),private.scoped_chapter_baseline(uuid,uuid,uuid,uuid),
 private.baseline_compatibility_provenance(uuid,uuid,uuid,uuid),
 private.assert_baseline_compatibility_actor(uuid,uuid,text,boolean),
 public.service_baseline_compatibility(uuid,uuid,text,text,jsonb),public.service_baseline_compatibility_privacy_counts(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.service_baseline_compatibility(uuid,uuid,text,text,jsonb),
 public.service_baseline_compatibility_privacy_counts(uuid) TO service_role;
