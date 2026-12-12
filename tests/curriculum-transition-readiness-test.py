"""Offline transition contracts; no database, services, network or external CI."""
import copy
import hashlib
import json
from pathlib import Path
import sys
import unittest
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from curriculum_transition_readiness import assess_transition, PILOT_GATES, TRANSITION_POLICY


def identity(number):
    return str(uuid.UUID(int=number))


def snapshots():
    before = {'schemaVersion': 1, 'releaseId': identity(1), 'predecessorReleaseId': None,
        'subjectProgramId': identity(3), 'units': {identity(4): {'title': 'Unit'}},
        'outcomes': {identity(5): {'statement': 'Original'}},
        'skills': {identity(6): {'name': 'Skill'}}, 'families': {identity(7): {'label': 'Family'}},
        'items': {identity(8): {'version': 1, 'snapshotSha256': 'a' * 64}},
        'pilotGates': dict.fromkeys(PILOT_GATES, 'passed'), 'externalSmeApproved': False}
    candidate = copy.deepcopy(before)
    candidate.update(releaseId=identity(2), predecessorReleaseId=before['releaseId'])
    candidate['outcomes'][identity(5)]['statement'] = 'Revised'
    candidate['items'] = {identity(9): {'version': 1, 'snapshotSha256': 'b' * 64}}
    return before, candidate


def learner(number=10, school=20, baseline=False, opened=0):
    return {'studentId': identity(number), 'schoolId': identity(school),
            'completedBaseline': baseline, 'openSessionCount': opened}


class TransitionReadiness(unittest.TestCase):
    def test_fresh_learners_are_locally_ready_without_production_approval(self):
        before, candidate = snapshots()
        result = assess_transition(before, candidate, [learner(), learner(11, 21)])
        self.assertTrue(result['localCutoverReady'])
        self.assertFalse(result['productionPromotionAllowed'])
        self.assertEqual(result['transitionPolicy'], TRANSITION_POLICY)
        self.assertFalse(result['carriesMastery'])
        self.assertFalse(result['executesMigrationWrites'])
        self.assertEqual(result['learnerImpact']['schoolCount'], 2)

    def test_diff_reports_added_removed_and_semantically_changed_rows(self):
        before, candidate = snapshots()
        candidate['skills'][identity(6)]['name'] = 'Changed'
        candidate['families'] = {identity(12): {'label': 'New family'}}
        result = assess_transition(before, candidate, [])
        self.assertEqual(result['diff']['outcomes']['changed'], [identity(5)])
        self.assertEqual(result['diff']['skills']['changed'], [identity(6)])
        self.assertEqual(result['diff']['families']['added'], [identity(12)])
        self.assertEqual(result['diff']['families']['removed'], [identity(7)])
        self.assertEqual(result['diff']['items']['removed'], [identity(8)])
        self.assertEqual(result['diff']['items']['added'], [identity(9)])

    def test_completed_baselines_require_explicit_future_mapping(self):
        result = assess_transition(*snapshots(), [learner(baseline=True)])
        self.assertFalse(result['localCutoverReady'])
        self.assertEqual(result['blockingReasons'], ['existing_baseline_transition_unmapped'])
        self.assertEqual(result['learnerImpact']['baselineBlockedStudentIds'], [identity(10)])

    def test_open_work_is_an_independent_block(self):
        result = assess_transition(*snapshots(), [learner(opened=2)])
        self.assertEqual(result['blockingReasons'], ['open_work_disposition_required'])
        self.assertEqual(result['learnerImpact']['openSessionCount'], 2)

    def test_both_learner_blocks_are_retained(self):
        result = assess_transition(*snapshots(), [learner(baseline=True, opened=1)])
        self.assertEqual(result['blockingReasons'],
            ['existing_baseline_transition_unmapped', 'open_work_disposition_required'])

    def test_missing_pending_and_failed_pilot_gates_block(self):
        for status in [None, 'pending', 'failed']:
            with self.subTest(status=status):
                before, candidate = snapshots()
                if status is None:
                    del candidate['pilotGates'][PILOT_GATES[0]]
                else:
                    candidate['pilotGates'][PILOT_GATES[0]] = status
                result = assess_transition(before, candidate, [])
                self.assertEqual(result['blockingReasons'], ['pilot_gates_incomplete'])
                self.assertEqual(result['incompletePilotGates'], [PILOT_GATES[0]])

    def test_scope_mismatches_block_instead_of_migrating(self):
        for field, value, reason in [
            ('releaseId', identity(1), 'unchanged_release'),
            ('subjectProgramId', identity(30), 'subject_program_mismatch'),
            ('units', {identity(31): {}}, 'unit_set_mismatch'),
            ('predecessorReleaseId', identity(32), 'predecessor_mismatch')]:
            with self.subTest(field=field):
                before, candidate = snapshots()
                candidate[field] = value
                self.assertIn(reason, assess_transition(before, candidate, [])['blockingReasons'])

    def test_reused_item_with_changed_hash_or_version_blocks_rollback(self):
        for item in [{'version': 2, 'snapshotSha256': 'a' * 64},
                     {'version': 1, 'snapshotSha256': 'c' * 64}]:
            with self.subTest(item=item):
                before, candidate = snapshots()
                candidate['items'] = {identity(8): item}
                self.assertEqual(assess_transition(before, candidate, [])['blockingReasons'],
                                 ['shared_item_revision_breaks_rollback'])

    def test_exact_reused_item_is_permitted(self):
        before, candidate = snapshots()
        candidate['items'] = copy.deepcopy(before['items'])
        self.assertTrue(assess_transition(before, candidate, [])['localCutoverReady'])

    def test_fingerprint_binds_all_inputs_and_manifest(self):
        before, candidate = snapshots()
        result = assess_transition(before, candidate, [learner()])
        body = {k: v for k, v in result.items() if k != 'manifestSha256'}
        encoded = json.dumps(body, sort_keys=True, separators=(',', ':'),
                             ensure_ascii=False, allow_nan=False).encode()
        self.assertEqual(result['manifestSha256'], hashlib.sha256(encoded).hexdigest())
        for which in ['before', 'candidate', 'learner']:
            old, new = copy.deepcopy(before), copy.deepcopy(candidate)
            people = [learner()]
            if which == 'before': old['outcomes'][identity(5)]['statement'] += '!'
            if which == 'candidate': new['outcomes'][identity(5)]['statement'] += '!'
            if which == 'learner': people[0]['openSessionCount'] = 1
            self.assertNotEqual(assess_transition(old, new, people)['manifestSha256'], result['manifestSha256'])

    def test_order_is_deterministic_and_inputs_are_not_modified(self):
        before, candidate = snapshots()
        people = [learner(), learner(11, 21)]
        original = copy.deepcopy((before, candidate, people))
        first = assess_transition(before, candidate, people)
        second = assess_transition(dict(reversed(list(before.items()))),
                                   dict(reversed(list(candidate.items()))), list(reversed(people)))
        self.assertEqual(first, second)
        self.assertEqual((before, candidate, people), original)

    def test_sme_true_still_does_not_authorize_production(self):
        before, candidate = snapshots()
        candidate['externalSmeApproved'] = True
        self.assertFalse(assess_transition(before, candidate, [])['productionPromotionAllowed'])

    def test_unknown_fields_and_copied_learner_history_are_rejected(self):
        for field in ['email', 'score', 'history', 'mappingApproved']:
            before, candidate = snapshots()
            person = learner()
            person[field] = 'private'
            with self.assertRaisesRegex(ValueError, '^invalid_learner_fields$'):
                assess_transition(before, candidate, [person])
        before, candidate = snapshots()
        candidate['extra'] = None
        with self.assertRaisesRegex(ValueError, '^invalid_snapshot_fields$'):
            assess_transition(before, candidate, [])

    def test_duplicate_learner_ids_across_schools_are_rejected(self):
        with self.assertRaisesRegex(ValueError, '^duplicate_learner$'):
            assess_transition(*snapshots(), [learner(), learner(school=21)])

    def test_malformed_types_hashes_uuids_and_statuses_are_rejected(self):
        mutations = [lambda c: c.update(schemaVersion=True),
            lambda c: c.update(releaseId='not-a-uuid'),
            lambda c: c.update(externalSmeApproved=1),
            lambda c: c['items'][identity(9)].update(version=True),
            lambda c: c['items'][identity(9)].update(version=0),
            lambda c: c['items'][identity(9)].update(snapshotSha256='wrong'),
            lambda c: c['items'][identity(9)].update(extra='unknown'),
            lambda c: c['pilotGates'].update(unknown='passed'),
            lambda c: c['pilotGates'].update(content_qa_passed=True),
            lambda c: c['outcomes'].update({identity(5): []})]
        for mutate in mutations:
            before, candidate = snapshots()
            mutate(candidate)
            with self.subTest(candidate=candidate), self.assertRaises(ValueError):
                assess_transition(before, candidate, [])
        for field, value in [('completedBaseline', 1), ('openSessionCount', True),
                             ('openSessionCount', -1), ('schoolId', 'invalid')]:
            person = learner(); person[field] = value
            with self.assertRaises(ValueError):
                assess_transition(*snapshots(), [person])

    def test_cross_snapshot_row_scope_and_identity_are_rejected(self):
        for row in [{'id': identity(99)}, {'curriculum_release_id': identity(1)},
                    {'subjectProgramId': identity(99)}, {'unit_id': identity(99)}]:
            before, candidate = snapshots()
            candidate['outcomes'][identity(5)] = row
            with self.assertRaises(ValueError):
                assess_transition(before, candidate, [])

    def test_non_json_cycles_and_nonfinite_values_are_rejected(self):
        for bad in [float('nan'), float('inf'), {'set'}, b'bytes', {1: 'key'}]:
            before, candidate = snapshots(); candidate['outcomes'][identity(5)] = {'value': bad}
            with self.assertRaisesRegex(ValueError, '^invalid_json$'):
                assess_transition(before, candidate, [])
        before, candidate = snapshots()
        row = {}; row['cycle'] = row; candidate['outcomes'][identity(5)] = row
        with self.assertRaisesRegex(ValueError, '^invalid_json$'):
            assess_transition(before, candidate, [])

    def test_empty_unit_sets_fail_closed(self):
        before, candidate = snapshots(); before['units'] = {}; candidate['units'] = {}
        self.assertIn('unit_set_mismatch', assess_transition(before, candidate, [])['blockingReasons'])


if __name__ == '__main__':
    unittest.main()
