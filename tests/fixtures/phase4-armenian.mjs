// Map the published *distribution* to a disposable model. Only public metadata
// enters this fixture. Every prompt, option, answer and SQL identity is synthetic.
import {readFileSync} from 'node:fs';
import {id,slot,blueprintId,formId,scopes,policy} from './governed-session-db.mjs';
import {database} from './exact-number-db.mjs';

export const read=(name,area='evidence')=>JSON.parse(readFileSync('docs/'+area+'/armenian-7-unit-01-'+name+'-20261203.json'));
export const manifest=read('publication-manifest','content');
export const candidates=read('authoring').candidateManifest;
export const idx=2;
export const components=Object.keys(manifest.curriculum.skills).sort();
export const skills=components.map((_,n)=>id(525+n));
export const inventory=candidates.map(({code,component,responseType},n)=>({
  item:id(4700+n),type:responseType,mode:manifest.curriculum.items[code].purpose,
  skill:skills[components.indexOf(component)]
}));

// Public authoring record specifies a finite answer with three explicit case
// variants. This unrelated example tests the same behavior without the key.
export const definition={schemaVersion:'haiedu-typed-fields-v1',layout:'gap_fill',locale:'hy',
  fields:[{id:'sample',label:'Փորձնական դաշտ',maxLength:40}]};
export const key={schemaVersion:definition.schemaVersion,fields:{sample:{
  accepted:['նմուշ','Նմուշ','ՆՄՈՒՇ'],
  normalization:{trim:true,collapseWhitespace:false,apostrophes:false,caseMode:'sensitive'}
}}};
export const response=value=>({schemaVersion:definition.schemaVersion,fields:{sample:value}});

export async function unitFixture(t){
  const db=await database();
  t.after(()=>db.close());
  const query=(sql,...values)=>db.query(sql,values);
  const scope=scopes[idx];
  const {practiceMaxQuestions}=manifest.learningContract;
  await db.exec(readFileSync('supabase/updates/sql/20261201180239_practice_skill_selection.sql','utf8'));
  for(const [n,skill] of skills.entries()){
    if(n>=2){
      await query('insert into skills(id,code) values ($1,$2)',skill,'SYN-ARM-'+n);
      await query(`insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot,name_hy_snapshot,layer_snapshot)
                   values($1,$2,$3,$3,'core')`,id(scope.release),skill,'SYN-ARM-'+n);
    }
    await query('update curriculum_release_skills set sequence_order_snapshot=$2 where skill_id=$1',skill,n+1);
  }
  // Unlike the generic fixture, this unit has no Review policy or active Mastery.
  await query("update assessment_blueprints set status='draft',published_at=null where unit_id=$1 and purpose in ('mastery_check','chapter_review')",id(scope.unit));
  await query('delete from assessment_form_items where form_id=$1',formId(idx));
  const contracts=[];
  for(const mode of manifest.learningContract.modes){
    const bp=blueprintId(idx,mode),pool=id(slot(idx,mode));
    const p={...policy(scope,mode),schemaVersion:'haiedu-assessment-policy-v5',
      plannedQuestionCount:mode==='diagnostic'?manifest.counts.questionsPerForm:practiceMaxQuestions,
      responseTypes:['single_choice','typed_fields'],responseCapabilities:{typed_fields:definition.schemaVersion},
      scoringStrategy:'normalized-item-score-v1',itemWeight:1,deliveredSkillIds:skills,
      reportingGroups:[{key:'language_components',label:'Խոսքի մասեր․ ուսումնական բաղադրիչներ',skillIds:skills}]};
    if(mode==='diagnostic')p.questionCountBySkill=Object.fromEntries(skills.map(s=>[s,1]));
    contracts.push(p);
    await query("update assessment_blueprints set configuration_snapshot=jsonb_build_object('assessmentPolicy',$2::jsonb) where id=$1",bp,JSON.stringify(p));
    await query('delete from assessment_blueprint_items where assessment_blueprint_id=$1',bp);
    await query('delete from assessment_pool_items where pool_id=$1',pool);
    for(const {item,type,skill} of inventory.filter(x=>x.mode===mode)){
      const typed=type==='typed_fields',code='SYN-'+item;
      await query(`insert into items(id,skill_id,item_type,status,version_no,code,item_template_id,variant_key,prompt_hy,config,difficulty)
                   values($1,$2,$3,'published',1,$4,$5,$4,'Փորձնական հարց',$6,2)`,
        item,skill,type,code,id(902),JSON.stringify(typed?{responseDefinition:definition}:{}));
      await query('insert into assessment_pool_items values($1,$2,true)',pool,item);
      await query('insert into assessment_blueprint_items values($1,$2,1)',bp,item);
      await query('insert into item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary) values($1,$2,$3,true)',item,id(scope.programme),id(scope.unit));
      await query('insert into item_answer_keys(item_id,answer) values($1,$2)',item,JSON.stringify(typed?key:{value:'A'}));
      if(!typed)await query("insert into item_options values($1,'A','Ա',1),($1,'B','Բ',2),($1,'C','Գ',3)",item);
      if(mode==='diagnostic')await query('insert into assessment_form_items values($1,$2)',formId(idx),item);
    }
  }
  await query("update learning_model_configurations set configuration=jsonb_set(configuration,'{assessmentPolicyContracts}',$2) where id=$1",id(scope.model),JSON.stringify(contracts));
  return db;
}
