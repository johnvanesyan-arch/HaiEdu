// Actual PostgreSQL row-lock waits. No hosted connections or published ports.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const read=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
await withYearPostgres(async ({race,sql,uuid})=>{
  sql(fixtureSQL+read('02-progression')+read('02-setup')+classroomSQL+read('04-enrollment'));
  const admin=[11,111,1].map(uuid).join(',');
  const preview=()=>JSON.parse(sql(`select public.service_preview_progression_185(${admin},${uuid(32)},'[]');`));
  const setup=()=>{
    const p=preview(), key=`${admin},'${p.planId}','${p.revision}'`;
    sql(`select public.service_confirm_progression_185(${key},true);`);
    return {p,key,stage:n=>`select public.service_stage_progression_185(${admin},'${p.planId}',${uuid(n)},2);`,
      activate:`select public.service_activate_progression_185(${key});`};
  };
  const plan=setup();
  const [first,retry]=await race(plan.stage(1001),plan.stage(1001));
  assert.deepEqual(first,retry);
  assert.equal(first.processed,2);
  console.log('PASS a repeated waiting batch returns the original receipt');
  const [last,empty]=await race(plan.stage(1002),plan.stage(1003));
  assert.equal(last.processed,1);
  assert.equal(empty.processed,0);
  assert.equal(sql("select count(*) from private.progression_audit where event='stage_decision';"),'3');
  console.log('PASS two workers never stage the same placement twice');
  const incoming=n=>`insert into learning_sessions(id,student_id,school_id,academic_year_id,mode,status)
      values(${uuid(n)},${uuid(16)},${uuid(1)},${uuid(31)},'diagnostic','active');`;
  await race(incoming(801),plan.activate,/preview_stale/);
  assert.equal(sql('select current_year_id from private.school_year_context where school_id='+uuid(1)+';'),id(31));
  console.log('PASS work finishing before cutover invalidates the preview and remains intact');
  sql(`select public.service_withdraw_progression_185(${admin},'${plan.p.planId}');`);
  const next=setup();
  sql(next.stage(1004)+next.stage(1005));
  await race(next.activate,incoming(802),/year_read_only/);
  assert.equal(sql('select count(*) from learning_sessions;'),'1');
  assert.equal(sql("select count(*) from private.progression_audit where event='activate';"),'1');
  assert.equal(sql('select current_year_id from private.school_year_context where school_id='+uuid(2)+';'),id(33));
  console.log('PASS cutover blocks waiting stale writers and preserves the other school');
  const [a,b]=await race(next.activate,next.activate);
  assert.deepEqual(a,b);
  assert.equal(a.yearId,id(32));
  assert.equal(sql("select count(*) from private.progression_audit where event='activate';"),'1');
  console.log('PASS activation replay does not repeat the cutover');
});
