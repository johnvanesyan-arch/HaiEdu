// Owned local real Auth/Edge/Postgres and current browser documents only.
// Fictional curricula exercise integration contracts, not real-unit content.
import assert from 'node:assert/strict';
import path from 'node:path';
import {expect} from '@playwright/test';

const sc=c=>({enrollmentId:c.enrollment,curriculumReleaseId:c.release,unitId:c.unit});
const tc=c=>({assignmentId:c.assignment,curriculumReleaseId:c.release,unitId:c.unit});
const href=(target,c,tab='course',action)=>target.frontendOrigin+'/course.html?'+new URLSearchParams({enrollment:c.enrollment,release:c.release,unit:c.unit,tab,...(action?{action}:{})});
const stable=d=>({
  skills:d.skills.map(s=>({id:s.id,mastery:s.mastery,ready:s.ready})),
  history:d.history.map(s=>({id:s.id,mode:s.mode,answered:s.answered,correct:s.correct,status:s.status})),
  active:d.activeSession?{id:d.activeSession.id,mode:d.activeSession.mode,answered:d.activeSession.answered}:null,
});

export async function runFourSubjectJourney({page,fixture,target,check,diagnostics}){
  assert.equal(fixture.fourSubjects.length,4);assert.equal(fixture.fourContexts.length,8);
  assert.equal(new Set(fixture.fourContexts.map(c=>c.release)).size,4);
  const saved=new Map(),controls=new Map(),tasks=new Map(),sessionContexts=new Map();let current,recommendationChecks=0;
  const ok=(r,label='request')=>{assert.equal(r.status,200,label+': '+(r.value?.error??r.status));return r.value;};
  const denied=(r,label)=>assert.ok([403,404].includes(r.status),label+': '+r.status);
  const forSchool=label=>fixture.fourContexts.filter(c=>c.schoolLabel===label);
  const opposite=c=>fixture.fourContexts.find(x=>x.schoolLabel!==c.schoolLabel&&x.subjectKey===c.subjectKey);
  const recordKey=c=>c.schoolLabel+':'+c.subjectKey;
  async function signin(a){
    current=a;await page.setViewportSize({width:1280,height:900});
    await page.goto(target.frontendOrigin+'/account-access');
    await page.locator('#loginEmail').fill(a.email);await page.locator('#loginPassword').fill(a.password);
    await page.locator('#loginForm button[type=submit]').click();
    await page.waitForURL(target.frontendOrigin+({student:'/index.html',teacher:'/teacher.html',school_admin:'/school-admin'}[a.role]));
    await expect(page.getByRole('button',{name:'Դուրս գալ',exact:true}).filter({visible:true})).toBeVisible();
  }
  async function signout(){
    await page.setViewportSize({width:1280,height:900});
    await page.getByRole('button',{name:'Դուրս գալ',exact:true}).filter({visible:true}).click();
    if(current.role==='student')await expect(page.locator('#publicEntry')).toBeVisible();
    else await page.waitForURL(target.frontendOrigin+'/account-access');
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))),false);
  }
  async function call(name,body,authentication='session'){
    return page.evaluate(async({base,key,name,body,authentication})=>{
      const token=Object.keys(localStorage).filter(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')).map(k=>JSON.parse(localStorage.getItem(k))).find(v=>v?.access_token)?.access_token;
      if(!token)throw Error('owned_local_session_required');
      const headers={apikey:key,'Content-Type':'application/json'};
      if(authentication==='session')headers.Authorization='Bearer '+token;
      if(authentication==='invalid')headers.Authorization='Bearer invalid-token';
      const r=await fetch(base+'/functions/v1/'+name,{method:'POST',headers,redirect:'error',body:JSON.stringify(body)});
      return {status:r.status,value:await r.json()};
    },{base:target.backendOrigin,key:fixture.anonKey,name,body,authentication});
  }
  const taskCall=(name,action,context,payload={})=>call(name,{action,context,payload});
  const dashboard=async c=>ok(await call('get-student-dashboard',sc(c)),'dashboard');
  const start=async(c,mode)=>{const d=ok(await call('start-learning-session',{...sc(c),mode}),'start '+mode);if(d.session?.id)sessionContexts.set(d.session.id,c);return d;};
  async function snapshots(contexts){const rows=[];for(const c of contexts)rows.push([recordKey(c),stable(await dashboard(c))]);return rows;}
  async function unchanged(contexts,before){assert.deepEqual(await snapshots(contexts),before,'other subject state/recommendation changed');}
  async function item(id){return ok(await call('get-session-item',{sessionId:id}),'session item');}
  async function answer(id,{native=false,correct=true}={}){
    const q=await item(id);assert.equal(q.complete??false,false);
    assert.equal(q.item.answer,undefined);assert.equal(q.item.answerKey,undefined);
    const option=q.item.options.find(o=>String(o.content_hy).startsWith(correct?'Correct ':'Other '));assert.ok(option);
    const endpoint=q.session.mode==='mastery_check'?'submit-mastery-answer':'submit-answer';
    let payload,result;
    if(native){
      await page.getByRole('radio',{name:option.content_hy,exact:true}).check();
      const pending=page.waitForResponse(r=>r.url()===target.backendOrigin+'/functions/v1/'+endpoint&&r.request().method()==='POST');
      await page.locator('#learningPlayer button[type=submit]').click();
      const response=await pending;payload=response.request().postDataJSON();result=ok({status:response.status(),value:await response.json()},'native answer');
      await expect(page.locator('#learningPlayer').getByRole('button',{name:'Հաջորդը',exact:true})).toBeVisible();
      await page.locator('#learningPlayer').getByRole('button',{name:'Հաջորդը',exact:true}).click();
    }else{
      payload={sessionId:id,sessionItemId:q.sessionItemId,itemId:q.item.id,response:{value:option.option_key},hintUsed:false,responseTimeMs:1200};
      result=ok(await call(endpoint,payload),'answer');
    }
    if(result.recommendation){
      const c=sessionContexts.get(id);assert.ok(c,'known originating session context');
      assert.equal(result.recommendation.enrollmentId,c.enrollment,'recommendation must stay in originating enrollment');
      assert.equal(result.recommendation.curriculumReleaseId,c.release);assert.equal(result.recommendation.unitId,c.unit);
      if(result.recommendation.targetSkillId)assert.equal(result.recommendation.targetSkillId,c.skill);
      recommendationChecks++;
    }
    assert.equal(ok(await call(endpoint,payload),'same answer retry').attemptId,result.attemptId);
    const other=q.item.options.find(o=>o.option_key!==option.option_key);assert.ok(other);
    const conflict=await call(endpoint,{...payload,response:{value:other.option_key}});
    assert.equal(conflict.status,409);assert.equal(conflict.value.error,'answer_response_conflict');
    return result;
  }
  async function complete(c,mode){
    const launch=await start(c,mode);assert.equal(launch.session.mode,mode);
    for(let n=0;n<2;n++)await answer(launch.session.id);
    const done=await item(launch.session.id);assert.equal(done.complete,true);assert.equal(done.summary.answered,2);
    return launch.session.id;
  }
  async function nativeCourse(c,mode,position=1){
    await page.goto(href(target,c,'assessment',mode));
    await expect(page.locator('#learningPlayer h2')).toHaveText('Հարց '+position+'/2');
    const u=new URL(page.url());assert.equal(u.searchParams.get('enrollment'),c.enrollment);assert.equal(u.searchParams.get('release'),c.release);assert.equal(u.searchParams.get('unit'),c.unit);
  }
  async function overflow(){
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'page horizontal overflow');
  }
  try{
    for(const school of fixture.schools){
      const student=fixture.accounts.find(a=>a.school===school.label&&a.role==='student');
      await signin(student);const contexts=forSchool(school.label);
      const nav=ok(await call('get-student-classes',{}),'navigation');
      assert.deepEqual([...new Set(nav.contexts.map(c=>c.enrollmentId))].sort(),[school.enrollment,...contexts.map(c=>c.enrollment)].sort(),'navigation must expose only own authorized enrollments');
      for(const c of contexts){assert.ok(nav.contexts.some(x=>x.enrollmentId===c.enrollment&&x.curriculumReleaseId===c.release&&x.unitId===c.unit));assert.deepEqual((await dashboard(c)).history,[]);}
      for(const c of fixture.fourContexts.filter(x=>x.schoolLabel!==school.label))denied(await call('get-student-dashboard',sc(c)),'foreign same-programme enrollment');
      const controlStart=await start(school,'diagnostic');await answer(controlStart.session.id);
      const controlItem=await item(controlStart.session.id);controls.set(school.label,{id:controlStart.session.id,item:controlItem.sessionItemId,options:controlItem.item.options});
      check(school.label+' learner: four shared programmes entitled, foreign-school contexts refused, older control session saved');
      for(const c of contexts){
        const others=contexts.filter(x=>x!==c),before=await snapshots(others);
        const blocked=await call('start-learning-session',{...sc(c),mode:'practice'});assert.equal(blocked.status,409);assert.equal(blocked.value.error,'chapter_diagnostic_required');
        const diagnostic=await complete(c,'diagnostic');
        if(c.learningOnly)for(const mode of ['mastery_check','chapter_review']){
          const unavailable=await call('start-learning-session',{...sc(c),mode});assert.ok([403,409].includes(unavailable.status),'unconfigured mode must not become playable');
        }
        const practice=await start(c,'practice');assert.equal(practice.session.mode,'practice');
        await page.setViewportSize({width:school.label==='A'?390:1280,height:900});
        await nativeCourse(c,'practice');if(school.label==='A')await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
        await overflow();await answer(practice.session.id,{native:true});
        const next=await item(practice.session.id);assert.equal(next.session.position,2);
        if(c.learningOnly)for(const mode of ['mastery_check','chapter_review']){
          const active=await start(c,mode);assert.equal(active.session.id,practice.session.id);assert.equal(active.session.mode,'practice');
        }
        saved.set(recordKey(c),{diagnostic,practice:practice.session.id,item:next.sessionItemId,options:next.item.options});
        await unchanged(others,before);
        check(school.label+' '+c.subjectKey+': native Practice saved; other subject dashboard state unchanged; returned recommendations context-bound');
      }
      // Reopen every partially answered session after intervening subjects.
      for(const c of [...contexts].reverse()){
        const rec=saved.get(recordKey(c)),others=contexts.filter(x=>x!==c),before=await snapshots(others);
        const launch=await start(c,'practice');assert.equal(launch.session.id,rec.practice);assert.equal(launch.resumed,true);
        const next=await item(rec.practice);assert.equal(next.sessionItemId,rec.item);assert.deepEqual(next.item.options,rec.options);
        await nativeCourse(c,'practice',2);await page.reload();await expect(page.locator('#learningPlayer h2')).toHaveText('Հարց 2/2');
        await answer(rec.practice,{native:true});assert.equal((await item(rec.practice)).complete,true);
        await unchanged(others,before);
        check(school.label+' '+c.subjectKey+': exact session/item/options survived four-subject switch, reload and completion');
      }
      for(const c of contexts.filter(c=>!c.learningOnly)){
        const others=contexts.filter(x=>x!==c),before=await snapshots(others);
        const mastery=await complete(c,'mastery_check');
        let lifecycle=ok(await call('get-chapter-mastery-lifecycle',{...sc(c),mode:'mastery_check'}));assert.equal(lifecycle.lifecycle.lifecycle_state,'mastery_passed');
        const review=await complete(c,'chapter_review');
        lifecycle=ok(await call('get-chapter-mastery-lifecycle',{...sc(c),mode:'mastery_check'}));assert.equal(lifecycle.lifecycle.lifecycle_state,'mastery_passed');
        Object.assign(saved.get(recordKey(c)),{mastery,review});await unchanged(others,before);
        check(school.label+' '+c.subjectKey+': synthetic Mastery pass and optional Review coexist without cross-subject effects');
      }
      for(const c of contexts){
        const d=await dashboard(c),rec=saved.get(recordKey(c));
        assert.deepEqual(d.history.map(s=>s.id).sort(),Object.values(rec).filter(v=>typeof v==='string'&&[rec.diagnostic,rec.practice,rec.mastery,rec.review].includes(v)).sort());
        assert.equal(d.activeSession,null);
        await page.goto(href(target,c,'progress'));await expect(page.getByTestId('past-work-row').or(page.getByTestId('past-work-empty')).first()).toBeVisible();
        await page.screenshot({path:path.join(fixture.screenshotDir,school.label+'-'+c.subjectKey+'-progress.png'),fullPage:true});
        denied(await call('get-student-dashboard',{...sc(c),unitId:contexts.find(x=>x!==c).unit}),'mixed subject unit');
        denied(await call('start-learning-session',{...sc(c),unitId:opposite(c).unit,enrollmentId:opposite(c).enrollment,mode:'practice'}),'foreign school mixed launch');
      }
      const control=controls.get(school.label),again=await start(school,'diagnostic');assert.equal(again.session.id,control.id);
      const next=await item(control.id);assert.equal(next.sessionItemId,control.item);assert.deepEqual(next.item.options,control.options);assert.equal(next.session.position,2);
      const beforeLogout=await snapshots(contexts);await signout();await signin(student);assert.deepEqual(await snapshots(contexts),beforeLogout);
      denied(await call('get-session-item',{sessionId:controls.get(school.label==='A'?'B':'A')?.id??opposite(contexts[0]).release}),'foreign session or invalid owned session');
      for(const mode of ['none','invalid'])assert.equal((await call('get-student-classes',{},mode)).status,401);
      check(school.label+' learner: all histories isolated; older work preserved; logout/relogin and identity denial checks passed');await signout();
    }

    // Correct teacher for each subject; same-school unassigned and foreign-school
    // contexts use the identical curriculum release, preventing accidental safety
    // from distinct curriculum IDs in the two schools.
    for(const c of fixture.fourContexts){
      await signin(fixture.accounts.find(a=>a.id===c.teacherId));
      const detail=ok(await call('get-teacher-student',{studentId:c.studentId,classId:c.class,...tc(c)}),'teacher evidence');
      const expected=saved.get(recordKey(c));const sessionIds=[expected.diagnostic,expected.practice,expected.mastery,expected.review].filter(Boolean);
      assert.deepEqual(detail.sessions.map(s=>s.id).sort(),sessionIds.sort());
      assert.ok(detail.sessions.every(s=>s.answered===2));
      const foreign=opposite(c),unassigned=forSchool(c.schoolLabel).find(x=>x.teacherId!==c.teacherId);
      for(const other of [foreign,unassigned]){
        denied(await call('get-teacher-student',{studentId:other.studentId,classId:other.class,...tc(other)}),'unassigned/foreign teacher detail');
        denied(await call('get-teacher-dashboard',{readMode:'class',classId:other.class,assignmentId:other.assignment,selection:tc(other)}),'unassigned/foreign class');
      }
      const context=tc(c),definition={schemaVersion:'teacher-task-v1',title:'Synthetic '+recordKey(c)+' work',instructions:'Respond to the fictional passage.',source:{kind:'text',text:'A fictional classroom has a green chair.'},response:{kind:'text'},assessment:{kind:'feedback'}};
      const draft=ok(await taskCall('manage-teacher-task-drafts','create',context,{requestId:crypto.randomUUID(),definition}),'draft').draft;
      const preview=ok(await taskCall('manage-teacher-task-delivery','preview',context,{id:draft.id}),'recipients');
      const delivery=ok(await taskCall('manage-teacher-task-delivery','assign',context,{id:draft.id,expectedRevision:draft.revision,definition,requestId:crypto.randomUUID(),rosterFingerprint:preview.rosterFingerprint,mode:'class',enrollmentIds:[]}),'assignment').delivery;
      tasks.set(recordKey(c),{id:delivery.id});
      denied(await taskCall('manage-teacher-task-review','deliveries',tc(unassigned),{offset:0}),'same-school subject task denial');
      check(c.schoolLabel+' '+c.subjectKey+' teacher: exact learning records, subject/tenant boundaries and explicit task delivery');await signout();
    }
    for(const school of fixture.schools){
      await signin(fixture.accounts.find(a=>a.school===school.label&&a.role==='student'));
      for(const c of forSchool(school.label)){
        const task=tasks.get(recordKey(c)),opened=ok(await taskCall('manage-teacher-task-student-work','open',sc(c),{id:task.id}),'own task');
        const content={kind:'text',text:'Synthetic response for '+c.subjectKey};
        const draft=ok(await taskCall('manage-teacher-task-student-work','save',sc(c),{id:task.id,expectedRevision:opened.work.revision,content}),'save response');
        const submitted=ok(await taskCall('manage-teacher-task-student-work','submit',sc(c),{id:task.id,expectedRevision:draft.work.revision,content,requestId:crypto.randomUUID()}),'submission');
        task.submissionId=submitted.receipt.id;
        denied(await taskCall('manage-teacher-task-student-work','open',sc(c),{id:tasks.get(recordKey(opposite(c))).id}),'foreign task');
        const other=forSchool(school.label).find(x=>x!==c);denied(await taskCall('manage-teacher-task-student-work','open',sc(other),{id:task.id}),'same-school wrong subject task');
      }
      check(school.label+' learner: four exact-context task submissions, same-school subject and cross-school task denials');await signout();
    }
    for(const c of fixture.fourContexts){
      await signin(fixture.accounts.find(a=>a.id===c.teacherId));const task=tasks.get(recordKey(c));
      const opened=ok(await taskCall('manage-teacher-task-review','open',tc(c),{submissionId:task.submissionId}),'review open');
      const review={decision:'reviewed',feedback:'Synthetic feedback for '+c.subjectKey,scores:{},reason:''};
      const draft=ok(await taskCall('manage-teacher-task-review','save',tc(c),{submissionId:task.submissionId,expectedRevision:opened.draft.revision,review}),'save feedback');
      ok(await taskCall('manage-teacher-task-review','publish',tc(c),{submissionId:task.submissionId,expectedRevision:draft.draft.revision,requestId:crypto.randomUUID(),review}),'publish feedback');
      const other=forSchool(c.schoolLabel).find(x=>x!==c);denied(await taskCall('manage-teacher-task-review','open',tc(c),{submissionId:tasks.get(recordKey(other)).submissionId}),'other-subject submission');
      await signout();
    }
    for(const school of fixture.schools){
      await signin(fixture.accounts.find(a=>a.school===school.label&&a.role==='school_admin'));
      for(const c of forSchool(school.label)){
        const d=ok(await call('get-school-performance-analytics',{schoolId:c.school,academicYearId:c.year,subjectProgramId:c.programme,curriculumReleaseId:c.release,unitId:c.unit,classId:c.class}),'populated subject analytics');
        assert.equal(d.analytics.enrollment.students,1);assert.equal(d.analytics.evidence.exactSessions,c.learningOnly?2:4);assert.equal(d.analytics.evidence.completedSessions,c.learningOnly?2:4);
        assert.equal(d.scope.curriculumReleaseId,c.release);assert.equal(d.scope.unitId,c.unit);assert.equal(d.scope.subjectProgramId,c.programme);
        assert.ok(d.analytics.evidenceGroups.length>0);
        for(const g of d.analytics.evidenceGroups){assert.equal(g.contract.releaseId,c.release);assert.equal(g.contract.unitId,c.unit);assert.equal(g.context.subjectProgramId,c.programme);assert.equal(g.context.classId,c.class);assert.equal(g.context.schoolId,c.school);}
        const encoded=JSON.stringify(d);assert.equal(encoded.includes(c.studentId),false);assert.equal(encoded.includes(opposite(c).studentId),false);
      }
      const foreign=fixture.schools.find(s=>s.label!==school.label);denied(await call('get-school-performance-analytics',{schoolId:foreign.school}),'foreign school aggregate');
      denied(await call('start-learning-session',{...sc(forSchool(school.label)[0]),mode:'diagnostic'}),'school admin cannot learn as student');
      check(school.label+' administrator: populated per-subject aggregates agree with expected sessions; no learner identities or foreign school access');await signout();
    }
    for(const school of fixture.schools){
      await signin(fixture.accounts.find(a=>a.school===school.label&&a.role==='student'));
      for(const c of forSchool(school.label)){
        const work=ok(await taskCall('manage-teacher-task-student-work','open',sc(c),{id:tasks.get(recordKey(c)).id}),'published work');
        assert.ok(JSON.stringify(work).includes('Synthetic feedback for '+c.subjectKey));
        const foreign=opposite(c);denied(await call('get-session-item',{sessionId:saved.get(recordKey(foreign)).practice}),'foreign saved session');
      }
      check(school.label+' learner: four published feedback records stay attached to original subject and recipient');await signout();
    }
    assert.equal(diagnostics.filter(d=>d.pageError||d.status>=500).length,0,'connected browser/service error');
    assert.ok(recommendationChecks>=8,'nonvacuous context-bound recommendations');
    fixture.fourSubjectEvidence={contexts:8,centralProgrammes:4,schools:2,controlSessions:2,expectedLearningSessions:26,expectedAnswers:50,tasks:8,submittedTasks:8,publishedReviews:8,recommendationChecks,productionTouched:false};
  }catch(error){
    await page.screenshot({path:path.join(fixture.screenshotDir,'four-subject-failure.png'),fullPage:true,timeout:5000}).catch(()=>{});
    throw error;
  }
}
