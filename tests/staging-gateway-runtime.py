"""Exercise the pinned owned gateway with synthetic successes and denials.

No database, Auth account, hosted target or caller-selected Docker host is used.
The optional policy override is for an explicitly labelled before-control only.
"""
import argparse
import ast
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests/fixtures'))
from fixture_diagnostics import FixtureDiagnostics, classify_failure
CLIENT = """
const origin=process.argv[1];let sequence=0;const failures=[],statuses={};
await Promise.all(Array.from({length:6},async()=>{for(;;){
  const n=sequence++;if(n>=512)return;
  try{
    const response=await fetch(origin+'/functions/v1/get-student-dashboard',{
      method:'POST',headers:{apikey:'synthetic-public','content-type':'application/json'},
      body:JSON.stringify({sequence:n}),signal:AbortSignal.timeout(20000)});
    const text=await response.text();let value;try{value=JSON.parse(text);}catch{}
    statuses[response.status]=(statuses[response.status]??0)+1;
    if(response.status!==(n%2?403:200)||value?.sequence!==n)failures.push({
      sequence:n,status:response.status,bytes:text.length,
      cache:response.headers.get('cache-control'),servedBy:response.headers.get('x-served-by')});
  }catch(error){failures.push({sequence:n,error:error.name});}
}}));
console.log(JSON.stringify({requests:512,concurrency:6,statuses,
  failureCount:failures.length,firstFailures:failures.slice(0,12)}));
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--policy', choices=('oneshot', 'per_request'))
    parser.add_argument('--evidence-dir', type=Path, required=True)
    args = parser.parse_args()
    source = (ROOT / 'tests/fixtures/staging_stack.py').read_text()
    policy = args.policy or re.search(r"'--policy', '(oneshot|per_request)'", source)[1]
    image = next(ast.literal_eval(node.value) for node in ast.parse(source).body
                 if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'EDGE_IMAGE' for t in node.targets))
    assert re.fullmatch(r'public\.ecr\.aws/supabase/edge-runtime:v[\d.]+@sha256:[a-f0-9]{64}', image)
    gateway = (ROOT / 'tests/fixtures/staging-gateway.ts').read_bytes()
    source_commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    assert re.fullmatch(r'[a-f0-9]{40}', source_commit)
    output = args.evidence_dir.resolve()
    output.mkdir(parents=True, exist_ok=False)
    env = os.environ.copy()
    for key in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'):
        env.pop(key, None)

    def docker(*parts):
        return subprocess.check_output(['docker', '--host=unix:///var/run/docker.sock', *parts],
                                       env=env, text=True, stderr=subprocess.STDOUT, timeout=120).strip()

    diagnostics = FixtureDiagnostics()

    def download(*parts, check=True, return_result=False, timeout=120):
        result = subprocess.run(['docker', '--host=unix:///var/run/docker.sock', *parts],
                                env=env, text=True, capture_output=True, timeout=timeout)
        if check and result.returncode:
            raise diagnostics.error(classify_failure(output=result.stderr + result.stdout), exit_code=result.returncode)
        return result if return_result else result.stdout.strip()

    run_id = secrets.token_hex(12)
    name = 'haiedu-gateway-integrity-' + run_id
    label = 'haiedu.gateway-integrity'
    network = container = False
    receipt = {'schemaVersion': 1, 'scope': 'owned-gateway-response-integrity',
               'sourceCommit': source_commit, 'policy': policy, 'image': image,
               'gatewaySha256': hashlib.sha256(gateway).hexdigest(),
               'syntheticHandlerOnly': True, 'productionTouched': False,
               'passed': False, 'ownedCleanupVerified': False}
    try:
        with tempfile.TemporaryDirectory(prefix='haiedu-gateway-integrity-') as temporary:
            bundle = Path(temporary)
            bundle.chmod(0o755)
            for folder in ('gateway', 'get-student-dashboard'):
                (bundle / folder).mkdir()
                (bundle / folder).chmod(0o755)
            (bundle / 'gateway/index.ts').write_bytes(gateway)
            (bundle / 'services.json').write_text(json.dumps({'get-student-dashboard': {}}))
            (bundle / 'get-student-dashboard/index.ts').write_text(
                "Deno.serve(async req=>{const body=await req.json();return Response.json({sequence:body.sequence},"
                "{status:body.sequence%2?403:200,headers:{'cache-control':'no-store'}});});\n")
            for file in bundle.rglob('*'):
                if file.is_file():
                    file.chmod(0o644)
            # Match the existing owned fixture: a fresh network with a single
            # loopback-published port. The fixed synthetic worker has no imports
            # or outbound requests; no caller chooses an upstream destination.
            local_image = diagnostics.ensure_image(download, 'runtime', image)
            docker('network', 'create', '--label', label + '=' + run_id, name)
            network = True
            configuration = {'runId': run_id, 'sourceCommit': source_commit,
                             'anonKey': 'synthetic-public', 'serviceKey': 'synthetic-private'}
            docker('create', '--name', name, '--network', name, '--network-alias', 'api',
                   '--label', label + '=' + run_id, '--cap-drop=ALL', '--security-opt=no-new-privileges',
                   '--mount', f'type=bind,src={bundle},dst=/service,readonly', '-p', '127.0.0.1::8080',
                   '-e', 'BF21_GATEWAY=' + json.dumps(configuration), local_image, 'start',
                   '--main-service', '/service/gateway', '--port', '8080', '--policy', policy)
            container = True
            docker('start', name)
            address = docker('port', name, '8080/tcp')
            assert re.fullmatch(r'127\.0\.0\.1:[1-9][0-9]{0,4}', address)
            deadline = time.monotonic() + 20
            while True:
                try:
                    # Direct access only to the verified owned loopback port;
                    # no external network/proxy policy is changed.
                    connection = http.client.HTTPConnection('127.0.0.1', int(address.split(':')[1]), timeout=1)
                    try:
                        connection.request('GET', '/_local/identity')
                        response = connection.getresponse()
                        identity = json.loads(response.read())
                    finally:
                        connection.close()
                    assert identity == {'kind': 'owned-local', 'runId': run_id, 'sourceCommit': source_commit}
                    break
                except (OSError, ValueError):
                    if time.monotonic() >= deadline:
                        raise RuntimeError('owned_gateway_readiness_timeout') from None
                    time.sleep(.1)
            client = subprocess.run(['node', '--input-type=module', '-e', CLIENT, 'http://' + address],
                                    env=env, capture_output=True, text=True, timeout=180)
            (output / 'client.log').write_text(client.stdout + client.stderr)
            assert client.returncode == 0, 'synthetic_gateway_client_failed'
            receipt.update(json.loads(client.stdout))
            receipt['passed'] = receipt['failureCount'] == 0
            assert receipt['passed'], json.dumps(receipt['firstFailures'])
    finally:
        try:
            if container:
                assert docker('inspect', '--format', '{{index .Config.Labels "' + label + '"}}', name) == run_id
                (output / 'runtime.log').write_text(docker('logs', '--tail', '30', name))
                docker('rm', '-f', name)
            if network:
                assert docker('network', 'inspect', '--format', '{{index .Labels "' + label + '"}}', name) == run_id
                docker('network', 'rm', name)
            receipt['ownedCleanupVerified'] = True
        finally:
            (output / 'result.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt))


if __name__ == '__main__':
    main()
