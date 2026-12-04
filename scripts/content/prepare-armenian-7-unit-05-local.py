#!/usr/bin/env python3
"""Compile Armenian7 Unit5 for an explicitly owned local rehearsal only.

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
import uuid

ROOT = Path(__file__).resolve().parents[2]
CODE = 'ARM7-U05'
NAMESPACE = 'https://www.haiedu.am/armenian7/unit05/local/20261204/'
LOCAL_SETTING = 'haiedu.owned_local_content_rehearsal'
LOCAL_DSN_SETTING = 'haiedu.owned_local_dsn_verified'
LOCAL_MARKER = 'ARM7-U05:20261204'
EXISTING_REGISTRATION = Path('/workspace/armenian-7-unit-01-publication-private-20261203/curriculum/registration.json')
PRIVATE_ROOT = Path('/workspace/armenian-7-unit-05-private-20261204')
APPLICATION_TABLES = 152
COMPONENTS = [f'{CODE}-S{n:02d}' for n in range(1, 10)]
INITIAL_COMPONENTS = COMPONENTS[:7]
NONINITIAL_COMPONENTS = COMPONENTS[7:]
# Legacy local-harness names describe outcome/entry groups, not content requirements.
MANDATORY_COMPONENTS = INITIAL_COMPONENTS
ADDITIONAL_COMPONENTS = NONINITIAL_COMPONENTS
EXISTING_UNIT2_REGISTRATION = Path('/workspace/armenian-7-unit-02-publication-private-20261203/curriculum/registration.json')
EXISTING_UNIT2_PUBLICATION = Path('/workspace/armenian-7-unit-02-publication-private-20261203/production/independent-publication-readback.json')
EXISTING_UNIT3_REGISTRATION = Path('/workspace/armenian-7-unit-03-publication-private-20261204/curriculum/registration.json')
EXISTING_UNIT3_PUBLICATION = Path('/workspace/armenian-7-unit-03-publication-private-20261204/production/independent-publication-readback.json')
EXISTING_UNIT4_REGISTRATION = Path('/workspace/armenian-7-unit-04-publication-private-20261204/curriculum/registration.json')
EXISTING_UNIT4_PUBLICATION = Path('/workspace/armenian-7-unit-04-publication-private-20261204/production/final-readback.json')
INPUT_FILES = {'unit5-component-contract.json', 'source-adoption.json', 'component-trace-adoption.json', 'question-candidates.json', 'authored-materials.json', 'allocation-proposal.json', 'author-comparison.json', 'local-rehearsal-authority.json', 'local-runtime-proof.json', 'model-source-metadata.json'}
MANDATORY_OUTCOME_KEYS = ['programme-t28-r5-c0-p' + str(n) for n in (1, 2, 3)]
ADDITIONAL_OUTCOME_KEYS = ['programme-t28-r5-c0-p' + str(n) for n in (5, 6, 7)]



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


def outcome_key(outcome):
    loc = outcome['locator']
    require(set(loc) >= {'table', 'row', 'cell', 'paragraphIndex'}, 'Literal source coordinates required')
    require(all(isinstance(loc[k], int) and loc[k] >= 0 for k in ('table', 'row', 'cell', 'paragraphIndex')), 'Invalid literal source coordinates')
    return 'programme-t{table}-r{row}-c{cell}-p{paragraphIndex}'.format(**loc)


def validate_normative_alignment(sm):
    """Keep derived legal links explicit; never turn them into printed codes."""
    require(sm['schemaVersion'] == 'armenian7-unit5-source-map-v2', 'Reviewed V2 per-outcome normative alignment required')
    topic = sm['firstOfficialTopic']
    outcomes = topic['mandatoryOutcomes'] + topic['additionalOutcomes']
    require(len(outcomes) == 6, 'Six literal programme outcomes required')
    sources = sm['sources']
    expected_provenance = {
        'programmeAnnexSha256': sources['programme']['annexSha256'],
        'subjectStandardAnnexSha256': sources['subjectStandard']['annexSha256'],
        'nationalOfficialInlineHtmlSha256': sources['nationalFramework']['officialInlineHtmlSha256'],
        'nationalDerivedAnnex2TextSha256': sources['nationalFramework']['derivedAnnex2TextSha256'],
    }
    for outcome in outcomes:
        refs, standards = outcome['currentNationalFrameworkReferences'], outcome['subjectStandardReferences']
        require(isinstance(refs, list) and refs and len(refs) == len(set(refs)) and all(isinstance(r, str) and re.fullmatch(r'Annex2\.paragraph10\([1-9][0-9]*\)', r) for r in refs),
                'Nonempty literal national locator strings required; no invented printed H codes')
        require(isinstance(standards, list) and standards and len(standards) == len(set(standards)) and all(isinstance(r, str) and re.fullmatch(r'DOCX\.body\.table\[2\]\.row\[[0-9]+\]\.cell\[2\]\.paragraph\[0\]', r) for r in standards),
                'Nonempty Armenian-Language Grade7 table2 locator strings required')
        alignment = outcome['editorialNormativeAlignment']
        require(alignment['relationship'] == 'editorial_semantic_partial' and alignment['notPrintedInProgramme'] is True and alignment['notOfficialTopicCode'] is True and alignment['fullAttainmentClaimed'] is False,
                'Derived semantic partial links must not be presented as printed identifiers or full attainment')
        require(all(isinstance(alignment[k], str) and alignment[k].strip() for k in ('basis', 'limits')), 'Every derived normative link needs an explicit basis and limit')
        provenance = alignment['sourceProvenance']
        require(isinstance(provenance, dict) and all(provenance.get(k) == v for k, v in expected_provenance.items()) and provenance.get('nationalDerivedTextIsNotAnOfficialStandaloneAnnexFile') is True,
                'Normative alignment must preserve actual official/extraction source provenance')
        require(all(isinstance(v, str) and re.fullmatch('[a-f0-9]{64}', v) for k, v in provenance.items() if k.endswith('Sha256')), 'Exact normative provenance hashes required')


def validate_component_contract(contract, sm, source_map, private):
    require(contract['schemaVersion'] == 'haiedu-armenian7-unit5-component-contract-v1' and contract['unit'] == CODE and contract['rootAdopted'] is True,
            'Exact root-adopted Unit5 component contract required')
    require(contract['componentContractSha256'] == sha({k: v for k, v in contract.items() if k != 'componentContractSha256'}), 'Component contract canonical self-hash differs')
    require(contract['sourceMapSha256'] == sm['sourceMapSha256'] and contract['sourceMapFileSha256'] == sha(source_map.read_bytes()), 'Component/source map byte bindings differ')
    adoption_path, amendment_path = private / 'source-adoption.json', private / 'component-trace-adoption.json'
    adoption, amendment = load(adoption_path), load(amendment_path)
    require(contract['sourceAdoptionSha256'] == sha(adoption_path.read_bytes()) and contract['componentTraceAdoptionSha256'] == sha(amendment_path.read_bytes()), 'Actual root source/trace adoption file bindings differ')
    require(adoption['rootAdopted'] is True and adoption['sourceMapSha256'] == sm['sourceMapSha256'] and adoption['sourceMapFileSha256'] == sha(source_map.read_bytes()) and adoption['components'] == 9,
            'Actual root adoption must bind this exact source map and nine-component scope')
    require(adoption['initialComponents'] == INITIAL_COMPONENTS and adoption['noninitialComponents'] == NONINITIAL_COMPONENTS and adoption['primaryOutcomeParagraphIndexes'] == [1] * 7 + [5, 6] and adoption['skillMappingType'] == 'derived_supporting', 'Actual root initial/primary/mapping boundary differs')
    require(adoption['publicationApproved'] is False and adoption['humanSmeApproved'] is False and contract['productionAuthorized'] is False and contract['ownerBankAcceptance'] is False and contract['humanSmeApproved'] is False,
            'Editorial source adoption is not publication, bank or human specialist acceptance')
    require(amendment['schemaVersion'] == 'haiedu-armenian7-unit5-root-component-trace-amendment-v1' and amendment['rootAdopted'] is True and amendment['adoptionSha256'] == sha({k: v for k, v in amendment.items() if k != 'adoptionSha256'}), 'Actual canonical root M3 trace amendment required')
    require(amendment['sourceMapSha256'] == sm['sourceMapSha256'] and amendment['sourceMapFileSha256'] == sha(source_map.read_bytes()) and amendment['officialSourceBytesChanged'] is False and amendment['primaryOutcomesUnchanged'] is True and amendment['initialGateUnchanged'] is True and amendment['skillMappingType'] == 'derived_supporting' and amendment['publicationOrHumanSmeAcceptance'] is False,
            'M3 amendment must preserve exact source, primary outcomes, entry gate and acceptance boundary')
    topic = sm['firstOfficialTopic']
    mandatory = [outcome_key(o) for o in topic['mandatoryOutcomes']]
    additional = [outcome_key(o) for o in topic['additionalOutcomes']]
    require(mandatory == MANDATORY_OUTCOME_KEYS and additional == ADDITIONAL_OUTCOME_KEYS, 'Exact reviewed Theme5 outcome paragraphs required')
    require(contract['mandatoryOutcomeKeys'] == mandatory and contract['additionalOutcomeKeys'] == additional, 'Only the exact literal outcome order may be used')
    official = {outcome_key(o): (o, level) for level, rows in [('mandatory', topic['mandatoryOutcomes']), ('additional', topic['additionalOutcomes'])] for o in rows}
    content = {outcome_key(o): level for level, rows in [('mandatory', topic['mandatoryContent']), ('additional', topic['additionalContent'])] for o in rows}
    m3_components = [COMPONENTS[n - 1] for n in (3, 6, 7)]
    additions = amendment['additions']
    require([r['componentCode'] for r in additions] == m3_components and all(r['outcome'] == official[MANDATORY_OUTCOME_KEYS[2]][0] and isinstance(r['basis'], str) and r['basis'].strip() and isinstance(r['coverage'], str) and r['coverage'].strip() for r in additions),
            'Only one exact literal M3 addition on each of S03/S06/S07 is authorized')
    source_components = {r['componentCode']: r for r in sm['editorialComponents']}
    require(list(source_components) == COMPONENTS, 'Source map must contain exactly the nine adopted editorial components')
    rows = contract['components']
    require([r['componentCode'] for r in rows] == COMPONENTS and contract['initialComponents'] == INITIAL_COMPONENTS and contract['noninitialComponents'] == NONINITIAL_COMPONENTS,
            'Nine components and exact seven-component initial scope required')
    for row in rows:
        code = row['componentCode']; keys = row['programmeOutcomeKeys']; contents = row['contentLocatorKeys']
        source_component = source_components[code]
        expected_keys = [outcome_key(r) for r in source_component['programmeTrace']]
        if code in m3_components:
            require(MANDATORY_OUTCOME_KEYS[2] not in expected_keys, 'M3 must remain a separately recorded root amendment, not an in-place source-map edit')
            expected_keys.append(MANDATORY_OUTCOME_KEYS[2])
        require(keys == expected_keys and row['primaryOutcomeKey'] == outcome_key({'locator': source_component['recommendedPrimaryOutcomeLocator']}), 'Component outcome links must equal original source trace plus the exact bounded M3 amendment')
        require(contents == [outcome_key({'locator': r}) for r in source_component['mandatoryContentTrace'] + source_component['additionalContentTrace']], 'Component content links must remain exactly those in the immutable source map')
        require(keys and len(keys) == len(set(keys)) and set(keys) <= official.keys() and row['primaryOutcomeKey'] in keys, 'Every component needs exact supported outcomes and an explicit family primary anchor')
        require(contents and len(contents) == len(set(contents)) and set(contents) <= content.keys(), 'Every component needs exact literal content support')
        require(row['mappingType'] == 'derived_supporting' and isinstance(row['coverageRationale'], str) and row['coverageRationale'].strip(), 'Partial supporting evidence and an explicit bounded rationale are required')
        require(row['sourceOutcomeLevel'] == source_component['outcomeSourceLevel'] == ('mandatory-partial' if code in INITIAL_COMPONENTS else 'additional-direct-partial'), 'Explicit mandatory/additional partial outcome source scope differs')
        require(row['initiallyGated'] is (code in INITIAL_COMPONENTS), 'Article components must never become initial gates')
        expected_outcome = 'mandatory' if code in INITIAL_COMPONENTS else 'additional'
        expected_content = 'additional' if code == COMPONENTS[8] else 'mandatory'
        require(official[row['primaryOutcomeKey']][1] == row['outcomeRequirementLevel'] == expected_outcome, 'Mandatory and additional outcome anchors must remain separate')
        require(row['contentRequirementLevel'] == expected_content and all(content[k] == expected_content for k in contents), 'Basic article mandatory content and additional article taxonomy must stay distinct')
        if code == COMPONENTS[7]:
            require(set(keys) == {ADDITIONAL_OUTCOME_KEYS[0]} and row['primaryOutcomeKey'] == ADDITIONAL_OUTCOME_KEYS[0] and contents == ['programme-t28-r7-c0-p4'], 'Basic article use must support literal A1 while retaining mandatory content and no initial gate')
        if code == COMPONENTS[8]:
            require(set(keys) == set(ADDITIONAL_OUTCOME_KEYS[:2]) and row['primaryOutcomeKey'] == ADDITIONAL_OUTCOME_KEYS[1] and contents == ['programme-t28-r7-c0-p6'], 'Additional article taxonomy/replacement must retain A2 primary/A1 secondary support and additional content')
        require(not row.get('automaticFullOutcomeAttainment', False), 'Finite questions cannot certify full productive/oral/social outcomes')
    return {row['componentCode']: row for row in rows}


def trace_keys(guide, all_outcomes, components):
    keys = []
    for trace in guide['programmeTrace']:
        key = trace['outcomeKey'] if 'outcomeKey' in trace else outcome_key({'locator': trace.get('locator', trace)})
        require(key in all_outcomes, 'Only an exact literal official outcome may be a support anchor')
        keys.append(key)
    require(len(keys) == len(set(keys)), 'Distinct literal outcome support required')
    row = components[guide['componentCode']]
    require(set(keys) == set(row['programmeOutcomeKeys']) and guide['sourceOutcomeLevel'] == row['sourceOutcomeLevel'], 'Frozen component outcome trace or source level differs')
    content_keys = {trace['internalLocatorId'] if 'internalLocatorId' in trace else outcome_key({'locator': trace.get('locator', trace)}) for trace in guide.get('contentTrace', [])}
    require(content_keys == set(row['contentLocatorKeys']), 'Exact mandatory/additional content trace differs')
    return keys


def frozen_source_map(private, freeze):
    candidate = Path(freeze['sourceMap']['path'])
    path = (candidate if candidate.is_absolute() else ROOT / candidate).resolve()
    require(path.is_relative_to(private) or path.is_relative_to(ROOT / 'docs/content'), 'Source map must be in this private packet or the content documentation scope')
    require(sha(path.read_bytes()) == freeze['sourceMap']['sha256'], 'Frozen source-map bytes differ')
    return path


def validate_inputs(private, runtime_path, existing_path, reference_path):
    freeze = load(private / 'local-compilation-inputs.json')
    require(freeze['schemaVersion'] == 'haiedu-armenian7-unit5-local-inputs-v1' and freeze['unit'] == CODE, 'Unit5 exact frozen local manifest required')
    require(freeze.get('compilerReady') is True and freeze.get('localSqlPreparationApproved') is True, 'Root final freeze and explicit local SQL preparation authority required; no SQL emitted')
    require(INPUT_FILES <= set(freeze['files']), 'Missing explicitly frozen compiler input')
    for name, digest in freeze['files'].items():
        path = (private / name).resolve()
        require(path.is_relative_to(private) and re.fullmatch('[a-f0-9]{64}', digest) and sha(path.read_bytes()) == digest, 'Frozen input differs: ' + name)
    source_map = frozen_source_map(private, freeze)
    require(existing_path.resolve() == EXISTING_REGISTRATION == Path(freeze['previousRegistration']['path']).resolve() and sha(existing_path.read_bytes()) == freeze['previousRegistration']['sha256'], 'Prior Unit1 registration identity proof differs')
    require(runtime_path.resolve() == private / 'local-runtime-proof.json' and reference_path.resolve() == private / 'model-source-metadata.json', 'Runtime/reference metadata must be exact private frozen inputs')
    packet, materials, allocation, comparison, acceptance = [load(private / name) for name in ['question-candidates.json', 'authored-materials.json', 'allocation-proposal.json', 'author-comparison.json', 'local-rehearsal-authority.json']]
    require(acceptance['unit'] == CODE and acceptance['localRehearsalApproved'] is True and bool(acceptance['ownerQuote'].strip()), 'Exact user-authorized local rehearsal scope required')
    require(acceptance['ownerQuote'] == "let's do the next thing on our agenda", 'Retain the actual Unit5 preparation instruction without inventing publication approval')
    require(all(acceptance[k] is False for k in ['publicationApproved', 'productionWritesApproved', 'ownerBankAcceptance', 'humanSmeApproved']), 'Local authority cannot confer bank, production or human approval')
    sm = load(source_map)
    require(sm['sourceMapSha256'] == sha({k: v for k, v in sm.items() if k != 'sourceMapSha256'}), 'Source-map self-hash differs')
    topic = sm['firstOfficialTopic']
    require(topic['title']['verbatim'].strip().casefold() == 'դերանուն' and topic['table'] == 28 and topic['tables'] == [28, 29, 30], 'Literal Pronoun topic source boundary differs')
    require(len(topic['mandatoryOutcomes']) == 3 and len(topic['additionalOutcomes']) == 3, 'Retain all three mandatory and all three additional literal outcome paragraphs')
    require([x['printedIdentifier'] for x in topic['mandatoryOutcomes']] == [None] * 3, 'Mandatory paragraphs are unnumbered; never fabricate printed codes')
    require([x['printedIdentifier'] for x in topic['additionalOutcomes']] == ['1․', '2․', '3․'], 'Retain separately printed additional identifiers')
    validate_normative_alignment(sm)
    official = {outcome_key(o): (o, level) for level, rows in [('mandatory', topic['mandatoryOutcomes']), ('additional', topic['additionalOutcomes'])] for o in rows}
    component_contract = load(private / 'unit5-component-contract.json')
    components = validate_component_contract(component_contract, sm, source_map, private)
    counts = freeze['counts']
    actual = {'questions': len(packet['items']), 'startingSnapshot': len(allocation['startingBaseline']['candidateCodes']), 'practice': len(allocation['practice']['candidateCodes']), 'guides': len(materials['guides']), 'optionalFeedbackTeacherTemplates': len(materials['teacherTasks'])}
    require(counts == actual and counts['startingSnapshot'] == 7 and counts['guides'] == 9 and counts['optionalFeedbackTeacherTemplates'] == 2 and counts['questions'] == counts['startingSnapshot'] + counts['practice'], 'Frozen authored counts or D7/nine-guide/two-template scope differ')
    require(freeze['expectedApplicationTables'] == APPLICATION_TABLES, 'Expected current application schema differs')
    require([g['componentCode'] for g in materials['guides']] == COMPONENTS, 'Nine ordered editorial guides required')
    for guide in materials['guides']:
        trace_keys(guide, official, components)
        pages = guide['definition']['source']['printedPages']
        require(guide['definition']['schemaVersion'] == 'teaching-guide-v1' and pages and all(isinstance(n, int) and 95 <= n <= 124 for n in pages), 'Guide contract or literal pages differ')
    require(all(t['optional'] is True and t['definition']['schemaVersion'] == 'teacher-task-v1' and t['definition']['assessment'] == {'kind': 'feedback'} and t['definition']['response'] == {'kind': 'document', 'allowedFormats': ['pdf', 'docx']} for t in materials['teacherTasks']), 'Private optional feedback-only document templates required')
    codes = {x['code'] for x in packet['items']}; diagnostic = allocation['startingBaseline']['candidateCodes']; practice = allocation['practice']['candidateCodes']
    response_counts = dict(collections.Counter(i['responseType'] for i in packet['items']))
    require(response_counts == freeze['responseTypeCounts'] and set(response_counts) <= {'single_choice', 'typed_fields'} and all(isinstance(n, int) and n > 0 for n in response_counts.values()), 'Exact frozen supported response counts required')
    question_sha = freeze['files']['question-candidates.json']; material_sha = freeze['files']['authored-materials.json']
    require(len(codes) == counts['questions'] and allocation['candidatePacketSha256'] == question_sha and len(set(diagnostic)) == 7 and len(set(practice)) == len(practice) and not set(diagnostic) & set(practice) and set(diagnostic) | set(practice) == codes, 'Exact disjoint D7/Practice allocation required')
    require(collections.Counter(x['component'] for x in packet['items'] if x['code'] in diagnostic) == collections.Counter(MANDATORY_COMPONENTS), 'Diagnostic must cover each of the seven initial mandatory-partial components exactly once')
    require({x['component'] for x in packet['items'] if x['code'] in practice} == set(COMPONENTS), 'Practice must deliver every configured component; record shortfalls rather than pad')
    book_sha = sm['sources']['textbook']['sha256']
    require(all(x['code'].startswith(CODE + '-') and x['component'] in COMPONENTS and x['responseType'] in ('single_choice', 'typed_fields') and x['version'] == 1 and x['source']['textbookSha256'] == book_sha and x['source']['printedPages'] and all(95 <= n <= 124 for n in x['source']['printedPages']) for x in packet['items']), 'Unsupported item/source scope')
    require(comparison['scope']['candidateSha256'] == question_sha and comparison['scope']['materialsSha256'] == material_sha and comparison['scope']['applicablePriorItems'] == 171 and comparison['scope']['applicablePriorVersions'] >= 171, 'Comparison must include the exact published Unit1/Unit2/Unit3/Unit4 bank and new packet')
    require(comparison.get('blockingContentDefects') == [] and comparison.get('historyFreshnessPending') is False, 'Current whole-bank comparison with no unresolved content blocker required')
    runtime, previous, reference = load(runtime_path), load(existing_path), load(reference_path)
    for key, path in [('previousUnit2Registration', EXISTING_UNIT2_REGISTRATION), ('previousUnit2Publication', EXISTING_UNIT2_PUBLICATION), ('previousUnit3Registration', EXISTING_UNIT3_REGISTRATION), ('previousUnit3Publication', EXISTING_UNIT3_PUBLICATION), ('previousUnit4Registration', EXISTING_UNIT4_REGISTRATION), ('previousUnit4Publication', EXISTING_UNIT4_PUBLICATION)]:
        require(Path(freeze[key]['path']).resolve() == path and not path.is_relative_to(ROOT) and sha(path.read_bytes()) == freeze[key]['sha256'], 'Exact published reference differs: ' + key)
    previous2, publication2 = load(EXISTING_UNIT2_REGISTRATION), load(EXISTING_UNIT2_PUBLICATION)
    previous3, publication3 = load(EXISTING_UNIT3_REGISTRATION), load(EXISTING_UNIT3_PUBLICATION)
    previous4, publication4 = load(EXISTING_UNIT4_REGISTRATION), load(EXISTING_UNIT4_PUBLICATION)
    for prior in [previous, previous2, previous3, previous4]:
        require(prior['registrationSha256'] == sha({k: v for k, v in prior.items() if k != 'registrationSha256'}), 'Prior publication registration self-hash differs')
    require(publication2['manifestSha256'] == '73db250ae8faec7945111bd9376883ffb6283cc2e635ec844f363418d7ff0230' and publication2['releaseStatus'] == 'pilot' and publication2['approvedVersions'] == 69 and publication2['guides'] == 10 and publication2['applicationTables'] == APPLICATION_TABLES, 'Actual prior Unit2 publication proof required')
    require(publication3['manifestSha256'] == '6a745ee8aa93cb226c96a145de7287563ff3c22608ecf3d1aa65e2267a93b871' and publication3['releaseStatus'] == 'pilot' and publication3['approvedVersions'] == 34 and publication3['guides'] == 6 and publication3['applicationTables'] == APPLICATION_TABLES, 'Actual prior Unit3 publication proof required')
    require(publication4['manifestSha256'] == 'a65b681333dd6a4a5c1f56385c423580283028ba4b42ce78945e3df2e8f20488' and publication4['releaseStatus'] == 'pilot' and publication4['approvedVersions'] == 40 and publication4['guides'] == 7 and publication4['applicationTables'] == APPLICATION_TABLES, 'Actual prior Unit4 publication proof required')
    require(previous4['ids']['release'] == 'aa067874-256b-5578-aadb-a4f8e7c123c7', 'Retain actual existing Unit4 release identity')
    require(previous2['ids']['release'] == 'e0927b9d-1da5-5713-a883-822c1a9ccdf3' and previous2['ids']['unit'] == 'f7d6bab2-abfb-53f2-acd5-0641023b89f6', 'Retain actual existing Unit2 identities')
    require(previous3['ids']['release'] == '92fa38eb-f3fb-5a06-8fcd-f05e3bf6853b', 'Retain actual existing Unit3 release identity')
    before = previous['ids']
    require(all(prior['ids'][k] == before[k] for prior in [previous2, previous3, previous4] for k in ['subject', 'programme', 'grade', 'framework', 'textbook', 'sourceDocuments', 'runtime']), 'All four units must reuse the actual formal programme/source/runtime identities')
    require(before['subject'] == '1207f317-7205-5036-bfb6-249ab46b86af' and before['programme'] == '04e08cfb-0256-52a0-b3ca-24cb5ce8c897' and before['release'] == '87c34c7c-598a-5c70-94d0-f5e65129c814', 'Reuse actual existing formal Armenian programme and Unit1 release')
    require(sum(len(prior['tables']['items']) for prior in [previous, previous2, previous3, previous4]) == 171, 'Exact four-unit prior bank scope differs')
    require(runtime['localOnly'] is True and runtime['productionAuthorized'] is False and runtime['policyContract'] == 'haiedu-assessment-policy-v5' and set(runtime['responseTypes']) == {'single_choice', 'typed_fields'} and runtime['responseCapabilities'] == {'typed_fields': 'haiedu-typed-fields-v1'}, 'Existing local response capability proof required')
    require(runtime['localSessionGuard'] == {'setting': LOCAL_SETTING, 'value': LOCAL_MARKER}, 'Owned-local marker differs')
    require(runtime.get('rootSourceCommitVerified') is True, 'Root-owned source commit/currentness verification must be frozen; compiler performs no Git calls')
    require(runtime['runtimeId'] == before['runtime'] == reference['runtimeReference']['id'] and reference['academic']['status'] == 'active', 'Reuse existing runtime and active academic identity')
    required = {'supabase/functions/_shared/typed-fields.mjs', 'supabase/functions/_shared/assessment-policy.mjs', 'supabase/functions/submit-answer/index.ts', 'supabase/functions/get-session-item/index.ts', 'supabase/functions/manage-content-quality/index.ts', 'supabase/migrations/20261020140928_sprint_16_1b_typed_fields.sql'}
    require(required <= runtime['sourceFiles'].keys() and re.fullmatch('[a-f0-9]{40}', runtime['sourceCommit']), 'Current typed/policy/serving/QA source hashes required')
    for name, digest in runtime['sourceFiles'].items():
        path = (ROOT / name).resolve()
        require(path.is_relative_to(ROOT) and sha(path.read_bytes()) == digest, 'Local runtime source drift: ' + name)
    return packet, materials, allocation, acceptance, sm, runtime, previous, previous2, previous3, previous4, reference, freeze, source_map, components


def build(private, output, runtime_path, existing_path, reference_path, *, local_only=False):
    require(local_only, 'Only explicit --local-only compilation is supported; no production mode exists')
    private, output = private.resolve(), output.resolve()
    require(private == PRIVATE_ROOT and not private.is_relative_to(ROOT) and output == private / 'compiler-notes', 'Restricted inputs/outputs must stay in the designated private directory')
    packet, materials, allocation, acceptance, sm, runtime, previous, previous2, previous3, previous4, reference, freeze, source_map, components = validate_inputs(private, runtime_path, existing_path, reference_path)
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp_path = output / 'prepared-at.json'
    if not stamp_path.exists():
        save(stamp_path, {'preparedAt': datetime.now(timezone.utc).isoformat(), 'scope': 'owned-local-only inactive compilation'})
    stamp = load(stamp_path)['preparedAt']
    before = previous['ids']
    ids = {'namespace': NAMESPACE, **{k: copy.deepcopy(before[k]) for k in ['subject', 'programme', 'grade', 'framework', 'textbook', 'sourceDocuments']},
           'unit': uid('unit'), 'release': uid('release'), 'reconciliation': uid('reconciliation'), 'existingUnit1Release': before['release'], 'existingUnit1Unit': before['unit'], 'existingUnit2Release': previous2['ids']['release'], 'existingUnit2Unit': previous2['ids']['unit'], 'existingUnit3Release': previous3['ids']['release'], 'existingUnit3Unit': previous3['ids']['unit'], 'existingUnit4Release': previous4['ids']['release'], 'existingUnit4Unit': previous4['ids']['unit'],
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
    title = 'Հայոց լեզու 7. Դերանուն'
    add('units', id=unit, subject_program_id=programme, code=CODE, title_hy=title, title_en='Armenian Language7. Pronouns', sequence_order=5, status='draft')
    topic_id = uid('topic:programme-theme5')
    add('topics', id=topic_id, unit_id=unit, code=CODE + '-T5', title_hy='Դերանուն', title_en='Pronouns', sequence_order=1, status='draft')
    frozen = dict(freeze['files'])
    frozen.update({'local-compilation-inputs.json': sha((private/'local-compilation-inputs.json').read_bytes()), str(existing_path): sha(existing_path.read_bytes()), str(source_map): sha(source_map.read_bytes()), str(EXISTING_UNIT2_REGISTRATION): sha(EXISTING_UNIT2_REGISTRATION.read_bytes()), str(EXISTING_UNIT2_PUBLICATION): sha(EXISTING_UNIT2_PUBLICATION.read_bytes()), str(EXISTING_UNIT3_REGISTRATION): sha(EXISTING_UNIT3_REGISTRATION.read_bytes()), str(EXISTING_UNIT3_PUBLICATION): sha(EXISTING_UNIT3_PUBLICATION.read_bytes()), str(EXISTING_UNIT4_REGISTRATION): sha(EXISTING_UNIT4_REGISTRATION.read_bytes()), str(EXISTING_UNIT4_PUBLICATION): sha(EXISTING_UNIT4_PUBLICATION.read_bytes())})
    snapshot = {'schemaVersion': 'haiedu-armenian7-local-source-snapshot-v1', 'scope': 'Official Pronoun topic, printed95–124; seven mandatory-partial initial components, one mandatory-content/additional-outcome article component and one additional article component; literal official paragraphs remain separately registered.',
                'sources': sm['sources'], 'officialTopic': topic, 'subjectStandardAlignment': sm['subjectStandardAlignment'], 'nationalAlignment': sm['nationalAlignment'],
                'sourceMapSha256': sm['sourceMapSha256'], 'sourceMapFileSha256': sha(source_map.read_bytes()), 'componentContractSha256': frozen['unit5-component-contract.json'], 'localOnly': True, 'productionAuthorized': False,
                'wholeThemeAttainment': False, 'humanSmeApproved': False, 'recordings': 'deferred', 'masteryReview': 'unconfigured',
                'componentCodesAreEditorial': True, 'startingCheck': {'forms': 1, 'itemsPerForm': 7, 'onePerMandatoryEditorialComponent': True, 'initialComponentCodes': INITIAL_COMPONENTS, 'noninitialComponentCodes': NONINITIAL_COMPONENTS, 'additionalContentNotInitiallyGated': True, 'supportingArticleContentNotInitiallyGated': True, 'completionOnly': True, 'unseenQualification': False},
                'existingFormalProgrammeReused': True, 'existingUnit1Release': before['release'], 'existingUnit2Release': previous2['ids']['release'], 'existingUnit3Release': previous3['ids']['release'], 'existingUnit4Release': previous4['ids']['release'], 'sourceIdsUnchanged': True}
    add('curriculum_reconciliation_runs', id=recon, reconciliation_key='armenian7_unit05_local_20261204', subject_program_id=programme, unit_id=unit, framework_document_id=docs['framework'], subject_standard_document_id=docs['standard'], programme_document_id=docs['programme'], status='complete', source_snapshot=snapshot, completed_at=stamp, reviewed_by=None, notes='Technical scoped source alignment only; no owner bank/production/human SME acceptance or full oral/autonomous production attainment.')
    add('curriculum_releases', id=release, release_key='armenian7_unit05_owned_local_v1', subject_program_id=programme, release_number=5, version_label='Հայոց լեզու 7. Դերանուն · տեղային նախագիծ', status='draft', provenance_quality='exact', reconciliation_id=recon, predecessor_release_id=None, source_snapshot=snapshot, content_fingerprint=sha({'questions': packet, 'materials': materials, 'allocation': allocation}), activated_at=None, activated_by=None, notes='Owned local Unit5 candidate only; existing Unit1/Unit2/Unit3/Unit4 releases/sessions/registry/drafts remain exact. No production publication authority, learner reset, supersession or official school marks.')
    add('curriculum_release_units', curriculum_release_id=release, unit_id=unit, unit_code_snapshot=CODE, title_hy_snapshot=title, title_en_snapshot='Armenian Language7. Pronouns', sequence_order_snapshot=5)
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
        add('learning_outcomes', id=oid, topic_id=topic_id, official_code=outcome['printedIdentifier'], statement_hy=outcome['verbatim'], statement_en=None, source_reference='N37-Ն / N51-Ն; Grade7 Pronoun topic; ' + locator, sequence_order=n, status='draft', source_document_id=docs['programme'], source_locator=locator, requirement_level=level, source_transcription_notes=note)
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
        disposition = 'partial_mandatory_scope' if component['outcomeRequirementLevel'] == 'mandatory' else 'additional_only'
        rationale = js({'kind': disposition, 'basis': component['coverageRationale'], 'programmeTrace': g['programmeTrace'], 'contentTrace': g.get('contentTrace', []),
                        'contentRequirementLevel': component['contentRequirementLevel'], 'outcomeRequirementLevel': component['outcomeRequirementLevel'],
                        'sourceOutcomeLevel': component['sourceOutcomeLevel'], 'initiallyGated': component['initiallyGated'], 'automaticFullOutcomeAttainment': False})
        add('skills', id=sid, subject_id=subject, grade_id=grade, code=code, name_hy=g['definition']['title'], name_en=None, description_hy=None, description_en=rationale, layer='application', sequence_order=seq, status='draft')
        mapping = [{'learningOutcomeId': oid, 'mappingType': 'derived_supporting', 'rationale': rationale} for oid in links]
        add('curriculum_release_skills', curriculum_release_id=release, skill_id=sid, skill_code_snapshot=code, name_hy_snapshot=g['definition']['title'], name_en_snapshot=None, description_hy_snapshot=None, description_en_snapshot=rationale, layer_snapshot='application', sequence_order_snapshot=seq, disposition_snapshot=disposition, rationale_snapshot=rationale, outcome_mapping_snapshot=mapping)
        add('skill_curriculum_reconciliations', reconciliation_id=recon, skill_id=sid, disposition='mapping_updated', rationale=rationale)
        for oid in links:
            add('skill_outcome_curriculum_mappings', reconciliation_id=recon, skill_id=sid, learning_outcome_id=oid, mapping_type='derived_supporting', rationale=rationale)
            add('skill_outcomes', skill_id=sid, learning_outcome_id=oid)
            pages = g['definition']['source']['printedPages']
            section = 'Դերանուն'
            block_pages = [95, 124]
            require(all(block_pages[0] <= p <= block_pages[1] for p in pages), 'Guide pages cross literal textbook blocks')
            # The existing unique key is textbook/outcome/section, not editorial
            # component. Aggregate support inside the actual Pronoun book block.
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
    registration = {'schemaVersion': 'haiedu-armenian7-unit5-local-registration-v1', 'namespace': NAMESPACE, 'ids': ids, 'tables': tables, 'versionAttachments': attachments, 'counts': {t: len(r) for t, r in tables.items()},
                    'practiceItems': freeze['counts']['practice'], 'diagnosticItems': freeze['counts']['startingSnapshot'], 'teacherTaskDefinitions': freeze['counts']['optionalFeedbackTeacherTemplates'], 'sharedTaskSetOrAudioSourceFamilies': 0, 'registryPrerequisites': prereq,
                    'releaseGovernance': governance, 'localOnly': True, 'productionAuthorized': False, 'productionHistoryFreshnessVerified': False,
                    'localSessionGuard': {'setting': LOCAL_SETTING, 'value': LOCAL_MARKER},
                    'localDsnGuard': {'setting': LOCAL_DSN_SETTING, 'value': LOCAL_MARKER, 'rootMustValidateOwnedNonproductionDsn': True, 'sqlServerAddressClasses': ['unix_socket', 'loopback']}, 'approvalOrActivationIncluded': False,
                    'preservation': {'existingUnit1Release': before['release'], 'existingUnit1Unit': before['unit'], 'existingUnit2Release': previous2['ids']['release'], 'existingUnit2Unit': previous2['ids']['unit'], 'existingUnit3Release': previous3['ids']['release'], 'existingUnit3Unit': previous3['ids']['unit'], 'existingUnit4Release': previous4['ids']['release'], 'existingUnit4Unit': previous4['ids']['unit'], 'requiredExistingIdentities': existing_identities(previous, previous2, previous3, previous4), 'noUpdatesOrDeletes': True, 'allExistingPublicPrivateRows': True, 'expectedApplicationTables': APPLICATION_TABLES, 'frozenInputs': frozen, 'existingSubjectBanksReseeded': False},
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
    group = [{'key': 'mandatory_partial_components', 'label': 'Պարտադիր մասի մասնակի տվյալներ', 'skillIds': mandatory}]
    policies = {
        'diagnostic': {**copy.deepcopy(common), 'policyKey': 'arm7-u05-learning-only-diagnostic-v1', 'mode': 'diagnostic', 'plannedQuestionCount': len(mandatory), 'hintsAllowed': False, 'baselineRequired': False, 'maximumCompletedBaselines': 1, 'questionCountBySkill': {s: 1 for s in mandatory}, 'deliveredSkillIds': mandatory, 'reportingGroups': copy.deepcopy(group)},
        'practice': {**copy.deepcopy(common), 'policyKey': 'arm7-u05-learning-only-practice-v1', 'mode': 'practice', 'plannedQuestionCount': 8, 'hintsAllowed': True, 'baselineRequired': True, 'deliveredSkillIds': delivered, 'reportingGroups': copy.deepcopy(group) + [{'key': 'additional_outcome_partial', 'label': 'Լրացուցիչ վերջնարդյունքների մասնակի տվյալներ', 'skillIds': additional}]}}
    baseline, academic = reference['baseline'], reference['academic']
    body = {k: copy.deepcopy(baseline['configuration'][k]) for k in ['hinting', 'mastery', 'practice', 'recentRecovery']}
    body['recommendation'] = {'corePolicy': copy.deepcopy(baseline['configuration']['recommendation']['corePolicy'])}
    body['assessmentPolicyContracts'] = list(policies.values())
    require(body['practice']['plannedSessionLength'] == 8, 'Named reference Practice behavior differs')
    authority = {'scope': 'User-authorized owned-local Armenian7 Unit5 rehearsal only; exact bank acceptance remains false', 'ownerLocalRehearsalAuthoritySha256': registration['authority']['ownerLocalRehearsalAuthoritySha256'], 'ownerBankAcceptance': False, 'productionApproval': False, 'humanSmeApproved': False, 'recordings': 'deferred'}
    tables = collections.OrderedDict(runtime_builds=[], learning_model_configurations=[{
        'id': ids['model'], 'model_key': 'armenian7_u05_owned_local_learning_only', 'version_label': 'Հայոց լեզու 7․ տեղային ուսումնական կազմաձև v1',
        'configuration_kind': 'candidate', 'reference_curriculum_release_id': ids['release'], 'source_commit': runtime['sourceCommit'], 'configuration': body,
        'deployment_manifest': {'scope': scope, 'authority': authority, 'baselineReference': {'id': baseline['id'], 'label': baseline['version_label'], 'fingerprint': baseline['snapshot_fingerprint']}, 'assessmentModes': ['diagnostic', 'practice'], 'masteryAndChapterReview': 'unconfigured', 'localOnly': True, 'productionAuthorized': False},
        'notes': 'Candidate only. Root local harness may insert a synthetic approved copy on FIRST insert under owned fixture authority; never update an immutable candidate. No production approval or Armenian empirical calibration.'}],
        learning_model_runtime_bindings=[{'id': ids['runtimeBinding'], 'binding_key': 'armenian7_u05_owned_local', 'curriculum_release_id': ids['release'], 'unit_code': CODE, 'learning_model_configuration_id': ids['model'], 'runtime_build_id': ids['runtime'], 'status': 'inactive', 'notes': 'Existing runtime identity locally seeded by root; source-contract match only, no fresh production deployed-equivalence claim.'}],
        assessment_pools=[], assessment_blueprints=[], assessment_pool_items=[], assessment_blueprint_items=[], assessment_forms=[], assessment_form_items=[], assessment_pool_curriculum_reconciliations=[])
    items = registration['tables']['items']
    for mode, policy in policies.items():
        members = [i for i in items if ids['items'][i['code']]['purpose'] == mode]
        pool, blueprint = ids['pools'][mode], ids['blueprints'][mode]
        tables['assessment_pools'].append({'id': pool, 'code': 'arm7_u05_' + mode, 'unit_code': CODE, 'purpose': mode, 'name': 'Հայոց լեզու 7․ ' + ('Սկզբնական ստուգում' if mode == 'diagnostic' else 'Վարժություններ'), 'is_protected': mode == 'diagnostic', 'status': 'draft', 'metadata': {'authority': authority, 'baselineScope': 'One familiar seven-item snapshot on mandatory-partial components only; completion at any score, not full official-outcome evidence.', 'protectedQualification': False, 'unseenQualification': False}})
        tables['assessment_blueprints'].append({'id': blueprint, 'blueprint_key': 'arm7_u05_' + mode, 'curriculum_release_id': ids['release'], 'unit_id': ids['unit'], 'assessment_pool_id': pool, 'purpose': mode, 'version_number': 1, 'status': 'draft', 'selection_policy_version': 'explicit-owned-local-learning-only-v1', 'configuration_snapshot': {'assessmentPolicy': policy, 'deliveryScope': {'authority': authority, 'assessmentModes': ['diagnostic', 'practice'], 'masteryAndReview': 'unconfigured'}}, 'item_set_fingerprint': sha([{'id': i['id'], 'code': i['code'], 'version': 1} for i in members])})
        for i in members:
            info = ids['items'][i['code']]
            tables['assessment_pool_items'].append({'pool_id': pool, 'item_id': i['id'], 'enabled': True})
            tables['assessment_blueprint_items'].append({'assessment_blueprint_id': blueprint, 'item_id': i['id'], 'item_code_snapshot': i['code'], 'item_version_snapshot': 1, 'item_template_id': i['item_template_id'], 'template_version_snapshot': 1, 'item_family_id': info['family'], 'variant_key_snapshot': i['variant_key'], 'variant_fingerprint_snapshot': i['variant_fingerprint']})
        tables['assessment_pool_curriculum_reconciliations'].append({'reconciliation_id': ids['reconciliation'], 'assessment_pool_id': pool, 'disposition': 'mapping_updated', 'enabled_item_count': len(members), 'covered_skill_count': len({i['skill_id'] for i in members}), 'covered_item_family_count': len(members), 'covered_learning_outcome_count': len({r['primary_learning_outcome_id'] for r in registration['tables']['item_family_curriculum_reconciliations'] if r['item_family_id'] in {ids['items'][i['code']]['family'] for i in members}}), 'rationale': 'Nine editorial components; seven initial mandatory-partial components only. Article content and additional outcomes remain separately traced and reported, not an initial gate or full productive-outcome attainment. Optional human work supports only its recorded scope. Familiar completion-only snapshot and intentional Practice, no protected/unseen/whole-outcome qualification.'})
    form = ids['forms']['DA']
    members = [next(i for i in items if i['code'] == c) for c in allocation['startingBaseline']['candidateCodes']]
    tables['assessment_forms'].append({'id': form, 'pool_id': ids['pools']['diagnostic'], 'code': 'arm7_u05_da', 'name': 'Հայոց լեզու 7․ սկզբնական ստուգում', 'form_version': 1, 'status': 'draft', 'metadata': {'expectedQuestionCount': len(mandatory), 'actualQuestionCount': len(members), 'scope': 'One familiar item for each mandatory-partial component only; completion at any score, no additional-content gate.', 'unseenQualification': False, 'protectedQualification': False, 'familiarLowStakesCompletionOnly': True}})
    for slot, i in enumerate(members, 1):
        tables['assessment_form_items'].append({'form_id': form, 'item_id': i['id'], 'slot_order': slot, 'metadata': {'scope': CODE, 'version': 1}})
    held = ids['unconfiguredMastery']
    tables['assessment_pools'].append({'id': held['pool'], 'code': 'arm7_u05_mastery_unconfigured', 'unit_code': CODE, 'purpose': 'mastery_check', 'name': 'Հայոց լեզու 7․ յուրացման ստուգումը կազմաձևված չէ', 'is_protected': True, 'status': 'draft', 'metadata': {'available': False, 'scope': 'Empty existing-governance placeholder only; no items, forms, policy or qualification.'}})
    tables['assessment_blueprints'].append({'id': held['blueprint'], 'blueprint_key': 'arm7_u05_mastery_unconfigured', 'curriculum_release_id': ids['release'], 'unit_id': ids['unit'], 'assessment_pool_id': held['pool'], 'purpose': 'mastery_check', 'version_number': 1, 'status': 'draft', 'selection_policy_version': 'unconfigured-learning-only-v1', 'configuration_snapshot': {'wholeUnitMasteryAvailable': False, 'reason': 'Structural release governance only; no Mastery contract, items or policy.'}, 'item_set_fingerprint': sha([])})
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


def existing_identities(previous, previous2, previous3, previous4):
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
        identities[table] += [{k: row[k] for k in fields[table]} for prior in [previous2, previous3, previous4] for row in prior['tables'][table]]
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
        identities[table] = [{k: row[k] for k in keys} for prior in [previous, previous2, previous3, previous4] for row in prior['tables'][table]]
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
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        target.write_text(sql)
        target.chmod(0o600)
        return {'name': name, 'sha256': sha(sql.encode()), 'bytes': len(sql.encode())}
    existing_guard = ''.join(exact_rows(table, rows) for table, rows in registration['preservation']['requiredExistingIdentities'].items())
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit1Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit1_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit2Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit2_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit3Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit3_active_pilot_required';end if;"
    existing_guard += "if not exists(select 1 from public.curriculum_releases where id=" + lit(ids['existingUnit4Release']) + "::uuid and subject_program_id=" + lit(ids['programme']) + "::uuid and status in('pilot','production')) then raise exception 'existing_unit4_active_pilot_required';end if;"
    skeleton = ['units', 'topics', 'curriculum_reconciliation_runs', 'curriculum_releases', 'curriculum_release_units', 'curriculum_release_reconciliations', 'learning_outcomes', 'learning_outcome_normative_mappings', 'curriculum_release_outcomes', 'skills', 'curriculum_release_skills', 'skill_curriculum_reconciliations', 'skill_outcome_curriculum_mappings', 'skill_outcomes', 'textbook_mappings']
    collision = "if exists(select 1 from public.units where code=" + lit(CODE) + ") or exists(select 1 from public.curriculum_releases where id=" + lit(ids['release']) + "::uuid) then raise exception 'new_armenian_unit5_identity_collision';end if;"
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
    save(output / 'preservation-exclusions.json', {'predicatesForExactNewRows': predicates, 'existingArmenianRegistryRowsAndUnit1Unit2Unit3Unit4RemainPreserved': True, 'allPublicPrivateTables': True, 'learnerFenceExceptionsAllowed': False, 'configurationSqlEmitted': False, 'reason': 'Candidate immutable model must not be inserted then promoted; root seeds an explicitly synthetic approved COPY on first local insert.'})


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
