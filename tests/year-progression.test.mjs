import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

let db;
const candidate=name=>readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
before(async()=>{
  db=await database();
  await db.exec(candidate('02-progression')+classroomSQL+candidate('04-enrollment'));
});
after(async()=>{await db?.close()});
async function query(sql,args=[]){return (await db.query(sql,args)).rows}
async function one(sql,args=[]){return (await query(sql,args))[0]?.v}
async function call(action,args,actor=11,school=1) {
  const values=[id(actor),id(actor+100),id(school),...args];
  return one('select public.service_'+action+'_185('+values.map((_,i)=>'$'+(i+1)).join(',')+') v',values);
}
const preview=(choices=[],target=32)=>call('preview_progression',[id(target),JSON.stringify(choices)]);
const confirm=(p,preserve=false)=>call('confirm_progression',[p.planId,p.revision,preserve]);
const stage=(p,key=160,size=100)=>call('stage_progression',[p.planId,id(key),size]);
const activate=p=>call('activate_progression',[p.planId,p.revision]);
const withdraw=p=>call('withdraw_progression',[p.planId]);
const enrollmentChoice={placementId:id(71),subjectIds:[id(51)]};
const sessionSql="insert into public.learning_sessions(id,school_id,academic_year_id,student_id,mode,status) values ($1,$2,$3,$4,'diagnostic','active')";
const session=()=>query(sessionSql,[id(170),id(1),id(31),id(16)]);
const check=(name,fn)=>test(name,async()=>{
  await db.exec('begin');
  const assertions=async(op,pattern)=>{
    await db.exec('savepoint expected_error');
    try{await assert.rejects(op(),pattern)}finally{await db.exec('rollback to expected_error; release expected_error')}
  };
  try{await fn(assertions)}finally{await db.exec('rollback')}
});

check('preview uses persistent placements, explicit choices and own-school pages only',async reject=>{
  const p=await preview([enrollmentChoice,{placementId:id(72),outcome:'repeat',targetClassId:id(63)},
    {placementId:id(73),outcome:'pending'}]);
  assert.deepEqual(p.outcomes,{promote:1,repeat:1,pending:1});
  assert.equal(p.pendingSubjects,1);
  const page=await call('progression_page',[p.planId,null]);
  assert.deepEqual(page.map(r=>r.studentId),[16,17,18].map(id));
  assert.deepEqual(page.map(r=>r.targetClassId),[id(62),id(63),null]);
  assert.deepEqual((await call('progression_page',[p.planId,id(72)])).map(r=>r.studentId),[id(18)]);
  assert.deepEqual(await call('progression_page',[p.planId,null],12,2),[]);
  await reject(()=>call('preview_progression',[id(32),'[]'],12),/year_unavailable/);
  await reject(()=>call('preview_progression',[id(32),'[]'],13),/year_unavailable/);
  await reject(()=>preview([],34),/year_setup_unavailable/);
  await reject(()=>preview([{placementId:id(74),outcome:'leave'}]),/invalid_choices/);
  await reject(()=>preview([enrollmentChoice,enrollmentChoice]),/invalid_choices/);
  await reject(()=>preview([{placementId:id(71),targetClassId:id(63)}]),/placement_invalid/);
  await reject(()=>preview([{placementId:id(71),outcome:'leave',subjectIds:[id(51)]}]),/check constraint/);
  await reject(()=>preview([{placementId:id(71),outcome:'repeat',targetClassId:id(65)}]),/foreign key/);
  await reject(()=>preview([{placementId:id(71),outcome:'transfer',targetClassId:id(64),override:true}]),/invalid_choices/);
  await reject(()=>call('confirm_progression',[p.planId,p.revision,false],12,2),/preview_stale/);
  assert.equal(await one('select count(*)::int v from private.school_placements'),4);
});

check('partial batches remain hidden, replay safely, activate with no classrooms and fence stale sessions',async reject=>{
  const initial=await query('select * from profiles order by id');
  await session();
  const p=await preview([enrollmentChoice,{placementId:id(72),outcome:'transfer',targetClassId:id(64)},
    {placementId:id(73),subjectIds:[id(52)]}]);
  assert.equal(p.unfinished,1);
  await reject(()=>confirm(p),/unfinished_work_unresolved/);
  await confirm(p,true);
  const batch=await stage(p,160,1);
  assert.equal(batch.processed,1);
  assert.deepEqual(await stage(p,160,1),batch);
  await reject(()=>stage(p,160,5),/batch_replay_conflict/);
  await reject(()=>activate(p),/plan_not_ready/);
  assert.deepEqual(await query('select distinct academic_year_id from private.current_school_placements_185 where school_id=$1',[id(1)]),[{academic_year_id:id(31)}]);
  assert.equal((await stage(p,161)).processed,2);
  assert.equal((await stage(p,162)).processed,0);
  const result=await activate(p);
  assert.equal(result.yearId,id(32));
  assert.deepEqual(await activate(p),result);
  await reject(()=>withdraw(p),/plan_unavailable/);
  assert.equal(await one("select count(*)::int v from private.progression_audit where event='activate'"),1);
  assert.equal(await one("select count(*)::int v from private.progression_audit where event='stage_decision'"),3);
  assert.deepEqual(await query('select * from profiles order by id'),initial);
  assert.equal(await one('select count(*)::int v from private.current_school_placements_185 where academic_year_id=$1',[id(32)]),3);
  assert.equal(await one('select count(*)::int v from private.school_placements where academic_year_id=$1',[id(31)]),3);
  assert.equal(await one('select count(*)::int v from public.classes'),0);
  assert.equal(await one('select count(*)::int v from institutional_class_enrollments'),0);
  assert.deepEqual((await query('select reason from private.placement_subject_intents order by reason')).map(r=>r.reason),['classroom_missing','student_unavailable']);
  assert.equal(await one('select status v from learning_sessions where id=$1',[id(170)]),'active');
  await reject(()=>query("update learning_sessions set status='completed' where id=$1",[id(170)]),/year_read_only/);
  await reject(()=>query(sessionSql,[id(171),id(1),id(31),id(16)]),/year_read_only/);
  await query(sessionSql,[id(172),id(2),id(33),id(19)]);
  await query(sessionSql,[id(173),id(1),id(32),id(16)]);
  await reject(()=>query("update learning_sessions set academic_year_id=$1 where id=$2",[id(32),id(170)]),/year_identity_changed/);
  assert.equal(await one('select current_year_id v from private.school_year_context where school_id=$1',[id(2)]),id(33));
});

check('stale staging can be withdrawn without losing the roster or history',async reject=>{
  const p=await preview([enrollmentChoice]);
  await confirm(p);
  await stage(p,160,1);
  await query("update institutional_memberships set status='archived' where id=$1",[id(27)]);
  await reject(()=>stage(p,161),/preview_stale/);
  await withdraw(p);
  await withdraw(p);
  const replacement=await preview([{placementId:id(72),outcome:'leave'},{placementId:id(73),outcome:'graduate'}]);
  await confirm(replacement);await stage(replacement);
  await session();
  await reject(()=>activate(replacement),/preview_stale/);
  assert.equal(await one('select current_year_id v from private.school_year_context where school_id=$1',[id(1)]),id(31));
  await query("update learning_sessions set status='completed' where id=$1",[id(170)]);
  await activate(replacement);
  assert.equal(await one('select count(*)::int v from private.current_school_placements_185 where academic_year_id=$1',[id(32)]),1);
});

check('cutover fails atomically on tampered staging, new work, suspended admins or an expired session',async reject=>{
  const p=await preview([enrollmentChoice]);
  await confirm(p);await stage(p);
  await query("update private.placement_subject_intents set status='ended',reason=null");
  await reject(()=>activate(p),/staging_mismatch/);
  await query("update profiles set account_status='suspended' where id=$1",[id(11)]);
  await reject(()=>activate(p),/year_actor_unavailable/);
  await query("update profiles set account_status='active' where id=$1",[id(11)]);
  await query("update auth.sessions set not_after=now()-interval '1 hour' where user_id=$1",[id(11)]);
  await reject(()=>activate(p),/year_actor_unavailable/);
  assert.deepEqual((await query("select status from academic_years where school_id=$1 order by starts_on",[id(1)])).map(x=>x.status),['active','draft']);
});

check('a 503-learner rollover pages and resumes through a lost batch receipt',async reject=>{
  await db.exec(`
    insert into profiles(id,role,display_name)
      select md5('person'||n)::uuid,'student','Same synthetic name' from generate_series(1,500) n;
    insert into institutional_memberships(id,school_id,person_id,role,status,valid_from,created_by)
      select md5('membership'||n)::uuid,'${id(1)}',md5('person'||n)::uuid,'student','active',
        now()-interval '1 year','${id(11)}' from generate_series(1,500) n;
    insert into private.school_placements(school_id,academic_year_id,school_class_id,student_id,student_membership_id,created_by)
      select '${id(1)}','${id(31)}','${id(61)}',md5('person'||n)::uuid,md5('membership'||n)::uuid,
        '${id(11)}' from generate_series(1,500) n;`);
  const p=await preview();
  assert.deepEqual(p.outcomes,{promote:503});
  const seen=new Set();
  let cursor=null;
  for(const size of [100,100,100,100,100,3,0]){
    const page=await call('progression_page',[p.planId,cursor]);
    assert.equal(page.length,size);
    for(const row of page)seen.add(row.studentId);
    cursor=page.at(-1)?.placementId;
  }
  assert.equal(seen.size,503);
  await confirm(p);
  for(const limit of [0,251,null])await reject(()=>stage(p,599,limit),/batch_unavailable/);
  for(const [request,count] of [[600,250],[601,250],[601,250],[602,3]]){
    assert.equal((await stage(p,request,250)).processed,count);
    assert.equal(await one('select count(*)::int v from private.current_school_placements_185 where academic_year_id=$1',[id(32)]),0);
  }
  await activate(p);
  const current=await query('select student_id from private.current_school_placements_185 where academic_year_id=$1',[id(32)]);
  assert.equal(current.length,503);
  assert.deepEqual(new Set(current.map(r=>r.student_id)),seen);
  assert.equal(await one('select count(*)::int v from private.progression_batches where plan_id=$1',[p.planId]),3);
  assert.equal(await one('select count(*)::int v from private.placement_subject_intents'),0);
});
