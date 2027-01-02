// Owned isolated loopback provider only; no production or transport mocks.
import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
import {contextHref} from '../web/learning-navigation.mjs';
import {openTeacherClassTab,openTeacherPupilHistory,openTeacherSkillsTable} from './teacher-class-qa.mjs';
import {loopbackOrigin} from './staging-target.mjs';

export function createClassLearningHooks({page,fixture,target,check,diagnostics}) {
  for(const origin of [target.frontendOrigin,target.backendOrigin])loopbackOrigin(origin);
  const evidence=new Map();
  const learnerHistory=()=>page.getByTestId('past-work-row');
  const teacherHistory=()=>page.getByTestId('school-work-history').getByRole('list');
  const ok=r=>{assert.equal(r.status,200,r.value?.error);return r.value;};
  const denied=r=>assert.ok([403,404].includes(r.status),'foreign context accepted');
  const selection=c=>({enrollmentId:c.enrollmentId,curriculumReleaseId:c.curriculumReleaseId,unitId:c.unitId});
  const href=(c,tab='course',extra={})=>new URL(contextHref(c,tab,extra),target.frontendOrigin).href;
  const snapshot=d=>d.skills.map(s=>({id:s.id,mastery:s.mastery,ready:s.ready}));
  async function homeEntry(c) {
    // Match the governed context rather than the position of a subject card.
    const exact=page.locator('#mySubjects a').filter({visible:true});
    let chosen;
    await expect.poll(async()=>{
      for(const candidate of await exact.all()) {
        const raw=await candidate.getAttribute('href');if(!raw)continue;
        const u=new URL(raw,target.frontendOrigin);
        if(u.pathname==='/course.html'&&u.searchParams.get('enrollment')===c.enrollmentId&&u.searchParams.get('release')===c.curriculumReleaseId&&u.searchParams.get('unit')===c.unitId){chosen=candidate;return true;}
      }return false;
    }).toBe(true);
    await chosen.click();
    await page.waitForURL(u=>u.pathname==='/course.html');
    const u=new URL(page.url());
    for(const [key,value] of Object.entries({enrollment:c.enrollmentId,release:c.curriculumReleaseId,unit:c.unitId}))assert.equal(u.searchParams.get(key),value);
    await expect(page.locator('#courseTitle')).toHaveText(c.unitTitleHy);
  }
  async function history(call,c,ids) {
    const d=ok(await call('get-student-dashboard',selection(c)));
    assert.deepEqual(d.history.map(s=>s.id).sort(),[...ids].sort());
    return d;
  }
  async function answer(call,s,sessionId) {
    const item=ok(await call('get-session-item',{sessionId}));
    assert.equal(item.item.answer,undefined);assert.equal(item.item.answerKey,undefined);
    await page.getByRole('radio',{name:'Correct '+s.label,exact:true}).check();
    const pending=page.waitForResponse(r=>r.url()===target.backendOrigin+'/functions/v1/submit-answer'&&r.request().method()==='POST');
    await page.locator('#learningPlayer button[type=submit]').click();
    const response=await pending,payload=response.request().postDataJSON();
    const result=ok({status:response.status(),value:await response.json()});
    assert.equal(ok(await call('submit-answer',payload)).attemptId,result.attemptId);
    const other=item.item.options.find(o=>o.option_key!==payload.response.value);assert.ok(other);
    const conflict=await call('submit-answer',{...payload,response:{value:other.option_key}});
    assert.equal(conflict.status,409);assert.equal(conflict.value.error,'answer_response_conflict');
    await page.locator('#learningPlayer').getByRole('button',{name:'Հաջորդը',exact:true}).click();
  }
  async function launch(c,mode) {
    await page.goto(href(c,'assessment'));
    const pending=page.waitForResponse(r=>r.url()===target.backendOrigin+'/functions/v1/start-learning-session'&&r.request().method()==='POST');
    await page.getByTestId('open-'+mode).click();
    const r=await pending;const d=ok({status:r.status(),value:await r.json()});assert.equal(d.session.mode,mode);return d.session.id;
  }
  async function afterJoin({school:s,otherSchool,context:c,student,call,signin,signout}) {
    assert.notEqual(c.enrollmentId,s.enrollment);
    const initial=await history(call,c,[]);assert.ok(initial.skills.every(x=>x.mastery===null));
    await homeEntry(c);
    const blocked=await call('start-learning-session',{...selection(c),mode:'practice'});
    assert.equal(blocked.status,409);assert.equal(blocked.value.error,'chapter_diagnostic_required');
    const diagnostic=await launch(c,'diagnostic');
    for(let n=1;n<=2;n++){await expect(page.locator('#learningPlayer').getByRole('heading',{level:2})).toHaveText('Հարց '+n+'/2');await answer(call,s,diagnostic);}
    await expect(page.locator('#learningPlayer').getByRole('heading',{level:2})).toHaveText('Աշխատանքն ավարտված է');
    const practice=await launch(c,'practice');await answer(call,s,practice);
    await expect(page.locator('#learningPlayer').getByRole('heading',{level:2})).toHaveText('Հարց 2/2');
    const item=ok(await call('get-session-item',{sessionId:practice}));
    async function resumed() {
      await page.goto(href(c,'assessment',{action:'practice'}));
      await expect(page.locator('#learningPlayer').getByRole('heading',{level:2})).toHaveText('Հարց 2/2');
      const next=ok(await call('get-session-item',{sessionId:practice}));
      assert.equal(next.sessionItemId,item.sessionItemId);assert.deepEqual(next.item.options,item.item.options);
      const d=await history(call,c,[diagnostic]);assert.equal(d.activeSession.id,practice);assert.equal(d.activeSession.answered,1);
    }
    await page.reload();await expect(page.locator('#learningPlayer').getByRole('heading',{level:2})).toHaveText('Հարց 2/2');await resumed();
    await signout('student');
    const original=fixture.accounts.find(a=>a.school===s.label&&a.role==='student'&&a.id!==student.id);
    assert.ok(original);await signin(original);
    const clean=await history(call,{enrollmentId:s.enrollment,curriculumReleaseId:s.release,unitId:s.unit},[]);assert.equal(clean.activeSession,null);
    denied(await call('get-session-item',{sessionId:practice}));
    denied(await call('get-student-dashboard',selection(c)));
    await signout('student');await signin(student);await resumed();await answer(call,s,practice);
    await expect(page.locator('#learningPlayer').getByRole('heading',{level:2})).toHaveText('Աշխատանքն ավարտված է');
    const completed=await history(call,c,[diagnostic,practice]);assert.equal(completed.activeSession,null);
    const learned=completed.skills.find(skill=>skill.id===s.skill);assert.ok(learned);
    assert.equal(learned.mastery?.scope,'learner_release_skill');
    assert.equal(learned.mastery.evidenceCount,4);assert.equal(learned.ready,true);
    for(const row of completed.history){assert.equal(row.answered,2);assert.equal(row.correct,2);assert.ok(Number.isFinite(Date.parse(row.completedAt)));}
    await page.goto(href(c,'progress'));await expect(learnerHistory()).toHaveCount(2);
    await page.reload();await expect(learnerHistory()).toHaveCount(2);
    await signout('student');await signin(student);
    const reopened=await history(call,c,[diagnostic,practice]);assert.deepEqual(snapshot(reopened),snapshot(completed));
    await page.goto(href(c,'progress'));await expect(learnerHistory()).toHaveCount(2);
    denied(await call('get-student-dashboard',{enrollmentId:otherSchool.enrollment,curriculumReleaseId:otherSchool.release,unitId:otherSchool.unit}));
    evidence.set(s.label,{ids:[diagnostic,practice],mastery:snapshot(completed)});
    await page.goto(target.frontendOrigin+'/index.html');await expect(page.locator('#mySubjects')).toContainText(s.classEntryName);
    check(s.label+' fresh join: native Home entry, diagnostic/practice, duplicate/conflict integrity, reload and account-switch persistence');
  }
  async function afterRoster({school:s,otherSchool,context:c,classRecord,student,teacher,call,signin,signout,classUrl,generateCode}) {
    const saved=evidence.get(s.label);assert.ok(saved);
    const teacherSelection={assignmentId:classRecord.assignmentId,curriculumReleaseId:c.curriculumReleaseId,unitId:c.unitId};
    async function teacherRead(record,sel=teacherSelection) {
      const d=ok(await call('get-teacher-dashboard',{readMode:'class',classId:record.id,assignmentId:record.assignmentId,selection:sel}));
      const row=d.classes.find(x=>x.id===record.id);assert.ok(row);return row;
    }
    const row=await teacherRead(classRecord),learner=row.students.find(x=>x.id===student.id);assert.ok(learner);
    assert.equal(learner.attempts,4);assert.ok(Number.isFinite(Date.parse(learner.latestActivityAt)));
    for(const mode of ['diagnostic','practice']){assert.equal(learner.modeSummary[mode].completed,1);}
    const detail=ok(await call('get-teacher-student',{studentId:student.id,classId:classRecord.id,...teacherSelection}));
    assert.deepEqual(detail.sessions.map(x=>x.id).sort(),[...saved.ids].sort());
    for(const session of detail.sessions){assert.equal(session.answered,2);assert.equal(session.correct,2);assert.ok(Number.isFinite(Date.parse(session.completedAt)));}
    await openTeacherClassTab(page,'students');
    await page.locator('#roster [data-open-student="'+student.id+'"]').filter({visible:true}).first().click();
    await openTeacherPupilHistory(page);await expect(teacherHistory().getByRole('listitem')).toHaveCount(2);
    for(const session of detail.sessions) {
      const label={diagnostic:'Ախտորոշիչ',practice:'Վարժություն'}[session.mode];
      const record=teacherHistory().getByRole('listitem').filter({has:page.getByRole('heading',{name:label+' · Ավարտված',exact:true})});
      const date=await page.evaluate(async value=>(await import('./teacher-dates.mjs')).teacherDate(value),session.completedAt);
      await expect(record).toHaveCount(1);await expect(record).toContainText(date);
      // Only the practice names a skill, and it is the one the server saved for it.
      if(session.mode==='practice'){const skill=detail.matrix.find(x=>x.skillId===session.targetSkillId);assert.ok(skill);await expect(record.getByTestId('history-skill')).toHaveText(skill.nameHy);}
      else{assert.equal(session.targetSkillId,null);await expect(record.getByTestId('history-skill')).toHaveCount(0);}
    }
    await page.getByRole('button',{name:'Փակել',exact:true}).filter({visible:true}).click();
    await openTeacherClassTab(page,'skills');
    await openTeacherSkillsTable(page);
    assert.ok(detail.matrix.length>0);
    assert.ok(detail.matrix.every(x=>x.band==='not_assessed'),'sparse class evidence must remain unassessed');
    for(const skill of detail.matrix) {
      assert.equal(skill.estimates.length,2);
      assert.ok(skill.estimates.every(x=>x.evidenceCount===2));
      assert.ok(skill.estimates.every(x=>x.status==='insufficient_evidence'&&x.band==='not_assessed'));
    }
    for(const skill of detail.matrix) {
      await expect(page.getByTestId('teacher-class-panel-skills').getByTestId('skills-table').getByRole('button',{name:new RegExp(skill.nameHy+' · Տվյալները դեռ քիչ են')})).toHaveCount(1);
    }
    denied(await call('get-teacher-dashboard',{readMode:'class',classId:otherSchool.class,assignmentId:otherSchool.assignment}));
    denied(await call('get-teacher-student',{studentId:student.id,classId:classRecord.id,...teacherSelection,unitId:otherSchool.unit}));
    const control={id:s.class,assignmentId:s.assignment};
    await page.goto(classUrl(s,control));await openTeacherClassTab(page,'invites');const code=await generateCode();
    await signout('teacher');await signin(student);await page.goto(target.frontendOrigin+'/join.html?code='+code.joinCode);await page.locator('#joinBtn').click();await page.waitForURL(u=>u.pathname==='/index.html');
    const navigation=ok(await call('get-student-classes',{}));
    const second=navigation.contexts.find(x=>x.classId===s.class&&x.curriculumReleaseId===c.curriculumReleaseId&&x.unitId===c.unitId);assert.ok(second);assert.notEqual(second.enrollmentId,c.enrollmentId);
    const secondDashboard=await history(call,second,[]);assert.equal(secondDashboard.activeSession,null);assert.deepEqual(snapshot(secondDashboard),saved.mastery);
    await page.goto(href(second,'progress'));await expect(learnerHistory()).toHaveCount(0);await expect(page.getByTestId('past-work-empty')).toContainText('Ավարտված աշխատանք դեռ չկա');
    await signout('student');await signin(teacher);await page.goto(classUrl(s,control));
    const isolated=await teacherRead(control,{...teacherSelection,assignmentId:s.assignment});const empty=isolated.students.find(x=>x.id===student.id);assert.ok(empty);assert.equal(empty.attempts,0);assert.equal(empty.latestActivityAt,null);
    const emptyDetail=ok(await call('get-teacher-student',{studentId:student.id,classId:s.class,...teacherSelection,assignmentId:s.assignment}));assert.deepEqual(emptyDetail.sessions,[]);assert.deepEqual(emptyDetail.recentAttempts,[]);
    assert.ok(emptyDetail.matrix.length>0);
    assert.ok(emptyDetail.matrix.every(skill=>skill.evidenceCount===0&&skill.estimates.length===0&&skill.percent===null));
    await openTeacherClassTab(page,'students');await page.locator('#roster [data-open-student="'+student.id+'"]').filter({visible:true}).first().click();await expect(page.locator('#studentDrawerContent')).toContainText('Աշխատանքների պատմությունը դեռ դատարկ է');
    await page.goto(classUrl(s,classRecord));assert.equal((await teacherRead(classRecord)).students.find(x=>x.id===student.id).attempts,4);
    check(s.label+' teacher: exact class activity/history and sparse evidence; second same-release enrollment preserves learner mastery without leaking target-class sessions');
    assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'connected class learning script/service failure');
  }
  return {afterJoin,afterRoster};
}
