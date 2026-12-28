const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id = (value) => typeof value === "string" && uuid.test(value);
const none = (value) => value === undefined || value === null;
const text = (value, longest) => typeof value === "string" && value.length <= longest;
const whole = (value) => Number.isSafeInteger(value) && value > 0 && value <= 100000;

// Each action: is the request well formed, and the only fields that reach the database.
const reads = {
  overview: [() => true, () => ({})],
  schools: [(b) => (none(b.regionId) || id(b.regionId)) && (none(b.page) || whole(b.page)) && (none(b.search) || text(b.search, 120)),
    (b) => ({ regionId: b.regionId ?? null, page: b.page ?? 1, search: b.search ?? "" })],
  region: [(b) => id(b.regionId), (b) => ({ regionId: b.regionId })],
  preview: [() => true, () => ({})],
};
const changes = {
  create: [(b) => text(b.name, 200), (b) => ({ name: b.name })],
  rename: [(b) => id(b.regionId) && text(b.name, 200), (b) => ({ regionId: b.regionId, name: b.name })],
  remove: [(b) => id(b.regionId), (b) => ({ regionId: b.regionId })],
  set_school: [(b) => id(b.schoolId) && (b.regionId === null || id(b.regionId)), (b) => ({ schoolId: b.schoolId, regionId: b.regionId })],
  grant: [(b) => id(b.membershipId) && whole(b.days) && typeof b.country === "boolean",
    (b) => ({ membershipId: b.membershipId, days: b.days, country: b.country })],
  revoke: [(b) => id(b.viewerId), (b) => ({ viewerId: b.viewerId })],
  publish: [(b) => whole(b.year), (b) => ({ year: b.year })],
};
// Refusals the page explains. Anything else stays a plain failure.
const refusals = {
  admin_required: 403, region_unavailable: 404, region_name_invalid: 400, region_name_taken: 409, region_limit: 409, region_in_use: 409,
  region_school_unavailable: 404, region_viewer_unavailable: 409, region_viewer_exists: 409,
  region_report_changed: 409, region_report_exists: 409, region_report_empty: 409, school_year_unavailable: 403,
};

function reply({ data, error }, name) {
  if (!error && data) return { status: 200, body: data };
  if (error && Object.hasOwn(refusals, error.message)) return { status: refusals[error.message], body: { error: error.message } };
  // A region that is no longer there reads as an empty answer.
  if (!error) return { status: 404, body: { error: "region_unavailable" } };
  console.error(name, { code: error.code, message: error.message });
  return { status: 500, body: { error: "region_request_failed" } };
}
async function run(admin, actor, actions, body) {
  const action = Object.hasOwn(actions, String(body?.operation)) ? actions[body.operation] : null;
  if (!action || !action[0](body)) return { status: 400, body: { error: "invalid_region_request" } };
  const name = "service_regions_v1";
  return reply(await admin.rpc(name, { p_actor: actor, p_action: body.operation, p_input: action[1](body) }), name);
}
export const readRegions = (admin, actor, body) => run(admin, actor, reads, body);
export const changeRegions = (admin, actor, body) => run(admin, actor, changes, body);
export async function readRegionReport(admin, actor, school) {
  const name = "service_region_report_v1";
  return reply(await admin.rpc(name, { p_actor: actor, p_school: school }), name);
}
