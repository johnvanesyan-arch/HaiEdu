// This optional route has no grading, content publication or delivery RPC.
// All selectors are resolved under the caller's live, server-verified identity.
import {generateAdvice} from './ai-gateway.mjs';
import {validate} from './analytics24.mjs';
import {coverageMetrics} from './coverage24.mjs';
import {suggestions} from './interventions.mjs';

const teacherScope=['yearId','assignmentId','releaseId'];
const inputs={
  hint:['planId'],explanation:['planId'],
  summary:teacherScope,remediation:[...teacherScope,'skillId'],
  author:[...teacherScope,'skillId'],feedback:[...teacherScope,'planId']
};
const student=new Set(['hint','explanation']);
const keys=(row,list)=>Object.keys(row).length===list.length&&list.every(k=>Object.hasOwn(row,k));
const changed=()=>({status:409,error:'ai_changed'});
const clean=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&
  !/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);

function valid(c,uuid){
  if(c.op==='generate'){
    const fields=inputs[c.task];
    return keys(c,['op','task','requestId',...fields])&&uuid(c.requestId)&&fields.every(k=>uuid(c[k]));
  }
  if(!teacherScope.every(k=>uuid(c[k])))return false;
  if(c.op==='drafts')return keys(c,['op',...teacherScope])||
    (keys(c,['op',...teacherScope,'offset'])&&Number.isSafeInteger(c.offset)&&c.offset>=0&&c.offset<=10000);
  return c.op==='review'&&keys(c,['op',...teacherScope,'requestId','draftId','revision','decision','text','reason'])&&
    uuid(c.requestId)&&uuid(c.draftId)&&Number.isSafeInteger(c.revision)&&c.revision>0&&c.revision<2147483647&&
    clean(c.reason,300)&&!c.reason.includes('\n')&&['keep','reject','edit'].includes(c.decision)&&
    (c.decision==='edit'?clean(c.text,1400):c.text==='');
}

// Only reviewed, exact-version evidence from the proposed learners' two
// comparable sessions may suggest a misconception. A title alone is not a
// join key. Require two distinct learners and two distinct missed questions.
export function misconception(facts,group,learners){
  const sessions=new Set(learners.flatMap(group.sessions));
  const items=new Set(facts.items.filter(i=>i.skillId===group.skillId).map(i=>i.blueprintId+'/'+i.id));
  const labels=new Map();
  for(const s of facts.sessions){
    if(!sessions.has(s.id))continue;
    for(const a of s.answers){
      if(a.hint||a.correct||!a.misconception||!items.has(s.blueprintId+'/'+a.itemId))continue;
      if(!labels.has(a.misconception))labels.set(a.misconception,{people:new Set(),items:new Set()});
      const row=labels.get(a.misconception);
      row.people.add(s.learnerId);
      row.items.add(a.itemId);
    }
  }
  const eligible=[...labels].filter(([,r])=>r.people.size>=2&&r.items.size>=2)
    .sort((a,b)=>b[1].people.size-a[1].people.size||a[0].localeCompare(b[0]));
  return eligible[0]?.[0]??null;
}

async function briefing(c,context,call){
  const {skill,unit,correct,total}=context;
  if(student.has(c.task))return {facts:{skill,unit,correct,total,missed:context.missed,tip:context.tip}};
  if(c.task==='author')return {facts:{skill,unit}};
  if(c.task==='feedback')return {facts:{skill,submitted:context.submitted,assigned:context.assigned,correct,total}};
  const {yearId,assignmentId,releaseId}=c;
  const facts=await call('service_staff_evidence_24',{p_year:yearId,p_assignment:assignmentId,p_release:releaseId});
  if(facts.scope!=='current')throw {code:'42501'};
  if(c.task==='summary'){
    validate(facts,c,'teacher');
    const {gaps}=coverageMetrics(facts);
    // Only the digest binds the request to its evidence. Neither the
    // provider nor its stored receipt needs session or student identifiers.
    return {source:facts.sessions.map(s=>s.id).sort(),facts:{enrolled:facts.learners.length,active:new Set(facts.sessions.map(s=>s.learnerId)).size,
      completed:facts.sessions.length,gaps:gaps.length,focus:gaps[0]?.skill??null}};
  }
  const board=await call('service_intervention_245',{p_command:{op:'board',yearId,assignmentId,releaseId}});
  if(board.role!=='teacher'||board.yearId!==yearId||board.assignmentId!==assignmentId||board.releaseId!==releaseId)
    throw {code:'42501'};
  let group;
  const proposals=await suggestions(board,facts,c,g=>{if(g.skillId===c.skillId)group=g});
  const proposal=proposals.find(p=>p.skillId===c.skillId);
  if(!group||!proposal||proposal.skill!==skill)throw {code:'PT409'};
  return {source:proposal.revision,facts:{skill,prerequisite:proposal.prerequisite,learners:proposal.learners.length,
    confidence:proposal.confidence,misconception:misconception(facts,group,proposal.learners)}};
}

async function hash(task,facts,source){
  const bytes=new TextEncoder().encode(JSON.stringify(['simulation-v1',task,facts,source]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}

function draftView(d,uuid){
  if(!uuid(d.id)||!uuid(d.skillId)||!Number.isSafeInteger(d.revision)||d.revision<1||
      !['pending','kept','rejected'].includes(d.status)||!clean(d.original,1400)||!clean(d.text,1400)||
      (d.reason!==''&&!clean(d.reason,300))||!Number.isFinite(Date.parse(d.createdAt)))throw Error();
  const {id,skillId,revision,status,original,text,reason,createdAt}=d;
  return {id,skillId,revision,status,original,text,reason,createdAt};
}

export async function handleAssistant(identity,body,rpc,checks){
  const {uuid,plain,denied,invalid,unavailable}=checks,c=body.command;
  if(!['teacher','student'].includes(identity.role))return denied();
  if(identity.ai!==true||identity.interventions!==true||(identity.role==='teacher'&&identity.analytics!==true))
    return unavailable();
  if(!keys(body,['action','schoolId','command'])||!uuid(body.schoolId)||!plain(c))return invalid();
  if(c.op==='generate'&&(typeof c.task!=='string'||!Object.hasOwn(inputs,c.task)))return invalid();
  if((c.op==='generate'&&student.has(c.task))!==(identity.role==='student'))return denied();
  if(!valid(c,uuid))return invalid();

  const call=async(name,args)=>{
    const {data,error}=await rpc(name,{p_actor:identity.actorId,p_session:identity.sessionId,p_school:body.schoolId,...args});
    if(error)throw error;
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error();
    return data;
  };
  const ledger=p_command=>call('service_ai_ledger_25',{p_command});
  try{
    if(c.op==='drafts'){
      const {drafts,hasMore}=await ledger(c);
      if(!Array.isArray(drafts)||drafts.length>20||typeof hasMore!=='boolean')return unavailable();
      return {status:200,data:{drafts:drafts.map(d=>draftView(d,uuid)),hasMore}};
    }
    if(c.op==='review'){
      const {draft}=await ledger(c);
      if(draft.id!==c.draftId||draft.revision!==c.revision+1)return unavailable();
      return {status:200,data:{draft:draftView(draft,uuid)}};
    }
    const {op,requestId,...selector}=c;
    const context=await call('service_ai_context_25',{p_selector:selector});
    if(context.task!==c.task||context.role!==identity.role||!checks.revision(context.scopeKey))return unavailable();
    const {facts,source}=await briefing({...selector,schoolId:body.schoolId},context,call);
    const receipt={requestId,selector,scopeKey:context.scopeKey,revision:await hash(c.task,facts,source)};
    let row=await ledger({op:'reserve',...receipt});
    if(row.state==='reserved'){
      let text;
      try{
        ({text}=await generateAdvice(c.task,facts));
        if(!clean(text,1400))throw Error();
      }catch{
        try{await ledger({op:'fail',...receipt})}catch{ /* Lease remains bounded if the database is down. */ }
        return unavailable();
      }
      // A lost completion response must remain replayable. Never turn it
      // into a failed generation. Finish independently rechecks the scope.
      row=await ledger({op:'finish',...receipt,text});
    }
    if(row.state!=='done'||!clean(row.text,1400)||!Number.isSafeInteger(row.remaining)||row.remaining<0)return unavailable();
    const data={task:c.task,simulated:true,text:row.text,remaining:row.remaining};
    if(c.task==='author'){
      if(row.draft.skillId!==c.skillId||row.draft.original!==row.text)return unavailable();
      data.draft=draftView(row.draft,uuid);
    }
    return {status:200,data};
  }catch(e){
    if(e?.code==='42501')return denied();
    if(['PT409','40001','55P03'].includes(e?.code))return changed();
    if(e?.code==='PT429')return {status:429,error:'ai_budget_exhausted'};
    if(e?.code==='54000')return {status:413,error:'analytics_limit'};
    if(['22023','22P02','23514'].includes(e?.code))return invalid();
    return unavailable();
  }
}
