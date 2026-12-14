import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const sql=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const inventory=sql('00-legacy-inventory');
let db;
async function snapshot(school=1,year=31){
  const {rows}=await db.query(inventory,[school&&id(school),year&&id(year)]);
  return Object.fromEntries(rows.map(({kind,...row})=>[kind,row]));
}
before(async()=>{
  db=await database();
  await db.exec(`
    alter table learning_sessions add column institutional_class_enrollment_id uuid,
      add column teacher_assignment_id uuid, add column subject_program_id uuid,
      add column academic_context_status text default 'unbound_legacy';
    insert into learning_sessions(student_id,status,mode) values ('${id(16)}','completed','practice');
    update private.school_year_context set enabled=false;
    insert into classes(id,school_id,academic_year_id,teacher_id,grade_id,subject_id,name)
      values ('${id(404)}',null,null,'${id(13)}','${id(41)}','${id(51)}','Same name');
    ${[401,402,403].map(n=>`insert into classes(id,school_id,academic_year_id,teacher_id,grade_id,subject_id,name)
      values ('${id(n)}','${id(1)}','${id(31)}','${id(13)}','${id(41)}','${id(51)}','Same name');`).join('')}
    ${[[401,23],[401,24],[402,23]].map(([c,m])=>`insert into teacher_assignments(school_id,academic_year_id,class_id,
      teacher_membership_id,subject_program_id,valid_from,status,created_by)
      values ('${id(1)}','${id(31)}','${id(c)}','${id(m)}','${id(81)}',now()-interval '1 day','active','${id(11)}');`).join('')}
  `);
});
after(async()=>{await db?.close()});
beforeEach(()=>db.exec('begin'));
afterEach(()=>db.exec('rollback'));

test('inventory is read-only, tenant scoped and never infers a mapping from a name',async()=>{
  await db.exec('set transaction read only');
  const a=await snapshot();
  assert.equal(a.accounts.total,6);
  assert.equal(a.classrooms.total,3);
  assert.equal(a.missing_assignment.total,1);
  assert.equal(a.competing_assignments.total,1);
  assert.equal(a.requires_review.total,1);
  assert.equal(a.learning_sessions.total,0);
  assert.equal((await snapshot(2,33)).classrooms.total,0);
  for(const pair of [[2,31],[1,33],[1,null],[null,31]])assert.deepEqual(await snapshot(...pair),{});
  const legacy=await snapshot(null,null);
  assert.equal(legacy.unbound.total,1);
  assert.equal(legacy.accounts.total,0);
  assert.equal(legacy.learning_sessions.total,1);
  assert.doesNotMatch(JSON.stringify(a),/Same name|Synthetic|00000000-/);
  for(const row of Object.values(a))assert.match(row.revision,/^[0-9a-f]{64}$/);
});

test('same counts cannot hide assignment, identity, scope and evidence drift',async()=>{
  const a=await snapshot(),b=await snapshot(2,33),unbound=await snapshot(null,null);
  await db.exec(`update classes set teacher_id='${id(14)}' where id='${id(402)}';
    update profiles set account_status='suspended' where id='${id(17)}';
    update learning_sessions set student_id='${id(17)}';`);
  const changed=await snapshot();
  assert.equal(changed.identity_conflict.total,1);
  for(const k of ['classrooms','accounts']){
    assert.equal(changed[k].total,a[k].total);
    assert.notEqual(changed[k].revision,a[k].revision);
  }
  assert.notEqual((await snapshot(null,null)).learning_sessions.revision,unbound.learning_sessions.revision);
  assert.deepEqual(await snapshot(2,33),b);
});

test('adding the remaining disabled candidates preserves legacy identity and session snapshots',async()=>{
  const before=[await snapshot(),await snapshot(2,33),await snapshot(null,null)];
  const install=sql('02-progression')+sql('02-setup')+classroomSQL+sql('04-enrollment')+sql('05-year-context');
  await db.exec(install.replace(/^(?:begin|commit);\s*$/gim,''));
  assert.deepEqual([await snapshot(),await snapshot(2,33),await snapshot(null,null)],before);
  assert.equal((await db.query('select count(*)::int n from private.subject_classrooms')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from private.school_year_context where enabled')).rows[0].n,0);
});
