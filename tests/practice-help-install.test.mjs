import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {buildPracticeHelpInstall} from '../scripts/build-practice-help-install.mjs';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const packet=JSON.parse(read('docs/content/english-7-unit-01-practice-help-20261223.json'));
const dir='supabase/releases/english-7-unit-01-help/';
const baseline=read('supabase/baseline/schema.sql');
const fn=name=>{const start=baseline.search(new RegExp(`CREATE OR REPLACE FUNCTION ${name.replace('.','\\.')}\\(`));assert.ok(start>=0,name);
  const open=baseline.indexOf('$function$',start);return baseline.slice(start,baseline.indexOf('$function$',open+10)+10)+';';};
const prompt=g=>`Question ${g.itemCode}`;
const hash=createHash('sha256').update(packet.guides.map(g=>[g.itemCode,`${g.itemCode}|1|${prompt(g)}`]).sort((a,b)=>a[0]<b[0]?-1:1).map(x=>x[1]).join('\n')).digest('hex');

// Isolated database: baseline guide constraints and functions, synthetic question text.
async function database(){
  const db=new PGlite();
  const constraints=baseline.split('\n').filter(l=>/^(ALTER TABLE "public"\."(item_template_remediation_guides|remediation_guide_versions)" (ADD CONSTRAINT|ALTER COLUMN "\w+" SET DEFAULT)|CREATE (UNIQUE )?INDEX item_template_remediation|CREATE TRIGGER (item_template_remediation|remediation_guide_versions))/.test(l)&&!/_auto_version/.test(l));
  const table=n=>baseline.match(new RegExp(`CREATE TABLE "public"\\."${n}" \\([\\s\\S]*?\\n\\);`))[0];
  await db.exec(`create schema if not exists private;
   create table item_templates(id uuid primary key default gen_random_uuid(),code text unique);
   create table items(id uuid primary key default gen_random_uuid(),code text,version_no int default 1,prompt_hy text,item_template_id uuid);
   create table assessment_pools(id int primary key,code text);create table assessment_pool_items(pool_id int,item_id uuid,enabled boolean default true);
   insert into assessment_pools values(1,'${packet.pool}');
   ${table('item_template_remediation_guides')}${table('remediation_guide_versions')}
   ${['public.snapshot_template_remediation_guide','public.version_template_remediation_guide','public.reject_remediation_guide_version_mutation','private.render_governed_hint'].map(fn).join('\n')}
   ${constraints.join('\n')}
   create trigger auto_version before update on item_template_remediation_guides for each row execute function version_template_remediation_guide();`);
  for(const g of packet.guides)await db.query(`with t as(insert into item_templates(code)values($1)returning id),i as(insert into items(code,prompt_hy,item_template_id)select $2,$3,id from t returning id)insert into assessment_pool_items(pool_id,item_id)select 1,id from i`,[g.templateCode,g.itemCode,prompt(g)]);
  return db;
}
const sql=buildPracticeHelpInstall({...packet,questionSetSha256:hash});
const count=async(db,q)=>(await db.query(`select count(*)::int n from ${q}`)).rows[0].n;

test('committed scripts match the approved packet and unapproved packets are refused',()=>{
  const built=buildPracticeHelpInstall(packet);
  assert.equal(read(dir+'forward.sql'),built.install);assert.equal(read(dir+'restore.sql'),built.restore);
  assert.throws(()=>buildPracticeHelpInstall({...packet,status:'draft_pending_owner_approval'}),/not_approved/);
});

test('install publishes exact text with history, refuses a repeat, and undo withdraws it',async()=>{
  const db=await database();await db.exec(sql.install);
  const rows=(await db.query(`select t.code,g.*,private.render_governed_hint(g.hint_2_hy,'[]'::jsonb,'{}'::jsonb) shown from item_template_remediation_guides g join item_templates t on t.id=g.item_template_id`)).rows;
  assert.equal(rows.length,58);
  for(const g of packet.guides){const r=rows.find(x=>x.code===g.templateCode);assert.equal(r.status,'published');
    assert.deepEqual([r.title_hy,r.strategy_hy,r.hint_1_hy,r.hint_2_hy,r.worked_example_hy,r.shown],[g.titleHy,g.strategyHy,g.hint1Hy,g.hint2Hy,g.workedExampleHy,g.hint2Hy]);}
  assert.equal(await count(db,`remediation_guide_versions where change_rationale like 'Approved by the owner%'`),116);
  await assert.rejects(db.exec(sql.install),/practice_help_already_present/);await db.exec('rollback');
  assert.equal(await count(db,'item_template_remediation_guides'),58);
  await db.exec(sql.restore);
  assert.equal(await count(db,`item_template_remediation_guides where status='published'`),0);
  assert.equal(await count(db,'remediation_guide_versions'),174);
  await db.close();
});

test('install stops without writing when a question changed or left the pool',async()=>{
  for(const change of [`update items set prompt_hy='changed' where code='ENG7-U01-P01'`,`update assessment_pool_items set enabled=false where item_id=(select id from items where code='ENG7-U01-P01')`]){
    const db=await database();await db.exec(change);
    await assert.rejects(db.exec(sql.install),/practice_help_questions_changed/);await db.exec('rollback');
    assert.equal(await count(db,'item_template_remediation_guides'),0);await db.close();
  }
});

test('install refuses text that differs from the approved packet by one character',async()=>{
  const db=await database();
  await assert.rejects(db.exec(sql.install.replace('polite-ն','polite-ը')),/practice_help_text_differs_from_approval/);await db.exec('rollback');
  assert.equal(await count(db,'item_template_remediation_guides'),0);await db.close();
});
