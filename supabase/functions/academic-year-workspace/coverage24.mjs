// Internal, after authorization and evidence validation. One school, year and
// release per call. No snapshots, answers or private identifiers leave here.
// Metric definitions and limits: docs/sprint-24-coverage-20261214.md.
const LIMIT=20;
const MIN_CELL=5;
const MIN_RESPONDENTS=10;
const compare=(a,b)=>a===b?0:a<b?-1:1;
const byCount=(a,b)=>b.learners-a.learners;
const byId=rows=>new Map(rows.map(row=>[row.id,row]));
const small=n=>n>0&&n<MIN_CELL;
function get(map,key,create){
  if(!map.has(key))map.set(key,create());
  return map.get(key);
}
const set=()=>new Set();
const map=()=>new Map();
const list=()=>[];
// PostgreSQL serializes up to six fractional digits. Date.parse drops the
// last three, so retain them when choosing the first answer and latest pair.
function micros(iso){
  const tail=iso.match(/\.\d{3}(\d{1,3})/)?.[1]??'';
  return Date.parse(iso)*1000+Number(tail.padEnd(3,'0'));
}
function intersect(a,b){
  if(a.size>b.size)return intersect(b,a);
  let count=0;
  for(const [learner,context] of a){
    if(!b.has(learner))continue;
    // Do not combine a previous teacher's group or an earlier model with a
    // different context. Withhold that pair rather than miscount its union.
    if(b.get(learner)!==context)return null;
    count++;
  }
  return count;
}

// Wilson score interval for a binary first answer. Classify with unrounded
// bounds so an interval crossing the threshold never triggers a review.
function quality(correct,n){
  const z=1.959963984540054,p=correct/n,k=z*z/n;
  const middle=(p+k/2)/(1+k);
  const width=z*Math.sqrt((p*(1-p)+k/4)/n)/(1+k);
  const low=Math.max(0,middle-width),high=Math.min(1,middle+width);
  return {percent:Math.round(100*p),low:Math.floor(100*low),high:Math.ceil(100*high),
    review:high<=0.35?'difficult':low>=0.95?'easy':'monitor'};
}

export function coverageMetrics(facts,collectGap,classroomNames){
  const teacher=facts.role==='teacher';
  const unit=byId(facts.units),skill=byId(facts.skills),outcome=byId(facts.outcomes);
  const enrolled=byId(facts.learners);
  const rosterSize=enrolled.size;
  const participants=new Set(facts.sessions.map(s=>s.learnerId)).size;
  const allowed=(n,...totals)=>teacher||(n>=MIN_CELL&&
    [rosterSize,participants,...totals].every(total=>total>=n&&!small(total-n)));
  const supports=(n,...totals)=>n>=2&&allowed(n,...totals);
  const result={truncated:false};
  function limit(rows){
    if(rows.length>LIMIT)result.truncated=true;
    return rows.slice(0,LIMIT);
  }

  const items=new Map(),mapped=new Set();
  for(const item of facts.items){
    const key=item.blueprintId+'|'+item.id;
    if(!items.has(key))items.set(key,{item,first:new Map()});
    if(outcome.has(item.outcomeId))mapped.add(item.outcomeId);
  }
  const units=new Map(),skills=new Map(),outcomes=new Map(),recent=new Map();
  // Process newest sessions first so a newer success can clear a prior gap.
  // The first answer for question quality is selected independently.
  const sessions=facts.sessions.map(session=>({session,time:micros(session.end)}))
    .sort((a,b)=>b.time-a.time||compare(b.session.id,a.session.id));
  const seen=new Set();
  for(const {session} of sessions){
    if(seen.has(session.id))continue;
    seen.add(session.id);
    const learner=session.learnerId,perSkill=new Map();
    for(const answer of session.answers){
      const row=items.get(session.blueprintId+'|'+answer.itemId);
      if(!row||row.item.unitId!==session.unitId||row.item.mode!==session.mode)continue;
      const {skillId,unitId,outcomeId}=row.item;
      if(unit.has(unitId))get(units,unitId,set).add(learner);
      if(skill.has(skillId))get(skills,skillId,set).add(learner);
      if(mapped.has(outcomeId))get(outcomes,outcomeId,set).add(learner);
      const time=micros(answer.at),prior=row.first.get(learner);
      // A helped first answer stays excluded even after a later unaided retry.
      if(!prior||time<prior.time||(time===prior.time&&session.id<prior.session)){
        row.first.set(learner,{time,session:session.id,hint:answer.hint,correct:answer.correct});
      }
      if(answer.hint||!skill.has(skillId))continue;
      const answers=get(perSkill,skillId,map);
      const previous=answers.get(answer.itemId);
      if(!previous||time<previous.time)answers.set(answer.itemId,{time,correct:answer.correct,misconception:answer.misconception});
    }
    for(const [skillId,answers] of perSkill){
      const pair=get(get(recent,skillId,map),learner,list);
      if(pair.length<2)pair.push({sessionId:session.id,context:session.groupId+'|'+session.modelId,answers});
    }
  }

  // If even one observed category would disclose a small school cell,
  // suppress the full observed count and unseen list as a single family.
  function observed(groups){
    for(const group of groups.values())if(!allowed(group.size))return null;
    return groups.size;
  }
  result.units={total:unit.size,observed:observed(units)};
  result.skills={total:skill.size,observed:observed(skills)};
  result.outcomes={total:outcome.size,mapped:mapped.size,observed:observed(outcomes),unmapped:[],unseen:[]};
  for(const {id,code} of outcome.values()){
    if(!mapped.has(id))result.outcomes.unmapped.push(code);
    else if(result.outcomes.observed!==null&&!outcomes.has(id))result.outcomes.unseen.push(code);
  }
  result.outcomes.unmapped=limit(result.outcomes.unmapped.sort());
  result.outcomes.unseen=limit(result.outcomes.unseen.sort());

  const questions=[];
  for(const {item,first} of items.values()){
    const title=unit.get(item.unitId)?.title;
    if(!title)continue;
    let n=0,correct=0;
    for(const answer of first.values()){
      if(answer.hint)continue;
      n++;
      if(answer.correct)correct++;
    }
    const visible=allowed(n,first.size)&&(teacher||(!small(correct)&&!small(n-correct)));
    const values=visible&&n>=MIN_RESPONDENTS?quality(correct,n)
      :{percent:null,low:null,high:null,review:'insufficient'};
    questions.push({code:item.code,unit:title,mode:item.mode,learners:visible?n:null,...values});
  }
  // Count every question version before limiting the review queue. Only
  // published classifications contribute, so hidden cells stay hidden.
  const purposes=new Map();
  for(const q of questions){
    const summary=get(purposes,q.mode,()=>({mode:q.mode,total:0,measured:0,review:0}));
    summary.total++;
    if(q.review!=='insufficient')summary.measured++;
    if(q.review==='difficult'||q.review==='easy')summary.review++;
  }
  result.assessments=[...purposes.values()].sort((a,b)=>compare(a.mode,b.mode));
  // Base order only on publishable fields. In particular, never let private
  // frequencies determine which insufficient rows are selected.
  const priority={difficult:0,easy:0,monitor:1,insufficient:2};
  result.questions=limit(questions.sort((a,b)=>priority[a.review]-priority[b.review]||
    byCount(a,b)||compare(a.unit,b.unit)||compare(a.mode,b.mode)||compare(a.code,b.code)));

  const groups=[],patterns=[];
  for(const [skillId,learners] of recent){
    const members=new Map(),labels=new Map(),name=skill.get(skillId).name;
    let comparable=0;
    for(const [learner,pair] of learners){
      if(pair.length<2||pair[0].context!==pair[1].context)continue;
      const missed=new Set();
      let repeated=true;
      for(const {answers} of pair){
        let errors=0;
        for(const [itemId,answer] of answers){
          if(answer.correct)continue;
          errors++;
          missed.add(itemId);
          if(answer.misconception){
            const signal=get(labels,answer.misconception,()=>({people:set(),items:set()}));
            signal.people.add(learner);
            signal.items.add(itemId);
          }
        }
        if(2*errors<=answers.size)repeated=false;
      }
      comparable++;
      if(repeated&&missed.size>=2)members.set(learner,pair[0].context);
    }
    const evidence=skills.get(skillId).size;
    if(supports(members.size,comparable,evidence)){
      groups.push({skillId,skill:name,learners:members.size,members});
    }
    for(const [title,signal] of labels){
      if(signal.items.size>=2&&supports(signal.people.size,comparable,evidence)){
        patterns.push({skill:name,title,learners:signal.people.size});
      }
    }
  }
  result.misconceptions=limit(patterns.sort((a,b)=>byCount(a,b)||compare(a.skill,b.skill)||compare(a.title,b.title)));

  // Bound pairwise exploration to the groups in this report, even for a
  // release with thousands of skills. A link alone never implies a gap.
  const visible=limit(groups.sort((a,b)=>byCount(a,b)||compare(a.skill,b.skill)||compare(a.skillId,b.skillId)));
  const links=new Set(facts.links.map(l=>l.sourceId+'|'+l.targetId));
  const linked=new Set(),clusters=[],prerequisites=[];
  for(let i=0;i<visible.length;i++){
    const a=visible[i];
    for(const b of visible.slice(i+1)){
      const learners=intersect(a.members,b.members);
      if(learners===null||!supports(learners,a.learners,b.learners))continue;
      if(!allowed(a.learners+b.learners-learners))continue;
      clusters.push({first:a.skill,second:b.skill,learners});
      for(const [source,target] of [[a,b],[b,a]]){
        if(!links.has(source.skillId+'|'+target.skillId))continue;
        prerequisites.push({source,target,learners});
      }
    }
  }
  result.clusters=limit(clusters.sort(byCount));
  result.prerequisites=limit(prerequisites.sort(byCount)).map(({source,target,learners})=>{
    linked.add(target.skillId);
    return {source:source.skill,target:target.skill,learners};
  });
  result.gaps=visible.map(group=>{
    const names=[];
    if(teacher&&facts.scope==='current'){
      // A new pair of completed sessions can reopen a previously dismissed
      // warning. Keep the identifiers inside the server's revision digest.
      collectGap?.({...group,sessions:id=>recent.get(group.skillId).get(id).map(row=>row.sessionId)});
      for(const id of group.members.keys()){
        const member=enrolled.get(id);
        if(member?.name&&member.groupId===facts.assignmentId)names.push(classroomNames?.get(id)??member.name);
      }
    }
    return {skill:group.skill,learners:group.learners,names:limit(names.sort()),
      reason:linked.has(group.skillId)?'check_prerequisite':'review_skill'};
  });
  return result;
}
