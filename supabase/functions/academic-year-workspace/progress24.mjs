// Sprint 24, local descriptive metrics. The caller validates one authorized
// release/year and evidence provenance before entering this pure projection.
// No response, learner identifier or per-person result crosses this boundary.
// Definitions and limits in docs/sprint-24-progress-20261214.md.
const DAY=86400000, MIN_LEARNERS=5, MAX_GAP=120000;
const day=time=>Math.floor(time/DAY);
const round=value=>Math.round(value*10)/10;
const percent=(n,d)=>round(100*n/d);
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
const key=(a,b)=>a+':'+b;
const distinct=(rows,get)=>new Set(rows.map(get)).size;
const emptyMeasures=()=>({baseline:null,growth:null,mastery:null});
const emptyProgress=enrolled=>({
  enrolled,active:null,completed:null,answers:null,activeSeconds:null,timedAnswers:null,
  retention:null,trend:[],rapidReviews:null,...emptyMeasures(),byUnit:[],truncated:false,
});

// Replays are idempotent. Conflicting records for one evidence identity make
// the entire result unreliable, even if only the second copy is malformed.
function unique(rows,identity){
  const index=new Map();
  for(const row of rows){
    const id=identity(row);
    if(index.has(id)&&JSON.stringify(row)!==JSON.stringify(index.get(id)))throw Error('analytics_evidence_conflict');
    index.set(id,row);
  }
  return index;
}

const safeCell=n=>n===0||n>=MIN_LEARNERS;
const safeSplit=(n,total)=>safeCell(n)&&safeCell(total-n);
// A mean can be just as revealing as a pass count when only a few
// learners contributed any successes, or only a few made any mistakes.
const safeRates=values=>safeSplit(values.filter(x=>x>0).length,values.length)&&
  safeSplit(values.filter(x=>x<1).length,values.length);

function monday(time){
  const utc=day(time);
  return new Date((utc-(new Date(time).getUTCDay()+6)%7)*DAY).toISOString().slice(0,10);
}

// Count response intervals once, even across sessions running in parallel.
function unionMs(intervals){
  let total=0,last=-Infinity;
  for(const [start,end] of intervals.sort((a,b)=>a[0]-b[0])){
    total+=Math.max(0,end-Math.max(last,start));
    last=Math.max(last,end);
  }
  return total;
}

function participation(sessions,active,school){
  const people=new Map(),weeks=new Map();
  let latest=-Infinity;
  for(const session of sessions){
    const {learnerId:id,end,start,answers,mode}=session;
    latest=Math.max(latest,day(end));
    const week=monday(end);
    if(!weeks.has(week))weeks.set(week,{active:new Set(),completed:0});
    const bucket=weeks.get(week);
    bucket.active.add(id);
    bucket.completed++;
    if(!people.has(id))people.set(id,{days:[],intervals:[],answers:0,assessed:0,assessments:0,fast:0,fastSessions:0});
    const learner=people.get(id);
    learner.days.push(day(end));
    learner.answers+=answers.length;
    let previous=start,fastSession=false,measuredAssessment=false;
    for(const [i,answer] of answers.entries()){
      const {at,ms}=answer, elapsed=at-previous;
      previous=at;
      if(!Number.isSafeInteger(ms)||ms<=0||ms>MAX_GAP||elapsed<=0||elapsed>MAX_GAP||
         answers[i+1]?.at===at)continue;
      learner.intervals.push([at-Math.min(ms,elapsed),at]);
      if((mode==='diagnostic'||mode==='mastery_check')&&answer.hint===false){
        learner.assessed++;
        measuredAssessment=true;
        if(ms<1000&&elapsed<1000){
          learner.fast++;
          fastSession=true;
        }
      }
    }
    if(measuredAssessment)learner.assessments++;
    if(fastSession)learner.fastSessions++;
  }

  let eligible=0,returned=0,totalMs=0,timedAnswers=0,answers=0,respondents=0,timed=0,
    incomplete=0,rapidEligible=0,rapid=0;
  for(const person of people.values()){
    const first=Math.min(...person.days);
    if(first+28<=latest){
      eligible++;
      if(person.days.some(d=>d-first>=7&&d-first<=28))returned++;
    }
    answers+=person.answers;
    if(person.answers)respondents++;
    timedAnswers+=person.intervals.length;
    if(person.intervals.length)timed++;
    if(person.intervals.length<person.answers)incomplete++;
    totalMs+=unionMs(person.intervals);
    if(person.assessed>=5&&person.assessments>=2){
      rapidEligible++;
      if(person.fast>=5&&person.fastSessions>=2&&person.fast/person.assessed>=0.8)rapid++;
    }
  }
  const reportAnswers=!school||safeSplit(respondents,active);
  const reportTime=timed>0&&reportAnswers&&(!school||safeSplit(timed,active)&&safeSplit(incomplete,active));
  const reportReturn=eligible>=MIN_LEARNERS&&(!school||safeSplit(eligible,active)&&safeSplit(returned,eligible));
  const reportRapid=rapidEligible>0&&(!school||safeSplit(rapidEligible,active)&&safeSplit(rapid,rapidEligible));
  // Withhold the series together. A single omitted week could be recovered
  // by subtracting the published weeks from the total completion count.
  const trend=[...weeks].sort(([a],[b])=>a.localeCompare(b))
    .map(([week,w])=>({week,active:w.active.size,completed:w.completed}));
  return {
    answers:reportAnswers?answers:null,
    activeSeconds:reportTime?totalMs/1000:null,
    timedAnswers:reportTime?timedAnswers:null,
    rapidReviews:reportRapid?rapid:null,
    retention:reportReturn?{eligible,returned,percent:percent(returned,eligible)}:null,
    trend:school&&trend.some(w=>!safeSplit(w.active,active))?[]:trend,
  };
}

// 95% Wilson score interval for a single latest verified check per learner.
// This describes the observed pass proportion, not individual competence.
function interval(passed,n){
  const z=1.959963984540054,p=passed/n;
  const center=(p+z*z/(2*n))/(1+z*z/n);
  const radius=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n);
  return {lower:round(100*Math.max(0,center-radius)),upper:round(100*Math.min(1,center+radius))};
}

// Exclude tied completions rather than choose a more favourable score.
function select(sessions,first){
  const selected=new Map();
  for(const s of sessions){
    const current=selected.get(s.learnerId);
    if(!current||(first?s.end<current.end:s.end>current.end))selected.set(s.learnerId,{end:s.end,session:s});
    else if(current.end===s.end)current.session=null;
  }
  return [...selected.values()].map(x=>x.session).filter(Boolean);
}
const stable=rows=>distinct(rows,s=>key(s.modelId,s.blueprintId))===1;
const unhinted=a=>a.hint===false;
const accuracy=answers=>answers.filter(a=>a.correct).length/answers.length;

function pair(diagnostic,check){
  if(!check||check.modelId!==diagnostic.modelId||check.groupId!==diagnostic.groupId||
     check.start<diagnostic.end+7*DAY)return null;
  const before=diagnostic.answers.filter(unhinted),after=check.answers.filter(unhinted);
  const prior=new Set(before.map(a=>a.itemId)),later=new Set(after.map(a=>a.itemId));
  const skills=new Map();
  for(const a of before){
    if(later.has(a.itemId))continue;
    if(!skills.has(a.skillId))skills.set(a.skillId,[[],[]]);
    skills.get(a.skillId)[0].push(a);
  }
  for(const a of after)if(!prior.has(a.itemId))skills.get(a.skillId)?.[1].push(a);
  const matched=[...skills.values()].filter(([a,b])=>a.length>=2&&b.length>=2);
  if(!matched.length)return null;
  return {before:mean(matched.map(([a])=>accuracy(a))),after:mean(matched.map(([,b])=>accuracy(b)))};
}

function measures(rows,active,school){
  const out=emptyMeasures();
  const disclose=n=>n>=MIN_LEARNERS&&(!school||safeSplit(n,active));
  const diagnostics=select(rows.filter(s=>s.mode==='diagnostic'),true)
    .filter(s=>s.answers.filter(unhinted).length>=2);
  const checks=select(rows.filter(s=>s.mode==='mastery_check'&&typeof s.passed==='boolean'),false);
  if(disclose(diagnostics.length)&&stable(diagnostics)){
    const rates=diagnostics.map(s=>accuracy(s.answers.filter(unhinted)));
    if(!school||safeRates(rates))out.baseline={learners:rates.length,percent:round(100*mean(rates))};
  }
  if(disclose(checks.length)&&stable(checks)){
    const passed=checks.filter(s=>s.passed).length,learners=checks.length;
    if(!school||safeSplit(passed,learners))out.mastery={learners,passed,percent:percent(passed,learners),...interval(passed,learners)};
  }
  if(out.baseline&&stable(checks)){
    const latest=new Map(checks.map(s=>[s.learnerId,s]));
    const pairs=diagnostics.map(d=>pair(d,latest.get(d.learnerId))).filter(Boolean);
    const comparable=!school||(
      safeSplit(pairs.length,diagnostics.length)&&safeSplit(pairs.length,checks.length)&&
      safeRates(pairs.map(p=>p.before))&&safeRates(pairs.map(p=>p.after))&&
      safeSplit(pairs.filter(p=>p.after>p.before).length,pairs.length)&&
      safeSplit(pairs.filter(p=>p.after<p.before).length,pairs.length));
    if(disclose(pairs.length)&&comparable){
      const baselinePercent=round(100*mean(pairs.map(p=>p.before)));
      const followupPercent=round(100*mean(pairs.map(p=>p.after)));
      out.growth={learners:pairs.length,baselinePercent,followupPercent,changePoints:round(followupPercent-baselinePercent)};
    }
  }
  return out;
}

export function progressMetrics(facts){
  const school=facts.role==='school_admin';
  if(!school&&facts.role!=='teacher')throw Error('analytics_unavailable');
  const roster=new Set(facts.learners.map(l=>key(l.groupId,l.id)));
  const enrolled=distinct(facts.learners,l=>l.id);
  if(school&&enrolled<MIN_LEARNERS)return emptyProgress(null);
  const items=unique(facts.items,item=>key(item.blueprintId,item.id));
  const units=new Map(facts.units.map(u=>[u.id,u.title]));
  const sessions=[],observed=new Map();
  for(const s of unique(facts.sessions,x=>x.id).values()){
    const start=Date.parse(s.start),end=Date.parse(s.end);
    if(!(end>=start)||!roster.has(key(s.groupId,s.learnerId))||!units.has(s.unitId)||
       (!school&&s.groupId!==facts.assignmentId))throw Error('analytics_evidence_conflict');
    const answers=[];
    for(const a of unique(s.answers,x=>x.itemId).values()){
      const item=items.get(key(s.blueprintId,a.itemId)),at=Date.parse(a.at);
      if(!item||item.mode!==s.mode||item.unitId!==s.unitId||!(at>=start&&at<=end)||typeof a.correct!=='boolean')
        throw Error('analytics_evidence_conflict');
      answers.push({...a,at,skillId:item.skillId});
    }
    const session={...s,start,end,answers:answers.sort((a,b)=>a.at-b.at)};
    sessions.push(session);
    if(!observed.has(s.unitId))observed.set(s.unitId,[]);
    observed.get(s.unitId).push(session);
  }
  const active=distinct(sessions,s=>s.learnerId);
  if(school&&(!active||!safeSplit(active,enrolled)))return emptyProgress(enrolled);
  const report={...emptyProgress(enrolled),active,completed:sessions.length,...participation(sessions,active,school)};
  if(observed.size===1)return {...report,...measures(sessions,active,school)};
  if(school&&[...observed.values()].some(rows=>!safeSplit(distinct(rows,s=>s.learnerId),active)))return report;
  for(const [id,title] of units){
    const rows=observed.get(id);
    if(!rows)continue;
    if(report.byUnit.length===20){report.truncated=true;break;}
    report.byUnit.push({title,...measures(rows,active,school)});
  }
  return report;
}
