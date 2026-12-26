import test from 'node:test';
import assert from 'node:assert/strict';
import {classPupilReadAllowed,teacherSentListReadAllowed as allowed} from '../scripts/teacher-sent-qa-read.mjs';

const context={assignmentId:'assignment-a',curriculumReleaseId:'release-a',unitId:'unit-a'};
const services={'manage-writing-assignments':'list','manage-resource-assignments':'list','manage-teacher-task-review':'deliveries'};
const body=(service,offset=0)=>({action:services[service],context,payload:{offset,...(service==='manage-teacher-task-review'?{}:{state:'current'})}});

test('teacher Sent QA allows only its three paged lists in inspected contexts',()=>{
  for(const service of Object.keys(services))for(const offset of [0,50,100000])assert.equal(allowed(service,body(service,offset),[context]),true);
  for(const service of ['manage-writing-assignments','manage-resource-assignments'])assert.equal(allowed(service,{...body(service),payload:{offset:0,state:'history'}},[context]),true);
});

test('the sent practice list may be read, while choosing, sending, opening and cancelling stay blocked',()=>{
  const fn='manage-teacher-task-delivery',request={action:'practice_list',context,payload:{}};
  assert.equal(allowed(fn,request,[context]),true);
  for(const action of ['practice_send','practice_cancel','practice_results','practice_choices','assign','list'])assert.equal(allowed(fn,{...request,action},[context]),false,action);
  for(const change of [{payload:{offset:0}},{payload:null},{context:{...context,unitId:'foreign'}},{extra:true}])assert.equal(allowed(fn,{...request,...change},[context]),false,JSON.stringify(change));
  for(const service of Object.keys(services))assert.equal(allowed(service,request,[context]),false);
  assert.equal(allowed(fn,request,[]),false);assert.equal(allowed(fn,null,[context]),false);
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

test('the school list may be read for a class, but adding pupils stays blocked everywhere',async()=>{
  const fn='manage-institutional-teacher-class',body={action:'pupil_choices',classId:'c',assignmentId:'a'};
  assert.equal(classPupilReadAllowed(fn,body),true);
  for(const wrong of [{...body,action:'add_pupils'},{...body,students:['s']},{action:'pupil_choices',classId:'c'},{...body,classId:''},{...body,assignmentId:7},null,[]])
    assert.equal(classPupilReadAllowed(fn,wrong),false);
  assert.equal(classPupilReadAllowed('manage-student-invitation',body),false);
  const {writingReadAllowed}=await import('../scripts/written-work-read-acceptance.mjs');
  const {browserAllowed:one}=await import('./live/english-unit1-learner-acceptance.mjs');
  const {browserAllowed:two}=await import('./live/english-unit2-learner-acceptance.mjs');
  const request={pathname:'/functions/v1/'+fn,method:'POST',search:'',body};
  assert.equal(writingReadAllowed({...request,role:'teacher'}),true);
  assert.equal(writingReadAllowed({...request,role:'student'}),false);
  assert.equal(writingReadAllowed({...request,role:'teacher',body:{...body,action:'add_pupils'}}),false);
  for(const guard of [one,two]){
    assert.equal(guard({...request,actor:'A_teacher',ledger:{},current:null}),true);
    assert.equal(guard({...request,actor:'A_student',ledger:{},current:null}),false);
    assert.equal(guard({...request,actor:'A_teacher',body:{...body,action:'add_pupils'},ledger:{},current:null}),false);
  }
});
