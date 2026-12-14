// Local Auth identity double, real session/role checks, real admission and
// year SQL. Only the unrelated course navigation and Today projections are
// supplied by fixtures. No hosted URL, RPC or browser key is accepted.
import {readFileSync} from 'node:fs';
import {localEdge} from './local-edge.mjs';
import {migrationPath,token} from './session-rate-budget.mjs';
import {id} from './year-lifecycle-db.mjs';
import {serviceRpc} from './year-browser-backend.mjs';

export const endpoint='academic-year-workspace';
const origin='https://isolated.invalid';
const sql=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
export async function installYearBackend(db){
  await db.exec(readFileSync(migrationPath,'utf8')+sql('07-backend')+sql('08-legacy-mapping')+sql('09-worker')+
    sql('10-transitions')+readFileSync('tests/fixtures/year-analytics-columns.sql','utf8')+
    sql('11-history')+sql('12-recovery')+sql('13-claim-closure'));
}
export function yearEdge(db,n,{mode='v1',aal='aal2',fail,session=n+100,profileMode='off',analyticsMode='off',interventionMode='off',aiMode='off',betaMode='off',nationalMode='off'}={}){
  const calls=[],messages=[],routes=new Map(),sqlRpc=serviceRpc(db);
  const claims={sub:id(n),session_id:id(session),aal,iss:origin+'/auth/v1',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600};
  const bearer=token(n,claims);
  const env={SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
    HAIEDU_RATE_BUDGETS_MODE:'off',HAIEDU_SCHOOL_YEAR_MODE:mode,HAIEDU_LEARNER_PROFILE_MODE:profileMode,
    HAIEDU_ADVANCED_ANALYTICS_MODE:analyticsMode,HAIEDU_INTERVENTION_MODE:interventionMode,HAIEDU_AI_MODE:aiMode,HAIEDU_INSTITUTIONAL_BETA_MODE:betaMode,HAIEDU_NATIONAL_MODE:nationalMode};
  const client={
    auth:{
      getClaims:async value=>value===bearer?{data:{claims}}:{error:{status:401}},
      getUser:async value=>value===bearer?{data:{user:{id:id(n)}}}:{error:{status:401}},
    },
    from(table){
      const filters={};
      const query=async()=>{
        let data;
        if(table==='profiles')data=await db.query('select role,account_status,display_name from profiles where id=$1',[filters.id]);
        else if(table==='institutional_memberships')data=await db.query(
          'select id,valid_from,valid_to from institutional_memberships where school_id=$1 and person_id=$2 and role=$3 and status=$4',
          [filters.school_id,filters.person_id,filters.role,filters.status]);
        else if(table==='academic_years')data=await db.query(
          'select id,label,starts_on,ends_on,status from academic_years where school_id=$1 order by starts_on desc',[filters.school_id]);
        else throw Error('Unexpected dashboard table');
        return {data:data.rows};
      };
      return {select(){return this},eq(k,v){filters[k]=v;return this},order:query,
        then(resolve,reject){return query().then(resolve,reject)},
        maybeSingle:async()=>({data:(await query()).data[0]??null})};
    },
    async rpc(name,args){
      calls.push(name);
      if(fail===name)return {error:{code:'XX000',message:'internal_database_detail'}};
      if(name==='service_student_learning_navigation')
        return {data:{navigationVersion:'authorized-learning-navigation-v1',contexts:[],readOnly:true}};
      if(name==='service_teacher_dashboard_actor')return {data:{institutionalTeacher:true,profile:{display_name:'Teacher'}}};
      if(['service_teacher_dashboard_directory','service_teacher_dashboard_home'].includes(name))
        return {data:{institutionalTeacher:true,institutionalOptions:[],classes:[],
          directory:{activeCount:0,archiveCount:0,offset:0,matching:0,archive:args.p_archive??false,hasMore:false}}};
      return sqlRpc(name,args);
    }
  };
  async function send(name,body,{method='POST',headers={}}={}){
    if(!routes.has(name))routes.set(name,localEdge(name,client,env));
    const route=routes.get(name);
    const response=await route.handler(new Request(origin+'/functions/v1/'+name,{
      method,headers:{authorization:'Bearer '+bearer,'content-type':'application/json',...headers},
      ...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{}),
    }));
    messages.push(...route.messages.splice(0));
    return response;
  }
  return {send,calls,messages,async post(name,body,options){
    const result=await send(name,body,options);
    return {status:result.status,body:await result.json()};
  }};
}
