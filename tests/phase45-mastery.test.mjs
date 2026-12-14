import {test} from 'node:test';
import assert from 'node:assert/strict';
import {course as algebra} from '../local/grade7/algebra.mjs';
import {course as armenian} from '../local/grade7/armenian.mjs';
import {compileCourse} from '../local/grade7/compile.mjs';
import {openClassroom} from '../local/grade7/classroom.mjs';
import {analyticsReaders,id} from './fixtures/learning-acceptance.mjs';
import {call,launch,start,complete,finish,prepare,dashboard} from './fixtures/phase45-journey.mjs';

for(const [source,expected] of [[algebra,[14,32,14,42]],[armenian,[6,24,12,36]]]){
  test(source.slug+' compiles independent whole forms, gradeable keys and familiar Review material',()=>{
    const c=compileCourse(source,60000);
    const bank=[...c.questions.values()];
    assert.deepEqual([bank.filter(q=>q.mode==='diagnostic').length,bank.filter(q=>q.mode==='practice').length,
      bank.filter(q=>q.review).length,bank.filter(q=>q.mode==='mastery_check').length],expected);
    for(const q of bank){
      assert.equal(q.template.authoringProfileVersion,'haiedu-evidence-blueprint-v1');
      assert.deepEqual(q.template.requiredEvidencePurposes,[q.evidencePurpose]);
    }
    assert.equal(new Set(bank.map(q=>q.templateId)).size,bank.length);
    assert.equal(new Set(bank.map(q=>q.familyId)).size,bank.length);
    assert.ok(bank.filter(q=>q.review).every(q=>q.mode==='practice'&&!q.formId&&q.hint&&q.worked));
    for(const s of c.skills){
      const own=bank.filter(q=>q.skillId===s.id);
      assert.equal(own.filter(q=>q.review).length,s.required?2:0);
      assert.equal(c.policies.mastery_check.readinessSkillIds.includes(s.id),s.required);
      for(const form of c.forms.mastery_check)assert.equal(own.filter(q=>q.formId===form).length,s.required?2:0);
    }
    for(const mutate of [
      x=>x.localOnly=false,
      x=>x.skills[0].practice[0].evidencePurpose='unclassified',
      x=>x.skills[0].mastery.pop(),
      x=>x.skills[0].practice.pop(),
      x=>x.skills[0].example=x.skills[0].practice[0].worked,
      x=>x.skills[0].mastery[1][0].prompt=' '+x.skills[0].practice[0].prompt+' ',
      x=>x.skills[0].mastery[1][0].hint='օգնություն',
      x=>x.skills[0].mastery[2][0]={evidencePurpose:'application',prompt:'ա',choices:['ա','Ա']},
      x=>x.skills[0].mastery[2][0]={evidencePurpose:'application',prompt:'բ',exact:'3/0'},
      x=>x.skills[0].mastery[2][0]={evidencePurpose:'application',prompt:'գ',accepted:['այո',' այո']},
      x=>x.skills[0].mastery[2][0]={evidencePurpose:'application',prompt:'դ',choices:['գ','դ'],exact:'1'}
    ]){
      const copy=structuredClone(source);
      mutate(copy);
      assert.throws(()=>compileCourse(copy,60000));
    }
  });
}

async function classroom(t){
  const f=await openClassroom();
  t.after(()=>f.close());
  return f;
}

async function blocked(f,c,mode='mastery_check',exhausted=false){
  const r=await launch(f,c,mode);
  assert.equal(r.status,exhausted?403:409,mode+' '+r.body.error);
  if(exhausted)assert.equal(r.body.error,'learning_context_unavailable');
  assert.ok(!r.body.session);
}

function distributedErrors(count){
  const missed=new Set();
  return q=>{
    if(missed.size===count||missed.has(q.skillId))return true;
    missed.add(q.skillId);
    return false;
  };
}

async function reports(f,c,passed){
  const {loadExactInstitutionalClassAnalytics,aggregateSchoolPerformanceAnalytics}=analyticsReaders();
  const rows=async(sql,...values)=>(await f.db.query(sql,values)).rows;
  const context=(await call(f,'get-student-classes')).contexts.find(x=>x.unitId===c.selection.unitId);
  const teacher=await loadExactInstitutionalClassAnalytics(f.admin,{...context,assignmentId:context.teacherAssignmentId},
    [{id:id(10),enrollmentId:context.enrollmentId}]);
  const report=teacher.students[0];
  const count=c.policies.mastery_check.plannedQuestionCount;
  assert.equal(teacher.skills.length,c.skills.length);
  assert.ok(report.sessions.every(s=>s.contract.releaseId===context.curriculumReleaseId&&s.contract.unitId===context.unitId));
  const latest=report.latestMasteryCheck;
  assert.equal(latest.result,passed?'passed':'failed');
  assert.equal(Boolean(report.masteryCheck),passed);
  assert.equal(latest.assessmentResult.score.correct,passed?count-3:0);
  assert.ok(latest.assessmentResult.groups.every(g=>g.determinesPass&&g.answered===2));
  const data={sessions:await rows('select * from learning_sessions'),reviewSessions:await rows('select * from chapter_review_sessions')};
  const enrollments=await rows('select * from institutional_class_enrollments where id=$1',context.enrollmentId);
  const school=aggregateSchoolPerformanceAnalytics({...data,enrollments});
  assert.equal(school.mastery.attemptedContexts,1);
  assert.equal(school.mastery.passRate,passed?100:0);
  assert.equal(school.chapterReview.completedSessions,3);
  assert.equal(school.chapterReview.qualifyingSessions,2);
  assert.equal(school.evidenceGroups.find(g=>g.mode==='mastery_check').answered,3*count);
  assert.equal(school.evidenceGroups.find(g=>g.mode==='chapter_review').answered,3*count);
  assert.ok(school.evidenceGroups.every(g=>g.context.subjectProgramId===context.subjectProgramId));
  for(const changed of [{academic_year_id:id(312)},{school_id:id(302)},{teacher_assignment_id:id(999)}]){
    const other=aggregateSchoolPerformanceAnalytics({...data,enrollments:[{...enrollments[0],...changed}]});
    assert.equal(other.evidenceGroups.length,0);
  }
}

test('One learner in two subjects earns readiness, fails each independent criterion, passes at the boundary and receives separate reports',async t=>{
  const f=await classroom(t);
  const [a,b]=f.courses;
  for(const c of f.courses){
    await blocked(f,c,'practice');
    const {initial,practice,ready}=await prepare(f,c,false);
    assert.equal(ready.baseline.assessmentResult.overallScore.percent,0);
    assert.equal(ready.baseline.id,initial.session.id);
    assert.equal(ready.skills.filter(s=>s.requiredForReadiness&&s.ready).length,c.skills.filter(s=>s.required).length);
    assert.ok(practice.every(p=>new Set(p.items.map(i=>i.id)).size===4));
    assert.ok(ready.skills.filter(s=>!s.requiredForReadiness).every(s=>!s.ready));
    await blocked(f,c,'chapter_review');
    const first=await complete(f,c,'mastery_check',q=>q.skillId!==c.skills[0].id);
    const result=first.result.finalResult;
    assert.ok(result.score.percent>c.minimumPercent);
    assert.equal(result.score.correct,first.items.length-2);
    assert.equal(result.passed,false);
    assert.deepEqual(result.skillResults.filter(s=>!s.correct).map(s=>s.skillId),[c.skills[0].id]);
    await blocked(f,c);
    if(c===a)assert.equal((await dashboard(f,b)).practiceAccess.unlocked,false);
  }
  assert.equal((await f.call('get-student-dashboard',{...a.selection,enrollmentId:b.selection.enrollmentId})).status,403);
  assert.equal((await f.call('get-student-dashboard',a.selection,f.credential(id(11),id(402)))).status,403);
  for(const c of f.courses){
    const review=await start(f,c,'chapter_review');
    const resumed=await start(f,c,'chapter_review');
    assert.equal(review.id,resumed.id);
    const active=await launch(f,c,'mastery_check');
    assert.equal(active.body.session.id,review.id);
    assert.equal(active.body.session.mode,'chapter_review');
    const run=await finish(f,c,review);
    assert.equal(run.result.chapterReview.qualifying,true);
    assert.equal(new Set(run.items.map(q=>q.id)).size,c.policies.chapter_review.plannedQuestionCount);
    if(c===a)await blocked(f,b);
    const below=await complete(f,c,'mastery_check',distributedErrors(4));
    assert.equal(below.result.finalResult.passed,false);
    assert.ok(below.result.finalResult.skillResults.every(s=>s.correct>=1));
    assert.equal(below.result.finalResult.score.correct,below.items.length-4);
    await blocked(f,c);
    const secondReview=await complete(f,c,'chapter_review');
    assert.equal(secondReview.result.chapterReview.qualifying,true);
    const pass=await complete(f,c,'mastery_check',distributedErrors(3));
    assert.equal(pass.result.finalResult.passed,true);
    assert.equal(pass.result.finalResult.score.correct,pass.items.length-3);
    assert.equal(pass.session.metadata.assessmentFormId,c.forms.mastery_check[2]);
    await blocked(f,c,'mastery_check',true);
    const extra=await complete(f,c,'chapter_review');
    assert.equal(extra.result.chapterReview.qualifying,false);
    assert.equal(extra.result.chapterReview.lifecycleState,'mastery_passed');
    await blocked(f,c,'mastery_check',true);
    const end=await dashboard(f,c);
    assert.equal(end.baseline.assessmentResult.overallScore.percent,0);
    assert.equal(end.history.filter(s=>s.mode==='mastery_check'&&s.assessmentResult.passed).length,1);
    await reports(f,c,true);
  }
  const {aggregateSchoolPerformanceAnalytics}=analyticsReaders();
  const school=aggregateSchoolPerformanceAnalytics({
    enrollments:(await f.db.query('select * from institutional_class_enrollments where school_id=$1',[id(301)])).rows,
    sessions:(await f.db.query('select * from learning_sessions')).rows,
    reviewSessions:(await f.db.query('select * from chapter_review_sessions')).rows});
  assert.equal(school.mastery.passedContexts,2);
  assert.equal(school.diagnostic.averageAccuracy,null);
  assert.equal(school.evidenceGroups.length,8);
  assert.deepEqual(f.logs,[]);
});

test('Three unsuccessful whole forms leave only voluntary Review, even with a perfect baseline',async t=>{
  const f=await classroom(t);
  for(const c of f.courses){
    await prepare(f,c);
    const seen=new Set();
    for(const [attempt,form] of c.forms.mastery_check.entries()){
      const failure=await complete(f,c,'mastery_check',()=>false);
      assert.equal(failure.result.finalResult.passed,false);
      assert.equal(failure.session.metadata.assessmentFormId,form);
      for(const q of failure.items){
        assert.ok(!seen.has(q.id));
        seen.add(q.id);
      }
      await blocked(f,c,'mastery_check',attempt===2);
      const repeat=await complete(f,c,'chapter_review',()=>false);
      assert.equal(repeat.result.chapterReview.qualifying,attempt<2);
      if(attempt===2)assert.equal(repeat.result.chapterReview.lifecycleState,'mastery_failed_final');
    }
    await blocked(f,c,'mastery_check',true);
    assert.equal(seen.size,c.policies.mastery_check.plannedQuestionCount*3);
    await reports(f,c,false);
  }
  assert.deepEqual(f.logs,[]);
});

test('Practice gives graduated help, a perfect baseline alone does not earn admission, and assessment answers stay deferred',async t=>{
  const f=await classroom(t);
  for(const c of f.courses){
    await complete(f,c,'diagnostic',async(q,body,index)=>{
      if(!index){
        const res=await f.call('get-remediation-help',{sessionId:body.session.id,sessionItemId:body.sessionItemId,
          hintState:{level:0,afterAnswer:false}});
        assert.equal(res.body.error,'help_not_available_in_assessment');
      }
      return true;
    });
    await blocked(f,c);
    assert.equal((await dashboard(f,c)).baseline.assessmentResult.overallScore.percent,100);
    const seen=new Set();
    for(const skill of c.skills){
      const learning=await complete(f,c,'practice',async(q,body)=>{
        if(!seen.has(q.id)){
          seen.add(q.id);
          for(const [level,expected] of [q.hint,skill.strategy,skill.example].entries()){
            const step=await call(f,'get-remediation-help',{sessionId:body.session.id,sessionItemId:body.sessionItemId,
              hintState:{level,afterAnswer:false}});
            assert.equal(step.level,level+1);
            assert.equal(step.contentHy,expected);
            assert.notEqual(step.contentHy,q.worked);
            assert.equal(step.moreHelpAvailable,level<2);
          }
        }
        return false;
      },skill.id);
      assert.equal(learning.items.length,c.policies.practice.plannedQuestionCount);
    }
    const bank=[...c.questions.values()].filter(q=>q.mode==='practice');
    assert.equal(seen.size,bank.length);
    assert.equal((await dashboard(f,c)).skills.filter(s=>s.ready).length,0);
    await blocked(f,c);
    for(const s of c.skills.filter(s=>s.required))await complete(f,c,'practice',undefined,s.id);
    const first=await start(f,c,'mastery_check');
    const {items,result}=await finish(f,c,first,async(q,body,index)=>{
      if(!index){
        const help=await f.call('get-remediation-help',{sessionId:first.id,sessionItemId:body.sessionItemId,
          hintState:{level:0,afterAnswer:false}});
        assert.equal(help.body.error,'help_not_available_in_assessment');
      }
      assert.equal(body.session.correct,null);
      return true;
    });
    assert.ok(result.finalResult.passed);
    assert.ok(items.every(item=>!seen.has(item.id)));
    await blocked(f,c);
  }
  assert.deepEqual(f.logs,[]);
});
