import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {intervene,interventionSchool,interventionScope} from './fixtures/interventions.mjs';

const q=n=>"'"+id(n)+"'";

test('interventions use only current, approved, answerable practice versions',async t=>{
  const school=await interventionSchool();
  t.after(()=>school.close());
  const {db}=school;
  const value=async (query,params=[])=>{
    const {rows}=await db.query('select '+query+' as output',params);
    return rows[0].output;
  };
  const board=(...ids)=>value('private.intervention_board_245($1,$2,$3,$4,$5,$6)',
    (ids.length?ids:[13,113,1,31,2402,381]).map(id));
  async function temporarily(sql,check){
    await db.exec('begin');
    try{await db.exec(sql);await check();}
    finally{await db.exec('rollback');}
  }
  const scopes=[13,1,31,2402,381].map(id);
  const current=()=>value('private.intervention_scope_245($1,$2,$3,$4,$5)',scopes);

  await t.test('reinstallation preserves the board and all private helpers remain internal',async ()=>{
    const before=await board();
    await db.exec(readFileSync('supabase/releases/sprint-24-5/00-bank.sql','utf8'));
    assert.deepEqual(await board(),before);
    assert.equal(await value(`not exists(select from pg_proc where pronamespace='private'::regnamespace
      and proname in ('intervention_score_245','intervention_number_245',
        'intervention_value_245','intervention_present_245','intervention_options_245',
        'intervention_board_245','intervention_scope_245','intervention_bank_245','intervention_directory_245')
      and (has_function_privilege('anon',oid,'EXECUTE') or has_function_privilege('authenticated',oid,'EXECUTE')
           or has_function_privilege('service_role',oid,'EXECUTE')))`),true);
    assert.deepEqual(before.bank.map(row=>row.id),Array.from({length:8},(_,j)=>id(4011+j)));
    assert.deepEqual(before.roster.map(row=>row.id).sort(),Array.from({length:10},(_,j)=>id(2501+j)));
    for(const item of before.bank){
      assert.equal(item.blueprintId,id(606));
      assert.equal(item.version,1);
      assert.deepEqual(Object.keys(item).sort(),
        ['blueprintId','code','id','options','prompt','skill','skillId','type','unitId','unitTitle','version']);
      for(const option of item.options) assert.deepEqual(Object.keys(option).sort(),['id','text']);
    }
  });

  await t.test('only the current teacher can discover a class bank before the first learning session',async()=>{
    const command={op:'directory',yearId:id(31),classId:id(2401)};
    const expected={role:'teacher',yearId:id(31),classId:id(2401),
      choices:[{assignmentId:id(2402),releaseId:id(381),releaseNumber:1}]};
    const directory=()=>value('public.service_intervention_245($1,$2,$3,$4::jsonb)',
      [id(13),id(113),id(1),JSON.stringify(command)]);
    assert.deepEqual(await intervene(db,13,command),expected);
    await temporarily(`delete from public.learning_sessions where class_id=${q(2401)}`,async()=>{
      assert.deepEqual(await directory(),expected);
    });
    await temporarily('update public.assessment_pool_items set enabled=false',async()=>{
      assert.deepEqual(await directory(),{...expected,choices:[]});
    });
    for(const actor of [11,14,15,2501])await assert.rejects(intervene(db,actor,command),{code:'42501'});
    for(const fields of [{yearId:id(32)},{classId:id(2402)}]){
      await assert.rejects(intervene(db,13,{...command,...fields}),{code:'42501'});
    }
    await assert.rejects(intervene(db,13,command,2),{code:'42501'});
    await assert.rejects(intervene(db,13,command,1,114),{code:'42501'});
    for(const fields of [{classId:null},{yearId:'x'},{assignmentId:id(2402)}]){
      await assert.rejects(intervene(db,13,{...command,...fields}),{code:'22023'});
    }
  });

  await t.test('rooms, active grants, years, teacher identity, live enrollment and release dates stay scoped',async ()=>{
    for(const args of [[11,111],[14,114],[13,114],[2501,2601],[13,113,2],[13,113,1,32],
      [13,113,1,31,1002],[13,113,1,31,2402,382]]){
      const fields=[13,113,1,31,2402,381];
      await assert.rejects(board(...Object.assign(fields,args)),{code:'42501'});
    }
    for(const sql of [
      `update curriculum_releases set effective_to=current_date-1 where id=${q(381)}`,
      `update curriculum_releases set status='superseded' where id=${q(381)}`,
      `update subject_programs set effective_from=current_date+1 where id=${q(81)}`,
      `update profiles set account_status='suspended' where id=${q(13)}`,
      `update private.school_year_context set enabled=false where school_id=${q(1)}`,
      `update teacher_subject_authorizations set status='revoked',valid_to=now(),ended_by=${q(11)}
          where teacher_membership_id=${q(23)}`,
      `insert into private.teaching_claims(school_id,academic_year_id,class_id,assignment_id,requester_membership_id)
          values(${[1,31,2401,2402,24].map(q)})`,
    ]) await temporarily(sql,async()=>assert.equal(await current(),null,sql));
    await temporarily(`update profiles set account_status='suspended' where id=${q(2501)};
      update auth.users set banned_until=now()+interval '1 day' where id=${q(2502)};
      update profiles set display_name='  ' where id=${q(2503)};`,async()=>{
      const roster=(await board()).roster;
      assert.deepEqual(roster.map(r=>r.id).sort(),Array.from({length:7},(_,j)=>id(2504+j)));
    });
  });

  await t.test('a chapter review blueprint may reuse an unprotected practice pool without adding questions',async()=>{
    await temporarily(`
      update assessment_blueprints set assessment_pool_id=${q(607)} where id=${q(603)};
      insert into assessment_blueprint_items(assessment_blueprint_id,item_id,item_family_id,item_code_snapshot)
        values(${q(603)},${q(4018)},${q(883)},'TEST-4018');`,async()=>{
      assert.equal((await board()).bank.length,8);
      await db.exec(`insert into assessment_pools values (${q(608)},'sample','practice',true,'active');
        update assessment_blueprints set assessment_pool_id=${q(608)} where id=${q(603)}`);
      const bank=(await board()).bank;
      assert.equal(bank.length,7);
      assert.ok(bank.every(item=>item.id!==id(4018)));
    });
  });

  await t.test('no fallback to retired or unsupported formats, ambiguous pins or protected banks',async()=>{
    for(const sql of [
      `update assessment_pools set is_protected=true`,
      `update assessment_pools set status='draft'`,
      `update assessment_blueprints set status='retired' where id=${q(606)}`,
      `delete from private.active_curriculum_release_units where unit_id=${q(281)}`,
      `update units set status='review' where id=${q(281)}`,
    ]) await temporarily(sql,async()=>assert.deepEqual((await board()).bank,[],sql));
    await temporarily(`
      update items set review_status='needs_review' where id=${q(4011)};
      update assessment_pool_items set enabled=false where item_id=${q(4012)};
      update item_versions set snapshot=jsonb_set(snapshot,'{answerKey,answer}','"Z"') where item_id=${q(4013)};
      update items set prompt_hy='Changed' where id=${q(4014)};
      insert into assessment_pools values (${q(608)},'sample','mastery_check',true,'retired');
      insert into assessment_pool_items values (${q(608)},${q(4015)},false);
      update assessment_blueprint_items set item_version_snapshot=2 where item_id=${q(4016)};
      update items set stimulus='{"kind":"task_set"}' where id=${q(4017)};
      insert into assessment_blueprint_items(assessment_blueprint_id,item_id,item_family_id,item_code_snapshot)
        values(${q(605)},${q(4018)},${q(883)},'TEST-4018');`,async()=>assert.deepEqual((await board()).bank,[]));
  });

  const score=(n,answer)=>value('private.intervention_score_245($1,$2)',[id(n),answer]);
  await t.test('decimal aliases, grouped digits, tolerance and malformed responses',async()=>{
    for(const input of ['1','1,0','+1.','1٫0',' 1e0 ','1.0000000001','1 000e-3','1 000e-3','1 000e-3']){
      assert.equal(await score(4011,input),true,input);
    }
    for(const input of ['1.00001','−1','0','2.9','-.4']) assert.equal(await score(4011,input),false,input);
    for(const input of [null,'','NaN','Infinity','1e999','10 00','1,000.0','1,0,0','0x1','1'.repeat(121)]){
      await assert.rejects(score(4011,input),{code:'22023'});
    }
    await temporarily(`update item_versions set snapshot=jsonb_set(snapshot,'{answerKey,tolerance}','0.25')
      where item_id=${q(4012)}`,async()=>{
      assert.equal(await score(4012,'1.75'),true);
      assert.equal(await score(4012,'2.2501'),false);
    });
  });

  await t.test('course policy, per-learner order, resume and canonical scoring are preserved',async()=>{
    const {bank,today}=await board();
    const teacher=cmd=>intervene(db,13,{...interventionScope,...cmd});
    const learners=[2501,2502,2503].map(id);
    const {planId}=await teacher({op:'save',planId:null,revision:0,requestId:id(7501),kind:'assessment',
      title:'Կոտորակներ',learners,items:[id(4013)],dueOn:today,reviewOn:null,parentId:null,reason:'',evidence:null});
    await teacher({op:'approve',planId,revision:1,requestId:id(7502),reason:''});
    await teacher({op:'assign',planId,revision:2,requestId:id(7503),reason:''});
    const present=async learner=>(await intervene(db,learner,{op:'open',planId})).items[0];
    const orders=()=>db.query(`select learner_id,canonical_option_order,algorithm_version
      from private.intervention_orders_245 where plan_id=$1 order by learner_id`,[planId]);
    for(const learner of [2501,2502,2503]){
      const canonical=answer=>value('private.intervention_value_245($1,$2,$3,$4)',
        [JSON.stringify(bank[2]),id(learner),planId,answer]);
      await assert.rejects(canonical('A'),{code:'22023'});
      if(learner===2502){
        await db.exec(`update items set config='{"shuffleOptions":false}' where id=${q(4013)}`);
        assert.equal((await board()).bank.some(item=>item.id===id(4013)),false);
        await db.exec(`update items set config='{"shuffleOptions":false,"optionOrderRationale":"Synthetic fixed order"}'
          where id=${q(4013)}`);
      }else if(learner===2503){
        await db.exec(`update items set config='{}' where id=${q(4013)};
          update private.assessment_presentation_configuration set enabled=false where config_key='mcq_option_order'`);
      }
      const item=await present(learner);
      assert.deepEqual(item,await present(learner));
      assert.equal(item.id,id(4013));
      if(learner!==2501)assert.deepEqual(item.options,bank[2].options);
      for(const answer of item.options){
        assert.equal(await score(4013,await canonical(answer.id)),answer.text==='3/5');
      }
      for(const answer of [null,'','C','a','3/5'])await assert.rejects(canonical(answer),{code:'22023'});
    }
    const {rows}=await orders();
    assert.deepEqual(rows.map(r=>r.learner_id),learners);
    assert.deepEqual(rows.map(r=>r.algorithm_version),
      ['mcq-option-order-v1','mcq-option-order-fixed-v1','mcq-option-order-staged-v0']);
    const resumed=await present(2501);
    assert.deepEqual(resumed.options.map(o=>o.text==='3/5'?'A':'B'),rows[0].canonical_option_order);
    await assert.rejects(score(4013,'C'),{code:'22023'});
  });
});
