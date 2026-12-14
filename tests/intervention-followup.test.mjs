import test from 'node:test';
import assert from 'node:assert/strict';
import {followUps} from '../web/interventions.mjs';

const source={planId:'source',status:'assigned',dueOn:'2026-09-02',reviewOn:'2026-09-04',
  learners:['a','b','c'],results:[{learnerId:'a'},{learnerId:'b'}]};
const child={planId:'child',parentId:'source',learners:['a'],dueOn:'2026-09-05',results:[]};
const due=(today,...plans)=>followUps({today,plans:[source,...plans]}).due[0]?.learners;

test('unassigned reassessments stop covering pupils after the last assignable day',()=>{
  for(const status of ['draft','approved']){
    const plan={...child,status};
    assert.deepEqual(due('2026-09-05',plan),['b']);
    assert.deepEqual(due('2026-09-06',plan),['a','b']);
  }
});

test('overdue assigned work still counts, and the last cancellation or rejection reopens a reminder',()=>{
  const today='2026-09-06',assigned={...child,status:'assigned'};
  const repeat={...child,planId:'repeat',status:'approved',dueOn:'2026-09-08',learners:['a','b']};
  assert.deepEqual(due(today,assigned),['b']);
  assert.equal(due(today,assigned,repeat),undefined);
  const cancelled={...repeat,status:'cancelled'};
  assert.deepEqual(due(today,assigned,cancelled),['b']);
  assert.deepEqual(due(today,{...assigned,status:'cancelled'},cancelled),['a','b']);
  assert.deepEqual(due(today,{...repeat,status:'rejected'}),['a','b']);
});
