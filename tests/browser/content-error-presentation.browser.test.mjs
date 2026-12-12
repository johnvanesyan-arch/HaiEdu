import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {errorTextHy} from '../../web/interface-errors.hy.mjs';
import {rateLimitFallback} from '../../web/rate-budget-feedback.mjs';

// Actual modules/HTML/styles, controlled provider and Auth, no live account/API.
const origin='https://content-errors.test';
const canary='PRIVATE-CONTENT-CANARY relation example_internal';
const selected=['content.js','content-guides.js','content-review-workflow.js','content-evidence-page.js','content-curriculum.js','home-dashboard.js'];
const baselinePath=process.env.HAIEDU_CONTENT_BASELINE_MANIFEST;
const baseline=baselinePath?JSON.parse(await readFile(baselinePath,'utf8')):null;
const shots=process.env.HAIEDU_CONTENT_SCREENSHOTS_DIR;
const bindings={},servedBindings={};
async function source(name){
 const value=baseline&&selected.includes(name)?await readFile(new URL(`blobs/${baseline.files['web/'+name]}`,new URL('file://'+baselinePath))):await readFile(new URL('../../web/'+name,import.meta.url));
 servedBindings['web/'+name]=createHash('sha256').update(value).digest('hex');
 if(selected.includes(name))bindings['web/'+name]=servedBindings['web/'+name];
 return value;
}
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();if(process.env.HAIEDU_CONTENT_BINDINGS)await writeFile(process.env.HAIEDU_CONTENT_BINDINGS,JSON.stringify({baseline:!!baseline,selectedSources:bindings,servedSources:servedBindings,fixture:'actual source/HTML/styles; local provider/Auth doubles; all other network denied'},null,2)+'\n');});
async function fixture(t,path,{width=1365,zoom=1,scenario='unknown'}={}){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});t.after(()=>context.close());
 const page=await context.newPage(),errors=[],blocked=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({canary,scenario,zoom})=>{
  let session={user:{id:'fixture-A'}};const listeners=[];
  window.__contentErrors={scenario,calls:[],pending:[],hold:false};
  window.__authEvent=(event,userId)=>{session=userId?{user:{id:userId}}:null;listeners.forEach(f=>f(event,session));};
  const dashboard={items:[{id:'item-A'},{id:'item-B'}],stats:{},catalog:{grades:[],subjects:[],programs:[],units:[{id:'unit-A',programId:'programme-A',code:'UNIT-A',titleHy:'Բաժին'}]}};
  window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:f=>{listeners.push(f);return{data:{subscription:{unsubscribe(){}}}};},signOut:async()=>window.__authEvent('SIGNED_OUT',null)},functions:{invoke:async(name,{body})=>{
   const p=window.__contentErrors;p.calls.push({name,body});
   const respond=()=>{
    if(name==='get-content-quality-dashboard'&&!p.dashboardFail)return{data:dashboard};
    if(p.scenario==='success')return{data:name==='manage-content-guides'?{guides:[]}:{item:{reviewStatus:'needs_review'},reviews:[]}};
    const code=p.scenario==='known'?'content_admin_required':p.scenario==='rate'?'rate_limit_exceeded':'unknown_provider_failure';
    return{error:{message:canary,context:new Response(JSON.stringify({error:code,detail:canary}),{status:p.scenario==='rate'?429:500,headers:{'content-type':'application/json'}})}};
   };
   if(p.hold)return new Promise(resolve=>p.pending.push(()=>resolve(respond())));
   return respond();
  }}};
  document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.zoom=String(zoom);});
 },{canary,scenario,zoom});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin){blocked.push(url.origin);return route.abort('blockedbyclient');}
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="fixture-only";'});
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__haieduSupabaseClient; export {sessionOwner as accountSessionIdentity} from "./auth-session-publication.mjs"; export async function createAccountMfaScope(){throw Error("fixture_mfa_not_used");}'});
  if(['/ux.js','/role-layout.js','/home-practice-router.js','/home-assessment-router.js','/home-class.js'].includes(url.pathname))return route.fulfill({contentType:'text/javascript',body:'// unrelated shell fixture boundary'});
  if(url.pathname==='/home-probe.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./styles.css"></head><body><main><p id="modeMessage"></p></main><script type="module" src="./home-dashboard.js"></script></body></html>'});
  const name=url.pathname.slice(1);if(!/^[\w./-]+\.(?:html|css|js|mjs|svg|woff2)$/.test(name))return route.abort('blockedbyclient');
  let body;try{body=await source(name);}catch{return route.abort('blockedbyclient');}
  if(name==='content.js')body=Buffer.concat([body,Buffer.from('\nwindow.__contentHooks={selectItem,refresh};')]);
  if(name==='content-curriculum.js')body=Buffer.concat([body,Buffer.from('\nwindow.__catalogHooks={refreshData};')]);
  if(name==='home-dashboard.js')body=Buffer.concat([body,Buffer.from('\nwindow.__homeHooks={startRequiredRemediation};')]);
  const type=name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.woff2')?'font/woff2':'text/javascript';
  return route.fulfill({contentType:type,body});
 });
 await page.goto(origin+'/'+path,{waitUntil:'load'});
 return {page,errors,blocked};
}
for(const {width,zoom,label}of[{width:1365,zoom:1,label:'desktop'},{width:390,zoom:2,label:'phone-200'}])test(`editor unknown error uses existing copy at ${label}`,async t=>{
 const f=await fixture(t,'content-item.html?id=item-A',{width,zoom});
 await expect(f.page.locator('#detailPanel .message')).not.toBeEmpty();
 if(shots){await mkdir(shots,{recursive:true});await f.page.screenshot({path:shots+`/editor-${label}.png`,fullPage:true});}
 await expect(f.page.locator('#detailPanel .message')).toHaveText(errorTextHy.operationFailed);
 assert.equal((await f.page.locator('body').innerText()).includes(canary),false);
 assert.deepEqual(f.errors,[]);assert.deepEqual(f.blocked,[]);
});
test('editor known/rate messages survive and late selected-item/account results remain discarded',async t=>{
 const f=await fixture(t,'content-item.html?id=item-A',{scenario:'known'}),p=f.page;
 await expect(p.locator('#detailPanel .message')).toHaveText('Այս բաժինը հասանելի է միայն բովանդակության ստուգողին կամ հարթակի ադմինիստրատորին։');
 await p.evaluate(()=>{window.__contentErrors.scenario='rate';return window.__contentHooks.selectItem('item-B');});
 await expect(p.locator('#detailPanel .message')).toHaveText(rateLimitFallback);
 await p.evaluate(()=>{window.__contentErrors.hold=true;void window.__contentHooks.selectItem('item-A');});
 await expect.poll(()=>p.evaluate(()=>window.__contentErrors.pending.length)).toBe(1);
 await p.evaluate(()=>{window.__contentErrors.hold=false;window.__contentErrors.scenario='known';return window.__contentHooks.selectItem('item-B');});
 const current=await p.locator('#detailPanel').innerText();
 await p.evaluate(()=>{window.__contentErrors.scenario='unknown';window.__contentErrors.pending.shift()();});
 assert.equal(await p.locator('#detailPanel').innerText(),current);
 await p.evaluate(()=>{window.__contentErrors.hold=true;void window.__contentHooks.selectItem('item-A');});
 await expect.poll(()=>p.evaluate(()=>window.__contentErrors.pending.length)).toBe(1);
 await p.evaluate(()=>{window.__authEvent('SIGNED_OUT',null);window.__contentErrors.pending.shift()();});
 await expect(p.locator('#detailPanel')).toBeEmpty();assert.deepEqual(f.errors,[]);
});
test('guides render safe unknown errors through unchanged transport',async t=>{
 const g=await fixture(t,'content-guides.html');await expect(g.page.locator('#authMessage')).toHaveText(errorTextHy.operationFailed);assert.deepEqual(g.errors,[]);
});
test('evidence renders safe unknown errors through unchanged transport',async t=>{
 const e=await fixture(t,'content-evidence.html');await e.page.locator('#evidenceUnit').selectOption('UNIT-A');await expect(e.page.locator('#evidenceMessage')).toHaveText(errorTextHy.pilotEvidenceLoadFailed);assert.deepEqual(e.errors,[]);
});
test('review catch hides provider text',async t=>{
 const f=await fixture(t,'content-item.html?id=item-A'),p=f.page;
 await p.waitForFunction(()=>window.__contentHooks);
 await p.evaluate(()=>{document.getElementById('detailPanel').innerHTML='<div class="detail-heading">Fixture</div><section id="contentDecisionSection"></section>';});
 await expect(p.locator('#reviewHistorySection .message')).toHaveText(errorTextHy.reviewHistoryLoadFailed);assert.deepEqual(f.errors,[]);
});
test('catalogue summary hides provider text and retains account epochs',async t=>{
 const b=await fixture(t,'content-bank.html',{scenario:'success'});await b.page.waitForFunction(()=>window.__catalogHooks);
 await b.page.evaluate(()=>{window.__contentErrors.dashboardFail=true;window.__contentErrors.scenario='unknown';return window.__catalogHooks.refreshData({force:true});});
 await expect(b.page.locator('#curriculumSummary')).toHaveText(errorTextHy.contentRefreshFailed);
 await b.page.evaluate(()=>{window.__contentErrors.hold=true;void window.__catalogHooks.refreshData({force:true});});
 await expect.poll(()=>b.page.evaluate(()=>window.__contentErrors.pending.length)).toBe(1);
 await b.page.evaluate(()=>{window.__authEvent('SIGNED_OUT',null);document.getElementById('curriculumSummary').textContent='';window.__contentErrors.pending.shift()();});
 await expect(b.page.locator('#curriculumSummary')).toBeEmpty();assert.deepEqual(b.errors,[]);
});
test('Home direct remediation failure is fixed and sends no automatic retry',async t=>{
 const f=await fixture(t,'home-probe.html'),p=f.page;await p.waitForFunction(()=>window.__homeHooks);
 await p.evaluate(()=>window.__homeHooks.startRequiredRemediation('skill-A'));
 await expect(p.locator('#modeMessage')).toHaveText(errorTextHy.remediationStartFailed);
 assert.deepEqual(await p.evaluate(()=>window.__contentErrors.calls),[{name:'start-learning-session',body:{mode:'practice',targetSkillId:'skill-A'}}]);
 await p.evaluate(()=>{window.__contentErrors.scenario='rate';return window.__homeHooks.startRequiredRemediation('skill-A');});
 await expect(p.locator('#modeMessage')).toHaveText(rateLimitFallback);assert.deepEqual(f.errors,[]);
});
