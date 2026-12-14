import {uiText} from './interface-locale.mjs';
import {advancedAnalyticsTextHy} from './advanced-analytics-copy.hy.mjs';

function el(tag,style,...children){
  const node=document.createElement(tag);
  if(style)node.className=style;
  node.append(...children);
  return node;
}
function mark(node,id){
  node.dataset.testid='analytics-'+id;
  return node;
}
function action(key,label,fn){
  const node=mark(el('button','ghost',label),key);
  node.type='button';
  node.addEventListener('click',fn);
  return node;
}
const note=text=>el('p','year-muted',text);
const missing=uiText('insight.missing',undefined,advancedAnalyticsTextHy);
const value=n=>n===null?missing:String(n);
const percent=n=>String(n).replace('.',',')+'%';
const count=n=>uiText('insight.learners',{n},advancedAnalyticsTextHy);
const detail=(title,...nodes)=>el('details','insight-section',el('summary','',title),el('div','insight-content',...nodes));
const item=(label,text)=>el('div','insight-row',el('strong','',label),note(text));
const stat=(label,text)=>el('div','year-stat',el('span','',label),el('strong','',text));
const group=(...nodes)=>el('div','year-results',...nodes);
const insufficient=()=>note(missing);

function attainment({baseline:b,growth:g,mastery:m}){
  const out=el('div','insight-content');
  out.append(item(uiText('insight.baseline',undefined,advancedAnalyticsTextHy),b?
    uiText('insight.baselineValue',{rate:percent(b.percent),n:b.learners},advancedAnalyticsTextHy):missing));
  if(g){
    const comparison=mark(el('div','insight-compare'),'paired');
    for(const [name,rate] of [[uiText('insight.prior',undefined,advancedAnalyticsTextHy),g.baselinePercent],[uiText('insight.later',undefined,advancedAnalyticsTextHy),g.followupPercent]]){
      const bar=el('meter','');
      bar.min=0;
      bar.max=100;
      bar.value=rate;
      comparison.append(el('label','insight-week',el('span','',name+' · '+percent(rate)),bar));
    }
    out.append(comparison);
  }
  out.append(item(uiText('insight.growth',undefined,advancedAnalyticsTextHy),g?
    uiText('insight.growthValue',{n:g.learners,change:(g.changePoints>0?'+':'')+String(g.changePoints).replace('.',',')},advancedAnalyticsTextHy):missing));
  out.append(item(uiText('insight.mastery',undefined,advancedAnalyticsTextHy),m?
    uiText('insight.masteryValue',{passed:m.passed,n:m.learners,rate:percent(m.percent),low:percent(m.lower),high:percent(m.upper)},advancedAnalyticsTextHy):missing));
  return out;
}

function participation(p){
  const section=detail(uiText('insight.participation',undefined,advancedAnalyticsTextHy),
    note(uiText('insight.activeRule',undefined,advancedAnalyticsTextHy)));
  const box=section.lastElementChild;
  box.append(item(uiText('insight.answers',undefined,advancedAnalyticsTextHy),value(p.answers)));
  if(!p.trend.length)box.append(insufficient());
  for(const row of p.trend){
    const bar=el('meter','');
    bar.min=0;
    bar.max=p.enrolled;
    bar.value=row.active;
    const label=uiText('insight.week',{date:row.week.split('-').reverse().join('.'),active:row.active,completed:row.completed},advancedAnalyticsTextHy);
    box.append(el('label','insight-week',el('span','',label),bar));
  }
  box.append(item(uiText('insight.time',undefined,advancedAnalyticsTextHy),p.activeSeconds===null?missing:
    uiText('insight.timeValue',{seconds:p.activeSeconds,n:p.timedAnswers},advancedAnalyticsTextHy)),
    note(uiText('insight.timeRule',undefined,advancedAnalyticsTextHy)),
    item(uiText('insight.retention',undefined,advancedAnalyticsTextHy),p.retention?
      uiText('insight.returnValue',{eligible:p.retention.eligible,returned:p.retention.returned,rate:percent(p.retention.percent)},advancedAnalyticsTextHy):missing),
    note(uiText('insight.returnRule',undefined,advancedAnalyticsTextHy)));
  return section;
}

function support(c,p,teacher){
  const section=detail(uiText('insight.support',undefined,advancedAnalyticsTextHy),
    note(uiText('insight.supportRule',undefined,advancedAnalyticsTextHy)));
  const box=section.lastElementChild;
  if(!c.gaps.length)box.append(insufficient());
  for(const gap of c.gaps){
    const card=el('div','insight-row',el('strong','',gap.skill+' · '+count(gap.learners)));
    if(teacher){
      card.append(note(gap.reason==='check_prerequisite'?
        uiText('insight.checkFirst',undefined,advancedAnalyticsTextHy):
        uiText('insight.reviewSkill',undefined,advancedAnalyticsTextHy)));
      if(gap.names.length)card.append(detail(uiText('insight.members',undefined,advancedAnalyticsTextHy),el('ul','',...gap.names.map(name=>el('li','',name)))));
    }
    box.append(mark(card,'gap'));
  }
  for(const [title,rows,format] of [
    [uiText('insight.clusters',undefined,advancedAnalyticsTextHy),c.clusters,r=>r.first+' · '+r.second],
    [uiText('insight.hypothesis',undefined,advancedAnalyticsTextHy),c.prerequisites,r=>r.source+' → '+r.target],
    [uiText('insight.mistakes',undefined,advancedAnalyticsTextHy),c.misconceptions,r=>r.skill+' · '+r.title],
  ]){
    box.append(el('h4','',title));
    if(!rows.length)box.append(insufficient());
    for(const r of rows)box.append(item(format(r),count(r.learners)));
  }
  box.append(item(uiText('insight.rapid',undefined,advancedAnalyticsTextHy),p.rapidReviews===null?missing:count(p.rapidReviews)),
    note(uiText('insight.rapidRule',undefined,advancedAnalyticsTextHy)));
  return section;
}

function curriculum(c){
  const ratio=row=>row.observed===null?missing:uiText('insight.observed',{total:row.total,seen:row.observed},advancedAnalyticsTextHy);
  const section=detail(uiText('insight.coverage',undefined,advancedAnalyticsTextHy),
    note(uiText('insight.definition',undefined,advancedAnalyticsTextHy)),
    item(uiText('insight.units',undefined,advancedAnalyticsTextHy),ratio(c.units)),item(uiText('insight.skills',undefined,advancedAnalyticsTextHy),ratio(c.skills)),
    item(uiText('insight.outcomes',undefined,advancedAnalyticsTextHy),ratio(c.outcomes)),
    item(uiText('insight.mapping',undefined,advancedAnalyticsTextHy),uiText('insight.mapCount',{total:c.outcomes.total,mapped:c.outcomes.mapped},advancedAnalyticsTextHy)));
  const box=section.lastElementChild;
  if(c.outcomes.unmapped.length)box.append(item(uiText('insight.unmapped',undefined,advancedAnalyticsTextHy),c.outcomes.unmapped.join(' · ')));
  if(c.outcomes.unseen.length)box.append(item(uiText('insight.unseen',undefined,advancedAnalyticsTextHy),c.outcomes.unseen.join(' · ')));
  return section;
}

const reviews=new Map([
  ['difficult',uiText('insight.difficult',undefined,advancedAnalyticsTextHy)],
  ['easy',uiText('insight.easy',undefined,advancedAnalyticsTextHy)],
  ['monitor',uiText('insight.monitor',undefined,advancedAnalyticsTextHy)],
  ['insufficient',missing],
]);
const modes=new Map([
  ['diagnostic',uiText('insight.diagnostic',undefined,advancedAnalyticsTextHy)],['mastery_check',uiText('insight.check',undefined,advancedAnalyticsTextHy)],
  ['chapter_review',uiText('insight.review',undefined,advancedAnalyticsTextHy)],['practice',uiText('insight.practice',undefined,advancedAnalyticsTextHy)],
]);
function questions(c){
  const section=detail(uiText('insight.quality',undefined,advancedAnalyticsTextHy),
    note(uiText('insight.questionRule',undefined,advancedAnalyticsTextHy)));
  const box=section.lastElementChild;
  box.append(note(uiText('insight.qualityRule',undefined,advancedAnalyticsTextHy)));
  for(const summary of c.assessments){
    box.append(mark(item(modes.get(summary.mode),uiText('insight.assessment',{total:summary.total,n:summary.measured,review:summary.review},advancedAnalyticsTextHy)),'assessment'));
  }
  if(!c.questions.length)box.append(insufficient());
  for(const q of c.questions){
    const row=item(q.code+' · '+q.unit+' · '+modes.get(q.mode),reviews.get(q.review));
    if(q.percent===null&&q.learners!==null)row.append(note(count(q.learners)));
    if(q.percent!==null)row.append(note(uiText('insight.qualityValue',{n:q.learners,rate:percent(q.percent),low:percent(q.low),high:percent(q.high)},advancedAnalyticsTextHy)));
    box.append(mark(row,'question'));
  }
  return section;
}

export function renderAnalytics({root,data,className,back,download,intervene}){
  const teacher=data.role==='teacher',p=data.progress,c=data.coverage;
  const title=el('h3','',teacher?uiText('insight.class',undefined,advancedAnalyticsTextHy):uiText('insight.school',undefined,advancedAnalyticsTextHy));
  title.tabIndex=-1;
  const buttons=el('div','year-actions',action('back',uiText('insight.back',undefined,advancedAnalyticsTextHy),back));
  if(intervene)buttons.prepend(action('intervene',uiText('insight.intervene',undefined,advancedAnalyticsTextHy),intervene));
  if(data.canExport)buttons.append(action('export',uiText('insight.download',undefined,advancedAnalyticsTextHy),download));
  const origin=uiText('insight.scope',{subject:data.subject,grade:data.grade,year:data.yearLabel,release:data.releaseNumber},advancedAnalyticsTextHy);
  const panel=mark(el('section','year-panel',title,buttons,note(className?className+' · '+origin:origin)),'report');
  if(!p||!c){
    panel.append(el('p','year-note',uiText('insight.privacy',undefined,advancedAnalyticsTextHy)));
  }else{
    panel.append(group(stat(uiText('insight.enrolled',undefined,advancedAnalyticsTextHy),value(p.enrolled)),
      stat(uiText('insight.active',undefined,advancedAnalyticsTextHy),value(p.active)),stat(uiText('insight.completed',undefined,advancedAnalyticsTextHy),value(p.completed))),
      note(uiText('insight.limits',undefined,advancedAnalyticsTextHy)));
    const scores=mark(el('div','insight-content',el('h4','',uiText('insight.results',undefined,advancedAnalyticsTextHy))),'scores');
    if(p.byUnit.length)for(const u of p.byUnit)scores.append(detail(u.title,attainment(u)));
    else scores.append(attainment(p));
    scores.append(detail(uiText('insight.method',undefined,advancedAnalyticsTextHy),note(uiText('insight.scoresRule',undefined,advancedAnalyticsTextHy)),
      note(uiText('insight.confidence',undefined,advancedAnalyticsTextHy))));
    panel.append(scores,participation(p),support(c,p,teacher),curriculum(c),questions(c));
    if(!teacher){
      const b=data.benchmark;
      panel.append(detail(uiText('insight.benchmark',undefined,advancedAnalyticsTextHy),b?
        note(uiText('insight.range',{n:b.groups,low:percent(b.lower),high:percent(b.upper)},advancedAnalyticsTextHy)):insufficient(),
        note(uiText('insight.benchmarkRule',undefined,advancedAnalyticsTextHy))));
    }
    if(p.truncated||c.truncated)panel.append(note(uiText('insight.limited',undefined,advancedAnalyticsTextHy)));
  }
  root.replaceChildren(panel);
  title.focus();
}
