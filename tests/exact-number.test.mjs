import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeExactNumber,validateExactNumberDefinition,validateExactNumberKey,validateExactNumberResponse,gradeExactNumber} from '../supabase/functions/_shared/exact-number.mjs';
import {readAssessmentPolicy} from '../supabase/functions/_shared/assessment-policy.mjs';
import {routeGovernedLearning} from '../supabase/functions/_shared/governed-learning-runtime.mjs';
import {compile} from './fixtures/learning-acceptance.mjs';
import {database,configureExactNumber,configure,makeReady,finish,blueprintId,definition,key,response,launch,operation,id,dashboard,scopes} from './fixtures/exact-number-db.mjs';

test('exact rational arithmetic agrees in JS and PostgreSQL without Number collisions or expression evaluation',async()=>{
  assert.equal(readFileSync('web/exact-number-contract.mjs','utf8'),readFileSync('supabase/functions/_shared/exact-number.mjs','utf8'));
  const db=await database();try {
    const cases=[['1/2','1','2'],['2/4','1','2'],['0.5','1','2'],['0,50','1','2'],['−2/-4','1','2'],['-0,50','-1','2'],['0/-12','0','1'],['+001','1','1'],[' 1 000 / -2 ','-500','1'],['1\u00a0000\u202f000,25','4000001','4'],['9007199254740993','9007199254740993','1'],['9'.repeat(128),'9'.repeat(128),'1'],['0.'+'0'.repeat(125)+'1','1','1'+'0'.repeat(126)]];
    for(const [value,numerator,denominator] of cases) {
      const canonical={numerator,denominator};assert.deepEqual(normalizeExactNumber(value),canonical,value);
      const actual=(await db.query('select private.normalize_exact_number($1) result',[value])).rows[0].result;
      assert.deepEqual(actual,canonical,value);
    }
    const invalid=[['','empty'],['   ','empty'],['1/0','zero_denominator'],['1/−0','zero_denominator'],['1 2','malformed'],['1 00','malformed'],['1,2.3','malformed'],['1 1/2','malformed'],['1e3','malformed'],['2^3','malformed'],['1+2','malformed'],['NaN','malformed'],['Infinity','malformed'],['.5','malformed'],['1.','malformed'],['1//2','malformed'],['1\n','malformed'],['1\t000','malformed'],['９','malformed'],['9'.repeat(129),'too_many_digits'],['x'.repeat(161),'too_long']];
    for(const [value,reason] of invalid) {
      const error=new RegExp(`^exact_number_response_${reason}$`);
      assert.throws(()=>normalizeExactNumber(value),{message:error},JSON.stringify(value));
      await assert.rejects(db.query('select private.normalize_exact_number($1)',[value]),{message:error});
    }
    const largeKey=response('9007199254740993');
    assert.equal(gradeExactNumber(definition,largeKey,response('9007199254740992')).score,0);
    assert.equal((await db.query('select private.grade_exact_number($1,$2,$3) result',[definition,largeKey,response('9007199254740992')].map(JSON.stringify))).rows[0].result.score,0);
    validateExactNumberKey(definition,key);
    for(const bad of [{...definition,maxLength:0},{...definition,maxLength:161},{...definition,maxLength:1.5},{...definition,label:''},{...definition,label:'\u00a0\u202f\ufeff'},{...definition,locale:'hy_AM'},{...definition,locale:'hy\n'},{...definition,tolerance:0}]) {
      assert.throws(()=>validateExactNumberDefinition(bad),/exact_number_contract_invalid/);
      await assert.rejects(db.query('select private.validate_exact_number_definition($1)',[bad].map(JSON.stringify)),/exact_number_contract_invalid/);
    }
    for(const bad of [response('1/0'),{...key,tolerance:0},response('2^3')]) {
      assert.throws(()=>validateExactNumberKey(definition,bad),/exact_number_contract_invalid/);
      await assert.rejects(db.query('select private.validate_exact_number_key($1,$2)',[definition,bad].map(JSON.stringify)),/exact_number_contract_invalid/);
    }
    validateExactNumberResponse(definition,response('-'),{draft:true});
    assert.throws(()=>validateExactNumberResponse(definition,{...response(),score:1}),/exact_number_response_invalid/);
  } finally {await db.close();}
});

test('server drafts resume incomplete raw input; invalid submission saves no attempt; equivalent answers replay immutably',async()=>{
  const db=await database();try {
    await configureExactNumber(db);const start=await launch(db),session=start.session.id;
    const served=await operation(db,session,'serve');
    assert.deepEqual(served.item.responseDefinition,definition);assert.deepEqual(served.item.options,[]);
    assert.equal(JSON.stringify(served).includes('answerKey'),false);assert.equal(JSON.stringify(served).includes('numerator'),false);assert.equal(JSON.stringify(served).includes('"1/2"'),false);
    const payload={sessionItemId:served.sessionItemId,itemId:served.item.id,response:response('-'),draftRevision:0};
    assert.equal((await operation(db,session,'draft',payload)).draftRevision,1);
    assert.equal((await launch(db)).session.id,session);
    const resumed=await operation(db,session,'serve');assert.equal(resumed.responseDraft.value,'-');assert.equal(resumed.draftRevision,1);
    for(const [value,error] of [['','empty'],['1/0','zero_denominator'],['2^3','malformed']]) {
      await assert.rejects(operation(db,session,'answer',{...payload,response:response(value),draftRevision:1}),new RegExp(`exact_number_response_${error}`));
      assert.equal((await db.query('select count(*)::integer n from attempts where learning_session_id=$1',[session])).rows[0].n,0);
      assert.equal((await operation(db,session,'serve')).responseDraft.value,'-');
    }
    await assert.rejects(operation(db,session,'draft',{...payload,response:response('0,5')}),/response_draft_conflict/);
    await assert.rejects(operation(db,session,'serve',{}, {student:id(11)}),/learning_context_unavailable/);
    await assert.rejects(operation(db,session,'serve',{}, {auth:id(402)}),/learning_context_unavailable/);
    await assert.rejects(launch(db,0,'diagnostic',{enrollment:id(scopes[2].enrollment)}),/learning_context_unavailable/);
    await assert.rejects(db.query('select service_record_session_answer_atomic($1,$2,$3,$4,$5,$6,$7,1,true,null,false,100,now())',[id(10),session,served.sessionItemId,served.item.id,served.skill.id,JSON.stringify(response('3/4')),JSON.stringify({schemaVersion:definition.schemaVersion,numerator:'3',denominator:'4'})]),/exact_number_scoring_mismatch/);
    assert.equal((await db.query('select count(*)::integer n from attempts where learning_session_id=$1',[session])).rows[0].n,0);
    const submitted={...payload,response:response(' 2/4 '),draftRevision:1};
    const first=await operation(db,session,'answer',submitted);assert.equal(first.revealCorrect,false);
    const attempt=(await db.query('select response,normalized_response,score from attempts where id=$1',[first.attemptId])).rows[0];
    assert.deepEqual(attempt.response,response(' 2/4 '));assert.deepEqual(attempt.normalized_response,{schemaVersion:definition.schemaVersion,numerator:'1',denominator:'2'});assert.equal(Number(attempt.score),1);
    await assert.rejects(db.query('update attempts set score=0,correct=false where id=$1',[first.attemptId]),/exact_number_attempt_immutable/);
    await assert.rejects(db.query('update attempts set response=$2 where id=$1',[first.attemptId,JSON.stringify(response('17'))]),/exact_number_attempt_immutable/);
    assert.equal((await db.query('select count(*)::integer n from learning_response_drafts where session_item_id=$1',[served.sessionItemId])).rows[0].n,0);
    const replay=await operation(db,session,'answer',submitted);assert.deepEqual({...replay,replayed:false},{...first,replayed:false});
    await assert.rejects(operation(db,session,'answer',{...submitted,response:response('0.5')}),/answer_response_conflict/);
    while(true) {
      const item=await operation(db,session,'serve');if(item.complete)break;
      await operation(db,session,'answer',{sessionItemId:item.sessionItemId,itemId:item.item.id,response:response('0,5'),draftRevision:0});
    }
    const before=await dashboard(db);assert.equal(before.baseline.assessmentResult.schemaVersion,'haiedu-assessment-result-v3');assert.equal(before.baseline.assessmentResult.overallScore.percent,100);
    await db.query('update item_answer_keys set answer=$2 where item_id=$1',[served.item.id,JSON.stringify(response('17'))]);
    const replayAfter=await operation(db,session,'answer',submitted);assert.deepEqual(replayAfter,replay);
    assert.deepEqual((await dashboard(db)).baseline.assessmentResult,before.baseline.assessmentResult);
    await assert.rejects(db.query("update learning_sessions set metadata='{}' where id=$1",[session]),/(diagnostic_baseline_immutable|governed_session_identity_immutable)/);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from learning_response_drafts'),/permission denied/);
    await assert.rejects(db.query('select private.normalize_exact_number($1)',['1']),/permission denied/);
    await db.exec('reset role');
  } finally {await db.close();}
});

test('v5 explicitly declares exact capability; old, mismatched and incompatible policies cannot admit it',async()=>{
  const db=await database();try {
    const policy=await configureExactNumber(db,2);
    const scope={subjectProgramId:policy.subjectProgramId,curriculumReleaseId:policy.curriculumReleaseId,unitId:policy.unitId,mode:policy.mode};
    assert.deepEqual(readAssessmentPolicy({assessmentPolicy:policy},scope),policy);
    for(const version of [1,2,3,4]) assert.throws(()=>readAssessmentPolicy({assessmentPolicy:{...policy,schemaVersion:`haiedu-assessment-policy-v${version}`}},scope),/assessment_policy_invalid/);
    for(const mutate of [p=>delete p.responseCapabilities.exact_number,p=>p.responseCapabilities.exact_number='future',p=>p.curriculumReleaseId=id(scopes[0].release)]) {
      const bad=structuredClone(policy);mutate(bad);assert.throws(()=>readAssessmentPolicy({assessmentPolicy:bad},scope),/assessment_policy_invalid/);
    }
    const wrongModel=structuredClone(policy);wrongModel.policyKey='unregistered-model-contract';
    await db.query("update assessment_blueprints set configuration_snapshot=jsonb_set(configuration_snapshot,'{assessmentPolicy}',$2) where id=$1",[blueprintId(2,'diagnostic'),JSON.stringify(wrongModel)]);
    await assert.rejects(launch(db,2),/assessment_policy_model_incompatible/);
    for(const version of [1,2,3,4]) {
      await db.query("update assessment_blueprints set configuration_snapshot=jsonb_set(configuration_snapshot,'{assessmentPolicy}',$2) where id=$1",[blueprintId(2,'diagnostic'),JSON.stringify({...policy,schemaVersion:`haiedu-assessment-policy-v${version}`})]);
      await assert.rejects(launch(db,2),/(assessment_policy_invalid|audio_policy_unavailable)/);
    }
    assert.equal((await db.query('select count(*)::integer n from learning_sessions')).rows[0].n,0);
    await configure(db,1,'diagnostic');const frozen=await launch(db,1);
    await configureExactNumber(db,1,'diagnostic');
    await assert.rejects(db.query('select service_bind_assessment_policy($1)',[blueprintId(1,'diagnostic')]),/assessment_policy_snapshot_conflict/);
    await assert.rejects(operation(db,frozen.session.id,'serve'),/learning_context_unavailable/);
    assert.equal((await db.query('select count(*)::integer n from attempts')).rows[0].n,0);
  } finally {await db.close();}
});

test('v5 mastery uses declared scored scope, readiness and immutable normalized reports',async()=>{
  const db=await database();try {
    await configure(db,0,'diagnostic');const baseline=await launch(db);await finish(db,baseline.session.id);
    const policy=await configureExactNumber(db,0,'mastery_check');await makeReady(db,policy.readinessSkillIds);
    const start=await launch(db,0,'mastery_check');let last;
    while(true) {
      const item=await operation(db,start.session.id,'serve');if(item.complete)break;
      const skill=(await db.query('select skill_id from items where id=$1',[item.item.id])).rows[0].skill_id;
      last=await operation(db,start.session.id,'answer',{sessionItemId:item.sessionItemId,itemId:item.item.id,response:response(policy.scoredSkillIds.includes(skill)?'2/4':'3/4'),draftRevision:0,expectedMode:'mastery_check'});
    }
    assert.equal(last.finalResult.passed,true);assert.equal(last.finalResult.score.percent,100);assert.ok(last.finalResult.overallScore.percent<100);
    const history=(await dashboard(db)).history.find(s=>s.id===start.session.id);assert.equal(history.assessmentResult.passed,true);assert.equal(history.percent,100);
    const old=(await db.query('select metadata from learning_sessions where id=$1',[start.session.id])).rows[0].metadata;
    await db.query("update assessment_blueprints set configuration_snapshot='{}' where id=$1",[blueprintId(0,'mastery_check')]);
    assert.deepEqual((await db.query('select metadata from learning_sessions where id=$1',[start.session.id])).rows[0].metadata,old);
  } finally {await db.close();}
});

test('governed Edge returns actionable exact validation errors without revealing SQL details or routing legacy answers',async()=>{
  const token=`e30.${btoa(JSON.stringify({session_id:id(401)}))}.signature`;
  const request = body => new Request('http://fixture.test',{method:'POST',body:JSON.stringify(body)});
  const payload={sessionId:id(801),sessionItemId:id(802),itemId:id(701),response:response('1/0'),draftRevision:0};
  const admin={from:()=>({select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:{assessment_policy_binding_id:id(803)}})})})})}),rpc:async()=>({error:{message:'exact_number_response_zero_denominator',code:'P0001'}})};
  const result=await routeGovernedLearning({admin,studentId:id(10),token,request:request(payload),operation:'answer'});
  assert.deepEqual(result,{status:400,body:{error:'exact_number_response_zero_denominator'}});
  const legacy=await routeGovernedLearning({admin:{},studentId:id(10),token,request:request({response:response('1/2')}),operation:'answer'});
  assert.deepEqual(legacy,{status:400,body:{error:'invalid_session_request'}});
});

test('legacy selection, serving and direct scoring cannot admit exact-number items',async()=>{
  const db=await database();try {
    await configureExactNumber(db);
    const exact=(await db.query("select id,skill_id from items where item_type::text='exact_number' order by id limit 1")).rows[0];
    const legacy=(await db.query("insert into learning_sessions(student_id,unit_code,mode,status,planned_item_count,curriculum_release_id,assessment_blueprint_id,provenance_status) values($1,$2,'diagnostic','active',3,$3,$4,'exact') returning id,assessment_policy_binding_id",[id(10),scopes[0].code,id(scopes[0].release),blueprintId(0,'diagnostic')])).rows[0];
    assert.equal(legacy.assessment_policy_binding_id,null);
    await assert.rejects(db.query('insert into learning_session_items(session_id,ordinal,item_id,skill_id) values($1,1,$2,$3)',[legacy.id,exact.id,exact.skill_id]),/response_capability_requires_governed_policy/);
    await assert.rejects(db.query('insert into attempts(student_id,item_id,skill_id,response,normalized_response,score,correct,learning_session_id) values($1,$2,$3,$4,$5,1,true,$6)',[id(10),exact.id,exact.skill_id,JSON.stringify(response('1/2')),JSON.stringify({schemaVersion:definition.schemaVersion,numerator:'1',denominator:'2'}),legacy.id]),/response_capability_requires_governed_policy/);
    // Open the pre-existing diagnostic gate in this synthetic fixture, so the
    // sessionless path must reach the new exact-capability admission guard.
    await db.query("update learning_sessions set status='completed',answered_count=3,correct_count=3,completed_at=now() where id=$1",[legacy.id]);
    await assert.rejects(db.query('insert into attempts(student_id,item_id,skill_id,response,score,correct,assessment_blueprint_id) values($1,$2,$3,$4,1,true,$5)',[id(10),exact.id,exact.skill_id,JSON.stringify(response('1/2')),blueprintId(0,'practice')]),/response_capability_requires_governed_policy/);
    assert.equal((await db.query('select count(*)::integer n from attempts')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::integer n from learning_session_items where session_id=$1',[legacy.id])).rows[0].n,0);

    const queried=[];let exposed=false;
    const item={id:exact.id,skill_id:exact.skill_id,item_type:'exact_number',difficulty:2,status:'published'};
    const admin={auth:{getUser:async()=>({data:{user:{id:id(10)}}})},from(table){queried.push(table);assert.equal(table,'items');const q={select:()=>q,eq:()=>q,single:async()=>({data:item})};return q;}};
    const {itemPayload}=compile(readFileSync('supabase/functions/get-session-item/index.ts','utf8'),{Deno:{serve(){}},recordSessionItemExposure:async()=>{exposed=true;}},['itemPayload']);
    await assert.rejects(itemPayload(admin,id(10),{id:legacy.id},{item_id:exact.id}),/response_capability_requires_governed_policy/);assert.equal(exposed,false);assert.deepEqual(queried,['items']);
    queried.length=0;let handler;
    compile(readFileSync('supabase/functions/submit-answer/index.ts','utf8'),{
      Deno:{env:{get:()=> 'fixture-only'},serve:fn=>{handler=fn;}},createClient:()=>admin,
      hasActiveLiveSession:async()=>true,enforceRateBudget:async()=>null,routeGovernedLearning:async()=>null,hasPhysics7Access:async()=>true,
      getPracticeDiagnosticBlock:async()=>null,verifiedSessionClaim:()=>id(401),resolveActiveCurriculumRelease:async()=>id(501),
      gradeAnswer:()=>{throw Error('legacy grader must not receive exact input');},
    },[]);
    const rejected=await handler(new Request('http://fixture.test',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({itemId:exact.id,response:{value:'1/2'}})}));
    assert.equal(rejected.status,409);assert.deepEqual(await rejected.json(),{error:'response_capability_requires_governed_policy'});assert.deepEqual(queried,['items']);
  } finally {await db.close();}
});

test('content QA accepts the closed exact contract and rejects malformed private keys and options',async()=>{
  const {evaluateQa}=compile(readFileSync('supabase/functions/manage-content-quality/index.ts','utf8'),{Deno:{serve(){}},validateExactNumberKey},['evaluateQa']);
  const item={id:id(701),skill_id:id(521),code:'SYN-EXACT',item_type:'exact_number',prompt_hy:'Փորձնական հարց',difficulty:2,difficulty_band:'core',source_reference:'Synthetic fixture',item_family:'application',config:{responseDefinition:definition}};
  let answer=key,options=[];
  const admin={from(table){const data=table==='item_answer_keys'?{answer}:table==='item_options'?options:[];const q={select:()=>q,eq:()=>q,neq:()=>q,is:()=>q,order:()=>q,maybeSingle:()=>q,then:(resolve,reject)=>Promise.resolve({data}).then(resolve,reject)};return q;}};
  assert.equal((await evaluateQa(admin,item)).passed,true);
  for(const invalid of [response('1/0'),response('1e3'),{...key,tolerance:0}]) {
    answer=invalid;const qa=await evaluateQa(admin,item);assert.equal(qa.passed,false);assert.ok(qa.errors.includes('exact_number_contract_invalid'));
  }
  answer=key;options=[{option_key:'A',content_hy:'Տարբերակ',display_order:1}];
  assert.ok((await evaluateQa(admin,item)).errors.includes('exact_number_contract_invalid'));
});
