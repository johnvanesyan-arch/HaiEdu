// Connected checks against the same disposable database. Set YEAR_COMPILED=1
// after build:web to run the generated application instead of source modules.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {nationalSchool,seedDirectory,id} from '../fixtures/national-db.mjs';
import {yearEdge} from '../fixtures/year-edge.mjs';
import {betaRoute} from '../fixtures/beta-school.mjs';
import {betaTextHy as beta} from '../../web/beta-copy.hy.mjs';
import {nationalTextHy as national} from '../../web/national-copy.hy.mjs';

const compiled=process.env.YEAR_COMPILED==='1';
const capture=process.env.PHASE3_ADMIN_SCREENSHOTS;
const layouts=[[1280,16],[1280,32],[390,16],[320,32]];

async function fit(page,root,label){
  for(const [width,size] of layouts){
    await page.setViewportSize({width,height:850});
    await page.evaluate(async px=>{
      document.documentElement.style.fontSize=px+'px';
      await document.fonts.ready;
    },size);
    const overflow=await root.evaluate(el=>[document.documentElement,el,...el.querySelectorAll('*')]
      .filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+1)
      .map(n=>[n.tagName,n.dataset.testid,n.clientWidth,n.scrollWidth]));
    assert.deepEqual(overflow,[],label+' '+width+' '+size);
    for(const select of await root.locator('select').all()){
      const name=await select.getAttribute('data-testid');
      const full=await select.evaluate(el=>el.selectedOptions[0].textContent);
      const preview=root.getByTestId(name+'-value');
      if(width===320){
        await expect(preview).toBeVisible({timeout:1000});
        await expect(preview).toHaveText(full);
        await expect(preview).toHaveAttribute('aria-hidden','true');
        await expect(select).toHaveAccessibleName(/.+/);
      }
      if(width===1280&&size===16)await expect(preview).toBeHidden();
    }
    if(capture)await root.screenshot({path:capture+'/'+label+'-'+width+'-'+size+'.png'});
  }
}

// Keyboard entry from a named section. Traverse to the actual active control
// inside that section and activate it using the keyboard.
async function tab(page,locator,reverse=false){
  await expect(locator).toBeVisible();
  for(let n=0;n<10;n++){
    if(await locator.evaluate(el=>el===document.activeElement))break;
    await page.keyboard.press(reverse?'Shift+Tab':'Tab');
  }
  await expect(locator).toBeFocused();
  await expect(locator).toBeInViewport();
}

async function consolePage(t,browser,server,db,actor,{dropReceipt=false}={}){
  const role=actor===10?'admin':'school_admin';
  const page=await browser.newPage({viewport:{width:1280,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[],requests=[];
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.origin)return route.continue();
    errors.push('nonlocal request');
    return route.abort();
  });
  const edge=yearEdge(db,actor,{betaMode:'rehearsal-v1',nationalMode:'rehearsal-v1'});
  await page.exposeFunction('postLocal',async body=>{
    const reply=await edge.post(betaRoute,body);
    requests.push({body,status:reply.status});
    if(dropReceipt&&reply.status===200&&body.action==='supportResolve'){
      dropReceipt=false;
      return {status:503,body:{error:'beta_service_unavailable'}};
    }
    return reply;
  });
  await page.addInitScript(({role,actor,school})=>{
    const session={user:{id:actor},access_token:'isolated-only'};
    // Account discovery and unrelated panels use synthetic SDK responses.
    window.__haieduSupabaseClient={
      auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),
        onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
        mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}})}},
      from:()=>({select(){return this},eq(){return this},order:async()=>({data:[school]}),
        maybeSingle:async()=>({data:{role,account_status:'active'}})}),
      functions:{invoke:async(name,{body})=>{
        if(name==='get-school-subject-options')return {data:{subjects:[]}};
        if(name==='manage-staff-invitation')return {data:{invitations:[],betaTools:{actorId:actor,national:true}}};
        if(name==='manage-school-academic-year')return {data:{years:[]}};
        if(name==='get-school-teachers')return {data:{teachers:[]}};
        if(name==='get-school-performance-analytics')return {data:{options:{},analytics:{},scope:body}};
        if(name!=='institutional-beta')throw Error('Unexpected operation');
        const reply=await window.postLocal(body);
        return reply.status===200?{data:reply.body}:
          {data:null,error:{context:new Response(JSON.stringify(reply.body),{status:reply.status})}};
      }},
    };
  },{role,actor:id(actor),school:actor===12?{id:id(2),name:'«Լույս» դպրոց',school_code:'TWO'}:
    {id:id(1),name:'«Արև» դպրոց',school_code:'ONE'}});
  await page.goto(server.origin+'/school-admin');
  if(compiled)await expect(page.locator('meta[name=haiedu-build]')).toHaveAttribute('content',
    JSON.parse(readFileSync('web-build/current.json','utf8')).buildId);
  const b=k=>page.getByTestId('beta-'+k),n=k=>page.getByTestId('national-'+k);
  await expect(b('support')).toBeVisible();
  return {page,b,n,requests};
}

test('a school escalates, reopens and closes the same case after a lost reply and a stale confirmation',async t=>{
  const school=await nationalSchool();
  t.after(()=>school.close());
  const {db,call}=school;
  const {regionA}=await seedDirectory(call);
  for(const [membership,regionId] of [[21,regionA],[22,null]])
    await call(10,{op:'delegate',membershipId:id(membership),regionId,days:30,requestId:randomUUID()});
  const server=await serveWeb(compiled?'dist-web':'web');
  const browser=await chromium.launch();
  t.after(async()=>{await browser.close();await server.close()});
  const open=(actor,options)=>consolePage(t,browser,server,db,actor,options);
  const schoolA=await open(11),platform=await open(10,{dropReceipt:true}),schoolB=await open(12);
  const {b:s,page}=schoolA,{b:p}=platform;
  const press=async locator=>{await expect(locator).toBeEnabled();await locator.press('Enter')};
  const status=(b,key)=>expect(b('ticket')).toContainText(beta['beta.'+key]);
  await press(s('support'));
  await tab(page,s('category'));
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await expect(s('category')).toHaveValue('access');
  await tab(page,s('create'));
  await page.keyboard.press('Enter');
  await status(s,'open');
  await press(s('claim'));
  await status(s,'triaged');
  await fit(page,s('tools'),'triage');
  await press(p('support'));
  await expect(p('tools')).toContainText(beta['beta.empty']);
  await tab(page,s('escalate'));
  await page.keyboard.press('Enter');
  await status(s,'escalated');
  await expect(s('tools').locator('h4:focus')).toBeInViewport();
  await press(schoolB.b('support'));
  await expect(schoolB.b('tools')).toContainText(beta['beta.empty']);
  await press(p('refresh'));
  await expect(p('school')).toHaveCount(1);
  await press(p('school'));
  await status(p,'escalated');
  await press(p('claim'));
  await status(p,'investigating');
  await tab(platform.page,p('solution'));
  await platform.page.keyboard.press('Home');
  await platform.page.keyboard.press('ArrowDown');
  await expect(p('solution')).toHaveValue('guidance');
  await fit(platform.page,p('tools'),'platform');
  await tab(platform.page,p('resolve'));
  await platform.page.keyboard.press('Enter');
  await expect(p('tools')).toContainText(beta['beta.uncertain']);
  await press(p('retry'));
  await status(p,'resolved');
  const writes=platform.requests.filter(r=>r.body.action==='supportResolve');
  assert.equal(writes.length,2);
  assert.deepEqual(writes[0],writes[1]);
  const old=await open(11);
  await press(old.b('support'));
  await status(old.b,'resolved');
  await press(s('refresh'));
  await status(s,'resolved');
  await press(s('reopen'));
  await status(s,'escalated');
  await press(p('refresh'));
  await status(p,'escalated');
  await press(p('claim'));
  await status(p,'investigating');
  await p('solution').selectOption('corrected');
  await press(p('resolve'));
  await status(p,'resolved');
  await press(old.b('close'));
  await expect(old.b('tools')).toContainText(beta['beta.stale']);
  assert.equal(old.requests.at(-1).status,409);
  await press(old.b('refresh'));
  await status(old.b,'resolved');
  await expect(old.b('ticket')).toContainText(beta['beta.corrected']);
  await fit(old.page,old.b('tools'),'confirm');
  await press(old.b('close'));
  await status(old.b,'closed');
  await press(p('schools'));
  await expect(p('tools')).toContainText(beta['beta.empty']);
  const events=await db.query('select case_id, action, revision from private.beta_support_events_19 order by revision');
  assert.equal(new Set(events.rows.map(r=>r.case_id)).size,1);
  assert.deepEqual(events.rows.map(r=>r.action),['supportOpen','supportClaim','supportEscalate','supportClaim',
    'supportResolve','supportReopen','supportClaim','supportResolve','supportClose']);

  // A new urgent case feeds aggregate dashboards but keeps its details local.
  const {n:region}=schoolA,{n:country}=schoolB;
  await press(s('refresh'));
  await status(s,'closed');
  await s('category').selectOption('outage');
  await fit(page,s('tools'),'outage-chosen');
  await press(s('create'));
  await expect(s('ticket').first()).toContainText(beta['beta.urgent']);
  await press(region('open'));
  await expect(region('scope')).toHaveValue(regionA);
  await expect(region('scope').locator('option')).toHaveCount(1);
  await press(region('operations'));
  await press(region('acknowledge'));
  await press(region('confirm'));
  await press(region('escalate'));
  await press(region('confirm'));
  await expect(region('content')).toContainText(national['national.escalated']);
  await fit(page,region('tools'),'regional');
  await press(country('open'));
  await expect(country('scope')).toHaveValue('');
  await press(country('operations'));
  await expect(country('content')).toContainText(national['national.escalated']);
  await expect(country('delegates')).toHaveCount(0);
  await expect(country('drill')).toHaveCount(0);
  await expect(country('content')).not.toContainText(beta['beta.outage']);
  await expect(country('content')).not.toContainText(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}/);
  await fit(schoolB.page,country('tools'),'national');
  await press(schoolB.b('refresh'));
  await expect(schoolB.b('tools')).toContainText(beta['beta.empty']);
  await press(s('back'));
  await expect(s('support')).toBeFocused();
  await expect(s('support')).toBeInViewport();
  await press(country('close'));
  await expect(country('open')).toBeFocused();
  await expect(country('open')).toBeInViewport();
  assert.equal((await db.query("select status from private.beta_support_cases_19 where category='outage'")).rows[0].status,'escalated');
});
