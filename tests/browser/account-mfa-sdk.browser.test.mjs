// Actual generated SDK with controlled HTTP/Auth replies and native browser
// storage, WebLocks and BroadcastChannel. No live Auth/provider is contacted.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';
import {fixture,FACTOR,ENROLLED_FACTOR,BACKUP_FACTOR,ORIGIN} from '../fixtures/account-mfa-sdk.mjs';
const legacy=process.env.MFA_SDK_LEGACY==='1';let browser;
const proofs=[];
const sdkTest=(name,run)=>test(name,{timeout:20000},run);
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();if(process.env.MFA_SDK_PROOF){await mkdir(path.dirname(process.env.MFA_SDK_PROOF),{recursive:true});await writeFile(process.env.MFA_SDK_PROOF,JSON.stringify({scope:'actual built SDK; controlled HTTP/native browser; no provider evidence',legacy,proofs},null,2)+'\n');}});
const factorPath='/auth/v1/factors/'+FACTOR;
async function clean(f){assert.deepEqual(f.unexpected,[]);assert.deepEqual(f.errors,[]);}
function record(name,f,extra){proofs.push({name,bundleSha256:f.source.sha256,...(f.source.compiled?{compiledBuildId:f.source.manifest.buildId,compiledManifestSha256:f.source.manifestSha256,compiledEntry:f.source.entry,compiledServedFiles:Object.fromEntries(f.servedFiles)}:{}),calls:f.calls,...extra});}
if(legacy){
 sdkTest('legacy actual shared MFA verify must not overwrite B after an A response is delayed',async t=>{
  const f=await fixture(browser,t,{legacy:true});const hold=f.hold(factorPath+'/verify','A1');
  await f.first.evaluate(factorId=>{window.__pending=window.__main.auth.mfa.verify({factorId,challengeId:'synthetic-challenge',code:'123456'}).then(r=>({error:Boolean(r.error)}));},FACTOR);await f.wait(hold);
  await f.switchTo('B');assert.equal((await f.state()).current,'B');hold.release();await f.settle();const state=await f.state();record('legacy delayed verify',f,{state});await clean(f);
  assert.equal(state.current,'B','the old shared SDK restored A after B was already signed in');
 });
}else{
 sdkTest('actual SDK facade pins profile/state/enrollment and publishes normal AAL2 to Auth, Realtime and broadcast',async t=>{
  const f=await fixture(browser,t);await f.start();const profile=await f.invoke('profile'),state=await f.invoke('state'),enroll=await f.invoke('enroll',[{factorType:'totp',friendlyName:'Synthetic MFA test'}]);
  assert.equal(profile.ok,true);assert.equal(profile.value.id,f.values.A1.user.id);assert.equal(state.ok,true);assert.equal(state.value.aal.currentLevel,'aal1');assert.equal(state.value.factors.totp.length,1);assert.equal(enroll.ok,true);assert.equal(enroll.value.id,ENROLLED_FACTOR);
  const verified=await f.invoke('verify',[{factorId:FACTOR,code:'123456'}]);assert.equal(verified.ok,true);assert.equal(verified.value.access_token,f.values.A2.access_token);const current=await f.state();assert.equal(current.current,'A2');assert.ok(current.events.some(e=>e.token==='A2'));assert.ok(current.realtime.includes('A2'));assert.ok(current.broadcasts.some(e=>e.token==='A2'));
  assert.ok(f.calls.filter(c=>c.path.startsWith(factorPath)||c.path==='/rest/v1/profiles').every(c=>c.bearerTag==='A1'));assert.equal(f.calls.filter(c=>c.path.endsWith('/challenge')).length,1);assert.equal(f.calls.filter(c=>c.path.endsWith('/verify')).length,1);record('normal facade',f,{state:current});await clean(f);
 });
 for(const phase of ['challenge','verify','adoption'])for(const replacement of ['B','signedout'])sdkTest('held '+phase+' cannot adopt A or follow up with replacement '+replacement,async t=>{
  const f=await fixture(browser,t);await f.start();const h=f.hold(phase==='adoption'?'/auth/v1/user':factorPath+'/'+phase,phase==='adoption'?'A2':'A1');await f.launch('verify',[{factorId:FACTOR,code:'123456'}]);await f.wait(h);await f.switchTo(replacement);const cutoff=f.calls.length;h.release();const result=await f.settle(),state=await f.state();
  assert.equal(result.ok,false);assert.equal(result.code,'account_session_changed');assert.equal(state.current,replacement==='B'?'B':'none');assert.ok(!state.events.some(e=>e.token==='A2'));assert.ok(!state.realtime.includes('A2'));assert.ok(!state.broadcasts.some(e=>e.token==='A2'));
  if(phase==='challenge')assert.equal(f.calls.filter(c=>c.path.endsWith('/verify')).length,0);
  assert.ok(f.calls.slice(cutoff).filter(c=>c.path.startsWith(factorPath)).every(c=>c.bearerTag==='A1'));record('held '+phase+' '+replacement,f,{result:{ok:result.ok,code:result.code},state});await clean(f);
 });
 sdkTest('A→B→A new session invalidates the original scope even when actor returns',async t=>{
  const f=await fixture(browser,t);await f.start();const h=f.hold(factorPath+'/verify','A1');await f.launch('verify',[{factorId:FACTOR,code:'123456'}]);await f.wait(h);await f.switchTo('B');await f.switchTo('Anew');h.release();const result=await f.settle(),state=await f.state();assert.equal(result.code,'account_session_changed');assert.equal(state.current,'Anew');assert.ok(!state.events.some(e=>e.token==='A2'));record('ABA new session',f,{result:{ok:result.ok,code:result.code},state});await clean(f);
 });
 sdkTest('after actual candidate save, held original notifier cannot publish stale A over B',async t=>{
  const f=await fixture(browser,t);await f.start();await f.first.evaluate(()=>{const auth=window.__main.auth,original=auth._notifyAllSubscribers.bind(auth);window.__notifyReached=false;auth._notifyAllSubscribers=async function(event,session,...args){if(session?.access_token===window.__sessions.A2.access_token){window.__notifyReached=true;await new Promise(resolve=>window.__releaseNotify=resolve);}return original(event,session,...args);};});
  await f.launch('verify',[{factorId:FACTOR,code:'123456'}]);await f.first.waitForFunction(()=>window.__notifyReached===true);await f.switchTo('B');await f.first.evaluate(()=>window.__releaseNotify());const result=await f.settle(),state=await f.state();assert.equal(result.code,'account_session_changed');assert.equal(state.current,'B');assert.ok(!state.events.some(e=>e.token==='A2'));assert.ok(!state.realtime.includes('A2'));assert.ok(!state.broadcasts.some(e=>e.token==='A2'));record('save before notification; exact notifier delegated',f,{result:{ok:result.ok,code:result.code},state});await clean(f);
 });
 sdkTest('cooperating second tab replaces A while first-tab verification is pending',async t=>{
  const f=await fixture(browser,t);await f.start();const other=await f.page();await f.boot(other);const h=f.hold(factorPath+'/verify','A1');await f.launch('verify',[{factorId:FACTOR,code:'123456'}]);await f.wait(h);await f.switchTo('B',other);await f.first.waitForFunction(()=>window.__scopeCurrent===false);h.release();const result=await f.settle(),left=await f.state(),right=await f.state(other);assert.equal(result.code,'account_session_changed');assert.equal(left.current,'B');assert.equal(right.current,'B');assert.ok(!left.realtime.includes('A2'));assert.ok(!right.realtime.includes('A2'));record('cross-tab verified race',f,{result:{ok:result.ok,code:result.code},left,right});await clean(f);
 });
 sdkTest('normal factor removal refreshes exactly once; refresh refusal preserves original session without retry',async t=>{
  for(const fail of [false,true]){const f=await fixture(browser,t,{initialSession:'A2'});await f.start();if(fail)f.failRefresh();const result=await f.invoke('remove',[FACTOR]),state=await f.state();assert.equal(result.ok,!fail);assert.equal(state.current,fail?'A2':'A1');assert.equal(f.calls.filter(c=>c.path===factorPath&&c.method==='DELETE').length,1);assert.equal(f.calls.filter(c=>c.path==='/auth/v1/token').length,1);assert.ok(f.calls.filter(c=>c.path===factorPath||c.path==='/auth/v1/token').every(c=>c.bearerTag==='A2'));record('remove refresh '+(fail?'refused':'success'),f,{result:{ok:result.ok,code:result.code},state});await clean(f);}
 });
 sdkTest('a verify response that remains AAL1 never adopts or announces elevated authority',async t=>{
  const f=await fixture(browser,t,{verifyReply:'A1'});await f.start();const result=await f.invoke('verify',[{factorId:FACTOR,code:'123456'}]),state=await f.state();assert.equal(result.ok,false);assert.equal(state.current,'A1');assert.ok(!state.events.some(e=>e.token==='A2'));assert.equal(f.calls.filter(c=>c.path.endsWith('/verify')).length,1);record('malformed non-elevated verify response',f,{result:{ok:result.ok,code:result.code},state});await clean(f);
 });
 sdkTest('explicit cancellation of its own unverified enrollment deletes once without refresh or publication',async t=>{
  const f=await fixture(browser,t);await f.start();const enrollment=await f.invoke('enroll',[{factorType:'totp',friendlyName:'Synthetic cancellation'}]);assert.equal(enrollment.value.id,ENROLLED_FACTOR);const before=await f.state();const cancelled=await f.invoke('cancelEnrollment',[ENROLLED_FACTOR]),state=await f.state();assert.equal(cancelled.ok,true);assert.deepEqual(state,before);assert.equal(f.calls.filter(c=>c.method==='DELETE').length,1);assert.equal(f.calls.find(c=>c.method==='DELETE').path,'/auth/v1/factors/'+ENROLLED_FACTOR);assert.equal(f.calls.find(c=>c.method==='DELETE').bearerTag,'A1');assert.equal(f.calls.filter(c=>c.path==='/auth/v1/token').length,0);record('explicit pre-verify cancellation',f,{state});await clean(f);
 });
 sdkTest('foreign, missing, remotely verified and post-verification cancellation never deletes or compensates automatically',async t=>{
  for(const kind of ['foreign','missing','verified','verificationAttempt']){const options={...(kind==='missing'?{omitEnrollment:true}:{}),...(kind==='verified'?{enrollmentStatus:'verified'}:{}),...(kind==='verificationAttempt'?{verifyReply:'A1'}:{})};const f=await fixture(browser,t,options);await f.start();await f.invoke('enroll',[{factorType:'totp',friendlyName:'Synthetic cancellation bound'}]);if(kind==='verificationAttempt'){const attempted=await f.invoke('verify',[{factorId:ENROLLED_FACTOR,code:'123456'}]);assert.equal(attempted.ok,false);assert.equal(f.calls.filter(c=>c.method==='DELETE').length,0);}
   const cancelled=await f.invoke('cancelEnrollment',[kind==='foreign'?FACTOR:ENROLLED_FACTOR]);assert.equal(cancelled.ok,kind==='missing');if(kind!=='missing')assert.equal(cancelled.code,'account_session_changed');assert.equal(f.calls.filter(c=>c.method==='DELETE').length,0);assert.equal(f.calls.filter(c=>c.path==='/auth/v1/token').length,0);assert.equal((await f.state()).current,'A1');record('cancellation exclusion '+kind,f,{result:{ok:cancelled.ok,code:cancelled.code}});await clean(f);}
 });
 sdkTest('replacement during cancellation ownership read prevents DELETE with either actor token',async t=>{
  const f=await fixture(browser,t);await f.start();await f.invoke('enroll',[{factorType:'totp',friendlyName:'Synthetic cancellation race'}]);const h=f.hold('/auth/v1/user','A1');await f.launch('cancelEnrollment',[ENROLLED_FACTOR]);await f.wait(h);await f.switchTo('B');h.release();const result=await f.settle(),state=await f.state();assert.equal(result.code,'account_session_changed');assert.equal(state.current,'B');assert.equal(f.calls.filter(c=>c.method==='DELETE').length,0);assert.equal(f.calls.filter(c=>c.path==='/auth/v1/token').length,0);record('held cancellation owner read',f,{result:{ok:result.ok,code:result.code},state});await clean(f);
 });
 sdkTest('missing WebLocks and custom primary storage refuse scope before any MFA mutation',async t=>{
  for(const options of [{unsupported:true},{customStorage:true}]){const f=await fixture(browser,t,options);const result=await f.first.evaluate(async()=>{try{await window.__sdk.createAccountMfaScope(window.__main,(await window.__main.auth.getSession()).data.session,{isCurrent:()=>true});return{ok:true};}catch(e){return{ok:false,code:e.code};}});assert.deepEqual(result,{ok:false,code:'mfa_session_handoff_unavailable'});assert.equal(f.calls.filter(c=>c.path.startsWith('/auth/v1/factors')).length,0);record('unsupported facade '+Object.keys(options)[0],f,{result});await clean(f);}
 });
 sdkTest('factory initialization/disposal, user failure and cancellation retain no transient listeners or channels',async t=>{
  const f=await fixture(browser,t);await f.first.evaluate(()=>{window.__extraPrimarySubscriptions=0;const original=window.__main.auth.onAuthStateChange.bind(window.__main.auth);window.__main.auth.onAuthStateChange=(...args)=>{window.__extraPrimarySubscriptions++;const value=original(...args),stop=value.data.subscription.unsubscribe.bind(value.data.subscription);value.data.subscription.unsubscribe=()=>{window.__extraPrimarySubscriptions--;return stop();};return value;};window.__scopeResources=()=>({visibility:window.__mfaVisibility.size,channels:window.__mfaActiveChannels.size,reporters:globalThis[Symbol.for('haiedu.client-failure-reporters.v1')]?.reporters.size??0,extraPrimarySubscriptions:window.__extraPrimarySubscriptions});window.__resourceBaseline=window.__scopeResources();});
  const baseline=await f.first.evaluate(()=>window.__resourceBaseline);
  const same=async()=>{await f.first.waitForFunction(()=>JSON.stringify(window.__scopeResources())===JSON.stringify(window.__resourceBaseline));assert.deepEqual(await f.first.evaluate(()=>window.__scopeResources()),baseline);};
  for(let n=0;n<3;n++){await f.start();await f.first.evaluate(()=>window.__scope.dispose());await same();}
  f.failUser();await assert.rejects(f.start());await same();
  const hold=f.hold('/auth/v1/user','A1');const creating=f.start().then(()=>({ok:true}),()=>({ok:false}));await f.wait(hold);await f.first.evaluate(()=>window.__scopeCurrent=false);hold.release();assert.equal((await creating).ok,false);await same();assert.equal(f.calls.filter(c=>c.path.startsWith('/auth/v1/factors')).length,0);record('factory lifecycle cleanup',f,{baseline,after:await f.first.evaluate(()=>window.__scopeResources())});await clean(f);
 });
 sdkTest('actual admin-security HTML/controller and SDK reload fresh AAL after enrollment, backup verification and removal',async t=>{
  const f=await fixture(browser,t,{bridge:true}),p=f.first;await p.goto(ORIGIN+'/admin-security.html');await f.boot();await p.evaluate(async()=>{window.__haieduSupabaseClient=window.__main;await import('/admin-security.js');});
  await expect(p.locator('#securityConsole')).toBeVisible();await expect(p.locator('#aalBadge')).toContainText('AAL1');
  await p.locator('#startEnrollBtn').click();await expect(p.locator('#enrollmentDetails')).toBeVisible();await p.locator('#enrollCode').fill('123456');await p.locator('#enrollVerifyForm button[type=submit]').click();await expect(p.locator('#aalBadge')).toContainText('AAL2');await expect(p.locator('#factorList [data-remove-factor]')).toHaveCount(0);assert.equal((await f.state()).current,'A2');
  await p.locator('#addBackupBtn').click();await p.locator('#startEnrollBtn').click();await expect(p.locator('#enrollmentDetails')).toBeVisible();await p.locator('#enrollCode').fill('123456');await p.locator('#enrollVerifyForm button[type=submit]').click();await expect(p.locator('#factorList [data-remove-factor]')).toHaveCount(2);await expect(p.locator('#aalBadge')).toContainText('AAL2');
  p.once('dialog',dialog=>dialog.accept());await p.locator('[data-remove-factor="'+BACKUP_FACTOR+'"]').click();await expect(p.locator('#aalBadge')).toContainText('AAL1');await expect(p.locator('#challengePanel')).toBeVisible();await expect(p.locator('#challengeFactor option')).toHaveCount(1);assert.equal((await f.state()).current,'A1');assert.equal(f.calls.filter(c=>c.method==='DELETE').length,1);assert.equal(f.calls.find(c=>c.method==='DELETE').path,'/auth/v1/factors/'+BACKUP_FACTOR);assert.equal(f.calls.filter(c=>c.path==='/auth/v1/token').length,1);record('actual admin-security normal flow bridge',f,{state:await f.state(),uiSources:Object.fromEntries(f.servedFiles),fixtureBoundary:'Actual HTML and controller manually imported after real canonical client bootstrap; ancillary ux.js/role-layout.js omitted, controlled Auth/REST only.'});await clean(f);
 });
}
