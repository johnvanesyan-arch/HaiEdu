// Rehearse on the complete local application schema, including real triggers,
// transfer, concurrent service transactions and recovery in a new cluster.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {rehearseProfile} from './profile-full.mjs';

const bundle=(sprint,files)=>files.map(name=>readFileSync('supabase/releases/sprint-'+sprint+'/'+name+'.sql','utf8'));
const previous=bundle('24',['00-evidence','01-portability']);
const candidates=()=>bundle('24-5',['00-bank','01-plans','02-work']);
const hash=files=>createHash('sha256').update(files.join('')).digest('hex');
assert.equal(hash(previous),'b0e8d61e6cda7c0d9163466b88771b210f7599af551442895e0753d7ad5a0fa6');
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const uid=n=>quote(id(n));

// Anonymous synthetic variants, created before the blueprint is sealed.
// The active pool also holds an unreviewed item and a diagnostic overlap.
// A chapter-review blueprint explicitly reuses one ordinary practice item.
const practiceItems=`
  insert into private.assessment_presentation_configuration(config_key,enabled,algorithm_version)
    values('mcq_option_order',true,'mcq-option-order-v1')
    on conflict(config_key) do update set enabled=true,algorithm_version=excluded.algorithm_version;
  insert into items(id,skill_id,item_type,prompt_hy,code,difficulty_band,item_family,item_template_id,variant_key,config)
    select pg_temp.fid(n),skill_id,case when n in (814,815) then 'single_choice' else item_type end,'Practice '||n,
      'SYN_'||n,difficulty_band,item_family,
      item_template_id,'SYN_'||n,
      case when n=815 then config||'{"shuffleOptions":false,"optionOrderRationale":"Synthetic ordering test"}'::jsonb
        else config end
      from items cross join generate_series(811,816) n where id=pg_temp.fid(806);
  insert into item_answer_keys(item_id,answer)
    select pg_temp.fid(n),to_jsonb(n-809) from generate_series(811,813) n;
  insert into item_answer_keys(item_id,answer) values(pg_temp.fid(816),'7');
  insert into item_answer_keys(item_id,answer) select pg_temp.fid(n),to_jsonb('B'::text) from generate_series(814,815) n;
  insert into item_options(item_id,option_key,content_hy,display_order)
    select pg_temp.fid(i),chr(64+n),'Variant '||chr(64+n),n
    from generate_series(1,4) n cross join generate_series(814,815) i;
  update items set status='published',review_status=case when id=pg_temp.fid(813) then 'unreviewed' else 'approved' end
    where code in ('SYN_811','SYN_812','SYN_813','SYN_814','SYN_815','SYN_816');
  insert into item_versions(item_id,version_no,snapshot)
    select i.id,i.version_no,private.current_item_version_snapshot(i.id) from items i where code in ('SYN_811','SYN_812','SYN_813','SYN_814','SYN_815','SYN_816');
  update assessment_pools set status='active' where code='syn_practice';
  insert into assessment_pool_items(pool_id,item_id,enabled,metadata)
    select p.id,i.id,true,evidence_value from assessment_pools p cross join items i
    where p.code='syn_practice' and i.code in ('SYN_811','SYN_812','SYN_813','SYN_814','SYN_815','SYN_816');
  insert into assessment_blueprints(blueprint_key,curriculum_release_id,unit_id,assessment_pool_id,purpose,
    version_number,status,selection_policy_version,configuration_snapshot,item_set_fingerprint)
    select 'syn_review',rel,unit,b.assessment_pool_id,'chapter_review',1,'draft',b.selection_policy_version,
      b.configuration_snapshot,encode(sha256(convert_to('chapter_review','UTF8')),'hex')
    from assessment_blueprints b where b.blueprint_key='syn_practice';
  insert into assessment_blueprint_items(assessment_blueprint_id,item_id,item_code_snapshot,item_version_snapshot,
    item_template_id,template_version_snapshot,item_family_id,variant_key_snapshot)
    select b.id,i.id,i.code,i.version_no,t.id,t.template_version,t.item_family_id,i.variant_key
    from assessment_blueprints b cross join items i join item_templates t on t.id=i.item_template_id
    where b.curriculum_release_id=rel and (
      (b.purpose='practice' and i.code in ('SYN_811','SYN_812','SYN_813','SYN_814','SYN_815','SYN_816'))
      or (b.purpose='chapter_review' and i.code='SYN_812')
      or (b.purpose='diagnostic' and i.code='SYN_816'));
`;

const files=candidates();
export const rehearseIntervention=extend=>rehearseProfile(async({sql,race,denied,fingerprint,release,yearId,blueprints})=>{
  sql(previous.join('\n'));
  sql("update profiles set display_name='Learner '||right(id::text,2) where role='student';");
  const original=fingerprint().split('\n');
  const apply=()=>sql('set client_min_messages=warning;\n'+files.join('\n'));
  apply();
  const after=fingerprint().split('\n');
  assert.deepEqual(after.filter(line=>!/^private\.\w+_245\|/.test(line)),original);
  assert.ok(after.length>original.length);
  console.log('PASS installed on populated Sprint 24 schema, preserving all',original.length,'existing tables');

  const boardA={op:'board',yearId,releaseId:release,assignmentId:sql('select teacher_assignment_id from learning_sessions where id='+uid(208))};
  const boardB={op:'board',yearId:id(33),releaseId:release,assignmentId:id(202)};
  const directoryA={op:'directory',yearId,classId:sql('select class_id from learning_sessions where id='+uid(208))};
  const directoryB={op:'directory',yearId:id(33),classId:id(201)};
  const call=(actor,school,command,owner=actor)=>
    `public.service_intervention_245(${uid(actor)},${uid(owner+100)},${uid(school)},${quote(JSON.stringify(command))}::jsonb)`;
  const a=command=>call(13,1,{...boardA,...command});
  const b=command=>call(15,2,{...boardB,...command});
  const inbox={op:'inbox'};
  const learner=command=>call(19,2,command);
  const read=expression=>'set role service_role;select '+expression+';';
  const invoke=expression=>JSON.parse(sql(read(expression)));
  const refuse=(expression,state)=>denied('service_role',expression,state);
  async function replay(expression){
    const [first,second]=await race(read(expression),read(expression));
    assert.deepEqual(first,second);
    return first;
  }
  function privileges(){
    // The classroom directory must work before any intervention exists.
    // Nothing from another assignment, school or academic year may appear.
    for(const [teacher,school,directory,board] of [[13,1,directoryA,boardA],[15,2,directoryB,boardB]]){
      const {yearId,classId}=directory;
      assert.deepEqual(invoke(call(teacher,school,directory)),{role:'teacher',yearId,classId,
        choices:[{assignmentId:board.assignmentId,releaseId:release,releaseNumber:1}]});
    }
    assert.equal(sql(`select count(*) from pg_proc where pronamespace in ('private'::regnamespace,'public'::regnamespace)
      and proname ~ '_245$' and (has_function_privilege('anon',oid,'EXECUTE')
        or has_function_privilege('authenticated',oid,'EXECUTE'))`),'0');
    assert.equal(sql(`select string_agg(proname,',' order by proname) from pg_proc
      where pronamespace='public'::regnamespace and proname ~ '_245$'
        and has_function_privilege('service_role',oid,'EXECUTE') and not prosecdef`),'service_intervention_245');
    assert.equal(sql(`select bool_and(c.relrowsecurity and not has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
      from pg_class c cross join unnest(array['anon','authenticated','service_role']) r
      where c.relnamespace='private'::regnamespace and c.relkind='r' and c.relname ~ '_245$'`),'t');
    sql([
      ...['anon','authenticated'].flatMap(role=>[call(13,1,directoryA),a(),b(),learner(inbox)].map(expr=>denied(role,expr))),
      ...[10,11,14,15,16].flatMap(n=>[directoryA,boardA].map(cmd=>refuse(call(n,1,cmd)))),
      refuse(call(13,1,directoryA,14)),refuse(call(13,2,directoryB)),
      refuse(call(13,1,{...directoryA,classId:directoryB.classId})),
      refuse(call(13,1,{...directoryA,yearId:id(31)})),
      refuse(call(13,1,boardA,14)),refuse(call(19,2,inbox,16)),
      refuse(call(13,2,boardB)),refuse(call(15,2,boardA)),
      refuse(a({assignmentId:id(202)})),refuse(a({releaseId:id(999)})),
      'begin;',`update auth.sessions set not_after=now()-interval '1 minute';`,
      refuse(call(13,1,directoryA)),refuse(a()),refuse(learner(inbox)),'rollback;',
      'begin;',`update profiles set account_status='suspended' where id=${uid(15)};`,refuse(b()),'rollback;',
      'begin;',`update teacher_subject_authorizations set status='revoked',valid_to=now(),ended_by=${uid(11)}
        where teacher_membership_id=${uid(23)};`,refuse(call(13,1,directoryA)),refuse(a()),'rollback;',
      'begin;',`update private.school_year_context set enabled=false where school_id=${uid(2)};`,
      refuse(call(15,2,directoryB)),refuse(b()),refuse(learner(inbox)),'rollback;',
    ].join('\n'));
  }
  privileges();
  const initial=invoke(b());
  assert.deepEqual(initial.bank.map(row=>row.id).sort(),[id(811),id(812),id(814),id(815)]);
  assert.ok(initial.bank.every(item=>item.blueprintId===blueprints.practice));
  assert.doesNotMatch(JSON.stringify(initial),/"answer"|"correct"|"answer_key"/);
  assert.deepEqual(initial.roster.map(s=>s.id),[id(19)]);
  assert.deepEqual(initial.plans,[]);
  console.log('PASS class directory, scope, grants, active school and enrollment, approved practice only');
  let next=4000;
  const request=()=>id(++next);
  const draft=(student,edits={})=>({op:'save',planId:null,revision:0,requestId:request(),kind:'assessment',
    title:'Synthetic practice',items:[id(811)],learners:[id(student)],dueOn:sql('select current_date+3'),
    reviewOn:sql('select current_date+10'),parentId:null,reason:'',evidence:null,...edits});
  const step=(op,{planId,revision},reason='')=>({op,planId,revision,requestId:request(),reason});
  const pending=invoke(a(draft(16,{items:[id(815)]})));
  const approved=invoke(a(step('approve',pending)));
  const issued=invoke(a(step('assign',approved)));
  assert.equal(issued.status,'assigned');
  assert.equal(invoke(call(16,1,inbox)).plans[0].planId,issued.planId);
  const ordered=invoke(call(16,1,{op:'open',planId:issued.planId}));
  assert.deepEqual(ordered.items[0].options.map(o=>o.text),['Variant A','Variant B','Variant C','Variant D']);
  sql(refuse(call(17,1,{op:'open',planId:issued.planId})));
  sql(refuse(learner({op:'open',planId:issued.planId})));
  const withdrawn=invoke(a(draft(16,{kind:'homework'})));
  const visible=invoke(a(step('assign',invoke(a(step('approve',withdrawn))))));
  const cancel=a(step('cancel',visible,'Withdraw for review'));
  const tooLate=call(16,1,{op:'submit',planId:visible.planId,requestId:request(),answers:[{itemId:id(811),value:'2'}]});
  await race(read(cancel),'\\set VERBOSITY verbose\n'+read(tooLate),/42501/);
  assert.equal(invoke(call(16,1,inbox)).plans.length,1);
  assert.equal(sql('select count(*) from public.attempts where student_id='+uid(16)),'2');
  console.log('PASS concurrent cancellation rejected the waiting submission with no new attempt');
  const originalDraft=draft(19,{items:[id(811),id(814)]});
  const saved=await replay(b(originalDraft));
  assert.equal(saved.status,'draft');
  assert.deepEqual(invoke(learner(inbox)).plans,[]);
  sql(refuse(b({...originalDraft,title:'Different request'}),'PT409'));
  const approve=b(step('approve',saved));
  const reject=b(step('reject',saved,'Reconsider later'));
  await race(read(approve),'\\set VERBOSITY verbose\n'+read(reject),/PT409/);
  const receipt=invoke(approve);
  assert.equal(receipt.status,'approved');
  assert.deepEqual(invoke(learner(inbox)).plans,[]);
  const assigned=await replay(b(step('assign',receipt)));
  assert.equal(assigned.status,'assigned');
  const planId=assigned.planId;
  assert.equal(invoke(learner(inbox)).plans.length,1);
  const open=learner({op:'open',planId});
  sql(refuse(learner({op:'submit',planId,requestId:request(),
    answers:[{itemId:id(814),value:'A'},{itemId:id(811),value:'0'}]}),'22023'));
  const work=invoke(open);
  assert.equal(work.result,null);
  assert.deepEqual(work.items.map(row=>row.id),[id(811),id(814)]);
  const options=work.items[1].options;
  assert.equal(options.length,4);
  const choice=options.find(x=>x.text==='Variant B').id;
  assert.doesNotMatch(JSON.stringify(work),/"answer"|"correct"|"answer_key"|"learners"|"reason"|"evidence"/);
  assert.deepEqual(invoke(open),work);
  console.log('PASS overlapping draft and assignment retries, stale decision refused after observed lock waits');

  const submit=(planId,item,value)=>learner({op:'submit',planId,requestId:request(),answers:[{itemId:id(item),value}]});
  const before=fingerprint();
  sql(refuse(submit(planId,805,'1'),'22023'));
  const mixed=value=>learner({op:'submit',planId,requestId:request(),
    answers:[{itemId:id(814),value},{itemId:id(811),value:'0'}]});
  // The second response fails only after the first slot has been written.
  sql(refuse(mixed('Z'),'22023'));
  assert.equal(fingerprint(),before);
  const submitted=mixed(choice);
  const first=await replay(submitted);
  assert.equal(first.correct,1);
  assert.equal(first.total,2);
  const followup=invoke(b(draft(19,{kind:'reassessment',parentId:planId,items:[id(812)]})));
  const ready=invoke(b(step('approve',followup)));
  const repeat=invoke(b(step('assign',ready)));
  const again=learner({op:'open',planId:repeat.planId});
  assert.equal(invoke(again).items[0].id,id(812));
  const followupAnswer=submit(repeat.planId,812,'3');
  await race(read(followupAnswer),'\\set VERBOSITY verbose\n'+read(submit(repeat.planId,812,'0')),/PT409/);
  const second=invoke(followupAnswer);
  assert.equal(second.correct,1);
  assert.equal(second.total,1);
  assert.deepEqual(invoke(submitted),first);
  console.log('PASS malformed answer rollback, simultaneous identical submissions, linked reassessment, replay after follow-up');
  const personal=`public.service_learner_profile_23(${uid(19)},${uid(119)},0)`;
  const controlPractice=invoke(personal).events.slice(0,2);
  assert.equal(controlPractice.length,2);
  assert.ok(controlPractice.every(e=>e.mode==='practice'&&e.blueprintId===blueprints.practice
    &&e.passed===null&&e.modelId===id(206)&&e.releaseId===release&&e.skills[0]?.skillId===id(801)));
  function evidence(){
    const board=invoke(b());
    assert.equal(board.plans.length,2);
    for(const [key,total] of [[planId,2],[repeat.planId,1]]){
      const item=board.plans.find(row=>row.planId===key);
      assert.equal(item.status,'assigned');
      assert.equal(item.results.length,1);
      assert.equal(item.results[0].learnerId,id(19));
      assert.equal(item.results[0].correct,1);
      assert.equal(item.results[0].total,total);
      assert.equal(item.parentId,key===planId?null:planId);
      assert.equal(item.events.length,3);
    }
    assert.equal(invoke(learner(inbox)).plans.length,2);
    assert.equal(sql('select count(*) from public.attempts where student_id='+uid(19)),'3');
    assert.equal(sql('select count(*) from public.student_item_exposure_events where student_id='+uid(19)),'3');
    assert.equal(sql(`select count(*) from public.learning_sessions s
      join public.learning_session_items i on i.session_id=s.id
      join public.attempts a on a.learning_session_item_id=i.id and a.id=i.attempt_id and a.learning_session_id=s.id
      join public.student_item_exposure_events e on e.session_item_id=i.id and e.attempt_id=a.id and e.item_id=i.item_id
      where s.student_id=${uid(19)} and s.mode='practice' and s.status='completed'
        and s.academic_context_status='exact' and s.provenance_status='exact' and s.model_provenance_status='exact'
        and s.learning_model_configuration_id=${uid(206)} and s.institutional_class_enrollment_id=${uid(204)}
        and s.teacher_assignment_id=${uid(202)} and s.assessment_blueprint_id=${quote(blueprints.practice)}
        and s.curriculum_release_id=${quote(release)} and e.provenance_status='exact' and e.served_at<=e.answered_at
        and e.correct=a.correct and a.correct=i.correct and e.assessment_blueprint_id=s.assessment_blueprint_id
        and i.skill_id=${uid(801)} and s.answered_count=s.planned_item_count and s.correct_count=1
        and s.academic_mastery_policy_id is null and s.assessment_result is null`),'3');
    const captured=sql(`select array_to_json(canonical_option_order) from private.learning_session_item_option_orders
      where student_id=${uid(19)} and item_id=${uid(814)}`);
    assert.deepEqual(JSON.parse(captured),options.map(o=>o.text.slice(-1)));
    assert.equal(sql(`select algorithm_version from private.learning_session_item_option_orders
      where student_id=${uid(19)} and item_id=${uid(814)}`),'mcq-option-order-v1');
    const raw=JSON.parse(sql(`select normalized_response from public.attempts
      where student_id=${uid(19)} and item_id=${uid(814)} and response->>'value'='B'`));
    assert.deepEqual(raw,{value:'B',presentationValue:choice,optionPresentationVersion:'mcq-option-order-v1'});
    const facts=invoke(`public.service_staff_evidence_24(${uid(15)},${uid(115)},${uid(2)},${uid(33)},${uid(202)},${quote(release)})`);
    const answers=facts.sessions.filter(s=>s.mode==='practice'&&s.learnerId===id(19))
      .flatMap(s=>s.answers.map(x=>[x.itemId,x.correct])).sort();
    assert.deepEqual(answers,[[id(811),false],[id(812),true],[id(814),true]]);
    assert.doesNotMatch(JSON.stringify(facts),/"response"|"answer_key"|"normalized_response"/);
  }
  evidence();
  const populated=fingerprint();
  apply();
  assert.equal(fingerprint(),populated);
  console.log('PASS reciprocal attempts, exposure, profile and staff evidence. Reinstallation preserved populated records');
  // Exercise later features against committed classroom work. The returned
  // check runs on both the original and the restored database.
  const verify=await extend?.({sql,race,denied,fingerprint,boardA,boardB,planId,followupId:repeat.planId,openId:issued.planId});
  return {
    controlPractice,
    beforeMastery(){
      sql(refuse(call(16,1,{op:'open',planId:issued.planId})));
      sql(refuse(call(16,2,{op:'open',planId:issued.planId})));
      assert.deepEqual(invoke(call(16,2,inbox)).plans,[]);
      const past=invoke(a()).plans.find(p=>p.planId===issued.planId);
      assert.deepEqual(past.learners,[]);
      assert.equal(past.unavailableCount,1);
      console.log('PASS old work no longer accessible after transfer, no assignment inherited by receiving school');
    },
    beforeDeparture(){evidence();},
    afterDeparture(){privileges();evidence();verify?.();},
  };
},practiceItems).then(()=>{
  assert.equal(hash(files),hash(candidates()),'Sprint 24.5 SQL changed during rehearsal');
  console.log('PASS Sprint 24.5 SQL SHA-256',hash(files));
});

if(process.argv[1]===fileURLToPath(import.meta.url))await rehearseIntervention();
