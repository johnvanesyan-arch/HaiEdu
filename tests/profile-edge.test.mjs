import {test} from 'node:test';
import assert from 'node:assert/strict';
import {yearCommand} from '../supabase/functions/academic-year-workspace/year-commands.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {endpoint,yearEdge} from './fixtures/year-edge.mjs';
import {profileSchool} from './fixtures/profile-events.mjs';
import {installProfileLinks} from './fixtures/profile-links.mjs';

const enabled={profileMode:'rehearsal-v1'};
const index={schoolId:null,action:'analytics',yearId:null,offset:0};
const query={schoolId:null,action:'learnerProfile',offset:0};
const related={...query,action:'learnerLinks'};
const student={role:'student',actorId:id(16),sessionId:id(116),learnerProfile:true};

test('the year adapter accepts only a student, server opt-in and a bounded page, never a target learner or school',async()=>{
  const requests=[];
  const rpc=async(name,args)=>{
    requests.push([name,args]);
    return {data:{role:'student',readOnly:true,offset:args.p_offset,hasMore:false,
      [name==='service_learner_profile_23'?'events':'links']:[]}};
  };
  for(const body of [query,related]){
    for(const role of ['teacher','school_admin','admin',undefined]){
      assert.equal((await yearCommand({...student,role},body,rpc)).status,403);
    }
    for(const learnerProfile of ['true',false,undefined]){
      assert.equal((await yearCommand({...student,learnerProfile},body,rpc)).status,503);
    }
    for(const fields of [{studentId:id(17)},{schoolId:id(1)},{schoolId:undefined},{yearId:id(31)},
      {learnerProfile:true},{p_actor:id(16)},{sessionId:id(116)},{scope:'history'},
      ...[null,undefined,'0',-1,0.5,100001].map(offset=>({offset}))]){
      assert.equal((await yearCommand(student,{...body,...fields},rpc)).status,400);
    }
  }
  assert.equal(requests.length,0);
  for(const body of [query,related])assert.equal((await yearCommand(student,{...body,offset:20},rpc)).status,200);
  assert.deepEqual(requests,['profile','links'].map(name=>['service_learner_'+name+'_23',
    {p_actor:id(16),p_session:id(116),p_offset:20}]));
});

test('verified year endpoint and real SQL expose only this learner’s history and reviewed links, fail closed on changed projections',async t=>{
  const school=await profileSchool();
  t.after(()=>school.close());
  await installProfileLinks(school.db);
  const edge=(n,options)=>yearEdge(school.db,n,{...enabled,...options});
  const api=edge(16);
  for(const profileMode of ['off','v1']){
    const off=edge(16,{profileMode});
    assert.equal((await off.post(endpoint,index)).body.data.learnerProfile,undefined);
    assert.equal((await off.post(endpoint,query)).status,503);
    assert.equal((await off.post(endpoint,related)).status,503);
    assert.ok(!off.calls.some(n=>n.startsWith('service_learner_')));
  }
  assert.equal((await edge(16,{mode:'off'}).post(endpoint,query)).status,503);
  assert.equal((await api.post(endpoint,index)).body.data.learnerProfile,true);
  assert.equal((await api.post(endpoint,{...index,schoolId:id(1),yearId:id(31)})).body.data.learnerProfile,undefined);
  for(const actor of [11,13]){
    const staff=edge(actor);
    assert.equal((await staff.post(endpoint,{...index,schoolId:id(1)})).body.data.learnerProfile,undefined);
    assert.equal((await staff.post(endpoint,query)).status,403);
    assert.equal((await staff.post(endpoint,related)).status,403);
    assert.ok(!staff.calls.some(n=>n.startsWith('service_learner_')));
  }
  assert.ok([401,403].includes((await edge(16,{session:117}).post(endpoint,query)).status));
  const second=edge(17);
  assert.deepEqual((await second.post(endpoint,query)).body.data.events,[]);
  assert.deepEqual((await second.post(endpoint,related)).body.data.links,[]);
  const result=await api.post(endpoint,query);
  assert.equal(result.status,200);
  const timeline=result.body.data;
  assert.deepEqual(timeline.events.map(e=>[e.grade,e.mode,e.passed]),[
    [7,'practice',null],[7,'mastery_check',true],[7,'chapter_review',null],
    [7,'mastery_check',false],[6,'diagnostic',null]]);
  const graph=(await api.post(endpoint,related)).body.data;
  assert.deepEqual(graph.links.map(l=>[l.source.skillId,l.target.skillId]),[[id(780),id(781)],[id(781),id(782)]]);
  assert.ok(api.calls.includes('service_reserve_session_rate_budgets'));
  assert.deepEqual(api.messages,[]);
  const failed=edge(16,{fail:'service_learner_profile_23'});
  assert.deepEqual(await failed.post(endpoint,query),{status:503,body:{status:503,error:'year_service_unavailable'}});
  assert.deepEqual(failed.messages,[]);
  const first=timeline.events[0];
  assert.equal((await yearCommand(student,query,async()=>({data:{...timeline,events:[{...first,releaseNumber:0}]}}))).status,200);
  for(const fields of [{offset:1},{readOnly:false},{role:'teacher'},{extra:'private'},{hasMore:true},
    {events:Array(21).fill(first)},...[{passed:true},{answer:123},{skills:[{...first.skills[0],answer:'text'}]},
    {completedAt:'yesterday'},{releaseId:null},{releaseNumber:-1},{mode:'unknown'}].map(change=>({events:[{...first,...change}]}))]){
    assert.deepEqual(await yearCommand(student,query,async()=>({data:{...timeline,...fields}})),
      {status:503,error:'year_service_unavailable'});
  }
  graph.links[0].target.studentId=id(17);
  assert.equal((await yearCommand(student,related,async()=>({data:graph}))).status,503);
  assert.equal((await yearCommand(student,query,async()=>({error:{code:'42501'}}))).status,403);
  assert.equal((await yearCommand(student,query,async()=>{throw Error('private')})).status,503);
});
