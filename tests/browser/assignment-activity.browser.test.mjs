import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {activityFixture,id,token,textDefinition} from '../fixtures/assignment-activity.mjs';
let browser;before(async()=>{browser=await chromium.launch({headless:true});});after(async()=>browser?.close());
const origin='https://assignment-activity.test';
async function surface(t,{role='teacher',f=null}={}){
 const bc=await browser.newContext({viewport:{width:1280,height:1000}});t.after(()=>bc.close());
 const page=await bc.newPage(),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 // Pause before loading the document so request-duration wall time cannot
 // move an asserted retry boundary while the test advances the native clock.
 await page.clock.install({time:new Date('2026-11-25T00:00:00Z')});
 await page.clock.pauseAt(new Date('2026-11-25T00:01:00Z'));
 await page.addInitScript(({role,actor})=>{
  let actorNow=actor;const listeners=[];
  window.__activity={role,actor,hold:false,pending:[],fail:false,calls:[],updates:[],release(){this.hold=false;this.pending.splice(0).forEach(fn=>fn());},switch(){actorNow='71000000-0000-4000-8000-000000000999';listeners.forEach(fn=>fn('SIGNED_IN',{user:{id:actorNow}}));}};
  window.__client={auth:{getSession:async()=>({data:{session:{user:{id:actorNow}}}}),onAuthStateChange(fn){listeners.push(fn);return{data:{subscription:{unsubscribe(){const n=listeners.indexOf(fn);if(n>=0)listeners.splice(n,1);}}}};}},functions:{async invoke(service,{body}){
   window.__activity.calls.push({service,body});
   if(window.__activity.fail==='limited')return{data:{error:'rate_limit_exceeded'},error:{context:new Response(JSON.stringify({error:'rate_limit_exceeded'}),{status:429,headers:{'retry-after':'90'}})}};
   if(window.__activity.fail)return{data:{error:'service_unavailable'},error:{}};
   const response=await fetch('/rpc',{method:'POST',body:JSON.stringify({service,body})});const data=await response.json();
   if(window.__activity.hold)await new Promise(resolve=>window.__activity.pending.push(resolve));
   return response.ok?{data}:{data,error:{context:response}};
  }}};
 },{role,actor:id(role==='teacher'?20:10)});
 const empty=()=>({version:'assignment-activity-v1',role,supported:true,snapshotAt:new Date().toISOString(),counts:role==='teacher'?{course:0,custom:0}:{todo:0,feedback:0},countsComplete:true,complete:true,items:[]});
 let reply=empty();
 await bc.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
  if(u.pathname==='/rpc'){
   requests.push(route.request().postDataJSON());
   const data=f?await f.activity(role):reply;
   return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  }
  if(u.pathname==='/harness')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/assignment-activity.css"><body><main style="max-width:68rem;padding:1rem;margin:auto"><div id="root"></div><label>Unfinished work<textarea id="draft" style="width:100%;min-width:0;max-width:100%;box-sizing:border-box"></textarea></label></main><script type="module">import{mountAssignmentActivity}from'/assignment-activity.mjs';window.__mount=()=>{window.__view=mountAssignmentActivity({root:document.querySelector('#root'),client:window.__client,actorId:window.__activity.actor,role:window.__activity.role,onUpdate:data=>window.__activity.updates.push(data)});};window.__mount();</script>`});
  try{const base=process.env.ASSIGNMENT_ACTIVITY_BASELINE_WEB_ROOT??new URL('../../web/',import.meta.url).pathname;return route.fulfill({body:await readFile(base+u.pathname),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin+'/harness');await expect(page.locator('[data-activity-counts]')).not.toHaveText('');
 return{page,errors,requests,setReply:data=>{reply=data;},empty};
}

test('new teacher submissions arrive on the visible timer, preserve editor text/focus and announce once',async t=>{
 const f=await activityFixture(t),{page:p,errors,requests}=await surface(t,{f});
 assert.equal(requests.length,1);await p.locator('#draft').fill('Keep this unfinished feedback');await p.locator('#draft').focus();
 const delivery=await f.send(textDefinition,'selected',[id(371)]);
 const content={kind:'text',text:'Synthetic student response'};
 const saved=await(await f.request('save',{id:delivery.id,expectedRevision:0,content})).json();
 const submitted=await f.request('submit',{id:delivery.id,expectedRevision:saved.work.revision,content,requestId:crypto.randomUUID()});assert.equal(submitted.status,200);
 await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-counts]')).toContainText('ձեր կազմած աշխատանքներ՝ 1');
 await expect(p.locator('[data-activity-status]')).toHaveText('1 նոր փոփոխություն աշխատանքներում։');
 await expect(p.locator('#draft')).toBeFocused();await expect(p.locator('#draft')).toHaveValue('Keep this unfinished feedback');
 assert.equal(await p.locator('[data-activity-details]').getAttribute('open'),null,'Background update never opens a panel above the editor');
 await p.locator('[data-activity-details] summary').click();const link=p.locator('[data-activity-event]');
 await expect(link).toHaveText(textDefinition.title);const target=new URL(await link.getAttribute('href'),p.url());
 assert.equal(target.searchParams.get('taskKind'),'custom');assert.equal(target.searchParams.get('class'),id(321));
 await link.focus();await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-status]')).toHaveText('');await expect(link).toBeFocused();
 assert.equal(requests.length,3);assert.deepEqual(errors,[]);
});

test('focus/visibility coalesce, hidden/pagehide suspend, and disposal/remount remove old timers and listeners',async t=>{
 const {page:p,requests,errors}=await surface(t);
 // The route records each request before its response arrives. The next
 // refresh timer starts only after onUpdate. Advance time from that point.
 const completed=async count=>{
  await expect.poll(()=>p.evaluate(()=>window.__activity.updates.length)).toBe(count);
  assert.equal(requests.length,count);
 };
 await completed(1);
 await p.clock.fastForward(1001);
 await p.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
 await completed(2);
 await p.evaluate(()=>Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'}));
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.clock.fastForward(120000);assert.equal(requests.length,2);
 await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));});await completed(3);
 await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await p.clock.fastForward(120000);assert.equal(requests.length,3);
 await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await completed(4);
 await p.evaluate(()=>window.__mount());await completed(5);
 await p.clock.fastForward(30000);await completed(6);
 await p.evaluate(()=>window.__view.dispose());await p.clock.fastForward(120000);await p.evaluate(()=>window.dispatchEvent(new Event('focus')));assert.equal(requests.length,6);assert.deepEqual(errors,[]);
});

test('held reads cannot repaint another account, and repeated events never start overlapping reads',async t=>{
 const {page:p,requests,errors}=await surface(t);
 await p.evaluate(()=>window.__activity.hold=true);await p.clock.fastForward(30000);await expect.poll(()=>requests.length).toBe(2);
 await p.evaluate(()=>{for(let n=0;n<10;n++){window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));}});
 await p.clock.fastForward(60000);assert.equal(requests.length,2);
 await p.evaluate(()=>window.__activity.switch());await expect(p.locator('#root')).toBeEmpty();
 await p.evaluate(()=>window.__activity.release());await p.clock.fastForward(120000);await expect(p.locator('#root')).toBeEmpty();assert.equal(requests.length,2);assert.deepEqual(errors,[]);
});

test('failed refresh keeps a labelled previous snapshot and backs off; a confirmed zero remains distinct',async t=>{
 const {page:p,requests,errors}=await surface(t);
 await p.evaluate(()=>window.__activity.fail=true);await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-status]')).toContainText('վերջին բեռնված տվյալները');
 const count=requests.length;await p.clock.fastForward(30000);assert.equal(requests.length,count,'No API attempt during the doubled backoff');
 await p.evaluate(()=>window.__activity.fail=false);await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-status]')).toHaveText('');assert.equal(requests.length,count+1);await expect(p.locator('[data-activity-counts]')).toContainText('0 աշխատանք');assert.deepEqual(errors,[]);
});

test('focus and visibility do not bypass the provider retry-after deadline',async t=>{
 const {page:p,errors}=await surface(t);
 await p.evaluate(()=>window.__activity.fail='limited');await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-status]')).toContainText('90 վայրկյան');
 assert.equal(await p.evaluate(()=>window.__activity.calls.length),2);
 await p.evaluate(()=>window.__activity.fail=false);await p.clock.fastForward(1001);
 await p.evaluate(()=>{for(let n=0;n<10;n++){window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));}});
 assert.equal(await p.evaluate(()=>window.__activity.calls.length),2,'Returning to the page cannot skip a known cooldown');
 await p.clock.fastForward(88998);assert.equal(await p.evaluate(()=>window.__activity.calls.length),2);
 await p.clock.fastForward(1);await expect(p.locator('[data-activity-status]')).toHaveText('');
 assert.equal(await p.evaluate(()=>window.__activity.calls.length),3);assert.deepEqual(errors,[]);
});

for(const role of ['teacher','student'])test(`refreshing a partial ${role} activity list preserves focus on its full-list link`,async t=>{
 const {page:p,empty,setReply,errors}=await surface(t,{role});
 const source=role==='teacher'?'custom':'task';
 const reply=(n,complete=false)=>({...empty(),complete,counts:role==='teacher'?{course:0,custom:21}:{todo:21,feedback:0},items:[{
  source,kind:role==='teacher'?'submission':'assigned',id:id(n),eventId:source+':'+id(n),title:'Synthetic activity '+n,at:'2026-11-25T00:00:00Z',
  context:{classId:id(321),assignmentId:id(351),enrollmentId:id(371),curriculumReleaseId:id(501),unitId:id(511)}
 }]});
 setReply(reply(900));await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-event]')).toHaveText('Synthetic activity 900');
 const summary=p.locator('[data-activity-details] summary');await summary.click();
 const more=p.getByRole('link',{name:role==='teacher'?'Բացել ստուգումը':'Իմ աշխատանքները',exact:true});
 await more.focus();await expect(more).toBeFocused();
 setReply(reply(901));await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-event]')).toHaveText('Synthetic activity 901');
 await expect(more).toBeFocused();
 setReply(reply(902,true));await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-event]')).toHaveText('Synthetic activity 902');
 await expect(more).toHaveCount(0);await expect(summary).toBeFocused();
 setReply(empty());await p.clock.fastForward(30000);
 await expect(p.locator('[data-activity-event]')).toHaveCount(0);
 await expect(p.locator('#root')).toBeVisible();await expect(summary).toBeFocused();
 await p.locator('#draft').focus();await p.clock.fastForward(30000);
 if(role==='student')await expect(p.locator('#root')).toBeHidden();
 await expect(p.locator('#draft')).toBeFocused();
 assert.deepEqual(errors,[]);
});

for(const role of ['teacher','student'])test(`activity is readable at phone/tablet/desktop and 200% text for ${role}`,async t=>{
 const {page:p,empty,setReply,errors}=await surface(t,{role});
 const source=role==='teacher'?'custom':'task';
 setReply({...empty(),counts:role==='teacher'?{course:0,custom:1}:{todo:1,feedback:0},items:[{source,kind:role==='teacher'?'submission':'assigned',id:id(900),eventId:source+':'+id(900),title:'Փորձնական առաջադրանք՝ երկար անվանումով',at:new Date().toISOString(),className:'Փորձնական դասարան',subjectName:'Առարկա',unitTitle:'Երկրորդ բաժին',context:{classId:id(321),assignmentId:id(351),enrollmentId:id(371),curriculumReleaseId:id(501),unitId:id(511)}}]});
 await p.clock.fastForward(30000);await expect(p.locator('[data-activity-counts]')).toContainText('1');await p.locator('summary').click();
 for(const width of [390,768,1280])for(const large of [false,true]){
  await p.setViewportSize({width,height:1000});await p.evaluate(large=>document.documentElement.style.fontSize=large?'200%':'100%',large);
  const layout=await p.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>({tag:e.tagName,cls:e.className,text:e.textContent.slice(0,70),right:e.getBoundingClientRect().right})),targets:[...document.querySelectorAll('#root button,#root summary,#root a')].map(e=>{const r=e.getBoundingClientRect();return Math.min(r.height,r.width);})}));
  assert.ok(layout.scroll<=layout.w+1,JSON.stringify({role,width,large,layout}));assert.ok(layout.targets.every(n=>n>=44),JSON.stringify(layout));
  await p.locator('[data-activity-event]').focus();await expect(p.locator('[data-activity-event]')).toBeFocused();
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+`/assignment-activity-${role}-${width}-${large?200:100}.png`,fullPage:true});}
 }
 assert.deepEqual(errors,[]);
});
