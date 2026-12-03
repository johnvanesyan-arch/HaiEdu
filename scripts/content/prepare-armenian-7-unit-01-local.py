#!/usr/bin/env python3
"""Compile Armenian7 Unit1 for an explicitly owned local rehearsal only.

Offline file preparation: no database/network/credentials/approvals/activation.
Restricted packets and outputs stay outside Git. Every emitted SQL transaction
requires an externally set owned-local session marker; this compiler never sets
it. Root must verify owned DSN/origin/fixtures before setting that marker.
The configuration remains candidate/inactive. A local harness may insert an
explicitly synthetic approved copy on FIRST insert; never promote an immutable
candidate in place. No executable production mode exists.
"""
import argparse
import collections
import copy
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import uuid

ROOT = Path(__file__).resolve().parents[2]
CODE = 'ARM7-U01'
NAMESPACE = 'https://www.haiedu.am/armenian7/unit01/local/20261203/'
LOCAL_SETTING = 'haiedu.owned_local_content_rehearsal'
LOCAL_MARKER = 'ARM7-U01:20261203'
REFERENCE_METADATA = Path('/workspace/algebra-7-chapter-06-private-20261202/model-source-metadata.json')
SOURCE_MAP = ROOT / 'docs/content/armenian-7-unit-01-source-map-20261203.json'
QUESTION_SHA = 'bc49640117c3220a11d72021e8509cf103d4971c7804d71ac64787420e467fef'
MATERIAL_SHA = '186c94701af45f81e324084308801965c5c6fe86a10cace91787b3d603b12b36'
ALLOCATION_SHA = '588bf56d17ccf8284641091b5ff8e65f038b82073a50ca314cd6532ac67a3e06'
BOOK_SHA = 'a07df2d05b2ce157a138b21f37d5048e800813af6f3f531d1367cecfbaabba8a'
APPLICATION_TABLES = 152
COMPONENTS = [f'{CODE}-S{n:02d}' for n in range(1, 7)]
PREREQUISITE_TABLES = ['curriculum_authorities', 'grades', 'curriculum_frameworks', 'curriculum_source_documents']


def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else js(value).encode()).hexdigest()


def load(path):
    return json.loads(path.read_text())


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    path.chmod(0o600)


def uid(key):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, NAMESPACE + key))


def lit(value):
    return "'" + str(value).replace("'", "''") + "'"


def jsql(value):
    return lit(js(value)) + '::jsonb'


def insert(table, rows):
    assert re.fullmatch('[a-z_]+', table) and rows
    columns = list(rows[0])
    assert all(list(row) == columns for row in rows), 'Inconsistent authored columns: ' + table
    names = ','.join(columns)
    return f'insert into public.{table}({names}) select {names} from jsonb_populate_recordset(null::public.{table},{jsql(rows)});'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_inputs(private, runtime_path, prerequisites_path, reference_path):
    packet = load(private / 'question-candidates.json')
    materials = load(private / 'authored-materials.json')
    allocation = load(private / 'allocation-proposal.json')
    acceptance = load(private / 'owner-local-integration-acceptance.json')
    frozen = {'question-candidates.json': QUESTION_SHA, 'authored-materials.json': MATERIAL_SHA, 'allocation-proposal.json': ALLOCATION_SHA}
    for name, digest in {**acceptance['files'], **frozen}.items():
        path = (private / name).resolve()
        require(path.is_relative_to(private) and sha(path.read_bytes()) == digest, 'Frozen input differs: ' + name)
    require(acceptance['counts'] == {'questions': 28, 'startingSnapshot': 6, 'practice': 22, 'guides': 6, 'optionalFeedbackTeacherTemplates': 2}, 'Exact owner-local scope required')
    require(bool(acceptance['ownerQuote'].strip()) and acceptance['publicationApproved'] is False and acceptance['productionWritesApproved'] is False and acceptance['humanSmeApproved'] is False, 'Local acceptance is not production or SME authority')
    sm = load(SOURCE_MAP)
    require(sm['sourceMapSha256'] == sha({k: v for k, v in sm.items() if k != 'sourceMapSha256'}), 'Source-map self-hash differs')
    topic = sm['firstOfficialTopic']
    require(topic['table'] == 21 and topic['title']['verbatim'].strip() == 'ԽՈՍՔԻ ՄԱՍԵՐ', 'Exact official Theme1 required')
    require([x['locator'] for x in topic['mandatoryOutcomes']] == [{'table': 21, 'row': 5, 'cell': 0, 'paragraphIndex': n} for n in (1, 2, 3)], 'Three unnumbered mandatory paragraphs required')
    require(all(x['printedIdentifier'] is None for x in topic['mandatoryOutcomes']) and len(topic['additionalOutcomes']) == 1 and topic['additionalOutcomes'][0]['locator'] == {'table': 21, 'row': 5, 'cell': 0, 'paragraphIndex': 5}, 'Mandatory/additional source boundary changed')
    require(sm['sources']['textbook']['sha256'] == BOOK_SHA and topic['printedNationalHReferences'] is None, 'Book/printed-reference boundary differs')
    require(len(packet['items']) == 28 and len({x['code'] for x in packet['items']}) == 28, 'Exact bounded28-version packet required')
    require([g['componentCode'] for g in materials['guides']] == COMPONENTS and len(materials['teacherTasks']) == 2, 'Six editorial guides/two private templates required')
    require(all(t['optional'] is True and t['definition']['schemaVersion'] == 'teacher-task-v1' and t['definition']['assessment'] == {'kind': 'feedback'} and t['definition']['response'] == {'kind': 'document', 'allowedFormats': ['pdf', 'docx']} for t in materials['teacherTasks']), 'Private optional feedback-only document templates required')
    codes = {x['code'] for x in packet['items']}
    diagnostic = allocation['startingBaseline']['candidateCodes']
    practice = allocation['practice']['candidateCodes']
    require(allocation['candidatePacketSha256'] == QUESTION_SHA and len(diagnostic) == len(set(diagnostic)) == 6 and len(practice) == len(set(practice)) == 22 and not set(diagnostic) & set(practice) and set(diagnostic) | set(practice) == codes, 'Exact disjoint6D/22P allocation required')
    require(collections.Counter(x['component'] for x in packet['items'] if x['code'] in diagnostic) == collections.Counter(COMPONENTS), 'One familiar diagnostic item per editorial component required')
    require(all(x['component'] in COMPONENTS and x['responseType'] in ('single_choice', 'typed_fields') and x['version'] == 1 and x['source']['textbookSha256'] == BOOK_SHA and all(5 <= n <= 14 for n in x['source']['printedPages']) for x in packet['items']), 'Unsupported item/source scope')
    require(collections.Counter(x['responseType'] for x in packet['items']) == {'single_choice': 27, 'typed_fields': 1}, 'Exact response-type scope differs')
    comparison = load(private / 'author-comparison.json')
    require(comparison['scope']['candidateSha256'] == QUESTION_SHA and comparison['scope']['materialsSha256'] == MATERIAL_SHA and comparison['scope']['applicablePriorItems'] == comparison['scope']['applicablePriorVersions'] == 0, 'Comparison not bound to this new-language packet')
    for name, field in [('catalogue-snapshot.json', 'catalogueSha256'), ('mapping-inventory.json', 'mappingInventorySha256')]:
        require(sha((private / name).read_bytes()) == comparison['scope'][field], 'Compared metadata differs: ' + name)
    runtime, prereq, reference = load(runtime_path), load(prerequisites_path), load(reference_path)
    require(prereq['sha256'] == sha({k: v for k, v in prereq.items() if k != 'sha256'}) and prereq['localOnly'] is True and prereq['productionAuthorized'] is False, 'Hash-bound local registry prerequisites required')
    require(set(prereq['tables']) == set(PREREQUISITE_TABLES), 'Only explicit registry prerequisite tables may be inserted')
    require(runtime['localOnly'] is True and runtime['productionAuthorized'] is False and runtime['policyContract'] == 'haiedu-assessment-policy-v5' and set(runtime['responseTypes']) == {'single_choice', 'typed_fields'} and runtime['responseCapabilities'] == {'typed_fields': 'haiedu-typed-fields-v1'}, 'Exact local response contracts required')
    require(runtime['localSessionGuard'] == {'setting': LOCAL_SETTING, 'value': LOCAL_MARKER}, 'Owned-local marker differs')
    require(runtime['runtimeId'] == reference['runtimeReference']['id'] and reference['academic']['status'] == 'active', 'Existing runtime/academic identity differs')
    required = {'supabase/functions/_shared/typed-fields.mjs', 'supabase/functions/_shared/assessment-policy.mjs', 'supabase/functions/submit-answer/index.ts', 'supabase/functions/get-session-item/index.ts', 'supabase/functions/manage-content-quality/index.ts', 'supabase/migrations/20261020140928_sprint_16_1b_typed_fields.sql'}
    require(required <= runtime['sourceFiles'].keys() and re.fullmatch('[a-f0-9]{40}', runtime['sourceCommit']), 'Current typed/policy/serving/QA source hashes required')
    for name, digest in runtime['sourceFiles'].items():
        path = (ROOT / name).resolve()
        require(path.is_relative_to(ROOT) and sha(path.read_bytes()) == digest, 'Local runtime source drift: ' + name)
        content = subprocess.check_output(['git', 'show', runtime['sourceCommit'] + ':' + name], cwd=ROOT)
        require(sha(content) == digest, 'Declared source commit differs: ' + name)
    return packet, materials, allocation, acceptance, sm, runtime, prereq, reference


def build(private, output, runtime_path, prerequisites_path, reference_path, *, local_only=False):
    require(local_only, 'Only explicit --local-only compilation is supported; no production mode exists')
    private, output = private.resolve(), output.resolve()
    require(not private.is_relative_to(ROOT) and output == private / 'integration-preparation', 'Restricted inputs/outputs must stay in the designated private directory')
    packet, materials, allocation, acceptance, sm, runtime, prereq, reference = validate_inputs(private, runtime_path, prerequisites_path, reference_path)
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp_path = output / 'prepared-at.json'
    if not stamp_path.exists():
        save(stamp_path, {'preparedAt': datetime.now(timezone.utc).isoformat(), 'scope': 'owned-local-only inactive compilation'})
    stamp = load(stamp_path)['preparedAt']
    pid = prereq['ids']
    ids = {'namespace': NAMESPACE, 'subject': uid('subject:armenian'), 'programme': uid('programme'), 'grade': pid['grade'], 'framework': pid['framework'],
           'unit': uid('unit'), 'release': uid('release'), 'reconciliation': uid('reconciliation'), 'textbook': uid('textbook'),
           'sourceDocuments': {'framework': pid['frameworkSource'], 'standard': uid('source:standard:44n-52n'), 'programme': uid('source:programme:37n-51n')},
           'skills': {c: uid('skill:' + c) for c in COMPONENTS}, 'forms': {'DA': uid('form:DA')},
           'pools': {m: uid('pool:' + m) for m in ('diagnostic', 'practice')}, 'blueprints': {m: uid('blueprint:' + m) for m in ('diagnostic', 'practice')},
           'model': uid('model'), 'runtime': runtime['runtimeId'], 'runtimeBinding': uid('runtime-binding'),
           'unconfiguredMastery': {k: uid('unconfigured-mastery:' + k) for k in ('pool', 'blueprint')}}
    subject, programme, grade, unit, release, recon = (ids[k] for k in ('subject', 'programme', 'grade', 'unit', 'release', 'reconciliation'))
    docs = ids['sourceDocuments']
    tables = collections.OrderedDict()
    def add(table, **row):
        tables.setdefault(table, []).append(row)
    add('subjects', id=subject, code='armenian', name_hy='Հայոց լեզու', name_en='Armenian Language', status='draft')
    for key, source_key, source_kind, hy, en in [
        ('subjectStandard', 'standard', 'subject_standard', 'Հայոց լեզվի առարկայական չափորոշիչ․ 7-րդ դասարանի կիրառություն', 'Armenian Language subject standard, Grade7 applicability'),
        ('programme', 'programme', 'grade_programme', 'Հայոց լեզվի 7-րդ դասարանի ծրագիր', 'Armenian Language Grade7 programme')]:
        source = sm['sources'][key]
        add('curriculum_source_documents', id=docs[source_key], source_key='am_armenian7_' + source_key + '_2026', authority_id=pid['ministryAuthority'],
            source_class='normative', document_type=source_kind, subject_id=subject, grade_id=grade if source_kind == 'grade_programme' else None,
            title_hy=hy, title_en=en, legal_identifier='N ' + source['baseAct']['number'], current_amendment_identifier='N ' + source['replacementAct']['number'],
            version_label='Current appendix replaced ' + source['replacementAct']['adopted'], official_url=source['currentActUrl'], adopted_on=source['baseAct']['adopted'],
            current_revision_published_on=source['replacementAct']['published'], effective_from=source['replacementAct']['effective'], effective_to=None,
            revision_status='current', verification_status='verified', supersedes_document_id=None, verified_at=stamp, verified_by=None,
            notes='Official appendix SHA256 ' + source['annexSha256'] + '. Armenian Language Grade7 only; Literature is separate. Local source registration, no human SME or attainment claim.')
    add('subject_programs', id=programme, curriculum_framework_id=ids['framework'], subject_id=subject, grade_id=grade, version_label='Հայոց լեզու 7 · N37-Ն / N51-Ն, 2026', source_url=sm['sources']['programme']['currentActUrl'], effective_from='2026-08-14', status='draft')
    add('subject_program_source_bindings', subject_program_id=programme, framework_document_id=docs['framework'], subject_standard_document_id=docs['standard'], programme_document_id=docs['programme'], applicability_status='governing', fixture_reason=None, reviewed_at=stamp, reviewed_by=None, notes='New formal Armenian Language programme; existing subject/navigation fixtures are neither reused nor promoted. Owned local rehearsal only.')
    book = sm['sources']['textbook']
    add('textbooks', id=ids['textbook'], subject_id=subject, grade_id=grade, title='Հայոց լեզու 7', authors=', '.join(book['authors']), publisher=book['publisher'], publication_year=book['year'], edition='2023; supplied PDF SHA256 ' + BOOK_SHA, isbn=book['isbn'], status='draft')
    title = 'Հայոց լեզու 7. Խոսքի մասեր'
    add('units', id=unit, subject_program_id=programme, code=CODE, title_hy=title, title_en='Armenian Language7. Parts of speech', sequence_order=1, status='draft')
    topic_id = uid('topic:programme-theme1')
    add('topics', id=topic_id, unit_id=unit, code=CODE + '-T1', title_hy='Խոսքի մասեր', title_en='Parts of speech', sequence_order=1, status='draft')
    frozen = {name: sha((private / name).read_bytes()) for name in ['question-candidates.json', 'authored-materials.json', 'allocation-proposal.json', 'author-comparison.json', 'owner-local-integration-acceptance.json', 'catalogue-snapshot.json', 'mapping-inventory.json']}
    frozen.update({str(runtime_path): sha(runtime_path.read_bytes()), str(prerequisites_path): sha(prerequisites_path.read_bytes()), str(reference_path): sha(reference_path.read_bytes()), str(SOURCE_MAP): sha(SOURCE_MAP.read_bytes())})
    snapshot = {'schemaVersion': 'haiedu-armenian7-local-source-snapshot-v1', 'scope': 'Official Theme1 Parts of Speech pp10–14, Grammar pp5–9 prerequisite only; NounTheme2 not expanded.',
                'sources': sm['sources'], 'firstOfficialTopic': sm['firstOfficialTopic'], 'subjectStandardAlignment': sm['subjectStandardAlignment'], 'nationalAlignment': sm['nationalAlignment'],
                'sourceMapSha256': sm['sourceMapSha256'], 'sourceMapFileSha256': sha(SOURCE_MAP.read_bytes()), 'localOnly': True, 'productionAuthorized': False,
                'wholeThemeAttainment': False, 'humanSmeApproved': False, 'recordings': 'deferred', 'masteryReview': 'unconfigured',
                'componentCodesAreEditorial': True, 'startingCheck': {'forms': 1, 'itemsPerForm': 6, 'onePerEditorialComponent': True, 'completionOnly': True, 'unseenQualification': False}}
    add('curriculum_reconciliation_runs', id=recon, reconciliation_key='armenian7_unit01_local_20261203', subject_program_id=programme, unit_id=unit, framework_document_id=docs['framework'], subject_standard_document_id=docs['standard'], programme_document_id=docs['programme'], status='complete', source_snapshot=snapshot, completed_at=stamp, reviewed_by=None, notes='Technical scoped source alignment only; human production/oral/autonomy dimensions remain unassessed.')
    add('curriculum_releases', id=release, release_key='armenian7_unit01_owned_local_v1', subject_program_id=programme, release_number=1, version_label='Հայոց լեզու 7. Խոսքի մասեր · տեղային նախագիծ', status='draft', provenance_quality='exact', reconciliation_id=recon, predecessor_release_id=None, source_snapshot=snapshot, content_fingerprint=sha({'questions': packet, 'materials': materials, 'allocation': allocation}), activated_at=None, activated_by=None, notes='Owned local candidate only. No production publication authority, learner reset, predecessor/supersession or official school marks.')
    add('curriculum_release_units', curriculum_release_id=release, unit_id=unit, unit_code_snapshot=CODE, title_hy_snapshot=title, title_en_snapshot='Armenian Language7. Parts of speech', sequence_order_snapshot=1)
    add('curriculum_release_reconciliations', curriculum_release_id=release, reconciliation_id=recon, unit_id=unit)
    outcomes = {}
    for n, outcome in enumerate(sm['firstOfficialTopic']['mandatoryOutcomes'] + sm['firstOfficialTopic']['additionalOutcomes'], 1):
        paragraph = outcome['locator']['paragraphIndex']
        key = 'programme-t21-r5-c0-p' + str(paragraph)
        oid = uid('outcome:' + key)
        outcomes[key] = oid
        level = 'mandatory' if n <= 3 else 'additional'
        locator = 'DOCX.body.table[21].row[5].cell[0].paragraph[' + str(paragraph) + '] (zero-based)'
        note = js({'printedIdentifier': outcome['printedIdentifier'], 'editorialLocatorNotOfficialCode': key, 'coverage': 'partial components; human/recording dimensions not certified', 'printedHReferences': None, 'additionalHumanTemplateOnly': level == 'additional'})
        refs = ['Annex2.paragraph10(' + str(x) + ')' for x in ({1: [1, 9], 2: [2], 3: [33], 5: [32]}[paragraph])]
        standards = ['DOCX.body.table[2].row[19].cell[2]', 'DOCX.body.table[2].row[6].cell[2]']
        add('learning_outcomes', id=oid, topic_id=topic_id, official_code=None, statement_hy=outcome['verbatim'], statement_en=None, source_reference='N37-Ն / N51-Ն; Grade7 Theme1; ' + locator, sequence_order=n, status='draft', source_document_id=docs['programme'], source_locator=locator, requirement_level=level, source_transcription_notes=note)
        add('learning_outcome_normative_mappings', reconciliation_id=recon, learning_outcome_id=oid, disposition='new_official_outcome_missing', framework_references=refs, subject_standard_references=standards, mapping_notes=note)
        add('curriculum_release_outcomes', curriculum_release_id=release, learning_outcome_id=oid, source_document_id=docs['programme'], official_code_snapshot=None, statement_hy_snapshot=outcome['verbatim'], statement_en_snapshot=None, source_locator_snapshot=locator, requirement_level_snapshot=level, source_transcription_notes_snapshot=note, framework_references_snapshot=refs, subject_standard_references_snapshot=standards, mapping_notes_snapshot=note, sequence_order_snapshot=n)
    ids['outcomes'] = outcomes
    primary = {}
    textbook_blocks = collections.OrderedDict()
    for seq, g in enumerate(materials['guides'], 1):
        code = g['componentCode']
        sid = ids['skills'][code]
        links = [outcomes['programme-t21-r5-c0-p' + str(t['paragraphIndex'])] for t in g['programmeTrace']]
        require(all(t['paragraphIndex'] in (1, 2, 3) for t in g['programmeTrace']), 'Additional outcome must not become automatic required skill evidence')
        primary[code] = links[0]
        rationale = 'Editorial teaching component, not an official lesson/outcome; partial support only. Grammar prerequisites are not a new official theme. Oral/listening/autonomy and full production are not automatically assessed.'
        add('skills', id=sid, subject_id=subject, grade_id=grade, code=code, name_hy=g['definition']['title'], name_en=None, description_hy=None, description_en=rationale, layer='application', sequence_order=seq, status='draft')
        mapping = [{'learningOutcomeId': oid, 'mappingType': 'derived_supporting', 'rationale': rationale} for oid in links]
        add('curriculum_release_skills', curriculum_release_id=release, skill_id=sid, skill_code_snapshot=code, name_hy_snapshot=g['definition']['title'], name_en_snapshot=None, description_hy_snapshot=None, description_en_snapshot=rationale, layer_snapshot='application', sequence_order_snapshot=seq, disposition_snapshot='partial_mandatory_scope', rationale_snapshot=rationale, outcome_mapping_snapshot=mapping)
        add('skill_curriculum_reconciliations', reconciliation_id=recon, skill_id=sid, disposition='new_official_outcome_missing', rationale=rationale)
        for oid in links:
            add('skill_outcome_curriculum_mappings', reconciliation_id=recon, skill_id=sid, learning_outcome_id=oid, mapping_type='derived_supporting', rationale=rationale)
            add('skill_outcomes', skill_id=sid, learning_outcome_id=oid)
            pages = g['definition']['source']['printedPages']
            section = 'Քերականություն՝ նախապայման' if seq <= 3 else 'Խոսքի մասեր'
            block_pages = [5, 9] if seq <= 3 else [10, 14]
            require(all(block_pages[0] <= p <= block_pages[1] for p in pages), 'Guide pages cross literal textbook blocks')
            # The existing unique key is textbook/outcome/section, not editorial
            # component. Aggregate support inside the actual two book blocks.
            block = textbook_blocks.setdefault((section, oid), {'printedBlockPages': block_pages, 'pages': set(), 'componentSources': []})
            block['pages'].update(pages)
            block['componentSources'].append({'componentCode': code, 'printedPages': pages})
    for (section, oid), block in textbook_blocks.items():
        notes = {'literalBlockPrintedPages': block['printedBlockPages'], 'contributingEditorialComponents': block['componentSources'],
                 'coverage': 'Partial guide-supported source pages only; editorial components are not new official textbook sections or complete outcome attainment.'}
        add('textbook_mappings', id=uid('textbook-mapping:' + section + ':' + oid), textbook_id=ids['textbook'], learning_outcome_id=oid, section_label=section,
            start_page=min(block['pages']), end_page=max(block['pages']), notes=js(notes))
    require(len({(x['textbook_id'], x['learning_outcome_id'], x['section_label']) for x in tables['textbook_mappings']}) == len(tables['textbook_mappings']), 'Duplicate actual textbook block/outcome mapping')
    diagnostic = set(allocation['startingBaseline']['candidateCodes'])
    attachments, item_ids = [], {}
    for item in packet['items']:
        code, component = item['code'], item['component']
        mode = 'diagnostic' if code in diagnostic else 'practice'
        evidence = 'core_understanding' if mode == 'diagnostic' else 'application'
        iid, fid, tid, vid = [uid(k + ':' + code) for k in ('item', 'family', 'template', 'version')]
        rationale = 'Familiar allocated ' + mode + '; no protected/unseen/independent reasoning qualification. ' + item['comparison']['disposition']
        add('item_families', id=fid, skill_id=ids['skills'][component], code=code + '-F1', name_hy=code, description=rationale, metadata={'sourceUnit': CODE, 'source': item['source'], 'semanticComparison': item['comparison'], 'localOnly': True, 'allocatedPurpose': mode, 'independentAssessmentClaimed': False})
        add('item_templates', id=tid, item_family_id=fid, code=code + '-T1', template_kind='fixed', template_version=1, generation_config={'authoringProfileVersion': 'haiedu-evidence-blueprint-v1', 'evidenceBlueprintPolicy': 'distinct-purpose-v1', 'requiredEvidencePurposes': [evidence], 'enforceUniqueEvidencePurposes': True, 'misconceptionMappingPolicy': 'review_notes_only'}, status='draft')
        add('item_family_curriculum_reconciliations', reconciliation_id=recon, item_family_id=fid, primary_learning_outcome_id=primary[component], disposition='new_official_outcome_missing', mapping_type='derived_supporting', rationale=rationale)
        add('curriculum_release_item_families', curriculum_release_id=release, item_family_id=fid, skill_id=ids['skills'][component], family_code_snapshot=code + '-F1', name_hy_snapshot=code, description_snapshot=rationale, primary_learning_outcome_id=primary[component], disposition_snapshot='new_official_outcome_missing', mapping_type_snapshot='derived_supporting', rationale_snapshot=rationale)
        config = {'authoringProfileVersion': 'haiedu-evidence-blueprint-v1', 'evidencePurpose': evidence, 'sprint11dBucket': mode, 'shuffleOptions': True, 'sourceProvenance': item['source'], 'targetSpan': item['targetSpan'], 'hint': item['hint'], 'feedback': item['feedback'], 'authoringReview': {'schemaVersion': 'haiedu-authoring-review-v1', 'snapshotVersion': 1}}
        if item['responseType'] == 'typed_fields':
            require(item['definition']['schemaVersion'] == item['key']['schemaVersion'] == 'haiedu-typed-fields-v1', 'Typed contract differs')
            config['responseDefinition'] = item['definition']
        stimulus = {'kind': 'text', 'schemaVersion': 'haiedu-text-v1', 'content': item['stimulus'], 'locale': 'hy'} if item['stimulus'] is not None else {}
        add('items', id=iid, skill_id=ids['skills'][component], item_type=item['responseType'], prompt_hy=item['prompt'], prompt_en=None, stimulus=stimulus, difficulty=2, config=config, status='draft', code=code, difficulty_band='core', item_family=evidence, source_reference=js(item['source']), validation_state='provisional_no_sme_review', review_status='needs_review', version_no=1, item_template_id=tid, variant_key='authored_v1', variant_seed=None, variant_parameters={}, variant_fingerprint=None)
        for position, option in enumerate(item.get('options', []), 1):
            add('item_options', id=uid('option:' + code + ':' + option['id']), item_id=iid, option_key=option['id'], content_hy=option['text'], content_en=None, display_order=position)
        answer = item['key']['value'] if item['responseType'] == 'single_choice' else item['key']
        add('item_answer_keys', item_id=iid, answer=answer, tolerance=None, canonical_unit=None, accepted_units=[], feedback_code=None)
        add('item_curriculum_scopes', id=uid('scope:' + code), item_id=iid, subject_program_id=programme, unit_id=unit, is_primary=True)
        if mode == 'practice':
            g = next(g for g in materials['guides'] if g['componentCode'] == component)
            gd = g['definition']
            add('item_template_remediation_guides', id=uid('remediation:' + code), item_template_id=tid, trigger_error_code=None, guide_version=1, title_hy=gd['title'], strategy_hy=item['hint'], hint_1_hy=item['hint'], hint_2_hy=gd['text'], worked_example_hy=gd['workedExample'], allowed_parameter_keys=[], status='draft', metadata={'sourceMaterial': g['code'], 'scope': CODE, 'localOnly': True, 'basis': 'Unchanged authored hint and matching teaching guide; no live AI'})
        attachments.append({'itemId': iid, 'versionId': vid, 'context': {'schemaVersion': 'haiedu-authoring-review-v1', 'itemCode': code, 'version': 1, 'hint': item['hint'], 'feedback': item['feedback'], 'profile': {'family': item['comparison']['disposition'], 'requiredDemand': item['role'], 'evidencePurpose': evidence}, 'textbookSource': item['source'], 'sourceComparison': item['comparison'], 'optionFeedback': {x['id']: x.get('feedback') for x in item.get('options', [])}, 'authoredPurpose': item['purpose'], 'allocatedPurpose': mode}})
        item_ids[code] = {'item': iid, 'family': fid, 'template': tid, 'version': vid, 'skill': ids['skills'][component], 'purpose': mode, 'form': 'DA' if mode == 'diagnostic' else None}
    ids['items'] = item_ids
    ids['materials'] = {g['code']: uid('material:' + g['code']) for g in materials['guides']}
    for seq, g in enumerate(materials['guides'], 1):
        add('unit_material_versions', id=ids['materials'][g['code']], subject_program_id=programme, curriculum_release_id=release, unit_id=unit, material_key=g['code'], kind='guide', version_no=1, sequence_order=seq, definition=g['definition'], review_package={'sourceReference': js(g['definition']['source']), 'comparisonReference': frozen['author-comparison.json'], 'coverageLimit': g['coverageLimit'], 'componentIsEditorial': True, 'localOnly': True, 'humanSmeApproved': False}, fingerprint='', status='draft', qa={}, created_by=None, reviewed_by=None, reviewed_at=None)
    governance = {'emptyMasteryPlaceholderRequired': True, 'basis': 'Current baseline/schema.sql guard_curriculum_release, required practice/diagnostic/mastery_check blueprint per unit; no policy or items implied.', 'masteryConfigured': False, 'reviewConfigured': False}
    registration = {'schemaVersion': 'haiedu-armenian7-unit1-local-registration-v1', 'namespace': NAMESPACE, 'ids': ids, 'tables': tables, 'versionAttachments': attachments, 'counts': {t: len(r) for t, r in tables.items()},
                    'practiceItems': 22, 'diagnosticItems': 6, 'teacherTaskDefinitions': 2, 'sharedTaskSetOrAudioSourceFamilies': 0, 'registryPrerequisites': prereq,
                    'releaseGovernance': governance, 'localOnly': True, 'productionAuthorized': False, 'productionHistoryFreshnessVerified': False,
                    'localSessionGuard': {'setting': LOCAL_SETTING, 'value': LOCAL_MARKER}, 'approvalOrActivationIncluded': False,
                    'preservation': {'noUpdatesOrDeletes': True, 'allExistingPublicPrivateRows': True, 'expectedApplicationTables': APPLICATION_TABLES, 'frozenInputs': frozen, 'existingSubjectBanksReseeded': False},
                    'authority': {'ownerLocalIntegrationAcceptanceSha256': frozen['owner-local-integration-acceptance.json'], 'localIntegrationAccepted': True, 'publicationApproved': False, 'productionWritesApproved': False, 'humanSmeApproved': False}}
    registration['registrationSha256'] = sha(registration)
    proposal = configuration(registration, packet, allocation, runtime, reference, stamp)
    save(output / 'identity-plan.json', ids)
    save(output / 'registration.json', registration)
    save(output / 'configuration-proposal.json', proposal)
    save(output / 'optional-teacher-task-definitions.json', {'schemaVersion': 'haiedu-armenian7-private-teacher-templates-v1', 'ids': {k: ids[k] for k in ('subject', 'programme', 'unit', 'release')}, 'tasks': materials['teacherTasks'], 'status': 'Private import-ready teacher-created templates, not extended-text material; no teacher/task/assignment/submission rows created.', 'localOnly': True, 'productionAuthorized': False})
    compile_sql(output, registration, proposal)
    return registration, proposal


def configuration(registration, packet, allocation, runtime, reference, stamp):
    ids = registration['ids']
    delivered = list(ids['skills'].values())
    scope = {'subjectProgramId': ids['programme'], 'curriculumReleaseId': ids['release'], 'unitId': ids['unit']}
    common = {'schemaVersion': 'haiedu-assessment-policy-v5', 'version': 1, **scope, 'learningModelConfigurationId': ids['model'], 'academicMasteryPolicyId': reference['academic']['id'],
              'responseTypes': ['single_choice', 'typed_fields'], 'responseCapabilities': {'typed_fields': 'haiedu-typed-fields-v1'}, 'scoringStrategy': 'normalized-item-score-v1', 'itemWeight': 1}
    group = [{'key': 'language_components', 'label': 'Խոսքի մասեր․ ուսումնական բաղադրիչներ', 'skillIds': delivered}]
    policies = {
        'diagnostic': {**copy.deepcopy(common), 'policyKey': 'arm7-u01-learning-only-diagnostic-v1', 'mode': 'diagnostic', 'plannedQuestionCount': 6, 'hintsAllowed': False, 'baselineRequired': False, 'maximumCompletedBaselines': 1, 'questionCountBySkill': {s: 1 for s in delivered}, 'deliveredSkillIds': delivered, 'reportingGroups': group},
        'practice': {**copy.deepcopy(common), 'policyKey': 'arm7-u01-learning-only-practice-v1', 'mode': 'practice', 'plannedQuestionCount': 8, 'hintsAllowed': True, 'baselineRequired': True, 'deliveredSkillIds': delivered, 'reportingGroups': copy.deepcopy(group)}}
    baseline, academic = reference['baseline'], reference['academic']
    body = {k: copy.deepcopy(baseline['configuration'][k]) for k in ['hinting', 'mastery', 'practice', 'recentRecovery']}
    body['recommendation'] = {'corePolicy': copy.deepcopy(baseline['configuration']['recommendation']['corePolicy'])}
    body['assessmentPolicyContracts'] = list(policies.values())
    require(body['practice']['plannedSessionLength'] == 8, 'Named reference Practice behavior differs')
    authority = {'scope': 'Exact owner-accepted owned-local Armenian7 Unit1 rehearsal only', 'ownerLocalAcceptanceSha256': registration['authority']['ownerLocalIntegrationAcceptanceSha256'], 'productionApproval': False, 'humanSmeApproved': False, 'recordings': 'deferred'}
    tables = collections.OrderedDict(runtime_builds=[], learning_model_configurations=[{
        'id': ids['model'], 'model_key': 'armenian7_u01_owned_local_learning_only', 'version_label': 'Հայոց լեզու 7․ տեղային ուսումնական կազմաձև v1',
        'configuration_kind': 'candidate', 'reference_curriculum_release_id': ids['release'], 'source_commit': runtime['sourceCommit'], 'configuration': body,
        'deployment_manifest': {'scope': scope, 'authority': authority, 'baselineReference': {'id': baseline['id'], 'label': baseline['version_label'], 'fingerprint': baseline['snapshot_fingerprint']}, 'assessmentModes': ['diagnostic', 'practice'], 'masteryAndChapterReview': 'unconfigured', 'localOnly': True, 'productionAuthorized': False},
        'notes': 'Candidate only. Root local harness may insert a synthetic approved copy on FIRST insert under owned fixture authority; never update an immutable candidate. No production approval or Armenian empirical calibration.'}],
        learning_model_runtime_bindings=[{'id': ids['runtimeBinding'], 'binding_key': 'armenian7_u01_owned_local', 'curriculum_release_id': ids['release'], 'unit_code': CODE, 'learning_model_configuration_id': ids['model'], 'runtime_build_id': ids['runtime'], 'status': 'inactive', 'notes': 'Existing runtime identity locally seeded by root; source-contract match only, no fresh production deployed-equivalence claim.'}],
        assessment_pools=[], assessment_blueprints=[], assessment_pool_items=[], assessment_blueprint_items=[], assessment_forms=[], assessment_form_items=[], assessment_pool_curriculum_reconciliations=[])
    items = registration['tables']['items']
    for mode, policy in policies.items():
        members = [i for i in items if ids['items'][i['code']]['purpose'] == mode]
        pool, blueprint = ids['pools'][mode], ids['blueprints'][mode]
        tables['assessment_pools'].append({'id': pool, 'code': 'arm7_u01_' + mode, 'unit_code': CODE, 'purpose': mode, 'name': 'Հայոց լեզու 7․ ' + ('Սկզբնական ստուգում' if mode == 'diagnostic' else 'Վարժություններ'), 'is_protected': mode == 'diagnostic', 'status': 'draft', 'metadata': {'authority': authority, 'baselineScope': 'One familiar six-item snapshot, one/editorial component; completion at any score, not full official-outcome evidence.', 'protectedQualification': False, 'unseenQualification': False}})
        tables['assessment_blueprints'].append({'id': blueprint, 'blueprint_key': 'arm7_u01_' + mode, 'curriculum_release_id': ids['release'], 'unit_id': ids['unit'], 'assessment_pool_id': pool, 'purpose': mode, 'version_number': 1, 'status': 'draft', 'selection_policy_version': 'explicit-owned-local-learning-only-v1', 'configuration_snapshot': {'assessmentPolicy': policy, 'deliveryScope': {'authority': authority, 'assessmentModes': ['diagnostic', 'practice'], 'masteryAndReview': 'unconfigured'}}, 'item_set_fingerprint': sha([{'id': i['id'], 'code': i['code'], 'version': 1} for i in members])})
        for i in members:
            info = ids['items'][i['code']]
            tables['assessment_pool_items'].append({'pool_id': pool, 'item_id': i['id'], 'enabled': True})
            tables['assessment_blueprint_items'].append({'assessment_blueprint_id': blueprint, 'item_id': i['id'], 'item_code_snapshot': i['code'], 'item_version_snapshot': 1, 'item_template_id': i['item_template_id'], 'template_version_snapshot': 1, 'item_family_id': info['family'], 'variant_key_snapshot': i['variant_key'], 'variant_fingerprint_snapshot': i['variant_fingerprint']})
        tables['assessment_pool_curriculum_reconciliations'].append({'reconciliation_id': ids['reconciliation'], 'assessment_pool_id': pool, 'disposition': 'mapping_updated', 'enabled_item_count': len(members), 'covered_skill_count': len({i['skill_id'] for i in members}), 'covered_item_family_count': len(members), 'covered_learning_outcome_count': 1, 'rationale': 'Six editorial partial components; additional outcome only has an optional human template. Familiar completion-only snapshot and intentional Practice, no protected/unseen/whole-outcome qualification.'})
    form = ids['forms']['DA']
    members = [next(i for i in items if i['code'] == c) for c in allocation['startingBaseline']['candidateCodes']]
    tables['assessment_forms'].append({'id': form, 'pool_id': ids['pools']['diagnostic'], 'code': 'arm7_u01_da', 'name': 'Հայոց լեզու 7․ սկզբնական ստուգում', 'form_version': 1, 'status': 'draft', 'metadata': {'expectedQuestionCount': 6, 'actualQuestionCount': 6, 'scope': 'One familiar item per editorial component; completion only.', 'unseenQualification': False, 'protectedQualification': False, 'familiarLowStakesCompletionOnly': True}})
    for slot, i in enumerate(members, 1):
        tables['assessment_form_items'].append({'form_id': form, 'item_id': i['id'], 'slot_order': slot, 'metadata': {'scope': CODE, 'version': 1}})
    held = ids['unconfiguredMastery']
    tables['assessment_pools'].append({'id': held['pool'], 'code': 'arm7_u01_mastery_unconfigured', 'unit_code': CODE, 'purpose': 'mastery_check', 'name': 'Հայոց լեզու 7․ յուրացման ստուգումը կազմաձևված չէ', 'is_protected': True, 'status': 'draft', 'metadata': {'available': False, 'scope': 'Empty existing-governance placeholder only; no items, forms, policy or qualification.'}})
    tables['assessment_blueprints'].append({'id': held['blueprint'], 'blueprint_key': 'arm7_u01_mastery_unconfigured', 'curriculum_release_id': ids['release'], 'unit_id': ids['unit'], 'assessment_pool_id': held['pool'], 'purpose': 'mastery_check', 'version_number': 1, 'status': 'draft', 'selection_policy_version': 'unconfigured-learning-only-v1', 'configuration_snapshot': {'wholeUnitMasteryAvailable': False, 'reason': 'Structural release governance only; no Mastery contract, items or policy.'}, 'item_set_fingerprint': sha([])})
    practice_counts = {c: sum(i['component'] == c and i['code'] in allocation['practice']['candidateCodes'] for i in packet['items']) for c in COMPONENTS}
    proposal = {'schemaVersion': 'haiedu-armenian7-local-learning-configuration-v1', 'ids': ids, 'scope': scope, 'tables': tables, 'policies': policies, 'counts': {t: len(r) for t, r in tables.items()}, 'completeCandidateFormsPresent': True,
                'baselineReference': {'id': baseline['id'], 'version': baseline['version_label'], 'fingerprint': baseline['snapshot_fingerprint'], 'namedTechnicalReference': str(REFERENCE_METADATA), 'copiedFields': ['hinting', 'mastery', 'practice', 'recentRecovery', 'recommendation.corePolicy'], 'legacyDiagnosticAndMasterySettingsCopied': False, 'newSubjectCalibrationClaimed': False},
                'academicReference': {'id': academic['id'], 'role': 'Existing active lifecycle identity only; no Mastery/Review policy, threshold or attempt budget configured.'},
                'runtimeReference': {'id': ids['runtime'], 'newBuildInserted': False, 'sourceCommit': runtime['sourceCommit'], 'sourceFiles': runtime['sourceFiles'], 'localSourceContractsMatched': True, 'sqlGradingVerified': runtime['sqlGradingVerified'], 'freshProductionEquivalenceClaimed': False},
                'releaseGovernance': registration['releaseGovernance'], 'practiceItemsPerComponent': practice_counts,
                'practiceExposureLimit': 'Current unchanged runtime cycles the selected skill finite bank to fill max8. S01/S04 each have one Practice candidate; repeated presentation is familiar practice, not new independent evidence. No quota padding.',
                'localHarnessInstructions': {'configuration': 'Do not import candidate then promote it. Insert an explicitly synthetic owned-local approved COPY on FIRST insert if required for runtime exercise; retain candidate proposal unchanged.', 'activation': 'Root-owned finite local procedure only. No activation SQL emitted here.', 'teacherTasks': 'Two optional private teacher-created templates only; no extended-text material or precreated/assigned task.'},
                'localOnly': True, 'productionAuthorized': False, 'productionTouched': False, 'authority': authority}
    proposal['proposalSha256'] = sha(proposal)
    return proposal


def compile_sql(output, registration, proposal):
    """Insert new inactive content only, preserving every existing application row."""
    tables, ids = registration['tables'], registration['ids']
    combined = {**tables, **proposal['tables']}
    predicates = {}
    for table, rows in combined.items():
        if not rows:
            continue
        key = next(k for k in ('id', 'curriculum_release_id', 'reconciliation_id', 'item_id', 'skill_id', 'subject_program_id', 'pool_id', 'assessment_blueprint_id', 'form_id') if k in rows[0])
        predicates['public.' + table] = key + ' not in (' + ','.join(lit(x) for x in sorted({r[key] for r in rows})) + ')'
    itemids = [i['id'] for i in tables['items']]
    predicates['public.item_versions'] = 'item_id not in (' + ','.join(map(lit, itemids)) + ')'
    predicates['public.remediation_guide_versions'] = "not(guide_scope='template' and guide_source_id in (" + ','.join(lit(g['id']) for g in tables['item_template_remediation_guides']) + '))'
    predicates['public.unit_material_events'] = 'material_version_id not in (' + ','.join(map(lit, ids['materials'].values())) + ')'
    extra = itemids + list(ids['pools'].values()) + list(ids['forms'].values()) + [ids['unconfiguredMastery']['pool']]
    predicates['private.mastery_form_serialization_fences'] = 'entity_id not in (' + ','.join(map(lit, extra)) + ')'
    prereq = registration['registryPrerequisites']['tables']
    registry_predicates = ''
    for table in PREREQUISITE_TABLES:
        # Missing prerequisite IDs may be excluded as NEW rows. Existing
        # prerequisite IDs remain in the full before/after preservation digest.
        rows = prereq[table]
        registry_predicates += "select string_agg(quote_literal(v->>'id'),',') into missing_ids from jsonb_array_elements(" + jsql(rows) + ") v where not exists(select 1 from public." + table + " a where a.id=(v->>'id')::uuid);"
        registry_predicates += "if missing_ids is not null then preserve_predicates:=preserve_predicates||jsonb_build_object(" + lit('public.' + table) + ",coalesce(preserve_predicates->>" + lit('public.' + table) + ",'true')||' and id not in ('||missing_ids||')');end if;"
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for t in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop preserve_predicate:=coalesce(preserve_predicates->>(t.schemaname||'.'||t.tablename),'true');execute format(" + lit(aggregate) + ",t.schemaname,t.tablename,preserve_predicate) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',t.schemaname,'table',t.tablename,'state',state));end loop;"
    def transaction(body, name):
        guard = "if current_setting(" + lit(LOCAL_SETTING) + ",true) is distinct from " + lit(LOCAL_MARKER) + " then raise exception 'owned_local_only_rehearsal_context_required';end if;"
        guard += "if (select count(*) from pg_tables where schemaname in('public','private'))<>" + str(APPLICATION_TABLES) + " then raise exception 'current_application_schema_required';end if;"
        sql = "begin;\n-- OWNED LOCAL FIXTURE ONLY. NOT AUTHORIZED FOR PRODUCTION. Compiler does not set its own marker.\nset local lock_timeout='5s';set local statement_timeout='90s';\n"
        sql += "do $preservation$ declare t record;preserve_predicate text;missing_ids text;preserve_predicates jsonb:=" + jsql(predicates) + ";state jsonb;inventory jsonb:='[]';before_rows jsonb;begin " + guard + registry_predicates + capture + 'before_rows:=inventory;' + '\n'.join(body) + "inventory:='[]';" + capture + "if inventory is distinct from before_rows then raise exception 'preexisting_application_rows_changed';end if;end $preservation$;\ncommit;\n"
        target = output / 'sql' / (name + '.sql')
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        target.write_text(sql)
        target.chmod(0o600)
        return {'name': name, 'sha256': sha(sql.encode()), 'bytes': len(sql.encode())}
    registry_body = []
    for table in PREREQUISITE_TABLES:
        for row in prereq[table]:
            registry_body.append("if exists(select 1 from public." + table + " where id=" + lit(row['id']) + "::uuid and not(to_jsonb(" + table + ") @> " + jsql(row) + ")) then raise exception 'registry_prerequisite_changed:" + table + "';end if;")
            columns = ','.join(row)
            registry_body.append('insert into public.' + table + '(' + columns + ') select ' + columns + ' from jsonb_populate_record(null::public.' + table + ',' + jsql(row) + ') r where not exists(select 1 from public.' + table + ' actual where actual.id=r.id);')
    index = [transaction(registry_body, '000-registry-prerequisites')]
    skeleton = ['subjects', 'curriculum_source_documents', 'subject_programs', 'subject_program_source_bindings', 'textbooks', 'units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    collision = "if exists(select 1 from public.subjects where code='armenian') or exists(select 1 from public.units where code=" + lit(CODE) + ") or exists(select 1 from public.subject_programs where id=" + lit(ids['programme']) + ") then raise exception 'new_armenian_curriculum_identity_collision';end if;"
    index.append(transaction([collision] + [insert(t, tables[t]) for t in skeleton], '001-curriculum-skeleton'))
    for purpose, prefix in [('practice', '010-items-'), ('diagnostic', '011-starting-check-')]:
        selected = [i for i in tables['items'] if ids['items'][i['code']]['purpose'] == purpose]
        for start in range(0, len(selected), 10):
            batch = selected[start:start + 10]
            iids = {i['id'] for i in batch}
            tids = {i['item_template_id'] for i in batch}
            fids = {ids['items'][i['code']]['family'] for i in batch}
            subsets = {t: [r for r in tables[t] if r[key] in values] for t, key, values in [
                ('item_families', 'id', fids), ('item_templates', 'id', tids), ('item_family_curriculum_reconciliations', 'item_family_id', fids), ('curriculum_release_item_families', 'item_family_id', fids),
                ('items', 'id', iids), ('item_options', 'item_id', iids), ('item_answer_keys', 'item_id', iids), ('item_curriculum_scopes', 'item_id', iids)]}
            attachments = [a for a in registration['versionAttachments'] if a['itemId'] in iids]
            body = [insert(t, rows) for t, rows in subsets.items() if rows]
            body.append("insert into public.item_versions(id,item_id,version_no,snapshot,change_summary) select (v->>'versionId')::uuid,(v->>'itemId')::uuid,1,private.current_item_version_snapshot((v->>'itemId')::uuid)||jsonb_build_object('authoringReview',v->'context'),'Initial immutable owned-local candidate; production approval absent' from jsonb_array_elements(" + jsql(attachments) + ') v;')
            index.append(transaction(body, prefix + str(start // 10 + 1).zfill(2)))
    index.append(transaction([insert(t, tables[t]) for t in ['unit_material_versions', 'item_template_remediation_guides']], '020-guides'))
    save(output / 'sql-index.json', index)
    save(output / 'preservation-exclusions.json', {'predicatesForExactNewRows': predicates, 'registryExistingIdsRemainPreserved': True, 'allPublicPrivateTables': True, 'learnerFenceExceptionsAllowed': False, 'configurationSqlEmitted': False, 'reason': 'Candidate immutable model must not be inserted then promoted; root seeds an explicitly synthetic approved COPY on first local insert.'})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private-input', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--runtime-proof', type=Path)
    parser.add_argument('--prerequisites', type=Path)
    parser.add_argument('--reference-metadata', type=Path, default=REFERENCE_METADATA)
    parser.add_argument('--local-only', action='store_true')
    args = parser.parse_args()
    if not args.local_only:
        parser.error('Explicit --local-only is required; no production mode exists')
    private = args.private_input.resolve()
    output = args.output or private / 'integration-preparation'
    registration, proposal = build(private, output, args.runtime_proof or private / 'local-runtime-proof.json', args.prerequisites or private / 'local-prerequisites.json', args.reference_metadata, local_only=args.local_only)
    print(js({'compiledOnly': True, 'localOnly': True, 'registrationSha256': registration['registrationSha256'], 'proposalSha256': proposal['proposalSha256'], 'questions': 28, 'diagnostic': 6, 'practice': 22, 'guides': 6, 'productionAuthorized': False, 'approvalOrActivationIncluded': False}))


if __name__ == '__main__':
    main()
