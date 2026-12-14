// Verify the synthetic example used by both the dashboard and its local demo.
// The sample demonstrates the calculations. It is not evidence of pupil growth.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyticsSchool,analyticsAssignmentId} from './fixtures/analytics24.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {serviceRpc} from './fixtures/year-browser-backend.mjs';

test('the two classrooms retain separate enrollment and answer histories in the demo',async t=>{
  const school=await analyticsSchool();
  t.after(()=>school.close());
  const rpc=serviceRpc(school.db);
  async function read(actor,assignment){
    const {data,error}=await rpc('service_staff_evidence_24',{
      p_actor:id(actor),p_session:id(actor+100),p_school:id(1),p_year:id(31),
      p_assignment:assignment,p_release:id(381),
    });
    assert.ifError(error);
    return data;
  }
  const teacher=await read(13,analyticsAssignmentId);
  assert.equal(teacher.learners.length,10);
  assert.equal(teacher.sessions.length,40);
  assert.equal(new Set(teacher.sessions.map(s=>s.id)).size,40);
  const known=new Map(teacher.items.map(i=>[i.id,i]));
  assert.equal(known.size,25);
  assert.equal(teacher.outcomes.length,3);
  assert.deepEqual(new Set(teacher.items.map(i=>i.outcomeId)),new Set([id(2001),id(2002)]));
  assert.deepEqual(teacher.links,[{sourceId:id(781),targetId:id(783)}]);
  const learners=new Set();
  for(const learner of teacher.learners){
    assert.equal(learner.groupId,analyticsAssignmentId);
    assert.match(learner.name,/[Ա-ֆ]/);
    learners.add(learner.name);
    const sessions=teacher.sessions.filter(s=>s.learnerId===learner.id);
    assert.deepEqual(sessions.map(s=>s.mode),['diagnostic','practice','mastery_check','mastery_check']);
    const initial=Date.parse(sessions[0].start);
    assert.deepEqual(sessions.map(s=>(Date.parse(s.start)-initial)/86400000),[0,10,22,35]);
    assert.deepEqual(sessions.map(s=>s.passed),[null,null,false,learner.id>id(2505)]);
    for(const session of sessions){
      assert.equal(session.groupId,analyticsAssignmentId);
      assert.equal(session.modelId,id(481));
      assert.equal(session.unitId,id(281));
      assert.equal(session.answers.length,8);
      assert.equal(new Set(session.answers.map(a=>a.itemId)).size,8);
      for(const answer of session.answers){
        const item=known.get(answer.itemId);
        assert.equal(item.blueprintId,session.blueprintId);
        assert.equal(answer.hint,false);
        assert.equal(answer.ms,12000);
        assert.equal(answer.misconception,!answer.correct&&item.skillId===id(783)?'Հայտարարների գումարում':null);
        assert.ok(Date.parse(answer.at)>Date.parse(session.start)&&Date.parse(answer.at)<Date.parse(session.end));
      }
    }
  }
  assert.equal(learners.size,10);
  const leader=await read(11,null);
  assert.equal(leader.learners.length,11);
  assert.equal(leader.sessions.length,43);
  assert.ok(leader.learners.every(l=>l.name===null));
  assert.deepEqual(leader.sessions.filter(s=>s.groupId===analyticsAssignmentId),teacher.sessions);
  assert.deepEqual(leader.sessions.filter(s=>s.groupId!==analyticsAssignmentId).map(s=>s.learnerId),[id(16),id(16),id(16)]);
  // Existing learner scope remains narrow even with another classroom on the same release.
  const prior=await rpc('service_learner_profile_23',{p_actor:id(16),p_session:id(116),p_offset:0});
  assert.ifError(prior.error);
  assert.equal(prior.data.events.length,5);
  assert.equal(prior.data.events.filter(e=>e.releaseId===id(381)).length,3);
});
