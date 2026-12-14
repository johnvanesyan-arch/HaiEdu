import {test} from 'node:test';
import assert from 'node:assert/strict';
import {misconception} from '../supabase/functions/academic-year-workspace/ai-commands.mjs';
import {yearCommand} from '../supabase/functions/academic-year-workspace/year-commands.mjs';
import {failureOperation} from '../web/client-failure-catalog.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

const actor={actorId:id(13),sessionId:id(113),role:'teacher',analytics:true,interventions:true,ai:true};
const selection={yearId:id(31),assignmentId:id(2402),releaseId:id(381)};
const scope={...selection,schoolId:id(1)};
const groupId=scope.assignmentId,skillId=id(40),unitId=id(41),modelId=id(42),blueprintId=id(43);
const taskRequest=(task,extras={})=>({action:'assistant',schoolId:scope.schoolId,
  command:{op:'generate',task,requestId:id(99),...selection,...extras}});

function cohort(){
  const facts={...scope,role:'teacher',subject:'Երաժշտություն',yearLabel:'2026',grade:6,releaseNumber:2,
    scope:'current',units:[{id:unitId,title:'Ֆոն'}],skills:[{id:skillId,name:'Տեմպ'}],outcomes:[],links:[],
    learners:[],items:[],sessions:[]};
  for(let i=0;i<2;i++)facts.items.push({id:id(100+i),code:'Q'+i,mode:'practice',blueprintId,skillId,unitId,outcomeId:null});
  for(let student=0;student<3;student++){
    const learnerId=id(500+student);
    facts.learners.push({id:learnerId,name:'Private label',groupId});
    for(let i=0;i<2;i++){
      const at='2026-11-0'+(i+1)+'T10:00:00Z';
      facts.sessions.push({id:id(600+student*2+i),groupId,learnerId,unitId,modelId,blueprintId,mode:'practice',
        start:at,end:at,passed:null,answers:[{at,itemId:id(100+i),ms:2000,correct:false,hint:false,misconception:'Տևողություն'}]});
    }
  }
  return facts;
}

test('a reviewed misconception requires distinct students and items in the selected group and skill',()=>{
  const facts=cohort(),group={skillId,sessions:who=>facts.sessions.filter(s=>s.learnerId===who).map(s=>s.id)};
  const learners=[id(500),id(501)];
  assert.equal(misconception(facts,group,learners),'Տևողություն');
  assert.equal(misconception(facts,group,learners.slice(0,1)),null);
  for(const s of facts.sessions)if(s.answers[0].itemId===id(101))s.answers[0].hint=true;
  assert.equal(misconception(facts,group,learners),null);
  facts.sessions[1].answers[0].hint=false;
  facts.items[1].skillId=id(44);
  assert.equal(misconception(facts,group,learners),null);
  facts.items[1].skillId=skillId;
  facts.sessions[1].answers[0].correct=true;
  assert.equal(misconception(facts,group,learners),null);
});

test('identical visible counts from new evidence invalidate the old summary and remediation request',async()=>{
  for(const task of ['summary','remediation']){
    const facts=cohort(),requests=[];
    const rpc=async(name,args)=>{
      if(name==='service_ai_context_25')return {data:{task,role:'teacher',scopeKey:'a'.repeat(64),skill:'Տեմպ',unit:'Ֆոն'}};
      if(name==='service_staff_evidence_24')return {data:facts};
      if(name==='service_intervention_245')return {data:{...scope,role:'teacher',roster:facts.learners,
        bank:facts.items.map(i=>({...i,version:1}))}};
      assert.equal(name,'service_ai_ledger_25');
      const c=args.p_command;
      assert.equal(c.op,'reserve');
      requests.push(c);
      return {error:{code:'PT409'}};
    };
    const send=()=>yearCommand(actor,taskRequest(task,task==='summary'?{}:{skillId}),rpc);
    assert.equal((await send()).status,409);
    facts.sessions.reverse();
    assert.equal((await send()).status,409);
    assert.equal(requests[0].revision,requests[1].revision);
    facts.sessions[0].id=id(710);
    assert.equal((await send()).status,409);
    assert.notEqual(requests[2].revision,requests[0].revision);
    assert.doesNotMatch(JSON.stringify(requests),/Private label|Տևողություն|000000000710|000000000500/);
  }
});

test('the service accepts no generated authority fields and never returns provider or database metadata',async()=>{
  const calls=[];
  const rpc=async(name,args)=>{
    calls.push(name);
    if(name==='service_ai_context_25')return {data:{task:'summary',role:'teacher',scopeKey:'b'.repeat(64)}};
    if(name==='service_staff_evidence_24')return {data:cohort()};
    assert.equal(name,'service_ai_ledger_25');
    const c=args.p_command;
    return c.op==='reserve'?{data:{state:'reserved'}}:
      {data:{state:'done',text:c.text,remaining:10,officialProgress:{},privateDiagnostic:'hidden'}};
  };
  for(const field of ['prompt','grade','grant','actorId','cost','remaining','provider','adapter','enrollment','messages']){
    assert.equal((await yearCommand(actor,taskRequest('summary',{[field]:true}),rpc)).status,400);
  }
  assert.deepEqual(calls,[]);
  const answer=await yearCommand(actor,taskRequest('summary'),rpc);
  assert.equal(answer.status,200);
  assert.deepEqual(Object.keys(answer.data).sort(),['remaining','simulated','task','text']);
  assert.doesNotMatch(JSON.stringify(answer),/hidden|Private label/);
  assert.deepEqual(calls,['service_ai_context_25','service_staff_evidence_24','service_ai_ledger_25','service_ai_ledger_25']);
});

test('client diagnostics classify assistance without reading teacher drafts, feedback or answers',()=>{
  for(const [op,label] of [['review','content_action'],['generate','dashboard_load'],['drafts','dashboard_load']]){
    const body={action:'assistant',command:{op,get text(){throw Error()},get reason(){throw Error()}}};
    assert.equal(failureOperation('academic-year-workspace',{body}),label);
  }
});
