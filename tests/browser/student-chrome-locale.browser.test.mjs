// Actual three student chrome modules and styles. Access snapshots/read facade
// are controlled; no Auth, learning API, provider or learner write is exercised.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {chromium} from '@playwright/test';

const origin='https://student-chrome-locale.test';
const owned=new Set(['student-shell.js','student-courses.js','home-class.js']);
const baselineFile=process.env.LOCALE_BASELINE_MANIFEST;
const baseline=baselineFile?JSON.parse(await readFile(baselineFile,'utf8')):null;
const assets=new Map(),served={current:{},baseline:{}};
const hash=value=>createHash('sha256').update(value).digest('hex');
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
const id=n=>`78000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const contexts=[1,2].map(n=>({enrollmentId:id(1),curriculumReleaseId:id(2),unitId:id(10+n),subjectProgramId:id(3),
 subjectNameHy:'Առարկա & <b>A</b>',gradeNumber:7,gradeLabelHy:'7-րդ դասարան',schoolName:'Դպրոց',
 unitTitleHy:`Lesson & <b>${n}</b>`,unitSequence:n,extensionKey:'fictional-extension'}));
const cases=[
 {name:'public',page:'home',signedOut:true},
 {name:'home-empty',page:'home',classes:[]},
 {name:'home-one',page:'home',classes:[{name:'Դասարան & <b>A</b>',academicYear:'2026–2027'}]},
 {name:'home-many',page:'home',classes:[{name:'Դասարան Ա',academicYear:'2026–2027'},{name:'Դասարան Բ'}]},
 {name:'home-error',page:'home',error:{message:'unknown_provider_failure'}},
 {name:'home-rate',page:'home',error:{code:'rate_limit_exceeded',rateFeedback:true,retryAfterSeconds:5}},
 {name:'courses',page:'home',view:'courses',classes:[]},
 {name:'work',page:'home',view:'work',classes:[]},
 {name:'selected-chapters',page:'course',selected:true},
 {name:'chapter-unavailable',page:'course',accessStatus:'unavailable'},
 {name:'chapter-signed-out',page:'course',accessStatus:'signed_out'},
 {name:'chapter-checking',page:'course',accessStatus:'checking'},
];

async function asset(name,revision){
 const key=revision+':'+name;if(assets.has(key))return assets.get(key);
 let bytes;
 if(revision==='baseline'&&owned.has(name)){
  const sha=baseline.files['web/'+name];bytes=await readFile(path.join(path.dirname(baselineFile),'blobs',sha));
  assert.equal(hash(bytes),sha);
 }else bytes=await readFile(path.resolve('web',name));
 assets.set(key,bytes);served[revision][name]=hash(bytes);return bytes;
}

async function surface(t,scenario,width,revision){
 const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce'});t.after(()=>context.close());
 const page=await context.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
 await page.addInitScript(({scenario,contexts})=>{
  window.__chromeReads=0;window.__signouts=0;window.__haieduSupabaseClient={};
  window.HaiEduStudentProfile={displayName:'Անի & <b>x</b>'};
  window.HaiEduCourseAccess={accessStatus:scenario.accessStatus??'available',contexts:scenario.selected?contexts:[]};
  window.__classResult={data:{classes:scenario.classes??[]},error:scenario.error??null,stale:false};
 },{scenario,contexts});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin);return route.abort();}
  const name=url.pathname.slice(1);
  if(name==='index.html'){
   const styles=['tokens.css','base.css','styles.css','ux.css','components.css','student-shell.css','home.css'].map(f=>`<link rel="stylesheet" href="/${f}">`).join('');
   const home=scenario.page==='home';
   const html=`<!doctype html><html lang="hy"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles}</head>
    <body data-student-page="${scenario.page}" ${home?'':'data-learning-extension="fictional-extension"'}><a class="skip-link" href="#mainContent">Անցնել բովանդակությանը</a>
    <main class="shell"><header class="topbar"><div><h1></h1><p class="subtle"></p></div><div class="row"><button id="signOutBtn">Դուրս գալ</button></div></header>
    <section id="authPanel" class="${scenario.signedOut?'':'hidden'}"></section><section id="publicEntry"></section>
    <section id="dashboardContent" class="${scenario.signedOut?'hidden':''}"><section id="mainContent"></section></section></main>
    <script>document.getElementById('signOutBtn').onclick=()=>window.__signouts++;</script>
    <script type="module" src="/student-shell.js"></script>${home?'<script type="module" src="/home-class.js"></script>':''}</body></html>`;
   return route.fulfill({contentType:'text/html',body:html});
  }
  if(['course-gate.js','multi-subject-home.js'].includes(name))return route.fulfill({contentType:'text/javascript',body:'// Unrelated access/business controller fixed by this chrome-only fixture.'});
  if(name==='supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__haieduSupabaseClient;'});
  if(name==='config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="synthetic";'});
  if(name==='learner-access.mjs')return route.fulfill({contentType:'text/javascript',body:'export const learnerAccess=()=>({read:async()=>{window.__chromeReads++;return window.__classResult;},subscribe:fn=>{window.__accessSubscriber=fn;return()=>{};}});'});
  try{return route.fulfill({body:await asset(name,revision),contentType:/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.woff2')?'font/woff2':name.endsWith('.ttf')?'font/ttf':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 const params=new URLSearchParams(scenario.view?{view:scenario.view}:{});
 if(scenario.selected)for(const[key,value]of Object.entries({enrollment:id(1),release:id(2),unit:id(11)}))params.set(key,value);
 await page.goto(origin+'/index.html?'+params);
 await page.waitForFunction(()=>window.HaiEduCourses&&document.querySelector('.amp-nav-list a'));
 if(scenario.page==='home'&&!scenario.signedOut)await page.waitForFunction(()=>window.__chromeReads===1&&document.getElementById('homeClassText').textContent!=='Դասարանի կարգավիճակը բեռնվում է…');
 await page.evaluate(async width=>{if(width===390)document.documentElement.style.fontSize='200%';await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},width);
 const snapshot=await page.evaluate(()=>{
  const links=selector=>[...document.querySelectorAll(selector)].map(e=>({text:e.textContent,aria:e.getAttribute('aria-label'),current:e.getAttribute('aria-current'),href:e.getAttribute('href')}));
  return{heading:document.querySelector('.topbar h1').textContent,subtitle:document.querySelector('.topbar p').textContent,subtitleHidden:document.querySelector('.topbar p').hidden,
   side:document.querySelector('.amp-side-nav').textContent,sideAria:document.querySelector('.amp-side-nav').getAttribute('aria-label'),nav:links('.amp-nav-list a'),mobile:links('.amp-mobile-nav a'),mobileAria:document.querySelector('.amp-mobile-nav').getAttribute('aria-label'),
   chapter:document.querySelector('[data-student-chapter-navigation]')?.innerHTML??null,
   classCard:document.getElementById('homeClassCard')?.innerHTML??null,accountAria:document.querySelector('.student-account-link').getAttribute('aria-label'),
   studentActive:document.body.classList.contains('amp-student-shell-active'),reads:window.__chromeReads,insertedAuthorMarkup:document.querySelectorAll('.topbar h1 b,[data-student-chapter-navigation] b,.home-class-item b').length,
   overflow:document.documentElement.scrollWidth>innerWidth+1};
 });
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(snapshot.insertedAuthorMarkup,0);
 return{page,snapshot};
}

for(const width of [1280,390])for(const scenario of cases)test(`student chrome ${scenario.name} ${width}${width===390?' at200percent':''}`,async t=>{
 const current=await surface(t,scenario,width,'current');
 if(baseline){const old=await surface(t,scenario,width,'baseline');assert.deepEqual(current.snapshot,old.snapshot,'complete rendered chrome remains exact');}
 assert.deepEqual(current.snapshot.mobile.map(x=>x.text),['Գլխավոր','Դասընթացներ','Իմ աշխատանքները','Գրադարան']);
 assert.equal(current.snapshot.mobile.at(-1).aria,'Նյութերի գրադարան');
 assert.equal(current.snapshot.accountAria,'Իմ հաշիվը');
 if(process.env.LOCALE_CHROME_CAPTURE_DIR&&['home-many','selected-chapters'].includes(scenario.name)){
  await mkdir(process.env.LOCALE_CHROME_CAPTURE_DIR,{recursive:true});
  await current.page.screenshot({path:path.join(process.env.LOCALE_CHROME_CAPTURE_DIR,`student-${scenario.name}-${width}${width===390?'-200':''}.png`),fullPage:true});
 }
});

after(async()=>{if(process.env.LOCALE_CHROME_CAPTURE_DIR)await writeFile(path.join(process.env.LOCALE_CHROME_CAPTURE_DIR,'student-rendered-parity.json'),JSON.stringify({baselineCompared:Boolean(baseline),baselineManifestSha256:baselineFile?hash(await readFile(baselineFile)):null,sources:served,scope:'Actual three source modules/styles; controlled access DTO/read facade, no Auth/provider/learning behavior qualification.'},null,2)+'\n');});
