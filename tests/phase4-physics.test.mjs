import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {physicsFixture,recipe,prep,evidence,practice,hash,verifiedGuide,closure} from './fixtures/phase4-physics.mjs';
import {selection,id,finishThroughAPI,analyticsReaders} from './fixtures/learning-acceptance.mjs';

test('Chapter III practice archive, skill budgets, sources, review receipts and provisional gates agree',()=>{
  const activation=evidence('pilot-activation-20261017');
  const source=evidence('qualification-preparation-20261017');
  assert.equal(activation.curriculumReleaseId,recipe.scope.curriculumReleaseId);
  assert.equal(activation.unitId,recipe.scope.unitId);
  assert.equal(prep.sources.textbook.sha256,source.sourceTextbookSha256);
  assert.ok(prep.sources.programme.attachmentUrl.endsWith(prep.sources.programme.sha256));
  assert.deepEqual(new Set(prep.skills.flatMap(s=>s.outcomeRefs)),new Set(prep.officialOutcomes.map(o=>o.localReference)));
  assert.equal(activation.gates.find(g=>g.code==='external_sme_approved').status,'pending');
  assert.equal(activation.inventory.independentlyQualifiedForms,0);
  assert.match(recipe.laboratoryCompetence,/teacher-observed/);
  assert.equal(new Set(practice.map(q=>q.code)).size,activation.inventory.practiceQuestions);
  assert.equal(new Set(practice.map(q=>q.promptHy)).size,80);
  const images=new Set();
  for(const {specSha256,...row} of practice){
    assert.equal(hash(row),specSha256);
    assert.equal(row.assessmentEligibility,'practice_only_not_protected_qualified');
    assert.equal(row.skillId,recipe.commonPolicy.deliveredSkillIds[Number(row.skill.slice(1))-1]);
    assert.equal(new Set(Object.values(row.optionsHy)).size,4);
    assert.ok(Object.hasOwn(row.optionsHy,row.answer));
    assert.ok(row.source&&row.explanationHy);
    const q=closure.questions.find(r=>r.code===row.code);
    assert.ok(q.currentSnapshotMatches&&q.learnerContentAndReasoningUnchanged&&q.currentQA.passed);
    assert.equal(q.currentReview.decision,'approved');
    assert.ok(closure.guides.find(r=>r.itemCode===row.code).matchesBothSnapshots);
    if(row.stimulus?.kind){
      const path=new URL(row.stimulus.url).pathname;
      assert.ok(path.startsWith('/assets/textbook/physics7-2023/')&&existsSync('web'+path)&&row.stimulus.altHy);
      images.add(path);
    }
  }
  assert.equal(images.size,4);
  assert.equal(practice.filter(verifiedGuide).length,62);
  assert.deepEqual(recipe.commonPolicy.deliveredSkillIds.map(id=>practice.filter(q=>q.skillId===id).length),
    prep.skills.map(s=>s.proposedPracticeBudget));
});

test('Chapter III earns readiness, uses published hints and review, and reports a change from failed to passed',async t=>{
  const {f,skills,policies,archived}=await physicsFixture(t);
  const rows=async sql=>(await f.db.query(sql)).rows;
  const dashboard=async()=>(await f.call('get-student-dashboard',selection(0))).body;
  const launch=(mode,targetSkillId)=>f.call('start-learning-session',{...selection(0),mode,targetSkillId});
  async function start(mode,targetSkillId){
    const result=await launch(mode,targetSkillId);
    assert.equal(result.status,200,mode+': '+result.body.error);
    assert.equal(result.body.session.planned_item_count,policies[mode].plannedQuestionCount);
    return result.body.session;
  }
  const seen=new Set(),hinted=new Set();
  let postErrors=0;
  async function learn(session,correct,target){
    let result;
    for(let i=0;i<=session.planned_item_count;i++){
      const {status,body}=await f.call('get-session-item',{sessionId:session.id});
      assert.equal(status,200);
      if(body.complete)return result;
      const row=archived.get(body.item.id);
      assert.ok(row&&row.promptHy===body.item.promptHy);
      if(target)assert.equal(body.skill.id,target);
      seen.add(body.item.id);
      const chosen=body.item.options.find(o=>o.content_hy===row.optionsHy[row.answer]);
      const distractor=body.item.options.find(o=>o.content_hy!==row.optionsHy[row.answer]);
      assert.ok(chosen&&distractor);
      if(!correct&&verifiedGuide(row)&&!hinted.has(row.code)){
        const hint=await f.call('get-remediation-help',{sessionId:session.id,sessionItemId:body.sessionItemId,hintState:{level:0,afterAnswer:false}});
        assert.equal(hint.status,200,hint.body.error);
        assert.ok(!hint.body.postAnswer&&hint.body.contentHy===row.guide.hint_1_hy);
        hinted.add(row.code);
      }
      const response={sessionId:session.id,sessionItemId:body.sessionItemId,itemId:body.item.id,
        response:{value:(correct?chosen:distractor).option_key}};
      const answer=await f.call('submit-answer',response);
      assert.equal(answer.status,200,answer.body.error);
      assert.equal(answer.body.grading.correct,correct);
      if(!correct&&hinted.has(row.code)&&i<4&&postErrors===0){
        const hint=await f.call('get-remediation-help',{sessionId:session.id,sessionItemId:body.sessionItemId,hintState:{level:1,afterAnswer:true}});
        assert.equal(hint.status,200,hint.body.error);
        assert.ok(hint.body.postAnswer&&hint.body.contentHy===row.guide.hint_2_hy);
        const example=await f.call('get-remediation-help',{sessionId:session.id,sessionItemId:body.sessionItemId,hintState:{level:2,afterAnswer:true}});
        assert.equal(example.status,200,example.body.error);
        assert.ok(example.body.contentHy===row.guide.worked_example_hy);
        postErrors++;
      }
      result=answer.body;
    }
    assert.fail('session exceeded policy length');
  }
  assert.equal((await launch('practice')).status,409);
  assert.equal((await rows('select * from student_skill_mastery_by_release')).length,0);
  const diagnostic=await start('diagnostic');
  await finishThroughAPI(f,diagnostic,false);
  assert.equal((await dashboard()).baseline.answered,16);
  assert.equal((await launch('mastery_check')).status,409);
  for(const skill of skills){
    const count=practice.filter(q=>q.skillId===recipe.commonPolicy.deliveredSkillIds[skills.indexOf(skill)]).length;
    for(let i=0;i<count;i+=8)await learn(await start('practice',skill),false,skill);
  }
  t.diagnostic('Practice items served: '+seen.size+', verified hints: '+hinted.size);
  assert.equal(seen.size,80);
  assert.equal(hinted.size,62);
  assert.equal(postErrors,1);
  for(const skill of policies.mastery_check.readinessSkillIds)await learn(await start('practice',skill),true,skill);
  const {skills:earned}=await dashboard();
  assert.equal(earned.filter(s=>s.requiredForReadiness&&s.ready).length,4);
  assert.equal(earned.filter(s=>!s.requiredForReadiness&&!s.ready).length,4);
  const first=await start('mastery_check');
  const failed=await finishThroughAPI(f,first,false);
  assert.equal(failed.body.finalResult.passed,false);
  assert.equal((await launch('mastery_check')).status,409);
  const review=await start('chapter_review');
  const reviewed=await learn(review,true);
  assert.equal(reviewed.chapterReview.qualifying,true);
  const second=await start('mastery_check');
  assert.notEqual(first.metadata.assessmentFormId,second.metadata.assessmentFormId);
  const passed=await finishThroughAPI(f,second,true);
  assert.equal(passed.body.finalResult.passed,true);
  assert.equal((await launch('mastery_check')).status,409);
  const final=await dashboard();
  assert.equal(final.baseline.id,diagnostic.id);
  const history=final.history.filter(s=>s.mode==='mastery_check');
  assert.equal(history.find(s=>s.id===first.id).assessmentResult.passed,false);
  assert.equal(history.find(s=>s.id===second.id).assessmentResult.passed,true);
  const {loadExactInstitutionalClassAnalytics,aggregateSchoolPerformanceAnalytics}=analyticsReaders();
  const nav=await f.call('get-student-classes');
  const c=nav.body.contexts.find(c=>c.unitId===selection(0).unitId);
  const teacher=await loadExactInstitutionalClassAnalytics(f.admin,{...c,assignmentId:c.teacherAssignmentId},[{id:id(10),enrollmentId:c.enrollmentId}]);
  assert.equal(teacher.skills.length,8);
  const latest=teacher.students[0].latestMasteryCheck;
  assert.equal(latest.assessmentResult.score.answered,10);
  assert.deepEqual(Array.from(latest.assessmentResult.groups,g=>g.answered),[10,2,4]);
  const aggregate=aggregateSchoolPerformanceAnalytics({
    enrollments:await rows('select * from institutional_class_enrollments'),
    sessions:await rows('select * from learning_sessions'),
    reviewSessions:await rows('select * from chapter_review_sessions')
  });
  const mastery=aggregate.evidenceGroups.find(g=>g.mode==='mastery_check');
  const reviewGroup=aggregate.evidenceGroups.find(g=>g.mode==='chapter_review');
  assert.equal(reviewGroup.answered,12);
  assert.equal(mastery.masteryPassed,1);
  assert.equal(mastery.answered,32);
  assert.equal(mastery.passScore.answered,20);
  assert.deepEqual(Array.from(mastery.reportingGroups,g=>g.answered),[20,4,8]);
  assert.deepEqual(f.logs,[]);
});
