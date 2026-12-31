import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {openTeacherClassTab,openTeacherClassMore,confirmTeacherClassAction,openTeacherClassLegacyWorkflows,openTeacherSkillsTable,openTeacherPupilHistory} from '../../scripts/teacher-class-qa.mjs';
import {fixture as teacherFixture} from '../fixtures/teacher-performance-browser.mjs';

let browser;
before(async()=>browser=await chromium.launch({headless:true}));
after(async()=>browser?.close());
async function fixture(t,{duplicate=false,blocked=false}={}) {
  const page=await browser.newPage();t.after(()=>page.close());
  await page.setContent(`<div data-testid="teacher-class-tabs">
    <button role="tab" aria-selected="true" data-tab="students">Աշակերտներ</button>
    <button role="tab" aria-selected="false" data-tab="skills">Հմտություններ</button>
    <button role="tab" aria-selected="false" data-tab="assignments">Հանձնարարություններ</button>
    <button role="tab" aria-selected="false" data-tab="invites">Հրավերներ</button>
    ${duplicate?'<button role="tab" aria-selected="false">Հմտություններ</button>':''}
    <div hidden><button role="tab">Հմտություններ</button></div>
  </div>
  <section data-testid="teacher-class-panel-students">Roster</section>
  <section data-testid="teacher-class-panel-skills" hidden>Skills<details data-testid="skills-table"><summary>Table</summary><p>Cells</p></details><details data-testid="school-work-history"><summary>History</summary><details><summary>Inner</summary></details></details></section>
  <section data-testid="teacher-class-panel-invites" hidden>Invitations</section>
  <section data-testid="teacher-class-panel-assignments" hidden><details data-testid="teacher-class-legacy-workflows"><summary>Լրացուցիչ մանրամասներ</summary><button>Existing writer</button></details></section>
  <button data-testid="teacher-class-more" aria-expanded="false">Ավելին</button>
  <div data-testid="teacher-class-confirmation" hidden><button data-testid="teacher-class-confirm-accept">Հաստատել</button><button data-testid="teacher-class-confirm-cancel">Չեղարկել</button></div>
  <script>
  window.clicked=[];
  document.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{
    clicked.push(button.dataset.tab);if(${blocked})return;
    document.querySelectorAll('[data-tab]').forEach(tab=>tab.setAttribute('aria-selected',String(tab===button)));
    document.querySelectorAll('section').forEach(panel=>panel.hidden=panel.dataset.testid!=='teacher-class-panel-'+button.dataset.tab);
  });
  document.querySelector('[data-testid="teacher-class-more"]').onclick=event=>{clicked.push('more');event.currentTarget.setAttribute('aria-expanded','true');};
  document.querySelectorAll('[data-testid^="teacher-class-confirm-"]').forEach(button=>button.onclick=()=>{clicked.push(button.dataset.testid);button.parentElement.hidden=true;});
  </script>`);
  return page;
}

test('class QA uses visible tabs, verifies selected panel and avoids re-clicking it',async t=>{
  const page=await fixture(t);
  await openTeacherClassTab(page,'skills');await openTeacherClassTab(page,'skills');
  await expect(page.getByTestId('teacher-class-panel-students')).toBeHidden();
  assert.deepEqual(await page.evaluate(()=>clicked),['skills']);
  await openTeacherClassTab(page,'students');
  assert.deepEqual(await page.evaluate(()=>clicked),['skills','students']);
});

test('class QA rejects ambiguous, unknown or refused transitions rather than revealing hidden panels',async t=>{
  const page=await fixture(t,{duplicate:true});
  await assert.rejects(openTeacherClassTab(page,'skills',{timeout:100}));
  await assert.rejects(openTeacherClassTab(page,'unknown'),/Unknown teacher class tab/);
  assert.deepEqual(await page.evaluate(()=>clicked),[]);
  const refused=await fixture(t,{blocked:true});
  await assert.rejects(openTeacherClassTab(refused,'skills',{timeout:100}));
  await expect(refused.getByTestId('teacher-class-panel-skills')).toBeHidden();
});

test('class QA opens More once and follows visible inline confirmation or cancellation',async t=>{
  const page=await fixture(t);
  await openTeacherClassMore(page);await openTeacherClassMore(page);
  for(const accept of [false,true]) {
    await page.getByTestId('teacher-class-confirmation').evaluate(node=>node.hidden=false);
    await confirmTeacherClassAction(page,{accept});
  }
  assert.deepEqual(await page.evaluate(()=>clicked),['more','teacher-class-confirm-cancel','teacher-class-confirm-accept']);
});

test('class QA reaches the preserved workflow by opening Assignments and its disclosure',async t=>{
  const page=await fixture(t);
  await openTeacherClassLegacyWorkflows(page);await openTeacherClassLegacyWorkflows(page);
  await expect(page.getByRole('button',{name:'Existing writer'})).toBeVisible();
  assert.deepEqual(await page.evaluate(()=>clicked),['assignments']);
});

test('class QA helpers follow the actual teacher tabs and preserved writer controls',async t=>{
  const {page,errors}=await teacherFixture(browser,t,{startUrl:'https://teacher.test/teacher.html?view=class&class=a',
    analytics:{students:[{id:'synthetic-student',displayName:'Synthetic learner',matrix:[],intervention:{},latestActivityAt:null}],skills:[]}});
  await openTeacherClassTab(page,'students');await expect(page.locator('#rosterAnalyticsCard')).toBeVisible();
  await openTeacherClassTab(page,'skills');await expect(page.locator('#matrixAnalyticsCard')).toBeVisible();
  await openTeacherClassMore(page);await expect(page.locator('#institutionalRenameClassBtn')).toBeVisible();
  await page.locator('#institutionalRenameClassBtn').click();await expect(page.locator('#institutionalRenameClassForm')).toBeVisible();
  await page.locator('#institutionalRenameClassCancelBtn').click();
  await openTeacherClassLegacyWorkflows(page);await page.locator('#teacherOpenWrittenWork').click();
  await expect(page.locator('[data-writing-filter]')).toBeVisible();
  assert.deepEqual(errors,[]);
});

test('table and history helpers open each fold once, only when it is visible',async t=>{
  const page=await fixture(t);
  await assert.rejects(openTeacherSkillsTable(page,{timeout:50}));
  await openTeacherClassTab(page,'skills',{timeout:500});
  for(const [open,id] of [[openTeacherSkillsTable,'skills-table'],[openTeacherPupilHistory,'school-work-history']])for(let i=0;i<2;i++){
    await open(page,{timeout:500});await expect(page.getByTestId(id)).toHaveAttribute('open','');
  }
});
