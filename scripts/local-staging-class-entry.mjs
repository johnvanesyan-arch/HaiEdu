// Owned local stack only. Accounts start before class enrollment; no transport
// mocks or production accounts. The optional learning hooks use only an owned
// configured synthetic curriculum; the original entry profile stays unconfigured.
import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
import {openTeacherClassTab,confirmTeacherClassAction} from './teacher-class-qa.mjs';
import {assertClassEntryHomeLayout} from './class-entry-layout.mjs';

export async function runClassEntryJourney({page,fixture,target,check,diagnostics,learning=null}) {
  const generatedCodes=new Set();
  const account=(s,kind)=>fixture.accounts.find(a=>a.school===s.label&&a.case===kind);
  const positive=(r,status=200)=>{assert.equal(r.status,status,r.value?.error??'local service refused');return r.value;};
  const refused=r=>assert.ok([403,404].includes(r.status),'local forbidden request was accepted');
  async function call(service,body) {
    return page.evaluate(async({origin,key,service,body})=>{
      const {data}=await window.__haieduSupabaseClient.auth.getSession();
      if(!data.session)throw Error('real_local_session_required');
      const response=await fetch(origin+'/functions/v1/'+service,{method:'POST',
        headers:{apikey:key,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify(body),redirect:'error'});
      return {status:response.status,value:await response.json()};
    },{origin:target.backendOrigin,key:fixture.anonKey,service,body});
  }
  async function signin(a) {
    await page.goto(target.frontendOrigin+'/account-access');
    await page.locator('#loginEmail').fill(a.email);
    await page.locator('#loginPassword').fill(a.password);
    await page.locator('#loginForm button[type=submit]').click();
    await page.waitForURL(target.frontendOrigin+(a.role==='teacher'?'/teacher.html':'/index.html'));
    await expect(page.getByRole('button',{name:'Դուրս գալ',exact:true}).filter({visible:true})).toBeVisible();
  }
  async function signout(role) {
    // Restore desktop before looking up its controls; mobile menu teardown can
    // otherwise detach the clicked sign-out control midway through navigation.
    await page.setViewportSize({width:1280,height:960});
    await page.goto(target.frontendOrigin+(role==='teacher'?'/teacher.html':'/index.html'));
    await page.getByRole('button',{name:'Դուրս գալ',exact:true}).filter({visible:true}).click();
    if(role==='teacher')await page.waitForURL(target.frontendOrigin+'/account-access');
    else await expect(page.locator('#publicEntry')).toBeVisible();
  }
  const classUrl=(s,c)=>target.frontendOrigin+'/teacher.html?'+new URLSearchParams({
    view:'class',class:c.id,assignment:c.assignmentId,release:s.release,unit:s.unit});
  const invite=(s,c,action,payload={})=>call('manage-student-invitation',{
    action,schoolId:s.school,classId:c.id,assignmentId:c.assignmentId,...payload});
  async function generateCode() {
    const details=page.locator('#institutionalCodeOption');
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
    const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/functions/v1/manage-student-invitation'
      &&r.request().postDataJSON()?.action==='create_code');
    await page.locator('#institutionalGenerateJoinCodeBtn').click();
    const response=await pending;
    assert.equal(response.status(),201);
    const value=await response.json();
    if(typeof value.joinCode==='string')generatedCodes.add(value.joinCode);
    assert.match(value.joinCode,/^[A-Z0-9]{8}$/);
    await expect(page.locator('#institutionalGeneratedJoinCode')).toContainText(value.joinCode);
    return value;
  }
  const results=[];
  try {
    await page.setViewportSize({width:1280,height:960});
    for(const s of fixture.schools) {
      const other=fixture.schools.find(o=>o.label!==s.label);
      const teacher=account(s,'teacher'),fresh=account(s,'new_student'),existing=account(s,'student');
      await signin(teacher);
      refused(await call('manage-institutional-teacher-class',{action:'create',membershipId:s.teacherMember,
        academicYearId:other.year,subjectProgramId:s.programme,name:'Forbidden synthetic class'}));
      refused(await call('manage-institutional-teacher-class',{action:'create',membershipId:s.teacherMember,
        academicYearId:s.year,subjectProgramId:other.programme,name:'Forbidden synthetic programme'}));
      await page.locator('#createClassShortcut').click();
      await expect(page.locator('#institutionalCreateForm')).toBeVisible();
      await expect(page.locator('#institutionalClassOption option')).toHaveCount(1);
      await page.locator('#institutionalClassName').fill(s.classEntryName);
      const creation=page.waitForResponse(r=>new URL(r.url()).pathname==='/functions/v1/manage-institutional-teacher-class'
        &&r.request().postDataJSON()?.action==='create');
      await page.locator('#institutionalCreateBtn').click();
      const created=await creation;assert.equal(created.status(),200);
      const {classId}=await created.json();assert.ok(classId);
      await expect(page.locator('#institutionalSelectedName')).toHaveText(s.classEntryName);
      const read=positive(await call('get-teacher-dashboard',{readMode:'class',classId}));
      const c=read.classes.find(c=>c.id===classId);assert.ok(c?.assignmentId);
      assert.equal(c.schoolId,s.school);assert.equal(c.students.length,0);
      await page.goto(classUrl(s,c));await openTeacherClassTab(page,'invites');
      const revoked=await generateCode();
      await page.locator('#institutionalInvitationHistory summary').click();
      await page.locator('[data-revoke-institutional-code="'+revoked.codeId+'"]').click();
      await confirmTeacherClassAction(page);
      await expect.poll(async()=>positive(await invite(s,c,'list')).joinCodes.length).toBe(0);
      const live=await generateCode();
      refused(await invite(other,{id:other.class,assignmentId:other.assignment},'create_code'));
      check(s.label+' teacher: real class creation and one-use code issuing/revocation; foreign year/programme/teacher scope refused');
      await signout('teacher');

      // Valid code survives a signed-out visit and its normal login link.
      await page.goto(target.frontendOrigin+'/join.html?code='+live.joinCode);
      await expect(page.locator('#joinBtn')).toBeDisabled();
      await expect(page.locator('#joinLoginLink')).toHaveAttribute('href','./account-access?next=join&code='+live.joinCode);
      await page.locator('#joinLoginLink').click();
      await page.locator('#loginEmail').fill(fresh.email);await page.locator('#loginPassword').fill(fresh.password);
      await page.locator('#loginForm button[type=submit]').click();
      await page.waitForURL(target.frontendOrigin+'/join.html?code='+live.joinCode);
      const before=positive(await call('get-student-classes',{}));
      assert.equal(before.classes.length,0);assert.equal(before.contexts.length,0);
      refused(await call('get-student-dashboard',{enrollmentId:s.enrollment,curriculumReleaseId:s.release,unitId:s.unit}));
      for(const code of [s.expiredJoinCode,revoked.joinCode]) {
        const response=await call('join-class',{joinCode:code});
        assert.equal(response.status,404);assert.equal(response.value.error,'invalid_or_inactive_join_code');
      }
      assert.equal((await call('join-class',{joinCode:'bad'})).status,400);
      await page.locator('#joinBtn').click();
      await page.waitForURL(url=>url.pathname==='/index.html');
      await expect(page.locator('#mySubjects')).toContainText(s.classEntryName);
      await expect(page.locator('#studentNextStep')).toContainText('Synthetic unit '+s.label);
      const joined=positive(await call('get-student-classes',{}));
      assert.equal(joined.classes.length,1);assert.equal(joined.classes[0].id,c.id);
      assert.equal(joined.contexts.length,1);
      const ctx=joined.contexts[0];
      assert.equal(ctx.classId,c.id);assert.equal(ctx.curriculumReleaseId,s.release);
      assert.equal(ctx.unitId,s.unit);assert.equal(ctx.subjectProgramId,s.programme);
      assert.notEqual(ctx.enrollmentId,s.enrollment);
      const dashboard=positive(await call('get-student-dashboard',{
        enrollmentId:ctx.enrollmentId,curriculumReleaseId:ctx.curriculumReleaseId,unitId:ctx.unitId}));
      assert.equal(dashboard.context.enrollmentId,ctx.enrollmentId);
      refused(await call('get-student-dashboard',{enrollmentId:other.enrollment,curriculumReleaseId:other.release,unitId:other.unit}));
      // Retain the original unconfigured negative control separately from the
      // new learning profile's preconfigured fictional assessment runtime.
      if(!learning)await expect(page.locator('#studentPath').getByText('Դեռ ակտիվացված չէ',{exact:true})).toHaveCount(3);
      const used=await call('join-class',{joinCode:live.joinCode});
      assert.equal(used.status,404);assert.equal(used.value.error,'invalid_or_inactive_join_code');
      assert.equal(positive(await call('get-student-classes',{})).contexts.length,1);
      check(s.label+' new learner: code retained across login; expired/revoked/malformed refused; join resolves exact class/release/unit'+(learning?' with synthetic learning checked separately':' without activating assessments'));
      for(const width of [390,1280])for(const text of [1,2]) {
        await expect(page.locator('#mySubjects')).toContainText(s.classEntryName);
        const size=await assertClassEntryHomeLayout(page,{width,textScale:text,label:s.label+' class entry Home'});
        check(`${s.label} Home settled layout: viewport ${size.viewportWidth}px, text ${text*100}%, document ${size.scrollWidth}px, fonts ${size.fontsStatus}`);
      }
      await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
      const learningContext={school:s,otherSchool:other,classRecord:c,context:ctx,student:fresh,teacher,
        call,signin,signout,classUrl,generateCode};
      if(learning)await learning.afterJoin(learningContext);
      await signout('student');await signin(existing);
      assert.equal((await call('join-class',{joinCode:live.joinCode})).status,404);
      assert.equal(positive(await call('get-student-classes',{})).contexts.length,1);
      await signout('student');await signin(teacher);await page.goto(classUrl(s,c));
      await openTeacherClassTab(page,'students');
      await expect(page.locator('#roster [data-testid="school-roster-row"][data-roster-student="'+fresh.id+'"]').filter({visible:true})).toHaveCount(1);
      await expect(page.locator('#roster [data-open-student="'+existing.id+'"]')).toHaveCount(0);
      const after=positive(await call('get-teacher-dashboard',{readMode:'class',classId:c.id,assignmentId:c.assignmentId}));
      const roster=after.classes.find(row=>row.id===c.id).students;
      assert.equal(roster.length,1);assert.equal(roster[0].id,fresh.id);
      await page.reload();await openTeacherClassTab(page,'students');
      await expect(page.locator('#roster [data-testid="school-roster-row"][data-roster-student="'+fresh.id+'"]').filter({visible:true})).toHaveCount(1);
      check(s.label+' teacher: new learner alone appears in the exact roster after reload; used code cannot admit another learner or duplicate enrollment');
      if(learning)await learning.afterRoster(learningContext);
      results.push({school:s.label,classId:c.id,assignmentId:c.assignmentId,enrollmentId:ctx.enrollmentId});
      await signout('teacher');
    }
    assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'class entry script/service failure');
    return results;
  } catch(error) {
    let message=String(error.stack??error)+' '+JSON.stringify(diagnostics.slice(-30));
    for(const value of [...fixture.accounts.flatMap(a=>[a.email,a.password]),...fixture.schools.map(s=>s.expiredJoinCode),...generatedCodes,fixture.anonKey].filter(Boolean))message=message.replaceAll(value,'[local-secret]');
    throw Error(message);
  }
}
