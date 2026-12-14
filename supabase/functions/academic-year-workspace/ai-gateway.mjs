// The caller authenticates, obtains fresh scoped facts, and reserves the budget.
// The adapter only chooses a teaching strategy. No raw text, learner identifiers,
// exact counts, question bank data, answers or database tools cross this boundary.
import {adviceTextHy} from './ai-simulation-copy.hy.mjs';

const deadlineMs=1200;
const invalid=()=>{throw Error('advice_unavailable')};
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=50000;
const positive=v=>count(v)&&v>0;
const label=(v,limit=200)=>typeof v==='string'&&v.length<=limit&&v.trim().length>0&&
  !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|[<>@]|(?:https?|data|javascript):|www\.|\b[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}\b/iu.test(v);
const optional=v=>v===null||label(v);
const attainment=f=>f.correct===f.total?'all':f.correct===0?'none':'some';

// Snapshot own JSON scalar fields before the asynchronous adapter call. In
// particular, never read unknown properties, getters or inherited selectors.
function snapshot(record,keys){
  if(!record||typeof record!=='object'||Array.isArray(record)||Reflect.ownKeys(record).length!==keys.length)invalid();
  const values={};
  for(const key of keys){
    const field=Object.getOwnPropertyDescriptor(record,key);
    if(!field?.enumerable||!Object.hasOwn(field,'value'))invalid();
    values[key]=field.value;
  }
  return Object.freeze(values);
}

const learnerFields=['skill','unit','correct','total','missed','tip'];
const fields={
  explanation:learnerFields,hint:learnerFields,
  summary:['enrolled','active','completed','gaps','focus'],
  remediation:['skill','prerequisite','learners','confidence','misconception'],
  feedback:['submitted','assigned','correct','total','skill'],
  author:['skill','unit']
};

function project(task,f){
  switch(task){
    case 'explanation':
    case 'hint':
      if(!label(f.unit)||!label(f.skill)||!positive(f.total)||!count(f.correct)||!count(f.missed)||
        f.missed>f.total-f.correct||(f.missed===0)!==(f.correct===f.total)||
        !(f.tip===null||label(f.tip,300)))invalid();
      return {result:attainment(f),multipleMisses:f.missed>1,guideAvailable:f.tip!==null};
    case 'summary':
      if(!count(f.enrolled)||!count(f.active)||!count(f.completed)||!count(f.gaps)||!optional(f.focus)||
        f.active>f.enrolled||f.completed<f.active||(f.active===0)!==(f.completed===0)||
        (f.gaps===0&&f.focus!==null)||(f.gaps>0&&f.active<2))invalid();
      return {hasWork:f.completed>0,partial:f.active<f.enrolled,hasGroups:f.gaps>0};
    case 'remediation':
      if(!label(f.skill)||!optional(f.prerequisite)||!optional(f.misconception)||!count(f.learners)||
        f.learners<2||!['strong','moderate'].includes(f.confidence))invalid();
      return {hasPrerequisite:!!f.prerequisite,hasPattern:!!f.misconception,confidence:f.confidence};
    case 'feedback':
      if(!positive(f.submitted)||!positive(f.assigned)||f.submitted>f.assigned||
        !positive(f.total)||f.total<f.submitted||!count(f.correct)||f.correct>f.total||!label(f.skill))invalid();
      return {result:attainment(f),partial:f.submitted<f.assigned};
    case 'author':
      if(!label(f.skill)||!label(f.unit))invalid();
      return {};
    default:invalid();
  }
}

// A replacement adapter can vary the exercise within the available evidence.
// The gateway keeps factual claims and the permitted actions under local control.
function strategies(task,s){
  switch(task){
    case 'explanation':
      return s.result==='all'?['justify','transfer']:['retrace','contrast'];
    case 'hint':
      return s.result==='all'?['vary','reverse']:['firstStep','lookBack'];
    case 'summary':
      return s.hasWork?['participation','focus']:['start'];
    case 'remediation':
      return s.hasPrerequisite?['bridge','demonstrate']:['compare','demonstrate'];
    case 'feedback':
      return s.result==='all'?['teachBack','extend']:['repair','pair'];
    case 'author':
      return ['missingStep','twoExamples'];
  }
}

// This is the only built-in provider. No network client, model configuration,
// credentials, student data or user prompt is accepted from a request.
function simulation({task,signals:s}){
  switch(task){
    case 'explanation':
      if(s.result==='all')return {strategy:'justify'};
      return {strategy:s.multipleMisses||s.result==='none'?'retrace':'contrast'};
    case 'hint':
      if(s.result==='all')return {strategy:'vary'};
      return {strategy:s.guideAvailable||s.multipleMisses?'lookBack':'firstStep'};
    case 'summary':
      return {strategy:!s.hasWork?'start':s.hasGroups?'focus':'participation'};
    case 'remediation':
      return {strategy:s.hasPrerequisite?'bridge':s.hasPattern||s.confidence==='strong'?'compare':'demonstrate'};
    case 'feedback':
      return {strategy:s.result==='all'?'teachBack':s.result==='none'?'repair':'pair'};
    case 'author':
      return {strategy:'missingStep'};
  }
}

async function select(adapter,request){
  const controller=new AbortController();
  let timer;
  try{
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{
        reject(Error('advice_unavailable'));
        controller.abort();
      },deadlineMs);
    });
    const reply=await Promise.race([adapter(request,{signal:controller.signal}),deadline]);
    const {strategy}=snapshot(reply,['strategy']);
    if(!request.choices.includes(strategy))invalid();
    return strategy;
  }finally{
    clearTimeout(timer);
  }
}

export async function generateAdvice(task,facts,adapter=simulation){
  try{
    if(typeof task!=='string'||!Object.hasOwn(fields,task)||typeof adapter!=='function')invalid();
    const data=snapshot(facts,fields[task]);
    const signals=Object.freeze(project(task,data));
    const choices=Object.freeze(strategies(task,signals));
    const strategy=await select(adapter,Object.freeze({version:'study-strategy-v1',task,signals,choices}));
    const text=adviceTextHy[task](data,strategy);
    if(typeof text!=='string'||!text.trim()||text.length>1400)invalid();
    return {text};
  }catch{
    // Never forward provider errors, rejected payloads or diagnostic text.
    invalid();
  }
}
