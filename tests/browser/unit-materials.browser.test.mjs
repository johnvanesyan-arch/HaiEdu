import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture,id} from '../fixtures/unit-materials-api.mjs';
// Actual material UI + in-process PGlite handler/SQL fixture. Auth and the
// scoped MFA facade are controlled browser doubles, not a new provider check.
let browser;before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});after(async()=>browser?.close());
const origin='https://unit-materials.test';
async function pageFixture(t,f,{mobile=false,aal='aal2'}={}){
 const bc=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1365,height:1000}});t.after(()=>bc.close());const page=await bc.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({actor,otherActor,sid,otherSid,aal})=>{
  const listeners=new Set();window.__materialListeners=listeners;window.__materialCalls=[];window.__materialAal=aal;
  const encode=value=>btoa(JSON.stringify(value)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  let serial=0;
  const makeSession=(owner,sessionId,level)=>({user:{id:owner},access_token:encode({alg:'none'})+'.'+encode({sub:owner,session_id:sessionId,aal:level,fixtureSerial:++serial})+'.fictional',refresh_token:'fictional-refresh-'+sessionId});
  const owner=session=>{if(!session)return null;try{const raw=session.access_token.split('.')[1].replaceAll('-','+').replaceAll('_','/'),claims=JSON.parse(atob(raw));return claims.sub===session.user?.id?{actorId:claims.sub,sessionId:claims.session_id,aal:claims.aal}:null;}catch{return null;}};
  const state=window.__materialState={session:makeSession(actor,sid,aal),holdVerify:false,pendingVerify:[],verifyCalls:[],adoptions:[],scopes:[]};
  const emit=(event,session)=>{state.session=session;window.__materialAal=owner(session)?.aal??'aal1';for(const fn of listeners)fn(event,session);};
  state.refresh=()=>{const who=owner(state.session);emit('TOKEN_REFRESHED',makeSession(who.actorId,who.sessionId,who.aal));};
  state.switchAccount=()=>emit('SIGNED_IN',makeSession(otherActor,otherSid,'aal1'));
  state.signOut=()=>emit('SIGNED_OUT',null);
  state.releaseVerify=()=>state.pendingVerify.splice(0).forEach(resolve=>resolve());
  const changed=()=>Object.assign(new Error('account_session_changed'),{code:'account_session_changed'});
  const same=(snapshot)=>{const expected=owner(snapshot),current=owner(state.session);return expected&&current&&expected.actorId===current.actorId&&expected.sessionId===current.sessionId;};
  const factor=who=>({id:who.actorId===actor?'84000000-0000-4000-8000-000000000001':'84000000-0000-4000-8000-000000000002',status:'verified',factor_type:'totp',friendly_name:who.actorId===actor?'Synthetic A factor':'Synthetic B factor'});
  const verifyRequest=async(snapshot,args)=>{const who=owner(snapshot);state.verifyCalls.push({actorId:who.actorId,sessionId:who.sessionId,factorId:args.factorId});if(state.holdVerify)await new Promise(resolve=>state.pendingVerify.push(resolve));if(args.code!=='123456')throw Error('Synthetic incorrect code');};
  const adopt=snapshot=>{const who=owner(snapshot),next=makeSession(who.actorId,who.sessionId,'aal2');state.adoptions.push({actorId:who.actorId,sessionId:who.sessionId});emit('SIGNED_IN',next);return next;};
  window.__materialFacade={accountSessionIdentity:session=>{const who=owner(session);return who?{actorId:who.actorId,sessionId:who.sessionId}:null;},
   async createAccountMfaScope(client,snapshot,{isCurrent}){if(client!==window.__client)throw changed();const captured=structuredClone(snapshot),scope={disposed:false};state.scopes.push(scope);const check=()=>{if(scope.disposed||!isCurrent()||!same(captured))throw changed();};check();return{state:async()=>{check();return{aal:{currentLevel:owner(captured).aal},factors:{totp:[factor(owner(captured))],phone:[]}};},verify:async args=>{check();await verifyRequest(captured,args);check();return adopt(captured);},enroll:async()=>{throw Error('Unexpected enrollment in verified-factor fixture');},cancelEnrollment:async()=>{throw Error('Unexpected cleanup in verified-factor fixture');},remove:async()=>{throw Error('Unexpected backup-factor removal');},dispose(){scope.disposed=true;}};},
  };
  window.__client={auth:{getSession:async()=>({data:{session:structuredClone(state.session)},error:null}),getUser:async()=>({data:{user:state.session?.user??null},error:null}),onAuthStateChange:fn=>{listeners.add(fn);return{data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:window.__materialAal}}),listFactors:async()=>({data:{totp:[factor(owner(state.session))]}}),challengeAndVerify:async args=>{const captured=structuredClone(state.session);try{await verifyRequest(captured,args);return{data:adopt(captured),error:null};}catch(error){return{data:null,error};}}},signOut:async()=>{state.signOut();return{error:null};}},functions:{invoke:async(name,{body})=>{const current=owner(state.session);window.__materialCalls.push({name,body});const response=await fetch('/fixture-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,body,aal:current?.aal??'aal1',actor:current?.actorId===actor?30:20})});const data=await response.json();return response.ok?{data}:{data,error:{message:data.error,context:response}};}}};
 },{actor:id(30),otherActor:id(20),sid:id(430),otherSid:id(420),aal});
 let hold=null;
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;export const accountSessionIdentity=(session)=>window.__materialFacade.accountSessionIdentity(session);export const createAccountMfaScope=(...args)=>window.__materialFacade.createAccountMfaScope(...args);'});
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="public";'});
  if(url.pathname==='/fixture-api'){
   const {name,body,aal,actor}=route.request().postDataJSON();assert.equal(name,'manage-unit-materials');const response=await f.request(body.action,body.payload,{aal,actor});const result=await response.text();
   if(hold&&body.action===hold.action){const slot=hold;hold=null;await new Promise(resolve=>{slot.resolve=resolve;});}
   return route.fulfill({status:response.status,contentType:'application/json',body:result});
  }
  if(url.origin===origin&&/\.(html|css|js|mjs|svg)$/.test(url.pathname)){
   const source=await readFile(new URL('../../web'+url.pathname,import.meta.url),'utf8');return route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.svg')?'image/svg+xml':'text/javascript',body:source});
  }
  return route.abort();
 });
 await page.goto(origin+'/content-materials.html');await expect(page.locator('#console')).toBeVisible();await expect(page.locator('.material-entry')).toHaveCount(6);
 return{page,errors,holdNext(action){const slot={action,resolve:null};hold=slot;return slot;}};
}
test('native reviewer page preserves dirty edits on auth refresh, creates a revision and verifies MFA before approval',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const {page,errors}=await pageFixture(t,f,{aal:'aal1'});await page.locator(`#materialList [data-open="${id(2000)}"]`).click();await expect(page.locator('[data-field=text]')).toHaveValue('A teaching explanation.');
 await page.locator('#materialEdit > summary').click();await page.locator('[data-field=text]').fill('Revised from the native browser.');
 await page.evaluate(()=>window.__materialState.refresh());assert.equal(await page.locator('[data-field=text]').inputValue(),'Revised from the native browser.');
 page.once('dialog',d=>d.dismiss());await page.locator('#refreshMaterials').click();assert.equal(await page.locator('[data-field=text]').inputValue(),'Revised from the native browser.');
 await expect(page.locator('[data-action=approve]')).toBeDisabled();await page.locator('#materialReason').fill('Clarify teaching explanation');await page.locator('[data-action=revise]').click();await expect(page.locator('#materialMessage')).toContainText('Նոր տարբերակը պահպանված');
 await page.locator('[data-action=qa]').click();await expect(page.locator('[data-action=approve]')).toBeEnabled();page.once('dialog',d=>d.accept());await page.locator('[data-action=approve]').click();await expect(page.locator('.material-mfa')).toBeVisible();
 assert.equal((await f.db.query("select count(*)::int n from unit_material_versions where status='approved'")).rows[0].n,0);
 await page.evaluate(()=>{window.__materialState.holdVerify=true;});await page.locator('.material-mfa input').fill('123456');
 await page.locator('[data-verify]').evaluate(button=>{button.click();button.click();});await page.waitForFunction(()=>window.__materialState.pendingVerify.length===1);
 assert.equal(await page.evaluate(()=>window.__materialState.verifyCalls.length),1);
 await page.evaluate(()=>window.__materialState.refresh());await expect(page.locator('.material-mfa')).toBeVisible();await expect(page.locator('.material-mfa input')).toHaveValue('123456');
 await page.evaluate(()=>window.__materialState.releaseVerify());await expect(page.locator('#materialMessage')).toContainText('Նյութը հաստատված');
 assert.deepEqual(await page.evaluate(()=>window.__materialState.adoptions),[{actorId:id(30),sessionId:id(430)}]);
 assert.equal(await page.evaluate(()=>window.__materialCalls.filter(call=>call.body.action==='approve').length),1);
 const approved=(await f.db.query("select * from unit_material_versions where status='approved'")).rows[0];assert.equal(approved.version_no,2);assert.equal(approved.reviewed_by,id(30));assert.equal(approved.definition.text,'Revised from the native browser.');assert.deepEqual(errors,[]);
});
test('late selection and signout responses cannot restore old material; repeated clicks submit only once',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const ui=await pageFixture(t,f),p=ui.page;const held=ui.holdNext('get');await p.locator(`#materialList [data-open="${id(2000)}"]`).click();await expect.poll(()=>typeof held.resolve).toBe('function');await p.locator(`#materialList [data-open="${id(2001)}"]`).click();await expect(p.locator('.material-reading')).toContainText('Write');held.resolve();await expect(p.locator('.material-reading')).toContainText('Write');
 const qa=ui.holdNext('qa');await p.locator('[data-action=qa]').evaluate(b=>{b.click();b.click();});await expect.poll(()=>typeof qa.resolve).toBe('function');assert.equal(await p.evaluate(()=>window.__materialCalls.filter(x=>x.body.action==='qa').length),1);
 await p.evaluate(()=>window.__materialState.signOut());qa.resolve();await expect(p.locator('#console')).toBeHidden();await expect(p.locator('#materialEditor')).toBeEmpty();await expect(p.locator('#authPanel')).toBeVisible();assert.deepEqual(ui.errors,[]);
});
test('mobile reviewer exposes teaching order, rubric and private practice package with no horizontal overflow',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const {page,errors}=await pageFixture(t,f,{mobile:true});await page.locator(`#materialList [data-open="${id(2001)}"]`).click();await expect(page.locator('.material-rubric fieldset')).toHaveCount(4);await expect(page.locator('#materialEditor')).toContainText('PRIVATE PRACTICE MODEL');await expect(page.locator('#materialEditor')).toContainText('Before a fixture activity');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));assert.equal(await page.locator('.hm-role-nav a[href="./content-materials.html"]').count(),1);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/unit-materials-mobile.png',fullPage:true});}assert.deepEqual(errors,[]);
});
test('filters separate curriculum scopes, clear together, and refresh preserves the selected material',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const {page,errors}=await pageFixture(t,f);
 const options=await page.locator('#unitFilter option').allTextContents();assert.equal(options.length,4);
 await page.locator('#unitFilter').selectOption({index:1});await expect(page.locator('.material-entry')).toHaveCount(2);
 await page.locator('#kindFilter').selectOption('writing');await expect(page.locator('.material-entry')).toHaveCount(1);
 await page.locator('#materialSearch').fill('no matching material');await expect(page.locator('.material-entry')).toHaveCount(0);
 await page.locator('#clearMaterialFilters').click();await expect(page.locator('.material-entry')).toHaveCount(6);await expect(page.locator('#materialSearch')).toBeFocused();
 await page.locator(`#materialList [data-open="${id(2000)}"]`).click();await expect(page.locator('.material-reading')).toContainText('A teaching explanation.');await expect(page.locator('[data-field=text]')).toBeHidden();
 await page.locator('#refreshMaterials').click();await expect(page.locator('#materialMessage')).toHaveText('Ցանկը թարմացված է։');await expect(page.locator(`#materialList [data-open="${id(2000)}"]`)).toHaveAttribute('aria-current','true');await expect(page.locator('.material-reading')).toContainText('A teaching explanation.');
 await page.locator('[data-action=qa]').click();await expect(page.locator('[data-action=approve]')).toBeEnabled();await expect(page.locator('#refreshMaterials')).toBeEnabled();await page.locator('#statusFilter').selectOption('ready');await expect(page.locator('.material-entry')).toHaveCount(1);
 for(const width of [360,768,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`no horizontal overflow at ${width}`);}
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/unit-materials-desktop.png',fullPage:true});}assert.deepEqual(errors,[]);
});
test('a failed material request offers retry and a failed refresh retains unsaved edits',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const {page,errors}=await pageFixture(t,f);
 await page.route('**/fixture-api',async route=>{if(route.request().postDataJSON().body.action==='get')return route.fulfill({status:500,contentType:'application/json',body:'{"error":"unavailable"}'});return route.fallback();});
 await page.locator(`#materialList [data-open="${id(2000)}"]`).click();await expect(page.locator('#materialEditor')).toContainText('Նյութը չբեռնվեց');await page.unroute('**/fixture-api');await page.locator('#materialEditor [data-open]').click();await expect(page.locator('.material-reading')).toContainText('A teaching explanation.');
 await page.locator('#materialEdit > summary').click();await page.locator('[data-field=text]').fill('Unsaved text');
 await page.route('**/fixture-api',async route=>{if(route.request().postDataJSON().body.action==='list')return route.fulfill({status:500,contentType:'application/json',body:'{"error":"unavailable"}'});return route.fallback();});
 page.once('dialog',d=>d.accept());await page.locator('#refreshMaterials').click();await expect(page.locator('#materialMessage')).toHaveClass('bad');await expect(page.locator('[data-field=text]')).toHaveValue('Unsaved text');await expect(page.locator('[data-field=text]')).toBeEnabled();await expect(page.locator('[data-action=revise]')).toBeEnabled();assert.deepEqual(errors,[]);
});

test('refresh cancels pending selection, suppresses duplicate loads and cannot restore a signed-out workspace',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const ui=await pageFixture(t,f),p=ui.page;const get=ui.holdNext('get');await p.locator(`#materialList [data-open="${id(2000)}"]`).click();await expect.poll(()=>typeof get.resolve).toBe('function');
 await p.locator('#refreshMaterials').click();await expect(p.locator('#materialEditor')).toContainText('Ընտրեք նյութ');get.resolve();await expect(p.locator('.material-reading')).toHaveCount(0);
 const list=ui.holdNext('list');await p.locator('#refreshMaterials').evaluate(b=>{b.click();b.click();});await expect.poll(()=>typeof list.resolve).toBe('function');assert.equal(await p.evaluate(()=>window.__materialCalls.filter(x=>x.body.action==='list').length),3);
 await p.evaluate(()=>window.__materialState.signOut());list.resolve();await expect(p.locator('#console')).toBeHidden();await expect(p.locator('#materialEditor')).toBeEmpty();await expect(p.locator('#materialMessage')).toBeEmpty();assert.deepEqual(ui.errors,[]);
});

test('an old refresh response cannot unlock a pending action on a newly selected material',async t=>{
 const f=await fixture();t.after(()=>f.db.close());const ui=await pageFixture(t,f),p=ui.page;
 await p.locator(`#materialList [data-open="${id(2000)}"]`).click();await expect(p.locator('.material-reading')).toBeVisible();
 const get=ui.holdNext('get');await p.locator('#refreshMaterials').click();await expect.poll(()=>typeof get.resolve).toBe('function');
 await p.locator(`#materialList [data-open="${id(2001)}"]`).click();await expect(p.locator('.material-reading')).toContainText('Write');const qa=ui.holdNext('qa');await p.locator('[data-action=qa]').click();await expect.poll(()=>typeof qa.resolve).toBe('function');
 const response=p.waitForResponse(r=>r.url().endsWith('/fixture-api')&&r.request().postDataJSON().body.action==='get');get.resolve();await response;await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await expect(p.locator('[data-action=qa]')).toBeDisabled();await expect(p.locator('#refreshMaterials')).toBeDisabled();qa.resolve();await expect(p.locator('[data-action=approve]')).toBeEnabled();assert.deepEqual(ui.errors,[]);
});

for(const replacement of ['account','signout'])test(`held material verification cannot approve or restore the old dialog after ${replacement}`,async t=>{
 const f=await fixture();t.after(()=>f.db.close());const {page,errors}=await pageFixture(t,f,{aal:'aal1'});
 await page.locator(`#materialList [data-open="${id(2000)}"]`).click();await page.locator('[data-action=qa]').click();await expect(page.locator('[data-action=approve]')).toBeEnabled();
 page.once('dialog',dialog=>dialog.accept());await page.locator('[data-action=approve]').click();await expect(page.locator('.material-mfa')).toBeVisible();
 await page.evaluate(()=>{window.__materialState.holdVerify=true;const dialog=document.querySelector('.material-mfa');window.__oldMaterialMfa={dialog,input:dialog.querySelector('input'),select:dialog.querySelector('select'),status:dialog.querySelector('[role=status]')};});
 await page.locator('.material-mfa input').fill('123456');await page.locator('[data-verify]').click();await page.waitForFunction(()=>window.__materialState.pendingVerify.length===1);
 const beforeVersions=(await f.db.query('select to_jsonb(v) row from unit_material_versions v order by id')).rows;
 const beforeEvents=(await f.db.query('select to_jsonb(e) row from unit_material_events e order by id')).rows;
 const mutationCount=await page.evaluate(()=>window.__materialCalls.filter(call=>['revise','qa','approve','retire'].includes(call.body.action)).length);
 await page.evaluate(kind=>{if(kind==='account')window.__materialState.switchAccount();else window.__materialState.signOut();},replacement);
 await expect(page.locator('.material-mfa')).toHaveCount(0);await expect(page.locator('#materialEditor')).toBeEmpty();await expect(page.locator('#authPanel')).toBeVisible();
 assert.deepEqual(await page.evaluate(()=>({open:window.__oldMaterialMfa.dialog.open,connected:window.__oldMaterialMfa.dialog.isConnected,input:window.__oldMaterialMfa.input.value,factor:window.__oldMaterialMfa.select.value,status:window.__oldMaterialMfa.status.textContent})),{open:false,connected:false,input:'',factor:'',status:''});
 await page.evaluate(()=>window.__materialState.releaseVerify());await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.deepEqual(await page.evaluate(()=>window.__materialState.adoptions),[]);
 assert.equal(await page.evaluate(()=>window.__materialCalls.filter(call=>call.body.action==='approve').length),0);
 assert.equal(await page.evaluate(()=>window.__materialCalls.filter(call=>['revise','qa','approve','retire'].includes(call.body.action)).length),mutationCount);
 assert.deepEqual((await f.db.query('select to_jsonb(v) row from unit_material_versions v order by id')).rows,beforeVersions);
 assert.deepEqual((await f.db.query('select to_jsonb(e) row from unit_material_events e order by id')).rows,beforeEvents);
 await expect(page.locator('.material-mfa')).toHaveCount(0);await expect(page.locator('#materialMessage')).toBeEmpty();assert.deepEqual(errors,[]);
});
