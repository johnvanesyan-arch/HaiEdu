import {test} from 'node:test';
import assert from 'node:assert/strict';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {suggestions} from '../supabase/functions/academic-year-workspace/interventions.mjs';
import {yearCommand} from '../supabase/functions/academic-year-workspace/year-commands.mjs';
import {followUps} from '../web/interventions.mjs';
import {failureOperation} from '../web/client-failure-catalog.mjs';

const context={schoolId:id(1),yearId:id(31),assignmentId:id(2402),releaseId:id(381)};
const identity={actorId:id(13),sessionId:id(113),role:'teacher',analytics:true,interventions:true};
const groupId=context.assignmentId;
const command=command=>({action:'intervention',schoolId:id(1),command});
function cohort(n=5){
  const facts={...context,subject:'Երաժշտություն',grade:9,releaseNumber:2,yearLabel:'2026',scope:'current',role:'teacher',
    units:[{id:id(40),title:'Բաժին'}],skills:[{id:id(41),name:'Ա'},{id:id(42),name:'Բ'}],
    outcomes:[],links:[{sourceId:id(41),targetId:id(42)}],items:[],sessions:[],learners:[]};
  const board={...context,bank:[],roster:[]};
  for(let j=0;j<4;j++){
    const item={id:id(55+j),code:'Q'+j,skillId:id(j<2?41:42),unitId:id(40),blueprintId:id(70),mode:'practice',outcomeId:null};
    facts.items.push(item);
    board.bank.push({id:item.id,skillId:item.skillId,version:1,blueprintId:item.blueprintId});
  }
  for(let i=0;i<n;i++){
    const learnerId=id(100+i);
    board.roster.push({id:learnerId,name:'Նույն անուն'});
    facts.learners.push({id:learnerId,name:'Նույն անուն',groupId});
    for(let d=1;d<=2;d++){
      const at='2026-11-0'+d+'T12:00:00Z';
      facts.sessions.push({id:id(500+i*2+d),learnerId,groupId,modelId:id(90),unitId:id(40),blueprintId:id(70),
        mode:'practice',start:at,end:at,passed:null,answers:facts.items.map(item=>({
          itemId:item.id,correct:false,at,ms:null,hint:false,misconception:null}))});
    }
  }
  return {facts,board,recommend:()=>suggestions(board,facts,context)};
}

test('direct reviewed prerequisites, two comparable sessions, active IDs and a single pinned blueprint govern suggestions',async()=>{
  const {facts,board,recommend}=cohort();
  const [first,second]=await recommend();
  assert.equal(first.kind,'remediation');
  assert.equal(first.prerequisiteId,id(41));
  assert.equal(first.confidence,'strong');
  assert.equal(second.kind,'homework');
  assert.deepEqual(first.items,[id(55),id(56)]);
  assert.deepEqual(first.learners,board.roster.map(r=>r.id));
  assert.equal(first.revision,(await recommend())[0].revision);
  facts.sessions[0].id=id(9900);
  const after=(await recommend())[0];
  assert.deepEqual(after.learners,first.learners);
  assert.notEqual(after.revision,first.revision,'new repeated failure reopens the warning');
  assert.ok(!JSON.stringify(after).includes(id(9900)));
  board.roster.shift();
  const reduced=(await recommend())[0];
  assert.equal(reduced.confidence,'moderate');
  assert.ok(!reduced.learners.includes(id(100)));
  facts.links=[];
  assert.ok((await recommend()).every(p=>!p.prerequisiteId&&p.kind==='homework'));
  for(const s of facts.sessions)if(s.start.includes('02T'))s.modelId=id(91);
  assert.deepEqual(await recommend(),[]);
});

test('hints, one-person signals, and a prerequisite with no overlap never create an inferred group',async()=>{
  const {facts,board,recommend}=cohort(4);
  for(const s of facts.sessions)for(const answer of s.answers)
    answer.hint=([id(100),id(101)].includes(s.learnerId)===[id(55),id(56)].includes(answer.itemId));
  const split=await recommend();
  assert.equal(split.length,2);
  assert.ok(split.every(p=>p.kind==='homework'&&p.learners.length===2&&!p.prerequisiteId));
  board.roster.splice(1,2);
  assert.deepEqual(await recommend(),[]);
  facts.scope='history';
  await assert.rejects(recommend);
});

test('overdue work, submitted students, partial follow-ups and cancellation are distinct',()=>{
  const p={planId:'p',dueOn:'2026-10-02',reviewOn:'2026-10-04',status:'assigned',learners:['a','b','c'],
    results:[{learnerId:'a'},{learnerId:'b'}]};
  const child={parentId:'p',learners:['a'],status:'draft'};
  const board={today:'2026-10-03',plans:[p,child]};
  assert.deepEqual(followUps(board),{pending:[{p,missing:1}],due:[{p,learners:['b']}]});
  child.status='cancelled';
  assert.deepEqual(followUps(board).due[0].learners,['a','b']);
  p.status='cancelled';
  assert.deepEqual(followUps(board),{pending:[],due:[]});
});

test('strict role and action shapes reject untrusted fields, gate defaults off, unavailable evidence cannot bypass a lost teaching grant',async()=>{
  const {schoolId,...fields}=context;
  const body=command({op:'board',...fields});
  const noCall=()=>{throw Error('unexpected call')};
  for(const c of [{...body.command,evidence:{}},{op:'inbox'},{op:'open',planId:id(77)},{op:'directory',yearId:id(31),classId:id(1),actorId:id(2)}])
    assert.equal((await yearCommand(identity,command(c),noCall)).status,400);
  assert.equal((await yearCommand({...identity,role:'school_admin'},body,noCall)).status,403);
  assert.equal((await yearCommand({...identity,interventions:false},body,noCall)).status,503);
  const calls=[];
  const result=await yearCommand(identity,body,async name=>{
    calls.push(name);
    return calls.length===1?{data:{role:'teacher',...fields,bank:[],plans:[],roster:[]}}:{error:{code:'42501'}};
  });
  assert.deepEqual(calls,['service_intervention_245','service_staff_evidence_24','service_intervention_245']);
  assert.equal(result.status,403);
  assert.equal(result.data,undefined);
});

test('failure reporting classifies by action without traversing answers or reading accessor properties',()=>{
  const classify=c=>failureOperation('academic-year-workspace',{body:command(c)});
  assert.equal(classify({op:'submit',get answers(){throw Error()}}),'answer_submit');
  assert.equal(classify({op:'directory'}),'dashboard_load');
  assert.equal(classify({op:'assign'}),'assignment_send');
  assert.equal(classify({op:'save'}),'draft_save');
  assert.equal(classify({get op(){throw Error()}}),'admin_action');
});
