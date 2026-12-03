#!/usr/bin/env python3
"""Build a bounded, sanitized Unit2 REVIEW packet offline; never publish or run SQL.

An explicit --prepare-review is required. Missing, stale or failed actual local
receipts refuse output. Owned-local synthetic approvals confer no bank, material,
model, SME, source-push or production acceptance. There is no execution mode.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
BASE = Path('/workspace/armenian-7-unit-02-private-20261203')
OUT = BASE / 'publication-review'
PUBLIC = ROOT / 'docs/content/armenian-7-unit-02-publication-manifest-20261203.json'
COUNTS = {'questions': 69, 'startingSnapshot': 10, 'practice': 59,
          'singleChoice': 63, 'typedFields': 6, 'guides': 10,
          'privateFeedbackTeacherTemplates': 2, 'editorialComponents': 10}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()


def digest(value):
    return hashlib.sha256(value if isinstance(value, bytes) else canonical(value)).hexdigest()


def load(name):
    path = (BASE / name).resolve()
    require(path.is_relative_to(BASE) and path.is_file(), 'Missing bounded input: ' + name)
    return json.loads(path.read_text())


def file_hash(name):
    path = (BASE / name).resolve()
    require(path.is_relative_to(BASE) and path.is_file(), 'Unsafe or missing bounded input: ' + name)
    return digest(path.read_bytes())


def save(path, value, private=False):
    require(not path.is_symlink(), 'Output may not be a symlink')
    require(path == PUBLIC or path.resolve().is_relative_to(OUT), 'Unexpected output path')
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700 if private else 0o755)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    path.chmod(0o600 if private else 0o644)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare-review', action='store_true', required=True)
    parser.parse_args()
    require(not BASE.resolve().is_relative_to(ROOT), 'Protected inputs must remain outside Git')
    freeze = load('local-compilation-inputs.json')
    require(freeze['unit'] == 'ARM7-U02' and freeze['expectedApplicationTables'] == 152, 'Wrong frozen scope')
    for name, expected in freeze['files'].items():
        require(re.fullmatch('[a-f0-9]{64}', expected) and file_hash(name) == expected, 'Frozen input changed: ' + name)
    source = (ROOT / freeze['sourceMap']['path']).resolve()
    require(source.is_relative_to(ROOT) and digest(source.read_bytes()) == freeze['sourceMap']['sha256'], 'Source map changed')
    previous = Path(freeze['previousRegistration']['path']).resolve()
    require(previous == Path('/workspace/armenian-7-unit-01-publication-private-20261203/curriculum/registration.json') and digest(previous.read_bytes()) == freeze['previousRegistration']['sha256'], 'Published Unit1 reference changed')
    comparison = load('author-comparison.json')
    require(comparison['historyFreshnessPending'] is False and not comparison['blockingContentDefects'] and comparison['scope']['candidateSha256'] == file_hash('question-candidates.json') and comparison['ownerBankAcceptance'] is False and comparison['humanSmeApproved'] is False and comparison['publicationApproved'] is False, 'Current bounded bank comparison required')
    d, p = load('integration-preparation/registration.json'), load('integration-preparation/configuration-proposal.json')
    for value, key in [(d, 'registrationSha256'), (p, 'proposalSha256')]:
        require(digest({k: v for k, v in value.items() if k != key}) == value[key], 'Prepared self hash changed')
        require(value['localOnly'] is True and value['productionAuthorized'] is False and value['authority']['ownerBankAcceptance'] is False, 'Local authority changed')
    require(d['authority']['publicationApproved'] is False and d['authority']['productionWritesApproved'] is False and d['authority']['humanSmeApproved'] is False, 'Publication/SME approval must remain pending')
    require(p['authority']['productionApproval'] is False and p['authority']['humanSmeApproved'] is False, 'Model authority must remain pending')
    require(p['tables']['learning_model_configurations'][0]['configuration_kind'] == 'candidate' and p['tables']['learning_model_runtime_bindings'][0]['status'] == 'inactive', 'Prepared model/binding must remain inactive candidates')
    require(all(r['status'] == 'draft' for r in d['tables']['curriculum_releases']), 'Prepared release must stay draft')
    evidence_names = ['integration/qa-input.json', 'integration/qa-results.json', 'integration/reference-journey-result.json',
                      'integration/journey-result.json', 'integration/actual-browser-result.json', 'integration/sql-typed-controls.json',
                      'integration/sql-verification.json', 'integration/sql-independent-readback.json', 'integration/local-guard-refusal.json',
                      'integration/preservation-runtime-fence-exceptions.json', 'integration/cleanup.json', 'integration/source-reuse-proof.json',
                      'source-review/material-final-followup.json', 'runtime-currentness.json', 'content-check.json']
    evidence = {name: load(name) for name in evidence_names}
    fixture = load('integration/fixture.json'); run = fixture['runId']; commit = fixture['sourceCommit']
    require(fixture['productionTouched'] is False and re.fullmatch('[a-f0-9]{24}', run), 'Wrong owned local fixture')
    for name, value in evidence.items():
        if name not in ['integration/qa-input.json', 'integration/sql-independent-readback.json', 'source-review/material-final-followup.json']:
            require(value.get('passed') is True, 'Actual check has not passed: ' + name)
        require(value.get('productionTouched', False) is False and value.get('productionWrites', False) is False, 'Production write claim in local evidence')
        if 'runId' in value:
            require(value['runId'] == run, 'Evidence belongs to another local run: ' + name)
        if 'sourceCommit' in value:
            require(value['sourceCommit'] == commit, 'Evidence belongs to another source: ' + name)
    q, qa = evidence['integration/qa-input.json'], evidence['integration/qa-results.json']
    require(q['kind'] == 'actual-owned-local-sql-rows' and qa['inputKind'] == q['kind'], 'Actual SQL QA rows required')
    require(q['registrationSha256'] == qa['registrationSha256'] == d['registrationSha256'] and q['rowsSha256'] == qa['rowsSha256'] == digest(q['rows']), 'SQL QA hash binding differs')
    rows = q['rows']; require(len(rows['items']) == qa['eligiblePassed'] == 69 and qa['typedItems'] == 6 and qa['choiceCases'] == 189, 'Actual QA counts differ')
    require(Counter(i['item_type'] for i in rows['items']) == {'single_choice': 63, 'typed_fields': 6}, 'Response type counts differ')
    require({i['id'] for i in rows['items']} == {i['id'] for i in d['tables']['items']} == {i['id'] for i in qa['items']}, 'Bound item identities differ')
    require(all(i['passed'] is True and not i['errors'] for i in qa['items']), 'Item QA failed')
    require(d['diagnosticItems'] == 10 and d['practiceItems'] == 59 and d['teacherTaskDefinitions'] == 2, 'Allocation/teacher-definition counts differ')
    require(len(rows['unit_material_versions']) == len(qa['materialQa']) == 10 and all(g['passed'] and not g['issues'] for g in qa['materialQa']), 'Guide QA incomplete')
    follow = evidence['source-review/material-final-followup.json']
    require(follow['finalMaterialSha256'] == file_hash('authored-materials.json') and not follow['blockingFindings'] and not follow['remainingWordingOrSourceFindings'] and follow['readyForRootFrozenLocalCompilation'] is True and follow['publicationApprovedByThisReview'] is False, 'Final material follow-up missing or changed')
    journey, reference = evidence['integration/journey-result.json'], evidence['integration/reference-journey-result.json']
    require(journey['diagnosticAnswers'] == 10 and journey['baselineCorrect'] == 0 and journey['guideCount'] == 10 and journey['practiceStillActive'] and journey['typedPracticeAnswers'] >= 1 and journey['hintedChoicePracticeAnswers'] == 1, 'Actual Unit2 journey incomplete')
    require(journey['twoArmenianUnitContexts'] and journey['unit1SelectedProgressExact'] and journey['unit1TeacherDetailExact'] and reference['diagnosticAnswers'] == 6, 'Two-unit preservation journey incomplete')
    browser = evidence['integration/actual-browser-result.json']; require(browser['actualBackendResponses'] is True and browser['syntheticResponseData'] is False and not browser['scriptErrors'] and not browser['unexpectedServiceErrors'], 'Real local-page check incomplete')
    sql = evidence['integration/sql-verification.json']; readback = evidence['integration/sql-independent-readback.json']
    require(sql['preservedExistingTables'] == readback['preservedExistingTables'] == 152 and sql['oldFixtureRowsPreserved'] and sql['unit1AndUnit2ActiveLocally'] and sql['masteryReviewBindings'] == sql['actualTeacherTasksCreated'] == 0, 'SQL preservation/learning-only scope differs')
    require(sql['actualSessions'] == len(readback['sessions']) == 2 and sql['actualAttempts'] == len(readback['attempts']) == 10 + journey['practiceAnswers'] and sql['actualImportedItems'] == 69 and sql['guides'] == 10, 'Actual SQL journey counts differ')
    require({s['id'] for s in readback['sessions']} == {load('integration/baseline-result.json')['sessionId'], load('integration/practice-result.json')['sessionId']}, 'Actual session identities differ')
    typed = evidence['integration/sql-typed-controls.json']['cases']; require(len(typed) == len(load('typed-controls.json')['cases']) and all(c['actualCorrect'] is c['expectedCorrect'] for c in typed), 'Actual typed SQL controls incomplete')
    answered = load('integration/answered-private.json'); require({a['attemptId'] for a in answered} == {a['id'] for a in readback['attempts']} and all(a['curriculum_release_id'] == d['ids']['release'] for a in readback['attempts']), 'Actual SQL answer identities differ')
    fence = evidence['integration/preservation-runtime-fence-exceptions.json']
    for change in fence['changes']:
        before, after = change['before'], change['after']
        require(before['fence_kind'] == 'learner' and before['entity_id'] in [a['id'] for a in fixture['accounts'] if a['role'] == 'student'] and after['generation'] > before['generation'] and {k: v for k, v in before.items() if k != 'generation'} == {k: v for k, v in after.items() if k != 'generation'}, 'Unexpected retained-row exception')
    runtime = evidence['runtime-currentness.json']; require(runtime['functions'] == 15 and runtime['uniqueSourceFiles'] == 44 and runtime['runtimeDeploymentRequired'] is False and runtime['freshProviderMetadata'] is True, 'Runtime currentness proof incomplete')
    versions = {v['item_id']: v for v in rows['item_versions']}; require(len(versions) == 69 and all(versions[i['id']]['id'] == d['ids']['items'][i['code']]['version'] and versions[i['id']]['version_no'] == 1 for i in rows['items']), 'Exact immutable version set required')
    manifest = {'schemaVersion': 'haiedu-armenian7-unit2-bounded-publication-review-v1', 'unit': 'ARM7-U02', 'titleHy': 'Գոյական', 'preparedAtUtc': datetime.now(timezone.utc).isoformat(),
                'status': 'review-packet-only; candidate model and unreleased Unit2', 'sourceCommit': commit, 'counts': COUNTS,
                'curriculum': {k: d['ids'][k] for k in ['subject', 'programme', 'unit', 'release', 'existingUnit1Release', 'existingUnit1Unit', 'model', 'runtime']},
                'registrationSha256': d['registrationSha256'], 'configurationProposalSha256': p['proposalSha256'], 'frozenInputsSha256': file_hash('local-compilation-inputs.json'), 'sourceMapSha256': freeze['sourceMap']['sha256'],
                'candidateFilesSha256': freeze['files'], 'focusedLocalEvidenceSha256': {n: file_hash(n) for n in evidence_names},
                'itemVersions': [{'itemId': i['id'], 'versionId': versions[i['id']]['id'], 'versionNo': versions[i['id']]['version_no'], 'snapshotSha256': digest(versions[i['id']]['snapshot'])} for i in sorted(rows['items'], key=lambda i: i['code'])],
                'guideVersions': [{'id': g['id'], 'versionNo': g['version_no'], 'fingerprint': g['fingerprint']} for g in sorted(rows['unit_material_versions'], key=lambda g: g['material_key'])],
                'learningContract': {'familiarStartingQuestions': 10, 'opensGuidesAndPracticeAtAnyScore': True, 'practiceMaximum': 8, 'help': 'Practice only; existing estimate/recovery/recommendation rules unchanged', 'masteryConfigured': False, 'chapterReviewConfigured': False, 'officialSchoolMarks': False, 'recordings': 'deferred', 'teacherTemplatesRemainPrivateUnassigned': True},
                'runtime': {'unchangedFunctions': 15, 'unchangedSourceFiles': 44, 'newDeployRequiredByCurrentProof': False, 'sourceReadbacks': 'fresh provider metadata plus retained same-version bundle readbacks; not fresh signed-in production QA'},
                'preservation': {'localApplicationTables': 152, 'oldContentProgrammeSourcesUnit1AndLearnerRecordsRetained': True, 'ownedLearnerFenceGenerationExceptions': len(fence['changes']), 'exception': 'Only monotonically increasing coordination generations for owned fictional learners; no prior answer/session edits. Local proof, not a production preservation claim.', 'supersessionOrReset': False},
                'approvals': {k: False for k in ['ownerExactBankAcceptance', 'materialsAccepted', 'modelAccepted', 'publicationApproved', 'sourcePushApproved', 'humanSmeApproved', 'productionWritesApproved']},
                'production': {'writesPerformed': False, 'published': False, 'qa': 'not run (paused by owner)', 'executableSqlOrExecutionModeIncluded': False},
                'futurePublicationSequence': ['Obtain explicit version-bound acceptance of this bank, materials/model and specific publication writes; separate source publication approval.', 'Recheck current production programme/source/runtime identities and whole-bank freshness; retain Unit1 and every preexisting record.', 'Prepare separately reviewed inactive Unit2 imports/configuration with current guards; this local guarded SQL is not production SQL.', 'Only after specific approval, perform current exact-version QA/normal approvals, activate the new Unit2 release and read back preservation; no old release edits or reset.', 'Record the actual release and align project/roadmap/Notion; production QA remains paused unless requested.'],
                'limits': ['Synthetic fictional users on owned local PostgreSQL/Auth/Edge and Chromium only; no production learner journey, Safari or screen-reader claim.', 'Source/meaning and prompt-first automated checks are not independent human SME review or empirical calibration.', 'Ten editorial components and finite familiar questions do not establish complete official outcome attainment.']}
    manifest['manifestSha256'] = digest(manifest)
    private = {'schemaVersion': 'haiedu-armenian7-unit2-private-bounded-review-v1', 'publicManifest': manifest, 'helperSha256': digest(Path(__file__).read_bytes()), 'privateInputs': {str(BASE / n): file_hash(n) for n in evidence_names}, 'localRunId': run, 'approvalIncluded': False}
    save(OUT / 'bounded-review-manifest.json', private, private=True)
    save(PUBLIC, manifest)
    print(json.dumps({'preparedReviewOnly': True, 'manifestSha256': manifest['manifestSha256'], 'questions': 69, 'productionWrites': False}))


if __name__ == '__main__':
    main()
