"""Bounded shape/normalization measurements for an owned capacity fixture.

This helper never calls the transition service, acquires its table/advisory
closure, accepts learner grants, or changes application data. Its fictional
UUIDs qualify only parser/byte limits. The caller owns the actual connection.
"""
from __future__ import annotations

import json
import statistics
import time
from uuid import UUID

import psycopg

MAX_BYTES = 1024 * 1024


def _uuid(value):
    return str(UUID(int=value))


def _payload(grants=0, units=1):
    unit_ids = [_uuid(4)] if units == 1 else [_uuid(100000 + n) for n in range(units)]
    return {
        'subjectProgramId': _uuid(1), 'fromReleaseId': _uuid(2), 'toReleaseId': _uuid(3),
        'unitIds': unit_ids, 'direction': 'forward', 'targetStatus': 'pilot',
        'plannedGrants': [
            {'studentId': _uuid(10000 + n), 'enrollmentId': _uuid(20000 + n),
             'unitId': unit_ids[0], 'versionId': _uuid(6), 'fingerprint': 'b' * 64,
             'sourceSessionId': _uuid(30000 + n)} for n in range(grants)
        ],
        'requestId': _uuid(5), 'reason': 'R', 'expectedStateSha256': 'a' * 64,
    }


def _encoded(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(',', ':'))


def _edge_bytes(payload):
    return len(_encoded({'action': 'commit', 'payload': payload}).encode('utf-8'))


def _sql_bytes(connection, payload):
    with connection.transaction():
        connection.execute("SELECT set_config('statement_timeout','5000',true)")
        return connection.execute('SELECT octet_length(%s::jsonb::text)', [_encoded(payload)]).fetchone()[0]


def _maximum(fits):
    low, high = 0, 10000
    while low < high:
        middle = (low + high + 1) // 2
        if fits(middle):
            low = middle
        else:
            high = middle - 1
    return low


def _normalization(connection, payload, repeats, timeout_ms):
    samples = []
    # MATERIALIZED avoids evaluating the pure normalizer twice for two counts.
    query = '''WITH normalized AS MATERIALIZED (
        SELECT private.curriculum_transition_normalize('commit',%s::jsonb) AS value)
        SELECT jsonb_array_length(value->'plannedGrants'),
            jsonb_array_length(value->'unitIds') FROM normalized'''
    for _ in range(repeats):
        started = time.perf_counter()
        try:
            with connection.transaction():
                connection.execute("SELECT set_config('statement_timeout',%s,true)", [str(timeout_ms)])
                counts = connection.execute(query, [_encoded(payload)]).fetchone()
            samples.append({'outcome': 'normalized', 'milliseconds': round((time.perf_counter() - started) * 1000, 3),
                            'grantCount': counts[0], 'unitCount': counts[1]})
        except psycopg.Error as error:
            message = error.diag.message_primary
            outcome = ('invalid' if error.sqlstate == 'P0001' and message == 'curriculum_transition_invalid'
                       else 'statement_timeout' if error.sqlstate == '57014' else 'database_error')
            samples.append({'outcome': outcome, 'sqlstate': error.sqlstate,
                            'milliseconds': round((time.perf_counter() - started) * 1000, 3)})
    successful = [sample['milliseconds'] for sample in samples if sample['outcome'] == 'normalized']
    result = {'samples': samples, 'successfulSamples': len(successful),
              'normalizedCountsMatchInput': all(sample.get('grantCount') == len(payload['plannedGrants'])
                  and sample.get('unitCount') == len(payload['unitIds'])
                  for sample in samples if sample['outcome'] == 'normalized')}
    if successful:
        result.update(minMilliseconds=min(successful), medianMilliseconds=statistics.median(successful),
                      maxMilliseconds=max(successful))
    return result


def measure_payload(connection, *, repeats=3, timeout_ms=5000):
    """Measure actual PostgreSQL jsonb spelling and pure-normalizer latency.

    Samples are client-wall query/transaction latency, including JSON encoding/transfer,
    planning and normalization; they are not isolated CPU or table-lock hold
    time. Each sample uses a transaction/savepoint with bounded server timeout.
    Failed samples roll back before the next measurement.
    """
    if type(repeats) is not int or not 1 <= repeats <= 5 or type(timeout_ms) is not int or not 500 <= timeout_ms <= 15000:
        raise ValueError('bounded_payload_measurement_required')
    sql_max = _maximum(lambda n: _sql_bytes(connection, _payload(n)) <= MAX_BYTES)
    edge_max = _maximum(lambda n: _edge_bytes(_payload(n)) <= MAX_BYTES)
    sql_at = _sql_bytes(connection, _payload(sql_max))
    sql_next = _sql_bytes(connection, _payload(sql_max + 1))
    if not sql_at <= MAX_BYTES < sql_next:
        raise RuntimeError('payload_boundary_not_observed')
    cases = []
    for count in sorted(set((0, 100, 1000, sql_max, sql_max + 1))):
        payload = _payload(count)
        cases.append({'grantCount': count, 'unitCount': 1, 'compactHttpEnvelopeBytes': _edge_bytes(payload),
                      'postgresJsonbPayloadBytes': _sql_bytes(connection, payload),
                      'expectedShapeOutcome': 'normalized' if count <= sql_max else 'invalid',
                      **_normalization(connection, payload, repeats if count <= sql_max else 1, timeout_ms)})
    unit_cases = []
    for count in (10000, 10001):
        payload = _payload(0, count)
        unit_cases.append({'grantCount': 0, 'unitCount': count, 'compactHttpEnvelopeBytes': _edge_bytes(payload),
                           'postgresJsonbPayloadBytes': _sql_bytes(connection, payload),
                           'expectedShapeOutcome': 'normalized' if count == 10000 else 'invalid',
                           **_normalization(connection, payload, 1, timeout_ms)})
    all_cases = cases + unit_cases
    return {
        'allExpectedShapeOutcomesObserved': all(case['normalizedCountsMatchInput']
            and all(sample['outcome'] == case['expectedShapeOutcome'] for sample in case['samples'])
            for case in all_cases),
        'scope': 'Pure normalizer and actual PostgreSQL JSONB byte limits; one-unit pilot/one-character ASCII reason grant boundary. No accepted mappings, actual learners, whole-release membership, locks or runnable transition are established.',
        'clock': 'client perf_counter wall latency including bounded transaction, JSON encoding/transfer, query planning and pure normalization',
        'applicationDataWrites': False, 'serviceTransitionCalled': False, 'transitionClosureAcquired': False,
        'normalizationBeforeServiceClosure': True, 'perSampleStatementTimeoutMilliseconds': timeout_ms,
        'sampleCountPerValidGrantShape': repeats,
        'quantiles': 'min/median/max only; no p95 or population guarantee from these small samples',
        'maxBytes': MAX_BYTES, 'arrayGrantCountCeiling': 10000,
        'oneUnitShortReasonBoundary': {
            'compactHttpEnvelopeMaximumGrants': edge_max,
            'postgresJsonbPayloadMaximumGrants': sql_max,
            'postgresJsonbBytesAtMaximum': sql_at, 'postgresJsonbBytesAtNextGrant': sql_next,
            'scopeWarning': 'Not a fixed learner capacity: more units, longer reasons, encoding and envelope/SQL/UI copy limits alter the usable plan size.'},
        'grantCases': cases, 'unitShapeCases': unit_cases,
        'advisoryLockCapacityTested': False,
    }
