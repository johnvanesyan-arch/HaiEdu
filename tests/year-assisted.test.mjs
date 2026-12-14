import {test,before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database,id} from './fixtures/year-lifecycle-db.mjs';
import {yearCommand} from '../supabase/releases/sprint-18-5/year-commands.mjs';

const sql=readFileSync('supabase/releases/sprint-18-5/12-recovery.sql','utf8');
let db;
before(async()=>{db=await database();await db.exec(sql);});
after(async()=>db?.close());
beforeEach(async()=>db.exec('begin'));
afterEach(async()=>db.exec('rollback'));
const rows=async(text,...args)=>(await db.query(text,args)).rows;
const one=async(text,...args)=>(await rows(text,...args))[0];
async function rpc(name,params,role='service_role'){
  await db.exec('savepoint request;set local role '+role);
  try{
    const {result}=await one('select public.service_'+name+'_185('+params.map((_,i)=>'$'+(i+1)).join()+') result',...params);
    await db.exec('reset role;release request');
    return result;
  }catch(e){
    await db.exec('rollback to request;release request');
    throw e;
  }
}
const open=({actor=11,session=actor+100,school=1,student=16,request=210,verified=true}={})=>
  rpc('open_recovery',[...[actor,session,school,student,request].map(id),verified]);
const status=(student=16,actor=11,school=1)=>rpc('recovery_status',[actor,actor+100,school,student].map(id));
const cancel=(caseId,student=16,actor=11,school=1)=>
  rpc('cancel_recovery',[...[actor,actor+100,school,student].map(id),caseId]);
const lease=n=>rpc('lease_recovery',[id(n)]);
const eligible=(caseId,school=1,student=16)=>rpc('recovery_eligible',[caseId,id(school),id(student)]);
const report=({caseId,requestId,phase,studentId},outcome)=>rpc('report_recovery',[caseId,requestId,phase,outcome,studentId]);
const audit=()=>rows('select event,details from private.progression_audit order by created_at,id');
const due=()=>db.exec("update private.recovery_cases_185 set next_attempt_at=clock_timestamp() where phase<>'done'");
const expire=()=>db.exec("update private.recovery_cases_185 set expires_at=clock_timestamp() where phase<>'done'");
const denied=e=>e.code==='42501';

test('staff and worker functions are service-only and even the service cannot directly read or update case records',async()=>{
  for(const role of ['anon','authenticated','service_role']){
    if(role!=='service_role'){
      for(const [name,params] of [
        ['open_recovery',[...[11,111,1,16,210].map(id),true]],
        ['cancel_recovery',[11,111,1,16,210].map(id)],
        ['recovery_status',[11,111,1,16].map(id)],
        ['recovery_eligible',[321,1,16].map(id)],
        ['lease_recovery',[id(322)]],
        ['report_recovery',[id(323),id(322),'issue','issued',id(16)]]
      ])await assert.rejects(rpc(name,params,role),denied);
    }
    for(const table of ['recovery_cases_185','recovery_attempts_185']){
      for(const query of ['select * from private.'+table,'delete from private.'+table]){
        await db.exec('savepoint privilege;set local role '+role);
        await assert.rejects(rows(query),denied);
        await db.exec('rollback to privilege;release privilege');
      }
    }
  }
});

test('case creation requires attestation, a live AAL2 administrator and an active own-school learner',async()=>{
  for(const scope of [{verified:false},{verified:null},{actor:12},{actor:13},{actor:16},{student:13},
    {student:18},{student:19},{session:112},{student:999}])await assert.rejects(open(scope),denied);
  await rows("update auth.sessions set aal='aal1' where id=$1",id(111));
  await assert.rejects(open(),denied);
  await rows("update auth.sessions set aal='aal2',not_after=now() where id=$1",id(111));
  await assert.rejects(open(),denied);
  assert.deepEqual(await audit(),[]);
  assert.deepEqual(await lease(312),{status:'idle'});
});

test('the Edge command contract exposes only a status receipt and never accepts a target address or a worker action',async()=>{
  const actor={actorId:id(11),sessionId:id(111),role:'school_admin'};
  const body={action:'openRecovery',schoolId:id(1),studentId:id(16),requestId:id(301),verificationConfirmed:true};
  const adapter=async(name,params)=>{
    assert.equal(name,'service_open_recovery_185');
    assert.deepEqual(params,{p_actor:id(11),p_session:id(111),p_school:id(1),p_student:id(16),p_request:id(301),p_verified:true});
    return {data:await rpc('open_recovery',Object.values(params))};
  };
  for(const override of [{verificationConfirmed:false},{address:'invalid'},{action:'leaseRecovery'},{phase:'verify'}])
    assert.equal((await yearCommand(actor,{...body,...override},assert.fail)).status,400);
  assert.equal((await yearCommand({...actor,role:'teacher'},body,assert.fail)).status,403);
  const result=await yearCommand(actor,body,adapter);
  assert.equal(result.status,200);
  assert.deepEqual(Object.keys(result.data).sort(),['caseId','expiresAt','notice','status']);
  assert.equal(result.data.status,'pending');
});

test('exact request replay retains its original deadline and binds to the original student and membership',async()=>{
  assert.deepEqual(await status(),{caseId:null,status:'none',notice:null,expiresAt:null});
  const c=await open();
  assert.deepEqual(await open(),c);
  assert.deepEqual(await status(),c);
  assert.equal((await one('select expires_at-verified_at between interval \'599 seconds\' and interval \'601 seconds\' ok from private.recovery_cases_185')).ok,true);
  await assert.rejects(open({student:17}),/recovery_conflict/);
  await assert.rejects(open({request:211}),/recovery_pending/);
  await assert.rejects(status(16,12,2),denied);
  await assert.rejects(cancel(c.caseId,17),denied);
  await assert.rejects(cancel(c.caseId,19,12,2),denied);
  assert.equal((await status(19,12,2)).status,'none');
  assert.deepEqual(await audit(),[{event:'recovery_opened',
    details:{caseId:c.caseId,studentId:id(16),membershipId:id(26),verificationConfirmed:true}}]);
});

test('another school using the same request identifier cannot read, suppress or change the first case',async()=>{
  const first=await open();
  const second=await open({actor:12,school:2,student:19});
  assert.notEqual(first.caseId,second.caseId);
  assert.deepEqual(await status(),first);
  assert.deepEqual(await status(19,12,2),second);
  assert.equal((await cancel(second.caseId,19,12,2)).status,'cancelling');
  assert.deepEqual(await status(),first);
});

test('provider checks the exact subject immediately before completion even after uncertain delivery',async()=>{
  const c=await open();
  assert.equal(await eligible(c.caseId),false);
  const issue=await lease(410);
  assert.equal(await eligible(c.caseId),true);
  assert.equal(await eligible(c.caseId,1,17),false);
  assert.equal(await eligible(c.caseId,2),false);
  assert.equal(await eligible(id(411)),false);
  await report(issue,'retry');
  assert.equal(await eligible(c.caseId),true);
  await due();
  await report(await lease(412),'issued');
  assert.equal(await eligible(c.caseId),true);
  await cancel(c.caseId);
  assert.equal(await eligible(c.caseId),false);
  await report(await lease(413),'cancelled');
  assert.equal(await eligible(c.caseId),false);
});

test('leases bind case, subject, phase and attempt, preserve receipts and reject stale work',async()=>{
  const c=await open();
  const a=await lease(310);
  assert.equal(a.caseId,c.caseId);
  assert.equal(a.phase,'issue');
  assert.deepEqual(await lease(310),a);
  assert.deepEqual(await lease(311),{status:'idle'});
  for(const change of [{caseId:id(111)},{studentId:id(17)},{phase:'cancel'},{requestId:id(399)}])
    await assert.rejects(report({...a,...change},'issued'),/recovery_conflict/);
  for(const invalid of ['completed','notified','cancelled',null])await assert.rejects(report(a,invalid),/recovery_conflict/);
  await db.exec('update private.recovery_cases_185 set lease_until=clock_timestamp()');
  await assert.rejects(report(a,'issued'),/recovery_conflict/);
  assert.deepEqual(await lease(310),{status:'idle'});
  const b=await lease(312);
  assert.equal(b.phase,'issue');
  await assert.rejects(report(a,'issued'),/recovery_conflict/);
  const issued=await report(b,'issued');
  assert.equal(issued.status,'issued');
  assert.deepEqual(await report(b,'issued'),issued);
  await assert.rejects(report(b,'retry'),/recovery_conflict/);
  assert.deepEqual(await lease(312),{status:'idle'});
  const verify=await lease(313);
  assert.equal((await report(verify,'waiting')).phase,'verify');
  assert.deepEqual(await lease(314),{status:'idle'});
  await due();
  assert.equal((await report(await lease(315),'completed')).status,'securing');
  assert.equal(await eligible(c.caseId),false);
  await assert.rejects(cancel(c.caseId),/recovery_conflict/);
  assert.deepEqual(await report(b,'issued'),issued);
  assert.equal((await status()).status,'securing');
  assert.equal((await audit()).length,3);
});

test('expiry never retries issuance, cancellation is confirmed by the provider and repeated staff requests cannot reopen it',async()=>{
  const c=await open();
  await expire();
  assert.equal((await status()).status,'cancelling');
  const job=await lease(310);
  assert.equal(job.phase,'cancel');
  assert.equal((await report(job,'cancelled')).status,'cancelled');
  assert.equal((await open()).status,'cancelled');
  assert.equal((await cancel(c.caseId)).status,'cancelled');
  assert.deepEqual(await lease(311),{status:'idle'});
  const replacement=await open({request:211});
  assert.notEqual(replacement.caseId,c.caseId);
  await cancel(c.caseId);
  assert.deepEqual(await status(),replacement);
});

test('staff cancellation during delivery reconciles prior changes without dropping security work',async()=>{
  const c=await open();
  const issue=await lease(310);
  const requested=await cancel(c.caseId);
  assert.equal(requested.status,'cancelling');
  assert.deepEqual(await cancel(c.caseId),requested);
  assert.deepEqual(await lease(310),{status:'idle'});
  assert.equal((await report(issue,'issued')).phase,'cancel');
  const cancellation=await lease(311);
  assert.equal(cancellation.phase,'cancel');
  assert.equal((await report(cancellation,'completed')).phase,'revoke');
  await expire();
  await rows("update institutional_memberships set status='ended' where id=$1",id(26));
  await assert.rejects(status(),denied);
  const revoke=await lease(312);
  assert.equal(revoke.phase,'revoke');
  await assert.rejects(report(revoke,'notified'),/recovery_conflict/);
  assert.equal((await report(revoke,'retry')).status,'securing');
  assert.deepEqual(await lease(313),{status:'idle'});
  await due();
  assert.equal((await report(await lease(314),'revoked')).status,'notifying');
  const notice=await lease(315);
  assert.equal(notice.phase,'notify');
  const ack=await report(notice,'unavailable');
  assert.equal(ack.status,'completed');
  assert.equal(ack.notice,'unavailable');
  assert.equal(ack.caseId,c.caseId);
  assert.equal(ack.phase,'done');
  assert.deepEqual(await report(notice,'unavailable'),ack);
  assert.equal((await audit()).filter(a=>a.event==='recovery_cancel_requested').length,1);
  assert.deepEqual(await lease(316),{status:'idle'});
});

for(const [label,change] of [
  ['student suspension',"update profiles set account_status='suspended' where id='"+id(16)+"'"],
  ['student transfer',"update institutional_memberships set status='ended' where id='"+id(26)+"'"],
  ['administrator departure',"update institutional_memberships set status='ended' where id='"+id(21)+"'"],
  ['school disabled',"update private.school_year_context set enabled=false where school_id='"+id(1)+"'"]
])test('a fresh lease requires cancellation after '+label,async()=>{
  const c=await open();
  await report(await lease(321),'issued');
  assert.equal(await eligible(c.caseId),true);
  await db.exec(change);
  assert.equal(await eligible(c.caseId),false);
  const job=await lease(322);
  assert.equal(job.phase,'cancel');
  assert.equal((await report(job,'cancelled')).status,'cancelled');
  assert.deepEqual(await lease(323),{status:'idle'});
});
