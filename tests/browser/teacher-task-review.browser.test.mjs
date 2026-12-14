import {refuseAction,rateWaitMessage} from '../fixtures/rate-refusal-browser.mjs';
import test,{before,after} from 'node:test';import assert from 'node:assert/strict';import {mkdir,readFile} from 'node:fs/promises';import {chromium,expect} from '@playwright/test';
import {docxBytes,pdf} from '../fixtures/teacher-task-student-api.mjs';
import {reviewSurface,textDefinition,id,context} from '../fixtures/teacher-task-review-browser.mjs';
let browser;before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
async function open(p){await p.locator('[data-tr-open]').click();await expect(p.locator('[data-tr-feedback]')).toBeVisible();}
test('real teacher entry separates custom tasks; private notes, return, revision and published history use actual SQL/Edge',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher,s=await f.student();await open(p);await expect(p).toHaveURL(/taskKind=custom.*taskSubmission=/);await p.locator('[data-tr-feedback]').fill('Use an example as evidence.');await p.locator('[data-tr-save]').click();await expect(p.locator('[data-tr-status]')).toContainText('Սևագիրը պահպանված է');
 await s.locator('[data-task-open]').click();await expect(s.locator('[data-task-feedback]')).toHaveCount(0);await p.locator('[data-tr-publish="returned"]').click();await expect(p.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');await s.reload();await expect(s.locator('[data-task-feedback]')).toContainText('Use an example');await s.locator('[data-task-text]').fill('An improved explanation with an example.');await s.locator('[data-task-submit]').click();await expect(s.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');
 await p.locator('[data-tr-back]').click();await open(p);await expect(p.locator('[data-tr-body]')).toContainText('An improved explanation');await p.locator('[data-tr-feedback]').fill('The example supports your point.');await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');await s.reload();await expect(s.locator('[data-task-feedback]')).toContainText('The example supports');await s.locator('summary').filter({hasText:'Աշխատանքի պատմությունը'}).click();await expect(s.locator('[data-task-body]')).toContainText('My original submitted explanation.');assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,2);
 await p.locator('[data-tr-back]').click();await p.locator('[data-review-course]').click();await expect(p.locator('[data-writing-state="submitted"]')).toBeVisible();await p.locator('[data-review-custom]').click();await expect(p.locator('[data-tr-filter="submitted"]')).toBeVisible();assert.deepEqual(f.errors,[]);
});
test('unknown feedback save/publication locks exit/logout and reconciles one immutable receipt',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher;await open(p);await p.locator('[data-tr-feedback]').fill('Clear feedback for the learner.');f.drop('save');f.drop('publish');await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-retry]')).toBeVisible();await expect(p.locator('[data-tr-feedback]')).toBeDisabled();await p.locator('a[href="/outside"]').click();await expect(p).toHaveURL(/harness/);assert.equal(await p.evaluate(()=>document.dispatchEvent(new CustomEvent('haiedu-before-signout',{cancelable:true}))),false);
 await p.locator('[data-tr-retry]').click();await p.waitForFunction(()=>window.__calls.some(c=>c.body.action==='publish'));await p.locator('[data-tr-retry]').click();await expect(p.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');const calls=await p.evaluate(()=>window.__calls.filter(c=>c.body.action==='publish'));assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal((await f.db.query('select count(*)::int n from teacher_task_reviews')).rows[0].n,1);assert.deepEqual(f.errors,[]);
});
test('criteria, reason, copyable conflict and account-change fences preserve review intent',async t=>{
 const definition={...textDefinition,assessment:{kind:'criteria',criteria:[{key:'evidence',label:'Ապացույց',maxPoints:3}]}};const f=await reviewSurface(browser,t,{definition}),p=f.teacher;await open(p);await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-status]')).toContainText('Ստուգեք');await p.locator('[data-tr-score]').selectOption('2');await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-reason]')).toBeVisible();await p.locator('[data-tr-score]').selectOption('3');await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-status]')).toContainText('փոփոխության պատճառը');await p.locator('[data-tr-reason]').fill('Supporting evidence was missed.');await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');
 const current=await f.admin.rpc('service_teacher_task_review',{p_actor:id(20),p_auth:id(420),p_action:'open',p_context:context(0,true),p_payload:{submissionId:f.submission.id}});await f.admin.rpc('service_teacher_task_review',{p_actor:id(20),p_auth:id(420),p_action:'save',p_context:context(0,true),p_payload:{submissionId:f.submission.id,expectedRevision:current.data.draft.revision,review:{...current.data.draft.review,feedback:'A newer saved review'}}});await p.locator('[data-tr-feedback]').fill('Preserve this local text');await p.locator('[data-tr-save]').click();await expect(p.locator('[data-tr-reload]')).toBeVisible();await expect(p.locator('[data-tr-feedback]')).toBeEnabled();await expect(p.locator('[data-tr-feedback]')).toHaveAttribute('readonly','');p.once('dialog',d=>d.accept());await p.locator('[data-tr-reload]').click();await expect(p.locator('[data-tr-feedback]')).toHaveValue('A newer saved review');
 await p.locator('[data-tr-reason]').fill('Final correction.');const held=f.hold('publish');await p.locator('[data-tr-publish="reviewed"]').click();await expect.poll(()=>Boolean(held.release),{timeout:8000,message:'Expected the publication response to reach the account-change fence'}).toBe(true);await p.evaluate(()=>window.__switch());held.release();await expect(p.locator('[data-review-writing]')).toContainText('Հաշիվը փոխվել է');await expect(p.locator('[data-tr-feedback]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});
test('cancellation is explicit and a lost reply keeps one audit record with prior work retained',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher;await p.locator('[data-tr-deliveries]').click();await p.locator('summary').filter({hasText:'Չեղարկել'}).click();await p.locator('[data-tr-cancel-reason]').fill('Use the corrected task instead.');f.drop('cancel');await p.locator('[data-tr-cancel]').click();await expect(p.locator('[data-tr-retry]')).toBeVisible();await expect(p.locator('[data-tr-filter="all"]')).toBeDisabled();await p.locator('[data-tr-retry]').click();await expect(p.locator('[data-tr-status]')).toContainText('Չեղարկումը հաստատված է');const s=await f.student();await s.locator('[data-task-history] summary').click();await s.locator('[data-task-open]').click();await expect(s.locator('[data-task-body]')).toContainText('Հանձնարարումը չեղարկված է');await expect(s.locator('[data-task-submit]')).toHaveCount(0);assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,1);assert.equal((await f.db.query('select count(*)::int n from teacher_task_delivery_cancellations')).rows[0].n,1);assert.deepEqual(f.errors,[]);
});
for(const width of [390,768,1280])test('custom teacher review reflows and retains keyboard controls at '+width+'px/200%',async t=>{
 const f=await reviewSurface(browser,t,{width,large:true}),p=f.teacher;await open(p);await p.evaluate(()=>document.fonts.ready);await p.locator('[data-tr-feedback]').focus();assert.equal(await p.locator('[data-tr-feedback]').evaluate(e=>e===document.activeElement),true);const metrics=await p.evaluate(()=>{const splitWords=[];for(const e of document.querySelectorAll('.teacher-custom-review h3,.tr-columns>section:last-child>p,.tr-columns>section:last-child>label')){for(const node of e.childNodes){if(node.nodeType!==Node.TEXT_NODE)continue;for(const m of node.textContent.matchAll(/\p{L}+/gu)){const range=document.createRange();range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);if(new Set([...range.getClientRects()].filter(r=>r.width).map(r=>Math.round(r.top))).size>1)splitWords.push(m[0]);}}}return {splitWords,overflow:document.documentElement.scrollWidth>innerWidth,pickerLabels:[...document.querySelectorAll('.teacher-review-controls>label')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent),clipped:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)};});assert.deepEqual(metrics.splitWords,[]);assert.equal(metrics.overflow,false,JSON.stringify(metrics));assert.deepEqual(metrics.clipped,[]);assert.deepEqual(metrics.pickerLabels,[]);assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'32px');
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-custom-review-'+width+'-200.png',fullPage:true});}assert.deepEqual(f.errors,[]);
});
test('cancelled private link drafts remain copyable text without creating unsafe links',async t=>{
 const f=await reviewSurface(browser,t,{definition:{...textDefinition,response:{kind:'link'}},submitted:false}),p=f.teacher,s=await f.student();await s.locator('[data-task-open]').click();await s.locator('[data-task-url]').fill('javascript:alert(1)');await s.locator('[data-task-save]').click();await expect(s.locator('[data-task-status]')).toContainText('Սևագիրը պահպանված է');await p.locator('[data-tr-deliveries]').click();await p.locator('summary').filter({hasText:'Չեղարկել'}).click();await p.locator('[data-tr-cancel-reason]').fill('Draft task withdrawn.');await p.locator('[data-tr-cancel]').click();await expect(p.locator('[data-tr-status]')).toContainText('Չեղարկումը հաստատված է');await s.reload();await expect(s.locator('[data-task-body]')).toContainText('javascript:alert(1)');assert.equal(await s.locator('a[href^="javascript:"]').count(),0);await expect(s.locator('[data-task-submit]')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});

test('teacher document download stays pinned to the submitted version during a private learner revision',async t=>{
 const f=await reviewSurface(browser,t,{definition:{...textDefinition,source:{kind:'pdf',attachmentId:null},response:{kind:'document',allowedFormats:['docx']}}}),p=f.teacher;await open(p);
 let pending=p.waitForEvent('download');await p.locator('[data-tr-document]').click();let download=await pending;assert.equal(download.suggestedFilename(),'haiedu-response.docx');assert.deepEqual(new Uint8Array(await readFile(await download.path())),docxBytes());
 await p.locator('summary').filter({hasText:'Առաջադրանքը'}).click();pending=p.waitForEvent('download');await p.locator('[data-tr-source]').click();download=await pending;assert.deepEqual(new Uint8Array(await readFile(await download.path())),pdf);
 await p.locator('[data-tr-feedback]').fill('Add your supporting example.');await p.locator('[data-tr-publish="returned"]').click();await expect(p.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');const s=await f.student();await s.locator('[data-task-open]').click();const revised=docxBytes({'docProps/core.xml':'<revision>Second version</revision>'});await s.locator('[data-task-file]').setInputFiles({name:'revision.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(revised)});await s.locator('[data-task-save]').click();await expect(s.locator('[data-task-status]')).toContainText('Սևագիրը պահպանված է');
 pending=p.waitForEvent('download');await p.locator('[data-tr-document]').click();download=await pending;assert.deepEqual(new Uint8Array(await readFile(await download.path())),docxBytes());assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,1);
 await s.locator('[data-task-submit]').click();await expect(s.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');await p.locator('[data-tr-back]').click();await open(p);pending=p.waitForEvent('download');await p.locator('[data-tr-document]').click();download=await pending;assert.deepEqual(new Uint8Array(await readFile(await download.path())),revised);assert.deepEqual(f.errors,[]);
});

test('student task and teacher review render the same frozen formatted instructions safely',async t=>{
 const definition={...textDefinition,instructions:'# Read carefully\n\n[Guide](https://example.org/guide)',instructionsFormat:'task-text-v1',source:{kind:'text',format:'task-text-v1',text:'## Explain\n\n- First reason\n- Second reason\n\n<img src=x onerror="window.__unsafe=true">'}};
 const f=await reviewSurface(browser,t,{definition}),p=f.teacher;await open(p);await p.locator('summary').filter({hasText:'Առաջադրանքը'}).click();const teacher=p.locator('.tr-columns>section').first().locator('.task-text');await expect(teacher.locator('h5')).toHaveText('Read carefully');await expect(teacher.locator('h6')).toHaveText('Explain');await expect(teacher.locator('li')).toHaveCount(2);const s=await f.student();await s.locator('[data-task-open]').click();await expect(s.locator('[data-task-body] .task-text h5')).toHaveText('Read carefully');await expect(s.locator('[data-task-body] .task-text h6')).toHaveText('Explain');await expect(s.locator('[data-task-body] .task-text li')).toHaveCount(2);await expect(s.locator('[data-task-body] .task-text a')).toHaveAttribute('href','https://example.org/guide');assert.deepEqual(await teacher.evaluateAll(els=>els.map(e=>e.innerHTML)),await s.locator('[data-task-body] .task-text').evaluateAll(els=>els.map(e=>e.innerHTML)));assert.equal(await s.evaluate(()=>window.__unsafe),undefined);assert.equal(await p.evaluate(()=>window.__unsafe),undefined);await expect(s.locator('.task-text img')).toHaveCount(0);assert.deepEqual(f.errors,[]);
});

test('BF16 confirmed refusal: private review stays editable without an uncertain publication',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher;await open(p);await p.locator('[data-tr-feedback]').fill('Retained private feedback');
 await refuseAction(p,'manage-teacher-task-review','save');await p.locator('[data-tr-save]').click();await expect(p.locator('[data-tr-status]')).toHaveText(rateWaitMessage);
 await expect(p.locator('[data-tr-feedback]')).toHaveValue('Retained private feedback');await expect(p.locator('[data-tr-feedback]')).toBeEnabled();assert.equal(await p.evaluate(()=>window.__rateRefusals.length),1);assert.deepEqual(f.errors,[]);
});

test('editing private feedback clears its saved claim and publication identifies the learner feedback state',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher,s=await f.student();await open(p);
 await p.locator('[data-tr-feedback]').fill('Private note before publication.');
 await p.locator('[data-tr-save]').click();await expect(p.locator('[data-tr-status]')).toContainText('Սևագիրը պահպանված է');
 await p.locator('[data-tr-feedback]').fill('Please add a supporting example.');
 await expect(p.locator('[data-tr-status]')).not.toContainText('Սևագիրը պահպանված է');
 await expect(p.getByTestId('teacher-review-draft-state')).toContainText('Չպահպանված');
 await s.locator('[data-task-open]').click();await expect(s.locator('[data-task-feedback]')).toHaveCount(0);
 await p.locator('[data-tr-publish="reviewed"]').click();await expect(p.locator('[data-tr-status]')).toContainText('«Իմ աշխատանքները» → «Ուսուցչի արձագանքը»');
 await expect(p.locator('[data-tr-status]')).toContainText('Ստուգված է');
 await expect(p.getByTestId('teacher-review-published')).toContainText('Please add a supporting example.');
 await p.locator('[data-tr-feedback]').fill('A later private edit.');
 await expect(p.getByTestId('teacher-review-published')).not.toContainText('A later private edit.');
 await s.reload();await expect(s.locator('[data-task-feedback]')).toContainText('Please add a supporting example.');
 await expect(s.locator('[data-task-feedback]')).not.toContainText('A later private edit.');
 assert.deepEqual(f.errors,[]);
});

test('a delayed return receipt reports a newer student submission without claiming the review is complete',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher,s=await f.student();await open(p);
 await p.locator('[data-tr-feedback]').fill('Add your example and submit the revision.');f.drop('publish');
 await p.locator('[data-tr-publish="returned"]').click();await expect(p.locator('[data-tr-retry]')).toBeVisible();
 await s.reload();await s.locator('[data-task-open]').click();await expect(s.locator('[data-task-feedback]')).toContainText('Add your example');
 await s.locator('[data-task-text]').fill('Revised explanation with a new example.');await s.locator('[data-task-submit]').click();
 await expect(s.locator('[data-task-status]')).toContainText('Ներկայացումը հաստատված է');
 await p.locator('[data-tr-retry]').click();await expect(p.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');
 await expect(p.locator('[data-tr-status]')).toContainText('«Իմ աշխատանքները» → «Ներկայացված»');
 await expect(p.locator('[data-tr-status]')).not.toContainText('Ստուգված է');
 await expect(p.locator('[data-tr-status]')).not.toContainText('նորից ներկայացնել պետք չէ');
 const publishes=await p.evaluate(()=>window.__calls.filter(c=>c.body.action==='publish'));
 assert.equal(publishes.length,2);assert.deepEqual(publishes[0],publishes[1]);
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_reviews')).rows[0].n,1);
 await p.locator('[data-tr-back]').click();await open(p);await expect(p.locator('[data-tr-body]')).toContainText('Revised explanation with a new example.');
 assert.deepEqual(f.errors,[]);
});

test('a historical custom submission keeps its classroom label in the review action and opened work',async t=>{
 const f=await reviewSurface(browser,t),p=f.teacher;
 await f.db.query("update profiles set display_name='Նույն Անուն' where id in ($1,$2)",[id(10),id(12)]);
 await f.db.exec(await readFile('supabase/releases/phase-2/01-classroom-reference.sql','utf8'));
 await p.reload();
 const openButton=p.locator('[data-tr-open]');
 await openButton.waitFor();
 const entry=await openButton.locator('..').innerText();
 const pupil=entry.match(/Նույն Անուն · № [A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}/)?.[0];
 assert.ok(pupil);
 assert.ok((await openButton.ariaSnapshot()).includes(pupil));
 await open(p);
 await expect(p.locator('[data-tr-body]')).toContainText(pupil);
});
