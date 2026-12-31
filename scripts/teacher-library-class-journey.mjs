// Extra native checks for the approved teacher Library/class layout. The
// caller owns the real local stack and supplies fictional identities only.
import assert from 'node:assert/strict';
import path from 'node:path';
import {expect} from '@playwright/test';
import {openTeacherClassTab,openTeacherClassMore,confirmTeacherClassAction} from './teacher-class-qa.mjs';

export async function runTeacherLibraryClassExtensions({page,fixture,target,check,diagnostics}) {
  const account=(s,kind)=>fixture.accounts.find(a=>a.school===s.label&&a.case===kind);
  const scope=s=>({assignmentId:s.assignment,curriculumReleaseId:s.release,unitId:s.unit});
  const inviteScope=s=>({schoolId:s.school,classId:s.class,assignmentId:s.assignment});
  const library=s=>target.frontendOrigin+'/teacher.html?'+new URLSearchParams({view:'library',assignment:s.assignment,release:s.release,unit:s.unit});
  const classroom=s=>target.frontendOrigin+'/teacher.html?'+new URLSearchParams({view:'class',class:s.class,assignment:s.assignment,release:s.release,unit:s.unit});
  const positive=(r,label)=>{assert.equal(r.status,200,label+': '+(r.value?.error??r.status));return r.value;};
  const denied=(r,label)=>assert.ok([403,404].includes(r.status),label+': '+r.status);
  async function signin(a){
    await page.goto(target.frontendOrigin+'/account-access');
    await page.locator('#loginEmail').fill(a.email);await page.locator('#loginPassword').fill(a.password);
    await page.locator('#loginForm button[type=submit]').click();
    await page.waitForURL(target.frontendOrigin+(a.role==='teacher'?'/teacher.html':'/index.html'));
    await expect(page.getByRole('button',{name:'Դուրս գալ',exact:true})).toBeVisible();
  }
  async function signout(role){
    await page.goto(target.frontendOrigin+(role==='teacher'?'/teacher.html':'/index.html'));
    await page.getByRole('button',{name:'Դուրս գալ',exact:true}).click();
    if(role==='teacher')await page.waitForURL(target.frontendOrigin+'/account-access');
    else await expect(page.locator('#publicEntry')).toBeVisible();
  }
  async function call(service,body){
    return page.evaluate(async({origin,key,service,body})=>{
      const session=Object.keys(localStorage).filter(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')).map(k=>JSON.parse(localStorage.getItem(k))).find(v=>v?.access_token);
      if(!session)throw Error('real_local_session_required');
      const r=await fetch(origin+'/functions/v1/'+service,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error'});
      return{status:r.status,value:await r.json()};
    },{origin:target.backendOrigin,key:fixture.anonKey,service,body});
  }
  const resource=(action,context,payload={})=>call('manage-supplementary-resources',{action,context,payload});
  const classRead=s=>call('get-teacher-dashboard',{readMode:'class',classId:s.class,assignmentId:s.assignment});
  const invite=(s,action,payload={})=>call('manage-student-invitation',{action,...inviteScope(s),...payload});
  async function latestLink(s){return positive(await resource('list',scope(s)),'link list').materials.find(m=>m.definition.format==='link');}
  async function sentHistory(){
    await openTeacherClassTab(page,'assignments');
    const sent=page.getByTestId('teacher-sent-overview');await expect(sent).toBeVisible();
    // One live class assignment and one canceled selected assignment are
    // intentionally separate reads; this is not a two-row current list.
    for(const state of ['current','history']){
      const button=sent.locator('[data-sent-state="'+state+'"]');
      if(await button.getAttribute('aria-pressed')!=='true')await button.click();
      await expect(page.getByTestId('sent-material-loaded')).toHaveText('Բեռնված ուղարկումներ՝ 1');
      const item=sent.getByTestId('sent-material-item');await expect(item).toHaveCount(1);
      if(state==='history')await expect(item).toContainText('Չեղարկված է');
      else await expect(item).not.toContainText('Չեղարկված է');
    }
  }
  try{
    for(const s of fixture.schools){
      const student=account(s,'student'),teacher=account(s,'teacher'),other=fixture.schools.find(o=>o.label!==s.label);
      await signin(teacher);await page.goto(library(s));
      await expect(page.locator('#teacherPageTitle')).toHaveText('Նյութերի գրադարան');
      await page.locator('[data-resource-new]').click();
      await page.locator('[name=format]').selectOption('link');
      // example.com is a reserved documentation domain accepted by the real URL
      // validator. The guarded browser never follows this synthetic link.
      await page.locator('[name=url]').fill('https://example.com/owned-local/'+s.label);
      await page.locator('[name=title]').fill('Synthetic '+s.label+' versioned reading');
      await page.locator('[name=sourceReference]').fill('Fictional local link; never opened');
      await page.locator('[name=rightsConfirmed]').check();await page.locator('[name=assessmentSafe]').check();
      await page.locator('[name=intent][value=draft]').click();
      await expect(page.locator('[data-resource-compose-status]')).toContainText('պահպանված');
      const v1=await latestLink(s);assert.equal(v1.version,1);assert.equal(v1.status,'draft');
      await page.reload();await page.locator('[data-resource-edit="'+v1.id+'"]').click();
      await expect(page.locator('[name=title]')).toHaveValue(v1.definition.title);
      await page.locator('[data-resource-publish-library]').click();
      await expect(page.locator('[data-resource-compose-status]')).toContainText('Առաջադրանք չի ուղարկվել');
      assert.equal((await latestLink(s)).status,'published');
      await page.locator('[data-resource-editor] [data-resource-student-preview]').click();
      const preview=page.getByRole('dialog',{name:'Աշակերտի տեսքի նախադիտում'});
      await expect(preview).toContainText(v1.definition.title);
      await preview.getByRole('button',{name:'Փակել նախադիտումը',exact:true}).click();
      await expect(preview).toBeHidden();
      await page.locator('[name=title]').fill(v1.definition.title+' revised');
      await page.locator('[name=reason]').fill('Synthetic revision preserves earlier published version');
      await page.locator('[name=intent][value=draft]').click();
      await expect(page.locator('[data-resource-compose-status]')).toContainText('պահպանված');
      const v2=await latestLink(s);assert.equal(v2.version,2);assert.equal(v2.status,'draft');assert.equal(v2.resourceId,v1.resourceId);
      assert.equal(positive(await resource('get',scope(s),{id:v1.id}),'old publication still present').material.status,'published');
      check(s.label+' teacher Library: link draft persists after reload; published preview and separate revision preserve the current publication');
      await signout('teacher');await signin(student);
      const learner={enrollmentId:s.enrollment,curriculumReleaseId:s.release,unitId:s.unit};
      let list=positive(await resource('list',learner),'learner version before publication').materials;
      assert.ok(list.some(m=>m.id===v1.id));assert.ok(!list.some(m=>m.id===v2.id));
      denied(await resource('get',learner,{id:v2.id}),'unpublished revision refused');
      check(s.label+' student: prior published link remains visible while replacement is a private draft');
      await signout('student');await signin(teacher);await page.goto(library(s));
      await page.locator('[data-resource-edit="'+v2.id+'"]').click();await page.locator('[data-resource-publish-library]').click();
      await expect(page.locator('[data-resource-compose-status]')).toContainText('Առաջադրանք չի ուղարկվել');
      assert.equal((await latestLink(s)).status,'published');
      assert.equal(positive(await resource('get',scope(s),{id:v1.id}),'old version retained').material.status,'superseded');
      await signout('teacher');await signin(student);
      list=positive(await resource('list',learner),'learner version after publication').materials;
      assert.ok(list.some(m=>m.id===v2.id));assert.ok(!list.some(m=>m.id===v1.id));
      denied(await resource('get',learner,{id:v1.id}),'superseded revision refused');
      check(s.label+' student: publishing switches to the approved replacement while old version remains a historical record');
      await signout('student');await signin(teacher);await page.goto(library(s));
      await page.locator('[data-resource-edit="'+v2.id+'"]').click();
      await page.locator('[name=reason]').fill('Synthetic link withdrawn after revision check');
      await page.getByText('Հրապարակում և նյութի կառավարում',{exact:true}).click();await page.locator('[data-resource-action=withdraw]').click();
      await expect(page.locator('[data-resource-message]')).toContainText('այլևս հասանելի չէ');
      denied(await resource('list',scope(other)),'Library foreign school context refused');
      await page.goto(classroom(s));await openTeacherClassTab(page,'students');
      for(const learner of [student,account(s,'peer')]){
        // Each of the two enrolled pupils has their name and View control.
        await expect(page.locator('#roster [data-testid="school-roster-row"][data-roster-student="'+learner.id+'"]').filter({visible:true})).toHaveCount(1);
      }
      await expect(page.locator('#roster [data-open-student="'+account(s,'other_class').id+'"]')).toHaveCount(0);
      await openTeacherClassTab(page,'skills');await expect(page.locator('#matrixAnalyticsCard')).toBeVisible();
      await sentHistory();
      const before=positive(await classRead(s),'class before controls').classes.find(c=>c.id===s.class);
      await openTeacherClassMore(page);await page.locator('#institutionalRenameClassBtn').click();
      const renamed=before.name+' revised';await page.locator('#institutionalRenameClassNameInput').fill(renamed);
      await page.locator('#institutionalRenameClassSaveBtn').click();await expect(page.locator('#institutionalSelectedName')).toHaveText(renamed);
      assert.equal(positive(await classRead(s),'durable renamed class').classes.find(c=>c.id===s.class).name,renamed);
      await page.reload();await expect(page.locator('#institutionalSelectedName')).toHaveText(renamed);
      check(s.label+' class: Students/Skills/Sent tabs use the real class context; renamed class survives reload');
      await openTeacherClassTab(page,'invites');
      await page.locator('#institutionalStudentEmail').fill(account(s,'other_class').email);
      await page.locator('#institutionalStudentInviteBtn').click();
      await expect(page.locator('#institutionalStudentInviteMessage')).toContainText('1 հրավեր ուղարկվեց');
      let invitations=positive(await invite(s,'list'),'owned invitation list');assert.equal(invitations.invitations.length,1);
      if(!await page.locator('#institutionalInvitationHistory').evaluate(e=>e.open))await page.locator('#institutionalInvitationHistory summary').click();
      await page.locator('[data-revoke-institutional-invite="'+invitations.invitations[0].id+'"]').click();await confirmTeacherClassAction(page);
      await expect(page.locator('#institutionalStudentInviteMessage')).toContainText('չեղարկված');
      assert.equal(positive(await invite(s,'list'),'invitation canceled').invitations.length,0);
      if(!await page.locator('#institutionalCodeOption').evaluate(e=>e.open))await page.locator('#institutionalCodeOption summary').click();
      await page.locator('#institutionalGenerateJoinCodeBtn').click();await expect(page.locator('#institutionalGeneratedJoinCode')).toBeVisible();
      invitations=positive(await invite(s,'list'),'owned one-use code');assert.equal(invitations.joinCodes.length,1);
      await page.locator('[data-revoke-institutional-code="'+invitations.joinCodes[0].id+'"]').click();await confirmTeacherClassAction(page);
      await expect(page.locator('#institutionalJoinCodeMessage')).toContainText('չեղարկված');
      assert.equal(positive(await invite(s,'list'),'code canceled').joinCodes.length,0);
      denied(await invite(other,'list'),'foreign class invitations refused');
      denied(await call('manage-institutional-teacher-class',{action:'rename',classId:other.class,name:'Forbidden synthetic rename'}),'foreign class mutation refused');
      check(s.label+' class: one fictional local email invitation and one-use code are issued and canceled; foreign school actions are refused');
      await openTeacherClassMore(page);await page.locator('#institutionalClassToggle').click();await confirmTeacherClassAction(page,{accept:false});
      assert.equal(positive(await classRead(s),'canceled archive leaves class active').classes.find(c=>c.id===s.class).isActive,true);
      await openTeacherClassMore(page);await page.locator('#institutionalClassToggle').click();await confirmTeacherClassAction(page);
      await expect(page.locator('#institutionalClassBadge')).toHaveText('Արխիվացված');
      assert.equal(positive(await classRead(s),'archived class retained').classes.find(c=>c.id===s.class).isActive,false);
      denied(await invite(s,'create_code'),'archived class cannot issue join code');
      await openTeacherClassMore(page);await page.locator('#institutionalClassToggle').click();
      await expect(page.locator('#institutionalClassBadge')).toHaveText('Ակտիվ');
      assert.equal(positive(await classRead(s),'reactivated class retained').classes.find(c=>c.id===s.class).isActive,true);
      await sentHistory();
      check(s.label+' class: canceled archive has no effect; archive/reactivate preserves roster and sent history and restricts archived mutations');
      if(s.label==='A')for(const width of [390,1280]){
        await page.setViewportSize({width,height:960});await openTeacherClassTab(page,'students');
        await page.screenshot({path:path.join(fixture.screenshotDir,'library-class-connected-'+width+'.png'),fullPage:true});
      }
      await signout('teacher');
    }
    assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'Library/class script or service failure');
  }catch(error){
    await page.screenshot({path:path.join(fixture.screenshotDir,'library-class-failure.png'),fullPage:true}).catch(()=>{});
    const failures=diagnostics.filter(d=>d.pageError||d.status>=500);
    let message=String(error.stack??error)+' '+JSON.stringify({firstFailures:failures.slice(0,8),recent:diagnostics.slice(-20)});
    for(const secret of [...fixture.accounts.flatMap(a=>[a.email,a.password]),fixture.anonKey].filter(Boolean))message=message.replaceAll(secret,'[local-secret]');
    throw Error(message);
  }
}
