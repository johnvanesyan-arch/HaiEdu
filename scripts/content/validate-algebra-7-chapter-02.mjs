// Content-package checks only. Inputs/answer keys remain outside Git.
// This does not replace independent mathematical/semantic or registered-row QA.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gradeExactNumber,validateExactNumberKey,normalizeExactNumber} from '../../supabase/functions/_shared/exact-number.mjs';
import {validateTeacherTaskDefinition} from '../../supabase/functions/_shared/teacher-task-definition.mjs';

assert.ok(process.argv[2],'Supply the restricted Chapter2 packet directory');
const root=resolve(process.argv[2]);
const read=n=>readFileSync(resolve(root,n));
const json=n=>JSON.parse(read(n));
const sha=b=>createHash('sha256').update(b).digest('hex');
const practice=json('chapter2-practice.json'),starting=json('chapter2-starting-check.json');
const materials=json('guides-and-worked-tasks.json');
const skills=new Set(practice.skills.map(s=>s.code));
assert.equal(skills.size,9);assert.equal(practice.items.length,60);assert.equal(starting.items.length,18);
assert.equal(practice.published,false);assert.equal(starting.published,false);
assert.equal(practice.policy.ownerAccepted,false);assert.equal(starting.policy.ownerAccepted,false);
const all=[...practice.items,...starting.items];
assert.equal(new Set(all.map(x=>x.code)).size,78);
let exactNumberItems=0,singleChoiceItems=0,numericResponseChecks=0;
for(const item of all){
 assert.ok(skills.has(item.skill),item.code);assert.equal(item.approved,false);
 assert.equal(item.source.bookSha256,practice.sourceBook.sha256);
 assert.equal(item.source.chapter,2);assert.equal(item.source.section,item.lesson);
 assert.ok(item.feedback && item.profile.family && item.source.printedPages.length);
 assert.ok(item.source.printedPages.every(p=>Number.isInteger(p)&&p>=38&&p<=69));
 assert.equal(item.profile.independentNewOutcomeClaimed,false);
 if(item.purpose==='practice')assert.ok(item.hint,item.code);
 else{assert.equal(item.purpose,'diagnostic');assert.ok(['DA','DB'].includes(item.form));assert.equal(item.hint,'');assert.equal(item.profile.textbookExtension,false);}
 if(item.responseType==='single_choice'){
  singleChoiceItems++;assert.equal(new Set(item.options.map(o=>o.text)).size,item.options.length);
  assert.equal(new Set(item.options.map(o=>o.key)).size,item.options.length);
  assert.equal(item.options.filter(o=>o.key===item.key.value).length,1);
 }else{
  exactNumberItems++;assert.equal(item.responseType,'exact_number');
  validateExactNumberKey(item.responseDefinition,item.key);
  const {numerator,denominator}=normalizeExactNumber(item.key.value);
  const equivalent=`${BigInt(numerator)*2n}/${BigInt(denominator)*2n}`;
  const wrong=`${BigInt(numerator)+BigInt(denominator)}/${denominator}`;
  for(const [value,correct] of [[item.key.value,true],[equivalent,true],[wrong,false]]){
   const got=gradeExactNumber(item.responseDefinition,item.key,{schemaVersion:item.key.schemaVersion,value});
   assert.equal(got.correct,correct,item.code);numericResponseChecks++;
  }
 }
}
for(const form of ['DA','DB']){
 const rows=starting.items.filter(i=>i.form===form);assert.equal(rows.length,9);
 assert.deepEqual(new Set(rows.map(i=>i.skill)),skills);
 assert.deepEqual(starting.forms[form],rows.map(i=>i.code));
}
assert.equal(new Set(starting.forms.DA.filter(c=>starting.forms.DB.includes(c))).size,0);
assert.equal(materials.guides.length,9);assert.equal(materials.teacherTasks.length,9);
for(const guide of materials.guides){
 assert.ok(skills.has(guide.localSkill));assert.equal(guide.definition.schemaVersion,'teaching-guide-v1');
 assert.equal(guide.definition.locale,'hy');assert.deepEqual(guide.definition.outcomes,[guide.localSkill]);
 assert.ok(guide.definition.text && guide.definition.workedExample && guide.definition.source);
}
for(const task of materials.teacherTasks){
 assert.ok(skills.has(task.localSkill));assert.equal(task.optional,true);
 assert.equal(task.definition.assessment.kind,'feedback');
 const validation=validateTeacherTaskDefinition(task.definition);
 assert.equal(validation.valid,true,`${task.id}: ${JSON.stringify(validation.errors)}`);
}
const files=['chapter2-practice.json','chapter2-starting-check.json','guides-and-worked-tasks.json'];
const report={schemaVersion:'haiedu-algebra7-chapter2-content-contract-check-v1',passed:true,
 practiceItems:60,startingCandidates:18,forms:2,itemsPerForm:9,exactNumberItems,singleChoiceItems,numericResponseChecks,
 guides:9,teacherTaskContracts:9,sourceFilesSha256:Object.fromEntries(files.map(f=>[f,sha(read(f))])),
 scope:'Current exact-number JS and teacher-task contracts on private new content only; no database/browser/production/SME claim',
 independentlyProvesMathematicalKeys:false,ownerAcceptance:false,productionTouched:false};
writeFileSync(resolve(root,'content-contract-validation.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
