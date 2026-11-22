import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {authoringFixture,id,context,token} from '../fixtures/teacher-task-authoring-api.mjs';
import {compile} from '../fixtures/learning-acceptance.mjs';
import {createSupplementaryResourcesHandler} from '../../supabase/functions/_shared/supplementary-resources-handler.mjs';

let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});
const scope=(index=0)=>({...context(index,true),classId:id(321),className:'Ցուցադրական դասարան'});

async function surface(t,{mode='assign',initialKind=null,selectedScope=scope(),width=1280,large=false}={}){
  const f=await authoringFixture({delivery:true});t.after(()=>f.db.close());
  const {hasActiveLiveSession}=compile(await readFile(new URL('../../supabase/functions/_shared/auth.ts',import.meta.url),'utf8'),{},['hasActiveLiveSession']);
  f.handleSupplementary=createSupplementaryResourcesHandler({createAdmin:()=>f.admin,hasActiveLiveSession,env:{url:'https://fixture.invalid',key:'fixture'}});
  const bc=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});t.after(()=>bc.close());
  const page=await bc.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);let hold=null,drop=null,wrongReceipt=false,badCustomReceipt=false;
  const css=[...(await readFile(new URL('../../web/teacher.html',import.meta.url),'utf8')).matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(m=>m[0].replace('href="./','href="/')).join('');
  await page.addInitScript(({actor,credential,options,large})=>{
    let session={user:{id:actor}},listeners=[];
    window.__calls=[];window.__routes=[];window.__options=options;window.__actor=actor;window.__large=large;
    window.__client={auth:{getSession:async()=>({data:{session}}),onAuthStateChange(fn){listeners.push(fn);return{data:{subscription:{unsubscribe(){listeners=listeners.filter(x=>x!==fn);}}}};}},functions:{async invoke(name,{body}){
      window.__calls.push({name,body});
      const r=await fetch('/fixture/'+name,{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await r.json();return r.ok?{data}:{data,error:{message:data.error}};
    }}};
    window.__listenerCount=()=>listeners.length;
    window.__switch=()=>{session={user:{id:'other-account'}};[...listeners].forEach(fn=>fn('SIGNED_IN',session));};
  },{actor:id(20),credential:token(20),options:{mode,initialKind,context:selectedScope},large});
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin!=='https://assignment-area.test')return route.abort();
    if(u.pathname.startsWith('/fixture/')){
      const name=u.pathname.split('/').at(-1),body=req.postDataJSON();
      const handler={'manage-writing-assignments':f.handle,'manage-supplementary-resources':f.handleSupplementary,'manage-resource-assignments':f.handleAssignments,'manage-teacher-task-drafts':f.handleDraft,'manage-teacher-task-delivery':f.handleDelivery}[name];
      assert.ok(handler,'Unexpected service '+name);
      const response=await handler(new Request('https://fixture.invalid',{method:'POST',headers:req.headers(),body:req.postDataBuffer()}));
      if(hold?.action===body.action){const slot=hold;hold=null;await new Promise(resolve=>{slot.release=resolve;});}
      if(drop===body.action){drop=null;return route.fulfill({status:503,contentType:'application/json',body:'{"error":"unknown_transport"}'});}
      const data=await response.json();
      if(badCustomReceipt&&name==='manage-teacher-task-delivery'&&body.action==='assign'&&data.delivery){badCustomReceipt=false;data.delivery.draftRevision++;}
      if(wrongReceipt&&body.action==='get'&&data.assignment)data.assignment.context={...data.assignment.context,unitId:id(9999)};
      return route.fulfill({status:response.status,contentType:'application/json',body:JSON.stringify(data)});
    }
    if(u.pathname==='/harness')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+css+'<body class="hm-role-workspace" data-role-workspace="teacher"><main style="max-width:65rem;margin:auto;padding:1rem"><a href="/outside">Գլխավոր էջ</a><div id="root"></div></main><script type="module">import{mountTeacherAssignmentArea}from"/teacher-assignment-workspace.mjs";import{mountTeacherWritingAssignments}from"/writing-assignments.mjs";if(window.__large)document.documentElement.style.fontSize="32px";window.__mount=(options={},writing=false)=>{window.__view?.dispose();const root=document.querySelector("#root");window.__view=(writing?mountTeacherWritingAssignments:mountTeacherAssignmentArea)({root,client:window.__client,actorId:window.__actor,...window.__options,...options,onRoute:value=>window.__routes.push(value)});};window.__mount();</script>'});
    const source=u.pathname==='/teacher-task-send.mjs'&&process.env.TEACHER_TASK_SEND_SOURCE_OVERRIDE||u.pathname==='/writing-assignments.mjs'&&process.env.TEACHER_WRITING_SOURCE_OVERRIDE||new URL('../../web'+u.pathname,import.meta.url);
    try{return route.fulfill({body:await readFile(source),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.woff2')?'font/woff2':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto('https://assignment-area.test/harness');
  return{...f,page,errors,drop(action){drop=action;},hold(action){const slot={action};hold=slot;return slot;},wrongReceipt(){wrongReceipt=true;},malformedReceipt(){badCustomReceipt=true;}};
}
async function choose(p,kind){await p.locator(`[data-assignment-kind="${kind}"]`).click();await p.locator('[data-assignment-continue]').click();}
async function courseRecipients(p){await p.locator('[data-wa-task]').first().click();await p.locator('[data-wa-recipients]').click();await expect(p.locator('[data-wa-send]')).toBeEnabled();}

test('Assign chooses among real work types without reading a catalogue before Continue',async t=>{
  const f=await surface(t),p=f.page;
  await expect(p.locator('[data-assignment-kind]')).toHaveCount(3);
  await expect(p.locator('[data-assignment-continue]')).toBeDisabled();
  assert.deepEqual(await p.evaluate(()=>window.__calls),[]);
  await p.locator('[data-assignment-kind=course]').focus();await p.keyboard.press('Enter');
  await expect(p.locator('[data-assignment-kind=course]')).toHaveAttribute('aria-pressed','true');
  await p.locator('[data-assignment-continue]').click();await expect(p.locator('[data-wa-task]').first()).toBeVisible();
  await expect(p.locator('[data-assignment-workspace]')).toBeFocused();
  await p.locator('[data-assignment-kind-back]').click();await expect(p.locator('[data-assignment-kind=course]')).toBeFocused();
  await choose(p,'custom');await expect(p.locator('[data-drafts-new]')).toBeVisible();
  await expect(p.locator('[data-assignment-workspace] h2')).toHaveText('Սևագրեր');
  await p.locator('[data-assignment-kind-back]').click();await choose(p,'material');
  await expect.poll(()=>p.evaluate(()=>window.__calls.some(x=>x.name==='manage-resource-assignments'&&x.body.action==='catalog'))).toBe(true);
  await p.locator('[data-assignment-kind-back]').click();
  assert.equal(await p.evaluate(()=>window.__listenerCount()),1);
  await choose(p,'custom');await expect(p.locator('[data-drafts-new]')).toBeVisible();
  assert.equal(await p.evaluate(()=>window.__listenerCount()),2);
  for(const {body} of await p.evaluate(()=>window.__calls))assert.deepEqual(body.context,context(0,true));
  assert.deepEqual(f.errors,[]);
});

test('an uncertain course send blocks type changes and retries the exact recipient request',async t=>{
  const f=await surface(t,{initialKind:'course'}),p=f.page;await courseRecipients(p);
  await p.locator('[name=writingAudience][value=selected]').check();await p.locator('[data-wa-recipient]').first().check();
  f.drop('assign');await p.locator('[data-wa-send]').click();await expect(p.locator('[data-wa-retry]')).toBeVisible();
  await p.locator('[data-assignment-kind-back]').click();await expect(p.locator('[data-wa-retry]')).toBeVisible();
  assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);
  await p.locator('[data-wa-retry]').click();await expect(p.locator('[data-wa-step]')).toContainText('Հաստատում');
  const calls=await p.evaluate(()=>window.__calls.filter(x=>x.body.action==='assign'));assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);
  assert.equal((await f.db.query('select count(*)::int n from writing_assignments')).rows[0].n,1);
  await p.locator('[data-assignment-kind-back]').click();await choose(p,'course');await p.locator('[data-wa-task]').first().click();await p.locator('[data-wa-recipients]').click();
  await expect(p.locator('[data-wa-send]')).toBeDisabled();assert.deepEqual(f.errors,[]);
});

test('My tasks mounts only scoped saved drafts and preserves dirty and uncertain-save guards',async t=>{
  const f=await surface(t,{mode:'tasks'}),p=f.page;
  await expect(p.locator('[data-drafts-new]')).toBeVisible();await expect(p.locator('[data-assignment-kind]')).toHaveCount(0);
  await expect(p.locator('[data-assignment-workspace] h2')).toHaveText('Սևագրեր');
  await p.locator('[data-drafts-new]').click();await p.locator('[data-field=title]').fill('Private scoped task');
  await p.locator('[data-field=instructions]').fill('Explain your answer.');await p.locator('[data-field=text]').fill('Read this source.');
  p.once('dialog',dialog=>dialog.dismiss());await p.locator('[data-drafts-close]').click();assert.deepEqual(await p.evaluate(()=>window.__routes),[]);
  f.drop('create');await p.locator('[data-editor-save]').click();await expect(p.locator('[data-editor-retry]')).toBeVisible();
  await p.locator('[data-drafts-close]').click();assert.deepEqual(await p.evaluate(()=>window.__routes),[]);
  await p.locator('[data-editor-retry]').click();await expect(p.locator('[data-editor-message]')).toContainText('Սևագիրը պահպանված է');
  const calls=await p.evaluate(()=>window.__calls.filter(x=>x.body.action==='create'));assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);
  await p.locator('[data-drafts-close]').click();assert.deepEqual(await p.evaluate(()=>window.__routes),[{view:'assign',kind:null}]);
  assert.equal((await f.db.query('select count(*)::int n from teacher_task_drafts')).rows[0].n,1);
  assert.equal((await f.db.query('select count(*)::int n from teacher_task_deliveries')).rows[0].n,0);
  assert.deepEqual(f.errors,[]);
});

test('a typed cancellation reason survives a rejected work-type change',async t=>{
  const f=await surface(t,{initialKind:'course'}),p=f.page;await courseRecipients(p);await p.locator('[data-wa-send]').click();
  await expect(p.locator('[data-wa-step]')).toContainText('Հաստատում');
  await p.locator('.wa-cancel summary').click();await p.locator('[data-wa-reason]').fill('Keep this unfinished reason');
  assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);
  p.once('dialog',dialog=>dialog.dismiss());await p.locator('[data-assignment-kind-back]').click();
  await expect(p.locator('[data-wa-reason]')).toHaveValue('Keep this unfinished reason');
  await expect(p.locator('[data-assignment-kind]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});

test('replacing the selected release disposes late reads and account changes clear the whole shell',async t=>{
  const f=await surface(t),p=f.page,held=f.hold('catalog');await choose(p,'course');
  await expect.poll(()=>Boolean(held.release)).toBe(true);
  await p.evaluate(context=>window.__mount({context,mode:'tasks',initialKind:null}),scope(1));
  await expect(p.locator('[data-drafts-new]')).toBeVisible();
  const oldResponse=p.waitForResponse(r=>r.url().endsWith('/manage-writing-assignments')&&r.request().postDataJSON().action==='catalog');
  held.release();await oldResponse;await p.evaluate(()=>new Promise(requestAnimationFrame));
  await expect(p.locator('[data-wa-task]')).toHaveCount(0);
  assert.deepEqual((await p.evaluate(()=>window.__calls.filter(x=>x.name==='manage-teacher-task-drafts'))).at(-1).body.context,context(1,true));
  const late=f.hold('list');await p.locator('[data-drafts-refresh]').click();await expect.poll(()=>Boolean(late.release)).toBe(true);
  const accountResponse=p.waitForResponse(r=>r.url().endsWith('/manage-teacher-task-drafts')&&r.request().postDataJSON().action==='list');
  await p.evaluate(()=>window.__switch());late.release();await accountResponse;await p.evaluate(()=>new Promise(requestAnimationFrame));await expect(p.locator('#root')).toContainText('Հաշիվը փոխվել է');
  await expect(p.locator('[data-drafts-new]')).toHaveCount(0);await expect(p.locator('[data-assignment-kind-back]')).toHaveCount(0);
  assert.deepEqual(f.errors,[]);
});

test('Sent course entry reuses history and saved receipts with guarded cancellation and exact scope',async t=>{
  const f=await surface(t,{initialKind:'course'}),p=f.page;await courseRecipients(p);await p.locator('[data-wa-send]').click();
  await expect(p.locator('[data-wa-step]')).toContainText('Հաստատում');const assignment=(await f.db.query('select id from writing_assignments')).rows[0].id;
  await p.evaluate(()=>window.__mount({initialPhase:'history'},true));await expect(p.locator('[data-wa-receipt]')).toHaveCount(1);
  await p.evaluate(id=>window.__mount({initialAssignmentId:id},true),assignment);await expect(p.locator('[data-wa-step]')).toContainText('Հաստատում');
  await p.locator('.wa-cancel summary').click();await p.locator('[data-wa-reason]').fill('Keep this unfinished reason');
  assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);
  p.once('dialog',dialog=>dialog.dismiss());assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);
  p.once('dialog',dialog=>dialog.accept());assert.equal(await p.evaluate(()=>window.__view.canLeave()),true);
  f.wrongReceipt();await p.evaluate(id=>window.__mount({initialAssignmentId:id},true),assignment);
  await expect(p.locator('[data-wa-message]')).toContainText('հասանելիությունն ավարտվել է');await expect(p.locator('[data-wa-reason]')).toHaveCount(0);
  assert.deepEqual(f.errors,[]);
});

test('an incomplete school context never mounts a sender or reads a personal catalogue',async t=>{
  const f=await surface(t,{mode:'tasks',selectedScope:{classId:id(321)}}),p=f.page;
  await expect(p.locator('#root')).toContainText('ընտրեք հասանելի դասարանն ու բաժինը');assert.deepEqual(await p.evaluate(()=>window.__calls),[]);
  await expect(p.locator('[data-drafts-new]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});

test('custom send receipt names the learner destination and exact scoped teacher follow-up only after confirmation',async t=>{
  const selectedScope={...scope(),subjectName:'Առարկա',unitTitleHy:'Բաժին 1'};
  const f=await surface(t,{mode:'tasks',selectedScope}),p=f.page;
  await p.locator('[data-drafts-new]').click();await p.locator('[data-field=title]').fill('Պատճառաբանված պատասխան');
  await p.locator('[data-field=instructions]').fill('Բացատրեք ձեր պատասխանը։');await p.locator('[data-field=text]').fill('Կարդացեք օրինակը։');
  await p.locator('[data-editor-prepare]').click();await expect(p.locator('[data-send-confirm]')).toBeEnabled();
  await expect(p.locator('[data-send-context]')).toHaveText('Ցուցադրական դասարան · Առարկա · Բաժին 1');
  await expect(p.getByTestId('teacher-send-destination')).toContainText('«Իմ աշխատանքները» → «Կատարելու»');
  f.malformedReceipt();await p.locator('[data-send-confirm]').click();await expect(p.locator('[data-send-retry]')).toBeVisible();
  await expect(p.getByTestId('teacher-send-sent')).toHaveCount(0);await expect(p.getByTestId('teacher-send-review')).toHaveCount(0);
  await p.locator('[data-drafts-close]').click();assert.deepEqual(await p.evaluate(()=>window.__routes),[]);
  await p.locator('[data-send-retry]').click();await expect(p.getByTestId('teacher-send-sent')).toBeVisible();
  for(const [key,view,tab] of [['sent','assignments','sent'],['review','review',null]]){
    const target=new URL(await p.getByTestId('teacher-send-'+key).getAttribute('href'),p.url());
    assert.equal(target.pathname,'/teacher.html');assert.equal(target.searchParams.get('view'),view);assert.equal(target.searchParams.get('tab'),tab);
    for(const [parameter,field] of [['class','classId'],['assignment','assignmentId'],['release','curriculumReleaseId'],['unit','unitId']])assert.equal(target.searchParams.get(parameter),selectedScope[field]);
    if(key==='review')assert.equal(target.searchParams.get('taskKind'),'custom');
  }
  assert.equal((await f.db.query('select count(*)::int n from teacher_task_deliveries')).rows[0].n,1);
  assert.deepEqual(f.errors,[]);
});
