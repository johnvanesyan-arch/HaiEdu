import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
// Presentation only. The server owns baseline eligibility and authorization.
// A recognition belongs to its exact dashboard context; it is never inferred
// from an unlocked practice flag, a score, or a different release ID alone.
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  && value !== '00000000-0000-0000-0000-000000000000';
const contextKeys = ['enrollmentId', 'curriculumReleaseId', 'unitId'];
export const recognizedBaselineCopy = Object.freeze({
  title: uiText("learn.workspace.baseline-recognition-presentation._top_.133",undefined,learnerWorkspaceTextHy),
  detail: uiText("learn.workspace.baseline-recognition-presentation._top_.134",undefined,learnerWorkspaceTextHy),
  path: uiText("learn.workspace.baseline-recognition-presentation._top_.135",undefined,learnerWorkspaceTextHy),
  explanation: uiText("learn.workspace.baseline-recognition-presentation._top_.136",undefined,learnerWorkspaceTextHy),
});
export const unavailableBaselineCopy = uiText("learn.workspace.baseline-recognition-presentation._top_.137",undefined,learnerWorkspaceTextHy);

export function baselinePresentation(context, data) {
  const baseline = data?.baseline, recognition = data?.baselineRecognition;
  if (recognition === undefined || recognition === null) {
    // Registered legacy adapters already support older-release baselines without
    // an explicit recognition record. Preserve them without inventing a mapping.
    return { kind: baseline && uuid(context?.curriculumReleaseId)
      && uuid(baseline.curriculumReleaseId) && baseline.curriculumReleaseId !== context.curriculumReleaseId
      ? 'previous' : 'native' };
  }
  const invalid = { kind: 'unavailable' };
  if (!baseline || !recognition || typeof recognition !== 'object' || Array.isArray(recognition)
    || data?.practiceAccess?.unlocked !== true
    || !contextKeys.every(key => uuid(context?.[key]) && data?.context?.[key] === context[key])
    || !['mappingId', 'compatibilityVersionId', 'sourceSessionId', 'sourceReleaseId',
      'targetReleaseId', 'sourceEnrollmentId', 'targetEnrollmentId'].every(key => uuid(recognition[key]))
    || recognition.sourceSessionId !== baseline.id
    || recognition.sourceReleaseId !== baseline.curriculumReleaseId
    || recognition.sourceReleaseId === recognition.targetReleaseId
    || recognition.targetReleaseId !== context.curriculumReleaseId
    || recognition.sourceEnrollmentId !== context.enrollmentId
    || recognition.targetEnrollmentId !== context.enrollmentId
    || (recognition.unitId !== undefined && recognition.unitId !== context.unitId)
    || recognition.scope !== 'baseline_prerequisite_only' || recognition.carriesMastery !== false) return invalid;
  return { kind: 'recognized' };
}
