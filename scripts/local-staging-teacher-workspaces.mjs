// Original documents, real local Auth and unchanged school services. All data
// belongs to this runner's disposable two-school fixture; no hosted target.
import assert from 'node:assert/strict';
import path from 'node:path';
import {expect} from '@playwright/test';
import {openTeacherNavigation} from './teacher-navigation-qa.mjs';

const teacherContext=s=>({assignmentId:s.assignment,curriculumReleaseId:s.release,unitId:s.unit});
const studentContext=s=>({enrollmentId:s.enrollment,curriculumReleaseId:s.release,unitId:s.unit});
export async function runTeacherWorkspacesJourney({page,fixture,target,check,diagnostics}){
  assert.match(target.backendOrigin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const records=new Map();let current;
  const account=(s,role)=>fixture.accounts.find(a=>a.school===s.label&&a.role===role);
  const foreign=s=>fixture.schools.find(other=>other.label!==s.label);
  const teacherHref=(s,view,extra={})=>target.frontendOrigin+'/teacher.html?'+new URLSearchParams({view,class:s.class,assignment:s.assignment,release:s.release,unit:s.unit,...extra});
  const learnerHref=(s,delivery)=>target.frontendOrigin+'/index.html?'+new URLSearchParams({view:'work',teacherTask:delivery,taskEnrollment:s.enrollment,taskRelease:s.release,taskUnit:s.unit});
  const courseHref=s=>target.frontendOrigin+'/course.html?'+new URLSearchParams({enrollment:s.enrollment,release:s.release,unit:s.unit,tab:'writing',writingTask:s.writingTask});
  const positive=(r,label)=>{assert.equal(r.status,200,label+': '+(r.value?.error??r.status));return r.value;};
  const denied=(r,label)=>assert.ok([403,404].includes(r.status),label+': '+r.status);
  async function call(service,action,context,payload={}){
    return page.evaluate(async({base,key,service,action,context,payload})=>{
      const session=Object.keys(localStorage).filter(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')).map(k=>JSON.parse(localStorage.getItem(k))).find(v=>v?.access_token);
      if(!session)throw Error('owned_local_session_required');
      const response=await fetch(base+'/functions/v1/'+service,{method:'POST',redirect:'error',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,context,payload})});
      return{status:response.status,value:await response.json()};
    },{base:target.backendOrigin,key:fixture.anonKey,service,action,context,payload});
  }
  async function signin(actor){
    current=actor;await page.goto(target.frontendOrigin+'/account-access');
    await page.locator('#loginEmail').fill(actor.email);await page.locator('#loginPassword').fill(actor.password);
    await page.locator('#loginForm button[type=submit]').click();
    await page.waitForURL(target.frontendOrigin+(actor.role==='teacher'?'/teacher.html':'/index.html'));
    await expect(page.locator(actor.role==='teacher'?'#dashboardPanel':'#multiSubjectHome')).toBeVisible();
  }
  async function signout(){
    if(current.role==='teacher'){
      const signout=page.getByTestId('teacher-nav-signout').filter({visible:true});
      if(await signout.count()===0)await page.getByTestId('teacher-nav-more').filter({visible:true}).click();
      await signout.click();await page.waitForURL(target.frontendOrigin+'/account-access');
    }else{
      await page.getByRole('button',{name:'Դուրս գալ',exact:true}).click();await expect(page.locator('#publicEntry')).toBeVisible();
    }
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))),false);
  }
  const screenshot=name=>page.screenshot({path:path.join(fixture.screenshotDir,name+'.png'),fullPage:true});
  async function nativeView(s,view){
    await openTeacherNavigation(page,view);
    const picker=page.locator('[data-review-class]:visible');
    await expect(picker).toBeVisible();await expect(picker).toBeEnabled();
    const value=await picker.locator('option').filter({hasText:'Synthetic class '+s.label}).getAttribute('value');
    if((await picker.inputValue())!==value)await picker.selectOption(value);
    await expect(page).toHaveURL(new RegExp('view='+view));
  }
  try{
    for(const s of fixture.schools){
      await signin(account(s,'teacher'));
      await nativeView(s,'tasks');await expect(page.locator('[data-drafts-new]')).toBeVisible();
      await expect(page.locator('[data-review-context]')).toContainText('Synthetic class '+s.label);
      await page.locator('[data-drafts-new]').click();
      const title='Synthetic '+s.label+' teacher workspace task';
      await page.locator('[data-field=title]').fill(title);
      await page.locator('[data-field=instructions]').fill('Read the fictional source and explain your answer.');
      await page.locator('[data-field=text]').fill('A fictional classroom has a green reading corner.');
      await page.locator('[data-editor-save]').click();await expect(page.locator('[data-editor-message]')).toContainText('Սևագիրը պահպանված է');
      await page.reload();await page.locator('[data-drafts-open]').click();await expect(page.locator('[data-field=title]')).toHaveValue(title);
      await page.locator('[data-editor-prepare]').click();await expect(page.locator('[data-send-confirm]')).toBeEnabled();
      await page.locator('[name=customAudience][value=selected]').check();await page.locator('[data-send-recipient="'+s.enrollment+'"]').check();
      await page.locator('[data-send-confirm]').click();await expect(page.locator('[data-send-status]')).toContainText('Ուղարկումը գրանցված է');
      const deliveries=positive(await call('manage-teacher-task-review','deliveries',teacherContext(s),{offset:0}),'saved native custom delivery').entries;
      assert.equal(deliveries.length,1);assert.equal(deliveries[0].recipientCount,1);assert.equal(deliveries[0].submissionCount,0);
      records.set(s.label,{customId:deliveries[0].id,title});
      await nativeView(s,'sent');await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);await expect(page.getByTestId('sent-custom-item')).toContainText(title);
      await page.locator('[data-sent-open=custom]').click();await expect(page.locator('[data-tr-body]')).toContainText(title);
      await page.locator('[data-sent-back]').click();
      denied(await call('manage-teacher-task-review','deliveries',teacherContext(foreign(s)),{offset:0}),'foreign school sent tasks');
      denied(await call('manage-teacher-task-drafts','list',teacherContext(foreign(s)),{offset:0}),'foreign school saved drafts');
      check(s.label+' teacher: native My tasks save/reload, selected-recipient send, Sent record and foreign-context refusal');
      await nativeView(s,'assign');await expect(page.locator('[data-assignment-kind]')).toHaveCount(3);
      await page.locator('[data-assignment-kind=course]').click();await page.locator('[data-assignment-continue]').click();
      await page.locator('[data-wa-task="'+s.writingTask+'"]').click();await page.locator('[data-wa-recipients]').click();
      await page.locator('[name=writingAudience][value=selected]').check();await page.locator('[data-wa-recipient="'+s.enrollment+'"]').check();
      await page.locator('[data-wa-send]').click();await expect(page.locator('[data-wa-step]')).toContainText('Հաստատում');
      await nativeView(s,'sent');await expect(page.getByTestId('sent-course-item')).toHaveCount(1);await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);
      await expect(page.getByTestId('sent-material-item')).toHaveCount(0);
      if(s.label==='A')await screenshot('A-teacher-sent-two-work-types');
      check(s.label+' teacher: native Assign course delivery; independently loaded course/custom Sent groups');await signout();
    }
    for(const s of fixture.schools){
      await signin(account(s,'student'));const record=records.get(s.label);
      await page.goto(learnerHref(s,record.customId));await expect(page.locator('[data-task-text]')).toBeVisible();
      await page.locator('[data-task-text]').fill('Synthetic '+s.label+' response about the fictional reading corner.');
      await page.locator('[data-task-submit]').click();await expect(page.locator('[data-task-text]')).toHaveCount(0);
      await page.goto(courseHref(s));await page.locator('[data-writing-text]').fill('Synthetic '+s.label+' describes a fictional green chair in the classroom.');
      await page.locator('[data-writing-submit]').click();await expect(page.locator('[data-writing-text]')).toHaveCount(0);
      denied(await call('manage-teacher-task-student-work','open',studentContext(s),{id:records.get(foreign(s).label).customId}),'foreign custom task');
      check(s.label+' student: native custom and course submissions; foreign task refused');await signout();
    }
    for(const s of fixture.schools){
      await signin(account(s,'teacher'));await openTeacherNavigation(page,'review');
      await expect(page.locator('[data-today-list] [data-today-open]')).toHaveCount(1);
      await expect(page.locator('[data-today-list]')).not.toContainText(records.get(s.label).title);
      check(s.label+' teacher: all-class Review contains pending course writing only');
      await page.goto(teacherHref(s,'sent'));
      await expect(page.getByTestId('sent-custom-item')).toContainText('1 ներկայացրած աշակերտ');
      await page.locator('[data-sent-review=custom]').click();await expect(page).toHaveURL(/taskKind=custom/);
      await page.locator('[data-tr-open]').click();await expect(page.locator('[data-tr-body]')).toContainText('Synthetic '+s.label+' response');
      await page.locator('[data-tr-feedback]').fill('Synthetic '+s.label+' feedback: the fictional example is clear.');
      await page.locator('[data-tr-save]').click();await expect(page.locator('[data-tr-status]')).toContainText('Սևագիրը պահպանված է');
      await page.locator('[data-tr-publish=reviewed]').click();await expect(page.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');
      await page.locator('[data-tr-back]').click();await page.locator('[data-tr-filter=reviewed]').click();await expect(page.locator('[data-tr-open]')).toHaveCount(1);
      denied(await call('manage-teacher-task-review','queue',teacherContext(foreign(s)),{state:'reviewed',offset:0}),'foreign custom review');
      check(s.label+' teacher: Sent-to-scoped custom Review, saved feedback, publication and reviewed filter');
      await page.goto(teacherHref(s,'sent'));await page.locator('[data-sent-review=course]').click();
      await page.locator('[data-writing-open]').click();await page.locator('[data-writing-feedback]').fill('Synthetic '+s.label+': add one more explanation.');
      await page.locator('[data-writing-return]').click();await expect(page.locator('[data-writing-message]')).toContainText('վերադարձվել');
      if(s.label==='A'){
        await page.goto(teacherHref(s,'sent'));await page.setViewportSize({width:390,height:900});
        await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});await page.evaluate(()=>document.fonts.ready);
        await expect(page.getByTestId('sent-custom-item')).toBeVisible();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        await screenshot('A-teacher-sent-phone-200');await page.evaluate(()=>{document.documentElement.style.fontSize='';});await page.setViewportSize({width:1280,height:900});
      }
      check(s.label+' teacher: Sent-to-scoped course Review and native return for revision');await signout();
    }
    for(const s of fixture.schools){
      await signin(account(s,'student'));await page.goto(learnerHref(s,records.get(s.label).customId));
      await expect(page.locator('[data-task-feedback]')).toContainText('Synthetic '+s.label+' feedback');
      await page.goto(courseHref(s));await expect(page.locator('[data-writing-latest-feedback]')).toContainText('Synthetic '+s.label);
      await expect(page.locator('[data-writing-text]')).toBeVisible();
      check(s.label+' student: own published custom feedback and returned course work visible');await signout();
    }
    assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'unexpected teacher workspace script or service errors');
  }catch(error){
    await screenshot('teacher-workspaces-failure').catch(()=>{});
    let message=String(error.stack??error)+' '+JSON.stringify(diagnostics.slice(-40));
    for(const secret of [...fixture.accounts.flatMap(a=>[a.email,a.password]),fixture.anonKey].filter(Boolean))message=message.replaceAll(secret,'[local-secret]');
    throw Error(message);
  }
}
