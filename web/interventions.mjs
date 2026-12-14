import {readFocusPlanId} from './assignment-diagnostic.mjs';
import {uiText} from './interface-locale.mjs';
import {interventionsTextHy} from './interventions-copy.hy.mjs';
import {contextHref,courseLabel,sameContext} from './learning-navigation.mjs';

function el(tag,style,...children){
  const node=document.createElement(tag);
  if(style)node.className=style;
  node.append(...children.filter(x=>x!=null));
  return node;
}
const mark=(node,id)=>{node.dataset.testid='work-'+id;return node};
const note=text=>el('p','year-muted',text);
const hint=text=>el('p','year-note',text);
const tag=text=>el('span','year-tag',text);
const group=(...rows)=>el('section','year-panel',...rows);
const actions=(...nodes)=>el('div','year-actions',...nodes);
const labelled=(text,node)=>el('label','',el('span','',text),node);
const input=(id,type,value='')=>Object.assign(mark(el('input'),id),{type,value});
function button(id,text,fn,style='ghost'){
  const node=mark(el('button',style,text),id);
  node.type='button';
  node.addEventListener('click',fn);
  return node;
}
const kind={
  assessment:uiText('work.assessment',undefined,interventionsTextHy),homework:uiText('work.homework',undefined,interventionsTextHy),
  remediation:uiText('work.remediation',undefined,interventionsTextHy),reassessment:uiText('work.reassessment',undefined,interventionsTextHy)
};
const state={
  draft:uiText('work.draft',undefined,interventionsTextHy),approved:uiText('work.approved',undefined,interventionsTextHy),assigned:uiText('work.assigned',undefined,interventionsTextHy),
  rejected:uiText('work.rejected',undefined,interventionsTextHy),cancelled:uiText('work.cancelled',undefined,interventionsTextHy)
};
const event={
  save:uiText('work.saveEvent',undefined,interventionsTextHy),approve:uiText('work.approveEvent',undefined,interventionsTextHy),
  assign:uiText('work.assignEvent',undefined,interventionsTextHy),reject:uiText('work.rejectEvent',undefined,interventionsTextHy),cancel:uiText('work.cancelEvent',undefined,interventionsTextHy)
};
const date=v=>v.slice(0,10).split('-').reverse().join('.');
const due=plan=>uiText('work.dueBy',{date:date(plan.dueOn)},interventionsTextHy);
const score=r=>uiText('work.score',{correct:r.correct,total:r.total},interventionsTextHy);
const same=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
const plus=(board,days)=>{
  const d=new Date(Date.parse(board.today)+days*86400000).toISOString().slice(0,10);
  return d>board.endsOn?board.endsOn:d;
};
const questions=(item,n)=>group(el('strong','',String(n+1)+'. '+item.prompt),
  item.options.length?el('ul','',...item.options.map(o=>el('li','',o.text))):null,
  note(item.skill+' · '+item.code+' · '+uiText('work.version',{v:item.version},interventionsTextHy)));
const details=(text,...children)=>el('details','work-fold',el('summary','',text),group(...children));

// Late submissions are allowed, but an expired draft or approval can no
// longer be assigned. Editing a draft should not count the draft itself.
function linkedPlans(board,editing){
  const linked=new Map();
  for(const p of board.plans){
    if(!p.parentId||p===editing||!['draft','approved','assigned'].includes(p.status))continue;
    if(p.status!=='assigned'&&p.dueOn<board.today)continue;
    const recipients=linked.get(p.parentId)??new Map();
    // The board is newest first. Show the latest matching work for each pupil.
    for(const id of p.learners)if(!recipients.has(id))recipients.set(id,p);
    linked.set(p.parentId,recipients);
  }
  return linked;
}
const uncovered=(p,covered)=>p.results.map(r=>r.learnerId).filter(id=>!covered?.has(id));

export function followUps(board){
  const due=[],pending=[],linked=linkedPlans(board);
  for(const p of board.plans){
    if(p.status!=='assigned')continue;
    const missing=p.learners.length-p.results.length;
    if(missing>0&&p.dueOn<=board.today)pending.push({p,missing});
    if(!p.reviewOn)continue;
    const learners=uncovered(p,linked.get(p.planId));
    if(learners.length)due.push({p,learners});
  }
  return {pending:pending.sort((a,b)=>a.p.dueOn.localeCompare(b.p.dueOn)),
    due:due.sort((a,b)=>a.p.reviewOn.localeCompare(b.p.reviewOn))};
}

export function mountInterventions({root,role,api,notice,current,fields={},back,className}){
  let board,assistant,busy=false,disposed=false;
  let draftChanged;
  function warnBeforeUnload(event){
    if(live()&&draftChanged?.()){
      event.preventDefault();
      event.returnValue='';
    }
  }
  function clearDraft(){
    if(draftChanged)window.removeEventListener('beforeunload',warnBeforeUnload);
    draftChanged=undefined;
  }
  function canLeave(){
    if(!draftChanged)return true;
    if(busy)return false;
    return !draftChanged()||window.confirm(uiText('work.discardDraft',undefined,interventionsTextHy));
  }
  const teacher=role==='teacher';
  let focusPlanId=teacher?null:readFocusPlanId(globalThis.location?.search)?.toLowerCase();
  let pageOffset=0;
  const surface=el('fieldset','year-operation work-surface');
  root.replaceChildren(surface);
  const live=()=>!disposed&&current()&&root.contains(surface);
  const name=id=>board.roster.find(r=>r.id===id)?.name??uiText('work.former',undefined,interventionsTextHy);
  const lookup=id=>board.bank.find(item=>item.id===id);
  function screen(id,label,...contents){
    if(!live())return;
    clearDraft();
    const title=el('h3','',label);
    title.tabIndex=-1;
    notice('');
    surface.replaceChildren(mark(group(title,...contents),id));
    requestAnimationFrame(()=>{if(live()&&title.isConnected)title.focus()});
  }
  const request=command=>api('intervention',{command:{...fields,...command}});
  async function run(fn){
    if(!live()||busy)return;
    busy=surface.disabled=true;
    surface.setAttribute('aria-busy','true');
    notice(uiText('work.wait',undefined,interventionsTextHy));
    try{
      await fn();
    }catch(e){
      if(!live())return;
      const message=e.status===413?uiText('work.limit',undefined,interventionsTextHy):
        e.status===400&&surface.querySelector('[data-testid="work-worksheet"]')?
        uiText('work.numberError',undefined,interventionsTextHy):e.status?e.message:uiText('work.error',undefined,interventionsTextHy);
      if(e.status===409||e.status===403||e.status===401){
        clearDraft();
        surface.replaceChildren(actions(refresh()));
      }else if(e.status!==400||!surface.childElementCount){
        clearDraft();
        // Replay the exact command on an uncertain write, including its ID.
        surface.replaceChildren(actions(button('retry',uiText('work.retry',undefined,interventionsTextHy),()=>run(fn)),refresh()));
      }
      notice(message,'error');
    }finally{
      busy=surface.disabled=false;
      surface.removeAttribute('aria-busy');
    }
  }
  async function read(planId,offset=pageOffset){
    if(teacher&&fields.classId){
      const directory=await request({op:'directory'});
      if(!live())return;
      const choose=choice=>{
        fields={yearId:directory.yearId,assignmentId:choice.assignmentId,releaseId:choice.releaseId};
      };
      if(directory.choices.length!==1){
        screen('directory',className, directory.choices.length?note(uiText('work.selectRelease',undefined,interventionsTextHy)):
          hint(uiText('work.noRelease',undefined,interventionsTextHy)),
          actions(...directory.choices.map(choice=>button('release',uiText('work.release',{number:choice.releaseNumber},interventionsTextHy),()=>{
            choose(choice);void run(()=>read());
          })),refresh()));
        return;
      }
      choose(directory.choices[0]);
    }
    const selector=focusPlanId?{focusPlanId}:offset?{offset}:{};
    const data=await request(teacher?{op:'board'}:{op:'inbox',...selector});
    if(!live())return;
    if(data.role!==role||!Array.isArray(data.plans))throw Error();
    if(!teacher){
      if(data.nextOffset!==undefined&&data.nextOffset!==offset+50)throw Error();
      if(focusPlanId&&(data.plans.length>1||data.plans.some(p=>p.planId!==focusPlanId)))throw Error();
      pageOffset=offset;
    }
    board=data;
    assistant=undefined;
    if(data.aiAvailable===true){
      try{
        const {assistance}=await import('./ai-assistance.mjs');
        if(!live())return;
        assistant=assistance({api,current:live,fields,board});
      }catch{ /* Keep all ordinary work available when assistance cannot load. */ }
    }
    if(!teacher)return inbox();
    const plan=board.plans.find(p=>p.planId===planId);
    if(plan)preview(plan);else overview();
  }
  const refresh=()=>button('refresh',teacher?uiText('work.refresh',undefined,interventionsTextHy):
    uiText('work.refreshStudent',undefined,interventionsTextHy),()=>run(()=>read(undefined,0)));
  const returnList=()=>button('return',uiText('work.return',undefined,interventionsTextHy),()=>{
    if(canLeave())void run(()=>read());
  });
  function persist(data){
    const command={...data,requestId:crypto.randomUUID()};
    void run(async()=>{
      const receipt=await request(command);
      if(!live())return;
      await read(receipt.planId);
      if(live())notice(event[command.op],'success');
    });
  }
  function evidence(e){
    return el('div','work-evidence',
      el('strong','',e.skill),
      note(uiText('work.gap',{count:e.count},interventionsTextHy)),
      e.prerequisite?note(uiText('work.prior',{skill:e.prerequisite},interventionsTextHy)):null,
      tag(e.confidence==='strong'?uiText('work.strong',undefined,interventionsTextHy):uiText('work.moderate',undefined,interventionsTextHy)),
      note(uiText('work.proposal',{kind:kind[e.kind],people:e.learners.length,items:e.items.length},interventionsTextHy)));
  }
  function overview(){
    const {pending,due:reviews}=followUps(board);
    const tools=actions(button('build',uiText('work.build',undefined,interventionsTextHy),()=>builder(),''),refresh(),
      back?button('back',uiText('work.back',undefined,interventionsTextHy),back):null);
    const signals=group(el('h4','',uiText('work.attention',undefined,interventionsTextHy)));
    for(const {p,missing} of pending){
      signals.append(el('div','year-row',el('div','',el('strong','',p.title),
        note(uiText('work.pending',{count:missing},interventionsTextHy)),note(due(p))),
        button('pending',uiText('work.view',undefined,interventionsTextHy),()=>preview(p))));
    }
    const queue=group(el('h4','',uiText('work.retention',undefined,interventionsTextHy)));
    for(const {p,learners} of reviews){
      const now=p.reviewOn<=board.today;
      (now?signals:queue).append(el('div','year-row',el('div','',el('strong','',p.title),
        note(uiText('work.follow',{date:date(p.reviewOn),count:learners.length},interventionsTextHy))),
        button('follow',uiText('work.followAction',undefined,interventionsTextHy),()=>builder({parent:p}))));
    }
    if(queue.childElementCount===1)queue.append(note(uiText('work.noDue',undefined,interventionsTextHy)));
    const suggestions=board.suggestions.filter(s=>!board.plans.some(p=>p.evidence?.revision===s.revision&&p.status!=='cancelled'));
    for(const s of suggestions){
      signals.append(mark(el('article','work-signal',evidence(s),
        actions(button('suggest',uiText('work.inspect',undefined,interventionsTextHy),()=>builder({suggestion:s}))),assistant?.remediation(s.skillId)),'signal'));
    }
    if(signals.childElementCount===1)signals.append(note(uiText('work.noAlerts',undefined,interventionsTextHy)));
    if(suggestions.length)signals.append(note(uiText('work.confidence',undefined,interventionsTextHy)));
    const list=group(el('h4','',uiText('work.log',undefined,interventionsTextHy)));
    for(const p of board.plans){
      list.append(el('div','year-row',el('div','',tag(state[p.status]),el('strong','',p.title),note(kind[p.kind]+' · '+due(p)),
        p.status==='assigned'?note(uiText('work.received',{done:p.results.length,total:p.learners.length},interventionsTextHy)):null),
        button('details',uiText('work.view',undefined,interventionsTextHy),()=>preview(p))));
    }
    if(!board.plans.length)list.append(note(uiText('work.noPlans',undefined,interventionsTextHy)));
    const ready=board.bank.length&&board.roster.length;
    tools.firstElementChild.disabled=!ready;
    screen('board',className||uiText('work.teacher',undefined,interventionsTextHy),tools,
      ready?null:hint(uiText('work.missing',undefined,interventionsTextHy)),
      board.manualOnly?note(uiText('work.manual',undefined,interventionsTextHy)):null,
      assistant?.overview(),signals,queue,list);
  }
  function builder({saved,suggestion,parent}={}){
    const original=saved?.evidence??suggestion;
    const source=saved??suggestion??parent;
    const parentId=parent?.planId??saved?.parentId??null;
    const title=input('title','text',saved?.title??(parent?parent.title.slice(0,90)+' · '+kind.reassessment:suggestion?.skill.slice(0,120)??''));
    title.maxLength=120;
    title.required=true;
    const mode=mark(el('select'),'kind');
    for(const [id,text] of Object.entries(kind))mode.add(new Option(text,id));
    mode.value=parentId?'reassessment':source?.kind??'assessment';
    mode.disabled=!!parentId;
    const deadline=input('due','date',saved?.dueOn??plus(board,7));
    const review=input('review','date',saved?saved.reviewOn??'':parentId?'':plus(board,14));
    deadline.required=true;
    deadline.min=board.today;
    deadline.max=review.max=board.endsOn;
    review.min=deadline.value;
    deadline.onchange=()=>{review.min=deadline.value};
    const blueprints=mark(el('select'),'blueprint'),units=new Map();
    for(const item of board.bank){
      if(!units.has(item.blueprintId))units.set(item.blueprintId,item.unitTitle);
    }
    for(const [id,text] of units)blueprints.add(new Option(text+' · '+id.slice(-8),id));
    const initial=lookup(source?.items[0])?.blueprintId;
    if(initial)blueprints.value=initial;
    const chosen=new Set(parent?[]:source?.items);
    const covered=parentId?linkedPlans(board,saved).get(parentId):undefined;
    const targets=new Set(parent?uncovered(parent,covered):source?.learners);
    const picker=el('fieldset','',el('legend','',uiText('work.targets',undefined,interventionsTextHy)));
    if(covered?.size)picker.append(note(uiText('work.repeatHelp',undefined,interventionsTextHy)));
    const names=el('div','work-roster');
    const previous=board.plans.find(p=>p.planId===parentId);
    const roster=board.roster.filter(r=>!parentId||previous?.results.some(s=>s.learnerId===r.id));
    const items=el('div','work-questions'),summary=el('p','year-preview');
    summary.setAttribute('aria-live','polite');
    const reason=input('reason','text');
    reason.maxLength=300;
    const instructions=note('');
    const save=button('save',uiText('work.save',undefined,interventionsTextHy),()=>{},'');
    save.type='submit';
    function sync(){
      const need=!!original&&(!!saved||original.kind!==mode.value||!same(original.items,[...chosen])||!same(original.learners,[...targets]));
      reason.required=need;
      instructions.textContent=need?uiText('work.required',undefined,interventionsTextHy):uiText('work.optional',undefined,interventionsTextHy);
      summary.textContent=uiText('work.selected',{items:chosen.size,people:targets.size},interventionsTextHy);
      save.disabled=!chosen.size||chosen.size>20||!targets.size||targets.size>100;
    }
    function tick(id,key,label,selected){
      const control=input(key+'-'+id,'checkbox',id);
      control.checked=selected.has(id);
      control.onchange=()=>{if(control.checked)selected.add(id);else selected.delete(id);sync()};
      const prior=key==='learner'&&covered?.get(id);
      if(prior)label=el('span','work-question',label,el('span','year-muted',
        uiText('work.existingFollowUp',{title:prior.title,status:state[prior.status]},interventionsTextHy)));
      return el('label','',control,label);
    }
    for(const r of roster)names.append(tick(r.id,'learner',el('span','',name(r.id)),targets));
    picker.append(names);
    const filter=input('search','search');
    function showQuestions(){
      const rows=board.bank.filter(q=>q.blueprintId===blueprints.value);
      const search=filter.value.trim().toLowerCase();
      items.replaceChildren();
      for(const q of rows){
        if(search&&![q.skill,q.prompt,q.code].join(' ').toLowerCase().includes(search))continue;
        const label=el('span','work-question',el('strong','',q.skill+' · '+q.code),el('span','',q.prompt),
          q.options.length?el('span','year-muted',q.options.map(o=>o.text).join(' · ')):null,
          previous?.items.includes(q.id)?tag(uiText('work.reused',undefined,interventionsTextHy)):null);
        items.append(tick(q.id,'item',label,chosen));
      }
      if(!items.childElementCount)items.append(note(uiText('work.emptySearch',undefined,interventionsTextHy)));
      sync();
    }
    mode.onchange=()=>{
      if(!saved)review.value=mode.value==='reassessment'?'':plus(board,14);
      sync();
    };
    filter.oninput=showQuestions;
    blueprints.onchange=()=>{chosen.clear();filter.value='';showQuestions()};
    for(const id of chosen)if(lookup(id)?.blueprintId!==blueprints.value)chosen.delete(id);
    showQuestions();
    const form=el('form','',labelled(uiText('work.title',undefined,interventionsTextHy),title),
      el('div','year-grid',labelled(uiText('work.kind',undefined,interventionsTextHy),mode),labelled(uiText('work.blueprint',undefined,interventionsTextHy),blueprints)),
      note(uiText('work.policy',undefined,interventionsTextHy)),
      labelled(uiText('work.search',undefined,interventionsTextHy),filter),items,picker,
      el('div','year-grid',labelled(uiText('work.due',undefined,interventionsTextHy),deadline),labelled(uiText('work.review',undefined,interventionsTextHy),review)),
      labelled(uiText('work.reason',undefined,interventionsTextHy),reason),instructions,summary,actions(save,returnList()));
    form.onsubmit=e=>{
      e.preventDefault();
      if(busy||save.disabled||!form.reportValidity())return;
      persist({op:'save',planId:saved?.planId??null,revision:saved?.revision??0,kind:mode.value,title:title.value.trim(),
        learners:[...targets],items:[...chosen],dueOn:deadline.value,reviewOn:review.value||null,reason:reason.value.trim(),
        parentId,suggestionId:suggestion?.skillId??null,suggestionRevision:suggestion?.revision??null});
    };
    screen('builder',parent?kind.reassessment:uiText('work.builder',undefined,interventionsTextHy),original?evidence(original):null,
      previous?note(uiText('work.source',{title:previous.title},interventionsTextHy)):null,form);
    // Capture the actual selection, including questions hidden by search.
    // Item order is meaningful, while recipient order and the filter are not.
    const snapshot=()=>JSON.stringify([title.value,mode.value,blueprints.value,[...chosen],
      [...targets].sort(),deadline.value,review.value,reason.value]);
    const initialDraft=snapshot();
    draftChanged=()=>form.isConnected&&snapshot()!==initialDraft;
  }
  function preview(p){
    const {status,planId,revision}=p;
    const items=p.items.map(lookup);
    const previous=board.plans.find(r=>r.planId===p.parentId);
    const ready=!p.unavailableCount&&items.every(Boolean)&&p.dueOn>=board.today&&
      (!p.parentId||previous?.status==='assigned');
    const explanation=input('reason','text');
    explanation.maxLength=300;
    const controls=actions();
    function decide(op,label,style=''){
      const action=button(op,label,()=>{
        const reason=explanation.value.trim();
        if(!reason&&['cancel','reject'].includes(op)){
          notice(uiText('work.why',undefined,interventionsTextHy),'error');
          explanation.focus();
          return;
        }
        persist({op,planId,revision,reason});
      },style);
      if(!ready&&['approve','assign'].includes(op))action.disabled=true;
      controls.append(action);
    }
    if(status==='draft'){
      controls.append(button('edit',uiText('work.edit',undefined,interventionsTextHy),()=>builder({saved:p})));
      decide('approve',uiText('work.approve',undefined,interventionsTextHy));
      decide('reject',uiText('work.reject',undefined,interventionsTextHy),'ghost');
    }
    if(status==='approved')decide('assign',uiText('work.assign',undefined,interventionsTextHy));
    if(['assigned','approved'].includes(status))decide('cancel',uiText('work.cancel',undefined,interventionsTextHy),'ghost');
    const responses=new Map(p.results.map(r=>[r.learnerId,r]));
    const history=p.events.map(e=>el('li','',date(e.at)+' · '+event[e.op]+(e.reason?' · '+e.reason:'')));
    const people=p.learners.map(id=>{
      const result=responses.get(id);
      const before=previous?.results.find(r=>r.learnerId===id);
      return el('li','year-row',el('div','',el('strong','',name(id)),
        before?note(uiText('work.previous',{value:score(before)},interventionsTextHy)):null),
        result?tag(score(result)+' · '+date(result.submittedAt)):status==='assigned'?note(uiText('work.waiting',undefined,interventionsTextHy)):null);
    });
    const proposal=p.evidence;
    const follow=p.status==='assigned'&&p.results.length>0;
    const skillCounts=new Map();
    for(const q of items)if(q)skillCounts.set(q.skill,(skillCounts.get(q.skill)??0)+1);
    const distribution=Array.from(skillCounts,([skill,count])=>tag(uiText('work.share',{skill,count},interventionsTextHy)));
    const summary=group(el('h4','',uiText('work.plan',undefined,interventionsTextHy)),
      note(uiText('work.blueprintInfo',{unit:items[0]?.unitTitle??'',ref:p.blueprintId.slice(-8),count:items.length},interventionsTextHy)),
      actions(...distribution),
      note(uiText('work.formative',undefined,interventionsTextHy)),
      ...items.filter(Boolean).map(questions));
    screen('preview',p.title,actions(tag(state[status]),tag(kind[p.kind]),returnList()),note(due(p)),
      p.reviewOn?note(uiText('work.remind',{date:date(p.reviewOn)},interventionsTextHy)):null,
      p.unavailableCount?hint(uiText('work.noAccess',{count:p.unavailableCount},interventionsTextHy)):null,
      previous?note(uiText('work.parent',{title:previous.title},interventionsTextHy)):null,
      proposal?details(uiText('work.original',undefined,interventionsTextHy),evidence(proposal),
        note(proposal.learners.map(name).join(', ')),note(proposal.items.map(i=>lookup(i)?.code).filter(Boolean).join(', '))):null,
      group(el('h4','',uiText('work.selectedStudents',undefined,interventionsTextHy)),el('ul','year-list',...people)),
      follow?assistant?.feedback(p.planId):null,
      follow?actions(button('reassess',uiText('work.followAction',undefined,interventionsTextHy),()=>builder({parent:p}))):null,
      summary,details(uiText('work.history',undefined,interventionsTextHy),el('ol','',...history)),
      !ready&&['approved','draft'].includes(status)?hint(uiText('work.expired',undefined,interventionsTextHy)):null,
      status==='approved'?hint(uiText('work.check',undefined,interventionsTextHy)):null,
      controls.childElementCount?group(labelled(uiText('work.decision',undefined,interventionsTextHy),explanation),controls):null);
  }
  function diagnostic(plan){
    // A title is not unique. Only current navigation can supply a destination.
    const match=window.HaiEduCourseAccess?.contexts?.find(c=>sameContext(c,plan.context));
    const label=(match?[courseLabel(match),match.className,match.unitTitleHy]:
      [plan.context?.subject,plan.context?.unitTitle]).filter(Boolean).join(' · ');
    const details=el('div','',label?note(label):null,hint(uiText('work.diagnostic',undefined,interventionsTextHy)));
    if(match){
      const link=mark(el('a','button-link',uiText('work.diagnosticCourse',undefined,interventionsTextHy)),'diagnostic');
      link.href=contextHref(match,'course',{focusPlanId:plan.planId});
      link.setAttribute('aria-label',link.textContent+' · '+label);
      details.append(link);
    }else details.append(note(uiText('work.diagnosticUnavailable',undefined,interventionsTextHy)));
    return details;
  }
  function inbox(){
    const rows=board.plans.map(p=>el('li','year-row',el('div','',tag(kind[p.kind]),el('strong','',p.title),note(due(p))),
      p.result?tag(score(p.result)):p.diagnosticRequired?diagnostic(p):
        button('open',uiText('work.open',undefined,interventionsTextHy),()=>run(async()=>{
          const data=await request({op:'open',planId:p.planId});
          if(live())worksheet(data);
        }),''),p.result?assistant?.learner(p.planId):null));
    const controls=actions(refresh());
    if(focusPlanId){
      controls.append(button('all',uiText('work.all',undefined,interventionsTextHy),()=>run(()=>{
        const url=new URL(location.href);
        url.searchParams.delete('focusPlanId');
        history.replaceState(history.state,'',url);
        focusPlanId=null;
        return read(undefined,0);
      })));
    }
    const paged=pageOffset>0||board.nextOffset!==undefined;
    const pages=paged?actions(
      pageOffset>0?button('previous',uiText('work.previousPage',undefined,interventionsTextHy),
        ()=>run(()=>read(undefined,pageOffset-50))):null,
      note(uiText('work.page',{number:1+pageOffset/50},interventionsTextHy)),
      board.nextOffset!==undefined?button('next',uiText('work.next',undefined,interventionsTextHy),
        ()=>run(()=>read(undefined,board.nextOffset))):null):null;
    const empty=focusPlanId?uiText('work.removed',undefined,interventionsTextHy):
      paged?uiText('work.emptyPage',undefined,interventionsTextHy):uiText('work.nothing',undefined,interventionsTextHy);
    screen('inbox',focusPlanId?uiText('work.focused',undefined,interventionsTextHy):
      uiText('work.inbox',undefined,interventionsTextHy),controls,
      rows.length?el('ul','year-list',...rows):note(empty),pages);
  }
  function worksheet(p){
    if(p.result)return screen('received',uiText('work.done',undefined,interventionsTextHy),mark(tag(score(p.result)),'score'),assistant?.learner(p.planId),actions(returnList()));
    const form=el('form');
    const readAnswers=p.items.map((item,i)=>{
      const row=mark(el('fieldset','',el('legend','',String(i+1)+'. '+item.prompt)),'answer-'+item.id);
      form.append(row);
      if(item.type==='choice'){
        const inputs=item.options.map(option=>{
          const radio=input('option-'+item.id+'-'+option.id,'radio',option.id);
          radio.required=true;
          radio.name=item.id;
          row.append(el('label','',radio,el('span','',option.text)));
          return radio;
        });
        return ()=>({itemId:item.id,value:inputs.find(o=>o.checked).value});
      }
      const value=input('number-'+item.id,'text');
      value.inputMode='decimal';
      value.required=true;
      value.maxLength=60;
      row.append(labelled(uiText('work.numeric',undefined,interventionsTextHy),value));
      return ()=>({itemId:item.id,value:value.value.trim()});
    });
    const submit=button('submit',uiText('work.submit',undefined,interventionsTextHy),()=>{},'');
    submit.type='submit';
    form.append(actions(submit,returnList()));
    form.onsubmit=e=>{
      e.preventDefault();
      if(busy||!form.reportValidity())return;
      const command={op:'submit',planId:p.planId,answers:readAnswers.map(read=>read()),requestId:crypto.randomUUID()};
      void run(async()=>{
        const result=await request(command);
        if(live())screen('received',uiText('work.done',undefined,interventionsTextHy),mark(tag(score(result)),'score'),assistant?.learner(p.planId),actions(returnList()));
      });
    };
    screen('worksheet',p.title,note(due(p)),hint(uiText('work.once',undefined,interventionsTextHy)),form);
    // Keep partial answers only in this form. A role or year change disposes
    // the view unconditionally. Read radio state, not its always-present value.
    if(!live())return;
    draftChanged=()=>form.isConnected&&Array.from(form.querySelectorAll('input')).some(field=>
      field.type==='radio'?field.checked:field.value.trim()!=='');
    window.addEventListener('beforeunload',warnBeforeUnload);
  }
  void run(()=>read());
  const dispose=()=>{disposed=true;clearDraft();surface.remove()};
  dispose.canLeave=canLeave;
  return dispose;
}
