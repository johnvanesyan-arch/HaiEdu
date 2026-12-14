import {uiText} from './interface-locale.mjs';
import {betaTextHy} from './beta-copy.hy.mjs';
import {teacherDateTime} from './teacher-dates.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';

const text = {
  tools:uiText('beta.tools',undefined,betaTextHy),
  about:uiText('beta.about',undefined,betaTextHy),
  setup:uiText('beta.setup',undefined,betaTextHy),
  help:uiText('beta.help',undefined,betaTextHy),
  queue:uiText('beta.queue',undefined,betaTextHy),
  queueHint:uiText('beta.queueHint',undefined,betaTextHy),
  schools:uiText('beta.schools',undefined,betaTextHy),
  back:uiText('beta.back',undefined,betaTextHy),
  refresh:uiText('beta.refresh',undefined,betaTextHy),
  next:uiText('beta.next',undefined,betaTextHy),
  previous:uiText('beta.previous',undefined,betaTextHy),
  loading:uiText('beta.loading',undefined,betaTextHy),
  saving:uiText('beta.saving',undefined,betaTextHy),
  saved:uiText('beta.saved',undefined,betaTextHy),
  failed:uiText('beta.failed',undefined,betaTextHy),
  uncertain:uiText('beta.uncertain',undefined,betaTextHy),
  retry:uiText('beta.retry',undefined,betaTextHy),
  denied:uiText('beta.denied',undefined,betaTextHy),
  stale:uiText('beta.stale',undefined,betaTextHy),
  unreviewed:uiText('beta.unreviewed',undefined,betaTextHy),
  reviewed:uiText('beta.reviewed',undefined,betaTextHy),
  held:uiText('beta.held',undefined,betaTextHy),
  changed:uiText('beta.changed',undefined,betaTextHy),
  missing:uiText('beta.missing',undefined,betaTextHy),
  classroom:uiText('beta.classroom',undefined,betaTextHy),
  teacher:uiText('beta.teacher',undefined,betaTextHy),
  claim:uiText('beta.claim',undefined,betaTextHy),
  release:uiText('beta.release',undefined,betaTextHy),
  roster:uiText('beta.roster',undefined,betaTextHy),
  enrollment:uiText('beta.enrollment',undefined,betaTextHy),
  ready:uiText('beta.ready',undefined,betaTextHy),
  noRelease:uiText('beta.noRelease',undefined,betaTextHy),
  identifiers:uiText('beta.identifiers',undefined,betaTextHy),
  check:uiText('beta.check',undefined,betaTextHy),
  review:uiText('beta.review',undefined,betaTextHy),
  hold:uiText('beta.hold',undefined,betaTextHy),
  private:uiText('beta.private',undefined,betaTextHy),
  access:uiText('beta.access',undefined,betaTextHy),
  enrol:uiText('beta.enrol',undefined,betaTextHy),
  content:uiText('beta.content',undefined,betaTextHy),
  technical:uiText('beta.technical',undefined,betaTextHy),
  privacy:uiText('beta.privacy',undefined,betaTextHy),
  outage:uiText('beta.outage',undefined,betaTextHy),
  category:uiText('beta.category',undefined,betaTextHy),
  choose:uiText('beta.choose',undefined,betaTextHy),
  create:uiText('beta.create',undefined,betaTextHy),
  empty:uiText('beta.empty',undefined,betaTextHy),
  open:uiText('beta.open',undefined,betaTextHy),
  triaged:uiText('beta.triaged',undefined,betaTextHy),
  escalated:uiText('beta.escalated',undefined,betaTextHy),
  investigating:uiText('beta.investigating',undefined,betaTextHy),
  resolved:uiText('beta.resolved',undefined,betaTextHy),
  closed:uiText('beta.closed',undefined,betaTextHy),
  urgent:uiText('beta.urgent',undefined,betaTextHy),
  mine:uiText('beta.mine',undefined,betaTextHy),
  claimCase:uiText('beta.claimCase',undefined,betaTextHy),
  escalate:uiText('beta.escalate',undefined,betaTextHy),
  resolve:uiText('beta.resolve',undefined,betaTextHy),
  close:uiText('beta.close',undefined,betaTextHy),
  reopen:uiText('beta.reopen',undefined,betaTextHy),
  guidance:uiText('beta.guidance',undefined,betaTextHy),
  corrected:uiText('beta.corrected',undefined,betaTextHy),
  restored:uiText('beta.restored',undefined,betaTextHy),
  duplicate:uiText('beta.duplicate',undefined,betaTextHy),
  solution:uiText('beta.solution',undefined,betaTextHy),
};
const categories=['access','enrollment','content','technical','privacy','outage'];
const solutions=['guidance','corrected','restored','duplicate'];
const labels={...text,enrollment:text.enrol,stale:text.changed};
function el(tag,value,cls){
  const n=document.createElement(tag);
  if(value!=null)n.textContent=value;
  if(cls)n.className=cls;
  return n;
}
function hook(n,id){
  n.dataset.testid='beta-'+id;
  return n;
}
function group(cls,...items){
  const node=el('div',null,cls);
  node.append(...items);
  return node;
}
const bar=(...items)=>group('beta-actions',...items);
const card=(...items)=>group('beta-card',...items);
const note=value=>el('p',value,'subtle');
function button(id,caption,run,primary=false){
  const item=hook(el('button',caption,primary?'':'ghost'),id);
  item.type='button';
  item.addEventListener('click',run);
  return item;
}
// Native selects keep their keyboard behavior and option names. When space is
// tight the visual text wraps over the native single line, leaving its arrow.
export function wrappingChoice(select){
  const value=el('span');
  value.dataset.testid=select.dataset.testid+'-value';
  value.setAttribute('aria-hidden','true');
  const sync=()=>{value.textContent=select.selectedOptions[0]?.textContent??''};
  select.addEventListener('input',sync);
  select.addEventListener('change',sync);
  sync();
  const wrapper=el('span',null,'beta-choice');
  wrapper.append(select,value);
  return wrapper;
}
function choice(name,title,options,submitName,caption,send){
  const select=hook(el('select'),name);
  select.add(new Option(text.choose,''));
  for(const option of options)select.add(new Option(labels[option],option));
  const label=el('label',title);
  label.append(wrappingChoice(select));
  const submit=button(submitName,caption,()=>{if(select.value)send(select.value)},true);
  submit.disabled=true;
  select.addEventListener('change',()=>{submit.disabled=!select.value});
  return bar(label,submit);
}
function renderConfiguration(data,mutate){
  const review=el('div',null,'beta-list');
  review.append(el('h4',data.schoolName+' · '+data.yearLabel),el('strong',labels[data.status],'beta-status'));
  if(data.missing.length){
    const needs=el('ul');
    for(const item of data.missing)needs.append(el('li',text[item]));
    review.append(group('beta-warning',el('strong',text.missing),needs));
  }else if(data.reviewable) review.append(note(text.ready));
  const routes=group('beta-routes');
  for(const r of data.routes){
    const info=el('details');
    info.append(el('summary',text.identifiers),note(uiText('beta.programmeId',{value:r.programmeId},betaTextHy)));
    if(r.releaseId)info.append(note(uiText('beta.releaseId',{value:r.releaseId},betaTextHy)));
    routes.append(hook(card(el('strong',r.title+' · '+r.subject),
      note(r.releaseId?uiText('beta.releaseLine',{version:r.releaseNumber,count:r.unitIds.length},betaTextHy):text.noRelease),
      el('p',uiText('beta.seats',{approved:r.approved,enrolled:r.enrolled},betaTextHy)),info),'route'));
  }
  review.append(routes);
  const actions=bar();
  const submit=action=>mutate(action,{revision:data.revision});
  if(data.reviewable&&data.status!=='reviewed'){
    const label=el('label',null,'beta-check');
    const check=hook(el('input'),'check');
    check.type='checkbox';
    label.append(check,el('span',text.check));
    const save=button('review',text.review,()=>{if(check.checked)submit('reviewConfiguration')},true);
    save.disabled=true;
    check.addEventListener('change',()=>{save.disabled=!check.checked});
    review.append(label);
    actions.append(save);
  }
  if(data.status!=='held')actions.append(button('hold',text.hold,()=>submit('holdConfiguration')));
  review.append(actions);
  return review;
}

function ticket(item,platform,mutate){
  const actions=bar(), heading=bar(el('h4',labels[item.category]));
  if(item.priority==='urgent')heading.append(el('strong',text.urgent,'beta-urgent'));
  const line=hook(card(heading,el('strong',labels[item.status],'beta-status'),
    note(uiText('beta.time',{value:teacherDateTime(item.openedAt)??'—'},betaTextHy)),
    note(uiText('beta.case',{value:item.caseId},betaTextHy))),'ticket');
  const send=(action,fields={})=>mutate(action,{caseId:item.caseId,revision:item.revision,...fields});
  if(item.resolution)line.append(el('p',labels[item.resolution]));
  if(item.canClaim)actions.append(button('claim',text.claimCase,()=>send('supportClaim'),true));
  if(item.assignedToMe){
    line.append(note(text.mine),choice('solution',text.solution,solutions,'resolve',text.resolve,
      resolution=>send('supportResolve',{resolution})));
  }
  if(!platform&&['open','triaged'].includes(item.status))
    actions.append(button('escalate',text.escalate,()=>send('supportEscalate')));
  if(!platform&&item.status==='resolved')
    actions.append(button('close',text.close,()=>send('supportClose'),true),button('reopen',text.reopen,()=>send('supportReopen')));
  if(actions.childElementCount)line.append(actions);
  return line;
}

// An open section owns one generation. Switching school, route or account
// detaches pending replies. A lost write receipt can only retry its original ID.
export function mountBetaTools({anchor,client,role,actor,school}){
  const platform=role==='admin';
  const root=hook(el('section',null,'beta-tools'),'tools');
  const nav=bar(), status=el('p',null,'beta-feedback'), body=el('div',null,'beta-list');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  root.append(el('h3',platform?text.queue:text.tools),note(platform?text.queueHint:text.about),nav,status,body);
  anchor.after(root);
  let version=0;
  function reset(restore){
    ++version;
    nav.replaceChildren();
    body.replaceChildren();
    status.textContent='';
    const setup=platform?null:button('configuration',text.setup,()=>open('configuration',school()));
    const support=button('support',platform?text.queue:text.help,()=>open(platform?'supportSchools':'supportList',school()));
    if(setup)nav.append(setup);
    nav.append(support);
    if(restore)(restore==='configuration'?setup:support).focus();
  }
  function open(action,selection,offset=0,write=null){
    const generation=++version;
    const schoolId=selection?.id??null;
    const current=()=>generation===version && root.isConnected && (platform || school()?.id===schoolId);
    const reload=()=>open(action,selection,offset);
    const navigate=to=>open(action,selection,to);
    const heading=el('h4',selection?selection.name+' · '+selection.school_code:text.queue);
    heading.tabIndex=-1;
    nav.replaceChildren(button('back',text.back,()=>reset(action)));
    if(platform&&selection)nav.append(button('schools',text.schools,()=>open('supportSchools',null)));
    body.replaceChildren(heading);
    heading.focus();
    status.classList.remove('is-error');
    const read={action,schoolId,...(action==='configuration'?{}:{offset})};
    function mutate(command,fields){
      if(current())open(action,selection,offset,{action:command,schoolId,...fields,requestId:crypto.randomUUID()});
    }
    async function call(payload){
      const {data:identity,error:missing}=await client.auth.getSession();
      if(!current()||missing||identity?.session?.user?.id!==actor)throw {status:403};
      const {data,error}=await invokeRateAware(client,'institutional-beta',{body:payload});
      if(error)throw {status:error.context?.status??error.status,rate:rateLimitMessage(error)};
      if(data?.status!==200||!data.data)throw {status:503};
      return data.data;
    }
    async function load(){
      let pending=write;
      status.textContent=write?text.saving:text.loading;
      try{
        if(write){
          await call(write);
          pending=null;
          if(!current())return;
        }
        const data=await call(read);
        if(!current())return;
        const fragment=document.createDocumentFragment();
        if(action==='configuration'){
          if(data.schoolId!==schoolId||data.launchAllowed!==false)throw {status:403};
          fragment.append(renderConfiguration(data,mutate));
        }else{
          if(data.offset!==offset)throw {status:409};
          const schools=action==='supportSchools';
          const rows=schools?data.schools:data.cases;
          if(!platform)fragment.append(note(text.private),choice('category',text.category,categories,'create',text.create,
            category=>mutate('supportOpen',{category})));
          if(!rows.length)fragment.append(note(text.empty));
          for(const row of rows){
            if(!schools)fragment.append(ticket(row,platform,mutate));
            else fragment.append(card(button('school',row.schoolName+' · '+row.schoolCode,()=>
              open('supportList',{id:row.schoolId,name:row.schoolName,school_code:row.schoolCode})),
            note(uiText('beta.counts',{pending:row.pending,urgent:row.urgent},betaTextHy))));
          }
          const paging=bar();
          if(offset)paging.append(button('previous',text.previous,()=>navigate(offset-20)));
          if(data.hasMore)paging.append(button('next',text.next,()=>navigate(offset+20)));
          if(paging.childElementCount)fragment.append(paging);
        }
        body.append(fragment);
        nav.append(button('refresh',text.refresh,reload));
        status.textContent=write?text.saved:'';
      }catch(error){
        if(!current())return;
        const denied=[401,403].includes(error?.status);
        const retry=pending && ![400,401,403,409,429].includes(error?.status);
        status.classList.add('is-error');
        status.textContent=error?.rate|| (denied?text.denied:error?.status===409?text.stale:retry?text.uncertain:text.failed);
        if(!denied)body.append(bar(retry
          ?button('retry',text.retry,()=>open(action,selection,offset,pending))
          :button('refresh',text.refresh,reload)));
      }
    }
    void load();
  }
  reset();
  return {reset,dispose(){++version;root.remove()}};
}
