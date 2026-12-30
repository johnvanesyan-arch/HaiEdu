"""Two invented courses with protected final-check forms, for the owned local stack only.

`media` courses also carry a recording in the starting check, in practice and in every final-check form,
and a shared text in practice. `legacy` courses have no assessment policy and are registered as an older course,
so their sessions are started by the older services. A `plan` gives a course the identities and rules of a real unit,
so that its release package can run unchanged; its question counts are per skill where the real unit's are.
`beside` puts the unit in the programme, classes and enrolments of an earlier course. `named` gives only a unit code and its skill codes. No real question, recording or curriculum text is used.
"""
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import secrets
import subprocess
import uuid

from psycopg import sql
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[2]
PURPOSES = ('diagnostic', 'practice', 'mastery_check', 'chapter_review')
SYNTHETIC = {'synthetic': True}
AUTHORING = {**SYNTHETIC, 'authoringProfileVersion': 'haiedu-evidence-blueprint-v1'}
FAMILY_RULE = {**AUTHORING, 'evidenceBlueprintPolicy': 'distinct-purpose-v1', 'requiredEvidencePurposes': ['core_understanding']}
RECORDING_MS = 300
PLAYBACK = {'schemaVersion': 'haiedu-assessed-audio-v1', 'maximumPlays': 2, 'playbackRate': 1, 'transcriptAvailable': False,
            'scope': 'session-recording', 'questionVisibility': 'whole-recording', 'interruption': 'resume-or-unscored-v1'}


def new():
    return str(uuid.uuid4())


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def policy(mode, course):
    skills, assessed = course['skills'], mode in ('diagnostic', 'mastery_check')
    result = {'schemaVersion': 'haiedu-assessment-policy-v4' if course['media'] and assessed else 'haiedu-assessment-policy-v3',
              'policyKey': f"{course['key']}-{mode}", 'version': 1, 'mode': mode, 'subjectProgramId': course['programme'],
              'curriculumReleaseId': course['release'], 'unitId': course['unit'], 'plannedQuestionCount': 2 * len(skills),
              'learningModelConfigurationId': course['model'], 'academicMasteryPolicyId': course['lifecycle'],
              'responseTypes': ['single_choice'], 'responseCapabilities': {}, 'itemWeight': 1, 'scoringStrategy': 'normalized-item-score-v1',
              'hintsAllowed': not assessed, 'baselineRequired': mode != 'diagnostic', 'deliveredSkillIds': skills,
              'reportingGroups': [{'key': 'core', 'label': 'Core', 'skillIds': skills}]}
    if course['media'] and assessed:
        result['audioPlayback'] = PLAYBACK
    if assessed:
        result['questionCountBySkill'] = {s: 2 for s in skills}
    if mode == 'diagnostic':
        result['maximumCompletedBaselines'] = 1
    if mode == 'mastery_check':
        result.update(minimumPercent=75, minimumCorrectBySkill={s: 1 for s in skills}, readinessSkillIds=skills, scoredSkillIds=skills)
    return result


def seed(database, fixture, reviewer, key, media=False, legacy=False, plan=None, named=None, beside=None):
    names = ('subject', 'framework', 'programme', 'auth', 'national', 'standard', 'official', 'unit', 'topic', 'outcome',
             'reconciliation', 'release', 'model', 'runtime', 'lifecycle')
    course = {'key': key, 'media': media, 'skills': [new() for _ in (named[1] if named else 'ab')], 'blueprints': {}, 'forms': [], 'items': {}, 'people': {},
              **{name: new() for name in names}}
    code, now = key.upper() + '_U1', datetime.now(timezone.utc)
    codes = [f'{key.upper()}_S{n}' for n in (1, 2)]
    if named:
        code, codes = named
    if plan:
        course.update({name: plan[name] for name in ('release', 'unit', 'programme', 'lifecycle', 'model')}, skills=[s[1] for s in plan['skills']])
        code, codes = plan['code'], [s[0] for s in plan['skills']]
    if beside:
        course.update({name: beside[name] for name in ('subject', 'framework', 'programme', 'auth', 'national', 'standard', 'official', 'lifecycle', 'people')})
    place = int(code[-2:]) if beside else 1
    policies = {mode: plan['snapshots'][mode]['assessmentPolicy'] if plan else policy(mode, course) for mode in PURPOSES}
    subprocess.run(['node', '--input-type=module', '-e', "import {readAssessmentPolicy} from './supabase/functions/_shared/assessment-policy.mjs';"
                    "let t='';for await(const c of process.stdin)t+=c;for(const p of JSON.parse(t))readAssessmentPolicy({assessmentPolicy:p},p);"],
                   input=json.dumps(list(policies.values())), text=True, cwd=ROOT, check=True)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    with database.connect() as c:
        def insert(table, **row):
            c.execute(sql.SQL('INSERT INTO public.{} ({}) VALUES ({})').format(
                sql.Identifier(table), sql.SQL(',').join(map(sql.Identifier, row)), sql.SQL(',').join(sql.Placeholder() for _ in row)),
                [Jsonb(v) if isinstance(v, dict) else v for v in row.values()])

        grade = c.execute('SELECT id FROM grades ORDER BY grade_number LIMIT 1').fetchone()[0]
        version = c.execute('SELECT max(version_number)+1 FROM academic_mastery_policy_versions').fetchone()[0]
        if not beside:
            insert('curriculum_frameworks', id=course['framework'], country_code='ZZ', title=key, version_label=key, status='published')
            insert('subjects', id=course['subject'], code=key.upper(), name_hy=key, status='published')
            insert('subject_programs', id=course['programme'], curriculum_framework_id=course['framework'], subject_id=course['subject'],
                   grade_id=grade, version_label=key, status='published')
            insert('curriculum_authorities', id=course['auth'], code=key, name_hy=key, country_code='ZZ', authority_type='other', lifecycle_status='active')
            for name, kind, subject, level in (('national', 'national_framework', None, None), ('standard', 'subject_standard', course['subject'], None),
                                               ('official', 'grade_programme', course['subject'], grade)):
                insert('curriculum_source_documents', id=course[name], source_key=f'{key}_{kind}', authority_id=course['auth'], source_class='normative',
                       document_type=kind, subject_id=subject, grade_id=level, title_hy=key, version_label=key, official_url='https://example.invalid/' + key,
                       revision_status='current', verification_status='verified', notes='Invented')
        insert('units', id=course['unit'], subject_program_id=course['programme'], code=code, title_hy=key, sequence_order=place,
               status='published')
        insert('topics', id=course['topic'], unit_id=course['unit'], title_hy=key, sequence_order=1, status='published')
        insert('learning_outcomes', id=course['outcome'], topic_id=course['topic'], statement_hy='x', sequence_order=1, status='published',
               source_document_id=course['official'], source_locator=f'f:{code}' if beside else 'f:1', requirement_level='mandatory')
        insert('curriculum_reconciliation_runs', id=course['reconciliation'], reconciliation_key=key, subject_program_id=course['programme'],
               unit_id=course['unit'], framework_document_id=course['national'], subject_standard_document_id=course['standard'],
               programme_document_id=course['official'], status='complete', completed_at=now, source_snapshot=SYNTHETIC, notes='Invented')
        insert('curriculum_releases', id=course['release'], release_key=key, subject_program_id=course['programme'], release_number=place, version_label=key,
               status='draft', provenance_quality='exact', source_snapshot=SYNTHETIC, content_fingerprint=digest(key), notes='Invented')
        insert('curriculum_release_units', curriculum_release_id=course['release'], unit_id=course['unit'], unit_code_snapshot=code,
               title_hy_snapshot=key, sequence_order_snapshot=1)
        insert('curriculum_release_reconciliations', curriculum_release_id=course['release'], reconciliation_id=course['reconciliation'], unit_id=course['unit'])
        insert('curriculum_release_outcomes', curriculum_release_id=course['release'], learning_outcome_id=course['outcome'],
               source_document_id=course['official'], statement_hy_snapshot='x', source_locator_snapshot=f'f:{code}' if beside else 'f:1', requirement_level_snapshot='mandatory',
               framework_references_snapshot=[], subject_standard_references_snapshot=[], mapping_notes_snapshot='x', sequence_order_snapshot=1)
        for n, skill in enumerate(course['skills'], 1):
            insert('skills', id=skill, subject_id=course['subject'], grade_id=grade, code=codes[n - 1], name_hy=f'S{n}', layer='knowledge',
                   sequence_order=n, status='published')
            insert('curriculum_release_skills', curriculum_release_id=course['release'], skill_id=skill, skill_code_snapshot=codes[n - 1],
                   name_hy_snapshot=f'S{n}', layer_snapshot='knowledge', sequence_order_snapshot=n, disposition_snapshot='synthetic',
                   rationale_snapshot='x', outcome_mapping_snapshot=Jsonb([]))
        if not beside:
            insert('academic_mastery_policy_versions', id=course['lifecycle'], policy_key=key, version_number=version, status='active', maximum_mastery_attempts=3,
                   review_required_after_failed_attempts=[1, 2], review_optional_after_pass=True, review_available_after_final_failure=True,
                   additional_attempt_after_final_failure=False, target_review_question_count=plan['review'] if plan else 12 if named else 4, effective_from=now, notes='Invented')
        insert('runtime_builds', id=course['runtime'], build_key=key, source_commit=source, implementation_manifest=SYNTHETIC, notes='x')
        model = json.loads((ROOT / 'tests/fixtures/governed-runtime-model.json').read_text())
        model['assessmentPolicyContracts'] = list(policies.values())
        if plan:
            model = plan['configuration']
        insert('learning_model_configurations', id=course['model'], model_key=key, version_label=key, configuration_kind='approved',
               reference_curriculum_release_id=course['release'], source_commit=source, configuration=model, deployment_manifest=SYNTHETIC, notes='x')
        insert('learning_model_runtime_bindings', id=plan['pointer'] if plan else new(), binding_key=key, curriculum_release_id=course['release'], unit_code=code,
               learning_model_configuration_id=course['model'], runtime_build_id=course['runtime'], status='active', notes='x')

        def question(mode, skill, number):
            item, template, family, name = new(), new(), new(), f"{key}_{mode}_{course['skills'].index(skill)}_{number}"
            insert('item_families', id=family, skill_id=skill, code=name, name_hy=name, metadata=SYNTHETIC)
            insert('curriculum_release_item_families', curriculum_release_id=course['release'], item_family_id=family, skill_id=skill, family_code_snapshot=name,
                   primary_learning_outcome_id=course['outcome'], disposition_snapshot='synthetic', mapping_type_snapshot='synthetic', rationale_snapshot='x')
            insert('item_templates', id=template, item_family_id=family, code=name, template_kind='fixed', template_version=1, status='active',
                   generation_config=FAMILY_RULE)
            insert('items', id=item, skill_id=skill, item_type='single_choice', prompt_hy='Invented question', code=name, difficulty=2,
                   difficulty_band='foundation', item_family=name, source_reference='Invented', status='draft', version_no=1, item_template_id=template,
                   variant_key=name, config={**AUTHORING, 'evidencePurpose': 'core_understanding'})
            for order, (option, text) in enumerate((('A', 'Correct'), ('B', 'Other')), 1):
                insert('item_options', item_id=item, option_key=option, content_hy=text, display_order=order)
            insert('item_answer_keys', item_id=item, answer={'value': 'A'})
            insert('item_curriculum_scopes', item_id=item, subject_program_id=course['programme'], unit_id=course['unit'], is_primary=True)
            return {'id': item, 'template': template, 'family': family, 'name': name, 'skill': skill}

        def share(kind, members):
            """Give two questions one recording or one text."""
            family, shared, name = new(), new(), f"{key} {members[0]['name']}"
            stimulus = {'kind': 'text', 'schemaVersion': 'haiedu-text-v1', 'locale': 'en', 'content': 'Invented text'}
            if kind == 'audio':
                recording = new()
                insert('learning_audio_versions', id=recording, curriculum_release_id=course['release'], unit_id=course['unit'], source_family_id=family,
                       locale='en', title=name, bucket_id='final-check-audio', object_path=digest(name) + '.wav', sha256=digest(name), mime_type='audio/wav',
                       byte_length=100, duration_ms=RECORDING_MS, source_reference='Invented', permission_reference='Invented',
                       listening_review_reference='Technical fixture only', reviewed_by=reviewer, reviewed_at=now)
                stimulus = {'kind': 'audio', 'schemaVersion': 'haiedu-audio-v1', 'audioVersionId': recording}
            insert('learning_task_set_versions', id=shared, curriculum_release_id=course['release'], unit_id=course['unit'], source_family_id=family,
                   locale='en', title=name, stimulus=stimulus, members=Jsonb([{'itemId': m['id'], 'version': 1, 'skillId': m['skill']} for m in members]),
                   source_reference='Invented', permission_reference='Invented', review_reference='Technical fixture only', reviewed_by=reviewer, reviewed_at=now)
            for member in members:
                member['shared'] = kind
                c.execute('UPDATE items SET stimulus=%s WHERE id=%s',
                          [Jsonb({'kind': 'task_set', 'schemaVersion': 'haiedu-task-set-v1', 'taskSetVersionId': shared}), member['id']])

        one, two = course['skills'][:2]
        pools, questions = {}, {}
        for mode in PURPOSES[:3]:
            count = (plan['counts'] if plan else {'diagnostic': 2, 'practice': 8, 'mastery_check': 6})[mode]
            each = {skill: count if isinstance(count, int) else count.get(codes[n][-3:], 0) for n, skill in enumerate(course['skills'])}
            by_skill = {skill: [question(mode, skill, n) for n in range(each[skill])] for skill in course['skills']}
            if media:
                for start in range(0, count if mode == 'mastery_check' else 2, 2):
                    share('audio', by_skill[one][start:start + 2])
                if mode == 'practice':
                    share('text', by_skill[two][:2])
            questions[mode], pools[mode] = [q for skill in course['skills'] for q in by_skill[skill]], new()
            insert('assessment_pools', id=pools[mode], code=f'{key}_{mode}', unit_code=code, purpose=mode, name=mode, is_protected=mode != 'practice',
                   status='active', metadata=SYNTHETIC)
            c.execute("UPDATE items SET status='published' WHERE id=ANY(%s::uuid[])", [[q['id'] for q in questions[mode]]])
            for q in questions[mode]:
                course['items'][q['id']] = q.get('shared')
                insert('assessment_pool_items', pool_id=pools[mode], item_id=q['id'], enabled=True, metadata=SYNTHETIC)
            for form in range(0 if mode == 'practice' else len(plan['forms']) if plan and mode == 'mastery_check' else count // 2 if isinstance(count, int) else 2):
                identity = plan['forms'][form] if plan and mode == 'mastery_check' else new()
                if mode == 'mastery_check':
                    course['forms'].append(identity)
                insert('assessment_forms', id=identity, pool_id=pools[mode], code=f'{key}_{mode}_{form}', name='x', form_version=1,
                       status='active', metadata=SYNTHETIC)
                parts = {skill: 2 if isinstance(count, int) else each[skill] // (2 if mode == 'diagnostic' else len(plan['forms'])) for skill in each}
                for slot, q in enumerate([x for skill in course['skills'] for x in by_skill[skill][form * parts[skill]:(form + 1) * parts[skill]]], 1):
                    insert('assessment_form_items', form_id=identity, item_id=q['id'], slot_order=slot, metadata=SYNTHETIC)
        pools['chapter_review'], questions['chapter_review'] = pools['practice'], questions['practice']
        for mode in PURPOSES:
            blueprint = course['blueprints'][mode] = plan['blueprints'][mode] if plan else new()
            snapshot = {'provenance': 'exact_snapshot', **({} if legacy else {'assessmentPolicy': policies[mode]})}
            if mode == 'mastery_check' and not legacy:
                snapshot['masteryFormSelection'] = {'schemaVersion': 'haiedu-mastery-form-selection-v1', 'formIds': course['forms'],
                                                    'selectionStrategy': 'ordered-unseen-whole-form-v1'}
            if mode == 'chapter_review':
                snapshot['sourceBlueprintId'] = course['blueprints']['practice']
                if legacy:
                    snapshot['targetQuestions'] = 12 if named else 4
            if plan:
                snapshot = plan['snapshots'][mode]
            insert('assessment_blueprints', id=blueprint, blueprint_key=f'{key}_{mode}', curriculum_release_id=course['release'], unit_id=course['unit'],
                   assessment_pool_id=pools[mode], purpose=mode, version_number=1, status='draft', selection_policy_version='x',
                   configuration_snapshot=snapshot, item_set_fingerprint=digest(key + mode))
            for q in questions[mode]:
                insert('assessment_blueprint_items', assessment_blueprint_id=blueprint, item_id=q['id'], item_code_snapshot=q['name'], item_version_snapshot=1,
                       item_template_id=q['template'], template_version_snapshot=1, item_family_id=q['family'], variant_key_snapshot=q['name'])
            c.execute('SET CONSTRAINTS ALL IMMEDIATE')
            c.execute('SET CONSTRAINTS ALL DEFERRED')
            c.execute("UPDATE assessment_blueprints SET status='pilot',published_at=now() WHERE id=%s", [blueprint])
            if legacy:
                insert('legacy_learning_blueprint_mappings', assessment_blueprint_id=blueprint, curriculum_release_id=course['release'],
                       subject_program_id=course['programme'], unit_id=course['unit'], unit_code_snapshot=code,
                       source_configuration_fingerprint=digest(key + mode), extension_key='legacy-physics7-u01-v1')
        course['code'], course['questions'] = code, {mode: [(q['skill'], q['id']) for q in questions[mode]] for mode in PURPOSES}
        if legacy:
            c.execute("""INSERT INTO academic_mastery_policy_activation(singleton,policy_id,activated_at,notes) VALUES (true,%s,now(),'Invented')
                         ON CONFLICT (singleton) DO NOTHING""", [course['lifecycle']])
            for skill in course['skills']:
                insert('remediation_guide_versions', guide_scope='skill', guide_source_id=skill, guide_version=1, content_snapshot=SYNTHETIC)
        course['practicePool'], course['practiceItem'] = pools['practice'], questions['practice'][0]['id']
        for gate in ('official_programme_identified', 'normative_sources_registered', 'outcomes_reconciled', 'skills_mapped',
                     'assessment_scope_bound', 'content_qa_passed'):
            insert('curriculum_release_gate_checks', curriculum_release_id=course['release'], gate_code=gate, status='passed', evidence=SYNTHETIC,
                   notes='Invented', checked_at=now)
        c.execute("UPDATE curriculum_releases SET status='pilot' WHERE id=%s", [course['release']])
        c.execute("UPDATE private.assessment_presentation_configuration SET enabled=true WHERE config_key='mcq_option_order'")
        for school in fixture['schools'] if not beside else ():
            staff = {a['role']: a['id'] for a in fixture['accounts'] if a.get('school') == school['label']}
            class_id, assignment, invitation, enrollment = new(), new(), new(), new()
            insert('classes', id=class_id, school_id=school['school'], teacher_id=staff['teacher'], subject_id=course['subject'], grade_id=grade,
                   name=f"{key} {school['label']}", academic_year_id=school['year'])
            insert('teacher_subject_authorizations', id=new(), school_id=school['school'], teacher_membership_id=school['teacherMember'],
                   subject_id=course['subject'], status='active', valid_from=now - timedelta(days=1), created_by=staff['school_admin'])
            insert('teacher_assignments', id=assignment, school_id=school['school'], academic_year_id=school['year'], class_id=class_id,
                   teacher_membership_id=school['teacherMember'], subject_program_id=course['programme'], valid_from=now, status='active',
                   created_by=staff['school_admin'])
            insert('institutional_invitations', id=invitation, school_id=school['school'], academic_year_id=school['year'], class_id=class_id,
                   teacher_assignment_id=assignment, subject_program_id=course['programme'], recipient_user_id=staff['student'], invited_role='student',
                   token_digest=digest(secrets.token_hex(32)), issued_by=staff['school_admin'], expires_at=now + timedelta(days=1), used_at=now)
            insert('institutional_class_enrollments', id=enrollment, school_id=school['school'], academic_year_id=school['year'], class_id=class_id,
                   student_membership_id=school['studentMember'], student_id=staff['student'], invitation_id=invitation, teacher_assignment_id=assignment,
                   subject_program_id=course['programme'], created_by=staff['school_admin'])
            course['people'][school['label']] = {'studentId': staff['student'], 'enrollment': enrollment}
    return course
