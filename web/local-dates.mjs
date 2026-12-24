// Fixed numeric dates (24.12.2026), independent of the browser's locale data: without Armenian
// data, 'hy-AM' silently becomes the American month/day order. The time zone is the browser's
// own unless one is named. Comparing evidence timestamps remains the caller's responsibility.
function parts(value, timeZone) {
  if (!(value instanceof Date) && typeof value !== 'string' && typeof value !== 'number') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone,
  }).formatToParts(date).map(part => [part.type, part.value]));
}
export function numericDate(value, {timeZone} = {}) {
  const p = parts(value, timeZone);
  return p ? `${p.day}.${p.month}.${p.year.padStart(4, '0')}` : null;
}
export function numericDateTime(value, {timeZone} = {}) {
  const p = parts(value, timeZone);
  return p ? `${p.day}.${p.month}.${p.year.padStart(4, '0')} ${p.hour}:${p.minute}` : null;
}
