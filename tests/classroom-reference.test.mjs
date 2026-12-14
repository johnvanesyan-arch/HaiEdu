import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classroomNames,teacherClassLabels} from '../supabase/functions/_shared/classroom-reference.mjs';
import {studentTaskFixture,id,context,textDefinition} from './fixtures/teacher-task-student-api.mjs';

test('two namesakes are distinct in the teacher preview, sent list, review queue and submission',async t=>{
  const f=await studentTaskFixture({review:true});
  t.after(()=>f.db.close());
  await f.db.query("update public.profiles set display_name='Նույն Անուն' where id in ($1,$2)",[id(10),id(12)]);
  const call=async(fn,action,payload)=>{
    const {data,error}=await f.admin.rpc('service_teacher_task_'+fn,{
      p_actor:id(20),p_auth:id(420),p_action:action,p_context:context(0,true),p_payload:payload});
    assert.ifError(error);
    return data;
  };
  const {draft}=await call('drafts','create',{requestId:crypto.randomUUID(),definition:textDefinition});
  const preview=()=>call('delivery','preview',{id:draft.id});
  const before=await preview();
  await f.db.exec(readFileSync('supabase/releases/phase-2/01-classroom-reference.sql','utf8'));
  const {roster,rosterFingerprint}=await preview();
  assert.equal(rosterFingerprint,before.rosterFingerprint);
  assert.equal(roster.length,2);
  const pupil=roster.find(r=>r.enrollmentId===id(371));
  const [{students}]=await teacherClassLabels([{assignmentId:context(0,true).assignmentId,
    students:[12,10].map(n=>({id:id(n),displayName:'Նույն Անուն'}))}]);
  assert.equal(students[1].displayName,pupil.studentName);
  assert.equal(students[0].displayName,roster.find(r=>r!==pupil).studentName);
  assert.equal(new Set(roster.map(r=>r.studentName)).size,2);
  for(const r of roster){
    assert.match(r.studentName,/^Նույն Անուն · № [A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
    assert.ok(!('studentId' in r));
  }
  const {delivery}=await call('delivery','assign',{id:draft.id,expectedRevision:draft.revision,
    requestId:crypto.randomUUID(),definition:textDefinition,rosterFingerprint,mode:'selected',enrollmentIds:[id(371)]});
  assert.deepEqual(delivery.recipients,[pupil]);
  const content={kind:'text',text:'Իմ պատասխանը'};
  const initial=await (await f.request('open',{id:delivery.id})).json();
  const saved=await (await f.request('save',{id:delivery.id,expectedRevision:initial.work.revision,content})).json();
  const {receipt}=await (await f.request('submit',{id:delivery.id,expectedRevision:saved.work.revision,content,requestId:crypto.randomUUID()})).json();
  const queue=await call('review','queue',{});
  assert.equal(queue.entries[0].studentName,pupil.studentName);
  const open=await call('review','open',{submissionId:receipt.id});
  assert.equal(open.submission.studentName,pupil.studentName);
});

test('classroom references survive reordering and renaming, stay assignment scoped and require no email',async()=>{
  const rows=[{id:id(10),name:'Անի',email:'unused@example.test'},{id:id(12),name:'   '}];
  const names=await classroomNames(id(351),rows);
  assert.match(names.get(id(12)),/^Աշակերտ · № /);
  assert.doesNotMatch(names.get(id(10)),/@|[a-f0-9]{8}-[a-f0-9]{4}-/i);
  const reversed=await classroomNames(id(351),[rows[1],{...rows[0],name:'Մարի'}]);
  assert.equal(reversed.get(id(10)).replace('Մարի','Անի'),names.get(id(10)));
  assert.notEqual((await classroomNames(id(352),rows)).get(id(10)),names.get(id(10)));
  assert.deepEqual(await teacherClassLabels([{students:rows}]),[{students:rows}]);
});
