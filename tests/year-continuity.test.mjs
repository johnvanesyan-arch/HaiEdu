// In-memory school and provider rehearsal only. No network, credentials, real
// reset links or mail. Case IDs here are audit references, never authenticators.
import {after, afterEach, before, beforeEach, test} from 'node:test';
import assert from 'node:assert/strict';
import {yearBrowserBackend} from './fixtures/year-browser-backend.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';

let school, db;
before(async () => {
  school = await yearBrowserBackend();
  db = school.db;
  // The school has verified the learner outside the platform. Only the fixture
  // supplies these records. The UI and the case opener cannot create proof.
  await db.exec(`
    create schema rehearsal;
    create table rehearsal.checks (
      case_id uuid primary key, school_id uuid not null, actor_id uuid not null,
      student_id uuid not null, membership_id uuid not null,
      state text not null default 'verified' check (state in ('verified','open','used','revoked')),
      expires_at timestamptz
    );
    insert into rehearsal.checks(case_id, school_id, actor_id, student_id, membership_id)
      values ${[[201,1,11,16],[202,1,11,16],[203,1,11,17],[204,1,11,18],[205,2,12,19]]
        .map(([n,s,a,u])=>'('+[n,s,a,u,u+10].map(k=>"'"+id(k)+"'").join(',')+')').join(',')};
    insert into auth.sessions(id,user_id,aal)
      values ('${id(216)}','${id(16)}','aal1');
    insert into public.learning_sessions(id,student_id,school_id,academic_year_id,mode,status,completed_at)
      values ('${id(300)}','${id(16)}','${id(1)}','${id(31)}','diagnostic','completed',now()),
             ('${id(301)}','${id(19)}','${id(2)}','${id(33)}','practice','completed',now());
  `);
});
after(async () => {await school?.close();});
beforeEach(async () => {await db.exec('begin');});
afterEach(async () => {await db.exec('rollback');});

const rows = async (sql,args=[]) => (await db.query(sql,args)).rows;
const one = async (sql,args) => (await rows(sql,args))[0];
const valid = async (who,session) => (await one(
  'select public.service_validate_active_session($1,$2) ok', [id(who),id(session)])).ok;
const audit = () => rows(`select school_id,actor_id,event,details from private.progression_audit
  where event like 'rehearsal_%' order by created_at,id`);
const state = async n => (await one('select state from rehearsal.checks where case_id=$1',[id(n)])).state;
const denied = () => {throw Error('recovery_unavailable');};

async function snapshot() {
  const result = {};
  for (const table of ['auth.users','profiles','institutional_memberships','private.school_placements',
    'private.placement_subject_intents','teacher_assignments','institutional_class_enrollments','learning_sessions']) {
    result[table]=await rows('select * from '+table+' order by id');
  }
  return result;
}

// Model a transaction boundary without publishing any recovery function.
// The school, AAL2, live-session and rollover checks are the actual SQL gates.
async function withCase({actor=11,schoolId=1,student=16,caseId=201}, change) {
  await db.exec('savepoint recovery');
  try {
    const args = [id(actor),id(actor+100),id(schoolId),id(student),id(caseId)];
    await rows('select private.lock_progression_185($1,$2,$3)',args.slice(0,3));
    const account = await one(`
      select c.* from rehearsal.checks c
      join private.current_school_placements_185 p on p.school_id=c.school_id
        and p.student_id=c.student_id and p.student_membership_id=c.membership_id
      join public.institutional_memberships m on m.id=p.student_membership_id and m.school_id=p.school_id
        and m.person_id=p.student_id and m.role='student' and m.status='active'
        and m.valid_from<=clock_timestamp() and (m.valid_to is null or m.valid_to>clock_timestamp())
      join public.profiles u on u.id=p.student_id and u.role='student' and u.account_status='active'
      join auth.users a on a.id=u.id and a.deleted_at is null and a.is_anonymous is false
        and (a.banned_until is null or a.banned_until<=clock_timestamp())
      where c.actor_id=$1 and c.school_id=$2 and c.student_id=$3 and c.case_id=$4
      for update of c for share of m,u`,[args[0],args[2],args[3],args[4]]);
    if (!account) denied();
    const record = (event, details={}) => rows(`insert into private.progression_audit
      (school_id,actor_id,event,details) values ($1,$2,$3,$4::jsonb)`,
    [account.school_id,account.actor_id,'rehearsal_'+event,
      JSON.stringify({caseId:account.case_id,studentId:account.student_id,...details})]);
    const result = await change(account,record);
    await db.exec('release recovery');
    return result;
  } catch (error) {
    await db.exec('rollback to recovery; release recovery');
    throw error;
  }
}

function openCase(scope={}) {
  return withCase(scope,async (account,record) => {
    // Transport replay must not issue again or extend a prior deadline.
    if (account.state==='open') return account.expires_at;
    if (account.state!=='verified') denied();
    const {expires_at} = await one(`update rehearsal.checks
      set state='open',expires_at=clock_timestamp()+interval '10 minutes'
      where case_id=$1 returning expires_at`,[account.case_id]);
    await record('opened');
    return expires_at;
  });
}

// An already verified provider outcome is simulated here, never derived from a
// browser request. There is no password, email address or provider API in this test.
function simulatedProvider(scope={}, {verifiedSubject=16,priorNotice='simulated',interrupt=false}={}) {
  return withCase(scope,async (account,record) => {
    if (id(verifiedSubject)!==account.student_id) denied();
    const used=await one(`update rehearsal.checks set state='used'
      where case_id=$1 and state='open' and expires_at>clock_timestamp() returning case_id`,[account.case_id]);
    if (!used) denied();
    const unused=await rows(`update rehearsal.checks set state='revoked'
      where student_id=$1 and state='open' returning case_id`,[account.student_id]);
    const closed=await rows(`update auth.sessions set not_after=now()
      where user_id=$1 and (not_after is null or not_after>clock_timestamp()) returning id`,[account.student_id]);
    if (interrupt) throw Error('interrupted');
    await record('completed',{closedSessions:closed.length,revokedCases:unused.length,priorNotice});
  });
}

test('assisted case requires the verified existing learner, exact school and live administrator with AAL2',async () => {
  for (const scope of [{actor:12},{actor:13},{actor:16},{student:17},{caseId:299},
    {actor:12,schoolId:2},{schoolId:2,student:19,caseId:205}]) {
    await assert.rejects(openCase(scope),/year_unavailable|recovery_unavailable/);
  }
  await rows("update auth.sessions set aal='aal1' where id=$1",[id(111)]);
  await assert.rejects(openCase(),/year_actor_unavailable/);
  await rows("update auth.sessions set aal='aal2', not_after=now() where id=$1",[id(111)]);
  await assert.rejects(openCase(),/year_actor_unavailable/);
  assert.deepEqual(await audit(),[]);
  assert.equal(await state(201),'verified');
});

test('single use invalidates all earlier synthetic sessions and outstanding cases for that student alone',async () => {
  const before=await snapshot();
  const expiry=await openCase();
  assert.deepEqual(await openCase(),expiry);
  await openCase({caseId:202});
  await openCase({caseId:203,student:17});
  await openCase({caseId:205,student:19,schoolId:2,actor:12});
  await assert.rejects(simulatedProvider({},{verifiedSubject:17}),/recovery_unavailable/);
  await assert.rejects(simulatedProvider({},{interrupt:true}),/interrupted/);
  assert.equal(await state(201),'open');
  assert.equal(await state(202),'open');
  assert.equal(await valid(16,116),true);
  assert.equal(await valid(16,216),true);
  await simulatedProvider();
  assert.equal(await state(201),'used');
  assert.equal(await state(202),'revoked');
  for (const n of [201,202]) await assert.rejects(simulatedProvider({caseId:n}),/recovery_unavailable/);
  for (const n of [203,205]) assert.equal(await state(n),'open');
  for (const n of [116,216]) assert.equal(await valid(16,n),false);
  for (const n of [11,12,17,19]) assert.equal(await valid(n,n+100),true);
  assert.deepEqual(await snapshot(),before);
  const events=await audit();
  assert.equal(events.filter(x=>x.event==='rehearsal_opened').length,4);
  assert.deepEqual(events.filter(x=>x.event==='rehearsal_completed'),[{
    actor_id:id(11),school_id:id(1),event:'rehearsal_completed',
    details:{studentId:id(16),caseId:id(201),closedSessions:2,revokedCases:1,priorNotice:'simulated'}
  }]);
});

test('expiry, a changed membership and a suspended account prevent completion',async () => {
  await openCase();
  await rows("update rehearsal.checks set expires_at=clock_timestamp() where case_id=$1",[id(201)]);
  await assert.rejects(simulatedProvider(),/recovery_unavailable/);
  await openCase({caseId:202});
  await rows("update profiles set account_status='suspended' where id=$1",[id(16)]);
  await assert.rejects(simulatedProvider({caseId:202}),/recovery_unavailable/);
  await assert.rejects(openCase({caseId:204,student:18}),/recovery_unavailable/);
  await openCase({caseId:203,student:17});
  await rows("update institutional_memberships set status='revoked' where id=$1",[id(27)]);
  await assert.rejects(simulatedProvider({caseId:203,student:17},{verifiedSubject:17}),/recovery_unavailable/);
  assert.equal((await audit()).filter(x=>x.event==='rehearsal_completed').length,0);
  assert.equal(await valid(17,117),true);
  assert.equal((await one('select account_status from profiles where id=$1',[id(16)])).account_status,'suspended');
});

test('an administrator losing school authority cannot complete an outstanding case',async () => {
  await openCase();
  await rows("update institutional_memberships set status='revoked' where id=$1",[id(21)]);
  assert.equal(await valid(11,111),true);
  await assert.rejects(simulatedProvider(),/year_unavailable/);
  assert.deepEqual((await audit()).map(e=>e.event),['rehearsal_opened']);
  assert.equal(await valid(16,116),true);
  assert.equal(await valid(16,216),true);
});

test('a learner without sign-in progresses, then regains current and historical views under the same identity',async () => {
  await rows('update auth.sessions set not_after=now() where user_id=$1',[id(16)]);
  assert.equal(await valid(16,116),false);
  const original=await snapshot();
  // The surrounding transaction isolates this case. Use the SQL services
  // directly so an adapter transaction cannot commit it early.
  const run=async (action,...args)=>{
    const params=[id(11),id(111),id(1),...args];
    return (await one('select public.service_'+action+'_progression_185('+
      params.map((_,i)=>'$'+(i+1)).join(',')+') result',params)).result;
  };
  await db.exec('set local role service_role');
  const {planId,revision}=await run('preview',id(32),'[]');
  await run('confirm',planId,revision,false);
  await run('stage',planId,id(399),100);
  await run('activate',planId,revision);
  await db.exec('reset role; set constraints all immediate');
  const rolled=await snapshot();
  for (const table of ['auth.users','profiles','institutional_memberships','learning_sessions'])
    assert.deepEqual(rolled[table],original[table]);
  const promoted=await rows('select student_id from private.current_school_placements_185 where academic_year_id=$1 order by student_id',[id(32)]);
  assert.deepEqual(promoted.map(x=>x.student_id),[16,17,18].map(id));
  assert.equal(await valid(18,118),false);
  await openCase();
  await simulatedProvider({},{priorNotice:'unavailable'});
  assert.equal((await audit()).find(x=>x.event==='rehearsal_completed').details.priorNotice,'unavailable');
  assert.deepEqual(await snapshot(),rolled);
  // Only a newly simulated live session restores access. The previous one stays invalid.
  await rows("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal1')",[id(316),id(16)]);
  assert.equal(await valid(16,116),false);
  assert.equal(await valid(16,316),true);
  await db.exec('savepoint stale_session');
  await assert.rejects(rows('select public.service_year_context_185($1,$2,$3,null)',
    [id(16),id(116),id(1)]),/year_actor_unavailable/);
  await db.exec('rollback to stale_session; release stale_session');
  for (const [year,grade] of [[null,8],[31,7],[30,6]]) {
    const {ctx}=await one('select public.service_year_context_185($1,$2,$3,$4) ctx',
      [id(16),id(316),id(1),year===null?null:id(year)]);
    assert.equal(ctx.summary.grade,grade);
    assert.equal(ctx.readOnly,year!==null);
  }
  assert.equal(await valid(18,118),false);
});
