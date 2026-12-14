// Internal worker. Only the DB can select a case. The trusted provider owns the
// student interaction, prior contact snapshot, identity change and delivery.
// Neither caller input nor a route can choose an account or a destination.
const uuid = v => typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const timestamp = value => typeof value==='string' ? Date.parse(value) : NaN;
// Match the hard ceilings in 12-recovery.sql. Out-of-sync clocks should
// delay work and fail closed, never lengthen a case or provider action.
const maxLease=30000,maxCase=600000;
const phases = new Set(['issue','verify','cancel','revoke','notify']);
const requireEvidence = ok => { if(!ok) throw new Error('recovery_evidence_unavailable'); };

// A lease or a report may already have committed when the response is lost.
// Reuse the SQL request identifier, never repeat an external action here.
async function request(rpc,name,args,validate) {
  for(let n=0;n<2;n++){
    try {
      const response=await rpc(name,{...args});
      if(!response?.error && validate(response?.data))return response.data;
    } catch { /* No transport or provider details leave this boundary. */ }
  }
  return null;
}

function liveLease(row,key) {
  if(row?.status==='idle')return true;
  const ttl=timestamp(row?.leaseUntil)-Date.now();
  const expiry=timestamp(row?.expiresAt)-Date.now();
  return row?.status==='leased' && row.requestId===key &&
    [row.caseId,row.studentId,row.schoolId].every(uuid) && phases.has(row.phase) &&
    ttl>0 && ttl<=maxLease && Number.isFinite(expiry) && expiry<=maxCase &&
    (row.phase!=='issue' || expiry>0);
}

// A trusted provider can reconstruct this check on restart using its own
// stored binding. Passing the check confers no right to choose a learner.
export async function isYearRecoveryEligible(rpc,binding) {
  const {caseId,schoolId,subjectId}=binding??{};
  if(![caseId,schoolId,subjectId].every(uuid))return false;
  try {
    const result=await rpc('service_recovery_eligible_185',{
      p_case:caseId,p_school:schoolId,p_student:subjectId,
    });
    return !result?.error && result?.data===true;
  } catch { return false; }
}

async function execute(lease,provider,signal,rpc) {
  const {caseId,schoolId,studentId:subjectId,phase,expiresAt}=lease;
  const scope={caseId,schoolId,subjectId};
  // Allow time for the SQL receipt. Every provider write must also enforce
  // this deadline on its side and serialize against a cancellation tombstone.
  const until=timestamp(lease.leaseUntil)-1000;
  async function send(action,changeId) {
    const read=action==='inspect' || action==='inspectRevocation';
    const command={...scope,action};
    if(action==='issue')command.expiresAt=expiresAt;
    if(changeId)command.changeId=changeId;
    if(!read)command.operationId=caseId+':'+action;
    const deadline=action==='issue'?Math.min(until,timestamp(expiresAt)):until;
    const remaining=deadline-Date.now();
    requireEvidence(remaining>0 && !signal?.aborted);
    const controller=new AbortController();
    const stop=()=>controller.abort();
    const timer=setTimeout(stop,remaining);
    signal?.addEventListener('abort',stop,{once:true});
    let receipt;
    try {
      const stopped=new Promise((_,reject)=>controller.signal.addEventListener('abort',
        ()=>reject(new Error('expired_operation')),{once:true}));
      receipt=await Promise.race([stopped,provider(Object.freeze(command),{
        signal:controller.signal,executeBefore:new Date(deadline).toISOString(),
        // A private capability for the provider bridge only. Check at delivery
        // and at final confirmation. Never send this callback to a browser.
        ...(action==='issue'?{eligible:()=>isYearRecoveryEligible(rpc,scope)}:{}),
      })]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
    }
    requireEvidence(!controller.signal.aborted && Date.now()<deadline &&
      receipt?.caseId===caseId && receipt.schoolId===schoolId && receipt.subjectId===subjectId &&
      receipt.action===action && (read || receipt.operationId===command.operationId) &&
      (!changeId || receipt.changeId===changeId));
    return receipt;
  }

  if(phase==='issue'){
    requireEvidence(await isYearRecoveryEligible(rpc,scope));
    const result=await send('issue');
    requireEvidence(result.status==='issued' && result.delivery==='subject_only' && result.singleUse===true &&
      timestamp(result.expiresAt)===timestamp(expiresAt));
    return 'issued';
  }
  let cancelledAfterChange;
  if(phase==='cancel'){
    // The provider atomically cancels even a not-yet-issued case. If the
    // student already completed the change, finish its revocation instead.
    const result=await send('cancel');
    if(result.status==='cancelled' && result.fenced===true)return 'cancelled';
    requireEvidence(result.status==='completed' && uuid(result.changeId));
    cancelledAfterChange=result.changeId;
  }
  const change=await send('inspect');
  if(phase==='verify' && change.status==='waiting')return 'waiting';
  if(phase==='verify' && change.status==='expired' && change.fenced===true)return 'expired';
  const completed=timestamp(change.completedAt);
  requireEvidence(change.status==='completed' && uuid(change.changeId) &&
    (!cancelledAfterChange || cancelledAfterChange===change.changeId) &&
    change.existingSubject===true && change.subjectConfirmed===true && change.consumed===true &&
    change.newContactVerified===true && change.passwordChanged===true &&
    completed>=timestamp(expiresAt)-maxCase && completed<timestamp(expiresAt) && completed<=Date.now());
  if(phase==='verify' || phase==='cancel')return 'completed';

  const {changeId}=change;
  if(phase==='revoke'){
    // Each operation is durable and scoped to this specific change. On retry,
    // keep later sessions intact, including those opened during an outage.
    for(const action of ['revokePreviousSessions','revokePriorGrants']){
      const result=await send(action,changeId);
      requireEvidence(result.status==='revoked');
    }
  }
  const audit=await send('inspectRevocation',changeId);
  requireEvidence(audit.status==='verified' && audit.remainingPreviousSessions===0 && audit.remainingPriorGrants===0);
  if(phase==='revoke')return 'revoked';

  const notice=await send('notifyPrevious',changeId);
  requireEvidence(notice.destination==='previous_contact');
  if(notice.status==='notified')return 'notified';
  // A transient delivery error must not silently suppress the notification.
  requireEvidence(notice.status==='unavailable' && ['no_previous_contact','undeliverable'].includes(notice.reason));
  return 'unavailable';
}

function validReport(row,lease,outcome) {
  if(row?.caseId!==lease.caseId || timestamp(row.expiresAt)!==timestamp(lease.expiresAt))return false;
  // An expiry or staff cancellation may have arrived during the provider call.
  if(row.phase==='cancel' && ['issue','verify'].includes(lease.phase) &&
    ['retry','waiting','issued','expired'].includes(outcome))return true;
  if(outcome==='retry')return row.phase===lease.phase;
  if(outcome==='issued'||outcome==='waiting')return row.phase==='verify';
  if(outcome==='completed')return row.phase==='revoke';
  if(outcome==='revoked')return row.phase==='notify';
  if(outcome==='cancelled')return row.phase==='done' && row.status==='cancelled';
  return ['notified','unavailable'].includes(outcome) && row.phase==='done' &&
    row.status==='completed' && row.notice===outcome;
}

// Run periodically from a trusted server. Each RPC is a separate transaction.
// Return aggregate counts only. Never pass exception text, handoff data, account
// IDs, case IDs, addresses or credentials into external telemetry.
export async function runYearRecovery(rpc,provider,{maxSteps=8,signal}={}) {
  if(!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>20||typeof rpc!=='function'||typeof provider!=='function')
    throw new RangeError('invalid_year_recovery_configuration');
  const totals={steps:0,waiting:0,retries:0};
  for(let n=0;n<maxSteps;n++){
    if(signal?.aborted)return {...totals,status:'stopped'};
    const key=crypto.randomUUID();
    const lease=await request(rpc,'service_lease_recovery_185',{p_request:key},row=>liveLease(row,key));
    if(!lease)return {...totals,status:'uncertain'};
    if(lease.status==='idle')return {...totals,status:'idle'};
    let outcome='retry';
    try { outcome=await execute(lease,provider,signal,rpc); }
    catch { /* Retry through the durable queue, even after an unknown write result. */ }
    const report=await request(rpc,'service_report_recovery_185',{
      p_case:lease.caseId,p_request:key,p_phase:lease.phase,p_outcome:outcome,p_subject:lease.studentId,
    },row=>validReport(row,lease,outcome));
    if(!report)return {...totals,status:'uncertain'};
    totals.steps++;
    if(outcome==='waiting')totals.waiting++;
    if(outcome==='retry'){
      totals.retries++;
      return {...totals,status:signal?.aborted?'stopped':'retry'};
    }
  }
  return {...totals,status:'bounded'};
}
