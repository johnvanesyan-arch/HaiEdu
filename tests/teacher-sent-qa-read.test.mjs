import test from 'node:test';
import assert from 'node:assert/strict';
import {teacherSentListReadAllowed as allowed} from '../scripts/teacher-sent-qa-read.mjs';

const context={assignmentId:'assignment-a',curriculumReleaseId:'release-a',unitId:'unit-a'};
const services={'manage-writing-assignments':'list','manage-resource-assignments':'list','manage-teacher-task-review':'deliveries'};
const body=(service,offset=0)=>({action:services[service],context,payload:{offset,...(service==='manage-teacher-task-review'?{}:{state:'current'})}});

test('teacher Sent QA allows only its three paged lists in inspected contexts',()=>{
  for(const service of Object.keys(services))for(const offset of [0,50,100000])assert.equal(allowed(service,body(service,offset),[context]),true);
  for(const service of ['manage-writing-assignments','manage-resource-assignments'])assert.equal(allowed(service,{...body(service),payload:{offset:0,state:'history'}},[context]),true);
});

test('teacher Sent QA refuses writes, foreign scopes, malformed and widened requests',()=>{
  for(const service of Object.keys(services)) {
    const request=body(service);
    for(const action of ['create','save','open','preview','assign','send','cancel','upload','publish','review','return'])assert.equal(allowed(service,{...request,action},[context]),false,service+':'+action);
    for(const change of [{context:{...context,assignmentId:'foreign'}},{context:{...context,unitId:'foreign'}},{context:{...context,extra:true}},
      {context:{}},{context:null},{payload:null},{payload:{...request.payload,mutation:true}},{payload:{...request.payload,offset:-1}},
      {payload:{...request.payload,offset:1}},{payload:{...request.payload,offset:100050}},{payload:{...request.payload,offset:'0'}},{extra:true}])
      assert.equal(allowed(service,{...request,...change},[context]),false,JSON.stringify(change));
    assert.equal(allowed(service,request,[]),false);
  }
  assert.equal(allowed('manage-student-invitation',body('manage-writing-assignments'),[context]),false);
  assert.equal(allowed('manage-writing-assignments',{...body('manage-writing-assignments'),payload:{offset:0,state:'all'}},[context]),false);
  assert.equal(allowed('manage-teacher-task-review',{...body('manage-teacher-task-review'),payload:{offset:0,state:'current'}},[context]),false);
});
