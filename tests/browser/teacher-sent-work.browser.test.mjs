import {refuseAction,rateWaitMessage} from '../fixtures/rate-refusal-browser.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {studentTaskFixture,textDefinition,id,context,token} from '../fixtures/teacher-task-student-api.mjs';

let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});
const selected={...context(0,true),classId:id(321),className:'Դասարան',unitTitleHy:'Բաժին'};
const course=(n,scope=selected)=>({id:id(2000+n),context:Object.fromEntries(['assignmentId','curriculumReleaseId','unitId'].map(k=>[k,scope[k]])),task:{definition:{title:'Դասընթացի աշխատանք '+n,locale:'hy'}},recipientCount:2,status:'assigned',revision:1,assignedAt:'2026-11-21T10:00:00Z',cancelReason:null,canceledAt:null});
const own=n=>({id:id(3000+n),title:'Սեփական աշխատանք '+n,recipientCount:2,submissionCount:1,cancelled:false,sentAt:'2026-11-21T09:00:00Z'});
const material=n=>({...course(n+500),material:{version:1,definition:{title:'Նյութային աշխատանք '+n,locale:'hy',format:'link',url:'https://example.org/material'}}});
const envelope=(service,rows=[],{offset=0,hasMore=false,readOnly=false}={})=>({...(service==='manage-writing-assignments'?{version:'writing-assignments-v1'}:service==='manage-teacher-task-review'?{version:'teacher-task-review-v1'}:{}),[service==='manage-teacher-task-review'?'entries':'assignments']:rows,hasMore,nextOffset:offset+50,readOnly});
const endpointKind=service=>service==='manage-writing-assignments'?'course':service==='manage-resource-assignments'?'material':'custom';

async function surface(t,{respond=({service,body})=>envelope(service,[],{offset:body.payload.offset??0}),scope=selected,width=1280,large=false,reviewOptions=null}={}){
 const bc=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});t.after(()=>bc.close());
 const page=await bc.newPage(),errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.addInitScript(({scope,actor,credential,large,reviewOptions})=>{
  let session={user:{id:actor}},listeners=[];window.__scope=scope;window.__routes=[];window.__states=[];window.__large=large;window.__reviewOptions=reviewOptions;window.__actor=actor;window.__current=true;
  window.__client={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{listeners.push(fn);return{data:{subscription:{unsubscribe(){listeners=listeners.filter(f=>f!==fn);}}}};}},functions:{invoke:async(service,{body})=>{const r=await fetch('/fixture/'+service,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+credential},body:JSON.stringify(body)});const data=await r.json();return r.ok?{data}:{data,error:{message:data.error}};}}};
  window.__switch=(notify=true)=>{session={user:{id:'different-account'}};if(notify)[...listeners].forEach(fn=>fn('SIGNED_IN',session));};
 },{scope,actor:id(20),credential:token(20),large,reviewOptions});
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!=='https://sent.test')return route.abort();
  if(u.pathname.startsWith('/fixture/')){
   const call={service:u.pathname.split('/').at(-1),body:req.postDataJSON()};calls.push(call);
   const result=await respond({...call,request:req});
   if(result instanceof Response)return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});
   return route.fulfill({status:result?.error?503:200,contentType:'application/json',body:JSON.stringify(result)});
  }
  if(u.pathname==='/harness')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/writing-assignments.css"><link rel="stylesheet" href="/resource-assignments.css"><body><main style="max-width:68rem;margin:auto;padding:1rem"><div id="root"></div></main><script type="module">import{mountTeacherSentWork}from'/teacher-sent-work.mjs';import{mountTeacherTaskReview}from'/teacher-task-review.mjs';window.__mount=(scope=window.__scope)=>{window.__view?.dispose();window.__scope=scope;window.__current=true;window.__view=window.__reviewOptions?mountTeacherTaskReview({root:document.querySelector('#root'),client:window.__client,actorId:window.__actor,context:scope,isCurrent:()=>window.__current,onStateChange:s=>window.__states.push(s),...window.__reviewOptions}):mountTeacherSentWork({root:document.querySelector('#root'),client:window.__client,actorId:window.__actor,context:scope,isCurrent:()=>window.__current,onRoute:r=>window.__routes.push(r)});};if(window.__large)document.documentElement.style.fontSize='32px';window.__mount();</script>`});
  try{return route.fulfill({body:await readFile(new URL('../../web'+u.pathname,import.meta.url)),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.woff2')?'font/woff2':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto('https://sent.test/harness');return{page,errors,calls};
}
async function loaded(page,kind){await expect(page.locator(`[data-sent-kind="${kind}"]`)).toHaveAttribute('aria-busy','false');await expect(page.getByTestId(`sent-${kind}-loaded`)).toBeVisible();}

test('three independent pages retain partial/error states, offsets and current/cancelled boundaries',async t=>{
 let materialFails=true;
 const {page:p,calls,errors}=await surface(t,{respond:({service,body})=>{
  const offset=body.payload.offset??0;
  if(service==='manage-resource-assignments'&&materialFails)return{error:'service_unavailable'};
  if(service==='manage-writing-assignments')return envelope(service,body.payload.state==='history'?[{...course(90),status:'canceled',cancelReason:'Synthetic reason'}]:offset?[course(51)]:Array.from({length:50},(_,i)=>course(i)),{offset,hasMore:!offset&&body.payload.state==='current'});
  if(service==='manage-teacher-task-review')return envelope(service,offset?[own(51)]:Array.from({length:50},(_,i)=>({...own(i),cancelled:true})),{offset,hasMore:!offset});
  return envelope(service,[],{offset});
 }});
 await loaded(p,'course');await loaded(p,'custom');await expect(p.locator('[data-sent-retry="material"]')).toBeVisible();
 await expect(p.locator('[data-sent-kind="custom"]')).toContainText('Բեռնված ուղարկումներում այս վիճակով առաջադրանք չկա');
 for(const item of [p.getByTestId('sent-course-item').nth(0),p.getByTestId('sent-course-item').nth(1)]){const title=(await item.locator('h4').innerText()).trim();await expect(item.locator('[data-sent-open]')).toHaveAccessibleName('Ստացողներ և պատմություն · '+title);await expect(item.locator('[data-sent-review]')).toHaveAccessibleName('Ստուգել աշխատանքները · '+title);}
 assert.equal(await p.getByTestId('sent-course-item').count(),50);await p.locator('[data-sent-more="course"]').click();await expect(p.getByTestId('sent-course-item')).toHaveCount(51);
 await p.locator('[data-sent-more="custom"]').click();await expect(p.getByTestId('sent-custom-item')).toHaveCount(1);
 materialFails=false;await p.locator('[data-sent-retry="material"]').click();await loaded(p,'material');await expect(p.locator('[data-sent-kind="material"]')).toContainText('Այս բաժնում ուղարկված առաջադրանք չկա');
 await p.locator('[data-sent-state="history"]').click();await expect(p.getByTestId('sent-course-item')).toHaveCount(1);await expect(p.getByTestId('sent-custom-item')).toHaveCount(50);
 assert.deepEqual(calls.filter(c=>c.service==='manage-writing-assignments').map(c=>c.body.payload),[{offset:0,state:'current'},{offset:50,state:'current'},{offset:0,state:'history'}]);
 assert.ok(calls.every(c=>Object.keys(c.body.context).sort().join()===['assignmentId','curriculumReleaseId','unitId'].sort().join()));
 assert.ok(calls.every(c=>['list','deliveries'].includes(c.body.action)),'overview never invokes mutations');assert.deepEqual(errors,[]);
});

test('late reads cannot repaint a new filter, selected class, disposed view or changed account',async t=>{
 const holds=[];const {page:p,calls,errors}=await surface(t,{respond:async({service,body})=>{
  if(service==='manage-writing-assignments'&&body.context.assignmentId===selected.assignmentId&&body.payload.state==='current'){await new Promise(resolve=>holds.push(resolve));return envelope(service,[course(1)],{offset:body.payload.offset});}
  return envelope(service,[],{offset:body.payload.offset??0});
 }});
 await expect.poll(()=>holds.length).toBe(1);await p.locator('[data-sent-state="history"]').click();await loaded(p,'course');holds.shift()();await p.waitForTimeout(50);await expect(p.getByTestId('sent-course-item')).toHaveCount(0);
 await p.locator('[data-sent-state="current"]').click();await expect.poll(()=>holds.length).toBe(1);
 const next={...selected,classId:id(322),...context(1,true),assignmentId:id(352)};await p.evaluate(scope=>window.__mount(scope),next);await loaded(p,'course');holds.shift()();await p.waitForTimeout(50);await expect(p.getByTestId('sent-course-item')).toHaveCount(0);
 assert.ok(calls.some(c=>c.body.context.assignmentId===next.assignmentId));
 await p.evaluate(()=>window.__switch());await expect(p.locator('#root')).toContainText('Հաշիվը փոխվել է');await expect(p.locator('[data-sent-kind]')).toHaveCount(0);
 await p.evaluate(()=>window.__view.dispose());await expect(p.locator('#root')).toBeEmpty();assert.deepEqual(errors,[]);
});

test('mismatched context is refused and terminal authorization denial clears all visible data',async t=>{
 let deny=false;const {page:p,errors}=await surface(t,{respond:({service,body})=>{
  if(deny)return{error:'assignment_forbidden'};
  if(service==='manage-writing-assignments')return envelope(service,[course(1,{...selected,unitId:id(999)})]);
  return envelope(service,service==='manage-teacher-task-review'?[own(1)]:[]);
 }});
 await loaded(p,'custom');await expect(p.locator('[data-sent-retry="course"]')).toBeVisible();await expect(p.getByTestId('sent-course-item')).toHaveCount(0);
 deny=true;await p.locator('[data-sent-refresh="custom"]').click();await expect(p.locator('#root')).toContainText('հասանելիությունը փոխվել է');await expect(p.getByTestId('sent-custom-item')).toHaveCount(0);assert.deepEqual(errors,[]);
});

test('exact course/material receipt adapters preserve read-only controls and scoped review routing',async t=>{
 const a=course(1),m=material(1);const {page:p,calls,errors}=await surface(t,{respond:({service,body})=>{
  if(body.action==='get')return{...(service==='manage-writing-assignments'?{version:'writing-assignments-v1'}:{}),assignment:service==='manage-writing-assignments'?a:m,readOnly:true,recipients:[{enrollmentId:id(371),studentName:'Synthetic learner'}],events:[{event:'assigned',at:a.assignedAt,detail:{}}]};
  return envelope(service,service==='manage-writing-assignments'?[a]:service==='manage-resource-assignments'?[m]:[],{readOnly:true});
 }});
 await loaded(p,'course');await loaded(p,'material');await p.locator('[data-sent-open="course"]').click();await expect(p.locator('[data-wa-body]')).toContainText('Synthetic learner');await expect(p.locator('[data-wa-cancel]')).toHaveCount(0);
 await p.locator('[data-sent-back]').click();await loaded(p,'material');await p.locator('[data-sent-open="material"]').click();await expect(p.locator('.assignment-receipt')).toContainText('Synthetic learner');await expect(p.locator('[data-assignment-cancel]')).toHaveCount(0);
 await p.locator('[data-sent-back]').click();await loaded(p,'course');await p.locator('[data-sent-review="course"]').click();const routes=await p.evaluate(()=>window.__routes);assert.equal(routes[0].taskKind,'course');assert.equal(routes[0].context.classId,selected.classId);assert.equal(routes[0].context.unitId,selected.unitId);
 assert.deepEqual(calls.filter(c=>c.body.action==='get').map(c=>c.body.payload.id),[a.id,m.id]);assert.ok(calls.every(c=>['list','deliveries','get'].includes(c.body.action)));assert.deepEqual(errors,[]);
});

test('own detail rereads its bounded page, never fabricates cancellation history, and refuses a moved row',async t=>{
 const row=own(1);let moved=false;const {page:p,calls,errors}=await surface(t,{respond:({service,body})=>{
  if(service==='manage-teacher-task-delivery')return{version:'teacher-task-delivery-v1',readOnly:true,delivery:{id:row.id,definition:textDefinition,recipientCount:2,sentAt:row.sentAt,recipients:[{studentName:'Synthetic learner',enrollmentId:id(371)}]}};
  return envelope(service,service==='manage-teacher-task-review'&&!moved?[{...row,cancelled:true}]:[],{readOnly:true});
 }});
 await loaded(p,'custom');await p.locator('[data-sent-state="history"]').click();await loaded(p,'custom');await p.locator('[data-sent-open="custom"]').click();await expect(p.locator('[data-tr-body]')).toContainText('Synthetic learner');await expect(p.locator('[data-tr-body]')).toContainText('Չեղարկված է');await expect(p.locator('[data-tr-cancel]')).toHaveCount(0);await expect(p.locator('[data-tr-body]')).not.toContainText('Չեղարկման պատճառը');
 moved=true;await p.locator('[data-tr-delivery-refresh]').click();await expect(p.locator('[data-tr-read-retry]')).toBeVisible();await expect(p.locator('[data-tr-body]')).not.toContainText('Synthetic learner');
 assert.equal(calls.filter(c=>c.body.action==='get').length,2);assert.deepEqual(errors,[]);
});

test('own delivery receipt and lost cancellation acknowledgement use actual SQL/Edge with one immutable request',async t=>{
 const f=await studentTaskFixture({review:true});t.after(()=>f.db.close());const delivery=await f.send(textDefinition,'selected',[id(371)]);let drop=true;
 const {page:p,calls,errors}=await surface(t,{respond:async({service,body,request})=>{
  const handler={'manage-writing-assignments':f.handle,'manage-resource-assignments':f.handleAssignments,'manage-teacher-task-review':f.handleReview,'manage-teacher-task-delivery':f.handleDelivery}[service];
  const response=await handler(new Request('https://fixture.invalid',{method:'POST',headers:request.headers(),body:request.postDataBuffer()}));
  if(body.action==='cancel'&&drop){drop=false;return{error:'unknown_transport'};}return response;
 }});
 await loaded(p,'custom');await expect(p.getByTestId('sent-custom-item')).toHaveCount(1);await p.locator('[data-sent-open="custom"]').click();await expect(p.locator('[data-tr-body]')).toContainText(textDefinition.title);
 await p.locator('[data-tr-body] summary').filter({hasText:'Չեղարկել'}).click();await p.locator('[data-tr-cancel-reason]').fill('Use a revised task.');
 p.once('dialog',d=>d.dismiss());await p.locator('[data-sent-back]').click();await expect(p.locator('[data-tr-cancel-reason]')).toHaveValue('Use a revised task.');
 await p.locator('[data-tr-cancel]').click();await expect(p.locator('[data-tr-retry]')).toBeVisible();assert.equal(await p.evaluate(()=>window.__view.canLeave()),false);assert.equal(await p.evaluate(()=>window.__view.hasUnsaved()),true);
 assert.equal(await p.evaluate(()=>document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true}))),false);
 await p.locator('[data-tr-retry]').click();await expect(p.locator('[data-tr-status]')).toContainText('Չեղարկումը հաստատված է');await expect(p.locator('[data-tr-cancel]')).toHaveCount(0);
 const sent=calls.filter(c=>c.body.action==='cancel');assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);assert.equal(sent[0].body.payload.deliveryId,delivery.id);
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_delivery_cancellations')).rows[0].n,1);assert.equal((await f.db.query('select count(*)::int n from teacher_task_deliveries')).rows[0].n,1);assert.deepEqual(errors,[]);
});

test('custom review persists the requested backend state and clears identity on silent account change',async t=>{
 const {page:p,calls,errors}=await surface(t,{reviewOptions:{initialState:'returned'},respond:({service,body})=>envelope(service,[],{offset:body.payload.offset??0})});
 await expect(p.locator('[data-tr-filter="returned"]')).toHaveAttribute('aria-pressed','true');assert.equal(calls[0].body.payload.state,'returned');
 await p.locator('[data-tr-filter="reviewed"]').click();await expect(p.locator('[data-tr-filter="reviewed"]')).toHaveAttribute('aria-pressed','true');assert.deepEqual(await p.evaluate(()=>window.__states),['reviewed']);
 await p.evaluate(()=>window.__switch(false));await p.locator('[data-tr-refresh]').click();await expect(p.locator('#root')).toContainText('Հաշիվը փոխվել է');assert.equal(calls.length,2);assert.deepEqual(errors,[]);
});

for(const width of [390,768,1280])for(const large of [false,true])test(`sent lists retain keyboard access at ${width}px and ${large?'200':'100'}% text`,async t=>{
 const {page:p,errors}=await surface(t,{width,large,respond:({service,body})=>envelope(service,service==='manage-writing-assignments'?[course(1)]:service==='manage-teacher-task-review'?[own(1)]:[material(1)],{offset:body.payload.offset??0})});
 await loaded(p,'course');await loaded(p,'custom');await loaded(p,'material');await p.evaluate(()=>document.fonts.ready);
 await p.locator('[data-sent-open="course"]').focus();await expect(p.locator('[data-sent-open="course"]')).toBeFocused();
 const metrics=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,font:getComputedStyle(document.documentElement).fontSize,clipped:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)}));
 assert.equal(metrics.overflow,false,JSON.stringify(metrics));assert.deepEqual(metrics.clipped,[]);if(large)assert.equal(metrics.font,'32px');assert.deepEqual(errors,[]);
});

test('disposal during an outstanding list and account change during a receipt both discard late data',async t=>{
 let releaseList;const first=await surface(t,{respond:async({service,body})=>{
  if(service==='manage-writing-assignments'){await new Promise(resolve=>releaseList=resolve);return envelope(service,[course(1)]);}
  return envelope(service,[],{offset:body.payload.offset??0});
 }});
 await expect.poll(()=>Boolean(releaseList)).toBe(true);await first.page.evaluate(()=>{window.__current=false;window.__view.dispose();});releaseList();await first.page.waitForTimeout(80);await expect(first.page.locator('#root')).toBeEmpty();assert.deepEqual(first.errors,[]);
 let releaseReceipt;const second=await surface(t,{respond:async({service,body})=>{
  if(body.action==='get'){await new Promise(resolve=>releaseReceipt=resolve);return{version:'writing-assignments-v1',assignment:course(1),readOnly:false,recipients:[{studentName:'Private synthetic name'}]};}
  return envelope(service,service==='manage-writing-assignments'?[course(1)]:[],{offset:body.payload.offset??0});
 }});
 await loaded(second.page,'course');await second.page.locator('[data-sent-open="course"]').click();await expect.poll(()=>Boolean(releaseReceipt)).toBe(true);await second.page.evaluate(()=>window.__switch());releaseReceipt();await second.page.waitForTimeout(80);
 await expect(second.page.locator('#root')).toContainText('Հաշիվը փոխվել է');await expect(second.page.locator('#root')).not.toContainText('Private synthetic name');await expect(second.page.locator('[data-sent-detail]')).toHaveCount(0);assert.deepEqual(second.errors,[]);
});

test('receipt authorization refusal clears the parent overview as well as the child detail',async t=>{
 const {page:p,errors}=await surface(t,{respond:({service,body})=>body.action==='get'?{error:'assignment_forbidden'}:envelope(service,service==='manage-writing-assignments'?[course(1)]:service==='manage-teacher-task-review'?[own(1)]:[])});
 await loaded(p,'course');await loaded(p,'custom');await p.locator('[data-sent-open="course"]').click();await expect(p.locator('#root')).toContainText('հասանելիությունը փոխվել է');
 await expect(p.locator('[data-sent-kind]')).toHaveCount(0);await expect(p.locator('[data-sent-detail]')).toHaveCount(0);assert.deepEqual(errors,[]);
});

test('Sent receipt reads retain the approved rate-limit message through the guarded proxy',async t=>{
 const {page:p,errors}=await surface(t,{respond:({service})=>envelope(service,service==='manage-writing-assignments'?[course(1)]:[])});
 await loaded(p,'course');await refuseAction(p,'manage-writing-assignments','get');await p.locator('[data-sent-open="course"]').click();
 await expect(p.locator('[data-wa-message]')).toHaveText(rateWaitMessage);await expect(p.locator('[data-wa-read-retry]')).toBeVisible();
 assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);await expect(p.locator('[data-sent-back]')).toBeEnabled();assert.deepEqual(errors,[]);
});

test('definite rate refusal in Sent own cancellation keeps the reason editable without an uncertain retry',async t=>{
 const row=own(1);const {page:p,calls,errors}=await surface(t,{respond:({service})=>service==='manage-teacher-task-delivery'?{version:'teacher-task-delivery-v1',readOnly:false,delivery:{id:row.id,definition:textDefinition,recipientCount:2,sentAt:row.sentAt,recipients:[{studentName:'Synthetic learner',enrollmentId:id(371)}]}}:envelope(service,service==='manage-teacher-task-review'?[row]:[])});
 await loaded(p,'custom');await p.locator('[data-sent-open="custom"]').click();await expect(p.locator('[data-tr-body]')).toContainText(textDefinition.title);
 await p.locator('[data-tr-body] summary').filter({hasText:'Չեղարկել'}).click();await p.locator('[data-tr-cancel-reason]').fill('Keep this reason after refusal.');await refuseAction(p,'manage-teacher-task-review','cancel');await p.locator('[data-tr-cancel]').click();
 await expect(p.locator('[data-tr-status]')).toHaveText(rateWaitMessage);await expect(p.locator('[data-tr-cancel-reason]')).toHaveValue('Keep this reason after refusal.');await expect(p.locator('[data-tr-cancel-reason]')).toBeEnabled();await expect(p.locator('[data-tr-cancel]')).toBeEnabled();await expect(p.locator('[data-tr-retry]')).toHaveCount(0);
 assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);assert.equal(calls.filter(call=>call.body.action==='cancel').length,0,'admission refusal never reaches the business handler');
 let asked=false;p.once('dialog',async dialog=>{asked=true;await dialog.dismiss();});await p.locator('[data-sent-back]').click();assert.equal(asked,true,'leaving asks about the editable reason rather than an uncertain write');await expect(p.locator('[data-tr-cancel-reason]')).toHaveValue('Keep this reason after refusal.');assert.deepEqual(errors,[]);
});

test('Sent uses the shared numeric teacher date and never turns missing or invalid dates into an epoch date',async t=>{
 let missing=false;
 const {page:p,errors}=await surface(t,{respond:({service})=>{
  if(service==='manage-writing-assignments')return envelope(service,missing?[{...course(4),assignedAt:null}]:[course(1),{...course(2),assignedAt:''},{...course(3),assignedAt:'not-a-date'}]);
  return envelope(service,service==='manage-teacher-task-review'?[own(1)]:[material(1)]);
 }});
 await loaded(p,'course');await loaded(p,'custom');await loaded(p,'material');
 await expect(p.getByTestId('sent-course-item').nth(0)).toContainText('Ուղարկվել է՝ 21.11.2026');await expect(p.getByTestId('sent-custom-item')).toContainText('Ուղարկվել է՝ 21.11.2026');await expect(p.getByTestId('sent-material-item')).toContainText('Ուղարկվել է՝ 21.11.2026');
 await expect(p.getByTestId('sent-course-item').nth(1)).toContainText('Ուղարկվել է՝ —');await expect(p.getByTestId('sent-course-item').nth(2)).toContainText('Ուղարկվել է՝ —');await expect(p.locator('#root')).not.toContainText('1970');
 // A non-string list timestamp is still an invalid contract; date formatting
 // does not weaken the existing row validation to make that record render.
 missing=true;await p.locator('[data-sent-refresh="course"]').click();await expect(p.locator('[data-sent-retry="course"]')).toBeVisible();await expect(p.getByTestId('sent-course-item')).toHaveCount(0);await expect(p.locator('#root')).not.toContainText('1970');assert.deepEqual(errors,[]);
});
