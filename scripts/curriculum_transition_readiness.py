"""Read-only, offline curriculum transition assessment; no SQL, I/O or approval.

Snapshot keys are exactly SNAPSHOT_FIELDS. Collection rows are arbitrary JSON
objects; their identity/scope fields, when present, must agree with the enclosing
snapshot. Item records are exactly {version, snapshotSha256}. pilotGates may omit
known pilot gates (a readiness failure), but may not invent gates/status values.
Learner records are exactly LEARNER_FIELDS; no email, scores or copied history.

Keep each original starting result. An existing completed baseline requires a
future explicit compatibility mapping; this version supports no mapping, retest
or mastery transfer. A positive local assessment is never production approval.
"""
import hashlib
import json
import math
import re
import uuid


PILOT_GATES = (
    'official_programme_identified', 'normative_sources_registered',
    'outcomes_reconciled', 'skills_mapped', 'assessment_scope_bound',
    'content_qa_passed',
)
COLLECTIONS = ('units', 'outcomes', 'skills', 'families', 'items')
SNAPSHOT_FIELDS = frozenset(('schemaVersion', 'releaseId', 'predecessorReleaseId',
    'subjectProgramId', *COLLECTIONS, 'pilotGates', 'externalSmeApproved'))
LEARNER_FIELDS = frozenset(('studentId', 'schoolId', 'completedBaseline', 'openSessionCount'))
TRANSITION_POLICY = 'preserve-original-baseline-explicit-mapping-required'
_IDENTITIES = {
    'units': ('id', 'unitId', 'unit_id'),
    'outcomes': ('id', 'outcomeId', 'learning_outcome_id'),
    'skills': ('id', 'skillId', 'skill_id'),
    'families': ('id', 'familyId', 'item_family_id'),
}


def _require(condition, code):
    if not condition:
        raise ValueError(code)


def _uuid(value):
    _require(type(value) is str, 'invalid_uuid')
    try:
        parsed = uuid.UUID(value)
    except (ValueError, AttributeError):
        raise ValueError('invalid_uuid') from None
    _require(str(parsed) == value, 'invalid_uuid')
    return value


def _json(value, ancestors=None, depth=0):
    _require(depth <= 32, 'invalid_json')
    if value is None or type(value) in (bool, int):
        return
    if type(value) is float:
        _require(math.isfinite(value), 'invalid_json')
        return
    if type(value) is str:
        try:
            value.encode('utf-8')
        except UnicodeError:
            raise ValueError('invalid_json') from None
        return
    _require(type(value) in (dict, list), 'invalid_json')
    ancestors = set() if ancestors is None else ancestors
    _require(id(value) not in ancestors, 'invalid_json')
    ancestors.add(id(value))
    try:
        if type(value) is dict:
            for key, child in value.items():
                _require(type(key) is str, 'invalid_json')
                _json(key, ancestors, depth + 1)
                _json(child, ancestors, depth + 1)
        else:
            for child in value:
                _json(child, ancestors, depth + 1)
    finally:
        ancestors.remove(id(value))


def _canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'),
                      ensure_ascii=False, allow_nan=False).encode('utf-8')


def _fingerprint(value):
    return hashlib.sha256(_canonical(value)).hexdigest()


def _snapshot(value):
    _require(type(value) is dict and set(value) == SNAPSHOT_FIELDS, 'invalid_snapshot_fields')
    _require(type(value['schemaVersion']) is int and value['schemaVersion'] == 1,
             'invalid_schema_version')
    _uuid(value['releaseId'])
    _uuid(value['subjectProgramId'])
    if value['predecessorReleaseId'] is not None:
        _uuid(value['predecessorReleaseId'])
    _require(type(value['externalSmeApproved']) is bool, 'invalid_sme_flag')
    for collection in COLLECTIONS:
        rows = value[collection]
        _require(type(rows) is dict, 'invalid_collection')
        for identity, row in rows.items():
            _uuid(identity)
            _require(type(row) is dict, 'invalid_collection_row')
            if collection == 'items':
                _require(set(row) == {'version', 'snapshotSha256'}, 'invalid_item_fields')
                _require(type(row['version']) is int and row['version'] > 0, 'invalid_item_version')
                _require(type(row['snapshotSha256']) is str
                         and re.fullmatch('[a-f0-9]{64}', row['snapshotSha256']) is not None,
                         'invalid_item_hash')
                continue
            _json(row)
            for field in _IDENTITIES[collection]:
                if field in row:
                    _require(_uuid(row[field]) == identity, 'snapshot_identity_mismatch')
            for field in ('releaseId', 'curriculumReleaseId', 'curriculum_release_id'):
                if field in row:
                    _require(_uuid(row[field]) == value['releaseId'], 'snapshot_scope_mismatch')
            for field in ('subjectProgramId', 'subject_program_id'):
                if field in row:
                    _require(_uuid(row[field]) == value['subjectProgramId'], 'snapshot_scope_mismatch')
            for field in ('unitId', 'unit_id'):
                if field in row:
                    _require(_uuid(row[field]) in value['units'], 'snapshot_scope_mismatch')
    gates = value['pilotGates']
    _require(type(gates) is dict and set(gates) <= set(PILOT_GATES), 'invalid_pilot_gates')
    _require(all(type(status) is str and status in ('pending', 'passed', 'failed')
                 for status in gates.values()), 'invalid_gate_status')


def _learners(values):
    _require(type(values) is list, 'invalid_learners')
    seen = set()
    for learner in values:
        _require(type(learner) is dict and set(learner) == LEARNER_FIELDS, 'invalid_learner_fields')
        identity = _uuid(learner['studentId'])
        _uuid(learner['schoolId'])
        _require(identity not in seen, 'duplicate_learner')
        seen.add(identity)
        _require(type(learner['completedBaseline']) is bool, 'invalid_baseline_flag')
        _require(type(learner['openSessionCount']) is int and learner['openSessionCount'] >= 0,
                 'invalid_open_session_count')
    return sorted(values, key=lambda learner: learner['studentId'])


def assess_transition(before, candidate, learners):
    """Return a deterministic manifest without modifying inputs or carrying evidence.

Malformed contracts raise fixed-code ValueError. Valid but incompatible release
scope, incomplete gates, shared-item revisions, completed baselines and open work
produce explicit blockingReasons. productionPromotionAllowed is always False.
"""
    _snapshot(before)
    _snapshot(candidate)
    learners = _learners(learners)
    diff = {}
    for collection in COLLECTIONS:
        old, new = before[collection], candidate[collection]
        diff[collection] = {
            'added': sorted(new.keys() - old.keys()),
            'removed': sorted(old.keys() - new.keys()),
            'changed': sorted(identity for identity in old.keys() & new.keys()
                              if _canonical(old[identity]) != _canonical(new[identity])),
        }
    incomplete = [gate for gate in PILOT_GATES if candidate['pilotGates'].get(gate) != 'passed']
    baseline_ids = [row['studentId'] for row in learners if row['completedBaseline']]
    open_ids = [row['studentId'] for row in learners if row['openSessionCount']]
    reasons = []
    if candidate['releaseId'] == before['releaseId']:
        reasons.append('unchanged_release')
    if candidate['subjectProgramId'] != before['subjectProgramId']:
        reasons.append('subject_program_mismatch')
    if not before['units'] or set(candidate['units']) != set(before['units']):
        reasons.append('unit_set_mismatch')
    if candidate['predecessorReleaseId'] != before['releaseId']:
        reasons.append('predecessor_mismatch')
    if incomplete:
        reasons.append('pilot_gates_incomplete')
    if diff['items']['changed']:
        reasons.append('shared_item_revision_breaks_rollback')
    if baseline_ids:
        reasons.append('existing_baseline_transition_unmapped')
    if open_ids:
        reasons.append('open_work_disposition_required')
    manifest = {
        'schemaVersion': 1,
        'transitionPolicy': TRANSITION_POLICY,
        'beforeReleaseId': before['releaseId'],
        'candidateReleaseId': candidate['releaseId'],
        'subjectProgramId': candidate['subjectProgramId'],
        'inputFingerprints': {'beforeSha256': _fingerprint(before),
                              'candidateSha256': _fingerprint(candidate),
                              'learnersSha256': _fingerprint(learners)},
        'diff': diff,
        'incompletePilotGates': incomplete,
        'learnerImpact': {'learnerCount': len(learners),
                          'schoolCount': len({row['schoolId'] for row in learners}),
                          'completedBaselineCount': len(baseline_ids),
                          'openSessionCount': sum(row['openSessionCount'] for row in learners),
                          'baselineBlockedStudentIds': baseline_ids,
                          'openWorkStudentIds': open_ids},
        'blockingReasons': reasons,
        'localCutoverReady': not reasons,
        'externalSmeApproved': candidate['externalSmeApproved'],
        'productionPromotionAllowed': False,
        'carriesMastery': False,
        'executesMigrationWrites': False,
    }
    manifest['manifestSha256'] = _fingerprint(manifest)
    return manifest
