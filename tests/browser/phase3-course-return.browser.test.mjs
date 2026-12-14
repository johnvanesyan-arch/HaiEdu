// Real student pages and keyboard navigation. Only the SDK data is synthetic.
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';

let browser,server;
before(async()=>{
  server=await serveWeb(process.env.YEAR_COMPILED==='1'?'dist-web':'web');
  browser=await chromium.launch();
});
after(async()=>{await browser?.close();await server?.close()});

const id=n=>'76000000-0000-4000-8000-'+String(n).padStart(12,'0');
const unit=new URLSearchParams({enrollment:id(6),release:id(7),unit:id(10)});
function deferNavigation(client,font){
  const invoke=client.functions.invoke;
  const gate=new Promise(resolve=>{window.releaseNavigation=resolve});
  client.functions.invoke=async(name,args)=>{
    if(name==='get-student-classes'||name==='get-student-dashboard'&&args.body.navigation){
      window.waitingForCourses=true;
      await gate;
    }
    return invoke(name,args);
  };
  document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.fontSize=font+'px'});
}
async function fixture(t,width=390,font=16){
  const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block',reducedMotion:'reduce',hasTouch:width<500});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.origin)return route.continue();
    errors.push('Nonlocal request');
    return route.abort();
  });
  await page.addInitScript('window.__haieduSupabaseClient=('+installStudentHomeFixture.toString()+')({held:true});('+
    deferNavigation.toString()+')(window.__haieduSupabaseClient,'+font+');');
  return page;
}
async function release(page){
  await page.waitForFunction(()=>window.waitingForCourses);
  await page.evaluate(()=>window.releaseNavigation());
}
async function settle(page){
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
  });
}
for(const [width,font] of [[390,16],[320,32],[1280,16],[1280,32]]){
  test('a delayed Home fragment lands at the course heading and Tab enters the list at '+width+'px/'+font+'px',async t=>{
    const page=await fixture(t,width,font);
    await page.goto(server.origin+'/index.html?'+unit+'#mySubjects');
    await release(page);
    await page.waitForFunction(()=>window.__homeFixture.pending.length>0);
    const heading=page.locator('#mySubjectsTitle');
    await expect(heading).toBeFocused();
    await page.evaluate(()=>window.__homeFixture.release());
    await expect(page.locator('#studentPathTitle')).toBeVisible();
    await settle(page);
    await expect(heading).toBeInViewport({ratio:0.95});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.keyboard.press('Tab');
    const course=page.locator('#mySubjects a').first();
    await expect(course).toBeFocused();
    for(const [key,value] of unit)expect(new URL(await course.getAttribute('href'),server.origin).searchParams.get(key)).toBe(value);
    await page.evaluate(()=>window.__homeFixture.refresh());
    await settle(page);
    await expect(course).toBeFocused();
  });
}

test('the active keyboard course return keeps the validated enrollment, release and second unit while the dashboard is pending',async t=>{
  const page=await fixture(t,320,32);
  await page.goto(server.origin+'/course.html?'+unit);
  const back=page.locator('#courseCollectionLink');
  await expect(back).toHaveAttribute('href','./index.html?view=courses');
  await release(page);
  await page.waitForFunction(()=>window.__homeFixture.pending.length>0);
  await expect(page.locator('#courseLoading')).toBeVisible();
  await expect(page.locator('a[href$="#mySubjects"]')).toHaveCount(0);
  await Promise.all([page.waitForURL(url=>url.pathname==='/index.html'&&url.searchParams.get('view')==='courses'),back.press('Enter')]);
  await release(page);
  await expect(page.locator('#mySubjectsTitle')).toBeVisible();
  const primary=page.locator('#mySubjects a').first();
  for(const [key,value] of unit){
    assert.equal(new URL(page.url()).searchParams.get(key),value);
    assert.equal(new URL(await primary.getAttribute('href'),server.origin).searchParams.get(key),value);
  }
  await expect(page.locator('#mySubjectsTitle')).not.toBeFocused();
});

for(const input of ['keyboard','touch','account']){
  test('a pending subject fragment cannot take focus after '+input+' activity',async t=>{
    const page=await fixture(t);
    await page.goto(server.origin+'/index.html#mySubjects');
    await page.waitForFunction(()=>window.waitingForCourses);
    if(input==='keyboard')await page.keyboard.press('Tab');
    if(input==='touch')await page.touchscreen.tap(4,122);
    if(input==='account')await page.evaluate(()=>window.__homeFixture.switchAccount());
    await release(page);
    await expect(page.locator('#mySubjectsTitle')).toBeVisible();
    if(input==='account')await expect(page.locator('#mySubjects article')).toHaveCount(1);
    await settle(page);
    await expect(page.locator('#mySubjectsTitle')).not.toBeFocused();
    assert.equal(await page.evaluate(()=>scrollY),0);
  });
}

async function enlarge(page){
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%'});
  await settle(page);
}
for(const view of ['home','courses','work']){
  test('enlarging text gives course names room to wrap on a narrow '+view+' page',async t=>{
    const page=await fixture(t,320,16);
    await page.goto(server.origin+'/index.html?'+unit+'&view='+view);
    await release(page);
    await page.evaluate(()=>window.__homeFixture.release());
    const titles=page.locator('#mySubjects article h3');
    await expect(titles).toHaveCount(3);
    await settle(page);
    const widths=()=>titles.evaluateAll(headings=>headings.map(h=>{
      const card=h.closest('article');
      const size=parseFloat(getComputedStyle(h).fontSize);
      const available=card.clientWidth-parseFloat(getComputedStyle(card).paddingInlineStart)-parseFloat(getComputedStyle(card).paddingInlineEnd);
      return {width:h.clientWidth,size,available,overflow:card.scrollWidth>card.clientWidth+1};
    }));
    const before=await widths();
    await enlarge(page);
    const after=await widths();
    for(const [i,row] of after.entries()){
      assert.ok(row.size>before[i].size,'Keep the learner’s enlarged type');
      assert.ok(row.width>=Math.min(row.size*6,row.available-1),JSON.stringify(row));
      assert.equal(row.overflow,false);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  });
}

for(const route of ['index','course']){
  test('keyboard focus can reveal every sidebar link after doubling text on '+route,async t=>{
    const page=await fixture(t,1280,16);
    await page.goto(server.origin+'/'+route+'.html?'+unit);
    await release(page);
    await page.evaluate(()=>window.__homeFixture.release());
    const nav=page.locator('.amp-side-nav');
    const links=nav.locator('a,button');
    await expect(links).toHaveCount(8);
    await settle(page);
    await expect(links.nth(1)).toBeInViewport({ratio:0.99});
    await enlarge(page);
    await links.first().focus();
    for(let i=1;i<8;i++){
      await page.keyboard.press('Tab');
      await expect(links.nth(i)).toBeFocused();
      await expect(links.nth(i)).toBeInViewport({ratio:0.99});
    }
    for(let i=6;i>=0;i--){
      await page.keyboard.press('Shift+Tab');
      await expect(links.nth(i)).toBeFocused();
      await expect(links.nth(i)).toBeInViewport({ratio:0.99});
    }
  });
}
