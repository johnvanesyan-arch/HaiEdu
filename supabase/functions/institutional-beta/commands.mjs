// Never pass the caller's body through to a service. This contract has no
// student identifiers, messages, contact details or production activation.
const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const revision = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const page = {offset:x=>Number.isSafeInteger(x) && x >= 0 && x <= 100000};
const review = {revision,requestId:uuid};
const change = {caseId:uuid,revision:x=>Number.isSafeInteger(x) && x>0 && x<=999999999,requestId:uuid};
const school = ['school_admin'], both = [...school,'admin'];
const routes = {
  configuration: [school,'configuration',{}],
  reviewConfiguration: [school,'configuration',review],
  holdConfiguration: [school,'configuration',review],
  supportSchools: [['admin'],'inbox',page],
  supportList: [both,'support',page],
  supportOpen: [school,'support',{category:x=>['access','enrollment','technical','content','privacy','outage'].includes(x),requestId:uuid}],
  supportClaim: [both,'support',change],
  supportEscalate: [school,'support',change],
  supportResolve: [both,'support',{...change,resolution:x=>['guidance','corrected','restored','duplicate'].includes(x)}],
  supportClose: [school,'support',change],
  supportReopen: [school,'support',change],
};
const invalid = () => ({status:400,error:'invalid_beta_request'});
const denied = () => ({status:403,error:'beta_unavailable'});
const failed = () => ({status:503,error:'beta_service_unavailable'});
export async function betaCommand(identity,body,rpc){
  if (!uuid(identity?.actorId) || !uuid(identity.sessionId)) return denied();
  if (!object(body) || typeof body.action !== 'string' || !Object.hasOwn(routes,body.action)) return invalid();
  const [roles,kind,checks] = routes[body.action];
  if (!roles.includes(identity.role)) return denied();
  if (!Object.hasOwn(body,'schoolId') || (kind==='inbox' ? body.schoolId!==null : !uuid(body.schoolId))) return invalid();
  if (Object.keys(body).length!==2+Object.keys(checks).length) return invalid();
  const fields = {};
  for (const [key,check] of Object.entries(checks)){
    if (!Object.hasOwn(body,key) || !check(body[key])) return invalid();
    fields[key]=body[key];
  }
  try{
    const args={p_actor:identity.actorId,p_session:identity.sessionId,p_school:body.schoolId,p_action:body.action,p_fields:fields};
    const {data,error}=await rpc('service_beta_'+kind+'_19',args);
    if (error){
      if(error.code==='42501')return denied();
      if(['22023','22P02'].includes(error.code))return invalid();
      if(['beta_changed','beta_conflict','beta_incomplete','beta_support_conflict'].includes(error.message))
        return {status:409,error:error.message};
      return failed();
    }
    if(!object(data))return failed();
    if(kind==='configuration' && (data.schoolId!==body.schoolId || data.launchAllowed!==false))return failed();
    return {status:200,data};
  }catch{return failed();}
}
