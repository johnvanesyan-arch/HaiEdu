// Standalone integration test: node tests/student-loading-postgrest.mjs
// Only disposable loopback containers and synthetic rows. No project credentials.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {PostgrestClient} from '@supabase/postgrest-js';
import {contextFixture,id,now} from './fixtures/learning-context.mjs';
import {resolveAuthorizedStudentLearningContext as resolve,StudentLearningContextDenied} from '../supabase/functions/_shared/student-learning-context.mjs';
import {getStudentCourseEntitlements as courses} from '../supabase/functions/_shared/course-access.ts';

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8'}).trim();
const {tables,choice}=contextFixture();
delete tables.assessment_blueprints;
for (const c of tables.classes) Object.assign(c,{name:'Class',academic_year:'2026'});
tables.class_memberships=[{student_id:id(1),class_id:id(109),joined_at:'2025-01-01T00:00:00Z'}];
const schema=readFileSync('supabase/baseline/schema.sql','utf8');
const statements=['CREATE ROLE fixture_reader NOLOGIN'];
const type=k=>k==='id'||k.endsWith('_id')?'uuid':k==='is_active'?'boolean':
  ['sequence_order_snapshot','grade_number'].includes(k)?'integer':
  ['valid_from','valid_to','joined_at'].includes(k)?'timestamptz':'text';
const columns={};
for(const [table,rows] of Object.entries(tables)){
  const keys=Object.keys(rows[0]);
  columns[table]=keys;
  const defs=keys.map(k=>k+' '+type(k));
  if(keys.includes('id'))defs.push('PRIMARY KEY (id)');
  if(table==='curriculum_release_units')defs.push('PRIMARY KEY (curriculum_release_id,unit_id)');
  if(['academic_years','institutional_memberships'].includes(table))defs.push('UNIQUE (id,school_id)');
  if(table==='classes')defs.push('UNIQUE (id,school_id,academic_year_id)');
  statements.push('CREATE TABLE '+table+' ('+defs.join(',')+')',
    'INSERT INTO '+table+' SELECT * FROM jsonb_populate_recordset(NULL::'+table+', $fixture$'+JSON.stringify(rows)+'$fixture$)');
}
// Take relationship names, directions and composite keys from the pinned schema.
for(const line of schema.split('\n')){
  const fk=line.match(/^ALTER TABLE "public"\."(\w+)" ADD CONSTRAINT "\w+" FOREIGN KEY \(([^)]+)\) REFERENCES public\.(\w+)\(/);
  if(fk && columns[fk[3]] && fk[2].split(', ').every(k=>columns[fk[1]]?.includes(k))) statements.push(line);
}
statements.push('GRANT USAGE ON SCHEMA public TO fixture_reader','GRANT SELECT ON ALL TABLES IN SCHEMA public TO fixture_reader');
let pg,rest;
try {
  pg=docker('run','--rm','-d','-p','127.0.0.1::3000','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17.6','-c','listen_addresses=127.0.0.1');
  const sql=input=>execFileSync('docker',['exec','-i',pg,'psql','-Xq','-v','ON_ERROR_STOP=1','-U','postgres'],{input});
  for(let i=0;i<60;i++){
    try{docker('exec',pg,'pg_isready','-h','127.0.0.1','-U','postgres');break;}catch{await wait(300);}
  }
  sql(statements.join(';\n')+';');
  rest=docker('run','--rm','-d','--network','container:'+pg,'-e','PGRST_DB_URI=postgres://postgres@127.0.0.1/postgres','-e','PGRST_DB_ANON_ROLE=fixture_reader','postgrest/postgrest:v14.1');
  const url='http://'+docker('port',pg,'3000/tcp');
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  for(let i=0;i<60;i++){
    if(await fetch(url).then(r=>r.ok).catch(()=>false))break;
    await wait(250);
  }
  let calls=0;
  const client=new PostgrestClient(url,{fetch:async(...args)=>{
    calls++;
    const response=await fetch(...args);
    if(!response.ok)console.error(await response.clone().text());
    return response;
  }});
  const context=await resolve(client,id(1),choice,now);
  assert.equal(context.gradeNumber,7);
  assert.equal(context.unitCode,'SUBJECT-0-UNIT-0');
  assert.equal(calls,3);
  calls=0;
  const labels=await courses(client,id(1));
  assert.equal(calls,2);
  assert.equal(labels.length,2);
  assert.ok(labels.every(row=>row.joinedAt.startsWith('2026-09-01')));
  await assert.rejects(resolve(client,id(2),choice,now),StudentLearningContextDenied);
  sql("UPDATE teacher_subject_authorizations SET status='revoked'");
  await assert.rejects(resolve(client,id(1),choice,now),StudentLearningContextDenied);
  sql("UPDATE classes SET is_active=false");
  assert.deepEqual(await courses(client,id(1)),[]);
  console.log('Local PostgreSQL 17.6 / PostgREST 14.1 passed. Context 3 requests, class labels 2. Ownership, revocation and archive checks passed.');
}finally{
  if(rest)docker('stop','-t','1',rest);
  if(pg)docker('stop','-t','2',pg);
}
