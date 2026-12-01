import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';

// Actual router module and native capture/bubble events. Only the Auth/dashboard
// replies and destination documents are synthetic; no learning session is started.
const origin='https://practice-intent.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});

async function fixture(t,{diagnostic=true,active=null}={}){
  const context=await browser.newContext();t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(({diagnostic,active})=>{
    window.__HAIEDU_DASHBOARD__={latestDiagnostic:diagnostic?{id:'baseline'}:null,activeSession:active,
      recommendation:{action:'practice_skill',skill:{id:'named-skill'},instanceId:'named-recommendation'}};
    window.__client={auth:{getSession:async()=>({data:{session:{user:{id:'fictional-user'}}}}),onAuthStateChange:()=>{window.__routerReady=true;}},
      functions:{invoke:async()=>({data:window.__HAIEDU_DASHBOARD__})}};
    document.addEventListener('click',()=>sessionStorage.setItem('oldClickCount',String(Number(sessionStorage.getItem('oldClickCount')||0)+1)));
  },{diagnostic,active});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/intent.html')return route.fulfill({contentType:'text/html',body:'<button id="startPracticeBtn">Generic Practice</button><button id="resumeLearningBtn">Named next step</button><script type="module" src="/home-practice-router.js"></script>'});
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="fixture-only";'});
    if(url.pathname.endsWith('.html'))return route.fulfill({contentType:'text/html',body:'<h1>Destination</h1>'});
    try{
      const source=url.pathname==='/home-practice-router.js'&&process.env.HOME_PRACTICE_ROUTER_SOURCE_OVERRIDE;
      return route.fulfill({contentType:'text/javascript',body:await readFile(source||new URL('../../web'+url.pathname,import.meta.url))});
    }catch{return route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+'/intent.html');await page.waitForFunction(()=>window.__routerReady);
  return {page,errors};
}

test('generic Home Practice does not silently become the cached named recommendation',async t=>{
  const {page,errors}=await fixture(t);
  await page.getByRole('button',{name:'Generic Practice',exact:true}).click();
  await page.waitForURL(url=>url.pathname==='/practice.html');
  assert.equal(new URL(page.url()).search,'');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('oldClickCount')),null,'Captured navigation prevents the old bubbling start handler');
  assert.deepEqual(errors,[]);
});

test('named Home next-step recommendation retains its explicit skill route',async t=>{
  const {page,errors}=await fixture(t);
  await page.getByRole('button',{name:'Named next step',exact:true}).click();
  await page.waitForURL('**/practice.html?skill=named-skill');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('oldClickCount')),null);
  assert.deepEqual(errors,[]);
});

test('generic Home Practice retains the diagnostic prerequisite',async t=>{
  const {page,errors}=await fixture(t,{diagnostic:false});
  await page.getByRole('button',{name:'Generic Practice',exact:true}).click();
  await page.waitForURL('**/diagnostic.html');
  assert.deepEqual(errors,[]);
});
