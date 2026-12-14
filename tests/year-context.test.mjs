import {test, before, after, beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

let db;
const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
before(async()=>{
  db=await database();
  await db.exec(candidate('02-progression')+candidate('02-setup')+classroomSQL+
    candidate('04-enrollment')+candidate('05-year-context'));
});
after(async()=>{await db?.close()});
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));
async function call(name,...args){
 const params=args.map(n=>typeof n==='number'?id(n):n);
 const sql='select public.service_'+name+'_185('+args.map((_,i)=>'$'+(i+1)).join(',')+') v';
 return (await db.query(sql,params)).rows[0].v;
}
const read=(person,school=1,history=null)=>call('year_context',person,person+100,school,history);
const create=()=>call('create_subject_classroom',13,113,1,31,81,'A');
async function roll(){
 const p=await call('preview_progression',11,111,1,32,JSON.stringify([
  {placementId:id(71),subjectIds:[id(51)]},{placementId:id(72),outcome:'pending'}]));
 await call('confirm_progression',11,111,1,p.planId,p.revision,false);
 await call('stage_progression',11,111,1,p.planId,id(991),'100');
 await call('activate_progression',11,111,1,p.planId,p.revision);
 await db.exec('set constraints all immediate; set constraints all deferred;');
}
async function denied(fn){
 await db.exec('savepoint reject');
 try{await assert.rejects(fn,/year_unavailable|year_actor_unavailable|permission denied/)}
 finally{await db.exec('rollback to reject; release reject')}
}

test('a student sees only their own approved subjects and current delivery state',async()=>{
 const room=await create();
 await call('approve_placement_subject',11,111,1,71,51);
 await db.query('select public.service_reconcile_placement_subjects_185($1,$2,$3,$4,20)',[1,31,61,51].map(id));
 const a=await read(16), b=await read(17);
 assert.equal(a.summary.grade,7);
 assert.equal(a.summary.subjects[0].state,'enrolled');
 assert.equal(b.summary.subjects.length,0);
 assert.equal((await read(13)).summary.classes[0].classId,room.classId);
 assert.deepEqual((await read(14)).summary.classes,[]);
 await db.exec("update subject_programs set status='archived'");
 const unpublished=await read(16);
 assert.equal(unpublished.summary.placement,'programme_unpublished');
 assert.equal(unpublished.summary.subjects[0].state,'programme_unpublished');
 assert.deepEqual((await read(13)).summary.classes,[]);
});

test('placement, pending decisions, teacher history and counts stay separated by year',async()=>{
 const {classId}=await create();
 await roll();
 const a=await read(16),b=await read(17);
 assert.equal(a.yearId,id(32));
 assert.equal(a.summary.grade,8);
 assert.equal(a.summary.designation,'A');
 assert.deepEqual(b.summary,{placement:'pending',subjects:[]});
 assert.equal((await read(16,1,31)).summary.grade,7);
 assert.equal((await read(16,1,31)).readOnly,true);
 assert.equal((await read(13,1,31)).summary.classes[0].classId,classId);
 assert.deepEqual((await read(13)).summary.classes,[]);
 await denied(()=>read(14,1,31));
 assert.deepEqual((await read(11)).summary,{placementCount:2,classCount:0,pendingDecisions:1});
 assert.deepEqual((await read(11,1,31)).summary,{placementCount:3,classCount:1,pendingDecisions:0});
 assert.equal((await read(19,2)).yearId,id(33));
 assert.equal((await read(12,2)).revision,1);
});

test('inactive, foreign, draft-year and non-service reads are denied',async()=>{
 for(const check of [()=>read(16,2),()=>read(18),()=>read(11,2),()=>read(12,1),()=>read(16,1,32),
    ()=>read(13,1,33),()=>call('year_context',16,117,1,null)])await denied(check);
 await db.exec('set local role authenticated');
 await denied(()=>read(16));
});
