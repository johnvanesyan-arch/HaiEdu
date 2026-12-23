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
 await page.locator('[data-activity-refresh]').click();
 await expect(page.locator('[data-activity-counts]')).toContainText(`ձեր կազմած աշխատանքներ՝ ${initial.custom}`);
 return state;
}
const nav=(p,key)=>p.getByTestId('teacher-nav-'+key).filter({visible:true});
async function open(p,key){if(!await nav(p,key).count())await p.getByTestId('teacher-nav-more').click();await nav(p,key).click();}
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
 await expect(p.locator('#teacherReviewRoot [data-today-summary]')).toContainText('2 դասընթացի գրավոր');
 // The count belongs to the menu only, not to the page path built from the menu label.
 await expect(p.locator('.hm-role-breadcrumb')).toContainText('Ստուգում');await expect(p.locator('.hm-role-breadcrumb')).not.toContainText(/\d/);
 await expect(p.locator('[data-activity-refresh]')).toBeHidden();await expect(p.locator('[data-activity-counts]')).toBeHidden();
 await expect(p.locator('[data-today-refresh]').filter({visible:true})).toHaveCount(1);
 const summary=card.locator('summary');await expect(summary).toHaveText('Ձեր կազմած աշխատանքներ՝ 1 սպասում է ստուգման');
 await shot(p,'review-390');await summary.click();
 await expect(card.locator('[data-activity-event]')).toHaveCount(1);
 await expect(card.locator('[data-activity-event="custom-0"]')).toHaveAttribute('href',/taskKind=custom.*taskSubmission=/);
 await p.setViewportSize({width:1280,height:844});await shot(p,'review-1280');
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
