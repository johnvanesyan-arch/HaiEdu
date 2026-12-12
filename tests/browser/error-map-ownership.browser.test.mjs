// Native actual-module proof; all service/Auth/metadata replies are controlled
// local doubles. No DB, provider, external fetch or real assignment is used.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {installTransitionBrowserFixture,transitionPlan} from '../fixtures/curriculum-transition-browser.mjs';
const origin='https://own-map.test',beforeSource=process.env.OWN_MAP_BEFORE==='1';
const evidence='/workspace/work/sprint-18/localization/evidence';
const manifest=beforeSource?JSON.parse(await readFile(path.join(evidence,'baseline-manifest.json'),'utf8')):null;
const assigned=new Set(['curriculum-transition.js','config.js','content-misconceptions.js','content-materials.js','teacher-feedback.mjs','written-work.mjs','supplementary-resources.mjs','resource-assignments.mjs','writing-assignments.mjs','exact-number-ui.mjs','teacher-task-editor.mjs']);
const served=new Map();let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();if(process.env.OWN_MAP_BINDINGS){await mkdir(path.dirname(process.env.OWN_MAP_BINDINGS),{recursive:true});await writeFile(process.env.OWN_MAP_BINDINGS,JSON.stringify({kind:'source-bindings-only',beforeSource,files:[...served.values()].sort((a,b)=>a.path.localeCompare(b.path))},null,2)+'\n');}});
async function source(name){const relative='web/'+name;const file=beforeSource&&assigned.has(name)?path.join(evidence,'blobs',manifest.files[relative]):path.resolve(relative);const body=await readFile(file),sha256=createHash('sha256').update(body).digest('hex');if(beforeSource&&assigned.has(name))assert.equal(sha256,manifest.files[relative]);served.set(relative,{path:relative,sha256,retainedBaseline:beforeSource&&assigned.has(name)});return body;}
async function surface(t,{operator=false,width=1280}={}){
 const context=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block'});t.after(()=>context.close());const page=await context.newPage(),errors=[],external=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
 if(operator)await page.addInitScript(installTransitionBrowserFixture);
 await context.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin);return route.abort('blockedbyclient');}
  if(url.pathname==='/harness')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><body><main id="root"></main></body></html>'});
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://synthetic.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic-public";'});
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=(_u,_k,o)=>window.__transitionCreateClient?.(o)??window.__ownClient;export const createReadOnlyClient=(_u,_k,o)=>window.__transitionCreateClient(o,true);'});
  const name=url.pathname.slice(1);if(name.includes('..')||!name)return route.abort('blockedbyclient');
  try{return route.fulfill({contentType:({'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml'})[path.extname(name)]||'application/octet-stream',body:await source(name)});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin+(operator?'/curriculum-transition.html':'/harness'));
 return {page,errors,external};
}
async function capture(page,name){if(!process.env.OWN_MAP_SCREENSHOTS_DIR)return;await mkdir(process.env.OWN_MAP_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.OWN_MAP_SCREENSHOTS_DIR,name+'.png'),fullPage:true});}
function installAssignmentFixture(kind){
 const id=n=>'79000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const context={assignmentId:id(1),curriculumReleaseId:id(2),unitId:id(3),className:'Synthetic class',schoolName:'Synthetic school'};
 const material={id:id(5),version:1,fingerprint:'m'.repeat(64),provider:'teacher',definition:{title:'Synthetic material',locale:'hy',purpose:'reading',description:'Synthetic description',format:'link'}};
 const task={id:id(6),version:1,fingerprint:'t'.repeat(64),definition:{title:'Synthetic task',locale:'hy',prompt:'Synthetic instruction',minWords:1,maxWords:50,assistance:{policy:''},criteria:[]}};
 const roster=[{enrollmentId:id(7),studentName:'Synthetic learner'}];
 const calls=[],failures=[];window.__ownCalls=calls;
 const client={auth:{getSession:async()=>({data:{session:{user:{id:id(8)}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},functions:{invoke:async(name,{body})=>{
  calls.push(structuredClone({name,body}));const action=body.action;
  if(['assign','cancel'].includes(action)&&failures.length){const code=failures.shift(),status=code==='rate_limit_exceeded'?429:409;return{data:{error:code},error:{message:code,context:new Response(JSON.stringify({error:code,...(status===429?{retryAfterSeconds:5}:{})}),{status,headers:status===429?{'Retry-After':'5'}:{}})}};}
  const common={version:'writing-assignments-v1',readOnly:false,hasMore:false,nextOffset:1};
  if(action==='catalog')return{data:{...common,tasks:[task]}};
  if(action==='preview')return{data:{...common,material,task,roster,rosterFingerprint:'r'.repeat(64),alreadyAssigned:[],total:1}};
  if(['assign','cancel','get'].includes(action))return{data:{...common,assignment:{id:id(9),revision:1,context,material,task,recipientCount:1,status:action==='cancel'?'canceled':'assigned',assignedAt:'2026-12-12T12:00:00Z'},recipients:roster}};
  throw Error('unexpected_synthetic_action');
 }}};
 window.__ownClient=client;window.__ownContext=context;window.__ownMaterial=material;window.__ownNextError=code=>failures.push(code);
}
async function assignment(t,kind){const ui=await surface(t);await ui.page.evaluate(installAssignmentFixture,kind);await ui.page.evaluate(async kind=>{
 const root=document.getElementById('root');if(kind==='resource'){const {mountTeacherResourceAssignments}=await import('/resource-assignments.mjs');window.__ownView=mountTeacherResourceAssignments({root,client:window.__ownClient,context:window.__ownContext,materialId:window.__ownMaterial.id});}
 else{const {mountTeacherWritingAssignments}=await import('/writing-assignments.mjs');window.__ownView=mountTeacherWritingAssignments({root,client:window.__ownClient,context:window.__ownContext});}
 },kind);if(kind==='writing'){await ui.page.locator('[data-wa-task]').click();await ui.page.locator('[data-wa-recipients]').click();}
 const hooks=kind==='resource'?{send:'[data-assignment-send]',retry:'[data-assignment-retry-send]',cancel:'[data-assignment-cancel]',reason:'[data-assignment-cancel-reason]',retryCancel:'[data-assignment-retry-cancel]',message:'[data-assignment-message]'}:{send:'[data-wa-send]',retry:'[data-wa-retry]',cancel:'[data-wa-cancel]',reason:'[data-wa-reason]',retryCancel:'[data-wa-retry]',message:'[data-wa-message]'};
 await expect(ui.page.locator(hooks.send)).toBeEnabled();return{...ui,hooks};}
for(const kind of ['resource','writing']){
 test(kind+' inherited send/cancel names retain exact pending request and explicit retry',async t=>{
  const {page:p,errors,external,hooks:h}=await assignment(t,kind);
  await p.evaluate(()=>window.__ownNextError('constructor'));await p.locator(h.send).click();await expect(p.locator('#root')).not.toHaveAttribute('aria-busy','true');await capture(p,kind+'-pending-constructor');await expect(p.locator(h.message)).toContainText(/[Հհ]աստատումը չի ստացվել/);
  await expect(p.locator(h.retry)).toBeVisible();assert.equal(await p.evaluate(()=>window.__ownCalls.filter(x=>x.body.action==='assign').length),1);assert.equal(await p.evaluate(()=>window.__ownView.hasUnsaved()),true);assert.equal(await p.evaluate(()=>window.__ownView.canLeave()),false);
  await p.locator(h.retry).click();await expect(p.locator(h.cancel)).toBeAttached();
  const sent=await p.evaluate(()=>window.__ownCalls.filter(x=>x.body.action==='assign'));assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);
  await p.locator(h.cancel).evaluate(el=>el.closest('details').open=true);await p.locator(h.reason).fill('Synthetic withdrawal reason');await p.evaluate(()=>window.__ownNextError('toString'));await p.locator(h.cancel).click();await expect(p.locator(h.retryCancel)).toBeVisible();
  assert.equal(await p.evaluate(()=>window.__ownCalls.filter(x=>x.body.action==='cancel').length),1);assert.equal(await p.evaluate(()=>window.__ownView.hasUnsaved()),true);await p.locator(h.retryCancel).click();
  const cancelled=await p.evaluate(()=>window.__ownCalls.filter(x=>x.body.action==='cancel'));assert.equal(cancelled.length,2);assert.deepEqual(cancelled[0],cancelled[1]);await expect(p.locator(h.message)).toContainText(/[Չչ]եղարկ/);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 });
 test(kind+' known refusal and rate refusal still release pending state',async t=>{
  const {page:p,errors,external,hooks:h}=await assignment(t,kind);
  for(const code of ['assignment_forbidden','rate_limit_exceeded']){await p.evaluate(code=>window.__ownNextError(code),code);await p.locator(h.send).click();await expect(p.locator(h.send)).toBeEnabled();await expect(p.locator(h.retry)).toBeHidden();assert.equal(await p.evaluate(()=>window.__ownView.hasUnsaved()),false);await expect(p.locator(h.message)).toContainText(code==='rate_limit_exceeded'?'սպասել 5':'հասանելիությունն ավարտվել');}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 });
}
for(const code of ['constructor','toString'])test('operator preview '+code+' uses original safe fallback, not inherited function text',async t=>{
 const {page:p,errors,external}=await surface(t,{operator:true,width:390});await expect(p.getByTestId('plan-file')).toBeVisible();
 await p.getByTestId('plan-file').setInputFiles({name:'synthetic-plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(transitionPlan()))});await expect(p.getByTestId('preview')).toBeEnabled();
 await p.evaluate(code=>window.__transitionFixture.next('preview',{kind:'error',code,status:400}),code);await p.getByTestId('preview').click();
 await expect(p.getByTestId('preview')).toBeEnabled();await capture(p,'operator-preview-'+code);await expect(p.locator('#operationMessage')).toHaveText('Չհաջողվեց ավարտել ստուգումը։ Ավտոմատ կրկնություն չի կատարվել։');assert.equal(await p.evaluate(()=>window.__transitionFixture.calls.filter(x=>x.body.action==='preview').length),1);await expect(p.getByTestId('prepare-request')).toBeHidden();
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
