// Whole production modules, with an optional immutable before-source graph.
// No provider, browser, database or generated bundle is used here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,resolve} from 'node:path';
import {learningTextHy} from '../web/learning-copy.hy.mjs';
import {uiText} from '../web/interface-locale.mjs';

const web=resolve(dirname(fileURLToPath(import.meta.url)),'../web');
const owned=['learning-player.mjs','assessment-reporting.mjs','practice-selection.mjs','remediation-request.mjs','answer-response-recovery.mjs','typed-fields-ui.mjs','exact-number-ui.mjs','arrangement-ui.mjs','learning-stimulus.mjs','learning-audio.mjs','assessed-audio.mjs','learning-task-set.mjs'];
const beforeDir=process.env.LEARNING_COPY_BASELINE_DIR;
const manifest=beforeDir&&JSON.parse(readFileSync(resolve(beforeDir,'baseline-manifest.json'),'utf8'));
const sha=value=>createHash('sha256').update(value).digest('hex');
const urls=new Map();
function beforeUrl(name){
 if(urls.has(name))return urls.get(name);
 const hash=manifest.files['web/'+name],bytes=readFileSync(resolve(beforeDir,'blobs',hash));
 assert.equal(sha(bytes),hash,'immutable before source '+name);
 const source=bytes.toString().replace(/(from\s*['"])(\.\/[^'"]+)(['"])/g,(_,a,s,b)=>a+(owned.includes(s.slice(2))?beforeUrl(s.slice(2)):pathToFileURL(resolve(web,s)).href)+b);
 const url='data:text/javascript;base64,'+Buffer.from(source).toString('base64');urls.set(name,url);return url;
}
const current=Object.fromEntries(await Promise.all(owned.map(async name=>[name,await import(pathToFileURL(resolve(web,name)))])));
const before=manifest&&Object.fromEntries(await Promise.all(owned.map(async name=>[name,await import(beforeUrl(name))])));
let comparisons=0;
function same(name,method,args=[]){
 const input=structuredClone(args),actual=current[name][method](...args);
 if(before){assert.deepEqual(actual,before[name][method](...structuredClone(input)),name+' '+method);comparisons++;}
 assert.deepEqual(args,input,'renderer must not mutate input');return actual;
}
function sameError(name,method,args){
 let actual,old;try{current[name][method](...args);}catch(e){actual=e.message;}
 if(before){try{before[name][method](...args);}catch(e){old=e.message;}assert.equal(actual,old);comparisons++;}
 assert.equal(typeof actual,'string');return actual;
}

test('scoped learning catalogue is plaintext and every literal usage has exact named parameters',()=>{
 assert.ok(Object.isFrozen(learningTextHy));assert.equal(Object.keys(learningTextHy).length,165);
 const used=new Set();
 for(const name of owned){
  const source=readFileSync(resolve(web,name),'utf8');
  assert.doesNotMatch(source,/[\u0531-\u058f]/,'all fixed copy is scoped in '+name);
  assert.match(source,/import\s*\{learningTextHy\}\s*from\s*['"]\.\/learning-copy\.hy\.mjs['"]/);
  for(const match of source.matchAll(/uiText\('([^']+)'/g)){assert.ok(Object.hasOwn(learningTextHy,match[1]));used.add(match[1]);}
 }
 assert.deepEqual([...used].sort(),Object.keys(learningTextHy).sort());
 for(const[key,text]of Object.entries(learningTextHy)){
  assert.ok(key.startsWith('learning.'));assert.equal(typeof text,'string');assert.doesNotMatch(text,/<\/?[A-Za-z][^>]*>/);
  const names=[...text.matchAll(/\{([^{}]+)\}/g)].map(x=>x[1]),params=Object.fromEntries(names.map(x=>[x,'<Authored & English data>']));
  const value=uiText(key,names.length?params:undefined,learningTextHy);
  assert.equal(value,text.replace(/\{[^{}]+\}/g,'<Authored & English data>'));
 }
});

test('assessment summaries retain saved policy/result wording, escaping and optional states',()=>{
 for(const schemaVersion of ['haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5','unknown']){
  for(const minimumPercent of [null,0,65])for(const responseTypes of [['single_choice'],['typed_fields','matching','ordering']]){
   const policy={schemaVersion,minimumPercent,responseTypes,questionCountBySkill:{a:3,b:2},minimumCorrectBySkill:{a:1,b:0},scoredSkillIds:['a'],reportingGroups:[{label:'<Vocabulary & English>',skillIds:['a']},{label:'Հայերեն տվյալ',skillIds:['b']}]};
   const html=same('assessment-reporting.mjs','assessmentRules',[policy,[{id:'a',nameHy:'<Skill & name>'}]]);
   assert.doesNotMatch(html,/<Vocabulary|<Skill/);
  }
 }
 for(const label of [undefined,null,'English constructor <&>','Հայերեն տվյալ'])for(const score of [[0,0],[0,3],[2,3],[null,3],[4,3]])for(const points of [false,true]){
  const group={label,determinesPass:true,percent:0,...(points?{earned:score[0],possible:score[1]}:{correct:score[0],answered:score[1]})};
  const html=same('assessment-reporting.mjs','assessmentGroupMarkup',[group,{points}]);assert.doesNotMatch(html,/<&>/);
 }
 for(const points of [false,true])for(const passed of [false,true])for(const hideUnassessed of [false,true]){
  const total=points?{earned:1.25,possible:3,percent:41.67}:{correct:1,answered:3,percent:33.33};
  const result={schemaVersion:'haiedu-assessment-result-v'+(points?3:2),score:total,passed,groups:[{...total,label:'Saved <&> label',determinesPass:true},points?{earned:0,possible:0,label:'Empty'}:{correct:0,answered:0,label:'Empty'}]};
  same('assessment-reporting.mjs','assessmentResultMarkup',[result,{hideUnassessed}]);
  same('assessment-reporting.mjs','schoolAttemptMarkup',[{reporting:result}]);
  same('assessment-reporting.mjs','schoolCheckResultMarkup',[{assessmentResult:result,completedAt:'2026-11-20T12:00:00Z'}]);
 }
 for(const value of [undefined,null,{}, {assessmentResult:{}}, {result:'passed',percent:0}, {result:'failed',completedAt:'not-a-date'}]){
  same('assessment-reporting.mjs','schoolCheckResultMarkup',[value]);same('assessment-reporting.mjs','schoolAttemptMarkup',[value??{}]);
 }
 for(const disclosure of [false,true])same('assessment-reporting.mjs','assessmentScopeMarkup',[{disclosure}]);
});

test('typed, exact-number and arrangement renderers retain data and validation boundaries',()=>{
 const typed={schemaVersion:'haiedu-typed-fields-v1',layout:'short_answer',locale:'hy',fields:[{id:'answer',label:'English <field & name>',maxLength:12}]};
 const number={schemaVersion:'haiedu-exact-number-v1',locale:'hy',label:'English <number & name>',maxLength:50};
 for(const disabled of [false,true])for(const value of [undefined,null,'3/4','<English & Հայերեն>']){
  for(const[name,method,definition,response]of [['typed-fields-ui.mjs','typedFieldsMarkup',typed,{fields:{answer:value}}],['exact-number-ui.mjs','exactNumberMarkup',number,{value}]]){
   const html=same(name,method,[definition,response,disabled]);assert.doesNotMatch(html,/<field|<number|<English/);assert.match(html,/&lt;/);
  }
 }
 for(const reason of ['empty','malformed','zero_denominator','too_long','too_many_digits','unknown','constructor','toString'])same('exact-number-ui.mjs','exactNumberErrorMessage',[{reason}]);
 sameError('typed-fields-ui.mjs','typedFieldsMarkup',[{}]);sameError('exact-number-ui.mjs','exactNumberMarkup',[{}]);
 const matching={schemaVersion:'haiedu-matching-v1',locale:'hy',cardinality:'one_to_one',sources:[{id:'s1',label:'Source <&>'},{id:'s2',label:'Other'}],targets:[{id:'t1',label:'Target <&>'},{id:'t2',label:'Other'}]};
 const ordering={schemaVersion:'haiedu-ordering-v1',locale:'hy',segments:[{id:'s1',label:'First <&>'},{id:'s2',label:'Second'}]};
 for(const disabled of [false,true]){
  same('arrangement-ui.mjs','arrangementMarkup',['matching',matching,null,disabled]);
  same('arrangement-ui.mjs','arrangementMarkup',['matching',{...matching,cardinality:'many_to_one'},{schemaVersion:'haiedu-matching-v1',pairs:{s1:'t1',s2:'t1'}},disabled]);
  same('arrangement-ui.mjs','arrangementMarkup',['ordering',ordering,{schemaVersion:'haiedu-ordering-v1',sequence:['s2','s1']},disabled]);
 }
});

test('answer/hint/classifier messages keep codes, status semantics and authored labels unchanged',()=>{
 for(const code of ['invalid_numeric_format','answer_response_conflict','answer_result_unavailable','session_item_already_answered','constructor','private_canary'])for(const status of [0,401,403,408,409,422,429,503])for(const unknown of [false,true])same('answer-response-recovery.mjs','studentErrorMessage',[code,status,unknown]);
 const html=same('answer-response-recovery.mjs','numericAnswerInput',['English label <b>already escaped caller markup</b>']);assert.match(html,/English label <b>/);
 for(const data of [null,{},[],{session:{}},{practiceSelectionComplete:true},{practiceSelectionComplete:false,unitReadyForMasteryCheck:true},{unitReadyForMasteryCheck:true}])for(const mode of ['practice','diagnostic','mastery_check'])same('practice-selection.mjs','practiceSelectionComplete',[data,mode]);
 assert.equal(current['practice-selection.mjs'].practiceSelectionMessage.title,'Վարժանքի ընթացիկ նպատակներին հասել եք։');
 if(before)for(const[name,keys]of [['practice-selection.mjs',['practiceSelectionMessage']],['remediation-request.mjs',['hintConflictMessage','hintRefreshLabel']],['assessment-reporting.mjs',['assessmentScopeText']],['exact-number-ui.mjs',['exactNumberHelp']]])for(const key of keys){assert.deepEqual(current[name][key],before[name][key]);comparisons++;}
});

test('invalid audio decoding keeps fixed error and observer code; valid bytes retain exact MIME',()=>{
 for(const variant of [current,...(before?[before]:[])]){
  const reports=[];assert.throws(()=>variant['learning-audio.mjs'].decodeLearningAudio(new Blob(['x'],{type:'text/plain'}),new Response(), 'load',{report:(...args)=>reports.push(args)}));assert.deepEqual(reports,[['invalid_response',200]]);
  const input=new Blob(['fictional-audio'],{type:'application/octet-stream'}),output=variant['learning-audio.mjs'].decodeLearningAudio(input,new Response(null,{headers:{'X-HaiEdu-Audio-Type':'audio/wav'}}),'load');assert.equal(output.type,'audio/wav');assert.equal(output.size,input.size);
 }
 assert.equal(typeof current['learning-player.mjs'].mountLearningPlayer,'function');
 if(before)assert.ok(comparisons>=250,'whole-module before/current branches executed');
});
