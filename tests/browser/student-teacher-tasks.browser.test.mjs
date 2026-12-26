import {refuseAction,rateWaitMessage} from '../fixtures/rate-refusal-browser.mjs';
import test,{before,after} from 'node:test';import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';import {chromium,expect} from '@playwright/test';
import {studentTaskFixture,textDefinition,docxBytes,pdf,id,context,token} from '../fixtures/teacher-task-student-api.mjs';
let browser;before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
import {createStudentWorkHandler} from '../../supabase/functions/_shared/student-work-handler.mjs';
import {compile} from '../fixtures/learning-acceptance.mjs';
const {hasActiveLiveSession:liveSession}=compile((await readFile(new URL('../../supabase/functions/_shared/auth.ts',import.meta.url),'utf8')),{},['hasActiveLiveSession']);
const combinedHandlers=new WeakMap();
// This fixture database predates sent practice; that one source answers as empty.
const withPractice=admin=>new Proxy(admin,{get:(target,key)=>key==='rpc'?async(name,args)=>name==='service_sent_practice_student'?{data:{version:'sent-practice-v1',assignments:[],hasMore:false,nextOffset:50},error:null}:target.rpc(name,args):typeof target[key]==='function'?target[key].bind(target):target[key]});
const combinedHandler=f=>{if(!combinedHandlers.has(f))combinedHandlers.set(f,createStudentWorkHandler({createAdmin:()=>withPractice(f.admin),hasActiveLiveSession:liveSession,env:{url:'https://fixture.invalid',key:'fixture'}}));return combinedHandlers.get(f);};
async function surface(t,{definition=textDefinition,width=1280,large=false,home=false,combined=false,review=false,clarity=false}={}){
 const f=await studentTaskFixture({review});t.after(()=>f.db.close());const delivery=await f.send(definition,'selected',[id(371)]);
 if(clarity){await f.db.query('update schools set name=$1 where id=(select school_id from institutional_class_enrollments where id=$2)',['Փորձնական դպրոց <դպրոց>',id(371)]);await f.db.query('update profiles set display_name=$1 where id=$2',['Ուսուցիչ Ա <անուն>',id(20)]);}
 const css=[...(await readFile(new URL('../../web/index.html',import.meta.url),'utf8')).matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(m=>m[0].replace('href="./','href="/')).join('');
 const bc=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});t.after(()=>bc.close());const page=await bc.newPage(),errors=[];const drops=new Set();let hold=null;page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({actor,credential,scope,large,home})=>{
  let session={user:{id:actor}},listeners=[];window.__calls=[];window.__actor=actor;window.__large=large;
  window.__scope={...scope,subjectProgramId:'71000000-0000-4000-8000-000000000201',subjectNameHy:'Առարկա',gradeLabelHy:'Դասարան',className:'Դասարան',schoolName:'Դպրոց',unitTitleHy:'Բաժին',unitSequence:1,releaseNumber:1};window.HaiEduCourseAccess={accessStatus:'available',contexts:[window.__scope]};
  window.__client={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{listeners.push(fn);return{data:{subscription:{unsubscribe(){listeners=listeners.filter(f=>f!==fn);}}}};}},functions:{invoke:async(name,{body})=>{
   window.__calls.push({name,body:body instanceof FormData?JSON.parse(body.get('request')):body});
   if(name==='manage-writing-assignments')return{data:{version:'writing-assignments-v1',assignments:[],hasMore:false,nextOffset:50}};
   if(name==='manage-resource-assignments')return{data:{version:'resource-assignments-v1',assignments:[],hasMore:false,nextOffset:50}};
   const multipart=body instanceof FormData,r=await fetch('/fixture/'+name,{method:'POST',headers:{Authorization:'Bearer '+credential,...(multipart?{}:{'Content-Type':'application/json'})},body:multipart?body:JSON.stringify(body)}),binary=r.headers.get('content-type')?.includes('application/octet-stream')||r.headers.get('content-type')?.includes('application/pdf');const data=binary?await r.blob():await r.json();return r.ok?{data}:{data,error:{message:data.error}};
  }}};
  window.__switch=()=>{session={user:{id:'other-account'}};[...listeners].forEach(f=>f('SIGNED_IN',session));};
 },{actor:id(10),credential:token(10),scope:context(0,false),large,home});
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.pathname==='/student-teacher-tasks.mjs'&&process.env.HAIEDU_TASK_SOURCE)return route.fulfill({contentType:'text/javascript',body:await readFile(process.env.HAIEDU_TASK_SOURCE,'utf8')});if(u.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});if(u.origin!=='https://custom-work.test')return route.abort();
  if(u.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="fixture";'});
  if(u.pathname.startsWith('/fixture/')){const request=new Request('https://fixture.invalid',{method:'POST',headers:req.headers(),body:req.postDataBuffer()}),multipart=req.headers()['content-type']?.includes('multipart');const body=multipart?JSON.parse((await request.clone().formData()).get('request')):req.postDataJSON();const response=await(u.pathname.endsWith('manage-teacher-task-student-files')?f.handleFiles:combined&&u.pathname.endsWith('get-student-work')?combinedHandler(f):f.handleWork)(request);
   if(hold&&hold.action===body.action){const slot=hold;hold=null;await new Promise(r=>slot.release=r);}if(drops.has(body.action)){drops.delete(body.action);return route.fulfill({status:503,contentType:'application/json',body:'{"error":"unknown_transport"}'});}return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});}
  if(u.pathname==='/harness')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<body data-haiedu-student="true"><main style="max-width:65rem;margin:auto;padding:1rem"><a href="/outside">Գլխավոր էջ</a>${home?'<section id="modePanel"></section>':'<div id="root"></div>'}</main><script type="module">${home?'import"/multi-subject-home.js";':'import{mountStudentTeacherTasks}from"/student-teacher-tasks.mjs";window.__view=mountStudentTeacherTasks({root:document.querySelector("#root"),client:window.__client,actorId:window.__actor});'}if(window.__large)document.documentElement.style.fontSize="32px";</script>`});
  try{return route.fulfill({body:await readFile(new URL('../../web'+u.pathname,import.meta.url)),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.woff2')?'font/woff2':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto('https://custom-work.test/harness?view=work');await expect(page.locator(combined?'[data-work-open]':'[data-task-open]')).toBeVisible();return{...f,page,errors,delivery,drop(action){drops.add(action);},hold(action){const slot={action};hold=slot;return slot;}};
}
test('My Work opens a custom task in place, preserves dirty work across access refresh and reloads its saved draft',async t=>{
 const f=await surface(t,{home:true}),p=f.page;await p.locator('[data-task-open]').click();await expect(p).toHaveURL(/view=work.*teacherTask=/);await p.locator('[data-task-text]').fill('My private draft <img src=x onerror=alert(1)>');await p.evaluate(()=>window.dispatchEvent(new CustomEvent('haiedu-course-access',{detail:{accessStatus:'available',contexts:[{...window.__scope,className:'Renamed class'}]}})));await expect(p.locator('[data-task-text]')).toHaveValue(/My private draft/);await p.locator('[data-task-save]').click();await expect(p.locator('[data-task-text]')).toHaveValue(/My private draft/);await p.reload();await expect(p.locator('[data-task-text]')).toHaveValue(/My private draft/);assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,0);assert.equal(await p.locator('[data-task-body] img').count(),0);const invalid=new URL(p.url());invalid.searchParams.set('taskUnit','71000000-0000-4000-8000-000000009999');await p.goto(invalid.href);await expect(p.locator('[data-task-read-retry]')).toBeVisible();await p.locator('[data-task-back]').click();await p.locator('[data-task-open]').click();await expect(p.locator('[data-task-text]')).toHaveValue(/My private draft/);await p.locator('[data-task-text]').fill('Save this private draft before logout.');const logout=await p.evaluate(async()=>{const jobs=[];const allowed=document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true,detail:{waitUntil:p=>jobs.push(p)}}));return{allowed,results:await Promise.all(jobs)};});assert.equal(logout.allowed,true);assert.deepEqual(logout.results,[true]);assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,0);assert.deepEqual(f.errors,[]);
});

test('cancelled history stays folded while later pages expose current work and preserve exact open/deep-link identity',async t=>{
 const f=await surface(t),p=f.page;
 await p.evaluate(async()=>{
  const invoke=window.__client.functions.invoke;
  const data=(await invoke('manage-teacher-task-student-work',{body:{action:'inbox',context:{},payload:{offset:0}}})).data;
  const current=data.assignments[0],cancelled={...current,id:'71000000-0000-4000-8000-000000009998',title:'Historical cancelled task',cancelled:true};
  window.__currentTask=current;
  window.__client.functions.invoke=async(name,request)=>{
   if(name==='manage-teacher-task-student-work'&&request.body.action==='inbox')return{data:{...data,assignments:request.body.payload.offset===0?[cancelled]:[current],hasMore:request.body.payload.offset===0,nextOffset:request.body.payload.offset+50}};
   if(name==='manage-teacher-task-student-work'&&request.body.action==='open'&&request.body.payload.id===cancelled.id){
    const opened=await invoke(name,{body:{...request.body,payload:{id:current.id}}});
    return{data:{...opened.data,assignment:{...opened.data.assignment,id:cancelled.id,cancelled:true}}};
   }
   return invoke(name,request);
  };
 });
 await p.locator('[data-task-refresh]').click();await expect(p.locator('[data-task-history] summary')).toContainText('Չեղարկված աշխատանքներ · 1');
 assert.equal(await p.locator('[data-task-history]').getAttribute('open'),null);
 await expect(p.locator('[data-task-more]')).toBeVisible();await p.locator('[data-task-more]').click();
 await expect(p.locator('[data-task-body]>article [data-task-open]')).toBeVisible();
 assert.equal(await p.locator('[data-task-history]').getAttribute('open'),null);
 await p.locator('[data-task-body]>article [data-task-open]').click();await expect(p.locator('[data-task-text]')).toBeVisible();
 const current=await p.evaluate(()=>window.__currentTask),url=new URL(p.url());
 assert.equal(url.searchParams.get('teacherTask'),current.id);assert.equal(url.searchParams.get('taskUnit'),current.context.unitId);
 await p.locator('[data-task-back]').click();await p.locator('[data-task-history] summary').focus();await p.keyboard.press('Enter');
 await p.locator('[data-task-history] [data-task-open]').click();await expect(p.locator('[data-task-body]')).toContainText('Հանձնարարումը չեղարկված է');
 await expect(p.locator('[data-task-save]')).toHaveCount(0);assert.equal(new URL(p.url()).searchParams.get('teacherTask'),'71000000-0000-4000-8000-000000009998');
 assert.deepEqual(f.errors,[]);
});
test('unknown submit locks controls/navigation/logout and retries the same immutable receipt once',async t=>{
 const f=await surface(t),p=f.page;await p.locator('[data-task-open]').click();await p.locator('[data-task-text]').fill('A submitted answer.');f.drop('save');f.drop('submit');await p.locator('[data-task-submit]').click();await expect(p.locator('[data-task-retry]')).toBeVisible();await expect(p.locator('[data-task-text]')).toBeDisabled();await p.locator('a[href="/outside"]').click();await expect(p).toHaveURL(/harness/);assert.equal(await p.evaluate(()=>document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true}))),false);
 await p.locator('[data-task-retry]').click();await p.waitForFunction(()=>window.__calls.filter(c=>c.body.action==='submit').length===1);await p.locator('[data-task-retry]').click();await expect(p.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');await expect(p.locator('[data-task-text]')).toHaveCount(0);const sends=await p.evaluate(()=>window.__calls.filter(c=>c.body.action==='submit'));assert.equal(sends.length,2);assert.deepEqual(sends[0],sends[1]);assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,1);await p.reload();await expect(p.locator('[data-task-body]')).toContainText('Ստուգման է սպասում');assert.deepEqual(f.errors,[]);
});
test('PDF source and DOCX response use private bytes; a lost upload reply does not submit or duplicate the file',async t=>{
 const f=await surface(t,{definition:{...textDefinition,source:{kind:'pdf',attachmentId:null},response:{kind:'document',allowedFormats:['docx']}}}),p=f.page;await p.locator('[data-task-open]').click();let download=p.waitForEvent('download');await p.locator('[data-task-source]').click();assert.equal((await download).suggestedFilename(),'haiedu-task.pdf');
 await p.locator('[data-task-file]').setInputFiles({name:'answer.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(docxBytes())});f.drop('upload');await p.locator('[data-task-save]').click();await expect(p.locator('[data-task-status]')).toContainText('հաստատումը չի ստացվել');assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,0);
 await p.locator('[data-task-save]').click();await expect(p.locator('[data-task-status]')).toContainText('Սևագիրը պահպանված է');assert.equal((await f.db.query('select count(*)::int n from teacher_task_response_files')).rows[0].n,1);const uploads=await p.evaluate(()=>window.__calls.filter(c=>c.body.action==='upload'));assert.deepEqual(uploads[0],uploads[1]);await p.locator('[data-task-submit]').click();await expect(p.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');download=p.waitForEvent('download');await p.locator('[data-task-document]').click();assert.equal((await download).suggestedFilename(),'haiedu-response.docx');assert.deepEqual(f.errors,[]);
});
test('link sharing is explicit, stale drafts stay copyable and account changes suppress a late submit',async t=>{
 const f=await surface(t,{definition:{...textDefinition,response:{kind:'link'}}}),p=f.page;await p.locator('[data-task-open]').click();await expect(p.locator('[data-task-body]')).toContainText('հասանելի է ուսուցչին');await p.locator('[data-task-url]').fill('https://example.org/first');await p.locator('[data-task-save]').click();await expect(p.locator('[data-task-status]')).toContainText('Սևագիրը պահպանված է');
 await f.request('save',{id:f.delivery.id,expectedRevision:1,content:{kind:'link',url:'https://example.org/newer'}});await p.locator('[data-task-url]').fill('https://example.org/local');await p.locator('[data-task-save]').click();await expect(p.locator('[data-task-reload]')).toBeVisible();await expect(p.locator('[data-task-url]')).toBeEnabled();await expect(p.locator('[data-task-url]')).toHaveAttribute('readonly','');await expect(p.locator('[data-task-url]')).toHaveValue('https://example.org/local');p.once('dialog',d=>d.accept());await p.locator('[data-task-reload]').click();await expect(p.locator('[data-task-url]')).toHaveValue('https://example.org/newer');
 const held=f.hold('submit');await p.locator('[data-task-submit]').click();await p.waitForFunction(()=>window.__calls.some(c=>c.body.action==='submit'));while(!held.release)await new Promise(r=>setTimeout(r,10));await p.evaluate(()=>window.__switch());held.release();await expect(p.locator('#root')).toContainText('Հաշիվը փոխվել է');await expect(p.locator('[data-task-url]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});
for(const width of [390,768,1280])test('learner custom form retains keyboard actions at '+width+'px and200% text',async t=>{
 const f=await surface(t,{width,large:true,definition:{...textDefinition,response:{kind:'document',allowedFormats:['pdf','docx']}}}),p=f.page;await p.locator('[data-task-open]').click();await p.evaluate(()=>document.fonts.ready);await p.locator('[data-task-file]').focus();assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'32px');const metrics=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,clipped:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)}));assert.equal(metrics.overflow,false,JSON.stringify(metrics));assert.deepEqual(metrics.clipped,[]);assert.equal(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(245, 246, 239)');
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/student-custom-task-'+width+'-200.png',fullPage:true});}assert.deepEqual(f.errors,[]);
});
test('My work refresh never closes an open teacher task and its counts wait for the list',async t=>{
 const f=await surface(t,{home:true}),p=f.page;
 const calls=name=>p.evaluate(n=>window.__calls.filter(c=>c.name===n&&c.body.action==='inbox').length,name);
 await expect(p.locator('[data-work-count=todo]')).toHaveText(' · 1');
 const tasksBefore=await calls('manage-teacher-task-student-work'),writingBefore=await calls('manage-writing-assignments');
 await p.locator('[data-task-open]').click();await p.locator('[data-task-text]').waitFor();
 await expect(p.locator('[data-work-count=todo]')).toHaveText('');
 await p.locator('[data-task-text]').fill('Unsaved answer');
 await p.locator('[data-work-refresh]').click();
 await expect.poll(()=>calls('manage-writing-assignments')).toBe(writingBefore+1);
 await expect(p.locator('[data-task-text]')).toHaveValue('Unsaved answer');
 assert.equal(await calls('manage-teacher-task-student-work'),tasksBefore,'The open task is not reloaded or closed');
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,0);
 assert.deepEqual(f.errors,[]);
});

test('My work list opens a teacher task in place and never loses unsaved text when returning',async t=>{
 const f=await surface(t,{home:true,combined:true}),p=f.page;
 const item=p.locator('[data-work-items] .student-work-item[data-work-source=task]');await expect(item).toHaveCount(1);
 await expect(p.locator('[data-work-count=todo]')).toHaveText(' · 1');
 await item.getByRole('button').click();
 await expect(p).toHaveURL(/view=work.*teacherTask=/);await p.locator('[data-task-text]').waitFor();
 assert.equal(await p.locator('.student-work-list').isVisible(),false,'The list steps aside for the open task');
 await p.locator('[data-task-text]').fill('Unsaved list answer');
 let asked=0;p.once('dialog',async d=>{asked++;assert.equal(d.type(),'confirm');await d.dismiss();});
 await p.locator('[data-task-back]').click();
 await expect.poll(()=>asked).toBe(1);
 await expect(p.locator('[data-task-text]')).toHaveValue('Unsaved list answer');
 await p.locator('[data-task-save]').click();await expect(p.locator('[data-task-text]')).toHaveValue('Unsaved list answer');
 await expect.poll(async()=>(await f.db.query('select count(*)::int n from teacher_task_student_work')).rows[0].n).toBe(1);
 await p.locator('[data-task-back]').click();
 await expect(p.locator('.student-work-list')).toBeVisible();
 assert.equal(new URL(p.url()).searchParams.get('teacherTask'),null,'Leaving the task clears its deep link');
 await expect(item.locator('.student-work-chip')).toHaveText('Սևագիր');
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,0,'Nothing was submitted');
 assert.deepEqual(f.errors,[]);
});

test('BF16 confirmed refusal: student custom response remains editable and unsubmitted',async t=>{
 const f=await surface(t),p=f.page;await p.locator('[data-task-open]').click();await p.locator('[data-task-text]').fill('My retained explanation');
 await refuseAction(p,'manage-teacher-task-student-work','submit');await p.locator('[data-task-submit]').click();await expect(p.locator('[data-task-status]')).toHaveText(rateWaitMessage);
 await expect(p.locator('[data-task-text]')).toHaveValue('My retained explanation');await expect(p.locator('[data-task-text]')).toBeEnabled();assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);assert.deepEqual(f.errors,[]);
});

// Native browser with synthetic Auth/HTTP and PGlite-backed actual handlers/SQL.
// Connected local Auth/Edge/Postgres coverage lives in teacher-workspaces acceptance.
test('My work follows one task from private draft through correction, resubmission and final feedback',async t=>{
 const f=await surface(t,{home:true,combined:true,review:true}),p=f.page;
 const read=async response=>{assert.equal(response.status,200,await response.clone().text());return response.json();};
 const teacher=async(action,payload)=>read(await f.handleReview(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+token(20),'Content-Type':'application/json'},body:JSON.stringify({action,context:context(0,true),payload})})));
 const opened=()=>f.request('open',{id:f.delivery.id}).then(read);
 const others=p.locator('#multiSubjectHome > :not(#studentWork)');
 await expect(p.getByTestId('work-earlier')).toBeVisible();
 await p.locator('[data-task-open]').click();
 await expect(p.locator('[data-task-text]')).toBeVisible();
 for(const other of await others.all())await expect(other).toBeHidden();
 await p.locator('[data-task-text]').fill('Temporary text');await p.locator('[data-task-text]').fill('');await expect(p.locator('[data-task-status]')).toHaveText('Պատասխանը դեռ պահպանված չէ։');
 await p.locator('[data-task-text]').fill('First answer.');await p.locator('[data-task-save]').click();
 await expect(p.locator('[data-task-status]')).toContainText('Ուսուցչին դեռ չի ուղարկվել');
 assert.equal((await opened()).work.submissions.length,0);
 await p.locator('[data-task-text]').fill('First submitted answer.');
 await expect(p.locator('[data-task-status]')).toContainText('Չպահպանված փոփոխություններ');
 await p.locator('[data-task-submit]').evaluate(button=>{button.click();button.click();});
 await expect(p.locator('[data-task-status]')).toContainText('«Ներկայացված»');
 await expect(p.locator('[data-task-status]')).toContainText('«Class task»');
 await expect(p.locator('[data-task-status]')).toContainText('Դասարան');
 await expect(p.locator('[data-task-status]')).toBeFocused();
 const first=(await opened()).work.submissions[0];
 assert.equal(await p.evaluate(()=>window.__calls.filter(c=>c.body.action==='submit').length),1);
 await p.locator('[data-task-back]').click();
 await expect(p.locator('[data-work-filter=submitted]')).toHaveAttribute('aria-pressed','true');
 await expect(p.locator('[data-work-status=submitted]')).toHaveCount(1);
 await expect(p.getByTestId('work-earlier')).toBeVisible();
 const correction={decision:'returned',feedback:'Add evidence for your answer.',scores:{},reason:''};
 const draft=await teacher('save',{submissionId:first.id,expectedRevision:0,review:correction});
 await p.locator('[data-task-open]').click();await expect(p.locator('[data-task-feedback]')).toHaveCount(0);
 await teacher('publish',{submissionId:first.id,expectedRevision:draft.draft.revision,review:correction,requestId:crypto.randomUUID()});
 await p.reload();await expect(p.locator('[data-task-feedback]')).toContainText(correction.feedback);
 await expect(p.locator('[data-task-submit]')).toHaveText('Կրկին ներկայացնել ուսուցչին');
 await p.locator('[data-task-back]').click();
 await expect(p.locator('[data-work-filter=returned]')).toHaveAttribute('aria-pressed','true');
 await expect(p.locator('[data-work-status=returned] [data-task-open]')).toHaveText('Շտկել և կրկին ներկայացնել');
 await p.locator('[data-task-open]').click();await p.locator('[data-task-text]').fill('Revised answer with evidence.');
 await p.locator('[data-task-save]').click();assert.equal((await opened()).work.submissions.length,1);
 await p.locator('[data-task-submit]').click();await expect(p.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');
 const second=(await opened()).work.submissions.at(-1);assert.notEqual(first.id,second.id);
 const final={decision:'reviewed',feedback:'Your evidence now supports the answer.',scores:{},reason:''};
 const saved=await teacher('save',{submissionId:second.id,expectedRevision:0,review:final});
 await p.reload();await expect(p.locator('[data-task-feedback]')).toHaveCount(0);
 await teacher('publish',{submissionId:second.id,expectedRevision:saved.draft.revision,review:final,requestId:crypto.randomUUID()});
 await p.reload();await expect(p.locator('[data-task-feedback]')).toContainText(final.feedback);
 await expect(p.locator('[data-task-feedback]')).toContainText('Կրկին ներկայացնելու կարիք չկա');
 await expect(p.locator('[data-task-submit],[data-task-save],[data-task-text]')).toHaveCount(0);
 await p.locator('summary').filter({hasText:'Աշխատանքի պատմությունը'}).click();
 await expect(p.locator('[data-work-focus] [data-task-body]')).toContainText('First submitted answer.');
 await expect(p.locator('[data-work-focus] [data-task-body]')).toContainText(correction.feedback);
 await p.locator('[data-task-back]').click();await expect(p.locator('[data-work-status=reviewed] [data-task-open]')).toHaveText('Դիտել ուսուցչի արձագանքը');
 assert.equal((await opened()).work.submissions.length,2);assert.deepEqual(f.errors,[]);
});

for(const outcome of ['returned','cancelled'])test(`a recovered submission receipt follows a submission already ${outcome} by the teacher`,async t=>{
 const f=await surface(t,{review:true,home:true,combined:true}),p=f.page;
 await p.locator('[data-task-open]').click();await p.locator('[data-task-text]').fill('Answer awaiting receipt.');
 f.drop('submit');await p.locator('[data-task-submit]').click();await expect(p.locator('[data-task-retry]')).toBeVisible();
 const opened=await(await f.request('open',{id:f.delivery.id})).json();
 const review={decision:'returned',feedback:'Please add a reason.',scores:{},reason:''},submissionId=opened.work.submissions[0].id;
 const rpc=async(action,payload)=>{const result=await f.admin.rpc('service_teacher_task_review',{p_actor:id(20),p_auth:id(420),p_action:action,p_context:context(0,true),p_payload:payload});assert.equal(result.error,null);return result.data;};
 if(outcome==='returned'){
  const draft=await rpc('save',{submissionId,expectedRevision:0,review});
  await rpc('publish',{submissionId,expectedRevision:draft.draft.revision,review,requestId:crypto.randomUUID()});
 }else await rpc('cancel',{deliveryId:f.delivery.id,reason:'Assignment withdrawn after submission.',requestId:crypto.randomUUID()});
 await p.locator('[data-task-retry]').click();
 await expect(p.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');
 await expect(p.locator('[data-task-status]')).not.toContainText('«Ներկայացված»');
 if(outcome==='returned'){
  await expect(p.locator('[data-task-status]')).toContainText('«Ուսուցչի արձագանքը»');
  await expect(p.locator('[data-task-feedback]')).toContainText(review.feedback);
  await expect(p.locator('[data-task-submit]')).toHaveText('Կրկին ներկայացնել ուսուցչին');
 }else{
  await expect(p.locator('[data-task-status]')).toContainText('«Չեղարկված աշխատանքներ»');
  await expect(p.locator('[data-task-submit]')).toHaveCount(0);
  await p.locator('[data-task-back]').click();
  await expect(p.locator('[data-work-history]')).toHaveAttribute('open','');
  await expect(p.locator('[data-work-history-items] [data-task-open]')).toBeVisible();
 }
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,1);
 assert.deepEqual(f.errors,[]);
});


test('opened teacher task keeps authorized school class unit and teacher context through saved work',async t=>{
 const f=await surface(t,{clarity:true}),p=f.page;
 await p.locator('[data-task-open]').click();
 const scope=p.getByTestId('student-task-context'),teacher=p.getByTestId('student-task-teacher');
 await expect(scope).toContainText('Փորձնական դպրոց <դպրոց>');
 await expect(scope).toContainText('Դասարան');await expect(scope).toContainText('Առարկա');
 const record=(await(await f.request('open',{id:f.delivery.id})).json());
 await expect(scope).toContainText(record.assignment.unitTitle);
 await expect(teacher).toHaveText('Ուսուցիչ՝ Ուսուցիչ Ա <անուն>');
 assert.equal(await scope.locator('դպրոց').count(),0);assert.equal(await teacher.locator('անուն').count(),0);
 for(const width of [390,768,1280])for(const large of [false,true]){
  await p.setViewportSize({width,height:1100});await p.evaluate(large=>document.documentElement.style.fontSize=large?'32px':'16px',large);
  const metrics=await scope.evaluate(e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,viewport:innerWidth,client:e.clientWidth,scroll:e.scrollWidth,body:document.documentElement.scrollWidth};});
  assert.ok(metrics.left>=0&&metrics.right<=metrics.viewport+1,JSON.stringify({width,large,metrics}));
  assert.ok(metrics.scroll<=metrics.client+1&&metrics.body<=width+1,JSON.stringify({width,large,metrics}));
  if(process.env.HAIEDU_CLARITY_SHOTS&&width===768&&large){await mkdir(process.env.HAIEDU_CLARITY_SHOTS,{recursive:true});await scope.scrollIntoViewIfNeeded();await p.screenshot({path:process.env.HAIEDU_CLARITY_SHOTS+'/task-768-32.jpg',type:'jpeg',quality:65});}
 }
 await p.locator('[data-task-text]').fill('Մասնավոր պատասխանի սևագիր');await p.locator('[data-task-save]').click();
 await expect(p.locator('[data-task-status]')).toContainText('Սևագիրը պահպանված է');
 await expect(scope).toContainText('Փորձնական դպրոց <դպրոց>');await expect(teacher).toHaveText('Ուսուցիչ՝ Ուսուցիչ Ա <անուն>');
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,0);
 assert.deepEqual(f.errors,[]);
});
