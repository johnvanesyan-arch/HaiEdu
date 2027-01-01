import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {unitName} from './unit-names.mjs';

export const courseModes = Object.freeze(['diagnostic', 'practice', 'mastery_check', 'chapter_review']);

// Presentation of one exact unit's dashboard reply. Which work may be opened follows
// the server's reply; nothing here scores, starts or unlocks anything. The Course tab's
// next step and step list and the Assessments tab's cards all read this one result.
export function courseSteps(data, baselineKind = 'native') {
  const active = Boolean(data.activeSession), unlocked = Boolean(data.practiceAccess?.unlocked);
  const required = (data.skills || []).filter(skill => skill.requiredForReadiness !== false);
  const readyCount = required.filter(skill => skill.ready === true).length;
  const lifecycle = data.lifecycle?.state ?? '';
  const retryReady = /^mastery_retry_\d+_ready$/.test(lifecycle);
  const reviewRequired = /^review_required_attempt_\d+$/.test(lifecycle);
  const passed = lifecycle === 'mastery_passed', finished = passed || lifecycle === 'mastery_failed_final';
  const steps = Object.fromEntries(courseModes.map(mode => {
    const spec = data.modes?.[mode];
    const enabled = spec?.status === 'configured' || spec?.status === 'registered_legacy';
    const locked = mode !== 'diagnostic' && !unlocked;
    const done = mode === 'diagnostic' && Boolean(data.baseline);
    const attributed = mode === 'diagnostic' && ['recognized', 'unavailable'].includes(baselineKind);
    const blocked = mode === 'mastery_check' && !active && (reviewRequired || (!retryReady && !(required.length && readyCount === required.length)));
    // The server starts a review only after a failed attempt or once the check is finished.
    const waiting = mode === 'chapter_review' && !active && !reviewRequired && !finished;
    const available = !active && enabled && !locked && !done && !attributed && !waiting && !(mode === 'mastery_check' && (blocked || finished));
    // A step nobody has prepared yet is reported once in words, never as an empty card.
    const missing = !enabled && !done && !attributed && !(mode === 'mastery_check' && finished);
    return [mode, {mode, spec, enabled, locked, done, attributed, blocked, waiting, available, missing}];
  }));
  const next = active ? null
    : steps.diagnostic.available && !unlocked ? 'diagnostic'
    : reviewRequired && steps.chapter_review.available ? 'chapter_review'
    : steps.mastery_check.available ? 'mastery_check'
    : finished ? 'finished'
    : steps.practice.available ? 'practice'
    : steps.diagnostic.available ? 'diagnostic' : null;
  const readiness = required.length && required.every(skill => typeof skill.ready === 'boolean')
    ? {ready: readyCount, required: required.length} : null;
  // What the final check still waits for, nearest first. The server counts the missing answers;
  // a reply without the count keeps the unit's own order.
  const waiting = readiness && unlocked && !finished && !reviewRequired && !retryReady && steps.mastery_check.enabled;
  const needed = waiting ? required.filter(skill => !skill.ready)
    .sort((a, b) => (a.answersNeeded ?? Infinity) - (b.answersNeeded ?? Infinity) || 0) : [];
  return {steps, next, readiness, needed, reviewRequired, passed, finished};
}

export function questionSummary(spec) {
  return `${spec.questions}${uiText("learn.workspace.course-page.load.024",undefined,learnerWorkspaceTextHy)}${spec.hintsAllowed ? uiText("learn.workspace.course-page.load.025",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.load.026",undefined,learnerWorkspaceTextHy)}`;
}

// The fewest right answers without help the server still needs for one skill, or '' when it sent no count.
export const answersNeededText = skill => skill?.ready === false && skill.answersNeeded > 0
  ? `${uiText("learn.workspace.course-steps.answersNeeded.before",undefined,learnerWorkspaceTextHy)}${skill.answersNeeded}${uiText("learn.workspace.course-steps.answersNeeded.after",undefined,learnerWorkspaceTextHy)}` : '';

const readyCountText = readiness => readiness ? `${uiText("learn.workspace.course-steps.nextStepText.009",undefined,learnerWorkspaceTextHy)}${readiness.ready}${uiText("learn.workspace.course-steps.nextStepText.026",undefined,learnerWorkspaceTextHy)}${readiness.required}${uiText("learn.workspace.course-steps.nextStepText.027",undefined,learnerWorkspaceTextHy)}` : '';

// nextUnit: the course's next unit this learner may open, offered once the final check is passed.
export function nextStepText(view, data, {nextUnit = null} = {}) {
  const {next, readiness, passed, steps} = view;
  const [nearest] = view.needed ?? [], needed = answersNeededText(nearest);
  // Practising any skill would not open the check, so the step names the one that is nearest to ready.
  if (next === 'practice' && needed && nearest.nameHy) return {skillId: nearest.id,
    title: `${uiText("learn.workspace.course-steps.nextStepText.028",undefined,learnerWorkspaceTextHy)}${nearest.nameHy}${uiText("learn.workspace.course-steps.nextStepText.029",undefined,learnerWorkspaceTextHy)}`,
    description: needed + readyCountText(readiness), action: uiText("learn.workspace.course-steps.nextStepText.010",undefined,learnerWorkspaceTextHy)};
  const more = steps.practice.available || steps.chapter_review.available;
  if (next === 'finished' && passed && nextUnit) return {
    title: uiText("learn.workspace.course-steps.nextStepText.001",undefined,learnerWorkspaceTextHy),
    description: more ? uiText("learn.workspace.course-steps.nextStepText.030",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.nextStepText.031",undefined,learnerWorkspaceTextHy),
    action: uiText("learn.workspace.course-page.load.033",undefined,learnerWorkspaceTextHy) + unitName(nextUnit)};
  if (next === 'finished') return {
    title: passed ? uiText("learn.workspace.course-steps.nextStepText.001",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.nextStepText.002",undefined,learnerWorkspaceTextHy),
    description: more ? uiText("learn.workspace.course-steps.nextStepText.003",undefined,learnerWorkspaceTextHy) : '', action: ''};
  const practised = (data.history || []).some(session => session.mode === 'practice');
  const copy = {
    diagnostic: [uiText("learn.workspace.course-steps.nextStepText.004",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.005",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.006",undefined,learnerWorkspaceTextHy)],
    practice: [practised ? uiText("learn.workspace.course-steps.nextStepText.007",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.nextStepText.008",undefined,learnerWorkspaceTextHy),
      readyCountText(readiness), uiText("learn.workspace.course-steps.nextStepText.010",undefined,learnerWorkspaceTextHy)],
    mastery_check: [uiText("learn.workspace.course-steps.nextStepText.011",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.012",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.013",undefined,learnerWorkspaceTextHy)],
    chapter_review: [uiText("learn.workspace.course-steps.nextStepText.014",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.015",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.016",undefined,learnerWorkspaceTextHy)],
  }[next];
  return {title: copy[0], description: questionSummary(steps[next].spec) + copy[1], action: copy[2]};
}

export function stepStatus(step, view, data) {
  const attempts = data.lifecycle && Number.isInteger(data.maximumAttempts) && Number.isInteger(data.lifecycle.attemptsUsed)
    ? `${uiText("learn.workspace.course-steps.stepStatus.017",undefined,learnerWorkspaceTextHy)}${data.lifecycle.attemptsUsed}/${data.maximumAttempts}` : '';
  const withAttempts = text => step.mode === 'mastery_check' && attempts ? `${text} · ${attempts}` : text;
  if (step.done) return `${uiText("learn.workspace.course-steps.stepStatus.018",undefined,learnerWorkspaceTextHy)} · ${data.baseline.correct}/${data.baseline.answered}`;
  if (step.mode === 'mastery_check' && view.finished) return withAttempts(view.passed ? uiText("learn.workspace.course-steps.stepStatus.019",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.stepStatus.020",undefined,learnerWorkspaceTextHy));
  if (step.locked) return uiText("learn.workspace.course-steps.stepStatus.021",undefined,learnerWorkspaceTextHy);
  if (step.blocked) return withAttempts(view.reviewRequired ? uiText("learn.workspace.course-steps.stepStatus.022",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.stepStatus.023",undefined,learnerWorkspaceTextHy));
  if (step.waiting) return uiText("learn.workspace.course-steps.stepStatus.032",undefined,learnerWorkspaceTextHy);
  return questionSummary(step.spec);
}

// The final check is what a learner waits for, so its absence is said in full and also
// covers a missing review; any other missing step is named on its own.
export function missingStepNotes(view, labels) {
  const missing = courseModes.filter(mode => view.steps[mode].missing);
  const named = mode => labels[mode] + uiText("learn.workspace.course-steps.missingStepNotes.025",undefined,learnerWorkspaceTextHy);
  if (missing.includes('mastery_check')) return [uiText("learn.workspace.course-steps.missingStepNotes.024",undefined,learnerWorkspaceTextHy),
    ...missing.filter(mode => !['mastery_check', 'chapter_review'].includes(mode)).map(named)];
  return missing.map(named);
}
