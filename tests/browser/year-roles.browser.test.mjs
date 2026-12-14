// Real dashboard controllers, local SDK fixtures, and the isolated PostgreSQL
// command handler. No network request is allowed outside the local web root.
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {installTeacherPerformanceFixture} from '../fixtures/teacher-performance-browser.mjs';
import {yearBrowserBackend,serviceRpc,seedYearDiagnostic} from '../fixtures/year-browser-backend.mjs';
import {installYearBackend,yearEdge,endpoint} from '../fixtures/year-edge.mjs';
import {runYearRecovery} from '../../supabase/releases/sprint-18-5/year-recovery.mjs';
import {simulatedProvider} from '../fixtures/year-provider-recovery.mjs';
import {runYearWorker} from '../../supabase/releases/sprint-18-5/year-worker.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {analyticsSchool,analyticsAssignmentId} from '../fixtures/analytics24.mjs';
import {profileSchool} from '../fixtures/profile-events.mjs';
import {installProfileLinks} from '../fixtures/profile-links.mjs';

let browser,server;
before(async()=>{
  server=await serveWeb(process.env.YEAR_COMPILED==='1'?'dist-web':'web');
  browser=await chromium.launch({headless:true});
});
after(async()=>{await browser?.close();await server?.close()});

function installAdmin({actorId,schoolId}){
  const session={user:{id:actorId},access_token:'synthetic'};
  const schools=[{id:schoolId,name:'School',school_code:'SYNTHETIC'},{id:'other',name:'Other',school_code:'OTHER'}];
  window.__haieduSupabaseClient={
    auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),
      onAuthStateChange:fn=>{window.authChange=fn;return {data:{subscription:{unsubscribe(){}}}};}},
    from:()=>({select(){return this},eq(){return this},order:async()=>({data:schools}),
      maybeSingle:async()=>({data:{role:'school_admin',account_status:'active'}})}),
    functions:{invoke:async(name,{body})=>{
      if(name==='manage-school-academic-year')return {data:{years:[]}};
      if(name==='get-school-teachers')return {data:{teachers:[]}};
      if(name==='get-school-subject-options')return {data:{subjects:[]}};
      if(name==='manage-staff-invitation')return {data:{invitations:[]}};
      if(name==='get-school-performance-analytics')return {data:{scope:body,options:{academicYears:[],programmes:[],classes:[]},analytics:{}}};
      throw Error('Unexpected school request');
    }},
  };
}
function connect({actorId,schoolId,enabled,integrated}){
  const client=window.__haieduSupabaseClient;
  if(window.__teacherFixture)window.__teacherFixture.actor=actorId;
  const source=client.functions.invoke;
  client.functions.invoke=async(name,options)=>{
    if(integrated){
      if(!['academic-year-workspace','get-student-dashboard','get-teacher-dashboard','manage-school-academic-year'].includes(name))
        return source(name,options);
      const reply=await window.yearGateway(name,options.body);
      if(reply.status===200)return {data:reply.body};
      return {data:null,error:{context:new Response(JSON.stringify(reply.body),{status:reply.status})}};
    }
    if(name==='academic-year-workspace')return {data:await window.yearRequest(options.body)};
    const result=await source(name,options);
    if(enabled&&result.data&&['get-student-dashboard','get-teacher-dashboard','get-student-classes','manage-school-academic-year'].includes(name)
      &&(!options.body?.schoolId||options.body.schoolId===schoolId)){
      result.data.yearAccess={schoolId,actorId};
    }
    return result;
  };
}
async function rolePage(t,actor,path,{enabled=true,conflict=true,override,school,profileMode,analyticsMode,interventionMode,aiMode}={}){
  const backend=school??await yearBrowserBackend({conflict});
  const context=await browser.newContext({viewport:{width:1280,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  const calls=[],errors=[],init={schoolId:id(actor===12?2:1),actorId:id(actor),enabled,integrated:Boolean(school)};
  if(school){
    const api=yearEdge(backend.db,actor,{profileMode,analyticsMode,interventionMode,aiMode});
    await page.exposeFunction('yearGateway',async(name,body)=>{
      calls.push({name,body});
      const result=await api.post(name,body);
      if(result.status!==200)errors.push([name,result.status,result.body.error]);
      return override?override(body,result):result;
    });
  }
  t.after(async()=>{
    await context.close();
    if(!school)await backend.close();
    assert.deepEqual(errors,[]);
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  await context.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.origin)return route.continue();
    errors.push('Nonlocal request');
    return route.abort();
  });
  if(!school)await page.exposeFunction('yearRequest',async body=>{
    calls.push(body);
    const response=await backend.command(actor,body);
    return override?override(body,response):response;
  });
  const startup=actor<=12?'('+installAdmin.toString()+')(args);':actor<=15
    ?'('+installTeacherPerformanceFixture.toString()+')({archives:0});'
    :'window.__haieduSupabaseClient=window.__client=('+installStudentHomeFixture.toString()+')({actorId:args.actorId,empty:true});';
  await page.addInitScript('(()=>{const args='+JSON.stringify(init)+';'+startup+'('+connect.toString()+')(args);})();');
  await page.goto(server.origin+path);
  const root=page.getByTestId('year-workspace');
  if(enabled)await expect(root).toBeVisible();
  return {backend,page,root,calls};
}

async function layout(page,label){
  const root=page.getByTestId('year-workspace');
  for(const [width,font] of [[1280,16],[390,16],[320,32],[1280,32]]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(px=>document.documentElement.style.fontSize=px+'px',font);
    await page.evaluate(()=>document.fonts.ready);
    const failures=await root.evaluate(el=>[el,...el.querySelectorAll('label,button,.year-row,.year-header,.year-content,.year-panel,.year-grid,.profile-entry,.profile-details,summary,.profile-body,.profile-line,.insight-section,.insight-row,.insight-content,.insight-week')]
      .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.tagName,n.className,n.dataset.testid,n.scrollWidth,n.clientWidth]));
    assert.deepEqual(failures,[],label+' '+width+'px '+font);
    if(process.env.YEAR_SCREENSHOTS){
      await mkdir(process.env.YEAR_SCREENSHOTS,{recursive:true});
      await root.screenshot({path:process.env.YEAR_SCREENSHOTS+'/'+label+'-'+width+'-'+font+'.png'});
    }
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='16px');
}

test('student Home shows the approved grade and distinguishes waiting for a classroom from an active subject',async t=>{
  const {page,root,calls,backend}=await rolePage(t,16,'/index.html');
  await expect(root.getByTestId('year-placement')).toHaveText('7A դասարան');
  await expect(root).toContainText('Մաթեմատիկա');
  await expect(root).toContainText('Հասանելի է');
  await expect(root).toContainText('Բնագիտություն');
  await expect(root).toContainText('Ուսուցիչը դեռ չի ստեղծել դասարանը');
  await expect(root.locator('form')).toHaveCount(0);
  await layout(page,'student');
  await root.getByTestId('year-history').click();
  await expect(root.getByTestId('year-placement')).toHaveText('6A դասարան');
  await expect(root).toContainText('Միայն դիտելու համար');
  await expect(root.getByTestId('year-history-year')).toHaveCount(1);
  await layout(page,'student-history');
  await root.getByTestId('year-history-search').fill('0000');
  await expect(root.getByTestId('year-placement')).toHaveCount(0);
  await root.getByTestId('year-current').click();
  await expect(root).toContainText('7A դասարան');
  assert.ok(calls.every(b=>['workspace','context'].includes(b.action)&&b.schoolId===id(1)&&!('studentId' in b)));
  await backend.db.exec("update subject_programs set status='archived'");
  await page.reload();
  await expect(root).toContainText('Ծրագիրը դեռ հրապարակված չէ');
});

test('teacher creation uses only authorized selectors, generated titles and the same assignment on replay',async t=>{
  const {page,root,calls,backend}=await rolePage(t,13,'/teacher.html?view=create',{conflict:false});
  await expect(page.locator('#institutionalCreateForm')).toBeHidden();
  await expect(root.locator('input[type=text]')).toHaveCount(0);
  const subject=root.getByTestId('year-subject');
  await subject.selectOption(id(52));
  await expect(root.getByTestId('year-grade')).toHaveValue(id(41));
  await expect(root.getByTestId('year-designation')).toHaveValue('A');
  await expect(root.getByTestId('year-generated-title')).toContainText('Բնագիտություն · 7A');
  await layout(page,'teacher');
  const send=root.getByTestId('year-create-class');
  await send.click();
  await expect(root.locator('.year-row')).toContainText('Բնագիտություն · 7A');
  await subject.selectOption(id(52));
  await send.click();
  await expect(root).toContainText('արդեն ձեր ցանկում է');
  assert.equal((await backend.db.query('select count(*)::int n from private.subject_classrooms where academic_year_id=$1',[id(31)])).rows[0].n,1);
  assert.deepEqual(calls.filter(b=>b.action==='createClassroom'),Array(2).fill({
    action:'createClassroom',schoolId:id(1),yearId:id(31),programmeId:id(82),designation:'A',
  }));
  await page.goto(server.origin+'/teacher.html?view=archive');
  await expect(root.getByTestId('year-history-year')).toHaveCount(1);
  await expect(root.locator('.year-row')).toContainText('6A');
  await expect(root.locator('form')).toHaveCount(0);
  await layout(page,'teacher-history');
});

test('a competing teacher sees the pending claim, without the other roster or administrator controls',async t=>{
  const {root,backend}=await rolePage(t,14,'/teacher.html?view=home');
  await root.getByTestId('year-create-class').click();
  await expect(root).toContainText('Հարցն ուղարկվել է');
  await expect(root.getByTestId('claim-review')).toHaveCount(0);
  await expect(root.locator('.year-row')).toHaveCount(0);
  assert.equal((await backend.db.query('select count(*)::int n from private.teaching_claims')).rows[0].n,1);
});

test('school change disposes the controlled view and restores the legacy form only for a legacy school',async t=>{
  const {root,page}=await rolePage(t,11,'/school-admin.html#yearPanel');
  await expect(root.getByTestId('year-setup')).toBeVisible();
  await expect(page.locator('#yearLabel')).toBeHidden();
  await root.getByTestId('year-claims').click();
  await expect(root.getByTestId('claim-review')).toBeVisible();
  await expect(root).toContainText(/\d{2}\.\d{2}\.\d{4} · \d{2}:\d{2}/);
  await layout(page,'admin-claims');
  await page.locator('#yearSchool').selectOption('other');
  await expect(root).toHaveCount(0);
  await expect(page.locator('#yearLabel')).toBeVisible();
  await page.locator('#yearSchool').selectOption(id(1));
  await expect(root.getByTestId('year-setup')).toBeVisible();
  await page.evaluate(()=>window.authChange('SIGNED_OUT',null));
  await expect(root).toHaveCount(0);
});

test('a delayed history response cannot restore the previous student after an account change',async t=>{
  let resume;
  const pending=new Promise(resolve=>{resume=resolve});
  const {page,root,calls}=await rolePage(t,16,'/index.html',{override:async (body,response)=>{
    if(body.action==='context')await pending;
    return response;
  }});
  await root.getByTestId('year-history').click();
  await expect.poll(()=>calls.filter(b=>b.action==='context').length).toBe(1);
  await page.evaluate(()=>window.__homeFixture.switchAccount());
  resume();
  await expect(root).toHaveCount(0);
  await expect(page.locator('#studentYearWorkspace')).toBeEmpty();
});

test('an unexpected school response clears the view and an unconfigured school never requests year services',async t=>{
  const denied=await rolePage(t,16,'/index.html',{override:(_,response)=>{
    response.data.context.schoolId=id(2);
    return response;
  }});
  await expect(denied.root.getByTestId('year-retry')).toBeVisible();
  await expect(denied.root.getByTestId('year-placement')).toHaveCount(0);
  const legacy=await rolePage(t,13,'/teacher.html?view=create',{enabled:false});
  await expect(legacy.page.locator('#institutionalCreateForm')).toBeVisible();
  assert.equal(legacy.calls.length,0);
});

test('returning to a student tab after rollover refreshes placement and moves the old class to history',async t=>{
  const {page,root,backend}=await rolePage(t,17,'/index.html',{conflict:false});
  const grade=root.getByTestId('year-placement');
  await expect(grade).toHaveText('7A դասարան');
  async function admin(action,fields){
    const result=await backend.command(11,{action,schoolId:id(1),...fields});
    assert.equal(result.status,200,result.error);
    return result.data;
  }
  const {planId,revision}=await admin('preview',{yearId:id(32),choices:[{placementId:id(72),outcome:'pending'}]});
  await admin('confirm',{planId,revision,preserveUnfinished:false});
  await admin('stage',{planId,requestId:id(701),limit:100});
  await expect(grade).toHaveText('7A դասարան');
  await admin('activate',{planId,revision});
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(grade).toHaveText('Դասարանը դեռ որոշված չէ');
  await root.getByTestId('year-history').click();
  await expect(grade).toHaveText('7A դասարան');
  await expect(root).toContainText('Միայն դիտելու համար');
  await root.getByTestId('year-current').click();
  await expect(grade).toHaveText('Դասարանը դեռ որոշված չէ');
});

test('a student from the second school cannot load the first school from an incorrect dashboard hint',async t=>{
  const {root,backend,calls}=await rolePage(t,19,'/index.html',{conflict:false});
  await expect(root.getByTestId('year-retry')).toBeVisible();
  await expect(root.getByTestId('year-placement')).toHaveCount(0);
  await expect(root.getByTestId('year-history')).toHaveCount(0);
  await expect(root).not.toContainText('«Արև»');
  assert.deepEqual(calls,[{action:'workspace',schoolId:id(1)}]);
  const own=await backend.command(19,{action:'workspace',schoolId:id(2)});
  assert.equal(own.status,200);
  assert.equal(own.data.context.schoolId,id(2));
});

test('a returning teacher loses the open year view when the school membership expires',async t=>{
  const {root,page,backend}=await rolePage(t,13,'/teacher.html?view=home');
  await expect(root.getByTestId('year-create-class')).toBeVisible();
  await expect(root).toContainText('Մաթեմատիկա · 7A');
  await backend.db.query('update institutional_memberships set valid_to=clock_timestamp() where id=$1',[id(23)]);
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(root.getByTestId('year-retry')).toBeVisible();
  await expect(root.getByTestId('year-create-class')).toHaveCount(0);
  await expect(root).not.toContainText('Մաթեմատիկա · 7A');
});


// Unlike the isolated view tests above, these pages must obtain yearAccess
// through the dashboard handlers and dispatch each action through the HTTP
// handler. Only provider identity and unrelated course records are simulated.
test('dashboard discovery connects two schools, teacher creation, enrollment and rollover in one database',async t=>{
  const school=await yearBrowserBackend({conflict:false});
  t.after(()=>school.close());
  await installYearBackend(school.db);
  const approval=await yearEdge(school.db,11).post(endpoint,{action:'approveSubject',schoolId:id(1),placementId:id(71),subjectId:id(51)});
  assert.equal(approval.status,200);
  const rpc=serviceRpc(school.db);
  assert.equal((await runYearWorker(rpc)).enrolled,0);
  const student=await rolePage(t,16,'/index.html',{school});
  await expect(student.root).toContainText('Ուսուցիչը դեռ չի ստեղծել դասարանը');
  const other=await rolePage(t,19,'/index.html',{school});
  await expect(other.root).toContainText('«Լույս» դպրոց');
  await expect(other.root).not.toContainText('«Արև» դպրոց');
  const staff=await rolePage(t,13,'/teacher.html?view=create',{school});
  await staff.root.getByTestId('year-subject').selectOption(id(51));
  await staff.root.getByTestId('year-create-class').click();
  await expect(staff.root.locator('.year-row')).toContainText('Մաթեմատիկա · 7A');
  assert.equal((await runYearWorker(rpc)).enrolled,1);
  await student.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(student.root).toContainText('Հասանելի է');
  const admin=await rolePage(t,11,'/school-admin.html#yearPanel',{school});
  const control=name=>admin.root.getByTestId('year-'+name);
  await control('progress').click();
  await expect(control('outcome')).toHaveCount(3);
  await control('preview').click();
  await control('confirm').click();
  await control('stage').click();
  await control('activation-check').check();
  await control('activate').click();
  await expect(control('create')).toBeVisible();
  for(const {page} of [student,staff,other])await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(student.root.getByTestId('year-placement')).toHaveText('8A դասարան');
  await student.root.getByTestId('year-history').click();
  await expect(student.root.getByTestId('year-placement')).toHaveText('7A դասարան');
  await expect(staff.root.locator('.year-row')).toHaveCount(0);
  await staff.root.getByTestId('year-history').click();
  await expect(staff.root.locator('.year-row')).toContainText('Մաթեմատիկա · 7A');
  await staff.page.goto(server.origin+'/teacher.html?view=archive');
  await expect(staff.root.locator('.year-row')).toContainText('Մաթեմատիկա · 7A');
  await expect(staff.root.locator('form')).toHaveCount(0);
  await expect(other.root.getByTestId('year-placement')).toHaveText('7A դասարան');
  for(const role of [student,staff,admin,other]){
    const commands=role.calls.filter(c=>c.name===endpoint);
    assert.ok(commands.length>0);
    assert.ok(commands.every(c=>c.body.schoolId===id(role===other?2:1)));
  }
});

const ctl=(role,name)=>role.root.getByTestId('year-'+name);
const roleSchool=async t=>{
  const school=await yearBrowserBackend();
  t.after(()=>school.close());
  await installYearBackend(school.db);
  return school;
};
const confirmAction=async(role,name)=>{
  await expect(ctl(role,name)).toBeDisabled();
  await ctl(role,name+'-check').check();
  await ctl(role,name).click();
};
const pickMember=async(role,membership)=>{
  await ctl(role,'member').selectOption(membership);
  await expect(role.root).toContainText(membership);
};

test('two administrators review a transfer, then a departure preserves only the learner’s personal results',async t=>{
  const school=await roleSchool(t);
  const origin=await rolePage(t,11,'/school-admin.html#yearPanel',{school});
  const destination=await rolePage(t,12,'/school-admin.html#yearPanel',{school});
  await ctl(origin,'transfers').click();
  await pickMember(origin,id(27));
  await ctl(origin,'departure-kind').selectOption('transfer');
  await ctl(origin,'destination').fill('TWO');
  await ctl(origin,'departure-preview').click();
  await expect(ctl(origin,'departure-confirm')).toBeVisible();
  await layout(origin.page,'transfer-offer');
  await ctl(origin,'destination').fill('THREE');
  await expect(ctl(origin,'departure-confirm')).toHaveCount(0);
  await ctl(origin,'destination').fill('TWO');
  await ctl(origin,'departure-preview').click();
  await confirmAction(origin,'departure-confirm');
  await expect(ctl(origin,'transfer-stop')).toBeVisible();
  await ctl(destination,'transfers').click();
  await expect(ctl(destination,'receive-group')).toBeVisible();
  await expect(destination.root).not.toContainText('Դավիթ');
  await ctl(destination,'receive-group').selectOption(id(65));
  await ctl(destination,'receive-preview').click();
  await expect(ctl(destination,'receive-confirm')).toBeVisible();
  await layout(destination.page,'transfer-inbox');
  await confirmAction(destination,'receive-confirm');
  await expect(destination.root).toContainText('Աշակերտն ընդունվել է');
  const newMember=await ctl(destination,'member').locator('option').filter({hasText:'Դավիթ'}).getAttribute('value');
  assert.ok(newMember&&newMember!==id(27));
  const student=await rolePage(t,17,'/index.html',{school});
  await expect(student.root).toContainText('«Լույս» դպրոց');
  await expect(student.root).toContainText('Դպրոցը դեռ չի հաստատել');
  await pickMember(destination,newMember);
  await ctl(destination,'placement-subject').selectOption(id(51));
  await ctl(destination,'subject-approve').click();
  await expect(destination.root).toContainText('Առարկան հաստատվել է');
  await expect(ctl(destination,'placement-subject')).toHaveCount(0);
  await expect(ctl(destination,'member')).toBeEnabled();
  await student.page.reload();
  await expect(student.root).toContainText('Ուսուցիչը դեռ չի ստեղծել դասարանը');
  await pickMember(destination,newMember);
  await ctl(destination,'departure-kind').selectOption('leave');
  await ctl(destination,'departure-preview').click();
  await confirmAction(destination,'departure-confirm');
  await expect(destination.root).toContainText('Անդամակցությունը դադարեցվել է');
  await expect(ctl(destination,'member')).toBeEnabled();
  await expect(ctl(destination,'member').locator('option[value="'+newMember+'"]')).toHaveCount(0);
  await student.page.reload();
  await expect(ctl(student,'result-year')).toHaveCount(2);
  await expect(ctl(student,'current')).toHaveCount(0);
  await expect(ctl(student,'member')).toHaveCount(0);
  await expect(ctl(student,'placement')).toHaveCount(0);
  await ctl(student,'result-year').filter({hasText:'Արև'}).click();
  await expect(student.root).toContainText('հաստատված արդյունքներ դեռ չկան');
  await expect(student.root).not.toContainText('«Լույս» դպրոց');
  assert.equal(origin.calls.filter(c=>c.body.action==='confirmDeparture').length,1);
  assert.equal(destination.calls.filter(c=>c.body.action==='acceptTransfer').length,1);
});

test('an active teacher needs handover before offboarding, and a withdrawn claimant loses access',async t=>{
  const school=await roleSchool(t);
  const admin=await rolePage(t,11,'/school-admin.html#yearPanel',{school});
  await ctl(admin,'transfers').click();
  await pickMember(admin,id(23));
  await ctl(admin,'departure-kind').selectOption('leave');
  await ctl(admin,'departure-preview').click();
  await expect(admin.root).toContainText('կազմակերպեք ուսուցչի փոխարինումը');
  await expect(ctl(admin,'departure-confirm')).toHaveCount(0);
  await pickMember(admin,id(24));
  await ctl(admin,'departure-kind').selectOption('leave');
  await ctl(admin,'departure-preview').click();
  await confirmAction(admin,'departure-confirm');
  await expect(admin.root).toContainText('Անդամակցությունը դադարեցվել է');
  await expect(ctl(admin,'member')).toBeEnabled();
  await expect(ctl(admin,'member').locator('option[value="'+id(24)+'"]')).toHaveCount(0);
  await expect(admin.root).toContainText('Անդամակցությունը դադարեցվել է');
  const old=await yearEdge(school.db,14).post(endpoint,{schoolId:id(1),action:'workspace'});
  assert.equal(old.status,403);
  const claims=await yearEdge(school.db,11).post(endpoint,{schoolId:id(1),action:'claims',status:'open',after:null});
  assert.deepEqual(claims.body.data,[]);
});

test('assisted recovery shows only the case status, and completion stays with the learner',async t=>{
  const school=await roleSchool(t);
  const admin=await rolePage(t,11,'/school-admin.html#yearPanel',{school});
  await ctl(admin,'recovery').click();
  await expect(ctl(admin,'member').locator('option')).toHaveCount(3);
  await pickMember(admin,id(26));
  await expect(ctl(admin,'recovery-open')).toBeVisible();
  await layout(admin.page,'recovery');
  await confirmAction(admin,'recovery-open');
  await expect(admin.root).toContainText('Հայտը գրանցվել է');
  await expect(admin.root.locator('input[type=password],input[type=email],a')).toHaveCount(0);
  const rpc=serviceRpc(school.db);
  const fixture=simulatedProvider({student:id(16),school:id(1),
    expireSessions:()=>school.db.query('update auth.sessions set not_after=clock_timestamp() where user_id=$1',[id(16)]),
    remainingSessions:async()=>Number((await school.db.query('select count(*) n from auth.sessions where user_id=$1 and not_after is null',[id(16)])).rows[0].n)});
  await runYearRecovery(rpc,fixture.provider);
  await ctl(admin,'recovery-refresh').click();
  await expect(admin.root).toContainText('Աշակերտը կարող է մեկ անգամ');
  assert.equal(await fixture.studentInbox[0].complete(),true);
  await school.db.exec('update private.recovery_cases_185 set next_attempt_at=clock_timestamp()');
  await runYearRecovery(rpc,fixture.provider);
  await ctl(admin,'recovery-refresh').click();
  await expect(admin.root).toContainText('Ծանուցումն ուղարկվել է');
  await pickMember(admin,id(27));
  await confirmAction(admin,'recovery-open');
  await confirmAction(admin,'recovery-stop');
  await expect(admin.root).toContainText('հնարավոր է արդյոք չեղարկել');
  assert.equal(admin.calls.filter(c=>c.body.action==='openRecovery').length,2);
  assert.ok(admin.calls.every(c=>!Object.keys(c.body).some(k=>/password|email|contact|code/i.test(k))));
});

test('each role selects year-specific results with exact evidence and no rollover rights from history',async t=>{
  const school=await roleSchool(t);
  await seedYearDiagnostic(school.db);
  for(const [n,path] of [[16,'/index.html'],[13,'/teacher.html'],[11,'/school-admin.html#yearPanel']]){
    const view=await rolePage(t,n,path,{school});
    await ctl(view,'analytics').click();
    await expect(ctl(view,'result-year')).toHaveCount(2);
    await expect(ctl(view,'profile')).toHaveCount(0);
    assert.ok(!view.calls.some(c=>c.body.action==='learnerProfile'));
    await ctl(view,'result-year').first().click();
    await expect(ctl(view,'result-row')).toContainText('Առաջին բաժին');
    await expect(ctl(view,'advanced')).toHaveCount(0);
    await expect(ctl(view,'result-row').locator('strong')).toHaveText(['1','1','0']);
    await expect(ctl(view,'create-class')).toHaveCount(0);
    await expect(ctl(view,'activate')).toHaveCount(0);
    if(n===16)await layout(view.page,'results');
    await ctl(view,'result-years').click();
    await ctl(view,'result-year').last().click();
    await expect(view.root).toContainText('հաստատված արդյունքներ դեռ չկան');
    await expect(ctl(view,'result-row')).toHaveCount(0);
    await ctl(view,'tools-back').click();
    await expect(ctl(view,'analytics')).toBeVisible();
  }
});

test('leaving a pending case ignores its reply and retrying a lost transfer receipt sends the same decision once',async t=>{
  const school=await roleSchool(t);
  const pending=Promise.withResolvers();
  const started=Promise.withResolvers();
  t.after(()=>pending.resolve());
  let lost=false;
  const admin=await rolePage(t,11,'/school-admin.html#yearPanel',{school,override:async(body,result)=>{
    if(body.action==='recoveryStatus'){
      started.resolve();
      await pending.promise;
    }
    if(body.action==='confirmDeparture'&&!lost){
      lost=true;
      return {status:503,body:{error:'year_service_unavailable'}};
    }
    return result;
  }});
  await ctl(admin,'recovery').click();
  await pickMember(admin,id(27));
  await Promise.race([started.promise, admin.page.waitForTimeout(5000).then(()=>{throw Error('status request missing')})]);
  await ctl(admin,'tools-back').click();
  await ctl(admin,'transfers').click();
  await pickMember(admin,id(27));
  pending.resolve();
  await ctl(admin,'departure-kind').selectOption('transfer');
  await ctl(admin,'destination').fill('TWO');
  await ctl(admin,'departure-preview').click();
  await ctl(admin,'departure-confirm-check').check();
  await ctl(admin,'departure-confirm').evaluate(button=>{button.click();button.click()});
  await expect(ctl(admin,'operation-retry')).toBeVisible();
  const decisions=()=>admin.calls.filter(c=>c.body.action==='confirmDeparture').map(c=>c.body);
  assert.equal(decisions().length,1);
  await ctl(admin,'operation-retry').click();
  await expect(ctl(admin,'transfer-stop')).toHaveCount(1);
  assert.equal(decisions().length,2);
  assert.deepEqual(decisions()[0],decisions()[1]);
  await expect(ctl(admin,'recovery-open')).toHaveCount(0);
  await confirmAction(admin,'transfer-stop');
  await expect(admin.root).toContainText('Հայտը չեղարկվել է');
  await expect(ctl(admin,'member')).toBeEnabled();
  await expect(ctl(admin,'transfer-stop')).toHaveCount(0);
  await pickMember(admin,id(27));
});

const profileMode='rehearsal-v1';
const learnerSchool=async t=>{
  const school=await profileSchool();
  t.after(()=>school.close());
  await installProfileLinks(school.db);
  return school;
};

test('learner profile keeps dated attempts separate and presents only direct reviewed links on demand',async t=>{
  const school=await learnerSchool(t);
  const view=await rolePage(t,16,'/index.html',{school,profileMode});
  const {page,root,calls}=view;
  const events=root.getByTestId('profile-event');
  await ctl(view,'analytics').click();
  await expect(ctl(view,'profile')).toBeVisible();
  assert.equal(calls.filter(c=>c.body.action==='learnerProfile').length,0);
  await ctl(view,'profile').evaluate(button=>{button.click();button.click()});
  await expect(events).toHaveCount(5);
  assert.deepEqual(calls.filter(c=>c.body.action==='learnerProfile').map(c=>c.body),
    [{action:'learnerProfile',schoolId:null,offset:0}]);
  assert.equal(calls.filter(c=>c.body.action==='learnerLinks').length,0);
  await expect(events.first()).toContainText('Բնություն');
  await expect(events.nth(1)).toContainText('Այս ստուգումն անցել ես');
  await expect(events.nth(3)).toContainText('Այս ստուգումը չես անցել');
  await expect(events.last()).toContainText('6-րդ դասարան');
  await expect(events.last()).toContainText('Բնական թվեր');
  await expect(root.getByRole('heading',{name:'Իմ ուսման պատմությունը'})).toBeFocused();
  await events.first().locator('summary').press('Enter');
  await expect(events.first().getByText('Չափումներ',{exact:true})).toBeVisible();
  await expect(events.first().locator('time')).toHaveText(/^\d{2}\.\d{2}\.\d{4}$/);
  await expect(events.first()).not.toContainText(id(382));
  await expect(events.first()).toContainText('Ծրագրի տարբերակ');
  await expect(events.first()).toContainText('v3');
  await layout(page,'profile');
  await root.getByTestId('profile-links').click();
  const links=root.getByTestId('profile-link');
  await expect(events).toHaveCount(0);
  await expect(links).toHaveCount(2);
  await expect(links.first()).toContainText('Բաժանում');
  await expect(links.first()).toContainText('Կոտորակներ');
  await expect(links.first()).not.toContainText('Չափումներ');
  await expect(links.last()).toContainText('Չափումներ');
  await layout(page,'connections');
  await root.getByTestId('profile-timeline').click();
  await expect(events).toHaveCount(5);
  await root.getByTestId('profile-back').click();
  await expect(ctl(view,'profile')).toBeFocused();
  await expect(ctl(view,'result-year')).toHaveCount(2);
  await expect(events).toHaveCount(0);
  await ctl(view,'tools-back').click();
  await expect(ctl(view,'analytics')).toBeVisible();
});

test('learner profile stays private on empty and denied states and discards replies after leaving',async t=>{
  const school=await learnerSchool(t);
  const empty=await rolePage(t,17,'/index.html',{school,profileMode});
  await ctl(empty,'analytics').click();
  await ctl(empty,'profile').click();
  await expect(empty.root).toContainText('Դեռ չկան ավարտած աշխատանքներ');
  await empty.root.getByTestId('profile-links').click();
  await expect(empty.root).toContainText('հաստատված կապեր դեռ չկան');
  const staff=await rolePage(t,13,'/teacher.html',{school,profileMode});
  await ctl(staff,'analytics').click();
  await expect(ctl(staff,'result-year').first()).toBeVisible();
  await expect(ctl(staff,'profile')).toHaveCount(0);
  const pending=Promise.withResolvers(),started=Promise.withResolvers(),delivered=Promise.withResolvers();
  t.after(()=>pending.resolve());
  let attempts=0;
  const view=await rolePage(t,16,'/index.html',{school,profileMode,override:async(body,response)=>{
    if(body.action==='learnerProfile'&&++attempts===1)return {status:503,body:{error:'year_service_unavailable'}};
    if(body.action==='learnerLinks'){
      if(attempts===2){
        started.resolve();
        await pending.promise;
        delivered.resolve();
      }else return {status:403,body:{error:'year_unavailable'}};
    }
    return response;
  }});
  await ctl(view,'analytics').click();
  await ctl(view,'profile').click();
  await ctl(view,'operation-retry').click();
  await expect(view.root.getByTestId('profile-event')).toHaveCount(5);
  await view.root.getByTestId('profile-links').click();
  await started.promise;
  await ctl(view,'tools-back').click();
  pending.resolve();
  await delivered.promise;
  await expect(ctl(view,'analytics')).toBeVisible();
  await expect(view.root.getByTestId('profile-link')).toHaveCount(0);
  await ctl(view,'analytics').click();
  await ctl(view,'profile').click();
  await view.root.getByTestId('profile-links').click();
  await expect(ctl(view,'retry')).toBeVisible();
  await expect(view.root.getByTestId('profile-event')).toHaveCount(0);
  await expect(view.root).not.toContainText('Բնական թվեր');
});

test('learner profile remains paged and read-only after a confirmed school departure',async t=>{
  const school=await learnerSchool(t);
  await school.db.exec(`
    insert into assessment_blueprints
      select ('00000000-0000-4000-8000-'||lpad((4000+n)::text,12,'0'))::uuid,
        '${id(382)}','${id(282)}','practice','pilot' from generate_series(1,17) n;
    insert into learning_sessions
      select (jsonb_populate_record(l,jsonb_build_object('id',b.id,'assessment_blueprint_id',b.id,
        'completed_at',now()))).*
      from learning_sessions l cross join assessment_blueprints b where l.id='${id(505)}' and b.id>'${id(4000)}';`);
  const admin=yearEdge(school.db,11);
  const departure={schoolId:id(1),membershipId:id(26),destination:null};
  const review=await admin.post(endpoint,{...departure,action:'previewDeparture'});
  assert.equal(review.body.data.blocked,false);
  const ended=await admin.post(endpoint,{...departure,action:'confirmDeparture',revision:review.body.data.revision,requestId:id(950)});
  assert.equal(ended.body.data.status,'ended');
  const view=await rolePage(t,16,'/index.html',{school,profileMode});
  await ctl(view,'profile').click();
  const events=view.root.getByTestId('profile-event');
  await expect(events).toHaveCount(20);
  await expect(ctl(view,'tools-back')).toHaveCount(0);
  await view.root.getByTestId('profile-next').click();
  await expect(events).toHaveCount(2);
  await expect(events.last()).toContainText('Բնական թվեր');
  await view.root.getByTestId('profile-links').click();
  await expect(view.root.getByTestId('profile-link')).toHaveCount(2);
  await view.root.getByTestId('profile-timeline').click();
  await expect(events).toHaveCount(2);
  await view.root.getByTestId('profile-prev').click();
  await expect(events).toHaveCount(20);
  assert.deepEqual(view.calls.filter(c=>c.body.action==='learnerProfile').map(c=>c.body.offset),[0,20,20,0]);
  await view.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(ctl(view,'profile')).toBeVisible();
  await expect(events).toHaveCount(0);
  await expect(ctl(view,'tools-back')).toHaveCount(0);
});

const analyticsMode='rehearsal-v1';
async function reportingSchool(t){
  const school=await analyticsSchool();
  t.after(()=>school.close());
  return school;
}
async function openReport(view,teacher){
  await ctl(view,'analytics').click();
  await ctl(view,'result-year').first().click();
  const launch=ctl(view,'result-row').filter({hasText:teacher?'7B':'Մաթեմատիկա',has:view.page.getByTestId('year-advanced')})
    .first().getByTestId('year-advanced');
  await launch.press('Enter');
  return launch;
}
async function downloadJson(page,button,filename){
  const pending=page.waitForEvent('download');
  await button.press('Enter');
  const file=await pending;
  assert.equal(file.suggestedFilename(),filename);
  return JSON.parse(await readFile(await file.path(),'utf8'));
}

test('advanced analytics compares matched work and covers every assessment in the live dashboard controllers',async t=>{
  const school=await reportingSchool(t);
  for(const [actor,path] of [[13,'/teacher.html'],[11,'/school-admin.html#yearPanel']]){
    const teacher=actor===13;
    const view=await rolePage(t,actor,path,{school,analyticsMode});
    const {root,page,calls}=view;
    assert.ok(!calls.some(c=>c.body.action==='advancedAnalytics'));
    const open=await openReport(view,teacher);
    const report=root.getByTestId('analytics-report');
    await expect(report).toBeVisible();
    await expect(report.getByRole('heading',{level:3})).toBeFocused();
    await expect(report.getByTestId('analytics-gap')).toHaveCount(2);
    await expect(report.getByTestId('analytics-question')).toHaveCount(20);
    await expect(report.getByTestId('analytics-assessment')).toHaveCount(4);
    await expect(report).toContainText('ՄԱԹ-7.3');
    await expect(report).not.toContainText('undefined');
    await expect(report).not.toContainText('NaN');
    if(teacher){
      await expect(report.getByTestId('analytics-paired').locator('meter')).toHaveCount(2);
      await expect(report).toContainText('+37,5');
      await expect(report).toContainText('23,7%');
      await expect(report).toContainText('76,3%');
      await expect(report).toContainText('3840');
      await expect(report).toContainText('Լիլիթ Ավետիսյան');
    }else{
      await expect(report).not.toContainText('Լիլիթ Ավետիսյան');
      await expect(report.getByTestId('analytics-paired')).toHaveCount(0);
      await expect(report.getByTestId('analytics-scores')).toContainText('Բավարար տվյալներ չկան');
    }
    await layout(page,teacher?'analytics-teacher':'analytics-school');
    await report.locator('details').evaluateAll(sections=>sections.forEach(d=>d.open=true));
    await layout(page,teacher?'analytics-teacher-open':'analytics-school-open');
    const file=await downloadJson(page,report.getByTestId('analytics-export'),'haiedu-analytics.json');
    assert.equal(file.progress.completed,teacher?40:43);
    assert.equal(file.coverage.assessments.reduce((n,a)=>n+a.total,0),25);
    assert.doesNotMatch(JSON.stringify(file),/00000000-|Լիլիթ|learnerId|response|groupId|sessionId/);
    assert.deepEqual(calls.filter(c=>['advancedAnalytics','exportAnalytics'].includes(c.body.action)).map(c=>c.body),
      ['advancedAnalytics','exportAnalytics'].map(action=>({action,assignmentId:teacher?analyticsAssignmentId:null,
        yearId:id(31),schoolId:id(1),releaseId:id(381)})));
    await report.getByTestId('analytics-back').click();
    await expect(open).toBeFocused();
    await expect(report).toHaveCount(0);
  }
});

test('advanced analytics refuses a mismatched report, handles a retry, and clears revoked exports',async t=>{
  const school=await reportingSchool(t);
  let n=0;
  const teacher=await rolePage(t,13,'/teacher.html',{school,analyticsMode,override:(body,result)=>{
    if(body.action==='advancedAnalytics'){
      if(++n===1)return {status:503,body:{error:'year_service_unavailable'}};
      if(n===2)result.body.data.assignmentId=id(86);
    }
    if(body.action==='exportAnalytics')return {status:403,body:{error:'year_unavailable'}};
    return result;
  }});
  const files=[];
  teacher.page.on('download',d=>files.push(d));
  await openReport(teacher,true);
  await ctl(teacher,'operation-retry').click();
  await expect(ctl(teacher,'operation-update')).toBeVisible();
  await expect(teacher.root.getByTestId('analytics-report')).toHaveCount(0);
  await ctl(teacher,'tools-back').click();
  await openReport(teacher,true);
  await expect(teacher.root.getByTestId('analytics-report')).toBeVisible();
  await teacher.root.getByTestId('analytics-export').click();
  await expect(ctl(teacher,'retry')).toBeVisible();
  await expect(teacher.root.getByTestId('analytics-report')).toHaveCount(0);
  await expect(teacher.root).not.toContainText('Լիլիթ');
  assert.equal(files.length,0);
});

test('advanced analytics gives students only their own fresh history, and never starts a download after a switch',async t=>{
  const school=await reportingSchool(t);
  const started=Promise.withResolvers(),pending=Promise.withResolvers(),ready=Promise.withResolvers();
  let downloads=0;
  t.after(()=>pending.resolve());
  const student=await rolePage(t,16,'/index.html',{school,analyticsMode,profileMode,override:async(body,result)=>{
    if(body.action==='exportHistory'&&++downloads===2){
      started.resolve();
      await pending.promise;
      ready.resolve();
    }
    return result;
  }});
  const {page,root,calls}=student;
  await ctl(student,'analytics').click();
  await ctl(student,'result-year').first().click();
  await expect(ctl(student,'result-row').first()).toBeVisible();
  await expect(ctl(student,'advanced')).toHaveCount(0);
  await ctl(student,'result-years').click();
  await ctl(student,'profile').click();
  const button=root.getByTestId('profile-export');
  const file=await downloadJson(page,button,'haiedu-history.json');
  assert.equal(file.version,'history-24-v1');
  assert.equal(file.events.length,5);
  assert.deepEqual(file.events.map(e=>e.passed),[null,true,null,false,null]);
  assert.doesNotMatch(JSON.stringify(file),/learnerId|response|sessionId|studentId|Լիլիթ/);
  const late=[];
  page.on('download',d=>late.push(d));
  await button.evaluate(btn=>{btn.click();btn.click()});
  await started.promise;
  await page.evaluate(()=>window.__homeFixture.switchAccount());
  await expect(root).toHaveCount(0);
  pending.resolve();
  await ready.promise;
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  assert.equal(late.length,0);
  assert.deepEqual(calls.filter(c=>c.body.action==='exportHistory').map(c=>c.body),
    Array.from({length:2},()=>({schoolId:null,action:'exportHistory'})));
});

test('interventions connect current class analytics to My work, a reviewed proposal and a second assessment',async t=>{
  const {interventionSchool}=await import('../fixtures/interventions.mjs');
  const school=await interventionSchool();
  t.after(()=>school.close());
  const options={school,analyticsMode,interventionMode:'rehearsal-v1'};
  const teacher=await rolePage(t,13,'/teacher.html',options);
  await openReport(teacher,true);
  await teacher.root.getByTestId('analytics-intervene').click();
  const work=(view,key)=>view.root.getByTestId('work-'+key);
  const teach=key=>work(teacher,key);
  await expect(teach('signal')).toHaveCount(2);
  await layout(teacher.page,'intervention-board');
  await teach('suggest').first().press('Enter');
  await expect(teach('kind')).toHaveValue('remediation');
  await expect(teach('learner-'+id(2501))).toBeChecked();
  await expect(teach('learner-'+id(2506))).not.toBeChecked();
  await teach('item-'+id(4013)).uncheck();
  await expect(teach('reason')).toHaveAttribute('required','');
  await teach('save').click();
  assert.ok(!teacher.calls.some(c=>c.body.command?.op==='save'));
  await teach('reason').fill('Նախ թվային հարցերը։');
  await teach('title').fill('Կոտորակների կրկնություն');
  const today=await teach('due').getAttribute('min');
  await teach('due').fill(today);
  await teach('review').fill(today);
  await layout(teacher.page,'intervention-builder');
  await teach('save').click();
  await expect(teach('preview')).toContainText('Կոտորակների կրկնություն');
  await expect(teach('assign')).toHaveCount(0);
  await teach('edit').click();
  await teach('title').fill('Կոտորակներ · վարժանք');
  await teach('reason').fill('Հստակեցրել եմ անվանումը։');
  await teach('save').click();
  await teach('approve').click();
  await expect(teach('assign')).toBeVisible();
  const student=await rolePage(t,2501,'/index.html?view=work',options);
  const learn=key=>work(student,key);
  await expect(learn('inbox')).toBeVisible();
  await expect(learn('open')).toHaveCount(0);
  await teach('assign').dblclick();
  await expect(teach('cancel')).toBeVisible();
  await expect(teach('assign')).toHaveCount(0);
  assert.equal(teacher.calls.filter(c=>c.body.command?.op==='assign').length,1);
  await learn('refresh').click();
  await expect(learn('inbox')).toContainText('Կոտորակներ · վարժանք');
  await expect(learn('inbox')).not.toContainText('Լիլիթ');
  await learn('open').press('Enter');
  await expect(learn('worksheet')).toBeVisible();
  await expect(learn('worksheet').locator('input')).toHaveCount(2);
  await layout(student.page,'intervention-worksheet');
  await learn('number-'+id(4011)).fill('1');
  await learn('number-'+id(4012)).fill('3');
  await learn('submit').dblclick();
  await expect(learn('score')).toContainText('1 / 2');
  assert.equal(student.calls.filter(c=>c.body.command?.op==='submit').length,1);
  await teach('return').click();
  await expect(teach('pending')).toHaveCount(1);
  await teach('details').click();
  await expect(teach('preview')).toContainText('1 / 2');
  await expect(teach('preview')).toContainText('Նախ թվային հարցերը։');
  await layout(teacher.page,'intervention-review');
  await teach('return').click();
  await teach('follow').click();
  await expect(teach('kind')).toHaveValue('reassessment');
  await expect(teach('review')).toHaveValue('');
  await expect(teach('learner-'+id(2501))).toBeChecked();
  await expect(teach('learner-'+id(2502))).toHaveCount(0);
  await teach('item-'+id(4014)).check();
  await teach('save').click();
  await teach('approve').click();
  await teach('assign').click();
  await expect(teach('cancel')).toBeVisible();
  await learn('return').click();
  await learn('open').click();
  const choice=learn('worksheet').getByRole('radio',{name:'1/6',exact:true});
  await choice.check();
  let warned=false;
  student.page.once('dialog',async prompt=>{warned=true;await prompt.dismiss()});
  await learn('return').press('Enter');
  assert.equal(warned,true);
  await expect(choice).toBeChecked();
  await learn('submit').click();
  await expect(learn('score')).toContainText('1 / 1');
  await teach('return').click();
  await expect(teach('details')).toHaveCount(2);
  await expect(teach('follow')).toHaveCount(0);
  await teach('board').locator('.year-row').filter({hasText:'Կրկնակի ստուգում'}).getByTestId('work-details').click();
  await expect(teach('preview')).toContainText('1 / 2');
  await expect(teach('preview')).toContainText('1 / 1');
  await teach('return').click();
  await teach('suggest').first().click();
  await teach('save').click();
  await teach('reason').fill('Դասարանում արդեն քննարկել ենք։');
  await teach('reject').click();
  await expect(teach('preview')).toContainText('Մերժված');
  await expect(teach('assign')).toHaveCount(0);
});

test('current teacher can prepare a manual assessment before the first diagnostic and students cannot bypass it',async t=>{
  const {interventionSchool}=await import('../fixtures/interventions.mjs');
  const school=await interventionSchool();
  t.after(()=>school.close());
  await school.db.exec("delete from public.learning_sessions where class_id='"+id(2401)+"'");
  const options={school,analyticsMode,interventionMode:'rehearsal-v1'};
  const teacher=await rolePage(t,13,'/teacher.html',options);
  const ctl=key=>teacher.root.getByTestId('work-'+key);
  await teacher.root.locator('.year-row').filter({hasText:'7B'}).getByTestId('year-class-work').click();
  await expect(ctl('board')).toContainText('Վերլուծական առաջարկներն այժմ հասանելի չեն');
  await expect(ctl('suggest')).toHaveCount(0);
  await ctl('build').click();
  await ctl('title').fill('Անկախ վարժանք');
  await ctl('item-'+id(4011)).check();
  await ctl('learner-'+id(2501)).check();
  await ctl('save').click();
  await ctl('approve').click();
  await ctl('assign').click();
  await expect(ctl('cancel')).toBeVisible();
  const student=await rolePage(t,2501,'/index.html',options);
  await student.root.getByTestId('year-assigned').click();
  const inbox=student.root.getByTestId('work-inbox');
  await expect(inbox).toContainText('Անկախ վարժանք');
  await expect(inbox).toContainText('նախնական ստուգումը');
  await expect(inbox.getByTestId('work-open')).toHaveCount(0);
  await ctl('reason').fill('Փոխվել է ժամանակացույցը։');
  await ctl('cancel').click();
  await expect(ctl('preview')).toContainText('Չեղարկված');
  await student.root.getByTestId('work-refresh').click();
  await expect(inbox).not.toContainText('Անկախ վարժանք');
});

test('controlled AI is optional, uses current classroom evidence and cannot deliver the teacher draft',async t=>{
  const {aiSchool,practice}=await import('../fixtures/ai25.mjs');
  const school=await aiSchool();
  t.after(()=>school.close());
  await practice(school.db,{submitted:true});
  const options={school,analyticsMode,interventionMode:analyticsMode,aiMode:'simulation-v1'};
  const view=await rolePage(t,13,'/teacher.html',options);
  const ai=key=>view.root.getByTestId('ai-'+key);
  const work=key=>view.root.getByTestId('work-'+key);
  const calls=()=>view.calls.filter(c=>c.body.action==='assistant');
  await view.root.locator('.year-row').filter({hasText:'7B'}).getByTestId('year-class-work').click();
  await expect(ai('summary')).toBeVisible();
  assert.equal(calls().length,0);
  await ai('summary').dblclick();
  await expect(ai('response')).toContainText('10');
  assert.equal(calls().length,1);
  await ai('remediation').first().press('Enter');
  await expect(ai('response')).toHaveCount(2);
  await expect(ai('response').last()).toContainText('Կոտորակ');
  await layout(view.page,'ai-intervention');
  await ai('author').click();
  await expect(ai('text')).toBeVisible();
  await layout(view.page,'ai-authoring');
  const generated=await ai('text').inputValue();
  await ai('text').fill(generated+'\nԱմփոփեք զույգերով։');
  await ai('reason').fill('Համատեղ քննարկում։');
  await ai('edit').click();
  await expect(ai('draft')).toContainText('Տարբերակ 2');
  await ai('reason').fill('Պետք է ճշտել օրինակը։');
  await ai('reject').click();
  await expect(ai('draft')).toContainText('Մերժված');
  await expect(ai('text')).toHaveCount(0);
  await ai('drafts').click();
  await expect(ai('draft')).toContainText('Ամփոփեք զույգերով։');
  await work('details').click();
  await ai('feedback').click();
  await expect(ai('response')).toContainText('1');
  await layout(view.page,'ai-feedback');
  await expect(work('reassess')).toBeEnabled();
  assert.ok(view.calls.filter(c=>c.body.action==='intervention').every(c=>['board','directory'].includes(c.body.command.op)));
  assert.ok(calls().every(c=>!('prompt' in c.body.command)&&!('facts' in c.body.command)));
  const inactive=await rolePage(t,2501,'/index.html?view=work',{...options,aiMode:'off'});
  await expect(inactive.root.getByTestId('work-inbox')).toBeVisible();
  await expect(inactive.root.getByTestId('ai-panel')).toHaveCount(0);
  assert.ok(!inactive.calls.some(c=>c.body.action==='assistant'));
  const pupil=await rolePage(t,2501,'/index.html?view=work',options);
  await expect(pupil.root.getByTestId('ai-hint')).toBeVisible();
  await expect(pupil.root.getByTestId('ai-author')).toHaveCount(0);
  await expect(pupil.root.getByTestId('work-inbox').locator('.year-row')).toHaveCount(1);
  await pupil.root.getByTestId('ai-explanation').press('Enter');
  await expect(pupil.root.getByTestId('ai-response')).toContainText('1 / 2');
  await layout(pupil.page,'ai-student');
  await pupil.root.getByTestId('ai-hint').click();
  await expect(pupil.root.getByTestId('ai-response')).toContainText('Դասի հուշում');
  await expect(pupil.root).not.toContainText('Ամփոփեք զույգերով։');
  await expect(pupil.root.getByTestId('work-submit')).toHaveCount(0);
});

test('controlled AI delays and quota failures leave the original score, inbox and navigation usable',async t=>{
  const {aiSchool,practice}=await import('../fixtures/ai25.mjs');
  const school=await aiSchool();
  t.after(()=>school.close());
  await practice(school.db,{submitted:true});
  let release,started;
  const observed=new Promise(resolve=>{started=resolve});
  const pending=new Promise(resolve=>{release=resolve});
  const student=await rolePage(t,2501,'/index.html?view=work',{
    school,interventionMode:analyticsMode,aiMode:'simulation-v1',override:async(body,result)=>{
      if(body.action!=='assistant')return result;
      if(body.command.task==='hint'){
        started();
        await pending;
        return result;
      }
      return {status:429,body:{status:429,error:'ai_budget_exhausted'}};
    }
  });
  const ctl=key=>student.root.getByTestId(key);
  await ctl('ai-explanation').click();
  await expect(ctl('ai-panel')).toContainText('սահմանը սպառվել է');
  await expect(ctl('work-inbox')).toContainText('1 / 2');
  await ctl('ai-hint').click();
  await observed;
  await expect(ctl('ai-hint')).toBeDisabled();
  await ctl('year-tools-back').click();
  await expect(ctl('year-placement')).toBeVisible();
  release();
  await ctl('year-assigned').click();
  await expect(ctl('work-inbox')).toContainText('1 / 2');
  await expect(ctl('ai-hint')).toBeEnabled();
  await expect(ctl('ai-response')).toHaveCount(0);
  assert.equal(student.calls.filter(c=>c.body.action==='assistant').length,2);
});

// A year dashboard session and the server-side assignment record must agree
// after an interruption. The accounts use separate browser contexts.
async function interruptedAssignment(t,override){
  const {interventionSchool}=await import('../fixtures/interventions.mjs');
  const {practice}=await import('../fixtures/ai25.mjs');
  const school=await interventionSchool();
  t.after(()=>school.close());
  const plan=await practice(school.db);
  const options={school,analyticsMode,interventionMode:'rehearsal-v1'};
  const student=await rolePage(t,2501,'/index.html?view=work',{...options,override});
  const learn=key=>student.root.getByTestId('work-'+key);
  const submissions=()=>student.calls.filter(c=>c.body.command?.op==='submit').map(c=>c.body.command);
  const results=async()=>Number((await school.db.query(
    'select count(*) as n from private.intervention_results_245 where plan_id=$1',[plan.planId])).rows[0].n);
  await learn('open').press('Enter');
  await expect(learn('worksheet')).toContainText('Մինչև հանձնելը դրանք չեն պահպանվում');
  return {options,student,plan,learn,submissions,results};
}

test('student worksheet protects partial answers on both return paths and allows explicit discard',async t=>{
  const {student,learn,submissions,results}=await interruptedAssignment(t);
  const {page,root}=student;
  await layout(page,'phase3-worksheet');
  const dialogs=[];
  let discard=false;
  page.on('dialog',async d=>{
    dialogs.push(d.message());
    if(discard)await d.accept();
    else await d.dismiss();
  });
  const first=learn('number-'+id(4011));
  const back=root.getByTestId('year-tools-back');
  const mayUnload=()=>page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
  assert.equal(await mayUnload(),true);
  await learn('return').press('Enter');
  await expect(learn('inbox')).toBeVisible();
  assert.deepEqual(dialogs,[]);
  await learn('open').click();
  await first.fill('1,0');
  await learn('return').press('Enter');
  assert.equal(dialogs.length,1,'a keyboard user can keep the current worksheet');
  await expect(first).toHaveValue('1,0');
  assert.equal(await mayUnload(),false);
  await back.click();
  assert.equal(dialogs.length,2,'year navigation uses the same decision');
  await expect(first).toHaveValue('1,0');
  await first.clear();
  assert.equal(await mayUnload(),true);
  await learn('return').click();
  await expect(learn('inbox')).toBeVisible();
  assert.equal(dialogs.length,2);
  await learn('open').press('Enter');
  await first.fill('0');
  discard=true;
  await back.press('Enter');
  await expect(root.getByTestId('year-assigned')).toBeVisible();
  assert.equal(dialogs.length,3);
  assert.equal(await mayUnload(),true);
  await root.getByTestId('year-assigned').click();
  await learn('open').click();
  await expect(first).toHaveValue('');
  assert.deepEqual(submissions(),[]);
  assert.equal(await results(),0);
});

test('student worksheet retries a lost receipt once and both dashboards agree after reload',async t=>{
  let lost=false;
  const {options,student,plan,learn,submissions,results}=await interruptedAssignment(t,(body,result)=>{
    // Only drop delivery after SQL and the handler have completed.
    if(body.command?.op==='submit'&&result.status===200&&result.body.status===200&&!lost){
      lost=true;
      return {status:503,body:{error:'service_unavailable'}};
    }
    return result;
  });
  const first=learn('number-'+id(4011)),second=learn('number-'+id(4012));
  await student.page.setViewportSize({width:390,height:780});
  await first.fill('1');
  await second.fill('3');
  await learn('submit').press('Enter');
  await expect(learn('retry')).toBeVisible();
  assert.equal(lost,true);
  assert.equal(await results(),1);
  const decisions=[];
  student.page.on('dialog',async d=>{decisions.push(d.message());await d.dismiss()});
  await learn('retry').press('Enter');
  await expect(learn('score')).toContainText('1 / 2');
  assert.equal(submissions().length,2);
  assert.deepEqual(submissions()[0],submissions()[1]);
  assert.equal(await results(),1);
  await learn('return').click();
  await expect(learn('inbox')).toContainText('1 / 2');
  await student.page.reload();
  await expect(learn('inbox')).toContainText('1 / 2');
  await expect(learn('open')).toHaveCount(0);
  const teacher=await rolePage(t,13,'/teacher.html',options);
  await teacher.root.locator('.year-row').filter({hasText:'7B'}).getByTestId('year-class-work').click();
  await teacher.root.getByTestId('work-details').press('Enter');
  const review=teacher.root.getByTestId('work-preview');
  await expect(review).toContainText(plan.title);
  await expect(review).toContainText('1 / 2');
  await expect(review).toContainText('№ 7FB6-0673-68ED');
  await expect(learn('inbox')).not.toContainText('№ 7FB6-0673-68ED');
  assert.deepEqual(decisions,[]);
  await layout(teacher.page,'phase3-teacher-receipt');
});
