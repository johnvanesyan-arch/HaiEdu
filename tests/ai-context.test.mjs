import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {seedAIContext} from './fixtures/ai25.mjs';
import {intervene,interventionSchool,interventionScope} from './fixtures/interventions.mjs';

const q=n=>"'"+id(n)+"'";
const denied={code:'42501'},invalid={code:'22023'};
const summary={...interventionScope,task:'summary'};
const author={...interventionScope,task:'author',skillId:id(781)};
function facts(context){
  const {scopeKey,...rest}=context;
  assert.match(scopeKey,/^[0-9a-f]{64}$/);
  return rest;
}

test('simulated assistance obtains only scoped, post-submission or teacher facts',async t=>{
  const school=await interventionSchool();
  t.after(()=>school.close());
  const {db}=school;
  await seedAIContext(db);
  const read=async(n,selector,{school=1,session=n+100,role='service_role',change}={})=>{
    // The live actor check takes a share lock. Use a normal transaction,
    // then roll back any temporary changes even on successful reads.
    await db.exec('begin');
    try{
      if(change)await db.exec(change);
      await db.exec('set local role '+role);
      const {rows}=await db.query('select public.service_ai_context_25($1,$2,$3,$4) as result',
        [id(n),id(session),id(school),JSON.stringify(selector)]);
      return rows[0].result;
    }finally{await db.exec('rollback')}
  };
  const teacher=command=>intervene(db,13,{...interventionScope,...command});
  const {today}=await teacher({op:'board'});
  const {planId}=await teacher({op:'save',planId:null,revision:0,requestId:randomUUID(),kind:'homework',
    title:'Private title',items:[4011,4015,4016,4012].map(id),learners:[2501,2502,2503].map(id),
    dueOn:today,reviewOn:null,parentId:null,evidence:null,reason:'Private teacher decision'});
  const hint={task:'hint',planId},explanation={task:'explanation',planId};
  const feedback={...interventionScope,task:'feedback',planId};
  const decide=(op,revision)=>teacher({op,revision,planId,requestId:randomUUID(),reason:'Private reason'});
  const submit=(n,values)=>intervene(db,n,{op:'submit',planId,requestId:randomUUID(),
    answers:[4011,4015,4016,4012].map((k,i)=>({itemId:id(k),value:String(values[i])}))});

  await t.test('only the service can invoke the wrapper and internal evidence helpers stay private',async()=>{
    const initial=await read(13,summary);
    await db.exec(readFileSync('supabase/releases/sprint-25/00-context.sql','utf8'));
    assert.deepEqual(await read(13,summary),initial);
    assert.deepEqual(facts(initial),{task:'summary',role:'teacher'});
    assert.deepEqual(facts(await read(13,{...summary,task:'drafts'})),{task:'drafts',role:'teacher'});
    for(const role of ['anon','authenticated'])await assert.rejects(read(13,summary,{role}),denied);
    const {rows}=await db.query(`select proname,prosecdef,
      has_function_privilege('anon',oid,'EXECUTE') as anon,
      has_function_privilege('authenticated',oid,'EXECUTE') as browser,
      has_function_privilege('service_role',oid,'EXECUTE') as edge
      from pg_proc where proname in ('service_ai_context_25','ai_context_25','ai_tip_25','ai_work_25')`);
    assert.equal(rows.length,4);
    for(const row of rows){
      assert.equal(row.anon||row.browser,false);
      assert.equal(row.edge,row.proname.endsWith('context_25'));
      assert.equal(row.prosecdef,row.proname==='ai_context_25');
    }
  });

  await t.test('strict selectors, live session, school and assignment gates apply before any assistance',async()=>{
    for(const actor of [10,11,12,14,15,16,2501])await assert.rejects(read(actor,summary),denied);
    for(const options of [{school:2},{session:114},{change:`update auth.users set banned_until=now()+interval '1 day' where id=${q(13)}`},
      {change:`update private.school_year_context set enabled=false where school_id=${q(1)}`},
      {change:`update curriculum_releases set status='superseded' where id=${q(381)}`},
      {change:`insert into private.teaching_claims(school_id,academic_year_id,class_id,assignment_id,requester_membership_id)
         values(${[1,31,2401,2402,24].map(q)})`}])await assert.rejects(read(13,author,options),denied);
    for(const selector of [null,[],{},hint.task,{...hint,planId:'bad'},{...summary,actor:id(13)},
      {...summary,prompt:'arbitrary'},{...summary,task:'grade'},{...author,skillId:null},{...feedback,correct:10},
      {...hint,studentId:id(2501)},{...hint,answer:'untrusted'},{...author,task:'author',requestId:id(89)}])
      await assert.rejects(read(13,selector),invalid);
    for(const change of [{releaseId:id(382)},{yearId:id(30)},{assignmentId:id(1002)},{skillId:id(799)}])
      await assert.rejects(read(13,{...author,...change}),denied);
  });

  await t.test('teacher content uses approved released skill names and versions independently of roster changes',async()=>{
    const first=await read(13,author);
    assert.deepEqual(facts(first),{role:'teacher',task:'author',skill:'Կոտորակներ',unit:'Հանրահաշիվ'});
    assert.deepEqual(facts(await read(13,{...author,task:'remediation'})),{...facts(first),task:'remediation'});
    const roster={change:`update profiles set account_status='suspended' where id=${q(2501)}`};
    assert.deepEqual(await read(13,author,roster),first);
    assert.notEqual((await read(13,summary,roster)).scopeKey,(await read(13,summary)).scopeKey);
    assert.notEqual((await read(13,author,{change:`update assessment_pool_items set enabled=false where item_id=${q(4011)}`})).scopeKey,first.scopeKey);
    await assert.rejects(read(13,author,{change:'update assessment_pools set is_protected=true'}),denied);
  });

  await t.test('only remediation can use a direct reviewed prerequisite when the target lacks eligible practice',async()=>{
    const target={...author,skillId:id(783)};
    const remediation={...target,task:'remediation'};
    const noTarget={change:`update items set review_status='unreviewed' where skill_id=${q(783)}`};
    const eligible=await read(13,remediation,noTarget);
    assert.notEqual(eligible.scopeKey,(await read(13,remediation)).scopeKey);
    assert.deepEqual(facts(eligible),{role:'teacher',task:'remediation',skill:'Կոտորակների գումարում',unit:'Հանրահաշիվ'});
    await assert.rejects(read(13,target,noTarget),denied);
    await assert.rejects(read(13,{...author,task:'remediation'},
      {change:`update items set review_status='unreviewed' where skill_id=${q(781)}`}),denied);
    await assert.rejects(read(13,remediation,{change:'update assessment_pool_items set enabled=false'}),denied);
  });

  await t.test('draft, approved, unsubmitted and merely opened work offer no learner assistance or feedback',async()=>{
    for(const transition of [null,'approve','assign','open']){
      if(transition==='open')await intervene(db,2501,{op:'open',planId});
      else if(transition)await decide(transition,transition==='approve'?1:2);
      await assert.rejects(read(2501,hint),denied);
      await assert.rejects(read(2501,explanation),denied);
      await assert.rejects(read(13,feedback),denied);
    }
  });

  await submit(2501,[0,0,0,2]); // First miss on skill 781, more misses on 783.
  const first=await read(2501,hint);
  await t.test('first missed learner skill and most missed teacher skill stay distinct, no IDs or text leak',async()=>{
    assert.deepEqual(facts(first),{role:'student',task:'hint',skill:'Կոտորակներ',unit:'Հանրահաշիվ',
      correct:1,total:4,missed:1,tip:'Ամբողջը բաժանիր հավասար մասերի և համեմատիր համարիչն ու հայտարարը։'});
    const explain=await read(2501,explanation);
    assert.deepEqual(facts(explain),{...facts(first),task:'explanation'});
    assert.notEqual(explain.scopeKey,first.scopeKey);
    const group=await read(13,feedback);
    assert.deepEqual(facts(group),{role:'teacher',task:'feedback',submitted:1,assigned:3,
      correct:1,total:4,skill:'Կոտորակների գումարում'});
    for(const n of [13,16,2502,2503,2504])await assert.rejects(read(n,hint),denied);
    await assert.rejects(read(2501,hint,{school:2}),denied);
    await assert.rejects(read(2501,hint,{session:2602}),denied);
    await assert.rejects(read(13,{...feedback,assignmentId:id(1002)}),denied);
    await submit(2502,[1,5,6,2]);
    assert.deepEqual(facts(await read(2502,hint)),{...facts(first),correct:4,missed:0});
    assert.deepEqual(await read(2501,hint),first);
    const current=await read(13,feedback);
    assert.notEqual(current.scopeKey,group.scopeKey);
    assert.deepEqual(facts(current),{...facts(group),submitted:2,correct:5,total:8});
    const change=`update profiles set account_status='suspended' where id=${q(2501)}`;
    await assert.rejects(read(2501,hint,{change}),denied);
    assert.deepEqual(facts(await read(13,feedback,{change})),{...facts(group),assigned:2,skill:'Կոտորակներ',correct:4});
  });

  await t.test('unpublished, non-human, stale, unsafe, absent and ambiguous guides supply no tip',async()=>{
    const altered=[
      "update skill_remediation_guides set status='draft'",
      "update remediation_guide_authoring_versions set actor_aal='system'",
      "update remediation_guide_authoring_versions set lifecycle_status='review'",
      'update remediation_guide_authoring_versions set published_runtime_version=2',
      'delete from remediation_guide_authoring_versions',
      'insert into remediation_guide_authoring_versions select * from remediation_guide_authoring_versions',
      ...['Արդյունքը՝ 42','https://example.invalid','Տես՝ {value}'].map(text=>
        `update skill_remediation_guides set hint_1_hy='${text}';
         update remediation_guide_authoring_versions set content_snapshot=content_snapshot||jsonb_build_object('hint1Hy','${text}')`)
    ];
    for(const change of altered){
      const after=await read(2501,hint,{change});
      assert.deepEqual(facts(after),{...facts(first),tip:null});
      assert.notEqual(after.scopeKey,first.scopeKey);
    }
  });

  await t.test('revoked authority or inconsistent reciprocal attempts cannot yield partial assistance',async()=>{
    const session=`(select learning_session_id from private.intervention_results_245 where learner_id=${q(2501)})`;
    for(const change of [
      `update profiles set account_status='suspended' where id=${q(13)}`,
      `update public.items set review_status='unreviewed' where id=${q(4011)}`,
      `delete from public.attempts where learning_session_id=${session} and item_id=${q(4011)}`,
      `update public.learning_session_items set correct=true where session_id=${session} and ordinal=1`,
      `update public.learning_sessions set model_provenance_status='unknown' where id=${session}`
    ]){
      await assert.rejects(read(2501,hint,{change}),denied);
      await assert.rejects(read(13,feedback,{change}),denied);
    }
    await assert.rejects(read(2501,hint,{change:`update public.learning_sessions set curriculum_release_id=${q(380)} where id=${q(5001)}`}),denied);
    await decide('cancel',3);
    await assert.rejects(read(2501,hint),denied);
    await assert.rejects(read(13,feedback),denied);
  });
});
