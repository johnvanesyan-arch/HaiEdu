"""Supplemental valid-native-entry proof for an already owned local provider.

This module creates no provider or network client at import time. The importing
programme-fence runner supplies its existing owned database and HTTP helpers.
It uses the real read-only ``tasks`` action of public.service_written_work:
successful native validation must retain programme-S before any protected DML.
The held transaction is a functional exclusion proof, never a timing sample.
"""

from psycopg.types.json import Jsonb


def _catalogue_digest(database, helpers):
    with database.connect() as connection, connection.transaction():
        return helpers.core.comparison.baseline.digest(
            helpers.core.capture(connection)
        )


def valid_entry_holds_scope(
    database,
    base,
    stack,
    token,
    common,
    context,
    task,
    student_token,
    helpers,
):
    """Return a privacy-safe proof, or raise through the runner's require().

    ``helpers`` is the importing programme-fence runner module (or an object
    exposing core, compat, reversal, require, protected, relation_names,
    registry, gate_keys, ready and call with their existing signatures).
    ``token`` is the real transition-admin token; ``student_token`` is the
    real learner for ``context``. ``task`` is that context's approved task ID.

    No production target, new connection configuration or arbitrary SQL source
    is accepted. This is the bounded valid-entry alternative to a CPO pause in
    the private context validator: it does not pretend that a save was paused
    and resumed. Source-bound entry prefixes plus an actual successful native
    read and zero protected DML establish that the entry gate is acquired
    independently of any INSERT/UPDATE/DELETE trigger.
    """
    require = helpers.require
    before = helpers.protected(database)
    catalogue = _catalogue_digest(database, helpers)
    observed, _ = helpers.ready(base, stack, token, common)
    payload = helpers.core.commit_payload(common, observed)
    claims = helpers.compat.claims(student_token)
    require(
        claims["sub"] == context["studentId"],
        "valid_entry_fixture_student_mismatch",
    )

    with database.connect() as reader:
        reader.execute("BEGIN")
        try:
            reader.execute("SET LOCAL statement_timeout='8s'")
            reader.execute("SET LOCAL lock_timeout='400ms'")
            reader.execute("SET LOCAL ROLE service_role")
            result = reader.execute(
                "SELECT public.service_written_work(%s,%s,%s,%s::jsonb,%s::jsonb)",
                [
                    claims["sub"],
                    claims["session_id"],
                    "tasks",
                    Jsonb(helpers.reversal.selection(context)),
                    Jsonb({}),
                ],
            ).fetchone()[0]
            require(
                result.get("version") == "written-work-v1"
                and isinstance(result.get("tasks"), list)
                and any(row.get("id") == task for row in result["tasks"]),
                "valid_native_tasks_context_not_accepted",
            )
            # Runtime roles cannot inspect the private registry. Return to the
            # fixture owner only after the real service-role call has returned;
            # transaction locks and ownership stay in this same backend/xid.
            reader.execute("RESET ROLE")
            held = helpers.registry(reader)
            global_key, programme_key = helpers.gate_keys(
                reader, context["programme"]
            )
            require(
                global_key in held["sharedKeys"]
                and programme_key in held["sharedKeys"]
                and not held["exclusiveKeys"],
                "valid_native_entry_did_not_hold_programme_shared_only",
            )
            # Own-backend transaction counters include uncommitted writes;
            # another connection's hash alone would miss accidental local DML.
            protected_dml = reader.execute(
                "SELECT coalesce(sum(n_tup_ins+n_tup_upd+n_tup_del),0)::bigint "
                "FROM pg_stat_xact_all_tables "
                "WHERE schemaname||'.'||relname=ANY(%s::text[])",
                [helpers.relation_names()],
            ).fetchone()[0]
            require(
                protected_dml == 0,
                "valid_native_tasks_wrote_protected_rows_before_probe",
            )
            # No global-X fallback is present. The real transition must refuse
            # while this valid A entry still owns A-S, even though it has never
            # executed protected DML. Existing context row locks also remain;
            # this does not assign the HTTP refusal to a sampled lock wait.
            busy, _ = helpers.call(
                base,
                stack,
                token,
                "commit",
                payload,
                database=database,
                expected=503,
                error="curriculum_transition_busy",
            )
            require(
                busy == {"error": "curriculum_transition_busy"},
                "valid_native_entry_transition_busy_response_changed",
            )
        finally:
            reader.execute("ROLLBACK")

    require(
        helpers.protected(database) == before,
        "valid_native_entry_probe_changed_application_rows",
    )
    require(
        _catalogue_digest(database, helpers) == catalogue,
        "valid_native_entry_probe_changed_catalogue",
    )
    return {
        "nativeEntry": "public.service_written_work",
        "action": "tasks",
        "actualValidStudentContextAccepted": True,
        "approvedContextTaskReturned": True,
        "serviceRoleUsedForNativeCall": True,
        "ownTransactionRegistryVerified": True,
        "globalSharedAndOperatedProgrammeShared": True,
        "noExclusiveFallbackGate": True,
        "protectedDmlBeforeProbe": int(protected_dml),
        "actualTransitionCommitBusy503": True,
        "readTransactionRolledBack": True,
        "applicationRowsUnchanged": True,
        "catalogueRestoredExactly": True,
        "functionalHoldOnly": True,
        "performanceSample": False,
        "scope": (
            "A real valid native tasks entry retains programme-S without any "
            "protected DML; separate HTTP APPLY refuses while that transaction "
            "is open. No save was paused/resumed and no timing inference is made."
        ),
    }
