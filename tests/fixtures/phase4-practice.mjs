// Local classroom only. Keep authored content in the existing versioned files.
// Do not include prompts or answers in assertion messages or saved diagnostics.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {acceptanceFixture,id} from './learning-acceptance.mjs';
import {installV2,launch,finish,blueprintId} from './assessment-v2-db.mjs';
import {installTyped} from './typed-fields-db.mjs';
import {installArrangement} from './arrangement-db.mjs';
import {installAudio,installTaskSets,seedTaskSet} from './shared-task-sets-db.mjs';

const source=suffix=>JSON.parse(readFileSync('docs/content/english-7-unit-01-'+suffix+'.json','utf8'));
const release=source('release-configuration');
const practice=release.policies.find(p=>p.mode==='practice');
const materials=source('materials');
export const guides=materials.materials.filter(m=>m.kind==='guide').sort((a,b)=>a.sequenceOrder-b.sequenceOrder);
const drafts=[...source('draft').items,...source('practice-additions').items];
const versions=new Map(release.expectedItems.map(i=>[i.code,i]));
export const items=drafts.filter(i=>!i.sourceSet&&!release.optionalRetained.includes(i.code)).map(i=>{
  const v=versions.get(i.code);
  assert.ok(v && v.type===i.responseType && v.version===i.version && Object.keys(v.stimulus).length===0);
  assert.ok(practice.deliveredSkillIds.includes(v.skillId));
  return {...i,versionRow:v};
});

// The nine v2 Practice reading questions use the exact text attachments.
// Leave assessment and listening material outside this delivery fixture.
const reading=source('reading-registration');
export const passages=reading.taskSets.filter(t=>t.members.every(m=>
  drafts.some(i=>versions.get(i.code).id===m.itemId))).map(t=>{
  const questions=t.members.map(m=>{
    const i=drafts.find(i=>versions.get(i.code).id===m.itemId);
    const v=versions.get(i.code);
    assert.ok(v.version===m.version && v.skillId===m.skillId && v.stimulus.taskSetVersionId===t.id);
    assert.ok(i.prompt===reading.revisions.find(r=>r.itemId===m.itemId).payload.promptHy);
    return {...i,versionRow:v};
  });
  return {set:t,questions};
});
assert.equal(passages.length,3);

// Keep the eight-answer limit. An all-correct student may finish after
// three answers. Partition by skill across independent classrooms so every
// standalone prompt is seen without changing the engine's stopping rules.
export function classrooms(){
  const groups=Object.values(Object.groupBy(items,i=>i.skill));
  assert.equal(groups.length,9);
  // Each pool needs at least eight distinct items even when a single skill
  // finishes early. Repeat two other skill groups in the last classroom.
  return [0,3,6].map(offset=>groups.flatMap((group,index)=>{
    if(group.length<=offset && !(offset===6 && index<2))return [];
    return group.slice(Math.min(offset,Math.max(0,group.length-3)),offset+3);
  }));
}

export async function exercise(batch,passage){
  assert.equal(practice.plannedQuestionCount,8);
  assert.equal(items.length,39);
  assert.ok(new Set(batch.map(i=>i.code)).size>=practice.plannedQuestionCount);
  const f=await acceptanceFixture();
  const {db}=f;
  try {
    await installV2(db);
    await installTyped(db);
    await installArrangement(db);
    if(passage){
      await installAudio(db);
      await installTaskSets(db);
    }
    const baseline=await launch(db);
    await finish(db,baseline.session.id);
    const bp=blueprintId(0,'practice');
    await db.query('delete from assessment_blueprint_items where assessment_blueprint_id=$1',[bp]);
    await db.query('delete from assessment_pool_items where pool_id=$1',[id(710)]);
    const used=new Set(batch.map(i=>i.versionRow.skillId));
    for(const [n,skill] of practice.deliveredSkillIds.entries()){
      if(!used.has(skill))continue;
      const code='S'+String(n+1).padStart(2,'0');
      await db.query('insert into skills(id,code) values($1,$2)',[skill,code]);
      await db.query('insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot,name_hy_snapshot,sequence_order_snapshot,layer_snapshot) values($1,$2,$3,$3,$4,1)',[id(501),skill,code,n+3]);
    }
    for (const i of batch) {
      const {id:item,skillId,templateId,familyId,version,variantKey}=i.versionRow;
      await db.query('insert into item_families values($1,$2)',[familyId,i.code+'-F01']);
      await db.query('insert into item_templates values($1,$2,$3)',[templateId,i.code+'-T01',familyId]);
      await db.query(`insert into items(id,skill_id,item_type,status,version_no,code,item_template_id,variant_key,prompt_hy,config)
        values($1,$2,$3,'published',$4,$5,$6,$7,$8,$9)`,
        [item,skillId,i.responseType,version,i.code,templateId,variantKey,i.prompt,JSON.stringify(i.definition?{responseDefinition:i.definition}:{})]);
      await db.query("insert into item_versions select id,version_no,jsonb_build_object('item',jsonb_build_object('skill_id',skill_id,'difficulty',difficulty)) from items where id=$1",[item]);
      await db.query('insert into assessment_pool_items values($1,$2,true)',[id(710),item]);
      await db.query('insert into assessment_blueprint_items values($1,$2,$3)',[bp,item,version]);
      await db.query('insert into item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary) values($1,$2,$3,true)',[item,id(201),id(511)]);
      const key=i.responseType==='single_choice'?i.key.optionId:i.key;
      await db.query('insert into item_answer_keys(item_id,answer) values($1,$2)',[item,JSON.stringify(key)]);
      for(const [position,option] of (i.options??[]).entries()){
        await db.query('insert into item_options values($1,$2,$3,$4)',[item,option.id,option.text,position+1]);
      }
    }
    if(passage){
      await seedTaskSet(db,{mode:'practice',setId:passage.id,family:passage.source_family_id,
        items:passage.members.map(m=>m.itemId),stimulus:passage.stimulus});
    }
    // A pool must declare exactly its own skills. Keep the authored skill
    // memberships and remove empty groups in each isolated subset.
    const deliveredSkillIds=practice.deliveredSkillIds.filter(id=>used.has(id));
    const reportingGroups=practice.reportingGroups.map(g=>({...g,
      skillIds:g.skillIds.filter(id=>used.has(id))})).filter(g=>g.skillIds.length);
    const policy={...practice,deliveredSkillIds,reportingGroups,subjectProgramId:id(201),curriculumReleaseId:id(501),unitId:id(511),
      learningModelConfigurationId:id(611),academicMasteryPolicyId:id(601)};
    await db.query("update assessment_blueprints set configuration_snapshot=jsonb_set(configuration_snapshot,'{assessmentPolicy}',$2) where id=$1",[bp,JSON.stringify(policy)]);
    await db.query("update learning_model_configurations set configuration=jsonb_set(configuration,'{assessmentPolicyContracts}',configuration->'assessmentPolicyContracts'||jsonb_build_array($2::jsonb)) where id=$1",[id(611),JSON.stringify(policy)]);
    return f;
  } catch(error) {
    await f.close();
    throw Error('Local Practice pool preparation failed ('+(error.code??error.name)+')');
  }
}
