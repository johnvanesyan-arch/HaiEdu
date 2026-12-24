import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import { contextHref } from './learning-navigation.mjs';
import { registeredExtensionHref } from './learning-extensions.mjs';
import { baselinePresentation, recognizedBaselineCopy, unavailableBaselineCopy } from './baseline-recognition-presentation.mjs';

export const learningModeLabels = Object.freeze({
  diagnostic: uiText("learn.workspace.student-home-model._top_.089",undefined,learnerWorkspaceTextHy), practice: uiText("learn.workspace.student-home-model._top_.090",undefined,learnerWorkspaceTextHy),
  mastery_check: uiText("learn.workspace.student-home-model._top_.091",undefined,learnerWorkspaceTextHy), chapter_review: uiText("learn.workspace.student-home-model._top_.092",undefined,learnerWorkspaceTextHy),
});

// A read-only presentation of the exact selected unit. No cross-course ranking,
// score calculation, session creation or client-side eligibility decision.
export function homeLearningSummary(context, data) {
  const active = data.activeSession;
  const knownActive = active && Object.hasOwn(learningModeLabels, active.mode);
  const required = (data.skills || []).filter(skill => skill.requiredForReadiness !== false);
  const readiness = required.length && required.every(skill => typeof skill.ready === 'boolean')
    ? { ready: required.filter(skill => skill.ready).length, required: required.length } : null;
  if (knownActive) {
    const spec = active.policyBindingId ? null : data.modes?.[active.mode];
    let href = registeredExtensionHref(spec?.extensionKey, active.mode, context);
    if (href && active.targetSkillId) href += '&skill=' + encodeURIComponent(active.targetSkillId);
    return {
      title: uiText("learn.workspace.student-home-model.homeLearningSummary.093",undefined,learnerWorkspaceTextHy),
      description: learningModeLabels[active.mode],
      count: Number.isInteger(active.answered) && Number.isInteger(active.planned)
        ? `${uiText("learn.workspace.student-home-model.homeLearningSummary.094",undefined,learnerWorkspaceTextHy)}${active.answered} / ${active.planned}${uiText("learn.workspace.student-home-model.homeLearningSummary.095",undefined,learnerWorkspaceTextHy)}` : '',
      action: uiText("learn.workspace.student-home-model.homeLearningSummary.096",undefined,learnerWorkspaceTextHy),
      href: href || contextHref(context, 'assessment', { action: active.mode, skill: active.targetSkillId }),
      readiness,
    };
  }
  // Unknown active modes must remain within the existing course workspace.
  // Without a session, name the concrete next step from the same rules as the unit path.
  // Home stays read-only (16.5B.1): every step is an entry link to the course page,
  // whose first card is the same next step, never a link that starts an attempt.
  const diagnosticRequired = !active && data.practiceAccess?.unlocked === false;
  const [diagnostic, practice, mastery] = active ? [] : homeLearningPath(data, context);
  const entry = { count: '', href: contextHref(context, 'course'), readiness };
  if (diagnosticRequired && diagnostic?.state === 'next') return { ...entry,
    title: uiText("learn.workspace.student-home-model.homeLearningSummary.097",undefined,learnerWorkspaceTextHy),
    description: Number.isInteger(data.modes?.diagnostic?.questions)
      ? `${data.modes.diagnostic.questions}${uiText("learn.workspace.student-home-model.homeLearningSummary.098",undefined,learnerWorkspaceTextHy)}`
      : uiText("learn.workspace.student-home-model.homeLearningSummary.099",undefined,learnerWorkspaceTextHy),
    action: uiText("learn.workspace.student-home-model.homeLearningSummary.100",undefined,learnerWorkspaceTextHy) };
  if (diagnosticRequired) return { ...entry,
    title: uiText("learn.workspace.student-home-model.homeLearningSummary.101",undefined,learnerWorkspaceTextHy),
    description: uiText("learn.workspace.student-home-model.homeLearningSummary.102",undefined,learnerWorkspaceTextHy),
    action: uiText("learn.workspace.student-home-model.homeLearningSummary.103",undefined,learnerWorkspaceTextHy) };
  if (/^review_required_attempt_\d+$/.test(data.lifecycle?.state ?? '') && mastery?.state === 'locked') return { ...entry,
    title: learningModeLabels.chapter_review,
    description: mastery.detail,
    action: enabledMode(data.modes?.chapter_review) ? uiText("learn.workspace.student-home-model.homeLearningSummary.104",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.student-home-model.homeLearningSummary.103",undefined,learnerWorkspaceTextHy) };
  if (mastery?.state === 'next') return { ...entry,
    title: uiText("learn.workspace.student-home-model.homeLearningSummary.105",undefined,learnerWorkspaceTextHy),
    description: uiText("learn.workspace.student-home-model.homeLearningSummary.106",undefined,learnerWorkspaceTextHy),
    action: uiText("learn.workspace.student-home-model.homeLearningSummary.107",undefined,learnerWorkspaceTextHy) };
  if (practice?.state === 'current') return { ...entry,
    title: uiText("learn.workspace.student-home-model.homeLearningSummary.108",undefined,learnerWorkspaceTextHy),
    description: uiText("learn.workspace.student-home-model.homeLearningSummary.109",undefined,learnerWorkspaceTextHy),
    action: uiText("learn.workspace.student-home-model.homeLearningSummary.110",undefined,learnerWorkspaceTextHy) };
  return {
    title: uiText("learn.workspace.student-home-model.homeLearningSummary.111",undefined,learnerWorkspaceTextHy),
    description: uiText("learn.workspace.student-home-model.homeLearningSummary.112",undefined,learnerWorkspaceTextHy),
    count: '', action: uiText("learn.workspace.student-home-model.homeLearningSummary.113",undefined,learnerWorkspaceTextHy), href: contextHref(context, 'course'), readiness,
  };
}

const enabledMode = spec => spec?.status === 'configured' || spec?.status === 'registered_legacy';

// «Your path in this unit»: the diagnostic → practice → mastery-check sequence of the
// exact selected unit, read from the same dashboard reply and the same rules the course
// page uses for its mode cards. Presentation only: it starts nothing, decides no
// eligibility of its own and shows no assessment score.
export function homeLearningPath(data, context) {
  const active = data.activeSession, modes = data.modes || {};
  const required = (data.skills || []).filter(skill => skill.requiredForReadiness !== false);
  const known = required.length > 0 && required.every(skill => typeof skill.ready === 'boolean');
  const ready = required.filter(skill => skill.ready === true).length;
  const lifecycle = data.lifecycle?.state ?? '';
  const progress = mode => active?.mode === mode && Number.isInteger(active.answered) && Number.isInteger(active.planned)
    ? `${uiText("learn.workspace.student-home-model.homeLearningPath.progress.114",undefined,learnerWorkspaceTextHy)}${active.answered} / ${active.planned}` : uiText("learn.workspace.student-home-model.homeLearningPath.progress.115",undefined,learnerWorkspaceTextHy);
  const step = (mode, state, detail) => ({ mode, label: learningModeLabels[mode], state, detail });
  const unavailable = mode => step(mode, 'unavailable', uiText("learn.workspace.student-home-model.homeLearningPath.unavailable.116",undefined,learnerWorkspaceTextHy));

  const baseline = baselinePresentation(context, data);
  const diagnostic = baseline.kind === 'unavailable' ? step('diagnostic', 'unavailable', unavailableBaselineCopy)
    : baseline.kind === 'recognized' ? { ...step('diagnostic', 'done', recognizedBaselineCopy.path), label: uiText("learn.workspace.student-home-model.homeLearningPath.117",undefined,learnerWorkspaceTextHy) }
    : !enabledMode(modes.diagnostic) && !data.baseline ? unavailable('diagnostic')
    : data.baseline ? step('diagnostic', 'done', uiText("learn.workspace.student-home-model.homeLearningPath.118",undefined,learnerWorkspaceTextHy))
    : active?.mode === 'diagnostic' ? step('diagnostic', 'current', progress('diagnostic'))
    : step('diagnostic', 'next', uiText("learn.workspace.student-home-model.homeLearningPath.119",undefined,learnerWorkspaceTextHy));

  const readiness = known ? `${uiText("learn.workspace.student-home-model.homeLearningPath.120",undefined,learnerWorkspaceTextHy)}${ready} / ${required.length}${uiText("learn.workspace.student-home-model.homeLearningPath.121",undefined,learnerWorkspaceTextHy)}` : '';
  const practice = !enabledMode(modes.practice) ? unavailable('practice')
    : data.practiceAccess?.unlocked !== true ? step('practice', 'locked', uiText("learn.workspace.student-home-model.homeLearningPath.122",undefined,learnerWorkspaceTextHy))
    : active?.mode === 'practice' ? step('practice', 'current', [progress('practice'), readiness].filter(Boolean).join(' · '))
    : step('practice', 'current', readiness ? `${uiText("learn.workspace.student-home-model.homeLearningPath.123",undefined,learnerWorkspaceTextHy)}${readiness}` : uiText("learn.workspace.student-home-model.homeLearningPath.124",undefined,learnerWorkspaceTextHy));

  const masteryReady = known && ready === required.length;
  const retryReady = /^mastery_retry_\d+_ready$/.test(lifecycle);
  const mastery = lifecycle === 'mastery_passed' ? step('mastery_check', 'done', uiText("learn.workspace.student-home-model.homeLearningPath.125",undefined,learnerWorkspaceTextHy))
    : lifecycle === 'mastery_failed_final' ? step('mastery_check', 'done', uiText("learn.workspace.student-home-model.homeLearningPath.126",undefined,learnerWorkspaceTextHy))
    : !enabledMode(modes.mastery_check) ? unavailable('mastery_check')
    : active?.mode === 'mastery_check' ? step('mastery_check', 'current', progress('mastery_check'))
    : /^review_required_attempt_\d+$/.test(lifecycle) ? step('mastery_check', 'locked', uiText("learn.workspace.student-home-model.homeLearningPath.127",undefined,learnerWorkspaceTextHy))
    : data.practiceAccess?.unlocked === true && (masteryReady || retryReady)
      ? step('mastery_check', 'next', active ? uiText("learn.workspace.student-home-model.homeLearningPath.128",undefined,learnerWorkspaceTextHy) : uiText("learn.workspace.student-home-model.homeLearningPath.129",undefined,learnerWorkspaceTextHy))
    : step('mastery_check', 'locked', known
      ? `${uiText("learn.workspace.student-home-model.homeLearningPath.130",undefined,learnerWorkspaceTextHy)}${required.length}${uiText("learn.workspace.student-home-model.homeLearningPath.131",undefined,learnerWorkspaceTextHy)}`
      : uiText("learn.workspace.student-home-model.homeLearningPath.132",undefined,learnerWorkspaceTextHy));

  return [diagnostic, practice, mastery];
}
