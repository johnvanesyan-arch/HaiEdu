// Actual dashboard modules/HTML plus shared UX, with controlled Auth/Edge replies.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';
const origin='https://interface-dashboard-feedback.test';
const privateDetail='PRIVATE_DASHBOARD_CANARY internal relation';
const authored='mastery Chapter I — Failed to fetch <b>name</b>';
const pages=[{name:'progress',error:'#progressError',fallback:'Չհաջողվեց բեռնել առաջընթացը։',data:'#masterySummaryMeta',skill:'#progressSkillList h3'},
  {name:'assessment',error:'#assessmentMessage',fallback:'Չհաջողվեց բեռնել գնահատման տվյալները։',data:'#masterySummary'},
  {name:'physics-7',error:'#subjectMessage',fallback:'Չհաջողվեց բեռնել ֆիզիկայի հմտությունները։',data:'#subjectAssessmentMeta',skill:'#topicList h4'}];
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
async function fixture(t,pageInfo,scenario){
  const context=await browser.newContext({serviceWorkers:'block'});t.after(()=>context.close());
  await context.addInitScript(({scenario,privateDetail,authored})=>{
    const user={id:'79000000-0000-4000-8000-000000000001'},session={user,access_token:'fixture-token'};
    const state=window.__dashboardFeedback={calls:[]};
    window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session},error:null}),getUser:async()=>({data:{user},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},functions:{invoke:async(name,{body})=>{
      state.calls.push({name,body});
      if(name==='get-student-dashboard'){
        if(scenario==='success')return{data:{skills:[{id:'skill-A',code:'PHY7-U01-S01',nameHy:authored,layer:'knowledge'}],progress:{completedSkills:0,totalSkills:1,percent:0}}};
        const status=scenario==='rate'?429:scenario==='known'?401:500,code=scenario==='rate'?'rate_limit_exceeded':scenario==='known'?'permission_denied':'unknown_provider_failure';
        return{data:null,error:{code,status,message:(scenario==='network'?'Failed to fetch. ':'Edge Function returned a non-2xx status code. ')+privateDetail,context:new Response(JSON.stringify({error:code,detail:privateDetail,retryAfterSeconds:5}),{status,headers:{'content-type':'application/json'}})}};
      }
      return{data:name==='get-mastery-check-status'?{messageHy:authored,retryBlocked:true,requiredSkills:[]}:{},error:null};
    }}};
  },{scenario,privateDetail,authored});
  const page=await context.newPage(),errors=[],external=[];page.setDefaultTimeout(5000);page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="fixture";'});
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__haieduSupabaseClient;'});
    try{
      const selected=['progress.js','assessment.js','physics-7.js'].includes(url.pathname.slice(1));
      const file=selected&&process.env.INTERFACE_DASHBOARD_SOURCE_ROOT?path.join(process.env.INTERFACE_DASHBOARD_SOURCE_ROOT,url.pathname.slice(1)):path.resolve('web','.'+url.pathname);
      let body=await readFile(file);
      if(url.pathname.endsWith('.html'))body=Buffer.from(body.toString().replace(/<script\b[^>]*src="([^"]+)"[^>]*>[\s\S]*?<\/script>/g,(tag,src)=>[pageInfo.name+'.js','ux.js'].includes(src.replace(/^\.\//,''))?tag:''));
      return route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':'image/svg+xml',body});
    }catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+'/'+pageInfo.name+'.html');return{page,errors,external};
}
async function clean(f,pageInfo){assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);assert.equal(await f.page.evaluate(()=>window.__dashboardFeedback.calls.filter(call=>call.name==='get-student-dashboard').length),1);}
for(const info of pages)test('dashboard fallback '+info.name+' hides known and unknown provider diagnostics',async t=>{
  for(const scenario of ['unknown','known','network']){
    const f=await fixture(t,info,scenario);await expect(f.page.locator(info.error)).toHaveText(info.fallback);assert.doesNotMatch(await f.page.locator('body').innerText(),/PRIVATE_DASHBOARD_CANARY|internal relation|Edge Function returned|permission_denied/);await clean(f,info);
  }
});
test('dashboard rate refusals retain the established Armenian wait without automatic retry',async t=>{
  for(const info of pages){const f=await fixture(t,info,'rate');await expect(f.page.locator(info.error)).toHaveText('Խնդրում ենք սպասել 5 վայրկյան և կրկին փորձել։');assert.doesNotMatch(await f.page.locator('body').innerText(),/PRIVATE_DASHBOARD_CANARY/);await clean(f,info);}
});
test('dashboard authored status text and skill names remain exact data rather than interface translation',async t=>{
  for(const info of pages){const f=await fixture(t,info,'success');await expect(f.page.locator(info.data)).toHaveText(authored);if(info.skill)await expect(f.page.locator(info.skill)).toHaveText(authored);assert.equal(await f.page.locator(info.data+' b').count(),0);await clean(f,info);}
});
