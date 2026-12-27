import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture} from '../fixtures/teacher-performance-browser.mjs';
import {todayFixture} from '../fixtures/teacher-today-browser.mjs';
import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';
import {openTeacherClassLegacyWorkflows} from '../../scripts/teacher-class-qa.mjs';

let browser;
before(async()=>browser=await chromium.launch({headless:true}));
after(async()=>browser?.close());

// Actual teacher HTML, routing, context selectors and child modules. This
// adapter supplies bounded read-only responses for the newly exposed routes;
// send/review mutations retain their separate real-handler/SQL suites.
function installWorkspaceReads(){
 const original=window.__haieduSupabaseClient.functions.invoke;
 const extra=window.__workspaceReads={calls:[],holds:[],resolvers:{},catalog:null,release(key){this.holds=this.holds.filter(value=>value!==key);for(const fn of this.resolvers[key]??[])fn();delete this.resolvers[key];}};
 window.__haieduSupabaseClient.functions.invoke=async(fn,{body})=>{
  const own=fn==='manage-teacher-task-drafts'&&body.action==='list';
  const review=fn==='manage-teacher-task-review'&&body.action==='queue';
  const catalog=fn==='manage-writing-assignments'&&body.action==='catalog'&&Array.isArray(extra.catalog);
  if(!own&&!review&&!catalog)return original(fn,{body});
  const actor=window.__teacherFixture.actor,key=fn+':'+body.context.unitId;
  extra.calls.push({fn,body,actor});
  if(extra.holds.includes(key))await new Promise(resolve=>(extra.resolvers[key]??=[]).push(resolve));
  if(catalog)return{data:{version:'writing-assignments-v1',tasks:extra.catalog,readOnly:false,hasMore:false,nextOffset:50}};
  if(own)return{data:{version:'teacher-task-drafts-v1',drafts:[{id:'draft-'+body.context.unitId,title:'Saved '+actor+' '+body.context.unitId,revision:1}],readOnly:false,hasMore:false,nextOffset:50}};
  return{data:{version:'teacher-task-review-v1',entries:[],readOnly:false,hasMore:false,nextOffset:50}};
 };
}
async function workspace(t,options={}){
 const f=await fixture(browser,t,options);
 await f.page.addInitScript(installWorkspaceReads);await f.page.evaluate(installWorkspaceReads);
 return f;
}
const nav=(page,key)=>openTeacherNavigation(page,key);
const ready=page=>expect(page.locator('[data-review-class]')).toBeEnabled();
const calls=page=>page.evaluate(()=>window.__teacherFixture.calls);

test('canonical assignment uses the chosen exact scope and survives reload without a global work read',async t=>{
 const {page,errors}=await workspace(t);await nav(page,'assign');await ready(page);
 await expect(page.locator('#teacherPageTitle')).toHaveText('Առաջադրանքներ');
 await expect(page.locator('[data-assignment-kind]')).toHaveCount(0);
 assert.equal((await calls(page)).filter(call=>call.fn==='manage-writing-assignments').length,0);
 await page.locator('[data-review-class]').selectOption('0');await expect(page.locator('[data-assignment-kind]')).toHaveCount(3);
 await expect(page.locator('[data-review-kind]')).toBeHidden();
 await expect(page.locator('[data-assignment-continue]')).toBeDisabled();
 await page.locator('[data-review-unit]').selectOption('1');await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
 await page.locator('[data-assignment-kind="course"]').click();await page.locator('[data-assignment-continue]').click();
 await expect(page.locator('[data-wa-body]')).toContainText('հրապարակված գրավոր առաջադրանք դեռ չկա');
 let url=new URL(page.url());assert.equal(url.searchParams.get('view'),'assignments');assert.equal(url.searchParams.get('tab'),'assign');assert.equal(url.searchParams.get('workKind'),'course');assert.equal(url.searchParams.get('unit'),'unit-2');
 let read=(await calls(page)).filter(call=>call.fn==='manage-writing-assignments').at(-1);
 assert.deepEqual(read.body.context,{assignmentId:'assignment-a',curriculumReleaseId:'release-a',unitId:'unit-2'});
 await page.reload();await expect(page.locator('[data-wa-body]')).toBeVisible();await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
 read=(await calls(page)).filter(call=>call.fn==='manage-writing-assignments').at(-1);assert.equal(read.body.context.unitId,'unit-2');
 await page.locator('[data-assignment-kind-back]').click();await expect(page.locator('[data-assignment-kind]')).toHaveCount(3);assert.equal(new URL(page.url()).searchParams.get('workKind'),null);
 await page.locator('[data-review-unit]').selectOption('0');await expect(page.locator('[data-review-context]')).toContainText('Բաժին 1');
 await page.goBack();await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
 assert.deepEqual(errors,[]);
});

test('My tasks keeps its scoped URL and suppresses old unit and account responses',async t=>{
 const {page,errors}=await workspace(t);await nav(page,'tasks');await ready(page);
 await expect(page.locator('#teacherPageTitle')).toHaveText('Առաջադրանքներ');
 await page.evaluate(()=>window.__workspaceReads.holds.push('manage-teacher-task-drafts:unit-1'));
 await page.locator('[data-review-class]').selectOption('0');
 await expect.poll(()=>page.evaluate(()=>window.__workspaceReads.calls.length)).toBe(1);
 await page.locator('[data-review-unit]').selectOption('1');
 await expect(page.locator('[data-drafts-list]')).toContainText('Saved teacher-a unit-2');
 await expect(page.locator('[data-review-kind]')).toBeHidden();
 await page.evaluate(()=>window.__workspaceReads.release('manage-teacher-task-drafts:unit-1'));
 await expect(page.locator('[data-drafts-list]')).not.toContainText('unit-1');
 await page.reload();await expect(page.locator('[data-drafts-list]')).toContainText('Saved teacher-a unit-2');
 assert.equal(new URL(page.url()).searchParams.get('unit'),'unit-2');
 await page.evaluate(()=>window.__workspaceReads.holds.push('manage-teacher-task-drafts:unit-2'));
 await page.locator('[data-drafts-refresh]').click();
 await expect.poll(()=>page.evaluate(()=>window.__workspaceReads.calls.length)).toBe(2);
 await page.evaluate(()=>{const s=window.__teacherFixture;s.actor='teacher-b';s.listeners.slice().forEach(fn=>fn('SIGNED_IN',{user:{id:s.actor,email:'new@example.invalid'}}));});
 await expect(page.locator('#teacherHomeView')).toBeVisible();
 await page.evaluate(()=>window.__workspaceReads.release('manage-teacher-task-drafts:unit-2'));
 await expect(page.locator('#teacherAssignmentsRoot')).toBeEmpty();await expect(page.locator('#teacherEmail')).toHaveValue('new@example.invalid');
 assert.deepEqual(errors,[]);
});

test('sent work reloads the same real directory context and requests only its three bounded read services',async t=>{
 // The directory and identity use the existing real SQL fixture with UUIDs.
 // Only the three empty sent-list responses below are simulated; they do not
 // establish delivery authorization or publication behavior.
 const {page,errors}=await todayFixture(browser,t,{count:0});const reads=[];
 await page.route('**/fixture-rpc',async route=>{
  const {fn,body}=route.request().postDataJSON();
  const versions={'manage-writing-assignments':'writing-assignments-v1','manage-teacher-task-review':'teacher-task-review-v1','manage-resource-assignments':null};
  if(!Object.hasOwn(versions,fn))return route.fallback();
  reads.push({fn,body});
  const data={...(versions[fn]?{version:versions[fn]}:{}),[fn==='manage-teacher-task-review'?'entries':'assignments']:[],readOnly:false,hasMore:false,nextOffset:50};
  return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
 });
 // The teacher's only class opens by itself; picking it here as well would load the lists twice.
 await nav(page,'sent');await ready(page);
 for(const kind of ['course','custom','material'])await expect(page.getByTestId('sent-'+kind+'-loaded')).toHaveText('Բեռնված ուղարկումներ՝ 0');
 await expect(page.locator('[data-review-kind]')).toBeHidden();
 await expect(page.locator('[data-review-class]')).toHaveValue('0');
 assert.equal(reads.length,3);const expected=reads[0].body.context;
 for(const read of reads){assert.deepEqual(read.body.context,expected);assert.equal(read.body.payload.offset,0);}
 const url=new URL(page.url());assert.equal(url.searchParams.get('view'),'assignments');assert.equal(url.searchParams.get('tab'),'sent');assert.equal(url.searchParams.get('unit'),expected.unitId);
 await page.reload();for(const kind of ['course','custom','material'])await expect(page.getByTestId('sent-'+kind+'-loaded')).toBeVisible();
 assert.equal(reads.length,6);for(const read of reads.slice(3))assert.deepEqual(read.body.context,expected);
 await nav(page,'home');await page.goBack();await expect(page.getByTestId('teacher-sent-overview')).toBeVisible();
 assert.equal(new URL(page.url()).searchParams.get('unit'),expected.unitId);assert.deepEqual(errors,[]);
});

test('personal teachers never receive school work controls or task reads from the new routes',async t=>{
 const {page,errors}=await workspace(t,{institutionalTeacher:false});
 for(const view of ['assign','tasks','sent']){
  await nav(page,view);await ready(page);await page.locator('[data-review-class]').selectOption('0');
  await expect(page.locator('[data-review-message]')).toContainText('հասանելի չէ');
  await expect(page.locator('[data-review-writing]')).toBeEmpty();
  await expect(page.locator('[data-assignment-kind],[data-drafts-new],[data-sent-state]')).toHaveCount(0);
 }
 assert.equal((await calls(page)).filter(call=>/^manage-(writing-assignments|teacher-task|resource-assignments)/.test(call.fn)).length,0);
 assert.deepEqual(await page.evaluate(()=>window.__workspaceReads.calls),[]);assert.deepEqual(errors,[]);
});

test('the existing class writing entry preserves its selected unit and reuses only the current class read',async t=>{
 const {page,errors}=await workspace(t);await nav(page,'classes');await page.locator('#classList .teacher-class-button').first().click();
 await expect(page.locator('#teacherUnitFilter')).toBeVisible();await page.locator('#teacherUnitFilter').selectOption('release-a:unit-2');
 await expect(page.locator('#teacherUnitFilter')).toHaveValue('release-a:unit-2');
 await expect.poll(async()=>new URL(await page.locator('#teacherAssignWritingLink').getAttribute('href'),page.url()).searchParams.get('unit')).toBe('unit-2');
 const before=(await calls(page)).filter(call=>call.fn==='get-teacher-dashboard'&&call.body.readMode==='class').length;
 await openTeacherClassLegacyWorkflows(page,{timeout:5000});
 await page.locator('#teacherAssignWritingLink').click();await expect(page.locator('[data-wa-body]')).toBeVisible();
 await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
 const url=new URL(page.url());assert.equal(url.searchParams.get('class'),'a');assert.equal(url.searchParams.get('assignment'),'assignment-a');assert.equal(url.searchParams.get('unit'),'unit-2');
 const after=(await calls(page)).filter(call=>call.fn==='get-teacher-dashboard'&&call.body.readMode==='class').length;
 assert.equal(after,before,'handoff reuses the exact current actor/class/unit data');
 assert.deepEqual(errors,[]);
});

test('course and own-task review state URLs translate without leaking a selected submission',async t=>{
 const {page,errors}=await workspace(t);
 await page.goto('https://teacher.test/teacher.html?view=review&class=a&assignment=assignment-a&release=release-a&unit=unit-2&state=changes_requested');
 await expect(page.locator('[data-writing-state="changes_requested"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-review-custom]').click();await expect(page.locator('[data-tr-filter="returned"]')).toHaveAttribute('aria-pressed','true');
 let url=new URL(page.url());assert.equal(url.searchParams.get('taskKind'),'custom');assert.equal(url.searchParams.get('state'),'changes_requested');
 await page.locator('[data-tr-filter="reviewed"]').click();await expect(page.locator('[data-tr-filter="reviewed"]')).toHaveAttribute('aria-pressed','true');
 await page.reload();await expect(page.locator('[data-tr-filter="reviewed"]')).toHaveAttribute('aria-pressed','true');
 await page.evaluate(()=>{const url=new URL(location.href);url.searchParams.set('taskSubmission','old-submission');history.replaceState({},'',url);});
 await page.locator('[data-review-course]').click();await expect(page.locator('[data-writing-state="reviewed"]')).toHaveAttribute('aria-pressed','true');
 url=new URL(page.url());assert.equal(url.searchParams.get('taskSubmission'),null);assert.equal(url.searchParams.get('taskKind'),null);
 assert.equal(url.searchParams.get('unit'),'unit-2');assert.deepEqual(errors,[]);
});

test('assignment choice is keyboard reachable and fits normal and enlarged phone text',async t=>{
 const {page,errors}=await workspace(t);await nav(page,'assign');await ready(page);await page.locator('[data-review-class]').selectOption('0');
 await expect(page.locator('[data-assignment-kind]')).toHaveCount(3);await page.emulateMedia({reducedMotion:'reduce'});
 for(const width of [390,1280])for(const scale of [100,200]){
  await page.setViewportSize({width,height:960});await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);await page.evaluate(()=>document.fonts.ready);
  const metrics=await page.locator('#teacherAssignmentsRoot').evaluate(root=>({document:document.documentElement.scrollWidth-innerWidth,right:root.getBoundingClientRect().right,over:root.scrollWidth-root.clientWidth,targets:[...root.querySelectorAll('[data-assignment-kind],[data-assignment-continue],.teacher-review-picker a')].filter(el=>el.checkVisibility()).map(el=>({label:el.textContent,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}))}));
  assert.ok(metrics.document<=1&&metrics.right<=width+1&&metrics.over<=1,`${width}/${scale}: ${JSON.stringify(metrics)}`);
  for(const target of metrics.targets)assert.ok(target.width>=44&&target.height>=44,`${width}/${scale}: ${JSON.stringify(target)}`);
  const splitWords=await page.locator('#teacherAssignmentsRoot,#teacherPageTitle').evaluateAll(roots=>{
   const split=[];for(const root of roots){const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
    while(node=walk.nextNode()){if(!node.parentElement.checkVisibility()||node.parentElement.closest('select,textarea,script,style'))continue;
     for(const match of node.textContent.matchAll(/\p{Script=Armenian}+/gu)){const range=document.createRange();range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);if(new Set([...range.getClientRects()].filter(r=>r.width).map(r=>Math.round(r.top))).size>1)split.push(match[0]);}
    }
   }return split;
  });
  assert.deepEqual(splitWords,[],`${width}/${scale}: Armenian words retain a whole line`);
  if(width===390&&scale===200&&process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-assignments-390-200.png',fullPage:true});}
 }
 await page.locator('[data-assignment-kind="course"]').focus();await page.keyboard.press('Space');
 await expect(page.locator('[data-assignment-kind="course"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-assignment-continue]').focus();await page.keyboard.press('Enter');await expect(page.locator('[data-wa-body]')).toBeVisible();
 await page.locator('[data-assignment-kind-back]').click();await expect(page.locator('[data-assignment-kind="course"]')).toBeFocused();assert.deepEqual(errors,[]);
});

test('positive catalogue and saved draft cards fit the actual teacher shell, including the retained writing route',async t=>{
 const {page,errors}=await workspace(t);
 for(const view of ['assign-writing','assign','tasks']){
  await page.goto('https://teacher.test/teacher.html?view='+view);await ready(page);
  await page.evaluate(()=>window.__workspaceReads.catalog=[{id:'synthetic-course-task',definition:{title:'Փորձնական առաջադրանք',locale:'hy',minWords:80,maxWords:100}}]);
  await page.locator('[data-review-class]').selectOption('0');
  if(view==='assign'){await page.locator('[data-assignment-kind="course"]').click();await page.locator('[data-assignment-continue]').click();}
  await expect(page.locator(view==='tasks'?'[data-drafts-open]':'[data-wa-task]')).toBeVisible();
  await expect(page.locator('[data-review-kind]')).toBeHidden();
  await page.setViewportSize({width:390,height:960});await page.emulateMedia({reducedMotion:'reduce'});
  for(const scale of [100,200]){
   await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);await page.evaluate(()=>document.fonts.ready);
   const metrics=await page.locator('.wa-tasks').evaluate(grid=>({document:document.documentElement.scrollWidth-innerWidth,grid: grid.getBoundingClientRect().right,articles:[...grid.querySelectorAll('article')].map(article=>({right:article.getBoundingClientRect().right,over:article.scrollWidth-article.clientWidth}))}));
   assert.ok(metrics.document<=1&&metrics.articles.every(article=>article.right<=metrics.grid+1&&article.right<=391&&article.over<=1),`${view}/${scale}: ${JSON.stringify(metrics)}`);
  }
 }
 assert.deepEqual(errors,[]);
});

test('Assignments defaults to private drafts, keeps legacy links and scopes, and protects an unfinished draft on tab changes',async t=>{
 const {page,errors}=await workspace(t);
 await page.goto('https://teacher.test/teacher.html?view=assignments');await ready(page);
 await expect(page.getByTestId('teacher-assignments-drafts')).toHaveAttribute('aria-current','page');
 await expect(page.getByTestId('teacher-nav-assignments')).toHaveAttribute('aria-current','page');
 assert.deepEqual(await page.evaluate(()=>window.__workspaceReads.calls),[]);
 for(const [legacy,tab] of [['tasks','drafts'],['assign','assign'],['sent','sent']]){
  await page.goto('https://teacher.test/teacher.html?view='+legacy+'&class=a&assignment=assignment-a&release=release-a&unit=unit-2&source=archive');
  await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
  const url=new URL(page.url());assert.equal(url.searchParams.get('view'),'assignments');assert.equal(url.searchParams.get('tab'),tab);assert.equal(url.searchParams.get('source'),'archive');
  await expect(page.getByTestId('teacher-nav-assignments')).toHaveAttribute('aria-current','page');
 }
 await page.goto('https://teacher.test/teacher.html?view=assignments&tab=drafts&class=a&assignment=assignment-a&release=release-a&unit=unit-2');
 await expect(page.locator('[data-drafts-new]')).toBeVisible();
 await page.locator('[data-drafts-new]').click();await page.locator('[data-field=title]').fill('Keep this unfinished title');
 const before=page.url();page.once('dialog',dialog=>dialog.dismiss());await page.getByTestId('teacher-assignments-sent').click();
 assert.equal(page.url(),before);await expect(page.locator('[data-field=title]')).toHaveValue('Keep this unfinished title');
 await expect(page.getByTestId('teacher-assignments-drafts')).toHaveAttribute('aria-current','page');
 const dialogs=[];page.on('dialog',dialog=>{dialogs.push(dialog.message());return dialog.accept();});
 await page.getByTestId('teacher-assignments-drafts').click();assert.equal(dialogs.length,0,'current tab is a no-op even with unsaved work');
 await page.getByTestId('teacher-assignments-assign').click();
 await expect(page.locator('[data-assignment-kind]')).toHaveCount(3);
 assert.equal(dialogs.length,1,'one navigation owns the dirty-work confirmation');
 for(const key of ['class','assignment','release','unit'])assert.equal(new URL(page.url()).searchParams.get(key),new URL(before).searchParams.get(key));
 await page.goBack();await expect(page.locator('[data-drafts-new]')).toBeVisible();
 await expect(page.getByTestId('teacher-assignments-drafts')).toHaveAttribute('aria-current','page');assert.deepEqual(errors,[]);
});
