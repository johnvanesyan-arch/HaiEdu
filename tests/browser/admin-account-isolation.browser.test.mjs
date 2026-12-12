import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
const origin='https://admin-account-isolation.test';
const baselinePath=process.env.HAIEDU_MFA_BASELINE_MANIFEST;
const baseline=baselinePath?JSON.parse(await readFile(baselinePath,'utf8')):null;
let browser;const sources={};
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();if(process.env.HAIEDU_ADMIN_ACCOUNT_BINDINGS)await writeFile(process.env.HAIEDU_ADMIN_ACCOUNT_BINDINGS,JSON.stringify({before:!!baseline,sources,scope:'Actual complete admin module, HTML/styles and bundled read-only PostgREST HTTP; controlled Auth/provider, local-origin only'},null,2)+'\n');});
async function fixture(t,{holdInitial=false,holdAal=false}={}){
 const context=await browser.newContext({serviceWorkers:'block'});t.after(()=>context.close());const page=await context.newPage(),errors=[],external=[],profiles=[];page.setDefaultTimeout(4000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({holdInitial,holdAal})=>{
  const listeners=[],token=(id,sid='session-'+id,tag='base',aal='aal2')=>['fixture',btoa(JSON.stringify({sub:id,session_id:sid,tag,aal})).replace(/=/g,''),'fixture'].join('.');
  let current={user:{id:'A'},access_token:token('A')};
  const state=window.__adminAccount={token,calls:[],pendingAal:[],pendingInitial:[],holdAal,viewActors:[]};
  state.change=(id,event='SIGNED_IN',sid='session-'+id,tag='base',aal='aal2')=>{current=id?{user:{id},access_token:token(id,sid,tag,aal)}:null;listeners.forEach(f=>f(event,current));};
  const initial=current;
  window.__haieduSupabaseClient={auth:{getSession:()=>holdInitial?new Promise((resolve,reject)=>state.pendingInitial.push((fail=false)=>fail?reject(new Error('PRIVATE obsolete initial read')):resolve({data:{session:initial}}))):Promise.resolve({data:{session:initial}}),onAuthStateChange:f=>{listeners.push(f);return{data:{subscription:{unsubscribe(){}}}};},mfa:{getAuthenticatorAssuranceLevel:jwt=>{
    state.calls.push({name:'aal',token:jwt??current?.access_token});
    if(state.holdAal)return new Promise(resolve=>state.pendingAal.push((level='aal2')=>resolve({data:{currentLevel:level}})));
    return Promise.resolve({data:{currentLevel:'aal2'}});
   }}},functions:{invoke:async(name,{body})=>{state.calls.push({name,body,actor:current?.user?.id});return{data:{actor:{id:current?.user?.id},summary:{}}};}},
   // Original-source control only: keep the old profile transport actor-bound.
   from(){let id;return{select(){return this;},eq(_k,v){id=v;return this;},maybeSingle:async()=>{state.calls.push({name:'legacy_profile',id,token:current?.access_token});return new Promise(resolve=>{state.legacyProfile??=[];state.legacyProfile.push({id,resolve});});}};}};
 },{holdInitial,holdAal});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin);return route.abort();}
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:`export const SUPABASE_URL=${JSON.stringify(origin+'/backend')},SUPABASE_PUBLISHABLE_KEY="fixture-only";`});
  if(url.pathname==='/backend/rest/v1/profiles'){
   const id=url.searchParams.get('id')?.replace(/^eq\./,'');profiles.push({id,token:route.request().headers().authorization,finish:async role=>route.fulfill({contentType:'application/json',body:JSON.stringify({role,account_status:'active'}),headers:{'content-range':'0-0/1'}})});return;
  }
  if(['/ux.js','/role-layout.js'].includes(url.pathname))return route.fulfill({contentType:'text/javascript',body:'// unchanged shell is outside this fixture'});
  let bytes;try{bytes=baseline&&url.pathname==='/admin.js'?await readFile(new URL('blobs/'+baseline.files['web/admin.js'],new URL('file://'+baselinePath))):await readFile(new URL('../../web'+url.pathname,import.meta.url));}catch{return route.fulfill({status:404,body:''});}
  sources['web'+url.pathname]=createHash('sha256').update(bytes).digest('hex');
  return route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':'text/javascript',body:bytes});
 });
 await page.goto(origin+'/admin.html',{waitUntil:'commit'});await page.waitForFunction(()=>window.__adminAccount&&window.__haieduSupabaseClient);
 async function pending(id,index=0){
  await expect.poll(async()=>profiles.filter(p=>p.id===id).length>index||(await page.evaluate(({id,index})=>(window.__adminAccount.legacyProfile?.filter(p=>p.id===id).length??0)>index,{id,index}))).toBe(true);
  const p=profiles.filter(p=>p.id===id)[index];return{token:p?.token,async resolve(role='admin'){
   if(p)return p.finish(role);
   await page.evaluate(({id,index,role})=>window.__adminAccount.legacyProfile.filter(p=>p.id===id)[index].resolve({data:{role,account_status:'active'}}),{id,index,role});
  }};
 }
 return{page,errors,external,profiles,pending};
}
test('native held profile cannot open the console after switching to a denied account',async t=>{
 const f=await fixture(t),p=f.page;const a=await f.pending('A');await p.evaluate(()=>window.__adminAccount.change('B'));const b=await f.pending('B');await b.resolve('student');await expect(p.locator('#authPanel')).toBeVisible();await a.resolve('admin');
 await p.waitForLoadState('load');await expect(p.locator('#console')).toBeHidden();assert.equal(await p.evaluate(()=>window.__adminAccount.calls.filter(c=>c.name==='aal').length),0);assert.equal(a.token,await p.evaluate(()=>'Bearer '+window.__adminAccount.token('A')));assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});
test('native AAL read stays pinned to A and its late result cannot authorize B',async t=>{
 const f=await fixture(t,{holdAal:true}),p=f.page;await(await f.pending('A')).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===1);
 assert.equal(await p.evaluate(()=>window.__adminAccount.calls.find(c=>c.name==='aal').token),await p.evaluate(()=>window.__adminAccount.token('A')));
 await p.evaluate(()=>window.__adminAccount.change('B'));await(await f.pending('B')).resolve('student');await expect(p.locator('#authPanel')).toBeVisible();await p.evaluate(()=>window.__adminAccount.pendingAal.shift()());
 await p.waitForLoadState('load');await expect(p.locator('#console')).toBeHidden();assert.equal(await p.evaluate(()=>window.__adminAccount.calls.filter(c=>c.name==='get-admin-dashboard').length),0);assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});
test('native pending initial getSession cannot restore an account after signout',async t=>{
 const f=await fixture(t,{holdInitial:true}),p=f.page;await p.waitForFunction(()=>window.__adminAccount.pendingInitial.length===1);await p.evaluate(()=>window.__adminAccount.change(null,'SIGNED_OUT'));await expect(p.locator('#authPanel')).toBeVisible();await p.evaluate(()=>window.__adminAccount.pendingInitial.shift()());await p.waitForLoadState('load');
 await expect(p.locator('#console')).toBeHidden();assert.equal(f.profiles.length,0);assert.equal(await p.evaluate(()=>window.__adminAccount.calls.filter(c=>c.name==='legacy_profile').length),0);assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});
test('native same-user new login invalidates the previous session AAL result',async t=>{
 const f=await fixture(t,{holdAal:true}),p=f.page;await(await f.pending('A')).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===1);
 await p.evaluate(()=>window.__adminAccount.change('A','SIGNED_IN','new-session-A'));await(await f.pending('A',1)).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===2);
 await p.evaluate(()=>window.__adminAccount.pendingAal[1]('aal1'));await expect(p.locator('#mfaPanel')).toBeVisible();await p.evaluate(()=>window.__adminAccount.pendingAal[0]('aal2'));await p.waitForLoadState('load');
 await expect(p.locator('#console')).toBeHidden();await expect(p.locator('#mfaPanel')).toBeVisible();assert.equal(await p.evaluate(()=>window.__adminAccount.calls.filter(c=>c.name==='get-admin-dashboard').length),0);assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});
test('native guarded handoff SIGNED_IN supersedes an older pending AAL1 read',async t=>{
 const f=await fixture(t,{holdAal:true}),p=f.page;await(await f.pending('A')).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===1);
 await p.evaluate(()=>window.__adminAccount.change('A','SIGNED_IN','session-A','adopted-aal2'));await(await f.pending('A',1)).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===2);
 await p.evaluate(()=>window.__adminAccount.pendingAal[1]('aal2'));await expect(p.locator('#console')).toBeVisible();await p.evaluate(()=>window.__adminAccount.pendingAal[0]('aal1'));await p.waitForLoadState('load');
 await expect(p.locator('#console')).toBeVisible();await expect(p.locator('#mfaPanel')).toBeHidden();assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});
test('native guarded handoff SIGNED_IN opens the dashboard from the visible MFA panel',async t=>{
 const f=await fixture(t,{holdAal:true}),p=f.page;await(await f.pending('A')).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===1);await p.evaluate(()=>window.__adminAccount.pendingAal[0]('aal1'));await p.waitForLoadState('load');await expect(p.locator('#mfaPanel')).toBeVisible();
 await p.evaluate(()=>window.__adminAccount.change('A','SIGNED_IN','session-A','adopted-aal2'));await(await f.pending('A',1)).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===2);await p.evaluate(()=>window.__adminAccount.pendingAal[1]('aal2'));
 await expect(p.locator('#console')).toBeVisible();await expect(p.locator('#mfaPanel')).toBeHidden();assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});

test('native rejected initial read after signout settles without a page error',async t=>{
 const f=await fixture(t,{holdInitial:true}),p=f.page;await p.waitForFunction(()=>window.__adminAccount.pendingInitial.length===1);await p.evaluate(()=>window.__adminAccount.change(null,'SIGNED_OUT'));await expect(p.locator('#authPanel')).toBeVisible();await p.evaluate(()=>window.__adminAccount.pendingInitial.shift()(true));await p.waitForLoadState('load');
 await expect(p.locator('#console')).toBeHidden();assert.equal(f.profiles.length,0);assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});

test('native refresh AAL downgrade closes the ready console and rechecks the captured token',async t=>{
 const f=await fixture(t,{holdAal:true}),p=f.page;await(await f.pending('A')).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===1);await p.evaluate(()=>window.__adminAccount.pendingAal[0]('aal2'));await p.waitForLoadState('load');await expect(p.locator('#console')).toBeVisible();
 await p.evaluate(()=>window.__adminAccount.change('A','TOKEN_REFRESHED','session-A','downgrade','aal1'));await expect(p.locator('#console')).toBeHidden();await(await f.pending('A',1)).resolve('admin');await p.waitForFunction(()=>window.__adminAccount.pendingAal.length===2);await p.evaluate(()=>window.__adminAccount.pendingAal[1]('aal1'));
 await expect(p.locator('#mfaPanel')).toBeVisible();await expect(p.locator('#console')).toBeHidden();assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
});
