import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

// Real course, shell, renderers, fonts and styles; synthetic reads only.
// Width checks catch cramped text which a no-overflow assertion cannot detect.
const origin='https://student-content-spacing.test';
const id=n=>`75000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const guide={id:id(6),schemaVersion:'teaching-guide-v1',locale:'en',title:'A synthetic guide',text:'Read each explanation and compare the details before drawing a conclusion.',workedExample:'Choose a detail and explain how it supports the main idea.'};
const definition={title:'A synthetic response',locale:'en',prompt:'Explain your view with reasons and a supporting example.',minWords:40,maxWords:70,assistance:{spellcheck:false},criteria:[{key:'meaning',label:'Meaning',descriptors:['Give a relevant reason and connect it to a specific supporting detail.','Explain the connection clearly so that the reader can follow the reasoning.']}]};
let browser;
before(async()=>{browser=await chromium.launch({headless:true,executablePath:process.env.WRITING_QA_CHROMIUM||undefined});});
after(async()=>{await browser?.close();});

async function fixture(t,{width,subject}) {
  const context={enrollmentId:id(1),curriculumReleaseId:id(2),unitId:id(3),subjectProgramId:id(4),subjectNameHy:subject,gradeLabelHy:'7-րդ դասարան',gradeNumber:7,unitTitleHy:'Փորձնական բաժին',unitSequence:1,className:'Փորձնական դասարան',schoolName:'Փորձնական դպրոց',releaseNumber:1};
  const bc=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  t.after(()=>bc.close());
  const page=await bc.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({context,guide,definition,actor,task})=>{
    const session={user:{id:actor}};
    window.__client={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},functions:{invoke:async(name,{body})=>{
      if(name==='get-student-classes')return {data:{contexts:[context],navigationVersion:'fixture-v1'}};
      if(name==='get-student-dashboard')return {data:{dashboardVersion:'fixture-v1',context,skills:[],history:[],modes:Object.fromEntries(['diagnostic','practice','mastery_check','chapter_review'].map(m=>[m,{status:'unconfigured'}])),practiceAccess:{unlocked:true},baseline:{correct:1,answered:1,percent:100},activeSession:null}};
      if(name==='get-unit-guides')return {data:{guidesVersion:'unit-guides-v1',availability:'available',guides:[guide]}};
      if(name==='manage-written-work'&&body.action==='tasks')return {data:{version:'written-work-v1',tasks:[{id:task,title:definition.title,locale:definition.locale,state:'not_started',available:true,baselineCompleted:true}]}};
      if(name==='manage-written-work'&&body.action==='open')return {data:{version:'written-work-v1',task:{id:task,definition},work:null,submissions:[],draftText:'',baselineCompleted:true,readOnly:false}};
      throw Error('Unexpected synthetic read: '+name+' '+body?.action);
    }}};
  },{context,guide,definition,actor:id(5),task:id(7)});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){requests.push(url.href);return route.abort();}
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic-local-public";'});
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
    try {
      const body=await readFile(new URL('../../web'+url.pathname,import.meta.url));
      const ext=url.pathname.split('.').at(-1);
      return route.fulfill({body,contentType:{html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2'}[ext]});
    } catch {requests.push(url.pathname);return route.abort();}
  });
  const open=async tab=>{
    await page.goto(origin+'/course.html?'+new URLSearchParams({enrollment:context.enrollmentId,release:context.curriculumReleaseId,unit:context.unitId,tab}));
    await page.locator(tab==='guides'?'.unit-guide summary':'[data-writing-open]').waitFor();
  };
  return {page,errors,requests,open};
}

async function checkFocus(page,selector) {
  const control=page.locator(selector);
  await control.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  // UX scrolls smoothly. Settle it before testing against fixed phone navigation.
  await control.evaluate(e=>{document.documentElement.style.scrollBehavior='auto';e.scrollIntoView({block:'center',behavior:'instant'});});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const focus=await control.evaluate(e=>{
    const r=e.getBoundingClientRect(),s=getComputedStyle(e),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
    return {active:document.activeElement===e,visible:e.matches(':focus-visible'),outline:s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0,inside:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,hit:hit===e||e.contains(hit)};
  });
  assert.deepEqual(focus,{active:true,visible:true,outline:true,inside:true,hit:true},selector);
}

for(const scenario of [
  {width:390,percent:200,subject:'Անգլերեն',minimum:230},
  {width:320,percent:200,subject:'Ֆիզիկա',minimum:200},
  {width:390,percent:100,subject:'Մաթեմատիկա',minimum:230},
  {width:1280,percent:100,subject:'Անգլերեն',desktop:true}
])test(`student guide and rubric retain reading space at ${scenario.width}px/${scenario.percent}% (${scenario.subject})`,async t=>{
  const {page,errors,requests,open}=await fixture(t,scenario);
  for(const tab of ['guides','writing']) {
    await open(tab);
    await page.addStyleTag({content:`html{font-size:${scenario.percent}%!important}`});
    await page.evaluate(()=>document.fonts.ready);
    if(tab==='writing')await page.locator('[data-writing-open]').click();
    const summary=tab==='guides'?'.unit-guide summary':'.written-rubric summary';
    await checkFocus(page,summary);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator(summary).evaluate(e=>e.parentElement.open),true);
    const selector=tab==='guides'?'.unit-guide-content p':'.written-rubric li';
    const metrics=await page.locator(selector).evaluateAll(els=>({
      htmlFont:getComputedStyle(document.documentElement).fontSize,
      overflow:document.documentElement.scrollWidth>innerWidth+1,
      blocks:els.map(e=>{const r=e.getBoundingClientRect();return {width:r.width,font:getComputedStyle(e).fontSize,clipped:e.scrollWidth>e.clientWidth+1,outside:r.left<0||r.right>innerWidth};})
    }));
    assert.equal(metrics.htmlFont,scenario.percent===200?'32px':'16px');
    assert.equal(metrics.overflow,false,JSON.stringify(metrics));
    assert.ok(metrics.blocks.length>=2);
    for(const block of metrics.blocks) {
      assert.equal(block.font,metrics.htmlFont,'Keep the chosen text size');
      assert.equal(block.clipped||block.outside,false,JSON.stringify(block));
      if(scenario.desktop)assert.ok(Math.abs(block.width-(tab==='guides'?850.4:836))<1,'Retain desktop reading space: '+JSON.stringify(block));
      else assert.ok(block.width>=scenario.minimum,`At least ${scenario.minimum}px reading width is required: ${JSON.stringify(block)}`);
    }
    assert.deepEqual(await page.locator(selector).allTextContents(),tab==='guides'?[guide.text,guide.workedExample]:definition.criteria[0].descriptors,'Keep every supplied text block');
    if(tab==='writing')for(const selector of ['[data-writing-text]','[data-writing-save]','[data-writing-submit]'])await checkFocus(page,selector);
    t.diagnostic(JSON.stringify({tab,width:scenario.width,textPercent:scenario.percent,readingWidths:metrics.blocks.map(b=>+b.width.toFixed(2)),font:metrics.htmlFont}));
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[],'All reads stay local and supported');
});
