import test from 'node:test';
import assert from 'node:assert/strict';
import { teacherDate, teacherDateTime } from '../web/teacher-dates.mjs';

test('teacher dates have fixed numeric order and local calendar/time fields', () => {
  const local = new Date(2026, 0, 2, 3, 4, 59);
  assert.equal(teacherDate(local), '02.01.2026');
  assert.equal(teacherDateTime(local), '02.01.2026 03:04');
  assert.equal(teacherDateTime(local.toISOString()), '02.01.2026 03:04');
  assert.equal(teacherDateTime(local.getTime()), '02.01.2026 03:04');
});

test('missing or invalid teacher timestamps stay neutral', () => {
  for (const value of [undefined, null, '', ' ', 'not-a-date', '2026-99-99', NaN, Infinity, true, false, {}, new Date(NaN)]) {
    assert.equal(teacherDate(value), null);
    assert.equal(teacherDateTime(value), null);
  }
});

test('every page uses the shared numeric dates instead of locale data the browser may lack', async () => {
  const {numericDate, numericDateTime} = await import('../web/local-dates.mjs');
  assert.equal(numericDate('2026-12-24T21:30:00Z', {timeZone: 'Asia/Yerevan'}), '25.12.2026');
  assert.equal(numericDateTime('2026-12-24T20:05:00Z', {timeZone: 'Asia/Yerevan'}), '25.12.2026 00:05');
  const {readdir, readFile} = await import('node:fs/promises');
  const root = new URL('../web/', import.meta.url), offenders = [];
  for (const file of (await readdir(root)).filter(name => /\.m?js$/.test(name) && !name.includes('.bundle.'))) {
    const source = await readFile(new URL(file, root), 'utf8');
    if (/\.toLocale(?:Date|Time)String\(|new Date\([^)]*\)\.toLocaleString\(|date\.toLocaleString\(/.test(source)) offenders.push(file);
    // hy-AM is safe only where the parts are reordered by name.
    // assessment.js is an archived page pinned by its fingerprint; it names the month in words.
    if (file !== 'assessment.js' && /DateTimeFormat\(["']hy-AM["'][\s\S]{0,160}?\)\s*\.format\(/.test(source)) offenders.push(file);
  }
  assert.deepEqual(offenders, []);
});
