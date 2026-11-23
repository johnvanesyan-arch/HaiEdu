import test from 'node:test';
import assert from 'node:assert/strict';
import {describeWorkItem} from '../web/student-work-list.mjs';

const scope={context:{enrollmentId:'enrollment-a'},subjectNameHy:'Առարկա',className:'7Ա',unitTitleHy:'Թեմա',teacherName:'Ուսուցիչ Ա'};
const explanation='Բացեք նյութը և հետևեք ուսուցչի հրահանգներին։ Նյութի բացումը կամ ներբեռնումը կատարված աշխատանք չի գրանցում։';

test('combined work distinguishes matching subject/classes by available school and year without changing enrollment identity',()=>{
 const first=describeWorkItem({source:'task',row:{...scope,schoolName:'Դպրոց Ա',academicYearLabel:'2026–2027',state:'draft'}});
 const other=describeWorkItem({source:'task',row:{...scope,context:{enrollmentId:'enrollment-b'},schoolName:'Դպրոց Բ',academicYearLabel:'2027–2028',state:'draft'}});
 assert.equal(first.course.key,'enrollment-a');assert.equal(other.course.key,'enrollment-b');
 assert.equal(first.course.label,'Առարկա · 7Ա · Դպրոց Ա · 2026–2027');
 assert.equal(other.course.label,'Առարկա · 7Ա · Դպրոց Բ · 2027–2028');
 assert.equal(first.scope,'Առարկա · 7Ա · Թեմա · Դպրոց Ա · 2026–2027');
 assert.equal(first.teacher,'Ուսուցիչ Ա');assert.equal(first.bucket,'todo');
 assert.equal(describeWorkItem({source:'task',row:scope}).scope,'Առարկա · 7Ա · Թեմա','Missing school/year are not invented');
});

test('available PDF and link materials explain opening without becoming submissions; cancellation remains separate',()=>{
 for(const format of ['pdf','link']){
  const row={...scope,status:'assigned',available:true,material:{definition:{format,title:'Նյութ'}}};
  const active=describeWorkItem({source:'material',row});
  assert.equal(active.materialExplanation,explanation);assert.equal(active.bucket,'todo');
  assert.equal(active.action,format==='pdf'?'Ներբեռնել PDF':'Բացել նյութը');
  assert.equal(active.note,null);
  const canceled=describeWorkItem({source:'material',row:{...row,status:'canceled',cancelReason:'Փոխարինված է'}},true);
  assert.equal(canceled.note,'Փոխարինված է');assert.equal(canceled.materialExplanation,null);
  assert.equal(canceled.action,null);assert.equal(canceled.bucket,null);
  assert.equal(describeWorkItem({source:'material',row:{...row,available:false}}).materialExplanation,null);
 }
});
