"""A uniquely named, never-activated synthetic target for an owned local stack.

This supplements the unchanged R2 successor helper. It never activates a
release, copies learner results, accepts a hosted target, or bypasses guards.
"""
from datetime import datetime, timezone
import hashlib
import json
import uuid

import staging_curriculum_revision as revision


class _PreservingPresentationConnection:
    """Delegate seeding SQL except its one unrelated presentation-setting write."""

    _SKIP = "UPDATE private.assessment_presentation_configuration SET enabled=true WHERE config_key='mcq_option_order'"

    def __init__(self, connection):
        self._connection = connection
        self.skipped = 0

    def execute(self, query, params=None, *args, **kwargs):
        revision._require(isinstance(query, str), 'fresh_target_seed_sql_form_changed')
        if query == self._SKIP and params is None and not args and not kwargs:
            revision._require(self.skipped == 0, 'fresh_target_presentation_write_repeated')
            self.skipped += 1
            return None
        revision._require('assessment_presentation_configuration' not in query.casefold(),
                          'fresh_target_unexpected_presentation_sql')
        return self._connection.execute(query, params, *args, **kwargs)


def create_fresh_target(database, old_context, number=3):
    """Prepare draft R<number> from active R1 without colliding with existing R2."""
    revision._require(isinstance(number, int) and not isinstance(number, bool) and number > 1,
                      'fresh_target_release_number_invalid')
    now = datetime.now(timezone.utc)
    release_id, document_id, reconciliation_id = [str(uuid.uuid4()) for _ in range(3)]
    label = 'fresh_r' + str(number) + '_' + uuid.uuid4().hex
    version_label = 'synthetic-' + label
    with database.connect() as connection, connection.transaction():
        previous = revision._one(connection, 'curriculum_releases', id=old_context['release'])
        revision._require(previous['status'] in ('pilot', 'production')
                          and previous['release_number'] == 1,
                          'fresh_target_first_active_release_required')
        revision._require(not revision._rows(connection, 'curriculum_releases',
                          subject_program_id=previous['subject_program_id'], release_number=number),
                          'fresh_target_release_number_in_use')
        presentation = connection.execute('''SELECT to_jsonb(config) FROM
          private.assessment_presentation_configuration config WHERE config_key='mcq_option_order' ''').fetchone()
        # Absence is also an existing setting: do not invent a row merely to
        # prepare an independent release. The equality check below covers both
        # an existing row and None.
        original_link = revision._one(connection, 'curriculum_release_reconciliations',
                                     curriculum_release_id=previous['id'], unit_id=old_context['unit'])
        original_run = revision._one(connection, 'curriculum_reconciliation_runs',
                                    id=original_link['reconciliation_id'])
        original_doc = revision._one(connection, 'curriculum_source_documents',
                                    id=original_run['programme_document_id'])
        original_items = {item_id: revision._one(connection, 'items', id=item_id)
                          for item_id in old_context['itemIds']}
        document = {**original_doc, 'id': document_id, 'source_key': label + '_programme',
                    'version_label': version_label, 'supersedes_document_id': original_doc['id'],
                    'title_hy': 'Synthetic fresh programme R' + str(number),
                    'official_url': 'https://example.invalid/' + label,
                    'notes': 'Synthetic local fresh target only; no real official-source or SME claim.',
                    'created_at': now, 'updated_at': now}
        revision.insert_fixture_row(connection, 'curriculum_source_documents', **document)
        evidence = {'synthetic': True, 'purpose': 'owned local fresh first-activation qualification',
                    'predecessorReleaseId': str(previous['id']), 'programmeDocumentId': document_id,
                    'fixtureLabel': label,
                    'change': 'fresh synthetic outcome, skill label and new selected-response items'}
        reconciliation = {**original_run, 'id': reconciliation_id, 'reconciliation_key': label,
                          'programme_document_id': document_id, 'source_snapshot': evidence,
                          'notes': 'Fictional source reconciliation; independent review remains deferred.',
                          'status': 'complete', 'completed_at': now, 'reviewed_by': None, 'created_at': now}
        revision.insert_fixture_row(connection, 'curriculum_reconciliation_runs', **reconciliation)
        target = {**previous, 'id': release_id, 'release_key': label, 'release_number': number,
                  'version_label': version_label, 'status': 'draft',
                  'reconciliation_id': reconciliation_id, 'predecessor_release_id': previous['id'],
                  'source_snapshot': evidence,
                  'content_fingerprint': hashlib.sha256(json.dumps(evidence, sort_keys=True).encode()).hexdigest(),
                  'activated_at': None, 'activated_by': None,
                  'notes': 'Synthetic fresh draft; no learner activation or human review.',
                  'created_at': now, 'updated_at': now}
        revision.insert_fixture_row(connection, 'curriculum_releases', **target)
        for table in ('curriculum_release_units', 'curriculum_release_reconciliations',
                      'curriculum_release_outcomes', 'curriculum_release_skills',
                      'curriculum_release_item_families'):
            for original in revision._rows(connection, table, curriculum_release_id=previous['id']):
                row = {**original, 'curriculum_release_id': release_id}
                if table == 'curriculum_release_reconciliations':
                    row.update(reconciliation_id=reconciliation_id, created_at=now)
                elif table == 'curriculum_release_outcomes':
                    row.update(source_document_id=document_id,
                               statement_hy_snapshot='Synthetic fresh R' + str(number)
                               + ' outcome; historical R1 retained.',
                               source_locator_snapshot='fixture:' + label,
                               mapping_notes_snapshot='Synthetic fresh mapping ' + label)
                elif table == 'curriculum_release_skills':
                    row.update(name_hy_snapshot='Synthetic fresh R' + str(number) + ' skill',
                               rationale_snapshot='Synthetic fresh target; R1 snapshot unchanged.')
                revision.insert_fixture_row(connection, table, **row)
        context = {**old_context, 'label': label, 'release': release_id,
                   'curriculumReleaseId': release_id, 'predecessorRelease': str(previous['id']),
                   'sourceDocument': document_id, 'reconciliation': reconciliation_id}
        ids = {'release': release_id, 'unit': old_context['unit'], 'skill': old_context['skill'],
               'family': old_context['family']}
        seed_connection = _PreservingPresentationConnection(connection)
        revision.seed_assessments(seed_connection, context, ids,
                                  lambda table, **row: revision.insert_fixture_row(connection, table, **row), now)
        revision._require(seed_connection.skipped == 1, 'fresh_target_presentation_skip_not_exact')
        revision._require(connection.execute('''SELECT to_jsonb(config) FROM
          private.assessment_presentation_configuration config WHERE config_key='mcq_option_order' ''').fetchone()
                          == presentation, 'fresh_target_changed_presentation_config')
        unit = revision._one(connection, 'curriculum_release_units', curriculum_release_id=release_id,
                             unit_id=old_context['unit'])
        # The unique label creates fresh assessment/runtime identities, while
        # the new release still uses the original governed unit snapshot.
        connection.execute('UPDATE learning_model_runtime_bindings SET unit_code=%s WHERE curriculum_release_id=%s',
                           [unit['unit_code_snapshot'], release_id])
        connection.execute('''UPDATE assessment_pools SET unit_code=%s WHERE id IN
          (SELECT assessment_pool_id FROM assessment_blueprints WHERE curriculum_release_id=%s)''',
                           [unit['unit_code_snapshot'], release_id])
        for gate in (*revision.PILOT_GATES, 'external_sme_approved'):
            revision.insert_fixture_row(connection, 'curriculum_release_gate_checks',
                curriculum_release_id=release_id, gate_code=gate,
                status='pending' if gate == 'external_sme_approved' else 'passed',
                evidence=evidence, notes='Synthetic fixture gate only; no real curriculum/SME approval.',
                checked_at=now if gate != 'external_sme_approved' else None)
        context['blueprints'] = {row['purpose']: str(row['id']) for row in
                                revision._rows(connection, 'assessment_blueprints',
                                               curriculum_release_id=release_id)}
        context['itemIds'] = list(context['assessmentItems'])
        revision._require(set(context['itemIds']).isdisjoint(old_context['itemIds']),
                          'fresh_target_reused_old_item')
        saved_target = revision._one(connection, 'curriculum_releases', id=release_id)
        revision._require(saved_target['status'] == 'draft' and saved_target['activated_at'] is None
                          and saved_target['activated_by'] is None,
                          'fresh_target_must_remain_unactivated')
        revision._require(revision._one(connection, 'curriculum_releases', id=previous['id']) == previous,
                          'fresh_target_changed_original_release')
        revision._require(revision._one(connection, 'curriculum_source_documents', id=original_doc['id'])
                          == original_doc, 'fresh_target_changed_original_source')
        revision._require(all(revision._one(connection, 'items', id=item_id) == original
                              for item_id, original in original_items.items()),
                          'fresh_target_changed_original_item')
        connection.execute("NOTIFY pgrst,'reload schema'")
    return context
