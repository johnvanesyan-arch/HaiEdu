// The service boundary of teacher-sent practice and past-result filters. The database rules are
// covered by tests/results-and-practice-integration.py; these doubles only see what is forwarded.
import test from 'node:test';import assert from 'node:assert/strict';
import {createTeacherTaskDeliveryHandler} from '../supabase/functions/_shared/teacher-task-delivery-handler.mjs';
import {createTeacherTaskStudentHandler} from '../supabase/functions/_shared/teacher-task-student-handler.mjs';
import {createStudentWorkHandler} from '../supabase/functions/_shared/student-work-handler.mjs';
import {createStudentHistoryHandler,STUDENT_HISTORY_VERSION} from '../supabase/functions/_shared/student-history-handler.mjs';
import {describeWorkItem} from '../web/student-work-list.mjs';
import {resultRowMarkup} from '../web/student-history.mjs';
const id=n=>`96000000-0000-4000-8000-${String(n).padStart(12,'0')}`,version='sent-practice-v1';
const token='fixture.'+Buffer.from(JSON.stringify({sub:id(1),session_id:id(2),aal:'aal1'})).toString('base64url')+'.synthetic';
function service(create,reply){
 const calls=[];
 const admin={auth:{getUser:async()=>({data:{user:{id:id(1)}},error:null})},rpc:async(name,args)=>{calls.push([name,args]);return reply(name,args);}};
 const handle=create({createAdmin:()=>admin,hasActiveLiveSession:async()=>true,env:{url:'http://fixture.invalid',key:'fixture'},rateBudget:async()=>null});
 return {calls,post:body=>handle(new Request('http://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)}))};
}
const own=calls=>calls.filter(([name])=>name.startsWith('service_sent_practice')||name.startsWith('service_teacher_task'));

test('a teacher request reaches only the sent-practice service, with its class and exact choice',async()=>{
 const f=service(createTeacherTaskDeliveryHandler,()=>({data:{version},error:null})),context={assignmentId:id(3),curriculumReleaseId:id(4),unitId:id(5)};
 const send={skillId:id(6),itemIds:[id(7)],enrollmentIds:[id(8)],dueOn:'2027-01-15',requestId:id(9)};
 for(const [action,payload] of [['choices',{skillId:id(6)}],['send',send],['send',{...send,dueOn:null}],['list',{}],['results',{id:id(9)}],['cancel',{id:id(9)}]]){
  f.calls.length=0;const r=await f.post({action:'practice_'+action,context,payload});assert.equal(r.status,200,action+await r.clone().text());
  assert.deepEqual(own(f.calls),[['service_sent_practice_teacher',{p_actor:id(1),p_auth:id(2),p_action:action,p_context:context,p_payload:payload}]]);
 }
 for(const [action,payload] of [['choices',{}],['send',{...send,itemIds:[]}],['send',{...send,itemIds:Array.from({length:21},(_,n)=>id(n+20))}],['send',{...send,enrollmentIds:['all']}],['send',{...send,dueOn:'soon'}],['send',{...send,scores:1}],['results',{id:'x'}],['list',{offset:0}],['answers',{}]]){
  f.calls.length=0;assert.equal((await f.post({action:'practice_'+action,context,payload})).status,400,JSON.stringify([action,payload]));assert.deepEqual(own(f.calls),[]);
 }
});
test('a pupil can open and answer only through the sent-practice service',async()=>{
 const f=service(createTeacherTaskStudentHandler,()=>({data:{version},error:null})),context={enrollmentId:id(3),curriculumReleaseId:id(4),unitId:id(5)};
 for(const [action,payload] of [['open',{id:id(6)}],['answer',{id:id(6),itemId:id(7),value:'2,5'}]]){
  f.calls.length=0;assert.equal((await f.post({action:'practice_'+action,context,payload})).status,200);
  assert.deepEqual(own(f.calls),[['service_sent_practice_student',{p_actor:id(1),p_auth:id(2),p_action:action,p_context:context,p_payload:payload}]]);
 }
 for(const payload of [{id:id(6),itemId:id(7),value:' '},{id:id(6),itemId:id(7),value:5},{id:id(6),itemId:'x',value:'5'},{id:id(6),itemId:id(7),value:'5'.repeat(121)},{id:id(6),itemId:id(7),value:'5',correct:true}]){
  f.calls.length=0;assert.equal((await f.post({action:'practice_answer',context,payload})).status,400);assert.deepEqual(own(f.calls),[]);
 }
});
test('My work reads sent practice only for a page that asks, and a failure there keeps the rest',async()=>{
 const versions={service_teacher_task_student_work:'teacher-task-student-work-v1',service_writing_assignments:'writing-assignments-v1',service_sent_practice_student:version};
 let broken=false;
 const f=service(createStudentWorkHandler,name=>name==='service_sent_practice_student'&&broken?{data:null,error:{message:'function does not exist'}}:{data:{version:versions[name],assignments:name==='service_sent_practice_student'?[{id:id(6),sentAt:'2026-12-26T09:00:00Z'}]:[],hasMore:false,nextOffset:50},error:null});
 const old=await (await f.post({action:'inbox',payload:{state:'current'}})).json();
 assert.deepEqual(Object.keys(old.sources),['task','writing','material']);assert.equal(f.calls.some(([n])=>n==='service_sent_practice_student'),false);
 const body=await (await f.post({action:'inbox',payload:{state:'current',practice:true}})).json();
 assert.deepEqual(body.items.map(i=>[i.source,i.row.id]),[['practice',id(6)]]);assert.deepEqual(body.sources.practice,{status:'ok',complete:true});
 broken=true;const partial=await (await f.post({action:'inbox',payload:{practice:true}})).json();
 assert.equal(partial.sources.practice.status,'unavailable');assert.equal(partial.sources.task.status,'ok');
 assert.equal((await f.post({action:'inbox',payload:{practice:false}})).status,400);
});
test('past results forward the chosen year and subject and return the choices when the database has them',async()=>{
 const base={version:STUDENT_HISTORY_VERSION,readOnly:true,items:[],hasMore:false,nextOffset:null},choices={years:['2026–2027'],subjects:[{id:id(6),name:'Հանրահաշիվ'}]};
 let data={...base,choices};const f=service(createStudentHistoryHandler,()=>({data,error:null}));
 const r=await f.post({action:'list',payload:{offset:0,yearLabel:'2026–2027',subjectId:id(6)}});
 assert.deepEqual((await r.json()).choices,choices);assert.deepEqual(f.calls[0][1].p_payload,{offset:0,yearLabel:'2026–2027',subjectId:id(6)});
 data=base;assert.equal('choices' in await (await f.post({action:'list',payload:{}})).json(),false);
 for(const payload of [{yearLabel:''},{yearLabel:7},{yearLabel:'x'.repeat(121)},{subjectId:'algebra'}])assert.equal((await f.post({action:'list',payload})).status,400);
});
test('a practice card says how many questions and until when, and moves on when finished',()=>{
 const row={title:'Skill',state:'not_started',cancelled:false,questionCount:5,dueOn:'2027-01-15',correct:null,subjectName:'S',className:'C',context:{}};
 const card=describeWorkItem({source:'practice',row});assert.equal(card.bucket,'todo');assert.equal(card.detail,'5 հարց · մինչև 15.01.2027');
 const done=describeWorkItem({source:'practice',row:{...row,state:'finished',correct:4}});assert.equal(done.bucket,'submitted');assert.equal(done.detail,'5 հարց · 4/5 ճիշտ');
 const gone=describeWorkItem({source:'practice',row:{...row,cancelled:true}},true);assert.equal(gone.action,null);assert.equal(gone.bucket,null);
});
test('a result row escapes saved text and shows a problem as a dash, never a made-up score',()=>{
 const item={kind:'session',id:id(1),title:'T',mode:'practice',occurredAt:'2026-12-01T09:30:00Z',context:{status:'exact',subjectName:'<b>S</b>',unitTitle:'U'},result:{status:'unavailable'}};
 const html=resultRowMarkup(item);assert.match(html,/&lt;b&gt;S/);assert.match(html,/<strong>—<\/strong>/);
});
