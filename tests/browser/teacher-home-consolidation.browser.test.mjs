import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {todayFixture,id} from '../fixtures/teacher-today-browser.mjs';
import {teacherHomeReadability} from '../fixtures/teacher-home-readability.mjs';

let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>browser?.close());

// Real teacher HTML/JS and existing class/workspace SQL. Activity is an explicit
// recorded synthetic projection so the owner's zero-course/one-custom case is
// independent of the legacy course reader. No live accounts or services.
async function customOnly(page){
 await page.route('https://today.test/fixture-rpc',route=>{
  const {fn,body}=route.request().postDataJSON();
  if(fn!=='get-teacher-workspace'||!body.activity)return route.fallback();
  return route.fulfill({contentType:'application/json',body:JSON.stringify({version:'assignment-activity-v1',role:'teacher',supported:true,snapshotAt:new Date().toISOString(),counts:{course:0,custom:1},countsComplete:true,complete:true,items:[{id:id(8500),eventId:'synthetic-custom-submission',source:'custom',kind:'submission',title:'Փորձնական աշխատանք',at:new Date().toISOString(),context:{classId:id(321),assignmentId:id(351),curriculumReleaseId:id(501),unitId:id(511)}}]})});
 });
 // The refresh, queue links and list open together under Details.
 await page.locator('[data-activity-details] summary').click();await page.locator('[data-activity-refresh]').click();
 await expect(page.locator('[data-activity-counts]')).toContainText('ձեր կազմած աշխատանքներ՝ 1');
}

test('institutional Home has one pending-work summary for the custom-only submission case',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:0,webRoot:process.env.TEACHER_TEST_WEB_ROOT??null});
 await customOnly(p);
 await expect(p.getByRole('heading',{name:'Ստուգման սպասող աշխատանքներ',exact:true})).toHaveCount(1);
 await expect(p.locator('.today-overview')).toHaveCount(0);
 const summary=p.getByTestId('assignment-activity');
 const course=summary.getByTestId('teacher-home-course-queue'),custom=summary.getByTestId('teacher-home-custom-queue');
 await expect(course).toHaveAttribute('href','./teacher.html?view=review&queue=course');
 await expect(custom).toHaveAttribute('href','./teacher.html?view=review&taskKind=custom');
 await expect(summary.locator('[data-activity-counts]')).toContainText('1 աշխատանք է սպասում ստուգման դասընթացի գրավորներ՝ 0 · ձեր կազմած աշխատանքներ՝ 1');
 await expect(p.getByTestId('teacher-home-class-card').locator('[data-today-filter]')).toHaveText('Դասընթացի գրավորներ՝ 0');
 for(const width of [390,768,1280])for(const scale of [100,200]){
  await p.setViewportSize({width,height:960});await p.evaluate(n=>document.documentElement.style.fontSize=n+'%',scale);
  await p.evaluate(()=>document.fonts.ready);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width}/${scale}`);
  assert.deepEqual(await p.evaluate(teacherHomeReadability),[],`${width}/${scale}`);
  for(const control of [course,custom,p.locator('[data-activity-refresh]'),p.locator('[data-today-refresh]')]){
   await expect(control).toBeVisible();await control.focus();await expect(control).toBeFocused();
   const box=await control.boundingBox();assert.ok(box&&box.height>=44,`${width}/${scale}: ${await control.innerText()}`);
  }
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+`/teacher-unified-home-${width}-${scale}.png`,fullPage:true});}
 }
 await p.evaluate(()=>document.documentElement.style.fontSize='100%');
 await expect(summary.locator('[data-activity-event="synthetic-custom-submission"]')).toHaveAttribute('href',/taskKind=custom.*taskSubmission=/);
 await course.click();
 await expect(p.locator('#teacherReviewRoot [data-today-summary]')).toContainText('0 դասընթացի գրավոր');
 await expect(p.getByRole('heading',{name:'Ստուգում',exact:true})).toHaveCount(1);
 assert.equal(new URL(p.url()).searchParams.get('queue'),'course');
 assert.deepEqual(errors,[]);
});

test('class refresh errors remain visible without replacing the combined assignment summary',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:0});await customOnly(p);
 let failure=true;
 await p.route('https://today.test/fixture-rpc',route=>{
  const {fn,body}=route.request().postDataJSON();
  if(failure&&fn==='get-teacher-workspace'&&!body.activity)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'workspace_unavailable'})});
  return route.fallback();
 });
 await p.locator('[data-today-refresh]').click();
 await expect(p.getByTestId('teacher-home-class-status')).toContainText('Դասարանները չբեռնվեցին');
 await expect(p.getByTestId('teacher-home-class-status')).toBeVisible();
 await expect(p.locator('[data-activity-counts]')).toContainText('ձեր կազմած աշխատանքներ՝ 1');
 await expect(p.getByTestId('teacher-home-class-card')).toHaveCount(0);
 failure=false;await p.locator('[data-today-refresh]').click();
 await expect(p.getByTestId('teacher-home-class-card')).toHaveCount(1);
 await expect(p.getByTestId('teacher-home-class-status')).toBeEmpty();
 await expect(p.locator('[data-activity-counts]')).toContainText('ձեր կազմած աշխատանքներ՝ 1');
 await expect(p.locator('.today-overview')).toHaveCount(0);assert.deepEqual(errors,[]);
});
