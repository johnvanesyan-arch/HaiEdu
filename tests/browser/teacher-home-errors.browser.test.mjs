import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {todayFixture} from '../fixtures/teacher-today-browser.mjs';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>browser?.close());

// Actual teacher page, local synthetic Auth adapter and real data handlers/SQL.
// The route supplies only a deliberate service failure, never successful data.
test('a verified teacher keeps navigation and can retry a failed Home read without a sign-in prompt',async t=>{
 const {page,errors}=await todayFixture(browser,t,{webRoot:process.env.TEACHER_TEST_WEB_ROOT??null});
 let outage=true;
 await page.route('https://today.test/fixture-rpc',route=>{
  if(outage&&route.request().postDataJSON().fn==='get-teacher-dashboard')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'workspace_unavailable'})});
  return route.fallback();
 });
 await page.reload();
 await expect(page.locator('#teacherReadError')).toBeVisible();
 await expect(page.getByTestId('teacher-nav-home')).toBeVisible();
 await expect(page.locator('#teacherSignInLink')).toBeHidden();
 await expect(page.locator('#teacherToday')).toBeHidden();
 await expect(page.locator('[data-today-summary]')).toHaveCount(0);
 outage=false;
 await page.getByRole('button',{name:'Փորձել կրկին',exact:true}).click();
 await expect(page.getByTestId('assignment-activity').locator('[data-activity-counts]')).toContainText('դասընթացի գրավորներ՝ 2');
 await expect(page.locator('#teacherReadError')).toBeHidden();
 await expect(page.getByTestId('teacher-nav-home')).toHaveCount(1);
 assert.deepEqual(errors,[]);
});

test('sign-out removes the verified-teacher error shell and a later read failure cannot restore it',async t=>{
 const {page,errors}=await todayFixture(browser,t);
 let release,held;
 const started=new Promise(resolve=>{held=resolve;});
 await page.route('https://today.test/fixture-rpc',async route=>{
  if(route.request().postDataJSON().fn!=='get-teacher-dashboard')return route.fallback();
  held();await new Promise(resolve=>{release=resolve;});
  return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'workspace_unavailable'})});
 });
 const reload=page.reload();
 await started;await reload;
 await page.evaluate(()=>window.__today.switchActor(0));
 await expect(page.locator('#teacherSignInLink')).toBeVisible();
 release();
 await expect(page.locator('#teacherLoading')).toBeHidden();
 await expect(page.locator('#teacherReadError')).toBeHidden();
 await expect(page.getByTestId('teacher-nav-home')).toHaveCount(0);
 await expect(page.locator('#dashboardPanel')).toBeHidden();
 assert.deepEqual(errors,[]);
});

test('a failed in-place dashboard refresh keeps the rendered document and Retry visible',async t=>{
 const {page,errors}=await todayFixture(browser,t);
 await expect(page.locator('body')).toHaveAttribute('data-teacher-view','home');
 let outage=true;
 await page.route('https://today.test/fixture-rpc',route=>{
  if(outage&&route.request().postDataJSON().fn==='get-teacher-dashboard')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'workspace_unavailable'})});
  return route.fallback();
 });
 // Exercise the retained full-dashboard refresh handler without pretending its
 // hidden control is the visible Home queue-refresh action.
 await page.locator('#refreshBtn').dispatchEvent('click');
 await expect(page.locator('body')).toBeVisible();
 await expect(page.locator('#teacherReadError')).toBeVisible();
 await expect(page.getByTestId('teacher-nav-home')).toBeVisible();
 outage=false;
 await page.locator('#teacherReadErrorRetry').click();
 await expect(page.getByTestId('assignment-activity').locator('[data-activity-counts]')).toContainText('դասընթացի գրավորներ՝ 2');
 await expect(page.locator('#teacherReadError')).toBeHidden();
 assert.deepEqual(errors,[]);
});
