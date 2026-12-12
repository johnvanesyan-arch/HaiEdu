#!/usr/bin/env python3
"""Qualify the admin transition API on a newly owned loopback provider only.

No DSN, hosted target, credentials, existing container or release plan is
accepted. Frozen commit-guard evidence supplies the wider SQL closure/race
qualification. This bounded run exercises the new HTTP authentication adapter,
two-school forward commit and receipt recovery; no production QA is run.
"""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]

def module(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value); return value

core = module('transition_api_core_helpers', 'tests/curriculum-commit-integration.py')
require, digest = core.require, core.digest
work, history, compat, reversal = core.work, core.history, core.compat, core.reversal
ROUTE = 'manage-curriculum-transition'
CANARY = 'API_PRIVATE_REASON_CANARY_9f822d'
NEW_FILES = ('supabase/functions/manage-curriculum-transition/index.ts',
    'supabase/functions/_shared/curriculum-transition-handler.mjs',
    'tests/curriculum-transition-api-integration.py')
FILES = tuple(dict.fromkeys((*core.FILES, *NEW_FILES)))

def hashes():
    return {path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in FILES}

def call(base, stack, token, action, payload, *, body=None):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', base), 'nonlocal_gateway')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args): return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    headers = {'apikey': stack['anonToken'], 'Content-Type': 'application/json'}
    if token is not None: headers['Authorization'] = 'Bearer ' + token
    encoded = json.dumps(body if body is not None else {'action': action, 'payload': payload}).encode()
    req = urllib.request.Request(base + '/functions/v1/' + ROUTE, method='POST', headers=headers, data=encoded)
    try: response = opener.open(req, timeout=45)
    except urllib.error.HTTPError as error: response = error
    with response:
        value = json.loads(response.read())
        require(response.headers.get('Cache-Control') == 'no-store', 'http_response_cacheable')
        require(CANARY not in json.dumps(value), 'http_response_disclosed_private_reason')
        return response.status, value

def api(base, stack, token, action, payload, *, status=200, error=None, body=None):
    actual, value = call(base, stack, token, action, payload, body=body)
    require(actual == status, 'unexpected_api_status:' + action + ':' + str(actual) + ':' + str(value.get('error')))
    if error is not None: require(value == {'error': error}, 'unsafe_or_unexpected_api_error')
    else: require(value.get('version') == core.VERSION and value.get('action') == action, 'api_contract_mismatch')
    return value

def forged_payload(token, values):
    parts = token.split('.')
    claims = compat.claims(token); claims.update(values)
    parts[1] = base64.urlsafe_b64encode(json.dumps(claims, separators=(',', ':')).encode()).rstrip(b'=').decode()
    return '.'.join(parts)

def deferred_http_expiry(database, base, stack, token, common):
    """One disclosed fixture timing seam; the original finalizer is unchanged.

    A new deferred constraint trigger waits before the existing finalizer.
    It cannot change authority or data. The actual provider session expires
    naturally only after the RPC reached its outer PostgREST COMMIT.
    """
    session = compat.claims(token)['session_id']
    with database.connect() as c, c.transaction():
        c.execute('''CREATE FUNCTION private.api_transition_deferred_wait() RETURNS trigger
            LANGUAGE plpgsql SET search_path='' AS $body$
            BEGIN PERFORM pg_catalog.pg_sleep(3.2); RETURN NEW; END;$body$;
            CREATE CONSTRAINT TRIGGER a_api_transition_deferred_wait
            AFTER INSERT ON private.curriculum_transition_receipts DEFERRABLE INITIALLY DEFERRED
            FOR EACH ROW EXECUTE FUNCTION private.api_transition_deferred_wait();''')
        original = c.execute('SELECT not_after FROM auth.sessions WHERE id=%s', [session]).fetchone()[0]
        c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '3 seconds' WHERE id=%s", [session])
    try:
        observed = api(base, stack, token, 'preview', common); core.require_ready(observed)
        payload = core.commit_payload(common, observed)
        before = core.protected_hash(database)
        with ThreadPoolExecutor(max_workers=1) as pool:
            pending = pool.submit(call, base, stack, token, 'commit', payload)
            deadline = time.monotonic() + 2
            waiting = False; wait_metadata = None
            with database.connect() as observer:
                # pg_stat_activity observations must refresh across polls;
                # the observer must not retain a transaction stats snapshot.
                observer.autocommit = True
                while time.monotonic() < deadline:
                    # PostgREST sends COMMIT separately, so the activity text
                    # at this boundary no longer names the RPC. No other
                    # client sleeper exists in this newly owned fixture.
                    row = observer.execute("""SELECT upper(btrim(a.query)) LIKE 'COMMIT%%',
                        a.backend_type,clock_timestamp()<s.not_after
                        FROM pg_stat_activity a CROSS JOIN auth.sessions s
                        WHERE a.pid<>pg_backend_pid() AND a.backend_type='client backend'
                        AND a.wait_event='PgSleep' AND s.id=%s""", [session]).fetchone()
                    if row and row[2] is True:
                        waiting = True; wait_metadata = {'queryIsCommit': row[0], 'backendType': row[1], 'waitEvent': 'PgSleep'}; break
                    time.sleep(.02)
            status, value = pending.result(timeout=10)
        require(waiting, 'deferred_http_wait_not_observed_while_actor_live:' + str(status) + ':' + str(value.get('error')))
        require((status, value) == (403, {'error': 'curriculum_transition_forbidden'}), 'deferred_http_failure_not_safely_propagated')
        require(core.protected_hash(database) == before, 'deferred_http_failure_left_partial_commit')
        return {'controlledFixtureTimingSeam': 'temporary additive deferred sleep trigger before unchanged original finalizer',
            'actualProviderSessionNaturallyExpired': True, 'postRpcDeferredWaitObserved': True,
            'observedWait': wait_metadata,
            'httpStatus': status, 'fullProtectedStateRestored': True, 'existingTriggersDisabled': False}
    finally:
        with database.connect() as c, c.transaction():
            c.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s', [original, session])
            c.execute('DROP TRIGGER a_api_transition_deferred_wait ON private.curriculum_transition_receipts')
            c.execute('DROP FUNCTION private.api_transition_deferred_wait()')

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path, required=True)
    args = parser.parse_args(); os.umask(0o077)
    output = args.evidence_dir.resolve(); output.mkdir(parents=True, exist_ok=True)
    private = output / 'private-diagnostics'; private.mkdir(exist_ok=True)
    run = secrets.token_hex(12)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    proof = {'schemaVersion': 1, 'runId': run, 'sourceCommit': source, 'passed': False,
        'startedAt': datetime.now(timezone.utc).isoformat(), 'runnerSources': hashes(),
        'productionTouched': False, 'hostedTargetTouched': False, 'githubActionsTriggered': False,
        'productionQaDispatched': False, 'humanReview': 'deferred', 'checks': [],
        'boundary': 'Actual local Auth/TOTP, Edge and PostgREST only. Existing SQL guard and erasure proposals are unchanged. No operator UI, production capacity, hosted rollout or human acceptance claimed.',
        'rateAdmission': 'Provider fixture intentionally keeps shared rate mode off; enforced admission is qualified separately by local handler and existing rate-budget tests.',
        'deferredFinalizer': 'Same-transaction application-write refusal is reused from frozen core evidence; actual HTTP expiry refusal uses one explicitly recorded temporary additive timing seam, leaving the original finalizer unchanged.'}
    def check(name):
        proof['checks'].append({'name': name, 'passed': True}); print('PASS ' + name, flush=True)
    try:
        plan = core.load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-transition-api-') as temporary:
            scratch = Path(temporary); bundle = scratch / 'functions'
            subprocess.run(['node', 'scripts/build-staging-functions.mjs', str(bundle)], cwd=ROOT, check=True)
            functions = json.loads((bundle / 'source-manifest.json').read_text())
            proof['functionSources'] = {'manifestSha256': digest(functions), 'inputs': dict(sorted({k: v for f in functions for k, v in f['inputs'].items()}.items()))}
            with core.owned_database(plan, private, staging_gateway=True) as database:
                stack = database.stack
                proof['componentImages'] = {**stack['images'], 'database': stack['image'], 'edge': core.EDGE_IMAGE}
                proof['forwardUpdates'] = database.apply(plan)
                with database.connect() as c, c.transaction():
                    require(core.comparison.baseline.digest(core.capture(c)) == plan['headCatalogueSha256'], 'baseline_catalogue_mismatch')
                    for path in core.preflight.CANDIDATES: c.execute((ROOT / path).read_text())
                    c.execute("NOTIFY pgrst,'reload schema'")
                fixture = core.seed_roles(database, assessment_files=True)
                setup = core.seed_revision_contexts(database, fixture)
                first, other = setup['contexts']; successor = core.create_successor(database, first)
                target = compat.target_context(first, successor)
                admin = work.erasure.create_global_admin(database); admin['school'] = None
                content_admin = compat.create_admin(database); content_admin['school'] = None
                fixture['accounts'].extend((admin, content_admin))
                # Initial R1 activation is completed by the existing fictional
                # fixture before the new fence. No status bypass after install.
                with database.connect() as c, c.transaction():
                    c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])", [first['itemIds'] + successor['itemIds']])
                    c.execute((ROOT / core.TRANSITION_SQL).read_text()); c.execute((ROOT / core.ERASURE_SQL).read_text())
                    catalogue_hash = core.comparison.baseline.digest(core.capture(c))
                    proof['candidateCatalogueSha256'] = catalogue_hash
                    c.execute("NOTIFY pgrst,'reload schema'")
                with core.service_runtime(database, bundle, run, source, private) as base:
                    tokens = {actor['id']: reversal.signin(stack, actor) for actor in fixture['accounts']}
                    aal1 = tokens[admin['id']]
                    aal2 = compat.elevate_mfa(database, admin, aal1); tokens[admin['id']] = aal2
                    content2 = compat.elevate_mfa(database, content_admin, tokens[content_admin['id']]); tokens[content_admin['id']] = content2
                    common = core.scope(first, target)
                    before = core.protected_hash(database)
                    api(base, stack, None, 'preview', common, status=401, error='curriculum_transition_unauthorized')
                    api(base, stack, 'invalid.jwt.signature', 'preview', common, status=401, error='curriculum_transition_unauthorized')
                    forged = forged_payload(tokens[first['studentId']], {'sub': admin['id'], 'aal': 'aal2', 'session_id': compat.claims(aal2)['session_id']})
                    api(base, stack, forged, 'preview', common, status=401, error='curriculum_transition_unauthorized')
                    api(base, stack, aal1, 'preview', common, status=403, error='curriculum_transition_mfa_required')
                    api(base, stack, tokens[first['studentId']], 'preview', common, status=403, error='curriculum_transition_forbidden')
                    api(base, stack, tokens[first['teacherId']], 'preview', common, status=403, error='curriculum_transition_forbidden')
                    require(core.protected_hash(database) == before, 'authentication_denials_mutated_data')
                    api(base, stack, content2, 'preview', common)
                    check('actual provider MFA admin/content_admin access succeeds; missing, malformed, forged, AAL1 and learner/teacher identities are safely refused')

                    before = core.protected_hash(database)
                    for body in ({'action': 'preview', 'payload': common, 'actorId': admin['id']},
                                 {'action': 'preview', 'payload': {**common, 'p_actor_id': admin['id']}},
                                 {'action': 'preview', 'payload': {**common, 'sessionId': compat.claims(aal2)['session_id']}},
                                 {'action': 'preview', 'payload': {**common, 'aal': 'aal2'}},
                                 {'action': 'preview', 'payload': {**common, 'reason': None}}):
                        api(base, stack, aal2, 'preview', common, body=body, status=400, error='curriculum_transition_request_invalid')
                    api(base, stack, aal2, 'preview', {**common, 'unitIds': [first['unit'], first['unit']]}, status=400, error='curriculum_transition_request_invalid')
                    identity = compat.claims(aal2)
                    status, denied = core.request(stack['rest'], 'POST', '/rpc/service_curriculum_transition', {
                        'p_actor_id': admin['id'], 'p_auth_session_id': identity['session_id'], 'p_aal': 'aal2',
                        'p_action': 'preview', 'p_payload': common}, token=aal2)
                    require(status in (401, 403, 404), 'authenticated_rest_executed_service_rpc')
                    require(core.protected_hash(database) == before, 'invalid_request_or_direct_rpc_changed_data')
                    check('strict HTTP envelope rejects actor/session/AAL and unknown fields; duplicate scope is refused; direct authenticated RPC stays inaccessible')

                    with database.connect() as c, c.transaction():
                        c.execute("UPDATE public.profiles SET account_status='suspended' WHERE id=%s", [content_admin['id']])
                    before = core.protected_hash(database)
                    api(base, stack, content2, 'preview', common, status=403, error='curriculum_transition_forbidden')
                    require(core.protected_hash(database) == before, 'suspended_actor_changed_data')
                    with database.connect() as c, c.transaction():
                        c.execute("UPDATE public.profiles SET account_status='active' WHERE id=%s", [content_admin['id']])
                        c.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '1 second' WHERE id=%s", [compat.claims(content2)['session_id']])
                    time.sleep(1.1)
                    api(base, stack, content2, 'preview', common, status=403, error='curriculum_transition_forbidden')
                    with database.connect() as c, c.transaction():
                        c.execute('UPDATE auth.sessions SET not_after=NULL WHERE id=%s', [compat.claims(content2)['session_id']])
                    status, _ = core.request(stack['auth'], 'POST', '/logout?scope=global', token=content2)
                    require(status in (200, 204), 'content_admin_logout_failed')
                    # Auth.getUser may retain token validity until JWT expiry;
                    # live-session recheck must still refuse revoked sessions.
                    status, denied = call(base, stack, content2, 'preview', common)
                    require(status in (401, 403) and denied.get('error') in ('curriculum_transition_unauthorized', 'curriculum_transition_forbidden'), 'revoked_session_not_refused')
                    check('suspended profiles, naturally expired actual Auth sessions and globally revoked provider sessions cannot preview')

                    saved = {c['studentId']: reversal.saved_work(base, stack, tokens[c['studentId']], c) for c in (first, other)}
                    blocked = api(base, stack, aal2, 'preview', common); core.require_ready(blocked, False)
                    before = core.protected_hash(database)
                    api(base, stack, aal2, 'commit', core.commit_payload(common, blocked), status=409, error='curriculum_transition_blocked')
                    require(core.protected_hash(database) == before, 'blocked_commit_changed_data')
                    for context in (first, other): core.preflight.finish_practice(base, stack, tokens[context['studentId']], saved[context['studentId']]['practice'])
                    compatibility_scope = {'sourceReleaseId': first['release'], 'targetReleaseId': target['release'], 'unitId': first['unit']}
                    preview = compat.manage(base, stack, aal2, 'preview', compatibility_scope)
                    version = compat.manage(base, stack, aal2, 'create', {**compatibility_scope,
                        'sourceFingerprint': preview['sourceFingerprint'], 'targetFingerprint': preview['targetFingerprint'],
                        'definition': compat.mapping_definition(database, first['release'], target['release']), 'reason': compat.FICTIONAL_REASON})['version']
                    decision = {'versionId': version['id'], 'fingerprint': version['fingerprint'], 'reason': compat.FICTIONAL_REASON}
                    compat.manage(base, stack, aal2, 'qualify', decision)
                    compat.manage(base, stack, aal2, 'accept', {**decision, 'decisionReference': compat.FICTIONAL_REASON})
                    common = core.scope(first, target, [core.planned_grant(c, version, saved[c['studentId']]['baseline']) for c in (first, other)])
                    ready = api(base, stack, aal2, 'preview', common); core.require_ready(ready)
                    require(ready['counts']['activeContexts'] == 2 and ready['counts']['plannedGrants'] == 2, 'http_two_school_scope_wrong')
                    check('actual unfinished learner work blocks HTTP commit; normal completion and explicit accepted mapping prepare both schools without rewriting starting results')

                    payload = {**core.commit_payload(common, ready), 'reason': 'Fictional local API transition. ' + CANARY}
                    before = core.protected_hash(database)
                    with database.connect() as holder:
                        holder.execute('BEGIN')
                        try:
                            holder.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ['governed-mastery-form:' + first['studentId']])
                            started = time.monotonic()
                            api(base, stack, aal2, 'commit', payload, status=503, error='curriculum_transition_busy')
                            elapsed = time.monotonic() - started
                            require(elapsed < 5, 'http_busy_waited_for_existing_writer')
                            proof['busyRefusalMilliseconds'] = round(elapsed * 1000)
                        finally: holder.execute('ROLLBACK')
                    require(core.protected_hash(database) == before, 'http_busy_left_partial_data')
                    with database.connect() as c, c.transaction():
                        c.execute("UPDATE public.curriculum_release_gate_checks SET status='failed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'", [target['release']])
                    before = core.protected_hash(database)
                    api(base, stack, aal2, 'commit', payload, status=409, error='curriculum_transition_stale')
                    require(core.protected_hash(database) == before, 'http_stale_left_partial_data')
                    with database.connect() as c, c.transaction():
                        c.execute("UPDATE public.curriculum_release_gate_checks SET status='passed',checked_at=clock_timestamp() WHERE curriculum_release_id=%s AND gate_code='content_qa_passed'", [target['release']])
                    check('existing learner advisory lock yields bounded HTTP busy; committed gate drift yields stale; both preserve all protected state and return fixed public errors')

                    proof['deferredHttpExpiry'] = deferred_http_expiry(database, base, stack, aal2, common)
                    # capture uses SET LOCAL search_path for canonical DDL;
                    # owned connections default to autocommit, so this needs
                    # an explicit transaction even though it only reads.
                    with database.connect() as c, c.transaction():
                        require(core.comparison.baseline.digest(core.capture(c)) == catalogue_hash, 'deferred_timing_seam_catalogue_not_restored')
                    check('actual PostgREST outer COMMIT failure propagates as fixed HTTP403 after natural actor expiry; disclosed temporary deferred timing seam is removed and all state rolls back')

                    ready = api(base, stack, aal2, 'preview', common); core.require_ready(ready)
                    payload = {**core.commit_payload(common, ready), 'reason': 'Fictional local API transition. ' + CANARY}
                    original = core.unchanged_learning(database, (first['studentId'], other['studentId']))
                    headers = core.activation_headers(database, (first['release'], target['release']))
                    result = api(base, stack, aal2, 'commit', payload)
                    require(result['idempotent'] is False, 'first_http_commit_replayed')
                    with database.connect() as c:
                        require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts').fetchone() == (1,), 'http_200_receipt_not_durable')
                        require(c.execute("SELECT status FROM public.curriculum_releases WHERE id=%s", [target['release']]).fetchone() == ('pilot',), 'http_200_release_not_durable')
                        require(c.execute('SELECT count(*) FROM private.curriculum_transition_participants').fetchone() == (2,), 'http_two_school_participation_missing')
                    require(core.unchanged_learning(database, (first['studentId'], other['studentId'])) == original, 'http_commit_rewrote_starting_results')
                    # New activation stamps are allowed for first activation;
                    # original source header must remain exactly unchanged.
                    require(core.activation_headers(database, (first['release'],))[first['release']] == headers[first['release']], 'source_activation_header_rewritten')
                    before = core.protected_hash(database)
                    replay = api(base, stack, aal2, 'commit', payload)
                    require(replay['idempotent'] is True and replay['receipt'] == result['receipt'], 'exact_http_replay_changed_receipt')
                    api(base, stack, aal2, 'commit', {**payload, 'reason': payload['reason'] + ' changed'}, status=409, error='curriculum_transition_idempotency_conflict')
                    require(core.protected_hash(database) == before, 'replay_or_conflict_changed_data')
                    proof['receipt'] = result['receipt']
                    proof['evidence'] = {'twoSchools': True, 'normalOriginalBaselines': 2, 'explicitAcceptedMapping': True,
                        'http200ReadBackDurableReceipt': True, 'startingResultsByteEquivalent': True,
                        'sourceActivationHeaderUnchanged': True, 'exactReplayOriginalReceipt': True,
                        'changedReplayConflictNoMutation': True, 'sqlProposalChanged': False,
                        'initialFixtureActivationBeforeFence': True, 'postFenceStatusBypass': False}
                    check('HTTP commit durably activates the successor and stores one two-school receipt; original results survive; exact replay recovers that receipt and changed replay conflicts')
                    for actor, token in tokens.items():
                        if actor == content_admin['id']: continue
                        status, _ = core.request(stack['auth'], 'POST', '/logout?scope=global', token=token)
                        require(status in (200, 204), 'local_logout_failed')
                    status, denied = call(base, stack, aal2, 'commit', payload)
                    require(status in (401, 403) and denied.get('error') in ('curriculum_transition_unauthorized', 'curriculum_transition_forbidden'), 'revoked_actor_recovered_receipt')
                with database.connect() as c, c.transaction():
                    require(c.execute('SELECT count(*) FROM auth.sessions').fetchone() == (0,), 'auth_sessions_left_open')
                    require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone() == (0,), 'scope_capability_left_open')
                    require(core.comparison.baseline.digest(core.capture(c)) == catalogue_hash, 'candidate_catalogue_changed')
                docker, network, fixture_run = stack['docker'], stack['network'], stack['diagnostics'].run_id
            require(not docker('ps', '-aq', '--filter', 'label=haiedu.fixture-run=' + fixture_run), 'owned_container_survived')
            cleanup = docker('network', 'inspect', '--format', '{{.Name}}', network, check=False, return_result=True)
            require(cleanup.returncode == 1 and not cleanup.stdout.strip(), 'owned_network_survived')
        require(not scratch.exists(), 'temporary_bundle_survived')
        require(proof['runnerSources'] == hashes(), 'source_changed_during_run')
        require(all(hashlib.sha256((ROOT / p).read_bytes()).hexdigest() == h for p, h in proof['functionSources']['inputs'].items()), 'edge_source_changed_during_run')
        proof['ownedCleanupVerified'] = True; proof['runnerAndCandidateUnchangedDuringExecution'] = True
        proof['passed'] = True
        check('all actual Auth sessions and owned services/containers/network/bundles cleaned; frozen source and SQL catalogue remain unchanged')
    except Exception as error:
        proof['failureType'] = type(error).__name__
        (private / 'failure.txt').write_text(traceback.format_exc())
        print('FAIL local transition admin API; private diagnosis retained', flush=True)
    finally:
        proof['finishedAt'] = datetime.now(timezone.utc).isoformat()
        (output / 'result.json').write_text(json.dumps(proof, indent=2) + '\n')
    raise SystemExit(0 if proof['passed'] else 1)

if __name__ == '__main__': main()
