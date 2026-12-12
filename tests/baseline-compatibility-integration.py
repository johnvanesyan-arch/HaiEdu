#!/usr/bin/env python3
"""Actual local Auth/REST/Edge recognition exercise on a newly owned stack.

No DSN, project, existing container, token or activation plan is accepted. Only
the baseline, its ordered updates and the two explicit local candidate files
are installed. Fictional mapping acceptance exercises authorization; it is not
real human/SME review. Release swaps are disposable-fixture fault injection.
The original Diagnostic stays the original result; no mastery is transferred.
"""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import hmac
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import struct
import subprocess
import sys
import tempfile
from threading import Event
import time
import traceback
import urllib.error
import urllib.request
from uuid import UUID, uuid4

import psycopg
from psycopg import sql
from pglast import parse_sql
from pglast.ast import CreateFunctionStmt

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]
from fresh_update_bridge import load_plan, owned_database, capture, comparison
from fresh_baseline_stack import request
from staging_stack import seed_roles, service_runtime, EDGE_IMAGE
from staging_curriculum_revision import seed_revision_contexts, create_successor, add_fresh_learner

spec = importlib.util.spec_from_file_location('compatibility_reversal_helpers', ROOT / 'scripts/rehearse-curriculum-reversal.py')
reversal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reversal)
require, digest = reversal.require, reversal.digest

CANDIDATES = ('supabase/proposals/baseline-compatibility/schema.sql',
              'supabase/proposals/baseline-compatibility/consumers.sql')
RUNNER_FILES = ('tests/baseline-compatibility-integration.py',
    'scripts/rehearse-curriculum-reversal.py', 'scripts/build-baseline-compatibility-consumers.py',
    'scripts/fresh_update_bridge.py', 'scripts/build-staging-functions.mjs',
    'tests/fixtures/fresh_baseline_stack.py', 'tests/fixtures/bf16_maintenance_postgres.py',
    'tests/fixtures/staging_stack.py', 'tests/fixtures/staging_curriculum_revision.py',
    'tests/fixtures/staging_assessments.py', 'tests/fixtures/staging_curriculum.py',
    'tests/fixtures/staging-services.json', 'tests/fixtures/staging-gateway.ts',
    'tests/fixtures/staging-egress.js', *CANDIDATES)
MANAGEMENT = 'manage-baseline-compatibility'
ROUTES = frozenset((MANAGEMENT, 'start-learning-session', 'get-session-item',
                    'submit-answer', 'get-student-dashboard', 'get-mastery-check-status',
                    'get-unit-guides', 'manage-written-work', 'get-my-privacy'))
FICTIONAL_REASON = 'Synthetic isolated fixture only; real curriculum compatibility and human reviews remain deferred.'


def source_hashes():
    return {path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in RUNNER_FILES}


def candidate_sources():
    sources = [(path, (ROOT / path).read_text()) for path in CANDIDATES]
    for _, text in sources:
        require(bool(parse_sql(text)), 'empty_candidate_sql')
    require('private.scoped_chapter_baseline' in sources[1][1], 'candidate_consumers_missing')
    return sources


def call(base, stack, token, function, body):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', base), 'nonlocal_gateway')
    require(function in ROUTES, 'unreviewed_function')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(base + '/functions/v1/' + function, method='POST',
        headers={'apikey': stack['anonToken'], 'Authorization': 'Bearer ' + token,
                 'Content-Type': 'application/json'}, data=json.dumps(body).encode())
    try:
        response = opener.open(req, timeout=45)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, json.loads(response.read())


def manage(base, stack, token, action, payload, *, error=None, status=200):
    actual_status, response = call(base, stack, token, MANAGEMENT, {'action': action, 'payload': payload})
    require(actual_status == status, 'management_status_unexpected:' + action)
    if error is not None:
        require(response == {'error': error}, 'management_refusal_unexpected:' + action)
    else:
        require(isinstance(response, dict), 'management_response_invalid')
    return response


def claims(token):
    encoded = token.split('.')[1]
    return json.loads(base64.urlsafe_b64decode(encoded + '=' * (-len(encoded) % 4)))


def create_admin(database):
    account = {'role': 'content_admin', 'email': secrets.token_hex(12) + '@example.invalid',
               'password': secrets.token_urlsafe(30)}
    status, user = request(database.stack['auth'], 'POST', '/admin/users', {
        'email': account['email'], 'password': account['password'], 'email_confirm': True,
        'role': 'authenticated', 'user_metadata': {'display_name': 'Synthetic local compatibility administrator'}},
        database.stack['serviceToken'])
    require(status == 200 and user.get('id'), 'local_admin_creation_failed')
    account['id'] = user['id']
    # Initial fixture bootstrap, before signin/membership/application activity.
    # This follows seed_roles(pilot=True); it is not an account-role transition.
    with database.connect() as connection, connection.transaction():
        require(connection.execute('SELECT role::text,account_status FROM profiles WHERE id=%s',
                [account['id']]).fetchone() == ('student', 'active'), 'initial_admin_placeholder_invalid')
        require(connection.execute('SELECT count(*) FROM auth.sessions WHERE user_id=%s',
                [account['id']]).fetchone()[0] == 0, 'admin_already_active')
        connection.execute('DELETE FROM public.profiles WHERE id=%s', [account['id']])
        connection.execute("INSERT INTO public.profiles(id,role,display_name) VALUES (%s,'content_admin','Synthetic local compatibility administrator')", [account['id']])
    return account


def elevate_mfa(database, account, aal1):
    stack = database.stack
    require(claims(aal1).get('aal') == 'aal1', 'initial_auth_not_aal1')
    status, factor = request(stack['auth'], 'POST', '/factors', {
        'factor_type': 'totp', 'friendly_name': 'Synthetic compatibility TOTP',
        'issuer': 'HaiEdu isolated fixture'}, aal1)
    require(status == 200 and factor.get('id') and factor.get('totp', {}).get('secret'), 'local_totp_enrollment_failed')
    status, challenge = request(stack['auth'], 'POST', '/factors/' + factor['id'] + '/challenge', {}, aal1)
    require(status == 200 and challenge.get('id'), 'local_totp_challenge_failed')
    secret = factor['totp']['secret'].replace(' ', '').upper()
    secret = base64.b32decode(secret + '=' * (-len(secret) % 8))
    counter = struct.pack('>Q', int(time.time()) // 30)
    mac = hmac.new(secret, counter, hashlib.sha1).digest()
    offset = mac[-1] & 15
    code = str((struct.unpack('>I', mac[offset:offset + 4])[0] & 0x7fffffff) % 1000000).zfill(6)
    status, verified = request(stack['auth'], 'POST', '/factors/' + factor['id'] + '/verify',
        {'challenge_id': challenge['id'], 'code': code}, aal1)
    require(status == 200 and verified.get('access_token'), 'local_totp_verification_failed')
    token = verified['access_token']
    identity = claims(token)
    require(identity.get('aal') == 'aal2' and identity.get('sub') == account['id']
            and str(UUID(identity.get('session_id', ''))) == identity['session_id'], 'provider_mfa_claims_invalid')
    with database.connect() as connection:
        require(connection.execute("SELECT status FROM auth.mfa_factors WHERE id=%s AND user_id=%s",
                [factor['id'], account['id']]).fetchone() == ('verified',), 'provider_factor_not_verified')
        require(connection.execute('SELECT aal FROM auth.sessions WHERE id=%s AND user_id=%s',
                [identity['session_id'], account['id']]).fetchone() == ('aal2',), 'provider_session_not_aal2')
    return token


def catalogue_delta(before, after, sources):
    declared = {'.'.join(part.sval for part in raw.stmt.funcname)
                for _, text in sources for raw in parse_sql(text)
                if isinstance(raw.stmt, CreateFunctionStmt)}
    changes = {}
    for category in ('schemas', 'enums', 'defaultPrivileges'):
        require(before[category] == after[category], 'unexpected_catalogue_change:' + category)
    for category in ('relations', 'functions', 'triggers'):
        def key(row):
            return (row['schema'], row['name'], row.get('arguments', ''), row.get('table', ''))
        old = {key(row): row for row in before[category] or []}
        new = {key(row): row for row in after[category] or []}
        require(set(old) <= set(new), 'candidate_removed_catalogue_object')
        changed = {k for k in old if old[k] != new[k]}
        added = set(new) - set(old)
        if category == 'functions':
            require(all(k[0] + '.' + k[1] in declared for k in changed | added), 'undeclared_function_change')
            native = [k for k in old if k[:2] == ('private', 'scoped_chapter_baseline')]
            require(len(native) == 1 and old[native[0]] == new[native[0]], 'native_baseline_helper_changed')
        else:
            require(not changed, 'existing_catalogue_object_changed:' + category)
            require(len(added) == 3 and all(k[0] == 'private' and k[1].startswith('baseline_compatibility_')
                    for k in added), 'unexpected_added_catalogue_object:' + category)
        changes[category] = {'added': [list(k) for k in sorted(added)],
                             'changed': [list(k) for k in sorted(changed)]}
    return changes


def mapping_definition(database, old, new):
    with database.connect() as connection:
        outcomes = {str(r[0]) for r in connection.execute(
            'SELECT learning_outcome_id FROM curriculum_release_outcomes WHERE curriculum_release_id=%s', [old])}
        targets = [str(r[0]) for r in connection.execute(
            'SELECT learning_outcome_id FROM curriculum_release_outcomes WHERE curriculum_release_id=%s ORDER BY learning_outcome_id', [new])]
        skills = {str(r[0]) for r in connection.execute('SELECT skill_id FROM curriculum_release_skills WHERE curriculum_release_id=%s', [old])}
        skill_targets = [str(r[0]) for r in connection.execute('SELECT skill_id FROM curriculum_release_skills WHERE curriculum_release_id=%s ORDER BY skill_id', [new])]
        source_blueprints = [str(r[0]) for r in connection.execute(
            "SELECT id FROM assessment_blueprints WHERE curriculum_release_id=%s AND purpose='diagnostic' ORDER BY id", [old])]
    require(set(targets) <= outcomes and set(skill_targets) <= skills, 'unexpected_synthetic_identity_mapping')
    return {'purpose': 'baseline_prerequisite_only',
        'sourceBlueprintIds': source_blueprints,
        'comparisonReference': 'Synthetic fixture comparison only; no real content review or equivalence approval.',
        'outcomeMappings': [{'sourceOutcomeId': i, 'targetOutcomeId': i, 'reason': FICTIONAL_REASON} for i in targets],
        'skillMappings': [{'sourceSkillId': i, 'targetSkillId': i, 'reason': FICTIONAL_REASON} for i in skill_targets]}


def target_context(context, successor):
    return {**context, **{key: successor[key] for key in
            ('release', 'curriculumReleaseId', 'blueprints', 'itemIds', 'model', 'runtime', 'sourceDocument', 'reconciliation')}}


def expect_learning_refusal(base, stack, token, route, payload, code='chapter_diagnostic_required', status=409):
    actual, response = call(base, stack, token, route, payload)
    require(actual == status and response == {'error': code}, 'learning_refusal_unexpected:' + route)


def assert_no_target_learning(database, release):
    with database.connect() as connection:
        for table in ('learning_sessions', 'attempts', 'student_skill_mastery_by_release', 'chapter_mastery_states'):
            require(connection.execute('SELECT count(*) FROM public.' + table + ' WHERE curriculum_release_id=%s',
                    [release]).fetchone()[0] == 0, 'recognition_copied_target_learning:' + table)


def global_mastery_hash(database):
    with database.connect() as connection:
        return digest([row[0] for row in connection.execute(
            'SELECT to_jsonb(m) FROM public.student_skill_mastery m ORDER BY student_id,skill_id')])


def compatibility_state_hash(database):
    with database.connect() as connection:
        return digest({table: [row[0] for row in connection.execute(
            'SELECT to_jsonb(r) FROM private.' + table + ' r ORDER BY id')]
            for table in ('baseline_compatibility_versions', 'baseline_compatibility_mappings', 'baseline_compatibility_events')})


def wait_for_lock(observer, pid, blocker):
    deadline = time.monotonic() + 4
    while time.monotonic() < deadline:
        row = observer.execute('SELECT wait_event_type,pg_blocking_pids(pid) FROM pg_stat_activity WHERE pid=%s', [pid]).fetchone()
        if row and row[0] == 'Lock' and blocker in row[1]:
            return
        time.sleep(.02)
    raise RuntimeError('independent_writer_lock_wait_not_observed')


def revoker(database, actor, session, mapping, ready, state, *, rollback_success):
    """Invoke the real SQL RPC using the actual provider-verified MFA session.

    This race layer is an independent SQL connection, not an HTTP simulation.
    Successful test revocations always roll back. Failed statements are rolled
    back by the transaction context. No forged token/session/AAL is introduced.
    """
    try:
        with database.connect() as connection:
            state['pid'] = connection.info.backend_pid
            ready.set()
            response = None
            with connection.transaction():
                connection.execute("SET LOCAL lock_timeout='9s'")
                connection.execute("SET LOCAL statement_timeout='10s'")
                response = connection.execute('SELECT public.service_baseline_compatibility(%s,%s,%s,%s,%s::jsonb)',
                    [actor, session, 'aal2', 'revoke_mapping', json.dumps({'mappingId': mapping, 'reason': FICTIONAL_REASON})]).fetchone()[0]
                if rollback_success:
                    raise psycopg.Rollback()
            return {'response': response}
    except psycopg.Error as error:
        return {'sqlstate': error.sqlstate, 'error': error.diag.message_primary}
    finally:
        ready.set()


def exercise_lock_races(database, context, admin, aal2, mapping):
    before = compatibility_state_hash(database)
    identity = claims(aal2)
    actor_session = identity['session_id']
    require(identity['sub'] == admin['id'] and identity['aal'] == 'aal2', 'race_actor_not_actual_mfa_identity')
    with database.connect() as reader, database.connect() as observer:
        reader.execute('BEGIN')
        held = True
        try:
            selected = reader.execute('SELECT private.scoped_chapter_baseline(%s,%s,%s,%s)',
                [context['studentId'], context['release'], context['unit'], context['enrollment']]).fetchone()[0]
            require(str(selected) == mapping['source_session_id'], 'reader_did_not_lock_mapping')
            ready, state = Event(), {}
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending = pool.submit(revoker, database, admin['id'], actor_session, mapping['id'], ready, state, rollback_success=True)
                try:
                    require(ready.wait(2) and 'pid' in state, 'independent_writer_not_started')
                    wait_for_lock(observer, state['pid'], reader.info.backend_pid)
                finally:
                    reader.execute('ROLLBACK')
                    held = False
                result = pending.result(timeout=10)
            require(result.get('response', {}).get('mapping', {}).get('status') == 'revoked', 'waiting_revoker_did_not_complete')
        finally:
            if held:
                reader.execute('ROLLBACK')
    require(compatibility_state_hash(database) == before, 'rolled_back_revoker_changed_mapping_or_events')

    with database.connect() as holder, database.connect() as observer:
        original_expiry = observer.execute('SELECT not_after FROM auth.sessions WHERE id=%s AND user_id=%s',
                                          [actor_session, admin['id']]).fetchone()[0]
        holder.execute('BEGIN')
        held = True
        try:
            holder.execute("SELECT pg_advisory_xact_lock(hashtextextended('governed-mastery-form:'||%s::text,0))", [context['studentId']])
            require(observer.execute("UPDATE auth.sessions SET not_after=clock_timestamp()+interval '2 seconds' WHERE id=%s AND user_id=%s",
                                     [actor_session, admin['id']]).rowcount == 1, 'race_session_expiry_not_set')
            ready, state = Event(), {}
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending = pool.submit(revoker, database, admin['id'], actor_session, mapping['id'], ready, state, rollback_success=False)
                try:
                    require(ready.wait(2) and 'pid' in state, 'expiry_writer_not_started')
                    wait_for_lock(observer, state['pid'], holder.info.backend_pid)
                    require(observer.execute('SELECT clock_timestamp()<not_after FROM auth.sessions WHERE id=%s',
                                             [actor_session]).fetchone() == (True,), 'actor_expired_before_observed_wait')
                    deadline = time.monotonic() + 4
                    while observer.execute('SELECT clock_timestamp()>=not_after FROM auth.sessions WHERE id=%s',
                                           [actor_session]).fetchone() != (True,):
                        require(time.monotonic() < deadline, 'expiry_wait_deadline_exceeded')
                        time.sleep(.02)
                finally:
                    holder.execute('ROLLBACK')
                    held = False
                result = pending.result(timeout=10)
            require(result == {'sqlstate': 'P0001', 'error': 'baseline_compatibility_forbidden'}, 'expired_waiting_actor_not_refused')
        finally:
            if held:
                holder.execute('ROLLBACK')
            # Restore only this owned real provider session after the writer
            # has left its transaction; never alter token claims or assurance.
            require(observer.execute('UPDATE auth.sessions SET not_after=%s WHERE id=%s AND user_id=%s',
                                     [original_expiry, actor_session, admin['id']]).rowcount == 1, 'race_session_expiry_not_restored')
    require(compatibility_state_hash(database) == before, 'expired_revoker_changed_mapping_or_events')
    return {'layer': 'independent SQL connections using actual provider MFA session',
            'readerBlocksRevocationUntilRelease': True, 'successfulProbeRolledBack': True,
            'learnerAdvisoryWaitObservedBeforeExpiry': True, 'postWaitExpiredActorRefused': True,
            'mappingVersionEventsUnchanged': True, 'originalSessionExpiryRestored': True}


def seed_supplementary_consumers(database, context, admin, aal2):
    """Intact-constraint fictional guide and writing fixture, not real review."""
    task, material = str(uuid4()), str(uuid4())
    definition = {'schemaVersion': 'extended-text-v1', 'title': 'Synthetic compatibility writing',
        'prompt': 'Describe a fictional classroom object and explain your choice.', 'locale': 'en',
        'minWords': 5, 'maxWords': 100, 'wordCountConvention': 'unicode-whitespace-v1',
        'baselineRequired': True, 'assistance': {'spellcheck': False, 'platformHints': False},
        'source': {'kind': 'synthetic-fixture'}, 'outcomes': ['synthetic-description'],
        'criteria': [{'key': key, 'label': key.title(), 'descriptors': ['No evidence', 'Limited', 'Mostly meets', 'Meets']}
                     for key in ('task', 'clarity')]}
    with database.connect() as connection, connection.transaction():
        connection.execute('''INSERT INTO public.written_task_versions(id,task_key,version_no,subject_program_id,
          curriculum_release_id,unit_id,definition,status,reviewed_by,reviewed_at,review_evidence)
          VALUES (%s,'synthetic-compatibility-writing',1,%s,%s,%s,%s::jsonb,'approved',%s,now(),%s::jsonb)''',
          [task, context['programme'], context['release'], context['unit'], json.dumps(definition), admin['id'],
           json.dumps({'synthetic': True, 'qaPassed': True, 'reviewReference': FICTIONAL_REASON,
                       'sourceComparisonReference': 'Generated technical fixture only'})])
        skill_code = connection.execute('SELECT skill_code_snapshot FROM public.curriculum_release_skills WHERE curriculum_release_id=%s ORDER BY skill_id LIMIT 1',
                                        [context['release']]).fetchone()[0]
        guide = {'schemaVersion': 'teaching-guide-v1', 'title': 'Synthetic guide', 'text': 'Synthetic explanation',
                 'workedExample': 'Synthetic example', 'locale': 'en', 'source': {'fixture': True}, 'outcomes': [skill_code]}
        fingerprint = connection.execute('''INSERT INTO public.unit_material_versions(id,subject_program_id,curriculum_release_id,unit_id,
          material_key,kind,version_no,sequence_order,definition,review_package,fingerprint)
          VALUES (%s,%s,%s,%s,'synthetic-compatibility-guide','guide',1,1,%s::jsonb,%s::jsonb,'') RETURNING fingerprint''',
          [material, context['programme'], context['release'], context['unit'], json.dumps(guide),
           json.dumps({'sourceReference': 'Synthetic local fixture only', 'comparisonReference': FICTIONAL_REASON})]).fetchone()[0]
        payload = json.dumps({'id': material, 'fingerprint': fingerprint})
        for action in ('qa', 'approve'):
            connection.execute('SELECT public.service_unit_materials(%s,%s,%s,%s,%s::jsonb)',
                               [admin['id'], claims(aal2)['session_id'], 'aal2', action, payload])
    return {'taskId': task, 'guideId': material}


def written(base, stack, token, context, action, payload=None):
    return call(base, stack, token, 'manage-written-work', {
        'action': action, 'context': reversal.selection(context), 'payload': payload or {}})


def application_rows_hash(database):
    with database.connect() as connection, connection.transaction():
        connection.execute("SET LOCAL timezone='UTC'")
        tables = connection.execute("""SELECT n.nspname,c.relname FROM pg_class c
            JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private')
            AND c.relkind='r' ORDER BY 1,2""").fetchall()
        return digest({schema + '.' + table: [row[0] for row in connection.execute(
            sql.SQL('SELECT to_jsonb(r) FROM {} r ORDER BY to_jsonb(r)::text').format(sql.Identifier(schema, table)))]
            for schema, table in tables})


def exercise_privacy_cascade(database, student, mapping):
    before = application_rows_hash(database)
    outcome = {'persistentDeletion': False}
    try:
        with database.connect() as connection, connection.transaction():
            connection.execute("SET LOCAL lock_timeout='5s'")
            connection.execute("SET LOCAL statement_timeout='10s'")
            require(connection.execute('DELETE FROM public.profiles WHERE id=%s', [student]).rowcount == 1, 'source_profile_not_deleted_in_probe')
            require(connection.execute('SELECT count(*) FROM private.baseline_compatibility_mappings WHERE id=%s',
                                       [mapping['id']]).fetchone() == (0,), 'profile_cascade_left_mapping')
            require(connection.execute('SELECT count(*) FROM private.baseline_compatibility_events WHERE mapping_id=%s',
                                       [mapping['id']]).fetchone() == (0,), 'profile_cascade_left_mapping_events')
            require(connection.execute('SELECT count(*) FROM private.baseline_compatibility_versions WHERE id=%s',
                                       [mapping['version_id']]).fetchone() == (1,), 'profile_cascade_deleted_version_contract')
            outcome['mappingAndLinkedEventsCascadedInsideTransaction'] = True
            raise psycopg.Rollback()
    except psycopg.Error as error:
        require(error.sqlstate in ('P0001', '23503', '23514'), 'unexpected_profile_deletion_probe_error')
        primary = error.diag.message_primary or ''
        outcome.update({'blockedByExistingGuard': True, 'sqlstate': error.sqlstate,
                        'guardCode': primary if re.fullmatch(r'[a-z_]{3,100}', primary) else 'existing_constraint'})
        for key, value in (('schema', error.diag.schema_name), ('table', error.diag.table_name),
                           ('constraint', error.diag.constraint_name)):
            if value and re.fullmatch(r'[a-z_][a-z0-9_]{0,150}', value):
                outcome[key] = value  # Catalogue identifiers only; never error detail/row values.
    require(application_rows_hash(database) == before, 'rolled_back_profile_probe_changed_application_rows')
    outcome['allApplicationRowsRestoredSha256'] = before
    return outcome


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path)
    parser.add_argument('--validate-only', action='store_true', help='parse candidates and compile contract without starting services')
    args = parser.parse_args()
    sources = candidate_sources()  # Parse both candidates before any owned service.
    if args.validate_only:
        print('Validated both local candidate SQL files; no services started.')
        return
    require(args.evidence_dir is not None, 'evidence_directory_required')
    output = args.evidence_dir.resolve()
    os.umask(0o077)
    output.mkdir(parents=True, exist_ok=True)
    private = output / 'private-diagnostics'
    private.mkdir(exist_ok=True)
    run = secrets.token_hex(12)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    proof = {'schemaVersion': 1, 'runId': run, 'sourceCommit': source, 'passed': False,
        'startedAt': datetime.now(timezone.utc).isoformat(), 'productionTouched': False,
        'hostedTestTouched': False, 'githubActionsTriggered': False, 'productionQaDispatched': False,
        'humanReview': 'deferred', 'browserAcceptance': 'not run',
        'boundary': 'Actual owned local Auth/REST/Edge candidate only. Fictional acceptance and direct release swaps do not approve real curriculum compatibility or production promotion.',
        'checks': [], 'runnerSources': source_hashes()}
    def check(name):
        proof['checks'].append({'name': name, 'passed': True})
        print('PASS ' + name, flush=True)
    try:
        require(all(hashlib.sha256(text.encode()).hexdigest() == proof['runnerSources'][path]
                    for path, text in sources), 'candidate_changed_after_parse')
        subprocess.run([sys.executable, 'scripts/build-baseline-compatibility-consumers.py', '--check'], cwd=ROOT, check=True)
        plan = load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-compatibility-') as temporary:
            scratch = Path(temporary)
            bundle = scratch / 'functions'
            subprocess.run(['node', 'scripts/build-staging-functions.mjs', str(bundle)], cwd=ROOT, check=True)
            functions = json.loads((bundle / 'source-manifest.json').read_text())
            require(any(row['name'] == MANAGEMENT for row in functions), 'management_route_not_registered')
            proof['functionSources'] = {'manifestSha256': digest(functions), 'bundles': [
                {k: v for k, v in row.items() if k != 'inputs'} for row in functions],
                'inputs': dict(sorted({k: v for row in functions for k, v in row['inputs'].items()}.items()))}
            with owned_database(plan, private, staging_gateway=True) as database:
                stack = database.stack
                proof['componentImages'] = {**stack['images'], 'database': stack['image'], 'edge': EDGE_IMAGE}
                proof['forwardUpdates'] = database.apply(plan)
                with database.connect() as connection, connection.transaction():
                    before_catalogue = capture(connection)
                    require(comparison.baseline.digest(before_catalogue) == plan['headCatalogueSha256'], 'starting_catalogue_not_plan_head')
                    connection.execute("SET LOCAL lock_timeout='5s'")
                    connection.execute("SET LOCAL statement_timeout='60s'")
                    for _, text in sources:
                        connection.execute(text)
                    connection.execute("NOTIFY pgrst,'reload schema'")
                    after_catalogue = capture(connection)
                    proof['candidateCatalogueDelta'] = catalogue_delta(before_catalogue, after_catalogue, sources)
                    candidate_catalogue_hash = comparison.baseline.digest(after_catalogue)
                    proof['candidateCatalogueSha256'] = candidate_catalogue_hash
                check('only explicit candidate schema/consumers installed atomically over the four-update head; native helper preserved')
                fixture = seed_roles(database, assessment_files=True)
                setup = seed_revision_contexts(database, fixture)
                contexts = setup['contexts']
                successor = create_successor(database, contexts[0])
                old, new = setup['oldRelease'], successor['release']
                targets = [target_context(context, successor) for context in contexts]
                admin = create_admin(database)
                with service_runtime(database, bundle, run, source, private) as base:
                    tokens = {a['id']: reversal.signin(stack, a) for a in fixture['accounts']}
                    aal1 = reversal.signin(stack, admin)
                    aal2 = elevate_mfa(database, admin, aal1)
                    tokens[admin['id']] = aal2
                    supplementary = seed_supplementary_consumers(database, targets[0], admin, aal2)
                    for account in fixture['accounts']:
                        manage(base, stack, tokens[account['id']], 'preview', {},
                               error='baseline_compatibility_forbidden', status=403)
                    saved = {c['studentId']: reversal.saved_work(base, stack, tokens[c['studentId']], c) for c in contexts}
                    scope = {'sourceReleaseId': old, 'targetReleaseId': new, 'unitId': setup['unit']}
                    preview = manage(base, stack, aal1, 'preview', scope)
                    require(preview.get('carriesMastery') is False and preview.get('productionPromotionAllowed') is False,
                            'preview_overclaims_authority')
                    create_payload = {**scope,
                        'sourceFingerprint': preview['sourceFingerprint'], 'targetFingerprint': preview['targetFingerprint'],
                        'definition': mapping_definition(database, old, new), 'reason': FICTIONAL_REASON}
                    manage(base, stack, aal1, 'create', {**create_payload, 'targetFingerprint': '0' * 64},
                           error='baseline_compatibility_stale', status=409)
                    version = manage(base, stack, aal1, 'create', create_payload)['version']
                    decision = {'versionId': version['id'], 'fingerprint': version['fingerprint'], 'reason': FICTIONAL_REASON}
                    manage(base, stack, aal1, 'accept', {**decision, 'decisionReference': FICTIONAL_REASON},
                           error='baseline_compatibility_mfa_required', status=403)
                    with database.connect() as connection:
                        skill_id, old_name = connection.execute('SELECT skill_id,name_hy_snapshot FROM public.curriculum_release_skills WHERE curriculum_release_id=%s ORDER BY skill_id LIMIT 1', [new]).fetchone()
                        connection.execute("UPDATE public.curriculum_release_skills SET name_hy_snapshot='Synthetic draft drift probe' WHERE curriculum_release_id=%s AND skill_id=%s", [new, skill_id])
                    try:
                        manage(base, stack, aal1, 'qualify', decision, error='baseline_compatibility_stale', status=409)
                    finally:
                        with database.connect() as connection:
                            connection.execute('UPDATE public.curriculum_release_skills SET name_hy_snapshot=%s WHERE curriculum_release_id=%s AND skill_id=%s', [old_name, new, skill_id])
                    reversal.sql_refused(database, "UPDATE public.curriculum_release_skills SET name_hy_snapshot='Synthetic forbidden source drift' WHERE curriculum_release_id=%s",
                                         [old], 'snapshot_is_immutable')
                    qualified = manage(base, stack, aal1, 'qualify', decision)['version']
                    require(qualified['status'] == 'qualified' and qualified['qualification']['semanticApproval'] is False,
                            'qualification_claims_semantic_review')
                    accepted = manage(base, stack, aal2, 'accept', {**decision, 'decisionReference': FICTIONAL_REASON})['version']
                    require(accepted['status'] == 'accepted', 'fictional_version_not_accepted')
                    proof['mfa'] = {'actualProviderEnrollmentChallengeVerification': True, 'aal': 'aal2',
                                    'factorVerified': True, 'fictionalAcceptanceOnly': True}
                    check('ordinary roles denied; real content administrator TOTP aal2 required; technical qualification does not claim semantic review')
                    check('stale submitted fingerprints and actual draft-target snapshot drift block qualification; published source snapshot edits are refused')
                    first, other = contexts
                    first_target, other_target = targets
                    first_token = tokens[first['studentId']]
                    grant = {**decision, 'studentId': first['studentId'], 'enrollmentId': first['enrollment'],
                             'sourceSessionId': saved[first['studentId']]['baseline']}
                    manage(base, stack, aal1, 'grant', grant, error='baseline_compatibility_mfa_required', status=403)
                    # Target must be active before the service inspects open work.
                    # Temporarily switch, prove refusal through Edge, then restore
                    # R1 so its actual unfinished Practice can be completed.
                    with database.connect() as connection, connection.transaction():
                        reversal.swap(connection, old, new)
                    manage(base, stack, aal2, 'grant', grant, error='baseline_compatibility_open_work', status=409)
                    with database.connect() as connection, connection.transaction():
                        reversal.swap(connection, new, old)
                    for context in contexts:
                        work = saved[context['studentId']]
                        reversal.answer(base, stack, tokens[context['studentId']], work['practice'])
                        require(reversal.item(base, stack, tokens[context['studentId']], work['practice']).get('complete'),
                                'original_practice_not_completed')
                    status, original_dashboard = call(base, stack, first_token, 'get-student-dashboard', reversal.selection(first))
                    require(status == 200 and original_dashboard['baseline']['id'] == grant['sourceSessionId'], 'original_baseline_snapshot_missing')
                    original_baseline = original_dashboard['baseline']
                    original_before = reversal.rows_for_release(database, old)
                    control_before = reversal.rows_for_release(database, setup['control']['release'])
                    with database.connect() as connection, connection.transaction():
                        reversal.swap(connection, old, new)
                    reversal.assert_claim(database, setup['unit'], new)
                    check('mapping refuses actual unfinished original work; original Practice completes under R1 before final local cutover')
                    for target in targets:
                        expect_learning_refusal(base, stack, tokens[target['studentId']], 'start-learning-session',
                                                {**reversal.selection(target), 'mode': 'practice'})
                    expect_learning_refusal(base, stack, first_token, 'start-learning-session',
                        {**reversal.selection(first_target), 'mode': 'diagnostic'}, code='learning_context_unavailable', status=403)
                    for wrong in (
                        {**grant, 'enrollmentId': other['enrollment']},
                        {**grant, 'studentId': other['studentId']},
                    ):
                        manage(base, stack, aal2, 'grant', wrong, error='baseline_compatibility_scope_invalid', status=403)
                    for wrong in (
                        {**grant, 'sourceSessionId': saved[other['studentId']]['baseline']},
                        {**grant, 'sourceSessionId': saved[first['studentId']]['practice']},
                        {**grant, 'sourceSessionId': str(uuid4())},
                        {**grant, 'studentId': other['studentId'], 'enrollmentId': other['enrollment']},
                    ):
                        manage(base, stack, aal2, 'grant', wrong, error='baseline_compatibility_source_unavailable', status=403)
                    check('unmapped successor learning and cross-school/learner/non-diagnostic/missing source substitutions are denied')
                    target_before = reversal.rows_for_release(database, new)
                    global_mastery_before_grant = global_mastery_hash(database)
                    granted = manage(base, stack, aal2, 'grant', grant)
                    mapping = granted['mapping']
                    require(mapping['source_session_id'] == grant['sourceSessionId'] and mapping['enrollment_id'] == first['enrollment']
                            and granted['scope'] == 'baseline_prerequisite_only' and granted['carriesMastery'] is False
                            and granted['productionPromotionAllowed'] is False, 'mapping_scope_invalid')
                    assert_no_target_learning(database, new)
                    require(reversal.rows_for_release(database, new) == target_before, 'grant_wrote_target_learning')
                    require(global_mastery_hash(database) == global_mastery_before_grant, 'grant_changed_global_mastery')
                    require(reversal.rows_for_release(database, old) == original_before, 'grant_changed_original_evidence')
                    diagnostic_status, diagnostic = call(base, stack, first_token, 'start-learning-session',
                        {**reversal.selection(first_target), 'mode': 'diagnostic'})
                    require(diagnostic_status == 200 and diagnostic.get('diagnosticCompleted') is True
                            and diagnostic.get('baselineSessionId') == grant['sourceSessionId'], 'original_baseline_not_returned')
                    recognition = diagnostic.get('baselineRecognition')
                    require(recognition and recognition['mappingId'] == mapping['id'] and recognition['sourceReleaseId'] == old
                            and recognition['targetReleaseId'] == new and recognition['carriesMastery'] is False,
                            'diagnostic_recognition_missing')
                    status, dashboard = call(base, stack, first_token, 'get-student-dashboard', reversal.selection(first_target))
                    require(status == 200 and dashboard['baseline'] == original_baseline
                            and dashboard['baseline']['curriculumReleaseId'] == old
                            and dashboard['baselineRecognition'] == recognition and dashboard['practiceAccess']['unlocked'],
                            'dashboard_original_baseline_provenance_invalid')
                    assert_no_target_learning(database, new)
                    check('recognition alone creates no target diagnostic/mastery/answers; API returns original baseline and explicit source→target provenance')
                    status, guides = call(base, stack, first_token, 'get-unit-guides', reversal.selection(first_target))
                    require(status == 200 and guides['availability'] == 'available'
                            and [g['id'] for g in guides['guides']] == [supplementary['guideId']], 'mapped_guide_unavailable')
                    status, tasks = written(base, stack, first_token, first_target, 'tasks')
                    require(status == 200 and len(tasks['tasks']) == 1
                            and tasks['tasks'][0]['id'] == supplementary['taskId']
                            and tasks['tasks'][0]['baselineRequired'] is True
                            and tasks['tasks'][0]['baselineCompleted'] is True, 'mapped_written_tasks_baseline_missing')
                    status, opened = written(base, stack, first_token, first_target, 'open', {'taskId': supplementary['taskId']})
                    require(status == 200 and opened['work'] is None and opened['baselineCompleted'] is True, 'mapped_written_open_invalid')
                    status, written_saved = written(base, stack, first_token, first_target, 'save', {
                        'taskId': supplementary['taskId'], 'expectedRevision': 0, 'text': 'Synthetic local writing draft only.'})
                    require(status == 200 and written_saved['work']['revision'] == 1
                            and written_saved['baselineCompleted'] is True, 'mapped_written_save_denied')
                    status, other_guides = call(base, stack, tokens[other['studentId']], 'get-unit-guides', reversal.selection(other_target))
                    require(status == 200 and other_guides['availability'] == 'diagnostic_required'
                            and other_guides['guides'] == [], 'unmapped_school_received_guide')
                    status, other_save = written(base, stack, tokens[other['studentId']], other_target, 'save', {
                        'taskId': supplementary['taskId'], 'expectedRevision': 0, 'text': 'Synthetic forbidden unmapped draft.'})
                    require(status == 403 and other_save == {'error': 'chapter_diagnostic_required'}, 'unmapped_school_written_save_allowed')
                    check('mapped guide and baseline-required writing tasks/open/save work through actual Edge; other school stays blocked')
                    inventories = {}
                    for context, expected in ((first, 1), (other, 0)):
                        status, privacy = call(base, stack, tokens[context['studentId']], 'get-my-privacy', {'userId': other['studentId']})
                        require(status == 200 and privacy['account']['id'] == context['studentId'], 'privacy_identity_not_derived_from_auth')
                        inventory = privacy['dataInventory']['baselineCompatibility']
                        require(inventory == {'baselineCompatibilityMappings': expected, 'compatibilityVersionsAuthored': 0,
                                              'compatibilityDecisions': 0}, 'privacy_inventory_crosses_learner_boundary')
                        inventories['mapped' if expected else 'unmapped'] = inventory
                    for token in (first_token, aal2):
                        status, _ = request(stack['rest'], 'POST', '/rpc/service_baseline_compatibility_privacy_counts',
                                            {'p_user_id': other['studentId']}, token)
                        require(status in (401, 403), 'ordinary_direct_privacy_rpc_allowed')
                    proof['selfPrivacy'] = inventories
                    proof['privacyCascade'] = exercise_privacy_cascade(database, first['studentId'], mapping)
                    if proof['privacyCascade'].get('blockedByExistingGuard'):
                        check('self-privacy counts stay isolated; existing guard blocks rollback-only profile deletion and all application rows remain exact')
                    else:
                        check('self-privacy counts stay isolated; rollback-only source profile deletion cascades mapping/events and restores all application rows')
                    with database.connect() as connection:
                        for role in ('anon', 'authenticated', 'service_role'):
                            for table in ('baseline_compatibility_versions', 'baseline_compatibility_mappings', 'baseline_compatibility_events'):
                                for privilege in ('SELECT', 'INSERT', 'UPDATE', 'DELETE'):
                                    require(connection.execute('SELECT has_table_privilege(%s,%s,%s)',
                                        [role, 'private.' + table, privilege]).fetchone() == (False,), 'ordinary_compatibility_table_access')
                    status, _ = request(stack['rest'], 'POST', '/rpc/service_baseline_compatibility', {
                        'p_actor_id': admin['id'], 'p_auth_session_id': claims(aal2)['session_id'], 'p_aal': 'aal2',
                        'p_action': 'preview', 'p_payload': scope}, aal2)
                    require(status in (401, 403), 'authenticated_direct_rpc_not_denied')
                    check('private mapping tables deny ordinary/service table access; authenticated direct RPC cannot impersonate Edge service authority')
                    practice = reversal.launch(base, stack, first_token, first_target, 'practice')['session']['id']
                    idempotence_before = compatibility_state_hash(database)
                    duplicate = manage(base, stack, aal2, 'grant', grant)
                    require(duplicate.get('idempotent') is True and duplicate['mapping']['id'] == mapping['id']
                            and compatibility_state_hash(database) == idempotence_before, 'duplicate_grant_changes_active_mapping_or_audit')
                    replay = reversal.answer(base, stack, first_token, practice)
                    pending = reversal.item(base, stack, first_token, practice)
                    pending_payload = reversal.answer_payload(practice, pending)
                    target_learning_before_revoke = reversal.rows_for_release(database, new)
                    proof['lockingRaces'] = exercise_lock_races(database, first_target, admin, aal2, mapping)
                    require(reversal.rows_for_release(database, new) == target_learning_before_revoke
                            and reversal.rows_for_release(database, old) == original_before, 'lock_races_changed_learning_evidence')
                    check('duplicate grant after Practice start is idempotent; independent lock waits serialize revocation and reject actual MFA actor expiry after waiting')
                    revoke = manage(base, stack, aal2, 'revoke_mapping', {'mappingId': mapping['id'], 'reason': FICTIONAL_REASON})
                    require(revoke['mapping']['status'] == 'revoked', 'mapping_not_revoked')
                    for route, payload in (
                        ('get-session-item', {'sessionId': practice}),
                        ('start-learning-session', {**reversal.selection(first_target), 'mode': 'practice'}),
                        ('submit-answer', pending_payload),
                        ('submit-answer', replay),
                        ('get-mastery-check-status', {'sessionId': practice}),
                    ):
                        expect_learning_refusal(base, stack, first_token, route, payload)
                    status, denied_guides = call(base, stack, first_token, 'get-unit-guides', reversal.selection(first_target))
                    require(status == 200 and denied_guides['availability'] == 'diagnostic_required'
                            and denied_guides['guides'] == [], 'revoked_mapping_still_serves_guides')
                    for action in ('tasks', 'open'):
                        status, view = written(base, stack, first_token, first_target, action,
                                               {'taskId': supplementary['taskId']} if action == 'open' else {})
                        require(status == 200 and (view['tasks'][0]['baselineCompleted'] if action == 'tasks'
                                else view['baselineCompleted']) is False, 'revoked_written_read_misstates_baseline')
                    status, denied_save = written(base, stack, first_token, first_target, 'save', {
                        'taskId': supplementary['taskId'], 'expectedRevision': 1, 'text': 'Synthetic forbidden post-revocation edit.'})
                    require(status == 403 and denied_save == {'error': 'chapter_diagnostic_required'}, 'revoked_mapping_still_saves_writing')
                    require(reversal.rows_for_release(database, new) == target_learning_before_revoke, 'revocation_or_denials_changed_target_history')
                    require(reversal.rows_for_release(database, old) == original_before, 'recognition_learning_or_revocation_changed_original_history')
                    expect_learning_refusal(base, stack, tokens[other['studentId']], 'start-learning-session',
                                            {**reversal.selection(other_target), 'mode': 'practice'})
                    check('mapped Practice works; revocation immediately denies serve/resume/new answer/replay/status while preserving both release histories and school-B isolation')
                    check('revocation hides guides, reports no recognized baseline in writing reads and refuses draft edits without changing saved work')
                    version_revoked = manage(base, stack, aal2, 'revoke_version', decision)
                    require(version_revoked['version']['status'] == 'revoked', 'version_not_revoked')
                    duplicate_revoke = manage(base, stack, aal2, 'revoke_version', decision)
                    require(duplicate_revoke.get('idempotent') is True, 'version_revocation_not_idempotent')
                    manage(base, stack, aal2, 'grant', grant, error='baseline_compatibility_decision_required', status=409)
                    check('version revocation is idempotent and prevents a new grant; real curriculum approval remains deferred')
                    fresh_account, fresh_context = add_fresh_learner(database, fixture, other_target)
                    fresh_token = reversal.signin(stack, fresh_account)
                    tokens[fresh_account['id']] = fresh_token
                    native = reversal.saved_work(base, stack, fresh_token, fresh_context)
                    status, native_dashboard = call(base, stack, fresh_token, 'get-student-dashboard', reversal.selection(fresh_context))
                    require(status == 200 and native_dashboard['baseline']['id'] == native['baseline']
                            and native_dashboard['baseline']['curriculumReleaseId'] == new
                            and native_dashboard.get('baselineRecognition') is None, 'native_successor_baseline_changed')
                    require(reversal.rows_for_release(database, old) == original_before
                            and reversal.rows_for_release(database, setup['control']['release']) == control_before,
                            'native_successor_learning_changed_original_or_control')
                    check('fresh school-B learner still uses a native R2 diagnostic/practice with no recognition; source/control content/results/mastery stay byte-equivalent')
                    proof['learningEvidence'] = {'originalReleaseRowsSha256': digest(original_before),
                        'originalBaselineApiJsonSha256': digest(original_baseline),
                        'globalMasteryBeforeAndAfterGrantSha256': global_mastery_before_grant,
                        'originalBaselineSourceFingerprint': mapping['source_evidence_fingerprint'],
                        'recognitionOnlyTargetRowsSha256': digest(target_before),
                        'revokedTargetLearningRowsSha256': digest(target_learning_before_revoke),
                        'controlReleaseRowsSha256': digest(control_before),
                        'originalBaselines': 2, 'recognizedLearners': 1, 'unmappedSchools': 1,
                        'nativeSuccessorLearners': 1, 'recognitionCreatesMastery': False}
                    for token in tokens.values():
                        status, _ = request(stack['auth'], 'POST', '/logout?scope=global', token=token)
                        require(status in (200, 204), 'local_logout_failed')
                with database.connect() as connection, connection.transaction():
                    require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()[0] == 0, 'auth_sessions_left_open')
                    require(comparison.baseline.digest(capture(connection)) == candidate_catalogue_hash, 'candidate_catalogue_changed_during_run')
                    proof['auditEvents'] = dict(connection.execute('SELECT event,count(*) FROM private.baseline_compatibility_events GROUP BY event').fetchall())
                    require(proof['auditEvents'] == {'created': 1, 'qualified': 1, 'accepted': 1, 'granted': 1,
                                                   'mapping_revoked': 1, 'version_revoked': 1}, 'unexpected_mapping_audit_events')
                    proof['learningInventory'] = {'sessions': connection.execute('SELECT count(*) FROM public.learning_sessions').fetchone()[0],
                                                  'answers': connection.execute('SELECT count(*) FROM public.attempts').fetchone()[0]}
                docker, network, fixture_run = stack['docker'], stack['network'], stack['diagnostics'].run_id
            require(not docker('ps', '-aq', '--filter', 'label=haiedu.fixture-run=' + fixture_run), 'owned_container_survived')
            result = docker('network', 'inspect', '--format', '{{.Name}}', network, check=False, return_result=True)
            require(result.returncode == 1 and not result.stdout.strip()
                    and ('no such network' in result.stderr.lower() or 'not found' in result.stderr.lower()), 'network_cleanup_unverified')
        require(not scratch.exists(), 'temporary_bundle_survived')
        require(proof['runnerSources'] == source_hashes(), 'runner_or_candidate_changed_during_execution')
        require(all(hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == value
                    for path, value in proof['functionSources']['inputs'].items()), 'edge_input_changed_during_execution')
        proof['runnerAndCandidateUnchangedDuringExecution'] = True
        proof['ownedCleanupVerified'] = True
        check('candidate catalogue stable; all real Auth sessions closed; owned containers/network and temporary bundles removed')
        proof['passed'] = True
    except Exception as error:
        proof['failureType'] = type(error).__name__
        (private / 'failure.txt').write_text(traceback.format_exc())
        print('FAIL local baseline compatibility; private diagnosis retained', flush=True)
    finally:
        proof['finishedAt'] = datetime.now(timezone.utc).isoformat()
        (output / 'result.json').write_text(json.dumps(proof, indent=2) + '\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__ == '__main__':
    main()
