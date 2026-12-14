// Disposable Sprint 24 cohort with synthetic practice snapshots. These rows
// exercise workflow mechanics only and are never imported into a real bank.
import {readFileSync} from 'node:fs';
import {analyticsAssignmentId,analyticsSchool} from './analytics24.mjs';
import {id} from './year-lifecycle-db.mjs';

export const interventionScope={yearId:id(31),assignmentId:analyticsAssignmentId,releaseId:id(381)};
const q=n=>"'"+id(n)+"'";

function migrationSource(migration,start,end){
  const sql=readFileSync('supabase/migrations/'+migration+'.sql','utf8');
  const left=sql.indexOf('create or replace function public.'+start+'(');
  const right=sql.indexOf('create or replace function public.'+end+'(',left);
  if(left<0||right<left)throw Error('Missing migration body in '+migration);
  return sql.slice(left,right);
}

// Use the real school and learning model stamp functions on new sessions.
// This small database lacks some production constraints. The full migration
// rehearsal independently exercises the same submit path.
const context=`
insert into auth.sessions(id,user_id,aal) values
  ${Array.from({length:10},(_,i)=>`(${q(2601+i)},${q(2501+i)},'aal2')`).join(',\n  ')};
alter table public.learning_sessions alter column academic_context_status drop default,
  add column planned_item_count integer, add column answered_count integer default 0,
  add column correct_count integer default 0, add column metadata jsonb default '{}';
alter table public.learning_session_items alter column id set default gen_random_uuid(), add column ordinal integer;
alter table public.attempts alter column id set default gen_random_uuid(), add column score numeric,
  add column created_at timestamptz default now(), add column normalized_response jsonb, add column error_code text;
create table public.learning_model_runtime_bindings(
  curriculum_release_id uuid, unit_code text, learning_model_configuration_id uuid, status text
);
insert into public.learning_model_runtime_bindings values (${q(381)},'sample',${q(481)},'active');
${migrationSource('0108_sprint_14c_student_onboarding_context','stamp_learning_session_academic_context_14c',
  'prevent_learning_session_identity_mutation')}
${migrationSource('0048_sprint_12a_session_model_provenance','stamp_learning_session_model_configuration',
  'prevent_learning_session_model_rebinding')}
`;

const exposure=`
alter table public.learning_session_items add column hint_level_used integer default 0;
create table public.item_families(id uuid primary key,code text);
create table public.item_templates(id uuid primary key,item_family_id uuid,code text);
insert into public.item_families values (${q(881)},'TEST-F1'),(${q(883)},'TEST-F2');
insert into public.item_templates
  select item_id,item_family_id,item_code_snapshot from public.assessment_blueprint_items
    where assessment_blueprint_id=${q(606)};
create table public.student_item_exposure_events(
  id uuid primary key default gen_random_uuid(), student_id uuid, item_id uuid, item_family_id uuid, item_template_id uuid,
  item_code text,family_code text,template_code text,variant_key text,purpose text,session_id uuid,
  session_item_id uuid unique,served_at timestamptz,answered_at timestamptz,attempt_id uuid,correct boolean,
  help_used boolean default false,hint_level_used integer default 0,response_time_ms integer,updated_at timestamptz
);
${migrationSource('0013_sprint_11a_item_identity_exposure_pools','service_record_item_exposure',
  'record_session_graded_attempt')}
${readFileSync('supabase/migrations/0076_sprint_12_5_chapter_review_exposure_integration.sql','utf8')}
`;

// New work shares the course option-order trigger and semantic exceptions.
// Exclude the historical backfill because the cohort is already completed.
const presentation=`
create table public.item_options(
  item_id uuid,option_key text,content_hy text,display_order integer,primary key(item_id,option_key)
);
insert into public.item_options
  select item_id,o->>'option_key',o->>'content_hy',(o->>'display_order')::integer
  from public.item_versions v cross join lateral jsonb_array_elements(v.snapshot->'options') o;
${readFileSync('supabase/migrations/0081_global_mcq_option_presentation_integrity.sql','utf8')
  .split('-- Preserve already-active')[0]}
${readFileSync('supabase/migrations/0082_global_mcq_option_presentation_activation.sql','utf8')}
${readFileSync('supabase/migrations/0084_global_mcq_option_semantic_guard.sql','utf8')}
`;

const questions=[
  ['Քանի՞ ամբողջ է 4/4-ը։',1],
  ['Քանի՞ ամբողջ է 6/3-ը։',2],
  ['Ո՞ր կոտորակն է ավելի մեծ։','3/5','2/5'],
  ['Ո՞ր կոտորակն է ավելի փոքր։','1/6','1/4'],
  ['Գրի՛ր 2/7 և 3/7 կոտորակների գումարի համարիչը՝ պահելով 7 հայտարարը։',5],
  ['Գրի՛ր 1/11 և 5/11 կոտորակների գումարի համարիչը՝ պահելով 11 հայտարարը։',6],
  ['Որքա՞ն է 1/5 + 2/5 գումարը։','3/5','3/10'],
  ['Որքա՞ն է 3/8 + 1/8 գումարը։','4/8','4/16'],
];

const bank=`
create table public.items(
  id uuid primary key, skill_id uuid, item_type text, prompt_hy text, stimulus jsonb default '{}',
  config jsonb default '{}', status text default 'published', code text, review_status text default 'approved',
  version_no integer default 1, retired_at timestamptz,item_template_id uuid,variant_key text
);
create table public.assessment_pools(
  id uuid primary key, unit_code text, purpose text, is_protected boolean, status text
);
create table public.assessment_pool_items(
  pool_id uuid, item_id uuid, enabled boolean default true, primary key(pool_id,item_id)
);
alter table public.assessment_blueprints add column assessment_pool_id uuid;
insert into public.assessment_pools values (${q(607)},'sample','practice',false,'active');
update public.assessment_blueprints set assessment_pool_id=${q(607)} where id=${q(606)};
insert into public.items(id,skill_id,item_type,prompt_hy,code) values
  ${questions.map(([prompt,,other],i)=>
    `(${q(4011+i)},${q(i<4?781:783)},'${other?'single_choice':'numeric'}','${prompt}','TEST-${4011+i}')`).join(',\n  ')};
update public.items set item_template_id=id,variant_key=code;
insert into public.assessment_pool_items(pool_id,item_id) select ${q(607)},id from public.items;
update public.item_versions v set snapshot=(case when i.item_type='numeric' then v.snapshot-'misconceptions'
      else v.snapshot end)||jsonb_build_object(
  'item',to_jsonb(i),'options',a.options,'answerKey',jsonb_build_object(
    'answer',a.answer,'tolerance',null,'canonical_unit',null,'accepted_units','[]'::jsonb))
  from public.items i join (values
    ${questions.map(([,answer,other],i)=>{
      const choices=other?[answer,other].map((text,j)=>({option_key:j?'B':'A',content_hy:text,display_order:j+1})):[];
      return `(${q(4011+i)}::uuid,'${JSON.stringify(choices)}'::jsonb,'${JSON.stringify(other?'A':answer)}'::jsonb)`;
    }).join(',\n    ')}) a(item_id,options,answer) on i.id=a.item_id
  where v.item_id=i.id and v.version_no=i.version_no;
-- The original analytics cohort only needed generic A/B practice responses.
-- Preserve its score pattern but use the new numeric snapshots for those rows.
update public.attempts x set response=jsonb_build_object('value',
    case when x.correct then v.snapshot#>>'{answerKey,answer}' else '0' end)
  from public.item_versions v where x.item_id=v.item_id and v.snapshot#>>'{item,item_type}'='numeric';
`;

export async function seedInterventions(db){
  await db.exec(context+bank+exposure+presentation);
  for(const file of ['00-bank','01-plans','02-work']){
    await db.exec(readFileSync('supabase/releases/sprint-24-5/'+file+'.sql','utf8'));
  }
}

export async function interventionSchool(){
  const school=await analyticsSchool();
  try{
    await seedInterventions(school.db);
    return school;
  }catch(error){await school.close();throw error;}
}

export function intervene(db,actorNum,command,schoolNum=1,sessionNum=actorNum+100){
  return db.transaction(async tx=>{
    await tx.exec('set local role service_role');
    const {rows}=await tx.query('select public.service_intervention_245($1,$2,$3,$4::jsonb) as result',
      [id(actorNum),id(sessionNum),id(schoolNum),JSON.stringify(command)]);
    return rows[0].result;
  });
}
