import {test} from 'node:test';
import assert from 'node:assert/strict';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {interventionSchool,intervene,interventionScope} from './fixtures/interventions.mjs';
import {serviceRpc} from './fixtures/year-browser-backend.mjs';
import {practice} from './fixtures/ai25.mjs';
import {yearCommand} from '../supabase/functions/academic-year-workspace/year-commands.mjs';

const body=command=>({schoolId:id(1),action:'intervention',command});
const teacher={actorId:id(13),sessionId:id(113),role:'teacher',analytics:true,interventions:true};
const student={actorId:id(2501),sessionId:id(2601),role:'student',interventions:true};
const board={role:'teacher',...interventionScope,roster:[],plans:[],bank:[]};
const query={op:'board',...interventionScope};
const inbox={op:'inbox'};

test('an optional report overflow rechecks the class and exposes only the fresh manual board',async()=>{
  const changed={...board,roster:[{id:id(2501),name:'Անի'}]};
  for(const [second,status] of [[{data:changed},200],[{error:{code:'42501'}},403],[{data:{...changed,assignmentId:id(99)}},503]]){
    const calls=[];
    const result=await yearCommand(teacher,body(query),async(name)=>{
      calls.push(name);
      if(calls.length===1)return {data:board};
      if(calls.length===2)return {error:{code:'54000',message:'analytics_limit'}};
      return second;
    });
    assert.equal(result.status,status);
    assert.deepEqual(calls,['service_intervention_245','service_staff_evidence_24','service_intervention_245']);
    if(status===200){
      assert.equal(result.data.manualOnly,true);
      assert.deepEqual(result.data.suggestions,[]);
      assert.deepEqual(result.data.roster.map(r=>r.id),changed.roster.map(r=>r.id));
      assert.match(result.data.roster[0].name,/^Անի · № /);
    }else assert.equal(result.data,undefined);
  }
  const failed=await yearCommand(teacher,body(query),async()=>({error:{code:'54000'}}));
  assert.equal(failed.status,413);
  assert.equal(failed.error,'intervention_limit');
});

test('the student inbox accepts exactly one valid selector and never projects raw work records',async()=>{
  const rpc=async()=>({data:{role:'student',plans:[],nextOffset:100,roster:[]}});
  const result=await yearCommand(student,body({...inbox,offset:50}),rpc);
  assert.equal(result.status,200);
  assert.equal(result.data.nextOffset,100);
  assert.equal(result.data.roster,undefined);
  for(const args of [{offset:-50},{offset:3},{offset:0.5},{offset:'50'},{offset:2**31},
    {offset:50,focusPlanId:id(54)},{focusPlanId:null},{focusPlanId:'x'},{studentId:id(2502)}]){
    assert.equal((await yearCommand(student,body({...inbox,...args}),rpc)).status,400);
  }
});

test('pending work leads each school-year list, across a page of unavailable work and equal due dates',async t=>{
  const school=await interventionSchool();
  t.after(()=>school.close());
  const {db}=school;
  const request=command=>yearCommand(student,body(command),serviceRpc(db));
  const done=await practice(db,{submitted:true});
  // 50 sorted early plans pinned to an invalid enrollment, then 51 eligible ones.
  await db.query(`insert into private.intervention_plans_245
    select (jsonb_populate_record(p,jsonb_build_object(
      'id',gen_random_uuid(),'title','Առաջադրանք '||n,
      'due_on',p.due_on - (case when n<=50 then 1 else 0 end),
      'enrollments',case when n<=50 then array[gen_random_uuid()] else p.enrollments end))).*
    from private.intervention_plans_245 p cross join generate_series(1,101) n where id=$1`,[done.planId]);
  const first=await request(inbox);
  assert.equal(first.status,200);
  assert.deepEqual(first.data.plans,[]);
  assert.equal(first.data.nextOffset,50);
  const second=await request({...inbox,offset:first.data.nextOffset});
  assert.equal(second.data.plans.length,50);
  const end=await request({...inbox,offset:second.data.nextOffset});
  assert.equal(end.data.plans.length,2);
  assert.equal(end.data.nextOffset,undefined);
  const all=[...second.data.plans,...end.data.plans];
  assert.equal(new Set(all.map(p=>p.planId)).size,52);
  assert.equal(all.at(-1).planId,done.planId);
  const selected=await request({...inbox,focusPlanId:all[35].planId});
  assert.deepEqual(selected.data.plans,[all[35]]);
  assert.deepEqual((await request({...inbox,focusPlanId:id(7000)})).data.plans,[]);
  assert.deepEqual((await intervene(db,2502,{...inbox,focusPlanId:done.planId})).plans,[]);
  for(const args of [{offset:-1},{offset:3},{offset:'50'},{offset:null},{focusPlanId:null},{offset:50,focusPlanId:done.planId}])
    await assert.rejects(intervene(db,2501,{...inbox,...args}),{code:'22023'});
});
