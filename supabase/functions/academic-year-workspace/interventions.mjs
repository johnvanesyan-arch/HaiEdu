import {validate} from './analytics24.mjs';
import {coverageMetrics} from './coverage24.mjs';

const conflict=()=>({status:409,error:'intervention_changed'});
const kinds=['assessment','homework','remediation','reassessment'];
const keys=(obj,list)=>Object.keys(obj).length===list.length&&list.every(k=>Object.hasOwn(obj,k));
const scope=['op','yearId','assignmentId','releaseId'];
const decision=[...scope,'planId','revision','requestId','reason'];
const draft=[...decision,'kind','title','items','learners','dueOn','reviewOn','parentId','suggestionId','suggestionRevision'];

function valid(c,role,{uuid,nullableId,text,revision,date,uniqueIds,plain}){
  if(role==='student'){
    if(c.op==='inbox')return keys(c,['op'])||
      (keys(c,['op','offset'])&&Number.isSafeInteger(c.offset)&&c.offset>=0&&c.offset<=2147483550&&c.offset%50===0)||
      (keys(c,['op','focusPlanId'])&&uuid(c.focusPlanId));
    if(!uuid(c.planId))return false;
    if(c.op==='open')return keys(c,['op','planId']);
    return c.op==='submit'&&keys(c,['op','planId','requestId','answers'])&&uuid(c.requestId)&&
      Array.isArray(c.answers)&&c.answers.length>=1&&c.answers.length<=20&&
      c.answers.every(a=>plain(a)&&keys(a,['itemId','value'])&&text(1,120)(a.value))&&uniqueIds(c.answers.map(a=>a.itemId));
  }
  if(c.op==='directory')return keys(c,['op','yearId','classId'])&&uuid(c.yearId)&&uuid(c.classId);
  if(!uuid(c.yearId)||!uuid(c.assignmentId)||!uuid(c.releaseId))return false;
  if(c.op==='board')return keys(c,scope);
  if(!uuid(c.requestId)||!Number.isSafeInteger(c.revision)||c.revision<0||c.revision>2147483646||
    !text(['reject','cancel'].includes(c.op)?1:0,300)(c.reason))return false;
  if(c.op!=='save')return ['approve','assign','reject','cancel'].includes(c.op)&&keys(c,decision)&&uuid(c.planId)&&c.revision>0;
  return keys(c,draft)&&nullableId(c.planId)&&((c.planId===null)===(c.revision===0))&&
    kinds.includes(c.kind)&&text(1,120)(c.title)&&uniqueIds(c.items)&&c.items.length>=1&&c.items.length<=20&&
    uniqueIds(c.learners)&&c.learners.length>=1&&c.learners.length<=100&&date(c.dueOn)&&
    (c.reviewOn===null||(date(c.reviewOn)&&c.reviewOn>=c.dueOn))&&nullableId(c.parentId)&&
    (c.parentId===null||c.kind==='reassessment')&&
    (c.suggestionId===null?c.suggestionRevision===null:uuid(c.suggestionId)&&revision(c.suggestionRevision)&&c.planId===null);
}

async function digest(data){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

// The very same missed-item pairs drive Sprint 24 reports. Names are labels,
// never join keys. An approved prerequisite also needs its own repeated gap
// in the same group/model. Keep all selected items on one released blueprint.
export async function suggestions(board,facts,selection,collectGap){
  validate(facts,selection,'teacher');
  if(facts.scope!=='current')throw Error('history');
  const roster=new Set(board.roster.map(r=>r.id)),groups=new Map(),bank=new Map();
  coverageMetrics(facts,g=>{groups.set(g.skillId,g);collectGap?.(g)});
  for(const item of board.bank){
    if(!bank.has(item.skillId))bank.set(item.skillId,[]);
    bank.get(item.skillId).push(item);
  }
  const proposed=[];
  for(const {skillId,skill,members} of groups.values()){
    const eligible=Array.from(members.keys()).filter(id=>roster.has(id)).sort();
    if(eligible.length<2)continue;
    const prerequisites=[];
    for(const {sourceId,targetId} of facts.links){
      const prior=groups.get(sourceId);
      if(targetId!==skillId||!prior||!bank.has(sourceId))continue;
      const overlap=eligible.filter(id=>prior.members.get(id)===members.get(id));
      if(overlap.length>=2)prerequisites.push({prior,overlap});
    }
    prerequisites.sort((a,b)=>b.overlap.length-a.overlap.length||a.prior.skillId.localeCompare(b.prior.skillId));
    const first=prerequisites[0],prerequisiteId=first?.prior.skillId??null;
    const source=bank.get(prerequisiteId??skillId);
    if(!source?.length)continue;
    const learners=(first?.overlap??eligible).slice(0,100);
    const target=source[0].blueprintId;
    const chosen=source.filter(i=>i.blueprintId===target).slice(0,3);
    const row={skillId,skill,prerequisiteId,prerequisite:first?.prior.skill??null,
      confidence:learners.length>=5&&chosen.length>=2?'strong':'moderate',
      kind:first?'remediation':'homework',learners,items:chosen.map(i=>i.id),count:eligible.length};
    row.revision=await digest([selection.schoolId,board.yearId,board.assignmentId,board.releaseId,row,
      learners.map(id=>[members.get(id),groups.get(skillId).sessions(id),first?.prior.sessions(id)]),chosen.map(i=>[i.blueprintId,i.version])]);
    proposed.push(row);
  }
  return proposed.sort((a,b)=>Number(b.confidence==='strong')-Number(a.confidence==='strong')||
    Number(!!b.prerequisiteId)-Number(!!a.prerequisiteId)||b.learners.length-a.learners.length);
}

// Explicit projections prevent new database columns, raw attempts, answer keys
// or teacher decisions from silently entering a learner response.
function question({id,code,prompt,unitId,unitTitle,skillId,skill,blueprintId,version,type,options}){
  if(!['choice','numeric'].includes(type)||!prompt||!skillId||!blueprintId)throw Error('bank');
  return {id,code,prompt,unitId,unitTitle,skillId,skill,blueprintId,version,type,
    options:type==='choice'?options.map(({id,text})=>({id,text})):[]};
}
const summary=({correct,total,submittedAt})=>({correct,total,submittedAt});
function entry({planId,kind,title,dueOn,result,diagnosticRequired,context}){
  const brief={planId,kind,title,dueOn,result:result?summary(result):null};
  if(diagnosticRequired===true){
    brief.diagnosticRequired=true;
    if(context){
      const {enrollmentId,curriculumReleaseId,unitId,subject,unitTitle}=context;
      brief.context={enrollmentId,curriculumReleaseId,unitId,subject,unitTitle};
    }
  }
  return brief;
}
function output(op,data,c){
  if(op==='directory'&&data.role==='teacher'&&data.classId===c.classId&&data.yearId===c.yearId)
    return {role:'teacher',classId:c.classId,yearId:c.yearId,
      choices:data.choices.map(({assignmentId,releaseId,releaseNumber})=>({assignmentId,releaseId,releaseNumber}))};
  if(op==='inbox'&&data.role==='student'){
    const {nextOffset}=data;
    if(data.plans.length>50||nextOffset!==undefined&&nextOffset!==(c.offset??0)+50||
      c.focusPlanId&&(nextOffset!==undefined||data.plans.length>1||data.plans.some(p=>p.planId!==c.focusPlanId)))
      throw Error('unexpected_inbox_page');
    return {role:'student',today:data.today,plans:data.plans.map(entry),...(nextOffset===undefined?{}:{nextOffset})};
  }
  if(op==='open'&&data.planId===c.planId)return {...entry(data),items:data.items.map(question)};
  if(op==='submit'&&data.planId===c.planId)return {planId:data.planId,...summary(data)};
  if(['save','approve','reject','assign','cancel'].includes(op)&&data.planId&&(!c.planId||c.planId===data.planId))
    return {planId:data.planId,status:data.status,revision:data.revision};
  throw Error('unexpected_intervention_result');
}
export async function handleIntervention(identity,body,rpc,checks){
  const {invalid,denied,unavailable,plain,uuid}=checks,c=body.command;
  if(!['teacher','student'].includes(identity.role))return denied();
  if(identity.interventions!==true||(identity.role==='teacher'&&identity.analytics!==true))return unavailable();
  if(!keys(body,['action','schoolId','command'])||!uuid(body.schoolId)||!plain(c)||!valid(c,identity.role,checks))return invalid();
  const actor={p_actor:identity.actorId,p_session:identity.sessionId,p_school:body.schoolId};
  const call=async p_command=>{
    const {data,error}=await rpc('service_intervention_245',{...actor,p_command});
    if(error)throw error;
    return data;
  };
  try{
    let command=c;
    if(c.op==='board'||(c.op==='save'&&c.suggestionId)){
      const {yearId,assignmentId,releaseId}=c;
      const query={op:'board',yearId,assignmentId,releaseId};
      let board=await call(query);
      if(board.role!=='teacher'||board.yearId!==yearId||board.assignmentId!==assignmentId||board.releaseId!==releaseId)
        return unavailable();
      const {data:facts,error}=await rpc('service_staff_evidence_24',{...actor,p_year:yearId,p_assignment:assignmentId,p_release:releaseId});
      // A report can lack evidence or exceed the aggregation limits. Independent
      // current teaching authority can still support a manual assessment.
      // Recheck that authority after the report lookup, never use stale data.
      const manual=c.op==='board'&&['42501','54000'].includes(error?.code);
      if(manual){
        board=await call(query);
        if(board.role!=='teacher'||board.yearId!==yearId||board.assignmentId!==assignmentId||board.releaseId!==releaseId)
          return unavailable();
      }else if(error)throw error;
      const proposals=manual?[]:await suggestions(board,facts,{schoolId:body.schoolId,yearId,assignmentId,releaseId});
      if(c.op==='board')return {status:200,data:{role:'teacher',yearId,assignmentId,releaseId,today:board.today,endsOn:board.endsOn,
        bank:board.bank.map(question),roster:board.roster.map(({id,name})=>({id,name})),plans:board.plans,suggestions:proposals,manualOnly:manual}};
      const evidence=proposals.find(p=>p.skillId===c.suggestionId&&p.revision===c.suggestionRevision);
      if(!evidence)return conflict();
      command={...c,evidence};
    }
    if(c.op==='save'){
      const {suggestionId,suggestionRevision,...fields}=command;
      command={evidence:null,...fields};
    }
    return {status:200,data:output(c.op,await call(command),c)};
  }catch(error){
    if(error?.code==='42501')return denied();
    if(error?.code==='54000')return {status:413,error:'intervention_limit'};
    if(['PT409','40001','23505','55P03'].includes(error?.code))return conflict();
    if(['22023','22007','22P02','23514'].includes(error?.code))return invalid();
    return unavailable();
  }
}
