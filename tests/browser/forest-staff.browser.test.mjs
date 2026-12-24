import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';
import {openTeacherClassLegacyWorkflows} from '../../scripts/teacher-class-qa.mjs';
import {checkNavigation} from '../fixtures/navigation-readability.mjs';
import {keyboardSkipAcceptance} from '../fixtures/keyboard-acceptance.mjs';
import {teacherHomeReadability} from '../fixtures/teacher-home-readability.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture as teacherFixture} from '../fixtures/teacher-performance-browser.mjs';
let browser;
before(async()=>browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})}));
after(async()=>browser?.close());

async function pageFixture(t,file,{gate,master=false}={}) {
  const context=await browser.newContext({viewport:{width:1280,height:960},serviceWorkers:'block'});
  t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(5000);
  const errors=[],remote=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>{window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session:null}})}};});
  await context.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!=='https://forest.test'){remote.push(u.href);return route.abort();}
    const name=u.pathname;
    try {
      // Staff page tests exercise native layout and the real role shell, with
      // authorization outcomes simulated. They do not claim signed-in acceptance.
      const blocked=gate&&/\.m?js$/.test(name)&&!['/role-layout.js','/ux.js','/config.js','/account-signout.mjs','/navigation-focus.mjs','/text-safety.mjs','/interface-locale.mjs','/locale.hy.mjs','/runtime-locale.hy.mjs','/common-copy.hy.mjs','/shared-chrome.hy.mjs','/static-interface.hy.mjs','/ux-copy.hy.mjs','/interface-errors.hy.mjs','/admin-shared-copy.hy.mjs'].includes(name);
      const body=blocked?'':await readFile(name==='/role-layout.js'&&process.env.CHROME_ROLE_BASELINE_SOURCE?process.env.CHROME_ROLE_BASELINE_SOURCE:new URL('../../web'+name,import.meta.url));
      return route.fulfill({body,contentType:name.endsWith('.html')?'text/html':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});
    }catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto('https://forest.test/'+file);
  if(gate) {
    await page.evaluate(({gate,master})=>{
      document.getElementById(gate).classList.remove('hidden');
      if(master)document.getElementById('overviewPanel').classList.add('hidden');
      const button=document.getElementById('signOutBtn');
      if(button){button.classList.remove('hidden');window.__signouts=0;button.addEventListener('click',()=>window.__signouts++);}
    },{gate,master});
    await expect(page.locator('.hm-role-sidebar:not(.hm-role-sidebar-loading)')).toBeVisible();
  }
  return {page,errors,remote};
}
async function snapshot(page,name) {
  const dir=process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR;
  if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:`${dir}/forest-${name}.png`,fullPage:true});}
}
async function noPageOverflow(page,label) {
  const m=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,
    outside:[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0&&!e.closest('.table-wrap,.hm-role-nav')).slice(0,8).map(e=>({tag:e.tagName,id:e.id,class:e.className,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width}))}));
  assert.ok(m.scroll<=m.width+1,`${label}: ${JSON.stringify(m)}`);
}

test('teacher writing breadcrumb follows direct view, repeated view events and Back/Forward without duplicate navigation',async t=>{
 const {page,errors}=await pageFixture(t,'teacher.html?view=assign-writing',{gate:'dashboardPanel'});
 const check=async label=>{
  await expect(page.locator('.hm-role-nav [aria-current="page"]')).toHaveText(label);
  await expect(page.locator('.hm-role-breadcrumb [aria-current="page"]')).toHaveText(label);
  assert.equal(await page.locator('.hm-role-breadcrumb').count(),1);
 };
 await check('Առաջադրանքներ');
 for(const view of ['review','assign-writing','assign-writing']){
  await page.evaluate(view=>{const u=new URL(location.href);u.searchParams.set('view',view);u.searchParams.set('assignment','exact-assignment');u.searchParams.set('unit','exact-unit');history.pushState({},'',u);window.dispatchEvent(new CustomEvent('haiedu:teacher-view'));},view);
  await check(view==='review'?'Ստուգում':'Առաջադրանքներ');
 }
 await page.goBack();await check('Առաջադրանքներ');
 await page.goBack();await check('Ստուգում');
 await page.goForward();await check('Առաջադրանքներ');
 assert.match(page.url(),/assignment=exact-assignment/);assert.match(page.url(),/unit=exact-unit/);
 assert.deepEqual(errors,[]);
});

const pages=[
  ['teacher.html','dashboardPanel'],['school-admin.html','overviewPanel'],['school-teacher.html','teacherDetailPanel'],
  ['admin.html','console'],['admin-security.html','securityConsole'],
  ...['content','content-review','content-bank','content-item','content-curriculum','content-evidence','content-materials','content-misconceptions'].map(n=>[n+'.html','console']),
  ['content-guides.html','guideConsole'],
];
for(const [file,gate] of pages)test(`Forest staff ${file}: role layout, compact account/logout, text enlargement and keyboard`,async t=>{
  const {page,errors,remote}=await pageFixture(t,file,{gate});
  await keyboardSkipAcceptance(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  const navigationRows=[];
  const widths=['teacher.html','school-admin.html','admin.html','content-review.html'].includes(file)?[1280,960,768,390,360]:[1280,768,360];
  for(const width of widths) {
    await page.setViewportSize({width,height:960});
    for(const scale of [100,200]) {
      await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);
      const more=page.getByTestId("teacher-nav-more");
      if(file==='teacher.html'){
        // setViewportSize resolves before the browser necessarily delivers resize.
        // Inspect the intended layout, not desktop links that the pending compact
        // transition is about to hide. Native transition focus has its own tests.
        const shell=page.locator('.hm-teacher-navigation');
        const compact=width<900*scale/100,reflow=width<384*scale/100;
        if(compact)await expect(shell).toHaveClass(/hm-teacher-compact/);
        else await expect(shell).not.toHaveClass(/hm-teacher-compact/);
        if(reflow)await expect(shell).toHaveClass(/hm-teacher-reflow/);
        else await expect(shell).not.toHaveClass(/hm-teacher-reflow/);
        if(compact&&await more.getAttribute("aria-expanded")==='false')await more.click();
      }
      await noPageOverflow(page,`${file}/${width}/${scale}`);
      const navigation=await checkNavigation(page);
      assert.deepEqual(navigation.errors,[],`${file}/${width}/${scale}: full keyboard-readable navigation`);
      // The school menu keeps four destinations and the account link on phones;
      // the account page holds Sign out there.
      const compactSchool=file.startsWith('school-')&&width<=1100;
      assert.ok(navigation.links.length>=(compactSchool?5:6),'the role menu and account/logout controls must remain present');
      navigationRows.push({page:file,width,textScale:scale,controls:navigation.links,keyboard:true,fullWords:true,scope:'actual page/shared role shell; simulated authorization, not authenticated production acceptance'});
      if(scale===200&&['teacher.html','school-admin.html','admin.html','content-review.html'].includes(file)&&[1280,360].includes(width)){
        await page.evaluate(()=>window.scrollTo(0,0));
        const dir=process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR;
        if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:`${dir}/navigation-${file.replace('.html','')}-${width}-200.png`});}
      }
      if(file==='teacher.html'){
        assert.deepEqual(await page.evaluate(teacherHomeReadability),[],`${file}/${width}/${scale}: readable Home`);
        if(scale===200&&width!==768){await page.evaluate(()=>window.scrollTo(0,0));await snapshot(page,`teacher-large-${width}`);}
      }
      const account=page.locator('.hm-role-foot a[href="./privacy.html"]');
      await expect(account).toBeVisible();await account.focus();
      assert.equal(await account.evaluate(e=>e===document.activeElement),true);
      assert.ok(await account.evaluate(e=>e.getBoundingClientRect().height>=44));
      const signout=page.locator('.hm-role-foot .hm-sidebar-signout');
      if(compactSchool)await expect(signout).toBeHidden();
      else await expect(signout).toBeVisible();
      if(!compactSchool)assert.ok(await signout.evaluate(e=>e.getBoundingClientRect().height>=44));
      assert.equal(await page.locator('body[data-haiedu-student]').count(),0);
      assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(245, 246, 239)');
    }
    await page.evaluate(()=>document.documentElement.style.fontSize='100%');
    if(['teacher.html','school-admin.html','admin.html','content-review.html'].includes(file)&&width!==768)await snapshot(page,`${file.replace('.html','')}-${width}`);
  }
  const more=page.getByTestId("teacher-nav-more");
  if(file==='teacher.html'&&await more.isVisible()&&await more.getAttribute("aria-expanded")==='false')await more.click();
  if(file.startsWith('school-'))await page.setViewportSize({width:1280,height:960});
  await page.locator('.hm-role-foot .hm-sidebar-signout').click();
  assert.equal(await page.evaluate(()=>window.__signouts),1,'the shared logout delegates once to the existing authorized controller');
  await page.evaluate(gate=>{document.getElementById(gate).classList.add('hidden');document.getElementById('authPanel')?.classList.remove('hidden');document.getElementById('signedOut')?.classList.remove('hidden');document.getElementById('denied')?.classList.remove('hidden');},gate);
  await expect(page.locator('.hm-role-breadcrumb')).toHaveCount(0);
  // School pages expose denied rather than authPanel/signedOut; model that
  // actual terminal surface instead of mistaking their pending skeleton for a menu.
  await expect(page.locator('.hm-role-sidebar')).toHaveCount(0);
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){const {writeFile}=await import('node:fs/promises');await writeFile(`${process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR}/navigation-${file.replace('.html','')}.json`,JSON.stringify(navigationRows,null,2)+'\n');}
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
});

test('school administration switches to master presentation without inheriting school navigation',async t=>{
  const {page,errors}=await pageFixture(t,'school-admin.html',{gate:'masterPanel',master:true});
  assert.equal(await page.locator('.hm-role-sidebar').getAttribute('data-workspace'),'Հարթակի ադմին');
  for(const width of [1280,360])for(const scale of [100,200]){await page.setViewportSize({width,height:960});await page.evaluate(s=>document.documentElement.style.fontSize=s+'%',scale);assert.deepEqual((await checkNavigation(page)).errors,[],`school/master ${width}/${scale}`);}
  await expect(page.locator('.hm-role-nav a[href="./admin.html#accountsSection"]')).toBeVisible();
  assert.deepEqual(errors,[]);
});

test('real teacher Home → Classes → Review retains lazy requests, exact context and Forest controls',async t=>{
  const {page,errors}=await teacherFixture(browser,t);
  const nav=view=>openTeacherNavigation(page,view);
  assert.equal(await page.locator('.hm-role-nav [aria-current="page"]').count(),1,'an external library destination must not inherit the Home selection');
  await expect(page.locator('.hm-role-foot a[href="./teacher-workspace-preview.html"]')).toHaveCount(0);
  await expect(page.getByTestId('teacher-nav-review')).toHaveAttribute('href','./teacher.html?view=review&queue=course');
  await nav('classes');
  const card=page.locator('#classList .teacher-class-button').first();
  assert.equal(await card.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)','class selection cards must not inherit the primary action fill');
  await card.click();
  await expect(page.locator('.hm-role-breadcrumb')).toContainText('Ընտրված դասարան');
  assert.equal(await page.evaluate(()=>window.__teacherFixture.calls.filter(c=>c.fn==='manage-written-work').length),0);
  await openTeacherClassLegacyWorkflows(page,{timeout:5000});
  await page.locator('#teacherOpenWrittenWork').click();
  await expect(page.locator('[data-writing-filter]')).toBeVisible();
  assert.equal(await page.evaluate(()=>window.__teacherFixture.calls.filter(c=>c.fn==='manage-written-work').length),1);
  await noPageOverflow(page,'real teacher review');await snapshot(page,'teacher-class-review-1280');
  await nav('classes');await nav('home');
  assert.equal(await page.locator('.hm-role-breadcrumb').count(),1);
  assert.deepEqual(errors,[]);
});

test('teacher preview Home → Classes → Review is interactive, local and resets after reload',async t=>{
  const {page,errors,remote}=await pageFixture(t,'teacher-workspace-preview.html');
  await page.keyboard.press('Tab');await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');await expect(page.locator('#previewMain')).toBeFocused();
  await expect(page.locator('.preview-notice')).toContainText('հորինված տվյալներ');
  await snapshot(page,'preview-home-1280');
  await page.locator('[data-preview-view="classes"]').click();
  await expect(page.locator('[data-preview-view="classes"]')).toHaveAttribute('aria-current','page');
  await expect(page.locator('.preview-class-card')).toHaveCount(3);
  assert.deepEqual(await page.locator('[data-subject-art]').evaluateAll(es=>es.map(e=>e.dataset.subjectArt)),['english','physics','mathematics']);
  await page.locator('[data-preview-class="english"]').click();
  await expect(page.locator('[data-preview-item]')).toHaveCount(2);
  await snapshot(page,'preview-review-1280');
  await page.locator('#previewFeedback').fill('Հստակ օրինակ է։ Փորձեք ավելացնել հիմնավորում։');
  await page.locator('#previewFeedbackForm button').click();
  await expect(page.locator('[data-preview-item]')).toHaveCount(1);
  await expect(page.locator('#previewMessage')).toContainText('Ոչինչ չի ուղարկվել');
  await page.reload();await expect(page.locator('[data-preview-item]')).toHaveCount(2);
  await page.locator('[data-preview-view="classes"]').click();await page.locator('[data-preview-class="math"]').click();
  await expect(page.locator('.preview-response')).toContainText('Հերթը դատարկ է');
  for(const state of ['loading','empty','error','archived','ready']) {
    await page.locator('#previewScenario').selectOption(state);
    if(state==='loading')await expect(page.locator('#previewContent')).toHaveAttribute('aria-busy','true');
    if(state==='error'){await expect(page.locator('[role=alert]')).toBeVisible();await page.locator('[data-preview-retry]').click();assert.equal(await page.locator('#previewScenario').inputValue(),'ready');}
    if(state==='archived'){assert.equal(await page.locator('.preview-archive details').getAttribute('open'),null);await page.locator('.preview-archive summary').click();await expect(page.locator('.preview-class-card')).toHaveCount(2);}
    await noPageOverflow(page,'preview '+state);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  assert.equal(await page.evaluate(()=>localStorage.length),0);
});

test('teacher preview remains usable at 360/768/1280, 200% text and reduced motion in every state',async t=>{
  const {page,errors}=await pageFixture(t,'teacher-workspace-preview.html');
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [360,768,1280])for(const scale of [100,200]) {
    await page.setViewportSize({width,height:960});await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);
    for(const state of ['ready','empty','loading','error','archived']) {
      await page.locator('#previewScenario').selectOption(state);
      assert.deepEqual((await checkNavigation(page)).errors,[],`preview navigation/${width}/${scale}`);
      for(const view of ['home','classes','review']) {
        await page.locator(`[data-preview-view="${view}"]`).click();
        await expect(page.locator(`[data-preview-view="${view}"]`)).toHaveAttribute('aria-current','page');
        await noPageOverflow(page,`preview/${width}/${scale}/${state}/${view}`);
      }
    }
    if(scale===100&&width===360){await page.locator('#previewScenario').selectOption('ready');await snapshot(page,'preview-review-360');}
  }
  assert.deepEqual(errors,[]);
});


test('shared keyboard menu reveal binds once across resyncs and ignores pointer focus',async t=>{
 const {page,errors}=await pageFixture(t,'teacher.html',{gate:'dashboardPanel'});
 await page.setViewportSize({width:360,height:960});await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(async()=>{
   const {installNavigationFocus}=await import('./navigation-focus.mjs');for(let i=0;i<5;i++)installNavigationFocus();
   const original=Element.prototype.scrollIntoView;window.__navRevealCalls=[];
   Element.prototype.scrollIntoView=function(options){if(this.matches('.hm-role-nav a'))window.__navRevealCalls.push({label:this.textContent,options});return original.call(this,options);};
   for(let i=0;i<5;i++)document.body.classList.toggle('synthetic-resync');
   for(const a of document.querySelectorAll('.hm-role-nav a'))a.addEventListener('click',e=>e.preventDefault());
 });
 await page.getByTestId('teacher-nav-more').click();
 const first=page.locator('.hm-role-nav a').first(),last=page.locator('.hm-role-nav a').last();
 await first.click();assert.equal(await page.evaluate(()=>window.__navRevealCalls.length),0,'pointer focus must not move its target');
 await page.keyboard.press('Tab');await page.evaluate(()=>window.__navRevealCalls=[]);
 await last.focus();assert.equal(await page.evaluate(()=>window.__navRevealCalls.length),1);
 await first.focus();assert.equal(await page.evaluate(()=>window.__navRevealCalls.length),2,'reconfiguration must not multiply focus handlers');
 assert.equal(await page.evaluate(()=>window.__navRevealCalls.every(c=>c.options.inline==='nearest'&&c.options.block==='nearest'&&c.options.behavior==='instant')),true);
 assert.deepEqual(errors,[]);
});

test('preview class navigation renders one feedback form and keeps input entered before queued hash navigation settles',async t=>{
 const {page,errors,remote}=await pageFixture(t,'teacher-workspace-preview.html#classes');
 await expect(page.locator('[data-preview-class="english"]')).toBeVisible();
 await page.evaluate(()=>{
  window.__firstPreviewField=null;
  window.__previewEntryObserver=new MutationObserver(()=>{
   const field=document.getElementById('previewFeedback');
   if(!field||window.__firstPreviewField)return;
   // Enter in the first displayed form, before a queued navigation event can
   // run. This reproduces the original immediate-render/hashchange race.
   window.__firstPreviewField=field;
   field.value='Synthetic feedback entered immediately';
   field.dispatchEvent(new Event('input',{bubbles:true}));
  });
  window.__previewEntryObserver.observe(document.getElementById('previewContent'),{childList:true,subtree:true});
 });
 await page.locator('[data-preview-class="english"]').click();
 await expect(page.locator('#previewTitle')).toBeFocused();
 await expect(page.locator('#previewFeedback')).toHaveValue('Synthetic feedback entered immediately');
 assert.equal(await page.evaluate(()=>window.__firstPreviewField===document.getElementById('previewFeedback')),true,'queued navigation must not replace the displayed form');
 await page.evaluate(()=>window.__previewEntryObserver.disconnect());
 await page.locator('#previewFeedbackForm button').click();
 await expect(page.locator('[data-preview-item]')).toHaveCount(1);
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
});
