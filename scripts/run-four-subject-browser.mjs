import {runFourSubjectJourney} from './local-staging-four-subjects.mjs';
import {runClientFailureJourney,clientFailureDriver} from './local-staging-client-failures.mjs';
// Child of run-local-staging.py. The parent owns the backend and supplies only
// synthetic sign-in accounts and the public local key, never its service key.
import assert from 'node:assert/strict';
import {cp,mkdir,mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {runAssessmentFilesJourney} from './local-staging-assessment-files.mjs';
import {runResourceJourney} from './local-staging-resources.mjs';
import {runPilotJourney} from './local-staging-pilot.mjs';
import {runTeacherWorkspacesJourney} from './local-staging-teacher-workspaces.mjs';
import {runClassEntryJourney} from './local-staging-class-entry.mjs';
import {createClassLearningHooks} from './local-staging-class-learning.mjs';
import {createClassMasteryHooks} from './local-staging-class-mastery.mjs';
import {runMasteryJourney} from './local-staging-mastery.mjs';
import {dashboardReady,dashboardInteraction,dashboardSignedOut,dashboardScreenshots,dashboardLateLogout} from './local-staging-dashboard-checks.mjs';
import {buildWebAssets,digest} from './build-web-assets.mjs';
import {serveWeb} from '../tests/fixtures/built-web-server.mjs';
import {STAGING_VERSION,loopbackOrigin,guardedStagingFetch} from './staging-target.mjs';

import {guardStagingBrowser} from './local-staging-browser-network.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
assert.equal(process.argv.length,4,'Expected private owned fixture and output paths');
const fixture=JSON.parse(await readFile(process.argv[2],'utf8'));
assert.equal(fixture.fixtureVersion,'two-school-four-subject-v1');
loopbackOrigin(fixture.backendOrigin);
assert.match(fixture.runId,/^[a-f0-9]{24}$/);
assert.match(fixture.sourceCommit,/^[a-f0-9]{40}$/);
assert.ok(['two-school-dashboards-v2','two-school-assessment-files-v3','two-school-mastery-v4','two-school-pilot-v5','two-school-resources-v6','two-school-client-failures-v7','two-school-teacher-workspaces-v9','two-school-class-entry-v10','two-school-class-learning-v11','two-school-class-mastery-v12','two-school-four-subject-v1'].includes(fixture.fixtureVersion));
const classEntryJourney=fixture.fixtureVersion==='two-school-class-entry-v10';
const classLearningJourney=fixture.fixtureVersion==='two-school-class-learning-v11';
const classMasteryJourney=fixture.fixtureVersion==='two-school-class-mastery-v12';
const teacherWorkspacesJourney=fixture.fixtureVersion==='two-school-teacher-workspaces-v9';
const clientFailureJourney=fixture.fixtureVersion==='two-school-client-failures-v7';
const resourceJourney=fixture.fixtureVersion==='two-school-resources-v6';
assert.equal(fixture.accounts.length,fixture.fixtureVersion==='two-school-four-subject-v1'?12:clientFailureJourney||teacherWorkspacesJourney||classEntryJourney||classLearningJourney||classMasteryJourney?8:resourceJourney?10:6);
assert.equal(fixture.schools.length,2);
for(const account of fixture.accounts) {
  assert.match(account.email,/^[a-f0-9]{24}@example\.invalid$/);
  assert.ok(['student','teacher','school_admin',...(clientFailureJourney?['admin','content_admin']:[])].includes(account.role));
  assert.ok(['A','B'].includes(account.school));
}
assert.equal(new Set(fixture.accounts.map(a=>a.id)).size,fixture.accounts.length);
await mkdir(fixture.screenshotDir,{recursive:true});
const checks=[];
const check=name=>{checks.push(name);console.log('PASS '+name);};
const temporary=await mkdtemp(path.join(tmpdir(),'haiedu-bf21-web-'));
let server,browser,network,result,failure;
const companionNetworks=[];
try {
  await cp(path.join(root,'web'),path.join(temporary,'web'),{recursive:true});
  await mkdir(path.join(temporary,'scripts'));
  for(const name of ['package.json','package-lock.json','scripts/build-web-assets.mjs','scripts/build-teacher-entry.mjs',
    'scripts/check-interface-localization.mjs','scripts/interface-localization-html.mjs','scripts/patch-browser-auth.mjs'])await cp(path.join(root,name),path.join(temporary,name));
  await symlink(path.join(root,'node_modules'),path.join(temporary,'node_modules'),'dir');
  const configPath=path.join(temporary,'web/config.js');
  const original=await readFile(configPath,'utf8');
  const config=original.replace(/^export const SUPABASE_URL = .*;$/m,`export const SUPABASE_URL = ${JSON.stringify(fixture.backendOrigin)};`)
    .replace(/^export const SUPABASE_PUBLISHABLE_KEY = .*;$/m,`export const SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(fixture.anonKey)};`);
  assert.notEqual(config,original);
  assert.ok(config.includes(fixture.backendOrigin)&&!config.includes('xzyjvwiiibuarpotppid'));
  await writeFile(configPath,config);
  // The local provider has CAPTCHA disabled. Browser requests are restricted
  // to the two owned origins below. This is
  // generated staging configuration, not a change to production's protection.
  await writeFile(path.join(temporary,'web/auth-challenge-config.mjs'),
    'export const AUTH_CHALLENGE=Object.freeze({enabled:false,provider:"turnstile",siteKey:""});\n');
  if(clientFailureJourney){
    await writeFile(path.join(temporary,'web/client-failure-config.mjs'),'export const CLIENT_FAILURE_REPORTING_ENABLED=true;\n');
    await writeFile(path.join(temporary,'web/client-failure-test.mjs'),clientFailureDriver);
    await writeFile(path.join(temporary,'web/client-failure-test.html'),'<html><script type="module" src="./client-failure-test.mjs"></script></html>');
  }
  execFileSync(process.execPath,['scripts/build-teacher-entry.mjs'],{cwd:temporary,stdio:'pipe'});
  const manifest=await buildWebAssets({root:temporary,update:true});
  if(clientFailureJourney){
    console.log('REGISTER_CLIENT_BUILD '+manifest.buildId);
    const {createInterface}=await import('node:readline');const input=createInterface({input:process.stdin});
    const ready=await Promise.race([new Promise(resolve=>input.once('line',resolve)),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('local_registration_timeout')),30000);timer.unref();})]);
    input.close();assert.equal(ready,'registered');
  }
  server=await serveWeb(path.join(temporary,'dist-web'));
  const owned={runId:fixture.runId,sourceCommit:fixture.sourceCommit,fixtureVersion:fixture.fixtureVersion,
    backendOrigin:fixture.backendOrigin,frontendOrigin:server.origin,buildId:manifest.buildId};
  const target={schemaVersion:STAGING_VERSION,kind:'owned-local',...owned};
  await writeFile(path.join(temporary,'dist-web/staging-target.json'),JSON.stringify(target));
  const fetchLocal=guardedStagingFetch(target,owned);
  const identity=await (await fetchLocal('/_local/identity')).json();
  assert.deepEqual(identity,{kind:'owned-local',runId:fixture.runId,sourceCommit:fixture.sourceCommit});
  assert.equal((await fetchLocal('/auth/v1/health',{headers:{apikey:fixture.anonKey}})).status,200,'owned_auth_gateway_ready');
  assert.deepEqual(await (await fetchLocal(server.origin+'/staging-target.json')).json(),target);
  const servedManifest=await (await fetchLocal(server.origin+'/asset-manifest.json')).json();
  assert.equal(servedManifest.buildId,manifest.buildId);
  assert.equal(manifest.inputs['web/config.js'],digest(config));
  // Verify every served build asset, not only a self-reported build label.
  for(const [name,asset] of Object.entries(manifest.assets)) {
    const response=await fetchLocal(server.origin+'/'+name);
    assert.equal(response.status,200);
    assert.equal(digest(Buffer.from(await response.arrayBuffer())),asset.sha256);
  }
  check('owned target identity and separate browser build verified before sign-in');
  browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});
  const context=await browser.newContext({serviceWorkers:'block'});
  network=await guardStagingBrowser(context,target,{staticAssetPaths:Object.keys(manifest.assets).map(name=>'/'+name)});
  const blocked=network.blocked;
  const diagnostics=[];
  const observePage=page=>{
  page.on('pageerror',error=>diagnostics.push({pageError:error.name,message:error.message}));
  page.on('response',async response=>{
    const url=new URL(response.url());
    if(url.origin===target.backendOrigin){
      let mode;
      if(url.pathname.startsWith('/functions/v1/'))try{const body=response.request().postDataJSON();mode=body?.activity===true?'activity':typeof body?.action==='string'&&/^[a-z_]{1,40}$/.test(body.action)?body.action:undefined;}catch{}
      const entry={path:url.pathname,status:response.status(),...(mode?{mode}:{})};
      diagnostics.push(entry);
      if(entry.status>=500&&/^\/functions\/v1\/[a-z][a-z0-9-]{1,80}$/.test(entry.path)&&diagnostics.filter(d=>d.status>=500).length<=8){
        // Only fixed-shape enum codes supplement the service path. Raw
        // response text, messages, request data and credentials stay private.
        try {
          const value=await response.json();
          for(const key of ['error','code'])if(typeof value?.[key]==='string'&&/^[a-zA-Z_]{1,64}$/.test(value[key]))entry[key]=value[key];
        }catch{}
        console.log('LOCAL_SERVICE_FAILURE '+JSON.stringify(entry));
      }
    }
  });
  };
  context.on('page',observePage);
  const page=await context.newPage();
  await runFourSubjectJourney({page,fixture,target,check,diagnostics});
  assert.equal(blocked.length,0,'unexpected_browser_network_destination');
  result={passed:true,buildId:manifest.buildId,
    checks,accounts:fixture.accounts.length,schools:2,subjects:4,browserNetworkRefusals:blocked.length,fourSubjectEvidence:fixture.fourSubjectEvidence,
    boundary:clientFailureJourney?'Five real local sign-in roles, authenticated Edge collector and private database; controlled page failures and notification candidates only. No production or real GitHub notification.':resourceJourney?'Real local candidate teacher Library and class controls: private PDF delivery, selected/class assignments, draft/revision/publication, cancellation, withdrawal, rename, local email invitation/code revocation and archive/reactivation, with real Auth/Edge/Postgres/Storage and unchanged application services. Two fictional schools only; no hosted or production acceptance claim.':fixture.fixtureVersion==='two-school-pilot-v5'?'Real local native writing assignment, draft, revision, grading and protected audio playback in two fictional schools. No hosted, content, capacity or production acceptance claim.':fixture.fixtureVersion==='two-school-mastery-v4'?'Real local sign-in and native selected-response Mastery/Chapter Review lifecycle, with two fictional schools and unchanged services. No hosted, capacity, content or production acceptance claim.':fixture.fixtureVersion==='two-school-assessment-files-v3'?'Real local sign-in, native assessment completion and private file/student submission/teacher review through unchanged services in two fictional schools. No hosted or production acceptance claim.':'Fresh isolated synthetic four-programme/two-school contract checks against unchanged application services. Simplified two-question selected-response policies; exact private curriculum packets, English audio/writing semantics and Algebra/Armenian typed content are not replayed. Production QA paused.'};
  if(teacherWorkspacesJourney){result.fixtureAccounts=fixture.accounts.length;result.accounts=6;result.boundary='Real local full teacher documents: native scoped custom authoring, course/custom delivery, Sent and Review; native learner text submission/feedback and separate signed-in observer contexts for automatic activity discovery, two synthetic schools. Storage unexercised; no hosted or production acceptance.';}
  if(classEntryJourney){result.fixtureAccounts=fixture.accounts.length;result.accounts=6;result.boundary='Real isolated teacher class creation and one-use code issuing/revocation, fresh student login and joining, governed context and durable teacher roster. Two fictional schools and subjects, unchanged services. No email invitation acceptance, learning answers, curriculum activation or production acceptance.';}
  if(classLearningJourney){result.fixtureAccounts=fixture.accounts.length;result.accounts=6;result.boundary='Real isolated class creation, fresh student joining, native diagnostic/practice, mid-session logout and resume, saved governed Progress and class-scoped teacher evidence. Same-learner second-class control; two fictional schools and subjects. Existing synthetic assessment policy only; no real curriculum activation, hosted or production acceptance.';}
  if(classMasteryJourney){result.fixtureAccounts=fixture.accounts.length;result.accounts=6;result.boundary='Real isolated fresh joining and learning followed by native Mastery, required Review, retry/pass and final-attempt refusal; saved student progress and exact teacher results/history. Same-release second-class controls and two fictional schools/subjects. Existing synthetic policies/forms only; no production content approval, activation or acceptance.';}
} catch(error) {failure=error;}
finally {
  for(const cleanup of [...companionNetworks.map(guard=>()=>guard.drain()),()=>network?.drain(),()=>browser?.close(),()=>network?.verify(),...companionNetworks.map(guard=>()=>guard.verify()),()=>server?.close(),()=>rm(temporary,{recursive:true,force:true})]) {
    try {await cleanup();}
    catch(error) {failure=failure?new AggregateError([failure,error],'Local journey and cleanup failed'):error;}
  }
}
if(failure){
 let message=String(failure.stack??failure);
 for(const secret of [...fixture.accounts.flatMap(a=>[a.email,a.password]),fixture.anonKey].filter(Boolean))message=message.replaceAll(secret,'[local-secret]');
 await writeFile(process.argv[3],JSON.stringify({passed:false,checks,failure:message,productionTouched:false},null,2)+'\n');
 throw Error(message);
}

// Success is durable only after guarded requests and browser teardown finish.
await writeFile(process.argv[3],JSON.stringify({...result,browserShutdownVerified:true},null,2)+'\n');
