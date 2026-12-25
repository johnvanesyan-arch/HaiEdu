// Synthetic auth and read services for the real student browser modules.
// No production credentials, learners, content or database writes.
export function installStudentHomeFixture(options = {}) {
  const id = n => `76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  const all = [
    { enrollmentId:id(1), curriculumReleaseId:id(2), unitId:id(3), subjectProgramId:id(4), unitSequence:1, subjectCode:'physics', subjectNameHy:'Ֆիզիկա', gradeLabelHy:'7-րդ դասարան', gradeNumber:7, unitTitleHy:'Բնության ուսումնասիրության ֆիզիկական մեթոդները', className:'7Ա', schoolName:'Փորձնական դպրոց Ա', academicYearLabel:'2026–2027', releaseNumber:1, extensionKey:'legacy-physics7-u01-v1' },
    { enrollmentId:id(1), curriculumReleaseId:id(20), unitId:id(5), subjectProgramId:id(4), unitSequence:2, subjectCode:'physics', subjectNameHy:'Ֆիզիկա', gradeLabelHy:'7-րդ դասարան', gradeNumber:7, unitTitleHy:'Նյութի կառուցվածքը և հատկությունները', className:'7Ա', schoolName:'Փորձնական դպրոց Ա', academicYearLabel:'2026–2027', releaseNumber:2 },
    { enrollmentId:id(6), curriculumReleaseId:id(7), unitId:id(8), subjectProgramId:id(9), unitSequence:1, subjectCode:'english', subjectNameHy:'Անգլերեն', gradeLabelHy:'7-րդ դասարան', gradeNumber:7, unitTitleHy:'Ես աշխարհում․ իմ բնավորությունն ու հագուստի ոճը', className:'7Ա', schoolName:'Փորձնական դպրոց Ա', academicYearLabel:'2026–2027', releaseNumber:1 },
    { enrollmentId:id(6), curriculumReleaseId:id(7), unitId:id(10), subjectProgramId:id(9), unitSequence:2, subjectCode:'english', subjectNameHy:'Անգլերեն', gradeLabelHy:'7-րդ դասարան', gradeNumber:7, unitTitleHy:'Երաժշտությունը մեր կյանքում', className:'7Ա', schoolName:'Փորձնական դպրոց Ա', academicYearLabel:'2026–2027', releaseNumber:1 },
    { enrollmentId:id(11), curriculumReleaseId:id(12), unitId:id(13), subjectProgramId:id(14), unitSequence:1, subjectCode:'mathematics', subjectNameHy:'Մաթեմատիկա', gradeLabelHy:'8-րդ դասարան', gradeNumber:8, unitTitleHy:'Կիրառական խնդիրների լուծում և համեմատություն', className:'8Բ', schoolName:'Փորձնական դպրոց Բ՝ երկար անվանումով', academicYearLabel:'2027–2028', releaseNumber:3 },
  ];
  if(options.allSubjects) {
    const codes=['english','physics','mathematics','armenian','chemistry','geography','biology','history','unknown'];
    all.splice(0,all.length,...codes.map((code,n)=>({...all[4],subjectCode:code,subjectNameHy:'Առարկա '+code,enrollmentId:id(200+n),subjectProgramId:id(300+n)})));
  }
  // My work: synthetic items in every state for each assigned-work source (opt-in).
  const scope={context:{enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8)},subjectName:'Անգլերեն',subjectNameHy:'Անգլերեն',className:'7Ա',unitTitle:'Բաժին 1',unitTitleHy:'Բաժին 1',schoolName:'Փորձնական դպրոց Ա',teacherName:'Ուսուցիչ Ա'};
  const workItems={
    tasks:['not_started','returned','submitted'].map((state,n)=>({...scope,id:id(600+n),title:['Նախագծի պլան','Լաբորատոր աշխատանքի շտկում','Ընթերցանության ամփոփում'][n],state,cancelled:false,response:{kind:'text'},sentAt:`2026-11-0${4-n}T09:00:00Z`})).concat([{...scope,id:id(609),title:'Չեղարկված առաջադրանք',state:'not_started',cancelled:true,response:{kind:'text'}}]),
    writing:['draft','reviewed','submitted'].map((workState,n)=>({...scope,id:id(610+n),task:{id:id(620+n),definition:{locale:'hy',title:['Գրավոր սևագիր','Ստուգված շարադրություն','Ներկայացված էսսե'][n]}},workState,available:true,assignedAt:`2026-11-0${3-n}T12:00:00Z`})),
    materials:[{...scope,id:id(630),assignedAt:'2026-11-01T08:00:00Z',status:'assigned',available:true,material:{id:id(631),version:1,provider:'teacher',definition:{title:'Լրացուցիչ վարժություններ',locale:'hy',purpose:'practice',format:'pdf'}}}],
  };
  let contexts = options.contexts ?? (options.empty ? [] : options.single ? [all[2]] : all);
  let session = options.signedOut ? null : { user:{id:options.actorId??id(90)}, access_token:'synthetic-only' };
  let failed = Boolean(options.error), held = Boolean(options.held);
  const calls = [], listeners = [], pending = [];
  const snapshot = () => ({contexts,navigationVersion:'authorized-learning-navigation-v1',...(options.schoolPlace?{schoolPlace:options.schoolPlace}:{})});
  const dashboard = body => ({
    dashboardVersion:'authorized-learning-dashboard-v1', context:contexts.find(c=>c.unitId===body.unitId),
    practiceAccess:{unlocked:!options.required}, baseline:options.required?null:{correct:12,answered:16,percent:75},
    activeSession:options.active===false || options.required ? null : {id:'synthetic-session',mode:'practice',answered:3,planned:8,policyBindingId:'synthetic-binding',targetSkillId:id(70)},
    skills:Array.from({length:6},(_,n)=>({id:id(70+n),code:'S'+n,nameHy:'Ուսումնական հմտություն',ready:options.allReady===true||n<2,mastery:options.fewAnswers&&n===2?{percent:50,evidenceCount:2,status:'insufficient_evidence'}:{percent:60,evidenceCount:5},requiredForReadiness:n!==5})),
    ...(options.lifecycle?{lifecycle:{state:options.lifecycle}}:{}),
    history:[],modes:Object.fromEntries(['diagnostic','practice','mastery_check','chapter_review'].map(mode=>[mode,{status:'configured',questions:8,hintsAllowed:mode==='practice'||mode==='chapter_review'}])),
  });
  const emit = event => listeners.forEach(listener=>listener(event,session));
  const client = {
    auth: {
      getSession:async()=>({data:{session}}),
      getUser:async()=>({data:{user:session?.user}}),
      onAuthStateChange:listener=>{listeners.push(listener);queueMicrotask(()=>listener('INITIAL_SESSION',session));return {data:{subscription:{unsubscribe(){}}}};},
      signOut:async()=>{ calls.push({name:'signOut'}); await Promise.resolve(); session=null; emit('SIGNED_OUT'); if(options.signOutHeld)await new Promise(resolve=>pending.push(resolve)); return {error:null}; },
    },
    from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{role:options.role || 'student',account_status:'active',...(options.displayName?{display_name:options.displayName}:{})}})})})}),
    functions:{invoke:async(name,{body})=>{
      calls.push({name,body});
      if(name==='get-student-classes' || (name==='get-student-dashboard' && body.navigation)) {
        if(failed) return {error:{message:'synthetic_unavailable'}};
        return {data:snapshot()};
      }
      if(name==='get-student-dashboard') {
        const result = {data:dashboard(body)};
        if(held) return new Promise(resolve=>pending.push(()=>resolve(result)));
        return result;
      }
      if(name==='manage-teacher-task-student-work'&&body.action==='inbox'){
        const result={data:{version:'teacher-task-student-work-v1',assignments:options.workItems?workItems.tasks:[],hasMore:Boolean(options.workMore),nextOffset:50}};
        if(options.holdCustomInbox)return new Promise(resolve=>pending.push(()=>resolve(result)));
        return result;
      }
      if(name==='manage-writing-assignments'&&body.action==='inbox')return {data:{version:'writing-assignments-v1',assignments:options.workItems&&body.payload?.state!=='history'?workItems.writing:[],hasMore:false,nextOffset:50}};
      if(name==='manage-resource-assignments'&&body.action==='inbox')return {data:{assignments:options.workItems&&body.payload?.state!=='history'?workItems.materials:[],hasMore:false,nextOffset:50}};
      // Opt-in combined My work list, built from the same synthetic source rows.
      if(name==='get-student-work'&&body.action==='inbox'&&options.holdWorkInbox)await new Promise(resolve=>pending.push(resolve));
      if(name==='get-student-work'&&body.action==='activity')return {data:{version:'assignment-activity-v1',role:'student',supported:true,snapshotAt:new Date().toISOString(),counts:{todo:options.activity?1:0,feedback:0},countsComplete:true,complete:true,items:options.activity?[{source:'task',kind:'assigned',id:id(600),eventId:'task:'+id(600),title:workItems.tasks[0].title,at:workItems.tasks[0].sentAt,context:scope.context,className:scope.className,teacherName:scope.teacherName,subjectName:scope.subjectName,unitTitle:scope.unitTitle}]:[]}};
      if(name==='get-student-work'&&options.combinedWork){
        if(options.combinedWork==='unavailable')return {data:{error:'service_unavailable'},error:Object.assign(new Error('Edge Function returned a non-2xx status code'),{context:{status:503}})};
        const physics={...workItems.tasks[0],id:id(640),title:'Ֆիզիկայի չափումներ',subjectName:'Ֆիզիկա',subjectNameHy:'Ֆիզիկա',unitTitle:'Գլուխ I',unitTitleHy:'Գլուխ I',context:{enrollmentId:id(1),curriculumReleaseId:id(2),unitId:id(3)},sentAt:'2026-11-05T08:00:00Z'};
        const history=body.payload?.state==='history';
        const rows=[...[physics,...workItems.tasks].map(row=>({source:'task',row})),...workItems.writing.map(row=>({source:'writing',row})),...workItems.materials.map(row=>({source:'material',row}))]
          .filter(i=>history?i.row.cancelled===true:i.row.cancelled!==true).sort((a,b)=>Date.parse(b.row.sentAt??b.row.assignedAt)-Date.parse(a.row.sentAt??a.row.assignedAt));
        const failing=options.combinedWorkSourceFail;
        return {data:{version:'student-work-v1',state:history?'history':'current',items:options.workEmpty?[]:rows.filter(i=>i.source!==failing),sources:Object.fromEntries(['task','writing','material'].map(k=>[k,k===failing?{status:'unavailable'}:{status:'ok',complete:!(options.workMore&&k==='task')}]))}};
      }
      if(name==='manage-writing-assignments'&&body.action==='open'&&options.combinedWork){const row=workItems.writing.find(r=>r.id===body.payload.id);return {data:{version:'writing-assignments-v1',assignment:{context:row.context,task:{id:row.task.id}}}};}
      if(name==='manage-written-work') return {data:{version:'written-work-v1',tasks:options.writingTasks ? ['draft','submitted','reviewed'].map((state,n)=>({id:id(400+n),title:['Գրավոր սևագիր','Ներկայացված աշխատանք','Ստուգված աշխատանք'][n],locale:'hy',state,available:true,baselineRequired:false})) : []}};
      throw Error('Unexpected API '+name);
    }},
  };
  window.__homeFixture = {
    calls, all, pending,
    refresh:()=>emit('TOKEN_REFRESHED'),
    release:()=>{held=false;pending.splice(0).forEach(resolve=>resolve());},
    recover:()=>{failed=false;window.dispatchEvent(new CustomEvent('haiedu-refresh-courses'));},
    revoke:()=>{contexts=[];window.dispatchEvent(new CustomEvent('haiedu-refresh-courses'));},
    switchAccount:()=>{contexts=[all[4]];session={user:{id:id(91)},access_token:'synthetic-second'};emit('SIGNED_IN');},
    hold:()=>{held=true;},
  };
  return client;
}
