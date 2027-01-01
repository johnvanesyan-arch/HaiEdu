import { ownNavigation } from './qa-programme-fixtures.mjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateFixture, roles, sides, runIsolation } from './sprint-14-isolation.mjs';
import { waitForRelease } from './wait-for-production-release.mjs';
import { studentWorkReadBody } from './student-work-qa-read.mjs';
import { courseAssessmentWork, expectQuestionCounts } from './course-assessment-work.mjs';

// Deliberately bounded production acceptance, not a reusable release mechanism.
// No answers, sessions, exposures, invitations, memberships or content are written.
export const activationPath = 'docs/evidence/chapter-ii-pilot-activation-20261013.json';
export const chapterII = Object.freeze({ curriculumReleaseId: 'b83dc4a4-f5c2-486a-82a6-d7489e7e6407', unitId: 'beae3516-4317-4c8b-bd66-576c6f309308' });
export const chapterIUnitId = '0349ffcd-8fc9-47f2-82d1-3d5cfcb3a096';
const site = 'https://www.haiedu.am';
const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const selection = c => ({ enrollmentId: c.enrollmentId, curriculumReleaseId: c.curriculumReleaseId, unitId: c.unitId });
const same = (a, b) => ['enrollmentId', 'curriculumReleaseId', 'unitId'].every(k => a?.[k] === b?.[k]);
const denied = r => r.status === 403 && r.data?.error === 'learning_context_unavailable' && Object.keys(r.data).length === 1;
const noRows = r => (r.status === 403 && r.data?.code === '42501') || (r.status === 200 && Array.isArray(r.data) && r.data.length === 0);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function clientHeaders(key, accessToken) {
  // Publishable keys belong in apikey, never in the user-JWT header. In
  // particular, anonymous RLS probes must reach the anonymous database role.
  // https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
  return { apikey: key, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), 'Content-Type': 'application/json' };
}

export function anonymousDashboardDenied(result) {
  const data = result.data;
  if (result.status !== 401 || !data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (Object.keys(data).length === 1 && data.error === 'unauthorized') return true;
  // The gateway can reject before our handler. Accept only documented auth
  // failure shapes; an arbitrary 401 or any extra data still fails acceptance.
  // https://supabase.com/docs/guides/troubleshooting/edge-function-401-error-response
  // https://supabase.com/docs/guides/functions/error-codes
  if (Object.keys(data).sort().join(',') !== 'code,message') return false;
  if (data.code === 401) return ['Missing authorization header', 'Invalid JWT', 'Invalid Token or Protected Header formatting'].includes(data.message);
  return (data.code === 'UNAUTHORIZED_NO_AUTH_HEADER' && data.message === 'Missing authorization header') ||
    (data.code === 'UNAUTHORIZED_INVALID_JWT_FORMAT' && data.message === 'Invalid JWT');
}

export function validateActivation({ activation, fixture, credentials, revision, ref }) {
  const errors = validateFixture(fixture, credentials);
  if (ref !== 'refs/heads/main') errors.push('Reviewed main branch is required');
  if (!/^[a-f0-9]{40}$/i.test(revision ?? '')) errors.push('An exact reviewed Git commit is required');
  if (activation?.schemaVersion !== 1 || activation?.status !== 'activated' || !Number.isFinite(Date.parse(activation?.activatedAt))) errors.push('Verified activation evidence is required');
  if (!same({ ...chapterII, enrollmentId: null }, { ...activation, enrollmentId: null })) errors.push('Activation evidence must identify the bounded Chapter II release and unit');
  if (!uuid(activation?.preservedChapterI?.curriculumReleaseId) || activation?.preservedChapterI?.unitId !== chapterIUnitId || activation.preservedChapterI.curriculumReleaseId === chapterII.curriculumReleaseId) errors.push('Separate preserved Chapter I release is required');
  for (const side of sides) {
    if (fixture?.[side]?.curriculumReleaseId !== activation?.preservedChapterI?.curriculumReleaseId || fixture?.[side]?.unitId !== chapterIUnitId) errors.push(`${side}: designated fixture must retain the preserved Chapter I context`);
  }
  return errors;
}

// Fail closed even if an unexpected UI regression attempts to start learning.
// OPTIONS may be preflighted; application data requests have a strict allowlist.
export function allowedBrowserRequest({ pathname, method, body, search = '' }) {
  if (method === 'OPTIONS') return true;
  if (pathname === '/auth/v1/user') return method === 'GET';
  if (pathname === '/auth/v1/token') return method === 'POST' && new URLSearchParams(search).get('grant_type') === 'refresh_token';
  if (pathname === '/rest/v1/profiles') return method === 'GET';
  if (method !== 'POST') return false;
  if (pathname === '/functions/v1/get-student-classes') return body && Object.keys(body).length === 0;
  // Home's teacher-feedback card reads the combined, read-only My work list (exact shape only).
  if (pathname === '/functions/v1/get-student-work') return studentWorkReadBody(body);
  if (pathname === '/functions/v1/get-student-dashboard') {
    if (body?.navigation === true && Object.keys(body).length === 1) return true;
    return body && Object.keys(body).length === 3 && ['enrollmentId', 'curriculumReleaseId', 'unitId'].every(k => uuid(body[k]));
  }
  return false;
}

export function containsProtectedContent(value) {
  const forbidden = /^(?:prompt|answerkey|correctanswer|correctoption|optionkey|optionorder|solution|explanation|stimulus)|^(?:answer|answers|itemid|itemversionid|items|options)$/;
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsProtectedContent);
  return Object.entries(value).some(([k, v]) => forbidden.test(k.toLowerCase().replaceAll('_', '')) || containsProtectedContent(v));
}

export function chapterIIContract(data, context) {
  if (data?.dashboardVersion !== 'authorized-learning-dashboard-v1' || data.readOnly !== true || !same(data.context, context)) return false;
  if (data.skills?.length !== 8 || new Set(data.skills.map(s => s.id)).size !== 8 || data.skills.some(s => !uuid(s.id))) return false;
  if (data.maximumAttempts !== 3 || containsProtectedContent(data)) return false;
  for (const [mode, count] of [['diagnostic', 16], ['mastery_check', 16], ['practice', 8], ['chapter_review', 12]]) {
    const spec = data.modes?.[mode];
    if (spec?.status !== 'configured' || spec.questions !== count || spec.hintsAllowed !== ['practice', 'chapter_review'].includes(mode)) return false;
  }
  // Exactly the original rule (all eight skills) or exactly owner decision II-2 (S07 and S09 reported separately).
  const final = data.modes.mastery_check, minima = final.minimumCorrectBySkill;
  const separate = final.schemaVersion === 'haiedu-assessment-policy-v2' ? data.skills.filter(s => /S0[79]$/.test(s.code)) : [];
  const needed = data.skills.filter(s => !separate.includes(s));
  if (final.minimumPercent !== 80 || !minima || Object.keys(minima).length !== needed.length || needed.some(s => minima[s.id] !== 1)) return false;
  if (final.schemaVersion !== 'haiedu-assessment-policy-v2') return data.skills.every(s => s.requiredForReadiness !== false);
  const exactly = ids => Array.isArray(ids) && ids.length === 6 && needed.every(s => ids.includes(s.id));
  return separate.length === 2 && exactly(final.scoredSkillIds) && exactly(final.readinessSkillIds) &&
    data.skills.every(s => s.requiredForReadiness === !separate.includes(s));
}

function preservedEvidence(data) {
  return { baseline: data.baseline, activeSession: data.activeSession, lifecycle: data.lifecycle, history: data.history,
    skills: data.skills, modes: data.modes, practiceAccess: data.practiceAccess, maximumAttempts: data.maximumAttempts };
}

// Repeated acceptance may encounter a diagnostic begun before this deployment.
// Keep the incomplete-baseline gate and snapshot the existing session rather
// than requiring an empty account or deleting its learning history.
export function incompleteBaselinePreserved(data) {
  const active = data.activeSession;
  return data.baseline === null && data.history.length === 0 &&
    data.practiceAccess?.unlocked === false && data.practiceAccess.reason === 'chapter_diagnostic_required' &&
    (active === null || (uuid(active?.id) && uuid(active.policyBindingId) &&
      active.mode === 'diagnostic' && active.targetSkillId === null && active.planned === data.modes.diagnostic.questions &&
      Number.isInteger(active.answered) && active.answered >= 0 && active.answered < active.planned));
}

// Also used by Chapter III: a designated QA learner may complete the diagnostic by hand.
export function chapterIIBaselinePreserved(data, context) {
  const { baseline, activeSession: active, history, practiceAccess } = data;
  if (baseline === null) return incompleteBaselinePreserved(data);
  if (!uuid(baseline?.id) || baseline.curriculumReleaseId !== context.curriculumReleaseId ||
      baseline.answered !== data.modes.diagnostic.questions ||
      !Number.isInteger(baseline.correct) || baseline.correct < 0 || baseline.correct > baseline.answered ||
      !Number.isFinite(Date.parse(baseline.completedAt)) ||
      practiceAccess?.unlocked !== true || practiceAccess.reason !== null) return false;
  const entry = history.find(row => row.id === baseline.id);
  // The dashboard returns at most 50 recent records. The original diagnostic
  // may fall outside that history window.
  if (entry ? !(entry.mode === 'diagnostic' && entry.status === 'completed' &&
      entry.answered === baseline.answered && entry.correct === baseline.correct &&
      entry.completedAt === baseline.completedAt) : history.length !== 50) return false;
  return active === null || (uuid(active?.id) && uuid(active.policyBindingId) &&
    ['diagnostic', 'practice', 'mastery_check', 'chapter_review'].includes(active.mode) &&
    Number.isInteger(active.planned) && active.planned > 0 &&
    Number.isInteger(active.answered) && active.answered >= 0 && active.answered < active.planned &&
    (active.targetSkillId === null || (active.mode === 'practice' && data.skills.some(skill => skill.id === active.targetSkillId))));
}

export async function runReadChecks({ fixture, activation, request, check }) {
  const contexts = {}, snapshots = {}, chapterIIStates = {};
  const hasForeignIdentity = (value, side) => {
    const other = fixture[side === 'A' ? 'B' : 'A'], text = JSON.stringify(value);
    return ['schoolId', 'classId', 'assignmentId', 'studentId', 'teacherId', 'adminId'].some(k => text.includes(other[k]));
  };
  const dashboard = async (side, context) => {
    const r = await request(`${side}_student`, '/functions/v1/get-student-dashboard', selection(context));
    check(`${side}: exact authorized chapter dashboard`, r.status === 200 && r.data?.readOnly === true && same(r.data?.context, context) && !containsProtectedContent(r.data) && !hasForeignIdentity(r.data, side), r.status);
    return r.data;
  };
  for (const side of sides) {
    const r = await request(`${side}_student`, '/functions/v1/get-student-classes', {});
    check(`${side}: navigation has only own-school contexts`, r.status === 200 && Array.isArray(r.data?.contexts) && r.data.contexts.length > 0 && !hasForeignIdentity(r.data, side) && ownNavigation(r.data.contexts, fixture[side]), r.status);
    contexts[side] = [activation.preservedChapterI, chapterII].map(target => {
      const matches = r.data.contexts.filter(c => c.curriculumReleaseId === target.curriculumReleaseId && c.unitId === target.unitId);
      check(`${side}: chapter appears once in authorized navigation`, matches.length === 1 && uuid(matches[0]?.enrollmentId));
      return matches[0];
    });
    check(`${side}: chapters share the authorized enrollment and programme`, contexts[side][0].enrollmentId === contexts[side][1].enrollmentId && uuid(contexts[side][0].subjectProgramId) && contexts[side][0].subjectProgramId === contexts[side][1].subjectProgramId);
    snapshots[side] = [];
    for (const [index, context] of contexts[side].entries()) {
      const d = await dashboard(side, context);
      check(`${side}: ${index === 0 ? 'preserved Chapter I' : 'Chapter II'} history stays in its original release`, Array.isArray(d.history) && d.history.every(s => s.curriculumReleaseId === context.curriculumReleaseId) && (!d.baseline || d.baseline.curriculumReleaseId === context.curriculumReleaseId));
      if (index === 1) {
        check(`${side}: Chapter II 16/16, 80%, its exact skill minima, practice 8 and review 12`, chapterIIContract(d, context));
        const state = d.baseline === null ? 'incomplete' : 'completed';
        check(`${side}: ${state} Chapter II baseline retains its history and practice gate`, chapterIIBaselinePreserved(d, context));
        chapterIIStates[side] = { activeSession: d.activeSession, practiceUnlocked: d.practiceAccess.unlocked };
      }
      snapshots[side].push(digest(preservedEvidence(d)));
    }
  }
  for (const side of sides) {
    const own = contexts[side], other = contexts[side === 'A' ? 'B' : 'A'];
    for (const context of other) {
      const r = await request(`${side}_student`, '/functions/v1/get-student-dashboard', selection(context));
      check(`${side}: foreign enrollment dashboard denied without data`, denied(r), r.status);
    }
    for (const role of ['admin', 'teacher']) {
      const r = await request(`${side}_${role}`, '/functions/v1/get-student-dashboard', selection(own[1]));
      check(`${side}_${role}: learner context cannot be substituted`, denied(r), r.status);
    }
    const mixed = await request(`${side}_student`, '/functions/v1/get-student-dashboard', { ...selection(own[0]), curriculumReleaseId: chapterII.curriculumReleaseId });
    check(`${side}: Chapter I cannot be selected through the Chapter II-only release`, denied(mixed), mixed.status);
  }
  for (const actor of [null, 'A_student', 'B_student', 'A_admin', 'B_admin']) for (const table of ['items', 'item_options', 'item_answer_keys']) {
    // IDs alone establish visibility without fetching protected question text/keys.
    const column = table === 'items' ? 'id' : 'item_id';
    const r = await request(actor, `/rest/v1/${table}?select=${column}&limit=1`, null, 'GET');
    check(`${actor ?? 'anonymous'}: direct ${table} reads denied or empty`, noRows(r), r.status);
  }
  const anonymous = await request(null, '/functions/v1/get-student-dashboard', selection(contexts.A[1]));
  check('anonymous: learner dashboard requires authentication', anonymousDashboardDenied(anonymous), anonymous.status);
  return {
    contexts, chapterIIStates,
    async verifyPreserved() {
      for (const side of sides) for (const [index, context] of contexts[side].entries()) {
        const current = await dashboard(side, context);
        check(`${side}: Chapter ${index === 0 ? 'I' : 'II'} baseline, sessions, history and learning state unchanged`, digest(preservedEvidence(current)) === snapshots[side][index]);
      }
    },
  };
}

// Keep enough diagnostics to distinguish a browser exception from a blocked
// request without persisting credentials, request bodies, or learner data.
export function browserErrorDiagnostic(error) {
  const message = String(error?.message ?? '');
  const category = /transition.*(?:skip|abort)|(?:skip|abort).*transition/i.test(message) ? 'view_transition_cancelled'
    : /Cannot read properties of (?:null|undefined)/.test(message) ? 'null_dom_access'
    : /(?:Failed to fetch dynamically imported module|Failed to resolve module)/.test(message) ? 'module_load'
    : /(?:Failed to fetch|NetworkError|Load failed)/.test(message) ? 'network'
    : 'unclassified';
  return { category, name: ['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'AbortError'].includes(error?.name) ? error.name : 'Error',
    messageSha256: createHash('sha256').update(message).digest('hex') };
}

export function blockedRequestDiagnostic({ pathname, method }) {
  return { method: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'].includes(method) ? method : 'OTHER',
    endpoint: /^\/(?:functions|rest)\/v1\/[a-z][a-z0-9_-]{0,70}$/.test(pathname) || /^\/auth\/v1\/(?:user|token|logout)$/.test(pathname) ? pathname : '/redacted' };
}

async function verifyChapterIIActionLink({ page, expect, link, context, action }) {
  await expect(link).toHaveCount(1);
  const destination = new URL(await link.getAttribute('href'), page.url());
  for (const [key, value] of Object.entries({ enrollment: context.enrollmentId, release: context.curriculumReleaseId, unit: context.unitId, action, skill: null })) {
    expect(destination.searchParams.get(key)).toBe(value);
  }
}

export async function verifyChapterIIPracticeGate({ page, expect, cards, context, practiceUnlocked }) {
  const practice = cards.nth(1);
  if (!practiceUnlocked) {
    await expect(practice).toContainText('Ախտորոշիչից հետո');
    await expect(practice.locator('a')).toHaveCount(0);
    return;
  }
  await expect(cards.nth(0)).toContainText('Ավարտված է');
  await expect(cards.nth(0).locator('a')).toHaveCount(0);
  await verifyChapterIIActionLink({ page, expect, link: practice.locator('a'), context, action: 'practice' });
}

export async function verifyChapterIIVisibleState({ page, expect, activeSession, context, practiceUnlocked }) {
  const cards = courseAssessmentWork(page);
  if (activeSession) {
    // The course intentionally hides launch cards while a session is active.
    // Inspect the existing resume link without following it or serving an item.
    await expect(cards.all).toHaveCount(0);
    const resume = page.locator('.course-active-session');
    await expect(resume).toContainText(`Պատասխանված է ${activeSession.answered}/${activeSession.planned} հարցի`);
    const link = resume.locator('a.course-resume');
    const label = { diagnostic: 'Ախտորոշիչ', practice: 'Վարժանք',
      mastery_check: 'Յուրացման ստուգում', chapter_review: 'Գլխի կրկնություն' }[activeSession.mode];
    await expect(link).toContainText(`Շարունակել · ${label}`);
    await verifyChapterIIActionLink({ page, expect, link, context, action: activeSession.mode });
  } else {
    await expect(page.locator('.course-active-session')).toHaveCount(0);
    await expect(cards.all).toHaveCount(4);
    await expectQuestionCounts(expect, cards, [16, 8, 16, 12]);
    await expect(cards.rules).toContainText('80%');
    await verifyChapterIIPracticeGate({ page, expect, cards, context, practiceUnlocked });
  }
}

async function browserChecks({ contexts, chapterIIStates, sessions, url, check, diagnostics }) {
  const { chromium, expect: baseExpect } = await import('@playwright/test');
  const expect = baseExpect.configure({ timeout: 30000 });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const side of sides) {
      const session = sessions.get(`${side}_student`);
      const context = await browser.newContext({ viewport: { width: 1365, height: 950 }, serviceWorkers: 'block', storageState: {
        cookies: [], origins: [{ origin: site, localStorage: [{ name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token`, value: JSON.stringify(session) }] }],
      } });
      let blocked = 0, pageErrors = 0;
      const diagnostic = { side, blockedRequestCount: 0, pageErrorCount: 0, blockedRequests: [], pageErrors: [] };
      diagnostics.push(diagnostic);
      try {
        await context.route(`${url}/**`, async route => {
          const req = route.request(), target = new URL(req.url());
          let body; try { body = req.postDataJSON(); } catch { body = null; }
          if (!allowedBrowserRequest({ pathname: target.pathname, search: target.search, method: req.method(), body })) {
            blocked++; diagnostic.blockedRequestCount = blocked;
            if (diagnostic.blockedRequests.length < 20) diagnostic.blockedRequests.push(blockedRequestDiagnostic({ pathname: target.pathname, method: req.method() }));
            await route.abort(); return;
          }
          await route.continue();
        });
        const page = await context.newPage();
        page.on('pageerror', error => {
          pageErrors++; diagnostic.pageErrorCount = pageErrors;
          if (diagnostic.pageErrors.length < 20) diagnostic.pageErrors.push(browserErrorDiagnostic(error));
        });
        page.setDefaultTimeout(30000);
        await page.goto(`${site}/index.html`, { waitUntil: 'domcontentloaded' });
        // Both releases belong in the same course card after programme grouping.
        const card = page.locator('#mySubjects .amp-subject-card').filter({ has: page.locator(`a[href*="unit=${chapterII.unitId}"]`) });
        await expect(card).toHaveCount(1);
        await expect(card.locator(`.amp-subject-class-list a[href*="unit=${chapterIUnitId}"]`)).toHaveCount(1);
        await expect(card.locator(`.amp-subject-class-list a[href*="unit=${chapterII.unitId}"]`)).toHaveCount(1);
        // Home opens the unit list itself when the only course has no chosen unit.
        if (await card.locator('details').getAttribute('open') === null) await card.locator('summary').click();
        for (const [index, target] of [contexts[side][0], contexts[side][1], contexts[side][0]].entries()) {
          if (index === 1) await page.setViewportSize({ width: 390, height: 844 });
          const links = page.locator(`${index === 0 ? '#mySubjects .amp-subject-class-list' : '.course-chapters'} a[href*="unit=${target.unitId}"]`);
          await expect(links).toHaveCount(1);
          const href = await links.getAttribute('href');
          const destination = new URL(href, site);
          check(`${side}: visible chapter link preserves exact release and enrollment`, destination.searchParams.get('enrollment') === target.enrollmentId && destination.searchParams.get('release') === target.curriculumReleaseId && destination.searchParams.get('unit') === target.unitId && !destination.searchParams.has('action'));
          if (index > 0) await page.getByTestId('unit-picker').locator('summary').click();
          await links.click();
          await expect(page.locator('#courseTitle')).toContainText(target.unitTitleHy);
          await expect(page.locator('#courseLoading')).toBeHidden();
          await page.locator('.course-tabs a[href*="tab=assessment"]').click();
          await expect(page.locator('#courseHistoryTitle')).toBeVisible();
          await expect(page.locator(`.course-chapters a[aria-current="page"][href*="unit=${target.unitId}"]`)).toHaveCount(1);
          check(`${side}: browser selected chapter matches navigation`, new URL(page.url()).searchParams.get('release') === target.curriculumReleaseId && new URL(page.url()).searchParams.get('unit') === target.unitId);
          if (target.unitId === chapterII.unitId) {
            await verifyChapterIIVisibleState({ page, expect, ...chapterIIStates[side], context: target });
            check(`${side}: Chapter II displays the expected practice gate or existing session`, true);
          }
          if (index > 0) check(`${side}: selected chapter has no mobile horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        }
        check(`${side}: native chapter switching has no page errors or attempted mutations`, pageErrors === 0 && blocked === 0);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

async function main() {
  const report = { scope: 'Chapter II pilot authenticated read-only production acceptance', schemaVersion: 1,
    revision: process.env.GITHUB_SHA, startedAt: new Date().toISOString(), status: 'running', checks: [], browserDiagnostics: [],
    limitations: ['No learning sessions, answers or exposures are created.', 'Read-only switching is not a completed learner attempt or specialist approval.'] };
  const sessions = new Map();
  const check = (label, passed, httpStatus) => {
    report.checks.push({ label, status: passed ? 'passed' : 'failed', ...(httpStatus === undefined ? {} : { httpStatus }) });
    if (!passed) throw new Error('Acceptance check failed');
  };
  let request;
  try {
    const fixture = JSON.parse(process.env.QA_TENANT_FIXTURES_JSON ?? '{}');
    const credentials = Object.fromEntries(sides.flatMap(side => roles.map(role => [`${side}_${role}`, {
      email: process.env[`QA_SCHOOL_${side}_${role.toUpperCase()}_EMAIL`], password: process.env[`QA_SCHOOL_${side}_${role.toUpperCase()}_PASSWORD`],
    }])));
    const activation = JSON.parse(await readFile(new URL(`../${activationPath}`, import.meta.url), 'utf8'));
    check('reviewed-main, verified activation and six dedicated fixture guards', validateActivation({ fixture, credentials, activation, revision: report.revision, ref: process.env.GITHUB_REF }).length === 0);
    const frontend = await waitForRelease({ expectedCommit: report.revision, timeoutMs: 60000 });
    report.frontendCommit = frontend.commit;
    check('production frontend equals exact reviewed main revision before login', frontend.commit === report.revision);
    const config = await readFile(new URL('../web/config.js', import.meta.url), 'utf8');
    const url = config.match(/export const SUPABASE_URL = "([^"]+)"/)?.[1];
    const key = config.match(/export const SUPABASE_PUBLISHABLE_KEY = "([^"]+)"/)?.[1];
    check('committed public client configuration is present', Boolean(url && key) && new URL(url).protocol === 'https:');
    request = async (actor, endpoint, body = {}, method = 'POST') => {
      try {
        const response = await fetch(`${url}${endpoint}`, { method, redirect: 'error', headers: clientHeaders(key, sessions.get(actor)?.access_token),
          ...(method === 'GET' ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(25000) });
        return { status: response.status, data: await response.json().catch(() => null) };
      } catch { return { status: 0, data: null }; }
    };
    report.readIsolation = await runIsolation({ fixture, credentials, url, key, revision: report.revision });
    check('existing two-school authenticated positive and negative controls pass', report.readIsolation.status === 'passed');
    for (const side of sides) for (const role of roles) {
      const actor = `${side}_${role}`, r = await request(null, '/auth/v1/token?grant_type=password', credentials[actor]);
      if (r.data?.access_token) sessions.set(actor, { ...r.data, expires_at: r.data.expires_at ?? Math.floor(Date.now() / 1000) + Number(r.data.expires_in) });
      check(`${actor}: authenticated expected designated QA identity`, r.status === 200 && Boolean(r.data?.access_token) && r.data?.user?.id === fixture[side][`${role}Id`], r.status);
    }
    const acceptance = await runReadChecks({ fixture, activation, request, check });
    await browserChecks({ contexts: acceptance.contexts, chapterIIStates: acceptance.chapterIIStates, sessions, url, check, diagnostics: report.browserDiagnostics });
    await acceptance.verifyPreserved();
    // A redeploy during acceptance must not inherit evidence for a different build.
    await waitForRelease({ expectedCommit: report.revision, timeoutMs: 15000 });
    check('production frontend still matches after acceptance', true);
  } catch {
    if (!report.checks.some(c => c.status === 'failed')) report.checks.push({ label: 'acceptance could not finish; raw errors withheld', status: 'failed' });
  } finally {
    for (const [actor] of sessions) {
      const r = await request(actor, '/auth/v1/logout?scope=local');
      report.checks.push({ label: `${actor}: close only the session created by this run`, status: [200, 204].includes(r.status) ? 'passed' : 'failed', httpStatus: r.status });
    }
    report.finishedAt = new Date().toISOString();
    report.status = report.checks.some(c => c.status === 'failed') ? 'failed' : 'passed';
    const reportPath = path.resolve('qa-results/chapter-ii-pilot-read-acceptance.json');
    await mkdir(path.dirname(reportPath), { recursive: true });
    await writeFile(reportPath, JSON.stringify(report, null, 2), { mode: 0o600 });
    console.log(`Chapter II production read acceptance: ${report.status}; ${report.checks.filter(c => c.status === 'passed').length}/${report.checks.length} checks passed.`);
    process.exitCode = report.status === 'passed' ? 0 : 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Acceptance evidence could not be saved. No acceptance is established.'); process.exitCode = 1; });
}
