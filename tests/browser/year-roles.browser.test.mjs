// Real dashboard controllers, local SDK fixtures, and the isolated PostgreSQL
// command handler. No network request is allowed outside the local web root.
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {installTeacherPerformanceFixture} from '../fixtures/teacher-performance-browser.mjs';
import {yearBrowserBackend,serviceRpc} from '../fixtures/year-browser-backend.mjs';
import {installYearBackend,yearEdge,endpoint} from '../fixtures/year-edge.mjs';
import {runYearWorker} from '../../supabase/releases/sprint-18-5/year-worker.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';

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
async function rolePage(t,actor,path,{enabled=true,conflict=true,override,school}={}){
  const backend=school??await yearBrowserBackend({conflict});
  const context=await browser.newContext({viewport:{width:1280,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  const calls=[],errors=[],init={schoolId:id(1),actorId:id(actor),enabled,integrated:Boolean(school)};
  if(school){
    const api=yearEdge(backend.db,actor);
    await page.exposeFunction('yearGateway',async(name,body)=>{
      calls.push({name,body});
      const result=await api.post(name,body);
      if(result.status!==200)errors.push([name,result.status,result.body.error]);
      return result;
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
  const startup=actor===11?'('+installAdmin.toString()+')(args);':actor<=15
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
    const failures=await root.evaluate(el=>[el,...el.querySelectorAll('label,button,.year-row,.year-header,.year-content,.year-panel,.year-grid')]
      .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth,n.clientWidth]));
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
