// Local only. Practice and Review use archived practice content. The Diagnostic
// and Mastery forms have entirely fictional items and no protected membership.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {id,acceptanceFixture} from './learning-acceptance.mjs';
import {installV2,chapterShape,blueprintId} from './assessment-v2-db.mjs';
import {slot,formId} from './governed-session-db.mjs';
import {readAssessmentPolicy} from '../../supabase/functions/_shared/assessment-policy.mjs';
import {installTyped} from './typed-fields-db.mjs';
import {installArrangement} from './arrangement-db.mjs';
import {installExactNumber} from './exact-number-db.mjs';

export const evidence=name=>JSON.parse(readFileSync('docs/evidence/chapter-iii-'+name+'.json'));
export const recipe=evidence('assessment-v2-configuration-20261015');
export const prep=evidence('preparation-20261013');
export const closure=evidence('batches-06-12-review-20261015');
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?
  Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
export const hash=value=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const batches=[13,13,14,14,15,15,15,15,15,15];
export const practice=batches.flatMap((day,i)=>evidence(
  'batch-'+String(i+1).padStart(2,'0')+'-staging-specs-202610'+day));
const guideFor=row=>closure.guides.find(g=>g.itemCode===row.code);
export const verifiedGuide=row=>guideFor(row).contentSha256===hash(row.guide);
const pool=mode=>id(slot(0,mode==='chapter_review'?'practice':mode));
const bp=mode=>blueprintId(0,mode);

// Translate identities only. This covers per-skill object keys as well as lists.
function fixtureContract(mode,skills){
  const scope={subjectProgramId:id(201),curriculumReleaseId:id(501),unitId:id(511)};
  const translation=new Map(recipe.commonPolicy.deliveredSkillIds.map((uuid,i)=>[uuid,skills[i]]));
  const translate=value=>{
    if(Array.isArray(value))return value.map(translate);
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[translation.get(k)??k,translate(v)]));
    return translation.get(value)??value;
  };
  const policy=translate({...recipe.commonPolicy,...recipe.modes[mode],...scope,mode,
    policyKey:'fixture-physics-phase4-'+mode,learningModelConfigurationId:id(611),academicMasteryPolicyId:id(601)});
  assert.deepEqual(readAssessmentPolicy({assessmentPolicy:policy},policy),policy);
  return policy;
}

export async function physicsFixture(t){
  const f=await acceptanceFixture();
  t.after(()=>f.close());
  const {db}=f;
  await installV2(db);
  await installTyped(db);
  await installArrangement(db);
  await installExactNumber(db);
  // Three disjoint synthetic Mastery forms with the same skill distribution.
  const {skills}=await chapterShape(db);
  const modes=Object.keys(recipe.modes);
  const policies=Object.fromEntries(modes.map(mode=>[mode,fixtureContract(mode,skills)]));
  const model=(await db.query('select configuration from learning_model_configurations where id=$1',[id(611)])).rows[0].configuration;
  for(const part of ['recentRecovery','mastery'])for(const [key,value] of Object.entries(recipe.readinessModel[part])){
    assert.equal(model[part][key],value);
  }
  model.assessmentPolicyContracts=model.assessmentPolicyContracts.filter(p=>p.unitId!==id(511)).concat(Object.values(policies));
  await db.query('update learning_model_configurations set configuration=$2 where id=$1',[id(611),JSON.stringify(model)]);
  await db.query('update academic_mastery_policy_versions set target_review_question_count=$2 where id=$1',[id(601),policies.chapter_review.plannedQuestionCount]);
  for(const mode of modes){
    await db.query("update assessment_blueprints set configuration_snapshot=configuration_snapshot||$2::jsonb,assessment_pool_id=$3 where id=$1",
      [bp(mode),JSON.stringify({assessmentPolicy:policies[mode],...(mode==='chapter_review'?{sourceBlueprintId:bp('practice')}:{})}),pool(mode)]);
    if(mode!=='mastery_check')await db.query('delete from assessment_blueprint_items where assessment_blueprint_id=$1',[bp(mode)]);
  }
  await db.query("delete from assessment_pool_items where pool_id=any($1)",[['practice','diagnostic'].map(pool)]);
  await db.query("delete from assessment_form_items where form_id=$1",[formId(0)]);
  await db.query("insert into assessment_forms(id,pool_id,status) values($1,$2,'active')",[id(4760),pool('diagnostic')]);
  const bank=[];
  for(const [n,skill] of skills.entries()){
    const add=(mode,form,count)=>{
      for(let j=0;j<count;j++)bank.push({item:id(5000+bank.length),skill,form,mode,pool:pool(mode),blueprint:bp(mode)});
    };
    for(const form of [formId(0),id(4760)])add('diagnostic',form,policies.diagnostic.questionCountBySkill[skill]);
    add('mastery_check',null,1); // One synthetic reserve per skill, outside the forms.
  }
  const archived=new Map();
  for(const [n,row] of practice.entries()){
    const skill=skills[recipe.commonPolicy.deliveredSkillIds.indexOf(row.skillId)];
    assert.equal(row.bank,'practice');
    assert.ok(skill);
    const item=id(6000+n);
    archived.set(item,row);
    bank.push({item,skill,form:null,mode:'practice',pool:pool('practice'),blueprint:bp('practice')});
  }
  await db.exec('create temp table synthetic_bank(item uuid,skill uuid,form uuid,mode text,pool uuid,blueprint uuid)');
  await db.query('insert into synthetic_bank select * from jsonb_populate_recordset(null::synthetic_bank,$1::jsonb)',[JSON.stringify(bank)]);
  await db.exec(`
    insert into items(id,skill_id,item_type,status,version_no,code,item_template_id,variant_key,prompt_hy)
      select item,skill,'single_choice','published',1,'SYN-'||item,'${id(902)}',item::text,'Synthetic item' from synthetic_bank;
    insert into assessment_pool_items select pool,item,true from synthetic_bank;
    insert into assessment_blueprint_items select blueprint,item,1 from synthetic_bank;
    insert into assessment_blueprint_items select '${bp('chapter_review')}',item,1 from synthetic_bank where mode='practice';
    insert into item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary)
      select item,'${id(201)}','${id(511)}',true from synthetic_bank;
    insert into item_answer_keys(item_id,answer) select item,'{"value":"A"}' from synthetic_bank;
    insert into item_options select item,option_key,content_hy,display_order from synthetic_bank cross join item_options where item_id='${id(721)}';
    insert into assessment_form_items select form,item from synthetic_bank where form is not null;
  `);
  let index=0;
  for(const [item,row] of archived){
    index++;
    const template=id(7000+index),family=id(8000+index);
    await db.query('insert into item_families values($1,$2)',[family,row.familyCode]);
    await db.query('insert into item_templates values($1,$2,$3)',[template,row.templateCode,family]);
    await db.query('update items set code=$2,difficulty=$3,prompt_hy=$4,stimulus=$5,item_template_id=$6 where id=$1',
      [item,row.code,row.difficulty,row.promptHy,row.stimulus?JSON.stringify(row.stimulus):null,template]);
    await db.query('update item_answer_keys set answer=$2 where item_id=$1',[item,JSON.stringify({value:row.answer})]);
    await db.query('delete from item_options where item_id=$1',[item]);
    for(const [key,value] of Object.entries(row.optionsHy)){
      await db.query('insert into item_options values($1,$2,$3,$4)',[item,key,value,key.charCodeAt(0)-64]);
    }
    // Never pass off earlier staging text as subsequently edited published guidance.
    if(!verifiedGuide(row))continue;
    const g=row.guide;
    await db.query("insert into item_template_remediation_guides values($1,$2,'published',null,$3,$4,$5,$6,$7,$8,'[]')",
      [id(9000+index),template,guideFor(row).runtimeVersion,g.title_hy,g.strategy_hy,g.hint_1_hy,g.hint_2_hy,g.worked_example_hy]);
  }
  await db.exec(`
    insert into item_versions select id,version_no,jsonb_build_object('item',jsonb_build_object('skill_id',skill_id,'difficulty',difficulty))
      from items on conflict do nothing;
  `);
  const counts=await db.query('select count(*) links,count(distinct item_id) items from assessment_blueprint_items where assessment_blueprint_id=any($1)',[modes.map(bp)]);
  assert.equal(Number(counts.rows[0].links),248);
  assert.equal(Number(counts.rows[0].items),168);
  return {f,skills,policies,archived};
}
