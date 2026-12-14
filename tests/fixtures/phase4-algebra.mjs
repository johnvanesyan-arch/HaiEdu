// The public learning contract and unit identity are unchanged. All people,
// question IDs, text, answer keys, form IDs and model parameters are fictional.
// Nothing in this exercise is an export of the restricted Algebra lesson.
import {readFileSync} from 'node:fs';
import {acceptanceFixture,id} from './learning-acceptance.mjs';
import {installV2} from './assessment-v2-db.mjs';
import {installTyped} from './typed-fields-db.mjs';
import {installArrangement} from './arrangement-db.mjs';
import {installExactNumber,definition,key} from './exact-number-db.mjs';

export const read=name=>readFileSync(new URL('../../docs/'+name+'.json',import.meta.url));
export const manifest=JSON.parse(read('content/algebra-7-chapter-01-launch-manifest-20261129'));
export const map=JSON.parse(read('content/algebra-7-chapter-01-source-map-20261128'));
export const {scope,learningContract:{policies,structuralMasteryPlaceholder:held}}=manifest;
export const {unitId,curriculumReleaseId,subjectProgramId,learningModelConfigurationId,academicMasteryPolicyId}=policies.diagnostic;
export const selection={enrollmentId:id(4701),unitId,curriculumReleaseId};
export const skills=policies.practice.deliveredSkillIds;
export const forms={DA:id(4702),DB:id(4703)};
export const lessonOf=item=>Number(item.code.slice('ALG7-U01-S'.length,'ALG7-U01-S'.length+2));

export async function algebraFixture(t){
  const f=await acceptanceFixture();
  t.after(()=>f.close());
  const {db}=f;
  await installV2(db);
  await installTyped(db);
  await installArrangement(db);
  await installExactNumber(db);
  const query=(sql,...values)=>db.query(sql,values);
  const subject=id(4710),classId=id(4711),assignment=id(4712);
  await query("insert into subjects values($1,'published',$2,$3)",subject,scope.subjectCode,scope.subjectNameHy);
  await query("insert into subject_programs values($1,$2,$3,'published',null,null)",subjectProgramId,subject,id(7));
  await query("insert into classes values($1,$2,$3,$4,$5,true,'7 Ա')",classId,id(301),id(311),subject,id(7));
  await query("insert into teacher_assignments values($1,$2,$3,$4,$5,$6,'active','2020-01-01',null)",
    assignment,id(301),id(311),classId,id(341),subjectProgramId);
  await query("insert into teacher_subject_authorizations values($1,$2,$3,$4,'active','2020-01-01',null)",
    id(4713),id(301),id(341),subject);
  await query("insert into institutional_class_enrollments values($1,$2,$3,$4,$5,$6,$7,$8,'active','2020-01-01',null)",
    selection.enrollmentId,id(10),id(301),id(311),classId,id(331),assignment,subjectProgramId);
  await query("insert into curriculum_releases values($1,$2,'pilot',null,null)",curriculumReleaseId,subjectProgramId);
  await query('insert into units values($1,$2,$3)',unitId,subjectProgramId,scope.unitCode);
  await query('insert into curriculum_release_units values($1,$2,$3,1,$4)',curriculumReleaseId,unitId,scope.unitCode,map.chapter.titleHy);
  await query("insert into academic_mastery_policy_versions values($1,'active','2020-01-01',3)",academicMasteryPolicyId);
  const model=JSON.parse(readFileSync(new URL('./governed-runtime-model.json',import.meta.url)));
  model.assessmentPolicyContracts=Object.values(policies);
  await query("insert into learning_model_configurations values($1,'approved',$2,$3)",learningModelConfigurationId,curriculumReleaseId,JSON.stringify(model));
  await query("insert into learning_model_runtime_bindings values($1,$2,$3,$4,'active',$5)",
    id(4715),curriculumReleaseId,scope.unitCode,learningModelConfigurationId,id(621));
  for(const [i,skill] of skills.entries()){
    const code=scope.unitCode+'-S0'+(i+1),title=map.lessons[i].titleHy;
    await query("insert into skills values($1,$2,$3,'application')",skill,code,title);
    await query("insert into curriculum_release_skills values($1,$2,$3,$4,$5,'application')",curriculumReleaseId,skill,i+1,code,title);
  }
  for(const [i,mode] of ['diagnostic','practice','mastery_check'].entries()){
    const pool=mode==='mastery_check'?held.ids.pool:id(4720+i);
    const bp=mode==='mastery_check'?held.ids.blueprint:id(4730+i);
    await query("insert into assessment_pools values($1,$2,$3,'active',$4)",pool,scope.unitCode,mode,mode!=='practice');
    await query("insert into assessment_blueprints values($1,$2,$3,$4,$5,'pilot',$6)",bp,curriculumReleaseId,unitId,pool,mode,JSON.stringify({assessmentPolicy:policies[mode]}));
    if(mode==='diagnostic')for(const form of Object.values(forms))
      await query("insert into assessment_forms values($1,$2,'active')",form,pool);
    for(const [n,item] of manifest.content.items.entries()){
      if(item.purpose!==mode)continue;
      const iid=id(4800+n),skill=skills[lessonOf(item)-1],exact=item.responseType==='exact_number';
      await query(`insert into items(id,skill_id,item_type,status,version_no,code,item_template_id,variant_key,prompt_hy,config)
        values($1,$2,$3,'published',1,$4,$5,$4,$6,$7)`,iid,skill,item.responseType,'SYN-ALG-'+n,id(902),
        'Փորձնական հարց '+(n+1),JSON.stringify(exact?{responseDefinition:definition}:{}));
      await query('insert into assessment_pool_items values($1,$2,true)',pool,iid);
      await query('insert into assessment_blueprint_items values($1,$2,1)',bp,iid);
      await query('insert into item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary) values($1,$2,$3,true)',iid,subjectProgramId,unitId);
      await query('insert into item_answer_keys(item_id,answer) values($1,$2)',iid,JSON.stringify(exact?key:{value:'A'}));
      if(!exact)await query("insert into item_options values($1,'A','Մեկ',1),($1,'B','Երկու',2)",iid);
      if(item.form)await query('insert into assessment_form_items values($1,$2)',forms[item.form],iid);
      await query("insert into item_versions values($1,1,jsonb_build_object('item',jsonb_build_object('skill_id',$2::uuid,'difficulty',3)))",iid,skill);
    }
  }
  return f;
}
