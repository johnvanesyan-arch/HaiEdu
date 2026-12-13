"""Exercise the follow-on SQL inside the owned managed Auth fixture only."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from uuid import uuid4

import psycopg
from psycopg.types.json import Jsonb

from fresh_baseline_stack import request
from managed_auth_profile import require

ROOT = Path(__file__).resolve().parents[2]
FORWARD = 'supabase/releases/sprint-18-auth-locks/forward.sql'
RESTORE = 'supabase/releases/sprint-18-auth-locks/restore.sql'
SOURCES = (FORWARD, RESTORE, 'tests/fixtures/managed_auth_locks.py')
LOGIN = 'UPDATE auth.users SET last_sign_in_at=clock_timestamp() WHERE id=%s'
REFRESH = 'UPDATE auth.sessions SET refreshed_at=clock_timestamp() WHERE id=%s'
NEW_SESSION = "INSERT INTO auth.sessions(id,user_id,aal,created_at,updated_at) VALUES (gen_random_uuid(),%s,'aal1',now(),now())"
APPLY = 'SELECT private.ct_gate_programme(%s,true)'
BUSY = ('55P03', 'curriculum_transition_busy')


def refused(c, query, args=None, expected=BUSY):
    # A lock timeout or a validation failure must not count as the expected refusal.
    try:
        with c.transaction(force_rollback=True):
            c.execute("SET LOCAL statement_timeout='2s'")
            c.execute(query, args)
    except psycopg.Error as error:
        if (error.sqlstate, error.diag.message_primary) == expected:
            return
        raise
    raise RuntimeError('auth_lock_expected_refusal_missing')


def package(profile, path, *, expected=None, late_failure=False):
    source = (ROOT / path).read_text()
    if late_failure:
        require(source.endswith('COMMIT;\n'), 'auth_lock_missing_commit')
        source = source[:-len('COMMIT;\n')] + "DO $$BEGIN RAISE EXCEPTION 'forced_late_abort'; END;$$;"
    with profile.deploy() as c:
        require(c.execute('SELECT current_user,rolsuper FROM pg_roles WHERE rolname=current_user')
                .fetchone() == ('postgres', False), 'auth_lock_wrong_deployer')
        try:
            c.execute(source)
        except psycopg.Error as error:
            c.execute('ROLLBACK')
            if expected == (error.sqlstate, error.diag.message_primary):
                return
            raise
        require(expected is None, 'auth_lock_install_should_have_failed')


def signature(profile):
    with profile.connect() as c:
        functions = c.execute("""SELECT oid,proname,proowner,proacl,proconfig,prosecdef,md5(prosrc)
            FROM pg_proc WHERE pronamespace='private'::regnamespace
            AND proname IN ('ct_gate_programme','ct_writer_row_guard','ct_writer_statement_guard','ct_gate_auth')
            ORDER BY oid""").fetchall()
        triggers = c.execute("""SELECT oid,tgrelid,tgname,tgfoid,tgenabled,tgtype,pg_get_triggerdef(oid)
            FROM pg_trigger WHERE NOT tgisinternal ORDER BY oid""").fetchall()
        fence = c.execute("SELECT to_regclass('private.ct_auth_transition_fence')").fetchone()
        return functions, triggers, fence


def grant(profile, actor):
    return request(profile.stack['auth'], 'POST', '/token?grant_type=password',
                   {key: actor[key] for key in ('email', 'password')}, token=profile.stack['anonToken'])


def signin(profile, actor):
    status, value = grant(profile, actor)
    require(status == 200 and value['user']['id'] == actor['id'] and value.get('access_token')
            and value.get('refresh_token'), 'auth_lock_grant_failed')
    return value


def sessions(profile):
    with profile.connect() as c:
        return c.execute('SELECT count(*) FROM auth.sessions').fetchone()[0]


def inbox(c, user, session):
    c.execute('SET LOCAL ROLE service_role')
    result = c.execute("""SELECT public.service_teacher_task_student_work(
        %s,%s,'inbox','{}'::jsonb,'{"offset":0}'::jsonb)""", [user, session]).fetchone()[0]
    require('teacher-task-student-work-v1' in str(result), 'auth_lock_inbox_failed')


def check_original(profile, actors, session):
    before = sessions(profile)
    with profile.connect() as holder, profile.auth_connection() as other, holder.transaction(force_rollback=True):
        inbox(holder, actors[0]['id'], session)
        refused(other, LOGIN, [actors[1]['id']])
        require(grant(profile, actors[1])[0] == 500, 'auth_lock_old_conflict_not_reproduced')
        package(profile, FORWARD, expected=('55P03', 'auth_lock_install_busy'))
    require(sessions(profile) == before, 'auth_lock_original_partial_session')


def check_signins(profile, actors, session):
    before = sessions(profile)
    # supplementary_session deliberately holds this user's own row FOR SHARE.
    # The other four users must make progress independently.
    others = actors[1:]
    barrier = Barrier(len(others), timeout=15)

    def parallel(actor):
        barrier.wait()
        return signin(profile, actor)

    # Deterministic overlap with a real inbox transaction in addition to the
    # simultaneous HTTP requests. Check committed sessions, not just status.
    with profile.connect() as holder, holder.transaction(force_rollback=True):
        inbox(holder, actors[0]['id'], session)
        with ThreadPoolExecutor(max_workers=len(others)) as workers:
            for _ in range(3):
                grants = list(workers.map(parallel, others))
        status, refreshed = request(profile.stack['auth'], 'POST', '/token?grant_type=refresh_token',
                                    {'refresh_token': grants[1]['refresh_token']}, token=profile.stack['anonToken'])
        require(status == 200 and refreshed['user']['id'] == others[1]['id']
                and refreshed.get('refresh_token'), 'auth_lock_refresh_blocked')
        require(sessions(profile) == before + len(others) * 3, 'auth_lock_session_delta')
        unrelated = latest_session(profile, others[0]['id'])
        with profile.auth_connection() as other:
            refused(other, 'UPDATE auth.users SET banned_until=now() WHERE id=%s', [others[0]['id']])
            refused(other, 'UPDATE auth.sessions SET not_after=now() WHERE id=%s', [unrelated])
            refused(other, 'DELETE FROM auth.sessions WHERE id=%s', [unrelated])
            refused(other, "UPDATE auth.sessions SET aal='aal2',updated_at=now() WHERE id=%s", [unrelated])
            refused(other, 'UPDATE auth.users SET deleted_at=now(),updated_at=now() WHERE id=%s',
                    [others[0]['id']])
        with profile.auth_connection() as same:
            with same.transaction(force_rollback=True):
                same.execute("SET LOCAL lock_timeout='150ms'")
                refused(same, LOGIN, [actors[0]['id']], ('55P03', 'canceling statement due to lock timeout'))
    return [signin(profile, actors[0]), *grants]


def check_apply(profile, programme, actors, session):
    first, second = actors[0]['id'], actors[1]['id']
    before = sessions(profile)
    with profile.connect() as holder, profile.connect() as contender, profile.auth_connection() as auth:
        with holder.transaction(force_rollback=True):
            holder.execute(APPLY, [programme])
            refused(contender, APPLY, [programme])
            contender.execute(APPLY, [uuid4()])  # Independent programmes may still overlap.
            refused(auth, LOGIN, [second])
            refused(auth, NEW_SESSION, [first])
            refused(auth, REFRESH, [session])
            refused(auth, 'DELETE FROM auth.sessions WHERE id=%s', [session])
            require(grant(profile, actors[1])[0] == 500, 'auth_lock_password_not_fenced')
            require(sessions(profile) == before, 'auth_lock_transition_partial_session')
        # Hold the login first. Each real commit entry must reach the busy
        # check before actor preflight. Never use a real approval or activate a release.
        with auth.transaction(force_rollback=True):
            require(auth.execute(LOGIN, [first]).rowcount == 1, 'auth_lock_holder_missing')
            with holder.transaction(force_rollback=True):
                inbox(holder, second, latest_session(profile, second))
            signin(profile, actors[1])
            refused(contender, APPLY, [programme])
            target = str(uuid4())
            common = dict(subjectProgramId=str(programme), unitIds=[str(uuid4())], toReleaseId=target,
                          requestId=str(uuid4()), plannedGrants=[], reason='Isolated lock test',
                          expectedStateSha256='0' * 64)
            cases = [('transition', 'forward', str(uuid4()), 'pilot'),
                     ('transition', 'rollback', str(uuid4()), 'pilot'),
                     ('first_activation', 'first_activation', None, 'pilot'),
                     ('promotion', 'promotion', target, 'production')]
            for service, direction, source, status in cases:
                payload = dict(common, direction=direction, fromReleaseId=source, targetStatus=status)
                refused(contender, f"""SELECT public.service_curriculum_{service}(
                    %s,%s,'aal1','commit',%s)""", [first, session, Jsonb(payload)])
            package(profile, RESTORE, expected=('55P03', 'auth_lock_install_busy'))
        for query, key in ((NEW_SESSION, first), (REFRESH, session)):
            with auth.transaction(force_rollback=True):
                require(auth.execute(query, [key]).rowcount == 1, 'auth_lock_session_holder_missing')
                refused(contender, APPLY, [programme])
                signin(profile, actors[1])
        for query, key in (('UPDATE auth.users SET banned_until=now() WHERE id=%s', first),
                           ('DELETE FROM auth.sessions WHERE id=%s', session)):
            with auth.transaction(force_rollback=True):
                require(auth.execute(query, [key]).rowcount == 1, 'auth_lock_authority_holder_missing')
                with profile.auth_connection() as other:
                    refused(other, LOGIN, [second])
        with holder.transaction(force_rollback=True):
            with holder.transaction(force_rollback=True):
                holder.execute(APPLY, [programme])
                refused(auth, LOGIN, [first])
            require(auth.execute(LOGIN, [first]).rowcount == 1, 'auth_lock_savepoint_retained')
        contender.execute(APPLY, [programme])
        signin(profile, actors[1])


def latest_session(profile, user):
    with profile.connect() as c:
        return c.execute('SELECT id FROM auth.sessions WHERE user_id=%s ORDER BY created_at DESC LIMIT 1',
                         [user]).fetchone()[0]


def check_integrity(profile, first, session, programme):
    with profile.connect() as c:
        require(c.execute("""SELECT relrowsecurity AND relowner='postgres'::regrole
            AND NOT EXISTS (SELECT FROM private.ct_auth_transition_fence)
            FROM pg_class WHERE oid='private.ct_auth_transition_fence'::regclass""").fetchone() == (True,),
            'auth_lock_fence_profile')
        for role in ('anon', 'authenticated', 'service_role', 'supabase_auth_admin'):
            require(c.execute("""SELECT has_table_privilege(%s,'private.ct_auth_transition_fence',
                'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),
                has_function_privilege(%s,'private.ct_gate_auth(boolean)','EXECUTE')""",
                [role, role]).fetchone() == (False, False), 'auth_lock_unexpected_grant')
        with c.transaction(force_rollback=True):
            # A later trigger widens a benign refresh. The AFTER check must
            # reject it, even with global-X acquired for an unrelated operation.
            c.execute("""CREATE FUNCTION private.fixture_late_expiry() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN NEW.not_after:=now(); RETURN NEW; END; $$;
                CREATE TRIGGER fixture_late_expiry BEFORE UPDATE ON auth.sessions
                FOR EACH ROW EXECUTE FUNCTION private.fixture_late_expiry()""")
            c.execute('SELECT private.ct_gate_global(true)')
            refused(c, REFRESH, [session], ('40001', 'curriculum_transition_scope_changed'))
        with c.transaction(force_rollback=True):
            # PostgreSQL locks do not conflict with the holding backend. The
            # APPLY write-set firewall must still reject even a zero-row write.
            c.execute(APPLY, [programme])
            c.execute("""INSERT INTO private.ct_footprint_transactions
                (backend_pid,transaction_id,nonce,phase,programme_id,from_release_id,to_release_id,
                 unit_ids,target_first_activation,started_at,operation_hash)
                VALUES (pg_backend_pid(),txid_current(),gen_random_uuid(),'applying',%s,
                    gen_random_uuid(),gen_random_uuid(),'{}',false,now(),repeat('0',64))""", [programme])
            for actor in (first, uuid4()):
                refused(c, LOGIN, [actor], ('P0001', 'curriculum_transition_footprint_forbidden'))


def exercise(profile, actors, programme):
    """Leave the candidate installed for the full MFA, transition and erasure checks."""
    original = signature(profile)
    require(len(original[0]) == 3 and original[2] == (None,), 'auth_lock_unexpected_start')
    initial = sessions(profile)
    for actor in actors:
        signin(profile, actor)
    session = latest_session(profile, actors[0]['id'])
    check_original(profile, actors, session)
    package(profile, FORWARD, expected=('P0001', 'forced_late_abort'), late_failure=True)
    require(signature(profile) == original, 'auth_lock_partial_install')
    package(profile, FORWARD)
    package(profile, FORWARD, expected=('P0001', 'auth_lock_already_present'))
    current = signature(profile)
    require(original[1] == current[1] and [v[:-1] for v in original[0]] ==
            [v[:-1] for v in current[0] if v[1] != 'ct_gate_auth'], 'auth_lock_metadata_drift')
    grants = check_signins(profile, actors, session)
    check_apply(profile, programme, actors, session)
    check_integrity(profile, actors[0]['id'], session, programme)
    for grant_value in grants:
        status, _ = request(profile.stack['auth'], 'POST', '/logout?scope=global',
                            token=grant_value['access_token'])
        require(status in (200, 204), 'auth_lock_cleanup_logout_failed')
    require(sessions(profile) == initial, 'auth_lock_cleanup_sessions')
    return original, current


def restore(profile, snapshots):
    original, current = snapshots
    require(signature(profile) == current, 'auth_lock_runtime_drift')
    package(profile, RESTORE)
    require(signature(profile) == original, 'auth_lock_restore_drift')
    return dict(originalHeldInboxConflict=True, concurrentInboxGrants=12, refreshUnderInbox=True,
                bothLockOrders=True, commitRefusals=['forward', 'rollback', 'first_activation', 'promotion'],
                disjointProgrammeConcurrency=True, sameTransactionFirewall=True, lateAuthorityChangeRefused=True,
                installerLateAbortAtomic=True, exactTriggerAndFunctionRestore=True)
