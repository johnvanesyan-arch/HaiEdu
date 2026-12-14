// Exercise the same student requests as the player. No progress or readiness
// records are inserted directly. Only this test helper accesses the example keys.
import assert from 'node:assert/strict';
import {EXACT_NUMBER_VERSION} from '../../supabase/functions/_shared/exact-number.mjs';
import {TYPED_FIELDS_VERSION} from '../../supabase/functions/_shared/typed-fields.mjs';

export async function call(f,name,payload){
  const {status,body}=await f.call(name,payload);
  assert.equal(status,200,name+' '+(body.error??status));
  return body;
}
export const dashboard=(f,c)=>call(f,'get-student-dashboard',c.selection);
export const launch=(f,c,mode,targetSkillId)=>f.call('start-learning-session',{...c.selection,mode,targetSkillId});

export async function start(f,c,mode,targetSkillId){
  const {session}=await call(f,'start-learning-session',{...c.selection,mode,targetSkillId});
  assert.equal(session.mode,mode);
  assert.equal(session.planned_item_count,c.policies[mode].plannedQuestionCount);
  return session;
}
export function answer(q,item,correct){
  if(q.choices){
    const option=item.options.find(o=>o.content_hy===q.choices[correct?0:1]);
    return {value:option.option_key};
  }
  if(q.exact!==undefined)return {schemaVersion:EXACT_NUMBER_VERSION,value:correct?q.exact:'987654321'};
  return {schemaVersion:TYPED_FIELDS_VERSION,fields:{answer:correct?q.accepted[0]:'այլ'}};
}

export async function finish(f,c,session,decide=()=>true){
  const items=[];
  let result;
  const {mode,id:sessionId}=session;
  const submit=mode==='mastery_check'?'submit-mastery-answer':'submit-answer';
  for(let i=0;i<=session.planned_item_count;i++){
    const body=await call(f,'get-session-item',{sessionId});
    if(body.complete){
      if(mode!=='practice')assert.equal(items.length,session.planned_item_count);
      return {session,items,result};
    }
    const {item,sessionItemId}=body;
    const q=c.questions.get(item.id);
    assert.equal(q.prompt,item.promptHy);
    assert.equal(q.skillId,body.skill.id);
    if(mode==='chapter_review')assert.ok(q.review);
    else assert.equal(q.mode,mode);
    if(q.formId){
      assert.equal(q.formId,session.metadata.assessmentFormId);
      assert.equal(body.remediation.available,false);
    }
    const correct=await decide(q,body,i);
    const payload={sessionId,sessionItemId,itemId:item.id,response:answer(q,item,correct)};
    if(!q.choices)payload.draftRevision=0;
    result=await call(f,submit,payload);
    if(q.formId)assert.equal(result.revealCorrect,false);
    else assert.equal(result.grading.correct,correct);
    items.push(q);
  }
  assert.fail('Exceeded session length');
}

export async function complete(f,c,mode,decide,targetSkillId){
  return finish(f,c,await start(f,c,mode,targetSkillId),decide);
}

export async function prepare(f,c,baselineCorrect=true){
  const initial=await complete(f,c,'diagnostic',()=>baselineCorrect);
  const practice=[];
  for(const s of c.skills.filter(s=>s.required)){
    const run=await complete(f,c,'practice',undefined,s.id);
    assert.ok(run.items.every(item=>item.skillId===s.id));
    practice.push(run);
  }
  const ready=await dashboard(f,c);
  assert.ok(ready.skills.filter(s=>s.requiredForReadiness).every(s=>s.ready));
  return {initial,practice,ready};
}
