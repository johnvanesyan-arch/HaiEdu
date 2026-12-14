import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {assertClassEntryHomeLayout} from '../../scripts/class-entry-layout.mjs';
const origin='https://class-entry.test',id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
async function fixture(t,{query='',join=false,single=false,ambiguous=false,personal=false,held=false,holdResponsive=false}={}){
 const context=await browser.newContext();let releaseCss;t.after(async()=>{releaseCss?.();await context.close();});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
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
  if(holdResponsive&&u.pathname==='/responsive-qa.css')await new Promise(resolve=>releaseCss=resolve);
  if(u.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
  if(u.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
  try{return route.fulfill({body:await readFile(new URL('../../web'+u.pathname,import.meta.url)),contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.html')?'text/html':u.pathname.endsWith('.css')?'text/css':'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin+(join?'/join.html':'/index.html?'+query),{waitUntil:holdResponsive?'domcontentloaded':'load'});
 return {page,errors,cssGate:{pending:()=>Boolean(releaseCss),release:()=>releaseCss?.()}};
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

test('class entry layout waits for the actual shell stylesheet before measuring',async t=>{
 const {page,cssGate,errors}=await fixture(t,{query:hint(),single:true,holdResponsive:true});
 await expect(page.locator('#mySubjects')).toBeVisible();await expect.poll(cssGate.pending).toBe(true);
 assert.equal(await page.evaluate(()=>Boolean(document.querySelector('link[data-amp-responsive-qa="true"]')?.sheet)),false);
 let finished=false;
 const pending=assertClassEntryHomeLayout(page,{width:390,textScale:2}).then(value=>{finished=true;return value;});
 try {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(finished,false,'visible course text is not stylesheet readiness');
 } finally {cssGate.release();}
 const metrics=await pending;
 assert.equal(metrics.viewportWidth,390);assert.equal(metrics.rootFontPx,32);
 assert.ok(metrics.scrollWidth<=391);assert.deepEqual(errors,[]);
});

test('class entry layout still rejects stable overflow with numeric private-safe diagnostics',async t=>{
 const {page}=await fixture(t,{query:hint(),single:true});await expect(page.locator('#mySubjects')).toBeVisible();
 await page.addStyleTag({content:'#mySubjects { min-width: 700px !important; }'});
 await assert.rejects(assertClassEntryHomeLayout(page,{width:390,textScale:2,label:'B class entry Home'}),error=>{
  assert.match(error.message,/stable horizontal overflow/);
  const metrics=JSON.parse(error.message.slice(error.message.indexOf('{')));
  assert.equal(metrics.requestedWidth,390);assert.equal(metrics.textScale,2);
  assert.ok(metrics.scrollWidth>=700);assert.equal(metrics.fontsStatus,'loaded');
  assert.ok(metrics.overflowing.length>0);assert.ok(metrics.overflowing.every(row=>Object.keys(row).sort().join(',')==='right,tag,width,x'));
  assert.doesNotMatch(error.message,/access_token|example\.(invalid|com)|76000000/);
  return true;
 });
});

test('class entry layout fails closed when its shell stylesheet never becomes ready',async t=>{
 const {page,cssGate}=await fixture(t,{query:hint(),single:true,holdResponsive:true});
 await expect(page.locator('#mySubjects')).toBeVisible();await expect.poll(cssGate.pending).toBe(true);
 try {
  await assert.rejects(assertClassEntryHomeLayout(page,{width:390,textScale:2,timeoutMs:500}),error=>{
   const metrics=JSON.parse(error.message.slice(error.message.indexOf('{')));
   assert.ok(metrics.pendingStyles>=1);assert.equal(metrics.requestedWidth,390);assert.equal(metrics.textScale,2);
   return true;
  });
 } finally {cssGate.release();}
});

test('late font readiness cannot restart a timed-out layout probe',async t=>{
 const {page}=await fixture(t,{query:hint(),single:true});await expect(page.locator('#mySubjects')).toBeVisible();
 await page.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const original=requestAnimationFrame.bind(window);
  window.__layoutFrames=0;window.__originalFrame=original;
  window.requestAnimationFrame=callback=>{window.__layoutFrames++;return original(callback);};
  const ready=new Promise(resolve=>window.__releaseLayoutFont=resolve);
  Object.defineProperty(document.fonts,'ready',{get:()=>ready,configurable:true});
 });
 await assert.rejects(assertClassEntryHomeLayout(page,{width:390,textScale:2,timeoutMs:500}),/layout_did_not_settle/);
 const before=await page.evaluate(()=>window.__layoutFrames);
 await page.evaluate(async()=>{window.__releaseLayoutFont();await new Promise(resolve=>window.__originalFrame(()=>window.__originalFrame(()=>window.__originalFrame(resolve))));});
 assert.equal(await page.evaluate(()=>window.__layoutFrames),before,'a finished probe must not schedule new frames');
});

test('a sole-unit join becomes the remembered unit on ordinary Home and back navigation',async t=>{
 const {page}=await fixture(t,{join:true,single:true});await expect(page.locator('#joinBtn')).toBeEnabled();await page.locator('#joinCode').fill('ABCD2345');await page.locator('#joinBtn').click();await page.waitForURL('**/index.html?*');await expect(page.locator('.student-continue')).toBeVisible();
 const remembered=await page.evaluate(()=>JSON.parse(localStorage.getItem('haiedu.lastLearningSelection')));assert.equal(remembered.unitId,id(8));assert.equal(remembered.curriculumReleaseId,id(7));assert.equal(remembered.userId,id(90));
 await page.goto(origin+'/index.html');await expect(page.locator('#studentUnitSelect')).toHaveValue(id(6)+':'+id(7)+':'+id(8));await page.goBack();await expect(page.locator('#studentUnitSelect')).toHaveValue(id(6)+':'+id(7)+':'+id(8));
});
for(const single of [true,false])test(`joined ${single?'sole':'multiple'} unit Home reflows at phone/desktop and doubled text`,async t=>{
 const {page,errors}=await fixture(t,{query:hint(),single});await expect(page.locator('#studentCourseSelect')).toHaveValue(id(6)+':'+id(9));
 for(const width of [390,1280])for(const scale of [1,2]){await assertClassEntryHomeLayout(page,{width,textScale:scale});
  const result=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,clipped:[...document.querySelectorAll('#multiSubjectHome select,#multiSubjectHome a.button-link')].filter(el=>el.getClientRects().length&&el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.textContent)}));
  assert.ok(result.scroll<=width+1,JSON.stringify(result));assert.deepEqual(result.clipped,[]);
 }assert.deepEqual(errors,[]);
});

test('both join controls preserve literal class names and the localized membership message', async t => {
  const {page, errors} = await fixture(t, {join: true});
  const className = '7Ա <b> & {courseName}';
  await page.evaluate(async className => {
    const client = window.__client;
    const invoke = client.functions.invoke;
    client.functions.invoke = async (name, args) => {
      const response = await invoke(name, args);
      if (name === 'join-class') {
        response.data.alreadyMember = true;
        response.data.class.name = className;
      }
      return response;
    };
    // The separate dashboard card is retained for older consumers.
    const host = document.createElement('div');
    host.id = 'dashboardContent';
    document.body.append(host);
    await import('./class-join.js');
  }, className);
  const text = `Դուք արդեն ${className} դասարանի անդամ եք։`;
  await expect(page.locator('#joinClassCode')).toHaveAttribute('placeholder', 'Օր.՝ A7K9M2QX');
  await page.locator('#joinClassCode').fill('ABCD2345');
  await page.locator('#joinClassBtn').click();
  await expect(page.locator('#joinClassMessage')).toHaveText(text);
  await page.locator('#joinCode').fill('ABCD2345');
  await page.locator('#joinBtn').click();
  await expect(page.locator('#message')).toHaveText(text + ' Բացվում է Անգլերեն · 7-րդ դասարան։');
  assert.deepEqual(errors, []);
});
