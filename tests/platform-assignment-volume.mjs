// Local diagnostic, run with node tests/platform-assignment-volume.mjs.
// Exercise the real role commands on both sides of every assignment volume limit.
import assert from 'node:assert/strict';
import { id } from './fixtures/year-lifecycle-db.mjs';
import { seedAnswerBoundary } from './fixtures/analytics24-volume.mjs';
import { analyticsSchool } from './fixtures/analytics24.mjs';
import { seedInterventions, interventionSchool, intervene, interventionScope } from './fixtures/interventions.mjs';
import { practice } from './fixtures/ai25.mjs';
import { serviceRpc } from './fixtures/year-browser-backend.mjs';
import { yearCommand } from '../supabase/functions/academic-year-workspace/year-commands.mjs';

const observations = { student: [], mixedHistory: [], teacher: [], answerLimit: [] };
function request(db, role, command) {
  const actor = role === 'student' ? 2501 : 13;
  const identity = { actorId: id(actor), sessionId: id(actor + 100), role, analytics: true, interventions: true };
  return yearCommand(identity, { action: 'intervention', schoolId: id(1), command }, serviceRpc(db));
}

async function studentInbox(mixed = false) {
  const school = await interventionSchool();
  const { db } = school;
  try {
    const { planId } = await practice(db, { submitted: true });
    // Keep the original result. Only the new assignment IDs are unsubmitted.
    await db.query(`insert into private.intervention_plans_245
      select (jsonb_populate_record(p, jsonb_build_object('id', gen_random_uuid(), 'title', 'Աշխատանք ' || n))).*
      from private.intervention_plans_245 p cross join generate_series(1,498) n where p.id=$1`, [planId]);
    // A second pass adds three older items. One is cancelled, one is attached
    // to a previous enrollment and one has a teacher outside this assignment.
    // None should hide valid work or appear in the list or a focused read.
    const hidden = mixed ? (await db.query(`insert into private.intervention_plans_245
      select (jsonb_populate_record(p, jsonb_build_object(
        'id', gen_random_uuid(), 'due_on', p.due_on-1,
        'teacher_id', case when n=3 then $2::uuid else p.teacher_id end,
        'enrollments', case when n=2 then array[gen_random_uuid()] else p.enrollments end,
        'status', case when n=1 then 'cancelled' else 'assigned' end))).*
      from private.intervention_plans_245 p cross join generate_series(1,3) n where p.id=$1
      returning id`, [planId,id(14)])).rows.map(r=>r.id) : [];
    for (const focusPlanId of hidden) {
      const focused = await request(db, 'student', { op: 'inbox', focusPlanId });
      assert.equal(focused.status, 200);
      assert.deepEqual(focused.data.plans, []);
    }
    for (const assigned of [499, 500, 501]) {
      const latest = assigned === 499 ? null : await practice(db);
      const plans = [];
      let offset, pages = 0;
      do {
        const inbox = await request(db, 'student', { op: 'inbox', ...(offset ? { offset } : {}) });
        assert.equal(inbox.status, 200);
        assert.ok(inbox.data.plans.length <= 50);
        plans.push(...inbox.data.plans);
        pages++;
        offset = inbox.data.nextOffset;
        if (offset !== undefined) assert.equal(offset, pages * 50);
        assert.ok(pages <= Math.ceil((assigned + (mixed ? 2 : 0)) / 50));
      } while (offset !== undefined);
      assert.equal(plans.length, assigned);
      assert.equal(new Set(plans.map(p => p.planId)).size, assigned);
      assert.equal(plans.at(-1).planId, planId);
      assert.equal(plans.filter(p => p.result).length, 1);
      const opened = latest && await request(db, 'student', { op: 'open', planId: latest.planId });
      if (latest) assert.equal(opened.status, 200);
      assert.ok(!plans.some(p => hidden.includes(p.planId)));
      if (mixed) observations.mixedHistory.push({ eligible: assigned, pages, listed: plans.length, excluded: hidden.length });
      else observations.student.push({ assigned, pages, listed: plans.length, completed: 1, openNewest: opened?.status });
    }
  } finally {
    await school.close();
  }
}

async function verifyManual(db, board) {
  assert.equal(board.status, 200);
  assert.equal(board.data.manualOnly, true);
  assert.deepEqual(board.data.suggestions, []);
  assert.equal(board.data.roster.length, 10);
  const act = async command => {
    const result = await request(db, 'teacher', { ...interventionScope, requestId: crypto.randomUUID(), ...command });
    assert.equal(result.status, 200);
    return result.data;
  };
  const draft = await act({ op: 'save', planId: null, revision: 0, kind: 'homework', title: 'Ստուգում',
    items: [id(4011)], learners: [id(2501)], dueOn: board.data.today, reviewOn: null,
    parentId: null, reason: '', suggestionId: null, suggestionRevision: null });
  const { planId } = draft;
  await act({ op: 'approve', planId, revision: 1, reason: '' });
  await act({ op: 'assign', planId, revision: 2, reason: '' });
  const visible = await request(db, 'student', { op: 'inbox' });
  assert.ok(visible.data.plans.some(p => p.planId === planId));
  await act({ op: 'cancel', planId, revision: 3, reason: 'Ստուգում' });
  const withdrawn = await request(db, 'student', { op: 'inbox' });
  assert.ok(!withdrawn.data.plans.some(p => p.planId === planId));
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
      assert.equal(board.status, 200);
      assert.equal(board.data.plans.length, direct.plans.length);
      assert.equal(board.data.manualOnly, completed > 10000);
      if (completed === 10001) {
        assert.ok(board.data.plans.some(plan => plan.results.length));
        await verifyManual(db, board);
      }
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
    assert.equal(board.status, 200);
    assert.equal(board.data.manualOnly, answers > 50000);
    if (answers === 50001) await verifyManual(db, board);
  } finally {
    await school.close();
  }
}

await studentInbox();
await studentInbox(true);
await teacherBoard();
for (const answers of [50000, 50001]) await boardByAnswers(answers);
console.log(JSON.stringify(observations, null, 2));
