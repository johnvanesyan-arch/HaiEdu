// Real assignment list/opener and styles; fictional read-only transport only.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {wordBreaks} from '../fixtures/word-boundaries.mjs';
import {materialAssignmentExplanation} from '../../web/resource-learner-view.mjs';
const origin='https://material-link.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});

async function surface(t,{width=1280,large=false,teacherName='Ուսուցիչ Ա',schoolName='Դպրոց Ա',materialTitle='Հանձնարարված նյութ',contextLabels={}}={}){
 const context=await browser.newContext({viewport:{width,height:900}});t.after(()=>context.close());
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const assignment={id:'assigned-link',context:{enrollmentId:'enrollment-a',curriculumReleaseId:'release-a',unitId:'unit-a'},
  subjectName:'Առարկա',className:'7Ա',unitTitle:'Թեմա',schoolName,teacherName,...contextLabels,
  assignedAt:'2026-11-20T10:00:00Z',status:'assigned',available:true,
  material:{id:'material-a',version:1,provider:'teacher',definition:{title:materialTitle,locale:'hy',purpose:'reading',format:'link'}}};
 await page.addInitScript(({assignment,large})=>{
  window.__calls=[];window.__assignment=assignment;
  window.__client={auth:{getSession:async()=>({data:{session:{user:{id:'learner-a'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},functions:{invoke:async(name,{body})=>{
   window.__calls.push({name,body});
   return {data:body.action==='inbox'?{assignments:[assignment],hasMore:false,nextOffset:50}:{url:'https://example.invalid/reader?source=assignment'}};
  }}};
  if(large)document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='32px',{once:true});
 },{assignment,large});
 const css=[...(await readFile(new URL('../../web/index.html',import.meta.url),'utf8')).matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(m=>m[0].replace('href="./','href="/')).join('');
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin||url.pathname.includes('..'))return route.abort();
  if(url.pathname==='/harness')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="hy"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<link rel="stylesheet" href="/responsive-qa.css"><body data-haiedu-student class="amp-student-shell-active"><main class="shell"><div id="root"></div></main><script type="module">import{mountStudentResourceAssignments}from'/resource-assignments.mjs';mountStudentResourceAssignments({root:document.querySelector('#root'),client:window.__client});</script>`});
  try{
   const baseline=url.pathname==='/resource-assignments.mjs'?process.env.RESOURCE_ASSIGNMENT_BASELINE_MODULE:url.pathname==='/resource-assignments.css'?process.env.RESOURCE_ASSIGNMENT_BASELINE_CSS:null;
   const body=await readFile(baseline??new URL('../../web'+url.pathname,import.meta.url));
   return route.fulfill({body,contentType:/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':url.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});
  }catch{return route.fulfill({status:404,body:'not found'});}
 });
 await page.goto(origin+'/harness');await page.locator('[data-assignment-open]').click();
 await page.locator('dialog[open]').waitFor();return{page,errors,assignment};
}

for(const width of [390,768,1280])for(const large of [false,true])test(`assigned external material keeps context at ${width}px/${large?'200%':'100%'}`,async t=>{
 const {page,errors,assignment}=await surface(t,{width,large});const dialog=page.locator('dialog[open]');
 await expect(dialog.getByRole('heading',{name:'Արտաքին նյութ',exact:true})).toBeFocused();
 assert.equal(await dialog.evaluate(e=>e.scrollTop),0,'Context starts visible rather than scrolling to the external link');
 await expect(dialog.locator('[data-assignment-dialog-title]')).toHaveText('Հանձնարարված նյութ');
 await expect(dialog.locator('[data-assignment-dialog-context]')).toBeInViewport();
 await expect(dialog.locator('[data-assignment-dialog-context]')).toHaveText('Առարկա · Թեմա · 7Ա · Դպրոց Ա');
 await expect(dialog.locator('[data-assignment-dialog-teacher]')).toHaveText('Ուսուցիչ Ա');
 await expect(dialog.locator('[data-assignment-dialog-explanation]')).toHaveText(materialAssignmentExplanation);
 await expect(dialog.getByRole('link',{name:'Բացել նյութը',exact:true})).toHaveAttribute('href','https://example.invalid/reader?source=assignment');
 await expect(dialog.getByRole('link')).toHaveAttribute('rel','noopener noreferrer');
 await expect(dialog.getByRole('link')).toHaveAttribute('target','_blank');
 assert.deepEqual(await page.evaluate(()=>window.__calls.map(c=>c.body.action)),['inbox','open']);
 assert.deepEqual(await page.evaluate(()=>window.__calls[1].body),{action:'open',context:assignment.context,payload:{id:assignment.id}});
 await page.evaluate(()=>document.fonts.ready);
 if(process.env.MATERIAL_DIALOG_METRICS)console.log(JSON.stringify(await page.evaluate(()=>({width:innerWidth,rootText:getComputedStyle(document.documentElement).fontSize,scrollWidth:document.documentElement.scrollWidth,dialog:[...document.querySelectorAll('dialog,dialog p,dialog a,dialog button,.assignment-card,.assignment-card-copy,.assignment-card-actions')].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return{tag:e.tagName,cls:e.className,text:e.innerText,width:r.width,left:r.left,right:r.right,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,padding:c.padding,fontSize:c.fontSize,boxSizing:c.boxSizing,minWidth:c.minWidth,display:c.display};})}))));
 assert.deepEqual(await wordBreaks(page,'dialog h3,dialog p,dialog a,dialog button'),[]);
 assert.equal(await dialog.evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 if(process.env.MATERIAL_CLARITY_SCREENSHOTS_DIR&&large&&[390,768].includes(width)){
  await mkdir(process.env.MATERIAL_CLARITY_SCREENSHOTS_DIR,{recursive:true});
  await page.screenshot({path:process.env.MATERIAL_CLARITY_SCREENSHOTS_DIR+`/assigned-link-${width}-32.jpg`,type:'jpeg',quality:55,fullPage:false});
 }
 await page.keyboard.press('Tab');await expect(dialog.getByRole('link',{name:'Բացել նյութը',exact:true})).toBeFocused();
 await dialog.getByRole('button',{name:'Փակել',exact:true}).click();await expect(page.locator('dialog')).toHaveCount(0);
 assert.deepEqual(errors,[]);
});

test('external assignment dialog escapes supplied context and teacher',async t=>{
 const {page,errors}=await surface(t,{schoolName:'Դպրոց <img src=x onerror=alert(1)>',teacherName:'Ուսուցիչ <img src=x onerror=alert(1)>',materialTitle:'Նյութ <img src=x onerror=alert(1)>'});
 await expect(page.locator('[data-assignment-dialog-context]')).toContainText('Դպրոց <img src=x onerror=alert(1)>');
 await expect(page.locator('[data-assignment-dialog-teacher]')).toHaveText('Ուսուցիչ <img src=x onerror=alert(1)>');
 await expect(page.locator('[data-assignment-dialog-title]')).toHaveText('Նյութ <img src=x onerror=alert(1)>');
 assert.equal(await page.locator('dialog img').count(),0);
 assert.deepEqual(errors,[]);
});

test('external assignment dialog does not invent an absent teacher',async t=>{
 const {page,errors}=await surface(t,{teacherName:null});
 assert.equal(await page.locator('[data-assignment-dialog-teacher]').count(),0);
 await expect(page.locator('[data-assignment-dialog-explanation]')).toHaveText(materialAssignmentExplanation);
 assert.deepEqual(errors,[]);
});

test('external assignment dialog retains optional governed display labels when supplied',async t=>{
 const {page}=await surface(t,{contextLabels:{subjectNameHy:'Առարկայի անուն',unitTitleHy:'Թեմայի անուն',academicYearLabel:'2026–2027',gradeLabelHy:'7-րդ դասարան'}});
 await expect(page.locator('[data-assignment-dialog-context]')).toHaveText('Առարկայի անուն · 7-րդ դասարան · Թեմայի անուն · 7Ա · Դպրոց Ա · 2026–2027');
});
