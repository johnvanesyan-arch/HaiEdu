import {test} from 'node:test';
import assert from 'node:assert/strict';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {yearCommand} from '../supabase/functions/academic-year-workspace/year-commands.mjs';
import {schoolBenchmark} from '../supabase/functions/academic-year-workspace/benchmark24.mjs';

const teacher={actorId:id(13),sessionId:id(113),role:'teacher',analytics:true};
const selection={action:'advancedAnalytics',schoolId:id(1),yearId:id(31),releaseId:id(381),assignmentId:id(2402)};
function evidence(groups=3,size=50){
  const learners=[],sessions=[];
  for(let n=0;n<groups*size;n++){
    const group=Math.floor(n/size),groupId=id(800+group),learnerId=id(2000+n);
    learners.push({id:learnerId,groupId,name:null});
    sessions.push({id:id(3000+n),learnerId,groupId,unitId:id(101),modelId:id(102),blueprintId:id(103),
      mode:'mastery_check',start:'2026-10-02T06:00:00Z',end:'2026-10-02T07:00:00Z',
      passed:n%size<Math.round(size*(.4+group*.1)),answers:[]});
  }
  return {role:'school_admin',schoolId:id(1),yearId:id(31),assignmentId:null,releaseId:id(381),releaseNumber:1,
    subject:'Առարկա',grade:7,yearLabel:'2026–27',scope:'current',units:[{id:id(101),title:'Բաժին'}],
    learners,sessions,skills:[],outcomes:[],items:[],links:[]};
}

test('school comparison describes a rounded range only for independent complete, sufficiently precise cohorts',()=>{
  const f=evidence();
  assert.deepEqual(schoolBenchmark(f),{groups:3,lower:40,upper:60});
  assert.equal(schoolBenchmark(evidence(2)),null);
  assert.equal(schoolBenchmark(evidence(3,29)),null);
  assert.equal(schoolBenchmark(evidence(3,30)),null); // wide despite reaching minimum size
  const later={...f.sessions[1],id:id(9000),end:'2026-10-05T09:00:00Z',passed:false};
  f.sessions.unshift(later);
  assert.deepEqual(schoolBenchmark(f),{groups:3,lower:40,upper:60});
  for(const mutate of [
    x=>x.role='teacher',x=>x.scope='history',x=>x.learners.push(x.learners[0]),
    x=>x.sessions.shift(),x=>x.sessions[1].modelId=id(700),x=>x.sessions[2].unitId=id(715),
    x=>x.sessions[1].blueprintId=id(801),x=>x.sessions[1].end='2026-12-03T07:00:00Z',
    x=>x.sessions[1].passed=null,x=>x.sessions.push({...x.sessions[1]}),
    x=>x.sessions.slice(0,49).forEach(r=>r.passed=true),
  ]){
    const candidate=evidence();mutate(candidate);
    assert.equal(schoolBenchmark(candidate),null,String(mutate));
  }
});

test('server switches, actor role and exact selectors govern report and file reads before invoking any service',async()=>{
  let calls=0;
  const rpc=async()=>{calls++;throw Error('unexpected')};
  for(const action of ['advancedAnalytics','exportAnalytics']){
    const body={...selection,action};
    for(const fields of [{assignmentId:null},{yearId:null},{releaseId:'oops'},{studentId:id(16)},{scope:'current'},
      {schoolId:undefined},{actorId:id(12)},{limit:99},{export:true}]){
      assert.equal((await yearCommand(teacher,{...body,...fields},rpc)).status,400);
    }
    for(const role of ['admin','student',undefined])assert.equal((await yearCommand({...teacher,role},body,rpc)).status,403);
    for(const analytics of [false,undefined,'true'])assert.equal((await yearCommand({...teacher,analytics},body,rpc)).status,503);
    assert.equal((await yearCommand({...teacher,role:'school_admin'},body,rpc)).status,400);
  }
  const history={action:'exportHistory',schoolId:null};
  const student={...teacher,role:'student',learnerProfile:true};
  assert.equal((await yearCommand(teacher,history,rpc)).status,403);
  assert.equal((await yearCommand(student,{...history,offset:0},rpc)).status,400);
  assert.equal((await yearCommand({...student,learnerProfile:false},history,rpc)).status,503);
  assert.equal(calls,0);
  for(const data of [{role:'student',readOnly:true,events:[],answers:[]},{role:'student',readOnly:true,events:[{}]}]){
    assert.equal((await yearCommand(student,history,async()=>({data}))).status,503);
  }
});

test('reports reject inconsistent service projections, withhold small classes and never serialize answer records or identifiers into downloads',async()=>{
  const caller={...teacher,role:'school_admin',actorId:id(11),sessionId:id(111)};
  const get=(data,action='advancedAnalytics')=>yearCommand(caller,{...selection,assignmentId:null,action},async()=>({data}));
  const f=evidence();
  const report=await get(f);
  assert.equal(report.status,200);
  assert.deepEqual(report.data.benchmark,{groups:3,lower:40,upper:60});
  const download=await get(f,'exportAnalytics');
  assert.equal(download.status,200);
  assert.doesNotMatch(JSON.stringify(download.data),/00000000-|benchmark|learnerId|sessionId|groupId|response/);
  const tiny=evidence(1,4);
  assert.equal((await get(tiny)).data.progress,null);
  assert.equal((await get(tiny)).data.coverage,null);
  assert.equal((await get(tiny,'exportAnalytics')).status,403);
  for(const mutate of [
    x=>x.schoolId=id(2),x=>x.role='teacher',x=>x.assignmentId=id(2402),x=>x.releaseId=id(382),
    x=>x.yearId=id(30),x=>x.learners[0].name='private',x=>x.sessions[0].learnerId=id(16),
    x=>x.sessions[0].groupId=id(801),x=>x.sessions[0].response='hidden',
    x=>x.sessions[0].end=x.sessions[0].start.slice(0,10),x=>x.sessions.push(x.sessions[0]),
    x=>x.sessions[0].answers.push({itemId:id(904),correct:true,hint:false,misconception:null,ms:4500,at:x.sessions[0].end}),
    x=>x.links.push({sourceId:id(10),targetId:id(11)}),x=>x.learners.push(x.learners[0]),
  ]){
    const copy=structuredClone(f);mutate(copy);
    assert.deepEqual(await get(copy),{status:503,error:'year_service_unavailable'},String(mutate));
  }
  for(const [code,status] of [['42501',403],['54000',413],['XX000',503]]){
    const out=await yearCommand(teacher,selection,async()=>({error:{code,message:'private'}}));
    assert.equal(out.status,status);assert.doesNotMatch(JSON.stringify(out),/private/);
  }
});
