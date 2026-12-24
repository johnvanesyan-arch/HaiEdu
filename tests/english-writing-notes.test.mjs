import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,id,scopes} from './fixtures/unit-materials-api.mjs';
import {definition as writing} from './fixtures/written-work-db.mjs';
const dir='supabase/releases/english-7-writing-notes/',source=readFileSync(dir+'forward.sql','utf8'),restore=readFileSync(dir+'restore.sql','utf8');
const targets=[...source.matchAll(/\('([0-9a-f-]{36})'::uuid,'(ENG7-U0\d-W01)','([0-9a-f]{64})',\s*\$note\$(.*?)\$note\$\)/g)].map(([,uuid,key,fingerprint,note])=>({uuid,key,fingerprint,note}));
const saved=m=>({id:m.id,fingerprint:m.fingerprint});
// Synthetic scope and prompts; the real identifiers, keys and notes. Fingerprints cover the row, so each pin is replaced by the synthetic row's own.
async function prepared(t){
 const f=await fixture();t.after(()=>f.db.close());const s=scopes[0];let sql=source;
 for(const [i,x] of targets.entries()){
  const d={...writing,title:'Synthetic '+x.key,outcomes:s.skills.map(k=>'SYN-'+k),assistance:{policy:'Old staff note',spellcheck:false}};
  await f.db.query("insert into unit_material_versions(id,subject_program_id,curriculum_release_id,unit_id,material_key,kind,version_no,sequence_order,definition,review_package,fingerprint) values($1,$2,$3,$4,$5,'writing',1,$6,$7,$8,'')",
   [x.uuid,id(s.programme),id(s.release),id(s.unit),x.key,i+10,JSON.stringify(d),JSON.stringify({sourceReference:'source',comparisonReference:'comparison',placement:'after practice'})]);
  let m=(await f.call('get',{id:x.uuid})).material;m=(await f.call('qa',saved(m))).material;m=(await f.call('approve',saved(m))).material;
  sql=sql.replace(x.fingerprint,m.fingerprint);
 }
 const rows=async()=>(await f.db.query("select * from unit_material_versions where material_key like 'ENG7-%' order by material_key,version_no")).rows;
 const tasks=async()=>(await f.db.query("select id,task_key,version_no,status,definition from written_task_versions where task_key like 'ENG7-%' order by task_key,version_no")).rows;
 const run=async text=>{try{await f.db.exec(text);}catch(e){await f.db.exec('rollback');throw e;}};
 return{f,sql,rows,tasks,run};
}
test('the four notes are the wording John approved and carry no staff instruction',()=>{
 assert.deepEqual(targets.map(x=>x.key),['ENG7-U01-W01','ENG7-U02-W01','ENG7-U03-W01','ENG7-U04-W01']);
 const record=readFileSync('docs/writing-task-notes-draft-20261224.md','utf8');
 for(const x of targets){assert.doesNotMatch(x.note,/record|platform|history|guarantee|submission|declaration/i);if(x.key!=='ENG7-U03-W01')assert.ok(record.includes('**Proposed:** '+x.note),x.key);}
 assert.equal(targets[1].note,targets[2].note);
});
test('installing adds drafts only; approval then replaces the note and nothing else',async t=>{
 const {f,sql,rows,tasks,run}=await prepared(t),before=await tasks(),old=await rows();
 await run(sql);
 assert.deepEqual(await tasks(),before,'students see no change until approval');
 const all=await rows();assert.deepEqual(all.filter(r=>r.version_no===1),old);
 for(const x of targets){
  const v1=old.find(r=>r.material_key===x.key),draft=all.find(r=>r.material_key===x.key&&r.version_no===2);
  assert.equal(draft.status,'draft');assert.deepEqual(draft.definition,{...v1.definition,assistance:{...v1.definition.assistance,policy:x.note}});
  const {revision,...rest}=draft.review_package;assert.deepEqual(rest,v1.review_package);assert.equal(revision.fromVersion,x.uuid);
  await assert.rejects(f.call('approve',saved(draft)),/material_qa_required/);
  const qa=(await f.call('qa',saved(draft))).material;assert.deepEqual(qa.qa.issues,[]);
  await assert.rejects(f.call('approve',saved(qa),{aal:'aal1'}),/material_mfa_required/);
  await f.call('approve',saved(qa));
 }
 const after=await tasks();assert.equal(after.length,8);
 for(const x of targets){const [a,b]=after.filter(r=>r.task_key===x.key);assert.equal(a.status,'retired');assert.deepEqual(a.definition,before.find(r=>r.task_key===x.key).definition);assert.equal(b.status,'approved');assert.equal(b.definition.assistance.policy,x.note);}
 await assert.rejects(run(restore),/writing_notes_not_draft/);assert.deepEqual(await tasks(),after);
});
test('a second run or a changed task stops the whole install',async t=>{
 const {f,sql,rows,run}=await prepared(t);
 const last=targets.at(-1),v1=(await rows()).find(r=>r.material_key===last.key);
 await assert.rejects(run(sql.replace(v1.fingerprint,'0'.repeat(64))),/writing_notes_changed: ENG7-U04-W01/);
 assert.equal((await rows()).length,4,'the first three are rolled back');
 await run(sql);const installed=await rows();
 await assert.rejects(run(sql),/writing_notes_changed/);assert.deepEqual(await rows(),installed);
 await run(restore);assert.deepEqual((await rows()).filter(r=>r.version_no===2).map(r=>r.status),Array(4).fill('retired'));
 assert.equal((await f.db.query("select count(*)::int n from written_task_versions where task_key like 'ENG7-%' and status='approved'")).rows[0].n,4);
});
