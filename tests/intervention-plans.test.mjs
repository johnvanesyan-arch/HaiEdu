import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {intervene,interventionSchool,interventionScope as scope} from './fixtures/interventions.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

test('only explicit, current teacher decisions create learner work',async t=>{
  const school=await interventionSchool();
  t.after(()=>school.close());
  const {db}=school;
  const teacher=cmd=>intervene(db,13,{...scope,...cmd});
  const board=()=>teacher({op:'board'});
  const read=async planId=>(await board()).plans.find(p=>p.planId===planId);
  const student=(cmd,n=2501)=>intervene(db,n,cmd);
  const visible=async planId=>(await student({op:'inbox'})).plans.some(p=>p.planId===planId);
  const {today,endsOn,roster,bank}=await board();
  let sequence=90000;
  const request=()=>id(++sequence);
  const save=fields=>({op:'save',requestId:request(),planId:null,revision:0,kind:'assessment',title:'Check',
    items:[id(4011)],learners:[id(2501)],dueOn:today,reviewOn:endsOn,parentId:null,reason:'',evidence:null,...fields});
  const decide=(op,{planId,revision},reason='')=>({op,planId,revision,reason,requestId:request()});
  const proposal={skillId:id(783),skill:'Sum',prerequisiteId:id(781),prerequisite:'Compare',
    kind:'remediation',confidence:'moderate',count:2,revision:'f'.repeat(64),
    learners:[id(2501),id(2502)],items:[id(4011),id(4012)]};
  const proposalDraft=fields=>save({kind:proposal.kind,items:proposal.items,learners:proposal.learners,
    evidence:proposal,...fields});

  await t.test('service role is RPC-only, the teacher board hides enrollment keys, mismatched scopes fail',async()=>{
    assert.equal(roster.length,10);
    assert.ok(roster.every(r=>Object.keys(r).sort().join(',')==='id,name'));
    const {rows}=await db.query(`select relname,relrowsecurity from pg_class
      where relnamespace='private'::regnamespace and relkind='r' and relname like 'intervention_%_245'
      and not has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')`);
    for(const part of ['events','plans','receipts','results'])
      assert.ok(rows.some(row=>row.relname==='intervention_'+part+'_245'&&row.relrowsecurity));
    for(const args of [[14],[11],[2501],[13,2],[13,1,114]]){
      const [actor,schoolNum,sessionNum]=args;
      await assert.rejects(intervene(db,actor,{...scope,...save()},schoolNum,sessionNum),{code:'42501'});
    }
    for(const field of ['yearId','assignmentId','releaseId']){
      await assert.rejects(teacher(save({[field]:id(100000)})),{code:'42501'});
    }
    assert.deepEqual((await board()).plans,[]);
  });

  await t.test('only an explicit, ordered, single blueprint and current recipients can be saved',async()=>{
    const outOfRange=year=>String(year)+today.slice(4);
    for(const patch of [
      {title:'   '},{title:'x'.repeat(121)},{kind:'mastery_check'},{answers:[]},{status:'assigned'},
      {items:[]},{items:[id(4011),id(4011)]},{learners:[id(2501),null]},{learners:[id(2501),id(2501)]},
      {items:Array.from({length:21},(_,i)=>id(4011+i))},{learners:Array.from({length:101},(_,i)=>id(2501+i))},
      {dueOn:'2026-02-30'},{dueOn:'today'},{dueOn:outOfRange(2010)},{dueOn:outOfRange(2100)},
      {reviewOn:outOfRange(2100)},{dueOn:endsOn,reviewOn:today},{revision:1},{reason:'x'.repeat(301)},
      {evidence:{...proposal,score:1}},{evidence:{...proposal,confidence:'unknown'}},
    ])await assert.rejects(teacher(save(patch)),{code:'22023'},JSON.stringify(patch));
    for(const patch of [{items:[id(4001)]},{items:[id(902)]},{learners:[id(16)]},{learners:[id(13)]}]){
      await assert.rejects(teacher(save(patch)),{code:'42501'});
    }
    const mixed={roster:roster.map(r=>({...r,enrollmentId:r.id})),
      bank:[bank[0],{...bank[1],blueprintId:id(999)}]};
    const {rows}=await db.query('select private.intervention_pin_245($1::jsonb,$2::uuid[],$3::uuid[]) as pin',
      [JSON.stringify(mixed),[roster[0].id],mixed.bank.map(item=>item.id)]);
    assert.equal(rows[0].pin,null);
    assert.deepEqual((await board()).plans,[]);
  });

  await t.test('evidence is append-only, overriding any proposed set requires a reason, order is preserved',async()=>{
    const raw=async()=>(await db.query(`select jsonb_agg(to_jsonb(a) order by id) as rows from public.attempts a`)).rows[0].rows;
    const before=await raw();
    for(const patch of [{kind:'homework'},{items:[id(4011)]},{learners:[id(2501)]}]){
      await assert.rejects(teacher(proposalDraft(patch)),{code:'22023',message:'intervention_reason_required'});
    }
    const original=proposalDraft({items:proposal.items.toReversed(),learners:proposal.learners.toReversed()});
    const saved=await teacher(original);
    assert.equal(saved.status,'draft');
    assert.deepEqual(await teacher(original),saved);
    for(const patch of [{title:'Changed'},{evidence:{...proposal,revision:'a'.repeat(64)}}])
      await assert.rejects(teacher({...original,...patch}),{code:'PT409'});
    const entry=await read(saved.planId);
    assert.deepEqual(entry.items,original.items);
    assert.deepEqual(entry.learners,original.learners);
    assert.equal(entry.blueprintId,id(606));
    assert.deepEqual(entry.evidence,proposal);
    assert.equal(await visible(saved.planId),false);
    const edit=save({planId:saved.planId,revision:1,title:'Edited',kind:'homework'});
    await assert.rejects(teacher(edit),{code:'22023'});
    await assert.rejects(teacher({...edit,evidence:proposal,reason:'Trying to replace'}),{code:'22023'});
    const updated=await teacher({...edit,reason:'One question today'});
    await assert.rejects(teacher(decide('approve',saved)),{code:'PT409'});
    await assert.rejects(teacher(decide('assign',updated)),{code:'PT409'});
    await assert.rejects(teacher(decide('reject',updated,'   ')),{code:'22023'});
    const rejected=await teacher(decide('reject',updated,'Will review in class'));
    await assert.rejects(teacher(decide('approve',rejected)),{code:'PT409'});
    const final=await read(saved.planId);
    assert.equal(final.status,'rejected');
    assert.deepEqual(final.events.map(({op,reason})=>[op,reason]),
      [['save',''],['save','One question today'],['reject','Will review in class']]);
    assert.deepEqual(final.evidence,proposal);
    assert.equal(await visible(saved.planId),false);
    const {rows}=await db.query(`select snapshot from private.intervention_events_245 where plan_id=$1 order by revision`,[saved.planId]);
    assert.deepEqual(rows[0].snapshot.items,original.items);
    assert.deepEqual(rows[1].snapshot.items,edit.items);
    assert.ok(rows.every(r=>r.snapshot.evidence.revision===proposal.revision));
    assert.deepEqual(await raw(),before);
  });

  await t.test('decisions recheck eligibility after review and hide departed recipients without erasing evidence',async()=>{
    const draft=await teacher(proposalDraft({learners:[id(2501)],reason:'Follow up individually'}));
    const approve=decide('approve',draft);
    await db.exec(`update public.assessment_pool_items set enabled=false where item_id='${id(4011)}'`);
    await assert.rejects(teacher(approve),{code:'42501'});
    await db.exec(`update public.assessment_pool_items set enabled=true where item_id='${id(4011)}'`);
    const approved=await teacher(approve);
    assert.equal(await visible(draft.planId),false);
    const assign=decide('assign',approved);
    await db.exec(`update auth.users set banned_until=now()+interval '1 day' where id='${id(2501)}'`);
    try{
      await assert.rejects(teacher(assign),{code:'42501'});
      const entry=await read(draft.planId);
      assert.equal(entry.unavailableCount,1);
      assert.deepEqual(entry.learners,[]);
      assert.deepEqual(entry.evidence.learners,[id(2502)]);
      assert.ok(!JSON.stringify(entry).includes(id(2501)));
    }finally{
      await db.exec(`update auth.users set banned_until=null where id='${id(2501)}'`);
    }
    const assigned=await teacher(assign);
    assert.deepEqual(await teacher(approve),approved);
    assert.deepEqual(await teacher(assign),assigned);
    assert.deepEqual((await read(draft.planId)).events.map(e=>e.op),['save','approve','assign']);
    assert.equal(await visible(draft.planId),true);
    assert.equal((await student({op:'inbox'},2502)).plans.some(p=>p.planId===draft.planId),false);
    await assert.rejects(teacher(decide('cancel',assigned)),{code:'22023'});
    const cancelled=await teacher(decide('cancel',assigned,'Completed orally'));
    assert.equal(cancelled.status,'cancelled');
    assert.equal(await visible(draft.planId),false);
    await assert.rejects(teacher(decide('assign',cancelled)),{code:'PT409'});
    await assert.rejects(student({op:'open',planId:draft.planId}),{code:'42501'});
  });

  await t.test('a reassessment can refer only to submitted parent work for the same learners',async()=>{
    const draft=await teacher(save({learners:[id(2501),id(2502)],reviewOn:today}));
    const parent=await teacher(decide('assign',await teacher(decide('approve',draft))));
    const {planId}=parent;
    const child=save({kind:'reassessment',parentId:planId,items:[id(4012)]});
    await assert.rejects(teacher(child),{code:'42501'});
    await student({op:'open',planId});
    await student({op:'submit',planId,answers:[{itemId:id(4011),value:'0'}],requestId:request()});
    await assert.rejects(teacher({...child,learners:[id(2501),id(2502)]}),{code:'42501'});
    await assert.rejects(teacher({...child,kind:'assessment'}),{code:'22023'});
    const reassessment=await teacher(child);
    const approved=await teacher(decide('approve',reassessment));
    assert.equal((await read(reassessment.planId)).parentId,planId);
    assert.equal((await read(planId)).results[0].correct,0);
    await teacher(decide('cancel',parent,'Review later'));
    await assert.rejects(teacher(decide('assign',approved)),{code:'42501'});
    assert.equal((await read(planId)).results[0].correct,0);
    assert.equal(await visible(reassessment.planId),false);
  });

  await t.test('ending an enrollment hides previous participation from current work and prevents assignment',async()=>{
    const original=save();
    const draft=await teacher(original);
    await db.exec(`update public.profiles set account_status='suspended' where id='${id(2501)}'`);
    const hidden=await board();
    assert.ok(!JSON.stringify(hidden.plans).includes(id(2501)));
    assert.ok(hidden.plans.every(plan=>plan.results.length===0));
    await assert.rejects(teacher(decide('approve',draft)),{code:'42501'});
    await assert.rejects(student({op:'inbox'}),{code:'42501'});
    await db.exec(`update public.profiles set account_status='active' where id='${id(2501)}'`);
    assert.equal((await read(draft.planId)).unavailableCount,1);
    await assert.rejects(teacher(decide('approve',draft)),{code:'42501'});
  });

  await t.test('reinstall never resets decisions or immutable logs',async()=>{
    const before=await board();
    await db.exec(readFileSync('supabase/releases/sprint-24-5/01-plans.sql','utf8'));
    assert.deepEqual(await board(),before);
    for(const name of ['events','results','receipts']){
      await assert.rejects(db.exec('delete from private.intervention_'+name+'_245'),{code:'55000'});
    }
  });
});
