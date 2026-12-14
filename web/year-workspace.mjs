import {uiText} from './interface-locale.mjs';
import {yearWorkspaceTextHy} from './year-workspace-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';

function element(tag,cls,text) {
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
}
function button(text,id,action) {
  const node=element('button','ghost',text);
  node.type='button';
  node.dataset.testid=id;
  node.addEventListener('click',action);
  return node;
}
function field(caption,control) {
  const label=element('label');
  label.append(element('span','',caption),control);
  return label;
}
function row(name,status,kind) {
  const line=element('li','year-row');
  line.append(element('strong','',name));
  if(status)line.append(element('span','year-tag '+kind,status));
  return line;
}
const messages={
  enrolled:uiText('schoolYear.ready',undefined,yearWorkspaceTextHy),
  classroom_missing:uiText('schoolYear.missing',undefined,yearWorkspaceTextHy),
  programme_unpublished:uiText('schoolYear.unpublished',undefined,yearWorkspaceTextHy),
  teacher_unavailable:uiText('schoolYear.teacher',undefined,yearWorkspaceTextHy),
  year_inactive:uiText('schoolYear.inactive',undefined,yearWorkspaceTextHy),
  ended:uiText('schoolYear.ended',undefined,yearWorkspaceTextHy),
  archived:uiText('schoolYear.archive',undefined,yearWorkspaceTextHy),
  pending:uiText('schoolYear.pending',undefined,yearWorkspaceTextHy),
};
function failure(code,status,rate) {
  let text=uiText('schoolYear.failed',undefined,yearWorkspaceTextHy);
  if(status===403||status===401)text=uiText('schoolYear.denied',undefined,yearWorkspaceTextHy);
  else if(code==='analytics_limit')text=uiText('schoolYear.reportLimit',undefined,yearWorkspaceTextHy);
  else if(status===400)text=uiText('schoolYear.invalid',undefined,yearWorkspaceTextHy);
  else if(code==='year_setup_conflict')text=uiText('schoolYear.overlap',undefined,yearWorkspaceTextHy);
  else if(code==='unfinished_work_unresolved')text=uiText('schoolYear.interrupted',undefined,yearWorkspaceTextHy);
  else if(code==='placement_roster_empty')text=uiText('schoolYear.empty',undefined,yearWorkspaceTextHy);
  else if(/reconciliation|handover_review/.test(code))text=uiText('schoolYear.review',undefined,yearWorkspaceTextHy);
  else if(status===409)text=uiText('schoolYear.changed',undefined,yearWorkspaceTextHy);
  return Object.assign(new Error(rate||text),{code,status});
}

function student(root,{summary,readOnly}) {
  const box=element('section','year-panel');
  const waiting=summary.placement==='pending';
  const grade=waiting?uiText('schoolYear.waiting',undefined,yearWorkspaceTextHy)
    :uiText('schoolYear.placement',{grade:String(summary.grade),group:summary.designation},yearWorkspaceTextHy);
  const heading=element('h3','year-grade',grade);
  heading.dataset.testid='year-placement';
  box.append(heading);
  if(waiting)box.append(element('p','year-note',uiText('schoolYear.waitingHelp',undefined,yearWorkspaceTextHy)));
  else {
    if(summary.placement==='programme_unpublished')box.append(element('p','year-note',messages.programme_unpublished));
    box.append(element('h4','',uiText('schoolYear.subjects',undefined,yearWorkspaceTextHy)));
    const list=element('ul','year-list');
    for(const item of summary.subjects){
      const state=readOnly?'archived':item.state;
      const label=Object.hasOwn(messages,state)?messages[state]:messages.pending;
      list.append(row(item.name,label,state==='enrolled'?'is-ready':readOnly||state==='ended'?'is-muted':'is-waiting'));
    }
    box.append(list.childElementCount?list:element('p','year-muted',readOnly
      ?uiText('schoolYear.noOlderSubjects',undefined,yearWorkspaceTextHy)
      :uiText('schoolYear.noSubjects',undefined,yearWorkspaceTextHy)));
  }
  root.append(box);
}

function teaching(root,context,openClass,openWork) {
  const panel=element('section','year-panel');
  panel.append(element('h3','',context.readOnly?uiText('schoolYear.classes',undefined,yearWorkspaceTextHy)
    :uiText('schoolYear.mine',undefined,yearWorkspaceTextHy)));
  const list=element('ul','year-list');
  for(const room of context.summary.classes){
    const item=row(room.title);
    if(!context.readOnly&&openClass)item.append(button(uiText('schoolYear.details',undefined,yearWorkspaceTextHy),
      'year-class-open',()=>openClass(room)));
    if(!context.readOnly&&openWork)item.append(button(uiText('schoolYear.interventions',undefined,yearWorkspaceTextHy),
      'year-class-work',()=>openWork({yearId:context.yearId,classId:room.classId},room.title)));
    list.append(item);
  }
  panel.append(list.childElementCount?list:element('p','year-muted',uiText('schoolYear.noClasses',undefined,yearWorkspaceTextHy)));
  root.append(panel);
}

function creator({root,workspace,api,notice,current,refresh}) {
  const options=workspace.programmes;
  const form=element('form','year-panel');
  form.append(element('h3','',uiText('schoolYear.new',undefined,yearWorkspaceTextHy)));
  root.append(form);
  if(!options.length){
    form.append(element('p','year-note',uiText('schoolYear.noOptions',undefined,yearWorkspaceTextHy)));
    return;
  }
  const grid=element('div','year-grid');
  function select(caption,id){
    const control=element('select');
    control.required=true;
    control.dataset.testid=id;
    grid.append(field(caption,control));
    return control;
  }
  const subject=select(uiText('schoolYear.subject',undefined,yearWorkspaceTextHy),'year-subject');
  const grade=select(uiText('schoolYear.grade',undefined,yearWorkspaceTextHy),'year-grade');
  const group=select(uiText('schoolYear.group',undefined,yearWorkspaceTextHy),'year-designation');
  const preview=element('output','year-preview');
  preview.dataset.testid='year-generated-title';
  const send=element('button','',uiText('schoolYear.new',undefined,yearWorkspaceTextHy));
  send.type='submit';
  send.dataset.testid='year-create-class';
  const actions=element('div','year-actions');
  actions.append(send);
  form.append(element('p','year-muted',uiText('schoolYear.choose',undefined,yearWorkspaceTextHy)),grid,preview,actions);
  let busy=false;
  function fill(control,pairs){
    const choices=[...new Map(pairs)];
    control.replaceChildren(new Option(uiText('schoolYear.select',undefined,yearWorkspaceTextHy),''));
    for(const [value,name] of choices)control.add(new Option(name,value));
    control.disabled=!choices.length;
    if(choices.length===1)control.selectedIndex=1;
  }
  const bySubject=()=>options.filter(p=>p.subjectId===subject.value);
  const programmes=()=>bySubject().filter(p=>p.gradeId===grade.value);
  function selected(){
    const matches=programmes();
    if(matches.length!==1||!/^[A-E]$/.test(group.value)||!matches[0].designations.includes(group.value))return null;
    return matches[0];
  }
  function update(){
    const programme=selected();
    send.disabled=busy||!programme;
    preview.hidden=!programme&&programmes().length<2;
    preview.replaceChildren();
    if(programme)preview.append(element('span','year-muted',uiText('schoolYear.preview',undefined,yearWorkspaceTextHy)),
      element('strong','',uiText('schoolYear.name',{subject:programme.subjectName,grade:String(programme.grade),group:group.value},yearWorkspaceTextHy)));
    else if(!preview.hidden)preview.textContent=uiText('schoolYear.ambiguous',undefined,yearWorkspaceTextHy);
  }
  function changeGrade(){
    const available=programmes();
    fill(group,available.length===1?available[0].designations.filter(x=>/^[A-E]$/.test(x)).map(x=>[x,x]):[]);
    update();
  }
  function changeSubject(){
    fill(grade,bySubject().map(p=>[p.gradeId,String(p.grade)]));
    changeGrade();
  }
  fill(subject,options.map(p=>[p.subjectId,p.subjectName]));
  subject.addEventListener('change',changeSubject);
  grade.addEventListener('change',changeGrade);
  group.addEventListener('change',update);
  changeSubject();
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const programme=selected();
    if(!current()||busy||!programme)return;
    busy=true;
    subject.disabled=grade.disabled=group.disabled=send.disabled=true;
    notice(uiText('schoolYear.saving',undefined,yearWorkspaceTextHy));
    try{
      const result=await api('createClassroom',{yearId:workspace.context.yearId,programmeId:programme.id,designation:group.value});
      if(!current())return;
      if(result?.status==='conflict'){
        notice(uiText('schoolYear.conflict',undefined,yearWorkspaceTextHy),'info');
        return;
      }
      if(!['existing','created'].includes(result?.status)||!result.classId)throw failure('invalid_result',503);
      notice(result.status==='existing'?uiText('schoolYear.exists',undefined,yearWorkspaceTextHy)
        :uiText('schoolYear.created',undefined,yearWorkspaceTextHy),'success');
      await refresh();
    }catch(error){if(current())notice(error.message,'error');}
    finally{
      if(current()){
        busy=false;
        subject.disabled=grade.disabled=group.disabled=false;
        update();
      }
    }
  });
}

function historyPanel({root,workspace,api,current,role,notice}) {
  const search=element('input');
  search.type='search';
  search.dataset.testid='year-history-search';
  const list=element('div','year-actions');
  const result=element('div','year-history-result');
  result.setAttribute('aria-live','polite');
  let request=0;
  async function view(item,control) {
    const ticket=++request;
    for(const btn of list.children)btn.setAttribute('aria-pressed',String(btn===control));
    result.replaceChildren(element('p','year-muted',uiText('schoolYear.loading',undefined,yearWorkspaceTextHy)));
    try{
      const past=await api('context',{historyYearId:item.id});
      if(!current()||ticket!==request)return;
      if(!past?.readOnly||past.role!==role||past.yearId!==item.id||past.schoolId!==workspace.context.schoolId)
        throw failure('year_unavailable',403);
      result.replaceChildren(element('h3','',past.label),element('span','year-tag is-muted',uiText('schoolYear.readOnly',undefined,yearWorkspaceTextHy)));
      if(role==='student')student(result,past);
      else teaching(result,past);
    } catch(error){
      if(current()&&ticket===request){
        result.replaceChildren(button(uiText('schoolYear.again',undefined,yearWorkspaceTextHy),'year-history-retry',()=>view(item,control)));
        notice(error.message,'error');
      }
    }
  }
  function filter(){
    ++request;
    list.replaceChildren();
    result.replaceChildren();
    for(const item of workspace.history.filter(h=>h.label.toLocaleLowerCase('hy').includes(search.value.trim().toLocaleLowerCase('hy')))){
      const control=button(item.label,'year-history-year',()=>view(item,control));
      list.append(control);
    }
    if(!list.childElementCount)list.append(element('p','year-muted',uiText('schoolYear.noMatch',undefined,yearWorkspaceTextHy)));
  }
  if(!workspace.history.length){
    root.append(element('p','year-note',uiText('schoolYear.emptyHistory',undefined,yearWorkspaceTextHy)));
    return;
  }
  root.append(field(uiText('schoolYear.find',undefined,yearWorkspaceTextHy),search),list,result);
  search.addEventListener('input',filter);
  filter();
  list.firstElementChild.click();
}

export function mountYearWorkspace({root,schoolId,role,command,isCurrent=()=>true,openClass,initial='current',historyOnly=false,showPlacement=false,onChange,departureMember,onMembershipChange}){
  if(historyOnly && (role!=='student'||schoolId!=null))throw failure('year_unavailable',403);
  const container=element('section','year-workspace');
  container.dataset.testid='year-workspace';
  container.dataset.role=role;
  const head=element('header','year-header');
  const status=element('p','year-status');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  const body=element('div','year-content');
  container.append(head,status,body);
  root.replaceChildren(container);
  let disposed=false,version=0,cleanup,workspace,screen=initial;
  const state={};
  let classWork;
  const alive=()=>!disposed&&isCurrent()&&root.contains(container);
  const notice=(text,kind='info')=>{
    status.dataset.kind=kind;
    status.textContent=text;
    status.hidden=!text;
  };
  async function invoke(action,fields={}){
    if(!alive())throw failure('year_unavailable',403);
    let result;
    try{
      // Only the learner's read-only report can select a previous school.
      const scope=role==='student'&&['analytics','learnerProfile','learnerLinks','exportHistory'].includes(action)?fields.schoolId:schoolId;
      result=await command({...fields,action,schoolId:scope});
    }
    catch{throw failure('year_service_unavailable',503);}
    if(!alive())throw failure('year_unavailable',403);
    if(result?.status!==200)throw failure(result?.error,result?.status,result?.rate);
    return result.data;
  }
  const reset=()=>{
    version++;
    if(typeof cleanup==='function')cleanup();
    cleanup=undefined;
    head.replaceChildren();
    body.replaceChildren();
    return version;
  };
  function unavailable(error){
    reset();
    workspace=null;
    notice(error.message,'error');
    body.append(button(uiText('schoolYear.again',undefined,yearWorkspaceTextHy),'year-retry',()=>load()));
  }
  async function render(next,focus=true){
    if(!alive()||!workspace)return;
    const v=reset();
    const current=()=>alive()&&version===v;
    screen=next;
    const {context}=workspace;
    const old=screen==='history';
    const reports=screen==='analytics';
    const work=screen==='work'&&(role==='student'?workspace.interventions===true:role==='teacher'&&workspace.interventions===true&&
      classWork?.fields.yearId===context.yearId);
    if(screen==='work'&&!work)screen='current';
    const managing=role==='school_admin'&&(screen==='transfers'||screen==='recovery');
    const titles={
      analytics:uiText('schoolYear.results',undefined,yearWorkspaceTextHy),
      transfers:uiText('schoolYear.transfers',undefined,yearWorkspaceTextHy),
      recovery:uiText('schoolYear.recovery',undefined,yearWorkspaceTextHy),
    };
    const title=element('div','year-heading');
    const workTitle=role==='teacher'?uiText('schoolYear.interventions',undefined,yearWorkspaceTextHy)
      :uiText('schoolYear.assigned',undefined,yearWorkspaceTextHy);
    const heading=element('h2','',work?workTitle:reports||managing?titles[screen]:old?(role==='teacher'?uiText('schoolYear.classes',undefined,yearWorkspaceTextHy)
      :uiText('schoolYear.history',undefined,yearWorkspaceTextHy)):context.label);
    heading.tabIndex=-1;
    title.append(element('span','year-eyebrow',old||reports?uiText('schoolYear.readOnly',undefined,yearWorkspaceTextHy)
      :uiText('schoolYear.current',undefined,yearWorkspaceTextHy)),heading);
    if(workspace.schoolName&&!(reports&&role==='student'))title.append(element('p','year-school',workspace.schoolName));
    head.append(title);
    const nav=element('div','year-actions year-tools');
    const go=where=>()=>{
      // Only a user-initiated departure can be declined. A change of
      // school year, account or classroom access must still reset the view.
      if(work&&cleanup?.canLeave?.()===false)return;
      notice('');
      void render(where);
    };
    if(work){
      nav.append(button(uiText('schoolYear.manage',undefined,yearWorkspaceTextHy),'year-tools-back',go('current')));
    }else if(reports||managing){
      if(!historyOnly)nav.append(button(uiText('schoolYear.manage',undefined,yearWorkspaceTextHy),'year-tools-back',go('current')));
    }else if(role!=='school_admin'){
      const link=button(old?uiText('schoolYear.back',undefined,yearWorkspaceTextHy)
        :role==='teacher'?uiText('schoolYear.classes',undefined,yearWorkspaceTextHy):uiText('schoolYear.history',undefined,yearWorkspaceTextHy),
        old?'year-current':'year-history',()=>{notice('');void render(old?'current':'history')});
      nav.append(link);
    }else if(screen!=='claims'){
      nav.append(button(titles.transfers,'year-transfers',go('transfers')),button(titles.recovery,'year-recovery',go('recovery')));
    }
    if(role==='student'&&screen==='current'&&workspace.interventions===true)
      nav.prepend(button(workTitle,'year-assigned',go('work')));
    if(!work&&!reports&&!managing&&screen!=='claims')nav.append(button(titles.analytics,'year-analytics',go('analytics')));
    if(nav.childElementCount)head.append(nav);
    if(focus)heading.focus({preventScroll:true});
    const api=async(action,fields)=>{
      if(!current())throw failure('year_unavailable',403);
      try{
        const data=await invoke(action,fields);
        if(!current())throw failure('year_unavailable',403);
        return data;
      } catch(e){
        if(current()&&[401,403].includes(e.status))unavailable(e);
        throw e;
      }
    };
    const openWork=(fields,className)=>{
      if(current()&&role==='teacher'&&workspace.interventions===true){classWork={fields,className};go('work')();}
    };
    const props={root:body,workspace,role,api,current,state,refresh:()=>current()?load(true):undefined,
      notice:(...args)=>{if(current())notice(...args)}};
    try{
      if(work){
        // The intervention inbox may be empty while a school placement is
        // pending. Keep the placement visible when the inbox replaces its list.
        if(role==='student'&&showPlacement){
          student(body,context);
          props.root=element('div');
          body.append(props.root);
        }
        const {mountInterventions}=await import('./interventions.mjs');
        if(current())cleanup=mountInterventions({...props,...classWork,back:role==='teacher'?go('analytics'):undefined});
      }else if(reports||managing){
        const {mountYearContinuity}=await import('./year-continuity.mjs');
        if(current()){
          cleanup=mountYearContinuity({...props,screen,departureMember,onMembershipChange,openWork});
          departureMember=undefined;
        }
      }else if(role==='school_admin'){
        if(screen==='claims'){
          const {mountYearClaims}=await import('./year-claims.mjs');
          if(current())cleanup=mountYearClaims({...props,back:()=>{notice('');void render('current')}});
        }else{
          const {mountYearAdmin}=await import('./year-admin.mjs');
          if(current())cleanup=mountYearAdmin({...props,openClaims:()=>{notice('');void render('claims')}});
        }
      }else if(old)historyPanel(props);
      else if(role==='student')student(body,context);
      else if(role==='teacher'){
        if(screen==='create')creator(props);
        teaching(body,context,openClass,workspace.interventions===true?openWork:null);
        if(screen!=='create')creator(props);
      }
    }catch{if(current())unavailable(failure('invalid_result',503));}
  }
  async function load(preserve=false){
    const v=reset();
    if(!preserve)notice('');
    if(historyOnly){
      workspace={context:null};
      return render('analytics',false);
    }
    body.append(element('p','year-muted',uiText('schoolYear.loading',undefined,yearWorkspaceTextHy)));
    try{
      const data=await invoke('workspace');
      if(!alive()||version!==v)return;
      if(data?.context?.role!==role||data.context.schoolId!==schoolId||data.context.readOnly!==false||
        !data.context.yearId||!Array.isArray(data.history))throw failure('year_unavailable',403);
      if(workspace&&workspace.context.yearId!==data.context.yearId){
        notice(uiText('schoolYear.rollover',undefined,yearWorkspaceTextHy),'success');
        screen='current';
        for(const key of Object.keys(state))delete state[key];
        onChange?.(data.context);
      }
      workspace=data;
      await render(screen,false);
    }catch(error){if(alive()&&version===v)unavailable(error);}
  }
  async function recheck(){
    if(!alive()||!workspace||document.hidden)return;
    const v=version;
    if(historyOnly)return render('analytics',false);
    try{
      const now=await invoke('context',{historyYearId:null});
      if(!alive()||version!==v)return;
      if(now?.schoolId!==schoolId||now.role!==role||now.readOnly!==false||!now.summary)
        throw failure('year_unavailable',403);
      const previous=workspace.context;
      if(now.revision!==previous.revision||now.yearId!==previous.yearId){
        await load();
      }else if(screen==='analytics'){
        await render(screen,false);
      }else if(role!=='school_admin'&&JSON.stringify(now.summary)!==JSON.stringify(previous.summary)){
        // Fulfillment and handover can change access within one year. Reuse
        // the checked context and refresh courses without a second year read.
        workspace={...workspace,context:now};
        if(screen!=='history')await render(screen,false);
        if(alive()&&workspace?.context===now)onChange?.(now);
      }
    }catch(error){
      if(alive()&&version===v){
        unavailable(error);
        if(role==='student'&&error.status===403)onChange?.(null);
      }
    }
  }
  document.addEventListener('visibilitychange',recheck);
  void load();
  return ()=>{
    disposed=true;
    document.removeEventListener('visibilitychange',recheck);
    reset();
    workspace=null;
    container.remove();
  };
}

// The existing role bootstrap must explicitly identify the school and actor.
// The server still verifies the live session for every command.
export function attachYearWorkspace({client,access,...props}){
  async function command(body){
    const {data:session}=await client.auth.getSession();
    if(session?.session?.user?.id!==access.actorId||!props.isCurrent())return {status:403};
    const {data,error}=await invokeRateAware(client,'academic-year-workspace',{body});
    if(!error)return data;
    let problem;
    try{problem=await error.context?.clone?.().json();}catch{}
    return {status:error.context?.status||error.status||503,error:problem?.error,rate:rateLimitMessage(error)};
  }
  return mountYearWorkspace({...props,schoolId:access.schoolId,historyOnly:access.historyOnly===true,command});
}
