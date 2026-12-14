import {refuseAction,rateWaitMessage} from '../fixtures/rate-refusal-browser.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {authoringFixture,id,context,token} from '../fixtures/teacher-task-authoring-api.mjs';
let browser;
before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
async function surface(t,{width=1280,large=false}={}){
 const f=await authoringFixture({delivery:true});t.after(()=>f.db.close());
 const css=[...(await readFile(new URL('../../web/teacher.html',import.meta.url),'utf8')).matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(m=>m[0].replace('href="./','href="/')).join('');
 const bc=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});t.after(()=>bc.close());const page=await bc.newPage(),errors=[];let drop=null,hold=null;
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.addInitScript(({actor,credential,scope,large})=>{
  let session={user:{id:actor}},listeners=[];window.__calls=[];window.__actor=actor;window.__scope=scope;window.__large=large;
  window.__client={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{listeners.push(fn);return{data:{subscription:{unsubscribe(){listeners=listeners.filter(f=>f!==fn);}}}};}},functions:{invoke:async(name,{body})=>{
   window.__calls.push({name,body:body instanceof FormData?JSON.parse(body.get('request')):body});
   const multipart=body instanceof FormData,r=await fetch('/fixture/'+name,{method:'POST',headers:{Authorization:'Bearer '+credential,...(multipart?{}:{'Content-Type':'application/json'})},body:multipart?body:JSON.stringify(body)});
   const data=r.headers.get('content-type')?.includes('application/pdf')?await r.blob():await r.json();return r.ok?{data}:{data,error:{message:data.error}};
  }}};
  window.__switch=()=>{session={user:{id:'other'}};[...listeners].forEach(f=>f('SIGNED_IN',session));};
 },{actor:id(20),credential:token(20),scope:context(0,true),large});
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!=='https://authoring.test')return route.abort();
  if(u.pathname.startsWith('/fixture/')){
   const handler=u.pathname.endsWith('manage-writing-assignments')?f.handle:u.pathname.endsWith('manage-teacher-task-sources')?f.handleSource:u.pathname.endsWith('manage-teacher-task-delivery')?f.handleDelivery:f.handleDraft;
   const request=new Request('https://fixture.invalid',{method:'POST',headers:req.headers(),body:req.postDataBuffer()});let action;
   if(req.headers()['content-type']?.includes('json'))action=req.postDataJSON().action;
   const response=await handler(request);
   if(hold&&hold.action===action){const slot=hold;hold=null;await new Promise(r=>slot.release=r);}
   if(drop===action){drop=null;return route.fulfill({status:503,contentType:'application/json',body:'{"error":"unknown_transport"}'});}
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  }
  if(u.pathname==='/harness')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+css+'<body data-role-workspace="teacher" class="hm-role-workspace"><main style="max-width:65rem;margin:auto;padding:1rem"><a href="/outside">Գլխավոր էջ</a><div id="root"></div></main><script type="module">import{mountTeacherAssignmentWorkspace}from"/writing-assignments.mjs";if(window.__large)document.documentElement.style.fontSize="32px";window.__view=mountTeacherAssignmentWorkspace({root:document.querySelector("#root"),client:window.__client,actorId:window.__actor,context:window.__scope});</script>'});
  try{return route.fulfill({body:await readFile(u.pathname==='/teacher-task-editor.mjs'&&process.env.TEACHER_TASK_EDITOR_SOURCE_OVERRIDE||new URL('../../web'+u.pathname,import.meta.url)),contentType:u.pathname.endsWith('.mjs')?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.woff2')?'font/woff2':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto('https://authoring.test/harness');await page.locator('[data-wa-custom]').click();await expect(page.locator('[data-drafts-new]')).toBeVisible();
 return{...f,page,errors,drop(action){drop=action;},hold(action){const slot={action};hold=slot;return slot;}};
}
async function splitStaticWords(page,selector){return page.locator(selector).evaluateAll(elements=>{const split=[];for(const e of elements){for(const node of e.childNodes){if(node.nodeType!==Node.TEXT_NODE)continue;for(const m of node.textContent.matchAll(/\p{L}+/gu)){const r=document.createRange();r.setStart(node,m.index);r.setEnd(node,m.index+m[0].length);if(new Set([...r.getClientRects()].filter(r=>r.width).map(r=>Math.round(r.top))).size>1)split.push(m[0]);}}}return split;});}
async function fill(p,title='Class task'){
 await p.locator('[data-drafts-new]').click();await p.locator('[data-field=title]').fill(title);await p.locator('[data-field=instructions]').fill('Read the task and explain your answer.');await p.locator('[data-field=text]').fill('First paragraph.\n\nSecond paragraph.');
}
async function save(p){await p.locator('[data-editor-save]').click();await expect(p.locator('[data-editor-message]')).toContainText('Սևագիրը պահպանված է');}
test('all nine independent source/response drafts save through actual SQL/Edge without sending learner work',async t=>{
 const f=await surface(t),p=f.page;
 for(const source of ['text','pdf','link'])for(const response of ['text','document','link']){
  await fill(p,source+' / '+response);await p.locator('[data-field=sourceKind]').selectOption(source);
  if(source==='pdf'){await p.locator('[data-editor-file]').setInputFiles({name:'task.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')});await p.locator('[data-field=sourceKind]').selectOption('text');await save(p);assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),false);await p.locator('[data-field=sourceKind]').selectOption('pdf');await expect(p.locator('[data-editor-filename]')).toContainText('task.pdf');}
  if(source==='link')await p.locator('[data-field=sourceUrl]').fill('https://example.org/task');
  await p.locator('[data-field=responseKind]').selectOption(response);if(response==='document')await p.locator('[data-editor-formats]').selectOption('docx');
  await save(p);if(source==='pdf'){const downloaded=p.waitForEvent('download');await p.locator('[data-editor-pdf]').click();assert.equal((await downloaded).suggestedFilename(),'haiedu-task.pdf');}await p.locator('[data-editor-close]').click();await expect(p.locator('[data-drafts-new]')).toBeVisible();
 }
 const drafts=(await f.db.query('select definition from teacher_task_drafts')).rows;assert.equal(drafts.length,9);assert.equal(new Set(drafts.map(r=>r.definition.source.kind+'/'+r.definition.response.kind)).size,9);assert.ok(drafts.filter(r=>r.definition.response.kind==='document').every(r=>r.definition.response.allowedFormats.join()==='docx'));
 assert.equal((await f.db.query('select count(*)::int n from writing_assignments')).rows[0].n,0);assert.equal((await f.db.query('select count(*)::int n from written_work')).rows[0].n,0);await p.locator('article').filter({hasText:'pdf / link'}).locator('[data-drafts-copy]').click();await expect(p.locator('[data-editor-message]')).toContainText('PDF-ն արդեն կցված է');await expect(p.locator('[data-editor-pdf]')).toBeVisible();const copiedDownload=p.waitForEvent('download');await p.locator('[data-editor-pdf]').click();assert.equal((await copiedDownload).suggestedFilename(),'haiedu-task.pdf');assert.deepEqual(f.errors,[]);
});
test('unknown draft save fences edits, navigation/logout, retries one nonce and ignores late account responses',async t=>{
 const f=await surface(t),p=f.page;await fill(p);f.drop('create');await p.locator('[data-editor-save]').click();await expect(p.locator('[data-editor-retry]')).toBeVisible();await expect(p.locator('[data-field=title]')).toBeDisabled();await p.locator('a[href="/outside"]').click();await expect(p).toHaveURL(/harness/);
 assert.equal(await p.evaluate(()=>document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true}))),false);
 await p.locator('[data-editor-retry]').click();await expect(p.locator('[data-editor-message]')).toContainText('Սևագիրը պահպանված է');const creates=await p.evaluate(()=>window.__calls.filter(c=>c.name==='manage-teacher-task-drafts'&&c.body.action==='create'));assert.equal(creates.length,2);assert.deepEqual(creates[0],creates[1]);assert.equal((await f.db.query('select count(*)::int n from teacher_task_drafts')).rows[0].n,1);
 await p.locator('[data-field=title]').fill('Later save');const held=f.hold('save');await p.locator('[data-editor-save]').click();await p.waitForFunction(()=>window.__calls.some(c=>c.body.action==='save'));while(!held.release)await new Promise(r=>setTimeout(r,10));await p.evaluate(()=>window.__switch());held.release();await expect(p.locator('#root')).toContainText('Հաշիվը փոխվել է');await expect(p.locator('[data-field=title]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});
test('conflict preserves text until deliberate reload, and reuse creates a separate editable draft',async t=>{
 const f=await surface(t),p=f.page;await fill(p);await save(p);const original=(await f.db.query('select id,definition from teacher_task_drafts')).rows[0];
 const newer={...original.definition,title:'Saved from another window'};await f.db.query('select service_teacher_task_drafts($1,$2,$3,$4,$5)',[id(20),id(420),'save',JSON.stringify(context(0,true)),JSON.stringify({id:original.id,expectedRevision:1,definition:newer})]);
 await p.locator('[data-field=title]').fill('My unsaved title');await p.locator('[data-editor-save]').click();await expect(p.locator('[data-editor-reload]')).toBeVisible();await expect(p.locator('[data-field=title]')).toHaveValue('My unsaved title');
 p.once('dialog',d=>d.accept());await p.locator('[data-editor-reload]').click();await expect(p.locator('[data-field=title]')).toHaveValue(newer.title);await p.locator('[data-editor-close]').click();await p.locator('[data-drafts-copy]').click();await expect(p.locator('[data-editor-message]')).toContainText('նոր սևագիր');await p.locator('[data-field=title]').fill('My separate copy');await save(p);
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_drafts')).rows[0].n,2);assert.equal((await f.db.query('select definition from teacher_task_drafts where id=$1',[original.id])).rows[0].definition.title,newer.title);await p.locator('[data-editor-close]').click();for(let i=0;i<2;i++){const before=await p.evaluate(()=>window.__calls.filter(c=>c.name==='manage-teacher-task-drafts'&&c.body.action==='list').length);await p.locator('[data-drafts-close]').click();await p.locator('[data-wa-custom]').click();await expect(p.locator('[data-drafts-new]')).toBeVisible();assert.equal(await p.evaluate(()=>window.__calls.filter(c=>c.name==='manage-teacher-task-drafts'&&c.body.action==='list').length),before+1);}assert.deepEqual(f.errors,[]);
});
for(const width of [390,768,1280])test('draft editor conditional fields reflow at '+width+'px with 200% text',async t=>{
 const f=await surface(t,{width,large:true}),p=f.page;await fill(p);await p.locator('[data-field=sourceKind]').selectOption('pdf');await p.locator('[data-field=responseKind]').selectOption('document');await p.locator('details summary').click();await p.locator('[data-field=assessmentKind]').selectOption('criteria');await p.locator('[data-criterion-field=label]').fill('Clear explanation');await p.evaluate(()=>document.fonts.ready);assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'32px');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('main *')].map(e=>({tag:e.tagName,selector:e.className,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width})).filter(r=>r.right>innerWidth+1))));
 assert.deepEqual(await splitStaticWords(p,'#root h2,#root button,#root legend,#root label,#root summary'),[]);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-task-editor-'+width+'-200.png',fullPage:true});}
 await p.locator('[data-field=instructions]').fill('# Հրահանգ\n\n- Կարդացեք նյութը։\n- Գրեք ձեր պատասխանը։\n\n[Նյութը](https://example.org)');await p.locator('[data-editor-preview]').click();await expect(p.locator('.task-text h5')).toHaveText('Հրահանգ');await expect(p.locator('.task-text li')).toHaveCount(2);await p.locator('.task-text a').focus();assert.equal(await p.locator('.task-text a').evaluate(e=>e===document.activeElement),true);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-task-text-preview-'+width+'-200.png',fullPage:true});assert.deepEqual(await splitStaticWords(p,'[data-editor-body] p,[data-editor-body] h3,[data-editor-body] h5,[data-editor-body] li,[data-editor-body] strong,[data-editor-body] button'),[]);assert.deepEqual(f.errors,[]);
});

test('custom task send pins selected recipients, recovers one lost receipt and freezes the saved version',async t=>{
 const f=await surface(t),p=f.page;await fill(p);await p.locator('[data-field=responseKind]').selectOption('link');await p.locator('[data-editor-prepare]').click();await expect(p.locator('[data-send-confirm]')).toBeEnabled();await p.locator('[name=customAudience][value=selected]').check();await p.locator('[data-send-recipient]').first().check();f.drop('assign');await p.locator('[data-send-confirm]').click();await expect(p.locator('[data-send-retry]')).toBeVisible();assert.equal(await p.evaluate(()=>document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true}))),false);await p.locator('a[href="/outside"]').click();await expect(p).toHaveURL(/harness/);await p.locator('[data-send-retry]').click();await expect(p.locator('[data-send-status]')).toContainText('Ուղարկումը գրանցված է');
 const sends=await p.evaluate(()=>window.__calls.filter(c=>c.name==='manage-teacher-task-delivery'&&c.body.action==='assign'));assert.equal(sends.length,2);assert.deepEqual(sends[0],sends[1]);assert.equal((await f.db.query('select count(*)::int n from teacher_task_deliveries')).rows[0].n,1);assert.equal((await f.db.query('select count(*)::int n from written_work')).rows[0].n,0);await p.locator('[data-send-close]').click();await p.locator('[data-drafts-open]').click();await p.locator('[data-editor-prepare]').click();await expect(p.locator('[data-send-recipient]')).toBeDisabled();await expect(p.locator('[data-send-confirm]')).toBeDisabled();assert.deepEqual(f.errors,[]);
});

test('PDF copy retry creates one saved draft, keeps private bytes and fences late account results',async t=>{
 const f=await surface(t),p=f.page;await fill(p,'PDF copy test');await p.locator('[data-field=sourceKind]').selectOption('pdf');const bytes=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');await p.locator('[data-editor-file]').setInputFiles({name:'task.pdf',mimeType:'application/pdf',buffer:bytes});await save(p);await p.locator('[data-editor-close]').click();f.drop('copy');await p.locator('[data-drafts-copy]').click();await expect(p.locator('[data-drafts-retry]')).toBeVisible();assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);assert.equal(await p.evaluate(()=>document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true}))),false);await p.locator('a[href="/outside"]').click();await expect(p).toHaveURL(/harness/);await p.locator('[data-drafts-retry]').click();await expect(p.locator('[data-editor-pdf]')).toBeVisible();const copies=await p.evaluate(()=>window.__calls.filter(c=>c.body.action==='copy'));assert.equal(copies.length,2);assert.deepEqual(copies[0],copies[1]);assert.equal(f.objects.size,1);assert.equal((await f.db.query('select count(*)::int n from teacher_task_drafts')).rows[0].n,2);
 const download=p.waitForEvent('download');await p.locator('[data-editor-pdf]').click();assert.deepEqual(await readFile(await (await download).path()),bytes);await p.locator('[data-editor-close]').click();const held=f.hold('copy');await p.locator('[data-drafts-copy]').first().click();await expect.poll(()=>Boolean(held.release),{timeout:8000}).toBe(true);await p.evaluate(()=>window.__switch());held.release();await expect(p.locator('#root')).toContainText('Հաշիվը փոխվել է');await expect(p.locator('[data-field=title]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});
test('teacher formatting tools preserve selection, preview and exact saved/send version',async t=>{
 const f=await surface(t),p=f.page;await fill(p);const text=p.locator('[data-field=text]');
 await expect(p.locator('[data-text-field=text][data-text-action=heading]')).toHaveAccessibleName('Վերնագիր');
 await expect(p.locator('[data-text-field=text][data-text-action=heading]').locator('..')).toHaveAttribute('aria-label',/· ձևավորում$/);
 await text.fill('Read carefully\nFirst reason\nSecond reason');await text.evaluate(e=>{e.focus();e.setSelectionRange(15,e.value.length);});await p.locator('[data-text-field=text][data-text-action=bullet]').click();await expect(text).toHaveValue('Read carefully\n- First reason\n- Second reason');await text.evaluate(e=>e.setSelectionRange(0,0));await p.locator('[data-text-field=text][data-text-action=heading]').click();await p.locator('[data-field=instructions]').evaluate(e=>{e.focus();e.setSelectionRange(0,4);});p.once('dialog',d=>d.accept('https://example.org/selected'));await p.locator('[data-text-field=instructions][data-text-action=link]').click();await expect(p.locator('[data-field=instructions]')).toHaveValue('[Read](https://example.org/selected) the task and explain your answer.');await p.locator('[data-field=instructions]').fill('Read [the guide](https://example.org/guide).\n\n<script>window.__unsafe=true</script>');await p.locator('[data-editor-preview]').click();await expect(p.locator('.task-text h5')).toHaveText('Read carefully');await expect(p.locator('.task-text li')).toHaveCount(2);await expect(p.locator('.task-text a')).toHaveAttribute('href','https://example.org/guide');assert.equal(await p.evaluate(()=>window.__unsafe),undefined);await expect(p.locator('[data-editor-body] script')).toHaveCount(0);await p.locator('[data-editor-edit]').click();await p.locator('[data-editor-prepare]').click();await expect(p.locator('[data-send-confirm]')).toBeEnabled();await p.locator('[data-send-body] summary').click();await expect(p.locator('[data-send-body] h5')).toHaveText('Read carefully');await expect(p.locator('[data-send-body] li')).toHaveCount(2);await p.locator('[data-send-confirm]').click();await expect(p.locator('[data-send-status]')).toContainText('Ուղարկումը գրանցված է');const frozen=(await f.db.query('select definition from teacher_task_versions')).rows[0].definition;assert.equal(frozen.instructionsFormat,'task-text-v1');assert.equal(frozen.source.format,'task-text-v1');assert.equal(frozen.source.text,'# Read carefully\n- First reason\n- Second reason');assert.deepEqual(f.errors,[]);
});

test('BF16 confirmed refusal: custom task send preserves selected recipients without a receipt',async t=>{
 const f=await surface(t),p=f.page;await fill(p);await p.locator('[data-editor-prepare]').click();await expect(p.locator('[data-send-confirm]')).toBeEnabled();await p.locator('[name=customAudience][value=selected]').check();await p.locator('[data-send-recipient]').first().check();
 await refuseAction(p,'manage-teacher-task-delivery','assign');await p.locator('[data-send-confirm]').click();await expect(p.locator('[data-send-status]')).toHaveText(rateWaitMessage);await expect(p.locator('[name=customAudience][value=selected]')).toBeEnabled();await expect(p.locator('[data-send-recipient]').first()).toBeChecked();
 assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);assert.deepEqual(f.errors,[]);
});

test('editing saved teacher instructions clears the saved indicator without sending the changed draft',async t=>{
 const f=await surface(t),p=f.page;await fill(p);await save(p);
 await p.locator('[data-field=instructions]').fill('A changed private instruction.');
 await expect(p.locator('[data-editor-message]')).not.toContainText('Սևագիրը պահպանված է');
 await expect(p.getByTestId('teacher-task-draft-state')).toContainText('Չպահպանված');
 assert.equal((await f.db.query('select definition from teacher_task_drafts')).rows[0].definition.instructions,'Read the task and explain your answer.');
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_deliveries')).rows[0].n,0);
 await p.locator('[data-editor-save]').click();await expect(p.getByTestId('teacher-task-draft-state')).toContainText('Պահպանված սևագիր');
 assert.equal((await f.db.query('select definition from teacher_task_drafts')).rows[0].definition.instructions,'A changed private instruction.');assert.deepEqual(f.errors,[]);
});

test('selected namesake remains visible when a custom task recipient search hides the checked row',async t=>{
 const {addLearner}=await import('../fixtures/resource-assignments-db.mjs');
 const f=await surface(t),p=f.page;
 await addLearner(f.db);
 await f.db.query("update profiles set display_name='Նույն Անուն' where id in ($1,$2)",[id(10),id(12)]);
 for(const path of ['migrations/20261030203408_teacher_task_student_work.sql','migrations/20261030203409_teacher_task_review.sql','releases/phase-2/01-classroom-reference.sql']){
   await f.db.exec(await readFile('supabase/'+path,'utf8'));
 }
 await fill(p);
 await p.locator('[data-editor-prepare]').click();
 await p.locator('[name=customAudience][value=selected]').click();
 const recipients=p.getByRole('checkbox',{name:/Նույն Անուն · №/});
 await expect(recipients).toHaveCount(2);
 const labels=await recipients.evaluateAll(items=>items.map(n=>n.labels[0].innerText.trim()));
 assert.notEqual(labels[0],labels[1]);
 await recipients.last().check();
 await p.locator('[data-send-search]').fill('Ուրիշ');
 await expect(recipients).toHaveCount(0);
 const summary=await p.locator('[data-send-summary]').innerText();
 assert.ok(summary.includes(labels[1]));
 assert.ok(!summary.includes(labels[0]));
 assert.deepEqual(f.errors,[]);
});
