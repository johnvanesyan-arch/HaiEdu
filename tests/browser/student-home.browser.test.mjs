import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {mobileUnitLink} from '../../scripts/mobile-qa-navigation.mjs';
const origin='https://student-home.test';
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();});
async function fixture(t,{width=1280,view='',selected=false,dashboardState,...options}={}) {
  const context=await browser.newContext({viewport:{width,height:960}});t.after(()=>context.close());
  const page=await context.newPage(),errors=[]; page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})(${JSON.stringify(options)});
    {const state=${JSON.stringify(dashboardState??null)};if(state){const original=window.__client.functions.invoke;window.__client.functions.invoke=async(name,args)=>{const result=await original(name,args);if(name==='get-student-dashboard'&&!args?.body?.navigation&&result.data)result.data={...result.data,...state};return result;};}}`);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>{window.__sdkConstructions=(window.__sdkConstructions||0)+1;return window.__client;};'});
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
    if(url.origin!==origin || url.pathname.includes('..'))return route.abort();
    try {
      const body=await readFile(process.env.STUDENT_HOME_BASELINE_WEB_ROOT?path.join(process.env.STUDENT_HOME_BASELINE_WEB_ROOT,url.pathname.replace(/^\//,'')):new URL('../../web'+url.pathname,import.meta.url));
      return route.fulfill({body,contentType:url.pathname.endsWith('.html')?'text/html':/\.(js|mjs)$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});
    } catch { return route.fulfill({status:404,body:'Not found'}); }
  });
  const params=new URLSearchParams(view?{view}:{});
  if(selected)for(const[k,v]of Object.entries({enrollment:id(6),release:id(7),unit:id(8)}))params.set(k,v);
  await page.goto(origin+'/index.html?'+params);
  if(options.signedOut)await page.locator('#publicEntry:not(.hidden)').waitFor();
  else await page.waitForFunction(()=>document.querySelector('[data-retry-access], .amp-subject-card') || document.querySelector('#multiSubjectHome')?.textContent.includes('Հասանելի դասընթացներ դեռ չկան') || document.querySelector('#multiSubjectHome')?.textContent.includes('Ձեր դասարանը՝'));
  await page.evaluate(()=>document.fonts.ready);
  return {page,errors};
}
// Home follows the unit the student opens: a course card's unit link, then Home again.
async function choose(page,course=6,unit=8,release=7) {
  const card=page.locator('#mySubjects .amp-subject-card').filter({has:page.locator(`a[href*="enrollment=${id(course)}"][href*="unit=${id(unit)}"]`)});
  if(await card.locator('.student-unit-links').getAttribute('open')===null)await card.locator('summary').click();
  await card.locator(`.amp-subject-class-list a[href*="release=${id(release)}"][href*="unit=${id(unit)}"]`).click();
  await page.waitForURL('**/course.html?**');
  await page.goto(origin+'/index.html');
}
const shownUnit=page=>page.evaluate(()=>{const p=new URL(location.href).searchParams;return [p.get('enrollment'),p.get('release'),p.get('unit')].join(':');});
test('Home modules share one SDK client and load no teacher bundle',async t=>{
  const {page,errors}=await fixture(t,{width:390,selected:true});
  await page.locator('.student-continue').waitFor();
  assert.equal(await page.evaluate(()=>window.__sdkConstructions),1);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname==='/supabase-browser.bundle.mjs').length),1);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>new URL(e.name).hostname==='esm.sh'||new URL(e.name).pathname.includes('teacher-dependencies'))),false);
});

test('new assigned work follows the next step in one line and fits the normal-text first Home screen',async t=>{
 const {page,errors}=await fixture(t,{width:390,selected:true,activity:true});
 await expect(page.locator('[data-activity-counts]')).toHaveText('Ուսուցչից՝ 1 կատարելու աշխատանք');
 for(const width of [390,768,1280])for(const large of [false,true]){
  await page.setViewportSize({width,height:844});
  await page.evaluate(async large=>{document.documentElement.style.fontSize=large?'200%':'100%';window.scrollTo(0,0);await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},large);
  const m=await page.evaluate(()=>{
   const box=document.querySelector('[data-testid="assignment-activity"]').getBoundingClientRect();
   const counts=document.querySelector('[data-activity-counts]').getBoundingClientRect();
   const next=document.querySelector('.student-next-section').getBoundingClientRect();
   return{boxTop:box.top,boxBottom:box.bottom,countsTop:counts.top,countsBottom:counts.bottom,nextBottom:next.bottom,pathTop:document.querySelector('#studentPath').getBoundingClientRect().top,navTop:[...document.querySelectorAll('.amp-mobile-nav')].filter(e=>getComputedStyle(e).position==='fixed'&&e.getClientRects().length).map(e=>e.getBoundingClientRect().top)[0]??innerHeight,height:innerHeight,width:innerWidth,scroll:document.documentElement.scrollWidth};
  });
  assert.ok(m.boxTop>=0&&m.countsTop>=m.boxTop&&m.countsBottom<=m.boxBottom,JSON.stringify({width,large,...m}));
  // Enlarged text may scroll vertically. At normal text the line fits the first
  // screen, above the phone menu.
  if(!large)assert.ok(m.countsBottom<=m.navTop,JSON.stringify({width,large,...m}));
  assert.ok(m.boxTop>=m.nextBottom-1&&(m.width>=1000||m.boxBottom<=m.pathTop+1),'Teacher news follows the next step: '+JSON.stringify(m));
  assert.ok(m.scroll<=m.width+1,JSON.stringify(m));
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){const dir=path.resolve(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR);await mkdir(dir,{recursive:true});await page.screenshot({path:path.join(dir,`assignment-home-positive-${width}-${large?200:100}.png`),fullPage:true});}
 }
 assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='start-learning-session'||c.body?.action==='submit')),false);
 assert.deepEqual(errors,[]);
});

test('mobile acceptance selects the chapter link when primary course entry has the same destination',async t=>{
  const {page,errors}=await fixture(t,{width:390,view:'courses',active:false});
  const {card,link}=mobileUnitLink(page,id(8));
  await expect(card).toHaveCount(1);
  // Reproduce the original harness ambiguity on the real renderer.
  assert.equal(await card.locator(`a[href*="unit=${id(8)}"]`).count(),2);
  await card.locator('summary').focus();await page.keyboard.press('Enter');
  await expect(link).toHaveCount(1);await expect(link).toBeVisible();
  await link.focus();await page.keyboard.press('Enter');
  await expect(page.locator('#courseSubtitle')).toContainText('Անգլերեն');
  assert.equal(new URL(page.url()).searchParams.get('unit'),id(8));
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='start-learning-session')),false);
  assert.deepEqual(errors,[]);
});
for(const width of [320,360,768,1280])test(`Forest Home is readable and contained at ${width}px`,async t=>{
  const {page,errors}=await fixture(t,{width,selected:true});
  await page.locator('.student-continue').waitFor();
  const metrics=await page.evaluate(()=>({
    width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
    canvas:getComputedStyle(document.body).backgroundColor,
    font:document.fonts.check('16px "Noto Sans Armenian"','Հայերեն English'),
    clipped:[...document.querySelectorAll('button,a.button-link,.amp-mobile-link,.amp-nav-link')].filter(el=>el.getClientRects().length && el.scrollWidth>el.clientWidth+1).map(el=>el.textContent.trim()),
    smallTargets:[...document.querySelectorAll('button,a.student-continue,select,.amp-mobile-link')].filter(el=>el.getClientRects().length && !el.disabled && el.getBoundingClientRect().height<44).map(el=>el.textContent.trim()),
  }));
  assert.ok(metrics.scrollWidth<=width+1,JSON.stringify(metrics));assert.deepEqual(metrics.clipped,[]);assert.deepEqual(metrics.smallTargets,[]);
  assert.equal(metrics.canvas,'rgb(245, 246, 239)');assert.equal(metrics.font,true);
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){const dir=path.resolve(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR);await mkdir(dir,{recursive:true});await page.screenshot({path:path.join(dir,'forest-home-'+width+'.png'),fullPage:true});await writeFile(path.join(dir,'forest-home-'+width+'.json'),JSON.stringify(metrics,null,2));}
  assert.deepEqual(errors,[]);
});
test('Home never chooses a default subject or starts a session; selection preserves release and active target',async t=>{
  const {page,errors}=await fixture(t);
  assert.equal(await shownUnit(page),'::');assert.equal(await page.locator('.student-course-compact.is-selected').count(),0);
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-dashboard'&&!c.body.navigation).length),0);
  await choose(page);await page.locator('.student-continue').waitFor();
  const href=await page.locator('.student-continue').getAttribute('href');
  assert.match(href,new RegExp('release='+id(7)));assert.match(href,new RegExp('skill='+id(70)));
  await choose(page,1,5,20);await page.locator('.student-continue').waitFor();
  assert.match(await page.locator('.student-continue').getAttribute('href'),new RegExp('release='+id(20)));
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='start-learning-session')),false);
  assert.deepEqual(errors,[]);
});
test('a late unit response after revoked access cannot restore old Home actions',async t=>{
  const {page,errors}=await fixture(t,{held:true,selected:true});
  await page.waitForFunction(()=>window.__homeFixture.pending.length>0);
  await page.evaluate(()=>window.__homeFixture.revoke());await page.getByText('Ձեր ուսուցումը սկսվում է այստեղ',{exact:true}).waitFor();
  await page.evaluate(()=>window.__homeFixture.release());assert.equal(await page.locator('.student-continue').count(),0);
  assert.deepEqual(errors,[]);
});
test('same-account refresh keeps selection and focus; account switch rejects prior pending work',async t=>{
  const {page,errors}=await fixture(t,{selected:true});
  await page.locator('.student-continue').waitFor();await page.locator('.student-unit-links summary').first().focus();
  const value=await shownUnit(page);
  await page.evaluate(()=>window.__homeFixture.refresh());
  await page.waitForFunction(()=>document.querySelector('.student-continue'));
  assert.equal(await shownUnit(page),value);
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'SUMMARY');
  await page.addInitScript(()=>window.__homeFixture?.hold());await page.reload();
  await page.waitForFunction(()=>window.__homeFixture.pending.length>0);
  await page.evaluate(()=>window.__homeFixture.switchAccount());
  await page.waitForFunction(()=>document.querySelectorAll('.amp-subject-card').length===1);
  await page.evaluate(()=>window.__homeFixture.release());
  assert.equal(await page.locator('.student-continue').count(),0);
  assert.match(await page.locator('.amp-subject-card').innerText(),/8-րդ դասարան/);
  assert.deepEqual(errors,[]);
});
test('course and work views retain context, keyboard disclosures and course-only progress',async t=>{
  const {page,errors}=await fixture(t,{view:'work',selected:true,width:360});
  assert.equal(await page.locator('.amp-mobile-link').count(),4);
  assert.equal(await page.locator('.amp-mobile-nav').getByText('Առաջընթաց',{exact:true}).count(),0);
  assert.equal(await page.locator('.amp-mobile-nav').getByRole('link',{name:'Իմ աշխատանքները',exact:true}).count(),1);
  for(const link of await page.locator('.amp-subject-card > a').all())assert.match(await link.getAttribute('href'),/tab=writing/);
  const writing=page.getByTestId('work-writing');await expect(writing).not.toHaveAttribute('open');await writing.locator(':scope > summary').press('Enter');
  const details=page.locator('.student-unit-links').first();await details.locator('summary').press('Enter');await expect(details).toHaveAttribute('open','');
  assert.ok(await page.locator('[href*="materials"]').count()>=2);
  assert.equal(await page.locator('.amp-mobile-link[aria-label="Նյութերի գրադարան"]').innerText(),'Գրադարան');
  assert.deepEqual(await page.locator('.amp-mobile-link').evaluateAll(l=>l.map(a=>a.innerText.trim())),['Գլխավոր','Դասընթաց','Աշխատանք','Գրադարան']);
  assert.equal(await page.locator('.amp-mobile-link svg').evaluateAll(l=>new Set(l.map(e=>e.innerHTML)).size),4,'Four different icons');
  assert.deepEqual(errors,[]);
});
test('My work unit link opens writing while the independent custom-task inbox is still loading',async t=>{
  const {page,errors}=await fixture(t,{view:'work',selected:true,width:360,writingTasks:true,active:false,holdCustomInbox:true});
  await page.waitForFunction(()=>window.__homeFixture.calls.some(c=>c.name==='manage-teacher-task-student-work'&&c.body.action==='inbox'));
  await page.getByTestId('work-writing').locator(':scope > summary').click();
  const card=page.locator('.amp-subject-card').filter({hasText:'Անգլերեն'});await card.locator('.student-unit-links summary').click();
  await card.locator('.student-unit-links a[href*="unit='+id(8)+'"][href*="tab=writing"]').click();await page.locator('.written-list article').first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('tab'),'writing');assert.equal(await page.locator('.course-mode-card').count(),0);assert.deepEqual(errors,[]);
});
for(const width of [360,1280])test(`My work owns the complete writing journey at ${width}px`,async t=>{
  const {page,errors}=await fixture(t,{view:'work',selected:true,width,writingTasks:true,active:false});
  const nav=width===360?'.amp-mobile-nav':'.amp-side-nav';
  await page.getByTestId('work-writing').locator(':scope > summary').click();
  await page.locator('.amp-subject-card').filter({hasText:'Անգլերեն'}).getByRole('link',{name:'Բացել գրավոր աշխատանքները',exact:true}).click();
  await page.locator('.written-list article').first().waitFor();
  const assertWork=async()=>{
    assert.equal(new URL(page.url()).searchParams.get('tab'),'writing');
    await expect(page.locator(nav).getByRole('link',{name:'Իմ աշխատանքները',exact:true})).toHaveAttribute('aria-current','page');
    assert.equal(await page.locator('#courseCollectionLabel').innerText(),'ԻՄ ԱՇԽԱՏԱՆՔՆԵՐԸ');
    assert.equal(await page.locator('.written-list article').count(),3);
    assert.match(await page.locator('.written-list').innerText(),/Սևագիր/);
    assert.match(await page.locator('.written-list').innerText(),/Սպասում է ստուգման/);
    assert.match(await page.locator('.written-list').innerText(),/Ստուգված է/);
    assert.equal(await page.locator('.course-mode-card').count(),0);
    const back=new URL(await page.locator('#courseCollectionLink').getAttribute('href'),origin);
    const here=new URL(page.url());
    assert.equal(back.searchParams.get('view'),'work');
    for(const key of ['enrollment','release','unit'])assert.equal(back.searchParams.get(key),here.searchParams.get(key));
    assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='start-learning-session'||c.name==='manage-written-work'&&c.body.action!=='tasks')),false);
  };
  await assertWork();
  await page.getByTestId('unit-picker').locator('summary').click();
  await page.locator('.course-chapters a').filter({hasText:'Երաժշտությունը մեր կյանքում'}).click();
  await page.locator('.written-list article').first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('unit'),id(10));
  await assertWork();
  await page.reload();await page.locator('.written-list article').first().waitFor();await assertWork();
  await page.locator('#courseCollectionLink').click();await page.locator('.amp-subject-card').first().waitFor({state:'attached'});
  assert.equal(new URL(page.url()).searchParams.get('view'),'work');
  assert.equal(new URL(page.url()).searchParams.get('unit'),id(10));
  await page.locator(nav).getByRole('link',{name:'Դասընթացներ',exact:true}).click();
  await page.locator('.amp-subject-card').filter({hasText:'Անգլերեն'}).getByRole('link',{name:'Բացել դասընթացը',exact:true}).click();
  await page.getByTestId('course-next-step').waitFor();
  await expect(page.locator(nav).getByRole('link',{name:'Դասընթացներ',exact:true})).toHaveAttribute('aria-current','page');
  assert.equal(await page.locator('.written-work').count(),0);
  await page.locator('.course-tabs').getByRole('link',{name:'Գրավոր աշխատանքներ',exact:true}).click();
  await page.locator('.written-list article').first().waitFor();await assertWork();
  await page.evaluate(()=>window.__homeFixture.switchAccount());
  await page.waitForFunction(()=>document.getElementById('courseContent').textContent.includes('Ընտրված դասընթացն այս պահին հասանելի չէ'));
  assert.equal(await page.locator('.written-work').count(),0);
  assert.equal(await page.locator('#courseCollectionLink').getAttribute('href'),'./index.html?view=work');
  assert.deepEqual(errors,[]);
});
test('a subject without published writing stays in My work and explains its empty state',async t=>{
  const {page,errors}=await fixture(t,{view:'work',width:360,active:false});
  await page.getByTestId('work-writing').locator(':scope > summary').click();
  await page.locator('.amp-subject-card').filter({hasText:'Ֆիզիկա'}).getByRole('link',{name:'Բացել գրավոր աշխատանքները',exact:true}).click();
  await page.getByText('Այս գլխի համար գրավոր առաջադրանք դեռ չի հրապարակվել։',{exact:true}).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('tab'),'writing');
  assert.equal(new URL(page.url()).searchParams.get('enrollment'),id(1));
  await expect(page.locator('.amp-mobile-nav').getByRole('link',{name:'Իմ աշխատանքները',exact:true})).toHaveAttribute('aria-current','page');
  assert.equal(await page.locator('.course-mode-card').count(),0);
  assert.equal(await page.locator('.written-list article').count(),0);
  await page.locator('#courseCollectionLink').click();await page.locator('.amp-subject-card').first().waitFor({state:'attached'});
  const back=new URL(page.url());assert.equal(back.searchParams.get('view'),'work');assert.equal(back.searchParams.get('enrollment'),id(1));
  assert.deepEqual(errors,[]);
});
test('empty, failed and recovered course access are distinct; signed-out Home stays public',async t=>{
  const empty=await fixture(t,{empty:true});assert.match(await empty.page.locator('#multiSubjectHome').innerText(),/Հասանելի դասընթացներ դեռ չկան/);
  const failed=await fixture(t,{error:true});await failed.page.locator('[data-retry-access]').waitFor();
  await failed.page.evaluate(()=>window.__homeFixture.recover());await failed.page.locator('.amp-subject-card').first().waitFor();
  const signedOut=await fixture(t,{signedOut:true});assert.equal(await signedOut.page.locator('.amp-side-nav').isVisible(),false);
  assert.deepEqual([...empty.errors,...failed.errors,...signedOut.errors],[]);
});
test('both Home logout entries share one request and clear prior navigation',async t=>{
  const {page,errors}=await fixture(t,{selected:true});await page.locator('.student-continue').waitFor();
  await page.evaluate(()=>{document.querySelector('[data-student-signout]').click();document.getElementById('signOutBtn').click();});
  await page.locator('#publicEntry:not(.hidden)').waitFor();
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='signOut').length),1);
  assert.equal(await page.locator('.student-continue').count(),0);
  assert.equal(await page.locator('.amp-nav-list a[href*="enrollment="]').count(),0);
  assert.deepEqual(errors,[]);
});

test('a late signout response cannot erase a newer login',async t=>{
  const {page,errors}=await fixture(t,{selected:true,signOutHeld:true});
  await page.locator('.student-continue').waitFor();
  await page.locator('[data-student-signout]').click();
  await page.waitForFunction(()=>window.__homeFixture.pending.length===1);
  await page.evaluate(()=>window.__homeFixture.switchAccount());
  await page.waitForFunction(()=>document.querySelectorAll('.amp-subject-card').length===1);
  await page.evaluate(()=>window.__homeFixture.release());
  await page.waitForFunction(()=>!document.getElementById('signOutBtn').disabled);
  assert.match(await page.locator('.amp-subject-card').innerText(),/8-րդ դասարան/);
  assert.equal(await page.locator('#publicEntry').isVisible(),false);
  assert.deepEqual(errors,[]);
});

test('Home supports reduced motion, keyboard skip and larger text',async t=>{
  const {page,errors}=await fixture(t,{selected:true});
  await page.locator('.student-continue').waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addStyleTag({content:'html {font-size:200%!important;}'});
  await page.locator('.skip-link').focus();
  await page.locator('.skip-link').press('Enter');
  const metrics=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,focus:document.activeElement.id,transition:getComputedStyle(document.querySelector('.student-continue')).transitionDuration}));
  assert.ok(metrics.scrollWidth<=metrics.width+1);assert.equal(metrics.focus,'mainContent');
  assert.equal(metrics.transition,'0s');assert.deepEqual(errors,[]);
});

// My work uses small illustration tiles since Phase 2d (as Home); Courses keeps the larger artwork.
for(const view of ['courses','work'])test(`all eight subject illustrations and unknown fallback render in ${view}`,async t=>{
 const {page,errors}=await fixture(t,{view,allSubjects:true,width:360});
 const art=await page.locator(view==='work'?'.student-course-mark svg':'.student-card-art svg').evaluateAll(nodes=>nodes.map(n=>({key:n.dataset.subjectArt,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,hidden:n.getAttribute('aria-hidden'),paths:n.innerHTML})));
 assert.equal(art.length,9);assert.deepEqual(art.map(a=>a.key).sort(),['english','physics','mathematics','armenian','chemistry','geography','biology','history','generic'].sort());
 // Phones show the artwork beside the course text (7 November review C2), so it is smaller but still legible.
 assert.equal(new Set(art.map(a=>a.paths)).size,9);assert.ok(art.every(a=>(view==='work'?a.width>=60&&a.height>=40:a.width>=88&&a.height>=50)&&a.hidden==='true'),JSON.stringify(art));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
});
for(const width of [320,768,1280])test(`public landing uses Forest at ${width}px with unchanged access routes`,async t=>{
 const {page,errors}=await fixture(t,{signedOut:true,width});
 const colors=await page.evaluate(()=>({canvas:getComputedStyle(document.querySelector('#publicEntry')).backgroundColor,ink:getComputedStyle(document.querySelector('#publicEntry')).color,button:getComputedStyle(document.querySelector('.public-button')).backgroundColor,title:getComputedStyle(document.querySelector('#publicTitle')).color,overflow:document.documentElement.scrollWidth>innerWidth+1}));
 assert.deepEqual(colors,{canvas:'rgb(245, 246, 239)',ink:'rgb(35, 57, 47)',button:'rgb(40, 91, 69)',title:'rgb(35, 57, 47)',overflow:false});
 assert.ok(await page.locator('.public-entry a[href="./account-access"]').count()>=4);
 assert.equal(await page.locator('.public-entry a[href="./account-access?view=register"]').count(),2);
 assert.deepEqual(errors,[]);
});
for(const width of [375,1280])test(`Home leads with the next learning step at ${width}px; course choice and the pilot note follow`,async t=>{
  const {page,errors}=await fixture(t,{width,selected:true});
  await page.locator('.student-continue').waitFor();
  const layout=await page.evaluate(()=>{
    const next=document.querySelector('#studentNextStep'),cards=document.querySelector('#mySubjects');
    const note=document.querySelector('.student-pilot-note'),panel=document.querySelector('#modePanel'),action=document.querySelector('.student-continue');
    const nav=[...document.querySelectorAll('.amp-mobile-nav')].find(el=>el.getClientRects().length&&getComputedStyle(el).position==='fixed');
    const after=(a,b)=>Boolean(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);
    return {
      nextBeforeCards:after(next,cards),selects:document.querySelectorAll('#multiSubjectHome select').length,noteAfterContent:after(panel,note),
      welcome:document.querySelectorAll('#multiSubjectHome .student-home-welcome').length,
      sectionTitle:next.closest('section')?.querySelector('h2')?.id,
      actionVisible:action.getBoundingClientRect().bottom<=innerHeight-(nav?nav.getBoundingClientRect().height:0),
      note:{bg:getComputedStyle(note).backgroundColor,fg:getComputedStyle(note).color},
    };
  });
  assert.deepEqual(layout,{nextBeforeCards:true,selects:0,noteAfterContent:true,welcome:0,sectionTitle:'studentNextTitle',actionVisible:true,
    note:{bg:'rgb(238, 241, 235)',fg:'rgb(88, 105, 95)'}});
  assert.deepEqual(errors,[]);
});
test('Home without a selection points to the course lists below; Courses opens on the course list',async t=>{
  const {page,errors}=await fixture(t);
  await expect(page.locator('#studentNextStep')).toContainText('ստորև');
  assert.equal(await page.locator('#multiSubjectHome .student-home-welcome').count(),0);
  const courses=await fixture(t,{view:'courses'});
  await courses.page.locator('#mySubjects').waitFor();
  assert.equal(await courses.page.locator('#multiSubjectHome .student-home-welcome').count(),0,'No decorative banner (review C1)');
  await expect(courses.page.locator('[data-student-assignment-activity]')).toBeHidden();
  assert.equal(await courses.page.locator('#multiSubjectHome > :visible').first().getAttribute('id'),'mySubjects');
  assert.deepEqual([...errors,...courses.errors],[]);
});

// Home mockup step 1: greeting by the student's own display name and the unit path,
// both from requests Home already makes (role check; selected-unit dashboard).
test('Home greets the student and shows the selected unit path from the same requests',async t=>{
  const {page,errors}=await fixture(t,{width:390,selected:true,displayName:'Անի Պետրոսյան'});
  await expect(page.locator('.topbar h1')).toHaveText('Բարև, Անի Պետրոսյան');
  const path=page.locator('#studentPath .student-path');
  await expect(path.locator('li')).toHaveCount(3);
  await expect(path.locator('li strong')).toHaveText(['Ախտորոշիչ','Վարժանք','Յուրացման ստուգում']);
  assert.deepEqual(await path.locator('li').evaluateAll(l=>l.map(e=>e.dataset.pathState)),['done','current','locked']);
  await expect(path).toContainText('պատասխանված է 3 / 8');
  assert.equal(await path.textContent().then(t=>/12|75%/.test(t)),false,'No diagnostic score on Home');
  // Order: next step, then path, then the courses; one dashboard read for both.
  assert.ok(await page.evaluate(()=>{const n=document.querySelector('.student-next-section'),p=document.querySelector('#studentPath'),s=document.querySelector('#mySubjects');return n.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING&&p.compareDocumentPosition(s)&Node.DOCUMENT_POSITION_FOLLOWING;}));
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-dashboard'&&!c.body.navigation).length),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
});
test('Home path stays hidden without a selection and greets plainly without a name',async t=>{
  const {page,errors}=await fixture(t,{required:true});
  await expect(page.locator('.topbar h1')).toHaveText('Գլխավոր');
  await expect(page.locator('#studentPath')).toBeEmpty();
  await choose(page);
  await expect(page.locator('#studentPath li')).toHaveCount(3);
  assert.deepEqual(await page.locator('#studentPath li').evaluateAll(l=>l.map(e=>e.dataset.pathState)),['next','locked','locked']);
  assert.deepEqual(errors,[]);
});

for(const width of [390,768,1280]) for(const fontSize of [16,32]) for(const lifecycle of ['review_required_attempt_2','review_required_attempt_3'])
test(`Home directs a ready learner to required review at ${width}px, ${fontSize}px text (${lifecycle})`,async t=>{
  const {page,errors}=await fixture(t,{width,selected:true,active:false,allReady:true,lifecycle});
  await page.evaluate(size=>{document.documentElement.style.fontSize=size+'px';},fontSize);
  const mastery=page.locator('#studentPath li').filter({has:page.getByText('Յուրացման ստուգում',{exact:true})});
  await expect(mastery).toHaveAttribute('data-path-state','locked');
  await expect(mastery).toContainText('Նախ ավարտեք պարտադիր կրկնությունը');
  const next=page.locator('.student-next-section');
  await expect(next).toContainText('Գլխի կրկնություն');
  await expect(next).toContainText('Նախ ավարտեք պարտադիր կրկնությունը');
  const link=next.getByRole('link',{name:'Անցնել կրկնությանը',exact:true});
  await expect(link).toBeVisible();
  const href=new URL(await link.getAttribute('href'),origin);
  assert.equal(href.searchParams.get('enrollment'),id(6));
  assert.equal(href.searchParams.get('release'),id(7));
  assert.equal(href.searchParams.get('unit'),id(8));
  assert.equal(href.searchParams.get('tab'),'course');
  assert.equal(href.searchParams.has('action'),false);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  assert.ok(await link.evaluate(el=>Math.min(el.getBoundingClientRect().width,el.getBoundingClientRect().height)>=44));
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>['start-learning-session','submit-answer','submit-mastery-answer'].includes(c.name))),false);
  assert.deepEqual(errors,[]);
});

// Home mockup step 2: compact course cards (readiness on the selected course only),
// a teacher-feedback card from the read-only combined list, and the desktop layout.
test('Home course cards are compact, keep their hooks and show readiness only for the selected course',async t=>{
  const {page,errors}=await fixture(t,{width:390,selected:true});
  const cards=page.locator('#mySubjects .amp-subject-card');
  await expect(page.locator('.student-course-compact.is-selected')).toHaveCount(1);
  assert.equal(await page.locator('#mySubjects .student-card-art').count(),0,'No large artwork on Home');
  const selected=page.locator('.student-course-compact.is-selected');
  await expect(selected.locator('.student-course-readiness-line')).toContainText('2 / 5');
  assert.equal(await page.locator('.student-course-compact:not(.is-selected) .student-course-readiness-slot:not(:empty)').count(),0);
  // The production acceptance hooks remain: card, unit list behind the summary, unit links.
  const first=cards.first();await first.locator('summary').click();
  await expect(first.locator('.amp-subject-class-list a').first()).toBeVisible();
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-dashboard'&&!c.body.navigation).length),1,'No dashboard read per course');
  // Courses view keeps its full cards.
  const courses=await fixture(t,{view:'courses'});
  assert.ok(await courses.page.locator('#mySubjects .student-card-art').count()>0);
  assert.deepEqual([...errors,...courses.errors],[]);
});
const reply=(page,data)=>page.evaluate(data=>{const original=window.__client.functions.invoke;window.__client.functions.invoke=async(name,args)=>name==='get-student-work'&&args?.body?.action==='activity'?data?{data}:{data:{error:'service_unavailable'},error:{}}:original(name,args);},data);
const activityItem=(n,kind)=>({source:'task',kind,id:id(n),eventId:'task:'+id(n),title:'Synthetic '+n,at:'2026-12-01T08:00:00Z',context:{enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8)}});
const activityData=(counts,items,rest={})=>({version:'assignment-activity-v1',role:'student',supported:true,snapshotAt:'2026-12-01T09:00:00Z',counts,countsComplete:true,complete:true,items,...rest});
test('Home and Courses name teacher news in one line that opens the right My work state',async t=>{
  const cases=[
    [activityData({todo:1,feedback:2},[activityItem(1,'returned'),activityItem(2,'assigned'),activityItem(3,'reviewed')]),'Ուսուցչից՝ 1 վերադարձված · 1 կատարելու · 1 ստուգված աշխատանք','returned',true],
    [activityData({todo:2,feedback:0},[activityItem(1,'assigned'),activityItem(2,'assigned')]),'Ուսուցչից՝ 2 կատարելու աշխատանք','todo',false],
    [activityData({todo:0,feedback:1},[activityItem(1,'reviewed')]),'Ուսուցչից՝ 1 ստուգված աշխատանք','returned',false],
    [activityData({todo:30,feedback:1},[activityItem(1,'returned')],{complete:false,countsComplete:false}),'Ուսուցչից՝ 1+ վերադարձված · 30+ կատարելու աշխատանք','returned',true],
  ];
  for(const view of ['','courses']){
    const {page,errors}=await fixture(t,{width:390,view,selected:!view,combinedWork:true,workItems:true,activity:true});
    const line=page.locator('[data-activity-line]');await expect(line).toHaveText('Ուսուցչից՝ 1 կատարելու աշխատանք');
    for(const [data,text,show,returned] of cases){
      await reply(page,data);await page.clock.install?.().catch(()=>{});
      await page.evaluate(()=>window.dispatchEvent(new CustomEvent('haiedu-course-access',{detail:{accessStatus:'loading',contexts:null}})));
      await page.evaluate(()=>window.dispatchEvent(new CustomEvent('haiedu-course-access',{detail:window.HaiEduCourseAccess})));
      await expect(line).toHaveText(text);
      assert.equal(new URL(await line.getAttribute('href'),page.url()).search,'?view=work&show='+show);
      assert.equal(await line.evaluate(e=>e.hasAttribute('data-returned')),returned);
      assert.ok(await line.evaluate(e=>e.getBoundingClientRect().height)>=44);
    }
    // Home no longer needs a second request for returned work.
    assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='get-student-work'&&c.body.action==='inbox')),false);
    await line.click();await page.locator('.student-work-toolbar').waitFor();
    await expect(page.locator('[data-work-filter="returned"]')).toHaveAttribute('aria-pressed','true');
    assert.deepEqual(errors,[]);
  }
});
test('Home shows no teacher line without news, and a retry when the news cannot be read',async t=>{
  const {page,errors}=await fixture(t,{width:390,selected:true});
  await expect.poll(()=>page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='get-student-work'))).toBe(true);
  await expect(page.locator('[data-student-assignment-activity]')).toBeHidden();
  await reply(page,null);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('haiedu-course-access',{detail:{accessStatus:'loading',contexts:null}})));
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('haiedu-course-access',{detail:window.HaiEduCourseAccess})));
  const retry=page.getByTestId('assignment-activity-refresh');await expect(retry).toBeVisible();
  await expect(page.locator('[data-activity-line]')).toBeHidden();
  await reply(page,activityData({todo:1,feedback:0},[activityItem(1,'assigned')]));await retry.click();
  await expect(page.locator('[data-activity-line]')).toContainText('1 կատարելու');await expect(retry).toBeHidden();
  assert.deepEqual(errors,[]);
});
test('Home desktop places the path beside the next step, then teacher news, then the courses',async t=>{
  const {page,errors}=await fixture(t,{width:1280,selected:true,activity:true});
  await page.locator('#studentPath li').first().waitFor();await page.locator('[data-activity-line]').waitFor();
  // One read for all blocks: the page settles for a few frames after a resize, so
  // separate reads can mix positions from before and after it moves.
  const boxes=(...list)=>page.evaluate(list=>list.map(s=>{const {x,y,width,height}=document.querySelector(s).getBoundingClientRect();return {x,y,width,height};}),list);
  const [next,path,courses,line]=await boxes('.student-next-section','#studentPath','#mySubjects','[data-activity-line]');
  assert.ok(path.x>next.x+next.width-1,'Path is right of the next step');
  assert.ok(line.y>=Math.max(next.y+next.height,path.y+path.height)-1&&courses.y>=line.y+line.height-1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // Phone keeps one column.
  await page.setViewportSize({width:390,height:900});
  const [n2,l2,p2]=await boxes('.student-next-section','[data-activity-line]','#studentPath');
  assert.ok(l2.y>=n2.y+n2.height-1&&p2.y>=l2.y+l2.height-1,'News, then the path, below the next step on a phone');
  assert.deepEqual(errors,[]);
});
test('Home follows the last opened unit, also after Back, and opens the unit list only when nothing is chosen',async t=>{
  const {page,errors}=await fixture(t,{selected:true});await page.locator('.student-continue').waitFor();
  assert.equal(await page.locator('.student-unit-links[open]').count(),0);
  const physics=page.locator('#mySubjects .amp-subject-card').filter({hasText:'Ֆիզիկա'});
  await physics.locator('summary').click();await physics.locator(`a[href*="unit=${id(5)}"][href*="release=${id(20)}"]`).last().click();
  await page.waitForURL('**/course.html?**');await page.goBack();await page.locator('.student-continue').waitFor();
  await expect.poll(()=>shownUnit(page)).toBe([id(1),id(20),id(5)].join(':'));
  await expect(page.locator('.student-continue')).toHaveAttribute('href',new RegExp('release='+id(20)));
  await expect(page.locator('.student-course-compact.is-selected')).toContainText('Ֆիզիկա');
  assert.deepEqual(errors,[]);
});


// Phase 2a (7 November review): the next step names the concrete step, stays an entry
// link (Home never starts an attempt, 16.5B.1), is the one hero card, and shows its
// context once; readiness appears in the path and the selected course card only.
test('Home next step names the concrete step and links without starting an attempt',async t=>{
  for (const [options,title,action] of [
    [{required:true},'Սկսեք ախտորոշիչից','Անցնել ախտորոշիչին'],
    [{active:false},'Շարունակեք վարժանքով','Անցնել վարժանքին'],
    [{active:false,lifecycle:'mastery_retry_1_ready'},'Կարող եք անցնել յուրացման ստուգմանը','Անցնել ստուգմանը'],
    [{},'Շարունակեք այնտեղից, որտեղ կանգ եք առել','Շարունակել'],
  ]) {
    const {page,errors}=await fixture(t,{width:390,selected:true,...options});
    const card=page.locator('#studentNextStep .student-next');
    await expect(card.locator('h3')).toHaveText(title);
    await expect(card.locator('.student-continue')).toHaveText(action);
    const href=new URL(await card.locator('.student-continue').getAttribute('href'),page.url());
    if (title!=='Շարունակեք այնտեղից, որտեղ կանգ եք առել') {
      assert.equal(href.searchParams.has('action'),false,title+': entry link only');
      assert.equal(href.searchParams.get('tab'),'course');
    }
    assert.equal(await card.locator('.student-context').evaluate(e=>e.innerText.includes('\n')),false,'One context line');
    const bar=card.locator('.course-session-bar');await expect(bar).toHaveCount(options.required||options.active===false?0:1);
    if(await bar.count()){assert.equal(await bar.getAttribute('aria-hidden'),'true');assert.equal(await bar.locator('span').evaluate(e=>e.style.width),'38%','3 of 8 answered');}
    assert.equal(await page.locator('.student-readiness-ring').count(),0,'No readiness ring (shown in the path)');
    assert.equal(await card.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(230, 240, 230)','Hero card');
    assert.deepEqual(errors,[]);
  }
});
test('Home and Courses put the join link after the course list; cards show the course illustration',async t=>{
  for (const view of ['','courses']) {
    const {page,errors}=await fixture(t,{width:390,view,selected:view===''});
    const list=page.locator('#mySubjects');await list.waitFor();
    assert.equal(await list.locator('.amp-subjects-heading a').count(),0,'No link inside the heading row');
    const hint=list.locator('.student-join-hint a');
    await expect(hint).toHaveAttribute('href','./join.html');
    assert.ok(await page.evaluate(()=>Boolean(document.querySelector('#mySubjects .amp-subject-grid').compareDocumentPosition(document.querySelector('.student-join-hint'))&Node.DOCUMENT_POSITION_FOLLOWING)));
    if (view==='') assert.ok(await page.locator('.student-course-compact .student-course-mark svg').count()>0);
    else {
      const card=page.locator('#mySubjects .amp-subject-card').first();
      const [art,title]=await Promise.all([card.locator('.student-card-art').boundingBox(),card.locator('h3').boundingBox()]);
      assert.ok(title.x>art.x+art.width-1,'Artwork beside the title on a phone');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
  }
});

// 16.5B review B7: Home reopens on the unit this account last opened.
const remember=(page,record)=>page.evaluate(r=>localStorage.setItem('haiedu.lastLearningSelection',JSON.stringify(r)),record);
const dashboardReads=page=>page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-dashboard'&&!c.body.navigation).map(c=>c.body));
test('Home reopens on the unit this account last chose, with one dashboard read and no start',async t=>{
  const {page,errors}=await fixture(t);
  await choose(page,1,5,20);await page.locator('.student-continue').waitFor();
  assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('haiedu.lastLearningSelection'))),{userId:id(90),enrollmentId:id(1),curriculumReleaseId:id(20),unitId:id(5)});
  await page.goto(origin+'/index.html');await page.locator('.student-continue').waitFor();
  assert.equal(await shownUnit(page),id(1)+':'+id(20)+':'+id(5));
  assert.deepEqual(await dashboardReads(page),[{enrollmentId:id(1),curriculumReleaseId:id(20),unitId:id(5)}]);
  const url=new URL(page.url());assert.equal(url.searchParams.get('unit'),id(5));assert.equal(url.searchParams.has('action'),false);
  assert.match(await page.locator('#mySubjects .amp-subject-card.is-selected').innerText(),/Ֆիզիկա/);
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='start-learning-session')),false);
  assert.deepEqual(errors,[]);
});
test('Home ignores a remembered unit from another account, a revoked unit or broken storage',async t=>{
  const {page,errors}=await fixture(t);
  for(const record of [{userId:id(91),enrollmentId:id(1),curriculumReleaseId:id(20),unitId:id(5)},{userId:id(90),enrollmentId:id(1),curriculumReleaseId:id(20),unitId:id(99)},'{broken']){
    await page.evaluate(r=>localStorage.setItem('haiedu.lastLearningSelection',typeof r==='string'?r:JSON.stringify(r)),record);
    await page.goto(origin+'/index.html');await page.locator('.amp-subject-card').first().waitFor();
    await page.getByText('Ո՞ր բաժնից շարունակենք',{exact:true}).waitFor();
    assert.equal(await shownUnit(page),'::');
    assert.deepEqual(await dashboardReads(page),[]);
  }
  assert.deepEqual(errors,[]);
});
test('an explicit link selection wins over the remembered unit and becomes the new one',async t=>{
  const {page,errors}=await fixture(t);
  await remember(page,{userId:id(90),enrollmentId:id(1),curriculumReleaseId:id(20),unitId:id(5)});
  const params=new URLSearchParams({enrollment:id(6),release:id(7),unit:id(8)});
  await page.goto(origin+'/index.html?'+params);await page.locator('.student-continue').waitFor();
  assert.equal(await shownUnit(page),id(6)+':'+id(7)+':'+id(8));
  assert.deepEqual(await dashboardReads(page),[{enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8)}]);
  assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('haiedu.lastLearningSelection'))).unitId,id(8));
  assert.deepEqual(errors,[]);
});
test('Courses and My work do not apply the remembered unit; signing out forgets it',async t=>{
  const {page,errors}=await fixture(t,{view:'courses'});
  await remember(page,{userId:id(90),enrollmentId:id(1),curriculumReleaseId:id(20),unitId:id(5)});
  await page.goto(origin+'/index.html?view=courses');await page.locator('.amp-subject-card').first().waitFor();
  assert.equal(new URL(page.url()).searchParams.has('unit'),false);
  assert.deepEqual(await dashboardReads(page),[]);
  await page.evaluate(()=>window.__client.auth.signOut());
  await page.waitForFunction(()=>localStorage.getItem('haiedu.lastLearningSelection')===null);
  assert.deepEqual(errors,[]);
});

// 16.5B review, Phase 2d: My work is shorter on phones and keeps every production hook.
test('My work on a phone: readable state labels with counts, filter beside refresh, no gap under the heading',async t=>{
  const {page,errors}=await fixture(t,{view:'work',width:390,workItems:true,combinedWork:true});
  const filters=page.locator('.student-work-filter [data-work-filter]');await expect(filters.first().locator('[data-work-count]')).toHaveText(' · 4');
  await expect(filters).toHaveText(['Կատարելու · 4','Ներկայացված · 2','Ուսուցչի արձագանքը · 2']);
  const boxes=await filters.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  assert.ok(boxes.every((box,index)=>!index||box.top>=boxes[index-1].bottom-1||box.left>=boxes[index-1].right-1),'State controls reflow in reading order without overlap');
  const [label,count]=await Promise.all([filters.nth(1).locator('span').first().boundingBox(),filters.nth(1).locator('[data-work-count]').boundingBox()]);
  assert.ok(count.y>=label.y+label.height-1,'count sits under its label');
  const [course,refresh]=await Promise.all([page.locator('.student-work-course').boundingBox(),page.locator('.student-work-refresh').boundingBox()]);
  assert.ok(Math.abs((course.y+course.height)-(refresh.y+refresh.height))<4&&refresh.x>course.x+course.width-1,JSON.stringify({course,refresh}));
  // The three states share one row and the first piece of work follows the toolbar at once.
  assert.ok(boxes.every(box=>Math.abs(box.top-boxes[0].top)<2),JSON.stringify(boxes.map(b=>b.top)));
  await expect(page.locator('#studentWorkListTitle')).toHaveText('Ուսուցչից ստացած աշխատանքներ');
  const [toolbar,item]=await Promise.all([page.locator('.student-work-toolbar').boundingBox(),page.locator('.student-work-item').first().boundingBox()]);
  assert.ok(item.y-(toolbar.y+toolbar.height)<=40,`gap ${item.y-(toolbar.y+toolbar.height)}`);
  assert.equal(await page.locator('[data-work-message]').getAttribute('role'),'status');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
});
test('My work course cards are compact and keep the writing hooks used by production acceptance',async t=>{
  const {page,errors}=await fixture(t,{view:'work',width:390,selected:true});
  await page.getByTestId('work-writing').locator(':scope > summary').click();
  const card=page.locator('#mySubjects .amp-subject-card').filter({has:page.locator(`a[href*="enrollment=${id(6)}"]`)});
  await expect(card).toHaveCount(1);
  assert.equal(await page.locator('#mySubjects .student-card-art').count(),0);
  {const h=(await card.boundingBox()).height;assert.ok(h<=275,'compact card '+h);}
  const primary=card.locator(':scope > a.button-link');await expect(primary).toHaveText('Բացել գրավոր աշխատանքները');
  assert.match(await primary.getAttribute('href'),/tab=writing/);assert.doesNotMatch(await primary.getAttribute('href'),/action=/);
  await card.locator('.student-unit-links summary').click();
  const unit=card.locator(`.student-unit-links a[href*="enrollment=${id(6)}"][href*="release=${id(7)}"][href*="unit=${id(8)}"][href*="tab=writing"]`);
  await expect(unit).toBeVisible();
  const [head,link]=await Promise.all([card.locator('.student-writing-head').boundingBox(),primary.boundingBox()]);
  assert.ok(link.width>=head.width-1,'writing link spans the card');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
});

// 16.5B review, Phase 3 — navigation shell.
test('phone menu: one row with the icon above each short name stays fixed and small',async t=>{
  const {mobileNavigationLayout}=await import('../../scripts/mobile-navigation-layout.mjs');
  const {page,errors}=await fixture(t,{width:390});
  for(const [width,height] of [[390,844],[390,667],[360,640],[320,568]]){
    await page.setViewportSize({width,height});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    const nav=await page.locator('.amp-mobile-nav').evaluate(el=>({layout:el.dataset.layout,inline:el.dataset.inline,position:getComputedStyle(el).position,height:el.getBoundingClientRect().height,
      links:[...el.querySelectorAll('a')].map(a=>{const i=a.firstElementChild.getBoundingClientRect(),l=a.lastElementChild.getBoundingClientRect();return {top:Math.round(a.getBoundingClientRect().top),iconAbove:i.bottom<=l.top+1,fits:l.width<=a.clientWidth,font:parseFloat(getComputedStyle(a).fontSize),h:a.getBoundingClientRect().height};})}));
    assert.equal(nav.layout,'fixed',`${width}x${height}`);assert.equal(nav.position,'fixed');assert.equal(nav.inline,'false');
    assert.equal(new Set(nav.links.map(l=>l.top)).size,1,'One row');
    assert.ok(nav.height<=76,`${width}x${height}: ${nav.height}`);
    assert.ok(nav.links.every(l=>l.iconAbove&&l.fits&&l.font>=12&&l.h>=44),JSON.stringify(nav.links));
    assert.deepEqual((await page.evaluate(mobileNavigationLayout)).errors,[],`${width}x${height}`);
  }
  assert.deepEqual(errors,[]);
});
test('signed-in Home, Courses and My work drop the generic tagline under the title',async t=>{
  for(const view of ['','courses','work']){
    const {page,errors}=await fixture(t,{view,width:390});
    await expect(page.locator('main.shell > .topbar h1')).not.toHaveText('');
    assert.equal(await page.locator('main.shell > .topbar p.subtle').isVisible(),false);
    assert.equal((await page.locator('main.shell > .topbar').innerText()).includes('քայլ առ քայլ'),false);
    assert.deepEqual(errors,[]);
  }
});
test('desktop header does not repeat sign-out and account; the sidebar keeps both on one line each',async t=>{
  for(const width of [1101,1280]){
    const {page,errors}=await fixture(t,{width});
    assert.equal(await page.locator('main.shell > .topbar #signOutBtn').isVisible(),false);
    assert.equal(await page.locator('main.shell > .topbar .student-account-link').isVisible(),false);
    await expect(page.locator('.amp-side-nav [data-student-signout]')).toBeVisible();
    await expect(page.locator('.amp-side-nav a[href*="privacy"]').first()).toBeVisible();
    const heights=await page.locator('.amp-side-nav .amp-nav-link').evaluateAll(es=>es.map(e=>Math.round(e.getBoundingClientRect().height)));
    assert.equal(heights.length,4);assert.equal(new Set(heights).size,1,`${width}: ${heights}`);
    assert.deepEqual(errors,[]);
  }
});
test('tablet header keeps sign-out and account on the title row',async t=>{
  const {page,errors}=await fixture(t,{width:768});
  const [title,actions,bar]=await Promise.all([page.locator('main.shell > .topbar h1').boundingBox(),page.locator('main.shell > .topbar > .row').boundingBox(),page.locator('main.shell > .topbar').boundingBox()]);
  assert.ok(actions.y<title.y+title.height&&actions.x>title.x+title.width-1,JSON.stringify({title,actions}));
  assert.ok(bar.height<=110,`header ${bar.height}`);
  await expect(page.locator('main.shell > .topbar #signOutBtn')).toBeVisible();
  assert.deepEqual(errors,[]);
});

// 16.5B review, Phase 5 (D1, D3): one size per heading level, four corner sizes, three weights.
const studentScale=()=>(()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};const all=s=>[...document.querySelectorAll(s)].filter(vis);
const sizes=s=>[...new Set(all(s).map(e=>getComputedStyle(e).fontSize))];
const radii=[...new Set([...document.querySelectorAll('body *')].filter(vis).map(e=>getComputedStyle(e).borderTopLeftRadius).filter(r=>r!=='0px'))];
const weights=[...new Set([...document.querySelectorAll('body *')].filter(e=>vis(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>getComputedStyle(e).fontWeight))];
return {h1:sizes('main.shell > .topbar h1'),h2:sizes(':is(#multiSubjectHome,#courseContent,#learningPlayer) h2:not(.course-history-section > h2):not(#studentPathTitle,#studentFeedbackTitle)'),
 card:sizes(':is(#multiSubjectHome,#courseContent,#learningPlayer) h3, #studentPathTitle, #studentFeedbackTitle'),radii,weights};})();
const allowedRadii=['8px','12px','16px','999px'];
test('student Home, Courses and My work use one size per heading level, four corner sizes and three weights',async t=>{
  for(const [width,title,section] of [[390,'24px','20px'],[1280,'28px','22px']])for(const opts of [{selected:true,workItems:true,combinedWork:true},{view:'courses'},{view:'work',workItems:true,combinedWork:true}]){
    const {page,errors}=await fixture(t,{width,...opts});
    const s=await page.evaluate(studentScale),label=width+' '+JSON.stringify(opts);
    assert.deepEqual(s.h1,[title],label);assert.deepEqual(s.h2,[section],label);assert.ok(s.card.every(size=>size==='18px'),label+' '+s.card);
    assert.deepEqual(s.radii.filter(r=>!allowedRadii.includes(r)),[],label);
    assert.deepEqual(s.weights.filter(w=>!['400','600','700'].includes(w)),[],label);
    assert.deepEqual(errors,[]);
  }
});

for(const width of [390,1280])for(const scale of [100,200])test(`Home names the recognized earlier starting result at ${width}px/${scale}% without scores or learning writes`,async t=>{
 const dashboardState={baseline:{id:id(95),curriculumReleaseId:id(96),correct:12,answered:16,percent:75},baselineRecognition:{mappingId:id(93),compatibilityVersionId:id(94),sourceSessionId:id(95),sourceReleaseId:id(96),targetReleaseId:id(7),sourceEnrollmentId:id(6),targetEnrollmentId:id(6),scope:'baseline_prerequisite_only',carriesMastery:false}};
 const {page,errors}=await fixture(t,{width,selected:true,active:false,dashboardState});
 await expect(page.locator('.student-path li').first()).toContainText('Նախորդ ծրագրի արդյունքը ճանաչված է');
 await page.evaluate(async scale=>{document.documentElement.style.fontSize=scale+'%';await document.fonts.ready;},scale);
 await expect(page.locator('.student-path li').first()).toHaveAttribute('data-path-state','done');
 await expect(page.locator('.student-path li').first()).toContainText('Նոր գնահատում չի կատարվել');
 assert.doesNotMatch(await page.locator('.student-path').innerText(),/75%|12\/16|76000000/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>['start-learning-session','submit-answer'].includes(c.name))),false);
 assert.deepEqual(errors,[]);
});

test('Home does not recognize foreign enrollment provenance or suggest repeating the diagnostic',async t=>{
 const dashboardState={baseline:{id:id(95),curriculumReleaseId:id(96),correct:12,answered:16,percent:75},baselineRecognition:{mappingId:id(93),compatibilityVersionId:id(94),sourceSessionId:id(95),sourceReleaseId:id(96),targetReleaseId:id(7),sourceEnrollmentId:id(99),targetEnrollmentId:id(6),scope:'baseline_prerequisite_only',carriesMastery:false}};
 const {page,errors}=await fixture(t,{width:390,selected:true,active:false,dashboardState});
 await expect(page.locator('.student-path li').first()).toHaveAttribute('data-path-state','unavailable');
 await expect(page.locator('.student-path li').first()).toContainText('Թարմացրեք էջը');
 assert.doesNotMatch(await page.locator('.student-path li').first().innerText(),/ճանաչված|75%|76000000/);
 assert.deepEqual(errors,[]);
});

test('work keeps activity off the in-flight student inbox request',async t=>{
  const {page,errors}=await fixture(t,{view:'work',selected:true,combinedWork:true,holdWorkInbox:true,activity:true});
  await page.waitForFunction(()=>window.__homeFixture.pending.length===1);
  const reads=()=>page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-work').map(c=>c.body.action));
  assert.deepEqual(await reads(),['inbox']);
  await page.evaluate(()=>window.__homeFixture.release());
  await expect.poll(reads).toEqual(['inbox','activity']);
  await expect(page.locator('[data-activity-counts]')).toContainText('Կատարելու՝ 1');
  assert.deepEqual(errors,[]);
});

// December 2026: Home's next step opens the course page, whose first card is the same step.
test('Home next step lands on the same next step of the course page',async t=>{
  for(const [options,mode] of [[{required:true},'diagnostic'],[{active:false},'practice'],[{active:false,lifecycle:'mastery_retry_1_ready'},'mastery_check'],[{active:false,allReady:true,lifecycle:'review_required_attempt_2'},'chapter_review']]){
    const {page,errors}=await fixture(t,{width:390,height:844,selected:true,...options});
    await page.locator('.student-continue').click();
    const next=page.getByTestId('course-next-step');await expect(next).toHaveAttribute('data-next-step',mode);
    assert.ok(await page.getByTestId('open-'+mode).evaluate(e=>e.getBoundingClientRect().bottom<=document.querySelector('.amp-mobile-nav').getBoundingClientRect().top),mode+': the button is on the first screen');
    assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>c.name==='start-learning-session')),false);
    assert.deepEqual(errors,[]);
  }
});

test('a pupil the school has placed, but no teacher has added, is told their class instead of only being asked for a code',async t=>{
  const place={schoolName:'Դպրոց Մեկ',yearLabel:'2026–2027',gradeNumber:8,gradeLabelHy:'8-րդ դասարան',classLabel:'Ա'};
  for(const gradeReady of [false,true]){
    const {page,errors}=await fixture(t,{empty:true,schoolPlace:{...place,gradeReady}});
    await page.getByText('Ձեր դասարանը՝ Դպրոց Մեկ · 8Ա',{exact:true}).waitFor();
    await page.getByText(gradeReady?/Ձեր ուսուցիչները դեռ չեն ավելացրել/:/առարկաները հարթակում դեռ պատրաստ չեն/).waitFor();
    // With no published subject there is no class to join, so the large button stays away.
    assert.equal(await page.locator('#multiSubjectHome').getByRole('link',{name:'Միանալ դասարանին'}).count(),gradeReady?1:0);
    if(process.env.HAIEDU_SHOTS)await page.screenshot({path:process.env.HAIEDU_SHOTS+'/student-'+(gradeReady?'waiting':'notready')+'.png'});
    assert.deepEqual(errors,[]);
  }
});

for(const view of ['','courses'])for(const [width,scale] of [[390,200],[320,200]])test(`${view||'home'} course cards and title keep whole words at ${width}px with ${scale}% text`,async t=>{
  const {page,errors}=await fixture(t,{width,view});
  await page.locator('#mySubjects .amp-subject-card').first().waitFor();await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(scale=>{document.documentElement.style.fontSize=scale+'%';},scale);
  const result=await page.evaluate(()=>{
    const bodies=[...document.querySelectorAll('#mySubjects .amp-subject-card h3')].filter(e=>e.getClientRects().length),split=[];
    for(const e of [...bodies,document.querySelector('main.shell>.topbar h1')]){const walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
      while(walk.nextNode())for(const m of walk.currentNode.data.matchAll(/\p{L}+/gu)){const r=document.createRange();r.setStart(walk.currentNode,m.index);r.setEnd(walk.currentNode,m.index+m[0].length);
        const holder=walk.currentNode.parentElement,style=getComputedStyle(holder),pen=document.createElement('canvas').getContext('2d');pen.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        // Only a word wider than its whole line may break.
        const fits=pen.measureText(m[0]).width<=(holder.closest('tr,h1,h3')??holder).clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
        if(fits&&new Set([...r.getClientRects()].filter(x=>x.width).map(x=>Math.round(x.top))).size>1)split.push(m[0]);}}
    return {cards:bodies.length,narrowest:Math.min(...bodies.map(e=>e.getBoundingClientRect().width)),split,overflow:document.documentElement.scrollWidth-innerWidth};
  });
  assert.ok(result.cards>0);assert.deepEqual(result.split,[],JSON.stringify(result));assert.ok(result.narrowest>150,JSON.stringify(result));assert.ok(result.overflow<=1);assert.deepEqual(errors,[]);
});
