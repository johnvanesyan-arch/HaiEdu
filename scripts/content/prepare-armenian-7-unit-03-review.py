#!/usr/bin/env python3
"""Build only a private, sanitized Unit3 REVIEW packet offline; never publish.

--prepare-review is required. Actual owned-local QA/journey/browser/SQL/cleanup
receipts must pass first. The sanitized JSON is left outside Git for root review;
no source, live, bank/MVP, material/model or SME approval is created or implied.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/workspace/armenian-7-unit-03-private-20261203')
OUT = BASE / 'review-preparation'
LOCAL_COMPILER = ROOT / 'scripts/content/prepare-armenian-7-unit-03-local.py'
COUNTS = {'questions': 34, 'startingSnapshot': 3, 'practice': 31, 'singleChoice': 31,
          'typedFields': 3, 'guides': 6, 'privateFeedbackTeacherTemplates': 2,
          'editorialComponents': 6, 'literalMandatoryOutcomes': 2, 'literalAdditionalOutcomes': 2}
EVIDENCE = ['integration/qa-input.json', 'integration/qa-results.json',
            'integration/unit1-reference-journey-result.json', 'integration/unit2-reference-journey-result.json',
            'integration/journey-result.json', 'integration/actual-browser-result.json',
            'integration/sql-typed-controls.json', 'integration/sql-verification.json',
            'integration/sql-independent-readback.json', 'integration/local-guard-refusal.json',
            'integration/preservation-runtime-fence-exceptions.json', 'integration/cleanup.json',
            'integration/source-reuse-proof.json', 'integration/focused-local-result.json',
            'integration/derived-completion-reason-correction.json', 'integration/owned-cleanup-independent.json', 'runtime-currentness.json',
            'source-review/targeted-followup-final34.json', 'source-review/targeted-final34-collision-clarification.json',
            'source-review/comparison-metadata-qualification.json']


def require(condition, message):
    if not condition:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()


def digest(value):
    return hashlib.sha256(value if isinstance(value, bytes) else canonical(value)).hexdigest()


def file_path(name):
    path = (BASE / name).resolve()
    require(path.is_relative_to(BASE) and path.is_file(), 'Unsafe or missing bounded input: ' + name)
    return path


def load(name):
    return json.loads(file_path(name).read_text())


def file_hash(name):
    return digest(file_path(name).read_bytes())


def self_hash(value, key):
    require(re.fullmatch('[a-f0-9]{64}', value[key]) and value[key] == digest({k: v for k, v in value.items() if k != key}), 'Self hash changed: ' + key)


def save(name, value):
    path = (OUT / name).resolve()
    require(path.is_relative_to(OUT) and not (OUT / name).is_symlink(), 'Private output scope required')
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n'); path.chmod(0o600)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare-review', action='store_true', required=True)
    parser.parse_args()
    require(not BASE.resolve().is_relative_to(ROOT), 'Protected review packet must remain outside Git')
    freeze = load('local-compilation-inputs.json')
    require(freeze['unit'] == 'ARM7-U03' and freeze['expectedApplicationTables'] == 152, 'Wrong frozen scope')
    for name, expected in freeze['files'].items():
        require(re.fullmatch('[a-f0-9]{64}', expected) and file_hash(name) == expected, 'Frozen input changed: ' + name)
    source = (ROOT / freeze['sourceMap']['path']).resolve()
    require(source == ROOT / 'docs/content/armenian-7-unit-03-source-map-20261203.json' and digest(source.read_bytes()) == freeze['sourceMap']['sha256'], 'Exact source map changed')
    for key, expected_path in [('previousRegistration', '/workspace/armenian-7-unit-01-publication-private-20261203/curriculum/registration.json'), ('previousUnit2Registration', '/workspace/armenian-7-unit-02-publication-private-20261203/curriculum/registration.json'), ('previousUnit2Publication', '/workspace/armenian-7-unit-02-publication-private-20261203/production/independent-publication-readback.json')]:
        path = Path(freeze[key]['path']).resolve()
        require(path == Path(expected_path) and digest(path.read_bytes()) == freeze[key]['sha256'], 'Published prior-unit proof changed: ' + key)
    d, p = load('integration-preparation/registration.json'), load('integration-preparation/configuration-proposal.json')
    self_hash(d, 'registrationSha256'); self_hash(p, 'proposalSha256')
    compiler = load('compiler-notes/compiler-readiness.json')
    require(compiler['helperSha256'] == digest(LOCAL_COMPILER.read_bytes()) and compiler['registrationSha256'] == d['registrationSha256'] and compiler['configurationProposalSha256'] == p['proposalSha256'], 'Exact compiled helper/packet proof required')
    require(d['localOnly'] and p['localOnly'] and d['productionAuthorized'] is False and p['productionAuthorized'] is False, 'Owned-local candidate scope required')
    require(all(d['authority'][key] is False for key in ['ownerBankAcceptance', 'publicationApproved', 'productionWritesApproved', 'humanSmeApproved']) and p['authority']['ownerBankAcceptance'] is False and p['authority']['productionApproval'] is False and p['authority']['humanSmeApproved'] is False, 'Bank/publication/SME authority must remain pending')
    require(p['tables']['learning_model_configurations'][0]['configuration_kind'] == 'candidate' and p['tables']['learning_model_runtime_bindings'][0]['status'] == 'inactive' and all(r['status'] == 'draft' for r in d['tables']['curriculum_releases']), 'Prepared model/binding/release must remain candidate/inactive/draft')
    require([r['official_code'] for r in d['tables']['learning_outcomes']] == [None, None, '1․', '2․'] and [r['official_code_snapshot'] for r in d['tables']['curriculum_release_outcomes']] == [None, None, '1․', '2․'], 'Four literal outcomes and null unnumbered identifiers required')
    skills = {r['skill_code_snapshot']: r for r in d['tables']['curriculum_release_skills']}
    require(len(skills) == 6 and all(skills[f'ARM7-U03-S{n:02d}']['disposition_snapshot'] == ('additional_only' if n in [2, 3, 4] else 'partial_mandatory_scope') for n in range(1, 7)), 'Mandatory/additional editorial scope changed')
    require(set(p['policies']) == {'diagnostic', 'practice'} and all('readinessSkillIds' not in v and 'minimumPercent' not in v and 'minimumCorrectBySkill' not in v for v in p['policies'].values()), 'No readiness/pass/Mastery/Review criteria may be added')
    comparison = load('author-comparison.json')
    require(comparison['historyFreshnessPending'] is False and not comparison['blockingContentDefects'] and comparison['scope']['candidateSha256'] == file_hash('question-candidates.json') and comparison['scope']['materialsSha256'] == file_hash('authored-materials.json') and comparison['scope']['applicablePriorItems'] >= 97 and all(comparison[k] is False for k in ['ownerBankAcceptance', 'humanSmeApproved', 'publicationApproved']), 'Current complete bounded bank review required')
    evidence = {name: load(name) for name in EVIDENCE}
    fixture = load('integration/fixture.json'); run, commit = fixture['runId'], fixture['sourceCommit']
    require(fixture['fixtureVersion'] == 'armenian7-unit3-learning-owned-local-v1' and fixture['productionTouched'] is False and re.fullmatch('[a-f0-9]{24}', run), 'Actual owned-local fixture required')
    for name, value in evidence.items():
        if name not in ['integration/qa-input.json', 'integration/sql-independent-readback.json']:
            require(value.get('passed') is True, 'Actual focused check has not passed: ' + name)
        require(value.get('productionTouched', False) is False and value.get('productionWrites', False) is False, 'Production activity is outside this review')
        if 'runId' in value:
            require(value['runId'] == run, 'Receipt belongs to another local run: ' + name)
        if 'sourceCommit' in value:
            require(value['sourceCommit'] == commit, 'Receipt belongs to another source: ' + name)
    first, target, qualified = [evidence['source-review/' + n] for n in ['targeted-followup-final34.json', 'targeted-final34-collision-clarification.json', 'comparison-metadata-qualification.json']]
    require(first['postEditInputHashes']['authored-materials.json']['sha256'] == target['inputs']['currentMaterials']['sha256'] == file_hash('authored-materials.json') and target['inputs']['preservedPriorTargetedReceipt']['sha256'] == file_hash('source-review/targeted-followup-final34.json'), 'Actual material/source follow-up chain changed')
    require(qualified['beforePacketSha256'] == target['inputs']['currentQuestionPacket']['sha256'] and qualified['afterPacketSha256'] == file_hash('question-candidates.json') and qualified['exactAll34PromptsOptionsKeysDefinitionsHintsAndFeedbackUnchanged'] is True and all(x['initialBlindAnswerStillAccepted'] for x in target['keyBindings']) and first['humanSmeApprovalClaimed'] is False and target['humanSmeApprovalClaimed'] is False, 'Actual one-stem/content-metadata review chain required')
    focused = evidence['integration/focused-local-result.json']
    require(focused['registrationSha256'] == d['registrationSha256'] and focused['proposalSha256'] == p['proposalSha256'] and focused['frozenInputsSha256'] == file_hash('local-compilation-inputs.json') and focused['frozenInputFilesUnchanged'] == 18 and focused['ownerBankAcceptance'] is False and focused['productionApproval'] is False and focused['humanSmeApproval'] is False, 'Actual focused summary is not bound to final local scope')
    for name, expected in focused['evidenceSha256'].items():
        require(file_hash('integration/' + name) == expected, 'Actual focused evidence changed: ' + name)
    correction = evidence['integration/derived-completion-reason-correction.json']
    require(correction['actualSavedCompletionReason'] == 'independent_recovery' and correction['finitePoolExhaustionProven'] is False and correction['frozenInputsChanged'] is False and correction['rawSqlUnchangedSha256'] == file_hash('integration/sql-independent-readback.json'), 'Actual completion-reason correction required')
    for name, expected in correction['updatedDerivedSha256'].items():
        require(file_hash('integration/' + name) == expected, 'Corrected derived evidence changed: ' + name)
    cleanup = evidence['integration/owned-cleanup-independent.json']
    require(cleanup['ownedFixtureContainersRemaining'] == cleanup['ownedGatewayContainersRemaining'] == 0 and cleanup['ownedNetworkRemoved'] is True and cleanup['noOtherResourcesChangedByThisCheck'] is True, 'Actual owned-resource cleanup incomplete')
    q, qa = evidence['integration/qa-input.json'], evidence['integration/qa-results.json']; rows = q['rows']
    require(q['kind'] == qa['inputKind'] == 'actual-owned-local-sql-rows' and q['registrationSha256'] == qa['registrationSha256'] == d['registrationSha256'] and q['rowsSha256'] == qa['rowsSha256'] == digest(rows), 'Actual SQL QA rows/hash binding required')
    require(len(rows['items']) == qa['eligiblePassed'] == 34 and qa['choiceCases'] == 93 and qa['typedItems'] == 3 and Counter(i['item_type'] for i in rows['items']) == {'single_choice': 31, 'typed_fields': 3}, 'Actual34/93choice/3typed QA required')
    require({i['id'] for i in rows['items']} == {i['id'] for i in d['tables']['items']} == {i['id'] for i in qa['items']} and all(i['passed'] and not i['errors'] for i in qa['items']), 'Exact current item identities/QA differ')
    require(d['diagnosticItems'] == 3 and d['practiceItems'] == 31 and d['teacherTaskDefinitions'] == 2 and len(rows['unit_material_versions']) == len(qa['materialQa']) == 6 and all(g['passed'] and not g['issues'] for g in qa['materialQa']), 'Exact allocation/material QA required')
    journey = evidence['integration/journey-result.json']; references = [evidence[f'integration/unit{n}-reference-journey-result.json'] for n in [1, 2]]
    require([r['diagnosticAnswers'] for r in references] == [6, 10] and journey['diagnosticAnswers'] == 3 and journey['baselineCorrect'] == 0 and journey['guideCount'] == 6 and journey['practiceStillActive'] and journey['typedPracticeAnswers'] >= 1 and journey['hintedChoicePracticeAnswers'] >= 1 and journey['armenianUnitContextCount'] == 3 and journey['earlierSelectedProgressExact'] == journey['earlierTeacherDetailsExact'] == 2 and journey['additionalComponentsInitiallyUnanswered'] and journey['practicePoolItems'] == 31, 'Actual three-unit learner/teacher journey incomplete')
    browser = evidence['integration/actual-browser-result.json']
    require(browser['actualBackendResponses'] is True and browser['syntheticResponseData'] is False and not browser['scriptErrors'] and not browser['unexpectedServiceErrors'], 'Actual local-page/layout check incomplete')
    sql, readback = evidence['integration/sql-verification.json'], evidence['integration/sql-independent-readback.json']
    require(sql['oldFixtureRowsPreserved'] and sql['allThreeArmenianUnitsActiveLocally'] and sql['preservedExistingTables'] == readback['preservedExistingTables'] == 152 and sql['masteryReviewBindings'] == sql['actualTeacherTasksCreated'] == 0 and sql['actualSessions'] == len(readback['sessions']) == 3 and sql['actualAttempts'] == len(readback['attempts']) == 3 + journey['practiceAnswers'] and sql['actualImportedItems'] == 34 and sql['guides'] == 6, 'Actual SQL preservation/count scope differs')
    practice = load('integration/practice-result.json')
    require({s['id'] for s in readback['sessions']} == {load('integration/baseline-result.json')['sessionId'], practice['sessionId'], practice['earlierCompletedPracticeSession']} and {a['attemptId'] for a in load('integration/answered-private.json')} == {a['id'] for a in readback['attempts']} and all(a['curriculum_release_id'] == d['ids']['release'] for a in readback['attempts']), 'Actual SQL session/answer identities differ')
    completed_practice = [s for s in readback['sessions'] if s['mode'] == 'practice' and s['status'] == 'completed']
    active_practice = [s for s in readback['sessions'] if s['mode'] == 'practice' and s['status'] == 'active']
    require(len(completed_practice) == len(active_practice) == 1 and completed_practice[0]['answered_count'] == 5 and completed_practice[0]['metadata']['completionReason'] == 'independent_recovery' and active_practice[0]['answered_count'] == practice['actualAnswers'] == journey['activePracticeAnswers'] == 1 and journey['practiceAnswers'] == practice['totalUnitPracticeAnswers'] == 6 and journey['actualUnitSubmissions'] == 9 and journey['explicitSavedSessionResumed'] is True and practice['pendingPosition'] == 2, 'Actual independent-recovery completion and separate saved resume required; finite pool exhaustion is not claimed')
    typed = evidence['integration/sql-typed-controls.json']['cases']
    require(len(typed) == len(load('typed-controls.json')['cases']) == 24 and all(c['actualCorrect'] is c['expectedCorrect'] for c in typed), 'All24 actual finite-key SQL controls required')
    fence = evidence['integration/preservation-runtime-fence-exceptions.json']
    for change in fence['changes']:
        before, after = change['before'], change['after']
        require(before['fence_kind'] == 'learner' and before['entity_id'] in [a['id'] for a in fixture['accounts'] if a['role'] == 'student'] and after['generation'] > before['generation'] and {k: v for k, v in before.items() if k != 'generation'} == {k: v for k, v in after.items() if k != 'generation'}, 'Unexpected old-row change')
    runtime = evidence['runtime-currentness.json']
    require(len(runtime['functions']) == 15 and len(runtime['sourceFiles']) == runtime['uniqueSourceFiles'] == 44 and runtime['runtimeDeploymentRequired'] is False and runtime['freshProviderMetadata'] is True, 'Actual unchanged runtime qualification incomplete')
    versions = {v['item_id']: v for v in rows['item_versions']}
    require(len(versions) == 34 and all(versions[i['id']]['id'] == d['ids']['items'][i['code']]['version'] and versions[i['id']]['version_no'] == 1 for i in rows['items']), 'Exact immutable version set required')
    manifest = {'schemaVersion': 'haiedu-armenian7-unit3-bounded-publication-review-v1', 'unit': 'ARM7-U03', 'titleHy': 'Ածական', 'status': 'review only; unreleased Unit3; model candidate/binding inactive', 'sourceCommit': commit, 'counts': COUNTS,
                'curriculum': {k: d['ids'][k] for k in ['subject', 'programme', 'unit', 'release', 'existingUnit1Release', 'existingUnit1Unit', 'existingUnit2Release', 'existingUnit2Unit', 'model', 'runtime']},
                'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'], 'localCompilerSha256': digest(LOCAL_COMPILER.read_bytes()), 'reviewHelperSha256': digest(Path(__file__).read_bytes()), 'frozenInputsSha256': file_hash('local-compilation-inputs.json'), 'sourceMapSha256': freeze['sourceMap']['sha256'], 'candidateFilesSha256': freeze['files'], 'focusedLocalEvidenceSha256': {n: file_hash(n) for n in EVIDENCE},
                'itemVersions': [{'itemId': i['id'], 'versionId': versions[i['id']]['id'], 'versionNo': 1, 'snapshotSha256': digest(versions[i['id']]['snapshot'])} for i in sorted(rows['items'], key=lambda i: i['code'])], 'guideVersions': [{'id': g['id'], 'versionNo': g['version_no'], 'fingerprint': g['fingerprint']} for g in sorted(rows['unit_material_versions'], key=lambda g: g['material_key'])],
                'learningContract': {'familiarStartingQuestions': 3, 'startingComponents': ['S01', 'S05', 'S06'], 'opensAllSixGuidesAndPracticeAtAnyScore': True, 'additionalOnlyComponents': ['S02', 'S03', 'S04'], 'additionalComponentsAreNotInitialGate': True, 'practicePool': 31, 'practicePerComponent': p['practiceItemsPerComponent'], 'practiceMaximum': 8, 'separatePartialMandatoryAndAdditionalReporting': True, 'help': 'Practice only; unchanged named technical scoring/recovery/recommendation', 'readinessOrFormalPassAdded': False, 'masteryConfigured': False, 'chapterReviewConfigured': False, 'officialSchoolMarks': False, 'audioOrRecordings': 'deferred', 'privateTeacherTemplatesRemainUnassigned': True},
                'observedLocalJourney': {'startingCorrect': 0, 'startingAnswers': 3, 'practiceAnswers': journey['practiceAnswers'], 'typedPracticeAnswers': journey['typedPracticeAnswers'], 'helpedChoiceAnswers': journey['hintedChoicePracticeAnswers'], 'totalSubmissions': journey['actualUnitSubmissions'], 'completedPracticeAnswers': 5, 'completedPracticeReason': completed_practice[0]['metadata']['completionReason'], 'finitePoolExhaustionVerified': False, 'separatePendingPracticeAnswers': practice['actualAnswers'], 'pendingQuestionPosition': practice['pendingPosition'], 'explicitSavedSessionResumed': True, 'actualSqlTypedControls': 24},
                'runtime': {'unchangedFunctions': 15, 'unchangedSourceFiles': 44, 'newDeployRequiredByQualifiedProof': False, 'scope': 'Fresh provider metadata plus rehashed retained same-version source readbacks; not signed-in production QA.'},
                'preservation': {'localApplicationTables': 152, 'originalRowsPreservedExceptOwnedCoordinationGenerations': True, 'bothOlderUnitSelectedProgressAndTeacherDetailsExact': True, 'ownedLearnerFenceGenerationExceptions': len(fence['changes']), 'ownedCoordinationGenerationChanges': [{'beforeGeneration': c['before']['generation'], 'afterGeneration': c['after']['generation']} for c in fence['changes']], 'exception': 'Only increasing coordination generations for owned fictional learners; no old answer/session edits. Local proof only.', 'supersessionOrReset': False},
                'approvals': {key: False for key in ['ownerExactBankAcceptance', 'individualManualReviewWaived', 'materialsAccepted', 'modelAccepted', 'publicationApproved', 'sourcePushApproved', 'humanSmeApproved', 'specificLivePublicationApproved', 'productionWritesApproved']}, 'production': {'published': False, 'writesPerformed': False, 'qa': 'not run (paused by owner)', 'activationSqlOrExecutionModeIncluded': False},
                'futurePublicationSequence': ['Obtain exact version-bound bank/MVP-waiver/material/model acceptance and explicit permission to save and activate this Unit3 on live HaiEdu; source publication remains separately approved.', 'Recheck actual current whole-bank/source/runtime metadata and preservation; retain Unit1/Unit2 and the existing formal programme/book/sources.', 'Prepare separately reviewed production-safe inactive imports; these existing owned-local SQL files are not production SQL.', 'Only with actual live authority, use current exact-version QA/normal approvals then bounded rollback/activation/preservation readback; no old release or learner reset.', 'Record actual source/CI/delivery/publication and align the roadmap; production browser QA stays paused unless requested.'],
                'limits': ['Six editorial components are partial learning support, not six official outcomes. Only four literal outcomes are registered; composition/degrees are additional content.', 'Finite familiar questions and classroom observations do not establish unseen/form-equivalent/complete productive attainment, human SME review or empirical calibration.', 'Focused synthetic owned-local PostgreSQL/Auth/Edge/Chromium only; no production learner journey, Safari or screen-reader claim.']}
    manifest['manifestSha256'] = digest(manifest)
    save('publication-manifest.json', manifest)
    save('bounded-review-manifest.json', {'schemaVersion': 'haiedu-armenian7-unit3-private-bounded-review-v1', 'publicManifest': manifest, 'privateEvidenceFiles': {str(BASE / name): file_hash(name) for name in EVIDENCE}, 'localRunId': run, 'approvalIncluded': False})
    print(json.dumps({'preparedReviewOnly': True, 'manifestSha256': manifest['manifestSha256'], 'questions': 34, 'output': str(OUT), 'productionWrites': False}))


if __name__ == '__main__':
    main()
