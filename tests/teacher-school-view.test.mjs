// School teacher roster, panel and Skills tab (plan revision 2, 21 November 2026): pure helpers and
// result rendering. Presentation of the server's saved results and classifications only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  supportEvidence, reviewSkillsMarkup, reviewSummaryMarkup, recentAnswersMarkup, answeredBeforeCheck, schoolNextStep, pupilNextStep, activeWorkProgress,
  recentAccuracySummary, schoolSkillCardsMarkup, skillAttentionBand, currentSkillResult, classSkillOverview, workKindLabel,
} from '../web/teacher-skill-evidence.mjs';
import { schoolCheckResultMarkup, schoolCheckPercent, schoolAttemptMarkup, matchedCheckCounts, assessmentResultMarkup } from '../web/assessment-reporting.mjs';

const contract = (mode, extra = {}) => ({ mode, releaseId: 'r1', unitId: 'u1', blueprintId: 'b1', policyBindingId: null, modelId: 'm1',
  academicPolicyId: 'a1', runtimeBuildId: 'x1', provenanceStatus: 'exact', modelProvenanceStatus: 'exact', runtimeProvenanceStatus: 'exact', ...extra });
const est = (band, mode, lastAttemptAt, extra = {}) => ({ status: band, band, percent: band === 'needs_support' ? 30 : band === 'developing' ? 55 : 90,
  evidenceCount: 4, sessionCount: 1, lastAttemptAt, contract: contract(mode), ...extra });
const row = (skillId, estimates, extra = {}) => ({ skillId, code: `U-${skillId}`, nameHy: `Հմտություն ${skillId}`, evidenceCount: 4,
  status: estimates.length > 1 ? 'mixed_contracts' : estimates[0]?.status ?? 'not_assessed', band: estimates.length === 1 ? estimates[0].band : 'not_assessed', estimates, ...extra });
const textOf = html => html.replace(/<[^>]+>/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);

test('support list: one entry per skill, weakest first; sparse and unavailable results never count', () => {
  const student = { matrix: [
    row('S01', [est('needs_support', 'practice', '2026-11-14T08:00:00Z', { percent: 40 })]),
    row('S02', [est('insufficient_evidence', 'practice', '2026-11-20T08:00:00Z', { band: 'not_assessed', percent: 20 })]),
    row('S03', [est('provenance_unavailable', 'practice', '2026-11-20T09:00:00Z', { band: 'not_assessed', percent: null })]),
    row('S07', [est('needs_support', 'practice', '2026-11-14T09:30:00Z', { percent: 25 }), est('needs_support', 'diagnostic', '2026-11-02T10:00:00Z', { percent: 10 })]),
  ] };
  assert.deepEqual(supportEvidence(student).map(e => [e.row.skillId, e.kind, e.estimate.percent]), [['S07', 'Վարժություն', 25], ['S01', 'Վարժություն', 40]]);
  assert.deepEqual(supportEvidence({ matrix: [row('S01', [est('developing', 'practice', '2026-11-14')])] }), []);
  const tie = supportEvidence({ matrix: ['S05', 'S02', 'S03'].map(id => row(id, [est('needs_support', 'practice', 'not-a-date')])) });
  assert.deepEqual(tie.map(e => e.row.skillId), ['S05', 'S02', 'S03'], 'equal results keep the unit order');
});

test('one rule: enough later work replaces the starting check in both directions, and is never averaged', () => {
  const start = (band, percent) => est(band, 'diagnostic', '2026-11-01T00:00:00Z', { percent });
  const improved = row('S01', [start('needs_support', 25), est('secure', 'practice', '2026-11-10T00:00:00Z', { percent: 88 })]);
  assert.equal(currentSkillResult(improved).percent, 88);
  assert.equal(skillAttentionBand(improved), null, 'an improved pupil is no longer flagged');
  const slipped = row('S02', [start('secure', 90), est('needs_support', 'practice', '2026-11-10T00:00:00Z', { percent: 30 })]);
  assert.equal(skillAttentionBand(slipped), 'needs_support');
  const few = row('S03', [start('needs_support', 25), est('insufficient_evidence', 'practice', '2026-11-10T00:00:00Z', { band: 'not_assessed', percent: 100, evidenceCount: 2 })]);
  assert.equal(currentSkillResult(few).percent, 25, 'too few answers: the starting check still speaks');
  // An undated or older-dated practice result still counts as later work; the newest later work wins.
  assert.equal(currentSkillResult(row('S04', [start('needs_support', 25), est('secure', 'practice', null)])).band, 'secure');
  assert.equal(skillAttentionBand(row('S05', [est('secure', 'practice', '2026-11-10T00:00:00Z'), est('needs_support', 'mastery_check', '2026-11-12T00:00:00Z')])), 'needs_support');
  assert.equal(skillAttentionBand(row('S06', [est('needs_support', 'mastery_check', '2026-11-12T00:00:00Z'), est('secure', 'practice', '2026-11-14T00:00:00Z')])), null);
});

test('next step: the lowest skill by name, including skills with several results; course steps come first', () => {
  const matrix = [row('S01', [est('needs_support', 'practice', '2026-11-10T00:00:00Z', { percent: 43 })]),
    row('S02', [est('needs_support', 'diagnostic', '2026-11-01T00:00:00Z', { percent: 40 }), est('needs_support', 'practice', '2026-11-10T00:00:00Z', { percent: 25 })])];
  const suggested = { action: 'practice_skill', messageHy: 'Աշխատել S01 հմտության վրա' };
  const next = pupilNextStep({ matrix, intervention: suggested });
  assert.deepEqual([next.kind, next.text], ['practice', 'Աշխատել «Հմտություն S02» հմտության վրա']);
  for (const [action, text] of [['required_chapter_review', 'Նախ պետք է ավարտի գլխի կրկնությունը։'], ['take_diagnostic', 'Նախ պետք է անցնի ախտորոշիչը։'], ['finish_active_session', 'server']]) {
    const step = pupilNextStep({ matrix, intervention: { action, messageHy: 'server' } });
    assert.deepEqual([step.kind, step.text, step.weakest.row.skillId], ['course', text, 'S02']);
  }
  assert.equal(pupilNextStep({ matrix: [row('S01', [est('secure', 'practice', 'x')])], intervention: { action: 'monitor' } }).text, 'Աջակցության կարիք չի երևում։');
  assert.equal(pupilNextStep({ matrix: [row('S01', [])] }).text, 'Տվյալները դեռ քիչ են։');
});

test('class overview: most pupils needing support first, then the lowest result; unknown pupils are counted apart', () => {
  const skills = ['S01', 'S02', 'S03'].map(id => ({ skillId: id, nameHy: id }));
  const pupil = (...p) => ({ matrix: p.map((percent, i) => row(skills[i].skillId, percent === null ? [] : [est(percent < 50 ? 'needs_support' : percent < 75 ? 'developing' : 'secure', 'practice', 'x', { percent })])) });
  const rows = classSkillOverview([pupil(40, 30, 90), pupil(90, 60, 90), pupil(null, null, null)], skills);
  assert.deepEqual(rows.map(r => [r.skillId, r.needsSupport.length, r.developing.length, r.secure, r.unknown]), [['S02', 1, 1, 0, 1], ['S01', 1, 0, 1, 1], ['S03', 0, 0, 2, 1]]);
});

test('«before the check» needs two valid timestamps and a strictly earlier answer', () => {
  const check = { completedAt: '2026-11-12T10:00:00Z' };
  assert.equal(answeredBeforeCheck('2026-11-12T09:59:59Z', check), true);
  assert.equal(answeredBeforeCheck('2026-11-12T10:00:00Z', check), false);
  assert.equal(answeredBeforeCheck('2026-11-12T18:00:00Z', check), false, 'same day, later time');
  assert.equal(answeredBeforeCheck(null, check), false);
  assert.equal(answeredBeforeCheck('bad', check), false);
  assert.equal(answeredBeforeCheck('2026-11-01T00:00:00Z', { completedAt: null }), false);
  assert.equal(answeredBeforeCheck('2026-11-01T00:00:00Z', null), false);
});

test('evidence: estimates stay separate; a shared blueprint and model with another runtime build is not merged', () => {
  const a = est('needs_support', 'practice', '2026-11-10T00:00:00Z'), b = est('secure', 'practice', '2026-11-11T00:00:00Z', { contract: contract('practice', { runtimeBuildId: 'x2' }) });
  const html = schoolSkillCardsMarkup([row('S01', [a, b])]);
  assert.match(html.match(/data-skill-evidence="S01"[\s\S]*?<\/summary>/)[0], /Կայուն · 90%/, 'the newest result speaks');
  assert.equal((html.match(/class="skill-estimate /g) || []).length, 2, 'both estimates rendered');
  assert.equal((html.match(/evidence-technical-details/g) || []).length, 2, 'each estimate keeps its own contract');
  const single = schoolSkillCardsMarkup([row('S02', [est('developing', 'practice', '2026-11-10T00:00:00Z')])]);
  assert.doesNotMatch(single, /Առանձին արդյունքներ/);
  assert.match(single, /Վարժություն<\/span><span class="school-pill developing">Զարգացող · 55%/);
});

test('panel skills: support is open and weakest first, the rest are folded, and both results are shown', () => {
  const rows = [row('S01', [est('secure', 'practice', 'x')]), row('S02', [est('developing', 'practice', 'x')]),
    row('S03', [est('needs_support', 'diagnostic', '2026-11-01T00:00:00Z', { percent: 40 })]), row('S04', []),
    row('S05', [est('needs_support', 'diagnostic', '2026-11-01T00:00:00Z', { percent: 43 }), est('needs_support', 'practice', '2026-11-10T00:00:00Z', { percent: 25 })])];
  const html = schoolSkillCardsMarkup(rows);
  assert.deepEqual([...html.matchAll(/data-skill-evidence="(S\d+)"/g)].map(m => m[1]), ['S05', 'S03', 'S02', 'S01', 'S04']);
  assert.match(html, /<h3[^>]*>2 հմտության համար աջակցություն է պետք<\/h3>/);
  assert.deepEqual([...html.matchAll(/data-skill-group="(\w+)"( open)?/g)].map(m => [m[1], m[2]]), [['developing', undefined], ['secure', undefined], ['unknown', undefined]]);
  const first = html.match(/data-skill-evidence="S05"[\s\S]*?<\/summary>/)[0];
  assert.match(first, /Վարժություն<\/span><span class="school-pill needs_support">Աջակցություն է պետք · 25%/);
  assert.match(first, /Ախտորոշիչ \(սկզբում\)<\/span><span class="subtle">43%/);
  assert.match(html.match(/data-skill-evidence="S04"[\s\S]*?<\/summary>/)[0], /Դեռ չկա/);
  assert.doesNotMatch(html, /U-S0/, 'names, not codes');
  assert.match(schoolSkillCardsMarkup([row('S01', [], { nameHy: '<script>x</script>' })]), /&lt;script&gt;x/);
});

test('review table: names, the card\'s own status, help only when used, and no invented status', () => {
  const rows = [row('S01', [est('needs_support', 'practice', '2027-01-01T10:00:00Z', { percent: 26 })], { nameHy: 'Առաջին' }), row('S02', [est('developing', 'practice', '2027-01-01T10:00:00Z', { percent: 60 })], { nameHy: 'Երկրորդ <b>' }), row('S03', [], { nameHy: 'Երրորդ', evidenceCount: 0 })];
  const review = (r, extra = {}) => ({ skillId: r?.skillId, code: r?.code ?? 'X-S09', independentCorrect: 1, independentObservations: 2, hintAssistedResponses: 0, failedLatestMastery: false, ...extra });
  const html = reviewSkillsMarkup([review(rows[0], { failedLatestMastery: true }), review(rows[1], { hintAssistedResponses: 3 }), review(rows[2]), review(null)], rows);
  const lines = html.match(/<tr role="row" data-testid="review-skill-row">[\s\S]*?<\/tr>/g);
  assert.equal(lines.length, 4);
  assert.match(lines[0], /Առաջին[\s\S]*1 \/ 2[\s\S]*Այո[\s\S]*school-pill needs_support">Աջակցություն է պետք · 26%/);
  assert.doesNotMatch(lines[0], /օգնությամբ/);
  assert.match(lines[1], /Երկրորդ &lt;b&gt;[\s\S]*օգնությամբ՝ 3[\s\S]*Ոչ[\s\S]*Զարգացող · 60%/);
  assert.doesNotMatch(lines[2] + lines[3], /school-pill/); assert.match(lines[2], /Տվյալ դեռ չկա/); assert.match(lines[3], /X-S09/);
  assert.doesNotMatch(html, /Շեմերը/);
  assert.match(reviewSkillsMarkup([], rows), /բավարար տվյալ դեռ չկա/);
  assert.match(reviewSkillsMarkup(undefined, undefined), /բավարար տվյալ դեռ չկա/);
});

test('review table with sources: each status names its work and counts its answers, without changing the percentage', () => {
  const rows = [row('S06', [est('developing', 'mastery_check', '2027-01-01T15:14:00Z', { percent: 50, evidenceCount: 4, sessionCount: 2 }), est('developing', 'practice', '2027-01-01T13:37:00Z', { percent: 53, evidenceCount: 13, sessionCount: 2 })]), row('S03', [])];
  const review = rows.map(r => ({ skillId: r.skillId, independentCorrect: 5, independentObservations: 5 }));
  const html = reviewSkillsMarkup(review, rows, { source: true });
  assert.deepEqual(textOf(html.slice(html.indexOf('<tbody'))).filter(text => /%|ստուգում$|անգամ|պատասխան$/.test(text)), ['Զարգացող · 50%', 'Յուրացման ստուգում', '2 անգամ', '4 պատասխան']);
  assert.equal(html.match(/review-skill-source"/g).length, 2, 'one source (class and test id); a skill without a status has none');
  assert.match(html, /այդ թվում՝ նախորդ փորձերի/);
  assert.doesNotMatch(reviewSkillsMarkup(review, rows), /review-skill-source|նախորդ փորձերի/, 'the personal-account page is unchanged');
});

test('review summary: one line, optional and helped answers only when there are any, nothing before the first review', () => {
  const text = review => textOf(reviewSummaryMarkup(review)).join(' ').replace(/\s+/g, ' ');
  const skills = [{ independentCorrect: 5, independentObservations: 5 }, { independentCorrect: 6, independentObservations: 7, hintAssistedResponses: 0 }];
  assert.equal(text({ requiredReviewsCompleted: 1, optionalReviewsCompleted: 0, skills }), 'Պարտադիր կրկնություն՝ 1 · ինքնուրույն ճիշտ՝ 11 / 12');
  assert.equal(text({ requiredReviewsCompleted: 1, optionalReviewsCompleted: 2, skills: [{ hintAssistedResponses: 3 }] }), 'Պարտադիր կրկնություն՝ 1 · լրացուցիչ կրկնություն՝ 2 · օգնությամբ պատասխան՝ 3');
  for (const empty of [null, undefined, {}, { requiredReviewsCompleted: 0 }]) assert.equal(reviewSummaryMarkup(empty), '');
});

test('latest answers: each goes to the work that was open then, in the unit order, with names and no codes', () => {
  const rows = [row('S01', [], { nameHy: 'Առաջին' }), row('S02', [], { nameHy: 'Երկրորդ <b>' })];
  const work = (id, mode, startedAt, completedAt, answered) => ({ id, mode, status: completedAt ? 'completed' : 'active', startedAt, completedAt, answered });
  const answer = (skillId, mode, createdAt, correct = true, hintUsed = false) => ({ skillId, itemCode: 'U-Q1', correct, hintUsed, createdAt, contract: contract(mode) });
  const sessions = [work('p2', 'practice', '2027-01-02T10:00:00Z', '2027-01-02T10:10:00Z', 1), work('p1', 'practice', '2027-01-01T10:00:00Z', '2027-01-02T10:20:00Z', 5)];
  const recentAttempts = [answer('S02', 'practice', '2027-01-02T10:15:00Z', false), answer('S01', 'practice', '2027-01-02T10:14:00Z', true, true), answer('S01', 'practice', '2027-01-02T10:05:00Z')];
  const html = recentAnswersMarkup({ sessions, recentAttempts }, rows), works = html.split('<section').slice(1);
  assert.equal(works.length, 2, 'two practices of one day stay apart, also when one was finished inside the other');
  assert.match(works[0], /2 պատասխան[\s\S]*Առաջին[\s\S]*1 \/ 1 ճիշտ[\s\S]*օգնությամբ՝ 1[\s\S]*Երկրորդ &lt;b&gt;[\s\S]*has-mistake[\s\S]*0 \/ 1 ճիշտ/);
  assert.match(works[1], /1 պատասխան[\s\S]*1 \/ 1 ճիշտ/); assert.doesNotMatch(html, /U-/);
  const last = recentAnswersMarkup({ sessions: [sessions[1]], recentAttempts: recentAttempts.slice(0, 2) }, rows);
  assert.match(last, /վերջին 2 պատասխանը 5-ից/, 'the list stops at the latest answers, so the oldest work can be partial');
  const loose = recentAnswersMarkup({ sessions: [], recentAttempts: [answer('S09', 'practice', 'not-a-date'), { correct: true }] }, rows);
  assert.match(loose, /Վարժություն[\s\S]*Հմտության անունը հասանելի չէ[\s\S]*Աշխատանք/); assert.doesNotMatch(loose, /Invalid|NaN|undefined/);
  assert.match(recentAnswersMarkup({}, rows), /Տվյալ չկա/);
});

test('next step: school-only texts for class-based actions; every other action keeps the server text', () => {
  assert.equal(schoolNextStep({ action: 'mastery_check_retry', messageHy: 'server' }), 'Այս դասարանում ավարտվել է գլխի պարտադիր կրկնություն։');
  assert.equal(schoolNextStep({ action: 'review_chapter', messageHy: 'server' }), 'Առաջարկվում է կրկնել գլուխը։');
  assert.equal(schoolNextStep({ action: 'unit_complete', messageHy: 'server' }), 'Ստուգումը հանձնված է։');
  for (const action of ['practice_skill', 'monitor', 'finish_active_session'])
    assert.equal(schoolNextStep({ action, messageHy: `server ${action}` }), `server ${action}`);
  assert.equal(schoolNextStep(null), null);
  assert.equal(activeWorkProgress({ mode: 'practice', answered_count: 3, planned_item_count: 8 }), 'Վարժությունն ընթացքի մեջ է · պատասխանել է 8 հարցից 3-ին');
  assert.equal(activeWorkProgress({ mode: 'chapter_review', answered_count: 5, planned_item_count: 12 }), 'Գլխի կրկնությունն ընթացքի մեջ է · պատասխանել է 12 հարցից 5-ին');
  assert.equal(activeWorkProgress({ mode: 'mastery_check', answered_count: 5, planned_item_count: 20 }), null, 'no approved text; no running correctness');
});

test('recent accuracy: from the same returned sample; kind and count from the sample; 0% shown; hidden otherwise', () => {
  const sample = n => Array.from({ length: n }, () => ({ contract: contract('chapter_review') }));
  assert.deepEqual(recentAccuracySummary({ recentAccuracy: 0, recentAttempts: sample(14) }), { percent: 0, kind: 'Գլխի կրկնություն', count: 14 });
  assert.equal(recentAccuracySummary({ recentAccuracy: null, recentAttempts: sample(5) }), null);
  assert.equal(recentAccuracySummary({ recentAccuracy: 80, recentAttempts: [] }), null);
  assert.equal(recentAccuracySummary({ recentAccuracy: 80, recentAttempts: [...sample(2), { contract: contract('practice') }] }), null, 'mixed contracts');
  assert.equal(workKindLabel({ contract: { mode: 'diagnostic' } }), 'Ախտորոշիչ');
});

const v2 = (groups, score, passed = true) => ({ schemaVersion: 'haiedu-assessment-result-v2', passed, score, groups });
const g = (label, correct, answered, determinesPass) => ({ key: label, label, correct, answered, percent: answered ? Math.round(100 * correct / answered) : null, determinesPass });

test('school check result: older check counts only from one matching session; otherwise percentage only', () => {
  const check = { result: 'passed', percent: 90, completedAt: '2026-11-09T10:00:00Z', assessmentResult: null };
  const s = (completedAt, correct = 18, answered = 20) => ({ mode: 'mastery_check', status: 'completed', completedAt, correct, answered });
  assert.match(schoolCheckResultMarkup(check, [s('2026-11-09T10:00:00Z')]), /18 \/ 20 · 90%/);
  assert.deepEqual(matchedCheckCounts(check, [s('2026-11-01T00:00:00Z'), s('2026-11-02T00:00:00Z')]), null, 'no blind first check');
  const unmatched = schoolCheckResultMarkup(check, [s('2026-11-01T00:00:00Z')]);
  assert.match(unmatched, />90%</); assert.doesNotMatch(unmatched, /\/ 20/);
  const ambiguous = schoolCheckResultMarkup(check, [s('2026-11-09T10:00:00Z'), s('2026-11-09T10:00:00Z', 17)]);
  assert.match(ambiguous, />90%</); assert.doesNotMatch(ambiguous, /\/ 20/);
  // A failed check at 80% stays failed: status comes from the saved result, never from the percentage.
  const failed = schoolCheckResultMarkup({ result: 'failed', percent: 80, completedAt: '2026-11-05T10:00:00Z' }, [s('2026-11-05T10:00:00Z', 16, 20)]);
  assert.match(failed, /Չի հանձնվել/); assert.match(failed, /16 \/ 20 · 80%/); assert.doesNotMatch(failed, /Հանձնված է/);
  assert.match(schoolCheckResultMarkup(null), /Այս դասարանում ստուգման արդյունք դեռ չի գրանցվել։/);
});

test('school check result: single scored group equal to the score is shown once, with its label', () => {
  const record = v2([g('Պարտադիր և օժանդակ հմտություններ', 15, 18, true), g('Լրացուցիչ վերջնարդյունք', 0, 2, false)], { correct: 15, answered: 18, percent: 83 });
  const html = schoolCheckResultMarkup({ result: 'passed', percent: 75, completedAt: '2026-11-12T10:00:00Z', assessmentResult: record });
  const lines = textOf(html);
  assert.equal(lines.filter(l => /15\/18 · 83%|15 \/ 18 · 83%/.test(l)).length, 1);
  assert.ok(lines.includes('Պարտադիր և օժանդակ հմտություններ՝ 15/18 · 83% · հաշվի է առնվում ստուգումը հանձնելիս'));
  assert.ok(lines.includes('Լրացուցիչ վերջնարդյունք՝ 0/2 · 0%'), '0/2 is an assessed zero');
  assert.doesNotMatch(html, /75%|15 \/ 20/, 'raw whole-check figures never replace the saved result');
  assert.equal(schoolCheckPercent({ result: 'passed', percent: 75, assessmentResult: record }), 83, 'the list says the same as the panel');
  assert.equal(schoolCheckPercent({ result: 'passed', percent: 90, assessmentResult: null }), 90);
  assert.equal(schoolCheckPercent({ result: 'passed', percent: 75, assessmentResult: { schemaVersion: 'x', passed: true } }), null);
});

test('school check result: several scored groups show the saved combined score once, then every group', () => {
  const record = v2([g('Պարտադիր վերջնարդյունքներ', 8, 10, true), g('Օժանդակ հմտություններ', 2, 2, true), g('Լրացուցիչ վերջնարդյունքներ', 0, 0, false)], { correct: 10, answered: 12, percent: 83 });
  const lines = textOf(schoolCheckResultMarkup({ result: 'passed', percent: 69, completedAt: '2026-11-13T10:00:00Z', assessmentResult: record }));
  assert.equal(lines.filter(l => l === '10 / 12 · 83%').length, 1);
  assert.ok(lines.includes('Պարտադիր վերջնարդյունքներ՝ 8/10 · 80% · հաշվի է առնվում ստուգումը հանձնելիս'));
  assert.ok(lines.includes('Օժանդակ հմտություններ՝ 2/2 · 100% · հաշվի է առնվում ստուգումը հանձնելիս'));
  assert.ok(lines.includes('Լրացուցիչ վերջնարդյունքներ՝ Չի գնահատվել'), '0/0 is unassessed');
});

test('school check result: v3 points, malformed records and label escaping', () => {
  const points = { schemaVersion: 'haiedu-assessment-result-v3', passed: false, score: { earned: 7.5, possible: 10, percent: 75 },
    groups: [{ key: 'm', label: 'Գնահատվող <i>', earned: 7.5, possible: 10, percent: 75, determinesPass: true }, { key: 'a', label: 'Լրացուցիչ', earned: 1, possible: 2, percent: 50, determinesPass: false }] };
  const html = schoolCheckResultMarkup({ result: 'failed', percent: 75, completedAt: '2026-11-13T10:00:00Z', assessmentResult: points });
  assert.match(html, /Չի հանձնվել/); assert.match(html, /Գնահատվող &lt;i&gt;՝ 7\.5\/10 միավոր/); assert.match(html, /Լրացուցիչ՝ 1\/2 միավոր/);
  assert.doesNotMatch(html, /<i>/);
  for (const bad of [{ schemaVersion: 'haiedu-assessment-result-v9', passed: true, score: { correct: 1, answered: 1 }, groups: [] },
    v2([g('x', 1, 2, true)], { correct: 3, answered: 2 }), { schemaVersion: 'haiedu-assessment-result-v2', score: { correct: 1, answered: 2 }, groups: [] }]) {
    const out = schoolCheckResultMarkup({ result: 'passed', percent: 75, completedAt: '2026-11-13T10:00:00Z', assessmentResult: bad });
    assert.match(out, /Տվյալը հասանելի չէ/); assert.doesNotMatch(out, /75%/, 'no fallback to the raw percentage');
  }
});

test('history attempt lines carry each attempt’s own saved score', () => {
  assert.deepEqual(textOf(schoolAttemptMarkup({ assessmentResult: 'failed', correct: 16, answered: 20, scorePercent: 80, reporting: null })), ['Ստուգումը դեռ չի հանձնվել · 16 / 20 · 80%']);
  const record = v2([g('Պարտադիր և օժանդակ հմտություններ', 15, 18, true), g('Լրացուցիչ վերջնարդյունք', 0, 2, false)], { correct: 15, answered: 18, percent: 83 });
  assert.deepEqual(textOf(schoolAttemptMarkup({ assessmentResult: 'passed', correct: 15, answered: 20, scorePercent: 75, reporting: record })),
    ['Ստուգումը հանձնված է · 15 / 18 · 83%', 'Լրացուցիչ վերջնարդյունք՝ 0/2 · 0%']);
});

test('the student and personal displays are unchanged by the school renderer', () => {
  const record = v2([g('Պարտադիր', 8, 10, true)], { correct: 8, answered: 10, percent: 80 });
  assert.match(assessmentResultMarkup(record, { includeScope: false }), /Ստուգումը հանձնված է · 8\/10 · 80%/);
});
