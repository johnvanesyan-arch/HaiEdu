import test from 'node:test';
import assert from 'node:assert/strict';
import {writingReadAllowed} from '../scripts/written-work-read-acceptance.mjs';
test('production writing acceptance guard cannot save, submit, mark or mutate invitations',()=>{
 for(const action of ['save','submit','review','open','inspect'])assert.equal(writingReadAllowed({pathname:'/functions/v1/manage-written-work',method:'POST',body:{action}}),false);
 for(const action of ['tasks','queue'])assert.equal(writingReadAllowed({pathname:'/functions/v1/manage-written-work',method:'POST',body:{action}}),true);
 for(const action of ['create','revoke','rotate_join_code'])assert.equal(writingReadAllowed({pathname:'/functions/v1/manage-student-invitation',method:'POST',body:{action}}),false);
 assert.equal(writingReadAllowed({pathname:'/functions/v1/submit-answer',method:'POST',body:{}}),false);
 assert.equal(writingReadAllowed({pathname:'/rest/v1/written_work',method:'PATCH',body:{}}),false);
});

test('production writing guard permits class Sent lists only for the exact teacher context',()=>{
 const context={assignmentId:'assignment-a',curriculumReleaseId:'release-a',unitId:'unit-a'};
 for(const [service,action] of Object.entries({'manage-writing-assignments':'list','manage-resource-assignments':'list','manage-teacher-task-review':'deliveries'})){
  const body={action,context,payload:{offset:0,...(action==='list'?{state:'current'}:{})}};
  const request={pathname:'/functions/v1/'+service,method:'POST',body,role:'teacher',teacherContexts:[context]};
  assert.equal(writingReadAllowed(request),true);
  assert.equal(writingReadAllowed({...request,role:'student'}),false);
  assert.equal(writingReadAllowed({...request,teacherContexts:[]}),false);
  assert.equal(writingReadAllowed({...request,method:'PATCH'}),false);
  assert.equal(writingReadAllowed({...request,pathname:'/unexpected/functions/v1/'+service}),false);
  assert.equal(writingReadAllowed({...request,body:{...body,context:{...context,unitId:'foreign'}}}),false);
  for(const action of ['assign','cancel','create','save','publish','review'])assert.equal(writingReadAllowed({...request,body:{...body,action}}),false);
 }
});
