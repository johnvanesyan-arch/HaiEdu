// A school may compare first checks on ONE instrument, never ranked pupils,
// teachers or schools. Reject overlap and incomplete participation, including
// when a qualifying subset could otherwise be picked after looking at scores.
export function schoolBenchmark(facts){
  if(facts.role!=='school_admin'||facts.scope!=='current')return null;
  const assignments=new Map(), roster=new Map();
  for(const learner of facts.learners){
    if(roster.has(learner.id))return null;
    roster.set(learner.id,learner.groupId);
    if(!assignments.has(learner.groupId))assignments.set(learner.groupId,{n:0,passed:0});
  }
  if(assignments.size<3)return null;
  const first=new Map();
  let instrument;
  for(const session of facts.sessions){
    if(session.mode!=='mastery_check')continue;
    if(session.passed===null||roster.get(session.learnerId)!==session.groupId)return null;
    const key=[session.modelId,session.unitId,session.blueprintId].join('/');
    if(instrument&&instrument!==key)return null;
    instrument=key;
    const prior=first.get(session.learnerId);
    if(!prior||Date.parse(session.end)<Date.parse(prior.end))first.set(session.learnerId,session);
    else if(Date.parse(session.end)===Date.parse(prior.end))return null;
  }
  if(first.size!==roster.size)return null;
  let earliest=Infinity,latest=-Infinity;
  for(const session of first.values()){
    const row=assignments.get(session.groupId);
    row.n++;
    if(session.passed)row.passed++;
    earliest=Math.min(earliest,Date.parse(session.end));
    latest=Math.max(latest,Date.parse(session.end));
  }
  if(latest-earliest>28*86400000)return null;
  // Require a 95% Wilson interval at most 30 points wide for EVERY group.
  const rates=[];
  for(const {n,passed} of assignments.values()){
    if(n<30||passed<5||n-passed<5)return null;
    const p=passed/n,z=1.96;
    const width=2*z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n);
    if(width>.30)return null;
    rates.push(p*100);
  }
  // Round the envelope outwards. Never return a class identifier or a rank.
  return {groups:assignments.size,lower:Math.floor(Math.min(...rates)/10)*10,upper:Math.ceil(Math.max(...rates)/10)*10};
}
