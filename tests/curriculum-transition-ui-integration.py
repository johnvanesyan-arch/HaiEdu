#!/usr/bin/env python3
"""Bounded actual-browser operator flow on a newly owned local provider only.

The existing API and SQL qualification remain unchanged. This runner accepts
no DSN, backend URL, credentials, existing container or activation plan. Auth
password/TOTP setup and SDK setSession are disclosed fictional-fixture bootstrap,
not a new sign-in/MFA product flow. Browser backend configuration is fixed to
the owned loopback gateway and all other network requests are refused.
"""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import hmac
import importlib.util
import json
import os
from pathlib import Path
import secrets
import struct
import subprocess
import sys
import tempfile
import time
import traceback

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests/fixtures')]

def module(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value); return value

api = module('transition_ui_api_helpers', 'tests/curriculum-transition-api-integration.py')
core, require, digest = api.core, api.require, api.digest
work, compat, reversal = core.work, core.compat, core.reversal
NEW_FILES = ('web/curriculum-transition.html', 'web/curriculum-transition.css',
    'web/curriculum-transition.js', 'web/curriculum-transition-auth.mjs',
    'web/curriculum-transition-model.mjs', 'web/supabase-browser.mjs', 'web/supabase-browser.bundle.mjs',
    'scripts/build-browser-sdk.mjs',
    'tests/curriculum-transition-ui-integration.py')
FILES = tuple(dict.fromkeys((*api.FILES, *NEW_FILES)))

def hashes():
    return {path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in FILES}

def signin_full(stack, actor):
    status, response = core.request(stack['auth'], 'POST', '/token?grant_type=password',
        {'email': actor['email'], 'password': actor['password']}, token=stack['anonToken'])
    require(status == 200 and response.get('user', {}).get('id') == actor['id']
        and response.get('refresh_token'), 'actual_ui_fixture_signin_failed')
    return response

def elevate_full(database, actor, session, factor_state=None):
    """Actual Auth/TOTP setup; its secret remains private process memory."""
    stack, aal1 = database.stack, session['access_token']
    require(compat.claims(aal1).get('aal') == 'aal1', 'ui_fixture_initial_mfa_unexpected')
    if factor_state is None:
        status, factor = core.request(stack['auth'], 'POST', '/factors', {
            'factor_type': 'totp', 'friendly_name': 'Synthetic operator UI ' + secrets.token_hex(6),
            'issuer': 'HaiEdu isolated fixture'}, token=aal1)
        require(status == 200 and factor.get('totp', {}).get('secret'), 'ui_fixture_factor_failed')
        factor_state = {'id': factor['id'], 'secret': factor['totp']['secret'], 'counter': None}
    elif int(time.time()) // 30 == factor_state['counter']:
        # Use a new natural TOTP window for the new real session. No factor
        # clock override, challenge patch or Auth bypass supplies the proof.
        time.sleep(30 - time.time() % 30 + .1)
    status, challenge = core.request(stack['auth'], 'POST', '/factors/' + factor_state['id'] + '/challenge', {}, token=aal1)
    require(status == 200 and challenge.get('id'), 'ui_fixture_challenge_failed')
    secret = factor_state['secret'].replace(' ', '').upper()
    decoded = base64.b32decode(secret + '=' * (-len(secret) % 8))
    counter = int(time.time()) // 30
    mac = hmac.new(decoded, struct.pack('>Q', counter), hashlib.sha1).digest()
    offset = mac[-1] & 15
    code = str((struct.unpack('>I', mac[offset:offset + 4])[0] & 0x7fffffff) % 1000000).zfill(6)
    status, elevated = core.request(stack['auth'], 'POST', '/factors/' + factor_state['id'] + '/verify',
        {'challenge_id': challenge['id'], 'code': code}, token=aal1)
    require(status == 200 and elevated.get('refresh_token')
        and compat.claims(elevated.get('access_token', '')).get('aal') == 'aal2', 'ui_fixture_mfa_failed')
    require(compat.claims(elevated['access_token'])['sub'] == actor['id'], 'ui_fixture_mfa_actor_changed')
    with database.connect() as c:
        require(c.execute('SELECT aal FROM auth.sessions WHERE id=%s AND user_id=%s',
            [compat.claims(elevated['access_token'])['session_id'], actor['id']]).fetchone() == ('aal2',), 'ui_fixture_actual_session_not_aal2')
    factor_state['counter'] = counter
    return elevated, factor_state

# Node receives credentials only through a private stdin pipe. It prints a
# machine result to its parent process; no access/refresh token is returned.
BROWSER = r'''
import {chromium,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
let text='';for await(const chunk of process.stdin)text+=chunk;
const input=JSON.parse(text),root=resolve(input.root),web=resolve(root,'web');
const sha=value=>createHash('sha256').update(value).digest('hex');
const require=(condition,code)=>{if(!condition)throw Error(code);};
const served={},unexpected=[],errors=[],responses=[],actions=[];
const backend=new URL(input.base);
require(backend.protocol==='http:'&&backend.hostname==='127.0.0.1'&&/^\d+$/.test(backend.port),'browser_backend_not_owned_loopback');
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://fixture.invalid').pathname);
  if(pathname==='/fixture-bootstrap.html'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});return res.end('<!doctype html><title>Owned fixture bootstrap</title>');}
  if(pathname==='/config.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return res.end('export const SUPABASE_URL='+JSON.stringify(input.base)+',SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(input.anonKey)+';');}
  const path=resolve(web,'.'+pathname);require(path.startsWith(web+sep),'browser_static_path_refused');
  const bytes=await readFile(path);served['web/'+path.slice(web.length+1).split(sep).join('/')]=sha(bytes);
  const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon'}[extname(path)]||'application/octet-stream';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Owned fixture file unavailable');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const frontend='http://127.0.0.1:'+server.address().port;
let browser,context;
try{
 browser=await chromium.launch({headless:true,executablePath:input.chromium});
 context=await browser.newContext({viewport:{width:1280,height:1000},acceptDownloads:true,reducedMotion:'reduce'});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===frontend)return route.continue();
  const allowed=url.origin===backend.origin&&(
   /^\/auth\/v1\/(?:user|token|logout)$/.test(url.pathname)&&['GET','POST','OPTIONS'].includes(req.method())
   ||url.pathname.startsWith('/rest/v1/')&&['GET','HEAD','OPTIONS'].includes(req.method())
   ||url.pathname==='/functions/v1/manage-curriculum-transition'&&['POST','OPTIONS'].includes(req.method()));
  if(allowed)return route.continue();
  unexpected.push({origin:url.origin,path:url.pathname,method:req.method()});return route.abort('blockedbyclient');
 });
 const page=await context.newPage();page.on('pageerror',()=>errors.push('browser_page_error'));
 const pendingResponses=[];
 page.on('response',response=>{
  if(new URL(response.url()).pathname!=='/functions/v1/manage-curriculum-transition'||response.request().method()!=='POST')return;
  pendingResponses.push((async()=>{
   const body=response.request().postDataJSON(),value=await response.json();
   actions.push(body.action);responses.push({status:response.status(),action:body.action,value,payloadSha256:sha(JSON.stringify(body.payload))});
  })());
 });
 await page.goto(frontend+'/fixture-bootstrap.html');
 const established=await page.evaluate(async({base,anonKey,session})=>{
  const {createClient}=await import('/supabase-browser.bundle.mjs');
  const client=createClient(base,anonKey,{auth:{persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
  const result=await client.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
  return !result.error&&result.data.session?.user.id===session.user.id;
 },{base:input.base,anonKey:input.anonKey,session:input.session});
 require(established,'browser_actual_sdk_fixture_session_failed');
 await page.goto(frontend+'/curriculum-transition.html');
 await expect(page.locator('#console')).toBeVisible({timeout:15000});
 await expect(page.locator('#mfaPanel')).toBeHidden();
 let packet=input.packet;
 if(input.phase==='apply'){
  await page.locator('#planFile').setInputFiles({name:'synthetic-two-school-plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input.plan))});
  await expect(page.locator('#previewBtn')).toBeEnabled();
  await page.locator('#previewBtn').click();
  await expect(page.locator('#applyPanel')).toBeVisible({timeout:15000});
  await page.locator('#reason').fill('Synthetic owned-local operator UI change; no production or human acceptance.');
  await page.locator('#confirmChange').check();await expect(page.locator('#prepareBtn')).toBeEnabled();await page.locator('#prepareBtn').click();
  await expect(page.locator('#preparedPanel')).toBeVisible();
  await expect(page.locator('#applyBtn')).toBeDisabled();
  const downloadPromise=page.waitForEvent('download');await page.locator('#recoveryDownload').click();
  const download=await downloadPromise,stream=await download.createReadStream();let bytes=Buffer.alloc(0);
  for await(const chunk of stream)bytes=Buffer.concat([bytes,chunk]);packet=JSON.parse(bytes.toString('utf8'));
  require(packet.actorId===input.actorId,'download_packet_actor_mismatch');
  const project=sha('haiedu-curriculum-transition-project-v1\n'+backend.origin);
  require(packet.projectId===project,'download_packet_project_mismatch');
  const encoded=JSON.stringify(packet);
  require(!encoded.includes(input.session.access_token)&&!encoded.includes(input.session.refresh_token),'download_packet_contains_credentials');
  require(Object.keys(packet).sort().join(',')==='actorId,payload,projectId,version','download_packet_unexpected_fields');
  await expect(page.locator('#savedRecovery')).toBeEnabled();await page.locator('#savedRecovery').check();
  await expect(page.locator('#applyBtn')).toBeEnabled();await page.locator('#applyBtn').click();
 }else{
  await page.locator('#recoveryFile').setInputFiles({name:'synthetic-recovery.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
  await expect(page.locator('#continuePanel')).toBeVisible();
  await expect(page.locator('#continueBtn')).toBeDisabled();
  require(actions.length===0,'recovery_import_sent_mutation');
  await page.locator('#confirmRecovery').check();await expect(page.locator('#continueBtn')).toBeEnabled();
  await page.locator('#continueBtn').click();
 }
 await expect(page.locator('#receiptPanel')).toBeVisible({timeout:15000});
 await Promise.all(pendingResponses);
 const commit=responses.findLast(value=>value.action==='commit');
 require(commit?.status===200&&commit.value.action==='commit','browser_commit_not_200');
 require(commit.value.idempotent===(input.phase==='recover'),'browser_commit_replay_flag_wrong');
 require(commit.payloadSha256===sha(JSON.stringify(packet.payload)),'browser_changed_original_commit_payload');
 require(JSON.stringify(actions)===JSON.stringify(input.phase==='apply'?['preview','commit']:['commit']),'browser_automatic_or_duplicate_transition_request');
 if(input.receipt)require(JSON.stringify(commit.value.receipt)===JSON.stringify(input.receipt),'browser_recovery_changed_receipt');
 require(unexpected.length===0,'browser_unexpected_network_request');require(errors.length===0,'browser_uncaught_error');
 const body=await page.locator('body').innerText();
 require(!body.includes(input.session.access_token)&&!body.includes(input.session.refresh_token),'browser_dom_disclosed_credentials');
 console.log(JSON.stringify({passed:true,phase:input.phase,packet,receipt:commit.value.receipt,servedInputs:served,
  checks:{actualLocalSdkAndAuthSession:true,actualOwnedApi:true,explicitConfirmation:true,downloadBeforeApply:input.phase==='apply',
   actorAndProjectBoundPacket:true,tokenFreePacket:true,originalPayloadUnchanged:true,exactReceiptReplay:input.phase==='recover',
   noAutomaticOrDuplicateTransitionRequest:true,networkGuardSatisfied:true,noUncaughtBrowserError:true},
  actions,packetSha256:sha(JSON.stringify(packet)),packetBytes:Buffer.byteLength(JSON.stringify(packet)),
  preview:responses.find(value=>value.action==='preview')?.value??null}));
}catch(error){console.error('FAIL owned operator UI browser: '+String(error.message).replaceAll(input.session.access_token,'[token]').replaceAll(input.session.refresh_token,'[token]'));process.exitCode=1;}
finally{await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));}
'''

def browser_phase(base, stack, actor, session, *, phase, plan=None, packet=None, receipt=None, private):
    data = {'root': str(ROOT), 'base': base, 'anonKey': stack['anonToken'], 'actorId': actor['id'],
        'session': session, 'phase': phase, 'plan': plan, 'packet': packet, 'receipt': receipt,
        'chromium': '/usr/bin/chromium'}
    result = subprocess.run(['node', '--input-type=module', '-e', BROWSER], cwd=ROOT,
        input=json.dumps(data), capture_output=True, text=True, timeout=90)
    if result.returncode:
        # Browser assertions contain fixed codes only; keep all diagnostics
        # private and remove any accidentally formatted fixture credential.
        diagnostic = result.stdout + result.stderr
        for value in (session['access_token'], session['refresh_token'], actor['password'], stack['serviceToken'], stack['anonToken']):
            diagnostic = diagnostic.replace(value, '[local-secret]')
        (private / ('browser-' + phase + '-failure.txt')).write_text(diagnostic)
        raise RuntimeError('owned_browser_' + phase + '_failed')
    value = json.loads(result.stdout)
    require(value.get('passed') is True, 'browser_proof_failed')
    return value

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence-dir', type=Path, required=True)
    args = parser.parse_args(); os.umask(0o077)
    output = args.evidence_dir.resolve(); output.mkdir(parents=True, exist_ok=True)
    private = output / 'private-diagnostics'; private.mkdir(exist_ok=True)
    run = secrets.token_hex(12)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    proof = {'schemaVersion': 1, 'runId': run, 'sourceCommit': source, 'passed': False,
        'startedAt': datetime.now(timezone.utc).isoformat(), 'runnerSources': hashes(), 'checks': [],
        'productionTouched': False, 'hostedTargetTouched': False, 'githubActionsTriggered': False,
        'productionQaDispatched': False, 'humanReview': 'deferred', 'ownerUsabilityAcceptance': 'not given',
        'boundary': 'Actual Chromium + actual local SDK/Auth/TOTP + owned Edge/PostgREST. Actual new UI source with fixed loopback config.js fixture replacement; production archived build is verified separately. Credentials and TOTP are fictional fixture bootstrap, not a product sign-in/MFA challenge flow. No hosted rollout, operator usability acceptance or capacity claim.',
        'reusedApiEvidence': 'docs/evidence/sprint-18-curriculum-transition-api-provider-20261210.json',
        'rateAdmission': 'Owned provider fixture retains rate mode off; previous enforced handler/registry qualification is reused by exact source.'}
    def check(name):
        proof['checks'].append({'name': name, 'passed': True}); print('PASS ' + name, flush=True)
    try:
        plan = core.load_plan()
        with tempfile.TemporaryDirectory(prefix='haiedu-transition-ui-') as temporary:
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
                admin = work.erasure.create_global_admin(database); admin['school'] = None; fixture['accounts'].append(admin)
                with database.connect() as c, c.transaction():
                    c.execute("UPDATE public.items SET review_status='approved' WHERE id=ANY(%s::uuid[])", [first['itemIds'] + successor['itemIds']])
                    c.execute((ROOT / core.TRANSITION_SQL).read_text()); c.execute((ROOT / core.ERASURE_SQL).read_text())
                    catalogue_hash = core.comparison.baseline.digest(core.capture(c)); proof['candidateCatalogueSha256'] = catalogue_hash
                    c.execute("NOTIFY pgrst,'reload schema'")
                with core.service_runtime(database, bundle, run, source, private) as base:
                    tokens = {actor['id']: reversal.signin(stack, actor) for actor in fixture['accounts'] if actor['id'] != admin['id']}
                    first_session, factor_state = elevate_full(database, admin, signin_full(stack, admin)); tokens[admin['id']] = first_session['access_token']
                    saved = {c['studentId']: reversal.saved_work(base, stack, tokens[c['studentId']], c) for c in (first, other)}
                    for context in (first, other): core.preflight.finish_practice(base, stack, tokens[context['studentId']], saved[context['studentId']]['practice'])
                    compatibility_scope = {'sourceReleaseId': first['release'], 'targetReleaseId': target['release'], 'unitId': first['unit']}
                    observed = compat.manage(base, stack, tokens[admin['id']], 'preview', compatibility_scope)
                    version = compat.manage(base, stack, tokens[admin['id']], 'create', {**compatibility_scope,
                        'sourceFingerprint': observed['sourceFingerprint'], 'targetFingerprint': observed['targetFingerprint'],
                        'definition': compat.mapping_definition(database, first['release'], target['release']), 'reason': compat.FICTIONAL_REASON})['version']
                    decision = {'versionId': version['id'], 'fingerprint': version['fingerprint'], 'reason': compat.FICTIONAL_REASON}
                    compat.manage(base, stack, tokens[admin['id']], 'qualify', decision)
                    compat.manage(base, stack, tokens[admin['id']], 'accept', {**decision, 'decisionReference': compat.FICTIONAL_REASON})
                    common = core.scope(first, target, [core.planned_grant(c, version, saved[c['studentId']]['baseline']) for c in (first, other)])
                    original = core.unchanged_learning(database, (first['studentId'], other['studentId']))
                    applied = browser_phase(base, stack, admin, first_session, phase='apply', plan=common, private=private)
                    packet, receipt = applied.pop('packet'), applied['receipt']
                    require(applied['preview']['ready'] is True and applied['preview']['counts']['activeContexts'] == 2
                        and applied['preview']['counts']['plannedGrants'] == 2, 'browser_preview_not_exact_two_school_scope')
                    with database.connect() as c:
                        require(c.execute('SELECT count(*) FROM private.curriculum_transition_receipts').fetchone() == (1,), 'browser_200_receipt_not_durable')
                        require(c.execute('SELECT count(*) FROM private.curriculum_transition_participants').fetchone() == (2,), 'browser_commit_two_school_participants_missing')
                        require(c.execute('SELECT status FROM public.curriculum_releases WHERE id=%s', [target['release']]).fetchone() == ('pilot',), 'browser_200_release_not_durable')
                    require(core.unchanged_learning(database, (first['studentId'], other['studentId'])) == original, 'browser_commit_rewrote_starting_results')
                    proof['apply'] = applied
                    check('actual browser loads a prepared plan, previews two schools, downloads the recovery packet, explicitly applies and receives a durably stored receipt while original results stay unchanged')

                    second_session, _ = elevate_full(database, admin, signin_full(stack, admin), factor_state)
                    require(compat.claims(second_session['access_token'])['session_id'] != compat.claims(first_session['access_token'])['session_id'], 'recovery_did_not_use_new_actual_mfa_session')
                    before = core.protected_hash(database)
                    recovered = browser_phase(base, stack, admin, second_session, phase='recover', packet=packet, receipt=receipt, private=private)
                    recovered.pop('packet'); proof['recovery'] = recovered
                    require(recovered['packetSha256'] == applied['packetSha256'], 'browser_recovery_packet_changed')
                    require(core.protected_hash(database) == before, 'browser_receipt_replay_changed_data')
                    require(core.unchanged_learning(database, (first['studentId'], other['studentId'])) == original, 'browser_recovery_rewrote_starting_results')
                    proof['newActualMfaSessionSameActor'] = True
                    check('a fresh browser and new actual MFA session for the same actor import the token-free actor/project-bound packet and explicitly recover the exact original receipt without another mutation')
                    for token in (*[value for actor, value in tokens.items() if actor != admin['id']], second_session['access_token']):
                        status, _ = core.request(stack['auth'], 'POST', '/logout?scope=global', token=token)
                        require(status in (200, 204), 'ui_fixture_logout_failed')
                with database.connect() as c, c.transaction():
                    require(c.execute('SELECT count(*) FROM auth.sessions').fetchone() == (0,), 'ui_auth_sessions_left_open')
                    require(c.execute('SELECT count(*) FROM private.curriculum_transition_scopes').fetchone() == (0,), 'ui_scope_capability_left_open')
                    require(core.comparison.baseline.digest(core.capture(c)) == catalogue_hash, 'ui_candidate_catalogue_changed')
                docker, network, fixture_run = stack['docker'], stack['network'], stack['diagnostics'].run_id
            require(not docker('ps', '-aq', '--filter', 'label=haiedu.fixture-run=' + fixture_run), 'ui_owned_container_survived')
            cleanup = docker('network', 'inspect', '--format', '{{.Name}}', network, check=False, return_result=True)
            require(cleanup.returncode == 1 and not cleanup.stdout.strip(), 'ui_owned_network_survived')
        require(not scratch.exists(), 'ui_temporary_bundle_survived')
        require(proof['runnerSources'] == hashes(), 'ui_source_changed_during_run')
        require(all(hashlib.sha256((ROOT / p).read_bytes()).hexdigest() == h for p, h in proof['functionSources']['inputs'].items()), 'ui_edge_source_changed_during_run')
        for phase in ('apply', 'recovery'):
            require(all(hashlib.sha256((ROOT / p).read_bytes()).hexdigest() == h for p, h in proof[phase]['servedInputs'].items()), 'ui_served_source_changed_during_run')
        proof['ownedCleanupVerified'] = True; proof['runnerAndCandidateUnchangedDuringExecution'] = True; proof['passed'] = True
        check('all real Auth sessions, browser contexts, owned services/containers/network and temporary bundles are cleaned; actual served sources and canonical SQL catalogue remain unchanged')
    except Exception as error:
        proof['failureType'] = type(error).__name__
        (private / 'failure.txt').write_text(traceback.format_exc()); print('FAIL local curriculum operator UI; private diagnosis retained', flush=True)
    finally:
        proof['finishedAt'] = datetime.now(timezone.utc).isoformat()
        (output / 'result.json').write_text(json.dumps(proof, indent=2) + '\n')
    raise SystemExit(0 if proof['passed'] else 1)

if __name__ == '__main__': main()
