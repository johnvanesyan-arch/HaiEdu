// Real platform administrator documents and controllers with made-up accounts and responses.
// This is page behaviour evidence, not hosted authorization acceptance.
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';
import {deletionRejection} from '../../web/deletion-rejection.hy.mjs';

let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => browser?.close());
const origin = 'https://platform-pages.test';
const student = {id: 'u-student', role: 'student', displayName: 'Աշակերտ Ա', email: 'student@example.test', accountStatus: 'deletion_pending', lastSignInAt: '2026-12-20T10:00:00Z'};

function world() {
  const actor = {id: 'actor', role: 'admin', displayName: 'Ադմին Ա', email: 'actor@example.test', accountStatus: 'active', lastSignInAt: '2026-12-20T10:00:00Z'};
  const user = (id, role, displayName, accountStatus = 'active') => ({id, role, displayName, email: `${id}@example.test`, accountStatus, lastSignInAt: '2026-12-20T10:00:00Z', statusChangedAt: '2026-12-10T10:00:00Z', membershipStatus: id === 'teacher-3' ? 'archived' : 'active'});
  const klass = (id, name, active = true) => ({id, name, active, subjectName: 'Առարկա Ա', academicYear: '2026–2027', studentCount: 22});
  return {
    actor, role: 'admin', aal: 'aal2',
    summary: {activeSchools: 34, activeSchoolAdmins: 12, activeTeachers: 40, activeStudents: 420, activeMasterAdmins: 1},
    attention: [
      {severity: 'critical', label: '1 դպրոց չունի ակտիվ ադմին', detail: 'Դպրոց 3', href: '#schoolsSection'},
      {severity: 'warning', label: 'Վերականգնման երկրորդ master admin չկա', detail: 'server text', href: './admin-security.html'},
      {severity: 'warning', label: '3 սպասվող հրավեր', detail: 'server text', href: './school-admin.html#pendingPanel'},
      {severity: 'warning', label: '2 բաց ջնջման հարցում', detail: 'server text', href: '#deletionsSection'},
      {severity: '', label: '4 արխիվացված հաշիվ', detail: 'server text', href: '#archiveSection'}],
    schools: Array.from({length: 34}, (_, i) => ({id: `s${i + 1}`, name: `Դպրոց ${i + 1}`, schoolCode: `CODE-${i + 1}`, adminCount: i === 2 ? 0 : 1, teacherCount: 3, studentCount: 60, classCount: 4,
      // School 2 has gone quiet, school 4 has no current year and school 5 has no pupils yet.
      learning: i === 3 ? null : i === 4 ? {pupils: 0, active: 0, lastActivityAt: null, quiet: false} : {pupils: 60, active: i === 1 ? 6 : 45, lastActivityAt: new Date(Date.now() - (i === 1 ? 12 : 0) * 864e5).toISOString(), quiet: i === 1}})),
    weeks: [210, 248, 262, 301, 334, 352, 290, 96].map((pupils, i) => ({startsOn: ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'][i], pupils})),
    admins: [user('school-admin', 'school_admin', 'Դպրոցի ադմին Ա')],
    teachers: Array.from({length: 11}, (_, i) => ({...user(`teacher-${i + 1}`, 'teacher', `Ուսուցիչ ${i + 1}`, i === 1 ? 'suspended' : 'active'), subjects: ['Առարկա Ա'], classes: i ? [] : [klass('c1', '7Ա'), klass('c9', '6Ա', false)]})),
    users: [actor, user('editor', 'content_admin', 'Խմբագիր Ա'), user('teacher-1', 'teacher', 'Ուսուցիչ 1'), user('teacher-2', 'teacher', 'Ուսուցիչ 2', 'suspended')],
    archived: [user('old', 'teacher', 'Ուսուցիչ Հին', 'archived')],
    deletions: [{id: 'd-new', user_id: 'u-student', status: 'pending', requested_at: '2026-12-20T10:00:00Z'},
      {id: 'd-ready', user_id: 'u-ready', status: 'processing', requested_at: '2026-12-19T10:00:00Z'},
      {id: 'd-staff', user_id: 'u-staff', status: 'pending', requested_at: '2026-12-18T10:00:00Z'},
      {id: 'd-done', user_id: 'gone', status: 'rejected', requested_at: '2026-11-19T10:00:00Z', resolution_code: 'duplicate_request'}],
    deletionUsers: [student, {...student, id: 'u-ready', displayName: 'Աշակերտ Բ', email: 'Ready@example.test'}, {...student, id: 'u-staff', role: 'teacher', displayName: 'Ուսուցիչ Գ', email: 'staff@example.test'}],
    audit: [{id: 'a1', actor_user_id: 'actor', actor_role: 'admin', action: 'admin.role_changed', outcome: 'success', target_user_id: 'editor', target_type: 'profile', target_key: 'editor', details: {newRole: 'content_admin'}, created_at: '2026-12-20T10:12:00Z'},
      {id: 'a2', actor_user_id: 'actor', actor_role: 'admin', action: 'admin.student_account_erased', outcome: 'success', target_user_id: null, target_type: 'profile', target_key: 'x', details: {}, created_at: '2026-12-20T09:12:00Z'},
      {id: 'a3', actor_user_id: 'actor', actor_role: 'admin', action: 'admin.auth_suspension_sync_failed', outcome: 'failed', target_user_id: 'editor', target_type: 'profile', target_key: 'editor', details: {}, created_at: '2026-11-02T10:12:00Z'}],
    invitations: [{invitation_id: 'i1', kind: 'school_admin', recipient_email: 'waiting@example.test', school_name: 'Նոր դպրոց', expires_at: '2026-12-30T10:00:00Z', expired: false},
      {invitation_id: 'i2', kind: 'school_admin', recipient_email: 'expired@example.test', school_name: 'Հին դպրոց', expires_at: '2026-12-02T10:00:00Z', expired: true},
      {invitation_id: 'i3', kind: 'teacher', recipient_email: 'teacher@example.test', school_name: 'Դպրոց 1', subject_name: 'Առարկա Ա', expires_at: '2026-12-30T10:00:00Z', expired: false}],
    factors: [{id: 'f1', status: 'verified', friendly_name: 'HaiEdu master admin', factor_type: 'totp'}],
    regions: [], placed: {}, viewers: [], report: null, safe: true,
    fail: [], refuse: {}, delay: {},
  };
}

async function open(t, path, state = world(), {width = 1280, scale = 100} = {}) {
  const context = await browser.newContext({viewport: {width, height: width < 500 ? 844 : 900}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  t.after(() => context.close());
  const page = await context.newPage(), errors = [], dialogs = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => { dialogs.push(dialog.type()); return dialogs.answer === false ? dialog.dismiss() : dialog.accept(); });
  await context.addInitScript(({state, scale}) => {
    window.__w = state;
    window.__calls = [];
    window.__auth = [];
    const w = window.__w, session = {user: {id: 'actor'}, access_token: `e30.${btoa(JSON.stringify({sub: 'actor', session_id: 'fixture', aal: w.aal, exp: Math.floor(Date.now() / 1000) + 3600})).replaceAll('=', '')}.x`};
    const refused = (status, error) => ({data: null, error: {context: new Response(JSON.stringify({error}), {status})}});
    const paged = (rows, body) => ({page: body.page, pageSize: 20, total: rows.length, rows: rows.slice((body.page - 1) * 20, body.page * 20)});
    // The service replaces these characters before it compares, so an address that has one never matches as typed.
    const searched = body => String(body.search ?? '').replace(/[%_,()]/g, ' ');
    const views = {
      overview: () => ({summary: w.summary, attention: w.attention, recentAudit: [], learning: w.noLearning ? null : {total: {pupils: 938, active: 623}, weeks: w.weeks,
        schools: w.schools.map(row => ({id: row.id, name: row.name, ...(row.learning ?? {pupils: null, active: null, lastActivityAt: null, quiet: false})}))}}),
      schools: body => { const part = row => row.learning?.pupils ? row.learning.active / row.learning.pupils : 9, found = w.schools.filter(row => row.name.includes(body.search));
        if (body.sort === 'participation' && !w.noLearning) found.sort((a, b) => part(a) - part(b));
        const {rows, ...rest} = paged(found, body); return {...rest, sort: w.noLearning ? 'name' : body.sort, learningAvailable: !w.noLearning, schools: w.noLearning ? rows.map(row => ({...row, learning: null})) : rows}; },
      school_detail: body => ({school: w.schools.find(row => row.id === body.schoolId), admins: w.admins, teachers: w.teachers, classCount: 1, studentCount: 22}),
      class_students: () => ({students: [{id: 'u-student', displayName: 'Աշակերտ Ա', email: 'student@example.test'}], total: 1}),
      accounts: body => { const {rows, ...rest} = paged((body.archived ? w.archived : w.users).filter(row => (!body.role || row.role === body.role) && (row.email + row.displayName).includes(searched(body))), body); return {...rest, users: rows}; },
      deletions: () => ({users: w.deletionUsers, deletionRequests: w.deletions}),
      audit: () => ({users: w.users, auditEvents: w.audit}),
      regions: body => regionReads[body.operation](body),
    };
    const inRegion = id => w.schools.filter(row => (w.placed[row.id] ?? null) === (id ?? null));
    const reportRows = () => [{regionId: null, name: null, schools: 6, pupils: 340}, ...w.regions.map(row => ({regionId: row.id, name: row.name, schools: inRegion(row.id).length, pupils: 170}))];
    const regionReads = {
      overview: () => ({year: 2026, regions: w.regions.map(row => ({...row, schools: inRegion(row.id).length})), report: w.report}),
      schools: body => { const {rows, ...rest} = paged(inRegion(body.regionId).filter(row => row.name.includes(body.search ?? '')), {page: 1, ...body}); return {...rest, schools: rows}; },
      region: body => ({...w.regions.find(row => row.id === body.regionId), removable: !inRegion(body.regionId).length, viewers: w.viewers,
        candidates: [{membershipId: 'm1', name: 'Դպրոցի ադմին Ա', schoolName: 'Դպրոց 1'}, {membershipId: 'm2', name: null, schoolName: 'Դպրոց 2'}].filter(row => !w.viewers.some(viewer => viewer.membershipId === row.membershipId))}),
      preview: () => ({year: 2026, published: false, rows: reportRows().map((row, index) => ({...row, shown: w.safe && index < 2}))}),
    };
    const regionChanges = {
      create: body => w.regions.push({id: `r${w.regions.length + 1}`, name: body.name}), rename: body => { w.regions.find(row => row.id === body.regionId).name = body.name; },
      remove: body => { w.regions = w.regions.filter(row => row.id !== body.regionId); }, set_school: body => { w.placed[body.schoolId] = body.regionId; },
      grant: body => w.viewers.push({id: 'v1', membershipId: body.membershipId, name: 'Դպրոցի ադմին Ա', schoolName: 'Դպրոց 1', country: body.country, expiresAt: '2027-12-28T10:00:00Z'}),
      revoke: body => { w.viewers = w.viewers.filter(row => row.id !== body.viewerId); },
      publish: body => { w.report = {year: body.year, publishedAt: '2026-12-28T10:00:00Z', rows: reportRows().map((row, index) => index < 2 ? {...row, participation: 45} : {...row, schools: null, pupils: null, participation: null})}; },
    };
    const signedIn = value => (w.signedOut ? null : value);
    window.__haieduSupabaseClient = {
      auth: {getSession: async () => ({data: {session: signedIn(session)}}), getUser: async () => ({data: {user: signedIn({id: 'actor'})}}), mfa: {getAuthenticatorAssuranceLevel: async () => ({data: {currentLevel: w.aal}})},
        onAuthStateChange: listener => { window.__auth.push(listener); return {data: {subscription: {unsubscribe() {}}}}; }},
      from: () => ({select() { return this; }, eq() { return this; }, order: async () => ({data: []}), maybeSingle: async () => ({data: {role: w.role, account_status: 'active'}})}),
      functions: {invoke: async (name, {body}) => {
        const key = `${name}:${body.operation ?? body.view ?? body.action ?? ''}`;
        window.__calls.push({name, body});
        const reply = w.fail.includes(key) ? refused(500, 'unavailable') : w.refuse[key] ? refused(...w.refuse[key])
          : name === 'get-admin-dashboard' ? {data: {actor: w.actor, ...views[body.view](body)}}
          : name === 'manage-staff-invitation' ? {data: body.action === 'list' ? {invitations: w.invitations} : body.action === 'revoke' ? (w.invitations = w.invitations.filter(row => row.invitation_id !== body.invitationId), {revoked: true}) : (w.invitations = w.invitations.map(row => row.invitation_id === body.invitationId ? {...row, expired: false} : row), {resendRequested: true})}
          : name === 'provision-staff-account' ? (body.schoolId && w.invitations.push({invitation_id: 'i9', kind: 'school_admin', school_id: body.schoolId, recipient_email: body.email, school_name: 'Դպրոց 1', expires_at: '2026-12-31T10:00:00Z', expired: false}), {data: {requestId: 'i9', delivery: w.delivery ?? 'email'}})
          : name === 'get-school-performance-analytics' ? {data: {scope: {}, options: {academicYears: [], programmes: [{id: 'p1', label: 'Առարկա Ա'}], classes: [{id: 'c1', name: '7Ա', isActive: true, subjectProgramIds: ['p1']}, {id: 'c2', name: '7Բ', isActive: true, subjectProgramIds: ['p1']}], releases: [{id: 'r1', label: 'Թողարկում 1', subjectProgramId: 'p1'}], units: [{id: 'u1', unitCode: 'U1', curriculumReleaseId: 'r1', label: 'Գլուխ I'}]}, analytics: {enrollment: {students: 22}, participation: {students: 7}, diagnostic: {completedContexts: 8, eligibleContexts: 22}, mastery: {passedContexts: 0, attemptedContexts: 0}, evidence: {completedSessions: 8, lastActivityAt: '2026-12-01T10:00:00Z'}, chapterReview: {completedSessions: 0}, activity: {windowDays: 7, currentStudents: 22, weeks: []}, classes: [{classId: 'c1', subjectProgramId: 'p1', students: 15, participating: 7, currentStudents: 15, weeks: [], units: [{unitCode: 'U1', started: 7, diagnosticCompleted: 7, practiceCompleted: 0, checkAttempted: 4, checkPassed: 3, recent: 7}]}, {classId: 'c2', subjectProgramId: 'p1', students: 7, participating: 0, currentStudents: 7, weeks: [], units: []}],
            evidenceGroups: [{mode: 'diagnostic', sessions: 8, answered: 100, correct: 58, accuracy: 58, masteryPassed: 0, lastActivityAt: '2026-12-01T10:00:00Z', context: {classId: 'c1', subjectProgramId: 'p1', unitCode: 'U1'}, contract: {mode: 'diagnostic', releaseId: 'r1', unitId: null, blueprintId: 'b1'}}]}}}
          : body.action === 'region' ? (regionChanges[body.operation](body), {data: {changed: true}})
          : {data: name === 'manage-admin-account' && body.action === 'execute_deletion' ? {deletion: {completed: true}} : {updated: true}};
        const wait = w.delay[key]?.shift?.();
        if (wait) await new Promise(resolve => setTimeout(resolve, wait));
        return reply;
      }},
    };
    window.__mfaScope = async () => ({profile: async () => ({role: 'admin', account_status: 'active'}), state: async () => ({aal: {currentLevel: w.aal}, factors: {totp: w.factors, phone: []}}), dispose() {}});
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${scale}%`; });
  }, {state, scale});
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === state.late) await new Promise(resolve => setTimeout(resolve, 1000));
    if (url.pathname === '/supabase-browser.bundle.mjs') return route.fulfill({contentType: 'text/javascript',
      body: "export const createClient=()=>window.__haieduSupabaseClient;export const createAccountMfaScope=(...args)=>window.__mfaScope(...args);export {sessionOwner as accountSessionIdentity} from './auth-session-publication.mjs';export const createReadOnlyClient=()=>({from:table=>window.__haieduSupabaseClient.from(table)});"});
    try {
      return await route.fulfill({body: await readFile(new URL('../../web' + url.pathname, import.meta.url)),
        contentType: url.pathname.endsWith('.html') ? 'text/html' : /\.m?js$/.test(url.pathname) ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream'});
    } catch { return route.fulfill({status: 404, body: ''}); }
  });
  await page.goto(`${origin}/${path}`);
  return {page, errors, dialogs};
}
const calls = (page, name, key) => page.evaluate(([name, key]) => window.__calls.filter(call => call.name === name && (!key || (call.body.view ?? call.body.action) === key)).map(call => call.body), [name, key]);
const ready = (page, id) => expect(page.locator(`#${id}[data-state="ready"]`)).toBeVisible();

test('Home shows what waits for a decision, with links to the place where it is made', async t => {
  const {page, errors} = await open(t, 'admin.html');
  await ready(page, 'overviewSection');
  const items = page.getByTestId('admin-attention').locator('li');
  await expect(items).toHaveCount(5);
  assert.deepEqual(await items.locator('a').evaluateAll(links => links.map(link => link.getAttribute('href'))), ['#schoolsSection', '#schoolsSection', '#accountsSection', '#deletionsSection', '#invitesPanel']);
  await expect(items.nth(4)).toContainText('1 հրավերի ժամկետն անցել է');
  await expect(items.nth(4)).toContainText('expired@example.test · Հին դպրոց');
  const main = await page.locator('main').innerText();
  for (const text of ['master', 'server text', 'արխիվացված', 'սպասվող']) assert.ok(!main.includes(text), text);
  await expect(page.locator('#stats .sa-stat')).toHaveCount(4);
  await page.locator('#stats .sa-stat').nth(2).click();
  await ready(page, 'accountsSection');
  assert.equal((await calls(page, 'get-admin-dashboard', 'accounts')).at(-1).role, 'teacher');
  assert.deepEqual(errors, []);
});

test('Home says so when it cannot be read, never that nothing waits, and tries again', async t => {
  const {page} = await open(t, 'admin.html', Object.assign(world(), {fail: ['get-admin-dashboard:overview']}), {width: 390});
  await expect(page.getByTestId('admin-problem')).toBeVisible();
  await expect(page.getByTestId('admin-attention')).toBeHidden();
  await expect(page.locator('#stats')).toBeHidden();
  await expect(page.locator('#consoleMessage')).toBeEmpty();
  await page.evaluate(() => { window.__w.fail = []; });
  await page.getByTestId('admin-problem').getByRole('button').click();
  await ready(page, 'overviewSection');
  await expect(page.getByTestId('admin-problem')).toBeHidden();
  await expect(page.getByTestId('admin-attention').locator('li')).toHaveCount(5);
});

test('Home does not claim an empty list while the invitations are unknown', async t => {
  const state = Object.assign(world(), {attention: [], fail: ['manage-staff-invitation:list']});
  const {page} = await open(t, 'admin.html', state);
  await expect(page.getByTestId('admin-attention')).toContainText('Հրավերները ստուգել չհաջողվեց');
  await expect(page.locator('#attentionEmpty')).toBeHidden();
  const quiet = await open(t, 'admin.html', Object.assign(world(), {attention: [], invitations: [], schools: []}));
  await expect(quiet.page.locator('#attentionEmpty')).toBeVisible();
});

test('Home shows participation as charts with the same numbers in words, and never a zero for unknown ones', async t => {
  const {page, errors} = await open(t, 'admin.html');
  await ready(page, 'overviewSection');
  const weeks = page.getByTestId('admin-weeks'), part = page.getByTestId('admin-participation');
  assert.deepEqual(await weeks.locator('tbody tr').evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.textContent).join(' '))),
    ['9 նոյ 210', '16 248', '23 262', '30 301', '7 դեկ 334', '14 352', '21 290', '28 96']);
  // The tallest and the last column carry their number; another one shows it under the pointer.
  await expect(weeks.locator('.admin-chart b').filter({visible: true})).toHaveText(['352', '96']);
  await weeks.locator('.admin-chart-column').nth(1).hover();
  await expect(weeks.locator('.admin-chart b').filter({visible: true})).toHaveText(['248', '352', '96']);
  const heights = await weeks.locator('.admin-chart-column').evaluateAll(columns => columns.map(column => column.querySelector('i').getBoundingClientRect().height / column.firstElementChild.clientHeight));
  assert.ok(Math.abs(heights[5] - 352 / 400) < .02 && Math.abs(heights[7] - 96 / 400) < .02, heights.join());
  await expect(part).toContainText('Բոլորը՝ 623 / 938 աշակերտ։');
  const rows = part.getByTestId('admin-participation-row');
  await expect(rows).toHaveCount(8);
  await expect(rows.nth(1)).toContainText('6 / 60');
  await expect(rows.nth(3)).toContainText('Ընթացիկ ուսումնական տարի չկա');
  await expect(rows.nth(4)).toContainText('Աշակերտ դեռ չկա');
  await expect(part.getByRole('link', {name: 'Դիտել բոլոր դպրոցները'})).toBeVisible();
  const quiet = page.getByTestId('admin-attention').locator('li').first();
  await expect(quiet).toContainText('1 դպրոցում վերջին 7 օրում ոչ ոք չի աշխատել');
  await expect(quiet).toContainText('Դպրոց 2');
  await quiet.getByRole('link').click();
  await ready(page, 'schoolsSection');
  await expect(page.locator('#schoolSort')).toHaveValue('activity');
  assert.deepEqual(errors, []);
  const unknown = await open(t, 'admin.html', Object.assign(world(), {noLearning: true}));
  await ready(unknown.page, 'overviewSection');
  for (const id of ['admin-weeks', 'admin-participation']) await expect(unknown.page.getByTestId(id)).toContainText('Այս թվերն այս պահին հասանելի չեն։');
  await expect(unknown.page.getByTestId('admin-attention').locator('li')).toHaveCount(4);
  assert.deepEqual(unknown.errors, []);
});

test('the school list shows who takes part and can begin with the schools that take part least', async t => {
  const {page} = await open(t, 'admin.html#schoolsSection');
  await ready(page, 'schoolsSection');
  const rows = page.locator('#schoolDirectory tbody tr');
  await expect(rows.nth(0)).toContainText('45 / 60');
  await expect(rows.nth(0)).toContainText('այսօր');
  await expect(rows.nth(1).locator('.admin-tag')).toHaveText('12 օր առաջ');
  await expect(rows.nth(2).locator('.admin-tag')).toHaveText('Ադմին չկա');
  await page.getByLabel('Դասավորել').selectOption('participation');
  await expect(rows.first()).toContainText('Դպրոց 2');
  assert.equal((await calls(page, 'get-admin-dashboard', 'schools')).at(-1).sort, 'participation');
  // Without the totals the list says so, stays by name and keeps the number of pupils.
  await page.evaluate(() => { window.__w.noLearning = true; });
  await page.getByLabel('Դասավորել').selectOption('activity');
  await expect(page.locator('#schoolLearningNote')).toBeVisible();
  await expect(page.getByLabel('Դասավորել')).toHaveValue('name');
  await expect(rows.first()).toContainText('Դպրոց 1');
  await expect(rows.first()).toContainText('60 աշակերտ');
});

test('the results of a school name every class with its pupils and keep all their filters', async t => {
  const {page, errors} = await open(t, 'admin.html#school=s3', Object.assign(world(), {admins: []}));
  await ready(page, 'schoolSection');
  await expect(page.locator('#schoolNoAdmin')).toBeVisible();
  await expect(page.locator('#schoolCode')).toHaveText('Դպրոցի կոդ՝ CODE-3 · 1 դասարան · 22 աշակերտ');
  const results = page.getByTestId('admin-school-results'), rows = results.getByTestId('school-result-row');
  await expect(results.locator('.sa-stat')).toHaveCount(4);
  await expect(results.locator('.sa-stat').nth(0)).toContainText('7 / 22');
  await expect(results.locator('.sa-stat').nth(1)).toContainText('8 / 22');
  await expect(results.locator('.sa-stat').nth(2)).toContainText('3 / 4');
  await expect(results.locator('.sa-stat').nth(3)).toContainText('վերջին աշխատանքը՝ 01.12.2026');
  await expect(rows.nth(0).getByRole('cell')).toHaveText(['7 / 15', '3 / 15'], {useInnerText: true});
  await expect(rows.getByRole('link')).toHaveCount(0);
  await expect(rows.nth(1)).toContainText('7Բ');
  await expect(rows.nth(1).getByRole('cell')).toHaveText(['0 / 7', '—'], {useInnerText: true});
  for (const name of ['Ուսումնական տարի', 'Առարկա և դասարան', 'Դասարան']) await expect(results.getByLabel(name, {exact: true})).toBeVisible();
  await expect(results.getByLabel('Թողարկում')).toBeHidden();
  await results.getByText('Լրացուցիչ ընտրություն').click();
  for (const name of ['Թողարկում', 'Գլուխ', 'Ներառել արխիվը']) await expect(results.getByLabel(name, {exact: true})).toBeVisible();
  await results.getByLabel('Դասարան', {exact: true}).selectOption('c1');
  await expect.poll(async () => (await calls(page, 'get-school-performance-analytics')).at(-1).classId).toBe('c1');
  await results.getByText('Ինչպես են հաշվվում արդյունքները').click();
  await expect(results.locator('[data-evidence]')).not.toBeEmpty();
  assert.deepEqual(errors, []);
});

test('on a narrow phone the participation and the first chapter of a class are both in view', async t => {
  for (const scale of [100, 200]) {
    const {page} = await open(t, 'admin.html#school=s1', world(), {width: scale === 100 ? 320 : 390, scale});
    await ready(page, 'schoolSection');
    const row = page.getByTestId('admin-school-results').getByTestId('school-result-row').first();
    await expect(row.getByText('7 / 15', {exact: true})).toBeVisible();
    for (const text of ['7 / 15', '3 / 15']) {
      const box = await row.getByText(text, {exact: true}).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= await page.evaluate(() => innerWidth), `${text} at ${scale}%: ${JSON.stringify(box)}`);
    }
  }
});

test('a person without a name is called so once, and the filters of the list are in view', async t => {
  const state = world();
  state.users[2].displayName = '';
  const {page} = await open(t, 'admin.html#accountsSection', state);
  await ready(page, 'accountsSection');
  const row = page.getByTestId('admin-account-row').nth(2);
  await expect(row.getByRole('rowheader')).toContainText('Անունը նշված չէ');
  assert.equal((await row.innerText()).split('teacher-1@example.test').length, 2);
  await page.getByLabel('Դեր', {exact: true}).selectOption('content_admin');
  await expect(page.getByTestId('admin-account-row')).toHaveCount(1);
  await expect(page.getByLabel('Վիճակ', {exact: true})).toBeVisible();
});

test('the history names regions, schools and deleted accounts, and shows one kind of action at a time', async t => {
  const state = world(), event = (id, action, rest) => ({id, actor_user_id: 'actor', actor_role: 'admin', outcome: 'success', target_user_id: null, target_type: 'region', target_key: 'x', details: {}, created_at: '2026-12-28T10:12:00Z', ...rest, action});
  state.audit.unshift(event('r1', 'admin.region_school_changed', {details: {school: 'Դպրոց 1', from: 'Մարզ Ա', to: null}}), event('r2', 'admin.region_renamed', {details: {name: 'Մարզ Բ', oldName: 'Մարզ Ա'}}),
    event('s1', 'admin.account_suspended', {target_type: 'user'}), event('p1', 'privacy.deletion_requested', {target_type: 'user', target_user_id: 'editor'}));
  const {page} = await open(t, 'admin.html#auditSection', state);
  await ready(page, 'auditSection');
  const events = page.getByTestId('admin-event'), only = name => page.getByRole('button', {name, exact: true}).click();
  await expect(events).toHaveCount(7);
  await only('Մարզեր');
  await expect(events).toHaveCount(2);
  await expect(events.nth(0)).toContainText('Դպրոց 1 · Մարզ Ա → Առանց մարզի');
  await expect(events.nth(1)).toContainText('Մարզ Ա → Մարզ Բ');
  await only('Հաշիվներ և դերեր');
  await expect(events).toHaveCount(3);
  await expect(events.first()).toContainText('Ջնջված հաշիվ');
  await only('Գաղտնիություն');
  await expect(events).toHaveCount(2);
  await only('Բոլորը');
  await expect(events).toHaveCount(7);
  assert.equal((await calls(page, 'get-admin-dashboard', 'audit')).length, 1, 'the filter reads nothing again');
});

test('the history explains a failed reading instead of staying blank', async t => {
  const {page} = await open(t, 'admin.html#auditSection', Object.assign(world(), {fail: ['get-admin-dashboard:audit']}));
  await expect(page.getByTestId('admin-problem')).toBeVisible();
  await page.evaluate(() => { window.__w.fail = []; location.hash = '#accountsSection'; });
  await ready(page, 'accountsSection');
  await expect(page.getByTestId('admin-problem')).toBeHidden();
});

test('an older reply never replaces a newer list, and the waiting message ends', async t => {
  const {page} = await open(t, 'admin.html#schoolsSection');
  await ready(page, 'schoolsSection');
  await page.evaluate(() => { window.__w.delay = {'get-admin-dashboard:schools': [700]}; });
  await page.locator('#schoolPager [data-next]').click();
  await page.locator('#schoolSearch').fill('Դպրոց 34');
  await page.locator('#schoolSearch').press('Enter');
  await expect(page.getByTestId('admin-school-row')).toHaveCount(1);
  await page.waitForTimeout(900);
  await expect(page.getByTestId('admin-school-row')).toHaveCount(1);
  await expect(page.getByTestId('admin-school-row')).toContainText('Դպրոց 34');
  await expect(page.locator('#consoleMessage')).toBeEmpty();
});

test('a list searches by itself after a pause, once', async t => {
  const {page} = await open(t, 'admin.html#accountsSection');
  await ready(page, 'accountsSection');
  const before = (await calls(page, 'get-admin-dashboard', 'accounts')).length;
  await page.locator('#accountSearch').pressSequentially('editor', {delay: 30});
  await expect(page.getByTestId('admin-account-row')).toHaveCount(1);
  assert.equal((await calls(page, 'get-admin-dashboard', 'accounts')).length, before + 1);
  await expect(page.locator('#accountSearch')).toBeFocused();
});

test('a school has its own address, a way back and an account link', async t => {
  const {page, errors} = await open(t, 'admin.html#schoolsSection', world(), {width: 390});
  await page.getByTestId('admin-school-row').first().click();
  await ready(page, 'schoolSection');
  assert.ok(page.url().endsWith('#school=s1'));
  await expect(page.locator('#schoolTitle')).toHaveText('Դպրոց 1');
  await expect(page.locator('.hm-role-nav [aria-current="page"]')).toHaveAttribute('href', '#schoolsSection');
  await page.reload();
  await expect(page.locator('#schoolTitle')).toHaveText('Դպրոց 1');
  // The results lead the page and are read once; the teachers are one tab away.
  const results = page.getByTestId('admin-school-results');
  await expect(results.getByTestId('school-result-row')).toHaveCount(2);
  await expect(results.locator('select').first()).toBeHidden();
  const teachers = page.getByTestId('admin-school-teachers');
  await expect(teachers).toBeHidden();
  await page.getByRole('link', {name: 'Ուսուցիչներ · 11'}).click();
  await expect(results).toBeHidden();
  assert.ok(page.url().endsWith('#school=s1/teachers'));
  await expect(teachers.locator('.admin-people > li:visible')).toHaveCount(8);
  await teachers.getByRole('button', {name: 'Ցույց տալ ևս 3-ը'}).click();
  await expect(teachers.locator('.admin-people > li:visible')).toHaveCount(11);
  await expect(teachers.locator('.admin-people > li').nth(1)).toContainText('հաշիվը՝ կասեցված');
  await expect(teachers.locator('.admin-people > li').nth(2).locator('.admin-bad')).toHaveCount(1);
  await expect(teachers.locator('.admin-people > li').nth(3).locator('.admin-bad')).toHaveCount(0);
  await teachers.locator('summary').first().click();
  await teachers.locator('[data-load-roster="c1"] > summary').click();
  await expect(teachers.locator('.admin-roster').first()).toContainText('Աշակերտ Ա');
  assert.equal((await calls(page, 'get-admin-dashboard', 'class_students')).length, 1);
  await page.getByRole('link', {name: 'Արդյունքներ', exact: true}).click();
  await expect(results.getByTestId('school-result-row')).toHaveCount(2);
  assert.equal((await calls(page, 'get-school-performance-analytics')).length, 1, 'a tab that was already read is not read again');
  assert.equal((await calls(page, 'get-admin-dashboard', 'school_detail')).length, 1);
  await page.goBack();
  await teachers.getByRole('link', {name: 'Բացել հաշիվը'}).first().click();
  await ready(page, 'accountsSection');
  await expect(page.locator('#accountSearch')).toHaveValue('teacher-1@example.test');
  assert.ok(!page.url().includes('example.test'), 'the address stays out of the URL');
  await page.goBack();
  await ready(page, 'schoolSection');
  await expect(teachers).toBeVisible();
  await page.locator('#schoolSection .sa-back').click();
  await ready(page, 'schoolsSection');
  assert.deepEqual(errors, []);
});

test('schools and their invitations are handled in one place', async t => {
  const {page, dialogs} = await open(t, 'admin.html#invitesPanel');
  await ready(page, 'schoolsSection');
  await expect(page.locator('#invitesTitle')).toBeFocused();
  await expect(page.locator('#schoolInvites li')).toHaveCount(2);
  await expect(page.locator('#teacherInvites li')).toBeHidden();
  await page.locator('#schoolInvites li').nth(1).getByRole('button', {name: 'Հեռացնել ցանկից'}).click();
  await expect(page.locator('#schoolInvites li')).toHaveCount(1);
  assert.deepEqual(dialogs, ['confirm']);
  await page.getByTestId('admin-invite-open').click();
  await expect(page.locator('#schoolName')).toBeFocused();
  await page.locator('#schoolName').fill('Դպրոց Նոր');
  await page.locator('#schoolAdminEmail').fill('new@example.test');
  await page.locator('#schoolForm button[type=submit]').click();
  await expect(page.locator('#schoolInvitePanel')).toBeHidden();
  assert.deepEqual(await calls(page, 'provision-staff-account'), [{kind: 'school_admin', schoolName: 'Դպրոց Նոր', email: 'new@example.test'}]);
  await expect(page.locator('#invitesMessage')).not.toBeEmpty();
});

test('another admin is invited from the page of the school, beside the present one', async t => {
  const {page, errors} = await open(t, 'admin.html#school=s1/admins');
  await ready(page, 'schoolSection');
  const card = page.getByTestId('admin-school-admins'), form = page.getByTestId('admin-school-invite-form'), opener = page.getByTestId('admin-school-invite-open');
  await expect(form).toBeHidden();
  await opener.click();
  await expect(form.getByLabel('Նոր ադմինի էլ. հասցե')).toBeFocused();
  await expect(form).toContainText('Ներկայիս ադմինի մուտքը չի փոխվի։');
  await form.getByRole('button', {name: 'Փակել'}).click();
  await expect(opener).toBeFocused();
  await opener.click();
  await form.getByLabel('Նոր ադմինի էլ. հասցե').fill('second@example.test');
  await page.evaluate(() => { window.__w.fail = ['provision-staff-account:']; });
  await form.getByRole('button', {name: 'Ուղարկել հրավերը'}).click();
  await expect(page.locator('#schoolAdminMessage')).toHaveClass(/is-error/);
  await expect(form.getByLabel('Նոր ադմինի էլ. հասցե')).toHaveValue('second@example.test');
  await page.evaluate(() => { window.__w.fail = []; });
  await form.getByRole('button', {name: 'Ուղարկել հրավերը'}).click();
  await expect(page.locator('#schoolAdminMessage')).toHaveClass(/is-success/);
  await expect(form).toBeHidden();
  await expect(card.getByTestId('admin-school-invite')).toContainText('second@example.test');
  assert.deepEqual((await calls(page, 'provision-staff-account')).at(-1), {kind: 'school_admin', schoolId: 's1', email: 'second@example.test'});
  await card.getByRole('link', {name: 'Բացել հրավերները'}).click();
  await ready(page, 'schoolsSection');
  await expect(page.locator('#schoolInvites li')).toHaveCount(3);
  assert.deepEqual(errors, []);
});

test('a school without an admin is offered its first one, with no word about a present admin', async t => {
  const {page} = await open(t, 'admin.html#school=s1/admins', Object.assign(world(), {admins: []}));
  await ready(page, 'schoolSection');
  await expect(page.getByTestId('admin-school-invite-open')).toHaveText('Հրավիրել ադմին');
  await page.getByTestId('admin-school-invite-open').click();
  await expect(page.getByTestId('admin-school-invite-form')).toContainText('Հրավերը գործում է 7 օր։');
  await expect(page.getByTestId('admin-school-invite-form')).not.toContainText('Ներկայիս');
});

test('an expired school invitation is sent again, while a teacher invitation can only be cancelled here', async t => {
  const {page} = await open(t, 'admin.html#invitesPanel');
  await ready(page, 'schoolsSection');
  const row = page.locator('#schoolInvites li').nth(1);
  await row.getByRole('button', {name: 'Հրավիրել կրկին'}).click();
  await expect(page.locator('#invitesMessage')).toHaveText('Նոր հրավերի հարցումն ընդունվել է։ Այն գործում է 7 օր։ Ստուգեք նաև Spam բաժինը։');
  await expect(row.getByRole('button')).toHaveText(['Վերաուղարկել', 'Չեղարկել']);
  assert.deepEqual(await calls(page, 'manage-staff-invitation', 'resend'), [{action: 'resend', invitationId: 'i2'}]);
  await page.locator('#teacherInvitesFold summary').click();
  // The service lets only the school's own admin send a teacher's invitation.
  await expect(page.locator('#teacherInvites li').getByRole('button')).toHaveText(['Չեղարկել']);
});

for (const late of ['/role-layout.js', '/admin.css', '/ux.js']) test(`a link to the invitations puts the focus there when ${late} loads late`, async t => {
  const {page} = await open(t, 'admin.html#invitesPanel', Object.assign(world(), {late}));
  await ready(page, 'schoolsSection');
  await expect(page.locator('#invitesTitle')).toBeFocused();
});

test('a refused school invitation keeps what was typed', async t => {
  const {page} = await open(t, 'admin.html#schoolsSection', Object.assign(world(), {fail: ['provision-staff-account:']}));
  await page.getByTestId('admin-invite-open').click();
  await page.locator('#schoolName').fill('Դպրոց Նոր');
  await page.locator('#schoolAdminEmail').fill('new@example.test');
  await page.locator('#schoolForm button[type=submit]').click();
  await expect(page.locator('#schoolMessage')).toHaveClass(/is-error/);
  await expect(page.locator('#schoolName')).toHaveValue('Դպրոց Նոր');
  await expect(page.locator('#schoolForm button[type=submit]')).toBeEnabled();
});

test('accounts keep their actions, protect the reader and report in view', async t => {
  const {page, dialogs} = await open(t, 'admin.html#accountsSection', world(), {width: 390});
  const rows = page.getByTestId('admin-account-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).getByRole('button')).toHaveCount(0);
  await expect(rows.nth(2).getByRole('button')).toHaveCount(1);
  await expect(page.locator('#deletionTabCount')).toHaveText('· 3');
  await rows.nth(1).getByRole('button', {name: 'Փոխել դերը'}).click();
  await expect(page.locator('#consoleMessage')).toHaveText('Փոփոխությունը պահպանված է։');
  await expect(page.locator('#consoleMessage')).toBeInViewport();
  assert.deepEqual(await calls(page, 'manage-admin-account'), [{action: 'set_role', targetUserId: 'editor', role: 'admin'}]);
  dialogs.answer = false;
  await rows.nth(2).getByRole('button', {name: 'Կասեցնել'}).click();
  assert.equal((await calls(page, 'manage-admin-account')).length, 1);
});

test('closing the reject window decides nothing; a chosen reason is sent', async t => {
  const {page, errors} = await open(t, 'admin.html#deletionsSection');
  await ready(page, 'deletionsSection');
  const reject = page.getByTestId('admin-deletion-row').first().getByRole('button', {name: 'Մերժել'}), dialog = page.getByRole('dialog');
  await reject.click();
  await expect(dialog).toContainText('Աշակերտ Ա');
  await expect(dialog.getByRole('button', {name: 'Մերժել հարցումը'})).toBeDisabled();
  await dialog.getByRole('radio').first().check();
  await dialog.getByRole('button', {name: 'Փակել'}).click();
  await expect(dialog).toBeHidden();
  await reject.click();
  await dialog.getByRole('radio').first().check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  assert.deepEqual(await calls(page, 'manage-admin-account'), []);
  await reject.click();
  await dialog.getByRole('radio', {name: /Տվյալները պետք է պահպանվեն/}).check();
  await dialog.getByRole('button', {name: 'Մերժել հարցումը'}).click();
  await expect(page.locator('#consoleMessage')).toHaveText('Հարցումը մերժվել է։');
  assert.deepEqual(await calls(page, 'manage-admin-account'), [{action: 'reject_deletion', requestId: 'd-new', resolutionCode: 'legal_hold'}]);
  assert.deepEqual(errors, []);
});

test('the reject window quotes what the person will read and offers only reasons that can apply', async t => {
  for (const [width, scale] of [[390, 100], [390, 200], [1280, 100]]) {
    const {page, errors} = await open(t, 'admin.html#deletionsSection', world(), {width, scale});
    await ready(page, 'deletionsSection');
    const rows = page.locator('#deletionRows li'), dialog = page.getByRole('dialog');
    const offered = async row => {
      await rows.nth(row).getByRole('button', {name: 'Մերժել'}).click();
      await expect(dialog).toContainText('Օգտատերն այն կտեսնի «Իմ հաշիվը» էջում');
      assert.deepEqual(await dialog.evaluate(box => [...box.querySelectorAll('.admin-choice *')].filter(e => e.getBoundingClientRect().right > box.getBoundingClientRect().right).map(e => e.textContent)), []);
      assert.deepEqual(await dialog.evaluate(box => [...box.querySelectorAll('.admin-choice small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)), [], `${width} ${scale}`);
      const codes = await dialog.getByRole('radio').evaluateAll(inputs => inputs.map(input => input.value));
      for (const code of codes) await expect(dialog.locator(`label:has(input[value=${code}])`)).toContainText(`«${deletionRejection(code).reason}»`);
      await dialog.getByRole('button', {name: 'Փակել'}).click();
      return codes;
    };
    assert.deepEqual(await offered(0), ['not_verified', 'legal_hold']);
    assert.deepEqual(await offered(2), ['not_verified', 'legal_hold', 'staff_offboarding_required']);
    assert.deepEqual(errors, []);
  }
});

test('erasing needs the student\'s own address, and staff accounts are never offered it', async t => {
  const {page} = await open(t, 'admin.html#deletionsSection');
  await ready(page, 'deletionsSection');
  const rows = page.locator('#deletionRows li'), dialog = page.getByRole('dialog');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(2)).toContainText('աշխատակցի հաշիվ');
  await expect(rows.nth(2).getByRole('button')).toHaveCount(1);
  await rows.nth(1).getByRole('button', {name: 'Ջնջել վերջնականապես'}).click();
  const erase = dialog.getByRole('button', {name: 'Ջնջել վերջնականապես'});
  await expect(erase).toBeDisabled();
  await dialog.getByRole('textbox').fill('student@example.test');
  await expect(erase).toBeDisabled();
  await dialog.getByRole('textbox').press('Enter');
  assert.deepEqual(await calls(page, 'manage-admin-account'), []);
  await dialog.getByRole('textbox').fill('ready@example.test');
  await erase.click();
  await expect.poll(async () => (await calls(page, 'manage-admin-account')).length).toBe(1);
  const [body] = await calls(page, 'manage-admin-account');
  assert.equal(body.action, 'execute_deletion');
  assert.equal(body.requestId, 'd-ready');
});

test('the history is written for a person, with codes only in the technical part', async t => {
  const {page} = await open(t, 'admin.html#auditSection');
  await ready(page, 'auditSection');
  const days = page.locator('#auditRows > section');
  await expect(days).toHaveCount(2);
  await expect(days.first().getByRole('heading')).toHaveText('20 դեկտեմբերի 2026');
  await expect(days.first()).toContainText('նոր դերը՝ Բովանդակության թիմ');
  await expect(days.first()).toContainText('Ջնջված հաշիվ');
  await expect(days.nth(1)).toContainText('Չհաջողվեց');
  assert.ok(!(await days.allInnerTexts()).join().includes('admin.'));
  await page.locator('#auditRows > details > summary').click();
  await expect(page.locator('.admin-technical').first()).toContainText('admin.role_changed');
});

test('login protection names the devices plainly and asks for a second one', async t => {
  const {page} = await open(t, 'admin-security.html');
  await expect(page.locator('#securityState')).toHaveText('Ձեր մուտքը պաշտպանված է');
  await expect(page.getByTestId('security-backup').getByRole('button')).toBeVisible();
  await expect(page.locator('#factorList li')).toHaveCount(1);
  await expect(page.locator('#factorList')).toContainText('Հիմնական սարք');
  await expect(page.locator('#factorList button')).toHaveCount(0);
  const two = world();
  two.factors.push({id: 'f2', status: 'verified', friendly_name: 'HaiEdu backup', factor_type: 'totp'});
  const second = await open(t, 'admin-security.html', two);
  await expect(second.page.locator('#factorList li')).toHaveCount(2);
  await expect(second.page.getByTestId('security-backup')).toBeHidden();
  await expect(second.page.locator('#factorPanel #addBackupBtn')).toBeVisible();
  for (const shown of [page, second.page]) assert.doesNotMatch(await shown.locator('main').innerText(), /master|MFA|AAL|Supabase/i);
});

test('the four menu items are the same on every platform page and mark the current one', async t => {
  const names = ['Գլխավոր', 'Դպրոցներ', 'Հաշիվներ', 'Պատմություն'];
  for (const [path, current] of [['admin.html', 'Գլխավոր'], ['admin.html#school=s1', 'Դպրոցներ'], ['admin.html#invitesPanel', 'Դպրոցներ'], ['admin.html#archiveSection', 'Հաշիվներ'], ['admin.html#deletionsSection', 'Հաշիվներ'], ['admin.html#auditSection', 'Պատմություն'], ['admin-security.html', null]]) {
    const {page} = await open(t, path);
    await expect(page.locator('.hm-role-nav a')).toHaveText(names);
    await expect(page.locator('.hm-role-nav [aria-current="page"]')).toHaveText(current ? [current] : []);
    await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
  }
});

test('old links to the school page bring the platform administrator to Schools', async t => {
  for (const [path, end] of [['school-admin.html', '/admin.html#schoolsSection'], ['school-admin.html#pendingPanel', '/admin.html#invitesPanel']]) {
    const {page} = await open(t, path);
    await page.waitForURL(url => url.href.endsWith(end));
    await ready(page, 'schoolsSection');
  }
  const {page} = await open(t, 'school-admin.html', Object.assign(world(), {aal: 'aal1'}));
  await page.waitForURL(/admin-security\.html$/);
});

test('school results that cannot be read say so and can be tried again', async t => {
  const {page} = await open(t, 'admin.html#school=s1', Object.assign(world(), {fail: ['get-school-performance-analytics:']}));
  await ready(page, 'schoolSection');
  const results = page.locator('#schoolResultsBody'), retry = results.getByRole('button', {name: 'Կրկին փորձել'});
  await expect(results.getByRole('status')).not.toBeEmpty();
  await page.evaluate(() => { window.__w.fail = []; });
  await retry.click();
  await expect(results.getByTestId('school-result-row')).toHaveCount(2);
  await expect(retry).toBeHidden();
});

test('the skip link moves the focus and stays on the same section', async t => {
  const {page} = await open(t, 'admin.html#accountsSection');
  await ready(page, 'accountsSection');
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page.locator('#accountsSection')).toBeVisible();
  assert.ok(page.url().endsWith('#accountsSection'));
});

test('an archived teacher\'s account opens on the archive list', async t => {
  const state = world();
  state.teachers[1].accountStatus = 'archived';
  const {page} = await open(t, 'admin.html#school=s1/teachers', state);
  await ready(page, 'schoolSection');
  const row = page.getByTestId('admin-school-teachers').locator('.admin-people > li').nth(1);
  await row.locator('summary').click();
  await row.getByRole('link').click();
  await ready(page, 'archiveSection');
  await expect(page.locator('#archiveSearch')).toHaveValue('teacher-2@example.test');
});

for (const file of ['admin.html', 'admin-security.html']) for (const scale of [100, 200]) test(`${file} keeps its margins and whole words before sign-in at 390px with ${scale}% text`, async t => {
  const {page} = await open(t, file, Object.assign(world(), {signedOut: true}), {width: 390, scale});
  const heading = page.locator('main h1:visible').first(), action = page.locator('main a:visible').first();
  await expect(heading).toBeVisible();
  await expect(action).toBeVisible();
  const [box, wrap] = await heading.evaluate(element => {
    const words = [...element.textContent.matchAll(/\p{L}+/gu)].filter(match => {
      const range = document.createRange();
      range.setStart(element.firstChild, match.index);
      range.setEnd(element.firstChild, match.index + match[0].length);
      return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1;
    });
    return [element.getBoundingClientRect().left, words.map(match => match[0])];
  });
  assert.ok(box >= 12, `the heading starts ${box}px from the edge`);
  assert.deepEqual(wrap, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});

test('an account whose address has an underscore is found from the school page and by typing it', async t => {
  const state = world(), person = state.users.find(row => row.role === 'teacher');
  person.email = 'first_last@example.test';
  Object.assign(state.teachers[0], {email: person.email, displayName: person.displayName});
  const {page} = await open(t, 'admin.html#school=s1/teachers', state);
  await ready(page, 'schoolSection');
  const row = page.getByTestId('admin-school-teachers').locator('.admin-people > li').first();
  await row.locator('summary').first().click();
  await row.getByRole('link').click();
  await ready(page, 'accountsSection');
  await expect(page.locator('#accountSearch')).toHaveValue(person.email);
  await expect(page.locator('#accountsSection')).toContainText(person.email);
  await page.locator('#accountSearch').fill('nobody@example.invalid');
  await expect(page.locator('#accountsSection')).not.toContainText(person.email);
  await page.locator('#accountSearch').fill(person.email);
  await expect(page.locator('#accountsSection')).toContainText(person.email);
});

test('nothing about the previous account survives signing out', async t => {
  const {page, errors} = await open(t, 'admin.html#deletionsSection');
  await ready(page, 'deletionsSection');
  await page.evaluate(() => { location.hash = '#school=s1'; });
  await ready(page, 'schoolSection');
  await page.evaluate(() => { location.hash = '#deletionsSection'; });
  await ready(page, 'deletionsSection');
  await page.getByTestId('admin-deletion-row').first().getByRole('button', {name: 'Մերժել'}).click();
  await page.evaluate(() => { for (const listener of window.__auth) listener('SIGNED_OUT', null); });
  await expect(page.locator('#console')).toBeHidden();
  await expect(page.getByRole('dialog')).toBeHidden();
  const text = await page.locator('main').evaluate(element => element.textContent);
  for (const secret of ['@example.test', 'Աշակերտ Ա', 'Դպրոց 1', 'CODE-1', 'Ուսուցիչ 1']) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(errors, []);
});

for (const [width, scale] of [[320, 100], [390, 100], [390, 200], [1280, 100]]) test(`every platform page fits at ${width}px with ${scale}% text`, async t => {
  for (const path of ['admin.html', 'admin.html#schoolsSection', 'admin.html#school=s1', 'admin.html#school=s1/teachers', 'admin.html#school=s1/admins', 'admin.html#accountsSection', 'admin.html#archiveSection', 'admin.html#deletionsSection', 'admin.html#auditSection', 'admin-security.html']) {
    const {page} = await open(t, path, world(), {width, scale});
    if (path.startsWith('admin.html')) await expect(page.locator('.admin-view[data-state="ready"]:visible')).toHaveCount(1);
    else await expect(page.locator('#factorList li')).toHaveCount(1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is not wider than the screen`);
    const small = await page.locator('main').evaluate(main => [...main.querySelectorAll('button, a, summary, select, input:not([type=radio])')].filter(item => item.checkVisibility() && item.getClientRects().length && item.getBoundingClientRect().height < 43).map(item => item.outerHTML.slice(0, 120)));
    assert.deepEqual(small, [], `${path} targets are large enough`);
  }
});

const changes = page => page.evaluate(() => window.__calls.filter(call => call.body.action === 'region').map(({body: {action, ...body}}) => body));
function mapped() {
  return Object.assign(world(), {regions: [{id: 'r1', name: 'Տավուշ'}, {id: 'r2', name: 'Սյունիք'}], placed: {s1: 'r1', s2: 'r1', s3: 'r1', s4: 'r2'}});
}

test('Regions start from Home: a region is added, and a school is placed in it and moved', async t => {
  const {page, errors} = await open(t, 'admin.html');
  await ready(page, 'overviewSection');
  await page.getByRole('link', {name: /^Մարզեր/}).click();
  await ready(page, 'regionsSection');
  await expect(page.locator('#regionRows')).toContainText('Մարզ դեռ չկա');
  // Before the first region there is nothing to place a school in and nothing to publish.
  await expect(page.getByTestId('admin-region-free')).toBeHidden();
  await expect(page.getByTestId('admin-region-report')).toBeHidden();
  for (const name of ['Տավուշ', 'Սյունիք']) {
    await page.getByTestId('admin-region-add').click();
    await expect(page.locator('#adminDialogSubmit')).toBeDisabled();
    await page.locator('#adminDialog').getByLabel('Մարզի անունը').fill(name);
    await page.locator('#adminDialogSubmit').click();
    await expect(page.locator('#consoleMessage')).toHaveText('Մարզն ավելացվել է։');
  }
  await expect(page.locator('#regionFreeCount')).toHaveText('· 34');
  await page.getByTestId('admin-region-school').first().getByRole('button').click();
  await page.locator('#adminDialog select').selectOption({label: 'Տավուշ'});
  await page.locator('#adminDialogSubmit').click();
  await expect(page.locator('#regionFreeCount')).toHaveText('· 33');
  await page.getByTestId('admin-region-row').filter({hasText: 'Տավուշ'}).click();
  await ready(page, 'regionSection');
  await expect(page.locator('#regionTitle')).toHaveText('Տավուշ');
  await expect(page.getByTestId('admin-region-remove')).toBeHidden();
  await page.getByTestId('admin-region-school').getByRole('button', {name: 'Տեղափոխել'}).click();
  // A region's page can be opened without the list, and never offers the region the school is in.
  assert.deepEqual(await page.locator('#adminDialog option').allTextContents(), ['Ընտրեք', 'Սյունիք', 'Առանց մարզի']);
  await page.locator('#adminDialog select').selectOption({label: 'Առանց մարզի'});
  await page.locator('#adminDialogSubmit').click();
  await expect(page.locator('#regionSchoolRows')).toContainText('դպրոց դեռ չկա');
  await page.getByTestId('admin-region-remove').click();
  await ready(page, 'regionsSection');
  await expect(page.getByTestId('admin-region-row')).toHaveCount(1);
  assert.deepEqual(await changes(page), [{operation: 'create', name: 'Տավուշ'}, {operation: 'create', name: 'Սյունիք'}, {operation: 'set_school', schoolId: 's1', regionId: 'r1'},
    {operation: 'set_school', schoolId: 's1', regionId: null}, {operation: 'remove', regionId: 'r1'}]);
  assert.deepEqual(errors, []);
});

test('a school admin is allowed to see the report for a chosen time, and the permission can be ended', async t => {
  const {page, errors} = await open(t, 'admin.html#region=r1', mapped(), {width: 390});
  await ready(page, 'regionSection');
  await page.getByTestId('admin-region-viewer-add').click();
  await expect(page.locator('#adminDialogSubmit')).toBeDisabled();
  await page.locator('#adminDialog').getByLabel('Դպրոցի ադմին').selectOption('m1');
  await page.locator('#adminDialog').getByLabel('Որքան ժամանակով').selectOption('90');
  await page.locator('#adminDialogSubmit').click();
  await expect(page.getByTestId('admin-region-viewer')).toContainText('Տեսնում է իր մարզը · մինչև 28.12.2027');
  await page.getByTestId('admin-region-viewer').getByRole('button').click();
  await expect(page.getByTestId('admin-region-viewer')).toHaveCount(0);
  assert.deepEqual(await changes(page), [{operation: 'grant', membershipId: 'm1', country: false, days: 90}, {operation: 'revoke', viewerId: 'v1'}]);
  // Nothing about the regions stays after the account changes.
  await page.evaluate(() => { for (const listener of window.__auth) listener('SIGNED_OUT', null); });
  assert.equal(await page.locator('#regionSchoolRows').textContent(), '');
  assert.deepEqual(errors, []);
});

test('the yearly report is checked first, published once, and small groups stay hidden', async t => {
  const {page, errors} = await open(t, 'admin.html#regionsSection', Object.assign(mapped(), {safe: false}));
  await ready(page, 'regionsSection');
  const publish = page.getByTestId('admin-region-publish');
  await publish.click();
  await expect(page.locator('#adminDialogBody')).toContainText('Դեռ հնարավոր չէ հրապարակել');
  await expect(page.locator('#adminDialogSubmit')).toBeDisabled();
  await page.locator('#adminDialogClose').click();
  await page.evaluate(() => { window.__w.safe = true; });
  await publish.click();
  await expect(page.getByTestId('admin-region-preview').locator('li')).toHaveCount(3);
  await expect(page.locator('#adminDialogBody')).toContainText('փոխել կամ ջնջել հնարավոր չէ');
  await page.locator('#adminDialogClose').click();
  assert.deepEqual(await changes(page), []);
  await publish.click();
  await page.locator('#adminDialogSubmit').click();
  const rows = page.getByTestId('region-report-row');
  await expect(rows.nth(0)).toContainText('Ամբողջ երկիրը');
  await expect(rows.nth(1)).toContainText('մոտ 170 աշակերտ · մասնակցել է մոտ 45%-ը');
  await expect(rows.nth(2)).toContainText('Քիչ տվյալ կա, թվերը չեն ցուցադրվում');
  await expect(publish).toBeHidden();
  assert.deepEqual(await changes(page), [{operation: 'publish', year: 2026}]);
  assert.deepEqual(errors, []);
});

test('a refused change is explained and the list stays', async t => {
  const {page} = await open(t, 'admin.html#regionsSection', Object.assign(mapped(), {refuse: {'manage-admin-account:create': [409, 'region_name_taken']}}));
  await ready(page, 'regionsSection');
  await page.getByTestId('admin-region-add').click();
  await page.locator('#adminDialog').getByLabel('Մարզի անունը').fill('Տավուշ');
  await page.locator('#adminDialogSubmit').click();
  await expect(page.locator('#consoleMessage')).toHaveText('Այս անունով մարզ արդեն կա։');
  await expect(page.getByTestId('admin-region-row')).toHaveCount(2);
  await page.evaluate(() => { location.hash = '#region=gone'; window.__w.refuse = {'get-admin-dashboard:region': [404, 'region_unavailable']}; });
  await expect(page.getByTestId('admin-problem')).toContainText('Այս մարզն այլևս չկա');
});

for (const [width, scale] of [[320, 100], [390, 100], [390, 200], [1280, 100]]) test(`the region pages and their question windows fit at ${width}px with ${scale}% text`, async t => {
  const state = Object.assign(mapped(), {viewers: [{id: 'v1', membershipId: 'm2', name: 'Դպրոցի ադմին Ա', schoolName: 'Երևանի թիվ 999 միջնակարգ դպրոց', country: true, expiresAt: '2027-12-28T10:00:00Z'}]});
  const {page, errors} = await open(t, 'admin.html#regionsSection', state, {width, scale});
  const shot = async name => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} is not wider than the screen`);
    assert.ok(await page.evaluate(() => { const box = document.querySelector('#adminDialog'); return !box.open || box.scrollWidth <= box.clientWidth; }), `${name} window`);
    if (process.env.HAIEDU_SHOTS) await page.screenshot({path: `${process.env.HAIEDU_SHOTS}/${name}-${width}-${scale}.png`, fullPage: true});
  };
  await ready(page, 'regionsSection');
  await shot('regions');
  await page.getByTestId('admin-region-publish').click();
  await expect(page.locator('#adminDialog')).toBeVisible();
  await shot('region-preview');
  await page.locator('#adminDialogSubmit').click();
  await expect(page.getByTestId('region-report-row')).toHaveCount(3);
  await shot('region-report');
  await page.getByTestId('admin-region-row').first().click();
  await ready(page, 'regionSection');
  await shot('region');
  await page.getByTestId('admin-region-viewer-add').click();
  await shot('region-viewer');
  assert.deepEqual(errors, []);
});
