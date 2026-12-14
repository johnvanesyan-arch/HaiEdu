// Explicit offline rehearsal. Nothing is read from a hosted service or a user database.
// Run from the root with the cached postgres:17.6 image and repository dependencies.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {fixtureSQL,id} from './fixtures/year-lifecycle-db.mjs';
import {legacySchool,manifest} from './fixtures/year-recovery-mapping.mjs';
import {classroomSQL} from './fixtures/year-classrooms-db.mjs';

const candidate = name => readFileSync('supabase/releases/sprint-18-5/'+name+'.sql','utf8');
const uuid = n => "'"+id(n)+"'";
const ids = (...numbers) => numbers.map(uuid).join(',');
const env = {...process.env};
for (const key of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH']) delete env[key];
const docker = (args,input) => execFileSync('docker',['--host=unix:///var/run/docker.sock',...args],{
  env,input,encoding:'utf8',stdio:'pipe',maxBuffer:8*1024*1024,timeout:30000,
}).trim();
const container = docker(['run','--pull=never','--rm','--network=none','--tmpfs','/var/lib/postgresql/data',
  '--tmpfs','/recovery','-d','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17.6','-c','listen_addresses=']);
assert.match(container,/^[a-f0-9]{64}$/);
const exec = (args,input) => docker(['exec','-i',container,...args],input);
const query = (db,statement) => exec(['psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],statement);
const original = 'postgres';
const sql = statement => query(original,statement);

// Stable across restore, including nulls, repeated rows, ordering and regenerated object IDs.
// Only synthetic fixture data and hashes in this process. No raw backup leaves the container.
function snapshot(db) {
  const tables = query(db,String.raw`
    begin isolation level repeatable read read only;
    set local timezone='UTC';
    select format($q$
      select jsonb_build_array(%L,count(*),encode(sha256(convert_to(
        coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text collate "C"),'[]')::text,
        'UTF8')),'hex')) from %I.%I t
    $q$,schemaname||'.'||tablename,schemaname,tablename)
    from pg_tables where schemaname in ('auth','public','private') order by schemaname,tablename
    \gexec
    commit;
  `).split('\n').filter(Boolean).map(line=>JSON.parse(line));
  const ddl = exec(['pg_dump','-U','postgres','--schema-only',db])
    .replace(/^\\(?:un)?restrict .*$/gm,''); // pg_dump generates a fresh psql guard per export.
  return {
    schema:createHash('sha256').update(ddl).digest('hex'),
    data:Object.fromEntries(tables.map(([table,count,hash])=>[table,{count,hash}])),
  };
}

function sameCheckpoint(restored,expected) {
  assert.equal(restored.schema,expected.schema,'schema differs from required checkpoint');
  assert.deepEqual(restored.data,expected.data,'table data differs from required checkpoint');
}

function loadArchive(name,path) {
  exec(['pg_restore','-U','postgres','--exit-on-error','--single-transaction','--dbname='+name,path]);
}

// Each checkpoint is restored only to a new empty database in this disposable cluster.
// A failed restore cannot change the source, and existing databases cannot be targets.
function restore(name) {
  const before=snapshot(original);
  const path='/recovery/'+name+'.dump';
  exec(['pg_dump','-U','postgres','--format=custom','--file='+path,original]);
  exec(['createdb','-U','postgres','-T','template0',name]);
  loadArchive(name,path);
  const restored=snapshot(name);
  sameCheckpoint(restored,before);
  console.log('PASS',name,'schema and',Object.keys(before.data).length,'table digests restored');
  return restored;
}

// Damage only a copy of the synthetic archive. An incomplete file must not leave
// a partly loaded schema or roster even at an otherwise empty restore target.
function rejectDamagedArchive() {
  const db='incomplete_copy';
  exec(['createdb','-U','postgres','-T','template0',db]);
  const empty=snapshot(db);
  exec(['sh','-ec','cd /recovery && head -c "$(( $(wc -c < partial_plan.dump) * 2 / 3 ))" partial_plan.dump > short.dump']);
  assert.throws(()=>loadArchive(db,'/recovery/short.dump'),error=>
    error.status===1 && /pg_restore: error: .*?(end of file|read|EOF|corrupt)/i.test(error.stderr));
  sameCheckpoint(snapshot(db),empty);
  console.log('PASS truncated backup failed atomically in its own empty database');
}

const admin=ids(11,111,1);
const service=(action,args)=>'set role service_role;select public.service_'+action+'_185('+args+');';
const call=(statement,db=original)=>JSON.parse(query(db,statement));
const context=(actor,school=1,history=null,db=original)=>call(
  service('year_context',ids(actor,actor+100,school)+','+(history ? uuid(history) : 'null')),db);
const workspace=(db=original)=>call(service('year_workspace',admin),db);
function rejected(statement,expected,db=original) {
  assert.throws(()=>query(db,statement),error=>error.status===3 && expected.test(error.stderr));
}

// psql exits at EOF with an open transaction. Prove that the server reached the
// intended intermediate state first, then compare the entire committed state.
function disconnect(statement,proof) {
  const before=snapshot(original);
  assert.equal(sql(statement+'\nreset role;set constraints all immediate;select ('+proof+');').split('\n').at(-1),'t');
  assert.deepEqual(snapshot(original),before,'disconnect left a partial write');
}

function rehearsal() {
  assert.equal(sql('show server_version_num;'),'170006');
  assert.equal(sql('show listen_addresses;'),'');
  sql(fixtureSQL+legacySchool+`
    update academic_years set ends_on=current_date-1 where id=${uuid(31)};
    update academic_years set starts_on=current_date,ends_on=current_date+364 where id=${uuid(32)};
    insert into learning_sessions(id,school_id,academic_year_id,student_id,mode,status,started_at)
      values (${ids(170,1,31,16)},'diagnostic','active',current_date-2),
             (${ids(171,2,33,19)},'practice','active',current_date-1);
  `+candidate('02-progression')+candidate('02-setup')+classroomSQL);
  const baseline=restore('before_enrollment');
  // Exercise the exact 04 SQL up to its final commit, without changing the candidate.
  const migration=candidate('04-enrollment');
  assert.match(migration,/commit;\s*$/i);
  disconnect(migration.replace(/commit;\s*$/i,''),`exists(select from information_schema.columns
    where table_schema='public' and table_name='institutional_class_enrollments' and column_name='placement_intent_id')`);
  const rest=migration+candidate('05-year-context')+candidate('06-workspace')+
    candidate('07-backend')+candidate('08-legacy-mapping')+candidate('09-worker');
  sql(rest);
  query('before_enrollment',rest);
  assert.deepEqual(snapshot('before_enrollment'),snapshot(original));
  console.log('PASS disconnected enrollment migration rolled back and reapplied like a clean install');

  // Start a reviewed migration at School 3. Hold it midway while School 1
  // prepares progression, so each backup must preserve both operation journals.
  const mapping=(action,key,body)=>service('year_mapping',
    ids(301,401,3,35)+",'"+action+"',"+uuid(key)+",'"+JSON.stringify(body)+"'");
  const {planId,revision}=call(mapping('preview',810,manifest));
  const approval={planId,revision};
  const mapBatch=key=>mapping('stage',key,{...approval,limit:1});
  const enable=mapping('enable',814,approval);
  assert.equal(call(mapping('confirm',811,approval)).status,'confirmed');
  disconnect('begin;'+mapBatch(812),'select count(*)=1 from private.school_placements where school_id='+uuid(3));
  const mapped=call(mapBatch(812));
  assert.equal(mapped.processed,1);
  assert.deepEqual(call(service('year_access',ids(302,402,3))),{});
  const otherSchool=context(19,2);
  const oldWork=sql('select to_jsonb(s) from learning_sessions s order by s.id;');
  const choices=JSON.stringify([71,73].map(n=>({placementId:id(n),subjectIds:[id(51)]})));
  const preview=call(service('preview_progression',admin+','+uuid(32)+",'"+choices+"'"));
  assert.equal(preview.unfinished,1);
  assert.equal(preview.total,3);
  const plan=admin+",'"+preview.planId+"'";
  const signed=plan+",'"+preview.revision+"'";
  const confirm=service('confirm_progression',signed+',true');
  const withdraw=service('withdraw_progression',plan);
  const stage=(request,size)=>service('stage_progression',plan+','+uuid(request)+','+size);
  const activate=service('activate_progression',signed);
  const first=stage(790,1), second=stage(791,2);
  assert.equal(call(confirm).status,'confirmed');
  disconnect('begin;'+first,'select count(*)=1 from private.progression_batches');
  const receipt=call(first);
  assert.equal(receipt.processed,1);
  assert.deepEqual(call(first),receipt);
  rejected(stage(790,2),/batch_replay_conflict/);
  rejected(activate,/plan_not_ready/);
  assert.equal(workspace().activePlan.processed,1);
  assert.equal(context(16).summary.grade,7);

  const midway=restore('partial_plan');
  rejectDamagedArchive();
  assert.deepEqual(call(first,'partial_plan'),receipt);
  assert.equal(workspace('partial_plan').activePlan.processed,1);
  // Exercise both recovery choices on separate copies of the same committed state.
  query('partial_plan',withdraw+withdraw);
  assert.equal(workspace('partial_plan').activePlan,null);
  assert.equal(context(16,1,null,'partial_plan').summary.grade,7);
  assert.equal(query('partial_plan',`select count(*) from private.progression_audit where event='withdraw';`),'1');
  assert.equal(query('partial_plan',`select count(*) from private.school_placements
    where academic_year_id=${uuid(32)} and ended_at is not null;`),'1');
  rejected(activate,/plan_not_ready/,'partial_plan');
  assert.deepEqual(snapshot(original),midway);
  assert.deepEqual(call(mapBatch(812),'partial_plan'),mapped);
  assert.equal(call(mapping('withdraw',815,approval),'partial_plan').status,'withdrawn');
  assert.equal(query('partial_plan','select count(*) from private.school_placements where school_id='+uuid(3)+';'),'0');
  assert.equal(query('partial_plan','select count(*) from institutional_class_enrollments where id='+uuid(309)+';'),'1');
  assert.equal(call(mapBatch(813)).status,'staged');
  disconnect('begin;'+enable,'select enabled from private.school_year_context where school_id='+uuid(3));
  assert.deepEqual(call(service('year_access',ids(302,402,3))),{});
  const enabled=call(enable);
  assert.equal(enabled.status,'enabled');
  assert.equal(context(302,3).summary.subjects[0].state,'enrolled');
  assert.deepEqual(context(304,3).summary.subjects,[]);
  assert.equal(context(303,3).summary.classes[0].assignmentId,id(307));
  console.log('PASS interrupted mapping and enablement, restored withdrawal, preserved original invitation grant');

  const remaining=call(second);
  assert.equal(remaining.processed,2);
  assert.deepEqual(call(second),remaining);
  assert.equal(workspace().activePlan.status,'staged');
  assert.equal(sql('select count(*) from private.progression_batches;'),'2');
  assert.equal(sql("select count(*) from private.progression_audit where event='stage_decision';"),'3');
  console.log('PASS interrupted stage, receipt replay, independent withdrawal and resumption of the same plan');

  disconnect('begin;'+activate,`select current_year_id=${uuid(32)} from private.school_year_context where school_id=${uuid(1)}`);
  assert.equal(context(16).summary.grade,7);
  assert.equal(workspace().activePlan.status,'staged');
  assert.equal(sql("select count(*) from private.progression_audit where event='activate';"),'0');
  const activated=call(activate);
  assert.equal(activated.yearId,id(32));
  assert.deepEqual(call(activate),activated);
  assert.equal(sql("select count(*) from private.progression_audit where event='activate';"),'1');
  assert.equal(context(16).summary.grade,8);
  assert.equal(context(16,1,31).readOnly,true);
  assert.equal(context(16,1,31).summary.grade,7);
  assert.equal(sql('select to_jsonb(s) from learning_sessions s order by s.id;'),oldWork);
  rejected(`update public.learning_sessions set status='completed' where id=${uuid(170)};`,/year_read_only/);
  console.log('PASS disconnected activation, one committed switch and read-only outgoing evidence');

  const roomFor=teacher=>service('create_subject_classroom',ids(teacher,teacher+100,1,32,83)+",'A'");
  const room=call(roomFor(13));
  assert.equal(room.status,'created');
  assert.equal(call(roomFor(13)).assignmentId,room.assignmentId);
  const fulfill=service('run_year_enrollment','50');
  disconnect('begin;'+fulfill,"select count(*)=1 from institutional_class_enrollments where status='active' and school_id="+uuid(1));
  assert.deepEqual(call(fulfill),{status:'processed',checked:2,enrolled:1,pending:true});
  assert.equal(call(fulfill).status,'idle');
  assert.equal(context(16).summary.subjects[0].state,'enrolled');
  const initialEnrollment=sql("select id from institutional_class_enrollments where student_id="+uuid(16)+" and status='active';");
  assert.match(initialEnrollment,/^[0-9a-f-]{36}$/);
  sql(`insert into learning_sessions(id,school_id,academic_year_id,student_id,class_id,mode,status,completed_at)
    values (${ids(172,1,32,16)},'${room.classId}','practice','completed',clock_timestamp());`);
  const checkpoint=snapshot(original);
  const workAfter=checkpoint.data['public.learning_sessions'];
  assert.equal(workAfter.count,3);
  // The checkpoint is valid but too old. Using it now would remove the new session.
  assert.notDeepEqual(midway.data['public.learning_sessions'],workAfter);
  assert.throws(()=>sameCheckpoint(midway,checkpoint),/table data differs/);
  rejected(withdraw,/plan_unavailable/);
  const conflict=call(roomFor(14));
  assert.equal(conflict.status,'conflict');
  const caseArgs=admin+",'"+conflict.caseId+"'";
  const review=call(service('review_teaching_claim',caseArgs));
  const handover=service('resolve_teaching_claim',caseArgs+",'"+review.revision+"','handover','Reviewed correction'");
  disconnect('begin;'+handover,`select current_teacher_id=${uuid(14)} from private.subject_classrooms where school_id=${uuid(1)}`);
  assert.equal(context(13).summary.classes[0].assignmentId,room.assignmentId);
  const replacement=call(handover);
  assert.equal(replacement.status,'handover');
  assert.notEqual(replacement.replacementId,room.assignmentId);
  assert.deepEqual(call(handover),replacement);
  assert.equal(sql(`select count(*) from institutional_class_enrollments e
    join institutional_class_enrollments successor on successor.predecessor_id=e.id
    join private.subject_classrooms c on c.class_id=e.class_id and c.class_id=successor.class_id
    where e.id='${initialEnrollment}' and e.status='ended' and successor.status='active'
      and e.student_id=successor.student_id and e.valid_to=successor.valid_from
      and e.teacher_assignment_id='${room.assignmentId}' and successor.teacher_assignment_id='${replacement.replacementId}'
      and c.creator_id=${uuid(13)} and c.current_teacher_id=${uuid(14)};`),'1');
  assert.equal(sql("select count(*) from private.progression_audit where event='teaching_claim_resolved';"),'1');
  console.log('PASS older snapshot rejected for parity, forward handover retained creator and enrollment history');

  const recovered=restore('after_activity');
  assert.deepEqual(recovered.data['public.learning_sessions'],workAfter);
  for(const name of ['auth.sessions','auth.users','public.profiles','public.institutional_memberships',
    'public.teacher_subject_authorizations','public.curriculum_release_units']) {
    assert.ok(baseline.data[name].count>0);
    assert.deepEqual(recovered.data[name],baseline.data[name],name);
  }
  assert.deepEqual(context(19,2,null,'after_activity'),otherSchool);
  assert.deepEqual(context(302,3,null,'after_activity'),context(302,3));
  assert.equal(query('after_activity',`select count(*) from institutional_class_enrollments
    where id=${uuid(309)} and invitation_id=${uuid(308)} and student_id=${uuid(302)}
      and teacher_assignment_id=${uuid(307)} and placement_intent_id is null and status='active';`),'1');
  assert.deepEqual(call(service('year_access',ids(16,116)+',null'),'after_activity'),
    {yearAccess:{schoolId:id(1),actorId:id(16)}});
  assert.equal(context(14,1,null,'after_activity').summary.classes[0].assignmentId,replacement.replacementId);
  assert.equal(context(13,1,null,'after_activity').summary.classes.length,0);
  assert.equal(context(16,1,null,'after_activity').summary.subjects[0].state,'enrolled');
  assert.equal(context(16,1,31,'after_activity').readOnly,true);
  rejected(service('year_workspace',ids(12,112,1)),/year_unavailable/,'after_activity');
  rejected('set role authenticated;select public.service_year_workspace_185('+admin+');',/permission denied/,'after_activity');
  for(const [request,answer] of [[mapBatch(812),mapped],[enable,enabled],[first,receipt],[second,remaining],[activate,activated],[handover,replacement]]) {
    assert.deepEqual(call(request,'after_activity'),answer);
  }
  assert.deepEqual(snapshot('after_activity'),recovered);
  assert.deepEqual(snapshot(original),recovered);
  console.log('PASS restored grant boundaries, three schools, identity and work continuity, exact receipt replay without writes');
}

try {
  let ready=false;
  for(let attempt=0;attempt<100;attempt++) {
    if(exec(['sh','-c','test "$(cat /proc/1/comm)" = postgres && pg_isready -U postgres -q && echo ready || :'])==='ready'){
      ready=true;break;
    }
    await delay(150);
  }
  assert.ok(ready,'PostgreSQL startup timed out');
  rehearsal();
} finally {
  docker(['stop','-t','3',container]);
}
