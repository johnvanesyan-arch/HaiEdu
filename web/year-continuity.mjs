import {uiText} from './interface-locale.mjs';
import {yearContinuityTextHy} from './year-continuity-copy.hy.mjs';

function element(tag, text, style) {
  const node=document.createElement(tag);
  if(style)node.className=style;
  if(text!=null)node.textContent=text;
  return node;
}
function box(style,...contents){
  const node=element('div',null,style);
  node.append(...contents);
  return node;
}
const note=text=>element('p',text,'year-muted');
const panel=(...contents)=>box('year-panel',...contents);
const actions=(...contents)=>box('year-actions',...contents);
const stat=(label,count)=>box('year-stat',element('span',label),element('strong',count));
function control(tag,id){
  const node=element(tag);
  node.dataset.testid='year-'+id;
  return node;
}
function button(id,text,click,style='ghost'){
  const node=control('button',id);
  node.type='button';
  node.className=style;
  node.textContent=text;
  node.addEventListener('click',click);
  return node;
}
function field(text,node){
  const label=element('label');
  if(node.type==='checkbox')label.append(node,element('span',text));
  else label.append(text,node);
  return label;
}
function select(id,pairs){
  const node=control('select',id);
  node.add(new Option(uiText('continuity.choose',undefined,yearContinuityTextHy),''));
  for(const [key,text] of pairs)node.add(new Option(text,key));
  return node;
}
function confirm(id,caption,label,submit,danger=false){
  const checkbox=control('input',id+'-check');
  checkbox.type='checkbox';
  const send=button(id,label,()=>{if(checkbox.checked)submit()},danger?'year-danger':'');
  send.disabled=true;
  checkbox.addEventListener('change',()=>{send.disabled=!checkbox.checked});
  return panel(field(caption,checkbox),actions(send));
}
const expiry=iso=>note(uiText('continuity.until',{time:new Intl.DateTimeFormat('hy-AM',{
  day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
}).format(new Date(iso))},yearContinuityTextHy));
const reference=id=>element('p',uiText('continuity.case',{id},yearContinuityTextHy),'year-case');
const school=code=>element('strong',uiText('continuity.school',{code},yearContinuityTextHy));
const groupName=group=>String(group.grade)+group.designation;
const stages=new Map([
  ['none',uiText('continuity.none',undefined,yearContinuityTextHy)],['pending',uiText('continuity.pending',undefined,yearContinuityTextHy)],['issued',uiText('continuity.issued',undefined,yearContinuityTextHy)],
  ['securing',uiText('continuity.securing',undefined,yearContinuityTextHy)],['notifying',uiText('continuity.notifying',undefined,yearContinuityTextHy)],['completed',uiText('continuity.completed',undefined,yearContinuityTextHy)],
  ['cancelling',uiText('continuity.cancelling',undefined,yearContinuityTextHy)],['cancelled',uiText('continuity.cancelled',undefined,yearContinuityTextHy)],
]);

// One operation owns the view at a time. Leaving the screen invalidates
// callbacks. After an uncertain write a retry reuses the same request ID.
export function mountYearContinuity({screen,role,workspace,root,api,notice,current,refresh,departureMember,onMembershipChange,openWork}){
  let busy=false;
  const surface=element('fieldset',null,'year-operation');
  root.replaceChildren(surface);
  const requireValid=value=>{if(!value)throw Error(uiText('continuity.changed',undefined,yearContinuityTextHy))};
  async function run(action,fields,paint,write=false){
    if(busy||!current())return;
    busy=surface.disabled=true;
    const directory=action==='transitionDirectory';
    if(directory)surface.replaceChildren(note(uiText('continuity.loading',undefined,yearContinuityTextHy)));
    else notice(write?uiText('continuity.wait',undefined,yearContinuityTextHy):uiText('continuity.loading',undefined,yearContinuityTextHy));
    let committed=false;
    try{
      const data=await api(action,fields);
      if(!current())return;
      committed=write;
      if(!directory)notice('');
      await paint(data);
    }catch(error){
      if(!current())return;
      notice(error.status?error.message:uiText('continuity.changed',undefined,yearContinuityTextHy),'error');
      if(!committed&&error.status===503){
        surface.replaceChildren(actions(button('operation-retry',uiText('continuity.retry',undefined,yearContinuityTextHy),()=>run(action,fields,paint,write))));
      }else{
        surface.replaceChildren(actions(button('operation-update',uiText('continuity.update',undefined,yearContinuityTextHy),()=>refresh())));
      }
    }finally{
      busy=surface.disabled=false;
    }
  }
  function done(text){
    notice(text,'success');
    onMembershipChange?.();
    return refresh();
  }
  if(screen==='analytics'){
    const scope=role==='student'?null:workspace.context.schoolId;
    const download=(action,fields,accept)=>run(action,fields,async data=>{
      requireValid(data?.readOnly===true&&data.role===role&&accept(data));
      const {downloadReport}=await import('./report-download.mjs');
      if(!current())return;
      downloadReport(data);
      notice(uiText('continuity.download',undefined,yearContinuityTextHy),'success');
    });
    const historyDownload=()=>download('exportHistory',{schoolId:null},data=>
      data.version==='history-24-v1'&&Array.isArray(data.events));
    let timelineOffset=0;
    const profile=(action,offset,indexOffset)=>run(action,{schoolId:null,offset},async result=>{
      requireValid(role==='student'&&result?.role===role&&result.readOnly===true&&result.offset===offset);
      const {renderLearnerProfile}=await import('./learner-profile.mjs');
      if(action==='learnerProfile')timelineOffset=offset;
      if(current())renderLearnerProfile({root:surface,action,result,timelineOffset,historyDownload,back:()=>page(null,indexOffset,0,true),
        navigate:(next,start)=>profile(next,start,indexOffset)});
    });
    const advanced=(target,row,offset,indexOffset,key)=>{
      const fields={yearId:target.yearId,releaseId:row.releaseId,assignmentId:role==='teacher'?row.assignmentId:null};
      const matches=data=>data.version==='analytics-24-v1'&&data.scope===target.scope&&
        data.yearLabel===target.label&&data.subject===row.subject&&data.grade===row.grade&&data.releaseNumber===row.releaseNumber;
      return run('advancedAnalytics',fields,async data=>{
        requireValid(data?.readOnly===true&&data.role===role&&matches(data)&&data.schoolId===scope&&
          data.yearId===fields.yearId&&data.assignmentId===fields.assignmentId&&data.releaseId===fields.releaseId);
        const {renderAnalytics}=await import('./advanced-analytics.mjs');
        // A retired release can have a valid historical report but cannot
        // receive new work. Keep the report usable when the directory is down.
        let intervene=null;
        if(current()&&role==='teacher'&&data.canIntervene===true&&target.scope==='current'){
          try{
            const result=await api('intervention',{command:{op:'directory',yearId:target.yearId,classId:row.classId}});
            if(result.choices.some(c=>c.assignmentId===fields.assignmentId&&c.releaseId===fields.releaseId))
              intervene=()=>openWork(fields,row.title);
          }catch{ /* Optional action unavailable. */ }
        }
        if(current())renderAnalytics({root:surface,data,className:role==='teacher'?row.title:null,intervene,
          back:()=>page(target,offset,indexOffset,key),download:()=>download('exportAnalytics',fields,matches)});
      });
    };
    const page=(target,offset=0,indexOffset=0,returning=false)=>{
      const schoolId=target?.schoolId??scope;
      const yearId=target?.yearId??null;
      const fields={schoolId,yearId,offset};
      void run('analytics',fields,result=>{
        requireValid(result?.role===role&&result.readOnly===true&&result.offset===offset);
        const controls=actions();
        if(offset)controls.append(button('results-prev',uiText('continuity.previous',undefined,yearContinuityTextHy),()=>page(target,offset-20,indexOffset)));
        if(result.hasMore)controls.append(button('results-next',uiText('continuity.next',undefined,yearContinuityTextHy),()=>page(target,offset+20,indexOffset)));
        if(!target){
          const list=panel(element('h3',uiText('continuity.years',undefined,yearContinuityTextHy)));
          for(const year of result.years){
            requireValid(year.schoolId&&year.yearId&&(!scope||year.schoolId===scope));
            const heading=year.schoolName+' · '+year.label;
            list.append(box('year-row',button('result-year',heading,()=>page(year,0,offset)),
              element('span',year.scope==='current'?uiText('continuity.current',undefined,yearContinuityTextHy):uiText('continuity.history',undefined,yearContinuityTextHy),'year-tag is-muted')));
          }
          if(!result.years.length)list.append(note(uiText('continuity.noYear',undefined,yearContinuityTextHy)));
          if(role==='student'&&result.learnerProfile===true){
            const open=button('profile',uiText('continuity.profile',undefined,yearContinuityTextHy),
              ()=>profile('learnerProfile',0,offset),'primary');
            surface.replaceChildren(actions(open),list,controls);
            if(returning)requestAnimationFrame(()=>{if(current()&&open.isConnected)open.focus()});
          }else surface.replaceChildren(list,controls);
          return;
        }
        requireValid(result.schoolId===schoolId&&result.yearId===yearId&&result.scope===target.scope);
        const list=panel(actions(button('result-years',uiText('continuity.years',undefined,yearContinuityTextHy),()=>page(null,indexOffset))),
          element('h3',result.schoolName+' · '+result.label),note(uiText('continuity.scope',undefined,yearContinuityTextHy)));
        if(!result.rows.length)list.append(note(uiText('continuity.empty',undefined,yearContinuityTextHy)));
        const reports=new Set();
        for(const row of result.rows){
          requireValid(row.classId&&row.assignmentId&&row.programmeId&&row.releaseId&&row.unitId&&
            [row.sessions,row.completed,row.mastered].every(n=>Number.isSafeInteger(n)&&n>=0));
          const card=panel(element('h4',row.title+' · '+row.subject+' · '+row.unitTitle),
            note(uiText('continuity.version',{number:row.releaseNumber},yearContinuityTextHy)),
            box('year-results',stat(uiText('continuity.sessions',undefined,yearContinuityTextHy),row.sessions),stat(uiText('continuity.finished',undefined,yearContinuityTextHy),row.completed),stat(uiText('continuity.mastered',undefined,yearContinuityTextHy),row.mastered)));
          if(result.advancedAnalytics===true&&['teacher','school_admin'].includes(role)){
            const key=(role==='teacher'?row.assignmentId+'/':'')+row.releaseId;
            if(!reports.has(key)){
              reports.add(key);
              const open=button('advanced',role==='teacher'?uiText('continuity.classReport',undefined,yearContinuityTextHy)
                :uiText('continuity.schoolReport',undefined,yearContinuityTextHy),()=>advanced(target,row,offset,indexOffset,key));
              card.append(actions(open));
              if(returning===key)requestAnimationFrame(()=>{if(current()&&open.isConnected)open.focus()});
            }
          }
          card.dataset.testid='year-result-row';
          list.append(card);
        }
        surface.replaceChildren(list,controls);
      });
    };
    page(null);
    return;
  }

  requireValid(role==='school_admin');
  function recovery(studentId,container){
    const status=data=>{
      requireValid(stages.has(data.status));
      const update=button('recovery-refresh',uiText('continuity.update',undefined,yearContinuityTextHy),()=>recovery(studentId,container));
      container.replaceChildren(element('strong',stages.get(data.status)),actions(update));
      if(data.caseId)container.append(reference(data.caseId));
      if(data.notice==='notified')container.append(note(uiText('continuity.notified',undefined,yearContinuityTextHy)));
      if(data.notice==='unavailable')container.append(note(uiText('continuity.unavailable',undefined,yearContinuityTextHy)));
      if(['none','completed','cancelled'].includes(data.status)){
        const requestId=crypto.randomUUID();
        container.append(note(uiText('continuity.private',undefined,yearContinuityTextHy)),confirm('recovery-open',uiText('continuity.verified',undefined,yearContinuityTextHy),uiText('continuity.open',undefined,yearContinuityTextHy),()=>
          run('openRecovery',{studentId,requestId,verificationConfirmed:true},status,true)));
      }else if(['pending','issued'].includes(data.status)){
        container.append(expiry(data.expiresAt),confirm('recovery-stop',uiText('continuity.stopCheck',undefined,yearContinuityTextHy),uiText('continuity.stop',undefined,yearContinuityTextHy),()=>
          run('cancelRecovery',{studentId,caseId:data.caseId},status,true),true));
      }
    };
    void run('recoveryStatus',{studentId},status);
  }

  function departure(member,container){
    const student=member.role==='student';
    const mode=select('departure-kind',student?[['transfer',uiText('continuity.transfer',undefined,yearContinuityTextHy)],['leave',uiText('continuity.leave',undefined,yearContinuityTextHy)]]:[['leave',uiText('continuity.leave',undefined,yearContinuityTextHy)]]);
    const sub=panel();
    container.append(field(uiText('continuity.selectAction',undefined,yearContinuityTextHy),mode),sub);
    mode.addEventListener('change',()=>{
      sub.replaceChildren();
      if(!mode.value)return;
      const transfer=mode.value==='transfer';
      const code=control('input','destination');
      code.maxLength=32;
      code.autocomplete='off';
      const result=panel();
      const clear=()=>{notice('');result.replaceChildren()};
      code.addEventListener('input',clear);
      if(transfer)sub.append(note(uiText('continuity.transferHint',undefined,yearContinuityTextHy)),field(uiText('continuity.destination',undefined,yearContinuityTextHy),code));
      const preview=button('departure-preview',uiText('continuity.preview',undefined,yearContinuityTextHy),()=>{
        clear();
        const destination=transfer?code.value.trim().toUpperCase():null;
        if(transfer&&!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(destination))return notice(uiText('continuity.invalidCode',undefined,yearContinuityTextHy),'error');
        const fields={membershipId:member.membershipId,destination};
        void run('previewDeparture',fields,data=>{
          requireValid(data.membershipId===fields.membershipId&&data.destination===destination&&data.role===member.role);
          result.append(element('h3',uiText('continuity.review',undefined,yearContinuityTextHy)),element('strong',data.name));
          if(transfer)result.append(school(destination));
          result.append(box('year-results',
            stat(uiText('continuity.placements',undefined,yearContinuityTextHy),data.placements),stat(uiText('continuity.enrollments',undefined,yearContinuityTextHy),data.enrollments),
            stat(uiText('continuity.assignments',undefined,yearContinuityTextHy),data.assignments),stat(uiText('continuity.grants',undefined,yearContinuityTextHy),data.grants),
            stat(uiText('continuity.invites',undefined,yearContinuityTextHy),data.invitations+data.joinCodes),stat(uiText('continuity.unfinished',undefined,yearContinuityTextHy),data.unfinished)));
          if(data.blocked)return result.append(element('p',uiText('continuity.blocked',undefined,yearContinuityTextHy),'year-note'));
          const decision={...fields,revision:data.revision,requestId:crypto.randomUUID()};
          result.append(note(uiText('continuity.endHint',undefined,yearContinuityTextHy)),confirm('departure-confirm',uiText('continuity.check',undefined,yearContinuityTextHy),transfer?uiText('continuity.send',undefined,yearContinuityTextHy):uiText('continuity.leave',undefined,yearContinuityTextHy),()=>
            run('confirmDeparture',decision,receipt=>{
              requireValid(receipt.status===(transfer?'offered':'ended'));
              return done(transfer?uiText('continuity.offered',undefined,yearContinuityTextHy):uiText('continuity.departed',undefined,yearContinuityTextHy));
            },true),!transfer));
        });
      });
      sub.append(actions(preview),result);
    });
    const placement=student&&workspace.students.find(s=>s.id===member.studentId);
    if(placement&&workspace.subjects.length){
      const subject=select('placement-subject',workspace.subjects.map(s=>[s.id,s.name]));
      const approve=button('subject-approve',uiText('continuity.approve',undefined,yearContinuityTextHy),()=>{
        if(subject.value)void run('approveSubject',{placementId:placement.placementId,subjectId:subject.value},
          ()=>done(uiText('continuity.subjectDone',undefined,yearContinuityTextHy)),true);
      });
      approve.disabled=true;
      subject.addEventListener('change',()=>{approve.disabled=!subject.value});
      container.append(box('year-grid',field(uiText('continuity.subject',undefined,yearContinuityTextHy),subject),approve));
    }
  }
  function transferCard(item,directory,incoming){
    const card=panel(school(item.schoolCode),reference(item.caseId),expiry(item.expiresAt));
    if(incoming){
      const groups=new Map(directory.groups.map(g=>[g.groupId,groupName(g)]));
      const group=select('receive-group',groups);
      const result=panel();
      const preview=button('receive-preview',uiText('continuity.preview',undefined,yearContinuityTextHy),()=>{
        if(!group.value)return;
        const fields={caseId:item.caseId,groupId:group.value};
        void run('previewTransfer',fields,data=>{
          requireValid(data.groupId===fields.groupId&&data.caseId===item.caseId&&data.schoolCode===item.schoolCode);
          const decision={...fields,revision:data.revision,requestId:crypto.randomUUID()};
          result.replaceChildren(element('strong',item.schoolCode+' → '+groups.get(group.value)),
            confirm('receive-confirm',uiText('continuity.check',undefined,yearContinuityTextHy),uiText('continuity.accept',undefined,yearContinuityTextHy),()=>
              run('acceptTransfer',decision,receipt=>{
                requireValid(receipt.status==='accepted'&&receipt.caseId===item.caseId);
                return done(uiText('continuity.accepted',undefined,yearContinuityTextHy));
              },true)));
        });
      });
      preview.disabled=true;
      group.addEventListener('change',()=>{preview.disabled=!group.value;result.replaceChildren()});
      card.append(note(uiText('continuity.receiveHint',undefined,yearContinuityTextHy)),box('year-grid',field(uiText('continuity.group',undefined,yearContinuityTextHy),group),preview),result);
    }else{
      const person=directory.members.find(m=>m.membershipId===item.membershipId);
      if(person)card.prepend(element('h4',person.name));
    }
    const cancel={caseId:item.caseId,requestId:crypto.randomUUID()};
    card.append(confirm('transfer-stop',uiText('continuity.stopCheck',undefined,yearContinuityTextHy),uiText('continuity.stop',undefined,yearContinuityTextHy),()=>
      run('cancelTransfer',cancel,receipt=>{
        requireValid(receipt.status==='cancelled'&&receipt.caseId===item.caseId);
        return done(uiText('continuity.stopped',undefined,yearContinuityTextHy));
      },true),true));
    return card;
  }
  void run('transitionDirectory',{},data=>{
    const recovering=screen==='recovery';
    const members=data.members.filter(m=>!recovering||m.role==='student'&&m.recoveryEligible!==false);
    const picker=select('member',members.map(m=>[m.membershipId,
      (m.role==='student'?uiText('continuity.student',undefined,yearContinuityTextHy):uiText('continuity.teacher',undefined,yearContinuityTextHy))+' · '+(m.name||'—')+' · '+m.membershipId.slice(-8)]));
    const editor=panel();
    picker.addEventListener('change',()=>{
      notice('');
      editor.replaceChildren();
      const member=members.find(m=>m.membershipId===picker.value);
      if(!member)return;
      const content=panel();
      editor.append(element('strong',member.name),element('p',
        uiText('continuity.reference',{id:member.membershipId},yearContinuityTextHy),'year-case'),content);
      if(recovering)recovery(member.studentId,content);
      else departure(member,content);
    });
    surface.replaceChildren(actions(element('strong',uiText('continuity.code',{code:data.schoolCode},yearContinuityTextHy)),
      button('directory-update',uiText('continuity.update',undefined,yearContinuityTextHy),()=>refresh())));
    if(recovering)surface.append(note(uiText('continuity.recoverHint',undefined,yearContinuityTextHy)));
    surface.append(field(uiText('continuity.member',undefined,yearContinuityTextHy),picker),editor);
    if(recovering)return;
    if(departureMember&&members.some(m=>m.role==='teacher'&&m.membershipId===departureMember)){
      picker.value=departureMember;
      picker.dispatchEvent(new Event('change'));
    }
    for(const [items,title,incoming] of [[data.incoming,uiText('continuity.incoming',undefined,yearContinuityTextHy),true],[data.outgoing,uiText('continuity.outgoing',undefined,yearContinuityTextHy),false]]){
      if(items.length)surface.append(panel(element('h3',title),...items.map(item=>transferCard(item,data,incoming))));
    }
  });
}
