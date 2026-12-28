// My work: one status filter and one refresh across teacher tasks, writing
// assignments and material assignments. Synthetic fixture only; no production
// credentials, learners or writes.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
const origin='https://student-home.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});
async function work(t,{width=1280,large=false,show='',...options}={}) {
  const context=await browser.newContext({viewport:{width,height:900}});t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})(${JSON.stringify(options)});`);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
    if(url.origin!==origin||url.pathname.includes('..'))return route.abort();
    if(url.pathname==='/student-work-list.mjs'&&process.env.STUDENT_WORK_BASELINE_MODULE)return route.fulfill({contentType:'text/javascript',body:await readFile(process.env.STUDENT_WORK_BASELINE_MODULE)});
    try {
      const body=await readFile(new URL('../../web'+url.pathname,import.meta.url));
      return route.fulfill({body,contentType:url.pathname.endsWith('.html')?'text/html':/\.(js|mjs)$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});
    } catch { return route.fulfill({status:404,body:'Not found'}); }
  });
  await page.goto(origin+'/index.html?view=work'+(show?'&show='+show:''));
  if(large)await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  await page.locator('.student-work-toolbar').waitFor();
  return {page,errors};
}
const inboxCalls=page=>page.evaluate(()=>Object.fromEntries(['manage-teacher-task-student-work','manage-writing-assignments','manage-resource-assignments'].map(name=>[name,window.__homeFixture.calls.filter(c=>c.name===name&&c.body.action==='inbox').length])));
const visibleStates=page=>page.locator('.student-work-sources [data-work-state]:visible').evaluateAll(cards=>cards.map(card=>card.dataset.workState));

test('an assignment alert reveals the exact source and enrollment even when another state was selected',async t=>{
 const {page,errors}=await work(t,{workItems:true,combinedWork:true,show:'submitted'});
 const target=await page.evaluate(async()=>{
  const r=await window.__client.functions.invoke('get-student-work',{body:{action:'inbox',payload:{state:'current'}}});
  return r.data.items.find(i=>i.source==='task'&&i.row.state==='returned');
 });
 const url=new URL(page.url());url.searchParams.set('workItem',target.row.id);url.searchParams.set('workSource',target.source);url.searchParams.set('workEnrollment',target.row.context.enrollmentId);
 await page.goto(url.href);
 await expect(page.locator('[data-work-filter="returned"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('heading',{name:target.row.title,exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Շտկել և կրկին ներկայացնել',exact:true})).toBeFocused();
 assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>/submit|save|open/.test(c.body?.action??''))),false,'Revealing a notification never submits, downloads or opens work automatically');
 assert.deepEqual(errors,[]);
});

for(const width of [375,1280]) test(`My work leads with one status filter and one refresh at ${width}px`,async t=>{
  const {page,errors}=await work(t,{width,workItems:true});
  assert.equal(await page.locator('#multiSubjectHome .student-home-welcome').count(),0,'No decorative banner on My work');
  const filters=page.locator('.student-work-filter [data-work-filter]');
  await expect(filters).toHaveText(['Կատարելու · 3','Ներկայացված · 2','Ուսուցչի արձագանքը · 2']);
  assert.deepEqual(await filters.evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-pressed'))),['true','false','false']);
  assert.equal(await page.locator('[data-work-refresh]').count(),1);
  assert.equal(await page.locator('[data-task-refresh],[data-wa-refresh],.assignment-heading [data-assignment-refresh]').count(),0,'Per-source refresh buttons give way to the single refresh');
  const layout=await page.evaluate(()=>{
    const buttons=[...document.querySelectorAll('.student-work-toolbar button')].map(b=>b.getBoundingClientRect());
    return {minTarget:Math.min(...buttons.map(r=>Math.min(r.width,r.height))),overflow:document.documentElement.scrollWidth>innerWidth+1,
      toolbarBeforeSources:Boolean(document.querySelector('.student-work-toolbar').compareDocumentPosition(document.querySelector('.student-work-sources'))&Node.DOCUMENT_POSITION_FOLLOWING),
      splitWords:[...document.querySelectorAll('.student-work-filter button span:first-child')].flatMap(s=>[...s.firstChild.textContent.matchAll(/\p{L}+/gu)].filter(m=>{const r=document.createRange();r.setStart(s.firstChild,m.index);r.setEnd(s.firstChild,m.index+m[0].length);return new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size>1;})).length};
  });
  assert.ok(layout.minTarget>=44,`Toolbar targets stay at least 44px (${layout.minTarget})`);
  assert.equal(layout.overflow,false);assert.equal(layout.toolbarBeforeSources,true);assert.equal(layout.splitWords,0,'Filter labels never break inside a word');
  assert.deepEqual(errors,[]);
});

test('status filter shows one state across all sources and keeps cancelled history visible',async t=>{
  const {page,errors}=await work(t,{workItems:true});
  assert.deepEqual(await visibleStates(page),['todo','todo','todo']);
  await page.locator('[data-work-filter=returned]').click();
  assert.deepEqual(await visibleStates(page),['returned','returned']);
  await expect(page.locator('.student-work-sources h4:visible')).toHaveText(['Լաբորատոր աշխատանքի շտկում','Ստուգված շարադրություն']);
  await expect(page.locator('#studentResourceAssignments .student-work-none')).toHaveText('Այս վիճակով աշխատանք այստեղ չկա։');
  await page.locator('[data-work-filter=submitted]').click();
  assert.deepEqual(await visibleStates(page),['submitted','submitted']);
  assert.equal(await page.locator('[data-work-filter=submitted]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-task-history] summary').click();
  await expect(page.locator('[data-task-history] h4')).toHaveText('Չեղարկված առաջադրանք');
  assert.equal(await page.locator('[data-task-history] article').isVisible(),true,'Cancelled items are never hidden by the status filter');
  assert.deepEqual(errors,[]);
});

test('one refresh reloads every source once and keeps the chosen filter',async t=>{
  const {page,errors}=await work(t,{workItems:true});
  await expect(page.locator('[data-work-count=todo]')).toHaveText(' · 3');
  await page.locator('[data-work-filter=returned]').click();
  const first=await inboxCalls(page);
  await page.locator('[data-work-refresh]').click();
  await page.waitForFunction(previous=>Object.entries(previous).every(([name,count])=>window.__homeFixture.calls.filter(c=>c.name===name&&c.body.action==='inbox').length===count+1),first);
  await expect(page.locator('[data-work-count=returned]')).toHaveText(' · 2');
  assert.equal(await page.locator('[data-work-filter=returned]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await visibleStates(page),['returned','returned']);
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>/submit|save|start-learning-session/.test(c.body?.action??c.name))),false,'Refreshing never writes');
  assert.deepEqual(errors,[]);
});

test('counts mark unloaded pages and stay hidden while a source shows its history',async t=>{
  const {page,errors}=await work(t,{workItems:true,workMore:true});
  await expect(page.locator('[data-work-count=todo]')).toHaveText(' · 3+');
  await page.locator('[data-wa-history] summary').click();
  await page.waitForFunction(()=>window.__homeFixture.calls.some(c=>c.name==='manage-writing-assignments'&&c.body.payload?.state==='history'));
  await expect(page.locator('[data-work-count=todo]')).toHaveText('');
  await page.locator('[data-wa-history] summary').click();
  await expect(page.locator('[data-work-count=todo]')).toHaveText(' · 3+');
  assert.deepEqual(errors,[]);
});

test('an empty My work has no counts noise and still offers the single refresh',async t=>{
  const {page,errors}=await work(t,{width:375});
  await expect(page.locator('[data-work-count=todo]')).toHaveText(' · 0');
  assert.equal(await page.locator('.student-work-none').count(),0,'No filter note when a source has no items at all');
  assert.equal(await page.locator('[data-work-refresh]').isVisible(),true);
  assert.deepEqual(errors,[]);
});

test('compact phone header keeps the account button beside the page title',async t=>{
  const {page,errors}=await work(t,{width:375});
  const m=await page.evaluate(()=>{
    const bar=document.querySelector('main.shell > .topbar'),title=bar.querySelector('h1').getBoundingClientRect(),account=bar.querySelector('.student-account-link').getBoundingClientRect();
    return {height:Math.round(bar.getBoundingClientRect().height),beside:account.left>=title.right-1&&account.top<title.bottom,target:Math.min(account.width,account.height)};
  });
  assert.equal(m.beside,true,'Account button sits beside the title');
  assert.ok(m.height<=120,`Header stays compact (${m.height}px)`);
  assert.ok(m.target>=44);
  assert.deepEqual(errors,[]);
});

// Combined list (get-student-work). Without the endpoint the suites above cover the fallback sections.
const listTitles=page=>page.locator('[data-work-items] .student-work-item:visible h3').allInnerTexts();
for(const width of [375,1280])test(`My work shows one newest-first list with exact counts across sources at ${width}px`,async t=>{
  const {page,errors}=await work(t,{width,workItems:true,combinedWork:true});
  await page.locator('[data-work-items] .student-work-item').first().waitFor();
  assert.equal(await page.locator('.student-work-sources,#studentCustomTasks,#studentWritingAssignments,#studentResourceAssignments').count(),0,'No per-source sections in list mode');
  await expect(page.locator('.student-work-filter [data-work-filter]')).toHaveText(['Կատարելու · 4','Ներկայացված · 2','Ուսուցչի արձագանքը · 2']);
  assert.deepEqual(await listTitles(page),['Ֆիզիկայի չափումներ','Նախագծի պլան','Գրավոր սևագիր','Լրացուցիչ վարժություններ'],'To-do items from all three sources, newest first');
  assert.deepEqual(await page.locator('[data-work-items] .student-work-item').evaluateAll(n=>n.map(e=>e.dataset.workSource)),['task','task','writing','material']);
  await page.locator('[data-work-filter=returned]').click();
  assert.deepEqual(await listTitles(page),['Լաբորատոր աշխատանքի շտկում','Ստուգված շարադրություն']);
  assert.equal(await page.locator('[data-work-items] [data-work-chip=returned]').first().evaluate(e=>getComputedStyle(e).color),'rgb(116, 83, 165)');
  const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,small:[...document.querySelectorAll('.student-work-toolbar button,.student-work-toolbar select,.student-work-item button')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()).filter(r=>r.height<44).length}));
  assert.equal(layout.overflow,false);assert.equal(layout.small,0,'Controls keep 44px targets');
  assert.deepEqual(errors,[]);
});

test('course filter narrows the list and its counts; one refresh reloads the single endpoint',async t=>{
  const {page,errors}=await work(t,{workItems:true,combinedWork:true});
  const select=page.locator('[data-work-course-filter]');await expect(select).toBeVisible();
  await expect(select.locator('option')).toHaveText(['Բոլոր դասընթացները','Ֆիզիկա · 7Ա · Փորձնական դպրոց Ա','Անգլերեն · 7Ա · Փորձնական դպրոց Ա']);
  await select.selectOption({label:'Ֆիզիկա · 7Ա · Փորձնական դպրոց Ա'});
  assert.deepEqual(await listTitles(page),['Ֆիզիկայի չափումներ']);
  await expect(page.locator('.student-work-filter [data-work-filter]')).toHaveText(['Կատարելու · 1','Ներկայացված · 0','Ուսուցչի արձագանքը · 0']);
  const calls=()=>page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-work').length);
  const before=await calls();await page.locator('[data-work-refresh]').click();
  await expect.poll(calls).toBe(before+1);
  assert.notEqual(await select.inputValue(),'','The chosen course survives a refresh');
  assert.equal(await page.evaluate(()=>window.__homeFixture.calls.some(c=>['manage-teacher-task-student-work','manage-writing-assignments','manage-resource-assignments'].includes(c.name))),false,'List mode reads only the combined endpoint');
  assert.deepEqual(errors,[]);
});

for(const width of [390,768,1280])for(const large of [false,true])test(`combined work distinguishes schools and explains materials at ${width}px/${large?'200%':'100%'}`,async t=>{
 const {page,errors}=await work(t,{width,large,workItems:true,combinedWork:true});
 // Keep the shared home fixture intact. Only this read fixture has two schools
 // with matching subject/class/unit names and two material formats.
 await page.evaluate(()=>{
  const original=window.__client.functions.invoke;
  window.__client.functions.invoke=async(name,options)=>{
   const response=await original(name,options);
   if(name!=='get-student-work'||options.body.payload?.state==='history')return response;
   const task=response.data.items.find(i=>i.source==='task'),material=response.data.items.find(i=>i.source==='material');
   const scope={subjectNameHy:'Առարկա',className:'7Ա',unitTitleHy:'Համեմատվող թեմա',academicYearLabel:'2026–2027',teacherName:'Ուսուցիչ Ա'};
   const rows=[
    {...task,row:{...task.row,...scope,schoolName:'Դպրոց Ա',title:'Առաջադրանք Ա'}},
    {...task,row:{...task.row,...scope,id:'second-school-task',schoolName:'Դպրոց Բ',academicYearLabel:'2027–2028',title:'Առաջադրանք Բ',context:{...task.row.context,enrollmentId:'second-school-enrollment'}}},
    ...['pdf','link'].map(format=>({...material,row:{...material.row,...scope,status:'assigned',schoolName:'Դպրոց Ա',id:'material-'+format,context:task.row.context,material:{...material.row.material,definition:{...material.row.material.definition,format,title:'Նյութ '+format}}}})),
   ];
   return {data:{...response.data,items:rows}};
  };
 });
 await page.locator('[data-work-refresh]').click();
 const courses=page.locator('[data-work-course-filter]');
 await expect(courses.locator('option')).toHaveText(['Բոլոր դասընթացները','Առարկա · 7Ա · Դպրոց Ա · 2026–2027','Առարկա · 7Ա · Դպրոց Բ · 2027–2028']);
 const cards=page.locator('[data-work-items] .student-work-item');
 await expect(cards).toHaveCount(4);
 await expect(cards.first().locator('.student-work-context')).toHaveText('Ուսուցչից · Առարկա · 7Ա · Դպրոց Ա · 2026–2027');
 await expect(cards.first().locator('.student-work-meta')).toContainText('Ուսուցիչ Ա');
 const explanation='Նյութը բացելը կամ ներբեռնելը չի համարվում կատարված աշխատանք։';
 await expect(page.locator('[data-work-material-explanation]')).toHaveText([explanation,explanation]);
 await expect(page.locator('[data-work-source=material] [data-work-open]')).toHaveText(['Ներբեռնել PDF','Բացել նյութը']);
 await courses.selectOption('second-school-enrollment');
 await expect(page.locator('[data-work-items] h3')).toHaveText(['Առաջադրանք Բ']);
 await expect(page.locator('[data-work-count=todo]')).toHaveText(' · 1');
 await courses.selectOption('');
 await page.evaluate(()=>document.fonts.ready);
 const {wordBreaks}=await import('../fixtures/word-boundaries.mjs');
 assert.deepEqual(await wordBreaks(page,'[data-work-items] h3,[data-work-items] button,.student-work-context,.student-work-meta,[data-work-material-explanation]'),[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 assert.equal(await page.locator('[data-work-items] [data-work-state=submitted]').count(),0,'Opening-only resources do not acquire a submission state');
 if(process.env.STUDENT_CLARITY_SCREENSHOTS_DIR){
  await mkdir(process.env.STUDENT_CLARITY_SCREENSHOTS_DIR,{recursive:true});
  await page.locator('[data-work-source=material]').first().scrollIntoViewIfNeeded();
  await page.screenshot({path:process.env.STUDENT_CLARITY_SCREENSHOTS_DIR+`/combined-clarity-${width}-${large?32:16}.jpg`,type:'jpeg',quality:55,fullPage:false});
 }
 assert.deepEqual(errors,[]);
});

test('a source that fails is named, counts are withheld and the rest of the list stays usable',async t=>{
  const {page,errors}=await work(t,{workItems:true,combinedWork:true,combinedWorkSourceFail:'writing'});
  await expect(page.locator('.student-work-unavailable')).toHaveText('Չհաջողվեց բեռնել՝ Գրավոր առաջադրանք։ Սեղմեք «Թարմացնել»։ Թարմացնել');
  assert.equal(await page.getByTestId('work-nothing-to-do').count(),0);
  await expect(page.locator('[data-work-count=todo]')).toHaveText('');
  assert.deepEqual(await listTitles(page),['Ֆիզիկայի չափումներ','Նախագծի պլան','Լրացուցիչ վարժություններ']);
  assert.deepEqual(errors,[]);
});

test('unloaded pages mark counts with + and history shows cancelled work without actions',async t=>{
  const {page,errors}=await work(t,{workItems:true,combinedWork:true,workMore:true});
  await expect(page.locator('[data-work-count=todo]')).toHaveText(' · 4+');
  await page.getByTestId('work-past').locator(':scope > summary').click();await page.locator('[data-work-history] summary').click();
  await expect(page.locator('[data-work-history-items] h3')).toHaveText(['Չեղարկված առաջադրանք']);
  assert.equal(await page.locator('[data-work-history-items] [data-work-state]').count(),0,'Cancelled work is never counted or filtered');
  assert.deepEqual(errors,[]);
});

test('opening a writing assignment from the list uses its existing open request and lands on the pinned task',async t=>{
  const {page,errors}=await work(t,{width:375,workItems:true,combinedWork:true});
  await page.locator('[data-work-items] .student-work-item').filter({hasText:'Գրավոր սևագիր'}).getByRole('button',{name:'Շարունակել գրելը'}).click();
  await page.waitForURL(url=>new URL(url).searchParams.get('tab')==='writing');
  const url=new URL(page.url());assert.equal(url.searchParams.get('writingTask'),'76000000-0000-4000-8000-000000000620');assert.equal(url.searchParams.get('enrollment'),'76000000-0000-4000-8000-000000000006');
  assert.deepEqual(errors,[]);
});

test('without the combined endpoint My work falls back to the three source sections',async t=>{
  const {page,errors}=await work(t,{workItems:true,combinedWork:'unavailable'});
  await page.locator('.student-work-sources').waitFor();
  await expect(page.locator('.student-work-filter [data-work-filter]')).toHaveText(['Կատարելու · 3','Ներկայացված · 2','Ուսուցչի արձագանքը · 2']);
  assert.equal(await page.locator('[data-work-items]').count(),0);
  assert.deepEqual(errors,[]);
});

test('list buttons keep the per-source selectors that production acceptance uses',async t=>{
  const {page,errors}=await work(t,{workItems:true,combinedWork:true});
  await page.locator('[data-work-items] .student-work-item').first().waitFor();
  await expect(page.locator('[data-assignment-open="76000000-0000-4000-8000-000000000630"]')).toBeVisible();
  await expect(page.locator('[data-wa-open="76000000-0000-4000-8000-000000000610"]')).toBeVisible();
  await expect(page.locator('[data-task-body] article').filter({hasText:'Նախագծի պլան'}).locator('[data-task-open]')).toBeVisible();
  assert.deepEqual(errors,[]);
});

// Production acceptance (writing delivery) reuses an approved task the QA learner already
// finished, so the new assignment arrives as «reviewed» and sits under its own state tab,
// not the default «To do». The acceptance must open that tab, in list and fallback mode.
for(const combinedWork of [true,false])test(`a reviewed writing assignment is found under its state tab (${combinedWork?'combined list':'fallback sections'})`,async t=>{
  const {workBucket}=await import('../../web/student-work-hub.mjs');
  const {page,errors}=await work(t,{workItems:true,combinedWork});
  const title=page.locator('h3,h4',{hasText:'Ստուգված շարադրություն'});
  await page.locator('[data-work-filter="todo"][aria-pressed="true"]').waitFor();
  await expect(title,'Not shown on the default «To do» tab').toBeHidden();
  // The acceptance step: choose the item's state tab, then find its writing button.
  await page.locator(`[data-work-filter="${workBucket('writing','reviewed')}"]`).click();
  await expect(page.locator('article',{has:title}).locator('[data-wa-open]')).toBeVisible();
  assert.deepEqual(errors,[]);
});

for(const combinedWork of [true,false])test(`feedback links retain reviewed and correction status (${combinedWork?'combined':'fallback'})`,async t=>{
 const {page,errors}=await work(t,{workItems:true,combinedWork,show:'returned'});
 await expect(page.locator('[data-work-filter=returned]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-work-status=returned] [data-task-open]')).toHaveText('Շտկել և կրկին ներկայացնել');
 await expect(page.locator('[data-work-status=reviewed]')).toContainText('Ստուգված է');
 if(combinedWork)await expect(page.locator('[data-work-status=reviewed] [data-wa-open]')).toHaveText('Դիտել ուսուցչի արձագանքը');
 await page.locator('[data-work-filter=submitted]').click();
 assert.equal(new URL(page.url()).searchParams.get('show'),'submitted');
 await page.reload();await expect(page.locator('[data-work-filter=submitted]')).toHaveAttribute('aria-pressed','true');
 assert.deepEqual(errors,[]);
});

for(const combinedWork of [true,false])for(const width of [390,768,1280])test(`My work retains whole Armenian words and writing cards at ${width}px/200% (${combinedWork?'combined':'fallback'})`,async t=>{
 const {page,errors}=await work(t,{width,large:true,workItems:true,combinedWork});
 await page.evaluate(()=>document.fonts.ready);
 for(const filter of ['todo','submitted','returned']){
  await page.locator(`[data-work-filter=${filter}]`).click();
  const metrics=await page.evaluate(()=>{
   const splits=[];
   for(const el of document.querySelectorAll('main.shell>.topbar h1,#studentWork h2,#studentWork h3,#studentWork h4,#studentWork button,#mySubjects h2,.student-writing-card h3,.student-writing-card a,.student-writing-card summary')){
    if(!el.getClientRects().length)continue;
    const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(walk.nextNode()){const n=walk.currentNode;for(const m of n.textContent.matchAll(/[\u0531-\u0587]+/gu)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);if(new Set([...r.getClientRects()].filter(x=>x.width).map(x=>Math.round(x.top))).size>1)splits.push(m[0]);}}
   }
   return{splits,overflow:document.documentElement.scrollWidth>innerWidth+1,outside:[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+1).slice(-12).map(e=>({tag:e.tagName,class:e.className,text:e.textContent.slice(0,60),width:e.getBoundingClientRect().width})),clipped:[...document.querySelectorAll('#studentWork button,.student-writing-card a')].filter(el=>el.getClientRects().length&&el.scrollWidth>el.clientWidth+1).map(el=>el.textContent)};
  });
  assert.deepEqual(metrics.splits,[],JSON.stringify(metrics));assert.equal(metrics.overflow,false,JSON.stringify(metrics));assert.deepEqual(metrics.clipped,[]);
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+`/student-work-${combinedWork?'combined':'fallback'}-${width}-200-${filter}.png`,fullPage:true});}
 }
 assert.deepEqual(errors,[]);
});

// Student round one: one list, earlier work folded, one honest empty message, an open task alone.
test('My work shows one school and year without repeating them and folds everything that is not current',async t=>{
 const {page,errors}=await work(t,{width:390,workItems:true,combinedWork:true});
 await expect(page.locator('[data-work-items] .student-work-context').first()).toHaveText('Ուսուցչից · Ֆիզիկա · 7Ա');
 const order=await page.locator('[data-work-items] .student-work-item').first().evaluate(card=>[...card.children].map(e=>e.tagName+'.'+e.className));
 assert.ok(order[0].startsWith('H3'),'The title leads the card');
 for(const fold of ['work-past','work-writing'])await expect(page.getByTestId(fold)).not.toHaveAttribute('open');
 await expect(page.locator('#mySubjects')).toBeHidden();
 await page.getByTestId('work-writing').locator(':scope > summary').click();
 await expect(page.locator('#mySubjects .amp-subject-card').first()).toBeVisible();
 await expect(page.getByRole('button',{name:'Թարմացնել',exact:true})).toBeVisible();
 assert.deepEqual(errors,[]);
});
test('nothing to do is one message with one way on, and never hides a failed or partly loaded list',async t=>{
 const empty=await work(t,{width:390,combinedWork:true,workEmpty:true});
 const message=empty.page.getByTestId('work-nothing-to-do');
 await expect(message.getByRole('heading')).toHaveText('Կատարելու աշխատանք չկա');
 await expect(message.getByRole('link',{name:'Շարունակել ուսումը',exact:true})).toHaveAttribute('href','./index.html');
 assert.equal(await empty.page.locator('[data-work-items] > *').count(),1);
 await empty.page.locator('[data-work-filter=submitted]').click();await expect(message).toHaveCount(0);
 assert.deepEqual(empty.errors,[]);
 for(const options of [{combinedWorkSourceFail:'writing'},{workMore:true}]){
  const {page,errors}=await work(t,{width:390,combinedWork:true,workEmpty:true,...options});
  await page.locator('[data-work-items] > *').first().waitFor();
  assert.equal(await page.getByTestId('work-nothing-to-do').count(),0,JSON.stringify(options));
  assert.deepEqual(errors,[]);
 }
});
test('a failed source offers its own retry, which reads the list again',async t=>{
 const {page,errors}=await work(t,{workItems:true,combinedWork:true,combinedWorkSourceFail:'writing'});
 const calls=()=>page.evaluate(()=>window.__homeFixture.calls.filter(c=>c.name==='get-student-work'&&c.body.action==='inbox').length);
 await page.locator('.student-work-unavailable').waitFor();const before=await calls();
 await page.locator('[data-work-retry]').click();await expect.poll(calls).toBe(before+1);
 assert.deepEqual(errors,[]);
});

test('with one course the states and the refresh share one row on a phone',async t=>{
 const {page,errors}=await work(t,{width:390,combinedWork:true,workEmpty:true});
 await page.getByTestId('work-nothing-to-do').waitFor();await page.evaluate(()=>document.fonts.ready);
 for(const width of [390,360]){
  await page.setViewportSize({width,height:844});
  const tops=await page.locator('.student-work-filter [data-work-filter]').evaluateAll(n=>n.map(e=>Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size,1,width+': '+tops);
  const [filter,refresh]=await Promise.all([page.locator('.student-work-filter').boundingBox(),page.locator('[data-work-refresh]').boundingBox()]);
  if(width===390)assert.ok(refresh.x>=filter.x+filter.width&&refresh.y<filter.y+filter.height,JSON.stringify({width,filter,refresh}));
 }
 assert.deepEqual(errors,[]);
});

test('My work fits a 320px phone with 200% text',async t=>{
 const {page,errors}=await work(t,{width:320,large:true,workItems:true});await page.evaluate(()=>document.fonts.ready);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1);assert.deepEqual(errors,[]);
});
