import test from 'node:test';
import assert from 'node:assert/strict';
import {validCurriculumWorkItem,validCurriculumWorkReply,curriculumWorkItemMarkup,curriculumWorkDetailMarkup,readExpectedSessionId,readExpectedWritingWork,resumeExactSession} from '../web/curriculum-work.mjs';
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const fingerprint='a'.repeat(64);
const item=()=>({kind:'session',id:id(1),state:'active',mode:'practice',title:'Սկզբնական վարժանք',occurredAt:'2026-12-01T09:00:00Z',revision:null,fingerprint,
 context:{status:'exact',bindingBasis:'session_snapshot',enrollmentId:id(2),schoolId:id(3),academicYearId:id(4),classId:id(5),subjectProgramId:id(6),curriculumReleaseId:id(7),unitId:id(8),unitTitle:'Սկզբնական բաժին',releaseLabel:'Պահպանված ծրագիր',releaseNumber:2},
 progress:{answered:3,planned:8,savedDraftCount:1,wordCount:null},canContinue:true,continueReason:null,hold:null});
const writing=()=>({...item(),kind:'writing',mode:'writing',state:'draft',revision:3,progress:{answered:null,planned:null,savedDraftCount:1,wordCount:12},draftText:'Իմ պահպանված տեքստը <img src=x onerror=alert(1)>',canContinue:false,continueReason:'source_context_unavailable'});
const reply=items=>({version:'curriculum-work-v1',readOnly:true,items,hasMore:false,nextOffset:null});
test('unfinished list validates source identities, authority, exact filters and page boundaries',()=>{
 const i=item(),filter={enrollmentId:id(2),unitId:id(8)};
 assert.equal(validCurriculumWorkReply(reply([i]),{filter}),true);
 for(const change of [d=>d.readOnly=false,d=>d.version='future',d=>d.items[0].context.unitId=id(99),d=>d.items[0].context.enrollmentId=id(99),d=>d.items[0].fingerprint='bad',d=>d.items.push(d.items[0]),d=>d.items[0].revision=1,d=>d.items[0].canContinue='true']){
  const d=reply([item()]);change(d);assert.equal(validCurriculumWorkReply(d,{filter}),false);
 }
 const rows=Array.from({length:25},(_,n)=>({...item(),id:id(n+100)}));
 assert.equal(validCurriculumWorkReply({...reply(rows),hasMore:true,nextOffset:25}),true);
 for(const d of [{...reply([]),hasMore:true,nextOffset:25},{...reply(rows),hasMore:true,nextOffset:50}])assert.equal(validCurriculumWorkReply(d),false);
});
test('blocked or unsupported origins cannot receive a continue action or guessed release label',()=>{
 const i=item();i.canContinue=false;i.continueReason='unsupported_legacy';i.context={status:'unavailable',releaseNumber:9,unitTitle:'guessed current label'};
 assert.equal(validCurriculumWorkItem(i),true);assert.doesNotMatch(curriculumWorkItemMarkup(i),/guessed|տարբերակ 9/);
 assert.doesNotMatch(curriculumWorkDetailMarkup(i),/data-cw-resume/);
 i.canContinue=true;assert.equal(validCurriculumWorkItem(i),false);
});
test('saved writing text stays escaped and visible when blocked; pending review is a separate noneditable status',()=>{
 const i=writing(),html=curriculumWorkDetailMarkup(i);
 assert.match(html,/Իմ պահպանված տեքստը &lt;img/);assert.match(html,/data-cw-record-hold/);
 assert.doesNotMatch(html,/<img|data-cw-resume|ընդհանուր գնահատական/);
 i.state='submitted';i.continueReason='pending_review';
 assert.match(curriculumWorkItemMarkup(i),/Սպասում է ուսուցչի ստուգմանը/);
 assert.doesNotMatch(curriculumWorkDetailMarkup(i),/data-cw-record-hold|data-cw-resume/);
});
test('hold stays observational and stale closed-work receipts never make work resumable or unfinished',()=>{
 const i=writing();i.state='reviewed';i.hold={id:id(20),disposition:'held_unchanged',reason:'Պատճառ <script>private</script>',recordedAt:'2026-12-01T09:00:00Z',fingerprint,revision:2,isStale:true};
 assert.equal(validCurriculumWorkItem(i),true);assert.equal(validCurriculumWorkReply(reply([i])),false);
 assert.equal(validCurriculumWorkReply({version:'curriculum-work-v1',readOnly:true,item:i},{detail:{...i,state:'draft'}}),true);
 const html=curriculumWorkDetailMarkup(i);assert.match(html,/վիճակը փոխվել է/);assert.match(html,/&lt;script/);assert.doesNotMatch(html,/<script|data-cw-record-hold|data-cw-resume/);
});
test('expected session URL rejects duplicate, malformed and nil identities instead of falling back to start',()=>{
 assert.equal(readExpectedSessionId('?action=practice'),undefined);
 assert.equal(readExpectedSessionId('?expectedSessionId='+id(1)),id(1));
 for(const search of ['?expectedSessionId=bad','?expectedSessionId=','?expectedSessionId=00000000-0000-0000-0000-000000000000','?expectedSessionId='+id(1)+'&expectedSessionId='+id(2)])assert.throws(()=>readExpectedSessionId(search),/invalid_expected_session/);
});
test('writing continuation requires exact work/task identity and a bounded revision across navigation',()=>{
 assert.equal(readExpectedWritingWork('?writingTask='+id(10)),undefined);
 const valid='?writingTask='+id(10)+'&expectedWorkId='+id(1)+'&expectedWorkRevision=3';
 assert.deepEqual(readExpectedWritingWork(valid),{id:id(1),revision:3});
 for(const search of [valid+'&expectedWorkRevision=3',valid+'&writingTask='+id(11),valid.replace('=3','=03'),valid.replace('=3','=-1'),valid.replace('=3','=2147483647'),'?expectedWorkId='+id(1),'?expectedWorkRevision=3',valid.replace(id(10),'bad')])assert.throws(()=>readExpectedWritingWork(search),/invalid_expected_work/);
});
test('session detail shows only own saved typed values without schema, field keys or protected response shapes',()=>{
 const i=item();i.responseDrafts=[{sessionItemId:id(25),revision:1,response:{schemaVersion:'haiedu-typed-fields-v1',fields:{PRIVATE_FIELD:'Իմ պատասխան <script>inert</script>'}}},{sessionItemId:id(26),revision:2,response:{schemaVersion:'unknown',fields:{key:'PROTECTED_UNKNOWN'}}}];
 const html=curriculumWorkDetailMarkup(i);assert.match(html,/Իմ պատասխան &lt;script/);assert.doesNotMatch(html,/<script|PRIVATE_FIELD|PROTECTED_UNKNOWN|haiedu-typed-fields|sessionItemId|76000000/);
});
test('exact session resume reads its latest snapshot then resumes only the same original identity',async()=>{
 const i=item(),calls=[];
 const result=await resumeExactSession(async body=>{calls.push(body);return body.action==='detail'?{version:'curriculum-work-v1',readOnly:true,item:i}:{version:'curriculum-work-v1',readOnly:true,kind:i.kind,id:i.id,session:{id:i.id,mode:i.mode,status:'active'},item:i};},{id:i.id,context:i.context,mode:i.mode});
 assert.equal(result.session.id,i.id);assert.deepEqual(calls,[{action:'detail',payload:{kind:'session',id:i.id}},{action:'resume',payload:{kind:'session',id:i.id,expectedFingerprint:fingerprint,expectedRevision:null}}]);
});
test('stale, foreign, completed and changed-mode resumes fail closed without allocating replacements',async()=>{
 for(const mutation of [i=>i.id=id(99),i=>i.context.schoolId=id(99),i=>i.context.curriculumReleaseId=id(99),i=>{i.state='completed';i.canContinue=false;},i=>i.mode='diagnostic']){
  const original=item(),changed=item(),calls=[];mutation(changed);
  await assert.rejects(resumeExactSession(async body=>{calls.push(body);return{version:'curriculum-work-v1',readOnly:true,item:changed};},{id:original.id,context:original.context,mode:original.mode}),/curriculum_resume_unavailable/);
  assert.deepEqual(calls.map(c=>c.action),['detail']);
 }
 const i=item(),calls=[];
 await assert.rejects(resumeExactSession(async body=>{calls.push(body);if(body.action==='detail')return{version:'curriculum-work-v1',readOnly:true,item:i};throw Error('curriculum_work_conflict');},{id:i.id,context:i.context,mode:i.mode}),/curriculum_work_conflict/);
 assert.deepEqual(calls.map(c=>c.action),['detail','resume']);
});
