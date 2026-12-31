// The one rule every teacher view uses to say where a pupil stands in a skill.
// Bands and percentages are the server's; results are chosen here, never averaged or recalculated.
export const SKILL_BANDS = Object.freeze({ secure: 'Կայուն', developing: 'Զարգացող', needs_support: 'Աջակցություն է պետք' });
const rank = { needs_support: 0, developing: 1, secure: 2 };
const time = value => { const t = Date.parse(value ?? ''); return Number.isFinite(t) ? t : -Infinity; };
const evidenceMode = estimate => estimate.contract?.mode ?? null;

// Present the server's governed classifications; never combine contracts or
// derive a skill classification from an assessment's overall pass decision.
export function skillEvidenceState(row = {}) {
  if (row.status === 'mixed_contracts' || row.estimates?.length > 1) {
    return { kind: 'separate', label: 'Առանձին արդյունքներ', band: 'separate' };
  }
  if (row.status === 'provenance_unavailable') {
    return { kind: 'unavailable', label: 'Ցուցանիշը հասանելի չէ', band: 'not_assessed' };
  }
  if (row.status === 'insufficient_evidence') {
    return { kind: 'insufficient', label: 'Տվյալները դեռ քիչ են', band: 'not_assessed' };
  }
  if (Object.hasOwn(SKILL_BANDS, row.band) && Number.isFinite(row.percent)) {
    return { kind: 'classified', label: `${SKILL_BANDS[row.band]} · ${row.percent}%`, band: row.band };
  }
  return Number(row.evidenceCount) > 0 || Number(row.observedEvidenceCount) > 0 || Number(row.excludedEvidenceCount) > 0
    ? { kind: 'unavailable', label: 'Ցուցանիշը հասանելի չէ', band: 'not_assessed' }
    : { kind: 'none', label: 'Տվյալ դեռ չկա', band: 'not_assessed' };
}

// The server's separate estimates for one skill row (one per full evidence contract).
export const skillEstimates = (row = {}) => (row.estimates?.length ? row.estimates : Number(row.evidenceCount) > 0 || Object.hasOwn(SKILL_BANDS, row.band) ? [row] : []);

// Owner rule of 31 December 2026: work done after the starting check speaks for the pupil once it has
// enough answers to be classified, the newest first; until then the starting check does. The starting
// check is taken once, so it must not keep flagging a pupil who has since improved.
export function currentSkillResult(row = {}) {
  const classified = skillEstimates(row).filter(estimate => skillEvidenceState(estimate).kind === 'classified');
  const later = classified.filter(estimate => evidenceMode(estimate) !== 'diagnostic');
  return (later.length ? later : classified)
    .sort((a, b) => time(b.lastAttemptAt) - time(a.lastAttemptAt) || rank[a.band] - rank[b.band] || a.percent - b.percent)[0] ?? null;
}

// Where the skill stands: a server band, or null while there is too little to say.
export const skillBand = row => currentSkillResult(row)?.band ?? null;
export function skillAttentionBand(row = {}) {
  const band = skillBand(row);
  return band === 'secure' ? null : band;
}

// Every skill that still needs work, weakest first. The flag, the next step and the panel all read this order.
export function weakSkillResults(student = {}) {
  return (student.matrix ?? []).map((row, index) => ({ row, index, estimate: currentSkillResult(row) }))
    .filter(item => item.estimate && item.estimate.band !== 'secure')
    .sort((a, b) => rank[a.estimate.band] - rank[b.estimate.band] || a.estimate.percent - b.estimate.percent || a.index - b.index);
}
export function lowestWeakPercent(row = {}) {
  const current = currentSkillResult(row);
  return current && current.band !== 'secure' ? current.percent : Infinity;
}

const skillKey = (skill = {}) => skill.id ?? skill.skillId ?? null;
// The class, skill by skill: how many pupils stand where, most urgent first, then the unit's own order.
export function classSkillOverview(students = [], skills = []) {
  return skills.map((skill, index) => {
    const row = { skillId: skillKey(skill), nameHy: skill.nameHy, index, needsSupport: [], developing: [], secure: 0, unknown: 0, lowest: Infinity };
    for (const student of students) {
      const cell = student.matrix?.[index], band = skillBand(cell);
      row.skillId ??= cell?.skillId ?? null;
      row.lowest = Math.min(row.lowest, lowestWeakPercent(cell));
      if (band === 'needs_support') row.needsSupport.push(student);
      else if (band === 'developing') row.developing.push(student);
      else if (band === 'secure') row.secure += 1;
      else row.unknown += 1;
    }
    return row;
  }).sort((a, b) => b.needsSupport.length - a.needsSupport.length || b.developing.length - a.developing.length
    || (a.lowest === b.lowest ? 0 : a.lowest - b.lowest) || a.index - b.index);
}
