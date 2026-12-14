import test from 'node:test';
import assert from 'node:assert/strict';
import {progressMetrics} from '../supabase/functions/academic-year-workspace/progress24.mjs';

const origin=Date.parse('2026-01-05T12:00:00Z'), day=86400000;
const iso=ms=>new Date(ms).toISOString();
function cohort(n=5,school=false){
  return {
    role:school?'school_admin':'teacher',assignmentId:school?null:'class',
    learners:Array.from({length:n},(_,i)=>({id:'private-'+i,groupId:'class',name:'never-return-'+i})),
    units:[{id:'unit',title:'Unit'}],items:[],sessions:[],
  };
}
function add(f,i,d,mode,marks,{step=4000,ms=3000,modelId='m',unitId='unit',groupId='class',
  passed=null,blueprintId=unitId+'-'+mode}={}){
  const start=origin+day*d;
  const answers=[...marks].map((mark,j)=>{
    const itemId=blueprintId+'-'+j;
    if(!f.items.some(x=>x.id===itemId&&x.blueprintId===blueprintId))
      f.items.push({id:itemId,blueprintId,mode,unitId,skillId:j<2?'one':'two'});
    return {itemId,at:iso(start+(j+1)*step),ms,hint:false,correct:mark==='1'};
  });
  const s={id:'session-'+i+'-'+d+'-'+f.sessions.length,unitId,groupId,blueprintId,mode,
    learnerId:f.learners[i].id,modelId,passed,start:iso(start),end:iso(start+60000),answers};
  f.sessions.push(s);
  return s;
}
function example(n=10,school=false){
  const f=cohort(n,school);
  for(let i=0;i<n;i++){
    add(f,i,0,'diagnostic','1000');
    add(f,i,7,'practice','1111');
    add(f,i,12,'mastery_check','0000',{passed:false});
    add(f,i,30,'mastery_check','1101',{passed:i%2===0});
  }
  return f;
}
test('activity funnels, return window, paired growth and latest verified checks use distinct learners',()=>{
  const f=example(),p=progressMetrics(f);
  assert.deepEqual(p,{
    enrolled:10,active:10,completed:40,answers:160,activeSeconds:480,timedAnswers:160,
    retention:{eligible:10,returned:10,percent:100},rapidReviews:0,
    trend:['2026-01-05','2026-01-12','2026-02-02'].map((week,i)=>({week,active:10,completed:i===1?20:10})),
    baseline:{learners:10,percent:25},
    growth:{learners:10,baselinePercent:25,followupPercent:75,changePoints:50},
    mastery:{learners:10,passed:5,percent:50,lower:23.7,upper:76.3},
    byUnit:[],truncated:false,
  });
  assert.deepEqual(progressMetrics(example(10,true)),p);
  assert.doesNotMatch(JSON.stringify(p),/private-|never-return|learnerId|session-|blueprintId|itemId/);
  f.learners.push({...f.learners[0]});
  f.sessions.push(structuredClone(f.sessions[0]));
  f.sessions.reverse();
  f.items.reverse();
  for(const s of f.sessions)s.answers.reverse();
  assert.deepEqual(progressMetrics(f),p);
});

test('missing evidence stays unknown and thin teacher samples do not gain a confidence score from retries',()=>{
  const bare=progressMetrics(cohort());
  assert.deepEqual([bare.active,bare.answers,bare.activeSeconds,bare.timedAnswers,bare.rapidReviews],[0,0,null,null,null]);
  const thin=progressMetrics(example(4));
  assert.equal(thin.completed,16);
  for(const k of ['baseline','growth','retention','mastery'])assert.equal(thin[k],null);
  const f=example(5);
  f.sessions=f.sessions.filter(s=>s.mode==='diagnostic');
  assert.deepEqual(progressMetrics(f).baseline,{learners:5,percent:25});
  assert.equal(progressMetrics(f).growth,null);
  for(let i=0;i<5;i++)add(f,i,32,'mastery_check','1111');
  assert.equal(progressMetrics(f).mastery,null);
  assert.equal(progressMetrics(f).growth,null);
});

test('different versions, too little time, hinted answers, reused items or different skills cannot establish growth',()=>{
  for(const change of ['model','blueprint','delay','hint','repeat','skill','practice']){
    const f=cohort();
    for(let i=0;i<5;i++){
      const a=add(f,i,0,'diagnostic','00');
      const b=add(f,i,change==='delay'?3:8,change==='practice'?'practice':'mastery_check','11',{
        passed:change==='practice'?null:true,modelId:change==='model'?'new':'m',
        blueprintId:change==='blueprint'&&i===0?'other':'later'});
      if(change==='hint')b.answers[0].hint=true;
      if(change==='repeat'){
        const item=f.items.find(x=>x.blueprintId==='later'&&x.id.endsWith('-0'));
        item.id=a.answers[0].itemId;
        b.answers[0].itemId=item.id;
      }
      if(change==='skill')for(const item of f.items)if(item.mode==='mastery_check')item.skillId='other';
    }
    assert.equal(progressMetrics(f).growth,null,change);
  }
});

test('paired changes use matched skills and equal learner weights, with a distinct cross-sectional baseline',()=>{
  const f=cohort(6);
  for(let i=0;i<6;i++){
    add(f,i,0,'diagnostic',i===5?'11':'0011');
    if(i<5)add(f,i,12,'mastery_check',i===4?'11':'10',{passed:true});
  }
  const p=progressMetrics(f);
  assert.deepEqual(p.baseline,{learners:6,percent:58.3});
  assert.deepEqual(p.growth,{learners:5,baselinePercent:0,followupPercent:60,changePoints:60});
  assert.deepEqual(p.mastery,{learners:5,passed:5,percent:100,lower:56.6,upper:100});
  for(let i=0;i<5;i++)add(f,i,13,'mastery_check','00',{passed:false});
  assert.deepEqual(progressMetrics(f).mastery,{learners:5,passed:0,percent:0,lower:0,upper:43.4});
});

test('unverified, tied and mixed-model assessments never manufacture one mastery proportion',()=>{
  const f=example(5);
  for(let i=0;i<5;i++)add(f,i,32,'mastery_check','11');
  assert.equal(progressMetrics(f).mastery.passed,3);
  const conflict=add(f,0,30,'mastery_check','00',{passed:false});
  assert.equal(progressMetrics(f).mastery,null);
  conflict.end=iso(origin+31*day);
  conflict.modelId='different';
  assert.equal(progressMetrics(f).mastery,null);
  assert.equal(progressMetrics(f).growth,null);
});

test('multiple units keep independent assessments while usage and retention span the chosen release',()=>{
  const f=example(5);
  for(let u=1;u<=20;u++){
    f.units.push({id:'unit'+u,title:'Unit '+u});
    for(let i=0;i<5;i++)add(f,i,36,'mastery_check','11',{unitId:'unit'+u,passed:true});
  }
  const p=progressMetrics(f);
  assert.equal(p.mastery,null);
  assert.equal(p.growth,null);
  assert.equal(p.byUnit.length,20);
  assert.equal(p.truncated,true);
  assert.equal(p.byUnit[0].mastery.passed,3);
  assert.equal(p.byUnit[1].mastery.passed,5);
  assert.equal(p.byUnit[1].growth,null);
  assert.equal(p.completed,120);
  assert.equal(p.active,5);
  assert.equal(p.retention.returned,5);
  assert.equal(p.trend.at(-1).completed,100);
});

test('returning activity uses days 7 through 28 and only learners with a full observation window',()=>{
  const f=cohort(6);
  for(let i=0;i<5;i++)add(f,i,0,'practice','');
  for(const [i,d] of [[0,6],[1,7],[2,28],[3,29],[5,25]])add(f,i,d,'practice','');
  assert.deepEqual(progressMetrics(f).retention,{eligible:5,returned:2,percent:40});
  f.sessions=f.sessions.filter(s=>Date.parse(s.end)<origin+day*28);
  assert.equal(progressMetrics(f).retention,null);
});

test('active-time proxy does not count idle, unmeasured, tied or overlapping intervals twice',()=>{
  const f=cohort(1);
  const s=add(f,0,0,'practice','11111111');
  const offsets=[1000,11000,12000,13000,13000,150000,160000,170000];
  const ms=[9000,null,0,500,500,1000,140000,5000];
  s.end=iso(origin+day);
  s.answers.forEach((a,i)=>{a.at=iso(origin+offsets[i]);a.ms=ms[i];});
  add(f,0,0,'chapter_review','1',{ms:1000,step:1000});
  const p=progressMetrics(f);
  assert.deepEqual([p.timedAnswers,p.activeSeconds,p.answers],[3,6,9]);
  assert.equal(p.rapidReviews,null);
});

test('rapid review needs consistent evidence in multiple assessed sessions and cannot change a pass',()=>{
  const f=cohort(5),fast={ms:450,step:500};
  for(let i=0;i<5;i++){
    add(f,i,0,'practice','111111',fast);
    add(f,i,1,'diagnostic','111111',fast);
    add(f,i,10,'mastery_check','111111',{...fast,passed:true});
  }
  assert.equal(progressMetrics(f).rapidReviews,5);
  for(const s of f.sessions)if(s.mode==='mastery_check')s.answers.forEach(a=>{a.ms=1200;});
  assert.equal(progressMetrics(f).rapidReviews,0);
  assert.equal(progressMetrics(f).mastery.passed,5);
  for(const s of f.sessions)if(s.mode==='diagnostic')s.answers.forEach(a=>{a.hint=true;});
  assert.equal(progressMetrics(f).rapidReviews,null);
});

test('school suppresses small populations, complements, partial time data and recoverable weekly totals',()=>{
  const tiny=progressMetrics(example(4,true));
  assert.equal(tiny.enrolled,null);
  assert.equal(tiny.active,null);
  const f=example(10,true);
  f.learners.push({id:'late',groupId:'class'});
  assert.equal(progressMetrics(f).active,null);
  f.learners.pop();
  for(const s of f.sessions){
    if(s.mode==='mastery_check')s.passed=s.learnerId!=='private-0';
    if(s.learnerId==='private-0')s.answers[0].ms=null;
  }
  add(f,0,40,'practice','1');
  const p=progressMetrics(f);
  assert.equal(p.active,10);
  assert.equal(p.mastery,null);
  assert.equal(p.timedAnswers,null);
  assert.equal(p.activeSeconds,null);
  assert.deepEqual(p.trend,[]);
});

test('a second teacher assignment cannot duplicate a learner or pair their checks across classes',()=>{
  const f=example(10,true);
  f.learners.push(...f.learners.map(l=>({...l,groupId:'other'})));
  for(const s of f.sessions)if(s.mode==='mastery_check')s.groupId='other';
  assert.equal(progressMetrics(f).active,10);
  assert.equal(progressMetrics(f).enrolled,10);
  assert.equal(progressMetrics(f).growth,null);
});

test('conflicts, unknown items, invalid timing and membership mismatches fail closed',()=>{
  for(const change of [
    f=>f.sessions.push({...f.sessions[0],modelId:'other'}),
    f=>f.sessions[0].groupId='other',
    f=>f.sessions[0].answers[0].at=iso(origin-day),
    f=>f.sessions[0].answers[0].itemId='unknown',
    f=>f.items.push({...f.items[0],skillId:'other'}),
    f=>f.sessions[0].answers.push({...f.sessions[0].answers[0],correct:false}),
  ]){
    const f=example();
    change(f);
    assert.throws(()=>progressMetrics(f),/analytics_evidence_conflict/);
  }
});

test('school averages with rare outcomes or gains are withheld together with unsafe unit splits',()=>{
  const f=example(10,true);
  for(const s of f.sessions)if(s.mode==='mastery_check'&&s.learnerId!=='private-0')
    s.answers.forEach((a,j)=>{a.correct=j===0;});
  assert.equal(progressMetrics(f).growth,null);
  assert.equal(progressMetrics(f).baseline.learners,10);
  for(const s of f.sessions)if(s.mode==='diagnostic'&&s.learnerId!=='private-0')
    s.answers.forEach(a=>{a.correct=false;});
  assert.equal(progressMetrics(f).baseline,null);
  f.units.push({id:'partial',title:'Partial'});
  add(f,0,40,'practice','1',{unitId:'partial'});
  assert.deepEqual(progressMetrics(f).byUnit,[]);
});
