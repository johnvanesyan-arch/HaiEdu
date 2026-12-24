import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {after,before,test} from 'node:test';
import {chromium,expect} from '@playwright/test';
import {checkNavigation} from '../fixtures/navigation-readability.mjs';
import {fixture as teacherFixture} from '../fixtures/teacher-performance-browser.mjs';
import {restoreTeacherWorkspaceDesktop} from '../../scripts/local-staging-teacher-workspaces.mjs';

// Native browser, actual teacher HTML/CSS and navigation module. Only the
// existing controller's authorization outcome is simulated; no live requests.
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});
async function fixture(t,{width=1280,authorized=true,view='home',resizeDelay=0}={}) {
  const context=await browser.newContext({viewport:{width,height:960},serviceWorkers:'block'});
  t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(5000);
  const errors=[],remote=[];
  page.on('pageerror',error=>errors.push(error.message));
  await context.addInitScript(()=>{
    const NativeObserver=window.MutationObserver;
    window.__navProbe={deliveries:0,runaway:false,signouts:0};
    window.MutationObserver=class extends NativeObserver {
      constructor(callback){super((records,observer)=>{
        if(++window.__navProbe.deliveries>100){window.__navProbe.runaway=true;observer.disconnect();return;}
        callback(records,observer);
      });}
    };
  });
  if(resizeDelay)await context.addInitScript(delay=>{
    const add=window.addEventListener.bind(window);
    window.addEventListener=(type,listener,options)=>add(type,type==='resize'?event=>setTimeout(()=>listener(event),delay):listener,options);
  },resizeDelay);
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='https://teacher-nav.test'){remote.push(url.href);return route.abort();}
    try {
      const name=url.pathname;
      const blocked=/\.m?js$/.test(name)&&!['/role-layout.js','/navigation-focus.mjs','/text-safety.mjs','/interface-locale.mjs','/runtime-locale.hy.mjs','/common-copy.hy.mjs','/shared-chrome.hy.mjs','/ux-copy.hy.mjs','/interface-errors.hy.mjs'].includes(name);
      const source=name==='/role-layout.js'&&process.env.TEACHER_NAVIGATION_SOURCE?process.env.TEACHER_NAVIGATION_SOURCE:new URL('../../web'+name,import.meta.url);
      const body=blocked?'':await readFile(source);
      await route.fulfill({body,contentType:name.endsWith('.html')?'text/html':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});
    }catch{await route.fulfill({status:404,body:''});}
  });
  await page.goto(`https://teacher-nav.test/teacher.html?view=${view}`);
  await page.evaluate(authorized=>{
    document.getElementById('signOutBtn').addEventListener('click',()=>window.__navProbe.signouts++);
    if(authorized)document.getElementById('dashboardPanel').classList.remove('hidden');
  },authorized);
  if(authorized)await expect(page.locator('.hm-teacher-navigation')).toBeVisible();
  return {page,errors,remote};
}
const nav=(page,key)=>page.getByTestId('teacher-nav-'+key);
async function moreOpen(page) {
  const more=nav(page,'more');
  if(await more.isVisible()&&await more.getAttribute('aria-expanded')==='false')await more.click();
}

test('teacher navigation preserves working destinations, one pilot disclosure, and readable compact/enlarged layouts',async t=>{
  const {page,errors,remote}=await fixture(t);
  const destinations={home:'./teacher.html?view=home',classes:'./teacher.html?view=classes',review:'./teacher.html?view=review&queue=course',assignments:'./teacher.html?view=assignments&tab=drafts',library:'./teacher.html?view=library',guide:'./teacher-workflows.html',profile:'./teacher.html?view=profile'};
  const desktopOrder=Object.keys(destinations),compactPrimary=['home','classes','review','assignments'];
  for(const [key,href] of Object.entries(destinations)){
    await expect(nav(page,key)).toHaveCount(1);
    await expect(nav(page,key)).toHaveAttribute('href',href);
  }
  await expect(nav(page,'archive')).toHaveCount(0);
  // The trial notice sits between the daily links and the account area.
  const daily=desktopOrder.slice(0,5);await nav(page,'home').focus();
  for(const key of daily){await expect(nav(page,key)).toBeFocused();await page.keyboard.press('Tab');}
  for(const width of [360,390,768,1280])for(const scale of [100,200]){
    await page.setViewportSize({width,height:960});
    await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);
    const compact=width<900*scale/100,reflow=width<384*scale/100;
    await expect(nav(page,'more')).toBeVisible({visible:compact});
    if(compact){await moreOpen(page);await expect(nav(page,'more')).toHaveAttribute('aria-expanded','true');}
    const expectedOrder=compact?[...compactPrimary,...desktopOrder.filter(key=>!compactPrimary.includes(key))]:desktopOrder;
    const actualOrder=await page.locator('.hm-role-nav a[data-testid^="teacher-nav-"]').evaluateAll((links,keys)=>links.map(link=>link.dataset.testid.replace('teacher-nav-','')).filter(key=>keys.includes(key)),desktopOrder);
    assert.deepEqual(actualOrder,expectedOrder,`${width}/${scale}: rendered menu order follows the approved desktop list or existing compact primary group`);
    const metrics=await page.evaluate(()=>({
      width:innerWidth,scroll:document.documentElement.scrollWidth,
      outside:[...document.querySelectorAll('body *')].filter(el=>el.checkVisibility()&&(el.getBoundingClientRect().right>innerWidth+1||el.scrollWidth>el.clientWidth+1)).map(el=>({tag:el.tagName,id:el.id,cl:el.className,text:el.textContent.slice(0,50),right:el.getBoundingClientRect().right,width:el.getBoundingClientRect().width,scroll:el.scrollWidth})).slice(0,20),
      nav:getComputedStyle(document.querySelector('.hm-teacher-primary')).position,
      targets:[...document.querySelectorAll('.hm-teacher-primary a,.hm-teacher-primary button')].filter(el=>el.checkVisibility()).map(el=>({id:el.dataset.testid,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height})),
      notices:document.querySelectorAll('.teacher-pilot-notice').length
    }));
    assert.ok(metrics.scroll<=metrics.width+1,`${width}/${scale}: no document overflow ${JSON.stringify(metrics)}`);
    assert.equal(metrics.notices,1);
    if(compact)assert.equal(metrics.nav,reflow?'static':'fixed');
    for(const target of metrics.targets)assert.ok(target.width>=44&&target.height>=44,`${width}/${scale}: ${JSON.stringify(target)}`);
    assert.deepEqual((await checkNavigation(page)).errors,[],`${width}/${scale}: every available link is keyboard-readable`);
    await expect(page.locator('.hm-role-foot a[href="./privacy.html"]')).toBeVisible();
    await expect(page.locator('.hm-role-foot .hm-sidebar-signout')).toBeVisible();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
});

test('teacher More opens by keyboard, returns focus on Escape, and follows successful route changes only',async t=>{
  const {page,errors}=await fixture(t,{width:390});
  const more=nav(page,'more'),panel=page.locator('#teacherMorePanel');
  await more.focus();await page.keyboard.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Tab');await expect(nav(page,'library')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();await expect(panel).toBeHidden();
  await page.keyboard.press('Space');await expect(panel).toBeVisible();
  // The application may cancel navigation for unsaved work. A click alone must
  // not hide the destination or move focus away from its pending confirmation.
  await nav(page,'library').evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}));
  await nav(page,'library').click();await expect(panel).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('haiedu:teacher-view')));
  await expect(panel).toBeVisible();
  await page.evaluate(()=>{
    history.pushState({},'', '?view=library');
    window.dispatchEvent(new CustomEvent('haiedu:teacher-view'));
  });
  await expect(panel).toBeHidden();await expect(more).toBeFocused();
  await expect(nav(page,'library')).toHaveAttribute('aria-current','page');
  await expect(more).toHaveClass(/hm-teacher-more-current/);
  await more.click();await expect(panel).toBeVisible();
  await page.locator('#teacherPageTitle').click();await expect(panel).toBeHidden();
  await more.click();await page.locator('#createClassShortcut').focus();
  await expect(panel).toBeHidden();
  await expect(page.locator('#createClassShortcut')).toBeFocused();
  await page.goBack();await expect(nav(page,'home')).toHaveAttribute('aria-current','page');
  await expect(more).not.toHaveClass(/hm-teacher-more-current/);
  // The shorter menu needs a short window to scroll past its opener.
  await page.setViewportSize({width:390,height:560});
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  await more.focus();await page.keyboard.press('Enter');await nav(page,'signout').focus();
  await expect(nav(page,'signout')).toBeFocused();
  assert.ok((await more.boundingBox()).y<0,'enlarged in-flow menu has scrolled past its opener');
  await page.keyboard.press('Escape');await expect(more).toBeFocused();
  const openerVisible=()=>expect.poll(async()=>{const box=await more.boundingBox();return box.y>=-1&&box.y+box.height<=561;},{message:'Escape returns a visible opener, including the in-flow fallback'}).toBe(true);
  await openerVisible();
  // Escape can interrupt the smooth scroll to the focused item, whose last frame
  // then moves the page a few pixels. Simulate that late frame exactly.
  await page.keyboard.press('Enter');await nav(page,'signout').focus();await page.waitForTimeout(500);
  await page.evaluate(()=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));window.scrollBy({top:9,behavior:'instant'});});
  await expect(more).toBeFocused();await openerVisible();
  assert.deepEqual(errors,[]);
});

test('teacher shell remains gated, disposes its handlers and settles after repeated authorization and resizing',async t=>{
  const {page,errors}=await fixture(t,{width:390,authorized:false});
  await expect(page.locator('.hm-teacher-navigation')).toHaveCount(0);
  await expect(page.getByTestId('teacher-nav-home')).toHaveCount(0);
  for(let cycle=0;cycle<3;cycle++){
    await page.evaluate(()=>{
      document.getElementById('authPanel').classList.add('hidden');
      document.getElementById('dashboardPanel').classList.remove('hidden');
    });
    await expect(page.locator('.hm-teacher-navigation')).toHaveCount(1);
    for(let i=0;i<5;i++)await page.evaluate(()=>{
      document.getElementById('dashboardPanel').classList.remove('hidden');
      window.dispatchEvent(new CustomEvent('haiedu:teacher-view'));
      window.dispatchEvent(new Event('resize'));
    });
    await moreOpen(page);
    await page.locator('.hm-role-foot .hm-sidebar-signout').click();
    assert.equal(await page.evaluate(()=>window.__navProbe.signouts),cycle+1);
    await page.evaluate(()=>{
      document.getElementById('dashboardPanel').classList.add('hidden');
      document.getElementById('authPanel').classList.remove('hidden');
    });
    await expect(page.locator('.hm-role-sidebar')).toHaveCount(0);
    await expect(page.locator('main > .teacher-pilot-notice')).toHaveCount(1);
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';window.dispatchEvent(new Event('resize'));});
    await expect(page.locator('body')).not.toHaveClass(/hm-teacher-(shell|compact-shell|reflow-shell)/);
    await page.evaluate(()=>document.documentElement.style.fontSize='100%');
  }
  const before=await page.evaluate(()=>window.__navProbe.deliveries);
  await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  assert.equal(await page.evaluate(()=>window.__navProbe.deliveries),before,'observers settle after teardown');
  assert.equal(await page.evaluate(()=>window.__navProbe.runaway),false);
  assert.deepEqual(errors,[]);
});

test('teacher More keeps readable contrast when hovered, expanded and keyboard-focused',async t=>{
  const {page,errors}=await fixture(t,{width:390});
  await page.emulateMedia({reducedMotion:'reduce'});
  const more=nav(page,'more');
  const contrast=()=>more.evaluate(element=>{
    const style=getComputedStyle(element);
    const parse=value=>value.match(/[\d.]+/g).map(Number);
    const foreground=parse(style.color),background=parse(style.backgroundColor);
    const luminance=rgb=>rgb.slice(0,3).map(value=>{
      const channel=value/255;return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
    }).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
    const levels=[luminance(foreground),luminance(background)].sort((a,b)=>b-a);
    return {ratio:(levels[0]+.05)/(levels[1]+.05),opaque:background.length===3||background[3]===1,color:style.color,background:style.backgroundColor};
  });
  for(const state of ['hover','expanded','keyboard']){
    if(state==='hover')await more.hover();
    if(state==='expanded')await more.click();
    if(state==='keyboard'){await page.mouse.move(0,0);await more.focus();await page.keyboard.press('Space');}
    const result=await contrast();
    assert.ok(result.opaque&&result.ratio>=4.5,`${state}: ${JSON.stringify(result)}`);
  }
  assert.deepEqual(errors,[]);
});


test('teacher keyboard focus remains visible when the fixed menu reflows after a native resize',async t=>{
  const {page,errors}=await teacherFixture(browser,t,{viewport:{width:390,height:960}});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>document.fonts.ready);
  await page.keyboard.press('Tab');
  await page.evaluate(()=>{document.querySelector('main').style.minHeight='2000px';window.scrollTo({top:300,behavior:'instant'});});
  const home=page.getByTestId('teacher-nav-home');
  await home.focus();await expect(home).toBeFocused();
  assert.ok(await page.evaluate(()=>scrollY>100),'the fixed menu can be focused while the document is scrolled');
  const before=await home.boundingBox();
  assert.ok(before.y>=0&&before.y+before.height<=960,'the fixed Home link is initially visible');
  await page.setViewportSize({width:360,height:960});
  // Wait for the real resize handler to apply its presentation, then verify the
  // control it moved. Waiting for a particular scroll outcome would hide the bug.
  await expect(page.locator('.hm-teacher-navigation')).toHaveClass(/hm-teacher-reflow/);
  await expect(home).toBeFocused();
  const result=await home.evaluate(element=>{
    const r=element.getBoundingClientRect();
    return {top:r.top,bottom:r.bottom,visible:element===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)};
  });
  assert.ok(result.top>=-1&&result.bottom<=961&&result.visible,`reflow must preserve visible keyboard focus: ${JSON.stringify(result)}`);
  assert.deepEqual(errors,[]);
});

test('teacher More utility focus remains visible across text resizing and both menu layouts',async t=>{
  const {page,errors}=await teacherFixture(browser,t,{viewport:{width:390,height:960}});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  const more=page.getByTestId('teacher-nav-more'),signout=page.getByTestId('teacher-nav-signout');
  await more.focus();await page.keyboard.press('Enter');await signout.focus();
  await expect(signout).toBeFocused();
  const visible=async label=>{
    const result=await signout.evaluate(element=>{const r=element.getBoundingClientRect();return {top:r.top,bottom:r.bottom,visible:element===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)};});
    assert.ok(result.top>=-1&&result.bottom<=961&&result.visible,`${label}: ${JSON.stringify(result)}`);
  };
  await visible('enlarged in-flow menu');
  await page.setViewportSize({width:1280,height:960});
  await expect(page.locator('.hm-teacher-navigation')).not.toHaveClass(/hm-teacher-reflow/);
  await expect(signout).toBeFocused();await visible('in-flow to fixed menu');
  await page.setViewportSize({width:360,height:960});
  await expect(page.locator('.hm-teacher-navigation')).toHaveClass(/hm-teacher-reflow/);
  await expect(signout).toBeFocused();await visible('fixed to in-flow menu');
  await page.evaluate(()=>document.documentElement.style.fontSize='100%');
  await expect(signout).toBeFocused();await visible('text size reduced while utility remains focused');
  // Delay the actual resize listener so a focus assertion cannot accidentally
  // pass in the previous layout before the next font-size change is applied.
  const delayed=await fixture(t,{width:1280,resizeDelay:250});
  const resized=delayed.page,resizeMore=nav(resized,'more'),profile=nav(resized,'profile');
  await expect(resizeMore).toBeHidden();
  await profile.focus();
  await resized.setViewportSize({width:390,height:960});
  await expect(resizeMore).toBeFocused();
  await resized.keyboard.press('Enter');await profile.focus();
  await resized.setViewportSize({width:1280,height:960});
  await expect(resizeMore).toBeHidden();
  await expect(profile).toBeFocused();
  await resized.evaluate(()=>document.documentElement.style.fontSize='200%');
  await expect(resizeMore).toBeFocused();
  await resized.keyboard.press('Enter');await profile.focus();
  await resized.evaluate(()=>document.documentElement.style.fontSize='100%');
  await expect(resizeMore).toBeHidden();
  await expect(profile).toBeFocused();
  assert.deepEqual(delayed.errors,[]);assert.deepEqual(delayed.remote,[]);
  assert.deepEqual(errors,[]);
});

test('teacher menu reflow does not scroll a pointer-focused control into view',async t=>{
  const {page,errors}=await teacherFixture(browser,t,{viewport:{width:390,height:960}});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>window.scrollTo({top:300,behavior:'instant'}));
  const more=page.getByTestId('teacher-nav-more');
  await more.click();await expect(more).toBeFocused();
  assert.equal(await more.evaluate(element=>element.matches(':focus-visible')),false);
  await page.evaluate(()=>{
    const native=Element.prototype.scrollIntoView;window.__resizeRevealCalls=[];
    Element.prototype.scrollIntoView=function(options){window.__resizeRevealCalls.push(this.dataset.testid);return native.call(this,options);};
  });
  await page.setViewportSize({width:360,height:960});
  await expect(page.locator('.hm-teacher-navigation')).toHaveClass(/hm-teacher-reflow/);
  assert.deepEqual(await page.evaluate(()=>window.__resizeRevealCalls),[]);
  assert.deepEqual(errors,[]);
});

test('connected journey waits for desktop navigation after restoring its phone text-size audit',async t=>{
  const {page,errors}=await fixture(t,{width:390,resizeDelay:250});
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  await expect(nav(page,'more')).toBeVisible();
  await expect(nav(page,'signout')).toBeHidden();
  // Delay delivery of the real resize listener to make the CI race repeatable:
  // viewport restoration can finish before the shell exposes desktop Sign out.
  await restoreTeacherWorkspaceDesktop(page);
  assert.equal(await nav(page,'signout').isVisible(),true,'restoration must settle before the runner chooses Sign out or More');
  assert.equal(await nav(page,'more').isVisible(),false);
  await nav(page,'signout').click();
  assert.equal(await page.evaluate(()=>window.__navProbe.signouts),1);
  assert.deepEqual(errors,[]);
});
