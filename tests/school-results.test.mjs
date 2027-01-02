import test from 'node:test';
import assert from 'node:assert/strict';
import {schoolResultsModel, resultText} from '../web/school-results.mjs';

const options = {
  programmes: [{id: 'p2', label: 'Առարկա Բ'}, {id: 'p1', label: 'Առարկա Ա'}],
  classes: [{id: 'c10', name: '10Ա', isActive: true}, {id: 'c7', name: '7Ա', isActive: true}, {id: 'old', name: '6Ա', isActive: false}],
  releases: [{id: 'r1', label: 'Թողարկում 1', subjectProgramId: 'p1'}, {id: 'r2', label: 'Թողարկում 2', subjectProgramId: 'p1'}],
  units: [{id: 'u1', unitCode: 'U1', curriculumReleaseId: 'r1', label: 'Գլուխ I'}, {id: 'u2', unitCode: 'U2', curriculumReleaseId: 'r1', label: 'Գլուխ II'},
    {id: 'u1b', unitCode: 'U1', curriculumReleaseId: 'r2', label: 'Գլուխ I'}],
};
const group = (mode, classId, unitCode, day, extra = {}) => ({mode, sessions: 3, answered: 10, correct: 7, accuracy: 70, masteryPassed: 1,
  lastActivityAt: `2026-12-${day}T10:00:00Z`, context: {classId, unitCode, subjectProgramId: 'p1'},
  contract: {mode, releaseId: 'r1', unitId: null, blueprintId: 'b', ...extra}});
const model = evidenceGroups => schoolResultsModel({options, analytics: {evidenceGroups}});

test('the chapter with the newest work leads a class and earlier chapters are folded', () => {
  const [programme] = model([group('diagnostic', 'c7', 'U1', '01'), group('practice', 'c7', 'U1', '02'), group('diagnostic', 'c7', 'U2', '10')]);
  const [klass] = programme.classes;
  assert.equal(programme.label, 'Առարկա Ա');
  assert.equal(klass.lead.label, 'Գլուխ II');
  assert.equal(klass.lead.cells.practice, null, 'practice from another chapter is not borrowed');
  assert.deepEqual(klass.others.map(line => [line.label, line.version]), [['Գլուխ I', false]]);
});

test('different test versions of one chapter are never added together', () => {
  const newer = group('diagnostic', 'c7', 'U1', '09', {releaseId: 'r2'}), older = group('diagnostic', 'c7', 'U1', '03');
  const [{classes: [klass]}] = model([older, newer]);
  assert.equal(klass.lead.cells.diagnostic, newer);
  assert.equal(klass.others.length, 1);
  assert.equal(klass.others[0].version, true);
  assert.equal(klass.others[0].cells.diagnostic, older);
});

test('classes sort naturally, archived ones say so, programmes keep the filter order and empty groups are left out', () => {
  const other = group('practice', 'c7', 'U1', '04');
  other.context.subjectProgramId = 'p2';
  const programmes = model([group('practice', 'c10', 'U1', '05'), group('practice', 'c7', 'U1', '05'), group('practice', 'old', 'U1', '05'),
    {...group('mastery_check', 'c7', 'U1', '05'), sessions: 0}, group('spaced_review', 'c7', 'U1', '05'), other]);
  assert.deepEqual(programmes.map(row => row.id), ['p2', 'p1']);
  assert.deepEqual(programmes[1].classes.map(row => row.id), ['old', 'c7', 'c10']);
  assert.match(programmes[1].classes[0].label, /^6Ա.*արխիվ/i);
  assert.equal(programmes[1].classes[1].lead.cells.mastery_check, null);
  assert.deepEqual(schoolResultsModel({}), []);
});

test('a result without a comparable percentage shows its count, and no result is never zero', () => {
  assert.equal(resultText('diagnostic', null), '—');
  assert.equal(resultText('diagnostic', {accuracy: null, answered: 6, correct: 4}), '4/6');
  assert.equal(resultText('diagnostic', {accuracy: null, answered: 0, correct: 0}), '—');
  assert.equal(resultText('practice', {accuracy: 0, answered: 5, correct: 0}), '0%');
  assert.equal(resultText('mastery_check', {sessions: 8, masteryPassed: 5}), '5 / 8 անցած');
});

test('with participation every class that has pupils is listed, even before any work is finished', () => {
  const payload = {options, scope: {}, analytics: {evidenceGroups: [group('practice', 'c7', 'U1', '05')],
    classes: [{classId: 'c7', subjectProgramId: 'p1', students: 20, participating: 12}, {classId: 'c10', subjectProgramId: 'p1', students: 18, participating: 0}, {classId: 'old', subjectProgramId: 'p1', students: 9, participating: 9}]}};
  const classes = value => schoolResultsModel(value, {participation: true})[0].classes;
  assert.deepEqual(classes(payload).map(row => [row.id, row.participation, Boolean(row.lead)]),
    [['c7', {students: 20, participating: 12}, true], ['c10', {students: 18, participating: 0}, false]]);
  assert.ok(classes({...payload, scope: {classId: 'old'}}).some(row => row.id === 'old'), 'a chosen archived class is shown');
  // The school's own page asks for no participation and stays as it was.
  assert.deepEqual(schoolResultsModel(payload), model(payload.analytics.evidenceGroups));
});
