import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
import path from 'node:path';
import {openTeacherClassTab} from './teacher-class-qa.mjs';
import {boundedLocalCleanup,delayDashboardResponse} from './local-staging-delayed-response.mjs';

// All responses and documents are real. These checks never supply UI/API data.
async function visibleSignOut(page, role) {
  const button=page.getByRole('button',{name:'Դուրս գալ',exact:true}).filter({visible:true});
  if(role==='teacher'&&await button.count()===0) {
    await page.getByTestId('teacher-nav-more').click();
  }
  await expect(button).toHaveCount(1);
  await expect(button).toBeVisible();
  return button;
}

export async function dashboardReady(page, account, school, other) {
  const label=account.school;
  if(account.role==='student') {
    await expect(page.locator('#multiSubjectHome')).toBeVisible();
    await expect(page.locator('#mySubjects')).toContainText('Synthetic class '+label);
    await expect(page.locator('#mySubjects')).toContainText('Synthetic school '+label);
    await expect(page.locator('#mySubjects')).toContainText('Synthetic subject '+label);
    await expect(page.locator('#studentNextStep')).toContainText('Synthetic unit '+label);
    await expect(page.locator('#studentPath').getByText('Դեռ ակտիվացված չէ',{exact:true})).toHaveCount(3);
    const contexts=await page.evaluate(()=>window.HaiEduCourseAccess?.contexts);
    assert.equal(contexts.length,1);
    assert.equal(contexts[0].classId,school.class);
    assert.equal(contexts[0].enrollmentId,school.enrollment);
    assert.equal(contexts[0].curriculumReleaseId,school.release);
    assert.equal(contexts[0].unitId,school.unit);
  } else if(account.role==='teacher') {
    await expect(page.locator('#dashboardPanel')).toBeVisible();
    await expect(page.locator('[data-today-cards]')).toContainText('Synthetic class '+label);
    await expect(page.locator('[data-today-cards]')).toContainText('Synthetic school '+label);
    await expect(page.getByTestId('assignment-activity-counts')).toContainText('դասընթացի գրավորներ՝ 0');
    await expect(page.locator('[data-today-list]')).toBeHidden();
  } else {
    await expect(page.locator('#overviewPanel')).toBeVisible();
    await expect(page.locator('#overviewSchool option')).toHaveCount(1);
    await expect(page.locator('#overviewSchool')).toHaveValue(school.school);
    await expect(page.locator('#overviewTitle')).toHaveText('Synthetic school '+label);
    await expect(page.locator('#overviewTeachers')).toHaveText('1');
    await expect(page.locator('#overviewClasses')).toHaveText('1');
    await expect(page.locator('#teacherRoster')).toContainText('1 դասարան');
    await expect(page.locator('#analyticsClassFilter')).toContainText('Synthetic class '+label);
    await expect(page.locator('#analyticsMessage')).toHaveText('Աշակերտները դեռ աշխատանք չեն ավարտել։');
    await expect(page.getByTestId('school-home-problem')).toBeHidden();
    await expect(page.getByTestId('school-home-todo')).toBeVisible();
  }
  await visibleSignOut(page,account.role);
  await expect(page.locator('body')).not.toContainText('Synthetic school '+other.label);
  await expect(page.locator('body')).not.toContainText('Synthetic class '+other.label);
}

export async function dashboardInteraction(page, account, school) {
  if(account.role==='student') {
    // Courses are chosen from their cards: open the only unit, then return to Home.
    const card=page.locator('#mySubjects .amp-subject-card');await expect(card).toHaveCount(1);
    await card.locator('summary').click();
    const units=card.locator('.amp-subject-class-list a');await expect(units).toHaveCount(1);
    await expect(units).toContainText('Synthetic unit '+account.school);
    await units.click();await page.waitForURL(url=>/\/course(?:\.html)?$/.test(url.pathname));
    await page.goBack();
    await expect(page.locator('#studentNextStep')).toContainText('Synthetic unit '+account.school);
  } else if(account.role==='teacher') {
    // Home's count and queue are separate real pages backed by the same read.
    await page.locator('[data-activity-details] summary').click();
    await page.getByTestId('teacher-home-course-queue').click();
    await expect.poll(()=>new URL(page.url()).searchParams.get('view')).toBe('review');
    await expect.poll(()=>new URL(page.url()).searchParams.get('queue')).toBe('course');
    await expect(page.locator('[data-today-summary]')).toContainText('0 դասընթացի գրավոր');
    await expect(page.locator('[data-today-list]')).toContainText('ստուգման սպասող գրավոր աշխատանք չկա');
    await expect(page.getByTestId('teacher-nav-review')).toHaveAttribute('aria-current','page');
    await page.getByTestId('teacher-nav-home').click();
    await expect(page.getByTestId('teacher-home-class-card')).toContainText('Synthetic class '+account.school);
    await page.getByTestId('teacher-nav-classes').click();
    await expect(page.locator('#teacherClassesView')).toBeVisible();
    await expect(page.locator('#classList')).toContainText('Synthetic class '+account.school);
    await page.locator('#classList').getByRole('button',{name:new RegExp('Synthetic class '+account.school)}).click();
    await expect(page.locator('#institutionalClassView')).toBeVisible();
    await expect(page.locator('#institutionalSelectedName')).toHaveText('Synthetic class '+account.school);
    await expect(page.locator('#teacherUnitFilter')).toContainText('Synthetic unit '+account.school);
    await openTeacherClassTab(page,'students');
    await expect(page.locator('#roster')).toContainText('Synthetic '+account.school+' student');
  } else {
    // Teachers leads to the one teacher's own page, which names the class and its students.
    const menu=page.locator('.hm-role-nav');
    await menu.getByRole('link',{name:'Ուսուցիչներ',exact:true}).click();
    await page.getByTestId('school-teacher-row').click();
    await page.waitForURL(url=>/\/school-teacher(?:\.html)?$/.test(url.pathname));
    await expect(page.locator('#teacherClasses')).toContainText('Synthetic class '+account.school);
    await page.locator('#teacherClasses summary').first().click();
    await expect(page.locator('#teacherClasses')).toContainText('Synthetic '+account.school+' student');
    await menu.getByRole('link',{name:'Արդյունքներ',exact:true}).click();
    await page.waitForURL(url=>/\/school-admin(?:\.html)?$/.test(url.pathname)&&url.hash==='#resultsPanel');
    await expect(page.getByRole('heading',{name:'Արդյունքներ',level:1})).toBeVisible();
    await expect(page.locator('#analyticsMessage')).toHaveText('Աշակերտները դեռ աշխատանք չեն ավարտել։');
    await expect(page.locator('#analyticsClassFilter')).toContainText('Synthetic class '+account.school);
  }
}

export async function dashboardScreenshots(page, account, directory) {
  for(const [name,width,height,scale] of [['desktop',1440,1000,1],['phone',390,844,1],['large-text',1440,1000,2]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(scale=>document.documentElement.style.fontSize=(16*scale)+'px',scale);
    await page.screenshot({path:path.join(directory,account.school+'-'+account.role+'-'+name+'.png'),fullPage:true});
  }
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await page.setViewportSize({width:1440,height:1000});
  if(account.role==='teacher') {
    await page.getByTestId('teacher-nav-home').click();
    await expect(page.getByTestId('teacher-home-class-card')).toContainText('Synthetic class '+account.school);
    for(const width of [390,1280])for(const scale of [1,2]) {
      await page.setViewportSize({width,height:width===390?844:1000});
      await page.evaluate(scale=>document.documentElement.style.fontSize=(16*scale)+'px',scale);
      await expect(page.getByTestId('assignment-activity-counts')).toContainText('դասընթացի գրավորներ՝ 0');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
        `Teacher Home overflow at ${width}px/${scale*100}%`);
      await page.screenshot({path:path.join(directory,account.school+'-teacher-home-'+width+'-'+scale*100+'.png'),fullPage:true});
    }
    await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
    await page.setViewportSize({width:1440,height:1000});
  }
}

async function privateDashboardHidden(page,role) {
  for(const id of ({student:['modePanel'],teacher:['dashboardPanel'],school_admin:['overviewPanel','teachersPanel','pupilsPanel','resultsPanel','yearPanel']}[role]))
    await expect(page.locator('#'+id)).toBeHidden();
  await expect.poll(()=>page.locator('body').innerText()).not.toMatch(/Synthetic (school|class) [AB]/);
}

export async function disposeLogoutControl(delayed,companion,stage=()=>{},{timeoutMs=15000}={}) {
  const failures=[];
  for(const [name,cleanup] of [
    ['delayed-control-dispose',()=>delayed?.dispose()],
    ['companion-close',()=>boundedLocalCleanup(()=>companion.close(),{timeoutMs,code:'logout_companion_close_timeout'})]
  ]) {
    stage(name+'-start');
    try {await cleanup();stage(name+'-end');}
    catch(error){stage(name+'-failed');failures.push(error);}
  }
  if(failures.length===1)throw failures[0];
  if(failures.length)throw new AggregateError(failures,'Logout control cleanup failed');
}

export async function dashboardLateLogout(page,account,school,other,backendOrigin) {
  // Hold an actual successful response, then sign out through another real tab.
  // No API response, auth event or dashboard content is fabricated.
  const stage=name=>console.log('LOCAL_LOGOUT_STAGE '+JSON.stringify({role:account.role,stage:name}));
  stage('main-dashboard');
  const target={student:'/index.html',teacher:'/teacher.html',school_admin:'/school-admin'}[account.role];
  const address=new URL(target,page.url()).href;
  await page.goto(address);await dashboardReady(page,account,school,other);
  const companion=await page.context().newPage();
  let delayed,failure;
  const service={student:'get-student-dashboard',teacher:'get-teacher-workspace',school_admin:'get-school-performance-analytics'}[account.role];
  const pattern=backendOrigin+'/functions/v1/'+service;
  try {
    stage('companion-dashboard');
    await companion.goto(address);await dashboardReady(companion,account,school,other);
    await page.waitForLoadState('networkidle');
    delayed=await delayDashboardResponse(page,pattern,{onCleanupStage:stage});
    stage('refresh');
    if(account.role==='student') {
      // Home reads the current unit again when the browser restores the page.
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    } else if(account.role==='school_admin') {
      // Results have no refresh button unless loading failed; choosing a class asks the server again.
      await page.locator('.hm-role-nav').getByRole('link',{name:'Արդյունքներ',exact:true}).click();
      await page.getByText('Ընտրել տարի, առարկա կամ դասարան',{exact:true}).click();
      await page.locator('#analyticsClassFilter').selectOption({index:1});
    } else await page.locator('[data-today-refresh]').click();
    await expect.poll(()=>delayed.status,{timeout:15000}).toBe(200);
    stage('cross-tab-signout');
    await (await visibleSignOut(companion,account.role)).click();
    await privateDashboardHidden(page,account.role);
    stage('delayed-delivery');
    await delayed.finish();
    stage('delayed-delivery-end');
    await page.waitForLoadState('networkidle');
    await privateDashboardHidden(page,account.role);
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))),false);
    stage('private-state-hidden');
  } catch(error){failure=error;} finally {
    stage('cleanup');
    try{await disposeLogoutControl(delayed,companion,stage);}
    catch(error){failure=failure?new AggregateError([failure,error],'Delayed dashboard check and cleanup failed'):error;}
  }
  if(failure)throw failure;
}

export async function dashboardSignedOut(page, role, alreadySignedOut=false) {
  // Student Home stays on Home; staff dashboards navigate to sign-in.
  if(!alreadySignedOut)await (await visibleSignOut(page,role)).click();
  if(role==='student'&&!alreadySignedOut) {
    await expect(page.locator('#publicEntry')).toBeVisible();
    await expect(page.locator('#modePanel')).toBeHidden();
  } else if(!alreadySignedOut)await page.waitForURL('**/account-access');
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))),false);
  // Opening the former private address after sign-out must not show old data.
  const target={student:'/index.html',teacher:'/teacher.html',school_admin:'/school-admin'}[role];
  await page.goto(new URL(target,page.url()).href);
  if(role==='student')await expect(page.locator('#publicEntry')).toBeVisible();
  else if(role==='teacher')await expect(page.locator('#authPanel')).toBeVisible();
  else await expect(page.locator('#denied')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Synthetic (school|class) [AB]/);
}
