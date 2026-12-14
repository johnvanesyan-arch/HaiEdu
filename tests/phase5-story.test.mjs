import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openStory,readReports} from '../local/grade7/story.mjs';
import {presentationPage} from '../local/grade7/presentation.mjs';
import {call,start} from './fixtures/phase45-journey.mjs';

function checkInitial({teacher,school}) {
  assert.deepEqual(school,{
    students:1,attemptedContexts:2,passedContexts:0,passRate:0,
    completedReviews:1,qualifyingReviews:1
  });
  assert.deepEqual(teacher.map(t=>[t.slug,t.correct,t.total,t.percent,t.passed,t.attempts,t.active]),[
    ['algebra',12,14,86,false,1,{mode:'mastery_check',answered:13,total:14}],
    ['armenian',10,12,83,false,1,{mode:'chapter_review',answered:0,total:12}]
  ]);
  for(const row of teacher){
    assert.equal(row.groups.length,row.total/2);
    assert.equal(row.groups.filter(group=>group.correct===0).length,1);
    assert.ok(row.groups.every(group=>group.total===2));
    assert.equal(row.groups.reduce((sum,group)=>sum+group.correct,0),row.correct);
  }
  assert.doesNotMatch(JSON.stringify({teacher,school}),
    /[a-f0-9]{8}-[a-f0-9]{4}-|7⁴|displayName|prompt|presenterNote|answerKey|option_key|sessionId/i);
}

test('The local presentation resumes two real sessions and updates teacher and school totals after the final answer',async t=>{
  const f=await openStory();
  t.after(()=>f.close());
  const [algebra,armenian]=f.courses;
  // Progress has a receipt for each answer, including the thirteen on the retry.
  const submitted=f.calls.filter(r=>['submit-answer','submit-mastery-answer'].includes(r.name));
  assert.equal(submitted.length,105);
  assert.equal(new Set(submitted.map(r=>r.body.sessionItemId)).size,submitted.length);
  const before=await readReports(f);
  checkInitial(before);

  const review=await start(f,armenian,'chapter_review');
  const first=await call(f,'get-session-item',{sessionId:review.id});
  assert.equal(first.session.position,1);
  assert.ok(first.remediation.available);
  const help=await call(f,'get-remediation-help',{sessionId:review.id,sessionItemId:first.sessionItemId,
    hintState:{level:0,afterAnswer:false}});
  assert.equal(help.contentHy,armenian.questions.get(first.item.id).hint);
  assert.equal(help.postAnswer,false);

  const retry=await start(f,algebra,'mastery_check');
  assert.equal(retry.metadata.assessmentFormId,algebra.forms.mastery_check[1]);
  const last=await call(f,'get-session-item',{sessionId:retry.id});
  assert.equal(last.session.position,14);
  assert.equal(last.session.correct,null);
  assert.equal(last.remediation.available,false);
  assert.match(f.presenterNote,/«7⁴»/u);
  const match=last.item.options.filter(o=>f.presenterNote.includes('«'+o.content_hy+'»'));
  assert.equal(match.length,1);
  const submittedLast=await call(f,'submit-mastery-answer',{
    sessionId:retry.id,itemId:last.item.id,sessionItemId:last.sessionItemId,response:{value:match[0].option_key}
  });
  assert.equal(submittedLast.finalResult.passed,true);
  const after=await readReports(f);
  assert.deepEqual(after.school,{...before.school,passedContexts:1,passRate:50});
  const [updated,unchanged]=after.teacher;
  assert.equal(updated.correct,14);
  assert.equal(updated.attempts,2);
  assert.equal(updated.percent,100);
  assert.ok(updated.passed&&updated.groups.every(group=>group.correct===2));
  assert.equal(updated.active,null);
  assert.deepEqual(unchanged,before.teacher[1]);
  assert.deepEqual(await readReports(f),after);
  assert.deepEqual(f.logs,[]);
});

test('Starting again restores the initial rehearsal and report access requires both course selections',async t=>{
  const f=await openStory();
  t.after(()=>f.close());
  checkInitial(await readReports(f));
  const {contexts}=await call(f,'get-student-classes');
  const unrelated=contexts.filter(c=>c.unitId!==f.courses[0].selection.unitId);
  await assert.rejects(readReports({...f,call:async()=>({status:200,body:{contexts:unrelated}})}),
    /enrollment is unavailable/);
});

test('A new Practice session after the retry has its own label and resume link',()=>{
  const course={slug:'algebra',name:'Հանրահաշիվ',title:'Գլուխ 1',href:'/course.html?chapter=1'};
  const render=mode=>presentationPage('/',[course],{
    teacher:[{...course,passed:true,active:{mode,answered:1,total:3}}]
  },'tokens.css');
  const html=render('practice');
  assert.match(html,/Վարժանք · 1\/3 պատասխան/);
  assert.match(html,/&amp;action=practice">Շարունակել վարժանքը/);
  assert.doesNotMatch(html,/Յուրացման ստուգում/);
  assert.doesNotMatch(render('unrecognized'),/action=|Ստուգարքն անցած է/);
});
