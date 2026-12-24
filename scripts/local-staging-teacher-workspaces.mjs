// Original documents, real local Auth and unchanged school services. All data
// belongs to this runner's disposable two-school fixture; no hosted target.
import assert from 'node:assert/strict';
import path from 'node:path';
import {expect} from '@playwright/test';
import {openTeacherNavigation} from './teacher-navigation-qa.mjs';

const teacherContext=s=>({assignmentId:s.assignment,curriculumReleaseId:s.release,unitId:s.unit});
const studentContext=s=>({enrollmentId:s.enrollment,curriculumReleaseId:s.release,unitId:s.unit});
export async function restoreTeacherWorkspaceDesktop(page){
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.setViewportSize({width:1280,height:900});
  // setViewportSize can resolve before the native resize listener changes the
  // shell. Settle its desktop controls before signout chooses a visible target.
  await expect(page.getByTestId('teacher-nav-more')).toBeHidden();
  await expect(page.getByTestId('teacher-nav-signout')).toBeVisible();
}
export async function runTeacherWorkspacesJourney({page,fixture,target,check,diagnostics,openCompanion}){
  assert.match(target.backendOrigin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const records=new Map();let current;
  const account=(s,kind)=>fixture.accounts.find(a=>a.school===s.label&&a.case===kind);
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
  // Observe the actual browser mutation, then retry its exact request over the
  // real authenticated transport. No service response is mocked or fulfilled.
  async function mutation(service,action,selector,{repeatClick=false}={}){
    const matches=request=>request.url()===target.backendOrigin+'/functions/v1/'+service&&request.method()==='POST'&&request.postDataJSON()?.action===action;
    const waiting=page.waitForResponse(response=>matches(response.request()));
    if(repeatClick)await page.locator(selector).evaluate(button=>{button.click();button.click();});
    else await page.locator(selector).click();
    const response=await waiting,body=response.request().postDataJSON();
    const value=positive({status:response.status(),value:await response.json()},'native '+action);
    return{service,...body,value};
  }
  async function replay(request,label){
    const value=positive(await call(request.service,request.action,request.context,request.payload),label);
    assert.deepEqual(value.receipt??value.delivery,request.value.receipt??request.value.delivery,label+' stable receipt');
    return value;
  }
  async function openStudent(s){
    const record=records.get(s.label);
    const data=positive(await call('manage-teacher-task-student-work','open',studentContext(s),{id:record.customId}),'own custom item');
    assert.equal(data.assignment.id,record.customId);assert.equal(data.assignment.definition.title,record.title);
    return data;
  }
  async function privateTableDenied(){
    const result=await page.evaluate(async({base,key})=>{
      const session=Object.keys(localStorage).filter(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')).map(k=>JSON.parse(localStorage.getItem(k))).find(v=>v?.access_token);
      const response=await fetch(base+'/rest/v1/teacher_task_review_drafts?select=*',{redirect:'error',headers:{apikey:key,Authorization:'Bearer '+session.access_token}});
      return{status:response.status,value:await response.json()};
    },{base:target.backendOrigin,key:fixture.anonKey});
    denied(result,'direct private review draft table');
  }
  async function enter(actor,actorPage=page){
    await actorPage.goto(target.frontendOrigin+'/account-access');
    await actorPage.locator('#loginEmail').fill(actor.email);await actorPage.locator('#loginPassword').fill(actor.password);
    await actorPage.locator('#loginForm button[type=submit]').click();
    await actorPage.waitForURL(target.frontendOrigin+(actor.role==='teacher'?'/teacher.html':'/index.html'));
    await expect(actorPage.locator(actor.role==='teacher'?'#dashboardPanel':'#multiSubjectHome')).toBeVisible();
  }
  // Student Home names the news in one line; its link opens My work, whose card lists the exact items.
  const newsLine=studentPage=>studentPage.locator('[data-activity-line]');
  const feedbackCount=async studentPage=>[...(await newsLine(studentPage).textContent()).matchAll(/(\d+)\+? (?:վերադարձված|ստուգված)/g)].reduce((sum,match)=>sum+Number(match[1]),0);
  async function openNewsItem(studentPage,title,show){
    await newsLine(studentPage).click();await studentPage.waitForURL(url=>url.searchParams.get('view')==='work'&&url.searchParams.get('show')===show);
    const card=studentPage.getByTestId('assignment-activity');await card.locator('[data-activity-details] summary').click();
    await card.getByRole('link',{name:title,exact:true}).click();
  }
  async function signin(actor){current=actor;await enter(actor);}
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
  const screenshot=(name,actorPage=page)=>actorPage.screenshot({path:path.join(fixture.screenshotDir,name+'.png'),fullPage:true});
  async function nativeView(s,view){
    await openTeacherNavigation(page,view);
    // Review tucks its selectors into a filter; Assignments keeps them open.
    const filter=page.getByTestId('teacher-review-filter').filter({visible:true});
    if(await filter.count()&&await filter.getAttribute('open')===null)await filter.locator('summary').click();
    const picker=page.locator('[data-review-class]:visible');
    await expect(picker).toBeVisible();await expect(picker).toBeEnabled();
    const value=await picker.locator('option').filter({hasText:'Synthetic class '+s.label}).getAttribute('value');
    if((await picker.inputValue())!==value)await picker.selectOption(value);
    const tab={tasks:'drafts',sent:'sent',assign:'assign'}[view];
    await expect(page).toHaveURL(url=>url.searchParams.get('view')===(tab?'assignments':view)&&(!tab||url.searchParams.get('tab')===tab));
  }
  try{
    for(const s of fixture.schools){
      await signin(account(s,'teacher'));
      const observer=await openCompanion();await enter(account(s,'student'),observer.page);
      await expect(newsLine(observer.page)).toBeHidden();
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
      const sent=await mutation('manage-teacher-task-delivery','assign','[data-send-confirm]',{repeatClick:true});
      await expect(page.locator('[data-send-status]')).toContainText('Ուղարկումը գրանցված է');
      await replay(sent,'duplicate send retry');
      const deliveries=positive(await call('manage-teacher-task-review','deliveries',teacherContext(s),{offset:0}),'saved native custom delivery').entries;
      assert.equal(deliveries.length,1);assert.equal(deliveries[0].recipientCount,1);assert.equal(deliveries[0].submissionCount,0);
      records.set(s.label,{customId:deliveries[0].id,title,sent});
      await nativeView(s,'sent');await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);await expect(page.getByTestId('sent-custom-item')).toContainText(title);
      await page.locator('[data-sent-open=custom]').click();await expect(page.locator('[data-tr-body]')).toContainText(title);
      await page.locator('[data-sent-back]').click();
      denied(await call('manage-teacher-task-review','deliveries',teacherContext(foreign(s)),{offset:0}),'foreign school sent tasks');
      denied(await call('manage-teacher-task-drafts','list',teacherContext(foreign(s)),{offset:0}),'foreign school saved drafts');
      check(s.label+' teacher: native Assignments draft save/reload, repeated-click selected send, exact retry, Sent and foreign-context refusal');
      await nativeView(s,'assign');await expect(page.locator('[data-assignment-kind]')).toHaveCount(3);
      await page.locator('[data-assignment-kind=course]').click();await page.locator('[data-assignment-continue]').click();
      await page.locator('[data-wa-task="'+s.writingTask+'"]').click();await page.locator('[data-wa-recipients]').click();
      await page.locator('[name=writingAudience][value=selected]').check();await page.locator('[data-wa-recipient="'+s.enrollment+'"]').check();
      await page.locator('[data-wa-send]').click();await expect(page.locator('[data-wa-step]')).toContainText('Հաստատում');
      await nativeView(s,'sent');await expect(page.getByTestId('sent-course-item')).toHaveCount(1);await expect(page.getByTestId('sent-custom-item')).toHaveCount(1);
      await expect(page.getByTestId('sent-material-item')).toHaveCount(0);
      if(s.label==='A')await screenshot('A-teacher-sent-two-work-types');
      await observer.page.bringToFront();
      await expect(newsLine(observer.page)).toContainText('2 կատարելու',{timeout:40000});
      if(s.label==='A')await screenshot('A-student-new-assignments-activity',observer.page);
      await openNewsItem(observer.page,title,'todo');
      await expect(observer.page.getByRole('heading',{name:title,exact:true})).toBeVisible();
      check(s.label+' paired sessions: already-open student discovers new course/custom assignments automatically and follows the exact assigned item');
      await observer.page.getByRole('button',{name:'Դուրս գալ',exact:true}).click();
      await expect(observer.page.locator('#publicEntry')).toBeVisible();await observer.close();
      check(s.label+' teacher: native Assign course delivery; independently loaded course/custom Sent groups');await signout();
    }
    for(const s of fixture.schools){
      await signin(account(s,'peer'));const record=records.get(s.label);
      const inbox=positive(await call('manage-teacher-task-student-work','inbox',{},{}),'unselected classmate inbox');
      assert.deepEqual(inbox.assignments,[]);
      denied(await call('manage-teacher-task-student-work','open',{...studentContext(s),enrollmentId:s.unselectedEnrollment},{id:record.customId}),'unselected classmate custom item');
      denied(await call('manage-teacher-task-student-work','open',studentContext(s),{id:record.customId}),'spoofed selected enrollment');
      await privateTableDenied();
      check(s.label+' unselected classmate: task absent, own/spoofed enrollment refused, direct private draft table refused');await signout();
    }
    for(const s of fixture.schools){
      const observer=await openCompanion();
      await enter(account(s,'teacher'),observer.page);
      await expect(observer.page.locator('[data-activity-counts]')).toContainText('0 աշխատանք է սպասում');
      await signin(account(s,'student'));const record=records.get(s.label);
      await page.goto(target.frontendOrigin+'/index.html?view=home');
      await expect(newsLine(page)).toContainText('2 կատարելու');
      await openNewsItem(page,record.title,'todo');
      await expect(page.getByRole('heading',{name:record.title,exact:true})).toBeVisible();
      await expect(page.locator('[data-work-filter="todo"]')).toHaveAttribute('aria-pressed','true');
      check(s.label+' student: real activity summary combines assigned types and its link finds exact source/enrollment');
      await page.goto(learnerHref(s,record.customId));await expect(page.locator('[data-task-text]')).toBeVisible();
      await page.locator('[data-task-text]').fill('Synthetic '+s.label+' response about the fictional reading corner.');
      record.first=await mutation('manage-teacher-task-student-work','submit','[data-task-submit]',{repeatClick:true});
      await expect(page.locator('[data-task-text]')).toHaveCount(0);
      assert.equal(record.first.value.work.submissions.length,1);await replay(record.first,'duplicate first submission');
      assert.equal((await call(record.first.service,'submit',studentContext(s),{...record.first.payload,requestId:crypto.randomUUID()})).status,409,'new nonce cannot duplicate locked submission');
      await page.goto(courseHref(s));await page.locator('[data-writing-text]').fill('Synthetic '+s.label+' describes a fictional green chair in the classroom.');
      await page.locator('[data-writing-submit]').click();await expect(page.locator('[data-writing-text]')).toHaveCount(0);
      // This document stays open across both other-person mutations. Returning
      // focus triggers its real read; no reload/manual refresh or API shortcut.
      await observer.page.bringToFront();
      await expect(observer.page.locator('[data-activity-counts]')).toContainText('դասընթացի գրավորներ՝ 1 · ձեր կազմած աշխատանքներ՝ 1',{timeout:40000});
      await observer.page.locator('[data-activity-details] summary').click();
      if(s.label==='A')await screenshot('A-teacher-new-submissions-activity',observer.page);
      await observer.page.getByRole('link',{name:record.title,exact:true}).click();
      await expect(observer.page.locator('[data-tr-body]')).toContainText(record.first.payload.content.text);
      check(s.label+' paired sessions: already-open teacher discovers other-context submissions automatically and links to exact current answer');
      await observer.page.getByTestId('teacher-nav-signout').filter({visible:true}).click();
      await observer.page.waitForURL(target.frontendOrigin+'/account-access');await observer.close();
      denied(await call('manage-teacher-task-student-work','open',studentContext(s),{id:records.get(foreign(s).label).customId}),'foreign custom task');
      check(s.label+' student: native custom/course submissions, repeated click/exact retry produce one submission; foreign task refused');await signout();
    }
    for(const s of fixture.schools){
      await signin(account(s,'teacher'));await openTeacherNavigation(page,'review');
      await expect(page.getByTestId('teacher-nav-review-count').filter({visible:true})).toHaveText('2');
      await expect(page.locator('[data-activity-details] summary')).toHaveText('Ձեր կազմած աշխատանքներ՝ 1 սպասում է ստուգման');
      await page.locator('[data-activity-details] summary').click();
      await page.getByRole('link',{name:records.get(s.label).title,exact:true}).click();
      await expect(page.locator('[data-tr-feedback]')).toBeVisible();
      assert.equal(new URL(page.url()).searchParams.get('taskKind'),'custom');
      assert.equal(new URL(page.url()).searchParams.get('unit'),s.unit);
      check(s.label+' teacher: shared pending summary includes both types and opens exact custom review directly');
      await openTeacherNavigation(page,'review');
      await expect(page.locator('[data-today-list] [data-today-open]')).toHaveCount(1);
      await expect(page.locator('[data-today-list]')).not.toContainText(records.get(s.label).title);
      check(s.label+' teacher: retained course-writing pane stays scoped; shared summary includes custom submissions');
      await page.goto(teacherHref(s,'sent'));
      await expect(page.getByTestId('sent-custom-item')).toContainText('1 ներկայացրած աշակերտ');
      await page.locator('[data-sent-review=custom]').click();await expect(page).toHaveURL(/taskKind=custom/);
      await page.locator('[data-tr-open]').click();await expect(page.locator('[data-tr-body]')).toContainText('Synthetic '+s.label+' response');
      await page.locator('[data-tr-feedback]').fill('Synthetic '+s.label+' correction: add evidence from the fictional reading corner.');
      const record=records.get(s.label);
      record.returned=await mutation('manage-teacher-task-review','publish','[data-tr-publish=returned]',{repeatClick:true});
      await expect(page.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');
      await replay(record.returned,'duplicate return publication');
      await page.locator('[data-tr-back]').click();await page.locator('[data-tr-filter=returned]').click();await expect(page.locator('[data-tr-open]')).toHaveCount(1);
      denied(await call('manage-teacher-task-review','queue',teacherContext(foreign(s)),{state:'returned',offset:0}),'foreign custom review');
      denied(await call('manage-teacher-task-review','open',teacherContext(s),{submissionId:records.get(foreign(s).label).first.value.receipt.id}),'foreign school submission');
      check(s.label+' teacher: Sent-to-scoped custom Review, return publication/exact retry and returned filter');
      await page.goto(teacherHref(s,'sent'));await page.locator('[data-sent-review=course]').click();
      await page.locator('[data-writing-open]').click();await page.locator('[data-writing-feedback]').fill('Synthetic '+s.label+': add one more explanation.');
      await page.locator('[data-writing-return]').click();await expect(page.locator('[data-writing-message]')).toContainText('վերադարձվել');
      if(s.label==='A'){
        await page.goto(teacherHref(s,'sent'));await page.setViewportSize({width:390,height:900});
        await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});await page.evaluate(()=>document.fonts.ready);
        await expect(page.getByTestId('sent-custom-item')).toBeVisible();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        await screenshot('A-teacher-sent-phone-200');await restoreTeacherWorkspaceDesktop(page);
      }
      check(s.label+' teacher: Sent-to-scoped course Review and native return for revision');await signout();
    }
    for(const s of fixture.schools){
      const record=records.get(s.label);await signin(account(s,'student'));await page.goto(learnerHref(s,record.customId));
      await expect(page.locator('[data-task-feedback]')).toContainText('Synthetic '+s.label+' correction');
      await expect(page.locator('[data-task-text]')).toBeVisible();
      await page.locator('[data-task-text]').fill('Synthetic '+s.label+' private revision not yet submitted.');
      await page.locator('[data-task-save]').click();await expect(page.locator('[data-task-status]')).toContainText('Սևագիրը պահպանված է');
      const draft=await openStudent(s);assert.equal(draft.work.submissions.length,1);assert.equal(draft.work.state,'returned');
      record.privateRevision=draft.work.content.text;
      check(s.label+' student: same returned item retains original answer/feedback and saves private revision');await signout();
    }
    for(const s of fixture.schools){
      const record=records.get(s.label);await signin(account(s,'teacher'));
      const prior=positive(await call('manage-teacher-task-review','open',teacherContext(s),{submissionId:record.first.value.receipt.id}),'original submission during private revision');
      assert.equal(prior.submission.content.text,record.first.payload.content.text);assert.equal(prior.submission.editable,false);
      assert.equal(JSON.stringify(prior).includes(record.privateRevision),false);
      check(s.label+' teacher: saved student revision remains private and original submission is immutable');await signout();
    }
    for(const s of fixture.schools){
      const record=records.get(s.label);await signin(account(s,'student'));await page.goto(learnerHref(s,record.customId));
      await expect(page.locator('[data-task-text]')).toHaveValue(record.privateRevision);
      await page.locator('[data-task-text]').fill('Synthetic '+s.label+' revised answer with evidence from the fictional reading corner.');
      record.second=await mutation('manage-teacher-task-student-work','submit','[data-task-submit]',{repeatClick:true});
      await expect(page.locator('[data-task-text]')).toHaveCount(0);
      assert.notEqual(record.second.value.receipt.id,record.first.value.receipt.id);
      assert.equal(record.second.value.work.submissions.length,2);await replay(record.second,'duplicate resubmission');
      const late=await replay(record.first,'late original submission retry');
      assert.equal(late.work.state,'submitted');assert.equal(late.work.submissions.length,2);
      assert.equal(late.work.submissions.at(-1).id,record.second.value.receipt.id);
      check(s.label+' student: reload restores revision, resubmit creates second immutable answer; duplicate/late retries preserve latest work');await signout();
    }
    for(const s of fixture.schools){
      const record=records.get(s.label);await signin(account(s,'teacher'));await page.goto(teacherHref(s,'sent'));
      await expect(page.getByTestId('sent-custom-item')).toContainText('1 ներկայացրած աշակերտ');
      await page.locator('[data-sent-review=custom]').click();await page.locator('[data-tr-open]').click();
      await expect(page.locator('[data-tr-body]')).toContainText(record.second.payload.content.text);
      const opened=positive(await call('manage-teacher-task-review','open',teacherContext(s),{submissionId:record.second.value.receipt.id}),'resubmitted teacher item');
      assert.equal(opened.submission.deliveryId,record.customId);assert.equal(opened.submission.history.length,2);
      assert.deepEqual(opened.submission.history.map(h=>h.id),[record.first.value.receipt.id,record.second.value.receipt.id]);
      record.privateFeedback='Synthetic '+s.label+' final feedback: the revised fictional evidence is clear.';
      await page.locator('[data-tr-feedback]').fill(record.privateFeedback);
      await page.locator('[data-tr-save]').click();await expect(page.locator('[data-tr-status]')).toContainText('Սևագիրը պահպանված է');
      check(s.label+' teacher: same delivery has two versions but one submitted student; final feedback saved privately');await signout();
    }
    for(const s of fixture.schools){
      const record=records.get(s.label);await signin(account(s,'student'));await page.goto(learnerHref(s,record.customId));
      await expect(page.locator('[data-task-title]')).toHaveText(record.title);
      await expect(page.locator('[data-task-text]')).toHaveCount(0);
      const learner=await openStudent(s);assert.equal(learner.work.state,'submitted');
      assert.equal(learner.work.submissions.length,2);assert.deepEqual(learner.work.submissions[1].reviews,[]);
      assert.equal(JSON.stringify(learner).includes(record.privateFeedback),false);
      await expect(page.locator('body')).not.toContainText(record.privateFeedback);await privateTableDenied();
      check(s.label+' student: teacher final draft absent from page/API and direct PostgREST access refused');await signout();
    }
    for(const s of fixture.schools){
      const observer=await openCompanion();await enter(account(s,'student'),observer.page);
      await expect.poll(()=>feedbackCount(observer.page)).toBe(1);
      const record=records.get(s.label);await signin(account(s,'teacher'));await page.goto(teacherHref(s,'sent'));
      await page.locator('[data-sent-review=custom]').click();await page.locator('[data-tr-open]').click();
      await expect(page.locator('[data-tr-feedback]')).toHaveValue(record.privateFeedback);
      record.reviewed=await mutation('manage-teacher-task-review','publish','[data-tr-publish=reviewed]',{repeatClick:true});
      await expect(page.locator('[data-tr-status]')).toContainText('Հրապարակումը հաստատված է');await replay(record.reviewed,'duplicate final publication');
      await observer.page.bringToFront();
      await expect.poll(()=>feedbackCount(observer.page),{timeout:40000}).toBe(2);
      if(s.label==='A')await screenshot('A-student-published-feedback-activity',observer.page);
      await openNewsItem(observer.page,record.title,'returned');
      await expect(observer.page.locator('[data-work-filter="returned"]')).toHaveAttribute('aria-pressed','true');
      await expect(observer.page.getByRole('heading',{name:record.title,exact:true})).toBeVisible();
      check(s.label+' paired sessions: already-open student discovers published feedback automatically and its link finds the reviewed item');
      await observer.page.getByRole('button',{name:'Դուրս գալ',exact:true}).click();
      await expect(observer.page.locator('#publicEntry')).toBeVisible();await observer.close();
      const late=await replay(record.returned,'late prior return retry');assert.equal(late.submission.state,'reviewed');
      assert.equal((await call('manage-teacher-task-review','save',teacherContext(s),{submissionId:record.first.value.receipt.id,expectedRevision:record.returned.payload.expectedRevision,review:{...record.returned.payload.review,feedback:'Stale original review overwrite'}})).status,409,'old submission review cannot overwrite latest result');
      await page.locator('[data-tr-back]').click();await page.locator('[data-tr-filter=reviewed]').click();await expect(page.locator('[data-tr-open]')).toHaveCount(1);
      check(s.label+' teacher: saved final feedback publishes once, late return retry does not undo Reviewed, old submission locked');await signout();
    }
    for(const s of fixture.schools){
      const record=records.get(s.label);await signin(account(s,'student'));await page.goto(learnerHref(s,record.customId));
      await expect(page.locator('[data-task-feedback]')).toContainText(record.privateFeedback);
      await expect(page.locator('[data-task-text]')).toHaveCount(0);
      const learner=await openStudent(s);assert.equal(learner.work.state,'reviewed');
      assert.deepEqual(learner.work.submissions.map(sub=>sub.reviews.map(r=>r.review.decision)),[['returned'],['reviewed']]);
      assert.equal(learner.work.submissions[0].content.text,record.first.payload.content.text);
      assert.equal(learner.work.submissions[1].content.text,record.second.payload.content.text);
      await page.goto(courseHref(s));await expect(page.locator('[data-writing-latest-feedback]')).toContainText('Synthetic '+s.label);
      await expect(page.locator('[data-writing-text]')).toBeVisible();
      check(s.label+' student: same Reviewed item shows published final feedback, immutable original/correction/revision history; course return preserved');await signout();
    }
    assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'unexpected teacher workspace script or service errors');
  }catch(error){
    await screenshot('teacher-workspaces-failure').catch(()=>{});
    const failures=diagnostics.filter(d=>d.pageError||d.status>=500);
    let message=String(error.stack??error)+' '+JSON.stringify({firstFailures:failures.slice(0,8),recent:diagnostics.slice(-20)});
    for(const secret of [...fixture.accounts.flatMap(a=>[a.email,a.password]),fixture.anonKey].filter(Boolean))message=message.replaceAll(secret,'[local-secret]');
    throw Error(message);
  }
}
