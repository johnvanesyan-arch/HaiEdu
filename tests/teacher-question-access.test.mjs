import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const dir='supabase/releases/teacher-question-access-1/';
const [forward,restore]=['forward','restore'].map(n=>readFileSync(dir+n+'.sql','utf8').replace('/ 10000 <> 17','/ 10000 < 16').replace(/SET LOCAL transaction_timeout.*\n/,''));
const tables=['items','item_answer_keys','assessment_forms','assessment_form_items'];
const policies={items:'items_staff_read',item_answer_keys:'answer_keys_staff_only',assessment_forms:'assessment_forms_staff_read',assessment_form_items:'assessment_form_items_staff_read'};
const roles=['student','teacher','admin','content_admin','school_admin'];
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

async function bank(){
 const db=new PGlite();
 await db.exec(`create schema auth;create schema private;
 create role anon;create role authenticated;create role service_role bypassrls;
 create type public.user_role as enum ('student','teacher','admin','content_admin','school_admin');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.profiles(id uuid primary key,role public.user_role);
 create function private.current_user_role() returns public.user_role language sql stable security definer set search_path='' as $$ select role from public.profiles where id=auth.uid() $$;
 grant usage on schema auth,private,public to anon,authenticated,service_role;`);
 for(const [n,role] of roles.entries())await db.query('insert into profiles values($1,$2)',[uid(n+1),role]);
 for(const table of tables)await db.exec(`create table public.${table}(id int);insert into public.${table} values(1);
 alter table public.${table} enable row level security;grant select on public.${table} to anon,authenticated,service_role;
 create policy ${policies[table]} on public.${table} for select to authenticated using (private.current_user_role() = any (array['teacher'::public.user_role,'admin'::public.user_role,'content_admin'::public.user_role]));`);
 return db;
}
async function readers(db,table){
 const out=[];
 for(const [role,claim,name] of [['anon','','anonymous'],['authenticated','','no profile'],...roles.map((r,n)=>['authenticated',uid(n+1),r]),['service_role','','server']]){
  await db.exec('begin');
  try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[claim]);await db.exec('set local role '+role);
   if((await db.query(`select count(*)::int n from public.${table}`)).rows[0].n)out.push(name);
  }finally{await db.exec('rollback');}
 }
 return out;
}
const fails=async(db,sql,message)=>{await assert.rejects(db.exec(sql),message);await db.exec('rollback');};

test('teachers no longer read the question bank directly; administrators and the server still do',async t=>{
 const db=await bank();t.after(()=>db.close());
 for(const table of tables)assert.deepEqual(await readers(db,table),['teacher','admin','content_admin','server'],'reproduces the earlier access: '+table);
 await fails(db,restore,/teacher_question_access_not_installed/);
 await db.exec(forward);
 for(const table of tables)assert.deepEqual(await readers(db,table),['admin','content_admin','server'],table);
 await fails(db,forward,/teacher_question_access_rules_changed/);
 await db.exec(restore);
 for(const table of tables)assert.deepEqual(await readers(db,table),['teacher','admin','content_admin','server'],'restored: '+table);
});

test('one unexpected rule stops the whole change',async t=>{
 const db=await bank();t.after(()=>db.close());
 await db.exec('alter policy assessment_form_items_staff_read on public.assessment_form_items using (true)');
 await fails(db,forward,/teacher_question_access_rules_changed/);
 assert.deepEqual(await readers(db,'items'),['teacher','admin','content_admin','server']);
});

test('no page reads question tables with the signed-in account',()=>{
 const files=readdirSync('web',{recursive:true}).map(String).filter(f=>/\.(m?js|html)$/.test(f));
 assert.ok(files.length>20);
 for(const f of files){
  const text=readFileSync('web/'+f,'utf8');
  assert.doesNotMatch(text,/(?:\.from\(\s*|rest\/v1\/)["'`]?(?:items|item_\w+|assessment_\w+)\b/,f);
 }
});
