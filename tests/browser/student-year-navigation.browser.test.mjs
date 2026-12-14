// Real browser controllers on loopback. Student courses and the diagnostic
// player use synthetic SDK responses. Rollover uses the local year handlers
// and worker with a disposable database.
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {yearBrowserBackend,serviceRpc} from '../fixtures/year-browser-backend.mjs';
import {installYearBackend,yearEdge,endpoint} from '../fixtures/year-edge.mjs';
import {runYearWorker} from '../../supabase/releases/sprint-18-5/year-worker.mjs';
import {readFocusPlanId} from '../../web/assignment-diagnostic.mjs';

let server,browser;
before(async()=>{
  server=await serveWeb(process.env.YEAR_COMPILED==='1'?'dist-web':'web');
  browser=await chromium.launch({headless:true});
});
after(async()=>{await browser?.close();await server?.close()});

async function student(t,configure,options={}){
  const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.origin)return route.continue();
    errors.push('Nonlocal request');
    return route.abort();
  });
  await page.addInitScript('window.__haieduSupabaseClient=('+installStudentHomeFixture.toString()+')('+
    JSON.stringify({actorId:id(16),required:true,...options})+');('+configure.toString()+')(window.__haieduSupabaseClient);');
  return page;
}

function assignmentFixture(client){
  const original=client.functions.invoke;
  const key=n=>'76000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const units=window.__homeFixture.all.slice(2,4);
  const context={role:'student',schoolId:key(100),yearId:key(20),readOnly:false,label:'2026–2027',
    summary:{placement:'active',grade:7,designation:'A',subjects:[{name:'Անգլերեն',state:'enrolled'}]}};
  const workspace={context,schoolName:'«Արև» դպրոց',history:[],interventions:true};
  client.functions.invoke=async(name,args)=>{
    const body=args.body;
    if(name==='academic-year-workspace'){
      if(body.action==='workspace')return {data:{status:200,data:workspace}};
      if(body.action==='context')return {data:{status:200,data:context}};
      return {data:{status:200,data:await window.assignment(body.command)}};
    }
    if(['start-learning-session','get-session-item','submit-answer','get-mastery-check-status'].includes(name))
      return {data:await window.player(name,body)};
    const reply=await original(name,args);
    if(name==='get-student-dashboard'&&body.navigation){
      reply.data.contexts=units;
      reply.data.yearAccess={actorId:(await client.auth.getSession()).data.session.user.id,schoolId:context.schoolId,interventions:true};
    }
    return reply;
  };
}

test('same-title assignments point to separate units, keep the diagnostic and return to the chosen plan',async t=>{
  const page=await student(t,assignmentFixture);
  const key=n=>'76000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const plans=[8,10,13].map(n=>({planId:id(900+n),kind:'assessment',title:'Անկախ վարժանք',dueOn:'2026-12-21',
    result:null,diagnosticRequired:true,context:{enrollmentId:key(6),curriculumReleaseId:key(7),unitId:key(n),
      subject:'Անգլերեն',unitTitle:'Բաժին '+n}}));
  const starts=[],commands=[];
  let answered=false;
  await page.exposeFunction('assignment',command=>{
    commands.push(command);
    if(command.op!=='inbox')throw Error('Only the inbox is expected');
    return {role:'student',today:'2026-12-14',plans:plans.filter(p=>!command.focusPlanId||p.planId===command.focusPlanId)};
  });
  await page.exposeFunction('player',(name,body)=>{
    const session={id:id(50),mode:'diagnostic',position:1,total:1};
    if(name==='start-learning-session'){starts.push(body);return {session}}
    if(name==='get-mastery-check-status')return {assessmentPolicy:{plannedQuestionCount:1,hintsAllowed:false}};
    if(name==='submit-answer'){answered=true;return {grading:{correct:true}}}
    if(answered){
      delete plans[1].diagnosticRequired;
      delete plans[1].context;
      return {complete:true,summary:{correct:1,answered:1,percent:100}};
    }
    return {complete:false,session,sessionItemId:id(51),skill:{nameHy:'Ընթերցանություն'},
      item:{id:id(52),type:'true_false',promptHy:'Կարդացեք պնդումը և ընտրեք պատասխանը։',stimulus:{}},remediation:{available:false}};
  });
  await page.goto(server.origin+'/index.html?view=work');
  const inbox=page.getByTestId('work-inbox'),rows=inbox.locator('.year-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Ես աշխարհում');
  await expect(rows.nth(1)).toContainText('Երաժշտությունը մեր կյանքում');
  await expect(rows.nth(2)).toContainText('Անգլերեն · Բաժին 13');
  await expect(rows.nth(2)).toContainText('հասանելի չէ');
  await expect(rows.nth(2).locator('a, button')).toHaveCount(0);
  await expect(inbox.getByTestId('work-open')).toHaveCount(0);
  await expect(rows.nth(1).getByTestId('work-diagnostic')).toHaveAccessibleName(/Երաժշտությունը մեր կյանքում/);
  await page.setViewportSize({width:320,height:900});
  await page.evaluate(()=>{document.documentElement.style.fontSize='32px'});
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  for(const n of [0,1]){
    const url=new URL(await rows.nth(n).getByTestId('work-diagnostic').getAttribute('href'),page.url());
    assert.equal(url.searchParams.get('unit'),plans[n].context.unitId);
    assert.equal(readFocusPlanId(url.search),plans[n].planId);
  }
  await rows.nth(1).getByTestId('work-diagnostic').press('Enter');
  await expect(page.locator('#courseTitle')).toHaveText('Երաժշտությունը մեր կյանքում');
  const start=page.locator('#courseContent a[href*="action=diagnostic"]');
  await expect(start).toBeFocused();
  assert.deepEqual(starts,[]);
  await start.press('Enter');
  const player=page.locator('#learningPlayer');
  await player.locator('input[name=answer]').first().check();
  assert.deepEqual(starts,[{enrollmentId:key(6),curriculumReleaseId:key(7),unitId:key(10),mode:'diagnostic'}]);
  await player.locator('button[type=submit]').click();
  await player.locator('[data-next] button').click();
  await expect(player.getByTestId('assignment-return')).toBeVisible();
  await page.evaluate(()=>{document.documentElement.style.fontSize='32px'});
  assert.equal(await player.getByTestId('assignment-return').evaluate(el=>el.scrollWidth>el.clientWidth+2),false);
  await player.getByTestId('assignment-return').press('Enter');
  await expect(inbox.getByTestId('work-open')).toBeVisible();
  assert.equal(commands.at(-1).focusPlanId,plans[1].planId);
  assert.equal(commands.filter(c=>c.op!=='inbox').length,0);
  assert.equal(readFocusPlanId('?focusPlanId=broken'),null);
  assert.equal(readFocusPlanId('?focusPlanId='+id(1)+'&focusPlanId='+id(2)),null);
});

test('a managed placement replaces join prompts across all views and becomes a course after teacher creation',async t=>{
  const school=await yearBrowserBackend({conflict:false});
  t.after(()=>school.close());
  await installYearBackend(school.db);
  const call=(who,action,fields)=>yearEdge(school.db,who).post(endpoint,{schoolId:id(1),action,...fields});
  assert.equal((await call(11,'approveSubject',{placementId:id(71),subjectId:id(51)})).status,200);
  const rpc=serviceRpc(school.db);
  assert.equal((await runYearWorker(rpc)).enrolled,0);
  const api=yearEdge(school.db,16);
  const page=await student(t,client=>{
    const original=client.functions.invoke;
    client.functions.invoke=async(name,args)=>{
      if(name==='academic-year-workspace'||(name==='get-student-dashboard'&&args.body.navigation))
        return {data:await window.gateway(name,args.body)};
      return original(name,args);
    };
  });
  await page.exposeFunction('gateway',async(name,body)=>{
    const result=await api.post(name,body);
    if(name==='get-student-dashboard'){
      // Year fixtures normally return an empty course catalog. Supply the
      // synthetic math unit only when the real worker has enrolled this child.
      const {rows}=await school.db.query("select id,subject_program_id from public.institutional_class_enrollments where student_id=$1 and status='active' and academic_year_id=$2",[id(16),id(31)]);
      result.body.contexts=rows.map(r=>({enrollmentId:r.id,subjectProgramId:r.subject_program_id,curriculumReleaseId:id(801),unitId:id(802),
        subjectCode:'mathematics',subjectNameHy:'Մաթեմատիկա',gradeLabelHy:'7-րդ դասարան',gradeNumber:7,
        className:'7A',schoolName:'«Արև» դպրոց',academicYearLabel:'2026–2027',unitTitleHy:'Կոտորակներ',unitSequence:1}));
    }
    return result.body;
  });
  for(const view of ['home','work','courses']){
    await page.goto(server.origin+'/index.html?view='+view);
    await expect(page.getByTestId('year-workspace')).toContainText('Ուսուցիչը դեռ չի ստեղծել դասարանը');
    await expect(page.locator('#modePanel a[href="./join.html"]')).toHaveCount(0);
    if(view==='work')await expect(page.locator('#studentHistoryArchive')).toHaveCount(1);
  }
  assert.equal((await call(13,'createClassroom',{yearId:id(31),programmeId:id(81),designation:'A'})).body.data.status,'created');
  assert.equal((await runYearWorker(rpc)).enrolled,1);
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#mySubjects')).toContainText('Մաթեմատիկա');
  await expect(page.getByTestId('year-workspace')).toHaveCount(0);
  await expect(page.locator('#mySubjects a[href*="course.html"]').first()).toHaveAttribute('href',new RegExp('unit='+id(802)));
  const manual=await student(t,()=>{},{empty:true});
  await manual.goto(server.origin+'/index.html?view=courses');
  await expect(manual.locator('#modePanel a[href="./join.html"]')).toBeVisible();
});

test('the registered physics diagnostic preserves its assignment return without changing an ordinary visit',async t=>{
  const page=await student(t,client=>{
    const original=client.functions.invoke;
    client.functions.invoke=async(name,args)=>{
      const reply=await original(name,args);
      if(name==='get-student-dashboard'&&!args.body.navigation){
        reply.data.modes.diagnostic={status:'registered_legacy',extensionKey:'legacy-physics7-u01-v1',questions:1};
        reply.data.latestDiagnostic={correct:1,answered:1,percent:100};
      }
      return reply;
    };
  });
  const key=n=>'76000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const selection=new URLSearchParams({enrollment:key(1),release:key(2),unit:key(3)});
  await page.goto(server.origin+'/course.html?'+selection+'&focusPlanId='+id(804));
  const begin=page.locator('#courseContent a[href*="diagnostic.html"]');
  await expect(begin).toBeFocused();
  // The result link may render before the rest of the diagnostic document
  // finishes loading. Verify the exact destination before the ordinary visit.
  await Promise.all([
    page.waitForURL(server.origin+'/diagnostic.html?'+selection+'&focusPlanId='+id(804)),
    begin.press('Enter'),
  ]);
  await expect(page.getByTestId('assignment-return')).toHaveAttribute('href','./index.html?view=work&focusPlanId='+id(804));
  await page.goto(server.origin+'/diagnostic.html?'+selection);
  await expect(page.locator('#resultPanel')).toBeVisible();
  await expect(page.getByTestId('assignment-return')).toHaveCount(0);
});

test('My Work keeps the intervention list and self-history alongside an unfulfilled placement',async t=>{
  const page=await student(t,client=>{
    const original=client.functions.invoke;
    const context={role:'student',label:'2026–2027',schoolId:'school',yearId:'year',readOnly:false,
      summary:{placement:'pending',subjects:[]}};
    client.functions.invoke=async(name,args)=>{
      if(name==='academic-year-workspace'){
        const data=args.body.action==='workspace'?{context,history:[],interventions:true}:{role:'student',plans:[]};
        return {data:{status:200,data}};
      }
      const result=await original(name,args);
      if(name==='get-student-dashboard'&&args.body.navigation)
        result.data.yearAccess={actorId:(await client.auth.getSession()).data.session.user.id,schoolId:context.schoolId,interventions:true};
      return result;
    };
  },{empty:true});
  await page.goto(server.origin+'/index.html?view=work');
  await expect(page.getByTestId('work-inbox')).toBeVisible();
  await expect(page.getByTestId('year-placement')).toContainText('Դասարանը դեռ որոշված չէ');
  await expect(page.locator('#studentHistoryArchive')).toHaveCount(1);
  await expect(page.locator('#modePanel a[href="./join.html"]')).toHaveCount(0);
});

for(const [ordinary,assessment] of [[true,false],[false,true],[true,true],[false,false],['partial',true]]){
  test('My Work scopes its messages and refresh controls with ordinary '+ordinary+' and assessments '+assessment,async t=>{
    const page=await student(t,assignmentFixture,{combinedWork:!!ordinary,workItems:!!ordinary,
      combinedWorkSourceFail:ordinary==='partial'?'writing':undefined});
    let reads=0;
    await page.exposeFunction('assignment',command=>{
      assert.equal(command.op,'inbox');
      reads++;
      return {role:'student',today:'2026-12-14',plans:assessment?
        [{planId:id(901),kind:'assessment',title:'Անկախ վարժանք',dueOn:'2026-12-21',result:null}]:[]};
    });
    await page.goto(server.origin+'/index.html?view=work');
    const inbox=page.getByTestId('work-inbox');
    await expect(inbox).toContainText('Ստուգումներ և վարժություններ');
    await expect(inbox).toContainText(assessment?'Անկախ վարժանք':'Հանձնարարված ստուգումներ կամ վարժություններ չկան');
    await expect(page.locator('[data-work-count=todo]')).toHaveText(ordinary==='partial'?'':ordinary?'· 4':'· 0');
    if(ordinary)await expect(page.getByText('Ֆիզիկայի չափումներ').first()).toBeVisible();
    if(ordinary==='partial')await expect(page.locator('.student-work-unavailable')).toContainText('Գրավոր առաջադրանք');
    await expect(page.locator('#mainContent')).not.toContainText('Ուսուցիչը դեռ աշխատանք չի հանձնարարել');
    await expect(page.locator('[data-work-refresh]')).toBeVisible();
    const count=reads;
    await inbox.getByRole('button',{name:'Թարմացնել այս ցանկը'}).click();
    await expect.poll(()=>reads).toBe(count+1);
    if(ordinary)await expect(page.getByText('Ֆիզիկայի չափումներ').first()).toBeVisible();
  });
}
