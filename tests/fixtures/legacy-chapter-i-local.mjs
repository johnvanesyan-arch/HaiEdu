// The real Unit 1 Edge handlers for the owned local stack. Python starts this file, runs every database call it
// asks for as the service role, and answers over the same pipe. It never opens a connection itself.
// Doubles: sign-in, course access, rate limits, the governed route, the choice of release and question set, and
// the separate grading function, which Python replaces with the same database calls.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import ts from 'typescript';
import * as rules from '../../supabase/functions/_shared/legacy-mastery-rules.mjs';
import * as readiness from '../../supabase/functions/_shared/skill-readiness.mjs';
import { endpoint } from './phase3-endpoint-harness.mjs';

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const send = value => process.stdout.write(JSON.stringify(value) + '\n');
const receive = async () => { const next = await lines.next(); return next.done ? null : JSON.parse(next.value); };
let turn = Promise.resolve();
// One request at a time on the pipe; handlers may ask for several at once.
const ask = request => (turn = turn.then(async () => { send(request); return receive(); }));
const db = { async query(query, params = []) {
  const answer = await ask({ query, params });
  if (answer.error) throw Error(answer.error);
  return { rows: answer.rows };
} };
const integrity = await import('data:text/javascript;base64,' + Buffer.from(ts.transpile(
  readFileSync('supabase/functions/_shared/assessment-integrity.ts', 'utf8'),
  { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 })).toString('base64'));
const course = await receive();
const made = new Map();
async function handler(name, authSession) {
  const key = name + authSession;
  if (!made.has(key)) made.set(key, await endpoint(db, name, {
    ...rules, ...readiness, ...integrity, fixtureAuthSessionId: authSession,
    enforceRateBudget: async () => null, routeGovernedLearning: async () => null, routeStudentDashboard: async () => null,
    hasPhysics7Access: async () => true, resolveActiveCurriculumRelease: async () => course.release,
    resolveRuntimeLearningModel: async () => ({ id: course.model, provenanceStatus: 'exact' }),
    issueRecommendationEvent: async () => null, getPracticeDiagnosticBlock: async () => null, confirmRecommendationActionStarted: async () => null,
    resolveCurriculumBlueprint: async (_admin, _unit, mode) => ({ releaseId: course.release, blueprintId: course.blueprints[mode], itemIds: course.items[mode] }),
    getBlueprintItemIds: async () => course.items.practice,
    chooseInitialDiagnosticForm: () => { throw Error('not used'); },
    fetch: async (_url, init) => {
      const answer = await ask({ grade: JSON.parse(init.body) });
      return new Response(JSON.stringify(answer), { status: answer.error ? 409 : 200, headers: { 'Content-Type': 'application/json' } });
    },
  }));
  return made.get(key);
}
send({ ready: true });
for (let request; (request = await receive());) {
  const h = await handler(request.name, request.session);
  const logged = h.logs.length;
  const result = await h.call(request.body, { actor: request.actor });
  send({ result, logs: h.logs.slice(logged).map(entry => entry.map(String).join(' ')) });
}
