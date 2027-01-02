// Native owned-provider continuation of fresh class joining and learning.
import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
import {createClassLearningHooks} from './local-staging-class-learning.mjs';
import {contextHref,studentHomeHref} from '../web/learning-navigation.mjs';
import {openTeacherClassTab,openTeacherPupilHistory} from './teacher-class-qa.mjs';

export function createClassMasteryHooks(config) {
  // The baseline enforces the strict loopback provider and exercises the actual
  // join, Home, diagnostic/practice, progress and second-class control first.
  const baseline=createClassLearningHooks(config);
  const {page,fixture,target,check,diagnostics}=config;
  const positive=r=>{assert.equal(r.status,200,r.value?.error);return r.value;};
  const denied=r=>assert.ok([403,404].includes(r.status),'unauthorized learner operation accepted');
  const selection=c=>({enrollmentId:c.enrollmentId,curriculumReleaseId:c.curriculumReleaseId,unitId:c.unitId});
  const url=(c,tab='assessment',extra={})=>new URL(contextHref(c,tab,extra),target.frontendOrigin).href;
  const labels={mastery_check:'Յուրացման ստուգում',chapter_review:'Գլխի կրկնություն'};
  async function afterRoster(ctx) {
    await baseline.afterRoster(ctx);
    const {school:s,otherSchool:other,context:c,student,teacher,classRecord,call,signin,signout,classUrl}=ctx;
    const start=mode=>call('start-learning-session',{...selection(c),mode});
    const dashboard=async context=>positive(await call('get-student-dashboard',selection(context)));
    const lifecycle=async(context=c)=>positive(await call('get-chapter-mastery-lifecycle',{...selection(context),mode:'mastery_check'}));
    async function stateIs(state,attempts,passedOn=null,context=c) {
      const d=await lifecycle(context);assert.equal(d.lifecycle?.lifecycle_state,state);assert.equal(d.lifecycle?.attempts_used,attempts);assert.equal(d.lifecycle?.passed_on_attempt,passedOn);return d;
    }
    const original=fixture.accounts.find(a=>a.school===s.label&&a.case==='student');assert.ok(original);
    await signout('teacher');await signin(student);
    const initial=await dashboard(c);assert.equal(initial.history.length,2);assert.equal(initial.activeSession,null);
    const baseIds=initial.history.map(x=>x.id),records=[],protectedItems=[];
    const maximum=s.label==='A'?2:3;
    assert.equal(s.masteryForms.length,4,'unused fourth protected form must remain available');
    const readiness=await lifecycle();assert.ok(readiness.readiness.length&&readiness.readiness.every(x=>x.ready));
    denied(await call('start-learning-session',{enrollmentId:other.enrollment,curriculumReleaseId:other.release,unitId:other.unit,mode:'mastery_check'}));
    async function complete(mode,answers,{attemptNumber,partialReviewState}={}) {
      answers=Array.isArray(answers)?answers:[answers,answers];
      await page.goto(url(c));
      const pending=page.waitForResponse(r=>r.url()===target.backendOrigin+'/functions/v1/start-learning-session'&&r.request().method()==='POST');
      await page.getByTestId('open-'+mode).click();
      const response=await pending,launched=positive({status:response.status(),value:await response.json()});
      const sessionId=launched.session.id;assert.equal(launched.session.mode,mode);
      if(mode==='mastery_check'&&attemptNumber)assert.equal(launched.session.mastery_attempt_number,attemptNumber);
      for(const r of await Promise.all([start(mode),start(mode)])){const d=positive(r);assert.equal(d.session.id,sessionId);assert.equal(d.resumed,true);}
      let firstAnswer,finalAnswer;const items=[];
      for(let ordinal=1;ordinal<=2;ordinal++) {
        await expect(page.locator('#learningPlayer').getByRole('heading',{name:'Հարց '+ordinal+'/2',exact:true})).toBeVisible();
        let item=positive(await call('get-session-item',{sessionId}));items.push(item.item.id);
        assert.equal(item.session.position,ordinal);assert.equal(item.item.answer,undefined);assert.equal(item.item.answerKey,undefined);
        if(ordinal===2) {
          await page.reload();
          await expect(page.locator('#learningPlayer').getByRole('heading',{name:'Հարց 2/2',exact:true})).toBeVisible();
          let again=positive(await call('get-session-item',{sessionId}));assert.equal(again.sessionItemId,item.sessionItemId);assert.deepEqual(again.item.options,item.item.options);
          if(mode==='mastery_check'&&attemptNumber===1) {
            await signout('student');await signin(teacher);
            const concealed=positive(await call('get-teacher-student',{studentId:student.id,classId:classRecord.id,assignmentId:classRecord.assignmentId,curriculumReleaseId:c.curriculumReleaseId,unitId:c.unitId}));
            const running=concealed.sessions.find(x=>x.id===sessionId);assert.ok(running);assert.equal(running.correct,null);assert.equal(running.scorePercent,null);assert.equal(running.reporting,null);
            assert.equal(concealed.recentAttempts.length,4,'active mastery answers must not enter teacher recent attempts');
            await signout('teacher');await signin(original);
            const empty=await dashboard({enrollmentId:s.enrollment,curriculumReleaseId:s.release,unitId:s.unit});assert.equal(empty.history.length,0);assert.equal(empty.activeSession,null);
            denied(await call('get-session-item',{sessionId}));denied(await call('get-mastery-check-status',{sessionId}));
            denied(await call('submit-mastery-answer',firstAnswer));
            await signout('student');await signin(student);
            await page.goto(url(c));
            const resume=page.getByRole('link',{name:'Շարունակել · '+labels[mode],exact:true});await expect(resume).toBeVisible();await resume.click();
            await expect(page.locator('#learningPlayer').getByRole('heading',{name:'Հարց 2/2',exact:true})).toBeVisible();
            again=positive(await call('get-session-item',{sessionId}));assert.equal(again.sessionItemId,item.sessionItemId);assert.deepEqual(again.item.options,item.item.options);
            const active=await dashboard(c);assert.equal(active.activeSession.id,sessionId);assert.equal(active.activeSession.answered,1);
          }
        }
        if(mode==='mastery_check') {
          assert.equal(item.remediation.available,false);
          await expect(page.locator('#learningPlayer').getByRole('button',{name:/Օգն/})).toHaveCount(0);
          const help=await call('get-remediation-help',{sessionId,sessionItemId:item.sessionItemId,hintState:{level:0,afterAnswer:false}});assert.equal(help.status,409);assert.equal(help.value.error,'help_not_available_in_assessment');
        }
        await page.getByRole('radio',{name:(answers[ordinal-1]?'Correct ':'Other ')+s.label,exact:true}).check();
        const endpoint=mode==='mastery_check'?'submit-mastery-answer':'submit-answer';
        const sent=page.waitForResponse(r=>r.url()===target.backendOrigin+'/functions/v1/'+endpoint&&r.request().method()==='POST');
        await page.locator('#learningPlayer').getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();
        const accepted=await sent,payload=accepted.request().postDataJSON();
        const result=positive({status:accepted.status(),value:await accepted.json()});firstAnswer??=payload;finalAnswer=result;
        assert.equal(positive(await call(endpoint,payload)).attemptId,result.attemptId);
        const alternative=item.item.options.find(x=>x.option_key!==payload.response.value);assert.ok(alternative);
        const conflict=await call(endpoint,{...payload,response:{value:alternative.option_key}});assert.equal(conflict.status,409);assert.equal(conflict.value.error,'answer_response_conflict');
        if(mode==='mastery_check'&&ordinal===1){assert.equal(result.revealCorrect,false);assert.equal(result.grading,undefined);assert.equal(result.finalResult??null,null);await expect(page.locator('#learningPlayer')).toContainText('Արդյունքները կտեսնեք ավարտից հետո');}
        if(mode==='chapter_review'&&ordinal===1&&partialReviewState) {
          await stateIs(partialReviewState,attemptNumber);
          const blocked=positive(await start('mastery_check'));assert.equal(blocked.modeConflict,true);assert.equal(blocked.session.id,sessionId);assert.equal(blocked.session.mode,'chapter_review');
        }
        await page.locator('#learningPlayer').getByRole('button',{name:'Հաջորդը',exact:true}).click();
      }
      await expect(page.locator('#learningPlayer').getByRole('heading',{name:'Աշխատանքն ավարտված է',exact:true})).toBeVisible();
      const completed=positive(await call('get-session-item',{sessionId}));const correct=answers.filter(Boolean).length;
      assert.equal(completed.complete,true);assert.equal(completed.session.status,'completed');assert.equal(completed.summary.answered,2);assert.equal(completed.summary.correct,correct);assert.equal(completed.summary.percent,correct*50);
      if(mode==='mastery_check'){assert.equal(finalAnswer.finalResult.passed,correct===2);assert.equal(finalAnswer.finalResult.score.percent,correct*50);await expect(page.locator('#learningPlayer')).toContainText(correct*50+'%');}
      records.push({sessionId,mode,correct,answer:firstAnswer,items});
      await page.getByTestId('session-finish').click();
      await expect(page.getByTestId('unit-step-mastery_check')).toBeVisible();
      return records.at(-1);
    }
    for(let attempt=1;attempt<=maximum;attempt++) {
      const pass=s.label==='A'&&attempt===2;
      const record=await complete('mastery_check',s.label==='A'&&attempt===1?[true,false]:pass,{attemptNumber:attempt});protectedItems.push(...record.items);
      assert.equal(new Set(protectedItems).size,attempt*2,'protected forms must be disjoint');
      const terminal=pass||attempt===3,state=pass?'mastery_passed':terminal?'mastery_failed_final':'review_required_attempt_'+(attempt+1);
      await stateIs(state,attempt,pass?attempt:null);
      const status=positive(await call('get-mastery-check-status',{sessionId:record.sessionId}));assert.equal(status.session.id,record.sessionId);assert.equal(status.lifecycle.lifecycle_state,state);assert.equal(status.lifecycle.attempts_used,attempt);
      const retry=await start('mastery_check');assert.equal(retry.status,409);assert.equal(retry.value.error,'mastery_check_not_allowed');
      if(!terminal){
        await page.goto(new URL(studentHomeHref('home',c),target.frontendOrigin).href);
        const masteryStep=page.getByRole('region',{name:'Ձեր ուղին այս բաժնում',exact:true}).getByRole('listitem').filter({hasText:labels.mastery_check});
        await expect(masteryStep).toHaveAttribute('data-path-state','locked');await expect(masteryStep).toContainText('Նախ ավարտեք պարտադիր կրկնությունը');
        await expect(page.locator('#studentNextStep')).toContainText('կրկնություն');
        await page.goto(url(c));
        await expect(page.getByTestId('open-mastery_check')).toHaveCount(0);await expect(page.getByTestId('open-chapter_review')).toBeVisible();await complete('chapter_review',true,{attemptNumber:attempt,partialReviewState:state});await stateIs('mastery_retry_'+(attempt+1)+'_ready',attempt);}
    }
    const terminal=s.label==='A'?'mastery_passed':'mastery_failed_final';
    await complete('chapter_review',true);
    await stateIs(terminal,maximum,s.label==='A'?2:null);
    const retry=await start('mastery_check');assert.equal(retry.status,409);assert.equal(retry.value.error,'mastery_check_not_allowed');
    await page.goto(url(c));await page.reload();await expect(page.getByTestId('open-mastery_check')).toHaveCount(0);await expect(page.getByTestId('open-chapter_review')).toBeVisible();
    const expectedIds=[...baseIds,...records.map(x=>x.sessionId)].sort();
    async function savedProgress() {
      const d=await dashboard(c);assert.deepEqual(d.history.map(x=>x.id).sort(),expectedIds);assert.equal(d.activeSession,null);
      for(const record of records){const row=d.history.find(x=>x.id===record.sessionId);assert.equal(row.correct,record.correct);assert.equal(row.answered,2);assert.ok(Number.isFinite(Date.parse(row.completedAt)));if(record.mode==='mastery_check'){assert.equal(row.assessmentResult,null,'synthetic v1 has no versioned reporting object');assert.equal(row.result,record.correct===2?'passed':'failed');assert.equal(row.percent,record.correct*50);}}
      await page.goto(url(c,'progress'));await expect(page.getByTestId('past-work-row')).toHaveCount(expectedIds.length);
      await stateIs(terminal,maximum,s.label==='A'?2:null);return d;
    }
    await savedProgress();await page.reload();await savedProgress();await signout('student');await signin(student);const persisted=await savedProgress();
    const nav=positive(await call('get-student-classes',{}));const control=nav.contexts.find(x=>x.classId===s.class&&x.curriculumReleaseId===c.curriculumReleaseId&&x.unitId===c.unitId);assert.ok(control);
    const empty=await dashboard(control);assert.deepEqual(empty.history,[]);assert.equal(empty.activeSession,null);assert.deepEqual(empty.skills,persisted.skills);await stateIs(terminal,maximum,s.label==='A'?2:null,control);
    await page.goto(url(control,'progress'));await expect(page.getByTestId('past-work-empty')).toContainText('Ավարտված աշխատանք դեռ չկա');
    await signout('student');await signin(teacher);await page.goto(classUrl(s,classRecord));
    const teacherSelection={assignmentId:classRecord.assignmentId,curriculumReleaseId:c.curriculumReleaseId,unitId:c.unitId};
    const detail=positive(await call('get-teacher-student',{studentId:student.id,classId:classRecord.id,...teacherSelection}));
    assert.deepEqual(detail.sessions.map(x=>x.id).sort(),expectedIds);assert.equal(detail.attempts,expectedIds.length*2);assert.equal(detail.chapterReview.lifecycleState,terminal);assert.equal(detail.intervention.action,s.label==='A'?'unit_complete':'review_chapter');
    assert.equal(detail.chapterReview.attemptsUsed,maximum);assert.equal(detail.chapterReview.passedOnAttempt,s.label==='A'?2:null);
    assert.equal(detail.chapterReview.requiredReviewsCompleted,maximum-1);assert.equal(detail.chapterReview.optionalReviewsCompleted,1);assert.equal(detail.chapterReview.totalReviewsCompleted,maximum);
    assert.equal(detail.latestMasteryCheck.result,s.label==='A'?'passed':'failed');assert.equal(detail.latestMasteryCheck.assessmentResult,null,'synthetic v1 keeps legacy saved result fields');assert.equal(detail.latestMasteryCheck.percent,s.label==='A'?100:0);
    for(const record of records.filter(x=>x.mode==='mastery_check')) {const saved=detail.sessions.find(x=>x.id===record.sessionId);assert.equal(saved.assessmentResult,record.correct===2?'passed':'failed');assert.equal(saved.reporting,null,'synthetic v1 has no versioned reporting object');assert.equal(saved.scorePercent,record.correct*50);assert.equal(saved.correct,record.correct);assert.equal(saved.answered,2);}
    assert.equal(detail.modeSummary.mastery_check.completed,maximum);assert.equal(detail.modeSummary.chapter_review.completed,maximum);
    await openTeacherClassTab(page,'students');
    const rosterRow=page.getByTestId('school-roster-row').filter({has:page.locator('[data-open-student="'+student.id+'"]')});
    await expect(rosterRow.getByTestId('school-check-cell')).toContainText(s.label==='A'?'Հանձնված է':'Չի հանձնվել');
    // A finished unit is said once, by the check beside it.
    if(s.label!=='A')await expect(rosterRow.getByTestId('school-next-cell')).toContainText('Առաջարկվում է կրկնել գլուխը։');
    await page.locator('#roster [data-open-student="'+student.id+'"]').filter({visible:true}).first().click();
    await openTeacherPupilHistory(page);const teacherHistory=page.getByTestId('school-work-history').getByRole('list');await expect(teacherHistory.getByRole('listitem')).toHaveCount(expectedIds.length);
    await expect(page.getByTestId('school-next-step')).toContainText(s.label==='A'?'Ստուգումը հանձնված է։':'Առաջարկվում է կրկնել գլուխը։');
    await page.getByTestId('more-details').locator(':scope > summary').click();await expect(page.getByTestId('review-skill-row')).toHaveCount(1);await expect(page.getByTestId('review-skill-row')).toContainText(detail.matrix[0].nameHy);
    // The latest answers as the real function returns them: every work is matched, named and free of item codes.
    const latest=page.getByTestId('recent-answers');assert.ok(await latest.count()>0);await expect(latest.first().getByTestId('recent-answer-skill').first()).toContainText(detail.matrix[0].nameHy);for(const answer of detail.recentAttempts)await expect(page.getByTestId('more-details')).not.toContainText(answer.itemCode);
    for(const record of records){const row=detail.sessions.find(x=>x.id===record.sessionId);assert.equal(row.correct,record.correct);assert.equal(row.answered,2);assert.ok(Number.isFinite(Date.parse(row.completedAt)));}
    for(const [name,body] of [['start-learning-session',{...selection(c),mode:'mastery_check'}],['get-chapter-mastery-lifecycle',{...selection(c),mode:'mastery_check'}],['get-session-item',{sessionId:records[0].sessionId}],['submit-mastery-answer',records[0].answer]])denied(await call(name,body));
    const controlDetail=positive(await call('get-teacher-student',{studentId:student.id,classId:s.class,...teacherSelection,assignmentId:s.assignment}));assert.deepEqual(controlDetail.sessions,[]);assert.deepEqual(controlDetail.recentAttempts,[]);assert.equal(controlDetail.attempts,0);assert.equal(controlDetail.chapterReview,null);assert.ok(controlDetail.matrix.every(x=>x.evidenceCount===0&&x.estimates.length===0&&x.percent===null));
    await page.goto(classUrl(s,{id:s.class,assignmentId:s.assignment}));await openTeacherClassTab(page,'students');await page.locator('#roster [data-open-student="'+student.id+'"]').filter({visible:true}).first().click();await expect(page.locator('#studentDrawerContent')).toContainText('Աշխատանքների պատմությունը դեռ դատարկ է');
    await page.goto(classUrl(s,classRecord));assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'connected mastery script/service error');
    check(s.label+' fresh joined learner: native Mastery/Review terminal lifecycle, disjoint forms, deferred results, reload/logout persistence and exact teacher/control-class evidence');
  }
  return {afterJoin:baseline.afterJoin,afterRoster};
}
