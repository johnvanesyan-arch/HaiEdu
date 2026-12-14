// PostgreSQL with competing committed transactions. No external target.
import assert from 'node:assert/strict';
import {withYearPostgres} from './fixtures/year-races.mjs';
import {mappingFixture,manifest} from './fixtures/year-mapping-db.mjs';

await withYearPostgres(async({race,sql,uuid})=>{
  sql(mappingFixture);
  const invoke=(action,request,body)=>
    `set role service_role; select public.service_year_mapping_185(${[11,111,1,31].map(uuid).join(',')},'${action}',${uuid(request)},'${JSON.stringify(body)}');`;
  const prepare=()=>{
    const {planId,revision}=JSON.parse(sql(invoke('preview',501,manifest)));
    const key={planId,revision};
    sql(invoke('confirm',502,key));
    return key;
  };
  const key=prepare();
  const batch=invoke('stage',503,{...key,limit:1});
  const [first,second]=await race(batch,batch);
  assert.deepEqual(second,first);
  assert.equal(first.processed,1);
  assert.equal(sql("select count(*) from private.progression_audit where event='mapping_stage'"),'1');
  console.log('PASS duplicate concurrent batches have one receipt and one placement');

  const [a,b]=await race(invoke('stage',504,{...key,limit:1}),invoke('stage',505,{...key,limit:1}));
  assert.equal(a.processed,2);
  assert.equal(b.processed,3);
  assert.equal(b.status,'staged');
  console.log('PASS independent requests continue from the previous committed cursor');

  const enable=invoke('enable',506,key);
  const legacy=`insert into classes(id,school_id,academic_year_id,teacher_id,grade_id,subject_id,name)
    values (${[450,1,31,13,41,51].map(uuid).join(',')},'Legacy name');`;
  await race(enable,legacy,/mapping_context_changed|classroom_controlled_creation_required/);
  assert.equal(sql('select count(*) from public.classes where id='+uuid(450)),'0');
  assert.equal(JSON.parse(sql(enable)).status,'enabled');
  assert.equal(sql("select count(*) from private.progression_audit where event='mapping_enable'"),'1');
  assert.equal(sql('select count(*) from private.current_school_placements_185 where school_id='+uuid(1)),'3');
  console.log('PASS stale legacy creator cannot enter between disabled read and reviewed enablement');
});
