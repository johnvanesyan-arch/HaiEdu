import {readFileSync} from 'node:fs';
import {studentTaskFixture,id,context,token,textDefinition} from './teacher-task-student-api.mjs';
import {createWrittenWorkHandler} from '../../supabase/functions/_shared/written-work-handler.mjs';
import {compile} from './learning-acceptance.mjs';
export {id,context,token,textDefinition};
export const activityMigration='supabase/updates/sql/20261124212613_assignment_activity_summary.sql';
export async function activityFixture(t){
 const f=await studentTaskFixture({review:true});t?.after(()=>f.db.close());
 await f.db.exec('alter table classes add column if not exists teacher_id uuid,add column if not exists academic_year text;');
 await f.db.exec(readFileSync('supabase/migrations/20261028180038_teacher_today_workspace.sql','utf8'));
 await f.db.exec(readFileSync('supabase/migrations/0012_live_session_gate.sql','utf8'));
 await f.db.exec(readFileSync('supabase/migrations/20261028220526_teacher_dashboard_batched_reads.sql','utf8'));
 await f.db.exec(readFileSync(activityMigration,'utf8'));
 f.admin.auth.getClaims=async value=>{
  const result=await f.admin.auth.getUser(value);if(result.error)return{error:{name:'AuthInvalidJwtError'}};
  return{data:{claims:{...JSON.parse(Buffer.from(value.split('.')[1],'base64url').toString()),sub:result.data.user.id,iss:'https://fixture.invalid/auth/v1',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600}}};
 };
 const {hasActiveLiveSession}=compile(readFileSync('supabase/functions/_shared/auth.ts','utf8'),{},['hasActiveLiveSession']);
 const handleCourseWork=createWrittenWorkHandler({createAdmin:()=>f.admin,hasActiveLiveSession,env:{url:'https://fixture.invalid',key:'fixture-only'}});
 const activity=async(role,actor=role==='teacher'?20:10,session=role==='teacher'?420:401)=>{
  const r=await f.admin.rpc('service_'+role+'_assignment_activity',{p_actor:id(actor),p_session:id(session)});
  if(r.error)throw Error(r.error.message);return r.data;
 };
 return {...f,activity,handleCourseWork};
}
