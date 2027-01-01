import {unitName} from './unit-names.mjs';
import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {escapeHtml as esc} from './learning-navigation.mjs';
import {teacherDate} from './teacher-dates.mjs';
import {assessmentScopeMarkup} from './assessment-reporting.mjs';

const VERSION='student-curriculum-history-v1';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const percent=v=>v===null||v===undefined||number(v)&&v<=100;
const text=v=>typeof v==='string'&&v.length<=20000;
const modes={diagnostic:uiText("learn.workspace.student-history._top_.193",undefined,learnerWorkspaceTextHy),practice:uiText("learn.workspace.student-history._top_.194",undefined,learnerWorkspaceTextHy),mastery_check:uiText("learn.workspace.student-history._top_.195",undefined,learnerWorkspaceTextHy),chapter_review:uiText("learn.workspace.student-history._top_.196",undefined,learnerWorkspaceTextHy)};
const key=item=>item.kind+':'+item.id;
const date=value=>{
 if(!value||!Number.isFinite(new Date(value).getTime()))return uiText("learn.workspace.student-history.date.197",undefined,learnerWorkspaceTextHy);
 const parts=Object.fromEntries(new Intl.DateTimeFormat('hy-AM',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value)).map(({type,value})=>[type,value]));
 return `${parts.day}.${parts.month}.${parts.year} · ${parts.hour}:${parts.minute}`;
};
// A saved session carries its unit's title as its own; a written task has its own title.
const itemTitle=item=>item.kind==='writing'?safeLabel(item.title):unitName(item.context,safeLabel(item.title));
const safeLabel=value=>text(value)&&value.trim()&&!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(value)?value:null;

export function validHistoryItem(item,filter){
 if(!object(item)||!['session','writing'].includes(item.kind)||!uuid(item.id)||!text(item.title)
   ||!(item.occurredAt===null&&item.kind==='session'&&item.context?.status==='unavailable'
     ||text(item.occurredAt)&&Number.isFinite(new Date(item.occurredAt).getTime()))
   ||!object(item.context)||!['exact','unavailable'].includes(item.context.status)
   ||!object(item.result)||!['available','unavailable'].includes(item.result.status)
   ||!object(item.provenance)||!['exact','unavailable'].includes(item.provenance.status))return false;
 if(item.kind==='session'&&!Object.hasOwn(modes,item.mode))return false;
 if(filter&&(item.context.enrollmentId!==filter.enrollmentId||item.context.unitId!==filter.unitId))return false;
 if(item.context.status==='exact'&&!['enrollmentId','schoolId','academicYearId','classId','subjectProgramId','curriculumReleaseId','unitId'].every(k=>uuid(item.context[k])))return false;
 return true;
}
export function validHistoryReply(data,{filter,offset=0,detail}={}){
 if(!object(data)||data.version!==VERSION||data.readOnly!==true)return false;
 if(detail)return validHistoryItem(data.item,filter)&&data.item.kind===detail.kind&&data.item.id===detail.id
   &&['enrollmentId','unitId','curriculumReleaseId'].every(k=>data.item.context[k]===detail.context[k]);
 return Array.isArray(data.items)&&data.items.length<=25&&data.items.every(item=>validHistoryItem(item,filter))
   &&new Set(data.items.map(key)).size===data.items.length&&typeof data.hasMore==='boolean'
   &&(data.hasMore?data.items.length===25&&data.nextOffset===offset+25&&data.nextOffset<=100000:data.nextOffset===null||data.nextOffset===undefined);
}

// The saved result, read once: a problem to say, or the outcome, score and groups to show.
function savedResult(item){
 const r=item.result;
 if(r.status!=='available')return {problem:uiText("learn.workspace.student-history.originalResult.198",undefined,learnerWorkspaceTextHy)};
 const reporting=r.reporting;
 let score='',groups='';
 if(reporting!==null&&reporting!==undefined){
  if(!object(reporting)||!['haiedu-assessment-result-v2','haiedu-assessment-result-v3'].includes(reporting.schemaVersion)
    ||!Array.isArray(reporting.groups)||reporting.groups.length>100
    ||Object.hasOwn(reporting,'passed')&&typeof reporting.passed!=='boolean')return {problem:uiText("learn.workspace.student-history.originalResult.199",undefined,learnerWorkspaceTextHy)};
  const points=reporting.schemaVersion==='haiedu-assessment-result-v3';
  const s=Object.hasOwn(reporting,'score')?reporting.score:reporting.overallScore;
  if(!object(s))return {problem:uiText("learn.workspace.student-history.originalResult.200",undefined,learnerWorkspaceTextHy)};
  const numerator=points?s?.earned:s?.correct,denominator=points?s?.possible:s?.answered;
  if(s!==null&&s!==undefined){
   if(!number(numerator)||!number(denominator)||denominator<=0||numerator>denominator||!percent(s.percent))return {problem:uiText("learn.workspace.student-history.originalResult.201",undefined,learnerWorkspaceTextHy)};
   score=`${esc(numerator)}/${esc(denominator)}${points?uiText("learn.workspace.student-history.originalResult.202",undefined,learnerWorkspaceTextHy):''}${s.percent==null?'':` · ${esc(s.percent)}%`}`;
  }
  for(const g of reporting.groups){
   const n=points?g?.earned:g?.correct,d=points?g?.possible:g?.total??g?.answered;
   if(!points&&g?.total!=null&&g?.answered!=null&&g.total!==g.answered)return {problem:uiText("learn.workspace.student-history.originalResult.203",undefined,learnerWorkspaceTextHy)};
   if(!object(g)||!safeLabel(g.label)||!number(n)||!number(d)||n>d||!percent(g.percent))return {problem:uiText("learn.workspace.student-history.originalResult.204",undefined,learnerWorkspaceTextHy)};
   groups+=`<p>${esc(g.label)}${uiText("learn.workspace.student-history.originalResult.205",undefined,learnerWorkspaceTextHy)}${d===0?uiText("learn.workspace.student-history.originalResult.206",undefined,learnerWorkspaceTextHy):`${esc(n)}/${esc(d)}${points?uiText("learn.workspace.student-history.originalResult.207",undefined,learnerWorkspaceTextHy):''}${g.percent==null?'':` · ${esc(g.percent)}%`}`}</p>`;
  }
 }else if(number(r.correct)&&number(r.answered)&&r.answered>0&&r.correct<=r.answered&&percent(r.percent)){
  score=`${esc(r.correct)}/${esc(r.answered)}${r.percent==null?'':` · ${esc(r.percent)}%`}`;
 }
 const savedOutcome=reporting!=null?(typeof reporting.passed==='boolean'?(reporting.passed?'passed':'failed'):null):r.outcome;
 const outcome=item.mode==='mastery_check'?({passed:uiText("learn.workspace.student-history.originalResult.208",undefined,learnerWorkspaceTextHy),failed:uiText("learn.workspace.student-history.originalResult.209",undefined,learnerWorkspaceTextHy)}[savedOutcome]??''):'';
 return {outcome,score,groups,passed:savedOutcome,percent:reporting!=null?(Object.hasOwn(reporting,'score')?reporting.score:reporting.overallScore)?.percent:r.percent};
}
function originalResult(item){
 const {problem,outcome,score,groups}=savedResult(item);
 if(problem)return `<p class="subtle">${problem}</p>`;
 return (outcome?`<p>${outcome}</p>`:'')+(score?`<p><strong>${score}</strong></p>`:'')+groups
   ||`<p class="subtle">${uiText("learn.workspace.student-history.originalResult.210",undefined,learnerWorkspaceTextHy)}</p>`;
}
function originalContext(item){
 const c=item.context;
 if(c.status!=='exact')return `<p class="subtle" data-history-unavailable>${uiText("learn.workspace.student-history.originalContext.211",undefined,learnerWorkspaceTextHy)}</p>`;
 const unit=unitName(c,safeLabel(c.unitTitle)),label=safeLabel(c.releaseLabel);
 const version=integer(c.releaseNumber)&&c.releaseNumber>0?`${uiText("learn.workspace.student-history.originalContext.212",undefined,learnerWorkspaceTextHy)}${c.releaseNumber}`:null;
 return `<p class="subtle">${[unit,label,version].filter(Boolean).map(esc).join(' · ')||uiText("learn.workspace.student-history.originalContext.213",undefined,learnerWorkspaceTextHy)}</p>`;
}
function writingDetail(item){
 if(!text(item.responseText)||!Array.isArray(item.reviews)||item.reviews.length>100)return `<p>${uiText("learn.workspace.student-history.writingDetail.214",undefined,learnerWorkspaceTextHy)}</p>`;
 const reviews=item.reviews.map(review=>{
  if(!object(review)||!text(review.feedback)||!integer(review.version)||!['assessed','return'].includes(review.decision))return '';
  return `<section><h4>${review.decision==='return'?uiText("learn.workspace.student-history.writingDetail.215",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-history.writingDetail.216",undefined,learnerWorkspaceTextHy)} · ${esc(date(review.createdAt))}</h4><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(review.feedback)}</p></section>`;
 }).join('');
 return `<h4>${uiText("learn.workspace.student-history.writingDetail.217",undefined,learnerWorkspaceTextHy)}</h4><p data-history-response style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(item.responseText)}</p>${reviews||`<p>${uiText("learn.workspace.student-history.writingDetail.218",undefined,learnerWorkspaceTextHy)}</p>`}`;
}
export function historyDetailMarkup(item){
 const policy=item.policy;
 const policyText=object(policy)&&integer(policy.plannedQuestionCount)&&policy.plannedQuestionCount>0&&percent(policy.minimumPercent)
  ?`<p>${uiText("learn.workspace.student-history.historyDetailMarkup.219",undefined,learnerWorkspaceTextHy)}${esc(policy.plannedQuestionCount)}${uiText("learn.workspace.student-history.historyDetailMarkup.220",undefined,learnerWorkspaceTextHy)}${policy.minimumPercent==null?'':`${uiText("learn.workspace.student-history.historyDetailMarkup.221",undefined,learnerWorkspaceTextHy)}${esc(policy.minimumPercent)}%`}։</p>`:'';
 const unavailable=item.provenance.status!=='exact'?`<p class="subtle">${uiText("learn.workspace.student-history.historyDetailMarkup.222",undefined,learnerWorkspaceTextHy)}</p>`:'';
 const writing=item.kind==='writing'?writingDetail(item):`${policyText}${unavailable}${assessmentScopeMarkup()}`;
 const contextNote=item.kind==='writing'&&item.context.bindingBasis==='saved_work_context'
  ?`<p class="subtle">${uiText("learn.workspace.student-history.historyDetailMarkup.223",undefined,learnerWorkspaceTextHy)}</p>`:'';
 return `${writing}${contextNote}`;
}
function writingVersion(item){
 return item.kind==='writing'&&object(item.writing)
  ?`<p class="subtle">${[integer(item.writing.taskVersion)?`${uiText("learn.workspace.student-history.historyItemMarkup.225",undefined,learnerWorkspaceTextHy)}${item.writing.taskVersion}`:null,integer(item.writing.submissionVersion)?`${uiText("learn.workspace.student-history.historyItemMarkup.226",undefined,learnerWorkspaceTextHy)}${item.writing.submissionVersion}`:null,integer(item.writing.wordCount)?`${item.writing.wordCount}${uiText("learn.workspace.student-history.historyItemMarkup.227",undefined,learnerWorkspaceTextHy)}`:null].filter(Boolean).map(esc).join(' · ')}</p>`:'';
}
export function historyItemMarkup(item){
 const title=itemTitle(item)||(item.kind==='writing'?uiText("learn.workspace.student-history.historyItemMarkup.224",undefined,learnerWorkspaceTextHy):modes[item.mode]);
 const version=writingVersion(item);
 return `<li data-history-key="${esc(key(item))}"><div class="assessment-record-heading"><h3>${esc(title)}</h3>${item.occurredAt===null?`<span>${uiText("learn.workspace.student-history.historyItemMarkup.228",undefined,learnerWorkspaceTextHy)}</span>`:`<time datetime="${esc(item.occurredAt)}">${esc(date(item.occurredAt))}</time>`}</div>${originalContext(item)}${item.kind==='writing'?`<p>${uiText("learn.workspace.student-history.historyItemMarkup.229",undefined,learnerWorkspaceTextHy)}</p>`:originalResult(item)}${version}<details class="assessment-scope" data-history-detail><summary>${uiText("learn.workspace.student-history.historyItemMarkup.230",undefined,learnerWorkspaceTextHy)}</summary><div data-history-detail-body aria-live="polite"></div></details></li>`;
}

// «All my results»: one line per result under its school year; the full saved block opens on request.
function resultLine(item){
 const {problem,score,passed,percent}=savedResult(item);
 if(problem)return '—';
 if(item.mode==='mastery_check'&&['passed','failed'].includes(passed))return `${passed==='passed'?uiText("learn.workspace.student-history.results.passed",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-history.results.failed",undefined,learnerWorkspaceTextHy)}${percent==null?'':` · ${esc(percent)}%`}`;
 return score||'—';
}
export function resultRowMarkup(item){
 const writing=item.kind==='writing',kind=writing?safeLabel(item.title)||uiText("learn.workspace.student-history.historyItemMarkup.224",undefined,learnerWorkspaceTextHy):modes[item.mode];
 const title=[safeLabel(item.context.subjectName)||(writing?'':itemTitle(item)),kind].filter(Boolean).join(' · ');
 const place=[item.context.status==='exact'?unitName(item.context,safeLabel(item.context.unitTitle)):uiText("learn.workspace.student-history.results.noPlace",undefined,learnerWorkspaceTextHy),item.occurredAt===null?uiText("learn.workspace.student-history.historyItemMarkup.228",undefined,learnerWorkspaceTextHy):teacherDate(item.occurredAt)].filter(Boolean).join(' · ');
 return `<li data-history-key="${esc(key(item))}"><div class="student-result-row"><div><h4>${esc(title)}</h4><p class="subtle">${esc(place)||uiText("learn.workspace.student-history.date.197",undefined,learnerWorkspaceTextHy)}</p></div><strong>${writing?uiText("learn.workspace.student-history.results.sent",undefined,learnerWorkspaceTextHy):resultLine(item)}</strong></div><details class="assessment-scope" data-history-detail><summary>${uiText("learn.workspace.student-history.historyItemMarkup.230",undefined,learnerWorkspaceTextHy)}</summary>${originalContext(item)}${writing?`<p>${uiText("learn.workspace.student-history.historyItemMarkup.229",undefined,learnerWorkspaceTextHy)}</p>${writingVersion(item)}`:originalResult(item)}<div data-history-detail-body aria-live="polite"></div></details></li>`;
}
// Results of one school year and grade stand together. A pupil who changed school keeps one heading for the year.
const yearOf=item=>[safeLabel(item.context.yearLabel),safeLabel(item.context.gradeLabel)].filter(Boolean).join(' · ');

// fold: the section that already opens this list with one tap. Without a filter the list covers every course.
export function mountStudentHistory({root,client,actorId,filter,fold=null,isCurrent=()=>true}){
 if(filter&&(!uuid(filter.enrollmentId)||!uuid(filter.unitId)))throw Error('invalid_history_filter');
 let disposed=false,generation=0,busy=false,loaded=false,nextOffset=null,items=[];
 const pendingDetails=new Map(),loadedDetails=new Set();
 const current=n=>!disposed&&root.isConnected&&isCurrent()&&(n===undefined||n===generation);
 const listMarkup=`<div data-history-status role="status"></div><${filter?'ol class="assessment-history-list"':'div class="student-results"'} data-history-list></${filter?'ol':'div'}><button type="button" class="button-link ghost hidden" data-history-more hidden>${uiText("learn.workspace.student-history.mountStudentHistory.234",undefined,learnerWorkspaceTextHy)}</button>`;
 const filters=`<div class="student-result-filters" data-history-filters hidden>${[['year',uiText("learn.workspace.student-history.results.year",undefined,learnerWorkspaceTextHy)],['subject',uiText("learn.workspace.student-history.results.subject",undefined,learnerWorkspaceTextHy)]].map(([name,label])=>`<label hidden><span>${label}</span><select data-history-filter="${name}"></select></label>`).join('')}</div>`;
 root.innerHTML=fold?`<section class="student-history" data-testid="all-results" style="overflow-wrap:anywhere">${filters}${listMarkup}</section>`
  :`<section class="card course-data-section student-history" data-testid="${filter?'unit-results':'all-results'}" style="overflow-wrap:anywhere"><details class="assessment-scope" data-history-archive><summary>${filter?uiText("learn.workspace.student-history.mountStudentHistory.231",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-history.results.title",undefined,learnerWorkspaceTextHy)}</summary>${filter?`<p class="subtle">${uiText("learn.workspace.student-history.mountStudentHistory.233",undefined,learnerWorkspaceTextHy)}</p>`:filters}${listMarkup}</details></section>`;
 const archive=fold??root.querySelector('[data-history-archive]'),status=root.querySelector('[data-history-status]'),list=root.querySelector('[data-history-list]'),more=root.querySelector('[data-history-more]'),selects=[...root.querySelectorAll('[data-history-filter]')];
 async function sameActor(){try{const {data,error}=await client.auth.getSession();return !error&&data?.session?.user?.id===actorId;}catch{return false;}}
 function clear(){++generation;busy=false;loaded=false;nextOffset=null;items=[];pendingDetails.clear();loadedDetails.clear();list.replaceChildren();status.replaceChildren();more.hidden=true;more.classList.add('hidden');for(const select of selects){select.replaceChildren();select.closest('label').hidden=true;}}
 async function invoke(body,n){
  if(!current(n))throw Error('stale_history');
  if(!(await sameActor())){clear();archive.open=false;throw Error('stale_history');}
  const result=await invokeRateAware(client,'get-student-history',{body});
  if(!current(n))throw Error('stale_history');
  if(!(await sameActor())){clear();archive.open=false;throw Error('stale_history');}
  if(result.error||result.data?.error)throw result.error||Error('history_unavailable');
  return result.data;
 }
 function errorMessage(error){return rateLimitMessage(error)||uiText("learn.workspace.student-history.mountStudentHistory.errorMessage.235",undefined,learnerWorkspaceTextHy);}
 // A filter with one choice would change nothing, so it is not shown.
 function drawChoices(choices){
  if(!object(choices)||!Array.isArray(choices.years)||!Array.isArray(choices.subjects))return;
  const options={year:choices.years.filter(safeLabel).map(v=>[v,v]),subject:choices.subjects.filter(v=>object(v)&&uuid(v.id)&&safeLabel(v.name)).map(v=>[v.id,v.name])};
  const everything={year:uiText("learn.workspace.student-history.results.allYears",undefined,learnerWorkspaceTextHy),subject:uiText("learn.workspace.student-history.results.allSubjects",undefined,learnerWorkspaceTextHy)};
  for(const select of selects){
   const name=select.dataset.historyFilter,chosen=select.value;
   select.innerHTML=`<option value="">${everything[name]}</option>`+options[name].map(([value,label])=>`<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(label)}</option>`).join('');
   select.closest('label').hidden=options[name].length<2;
  }
  root.querySelector('[data-history-filters]').hidden=selects.every(select=>select.closest('label').hidden);
 }
 const narrowed=()=>Object.fromEntries(selects.filter(s=>s.value).map(s=>[s.dataset.historyFilter==='year'?'yearLabel':'subjectId',s.value]));
 function add(item){
  if(filter){list.insertAdjacentHTML('beforeend',historyItemMarkup(item));return;}
  const heading=yearOf(item);let group=[...list.children].find(node=>node.dataset.historyYear===heading);
  if(!group){
   group=document.createElement('section');group.dataset.historyYear=heading;
   group.innerHTML=(heading?`<h3>${esc(heading)}</h3>`:'')+'<ol class="assessment-history-list"></ol>';list.append(group);
   // Results whose year was not saved stand last, and are named only when others have a year.
  }
  group.querySelector('ol').insertAdjacentHTML('beforeend',resultRowMarkup(item));
  const unnamed=[...list.children].find(node=>node.dataset.historyYear==='');
  if(unnamed&&list.children.length>1){list.append(unnamed);if(!unnamed.querySelector('h3'))unnamed.insertAdjacentHTML('afterbegin',`<h3>${uiText("learn.workspace.student-history.results.noYear",undefined,learnerWorkspaceTextHy)}</h3>`);}
 }
 async function load(offset=0){
  if(!current()||busy)return;
  if(offset===0){++generation;pendingDetails.clear();loadedDetails.clear();}
  const n=generation;busy=true;more.disabled=true;status.textContent=uiText("learn.workspace.student-history.mountStudentHistory.load.236",undefined,learnerWorkspaceTextHy);
  try{
   const data=await invoke({action:'list',payload:{offset,...filter,...narrowed()}},n);
   if(!current(n))return;
   if(!validHistoryReply(data,{filter,offset}))throw Error('history_contract_invalid');
   if(offset===0){items=[];list.replaceChildren();pendingDetails.clear();loadedDetails.clear();}
   const known=new Set(items.map(key));
   for(const item of data.items)if(!known.has(key(item))){items.push(item);add(item);known.add(key(item));}
   if(offset===0&&!filter)drawChoices(data.choices);
   loaded=true;nextOffset=data.hasMore?data.nextOffset:null;more.hidden=!data.hasMore;more.classList.toggle('hidden',!data.hasMore);
   status.textContent=items.length?'':Object.keys(narrowed()).length?uiText("learn.workspace.student-history.results.none",undefined,learnerWorkspaceTextHy):uiText("learn.workspace.student-history.mountStudentHistory.load.237",undefined,learnerWorkspaceTextHy);
  }catch(error){if(current(n)){status.innerHTML=`<p>${esc(errorMessage(error))}</p><button type="button" class="button-link ghost" data-history-retry>${uiText("learn.workspace.student-history.mountStudentHistory.load.238",undefined,learnerWorkspaceTextHy)}</button>`;}}
  finally{if(current(n)){busy=false;more.disabled=false;}}
 }
 async function detail(node){
  const item=items.find(i=>key(i)===node.closest('[data-history-key]')?.dataset.historyKey);
  if(!item||pendingDetails.has(key(item))||loadedDetails.has(key(item))||!current())return;
  const n=generation,body=node.querySelector('[data-history-detail-body]'),token=Symbol();pendingDetails.set(key(item),token);body.textContent=uiText("learn.workspace.student-history.mountStudentHistory.detail.239",undefined,learnerWorkspaceTextHy);
  try{
   const data=await invoke({action:'detail',payload:{kind:item.kind,id:item.id}},n);
   if(!current(n)||!node.isConnected||!list.contains(node))return;
   if(!validHistoryReply(data,{filter,detail:item}))throw Error('history_detail_invalid');
   body.innerHTML=historyDetailMarkup(data.item);loadedDetails.add(key(item));
  }catch(error){if(current(n)&&node.isConnected&&list.contains(node))body.innerHTML=`<p>${esc(errorMessage(error))}</p><button type="button" class="button-link ghost" data-history-detail-retry>${uiText("learn.workspace.student-history.mountStudentHistory.detail.240",undefined,learnerWorkspaceTextHy)}</button>`;}
  finally{if(pendingDetails.get(key(item))===token)pendingDetails.delete(key(item));}
 }
 function toggle(event){if(event.target===archive){if(archive.open&&!loaded)void load();}else if(event.target.matches?.('[data-history-detail]')&&event.target.open)void detail(event.target);}
 function click(event){if(event.target.closest('[data-history-retry]'))void load();else if(event.target.closest('[data-history-more]')&&nextOffset!==null)void load(nextOffset);else if(event.target.closest('[data-history-detail-retry]'))void detail(event.target.closest('[data-history-detail]'));}
 // A new choice replaces a list that is still loading; the older reply is then ignored.
 function change(event){if(!event.target.matches?.('[data-history-filter]'))return;busy=false;more.hidden=true;more.classList.add('hidden');items=[];list.replaceChildren();void load();}
 root.addEventListener('toggle',toggle,true);root.addEventListener('click',click);root.addEventListener('change',change);fold?.addEventListener('toggle',toggle);if(fold?.open)void load();
 const subscription=client.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id!==actorId){clear();archive.open=false;}})?.data?.subscription;
 return {dispose(){if(disposed)return;disposed=true;clear();subscription?.unsubscribe();root.removeEventListener('toggle',toggle,true);root.removeEventListener('click',click);root.removeEventListener('change',change);fold?.removeEventListener('toggle',toggle);root.replaceChildren();}};
}
