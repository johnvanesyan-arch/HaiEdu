import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
const origin='https://class-entry.test',id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
async function fixture(t,{query='',join=false,single=false,ambiguous=false,personal=false,held=false}={}){
 const context=await browser.newContext();t.after(()=>context.close());const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({install,single,ambiguous,personal,held})=>{
  const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  window.__client=(0,eval)('('+install+')')({single});
  const f=window.__homeFixture;for(const c of f.all)c.classId=c.enrollmentId===id(1)?id(101):c.enrollmentId===id(6)?id(102):id(103);
  if(ambiguous)f.all[4].classId=id(102);
  if(!sessionStorage.getItem('classEntrySeeded')){localStorage.setItem('haiedu.lastLearningSelection',JSON.stringify({userId:id(90),enrollmentId:id(1),curriculumReleaseId:id(2),unitId:id(3)}));sessionStorage.setItem('classEntrySeeded','1');}
  const invoke=window.__client.functions.invoke;
  window.__client.functions.invoke=async(name,args)=>{
   if(name==='join-class'){
    if(held)await new Promise(resolve=>window.__releaseJoin=resolve);
    return {data:{joined:true,class:{id:personal?id(199):id(102),name:'7Ա'},course:{subjectNameHy:'Անգլերեն',gradeLabelHy:'7-րդ դասարան'}}};
   }
   const result=await invoke(name,args);
   if(name==='get-student-classes')result.data.classes=[{id:personal?id(199):id(102),name:'7Ա'}];
   return result;
  };
 },{install:installStudentHomeFixture.toString(),single,ambiguous,personal,held});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
  if(u.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
  if(u.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
  try{return route.fulfill({body:await readFile(new URL('../../web'+u.pathname,import.meta.url)),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.html')?'text/html':u.pathname.endsWith('.css')?'text/css':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin+(join?'/join.html':'/index.html?'+query));
 return {page,errors};
}
const hint=()=>new URLSearchParams({joined:'1',joinedClass:id(102),joinedActor:id(90)}).toString();
test('joining another class overrides the remembered older course without inventing a unit',async t=>{
 const {page,errors}=await fixture(t,{join:true});await expect(page.locator('#joinBtn')).toBeEnabled();await page.locator('#joinCode').fill('ABCD2345');await page.locator('#joinBtn').click();
 await expect(page.locator('#message')).toContainText('Անգլերեն');await page.waitForURL('**/index.html?*');
 await expect(page.locator('#studentCourseSelect')).toHaveValue(id(6)+':'+id(9));await expect(page.locator('#studentUnitSelect')).toHaveValue('');
 assert.equal(await page.locator('.student-continue').count(),0);assert.deepEqual(errors,[]);
});
for(const [name,query,options] of [
 ['valid multi-unit class',hint(),{}],
 ['unavailable class',hint().replace(id(102),id(199)),{}],
 ['malformed class',hint().replace(id(102),'bad'),{}],
 ['duplicate class',hint()+'&joinedClass='+id(102),{}],
 ['missing actor','joinedClass='+id(102),{}],
 ['missing class','joinedActor='+id(90),{}],
 ['malformed actor',hint().replace(id(90),'bad'),{}],
 ['duplicate actor',hint()+'&joinedActor='+id(90),{}],
 ['wrong actor',hint().replace(id(90),id(91)),{}],
 ['ambiguous class courses',hint(),{ambiguous:true}],
 ['unavailable class despite sole context',hint().replace(id(102),id(199)),{single:true}],
 ['forged exact older unit with join hint',hint()+'&enrollment='+id(1)+'&release='+id(2)+'&unit='+id(3),{}],
])test(name+' cannot reopen an unrelated remembered unit',async t=>{
 const {page,errors}=await fixture(t,{query,...options});await expect(page.locator('#studentCourseSelect')).toBeVisible();
 const matching=name==='valid multi-unit class'||name==='forged exact older unit with join hint';
 await expect(page.locator('#studentCourseSelect')).toHaveValue(matching?id(6)+':'+id(9):'');await expect(page.locator('#studentUnitSelect')).toHaveValue('');assert.equal(await page.locator('.student-continue').count(),0);assert.deepEqual(errors,[]);
});
test('sole authorized joined unit retains its exact release URL',async t=>{
 const {page}=await fixture(t,{query:hint(),single:true});await expect(page.locator('.student-continue')).toBeVisible();const href=await page.locator('.student-continue').getAttribute('href');assert.ok(href.includes('release='+id(7))&&href.includes('unit='+id(8)));
});
test('explicit unit choice after join preserves a separately released unit',async t=>{
 const {page}=await fixture(t,{query:hint().replace(id(102),id(101))});await expect(page.locator('#studentCourseSelect')).toHaveValue(id(1)+':'+id(4));await page.locator('#studentUnitSelect').selectOption(id(1)+':'+id(20)+':'+id(5));await expect(page.locator('.student-continue')).toBeVisible();assert.equal(new URL(page.url()).searchParams.get('release'),id(20));assert.equal(new URL(page.url()).searchParams.has('joinedClass'),false);
});
test('personal membership without governed context does not open the old course',async t=>{
 const {page}=await fixture(t,{join:true,personal:true});await expect(page.locator('#joinBtn')).toBeEnabled();await page.locator('#joinCode').fill('ABCD2345');await page.locator('#joinBtn').click();await expect(page.locator('#message')).not.toContainText('Բացվում է');await page.waitForURL('**/index.html?*');await expect(page.locator('#studentCourseSelect')).toHaveValue('');assert.equal(await page.locator('.student-continue').count(),0);
});
test('an account switch cannot adopt the prior account class hint',async t=>{
 const {page}=await fixture(t,{query:hint()});await expect(page.locator('#studentCourseSelect')).toBeVisible();await page.evaluate(()=>window.__homeFixture.switchAccount());await expect(page.locator('#studentCourseSelect')).toHaveValue('');await expect(page.locator('#studentUnitSelect')).toHaveValue('');assert.equal(await page.locator('.student-continue').count(),0);
});
test('a late join response cannot redirect the next account',async t=>{
 const {page}=await fixture(t,{join:true,held:true});await expect(page.locator('#joinBtn')).toBeEnabled();await page.locator('#joinCode').fill('ABCD2345');await page.locator('#joinBtn').click();await page.waitForFunction(()=>window.__releaseJoin);await page.evaluate(()=>{window.__homeFixture.switchAccount();window.__releaseJoin();});await page.waitForTimeout(650);assert.equal(new URL(page.url()).pathname,'/join.html');
});

test('removed joined contexts clear the prior chosen unit without falling back',async t=>{
 const {page}=await fixture(t,{query:hint(),single:true});await expect(page.locator('.student-continue')).toBeVisible();await page.evaluate(()=>window.__homeFixture.revoke());await expect(page.locator('#multiSubjectHome')).toContainText('Հասանելի դասընթացներ դեռ չկան');assert.equal(await page.locator('.student-continue').count(),0);
});
test('ordinary single-context entry still selects its authorized unit',async t=>{
 const {page}=await fixture(t,{single:true});await expect(page.locator('#studentCourseSelect')).toHaveValue(id(6)+':'+id(9));await expect(page.locator('#studentUnitSelect')).toHaveValue(id(6)+':'+id(7)+':'+id(8));
});

test('a sole-unit join becomes the remembered unit on ordinary Home and back navigation',async t=>{
 const {page}=await fixture(t,{join:true,single:true});await expect(page.locator('#joinBtn')).toBeEnabled();await page.locator('#joinCode').fill('ABCD2345');await page.locator('#joinBtn').click();await page.waitForURL('**/index.html?*');await expect(page.locator('.student-continue')).toBeVisible();
 const remembered=await page.evaluate(()=>JSON.parse(localStorage.getItem('haiedu.lastLearningSelection')));assert.equal(remembered.unitId,id(8));assert.equal(remembered.curriculumReleaseId,id(7));assert.equal(remembered.userId,id(90));
 await page.goto(origin+'/index.html');await expect(page.locator('#studentUnitSelect')).toHaveValue(id(6)+':'+id(7)+':'+id(8));await page.goBack();await expect(page.locator('#studentUnitSelect')).toHaveValue(id(6)+':'+id(7)+':'+id(8));
});
for(const single of [true,false])test(`joined ${single?'sole':'multiple'} unit Home reflows at phone/desktop and doubled text`,async t=>{
 const {page,errors}=await fixture(t,{query:hint(),single});await expect(page.locator('#studentCourseSelect')).toHaveValue(id(6)+':'+id(9));
 for(const width of [390,1280])for(const scale of [1,2]){await page.setViewportSize({width,height:960});await page.evaluate(scale=>document.documentElement.style.fontSize=(16*scale)+'px',scale);
  const result=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,clipped:[...document.querySelectorAll('#multiSubjectHome select,#multiSubjectHome a.button-link')].filter(el=>el.getClientRects().length&&el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.textContent)}));
  assert.ok(result.scroll<=width+1,JSON.stringify(result));assert.deepEqual(result.clipped,[]);
 }assert.deepEqual(errors,[]);
});
