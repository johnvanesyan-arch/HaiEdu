// The controller and transport rehearsals use the same fictional school.
// There is no provider client, live account, credential or network setup.
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {id} from './year-lifecycle-db.mjs';
import {interventionSchool,intervene,interventionScope} from './interventions.mjs';

// Reduced projection of the two governed-guide tables. Only fictional
// hints appear here. The full schema is exercised in ai-full.mjs.
const guides=`
create table public.skill_remediation_guides(
  id uuid primary key, skill_id uuid, hint_1_hy text, status text, guide_version int
);
create table public.remediation_guide_authoring_versions(
  guide_scope text, guide_source_id uuid, lifecycle_status text,
  published_runtime_version int, content_snapshot jsonb, actor_aal text
);
insert into public.skill_remediation_guides values
  ('${id(25781)}','${id(781)}','Ամբողջը բաժանիր հավասար մասերի և համեմատիր համարիչն ու հայտարարը։','published',1),
  ('${id(25783)}','${id(783)}','Նույն հայտարարով կոտորակները գումարելիս մտածիր, թե քանի հավասար մաս ես միավորում։','published',1);
insert into public.remediation_guide_authoring_versions
  select 'skill',id,'published',guide_version,
    jsonb_build_object('skillId',skill_id,'hint1Hy',hint_1_hy),'aal2' from public.skill_remediation_guides;
`;

const script=name=>readFileSync('supabase/releases/sprint-25/'+name+'.sql','utf8');
export async function seedAIContext(db){
  await db.exec(guides);
  await db.exec(script('00-context'));
}
export async function seedAI(db){
  await seedAIContext(db);
  await db.exec(script('01-ledger'));
}

export async function aiSchool(){
  const school=await interventionSchool();
  try{
    await seedAI(school.db);
    return school;
  }catch(error){await school.close();throw error}
}

// Exercise the actual assignment and scoring workflow. The caller chooses
// whether the student has submitted, so gated and completed states can coexist.
export async function practice(db,{submitted=false,title='Կոտորակների կրկնություն'}={}){
  const teacher=command=>intervene(db,13,{...interventionScope,...command});
  const {today}=await teacher({op:'board'});
  const {planId}=await teacher({
    op:'save',planId:null,revision:0,requestId:randomUUID(),kind:'remediation',title,
    items:[id(4011),id(4012)],learners:[id(2501)],dueOn:today,reviewOn:null,
    parentId:null,evidence:null,reason:'',
  });
  await teacher({op:'approve',planId,revision:1,requestId:randomUUID(),reason:''});
  await teacher({op:'assign',planId,revision:2,requestId:randomUUID(),reason:''});
  if(submitted){
    await intervene(db,2501,{op:'open',planId});
    await intervene(db,2501,{op:'submit',planId,requestId:randomUUID(),
      answers:[{itemId:id(4011),value:'1'},{itemId:id(4012),value:'0'}]});
  }
  return {planId,title};
}
