// Local inactive packet check. Inputs and keys stay outside the public repository.
// Run the private Fraction oracle first, then: node scripts/content/validate-algebra-7-chapter-01.mjs PRIVATE_DIRECTORY
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gradeExactNumber,normalizeExactNumber,validateExactNumberKey} from '../../supabase/functions/_shared/exact-number.mjs';
import {validateTeacherTaskDefinition} from '../../supabase/functions/_shared/teacher-task-definition.mjs';
import {database} from '../../tests/fixtures/exact-number-db.mjs';
import {fixture as materialFixture,id} from '../../tests/fixtures/unit-materials-api.mjs';

assert.ok(process.argv[2],'Supply the restricted Chapter 1 authoring directory');
const root=resolve(process.argv[2]),read=n=>readFileSync(resolve(root,n)),json=n=>JSON.parse(read(n));
const hash=x=>createHash('sha256').update(x).digest('hex');
const packet=json('chapter1-practice.json'),oracle=json('content-oracle-validation.json'),material=json('guides-and-worked-tasks.json');
assert.equal(oracle.passed,true);assert.equal(oracle.packetSha256,hash(read('chapter1-practice.json')));
assert.equal(packet.published,false);assert.equal(packet.productionTouched,false);assert.equal(packet.policy.approved,false);
const skills=new Set(packet.skills.map(s=>s.code));assert.equal(skills.size,8);
assert.equal(material.guides.length,8);assert.equal(material.teacherTasks.length,8);
assert.equal(new Set(packet.items.map(i=>i.code)).size,packet.items.length);
const oracles=new Map(oracle.cases.map(c=>[c.code,c]));
let numericItems=0,gradingChecks=0,choices=0,guideQa=0;
const db=await database();
try{
 for(const item of packet.items){
  assert.equal(item.purpose,'practice');assert.equal(item.approved,false);assert.ok(skills.has(item.skill));
  assert.equal(item.source.bookSha256,packet.sourceBook.sha256);
  if(item.responseType==='single_choice'){
   assert.ok(item.options.some(o=>o.key===item.key.value));assert.equal(new Set(item.options.map(o=>o.text)).size,item.options.length);choices++;continue;
  }
  assert.equal(item.responseType,'exact_number');numericItems++;
  validateExactNumberKey(item.responseDefinition,item.key);
  const check=oracles.get(item.code);assert.ok(check,item.code);
  assert.deepEqual(normalizeExactNumber(item.key.value),check.canonical,item.code);
  for(const [value,correct] of [[item.key.value,true],[check.equivalent,true],[check.wrong,false]]){
   const response={schemaVersion:item.responseDefinition.schemaVersion,value};
   const js=gradeExactNumber(item.responseDefinition,item.key,response);
   const sql=(await db.query('select private.grade_exact_number($1,$2,$3) result',[item.responseDefinition,item.key,response].map(x=>JSON.stringify(x)))).rows[0].result;
   assert.deepEqual(sql,js,item.code);assert.equal(js.correct,correct,item.code);assert.equal(js.score,correct?1:0,item.code);gradingChecks++;
  }
 }
}finally{await db.close();}

const f=await materialFixture();
try{
 const row=(await f.db.query('select to_jsonb(m) m from unit_material_versions m where id=$1',[id(2000)])).rows[0].m;
 for(const guide of material.guides){
  assert.ok(skills.has(guide.localSkill));assert.deepEqual(guide.definition.outcomes,[guide.localSkill]);
  assert.equal(guide.definition.locale,'hy');assert.equal(guide.definition.schemaVersion,'teaching-guide-v1');
  // Scope IDs/codes are synthetic aliases only; the proposed Algebra curriculum is not registered.
  const record={...row,definition:{...guide.definition,outcomes:row.definition.outcomes},review_package:{sourceReference:'Algebra7 2023 Chapter1; exact source map in draft packet',comparisonReference:'Local automated source/whole-bank review; no owner or SME approval'}};
  const issues=(await f.db.query('select private.unit_material_issues(jsonb_populate_record(null::unit_material_versions,$1::jsonb)) issues',[JSON.stringify(record)])).rows[0].issues;
  assert.deepEqual(issues,[],guide.id);guideQa++;
 }
}finally{await f.db.close();}
for(const task of material.teacherTasks){assert.ok(skills.has(task.localSkill));assert.equal(task.optional,true);assert.equal(task.definition.assessment.kind,'feedback');assert.equal(validateTeacherTaskDefinition(task.definition).valid,true,task.id);}
const report={schemaVersion:'haiedu-algebra7-content-check-v1',passed:true,practiceItems:packet.items.length,numericItems,singleChoiceItems:choices,jsSqlGradingChecks:gradingChecks,independentArithmeticChecks:oracle.arithmeticChecks,guideQa,teacherTaskContracts:material.teacherTasks.length,packetSha256:hash(read('chapter1-practice.json')),guidesAndTasksSha256:hash(read('guides-and-worked-tasks.json')),scope:'Inactive authored practice; PGlite SQL with synthetic scope aliases; no real browser/backend or production content registration claimed',choiceSemanticReview:'Separate automated author/reviewer read, not inferred from key membership',productionTouched:false};
writeFileSync(resolve(root,'content-validation.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
