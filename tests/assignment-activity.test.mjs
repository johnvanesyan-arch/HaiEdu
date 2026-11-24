import test from 'node:test';
import assert from 'node:assert/strict';
import {activityFixture,id,context,token,textDefinition} from './fixtures/assignment-activity.mjs';
import {call as writingCall,prepared as writingPrepared} from './fixtures/writing-assignments-db.mjs';
import {call as materialCall,prepared as materialPrepared,published} from './fixtures/resource-assignments-db.mjs';
import {validActivity,activityHref} from '../web/assignment-activity.mjs';
import {isTeacherWorkspaceRequest} from '../supabase/functions/_shared/teacher-workspace-request.mjs';
const {createTeacherWorkspaceHandler}=await import(process.env.ASSIGNMENT_ACTIVITY_BASELINE_ROOT
 ?new URL('supabase/functions/_shared/teacher-workspace-handler.mjs','file://'+process.env.ASSIGNMENT_ACTIVITY_BASELINE_ROOT.replace(/\/$/,'')+'/').href
 :'../supabase/functions/_shared/teacher-workspace-handler.mjs');
import {createStudentWorkHandler} from '../supabase/functions/_shared/student-work-handler.mjs';
import {compile} from './fixtures/learning-acceptance.mjs';
import {readFileSync} from 'node:fs';

async function review(f,submissionId,decision,action='publish',revision=0){
 if(action==='publish'&&revision===0){const saved=await review(f,submissionId,decision,'save',0);revision=saved.draft.revision;}
 const response=await f.handleReview(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+token(20),'Content-Type':'application/json'},body:JSON.stringify({action,context:context(0,true),payload:{submissionId,expectedRevision:revision,review:{decision,feedback:'Synthetic teacher feedback',scores:{},reason:''},...(action==='publish'?{requestId:crypto.randomUUID()}:{})}})}));
 assert.equal(response.status,200,await response.clone().text());return response.json();
}

test('assignment activity follows assign/private draft/submit/private review/return/resubmit/review without copying answers',async t=>{
 const f=await activityFixture(t),delivery=await f.send(textDefinition,'selected',[id(371)]);
 const writing=(await writingCall(f.db,'assign',await writingPrepared(f.db))).assignment;
 const material=await published(f.db);await materialCall(f.db,'assign',await materialPrepared(f.db,material));
 const initial=await f.activity('student');assert.equal(validActivity(initial,'student'),true,JSON.stringify(initial));
 assert.deepEqual(initial.counts,{todo:3,feedback:0});assert.deepEqual((await f.activity('teacher')).counts,{course:0,custom:0});
 assert.equal(initial.items.find(i=>i.source==='task').id,delivery.id);
 const saved=await f.request('save',{id:delivery.id,expectedRevision:0,content:{kind:'text',text:'Private synthetic answer not in activity'}});
 assert.equal(saved.status,200,await saved.clone().text());
 assert.deepEqual((await f.activity('student')).items.map(i=>i.eventId),initial.items.map(i=>i.eventId));
 assert.deepEqual((await f.activity('teacher')).counts,{course:0,custom:0});
 const submit=async revision=>{const r=await f.request('submit',{id:delivery.id,expectedRevision:revision,requestId:crypto.randomUUID(),content:{kind:'text',text:'Private synthetic answer not in activity'}});assert.equal(r.status,200,await r.clone().text());return r.json();};
 await submit(1);
 let teacher=await f.activity('teacher');assert.equal(validActivity(teacher,'teacher'),true,JSON.stringify(teacher));assert.deepEqual(teacher.counts,{course:0,custom:1});
 assert.deepEqual(teacher.items[0].context,{classId:id(321),...context(0,true)});
 assert.equal(JSON.stringify(teacher).includes('Submitted synthetic'),false);
 assert.equal(new URL(activityHref(teacher.items[0],'teacher'),'https://fixture.invalid').searchParams.get('taskKind'),'custom');
 const first=teacher.items[0].id;
 const draft=await review(f,first,'returned','save');
 assert.equal((await f.activity('student')).counts.feedback,0,'Unpublished review stays private');
 await review(f,first,'returned','publish',draft.revision??draft.draft?.revision??1);
 assert.equal((await f.activity('teacher')).counts.custom,0);
 const returned=await f.activity('student');assert.equal(returned.counts.feedback,1);const returnedEvent=returned.items.find(i=>i.source==='task').eventId;
 const opened=await (await f.request('open',{id:delivery.id})).json();
 await submit(opened.work.revision);
 teacher=await f.activity('teacher');assert.equal(teacher.counts.custom,1);assert.notEqual(teacher.items[0].id,first);
 assert.deepEqual((await f.activity('teacher')).items.map(i=>i.eventId),teacher.items.map(i=>i.eventId),'Read refresh is stable');
 await review(f,teacher.items[0].id,'reviewed');
 const final=await f.activity('student');assert.equal(final.counts.feedback,1);assert.notEqual(final.items.find(i=>i.source==='task').eventId,returnedEvent);
 assert.equal(final.items.find(i=>i.source==='task').kind,'reviewed');
 assert.equal(JSON.stringify(final).includes('Synthetic teacher feedback'),false);
 assert.equal((await f.activity('teacher')).counts.custom,0);
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_submissions')).rows[0].n,2);
 assert.equal((await f.db.query('select count(*)::int n from teacher_task_reviews')).rows[0].n,2);
 assert.equal(initial.items.find(i=>i.source==='writing').id,writing.id);
});

test('activity retains tenant, selected-recipient, live-session, role and exact-context gates',async t=>{
 const f=await activityFixture(t);await f.send(textDefinition,'selected',[id(371)]);
 assert.equal((await f.activity('student',11,402)).items.length,0);
 assert.equal((await f.activity('teacher',21,421)).items.length,0);
 await assert.rejects(f.activity('student',20,420),/student_work_forbidden/);
 await assert.rejects(f.activity('teacher',10,401),/workspace_context_unavailable/);
 const rights=await f.db.query("select has_function_privilege('anon','public.service_student_assignment_activity(uuid,uuid)','EXECUTE') a,has_function_privilege('authenticated','public.service_teacher_assignment_activity(uuid,uuid)','EXECUTE') b");
 assert.deepEqual(rights.rows[0],{a:false,b:false});
 await f.db.query("update institutional_class_enrollments set valid_to=now()-interval '1 hour' where id=$1",[id(371)]);
 assert.equal((await f.activity('student')).items.length,0);
 await f.db.query('delete from auth.sessions where id=$1',[id(401)]);
 await assert.rejects(f.activity('student'),/forbidden|inactive|unavailable/);
});

test('the teacher summary combines course writing with custom submissions using saved scopes',async t=>{
 const f=await activityFixture(t),sent=await f.send(textDefinition,'selected',[id(371)]);
 const content={kind:'text',text:'Synthetic submitted response'};
 const saved=await(await f.request('save',{id:sent.id,expectedRevision:0,content})).json();
 assert.equal((await f.request('submit',{id:sent.id,expectedRevision:saved.work.revision,content,requestId:crypto.randomUUID()})).status,200);
 const assigned=(await writingCall(f.db,'assign',await writingPrepared(f.db))).assignment;
 const call=body=>f.handleCourseWork(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+token(10),'Content-Type':'application/json'},body:JSON.stringify(body)}));
 const opened=await call({action:'open',context:context(0,false),payload:{taskId:assigned.task.id}});assert.equal(opened.status,200);const work=await opened.json();
 const submitted=await call({action:'submit',context:context(0,false),payload:{taskId:assigned.task.id,expectedRevision:work.work?.revision??0,text:Array(80).fill('synthetic').join(' ')}});assert.equal(submitted.status,200,await submitted.clone().text());
 const data=await f.activity('teacher');assert.deepEqual(data.counts,{course:1,custom:1});assert.deepEqual(data.items.map(i=>i.source).sort(),['course','custom']);
 assert.equal(validActivity(data,'teacher'),true);
});

test('activity HTTP modes retain verified actor/live-session gates and reject all selectors',async t=>{
 const f=await activityFixture(t);await f.send(textDefinition,'selected',[id(371)]);
 const {hasActiveLiveSession}=compile(readFileSync('supabase/functions/_shared/auth.ts','utf8'),{},['hasActiveLiveSession']);
 const options={createAdmin:()=>f.admin,hasActiveLiveSession,env:{url:'https://fixture.invalid',key:'fixture-only'}};
 const teacher=createTeacherWorkspaceHandler(options),student=createStudentWorkHandler(options);
 const post=(handler,body,actor)=>handler(new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token(actor)},body:JSON.stringify(body)}));
 let response=await post(teacher,{activity:true},20);assert.equal(response.status,200,await response.clone().text());assert.equal(validActivity(await response.json(),'teacher'),true);
 response=await post(student,{action:'activity',payload:{}},10);assert.equal(response.status,200,await response.clone().text());assert.equal(validActivity(await response.json(),'student'),true);
 for(const body of [{activity:true,actorId:id(21)},{activity:true,assignmentId:id(352)},{activity:false}])assert.equal((await post(teacher,body,20)).status,400);
 for(const body of [{action:'activity',payload:{state:'current'}},{action:'activity',payload:{actorId:id(11)}},{action:'activity',payload:{},context:{}}])assert.equal((await post(student,body,10)).status,400);
 assert.equal((await post(teacher,{activity:true},10)).status,403);
 assert.equal((await post(teacher,{activity:true},30)).status,403);
 assert.equal((await post(student,{action:'activity',payload:{}},20)).status,403);
 assert.equal((await post(student,{action:'activity',payload:{}},30)).status,403);
 await f.db.query("update profiles set account_status='inactive' where id=$1",[id(10)]);
 assert.equal((await post(student,{action:'activity',payload:{}},10)).status,403);
});

test('teacher activity clears authority denials after identity verification without disguising service failures',async()=>{
 const claims={sub:id(20),session_id:id(420),iss:'https://fixture.invalid/auth/v1',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600};
 const verifiedToken='x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x';
 for(const [message,status,expected] of [
  ['resource_forbidden',403,'workspace_context_unavailable'],
  ['written_context_unavailable',403,'workspace_context_unavailable'],
  ['private service failure',503,'workspace_unavailable'],
 ]){
  const calls=[];
  const admin={auth:{getClaims:async()=>({data:{claims}})},rpc:async(name)=>{
   calls.push(name);assert.equal(name,'service_teacher_assignment_activity');
   return {error:{message,code:'P0001'}};
  }};
  const handler=createTeacherWorkspaceHandler({createAdmin:()=>admin,env:{url:'https://fixture.invalid',key:'fixture-only'},rateBudget:async()=>null});
  const response=await handler(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+verifiedToken},body:JSON.stringify({activity:true})}));
  assert.equal(response.status,status,message);assert.deepEqual(await response.json(),{error:expected});
  assert.deepEqual(calls,['service_teacher_assignment_activity'],'Denials neither return a snapshot nor continue reading');
 }
});

test('a new course submission remains visible when pending work exceeds the old twelve-row page',async t=>{
 const f=await activityFixture(t);let newest;
 for(let n=0;n<21;n++){
  const task=id(8800+n);
  await f.db.query("insert into written_task_versions(id,task_key,version_no,subject_program_id,curriculum_release_id,unit_id,definition,status,reviewed_by,reviewed_at,review_evidence) select $1,$2,1,subject_program_id,curriculum_release_id,unit_id,definition,status,reviewed_by,reviewed_at,review_evidence from written_task_versions where id=$3",[task,'activity-capacity-'+n,id(1000)]);
  const request=body=>f.handleCourseWork(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+token(10),'Content-Type':'application/json'},body:JSON.stringify(body)}));
  const opened=await(await request({action:'open',context:context(0,false),payload:{taskId:task}})).json();
  const response=await request({action:'submit',context:context(0,false),payload:{taskId:task,expectedRevision:opened.work?.revision??0,text:Array(80).fill('synthetic').join(' ')}});assert.equal(response.status,200,await response.clone().text());
  newest=(await response.json()).work.id;
 }
 const activity=await f.activity('teacher');assert.equal(activity.counts.course,21);assert.equal(activity.items.length,20);assert.equal(activity.complete,false);assert.equal(activity.countsComplete,true);
 assert.equal(activity.items[0].id,newest);
});

test('personal teachers receive an explicit unsupported aggregate, including when they have no classes',async t=>{
 const f=await activityFixture(t);
 await f.db.query("insert into profiles(id,role,account_status,display_name) values($1,'teacher','active','Synthetic personal teacher')",[id(22)]);
 await f.db.query('insert into auth.users(id) values($1)',[id(22)]);
 await f.db.query('insert into auth.sessions(id,user_id) values($1,$2)',[id(413),id(22)]);
 const result=await f.activity('teacher',22,413);assert.equal(result.supported,false);assert.equal(result.counts,null);assert.deepEqual(result.items,[]);
});

test('activity links select the exact work and reject malformed response identities',()=>{
 assert.equal(isTeacherWorkspaceRequest({activity:true}),false,'Dashboard nested workspace remains the original contract');
 assert.equal(isTeacherWorkspaceRequest({activity:true,actorId:id(20)}),false);
 const data={version:'assignment-activity-v1',role:'student',supported:true,snapshotAt:new Date().toISOString(),complete:true,counts:{todo:1,feedback:0},items:[{source:'task',kind:'assigned',id:id(900),eventId:'task:'+id(900),title:'Synthetic task',at:new Date().toISOString(),context:context(0,false)}]};
 assert.equal(validActivity(data,'student'),true);
 const q=new URL(activityHref(data.items[0],'student'),'https://fixture.invalid').searchParams;
 assert.equal(q.get('workItem'),id(900));assert.equal(q.get('workEnrollment'),context(0,false).enrollmentId);
 assert.equal(validActivity({...data,items:[{...data.items[0],id:'javascript:alert(1)'}]},'student'),false);
});
