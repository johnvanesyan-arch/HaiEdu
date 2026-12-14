import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {terminologyHy} from '../web/terminology.hy.mjs';
import {dashboardTextHy} from '../supabase/functions/_shared/dashboard-copy.hy.mjs';
import {responseTextHy} from '../supabase/functions/_shared/response-copy.hy.mjs';

import {adviceTextHy} from '../supabase/functions/academic-year-workspace/ai-simulation-copy.hy.mjs';

const root = new URL('../supabase/functions/', import.meta.url);
const source = file => readFileSync(new URL(file, root), 'utf8');
const entries = names => names.map(fn => fn + '/index.ts');
const dashboardSources = [
  ...entries(['get-admin-dashboard', 'get-school-admin-overview', 'get-school-performance-analytics',
    'get-student-dashboard', 'get-teacher-dashboard', 'get-teacher-student']),
  '_shared/institutional-teacher-analytics.ts', '_shared/institutional-teacher-dashboard.ts',
  '_shared/teacher-dashboard-batch.ts',
];
const responseSources = [
  ...entries(['get-remediation-help', 'start-learning-session', 'submit-answer',
    'get-mastery-check-status', 'manage-admin-account', 'manage-content-quality']),
  '_shared/practice-diagnostic-gate.ts',
];

for (const [name, table, sources] of [
  ['dashboard', dashboardTextHy, dashboardSources],
  ['response', responseTextHy, responseSources],
]) test('the ' + name + ' catalogue supplies every declared Edge reference as plain text', () => {
  assert.ok(Object.isFrozen(table));
  const used = new Set();
  const variable = name + 'TextHy';
  for (const file of sources) {
    const text = source(file);
    const prefix = file.startsWith('_shared/') ? './' : '../_shared/';
    assert.ok(text.includes('import { ' + variable + ' } from "' + prefix + name + '-copy.hy.mjs";'), file);
    assert.doesNotMatch(text, new RegExp(variable + '\\s*\\['), file);
    for (const match of text.matchAll(new RegExp(variable + '\\.(\\w+)\\b(\\()?', 'g'))) {
      const key = match[1];
      assert.ok(Object.hasOwn(table, key), file + '/' + key);
      assert.equal(typeof table[key], match[2] ? 'function' : 'string', file + '/' + key);
      used.add(key);
    }
  }
  assert.deepEqual(used, new Set(Object.keys(table)));
  const literal = '<b>& {code}';
  for (const [key, entry] of Object.entries(table)) {
    const label = typeof entry === 'function' ? entry(literal) : entry;
    if (typeof entry === 'function') assert.ok(label.includes(literal), key);
    const fixed = label.replace(literal, '');
    assert.doesNotMatch(fixed, /[{}<>]/u, key);
    if (key === 'adminFallback') assert.equal(fixed, terminologyHy['role.admin']);
    assert.doesNotMatch(fixed, /master admin|mastery check|content reviewer/i, key);
    assert.match(fixed, /[Ա-ֆ]/u, key);
  }
});

test('Edge labels, numbers and dynamic explanations preserve terms and parameter values', () => {
  for (const role of ['teacher', 'student']) assert.equal(dashboardTextHy[role], terminologyHy['role.' + role]);
  assert.equal(dashboardTextHy.invites(7), '7 սպասվող հրավեր');
  const literal = '<b>& {code}';
  assert.equal(dashboardTextHy.practiceSkill(literal), 'Առաջարկվող միջամտություն՝ աշխատել ' + literal + ' հմտության վրա։');
  assert.equal(responseTextHy.accountBlockers(literal), 'Նախ փոխանցեք կամ կարգավորեք կապված գրառումները՝ ' + literal);
});

test('the assistance catalogue exposes only the six simulated feedback renderers',()=>{
  assert.ok(Object.isFrozen(adviceTextHy));
  assert.deepEqual(Object.keys(adviceTextHy).sort(),['author','explanation','feedback','hint','remediation','summary']);
  for(const render of Object.values(adviceTextHy))assert.equal(typeof render,'function');
});

test('Edge Armenian text outside the catalogues is limited to grading, authoring rules and durable audit records', () => {
  const exceptions = {};
  for (const name of readdirSync(root, {recursive: true})) {
    const file = name.replaceAll('\\', '/');
    if (!/\.(js|mjs|ts)$/.test(file) || ['_shared/dashboard-copy.hy.mjs', '_shared/response-copy.hy.mjs',
        'academic-year-workspace/ai-simulation-copy.hy.mjs'].includes(file)) continue;
    const matches = source(file).split('\n').filter(line => /[Ա-ֆ]/u.test(line));
    if (matches.length) exceptions[file] = matches.length;
  }
  assert.deepEqual(exceptions, {
    '_shared/grading.ts': 18,
    '_shared/remediation-authoring-validation.mjs': 4,
    'manage-remediation-guides/index.ts': 2,
  });
});
