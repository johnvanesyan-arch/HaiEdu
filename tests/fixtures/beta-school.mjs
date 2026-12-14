// Disposable fixture. Credential-free. Use the same handlers and SQL as the
// dashboards, substituting only provider Auth and the unrelated course data.
import { readFileSync } from 'node:fs';
import { id } from './year-lifecycle-db.mjs';
import { yearBrowserBackend, serviceRpc } from './year-browser-backend.mjs';
import { yearEdge, installYearBackend } from './year-edge.mjs';
import { runYearWorker } from '../../supabase/releases/sprint-18-5/year-worker.mjs';

export const betaRoute='institutional-beta';
export const betaSQL=()=>['01-configuration','02-support','03-inbox'].map(file=>
  readFileSync('supabase/releases/sprint-19/'+file+'.sql','utf8')).join('\n');
export const platformIdentity=`
  insert into auth.users(id) values ('${id(10)}');
  insert into auth.sessions(id,user_id,aal) values ('${id(110)}','${id(10)}','aal2');
  insert into profiles(id,role,account_status) values ('${id(10)}','admin','active');`;

export async function betaSchool(){
  const backend=await yearBrowserBackend();
  const {db}=backend;
  try{
    await installYearBackend(db);
    await db.exec(platformIdentity+betaSQL());
    const actors=new Map();
    const actor=n=>{
      if(!actors.has(n))actors.set(n,yearEdge(db,n,{betaMode:'rehearsal-v1'}));
      return actors.get(n);
    };
    const request=async(n,action,fields={},school=1,expected=200)=>{
      const {status,body}=await actor(n).post(betaRoute,{action,schoolId:school===null?null:id(school),...fields});
      if(status!==expected) throw Error(action+' '+status+' '+body.error);
      return body.data??body.error;
    };
    async function prepare(){
      const run=async(n,action,body={})=>{
        const r=await backend.command(n,{action,schoolId:id(1),...body});
        if(r.status!==200)throw Error(action+' '+r.error);
        return r.data;
      };
      const [{id:caseId}]=await run(11,'claims',{status:'open',after:null});
      const {revision}=await run(11,'reviewClaim',{caseId});
      await run(11,'resolveClaim',{caseId,revision,decision:'handover',reason:'Դասաբաշխման փոփոխություն'});
      await run(13,'createClassroom',{yearId:id(31),programmeId:id(82),designation:'A'});
      await runYearWorker(serviceRpc(db));
    }
    return {...backend,request,actor,prepare};
  }catch(error){await backend.close();throw error;}
}
