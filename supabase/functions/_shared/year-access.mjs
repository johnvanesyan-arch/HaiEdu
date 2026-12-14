// Only use after verifying this bearer with Auth or the project's JWKS.
// The claim identifies a session for SQL verification. Roles, memberships
// and the enabled school come from the database, never from JWT metadata.
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
export function yearSession(token,actor,admin=false) {
  try {
    const payload=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    const claims=JSON.parse(atob(payload.padEnd(Math.ceil(payload.length/4)*4,'=')));
    if(claims.sub!==actor||!uuid(claims.session_id)||(admin&&claims.aal!=='aal2'))return null;
    return claims.session_id;
  }catch{return null;}
}

// null signals an unavailable or ambiguous result, {} a legacy school.
// Never return a roster or a provider diagnostic in a dashboard hint.
/** @param {string | null} [schoolId] Explicit administrator school, if selected. */
export async function schoolYearAccess(client,token,actor,schoolId) {
  const session=yearSession(token,actor);
  if(!session)return null;
  try{
    const {data,error}=await client.rpc('service_year_access_185',{
      p_actor:actor,p_session:session,p_school:schoolId ?? null,
    });
    if(error||!data||typeof data!=='object'||Array.isArray(data))return null;
    if(!Object.keys(data).length)return {};
    const hint=data.yearAccess;
    if(hint?.actorId!==actor)return null;
    if(hint.historyOnly===true && !schoolId && !hint.schoolId)
      return {yearAccess:{actorId:actor,historyOnly:true}};
    if(!uuid(hint.schoolId)||hint.historyOnly!==undefined)return null;
    if(schoolId&&(hint.schoolId!==schoolId||!yearSession(token,actor,true)))return null;
    return {yearAccess:{actorId:actor,schoolId:hint.schoolId}};
  }catch{return null;}
}
