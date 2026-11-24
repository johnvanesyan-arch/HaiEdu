import {enforceRateBudget} from './rate-budget.mjs';
import {verifyTeacherReadIdentity} from './teacher-read-identity.mjs';
import {isTeacherWorkspaceRequest} from './teacher-workspace-request.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const json=(data,status=200,timing=null)=>new Response(JSON.stringify(data),{status,headers:{...(timing?{'Server-Timing':timing}:{}),'Access-Control-Expose-Headers':'Server-Timing','Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Max-Age':'600'}});
export function createTeacherWorkspaceHandler({createAdmin,env,rateBudget=enforceRateBudget,rateBudgetRoute="get-teacher-workspace"}) {
 return async request=>{
  if(request.method==='OPTIONS')return json({ok:true});
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  if(!env.url||!env.key)return json({error:'server_not_configured'},503);
  const header=request.headers.get('Authorization');if(!/^Bearer\s+\S+$/i.test(header??''))return json({error:'unauthorized'},401);
  const started=Date.now();
  try {
   const raw=await request.text();if(new TextEncoder().encode(raw).length>4096)return json({error:'workspace_request_invalid'},400);
   let body;try{body=JSON.parse(raw);}catch{return json({error:'workspace_request_invalid'},400);}
   const {assignmentId=null,cursor=null,workId=null,recent=[]}=body??{};
   const activity=body?.activity===true&&Object.keys(body).length===1;
   if(!activity&&!isTeacherWorkspaceRequest(body))return json({error:'workspace_request_invalid'},400);
   const admin=createAdmin(env.url,env.key),token=header.replace(/^Bearer\s+/i,'');
   const authStarted=Date.now();
   const identity=await verifyTeacherReadIdentity(admin,token,env.url);if(!identity)return json({error:'unauthorized'},401);
   const authDuration=Date.now()-authStarted;
   const data={user:identity};
   let auth;try{const p=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');auth=JSON.parse(atob(p+'='.repeat((4-p.length%4)%4))).session_id;}catch{}
   if(!uuid(auth))return json({error:'account_or_session_inactive'},403);
   const rateDenied=await rateBudget(request,admin,data.user.id,token,rateBudgetRoute);if(rateDenied)return rateDenied;

   const dataStarted=Date.now();
   const r=activity
    ?await admin.rpc('service_teacher_assignment_activity',{p_actor:data.user.id,p_session:auth})
    :await admin.rpc('service_teacher_workspace',{p_actor:data.user.id,p_auth:auth,p_assignment:assignmentId,p_cursor:cursor,p_work:workId,p_recent:recent});
   if(r.error){
    const m=String(r.error.message??'');
    // The activity projection rechecks live authority through both existing
    // helpers. Expiry/revocation is a denial, not an availability failure.
    const denied=m.includes('workspace_context_unavailable')||activity&&['resource_forbidden','written_context_unavailable'].includes(m.split('\n')[0].trim());
    const invalid=m.includes('workspace_request_invalid')||['22P02','22007'].includes(r.error.code);
    return json({error:denied?'workspace_context_unavailable':invalid?'workspace_request_invalid':'workspace_unavailable'},denied?403:invalid?400:503);
   }
   const dataDuration=Date.now()-dataStarted;
   // The workspace transaction validates the actor/session before reading.
   // A separate final RPC catches logout, disabled accounts and role changes
   // committed while that projection was being read.
   const finalActor=await admin.rpc('service_teacher_dashboard_actor',{p_actor:data.user.id,p_session:auth});
   if(finalActor.error)return json({error:finalActor.error.code==='42501'?'workspace_context_unavailable':'workspace_unavailable'},finalActor.error.code==='42501'?403:503);
   if(finalActor.data?.profile?.role!=='teacher'||finalActor.data?.profile?.account_status!=='active')return json({error:'workspace_context_unavailable'},403);
   return json(r.data,200,`auth;dur=${authDuration},data;dur=${dataDuration},total;dur=${Date.now()-started}`);
  }catch(error){return json({error:error?.code==='auth_verification_unavailable'?'auth_verification_unavailable':'workspace_unavailable'},503);}
 };
}
