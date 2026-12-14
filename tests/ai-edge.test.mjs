// Real school-year handler and PGlite RPC calls. Auth and the model are local
// simulations. Public answers, attempts and curricula must never be rewritten.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {yearEdge,endpoint} from './fixtures/year-edge.mjs';
import {intervene,interventionScope as scope} from './fixtures/interventions.mjs';
import {aiSchool,practice} from './fixtures/ai25.mjs';

const flags={analyticsMode:'rehearsal-v1',interventionMode:'rehearsal-v1',aiMode:'simulation-v1'};
const body=(command,schoolId=id(1),action='assistant')=>({schoolId,action,command});
const generate=(task,fields)=>({op:'generate',task,requestId:randomUUID(),...fields});
const advice=(task,fields={})=>generate(task,{...scope,...fields});
const drafts={op:'drafts',...scope};
const author=()=>advice('author',{skillId:id(781)});
const review=(draft,decision,text='')=>({
  ...scope,op:'review',requestId:randomUUID(),decision,text,
  reason:'Ստուգել եմ նյութը։',draftId:draft.id,revision:draft.revision,
});
const noIdentifiers=/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|TEST-40|Լիլիթ|Սամվել|Ավետիսյան|Քանի՞ ամբողջ|4\/4|6\/3|Անձնական|internal_database_detail/i;

async function check(api,payload,status=200,code){
  const response=await api.send(endpoint,payload);
  const result=await response.json();
  assert.equal(response.status,status,JSON.stringify([payload.command?.task,payload.command?.op,result.error]));
  if(code!=='rate_budget_session_inactive')assert.equal(result.status,status);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(api.messages,[]);
  if(status===200)return result.data;
  if(code)assert.equal(result.error,code);
  assert.equal(result.data,undefined);
  assert.doesNotMatch(JSON.stringify(result),noIdentifiers);
}
function safe(data,task){
  const fields=['remaining','simulated','task','text'];
  if(task==='author')fields.push('draft');
  assert.deepEqual(Object.keys(data).sort(),fields.sort());
  assert.equal(data.task,task);
  assert.equal(data.simulated,true);
  assert.ok(Number.isInteger(data.remaining)&&data.remaining>=0);
  assert.match(data.text,/[Ա-Ֆա-ֆ]/u);
  assert.doesNotMatch(data.text,noIdentifiers);
  assert.ok(data.text.length<=1400);
}

test('bounded assistance goes through verified roles, real scoped evidence and the durable ledger',async t=>{
  const school=await aiSchool();
  t.after(()=>school.close());
  const {db}=school;
  const as=(n,settings={})=>yearEdge(db,n,{...flags,...settings});
  const teacher=as(13),learner=as(2501);
  const post=(edge,c,...rest)=>check(edge,body(c),...rest);
  const count=async actor=>(await db.query('select count(*)::int n from private.ai_requests_25 where actor_id=$1',[id(actor)])).rows[0].n;
  const board=body({op:'board',...scope},id(1),'intervention');
  const inbox=body({op:'inbox'},id(1),'intervention');
  const completed=await practice(db,{submitted:true,title:'Անձնական վարժանք'});
  const active=await practice(db);
  const {planId}=completed;
  const hint=generate('hint',{planId});
  const explanation=generate('explanation',{planId});
  const evidence=async()=>{
    const values=[];
    for(const table of ['public.attempts','public.learning_sessions','public.learning_session_items',
      'public.student_item_exposure_events','public.mastery_check_attempts','public.items',
      'public.item_versions','public.curriculum_releases','public.curriculum_release_skills','public.assessment_blueprint_items',
      'public.skill_remediation_guides','public.remediation_guide_authoring_versions',
      'private.intervention_plans_245','private.intervention_results_245','private.intervention_events_245']){
      const {rows}=await db.query('select md5(string_agg(to_jsonb(r)::text,chr(10) order by to_jsonb(r)::text)) digest from '+table+' r');
      values.push([table,rows[0].digest]);
    }
    return values;
  };
  const original=await evidence();

  await t.test('only the exact local opt-in exposes controls and the original roles still work without it',async()=>{
    for(const aiMode of ['off','true','simulation-v2','live']){
      const off=as(13,{aiMode});
      await post(off,advice('summary'),503);
      assert.equal((await check(off,board)).aiAvailable,undefined);
      assert.ok(!off.calls.some(c=>c.startsWith('service_ai_')));
    }
    assert.equal((await check(as(2501,{aiMode:'off'}),inbox)).aiAvailable,undefined);
    assert.equal((await check(teacher,board)).aiAvailable,true);
    assert.equal((await check(learner,inbox)).aiAvailable,true);
    assert.equal(await count(13),0);
    assert.equal(await count(2501),0);
    for(const setting of [{mode:'off'},{interventionMode:'off'},{analyticsMode:'off'}])
      await post(as(13,setting),advice('summary'),503);
    await post(as(2501,{interventionMode:'off'}),hint,503);
  });

  await t.test('roles and strict request shapes reject prompts, impersonation and supplied evidence before generation',async()=>{
    const before=teacher.calls.length;
    for(const c of [null,[],{...advice('summary'),prompt:'Անձնական'},advice('grade'),
      {...advice('summary'),requestId:undefined},advice('feedback'),advice('author',{skillId:12}),
      {...drafts,offset:-1},{...drafts,offset:10001},{op:'publish',...scope}])
      await post(teacher,c,400);
    await check(teacher,{...body(advice('summary')),actorId:id(11)},400);
    await check(teacher,body(advice('summary'),null),400);
    for(const extra of [{learnerId:id(2502)},{score:1},{answers:[]},{model:'custom'},{provider:'external'}])
      await post(learner,{...hint,...extra},400);
    await post(teacher,hint,403);
    for(const c of [advice('summary'),author(),drafts])await post(learner,c,403);
    await post(as(11),advice('summary'),403);
    assert.ok(!teacher.calls.slice(before).some(c=>c.startsWith('service_ai_')));
    assert.equal(await count(13),0);
  });

  await t.test('no help during work, no coaching for peers and no signal invented for a missing group',async()=>{
    await post(learner,generate('hint',{planId:active.planId}),403);
    await post(teacher,advice('feedback',{planId:active.planId}),403);
    await post(as(2502),explanation,403);
    await post(as(14),advice('summary'),403);
    await check(teacher,body(advice('summary'),id(2)),403);
    await post(teacher,advice('summary',{yearId:id(30)}),403);
    await post(teacher,advice('author',{skillId:id(9999)}),403);
    await post(as(13,{session:114}),advice('summary'),403,'rate_budget_session_inactive');
    await db.exec("update public.attempts set hint_used=true where skill_id='"+id(783)+"'");
    try{
      await post(teacher,advice('remediation',{skillId:id(783)}),409);
    }finally{
      await db.exec("update public.attempts set hint_used=false where skill_id='"+id(783)+"'");
    }
    assert.equal(await count(13),0);
    assert.equal(await count(2501),0);
  });

  await t.test('simulated assistance has distinct bounded outputs and replays do not consume a second allowance',async()=>{
    const outputs=new Set();
    for(const [api,c] of [[learner,hint],[learner,explanation],[teacher,advice('summary')],
      [teacher,advice('remediation',{skillId:id(783)})],[teacher,advice('feedback',{planId})]]){
      const data=await post(api,c);
      safe(data,c.task);
      outputs.add(data.text);
      assert.deepEqual(await post(api,c),data);
    }
    assert.equal(outputs.size,5);
    await post(learner,{...hint,task:'explanation'},409);
    assert.equal(await count(2501),2);
    assert.equal(await count(13),3);
  });

  await t.test('draft changes require a teacher, an explanation and the current revision, with no publication action',async()=>{
    const request=author();
    const data=await post(teacher,request);
    safe(data,'author');
    const {draft}=data;
    assert.equal(draft.status,'pending');
    assert.equal(draft.original,data.text);
    assert.equal(draft.text,draft.original);
    assert.deepEqual((await post(teacher,request)).draft,draft);
    assert.equal((await post(teacher,drafts)).drafts.length,1);
    assert.deepEqual((await post(teacher,{...drafts,offset:20})).drafts,[]);
    const text='Խմբով քննարկեք խնդիրը և նկարեք ձեր լուծումը։';
    const edit=review(draft,'edit',text);
    await post(learner,edit,403);
    await post(as(14),edit,403);
    await post(teacher,{...edit,reason:''},400);
    await post(teacher,{...edit,decision:'publish'},400);
    const {draft:edited}=await post(teacher,edit);
    assert.equal(edited.status,'pending');
    assert.equal(edited.original,draft.original);
    assert.equal(edited.text,text);
    assert.equal(edited.revision,draft.revision+1);
    assert.deepEqual((await post(teacher,edit)).draft,edited);
    await post(teacher,review(draft,'keep'),409);
    const {draft:kept}=await post(teacher,review(edited,'keep'));
    assert.equal(kept.status,'kept');
    assert.equal(kept.text,text);
    await post(teacher,review(kept,'reject'),409);
    const second=await post(teacher,author());
    assert.equal((await post(teacher,review(second.draft,'reject'))).draft.status,'rejected');
    assert.deepEqual((await post(teacher,drafts)).drafts.map(r=>r.status).sort(),['kept','rejected']);
    assert.equal(await count(13),5);
    assert.deepEqual(await evidence(),original);
  });

  await t.test('an oversized simulation input closes the reservation, retains no text and creates no draft',async()=>{
    const args=[id(381),id(781)];
    const key=' where curriculum_release_id=$1 and skill_id=$2';
    const {rows:[originalSkill]}=await db.query('select name_hy_snapshot from curriculum_release_skills'+key,args);
    const setName=name=>db.query('update curriculum_release_skills set name_hy_snapshot=$3'+key,[...args,name]);
    const request=author();
    await setName('Ա'.repeat(201));
    try{
      await post(teacher,request,503);
      const {rows}=await db.query('select state,response from private.ai_requests_25 where request_id=$1',[request.requestId]);
      assert.deepEqual(rows,[{state:'failed',response:null}]);
      await post(teacher,request,409);
    }finally{await setName(originalSkill.name_hy_snapshot)}
    assert.equal(await count(13),6);
    assert.equal((await post(teacher,drafts)).drafts.length,2);
    assert.deepEqual(await evidence(),original);
  });

  await t.test('admission, outage and post-revocation errors expose no evidence and respect prior work',async()=>{
    await post(as(13,{fail:'service_ai_ledger_25'}),author(),503);
    await post(as(2501,{fail:'service_ai_context_25'}),hint,503);
    await db.exec('update private.ai_policy_25 set actor_calls=2');
    await post(learner,generate('hint',{planId}),429,'ai_budget_exhausted');
    assert.equal((await post(learner,hint)).simulated,true);
    assert.equal(await count(2501),2);
    assert.deepEqual(await evidence(),original);
    await intervene(db,13,{...scope,op:'cancel',planId,revision:3,reason:'Հետաձգված է։',requestId:randomUUID()});
    await post(learner,hint,403);
    assert.equal(await count(2501),2);
  });
});
