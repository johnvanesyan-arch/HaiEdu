import {wrappingChoice} from './institutional-beta.mjs';
import {teacherDateTime as stamp} from './teacher-dates.mjs';
import {uiText} from './interface-locale.mjs';
import {nationalTextHy} from './national-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';

const t={
  title:uiText('national.title',undefined,nationalTextHy),
  intro:uiText('national.intro',undefined,nationalTextHy),
  open:uiText('national.open',undefined,nationalTextHy),
  close:uiText('national.close',undefined,nationalTextHy),
  refresh:uiText('national.refresh',undefined,nationalTextHy),
  retry:uiText('national.retry',undefined,nationalTextHy),
  loading:uiText('national.loading',undefined,nationalTextHy),
  saving:uiText('national.saving',undefined,nationalTextHy),
  saved:uiText('national.saved',undefined,nationalTextHy),
  confirm:uiText('national.confirm',undefined,nationalTextHy),
  cancel:uiText('national.cancel',undefined,nationalTextHy),
  invalid:uiText('national.invalid',undefined,nationalTextHy),
  denied:uiText('national.denied',undefined,nationalTextHy),
  conflict:uiText('national.conflict',undefined,nationalTextHy),
  error:uiText('national.error',undefined,nationalTextHy),
  empty:uiText('national.empty',undefined,nationalTextHy),
  more:uiText('national.more',undefined,nationalTextHy),
  previous:uiText('national.previous',undefined,nationalTextHy),
  none:uiText('national.none',undefined,nationalTextHy),
  master:uiText('national.master',undefined,nationalTextHy),
  national:uiText('national.national',undefined,nationalTextHy),
  regional:uiText('national.regional',undefined,nationalTextHy),
  until:uiText('national.until',undefined,nationalTextHy),
  scope:uiText('national.scope',undefined,nationalTextHy),
  area:uiText('national.area',undefined,nationalTextHy),
  country:uiText('national.country',undefined,nationalTextHy),
  schools:uiText('national.schools',undefined,nationalTextHy),
  unmapped:uiText('national.unmapped',undefined,nationalTextHy),
  createRegion:uiText('national.createRegion',undefined,nationalTextHy),
  name:uiText('national.name',undefined,nationalTextHy),
  linkSchool:uiText('national.linkSchool',undefined,nationalTextHy),
  permanent:uiText('national.permanent',undefined,nationalTextHy),
  delegates:uiText('national.delegates',undefined,nationalTextHy),
  member:uiText('national.member',undefined,nationalTextHy),
  choose:uiText('national.choose',undefined,nationalTextHy),
  grantUnavailable:uiText('national.grantUnavailable',undefined,nationalTextHy),
  delegate:uiText('national.delegate',undefined,nationalTextHy),
  days:uiText('national.days',undefined,nationalTextHy),
  daysUnit:uiText('national.daysUnit',undefined,nationalTextHy),
  revoke:uiText('national.revoke',undefined,nationalTextHy),
  rights:uiText('national.rights',undefined,nationalTextHy),
  report:uiText('national.report',undefined,nationalTextHy),
  year:uiText('national.year',undefined,nationalTextHy),
  view:uiText('national.view',undefined,nationalTextHy),
  pending:uiText('national.pending',undefined,nationalTextHy),
  publishSnapshot:uiText('national.publishSnapshot',undefined,nationalTextHy),
  freeze:uiText('national.freeze',undefined,nationalTextHy),
  suppressed:uiText('national.suppressed',undefined,nationalTextHy),
  learners:uiText('national.learners',undefined,nationalTextHy),
  participation:uiText('national.participation',undefined,nationalTextHy),
  privacy:uiText('national.privacy',undefined,nationalTextHy),
  asOf:uiText('national.asOf',undefined,nationalTextHy),
  curriculum:uiText('national.curriculum',undefined,nationalTextHy),
  versions:uiText('national.versions',undefined,nationalTextHy),
  grade:uiText('national.grade',undefined,nationalTextHy),
  number:uiText('national.number',undefined,nationalTextHy),
  version:uiText('national.version',undefined,nationalTextHy),
  impact:uiText('national.impact',undefined,nationalTextHy),
  classes:uiText('national.classes',undefined,nationalTextHy),
  units:uiText('national.units',undefined,nationalTextHy),
  stageLabel:uiText('national.stageLabel',undefined,nationalTextHy),
  source:uiText('national.source',undefined,nationalTextHy),
  current:uiText('national.current',undefined,nationalTextHy),
  changed:uiText('national.changed',undefined,nationalTextHy),
  unseen:uiText('national.unseen',undefined,nationalTextHy),
  unavailable:uiText('national.unavailable',undefined,nationalTextHy),
  pilot:uiText('national.pilot',undefined,nationalTextHy),
  paused:uiText('national.paused',undefined,nationalTextHy),
  rolledBack:uiText('national.rolledBack',undefined,nationalTextHy),
  initial:uiText('national.initial',undefined,nationalTextHy),
  baseline:uiText('national.baseline',undefined,nationalTextHy),
  effective:uiText('national.effective',undefined,nationalTextHy),
  addition:uiText('national.addition',undefined,nationalTextHy),
  yes:uiText('national.yes',undefined,nationalTextHy),
  no:uiText('national.no',undefined,nationalTextHy),
  observe:uiText('national.observe',undefined,nationalTextHy),
  stage:uiText('national.stage',undefined,nationalTextHy),
  pause:uiText('national.pause',undefined,nationalTextHy),
  resume:uiText('national.resume',undefined,nationalTextHy),
  promote:uiText('national.promote',undefined,nationalTextHy),
  rollback:uiText('national.rollback',undefined,nationalTextHy),
  allow:uiText('national.allow',undefined,nationalTextHy),
  remove:uiText('national.remove',undefined,nationalTextHy),
  governance:uiText('national.governance',undefined,nationalTextHy),
  operations:uiText('national.operations',undefined,nationalTextHy),
  cases:uiText('national.cases',undefined,nationalTextHy),
  urgent:uiText('national.urgent',undefined,nationalTextHy),
  overdue:uiText('national.overdue',undefined,nationalTextHy),
  support:uiText('national.support',undefined,nationalTextHy),
  escalations:uiText('national.escalations',undefined,nationalTextHy),
  recovery:uiText('national.recovery',undefined,nationalTextHy),
  lastDrill:uiText('national.lastDrill',undefined,nationalTextHy),
  missing:uiText('national.missing',undefined,nationalTextHy),
  stale:uiText('national.stale',undefined,nationalTextHy),
  passed:uiText('national.passed',undefined,nationalTextHy),
  failed:uiText('national.failed',undefined,nationalTextHy),
  acknowledged:uiText('national.acknowledged',undefined,nationalTextHy),
  escalated:uiText('national.escalated',undefined,nationalTextHy),
  acknowledge:uiText('national.acknowledge',undefined,nationalTextHy),
  escalate:uiText('national.escalate',undefined,nationalTextHy),
  resolve:uiText('national.resolve',undefined,nationalTextHy),
  drill:uiText('national.drill',undefined,nationalTextHy),
  manual:uiText('national.manual',undefined,nationalTextHy),
  result:uiText('national.result',undefined,nationalTextHy),
  seconds:uiText('national.seconds',undefined,nationalTextHy),
  tables:uiText('national.tables',undefined,nationalTextHy),
};
const describe=(...parts)=>parts.filter(p=>p!=null&&p!=='').join(' · ');
function node(tag,cls,...children){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  el.append(...children.filter(x=>x!=null));
  return el;
}
function mark(el,key){
  el.dataset.testid='national-'+key;
  return el;
}
const line=(...parts)=>node('p','subtle',describe(...parts));
const heading=(...parts)=>node('h4','',describe(...parts));
const bar=(...items)=>node('div','beta-actions',...items);
const grid=(...items)=>node('div','beta-routes',...items);
const card=(...items)=>node('div','beta-card',...items);
const field=(caption,control)=>node('label','',node('span','',caption),
  control.tagName==='SELECT'?wrappingChoice(control):control);
const metric=(label,value)=>node('div','national-metric',node('span','',label),node('strong','',String(value)));
function button(key,run,primary=false,label=t[key]){
  const el=mark(node('button',primary?'':'ghost',label),key);
  el.type='button';
  el.addEventListener('click',run);
  return el;
}
function select(key,choices){
  const el=mark(node('select'),key);
  for(const [value,label] of choices)el.add(new Option(label,value));
  return el;
}
function number(key,value,min,max){
  return Object.assign(mark(node('input'),key),{type:'number',required:true,min,max,value});
}
function pages(offset,hasMore,show,limit=25){
  return bar(offset>0?button('previous',()=>show(offset-limit)):null,
    hasMore?button('more',()=>show(offset+limit)):null);
}

// All state belongs to this instance. Leaving, switching accounts or changing
// scope invalidates earlier replies, including confirmation and retry actions.
export function mountNational({anchor,client,actor}){
  const root=mark(node('section','beta-tools national-tools'),'tools');
  const open=button('open',()=>home());
  open.setAttribute('aria-expanded','false');
  const launch=bar(open);
  const toolbar=bar(button('refresh',()=>home()),button('close',()=>{reset();open.focus()}));
  const status=mark(node('p','beta-feedback'),'status');
  status.setAttribute('role','status');
  const menu=node('div','beta-list'),body=mark(node('div','beta-list'),'content');
  body.id='national-content';
  open.setAttribute('aria-controls',body.id);
  const intro=node('h3','',t.title);
  root.append(intro,line(t.intro),launch,status,menu,body);
  anchor.after(root);
  let directory,regionId,version=0,expiry;
  const master=()=>directory?.scope==='master';
  const area=id=>id===null?t.country:directory.regions.find(r=>r.id===id)?.name;
  function tell(label='',error=false){
    status.textContent=label;
    status.classList.toggle('is-error',error);
  }
  function reset(){
    ++version;
    clearTimeout(expiry);
    directory=null;
    regionId=undefined;
    toolbar.remove();
    open.setAttribute('aria-expanded','false');
    root.insertBefore(launch,status);
    menu.replaceChildren();
    body.removeAttribute('aria-busy');
    body.replaceChildren();
    tell();
  }
  function expired(){
    reset();
    tell(t.denied,true);
  }
  function watchExpiry(){
    clearTimeout(expiry);
    if(!directory?.expiresAt)return;
    const delay=Date.parse(directory.expiresAt)-Date.now();
    if(delay>0)expiry=setTimeout(watchExpiry,Math.min(delay,86400000));
    else expired();
  }
  function show(...items){
    body.removeAttribute('aria-busy');
    body.replaceChildren(...items);
    const h=body.querySelector('h4');
    if(h){
      h.tabIndex=-1;
      h.focus({preventScroll:true});
      const box=body.getBoundingClientRect();
      if(box.top<0||box.top>window.innerHeight*.75)body.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  function confirm(label,detail,send,cancel){
    ++version;
    tell();
    show(card(heading(label),line(detail),bar(button('confirm',send,true),button('cancel',cancel))));
  }
  async function load(read,draw,write=null){
    const token=++version;
    const live=()=>version===token&&root.isConnected;
    body.replaceChildren();
    body.setAttribute('aria-busy','true');
    tell(write?t.saving:t.loading);
    let pending=write;
    async function call(command){
      const {data:session}=await client.auth.getSession();
      if(!live()||session?.session?.user?.id!==actor)throw {status:403};
      const {data,error}=await invokeRateAware(client,'institutional-beta',{body:{action:'national',command}});
      if(error)throw {status:error.context?.status??error.status,rate:rateLimitMessage(error)};
      if(data?.status!==200||!data.data)throw {status:503};
      return data.data;
    }
    try{
      if(write){
        await call(write);
        pending=null;
        if(!live())return;
      }
      const data=await call(read);
      if(!live())return;
      const {data:identity}=await client.auth.getSession();
      if(!live())return;
      if(identity?.session?.user?.id!==actor)return expired();
      tell(write?t.saved:'');
      draw(data);
    }catch(error){
      if(!live())return;
      const code=error.status;
      if(code===403||code===401)return expired();
      const retry=()=>load(read,draw,pending);
      tell(error.rate||(code===409?t.conflict:code===400?t.invalid:t.error),true);
      show(bar(button('retry',code===400||code===409?()=>home():retry)));
    }
  }
  const mutation=(op,fields)=>({op,requestId:crypto.randomUUID(),...fields});
  function home(write=null){
    reset();
    launch.replaceWith(toolbar);
    open.setAttribute('aria-expanded','true');
    load({op:'directory'},data=>{
      directory=data;
      if(data.scope==='none'){show(line(t.none));return}
      const choices=data.regions.map(r=>[r.id,describe(r.name,r.schools)]);
      if(data.scope!=='regional')choices.unshift(['',t.country]);
      const picker=select('scope',choices);
      regionId=picker.value||null;
      const options=bar(button('schools',()=>schools()),button('report',()=>report()),
        button('operations',()=>operations()));
      if(master())options.append(button('delegates',()=>delegates()));
      const summary=()=>{
        ++version;
        tell();
        const items=directory.regions.filter(r=>!regionId||r.id===regionId)
          .map(r=>metric(r.name,describe(r.schools,t.schools)));
        if(master()&&!regionId)items.unshift(metric(t.unmapped,directory.unmapped));
        show(heading(area(regionId)),grid(...items));
        if(master()){
          const name=Object.assign(mark(node('input'),'name'),{maxLength:80,required:true});
          body.append(bar(field(t.name,name),button('createRegion',()=>{
            if(!name.value.trim())return tell(t.invalid,true);
            confirm(t.createRegion,name.value.trim(),()=>home(mutation('createRegion',{name:name.value.trim()})),summary);
          })));
        }
      };
      picker.onchange=()=>{regionId=picker.value||null;summary()};
      menu.replaceChildren(line(t[data.scope],data.expiresAt?describe(t.until,stamp(data.expiresAt)):null),
        bar(field(t.scope,picker)),options);
      summary();
      if(write)tell(t.saved);
      watchExpiry();
    },write);
  }

  function schools(offset=0){
    load({op:'schools',regionId,offset},data=>{
      const list=grid();
      for(const school of data.schools){
        const item=card(heading(school.name),line(school.regionId?area(school.regionId):t.unmapped));
        if(master()&&!school.regionId&&directory.regions.length){
          const choice=select('link',directory.regions.map(r=>[r.id,r.name]));
          item.append(bar(field(t.area,choice),button('linkSchool',()=>{
            const fields={schoolId:school.id,regionId:choice.value};
            confirm(t.linkSchool,describe(school.name,area(choice.value),t.permanent),
              ()=>home(mutation('linkSchool',fields)),()=>schools(offset));
          })));
        }
        if(master())item.append(bar(button('curriculum',()=>releases(school))));
        list.append(item);
      }
      show(heading(t.schools,area(regionId)),list.childElementCount?list:line(t.empty),pages(offset,data.hasMore,schools));
    });
  }
  function delegates(offset=0,write=null){
    load({op:'delegates',offset},data=>{
      const list=grid();
      for(const m of data.memberships){
        const item=card(heading(m.schoolName),node('details','',node('summary','',t.member),line(m.id)));
        if(m.delegationId){
          item.append(line(area(m.regionId),t.until,stamp(m.expiresAt)),bar(button('revoke',()=>{
            confirm(t.revoke,describe(m.schoolName,m.id,area(m.regionId)),
              ()=>delegates(offset,mutation('revoke',{delegationId:m.delegationId})),()=>delegates(offset));
          })));
        }else if(m.grantRegionId&&area(m.grantRegionId)){
          const days=number('days',30,1,365);
          const dest=select('destination',[['',t.choose],['all',t.country],[m.grantRegionId,area(m.grantRegionId)]]);
          item.append(bar(field(t.scope,dest),field(t.days,days),button('delegate',()=>{
            if(!dest.value||!days.reportValidity())return tell(t.invalid,true);
            const params={membershipId:m.id,regionId:dest.value==='all'?null:dest.value,days:days.valueAsNumber};
            confirm(t.delegate,describe(m.schoolName,m.id,area(params.regionId),days.value,t.daysUnit),
              ()=>delegates(offset,mutation('delegate',params)),()=>delegates(offset));
          })));
        }else item.append(line(t.grantUnavailable));
        list.append(item);
      }
      show(heading(t.delegates),line(t.rights),list.childElementCount?list:line(t.empty),pages(offset,data.hasMore,delegates));
    },write);
  }
  function report(start=new Date().getFullYear(),write=null){
    const read={op:'analytics',regionId,year:start};
    load(read,data=>{
      const year=number('year',start,1900,2199);
      const apply=()=>year.reportValidity()&&report(year.valueAsNumber);
      const output=mark(card(heading(t.report,area(regionId),start)),'report-result');
      if(data.state==='published'){
        output.append(grid(metric(t.schools,data.schools),metric(t.learners,'≈ '+data.learners),
          metric(t.participation,'≈ '+data.participation+'%')),line(t.privacy));
      }else output.append(line(t[data.state]));
      if(data.asOf)output.append(line(t.asOf,stamp(data.asOf)));
      if(master()&&data.state==='pending'){
        const publish=button('publishSnapshot',()=>{
          if(year.valueAsNumber!==start){apply();return}
          confirm(t.publishSnapshot,describe(start,t.country,t.freeze),
            ()=>report(start,mutation('publishSnapshot',{year:start})),()=>report(start));
        });
        year.addEventListener('input',()=>{publish.disabled=year.valueAsNumber!==start});
        output.append(line(t.freeze),bar(publish));
      }
      show(bar(field(t.year,year),button('view',apply)),output);
    },write);
  }
  function releases(school,offset=0){
    load({op:'releases',offset},data=>{
      const list=grid();
      for(const item of data.releases){
        const title=describe(item.subject,item.grade+' '+t.grade,t.number+' '+item.number);
        list.append(card(heading(title),line(t.units,item.units),
          bar(button('view',()=>policy(school,item.releaseId,title,offset)))));
      }
      show(heading(t.versions,school.name),line(t.governance),list.childElementCount?list:line(t.empty),
        pages(offset,data.hasMore,to=>releases(school,to),20));
    });
  }
  function policy(school,releaseId,title,offset,write=null){
    const ids={schoolId:school.id,releaseId};
    const refresh=action=>policy(school,releaseId,title,offset,action);
    load({op:'curriculum',...ids},d=>{
      const decisions=bar();
      for(const decision of d.actions){
        decisions.append(button(decision,()=>{
          const fields={...ids,decision,revision:d.revision};
          const destination=decision==='promote'||(d.stage==='national'&&decision==='rollback')?t.country:school.name;
          confirm(t[decision],describe(title,destination,d.classes,t.classes,t.governance),
            ()=>refresh(mutation('control',fields)),()=>refresh());
        }));
      }
      show(heading(school.name,title),bar(button('versions',()=>releases(school,offset))),
        mark(card(line(t.source,t[d.source]),line(t.stageLabel,d.stage==='none'?t.initial:t[d.stage],t.version,d.version),
          heading(t.impact),grid(metric(t.schools,d.schools),metric(t.classes,d.classes),metric(t.units,d.units)),
          line(t.baseline,d.baseline.includes(releaseId)?t.yes:t.no),
          line(t.effective,d.effective.includes(releaseId)?t.yes:t.no),
          line(t.addition,d.addition?t.yes:t.no),line(t.governance),decisions),'policy'));
    },write);
  }
  function operations(write=null){
    load({op:'operations',regionId},d=>{
      const items=grid();
      for(const kind of ['support','recovery']){
        if(kind==='recovery'&&!d.recovery)continue;
        const signal=kind==='support'?d.urgent>0:d.recovery!=='passed';
        const active=d.incidents.find(i=>i.regionId===regionId&&i.kind===kind);
        const item=card(heading(t[kind]));
        if(kind==='recovery'){
          item.append(line(t[d.recovery]));
          if(d.lastDrillAt)item.append(line(t.lastDrill,stamp(d.lastDrillAt)));
          if(master())item.append(bar(button('drill',drill)));
        }else item.append(line(t.urgent,d.urgent,t.overdue,d.overdue));
        if(active)item.append(line(t[active.status]));
        const decision=signal?(!active?'acknowledge':active.status==='acknowledged'?'escalate':null):
          (active&&(active.status==='acknowledged'||master())?'resolve':null);
        if(decision)item.append(bar(button(decision,()=>{
          const fields={regionId,kind,decision,revision:active?.revision??0};
          confirm(t[decision],describe(area(regionId),t[kind]),
            ()=>operations(mutation('incident',fields)),()=>operations());
        },false,describe(t[decision],t[kind]))));
        items.append(item);
      }
      show(heading(t.operations,area(regionId)),line(t.asOf,stamp(d.asOf)),
        grid(metric(t.cases,d.open),metric(t.urgent,d.urgent),metric(t.overdue,d.overdue)),items);
      if(regionId===null){
        body.append(line(t.escalations,d.regionalEscalations));
        for(const i of d.incidents.filter(i=>i.regionId!==null)){
          body.append(line(area(i.regionId),t[i.kind],t[i.status]));
        }
      }
    },write);
  }
  function drill(){
    const result=select('result',[['',t.choose],['failed',t.failed],['passed',t.passed]]);
    const seconds=number('seconds','',1,86400),tables=number('tables','',0,1000000);
    show(card(heading(t.drill),line(t.manual),bar(field(t.result,result),field(t.seconds,seconds),field(t.tables,tables)),
      bar(button('confirm',()=>{
        tables.min=result.value==='passed'?1:0;
        if(!result.value||!seconds.reportValidity()||!tables.reportValidity())return tell(t.invalid,true);
        operations(mutation('recordDrill',{regionId:null,passed:result.value==='passed',
          seconds:seconds.valueAsNumber,tables:tables.valueAsNumber}));
      },true),button('cancel',()=>operations()))));
  }
  return {reset,dispose(){reset();root.remove()}};
}
