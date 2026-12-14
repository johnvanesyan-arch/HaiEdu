// Validate public lesson metadata and exercise both published policies against
// synthetic content in a disposable database. Never read the private bank.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,unlinkSync,rmdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadPackets,checkPackets} from './fixtures/phase4-algebra-private.mjs';
import {readAssessmentPolicy} from '../supabase/functions/_shared/assessment-policy.mjs';
import {id,selection as other,analyticsReaders,answerBody} from './fixtures/learning-acceptance.mjs';
import {response} from './fixtures/exact-number-db.mjs';
import {algebraFixture,forms,selection,scope,skills,manifest,held,read,lessonOf,map,
  policies,subjectProgramId,unitId,curriculumReleaseId,learningModelConfigurationId} from './fixtures/phase4-algebra.mjs';

const receipt=name=>JSON.parse(read('evidence/algebra-7-'+name));
const accepted=receipt('chapter-01-owner-acceptance-20261129');
const released=receipt('chapter-01-final-release-20261130');
const {content,counts}=manifest;
const {boundedReadback}=released.publication;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const distinct=(rows,field)=>assert.equal(new Set(rows.map(r=>r[field])).size,rows.length);

test('Algebra lesson, programme, approval, registration and policy receipts agree on scope',()=>{
  const recheck=receipt('standards-reference-recheck-20261129');
  assert.equal(digest(read('content/algebra-7-chapter-01-source-map-20261128')),content.sourceMapSha256);
  assert.equal(recheck.sourceMapAsAuthoredSha256,content.sourceMapSha256);
  assert.deepEqual(map.sources.map(s=>s.id),['framework-2026','standard-2026','programme-2026']);
  assert.equal(recheck.programmeAppendixSha256,map.sources[2].appendixSha256);
  assert.equal(map.chapter.wholeOfficialThemeCompleted,false);
  assert.deepEqual([map.chapter.printedPages.start,map.chapter.printedPages.end],scope.printedPages);
  assert.equal(scope.grade,7);
  assert.equal(scope.programmeId,subjectProgramId);
  assert.equal(scope.unitId,unitId);
  assert.equal(scope.curriculumReleaseId,curriculumReleaseId);
  assert.equal(accepted.approved,true);
  for(const r of [accepted,released,receipt('chapter-01-publication-qa-20261129')]){
    assert.equal(r.manifestSha256,manifest.manifestSha256);
    assert.equal(r.registrationSha256,content.registrationSha256);
  }
  assert.equal(accepted.proposalSha256,manifest.learningContract.modelProposalSha256);
  assert.equal(released.configurationSha256,accepted.proposalSha256);
  assert.equal(boundedReadback.manifestSha256,accepted.manifestSha256);
  assert.equal(boundedReadback.release.status,'pilot');
  assert.equal(accepted.independentSmeApproved,false);
  assert.equal(boundedReadback.specialistReview,'pending');
  assert.equal(released.qa.specialistExposureValidationPassed,false);
  const mapped=new Set(map.lessons.flatMap(l=>l.programmeReferences));
  const registered=map.programmeOutcomes.map(o=>o.localPlanningId);
  assert.ok([...mapped].every(ref=>registered.includes(ref)));
  assert.deepEqual(registered.filter(ref=>!mapped.has(ref)),['P-T1-MONOMIALS','P-T3-FINANCE']);
  assert.equal(map.lessons.length,8);
  assert.equal(content.materials.length,boundedReadback.guides);
  distinct(content.materials,'id');
  distinct(content.materials,'definitionSha256');
  for(const [i,l] of map.lessons.entries()){
    assert.equal(l.section,'1.'+(i+1));
    assert.ok(l.titleHy&&l.programmeReferences.length);
    const guide=content.materials.find(g=>g.key===scope.unitCode+'-G0'+(i+1));
    assert.equal(guide.version,1);
    assert.match(guide.definitionSha256,/^[a-f0-9]{64}$/);
  }
});

test('All 80 public metadata entries match lesson quotas, response capabilities and the two disjoint forms',()=>{
  for(const key of ['code','id','immutableVersionId'])distinct(content.items,key);
  assert.equal(content.items.length,boundedReadback.items);
  for(const item of content.items){
    assert.equal(item.version,1);
    assert.match(item.code,/^ALG7-U01-S0[1-8]-(?:P|DA|DB)0[1-8]$/);
    assert.equal(item.form,item.purpose==='diagnostic'?item.code.slice(13,15):null);
    assert.ok(policies[item.purpose].responseTypes.includes(item.responseType));
  }
  const practice=content.items.filter(item=>item.purpose==='practice');
  assert.equal(practice.length,released.publication.practiceQuestions);
  assert.deepEqual(skills.map((_,i)=>practice.filter(item=>lessonOf(item)===i+1).length),[6,7,6,6,6,6,8,7]);
  assert.equal(practice.filter(item=>item.responseType==='exact_number').length,34);
  for(const form of Object.keys(forms)){
    const items=content.items.filter(item=>item.form===form);
    assert.equal(items.length,boundedReadback.forms.find(f=>f.code.endsWith(form.toLowerCase())).items);
    assert.equal(items.length,policies.diagnostic.plannedQuestionCount);
    for(const [i,skill] of skills.entries()){
      const quota=policies.diagnostic.questionCountBySkill[skill]??0;
      assert.equal(quota,i===5?0:2);
      assert.equal(items.filter(item=>lessonOf(item)===i+1).length,quota);
    }
  }
  assert.equal(content.items.filter(item=>item.responseType==='exact_number').length,released.qa.canonicalExactNumberSqlKeysPassed);
  assert.deepEqual(policies.practice.reportingGroups[1].skillIds,[skills[5]]);
  assert.deepEqual(policies.practice.reportingGroups[0].skillIds,policies.diagnostic.deliveredSkillIds);
});

test('Each accepted v5 policy parses unmodified and the empty Mastery catalogue cannot confer eligibility',()=>{
  assert.deepEqual(boundedReadback.bindings.map(b=>b.mode).sort(),['diagnostic','practice']);
  for(const binding of boundedReadback.bindings){
    const assessmentPolicy=policies[binding.mode];
    const context={unitId,curriculumReleaseId,subjectProgramId,mode:binding.mode};
    assert.equal(binding.hasPassMark,false);
    assert.equal(assessmentPolicy.schemaVersion,binding.schemaVersion);
    assert.deepEqual(readAssessmentPolicy({assessmentPolicy},context),assessmentPolicy);
    assert.throws(()=>readAssessmentPolicy({assessmentPolicy},{...context,unitId:other(0).unitId}),/assessment_policy_invalid/);
  }
  assert.equal(held.deliverable,false);
  assert.equal(held.assessmentPolicy,null);
  assert.deepEqual([held.policyBindings,held.forms,held.items,counts.chapterReviewQuestions,counts.masteryQuestions],[0,0,0,0,0]);
  assert.equal(released.publication.realTeacherTasksCreated,0);
});

async function complete(f,session,correct){
  const answered=[];
  for(let n=0;n<=session.planned_item_count;n++){
    const read=await f.call('get-session-item',{sessionId:session.id});
    assert.equal(read.status,200);
    const item=read.body;
    if(item.complete)return answered;
    assert.ok(n<session.planned_item_count);
    if(session.mode==='diagnostic'){
      assert.equal(item.session.correct,null);
      assert.equal(item.remediation.available,false);
    }
    const payload=item.item.type==='exact_number'
      ?{sessionId:session.id,sessionItemId:item.sessionItemId,itemId:item.item.id,draftRevision:0,response:response(correct?'−5/−10':'3/4')}
      :await answerBody(f.db,item,correct);
    const result=await f.call('submit-answer',payload);
    assert.equal(result.status,200);
    if(session.mode==='diagnostic')assert.equal(result.body.revealCorrect,false);
    answered.push({id:item.item.id,skill:item.skill.id});
  }
  throw Error('Missing completion');
}

for(const [form,formId] of Object.entries(forms))test('Form '+form+' unlocks practice on completion alone and keeps reporting separate',async t=>{
  const f=await algebraFixture(t);
  const rows=async(sql,...values)=>(await f.db.query(sql,values)).rows;
  // Exercise each whole form deterministically. Normal selection with both
  // available is covered separately by the browser test.
  await rows("update assessment_forms set status='draft' where id=$1",form==='DA'?forms.DB:forms.DA);
  const start=(mode,targetSkillId)=>f.call('start-learning-session',{...selection,mode,targetSkillId});
  const dashboard=async()=>{
    const result=await f.call('get-student-dashboard',selection);
    assert.equal(result.status,200);
    return result.body;
  };
  const context=(await f.call('get-student-classes')).body.contexts.find(c=>c.unitId===unitId);
  assert.equal(context.subjectProgramId,subjectProgramId);
  assert.equal(context.curriculumReleaseId,curriculumReleaseId);
  assert.equal(context.gradeNumber,scope.grade);
  assert.equal(context.unitTitleHy,map.chapter.titleHy);
  assert.equal((await f.call('get-student-dashboard',selection,f.credential(id(11),id(402)))).status,403);
  assert.equal((await f.call('get-student-dashboard',{...selection,enrollmentId:other(2).enrollmentId})).status,403);
  assert.equal((await start('practice')).body.error,'chapter_diagnostic_required');
  const {body:{session}}=await start('diagnostic');
  assert.equal(session.metadata.assessmentFormId,formId);
  assert.equal(session.planned_item_count,14);
  const correct=form==='DB';
  const answers=await complete(f,session,correct);
  const members=await rows('select item_id from assessment_form_items where form_id=$1',formId);
  assert.equal(answers.length,14);
  assert.deepEqual(answers.map(a=>a.id).sort(),members.map(r=>r.item_id).sort());
  for(const skill of skills)assert.equal(answers.filter(a=>a.skill===skill).length,skill===skills[5]?0:2);
  const initial=await dashboard();
  assert.equal(initial.baseline.assessmentResult.overallScore.percent,correct?100:0);
  assert.equal(initial.baseline.assessmentResult.groups[0].determinesPass,false);
  assert.equal(initial.practiceAccess.unlocked,true);
  assert.equal((await start('diagnostic')).body.diagnosticCompleted,true);
  assert.equal((await f.call('get-student-dashboard',other(0))).body.practiceAccess.unlocked,false);
  let practiceAnswers=0;
  for(const skill of skills){
    const {body:{session:practice}}=await start('practice',skill);
    assert.equal(practice.target_skill_id,skill);
    const items=await complete(f,practice,true);
    assert.ok(items.length>0&&items.length<=8);
    assert.ok(items.every(item=>item.skill===skill));
    practiceAnswers+=items.length;
  }
  const final=await dashboard();
  assert.deepEqual(final.baseline,initial.baseline);
  assert.equal(final.modes.mastery_check.status,'unconfigured');
  assert.equal(final.modes.chapter_review.status,'unconfigured');
  assert.equal((await start('mastery_check')).body.error,'assessment_policy_unconfigured');
  assert.equal((await start('chapter_review')).body.error,'learning_context_unavailable');
  assert.deepEqual(await rows('select id from mastery_check_attempts'),[]);
  assert.deepEqual(await rows('select id from chapter_review_sessions'),[]);
  const sessions=await rows('select * from learning_sessions');
  assert.equal(sessions.length,9);
  assert.ok(sessions.every(s=>s.curriculum_release_id===curriculumReleaseId&&s.governed_unit_id===unitId
    &&s.learning_model_configuration_id===learningModelConfigurationId&&s.status==='completed'));
  const attempts=await rows('select learning_session_item_id,correct from attempts');
  assert.equal(attempts.length,14+practiceAnswers);
  assert.equal(attempts.filter(a=>a.correct).length,(correct?14:0)+practiceAnswers);
  distinct(attempts,'learning_session_item_id');
  const {loadExactInstitutionalClassAnalytics,aggregateSchoolPerformanceAnalytics}=analyticsReaders();
  const teacher=await loadExactInstitutionalClassAnalytics(f.admin,{...context,assignmentId:context.teacherAssignmentId},
    [{id:id(10),enrollmentId:context.enrollmentId}]);
  assert.equal(teacher.skills.length,8);
  const report=teacher.students[0];
  assert.equal(report.sessions.length,9);
  assert.equal(report.masteryCheck,null);
  assert.ok(report.sessions.every(s=>s.contract.releaseId===curriculumReleaseId&&s.contract.unitId===unitId));
  const additional=report.sessions.find(s=>s.id===sessions.find(row=>row.target_skill_id===skills[5]).id);
  const extra=additional.reporting.groups.find(g=>g.key==='additional_transformations');
  assert.equal(extra.answered,additional.answered);
  assert.equal(extra.determinesPass,false);
  const school=async schoolId=>aggregateSchoolPerformanceAnalytics({
    enrollments:await rows('select * from institutional_class_enrollments where school_id=$1',schoolId),sessions,reviewSessions:[]});
  const aggregate=await school(context.schoolId);
  assert.equal(aggregate.diagnostic.averageAccuracy,correct?100:0);
  assert.equal(aggregate.diagnostic.answeredQuestions,14);
  assert.equal(aggregate.mastery.attemptedContexts,0);
  assert.equal(aggregate.mastery.passRate,null);
  assert.equal(aggregate.chapterReview.completedSessions,0);
  const practice=aggregate.evidenceGroups.find(g=>g.mode==='practice');
  assert.equal(practice.sessions,8);
  assert.equal(practice.correct,practiceAnswers);
  assert.equal((await school(id(302))).evidenceGroups.length,0);
  assert.deepEqual(f.logs,[]);
});

test('Restricted replay rejects project-local or mismatched packets without disclosing inputs',()=>{
  const denied={message:'Missing or mismatched Algebra packets outside the repository'};
  assert.throws(()=>loadPackets('.'),denied);
  const dir=mkdtempSync(join(tmpdir(),'phase4-algebra-'));
  const file=join(dir,'chapter1-practice.json');
  try{
    writeFileSync(file,'wrong version',{mode:0o600});
    assert.throws(()=>loadPackets(dir),denied);
  }finally{unlinkSync(file);rmdirSync(dir)}
});

if(process.env.HAIEDU_ALGEBRA7_PACKET_DIR)
  test('Approved Algebra packets pass original key, guide and optional task checks',()=>
    checkPackets(process.env.HAIEDU_ALGEBRA7_PACKET_DIR));
