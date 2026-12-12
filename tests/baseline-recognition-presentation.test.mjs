import test from 'node:test';
import assert from 'node:assert/strict';
import {baselinePresentation} from '../web/baseline-recognition-presentation.mjs';
import {homeLearningPath} from '../web/student-home-model.mjs';
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const context={enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8)};
const sample=()=>({context:{...context},baseline:{id:id(95),curriculumReleaseId:id(96),correct:12,answered:16,percent:75},
  baselineRecognition:{mappingId:id(93),compatibilityVersionId:id(94),sourceSessionId:id(95),sourceReleaseId:id(96),
    targetReleaseId:id(7),sourceEnrollmentId:id(6),targetEnrollmentId:id(6),scope:'baseline_prerequisite_only',carriesMastery:false},
  modes:{diagnostic:{status:'configured'},practice:{status:'configured'}},practiceAccess:{unlocked:true},skills:[]});
test('recognized baseline presentation requires exact source evidence and selected dashboard context',()=>{
  const data=sample(),before=JSON.stringify(data);
  assert.deepEqual(baselinePresentation(context,data),{kind:'recognized'});
  const [diagnostic,practice]=homeLearningPath(data,context);
  assert.equal(diagnostic.state,'done');assert.equal(diagnostic.label,'Մեկնարկային արդյունք');
  assert.match(diagnostic.detail,/Նախորդ ծրագրի/);assert.match(diagnostic.detail,/Նոր գնահատում չի կատարվել/);
  assert.doesNotMatch(JSON.stringify(diagnostic),/75|12\/16|76000000/);
  assert.equal(practice.state,'current');assert.equal(JSON.stringify(data),before,'Presentation never changes source scores or access');
});
test('malformed, stale and foreign provenance cannot label or attribute a recognized result',()=>{
  for(const key of ['mappingId','compatibilityVersionId','sourceSessionId','sourceReleaseId','targetReleaseId','sourceEnrollmentId','targetEnrollmentId']){
    const data=sample();data.baselineRecognition[key]='<img src=x onerror=alert(1)>';
    assert.equal(baselinePresentation(context,data).kind,'unavailable',key);
  }
  const changes=[
    d=>d.baselineRecognition.sourceSessionId=id(99),d=>d.baselineRecognition.sourceReleaseId=id(99),
    d=>d.baselineRecognition.targetReleaseId=id(99),d=>d.baselineRecognition.sourceEnrollmentId=id(99),
    d=>d.baselineRecognition.targetEnrollmentId=id(99),d=>d.baselineRecognition.sourceReleaseId=id(7),
    d=>d.baselineRecognition.unitId=id(99),d=>d.baselineRecognition.scope='mastery_transfer',
    d=>d.baselineRecognition.carriesMastery=true,d=>delete d.baselineRecognition.carriesMastery,
    d=>d.context.unitId=id(99),d=>d.context.enrollmentId=id(99),d=>d.context.curriculumReleaseId=id(99),
    d=>delete d.context,d=>delete d.baseline,d=>d.baselineRecognition=[],d=>d.baselineRecognition=false,
    d=>d.practiceAccess.unlocked=false,
  ];
  for(const change of changes){const data=sample();change(data);
    assert.equal(baselinePresentation(context,data).kind,'unavailable');
    assert.equal(homeLearningPath(data,context)[0].state,'unavailable');
  }
  assert.equal(baselinePresentation(undefined,sample()).kind,'unavailable');
});
test('native and registered legacy baselines without explicit recognition remain distinct from mapped recognition',()=>{
  const native=sample();native.baselineRecognition=null;native.baseline.curriculumReleaseId=context.curriculumReleaseId;
  assert.equal(baselinePresentation(context,native).kind,'native');
  assert.deepEqual(homeLearningPath(native,context)[0],{mode:'diagnostic',label:'Ախտորոշիչ',state:'done',detail:'Ավարտված է'});
  const legacy=sample();delete legacy.baselineRecognition;
  assert.equal(baselinePresentation(context,legacy).kind,'previous');
  assert.equal(homeLearningPath(legacy,context)[0].detail,'Ավարտված է');
  assert.equal(baselinePresentation(context,{baseline:{correct:1,answered:2}}).kind,'native');
});
