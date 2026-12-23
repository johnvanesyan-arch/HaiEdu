import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture} from '../fixtures/teacher-performance-browser.mjs';
import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';
let browser;before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
// Scoped review and the all-class course queue share the same page. The SQL
// fixture below retains the actual publication/unsaved-edit boundary.
const nav=(p,v)=>v==='review'?p.goto(new URL('/teacher.html?view=review',p.url()).href):v==='assign-writing'?p.goto(new URL('/teacher.html?view=assign-writing',p.url()).href):openTeacherNavigation(p,v);
const ready=p=>expect(p.locator('[data-review-class]')).toBeEnabled();
const choose=async(p,n='0')=>{await p.locator('[data-review-class]').selectOption(n);await expect(p.locator('[data-writing-state="submitted"]')).toBeVisible();};

test('the retained scoped writing-review route offers class/unit and four state filters without eager queue fanout',async t=>{
 const {page,errors}=await fixture(browser,t);await nav(page,'review');await ready(page);
 await expect(page.getByTestId('teacher-nav-review').filter({visible:true})).toHaveAttribute('aria-current','page');
 assert.equal(await page.locator('a[href="./teacher-workspace-preview.html"]').count(),0);
 assert.equal((await page.evaluate(()=>window.__teacherFixture.calls)).filter(r=>r.fn==='manage-written-work').length,0);
 await choose(page);await page.locator('[data-writing-state="reviewed"]').click();await expect(page.locator('[data-writing-state="reviewed"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-writing-state="changes_requested"]').click();await expect(page.locator('[data-writing-state="changes_requested"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-writing-state="all"]').click();await expect(page.locator('[data-writing-state="all"]')).toHaveAttribute('aria-pressed','true');
 assert.deepEqual(await page.evaluate(()=>window.__teacherFixture.queueStates),['submitted','reviewed','changes_requested','all']);
 await page.locator('[data-review-unit]').selectOption('1');await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');await expect(page.locator('[data-writing-state="all"]')).toHaveAttribute('aria-pressed','true');
 assert.equal(new URL(page.url()).searchParams.get('unit'),'unit-2');assert.equal(new URL(page.url()).searchParams.get('state'),'all');assert.deepEqual(errors,[]);
});
test('a direct reviewed-work link retains its exact release/unit and state on clean entry and browser back',async t=>{
 const {page,errors}=await fixture(browser,t,{startUrl:'https://teacher.test/teacher?view=review&class=a&assignment=assignment-a&release=release-a&unit=unit-2&state=reviewed'});
 await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');await expect(page.locator('[data-writing-state="reviewed"]')).toHaveAttribute('aria-pressed','true');
 const reads=await page.evaluate(()=>window.__teacherFixture.calls.filter(r=>r.fn==='get-teacher-dashboard'));assert.equal(reads.filter(r=>r.body.readMode==='class').length,1);assert.equal(reads.at(-1).body.selection.unitId,'unit-2');
 await nav(page,'home');await page.goBack();await expect(page.locator('[data-writing-state="reviewed"]')).toHaveAttribute('aria-pressed','true');assert.deepEqual(errors,[]);
});
test('late class and writing replies cannot repaint a new class, a new page or an account',async t=>{
 const {page,errors}=await fixture(browser,t);await nav(page,'review');await ready(page);await page.evaluate(()=>window.__teacherFixture.holds.push('class:a'));
 await page.locator('[data-review-class]').selectOption('0');await page.locator('[data-review-class]').selectOption('1');await expect(page.locator('[data-review-context]')).toContainText('Բ Դասարան');
 await page.evaluate(()=>window.__teacherFixture.release('class:a'));await expect(page.locator('[data-review-context]')).toContainText('Բ Դասարան');
 await page.evaluate(()=>window.__teacherFixture.holds.push('manage-written-work'));await page.locator('[data-writing-state="reviewed"]').click();await nav(page,'classes');await page.evaluate(()=>window.__teacherFixture.release('manage-written-work'));await expect(page.locator('#teacherReviewRoot')).toBeEmpty();
 await nav(page,'review');await ready(page);await choose(page);await page.evaluate(()=>{const s=window.__teacherFixture;s.actor='teacher-b';s.listeners.forEach(fn=>fn('SIGNED_IN',{user:{id:s.actor,email:'new@example.invalid'}}));});
 await expect(page.locator('#teacherEmail')).toHaveValue('new@example.invalid');await expect(page.locator('#teacherReviewRoot')).toBeEmpty();await expect(page.locator('#teacherHomeView')).toBeVisible();assert.deepEqual(errors,[]);
});
test('failed exact-unit read clears old work and retry retains requested unit; archive discovery stays separate',async t=>{
 const {page,errors}=await fixture(browser,t,{archives:30});await nav(page,'review');await ready(page);await choose(page);
 await page.evaluate(()=>window.__teacherFixture.fail.push('class:a'));await page.locator('[data-review-unit]').selectOption('1');await expect(page.locator('[data-review-retry]')).toBeVisible();await expect(page.locator('[data-review-writing]')).toBeEmpty();
 await page.evaluate(()=>window.__teacherFixture.fail=[]);await page.locator('[data-review-retry]').click();await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
 await page.locator('[data-review-source]').selectOption('archive');await ready(page);await expect(page.locator('[data-review-writing]')).toBeEmpty();await page.locator('[data-review-more]').click();await expect(page.locator('[data-review-class] option')).toHaveCount(31);assert.deepEqual(errors,[]);
});
test('review controls and status filters remain usable at 360px and 200 percent text',async t=>{
 const {page,errors}=await fixture(browser,t);await nav(page,'review');await ready(page);await choose(page);
 await page.setViewportSize({width:360,height:960});await page.addStyleTag({content:'html{font-size:200%}'});
 const padding=await page.locator('.teacher-review-picker').evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart));assert.ok(padding>=16);
 const colors=await page.locator('.written-state-filters').evaluate(e=>[...e.querySelectorAll('button')].map(b=>({selected:b.getAttribute('aria-pressed')==='true',bg:getComputedStyle(b).backgroundColor})));assert.notEqual(colors.find(b=>b.selected).bg,colors.find(b=>!b.selected).bg);
 const box=await page.locator('#teacherReviewRoot').evaluate(e=>({right:e.getBoundingClientRect().right,scroll:e.scrollWidth,width:e.clientWidth}));assert.ok(box.right<=361&&box.scroll<=box.width+1,JSON.stringify(box));
 await page.locator('[data-writing-state="reviewed"]').focus();assert.equal(await page.locator('[data-writing-state="reviewed"]').evaluate(e=>e===document.activeElement),true);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-writing-review-360.png',fullPage:true});await page.setViewportSize({width:1280,height:960});await page.addStyleTag({content:'html{font-size:100%}'});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-writing-review-1280.png',fullPage:true});}
 assert.deepEqual(errors,[]);
});

test('dedicated review uses actual submission/feedback SQL and protects unsaved text on selection and page changes',async t=>{
 const {todayFixture,id}=await import('../fixtures/teacher-today-browser.mjs');
 const {page:p,db,errors}=await todayFixture(browser,t,{count:1});await nav(p,'review');await ready(p);await choose(p);await p.locator('[data-writing-open]').click();await expect(p.locator('[data-writing-feedback]')).toBeVisible();
 await p.evaluate(()=>window.__today.holds.push('manage-teacher-feedback:save_draft'));await p.locator('[data-writing-feedback]').fill('A private unfinished review');
 p.once('dialog',d=>d.dismiss());await p.locator('[data-review-source]').selectOption('archive');await expect(p.locator('[data-review-source]')).toHaveValue('active');await expect(p.locator('[data-writing-feedback]')).toHaveValue('A private unfinished review');
 p.once('dialog',d=>d.dismiss());await nav(p,'classes');await expect(p.locator('[data-writing-feedback]')).toHaveValue('A private unfinished review');
 await p.evaluate(()=>window.__today.release());await p.locator('[data-feedback-save]').click();await expect(p.locator('[data-feedback-status]')).toContainText('Սևագիրը պահպանված է');
 for(const select of await p.locator('[data-writing-score]').all())await select.selectOption('2');
 await p.locator('[data-writing-grade]').click();await expect(p.locator('.written-score')).toBeVisible();
 assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,1);
 // Receipt is checked against the same real service fixture by the existing
 // feedback suite; this case exercises publication from the new entry point.
 assert.equal((await db.query("select state from written_work where task_version_id=$1",[id(6000)])).rows[0].state,'reviewed');
 await p.locator('[data-writing-back]').click();await p.locator('[data-writing-state="reviewed"]').click();await expect(p.locator('[data-writing-open]')).toHaveCount(1);assert.deepEqual(errors,[]);
});

test('a pending real feedback publication blocks Library and external navigation until its receipt is confirmed',async t=>{
 const {todayFixture}=await import('../fixtures/teacher-today-browser.mjs');
 const {page:p,db,errors}=await todayFixture(browser,t,{count:1});
 await nav(p,'review');await ready(p);await choose(p);await p.locator('[data-writing-open]').click();await expect(p.locator('[data-writing-feedback]')).toBeVisible();
 // Only the destination catalogue is empty synthetic data. Publication still
 // uses the real feedback handler and SQL; Library uses its actual controller.
 await p.evaluate(()=>{
  const client=window.__haieduSupabaseClient,original=client.functions.invoke.bind(client.functions);
  client.functions.invoke=(fn,options)=>fn==='manage-supplementary-resources'&&options.body.action==='contexts'
   ?Promise.resolve({data:{role:'teacher',contexts:[]}}):original(fn,options);
 });
 await p.locator('[data-writing-feedback]').fill('Retain this feedback until the saved receipt is confirmed.');
 for(const select of await p.locator('[data-writing-score]').all())await select.selectOption('2');
 await p.evaluate(()=>window.__today.holds.push('manage-teacher-feedback:publish'));await p.locator('[data-writing-grade]').click();
 await expect.poll(()=>p.evaluate(()=>window.__today.calls.filter(call=>call.fn==='manage-teacher-feedback'&&call.body.action==='publish').length)).toBe(1);
 const pendingUrl=p.url(),dialogs=[];
 p.on('dialog',async dialog=>{dialogs.push(dialog.type());await dialog.accept();});
 await openTeacherNavigation(p,'library');
 assert.equal(p.url(),pendingUrl,'pending publication must block embedded Library navigation');
 await expect(p.locator('[data-writing-feedback]')).toHaveValue('Retain this feedback until the saved receipt is confirmed.');
 await expect(p.locator('[data-writing-message]')).toContainText('Նախ ստուգեք գնահատականի ուղարկման կարգավիճակը');
 assert.deepEqual(dialogs,[],'a held publication cannot be bypassed by accepting a generic unload prompt');
 const privacy=p.getByTestId('teacher-nav-privacy');
 if(!await privacy.isVisible())await p.getByTestId('teacher-nav-more').click();
 await privacy.click();
 assert.equal(p.url(),pendingUrl,'pending publication must also block ordinary external-page navigation before unload');
 assert.deepEqual(dialogs,[]);
 await p.evaluate(()=>window.__today.release());await expect(p.locator('.written-score')).toBeVisible();
 assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,1);
 await openTeacherNavigation(p,'library');await expect(p).toHaveURL(/view=library/);
 await expect(p.locator('#teacherLibraryRoot')).toContainText('Հասանելի դասընթաց չկա');
 assert.deepEqual(errors,[]);
});

test('writing assignment has a distinct teacher route and guarded class/unit picker',async t=>{
 const {page,errors}=await fixture(browser,t);await nav(page,'assign-writing');await ready(page);await expect(page.locator('#teacherPageTitle')).toHaveText('Հանձնարարել գրավոր աշխատանք');await expect(page.locator('[data-review-source]')).toBeHidden();assert.equal((await page.evaluate(()=>window.__teacherFixture.calls)).filter(c=>c.fn==='manage-writing-assignments').length,0);await page.locator('[data-review-class]').selectOption('0');await expect(page.locator('[data-wa-body]')).toContainText('հրապարակված գրավոր առաջադրանք դեռ չկա');assert.equal(new URL(page.url()).searchParams.get('view'),'assign-writing');await openTeacherNavigation(page,'review');await expect(page.locator('#teacherAssignWritingRoot')).toBeEmpty();await expect(page.locator('#teacherPageTitle')).toHaveText('Ստուգում');assert.equal(new URL(page.url()).searchParams.get('queue'),'course');assert.deepEqual(errors,[]);
});

test('the shared review picker moves from the global course queue to an exact unit without retaining its old work URL',async t=>{
 const {page,errors}=await fixture(browser,t);await openTeacherNavigation(page,'review');await ready(page);
 await expect(page.locator('[data-today-summary]')).toContainText('0 դասընթացի գրավոր');
 await expect(page.locator('[data-review-class]')).toHaveValue('');
 await expect(page.locator('[data-review-kind]')).toBeHidden();
 await page.getByTestId('teacher-review-filter').locator('summary').click();await choose(page);await expect(page.locator('[data-review-unit] option[value="all"]')).toHaveCount(1);
 await page.evaluate(()=>{const url=new URL(location.href);url.searchParams.set('todayWork','old-work');url.searchParams.set('queueAssignment','assignment-a');url.searchParams.set('taskSubmission','old-submission');history.replaceState({},'',url);});
 await page.locator('[data-review-unit]').selectOption('1');await expect(page.locator('[data-review-context]')).toContainText('Բաժին 2');
 let url=new URL(page.url());assert.equal(url.searchParams.get('unit'),'unit-2');
 for(const key of ['queue','queueAssignment','todayWork','taskSubmission'])assert.equal(url.searchParams.get(key),null,key+' cleared on exact unit selection');
 await page.locator('[data-review-unit]').selectOption('all');await expect(page.locator('[data-today-summary]')).toBeVisible();
 url=new URL(page.url());assert.equal(url.searchParams.get('queue'),'course');assert.equal(url.searchParams.get('queueAssignment'),'assignment-a');assert.equal(url.searchParams.get('unit'),null);
 await page.locator('[data-review-class]').selectOption('');await expect(page.locator('[data-review-unit]')).toBeDisabled();
 url=new URL(page.url());assert.equal(url.searchParams.get('class'),null);assert.equal(url.searchParams.get('queueAssignment'),null);
 await page.locator('[data-review-source]').selectOption('archive');await ready(page);await expect(page.locator('[data-review-writing]')).toBeEmpty();
 await page.locator('[data-review-class]').selectOption('0');await expect(page.locator('[data-writing-state="submitted"]')).toBeVisible();
 await expect(page.locator('[data-review-unit] option[value="all"]')).toHaveCount(0);assert.deepEqual(errors,[]);
});
