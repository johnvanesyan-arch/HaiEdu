// Use the existing two-school, two-subject fixture. Platform and local
// administrators, memberships and evidence are all fictional.
import {readFileSync,readdirSync} from 'node:fs';
import {id} from './year-lifecycle-db.mjs';
import {randomUUID} from 'node:crypto';
import {nationalSources} from './national-curriculum.mjs';
import {aiSchool} from './ai25.mjs';
import {betaSQL,platformIdentity} from './beta-school.mjs';

export {id};
export function nationalSQL(){
  const dir='supabase/releases/sprint-26/';
  return readdirSync(dir).filter(f=>/^\d\d-.*\.sql$/.test(f)).sort()
    .map(name=>readFileSync(dir+name,'utf8')).join('\n');
}
export async function installNational(db){
  await db.exec(platformIdentity+betaSQL());
  await db.exec(nationalSources);
  await db.exec(nationalSQL());
}

export async function nationalSchool(){
  const school=await aiSchool();
  try{
    await installNational(school.db);
    const call=(actor,command,session=actor+100)=>school.db.transaction(async tx=>{
      await tx.exec('set local role service_role');
      const {rows}=await tx.query('select public.service_national_26($1,$2,$3::jsonb) as result',
        [id(actor),id(session),JSON.stringify(command)]);
      return rows[0].result;
    });
    return {...school,call};
  }catch(error){await school.close();throw error;}
}

export async function seedDirectory(call){
  const write=(op,fields)=>call(10,{op,requestId:randomUUID(),...fields});
  const {regionId:regionA}=await write('createRegion',{name:'Հյուսիս'});
  const {regionId:regionB}=await write('createRegion',{name:'Հարավ'});
  await write('linkSchool',{schoolId:id(1),regionId:regionA});
  await write('linkSchool',{schoolId:id(2),regionId:regionB});
  return {regionA,regionB};
}
