// Participation totals for the master admin's Home and school list. One database function counts them,
// so no pupil's work is read here. When they cannot be read the page says so; it never shows zero instead.
export const schoolSorts = ["name", "participation", "activity"];

export async function readPlatformLearning(admin, actor, schools = null) {
  const { data, error } = await admin.rpc("service_platform_learning_v1", { p_actor: actor, p_schools: schools });
  if (!error && Array.isArray(data?.schools)) return data;
  console.error("service_platform_learning_v1", { code: error?.code, message: error?.message });
  return null;
}

const share = (school) => school?.pupils > 0 ? school.active / school.pupils : null;
const time = (school) => school?.lastActivityAt ? Date.parse(school.lastActivityAt) : 0;

// The order of the whole list, before it is cut into pages: what may need attention first.
// A school without pupils has nothing to compare, so it comes last. Equal schools keep the order by name.
export function sortSchools(schools, learning, sort) {
  const known = new Map(learning.schools.map((school) => [school.id, school]));
  const key = (row) => {
    const school = known.get(row.id), part = share(school);
    return part === null ? Infinity : sort === "participation" ? part : time(school);
  };
  return schools.map((row, index) => ({ row, index, key: key(row) }))
    .sort((a, b) => (a.key === b.key ? a.index - b.index : a.key < b.key ? -1 : 1)).map(({ row }) => row);
}

export const learningOf = (school) => school?.pupils === null || school?.pupils === undefined ? null
  : { pupils: school.pupils, active: school.active, lastActivityAt: school.lastActivityAt, quiet: school.quiet };
