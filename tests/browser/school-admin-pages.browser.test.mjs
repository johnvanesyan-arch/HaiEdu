// Real school admin documents and controllers with made-up accounts and responses.
// This is page behaviour evidence, not hosted authorization acceptance.
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';
import {wordBreaks} from '../fixtures/word-boundaries.mjs';

let browser;
before(async () => { browser = await chromium.launch({headless: true}); });
after(async () => browser?.close());
const origin = 'https://school-pages.test';

function world() {
  const klass = (id, name, isActive = true) => ({id, classId: id, name, isActive, subjectProgramIds: ['p1'], subjectName: 'Առարկա Ա', academicYear: '2026–2027'});
  const teacher = (id, display_name, classes = [], membership_status = 'active') => ({membership_id: id, display_name, email: `${id}@example.test`,
    membership_status, account_status: 'active', subjects: [{nameHy: 'Առարկա Ա'}], classes});
  const year = new Date().getUTCFullYear();
  return {
    role: 'school_admin',
    schools: [{id: 's1', name: 'Դպրոց Մեկ', school_code: 'CODE-1'}],
    years: [{id: 'y1', label: 'Այս տարի', starts_on: `${year}-01-01`, ends_on: `${year + 1}-12-31`, status: 'active'}, {id: 'y0', label: 'Նախորդ տարի', starts_on: '2020-09-01', ends_on: '2021-05-31', status: 'archived'}],
    teachers: [teacher('t1', 'Ուսուցիչ Ա', [klass('c1', '7Ա'), klass('c2', '7Բ'), klass('c9', '6Ա', false)]), teacher('t2', 'Ուսուցիչ Բ'),
      teacher('t3', 'Ուսուցիչ Գ', [], 'archived'), teacher('t4', 'Ուսուցիչ Դ', [], 'ended')],
    subjects: [{id: 'sub-a', nameHy: 'Առարկա Ա'}, {id: 'sub-b', nameHy: 'Առարկա Բ'}],
    invitations: [{invitation_id: 'i1', kind: 'teacher', recipient_email: 'waiting@example.test', school_id: 's1', subject_name: 'Առարկա Ա', expires_at: `${year}-12-30T10:00:00Z`, expired: false},
      {invitation_id: 'i2', kind: 'teacher', recipient_email: 'expired@example.test', school_id: 's1', subject_name: 'Առարկա Ա', expires_at: `${year}-01-02T10:00:00Z`, expired: true}],
    pupils: [], offers: {incoming: [], outgoing: []},
    fail: [], refuse: {},
  };
}

async function open(t, path, state = world(), {width = 1280, scale = 100} = {}) {
  const context = await browser.newContext({viewport: {width, height: 900}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  t.after(() => context.close());
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await context.addInitScript(({state, scale}) => {
    window.__w = state;
    window.__calls = [];
    window.__auth = [];
    const w = window.__w, encode = value => btoa(JSON.stringify(value)).replaceAll('=', '');
    const session = {user: {id: 'actor'}, access_token: `e30.${encode({sub: 'actor', session_id: 'fixture', aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600})}.x`};
    const refused = (status, error) => ({data: null, error: {context: new Response(JSON.stringify({error}), {status})}});
    const group = (mode, unit, day, extra) => ({mode, sessions: 8, answered: 100, correct: 58, accuracy: 58, masteryPassed: 5, lastActivityAt: `2026-12-${day}T10:00:00Z`,
      context: {classId: 'c1', subjectProgramId: 'p1', unitCode: unit}, contract: {mode, releaseId: 'r1', unitId: null, blueprintId: `b-${mode}-${unit}`, ...extra}});
    const week = 7 * 86400000, now = Date.now(), unit = (unitCode, [started, diagnosticCompleted, practiceCompleted, checkAttempted, checkPassed], recent) =>
      ({unitCode, started, diagnosticCompleted, practiceCompleted, checkAttempted, checkPassed, recent, lastActivityAt: new Date(now - 86400000).toISOString()});
    const figures = (body, none) => ({
      activity: {windowDays: 7, currentStudents: none ? 0 : 84, weeks: [40, 44, 50, 52, 48, 55, 49, 58].map((students, index) =>
        ({from: new Date(now - (8 - index) * week).toISOString(), to: new Date(now - (7 - index) * week).toISOString(), students: none ? 0 : students}))},
      classes: none ? [] : [
        {classId: 'c1', subjectProgramId: 'p1', students: 24, currentStudents: 24, weeks: w.weeks ?? [18, 17, 19, 20, 18, 19, 17, 18], units: [unit('U1', [24, 22, 20, 14, 11], 3), unit('U2', [20, 17, 12, 8, 5], 15)]},
        {classId: 'c2', subjectProgramId: 'p1', students: 25, currentStudents: 23, weeks: [18, 17, 19, 15, 12, 9, 8, 5], units: [unit('U1', [20, 18, 9, 4, 0], 6)]},
      ].filter(row => !body.classId || row.classId === body.classId)});
    const analytics = body => {
      const classes = w.teachers.flatMap(row => row.classes), none = !classes.length;
      return {scope: {...body, academicYearId: body.academicYearId || (w.years[0]?.id ?? null)},
        options: {academicYears: w.years, programmes: none ? [] : [{id: 'p1', label: 'Առարկա Ա · 7-րդ դասարան'}], classes,
          releases: none ? [] : [{id: 'r1', label: 'Թողարկում 1', subjectProgramId: 'p1'}],
          units: none ? [] : [{id: 'u1', unitCode: 'U1', curriculumReleaseId: 'r1', sequenceOrder: 1, label: w.chapterLabels?.[0] ?? 'Գլուխ I'}, {id: 'u2', unitCode: 'U2', curriculumReleaseId: 'r1', sequenceOrder: 2, label: w.chapterLabels?.[1] ?? 'Գլուխ II'}]},
        analytics: {enrollment: {students: none ? 0 : body.classId ? 20 : 84, contexts: none ? 0 : 102}, participation: {students: none ? 0 : body.classId ? 7 : 61},
          diagnostic: {completedContexts: none ? 0 : 66, eligibleContexts: none ? 0 : 102}, mastery: {passedContexts: none ? 0 : 11, attemptedContexts: none ? 0 : 18},
          chapterReview: {completedSessions: none ? 0 : 5}, ...(w.oldService ? {} : figures(body, none)), evidence: {exactSessions: none ? 0 : 20},
          evidenceGroups: none ? [] : [group('diagnostic', 'U1', '01'), group('diagnostic', 'U2', '10'), group('practice', 'U2', '11'), group('mastery_check', 'U2', '12')]}};
    };
    const respond = (name, body) => {
      if (name === 'get-school-performance-analytics') return {data: analytics(body)};
      if (name === 'get-school-teachers') return {data: {teachers: w.teachers.map(row => ({...row, subjects: row.subjects.map(subject => ({authorizationId: `${row.membership_id}-${subject.nameHy}`,
        openClasses: row.classes.filter(item => item.isActive && item.subjectName === subject.nameHy).length, ...subject}))}))}};
      if (name === 'get-school-admin-overview') return {data: {schools: w.schools.map(school => ({id: school.id, name: school.name,
        teachers: w.teachers.filter(row => row.membership_status === 'active').map(row => ({membershipId: row.membership_id, displayName: row.display_name, email: row.email, accountStatus: row.account_status,
          subjects: row.subjects.map(subject => ({id: w.subjects.find(item => item.nameHy === subject.nameHy)?.id, name: subject.nameHy})),
          // This read only knows the class's own flag, not that its year was archived.
          classes: row.classes.map(item => ({id: item.id, name: item.name, isActive: true, academicYear: item.academicYear, gradeLabel: '7-րդ դասարան',
            subject: {name: item.subjectName}, students: w.withoutStudents?.includes(item.id) ? [] : [{displayName: 'Աշակերտ Ա', email: 'student@example.test'}]}))}))}))}};
      if (name === 'get-school-subject-options') return {data: {subjects: w.subjects}};
      if (name === 'manage-school-academic-year') {
        if (body.action === 'list') return {data: {years: w.years}};
        if (body.action === 'region_report') return w.region === 'failed' ? refused(500, 'region_request_failed') : {data: w.region ?? {access: false}};
        if (body.action === 'create') { w.years = [{id: 'new', label: body.label, starts_on: body.startsOn, ends_on: body.endsOn, status: 'active'}]; return {data: {yearId: 'new'}}; }
        if (body.action === 'prepare') { w.years = [...w.years.filter(row => row.id !== 'next'), {id: 'next', label: body.label, starts_on: body.startsOn, ends_on: body.endsOn, status: 'draft'}]; return {data: {yearId: 'next'}}; }
        if (body.action === 'transfers') return {data: {transfers: w.offers}};
        const year = w.years.find(row => row.id === body.yearId);
        if (body.action === 'pupils') return {data: {list: {year: {id: year.id, label: year.label, status: year.status}, previousYear: null,
          grades: [6, 7, 8, 9].map(number => ({id: `g${number}`, number, label: `${number}-րդ դասարան`, ready: number === 7})),
          pupils: w.pupils.map(row => year.status === 'draft' || w.moved ? {...row, fromGradeId: row.gradeId, fromLabel: row.classLabel, gradeId: null, classLabel: '', outcome: null, version: 0, ...row.next}
            : {...row, fromGradeId: null, fromLabel: '', outcome: null, version: 0, ...row.now})}}};
        if (body.action === 'place') {
          for (const change of body.changes) {
            const row = w.pupils.find(item => item.membershipId === change.membershipId), key = year.status === 'draft' || w.moved ? 'next' : 'now';
            row[key] = {outcome: change.outcome === 'grade' ? 'promoted' : change.outcome, gradeId: change.gradeId ?? null, classLabel: change.classLabel ?? '', version: change.version + 1};
          }
          return {data: {saved: body.changes.length}};
        }
        if (body.action === 'start') { w.years = [{...year, status: 'active', starts_on: new Date().toISOString().slice(0, 10)}, ...w.years.filter(row => row !== year).map(row => ({...row, status: 'closed'}))];
          w.pupils = w.pupils.filter(row => row.next?.outcome !== 'leaving'); w.moved = true; return {data: {year: {started: true, left: 1, undecided: body.undecided}}}; }
        if (body.action === 'offer_transfer') { w.offers.outgoing.push({id: 'o1', pupilName: 'Անի Օրինակ', schoolName: 'Դպրոց Երկու', reference: 'ABCDE12345', status: 'offered', expiresAt: '2027-01-08T10:00:00Z'});
          w.pupils.find(row => row.membershipId === body.membershipId).transferOffered = true; return {data: {transfer: {id: 'o1', reference: 'ABCDE12345', schoolName: 'Դպրոց Երկու'}}}; }
        if (body.action === 'close_transfer') { w.offers = {incoming: [], outgoing: w.offers.outgoing.map(row => ({...row, status: 'cancelled'}))}; for (const row of w.pupils) row.transferOffered = false; return {data: {closed: true}}; }
        if (body.action === 'accept_transfer') {
          if (body.reference !== 'FGHIJ-67890') return {data: {transfer: {accepted: false, open: true}}};
          w.offers.incoming = []; w.pupils.push({membershipId: 'm9', name: 'Նոր Աշակերտ', active: true, gradeId: null, classLabel: '', transferOffered: false});
          return {data: {transfer: {accepted: true, membershipId: 'm9', pupilName: 'Նոր Աշակերտ'}}};
        }
        return {data: {updated: true}};
      }
      if (name === 'manage-institutional-membership') { w.pupils = w.pupils.filter(row => row.membershipId !== body.membershipId); return {data: {updated: true}}; }
      if (name === 'manage-staff-invitation') {
        if (body.action === 'list') return {data: {invitations: w.invitations}};
        if (body.action === 'revoke') { w.invitations = w.invitations.filter(row => row.invitation_id !== body.invitationId); return {data: {revoked: true}}; }
        if (w.renewRefused) return refused(409, 'resend_unavailable');
        w.invitations = w.invitations.map(row => row.invitation_id === body.invitationId && row.expired
          ? {...row, invitation_id: `${row.invitation_id}-new`, expired: false, expires_at: `${new Date().getUTCFullYear()}-12-31T10:00:00Z`} : row);
        if (w.undelivered) return refused(503, 'resend_delivery_unavailable');
        return {data: {resendRequested: true}};
      }
      if (name === 'manage-teacher-subject' && body.action === 'revoke') {
        if (w.openedMeanwhile) { w.teachers[0].subjects.at(-1).openClasses = 1; return refused(409, 'teacher_subject_in_use'); }
        for (const row of w.teachers) row.subjects = row.subjects.filter(subject => `${row.membership_id}-${subject.nameHy}` !== body.authorizationId);
        return {data: {revoked: true}};
      }
      if (name === 'manage-teacher-subject') { w.teachers.find(row => row.membership_id === body.membershipId).subjects.push({nameHy: w.subjects.find(row => row.id === body.subjectId).nameHy}); return {data: {authorizationId: 'a1'}}; }
      if (name === 'manage-school-teacher') {
        const row = w.teachers.find(item => item.membership_id === body.membershipId);
        if (body.action === 'preview_handover') return w.handover ? {data: {handover: {revision: 'f'.repeat(32), assignmentId: body.assignmentId, unusedInvitations: 0, unusedJoinCodes: 0, teachers: [], ...w.handover}}}
          : refused(403, 'class_handover_unavailable');
        if (body.action === 'hand_over') {
          if (w.handoverRefused) { const code = w.handoverRefused; w.handoverRefused = null; w.handover.revision = 'e'.repeat(32); return refused(409, code); }
          const from = w.teachers.find(item => item.classes.some(klass => klass.assignmentId === body.assignmentId));
          const given = from.classes.find(klass => klass.assignmentId === body.assignmentId);
          from.classes = from.classes.filter(klass => klass !== given);
          w.teachers.find(item => item.membership_id === body.toMembershipId).classes.push(given);
          return {data: {handover: {handedOver: true}}};
        }
        if (body.action === 'preview_offboard') return {data: {offboarding: {revision: 'rev', activeAssignments: 2, activeSubjectGrants: 1, openClasses: w.openClasses ?? 0, unusedInvitations: 0, unusedJoinCodes: 0}}};
        if (body.action === 'offboard') { Object.assign(row, {membership_status: 'ended', classes: [], subjects: []}); return {data: {offboarding: {ended: true}}}; }
        row.membership_status = body.action === 'archive' ? 'archived' : 'active';
        return {data: {updated: true}};
      }
      if (name === 'provision-staff-account') return {data: {emailRequested: true}};
      throw Error('Unexpected isolated endpoint ' + name);
    };
    window.__haieduSupabaseClient = {
      auth: {getSession: async () => ({data: {session}}), getUser: async () => ({data: {user: {id: 'actor'}}}), mfa: {getAuthenticatorAssuranceLevel: async () => ({data: {currentLevel: 'aal2'}})},
        onAuthStateChange: listener => { window.__auth.push(listener); return {data: {subscription: {unsubscribe() {}}}}; }},
      from: () => ({select() { return this; }, eq() { return this; }, order: async () => ({data: w.schools}), maybeSingle: async () => ({data: {role: w.role, account_status: 'active'}})}),
      functions: {invoke: async (name, {body}) => {
        window.__calls.push({name, body});
        if (w.hold === `${name}:${body.action ?? ''}`) await new Promise(resolve => { window.__release = resolve; });
        if (w.fail.includes(name)) return refused(500, 'unavailable');
        const refusal = w.refuse[`${name}:${body.action ?? ''}`];
        return refusal ? refused(refusal[0], refusal[1]) : respond(name, body);
      }},
    };
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${scale}%`; });
  }, {state, scale});
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === state.late) await new Promise(resolve => setTimeout(resolve, 1000));
    if (url.pathname === '/supabase-browser.bundle.mjs') return route.fulfill({contentType: 'text/javascript',
      body: "export const createClient=()=>window.__haieduSupabaseClient;export {sessionOwner as accountSessionIdentity} from './auth-session-publication.mjs';export const createReadOnlyClient=()=>({from:table=>window.__haieduSupabaseClient.from(table)});"});
    try {
      return await route.fulfill({body: await readFile(new URL('../../web' + url.pathname, import.meta.url)),
        contentType: url.pathname.endsWith('.html') ? 'text/html' : /\.m?js$/.test(url.pathname) ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream'});
    } catch { return route.fulfill({status: 404, body: ''}); }
  });
  await page.goto(`${origin}/${path}`);
  return {page, errors, calls: (name, action) => page.evaluate(({name, action}) => window.__calls.filter(call => call.name === name && (!action || call.body.action === action)).map(call => call.body), {name, action})};
}
const menu = (page, name) => page.locator('.hm-role-nav').getByRole('link', {name, exact: true});
const fits = async (page, label) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: no sideways scrolling`);

test('Home shows what needs attention and the activity of the week, and four numbers that lead to their pages', async t => {
  const {page, errors} = await open(t, 'school-admin.html');
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['Դպրոց Մեկ']);
  const todo = page.getByTestId('school-home-todo');
  // An expired invitation, a teacher to decide about, and a class whose activity has dropped.
  await expect(todo.getByRole('listitem')).toHaveCount(3);
  await expect(todo).toContainText('expired@example.test');
  await expect(todo.getByRole('link', {name: 'Բացել ուսուցչի էջը'})).toHaveAttribute('href', './school-teacher.html?school=s1&membership=t2');
  const today = page.getByTestId('school-home-today');
  await expect(today.getByRole('link', {name: /^2\s*Ուսուցիչներ\s*1 սպասվող հրավեր$/})).toBeVisible();
  await expect(today.getByRole('link', {name: /^2\s*Դասարաններ$/})).toBeVisible();
  await expect(today.getByRole('link', {name: /^84/})).toHaveAttribute('href', '#pupilsPanel');
  await expect(page.getByTestId('school-home-problem')).toBeHidden();
  await expect(page.getByTestId('school-home-steps')).toBeHidden();
  assert.deepEqual(errors, []);
});

test('a part that fails to load is named, is never shown as zero or ready, and can be tried again', async t => {
  const state = world();
  state.fail = ['manage-staff-invitation', 'manage-school-academic-year'];
  const {page, errors} = await open(t, 'school-admin.html', state);
  const problem = page.getByTestId('school-home-problem');
  await expect(problem).toContainText('հրավերները, ուսումնական տարիները');
  await expect(page.locator('#overviewYear')).toHaveText('—');
  await expect(page.locator('#overviewYearNote')).toHaveText('չբեռնվեց');
  await expect(page.locator('#overviewTeachersNote')).toHaveText('հրավերները չբեռնվեցին');
  await expect(page.locator('#overviewActive')).toHaveText('58 / 84');
  await expect(page.getByTestId('school-home-todo')).toBeHidden();
  await page.evaluate(() => { window.__w.fail = []; });
  await problem.getByRole('button', {name: 'Կրկին փորձել'}).click();
  await expect(problem).toBeHidden();
  await expect(page.locator('#overviewYear')).toHaveText('Այս տարի');
  await expect(page.getByTestId('school-home-todo')).toBeVisible();
  assert.deepEqual(errors, []);
});

test('a new school sees three steps; opening the year explains an overlap and then moves to the next step', async t => {
  const state = Object.assign(world(), {years: [], teachers: [], invitations: []});
  state.refuse['manage-school-academic-year:create'] = [409, 'school_year_overlap'];
  const {page, errors} = await open(t, 'school-admin.html', state);
  const steps = page.getByTestId('school-home-steps');
  await expect(steps.locator('[aria-current="step"]')).toContainText('Բացեք ուսումնական տարին');
  await expect(page.getByTestId('school-home-today')).toBeHidden();
  await steps.getByRole('link', {name: 'Բացել ուսումնական տարին'}).click();
  await expect(page.getByTestId('school-year-new')).toHaveAttribute('open', '');
  await page.locator('#yearLabel').fill('Նոր տարի');
  const year = new Date().getUTCFullYear();
  await page.locator('#yearStart').fill(`${year}-01-01`);
  await page.locator('#yearEnd').fill(`${year}-12-31`);
  await page.getByRole('button', {name: 'Բացել տարին'}).click();
  await expect(page.locator('#yearFormMessage')).toHaveClass(/is-error/);
  await expect(page.locator('#yearFormMessage')).toContainText('արդեն ակտիվ տարի կա');
  await expect(page.locator('#yearLabel')).toHaveValue('Նոր տարի');
  await page.evaluate(() => { window.__w.refuse = {}; });
  await page.getByRole('button', {name: 'Բացել տարին'}).click();
  await expect(page.locator('#yearList')).toContainText(`01.01.${year} – 31.12.${year}`);
  // Return without loading the page again, as Back does.
  await page.evaluate(() => { location.hash = ''; });
  await expect(steps.locator('[aria-current="step"]')).toContainText('Հրավիրեք ուսուցիչներին');
  await steps.getByRole('link', {name: 'Հրավիրել ուսուցչի'}).click();
  await expect(page.locator('#teacherEmail')).toBeFocused();
  await expect(menu(page, 'Ուսուցիչներ')).toHaveAttribute('aria-current', 'page');
  assert.deepEqual(errors, []);
});

for (const late of ['/role-layout.js', '/school-admin.css']) test(`a link to the invitation form puts the focus in it when ${late} loads late`, async t => {
  const {page} = await open(t, 'school-admin.html#teacherPanel', Object.assign(world(), {late}));
  await expect(page.locator('#teacherEmail')).toBeFocused();
  await page.locator('#closeInviteBtn').click();
  await expect(page.locator('#inviteTeacherBtn')).toBeFocused();
});

test('an invitation goes to the chosen school, and the form keeps nothing after it was sent', async t => {
  const state = world();
  state.schools.push({id: 's2', name: 'Դպրոց Երկու', school_code: 'CODE-2'});
  const {page, errors, calls} = await open(t, 'school-admin.html#teacherPanel', state);
  await expect(page.locator('#teacherEmail')).toBeFocused();
  await page.locator('#overviewSchool').selectOption('s2');
  await expect(page.locator('#teacherSubject option')).toHaveCount(2);
  await expect(page.locator('#pendingPanel')).toBeHidden();
  for (const email of ['one@example.test', 'two@example.test']) {
    await page.locator('#teacherEmail').fill(email);
    await page.locator('#teacherSubject').selectOption('sub-b');
    await page.getByRole('button', {name: 'Ուղարկել հրավերը'}).click();
    await expect(page.locator('#teachersMessage')).toHaveClass(/is-success/);
    await expect(page.locator('#teacherForm')).toBeHidden();
    await page.getByTestId('school-invite-open').click();
    await expect(page.locator('#teacherEmail')).toHaveValue('');
  }
  assert.deepEqual((await calls('provision-staff-account')).map(body => [body.email, body.schoolId, body.subjectId]), [['one@example.test', 's2', 'sub-b'], ['two@example.test', 's2', 'sub-b']]);
  assert.deepEqual(errors, []);
});

test('the school cannot be changed while a change is being saved, so its result stays with its school', async t => {
  const state = world();
  state.schools.push({id: 's2', name: 'Դպրոց Երկու', school_code: 'CODE-2'});
  const {page, errors, calls} = await open(t, 'school-admin.html#yearPanel', state);
  const school = page.locator('#overviewSchool'), release = () => page.evaluate(() => { window.__w.hold = ''; window.__release(); });
  const hold = name => page.evaluate(value => { window.__w.hold = value; }, name);
  await expect(page.locator('#yearList')).toContainText('Այս տարի');
  await page.getByTestId('school-year-new').locator('summary').click();
  await page.locator('#yearLabel').fill('Նոր տարի');
  await page.locator('#yearStart').fill('2030-09-01');
  await page.locator('#yearEnd').fill('2031-05-31');
  await hold('manage-school-academic-year:prepare');
  await page.getByRole('button', {name: 'Պահպանել տարին'}).click();
  await expect(school).toBeDisabled();
  await release();
  await expect(page.locator('#yearMessage')).toHaveClass(/is-success/);
  await expect(school).toBeEnabled();
  await expect(school).toHaveValue('s1');

  await hold('manage-school-academic-year:archive');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Արխիվացնել տարին'}).click();
  await expect(school).toBeDisabled();
  await release();
  await expect(school).toBeEnabled();

  await menu(page, 'Ուսուցիչներ').click();
  const waiting = page.getByTestId('school-invite-row').filter({hasText: 'waiting@example.test'});
  await hold('manage-staff-invitation:resend');
  await waiting.getByRole('button', {name: 'Վերաուղարկել'}).click();
  await expect(school).toBeDisabled();
  await release();
  await expect(school).toBeEnabled();
  await hold('manage-staff-invitation:revoke');
  page.once('dialog', dialog => dialog.accept());
  await waiting.getByRole('button', {name: 'Չեղարկել'}).click();
  await expect(school).toBeDisabled();
  await release();
  await expect(school).toBeEnabled();

  await page.getByTestId('school-invite-open').click();
  await page.locator('#teacherEmail').fill('new@example.test');
  await hold('provision-staff-account:');
  // A refused change must also be reported to the school it was made for.
  await page.evaluate(() => { window.__w.fail = ['provision-staff-account']; });
  await page.getByRole('button', {name: 'Ուղարկել հրավերը'}).click();
  await expect(school).toBeDisabled();
  await release();
  await expect(page.locator('#teacherMessage')).toHaveClass(/is-error/);
  await expect(school).toBeEnabled();
  await school.selectOption('s2');
  for (const id of ['teacherMessage', 'teachersMessage', 'yearMessage', 'yearFormMessage']) await expect(page.locator(`#${id}`)).toBeEmpty();
  assert.deepEqual((await calls('provision-staff-account')).map(body => body.schoolId), ['s1']);
  assert.deepEqual(errors, []);
});

test('a change that finishes after sign-out brings nothing back', async t => {
  const {page, errors, calls} = await open(t, 'school-admin.html#yearPanel');
  await page.evaluate(() => { window.__w.hold = 'manage-school-academic-year:archive'; });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Արխիվացնել տարին'}).click();
  await expect.poll(() => page.evaluate(() => Boolean(window.__release))).toBe(true);
  await page.evaluate(() => { for (const listener of window.__auth) listener('SIGNED_OUT', null); });
  const before = await page.evaluate(() => window.__calls.length);
  await page.evaluate(async () => { window.__release(); await new Promise(resolve => setTimeout(resolve, 200)); });
  assert.equal(await page.evaluate(() => window.__calls.length), before, 'nothing is read again');
  await expect(page.locator('#yearMessage')).toBeEmpty();
  await expect(page.locator('#yearList')).toBeEmpty();
  assert.equal((await calls('manage-school-academic-year', 'archive')).length, 1);
  assert.deepEqual(errors, []);
});

test('Teachers: waiting and expired invitations, search across the archive, and one page per teacher', async t => {
  const {page, errors, calls} = await open(t, 'school-admin.html#pendingPanel');
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['Ուսուցիչներ']);
  const rows = page.getByTestId('school-invite-row'), expired = rows.filter({hasText: 'expired@example.test'});
  await expect(rows).toHaveCount(2);
  // The same waiting count as Home; the expired one is counted apart.
  await expect(page.getByRole('heading', {name: 'Հրավերներ · 1 սպասվող · 1 ժամկետանց', exact: true})).toBeVisible();
  await expect(rows.filter({hasText: 'waiting@example.test'}).getByRole('button', {name: 'Վերաուղարկել'})).toBeVisible();
  await expect(expired.getByRole('button')).toHaveText(['Հրավիրել կրկին', 'Հեռացնել ցանկից']);
  page.once('dialog', dialog => dialog.accept());
  await expired.getByRole('button', {name: 'Հեռացնել ցանկից'}).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('heading', {name: 'Հրավերներ · 1 սպասվող', exact: true})).toBeVisible();
  assert.deepEqual((await calls('manage-staff-invitation', 'revoke')).map(body => body.invitationId), ['i2']);
  await expect(page.locator('#teacherRoster').getByTestId('school-teacher-row')).toHaveCount(2);
  await page.getByRole('searchbox').fill('ուսուցիչ գ');
  await expect(page.getByTestId('school-teacher-row').filter({visible: true})).toHaveCount(1);
  await expect(page.getByTestId('school-teacher-row').filter({visible: true})).toContainText('Ուսուցիչ Գ');
  await page.getByRole('searchbox').fill('չկա այդպիսի');
  await expect(page.locator('#rosterMessage')).toHaveText('Համապատասխան ուսուցիչ չի գտնվել։');
  await page.getByRole('searchbox').fill('');
  await page.getByTestId('school-teacher-row').first().click();
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['Ուսուցիչ Ա']);
  assert.deepEqual(errors, []);
});

test('the teacher page adds a subject after confirmation, and separates classes of an archived year', async t => {
  const {page, errors, calls} = await open(t, 'school-teacher.html?school=s1&membership=t1');
  await expect(page.getByRole('heading', {name: 'Դասարաններ · 2'})).toBeVisible();
  await expect(page.locator('#teacherClasses .class-history')).toContainText('6Ա');
  await page.locator('#teacherClasses summary').first().click();
  await expect(page.getByText('Աշակերտ Ա', {exact: true}).first()).toBeVisible();
  const form = page.getByTestId('teacher-subject-form');
  await expect(form.getByRole('option')).toHaveText(['Առարկա Բ']);
  page.once('dialog', dialog => dialog.dismiss());
  await form.getByRole('button').click();
  assert.equal((await calls('manage-teacher-subject')).length, 0);
  page.once('dialog', dialog => dialog.accept());
  await form.getByRole('button').click();
  await expect(page.locator('#detailMessage')).toHaveClass(/is-success/);
  await expect(page.locator('#teacherSubjects')).toContainText('Առարկա Բ');
  await expect(form).toBeHidden();
  assert.deepEqual(await calls('manage-teacher-subject'), [{action: 'grant', membershipId: 't1', subjectId: 'sub-b'}]);
  assert.deepEqual(errors, []);
});

test('an expired invitation is sent again from its own row, and each result is told', async t => {
  const {page, errors, calls} = await open(t, 'school-admin.html#pendingPanel');
  const row = page.getByTestId('school-invite-row').filter({hasText: 'expired@example.test'}), said = page.locator('#pendingMessage');
  await expect(row).toContainText('Կուղարկվի նոր հրավեր՝ 7 օր ժամկետով։');
  await row.getByRole('button', {name: 'Հրավիրել կրկին'}).click();
  await expect(said).toHaveText('Նոր հրավերի հարցումն ընդունվել է։ Այն գործում է 7 օր։ Ստուգեք նաև Spam բաժինը։');
  await expect(row.getByRole('button')).toHaveText(['Վերաուղարկել', 'Չեղարկել']);
  assert.deepEqual(await calls('manage-staff-invitation', 'resend'), [{action: 'resend', invitationId: 'i2'}]);
  assert.deepEqual(errors, []);

  const unsent = await open(t, 'school-admin.html#pendingPanel', Object.assign(world(), {undelivered: true}));
  const sent = unsent.page.getByTestId('school-invite-row').filter({hasText: 'expired@example.test'});
  await sent.getByRole('button', {name: 'Հրավիրել կրկին'}).click();
  await expect(unsent.page.locator('#pendingMessage')).toHaveText('Հրավերը ստեղծվեց, բայց նամակը չուղարկվեց։ Մի քանի րոպեից սեղմեք «Վերաուղարկել»։');
  await expect(sent.getByRole('button', {name: 'Վերաուղարկել'})).toBeVisible();

  const refused = await open(t, 'school-admin.html#pendingPanel', Object.assign(world(), {renewRefused: true}));
  const kept = refused.page.getByTestId('school-invite-row').filter({hasText: 'expired@example.test'});
  await kept.getByRole('button', {name: 'Հրավիրել կրկին'}).click();
  await expect(refused.page.locator('#pendingMessage')).toContainText('Նոր հրավերը չուղարկվեց։');
  await expect(kept.getByRole('button', {name: 'Հրավիրել կրկին'})).toBeEnabled();
});

test('a subject is removed only after confirmation and only without an open class', async t => {
  const state = world();
  state.teachers[0].subjects.push({nameHy: 'Առարկա Բ'});
  const {page, errors, calls} = await open(t, 'school-teacher.html?school=s1&membership=t1', state);
  const rows = page.getByTestId('teacher-subject-row'), free = rows.filter({hasText: 'Առարկա Բ'}), used = rows.filter({hasText: 'Առարկա Ա'});
  await expect(rows).toHaveCount(2);
  await expect(used).toContainText('2 ակտիվ դասարան');
  await expect(used.getByRole('button')).toHaveCount(0);
  await expect(free).toContainText('Ակտիվ դասարան չկա');
  await expect(page.locator('#teacherSubjects')).toContainText('Առարկան կարելի է հեռացնել, երբ');
  const remove = free.getByRole('button', {name: 'Հեռացնել «Առարկա Բ» առարկան'});
  page.once('dialog', dialog => dialog.dismiss());
  await remove.click();
  assert.equal((await calls('manage-teacher-subject')).length, 0);
  // A class opened after the page was read: the service refuses and the page shows why.
  await page.evaluate(() => { window.__w.openedMeanwhile = true; });
  page.once('dialog', dialog => dialog.accept());
  await remove.click();
  await expect(page.locator('#detailMessage')).toHaveText('Առարկան չհեռացվեց. ուսուցիչն այդ առարկայից ակտիվ դասարան ունի։');
  await expect(free).toContainText('1 ակտիվ դասարան');
  await expect(free.getByRole('button')).toHaveCount(0);
  await page.evaluate(() => { window.__w.openedMeanwhile = false; delete window.__w.teachers[0].subjects.at(-1).openClasses; });
  await page.reload();
  page.once('dialog', dialog => dialog.accept());
  await remove.click();
  await expect(rows).toHaveCount(1);
  await expect(page.locator('#detailMessage')).toHaveText('«Առարկա Բ» առարկան հեռացված է։');
  await expect(page.getByTestId('teacher-subject-form').getByRole('option')).toHaveText(['Առարկա Բ']);
  assert.deepEqual(await calls('manage-teacher-subject'), [{action: 'revoke', authorizationId: 't1-Առարկա Բ'}]);
  assert.deepEqual(errors, []);
});

test('archive, restore and ending the work happen only on the teacher page and need confirmation', async t => {
  const {page, errors, calls} = await open(t, 'school-teacher.html?school=s1&membership=t1');
  const access = page.getByTestId('teacher-access'), status = page.getByTestId('teacher-status');
  await access.locator('summary').click();
  page.once('dialog', dialog => dialog.accept());
  await access.getByRole('button', {name: 'Արխիվացնել', exact: true}).click();
  await expect(status).toHaveText('Արխիվացված այս դպրոցում');
  await expect(page.getByTestId('teacher-subject-form')).toBeHidden();
  await access.getByRole('button', {name: 'Վերականգնել', exact: true}).click();
  await expect(status).toHaveText('Ակտիվ այս դպրոցում');
  page.once('dialog', dialog => dialog.dismiss());
  await access.getByRole('button', {name: 'Դադարեցնել աշխատանքը'}).click();
  await expect(access.getByRole('button', {name: 'Դադարեցնել աշխատանքը'})).toBeEnabled();
  assert.equal((await calls('manage-school-teacher', 'offboard')).length, 0);
  page.once('dialog', dialog => dialog.accept());
  await access.getByRole('button', {name: 'Դադարեցնել աշխատանքը'}).click();
  await expect(status).toHaveText('Անդամակցությունն ավարտված է');
  await expect(access).toBeHidden();
  await expect(page.locator('#detailMessage')).toHaveClass(/is-success/);
  assert.deepEqual(errors, []);
});

// Two open classes that share a name, subject and year, so only the identifier tells them apart.
function handoverWorld(extra = {}) {
  const state = world(), klass = (id, more) => ({id, classId: id, assignmentId: `a-${id}`, canHandOver: true, name: '7Ա', isActive: true, subjectProgramIds: ['p1'], subjectName: 'Առարկա Ա', academicYear: '2026–2027', ...more});
  state.teachers[0].classes = [klass('c1'), klass('c2'), klass('c9', {name: '6Ա', isActive: false, canHandOver: false})];
  return Object.assign(state, {handover: {teachers: [{membershipId: 't2', displayName: 'Ուսուցիչ Բ', email: 't2@example.test'},
    {membershipId: 't5', displayName: 'Ուսուցիչ Բ', email: 't5@example.test'}], unusedInvitations: 1, unusedJoinCodes: 2}}, extra);
}
const openClass = async (page, index) => {
  const row = page.locator('#teacherClasses .teacher-class-accordion').nth(index);
  await row.locator('summary').click();
  return row;
};

test('a class is handed to the chosen teacher only after the page says what will change', async t => {
  const {page, errors, calls} = await open(t, 'school-teacher.html?school=s1&membership=t1', handoverWorld());
  const row = await openClass(page, 1), box = row.getByTestId('class-handover');
  await box.getByRole('button', {name: 'Փոխանցել «7Ա» դասարանն այլ ուսուցչի'}).click();
  await expect(box.getByRole('heading', {name: 'Ո՞ւմ փոխանցել «7Ա» դասարանը'})).toBeFocused();
  await expect(box).toContainText('Ուսուցիչ Ա՝ դասարանն այլևս հասանելի չի լինի։');
  await expect(box).toContainText('Կչեղարկվեն չօգտագործված հրավերները (1) և մուտքի կոդերը (2)։');
  await box.getByRole('button', {name: 'Չեղարկել'}).click();
  await expect(box.getByRole('button')).toHaveCount(1);
  await expect(box.getByRole('button')).toBeFocused();
  await box.getByRole('button').click();
  const confirm = box.getByRole('button', {name: 'Փոխանցել դասարանը'});
  await confirm.click();
  assert.equal((await calls('manage-school-teacher', 'hand_over')).length, 0, 'nothing is sent without a chosen teacher');
  // Two teachers share a name, so each is told apart by the address.
  await box.getByLabel('Նոր ուսուցիչ').selectOption({label: 'Ուսուցիչ Բ · t2@example.test'});
  await page.evaluate(() => { window.__w.hold = 'manage-school-teacher:hand_over'; });
  await confirm.evaluate(button => { button.click(); button.click(); });
  await expect(box.getByRole('button', {name: 'Փոխանցվում է…'})).toBeDisabled();
  await page.evaluate(() => window.__release());
  await expect(page.locator('#detailMessage')).toHaveText('«7Ա» դասարանը փոխանցված է։ Նոր ուսուցիչ՝ Ուսուցիչ Բ · t2@example.test։');
  assert.deepEqual(await calls('manage-school-teacher', 'hand_over'), [{action: 'hand_over', schoolId: 's1', assignmentId: 'a-c2', toMembershipId: 't2', revision: 'f'.repeat(32)}]);
  await expect(page.locator('#teacherClassCount')).toHaveText('· 1');
  assert.deepEqual(errors, []);
});

test('a class that cannot be handed over offers no button, and a missing teacher is explained', async t => {
  const {page, errors} = await open(t, 'school-teacher.html?school=s1&membership=t1', handoverWorld({handover: {teachers: []}}));
  await expect(page.locator('.class-history .teacher-class-accordion')).toHaveCount(1);
  await expect(page.locator('.class-history').getByTestId('class-handover')).toHaveCount(0);
  const box = (await openClass(page, 0)).getByTestId('class-handover');
  await box.getByRole('button').click();
  await expect(box).toContainText('Այս առարկայից այլ ակտիվ ուսուցիչ չկա։');
  await expect(box.getByRole('button')).toHaveText(['Չեղարկել'], {useInnerText: true});
  assert.deepEqual(errors, []);
});

test('a class that changed meanwhile is shown again before anything is sent a second time', async t => {
  for (const [code, text] of [['class_handover_preview_changed', 'Դասարանի տվյալները փոխվել են։'], ['class_handover_teacher_unavailable', 'Ընտրված ուսուցչին այս դասարանն այլևս հնարավոր չէ փոխանցել։']]) {
    const {page, errors, calls} = await open(t, 'school-teacher.html?school=s1&membership=t1', handoverWorld({handoverRefused: code}));
    const box = (await openClass(page, 0)).getByTestId('class-handover');
    await box.getByRole('button').click();
    await box.getByLabel('Նոր ուսուցիչ').selectOption('t2');
    await box.getByRole('button', {name: 'Փոխանցել դասարանը'}).click();
    await expect(box.getByRole('status')).toContainText(text);
    await expect(box.getByLabel('Նոր ուսուցիչ')).toHaveValue('');
    assert.equal((await calls('manage-school-teacher', 'hand_over')).length, 1);
    await box.getByLabel('Նոր ուսուցիչ').selectOption('t2');
    await box.getByRole('button', {name: 'Փոխանցել դասարանը'}).click();
    await expect(page.locator('#detailMessage')).toContainText('դասարանը փոխանցված է');
    assert.equal((await calls('manage-school-teacher', 'hand_over')).at(-1).revision, 'e'.repeat(32));
    assert.deepEqual(errors, []);
  }
});

test('a failed handover keeps the choice, and open classes are named before access is closed or ended', async t => {
  const state = handoverWorld({openClasses: 2});
  state.refuse['manage-school-teacher:hand_over'] = [503, 'class_handover_failed'];
  const {page, errors, calls} = await open(t, 'school-teacher.html?school=s1&membership=t1', state, {width: 390, scale: 200});
  const box = (await openClass(page, 0)).getByTestId('class-handover');
  await box.getByRole('button').click();
  await box.getByLabel('Նոր ուսուցիչ').selectOption('t2');
  await box.getByRole('button', {name: 'Փոխանցել դասարանը'}).click();
  await expect(box.getByRole('status')).toContainText('Դասարանը չփոխանցվեց։');
  await expect(box.getByLabel('Նոր ուսուցիչ')).toHaveValue('t2');
  await fits(page, 'handover at 200% on a phone');
  await page.getByTestId('teacher-access').locator('summary').click();
  let asked = '';
  page.on('dialog', dialog => { asked = dialog.message(); return dialog.dismiss(); });
  await page.getByRole('button', {name: 'Դադարեցնել աշխատանքը'}).click();
  await expect(page.locator('#detailMessage')).toContainText('ուսուցիչն ունի 2 ակտիվ դասարան');
  assert.equal(asked, '', 'ending is not offered for confirmation');
  assert.equal((await calls('manage-school-teacher', 'offboard')).length, 0);
  await page.locator('#teacherAccessActions button').first().click();
  await expect.poll(() => asked).toContain('Ուսուցիչն ունի 2 ակտիվ դասարան։');
  assert.equal((await calls('manage-school-teacher', 'archive')).length, 0);
  assert.deepEqual(errors, []);
});

test('a failed teacher page offers another try, while an unknown teacher does not', async t => {
  const state = world();
  state.fail = ['get-school-teachers'];
  const {page, errors} = await open(t, 'school-teacher.html?school=s1&membership=t1', state);
  const retry = page.getByRole('button', {name: 'Կրկին փորձել'});
  await expect(retry).toBeVisible();
  await page.evaluate(() => { window.__w.fail = []; });
  await retry.click();
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['Ուսուցիչ Ա']);
  const other = await open(t, 'school-teacher.html?school=s1&membership=unknown');
  await expect(other.page.locator('#deniedMessage')).not.toBeEmpty();
  await expect(other.page.getByRole('button', {name: 'Կրկին փորձել'})).toBeHidden();
  assert.deepEqual([...errors, ...other.errors], []);
});

test('Results count the pupils who passed in one way, and filtering them does not change Home', async t => {
  const {page, errors, calls} = await open(t, 'school-admin.html#resultsPanel');
  const rows = page.getByTestId('school-result-row'), first = rows.filter({hasText: '7Ա'});
  await expect(rows).toHaveCount(2);
  await expect(first.getByRole('cell')).toHaveText(['11 / 24', '5 / 24'], {useInnerText: true});
  // Nobody of this class has opened the second chapter; in the first one nobody has passed yet.
  await expect(rows.filter({hasText: '7Բ'}).getByRole('cell')).toHaveText(['0 / 25', '—'], {useInnerText: true});
  await expect(first.getByRole('link', {name: 'Ուսուցիչ Ա', exact: true})).toHaveAttribute('href', './school-teacher.html?school=s1&membership=t1');
  // The total is the sum of the grid, not a count of attempts.
  await expect(page.locator('#analyticsMastery')).toHaveText('16 / 26');
  await expect(page.locator('#analyticsMetrics')).toContainText('աշակերտը հաշվվում է ամեն դասարանում առանձին');
  await page.locator('#analyticsClassFilter').selectOption('c1');
  await expect(page.locator('#analyticsParticipation')).toHaveText('7 / 20');
  await expect(page.locator('#analyticsMastery')).toHaveText('16 / 22');
  await expect(page.locator('#analyticsScope')).toContainText('7Ա');
  await expect(rows).toHaveCount(1);
  assert.equal((await calls('get-school-admin-overview')).length, 0, 'the list of pupils is not read for the results');
  // Return without loading the page again, as Back does.
  await page.evaluate(() => { location.hash = ''; });
  await expect(page.locator('#overviewActive')).toHaveText('58 / 84');
  await expect(page.getByTestId('school-home-class')).toHaveCount(2);
  assert.deepEqual(errors, []);
});

test('Home puts the least active class first and names a class whose activity has dropped', async t => {
  const {page, errors} = await open(t, 'school-admin.html'), rows = page.getByTestId('school-home-class');
  await expect(page.getByTestId('school-home-activity')).toContainText('նախորդ 7 օրում՝ 49');
  await expect(page.getByTestId('school-home-weeks').getByRole('listitem')).toHaveCount(8);
  await expect(page.getByTestId('school-home-weeks').getByRole('listitem').last()).toContainText('58 աշակերտ');
  await expect(rows.getByRole('rowheader')).toContainText(['7Բ', '7Ա']);
  await expect(rows.first()).toContainText('5 / 23');
  await expect(rows.first()).toContainText('Ակտիվությունը նվազել է');
  await expect(rows.last()).not.toContainText('նվազել');
  await expect(rows.last()).toContainText('Գլուխ II');
  const task = page.getByTestId('school-home-todo').getByRole('listitem').filter({hasText: '7Բ. ակտիվությունը նվազել է'});
  await expect(task).toContainText('վերջին 7 օրում աշխատել են՝ 5 / 23, նախորդ 7 օրում՝ 8');
  await task.getByRole('link', {name: 'Բացել դասարանը'}).click();
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['7Բ']);
  assert.deepEqual(errors, []);
});

test('a class has its own page with an address, a way back, and every chapter even after filtering', async t => {
  const {page, errors} = await open(t, 'school-admin.html#class=c1/p1'), body = page.getByTestId('school-class-page');
  const chapters = page.getByTestId('school-class-chapter');
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['7Ա']);
  await expect(body).toContainText('Առարկա Ա · 7-րդ դասարան · 24 աշակերտ');
  await expect(body).toContainText('Վերջին 7 օրում աշխատել են՝ 18 / 24');
  await expect(body.getByRole('link', {name: 'Ուսուցիչ Ա'})).toHaveAttribute('href', './school-teacher.html?school=s1&membership=t1');
  await expect(chapters.first()).toContainText('22 / 24');
  await expect(chapters.first()).toContainText('11 / 24');
  await expect(menu(page, 'Արդյունքներ')).toHaveAttribute('aria-current', 'page');
  await body.getByRole('link', {name: '‹ Արդյունքներ'}).click();
  await page.locator('#analyticsClassFilter').selectOption('c1');
  await expect(page.getByTestId('school-result-row')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#class=c2/p1'; });
  await expect(body).toContainText('Հիմա՝ 23 աշակերտ, տարվա ընթացքում՝ 25');
  await expect(chapters).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#class=gone/p1'; });
  await expect(page.locator('#classMessage')).toContainText('չեն գտնվել');
  await expect(page.locator('#classBody')).toBeHidden();
  assert.deepEqual(errors, []);
});

test('a pupil leaving the school refreshes the figures of Home, Teachers and the class page, even after filtering', async t => {
  const {page, errors} = await open(t, 'school-admin.html#resultsPanel', schoolWithPupils());
  await page.locator('#analyticsClassFilter').selectOption('c1');
  await expect(page.getByTestId('school-result-row')).toHaveCount(1);
  await menu(page, 'Աշակերտներ').click();
  await page.getByRole('button', {name: 'Փոխել՝ Անի Օրինակ'}).click();
  const editor = page.getByTestId('pupil-editor');
  await page.evaluate(() => { window.__w.weeks = [18, 17, 19, 20, 18, 19, 17, 13]; });
  await editor.getByRole('button', {name: 'Հեռացել է դպրոցից'}).click();
  await editor.locator('button.danger-ghost').click();
  await expect(editor).toBeHidden();
  await page.evaluate(() => { location.hash = '#class=c1/p1'; });
  await expect(page.getByTestId('school-class-page')).toContainText('Վերջին 7 օրում աշխատել են՝ 13 / 24');
  await page.evaluate(() => { location.hash = '#teachersPanel'; });
  await expect(page.getByTestId('school-teacher-row').filter({hasText: 'Ուսուցիչ Ա'})).toContainText('18 / 47');
  assert.deepEqual(errors, []);
});

test('without class figures the pages say so and show no zeros', async t => {
  const {page, errors} = await open(t, 'school-admin.html', Object.assign(world(), {oldService: true}));
  await expect(page.locator('#overviewActive')).toHaveText('—');
  await expect(page.locator('#overviewActiveNote')).toContainText('հասանելի չեն');
  await expect(page.getByTestId('school-home-classes')).toBeHidden();
  await menu(page, 'Արդյունքներ').click();
  await expect(page.getByTestId('school-results')).toContainText('հասանելի չեն');
  await expect(page.locator('#analyticsMastery')).toHaveText('11 / 18');
  await menu(page, 'Ուսուցիչներ').click();
  await expect(page.getByTestId('school-teacher-row').first()).toContainText('7Ա');
  await expect(page.getByTestId('school-teacher-row').first()).not.toContainText(' / ');
  assert.deepEqual(errors, []);
});

test('a teacher row names the open classes and adds up their active pupils', async t => {
  const {page, errors} = await open(t, 'school-admin.html#teachersPanel'), row = page.getByTestId('school-teacher-row').filter({hasText: 'Ուսուցիչ Ա'});
  await expect(row).toContainText('7Ա');
  await expect(row).toContainText('7Բ');
  await expect(row).not.toContainText('6Ա');
  await expect(row).toContainText('23 / 47');
  assert.deepEqual(errors, []);
});

test('pupils stand in one list that a class or a name makes shorter', async t => {
  const state = schoolWithPupils();
  for (let index = 1; index <= 40; index++) state.pupils.push(pupil(`x${index}`, `Լրացուցիչ ${index}`, 'g7', 'Գ'));
  const {page, errors} = await open(t, 'school-admin.html#pupilsPanel', state, {width: 390}), rows = page.getByTestId('pupil-row'), classes = page.getByTestId('pupils-classes');
  await expect(rows).toHaveCount(30);
  await expect(page.getByTestId('pupils-list')).toContainText('Ցուցադրված է՝ 30 / 44');
  await page.getByRole('button', {name: 'Ցույց տալ ևս 14'}).click();
  await expect(rows).toHaveCount(44);
  await expect(rows.nth(30).getByRole('button')).toBeFocused();
  await classes.getByRole('button', {name: '7Ա · 2'}).click();
  await expect(rows).toHaveCount(2);
  await expect(classes.getByRole('button', {name: '7Ա · 2'})).toHaveAttribute('aria-pressed', 'true');
  await expect(classes.getByRole('button', {name: '7Ա · 2'})).toBeFocused();
  await classes.getByRole('button', {name: /Բոլորը/}).click();
  await page.locator('#pupilsSearch').fill('Գայանե');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('7Բ');
  await fits(page, 'pupils');
  assert.deepEqual(errors, []);
});

// The names are the longest words of the live chapters and classes.
for (const [width, scale] of [[1630, 100], [1280, 100], [1100, 100], [1024, 100], [768, 100], [390, 100], [1630, 200], [1280, 200], [390, 200]]) test(`long chapter names keep their words, and a reminder is not squeezed by its button, at ${width}px with ${scale}% text`, async t => {
  const state = {...world(), chapterLabels: ['Գլուխ I. Բնության ուսումնասիրության ֆիզիկական մեթոդները', 'Գլուխ IV. Մարմինների փոխազդեցությունը'], withoutStudents: ['c1', 'c2']};
  const {page, errors} = await open(t, 'school-admin.html#class=c1/p1', state, {width, scale});
  const chapters = page.getByTestId('school-class-chapter');
  await expect(chapters.first()).toContainText('ուսումնասիրության'); await expect(chapters).toHaveCount(2);
  assert.deepEqual(await wordBreaks(page, '#classChapters'), []);
  await fits(page, 'class page');
  if (process.env.SHOT_DIR) await page.screenshot({path: `${process.env.SHOT_DIR}/class-${width}-${scale}.png`, fullPage: true});
  await menu(page, 'Արդյունքներ').click();
  await expect(page.getByTestId('school-results-totals')).toBeVisible();
  await expect(page.getByTestId('school-results-totals')).toContainText('Ստուգումը հանձնել են փորձածներից');
  assert.deepEqual(await wordBreaks(page, '#analyticsMetrics'), []);
  await fits(page, 'results');
  if (process.env.SHOT_DIR) await page.screenshot({path: `${process.env.SHOT_DIR}/results-${width}-${scale}.png`, fullPage: true});
  await menu(page, 'Գլխավոր').click();
  const todo = page.getByTestId('school-home-todo').getByRole('listitem').first(); await expect(todo).toBeVisible();
  const [row, text] = await todo.evaluate(li => [li, li.firstElementChild].map(el => el.getBoundingClientRect().width));
  assert.ok(text >= Math.min(row - 1, 320 * scale / 100), `the text has room: ${text} of ${row}`);
  assert.deepEqual(await wordBreaks(page, '#overviewTodoList'), []);
  await fits(page, 'home');
  if (process.env.SHOT_DIR) await page.screenshot({path: `${process.env.SHOT_DIR}/home-${width}-${scale}.png`, fullPage: true});
  assert.deepEqual(errors, []);
});

for (const [width, scale] of [[390, 100], [360, 200], [1280, 100]]) test(`the four-item menu and every school page fit at ${width}px with ${scale}% text`, async t => {
  const {page, errors} = await open(t, 'school-admin.html', world(), {width, scale});
  await expect(page.getByTestId('school-home-todo')).toBeVisible();
  for (const name of ['Գլխավոր', 'Ուսուցիչներ', 'Արդյունքներ', 'Ուսումնական տարի']) {
    // Going to Home loads the page again, as its address has no section.
    await menu(page, name).click();
    await expect(menu(page, name)).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle(`${name} — HaiEdu`);
    await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
    for (const item of await page.locator('.hm-role-nav a').all()) {
      const box = await item.boundingBox();
      assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1, `${name}: whole menu item visible ${JSON.stringify(box)}`);
      if (width < 1100) assert.ok(box.y >= 0, `${name}: the menu stays in view after choosing a page`);
    }
    await fits(page, name);
  }
  const account = page.getByTestId('school-nav-account');
  await expect(account).toBeVisible();
  await expect(account).toHaveAttribute('href', './privacy.html');
  await expect(page.locator('.hm-sidebar-signout')).toBeVisible({visible: width > 1100});
  await page.goto(`${origin}/school-teacher.html?school=s1&membership=t1`);
  await expect(page.getByTestId('teacher-access')).toBeVisible();
  await fits(page, 'teacher page');
  assert.deepEqual(errors, []);
});

test('Home names the open classes without students and leads to their teacher', async t => {
  const state = world();
  state.withoutStudents = ['c2', 'c9'];
  // The archived class c9 has no students either, but belongs to an earlier year.
  for (const teacher of state.teachers) for (const klass of teacher.classes) klass.academicYear = klass.id === 'c9' ? 'Նախորդ տարի' : 'Այս տարի';
  const {page, errors, calls} = await open(t, 'school-admin.html', state);
  const item = page.getByTestId('school-home-todo').getByRole('listitem').filter({hasText: 'աշակերտ չունի'});
  await expect(item).toContainText('1 դասարան դեռ աշակերտ չունի');
  await expect(item).toContainText('7Բ · Ուսուցիչ Ա։ Աշակերտներին կարող է ավելացնել ուսուցիչը։');
  await expect(item.getByRole('link', {name: 'Բացել ուսուցչի էջը'})).toHaveAttribute('href', './school-teacher.html?school=s1&membership=t1');
  await expect(page.locator('#overviewActive')).toHaveText('58 / 84');
  assert.equal((await calls('get-school-admin-overview')).length, 1, 'asked once');
  assert.deepEqual(errors, []);
});

test('Home counts several classes without students, and stays silent when every class has some', async t => {
  const full = await open(t, 'school-admin.html');
  await expect.poll(async () => (await full.calls('get-school-admin-overview')).length).toBe(1);
  await expect(full.page.getByTestId('school-home-todo')).not.toContainText('աշակերտ չունի');
  const state = world();
  state.withoutStudents = ['c1', 'c2'];
  for (const klass of state.teachers[0].classes) klass.academicYear = klass.isActive ? 'Այս տարի' : 'Նախորդ տարի';
  const {page, errors} = await open(t, 'school-admin.html', state, {width: 390});
  await expect(page.getByTestId('school-home-todo')).toContainText('2 դասարան դեռ աշակերտ չունի');
  await fits(page, 'home reminder');
  assert.deepEqual(errors, []);
});

test('Home keeps its other reminders when there is no year or no class to look into', async t => {
  const closed = Object.assign(world(), {years: []});
  const first = await open(t, 'school-admin.html', closed);
  await expect(first.page.getByTestId('school-home-todo')).toContainText('Ընթացիկ ուսումնական տարին բացված չէ');
  await expect(first.page.getByTestId('school-home-todo')).toContainText('expired@example.test');
  await expect(first.page.getByTestId('school-home-todo')).toBeVisible();
  const empty = Object.assign(world(), {teachers: []});
  const second = await open(t, 'school-admin.html', empty);
  await expect(second.page.getByTestId('school-home-steps')).toBeVisible();
  await expect(second.page.getByTestId('school-home-todo')).toContainText('expired@example.test');
  await expect(second.page.getByTestId('school-home-todo')).toBeVisible();
  assert.equal((await second.calls('get-school-admin-overview')).length, 0, 'nothing to look into');
  assert.deepEqual([...first.errors, ...second.errors], []);
});

test('results stay complete when the lists of pupils cannot be read, and Home says nothing it does not know', async t => {
  const state = world();
  state.fail = ['get-school-admin-overview'];
  const {page, errors, calls} = await open(t, 'school-admin.html', state);
  await expect(page.locator('#overviewActive')).toHaveText('58 / 84');
  await expect.poll(async () => (await calls('get-school-admin-overview')).length).toBe(1);
  await expect(page.getByTestId('school-home-todo')).not.toContainText('աշակերտ չունի');
  await menu(page, 'Արդյունքներ').click();
  const row = page.getByTestId('school-result-row').first();
  await expect(row).toContainText('11 / 24');
  await expect(row.getByRole('link', {name: 'Ուսուցիչ Ա', exact: true})).toBeVisible();
  await expect(page.locator('#analyticsMessage')).toBeEmpty();
  assert.deepEqual(errors, []);
});

test('on a phone each result keeps to one line and a long subject name is not cut', async t => {
  const {page, errors} = await open(t, 'school-admin.html#resultsPanel', world(), {width: 390});
  const cells = page.locator('.sa-heat');
  await expect(cells).toHaveCount(4);
  for (const cell of await cells.all()) assert.ok((await cell.boundingBox()).height < 56, 'one line');
  await page.goto(`${origin}/school-teacher.html?school=s1&membership=t1`);
  const form = page.getByTestId('teacher-subject-form'), select = await form.getByRole('combobox').boundingBox(), button = await form.getByRole('button').boundingBox();
  assert.ok(select.width > 300 && button.y >= select.y + select.height, 'the list has the full width, with the button below');
  assert.deepEqual(errors, []);
});

test('the skip link keeps the chosen section open', async t => {
  const {page} = await open(t, 'school-admin.html#teachersPanel');
  await expect(page.locator('#teachersPanel')).toBeVisible();
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await expect(page.locator('#teachersPanel')).toBeVisible();
});

for (const path of ['school-admin.html#teachersPanel', 'school-admin.html#class=c1/p1', 'school-teacher.html?school=s1&membership=t1']) test(`signing out clears school data from ${path}`, async t => {
  const {page, errors} = await open(t, path);
  await expect(page.locator('main')).toContainText('Ուսուցիչ Ա');
  await page.evaluate(() => { for (const listener of window.__auth) listener('SIGNED_OUT', null); });
  const text = await page.locator('main').evaluate(element => element.textContent);
  for (const secret of ['Ուսուցիչ Ա', 'Դպրոց Մեկ', '7Ա', '@example.test', ' / 24', '58 / 84']) assert.ok(!text.includes(secret), `${secret} is gone`);
  assert.deepEqual(errors, []);
});

const pupil = (membershipId, name, gradeId, classLabel) => ({membershipId, name, active: true, gradeId, classLabel, transferOffered: false});
function schoolWithPupils({over = false} = {}) {
  const state = world(), now = Date.now(), date = days => new Date(now + days * 86400000).toISOString().slice(0, 10);
  state.years = [{id: 'y1', label: '2025–2026', starts_on: date(-200), ends_on: date(over ? -3 : 30), status: 'active'}];
  state.pupils = [pupil('m1', 'Անի Օրինակ', 'g7', 'Ա'), pupil('m2', 'Բենի Օրինակ', 'g7', 'Ա'), pupil('m3', 'Գայանե Օրինակ', 'g7', 'Բ'), pupil('m4', 'Դավիթ Օրինակ', 'g9', '')];
  state.next = {id: 'next', label: '2026–2027', starts_on: date(90), ends_on: date(350), status: 'draft'};
  return state;
}
const row = (page, name) => page.getByTestId('pupil-plan').filter({has: page.locator('strong').filter({hasText: new RegExp(`^${name}`)})});

test('next year is prepared early, each pupil is decided, and nothing starts before this year ends', async t => {
  const state = schoolWithPupils();
  const {page, errors, calls} = await open(t, 'school-admin.html', state);
  await page.getByTestId('school-home-todo').getByRole('link', {name: 'Պատրաստել', exact: true}).click();
  const form = page.getByTestId('school-year-new');
  await form.getByText('Պատրաստել հաջորդ ուսումնական տարին').click();
  await page.locator('#yearLabel').fill('2026–2027');
  await page.locator('#yearStart').fill(state.next.starts_on);
  await page.locator('#yearEnd').fill(state.next.ends_on);
  await page.getByRole('button', {name: 'Պահպանել տարին'}).click();
  const draft = page.getByTestId('school-year-draft');
  await expect(draft).toContainText('պատրաստվում է');
  await expect(draft).toContainText('Որոշված է 0 աշակերտի դասարանը՝ 4-ից։');
  await expect(draft.getByRole('button', {name: 'Սկսել տարին'})).toHaveCount(0);
  await expect(form).toBeHidden();
  assert.equal((await calls('manage-school-academic-year', 'create')).length, 0);

  await draft.getByRole('link', {name: 'Որոշել աշակերտների դասարանները'}).click();
  await expect(page.getByRole('heading', {level: 1})).toHaveText(['Աշակերտներ']);
  const groups = page.getByTestId('pupils-group'), first = groups.first();
  await expect(groups).toHaveCount(3);
  await expect(first.getByRole('button', {name: 'Պահպանել'})).toBeDisabled();
  await first.getByRole('button', {name: 'Չորոշվածներին փոխադրել 8-րդ դասարան'}).click();
  // Pressing the class button only fills in the choices; saving is a separate step.
  assert.equal((await calls('manage-school-academic-year', 'place')).length, 0);
  await expect(page.getByTestId('pupils-no-programme')).toContainText('8-րդ դասարան');
  await row(page, 'Բենի').getByRole('combobox').selectOption({label: 'Մնում է նույն դասարանում · 7-րդ դասարան'});
  await row(page, 'Բենի').getByRole('textbox').fill('Գ');
  await first.getByRole('button', {name: 'Պահպանել'}).click();
  await expect(page.locator('#pupilsMessage')).toHaveText('Պահպանված է։ Աշակերտներ՝ 2։');
  await expect(page.getByTestId('pupils-progress')).toHaveText('Որոշված է 2 աշակերտի դասարանը՝ 4-ից։');
  assert.deepEqual((await calls('manage-school-academic-year', 'place'))[0].changes, [
    {membershipId: 'm1', version: 0, outcome: 'grade', gradeId: 'g8', classLabel: 'Ա', startAgain: false}, {membershipId: 'm2', version: 0, outcome: 'grade', gradeId: 'g7', classLabel: 'Գ', startAgain: true}]);

  // Unsaved choices are not lost by looking at the other year.
  await groups.nth(1).locator('summary').click();
  await row(page, 'Գայանե').getByRole('combobox').selectOption({label: 'Փոխադրվում է 8-րդ դասարան'});
  await page.getByTestId('pupils-years').getByRole('button', {name: /Այս տարի/}).click();
  await expect(page.locator('#pupilsMessage')).toHaveText('Նախ պահպանեք կատարած փոփոխությունները։');
  await expect(row(page, 'Գայանե').getByRole('combobox')).toHaveValue('g8');
  assert.deepEqual(errors, []);
});

for (const [width, scale] of [[1280, 100], [390, 100], [320, 200]]) test(`choosing the same grade again asks whether the pupil starts the course again at ${width} px and ${scale}% text`, async t => {
  const state = schoolWithPupils();
  state.years.push(state.next);
  state.pupils[1].next = {outcome: 'repeated', gradeId: 'g7', classLabel: 'Գ', version: 1, startAgain: false, earlierGradeIds: ['g7']};
  const {page, errors, calls} = await open(t, 'school-admin.html#pupilsPanel', state, {width, scale});
  await page.getByTestId('pupils-years').getByRole('button', {name: /Հաջորդ տարի/}).click();
  const ask = name => row(page, name).getByTestId('pupil-repeat-choice'), choice = row(page, 'Անի').getByRole('combobox');
  const again = name => ask(name).getByRole('radio', {name: /^Սկսել նորից/}), carryOn = name => ask(name).getByRole('radio', {name: /^Շարունակել նախորդ առաջընթացով/});
  const save = page.getByTestId('pupils-group').first().getByRole('button', {name: 'Պահպանել'});
  // What was saved is shown as saved; an undecided pupil is not asked yet.
  await expect(carryOn('Բենի')).toBeChecked();
  await expect(ask('Անի')).toBeHidden();
  await expect(save).toBeDisabled();
  await choice.selectOption('g7');
  await expect(again('Անի')).toBeChecked();
  await expect(ask('Անի')).toContainText('Նախորդ աշխատանքը չի ջնջվի։');
  await expect(choice).toHaveAccessibleDescription(/ինչպե՞ս է սկսելու տարին/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  for (const value of ['g8', 'leaving', '']) {
    await choice.selectOption(value);
    await expect(ask('Անի')).toBeHidden();
    await expect(choice).toHaveAccessibleDescription('');
  }
  await choice.selectOption('g7');
  await carryOn('Անի').check();
  // Changing only this answer is a change that can be saved.
  await again('Բենի').check();
  await save.click();
  await expect(page.locator('#pupilsMessage')).toHaveText('Պահպանված է։ Աշակերտներ՝ 2։');
  assert.deepEqual((await calls('manage-school-academic-year', 'place'))[0].changes.map(item => [item.membershipId, item.gradeId, item.startAgain]),
    [['m1', 'g7', false], ['m2', 'g7', true]]);
  assert.deepEqual(errors, []);
});

test('once the year has started, the same question is asked, a pupil who starts again is marked, and a late change is explained', async t => {
  const state = schoolWithPupils();
  state.moved = true;
  for (const item of state.pupils) item.next = {outcome: 'promoted', gradeId: 'g8', classLabel: 'Ա', version: 1, startAgain: false, earlierGradeIds: ['g7']};
  state.pupils[1].next = {outcome: 'repeated', gradeId: 'g8', classLabel: 'Ա', version: 1, startAgain: true, earlierGradeIds: ['g7', 'g8']};
  const {page, errors, calls} = await open(t, 'school-admin.html#pupilsPanel', state);
  const line = name => page.getByTestId('pupil-row').filter({hasText: name}), editor = page.getByTestId('pupil-editor'), ask = editor.getByTestId('pupil-repeat-choice');
  await expect(line('Բենի')).toContainText('Դասընթացը սկսում է նորից');
  await expect(line('Անի')).not.toContainText('Դասընթացը սկսում է նորից');
  await line('Անի').getByRole('button').click();
  await expect(ask).toBeHidden();
  await editor.getByRole('combobox').selectOption('g7');
  await expect(ask.getByRole('radio', {name: /^Սկսել նորից/})).toBeChecked();
  await line('Բենի').getByRole('button').click();
  await expect(ask.getByRole('radio', {name: /^Սկսել նորից/})).toBeChecked();
  await ask.getByRole('radio', {name: /^Շարունակել/}).check();
  await page.evaluate(() => { window.__w.refuse['manage-school-academic-year:place'] = [409, 'school_place_work_started']; });
  await editor.getByRole('button', {name: 'Պահպանել'}).click();
  await expect(editor.getByRole('status')).toContainText('Աշակերտն այս տարի արդեն սկսել է աշխատել');
  assert.equal((await calls('manage-school-academic-year', 'place'))[0].changes[0].startAgain, false);
  assert.deepEqual(errors, []);
});

test('the finished year gives way to the prepared one only after the school sees what will happen', async t => {
  const state = schoolWithPupils({over: true});
  state.years.push(state.next);
  state.pupils[0].next = {outcome: 'promoted', gradeId: 'g8', classLabel: 'Ա', version: 1};
  state.pupils[3].next = {outcome: 'leaving', gradeId: null, classLabel: '', version: 1};
  const {page, errors, calls} = await open(t, 'school-admin.html', state);
  await page.getByTestId('school-home-todo').getByRole('link', {name: 'Սկսել տարին'}).click();
  const draft = page.getByTestId('school-year-draft');
  await draft.getByRole('button', {name: 'Սկսել տարին'}).click();
  await expect(draft).toContainText('հեռացող աշակերտներ՝ 1');
  await expect(draft).toContainText('Չորոշված աշակերտներ՝ 2');
  assert.equal((await calls('manage-school-academic-year', 'start')).length, 0);
  await page.evaluate(() => { window.__w.refuse['manage-school-academic-year:start'] = [409, 'school_place_changed']; });
  await draft.getByRole('button', {name: 'Սկսել տարին'}).click();
  await expect(page.locator('#yearMessage')).toContainText('Ցանկը մինչ այդ փոխվել է։');
  await page.evaluate(() => { window.__w.refuse = {}; });
  await draft.getByRole('button', {name: 'Սկսել տարին'}).click();
  await expect(draft).toContainText('Չորոշված աշակերտներ՝ 2');
  await draft.getByRole('button', {name: 'Սկսել տարին'}).click();
  await expect(page.locator('#yearMessage')).toContainText('տարին սկսված է։');
  await expect(draft).toHaveCount(0);
  assert.deepEqual((await calls('manage-school-academic-year', 'start')).map(body => [body.yearId, body.undecided]), [['next', 2], ['next', 2]]);

  // Pupils nobody decided about can still be placed; leaving next year is no longer a choice.
  await menu(page, 'Աշակերտներ').click();
  await expect(row(page, 'Բենի')).toBeVisible();
  await expect(row(page, 'Բենի').getByRole('combobox').locator('option[value="leaving"]')).toHaveCount(0);
  await expect(page.locator('#pupilsPanel')).not.toContainText('Դավիթ');
  assert.deepEqual(errors, []);
});

test('this year: change a class, end access after a second step, and move a pupil to another school with a code', async t => {
  const {page, errors, calls} = await open(t, 'school-admin.html#pupilsPanel', schoolWithPupils());
  const line = name => page.getByTestId('pupil-row').filter({hasText: name}), editor = page.getByTestId('pupil-editor');
  await line('Անի').getByRole('button', {name: 'Փոխել՝ Անի Օրինակ'}).click();
  await expect(editor.getByRole('combobox', {name: 'Դասարան', exact: true})).toHaveValue('g7');
  await editor.getByLabel('Տառ (եթե կա)').fill('Բ');
  await editor.getByRole('button', {name: 'Պահպանել'}).click();
  await expect(page.locator('#pupilsMessage')).toHaveText('Անի Օրինակ․ դասարանը պահպանված է։');

  await expect(line('Անի')).toContainText('7Բ');
  await expect(page.getByTestId('pupils-classes').getByRole('button', {name: '7Բ · 2'})).toBeVisible();
  await line('Անի').getByRole('button').click();
  await editor.getByRole('button', {name: 'Տեղափոխել այլ դպրոց'}).click();
  await editor.getByLabel('Մյուս դպրոցի կոդը').fill('CODE-2');
  await editor.getByRole('button', {name: 'Առաջարկել տեղափոխությունը'}).click();
  const transfer = page.getByTestId('transfer-out');
  await expect(transfer).toContainText('ABCDE-12345');
  await expect(line('Անի')).toContainText('սպասում է տեղափոխության');
  await transfer.getByRole('button', {name: 'Չեղարկել առաջարկը'}).click();
  await expect(transfer).toContainText('Առաջարկը չեղարկված է։');

  await line('Անի').getByRole('button').click();
  await editor.getByRole('button', {name: 'Հեռացել է դպրոցից'}).click();
  assert.equal((await calls('manage-institutional-membership')).length, 0);
  await editor.getByRole('button', {name: 'Հաստատել հեռանալը'}).click();
  await expect(page.locator('#pupilsMessage')).toHaveText('Անի Օրինակ․ դպրոցի հասանելիությունը փակված է։');
  assert.deepEqual(await calls('manage-institutional-membership'), [{action: 'end_membership', membershipId: 'm1', reason: 'withdrawn'}]);
  assert.deepEqual(errors, []);
});

test('a pupil from another school arrives only with its code, and sign-out leaves nothing behind', async t => {
  const state = schoolWithPupils();
  state.offers.incoming = [{id: 'i9', schoolName: 'Դպրոց Երեք', offeredAt: '2026-12-20T10:00:00Z', expiresAt: '2027-01-03T10:00:00Z'}];
  const {page, errors, calls} = await open(t, 'school-admin.html', state);
  await page.getByTestId('school-home-todo').getByRole('link', {name: 'Դիտել'}).click();
  const offer = page.getByTestId('transfer-in');
  await expect(offer).toContainText('Աշակերտ՝ «Դպրոց Երեք» դպրոցից');
  await offer.getByLabel('Տեղափոխության կոդ').fill('WRONG-00000');
  await offer.getByRole('button', {name: 'Ընդունել աշակերտին'}).click();
  await expect(offer.getByRole('status')).toHaveText('Կոդը սխալ է։ Ստուգեք և նորից մուտքագրեք։');
  await offer.getByLabel('Տեղափոխության կոդ').fill('FGHIJ-67890');
  await offer.getByRole('button', {name: 'Ընդունել աշակերտին'}).click();
  await expect(page.locator('#pupilsMessage')).toContainText('Նոր Աշակերտ․ աշակերտն ընդունված է։');
  await expect(page.getByTestId('pupil-row').first()).toContainText('Դասարանը նշված չէ');
  await expect(page.getByTestId('school-transfers')).toBeHidden();
  assert.equal((await calls('manage-school-academic-year', 'accept_transfer')).length, 2);
  await page.evaluate(() => { for (const listener of window.__auth) listener('SIGNED_OUT', null); });
  await expect(page.locator('#pupilsPanel')).not.toContainText('Օրինակ');
  assert.deepEqual(errors, []);
});

for (const [width, scale] of [[1280, 100], [390, 100], [320, 200]]) test(`Pupils and the prepared year fit ${width}px at ${scale}% text`, async t => {
  const state = schoolWithPupils({over: true});
  state.years.push(state.next);
  state.offers = {incoming: [{id: 'i9', schoolName: 'Երևանի թիվ 999 միջնակարգ դպրոց', offeredAt: '2026-12-20T10:00:00Z', expiresAt: '2027-01-03T10:00:00Z'}],
    outgoing: [{id: 'o1', pupilName: 'Անի Օրինակ', schoolName: 'Դպրոց Երկու', reference: 'ABCDE12345', status: 'offered', expiresAt: '2027-01-08T10:00:00Z'}]};
  state.pupils[1].next = {outcome: 'promoted', gradeId: 'g8', classLabel: 'Ա', version: 1};
  const {page, errors} = await open(t, 'school-admin.html#pupilsPanel', state, {width, scale});
  const shot = async name => { await fits(page, name); if (process.env.HAIEDU_SHOTS) await page.screenshot({path: `${process.env.HAIEDU_SHOTS}/${name}-${width}-${scale}.png`, fullPage: true}); };
  await expect(row(page, 'Անի')).toBeVisible();
  await shot('pupils-next');
  await menu(page, 'Ուսումնական տարի').click();
  await page.getByTestId('school-year-draft').getByRole('button', {name: 'Սկսել տարին'}).click();
  await expect(page.getByTestId('school-year-start')).toContainText('Չորոշված');
  await shot('year-start');
  // Home is a fresh page load. Measured too early, the page has no styles yet and nothing is drawn.
  await menu(page, 'Գլխավոր').click();
  await expect(page.getByTestId('school-home-todo')).toBeVisible();
  await shot('home');
  await page.evaluate(() => { window.__w.years = window.__w.years.filter(row => row.status === 'active').map(row => ({...row, ends_on: '2099-01-01'})); });
  await page.locator('#overviewSchool').dispatchEvent('change');
  await menu(page, 'Աշակերտներ').click();
  await page.getByTestId('pupil-row').filter({hasText: 'Անի'}).getByRole('button').click();
  await page.getByRole('button', {name: 'Տեղափոխել այլ դպրոց'}).or(page.getByRole('button', {name: 'Հեռացել է դպրոցից'})).first().click();
  await shot('pupils-now');
  assert.deepEqual(errors, []);
});

test('the yearly report of the region appears on Results only for an admin who may see it', async t => {
  const region = {access: true, country: false, regionName: 'Տավուշ', expiresAt: '2027-12-28T10:00:00Z', year: 2026, publishedAt: '2026-12-28T10:00:00Z',
    rows: [{regionId: 'r1', name: 'Տավուշ', schools: 3, pupils: 170, participation: 45}]};
  for (const [width, scale] of [[1280, 100], [390, 200]]) {
    const {page, errors} = await open(t, 'school-admin.html#resultsPanel', Object.assign(world(), {region}), {width, scale});
    const card = page.getByTestId('school-region-report');
    await expect(card.getByTestId('region-report-row')).toHaveText('Տավուշ3 դպրոց · մոտ 170 աշակերտ · մասնակցել է մոտ 45%-ը');
    await expect(card).toContainText('հասանելի է մինչև 28.12.2027');
    await fits(page, 'region report');
    if (process.env.HAIEDU_SHOTS) await page.screenshot({path: `${process.env.HAIEDU_SHOTS}/school-region-${width}-${scale}.png`, fullPage: true});
    await page.evaluate(() => { for (const listener of window.__auth) listener('SIGNED_OUT', null); });
    await expect(card).toBeHidden();
    assert.equal(await card.getByTestId('region-report-row').count(), 0);
    assert.deepEqual(errors, []);
  }
  const waiting = await open(t, 'school-admin.html#resultsPanel', Object.assign(world(), {region: {...region, year: null, publishedAt: null, rows: []}}));
  await expect(waiting.page.getByTestId('school-region-report')).toContainText('Հաշվետվություն դեռ չի հրապարակվել։');
  for (const answer of [undefined, 'failed']) {
    const {page} = await open(t, 'school-admin.html#resultsPanel', Object.assign(world(), {region: answer}));
    await expect.poll(() => page.evaluate(() => window.__calls.filter(call => call.body.action === 'region_report').length)).toBeGreaterThan(0);
    await page.waitForTimeout(200);
    await expect(page.getByTestId('school-region-report')).toBeHidden();
  }
  // The other pages never ask.
  const home = await open(t, 'school-admin.html');
  await expect(home.page.getByTestId('school-home-todo')).toBeVisible();
  assert.equal(await home.page.evaluate(() => window.__calls.filter(call => call.body.action === 'region_report').length), 0);
});
