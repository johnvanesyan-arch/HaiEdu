import test from 'node:test';
import assert from 'node:assert/strict';
import { additionalFixtures, additionalContexts, ownNavigation, ownStudentClasses } from '../scripts/qa-programme-fixtures.mjs';
import {readFile} from 'node:fs/promises';

const f = { schoolId:'school-a',classId:'class-a',assignmentId:'assignment-a',studentId:'student-a',teacherId:'teacher-a',adminId:'admin-a' };
const c = { ...f,baseClassId:f.classId,baseAssignmentId:f.assignmentId,classId:'extra-class',teacherAssignmentId:'extra-assignment',enrollmentId:'extra-enrollment',subjectProgramId:'extra-programme',curriculumReleaseId:'extra-release',unitId:'extra-unit' };
const manifest = { schemaVersion:'haiedu-designated-programme-fixtures-v1',dedicatedQa:true,contexts:[c] };

test('multiple subject classes require the exact designated people and base assignment',()=>{
  assert.deepEqual(additionalContexts(f,manifest),[c]);
  for(const k of ['schoolId','studentId','teacherId','adminId','classId','assignmentId']) assert.deepEqual(additionalContexts({...f,[k]:'other'},manifest),[]);
  assert.throws(()=>additionalContexts(f,{...manifest,dedicatedQa:false}));
});
test('navigation admits exact extra programme contexts and rejects foreign or mixed identities',()=>{
  const original={schoolId:f.schoolId,classId:f.classId};
  assert.equal(ownNavigation([original,c],f,manifest),true);
  for(const k of ['schoolId','classId','teacherAssignmentId','enrollmentId','subjectProgramId','curriculumReleaseId','unitId']) assert.equal(ownNavigation([original,{...c,[k]:'other'}],f,manifest),false,k);
  assert.equal(ownNavigation([],f,manifest),false);
});
test('class projection requires all registered classes exactly once and rejects arbitrary same-school classes',()=>{
  const classes=[{id:f.classId},{id:c.classId}];
  assert.equal(ownStudentClasses({classes},f,manifest),true);
  for(const x of [classes.slice(0,1),[classes[0],classes[0]],[...classes,{id:'other'}],[classes[0],{id:'other'}]]) assert.equal(ownStudentClasses({classes:x},f,manifest),false);
});
test('existing synthetic fixtures retain the original single-class contract',()=>{
  const other={...f,studentId:'unregistered'};
  assert.equal(ownStudentClasses({classes:[{id:f.classId}]},other,manifest),true);
  assert.equal(ownNavigation([c],other,manifest),false);
});

test('three releases in one programme retain exact unit scopes but count their class once',()=>{
  const next={...c,curriculumReleaseId:'next-release',unitId:'next-unit'};
  const third={...c,curriculumReleaseId:'third-release',unitId:'third-unit'};
  const multi={...manifest,contexts:[c,next,third]};
  assert.equal(ownStudentClasses({classes:[{id:f.classId},{id:c.classId}]},f,multi),true);
  assert.equal(ownStudentClasses({classes:[{id:f.classId},{id:c.classId},{id:c.classId}]},f,multi),false);
  assert.equal(ownNavigation([c,next,third],f,multi),true);
  const crossUnits=[c,next,third].flatMap(left=>[c,next,third].filter(right=>right!==left).map(right=>({...left,unitId:right.unitId})));
  for(const mixed of [...crossUnits,{...next,enrollmentId:'other'},{...third,teacherAssignmentId:'other'}])
    assert.equal(ownNavigation([c,mixed],f,multi),false);
});

test('the published non-audio units retain exact designated enrolments and reject unregistered or mixed scopes',async()=>{
  const published=JSON.parse(await readFile(new URL('../docs/content/english-7-units-04-05-nonaudio-manifest.json',import.meta.url),'utf8')).units;
  const releases=new Set(published.map(u=>u.release));
  for(const side of ['A','B']){
    const base=additionalFixtures.contexts.find(c=>c.side===side);
    const fixture={schoolId:base.schoolId,studentId:base.studentId,teacherId:base.teacherId,adminId:base.adminId,classId:base.baseClassId,assignmentId:base.baseAssignmentId};
    const own=additionalContexts(fixture);
    const targets=published.map(u=>own.filter(c=>c.curriculumReleaseId===u.release&&c.unitId===u.unit));
    assert.ok(targets.every(rows=>rows.length===1),'both newly published unit/release pairs must be explicitly designated');
    const scopes=targets.map(([row])=>row);
    assert.ok(scopes.every(c=>c.classId===base.classId&&c.enrollmentId===base.enrollmentId&&c.teacherAssignmentId===base.teacherAssignmentId&&c.subjectProgramId===base.subjectProgramId));
    assert.equal(ownNavigation(scopes,fixture),true);
    assert.equal(ownStudentClasses({classes:[{id:fixture.classId},{id:base.classId}]},fixture),true);
    const previous={...additionalFixtures,contexts:additionalFixtures.contexts.filter(c=>!releases.has(c.curriculumReleaseId))};
    assert.equal(ownNavigation(scopes,fixture,previous),false,'the earlier manifest must reject these additional scopes');
    for(const row of scopes){
      for(const key of ['schoolId','classId','teacherAssignmentId','enrollmentId','subjectProgramId','curriculumReleaseId','unitId']){
        assert.equal(ownNavigation([{...row,[key]:'unregistered'}],fixture),false,key);
      }
      const other=scopes.find(c=>c.unitId!==row.unitId);
      assert.equal(ownNavigation([{...row,unitId:other.unitId}],fixture),false,'release and unit cannot be mixed');
    }
  }
});

test('Unit6 admission adds only the two verified enrolment scopes and preserves mixed-context refusals',async()=>{
  const {units:[unit]}=JSON.parse(await readFile(new URL('../docs/content/english-7-unit-06-nonaudio-manifest.json',import.meta.url),'utf8'));
  const previous={...additionalFixtures,contexts:additionalFixtures.contexts.filter(c=>c.curriculumReleaseId!==unit.release)};
  for(const side of ['A','B']){
    const base=additionalFixtures.contexts.find(c=>c.side===side);
    const fixture={schoolId:base.schoolId,studentId:base.studentId,teacherId:base.teacherId,adminId:base.adminId,classId:base.baseClassId,assignmentId:base.baseAssignmentId};
    const targets=additionalContexts(fixture).filter(c=>c.curriculumReleaseId===unit.release);
    assert.equal(targets.length,1);
    const [target]=targets;
    assert.equal(target.unitId,unit.unit);
    assert.ok(['classId','enrollmentId','teacherAssignmentId','subjectProgramId'].every(k=>target[k]===base[k]));
    assert.equal(ownNavigation([target],fixture),true);
    assert.equal(ownNavigation([target],fixture,previous),false);
    assert.equal(ownStudentClasses({classes:[{id:fixture.classId},{id:base.classId}]},fixture),true);
    for(const key of ['schoolId','classId','teacherAssignmentId','enrollmentId','subjectProgramId','curriculumReleaseId','unitId'])
      assert.equal(ownNavigation([{...target,[key]:'unregistered'}],fixture),false,key);
    assert.equal(ownNavigation([{...target,unitId:base.unitId}],fixture),false,'old unit cannot be mixed with Unit6 release');
    assert.equal(ownNavigation([{...base,unitId:unit.unit}],fixture),false,'Unit6 unit cannot be mixed with an earlier release');
  }
});
