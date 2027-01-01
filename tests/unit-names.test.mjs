// A unit's book number comes from one versioned setting and is added wherever a unit is named.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {unitNumbering} from '../web/unit-numbering.mjs';
import {unitName, unitNumber, unitOptionName} from '../web/unit-names.mjs';

const III = 'aa824efc-b407-5143-9c92-a894d97be972', OTHER = '76000000-0000-4000-8000-000000000008';

test('a numbered unit shows the number as the book prints it, whatever shape the page holds', () => {
  const name = 'Գլուխ III. Մեխանիկական շարժում', title = 'Մեխանիկական շարժում';
  for (const source of [{unitId: III, unitTitleHy: title}, {unitId: III.toUpperCase(), unitTitle: title}, {context: {unitId: III}, unitTitle: title}])
    assert.equal(unitName(source), name);
  assert.equal(unitName({unit_id: III}, title), name);
  assert.equal(unitName(III, title), name);
  assert.equal(unitNumber(III), 'Գլուխ III');
  assert.equal(unitOptionName({unitId: III, unitSequence: 3, unitTitleHy: title}), name);
});

test('a unit without a recorded number keeps its stored title, and missing values stay missing', () => {
  const title = 'Հանրահաշիվ. Գլուխ 1. Թվային և տառային արտահայտություններ';
  assert.equal(unitName({unitId: OTHER, unitTitleHy: title}), title);
  assert.equal(unitOptionName({unitId: OTHER, unitSequence: 2, unitTitleHy: title}), '2. ' + title);
  assert.equal(unitNumber({}), '');
  for (const source of [undefined, null, {}, {unitId: OTHER}]) assert.equal(unitName(source), undefined);
  assert.equal(unitName({unitId: III, unitTitle: ''}), '');
});

test('the setting is versioned, its units are distinct and it names no default course', () => {
  assert.match(unitNumbering.version, /^unit-numbering-v\d+$/);
  const ids = unitNumbering.courses.flatMap(course => Object.keys(course.units));
  assert.equal(new Set(ids).size, ids.length);
  for (const course of unitNumbering.courses) {
    assert.ok(course.word);
    assert.equal(new Set(Object.values(course.units)).size, Object.keys(course.units).length);
  }
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
});

test('no page prints a stored unit title without going through the shared name', () => {
  const web = new URL('../web/', import.meta.url), raw = [];
  for (const file of readdirSync(web).filter(name => /\.m?js$/.test(name) && !name.includes('.bundle.') && name !== 'unit-names.mjs'))
    readFileSync(new URL(file, web), 'utf8').split('\n').forEach((line, n) => {
      // Handing the stored title on to another view is right: the view that shows it adds the number.
      const rest = line.replace(/unitTitle: ?[\w.?]+[.]unitTitleHy\b/g, '').replace(/unitName\((?:[^()]|\([^()]*\))*\)/g, '');
      if (/[.]\s*(unitTitleHy|unitTitle|unit_title|title_hy_snapshot)\b/.test(rest)) raw.push(`${file}:${n + 1}`);
    });
  assert.deepEqual(raw, []);
  const passedOn = readdirSync(web).filter(name => /\.m?js$/.test(name) && !name.includes('.bundle.') && /unitTitle(Hy)?: ?unitName\(/.test(readFileSync(new URL(name, web), 'utf8')));
  assert.deepEqual(passedOn, [], 'a numbered title passed on would be numbered twice');
});

test('pupil, teacher and school views name the same unit the same way', async () => {
  const name = 'Գլուխ III. Մեխանիկական շարժում', unitTitle = 'Մեխանիկական շարժում', context = {enrollmentId: OTHER, curriculumReleaseId: OTHER, unitId: III};
  const {describeWorkItem} = await import('../web/student-work-list.mjs');
  const {skillEvidenceMarkup} = await import('../web/teacher-skill-evidence.mjs');
  const {evidenceContextMarkup} = await import('../web/analytics-provenance.mjs');
  const {historyItemMarkup, resultRowMarkup} = await import('../web/student-history.mjs');
  assert.ok(describeWorkItem({source: 'practice', row: {id: OTHER, title: 'T', state: 'not_started', questionCount: 4, context, subjectName: 'S', unitTitle}}).scope.includes(name));
  assert.ok(skillEvidenceMarkup([], '', {unitId: III, unitTitleHy: unitTitle}).includes(name));
  assert.ok(evidenceContextMarkup({options: {units: [{id: III, curriculumReleaseId: OTHER, label: unitTitle}]}}, {contract: {releaseId: OTHER, unitId: III}}).includes(name));
  const saved = {kind: 'session', id: OTHER, mode: 'practice', title: unitTitle, occurredAt: null, result: {}, context: {status: 'exact', unitId: III, unitTitle}};
  for (const markup of [historyItemMarkup, resultRowMarkup]) assert.ok(markup(saved).includes(name));
});
