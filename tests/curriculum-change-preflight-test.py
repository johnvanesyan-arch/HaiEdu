"""Offline preflight regression contracts; no DB, services, network or CI.

Fixtures are explicitly synthetic metadata. These tests never confer content,
SME, migration or production authorization and do not rewrite prior evidence.
"""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / 'scripts/curriculum_change_preflight.py'
sys.path.insert(0, str(MODULE_PATH.parent))
spec = importlib.util.spec_from_file_location('curriculum_change_preflight', MODULE_PATH)
preflight = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preflight)


def identity(number):
    return str(uuid.UUID(int=number))


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'),
                      ensure_ascii=False, allow_nan=False).encode('utf-8')


def digest(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def fixture():
    """One programme/unit, two fictional releases and one untouched learner."""
    programme, old, target, unit = map(identity, (1, 2, 3, 4))
    before = {'schemaVersion': 1, 'releaseId': old, 'predecessorReleaseId': None,
        'subjectProgramId': programme,
        'units': {unit: {'snapshotSha256': '1' * 64}},
        'outcomes': {identity(5): {'snapshotSha256': '2' * 64}},
        'skills': {identity(6): {'snapshotSha256': '3' * 64}},
        'families': {identity(7): {'snapshotSha256': '4' * 64}},
        'items': {identity(8): {'version': 1, 'snapshotSha256': '5' * 64}},
        'pilotGates': {gate: 'passed' for gate in (
            'official_programme_identified', 'normative_sources_registered',
            'outcomes_reconciled', 'skills_mapped', 'assessment_scope_bound',
            'content_qa_passed')}, 'externalSmeApproved': False}
    candidate = copy.deepcopy(before)
    candidate.update(releaseId=target, predecessorReleaseId=old)
    candidate['items'] = {identity(9): {'version': 1, 'snapshotSha256': '6' * 64}}
    context = {'studentId': identity(10), 'schoolId': identity(11),
        'enrollmentId': identity(12), 'unitId': unit,
        'populationSources': ['active_enrollment'], 'enrollmentStatus': 'active',
        'activeDeliveryContext': True,
        'baseline': {'status': 'not_required', 'sourceSessionId': None,
            'sourceReleaseId': None, 'sourceEnrollmentId': None, 'mappingId': None,
            'versionId': None, 'failure': None},
        'acceptedDefinitionAvailable': False,
        'history': {'sessions': 0, 'attempts': 0, 'writtenSubmissions': 0,
                    'sha256': digest([])}}
    return {'schemaVersion': 2,
        'request': {'subjectProgramId': programme, 'unitIds': [unit],
            'fromReleaseId': old, 'toReleaseId': target,
            'direction': 'forward', 'targetStatus': 'pilot'},
        'collection': {'source': 'owned_local_database', 'isolation': 'repeatable read',
            'readOnly': True, 'collectedAt': '2026-12-07T12:00:00+00:00',
            'snapshotId': '1:2:', 'complete': True, 'configurationSha256': 'b' * 64},
        'before': before, 'candidate': candidate,
        'releaseState': {
            'from': {'id': old, 'subjectProgramId': programme, 'releaseNumber': 1,
                'predecessorReleaseId': None, 'status': 'pilot', 'activated': True},
            'to': {'id': target, 'subjectProgramId': programme, 'releaseNumber': 2,
                'predecessorReleaseId': old, 'status': 'draft', 'activated': False},
            'activeClaims': [{'unitId': unit, 'curriculumReleaseId': old}]},
        'contexts': [context], 'work': [],
        'coverage': {'activeEnrollmentCount': 1, 'historyOnlyContextCount': 0,
            'fromLearnerCount': 0, 'toLearnerCount': 0, 'unboundContextCount': 0,
            'workCount': 0, 'historySha256': '0' * 64, 'populationSha256': '0' * 64},
        'activationChecks': {'unitsPresent': True, 'outcomesPresent': True,
            'skillsPresent': True, 'familiesPresent': True, 'reconciliationsComplete': True,
            'blueprintsMatchTargetStatus': True, 'pilotGatesPassed': True,
            'externalSmeGatePassed': False},
        'contentChecks': {'fromLiveItemsMatchSnapshots': True,
                          'toLiveItemsMatchSnapshots': True}}


def bind_coverage(snapshot):
    """Independent collector contract: counts and canonical metadata coverage."""
    contexts = sorted(snapshot['contexts'], key=lambda c: (
        c['studentId'], c['enrollmentId'] or '', c['unitId']))
    work = sorted(snapshot['work'], key=lambda w: (w['kind'], w['id']))
    snapshot['coverage'] = {
        'activeEnrollmentCount': len({c['enrollmentId'] for c in contexts
            if c['enrollmentId'] is not None and c['enrollmentStatus'] == 'active'
            and 'active_enrollment' in c['populationSources']}),
        'historyOnlyContextCount': sum(not c['activeDeliveryContext'] for c in contexts),
        'fromLearnerCount': len({c['studentId'] for c in contexts if 'from_history' in c['populationSources']}),
        'toLearnerCount': len({c['studentId'] for c in contexts if 'to_history' in c['populationSources']}),
        'unboundContextCount': sum(c['enrollmentId'] is None for c in contexts),
        'workCount': len(work),
        'historySha256': digest({'contexts': [{k: c[k] for k in
            ('studentId', 'enrollmentId', 'unitId', 'history')} for c in contexts],
            'work': [{k: w[k] for k in ('kind', 'id', 'sha256')} for w in work]}),
        'populationSha256': digest([{k: sorted(c[k]) if k == 'populationSources' else c[k] for k in (
            'studentId', 'schoolId', 'enrollmentId', 'unitId', 'populationSources',
            'enrollmentStatus', 'activeDeliveryContext')} for c in contexts]),
    }
    return snapshot


def sample():
    return bind_coverage(fixture())


def pending(snapshot, kind='writing', state='draft', hold_count=0, **changes):
    c = snapshot['contexts'][0]
    row = {'kind': kind, 'id': identity(30), 'studentId': c['studentId'],
        'schoolId': c['schoolId'], 'enrollmentId': c['enrollmentId'], 'unitId': c['unitId'],
        'curriculumReleaseId': snapshot['request']['fromReleaseId'],
        'state': state, 'scopeStatus': 'exact', 'holdCount': hold_count, 'sha256': '8' * 64}
    row.update(changes)
    snapshot['work'].append(row)
    bind_coverage(snapshot)
    return row


def baseline(snapshot, status, failure=None):
    c = snapshot['contexts'][0]
    c['baseline'] = {'status': status,
        'sourceSessionId': identity(40) if status in ('native', 'mapped', 'registered_legacy') else None,
        'sourceReleaseId': snapshot['request']['toReleaseId'] if status == 'native'
            else snapshot['request']['fromReleaseId'] if status in ('mapped', 'registered_legacy') else None,
        'sourceEnrollmentId': c['enrollmentId'] if status in ('native', 'mapped', 'registered_legacy') else None,
        'mappingId': identity(41) if status == 'mapped' else None,
        'versionId': identity(42) if status == 'mapped' else None, 'failure': failure}
    bind_coverage(snapshot)
    return c


class PreflightValidation(unittest.TestCase):
    def assert_invalid(self, snapshot):
        with self.assertRaises(ValueError) as caught:
            preflight.assess_preflight(snapshot)
        self.assertRegex(str(caught.exception), r'^[a-z][a-z0-9_]*$')
        self.assertNotIn('private-canary', str(caught.exception))

    def test_exact_top_level_and_nested_fields_reject_private_data(self):
        paths = [(), ('request',), ('collection',), ('releaseState', 'from'),
            ('contexts', 0), ('contexts', 0, 'baseline'), ('contexts', 0, 'history'),
            ('coverage',), ('activationChecks',), ('contentChecks',)]
        for path in paths:
            for key in ('email', 'score', 'draftText', 'answers', 'mappingApproved'):
                with self.subTest(path=path, key=key):
                    value = sample(); target = value
                    for part in path:
                        target = target[part]
                    target[key] = 'private-canary'
                    self.assert_invalid(value)
        value = sample(); row = pending(value); row['draftText'] = 'private-canary'
        self.assert_invalid(value)

    def test_required_top_level_contract_fields_cannot_be_omitted(self):
        for key in sample():
            with self.subTest(key=key):
                value = sample(); del value[key]
                self.assert_invalid(value)

    def test_uuid_boolean_integer_and_enum_contracts_are_strict(self):
        mutations = [
            lambda v: v.update(schemaVersion=True),
            lambda v: v.update(schemaVersion=1),
            lambda v: v['request'].update(subjectProgramId='private-canary'),
            lambda v: v['request'].update(direction='automatic'),
            lambda v: v['request'].update(targetStatus='approved'),
            lambda v: v['collection'].update(readOnly=1),
            lambda v: v['collection'].update(complete='true'),
            lambda v: v['collection'].update(configurationSha256='wrong'),
            lambda v: v['contexts'][0].update(activeDeliveryContext=1),
            lambda v: v['contexts'][0].update(acceptedDefinitionAvailable=1),
            lambda v: v['contexts'][0]['history'].update(sessions=True),
            lambda v: v['contexts'][0]['history'].update(attempts=-1),
            lambda v: v['contexts'][0]['history'].update(sha256='wrong'),
            lambda v: v['contexts'][0]['baseline'].update(status='approved'),
            lambda v: v['contexts'][0]['baseline'].update(failure='private-canary'),
            lambda v: v['activationChecks'].update(unitsPresent='yes'),
            lambda v: v['contentChecks'].update(toLiveItemsMatchSnapshots=1),
            lambda v: v['candidate'].update(externalSmeApproved=1),
        ]
        for mutate in mutations:
            value = sample(); mutate(value)
            with self.subTest(snapshot=value):
                self.assert_invalid(value)

    def test_duplicate_contexts_are_rejected(self):
        value = sample(); value['contexts'].append(copy.deepcopy(value['contexts'][0])); bind_coverage(value)
        self.assert_invalid(value)

    def test_duplicate_requested_units_and_work_ids_are_rejected(self):
        value = sample(); value['request']['unitIds'] *= 2
        self.assert_invalid(value)
        value = sample(); row = pending(value); value['work'].append(copy.deepcopy(row)); bind_coverage(value)
        self.assert_invalid(value)

    def test_foreign_work_context_is_not_attached_to_another_learner(self):
        for field in ('studentId', 'schoolId', 'enrollmentId', 'unitId'):
            value = sample(); pending(value, **{field: identity(999)}); bind_coverage(value)
            with self.subTest(field=field):
                self.assert_invalid(value)

    def test_historical_context_school_and_enrollment_must_remain_coherent(self):
        cases = [
            {'schoolId': None, 'enrollmentStatus': 'ended',
             'activeDeliveryContext': False, 'populationSources': ['from_history']},
            {'enrollmentId': None, 'enrollmentStatus': 'unbound',
             'activeDeliveryContext': False, 'populationSources': ['unbound_work']},
        ]
        for changes in cases:
            value = sample(); value['contexts'][0].update(changes); bind_coverage(value)
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, '^invalid_context_school$'):
                preflight.assess_preflight(value)

    def test_inventory_count_or_hash_tampering_is_rejected(self):
        for key in sample()['coverage']:
            value = sample()
            value['coverage'][key] = 'f' * 64 if key.endswith('Sha256') else value['coverage'][key] + 1
            with self.subTest(key=key):
                self.assert_invalid(value)

    def test_non_json_values_cycles_and_nonfinite_numbers_are_rejected(self):
        for bad in (float('nan'), float('inf'), {'set'}, b'private-canary', {1: 'private-canary'}):
            value = sample(); value['collection']['snapshotId'] = bad
            with self.subTest(value=repr(bad)):
                self.assert_invalid(value)
        value = sample(); value['collection']['snapshotId'] = value
        self.assert_invalid(value)

    def test_nested_enum_containers_raise_only_fixed_contract_errors(self):
        for field in ('status', 'failure'):
            for malformed in ([], {}):
                value = sample(); value['contexts'][0]['baseline'][field] = malformed
                with self.subTest(field=field, malformed=malformed):
                    self.assert_invalid(value)


class PreflightMeaning(unittest.TestCase):
    def test_clean_pilot_observation_is_separate_from_any_execution_permission(self):
        report = preflight.assess_preflight(sample())
        self.assertTrue(report['activation']['observedPrerequisitesSatisfied'])
        self.assertTrue(report['learnerTransition']['observedPrerequisitesSatisfied'])
        self.assertFalse(report['hasKnownBlockers'])
        self.assertFalse(report['executionAllowed'])
        self.assertFalse(report['productionPromotionAllowed'])
        self.assertFalse(report['executesMigrationWrites'])
        self.assertTrue(report['requiresFreshExecutionTimeRecheck'])
        self.assertFalse(report['inventoryProvenanceProvenByImportedJson'])
        self.assertFalse(report['activation']['learnerBarriersEnforcedByReleaseActivation'])
        self.assertFalse(report['history']['futurePreservationCertified'])
        self.assertFalse(report['history']['readerWritesLearnerHistory'])

    def test_accepted_definition_is_not_a_learner_grant(self):
        value = sample(); row = baseline(value, 'missing', 'mapping_missing')
        row['acceptedDefinitionAvailable'] = True
        report = preflight.assess_preflight(value)
        self.assertTrue(report['activation']['observedPrerequisitesSatisfied'])
        self.assertFalse(report['learnerTransition']['observedPrerequisitesSatisfied'])
        self.assertIn('target_prerequisite_unresolved:missing', report['blockingReasons'])
        self.assertTrue(report['learnerTransition']['contexts'][0]['acceptedDefinitionAvailable'])
        self.assertEqual(report['learnerTransition']['contexts'][0]['baseline']['status'], 'missing')
        self.assertFalse(report['executionAllowed'])

    def test_native_registered_legacy_mapping_and_no_requirement_remain_distinct(self):
        for status in ('native', 'registered_legacy', 'mapped', 'not_required'):
            value = sample(); baseline(value, status)
            report = preflight.assess_preflight(value)
            with self.subTest(status=status):
                self.assertTrue(report['learnerTransition']['observedPrerequisitesSatisfied'])
                self.assertEqual(report['learnerTransition']['contexts'][0]['baseline']['status'], status)
                self.assertEqual(report['learnerTransition']['contexts'][0]['deliveryImpact'], 'target_prerequisite_observed')
                self.assertFalse(report['learnerTransition']['carriesMastery'])
                self.assertFalse(report['learnerTransition']['createsStartingResults'])

    def test_missing_revoked_drifted_and_unsupported_prerequisites_block(self):
        cases = [('missing', 'mapping_missing'), ('missing', 'mapping_revoked'),
            ('missing', 'qualification_stale'), ('context_mismatch', 'mapping_context_mismatch'),
            ('unsupported_reverse', 'reverse_mapping_unsupported'), ('unbound', 'unbound_provenance')]
        for status, failure in cases:
            value = sample(); baseline(value, status, failure)
            report = preflight.assess_preflight(value)
            with self.subTest(status=status, failure=failure):
                self.assertFalse(report['learnerTransition']['observedPrerequisitesSatisfied'])
                self.assertIn('target_prerequisite_unresolved:' + status, report['blockingReasons'])
                self.assertEqual(report['learnerTransition']['contexts'][0]['baseline']['failure'], failure)

    def test_every_unfinished_state_blocks_and_observational_holds_do_not_clear_it(self):
        for kind, state in [('session', 'active'), ('writing', 'draft'),
                            ('writing', 'changes_requested'), ('writing', 'submitted')]:
            reports = []
            for holds in (0, 1, 7):
                value = sample(); pending(value, kind, state, holds)
                report = preflight.assess_preflight(value); reports.append(report)
                with self.subTest(kind=kind, state=state, holds=holds):
                    self.assertTrue(report['activation']['observedPrerequisitesSatisfied'])
                    self.assertFalse(report['learnerTransition']['observedPrerequisitesSatisfied'])
                    self.assertIn('unfinished_work_requires_disposition', report['blockingReasons'])
                    self.assertFalse(report['learnerTransition']['holdsClearBlockers'])
                    self.assertEqual(report['learnerTransition']['contexts'][0]['unfinishedWork'][0]['holdCount'], holds)
            self.assertEqual(reports[0]['blockingReasons'], reports[-1]['blockingReasons'])

    def test_unbound_work_and_historical_contexts_are_not_silently_lost(self):
        value = sample(); c = value['contexts'][0]
        c.update(enrollmentId=None, schoolId=None, enrollmentStatus='unbound',
                 activeDeliveryContext=False, populationSources=['unbound_work', 'from_history'])
        c['baseline'].update(status='unbound', failure='unbound_provenance')
        pending(value, 'session', 'active', scopeStatus='known_programme_unbound')
        report = preflight.assess_preflight(value)
        self.assertEqual(report['coverage']['unboundContextCount'], 1)
        self.assertEqual(report['learnerTransition']['contexts'][0]['deliveryImpact'], 'historical_context_only')
        self.assertIn('unbound_context_requires_review', report['blockingReasons'])
        self.assertIn('unbound_work_requires_review', report['blockingReasons'])
        self.assertEqual(len(report['learnerTransition']['contexts'][0]['unfinishedWork']), 1)

    def test_same_learner_multiple_contexts_is_valid_but_enrollment_identity_cannot_change(self):
        value = sample(); second = copy.deepcopy(value['contexts'][0])
        second.update(enrollmentId=identity(13), schoolId=identity(14))
        value['contexts'].append(second); bind_coverage(value)
        report = preflight.assess_preflight(value)
        self.assertEqual(len(report['learnerTransition']['contexts']), 2)
        self.assertEqual(report['coverage']['activeEnrollmentCount'], 2)
        value['contexts'][1]['enrollmentId'] = value['contexts'][0]['enrollmentId']; bind_coverage(value)
        value['contexts'][1]['studentId'] = identity(99); bind_coverage(value)
        with self.assertRaisesRegex(ValueError, '^enrollment_scope_mismatch$'):
            preflight.assess_preflight(value)

    def test_from_and_to_populations_and_unfinished_work_survive_rollback_report(self):
        value = rollback_sample()
        c = value['contexts'][0]
        c['populationSources'] = ['active_enrollment', 'from_history']
        c['history'].update(sessions=2, attempts=3, sha256='9' * 64)
        other = copy.deepcopy(c)
        other.update(studentId=identity(15), enrollmentId=identity(16),
            populationSources=['active_enrollment', 'to_history'])
        other['history'] = {'sessions': 1, 'attempts': 2, 'writtenSubmissions': 1, 'sha256': 'a' * 64}
        value['contexts'].append(other)
        departing = pending(value, 'session', 'active')
        returning = pending(value, 'writing', 'changes_requested',
            id=identity(31), studentId=other['studentId'], enrollmentId=other['enrollmentId'],
            curriculumReleaseId=value['request']['toReleaseId'])
        report = preflight.assess_preflight(value)
        self.assertEqual(report['coverage']['fromLearnerCount'], 1)
        self.assertEqual(report['coverage']['toLearnerCount'], 1)
        self.assertEqual(len(report['learnerTransition']['contexts']), 2)
        self.assertEqual(report['history']['departingUnfinishedWorkWillPause'], [{'kind': 'session', 'id': departing['id']}])
        self.assertEqual(report['history']['returningUnfinishedWorkRequiresRevalidation'], [{'kind': 'writing', 'id': returning['id']}])
        self.assertFalse(report['learnerTransition']['infersReverseCompatibility'])
        self.assertEqual(report['history']['currentSha256'], value['coverage']['historySha256'])

    def test_forward_and_reverse_lineage_are_different_predicates(self):
        self.assertTrue(preflight.assess_preflight(rollback_sample())['activation']['observedPrerequisitesSatisfied'])
        value = sample(); value['request']['direction'] = 'rollback'
        report = preflight.assess_preflight(value)
        self.assertIn('release_lineage_mismatch', report['blockingReasons'])
        self.assertIn('rollback_target_was_not_activated', report['blockingReasons'])
        value = rollback_sample(); value['request']['direction'] = 'forward'
        self.assertIn('release_lineage_mismatch', preflight.assess_preflight(value)['blockingReasons'])

    def test_pilot_and_production_sme_gates_are_not_conflated(self):
        value = sample(); value['request']['targetStatus'] = 'production'
        report = preflight.assess_preflight(value)
        self.assertIn('activation_check_failed:externalSmeGatePassed', report['blockingReasons'])
        value['activationChecks']['externalSmeGatePassed'] = True
        value['candidate']['externalSmeApproved'] = True
        report = preflight.assess_preflight(value)
        self.assertTrue(report['activation']['observedPrerequisitesSatisfied'])
        self.assertFalse(report['productionPromotionAllowed'])
        self.assertFalse(report['executionAllowed'])

    def test_each_activation_gate_status_and_active_claim_is_checked(self):
        for gate in sample()['activationChecks']:
            if gate == 'externalSmeGatePassed':
                continue
            value = sample(); value['activationChecks'][gate] = False
            collection = {'unitsPresent': 'units', 'outcomesPresent': 'outcomes',
                          'skillsPresent': 'skills', 'familiesPresent': 'families'}.get(gate)
            if collection:
                value['candidate'][collection] = {}
            if gate == 'pilotGatesPassed':
                value['candidate']['pilotGates']['content_qa_passed'] = 'pending'
            with self.subTest(gate=gate):
                self.assertIn('activation_check_failed:' + gate, preflight.assess_preflight(value)['blockingReasons'])
        for mutate, reason in [
            (lambda v: v['releaseState']['from'].update(status='retired'), 'release_status_mismatch'),
            (lambda v: v['releaseState']['to'].update(status='production'), 'release_status_mismatch'),
            (lambda v: v['releaseState'].update(activeClaims=[]), 'active_delivery_claim_mismatch'),
            (lambda v: v['releaseState']['activeClaims'][0].update(curriculumReleaseId=identity(99)), 'active_delivery_claim_mismatch'),
            (lambda v: v['collection'].update(complete=False), 'complete_population_inventory_required'),
            (lambda v: v['collection'].update(readOnly=False), 'consistent_read_only_snapshot_required'),
            (lambda v: v['collection'].update(isolation='read committed'), 'consistent_read_only_snapshot_required')]:
            value = sample(); mutate(value)
            with self.subTest(reason=reason):
                self.assertIn(reason, preflight.assess_preflight(value)['blockingReasons'])

    def test_shared_item_revision_and_current_snapshot_drift_need_preservation_review(self):
        value = sample(); value['candidate']['items'] = copy.deepcopy(value['before']['items'])
        self.assertFalse(preflight.assess_preflight(value)['hasKnownBlockers'])
        value['candidate']['items'][identity(8)]['version'] += 1
        report = preflight.assess_preflight(value)
        self.assertIn('shared_item_revision_requires_preservation_review', report['blockingReasons'])
        self.assertEqual(report['diff']['items']['changed'], [identity(8)])
        for side in ('fromLiveItemsMatchSnapshots', 'toLiveItemsMatchSnapshots'):
            value = sample(); value['contentChecks'][side] = False
            self.assertIn('item_reference_unavailable:' + side, preflight.assess_preflight(value)['blockingReasons'])

    def test_canonical_report_is_order_independent_and_does_not_mutate_input(self):
        value = sample(); c = value['contexts'][0]
        c['populationSources'] += ['from_history', 'mapping']
        second = copy.deepcopy(c); second.update(studentId=identity(15), enrollmentId=identity(16))
        value['contexts'].append(second); pending(value, 'session', 'active')
        pending(value, id=identity(31)); bind_coverage(value)
        original = copy.deepcopy(value); first = preflight.assess_preflight(value)
        reordered = copy.deepcopy(value)
        reordered['contexts'].reverse(); reordered['work'].reverse()
        for c in reordered['contexts']:
            c['populationSources'].reverse()
        reordered = dict(reversed(list(reordered.items())))
        self.assertEqual(first, preflight.assess_preflight(reordered))
        self.assertEqual(value, original)
        self.assertEqual(first['manifestSha256'], digest({k: v for k, v in first.items() if k != 'manifestSha256'}))

    def test_fingerprints_bind_release_scope_population_history_and_work(self):
        value = sample(); pending(value); old = preflight.assess_preflight(value)
        mutations = [lambda v: v['candidate']['outcomes'][identity(5)].update(snapshotSha256='f' * 64),
            lambda v: v['contexts'][0]['history'].update(sha256='f' * 64),
            lambda v: v['contexts'][0].update(studentId=identity(50)),
            lambda v: v['work'][0].update(sha256='f' * 64)]
        for mutate in mutations:
            changed = copy.deepcopy(value); mutate(changed)
            if changed['contexts'][0]['studentId'] != value['contexts'][0]['studentId']:
                changed['work'][0]['studentId'] = changed['contexts'][0]['studentId']
            bind_coverage(changed)
            report = preflight.assess_preflight(changed)
            self.assertNotEqual(report['snapshotSha256'], old['snapshotSha256'])
            self.assertNotEqual(report['manifestSha256'], old['manifestSha256'])

    def test_markdown_names_the_boundary_and_saved_work_without_private_payloads(self):
        value = sample(); pending(value, state='submitted', hold_count=2)
        report = preflight.assess_preflight(value)
        rendered = preflight.render_markdown(report)
        self.assertIn('Execution is not authorized', rendered)
        self.assertIn('Holds preserve work and clear no blocker', rendered)
        self.assertIn('(submitted;', rendered)
        self.assertIn('holds 2)', rendered)
        self.assertIn(report['snapshotSha256'], rendered)
        self.assertIn(report['manifestSha256'], rendered)
        self.assertNotIn('private-canary', rendered)


def rollback_sample():
    value = sample()
    value['before'], value['candidate'] = value['candidate'], value['before']
    value['request'].update(direction='rollback', fromReleaseId=identity(3), toReleaseId=identity(2))
    value['releaseState']['from'], value['releaseState']['to'] = value['releaseState']['to'], value['releaseState']['from']
    value['releaseState']['from'].update(status='pilot', activated=True)
    value['releaseState']['to'].update(status='retired', activated=True)
    value['releaseState']['activeClaims'][0]['curriculumReleaseId'] = identity(3)
    return bind_coverage(value)


class PreflightCoherence(unittest.TestCase):
    def test_configuration_only_change_is_bound_without_claiming_semantic_quality(self):
        value = sample(); before = preflight.assess_preflight(value)
        value['collection']['configurationSha256'] = 'c' * 64
        after = preflight.assess_preflight(value)
        self.assertNotEqual(before['snapshotSha256'], after['snapshotSha256'])
        self.assertNotEqual(before['manifestSha256'], after['manifestSha256'])
        self.assertEqual(before['diff'], after['diff'])
        self.assertEqual(before['blockingReasons'], after['blockingReasons'])
        self.assertIn('c' * 64, preflight.render_markdown(after))
        self.assertFalse(after['executionAllowed'])
        self.assertFalse(after['productionPromotionAllowed'])
        self.assertFalse(after['history']['futurePreservationCertified'])

    def test_ended_third_release_work_blocks_without_inventing_from_or_to_population(self):
        value = sample(); context = value['contexts'][0]
        context.update(enrollmentStatus='ended', activeDeliveryContext=False,
                       populationSources=['other_work'])
        work = pending(value, curriculumReleaseId=identity(70))
        report = preflight.assess_preflight(value)
        self.assertEqual(report['coverage']['activeEnrollmentCount'], 0)
        self.assertEqual(report['coverage']['fromLearnerCount'], 0)
        self.assertEqual(report['coverage']['toLearnerCount'], 0)
        self.assertEqual(report['coverage']['historyOnlyContextCount'], 1)
        self.assertEqual(report['coverage']['workCount'], 1)
        self.assertFalse(report['learnerTransition']['observedPrerequisitesSatisfied'])
        self.assertIn('unfinished_work_requires_disposition', report['blockingReasons'])
        recorded = report['learnerTransition']['contexts'][0]
        self.assertEqual(recorded['populationSources'], ['other_work'])
        self.assertEqual(recorded['deliveryImpact'], 'historical_context_only')
        self.assertEqual(recorded['unfinishedWork'][0]['id'], work['id'])
        self.assertEqual(recorded['unfinishedWork'][0]['curriculumReleaseId'], identity(70))

    def test_release_scope_requires_same_programme_and_entire_requested_unit_set(self):
        cases = [
            (lambda v: v['candidate'].update(subjectProgramId=identity(99)), 'subject_program_mismatch'),
            (lambda v: v['candidate']['units'].update({identity(71): {'snapshotSha256': 'a' * 64}}),
             'whole_release_unit_scope_required'),
            (lambda v: v['request'].update(toReleaseId=v['request']['fromReleaseId']), 'unchanged_release'),
        ]
        for mutate, expected in cases:
            value = sample(); mutate(value)
            with self.subTest(reason=expected):
                report = preflight.assess_preflight(value)
                self.assertFalse(report['activation']['observedPrerequisitesSatisfied'])
                self.assertIn(expected, report['blockingReasons'])

    def test_incomplete_or_inconsistent_collection_cannot_claim_a_clear_learner_transition(self):
        for changes in ({'complete': False}, {'readOnly': False}, {'isolation': 'read committed'}):
            value = sample(); value['collection'].update(changes)
            with self.subTest(changes=changes):
                report = preflight.assess_preflight(value)
                self.assertFalse(report['activation']['observedPrerequisitesSatisfied'])
                self.assertFalse(report['learnerTransition']['observedPrerequisitesSatisfied'])
                self.assertFalse(report['executionAllowed'])

    def test_foreign_release_work_is_preserved_as_a_blocker_not_discarded(self):
        value = sample(); row = pending(value, curriculumReleaseId=identity(70))
        report = preflight.assess_preflight(value)
        self.assertIn('unfinished_work_requires_disposition', report['blockingReasons'])
        self.assertEqual(report['learnerTransition']['contexts'][0]['unfinishedWork'][0]['curriculumReleaseId'], identity(70))
        self.assertEqual(report['history']['departingUnfinishedWorkWillPause'], [])
        self.assertEqual(report['history']['returningUnfinishedWorkRequiresRevalidation'], [])

    def test_exact_work_requires_exact_saved_context_identifiers(self):
        for field in ('schoolId', 'enrollmentId', 'unitId', 'curriculumReleaseId'):
            value = sample(); pending(value, **{field: None})
            with self.subTest(field=field), self.assertRaises(ValueError):
                preflight.assess_preflight(value)

    def test_native_and_mapping_claims_cannot_contradict_their_release_or_context(self):
        value = sample(); baseline(value, 'native')['baseline']['sourceReleaseId'] = identity(99)
        with self.assertRaises(ValueError):
            preflight.assess_preflight(value)
        value = sample(); baseline(value, 'mapped')['baseline']['sourceEnrollmentId'] = identity(99)
        with self.assertRaises(ValueError):
            preflight.assess_preflight(value)

    def test_same_target_release_registered_legacy_preserves_its_actual_binding_provenance(self):
        value = sample(); context = baseline(value, 'registered_legacy')
        context['baseline'].update(sourceReleaseId=value['request']['toReleaseId'], sourceEnrollmentId=None)
        report = preflight.assess_preflight(value)
        recorded = report['learnerTransition']['contexts'][0]['baseline']
        self.assertTrue(report['learnerTransition']['observedPrerequisitesSatisfied'])
        self.assertEqual(recorded['status'], 'registered_legacy')
        self.assertEqual(recorded['sourceReleaseId'], value['request']['toReleaseId'])
        self.assertEqual(recorded['sourceSessionId'], context['baseline']['sourceSessionId'])
        self.assertIsNone(recorded['sourceEnrollmentId'])
        self.assertIsNone(recorded['mappingId'])
        self.assertIsNone(recorded['versionId'])
        self.assertFalse(report['learnerTransition']['infersReverseCompatibility'])

    def test_changed_snapshot_lineage_or_derived_gate_cannot_claim_consistent_activation(self):
        value = sample(); value['candidate']['predecessorReleaseId'] = identity(99)
        report = preflight.assess_preflight(value)
        self.assertFalse(report['activation']['observedPrerequisitesSatisfied'])
        self.assertTrue(report['hasKnownBlockers'])
        value = sample(); value['candidate']['units'] = {}
        report = preflight.assess_preflight(value)
        self.assertFalse(report['activation']['observedPrerequisitesSatisfied'])
        self.assertIn('activation_evidence_mismatch', report['blockingReasons'])

    def test_forward_compatibility_is_not_automatically_a_reverse_mapping(self):
        value = rollback_sample(); c = baseline(value, 'mapped')
        c['baseline']['sourceReleaseId'] = value['request']['fromReleaseId']
        with self.assertRaises(ValueError):
            preflight.assess_preflight(value)
        # Existing R0→R1 mapping may still be valid when R2→R1 is considered.
        value['candidate']['predecessorReleaseId'] = identity(70)
        value['releaseState']['to']['predecessorReleaseId'] = identity(70)
        c['baseline']['sourceReleaseId'] = identity(70)
        report = preflight.assess_preflight(value)
        self.assertTrue(report['learnerTransition']['observedPrerequisitesSatisfied'])
        self.assertFalse(report['learnerTransition']['infersReverseCompatibility'])


class PreflightCLI(unittest.TestCase):
    def run_cli(self, *args):
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            code = preflight.main(list(map(str, args)))
        return code, stdout.getvalue(), stderr.getvalue()

    def test_stdout_json_matches_the_pure_report_and_preserves_input(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'snapshot.json'; path.write_bytes(canonical(sample()))
            original = path.read_bytes()
            code, stdout, stderr = self.run_cli('--snapshot', path)
            self.assertEqual(code, 0); self.assertEqual(stderr, '')
            self.assertEqual(json.loads(stdout), preflight.assess_preflight(sample()))
            self.assertEqual(path.read_bytes(), original)

    def test_cli_entrypoint_and_markdown_output_are_reproducible(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'snapshot.json'; path.write_bytes(canonical(sample()))
            output = Path(directory) / 'report.md'
            result = subprocess.run([sys.executable, str(MODULE_PATH), '--snapshot', str(path),
                '--format', 'markdown', '--output', str(output)], capture_output=True, text=True, check=False)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, '')
            self.assertEqual(output.read_text(), preflight.render_markdown(preflight.assess_preflight(sample())))
            self.assertEqual(output.stat().st_mode & 0o777, 0o600)

    def test_duplicate_json_keys_at_top_level_and_nested_objects_are_fixed_errors(self):
        for raw in ('{"schemaVersion":2,"schemaVersion":2}',
            '{"contexts":[{"studentId":"private-canary","studentId":"private-canary"}]}'):
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / 'snapshot.json'; path.write_text(raw)
                code, stdout, stderr = self.run_cli('--snapshot', path)
                self.assertEqual(code, 2); self.assertEqual(stdout, '')
                self.assertEqual(stderr, 'Preflight refused: duplicate_json_key\n')
                self.assertNotIn('private-canary', stderr)

    def test_nonfinite_json_and_overflow_numbers_never_emit_a_report(self):
        for raw in ('NaN', 'Infinity', '-Infinity', '1e9999'):
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / 'snapshot.json'; path.write_text(raw)
                code, stdout, stderr = self.run_cli('--snapshot', path)
                self.assertEqual(code, 2); self.assertEqual(stdout, '')
                self.assertEqual(stderr, 'Preflight refused: invalid_json\n')

    def test_oversized_input_is_refused_before_json_parsing(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'snapshot.json'
            path.write_bytes(b' ' * (preflight.MAX_INPUT_BYTES + 1))
            code, stdout, stderr = self.run_cli('--snapshot', path)
            self.assertEqual(code, 2); self.assertEqual(stdout, '')
            self.assertEqual(stderr, 'Preflight refused: snapshot_too_large\n')

    def test_invalid_utf8_and_json_have_no_traceback_or_private_echo(self):
        for raw in (b'\xffprivate-canary', b'{private-canary', b''):
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / 'snapshot.json'; path.write_bytes(raw)
                code, stdout, stderr = self.run_cli('--snapshot', path)
                self.assertEqual(code, 2); self.assertEqual(stdout, '')
                self.assertRegex(stderr, r'^Preflight refused: [a-z_]+\n$')
                self.assertNotIn('private-canary', stderr); self.assertNotIn('Traceback', stderr)

    def test_same_input_output_path_or_symlink_alias_is_refused_without_touching_input(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'snapshot.json'; original = canonical(sample()); path.write_bytes(original)
            alias = Path(directory) / 'alias.json'; alias.symlink_to(path)
            for output in (path, alias):
                code, stdout, stderr = self.run_cli('--snapshot', path, '--output', output)
                self.assertEqual(code, 2); self.assertEqual(stdout, '')
                self.assertEqual(stderr, 'Preflight refused: input_output_collision\n')
                self.assertEqual(path.read_bytes(), original)

    def test_exclusive_creation_refuses_existing_hardlink_and_broken_symlink_outputs(self):
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory); path = directory / 'snapshot.json'
            original = canonical(sample()); path.write_bytes(original)
            existing = directory / 'existing.json'; existing.write_text('private-canary')
            hardlink = directory / 'hardlink.json'; hardlink.hardlink_to(path)
            broken = directory / 'broken.json'; absent = directory / 'absent.json'; broken.symlink_to(absent)
            for output in (existing, hardlink, broken):
                code, stdout, stderr = self.run_cli('--snapshot', path, '--output', output)
                self.assertEqual(code, 2); self.assertEqual(stdout, '')
                self.assertEqual(stderr, 'Preflight refused: snapshot_read_or_output_failed\n')
                self.assertEqual(path.read_bytes(), original)
                self.assertEqual(existing.read_text(), 'private-canary')
                self.assertFalse(absent.exists())


if __name__ == '__main__':
    unittest.main()
