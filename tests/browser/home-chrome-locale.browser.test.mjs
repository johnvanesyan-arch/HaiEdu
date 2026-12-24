import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
const origin='https://home-chrome-locale.test';
const baselinePath=process.env.LOCALE_BASELINE_MANIFEST;
const baseline=baselinePath?JSON.parse(await readFile(baselinePath,'utf8')):null;
const captures=process.env.LOCALE_CHROME_CAPTURE_DIR;
const hash=value=>createHash('sha256').update(value).digest('hex');
const sources={current:{},baseline:{}};
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const scenarios=[{name:'selected',selected:true},{name:'choose'},{name:'empty',empty:true},{name:'failed',error:true},{name:'work',view:'work',combinedWork:true,workItems:true},{name:'feedback',selected:true,combinedWork:true,workItems:true}];
async function surface(browser,revision,scenario,width){
 const context=await browser.newContext({viewport:{width,height:960},serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage(),errors=[],external=[];page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})(${JSON.stringify(scenario)});`);
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin);return route.abort();}
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="synthetic";'});
  const name=url.pathname.slice(1);if(name.includes('..'))return route.abort();
  let bytes;try{bytes=revision==='baseline'&&name==='multi-subject-home.js'?await readFile(path.join(path.dirname(baselinePath),'blobs',baseline.files['web/'+name])):await readFile(path.resolve('web',name));}catch{return route.fulfill({status:404,body:''});}
  sources[revision][name]=hash(bytes);
  return route.fulfill({body:bytes,contentType:name.endsWith('.html')?'text/html':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.woff2')?'font/woff2':name.endsWith('.ttf')?'font/ttf':'image/svg+xml'});
 });
 const params=new URLSearchParams(scenario.view?{view:scenario.view}:{});if(scenario.selected)for(const[k,v]of Object.entries({enrollment:id(6),release:id(7),unit:id(8)}))params.set(k,v);
 await page.goto(origin+'/index.html?'+params);
 if(scenario.error)await page.locator('[data-retry-access]').waitFor();
 else if(scenario.empty)await expect(page.locator('#multiSubjectHome')).toContainText('Հասանելի դասընթացներ դեռ չկան');
 else if(scenario.selected)await page.locator('.student-continue').waitFor();
 else await page.locator('.amp-subject-card').first().waitFor({state:scenario.view==='work'?'attached':'visible'});
 if(scenario.name==='feedback')await page.locator('.student-feedback-card').waitFor();
 await page.evaluate(async width=>{if(width===390)document.documentElement.style.fontSize='200%';await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},width);
 const snapshot=await page.evaluate(()=>{
  const selectors=['.student-state','.student-selection','.amp-subjects-heading','.amp-subject-card','.student-join-hint','.student-next-section h2','.student-next','.student-path','.student-feedback-card'];
  return {regions:Object.fromEntries(selectors.map(selector=>[selector,[...document.querySelectorAll(selector)].map(e=>({text:e.textContent,aria:e.getAttribute('aria-label'),links:[...e.querySelectorAll('a')].map(a=>({text:a.textContent,href:a.getAttribute('href')}))}))])),
   selections:[...document.querySelectorAll('.student-selection select')].map(e=>({id:e.id,value:e.value,disabled:e.disabled,options:[...e.options].map(o=>({value:o.value,text:o.textContent}))})),
   overflow:document.documentElement.scrollWidth>innerWidth+1,
   writes:window.__homeFixture.calls.filter(c=>c.name==='start-learning-session'||['submit','assign','save','commit'].includes(c.body?.action)).length};
 });
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(snapshot.writes,0);
 return{context,page,snapshot};
}
test('current Home chrome preserves rendered baseline copy, authored data and routes in six states at desktop and phone200', {timeout:120_000},async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});const results=[];
 const widths=process.env.LOCALE_CHROME_CAPTURE_ONLY?[390]:[1280,390];
 const selectedScenarios=process.env.LOCALE_CHROME_CAPTURE_ONLY?scenarios.filter(s=>s.name==='selected'):scenarios;
 try{for(const width of widths)for(const scenario of selectedScenarios){
  const current=await surface(browser,'current',scenario,width);
  try{
   if(baseline){const before=await surface(browser,'baseline',scenario,width);try{assert.deepEqual(current.snapshot,before.snapshot,scenario.name+'/'+width);if(captures&&process.env.LOCALE_CHROME_CAPTURE_ONLY){await mkdir(captures,{recursive:true});await before.page.screenshot({path:path.join(captures,`home-before-${scenario.name}-${width}-200.png`),fullPage:true});}}finally{await before.context.close();}}
   if(captures&&['selected','empty','failed'].includes(scenario.name)){await mkdir(captures,{recursive:true});await current.page.screenshot({path:path.join(captures,`home-${scenario.name}-${width}${width===390?'-200':''}.png`),fullPage:true});}
   results.push({scenario:scenario.name,width,baselineCompared:Boolean(baseline),overflow:current.snapshot.overflow});
  }finally{await current.context.close();}
 }}finally{await browser.close();if(captures)await writeFile(path.join(captures,'home-rendered-parity.json'),JSON.stringify({results,sources,scope:'Actual currentHome module/HTML/styles; only multi-subject-home.js replaced by its exact original source for before comparison; controlled Auth/read replies, no learning writes/provider'},null,2)+'\n');}
});
