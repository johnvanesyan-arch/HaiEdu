import {invokeRateAware} from './rate-budget-feedback.mjs';

// Inbox and activity both take the global curriculum gate. Keep only a
// completion signal per client, never a prior response or access decision.
const pending = new WeakMap();

export function readStudentWork(client, body, isCurrent) {
  const previous = pending.get(client);
  const request = (async () => {
    if (previous) await previous;
    // The account or view may have changed while another read was in flight.
    if (!isCurrent()) throw new Error('stale_student_work');
    return invokeRateAware(client, 'get-student-work', {body});
  })();
  const release = () => {
    if (pending.get(client) === done) pending.delete(client);
  };
  const done = request.then(release, release);
  pending.set(client, done);
  return request;
}
