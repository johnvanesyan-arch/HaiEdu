// Existing onboarding screens with synthetic SDK responses and no mail transport.
import {nationalDemo} from '../fixtures/national-demo.mjs';
import {nationalTextHy as labels} from '../../web/national-copy.hy.mjs';
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {betaSchool,betaRoute} from '../fixtures/beta-school.mjs';
import {rateLimitFallback} from '../../web/rate-budget-feedback.mjs';
import {adminTextHy as adminCopy} from '../../web/admin-copy.hy.mjs';
import {betaTextHy as hy} from '../../web/beta-copy.hy.mjs';
let browser,server;
before(async()=>{
  server=await serveWeb(process.env.YEAR_COMPILED==='1'?'dist-web':'web');
  browser=await chromium.launch({headless:true});
});
after(async()=>{await browser?.close();await server?.close()});
async function dashboard(t,role,{fixture,n=role==='admin'?10:11,intercept,multi=false}={}){
  const ctx=await browser.newContext({viewport:{width:390,height:860},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage(),errors=[];
  t.after(async()=>{await ctx.close();assert.deepEqual(errors,[])});
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{
    if(new URL(r.request().url()).origin===server.origin)return r.continue();
    errors.push('unexpected remote request');
    return r.abort();
  });
  if(fixture)await page.exposeFunction('betaGateway',async body=>{
    const reply=await fixture.actor(n).post(betaRoute,body);
    return intercept?intercept(body,reply):reply;
  });
  await page.addInitScript(({role,actor,campuses,enabled,national})=>{
    const login=id=>({user:{id},access_token:'isolated-only'});
    let session=login(actor);
    const listeners=[];
    const schools=campuses??['a','b'].map(id=>({id,school_code:id.toUpperCase(),name:'School '+id}));
    window.changeActor=()=>{
      session=login('second');
      for(const handler of listeners)handler('SIGNED_IN',session);
    };
    window.requests=[];
    window.delayed=[];
    window.__haieduSupabaseClient={
      auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),
        onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}},
        mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}})}},
      from:()=>({select(){return this},eq(){return this},order:async()=>({data:schools}),
        maybeSingle:async()=>({data:{role,account_status:'active'}})}),
      functions:{invoke:async(name,{body})=>{
        if(name==='get-school-subject-options'){
          if(window.hold)await new Promise(r=>window.delayed.push(r));
          return {data:{subjects:[{id:'subject-'+body.schoolId,nameHy:'Course '+body.schoolId}]}};
        }
        if(name==='provision-staff-account'){
          window.requests.push({kind:body.kind,school:body.schoolId,subject:body.subjectId});
          await new Promise(r=>window.delayed.push(r));
          return {data:{}};
        }
        if(name==='manage-staff-invitation')return {data:{invitations:[],...(enabled?{betaTools:{actorId:actor,national}}:{})}};
        if(name==='institutional-beta'){
          const r=await window.betaGateway(body);
          return r.status===200?{data:r.body}:{data:null,error:{context:new Response(JSON.stringify(r.body),{status:r.status})}};
        }
        if(name==='manage-school-academic-year')return {data:{years:[]}};
        if(name==='get-school-teachers')return {data:{teachers:[]}};
        if(name==='get-school-performance-analytics')return {data:{options:{},analytics:{},scope:body}};
        throw Error('Unexpected operation');
      }},
    };
  },{role,actor:fixture?id(n):'initial',enabled:Boolean(fixture),national:fixture?.national===true,campuses:fixture?
    (multi?[1,2]:[n===12?2:1]).map(i=>({id:id(i),name:i===1?'«Արև» դպրոց':'«Լույս» դպրոց',school_code:i===1?'ONE':'TWO'})):null});
  await page.goto(server.origin+'/school-admin.html'+(role==='admin'||fixture?'':'#teacherPanel'));
  await expect(page.locator(role==='admin'?'#masterPanel':fixture?'#overviewPanel':'#teacherPanel')).toBeVisible();
  if(fixture)await expect(page.getByTestId('beta-tools')).toBeVisible();
  else await expect(page.getByTestId('beta-tools')).toHaveCount(0);
  if(!fixture?.national)await expect(page.getByTestId('national-tools')).toHaveCount(0);
  return page;
}
const fill=async(p,field)=>p.locator('#'+field).fill('fictional'+String.fromCharCode(64)+'example.invalid');
const settle=async(p,index)=>p.evaluate(async i=>{
  window.delayed[i]();
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
},index);
test('the selected school owns the subject list after overlapping loads and after issuing an invitation',async t=>{
  const p=await dashboard(t,'school_admin');
  const school=p.locator('#teacherSchool'),subject=p.locator('#teacherSubject');
  await expect(subject).toHaveValue('subject-a');
  await p.evaluate(()=>window.hold=true);
  await school.selectOption('b');
  await school.selectOption('a');
  await school.selectOption('b');
  await expect.poll(()=>p.evaluate(()=>window.delayed.length)).toBe(3);
  await settle(p,2);
  await settle(p,1);
  await expect(subject).toHaveValue('subject-b');
  await settle(p,0);
  await fill(p,'teacherEmail');
  await p.locator('#teacherForm').evaluate(form=>{form.requestSubmit();form.requestSubmit()});
  await expect.poll(()=>p.evaluate(()=>window.requests)).toEqual([{kind:'teacher',school:'b',subject:'subject-b'}]);
  await settle(p,3);
  await expect(p.locator('#teacherEmail')).toHaveValue('');
  await expect(school).toHaveValue('b');
  await expect(subject).toHaveValue('subject-b');
});
test('a pending teacher invitation cannot clear the next school’s draft',async t=>{
  const p=await dashboard(t,'school_admin');
  await expect(p.locator('#teacherSubject')).toHaveValue('subject-a');
  await fill(p,'teacherEmail');
  await p.locator('#teacherForm button[type=submit]').click();
  await p.locator('#teacherSchool').selectOption('b');
  await expect(p.locator('#teacherSubject')).toHaveValue('subject-b');
  await p.locator('#teacherEmail').fill('second'+String.fromCharCode(64)+'example.invalid');
  await settle(p,0);
  await expect(p.locator('#teacherSchool')).toHaveValue('b');
  await expect(p.locator('#teacherEmail')).not.toHaveValue('');
  await expect(p.locator('#teacherMessage')).toBeEmpty();
});
test('a platform account change retires the first-school controls and ignores outstanding replies',async t=>{
  const p=await dashboard(t,'admin');
  await p.locator('#schoolName').fill('Example school');
  await fill(p,'schoolAdminEmail');
  await p.locator('#schoolForm button[type=submit]').click();
  await p.evaluate(()=>window.changeActor());
  await settle(p,0);
  await expect(p.locator('#masterPanel')).toBeHidden();
  await expect(p.locator('#pendingPanel')).toBeHidden();
  await expect(p.locator('#schoolAdminEmail')).toHaveValue('');
  await expect(p.locator('#schoolMessage')).toBeEmpty();
});

const tools=page=>name=>page.getByTestId('beta-'+name);
async function checkLayout(page,name,root=tools(page)('tools')){
  for(const [width,size] of [[1280,16],[1280,32],[320,32],[390,16]]){
    await page.setViewportSize({width,height:860});
    await page.evaluate(async px=>{
      document.documentElement.style.fontSize=px+'px';
      await document.fonts.ready;
    },size);
    const overflow=await root.evaluate(el=>[document.documentElement,el,...el.querySelectorAll('*')]
      .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1)
      .map(n=>[n.tagName,n.dataset.testid,n.scrollWidth,n.clientWidth]));
    assert.deepEqual(overflow,[],name+' '+width+' '+size+' '+JSON.stringify(overflow));
    const dir=process.env.BETA_SCREENSHOTS;
    await root.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    // A fixed skip link belongs above the viewport until it receives focus.
    const link=page.locator('.skip-link');
    await expect.poll(()=>link.evaluate(a=>a.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
    if(dir){
      if(await root.getAttribute('data-testid')==='national-tools'){
        await page.getByTestId('national-content').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
      }
      await page.screenshot({path:dir+'/'+name+'-'+width+'-'+size+'.png'});
    }
  }
}

test('the school can review a complete setup, retry a lost receipt exactly once, then hold it',async t=>{
  const fixture=await betaSchool(),attempts=[];
  t.after(()=>fixture.close());
  const p=await dashboard(t,'school_admin',{fixture,intercept(body,reply){
    if(body.action==='reviewConfiguration'){
      attempts.push({body,status:reply.status});
      if(attempts.length===1)return {status:503,body:{error:'beta_service_unavailable'}};
    }
    return reply;
  }});
  const b=tools(p);
  await b('configuration').press('Enter');
  await expect(b('tools')).toContainText(hy['beta.missing']);
  await expect(b('review')).toHaveCount(0);
  await fixture.prepare();
  await b('refresh').click();
  await expect(b('route')).toHaveCount(2);
  await b('route').first().locator('summary').click();
  await checkLayout(p,'config');
  await expect(b('review')).toBeDisabled();
  await b('check').check();
  await b('review').evaluate(button=>{button.click();button.click()});
  await expect(b('retry')).toBeVisible();
  assert.equal(attempts.length,1);
  await b('retry').click();
  await expect(b('tools')).toContainText(hy['beta.reviewed']);
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].status,200);
  assert.deepEqual(attempts[0],attempts[1]);
  await b('hold').click();
  await expect(b('tools')).toContainText(hy['beta.held']);
  assert.equal((await fixture.request(11,'configuration')).launchAllowed,false);
});

test('only the reporting school can confirm the platform resolution, with no personal details in the queue',async t=>{
  const fixture=await betaSchool();
  t.after(()=>fixture.close());
  const school=await dashboard(t,'school_admin',{fixture}),s=tools(school);
  await s('support').click();
  await expect(s('create')).toBeDisabled();
  await s('category').selectOption('privacy');
  await s('create').click();
  await expect(s('ticket')).toContainText(hy['beta.escalated']);
  await expect(s('ticket')).toContainText(hy['beta.urgent']);
  await checkLayout(school,'support');
  const other=tools(await dashboard(t,'school_admin',{fixture,n:12}));
  await other('support').click();
  await expect(other('tools')).toContainText(hy['beta.empty']);
  await expect(other('ticket')).toHaveCount(0);
  const admin=await dashboard(t,'admin',{fixture}),a=tools(admin);
  await expect(a('configuration')).toHaveCount(0);
  await a('support').click();
  await expect(a('school')).toHaveCount(1);
  await checkLayout(admin,'platform');
  await a('school').click();
  await a('claim').click();
  await a('solution').selectOption('guidance');
  await checkLayout(admin,'resolution');
  for(const n of [10,11,12])await expect(a('tools')).not.toContainText(id(n));
  await expect(a('tools').locator('textarea,input')).toHaveCount(0);
  await a('resolve').click();
  await expect(a('ticket')).toContainText(hy['beta.resolved']);
  await expect(a('close')).toHaveCount(0);
  await s('refresh').click();
  await s('close').click();
  await expect(s('ticket')).toContainText(hy['beta.closed']);
  await a('schools').click();
  await expect(a('tools')).toContainText(hy['beta.empty']);
});

test('a late school reply is discarded after changing scope and a changed identity removes the controls',async t=>{
  const fixture=await betaSchool();
  t.after(()=>fixture.close());
  let release;
  const p=await dashboard(t,'school_admin',{fixture,multi:true,intercept(body,reply){
    if(body.action==='configuration')return new Promise(done=>{release=()=>done(reply)});
    return reply;
  }});
  const b=tools(p);
  await b('configuration').click();
  await expect.poll(()=>typeof release).toBe('function');
  await p.locator('#overviewSchool').selectOption(id(2));
  release();
  await b('support').click();
  await expect(b('tools')).toContainText(hy['beta.denied']);
  await expect(b('tools')).not.toContainText(hy['beta.missing']);
  await expect(b('hold')).toHaveCount(0);
  await p.evaluate(()=>window.changeActor());
  await expect(b('tools')).toHaveCount(0);
});

const national=page=>key=>page.getByTestId('national-'+key);
test('master freezes a national report, reviews one school and stages a release without granting access',async t=>{
  const fixture=await nationalDemo();
  t.after(()=>fixture.close());
  const requests=[];
  const page=await dashboard(t,'admin',{fixture,intercept(body,reply){
    const c=body.command;
    if(c?.op==='publishSnapshot'){
      requests.push(c);
      if(requests.length===1)return {status:503,body:{error:'national_service_unavailable'}};
    }
    return reply;
  }});
  const b=national(page),click=k=>b(k).click();
  await b('open').press('Enter');
  await expect(b('scope')).toHaveValue('');
  await checkLayout(page,'regions',b('tools'));
  await click('report');
  await b('year').fill(String(fixture.year));
  await click('view');
  await click('publishSnapshot');
  await expect(b('content')).toContainText(labels['national.freeze']);
  assert.match(labels['national.freeze'],/միայն.*գործող.*աշակերտ/);
  assert.match(labels['national.freeze'],/կրկին կազմել հնարավոր չէ/);
  await checkLayout(page,'national-publication',b('tools'));
  await b('confirm').evaluate(n=>{n.click();n.click()});
  await click('retry');
  await expect(b('report-result')).toContainText('55%');
  await expect(b('report-result')).toContainText(/\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/);
  assert.equal(requests.length,2);
  assert.deepEqual(requests[0],requests[1]);
  await expect(b('publishSnapshot')).toHaveCount(0);
  await checkLayout(page,'metrics',b('tools'));
  await click('schools');
  await b('curriculum').first().click();
  await b('content').locator('button[data-testid="national-view"]').first().click();
  await expect(b('observe')).toBeVisible();
  for(const decision of ['observe','stage','pause','resume','promote']){
    await click(decision);
    await click('confirm');
  }
  await expect(b('rollback')).toBeVisible();
  await checkLayout(page,'policy',b('tools'));
  await click('rollback');
  await click('confirm');
  await expect(b('policy')).toContainText(labels['national.rolledBack']);
  await click('delegates');
  await expect(b('revoke')).toHaveCount(2);
  await checkLayout(page,'delegates',b('tools'));
  await b('revoke').first().click();
  await click('confirm');
  await expect(b('revoke')).toHaveCount(1);
  await b('destination').first().selectOption(fixture.regionA);
  await b('delegate').first().click();
  await click('confirm');
  await expect(b('revoke')).toHaveCount(2);
  await click('operations');
  await click('drill');
  await b('result').selectOption('passed');
  await b('seconds').fill('25');
  await b('tables').fill('10');
  await click('confirm');
  await expect(b('content')).toContainText(labels['national.passed']);
  await checkLayout(page,'operations',b('tools'));
});

test('regional oversight respects scope, escalation, account changes and late reports',async t=>{
  const fixture=await nationalDemo({publish:true});
  t.after(()=>fixture.close());
  let release,requested;
  const arrived=new Promise(r=>requested=r),block=new Promise(r=>release=r);
  let delay=false;
  const page=await dashboard(t,'school_admin',{fixture,intercept:async(body,reply)=>{
    if(delay&&body.command?.op==='analytics'){requested();await block}
    return reply;
  }});
  const b=national(page),click=k=>b(k).click();
  await click('open');
  await expect(b('scope')).toHaveValue(fixture.regionA);
  await expect(b('scope').locator('option')).toHaveCount(1);
  await expect(b('delegates')).toHaveCount(0);
  await click('schools');
  await expect(b('content')).toContainText('«Արև»');
  await expect(b('content')).not.toContainText('«Լույս»');
  await expect(b('curriculum')).toHaveCount(0);
  await click('operations');
  await click('acknowledge');
  await click('confirm');
  await click('escalate');
  await click('confirm');
  await expect(b('content')).toContainText(labels['national.escalated']);
  await expect(b('drill')).toHaveCount(0);
  await click('report');
  await b('year').fill(String(fixture.year));
  await click('view');
  await expect(b('report-result')).toContainText('60%');
  await checkLayout(page,'regional',b('tools'));
  delay=true;
  await click('report');
  await arrived;
  await click('close');
  release();
  await click('open');
  await expect(b('scope')).toHaveValue(fixture.regionA);
  await expect(b('report-result')).toHaveCount(0);
  await page.evaluate(()=>window.changeActor());
  await expect(b('tools')).toHaveCount(0);
});

test('a master reviews an unlinked school before assigning it, and changing scope clears the pending review',async t=>{
  const fixture=await nationalDemo();
  t.after(()=>fixture.close());
  await fixture.db.query('insert into public.schools(id,name,school_code) values($1,$2,$3)',[id(2680),'Նոր դպրոց','NEW']);
  const page=await dashboard(t,'admin',{fixture});
  const b=national(page),click=k=>b(k).click();
  await click('open');
  await b('name').fill('Արևելք');
  await click('createRegion');
  await click('confirm');
  await expect(b('scope').locator('option')).toHaveCount(4);
  const east=(await fixture.call(10,{op:'directory'})).regions.find(r=>r.name==='Արևելք').id;
  await click('schools');
  await b('link').selectOption(east);
  await click('linkSchool');
  await expect(b('content')).toContainText('Նոր դպրոց');
  await b('scope').selectOption(east);
  await expect(b('confirm')).toHaveCount(0);
  assert.equal((await fixture.call(10,{op:'directory'})).unmapped,1);
  await b('scope').selectOption('');
  await click('schools');
  await b('link').selectOption(east);
  await click('linkSchool');
  await click('confirm');
  await expect(b('status')).toHaveText(labels['national.saved']);
  await b('scope').selectOption(east);
  await click('schools');
  await expect(b('content')).toContainText('Նոր դպրոց');
  await expect(b('linkSchool')).toHaveCount(0);
  assert.equal((await fixture.call(10,{op:'directory'})).unmapped,0);
});

// Delay only the selected school operation. All other reads use the ordinary
// dashboard mock so independent selectors and the overview can change freely.
async function schoolControls(t,section){
  const page=await dashboard(t,'school_admin');
  await page.evaluate(section=>{
    const gateway=window.__haieduSupabaseClient.functions,invoke=gateway.invoke;
    const year={label:'2026–27',id:'current',starts_on:'2000-01-01',ends_on:'2199-12-31',status:'active'};
    const member={membership_id:'teacher',display_name:'Fixture',subjects:[],classes:[],membership_status:'active'};
    const fail=(status,code)=>({data:null,error:{context:new Response(JSON.stringify({error:code}),{status})}});
    window.state={years:{},teachers:{},reads:[],hold:'',status:0};
    gateway.invoke=async(name,options)=>{
      const {schoolId,action}=options.body,s=window.state;
      const roster=name==='get-school-teachers',years=name==='manage-school-academic-year';
      if(!roster&&!years&&name!=='manage-school-teacher')return invoke(name,options);
      const op=roster?'roster':action;
      const status=s.status;
      if(roster||op==='list')s.reads.push([op,schoolId]);
      else window.requests.push([op,schoolId]);
      if(op===s.hold)await new Promise(done=>window.delayed.push(done));
      if(roster){
        const account_status=s.teachers[schoolId];
        if(account_status==='failed')return fail(503,'school_teachers_failed');
        return {data:{teachers:account_status?[{...member,account_status}]:[]}};
      }
      if(op==='list'){
        if(s.years[schoolId]==='failed')return fail(503,'school_years_unavailable');
        return {data:{years:s.years[schoolId]?[{...year,status:s.years[schoolId]}]:[]}};
      }
      if(status)return fail(status,status===409?'school_year_overlap':status===429?'rate_limit_exceeded':'failed');
      if(years)s.years[schoolId]=op==='archive'?'archived':'active';
      return {data:op==='create'?{yearId:year.id}:{updated:true}};
    };
    location.hash=section;
  },section);
  await expect(page.locator('#'+section)).toBeVisible();
  return page;
}
const configure=(page,state)=>page.evaluate(data=>Object.assign(window.state,data),state);
const adminLabel=key=>adminCopy['admin.school_admin.'+key];
const enterYear=async page=>{
  await page.locator('#yearLabel').fill('2026–27');
  await page.locator('#yearStart').fill('2026-09-01');
  await page.locator('#yearEnd').fill('2027-06-30');
};
test('basic school readiness waits for both lists and counts usable teachers after a failed refresh',async t=>{
  const p=await schoolControls(t,'overviewPanel'),school=p.locator('#overviewSchool');
  const hint=p.locator('#overviewMessage'),count=p.locator('#overviewTeachers');
  await configure(p,{years:{a:'failed',b:'active'},teachers:{a:'active',b:'active'},hold:'roster'});
  await school.selectOption('b');
  await expect(p.locator('#overviewYear')).toHaveText('2026–27');
  await expect(hint).toHaveText(adminLabel('loadSchoolAnalytics'));
  await settle(p,0);
  await expect(hint).toHaveText(adminLabel('renderOverview.6'));
  await expect(count).toHaveText('1');
  await configure(p,{hold:'',teachers:{a:'active',b:'failed'}});
  await p.evaluate(()=>location.hash='teachersPanel');
  await p.locator('#refreshTeachersBtn').press('Enter');
  await expect(p.locator('#rosterMessage')).toHaveText(adminLabel('loadTeacherRoster'));
  await p.evaluate(()=>location.hash='overviewPanel');
  await expect(count).toHaveText('—');
  await expect(hint).toHaveText(adminLabel('loadTeacherRoster'));
  await checkLayout(p,'overview-failed',p.locator('#overviewPanel'));
  for(const account of [null,'suspended','active']){
    await school.selectOption('a');
    await expect(hint).toHaveText(adminLabel('loadYears'));
    await configure(p,{teachers:{a:'active',b:account}});
    await school.selectOption('b');
    await expect(count).toHaveText(account==='active'?'1':'0');
    await expect(hint).toHaveText(adminLabel(account==='active'?'renderOverview.6':'renderOverview.5'));
  }
});

for(const back of [false,true])for(const status of [0,409])
test('a delayed year create stays on its original view '+(back?'A→B→A':'A→B')+' status '+status,async t=>{
  const p=await schoolControls(t,'yearPanel'),school=p.locator('#yearSchool');
  await configure(p,{hold:'create',status});
  await enterYear(p);
  await p.locator('#yearForm button').press('Enter');
  await school.selectOption('b');
  if(back)await school.selectOption('a');
  await expect(p.locator('#yearList')).toHaveText(adminLabel('loadYears.2'));
  const reads=await p.evaluate(()=>window.state.reads);
  await settle(p,0);
  assert.deepEqual(await p.evaluate(()=>window.requests),[['create','a']]);
  assert.deepEqual(await p.evaluate(()=>window.state.reads),reads);
  await expect(p.locator('#yearMessage')).toBeEmpty();
  await expect(p.locator('#yearForm button')).toBeEnabled();
  if(back)await school.selectOption('b');
  await school.selectOption('a');
  await expect(p.locator('#yearList')).toContainText(status?adminLabel('loadYears.2'):'2026–27');
});

test('year creation distinguishes SDK overlap, throttling and other errors',async t=>{
  const p=await schoolControls(t,'yearPanel');
  await enterYear(p);
  for(const [status,expected] of [[409,adminLabel('page.3')],[429,rateLimitFallback],[503,adminLabel('page.4')]]){
    await configure(p,{status});
    await p.locator('#yearForm button').press('Enter');
    await expect(p.locator('#yearMessage')).toHaveText(expected);
    if(status===409)await checkLayout(p,'year-overlap',p.locator('#yearPanel'));
  }
});

for(const [panel,selector,list,messageId,action] of [
  ['yearPanel','yearSchool','yearList','yearMessage','restore'],
  ['teachersPanel','rosterSchool','teacherRoster','rosterMessage','archive'],
])test('a delayed '+action+' cannot refresh another school’s '+panel,async t=>{
  const p=await schoolControls(t,panel);
  await configure(p,{years:{b:'archived'},teachers:{b:'active'},hold:action});
  await p.locator('#'+selector).selectOption('b');
  const rows=p.locator('#'+list);
  if(action==='restore')await rows.locator('summary').press('Enter');
  p.on('dialog',dialog=>dialog.accept());
  await rows.getByRole('button',{name:adminCopy['admin.admin.actionButtons.'+(action==='restore'?'7':'4')],exact:true}).press('Enter');
  await p.locator('#'+selector).selectOption('a');
  const feedback=p.locator('#'+messageId);
  if(action==='archive')await expect(feedback).toHaveText(adminLabel('loadTeacherRoster.2'));
  const before=await feedback.textContent(),reads=await p.evaluate(()=>window.state.reads);
  await settle(p,0);
  assert.deepEqual(await p.evaluate(()=>window.requests),[[action,'b']]);
  assert.deepEqual(await p.evaluate(()=>window.state.reads),reads);
  await expect(feedback).toHaveText(before);
});

test('school and platform support show the same unambiguous local timestamp',async t=>{
  const fixture=await betaSchool();
  t.after(()=>fixture.close());
  const intercept=(body,reply)=>{
    if(body.action==='supportList')for(const ticket of reply.body.data.cases){
      ticket.openedAt=new Date(2026,8,1,17,30).toISOString();
    }
    return reply;
  };
  const school=tools(await dashboard(t,'school_admin',{fixture,intercept}));
  await school('support').click();
  await school('category').selectOption('privacy');
  await school('create').click();
  await expect(school('ticket')).toBeVisible();
  const platform=tools(await dashboard(t,'admin',{fixture,intercept}));
  await platform('support').click();
  await platform('school').click();
  await expect(platform('ticket')).toBeVisible();
  for(const ticket of [school('ticket'),platform('ticket')]){
    assert.ok((await ticket.innerText()).includes(hy['beta.time'].replace('{value}','01.09.2026 17:30')));
  }
});

test('delegation shows the home region and national option and recovers from a stale choice',async t=>{
  const fixture=await nationalDemo();
  t.after(()=>fixture.close());
  const p=await dashboard(t,'admin',{fixture}),b=national(p);
  await b('open').press('Enter');
  await b('delegates').press('Enter');
  for(const total of [1,0]){
    await b('revoke').first().press('Enter');
    await b('confirm').press('Enter');
    await expect(b('revoke')).toHaveCount(total);
  }
  const destinations=b('destination');
  assert.deepEqual(await destinations.evaluateAll(fields=>fields.map(el=>Array.from(el.options,o=>o.value))),
    [['','all',fixture.regionA],['','all',fixture.regionB]]);
  await checkLayout(p,'national-destinations',b('tools'));
  await destinations.first().selectOption(fixture.regionA);
  await b('delegate').first().press('Enter');
  // A change after preview must not be mistaken for expiry of the operator.
  await fixture.db.query("update public.profiles set account_status='suspended' where id=$1",[id(11)]);
  await b('confirm').press('Enter');
  await expect(b('status')).toHaveText(labels['national.conflict']);
  await b('retry').press('Enter');
  await b('delegates').press('Enter');
  await expect(destinations).toHaveCount(1);
  await expect(b('content')).toContainText(labels['national.grantUnavailable']);
  await expect(b('revoke')).toHaveCount(0);
});

test('the one-time report counts only represented schools for the selected academic start year',async t=>{
  const f=await nationalDemo();
  t.after(()=>f.close());
  const schoolId=id(70999),yearId=id(71999);
  await f.db.query('insert into public.schools(id,name,school_code) values ($1,$2,$3)',[schoolId,'Synthetic 9','TEST26-9']);
  await f.call(10,{op:'linkSchool',regionId:f.regionA,schoolId,requestId:crypto.randomUUID()});
  const directory=await f.call(10,{op:'directory'});
  assert.equal(directory.regions.reduce((total,r)=>total+r.schools,0),9);
  // A current year with another start year and no placements is outside this census.
  await f.db.query(`insert into public.academic_years(id,school_id,label,starts_on,ends_on,status,created_by)
    values ($1,$2,'Other',make_date($3,12,31),current_date+10,'active',$4)`,[yearId,schoolId,f.year-1,id(10)]);
  await f.db.query('insert into private.school_year_context(school_id,current_year_id,enabled) values ($1,$2,true)',[schoolId,yearId]);
  const p=await dashboard(t,'admin',{fixture:f}),b=national(p);
  await b('open').press('Enter');
  await b('report').press('Enter');
  await b('year').fill(String(f.year));
  await b('view').press('Enter');
  await expect(b('content')).toContainText(labels['national.freeze']);
  await b('publishSnapshot').press('Enter');
  await expect(b('content')).toContainText(labels['national.freeze']);
  assert.doesNotMatch(labels['national.freeze'],/բոլոր կցված դպրոցները/);
  await b('confirm').press('Enter');
  await expect(b('status')).toHaveText(labels['national.saved']);
  const report=year=>f.call(10,{op:'analytics',regionId:null,year});
  assert.equal((await report(f.year)).schools,8);
  assert.equal((await report(f.year-1)).state,'pending');
});
