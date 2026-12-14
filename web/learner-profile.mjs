import {uiText} from './interface-locale.mjs';
import {learnerProfileTextHy} from './learner-profile-copy.hy.mjs';

function element(tag,style,...children){
  const node=document.createElement(tag);
  if(style)node.className=style;
  node.append(...children);
  return node;
}
function identify(node,name){
  node.dataset.testid='profile-'+name;
  return node;
}
function button(name,title,click){
  const node=identify(element('button','ghost',title),name);
  node.type='button';
  node.addEventListener('click',click);
  return node;
}
const note=text=>element('p','year-muted',text);
const lesson=entry=>entry.grade===1
  ?uiText('profile.firstGrade',{subject:entry.subject},learnerProfileTextHy)
  :uiText('profile.lesson',{subject:entry.subject,grade:entry.grade},learnerProfileTextHy);
const version=entry=>uiText('profile.version',{version:entry.releaseNumber},learnerProfileTextHy);
const modes=new Map([
  ['practice',uiText('profile.practice',undefined,learnerProfileTextHy)],
  ['diagnostic',uiText('profile.diagnostic',undefined,learnerProfileTextHy)],
  ['chapter_review',uiText('profile.chapterReview',undefined,learnerProfileTextHy)],
  ['mastery_check',uiText('profile.mastery',undefined,learnerProfileTextHy)],
]);
const date=new Intl.DateTimeFormat('hy-AM',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Yerevan'});

function activity(entry){
  const {day,month,year}=Object.fromEntries(date.formatToParts(new Date(entry.completedAt)).map(p=>[p.type,p.value]));
  const when=element('time','',day+'.'+month+'.'+year);
  when.dateTime=entry.completedAt;
  const heading=element('div','profile-line',element('strong','',entry.yearLabel),when);
  const body=element('div','profile-body',note(entry.schoolName),element('h4','',lesson(entry)),
    element('p','',entry.unitTitle+' · '+modes.get(entry.mode)));
  if(entry.passed===true)body.append(element('span','year-tag is-ready',uiText('profile.passed',undefined,learnerProfileTextHy)));
  if(entry.passed===false)body.append(element('span','year-tag is-waiting',uiText('profile.failed',undefined,learnerProfileTextHy)));
  const details=identify(element('details','profile-details',
    element('summary','',uiText('profile.details',undefined,learnerProfileTextHy))),'details');
  if(entry.skills.length)details.append(element('ul','',...entry.skills.map(s=>element('li','',s.name))));
  details.append(note(version(entry)),note(uiText('profile.model',{version:entry.modelVersion},learnerProfileTextHy)));
  body.append(details);
  return identify(element('li','profile-entry',heading,body),'event');
}

function connection(link){
  const side=(label,skill)=>element('div','profile-body',element('span','year-tag',label),
    element('h4','',skill.name),element('p','',lesson(skill)),note(version(skill)));
  const pair=element('div','profile-pair',
    side(uiText('profile.foundation',undefined,learnerProfileTextHy),link.source),
    side(uiText('profile.target',undefined,learnerProfileTextHy),link.target));
  return identify(element('li','profile-entry',pair,
    element('div','profile-line',uiText('profile.connection',{version:link.version},learnerProfileTextHy))),'link');
}

// The server owns authorisation, chronology and every relationship. Never
// infer connections or current mastery from a partial page of past results.
export function renderLearnerProfile({root,action,result,navigate,back,timelineOffset,historyDownload}){
  const history=action==='learnerProfile';
  const entries=history?result.events:result.links;
  const timeline=uiText('profile.timeline',undefined,learnerProfileTextHy);
  const links=uiText('profile.links',undefined,learnerProfileTextHy);
  const title=element('h3','',history?timeline:links);
  title.tabIndex=-1;
  const actions=element('div','year-actions',
    button('back',uiText('profile.back',undefined,learnerProfileTextHy),back),
    history?button('links',links,()=>navigate('learnerLinks',0)):button('timeline',timeline,()=>navigate('learnerProfile',timelineOffset)));
  if(history&&result.historyExport===true&&entries.length){
    actions.append(button('export',uiText('profile.export',undefined,learnerProfileTextHy),historyDownload));
  }
  const intro=note(history?uiText('profile.intro',undefined,learnerProfileTextHy)
    :uiText('profile.linkIntro',undefined,learnerProfileTextHy));
  const list=entries.length?element(history?'ol':'ul','profile-list',...entries.map(history?activity:connection))
    :element('p','year-row',history?uiText('profile.empty',undefined,learnerProfileTextHy)
      :uiText('profile.noLinks',undefined,learnerProfileTextHy));
  const controls=element('div','year-actions');
  if(result.offset||result.hasMore){
    controls.append(note(uiText('profile.page',{page:1+result.offset/20},learnerProfileTextHy)));
    if(result.offset)controls.append(button('prev',uiText('profile.prev',undefined,learnerProfileTextHy),()=>navigate(action,result.offset-20)));
    if(result.hasMore&&result.offset<100000)controls.append(button('next',uiText('profile.next',undefined,learnerProfileTextHy),()=>navigate(action,result.offset+20)));
  }
  root.replaceChildren(element('section','year-panel',title,actions,intro,list,controls));
  title.focus();
}
