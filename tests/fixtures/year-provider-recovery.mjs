// Synthetic provider in a separate closure. Contact and password revisions are
// counters only. There are no addresses, links, passwords or real sessions.
// The learner receives an opaque one-use capability in their private inbox.
// The school RPC and worker see only a receipt and cannot perform this action.
export function simulatedProvider({student,school,hasContact=true,expireSessions,remainingSessions}) {
  const original={subject:student,contact:hasContact?1:null,password:1};
  const account={...original};
  const receipts=new Map(),actions=[],inbox=[],notifications=[];
  let current=null,remainingGrants=2;
  function requireValid(allowed) { if(!allowed)throw new Error('provider_internal_detail'); }

  async function accept(entry) {
    if(!await entry.eligible())return false;
    if(current!==entry || current.state!=='waiting' || Date.now()>=Date.parse(entry.expiresAt))return false;
    entry.state='completed';
    entry.changeId=crypto.randomUUID();
    entry.completedAt=new Date().toISOString();
    account.contact=2;
    account.password++;
    return true;
  }

  async function provider(command,{signal,executeBefore,eligible}) {
    const {subjectId,schoolId,caseId,action,operationId,expiresAt,changeId}=command;
    requireValid(!signal.aborted && Date.now()<Date.parse(executeBefore) && subjectId===student && schoolId===school);
    requireValid(!current || current.caseId===caseId);
    actions.push(action);
    const response={...command};
    if(operationId){
      requireValid(operationId===caseId+':'+action);
      if(receipts.has(operationId)){
        const prior=receipts.get(operationId);
        requireValid(prior.request===JSON.stringify(command));
        return {...prior.response};
      }
    }
    if(action==='issue'){
      requireValid(await eligible());
      requireValid(!signal.aborted && Date.now()<Date.parse(executeBefore) && !current && Date.now()<Date.parse(expiresAt));
      const entry={caseId,state:'waiting',expiresAt,eligible,previous:account.contact};
      current=entry;
      inbox.push(Object.freeze({complete:()=>accept(entry)}));
      Object.assign(response,{status:'issued',delivery:'subject_only',singleUse:true});
    } else if(action==='cancel'){
      if(current?.state==='completed'){
        Object.assign(response,{status:'completed',changeId:current.changeId});
      }else{
        // The provider must fence late issuance even when the original
        // delivery never arrived or a response was lost.
        current={caseId,state:'cancelled'};
        Object.assign(response,{status:'cancelled',fenced:true});
      }
    } else if(action==='inspect'){
      requireValid(current);
      if(current.state==='waiting' && Date.now()>=Date.parse(current.expiresAt))current.state='expired';
      response.status=current.state;
      if(current.state==='expired')response.fenced=true;
      if(current.state==='completed')Object.assign(response,{
        changeId:current.changeId,completedAt:current.completedAt,consumed:true,subjectConfirmed:true,
        existingSubject:account.subject===original.subject,newContactVerified:account.contact===2,
        passwordChanged:account.password>original.password,
      });
    } else {
      requireValid(current?.state==='completed' && changeId===current.changeId);
      switch(action) {
        case 'revokePreviousSessions':
          await expireSessions();
          response.status='revoked';
          break;
        case 'revokePriorGrants':
          remainingGrants=0;
          response.status='revoked';
          break;
        case 'inspectRevocation':
          Object.assign(response,{status:'verified',remainingPreviousSessions:await remainingSessions(),
            remainingPriorGrants:remainingGrants});
          break;
        case 'notifyPrevious':
          requireValid(remainingGrants===0 && (await remainingSessions())===0);
          response.destination='previous_contact';
          if(current.previous===null){
            Object.assign(response,{status:'unavailable',reason:'no_previous_contact'});
          }else{
            notifications.push(current.previous);
            response.status='notified';
          }
          break;
        default: throw new Error('unexpected_action');
      }
    }
    if(operationId)receipts.set(operationId,{request:JSON.stringify(command),response:{...response}});
    return response;
  }
  return {
    provider,
    studentInbox:inbox,
    actions,notifications,
    versions:()=>({...account,remainingGrants}),
  };
}
