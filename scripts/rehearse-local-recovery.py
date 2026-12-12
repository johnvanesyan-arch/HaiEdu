#!/usr/bin/env python3
"""Destroy and restore a newly owned fictional DB + file-Storage stack.

Accepts only an evidence directory, never a DSN, existing container, project,
credential, or backup. This is a local rehearsal, not a hosted recovery tool.
"""
import argparse
from collections import Counter
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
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

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests/fixtures'))
from fresh_update_bridge import load_plan, owned_database, capture, comparison, _OwnedDatabase
from fresh_baseline_stack import component_stack, request, wait_for
from staging_stack import seed_roles, service_runtime, EDGE_IMAGE
from local_recovery_archive import seal_packet, validate_packet, inspect_storage_tar

SCHEMAS = ('public', 'private', 'auth', 'storage', 'extensions', 'cron',
           'haiedu_local_updates', 'haiedu_recovery_probe')
CATALOGUE = (ROOT / 'scripts/sql/fresh-baseline-catalogue.sql').read_text().replace(
    "'public','private'", ','.join("'" + n + "'" for n in SCHEMAS))
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def require_absent(stack, kind, name):
    """Unknown inspection failures must never count as destroyed resources."""
    require(kind in ('network', 'volume'), 'invalid_resource_kind')
    result = stack['docker'](kind, 'inspect', '--format', '{{.Name}}', name,
                             check=False, return_result=True)
    error = result.stderr.lower().strip()
    explicit = ('no such ' + kind) in error or (kind + ' ' + name + ' not found') in error
    require(result.returncode == 1 and not result.stdout.strip() and explicit,
            'resource_still_present_or_absence_unverified')


def docker_binary(args, *, output=None, input_file=None):
    """Never decode a PostgreSQL dump or tar stream as text."""
    env = os.environ.copy()
    for key in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'):
        env.pop(key, None)
    with tempfile.TemporaryFile() as errors:
        result = subprocess.run(DOCKER + args, env=env, stdin=input_file,
                                stdout=output or subprocess.DEVNULL, stderr=errors, timeout=120)
    require(result.returncode == 0, 'owned_binary_copy_failed')


def owned(stack):
    """Check exact run, mounts and loopback mappings before local mutation."""
    name, run = stack['container'], stack['diagnostics'].run_id
    require(re.fullmatch(r'haiedu-bf16-maintenance-[a-f0-9]{12}', name), 'unowned_database')
    require(stack['network'] == name, 'unowned_network')
    network = json.loads(stack['docker']('network', 'inspect', name))[0]
    require(network['Labels'].get('haiedu.fixture-run') == run, 'network_run_changed')
    expected = [name] + [name + '-bf20-' + k for k in ('mail', 'auth', 'storage', 'rest')]
    actual = {v['Name'] for v in network['Containers'].values()}
    require(actual <= set(expected), 'unexpected_network_member')
    for container in expected:
        settings = json.loads(stack['docker']('inspect', container))[0]
        labels = settings['Config']['Labels']
        require(labels.get('haiedu.fixture-run') == run, 'container_run_changed')
        require(labels.get('haiedu.fixture') == ('bf16-maintenance' if container == name else 'bf20-baseline'),
                'container_owner_changed')
        require(set(settings['NetworkSettings']['Networks']) == {name}, 'container_network_changed')
        kind = container.rsplit('-bf20-', 1)[-1]
        require(settings['Config']['Image'] == (stack['image'] if container == name else stack['images'][kind]),
                'container_image_changed')
        require(all(p['HostIp'] == '127.0.0.1' for ports in (settings['NetworkSettings'].get('Ports') or {}).values()
                    for p in ports or []), 'nonloopback_binding')
        require(all(p['HostIp'] == '127.0.0.1' for ports in (settings['HostConfig'].get('PortBindings') or {}).values()
                    for p in ports or []), 'nonloopback_configured_binding')
        if settings['State']['Running']:
            require(container in actual, 'running_container_missing_from_network')
        if container == name:
            path = '/var/lib/postgresql/data'
            # Docker records --tmpfs in HostConfig, not the Mounts list.
            require(set(settings['HostConfig'].get('Tmpfs') or {}) == {path},
                    'not_owned_ephemeral_data')
        if container.endswith('-storage'):
            volume = stack.get('storageVolume')
            require(volume == name + '-bf20-storage-data', 'unowned_storage_volume')
            info = json.loads(stack['docker']('volume', 'inspect', volume))[0]
            require(info['Labels'].get('haiedu.fixture-run') == run and
                    info['Labels'].get('haiedu.fixture') == 'bf20-baseline', 'storage_volume_owner_changed')
            require(any(m['Destination'] == '/var/lib/storage' and m['Type'] == 'volume' and m['Name'] == volume
                        for m in settings['Mounts']), 'storage_mount_changed')
    return expected


@contextmanager
def quiesced(database, *, resume=True):
    stack = database.stack
    owned(stack)
    stopped = []
    complete = False
    try:
        for kind in ('auth', 'rest', 'storage'):
            owned(stack)
            name = stack['network'] + '-bf20-' + kind
            stack['docker']('stop', '--time', '10', name, timeout=30)
            require(stack['docker']('inspect', '--format', '{{.State.Running}}', name) == 'false',
                    'provider_not_stopped')
            stopped.append(name)
        with database.connect() as connection:
            if connection.execute("SELECT to_regclass('cron.job')").fetchone()[0]:
                require(connection.execute('SELECT count(*) FROM cron.job WHERE active').fetchone()[0] == 0,
                        'active_scheduled_writer')
            # Remove providers' remaining connections before a destructive
            # restore. This connection can address only the freshly owned DB.
            connection.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                               "WHERE datname=current_database() AND pid<>pg_backend_pid() "
                               "AND backend_type='client backend'")
        yield
        complete = True
    finally:
        # On failure the outer fixture removes every stopped owned service.
        # On success bootstrap Storage before exposing Auth/Data API again.
        if complete and resume:
            for kind, path in (('storage', '/status'), ('auth', '/health'), ('rest', '/')):
                owned(stack)
                stack['docker']('start', stack['network'] + '-bf20-' + kind)
                port = {'storage': '5000/tcp', 'auth': '9999/tcp', 'rest': '3000/tcp'}[kind]
                address = stack['docker']('port', stack['network'] + '-bf20-' + kind, port)
                require(re.fullmatch(r'127\.0\.0\.1:[1-9][0-9]{0,4}', address), 'restarted_provider_nonlocal')
                # Ephemeral published host ports may change on docker start.
                stack[kind] = 'http://' + address
                wait_for(lambda k=kind, p=path: request(stack[k], 'GET', p)[0] == 200)
                if kind == 'storage':
                    with database.connect() as connection:
                        # Repeat the fixture's existing standalone-provider
                        # restriction after Storage's normal bootstrap.
                        connection.execute('REVOKE postgres FROM authenticator')
                        require(not connection.execute("SELECT pg_has_role('authenticator','postgres','MEMBER')").fetchone()[0],
                                'provider_development_grant_retained')


def snapshot(database):
    with database.connect() as connection, connection.transaction():
        connection.execute("SET LOCAL timezone='UTC'")
        catalogue = capture(connection, CATALOGUE)
        tables = connection.execute("""SELECT n.nspname,c.relname,array_agg(a.attname ORDER BY a.attnum)
          FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
          WHERE n.nspname=ANY(%s) AND c.relkind IN ('r','p')
          GROUP BY n.nspname,c.relname ORDER BY n.nspname,c.relname""", [list(SCHEMAS)]).fetchall()
        inventory = {}
        for schema, name, columns in tables:
            query = sql.SQL('SELECT to_jsonb(r)::text FROM (SELECT {} FROM {}) r').format(
                sql.SQL(',').join(map(sql.Identifier, columns)), sql.Identifier(schema, name))
            rows = Counter(hashlib.sha256(r[0].encode()).hexdigest() for r in connection.execute(query))
            inventory[schema + '.' + name] = {'columns': columns, 'rows': sum(rows.values()),
                                             'multiplicity': sorted(rows.items())}
        sequences = {}
        for schema, name in connection.execute("SELECT n.nspname,c.relname FROM pg_class c "
                "JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='S' AND n.nspname=ANY(%s) "
                "ORDER BY 1,2", [list(SCHEMAS)]):
            sequences[schema + '.' + name] = connection.execute(sql.SQL(
                'SELECT last_value,is_called FROM {}').format(sql.Identifier(schema, name))).fetchone()
        roles = connection.execute("SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,"
            "rolreplication,rolconnlimit,rolvaliduntil::text,rolbypassrls,rolconfig FROM pg_roles ORDER BY rolname").fetchall()
        memberships = connection.execute("SELECT pg_get_userbyid(roleid),pg_get_userbyid(member),"
            "pg_get_userbyid(grantor),admin_option,inherit_option,set_option FROM pg_auth_members ORDER BY 1,2,3").fetchall()
        extensions = connection.execute('SELECT extname,extversion FROM pg_extension ORDER BY extname').fetchall()
        return {'catalogue': catalogue, 'tables': inventory, 'sequences': sequences,
                'roles': roles, 'memberships': memberships, 'extensions': extensions}


def edge(base, stack, token, function, body):
    require(re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', base), 'nonlocal_edge')
    require(function in ('start-learning-session', 'get-session-item', 'submit-answer', 'get-student-dashboard'),
            'unexpected_edge_function')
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


def context(school):
    return {'enrollmentId': school['enrollment'], 'curriculumReleaseId': school['release'], 'unitId': school['unit']}


def signin(stack, account):
    status, session = request(stack['auth'], 'POST', '/token?grant_type=password',
        {'email': account['email'], 'password': account['password']}, stack['anonToken'])
    require(status == 200 and session.get('user', {}).get('id') == account['id'], 'ordinary_signin_failed')
    return session['access_token']


def logout(stack, token):
    status, _ = request(stack['auth'], 'POST', '/logout?scope=global', token=token)
    require(status in (200, 204), 'ordinary_logout_failed')


def learning_evidence(database, fixture, bundle, run, source, diagnostics):
    sessions = []
    with service_runtime(database, bundle, run, source, diagnostics) as base:
        for school in fixture['schools']:
            account = next(a for a in fixture['accounts'] if a['school'] == school['label'] and a['role'] == 'student')
            token = signin(database.stack, account)
            for mode in ('diagnostic', 'practice'):
                status, launch = edge(base, database.stack, token, 'start-learning-session', {**context(school), 'mode': mode})
                require(status == 200 and launch['session']['mode'] == mode, 'learning_launch_failed')
                sid = launch['session']['id']
                for _ in range(2):
                    status, item = edge(base, database.stack, token, 'get-session-item', {'sessionId': sid})
                    require(status == 200 and not item.get('complete'), 'learning_item_failed')
                    correct = next(o for o in item['item']['options'] if o['content_hy'].startswith('Correct '))
                    status, result = edge(base, database.stack, token, 'submit-answer', {
                        'sessionId': sid, 'sessionItemId': item['sessionItemId'], 'itemId': item['item']['id'],
                        'response': {'value': correct['option_key']}, 'hintUsed': False, 'responseTimeMs': 1200})
                    require(status == 200 and result.get('attemptId'), 'learning_answer_failed')
                status, complete = edge(base, database.stack, token, 'get-session-item', {'sessionId': sid})
                require(status == 200 and complete.get('complete') and complete['summary']['answered'] == 2,
                        'learning_completion_failed')
                sessions.append({'school': school['label'], 'id': sid, 'mode': mode})
            logout(database.stack, token)
    with database.connect() as connection:
        require(connection.execute('SELECT count(*) FROM learning_sessions WHERE status=\'completed\'').fetchone()[0] == 4,
                'incorrect_completed_session_count')
        require(connection.execute('SELECT count(*),count(DISTINCT learning_session_item_id) FROM attempts').fetchone() == (8, 8),
                'incorrect_unique_answer_count')
        require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()[0] == 0, 'live_auth_session_in_backup')
    return sessions


def files(stack):
    bucket = 'recovery-private'
    status, _ = request(stack['storage'], 'POST', '/bucket', {'id': bucket, 'name': bucket,
        'public': False, 'file_size_limit': 1048576, 'allowed_mime_types': ['application/pdf']}, stack['serviceToken'])
    require(status in (200, 201), 'private_bucket_failed')
    objects = []
    for school in ('A', 'B'):
        path = bucket + '/school-' + school + '/fictional-work.pdf'
        content = ('%PDF-1.4\n% Fictional recovery exercise, school ' + school + '\n%%EOF\n').encode()
        status, _ = request(stack['storage'], 'POST', '/object/' + path, content, stack['serviceToken'], 'application/pdf')
        require(status in (200, 201), 'private_upload_failed')
        objects.append((path, content))
    return objects


def archive_storage(stack, path):
    owned(stack)
    with path.open('xb') as stream:
        docker_binary(['cp', '-a', stack['network'] + '-bf20-storage:/var/lib/storage/.', '-'], output=stream)
    path.chmod(0o600)


def verify_recovered(database, fixture, objects, sessions, bundle, run, source, diagnostics):
    stack = database.stack
    with database.connect() as connection:
        require(connection.execute('SELECT count(*) FROM auth.users').fetchone()[0] == 6, 'lost_auth_identity')
        require(connection.execute('SELECT count(*) FROM attempts').fetchone()[0] == 8, 'lost_learner_answers')
        require(connection.execute('INSERT INTO haiedu_recovery_probe.sequence_probe(owner_id) VALUES (%s) RETURNING id',
                                  [fixture['accounts'][0]['id']]).fetchone()[0] == 4, 'sequence_reset_or_reuse')
    with service_runtime(database, bundle, run, source, diagnostics) as base:
        for school in fixture['schools']:
            account = next(a for a in fixture['accounts'] if a['school'] == school['label'] and a['role'] == 'student')
            other = next(s for s in fixture['schools'] if s['label'] != school['label'])
            token = signin(stack, account)
            status, dashboard = edge(base, stack, token, 'get-student-dashboard', context(school))
            require(status == 200 and sorted(s['id'] for s in dashboard['history']) ==
                    sorted(s['id'] for s in sessions if s['school'] == school['label']), 'restored_history_mismatch')
            status, _ = edge(base, stack, token, 'get-student-dashboard', context(other))
            require(status in (403, 404), 'foreign_school_history_exposed')
            status, profiles = request(stack['rest'], 'GET', '/profiles?select=id', token=token)
            require(status == 200 and profiles == [{'id': account['id']}], 'restored_profile_rls_mismatch')
            for path, content in objects:
                status, actual = request(stack['storage'], 'GET', '/object/authenticated/' + path, token=stack['serviceToken'])
                require(status == 200 and actual == content, 'restored_file_bytes_differ')
                for endpoint, caller in [('/object/public/', None), ('/object/authenticated/', stack['anonToken']),
                                         ('/object/authenticated/', token)]:
                    status, _ = request(stack['storage'], 'GET', endpoint + path, token=caller)
                    require(status in (400, 401, 403, 404), 'private_file_exposed')
            logout(stack, token)
    with database.connect() as connection:
        require(connection.execute('SELECT count(*) FROM auth.sessions').fetchone()[0] == 0, 'restored_test_session_left_open')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path, required=True)
    output = parser.parse_args().evidence_dir.resolve()
    os.umask(0o077)
    output.mkdir(parents=True, exist_ok=True)
    private = output / 'private-diagnostics'
    private.mkdir(exist_ok=True)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    run = secrets.token_hex(12)
    runner_files = ['scripts/rehearse-local-recovery.py', 'scripts/local_recovery_archive.py',
                    'scripts/fresh_update_bridge.py', 'tests/fixtures/fresh_baseline_stack.py',
                    'tests/fixtures/staging_stack.py', 'tests/fixtures/bf16_maintenance_postgres.py']
    proof = {'schemaVersion': 1, 'passed': False, 'sourceCommit': source, 'runId': run,
             'recordDateAsiaYerevan': '2026-12-07', 'startedAt': datetime.now(timezone.utc).isoformat(),
             'productionTouched': False, 'hostedTestTouched': False, 'githubActionsTriggered': False,
             'productionQaDispatched': False, 'humanReview': 'deferred', 'checks': [],
             'boundary': 'Fictional local PostgreSQL17.6 and filesystem-backed Storage only; no hosted/S3 recovery, production backup inventory, RPO/RTO, retention or key-escrow acceptance.',
             'runnerSources': {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in runner_files}}
    def check(name):
        proof['checks'].append({'name': name, 'passed': True})
        print('PASS ' + name, flush=True)
    try:
        plan = load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-recovery-') as temporary:
            scratch = Path(temporary)
            packet = scratch / 'packet'
            packet.mkdir(mode=0o700)
            bundle = scratch / 'functions'
            subprocess.run(['node', 'scripts/build-staging-functions.mjs', str(bundle)], cwd=ROOT, check=True)
            proof['functionSources'] = json.loads((bundle / 'source-manifest.json').read_text())
            with owned_database(plan, private / 'source', staging_gateway=True, durable_storage=True) as source_db:
                stack = source_db.stack
                proof['componentImages'] = {**stack['images'], 'database': stack['image'], 'edge': EDGE_IMAGE}
                proof['forwardUpdates'] = source_db.apply(plan)
                fixture = seed_roles(source_db, assessment_files=True)
                sessions = learning_evidence(source_db, fixture, bundle, run, source, private)
                objects = files(stack)
                with source_db.connect() as connection:
                    connection.execute('''CREATE SCHEMA haiedu_recovery_probe;
                        REVOKE ALL ON SCHEMA haiedu_recovery_probe FROM PUBLIC;
                        CREATE TABLE haiedu_recovery_probe.sequence_probe (
                          id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                          owner_id uuid NOT NULL REFERENCES public.profiles(id));
                        ALTER TABLE haiedu_recovery_probe.sequence_probe ENABLE ROW LEVEL SECURITY;
                        CREATE POLICY owner_only ON haiedu_recovery_probe.sequence_probe
                          FOR SELECT TO authenticated USING (owner_id=auth.uid());
                        GRANT USAGE ON SCHEMA haiedu_recovery_probe TO authenticated;
                        GRANT SELECT ON haiedu_recovery_probe.sequence_probe TO authenticated;''')
                    connection.execute('INSERT INTO haiedu_recovery_probe.sequence_probe(owner_id) SELECT %s FROM generate_series(1,3)',
                                       [fixture['accounts'][0]['id']])
                    connection.execute('DELETE FROM haiedu_recovery_probe.sequence_probe WHERE id=2')
                check('source has six fictional identities, two schools, four completed sessions, eight unique answers and two private files')
                with quiesced(source_db, resume=False):
                    before = snapshot(source_db)
                    owned(stack)
                    stack['docker']('exec', stack['container'], 'pg_dump', '-U', 'postgres', '-Fc', '-f', '/tmp/recovery.dump', 'postgres', timeout=120)
                    docker_binary(['cp', stack['container'] + ':/tmp/recovery.dump', str(packet / 'database.dump')])
                    (packet / 'database.dump').chmod(0o600)
                    archive_storage(stack, packet / 'storage.tar')
                    seal = seal_packet(packet, source + ':' + run)
                    verified = validate_packet(packet, seal['sealSha256'])
                    require(verified['sourceId'] == source + ':' + run, 'archive_source_mismatch')
                    source_archive = inspect_storage_tar(packet / 'storage.tar')
                source_docker, source_network, source_volume = stack['docker'], stack['network'], stack['storageVolume']
                check('quiesced database dump and raw private-file archive form a sealed matching packet')
            require_absent(stack, 'network', source_network)
            require(not source_docker('ps', '-aq', '--filter', 'name=' + source_network), 'source_container_survived')
            require_absent(stack, 'volume', source_volume)
            check('source database, private Storage volume and containers were actually destroyed before recovery')
            start_restore = time.monotonic()
            with component_stack(private / 'target', staging_gateway=True, durable_storage=True) as target_stack:
                target_db = _OwnedDatabase(target_stack, plan)
                require(target_stack['network'] != source_network, 'source_target_reused')
                require(target_stack['images'] == stack['images'] and target_stack['image'] == stack['image'], 'provider_versions_differ')
                with quiesced(target_db):
                    owned(target_stack)
                    validate_packet(packet, seal['sealSha256'])
                    docker_binary(['cp', str(packet / 'database.dump'), target_stack['container'] + ':/tmp/recovery.dump'])
                    target_stack['docker']('exec', '-e', 'PGOPTIONS=-c lock_timeout=5000 -c statement_timeout=60000',
                        target_stack['container'], 'pg_restore', '-U', 'postgres',
                        '--clean', '--if-exists', '--exit-on-error', '--single-transaction', '-d', 'postgres', '/tmp/recovery.dump', timeout=120)
                    with (packet / 'storage.tar').open('rb') as stream:
                        docker_binary(['cp', '-a', '-', target_stack['network'] + '-bf20-storage:/var/lib/storage'], input_file=stream)
                    restored_tar = scratch / 'restored-storage.tar'
                    archive_storage(target_stack, restored_tar)
                    require(inspect_storage_tar(restored_tar) == source_archive, 'raw_storage_tree_differed')
                    after = snapshot(target_db)
                    differences = comparison.compare(before['catalogue'], after['catalogue'])
                    require(not differences, 'restored_catalogue_differed')
                    for group in ('tables', 'sequences', 'roles', 'memberships', 'extensions'):
                        require(before[group] == after[group], 'restored_' + group + '_differed')
                    proof['recoveredInventory'] = {'tables': len(before['tables']),
                        'rows': sum(t['rows'] for t in before['tables'].values()), 'sequences': len(before['sequences']),
                        'catalogueObjects': {k: len(v or []) for k, v in before['catalogue'].items()},
                        'catalogueSha256': comparison.baseline.digest(before['catalogue']),
                        'rowInventorySha256': comparison.baseline.digest(before['tables'])}
                    proof['packet'] = {k: seal[k] for k in ('sealSha256', 'files')}
                check('fresh target exactly preserves row multiplicities, IDs, sequence state, definitions, RLS, grants and raw file tree')
                with target_db.connect() as connection:
                    connection.execute("NOTIFY pgrst,'reload schema'")
                for service, path in (('auth', '/health'), ('storage', '/status'), ('rest', '/')):
                    wait_for(lambda s=service, p=path: request(target_stack[s], 'GET', p)[0] == 200)
                resumed = snapshot(target_db)
                require(not comparison.compare(before['catalogue'], resumed['catalogue']), 'provider_restart_changed_catalogue')
                for group in ('tables', 'sequences', 'roles', 'memberships', 'extensions'):
                    require(before[group] == resumed[group], 'provider_restart_changed_' + group)
                verify_recovered(target_db, fixture, objects, sessions, bundle, run, source, private)
                proof['localRestoreAndVerificationSeconds'] = round(time.monotonic() - start_restore, 3)
                check('normal sign-in, original learner histories, reciprocal school denials, exact private bytes and next sequence value pass')
                target_docker, target_network, target_volume = target_stack['docker'], target_stack['network'], target_stack['storageVolume']
            require_absent(target_stack, 'network', target_network)
            require(not target_docker('ps', '-aq', '--filter', 'name=' + target_network), 'target_container_survived')
            require_absent(target_stack, 'volume', target_volume)
        require(not scratch.exists(), 'private_backup_survived')
        require(proof['runnerSources'] == {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest()
                                           for p in runner_files}, 'runner_changed_during_execution')
        proof['runnerUnchangedDuringExecution'] = True
        proof['ownedCleanupVerified'] = True
        check('owned source/target stacks, raw backups, fictional credentials and temporary runtime bundles removed')
        proof['passed'] = True
    except Exception as error:
        proof['failureType'] = type(error).__name__
        (private / 'failure.txt').write_text(traceback.format_exc())
        print('FAIL local recovery; private diagnostic retained', flush=True)
    finally:
        proof['finishedAt'] = datetime.now(timezone.utc).isoformat()
        (output / 'result.json').write_text(json.dumps(proof, indent=2) + '\n')
    raise SystemExit(0 if proof['passed'] else 1)


if __name__ == '__main__':
    main()
