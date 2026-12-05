#!/usr/bin/env python3
"""Compile exact root-frozen Armenian7 Unit6 inputs for owned-local preparation.

Offline files only: no credentials, network, database, subprocess or production
mode. Emitted SQL inserts draft content under two externally set owned-local
markers and preserves all existing public/private rows. The compiler never sets
those markers. Models remain candidate/inactive and configuration SQL is absent.
The Unit5 emission route is reused with a strict Unit6 source/trace adapter.
"""
import argparse
import collections
import copy
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import uuid

ROOT = Path(__file__).resolve().parents[2]
CODE = 'ARM7-U06'
NAMESPACE = 'https://www.haiedu.am/armenian7/unit06/local/20261205/'
LOCAL_SETTING = 'haiedu.owned_local_content_rehearsal'
LOCAL_DSN_SETTING = 'haiedu.owned_local_dsn_verified'
LOCAL_MARKER = 'ARM7-U06:20261205'
PRIVATE_ROOT = Path('/workspace/armenian-7-unit-06-private-20261205')
APPLICATION_TABLES = 152
TECHNICAL_BASELINE_FIELDS_SHA256 = '4410e991deb362beb1a403c3450828719a209ee7cd1541c42c555e175db3fd36'
COMPONENTS = [f'{CODE}-S{n:02d}' for n in range(1, 11)]
INITIAL_COMPONENTS = [COMPONENTS[n - 1] for n in (1, 2, 4, 5, 6, 7, 8)]
NONINITIAL_COMPONENTS = [c for c in COMPONENTS if c not in INITIAL_COMPONENTS]
# These legacy emission variables describe allocation groups, never legal levels.
MANDATORY_COMPONENTS = INITIAL_COMPONENTS
ADDITIONAL_COMPONENTS = NONINITIAL_COMPONENTS
MANDATORY_OUTCOME_KEYS = ['programme-t31-r5-c0-p' + str(n) for n in range(1, 6)]
ADDITIONAL_OUTCOME_KEYS = ['programme-t31-r5-c0-p' + str(n) for n in (7, 8, 9)]
EXISTING_REGISTRATION = Path('/workspace/armenian-7-unit-01-publication-private-20261203/curriculum/registration.json')
EXISTING_UNIT2_REGISTRATION = Path('/workspace/armenian-7-unit-02-publication-private-20261203/curriculum/registration.json')
EXISTING_UNIT2_PUBLICATION = Path('/workspace/armenian-7-unit-02-publication-private-20261203/production/independent-publication-readback.json')
EXISTING_UNIT3_REGISTRATION = Path('/workspace/armenian-7-unit-03-publication-private-20261204/curriculum/registration.json')
EXISTING_UNIT3_PUBLICATION = Path('/workspace/armenian-7-unit-03-publication-private-20261204/production/independent-publication-readback.json')
EXISTING_UNIT4_REGISTRATION = Path('/workspace/armenian-7-unit-04-publication-private-20261204/curriculum/registration.json')
EXISTING_UNIT4_PUBLICATION = Path('/workspace/armenian-7-unit-04-publication-private-20261204/production/final-readback.json')
EXISTING_UNIT5_REGISTRATION = Path('/workspace/armenian-7-unit-05-publication-private-20261205/curriculum/registration.json')
EXISTING_UNIT5_PUBLICATION = Path('/workspace/armenian-7-unit-05-publication-private-20261205/production/final-readback.json')
EXISTING_UNIT5_CLOSURE = Path('/workspace/armenian-7-unit-05-publication-private-20261205/production/publication-closure.json')
EXISTING_UNIT5_FINGERPRINT = Path('/workspace/armenian-7-unit-05-publication-private-20261205/production/current-fingerprint-proof.json')
INPUT_FILES = {'question-candidates.json', 'authored-materials.json', 'typed-controls.json', 'allocation-proposal.json', 'author-comparison.json', 'unit6-component-contract.json', 'source-adoption.json', 'design/component-plan.json', 'design/learning-contract.json', 'sources/alignment/source-alignment.json', 'sources/unit6-pages-extracted.json', 'local-rehearsal-authority.json', 'local-runtime-proof.json', 'model-source-metadata.json'}
AUTHORITY_FLAGS = ['publicationApproved', 'productionWritesApproved', 'ownerBankAcceptance', 'humanSmeApproved']


def js(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else js(value).encode()).hexdigest()


def load(path):
    return json.loads(path.read_text())


def save(path, value):
    require(path.resolve().is_relative_to(PRIVATE_ROOT / 'compiler-notes') and not path.is_symlink(), 'Bounded private output without symlink required')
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


def outcome_key(outcome):
    loc = outcome['locator']
    require(set(loc) >= {'table', 'row', 'cell', 'paragraphIndex'}, 'Literal source coordinates required')
    require(all(isinstance(loc[k], int) and loc[k] >= 0 for k in ('table', 'row', 'cell', 'paragraphIndex')), 'Invalid literal source coordinates')
    return 'programme-t{table}-r{row}-c{cell}-p{paragraphIndex}'.format(**loc)


def bounded_input(private, name):
    require(isinstance(name, str) and name and not Path(name).is_absolute() and Path(name).as_posix() == name and '..' not in Path(name).parts, 'Normalized private relative input required')
    path = private / name
    require(not path.is_symlink() and path.resolve().is_relative_to(private) and path.is_file(), 'Missing or unbounded frozen input: ' + name)
    return path


def pinned_external(freeze, key, expected):
    receipt = freeze[key]
    require(Path(receipt['path']).resolve() == expected and not expected.is_symlink() and expected.is_file() and sha(expected.read_bytes()) == receipt['sha256'], 'Exact retained reference differs: ' + key)
    return load(expected)


def adapted_source(private, freeze):
    """Lossless subject adapter: source rows remain retained in full, not edited."""
    path = bounded_input(private, 'sources/alignment/source-alignment.json')
    require(Path(freeze['sourceMap']['path']).resolve() == path and freeze['sourceMap']['sha256'] == sha(path.read_bytes()), 'Exact raw source-alignment path/hash required')
    raw = load(path)
    require(raw['schemaVersion'] == 'armenian7-unit6-source-alignment-v1', 'Unsupported source interface; explicit lossless adapter review required')
    topic = raw['programme']; outcomes = raw['outcomes']
    require(topic['table'] == 31 and topic['tables'] == [31, 32] and topic['title']['verbatim'].strip() == 'ԲԱՅ', 'Exact Theme6 programme boundary differs')
    require([o['internalLocatorId'] for o in outcomes] == MANDATORY_OUTCOME_KEYS + ADDITIONAL_OUTCOME_KEYS and [o['sourceRequirement'] for o in outcomes] == ['mandatory'] * 5 + ['additional'] * 3, 'All eight exact literal outcomes and levels required')
    require([o['printedIdentifier'] for o in outcomes] == [None] * 5 + ['1․', '2․', '3․'] and all(o['officialCode'] is None for o in outcomes), 'Retain unnumbered mandatory paragraphs and literal additional numbering; no official codes invented')
    require(raw['textbookSource']['assignedPrintedRange'] == [125, 174], 'Exact assigned book range required')
    for name, receipt in raw['sourceFiles'].items():
        source = Path(receipt['path'])
        require(source.is_absolute() and source.is_file() and not source.is_symlink() and sha(source.read_bytes()) == receipt['sha256'] and source.stat().st_size == receipt['bytes'], 'Retained official/extraction source bytes differ: ' + name)
    textbook = Path(raw['textbookSource']['path'])
    require(textbook.is_file() and not textbook.is_symlink() and textbook.stat().st_size == raw['textbookSource']['bytes'] and sha(textbook.read_bytes()) == raw['textbookSource']['sha256'], 'Exact supplied textbook bytes required')
    sources = raw['sourceFiles']
    provenance = {'programmeAnnexSha256': sources['programme-current.docx']['sha256'], 'subjectStandardAnnexSha256': sources['standard-current.docx']['sha256'], 'nationalOfficialInlineHtmlSha256': sources['framework-current.html']['sha256'], 'nationalDerivedAnnex2TextSha256': sources['framework-annex2-derived.txt']['sha256'], 'nationalDerivedTextIsNotAnOfficialStandaloneAnnexFile': True}
    adapted = []
    for outcome in outcomes:
        require(outcome_key(outcome) == outcome['internalLocatorId'] and outcome['crosswalkPrintedInProgramme'] is False and outcome['alignmentMethod'] == 'editorial-semantic-partial' and outcome['fullAttainmentClaimed'] is False and outcome['humanSmeApproved'] is False, 'Literal identity and partial editorial alignment required')
        national, standard = outcome['nationalRefs'], outcome['subjectRefs']
        require(national and standard, 'Every outcome needs explicit national and annual locator links')
        for refs, artifact in [(national, 'national-framework'), (standard, 'subject-standard')]:
            require(len(refs) == len({r['locator'] for r in refs}), 'Distinct normative source locators required')
            for row in refs:
                require(row['artifact'] == artifact and row['relation'] == 'editorial_partial' and row['rationale'].strip() and row['limits'].strip(), 'Bounded source-specific normative crosswalk required')
        require(all(re.fullmatch(r'Annex2\.section4\.paragraph10\.item\([1-9][0-9]*\)', r['locator']) for r in national), 'Exact basic-graduation national locator format required')
        require(all(re.fullmatch(r'DOCX\.body\.table\[2\]\.row\[[0-9]+\]\.cell\[2\]\.paragraph\[0\]', r['locator']) for r in standard), 'Only Armenian-Language annual Grade7 table2 cell2 source links allowed')
        row = copy.deepcopy(outcome)
        row['currentNationalFrameworkReferences'] = [r['locator'] for r in national]
        row['subjectStandardReferences'] = [r['locator'] for r in standard]
        row['editorialNormativeAlignment'] = {'relationship': 'editorial_semantic_partial', 'notPrintedInProgramme': True, 'notOfficialTopicCode': True, 'fullAttainmentClaimed': False, 'basis': '; '.join(r['rationale'] for r in national + standard), 'limits': outcome['performanceLimits'], 'sourceProvenance': provenance, 'rawOutcomeId': outcome['id'], 'rawOutcomeVersion': outcome['version'], 'nationalRefs': copy.deepcopy(national), 'subjectRefs': copy.deepcopy(standard), 'annualUnmappedSubclauses': copy.deepcopy(outcome.get('annualUnmappedSubclauses', []))}
        require(row['editorialNormativeAlignment']['limits'].strip(), 'Full source outcome limits required')
        adapted.append(row)
    exact_topic = copy.deepcopy(topic)
    exact_topic['mandatoryOutcomes'] = adapted[:5]
    exact_topic['additionalOutcomes'] = adapted[5:]
    sm = {'schemaVersion': 'armenian7-unit6-lossless-source-adapter-v1', 'sourceMapSha256': sha(raw), 'sourceAlignmentFileSha256': sha(path.read_bytes()), 'sources': {'textbook': copy.deepcopy(raw['textbookSource']), 'programme': copy.deepcopy(sources['programme-current.docx']), 'subjectStandard': copy.deepcopy(sources['standard-current.docx']), 'nationalFramework': {'officialInlineHtml': copy.deepcopy(sources['framework-current.html']), 'derivedAnnex2Text': copy.deepcopy(sources['framework-annex2-derived.txt'])}}, 'firstOfficialTopic': exact_topic, 'subjectStandardAlignment': copy.deepcopy(raw['subjectStandardAlignment']), 'nationalAlignment': copy.deepcopy(raw['nationalFrameworkAlignment']), 'rawSourceAlignment': raw}
    return sm, path


def expected_component_rows(plan, sm):
    official = {o['id']: o for o in sm['firstOfficialTopic']['mandatoryOutcomes'] + sm['firstOfficialTopic']['additionalOutcomes']}
    content = {o['internalLocatorId']: (o, level) for level, rows in [('mandatory', sm['firstOfficialTopic']['mandatoryContent']), ('additional', sm['firstOfficialTopic']['additionalContent'])] for o in rows}
    require(plan['schemaVersion'] == 'armenian7-unit6-component-plan-v1' and [r['id'] for r in plan['components']] == COMPONENTS and plan['initialAllocation']['componentIds'] == INITIAL_COMPONENTS, 'Exact ten adopted editorial components and seven initial components required')
    rows = []
    literal_fields = ['locator', 'locatorText', 'verbatim', 'printedIdentifier', 'officialCode', 'internalLocatorId']
    for c in plan['components']:
        require(c['editorialComponent'] is True and c['officialComponentCode'] is None and c['initiallyGated'] is (c['id'] in INITIAL_COMPONENTS), 'Editorial component/code/entry boundary differs')
        keys, content_keys, levels = [], [], set()
        for t in c['programmeOutcomeTraces']:
            o = official[t['outcomeId']]
            require(all(t['source'][k] == o[k] for k in literal_fields) and t['sourceRequirement'] == o['sourceRequirement'] and t['countsAsWholeOutcomeCoverage'] is False, 'Exact literal component outcome trace required')
            require(t['relation'] in ('editorial_partial', 'editorial_supporting_only') and t['coveredSubset'].strip(), 'Explicit bounded outcome relation required')
            require(not t['countsAsMandatoryProgrammeCoverage'] or (o['sourceRequirement'] == 'mandatory' and t['relation'] == 'editorial_partial'), 'Additional/supporting source cannot receive mandatory coverage credit')
            keys.append(o['internalLocatorId'])
        for t in c['programmeContentTraces']:
            key = t['source']['internalLocatorId']; o, level = content[key]
            require(all(t['source'][k] == o[k] for k in literal_fields) and t['sourceRequirement'] == level, 'Exact literal component content trace required')
            content_keys.append(key); levels.add(level)
        require(keys and len(keys) == len(set(keys)) and content_keys and len(content_keys) == len(set(content_keys)), 'Distinct nonempty exact component traces required')
        primary = official[c['primaryOutcomeId']]
        require(primary['internalLocatorId'] in keys and c['primaryOutcomeSourceRequirement'] == primary['sourceRequirement'] and c['primaryOutcomeIdIsEditorialRoutingOnly'] is True, 'Explicit editorial primary routing required')
        if c['id'] in [COMPONENTS[2], COMPONENTS[9]]:
            require(c['primaryOutcomeRelation'] == 'editorial_supporting_only' and c['primaryOutcomeCoverageCredit'] is False and all(not t['countsAsMandatoryProgrammeCoverage'] for t in c['programmeOutcomeTraces']), 'Voice/compound supporting links must receive no direct mandatory outcome coverage credit')
        rows.append({'componentCode': c['id'], 'programmeOutcomeKeys': keys, 'contentLocatorKeys': content_keys, 'primaryOutcomeKey': primary['internalLocatorId'], 'mappingType': 'derived_supporting', 'coverageRationale': c['coverage']['guideAndPracticeScope'], 'sourceOutcomeLevel': c['sourceRequirement'], 'outcomeRequirementLevel': primary['sourceRequirement'], 'contentRequirementLevel': next(iter(levels)) if len(levels) == 1 else 'mixed', 'initiallyGated': c['initiallyGated'], 'primaryOutcomeCoverageCredit': c['primaryOutcomeCoverageCredit'], 'primaryOutcomeRelation': c['primaryOutcomeRelation'], 'automaticFullOutcomeAttainment': False})
    return rows


def validate_component_contract(contract, sm, source_map, private):
    plan_path = bounded_input(private, 'design/component-plan.json'); learning_path = bounded_input(private, 'design/learning-contract.json'); adoption_path = bounded_input(private, 'source-adoption.json')
    plan, learning, adoption = load(plan_path), load(learning_path), load(adoption_path)
    frozen = load(private / 'local-compilation-inputs.json')
    for name, receipt in plan['sourceBindings'].items():
        path = Path(receipt['path'])
        require(path.is_absolute() and path.is_file() and not path.is_symlink() and sha(path.read_bytes()) == receipt['sha256'], 'Exact adopted plan source binding required: ' + name)
        if path.resolve().is_relative_to(private):
            require(frozen['files'].get(str(path.relative_to(private))) == receipt['sha256'], 'Every private plan source must be in full current freeze: ' + name)
    require(contract['schemaVersion'] == 'haiedu-armenian7-unit6-component-contract-v1' and contract['unit'] == CODE and contract['rootAdopted'] is True and contract['componentContractSha256'] == sha({k: v for k, v in contract.items() if k != 'componentContractSha256'}), 'Exact canonical root component contract required')
    bindings = {'sourceAlignmentFileSha256': sha(source_map.read_bytes()), 'componentPlanFileSha256': sha(plan_path.read_bytes()), 'learningContractFileSha256': sha(learning_path.read_bytes())}
    require(all(contract[k] == digest == adoption[k] for k, digest in bindings.items()) and contract['sourceAdoptionSha256'] == sha(adoption_path.read_bytes()), 'Exact source/plan/learning/adoption byte bindings required')
    require(adoption['schemaVersion'] == 'haiedu-armenian7-unit6-root-source-adoption-v1' and adoption['rootAdopted'] is True and adoption['components'] == 10 and adoption['literalOutcomeCount'] == 8 and adoption['initialComponents'] == INITIAL_COMPONENTS and adoption['noninitialComponents'] == NONINITIAL_COMPONENTS, 'Actual root-adopted eight-outcome/ten-component scope required')
    require(adoption['officialSourceBytesChanged'] is False and adoption['fullAttainmentClaimed'] is False and all(adoption[k] is False for k in ['publicationApproved', 'ownerBankAcceptance', 'humanSmeApproved']), 'Source adoption cannot confer full attainment or publication acceptance')
    require(learning['schemaVersion'] == 'haiedu-armenian7-unit6-learning-contract-v1' and learning['unit'] == CODE and learning['componentPlanSha256'] == bindings['componentPlanFileSha256'] and learning['sourceAlignmentSha256'] == bindings['sourceAlignmentFileSha256'] and learning['components'] == COMPONENTS and learning['startingComponents'] == INITIAL_COMPONENTS, 'Exact separate learning contract required')
    require(all(learning[k] is False for k in ['additionalDepthEntryGated', 'masteryCheck', 'requiredReview', 'formalPass', 'schoolMarks', 'automaticFullOutcomeAttainment', 'ownerBankAcceptance', 'ownerPublicationApproval', 'humanSmeApproved']) and learning['recordings'] == 'deferred', 'Learning-only boundary cannot be widened')
    require(plan['sourceBindings']['sourceAlignment']['sha256'] == bindings['sourceAlignmentFileSha256'], 'Component plan source binding changed')
    expected = expected_component_rows(plan, sm)
    require(contract['components'] == expected and contract['mandatoryOutcomeKeys'] == MANDATORY_OUTCOME_KEYS and contract['additionalOutcomeKeys'] == ADDITIONAL_OUTCOME_KEYS and contract['initialComponents'] == INITIAL_COMPONENTS and contract['noninitialComponents'] == NONINITIAL_COMPONENTS, 'Contract must losslessly match all ten complete source-plan traces, levels and coverage-credit flags')
    require(all(contract[k] is False for k in ['productionAuthorized', 'ownerBankAcceptance', 'humanSmeApproved']), 'Editorial contract is not a production or specialist approval')
    return {row['componentCode']: row for row in expected}


def trace_keys(guide, all_outcomes, components):
    keys = [t['outcomeKey'] if 'outcomeKey' in t else outcome_key({'locator': t.get('locator', t)}) for t in guide['programmeTrace']]
    row = components[guide['componentCode']]
    contents = [t['internalLocatorId'] if 'internalLocatorId' in t else outcome_key({'locator': t.get('locator', t)}) for t in guide['contentTrace']]
    require(keys == row['programmeOutcomeKeys'] and contents == row['contentLocatorKeys'] and set(keys) <= all_outcomes.keys() and guide['sourceOutcomeLevel'] == row['sourceOutcomeLevel'], 'Guide must retain exact ordered component outcome/content traces and source level')
    return keys


def validate_typed_inputs(packet, controls):
    """Static authored-key/transport structure only; actual SQL grading is separate."""
    typed = {i['code']: i for i in packet['items'] if i['responseType'] == 'typed_fields'}
    for item in typed.values():
        d, key = item['definition'], item['key']
        require(set(d) == {'schemaVersion', 'layout', 'locale', 'fields'} and d['schemaVersion'] == key['schemaVersion'] == 'haiedu-typed-fields-v1' and d['layout'] in ('short_answer', 'gap_fill') and d['locale'] == 'hy', 'Existing exact typed definition contract required')
        require(1 <= len(d['fields']) <= 10 and (d['layout'] != 'short_answer' or len(d['fields']) == 1), 'Finite field-count/layout contract differs')
        ids = [f['id'] for f in d['fields']]
        require(len(ids) == len(set(ids)) and set(key) == {'schemaVersion', 'fields'} and set(key['fields']) == set(ids), 'Typed key requires exactly all unique field IDs')
        for f in d['fields']:
            require(set(f) == {'id', 'label', 'maxLength'} and re.fullmatch('[a-z][a-z0-9_]{0,39}', f['id']) and f['label'].strip() and len(f['label']) <= 2000 and type(f['maxLength']) is int and 1 <= f['maxLength'] <= 500, 'Existing typed field contract differs')
            k = key['fields'][f['id']]; rules = k['normalization']
            require(set(k) == {'accepted', 'normalization'} and set(rules) == {'trim', 'collapseWhitespace', 'apostrophes', 'caseMode'} and all(type(rules[n]) is bool for n in ('trim', 'collapseWhitespace', 'apostrophes')) and rules['caseMode'] in ('sensitive', 'ascii-insensitive'), 'Unsupported typed normalization; no Armenian inflection or semantic grader exists')
            def normalized(value):
                if rules['apostrophes']: value = value.replace('‘', "'").replace('’', "'")
                if rules['collapseWhitespace']: value = re.sub('[ \t\r\n]+', ' ', value)
                if rules['trim']: value = value.strip(' \t\r\n')
                if rules['caseMode'] == 'ascii-insensitive': value = value.translate(str.maketrans('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'))
                return value
            require(1 <= len(k['accepted']) <= 20 and all(isinstance(a, str) and len(a) <= f['maxLength'] and normalized(a).strip(' \t\r\n') for a in k['accepted']) and len({normalized(a) for a in k['accepted']}) == len(k['accepted']), 'Explicit unique nonblank finite alternatives required')
    require(controls['unit'] == CODE and isinstance(controls['cases'], list) and (not typed or controls['cases']), 'Exact Unit6 controls required')
    by_code = collections.defaultdict(list)
    for case in controls['cases']:
        require(case['itemCode'] in typed and type(case['expectedCorrect']) is bool and not case.get('expectedValidationRefusal'), 'Controls must target actual new finite keys with graded results')
        d = typed[case['itemCode']]['definition']; response = case['response']
        require(set(response) == {'schemaVersion', 'fields'} and response['schemaVersion'] == 'haiedu-typed-fields-v1' and set(response['fields']) == {f['id'] for f in d['fields']}, 'Freeze full existing versioned response envelope, not Unit5 fields-only vectors')
        require(all(isinstance(response['fields'][f['id']], str) and len(response['fields'][f['id']]) <= f['maxLength'] for f in d['fields']), 'Control response must satisfy existing finite transport contract')
        by_code[case['itemCode']].append(case)
    for code, item in typed.items():
        cases = by_code[code]
        require(any(not c['expectedCorrect'] and all(v == '' for v in c['response']['fields'].values()) for c in cases) and any(not c['expectedCorrect'] and any(v for v in c['response']['fields'].values()) for c in cases), 'Each typed item needs both blank and authored near-miss graded controls')
        for field in item['definition']['fields']:
            require(all(any(c['expectedCorrect'] and c['response']['fields'][field['id']] == accepted for c in cases) for accepted in item['key']['fields'][field['id']]['accepted']), 'Every exact accepted alternative needs a positive control')


def validate_inputs(private, runtime_path, existing_path, reference_path):
    private = private.resolve()
    require(private == PRIVATE_ROOT, 'Exact Unit6 private input root required')
    freeze = load(bounded_input(private, 'local-compilation-inputs.json'))
    require(freeze['schemaVersion'] == 'haiedu-armenian7-unit6-local-inputs-v1' and freeze['unit'] == CODE and freeze['rootAdopted'] is True and freeze['compilerReady'] is True and freeze['localSqlPreparationApproved'] is True, 'Exact explicit root-adopted local freeze required; no SQL emitted')
    require(all(freeze[k] is False for k in AUTHORITY_FLAGS) and INPUT_FILES <= set(freeze['files']), 'Every consumed compiler input must be frozen without publication authority')
    for name, digest in freeze['files'].items():
        path = bounded_input(private, name)
        require(re.fullmatch('[a-f0-9]{64}', digest) and sha(path.read_bytes()) == digest, 'Frozen current private input differs: ' + name)
    require(freeze['localCompilerSourceSha256'] == sha(Path(__file__).read_bytes()) and freeze['expectedApplicationTables'] == APPLICATION_TABLES, 'Exact compiler source/current schema freeze required')
    require(runtime_path.resolve() == private / 'local-runtime-proof.json' and reference_path.resolve() == private / 'model-source-metadata.json' and existing_path.resolve() == EXISTING_REGISTRATION, 'Only exact private runtime/reference and retained Unit1 inputs supported')
    sm, source_map = adapted_source(private, freeze)
    components = validate_component_contract(load(private / 'unit6-component-contract.json'), sm, source_map, private)
    packet, materials, allocation, comparison, acceptance, controls = [load(private / name) for name in ['question-candidates.json', 'authored-materials.json', 'allocation-proposal.json', 'author-comparison.json', 'local-rehearsal-authority.json', 'typed-controls.json']]
    require(acceptance['unit'] == CODE and acceptance['localRehearsalApproved'] is True and isinstance(acceptance['ownerQuote'], str) and acceptance['ownerQuote'].strip() and all(acceptance[k] is False for k in AUTHORITY_FLAGS), 'Actual bounded local authority required; never inherit an old owner quote or acceptance')
    actual = {'questions': len(packet['items']), 'startingSnapshot': len(allocation['startingBaseline']['candidateCodes']), 'practice': len(allocation['practice']['candidateCodes']), 'guides': len(materials['guides']), 'optionalFeedbackTeacherTemplates': len(materials['teacherTasks'])}
    require(freeze['counts'] == actual and actual['startingSnapshot'] == len(INITIAL_COMPONENTS) and actual['guides'] == len(COMPONENTS) and actual['questions'] == actual['startingSnapshot'] + actual['practice'], 'Exact current authored counts and ten-guide/seven-starting scope required')
    require([g['componentCode'] for g in materials['guides']] == COMPONENTS, 'Exactly ten ordered editorial guides required')
    official = {outcome_key(o): (o, level) for level, rows in [('mandatory', sm['firstOfficialTopic']['mandatoryOutcomes']), ('additional', sm['firstOfficialTopic']['additionalOutcomes'])] for o in rows}
    for guide in materials['guides']:
        trace_keys(guide, official, components)
        pages = guide['definition']['source']['printedPages']
        require(guide['definition']['schemaVersion'] == 'teaching-guide-v1' and pages and all(type(n) is int and 125 <= n <= 174 for n in pages), 'Guide source must remain inside printed125–174')
    require(all(t['optional'] is True and t['definition']['schemaVersion'] == 'teacher-task-v1' and t['definition']['assessment'] == {'kind': 'feedback'} and t['definition']['response'] == {'kind': 'document', 'allowedFormats': ['pdf', 'docx']} for t in materials['teacherTasks']), 'Optional unassigned feedback-only document templates required')
    codes = [i['code'] for i in packet['items']]; diagnostic = allocation['startingBaseline']['candidateCodes']; practice = allocation['practice']['candidateCodes']
    response_counts = dict(collections.Counter(i['responseType'] for i in packet['items']))
    require(response_counts == freeze['responseTypeCounts'] and set(response_counts) <= {'single_choice', 'typed_fields'} and all(type(n) is int and n > 0 for n in response_counts.values()), 'Exact current supported response counts required')
    require(len(codes) == len(set(codes)) and allocation['candidatePacketSha256'] == freeze['files']['question-candidates.json'] and len(set(diagnostic)) == len(INITIAL_COMPONENTS) and len(set(practice)) == len(practice) and not set(diagnostic) & set(practice) and set(diagnostic) | set(practice) == set(codes), 'Complete exact disjoint starting/Practice allocation required')
    require(collections.Counter(i['component'] for i in packet['items'] if i['code'] in diagnostic) == collections.Counter(INITIAL_COMPONENTS) and {i['component'] for i in packet['items'] if i['code'] in practice} == set(COMPONENTS), 'Starting must cover seven selected components once; Practice must include all ten')
    book_sha = sm['sources']['textbook']['sha256']
    for item in packet['items']:
        require(item['code'].startswith(CODE + '-') and item['component'] in COMPONENTS and item['version'] == 1 and item['source']['textbookSha256'] == book_sha and item['source']['printedPages'] and all(type(n) is int and 125 <= n <= 174 for n in item['source']['printedPages']), 'Unsupported exact item/book scope')
        require(all(isinstance(item[k], str) and item[k].strip() for k in ('prompt', 'hint', 'feedback')), 'Source-bound authored prompt/hint/feedback required')
        if item['code'] in diagnostic:
            require(item['source']['initialGateEligible'] is True and item['source']['mandatoryContentOnly'] is True, 'Starting items require explicit root-reviewed mandatory-content-only scope; component eligibility does not admit additional depth')
        if item['responseType'] == 'single_choice':
            opts = item['options']; option_ids = [o['id'] for o in opts]
            require(len(opts) >= 2 and len(option_ids) == len(set(option_ids)) and item['key']['value'] in option_ids and all(o['text'].strip() for o in opts), 'Finite choice options/key required')
    validate_typed_inputs(packet, controls)
    require(comparison['scope']['candidateSha256'] == freeze['files']['question-candidates.json'] and comparison['scope']['materialsSha256'] == freeze['files']['authored-materials.json'] and comparison['scope']['applicablePriorItems'] == 226 and comparison['scope']['applicablePriorVersions'] >= 226 and comparison['blockingContentDefects'] == [] and comparison['historyFreshnessPending'] is False, 'Exact current all-five-unit226-version whole-bank comparison required')
    previous = pinned_external(freeze, 'previousRegistration', EXISTING_REGISTRATION)
    previous2 = pinned_external(freeze, 'previousUnit2Registration', EXISTING_UNIT2_REGISTRATION); publication2 = pinned_external(freeze, 'previousUnit2Publication', EXISTING_UNIT2_PUBLICATION)
    previous3 = pinned_external(freeze, 'previousUnit3Registration', EXISTING_UNIT3_REGISTRATION); publication3 = pinned_external(freeze, 'previousUnit3Publication', EXISTING_UNIT3_PUBLICATION)
    previous4 = pinned_external(freeze, 'previousUnit4Registration', EXISTING_UNIT4_REGISTRATION); publication4 = pinned_external(freeze, 'previousUnit4Publication', EXISTING_UNIT4_PUBLICATION)
    previous5 = pinned_external(freeze, 'previousUnit5Registration', EXISTING_UNIT5_REGISTRATION); publication5 = pinned_external(freeze, 'previousUnit5Publication', EXISTING_UNIT5_PUBLICATION)
    closure5 = pinned_external(freeze, 'previousUnit5Closure', EXISTING_UNIT5_CLOSURE); fingerprint5 = pinned_external(freeze, 'previousUnit5Fingerprint', EXISTING_UNIT5_FINGERPRINT)
    prior = [previous, previous2, previous3, previous4, previous5]; before = previous['ids']
    require([len(p['tables']['items']) for p in prior] == [28, 69, 34, 40, 55] and [len(p['tables']['unit_material_versions']) for p in prior] == [6, 10, 6, 7, 9], 'Exact226 prior items/38 guides required')
    for p in prior:
        require(p['registrationSha256'] == sha({k: v for k, v in p.items() if k != 'registrationSha256'}), 'Prior canonical publication registration changed')
        require(all(p['ids'][k] == before[k] for k in ['subject', 'programme', 'grade', 'framework', 'textbook', 'sourceDocuments', 'runtime']), 'Reuse all five actual formal programme/source/runtime identities')
    for p, count, guides in [(publication2, 69, 10), (publication3, 34, 6), (publication4, 40, 7), (publication5, 55, 9)]:
        require(p['releaseStatus'] == 'pilot' and p['approvedVersions'] == count and p['guides'] == guides and p['applicationTables'] == APPLICATION_TABLES, 'Actual dated prior publication readback required')
    require(closure5['passed'] is True and closure5['actualPublicationReadbackAt'] == publication5['capturedAt'] and closure5['recordCommit'] == freeze['baseSourceCommit'], 'Actual Unit5 publication closure/current preparation base binding required')
    require(fingerprint5['kind'] == 'production-fingerprint-matched-private-packet' and fingerprint5['registrationSha256'] == previous5['registrationSha256'] and fingerprint5['manifestSha256'] == publication5['manifestSha256'] and len(fingerprint5['current']['items']) == 55 and all(r['matchesExpectedBundle'] and r['matchesExpectedFamily'] for r in fingerprint5['current']['items']), 'Actual Unit5 immutable fingerprint qualification required')
    runtime, reference = load(runtime_path), load(reference_path)
    require(runtime['localOnly'] is True and runtime['productionAuthorized'] is False and runtime['policyContract'] == 'haiedu-assessment-policy-v5' and set(runtime['responseTypes']) == {'single_choice', 'typed_fields'} and runtime['responseCapabilities'] == {'typed_fields': 'haiedu-typed-fields-v1'}, 'Existing unchanged finite runtime capability required')
    require(runtime['localSessionGuard'] == {'setting': LOCAL_SETTING, 'value': LOCAL_MARKER} and runtime['localDsnVerifiedGuard'] == {'setting': LOCAL_DSN_SETTING, 'value': LOCAL_MARKER} and runtime['rootSourceCommitVerified'] is True and runtime['sourceCommit'] == freeze['baseSourceCommit'] and re.fullmatch('[a-f0-9]{40}', runtime['sourceCommit']), 'Root-verified exact current source and both local guards required')
    baseline = reference['baseline']
    technical = {k: baseline['configuration'][k] for k in ['hinting', 'mastery', 'practice', 'recentRecovery']}
    technical['recommendation'] = {'corePolicy': baseline['configuration']['recommendation']['corePolicy']}
    require(baseline['id'] == 'bf84b5bb-88a4-4f55-986f-0c06ce5b0b3f' and baseline['version_label'] == 'baseline-2026-09-20-r1' and baseline['snapshot_fingerprint'] == '6ab5f3e50694f8f4105f87569905c5ac' and sha(technical) == TECHNICAL_BASELINE_FIELDS_SHA256, 'Previously qualified technical hinting/mastery/practice/recovery/recommendation fields must remain byte-equivalent in canonical values')
    require(runtime['runtimeId'] == before['runtime'] == reference['runtimeReference']['id'] and reference['academic']['status'] == 'active', 'Existing runtime and active academic reference required')
    for name, digest in runtime['sourceFiles'].items():
        path = (ROOT / name).resolve()
        require(path.is_relative_to(ROOT) and sha(path.read_bytes()) == digest, 'Current runtime source drift: ' + name)
    required = {'supabase/functions/_shared/typed-fields.mjs', 'supabase/functions/_shared/assessment-policy.mjs', 'supabase/functions/submit-answer/index.ts', 'supabase/functions/get-session-item/index.ts', 'supabase/functions/manage-content-quality/index.ts', 'supabase/migrations/20261020140928_sprint_16_1b_typed_fields.sql'}
    require(required <= runtime['sourceFiles'].keys(), 'Exact typed/policy/serving/QA source hashes required')
    return packet, materials, allocation, acceptance, sm, runtime, previous, previous2, previous3, previous4, previous5, reference, freeze, source_map, components


def build(private, output, runtime_path, existing_path, reference_path, *, local_only=False):
    require(local_only, 'Only explicit --local-only compilation is supported; no production mode exists')
    private, output = private.resolve(), output.resolve()
    require(private == PRIVATE_ROOT and not private.is_relative_to(ROOT) and output == private / 'compiler-notes', 'Restricted inputs/outputs must stay in the designated private directory')
    packet, materials, allocation, acceptance, sm, runtime, previous, previous2, previous3, previous4, previous5, reference, freeze, source_map, components = validate_inputs(private, runtime_path, existing_path, reference_path)
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp_path = output / 'prepared-at.json'
    if not stamp_path.exists():
        save(stamp_path, {'preparedAt': datetime.now(timezone.utc).isoformat(), 'scope': 'owned-local-only inactive compilation'})
    stamp = load(stamp_path)['preparedAt']
    before = previous['ids']
    ids = {'namespace': NAMESPACE, **{k: copy.deepcopy(before[k]) for k in ['subject', 'programme', 'grade', 'framework', 'textbook', 'sourceDocuments']},
           'unit': uid('unit'), 'release': uid('release'), 'reconciliation': uid('reconciliation'), 'existingUnit1Release': before['release'], 'existingUnit1Unit': before['unit'], 'existingUnit2Release': previous2['ids']['release'], 'existingUnit2Unit': previous2['ids']['unit'], 'existingUnit3Release': previous3['ids']['release'], 'existingUnit3Unit': previous3['ids']['unit'], 'existingUnit4Release': previous4['ids']['release'], 'existingUnit4Unit': previous4['ids']['unit'], 'existingUnit5Release': previous5['ids']['release'], 'existingUnit5Unit': previous5['ids']['unit'],
           'skills': {c: uid('skill:' + c) for c in COMPONENTS}, 'forms': {'DA': uid('form:DA')},
           'pools': {m: uid('pool:' + m) for m in ('diagnostic', 'practice')}, 'blueprints': {m: uid('blueprint:' + m) for m in ('diagnostic', 'practice')},
           'model': uid('model'), 'runtime': runtime['runtimeId'], 'runtimeBinding': uid('runtime-binding'),
           'unconfiguredMastery': {k: uid('unconfigured-mastery:' + k) for k in ('pool', 'blueprint')}}
    subject, programme, grade, unit, release, recon = (ids[k] for k in ('subject', 'programme', 'grade', 'unit', 'release', 'reconciliation'))
    docs = ids['sourceDocuments']; topic = sm['firstOfficialTopic']; book_sha = sm['sources']['textbook']['sha256']
    require(book_sha in previous['tables']['textbooks'][0]['edition'], 'Existing textbook must match the same supplied PDF')
    tables = collections.OrderedDict()
    def add(table, **row):
        tables.setdefault(table, []).append(row)
    title = 'Հայոց լեզու 7. Բայ'
    add('units', id=unit, subject_program_id=programme, code=CODE, title_hy=title, title_en='Armenian Language7. Verbs', sequence_order=6, status='draft')
    topic_id = uid('topic:programme-theme6')
    add('topics', id=topic_id, unit_id=unit, code=CODE + '-T6', title_hy='Բայ', title_en='Verbs', sequence_order=1, status='draft')
    frozen = dict(freeze['files'])
    frozen.update({'local-compilation-inputs.json': sha((private/'local-compilation-inputs.json').read_bytes()), str(existing_path): sha(existing_path.read_bytes()), str(source_map): sha(source_map.read_bytes()), str(EXISTING_UNIT2_REGISTRATION): sha(EXISTING_UNIT2_REGISTRATION.read_bytes()), str(EXISTING_UNIT2_PUBLICATION): sha(EXISTING_UNIT2_PUBLICATION.read_bytes()), str(EXISTING_UNIT3_REGISTRATION): sha(EXISTING_UNIT3_REGISTRATION.read_bytes()), str(EXISTING_UNIT3_PUBLICATION): sha(EXISTING_UNIT3_PUBLICATION.read_bytes()), str(EXISTING_UNIT4_REGISTRATION): sha(EXISTING_UNIT4_REGISTRATION.read_bytes()), str(EXISTING_UNIT4_PUBLICATION): sha(EXISTING_UNIT4_PUBLICATION.read_bytes()), str(EXISTING_UNIT5_REGISTRATION): sha(EXISTING_UNIT5_REGISTRATION.read_bytes()), str(EXISTING_UNIT5_PUBLICATION): sha(EXISTING_UNIT5_PUBLICATION.read_bytes()), str(EXISTING_UNIT5_CLOSURE): sha(EXISTING_UNIT5_CLOSURE.read_bytes()), str(EXISTING_UNIT5_FINGERPRINT): sha(EXISTING_UNIT5_FINGERPRINT.read_bytes())})
    snapshot = {'schemaVersion': 'haiedu-armenian7-local-source-snapshot-v1', 'scope': 'Official Verb topic, printed125–174; ten editorial book components, seven mandatory-content initial components and three noninitial components; literal official paragraphs remain separately registered.',
                'sources': sm['sources'], 'officialTopic': topic, 'subjectStandardAlignment': sm['subjectStandardAlignment'], 'nationalAlignment': sm['nationalAlignment'],
                'sourceMapSha256': sm['sourceMapSha256'], 'sourceMapFileSha256': sha(source_map.read_bytes()), 'componentContractSha256': frozen['unit6-component-contract.json'], 'localOnly': True, 'productionAuthorized': False,
                'wholeThemeAttainment': False, 'humanSmeApproved': False, 'recordings': 'deferred', 'masteryReview': 'unconfigured',
                'componentCodesAreEditorial': True, 'startingCheck': {'forms': 1, 'itemsPerForm': 7, 'onePerInitialEditorialComponent': True, 'initialComponentCodes': INITIAL_COMPONENTS, 'noninitialComponentCodes': NONINITIAL_COMPONENTS, 'additionalContentNotInitiallyGated': True, 'supportingVoiceIrregularCompoundContentNotInitiallyGated': True, 'completionOnly': True, 'unseenQualification': False},
                'existingFormalProgrammeReused': True, 'existingUnit1Release': before['release'], 'existingUnit2Release': previous2['ids']['release'], 'existingUnit3Release': previous3['ids']['release'], 'existingUnit4Release': previous4['ids']['release'], 'existingUnit5Release': previous5['ids']['release'], 'sourceIdsUnchanged': True}
    add('curriculum_reconciliation_runs', id=recon, reconciliation_key='armenian7_unit06_local_20261205', subject_program_id=programme, unit_id=unit, framework_document_id=docs['framework'], subject_standard_document_id=docs['standard'], programme_document_id=docs['programme'], status='complete', source_snapshot=snapshot, completed_at=stamp, reviewed_by=None, notes='Technical scoped source alignment only; no owner bank/production/human SME acceptance or full oral/autonomous production attainment.')
    add('curriculum_releases', id=release, release_key='armenian7_unit06_owned_local_v1', subject_program_id=programme, release_number=6, version_label='Հայոց լեզու 7. Բայ · տեղային նախագիծ', status='draft', provenance_quality='exact', reconciliation_id=recon, predecessor_release_id=None, source_snapshot=snapshot, content_fingerprint=sha({'questions': packet, 'materials': materials, 'allocation': allocation}), activated_at=None, activated_by=None, notes='Owned local Unit6 candidate only; existing Unit1/Unit2/Unit3/Unit4/Unit5 releases/sessions/registry/drafts remain exact. No production publication authority, learner reset, supersession or official school marks.')
    add('curriculum_release_units', curriculum_release_id=release, unit_id=unit, unit_code_snapshot=CODE, title_hy_snapshot=title, title_en_snapshot='Armenian Language7. Verbs', sequence_order_snapshot=6)
    add('curriculum_release_reconciliations', curriculum_release_id=release, reconciliation_id=recon, unit_id=unit)
    outcomes = {}
    official = {outcome_key(o): (o, level) for level, rows in [('mandatory', topic['mandatoryOutcomes']), ('additional', topic['additionalOutcomes'])] for o in rows}
    for n, (key, (outcome, level)) in enumerate(official.items(), 1):
        oid = uid('outcome:' + key); outcomes[key] = oid; loc = outcome['locator']
        locator = 'DOCX.body.table[{table}].row[{row}].cell[{cell}].paragraph[{paragraphIndex}] (zero-based)'.format(**loc)
        note = js({'printedIdentifier': outcome['printedIdentifier'], 'editorialLocatorNotOfficialCode': key, 'coverage': 'Partial source-supported evidence; oral/autonomy and full production not certified', 'printedHReferences': topic.get('printedNationalHReferences'), 'editorialNormativeAlignment': outcome['editorialNormativeAlignment'], 'additionalPartialLearningOnly': level == 'additional', 'completeProductionNotAutomaticallyCertified': True})
        refs = outcome['currentNationalFrameworkReferences']
        standards = outcome['subjectStandardReferences']
        require(isinstance(refs, list) and isinstance(standards, list), 'Explicit source-map reference lists required; no invented mappings')
        add('learning_outcomes', id=oid, topic_id=topic_id, official_code=outcome['printedIdentifier'], statement_hy=outcome['verbatim'], statement_en=None, source_reference='N37-Ն / N51-Ն; Grade7 Verb topic; ' + locator, sequence_order=n, status='draft', source_document_id=docs['programme'], source_locator=locator, requirement_level=level, source_transcription_notes=note)
        add('learning_outcome_normative_mappings', reconciliation_id=recon, learning_outcome_id=oid, disposition='new_official_outcome_missing', framework_references=refs, subject_standard_references=standards, mapping_notes=note)
        add('curriculum_release_outcomes', curriculum_release_id=release, learning_outcome_id=oid, source_document_id=docs['programme'], official_code_snapshot=outcome['printedIdentifier'], statement_hy_snapshot=outcome['verbatim'], statement_en_snapshot=None, source_locator_snapshot=locator, requirement_level_snapshot=level, source_transcription_notes_snapshot=note, framework_references_snapshot=refs, subject_standard_references_snapshot=standards, mapping_notes_snapshot=note, sequence_order_snapshot=n)
    ids['outcomes'] = outcomes
    primary = {}
    textbook_blocks = collections.OrderedDict()
    for seq, g in enumerate(materials['guides'], 1):
        code = g['componentCode']
        sid = ids['skills'][code]
        component = components[code]
        links = [outcomes[key] for key in trace_keys(g, official, components)]
        primary[code] = outcomes[component['primaryOutcomeKey']]
        disposition = 'editorial_supporting_only' if not component['primaryOutcomeCoverageCredit'] else ('partial_mandatory_scope' if component['outcomeRequirementLevel'] == 'mandatory' else 'additional_only')
        rationale = js({'kind': disposition, 'basis': component['coverageRationale'], 'programmeTrace': g['programmeTrace'], 'contentTrace': g.get('contentTrace', []),
                        'contentRequirementLevel': component['contentRequirementLevel'], 'outcomeRequirementLevel': component['outcomeRequirementLevel'],
                        'sourceOutcomeLevel': component['sourceOutcomeLevel'], 'initiallyGated': component['initiallyGated'], 'primaryOutcomeCoverageCredit': component['primaryOutcomeCoverageCredit'], 'primaryOutcomeRelation': component['primaryOutcomeRelation'], 'automaticFullOutcomeAttainment': False})
        add('skills', id=sid, subject_id=subject, grade_id=grade, code=code, name_hy=g['definition']['title'], name_en=None, description_hy=None, description_en=rationale, layer='application', sequence_order=seq, status='draft')
        mapping = [{'learningOutcomeId': oid, 'mappingType': 'derived_supporting', 'rationale': rationale} for oid in links]
        add('curriculum_release_skills', curriculum_release_id=release, skill_id=sid, skill_code_snapshot=code, name_hy_snapshot=g['definition']['title'], name_en_snapshot=None, description_hy_snapshot=None, description_en_snapshot=rationale, layer_snapshot='application', sequence_order_snapshot=seq, disposition_snapshot=disposition, rationale_snapshot=rationale, outcome_mapping_snapshot=mapping)
        add('skill_curriculum_reconciliations', reconciliation_id=recon, skill_id=sid, disposition='mapping_updated', rationale=rationale)
        for oid in links:
            add('skill_outcome_curriculum_mappings', reconciliation_id=recon, skill_id=sid, learning_outcome_id=oid, mapping_type='derived_supporting', rationale=rationale)
            add('skill_outcomes', skill_id=sid, learning_outcome_id=oid)
            pages = g['definition']['source']['printedPages']
            section = 'Բայ'
            block_pages = [125, 174]
            require(all(block_pages[0] <= p <= block_pages[1] for p in pages), 'Guide pages cross literal textbook blocks')
            # The existing unique key is textbook/outcome/section, not editorial
            # component. Aggregate support inside the actual Verb book block.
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
        rationale += ' ' + components[component]['coverageRationale']
        add('item_families', id=fid, skill_id=ids['skills'][component], code=code + '-F1', name_hy=code, description=rationale, metadata={'sourceUnit': CODE, 'source': item['source'], 'semanticComparison': item['comparison'], 'localOnly': True, 'allocatedPurpose': mode, 'independentAssessmentClaimed': False})
        add('item_templates', id=tid, item_family_id=fid, code=code + '-T1', template_kind='fixed', template_version=1, generation_config={'authoringProfileVersion': 'haiedu-evidence-blueprint-v1', 'evidenceBlueprintPolicy': 'distinct-purpose-v1', 'requiredEvidencePurposes': [evidence], 'enforceUniqueEvidencePurposes': True, 'misconceptionMappingPolicy': 'review_notes_only'}, status='draft')
        add('item_family_curriculum_reconciliations', reconciliation_id=recon, item_family_id=fid, primary_learning_outcome_id=primary[component], disposition='new_family', mapping_type='derived_supporting', rationale=rationale)
        add('curriculum_release_item_families', curriculum_release_id=release, item_family_id=fid, skill_id=ids['skills'][component], family_code_snapshot=code + '-F1', name_hy_snapshot=code, description_snapshot=rationale, primary_learning_outcome_id=primary[component], disposition_snapshot='new_family', mapping_type_snapshot='derived_supporting', rationale_snapshot=rationale)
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
    prereq = {'tables': {}, 'existingOnly': True, 'sourceRegistrationSha256': previous['registrationSha256'], 'unit1Release': before['release'], 'localOnly': True, 'productionAuthorized': False}
    registration = {'schemaVersion': 'haiedu-armenian7-unit6-local-registration-v1', 'namespace': NAMESPACE, 'ids': ids, 'tables': tables, 'versionAttachments': attachments, 'counts': {t: len(r) for t, r in tables.items()},
                    'practiceItems': freeze['counts']['practice'], 'diagnosticItems': freeze['counts']['startingSnapshot'], 'teacherTaskDefinitions': freeze['counts']['optionalFeedbackTeacherTemplates'], 'sharedTaskSetOrAudioSourceFamilies': 0, 'registryPrerequisites': prereq,
                    'releaseGovernance': governance, 'localOnly': True, 'productionAuthorized': False, 'productionHistoryFreshnessVerified': False,
                    'localSessionGuard': {'setting': LOCAL_SETTING, 'value': LOCAL_MARKER},
                    'localDsnGuard': {'setting': LOCAL_DSN_SETTING, 'value': LOCAL_MARKER, 'rootMustValidateOwnedNonproductionDsn': True, 'sqlServerAddressClasses': ['unix_socket', 'loopback']}, 'approvalOrActivationIncluded': False,
                    'preservation': {'existingUnit1Release': before['release'], 'existingUnit1Unit': before['unit'], 'existingUnit2Release': previous2['ids']['release'], 'existingUnit2Unit': previous2['ids']['unit'], 'existingUnit3Release': previous3['ids']['release'], 'existingUnit3Unit': previous3['ids']['unit'], 'existingUnit4Release': previous4['ids']['release'], 'existingUnit4Unit': previous4['ids']['unit'], 'existingUnit5Release': previous5['ids']['release'], 'existingUnit5Unit': previous5['ids']['unit'], 'requiredExistingIdentities': existing_identities(previous, previous2, previous3, previous4, previous5), 'noUpdatesOrDeletes': True, 'allExistingPublicPrivateRows': True, 'expectedApplicationTables': APPLICATION_TABLES, 'frozenInputs': frozen, 'existingSubjectBanksReseeded': False},
                    'authority': {'ownerLocalRehearsalAuthoritySha256': frozen['local-rehearsal-authority.json'], 'localRehearsalApproved': True, 'ownerBankAcceptance': False, 'publicationApproved': False, 'productionWritesApproved': False, 'humanSmeApproved': False}}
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
    mandatory = [ids['skills'][c] for c in MANDATORY_COMPONENTS]
    additional = [ids['skills'][c] for c in ADDITIONAL_COMPONENTS]
    group = [{'key': 'initial_partial_components', 'label': 'Սկզբնական բաղադրիչների մասնակի տվյալներ', 'skillIds': mandatory}]
    policies = {
        'diagnostic': {**copy.deepcopy(common), 'policyKey': 'arm7-u06-learning-only-diagnostic-v1', 'mode': 'diagnostic', 'plannedQuestionCount': len(mandatory), 'hintsAllowed': False, 'baselineRequired': False, 'maximumCompletedBaselines': 1, 'questionCountBySkill': {s: 1 for s in mandatory}, 'deliveredSkillIds': mandatory, 'reportingGroups': copy.deepcopy(group)},
        'practice': {**copy.deepcopy(common), 'policyKey': 'arm7-u06-learning-only-practice-v1', 'mode': 'practice', 'plannedQuestionCount': 8, 'hintsAllowed': True, 'baselineRequired': True, 'deliveredSkillIds': delivered, 'reportingGroups': copy.deepcopy(group) + [{'key': 'noninitial_component_partial', 'label': 'Սկզբնական ստուգումից դուրս բաղադրիչների մասնակի տվյալներ', 'skillIds': additional}]}}
    baseline, academic = reference['baseline'], reference['academic']
    body = {k: copy.deepcopy(baseline['configuration'][k]) for k in ['hinting', 'mastery', 'practice', 'recentRecovery']}
    body['recommendation'] = {'corePolicy': copy.deepcopy(baseline['configuration']['recommendation']['corePolicy'])}
    body['assessmentPolicyContracts'] = list(policies.values())
    require(body['practice']['plannedSessionLength'] == 8, 'Named reference Practice behavior differs')
    authority = {'scope': 'User-authorized owned-local Armenian7 Unit6 rehearsal only; exact bank acceptance remains false', 'ownerLocalRehearsalAuthoritySha256': registration['authority']['ownerLocalRehearsalAuthoritySha256'], 'ownerBankAcceptance': False, 'productionApproval': False, 'humanSmeApproved': False, 'recordings': 'deferred'}
    tables = collections.OrderedDict(runtime_builds=[], learning_model_configurations=[{
        'id': ids['model'], 'model_key': 'armenian7_u06_owned_local_learning_only', 'version_label': 'Հայոց լեզու 7․ տեղային ուսումնական կազմաձև v1',
        'configuration_kind': 'candidate', 'reference_curriculum_release_id': ids['release'], 'source_commit': runtime['sourceCommit'], 'configuration': body,
        'deployment_manifest': {'scope': scope, 'authority': authority, 'baselineReference': {'id': baseline['id'], 'label': baseline['version_label'], 'fingerprint': baseline['snapshot_fingerprint']}, 'assessmentModes': ['diagnostic', 'practice'], 'masteryAndChapterReview': 'unconfigured', 'localOnly': True, 'productionAuthorized': False},
        'notes': 'Candidate only. Root local harness may insert a synthetic approved copy on FIRST insert under owned fixture authority; never update an immutable candidate. No production approval or Armenian empirical calibration.'}],
        learning_model_runtime_bindings=[{'id': ids['runtimeBinding'], 'binding_key': 'armenian7_u06_owned_local', 'curriculum_release_id': ids['release'], 'unit_code': CODE, 'learning_model_configuration_id': ids['model'], 'runtime_build_id': ids['runtime'], 'status': 'inactive', 'notes': 'Existing runtime identity locally seeded by root; source-contract match only, no fresh production deployed-equivalence claim.'}],
        assessment_pools=[], assessment_blueprints=[], assessment_pool_items=[], assessment_blueprint_items=[], assessment_forms=[], assessment_form_items=[], assessment_pool_curriculum_reconciliations=[])
    items = registration['tables']['items']
    for mode, policy in policies.items():
        members = [i for i in items if ids['items'][i['code']]['purpose'] == mode]
        pool, blueprint = ids['pools'][mode], ids['blueprints'][mode]
        tables['assessment_pools'].append({'id': pool, 'code': 'arm7_u06_' + mode, 'unit_code': CODE, 'purpose': mode, 'name': 'Հայոց լեզու 7․ ' + ('Սկզբնական ստուգում' if mode == 'diagnostic' else 'Վարժություններ'), 'is_protected': mode == 'diagnostic', 'status': 'draft', 'metadata': {'authority': authority, 'baselineScope': 'One familiar seven-item snapshot on selected mandatory-content components only; completion at any score, not full official-outcome evidence.', 'protectedQualification': False, 'unseenQualification': False}})
        tables['assessment_blueprints'].append({'id': blueprint, 'blueprint_key': 'arm7_u06_' + mode, 'curriculum_release_id': ids['release'], 'unit_id': ids['unit'], 'assessment_pool_id': pool, 'purpose': mode, 'version_number': 1, 'status': 'draft', 'selection_policy_version': 'explicit-owned-local-learning-only-v1', 'configuration_snapshot': {'assessmentPolicy': policy, 'deliveryScope': {'authority': authority, 'assessmentModes': ['diagnostic', 'practice'], 'masteryAndReview': 'unconfigured'}}, 'item_set_fingerprint': sha([{'id': i['id'], 'code': i['code'], 'version': 1} for i in members])})
        for i in members:
            info = ids['items'][i['code']]
            tables['assessment_pool_items'].append({'pool_id': pool, 'item_id': i['id'], 'enabled': True})
            tables['assessment_blueprint_items'].append({'assessment_blueprint_id': blueprint, 'item_id': i['id'], 'item_code_snapshot': i['code'], 'item_version_snapshot': 1, 'item_template_id': i['item_template_id'], 'template_version_snapshot': 1, 'item_family_id': info['family'], 'variant_key_snapshot': i['variant_key'], 'variant_fingerprint_snapshot': i['variant_fingerprint']})
        tables['assessment_pool_curriculum_reconciliations'].append({'reconciliation_id': ids['reconciliation'], 'assessment_pool_id': pool, 'disposition': 'mapping_updated', 'enabled_item_count': len(members), 'covered_skill_count': len({i['skill_id'] for i in members}), 'covered_item_family_count': len(members), 'covered_learning_outcome_count': len({r['primary_learning_outcome_id'] for r in registration['tables']['item_family_curriculum_reconciliations'] if r['item_family_id'] in {ids['items'][i['code']]['family'] for i in members}}), 'rationale': 'Ten editorial components; seven mandatory-content initial components only. Mixed and additional depth, literal additional outcomes and supporting-only links retain their source classification and coverage limits; no full productive attainment. Optional human work supports only its recorded scope. Familiar completion-only snapshot and intentional Practice, no protected/unseen/whole-outcome qualification.'})
    form = ids['forms']['DA']
    members = [next(i for i in items if i['code'] == c) for c in allocation['startingBaseline']['candidateCodes']]
    tables['assessment_forms'].append({'id': form, 'pool_id': ids['pools']['diagnostic'], 'code': 'arm7_u06_da', 'name': 'Հայոց լեզու 7․ սկզբնական ստուգում', 'form_version': 1, 'status': 'draft', 'metadata': {'expectedQuestionCount': len(mandatory), 'actualQuestionCount': len(members), 'scope': 'One familiar mandatory-content item for each selected initial component; completion at any score, no additional-content gate.', 'unseenQualification': False, 'protectedQualification': False, 'familiarLowStakesCompletionOnly': True}})
    for slot, i in enumerate(members, 1):
        tables['assessment_form_items'].append({'form_id': form, 'item_id': i['id'], 'slot_order': slot, 'metadata': {'scope': CODE, 'version': 1}})
    held = ids['unconfiguredMastery']
    tables['assessment_pools'].append({'id': held['pool'], 'code': 'arm7_u06_mastery_unconfigured', 'unit_code': CODE, 'purpose': 'mastery_check', 'name': 'Հայոց լեզու 7․ յուրացման ստուգումը կազմաձևված չէ', 'is_protected': True, 'status': 'draft', 'metadata': {'available': False, 'scope': 'Empty existing-governance placeholder only; no items, forms, policy or qualification.'}})
    tables['assessment_blueprints'].append({'id': held['blueprint'], 'blueprint_key': 'arm7_u06_mastery_unconfigured', 'curriculum_release_id': ids['release'], 'unit_id': ids['unit'], 'assessment_pool_id': held['pool'], 'purpose': 'mastery_check', 'version_number': 1, 'status': 'draft', 'selection_policy_version': 'unconfigured-learning-only-v1', 'configuration_snapshot': {'wholeUnitMasteryAvailable': False, 'reason': 'Structural release governance only; no Mastery contract, items or policy.'}, 'item_set_fingerprint': sha([])})
    practice_counts = {c: sum(i['component'] == c and i['code'] in allocation['practice']['candidateCodes'] for i in packet['items']) for c in COMPONENTS}
    proposal = {'schemaVersion': 'haiedu-armenian7-local-learning-configuration-v1', 'ids': ids, 'scope': scope, 'tables': tables, 'policies': policies, 'counts': {t: len(r) for t, r in tables.items()}, 'completeCandidateFormsPresent': True,
                'baselineReference': {'id': baseline['id'], 'version': baseline['version_label'], 'fingerprint': baseline['snapshot_fingerprint'], 'namedTechnicalReference': 'Frozen private model-source-metadata.json; exact previously qualified technical reference', 'copiedFields': ['hinting', 'mastery', 'practice', 'recentRecovery', 'recommendation.corePolicy'], 'legacyDiagnosticAndMasterySettingsCopied': False, 'newSubjectCalibrationClaimed': False},
                'academicReference': {'id': academic['id'], 'role': 'Existing active lifecycle identity only; no Mastery/Review policy, threshold or attempt budget configured.'},
                'runtimeReference': {'id': ids['runtime'], 'newBuildInserted': False, 'sourceCommit': runtime['sourceCommit'], 'sourceFiles': runtime['sourceFiles'], 'localSourceContractsMatched': True, 'sqlGradingVerified': runtime['sqlGradingVerified'], 'freshProductionEquivalenceClaimed': False},
                'releaseGovernance': registration['releaseGovernance'], 'practiceItemsPerComponent': practice_counts,
                'practiceExposureLimit': 'Current unchanged runtime uses the finite selected-skill bank up to8; repeated presentation is familiar Practice, not new independent evidence. Actual per-component counts are recorded; no quota padding.',
                'localHarnessInstructions': {'configuration': 'Do not import candidate then promote it. Insert an explicitly synthetic owned-local approved COPY on FIRST insert if required for runtime exercise; retain candidate proposal unchanged.', 'activation': 'Root-owned finite local procedure only. No activation SQL emitted here.', 'teacherTasks': 'Optional private teacher-created feedback templates only; no precreated/assigned task.', 'templateHelpPublication': 'Normal status publication of a new draft guide uses guide_version1→2 and preserves all authored strategy/hint/example fields; do not bypass snapshot triggers or rewrite an old guide.'},
                'localOnly': True, 'productionAuthorized': False, 'productionTouched': False, 'authority': authority}
    proposal['proposalSha256'] = sha(proposal)
    return proposal


def existing_identities(previous, previous2, previous3, previous4, previous5):
    # Prior publication may change lifecycle/review fields, never these stable
    # identities. All other original DB fields remain in the exact152-table
    # before/after inventory; nothing from these shared tables is inserted.
    fields = {'subjects': ['id', 'code'], 'subject_programs': ['id', 'subject_id', 'grade_id', 'curriculum_framework_id'],
              'subject_program_source_bindings': ['subject_program_id', 'framework_document_id', 'subject_standard_document_id', 'programme_document_id'],
              'textbooks': ['id', 'subject_id', 'grade_id', 'edition'],
              'curriculum_source_documents': ['id', 'source_key', 'source_class', 'document_type', 'subject_id', 'grade_id', 'legal_identifier', 'current_amendment_identifier'],
              'curriculum_releases': ['id', 'subject_program_id'], 'units': ['id', 'subject_program_id', 'code']}
    identities = {table: [{k: row[k] for k in keys} for row in previous['tables'][table]] for table, keys in fields.items()}
    for table in ['units', 'curriculum_releases']:
        identities[table] += [{k: row[k] for k in fields[table]} for prior in [previous2, previous3, previous4, previous5] for row in prior['tables'][table]]
    # Project immutable bank content without comparing publication lifecycle
    # fields (which legitimately differ from the original draft registration).
    bank_fields = {
        'skills': ['id', 'subject_id', 'grade_id', 'code', 'name_hy'],
        'item_families': ['id', 'skill_id', 'code'],
        'item_templates': ['id', 'item_family_id', 'code', 'template_kind', 'template_version', 'generation_config'],
        'items': ['id', 'skill_id', 'item_type', 'code', 'prompt_hy', 'prompt_en', 'stimulus', 'config', 'version_no', 'item_template_id', 'variant_key', 'variant_parameters'],
        'item_options': ['id', 'item_id', 'option_key', 'content_hy', 'content_en', 'display_order'],
        'item_answer_keys': ['item_id', 'answer', 'tolerance', 'canonical_unit', 'accepted_units', 'feedback_code'],
        'unit_material_versions': ['id', 'subject_program_id', 'curriculum_release_id', 'unit_id', 'material_key', 'kind', 'version_no', 'sequence_order', 'definition']}
    for table, keys in bank_fields.items():
        identities[table] = [{k: row[k] for k in keys} for prior in [previous, previous2, previous3, previous4, previous5] for row in prior['tables'][table]]
    return identities


def exact_rows(table, rows):
    require(re.fullmatch('[a-z_]+', table), 'Unsupported exact-check table')
    checks = []
    for row in rows:
        key = next(k for k in ('id', 'subject_program_id', 'curriculum_release_id', 'item_id') if k in row)
        # The indexed identity prefilter does not replace full wanted-field JSON
        # equality; it only avoids computing that equality over unrelated rows.
        projection = '(select jsonb_object_agg(f.key,to_jsonb(actual_row)->f.key) from jsonb_array_elements_text(' + jsql(list(row)) + ') f(key))'
        checks.append('if not exists(select 1 from public.' + table + ' actual_row where actual_row.' + key + '=' + lit(row[key]) + '::uuid and ' + projection + '=' + jsql(row) + ") then raise exception 'existing_identity_changed:" + table + "';end if;")
    return ''.join(checks)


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
    aggregate = "select jsonb_build_object('rows',count(*),'md5',md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),''))) from %I.%I r where %s"
    capture = "for inventory_table in select schemaname,tablename from pg_tables where schemaname in('public','private') order by schemaname,tablename loop preserve_predicate:=coalesce(preserve_predicates->>(inventory_table.schemaname||'.'||inventory_table.tablename),'true');execute format(" + lit(aggregate) + ",inventory_table.schemaname,inventory_table.tablename,preserve_predicate) into state;inventory:=inventory||jsonb_build_array(jsonb_build_object('schema',inventory_table.schemaname,'table',inventory_table.tablename,'state',state));end loop;"
    def transaction(body, name):
        guard = "if current_setting(" + lit(LOCAL_SETTING) + ",true) is distinct from " + lit(LOCAL_MARKER) + " then raise exception 'owned_local_only_rehearsal_context_required';end if;"
        guard += "if current_setting(" + lit(LOCAL_DSN_SETTING) + ",true) is distinct from " + lit(LOCAL_MARKER) + " then raise exception 'root_validated_owned_local_dsn_required';end if;"
        guard += "if inet_server_addr() is not null and not(inet_server_addr()<<=inet '127.0.0.0/8' or inet_server_addr()=inet '::1') then raise exception 'owned_local_socket_or_loopback_required';end if;"
        guard += "if (select count(*) from pg_tables where schemaname in('public','private'))<>" + str(APPLICATION_TABLES) + " then raise exception 'current_application_schema_required';end if;"
        sql = "begin;\n-- OWNED LOCAL FIXTURE ONLY. NOT AUTHORIZED FOR PRODUCTION. Compiler does not set its own marker.\nset local lock_timeout='5s';set local statement_timeout='90s';\n"
        sql += "do $preservation$ declare inventory_table record;preserve_predicate text;preserve_predicates jsonb:=" + jsql(predicates) + ";state jsonb;inventory jsonb:='[]';before_rows jsonb;begin " + guard + ''.join(exact_rows(t, r) for t, r in registration['preservation']['requiredExistingIdentities'].items()) + capture + 'before_rows:=inventory;' + '\n'.join(body) + "inventory:='[]';" + capture + "if inventory is distinct from before_rows then raise exception 'preexisting_application_rows_changed';end if;end $preservation$;\ncommit;\n"
        target = output / 'sql' / (name + '.sql')
        require(not target.is_symlink() and target.resolve().is_relative_to(PRIVATE_ROOT / 'compiler-notes'), 'Bounded private SQL output required')
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        target.write_text(sql)
        target.chmod(0o600)
        return {'name': name, 'sha256': sha(sql.encode()), 'bytes': len(sql.encode())}
    existing_guard = ''.join(exact_rows(table, rows) for table, rows in registration['preservation']['requiredExistingIdentities'].items())
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit1Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit1_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit2Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit2_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit3Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit3_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit4Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit4_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit5Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit5_active_pilot_required';end if;"
    skeleton = ['units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    collision = "if exists(select 1 from public.units where code=" + lit(CODE) + ") or exists(select 1 from public.curriculum_releases where id=" + lit(ids['release']) + "::uuid) then raise exception 'new_armenian_unit6_identity_collision';end if;"
    index = [transaction([existing_guard, collision] + [insert(t, tables[t]) for t in skeleton], '001-curriculum-skeleton')]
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
    save(output / 'preservation-exclusions.json', {'predicatesForExactNewRows': predicates, 'existingArmenianRegistryRowsAndUnit1Unit2Unit3Unit4Unit5RemainPreserved': True, 'allPublicPrivateTables': True, 'learnerFenceExceptionsAllowed': False, 'configurationSqlEmitted': False, 'reason': 'Candidate immutable model must not be inserted then promoted; root seeds an explicitly synthetic approved COPY on first local insert.'})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private-input', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--runtime-proof', type=Path)
    parser.add_argument('--existing-registration', type=Path)
    parser.add_argument('--reference-metadata', type=Path)
    parser.add_argument('--local-only', action='store_true')
    args = parser.parse_args()
    if not args.local_only:
        parser.error('Explicit --local-only is required; no production mode exists')
    private = args.private_input.resolve()
    output = args.output or private / 'compiler-notes'
    registration, proposal = build(private, output, args.runtime_proof or private / 'local-runtime-proof.json', args.existing_registration or EXISTING_REGISTRATION, args.reference_metadata or private / 'model-source-metadata.json', local_only=args.local_only)
    print(js({'compiledOnly': True, 'localOnly': True, 'registrationSha256': registration['registrationSha256'], 'proposalSha256': proposal['proposalSha256'], 'questions': sum(registration[k] for k in ['practiceItems', 'diagnosticItems']), 'diagnostic': registration['diagnosticItems'], 'practice': registration['practiceItems'], 'guides': registration['counts']['unit_material_versions'], 'productionAuthorized': False, 'approvalOrActivationIncluded': False}))


if __name__ == '__main__':
    main()
