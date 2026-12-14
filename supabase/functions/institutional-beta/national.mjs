// The server derives the actor and session. Scope, grants and publication
// eligibility are resolved again by PostgreSQL, also on replay.
import {commands} from './national-contract.mjs';

const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0&&x<1e9;
const matches={
  uuid,scope:x=>x===null||uuid(x),int:integer,year:x=>integer(x)&&x>=1900&&x<2200,
  bool:x=>typeof x==='boolean',null:x=>x===null,
  digest:x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),
  name:x=>typeof x==='string'&&x.trim().length>0&&[...x].length<=80&&!/[\u0000-\u001f\u007f-\u009f]/.test(x),
};
const invalid=()=>({status:400,error:'national_invalid'});
const denied=()=>({status:403,error:'national_unavailable'});
const failed=()=>({status:503,error:'national_service_unavailable'});

function valid(c){
  if(!object(c)||!Object.hasOwn(c,'op')||typeof c.op!=='string'||!Object.hasOwn(commands,c.op))return false;
  const fields=commands[c.op][2];
  return Object.keys(c).length===Object.keys(fields).length+1&&Object.entries(fields)
    .every(([k,t])=>Object.hasOwn(c,k)&&(Array.isArray(t)?t.includes(c[k]):matches[t](c[k])));
}

// A newly added database column must never silently become part of a
// dashboard reply. Reject unexpected keys, including inside paged results.
const exact=(row,keys)=>object(row)&&Object.keys(row).length===keys.length&&keys.every(k=>Object.hasOwn(row,k));
const rows=(list,limit,keys,accept)=>Array.isArray(list)&&list.length<=limit&&list.every(r=>exact(r,keys)&&accept(r));
const paged=(d,key)=>exact(d,[key,'hasMore'])&&typeof d.hasMore==='boolean';
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
function safe(c,d,role){
  if(!object(d))return false;
  switch(c.op){
    case 'directory':
      return exact(d,['scope','regions','unmapped','expiresAt'])&&
        rows(d.regions,100,['id','name','schools'],r=>uuid(r.id)&&typeof r.name==='string'&&integer(r.schools))&&
        (role==='admin'?d.scope==='master'&&integer(d.unmapped)&&d.expiresAt===null:
          d.unmapped===null&&(d.scope==='none'?d.regions.length===0&&d.expiresAt===null:
            instant(d.expiresAt)&&(d.scope==='national'||(d.scope==='regional'&&d.regions.length===1))));
    case 'schools':
      return paged(d,'schools')&&rows(d.schools,25,['id','name','regionId'],r=>uuid(r.id)&&
        typeof r.name==='string'&&(c.regionId===null?uuid(r.regionId)||(role==='admin'&&r.regionId===null):r.regionId===c.regionId));
    case 'delegates':
      return paged(d,'memberships')&&rows(d.memberships,25,
        ['id','schoolId','schoolName','delegationId','regionId','expiresAt','grantRegionId'],
        r=>uuid(r.id)&&uuid(r.schoolId)&&typeof r.schoolName==='string'&&
          (r.delegationId===null?r.regionId===null&&r.expiresAt===null&&matches.scope(r.grantRegionId):
            uuid(r.delegationId)&&matches.scope(r.regionId)&&instant(r.expiresAt)&&r.grantRegionId===null));
    case 'releases':
      return paged(d,'releases')&&rows(d.releases,20,['releaseId','subject','grade','number','units'],
        r=>uuid(r.releaseId)&&typeof r.subject==='string'&&integer(r.grade)&&integer(r.number)&&integer(r.units));
    case 'curriculum':case 'control':
      return exact(d,['releaseId','schoolId','revision','version','stage','source','schools','classes','units',
        'baseline','effective','addition','actions'])&&d.schoolId===c.schoolId&&d.releaseId===c.releaseId&&
        matches.digest(d.revision)&&[d.baseline,d.effective].every(a=>Array.isArray(a)&&a.length<=256&&a.every(uuid))&&
        Array.isArray(d.actions)&&d.actions.every(action=>commands.control[2].decision.includes(action));
    case 'operations':
      return exact(d,['regionId','open','urgent','overdue','recovery','lastDrillAt','incidents','regionalEscalations','asOf'])&&
        c.regionId===d.regionId&&instant(d.asOf)&&[d.open,d.urgent,d.overdue,d.regionalEscalations].every(integer)&&
        (d.regionId===null||(d.recovery===null&&d.lastDrillAt===null&&d.regionalEscalations===0))&&
        rows(d.incidents,22,['regionId','kind','status','revision'],i=>integer(i.revision)&&
          ['acknowledged','escalated'].includes(i.status)&&['support','recovery'].includes(i.kind)&&
          (i.regionId===d.regionId||(d.regionId===null&&uuid(i.regionId)&&i.status==='escalated')));
    case 'analytics':
      if(d.regionId!==c.regionId||d.year!==c.year||
        !exact(d,['year','regionId','asOf','state','schools','learners','participation']))return false;
      if(d.state==='published')return instant(d.asOf)&&integer(d.schools)&&d.schools>=3&&integer(d.learners)&&d.learners>=20&&
        d.learners%5===0&&integer(d.participation)&&d.participation<=100&&d.participation%5===0;
      return (d.state==='pending'?d.asOf===null:d.state==='suppressed'&&instant(d.asOf))&&
        d.schools===null&&d.learners===null&&d.participation===null;
    case 'createRegion':return exact(d,['name','regionId'])&&uuid(d.regionId)&&matches.name(d.name);
    case 'linkSchool':return exact(d,['schoolId','regionId'])&&d.schoolId===c.schoolId&&d.regionId===c.regionId;
    case 'delegate':return exact(d,['delegationId','regionId','expiresAt'])&&uuid(d.delegationId)&&
      d.regionId===c.regionId&&instant(d.expiresAt);
    case 'revoke':return exact(d,['delegationId','revoked'])&&d.delegationId===c.delegationId&&d.revoked===true;
    case 'publishSnapshot':return exact(d,['year','asOf'])&&d.year===c.year&&instant(d.asOf);
    case 'incident':return exact(d,['regionId','kind','status','revision'])&&d.regionId===c.regionId&&
      d.kind===c.kind&&integer(d.revision)&&['acknowledged','escalated','resolved'].includes(d.status);
    case 'recordDrill':return exact(d,['recovery','lastDrillAt'])&&instant(d.lastDrillAt)&&
      d.recovery===(c.passed?'passed':'failed');
    default:return false;
  }
}

export async function nationalCommand(identity,body,rpc){
  if(!uuid(identity?.actorId)||!uuid(identity.sessionId)||!['admin','school_admin'].includes(identity.role))return denied();
  if(!object(body)||body.action!=='national'||Object.keys(body).length!==2||!valid(body.command))return invalid();
  const c=body.command;
  if(commands[c.op][1]==='master'&&identity.role!=='admin')return denied();
  try{
    const {data,error}=await rpc('service_national_26',{p_actor:identity.actorId,p_session:identity.sessionId,p_command:c});
    if(error){
      if(error.code==='42501')return denied();
      if(['22023','22P02'].includes(error.code))return invalid();
      if(['PT409','23505','40001'].includes(error.code))return {status:409,error:'national_changed'};
      if(error.code==='54000')return {status:413,error:'national_limit'};
      return failed();
    }
    return safe(c,data,identity.role)?{status:200,data}:failed();
  }catch{return failed();}
}
