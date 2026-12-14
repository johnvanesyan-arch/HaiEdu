import {localEdge} from './local-edge.mjs';
import {actor,token} from './session-rate-budget.mjs';
// Actual recursively loaded Edge/shared sources and real SQL. Provider Auth and
// existing live-session gate are explicit doubles; no remote services are used.
export function rateEndpoint(name,admin,{active=true,authenticated=true,mode='enforce-v1'}={}) {
  const bearer=token(1,{aal:'aal2',iss:'https://isolated.invalid/auth/v1',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600});
  admin.auth={...admin.auth,getUser:async()=>authenticated?{data:{user:{id:actor(1)}},error:null}:{data:{user:null},error:{status:401}},
    getClaims:async()=>authenticated?{data:{claims:JSON.parse(Buffer.from(bearer.split('.')[1],'base64url'))},error:null}:{data:null,error:{status:401}}};
  const {handler,messages}=localEdge(name,admin,{
    HAIEDU_INSTITUTIONAL_BETA_MODE:'rehearsal-v1',HAIEDU_SCHOOL_YEAR_MODE:'v1',HAIEDU_RATE_BUDGETS_MODE:mode,
    SUPABASE_URL:'https://isolated.invalid',SUPABASE_SERVICE_ROLE_KEY:'isolated-only',
  },active);
  return {messages,async call(body={},method='POST') {return handler(new Request('https://isolated.invalid/functions/v1/'+name,{method,headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}));}};
}
