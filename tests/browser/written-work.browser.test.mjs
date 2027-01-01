import {refuseAction,rateWaitMessage} from '../fixtures/rate-refusal-browser.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture,id,context} from '../fixtures/written-work-api.mjs';
import {openedWritingTask} from '../../scripts/writing-assignment-delivery-acceptance.mjs';
import {openTeacherClassLegacyWorkflows} from '../../scripts/teacher-class-qa.mjs';
let browser;before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});after(async()=>browser?.close());
const origin='https://written-work.test';
const href='/course.html?enrollment='+id(371)+'&release='+id(501)+'&unit='+id(511)+'&tab=writing';
const materials=JSON.parse(await readFile('docs/content/english-7-unit-01-materials.json','utf8'));
const accepted=materials.materials.find(m=>m.materialKey==='ENG7-U01-W01');
async function pageFixture(t,f,teacher=false,{mobile=false}={}){
 const bc=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1365,height:1000}});t.after(()=>bc.close());const page=await bc.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const selector=context(0,teacher);
 await page.addInitScript(({teacher,actor,selector})=>{
  const listeners=new Set();window.__writingListeners=listeners;window.__writingCalls=[];
  let session=sessionStorage.getItem('writing-signedout')==='1'?null:{user:{id:actor}};
  window.__client={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session?.user},error:null}),signOut:async options=>{window.__writingCalls.push({name:'auth:signout',body:options});sessionStorage.setItem('writing-signedout','1');session=null;for(const fn of [...listeners])fn('SIGNED_OUT',null);return{error:null};},onAuthStateChange:fn=>{listeners.add(fn);return{data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};}},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{role:teacher?'teacher':'student',account_status:'active'}})})})}),functions:{invoke:async(name,{body})=>{
   window.__writingCalls.push({name,body});try{const response=await fetch('/fixture-rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,body})});const data=await response.json();return response.ok?{data}:{data,error:{message:data.error}};}catch{return{data:null,error:{name:'FunctionsFetchError',message:'Synthetic transport failure'}};}
  }}};
  if(teacher)window.__haieduSupabaseClient=window.__client;
 },{teacher,actor:id(teacher?20:10),selector});
 const contextInfo={...context(),subjectProgramId:id(201),subjectNameHy:'Փորձնական առարկա',gradeLabelHy:'7-րդ դասարան',gradeNumber:7,schoolName:'Փորձնական դպրոց',className:'7Ա',academicYearLabel:'2026–2027',unitSequence:1,unitTitleHy:'Փորձնական բաժին',releaseNumber:1};
 let hold=null;const faults=[];
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="public";'});
  if(url.pathname==='/fixture-rpc'){
   const {name,body}=route.request().postDataJSON();let data,status=200;
   const faultIndex=name==='manage-written-work'?faults.findIndex(f=>f.action===body.action):-1;
   const fault=faultIndex<0?null:faults.splice(faultIndex,1)[0];
   if(fault&&!fault.afterCommit)return route.abort('failed');
   if(name==='manage-teacher-feedback'){const response=await f.feedbackRequest(body,20);status=response.status;data=await response.json();if(hold&&body.action===hold.action){const release=hold;hold=null;await new Promise(resolve=>{release.resolve=resolve;});}}
   else if(name==='manage-written-work'){const response=await f.request(body,teacher?20:10);status=response.status;data=await response.json();if(hold&&body.action===hold.action){const release=hold;hold=null;await new Promise(resolve=>{release.resolve=resolve;});}}
   else if(name==='get-student-classes')data={contexts:[contextInfo],navigationVersion:'fixture'};
   else if(name==='get-teacher-workspace'&&body.activity)data={version:'assignment-activity-v1',role:'teacher',supported:true,snapshotAt:new Date().toISOString(),counts:{course:0,custom:0},countsComplete:true,items:[],complete:true};
   else if(name==='get-student-dashboard'){const r=await f.admin.rpc('service_student_learning_dashboard',{p_student_id:id(10),p_auth_session_id:id(401),p_enrollment_id:id(371),p_release_id:id(501),p_unit_id:id(511)});if(r.error)throw Error(r.error.message);data=r.data;}
   else if(name==='get-teacher-dashboard')data={teacher:{id:id(20),displayName:'Փորձնական ուսուցիչ'},institutionalTeacher:true,institutionalOptions:[],totals:{classes:1,students:1,studentsNeedingSupport:0},classes:[{id:id(321),assignmentId:id(351),name:'7Ա',isActive:true,schoolId:id(301),academicYear:'2026–2027',gradeNumber:7,schoolName:'Փորձնական դպրոց',subjectName:'Փորձնական առարկա',studentCount:1,students:[],skills:[],unitOptions:[{assignmentId:id(351),curriculumReleaseId:id(501),unitId:id(511),unitSequence:1,unitTitleHy:'Փորձնական բաժին',releaseNumber:1}],selectedUnit:{curriculumReleaseId:id(501),unitId:id(511),unitSequence:1,unitTitleHy:'Փորձնական բաժին',releaseNumber:1},analyticsAvailable:true}]};
   else if(name==='manage-institutional-teacher-class'&&body?.action==='pupil_choices')data={pupils:[]};
   else if(name==='manage-student-invitation')data={invitations:[],joinCodes:[]};
   // The class Assignments tab also reads its independent Sent summary. This
   // lifecycle fixture has no sends; all writing actions below still use SQL.
   else if(name==='manage-writing-assignments'&&body.action==='list')data={version:'writing-assignments-v1',assignments:[],readOnly:false,hasMore:false,nextOffset:50};
   else if(name==='manage-teacher-task-review'&&body.action==='deliveries')data={version:'teacher-task-review-v1',entries:[],readOnly:false,hasMore:false,nextOffset:50};
   else if(name==='manage-resource-assignments'&&body.action==='list')data={assignments:[],readOnly:false,hasMore:false,nextOffset:50};
   else throw Error('Unexpected fixture API '+name);
   if(name==='get-teacher-dashboard')data.classes[0].unitOptions.push({...data.classes[0].unitOptions[0],unitId:id(512),unitSequence:2,unitTitleHy:'Երկրորդ փորձնական բաժին'});
   if(fault)return route.abort('failed');
   return route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  }
  if(url.origin===origin&&/\.(html|css|js|mjs)$/.test(url.pathname)){
   let source=await readFile(new URL('../../web'+url.pathname,import.meta.url),'utf8');
   // Keep the real learner shell/UX: it owns the authenticated Forest layout.
   // Teacher boot remains the isolated entry fixture used by this lifecycle suite.
   if(teacher&&url.pathname.endsWith('.html'))source=source.replace(/<script\b[\s\S]*?<\/script>/g,'').replace('</body>','<script type="module" src="./teacher.js"></script></body>');
   return route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html':url.pathname.endsWith('.css')?'text/css':'text/javascript',body:source});
  }
  if(url.origin===origin&&/^\/assets\/.+\.(woff2|svg)$/.test(url.pathname))return route.fulfill({contentType:url.pathname.endsWith('.woff2')?'font/woff2':'image/svg+xml',body:await readFile(new URL('../../web'+url.pathname,import.meta.url))});
  return route.abort();
 });
 await page.goto(origin+(teacher?'/teacher.html?view=class&class='+id(321):href));
 if(teacher){await openTeacherClassLegacyWorkflows(page,{timeout:5000});await page.locator('#teacherOpenWrittenWork').click();}
 await page.waitForSelector('.written-work');
 return{page,errors,holdNext(action){const slot={action,resolve:null};hold=slot;return slot;},dropNext(action,{afterCommit=false}={}){faults.push({action,afterCommit});}};
}
test('actual student and teacher workspaces complete draft, submit, return, revision, grading and feedback against SQL',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f,false,{mobile:true});const marker=await pageFixture(t,f,true);const s=learner.page,m=marker.page;
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-text]').fill('My synthetic first draft describes a blue jacket.');
 await s.evaluate(actor=>[...window.__writingListeners].forEach(fn=>fn('TOKEN_REFRESHED',{user:{id:actor}})),id(10));assert.equal(await s.locator('[data-writing-text]').inputValue(),'My synthetic first draft describes a blue jacket.');
 await s.locator('[data-writing-save]').click();await s.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent==='Սևագիրը պահպանված է։');
 await m.locator('[data-writing-refresh]').click();assert.equal(await m.locator('[data-writing-open]').count(),0);
 await s.evaluate(()=>{const form=document.querySelector('[data-writing-form]');form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
 await s.waitForSelector('.written-response');await expect(s.locator('[data-writing-message]')).toHaveText('Աշխատանքը ներկայացված է ուսուցչին։ Ներկայացված տարբերակն ու ուսուցչի հրապարակած արձագանքը կտեսնեք այս նույն աշխատանքում։');assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,1);
 await m.locator('[data-writing-refresh]').click();await expect(m.locator('[data-writing-open]')).toHaveAccessibleName(/^Բացել · .+ · .+/);await m.locator('[data-writing-open]').click();const heldFeedback=marker.holdNext('save_draft');await m.locator('[data-writing-feedback]').fill('Add a reason for your choice.');await m.locator('[data-writing-feedback]').press('Control+s');
 await new Promise((resolve,reject)=>{const end=Date.now()+5000;const check=()=>heldFeedback.resolve?resolve():Date.now()>end?reject(Error('No held feedback save')):setTimeout(check,20);check();});
 m.once('dialog',d=>d.dismiss());await m.locator('#teacherOpenWrittenWork').click();assert.equal(await m.locator('[data-writing-feedback]').inputValue(),'Add a reason for your choice.');
 m.once('dialog',d=>d.dismiss());await m.locator('#teacherUnitFilter').selectOption(id(501)+':'+id(512));
 assert.equal(await m.locator('#teacherUnitFilter').inputValue(),id(501)+':'+id(511));
 assert.equal(await m.locator('[data-writing-feedback]').inputValue(),'Add a reason for your choice.');
 heldFeedback.resolve();await m.locator('[data-writing-return]').click();await m.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent.includes('վերադարձվել'));
 await s.reload();await expect(s.locator('[data-writing-open]')).toHaveText('Շտկել և կրկին ներկայացնել');await s.locator('[data-writing-open]').click();
 await expect(s.locator('[data-writing-submit]')).toHaveText('Կրկին ներկայացնել ուսուցչին');
 await s.locator('[data-writing-latest-feedback]').waitFor();
 // Returned work leads with the comment, then the task, then the place to write.
 assert.equal(await s.locator('[data-writing-next]').count(),0);
 assert.match(await s.locator('[data-writing-state-label]').innerText(),/Վերանայման կարիք ունի/);
 assert.equal(await s.locator('[data-writing-latest-feedback]').evaluate(e=>Boolean(e.compareDocumentPosition(document.querySelector('[data-writing-prompt]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
 assert.match(await s.locator('[data-writing-latest-feedback]').innerText(),/Add a reason for your choice/);
 assert.equal(await s.locator('[data-writing-latest-feedback]').evaluate(e=>Boolean(e.compareDocumentPosition(document.querySelector('[data-writing-form]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
 await expect(s.locator('.written-history')).toHaveCount(1);assert.equal(await s.locator('.written-history').evaluate(e=>e.open),false);
 await s.locator('.written-history summary').click();await expect(s.locator('.written-history')).toContainText('My synthetic first draft describes a blue jacket.');
 await s.locator('[data-writing-text]').fill('My revised description explains that the blue jacket is comfortable and suitable for school.');await s.locator('[data-writing-submit]').click();await s.waitForSelector('.written-response');
 await m.locator('[data-writing-back]').click();await m.locator('[data-writing-open]').click();for(const [key,value] of Object.entries({task:3,organisation:2,vocabulary:2,grammar:2}))await m.locator(`[data-writing-score="${key}"]`).selectOption(String(value));
 await m.locator('[data-writing-feedback]').fill('Your reason is clear. Check sentence endings.');await m.locator('[data-writing-grade]').click();await m.waitForSelector('.written-score');
 await s.reload();await expect(s.locator('[data-writing-open]')).toHaveText('Դիտել ուսուցչի արձագանքը');await s.locator('[data-writing-open]').click();await s.waitForSelector('.written-score');assert.match(await s.locator('[data-writing-next]').innerText(),/Ստուգումն ավարտված է/);assert.equal(await s.locator('[data-writing-latest-feedback] .written-score').innerText(),'Արդյունք՝ 9/12');assert.equal(await s.locator('.written-score').innerText(),'Արդյունք՝ 9/12');assert.equal(await s.locator('[data-writing-text]').count(),0);
 assert.match(await s.locator('.written-feedback').first().innerText(),/Check sentence endings/);
 assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,2);assert.equal((await f.db.query('select count(*) n from written_reviews')).rows[0].n,2);
 assert.ok(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await s.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/writing-student-mobile.png',fullPage:true});await m.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/writing-teacher-desktop.png',fullPage:true});}
 assert.deepEqual(learner.errors,[]);assert.deepEqual(marker.errors,[]);
});
test('late autosave responses cannot restore private work after sign-out; draft HTML remains inert',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f);const s=learner.page;
 await s.locator('[data-writing-open]').click();const held=learner.holdNext('save');await s.locator('[data-writing-text]').fill('<img src=x onerror="window.__writingXss=true">');await s.locator('[data-writing-save]').click();
 await new Promise((resolve,reject)=>{const end=Date.now()+5000;const check=()=>held.resolve?resolve():Date.now()>end?reject(Error('No held save')):setTimeout(check,20);check();});
 await s.evaluate(()=>[...window.__writingListeners].forEach(fn=>fn('SIGNED_OUT',null)));held.resolve();await s.waitForTimeout(80);assert.equal(await s.locator('#courseContent').innerText(),'');assert.equal(await s.evaluate(()=>window.__writingXss),undefined);assert.deepEqual(learner.errors,[]);
});

for(const width of [390,1280])for(const scale of [100,200])test(`an open student task has one heading and starts with the work at ${width}px and ${scale}% text`,async t=>{
 const f=await fixture({primaryTask:{definition:accepted.definition,taskKey:accepted.materialKey}});t.after(()=>f.db.close());
 const learner=await pageFixture(t,f,false,{mobile:width===390}),s=learner.page;
 await expect(s.locator('[data-writing-open]')).toBeVisible();const unit=await s.locator('#courseTitle').innerText();
 await expect(s.locator('.course-tabs').first()).toBeVisible();
 await s.evaluate(scale=>{document.documentElement.style.fontSize=scale+'%';},scale);
 assert.equal(await openedWritingTask(s,accepted.definition.title).count(),0,'the production check must not match the list');
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-form]').waitFor();
 // The production writing-delivery check finds the open task by this same locator.
 await expect(openedWritingTask(s,accepted.definition.title)).toBeVisible();
 // The task is the page heading; the unit's sections, banner and picker step aside.
 const headings=await s.evaluate(()=>[...document.querySelectorAll('main :is(h1,h2,h3)')].filter(e=>e.checkVisibility()).map(e=>e.textContent));
 assert.deepEqual(headings,[accepted.definition.title]);assert.match(await s.locator('#courseSubtitle').innerText(),new RegExp(unit));
 for(const old of ['.course-tabs','.student-course-hero','#courseCollectionLabel'])assert.equal(await s.locator(old).filter({visible:true}).count(),0,old);
 const order=await s.evaluate(()=>['[data-writing-prompt]','[data-writing-text]','[data-writing-submit]','[data-writing-save]','[data-writing-scope]'].map(q=>document.querySelector(q)).every((e,i,all)=>!i||Boolean(all[i-1].compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)));assert.equal(order,true);
 if(scale===100){const top=await s.evaluate(()=>document.querySelector('[data-writing-prompt]').getBoundingClientRect().top+scrollY);assert.ok(top<420,`the task starts ${top}px down`);}
 const box=await s.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,clipped:[...document.querySelectorAll('.written-task button')].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth+1).length}));
 assert.ok(box.scroll<=box.width+1,JSON.stringify(box));assert.equal(box.clipped,0);
 // Leaving saves the draft and reaches My work.
 await s.locator('[data-writing-text]').fill('A draft kept on the way out.');await s.locator('#courseCollectionLink').click();await s.waitForURL(url=>url.searchParams.get('view')==='work');
 assert.equal((await f.db.query('select draft_text from written_work')).rows[0].draft_text,'A draft kept on the way out.');assert.deepEqual(learner.errors,[]);
});

test('a task that cannot open gives the unit page and its sections back',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f,false,{mobile:true}),s=learner.page;
 const unit=await s.locator('#courseTitle').innerText();learner.dropNext('open');await s.locator('[data-writing-open]').click();
 await expect(s.locator('[data-writing-message]')).toHaveClass(/written-error/);await expect(s.locator('#courseTitle')).toHaveText(unit);await expect(s.locator('.course-tabs').first()).toBeVisible();
 await s.locator('[data-writing-back]').click();await expect(s.locator('[data-writing-open]')).toBeVisible();assert.deepEqual(learner.errors,[]);
});

test('lost committed submission reply recovers immutable history without replaying the submission',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f,false,{mobile:true}),s=learner.page;
 const text='Synthetic response whose submission reply will be lost.';
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-text]').fill(text);
 learner.dropNext('submit',{afterCommit:true});
 await s.locator('[data-writing-submit]').click();await s.waitForSelector('.written-response');
 assert.equal(await s.locator('.written-response').innerText(),text);
 assert.match(await s.locator('[data-writing-message]').innerText(),/ներկայացումը հաստատված է/);
 assert.equal(await s.locator('[data-writing-text]').count(),0);
 const calls=await s.evaluate(()=>window.__writingCalls.filter(c=>c.name==='manage-written-work').map(c=>c.body.action));
 assert.equal(calls.filter(a=>a==='submit').length,1);assert.equal(calls.at(-1),'open');
 assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,1);
 const queue=await(await f.request({action:'queue',context:context(0,true),payload:{}},20)).json();assert.equal(queue.queue.length,1);
 assert.ok(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(learner.errors,[]);
});

test('unknown submission outcome preserves text, blocks duplicate sends and navigation, then recovers by read only',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f,false,{mobile:true}),s=learner.page;
 const text='Synthetic response retained while the connection is unavailable.';
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-text]').fill(text);
 learner.dropNext('submit',{afterCommit:true});learner.dropNext('open');
 await s.locator('[data-writing-submit]').click();await s.waitForFunction(()=>document.querySelector('[data-writing-recover]')?.disabled===false&&!document.querySelector('[data-writing-recover]').hidden);
 assert.equal(await s.locator('[data-writing-text]').inputValue(),text);assert.equal(await s.locator('[data-writing-text]').getAttribute('readonly'),'');
 assert.equal(await s.locator('[data-writing-submit]').isVisible(),false);assert.equal(await s.locator('[data-writing-save]').isVisible(),false);assert.equal(await s.locator('[data-writing-back]').count(),0);
 assert.match(await s.locator('[data-writing-message]').innerText(),/Մի փակեք էջը/);
 assert.equal(await s.locator('[data-writing-recover]').evaluate(e=>e===document.activeElement),true);
 await s.addStyleTag({content:'html{font-size:200%!important}'});assert.equal(await s.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'32px');await s.evaluate(()=>scrollTo({top:0,left:0,behavior:'instant'}));
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await s.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/writing-recovery-mobile-200.png',fullPage:true});}
 const overflow=await s.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,scrollX,forest:document.body.hasAttribute('data-haiedu-student'),elements:[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,class:e.className,right:e.getBoundingClientRect().right+scrollX,width:e.getBoundingClientRect().width,client:e.clientWidth,scroll:e.scrollWidth})).filter(e=>(e.right>innerWidth+1||e.scroll>e.client+1)&&e.width>0).slice(-30)}));assert.ok(overflow.forest);assert.ok(overflow.scrollWidth<=overflow.width+1,JSON.stringify(overflow));
 await s.setViewportSize({width:1365,height:1000});await s.locator('[data-student-signout]').click();assert.equal(await s.evaluate(()=>window.__writingCalls.filter(c=>c.name==='auth:signout').length),0);assert.equal(await s.locator('[data-writing-text]').inputValue(),text);await s.setViewportSize({width:390,height:844});
 s.once('dialog',async d=>{assert.equal(d.type(),'beforeunload');await d.dismiss();});await s.reload().catch(()=>{});assert.equal(await s.locator('[data-writing-text]').inputValue(),text);
 // The way back is the page's own link; it stays put while the outcome is unknown.
 await s.locator('#courseCollectionLink').click();assert.equal(new URL(s.url()).searchParams.get('tab'),'writing');
 await s.evaluate(()=>{const url=new URL(location.href);url.searchParams.set('tab','course');history.pushState({},'',url);dispatchEvent(new PopStateEvent('popstate'));});
 await s.waitForFunction(()=>new URL(location.href).searchParams.get('tab')==='writing');
 assert.equal(await s.locator('.amp-nav-link[aria-current="page"]').innerText(),'Իմ աշխատանքները');
 await s.evaluate(()=>{const form=document.querySelector('[data-writing-form]');form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
 const submissions=()=>s.evaluate(()=>window.__writingCalls.filter(c=>c.name==='manage-written-work'&&c.body.action==='submit').length);
 assert.equal(await submissions(),1);
 learner.dropNext('open');await s.locator('[data-writing-recover]').click();await s.waitForFunction(()=>document.querySelector('[data-writing-recover]')?.disabled===false);
 assert.equal(await s.locator('[data-writing-text]').inputValue(),text);
 await s.locator('[data-writing-recover]').click();await s.waitForSelector('.written-response');
 assert.equal(await submissions(),1);assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,1);
 await expect(s.locator('[data-writing-message]')).toBeFocused();
 await s.locator('#courseCollectionLink').click();await s.waitForURL(url=>url.searchParams.get('view')==='work');assert.deepEqual(learner.errors,[]);
});

test('returned work with identical earlier text is not mistaken for a newly submitted revision',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const text='The same synthetic text can exist in an earlier returned version.';
 const first=await(await f.request({action:'submit',context:context(),payload:{taskId:id(1000),expectedRevision:0,text}})).json();
 const returned=await f.request({action:'review',context:context(0,true),payload:{workId:first.work.id,expectedRevision:1,decision:'return',feedback:'Synthetic return before revision.'}},20);assert.equal(returned.status,200);
 const learner=await pageFixture(t,f),s=learner.page;await s.locator('[data-writing-open]').click();learner.dropNext('submit');
 await s.locator('[data-writing-submit]').click();await s.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent.includes('դեռ չի հաստատվել'));
 assert.equal(await s.locator('[data-writing-text]').inputValue(),text);assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,1);
 learner.dropNext('submit',{afterCommit:true});const held=learner.holdNext('submit');await s.locator('[data-writing-submit]').click();
 await new Promise((resolve,reject)=>{const end=Date.now()+5000;const check=()=>held.resolve?resolve():Date.now()>end?reject(Error('No held resubmission')):setTimeout(check,20);check();});
 const work=(await f.db.query('select id,revision from written_work')).rows[0];
 const reviewed=await f.request({action:'review',context:context(0,true),payload:{workId:work.id,expectedRevision:work.revision,decision:'return',feedback:'Synthetic review already received.'}},20);assert.equal(reviewed.status,200);held.resolve();
 await s.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent.includes('ներկայացումը հաստատված է'));
 assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,2);assert.equal(await s.locator('[data-writing-text]').inputValue(),text);
 assert.match(await s.locator('.written-feedback').first().innerText(),/Synthetic review already received/);assert.equal(await s.locator('[data-writing-submit]').isEnabled(),true);assert.deepEqual(learner.errors,[]);
});

test('submission that never reaches SQL offers an explicit retry and creates only one version',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f),s=learner.page;
 const text='Synthetic response with the first request dropped before SQL.';
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-text]').fill(text);learner.dropNext('submit');
 await s.locator('[data-writing-submit]').click();await s.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent.includes('դեռ չի հաստատվել'));
 assert.equal(await s.locator('[data-writing-text]').inputValue(),text);assert.equal(await s.locator('[data-writing-text]').getAttribute('readonly'),null);
 assert.equal(await s.locator('[data-writing-submit]').isEnabled(),true);assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,0);
 await s.locator('[data-writing-submit]').click();await s.waitForSelector('.written-response');
 assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,1);assert.deepEqual(learner.errors,[]);
});

test('concurrent submitted text is not falsely confirmed; local text stays selectable until explicit reload',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f),s=learner.page;
 const text='Synthetic local response that must not be mistaken for the other tab.';
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-text]').fill(text);await s.locator('[data-writing-save]').click();
 await s.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent==='Սևագիրը պահպանված է։');
 const r=await f.request({action:'submit',context:context(),payload:{taskId:id(1000),expectedRevision:1,text:'Different text submitted in another synthetic tab.'}});assert.equal(r.status,200);
 await s.locator('[data-writing-submit]').click();await s.waitForFunction(()=>!document.querySelector('[data-writing-reload]')?.hidden);
 assert.equal(await s.locator('[data-writing-text]').inputValue(),text);assert.equal(await s.locator('[data-writing-text]').getAttribute('readonly'),'');
 assert.equal(await s.locator('[data-writing-submit]').isVisible(),false);assert.match(await s.locator('[data-writing-message]').innerText(),/փոխվել է/);
 s.once('dialog',d=>d.dismiss());await s.locator('[data-writing-reload]').click();assert.equal(await s.locator('[data-writing-text]').inputValue(),text);
 s.once('dialog',d=>d.accept());await s.locator('[data-writing-reload]').click();await s.waitForSelector('.written-response');
 assert.equal(await s.locator('.written-response').innerText(),'Different text submitted in another synthetic tab.');
 assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,1);assert.deepEqual(learner.errors,[]);
});

test('late submission recovery cannot repaint private work after an account change',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f),s=learner.page;
 await s.locator('[data-writing-open]').click();await s.locator('[data-writing-text]').fill('Private synthetic response.');
 learner.dropNext('submit',{afterCommit:true});const held=learner.holdNext('open');
 await s.locator('[data-writing-submit]').click();
 await new Promise((resolve,reject)=>{const end=Date.now()+5000;const check=()=>held.resolve?resolve():Date.now()>end?reject(Error('No held recovery')):setTimeout(check,20);check();});
 await s.evaluate(()=>[...window.__writingListeners].forEach(fn=>fn('SIGNED_OUT',null)));held.resolve();
 await s.waitForTimeout(80);assert.equal(await s.locator('#courseContent').innerText(),'');assert.equal(await s.locator('.written-response').count(),0);assert.deepEqual(learner.errors,[]);
});

test('accepted English writing definition completes separately from automatic evidence in a synthetic governed scope',async t=>{
 const f=await fixture({primaryTask:{definition:accepted.definition,taskKey:accepted.materialKey}});t.after(()=>f.db.close());
 // Exact accepted content, disposable identities and synthetic reviewer only.
 // This is not a production approval, learner session or specialist marking.
 const evidence=async()=>({sessions:(await f.db.query('select * from learning_sessions order by id')).rows,mastery:(await f.db.query('select * from student_skill_mastery_by_release order by curriculum_release_id,student_id,skill_id')).rows});
 const before=await evidence();
 const learner=await pageFixture(t,f,false,{mobile:true}),marker=await pageFixture(t,f,true),s=learner.page,m=marker.page;
 // The page keeps the unit's name while the task loads, so wait for the task before reading its title.
 const unit=await s.locator('#courseTitle').innerText(),opening=learner.holdNext('open');
 await s.locator('[data-writing-open]').click();await expect.poll(()=>Boolean(opening.resolve)).toBe(true);
 assert.equal(await s.locator('#courseTitle').innerText(),unit);opening.resolve();
 await expect(s.locator('#courseTitle')).toHaveText(accepted.definition.title);
 assert.equal(await s.locator('#courseTitle').getAttribute('lang'),accepted.definition.locale);
 assert.equal(await s.locator('[data-writing-assistance]').innerText(),accepted.definition.assistance.policy);
 assert.equal(await s.locator('[data-writing-text]').getAttribute('spellcheck'),'false');
 assert.match(await s.locator('[data-writing-scope]').innerText(),/չի ազդում ավտոմատ ստուգման արդյունքի վրա/);
 assert.match(await s.locator('.written-work').innerText(),/առաջարկվում է 80–100/);
 await s.locator('.written-rubric summary').click();
 for(const criterion of accepted.definition.criteria)assert.ok((await s.locator('.written-rubric').innerText()).includes(criterion.descriptors[3]));
 // Exercise the accepted word-count convention without publishing a model answer.
 const text=Array(79).fill('fixture').concat("don't",'blue-green').join(' ');
 await s.locator('[data-writing-text]').fill(text);assert.equal(await s.locator('[data-writing-count]').innerText(),'81 բառ');
 await s.locator('[data-writing-save]').click();await s.waitForFunction(()=>document.querySelector('[data-writing-message]').textContent==='Սևագիրը պահպանված է։');
 await m.locator('[data-writing-refresh]').click();assert.equal(await m.locator('[data-writing-open]').count(),0);
 await s.reload();await s.locator('[data-writing-open]').click();assert.equal(await s.locator('[data-writing-text]').inputValue(),text);
 await s.locator('[data-writing-submit]').click();await s.waitForSelector('.written-response');assert.equal(await s.locator('.written-score').count(),0);
 assert.match(await s.locator('.written-work').innerText(),/Սպասեք ուսուցչի ստուգմանը/);
 const foreign=await f.request({action:'inspect',context:context(2,true),payload:{workId:(await f.db.query('select id from written_work')).rows[0].id}},21);
 assert.equal(foreign.status,403);
 await m.locator('[data-writing-refresh]').click();await m.locator('[data-writing-open]').click();
 assert.equal(await m.locator('[data-writing-assistance]').innerText(),accepted.definition.assistance.policy);
 for(const criterion of accepted.definition.criteria)await m.locator(`[data-writing-score="${criterion.key}"]`).selectOption('2');
 await m.locator('[data-writing-feedback]').fill('Synthetic workflow check; these marks do not evaluate language quality.');
 await m.locator('[data-writing-grade]').click();await m.waitForSelector('.written-score');
 await s.reload();await s.locator('[data-writing-open]').click();await s.waitForSelector('.written-score');
 assert.equal(await s.locator('.written-score').innerText(),'Արդյունք՝ 8/12');
 assert.doesNotMatch(await s.locator('.written-work').innerText(),/Ստուգումը հանձնված է|Ստուգումը դեռ չի հանձնվել/);
 assert.deepEqual(await evidence(),before);
 const other=await f.request({action:'tasks',context:context(1),payload:{}});assert.ok((await other.json()).tasks.every(task=>task.title!==accepted.definition.title));
 assert.ok(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await s.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/english-writing-mobile.png',fullPage:true});await m.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/english-writing-teacher.png',fullPage:true});}
 assert.deepEqual(learner.errors,[]);assert.deepEqual(marker.errors,[]);
});

test('learner logout waits for actual-SQL draft save before ending the session',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const learner=await pageFixture(t,f),s=learner.page;
 await s.locator('[data-writing-open]').click();const held=learner.holdNext('save');
 const text='Synthetic draft retained when the learner chooses logout.';await s.locator('[data-writing-text]').fill(text);
 await s.locator('[data-student-signout]').click();
 await new Promise((resolve,reject)=>{const end=Date.now()+5000;const check=()=>held.resolve?resolve():Date.now()>end?reject(Error('No held logout draft save')):setTimeout(check,20);check();});
 assert.equal(await s.evaluate(()=>window.__writingCalls.filter(c=>c.name==='auth:signout').length),0);
 held.resolve();await s.waitForURL('**/index.html');
 const rows=(await f.db.query("select draft_text from written_work where draft_text<>''")).rows;assert.equal(rows.length,1);assert.equal(rows[0].draft_text,text);
 assert.equal((await f.db.query('select count(*) n from written_submissions')).rows[0].n,0);assert.deepEqual(learner.errors,[]);
});

test('BF16 confirmed refusal: written submission retains text without a status-recovery read',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const {page:p,errors}=await pageFixture(t,f);await p.locator('[data-writing-open]').click();await p.locator('[data-writing-text]').fill('A retained explanation for my teacher.');
 await refuseAction(p,'manage-written-work','submit');const before=await p.evaluate(()=>window.__writingCalls.filter(c=>c.body?.action==='open').length);
 await p.locator('[data-writing-submit]').click();await expect(p.locator('[data-writing-message]')).toHaveText(rateWaitMessage);await expect(p.locator('[data-writing-text]')).toHaveValue('A retained explanation for my teacher.');await expect(p.locator('[data-writing-text]')).toBeEnabled();
 assert.equal(await p.evaluate(()=>window.__writingCalls.filter(c=>c.body?.action==='open').length),before);assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);assert.deepEqual(errors,[]);
});
