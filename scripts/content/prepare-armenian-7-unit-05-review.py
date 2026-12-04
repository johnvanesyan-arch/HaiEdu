#!/usr/bin/env python3
"""Prepare a bounded Unit5 review packet from completed owned-local receipts.

Offline files only. Missing, failed, stale or differently owned receipts stop
before output. This helper cannot connect, execute SQL, activate, publish or
grant bank/material/model/production approval. It accepts no live target.
"""
import argparse
import ast
from collections import Counter
import difflib
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/workspace/armenian-7-unit-05-private-20261204')
OUT = BASE / 'review-preparation'
CODE = 'ARM7-U05'
SOURCE_COMMIT = '3a2a8e6178270fa9825d241fa3b8cc0701f49b64'
TYPED_ADAPTER_RECEIPT = 'integration/rootcontinuation-typed-adapter.json'
TYPED_ADAPTER_RECEIPT_SHA256 = 'bfa002a68acbea06b5bba2ccc77e686fcb405e0ba1fadaec36fb163c4ecd6893'
COMPONENTS = [f'{CODE}-S{n:02d}' for n in range(1, 10)]
INITIAL = COMPONENTS[:7]
NONINITIAL = COMPONENTS[7:]
AUTHORITY_FLAGS = ['publicationApproved', 'productionWritesApproved', 'ownerBankAcceptance', 'humanSmeApproved']
HARNESS_FILES = {
    'run_stack.py', 'local_seed.py', 'command.mjs', 'evaluate.mjs', 'journey.mjs',
    'browser-check.mjs', 'independent_cleanup.py', 'reference-evidence.json',
    'source-reuse-proof.json', 'functions/source-manifest.json',
    'functions/gateway/index.ts', 'functions/services.json',
}
EVIDENCE = [
    'compiler-notes/root-preparation-review.json', 'compiler-notes/independent-emission-review.json',
    'compiler-notes/sql-index.json', 'runtime-currentness.json',
    'comparison-review/whole-bank-review.final.json',
    'integration/start-authorization.json', 'integration/owned-run-start.json',
    'integration/owned-resource-identity.json', 'integration/owned-import-identity-checks.json',
    'integration/reference-learning-fixture.json', 'integration/restore-reference-binding-map-comparisons.json',
    'integration/unit3-fresh-fixture-setup.json', 'integration/unit4-fresh-fixture-setup.json',
    'integration/reference-baseline-api.json', 'integration/reference-evidence.json',
    'integration/qa-input.json', 'integration/qa-results.json', 'integration/sql-typed-controls.json',
    'integration/journey-result.json', 'integration/actual-browser-result.json',
    'integration/sql-verification.json', 'integration/sql-independent-readback.json',
    'integration/local-guard-refusal.json', 'integration/preservation-runtime-fence-exceptions.json',
    'integration/source-reuse-proof.json', 'integration/cleanup.json', 'integration/run-exit.json',
    'integration/owned-cleanup-independent.json', 'integration/fixture.json',
    'integration/answered-private.json', 'integration/practice-result.json',
    'integration/first-pending-save-resume.json', 'integration/teacher-access-refusals.json',
] + [f'integration/unit{n}-{kind}-after-unit5-learning.json'
     for n in range(1, 5) for kind in ('progress', 'teacher-detail')]
PASSED_REPORTS = [n for n in EVIDENCE if n not in {
    'compiler-notes/sql-index.json',
    'integration/start-authorization.json', 'integration/owned-run-start.json',
    'integration/owned-resource-identity.json', 'integration/owned-import-identity-checks.json',
    'integration/qa-input.json', 'integration/sql-independent-readback.json',
    'integration/fixture.json', 'integration/answered-private.json',
    'integration/practice-result.json', 'integration/run-exit.json',
} and '-after-unit5-learning.json' not in n]


def require(value, message):
    if not value:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()


def sha(value):
    return hashlib.sha256(value if isinstance(value, bytes) else canonical(value)).hexdigest()


def bounded(name):
    path = (BASE / name).resolve()
    require(path.is_relative_to(BASE) and path.is_file(), 'Missing bounded input: ' + name)
    return path


def load(name):
    return json.loads(bounded(name).read_text())


def file_hash(name):
    return sha(bounded(name).read_bytes())


def self_hash(value, key):
    require(value[key] == sha({k: v for k, v in value.items() if k != key}), 'Invalid self hash: ' + key)


def save(name, value):
    require(OUT.resolve().is_relative_to(BASE) and not OUT.is_symlink(), 'Bounded private output required')
    OUT.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = OUT / name
    require(not path.is_symlink(), 'No symlink output')
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    path.chmod(0o600)


def validate_frozen_scope():
    require(not BASE.resolve().is_relative_to(ROOT), 'Private content must remain outside Git')
    frozen = load('local-compilation-inputs.json')
    require(frozen['schemaVersion'] == 'haiedu-armenian7-unit5-local-inputs-v1' and frozen['unit'] == CODE
            and frozen['compilerReady'] is True and frozen['localSqlPreparationApproved'] is True, 'Exact root freeze required')
    required = {'question-candidates.json', 'authored-materials.json', 'typed-controls.json', 'allocation-proposal.json',
                'author-comparison.json', 'unit5-component-contract.json', 'source-adoption.json',
                'component-trace-adoption.json', 'local-rehearsal-authority.json', 'local-runtime-proof.json',
                'model-source-metadata.json'}
    require(required <= frozen['files'].keys(), 'Missing required frozen inputs')
    for name, digest in frozen['files'].items():
        require(file_hash(name) == digest, 'Frozen input changed: ' + name)
    source = Path(frozen['sourceMap']['path'])
    source = (source if source.is_absolute() else ROOT / source).resolve()
    require((source.is_relative_to(BASE) or source.is_relative_to(ROOT / 'docs/content')) and source.is_file()
            and sha(source.read_bytes()) == frozen['sourceMap']['sha256'], 'Source map changed')
    sm = json.loads(source.read_text())
    self_hash(sm, 'sourceMapSha256')
    require(sm['schemaVersion'] == 'armenian7-unit5-source-map-v2', 'Adopted normative V2 source map required')
    prior = []
    for n, count in enumerate((28, 69, 34, 40), 1):
        key = 'previousRegistration' if n == 1 else f'previousUnit{n}Registration'
        receipt = frozen[key]
        date = '20261203' if n <= 2 else '20261204'
        expected = Path(f'/workspace/armenian-7-unit-{n:02d}-publication-private-{date}/curriculum/registration.json')
        require(Path(receipt['path']).resolve() == expected and sha(expected.read_bytes()) == receipt['sha256'], 'Prior registration changed: ' + key)
        old = json.loads(expected.read_text()); self_hash(old, 'registrationSha256')
        require(len(old['tables']['items']) == count, 'Prior published bank count changed')
        prior.append(old)
        if n > 1:
            proof = frozen[f'previousUnit{n}Publication']
            filename = 'final-readback.json' if n == 4 else 'independent-publication-readback.json'
            expected_proof = expected.parent.parent / 'production' / filename
            require(Path(proof['path']).resolve() == expected_proof and sha(expected_proof.read_bytes()) == proof['sha256'], 'Prior publication proof changed')
    require(sum(len(x['tables']['items']) for x in prior) == 171 and frozen['expectedApplicationTables'] == 152, 'Exact four-unit preservation scope required')
    packet, materials = load('question-candidates.json'), load('authored-materials.json')
    counts = frozen['counts']
    require(counts['questions'] == len(packet['items']) == counts['startingSnapshot'] + counts['practice']
            and counts['startingSnapshot'] == 7 and counts['guides'] == len(materials['guides']) == 9
            and counts['optionalFeedbackTeacherTemplates'] == len(materials['teacherTasks']) == 2, 'Frozen authored allocation differs')
    require(Counter(x['responseType'] for x in packet['items']) == frozen['responseTypeCounts']
            and set(frozen['responseTypeCounts']) <= {'single_choice', 'typed_fields'}, 'Supported finite response counts differ')
    comparison = load('author-comparison.json')
    require(comparison['historyFreshnessPending'] is False and comparison['blockingContentDefects'] == []
            and comparison['scope']['candidateSha256'] == file_hash('question-candidates.json')
            and comparison['scope']['materialsSha256'] == file_hash('authored-materials.json')
            and comparison['scope']['applicablePriorItems'] == 171 and comparison['scope']['applicablePriorVersions'] >= 171, 'Current whole-bank review required')
    final = load('comparison-review/whole-bank-review.final.json')
    require(final['passed'] is True and final['blockingContentDefects'] == [] and final['historyFreshnessPending'] is False
            and final['scope']['candidateSha256'] == file_hash('question-candidates.json')
            and final['scope']['materialsSha256'] == file_hash('authored-materials.json')
            and final['scope']['typedControlsSha256'] == file_hash('typed-controls.json'), 'Final targeted bank/control adoption review is stale')
    return frozen, sm, materials


def validate_registration(d, p, frozen, sm):
    self_hash(d, 'registrationSha256'); self_hash(p, 'proposalSha256')
    require(d['localOnly'] is True and p['localOnly'] is True and d['productionAuthorized'] is False
            and p['productionAuthorized'] is False and d['approvalOrActivationIncluded'] is False, 'Local candidate only')
    require(all(d['authority'][k] is False for k in AUTHORITY_FLAGS), 'Release approval cannot be inferred')
    require(p['tables']['learning_model_configurations'][0]['configuration_kind'] == 'candidate'
            and p['tables']['learning_model_runtime_bindings'][0]['status'] == 'inactive', 'Candidate/inactive proposal changed')
    require(set(p['policies']) == {'diagnostic', 'practice'}, 'Only Diagnostic/Practice may be configured')
    require(p['policies']['diagnostic']['deliveredSkillIds'] == [d['ids']['skills'][c] for c in INITIAL]
            and p['policies']['diagnostic']['plannedQuestionCount'] == 7
            and p['policies']['practice']['deliveredSkillIds'] == [d['ids']['skills'][c] for c in COMPONENTS]
            and p['policies']['practice']['plannedQuestionCount'] == 8, 'D7/all-nine finite Practice contract differs')
    require(d['diagnosticItems'] == 7 and d['practiceItems'] == frozen['counts']['practice']
            and d['teacherTaskDefinitions'] == 2 and d['releaseGovernance']['masteryConfigured'] is False
            and d['releaseGovernance']['reviewConfigured'] is False, 'Learning-only scope differs')
    contract = load('unit5-component-contract.json'); self_hash(contract, 'componentContractSha256')
    require(contract['rootAdopted'] is True and contract['sourceMapSha256'] == sm['sourceMapSha256']
            and contract['sourceMapFileSha256'] == frozen['sourceMap']['sha256']
            and contract['sourceAdoptionSha256'] == file_hash('source-adoption.json')
            and contract['componentTraceAdoptionSha256'] == file_hash('component-trace-adoption.json')
            and contract['initialComponents'] == INITIAL and contract['noninitialComponents'] == NONINITIAL, 'Exact source/component/trace adoption required')
    rows = contract['components']
    require([x['componentCode'] for x in rows] == COMPONENTS and all(x['mappingType'] == 'derived_supporting' for x in rows)
            and [x['componentCode'] for x in rows if 'programme-t28-r5-c0-p3' in x['programmeOutcomeKeys']] == [COMPONENTS[i] for i in (2, 5, 6)], 'Only the exact partial M3 amendment may be used')
    require(rows[7]['contentRequirementLevel'] == 'mandatory' and rows[7]['outcomeRequirementLevel'] == 'additional'
            and rows[7]['primaryOutcomeKey'] == 'programme-t28-r5-c0-p5'
            and rows[8]['contentRequirementLevel'] == rows[8]['outcomeRequirementLevel'] == 'additional'
            and rows[8]['primaryOutcomeKey'] == 'programme-t28-r5-c0-p6'
            and all(x['initiallyGated'] is False and x['sourceOutcomeLevel'] == 'additional-direct-partial' for x in rows[7:]), 'Article content/outcome scope cannot be conflated or made an entry gate')
    topic = sm['firstOfficialTopic']
    official = [(o, level) for level, values in [('mandatory', topic['mandatoryOutcomes']), ('additional', topic['additionalOutcomes'])] for o in values]
    outcomes = d['tables']['learning_outcomes']; snapshots = d['tables']['curriculum_release_outcomes']
    mappings = d['tables']['learning_outcome_normative_mappings']
    require(len(official) == len(outcomes) == len(snapshots) == len(mappings) == 6
            and [x['printedIdentifier'] for x, _ in official] == [None] * 3 + ['1․', '2․', '3․'], 'Six literal outcomes and unnumbered mandatory paragraphs required')
    by_id = {x['learning_outcome_id']: x for x in mappings}
    snap_id = {x['learning_outcome_id']: x for x in snapshots}
    for row, (outcome, level) in zip(outcomes, official):
        snapshot, mapping = snap_id[row['id']], by_id[row['id']]
        require(row['official_code'] == snapshot['official_code_snapshot'] == outcome['printedIdentifier']
                and row['statement_hy'] == snapshot['statement_hy_snapshot'] == outcome['verbatim']
                and row['requirement_level'] == snapshot['requirement_level_snapshot'] == level, 'Literal legal text/code/level changed')
        alignment = outcome['editorialNormativeAlignment']
        require(alignment['relationship'] == 'editorial_semantic_partial' and alignment['notPrintedInProgramme'] is True
                and alignment['notOfficialTopicCode'] is True and alignment['fullAttainmentClaimed'] is False
                and alignment['basis'].strip() and alignment['limits'].strip() and alignment['sourceProvenance'], 'Explicit bounded editorial normative provenance required')
        require(outcome['currentNationalFrameworkReferences'] and outcome['subjectStandardReferences']
                and mapping['framework_references'] == snapshot['framework_references_snapshot'] == outcome['currentNationalFrameworkReferences']
                and mapping['subject_standard_references'] == snapshot['subject_standard_references_snapshot'] == outcome['subjectStandardReferences'], 'Derived normative locator arrays were lost or changed')
        for note in [row['source_transcription_notes'], mapping['mapping_notes'], snapshot['source_transcription_notes_snapshot'], snapshot['mapping_notes_snapshot']]:
            require(json.loads(note)['editorialNormativeAlignment'] == alignment, 'Normative partial-support basis/limits missing from saved notes')
    require(d['tables']['curriculum_releases'][0]['source_snapshot']['officialTopic'] == topic, 'Release source snapshot differs from adopted source')


def validate_typed_adapter_continuation(e, original, fixture):
    """Accept only the actual reviewed envelope correction of this same run."""
    continuations = list((BASE / 'integration').glob('rootcontinuation*.json'))
    if not continuations:
        require(not any((BASE / 'integration' / n).exists() for n in ['command-error.txt', 'runner-error.txt', 'actual-browser-failure.json']), 'Unreviewed failed evidence blocks success export')
        return None
    require({str(p.relative_to(BASE)) for p in continuations} == {TYPED_ADAPTER_RECEIPT}
            and file_hash(TYPED_ADAPTER_RECEIPT) == TYPED_ADAPTER_RECEIPT_SHA256, 'Only the one exact root-reviewed typed adapter continuation is supported')
    amendment = load(TYPED_ADAPTER_RECEIPT)
    identity = e['integration/owned-resource-identity.json']
    require(amendment['schemaVersion'] == 'haiedu-unit5-same-run-typed-adapter-continuation-v1'
            and amendment['rootApprovedSameRunContinuation'] is True
            and amendment['scope'] == 'same-owned-unit5-run-typed-response-adapter'
            and amendment['initialAuthorizationSha256'] == file_hash('integration/start-authorization.json')
            and amendment['ownedRunStartSha256'] == file_hash('integration/owned-run-start.json')
            and amendment['ownedResourceIdentitySha256'] == file_hash('integration/owned-resource-identity.json')
            and amendment['runId'] == fixture['runId'] == identity['stagingRunId']
            and amendment['fixtureRunId'] == identity['fixtureRunId'], 'Exact unchanged same-stack authority/identity chain required')
    require(all(amendment[k] == original[k] for k in ['sourceCommit', 'frozenInputsSha256', 'registrationSha256', 'proposalSha256'])
            and all(amendment[k] is False for k in AUTHORITY_FLAGS + ['productionTouched', 'productionApproval'])
            and amendment['sameOwnedStackOnly'] is True and amendment['stackRecreationAuthorized'] is False
            and amendment['frozenContentUnchanged'] is True and amendment['failureBeforeAnyGradedControl'] is True, 'Continuation must not change content, ownership, run or publication authority')
    require(amendment['completedStagesNotToReplay'] == ['seedReferences', 'restoreReferences', 'setup-references', 'draft', 'evaluate']
            and amendment['permittedRemainingSequence'] == ['typedControls', 'activate', 'journey', 'browser', 'verify', 'stop', 'independent_cleanup'], 'Exact remaining-only continuation sequence required')
    require(amendment['harnessSourcesSha256'].keys() == original['harnessSourcesSha256'].keys()
            and {n for n, v in amendment['harnessSourcesSha256'].items() if v != original['harnessSourcesSha256'][n]} == {'local_seed.py'}, 'Only the reviewed local_seed transport/authority adapter may differ')
    source = amendment['originalHarnessSource']; diff = amendment['reviewedAdapterDiff']
    require(source['path'] == 'failure-typed-controls/local_seed.original.py'
            and source['sha256'] == original['harnessSourcesSha256']['local_seed.py'] == file_hash('integration/' + source['path'])
            and diff['path'] == 'failure-typed-controls/typed-adapter-proposed.diff'
            and diff['sha256'] == file_hash('integration/' + diff['path']), 'Archived original seed and exact reviewed diff required')
    old_text = bounded('integration/' + source['path']).read_text()
    current_text = bounded('integration/local_seed.py').read_text()
    actual_diff = ''.join(difflib.unified_diff(old_text.splitlines(keepends=True), current_text.splitlines(keepends=True),
        fromfile='local_seed.py.initial-authorized', tofile='local_seed.py.proposed-same-run-adapter'))
    require(actual_diff.encode() == bounded('integration/' + diff['path']).read_bytes(), 'Actual source change differs from the reviewed adapter diff')
    old_ast, current_ast = ast.parse(old_text), ast.parse(current_text)
    allowed_functions = {'current_harness_authority', 'typed_controls'}
    def unchanged_module(tree):
        return ast.dump(ast.Module(body=[n for n in tree.body if not (isinstance(n, ast.FunctionDef) and n.name in allowed_functions)], type_ignores=[]), include_attributes=False)
    require(unchanged_module(old_ast) == unchanged_module(current_ast), 'Any code outside the two reviewed adapter functions must remain exact')
    old_functions = {n.name: ast.dump(n, include_attributes=False) for n in old_ast.body if isinstance(n, ast.FunctionDef)}
    current_functions = {n.name: ast.dump(n, include_attributes=False) for n in current_ast.body if isinstance(n, ast.FunctionDef)}
    require(old_functions.keys() == current_functions.keys()
            and {n for n in old_functions if old_functions[n] != current_functions[n]} == allowed_functions, 'Exactly the authority reader and typed adapter may change')
    failures = amendment['preservedFailureEvidenceSha256']
    expected_failures = {'failure-typed-controls/command-error.txt', 'failure-typed-controls/command-result.json', 'failure-typed-controls/frozen-response-shape-diagnosis.json'}
    require(failures.keys() == expected_failures, 'Exactly the three preserved original failure/diagnosis receipts required')
    for name, digest in failures.items():
        require(file_hash('integration/' + name) == digest, 'Original failure evidence changed: ' + name)
    failed = load('integration/failure-typed-controls/command-result.json')
    diagnosis = load('integration/failure-typed-controls/frozen-response-shape-diagnosis.json')
    controls = load('typed-controls.json')['cases']
    require(failed['passed'] is False and failed['type'] == 'RaiseException' and failed['action'] == 'typedControls'
            and re.fullmatch('[a-f0-9]{24}', failed['requestId'])
            and diagnosis['controlCount'] == len(controls) and diagnosis['malformedCases'] == []
            and diagnosis['productionTouched'] is False and all(set(x['response']) == {'fields'} for x in controls), 'Original failure must be the fields-only response-envelope refusal, not graded wrong answers')
    error = bounded('integration/failure-typed-controls/command-error.txt').read_text()
    require('typed_fields_response_invalid' in error and 'private.validate_typed_response(jsonb,jsonb)' in error
            and file_hash('integration/command-error.txt') == failures['failure-typed-controls/command-error.txt'], 'Only the exact documented original live error is permitted')
    allowed_archives = {'local_seed.original.py', 'local_seed.adapter-proposed.py', 'typed-adapter-proposed.diff',
                        'command-error.txt', 'command-result.json', 'frozen-response-shape-diagnosis.json', 'root-approved-adapter-application.json'}
    require({p.name for p in (BASE / 'integration/failure-typed-controls').iterdir()} <= allowed_archives
            and {p.name for p in (BASE / 'integration').glob('*error*.txt')} == {'command-error.txt'}
            and not (BASE / 'integration/actual-browser-failure.json').exists(), 'An additional unaccounted failure blocks success export')
    for name in [TYPED_ADAPTER_RECEIPT, 'integration/' + source['path'], 'integration/' + diff['path'],
                 'integration/command-error.txt'] + ['integration/' + n for n in sorted(failures)]:
        e[name] = load(name) if name.endswith('.json') else bounded(name).read_text()
    return amendment


def validate_run(e, d, p, frozen):
    fixture = e['integration/fixture.json']; run = fixture['runId']
    require(fixture['fixtureVersion'] == 'armenian7-unit5-learning-owned-local-v1' and fixture['sourceCommit'] == SOURCE_COMMIT
            and fixture['productionTouched'] is False and re.fullmatch('[a-f0-9]{24}', run), 'Newly owned fictional fixture required')
    for name in PASSED_REPORTS:
        require(e[name].get('passed') is True, 'Actual check has not passed: ' + name)
    for name, value in e.items():
        if isinstance(value, dict):
            require(value.get('productionTouched', False) is False, 'Production outside scope: ' + name)
            if 'runId' in value: require(value['runId'] == run, 'Different owned run: ' + name)
            if 'sourceCommit' in value: require(value['sourceCommit'] == SOURCE_COMMIT, 'Different source: ' + name)
    auth = e['integration/start-authorization.json']
    require(auth['rootApprovedExactFrozenRun'] is True and auth['scope'] == 'one-owned-local-focused-unit5-run'
            and auth['frozenInputsSha256'] == file_hash('local-compilation-inputs.json')
            and auth['registrationSha256'] == d['registrationSha256'] and auth['proposalSha256'] == p['proposalSha256']
            and all(auth[k] is False for k in AUTHORITY_FLAGS), 'Root one-run authority differs')
    require(auth['rootPreparationReviewSha256'] == file_hash('compiler-notes/root-preparation-review.json')
            and auth['independentEmissionReviewSha256'] == file_hash('compiler-notes/independent-emission-review.json')
            and e['integration/owned-run-start.json']['rootAuthorizationSha256'] == file_hash('integration/start-authorization.json'), 'Actual run must consume exact reviewed authority')
    require(HARNESS_FILES <= auth['harnessSourcesSha256'].keys(), 'Exact harness source bindings required')
    correction = validate_typed_adapter_continuation(e, auth, fixture)
    current_auth = correction or auth
    for name, digest in current_auth['harnessSourcesSha256'].items():
        require(file_hash('integration/' + name) == digest, 'Reviewed harness source changed: ' + name)
    identity = e['integration/owned-resource-identity.json']
    require(identity['stagingRunId'] == run and identity['fixtureRunId'] and identity['databaseContainer'] and identity['network'], 'Owned resource identity differs')
    index = load('compiler-notes/sql-index.json')
    for step in index:
        raw = bounded('compiler-notes/sql/' + step['name'] + '.sql').read_bytes()
        require(sha(raw) == step['sha256'] and len(raw) == step['bytes'], 'Reviewed local SQL bytes changed')
    imports = e['integration/owned-import-identity-checks.json']
    positive = []
    for check in imports:
        require(check['runId'] == run and check['sourceCommit'] == SOURCE_COMMIT and check['productionTouched'] is False
                and check['currentRuntimeSourceFiles'] == 44 and check['localServiceBundles'] == 39
                and check['transport'] == 'container_local_unix_socket'
                and all(check[k] is True for k in ['localDsnAndPortReverified', 'ownedNetworkAndLabelsReverified', 'currentPinnedImageIdentityReverified', 'rootFrozenAndHarnessSourceHashesReverified']), 'Every actual import must reverify ownership/socket/source')
        expected_marker = 'ARM7-U04:20261204' if check['referenceUnit4Initialization'] else 'ARM7-U05:20261204'
        require(check['markerValue'] == expected_marker, 'Wrong unit marker')
        if check['expectedGuardRefusal']:
            require(check['referenceUnit4Initialization'] is False and check['markers'] in (False, 'content-only') and check['exitCode'] != 0, 'Only actual two-marker guard refusals allowed')
        else:
            require(check['markers'] is True and check['exitCode'] == 0, 'Actual successful imports require both external markers')
            if not check['referenceUnit4Initialization']: positive.append(check['sqlSha256'])
    refusals = [x for x in imports if x['expectedGuardRefusal']]
    require(Counter(positive) == Counter(x['sha256'] for x in index) and len(refusals) == 2
            and {x['markers'] for x in refusals} == {False, 'content-only'}, 'Each new SQL transaction must run once, with two distinct guard probes')
    guards = e['integration/local-guard-refusal.json']
    require(all(guards[k] is True for k in ['unsetContentMarkerRefused', 'unsetDsnMarkerRefused', 'preexistingRowsPreserved']), 'Both actual marker refusal/preservation receipts required')
    return fixture, run, correction


def validate_actual_rows(e, d, frozen, correction):
    q, qa = e['integration/qa-input.json'], e['integration/qa-results.json']; rows = q['rows']
    n = frozen['counts']['questions']; type_counts = frozen['responseTypeCounts']
    require(q['kind'] == qa['inputKind'] == 'actual-owned-local-sql-rows' and q['rowsSha256'] == qa['rowsSha256'] == sha(rows)
            and q['registrationSha256'] == qa['registrationSha256'] == d['registrationSha256'], 'Actual SQL row/registration QA binding required')
    require(qa['eligiblePassed'] == len(rows['items']) == len(qa['items']) == n
            and qa['typedItems'] == type_counts.get('typed_fields', 0)
            and Counter(x['item_type'] for x in rows['items']) == type_counts
            and all(x['passed'] is True and not x['errors'] for x in qa['items']), 'Every actual imported item must pass existing QA')
    expected_items = {x['id']: x for x in d['tables']['items']}
    require({x['id'] for x in rows['items']} == {x['id'] for x in qa['items']} == set(expected_items), 'Actual item identities differ')
    for table, key in [('item_options', 'id'), ('item_answer_keys', 'item_id')]:
        expected = {x[key]: x for x in d['tables'][table]}; actual = {x[key]: x for x in rows[table]}
        require(len(actual) == len(rows[table]) == len(expected) and actual.keys() == expected.keys(), 'Actual row identities/count differ: ' + table)
        for identity, row in expected.items():
            require(all(actual[identity][k] == v for k, v in row.items()), 'Actual authored row changed: ' + table)
    require(qa['choiceCases'] == len(rows['item_options']) and rows['item_misconception_mappings'] == [], 'All actual choices and empty misconception scope required')
    versions = {x['item_id']: x for x in rows['item_versions']}
    require(len(rows['item_versions']) == len(versions) == n and versions.keys() == expected_items.keys(), 'One immutable actual version per new item required')
    contexts = {x['itemId']: x['context'] for x in d['versionAttachments']}
    for item in rows['items']:
        version, expected = versions[item['id']], expected_items[item['id']]; snapshot = version['snapshot']
        require(version['id'] == d['ids']['items'][item['code']]['version'] and version['version_no'] == 1
                and snapshot['authoringReview'] == contexts[item['id']]
                and all(item[k] == v and snapshot['item'][k] == v for k, v in expected.items()), 'Actual immutable identity/content/authoring context differs')
        options = [x for x in d['tables']['item_options'] if x['item_id'] == item['id']]
        require(len(snapshot['options']) == len(options) and all(any(all(a[k] == v for k, v in o.items()) for a in snapshot['options']) for o in options), 'Immutable actual options differ')
        key = next(x for x in d['tables']['item_answer_keys'] if x['item_id'] == item['id'])
        require(all(snapshot['answerKey'][k] == v for k, v in key.items()), 'Immutable actual answer key differs')
    guides = rows['unit_material_versions']; expected = {x['id']: x for x in d['tables']['unit_material_versions']}
    require(len(guides) == len(qa['materialQa']) == 9 and {x['id'] for x in guides} == set(expected)
            and {x['key'] for x in qa['materialQa']} == {x['material_key'] for x in guides}
            and all(x['passed'] is True and not x['issues'] for x in qa['materialQa']), 'Nine exact imported guide QA passes required')
    for guide in guides:
        require(all(guide[k] == expected[guide['id']][k] for k in ['material_key', 'version_no', 'definition', 'review_package', 'subject_program_id', 'curriculum_release_id', 'unit_id', 'kind', 'sequence_order'])
                and next(x['fingerprint'] for x in qa['materialQa'] if x['key'] == guide['material_key']) == guide['fingerprint'], 'Actual guide definition/version/fingerprint differs')
    controls = load('typed-controls.json')['cases']; actual = e['integration/sql-typed-controls.json']
    require(actual['sourceControlsSha256'] == file_hash('typed-controls.json')
            and actual['sqlCalls'] == actual['gradedCases'] == len(actual['cases']) == len(controls)
            and actual['validationRefusals'] == 0, 'All exact new finite controls must be genuinely graded; no prior refusal exception')
    for index, (got, control) in enumerate(zip(actual['cases'], controls)):
        require(got['caseIndex'] == index and got['inputSha256'] == sha(control) and got['itemCode'] == control['itemCode']
                and got['expectedCorrect'] is control['expectedCorrect'] and got['actualCorrect'] is control['expectedCorrect']
                and got['validationRefused'] is False and got['score'] == (1 if control['expectedCorrect'] else 0), 'Exact graded control response/expectation binding differs')
        if correction:
            expected_response = {'schemaVersion': 'haiedu-typed-fields-v1', 'fields': control['response']['fields']}
            require(set(control['response']) == {'fields'} and got['executedResponse'] == expected_response
                    and got['executedResponseSha256'] == sha(expected_response), 'Executed transport response must copy the original frozen fields exactly and add only the required schema version')
    if correction:
        require(actual['frozenVectorResponseKeys'] == ['fields'] and actual['executedResponseSchemaVersion'] == 'haiedu-typed-fields-v1', 'Final graded report must distinguish frozen vectors and executed envelopes')
    return rows, versions, len(controls)


def validate_journey_cleanup(e, fixture):
    j = e['integration/journey-result.json']; sql = e['integration/sql-verification.json']; raw = e['integration/sql-independent-readback.json']
    require(j['unitCode'] == CODE and j['diagnosticAnswers'] == 7 and j['baselineCorrect'] == 0 and j['guideCount'] == 9
            and 1 <= j['practiceAnswers'] <= 12 and j['typedPracticeAnswers'] >= 1 and j['practiceStillActive'] is True
            and isinstance(j['acceptedAlternateVariantExercised'], bool)
            and j['earlierSelectedProgressExact'] == j['earlierTeacherDetailsExact'] == j['earlierPendingItemsExact'] == 4, 'Focused D0/7/finite Practice/four-unit preservation journey required')
    require(all(j[k] is False for k in ['productionApproval', 'ownerBankAcceptance', 'humanSmeApproval']), 'Local runtime verification cannot confer acceptance')
    practice, pending = e['integration/practice-result.json'], e['integration/first-pending-save-resume.json']
    require(pending['sameSessionAndItem'] is True and practice['explicitSavedSessionResumed'] is True
            and practice['stillActive'] is True and practice['totalUnitPracticeAnswers'] == j['practiceAnswers'], 'Actual saved-session/pending-item resume required')
    retained = e['integration/reference-learning-fixture.json']
    require(retained['actualRetainedUnit1Unit2Sessions'] == 4 and retained['actualRetainedUnit1Unit2Attempts'] == 21
            and retained['actualRetainedSessionItems'] == 23 and retained['identitiesMappedToFreshFictionalAccounts'] is True
            and retained['newCurrentLocalAuthSession'] is True, 'Actual retained reference fixture scope differs')
    bindings = e['integration/restore-reference-binding-map-comparisons.json']
    require(bindings['initialRestoreStartedWithZeroLearningSessions'] is True and bindings['preRestoreLearningSessions'] == 0
            and len(bindings['bindings']) == 4 and all(x['allNineImmutableContractFieldsExact'] is True
                and x['mappedIdentityProjectionExact'] is True and x['oldContractSha256'] == x['actualCurrentContractSha256']
                and x['mappedIdentityProjectionSha256'] == x['actualCurrentIdentityProjectionSha256'] for x in bindings['bindings']), 'Exact immutable retained binding projections required')
    baseline = e['integration/reference-baseline-api.json']['units']
    require(set(baseline) == {f'unit{n}' for n in range(1, 5)}, 'All four earlier API baselines required')
    for n, diagnostic in [(3, 3), (4, 6)]:
        new = e[f'integration/unit{n}-fresh-fixture-setup.json']
        require(new['diagnosticAnswers'] == diagnostic and new['practiceAnswers'] == 1, 'Only the explicitly new minimal reference baseline is claimed')
    for n in range(1, 5):
        require(e[f'integration/unit{n}-progress-after-unit5-learning.json'] == baseline[f'unit{n}']['dashboard']
                and e[f'integration/unit{n}-teacher-detail-after-unit5-learning.json'] == baseline[f'unit{n}']['teacher'], 'Actual earlier progress/teacher response changed')
    browser = e['integration/actual-browser-result.json']
    require(browser['actualBackendResponses'] is True and browser['syntheticResponseData'] is False
            and browser['scriptErrors'] == [] and browser['unexpectedServiceErrors'] == [], 'Actual backend/native-page receipts required')
    access = e['integration/teacher-access-refusals.json']
    require(access['differentSubject'] in (403, 404) and access['foreignSchool'] in (403, 404), 'Both actual access refusals required')
    require(sql['oldFixtureRowsPreserved'] is True and sql['preservedExistingTables'] == raw['preservedExistingTables'] == 152
            and sql['allFiveArmenianUnitsActiveLocally'] is True and sql['policyBindings'] == 2
            and sql['masteryReviewBindings'] == sql['actualTeacherTasksCreated'] == 0
            and sql['actualAttempts'] == len(raw['attempts']) == 7 + j['practiceAnswers']
            and sql['actualSessions'] == len(raw['sessions']) and len(raw['bindings']) == 2, 'Actual persisted/preservation/learning-only counts differ')
    require({x['attemptId'] for x in e['integration/answered-private.json']} == {x['id'] for x in raw['attempts']}, 'Actual submitted answer identities differ')
    fence = e['integration/preservation-runtime-fence-exceptions.json']['changes']
    students = {x['id'] for x in fixture['accounts'] if x['role'] == 'student' and x['school'] == 'A'}
    for change in fence:
        before, after = change['before'], change['after']
        require(before['fence_kind'] == 'learner' and before['entity_id'] in students and after['generation'] > before['generation']
                and {k: v for k, v in before.items() if k != 'generation'} == {k: v for k, v in after.items() if k != 'generation'}, 'Unexpected earlier application row edit')
    cleanup = e['integration/owned-cleanup-independent.json']
    require(cleanup['ownedFixtureContainersRemaining'] == cleanup['ownedGatewayContainersRemaining'] == 0
            and cleanup['ownedNetworkRemoved'] is True and cleanup['noOtherResourcesChangedByThisCheck'] is True
            and e['integration/run-exit.json']['exitCode'] == 0 and e['integration/run-exit.json']['ownedContextsExited'] is True, 'Actual independent owned cleanup and successful exit required')
    return j, sql, fence


def validate_reused_sources(e):
    runtime = load('runtime-currentness.json'); reuse = e['integration/source-reuse-proof.json']
    require(runtime['passed'] is True and runtime['sourceCommit'] == SOURCE_COMMIT and len(runtime['functions']) == 15
            and runtime['uniqueSourceFiles'] == 44 and reuse['services'] == 39, 'Qualified unchanged runtime required')
    for name, digest in {**runtime['sourceFiles'], **reuse['extraSourceFilesSha256'], **reuse['unchangedWebAndBrowserHelperFilesSha256']}.items():
        path = (ROOT / name).resolve()
        require(path.is_relative_to(ROOT) and sha(path.read_bytes()) == digest, 'Current qualified source changed: ' + name)
    reference = e['integration/reference-evidence.json']; old = Path(reference['source']).resolve()
    require(old == Path('/workspace/armenian-7-unit-03-private-20261203/integration'), 'Bounded retained reference source required')
    for name, digest in reference['files'].items():
        path = (old / name).resolve()
        require(path.is_relative_to(old) and sha(path.read_bytes()) == digest, 'Retained reference evidence changed')
    old4 = Path(reference['historicalUnit4Source']).resolve()
    require(old4 == Path('/workspace/armenian-7-unit-04-private-20261204/integration'), 'Bounded Unit4 reused evidence source required')
    for name, digest in reference['historicalUnit4EvidenceSha256'].items():
        path = (old4 / name).resolve()
        require(path.is_relative_to(old4) and sha(path.read_bytes()) == digest, 'Retained Unit4 evidence changed')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare-review', action='store_true', required=True)
    parser.parse_args()
    frozen, sm, materials = validate_frozen_scope()
    d, p = load('compiler-notes/registration.json'), load('compiler-notes/configuration-proposal.json')
    validate_registration(d, p, frozen, sm)
    evidence = {name: load(name) for name in EVIDENCE}
    fixture, run, correction = validate_run(evidence, d, p, frozen)
    rows, versions, control_count = validate_actual_rows(evidence, d, frozen, correction)
    journey, sql, fence = validate_journey_cleanup(evidence, fixture)
    require(sql['actualImportedItems'] == frozen['counts']['questions'] and sql['guides'] == len(materials['guides']), 'Actual import totals differ')
    validate_reused_sources(evidence)
    counts = {**frozen['counts'], 'singleChoice': frozen['responseTypeCounts'].get('single_choice', 0),
              'typedFields': frozen['responseTypeCounts'].get('typed_fields', 0), 'editorialComponents': 9,
              'literalMandatoryOutcomes': 3, 'literalAdditionalOutcomes': 3}
    manifest = {
        'schemaVersion': 'haiedu-armenian7-unit5-bounded-publication-review-v1', 'unit': CODE, 'titleHy': 'Դերանուն',
        'status': 'review only; not published; candidate model and inactive binding', 'sourceCommit': SOURCE_COMMIT, 'counts': counts,
        'curriculum': {k: d['ids'][k] for k in ['subject', 'programme', 'unit', 'release', 'existingUnit1Release', 'existingUnit2Release', 'existingUnit3Release', 'existingUnit4Release', 'model', 'runtime']},
        'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'],
        'frozenInputsSha256': file_hash('local-compilation-inputs.json'), 'sourceMapSha256': frozen['sourceMap']['sha256'],
        'localCompilerSha256': sha((ROOT / 'scripts/content/prepare-armenian-7-unit-05-local.py').read_bytes()),
        'reviewHelperSha256': sha(Path(__file__).read_bytes()), 'candidateFilesSha256': frozen['files'],
        'focusedLocalEvidenceSha256': {n: file_hash(n) for n in sorted(evidence)},
        'itemVersions': [{'itemId': x['id'], 'versionId': versions[x['id']]['id'], 'versionNo': 1, 'snapshotSha256': sha(versions[x['id']]['snapshot'])} for x in sorted(rows['items'], key=lambda x: x['code'])],
        'guideVersions': [{'id': x['id'], 'versionNo': x['version_no'], 'fingerprint': x['fingerprint']} for x in sorted(rows['unit_material_versions'], key=lambda x: x['material_key'])],
        'learningContract': {'startingComponents': INITIAL, 'startingCompletionAtAnyScoreOpensAllGuidesAndPractice': True,
            'noninitialComponents': NONINITIAL, 'basicArticleContentMandatoryButNotInitiallyGated': True,
            'articleComponentsSupportAdditionalOutcomesPartially': True, 'practicePool': counts['practice'],
            'practicePerComponent': p['practiceItemsPerComponent'], 'practiceMaximum': 8,
            'helpScoringRecoveryRecommendation': 'Unchanged named technical reference; no new calibration',
            'masteryConfigured': False, 'chapterReviewConfigured': False, 'officialSchoolMarks': False,
            'recordings': 'deferred', 'privateTeacherTemplatesUnassigned': True},
        'observedLocalJourney': {'diagnosticAnswers': 7, 'diagnosticCorrect': 0, 'practiceAnswers': journey['practiceAnswers'],
            'typedPracticeAnswers': journey['typedPracticeAnswers'], 'acceptedAlternateVariantActuallyExercised': journey['acceptedAlternateVariantExercised'],
            'actualSubmissions': sql['actualAttempts'], 'actualSessions': sql['actualSessions'], 'explicitPendingResume': True,
            'savedKeySqlControls': control_count, 'gradedTypedControls': control_count, 'validationRefusals': 0, 'productionQA': False},
        'rehearsalCorrections': [] if correction is None else [{
            'kind': 'same-owned-run typed transport-envelope adapter',
            'initialTypedControlAttemptPassed': False, 'initialErrorCode': 'typed_fields_response_invalid',
            'initialFailedSqlCalls': 1, 'controlsGradedBeforeInitialFailure': 0,
            'cause': 'Local harness omitted the required response schema envelope; authored vectors, keys, criteria and application/runtime source stayed unchanged.',
            'rootContinuationSha256': file_hash(TYPED_ADAPTER_RECEIPT),
            'originalSeedSha256': correction['originalHarnessSource']['sha256'],
            'correctedSeedSha256': correction['harnessSourcesSha256']['local_seed.py'],
            'originalFailureEvidenceSha256': correction['preservedFailureEvidenceSha256'],
            'sameOwnedStack': True, 'stackRecreated': False, 'firstTrySuccessClaimed': False,
            'originalAndExecutedResponseHashesSeparatelyVerified': True,
            'finalGradedControlCalls': control_count, 'additionalControlValidationRefusals': 0}],
        'preservation': {'existingLocalApplicationTables': 152, 'earlierSelectedUnitsExactlyPreserved': 4, 'priorImmutableVersions': 171,
            'unit1Unit2Fixture': '4 retained synthetic sessions,23 session items,21 answers mapped to fresh fictional identities and current Auth; actual APIs compared',
            'unit3Unit4Fixture': 'NEW minimal D3+one Practice and D6+one Practice baselines; historical full journeys separately reused by exact hashes',
            'oldRowsPreservedExceptSyntheticCoordinationGeneration': True,
            'ownedCoordinationChanges': [{'beforeGeneration': x['before']['generation'], 'afterGeneration': x['after']['generation']} for x in fence],
            'resetOrSupersession': False},
        'approvals': {k: False for k in ['ownerExactBankAcceptance', 'individualManualReviewWaived', 'materialsAccepted', 'modelAccepted',
            'publicationApproved', 'sourcePushApproved', 'humanSmeApproved', 'specificLivePublicationApproved', 'productionWritesApproved']},
        'production': {'published': False, 'writesPerformed': False, 'qa': 'not run (paused by owner)', 'affectedQA': 'none', 'activationSqlIncluded': False},
        'futurePublicationSequence': [
            'Obtain exact bounded bank/material/model acceptance and explicit source publication/live saving/normal approvals/activation authority separately.',
            'Refresh source/runtime/bank and production preservation evidence; retain all four earlier units and learner activity.',
            'Prepare separately reviewed production-safe inactive imports; owned-local SQL cannot be used for production.',
            'Run exact-version QA, normal approvals, approved rehearsal/activation and independent preservation readback.',
            'Finish approved source/CI/domain/documentation/Notion records; production browser QA stays paused.'],
        'limits': [
            'Nine finite editorial components are not nine official outcomes. The six exact programme paragraphs keep their original bytes and NULL/local printed identifiers.',
            'Normative links are explicit derived partial semantic alignments, not printed topic codes or full national/annual attainment.',
            'S08 basic article use is mandatory content but partially supports additional A1; S09 article taxonomy/replacement is additional content with partial A2/A1 support. Neither gates initial entry.',
            'M3 secondary semantic-pair support is bounded to S03/S06/S07; speech, social performance, autonomous writing and full productive attainment remain unassessed.',
            'Familiar finite Practice, intentional variants and enumerated comparison pairs do not establish independent/unseen/equivalent assessment, human SME review or empirical calibration.',
            'Fresh focused owned-local PostgreSQL/Auth/Edge/Chromium with fictional accounts; unchanged historical runtime/browser evidence reused by exact hashes. No production, Safari, screen-reader or full-platform claim.'],
    }
    manifest['manifestSha256'] = sha(manifest)
    save('publication-manifest.json', manifest)
    save('bounded-review-manifest.json', {'schemaVersion': 'haiedu-armenian7-unit5-private-bounded-review-v1',
        'publicManifest': manifest, 'candidateFilesSha256': frozen['files'],
        'privateEvidenceFiles': {str(BASE / n): file_hash(n) for n in sorted(evidence)},
        'localRunId': run, 'approvalIncluded': False})
    print(json.dumps({'preparedReviewOnly': True, 'manifestSha256': manifest['manifestSha256'], 'questions': counts['questions'], 'productionWrites': False}))


if __name__ == '__main__':
    main()
