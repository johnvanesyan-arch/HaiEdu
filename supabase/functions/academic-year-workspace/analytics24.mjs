import {progressMetrics} from './progress24.mjs';
import {coverageMetrics} from './coverage24.mjs';
import {schoolBenchmark} from './benchmark24.mjs';

const id=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2000;
const when=v=>label(v)&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v));
const natural=v=>Number.isSafeInteger(v)&&v>=0;
const mode=v=>['diagnostic','practice','mastery_check','chapter_review'].includes(v);
function check(condition){
  if(!condition)throw Error('invalid_analytics_evidence');
}
function exact(row,keys){
  check(row!==null&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length===keys.length
    && keys.every(k=>Object.hasOwn(row,k)));
}
function collect(rows,keys,index){
  check(Array.isArray(rows)&&rows.length<=50000);
  const map=new Map();
  for(const row of rows){
    exact(row,keys);
    const key=index(row);
    check(!map.has(key));
    map.set(key,row);
  }
  return map;
}

// The service role can read raw facts. A browser receives only the smaller
// typed projection constructed below. Check scope and every join key first.
export function validate(f,request,role){
  exact(f,['role','schoolId','yearId','assignmentId','releaseId','releaseNumber','subject','grade','yearLabel','scope',
    'learners','units','skills','outcomes','items','links','sessions']);
  check(f.role===role&&f.schoolId===request.schoolId&&f.assignmentId===request.assignmentId&&
    f.yearId===request.yearId&&f.releaseId===request.releaseId&&['current','history'].includes(f.scope)&&
    natural(f.releaseNumber)&&natural(f.grade)&&f.grade>=1&&f.grade<=12&&label(f.subject)&&label(f.yearLabel));
  const roster=collect(f.learners,['id','name','groupId'],l=>{
    check(id(l.id)&&id(l.groupId)&&(!request.assignmentId||l.groupId===request.assignmentId));
    check(l.name===null||(role==='teacher'&&f.scope==='current'&&label(l.name)));
    return l.groupId+'/'+l.id;
  });
  function directory(rows,key){
    return collect(rows,['id',key],r=>{check(id(r.id)&&label(r[key]));return r.id});
  }
  const units=directory(f.units,'title'),skills=directory(f.skills,'name'),outcomes=directory(f.outcomes,'code');
  collect(f.links,['sourceId','targetId'],link=>{
    check(skills.has(link.sourceId)&&skills.has(link.targetId)&&link.sourceId!==link.targetId);
    return link.sourceId+'/'+link.targetId;
  });
  const items=collect(f.items,['id','code','unitId','skillId','outcomeId','mode','blueprintId'],item=>{
    check(id(item.id)&&label(item.code)&&units.has(item.unitId)&&skills.has(item.skillId)&&
      (item.outcomeId===null||outcomes.has(item.outcomeId))&&mode(item.mode)&&id(item.blueprintId));
    return item.blueprintId+'/'+item.id;
  });
  check(Array.isArray(f.sessions)&&f.sessions.length<=10000);
  let count=0;
  collect(f.sessions,['id','learnerId','groupId','unitId','modelId','blueprintId','mode','start','end','passed','answers'],s=>{
    check(id(s.id)&&id(s.modelId)&&id(s.blueprintId)&&id(s.groupId)&&id(s.learnerId)&&units.has(s.unitId)&&
      roster.has(s.groupId+'/'+s.learnerId)&&mode(s.mode)&&when(s.start)&&when(s.end)&&Date.parse(s.start)<=Date.parse(s.end));
    check(s.passed===null||(s.mode==='mastery_check'&&typeof s.passed==='boolean'));
    collect(s.answers,['itemId','correct','at','ms','hint','misconception'],a=>{
      const item=items.get(s.blueprintId+'/'+a.itemId);
      check(++count<=50000&&item&&item.unitId===s.unitId&&item.mode===s.mode&&when(a.at)
        &&Date.parse(a.at)>=Date.parse(s.start)&&Date.parse(a.at)<=Date.parse(s.end));
      check(typeof a.correct==='boolean'&&typeof a.hint==='boolean'&&(a.ms===null||natural(a.ms))&&
        (a.misconception===null||(!a.correct&&label(a.misconception))));
      return a.itemId;
    });
    return s.id;
  });
}

export function staffReport(facts,request,role,names){
  validate(facts,request,role);
  const exporting=request.action==='exportAnalytics';
  const {scope,schoolId,yearId,assignmentId,releaseId,yearLabel,subject,grade,releaseNumber}=facts;
  const context={version:'analytics-24-v1',readOnly:true,role,scope,yearLabel,subject,grade,releaseNumber};
  const active=new Set(facts.sessions.map(s=>s.learnerId)).size;
  const enrolled=new Set(facts.learners.map(l=>l.id)).size;
  const eligible=active>=5&&(active===enrolled||enrolled-active>=5);
  if(exporting&&!eligible)return null;
  // Apply school-level cell protection to downloads even for teachers.
  const safe=exporting?{...facts,role:'school_admin',learners:facts.learners.map(l=>({...l,name:null}))}:facts;
  const show=role==='teacher'||eligible;
  const report={...context,progress:show?progressMetrics(safe):null,coverage:show?coverageMetrics(safe,undefined,names):null};
  if(exporting)return report;
  return {...report,schoolId,yearId,assignmentId,releaseId,canExport:eligible,benchmark:show?schoolBenchmark(facts):null};
}
