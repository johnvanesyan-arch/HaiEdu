import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {todayFixture,id} from '../fixtures/teacher-today-browser.mjs';

let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>browser?.close());

// Real teacher pages and course queue; the activity reply is a synthetic
// projection so course and teacher-made work can be varied independently.
async function activity(page,initial){
 const state={counts:initial,fail:false,requests:0};
 await page.route('https://today.test/fixture-rpc',route=>{
  const {fn,body}=route.request().postDataJSON();
  if(fn==='manage-supplementary-resources')return route.fulfill({status:403,contentType:'application/json',body:'{"error":"resource_forbidden"}'});
  if(fn!=='get-teacher-workspace'||!body.activity)return route.fallback();
  state.requests++;
  if(state.fail)return route.fulfill({status:500,contentType:'application/json',body:'{"error":"service_unavailable"}'});
  const item=(source,n)=>({id:id(8500+n+(source==='course'?100:0)),eventId:`${source}-${n}`,source,kind:'submission',title:source==='custom'?'Իմ փորձնական աշխատանքը':'Դասընթացի փորձնական գրավոր',at:new Date().toISOString(),studentName:'Փորձնական աշակերտ',className:'7Ա',context:{classId:id(321),assignmentId:id(351),curriculumReleaseId:id(501),unitId:id(511)}});
  const {course,custom}=state.counts;
  return route.fulfill({contentType:'application/json',body:JSON.stringify({version:'assignment-activity-v1',role:'teacher',supported:true,snapshotAt:new Date().toISOString(),counts:{course,custom},countsComplete:true,complete:course+custom<=20,items:[...Array(course).keys()].map(n=>item('course',n)).concat([...Array(custom).keys()].map(n=>item('custom',n))).slice(0,20)})});
 });
 await page.locator('[data-activity-details] summary').click();await page.locator('[data-activity-refresh]').click();
 await expect(page.locator('[data-activity-counts]')).toContainText(`ձեր կազմած աշխատանքներ՝ ${initial.custom}`);
 await page.locator('[data-activity-details] summary').click();
 return state;
}
const nav=(p,key)=>p.getByTestId('teacher-nav-'+key).filter({visible:true});
async function open(p,key){if(key==='archive'){await open(p,'classes');await p.getByTestId('teacher-classes-archive').filter({visible:true}).click();return;}if(!await nav(p,key).count())await p.getByTestId('teacher-nav-more').click();await nav(p,key).click();}
async function shot(p,name){
 const dir=process.env.TEACHER_CLARITY_SCREENSHOTS_DIR;if(!dir)return;
 await mkdir(dir,{recursive:true});await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${dir}/${name}.png`});
}

test('the full review card stays on Home; other views show only the count beside Review',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:2});
 await activity(p,{course:2,custom:1});
 const card=p.getByTestId('assignment-activity'),count=p.getByTestId('teacher-nav-review-count');
 for(const width of [390,1280]){
  await p.setViewportSize({width,height:844});
  await nav(p,'home').click();await expect(card).toBeVisible();await expect(count).toHaveText('3');await shot(p,`home-${width}`);
  for(const view of ['classes','assignments','library','profile','archive']){
   await open(p,view);await expect(card).toBeHidden();
   await expect(count).toBeVisible();await expect(count).toHaveText('3');await shot(p,`${view}-${width}`);
  }
 }
 // The visible name is unchanged; assistive technology hears the number as a description.
 await expect(p.getByRole('link',{name:'Ստուգում',exact:true})).toHaveAccessibleDescription('3 աշխատանք է սպասում ստուգման');
 assert.deepEqual(errors,[]);
});

test('Review keeps teacher-made submissions reachable without a second count or refresh button',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:2});
 const state=await activity(p,{course:2,custom:1});const card=p.getByTestId('assignment-activity');
 await p.setViewportSize({width:390,height:844});await nav(p,'review').click();
 await expect(p.locator('#teacherReviewLead [data-today-summary]')).toContainText('2 դասընթացի գրավոր');
 await expect(p.locator('[data-activity-refresh]')).toBeHidden();await expect(p.locator('[data-activity-counts]')).toBeHidden();
 await expect(p.locator('[data-today-refresh]').filter({visible:true})).toHaveCount(1);
 const summary=card.locator('summary');await expect(summary).toHaveText('Ձեր կազմած աշխատանքներ՝ 1 սպասում է ստուգման');
 await shot(p,'review-390');await summary.click();
 await expect(card.locator('[data-activity-event]')).toHaveCount(1);
 await expect(card.locator('[data-activity-event="custom-0"]')).toHaveAttribute('href',/taskKind=custom.*taskSubmission=/);
 await p.setViewportSize({width:1280,height:844});await shot(p,'review-1280');
 // The count belongs to the menu only, not to the page path built from the menu label.
 await expect(p.locator('.hm-role-breadcrumb')).toContainText('Ստուգում');await expect(p.locator('.hm-role-breadcrumb')).not.toContainText(/\d/);
 // One refresh covers both lists, and an empty own-work list takes no space.
 state.counts={course:2,custom:0};const before=state.requests;
 await p.locator('[data-today-refresh]').filter({visible:true}).click();
 await expect.poll(()=>state.requests).toBe(before+1);
 await expect(card).toBeHidden();await expect(p.getByTestId('teacher-nav-review-count')).toHaveText('2');
 assert.deepEqual(errors,[]);
});

test('no waiting work shows no number, and a failed read on Review is stated with a retry',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:0});
 const state=await activity(p,{course:0,custom:0});const card=p.getByTestId('assignment-activity'),count=p.getByTestId('teacher-nav-review-count');
 await expect(count).toBeHidden();await expect(p.getByRole('link',{name:'Ստուգում',exact:true})).not.toHaveAttribute('aria-describedby',/.+/);
 await nav(p,'review').click();await expect(card).toBeHidden();
 state.fail=true;await p.locator('[data-today-refresh]').filter({visible:true}).click();
 await expect(card).toBeVisible();await expect(p.locator('[data-activity-status]')).toContainText('Չհաջողվեց թարմացնել');
 state.fail=false;state.counts={course:0,custom:2};await p.locator('[data-activity-refresh]').click();
 await expect(card.locator('summary')).toHaveText('Ձեր կազմած աշխատանքներ՝ 2 սպասում է ստուգման');await expect(count).toHaveText('2');
 // Home gets its full card back, including both work types.
 await nav(p,'home').click();await expect(p.locator('[data-activity-counts]')).toContainText('2 աշխատանք է սպասում');
 await p.evaluate(()=>window.__today.switchActor(null));await expect(count).toHaveCount(0);
 assert.deepEqual(errors,[]);
});

test('Classes is in the phone menu and nothing is clipped at phone widths or enlarged text',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:2});await activity(p,{course:20,custom:5});
 for(const [width,scale] of [[384,100],[390,100],[430,100],[768,100],[390,200],[320,100],[1280,200]]){
  await p.setViewportSize({width,height:844});await p.evaluate(n=>document.documentElement.style.fontSize=n+'%',scale);await p.evaluate(()=>document.fonts.ready);
  for(const key of ['home','classes','review','assignments'])await expect(nav(p,key)).toHaveCount(1);
  const bad=await p.evaluate(()=>[...document.querySelectorAll('.hm-teacher-primary > :is(a,button)')].filter(e=>e.checkVisibility()).filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().height<44||e.getBoundingClientRect().right>innerWidth+1).map(e=>e.dataset.testid));
  assert.deepEqual(bad,[],`${width}/${scale}`);
  // Neighbouring words in the bottom bar stay visibly separate.
  const gaps=await p.evaluate(()=>{const n=document.querySelector('.hm-teacher-primary');if(getComputedStyle(n).position!=='fixed')return [];const w=[...n.children].filter(e=>e.checkVisibility()).map(e=>{const r=document.createRange();r.selectNodeContents(e.firstChild);return r.getBoundingClientRect();});return w.slice(1).map((r,i)=>r.left-w[i].right).filter(g=>g<5);});
  assert.deepEqual(gaps,[],`${width}/${scale}: menu words run together`);
  // A corner number must not sit on the word.
  const overlap=await p.evaluate(()=>{const link=document.querySelector('[data-testid="teacher-nav-review"]'),b=link.querySelector('span').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(link.firstChild);const w=r.getBoundingClientRect();return Math.min(b.right,w.right)-Math.max(b.left,w.left)>1&&Math.min(b.bottom,w.bottom)-Math.max(b.top,w.top)>1;});
  assert.equal(overlap,false,`${width}/${scale}: count overlaps its label`);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width}/${scale}`);
  await shot(p,`menu-${width}-${scale}`);
 }
 assert.deepEqual(errors,[]);
});

test('Home leads with one number and one action; the rest opens under Details',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:2});const state=await activity(p,{course:2,custom:1});
 const card=p.getByTestId('assignment-activity'),review=p.getByTestId('teacher-home-review-open'),refresh=p.locator('[data-activity-refresh]');
 await p.setViewportSize({width:390,height:844});
 await expect(review).toBeVisible();await expect(refresh).toBeHidden();await expect(p.getByTestId('teacher-home-course-queue')).toBeHidden();
 // Previously about 450 px. The limit allows one more wrapped line where fonts differ.
 assert.ok((await card.boundingBox()).height<360,'the card leaves room for the rest of Home');
 assert.ok((await p.locator('#createClassShortcut').boundingBox()).y<700,'New class is on the first phone screen');
 // An unread failure must offer its retry without opening Details.
 state.fail=true;await card.locator('summary').click();await refresh.click();await expect(p.locator('[data-activity-status]')).toContainText('Չհաջողվեց թարմացնել');
 await card.locator('summary').click();await expect(refresh).toBeVisible();
 state.fail=false;state.counts={course:0,custom:0};await refresh.click();
 await expect(review).toBeHidden();await expect(refresh).toBeHidden();
 assert.deepEqual(errors,[]);
});

test('Review shows waiting work before its selectors, and opens them when a choice is needed',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:2});await activity(p,{course:2,custom:0});
 await p.setViewportSize({width:390,height:844});await p.getByTestId('teacher-home-review-open').click();
 const filter=p.getByTestId('teacher-review-filter'),pick=p.locator('[data-review-class]');
 await expect(p.locator('[data-today-continue] button')).toBeInViewport();await expect(pick).toBeHidden();
 await expect(filter.locator('summary')).toHaveText('Զտիչ Բոլոր ակտիվ դասարանները');
 await filter.locator('summary').click();await expect(pick).toBeEnabled();await pick.selectOption({index:1});
 await expect(filter.locator('summary')).toContainText('Փորձնական բաժին');await expect(pick).toBeVisible();
 // A teacher's-own-work link without a class cannot continue until one is chosen.
 await p.goto('https://today.test/teacher.html?view=review&taskKind=custom');await expect(pick).toBeVisible();
 await expect(filter.locator('summary')).toHaveText('Զտիչ Ընտրեք դասարանը');
 assert.deepEqual(errors,[]);
});

test('phone pages name themselves once, switches sit side by side, and Archive lives in Classes',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:0});await activity(p,{course:0,custom:0});
 await p.setViewportSize({width:390,height:844});
 const sideBySide=async(a,b)=>{const x=await a.boundingBox(),y=await b.boundingBox();assert.ok(Math.abs(x.y-y.y)<2&&y.x>=x.x+x.width-1);assert.notEqual(await a.evaluate(e=>getComputedStyle(e).backgroundColor),await b.evaluate(e=>getComputedStyle(e).backgroundColor),'the open half is marked');};
 for(const [view,title] of [['classes','Իմ դասարանները'],['archive','Արխիվացված դասարաններ'],['profile','Իմ պրոֆիլը']]){
  await open(p,view);await expect(p.locator('#teacherPageTitle')).toHaveText(title);await expect(p.locator('.hm-role-breadcrumb')).toBeHidden();
  if(view==='profile')assert.equal(await p.locator('main :is(h1,h2,h3)').filter({visible:true}).filter({hasText:title}).count(),1);
  else {await expect(nav(p,'classes')).toHaveAttribute('aria-current','page');await sideBySide(p.getByTestId('teacher-classes-active').filter({visible:true}),p.getByTestId('teacher-classes-archive').filter({visible:true}));}
 }
 for(const width of [390,1280]){await p.setViewportSize({width,height:844});await nav(p,'assignments').click();await sideBySide(p.getByTestId('teacher-assignments-drafts'),p.getByTestId('teacher-assignments-sent'));}
 // Computer menu: five daily links, with Guide and Profile in the account area.
 assert.deepEqual(await p.locator('.hm-teacher-primary a').evaluateAll(a=>a.map(e=>e.dataset.testid.slice(12))),['home','classes','review','assignments','library']);
 for(const key of ['guide','profile'])await expect(p.locator('.hm-role-foot').getByTestId('teacher-nav-'+key)).toBeVisible();
 await nav(p,'classes').click();const refresh=await p.locator('#classesRetry').boundingBox(),first=await p.locator('#classList > *').first().boundingBox();
 assert.ok(first.y-(refresh.y+refresh.height)>=8,'the refresh button does not touch the first class');
 await p.getByTestId('teacher-classes-archive').filter({visible:true}).click();
 const again=await p.locator('#archiveRetry').boundingBox(),archived=await p.locator('#archivedClassList').boundingBox();
 assert.ok(archived.y-(again.y+again.height)>=8,'the archive refresh button does not touch the list');
 assert.deepEqual(errors,[]);
});

// Two units per class and a draft list, so the restored unit is observable.
async function assignmentReads(p,{classes=null}={}){
 const install=({classes})=>{
  const client=window.__haieduSupabaseClient,original=client.functions.invoke,log=window.__assignmentReads={classReads:[],drafts:[],missing:null};
  const units=[1,2].map(n=>({curriculumReleaseId:'71000000-0000-4000-8000-000000000501',unitId:`71000000-0000-4000-8000-00000000051${n}`,unitSequence:n,unitTitleHy:'Բաժին '+n,releaseNumber:1}));
  client.functions.invoke=async(fn,{body})=>{
   if(fn==='manage-teacher-task-drafts'){log.drafts.push(body.context);return{data:{version:'teacher-task-drafts-v1',drafts:[],readOnly:false,hasMore:false,nextOffset:50}};}
   if(fn!=='get-teacher-dashboard')return original(fn,{body});
   if(body.readMode==='class'){
    log.classReads.push(body);
    if(body.selection&&body.selection.unitId===log.missing)return{data:{error:'class_unavailable'},error:{}};
    const r=await original(fn,{body:{...body,selection:undefined}});
    r.data.classes=r.data.classes.map(c=>({...c,unitOptions:units,selectedUnit:units.find(u=>u.unitId===body.selection?.unitId)??units[0]}));return r;
   }
   const r=await original(fn,{body});if(classes&&Array.isArray(r.data?.classes))r.data.classes=r.data.classes.slice(0,classes);return r;
  };
 };
 await p.addInitScript(install,{classes});await p.reload();await expect(p.locator('#dashboardPanel')).toBeVisible();
}
const picked=p=>p.locator('#teacherAssignmentsRoot [data-review-class] option:checked');
const unit=p=>p.locator('#teacherAssignmentsRoot [data-review-unit]');

test('Assignments reopens the last class and unit, and still asks when there is no history',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:0,schoolClasses:3});await assignmentReads(p);
 // Several classes and no history: the teacher still chooses, and nothing is read for them.
 await nav(p,'assignments').click();await expect(p.locator('#teacherAssignmentsRoot [data-review-class]')).toBeEnabled();
 await expect(picked(p)).toHaveText('Ընտրեք դասարանը');assert.equal(await p.evaluate(()=>window.__assignmentReads.classReads.length),0);
 await p.locator('#teacherAssignmentsRoot [data-review-class]').selectOption({index:2});await unit(p).selectOption('1');
 await expect.poll(()=>p.evaluate(()=>window.__assignmentReads.drafts.at(-1)?.unitId)).toMatch(/512$/);const name=await picked(p).textContent();
 // Leaving through the menu drops the address, not the place.
 await nav(p,'home').click();await nav(p,'assignments').click();
 await expect(picked(p)).toHaveText(name);await expect(unit(p)).toHaveValue('1');await expect(p).toHaveURL(/class=.*unit=/);
 // Back returns to Home instead of being trapped by the restored choice.
 await p.goBack();await expect(p).toHaveURL(/view=home/);
 // A unit that is no longer offered is stated, and one retry opens the class itself.
 await p.evaluate(()=>{window.__assignmentReads.missing='71000000-0000-4000-8000-000000000512';});await nav(p,'assignments').click();
 const retry=p.locator('#teacherAssignmentsRoot [data-review-retry]');await expect(retry).toBeVisible();await retry.click();
 await expect(picked(p)).toHaveText(name);await expect(unit(p)).toHaveValue('0');await expect(retry).toBeHidden();
 // The starting point belongs to this account only.
 await p.evaluate(()=>window.__today.switchActor(null));
 await expect.poll(()=>p.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('haiedu:teacher-last-unit:')).length)).toBe(0);
 assert.deepEqual(errors,[]);
});

test('a teacher with one class goes straight to its drafts',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:0});await assignmentReads(p,{classes:1});
 await nav(p,'assignments').click();await expect(picked(p)).not.toHaveText('Ընտրեք դասարանը');
 await expect.poll(()=>p.evaluate(()=>window.__assignmentReads.drafts.length)).toBe(1);
 assert.deepEqual(errors,[]);
});

test('Review orders course writing, own tasks, then the filter; own tasks lead an empty queue',async t=>{
 for(const count of [2,0]){
  const {page:p,errors}=await todayFixture(browser,t,{count});await activity(p,{course:count,custom:1});await p.setViewportSize({width:390,height:844});
  await nav(p,'review').click();await expect(p.locator('[data-today-summary]')).toContainText(count+' դասընթացի գրավոր');
  const box=p.locator('.today-overview:visible'),own=p.getByTestId('assignment-activity'),filter=p.getByTestId('teacher-review-filter');await expect(own).toBeVisible();
  const order=[box,own,filter],tops=[];for(const e of order)tops.push((await e.boundingBox()).y);
  if(count)assert.ok(tops[0]<tops[1]&&tops[1]<tops[2],JSON.stringify(tops));else assert.ok(tops[1]<tops[2]&&tops[2]<tops[0],JSON.stringify(tops));
  await expect(p.locator('.today-overview:visible')).toHaveCount(1);
  if(count){
   // The moved box still refreshes, opens work, and leaves with its page.
   await p.locator('#teacherReviewLead [data-today-refresh]').click();await expect(p.locator('#teacherReviewLead [data-today-refresh]')).toBeEnabled();
   await p.locator('#teacherReviewLead [data-today-continue] button').click();await expect(p.locator('[data-writing-feedback]')).toBeVisible();
   await nav(p,'classes').click();await expect(p.locator('#teacherReviewLead')).toBeHidden();
   await nav(p,'review').click();await filter.locator('summary').click();await p.locator('[data-review-class]').selectOption({index:1});await p.locator('[data-review-unit]').selectOption('0');await expect(p.locator('#teacherReviewLead')).toBeEmpty();
  }
  assert.deepEqual(errors,[]);
 }
});

test('marking shows one work, one way back, no learner notice, and actions that are readable and in reach',async t=>{
 const {page:p,errors}=await todayFixture(browser,t,{count:3});await activity(p,{course:3,custom:1});
 const work=p.locator('[data-today-review]'),clutter=['.today-overview','.today-queue','.teacher-review-picker','#teacherAssignmentActivity'];
 for(const [width,scale] of [[390,100],[768,100],[1280,100],[390,200]]){
  await p.setViewportSize({width,height:844});await p.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale);
  if(new URL(p.url()).searchParams.get('view')!=='review')await p.getByTestId('teacher-home-review-open').click();
  await p.locator('[data-today-continue] button').click();await expect(p.locator('[data-writing-feedback]')).toBeEnabled();
  await expect(work).toBeFocused();for(const s of clutter)await expect(p.locator('#dashboardPanel '+s).filter({visible:true})).toHaveCount(0);
  await expect(work.getByRole('button',{name:/^Վերադառնալ/})).toHaveCount(1);await expect(work).not.toContainText('Կարող եք շարունակել մյուս առաջադրանքները');
  await expect(work.locator('[data-writing-scope]')).toContainText('չի որոշում դրա արդյունքը');
  assert.deepEqual(await work.locator('button:visible').evaluateAll(all=>all.filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)),[],`${width}/${scale}: no clipped action`);
  if(width===1280){
   // The panel scrolls by itself; its send action is on screen before and after scrolling to it.
   await work.locator('[data-feedback-editor]').scrollIntoViewIfNeeded();await work.locator('[data-feedback-editor]').evaluate(e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-16));
   await expect(work.locator('[data-writing-grade]')).toBeInViewport({ratio:1});
   for(const field of await work.locator('[data-writing-score],[data-writing-feedback]').all()){await field.focus();assert.ok(await field.evaluate(e=>{const r=e.getBoundingClientRect(),bar=document.querySelector('.feedback-actions').getBoundingClientRect();return r.top+44<=bar.top;}),'a focused field is not under the actions');}
  }
  await work.locator('[data-today-back]').click();await expect(work).toBeHidden();await expect(p.locator('.today-queue')).toBeVisible();await expect(p.locator('.today-queue')).toBeFocused();await expect(p.locator('.today-overview')).toBeVisible();
 }
 // Sending from the bottom of a phone page returns to the confirmation and the next work.
 await p.evaluate(()=>document.documentElement.style.fontSize='100%');await p.locator('[data-today-continue] button').click();
 // The form must be ready first: all() does not wait, so an unloaded form would be sent without scores.
 await expect(p.locator('[data-writing-feedback]')).toBeEnabled();
 for(const s of await p.locator('[data-writing-score]').all())await s.selectOption('2');await p.locator('[data-writing-feedback]').fill('Clear work.');await p.locator('[data-writing-grade]').click();
 await expect(work.locator('[data-writing-message]')).toHaveText('Գնահատումն ու մեկնաբանությունն ուղարկված են աշակերտին։');await expect(work.locator('[data-writing-message]')).toBeInViewport();
 await expect(p.locator('[data-today-next]')).toBeInViewport();const before=await work.locator('[data-today-context]').textContent();assert.ok(before);
 await p.locator('[data-today-next]').click();await expect(work.locator('[data-feedback-progress]')).toContainText('0/4');await expect(p.locator('.today-queue')).toBeHidden();
 assert.deepEqual(errors,[]);
});
