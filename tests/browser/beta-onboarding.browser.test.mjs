// Existing onboarding screens with synthetic SDK responses and no mail transport.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {betaSchool,betaRoute} from '../fixtures/beta-school.mjs';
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
  await page.addInitScript(({role,actor,campuses,enabled})=>{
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
        if(name==='manage-staff-invitation')return {data:{invitations:[],...(enabled?{betaTools:{actorId:actor}}:{})}};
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
  },{role,actor:fixture?id(n):'initial',enabled:Boolean(fixture),campuses:fixture?
    (multi?[1,2]:[n===12?2:1]).map(i=>({id:id(i),name:i===1?'«Արև» դպրոց':'«Լույս» դպրոց',school_code:i===1?'ONE':'TWO'})):null});
  await page.goto(server.origin+'/school-admin.html'+(role==='admin'||fixture?'':'#teacherPanel'));
  await expect(page.locator(role==='admin'?'#masterPanel':fixture?'#overviewPanel':'#teacherPanel')).toBeVisible();
  if(fixture)await expect(page.getByTestId('beta-tools')).toBeVisible();
  else await expect(page.getByTestId('beta-tools')).toHaveCount(0);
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
async function checkLayout(page,name){
  const root=tools(page)('tools');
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
    if(dir)await page.screenshot({path:dir+'/'+name+'-'+width+'-'+size+'.png'});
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
