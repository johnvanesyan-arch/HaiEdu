import assert from 'node:assert/strict';
import {test} from 'node:test';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {intervene,interventionSchool,interventionScope} from './fixtures/interventions.mjs';

const forbidden={code:'42501'}, invalid={code:'22023'}, conflict={code:'PT409'};
const inbox={op:'inbox'};
const q=n=>"'"+id(n)+"'";

test('teacher-assigned practice preserves institutional evidence and isolates learner work',async t=>{
  const school=await interventionSchool();
  t.after(()=>school.close());
  const {db}=school;
  const call=(...args)=>intervene(db,...args);
  const learner=(command,n=2501)=>call(n,command);
  const row=async sql=>(await db.query(sql)).rows[0];
  const teacher=command=>call(13,{...interventionScope,...command});
  const board=()=>teacher({op:'board'});
  const pending=async()=> (await learner(inbox)).plans;
  const counts=()=>row(`select
    (select count(*)::int from public.learning_sessions) sessions,
    (select count(*)::int from public.attempts) attempts,
    (select count(*)::int from public.learning_session_items) items,
    (select count(*)::int from public.student_item_exposure_events) exposures,
    (select count(*)::int from private.intervention_results_245) results,
    (select count(*)::int from private.intervention_served_245) presentations`);
  const {today}=await board();
  const draft={op:'save',kind:'remediation',title:'Կոտորակներ',items:[4017,4011].map(id),
    learners:[2501,2502].map(id),dueOn:today,reviewOn:null,parentId:null,reason:'Teacher only',
    evidence:null,requestId:id(7601),planId:null,revision:0};
  const {planId}=await teacher(draft);
  const change=(op,revision,request,reason='')=>teacher({op,planId,revision,requestId:id(request),reason});
  const open={op:'open',planId};
  const submit={op:'submit',planId,requestId:id(7604)};
  const summary={planId,kind:draft.kind,title:draft.title,dueOn:today,result:null};

  await t.test('only assigned recipients see the plan, only after explicit assignment',async()=>{
    assert.deepEqual(await pending(),[]);
    await assert.rejects(learner(open),forbidden);
    await change('approve',1,7602);
    assert.deepEqual(await pending(),[]);
    await assert.rejects(learner(open),forbidden);
    await change('assign',2,7603);
    assert.deepEqual(await learner(inbox),{role:'student',today,plans:[summary]});
    assert.deepEqual((await learner(inbox,2503)).plans,[]);
    for(const other of [11,13,16,2503])await assert.rejects(learner(open,other),forbidden);
    await assert.rejects(call(2501,open,2),forbidden);
    await assert.rejects(call(2501,open,1,2602),forbidden);
    await assert.rejects(learner({...open,learnerId:id(2502)}),invalid);
    await assert.rejects(learner({...inbox,answers:[]}),invalid);
    await assert.rejects(learner({op:'open',planId:null}),invalid);
  });

  await t.test('missing diagnostic blocks exposure, even with other matching chapter codes',async()=>{
    const before=await counts();
    await db.exec(`update public.learning_sessions set curriculum_release_id=${q(380)} where id=${q(5001)}`);
    assert.deepEqual(await pending(),[{...summary,diagnosticRequired:true,context:{
      enrollmentId:id(2901),curriculumReleaseId:id(381),unitId:id(281),unitTitle:'Հանրահաշիվ',subject:'Մաթեմատիկա'}}]);
    await assert.rejects(learner(open),forbidden);
    await assert.rejects(learner({...submit,answers:[]}),forbidden);
    assert.deepEqual(await counts(),before);
    await db.exec(`update public.learning_sessions set curriculum_release_id=${q(381)} where id=${q(5001)}`);
  });

  const displayed=await learner(open);
  const option=text=>displayed.items[0].options.find(o=>o.text===text).id;
  // Reversed request order must not change the teacher's ordinal or the
  // canonical mapping of a shuffled distractor to a reviewed misconception.
  const numeric={itemId:id(4011),value:'1,0'};
  const choice={itemId:id(4017),value:option('3/10')};
  const answers=[numeric,choice];
  const request={...submit,answers};
  const initial=await counts();

  await t.test('repeat opens preserve presentation order without any new course sessions or keys',async()=>{
    assert.deepEqual(await learner(open),displayed);
    assert.equal(initial.presentations,1);
    assert.deepEqual(await counts(),initial);
    assert.deepEqual(displayed.items.map(item=>item.id),draft.items);
    assert.deepEqual(displayed.items.map(item=>item.type),['choice','numeric']);
    assert.doesNotMatch(JSON.stringify(displayed),/Teacher only|evidence|enrollment|answer|correc(t|tion)|explanation|misconception|learner|reason|roster/i);
  });

  await t.test('revoked teacher, replaced enrollment, unavailable bank and expired learner session fail closed',async()=>{
    for(const [hide,restore] of [
      [`update auth.users set banned_until=now()+interval '1 hour' where id=${q(13)}`,
       `update auth.users set banned_until=null where id=${q(13)}`],
      [`update private.intervention_plans_245 set enrollments[1]=${q(2909)}`,
       `update private.intervention_plans_245 set enrollments[1]=${q(2901)}`],
      [`update public.items set review_status='pending' where id=${q(4017)}`,
       `update public.items set review_status='approved' where id=${q(4017)}`],
      [`update public.items set version_no=2 where id=${q(4011)}`,
       `update public.items set version_no=1 where id=${q(4011)}`],
    ]){
      await db.exec(hide);
      assert.deepEqual(await pending(),[]);
      await assert.rejects(learner(open),forbidden);
      await assert.rejects(learner(request),forbidden);
      await db.exec(restore);
      assert.deepEqual(await pending(),[summary]);
    }
    await db.exec(`update auth.sessions set not_after=now()-interval '1 hour' where id=${q(2601)}`);
    await assert.rejects(learner(inbox),forbidden);
    await assert.rejects(learner(request),forbidden);
    await db.exec(`update auth.sessions set not_after=null where id=${q(2601)}`);
    assert.deepEqual(await counts(),initial);
  });

  await t.test('a malformed final answer rolls back all earlier writes including exposures and receipts',async()=>{
    for(const batch of [null,{},[],[choice],[choice,choice],[choice,null],
      [choice,{...numeric,itemId:id(4012)}],[choice,{...numeric,value:1}],
      [choice,{...numeric,correct:true}],[choice,{...numeric,value:'NaN'}],
      [choice,{...numeric,value:'1'.repeat(257)}],[numeric,{...choice,value:'?'}]]){
      await assert.rejects(learner({...submit,answers:batch}),invalid);
    }
    await assert.rejects(learner(request,2502),invalid); // No stored choice order until open.
    await assert.rejects(learner({...request,score:1}),invalid);
    await assert.rejects(learner({...request,requestId:null}),invalid);
    await assert.rejects(learner(request,2503),forbidden);
    assert.deepEqual(await counts(),initial);
  });

  const result=await learner(request);
  const {submittedAt}=result;
  const score={correct:1,total:2,submittedAt};
  await t.test('a retry returns the receipt once while divergent retries and second attempts are refused',async()=>{
    assert.deepEqual(result,{planId,...score});
    assert.ok(Number.isFinite(Date.parse(submittedAt)));
    assert.deepEqual(await learner(request),result);
    await assert.rejects(learner({...request,answers:[numeric,{...choice,value:option('3/5')}]}),conflict);
    await assert.rejects(learner({...request,requestId:id(7701)}),conflict);
    assert.deepEqual(await pending(),[{...summary,result:score}]);
    assert.deepEqual((await learner(open)).result,score);
    assert.deepEqual((await learner(inbox,2502)).plans,[summary]);
    assert.deepEqual((await board()).plans[0].results,[{learnerId:id(2501),...score}]);
    assert.deepEqual(await counts(),{sessions:initial.sessions+1,items:initial.items+2,attempts:initial.attempts+2,
      presentations:1,exposures:2,results:1});
  });

  await t.test('practice reaches the original profile and staff evidence via reciprocal attempts, without mastery updates',async()=>{
    const {session}=await row(`select learning_session_id session from private.intervention_results_245`);
    const recorded=await row(`select canonical_option_order,algorithm_version
      from private.learning_session_item_option_orders where item_id=${q(4017)} and student_id=${q(2501)}`);
    assert.deepEqual(recorded.canonical_option_order,displayed.items[0].options.map(o=>o.text==='3/5'?'A':'B'));
    assert.ok(recorded.algorithm_version);
    const {evidenceRows}=await row(`select jsonb_agg(jsonb_build_array(normalized_response,error_code)
      order by item_id) "evidenceRows" from public.attempts where learning_session_id='${session}'`);
    assert.deepEqual(evidenceRows,[[1,null],[{value:'B',presentationValue:choice.value,
      optionPresentationVersion:recorded.algorithm_version},'incorrect_choice']]);
    const timeline=await row(`select public.service_learner_profile_23(${q(2501)},${q(2601)},0) page`);
    const first=timeline.page.events[0];
    assert.equal(first.mode,'practice');
    assert.equal(first.passed,null);
    assert.deepEqual(first.skills.map(s=>s.skillId),[781,783].map(id));
    const {facts}=await row(`select public.service_staff_evidence_24(
      ${q(13)},${q(113)},${q(1)},${q(31)},${q(2402)},${q(381)}) facts`);
    const evidence=facts.sessions.find(s=>s.id===session);
    assert.equal(evidence.mode,'practice');
    assert.equal(evidence.modelId,id(481));
    assert.equal(evidence.passed,null);
    assert.equal(evidence.groupId,id(2402));
    assert.deepEqual(evidence.answers.sort((a,b)=>a.itemId.localeCompare(b.itemId)),[
      {itemId:id(4011),correct:true,hint:false,at:submittedAt,ms:null,misconception:null},
      {itemId:id(4017),correct:false,hint:false,at:submittedAt,ms:null,misconception:'Հայտարարների գումարում'},
    ]);
    assert.deepEqual(await row(`select count(*)::int joined,
      bool_and(e.served_at=s.started_at and e.answered_at=s.completed_at and e.correct=x.correct
        and e.response_time_ms is null and x.score=x.correct::int and x.created_at=e.answered_at) valid,
      array_agg(x.response->>'value' order by i.ordinal) canonical
      from public.student_item_exposure_events e
      join public.learning_sessions s on s.id=e.session_id
      join public.learning_session_items i on i.id=e.session_item_id and i.session_id=s.id
      join public.attempts x on x.id=e.attempt_id and x.id=i.attempt_id
      where s.institutional_class_enrollment_id=${q(2901)} and s.answered_count=2 and s.correct_count=1
        and s.planned_item_count=2 and s.assessment_result is null and s.academic_mastery_policy_id is null`),
      {joined:2,valid:true,canonical:['B','1,0']});
  });

  await t.test('cancellation also blocks a previously opened plan without deleting completed evidence',async()=>{
    await learner(open,2502);
    await change('cancel',3,7605,'Replaced');
    const before=await counts();
    assert.deepEqual(await pending(),[]);
    await assert.rejects(learner(request),forbidden);
    await assert.rejects(learner(request,2502),forbidden);
    assert.deepEqual(await counts(),before);
    assert.deepEqual((await board()).plans[0].results,[{learnerId:id(2501),...score}]);
  });
});
