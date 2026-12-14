// Runs exclusively inside a new in-memory fixture. Status values here satisfy
// the same SQL constraints as other simulated courses. They confer no approval.
import {readFileSync} from 'node:fs';
import {acceptanceFixture,id} from '../../tests/fixtures/learning-acceptance.mjs';
import {installV2} from '../../tests/fixtures/assessment-v2-db.mjs';
import {installTyped} from '../../tests/fixtures/typed-fields-db.mjs';
import {installArrangement} from '../../tests/fixtures/arrangement-db.mjs';
import {installExactNumber} from '../../tests/fixtures/exact-number-db.mjs';
import {course as algebra} from './algebra.mjs';
import {course as armenian} from './armenian.mjs';
import {compileCourse} from './compile.mjs';

async function installCourse(db,c){
  const query=(sql,...values)=>db.query(sql,values);
  const {subjectProgramId,unitId,curriculumReleaseId,learningModelConfigurationId,academicMasteryPolicyId}=c.scope;
  const {policies,forms,pools,blueprints}=c;
  const unit='LOCAL-'+c.code;
  await query("insert into subjects values($1,'published',$2,$3)",c.subjectId,'LOCAL-'+c.slug,c.name);
  await query("insert into subject_programs values($1,$2,$3,'published',null,null)",subjectProgramId,c.subjectId,id(7));
  await query("insert into classes values($1,$2,$3,$4,$5,true,'7 Ա')",c.classId,id(301),id(311),c.subjectId,id(7));
  await query("insert into teacher_assignments values($1,$2,$3,$4,$5,$6,'active','2020-01-01',null)",
    c.assignmentId,id(301),id(311),c.classId,id(341),subjectProgramId);
  await query("insert into teacher_subject_authorizations values($1,$2,$3,$4,'active','2020-01-01',null)",
    c.authorizationId,id(301),id(341),c.subjectId);
  await query("insert into institutional_class_enrollments values($1,$2,$3,$4,$5,$6,$7,$8,'active','2020-01-01',null)",
    c.selection.enrollmentId,id(10),id(301),id(311),c.classId,id(331),c.assignmentId,subjectProgramId);
  await query("insert into curriculum_releases values($1,$2,'pilot',null,null)",curriculumReleaseId,subjectProgramId);
  await query('insert into units values($1,$2,$3)',unitId,subjectProgramId,unit);
  await query('insert into curriculum_release_units values($1,$2,$3,1,$4)',curriculumReleaseId,unitId,unit,c.title);
  await query("insert into academic_mastery_policy_versions values($1,'active','2020-01-01',$2)",
    academicMasteryPolicyId,policies.chapter_review.plannedQuestionCount);
  const model=JSON.parse(readFileSync('tests/fixtures/governed-runtime-model.json','utf8'));
  model.assessmentPolicyContracts=Object.values(policies);
  model.diagnostic.itemsPerSkill=c.skills.find(s=>s.required).diagnostic.length;
  if(model.diagnostic.itemsPerSkill===1)model.diagnostic.bands={strong:'1/1',needs_support:'0/1',not_assessed:'no evidence'};
  model.masteryCheck.overallPassPercent=c.minimumPercent;
  await query("insert into learning_model_configurations values($1,'approved',$2,$3)",
    learningModelConfigurationId,curriculumReleaseId,JSON.stringify(model));
  await query("insert into learning_model_runtime_bindings values($1,$2,$3,$4,'active',$5)",
    c.bindingId,curriculumReleaseId,unit,learningModelConfigurationId,id(621));
  for(const [i,s] of c.skills.entries()){
    const code=unit+'-'+s.code;
    await query("insert into skills values($1,$2,$3,'application')",s.id,code,s.title);
    await query("insert into curriculum_release_skills values($1,$2,$3,$4,$5,'application')",
      curriculumReleaseId,s.id,i+1,code,s.title);
  }
  for(const [mode,assessmentPolicy] of Object.entries(policies)){
    const snapshot={assessmentPolicy};
    if(mode==='chapter_review')snapshot.sourceBlueprintId=blueprints.practice;
    else await query("insert into assessment_pools values($1,$2,$3,'active',$4)",pools[mode],unit,mode,mode!=='practice');
    if(mode==='mastery_check')snapshot.masteryFormSelection={
      schemaVersion:'haiedu-mastery-form-selection-v1',selectionStrategy:'ordered-unseen-whole-form-v1',
      formIds:forms.mastery_check};
    await query("insert into assessment_blueprints values($1,$2,$3,$4,$5,'pilot',$6)",
      blueprints[mode],curriculumReleaseId,unitId,pools[mode],mode,JSON.stringify(snapshot));
    for(const form of forms[mode]??[])await query("insert into assessment_forms values($1,$2,'active')",form,pools[mode]);
  }
  for(const [item,q] of c.questions){
    const code=unit+'-'+item.slice(-5);
    await query('insert into item_families values($1,$2)',q.familyId,code);
    await query('insert into item_templates values($1,$2,$3,$4)',q.templateId,code,q.familyId,JSON.stringify(q.template));
    const config={...q.config,authoringProfileVersion:q.template.authoringProfileVersion,evidencePurpose:q.evidencePurpose};
    await query(`insert into items(id,skill_id,item_type,status,version_no,code,item_template_id,variant_key,prompt_hy,config,difficulty)
      values($1,$2,$3,'published',1,$4,$5,$4,$6,$7,2)`,item,q.skillId,q.type,code,q.templateId,q.prompt,JSON.stringify(config));
    await query('insert into assessment_pool_items values($1,$2,true)',pools[q.mode],item);
    await query('insert into assessment_blueprint_items values($1,$2,1)',blueprints[q.mode],item);
    if(q.review)await query('insert into assessment_blueprint_items values($1,$2,1)',blueprints.chapter_review,item);
    if(q.formId)await query('insert into assessment_form_items values($1,$2)',q.formId,item);
    await query('insert into item_curriculum_scopes(item_id,subject_program_id,unit_id,is_primary) values($1,$2,$3,true)',
      item,subjectProgramId,unitId);
    await query('insert into item_answer_keys(item_id,answer) values($1,$2)',item,JSON.stringify(q.key));
    for(const [i,label] of (q.choices??[]).entries())
      await query('insert into item_options values($1,$2,$3,$4)',item,String.fromCharCode(65+i),label,i+1);
    if(q.mode==='practice'){
      const skill=c.skills.find(s=>s.id===q.skillId);
      await query("insert into item_template_remediation_guides values($1,$2,'published',null,1,$3,$4,$5,$6,$7,'[]')",
        q.guideId,q.templateId,skill.title,'Բացատրի՛ր ընտրությունդ։',q.hint,skill.strategy,skill.example);
    }
    await query("insert into item_versions values($1,1,jsonb_build_object('item',jsonb_build_object('skill_id',$2::uuid,'difficulty',2)))",
      item,q.skillId);
  }
}

export async function openClassroom(){
  if(process.env.PHASE3_POSTGRES_17_CI==='1')throw Error('This local classroom requires in-memory PGlite');
  const courses=[compileCourse(algebra,60000),compileCourse(armenian,70000)];
  const f=await acceptanceFixture();
  try{
    await installV2(f.db);
    await installTyped(f.db);
    await installArrangement(f.db);
    await installExactNumber(f.db);
    await f.db.exec(readFileSync('supabase/updates/sql/20261201180239_practice_skill_selection.sql','utf8'));
    // The reduced fixture schema omits the authoring profile column.
    await f.db.exec('alter table item_templates add column generation_config jsonb');
    for(const course of courses)await installCourse(f.db,course);
    return {...f,courses};
  }catch(error){
    await f.close();
    throw error;
  }
}
