import * as rateFeedbackBindings from '../web/rate-budget-feedback.mjs';
import * as rateBudgetBindings from '../supabase/functions/_shared/rate-budget.mjs';
import * as busyRetry from '../supabase/functions/_shared/curriculum-busy-retry.mjs';
import * as invitationEmail from '../supabase/functions/_shared/staff-invitation-email.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const actor = '123e4567-e89b-42d3-a456-426614174000';
const school = '223e4567-e89b-42d3-a456-426614174000';
const subject = '323e4567-e89b-42d3-a456-426614174000';
const invited = '423e4567-e89b-42d3-a456-426614174000';

async function invoke(name, body, { active = true, permitted = true, registerError = null,
  inviteError = null, earlier = null, linkError = null, revokeError = null, busy = 0, actorRole = body.kind === 'school_admin' ? 'admin' : 'school_admin',
  aal = 'aal2' } = {}) {
  let handler;
  const calls = [];
  const token = `x.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.x`;
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: actor } }, error: null }),
      resetPasswordForEmail: async (email, options) => {
        calls.push({ method: 'password_link', email, options });
        return { data: {}, error: linkError };
      },
      admin: {
        inviteUserByEmail: async (email, options) => {
          calls.push({ method: 'email_invite', email, options });
          return { data: { user: { id: invited } }, error: inviteError };
        },
      },
    },
    rpc: async (method, params) => {
      calls.push({ method, params });
      if (method === 'service_authorize_staff_invite_14b') return { data: permitted, error: null };
      if (method === 'service_register_staff_invite_14b') return { data: registerError ? null : invited, error: registerError };
      if (busy && /accept|teacher_subject/.test(method)) { busy--; return { data: null, error: { message: 'curriculum_transition_busy' } }; }
      if (method === 'service_find_staff_reinvite_14b') return { data: earlier, error: null };
      if (method === 'service_revoke_teacher_subject_14b' && revokeError) return { data: null, error: revokeError };
      if (method === 'service_accept_staff_invite_14b') return { data: { schoolId: school, membershipId: subject }, error: null };
      return { data: true, error: null };
    },
    from: table => {
      assert.equal(table, 'profiles');
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({
          data: { role: actorRole, account_status: 'active' }, error: null,
        }),
      };
      return query;
    },
  };
  const source = readFileSync(`supabase/functions/${name}/index.ts`, 'utf8')
    .replace(/^import .*;\n/gm, '');
  vm.runInNewContext(stripTypeScriptTypes(source), Object.assign({...rateBudgetBindings, ...invitationEmail, ...busyRetry,
    retryWhileBusy: run => busyRetry.retryWhileBusy(run, async () => {}),
    createClient: () => client, hasActiveLiveSession: async () => active,
    Deno: { env: { get: () => 'configured' }, serve: fn => { handler = fn; } },
    Response, console, atob,
  },rateFeedbackBindings));
  const response = await handler(new Request('https://test.invalid', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json(), calls };
}

const schoolInvite = {
  kind: 'school_admin', email: 'school.admin@example.test',
  schoolName: 'School One',
};
test('only verified platform authority can send a first-school invitation', async () => {
  const denied = await invoke('provision-staff-account', schoolInvite, { permitted: false });
  assert.equal(denied.status, 403);
  assert.equal(denied.calls.some(x => x.method === 'email_invite'), false);
  const good = await invoke('provision-staff-account', schoolInvite);
  assert.equal(good.status, 201);
  assert.equal(good.calls[0].params.p_actor, actor);
  assert.equal(good.calls[1].email, schoolInvite.email);
  assert.equal(good.calls[1].options.redirectTo, 'https://www.haiedu.am/account-access');
  assert.equal(good.calls[2].params.p_recipient, invited);
  assert.equal(good.calls[2].params.p_school_code, null);
  const supplied = await invoke('provision-staff-account', { ...schoolInvite, schoolCode: 'SCHOOL-ONE' });
  assert.equal(supplied.status, 400);
  assert.equal(supplied.calls.length, 0);
  const weakSession = await invoke('provision-staff-account', schoolInvite, { aal: 'aal1' });
  assert.equal(weakSession.status, 403);
  assert.equal(weakSession.body.error, 'mfa_required');
  assert.equal(weakSession.calls.length, 0);
});

test('teacher invite binds school and subject; registration failure never deletes Auth identity', async () => {
  const payload = { kind: 'teacher', email: 'teacher@example.test', schoolId: school, subjectId: subject };
  const denied = await invoke('provision-staff-account', { ...payload, schoolName: 'Wrong' });
  assert.equal(denied.status, 400);
  assert.equal(denied.calls.length, 0);
  const result = await invoke('provision-staff-account', payload, { registerError: { message: 'deny' } });
  assert.equal(result.status, 403);
  assert.equal(result.calls[2].params.p_school, school);
  assert.equal(result.calls[2].params.p_subject, subject);
  assert.equal(result.calls.some(x => x.method === 'delete_unprivileged_user'), false);
});

test('email quota failure is reported without registering a teacher invitation', async () => {
  const payload = { kind: 'teacher', email: 'teacher@example.test', schoolId: school, subjectId: subject };
  const result = await invoke('provision-staff-account', payload, {
    inviteError: { code: 'over_email_send_rate_limit', status: 429 },
  });
  assert.equal(result.status, 429);
  assert.equal(result.body.error, 'email_rate_limited');
  assert.deepEqual(result.calls.map(x => x.method), ['service_authorize_staff_invite_14b', 'email_invite']);
});

test('acceptance derives the recipient from the live session', async () => {
  const result = await invoke('accept-staff-account', { p_recipient: invited });
  assert.equal(result.status, 200);
  assert.equal(result.calls[0].method, 'service_accept_staff_invite_14b');
  assert.equal(result.calls[0].params.p_recipient, actor);
  const inactive = await invoke('accept-staff-account', {}, { active: false });
  assert.equal(inactive.status, 403);
  assert.equal(inactive.calls.length, 0);
});

test('a platform admin can invite another admin to one existing school, never with a school name', async () => {
  const joined = { kind: 'school_admin', email: 'second@example.test', schoolId: school };
  const good = await invoke('provision-staff-account', joined);
  assert.equal(good.status, 201);
  assert.equal(good.calls[0].params.p_school, school);
  const registered = good.calls.find(x => x.method === 'service_register_staff_invite_14b').params;
  assert.deepEqual([registered.p_school, registered.p_school_name, registered.p_subject], [school, null, null]);
  for (const wrong of [{ schoolName: 'School One' }, { subjectId: subject }, { schoolId: 'bad' }, { schoolId: 7 }]) {
    const refused = await invoke('provision-staff-account', { ...joined, ...wrong });
    assert.equal(refused.status, 400);
    assert.equal(refused.calls.length, 0);
  }
  const weak = await invoke('provision-staff-account', joined, { aal: 'aal1' });
  assert.equal(weak.body.error, 'mfa_required');
});

test('an address that already opened an earlier invitation gets a password link, others stay refused', async () => {
  const exists = { inviteError: { code: 'email_exists', status: 422 } };
  const refused = await invoke('provision-staff-account', schoolInvite, exists);
  assert.deepEqual([refused.status, refused.body.error], [403, 'staff_invitation_unavailable']);
  assert.ok(!refused.calls.some(x => ['service_register_staff_invite_14b', 'password_link'].includes(x.method)));
  const again = await invoke('provision-staff-account', schoolInvite, { ...exists, earlier: invited });
  assert.deepEqual([again.status, again.body.delivery], [201, 'email']);
  assert.deepEqual(again.calls.map(x => x.method), ['service_authorize_staff_invite_14b', 'email_invite',
    'service_find_staff_reinvite_14b', 'service_register_staff_invite_14b', 'password_link']);
  assert.equal(again.calls.at(-1).options.redirectTo, 'https://www.haiedu.am/account-access');
  const unsent = await invoke('provision-staff-account', schoolInvite, { ...exists, earlier: invited, linkError: { code: 'over_email_send_rate_limit' } });
  assert.deepEqual([unsent.status, unsent.body.delivery], [201, 'failed']);
  const other = await invoke('provision-staff-account', schoolInvite, { inviteError: { code: 'unexpected_failure' }, earlier: invited });
  assert.equal(other.status, 403);
  assert.ok(!other.calls.some(x => x.method === 'service_find_staff_reinvite_14b'));
});

test('a subject with an open class is refused with its own reason', async () => {
  const body = { action: 'revoke', authorizationId: subject };
  const inUse = await invoke('manage-teacher-subject', body, { revokeError: { message: 'teacher_subject_in_use' } });
  assert.deepEqual([inUse.status, inUse.body.error], [409, 'teacher_subject_in_use']);
  const other = await invoke('manage-teacher-subject', body, { revokeError: { message: 'anything else' } });
  assert.deepEqual([other.status, other.body.error], [403, 'teacher_subject_unavailable']);
  assert.equal((await invoke('manage-teacher-subject', body)).body.revoked, true);
});

test('a short busy moment is waited out, a long one is named, and nothing else is tried twice', async () => {
  const passed = await invoke('accept-staff-account', {}, { busy: 2 });
  assert.deepEqual([passed.status, passed.body.activated, passed.calls.length], [200, true, 3]);
  const stuck = await invoke('accept-staff-account', {}, { busy: 9 });
  assert.deepEqual([stuck.status, stuck.body.error, stuck.calls.length], [503, 'staff_invitation_busy', 4]);
  const body = { action: 'revoke', authorizationId: subject };
  assert.equal((await invoke('manage-teacher-subject', body, { busy: 1 })).body.revoked, true);
  assert.equal((await invoke('manage-teacher-subject', body, { revokeError: { message: 'teacher_subject_in_use' } })).calls.length, 1);
});
