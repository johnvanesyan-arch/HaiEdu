// Real SQL lease/report transactions with synthetic identities and an in-memory
// provider. No hosted connections, secrets, messages or real handoff mechanisms.
import test from 'node:test';
import assert from 'node:assert/strict';
import {installYearBackend,yearEdge,endpoint} from './fixtures/year-edge.mjs';
import {id} from './fixtures/year-lifecycle-db.mjs';
import {serviceRpc,yearBrowserBackend} from './fixtures/year-browser-backend.mjs';
import {simulatedProvider} from './fixtures/year-provider-recovery.mjs';
import {runYearRecovery,isYearRecoveryEligible} from '../supabase/releases/sprint-18-5/year-recovery.mjs';

const subject={schoolId:id(1),studentId:id(16)};
const leaseName='service_lease_recovery_185', reportName='service_report_recovery_185';

async function setup(t,{hasContact=true}={}) {
  const school=await yearBrowserBackend();
  t.after(()=>school.close());
  const db=school.db;
  await installYearBackend(db);
  const rows=async(text,...args)=>(await db.query(text,args)).rows;
  await rows("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal1')",id(216),id(16));
  await rows(`insert into learning_sessions(id,student_id,school_id,academic_year_id,mode,status,completed_at)
    values ($1,$2,$3,$4,'practice','completed',clock_timestamp())`,...[310,16,1,31].map(id));
  const valid=async(student,session)=>(await rows(
    'select public.service_validate_active_session($1,$2) ok',id(student),id(session)))[0].ok;
  const original=async()=>{
    const evidence={};
    for(const table of ['auth.users','profiles','institutional_memberships','private.school_placements',
      'institutional_class_enrollments','teacher_assignments','learning_sessions']){
      evidence[table]=await rows('select * from '+table+' order by id');
      assert.ok(evidence[table].length>0);
    }
    return evidence;
  };
  // The fixture alone can edit synthetic provider records. The worker can
  // access only the two service RPCs and purpose-specific provider actions.
  const vault=simulatedProvider({
    student:id(16),school:id(1),hasContact,
    expireSessions:()=>rows(`update auth.sessions set not_after=clock_timestamp()
      where user_id=$1 and id in ($2,$3) and not_after is null`,id(16),id(116),id(216)),
    remainingSessions:async()=>Number(await valid(16,116))+Number(await valid(16,216)),
  });
  const rpc=serviceRpc(db);
  const admin=yearEdge(db,11);
  const invoke=async(action,args={})=>{
    const {status,body}=await admin.post(endpoint,{action,...subject,...args});
    assert.equal(status,200);
    assert.deepEqual(Object.keys(body.data).sort(),['caseId','expiresAt','notice','status']);
    assert.deepEqual(admin.messages,[]);
    return body.data;
  };
  const open=await invoke('openRecovery',{requestId:id(900),verificationConfirmed:true});
  assert.equal(open.status,'pending');
  const status=()=>invoke('recoveryStatus');
  const cancel=()=>invoke('cancelRecovery',{caseId:open.caseId});
  const ready=()=>rows('update private.recovery_cases_185 set next_attempt_at=clock_timestamp() where id=$1',open.caseId);
  const audits=()=>rows("select event,details from private.progression_audit where event like 'recovery_%' order by created_at,id");
  const run=(maxSteps=8,provider=vault.provider,workerRpc=rpc)=>runYearRecovery(workerRpc,provider,{maxSteps});
  return {rows,valid,original,vault,rpc,open,status,cancel,ready,audits,run,admin,edge:n=>yearEdge(db,n)};
}

test('the verified subject alone completes once, with the same account, assignments, enrollment and work',async t=>{
  const {rows,valid,original,vault,status,ready,audits,run,open,admin,edge}=await setup(t);
  const before=await original();
  for(const action of ['leaseRecovery','reportRecovery','recoveryEligible']){
    assert.equal((await admin.post(endpoint,{action,...subject})).status,400);
  }
  for(const who of [12,13,16]){
    assert.equal((await edge(who).post(endpoint,{action:'recoveryStatus',...subject})).status,403);
  }
  const progress=await run();
  assert.deepEqual(progress,{status:'idle',steps:2,waiting:1,retries:0});
  assert.deepEqual(await status(),{...open,status:'issued'});
  assert.equal(vault.studentInbox.length,1);
  const results=await Promise.all([vault.studentInbox[0].complete(),vault.studentInbox[0].complete()]);
  assert.deepEqual(results.sort(),[false,true]);
  assert.equal(await valid(16,116),true);
  assert.equal(await valid(16,216),true);
  await rows("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal1')",id(316),id(16));
  await ready();
  assert.deepEqual(await run(),{status:'idle',steps:3,waiting:0,retries:0});
  assert.deepEqual(await status(),{...open,status:'completed',notice:'notified'});
  assert.deepEqual(vault.versions(),{subject:id(16),contact:2,password:2,remainingGrants:0});
  assert.deepEqual(vault.notifications,[1]);
  assert.equal(await valid(16,116),false);
  assert.equal(await valid(16,216),false);
  assert.equal(await valid(16,316),true);
  assert.equal(await valid(19,119),true);
  assert.deepEqual(await original(),before);
  assert.equal((await run()).steps,0);
  const events=await audits();
  assert.deepEqual(events.map(row=>row.details.outcome??row.event),
    ['recovery_opened','issued','completed','revoked','notified']);
  assert.doesNotMatch(JSON.stringify([progress,events,await status()]),/password|contact|operationId|provider_internal|changeId/i);
});

test('lost leases and reports replay the same SQL request, unknown provider delivery never duplicates a handoff',async t=>{
  const {vault,rows,run,rpc,ready,status,cancel}=await setup(t);
  const attempts=[];
  let loseLease=true;
  const disconnect=async(name,args)=>{
    if([reportName,leaseName].includes(name))attempts.push({name,args});
    if(name===reportName)throw new Error('transport_internal_detail');
    const reply=await rpc(name,args);
    if(loseLease){loseLease=false;throw new Error('transport_internal_detail');}
    return reply;
  };
  assert.deepEqual(await run(1,vault.provider,disconnect),{status:'uncertain',steps:0,waiting:0,retries:0});
  assert.deepEqual(attempts.map(x=>x.name),[leaseName,leaseName,reportName,reportName]);
  assert.deepEqual(attempts[0],attempts[1]);
  assert.deepEqual(attempts[2],attempts[3]);
  assert.equal((await run()).steps,0);
  await rows("update private.recovery_cases_185 set lease_until=clock_timestamp()-interval '1 second'");
  const lost=async(...args)=>{
    await vault.provider(...args);
    throw new Error('provider_internal_detail');
  };
  assert.deepEqual(await run(1,lost),{status:'retry',steps:1,waiting:0,retries:1});
  await ready();
  const reports=[];
  const loseReport=async(name,args)=>{
    const response=await rpc(name,args);
    if(name===reportName){
      reports.push([args,response.data]);
      if(reports.length===1)throw new Error('lost_report');
    }
    return response;
  };
  assert.equal((await run(1,vault.provider,loseReport)).status,'bounded');
  assert.equal(reports.length,2);
  assert.deepEqual(reports[0],reports[1]);
  assert.equal(vault.studentInbox.length,1);
  assert.equal((await status()).status,'issued');
  assert.equal((await cancel()).status,'cancelling');
  assert.equal(await vault.studentInbox[0].complete(),false);
  assert.equal((await run()).steps,1);
  assert.equal((await status()).status,'cancelled');
  assert.equal(await vault.studentInbox[0].complete(),false);
  assert.equal(vault.versions().password,1);
  assert.deepEqual(vault.notifications,[]);
});

test('partial revocation and notice failures require readback and idempotent delivery to the original contact',async t=>{
  const {run,vault,valid,status,ready}=await setup(t);
  await run(1);
  assert.equal(await vault.studentInbox[0].complete(),true);
  await run(1);
  assert.equal((await status()).status,'securing');
  const retry=async handler=>{
    const result=await run(1,handler);
    assert.deepEqual(result,{status:'retry',steps:1,waiting:0,retries:1});
    assert.equal((await run()).steps,0);
    await ready();
  };
  await retry(async(command,ctx)=>{
    if(command.action==='revokePriorGrants')throw Error('provider_internal_detail');
    return vault.provider(command,ctx);
  });
  assert.equal(await valid(16,116),false);
  assert.equal(vault.versions().remainingGrants,2);
  await retry(async(command,ctx)=>{
    const result=await vault.provider(command,ctx);
    if(command.action==='inspectRevocation')result.remainingPriorGrants=1;
    return result;
  });
  assert.equal((await status()).status,'securing');
  assert.deepEqual(vault.notifications,[]);
  await run(1);
  assert.equal((await status()).status,'notifying');
  await retry(async(command,ctx)=>{
    if(command.action==='notifyPrevious')return {...command,status:'unavailable',reason:'timeout',destination:'previous_contact'};
    return vault.provider(command,ctx);
  });
  assert.deepEqual(vault.notifications,[]);
  await retry(async(command,ctx)=>{
    const result=await vault.provider(command,ctx);
    if(command.action==='notifyPrevious')throw new Error('notice_receipt_lost');
    return result;
  });
  assert.deepEqual(vault.notifications,[1]);
  await run();
  assert.equal((await status()).notice,'notified');
  assert.deepEqual(vault.notifications,[1]);
});

test('cancellation after the learner completed cannot suppress revocation, even without a previous contact',async t=>{
  const {run,vault,valid,status,cancel}=await setup(t,{hasContact:false});
  await run(1);
  assert.equal(await vault.studentInbox[0].complete(),true);
  await cancel();
  assert.equal((await run()).steps,3);
  assert.equal((await status()).status,'completed');
  assert.equal((await status()).notice,'unavailable');
  assert.equal(await valid(16,116),false);
  assert.equal(vault.versions().remainingGrants,0);
  assert.deepEqual(vault.notifications,[]);
});

test('an expired case with no delivered handoff is fenced before issuance',async t=>{
  const {rows,run,vault,status}=await setup(t);
  await rows("update private.recovery_cases_185 set expires_at=clock_timestamp()-interval '1 second'");
  assert.equal((await run()).steps,1);
  assert.equal((await status()).status,'cancelled');
  assert.deepEqual(vault.actions,['cancel']);
  assert.equal(vault.studentInbox.length,0);
});

test('incomplete, foreign and ambiguous receipts never advance a case or reveal provider diagnostics',async t=>{
  const {run,vault,ready,valid,status}=await setup(t);
  const rejectAck=async(action,changes)=>{
    const result=await run(1,async(command,ctx)=>{
      const actual=await vault.provider(command,ctx);
      return command.action===action?{...actual,...changes,details:'provider_internal_detail'}:actual;
    });
    assert.deepEqual(result,{status:'retry',steps:1,waiting:0,retries:1});
    await ready();
  };
  for(const changes of [{delivery:'staff'},{singleUse:false},{schoolId:id(2)},{operationId:'unknown'}]){
    await rejectAck('issue',changes);
    assert.equal((await status()).status,'pending');
  }
  await run(1);
  assert.equal(vault.studentInbox.length,1);
  assert.equal(await vault.studentInbox[0].complete(),true);
  for(const changes of [{subjectId:id(17)},{caseId:id(199)},{existingSubject:false},{subjectConfirmed:false},
    {passwordChanged:false},{consumed:false},{newContactVerified:false},{completedAt:'invalid'},{completedAt:'2001-01-01T00:00:00Z'}]){
    await rejectAck('inspect',changes);
    assert.equal((await status()).status,'issued');
    assert.equal(await valid(16,116),true);
  }
  await run();
  assert.equal((await status()).status,'completed');
  assert.equal(vault.versions().password,2);
});

test('worker is bounded, abortable and refuses unrecognized or expired leases',async()=>{
  for(const maxSteps of [0,21,1.5,null]){
    await assert.rejects(runYearRecovery(assert.fail,assert.fail,{maxSteps}),/invalid_year_recovery_configuration/);
  }
  const signal=AbortSignal.abort();
  assert.equal((await runYearRecovery(assert.fail,assert.fail,{signal})).status,'stopped');
  const valid={status:'leased',phase:'issue',schoolId:id(1),studentId:id(16),caseId:id(40),
    leaseUntil:new Date(Date.now()+30000).toISOString(),expiresAt:new Date(Date.now()+600000).toISOString()};
  for(const changes of [{phase:'unknown'},{requestId:id(200)},{schoolId:null},{studentId:1},{caseId:'invalid'},
    {leaseUntil:new Date(0).toISOString()},{expiresAt:null},{expiresAt:new Date(0).toISOString()},
    {expiresAt:new Date(Date.now()+900000).toISOString()},{leaseUntil:new Date(Date.now()+60000).toISOString()}]){
    let called=false;
    const result=await runYearRecovery(async(_,args)=>({data:{...valid,requestId:args.p_request,...changes}}),
      ()=>{called=true;});
    assert.equal(result.status,'uncertain');
    assert.equal(called,false);
  }
});

test('provider rechecks the exact case at handoff and confirmation, including a changed school membership',async t=>{
  const {run,admin,vault,rpc,open,ready}=await setup(t);
  const bound={caseId:open.caseId,schoolId:id(1),subjectId:id(16)};
  assert.equal(await isYearRecoveryEligible(rpc,bound),false);
  await run(1);
  assert.equal(await isYearRecoveryEligible(rpc,bound),true);
  assert.equal(await isYearRecoveryEligible(rpc,{...bound,subjectId:id(17)}),false);
  assert.equal(await isYearRecoveryEligible(rpc,{...bound,schoolId:id(2)}),false);
  assert.equal(await isYearRecoveryEligible(async()=>{throw new Error('internal');},bound),false);
  assert.equal(await isYearRecoveryEligible(async()=>({data:'true'}),bound),false);
  const leaving={schoolId:id(1),membershipId:id(26),destination:null};
  const preview=await admin.post(endpoint,{action:'previewDeparture',...leaving});
  assert.equal(preview.status,200);
  assert.equal(preview.body.data.blocked,false);
  const decision=await admin.post(endpoint,{action:'confirmDeparture',...leaving,
    requestId:id(991),revision:preview.body.data.revision});
  assert.equal(decision.status,200);
  assert.equal(await isYearRecoveryEligible(rpc,bound),false);
  assert.equal(await vault.studentInbox[0].complete(),false);
  assert.equal(vault.versions().password,1);
  await ready();
  await run();
  assert.deepEqual(vault.actions,['issue','cancel']);
});

test('an in-flight cancellation blocks delivery and a parallel worker cannot lease duplicate work',async t=>{
  const {run,cancel,status,vault}=await setup(t);
  let arrived,release;
  const waiting=new Promise(resolve=>{arrived=resolve});
  const barrier=new Promise(resolve=>{release=resolve});
  const issuing=run(1,async(command,ctx)=>{
    arrived();
    await barrier;
    return vault.provider(command,ctx);
  });
  try{
    await Promise.race([waiting,issuing.then(()=>assert.fail('issue never reached provider'))]);
    assert.equal((await run()).steps,0);
    assert.equal((await cancel()).status,'cancelling');
  }finally{release();}
  assert.equal((await issuing).status,'retry');
  assert.equal(vault.studentInbox.length,0);
  assert.equal((await run()).steps,1);
  assert.equal((await status()).status,'cancelled');
  assert.deepEqual(vault.notifications,[]);
});

test('a provider outage before delivery and an aborted delivery both leave a recoverable case',async t=>{
  const {run,vault,status,rpc,ready}=await setup(t);
  const outage=(name,args)=>name==='service_recovery_eligible_185'
    ?Promise.reject(new Error('transport_internal_detail')):rpc(name,args);
  assert.equal((await run(1,vault.provider,outage)).status,'retry');
  assert.deepEqual(vault.actions,[]);
  await ready();
  const abort=new AbortController();
  let receivedAbort=false;
  const stalled=(_command,{signal})=>{
    abort.abort();
    receivedAbort=signal.aborted;
    return new Promise(()=>{});
  };
  assert.deepEqual(await runYearRecovery(rpc,stalled,{signal:abort.signal}),
    {status:'stopped',steps:1,waiting:0,retries:1});
  assert.equal(receivedAbort,true);
  assert.equal((await status()).status,'pending');
  assert.equal(vault.studentInbox.length,0);
  await ready();
  await run(1);
  assert.equal(vault.studentInbox.length,1);
  assert.equal((await status()).status,'issued');
});
