// A shape-only replay of the Unit 3 public contract. No question bodies, keys,
// audio files or protected presentation order are read from curriculum storage.
// The nine skill IDs match the public policy. School, learner, item, source
// and form IDs, passages, responses and tones belong to disposable test data.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {database,id,blueprintId,seedTaskSet,wav} from './assessed-audio-db.mjs';
import {slot,formId} from './governed-session-db.mjs';
import {formIds} from './governed-mastery-forms-db.mjs';
import {matchingDefinition,matchingKey} from './arrangement-db.mjs';
import {definition,key} from './typed-fields-db.mjs';

export const content=name=>JSON.parse(readFileSync('docs/content/english-7-unit-03-'+name+'.json','utf8'));
export const config=content('configuration-summary');
export const proposal=content('policy-proposal');
export const candidates=content('authoring-manifest').candidates;
export const skills=proposal.counts.map(c=>c.skillId);
const forms={DA:formId(0),DB:id(765),MA:formIds[0],MB:formIds[1],MC:formIds[2]};
const formCode=code=>code.split('-')[2];
const arranged={matching:[matchingDefinition,matchingKey],typed_fields:[definition,key]};

async function tone(db,n,family){
 const durationMs=300+n;
 const bytes=wav(durationMs);
 const sha=createHash('sha256').update(bytes).digest('hex');
 const audioVersionId=id(19000+n);
 await db.query(`insert into learning_audio_versions(id,curriculum_release_id,unit_id,source_family_id,locale,title,bucket_id,object_path,sha256,mime_type,byte_length,duration_ms,source_reference,permission_reference,listening_review_reference,reviewed_by,reviewed_at)
 values($1,$2,$3,$4,'en','Synthetic tone','fixture-audio',$5,$6,'audio/wav',$7,$8,'Synthetic tone','Test only','Test only',$9,now())`,
 [audioVersionId,id(501),id(511),family,sha+'.wav',sha,bytes.length,durationMs,id(30)]);
 return {kind:'audio',schemaVersion:'haiedu-audio-v1',audioVersionId};
}

async function seed(db){
 const query=(sql,...params)=>db.query(sql,params);
 await query("insert into profiles values ($1,'content_admin','active') on conflict do nothing",id(30));
 for (const [i,c] of proposal.counts.entries()){
  await query('insert into skills(id,code) values ($1,$2)',c.skillId,c.skill);
  await query('insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot,name_hy_snapshot,sequence_order_snapshot,layer_snapshot) values($1,$2,$3,$3,$4,1)',id(501),c.skillId,c.skill,i+10);
 }
 const policies=config.policies.map(p=>({...p,subjectProgramId:id(201),curriculumReleaseId:id(501),unitId:id(511),learningModelConfigurationId:id(611),academicMasteryPolicyId:id(601)}));
 await query("update academic_mastery_policy_versions set target_review_question_count=$2 where id=$1",id(601),policies.find(p=>p.mode==="chapter_review").plannedQuestionCount);
 await query("update learning_model_configurations set configuration=configuration||$2::jsonb where id=$1",id(611),JSON.stringify({...proposal.learningModel,assessmentPolicyContracts:policies}));
 for(const p of policies){
  const bp=blueprintId(0,p.mode);
  await query("update assessment_blueprints set configuration_snapshot=jsonb_set(configuration_snapshot,'{assessmentPolicy}',$2::jsonb) where id=$1",bp,JSON.stringify(p));
  await query('delete from assessment_blueprint_items where assessment_blueprint_id=$1',bp);
  await query('delete from assessment_pool_items where pool_id=$1',id(slot(0,p.mode)));
 }
 await query('delete from assessment_form_items where form_id=any($1)',Object.values(forms));
 await query("insert into assessment_forms(id,pool_id,status) values($1,$2,'active')",forms.DB,id(700));
 const groups=new Map(),bank=new Map();
 const active=candidates.filter(q=>q.purpose!=='practice'||proposal.practicePool.coreItemCodes.includes(q.code));
 for(const [i,q] of active.entries()){
  const item=id(11000+i),skill=proposal.counts.find(c=>c.skill===q.skill).skillId;
  const modes=q.purpose==='practice'?['practice','chapter_review']:[q.purpose==='diagnostic'?'diagnostic':'mastery_check'];
  const template=arranged[q.responseType];
  await query(`insert into items(id,skill_id,item_type,status,version_no,code,item_template_id,variant_key,prompt_hy,config)
   select $1,$2,$3,'published',1,$4,item_template_id,$4,'Synthetic sample',$5 from items where id=$6`,item,skill,q.responseType,'SYN-P4-'+i,JSON.stringify(template?{responseDefinition:template[0]}:{}),id(721));
  await query('insert into item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary) values($1,$2,$3,true)',item,id(201),id(511));
  await query('insert into item_answer_keys(item_id,answer) values($1,$2)',item,JSON.stringify(template?template[1]:{value:'A'}));
  if(!template)await query('insert into item_options select $1,option_key,content_hy,display_order from item_options where item_id=$2',item,id(721));
  for(const mode of modes){
   await query('insert into assessment_pool_items values($1,$2,true)',id(slot(0,mode)),item);
   await query('insert into assessment_blueprint_items values($1,$2,1)',blueprintId(0,mode),item);
  }
  if(q.purpose!=='practice')await query('insert into assessment_form_items values($1,$2)',forms[formCode(q.code)],item);
  if(q.sourceKey){
   if(!groups.has(q.sourceKey))groups.set(q.sourceKey,[]);
   groups.get(q.sourceKey).push(item);
  }
  bank.set(item,{...q,form:formCode(q.code)});
 }
 let n=0;
 for(const [source,items] of groups){
  const family=id(13000+n);
  const stimulus=source.includes('-AUDIO-')?await tone(db,n,family):undefined;
  await seedTaskSet(db,{items,family,setId:id(14000+n),stimulus});
  n++;
 }
 return bank;
}

export async function fixture(){
 const db=await database();
 try{return {db,bank:await seed(db)};}
 catch(error){await db.close();throw error;}
}
