// Explicit local-only integration check. No target, host port or credentials accepted.
// Requires an already cached postgres:17.6 Linux image. This file is outside npm test.
import assert from 'node:assert/strict';
import { fixtureSQL, id } from './fixtures/year-lifecycle-db.mjs';
import { classroomSQL } from './fixtures/year-classrooms-db.mjs';

import {withYearPostgres} from './fixtures/year-races.mjs';
await withYearPostgres(async ({race,sql,uuid})=>{
  const create = (actor,program,letter) =>
    `select public.service_create_subject_classroom_185(${uuid(actor)},${uuid(actor+100)},${uuid(1)},${uuid(31)},${uuid(program)},'${letter}');`;
  sql(fixtureSQL+'\n'+classroomSQL+`
    insert into private.school_classes(school_id,academic_year_id,grade_id,designation,created_by)
      select ${uuid(1)},${uuid(31)},${uuid(41)},letter,${uuid(11)} from unnest(array['B','C','D','E']) letter;`);
  const [alpha,beta] = await race(create(13,81,'A'),create(13,82,'A'));
  assert.equal(alpha.status,'created'); assert.equal(beta.status,'created');
  assert.equal(sql('select count(distinct school_class_id) from private.subject_classrooms;'),'1');
  console.log('PASS concurrent subjects reuse a single school class');
  const [original,replay] = await race(create(13,81,'B'),create(13,81,'B'));
  assert.equal(original.status,'created'); assert.deepEqual(replay,{...original,status:'existing'});
  console.log('PASS same-teacher retry returns one assignment');
  const [first,other] = await race(create(13,81,'C'),create(14,81,'C'));
  assert.equal(first.status,'created'); assert.equal(other.status,'conflict');
  assert.deepEqual(JSON.parse(sql(create(14,81,'C'))),other);
  assert.equal(sql('select count(*) from private.teaching_claims;'),'1');
  console.log('PASS competing creation returns a single deduplicated conflict');
  const keys = [uuid(11),uuid(111),uuid(1),"'"+other.caseId+"'"].join(',');
  const preview = JSON.parse(sql('select public.service_review_teaching_claim_185('+keys+');'));
  const resolve = decision => `select public.service_resolve_teaching_claim_185(${keys},'${preview.revision}','${decision}','Confirmed');`;
  await race(resolve('handover'),resolve('retain'),/teaching_claim_changed/);
  assert.equal(sql(`select count(*) from public.teacher_assignments where class_id='${first.classId}' and status='active';`),'1');
  assert.equal(sql(`select teacher_id from public.classes where id='${first.classId}';`),id(14));
  console.log('PASS competing Headmaster decision cannot overwrite a handover');
  await race(`update teacher_subject_authorizations set status='revoked' where id=${uuid(92)};`,create(13,82,'D'),/classroom_teacher_unavailable/);
  console.log('PASS subject revocation wins against a waiting creation');
  await race(`update academic_years set status='closed' where id=${uuid(31)};`,create(13,81,'E'),/classroom_unavailable/);
  assert.equal(sql('select count(*) from public.classes;'),'4');
  console.log('PASS year closure denies a stale creation');
});
