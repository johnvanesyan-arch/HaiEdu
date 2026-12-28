import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const baseline=read('supabase/baseline/schema.sql');
const [forward,restore]=['forward','restore'].map(n=>read(`supabase/releases/physics-7-hint-marks/${n}.sql`));
const OLD='Նախ հստակեցրու՝ նույն նյո՞ւթն ես համեմատում, թե՞ տարբեր նյութեր։ \nԵթե նյութը նույնն է, ապա ջերմաստիճանը բարձրացնելիս նրա մասնիկների անկանոն, քաոսային շարժման արագությունը մեծանում է։ Բայց դա չի նշանակում, թե բոլոր մասնիկներն ամեն պահի սկսում են շարժվել նույն արագությամբ, կամ նրանց շարժումը դառնում է ուղղորդված։ Հենց այս օրինաչափությունն էլ օգնում է հասկանալ, թե ինչու է ջերմաստիճանի բարձրացմանը զուգընթաց դիֆուզիան ավելի արագ ընթանում։ Ընդ որում, մի՛ մոռացիր, որ **0 °C** ջերմաստիճանում մասնիկների շարժումը կանգ չի առնում։ \nԻսկ երբ համեմատում ես տարբեր նյութեր, հիմնվիր տրված ջերմաստիճանների վրա և միանգամից մի՛ ենթադրիր, թե ավելի արագ մոլեկուլներ ունեցող նյութն անպայման ավելի տաք է։';
const NEW=OLD.replaceAll('**','');
const TEMPLATE='11111111-1111-4111-8111-111111111111',GUIDE='22222222-2222-4222-8222-222222222222';

// Isolated database: the baseline's guide tables, rules, version triggers and history protection.
async function database({text=OLD,editor=text,status='published'}={}){
  const db=new PGlite();
  const fn=n=>{const start=baseline.indexOf(`CREATE OR REPLACE FUNCTION public.${n}(`);assert.ok(start>=0,n);
    const open=baseline.indexOf('$function$',start);return baseline.slice(start,baseline.indexOf('$function$',open+10)+10)+';';};
  const names='item_template_remediation_guides|remediation_guide_versions|remediation_guide_authoring_versions';
  const table=n=>baseline.match(new RegExp(`CREATE TABLE "public"\\."${n}" \\([\\s\\S]*?\\n\\);`))[0];
  const rules=baseline.split('\n').filter(l=>new RegExp(`^ALTER TABLE "public"\\."(${names})" (ADD CONSTRAINT|ALTER COLUMN "\\w+" SET DEFAULT)`).test(l)&&!/REFERENCES (public\.)?(profiles|auth)/.test(l));
  const triggers=baseline.split('\n').filter(l=>new RegExp(`^CREATE TRIGGER \\w+ .* ON public\\.(${names}) `).test(l));
  assert.equal(triggers.length,4);
  await db.exec(`create table item_templates(id uuid primary key,code text unique);
   ${names.split('|').map(table).join('\n')}
   ${['snapshot_template_remediation_guide','version_template_remediation_guide','reject_remediation_guide_version_mutation','reject_remediation_guide_authoring_mutation'].map(fn).join('\n')}
   ${rules.filter(l=>!/FOREIGN KEY/.test(l)).concat(rules.filter(l=>/FOREIGN KEY/.test(l))).join('\n')}\n${triggers.join('\n')}
   insert into item_templates values('${TEMPLATE}','PHY7-U02-S08-T01-RELATE-TEMPERATURE-MOTION');`);
  await db.query(`insert into item_template_remediation_guides(id,item_template_id,title_hy,strategy_hy,hint_1_hy,hint_2_hy,worked_example_hy,status)values($1,$2,'t',$3,'a','b','c','published')`,[GUIDE,TEMPLATE,text]);
  await db.query(`insert into remediation_guide_authoring_versions(id,guide_scope,guide_source_id,authoring_version,lifecycle_status,content_snapshot,reference_metadata,change_rationale,actor_role,actor_aal,published_runtime_version,created_at)
    values(gen_random_uuid(),'template',$1,4,$2,jsonb_build_object('titleHy','t','strategyHy',$3::text),'{"page":"32"}','first','system','system',1,now())`,[GUIDE,status,editor]);
  return db;
}
const one=async(db,q)=>(await db.query(q)).rows[0];
const guide=db=>one(db,'select * from item_template_remediation_guides');
const edits=async db=>(await db.query('select * from remediation_guide_authoring_versions order by authoring_version')).rows;
const history=async db=>(await db.query(`select guide_version v,content_snapshot->>'strategyHy' text from remediation_guide_versions order by 1`)).rows;

test('only the marks are removed, for pupils and in the editor, and the earlier text stays in the history',async()=>{
  const db=await database(),before=await guide(db);await db.exec(forward);
  const after=await guide(db);assert.equal(after.strategy_hy,NEW);assert.equal(OLD.length-NEW.length,4);
  for(const key of Object.keys(before))if(!['strategy_hy','guide_version','updated_at'].includes(key))assert.deepEqual(after[key],before[key],key);
  assert.deepEqual(await history(db),[{v:1,text:OLD},{v:2,text:NEW}]);
  const [first,last,...rest]=await edits(db);assert.equal(rest.length,0);
  assert.deepEqual(last.content_snapshot,{...first.content_snapshot,strategyHy:NEW});assert.deepEqual(last.reference_metadata,first.reference_metadata);
  assert.deepEqual([last.authoring_version,last.lifecycle_status,last.parent_version_id,last.published_runtime_version,last.actor_id,last.actor_role,last.actor_aal],[5,'published',first.id,2,null,'system','system']);
  assert.equal(last.change_rationale,'Removed stray ** marks around 0 °C by owner decision; wording unchanged.');
  await assert.rejects(db.exec(forward),/hint_marks_text_changed/);await db.exec('rollback');
  await db.exec(restore);assert.equal((await guide(db)).strategy_hy,OLD);
  await db.exec(forward);assert.equal((await guide(db)).strategy_hy,NEW);
  assert.deepEqual((await history(db)).map(x=>x.text),[OLD,NEW,OLD,NEW]);assert.equal((await edits(db)).length,4);await db.close();
});

test('nothing is written when the text or the editor has changed since approval',async()=>{
  for(const [state,error] of [[{text:OLD+' '},/hint_marks_text_changed/],[{status:'draft'},/hint_marks_editor_changed/],[{editor:'Այլ տեքստ'},/hint_marks_editor_changed/]]){
    const db=await database(state);await assert.rejects(db.exec(forward),error);await db.exec('rollback');
    assert.equal((await guide(db)).strategy_hy,state.text??OLD);assert.equal((await edits(db)).length,1);assert.equal((await history(db)).length,1);await db.close();
  }
});
