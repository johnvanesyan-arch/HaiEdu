// Local diagnostic, run with node tests/platform-assignment-volume.mjs.
// Report what each role can open at the boundaries. Do not assert a defect as a required result.
import assert from 'node:assert/strict';
import { id } from './fixtures/year-lifecycle-db.mjs';
import { seedAnswerBoundary } from './fixtures/analytics24-volume.mjs';
import { analyticsSchool } from './fixtures/analytics24.mjs';
import { seedInterventions, interventionSchool, intervene, interventionScope } from './fixtures/interventions.mjs';
import { practice } from './fixtures/ai25.mjs';
import { serviceRpc } from './fixtures/year-browser-backend.mjs';
import { yearCommand } from '../supabase/functions/academic-year-workspace/year-commands.mjs';

const observations = { student: [], teacher: [], answerLimit: [] };
function request(db, role, command) {
  const actor = role === 'student' ? 2501 : 13;
  const identity = { actorId: id(actor), sessionId: id(actor + 100), role, analytics: true, interventions: true };
  return yearCommand(identity, { action: 'intervention', schoolId: id(1), command }, serviceRpc(db));
}

async function studentInbox() {
  const school = await interventionSchool();
  const { db } = school;
  try {
    const { planId } = await practice(db, { submitted: true });
    // Keep the original result. Only the new assignment IDs are unsubmitted.
    await db.query(`insert into private.intervention_plans_245
      select (jsonb_populate_record(p, jsonb_build_object('id', gen_random_uuid(), 'title', 'Աշխատանք ' || n))).*
      from private.intervention_plans_245 p cross join generate_series(1,498) n where p.id=$1`, [planId]);
    for (const assigned of [499, 500, 501]) {
      const latest = assigned === 499 ? null : await practice(db);
      const inbox = await request(db, 'student', { op: 'inbox' });
      const opened = latest && await request(db, 'student', { op: 'open', planId: latest.planId });
      observations.student.push({ assigned, inbox: inbox.status, error: inbox.error,
        listed: inbox.data?.plans.length, completed: inbox.data?.plans.filter(p => p.result).length,
        openNewest: opened?.status });
    }
    assert.equal(observations.student[0].inbox, 200);
  } finally {
    await school.close();
  }
}

async function teacherBoard() {
  const school = await analyticsSchool();
  const { db } = school;
  try {
    // Same session-copy technique as analytics24-scope.test.mjs. The seed has 40 eligible sessions.
    await db.query(`insert into public.learning_sessions
      select (jsonb_populate_record(l, jsonb_build_object('id', gen_random_uuid()))).*
      from public.learning_sessions l cross join generate_series(1,9959) n where l.id=$1`, [id(5002)]);
    await seedInterventions(db);
    const command = { op: 'board', ...interventionScope };
    for (const completed of [9999, 10000, 10001]) {
      if (completed !== 9999) await practice(db, { submitted: true });
      const direct = await intervene(db, 13, command);
      const board = await request(db, 'teacher', command);
      observations.teacher.push({ completed, storedPlans: direct.plans.length, roster: direct.roster.length,
        items: direct.bank.length, board: board.status, error: board.error, manualOnly: board.data?.manualOnly });
    }
    assert.equal(observations.teacher[0].board, 200);
  } finally {
    await school.close();
  }
}

async function boardByAnswers(answers) {
  const school = await analyticsSchool();
  const { db } = school;
  try {
    await db.exec('begin');
    await seedAnswerBoundary(db, answers);
    const { rows } = await db.query('select count(*)::int as added from expanded_answers');
    assert.equal(320 + rows[0].added, answers);
    await db.exec('commit');
    await seedInterventions(db);
    const command = { op: 'board', ...interventionScope };
    const direct = await intervene(db, 13, command);
    const board = await request(db, 'teacher', command);
    observations.answerLimit.push({ answers, roster: direct.roster.length, items: direct.bank.length,
      board: board.status, error: board.error, manualOnly: board.data?.manualOnly });
    if (answers === 50000) assert.equal(board.status, 200);
  } finally {
    await school.close();
  }
}

await studentInbox();
await teacherBoard();
for (const answers of [50000, 50001]) await boardByAnswers(answers);
console.log(JSON.stringify(observations, null, 2));
