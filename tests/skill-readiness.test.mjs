// A high score makes a skill ready only with a recent right answer without help (owner decision, 30 December 2026).
// The rule itself, the real older-format handlers on a reduced in-memory database, and the release package's text.
// The database functions run unchanged in tests/skill-readiness-integration.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { READINESS, loadSkillAttempts, skillReadiness } from '../supabase/functions/_shared/skill-readiness.mjs';
import { legacyDatabase, handlers, setReadiness, STUDENT, SKILLS, RELEASE, itemId } from './fixtures/legacy-chapter-i-db.mjs';

const helped = { skill_id: 'a', correct: true, hint_used: true }, alone = { ...helped, hint_used: false }, wrong = { ...alone, correct: false };
const answers = (...list) => list.map((row, n) => ({ ...row, item_id: 'q' + n }));
const high = { score: 0.72, evidenceCount: 3 };
const decide = (mastery, list, skill = 'a') => skillReadiness(mastery, list, skill, 0.72);

test('the score route needs one right answer without help among the last five answers', () => {
  assert.deepEqual(decide(high, answers(helped, helped, helped)), { complete: false, source: null, needsUnaidedAnswer: true });
  assert.deepEqual(decide(high, answers(helped, helped, helped, helped, alone)), { complete: true, source: 'mastery', needsUnaidedAnswer: false });
  assert.equal(decide(high, answers(helped, helped, helped, helped, helped, alone)).needsUnaidedAnswer, true, 'the sixth answer is too old');
  assert.equal(decide(high, answers(wrong, helped)).complete, false, 'a wrong answer without help does not count');
  assert.equal(decide(high, answers(alone), 'b').needsUnaidedAnswer, true, 'another skill does not count');
});

test('the recovery route and low scores are as before', () => {
  const low = { score: 0.5, evidenceCount: 9 };
  assert.deepEqual(decide(low, answers(alone, alone, wrong, alone, alone)), { complete: true, source: 'recent_recovery', needsUnaidedAnswer: false });
  assert.deepEqual(decide(low, answers(alone, alone, helped, helped, alone)), { complete: false, source: null, needsUnaidedAnswer: false });
  assert.deepEqual(decide(undefined, []), { complete: false, source: null, needsUnaidedAnswer: false });
  assert.equal(decide({ score: 0.9, evidenceCount: 2 }, answers(alone, alone)).complete, false);
});

test('the older-format status, start and dashboard all name the skill that lacks an answer without help', async t => {
  const db = await legacyDatabase(); t.after(() => db.close());
  const h = await handlers(db), as = { actor: STUDENT };
  await setReadiness(db, SKILLS.map(() => true), [2]);
  const flagged = list => list.filter(s => s.needsUnaidedAnswer).map(s => s.code), code = SKILLS[2].code;
  const status = (await h.status.call({}, as)).body;
  assert.equal(status.eligible, false);
  assert.deepEqual([status.requiredSkills.map(s => s.code), flagged(status.requiredSkills)], [[code], [code]]);
  const start = (await h.start.call({ mode: 'mastery_check' }, as)).body;
  assert.deepEqual([start.reason, flagged(start.requiredSkills)], ['skills_not_ready', [code]]);
  const dashboard = (await h.dashboard.call({}, as)).body;
  assert.deepEqual([flagged(dashboard.skills), dashboard.progress.requiredCompleted], [[code], 9]);
  await db.query("insert into attempts(student_id,skill_id,item_id,correct,curriculum_release_id,created_at) values($1,$2,$3,true,$4,now()+interval '1 second')",
    [STUDENT, SKILLS[2].id, itemId(2, 1), RELEASE]);
  assert.equal((await h.status.call({}, as)).body.eligible, true, 'one right answer without help opens the check');
});

test('a long history of other skills does not hide the right answer without help', async t => {
  const db = await legacyDatabase(); t.after(() => db.close());
  const h = await handlers(db), as = { actor: STUDENT };
  await setReadiness(db, SKILLS.map(() => true));
  await db.query(`insert into attempts(student_id,skill_id,item_id,correct,curriculum_release_id,created_at)
    select $1,$2,$3,true,$4,now()+n*interval '1 second' from generate_series(1,1100) n`, [STUDENT, SKILLS[0].id, itemId(0, 1), RELEASE]);
  assert.equal((await h.status.call({}, as)).body.eligible, true);
  assert.equal((await h.dashboard.call({}, as)).body.skills.some(s => s.needsUnaidedAnswer), false);
  assert.notEqual((await h.start.call({ mode: 'mastery_check' }, as)).body.reason, 'skills_not_ready');
});

test('a failed read of the answers is an error, not "not ready"', async () => {
  const error = { code: 'x' }, row = { skill_id: 'a' };
  assert.deepEqual(await loadSkillAttempts(async () => ({ data: null, error }), ['a'], 1), { data: null, error });
  assert.deepEqual(await loadSkillAttempts(async ids => ids.length > 1 ? { data: [row], error: null } : { data: null, error }, ['a', 'b'], 1), { data: null, error });
});

test('every place that decides readiness uses the shared rule', () => {
  for (const name of ['get-mastery-check-status', 'start-learning-session', 'get-student-dashboard', 'get-session-item']) {
    const source = readFileSync(`supabase/functions/${name}/index.ts`, 'utf8');
    assert.match(source, /skillReadiness\(/, name);
    assert.doesNotMatch(source, />= MASTERY_THRESHOLD/, `${name} decides by the score alone`);
  }
  const forward = readFileSync('supabase/releases/skill-readiness-unaided-1/forward.sql', 'utf8');
  assert.match(forward, /John's approval/);
  assert.equal(READINESS.recentWindow, 5);
});
