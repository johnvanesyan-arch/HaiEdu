#!/usr/bin/env python3
"""Freeze a redacted, bounded Algebra launch review; never connect to a service.

The private input must already contain the compiled curriculum/configuration and
independently checked starting questions. This does not record owner acceptance,
compile approvals, or qualify protected questions. Prompts and keys stay private.
"""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PRACTICE_SHA = '6d6384938e2ff3e914c1e041ffcb53e80c3c1819a2d584d5e14a0be88d51617e'
GUIDES_SHA = '9ffdcd601f977daf17368e331360b3bdacbc75bda4146de4bb97b12f7e154989'
DIAGNOSTIC_SHA = 'ec8591ae6088e6ae952be94ab05efe4d73cbb6ff0f30823d09d27eaa98943e7e'
BROWSER_BUILD = '4996a89fa91d719dcd66719da30f4933de7332bad0e9bb43abc9936cbef03d15'


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def digest(value):
    return hashlib.sha256(value if isinstance(value, bytes) else canonical(value).encode()).hexdigest()


def load(path):
    return json.loads(path.read_text())


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    path.chmod(0o600)


def prepare(private):
    assert not private.is_relative_to(ROOT), 'Restricted output must stay outside Git'
    registration = load(private / 'curriculum/registration.json')
    configuration = load(private / 'configuration-proposal.json')
    reviewed = load(private / 'root-starting-check-review.json')
    sources = load(private / 'assessment/0700/final-file-sha256.json')
    ids, tables = registration['ids'], registration['tables']
    assert registration['diagnosticItems'] == 28 and registration['practiceItems'] == 52
    assert configuration['completeCandidateFormsPresent'] is True
    assert configuration['scope']['curriculumReleaseId'] == ids['release']
    assert reviewed['passed'] and reviewed['packetSha256'] == DIAGNOSTIC_SHA
    assert len(reviewed['items']) == 28
    packet = private / 'assessment/0700/starting-check-author-packet.json'
    assert digest(packet.read_bytes()) == DIAGNOSTIC_SHA
    assert sources['starting-check-author-packet.json'] == DIAGNOSTIC_SHA
    frozen = registration['preservation']['frozenInputs']
    assert frozen['chapter1-practice.json'] == PRACTICE_SHA
    assert frozen['guides-and-worked-tasks.json'] == GUIDES_SHA
    for name, key in [('registrationSha256', registration), ('proposalSha256', configuration)]:
        assert digest({k: v for k, v in key.items() if k != name}) == key[name]
    sql = load(private / 'curriculum/sql-index.json')
    for row in sql:
        content = (private / 'curriculum/sql' / (row['name'] + '.sql')).read_bytes()
        assert digest(content) == row['sha256'] and len(content) == row['bytes']
    items = [{
        'code': row['code'], 'id': row['id'], 'version': row['version_no'],
        'immutableVersionId': ids['items'][row['code']]['version'],
        'purpose': ids['items'][row['code']]['purpose'],
        'form': ids['items'][row['code']]['form'], 'responseType': row['item_type'],
    } for row in tables['items']]
    assert len(items) == len({row['id'] for row in items}) == 80
    assert len(configuration['tables']['assessment_form_items']) == 28
    runtime = configuration['tables']['runtime_builds'][0]
    edge_files = {name: value for name, value in runtime['implementation_manifest']['sourceFiles'].items()
                  if name.endswith('/index.ts')}
    assert len(edge_files) == 12
    sql_path = 'supabase/updates/sql/20261128130813_exact_number.sql'
    manifest = {
        'schemaVersion': 'haiedu-algebra7-chapter01-learning-pilot-review-v1',
        'date': '2026-11-29', 'status': 'Prepared proposal; acceptance and live release pending',
        'scope': {'subjectCode': 'algebra', 'subjectNameHy': 'Հանրահաշիվ', 'grade': 7,
                  'unitCode': 'ALG7-U01', 'programmeId': ids['programme'], 'unitId': ids['unit'],
                  'curriculumReleaseId': ids['release'], 'printedPages': [10, 37],
                  'officialThemeCoverage': 'Partial Themes 1 and 3; not Geometry or a complete Mathematics course'},
        'counts': {'practice': 52, 'startingCheckCandidates': 28, 'forms': 2, 'questionsPerForm': 14,
                   'exactNumber': 48, 'singleChoice': 32, 'guides': 8,
                   'optionalTeacherTaskDefinitions': 8, 'precreatedTeacherAssignments': 0,
                   'masteryQuestions': 0, 'chapterReviewQuestions': 0,
                   'configuredPolicies': 2, 'unavailableStructuralMasteryPlaceholders': 1},
        'learningContract': {
            'startingCheck': 'One completed 14-question baseline, two per seven core lesson skills; no pass mark',
            'unlocks': 'Eight guides and Practice after baseline completion; not a pass or chapter-mastery award',
            'additionalLesson': 'S06 identity transformations available in guides/Practice, excluded from the starting check',
            'practice': 'Up to eight questions, explicit hints and neutral evidence model; not calibrated Algebra mastery',
            'masteryAndReview': 'Not configured; no inherited Physics 80% or three-attempt policy',
            'teacherActivities': 'Import-ready teacher-task-v1 definitions; teachers create their own authorized tasks',
            'modelProposalSha256': configuration['proposalSha256'],
            'policies': configuration['policies'],
            'academicForeignKey': configuration['academicReference'],
            'structuralMasteryPlaceholder': {
                'ids': configuration['ids']['unconfiguredMastery'],
                'reason': 'Existing curriculum activation requires three mode catalogue rows',
                'blueprintStatusAtPilotActivation': 'pilot',
                'assessmentPolicy': None, 'items': 0, 'forms': 0, 'policyBindings': 0,
                'deliverable': False,
            },
        },
        'content': {
            'practicePacketSha256': PRACTICE_SHA, 'guidesAndTasksPacketSha256': GUIDES_SHA,
            'startingPacketSha256': DIAGNOSTIC_SHA,
            'sourceMapSha256': digest((ROOT / 'docs/content/algebra-7-chapter-01-source-map-20261128.json').read_bytes()),
            'registrationSha256': registration['registrationSha256'],
            'diagnosticComparisonSha256': sources['semantic-comparison-matrix.json'],
            'diagnosticFrozenCorpusSha256': sources['frozen-local-comparison-corpus.json'],
            'items': items,
            'materials': [{'id': row['id'], 'key': row['material_key'], 'version': row['version_no'],
                           'definitionSha256': digest(row['definition'])} for row in tables['unit_material_versions']],
        },
        'protectionAndReview': {
            'startingCandidateDisposition': '28 proposed protected parallels; zero new independent reasoning claims',
            'comparison': {'candidateToExistingPairs': 1904, 'withinStartingBatchPairs': 378,
                           'wholePracticeBatchPairs': 1326, 'includes': 'Guides, hints, worked tasks and source examples'},
            'independentAutomatedCalculationCheck': '28/28 keys agree with root derivation before reading author keys',
            'independentSmeApproved': False, 'protectedCandidatesQualifiedForLiveAllocation': 0,
            'unseenReliabilityOrEquivalenceClaim': False,
            'decisionNeeded': 'Accept this exact provisional low-stakes bank/material/model pilot, with individual manual review waived and independent specialist/exposure validation explicitly deferred; do not assert those reviews passed',
            'existingCourseWaiverInherited': False,
        },
        'productionChangeOrder': [
            {'stage': 1, 'change': 'Install reviewed exact-number forward SQL', 'path': sql_path,
             'sha256': digest((ROOT / sql_path).read_bytes()), 'historicalMigrationsEdited': False},
            {'stage': 2, 'change': 'Compare deployed bundles, deploy every stale affected Edge consumer and read back intended source',
             'entrypointSha256': edge_files, 'runtimeProposalId': runtime['id'], 'deployedReceipt': 'pending'},
            {'stage': 3, 'change': 'Register and release reviewed browser build through required CI and approved merge',
             'browserBuild': BROWSER_BUILD, 'reportingRegistration': 'pending', 'release': 'pending'},
            {'stage': 4, 'change': 'Import exact new curriculum/items/guides; perform fresh actual-row QA and normal service approvals; activate only the accepted Diagnostic/Practice pilot',
             'draftImportSql': sql, 'approvalService': 'approve_item_if_family_qa_current',
             'modelInsertion': 'Approved copy at first insert only after exact owner acceptance; immutable candidate rows are not promoted in place',
             'activationAndAcceptanceReceipt': 'pending'},
        ],
        'preservation': {
            'oldMathematicsFixture': 'Untouched; not renamed, promoted or treated as normative',
            'existingCoursesKeysPoliciesAndHistory': 'No update/delete outside exact new IDs; full row-digest guards on imports',
            'oldAssessmentPolicies': 'Frozen; exact_number admitted only through the explicit v5 contract',
            'realAccountsOrAssignmentsCreated': False,
        },
        'authority': {'preparation': 'Owner: Okay, proceed', 'boundedBankAndMaterialAcceptance': 'pending',
                      'specialistDeferralForThisExactPilot': 'pending', 'specificProductionApproval': 'pending',
                      'mergeApprovalAndCoordination': 'pending', 'ownerUsabilityAcceptance': 'not given'},
        'productionTouched': False, 'productionQa': 'not run (paused by owner)',
    }
    manifest['manifestSha256'] = digest(manifest)
    save(private / 'launch-review-manifest.json', manifest)
    save(private / 'acceptance-receipt-template.json', {
        'schemaVersion': 'haiedu-algebra7-chapter01-acceptance-v1',
        'manifestSha256': manifest['manifestSha256'], 'approved': False,
        'ownerDecision': None, 'recordedAt': None,
        'individualManualReviewWaived': False, 'specialistReviewDeferredForThisPilot': False,
        'materialAndLearningContractAccepted': False, 'specificProductionChangesApproved': False,
        'productionTouched': False,
    })
    return {'manifestSha256': manifest['manifestSha256'], 'items': len(items), 'guides': 8,
            'productionTouched': False, 'approvalRecorded': False}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private_directory', type=Path)
    arguments = parser.parse_args()
    print(json.dumps(prepare(arguments.private_directory.resolve())))
