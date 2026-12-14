// Rehearse with the two disposable Grade 7 courses. All progress is earned
// through the same learning handlers that serve the local student player.
import {openClassroom} from './classroom.mjs';
import {analyticsReaders,id} from '../../tests/fixtures/learning-acceptance.mjs';
import {answer,call,complete,prepare,start} from '../../tests/fixtures/phase45-journey.mjs';

async function missOneSkill(f,course) {
  await prepare(f,course);
  const target=course.skills.find(skill=>skill.required);
  const first=await complete(f,course,'mastery_check',q=>q.skillId!==target.id);
  const {passed,score}=first.result.finalResult;
  if(passed||score.correct!==score.answered-2)throw Error('Unexpected first assessment result');
}

async function prepareRetry(f,course) {
  const review=await complete(f,course,'chapter_review');
  if(!review.result.chapterReview.qualifying)throw Error('Required Review is incomplete');
  const retry=await start(f,course,'mastery_check');
  const sessionId=retry.id;
  for(let position=1;position<retry.planned_item_count;position++){
    const {item,sessionItemId}=await call(f,'get-session-item',{sessionId});
    const q=course.questions.get(item.id);
    await call(f,'submit-mastery-answer',{
      sessionId,sessionItemId,itemId:item.id,response:answer(q,item,true),
      ...(q.choices?{}:{draftRevision:0})
    });
  }

  // The learner sees only the last question. Keep this note out of all
  // learner and analytics payloads. Fail explicitly if the scenario changes.
  const {item,session}=await call(f,'get-session-item',{sessionId});
  const last=course.questions.get(item.id);
  if(session.position!==retry.planned_item_count||last.formId!==course.forms.mastery_check[1]
    ||last.choices?.[0]!=='7⁴'||!last.prompt.includes('7 · 7 · 7 · 7')){
    throw Error('The Algebra presentation prompt has changed');
  }
  return 'Ընտրեք «7⁴» տարբերակը։ Հիմքը 7 է, իսկ ցուցիչը՝ 4, քանի որ 7-ը որպես արտադրիչ կրկնվում է չորս անգամ։';
}

export async function openStory() {
  const f=await openClassroom();
  try {
    const algebra=f.courses.find(course=>course.slug==='algebra');
    const armenian=f.courses.find(course=>course.slug==='armenian');
    await missOneSkill(f,algebra);
    await missOneSkill(f,armenian);
    const presenterNote=await prepareRetry(f,algebra);
    await start(f,armenian,'chapter_review');
    return {...f,presenterNote};
  } catch(error) {
    await f.close();
    throw error;
  }
}

// Only the local fictional roster and these two exact course contexts count.
// Whitelist result fields, with no item keys, learner identity or in-progress score.
const {loadExactInstitutionalClassAnalytics,aggregateSchoolPerformanceAnalytics}=analyticsReaders();

export async function readReports(f) {
  const {contexts}=await call(f,'get-student-classes');
  const teacher=[];
  for(const course of f.courses) {
    const {slug,name,title,selection}=course;
    const context=contexts.find(row=>row.enrollmentId===selection.enrollmentId&&
      row.curriculumReleaseId===selection.curriculumReleaseId&&row.unitId===selection.unitId);
    if(!context)throw Error('Presentation enrollment is unavailable');
    const roster=await loadExactInstitutionalClassAnalytics(f.admin,
      {...context,assignmentId:context.teacherAssignmentId},[{id:id(10),enrollmentId:context.enrollmentId}]);
    const student=roster.students[0];
    const latest=student?.latestMasteryCheck;
    if(!latest?.assessmentResult)throw Error('Presentation result is unavailable');
    const {score,groups}=latest.assessmentResult;
    const active=student.activeSession;
    teacher.push({
      slug,name,title,correct:score.correct,total:score.answered,percent:score.percent,
      passed:latest.result==='passed',attempts:student.modeSummary.mastery_check.completed,
      groups:Array.from(groups,g=>({label:g.label,correct:g.correct,total:g.answered})),
      active:active?{mode:active.mode,answered:active.answered_count,total:active.planned_item_count}:null
    });
  }
  const enrollmentIds=f.courses.map(c=>c.selection.enrollmentId);
  const rows=async sql=>(await f.db.query(sql,[enrollmentIds])).rows;
  const {enrollment,mastery,chapterReview}=aggregateSchoolPerformanceAnalytics({
    enrollments:await rows('select * from institutional_class_enrollments where id=any($1)'),
    sessions:await rows('select * from learning_sessions where institutional_class_enrollment_id=any($1)'),
    reviewSessions:await rows(`select cr.* from chapter_review_sessions cr
      join learning_sessions ls on ls.id=cr.learning_session_id where ls.institutional_class_enrollment_id=any($1)`)
  });
  return {teacher,school:{
    students:enrollment.students,attemptedContexts:mastery.attemptedContexts,
    passedContexts:mastery.passedContexts,passRate:mastery.passRate,
    completedReviews:chapterReview.completedSessions,qualifyingReviews:chapterReview.qualifyingSessions
  }};
}
