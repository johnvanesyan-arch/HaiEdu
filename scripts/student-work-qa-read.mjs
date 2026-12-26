// Production acceptance request guard for My work (PR419): the student page reads one
// combined, read-only list from get-student-work. Only that exact read shape passes;
// anything else stays an unexpected browser mutation.
export function studentWorkReadAllowed(actor, fn, body) {
  return fn === 'get-student-work' && String(actor).endsWith('student') && studentWorkReadBody(body);
}

// The exact read-only body (also sent by Home's teacher-feedback card).
export function studentWorkReadBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const payload = body.payload;
  if (Object.keys(body).length !== 2 || !['inbox','activity'].includes(body.action)) return false;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const keys = Object.keys(payload);
  if(body.action==='activity')return keys.length===0;
  // The page also asks for practice a teacher sent; earlier page builds do not.
  if (keys.some(key => !['state', 'practice'].includes(key)) || 'practice' in payload && payload.practice !== true) return false;
  return !('state' in payload) || ['current', 'history'].includes(payload.state);
}
