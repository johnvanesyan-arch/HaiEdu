// Native actual-page/component checks with controlled per-account facades, not hosted/SDK acceptance.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {installMfaFixture,mfaOrigin} from '../fixtures/admin-mfa-account-browser.mjs';
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
async function fixture(t,seed={}){
  const context=await browser.newContext({serviceWorkers:'block'});t.after(()=>context.close());const {external}=await installMfaFixture(context,{seed});const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(5000);
  await page.goto(mfaOrigin+'/admin-security.html',{waitUntil:seed.holdInitial||seed.hold==='profile'||seed.hold==='state'?'commit':'load'});
  return{page,external,errors};
}
const ready=async(f,owner='A')=>{await expect(f.page.locator('#securityConsole')).toBeVisible();if(await f.page.locator('#challengePanel').isVisible())await expect(f.page.locator('#challengeFactor')).toContainText(owner+' factor');};
const waiting=(f,op,owner='A')=>f.page.waitForFunction(({op,owner})=>window.__mfaFixture.pending(op,owner),{op,owner});
async function change(f,next){await f.page.evaluate(next=>window.__mfaFixture.change(next),next);}
async function release(f,op,owner='A'){await f.page.evaluate(({op,owner})=>window.__mfaFixture.release(op,owner),{op,owner});}
async function clean(f,allowLegacy=false){assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);assert.doesNotMatch(await f.page.locator('body').innerText(),/PRIVATE_CANARY|SECRET-A/);if(!allowLegacy)assert.equal(await f.page.evaluate(()=>window.__mfaFixture.calls.filter(c=>c.legacy||c.op==='main-refresh').length),0);}
async function immediateCleared(f){await expect(f.page.locator('#enrollmentSecret')).toBeEmpty();await expect(f.page.locator('#challengeCode')).toBeEmpty();await expect(f.page.locator('#enrollCode')).toBeEmpty();assert.equal(await f.page.locator('#enrollmentQr').getAttribute('src'),null);}

test('pending initial reads cannot overwrite B or reenter a denied account',async t=>{
  for(const op of ['profile','state'])for(const denyB of [false,true]){
    const f=await fixture(t,{hold:op,denyB});await waiting(f,op);await change(f,'B');
    if(denyB){await expect(f.page.locator('#authPanel')).toBeVisible();await expect(f.page.locator('#securityConsole')).toBeHidden();}else await ready(f,'B');
    await release(f,op);await f.page.waitForLoadState('load');
    if(denyB)await expect(f.page.locator('#securityConsole')).toBeHidden();else await expect(f.page.locator('#challengeFactor')).toContainText('B factor');
    const calls=await f.page.evaluate(()=>window.__mfaFixture.calls);for(const c of calls.filter(c=>c.op==='profile'))assert.equal(c.profileId,c.owner==='A'?'79000000-0000-4000-8000-000000000001':'79000000-0000-4000-8000-000000000002');
    if(denyB)assert.equal(calls.some(c=>c.owner==='B'&&c.op==='state'),false);await clean(f,true);
  }
});

test('late initial getSession cannot reset an observed newer owner',async t=>{
  const f=await fixture(t,{holdInitial:true});await f.page.waitForFunction(()=>window.__mfaFixture.initialHeld.length===1);await change(f,'B');await ready(f,'B');
  await f.page.evaluate(()=>window.__mfaFixture.releaseInitial());await f.page.waitForLoadState('load');await expect(f.page.locator('#challengeFactor')).toContainText('B factor');assert.equal(await f.page.evaluate(()=>window.__mfaFixture.calls.some(c=>c.owner==='A')),false);await clean(f);
});

test('late enrollment success and errors are isolated across B, signout, and ABA',async t=>{
  for(const error of [false,true])for(const next of ['B',null,'ABA']){
    const f=await fixture(t,{factorCount:0});await ready(f);await f.page.evaluate(error=>window.__mfaFixture.hold('enroll','A',error),error);await f.page.locator('#startEnrollBtn').click();await waiting(f,'enroll');
    await change(f,next==='ABA'?'B':next);if(next==='ABA')await change(f,'A');await release(f,'enroll');
    if(next===null)await expect(f.page.locator('#securityConsole')).toBeHidden();else await ready(f,next==='ABA'?'A':'B');
    await immediateCleared(f);await expect(f.page.locator('#enrollmentDetails')).toBeHidden();await expect(f.page.locator('#securityMessage')).toBeEmpty();await clean(f);
  }
});

test('late verification success and errors never adopt A or navigate after B, signout, or ABA',async t=>{
  for(const error of [false,true])for(const next of ['B',null,'ABA']){
    const f=await fixture(t);await ready(f);await f.page.evaluate(error=>window.__mfaFixture.hold('verify','A',error),error);await f.page.locator('#challengeCode').fill('123456');await f.page.locator('#challengeForm button').click();await waiting(f,'verify');
    await change(f,next==='ABA'?'B':next);if(next==='ABA')await change(f,'A');await release(f,'verify');
    if(next===null)await expect(f.page.locator('#securityConsole')).toBeHidden();else await ready(f,next==='ABA'?'A':'B');
    assert.equal(f.page.url(),mfaOrigin+'/admin-security.html');assert.deepEqual(await f.page.evaluate(()=>window.__mfaFixture.adoptions),[]);await immediateCleared(f);await expect(f.page.locator('#securityMessage')).toBeEmpty();await clean(f);
  }
});

test('late removal never refreshes or reports for a replacement account',async t=>{
  for(const error of [false,true])for(const next of ['B',null,'ABA']){
    const f=await fixture(t,{aal:'aal2',factorCount:2});await ready(f);await f.page.evaluate(error=>window.__mfaFixture.hold('remove','A',error),error);await f.page.locator('[data-remove-factor]').first().click();await waiting(f,'remove');
    await change(f,next==='ABA'?'B':next);if(next==='ABA')await change(f,'A');await release(f,'remove');
    if(next===null)await expect(f.page.locator('#securityConsole')).toBeHidden();else await ready(f,next==='ABA'?'A':'B');
    assert.equal(await f.page.evaluate(()=>window.__mfaFixture.calls.filter(c=>['isolated-refresh','main-refresh'].includes(c.op)).length),0);await expect(f.page.locator('#securityMessage')).toBeEmpty();await clean(f);
  }
});

test('one mutation is pending and stale finally cannot unlock a newer account action',async t=>{
  const f=await fixture(t,{factorCount:0});await ready(f);await f.page.evaluate(()=>window.__mfaFixture.hold('enroll'));await f.page.locator('#startEnrollBtn').click();await waiting(f,'enroll');
  await expect(f.page.locator('#startEnrollBtn')).toBeDisabled();await f.page.evaluate(()=>{document.getElementById('startEnrollBtn').dispatchEvent(new Event('click'));document.getElementById('enrollVerifyForm').dispatchEvent(new Event('submit',{cancelable:true}));});
  assert.equal(await f.page.evaluate(()=>window.__mfaFixture.calls.filter(c=>c.op==='enroll').length),1);
  await change(f,'B');await ready(f,'B');await f.page.evaluate(()=>window.__mfaFixture.hold('enroll','B'));await f.page.locator('#startEnrollBtn').click();await waiting(f,'enroll','B');await release(f,'enroll');
  await expect(f.page.locator('#startEnrollBtn')).toBeDisabled();await release(f,'enroll','B');await expect(f.page.locator('#enrollmentSecret')).toHaveText('SECRET-B');await expect(f.page.locator('#enrollVerifyForm button')).toBeEnabled();await clean(f);
});

test('same-session refresh preserves pending facade and form state while next scope uses new token',async t=>{
  const f=await fixture(t,{factorCount:0});await ready(f);await f.page.evaluate(()=>window.__mfaFixture.hold('enroll'));await f.page.locator('#startEnrollBtn').click();await waiting(f,'enroll');const oldToken=await f.page.evaluate(()=>window.__mfaFixture.calls.find(c=>c.op==='enroll').token);
  await f.page.evaluate(()=>window.__mfaFixture.refresh());await expect(f.page.locator('#startEnrollBtn')).toBeDisabled();await release(f,'enroll');await expect(f.page.locator('#enrollmentSecret')).toHaveText('SECRET-A');await f.page.locator('#enrollCode').fill('123456');await f.page.evaluate(()=>window.__mfaFixture.refresh());await expect(f.page.locator('#enrollCode')).toHaveValue('123456');
  await f.page.locator('#enrollVerifyForm button').click();await expect(f.page.locator('#securityMessage')).toHaveText('Սարքը կապված է։');
  assert.notEqual(await f.page.evaluate(()=>window.__mfaFixture.calls.find(c=>c.op==='verify').token),oldToken);assert.equal(await f.page.evaluate(()=>window.__mfaFixture.scopes.filter(c=>c.token===window.__mfaFixture.calls.find(c=>c.op==='enroll').token).length),2);assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
  await f.page.evaluate(()=>{document.getElementById('enrollCode').value='654321';window.__mfaFixture.replaceSession();});await ready(f);await immediateCleared(f);await clean(f);
});

test('signout click and pagehide clear secrets before any late work can complete',async t=>{
  for(const event of ['signout','pagehide']){
    const f=await fixture(t,{factorCount:0,holdSignout:true});await ready(f);await f.page.locator('#startEnrollBtn').click();await expect(f.page.locator('#enrollmentSecret')).toHaveText('SECRET-A');await f.page.locator('#enrollCode').fill('123456');await f.page.evaluate(()=>window.__mfaFixture.hold('verify'));await f.page.locator('#enrollVerifyForm button').click();await waiting(f,'verify');
    if(event==='signout'){await f.page.locator('#signOutBtn').click();await f.page.waitForFunction(()=>window.__mfaFixture.signoutHeld.length===1);const call=await f.page.evaluate(()=>window.__mfaFixture.calls.find(c=>c.op==='signout'));assert.equal(call.consoleHidden,true);assert.equal(call.secret,'');}
    else await f.page.evaluate(()=>dispatchEvent(new Event('pagehide')));
    await expect(f.page.locator('#securityConsole')).toBeHidden();await immediateCleared(f);await release(f,'verify');assert.deepEqual(await f.page.evaluate(()=>window.__mfaFixture.adoptions),[]);await clean(f);
  }
});

test('successful verification and removal reload state with the newly adopted token',async t=>{
  const enrolled=await fixture(t,{factorCount:0});await ready(enrolled);await enrolled.page.locator('#startEnrollBtn').click();await expect(enrolled.page.locator('#enrollmentSecret')).toHaveText('SECRET-A');await enrolled.page.locator('#enrollCode').fill('123456');await enrolled.page.locator('#enrollVerifyForm button').click();await expect(enrolled.page.locator('#securityConsole')).toHaveAttribute('data-assurance','verified');await expect(enrolled.page.locator('#factorPanel')).toBeVisible();await immediateCleared(enrolled);
  const enrollmentCalls=await enrolled.page.evaluate(()=>window.__mfaFixture.calls);assert.notEqual(enrollmentCalls.filter(c=>c.op==='state').at(-1).token,enrollmentCalls.find(c=>c.op==='verify').token);await clean(enrolled);
  const removed=await fixture(t,{aal:'aal2',factorCount:2});await ready(removed);await removed.page.locator('[data-remove-factor]').first().click();await expect(removed.page.locator('#securityConsole')).not.toHaveAttribute('data-assurance','verified');await expect(removed.page.locator('#challengePanel')).toBeVisible();await expect(removed.page.locator('#challengeFactor option')).toHaveCount(1);
  const removalCalls=await removed.page.evaluate(()=>window.__mfaFixture.calls);assert.notEqual(removalCalls.filter(c=>c.op==='state').at(-1).token,removalCalls.find(c=>c.op==='remove').token);assert.equal(removalCalls.filter(c=>c.op==='isolated-refresh').length,1);await clean(removed);
});

test('persisted pageshow safely reloads the disposed page',async t=>{
  const f=await fixture(t);await ready(f);await f.page.evaluate(()=>dispatchEvent(new Event('pagehide')));await expect(f.page.locator('#securityConsole')).toBeHidden();await f.page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await f.page.waitForFunction(()=>document.getElementById('securityConsole')&&!document.getElementById('securityConsole').classList.contains('hidden'));await ready(f);await clean(f);
});

test('retained-session logout failures recover fresh controls without restoring secrets or compensating',async t=>{
  for(const signoutFailure of ['returned','thrown']){
    const f=await fixture(t,{factorCount:0,signoutFailure});await ready(f);await f.page.locator('#startEnrollBtn').click();await expect(f.page.locator('#enrollmentSecret')).toHaveText('SECRET-A');await f.page.locator('#enrollCode').fill('123456');
    await f.page.locator('#signOutBtn').click();await f.page.waitForFunction(()=>window.__mfaFixture.calls.some(c=>c.op==='signout'));await ready(f);await expect(f.page.locator('#startEnrollBtn')).toBeEnabled();await expect(f.page.locator('#signOutBtn')).toBeEnabled();await immediateCleared(f);await expect(f.page.locator('#enrollmentDetails')).toBeHidden();
    const result=await f.page.evaluate(()=>({actor:window.__mfaFixture.actor(),calls:window.__mfaFixture.calls}));assert.equal(result.actor,'A');assert.equal(result.calls.filter(c=>c.op==='profile').length,2);assert.equal(result.calls.filter(c=>c.op==='state').length,2);assert.equal(result.calls.filter(c=>c.op==='signout').length,1);assert.equal(result.calls.some(c=>['verify','remove','isolated-refresh','main-refresh','cancelEnrollment'].includes(c.op)),false);assert.equal(f.page.url(),mfaOrigin+'/admin-security.html');await clean(f);
  }
});

test('logout captured session refuses an unobserved B and ignores stale A recovery reads',async t=>{
  const replaced=await fixture(t);await ready(replaced);await replaced.page.evaluate(()=>window.__mfaFixture.sessionReadSteps.push({actor:'B'}));await replaced.page.locator('#signOutBtn').click();await ready(replaced,'B');await expect(replaced.page.locator('#challengeCode')).toBeEnabled();
  assert.equal(await replaced.page.evaluate(()=>window.__mfaFixture.calls.filter(c=>c.op==='signout').length),0);assert.equal(await replaced.page.evaluate(()=>window.__mfaFixture.actor()),'B');await immediateCleared(replaced);await clean(replaced);
  const stale=await fixture(t,{factorCount:0,signoutFailure:'returned'});await ready(stale);await stale.page.evaluate(()=>window.__mfaFixture.sessionReadSteps.push({},{},{},{hold:true}));await stale.page.locator('#signOutBtn').click();await stale.page.waitForFunction(()=>window.__mfaFixture.sessionHeld.length===1);await change(stale,'B');await ready(stale,'B');await stale.page.evaluate(()=>window.__mfaFixture.releaseSession());await ready(stale,'B');await expect(stale.page.locator('#startEnrollBtn')).toBeEnabled();
  const reads=await stale.page.evaluate(()=>window.__mfaFixture.calls);assert.equal(reads.filter(c=>c.op==='profile'&&c.owner==='A').length,1);assert.equal(reads.filter(c=>c.op==='profile'&&c.owner==='B').length,1);assert.equal(reads.filter(c=>c.op==='signout'&&c.owner==='B').length,0);await immediateCleared(stale);await clean(stale);
});
