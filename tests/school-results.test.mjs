import test from 'node:test';
import assert from 'node:assert/strict';
import {classAddress, classFromAddress, classResults, partOf, passTotals} from '../web/school-results.mjs';

const options = {
  programmes: [{id: 'p2', label: 'Առարկա Բ'}, {id: 'p1', label: 'Առարկա Ա'}],
  classes: [{id: 'c10', name: '10Ա', isActive: true}, {id: 'c7', name: '7Ա', isActive: true}, {id: 'old', name: '6Ա', isActive: false}],
  releases: [{id: 'r1', subjectProgramId: 'p1'}, {id: 'r2', subjectProgramId: 'p2'}],
  units: [{id: 'u1', unitCode: 'U1', curriculumReleaseId: 'r1', label: 'Գլուխ I', sequenceOrder: 1}, {id: 'u2', unitCode: 'U2', curriculumReleaseId: 'r1', label: 'Գլուխ II', sequenceOrder: 2},
    {id: 'x1', unitCode: 'U1', curriculumReleaseId: 'r2', label: 'Այլ գլուխ', sequenceOrder: 1}],
};
const unit = (unitCode, recent, extra) => ({unitCode, started: 9, diagnosticCompleted: 8, practiceCompleted: 7, checkAttempted: 4, checkPassed: 3, recent, lastActivityAt: '2026-12-10T10:00:00Z', ...extra});
const row = (classId, extra) => ({classId, subjectProgramId: 'p1', students: 20, currentStudents: 20, weeks: [10, 10, 10, 10, 10, 10, 10, 10], units: [], ...extra});
const model = (classes, school = [50, 50, 50, 50, 50, 50, 50, 50]) => classResults({options, analytics: {classes,
  activity: {currentStudents: 90, weeks: school.map(students => ({students}))}}});

test('without class figures there is no model, so nothing can be shown as zero', () => {
  assert.equal(classResults({options, analytics: {evidenceGroups: []}}), null);
  assert.equal(classResults(undefined), null);
  assert.equal(partOf(0, 0), '—');
  assert.equal(partOf(0, 5), '0 / 5');
});

test('classes keep the order of subjects, sort naturally, put archived ones last, and name chapters of their own subject', () => {
  const classes = model([row('old'), row('c10'), row('c7', {units: [unit('U2', 1), unit('U1', 1)]}), row('c7', {subjectProgramId: 'p2', units: [unit('U1', 1)]})]);
  assert.deepEqual(classes.map(item => [item.programmeId, item.classId]), [['p2', 'c7'], ['p1', 'c7'], ['p1', 'c10'], ['p1', 'old']]);
  assert.match(classes[3].label, /^6Ա.*արխիվ/i);
  assert.deepEqual(classes[0].chapters.map(item => item.label), ['Այլ գլուխ']);
  assert.deepEqual(classes[1].chapters.map(item => item.label), ['Գլուխ I', 'Գլուխ II']);
});

test('the current chapter is the one most pupils worked on lately, not the last one a single pupil opened', () => {
  const [klass] = model([row('c7', {units: [unit('U1', 12), unit('U2', 1, {lastActivityAt: '2026-12-11T10:00:00Z'})]})]);
  assert.equal(klass.lately.label, 'Գլուխ I');
  assert.equal(model([row('c7')])[0].lately, null);
});

test('the total of passes is the sum of the grid', () => {
  assert.deepEqual(passTotals(model([row('c7', {units: [unit('U1', 1), unit('U2', 1)]}), row('c10', {units: [unit('U1', 1)]})])), {passed: 9, attempted: 12});
});

test('a dropped class is named only when it is large enough and the whole school has not slowed down', () => {
  const weeks = [18, 17, 19, 15, 12, 9, 8, 6];
  const dropped = (extra, school) => model([row('c7', {weeks, ...extra})], school)[0].dropped;
  assert.equal(dropped(), true);
  assert.equal(dropped({weeks: [10, 10, 10, 10, 10, 10, 10, 7]}), false);
  assert.equal(dropped({currentStudents: 4, weeks: [4, 4, 4, 4, 4, 4, 4, 0]}), false);
  assert.equal(dropped({weeks: [0, 0, 0, 0, 0, 0, 0, 0]}), false);
  assert.equal(dropped({}, [50, 50, 50, 50, 50, 50, 50, 10]), false, 'holidays single out no class');
});

test('a class address survives unusual ids and rejects a broken one', () => {
  const item = {classId: 'a/b', programmeId: 'p 1'};
  assert.deepEqual(classFromAddress(classAddress(item)), item);
  for (const hash of ['', '#resultsPanel', '#class=', '#class=%E0']) assert.equal(classFromAddress(hash), null);
});

test('the pupils who took part are kept for each class, and an older service that does not send them is not read as zero', () => {
  const classes = model([row('c7', {participating: 12}), row('c10', {participating: 0}), row('old')]);
  assert.deepEqual(classes.map(item => [item.classId, item.participating]), [['c7', 12], ['c10', 0], ['old', null]]);
});
