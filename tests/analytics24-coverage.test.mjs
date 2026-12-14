import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coverageMetrics} from '../supabase/functions/academic-year-workspace/coverage24.mjs';

// Small synthetic classroom. Two snapshots per skill, three official outcomes,
// and a mapped outcome without observed answers. UUID validation belongs to
// the caller. Distinct short IDs make the joins and assertions readable here.
function cohort(n=10,role='teacher'){
  const f={role,scope:'current',assignmentId:'class',
    learners:Array.from({length:n},(_,i)=>({id:'student-'+i,name:'private-'+i,groupId:'class'})),
    units:[{id:'u',title:'Բաժին'},{id:'v',title:'Լրացում'}],
    skills:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}],
    outcomes:[{id:'full',code:'O1'},{id:'empty',code:'O2'},{id:'missing',code:'O3'}],
    links:[{sourceId:'a',targetId:'b'},{sourceId:'b',targetId:'c'}],
    items:[],sessions:[]};
  for(const skill of f.skills){
    for(const k of [1,2]){
      const code=skill.id+k;
      f.items.push({id:'item-'+code,code,unitId:skill.id==='c'?'v':'u',skillId:skill.id,
        outcomeId:skill.id==='c'?'empty':'full',mode:'practice',blueprintId:'pool'});
    }
  }
  return f;
}

function add(f,day,student,choices,options={}){
  const {modelId='model',blueprintId='pool',mode='practice',label=null,hint=false}=options;
  const at=new Date(Date.UTC(2026,0,day,10)).toISOString();
  const record={id:'session-'+f.sessions.length,groupId:'class',learnerId:'student-'+student,
    modelId,unitId:'u',blueprintId,mode,start:at,end:at,passed:null,
    answers:Object.entries(choices).map(([code,correct])=>({itemId:'item-'+code,at,correct,
      hint,ms:null,misconception:correct?null:label}))};
  f.sessions.push(record);
  return record;
}
function repeated(n=10,misses=5,role='teacher'){
  const f=cohort(n,role);
  for(let i=0;i<n;i++){
    const match=i>=misses;
    for(const day of [1,2])add(f,day,i,{['a'+day]:match,['b'+day]:match},{label:'Pattern'});
  }
  return f;
}
const hidden={learners:null,percent:null,low:null,high:null,review:'insufficient'};
const first=(f,code='a1')=>coverageMetrics(f).questions.find(q=>q.code===code);

test('catalogue coverage separates unmapped, mapped but unseen, and observed outcomes',()=>{
  const f=cohort();
  const no=coverageMetrics(f);
  assert.deepEqual(no.units,{total:2,observed:0});
  assert.deepEqual(no.skills,{total:3,observed:0});
  assert.deepEqual(no.outcomes,{total:3,mapped:2,observed:0,unmapped:['O3'],unseen:['O1','O2']});
  assert.ok(no.questions.every(q=>q.review==='insufficient'&&q.percent===null));
  for(const key of ['gaps','clusters','misconceptions','prerequisites'])assert.deepEqual(no[key],[]);
  add(f,1,0,{});
  assert.deepEqual(coverageMetrics(f),no);
  add(f,2,0,{a1:false,b1:true},{hint:true});
  const result=coverageMetrics(f);
  assert.deepEqual(result.units,{total:2,observed:1});
  assert.deepEqual(result.skills,{total:3,observed:2});
  assert.deepEqual(result.outcomes,{total:3,mapped:2,observed:1,unmapped:['O3'],unseen:['O2']});
  assert.equal(first(f).learners,0);
  assert.equal(result.truncated,false);
});

test('question quality deduplicates first answers, honors a hinted first try and keeps releases and blueprints separate',()=>{
  const f=cohort();
  f.items.push({...f.items[0],blueprintId:'later',code:'new',mode:'diagnostic'});
  for(let i=0;i<10;i++){
    add(f,2,i,{a1:true,b1:true});
    add(f,1,i,{a1:false,b1:false},{hint:i===0});
    add(f,3,i,{a1:true},{mode:'diagnostic',blueprintId:'later'});
  }
  const before=structuredClone(f);
  const quality=first(f);
  assert.deepEqual(quality,{code:'a1',unit:'Բաժին',mode:'practice',learners:9,
    percent:null,low:null,high:null,review:'insufficient'});
  assert.deepEqual(first(f,'new'),{code:'new',unit:'Բաժին',mode:'diagnostic',learners:10,
    percent:100,low:72,high:100,review:'monitor'});
  assert.deepEqual(f,before);
  const untouched=coverageMetrics(f);
  f.sessions.push(...structuredClone(f.sessions));
  f.sessions.reverse();
  assert.deepEqual(coverageMetrics(f),untouched);
  const unrelated=cohort();
  add(unrelated,1,0,{a1:true},{blueprintId:'foreign'});
  assert.equal(first(unrelated).learners,0);
  assert.equal(coverageMetrics(unrelated).units.observed,0);
});

test('Wilson intervals guard operational review flags and a real zero remains distinct from missing',()=>{
  const f=cohort(100);
  for(let i=0;i<100;i++)add(f,1,i,{a1:false,a2:true,b1:i>=50});
  assert.deepEqual(first(f),{code:'a1',unit:'Բաժին',mode:'practice',learners:100,
    percent:0,low:0,high:4,review:'difficult'});
  assert.deepEqual(first(f,'a2'),{code:'a2',unit:'Բաժին',mode:'practice',learners:100,
    percent:100,low:96,high:100,review:'easy'});
  assert.deepEqual(first(f,'b1'),{code:'b1',unit:'Բաժին',mode:'practice',learners:100,
    percent:50,low:40,high:60,review:'monitor'});
  assert.equal(first(f,'b2').percent,null);
  assert.equal(first(f,'b2').review,'insufficient');
});

test('a group needs independent repeated errors, observed overlap, and a reviewed direct link for a prerequisite hypothesis',()=>{
  const f=repeated();
  const result=coverageMetrics(f);
  assert.deepEqual(result.gaps,[
    {skill:'A',learners:5,names:f.learners.slice(0,5).map(l=>l.name),reason:'review_skill'},
    {skill:'B',learners:5,names:f.learners.slice(0,5).map(l=>l.name),reason:'check_prerequisite'},
  ]);
  assert.deepEqual(result.clusters,[{first:'A',second:'B',learners:5}]);
  assert.deepEqual(result.prerequisites,[{source:'A',target:'B',learners:5}]);
  assert.deepEqual(result.misconceptions,[
    {skill:'A',title:'Pattern',learners:5},{skill:'B',title:'Pattern',learners:5},
  ]);
  assert.doesNotMatch(JSON.stringify(result),/student-|session-|item-|private-5/);
  f.links=[];
  const unlinked=coverageMetrics(f);
  assert.deepEqual(unlinked.prerequisites,[]);
  assert.deepEqual(unlinked.clusters,result.clusters);
  assert.ok(unlinked.gaps.every(row=>row.reason==='review_skill'));
  assert.deepEqual(coverageMetrics(repeated(10,1)).gaps,[]);
});

test('a new success, a different model, one repeated item and a tied response rate provide no recurring gap',()=>{
  for(const kind of ['recovery','model','same','tie','hint']){
    const f=cohort();
    for(let i=0;i<10;i++){
      add(f,1,i,{a1:false},{label:'X'});
      const choices=kind==='same'?{a1:false}:kind==='tie'?{a1:true,a2:false}:{a2:false};
      add(f,2,i,choices,{modelId:kind==='model'?'new':'model',hint:kind==='hint',label:'X'});
      if(kind==='recovery')add(f,3,i,{a2:true});
    }
    const result=coverageMetrics(f);
    assert.deepEqual(result.gaps,[],kind);
    if(kind!=='tie')assert.deepEqual(result.misconceptions,[],kind);
  }
});

test('names require current teacher scope and an authorized roster entry, even for overlapping assignments',()=>{
  const f=repeated(10,5,'school_admin');
  f.learners.push({...f.learners[0],groupId:'other'});
  const school=coverageMetrics(f);
  assert.deepEqual(school.gaps.map(row=>row.learners),[5,5]);
  assert.ok(school.gaps.every(g=>g.names.length===0));
  assert.doesNotMatch(JSON.stringify(school),/private-|student-|session-|item-/);
  f.role='teacher';f.scope='history';
  assert.doesNotMatch(JSON.stringify(coverageMetrics(f)),/private-/);
  f.scope='current';f.learners[1].name=null;
  assert.deepEqual(coverageMetrics(f).gaps[0].names,['private-2','private-3','private-4']);
});

test('school coverage and question summaries suppress small positive cells and their complements together',()=>{
  for(const misses of [1,4,6,9]){
    const f=repeated(10,misses,'school_admin');
    const result=coverageMetrics(f);
    assert.deepEqual(result.gaps,[]);
    assert.deepEqual(result.prerequisites,[]);
    assert.deepEqual(result.misconceptions,[]);
    assert.deepEqual(first(f),{code:'a1',unit:'Բաժին',mode:'practice',...hidden});
  }
  for(const observed of [1,4,6,9]){
    const f=cohort(10,'school_admin');
    for(let i=0;i<10;i++)add(f,1,i,i<observed?{a1:true}:{});
    const result=coverageMetrics(f);
    assert.deepEqual(result.units,{total:2,observed:null});
    assert.deepEqual(result.skills,{total:3,observed:null});
    assert.deepEqual(result.outcomes,{total:3,mapped:2,observed:null,unmapped:['O3'],unseen:[]});
    assert.deepEqual(first(f),{code:'a1',unit:'Բաժին',mode:'practice',...hidden});
  }
  assert.equal(first(repeated(10,5,'school_admin')).percent,50);
  assert.equal(first(repeated(10,10,'school_admin')).percent,0);
});

test('school clusters need a publishable intersection and every complementary cohort',()=>{
  for(const [n,offset,size] of [[20,4,8],[20,2,8],[18,5,10]]){
    const f=cohort(n,'school_admin');
    for(let i=0;i<n;i++){
      for(const d of [1,2])add(f,d,i,{['a'+d]:i>=size,['b'+d]:i<offset||i>=offset+size});
    }
    const result=coverageMetrics(f);
    assert.equal(result.gaps.length,2);
    assert.deepEqual(result.clusters,[]);
    assert.deepEqual(result.prerequisites,[]);
  }
});

test('visible details are bounded independently of coverage totals and deterministic across source ordering',()=>{
  const f=repeated(30,30);
  for(let i=0;i<100;i++){
    f.outcomes.push({id:'unmapped-'+i,code:'S'+i});
    f.items.push({...f.items[0],id:'extra-'+i,code:'Q'+i});
  }
  const view=coverageMetrics(f);
  assert.equal(view.truncated,true);
  assert.equal(view.questions.length,20);
  assert.equal(view.gaps[0].learners,30);
  assert.equal(view.gaps[0].names.length,20);
  assert.equal(view.outcomes.total,103);
  assert.equal(view.outcomes.unmapped.length,20);
  f.sessions.reverse();f.items.reverse();f.outcomes.reverse();f.links.reverse();
  assert.deepEqual(coverageMetrics(f),view);
});

test('changing assignments or learning models cannot connect two otherwise independent skill histories',()=>{
  for(const field of ['groupId','modelId']){
    const f=repeated(10,5,'school_admin');
    for(const row of f.sessions.filter(s=>s.end.includes('01-02')))row[field]='changed';
    assert.deepEqual(coverageMetrics(f).gaps,[]);
    const two=cohort(10,'school_admin');
    for(let i=0;i<10;i++){
      add(two,1,i,{a1:i>=5});add(two,2,i,{a2:i>=5});
      add(two,3,i,{b1:i>=5})[field]='changed';
      add(two,4,i,{b2:i>=5})[field]='changed';
    }
    const result=coverageMetrics(two);
    assert.equal(result.gaps.length,2);
    assert.deepEqual(result.clusters,[]);
    assert.deepEqual(result.prerequisites,[]);
  }
});

test('first-answer selection honors PostgreSQL microseconds before the session-ID tiebreaker',()=>{
  const f=cohort();
  for(let i=0;i<10;i++){
    add(f,1,i,{a1:true}).answers[0].at='2026-01-01T09:59:59.000002Z';
    add(f,1,i,{a1:false}).answers[0].at='2026-01-01T09:59:59.000001Z';
  }
  assert.equal(first(f).percent,0);
  f.sessions.reverse();
  assert.equal(first(f).percent,0);
});

test('assessment counts include all question versions even when the review queue is bounded',()=>{
  const f=repeated(10,10);
  for(let i=0;i<30;i++)f.items.push({...f.items[0],id:'unused-'+i,code:'Q'+i,mode:'diagnostic',blueprintId:'d'});
  const result=coverageMetrics(f);
  assert.equal(result.questions.length,20);
  assert.equal(result.truncated,true);
  assert.deepEqual(result.assessments,[
    {mode:'diagnostic',total:30,measured:0,review:0},
    {mode:'practice',total:6,measured:4,review:4},
  ]);
  assert.deepEqual(coverageMetrics(repeated(10,1,'school_admin')).assessments,
    [{mode:'practice',total:6,measured:0,review:0}]);
});
