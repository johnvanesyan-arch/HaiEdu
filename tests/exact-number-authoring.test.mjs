import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {postgresClient} from './fixtures/learning-acceptance.mjs';

const definition={schemaVersion:'haiedu-exact-number-v1',locale:'hy',label:'Պատասխան',maxLength:160};
const key={schemaVersion:definition.schemaVersion,value:'1/2'};
const migration=()=>{
 const files=readdirSync('supabase/updates/sql').filter(name=>name.endsWith('_exact_number.sql'));
 assert.equal(files.length,1,'one explicit exact-number capability migration');
 return readFileSync(`supabase/updates/sql/${files[0]}`,'utf8');
};
async function installFunction(db,sql,name){
 const match=sql.match(new RegExp(`create (?:or replace )?function ${name.replaceAll('.','\\.')}\\([\\s\\S]*?\\$\\$;`));
 assert.ok(match,`${name} is declared in the migration`);
 await db.exec(match[0]);
}
async function database(){
 const db=process.env.PHASE3_POSTGRES_17_CI==='1'?await postgresClient():new PGlite();
 try{
  if(db.waitReady)await db.waitReady;
  for(const path of ['tests/fixtures/sprint-15a-remediation-authoring.sql','tests/fixtures/phase3-questions.sql'])await db.exec(readFileSync(path,'utf8'));
  const sql=migration();
  for(const name of ['private.normalize_exact_number','private.validate_exact_number_definition','private.validate_exact_number_response','private.validate_exact_number_key','private.grade_exact_number','public.service_save_item_content_revision'])await installFunction(db,sql,name);
  return db;
 }catch(error){await db.close();throw error;}
}
async function contentState(db,item){
 return (await db.query(`select jsonb_build_object(
  'item',(select to_jsonb(i) from items i where id=$1),
  'key',(select to_jsonb(k) from item_answer_keys k where item_id=$1),
  'options',(select coalesce(jsonb_agg(to_jsonb(o) order by o.display_order,o.option_key),'[]') from item_options o where item_id=$1),
  'mappings',(select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]') from item_misconception_mappings m where item_id=$1),
  'versions',(select coalesce(jsonb_agg(to_jsonb(v) order by v.version_no),'[]') from item_versions v where item_id=$1),
  'qa',(select coalesce(jsonb_agg(to_jsonb(q) order by q.version_no,q.id),'[]') from item_qa_runs q where item_id=$1)
 ) state`,[item])).rows[0].state;
}
async function installPublishedSnapshotGuards(db){
 const snapshotSql=readFileSync('supabase/migrations/20261103061948_item_snapshot_integrity.sql','utf8');
 for(const name of ['private.current_item_version_snapshot','private.assert_item_version_snapshot','private.capture_published_item_snapshot','private.preserve_item_version_snapshot'])await installFunction(db,snapshotSql,name);
 await installFunction(db,migration(),'private.item_snapshot_assessment_content');
 await db.exec(`
  create trigger item_version_snapshot_immutable before insert or update or delete on public.item_versions
   for each row execute function private.preserve_item_version_snapshot();
  create constraint trigger published_item_snapshot after insert or update on public.items
   deferrable initially deferred for each row execute function private.capture_published_item_snapshot();
  create constraint trigger published_answer_snapshot after insert or update or delete on public.item_answer_keys
   deferrable initially deferred for each row execute function private.capture_published_item_snapshot();
 `);
}

test('exact-number revisions retain private history and reject published same-version definition/key changes',async()=>{
 const db=await database();
 try{
  const item=(await db.query('select id from items order by id limit 1')).rows[0].id;
  const actor=(await db.query("select id from profiles where role='content_admin' limit 1")).rows[0].id;
  const previousDefinition={...definition,label:'Նախորդ պատասխան',maxLength:80};
  await db.query("update items set item_type='exact_number',variant_seed=null,config=config||jsonb_build_object('responseDefinition',$2::jsonb,'pilot_ready',true),last_reviewed_at=now(),last_reviewed_by=$3 where id=$1",[item,JSON.stringify(previousDefinition),actor]);
  await db.query('delete from item_options where item_id=$1',[item]);
  await db.query('update item_answer_keys set answer=$2 where item_id=$1',[item,JSON.stringify(key)]);
  const original=await contentState(db,item);
  const revisedKey={...key,value:'2/4'};
  const payload={promptHy:'Գրեք թվի ճշգրիտ արժեքը։',difficulty:2,itemFamily:'application',sourceReference:'Synthetic exact-number capability fixture',stimulus:{},options:[],responseDefinition:definition,answerKey:{answer:revisedKey},changeSummary:'Synthetic exact-number revision'};
  const result=(await db.query('select service_save_item_content_revision($1,$2,$3) result',[item,actor,JSON.stringify(payload)])).rows[0].result;
  assert.equal(result.versionNo,original.item.version_no+1);
  assert.equal(result.requiresQa,true);assert.equal(result.requiresReview,true);
  const changed=await contentState(db,item);
  assert.equal(changed.item.status,'review');assert.equal(changed.item.review_status,'needs_review');
  assert.equal(changed.item.last_reviewed_at,null);assert.equal(changed.item.last_reviewed_by,null);
  assert.equal(changed.item.config.pilot_ready,false);
  assert.equal(changed.item.config.humanReviewStatus,'pending');assert.equal(changed.item.config.technicalQaStatus,'pending');
  assert.deepEqual(changed.item.config.responseDefinition,definition);assert.deepEqual(changed.key.answer,revisedKey);
  const mappingContents=rows=>rows.map(({id,...mapping})=>mapping);
  assert.deepEqual(mappingContents(changed.mappings),mappingContents(original.mappings));assert.deepEqual(changed.qa,original.qa);
  assert.equal(changed.versions.length,2);
  assert.deepEqual(changed.versions[0].snapshot.item.config.responseDefinition,previousDefinition);
  assert.deepEqual(changed.versions[0].snapshot.answerKey.answer,key);
  assert.deepEqual(changed.versions[1].snapshot.item.config.responseDefinition,definition);
  assert.deepEqual(changed.versions[1].snapshot.answerKey.answer,revisedKey);
  assert.equal(changed.qa.some(row=>row.version_no===changed.item.version_no),false);

  for(const mutate of [
   p=>p.answerKey.answer.value='1/0',
   p=>p.answerKey.answer.value='1e3',
   p=>p.answerKey.answer.value='',
   p=>p.answerKey.answer.value=0.5,
   p=>p.answerKey.answer.schemaVersion='future',
   p=>p.answerKey.answer.extra='unregistered',
   p=>p.responseDefinition.maxLength=161,
   p=>p.options=[{key:'A',contentHy:'Տարբերակ'}],
  ]){
   const invalid=structuredClone(payload);mutate(invalid);
   await assert.rejects(db.query('select service_save_item_content_revision($1,$2,$3)',[item,actor,JSON.stringify(invalid)]),/exact_number_contract_invalid/);
   assert.deepEqual(await contentState(db,item),changed,'invalid content cannot create a revision or alter current content');
  }
  const student=(await db.query("select id from profiles where role='student' limit 1")).rows[0].id;
  await assert.rejects(db.query('select service_save_item_content_revision($1,$2,$3)',[item,student,JSON.stringify(payload)]),/content_admin_required/);
  assert.deepEqual(await contentState(db,item),changed,'a non-admin cannot modify content or private key history');

  await installPublishedSnapshotGuards(db);
  await db.query("update items set status='published',review_status='approved' where id=$1",[item]);
  const published=await contentState(db,item);
  assert.equal(published.item.version_no,changed.item.version_no);
  assert.deepEqual(published.versions,changed.versions,'publication reuses the captured revision without rewriting its history');
  await assert.rejects(db.query("update items set config=jsonb_set(config,'{responseDefinition,maxLength}','80') where id=$1",[item]),/published_item_snapshot_content_mismatch/);
  assert.deepEqual(await contentState(db,item),published,'the deferred item trigger rolls back a published definition change');
  await assert.rejects(db.query("update item_answer_keys set answer=jsonb_set(answer,'{value}','\"3/4\"') where item_id=$1",[item]),/published_item_snapshot_content_mismatch/);
  assert.deepEqual(await contentState(db,item),published,'the deferred key trigger rolls back a published answer change');
  await assert.rejects(db.query("update item_versions set snapshot=jsonb_set(snapshot,'{answerKey,answer,value}','\"3/4\"') where item_id=$1 and version_no=$2",[item,published.item.version_no]),/item_version_snapshot_is_immutable/);
  await assert.rejects(db.query('delete from item_versions where item_id=$1 and version_no=$2',[item,published.item.version_no]),/item_version_snapshot_is_immutable/);
  assert.deepEqual(await contentState(db,item),published,'published guards preserve both the previous and current snapshots');
 }finally{await db.close();}
});

test('exact-number snapshot comparison includes its definition and preserves existing type projections',async()=>{
 const db=await database();
 try{
  const previousSql=readFileSync('supabase/migrations/20261103061948_item_snapshot_integrity.sql','utf8');
  await installFunction(db,previousSql,'private.item_snapshot_assessment_content');
  const base={item:{id:'10000000-0000-4000-8000-000000000001',code:'SYNTHETIC',version_no:1,skill_id:'10000000-0000-4000-8000-000000000007',item_type:'single_choice',prompt_hy:'Փորձնական հարց',prompt_en:null,stimulus:{},difficulty:2,config:{responseDefinition:definition}},options:[],answerKey:{answer:'A',tolerance:null,canonical_unit:null,accepted_units:[]}};
  const project=async snapshot=>(await db.query('select private.item_snapshot_assessment_content($1) result',[JSON.stringify(snapshot)])).rows[0].result;
  const historical=await project(base);
  await installFunction(db,migration(),'private.item_snapshot_assessment_content');
  assert.deepEqual(await project(base),historical,'existing assessment content hashes retain their projection');
  const operational=structuredClone(base);operational.item.config.responseDefinition.label='Այլ պիտակ';
  assert.deepEqual(await project(operational),historical,'unrelated existing configuration retains its historical treatment');
  const exact=structuredClone(base);exact.item.item_type='exact_number';exact.answerKey.answer=key;
  const original=await project(exact);
  for(const mutate of [
   snapshot=>snapshot.item.config.responseDefinition.label='Այլ պիտակ',
   snapshot=>snapshot.item.config.responseDefinition.maxLength=80,
   snapshot=>snapshot.answerKey.answer.value='3/4',
  ]){
   const changed=structuredClone(exact);mutate(changed);
   assert.notDeepEqual(await project(changed),original,'a definition/key change is assessment content requiring a new version');
  }
 }finally{await db.close();}
});
