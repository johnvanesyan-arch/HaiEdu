import test from 'node:test';
import assert from 'node:assert/strict';
import {isClassInactive, matchesClassRosterFilter} from '../web/teacher-class-workspace.mjs';

const now = Date.parse('2026-11-22T12:00:00Z');
test('class inactivity uses the exact seven-day boundary, not a rounded displayed date', () => {
  assert.equal(isClassInactive({latestActivityAt: '2026-11-15T12:00:00.001Z'}, now), false);
  assert.equal(isClassInactive({latestActivityAt: '2026-11-15T12:00:00.000Z'}, now), true);
  assert.equal(isClassInactive({latestActivityAt: '2026-11-15T11:59:59.999Z'}, now), true);
});
test('missing, unreadable and future activity never creates an inactivity classification', () => {
  for (const latestActivityAt of [undefined, null, '', '  ', 'not a date', 0, '2026-11-23T12:00:00Z']) {
    assert.equal(isClassInactive({latestActivityAt}, now), false);
  }
  assert.equal(isClassInactive({latestActivityAt: '2026-11-01T00:00:00Z'}, NaN), false);
});
test('support filtering preserves the supplied classification independently of activity age', () => {
  const hasSupport = student => student.red === true;
  const old = {red: false, latestActivityAt: '2026-11-01T00:00:00Z'};
  const unknown = {red: true, latestActivityAt: null};
  assert.equal(matchesClassRosterFilter(old, 'support', hasSupport, now), false);
  assert.equal(matchesClassRosterFilter(unknown, 'support', hasSupport, now), true);
  assert.equal(matchesClassRosterFilter(old, 'inactive', hasSupport, now), true);
  assert.equal(matchesClassRosterFilter(unknown, 'inactive', hasSupport, now), false);
  assert.equal(matchesClassRosterFilter(unknown, 'all', hasSupport, now), true);
});
