import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture,id,context,token} from '../fixtures/supplementary-resources-api.mjs';
import {published,call,prepared,materialCall,addLearner,definition} from '../fixtures/resource-assignments-db.mjs';
import {pdf} from '../fixtures/synthetic-task-documents.mjs';

// Native UI, production service handlers and their migration-backed PGlite
// fixture. Holds/lost acknowledgements retain the actual handler result; no
// catalogue, recipient or assignment response is fabricated by these tests.
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>browser?.close());
const origin='https://teacher-material-choice.test';
const styles=['tokens','base','styles','ux','components','teacher','responsive-qa','role-layout','written-work','writing-assignments','teacher-today','supplementary-resources','resource-assignments','teacher-workspaces','staff-forest'];
const selectedContext=index=>({...context(index,true),classId:id(321),className:'Synthetic class',schoolName:'Synthetic school',unitTitle:'Synthetic unit '+index});

async function surface(t,f,{width=1280,initialAssignmentId=null,initialHold=null}={}){
 const bc=await browser.newContext({viewport:{width,height:960},reducedMotion:'reduce'});
 t.after(()=>bc.close());
 const page=await bc.newPage(),errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 let held=initialHold,drop=null;
 await page.addInitScript(({actorId,credential,scope,initialAssignmentId})=>{
  let session={user:{id:actorId}};const listeners=[];
  window.__materialCalls=[];window.__materialCompletions=0;window.__materialCurrent=true;window.__materialClosed=0;window.__materialScope=scope;window.__materialInitialAssignment=initialAssignmentId;
  window.__client={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session?.user}}),onAuthStateChange(fn){listeners.push(fn);return{data:{subscription:{unsubscribe(){const i=listeners.indexOf(fn);if(i>=0)listeners.splice(i,1);}}}};}},functions:{async invoke(name,{body}){
   window.__materialCalls.push({name,body});
   const response=await fetch('/fixture/'+name,{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(body)});
   const data=response.headers.get('content-type')?.startsWith('application/pdf')?await response.blob():await response.json();window.__materialCompletions++;return response.ok?{data}:{data,error:{message:data.error}};
  }}};
  window.__materialSwitchAccount=()=>{session={user:{id:'different-account'}};for(const fn of [...listeners])fn('SIGNED_IN',session);};
  window.__materialActor=actorId;
 },{actorId:id(20),credential:token(20),scope:selectedContext(0),initialAssignmentId});
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/fixture/manage-supplementary-resources'||url.pathname==='/fixture/manage-resource-assignments'){
   const body=request.postDataJSON(),name=url.pathname.split('/').at(-1);
   const handler=name==='manage-resource-assignments'?f.handleAssignments:f.handle;
   const response=await handler(new Request('https://fixture.invalid',{method:'POST',headers:request.headers(),body:request.postDataBuffer()}));
   if(held?.action===body.action&&(!held.name||held.name===name)){
    const slot=held;held=null;await new Promise(resolve=>{slot.release=resolve;});
   }
   if(drop?.action===body.action&&(!drop.name||drop.name===name)){
    drop=null;return route.fulfill({status:503,contentType:'application/json',body:'{"error":"transport_unknown"}'});
   }
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  }
  if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="hy"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles.map(name=>`<link rel="stylesheet" href="/${name}.css">`).join('')}</head><body><main style="width:100%;max-width:1100px;margin-inline:auto;padding:16px;box-sizing:border-box"><div id="materialRoot"></div></main><script type="module">
   import {mountTeacherMaterialChoice} from '/teacher-material-choice.mjs';
   import {mountTeacherResourceAssignments} from '/resource-assignments.mjs';
   window.__mountMaterial=(scope=window.__materialScope,assignmentId=window.__materialInitialAssignment)=>{
    window.__materialUI?.dispose();window.__materialCurrent=true;
    const options={root:document.getElementById('materialRoot'),client:window.__client,actorId:window.__materialActor,context:scope,isCurrent:()=>window.__materialCurrent,onClose:()=>{window.__materialClosed++;}};
    window.__materialUI=assignmentId?mountTeacherResourceAssignments({...options,initialAssignmentId:assignmentId}):mountTeacherMaterialChoice(options);
   };window.__mountMaterial();window.__materialMounted=true;
  </script></body></html>`});
  try{return route.fulfill({body:await readFile('web'+url.pathname),contentType:url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':url.pathname.endsWith('.svg')?'image/svg+xml':'text/javascript'});}
  catch{return route.fulfill({status:404,body:'Not found'});}
 });
 await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>window.__materialMounted);
 return{page,errors,hold(action,name){held={action,name};return held;},drop(action,name){drop={action,name};}};
}
const catalogue=page=>expect(page.locator('[data-material-list]')).toHaveAttribute('aria-busy','false');
const countAssignments=async f=>(await f.db.query('select count(*)::int n from resource_assignments')).rows[0].n;
async function release(slot,page){
 await expect.poll(()=>Boolean(slot.release)).toBe(true);const completed=await page.evaluate(()=>window.__materialCompletions);slot.release();
 await expect.poll(()=>page.evaluate(before=>window.__materialCompletions>before,completed)).toBe(true);
}
async function exitEvent(page,type){return page.evaluate(type=>{const event=new Event(type,{bubbles:true,cancelable:true});(type==='beforeunload'?window:document).dispatchEvent(event);return event.defaultPrevented;},type);}
async function linkExit(page,options={}){
 return page.evaluate(options=>{
  const link=document.createElement('a');link.href=options.href??'/resource-library.html';if(options.target)link.target=options.target;if(options.download)link.download='synthetic.pdf';document.body.append(link);
  let reached=false,secondCheck=null;link.addEventListener('click',event=>{reached=true;event.preventDefault();if(options.parentCheck)secondCheck=window.__materialUI.canLeave();},{once:true});
  link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0,ctrlKey:Boolean(options.ctrlKey)}));link.remove();return{reached,secondCheck};
 },options);
}

test('material chooser uses published own/platform data for the exact unit and its learner preview is inert',async t=>{
 const f=await fixture();t.after(()=>f.db.close());
 const own=await published(f.db,{definition:{title:'Own published choice'}}),platform=await published(f.db,{actor:30,definition:{title:'Platform published choice'}});
 await published(f.db,{index:1,definition:{title:'Other unit publication'}});
 await materialCall(f.db,'create',{definition:{...definition,title:'Unpublished draft'}});
 const withdrawn=await published(f.db,{definition:{title:'Withdrawn publication'}});await materialCall(f.db,'withdraw',{id:withdrawn.id,fingerprint:withdrawn.fingerprint,reason:'Synthetic withdrawal'});
 const {page:p,errors}=await surface(t,f);await catalogue(p);
 assert.deepEqual((await p.locator('[data-material-select]').evaluateAll(xs=>xs.map(x=>x.dataset.materialSelect))).sort(),[own.id,platform.id].sort());
 await expect(p.locator('#materialRoot')).not.toContainText(/Other unit publication|Unpublished draft|Withdrawn publication/);
 await p.locator('[data-material-preview="'+own.id+'"]').click();await p.locator('.learner-preview-dialog[open]').waitFor();
 await expect(p.locator('.learner-preview-dialog')).toContainText('Own published choice');
 assert.equal(await p.locator('.learner-preview-dialog [data-preview-only]').isDisabled(),true);
 assert.equal(await countAssignments(f),0);
 await p.keyboard.press('Escape');await p.locator('.learner-preview-dialog').waitFor({state:'detached'});
 assert.equal(await p.locator('[data-material-preview="'+own.id+'"]').evaluate(e=>e===document.activeElement),true);
 await p.locator('[data-material-preview="'+platform.id+'"]').click();await p.locator('.learner-preview-dialog[open]').waitFor();
 await expect(p.locator('.learner-preview-dialog')).toContainText('Platform published choice');
 assert.equal(await p.locator('.learner-preview-dialog [data-material-file]').count(),0,'platform preview does not expose the owner-only editorial open');
 await p.keyboard.press('Escape');await p.locator('.learner-preview-dialog').waitFor({state:'detached'});
 assert.equal(await countAssignments(f),0);
 const requests=await p.evaluate(()=>window.__materialCalls);
 for(const request of requests)assert.deepEqual(request.body.context,context(0,true));
 assert.ok(requests.some(x=>x.name==='manage-resource-assignments'&&x.body.action==='catalog'));
 assert.ok(requests.some(x=>x.name==='manage-supplementary-resources'&&x.body.action==='list'));
 assert.equal(requests.some(x=>x.name==='manage-supplementary-resources'&&['get','open'].includes(x.body.action)&&x.body.payload.id===platform.id),false,'platform metadata preview never uses editorial permission');
 assert.ok(requests.every(x=>['list','catalog','get','preview'].includes(x.body.action)));
 assert.deepEqual(errors,[]);
});

test('own PDF preview downloads the authenticated bytes, and withdrawal after the catalogue prevents assignment',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const pdfDefinition={...definition,title:'Private synthetic PDF',format:'pdf'};delete pdfDefinition.url;
 let material=(await materialCall(f.db,'create',{definition:pdfDefinition})).material;
 const upload=new FormData();upload.append('request',JSON.stringify({action:'upload',context:context(0,true),payload:{id:material.id,fingerprint:material.fingerprint}}));upload.append('file',new Blob([pdf],{type:'application/pdf'}),'synthetic.pdf');
 const uploaded=await f.request(upload);assert.equal(uploaded.status,200);material=(await uploaded.json()).material;
 await materialCall(f.db,'qa',{id:material.id,fingerprint:material.fingerprint});material=(await materialCall(f.db,'publish',{id:material.id,fingerprint:material.fingerprint})).material;
 const {page:p,errors}=await surface(t,f);await catalogue(p);await p.locator('[data-material-preview="'+material.id+'"]').click();await p.locator('.learner-preview-dialog[open]').waitFor();
 const downloaded=p.waitForEvent('download');await p.locator('[data-material-file]').click();const file=await downloaded;
 assert.deepEqual(await readFile(await file.path()),Buffer.from(pdf));assert.equal(await countAssignments(f),0);
 await p.keyboard.press('Escape');await p.locator('.learner-preview-dialog').waitFor({state:'detached'});
 await materialCall(f.db,'withdraw',{id:material.id,fingerprint:material.fingerprint,reason:'Withdraw between catalogue and recipient confirmation'});
 await p.locator('[data-material-select="'+material.id+'"]').click();await p.locator('[data-assignment-preview-retry]').waitFor();
 assert.equal(await p.locator('[data-assignment-send]').count(),0);assert.equal(await countAssignments(f),0);
 const requests=await p.evaluate(()=>window.__materialCalls);assert.ok(requests.some(x=>x.name==='manage-supplementary-resources'&&x.body.action==='open'&&x.body.payload.id===material.id));
 assert.equal(requests.some(x=>x.body.action==='assign'),false);assert.deepEqual(errors,[]);
});

test('selected material reaches real recipients; lost send acknowledgement locks parent navigation and retries exactly once',async t=>{
 const f=await fixture();t.after(()=>f.db.close());await addLearner(f.db);const material=await published(f.db);
 const ui=await surface(t,f),p=ui.page;await catalogue(p);await p.locator('[data-material-select="'+material.id+'"]').click();await p.locator('[data-assignment-send]').waitFor();
 await p.locator('[name=assignmentAudience][value=selected]').check();await p.locator('[data-recipient="'+id(9112)+'"]').check();
 await p.locator('[data-assignment-instructions]').fill('Only the selected learner receives this instruction.');
 ui.drop('assign','manage-resource-assignments');await p.locator('[data-assignment-send]').click();await p.locator('[data-assignment-retry-send]:not([hidden])').waitFor();
 assert.equal(await p.evaluate(()=>window.__materialUI.canLeave()),false);
 assert.equal(await p.evaluate(()=>window.__materialUI.hasUnsaved()),true);
 assert.deepEqual(await linkExit(p),{reached:false,secondCheck:null});
 assert.equal(await exitEvent(p,'beforeunload'),true);assert.equal(await exitEvent(p,'haiedu-before-signout'),true);
 assert.equal(await countAssignments(f),1);
 await p.locator('[data-assignment-retry-send]').click();await p.locator('.assignment-receipt').waitFor();
 const sent=await p.evaluate(()=>window.__materialCalls.filter(x=>x.name==='manage-resource-assignments'&&x.body.action==='assign'));
 assert.equal(sent.length,2);assert.deepEqual(sent[0].body,sent[1].body);assert.equal(await countAssignments(f),1);
 assert.equal((await call(f.db,'inbox',{}, {actor:10})).assignments.length,0);
 const inbox=(await call(f.db,'inbox',{}, {actor:12})).assignments;assert.equal(inbox.length,1);assert.equal(inbox[0].instructions,'Only the selected learner receives this instruction.');
 assert.equal(await p.evaluate(()=>window.__materialUI.canLeave()),true);assert.deepEqual(ui.errors,[]);
});

test('late catalogue cannot cross a replaced context, disposed chooser or changed account',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const a=await published(f.db,{definition:{title:'Old unit publication'}}),b=await published(f.db,{index:1,definition:{title:'New unit publication'}});
 const first={action:'list',name:'manage-supplementary-resources'},ui=await surface(t,f,{initialHold:first}),p=ui.page;
 await expect.poll(()=>Boolean(first.release)).toBe(true);await p.evaluate(scope=>window.__mountMaterial(scope),selectedContext(1));await catalogue(p);await release(first,p);
 await expect(p.locator('[data-material-select="'+b.id+'"]').first()).toBeVisible();assert.equal(await p.locator('[data-material-select="'+a.id+'"]').count(),0);
 const disposed=ui.hold('list','manage-supplementary-resources');await p.locator('[data-material-refresh]').click();await expect.poll(()=>Boolean(disposed.release)).toBe(true);
 await p.evaluate(()=>window.__materialUI.dispose());await release(disposed,p);assert.equal(await p.locator('#materialRoot').innerText(),'');
 await p.evaluate(scope=>window.__mountMaterial(scope),selectedContext(0));await catalogue(p);
 const changed=ui.hold('list','manage-supplementary-resources');await p.locator('[data-material-refresh]').click();await expect.poll(()=>Boolean(changed.release)).toBe(true);
 await p.evaluate(()=>window.__materialSwitchAccount());await release(changed,p);
 assert.equal(await p.locator('[data-material-select]').count(),0);await expect(p.locator('#materialRoot')).not.toContainText('Old unit publication');assert.deepEqual(ui.errors,[]);
});

test('an obsolete parent guard prevents an auth event from overwriting the replacement view before disposal',async t=>{
 const f=await fixture();t.after(()=>f.db.close());await published(f.db);
 const {page:p,errors}=await surface(t,f);await catalogue(p);
 await p.evaluate(()=>{window.__materialCurrent=false;document.getElementById('materialRoot').textContent='Replacement view';window.__materialSwitchAccount();});
 assert.equal(await p.locator('#materialRoot').innerText(),'Replacement view');assert.deepEqual(errors,[]);
});

test('late recipient preview cannot repopulate a disposed parent or a new account',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const material=await published(f.db);
 const ui=await surface(t,f),p=ui.page;await catalogue(p);
 const held=ui.hold('preview','manage-resource-assignments');await p.locator('[data-material-select="'+material.id+'"]').click();await expect.poll(()=>Boolean(held.release)).toBe(true);
 await p.evaluate(()=>{window.__materialCurrent=false;window.__materialUI.dispose();});await release(held,p);
 assert.equal(await p.locator('[data-assignment-send],[data-recipient]').count(),0);
 await p.evaluate(()=>window.__mountMaterial());await catalogue(p);
 const changed=ui.hold('preview','manage-resource-assignments');await p.locator('[data-material-select="'+material.id+'"]').click();await expect.poll(()=>Boolean(changed.release)).toBe(true);
 await p.evaluate(()=>window.__materialSwitchAccount());await release(changed,p);
 assert.equal(await p.locator('[data-assignment-send],[data-recipient]').count(),0);assert.equal(await countAssignments(f),0);assert.deepEqual(ui.errors,[]);
});

test('Sent opens the exact resource receipt and uncertain cancellation preserves its original reason and revision',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const material=await published(f.db),assignment=(await call(f.db,'assign',await prepared(f.db,material))).assignment;
 const ui=await surface(t,f,{initialAssignmentId:assignment.id}),p=ui.page;await p.locator('.assignment-receipt').waitFor();
 assert.equal(await p.locator('.assignment-receipt-id').innerText(),assignment.id);
 await p.locator('.assignment-cancel summary').click();await p.locator('[data-assignment-cancel]').click();
 assert.equal((await call(f.db,'get',{id:assignment.id})).assignment.status,'assigned');
 await p.locator('[data-assignment-cancel-reason]').fill('Synthetic changed classroom plan.');ui.drop('cancel','manage-resource-assignments');await p.locator('[data-assignment-cancel]').click();
 await p.locator('[data-assignment-retry-cancel]').waitFor();assert.equal(await p.evaluate(()=>window.__materialUI.canLeave()),false);assert.equal(await p.evaluate(()=>window.__materialUI.hasUnsaved()),true);
 assert.deepEqual(await linkExit(p),{reached:false,secondCheck:null});
 assert.equal(await exitEvent(p,'beforeunload'),true);assert.equal(await exitEvent(p,'haiedu-before-signout'),true);
 assert.equal(await p.locator('[data-assignment-cancel-reason]').isDisabled(),true);
 await p.locator('[data-assignment-retry-cancel]').click();await expect(p.locator('.assignment-receipt h4')).toContainText('չեղարկված');
 const cancels=await p.evaluate(()=>window.__materialCalls.filter(x=>x.body.action==='cancel'));
 assert.equal(cancels.length,2);assert.deepEqual(cancels[0].body,cancels[1].body);
 const receipt=await call(f.db,'get',{id:assignment.id});assert.equal(receipt.assignment.cancelReason,'Synthetic changed classroom plan.');assert.equal(receipt.events.filter(x=>x.event==='canceled').length,1);
 assert.equal(await p.evaluate(()=>window.__materialUI.canLeave()),true);assert.deepEqual(ui.errors,[]);
});

test('dirty cancellation guards page exits and discards once across repeated parent checks, with listeners removed on disposal',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const material=await published(f.db),assignment=(await call(f.db,'assign',await prepared(f.db,material))).assignment;
 const {page:p,errors}=await surface(t,f,{initialAssignmentId:assignment.id});await p.locator('.assignment-receipt').waitFor();await p.locator('.assignment-cancel summary').click();
 const reason=p.locator('[data-assignment-cancel-reason]');await reason.fill('Preserve this cancellation draft.');
 let accept=false;const prompts=[];p.on('dialog',async dialog=>{prompts.push(dialog.type());if(accept)await dialog.accept();else await dialog.dismiss();});
 assert.equal(await exitEvent(p,'beforeunload'),true);
 assert.deepEqual(await linkExit(p),{reached:false,secondCheck:null});assert.equal(prompts.length,1);await expect(reason).toHaveValue('Preserve this cancellation draft.');
 assert.equal(await exitEvent(p,'haiedu-before-signout'),true);assert.equal(prompts.length,2);
 await p.locator('[data-assignment-close]').click();assert.equal(await p.evaluate(()=>window.__materialClosed),0);assert.equal(prompts.length,3);
 // Links which keep this page open must not discard its cancellation reason.
 for(const options of [{href:'#receipt'},{target:'_blank'},{ctrlKey:true},{href:'/synthetic.pdf',download:true}])assert.equal((await linkExit(p,options)).reached,true);
 assert.equal(prompts.length,3);await expect(reason).toHaveValue('Preserve this cancellation draft.');
 // Exercise Chromium's real reload warning, rather than only a synthetic event.
 const reload=p.reload().catch(()=>null);await expect.poll(()=>prompts.filter(type=>type==='beforeunload').length).toBe(1);await reload;
 await expect(reason).toHaveValue('Preserve this cancellation draft.');
 accept=true;const before=prompts.length;
 assert.deepEqual(await linkExit(p,{parentCheck:true}),{reached:true,secondCheck:true});assert.equal(prompts.length,before+1);
 await expect(reason).toHaveValue('');assert.equal(await p.evaluate(()=>window.__materialUI.hasUnsaved()),false);assert.equal(await exitEvent(p,'beforeunload'),false);
 await reason.fill('A new cancellation draft.');const beforeSignout=prompts.length;
 assert.equal(await exitEvent(p,'haiedu-before-signout'),false);assert.equal(await p.evaluate(()=>window.__materialUI.canLeave()),true);assert.equal(prompts.length,beforeSignout+1);await expect(reason).toHaveValue('');
 await reason.fill('Disposed draft.');await p.evaluate(()=>window.__materialUI.dispose());const afterDispose=prompts.length;
 assert.equal(await exitEvent(p,'beforeunload'),false);assert.equal(await exitEvent(p,'haiedu-before-signout'),false);assert.equal((await linkExit(p)).reached,true);assert.equal(prompts.length,afterDispose);
 assert.equal((await call(f.db,'get',{id:assignment.id})).assignment.status,'assigned');assert.deepEqual(errors,[]);
});

test('material catalogue and recipient confirmation reflow at 390/768/1280 with normal and doubled text and keyboard controls',async t=>{
 const f=await fixture();t.after(()=>f.db.close());await addLearner(f.db);const material=await published(f.db,{definition:{title:'Synthetic material with a title long enough to wrap on narrow screens'}});
 const {page:p,errors}=await surface(t,f);await catalogue(p);
 for(const width of [390,768,1280])for(const scale of [1,2]){
  await p.setViewportSize({width,height:960});await p.evaluate(scale=>document.documentElement.style.fontSize=16*scale+'px',scale);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'catalogue width '+width+' scale '+scale);
 }
 await p.locator('[data-material-select="'+material.id+'"]').focus();await p.keyboard.press('Enter');await p.locator('[data-assignment-send]').waitFor();
 await p.locator('[name=assignmentAudience][value=selected]').check();await p.locator('[data-recipient="'+id(9112)+'"]').focus();await p.keyboard.press('Space');assert.equal(await p.locator('[data-recipient="'+id(9112)+'"]').isChecked(),true);
 for(const width of [390,768,1280])for(const scale of [1,2]){
  await p.setViewportSize({width,height:960});await p.evaluate(scale=>document.documentElement.style.fontSize=16*scale+'px',scale);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'recipients width '+width+' scale '+scale);
 }
 assert.equal(await countAssignments(f),0);assert.deepEqual(errors,[]);
});
