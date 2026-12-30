// Is a skill ready for the final check? Used by the registered older-format course; courses with a
// governed policy use private.governed_skill_score_route in the database. Keep the two rules the same.
//
// Score route: enough answers, a high enough score and at least one right answer without help
// among the latest answers. Recovery route: most of the latest answers right without help.
export const READINESS = Object.freeze({
  minimumEvidence: 3, recentWindow: 5, recoveryUniqueItems: 4, recoveryIndependentCorrect: 4,
});

// The latest answers for every skill. `query(skillIds, limit)` reads newest first across those skills.
// When the pupil has more answers than `limit`, a skill practised long ago can be cut off,
// so each such skill is read on its own.
export async function loadSkillAttempts(query, skillIds, limit) {
  const { data, error } = await query(skillIds, limit);
  if (error) return { data: null, error };
  const rows = data ?? [];
  if (rows.length < limit) return { data: rows, error: null };
  const cut = skillIds.filter(id => rows.filter(row => row.skill_id === id).length < READINESS.recentWindow);
  const own = await Promise.all(cut.map(id => query([id], 50)));
  const failed = own.find(result => result.error);
  if (failed) return { data: null, error: failed.error };
  return { data: [...rows.filter(row => !cut.includes(row.skill_id)), ...own.flatMap(result => result.data ?? [])], error: null };
}

const unaidedCorrect = row => row.correct === true && !row.hint_used;

// `attempts`: rows newest first, already limited to the pupil, the course release and its current start.
export function skillReadiness(mastery, attempts, skillId, threshold) {
  const rows = attempts.filter(row => row.skill_id === skillId);
  const recent = rows.slice(0, READINESS.recentWindow);
  const unaided = recent.filter(unaidedCorrect).length;
  const scoreReached = Boolean(mastery) && mastery.evidenceCount >= READINESS.minimumEvidence && mastery.score >= threshold;
  if (scoreReached && unaided > 0) return { complete: true, source: 'mastery', needsUnaidedAnswer: false };
  const recovered = new Set(rows.map(row => row.item_id)).size >= READINESS.recoveryUniqueItems
    && recent.length >= READINESS.recentWindow && unaided >= READINESS.recoveryIndependentCorrect;
  return { complete: recovered, source: recovered ? 'recent_recovery' : null, needsUnaidedAnswer: scoreReached && !recovered };
}
