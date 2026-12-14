import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {terminologyHy} from '../web/terminology.hy.mjs';
import {hyText} from '../web/locale.hy.mjs';
import {authMailReview, renderAuthMail} from '../scripts/render-auth-mail.mjs';

const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const actions = {
  confirmation: 'account.confirmEmail',
  invite: 'account.setPassword',
  magic_link: 'account.signIn',
  recovery: 'account.recoverPassword',
  email_change: 'account.confirmChange',
};
const notifications = [
  'password_changed_notification', 'email_changed_notification',
  'mfa_factor_enrolled_notification', 'mfa_factor_unenrolled_notification',
];

test('Auth drafts keep exactly one provider link per action and no links or identity substitutions in notices', () => {
  const packet = authMailReview();
  assert.deepEqual(packet, JSON.parse(source('supabase/proposals/auth-mail/review.hy.json')));
  assert.equal(packet.review, 'pending');
  assert.deepEqual(Object.keys(packet.templates), [...Object.keys(actions), ...notifications]);
  for (const [kind, {subject, html}] of Object.entries(packet.templates)) {
    assert.match(subject, /^HaiEdu — [Ա-Ֆ]/u, kind);
    assert.doesNotMatch(subject, /[{}<>\r\n]/u, kind);
    assert.match(html, /^<div lang="hy"/, kind);
    assert.doesNotMatch(html, /https?:|<img|<script|<form|<iframe|mailto:/i, kind);
    const link = 'href="{{ .ConfirmationURL }}"';
    const expected = Object.hasOwn(actions, kind) ? 1 : 0;
    assert.equal(html.split(link).length - 1, expected, kind);
    assert.equal(html.match(/<a\b/g)?.length ?? 0, expected, kind);
    assert.doesNotMatch(html.replace(link, ''), /[{}]/, kind);
    if (expected) assert.ok(html.includes('<a ' + link + '>' + terminologyHy[actions[kind]] + '</a>'), kind);
  }
  for (const kind of ['constructor', '__proto__', 'unknown']) assert.throws(() => renderAuthMail(kind), /unknown_auth_mail/);
});

test('active Auth flows are covered by the reviewed source inventory', () => {
  // Recognize direct SDK calls only. An additional call or wrapper requires a fresh review.
  const inventory = {};
  for (const root of ['web', 'supabase/functions']) {
    for (const name of readdirSync(new URL('../' + root, import.meta.url), {recursive: true})) {
      if (!/\.(js|mjs|ts)$/.test(name) || name.endsWith('.bundle.mjs')) continue;
      const file = root + '/' + name.replaceAll('\\', '/');
      const calls = [...source(file).matchAll(/\bauth\s*\.\s*(?:admin\.)?(signUp|inviteUserByEmail|signInWithOtp|resetPasswordForEmail|updateUser|resend|reauthenticate|linkIdentity|unlinkIdentity|mfa\.(?:enroll|unenroll))\s*\(/g)];
      if (calls.length) inventory[file] = calls.map(call => call[1]).sort();
    }
  }
  assert.deepEqual(inventory, {
    'web/account-access.js': ['resetPasswordForEmail', 'signUp', 'updateUser', 'updateUser'],
    'web/privacy.js': ['resetPasswordForEmail', 'updateUser'],
    'web/supabase-browser.mjs': ['mfa.enroll', 'mfa.unenroll', 'mfa.unenroll'],
    'supabase/functions/provision-staff-account/index.ts': ['inviteUserByEmail'],
    'supabase/functions/manage-staff-invitation/index.ts': ['inviteUserByEmail'],
    'supabase/functions/provision-student-account/index.ts': ['inviteUserByEmail', 'signInWithOtp'],
  });
});

test('the working year terms and shared browser labels match the policy and Auth templates', () => {
  assert.ok(Object.isFrozen(terminologyHy));
  const policy = source('docs/academic-year-rollover-localization-policy.md').split('### 14.3')[1].split('### 14.4')[0];
  const labels = [...policy.matchAll(/^\| [^|]+ \| ([Ա-Ֆ][^|]+) \|$/gmu)].map(row => row[1]);
  assert.equal(labels.length, 10);
  assert.deepEqual(labels, [
    'year.academicYears', 'year.progression', 'year.teacherAssignments', 'year.unresolvedCases',
    'year.classroomConflicts', 'year.previousYears', 'year.accountRecovery', 'year.currentAssignments',
    'year.previousClasses', 'account.data',
  ].map(key => terminologyHy[key]));
  for (const [key, term] of Object.entries({
    'control.signIn': 'account.signIn',
    'html.account-access.loginPassword': 'account.password',
    'html.account-access.loginEmail': 'account.email',
    'html.account-access.h2.4': 'account.setPassword',
    'html.account-access.h2.3': 'account.recoverPassword',
    'html.privacy.h3': 'account.changeEmail',
    'html.privacy.dt.3': 'account.email',
  })) assert.equal(hyText[key], terminologyHy[term], key);
  for (const role of ['teacher', 'student', 'admin', 'school_admin', 'content_admin', 'parent']) {
    assert.equal(hyText['privacy.role.' + role], terminologyHy['role.' + role]);
  }
});
