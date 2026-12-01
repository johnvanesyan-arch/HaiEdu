// Bounded private content checks; not independent semantic/SME or database QA.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gradeExactNumber,validateExactNumberKey,normalizeExactNumber} from '../../supabase/functions/_shared/exact-number.mjs';
import {validateTeacherTaskDefinition} from '../../supabase/functions/_shared/teacher-task-definition.mjs';

assert.ok(process.argv[2],'Supply the restricted Chapter3 packet directory');
const root=resolve(process.argv[2]);
const read=n=>readFileSync(resolve(root,n));
const json=n=>JSON.parse(read(n));
const sha=b=>createHash('sha256').update(b).digest('hex');
const practice=json('chapter3-practice.json'),starting=json('chapter3-starting-check.json');
const materials=json('guides-and-worked-tasks.json');
const skills=new Set(practice.skills.map(s=>s.code));
assert.equal(skills.size,5);assert.equal(practice.items.length,32);assert.equal(starting.items.length,10);
for(const packet of [practice,starting]){assert.equal(packet.published,false);assert.equal(packet.productionTouched,false);assert.equal(packet.policy.ownerAccepted,false);}
const all=[...practice.items,...starting.items];
assert.equal(new Set(all.map(i=>i.code)).size,42);
let exactNumberItems=0,singleChoiceItems=0,numericResponseChecks=0;
for(const item of all){
 assert.ok(skills.has(item.skill),item.code);assert.equal(item.approved,false);
 assert.equal(item.source.bookSha256,practice.sourceBook.sha256);
 assert.equal(item.source.chapter,3);assert.equal(item.source.section,item.lesson);
 assert.ok(item.feedback && item.profile.family && item.source.printedPages.length);
 assert.ok(item.source.printedPages.every(p=>Number.isInteger(p)&&p>=70&&p<=89));
 assert.equal(item.profile.independentNewOutcomeClaimed,false);
 const extension=['ALG7-U03-S04','ALG7-U03-S05'].includes(item.skill);
 assert.equal(item.profile.textbookExtension,extension);
 if(extension){assert.deepEqual(item.source.programmeReferences,[]);assert.deepEqual(item.source.supportingProgrammeReferences,['programme-t5-r6']);}
 if(item.purpose==='practice')assert.ok(item.hint,item.code);
 else{assert.equal(item.purpose,'diagnostic');assert.ok(['DA','DB'].includes(item.form));assert.equal(item.hint,'');}
 if(item.responseType==='single_choice'){
  singleChoiceItems++;assert.equal(new Set(item.options.map(o=>o.text)).size,item.options.length);
  assert.equal(new Set(item.options.map(o=>o.key)).size,item.options.length);
  assert.equal(item.options.filter(o=>o.key===item.key.value).length,1);
 }else{
  exactNumberItems++;assert.equal(item.responseType,'exact_number');validateExactNumberKey(item.responseDefinition,item.key);
  const {numerator,denominator}=normalizeExactNumber(item.key.value);
  const equivalent=`${BigInt(numerator)*2n}/${BigInt(denominator)*2n}`;
  const wrong=`${BigInt(numerator)+BigInt(denominator)}/${denominator}`;
  for(const [value,correct] of [[item.key.value,true],[equivalent,true],[wrong,false]]){
   assert.equal(gradeExactNumber(item.responseDefinition,item.key,{schemaVersion:item.key.schemaVersion,value}).correct,correct,item.code);numericResponseChecks++;
  }
 }
}
for(const form of ['DA','DB']){
 const rows=starting.items.filter(i=>i.form===form);assert.equal(rows.length,5);
 assert.deepEqual(new Set(rows.map(i=>i.skill)),skills);assert.deepEqual(starting.forms[form],rows.map(i=>i.code));
}
assert.equal(starting.forms.DA.filter(code=>starting.forms.DB.includes(code)).length,0);
assert.equal(starting.formEquivalenceClaimed,false);assert.equal(starting.newIndependentReasoningCoverage,0);
assert.equal(materials.guides.length,5);assert.equal(materials.teacherTasks.length,5);
for(const guide of materials.guides){
 assert.ok(skills.has(guide.localSkill));assert.equal(guide.definition.schemaVersion,'teaching-guide-v1');
 assert.equal(guide.definition.locale,'hy');assert.deepEqual(guide.definition.outcomes,[guide.localSkill]);
 assert.ok(guide.definition.text && guide.definition.workedExample && guide.definition.source);
}
for(const task of materials.teacherTasks){
 assert.ok(skills.has(task.localSkill));assert.equal(task.optional,true);assert.equal(task.definition.assessment.kind,'feedback');
 const v=validateTeacherTaskDefinition(task.definition);assert.equal(v.valid,true,`${task.id}: ${JSON.stringify(v.errors)}`);
}
const files=['chapter3-practice.json','chapter3-starting-check.json','guides-and-worked-tasks.json'];
const report={schemaVersion:'haiedu-algebra7-chapter3-content-contract-check-v1',passed:true,practiceItems:32,
 startingCandidates:10,forms:2,itemsPerForm:5,exactNumberItems,singleChoiceItems,numericResponseChecks,guides:5,teacherTaskContracts:5,
 sourceFilesSha256:Object.fromEntries(files.map(f=>[f,sha(read(f))])),
 scope:'Current exact-number JS and teacher-task contracts on new private content only; no database/browser/production/SME claim',
 independentlyProvesMathematicalKeys:false,ownerAcceptance:false,productionTouched:false};
writeFileSync(resolve(root,'content-contract-validation.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
