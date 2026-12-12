#!/usr/bin/env python3
"""Read a local snapshot and report curriculum-change blockers without executing it.

This advisory format is separate from the historical v1 rehearsal helper. It
accepts no database address, credentials, SQL, activation command or approval.
Snapshot provenance/completeness is an observation from a trusted collector,
never something an imported JSON file can prove about a live database.
"""
import argparse
import copy
import json
import os
from pathlib import Path
import re
import sys

from curriculum_transition_readiness import _canonical, _fingerprint, _json, _snapshot, _uuid, COLLECTIONS

VERSION = 'curriculum-change-preflight-v2'
MAX_INPUT_BYTES = 32 * 1024 * 1024
ACTIVATION_CHECKS = frozenset(('unitsPresent', 'outcomesPresent', 'skillsPresent',
    'familiesPresent', 'reconciliationsComplete', 'blueprintsMatchTargetStatus',
    'pilotGatesPassed', 'externalSmeGatePassed'))
CONTENT_CHECKS = frozenset(('fromLiveItemsMatchSnapshots', 'toLiveItemsMatchSnapshots'))
BASELINE_STATES = frozenset(('native', 'registered_legacy', 'mapped', 'not_required',
    'missing', 'context_mismatch', 'unsupported_reverse', 'unbound'))
BASELINE_FAILURES = frozenset(('mapping_missing', 'mapping_revoked', 'mapping_ambiguous',
    'version_not_accepted', 'qualification_stale', 'definition_invalid',
    'definition_fingerprint_stale', 'source_evidence_stale', 'mapping_context_mismatch',
    'source_baseline_invalid', 'reverse_mapping_unsupported', 'unbound_provenance'))
POPULATION_SOURCES = frozenset(('active_enrollment', 'from_history', 'to_history',
    'mapping', 'hold', 'unbound_work', 'other_work'))
CONTEXT_FIELDS = frozenset(('studentId', 'schoolId', 'enrollmentId', 'unitId',
    'populationSources', 'enrollmentStatus', 'activeDeliveryContext', 'baseline',
    'acceptedDefinitionAvailable', 'history'))
BASELINE_FIELDS = frozenset(('status', 'sourceSessionId', 'sourceReleaseId',
    'sourceEnrollmentId', 'mappingId', 'versionId', 'failure'))
WORK_FIELDS = frozenset(('kind', 'id', 'studentId', 'schoolId', 'enrollmentId',
    'unitId', 'curriculumReleaseId', 'state', 'scopeStatus', 'holdCount', 'sha256'))
POPULATION_FIELDS = ('studentId', 'schoolId', 'enrollmentId', 'unitId',
    'populationSources', 'enrollmentStatus', 'activeDeliveryContext')


def require(condition, code):
    if not condition:
        raise ValueError(code)


def fields(value, expected, code):
    require(type(value) is dict and set(value) == set(expected), code)


def nullable_uuid(value):
    if value is not None:
        _uuid(value)


def count(value):
    require(type(value) is int and 0 <= value <= 10**12, 'invalid_count')


def digest(value):
    require(type(value) is str and re.fullmatch('[a-f0-9]{64}', value) is not None, 'invalid_hash')


def context_key(row):
    return row['studentId'], row['enrollmentId'] or '', row['unitId']


def normalize(snapshot):
    value = copy.deepcopy(snapshot)
    value['request']['unitIds'].sort()
    value['contexts'].sort(key=context_key)
    for row in value['contexts']:
        row['populationSources'].sort()
    value['work'].sort(key=lambda row: (row['kind'], row['id']))
    value['releaseState']['activeClaims'].sort(key=lambda row: (row['unitId'], row['curriculumReleaseId']))
    return value


def coverage_for(contexts, work):
    """Reconcile exported counts/hashes; this is not proof of server completeness."""
    contexts = sorted(contexts, key=context_key)
    population = [{field: sorted(row[field]) if field == 'populationSources' else row[field]
                   for field in POPULATION_FIELDS} for row in contexts]
    history = [{'studentId': row['studentId'], 'enrollmentId': row['enrollmentId'],
                'unitId': row['unitId'], 'history': row['history']} for row in contexts]
    work_hashes = [{'kind': row['kind'], 'id': row['id'], 'sha256': row['sha256']}
                   for row in sorted(work, key=lambda row: (row['kind'], row['id']))]
    return {
        'activeEnrollmentCount': len({row['enrollmentId'] for row in contexts
            if row['enrollmentStatus'] == 'active' and 'active_enrollment' in row['populationSources']}),
        'historyOnlyContextCount': sum(not row['activeDeliveryContext'] for row in contexts),
        'fromLearnerCount': len({row['studentId'] for row in contexts if 'from_history' in row['populationSources']}),
        'toLearnerCount': len({row['studentId'] for row in contexts if 'to_history' in row['populationSources']}),
        'unboundContextCount': sum(row['enrollmentId'] is None for row in contexts),
        'workCount': len(work),
        'historySha256': _fingerprint({'contexts': history, 'work': work_hashes}),
        'populationSha256': _fingerprint(population),
    }


def validate(snapshot):
    _json(snapshot)
    fields(snapshot, ('schemaVersion', 'request', 'collection', 'before', 'candidate',
        'releaseState', 'contexts', 'work', 'coverage', 'activationChecks', 'contentChecks'), 'invalid_snapshot_fields')
    require(type(snapshot['schemaVersion']) is int and snapshot['schemaVersion'] == 2, 'invalid_schema_version')
    request = snapshot['request']
    fields(request, ('subjectProgramId', 'unitIds', 'fromReleaseId', 'toReleaseId', 'direction', 'targetStatus'), 'invalid_request')
    for key in ('subjectProgramId', 'fromReleaseId', 'toReleaseId'):
        _uuid(request[key])
    require(type(request['unitIds']) is list and bool(request['unitIds']), 'invalid_units')
    for unit in request['unitIds']:
        _uuid(unit)
    require(len(set(request['unitIds'])) == len(request['unitIds']), 'duplicate_unit')
    require(request['direction'] in ('forward', 'rollback'), 'invalid_direction')
    require(request['targetStatus'] in ('pilot', 'production'), 'invalid_target_status')
    collection = snapshot['collection']
    fields(collection, ('source', 'isolation', 'readOnly', 'collectedAt', 'snapshotId', 'complete', 'configurationSha256'), 'invalid_collection')
    digest(collection['configurationSha256'])
    require(collection['source'] == 'owned_local_database', 'invalid_collection_source')
    require(type(collection['isolation']) is str and type(collection['readOnly']) is bool
            and type(collection['complete']) is bool, 'invalid_collection_mode')
    require(collection['isolation'] in ('read uncommitted', 'read committed', 'repeatable read', 'serializable'), 'invalid_isolation')
    require(type(collection['collectedAt']) is str and re.fullmatch(r'[0-9TZ:+. -]{10,64}', collection['collectedAt']) is not None,
            'invalid_collection_time')
    require(type(collection['snapshotId']) is str and re.fullmatch(r'[0-9:-]{1,128}', collection['snapshotId']) is not None,
            'invalid_snapshot_id')
    for key in ('before', 'candidate'):
        _snapshot(snapshot[key])
    state = snapshot['releaseState']
    fields(state, ('from', 'to', 'activeClaims'), 'invalid_release_state')
    for side in ('from', 'to'):
        header = state[side]
        fields(header, ('id', 'subjectProgramId', 'releaseNumber', 'predecessorReleaseId', 'status', 'activated'), 'invalid_release_header')
        _uuid(header['id']); _uuid(header['subjectProgramId']); nullable_uuid(header['predecessorReleaseId'])
        require(type(header['releaseNumber']) is int and header['releaseNumber'] > 0, 'invalid_release_number')
        require(header['status'] in ('draft', 'pilot', 'production', 'retired') and type(header['activated']) is bool,
                'invalid_release_status')
    require(type(state['activeClaims']) is list, 'invalid_claims')
    claims = set()
    for claim in state['activeClaims']:
        fields(claim, ('unitId', 'curriculumReleaseId'), 'invalid_claim')
        _uuid(claim['unitId']); _uuid(claim['curriculumReleaseId'])
        require(claim['unitId'] not in claims, 'duplicate_claim'); claims.add(claim['unitId'])
    for key, expected in [('activationChecks', ACTIVATION_CHECKS), ('contentChecks', CONTENT_CHECKS)]:
        fields(snapshot[key], expected, 'invalid_checks')
        require(all(type(value) is bool for value in snapshot[key].values()), 'invalid_check_value')
    require(type(snapshot['contexts']) is list and type(snapshot['work']) is list, 'invalid_inventory')
    require(len(snapshot['contexts']) <= 100000 and len(snapshot['work']) <= 100000, 'inventory_too_large')
    seen, enrollments, work_contexts = set(), {}, {}
    for row in snapshot['contexts']:
        fields(row, CONTEXT_FIELDS, 'invalid_context_fields')
        _uuid(row['studentId']); _uuid(row['unitId'])
        nullable_uuid(row['schoolId']); nullable_uuid(row['enrollmentId'])
        require(row['unitId'] in request['unitIds'], 'context_scope_mismatch')
        key = context_key(row); require(key not in seen, 'duplicate_context'); seen.add(key)
        if row['enrollmentId'] is not None:
            identity = (row['studentId'], row['schoolId'], row['enrollmentStatus'])
            require(enrollments.setdefault(row['enrollmentId'], identity) == identity, 'enrollment_scope_mismatch')
        sources = row['populationSources']
        require(type(sources) is list and bool(sources) and all(type(v) is str and v in POPULATION_SOURCES for v in sources)
                and len(set(sources)) == len(sources), 'invalid_population_sources')
        require(row['enrollmentStatus'] in ('active', 'ended', 'revoked', 'unbound'), 'invalid_enrollment_status')
        require(type(row['activeDeliveryContext']) is bool and type(row['acceptedDefinitionAvailable']) is bool, 'invalid_context_flag')
        require((row['enrollmentId'] is None) == (row['enrollmentStatus'] == 'unbound'), 'invalid_unbound_context')
        require((row['enrollmentId'] is None) == (row['schoolId'] is None), 'invalid_context_school')
        require(not row['activeDeliveryContext'] or (row['enrollmentStatus'] == 'active' and row['enrollmentId'] is not None
                and row['schoolId'] is not None and 'active_enrollment' in sources), 'invalid_active_context')
        baseline = row['baseline']; fields(baseline, BASELINE_FIELDS, 'invalid_baseline_fields')
        require(type(baseline['status']) is str and baseline['status'] in BASELINE_STATES, 'invalid_baseline_status')
        for key in BASELINE_FIELDS - {'status', 'failure'}:
            nullable_uuid(baseline[key])
        require(baseline['failure'] is None or (type(baseline['failure']) is str and baseline['failure'] in BASELINE_FAILURES), 'invalid_baseline_failure')
        if baseline['status'] in ('native', 'registered_legacy', 'mapped'):
            require(baseline['sourceSessionId'] is not None and baseline['sourceReleaseId'] is not None
                    and baseline['failure'] is None, 'invalid_resolved_baseline')
        if baseline['status'] == 'mapped':
            require(baseline['mappingId'] is not None and baseline['versionId'] is not None
                    and baseline['sourceEnrollmentId'] is not None and baseline['sourceEnrollmentId'] == row['enrollmentId']
                    and row['schoolId'] is not None
                    and baseline['sourceReleaseId'] == state['to']['predecessorReleaseId'], 'invalid_resolved_mapping')
        elif baseline['status'] in ('native', 'registered_legacy', 'not_required'):
            require(baseline['mappingId'] is None and baseline['versionId'] is None, 'invalid_baseline_provenance')
        if baseline['status'] == 'native':
            require(baseline['sourceReleaseId'] == request['toReleaseId'], 'invalid_native_baseline')
        if baseline['status'] == 'not_required':
            require(all(baseline[key] is None for key in BASELINE_FIELDS - {'status'}), 'invalid_fresh_baseline')
        history = row['history']; fields(history, ('sessions', 'attempts', 'writtenSubmissions', 'sha256'), 'invalid_history')
        for key in ('sessions', 'attempts', 'writtenSubmissions'):
            count(history[key])
        digest(history['sha256'])
        work_contexts.setdefault((row['studentId'], row['unitId']), []).append(row)
    seen_work = set()
    for row in snapshot['work']:
        fields(row, WORK_FIELDS, 'invalid_work_fields')
        require(row['kind'] in ('session', 'writing'), 'invalid_work_kind')
        for key in ('id', 'studentId'):
            _uuid(row[key])
        for key in ('schoolId', 'enrollmentId', 'unitId', 'curriculumReleaseId'):
            nullable_uuid(row[key])
        key = row['kind'], row['id']; require(key not in seen_work, 'duplicate_work'); seen_work.add(key)
        require(row['unitId'] is None or row['unitId'] in request['unitIds'], 'work_scope_mismatch')
        require(row['state'] in (('active',) if row['kind'] == 'session' else ('draft', 'changes_requested', 'submitted')), 'invalid_work_state')
        require(row['scopeStatus'] in ('exact', 'known_programme_unbound', 'unavailable'), 'invalid_work_scope')
        require(row['scopeStatus'] != 'exact' or all(row[key] is not None for key in
                ('schoolId', 'enrollmentId', 'unitId', 'curriculumReleaseId')), 'invalid_exact_work')
        count(row['holdCount']); digest(row['sha256'])
        candidates = (context for unit in (request['unitIds'] if row['unitId'] is None else [row['unitId']])
                      for context in work_contexts.get((row['studentId'], unit), []))
        require(any((row['enrollmentId'] is None or context['enrollmentId'] == row['enrollmentId']) and
                    (row['schoolId'] is None or context['schoolId'] == row['schoolId']) for context in candidates), 'work_context_missing')
    expected = coverage_for(snapshot['contexts'], snapshot['work'])
    fields(snapshot['coverage'], expected, 'invalid_coverage_fields')
    for key in expected:
        if key.endswith('Sha256'):
            digest(snapshot['coverage'][key])
        else:
            count(snapshot['coverage'][key])
    require(snapshot['coverage'] == expected, 'inventory_coverage_mismatch')


def assess_preflight(snapshot):
    """Return an as-observed, deterministic report; never a permission to execute."""
    validate(snapshot)
    snapshot = normalize(snapshot)
    request, state = snapshot['request'], snapshot['releaseState']
    before, candidate = snapshot['before'], snapshot['candidate']
    source, target = state['from'], state['to']
    activation, learner, reference = [], [], []
    if not snapshot['collection']['readOnly'] or snapshot['collection']['isolation'] != 'repeatable read':
        activation.append('consistent_read_only_snapshot_required')
    if not snapshot['collection']['complete']:
        activation.append('complete_population_inventory_required')
    if request['fromReleaseId'] == request['toReleaseId']:
        activation.append('unchanged_release')
    if (source['id'], target['id']) != (request['fromReleaseId'], request['toReleaseId']) or (
            before['releaseId'], candidate['releaseId']) != (source['id'], target['id']):
        activation.append('release_identity_mismatch')
    if (source['predecessorReleaseId'], target['predecessorReleaseId']) != (
            before['predecessorReleaseId'], candidate['predecessorReleaseId']):
        activation.append('release_metadata_mismatch')
    if any(value != request['subjectProgramId'] for value in (source['subjectProgramId'],
            target['subjectProgramId'], before['subjectProgramId'], candidate['subjectProgramId'])):
        activation.append('subject_program_mismatch')
    if set(before['units']) != set(request['unitIds']) or set(candidate['units']) != set(request['unitIds']):
        activation.append('whole_release_unit_scope_required')
    if request['direction'] == 'forward':
        lineage = target['predecessorReleaseId'] == source['id'] and target['releaseNumber'] > source['releaseNumber']
    else:
        lineage = source['predecessorReleaseId'] == target['id'] and source['releaseNumber'] > target['releaseNumber']
        if not target['activated']:
            activation.append('rollback_target_was_not_activated')
    if not lineage:
        activation.append('release_lineage_mismatch')
    if source['status'] not in ('pilot', 'production') or not source['activated'] or target['status'] not in ('draft', 'retired') or (
            target['status'] == 'draft' and target['activated']):
        activation.append('release_status_mismatch')
    claims = {row['unitId']: row['curriculumReleaseId'] for row in state['activeClaims']}
    if set(claims) != set(request['unitIds']) or any(value != source['id'] for value in claims.values()):
        activation.append('active_delivery_claim_mismatch')
    checks = dict(snapshot['activationChecks'])
    derived = {key + 'Present': bool(candidate[collection]) for key, collection in
               [('units', 'units'), ('outcomes', 'outcomes'), ('skills', 'skills'), ('families', 'families')]}
    derived['pilotGatesPassed'] = all(candidate['pilotGates'].get(gate) == 'passed' for gate in
        ('official_programme_identified', 'normative_sources_registered', 'outcomes_reconciled',
         'skills_mapped', 'assessment_scope_bound', 'content_qa_passed'))
    derived['externalSmeGatePassed'] = candidate['externalSmeApproved']
    if any(checks[key] != passed for key, passed in derived.items()):
        activation.append('activation_evidence_mismatch')
    checks.update(derived)
    for key, passed in sorted(checks.items()):
        if not passed and (key != 'externalSmeGatePassed' or request['targetStatus'] == 'production'):
            activation.append('activation_check_failed:' + key)
    if any(not reason.startswith('activation_check_failed:') for reason in activation):
        learner.append('operation_observation_requires_review')
    diff = {}
    for collection in COLLECTIONS:
        old, new = before[collection], candidate[collection]
        diff[collection] = {'added': sorted(new.keys() - old.keys()), 'removed': sorted(old.keys() - new.keys()),
            'changed': sorted(identity for identity in old.keys() & new.keys() if _canonical(old[identity]) != _canonical(new[identity]))}
    if diff['items']['changed']:
        reference.append('shared_item_revision_requires_preservation_review')
    for key, passed in sorted(snapshot['contentChecks'].items()):
        if not passed:
            reference.append('item_reference_unavailable:' + key)
    context_reports, work_by_student = [], {}
    for work in snapshot['work']:
        work_by_student.setdefault(work['studentId'], []).append(work)
    for row in snapshot['contexts']:
        relevant = [work for work in work_by_student.get(row['studentId'], [])
                    if work['unitId'] is None or work['unitId'] == row['unitId']]
        reasons = []
        resolved = row['baseline']['status'] in ('native', 'registered_legacy', 'mapped', 'not_required')
        if row['activeDeliveryContext'] and not resolved:
            reasons.append('target_prerequisite_unresolved:' + row['baseline']['status'])
        if relevant:
            reasons.append('unfinished_work_requires_disposition')
        if row['enrollmentId'] is None:
            reasons.append('unbound_context_requires_review')
        learner.extend(reasons)
        context_reports.append({**row, 'unfinishedWork': [{'kind': work['kind'], 'id': work['id'],
            'schoolId': work['schoolId'], 'enrollmentId': work['enrollmentId'], 'unitId': work['unitId'],
            'curriculumReleaseId': work['curriculumReleaseId'], 'state': work['state'],
            'holdCount': work['holdCount'], 'scopeStatus': work['scopeStatus']} for work in relevant],
            'blockingReasons': reasons, 'deliveryImpact': ('historical_context_only' if not row['activeDeliveryContext']
                else 'target_prerequisite_observed' if resolved else 'target_prerequisite_blocked')})
    if any(row['scopeStatus'] != 'exact' for row in snapshot['work']):
        learner.append('unbound_work_requires_review')
    learner = sorted(set(learner))
    blockers = sorted(set(activation + learner + reference))
    report = {'schemaVersion': 2, 'version': VERSION, 'request': request,
        'snapshotSha256': _fingerprint(snapshot), 'collection': snapshot['collection'],
        'coverage': snapshot['coverage'], 'diff': diff,
        'activation': {'observedPrerequisitesSatisfied': not activation,
            'checks': checks, 'blockingReasons': activation,
            'learnerBarriersEnforcedByReleaseActivation': False},
        'learnerTransition': {'observedPrerequisitesSatisfied': not learner, 'blockingReasons': learner,
            'contexts': context_reports, 'holdsClearBlockers': False, 'carriesMastery': False,
            'createsStartingResults': False, 'infersReverseCompatibility': False,
            'unfinishedBlockerScope': 'student_programme_unit_across_enrollments'},
        'history': {'currentSha256': snapshot['coverage']['historySha256'],
            'contentChecks': snapshot['contentChecks'], 'referenceBlockingReasons': reference,
            'futurePreservationCertified': False, 'readerWritesLearnerHistory': False,
            'departingUnfinishedWorkWillPause': [{'kind': row['kind'], 'id': row['id']}
                for row in snapshot['work'] if row['curriculumReleaseId'] == source['id']],
            'returningUnfinishedWorkRequiresRevalidation': [{'kind': row['kind'], 'id': row['id']}
                for row in snapshot['work'] if row['curriculumReleaseId'] == target['id']]},
        'blockingReasons': blockers, 'hasKnownBlockers': bool(blockers),
        'executionAllowed': False, 'productionPromotionAllowed': False,
        'executesMigrationWrites': False, 'requiresFreshExecutionTimeRecheck': True,
        'inventoryProvenanceProvenByImportedJson': False,
        'scopeNote': 'As-observed local advisory only. A complete-looking JSON file cannot establish live inventory completeness. '
            'No activation, migration, authorization, commit reservation or future preservation guarantee. '
            'Prerequisite observations do not guarantee normal delivery/media/pool availability.'}
    report['manifestSha256'] = _fingerprint(report)
    return report


def render_markdown(report):
    """Human-readable IDs and fixed status codes only; never copy learner text."""
    request = report['request']
    lines = ['# Local curriculum-change preflight', '',
        f"Operation: {request['direction']} · target {request['targetStatus']}",
        f"From: `{request['fromReleaseId']}` → To: `{request['toReleaseId']}`", '',
        '**Advisory only. Execution is not authorized. Recapture and revalidate before any change.**', '',
        f"Activation prerequisites observed: {'blocked' if report['activation']['blockingReasons'] else 'satisfied'}.",
        f"Learner transition observed: {'blocked' if report['learnerTransition']['blockingReasons'] else 'no known prerequisite blocker'}.",
        'Holds preserve work and clear no blocker. Original starting results and mastery are not transferred.', '',
        '| Learner | School | Enrollment | Unit | Target prerequisite | Unfinished work across learner programme/unit | Impact |',
        '| --- | --- | --- | --- | --- | --- | --- |']
    for row in report['learnerTransition']['contexts']:
        work = ', '.join(f"{item['kind']}:{item['id']} ({item['state']}; source school {item['schoolId'] or 'unbound'}; "
                        f"source enrollment {item['enrollmentId'] or 'unbound'}; holds {item['holdCount']})"
                        for item in row['unfinishedWork']) or 'none'
        cells = [row['studentId'], row['schoolId'] or 'unbound', row['enrollmentId'] or 'unbound',
            row['unitId'], row['baseline']['status'], work, row['deliveryImpact']]
        lines.append('| ' + ' | '.join(cells) + ' |')
    lines += ['', 'Blocking observations:', '']
    lines += ['- `' + reason + '`' for reason in report['blockingReasons']] or ['- No known blocker in this snapshot.']
    lines += ['', f"Departing unfinished records that will pause: {len(report['history']['departingUnfinishedWorkWillPause'])}.",
        f"Returning unfinished records requiring normal revalidation: {len(report['history']['returningUnfinishedWorkRequiresRevalidation'])}.",
        'Stored-history hashes are recorded; future transaction preservation is not certified.', '',
        f"Configuration packages: `{report['collection']['configurationSha256']}`",
        f"Snapshot: `{report['snapshotSha256']}`", f"Manifest: `{report['manifestSha256']}`", '', report['scopeNote'], '']
    return '\n'.join(lines)


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'duplicate_json_key')
        result[key] = value
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--format', choices=('json', 'markdown'), default='json')
    args = parser.parse_args(argv)
    try:
        if args.output is not None:
            require(args.output.resolve() != args.snapshot.resolve(), 'input_output_collision')
        with args.snapshot.open('rb') as source:
            data = source.read(MAX_INPUT_BYTES + 1)
        require(len(data) <= MAX_INPUT_BYTES, 'snapshot_too_large')
        value = json.loads(data.decode('utf-8'), object_pairs_hook=unique_object,
            parse_constant=lambda value: (_ for _ in ()).throw(ValueError('invalid_json')))
        report = assess_preflight(value)
        rendered = render_markdown(report) if args.format == 'markdown' else json.dumps(report, sort_keys=True, ensure_ascii=False, indent=2) + '\n'
        if args.output is None:
            sys.stdout.write(rendered)
        else:
            descriptor = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, 'w', encoding='utf-8') as destination:
                destination.write(rendered)
        return 0
    except (ValueError, UnicodeError, OSError, RecursionError) as error:
        code = str(error) if type(error) is ValueError and re.fullmatch(r'[a-z_]{1,80}', str(error)) else 'snapshot_read_or_output_failed'
        print('Preflight refused: ' + code, file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
