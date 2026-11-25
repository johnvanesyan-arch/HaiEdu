import {refuseAction,rateWaitMessage} from '../fixtures/rate-refusal-browser.mjs';
import test,{before,after} from 'node:test';import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';import {todayFixture,id} from '../fixtures/teacher-today-browser.mjs';import{context}from'../fixtures/written-work-api.mjs';
let browser;before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
const fillScores=async p=>{for(const field of await p.locator('[data-writing-score]').all())await field.selectOption('2');};
const openFirst=async p=>{if(new URL(p.url()).searchParams.get('view')!=='review')await p.getByTestId('teacher-home-course-queue').click();await p.locator('[data-today-continue] button').click();await p.locator('[data-writing-feedback]').waitFor();};
const saved=p=>expect(p.locator('[data-feedback-status]')).toContainText('Սևագիրը պահպանված է');
test('private autosave restores, personal snippets insert into the draft, and explicit publication reaches the learner once',async t=>{
 const {page:p,db,studentRequest,errors}=await todayFixture(browser,t);await openFirst(p);
 await p.locator('[data-writing-feedback]').fill('Private teacher draft');await p.locator('[data-writing-feedback]').press('Control+s');await saved(p);
 const privateCopy=await(await studentRequest({action:'open',context:context(),payload:{taskId:id(6000)}})).json();assert.equal(JSON.stringify(privateCopy).includes('Private teacher draft'),false);
 await p.reload();await expect(p.locator('[data-writing-feedback]')).toHaveValue('Private teacher draft');
 await p.evaluate(()=>{window.__today.holds.push('manage-teacher-feedback:save_draft');window.__today.lose.push('manage-teacher-feedback:save_draft');});await p.locator('[data-writing-feedback]').fill('Private teacher draft with a retry');await p.waitForFunction(()=>window.__today.resolvers.length===1);await p.evaluate(()=>window.__today.release());await expect(p.locator('[data-feedback-status]')).toContainText('չպահպանվեցին');await p.locator('[data-writing-feedback]').press('Control+s');await saved(p);
 await p.locator('.feedback-snippets>summary').click();await p.locator('[data-snippet-title]').fill('Explain the reason');await p.locator('[data-snippet-body]').fill('Explain the reason for your choice.');await p.locator('[data-snippet-form] button[type=submit]').click();await expect(p.locator('[data-snippet-status]')).toContainText('պահպանված');
 await p.locator('[data-snippet-insert]').click();await expect(p.locator('[data-writing-feedback]')).toHaveValue('Private teacher draft with a retry\nExplain the reason for your choice.');
 await fillScores(p);await p.locator('[data-snippet-title]').fill('Unfinished personal edit');p.once('dialog',d=>d.dismiss());await p.locator('[data-writing-grade]').click();await expect(p.locator('[data-snippet-title]')).toHaveValue('Unfinished personal edit');assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,0);p.once('dialog',d=>d.accept());await p.evaluate(()=>{const f=document.querySelector('[data-writing-review]');f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
 await expect(p.locator('[data-today-summary]')).toContainText('1 դասընթացի գրավոր');assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,1);assert.equal((await db.query('select count(*) n from private.teacher_feedback_drafts')).rows[0].n,0);
 const receipt=await(await studentRequest({action:'open',context:context(),payload:{taskId:id(6000)}})).json();assert.match(receipt.submissions.at(-1).reviews.at(-1).feedback,/Explain the reason/);assert.equal(receipt.work.state,'reviewed');
 assert.deepEqual(errors,[]);
});
test('two actual tabs detect stale private revisions without overwriting typed text; an acknowledged lost publish reply replays once',async t=>{
 const {page:p,db,errors}=await todayFixture(browser,t);await openFirst(p);
 const q=await p.context().newPage();const qErrors=[];q.on('pageerror',e=>qErrors.push(e.message));await q.goto(p.url());await q.locator('[data-writing-feedback]').waitFor();
 await p.locator('[data-writing-feedback]').fill('First tab draft');await p.locator('[data-writing-feedback]').press('Control+s');await saved(p);
 await q.locator('[data-writing-feedback]').fill('Second tab text stays visible');await q.locator('[data-writing-feedback]').press('Control+s');await expect(q.locator('[data-feedback-status]')).toContainText('Մեկ այլ պատուհանում');await expect(q.locator('[data-writing-feedback]')).toHaveValue('Second tab text stays visible');
 assert.equal((await db.query('select data from private.teacher_feedback_drafts')).rows[0].data.feedback,'First tab draft');await expect(q.locator('[data-writing-grade]')).toBeDisabled();q.once('dialog',d=>d.dismiss());await q.locator('[data-feedback-reload]').click();await expect(q.locator('[data-writing-feedback]')).toHaveValue('Second tab text stays visible');q.once('dialog',d=>d.accept());await q.locator('[data-feedback-reload]').click();await expect(q.locator('[data-writing-feedback]')).toHaveValue('First tab draft');await q.close();
 await fillScores(p);await p.evaluate(()=>window.__today.lose.push('manage-teacher-feedback:publish'));await p.locator('[data-writing-grade]').click();await expect(p.locator('[data-feedback-retry]')).toBeVisible();await expect(p.locator('[data-writing-feedback]')).toBeDisabled();
 await p.evaluate(()=>{window.__today.logoutCalls=0;window.__haieduSupabaseClient.auth.signOut=async()=>{window.__today.logoutCalls++;return{error:Error('Synthetic unexpected logout')};};});
 await p.locator('.hm-sidebar-signout').click();assert.equal(await p.evaluate(()=>window.__today.logoutCalls),0);await expect(p.locator('[data-feedback-retry]')).toBeVisible();await expect(p.locator('[data-writing-message]')).toContainText('Նախ ստուգեք գնահատականի ուղարկման կարգավիճակը');
 await p.locator('[data-feedback-retry]').click();await expect(p.locator('.written-score')).toBeVisible();assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,1);
 const sent=await p.evaluate(()=>window.__today.calls.filter(c=>c.fn==='manage-teacher-feedback'&&c.body.action==='publish').map(c=>c.body.payload.requestId));assert.equal(sent.length,2);assert.equal(sent[0],sent[1]);assert.deepEqual(errors,[]);assert.deepEqual(qErrors,[]);
});
test('held draft replies cannot alter the next work or a new account; same-account revocation clears private work',async t=>{
 const {page:p,db,errors}=await todayFixture(browser,t);await openFirst(p);
 await p.evaluate(()=>window.__today.holds.push('manage-teacher-feedback:save_draft'));await p.locator('[data-writing-feedback]').fill('Old work private text');await p.locator('[data-feedback-save]').click();await p.waitForFunction(()=>window.__today.resolvers.length===1);
 p.once('dialog',d=>d.accept());await p.locator('[data-today-next]').click();await expect(p.locator('[data-writing-feedback]')).toHaveValue('');await p.evaluate(()=>window.__today.release());await expect(p.locator('[data-writing-feedback]')).toHaveValue('');
 await p.evaluate(()=>window.__today.holds.push('manage-teacher-feedback:save_draft'));await p.locator('[data-writing-feedback]').fill('Old account private text');await p.locator('[data-feedback-save]').click();await p.waitForFunction(()=>window.__today.resolvers.length===1);await p.evaluate(()=>window.__today.switchActor(21));await expect(p.getByTestId('assignment-activity').locator('[data-activity-counts]')).toContainText('դասընթացի գրավորներ՝ 0');await p.evaluate(()=>window.__today.release());assert.equal(await p.locator('[data-writing-feedback]').count(),0);
 await p.goto('https://today.test/teacher.html?view=home');await openFirst(p);await db.query("update teacher_subject_authorizations set status='ended' where id=$1",[id(361)]);await p.locator('[data-writing-feedback]').fill('Must disappear after denial');await expect(p.locator('.written-work')).toContainText('այլևս հասանելի չէ');assert.equal(await p.locator('[data-writing-feedback]').count(),0);assert.equal(await p.locator('.written-response').count(),0);
 assert.equal(await p.evaluate(()=>Object.values(localStorage).some(v=>v.includes('Old account private text'))),false);assert.deepEqual(errors,[]);
});
test('rubric/response, private/sent labels and personal archive reflow and remain keyboard usable at 200% text',async t=>{
 const {page:p,errors}=await todayFixture(browser,t);await openFirst(p);
 await p.locator('.feedback-snippets>summary').click();await p.locator('[data-snippet-title]').fill('Generic guidance');await p.locator('[data-snippet-body]').fill('Check the sequence.');await p.locator('[data-snippet-form] button[type=submit]').click();await expect(p.locator('[data-snippet-toggle]')).toHaveCount(1);await p.locator('[data-snippet-toggle]').click();await expect(p.locator('[data-snippet-list]')).toContainText('դեռ չկա');await p.locator('[data-snippet-archive]>summary').click();await expect(p.locator('[data-snippet-archived-list]')).toContainText('Generic guidance');await p.locator('[data-snippet-archived-list] [data-snippet-toggle]').click();await expect(p.locator('[data-snippet-list]')).toContainText('Generic guidance');
 await p.emulateMedia({reducedMotion:'reduce'});for(const width of [360,768,1280]){await p.setViewportSize({width,height:1000});for(const font of ['100%','200%']){await p.evaluate(font=>document.documentElement.style.fontSize=font,font);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`overflow ${width}/${font}: ${JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>[e.tagName,e.className,e.getBoundingClientRect().width]).slice(-15)))}`);await p.locator('[data-feedback-focus]').click();assert.equal(await p.locator('[data-writing-feedback]').evaluate(e=>e===document.activeElement),true);}}
 await p.evaluate(()=>document.documentElement.style.fontSize='100%');if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.locator('.written-review-layout').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-feedback-wide.png'});await p.setViewportSize({width:360,height:900});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-feedback-mobile.png',fullPage:true});}assert.deepEqual(errors,[]);
});


test('review points to the first missing score while revision instructions can be returned without a grade',async t=>{
 const {page:p,db,studentRequest,errors}=await todayFixture(browser,t);await openFirst(p);
 await expect(p.locator('[data-feedback-progress]')).toHaveText('Լրացված չափանիշներ՝ 0/4');
 await p.locator('[data-writing-feedback]').fill('Explain why you chose this example.');await p.locator('[data-writing-grade]').click();
 await expect(p.locator('[data-writing-score]').first()).toBeFocused();
 await expect(p.locator('[data-feedback-status]')).toContainText('Ընտրեք միավորը');
 assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,0);
 await p.locator('[data-writing-score]').first().selectOption('2');await expect(p.locator('[data-feedback-progress]')).toHaveText('Լրացված չափանիշներ՝ 1/4');
 await p.locator('[data-writing-grade]').click();await expect(p.locator('[data-writing-score]').nth(1)).toBeFocused();
 await p.locator('[data-writing-return]').click();await expect(p.locator('[data-writing-message]')).toContainText('վերադարձվել');
 const received=await(await studentRequest({action:'open',context:context(),payload:{taskId:id(6000)}})).json();
 assert.equal(received.work.state,'changes_requested');assert.equal(received.submissions.at(-1).reviews.at(-1).scores,null);
 assert.equal(received.submissions.at(-1).reviews.at(-1).feedback,'Explain why you chose this example.');
 assert.equal((await db.query('select count(*) n from written_reviews')).rows[0].n,1);assert.deepEqual(errors,[]);
});

test('BF16 confirmed refusal: teacher feedback publication keeps its private text editable',async t=>{
 const {page:p,db,errors}=await todayFixture(browser,t);await openFirst(p);await p.locator('[data-writing-feedback]').fill('Retained private feedback');await fillScores(p);
 await refuseAction(p,'manage-teacher-feedback','publish');await p.locator('[data-writing-grade]').click();await expect(p.locator('[data-feedback-status]')).toHaveText(rateWaitMessage);await expect(p.locator('[data-writing-feedback]')).toHaveValue('Retained private feedback');await expect(p.locator('[data-writing-feedback]')).toBeEnabled();
 assert.equal((await db.query('select count(*)::int n from written_reviews')).rows[0].n,0);assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);assert.deepEqual(errors,[]);
});
