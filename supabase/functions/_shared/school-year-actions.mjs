import { curriculumBusy, retryWhileBusy } from "./curriculum-busy-retry.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const day = /^\d{4}-\d{2}-\d{2}$/;
const id = (value) => typeof value === "string" && uuid.test(value);
const text = (value, longest) => typeof value === "string" && value.trim().length > 0 && value.length <= longest;
const whole = (value) => Number.isSafeInteger(value) && value >= 0;
const change = (value) => Boolean(value) && id(value.membershipId) && whole(value.version) &&
  (value.outcome === null || value.outcome === "leaving" || (value.outcome === "grade" && id(value.gradeId))) &&
  (value.classLabel === undefined || (typeof value.classLabel === "string" && value.classLabel.length <= 40)) &&
  (value.startAgain === undefined || typeof value.startAgain === "boolean");

// Each action: is the request well formed, which database function, its arguments, and the name of the answer.
const schoolActions = {
  prepare: [(b) => (b.yearId === undefined || id(b.yearId)) && text(b.label, 64) && day.test(b.startsOn ?? "") && day.test(b.endsOn ?? ""),
    "service_prepare_school_year_v1", (b) => ({ p_year: b.yearId ?? null, p_label: b.label, p_starts: b.startsOn, p_ends: b.endsOn }), "yearId"],
  start: [(b) => id(b.yearId) && whole(b.undecided),
    "service_start_school_year_v1", (b) => ({ p_year: b.yearId, p_undecided: b.undecided }), "year"],
  pupils: [(b) => id(b.yearId), "service_school_pupils_v1", (b) => ({ p_year: b.yearId }), "list"],
  place: [(b) => id(b.yearId) && Array.isArray(b.changes) && b.changes.length > 0 && b.changes.length <= 200 && b.changes.every(change),
    "service_place_school_pupils_v1", (b) => ({ p_year: b.yearId, p_changes: b.changes.map((c) => ({
      membershipId: c.membershipId, version: c.version, outcome: c.outcome, gradeId: c.gradeId ?? null, classLabel: c.classLabel ?? "",
      ...(c.startAgain === undefined ? {} : { startAgain: c.startAgain }) })) }), "saved"],
  transfers: [() => true, "service_school_transfers_v1", () => ({}), "transfers"],
  offer_transfer: [(b) => id(b.membershipId) && text(b.schoolCode, 64),
    "service_offer_school_transfer_v1", (b) => ({ p_membership: b.membershipId, p_school_code: b.schoolCode }), "transfer"],
  close_transfer: [(b) => id(b.transferId), "service_close_school_transfer_v1", (b) => ({ p_transfer: b.transferId }), "closed"],
  accept_transfer: [(b) => id(b.transferId) && text(b.reference, 32),
    "service_accept_school_transfer_v1", (b) => ({ p_transfer: b.transferId, p_reference: b.reference }), "transfer"],
};
const classActions = {
  pupil_choices: [(b) => id(b.classId) && id(b.assignmentId),
    "service_class_pupil_choices_v1", (b) => ({ p_class: b.classId, p_assignment: b.assignmentId }), "pupils"],
  add_pupils: [(b) => id(b.classId) && id(b.assignmentId) && Array.isArray(b.membershipIds) &&
    b.membershipIds.length > 0 && b.membershipIds.length <= 60 && b.membershipIds.every(id),
    "service_add_class_pupils_v1", (b) => ({ p_class: b.classId, p_assignment: b.assignmentId, p_memberships: b.membershipIds }), "added"],
};
// Refusals the pages explain. Anything else stays a plain failure.
const refusals = {
  school_year_unavailable: 403, school_year_overlap: 409, school_year_already_prepared: 409, school_year_label_taken: 409,
  school_year_still_open: 409, school_place_invalid: 400, school_place_changed: 409, school_place_work_started: 409, class_pupils_invalid: 400,
  teacher_class_unavailable: 403, school_transfer_unavailable: 409, school_transfer_school_unknown: 404,
  school_transfer_already_offered: 409, school_transfer_second_admin_required: 409,
};

async function run(admin, actions, body, scope, pause) {
  const action = Object.hasOwn(actions, String(body?.action)) ? actions[body.action] : null;
  if (!action) return null;
  const [valid, name, args, answer] = action;
  if (!valid(body)) return { status: 400, body: { error: "invalid_school_request" } };
  const { data, error } = await retryWhileBusy(() => admin.rpc(name, { ...scope, ...args(body) }), pause);
  if (!error) return { status: 200, body: { [answer]: data } };
  if (Object.hasOwn(refusals, error.message)) return { status: refusals[error.message], body: { error: error.message } };
  if (curriculumBusy(error)) return { status: 503, body: { error: "school_change_busy" } };
  console.error(name, { code: error.code, message: error.message });
  return { status: 500, body: { error: "school_request_failed" } };
}
export const runSchoolYearAction = (admin, actor, school, body, pause) =>
  run(admin, schoolActions, body, { p_actor: actor, p_school: school }, pause);
export const runClassPupilAction = (admin, actor, body, pause) =>
  run(admin, classActions, body, { p_actor: actor }, pause);
