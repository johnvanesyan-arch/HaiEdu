import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,launch,operation,finish,id,scopes,blueprintId} from './fixtures/governed-runtime-db.mjs';

// These focused PGlite tests execute the complete current/proposed launcher body.
// The existing synthetic runtime fixture supplies earlier compatible policy,
// admission and question routines. The only added dependency is the real current
// form validator and its empty table; no protected-form branch is exercised.
// This is not the fresh-baseline/PostgreSQL/Auth/Edge qualification.
const previousPath='supabase/updates/sql/20261128130813_exact_number.sql';
const updatePath='supabase/updates/sql/20261201180239_practice_skill_selection.sql';
const baseline=readFileSync('supabase/baseline/schema.sql','utf8');
function definition(source,name){
  const marker=new RegExp('create or replace function '+name.replaceAll('.','\\.')+'\\(','i');
  const start=source.search(marker);assert.notEqual(start,-1,name);
  const rest=source.slice(start),delimiter=/\bas\s+(\$[a-z_]*\$)/i.exec(rest)?.[1];
  assert.ok(delimiter,name);
  const body=rest.indexOf(delimiter),end=rest.indexOf(delimiter,body+delimiter.length);
  return rest.slice(0,end+delimiter.length+1);
}
const oldLauncher=definition(readFileSync(previousPath,'utf8'),'public.service_launch_governed_learning');
const newLauncher=readFileSync(updatePath,'utf8');
const candidate=process.env.PRACTICE_SKILL_SELECTION_PREVIOUS==='1'?oldLauncher:newLauncher;
const version='haiedu-practice-skill-order-v1';
const copy=async(db,table)=> (await db.query(`select to_jsonb(t) row from ${table} t order by to_jsonb(t)::text`)).rows;
async function evidence(db){
  const out={};
  for(const table of ['learning_sessions','learning_session_items','attempts','student_skill_mastery_by_release','learning_model_configurations','assessment_blueprints','assessment_policy_bindings','recommendation_events'])out[table]=await copy(db,table);
  return out;
}
async function setReady(db,idx,skills=scopes[idx].skills){
  for(const skill of skills)await db.query("insert into student_skill_mastery_by_release values($1,$2,$3,9,1,.9,10,'secure',now(),now()) on conflict(curriculum_release_id,student_id,skill_id) do update set alpha_evidence=9,beta_evidence=1,mastery_score=.9,evidence_count=10,status='secure'",[id(scopes[idx].release),id(10),id(skill)]);
}
async function sequence(db,skill,order){await db.query('update curriculum_release_skills set sequence_order_snapshot=$2 where skill_id=$1',[id(skill),order]);}

test('new governed Practice target order and terminal response preserve existing contracts',async t=>{
  const db=await database();t.after(()=>db.close());
  // Baselines use the unchanged inherited fixture routines, before the launcher
  // under review is installed. No grading implementation is replaced or stubbed.
  for(let idx=0;idx<scopes.length;idx++){const d=await launch(db,idx);await finish(db,d.session.id,false);}
  await db.exec(`create table private.mastery_form_selection_bindings(assessment_policy_binding_id uuid not null,selection_snapshot jsonb not null,snapshot_fingerprint text generated always as(md5(selection_snapshot::text)) stored,created_at timestamptz not null);`);
  await db.exec(definition(baseline,'private.validate_mastery_form_selection'));
  await db.exec(candidate);
  const run=(name,fn)=>t.test(name,async()=>{await db.exec('begin');db.fixtureTransaction=true;try{await fn();}finally{db.fixtureTransaction=false;await db.exec('rollback');}});

  await run('automatic selection follows released sequence rather than UUID and records its provenance',async()=>{
    await sequence(db,521,20);await sequence(db,522,10);
    const before=await copy(db,'learning_model_configurations');
    const r=await launch(db,0,'practice');
    assert.equal(r.session.target_skill_id,id(522));
    assert.deepEqual(r.session.metadata.practiceSkillSelection,{selectionPolicyVersion:version,source:'automatic',targetSkillId:id(522)});
    assert.deepEqual(await copy(db,'learning_model_configurations'),before);
    const binding=(await db.query('select skill_scope_snapshot from assessment_policy_bindings where id=$1',[r.session.assessment_policy_binding_id])).rows[0];
    assert.deepEqual(binding.skill_scope_snapshot,[id(521),id(522)]);
  });
  await run('already-ready skills are skipped using the existing readiness calculation',async()=>{
    await sequence(db,521,20);await sequence(db,522,10);await setReady(db,0,[522]);
    const r=await launch(db,0,'practice');assert.equal(r.session.target_skill_id,id(521));
    assert.equal((await db.query('select mastery_score from student_skill_mastery_by_release where skill_id=$1',[id(522)])).rows[0].mastery_score,'0.9');
  });
  await run('equal released sequence uses a stable skill-ID tie break',async()=>{
    await sequence(db,521,7);await sequence(db,522,7);
    assert.equal((await launch(db,0,'practice')).session.target_skill_id,id(521));
  });
  await run('other units and other subjects do not enter the selected Practice scope',async()=>{
    for(const skill of [523,524,525,526])await sequence(db,skill,-10);
    await sequence(db,521,20);await sequence(db,522,10);
    assert.equal((await launch(db,0,'practice')).session.target_skill_id,id(522));
    await sequence(db,525,20);await sequence(db,526,10);
    const other=await launch(db,2,'practice');assert.equal(other.session.target_skill_id,id(526));
    assert.equal(other.session.subject_program_id,id(202));
  });
  await run('explicit allowed choice remains available even when already ready',async()=>{
    await setReady(db,0,[522]);
    const r=await launch(db,0,'practice',{skill:id(522)});
    assert.equal(r.session.target_skill_id,id(522));
    assert.deepEqual(r.session.metadata.practiceSkillSelection,{selectionPolicyVersion:version,source:'explicit',targetSkillId:id(522)});
  });
  await run('an explicit foreign-scope target is refused without learner evidence changes',async()=>{
    const before=await evidence(db);
    await assert.rejects(launch(db,0,'practice',{skill:id(525)}),/assessment_policy_skill_scope_invalid/);
    assert.deepEqual(await evidence(db),before);
  });
  await run('all-ready returns neutral no-session completion without changing existing rows',async()=>{
    await setReady(db,0);const before=await evidence(db);
    const r=await launch(db,0,'practice');
    assert.equal(r.practiceSelectionComplete,true);assert.equal(r.selectionPolicyVersion,version);
    assert.equal(r.unitId,id(511));assert.equal(r.session,undefined);assert.equal(r.unitReadyForMasteryCheck,undefined);
    // Binding creation is existing launch behavior, not learner activity.
    const after=await evidence(db);assert.equal(after.assessment_policy_bindings.length,before.assessment_policy_bindings.length+1);
    for(const [table,rows] of Object.entries(before))if(table!=='assessment_policy_bindings')assert.deepEqual(after[table],rows,table);
    assert.deepEqual(after.assessment_policy_bindings.filter(row=>before.assessment_policy_bindings.some(old=>old.row.id===row.row.id)),before.assessment_policy_bindings);
  });
  await run('missing curriculum order is a configuration failure, never all-ready',async()=>{
    await sequence(db,522,null);const before=await evidence(db);
    await assert.rejects(launch(db,0,'practice'),/assessment_policy_skill_scope_invalid/);
    assert.deepEqual(await evidence(db),before);
  });
  await run('existing prerequisite records introduce no new routing or admission gate',async()=>{
    await db.query('insert into skill_prerequisites values($1,$2,.99),($2,$1,.99)',[id(521),id(522)]);
    await sequence(db,521,1);await sequence(db,522,2);
    assert.equal((await launch(db,0,'practice')).session.target_skill_id,id(521));
  });
  await run('an old open Practice session retains its target, original metadata and pending item',async()=>{
    await db.exec(oldLauncher);const old=await launch(db,0,'practice',{skill:id(521)});
    const pending=await operation(db,old.session.id,'serve');const before=await evidence(db);
    await sequence(db,521,20);await sequence(db,522,10);await db.exec(candidate);
    const resumed=await launch(db,0,'practice',{skill:id(522)});
    assert.equal(resumed.resumed,true);assert.equal(resumed.session.id,old.session.id);
    assert.equal(resumed.session.target_skill_id,id(521));assert.equal(resumed.session.metadata.practiceSkillSelection,undefined);
    assert.deepEqual(await evidence(db),before);
    const same=await operation(db,old.session.id,'serve');assert.equal(same.sessionItemId,pending.sessionItemId);assert.deepEqual(same.item,pending.item);
  });
  await run('read-only status creates no selection metadata, binding or evidence',async()=>{
    const before=await evidence(db);const status=await launch(db,0,'practice',{readOnly:true});
    assert.equal(status.readOnly,true);assert.equal(status.practiceSelectionComplete,undefined);assert.equal(status.session,undefined);
    assert.deepEqual(await evidence(db),before);
  });
  await run('live authorization is still required before selecting or completing Practice',async()=>{
    await setReady(db,0);const before=await evidence(db);
    await assert.rejects(launch(db,0,'practice',{auth:id(402)}),/learning_context_unavailable/);
    assert.deepEqual(await evidence(db),before);
  });
});
