// Is a skill ready for the final check? Used by the registered older-format course; courses with a
// governed policy use private.governed_skill_score_route in the database. Keep the two rules the same.
//
// Score route: enough answers, a high enough score and at least one right answer without help
// among the latest answers. Recovery route: most of the latest answers right without help.
export const READINESS = Object.freeze({
  minimumEvidence: 3, recentWindow: 5, recoveryUniqueItems: 4, recoveryIndependentCorrect: 4,
});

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
