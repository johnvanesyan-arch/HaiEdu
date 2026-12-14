import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {analyticsSchool,analyticsAssignmentId} from './fixtures/analytics24.mjs';

let school,db;
const query=async(sql,args=[])=>(await db.query(sql,args)).rows;
const q=n=>"'"+id(n)+"'";
const service='public.service_staff_evidence_24';
const read=async({actor=13,session=actor+100,school=1,year=31,assignment=analyticsAssignmentId,release=381}={})=>
  (await query('select '+service+'($1,$2,$3,$4,$5,$6) result',
    [id(actor),id(session),school&&id(school),year&&id(year),assignment,release&&id(release)]))[0].result;
const principal={actor:11,assignment:null};
const history={year:30,assignment:id(1002),release:380};
const admin=async(name,...args)=>{
  const params=[id(11),id(111),id(1),...args];
  return (await query('select public.service_'+name+'_185('+params.map((_,i)=>'$'+(i+1)).join(',')+') result',params))[0].result;
};
const flush=()=>db.exec('set constraints all immediate; set constraints all deferred;');
async function isolate(fn){
  await db.exec('savepoint temporary_case');
  try{await fn();}
  finally{await db.exec('rollback to temporary_case; release temporary_case');}
}
const denied=(fn,code='42501')=>isolate(()=>assert.rejects(fn,{code}));
before(async()=>{school=await analyticsSchool();db=school.db;});
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));
after(async()=>school?.close());

test('the teacher reads just the assigned segment, principals read the whole school release without names',async()=>{
  const result=await read();
  const {learners,units,skills,items,outcomes,links,sessions}=result;
  assert.deepEqual(result,{role:'teacher',schoolId:id(1),yearId:id(31),assignmentId:analyticsAssignmentId,
    scope:'current',yearLabel:result.yearLabel,releaseId:id(381),releaseNumber:1,subject:'Մաթեմատիկա',grade:7,
    learners,units,skills,items,outcomes,links,sessions});
  assert.equal(learners.length,10);
  assert.ok(learners.every(l=>l.groupId===analyticsAssignmentId&&l.name));
  assert.deepEqual(units,[{id:id(281),title:'Հանրահաշիվ'}]);
  assert.deepEqual(skills.map(s=>s.id),[id(781),id(783)]);
  assert.deepEqual(links,[{sourceId:id(781),targetId:id(783)}]);
  assert.deepEqual(outcomes.map(o=>o.id),[id(2001),id(2002),id(2003)]);
  assert.equal(items.length,25);
  assert.deepEqual(new Set(items.map(i=>i.outcomeId)),new Set([id(2001),id(2002)]));
  assert.equal(sessions.length,40);
  assert.equal(sessions.flatMap(s=>s.answers).length,320);
  assert.equal(sessions.filter(s=>s.passed===true).length,5);
  assert.equal(sessions.filter(s=>s.passed===false).length,15);
  for(const session of sessions){
    assert.equal(session.groupId,analyticsAssignmentId);
    assert.equal(session.modelId,id(481));
    assert.equal(session.unitId,id(281));
    assert.ok(learners.some(l=>l.id===session.learnerId));
    for(const answer of session.answers){
      assert.deepEqual(Object.keys(answer).sort(),['at','correct','hint','itemId','misconception','ms']);
      assert.equal(answer.ms,12000);
      assert.equal(answer.hint,false);
      assert.ok(items.some(i=>i.id===answer.itemId&&i.blueprintId===session.blueprintId&&i.mode===session.mode));
      assert.ok(Date.parse(answer.at)>=Date.parse(session.start)&&Date.parse(answer.at)<=Date.parse(session.end));
    }
  }
  const all=await read(principal);
  assert.equal(all.assignmentId,null);
  assert.equal(all.learners.length,11);
  assert.ok(all.learners.every(l=>l.name===null));
  assert.equal(new Set(all.learners.map(l=>l.groupId)).size,2);
  assert.equal(all.sessions.length,43);
  assert.deepEqual(all.sessions.filter(s=>s.groupId===analyticsAssignmentId),sessions);
  assert.equal((await read({...principal,release:382})).sessions.length,1);
  assert.ok(!JSON.stringify(all).includes(id(19)));
  assert.ok(!JSON.stringify(result).includes(id(16)));
});

test('only verified staff and the trusted service have access, with exact year, class, course and school',async()=>{
  const expected=await read();
  for(const role of ['anon','authenticated'])await isolate(async()=>{
    await db.exec('set local role '+role);
    await denied(()=>read());
    await denied(()=>read(principal));
  });
  await db.exec('set local role service_role');
  assert.deepEqual(await read(),expected);
  await denied(()=>query('select private.staff_scope_24($1,$2,$3,$4,$5,$6)',[13,113,1,31,2402,381].map(id)));
  for(const invalid of [{actor:14},{actor:15},{actor:16},{actor:11},{actor:12,assignment:null},
    {actor:16,assignment:null},{session:114},{assignment:null},{assignment:id(1002)},{year:30},{year:32},
    {school:2},{school:null},{year:null},{release:null},{release:380},{release:382},{...principal,school:2},
    {...principal,year:33},{...principal,release:380},{...history,actor:14}])await denied(()=>read(invalid));
  await db.exec('reset role');
  for(const change of [
    'update private.school_year_context set enabled=false where school_id='+q(1),
    "update profiles set account_status='suspended' where id="+q(13),
    'update auth.sessions set not_after=clock_timestamp() where id='+q(113),
    "update teacher_subject_authorizations set status='revoked' where id="+q(91),
    "update curriculum_releases set status='draft' where id="+q(381),
    "update curriculum_releases set provenance_quality='legacy' where id="+q(381),
  ])await isolate(async()=>{await db.exec(change);await denied(()=>read());});
  await db.exec("update auth.sessions set aal='aal1' where id="+q(111));
  await denied(()=>read(principal));
});

test('a learner with no eligible completions stays in the denominator, with no substituted sessions',async()=>{
  for(const bad of [
    "status='active'","status='abandoned'",'completed_at=null',"completed_at=now()+interval '1 day'",
    "started_at=now()-interval '2 years'","academic_context_status='unbound_legacy'",
    "provenance_status='legacy_inferred'","model_provenance_status='unbound_legacy'",
    'class_id='+q(1001),'teacher_assignment_id='+q(1002),'subject_program_id='+q(82),
    'curriculum_release_id='+q(382),'learning_model_configuration_id='+q(482),
    'assessment_blueprint_id='+q(604),'governed_unit_id='+q(282),"unit_code='other'",
  ])await isolate(async()=>{
    await db.exec('update learning_sessions set '+bad+' where student_id='+q(2501));
    const facts=await read();
    assert.equal(facts.learners.length,10);
    assert.equal(facts.sessions.length,36,bad);
    assert.ok(!facts.sessions.some(s=>s.learnerId===id(2501)));
  });
  await db.exec("update learning_sessions set model_provenance_status='unbound_legacy' where teacher_assignment_id="+q(2402));
  assert.deepEqual((await read()).sessions,[]);
  await db.exec("update learning_sessions set provenance_status='legacy' where teacher_assignment_id="+q(2402));
  await denied(()=>read());
});

test('missing reciprocal evidence and mismatched mastery attempts cannot produce a result',async()=>{
  for(const bad of [
    'student_id='+q(2502),'learning_session_id='+q(5002),'item_id='+q(4010),'skill_id='+q(783),
    'learning_session_item_id=null','curriculum_release_id='+q(382),'assessment_blueprint_id='+q(606),
    "provenance_status='legacy_inferred'",'correct=not correct',
  ])await isolate(async()=>{
    await db.exec('update attempts set '+bad+' where id='+q(20111));
    assert.equal((await read()).sessions.find(s=>s.id===id(5001)).answers.length,7,bad);
  });
  for(const bad of ["result='failed'","provenance_status='legacy'","status='active'",'completed_at=null',
    'attempt_number=1','academic_mastery_policy_id='+q(900),'chapter_mastery_state_id='+q(3001)])await isolate(async()=>{
    await db.exec('update mastery_check_attempts set '+bad+' where learning_session_id='+q(5054));
    assert.equal((await read()).sessions.find(s=>s.id===id(5054)).passed,null,bad);
  });
});

test('only the pinned question revision can identify an active, unambiguous same-skill misconception',async()=>{
  const sample=async()=>(await read()).sessions.find(s=>s.id===id(5001)).answers.find(a=>a.itemId===id(4005));
  assert.equal((await sample()).misconception,'Հայտարարների գումարում');
  for(const change of [
    "update misconceptions set status='retired'",
    'update misconceptions set skill_id='+q(781),
    'update item_versions set version_no=2',
    `update item_versions set snapshot='{"misconceptions":[{"code":"denominators","responseKey":"*"}]}'`,
    `update item_versions set snapshot=jsonb_build_object('misconceptions',(snapshot->'misconceptions')||(snapshot->'misconceptions'))`,
    `update attempts set response='{"value":"private-student-response"}'`,
  ])await isolate(async()=>{
    await db.exec(change);
    assert.equal((await sample()).misconception,null,change);
    assert.doesNotMatch(JSON.stringify(await read()),/private-student-response/);
  });
  await db.exec(`update curriculum_release_outcomes set official_code_snapshot=null where learning_outcome_id=${q(2001)};
    update curriculum_release_item_families set primary_learning_outcome_id=${q(9999)} where skill_id=${q(781)};
    update attempts set response_time_ms=-1;`);
  const facts=await read();
  assert.equal(facts.outcomes.find(o=>o.id===id(2001)).code,'Համեմատել կոտորակները');
  assert.ok(facts.items.filter(i=>i.skillId===id(781)).every(i=>i.outcomeId===null));
  assert.equal((await sample()).ms,null);
});

test('teacher handover partitions assignment evidence and closing a year removes all learner names',async()=>{
  const past=await read(history);
  assert.equal(past.grade,6);
  assert.deepEqual(past.learners,[{id:id(16),groupId:id(1002),name:null}]);
  const original=await read();
  const [{id:claim}]=await query("select id from private.teaching_claims where status='open'");
  const [{assignment}]=await query('select teacher_assignment_id assignment from learning_sessions where id='+q(502));
  const first=await read({assignment});
  assert.equal(first.sessions.length,3);
  const review=await admin('review_teaching_claim',claim);
  await admin('resolve_teaching_claim',claim,review.revision,'handover','Դասաբաշխման փոփոխություն');
  await flush();
  await denied(()=>read({assignment}));
  await denied(()=>read({actor:14,assignment}));
  const [{replacement}]=await query('select current_assignment_id replacement from private.subject_classrooms where current_teacher_id='+q(14));
  await denied(()=>read({actor:14,assignment:replacement}));
  assert.deepEqual(await read(),original);
  const plan=await admin('preview_progression',id(32),'[]');
  await admin('confirm_progression',plan.planId,plan.revision,true);
  await admin('stage_progression',plan.planId,id(952),100);
  await admin('activate_progression',plan.planId,plan.revision);
  await flush();
  assert.deepEqual((await read({assignment})).sessions,first.sessions);
  const closed=await read();
  assert.equal(closed.scope,'history');
  assert.deepEqual(closed.sessions,original.sessions);
  assert.ok(closed.learners.every(l=>l.name===null));
  await denied(()=>read({...principal,year:32}));
  await db.exec("update teacher_subject_authorizations set status='revoked' where id="+q(91));
  await denied(()=>read({assignment}));
  await denied(()=>read());
  await denied(()=>read(history));
});

test('a link withdrawal or a learner departure changes visibility without rewriting the evidence',async()=>{
  const original=await read();
  await db.exec(`insert into private.prerequisite_links_23
      (source_release,source_skill,target_release,target_skill,version,decision,decision_id,review_sha256)
    values (${q(381)},${q(781)},${q(381)},${q(783)},2,'withdraw',${q(237804)},repeat('d',64))`);
  assert.deepEqual(await read(),{...original,links:[]});
  const review=await admin('preview_departure',id(2601),null);
  assert.equal(review.blocked,false);
  await admin('confirm_departure',id(2601),null,review.revision,id(939));
  await flush();
  const result=await read();
  assert.deepEqual(result.sessions,original.sessions);
  assert.equal(result.learners.find(l=>l.id===id(2501)).name,null);
  assert.equal(result.learners.filter(l=>l.name).length,9);
});

// These deliberately large disposable inputs exercise the actual production
// bounds. Keep the ordinary node test path light on memory-constrained workers.
if(process.env.ANALYTICS24_VOLUME==='1'){
  test('10001 eligible sessions reject the report instead of presenting a truncated period',async()=>{
    await db.exec(`
      insert into public.learning_sessions
      select (jsonb_populate_record(l,jsonb_build_object('id',gen_random_uuid()))).*
        from public.learning_sessions l cross join generate_series(1,9961) n where l.id=${q(5002)};`);
    await denied(()=>read(),'54000');
  });

  test('50001 matching answers reject the report before aggregation',async()=>{
    // Repeat an eight-item session across the cohort and use one answer
    // from the last session. The reduced fixture needs the baseline lookup
    // indexes when inflated to thousands of sessions.
    await db.exec(`
      create temporary table expanded_sessions on commit drop as
        select gen_random_uuid() uid,n,l.id original
        from generate_series(1,6211) n join public.learning_sessions l
          on l.id=('00000000-0000-4000-8000-'||lpad((5002+(n%10)*10)::text,12,'0'))::uuid;
      insert into public.learning_sessions
        select (jsonb_populate_record(l,jsonb_build_object('id',t.uid))).*
          from public.learning_sessions l join expanded_sessions t on t.original=l.id;
      create temporary table expanded_answers on commit drop as
        select gen_random_uuid() i,gen_random_uuid() a,t.uid,l.student_id,x.item_id,x.skill_id,x.answered_at
          from expanded_sessions t join public.learning_sessions l on l.id=t.original
          join public.learning_session_items x on x.session_id=l.id
          where t.n<=6210 or x.item_id=${q(4011)};
      insert into public.learning_session_items(id,session_id,item_id,skill_id,attempt_id,answered_at,correct)
        select i,uid,item_id,skill_id,a,answered_at,true from expanded_answers;
      insert into public.attempts(id,student_id,learning_session_id,learning_session_item_id,item_id,skill_id,
        assessment_blueprint_id,curriculum_release_id,provenance_status,correct,hint_used)
        select a,student_id,uid,i,item_id,skill_id,${q(606)},${q(381)},'exact',true,false from expanded_answers;
      create index on public.learning_session_items(session_id);
      create index on public.attempts(learning_session_id);
      analyze public.learning_sessions;
      analyze public.learning_session_items;
      analyze public.attempts;`);
    const [{total}]=await query('select count(*)::int total from expanded_answers');
    assert.equal(total,49681);
    await denied(()=>read(),'54000');
  });
}
