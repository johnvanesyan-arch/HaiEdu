import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';

let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});
const origin='https://teacher-library.test';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const contexts=[0,1].map(i=>({assignmentId:id(10+i),curriculumReleaseId:id(20+i),unitId:id(30+i),subjectNameHy:i?'Անգլերեն':'Ֆիզիկա',gradeLabelHy:'7',unitTitleHy:'Բաժին '+(i+1),className:i?'7Բ':'7Ա',schoolName:'Փորձնական դպրոց',academicYearLabel:'2026–2027'}));
const scope=c=>Object.fromEntries(['assignmentId','curriculumReleaseId','unitId'].map(k=>[k,c[k]]));
const material=(n,overrides={})=>({id:id(100+n),resourceId:id(200+n),version:1,fingerprint:'fingerprint-'+n,status:'published',provider:'teacher',publishedAt:'2026-11-14T10:20:00Z',qa:{passed:true,fingerprint:'fingerprint-'+n},definition:{title:'Նյութ '+n,description:'Սինթետիկ ուսումնական նյութ',goal:'',topic:'Փորձարկում',format:'link',url:'https://example.invalid/material',sourceReference:'Synthetic fixture',locale:'hy',purpose:'reading',rightsConfirmed:true,assessmentSafe:true},...overrides});
const defaults=({service,body})=>service==='manage-resource-assignments'?{materials:[material(4,{provider:'platform'})],hasMore:false,nextOffset:50}:body.action==='contexts'?{role:'teacher',contexts}:body.action==='list'?{materials:[material(1),material(2,{status:'draft'}),material(3,{status:'withdrawn'})],hasMore:false}:body.action==='get'?{material:material(Number(body.payload.id.slice(-12))-100),history:[],events:[]}:{material:material(5,{status:body.action==='create'?'draft':'published'})};

async function surface(t,{respond=defaults,width=1280,large=false,deferFile=false,deferSession=false,standalone=false,initial=scope(contexts[0])}={}){
 const bc=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce',timezoneId:'Asia/Yerevan'});t.after(()=>bc.close());const page=await bc.newPage(),calls=[],errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({deferSession,initial,large})=>{
  window.__current=true;window.__routes=[];window.__initial=initial;window.__large=large;let listeners=[],session={user:{id:'synthetic-teacher'}};
  window.__client={auth:{getSession:()=>deferSession?new Promise(resolve=>{window.__resolveSession=()=>resolve({data:{session}});}):Promise.resolve({data:{session}}),onAuthStateChange:fn=>{listeners.push(fn);return{data:{subscription:{unsubscribe:()=>{listeners=listeners.filter(x=>x!==fn);}}}};}},functions:{invoke:async(service,{body})=>{
   const r=await fetch('/fixture/'+service,{method:'POST',headers:body instanceof FormData?{}:{'Content-Type':'application/json'},body:body instanceof FormData?body:JSON.stringify(body)});const data=r.headers.get('content-type')==='application/pdf'?await r.blob():await r.json();return r.ok?{data}:{data,error:{message:data.error??'request_failed',status:r.status}};
  }}};
  window.__switch=(user='another-teacher')=>{session=user?{user:{id:user}}:null;[...listeners].forEach(fn=>fn(user?'SIGNED_IN':'SIGNED_OUT',session));};
 },{deferSession,initial,large});
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
  if(u.pathname.startsWith('/fixture/')){const isFile=req.headers()['content-type']?.startsWith('multipart/');let body;if(isFile){const request=new Request(req.url(),{method:'POST',headers:req.headers(),body:req.postDataBuffer()}),form=await request.formData();body=JSON.parse(form.get('request'));}else body=req.postDataJSON();const call={service:u.pathname.split('/').at(-1),body};calls.push(call);const value=await respond(call);if(value instanceof Response)return route.fulfill({status:value.status,headers:Object.fromEntries(value.headers),body:Buffer.from(await value.arrayBuffer())});return route.fulfill({status:value?.error?503:200,contentType:'application/json',body:JSON.stringify(value)});}
  if(u.pathname==='/teacher.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/supplementary-resources.css"><link rel="stylesheet" href="/resource-assignments.css"><link rel="stylesheet" href="/teacher-library.css"><body><main style="max-width:68rem;margin:auto;padding:1rem;min-width:0"><div id="root"></div></main><script type="module">import{mountResourceLibrary}from"/supplementary-resources.mjs";window.__mount=(context=window.__initial)=>{window.__view?.();window.__current=true;window.__view=mountResourceLibrary({root:document.querySelector("#root"),client:window.__client,staff:true,teacherWorkspace:true,isCurrent:()=>window.__current,initialContext:context,onContextChange:context=>{window.__routes.push(context);const p=new URLSearchParams(location.search);for(const[k,v]of Object.entries(context??{}))p.set(k,v);history.replaceState({},"",location.pathname+"?"+p);}});};if(window.__large)document.documentElement.style.fontSize="32px";window.__mount();</script>'});
  if(standalone&&u.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client; export {sessionOwner as accountSessionIdentity} from "./auth-session-publication.mjs"; export async function createAccountMfaScope(){throw Error("Unexpected MFA operation in this resource fixture");}'});
  if(standalone&&['/ux.js','/student-shell.js'].includes(u.pathname))return route.fulfill({contentType:'text/javascript',body:''});
  if(deferFile&&u.pathname==='/resource-file-input.mjs')return route.fulfill({contentType:'text/javascript',body:'export const prepareResourceFile=file=>new Promise(resolve=>{window.__resolveFile=()=>resolve(file);});export const resourceFileTitle=()=> "PDF";export const resourceFileDigest=async()=> "digest";'});
  try{const path=u.pathname==='/supplementary-resources.mjs'&&process.env.HAIEDU_LIBRARY_SOURCE?process.env.HAIEDU_LIBRARY_SOURCE:u.pathname==='/supplementary-resources.css'&&process.env.HAIEDU_RESOURCE_CSS?process.env.HAIEDU_RESOURCE_CSS:u.pathname==='/resource-assignments.mjs'&&process.env.HAIEDU_ASSIGNMENTS_SOURCE?process.env.HAIEDU_ASSIGNMENTS_SOURCE:new URL('../../web'+u.pathname,import.meta.url);return route.fulfill({body:await readFile(path),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.html')?'text/html':u.pathname.endsWith('.woff2')?'font/woff2':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin+(standalone==='student'?'/materials.html':standalone?'/resource-library.html':'/teacher.html?view=library&fixture=preserved'));if(standalone&&large)await page.evaluate(()=>document.documentElement.style.fontSize='32px');return{page,calls,errors};
}
async function loaded(page){await expect(page.locator('[data-resource-list]')).toHaveAttribute('aria-busy','false');}
async function fillDraft(page){await page.locator('[data-resource-new]').click();await page.locator('[name=format]').selectOption('link');await page.locator('[name=title]').fill('Նոր նյութ');await page.locator('[name=url]').fill('https://example.invalid/material');await page.locator('[name=sourceReference]').fill('Synthetic fixture');await page.locator('[name=rightsConfirmed]').check();await page.locator('[name=assessmentSafe]').check();}

test('embedded library preserves exact host route, filters real scoped versions and keeps platform rows read-only',async t=>{
 const {page:p,calls,errors}=await surface(t);await loaded(p);assert.match(p.url(),/view=library/);assert.match(p.url(),/fixture=preserved/);await expect(p.getByTestId('teacher-library-item')).toHaveCount(4);
 await expect(p.locator('[data-resource-status=published]')).toContainText('2');await expect(p.locator('[data-resource-status=draft]')).toContainText('1');await expect(p.locator('[data-resource-status=withdrawn]')).toContainText('1');
 const platform=p.getByTestId('teacher-library-item').filter({hasText:'Նյութ 4'});assert.equal(await platform.locator('[data-resource-edit],[data-resource-withdraw],[data-resource-open]').count(),0);await expect(platform.locator('[data-resource-assign]')).toBeVisible();await expect(platform.locator('[data-resource-student-preview]')).toBeVisible();await expect(p.getByTestId('teacher-library-item').first()).toContainText('14.11.2026');
 await p.locator('[data-resource-status=draft]').click();await expect(p.getByTestId('teacher-library-item')).toHaveCount(1);await expect(p.locator('[data-resource-edit]')).toContainText('Շարունակել խմբագրումը');await p.locator('[data-filter-reset]').click();await expect(p.getByTestId('teacher-library-item')).toHaveCount(4);
 await p.locator('[data-resource-context]').selectOption('1');await loaded(p);assert.deepEqual(await p.evaluate(()=>window.__routes.at(-1)),scope(contexts[1]));assert.ok(calls.filter(c=>c.body.action==='list'||c.body.action==='catalog').every(c=>Object.keys(c.body.context).sort().join()===Object.keys(scope(contexts[0])).sort().join()));assert.deepEqual(errors,[]);
});

test('dirty draft guards host and context navigation; remounting never duplicates click handlers',async t=>{
 const {page:p,calls,errors}=await surface(t);await loaded(p);await fillDraft(p);assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);
 p.once('dialog',d=>d.dismiss());assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);p.once('dialog',d=>d.dismiss());await p.locator('[data-resource-context]').selectOption('1');await expect(p.locator('[data-resource-context]')).toHaveValue('0');await expect(p.locator('[name=title]')).toHaveValue('Նոր նյութ');
 await p.evaluate(()=>window.__mount());await loaded(p);await p.evaluate(()=>window.__mount());await loaded(p);await p.locator('[data-resource-edit]').first().click();await expect(p.locator('[data-resource-editor]')).toBeVisible();assert.equal(calls.filter(c=>c.body.action==='get').length,1);assert.deepEqual(errors,[]);
});

test('late reads and host departure cannot repaint a replaced view',async t=>{
 let release;const {page:p,errors}=await surface(t,{respond:async c=>{if(c.body.action==='list'&&c.body.context.assignmentId===contexts[0].assignmentId){await new Promise(resolve=>release=resolve);return{materials:[material(8)],hasMore:false};}return defaults(c);}});await expect.poll(()=>Boolean(release)).toBe(true);await p.evaluate(scope=>window.__mount(scope),scope(contexts[1]));await loaded(p);release();await p.waitForTimeout(40);await expect(p.locator('#root')).not.toContainText('Նյութ 8');
 await p.evaluate(()=>{window.__current=false;window.__view();document.querySelector('#root').textContent='replacement';window.__switch();});await p.waitForTimeout(40);await expect(p.locator('#root')).toHaveText('replacement');assert.deepEqual(errors,[]);
});

test('delayed session lookup cannot repaint a disposed resource view',async t=>{
 const delayed=await surface(t,{deferSession:true});await delayed.page.evaluate(()=>{window.__view();document.querySelector('#root').textContent='other view';window.__resolveSession();});await delayed.page.waitForTimeout(40);await expect(delayed.page.locator('#root')).toHaveText('other view');assert.equal(delayed.calls.length,0);assert.deepEqual(delayed.errors,[]);
});

test('pending publication blocks leaving and duplicate submit; a lost confirmation stays guarded',async t=>{
 let publishRelease;let saved=material(5,{status:'draft'});const {page:p,calls,errors}=await surface(t,{respond:async c=>{if(c.body.action==='create'){saved={...saved,definition:c.body.payload.definition};return{material:saved};}if(c.body.action==='get')return{material:saved,history:[],events:[]};if(c.body.action==='qa')return{material:saved};if(c.body.action==='publish'){await new Promise(resolve=>publishRelease=resolve);saved={...saved,status:'published'};return{error:'request_failed'};}return defaults(c);}});await loaded(p);await fillDraft(p);await p.locator('[data-resource-publish-library]').click();await expect.poll(()=>Boolean(publishRelease)).toBe(true);assert.equal(await p.evaluate(()=>window.__view.isBusy()),true);assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);await p.evaluate(()=>document.querySelector('[data-resource-form]').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));assert.equal(calls.filter(c=>c.body.action==='publish').length,1);publishRelease();await expect.poll(()=>p.evaluate(()=>window.__view.isBusy())).toBe(false);assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);p.once('dialog',d=>d.dismiss());assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);assert.deepEqual(errors,[]);
});

test('PDF preparation blocks departure before the file becomes a guarded draft',async t=>{
 const {page:p,errors}=await surface(t,{deferFile:true});await loaded(p);await p.locator('[data-resource-new]').click();await p.locator('[data-resource-file]').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\n%%EOF')});await expect.poll(()=>p.evaluate(()=>Boolean(window.__resolveFile))).toBe(true);assert.equal(await p.evaluate(()=>window.__view.isBusy()),true);assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);await p.evaluate(()=>window.__resolveFile());await expect.poll(()=>p.evaluate(()=>window.__view.isBusy())).toBe(false);assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);p.once('dialog',d=>d.dismiss());assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);assert.deepEqual(errors,[]);
});

test('nested assignment preview respects the enclosing host lifetime before disposal',async t=>{
 let release;const {page:p,errors}=await surface(t,{respond:async c=>{if(c.service==='manage-resource-assignments'&&c.body.action==='preview'){await new Promise(resolve=>release=resolve);return{};}return defaults(c);}});await loaded(p);await p.locator('[data-resource-assign]').first().click();await expect.poll(()=>Boolean(release)).toBe(true);const previous=await p.locator('[data-resource-assignments]').innerText();await p.evaluate(()=>{window.__current=false;window.__switch();});release();await p.waitForTimeout(40);assert.equal(await p.locator('[data-resource-assignments]').innerText(),previous);await p.evaluate(()=>window.__view());await expect(p.locator('#root')).toBeEmpty();assert.deepEqual(errors,[]);
});

test('teacher assignment list and saved receipt use numeric dates while the learner projection is unchanged',async t=>{
 const assignment={id:id(501),material:material(1),assignedAt:'2026-11-14T10:20:00Z',status:'assigned',available:true,recipientCount:1,context:scope(contexts[0]),instructions:'Synthetic instruction'};
 const {page:p,errors}=await surface(t,{respond:c=>c.service==='manage-resource-assignments'&&['list','inbox'].includes(c.body.action)?{assignments:[assignment],hasMore:false,nextOffset:50,readOnly:false}:c.service==='manage-resource-assignments'&&c.body.action==='get'?{assignment,readOnly:false,recipients:[{studentName:'Synthetic learner'}],events:[{event:'assigned',at:'2026-11-14T10:20:00Z',detail:{}}]}:defaults(c)});
 await loaded(p);await p.locator('[data-resource-assignment-history]').click();await expect(p.locator('.assignment-list .assignment-meta')).toContainText('14.11.2026');await p.locator('[data-assignment-inspect]').click();await expect(p.locator('.assignment-receipt')).toContainText('14.11.2026 14:20');await expect(p.locator('.assignment-receipt')).not.toContainText('11/14/2026');const history=p.locator('.assignment-receipt details').filter({hasText:'Գործողությունների պատմություն'});await expect(history).toContainText('14.11.2026 14:20');
 await p.evaluate(async assignment=>{window.__view();const {mountStudentResourceAssignments}=await import('/resource-assignments.mjs');const {studentAssignmentCard}=await import('/resource-learner-view.mjs');const expected=document.createElement('template');expected.innerHTML=studentAssignmentCard(assignment,{work:true});window.__studentExpected=expected.innerHTML;window.__student=mountStudentResourceAssignments({root:document.querySelector('#root'),client:window.__client});},assignment);await expect(p.locator('[data-assignment-list] .assignment-card')).toBeVisible();assert.equal(await p.locator('[data-assignment-list]').innerHTML(),await p.evaluate(()=>window.__studentExpected));await p.evaluate(()=>window.__student.dispose());assert.deepEqual(errors,[]);
});

test('cancel and Escape return withdrawal focus to the control that opened it',async t=>{
 const {page:p,calls,errors}=await surface(t);await loaded(p);
 const opener=p.locator('[data-resource-withdraw]');
 for(const action of ['cancel','escape']){
  await opener.click();await expect(p.locator('.teacher-library-withdraw[open]')).toBeVisible();
  if(action==='cancel')await p.locator('[data-withdraw-cancel]').click();else await p.keyboard.press('Escape');
  await expect(p.locator('.teacher-library-withdraw')).toHaveCount(0);
  await expect(opener).toBeFocused();
 }
 assert.equal(calls.filter(c=>c.body.action==='withdraw').length,0);assert.deepEqual(errors,[]);
});

test('withdrawal requires a reason, blocks pending departure and reconciles lost confirmation without a second write',async t=>{
 let release,saved=material(1);const {page:p,calls,errors}=await surface(t,{respond:async c=>{if(c.body.action==='get')return{material:saved,history:[],events:[]};if(c.body.action==='withdraw'){await new Promise(resolve=>release=resolve);saved={...saved,status:'withdrawn'};return{error:'request_failed'};}return defaults(c);}});await loaded(p);await p.locator('[data-resource-withdraw]').click();await expect(p.locator('.teacher-library-withdraw[open]')).toBeVisible();await p.locator('.teacher-library-withdraw button[type=submit]').click();assert.equal(calls.filter(c=>c.body.action==='withdraw').length,0);await p.locator('.teacher-library-withdraw textarea').fill('Synthetic withdrawal');await p.locator('.teacher-library-withdraw button[type=submit]').click();await expect.poll(()=>Boolean(release)).toBe(true);assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);release();await expect.poll(()=>p.evaluate(()=>window.__view.isBusy())).toBe(false);assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);await p.locator('.teacher-library-withdraw button[type=submit]').click();await expect(p.locator('.teacher-library-withdraw')).toHaveCount(0);assert.equal(calls.filter(c=>c.body.action==='withdraw').length,1);await expect(p.locator('[data-resource-edit="'+id(101)+'"]')).toBeFocused();assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),false);assert.deepEqual(errors,[]);
});

test('non-teacher responses cannot render an embedded editor; personal teacher has an unavailable context',async t=>{
 for(const role of ['admin','content_admin','student']){const {page:p,calls,errors}=await surface(t,{respond:c=>c.body.action==='contexts'?{role,contexts}:defaults(c)});await expect(p.locator('#root')).toContainText('Բացել ձեր նյութերի բաժինը');assert.equal(await p.locator('[data-resource-new]').count(),0);assert.equal(calls.length,1);assert.deepEqual(errors,[]);}
 const {page:p,calls,errors}=await surface(t,{respond:c=>c.body.action==='contexts'?{role:'teacher',contexts:[]}:defaults(c),width:390,large:true});await expect(p.locator('#root')).toContainText('Հասանելի դասընթաց չկա');await expect(p.locator('[data-resource-new]')).toBeHidden();assert.equal(calls.length,1);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.deepEqual(errors,[]);
});

test('shared standalone empty-state width holds for teacher, learner and content administrator at doubled phone text',async t=>{
 for(const role of ['teacher','student','content_admin']){const {page:p,calls,errors}=await surface(t,{standalone:role==='student'?'student':true,width:390,large:true,respond:c=>c.body.action==='contexts'?{role,contexts:[]}:defaults(c)});await expect(p.locator('#resourceRoot')).toContainText('Հասանելի դասընթաց չկա');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.equal(calls.length,1);assert.deepEqual(errors,[]);}
});

for(const width of [390,768,1280])for(const large of [false,true])test('teacher library list and editor reflow at '+width+'px '+(large?'doubled':'normal')+' text',async t=>{
 const {page:p,errors}=await surface(t,{width,large});await loaded(p);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);const tooSmall=await p.locator('#root button:visible,#root summary:visible').evaluateAll(nodes=>nodes.filter(el=>el.getBoundingClientRect().height<43).map(el=>el.textContent));assert.deepEqual(tooSmall,[]);await p.locator('[data-resource-new]').click();await expect(p.locator('[data-resource-editor]')).toBeVisible();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.matches('[data-resource-close]')),true);assert.deepEqual(errors,[]);
});

for(const [name,standalone,role] of [['embedded teacher',false,'teacher'],['standalone teacher',true,'teacher'],['content staff',true,'content_admin'],['student','student','student']])test(`${name} library distinguishes unavailable counts from confirmed empty and loaded results`,async t=>{
 let phase='held',release;
 const f=await surface(t,{standalone,respond:async c=>{
  if(c.body.action==='contexts')return {role,contexts};
  if(c.body.action==='list'){
   if(phase==='held')await new Promise(resolve=>release=resolve);
   if(phase==='failed'||phase==='held')return {error:'request_failed'};
   return {materials:phase==='empty'?[]:[material(1)],hasMore:false};
  }
  if(c.service==='manage-resource-assignments')return {materials:[],hasMore:false,nextOffset:50};
  return defaults(c);
 }}),p=f.page;
 if(standalone){await expect(p.locator('[data-resource-context]')).toBeVisible();await p.locator('[data-resource-context]').selectOption('0');}
 // Students keep the refresh behind their «Filters» button once a unit is chosen.
 if(role==='student'){await expect(p.locator('[data-resource-context]')).toBeHidden();await p.getByTestId('library-filters-toggle').click();}
 await expect.poll(()=>Boolean(release)).toBe(true);
 await expect(p.locator('[data-resource-count]')).toHaveText('—');
 for(const count of await p.locator('[data-status-count]').all())await expect(count).toHaveText('—');
 await expect(p.locator('[data-resource-list]')).not.toContainText('Այստեղ դեռ նյութեր չկան');
 phase='failed';release();await loaded(p);
 await expect(p.locator('[data-resource-count]')).toHaveText('—');
 await expect(p.locator('[data-resource-list]')).toContainText('Նյութերը հասանելի չեն');
 await p.locator('[data-filter=query]').fill('missing');
 await expect(p.locator('[data-resource-count]')).toHaveText('—');
 await expect(p.locator('[data-resource-list]')).toContainText('Նյութերը հասանելի չեն');
 phase='empty';await p.locator('[data-resource-refresh]').first().click();await loaded(p);
 await expect(p.locator('[data-resource-count]')).toContainText('0 նյութ');
 await expect(p.locator('[data-resource-list]')).toContainText('Այստեղ դեռ նյութեր չկան');
 await p.locator('[data-filter=query]').fill('');phase='loaded';await p.locator('[data-resource-refresh]').first().click();await loaded(p);
 await expect(p.locator('[data-resource-count]')).toHaveText('1 նյութ');
 phase='held';release=null;await p.locator('[data-resource-refresh]').first().click();await expect.poll(()=>Boolean(release)).toBe(true);
 await expect(p.locator('[data-resource-count]')).toHaveText('—');
 await expect(p.locator('[data-resource-list]')).not.toContainText('Նյութ 1');
 phase='failed';release();await loaded(p);assert.deepEqual(f.errors,[]);
});

test('library count state resets for context and account changes and ignores late old replies',async t=>{
 let phase='loaded',release;
 const {page:p,errors}=await surface(t,{respond:async c=>{
  if(c.body.action==='list'){
   if(phase==='held'&&c.body.context.assignmentId===contexts[0].assignmentId)await new Promise(resolve=>release=resolve);
   return {materials:c.body.context.assignmentId===contexts[0].assignmentId?[material(1)]:[],hasMore:false};
  }
  if(c.service==='manage-resource-assignments')return {materials:[],hasMore:false,nextOffset:50};
  return defaults(c);
 }});await loaded(p);await expect(p.locator('[data-resource-count]')).toHaveText('1 նյութ');
 phase='held';await p.locator('[data-resource-refresh]').click();await expect.poll(()=>Boolean(release)).toBe(true);
 await expect(p.locator('[data-resource-count]')).toHaveText('—');
 await p.locator('[data-resource-context]').selectOption('1');await loaded(p);
 await expect(p.locator('[data-resource-count]')).toHaveText('0 նյութ');release();
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(p.locator('[data-resource-count]')).toHaveText('0 նյութ');
 await p.locator('[data-resource-context]').selectOption('');await expect(p.locator('[data-resource-count]')).toHaveText('—');
 await expect(p.locator('[data-resource-list]')).toContainText('Ընտրեք դասընթացն ու բաժինը');
 await p.evaluate(()=>window.__switch(null));await expect(p.locator('#root')).toContainText('Մուտք գործեք');
 await expect(p.locator('[data-resource-count]')).toHaveCount(0);assert.deepEqual(errors,[]);
});

test('switching accounts while a library refresh is pending cannot restore the old count',async t=>{
 let phase='loaded',release;
 const {page:p,errors}=await surface(t,{respond:async c=>{
  if(c.body.action==='list'){
   if(phase==='held'){await new Promise(resolve=>release=resolve);return {materials:[material(1)],hasMore:false};}
   return {materials:phase==='empty'?[]:[material(1)],hasMore:false};
  }
  if(c.service==='manage-resource-assignments')return {materials:[],hasMore:false,nextOffset:50};
  return defaults(c);
 }});await loaded(p);await expect(p.locator('[data-resource-count]')).toHaveText('1 նյութ');
 phase='held';await p.locator('[data-resource-refresh]').click();await expect.poll(()=>Boolean(release)).toBe(true);
 await expect(p.locator('[data-resource-count]')).toHaveText('—');
 phase='empty';await p.evaluate(()=>window.__switch());await loaded(p);
 await expect(p.locator('[data-resource-count]')).toHaveText('0 նյութ');release();
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(p.locator('[data-resource-count]')).toHaveText('0 նյութ');
 await expect(p.locator('[data-resource-list]')).not.toContainText('Նյութ 1');assert.deepEqual(errors,[]);
});
