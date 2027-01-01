import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessmentRules,assessmentSkillRules,assessmentResultMarkup,assessmentScopeText,assessmentScopeMarkup,assessmentGroupMarkup} from '../web/assessment-reporting.mjs';
import {renderEvidenceGroups} from '../web/analytics-provenance.mjs';

const manifest=JSON.parse(readFileSync('docs/content/english-7-unit-01-release-configuration.json','utf8'));
const policy=manifest.policies.find(p=>p.mode==='mastery_check');
const groups=policy.reportingGroups.map(g=>({key:g.key,label:g.label,earned:0,possible:g.skillIds.reduce((n,id)=>n+policy.questionCountBySkill[id],0),percent:0,determinesPass:true}));
const result=()=>({schemaVersion:'haiedu-assessment-result-v3',passed:true,score:{earned:22.5,possible:28,percent:80.36},groups:structuredClone(groups)});

test('English rules present the approved four-domain 5/15/4/4 scope without claiming writing or speaking',()=>{
 const html=assessmentRules(policy);
 for(const expected of ['Բառապաշար՝ 5 հարց','Քերականություն՝ 15 հարց','Ընթերցանություն՝ 4 հարց','Ունկնդրում՝ 4 հարց','80%',assessmentScopeText])assert.ok(html.includes(expected));
 assert.doesNotMatch(html,/ENG7|CEFR|Գրավոր խոսք|Բանավոր խոսք/);
 assert.deepEqual(groups.map(g=>g.possible),[5,15,4,4]);
});

test('v2/v3/v4/v5 and legacy skill requirements use governed names and retain every exact minimum once',()=>{
 const ids=Object.keys(policy.minimumCorrectBySkill);
 const skills=ids.map((id,i)=>({id,code:'INTERNAL-'+i,nameHy:i===0?'<img>Meaning':`Readable skill ${i+1}`}));
 const original=structuredClone(policy);
 for(const schemaVersion of ['haiedu-assessment-policy-v2','haiedu-assessment-policy-v3','haiedu-assessment-policy-v4','haiedu-assessment-policy-v5']){
  const html=assessmentRules({...policy,schemaVersion},skills);
  assert.match(html,/<details class="assessment-skill-rules"><summary>/);
  assert.doesNotMatch(html,/INTERNAL-|<img>|assessment-skill-rules" open/);
  for(const[id,n]of Object.entries(policy.minimumCorrectBySkill)){
   const i=ids.indexOf(id),label=i===0?'&lt;img&gt;Meaning':`Readable skill ${i+1}`;
   assert.equal(html.split(`<li>${label}՝ ${n}</li>`).length-1,1);
  }
 }
 const legacy=assessmentSkillRules({...policy,schemaVersion:'haiedu-assessment-policy-v1'},skills);
 assert.match(legacy,/&lt;img&gt;Meaning/);assert.doesNotMatch(legacy,/INTERNAL-/);
 const absent=assessmentSkillRules({minimumCorrectBySkill:{unknown:0}},[]);
 assert.match(absent,/Հմտություն 1՝ 0/);assert.doesNotMatch(absent,/unknown|undefined/);
 assert.deepEqual(policy,original);
});

test('v5 exact numeric rules use configured point thresholds without claiming component partial credit',()=>{
 const html=assessmentRules({...policy,schemaVersion:'haiedu-assessment-policy-v5',responseTypes:['exact_number'],minimumPercent:65});
 assert.match(html,/առավելագույն միավորը 1 է/);assert.match(html,/65%/);assert.doesNotMatch(html,/ըստ ճիշտ լրացված մասերի բաժնի/);assert.ok(html.includes(assessmentScopeText));
});

test('display follows the saved pass decision even when rounded percentage looks sufficient',()=>{
 const saved=result();saved.passed=false;saved.score={earned:26,possible:28,percent:92.86};
 assert.match(assessmentResultMarkup(saved),/Ստուգումը դեռ չի հանձնվել/);
 saved.score={earned:22.3888,possible:28,percent:80};
 const html=assessmentResultMarkup(saved);assert.match(html,/Ստուգումը դեռ չի հանձնվել/);assert.doesNotMatch(html,/Ստուգումը հանձնված է/);
 assert.ok(html.includes(assessmentScopeText));
});

test('completed Diagnostic is descriptive even with perfect scores; Mastery is explicitly scoped',()=>{
 const saved=result();saved.score=null;saved.passed=null;saved.groups.forEach(g=>{g.earned=g.possible;g.percent=100;g.determinesPass=false;});
 const diagnostic=assessmentResultMarkup(saved);
 assert.doesNotMatch(diagnostic,/Ստուգումը հանձնված է|Ստուգումը դեռ չի հանձնվել|հանձնելիս/);
 assert.ok(diagnostic.includes(assessmentScopeText));
 const mastery=assessmentResultMarkup(result());assert.match(mastery,/Ստուգումը հանձնված է · 22.5\/28 միավոր/);
 for(const g of groups)assert.ok(mastery.includes(g.label));
});

test('historical v2 results retain their own assessed denominator and supporting groups',()=>{
 const saved={schemaVersion:'haiedu-assessment-result-v2',passed:true,score:{correct:8,answered:10,percent:80},overallScore:{correct:14,answered:16,percent:87.5},groups:[{label:'Mandatory',correct:8,answered:10,percent:80,determinesPass:true},{label:'Supporting',correct:2,answered:2,percent:100,determinesPass:false},{label:'Additional',correct:4,answered:4,percent:100,determinesPass:false}]};
 const html=assessmentResultMarkup(saved);assert.match(html,/Ստուգումը հանձնված է · 8\/10/);assert.match(html,/Supporting՝ 2\/2/);assert.match(html,/Additional՝ 4\/4/);assert.doesNotMatch(html,/14\/16/);assert.ok(html.includes(assessmentScopeText));
});

test('teacher and school aggregate renderer keeps saved group scopes separate',()=>{
 const root={innerHTML:''};
 renderEvidenceGroups(root,{analytics:{evidenceGroups:[{mode:'mastery_check',sessions:2,correct:42,answered:56,accuracy:75,reportingGroups:groups,passScore:{earned:45,possible:56},masteryPassed:1,contract:{policyBindingId:'english-fixture'}},{mode:'mastery_check',sessions:1,correct:8,answered:10,accuracy:80,reportingGroups:[{label:'Different scope',correct:8,answered:10,determinesPass:true}],passScore:{correct:8,answered:10},masteryPassed:1,contract:{policyBindingId:'other-fixture'}}]}});
 assert.ok(root.innerHTML.includes(assessmentScopeText));assert.match(root.innerHTML,/Հանձնված ստուգումներ՝ 1\/2/);assert.match(root.innerHTML,/Հանձնված ստուգումներ՝ 1\/1/);assert.match(root.innerHTML,/Different scope՝ 8\/10/);
 for(const g of groups)assert.ok(root.innerHTML.includes(g.label));
});

test('configured group labels remain escaped and are not interpreted as a subject or HTML',()=>{
 const saved=result();saved.groups=[{...groups[0],label:'<img src=x onerror=alert(1)>',determinesPass:false}];
 const html=assessmentResultMarkup(saved);assert.doesNotMatch(html,/<img|հանձնելիս/);assert.match(html,/&lt;img/);
 assert.equal(assessmentResultMarkup(null),'');assert.equal(assessmentResultMarkup({schemaVersion:'unknown'}),'');
});

test('saved v2/v3 groups distinguish no assessment from a genuine zero without changing the saved result',()=>{
 for(const points of [false,true]){
  const group=points?{earned:0,possible:3}:{correct:0,answered:3};
  const empty=points?{earned:0,possible:0}:{correct:0,answered:0};
  const saved={schemaVersion:'haiedu-assessment-result-v'+(points?3:2),score:null,passed:null,groups:[{label:'Assessed',...group,percent:0},{label:'Other group',...empty,percent:null}]};
  const before=structuredClone(saved),html=assessmentResultMarkup(saved);
  assert.match(html,/Assessed՝ 0\/3(?: միավոր)? · 0%/);
  assert.match(html,/data-assessment-state="unassessed">Other group՝ Չի գնահատվել/);
  assert.doesNotMatch(html,/0\/0|Ստուգումը հանձնված է|Ստուգումը դեռ չի հանձնվել/);
  assert.deepEqual(saved,before);
 }
 for(const group of [{possible:null,earned:0},{possible:3,earned:null},{possible:0,earned:2}]){
  const html=assessmentGroupMarkup({label:'Unavailable',...group},{points:true});
  assert.match(html,/data-assessment-state="unavailable"/);assert.match(html,/Տվյալը հասանելի չէ/);assert.doesNotMatch(html,/Չի գնահատվել|NaN|undefined/);
 }
});

test('history can retain one accessible scope explanation while standalone results keep their full scope',()=>{
 const saved=result(),standalone=assessmentResultMarkup(saved),row=assessmentResultMarkup(saved,{includeScope:false});
 assert.ok(standalone.includes(assessmentScopeText));assert.ok(!row.includes(assessmentScopeText));
 const section=assessmentScopeMarkup({disclosure:true})+row+row;
 assert.equal((section.match(/data-assessment-scope/g)??[]).length,1);
 assert.match(section,/<details class="assessment-scope"><summary>Արդյունքների սահմանները<\/summary>/);
 assert.match(row,/Ստուգումը հանձնված է · 22.5\/28 միավոր/);
});

test('school and master aggregates use the same empty-group distinction without combining contracts or adding percentages',()=>{
 const payload={analytics:{evidenceGroups:[{mode:'practice',sessions:2,correct:0,answered:3,accuracy:0,reportingGroups:[{label:'Observed zero',earned:0,possible:3,percent:0},{label:'Not assessed',earned:0,possible:0,percent:null}],contract:{policyBindingId:'points-contract'}},{mode:'practice',sessions:1,correct:2,answered:3,accuracy:66.67,reportingGroups:[{label:'Legacy group',correct:2,answered:3},{label:'Legacy empty',correct:0,answered:0}],contract:{policyBindingId:'legacy-contract'}}]}};
 const before=structuredClone(payload),root={innerHTML:''};renderEvidenceGroups(root,payload);
 assert.match(root.innerHTML,/Observed zero՝ 0\/3 միավոր<\/p>/);assert.match(root.innerHTML,/Legacy group՝ 2\/3/);
 assert.equal((root.innerHTML.match(/data-assessment-state="unassessed"/g)??[]).length,2);
 assert.doesNotMatch(root.innerHTML,/0\/0|Ստուգումը հանձնված է|Ստուգումը դեռ չի հանձնվել/);
 assert.ok(root.innerHTML.includes('points-contract')&&root.innerHTML.includes('legacy-contract'));
 assert.deepEqual(payload,before);
});

// 16.5B review, Phase 4 (R3/R4): student results omit unassessed groups and a pass-determining
// group that only repeats the overall score; teacher output (default options) is unchanged.
test('student results drop unassessed groups and a group that repeats the score; teachers keep both',()=>{
  const result={schemaVersion:'haiedu-assessment-result-v3',score:{earned:22.3888,possible:28,percent:80},passed:false,groups:[
    {label:'Պարտադիր հմտություններ',earned:22.3888,possible:28,percent:80,determinesPass:true},
    {label:'Այլ հմտություն',earned:0,possible:0,percent:null,determinesPass:false}]};
  const student=assessmentResultMarkup(result,{hideUnassessed:true}),teacher=assessmentResultMarkup(result);
  assert.equal(student.match(/22\.39\/28/g).length,1);assert.doesNotMatch(student,/Չի գնահատվել|Պարտադիր հմտություններ/);assert.match(student,/Ստուգումը դեռ չի հանձնվել/);
  assert.equal(teacher.match(/22\.39\/28/g).length,2);assert.match(teacher,/Չի գնահատվել/);
  const differs={...result,groups:[{...result.groups[0],earned:20,percent:71.43}]};
  assert.match(assessmentResultMarkup(differs,{hideUnassessed:true}),/Պարտադիր հմտություններ՝ 20\/28/,'a group that differs from the score stays');
  const legacy={schemaVersion:'haiedu-assessment-result-v2',score:{correct:7,answered:8,percent:87.5},passed:true,groups:[{label:'Պարտադիր',correct:7,answered:8,percent:87.5,determinesPass:true}]};
  assert.equal(assessmentResultMarkup(legacy,{hideUnassessed:true}).match(/7\/8/g).length,1);assert.equal(assessmentResultMarkup(legacy).match(/7\/8/g).length,2);
  // Beside other assessed groups the required line stays: its label says what the score covers.
  const mixed={...legacy,groups:[...legacy.groups,{label:'Օժանդակ',correct:0,answered:2,percent:0,determinesPass:false}]};
  assert.match(assessmentResultMarkup(mixed,{hideUnassessed:true}),/Պարտադիր՝ 7\/8/);
});
