// Disposable course configuration. Only the existing assessment contracts cross
// the boundary into the learning engine. Never send these source objects to a page.
import {id} from '../../tests/fixtures/governed-session-db.mjs';
import {ASSESSMENT_POLICY_SCHEMA_V5,readAssessmentPolicy} from '../../supabase/functions/_shared/assessment-policy.mjs';
import {EXACT_NUMBER_VERSION,validateExactNumberKey} from '../../supabase/functions/_shared/exact-number.mjs';
import {TYPED_FIELDS_VERSION,validateTypedKey} from '../../supabase/functions/_shared/typed-fields.mjs';

const authoringProfileVersion='haiedu-evidence-blueprint-v1';
const purposes=new Set(['core_understanding','application','misconception_diagnosis','transfer_reasoning']);
const text=value=>typeof value==='string' && value.trim().length>0;
const signature=value=>value.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
function check(ok,message){
  if(!ok)throw Error('Invalid local course: '+message);
}

function answerContract(question){
  check(['choices','exact','accepted'].filter(k=>Object.hasOwn(question,k)).length===1,'response type');
  if(question.choices){
    const options=question.choices;
    check(Array.isArray(options)&&options.length>=2&&options.length<=5&&options.every(text)
      &&new Set(options.map(signature)).size===options.length,'choices');
    // Canonical order stays server-side. The normal session service shuffles it.
    return {type:'single_choice',key:{value:'A'},config:{}};
  }
  if(question.exact!==undefined){
    const schemaVersion=EXACT_NUMBER_VERSION;
    const responseDefinition={schemaVersion,locale:'hy',label:'Պատասխան',maxLength:160};
    const key=validateExactNumberKey(responseDefinition,{schemaVersion,value:question.exact});
    return {type:'exact_number',key,config:{responseDefinition}};
  }
  const schemaVersion=TYPED_FIELDS_VERSION;
  const responseDefinition={schemaVersion,locale:'hy',layout:'short_answer',
    fields:[{id:'answer',label:'Պատասխան',maxLength:80}]};
  const normalization={trim:true,collapseWhitespace:false,apostrophes:false,caseMode:'sensitive'};
  const key=validateTypedKey(responseDefinition,{schemaVersion,fields:{answer:{accepted:question.accepted,normalization}}});
  return {type:'typed_fields',key,config:{responseDefinition}};
}

const modes=['diagnostic','practice','chapter_review','mastery_check'];
function contract(course,scope,skills,items,mode){
  const groups=skills.map(({id:skillId,code,title})=>({key:code.toLowerCase(),label:title,skillIds:[skillId]}));
  const deliveredSkillIds=skills.map(s=>s.id);
  const required=Object.fromEntries(skills.map(s=>[s.id,1]));
  const hintsAllowed=mode==='practice'||mode==='chapter_review';
  const responseTypes=[...new Set(items.map(i=>i.type))];
  const responseCapabilities=Object.fromEntries(items.filter(i=>i.config.responseDefinition)
    .map(i=>[i.type,i.config.responseDefinition.schemaVersion]));
  const plannedQuestionCount=mode==='practice'?8:mode==='mastery_check'?items.length/3:items.length;
  const policy={schemaVersion:ASSESSMENT_POLICY_SCHEMA_V5,...scope,version:course.version,mode,
    policyKey:'local-'+course.slug+'-'+mode+'-v'+course.version,
    plannedQuestionCount,deliveredSkillIds,reportingGroups:groups,hintsAllowed,baselineRequired:mode!=='diagnostic',
    responseTypes,responseCapabilities,scoringStrategy:'normalized-item-score-v1',itemWeight:1};
  if(!hintsAllowed){
    policy.questionCountBySkill=Object.fromEntries(skills.map(s=>[s.id,mode==='diagnostic'?s.diagnostic.length:2]));
    if(mode==='diagnostic')policy.maximumCompletedBaselines=1;
    else Object.assign(policy,{minimumPercent:course.minimumPercent,minimumCorrectBySkill:required,
      scoredSkillIds:deliveredSkillIds,readinessSkillIds:deliveredSkillIds});
  }
  return readAssessmentPolicy({assessmentPolicy:policy},{...scope,mode});
}

// IDs come exclusively from a range reserved within the synthetic fixture.
// One initial form and three whole, disjoint attempts. Review deliberately
// draws two examples per required skill from Practice, never from those forms.
export function compileCourse(course,base){
  check(course.localOnly===true&&course.version===1&&text(course.source),'scope');
  check(Number.isSafeInteger(base)&&base>=60000&&base<100000,'synthetic identity');
  const uuid=n=>id(base+n);
  const scope={subjectProgramId:uuid(1),curriculumReleaseId:uuid(2),unitId:uuid(3),
    learningModelConfigurationId:uuid(4),academicMasteryPolicyId:uuid(5)};
  const {curriculumReleaseId,unitId}=scope;
  const selection={enrollmentId:uuid(6),curriculumReleaseId,unitId};
  const href='/course.html?'+new URLSearchParams({enrollment:selection.enrollmentId,release:curriculumReleaseId,unit:unitId});
  const skills=course.skills.map((s,n)=>({...s,id:uuid(100+n)}));
  const required=skills.filter(s=>s.required);
  check(required.length>0&&skills.length<100,'skills');
  const forms={diagnostic:[uuid(20)],mastery_check:[uuid(21),uuid(22),uuid(23)]};
  const prompts=new Set(),questions=new Map();
  for(const [n,skill] of skills.entries()){
    check(skill.code==='S'+String(n+1).padStart(2,'0')&&text(skill.title)&&typeof skill.required==='boolean','skill');
    check(text(skill.strategy)&&text(skill.example),'missing recovery steps');
    check(skill.practice.length>=4&&skill.diagnostic.length===(skill.required?required[0].diagnostic.length:0)
      &&skill.mastery.length===3&&skill.mastery.every(pair=>pair.length===(skill.required?2:0)),'skill coverage');
    function add(mode,bank,formId){
      for(const [position,q] of bank.entries()){
        check(text(q.prompt)&&!prompts.has(signature(q.prompt)),'missing or repeated prompt');
        prompts.add(signature(q.prompt));
        if(mode==='practice')check(text(q.hint)&&text(q.worked)
          &&new Set([q.hint,skill.strategy,skill.example,q.worked].map(signature)).size===4,'missing or repeated practice help');
        else check(!('hint' in q||'worked' in q),'help on independent item');
        check(purposes.has(q.evidencePurpose),'evidence purpose');
        const template={authoringProfileVersion,evidenceBlueprintPolicy:'distinct-purpose-v1',
          requiredEvidencePurposes:[q.evidencePurpose],enforceUniqueEvidencePurposes:true};
        const i=questions.size;
        check(i<500,'fixture size');
        const itemId=uuid(1000+i);
        questions.set(itemId,{...q,...answerContract(q),template,id:itemId,mode,formId,skillId:skill.id,
          review:mode==='practice'&&skill.required&&position<2,
          templateId:uuid(2000+i),familyId:uuid(3000+i),guideId:uuid(4000+i)});
      }
    }
    add('diagnostic',skill.diagnostic,forms.diagnostic[0]);
    add('practice',skill.practice,null);
    skill.mastery.forEach((bank,i)=>add('mastery_check',bank,forms.mastery_check[i]));
  }
  const policies={},pools={},blueprints={};
  for(const [i,mode] of modes.entries()){
    const items=[...questions.values()].filter(q=>mode==='chapter_review'?q.review:q.mode===mode);
    policies[mode]=contract(course,scope,mode==='practice'?skills:required,items,mode);
    pools[mode]=mode==='chapter_review'?pools.practice:uuid(30+i);
    blueprints[mode]=uuid(40+i);
  }
  return {...course,scope,selection,href,skills,questions,policies,pools,forms,blueprints,
    subjectId:uuid(7),classId:uuid(8),assignmentId:uuid(9),authorizationId:uuid(10),bindingId:uuid(11)};
}
