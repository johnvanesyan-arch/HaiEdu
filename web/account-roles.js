// Navigation only. Server-side authorization remains the source of truth.
const destinations = Object.freeze({
  student: "./index.html",
  teacher: "./teacher.html",
  school_admin: "./school-admin",
  content_admin: "./content.html",
  admin: "./admin.html",
});

export function roleDestination(role) {
  return Object.hasOwn(destinations, role) ? destinations[role] : null;
}

// Only the class join is carried across account views. Drop unrelated link data.
export function studentJoinRequest(search = "") {
  const params = new URLSearchParams(search);
  if (params.get("next") !== "join") return null;
  const code = params.get("code")?.trim().toUpperCase() ?? "";
  return /^[A-Z0-9]{8}$/.test(code) ? { next: "join", code } : { next: "join" };
}

export function studentDestination(search = "") {
  const join = studentJoinRequest(search);
  if (!join) return destinations.student;
  return join.code ? `./join.html?code=${join.code}` : "./join.html";
}
