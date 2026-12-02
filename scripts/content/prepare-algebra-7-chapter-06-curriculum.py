#!/usr/bin/env python3
"""Compile an append-only, inactive Algebra7 Chapter6 content registration.

No database, network, credentials, approval or activation. Reuse the registered
formal Algebra programme, sources, textbook and deployed runtime; preserve every
pre-existing row. --local-only emits session-fenced owned-fixture SQL without
claiming current production history. Restricted inputs and generated SQL remain outside Git.
"""
import argparse
import collections
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import uuid

ROOT = Path(__file__).resolve().parents[2]
NAMESPACE = 'https://www.haiedu.am/algebra7/chapter06/draft/20261202/'
CODE = 'ALG7-U06'
SUBJECT = '3271c819-f194-5db8-8286-9899418887b0'
PROGRAMME = '6a0103b3-2eb9-5e89-8aaa-fd60469e7d37'
RUNTIME = 'dedd5829-51f9-5fc1-a9ca-c109218d644a'
LOCAL_SETTING = 'haiedu.owned_local_content_rehearsal'
LOCAL_MARKER = 'ALG7-U06:20261202'
PRIOR_QUESTION_VERSIONS = 332
FRESHNESS_MAX_AGE_SECONDS = 24 * 60 * 60
LESSON_BOUNDS = {
    '6.1': ([142, 144], [494, 503]), '6.2': ([145, 146], [504, 510]),
    '6.3': ([147, 149], [511, 517]), '6.4': ([150, 151], [518, 522]),
    '6.5': ([152, 153], [523, 528]), '6.6': ([154, 155], [529, 536]),
    '6.7': ([156, 157], [537, 544]), '6.8': ([158, 159], [545, 549]),
}
OFFICIAL_OUTCOME_HY = 'Կիրառի կրճատ բազմապատկման բանաձևերը։'

def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else js(value).encode()).hexdigest()


def uid(key):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, NAMESPACE + key))


def lit(value):
    return "'" + str(value).replace("'", "''") + "'"


def jsql(value):
    return lit(js(value)) + '::jsonb'


def insert(table, rows):
    assert re.fullmatch('[a-z_]+', table) and rows
    columns = list(rows[0])
    assert all(list(row) == columns for row in rows)
    names = ','.join(columns)
    return f'insert into public.{table}({names}) select {names} from jsonb_populate_recordset(null::public.{table},{jsql(rows)});'


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    path.chmod(0o600)


def load(path):
    return json.loads(path.read_text())


def comparison_freshness(private, comparison, local_only):
    """Validate evidence without querying a service or changing the comparison.

    Production-preparation requires comparison.historyFreshnessPending=false and
    comparison.productionFreshnessEvidence={"path": <private JSON path>,
    "sha256": <exact file SHA256>}. The referenced metadata-only production
    receipt must contain bankMetadata.{capturedAt,items,versions,versionsMatched,
    unmatchedCurrentItems,otherMappedEquivalentSkills,versionProof,
    productionTouched} and contentIntegrity.{items,currentContentMatchesKnownVersion,
    mismatchCount,productionTouched}. All332prior versions/current contents must
    match, every versionProof.matchesKnownPrivate must be true, and the capture
    must be timezone-aware, no more than24hours old or5minutes in the future.

    --local-only retains the actual pending flag and bypasses only production
    freshness. Its SQL requires a separately set owned-fixture session marker.
    This function and its caller never acquire production authority.
    """
    pending = comparison['historyFreshnessPending']
    assert type(pending) is bool, 'Explicit comparison historyFreshnessPending required'
    if local_only:
        return {'historyFreshnessPending': pending,
                'productionFreshnessVerified': False, 'productionFreshnessEvidence': None}
    assert pending is False, 'Production history freshness pending; use --local-only for owned rehearsal'
    evidence = comparison.get('productionFreshnessEvidence')
    assert isinstance(evidence, dict) and set(('path', 'sha256')) <= evidence.keys(), 'ProductionFreshnessEvidence path/sha256 receipt required'
    receipt_path = Path(evidence['path'])
    receipt_path = (receipt_path if receipt_path.is_absolute() else private / receipt_path).resolve()
    assert receipt_path.is_relative_to(private), 'Production freshness receipt must remain in private input directory'
    assert sha(receipt_path.read_bytes()) == evidence['sha256'], 'Production freshness receipt changed'
    receipt = load(receipt_path)
    bank, current = receipt['bankMetadata'], receipt['contentIntegrity']
    assert bank.get('kind') == 'metadata-only-existing-algebra-bank-history', 'Metadata-only production bank receipt required'
    assert bank['productionTouched'] is False and current['productionTouched'] is False
    assert bank['items'] == bank['versions'] == bank['versionsMatched'] == PRIOR_QUESTION_VERSIONS, 'Prior history changed; refresh whole-bank review'
    assert bank['unmatchedCurrentItems'] == 0 and bank['otherMappedEquivalentSkills'] == [], 'Unreviewed bank or equivalent skill mapping'
    versions = bank['versionProof']
    assert len(versions) == len({v['id'] for v in versions}) == PRIOR_QUESTION_VERSIONS
    assert all(v['matchesKnownPrivate'] is True for v in versions), 'Historical version does not match compared private copy'
    assert current['items'] == current['currentContentMatchesKnownVersion'] == PRIOR_QUESTION_VERSIONS and current['mismatchCount'] == 0
    captured = datetime.fromisoformat(bank['capturedAt'].replace('Z', '+00:00'))
    assert captured.tzinfo is not None, 'Timezone-aware production freshness capture required'
    age = (datetime.now(timezone.utc) - captured).total_seconds()
    assert -300 <= age <= FRESHNESS_MAX_AGE_SECONDS, 'Production fingerprint receipt is stale or future-dated'
    return {'historyFreshnessPending': pending, 'productionFreshnessVerified': True,
            'productionFreshnessEvidence': {'path': str(receipt_path),
                'sha256': evidence['sha256'], 'capturedAt': bank['capturedAt'],
                'comparedPriorQuestionVersions': PRIOR_QUESTION_VERSIONS}}


def build(private, output, predecessor, diagnostics, *, local_only=False):
    private, output, predecessor = private.resolve(), output.resolve(), predecessor.resolve()
    assert not private.is_relative_to(ROOT) and not output.is_relative_to(ROOT)
    assert output.is_relative_to(private), 'Generated curriculum must remain within private input directory'
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    sm = load(private / 'chapter6-source-map.json')
    assert sha((private/'chapter6-source-map.json').read_bytes()) == sha((ROOT/'docs/content/algebra-7-chapter-06-source-map-20261202.json').read_bytes()), 'Full source map differs from tracked draft'
    assert sm['textbookLessonCount'] == sm['lessonSkillCount'] == 8 and sm['programmeSupplementCount'] == 0
    assert [l['section'] for l in sm['lessons']] == list(LESSON_BOUNDS), 'Eight literal source lessons required'
    for lesson in sm['lessons']:
        pages, exercises = LESSON_BOUNDS[lesson['section']]
        assert lesson['printedPages'] == pages and lesson['exerciseNumbers'] == exercises, 'Literal textbook lesson boundary changed'
        assert lesson['outcomeIds'] == ['programme-t4-r5']
    assert any(a['locator'] == {'table': 2, 'row': 4, 'cell': 2} for a in sm['subjectStandardAlignment']), 'Primary subject-standard t2r4c2 required'
    p = load(private / 'chapter6-practice.json')
    materials = load(private / 'guides-and-worked-tasks.json')
    comparison = load(private / 'candidate-comparison.json')
    for field, name in [('candidatePacketSha256','chapter6-practice.json'),('startingCheckPacketSha256','chapter6-starting-check.json'),('guidesAndTasksSha256','guides-and-worked-tasks.json')]:
        assert comparison[field] == sha((private/name).read_bytes()), 'Stale whole-bank comparison: '+name
    assert comparison['blockingContentDefects'] == []
    assert comparison['candidateItems'] == 64 and comparison['protectedAssessmentCandidatesQualified'] == 0
    assert len(comparison['corpusFilesSha256']) >= 15
    assert all(sha(Path(name).read_bytes()) == expected for name,expected in comparison['corpusFilesSha256'].items()), 'Compared corpus fingerprint changed'
    freshness = comparison_freshness(private, comparison, local_only)
    prepared_at = output / 'registration-prepared-at.json'
    if not prepared_at.exists():
        save(prepared_at, {'preparedAt':datetime.now(timezone.utc).isoformat(), 'scope':'local technical proposal compilation, not production/SME approval'})
    stamp = load(prepared_at)['preparedAt']
    previous = load(predecessor / 'curriculum/registration.json')
    assert previous['schemaVersion'] == 'haiedu-algebra7-chapter5-curriculum-registration-v1', 'Qualified Chapter5 predecessor required'
    assert previous['registrationSha256'] == sha({k:v for k,v in previous.items() if k != 'registrationSha256'}), 'Predecessor registration fingerprint changed'
    before = previous['ids']
    assert before['subject'] == SUBJECT and before['programme'] == PROGRAMME and before['runtime'] == RUNTIME
    assert p['officialSourceMapSha256'] == sha((private/'chapter6-source-map.json').read_bytes()), 'Source map fingerprint changed'
    assert len(p['items']) == 48, 'Exact bounded authored Practice manifest required; no quantity target authorizes padding'
    assert len(p['skills']) == len(materials['guides']) == len(materials['teacherTasks']) == 8
    assert [s['code'] for s in p['skills']] == [f'ALG7-U06-S{i:02d}' for i in range(1,9)] == sm['skillOrder']
    assert [(s['code'], s['lesson']) for s in p['skills']] == [(l['skillCode'], l['section']) for l in sm['lessons']], 'Skill order must preserve the eight literal source lessons'
    assert all(i['purpose'] == 'practice' for i in p['items'])
    assert {g['localSkill'] for g in materials['guides']} == set(s['code'] for s in p['skills'])
    assert {t['localSkill'] for t in materials['teacherTasks']} == set(s['code'] for s in p['skills'])
    assert all(t.get('optional') is True for t in materials['teacherTasks']), 'Teacher activities remain optional'
    assert all(t['definition']['assessment']['kind'] == 'feedback' and
               t['definition']['response']['kind'] == 'document' and
               set(t['definition']['response']['allowedFormats']) == {'pdf', 'docx'}
               for t in materials['teacherTasks']), 'Eight feedback-only document definitions required'
    runtime = load(private/'model-source-metadata.json')['runtimeReference']['id']
    assert str(uuid.UUID(runtime)) == runtime == before['runtime'] == RUNTIME, 'Reuse the exact existing reviewed runtime identity'
    subject, programme, grade, framework = (before[k] for k in ('subject','programme','grade','framework'))
    docs = before['sourceDocuments']; textbook = before['textbook']
    unit, release, recon = [uid(k) for k in ('unit','release','reconciliation')]
    ids = {'namespace':NAMESPACE, 'subject':subject, 'programme':programme, 'grade':grade, 'framework':framework,
        'unit':unit, 'release':release, 'reconciliation':recon, 'sourceDocuments':docs, 'textbook':textbook,
        'existingChapter1Release':before['existingChapter1Release'], 'existingChapter2Release':before['existingChapter2Release'], 'existingChapter3Release':before['existingChapter3Release'], 'existingChapter4Release':before['existingChapter4Release'], 'existingChapter5Release':before['release'], 'skills':{s['code']:uid('skill:'+s['code']) for s in p['skills']},
        'forms':{f:uid('form:'+f) for f in ('DA','DB')},
        'pools':{m:uid('pool:'+m) for m in ('practice','diagnostic')},
        'blueprints':{m:uid('blueprint:'+m) for m in ('practice','diagnostic')},
        'model':uid('model'), 'runtime':runtime, 'runtimeBinding':uid('runtime-binding')}
    title = 'Հանրահաշիվ. Գլուխ 6. ' + p['title']
    tables = collections.OrderedDict()
    def add(table, **row):
        tables.setdefault(table, []).append(row)
    add('units',id=unit,subject_program_id=programme,code=CODE,title_hy=title,title_en='Algebra. Chapter6. Abbreviated multiplication identities',sequence_order=6,status='draft')
    topics = {'T4':uid('topic:T4')}
    add('topics',id=topics['T4'],unit_id=unit,code=CODE+'-T4',title_hy='Կրճատ բազմապատկման բանաձևեր',title_en=None,sequence_order=1,status='draft')
    snapshot = {'schemaVersion':'haiedu-algebra7-chapter6-curriculum-source-snapshot-v1',
        'scope':'Grade7 Algebra Chapter6, printed142–160; eight literal textbook lessons6.1–6.8 and supplementary p160. One broad mandatory Theme4 outcome; automatic evidence is partial',
        'sourceMapSha256':sha((private/'chapter6-source-map.json').read_bytes()),'sources':sm['sources'],
        'programmeOutcomes':sm['programmeOutcomes'],'subjectStandardAlignment':sm['subjectStandardAlignment'],
        'evidenceContracts':sm['evidenceContracts'],'sourceTraps':sm['sourceTraps'],'sourceDefects':sm.get('sourceDefects',[]),
        'compilationMode':'owned-local-only' if local_only else 'inactive-preparation','localOnly':local_only,
        'productionAuthorized':False, **freshness,
        'printedReferencesPreserved':True,'currentSemanticAlignmentIsEditorial':True,
        'wholeThemeCompletion':False,'independentSmeApproved':False,'masteryAndReview':'unconfigured','passMark':None,
        'startingCheck':{'forms':2,'itemsPerForm':8,'perSkill':1,'completionOnly':True,'unseenQualification':False},
        'programmeSupplementCount':0,'sourceBoundary':'Chapter6 ends with supplementary ex550–557 on printed160; Answers start161. No Theme7 content or new official outcome is imported. Prior Chapter4 Theme7 coverage remains separate.'}
    add('curriculum_reconciliation_runs',id=recon,reconciliation_key='algebra7_chapter06_20261202',subject_program_id=programme,unit_id=unit,framework_document_id=docs['framework'],subject_standard_document_id=docs['standard'],programme_document_id=docs['programme'],status='complete',source_snapshot=snapshot,completed_at=stamp,reviewed_by=None,notes='Technical source registration only. Existing formal identities reused unchanged; no bank/material acceptance, release approval or learner-attainment claim.')
    add('curriculum_releases',id=release,release_key='algebra7_chapter06_candidate_v1',subject_program_id=programme,release_number=6,version_label='Հանրահաշիվ 7. Գլուխ 6 · չհրապարակված նախագիծ',status='draft',provenance_quality='exact',reconciliation_id=recon,predecessor_release_id=None,source_snapshot=snapshot,content_fingerprint=sha({'practice':p,'materials':materials}),activated_at=None,activated_by=None,notes='Inactive Chapter6 preparation only. Existing live Chapters1/2/3/4/5 and their sessions/history are preserved by the existing disjoint-unit release governance; no predecessor or supersession. Exact bank/material acceptance and production approval remain separate.')
    add('curriculum_release_units',curriculum_release_id=release,unit_id=unit,unit_code_snapshot=CODE,title_hy_snapshot=title,title_en_snapshot='Algebra Chapter6',sequence_order_snapshot=6)
    add('curriculum_release_reconciliations',curriculum_release_id=release,reconciliation_id=recon,unit_id=unit)
    # The eight teaching skills support one literal programme outcome.
    assert not sm.get('officialAdditionalOutcomes') and len(sm['programmeOutcomes']) == 1
    outcome = sm['programmeOutcomes'][0]
    assert outcome['id'] == 'programme-t4-r5' and outcome['officialTextHy'] == OFFICIAL_OUTCOME_HY
    assert outcome['locator'] == {'table':25, 'row':5, 'cell':0} and outcome['printedReferences'] == []
    assert outcome['status'] == 'mandatory'
    outcomes = {outcome['id']:uid('outcome:'+outcome['id'])}
    key = outcome['id']; oid = outcomes[key]
    locator = 'DOCX.body.table[25].row[5].cell[0] (zero-based); local locator '+key
    links = outcome.get('currentNationalSemanticLinks', [])
    current = ['Annex2.section4.paragraph'+link['paragraph'] for link in links
               if not link['scope'].lower().startswith('conditional')]
    standards = ['DOCX.body.table[2].row[4].cell[2]']
    note = js({'printedFrameworkReferences':[], 'editorialSemanticAlignments':links,
               'partialCoverage':outcome['demonstration'], 'wholeOutcomeAttainment':False,
               'supportingSubjectStandardScope':sm['subjectStandardAlignment'],
               'conditionalLinksAreNotAsserted':True})
    add('learning_outcomes',id=oid,topic_id=topics['T4'],official_code=None,statement_hy=outcome['officialTextHy'],statement_en=None,source_reference='N33-Ն / N53-Ն; Grade7 Algebra; '+key,sequence_order=1,status='draft',source_document_id=docs['programme'],source_locator=locator,requirement_level='mandatory',source_transcription_notes='Exact source text; no printed H references occur in this outcome. Local locator is not an official code. '+note)
    add('learning_outcome_normative_mappings',reconciliation_id=recon,learning_outcome_id=oid,disposition='new_official_outcome_missing',framework_references=current,subject_standard_references=standards,mapping_notes=note)
    add('curriculum_release_outcomes',curriculum_release_id=release,learning_outcome_id=oid,source_document_id=docs['programme'],official_code_snapshot=None,statement_hy_snapshot=outcome['officialTextHy'],statement_en_snapshot=None,source_locator_snapshot=locator,requirement_level_snapshot='mandatory',source_transcription_notes_snapshot='Only the one literal Theme4 mandatory outcome is registered. Eight local teaching skills are partial supporting mappings.',framework_references_snapshot=current,subject_standard_references_snapshot=standards,mapping_notes_snapshot=note,sequence_order_snapshot=1)
    ids['outcomes']=outcomes
    primary={}
    for seq,s in enumerate(p['skills'],1):
        code=s['code'];sid=ids['skills'][code];lesson=next(l for l in sm['lessons'] if l['section']==s['lesson'])
        direct=s.get('programmeReferences',lesson['outcomeIds'])
        links=direct
        classification=s['requirementLevel']
        rationale=('Literal textbook section '+s['lesson']+' partially supports the one exact Grade7 Theme4 outcome. '
                   'Numeric/choice questions establish components only; full symbolic expansion, factorisation, '
                   'all-root reasoning and justification use optional feedback-only teacher-reviewed work. '
                   'No automatic whole-outcome, unseen, Mastery or pass qualification is claimed.')
        assert links == ['programme-t4-r5'], 'Every literal lesson supports the same exact Theme4 outcome'
        primary[code]=outcomes[links[0]]
        add('skills',id=sid,subject_id=subject,grade_id=grade,code=code,name_hy=s['nameHy'],name_en=None,description_hy=None,description_en=rationale,layer='application',sequence_order=seq,status='draft')
        mappings=[{'learningOutcomeId':outcomes[k],'mappingType':'derived_supporting','rationale':rationale} for k in links]
        add('curriculum_release_skills',curriculum_release_id=release,skill_id=sid,skill_code_snapshot=code,name_hy_snapshot=s['nameHy'],name_en_snapshot=None,description_hy_snapshot=None,description_en_snapshot=rationale,layer_snapshot='application',sequence_order_snapshot=seq,disposition_snapshot=classification,rationale_snapshot=rationale,outcome_mapping_snapshot=mappings)
        add('skill_curriculum_reconciliations',reconciliation_id=recon,skill_id=sid,disposition='mapping_updated',rationale=rationale)
        for key in links:
            add('skill_outcome_curriculum_mappings',reconciliation_id=recon,skill_id=sid,learning_outcome_id=outcomes[key],mapping_type='derived_supporting',rationale=rationale)
            add('skill_outcomes',skill_id=sid,learning_outcome_id=outcomes[key])
            add('textbook_mappings',id=uid('textbook-mapping:'+code+':'+key),textbook_id=textbook,learning_outcome_id=outcomes[key],section_label=s['lesson'],start_page=lesson['printedPages'][0],end_page=lesson['printedPages'][1],notes=rationale)
    items = list(p['items']); extra = []
    if diagnostics:
        extra = load(diagnostics); extra = extra['items'] if isinstance(extra, dict) else extra
        assert len(extra) == 16
        expected = {c: 1 for c in ids['skills']}
        for form in ('DA', 'DB'):
            assert dict(collections.Counter(i['skill'] for i in extra if i['form'] == form)) == expected
        assert all(i['purpose'] == 'diagnostic' and i.get('approved', False) is False for i in extra)
        items += extra
    assert len(items) == len({i['code'] for i in items}) == 64
    assert collections.Counter(i['responseType'] for i in items) == {'exact_number':36, 'single_choice':28}, 'Exact reviewed response manifest required'
    assert all(i.get('stimulus',{}).get('kind') != 'image' for i in items), 'No chart/image families in the reviewed Chapter6 packet'
    assert len(comparison['records']) == 64 and {r['code'] for r in comparison['records']} == {i['code'] for i in items}, 'Whole-bank comparison must cover the exact candidate manifest'
    attachments = []
    for item in items:
        code = item['code']; sid = ids['skills'][item['skill']]; iid, fid, tid = [uid(k + ':' + code) for k in ('item', 'family', 'template')]
        assert code.startswith(CODE + '-') and item['responseType'] in ('single_choice', 'exact_number')
        assert item.get('version', 1) == 1 and not item.get('approved', False)
        assert item['source'].get('section') and item['source'].get('printedPages'), 'Book lesson and printed page locators required'
        assert item['source']['section'] == next(s['lesson'] for s in p['skills'] if s['code'] == item['skill'])
        assert all(142 <= page <= 160 for page in item['source']['printedPages']), 'Outside literal Chapter6/source supplement scope'
        diagnostic = item['purpose'] == 'diagnostic'
        evidence = 'core_understanding' if diagnostic else 'application'
        rationale = 'Standalone original item; ' + ('starting-check candidate; no pass mark or protected qualification claimed.' if diagnostic else 'intentional familiar practice; no independent new reasoning claim.')
        add('item_families', id=fid, skill_id=sid, code=code + '-F1', name_hy=code, description=rationale, metadata={'sourceUnit': CODE, 'semanticFamily': item['profile']['family'], 'source': item['source'], 'approvalPending': True, 'purpose': item['purpose'], 'independentNewReasoning': False})
        add('item_templates', id=tid, item_family_id=fid, code=code + '-T1', template_kind='fixed', template_version=1, generation_config={'authoringProfileVersion': 'haiedu-evidence-blueprint-v1', 'evidenceBlueprintPolicy': 'distinct-purpose-v1', 'requiredEvidencePurposes': [evidence], 'enforceUniqueEvidencePurposes': True, 'misconceptionMappingPolicy': 'review_notes_only'}, status='draft')
        assert not item['profile']['textbookExtension'] and not item['profile'].get('programmeSupplement'), 'No separate supplement/extension in the exact Chapter6 packet'
        assert item['source']['programmeReferences'] == ['programme-t4-r5']
        add('item_family_curriculum_reconciliations', reconciliation_id=recon, item_family_id=fid, primary_learning_outcome_id=primary[item['skill']], disposition='new_family', mapping_type='derived_supporting', rationale=rationale)
        add('curriculum_release_item_families', curriculum_release_id=release, item_family_id=fid, skill_id=sid, family_code_snapshot=code + '-F1', name_hy_snapshot=code, description_snapshot=rationale, primary_learning_outcome_id=primary[item['skill']], disposition_snapshot='new_family', mapping_type_snapshot='derived_supporting', rationale_snapshot=rationale)
        config = {'authoringProfileVersion': 'haiedu-evidence-blueprint-v1', 'evidencePurpose': evidence, 'sprint11dBucket': item['purpose'], 'shuffleOptions': True, 'sourceProvenance': item['source'], 'hint': item['hint'], 'feedback': item['feedback'], 'authoringReview': {'schemaVersion': 'haiedu-authoring-review-v1', 'snapshotVersion': 1}}
        if item['responseType'] == 'exact_number':
            config['responseDefinition'] = item.get('responseDefinition', item.get('definition'))
            assert config['responseDefinition']['schemaVersion'] == 'haiedu-exact-number-v1'
        add('items', id=iid, skill_id=sid, item_type=item['responseType'], prompt_hy=item['prompt'], prompt_en=None, stimulus=item.get('stimulus',{}), difficulty=2, config=config, status='draft', code=code, difficulty_band='core', item_family=evidence, source_reference=js(item['source']), validation_state='provisional_no_sme_review', review_status='needs_review', version_no=1, item_template_id=tid, variant_key='authored_v1', variant_seed=None, variant_parameters={}, variant_fingerprint=None)
        for order, option in enumerate(item.get('options', []), 1):
            add('item_options', id=uid('option:' + code + ':' + option['key']), item_id=iid, option_key=option['key'], content_hy=option['text'], content_en=None, display_order=order)
        answer = item['key']['value'] if item['responseType'] == 'single_choice' else item['key']
        add('item_answer_keys', item_id=iid, answer=answer, tolerance=None, canonical_unit=None, accepted_units=[], feedback_code=None)
        add('item_curriculum_scopes', id=uid('scope:' + code), item_id=iid, subject_program_id=programme, unit_id=unit, is_primary=True)
        if not diagnostic:
            guide = next(g for g in materials['guides'] if g['localSkill'] == item['skill'])
            gd = guide['definition']
            add('item_template_remediation_guides', id=uid('remediation:' + code), item_template_id=tid, trigger_error_code=None, guide_version=1, title_hy=gd['title'], strategy_hy=item['hint'], hint_1_hy=item['hint'], hint_2_hy=gd['text'], worked_example_hy=gd['workedExample'], allowed_parameter_keys=[], status='draft', metadata={'sourceMaterial': guide['id'], 'scope': CODE, 'basis': 'Unchanged authored hint plus matching source teaching guide; no live AI', 'approvalPending': True})
        # `source` in this review contract is reserved for registered shared
        # task-set/audio stimuli. These are standalone authored questions, so
        # keep their complete bibliography without inventing a stimulus family.
        attachments.append({'itemId': iid, 'versionId': uid('version:' + code + ':1'), 'context': {'schemaVersion': 'haiedu-authoring-review-v1', 'itemCode': code, 'version': 1, 'hint': item['hint'], 'feedback': item['feedback'], 'profile': item['profile'], 'textbookSource': item['source']}})
    for seq,g in enumerate(materials['guides'],1):
        add('unit_material_versions',id=uid('material:'+g['id']+':v1'),subject_program_id=programme,curriculum_release_id=release,unit_id=unit,material_key=g['id'],kind='guide',version_no=1,sequence_order=seq,definition=g['definition'],review_package={'sourceReference':js(g['definition']['source']),'comparisonReference':'Private whole-bank candidate-comparison.json; '+sha((private/'candidate-comparison.json').read_bytes()),'comparisonProfile':g['comparisonProfile'],'approvalPending':True},fingerprint='',status='draft',qa={},created_by=None,reviewed_by=None,reviewed_at=None)
    tables['curriculum_releases'][0]['content_fingerprint']=sha({'practice':p,'materials':materials,'diagnosticCandidates':extra})
    teacher={'schemaVersion':'haiedu-algebra7-optional-teacher-task-import-v1','unitId':unit,'subjectProgramId':programme,'curriculumReleaseId':release,'status':'Eight optional definitions only; no teacher/class/assignment/submission created','creationRoute':'Normal authorized teacher-task-v1 route in the selected Algebra class; complete symbolic expansion/factorisation, all-root reasoning and justification, no writing minimum or automatic mastery contribution.','tasks':materials['teacherTasks']}
    ids['items']={i['code']:{'item':uid('item:'+i['code']),'family':uid('family:'+i['code']),'template':uid('template:'+i['code']),'version':uid('version:'+i['code']+':1'),'skill':ids['skills'][i['skill']],'purpose':i['purpose'],'form':i.get('form')} for i in items}
    ids['materials']={g['id']:uid('material:'+g['id']+':v1') for g in materials['guides']}
    required=[('subjects',subject,{'code':'algebra'}),('subject_programs',programme,{'subject_id':subject,'grade_id':grade}),('curriculum_releases',before['existingChapter1Release'],{'subject_program_id':programme}),('curriculum_releases',before['existingChapter2Release'],{'subject_program_id':programme}),('curriculum_releases',before['existingChapter3Release'],{'subject_program_id':programme}),('curriculum_releases',before['existingChapter4Release'],{'subject_program_id':programme}),('curriculum_releases',before['release'],{'subject_program_id':programme}),('textbooks',textbook,{'subject_id':subject,'grade_id':grade}),('runtime_builds',runtime,{'source_commit':load(private/'model-source-metadata.json')['runtimeReference']['source_commit']})]
    required += [('curriculum_source_documents',identity,{}) for identity in docs.values()]
    frozen_names = ['chapter6-source-map.json','chapter6-practice.json','chapter6-starting-check.json',
                    'guides-and-worked-tasks.json','candidate-comparison.json','model-source-metadata.json',
                    str(prepared_at.relative_to(private))]
    if (private/'chapter6-review-packet.json').exists():
        frozen_names.append('chapter6-review-packet.json')
    data={'schemaVersion':'haiedu-algebra7-chapter6-curriculum-registration-v1','namespace':NAMESPACE,'ids':ids,'tables':tables,'versionAttachments':attachments,'counts':{t:len(rows) for t,rows in tables.items()},'practiceItems':len(p['items']),'diagnosticItems':len(extra),'teacherTaskDefinitions':8,'sharedTaskSetOrAudioSourceFamilies':0,
        'compilationMode':'owned-local-only' if local_only else 'inactive-preparation','localOnly':local_only,
        'productionAuthorized':False, **freshness,
        'localOnlySessionGuard':{'setting':LOCAL_SETTING,'value':LOCAL_MARKER} if local_only else None,
        'preservation':{'requiredExistingIdentities':required,'noUpdatesOrDeletes':True,'existingChapter1Release':before['existingChapter1Release'], 'existingChapter2Release':before['existingChapter2Release'], 'existingChapter3Release':before['existingChapter3Release'], 'existingChapter4Release':before['existingChapter4Release'], 'existingChapter5Release':before['release'],'newOfficialT4Outcomes':1,'inventedOfficialOutcomes':0,'programmeSupplementSkills':0,'frozenInputs':{n:sha((private/n).read_bytes()) for n in frozen_names},'predecessorRegistrationSha256':previous['registrationSha256']},
        'releaseGovernance':{'disjointActiveUnitReleasesSupported':True,'existingMigration':'20261013101644_disjoint_curriculum_release_units.sql','chapter1Superseded':False,'chapter2Superseded':False,'chapter3Superseded':False,'chapter4Superseded':False,'chapter5Superseded':False,'newCoreOrMigrationRequired':False},'approvalOrActivationIncluded':False}
    data['registrationSha256']=sha(data)
    save(output/'identity-plan.json',ids);save(output/'registration.json',data);save(output/'optional-teacher-task-definitions.json',teacher)
    compile_sql(output,data)
    return data


def compile_sql(output, data):
    """Each SQL transaction checks every pre-existing app row after insertion.

    Preservation stores/digests complete row JSON only inside its transaction;
    output contains counts/hashes, never learner rows. Existing records are not
    updated or ignored on conflict. Any identity collision stops the import.
    """
    tables = data['tables']
    local_guard = ("if current_setting(" + lit(LOCAL_SETTING) + ",true) is distinct from " + lit(LOCAL_MARKER) +
                   " then raise exception 'owned_local_only_rehearsal_context_required';end if;") if data['localOnly'] else ''
    all_ids = {t: {k: sorted({r[k] for r in rows}) for k in rows[0] if k in ('id', 'item_id', 'skill_id', 'curriculum_release_id', 'reconciliation_id', 'subject_program_id')} for t, rows in tables.items()}
    predicates = {}
    for t, rows in tables.items():
        key = next(k for k in ('id', 'curriculum_release_id', 'reconciliation_id', 'item_id', 'skill_id', 'subject_program_id') if k in rows[0])
        predicates['public.' + t] = key + ' not in (' + ','.join(lit(v) for v in all_ids[t][key]) + ')'
    predicates['public.item_versions'] = 'item_id not in (' + ','.join(lit(a['itemId']) for a in data['versionAttachments']) + ')'
    predicates['public.remediation_guide_versions'] = "not(guide_scope='template' and guide_source_id in (" + ','.join(lit(r['id']) for r in tables['item_template_remediation_guides']) + '))'
    predicate_json = jsql(predicates)
    capture = "for t in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop preserve_predicate:=coalesce(" + predicate_json + "->>(t.schemaname||'.'||t.tablename),'true');execute format('select jsonb_build_object(''rows'',count(*),''md5'',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'''' order by md5(to_jsonb(r)::text)),''''))) from %I.%I r where %s',t.schemaname,t.tablename,preserve_predicate) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',t.schemaname,'table',t.tablename,'state',state));end loop;"
    def transaction(body, name):
        preserved = 'do $preservation$ declare t record;preserve_predicate text;state jsonb;inventory jsonb:=\'[]\';before_rows jsonb;begin ' + local_guard + capture + 'before_rows:=inventory;' + '\n'.join(body) + "inventory:='[]';" + capture + "if inventory<>before_rows then raise exception 'preexisting_application_rows_changed';end if;end $preservation$;"
        banner = '-- OWNED LOCAL FIXTURE ONLY; NOT AUTHORIZED FOR PRODUCTION. External session marker required.\n' if data['localOnly'] else '-- Inactive draft preparation only; separate production acceptance/publication required.\n'
        text = "begin;\n" + banner + "set local lock_timeout='5s'; set local statement_timeout='90s';\n" + preserved + '\ncommit;\n'
        target = output / 'sql' / (name + '.sql'); target.write_text(text); target.chmod(0o600)
        return {'name': name, 'sha256': sha(text.encode()), 'bytes': len(text.encode())}
    folder = output / 'sql'; folder.mkdir(exist_ok=True, mode=0o700)
    skeleton = ['units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    guard = "if exists(select 1 from public.units where code='ALG7-U06') or exists(select 1 from public.curriculum_releases where id=" + lit(data['ids']['release']) + ") then raise exception 'new_curriculum_identity_collision';end if;"
    for table, identity, values in data['preservation']['requiredExistingIdentities']:
        guard += "if not exists(select 1 from public." + table + " where id=" + lit(identity) + "::uuid" + (" and " if values else "") + ' and '.join(k + ' is not distinct from ' + lit(v) for k, v in values.items()) + ") then raise exception 'existing_formal_identity_missing_or_changed:" + table + "';end if;"
    index = [transaction([guard] + [insert(t, tables[t]) for t in skeleton], '001-curriculum-skeleton')]
    item_groups = [(prefix, selected[start:start + 10], start // 10 + 1) for purpose, prefix in [('practice', '010-items-'), ('diagnostic', '011-starting-check-')] for selected in [[i for i in tables['items'] if i['config']['sprint11dBucket'] == purpose]] for start in range(0, len(selected), 10)]
    for prefix, selected, number in item_groups:
        itemids = {i['id'] for i in selected}; tids = {i['item_template_id'] for i in selected}; fids = {r['item_family_id'] for r in tables['item_templates'] if r['id'] in tids}
        subsets = {'item_families': [r for r in tables['item_families'] if r['id'] in fids], 'item_templates': [r for r in tables['item_templates'] if r['id'] in tids], 'item_family_curriculum_reconciliations': [r for r in tables['item_family_curriculum_reconciliations'] if r['item_family_id'] in fids], 'curriculum_release_item_families': [r for r in tables['curriculum_release_item_families'] if r['item_family_id'] in fids], 'items': selected, 'item_options': [r for r in tables.get('item_options', []) if r['item_id'] in itemids], 'item_answer_keys': [r for r in tables['item_answer_keys'] if r['item_id'] in itemids], 'item_curriculum_scopes': [r for r in tables['item_curriculum_scopes'] if r['item_id'] in itemids]}
        attachments = [a for a in data['versionAttachments'] if a['itemId'] in itemids]
        body = [insert(t, rows) for t, rows in subsets.items() if rows]
        body.append("insert into public.item_versions(id,item_id,version_no,snapshot,change_summary) select (v->>'versionId')::uuid,(v->>'itemId')::uuid,1,private.current_item_version_snapshot((v->>'itemId')::uuid)||jsonb_build_object('authoringReview',v->'context'),'Initial immutable source-linked candidate; acceptance pending' from jsonb_array_elements(" + jsql(attachments) + ') v;')
        index.append(transaction(body, prefix + str(number).zfill(2)))
    index.append(transaction([insert(t, tables[t]) for t in ('unit_material_versions', 'item_template_remediation_guides')], '020-guides'))
    save(output / 'sql-index.json', index)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private-input',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--predecessor-directory',type=Path,required=True)
    parser.add_argument('--local-only',action='store_true',help='Allow pending production freshness for owned-fixture rehearsal only. SQL refuses execution unless the separately verified owned session sets '+LOCAL_SETTING+'='+LOCAL_MARKER+'; compiler never sets it. Without this flag productionFreshnessEvidence path/sha256 and current332-version metadata receipt are required; see comparison_freshness docstring.')
    args=parser.parse_args()
    private=args.private_input.resolve();output=args.output.resolve()
    assert not output.is_relative_to(ROOT),'Restricted output must stay outside Git'
    output.mkdir(parents=True,exist_ok=True,mode=0o700);output.chmod(0o700)
    data=build(private,output,args.predecessor_directory.resolve(),private/'chapter6-starting-check.json',local_only=args.local_only)
    print(js({'registrationSha256':data['registrationSha256'],'counts':data['counts'],'practice':data['practiceItems'],'diagnostic':data['diagnosticItems'],'teacherTaskDefinitions':8,'approvalOrActivationIncluded':False,'localOnly':data['localOnly'],'historyFreshnessPending':data['historyFreshnessPending'],'productionAuthorized':False}))


if __name__=='__main__':
    main()
