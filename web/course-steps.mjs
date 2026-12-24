import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';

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
    const available = !active && enabled && !locked && !done && !attributed && !(mode === 'mastery_check' && (blocked || finished));
    // A step nobody has prepared yet is reported once in words, never as an empty card.
    const missing = !enabled && !done && !attributed && !(mode === 'mastery_check' && finished);
    return [mode, {mode, spec, enabled, locked, done, attributed, blocked, available, missing}];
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
  return {steps, next, readiness, reviewRequired, passed, finished};
}

export function questionSummary(spec) {
  return `${spec.questions}${uiText("learn.workspace.course-page.load.024",undefined,learnerWorkspaceTextHy)}${spec.hintsAllowed ? uiText("learn.workspace.course-page.load.025",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-page.load.026",undefined,learnerWorkspaceTextHy)}`;
}

export function nextStepText(view, data) {
  const {next, readiness, passed, steps} = view;
  if (next === 'finished') return {
    title: passed ? uiText("learn.workspace.course-steps.nextStepText.001",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.nextStepText.002",undefined,learnerWorkspaceTextHy),
    description: steps.practice.available || steps.chapter_review.available ? uiText("learn.workspace.course-steps.nextStepText.003",undefined,learnerWorkspaceTextHy) : '', action: ''};
  const practised = (data.history || []).some(session => session.mode === 'practice');
  const copy = {
    diagnostic: [uiText("learn.workspace.course-steps.nextStepText.004",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.005",undefined,learnerWorkspaceTextHy), uiText("learn.workspace.course-steps.nextStepText.006",undefined,learnerWorkspaceTextHy)],
    practice: [practised ? uiText("learn.workspace.course-steps.nextStepText.007",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.course-steps.nextStepText.008",undefined,learnerWorkspaceTextHy),
      readiness ? `${uiText("learn.workspace.course-steps.nextStepText.009",undefined,learnerWorkspaceTextHy)}${readiness.ready}${uiText("learn.workspace.course-steps.nextStepText.026",undefined,learnerWorkspaceTextHy)}${readiness.required}${uiText("learn.workspace.course-steps.nextStepText.027",undefined,learnerWorkspaceTextHy)}` : '', uiText("learn.workspace.course-steps.nextStepText.010",undefined,learnerWorkspaceTextHy)],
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
