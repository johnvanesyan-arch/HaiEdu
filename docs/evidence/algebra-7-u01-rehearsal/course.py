"""Invented course shaped like live Algebra 7 Chapter 1, for the owned local stack only."""
import hashlib, json, secrets, subprocess, uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from psycopg import sql
from psycopg.types.json import Jsonb
ROOT = Path(__file__).resolve().parents[3]
SK = [f'S0{n}' for n in range(1, 9)]
CORE = [s for s in SK if s != 'S06']
PRACTICE = dict(zip(SK, (6, 7, 6, 6, 6, 6, 8, 7)))
FORM = dict(S01=2, S02=2, S03=2, S04=2, S05=3, S07=3, S08=2)
LEAST = dict(S01=1, S02=1, S03=1, S04=1, S05=2, S07=2, S08=1)
DEF = {'schemaVersion': 'haiedu-exact-number-v1', 'locale': 'hy', 'label': 'Answer', 'maxLength': 160}
KEY = {'schemaVersion': 'haiedu-exact-number-v1', 'value': '1/2'}
uid = lambda: str(uuid.uuid4())
EV = {'synthetic': True}
GEN = {**EV, 'authoringProfileVersion': 'haiedu-evidence-blueprint-v1', 'evidenceBlueprintPolicy': 'distinct-purpose-v1', 'requiredEvidencePurposes': ['core_understanding']}

def policy(mode, c, model, version=1):
    p = {'schemaVersion': 'haiedu-assessment-policy-v5', 'policyKey': f'reh-{mode}-v{version}', 'version': version, 'mode': mode,
         'subjectProgramId': c['programme'], 'curriculumReleaseId': c['release'], 'unitId': c['unit'],
         'plannedQuestionCount': {'diagnostic': 14, 'practice': 8, 'mastery_check': 16, 'chapter_review': 12}[mode],
         'learningModelConfigurationId': model, 'academicMasteryPolicyId': c['lifecycle'], 'responseTypes': ['single_choice', 'exact_number'],
         'responseCapabilities': {'exact_number': 'haiedu-exact-number-v1'}, 'itemWeight': 1, 'scoringStrategy': 'normalized-item-score-v1',
         'hintsAllowed': mode in ('practice', 'chapter_review'), 'baselineRequired': mode != 'diagnostic'}
    used = CORE if mode in ('diagnostic', 'mastery_check') else SK
    s = c['skills']
    p['deliveredSkillIds'] = [s[k] for k in used]
    p['reportingGroups'] = [{'key': 'core', 'label': 'Core', 'skillIds': [s[k] for k in CORE]}]
    if 'S06' in used:
        p['reportingGroups'].append({'key': 'additional', 'label': 'Additional', 'skillIds': [s['S06']]})
    if mode == 'diagnostic':
        p.update(questionCountBySkill={s[k]: 2 for k in CORE}, maximumCompletedBaselines=1)
    if mode == 'mastery_check':
        p.update(questionCountBySkill={s[k]: n for k, n in FORM.items()}, minimumPercent=80, minimumCorrectBySkill={s[k]: n for k, n in LEAST.items()},
                 readinessSkillIds=[s[k] for k in CORE], scoredSkillIds=[s[k] for k in CORE])
    return p

def parse(policies):
    subprocess.run(['node', '--input-type=module', '-e', "import {readAssessmentPolicy} from './supabase/functions/_shared/assessment-policy.mjs';"
        "let t='';for await(const c of process.stdin)t+=c;for(const p of JSON.parse(t))readAssessmentPolicy({assessmentPolicy:p},p);"],
        input=json.dumps(policies), text=True, cwd=ROOT, check=True)

def seed(database, fixture):
    c = {k: uid() for k in ('subject', 'grade', 'framework', 'programme', 'auth', 'fw', 'std', 'prog', 'unit', 'topic', 'outcome', 'rec', 'release', 'model', 'runtime', 'binding', 'lifecycle')}
    c['skills'] = {k: uid() for k in SK}; c['families'] = {k: [] for k in SK}; c['kind'] = {}; c['skill_of'] = {}; c['bp'] = {}
    c['code'] = 'REH_U1'; now = datetime.now(timezone.utc)
    with database.connect() as cx:
        def ins(t, **row):
            cx.execute(sql.SQL('INSERT INTO public.{} ({}) VALUES ({})').format(sql.Identifier(t), sql.SQL(',').join(map(sql.Identifier, row)),
                       sql.SQL(',').join(sql.Placeholder() for _ in row)), [Jsonb(v) if isinstance(v, dict) else v for v in row.values()])
        ins('grades', id=c['grade'], grade_number=7, label_en='Rehearsal 7')
        ins('curriculum_frameworks', id=c['framework'], country_code='ZZ', title='Rehearsal', version_label='r1', status='published')
        ins('subjects', id=c['subject'], code='REH', name_hy='Rehearsal', status='published')
        ins('subject_programs', id=c['programme'], curriculum_framework_id=c['framework'], subject_id=c['subject'], grade_id=c['grade'], version_label='r1', status='published')
        ins('curriculum_authorities', id=c['auth'], code='reh', name_hy='Rehearsal', country_code='ZZ', authority_type='other', lifecycle_status='active')
        for k, kind, s, g in (('fw', 'national_framework', None, None), ('std', 'subject_standard', c['subject'], None), ('prog', 'grade_programme', c['subject'], c['grade'])):
            ins('curriculum_source_documents', id=c[k], source_key='reh_' + kind, authority_id=c['auth'], source_class='normative', document_type=kind, subject_id=s, grade_id=g,
                title_hy='Rehearsal', version_label='r1', official_url='https://example.invalid/reh', revision_status='current', verification_status='verified', notes='Invented')
        ins('units', id=c['unit'], subject_program_id=c['programme'], code=c['code'], title_hy='Rehearsal unit', sequence_order=1, status='published')
        ins('topics', id=c['topic'], unit_id=c['unit'], title_hy='t', sequence_order=1, status='published')
        ins('learning_outcomes', id=c['outcome'], topic_id=c['topic'], statement_hy='o', sequence_order=1, status='published', source_document_id=c['prog'], source_locator='f:1', requirement_level='mandatory')
        ins('curriculum_reconciliation_runs', id=c['rec'], reconciliation_key='reh', subject_program_id=c['programme'], unit_id=c['unit'], framework_document_id=c['fw'],
            subject_standard_document_id=c['std'], programme_document_id=c['prog'], status='complete', completed_at=now, source_snapshot=EV, notes='Invented')
        ins('curriculum_releases', id=c['release'], release_key='reh', subject_program_id=c['programme'], release_number=1, version_label='r1', status='draft', provenance_quality='exact',
            source_snapshot=EV, content_fingerprint=hashlib.sha256(b'reh').hexdigest(), notes='Invented')
        ins('curriculum_release_units', curriculum_release_id=c['release'], unit_id=c['unit'], unit_code_snapshot=c['code'], title_hy_snapshot='Rehearsal unit', sequence_order_snapshot=1)
        ins('curriculum_release_reconciliations', curriculum_release_id=c['release'], reconciliation_id=c['rec'], unit_id=c['unit'])
        ins('curriculum_release_outcomes', curriculum_release_id=c['release'], learning_outcome_id=c['outcome'], source_document_id=c['prog'], statement_hy_snapshot='o', source_locator_snapshot='f:1',
            requirement_level_snapshot='mandatory', framework_references_snapshot=[], subject_standard_references_snapshot=[], mapping_notes_snapshot='x', sequence_order_snapshot=1)
        for n, k in enumerate(SK, 1):
            ins('skills', id=c['skills'][k], subject_id=c['subject'], grade_id=c['grade'], code='REH_' + k, name_hy=k, layer='knowledge', sequence_order=n, status='published')
            ins('curriculum_release_skills', curriculum_release_id=c['release'], skill_id=c['skills'][k], skill_code_snapshot='REH_' + k, name_hy_snapshot=k, layer_snapshot='knowledge',
                sequence_order_snapshot=n, disposition_snapshot='synthetic', rationale_snapshot='x', outcome_mapping_snapshot=Jsonb([]))
            for f in range(PRACTICE[k] + (0 if k == 'S06' else 4)):   # one family per question, as live
                fam = uid(); c['families'][k].append(fam); code = f'REH_{k}_F{f}'
                ins('item_families', id=fam, skill_id=c['skills'][k], code=code, name_hy=code, metadata=EV)
                ins('curriculum_release_item_families', curriculum_release_id=c['release'], item_family_id=fam, skill_id=c['skills'][k], family_code_snapshot=code,
                    primary_learning_outcome_id=c['outcome'], disposition_snapshot='synthetic', mapping_type_snapshot='synthetic', rationale_snapshot='x')
        ins('academic_mastery_policy_versions', id=c['lifecycle'], policy_key='reh', version_number=2, status='active', maximum_mastery_attempts=3, review_required_after_failed_attempts=[1, 2],
            review_optional_after_pass=True, review_available_after_final_failure=True, additional_attempt_after_final_failure=False, target_review_question_count=12, effective_from=now, notes='Invented')
        src = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
        ins('runtime_builds', id=c['runtime'], build_key='reh', source_commit=src, implementation_manifest=EV, notes='x')
        pol = {m: policy(m, c, c['model']) for m in ('diagnostic', 'practice')}; parse(list(pol.values()))
        model = json.loads((ROOT / 'tests/fixtures/governed-runtime-model.json').read_text()); model['assessmentPolicyContracts'] = list(pol.values())
        ins('learning_model_configurations', id=c['model'], model_key='reh', version_label='r1', configuration_kind='approved', reference_curriculum_release_id=c['release'], source_commit=src,
            configuration=model, deployment_manifest=EV, notes='x')
        ins('learning_model_runtime_bindings', id=c['binding'], binding_key='reh', curriculum_release_id=c['release'], unit_code=c['code'], learning_model_configuration_id=c['model'],
            runtime_build_id=c['runtime'], status='active', notes='x')
        def blueprint(mode, pool, configuration, version=1):
            b = uid(); c['bp'][mode] = b
            ins('assessment_blueprints', id=b, blueprint_key='reh_' + mode, curriculum_release_id=c['release'], unit_id=c['unit'], assessment_pool_id=pool, purpose=mode, version_number=version,
                status='draft', selection_policy_version='x', configuration_snapshot=configuration, item_set_fingerprint=hashlib.sha256(mode.encode()).hexdigest()); return b
        for mode in ('diagnostic', 'practice'):
            pool = uid()
            ins('assessment_pools', id=pool, code='reh_' + mode, unit_code=c['code'], purpose=mode, name=mode, is_protected=mode == 'diagnostic', status='active', metadata=EV)
            b = blueprint(mode, pool, {'deliveryScope': 'learning_only', 'assessmentPolicy': pol[mode]})
            forms = [uid(), uid()] if mode == 'diagnostic' else []
            for n, f in enumerate(forms):
                ins('assessment_forms', id=f, pool_id=pool, code=f'reh_d{n}', name='x', form_version=1, status='active', metadata=EV)
            slots = [0, 0]
            for k in (CORE if forms else SK):
                for n in range(4 if forms else PRACTICE[k]):
                    fam = c['families'][k][n + (PRACTICE[k] if forms else 0)]; t = uid(); i = uid(); code = f'reh_{mode}_{k}_{n}'; kind = 'single_choice' if n % 5 < 2 else 'exact_number'
                    ins('item_templates', id=t, item_family_id=fam, code=code, template_kind='fixed', template_version=1, status='active', generation_config=GEN)
                    ins('items', id=i, skill_id=c['skills'][k], item_type=kind, prompt_hy='Invented question', code=code, difficulty=2, difficulty_band='foundation', item_family=code, source_reference='Invented',
                        status='draft', version_no=1, item_template_id=t, variant_key=code, config={**EV, 'authoringProfileVersion': GEN['authoringProfileVersion'], 'evidencePurpose': 'core_understanding',
                        **({'responseDefinition': DEF} if kind == 'exact_number' else {})})
                    if kind == 'single_choice':
                        for o, (a, text) in enumerate((('A', 'Correct'), ('B', 'Other')), 1): ins('item_options', item_id=i, option_key=a, content_hy=text, display_order=o)
                    ins('item_answer_keys', item_id=i, answer={'value': 'A'} if kind == 'single_choice' else KEY)
                    cx.execute("UPDATE items SET status='published' WHERE id=%s", [i])
                    ins('item_curriculum_scopes', item_id=i, subject_program_id=c['programme'], unit_id=c['unit'], is_primary=True)
                    ins('assessment_pool_items', pool_id=pool, item_id=i, enabled=True, metadata=EV)
                    ins('assessment_blueprint_items', assessment_blueprint_id=b, item_id=i, item_code_snapshot=code, item_version_snapshot=1, item_template_id=t, template_version_snapshot=1, item_family_id=fam, variant_key_snapshot=code)
                    if forms:
                        slots[n % 2] += 1; ins('assessment_form_items', form_id=forms[n % 2], item_id=i, slot_order=slots[n % 2], metadata=EV)
                    c['kind'][i] = kind; c['skill_of'][i] = k
            cx.execute('SET CONSTRAINTS ALL IMMEDIATE'); cx.execute('SET CONSTRAINTS ALL DEFERRED')
            cx.execute("UPDATE assessment_blueprints SET status='pilot',published_at=now() WHERE id=%s", [b])
        pool = uid()
        ins('assessment_pools', id=pool, code='reh_mastery_unconfigured', unit_code=c['code'], purpose='mastery_check', name='x', is_protected=True, status='draft', metadata=EV)
        b = blueprint('mastery_check', pool, {'reason': 'x', 'wholeUnitMasteryAvailable': False})
        cx.execute("UPDATE assessment_blueprints SET status='pilot',published_at=now() WHERE id=%s", [b])
        for gate in ('official_programme_identified', 'normative_sources_registered', 'outcomes_reconciled', 'skills_mapped', 'assessment_scope_bound', 'content_qa_passed'):
            ins('curriculum_release_gate_checks', curriculum_release_id=c['release'], gate_code=gate, status='passed', evidence=EV, notes='Invented', checked_at=now)
        cx.execute("UPDATE curriculum_releases SET status='pilot' WHERE id=%s", [c['release']])
        cx.execute("UPDATE private.assessment_presentation_configuration SET enabled=true WHERE config_key='mcq_option_order'")
        c['people'] = {}
        for sc in fixture['schools']:
            act = {a['role']: a['id'] for a in fixture['accounts'] if a.get('school') == sc['label']}
            cl, asg, inv, enr = uid(), uid(), uid(), uid()
            ins('classes', id=cl, school_id=sc['school'], teacher_id=act['teacher'], subject_id=c['subject'], grade_id=c['grade'], name='Rehearsal ' + sc['label'], academic_year_id=sc['year'])
            ins('teacher_subject_authorizations', id=uid(), school_id=sc['school'], teacher_membership_id=sc['teacherMember'], subject_id=c['subject'], status='active', valid_from=now - timedelta(days=1), created_by=act['school_admin'])
            ins('teacher_assignments', id=asg, school_id=sc['school'], academic_year_id=sc['year'], class_id=cl, teacher_membership_id=sc['teacherMember'], subject_program_id=c['programme'], valid_from=now, status='active', created_by=act['school_admin'])
            ins('institutional_invitations', id=inv, school_id=sc['school'], academic_year_id=sc['year'], class_id=cl, teacher_assignment_id=asg, subject_program_id=c['programme'], recipient_user_id=act['student'],
                invited_role='student', token_digest=hashlib.sha256(secrets.token_bytes(32)).hexdigest(), issued_by=act['school_admin'], expires_at=now + timedelta(days=1), used_at=now)
            ins('institutional_class_enrollments', id=enr, school_id=sc['school'], academic_year_id=sc['year'], class_id=cl, student_membership_id=sc['studentMember'], student_id=act['student'], invitation_id=inv,
                teacher_assignment_id=asg, subject_program_id=c['programme'], created_by=act['school_admin'])
            c['people'][sc['label']] = {'studentId': act['student'], 'enrollment': enr, 'teacherId': act['teacher'], 'assignmentId': asg, 'classId': cl}
    return c

def package(c):
    """The release step as one SQL transaction, the way it would run live."""
    n = {k: uid() for k in ('model', 'pool', 'diagnostic', 'practice', 'mastery_check', 'chapter_review')}; n['forms'] = [uid() for _ in range(3)]
    pol = {m: policy(m, c, n['model'], 1 if m == 'chapter_review' else 2) for m in ('diagnostic', 'practice', 'mastery_check', 'chapter_review')}; parse(list(pol.values()))
    items = []
    for f in range(3):
        slot = 0
        for k, count in FORM.items():
            for q in range(count):
                slot += 1; i = uid(); kind = 'single_choice' if q == 0 else 'exact_number'
                items.append(dict(id=i, template=uid(), family=c['families'][k][f * 3 + q], skill=c['skills'][k], code=f'reh_final_{f}_{k}_{q}', kind=kind, form=n['forms'][f], slot=slot))
                c['kind'][i] = kind; c['skill_of'][i] = k
    conf = {m: {'provenance': 'exact_snapshot', 'assessmentPolicy': p} for m, p in pol.items()}
    conf['mastery_check']['masteryFormSelection'] = {'schemaVersion': 'haiedu-mastery-form-selection-v1', 'formIds': n['forms'], 'selectionStrategy': 'ordered-unseen-whole-form-v1'}
    conf['chapter_review']['sourceBlueprintId'] = n['practice']
    data = dict(release=c['release'], unit=c['unit'], code=c['code'], programme=c['programme'], old=c['bp'], old_model=c['model'], binding=c['binding'], new=n, conf=conf, contracts=list(pol.values()),
                items=items, gen=GEN, config={**EV, 'authoringProfileVersion': GEN['authoringProfileVersion'], 'evidencePurpose': 'core_understanding'}, definition=DEF, key=KEY)
    body = (Path(__file__).parent / 'forward.template.sql').read_text().replace('@@DATA@@', json.dumps(data))
    back = (Path(__file__).parent / 'restore.template.sql').read_text().replace('@@DATA@@', json.dumps(data))
    return n, body, back
