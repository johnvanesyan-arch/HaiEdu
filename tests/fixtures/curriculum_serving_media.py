"""Compositional negative media-delivery proof in a separate owned provider.

No provider or request is created at import time. The caller supplies its frozen
bundle/plan and existing local helpers. Real pilot metadata and a normal native
Diagnostic launch establish a valid saved context; this does not upload, play,
download, answer, or qualify an audio/task-set journey.
"""

import hashlib
import json
from pathlib import Path
from pglast import parse_sql
from pglast.ast import CreateStmt


def _catalogue(database, helpers):
    with database.connect() as connection, connection.transaction():
        return helpers.core.comparison.baseline.digest(
            helpers.core.capture(connection)
        )


def qualify_media_fallback(plan, bundle, private, run, source, helpers):
    """Return sanitized functional evidence; own and clean one small provider.

    helpers exposes core, require, g, a, compat, reversal, protected and scenario
    from the serving runner. Invoke after its main provider closes, while the
    frozen bundle still exists. No existing target, DSN or credential is used.
    """
    core, require = helpers.core, helpers.require
    scenario = helpers.scenario
    root = Path(core.ROOT)
    diagnostics = Path(private) / 'media-fallback'
    diagnostics.mkdir(parents=True, exist_ok=False)
    candidate = (root / core.TRANSITION_SQL).read_bytes()
    added_relations = [
        node.stmt.relation.schemaname + '.' + node.stmt.relation.relname
        for node in parse_sql(candidate.decode())
        if isinstance(node.stmt, CreateStmt)
    ]
    proof = {
        'schemaVersion': 1,
        'passed': False,
        'separateOwnedProvider': True,
        'candidateSha256': hashlib.sha256(candidate).hexdigest(),
        'fixture': 'Existing intact staging pilot audio/task-set metadata',
        'controlledProgrammeGateOnly': True,
        'actualCurriculumTransitionExecuted': False,
        'mediaUploadPlaybackOrDownloadExecuted': False,
        'mediaJourneyQualified': False,
        'functionalNegativeOnly': True,
        'performanceSample': False,
    }
    stack = None
    try:
        with core.owned_database(plan, diagnostics, staging_gateway=True) as database:
            stack = database.stack
            proof['ownedResourceIdentity'] = {
                'fixtureRun': stack['diagnostics'].run_id,
                'network': stack['network'],
            }
            database.apply(plan)
            with database.connect() as connection, connection.transaction():
                for path in core.preflight.CANDIDATES:
                    connection.execute((root / path).read_text())
                connection.execute("NOTIFY pgrst,'reload schema'")
            fixture = core.seed_roles(
                database, assessment_files=True, mastery=True, pilot=True
            )
            contexts = core.seed_revision_contexts(database, fixture)
            first, control = contexts['contexts'][0], contexts['control']
            student = next(
                actor for actor in fixture['accounts']
                if actor['id'] == control['studentId']
            )
            relations = helpers.g.relation_names()
            with database.connect() as connection, connection.transaction():
                original_tables = {
                    name: helpers.g.table_catalogue(connection, name)
                    for name in relations
                }
                connection.execute(candidate.decode())
                connection.execute((root / core.ERASURE_SQL).read_text())
                connection.execute("NOTIFY pgrst,'reload schema'")
            guard_names = set(helpers.g.TRIGGERS) | {
                'zzzzzy_ct_learner_cleanup', 'zzzzzy_ct_learner_final_before',
                # This provider installs the whole candidate fresh, rather
                # than upgrading the prior transition installation.
                'curriculum_releases_01_transition',
            }
            with database.connect() as connection, connection.transaction():
                added_fk_guards = 0
                for name in relations:
                    current = helpers.g.table_catalogue(connection, name)
                    guards = [
                        item for item in current['triggers']
                        if item['name'] in helpers.g.TRIGGERS
                    ]
                    require(
                        len(guards) == 3 and all(
                            item['enabled'] == 'A'
                            and item['type'] == helpers.g.TRIGGERS[item['name']]
                            for item in guards
                        ), 'media_fixture_mandatory_guard_gap'
                    )
                    # Fresh installation adds incoming FK enforcement for the
                    # candidate's new private tables (notably participants ->
                    # profiles). Keep every original internal/business trigger;
                    # exclude only new internal FK triggers owned by those exact
                    # source-declared tables, alongside the declared new guards.
                    old_names = {item['name'] for item in original_tables[name]['triggers']}
                    new_fk_names = {
                        row[0] for row in connection.execute(
                            '''SELECT t.tgname FROM pg_trigger t
                              JOIN pg_constraint x ON x.oid=t.tgconstraint
                              WHERE t.tgrelid=%s::regclass AND t.tgisinternal
                                AND x.contype='f' AND x.conrelid=ANY(
                                  SELECT value::regclass FROM unnest(%s::text[]) value)''',
                            [name, added_relations],
                        ) if row[0] not in old_names
                    }
                    added_fk_guards += len(new_fk_names)
                    unchanged = {
                        **current,
                        'triggers': [
                            item for item in current['triggers']
                            if item['name'] not in guard_names | new_fk_names
                        ],
                    }
                    require(
                        unchanged == original_tables[name],
                        'media_fixture_changed_existing_table_or_business_guard:' + name,
                    )
            proof['original105TablesAndBusinessGuardsUnchanged'] = True
            proof['newCandidateIncomingForeignKeyTriggers'] = added_fk_guards
            proof['mandatoryAlwaysGuards'] = 315
            catalogue = _catalogue(database, helpers)
            token = None
            media_run = hashlib.sha256((run + '-media').encode()).hexdigest()[:24]
            with core.service_runtime(
                database, bundle, media_run, source, diagnostics
            ) as base:
                try:
                    token = helpers.reversal.signin(stack, student)
                    launched = scenario.launch(
                        base, stack, token, control, 'diagnostic'
                    )
                    session = launched['session']['id']
                    with database.connect() as connection:
                        binding = connection.execute(
                            '''SELECT s.student_id,s.subject_program_id,
                              s.curriculum_release_id,s.institutional_class_enrollment_id,
                              s.assessment_policy_binding_id,s.status,s.mode,
                              b.policy_snapshot#>>'{audioPlayback,schemaVersion}'
                              FROM public.learning_sessions s
                              JOIN public.assessment_policy_bindings b
                                ON b.id=s.assessment_policy_binding_id
                              WHERE s.id=%s''', [session]
                        ).fetchone()
                        require(
                            binding is not None
                            and tuple(str(value) for value in binding[:4]) == (
                                control['studentId'], control['programme'],
                                control['release'], control['enrollment'],
                            ) and binding[4] is not None
                            and binding[5:] == (
                                'active', 'diagnostic', 'haiedu-assessed-audio-v1'
                            ), 'media_fixture_native_session_not_valid'
                        )
                        assigned = connection.execute(
                            '''SELECT count(*),count(*) FILTER(WHERE
                              li.source_family_id_snapshot IS NOT NULL
                              AND li.task_set_version_id IS NOT NULL
                              AND i.stimulus->>'kind'='task_set'
                              AND t.stimulus->>'kind'='audio')
                              FROM public.learning_session_items li
                              JOIN public.items i ON i.id=li.item_id
                              JOIN public.learning_task_set_versions t
                                ON t.id=li.task_set_version_id
                              WHERE li.session_id=%s''', [session]
                        ).fetchone()
                        require(
                            assigned == (2, 2),
                            'media_fixture_did_not_assign_real_audio_task_set',
                        )
                    before = helpers.protected(database)
                    with database.connect() as holder:
                        holder.execute('BEGIN')
                        try:
                            holder.execute("SET LOCAL statement_timeout='8s'")
                            holder.execute("SET LOCAL lock_timeout='400ms'")
                            holder.execute(
                                'SELECT private.ct_gate_programme(%s,true)',
                                [first['programme']],
                            )
                            held = helpers.g.registry(holder)
                            global_key, programme_key = helpers.g.gate_keys(
                                holder, first['programme']
                            )
                            require(
                                global_key in held['sharedKeys']
                                and global_key not in held['exclusiveKeys']
                                and programme_key in held['exclusiveKeys'],
                                'media_fixture_holder_not_programme_only',
                            )
                            status, value = scenario.call(
                                base, stack, token, 'get-mastery-check-status',
                                {'sessionId': session},
                            )
                            require(
                                status == 200
                                and value.get('session', {}).get('id') == session,
                                'media_fixture_status_not_native_scoped_read',
                            )
                            denied_status, denied = scenario.call(
                                base, stack, token, 'get-session-item',
                                {'sessionId': session},
                            )
                            require(
                                denied_status == 503 and denied == {
                                    'error': 'learning_context_service_unavailable'
                                }, 'media_fixture_delivery_not_global_fallback',
                            )
                            require(
                                helpers.protected(database) == before,
                                'media_fixture_refusal_or_status_changed_application_rows',
                            )
                        finally:
                            holder.execute('ROLLBACK')
                    require(
                        helpers.protected(database) == before,
                        'media_fixture_gate_probe_left_application_rows',
                    )
                    with database.connect() as connection:
                        require(connection.execute(
                            "SELECT count(*) FROM storage.objects WHERE bucket_id='bf21-audio'"
                        ).fetchone() == (0,), 'media_fixture_uploaded_audio')
                        require(connection.execute(
                            'SELECT count(*) FROM public.learning_assessed_audio'
                        ).fetchone() == (0,), 'media_fixture_started_assessed_playback')
                        require(connection.execute(
                            'SELECT count(*) FROM public.learning_audio_deliveries'
                        ).fetchone() == (0,), 'media_fixture_started_audio_delivery')
                        require(connection.execute(
                            'SELECT count(*) FROM private.ct_learner_row_attestations'
                        ).fetchone() == (0,), 'media_fixture_left_learner_proof')
                    proof.update(
                        validNativeSavedBindingAndSession=True,
                        normalLaunchOutsideControlledGate=True,
                        assignedAudioTaskSetMembers=2,
                        statusDuringGateHttpStatus=status,
                        mediaDeliveryDuringGateHttpStatus=denied_status,
                        mediaDeliveryError=denied['error'],
                        protectedApplicationRowsUnchanged=True,
                        learnerProofsCleared=True,
                        noStorageObjectOrPlaybackRowsCreated=True,
                    )
                finally:
                    if token is not None:
                        logout_status, _ = core.request(
                            stack['auth'], 'POST', '/logout?scope=global', token=token
                        )
                        require(
                            logout_status in (200, 204),
                            'media_fixture_auth_logout_failed',
                        )
            with database.connect() as connection:
                require(connection.execute(
                    'SELECT count(*) FROM auth.sessions'
                ).fetchone() == (0,), 'media_fixture_auth_session_survived')
            require(
                _catalogue(database, helpers) == catalogue,
                'media_fixture_catalogue_not_restored',
            )
            proof['authSessionsRemoved'] = True
            proof['catalogueUnchanged'] = True
        proof['passed'] = True
    finally:
        if stack is not None:
            docker = stack['docker']
            no_containers = not docker(
                'ps', '-aq', '--filter',
                'label=haiedu.fixture-run=' + stack['diagnostics'].run_id,
            )
            gone = docker(
                'network', 'inspect', '--format', '{{.Name}}', stack['network'],
                check=False, return_result=True,
            )
            proof['ownedCleanupVerified'] = (
                no_containers and gone.returncode == 1
                and not gone.stdout.strip()
            )
        (diagnostics / 'media-fallback-result.json').write_text(
            json.dumps(proof, indent=2) + '\n'
        )
    require(proof.get('ownedCleanupVerified'), 'media_fixture_owned_resources_survived')
    return proof
