import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateAdvice} from '../supabase/functions/academic-year-workspace/ai-gateway.mjs';

const skill='Կոտորակների գումարում',unit='Հանրահաշիվ';
const tip='Նախ համոզվիր, որ մասերը նույն չափի են։';
const learner={skill,unit,correct:3,total:5,missed:2,tip};
const summary={enrolled:10,active:7,completed:24,gaps:2,focus:skill};
const remediation={skill,prerequisite:'Կոտորակներ',learners:5,confidence:'strong',misconception:'Հայտարարների գումարում'};
const feedback={submitted:3,assigned:4,total:12,correct:9,skill};
const samples={hint:learner,explanation:learner,summary,remediation,feedback,author:{skill,unit}};
const failed={name:'Error',message:'advice_unavailable'};

function plain(output){
  assert.deepEqual(Object.keys(output),['text']);
  assert.match(output.text,/[Ա-ֆ]/u);
  assert.doesNotMatch(output.text,/[<>{}]|undefined|null|NaN/);
  assert.ok(output.text.length<=1400);
  return output.text;
}

test('all six simulated tasks give distinct, reproducible Armenian advice from scoped evidence',async()=>{
  const texts=new Set();
  for(const [task,facts] of Object.entries(samples)){
    const text=plain(await generateAdvice(task,facts));
    assert.ok(text.includes(skill));
    assert.equal(text,(await generateAdvice(task,{...facts})).text);
    texts.add(text);
  }
  assert.equal(texts.size,6);
});

test('post-work guidance separates a single miss, repeated misses, no successful responses and correct work',async()=>{
  const hint=plain(await generateAdvice('hint',learner));
  const explanation=plain(await generateAdvice('explanation',learner));
  assert.ok(hint.includes(tip)&&explanation.includes(tip));
  assert.match(explanation,/3 \/ 5/u);
  assert.ok(hint.length<explanation.length);
  const single={...learner,correct:4,missed:1,tip:null};
  const one=plain(await generateAdvice('explanation',single));
  assert.doesNotMatch(one,/Դասի հուշում/);
  assert.match(one,/երկու օրինակ/);
  const none=plain(await generateAdvice('explanation',{...single,total:1,correct:0}));
  assert.match(none,/0 \/ 1/);
  assert.notEqual(one,none);
  for(const task of ['hint','explanation']){
    const correct=plain(await generateAdvice(task,{...learner,correct:5,missed:0}));
    assert.doesNotMatch(correct,/սխալ|Դասի հուշում/);
  }
});

test('teacher advice distinguishes participation, tentative misconceptions, prerequisites and an editable exercise',async()=>{
  const classText=plain(await generateAdvice('summary',summary));
  assert.match(classText,/7 աշակերտ.*10-ից/);
  assert.match(classText,/24/);
  assert.match(classText,/Մնացած 3/);
  for(const enrolled of [0,20]){
    const empty=plain(await generateAdvice('summary',{enrolled,active:0,completed:0,gaps:0,focus:null}));
    assert.doesNotMatch(empty,/դժվարություն|սխալ/);
  }
  const proposal=plain(await generateAdvice('remediation',remediation));
  assert.ok(proposal.includes(remediation.prerequisite)&&proposal.includes(remediation.misconception));
  assert.match(proposal,/Հնարավոր/);
  const weaker=plain(await generateAdvice('remediation',{...remediation,prerequisite:null,misconception:null,confidence:'moderate'}));
  assert.match(weaker,/սահմանափակ/);
  assert.doesNotMatch(weaker,/սխալ պատկերացում|Կոտորակներ»/);
  const response=plain(await generateAdvice('feedback',feedback));
  assert.match(response,/9 \/ 12/);
  assert.match(response,/միայն հանձնված/);
  const draft=plain(await generateAdvice('author',samples.author));
  assert.match(draft,/Սևագիր/);
  assert.match(draft,/1\..*\n2\..*\n3\..*\nՍտուգեք/u);
  assert.ok(draft.includes(unit));
});

test('the provider boundary receives only immutable categories, never labels, tips, counts, selectors or learner data',async()=>{
  for(const [task,facts] of Object.entries(samples)){
    let captured;
    const requestFacts={...facts};
    const output=await generateAdvice(task,requestFacts,async request=>{
      captured=request;
      requestFacts.skill='Changed';
      requestFacts.missed=97;
      return {strategy:request.choices.at(-1)};
    });
    assert.ok(Object.isFrozen(captured)&&Object.isFrozen(captured.signals)&&Object.isFrozen(captured.choices));
    assert.deepEqual(Object.keys(captured).sort(),['choices','signals','task','version']);
    assert.equal(captured.version,'study-strategy-v1');
    assert.equal(captured.task,task);
    assert.doesNotMatch(JSON.stringify(captured),/[Ա-ֆ]|Changed/);
    assert.ok(Object.values(captured.signals).every(v=>typeof v==='boolean'||typeof v==='string'));
    assert.ok(plain(output).includes(skill));
    assert.doesNotMatch(output.text,/Changed|97/);
  }
});

test('adapter rejection, unexpected fields, free text and a strategy unsupported by current evidence fail closed',async()=>{
  const replies=[null,undefined,'hint',['lookBack'],{}, {strategy:'teachBack'},
    {strategy:'vary'},{strategy:'lookBack',score:1},{strategy:'lookBack',text:'not allowed'},
    {strategy:'<a href="/x">raw</a>'},{strategy:'lookBack', [Symbol()]:true}];
  for(const reply of replies)await assert.rejects(generateAdvice('hint',learner,async()=>reply),failed);
  await assert.rejects(generateAdvice('hint',learner,async()=>{throw Error('private provider message')}),failed);
  let called=false;
  await assert.rejects(generateAdvice('hint',learner,async()=>({get strategy(){called=true;return 'lookBack'}})),failed);
  assert.equal(called,false);
});

test('bad aggregates, unrecognized fields or unsafe labels fail before the adapter runs',async()=>{
  let calls=0;
  const adapter=()=>{calls++;return {strategy:'lookBack'}};
  const inputs=[
    ['assign',{}],['__proto__',{}],['toString',{}],['hint',null],['hint',{...learner,task:'hint'}],
    ['hint',{...learner,correct:0,missed:0}],['hint',{...learner,missed:3}],['hint',{...learner,total:0}],
    ['hint',{...learner,tip:'a'.repeat(301)}],['explanation',{...learner,correct:Infinity}],
    ['summary',{...summary,active:11}],['summary',{...summary,gaps:0}],['summary',{...summary,completed:2}],
    ['feedback',{...feedback,total:13.5}],['feedback',{...feedback,submitted:0}],
    ['feedback',{...feedback,assigned:1}],['remediation',{...remediation,confidence:'diagnosed'}],
    ['remediation',{...remediation,learners:1}],['author',{skill,unit,learnerId:'hidden'}],
    ['author',{get skill(){calls++;return skill},unit}],
    ...['','<b>Label</b>','abc@def','\u202eA','https://example.invalid','00000000-0000-4000-8000-000000002501'].map(
      value=>['author',{skill:value,unit}])
  ];
  for(const [task,facts] of inputs)await assert.rejects(generateAdvice(task,facts,adapter),failed);
  assert.equal(calls,0);
});

test('the same contract works for separate language and science releases with no cross-call context',async()=>{
  const scopes=[{skill:'Բայի ժամանակաձևեր',unit:'Խոսքի մասեր'},
    {skill:'Արագության համեմատում',unit:'Շարժում'}];
  const outputs=await Promise.all(scopes.map(s=>generateAdvice('author',s)));
  for(const [i,output] of outputs.entries()){
    const text=plain(output);
    assert.ok(text.includes(scopes[i].unit)&&text.includes(scopes[i].skill));
    assert.ok(!text.includes(scopes[1-i].skill));
  }
});

test('a stalled adapter is aborted and cannot hold the assistant request open',async()=>{
  let signal;
  const pending=generateAdvice('summary',summary,(_,options)=>{
    signal=options.signal;
    return new Promise(()=>{});
  });
  await assert.rejects(pending,failed);
  assert.equal(signal.aborted,true);
  plain(await generateAdvice('summary',summary));
});
