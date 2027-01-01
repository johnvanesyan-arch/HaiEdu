// Course page focus: three primary sections, current work first, no decorative
// banner on the course tab and phone skill cards. Synthetic fixture only; no
// production credentials, learners or writes.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {courseAssessmentWork,expectQuestionCounts} from '../../scripts/course-assessment-work.mjs';
import {failed,early,passed as passedUnit} from '../fixtures/course-results.mjs';
const origin='https://student-home.test';
const id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();});
async function course(t,{width=1280,height=900,tab='',unit=8,dashboardState,baseTextSize=100,files={},...options}={}) {
  const context=await browser.newContext({viewport:{width,height}});t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  // Install and tailor the read fixture in one script so initialization order is deterministic.
  await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})(${JSON.stringify(options)});
    {const state=${JSON.stringify(dashboardState??null)};if(state){const original=window.__client.functions.invoke;window.__client.functions.invoke=async(name,args)=>{const result=await original(name,args);if(name==='get-student-dashboard'&&!args?.body?.navigation&&result.data)result.data={...result.data,...state};return result;};}}`);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
    if(files[url.pathname])return route.fulfill({contentType:'text/javascript',body:files[url.pathname]});
    if(url.origin!==origin||url.pathname.includes('..'))return route.abort();
    try {
      const body=await readFile(url.pathname==='/course-page.js'&&process.env.STUDENT_COURSE_SOURCE_OVERRIDE||new URL('../../web'+url.pathname,import.meta.url));
      return route.fulfill({body,contentType:url.pathname.endsWith('.html')?'text/html':/\.(js|mjs)$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});
    } catch { return route.fulfill({status:404,body:'Not found'}); }
  });
  const params=new URLSearchParams({enrollment:id(6),release:id(7),unit:id(unit)});
  if(tab)params.set('tab',tab);
  await page.goto(origin+'/course.html?'+params);
  await page.waitForFunction(()=>document.querySelector('#courseContent .course-tabs')&&document.getElementById('courseLoading').classList.contains('hidden'));
  await page.evaluate(()=>document.fonts.ready);
  if(baseTextSize!==100)await page.evaluate(scale=>{document.documentElement.style.fontSize=(parseFloat(getComputedStyle(document.documentElement).fontSize)*scale/100)+'px';},baseTextSize);
  return {page,errors};
}
const noLearningWrites=page=>page.evaluate(()=>window.__homeFixture.calls.some(c=>['start-learning-session','submit-answer'].includes(c.name)));

for(const width of [375,1280]) test(`course tab leads with current work under three primary sections at ${width}px`,async t=>{
  const {page,errors}=await course(t,{width});
  const primary=page.locator('.course-tabs-primary a'),secondary=page.locator('.course-tabs-secondary a');
  await expect(primary).toHaveText(['Դասընթաց','Գնահատումներ','Առաջընթաց']);
  await expect(secondary).toHaveText(['Ուղեցույցներ','Գրավոր աշխատանքներ']);
  assert.equal(await page.locator('.course-tabs a[aria-current=page]').innerText(),'Դասընթաց');
  const hrefs=await secondary.evaluateAll(links=>links.map(a=>new URL(a.href)));
  assert.equal(hrefs[0].searchParams.get('tab'),'guides');assert.equal(hrefs[1].searchParams.get('tab'),'writing');
  for(const url of hrefs)assert.equal(url.searchParams.get('unit'),id(8));
  assert.equal(await page.locator('.student-course-hero').count(),0,'The course tab has no decorative banner');
  const layout=await page.evaluate(()=>{
    const nav=document.querySelector('#courseContent .course-tabs'),resume=document.querySelector('.course-active-session'),skills=document.querySelector('#courseSkills'),more=document.querySelector('.course-tabs-more');
    const tops=[...document.querySelectorAll('.course-tabs-primary a')].map(a=>Math.round(a.getBoundingClientRect().top));
    const targets=[...document.querySelectorAll('.course-tabs a')].map(a=>a.getBoundingClientRect()).map(r=>Math.min(r.width,r.height));
    return {resumeFollowsNav:nav.nextElementSibling===resume,resumeBeforeSkills:Boolean(resume.compareDocumentPosition(skills)&Node.DOCUMENT_POSITION_FOLLOWING),moreLast:document.querySelector('#courseContent').lastElementChild===more,
      oneRow:new Set(tops).size===1,minTarget:Math.min(...targets),clipped:[...document.querySelectorAll('.course-tabs a')].filter(a=>a.scrollWidth>a.clientWidth+1).length,
      bar:document.querySelector('.course-session-bar')?.getAttribute('aria-hidden'),barWidth:document.querySelector('.course-session-bar > span')?.style.width,
      overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  assert.equal(layout.resumeFollowsNav,true,'Current work comes directly after the section navigation');
  assert.equal(layout.resumeBeforeSkills,true);assert.equal(layout.moreLast,true,'Guides and written work close the page');
  assert.equal(layout.oneRow,true,'Three primary sections share one row');
  assert.ok(layout.minTarget>=44,`Section links keep 44px targets (${layout.minTarget})`);
  assert.equal(layout.clipped,0);
  assert.equal(layout.bar,'true');assert.equal(layout.barWidth,'38%');
  assert.equal(layout.overflow,false);
  const resume=page.locator('.course-active-session a.course-resume');
  await expect(resume).toHaveText('Շարունակել · Վարժանք');
  assert.match(await resume.getAttribute('href'),/action=practice/);
  await expect(page.locator('.course-data-section .student-course-readiness strong')).toHaveText('2 / 5');
  assert.equal(await noLearningWrites(page),false);
  assert.deepEqual(errors,[]);
});

test('phone skills render as compact accessible rows while desktop keeps the table',async t=>{
  const {page,errors}=await course(t,{width:375,active:false});
  const table=page.getByTestId('skills-needed').locator('.course-table');
  assert.equal(await table.getAttribute('role'),'table');
  const skillRows=await table.locator('tbody tr').count();assert.ok(skillRows>0);
  assert.equal(await table.getByRole('row').count(),skillRows+1,'Header and skill rows keep their table-row role in the compact layout');
  const phone=await page.evaluate(()=>{
    const row=document.querySelector('.course-table tbody tr'),head=document.querySelector('.course-table thead').getBoundingClientRect(),cells=[...row.children];
    return {display:getComputedStyle(row).display,height:row.getBoundingClientRect().height,score:cells[1].getBoundingClientRect(),headWidth:head.width,
      badge:cells[2].getBoundingClientRect(),action:cells[3].getBoundingClientRect(),name:cells[0].getBoundingClientRect(),
      overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  assert.equal(phone.display,'flex');assert.ok(phone.height<=130,`Compact row (${phone.height}px)`);assert.ok(phone.headWidth<=1,'Column headings stay available to assistive technology only');
  const middle=r=>r.top+r.height/2;
  assert.ok(Math.abs(middle(phone.name)-middle(phone.action))<=2&&phone.action.left>=phone.name.right,'The practice action sits beside the skill name');
  assert.ok(phone.score.top>=phone.name.bottom&&phone.badge.left>=phone.score.right,'Score and readiness share the second line');
  assert.equal(phone.overflow,false);
  await expect(page.locator('.course-table tbody tr').first().getByRole('link',{name:'Վարժանք',exact:true})).toBeVisible();
  await page.setViewportSize({width:1280,height:900});
  assert.equal(await page.locator('.course-table tbody tr').first().evaluate(row=>getComputedStyle(row).display),'table-row');
  await expect(table.locator('thead')).toBeVisible();
  assert.deepEqual(errors,[]);
});

test('Progress keeps its result banner, guides open under their own heading and secondary sections show the current page',async t=>{
  const progress=await course(t,{width:375,tab:'progress'});
  await expect(progress.page.locator('.student-course-hero')).toBeVisible();
  await expect(progress.page.locator('.student-course-hero .student-course-readiness strong')).toHaveText('2 / 5');
  assert.equal(await progress.page.locator('.course-tabs a[aria-current=page]').innerText(),'Առաջընթաց');
  const guides=await course(t,{width:375,tab:'guides'});
  await expect(guides.page.locator('.student-course-hero')).toHaveCount(0);
  await expect(guides.page.locator('#unitGuidesTitle')).toBeVisible();
  assert.equal(await guides.page.locator('.course-tabs-secondary a[aria-current=page]').innerText(),'Ուղեցույցներ');
  assert.equal(await guides.page.locator('.course-tabs-primary a[aria-current=page]').count(),0);
  await expect(guides.page.locator('.course-tabs-primary a')).toHaveCount(3);
  assert.deepEqual([...progress.errors,...guides.errors],[]);
});

test('one unit picker under the title lists every unit whole and marks the open one',async t=>{
  const titles=['Նյութի կառուցվածքը','Մեխանիկական շարժում','Մարմինների փոխազդեցությունը','Աշխատանք և հզորություն','Ես աշխարհում․ իմ բնավորությունն ու հագուստի ոճը','Ճնշում։ Ճնշումն առօրյա կյանքում և տեխնիկայում'];
  const contexts=titles.map((unitTitleHy,n)=>({enrollmentId:id(6),curriculumReleaseId:id(7),unitId:n===4?id(8):id(500+n),subjectProgramId:id(9),unitSequence:n+1,subjectCode:'english',subjectNameHy:'Անգլերեն',gradeLabelHy:'7-րդ դասարան',gradeNumber:7,unitTitleHy,className:'7Ա',schoolName:'Փորձնական դպրոց Ա',academicYearLabel:'2026–2027',releaseNumber:1}));
  const {page,errors}=await course(t,{width:375,contexts});
  const picker=page.getByTestId('unit-picker'),units=page.locator('.course-chapters a');
  await expect(picker).toHaveJSProperty('open',false);await expect(units.first()).toBeHidden();
  assert.equal(await page.locator('main.shell > .topbar').getByTestId('unit-picker').count(),1,'The picker belongs to the page title');
  await picker.locator('summary').focus();await page.keyboard.press('Enter');
  await expect(units).toHaveText(titles);await expect(units.nth(4)).toHaveAttribute('aria-current','page');
  for(const scale of [100,200]){
    const list=await page.evaluate(scale=>{document.documentElement.style.fontSize=scale+'%';return {
      clipped:[...document.querySelectorAll('.course-chapters a')].some(a=>{const b=a.getBoundingClientRect();return a.scrollWidth>a.clientWidth+1||b.left<0||b.right>innerWidth||b.height<44;}),
      overflow:document.documentElement.scrollWidth>innerWidth+1};},scale);
    assert.deepEqual(list,{clipped:false,overflow:false},scale+'%');
  }
  await Promise.all([page.waitForURL(url=>new URL(url).searchParams.get('unit')===id(501)),units.nth(1).click()]);
  await expect(page.locator('#courseTitle')).toHaveText(titles[1]);
  await expect(picker).toHaveCount(1);await expect(picker).toHaveJSProperty('open',false);
  await expect(page.locator('.course-chapters a[aria-current=page]')).toHaveText(titles[1]);
  assert.equal(await noLearningWrites(page),false);
  assert.deepEqual(errors,[]);
});
test('a course with one unit shows no picker',async t=>{
  const {page,errors}=await course(t,{width:390,contexts:[{enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8),subjectProgramId:id(9),unitSequence:1,subjectCode:'biology',subjectNameHy:'Կենսաբանություն',gradeLabelHy:'7-րդ դասարան',gradeNumber:7,unitTitleHy:'Միակ բաժին',className:'7Ա',schoolName:'Դպրոց',academicYearLabel:'2026–2027',releaseNumber:1}]});
  await expect(page.locator('#courseTitle')).toHaveText('Միակ բաժին');await expect(page.getByTestId('unit-picker')).toHaveCount(0);
  assert.deepEqual(errors,[]);
});

test('compact phone header and secondary links at the end keep the continue action on the first screen',async t=>{
  const {page,errors}=await course(t,{width:375,height:812});
  const m=await page.evaluate(()=>{
    const bar=document.querySelector('main.shell > .topbar'),back=document.getElementById('courseCollectionLink'),account=bar.querySelector('.student-account-link');
    const resume=document.querySelector('.course-resume').getBoundingClientRect(),nav=document.querySelector('.amp-mobile-nav').getBoundingClientRect();
    const more=document.querySelector('.course-tabs-more'),session=document.querySelector('.course-active-session');
    return {header:Math.round(bar.getBoundingClientRect().height),sameRow:Math.abs(back.getBoundingClientRect().top-account.getBoundingClientRect().top)<=1,
      backBeforeTitle:back.getBoundingClientRect().bottom<=bar.querySelector('h1').getBoundingClientRect().top+1,
      resumeBottom:Math.round(resume.bottom),navTop:Math.round(nav.top),moreLast:session.parentElement.lastElementChild===more,
      moreLabel:more.getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  assert.equal(m.sameRow,true,'Back link and account share one row');
  assert.equal(m.backBeforeTitle,true);
  assert.ok(m.header<=240,`Course header stays compact (${m.header}px)`);
  assert.ok(m.resumeBottom<=m.navTop,`Continue (${m.resumeBottom}px) is fully visible above the mobile navigation (${m.navTop}px)`);
  assert.equal(m.moreLast,true,'Guides and written work close the page');
  assert.equal(m.moreLabel,'Լրացուցիչ բաժիններ');
  assert.equal(m.overflow,false);
  assert.deepEqual(errors,[]);
});

test('a skill with too few answers shows the server status instead of needing strengthening',async t=>{
  const {page,errors}=await course(t,{width:375,fewAnswers:true});
  const badge=page.locator('.course-table tbody [data-readiness=insufficient].student-evidence-badge');
  await expect(badge).toHaveText('Դեռ քիչ պատասխաններ');
  assert.equal(await badge.getAttribute('data-readiness'),'insufficient');
  assert.deepEqual(await badge.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color]),['rgb(238, 241, 235)','rgb(88, 105, 95)']);
  await expect(page.getByTestId('skills-needed').locator('tbody tr').first().locator('.student-evidence-badge')).toHaveText('Դեռ քիչ պատասխաններ');
  await expect(page.getByTestId('skills-needed').locator('tbody tr').last().locator('.student-evidence-badge')).toHaveText('Ամրապնդում է պետք');
  assert.deepEqual(errors,[]);
});


// Phase 2c (7 November review): the unit is the title, the chapter row shows when more
// chapters are scrolled away, and Progress no longer repeats the current-work card.
// Section links stay on every tab (production acceptance navigates through them).
test('course page titles the unit and keeps course, class, school and year in its context line',async t=>{
  const {page,errors}=await course(t,{width:390,height:844});
  const title=await page.locator('#courseTitle').innerText(), subtitle=await page.locator('#courseSubtitle').innerText();
  assert.doesNotMatch(title,/ · /,'Title is the unit only: '+title);
  assert.match(subtitle,/^Անգլերեն · 7-րդ դասարան · /);
  assert.match(subtitle,/7Ա · Փորձնական դպրոց Ա · 2026–2027$/,'The authorized school distinguishes the otherwise matching class');
  assert.doesNotMatch(subtitle,/Թողարկում/,'Release metadata is not part of the context line');
  // The longest pilot unit title still needs three lines at 390px (four before, with the course in front).
  assert.ok(await page.locator('#courseTitle').evaluate(e=>e.getBoundingClientRect().height<=3*parseFloat(getComputedStyle(e).lineHeight)+2),'Title within three lines at 390px');
  assert.deepEqual(errors,[]);
});
test('Progress drops the current-work card; every tab keeps the section links',async t=>{
  for (const tab of ['course','assessment','progress','guides','writing']) {
    const {page,errors}=await course(t,{width:390,height:844,tab});
    await page.locator('.course-tabs-primary').waitFor();
    for (const section of ['assessment','progress','guides','writing']) assert.equal(await page.locator(`.course-tabs a[href*="tab=${section}"]`).count(),1,tab+' links '+section);
    if (['course','assessment'].includes(tab)) await expect(page.locator('.course-active-session')).toBeVisible();
    if (tab==='progress') assert.equal(await page.locator('.course-active-session').count(),0,'No current-work card on Progress');
    assert.deepEqual(errors,[]);
  }
});

// 16.5B review B7: the unit a student opens becomes the one Home reopens on.
test('opening a unit records it as this account\'s last unit for Home, and Home reopens there',async t=>{
  const {page,errors}=await course(t,{unit:10});
  assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('haiedu.lastLearningSelection'))),{userId:id(90),enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(10)});
  await page.goto(origin+'/index.html');await page.locator('.student-continue').waitFor();
  assert.match(await page.locator('.student-continue').getAttribute('href'),new RegExp('unit='+id(10)));
  assert.equal(new URL(page.url()).searchParams.get('unit'),id(10));
  assert.equal(await noLearningWrites(page),false);
  assert.deepEqual(errors,[]);
});

// Real governed rendering with isolated read fixtures: no learning operations.
const lockText={course:'Կրկնությունից հետո',assessment:'Կրկնությունից հետո'};
for(const tab of ['course','assessment'])for(const subject of ['english','biology']) {
  const skill={id:id(70),code:'S1',nameHy:'Synthetic required skill',requiredForReadiness:true};
  const contexts=[{enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8),subjectProgramId:id(9),unitSequence:1,subjectCode:subject,subjectNameHy:subject,gradeLabelHy:'7-րդ դասարան',gradeNumber:7,unitTitleHy:'Synthetic governed unit',className:'Synthetic class',schoolName:'Synthetic school',academicYearLabel:'2026–2027',releaseNumber:1}];
  for(const gate of [
    {name:'initial readiness permits Mastery',state:null,ready:true,allowed:true},
    {name:'required Review overrides ready skills',state:'review_required_attempt_2',ready:true,allowed:false,review:true},
    {name:'partial required Review stays resumable',state:'review_required_attempt_2',ready:true,allowed:false,active:true},
    {name:'completed required Review permits retry despite readiness',state:'mastery_retry_2_ready',ready:false,allowed:true},
    {name:'passed Mastery remains terminal',state:'mastery_passed',ready:true,allowed:false},
    {name:'final failure remains terminal',state:'mastery_failed_final',ready:true,allowed:false},
  ])test(`Mastery lifecycle gate ${subject} ${tab}: ${gate.name}`,async t=>{
    const activeSession=gate.active?{id:'synthetic-review',mode:'chapter_review',answered:1,planned:2,policyBindingId:'synthetic-binding'}:null;
    const {page,errors}=await course(t,{tab,contexts,active:false,dashboardState:{activeSession,skills:[{...skill,ready:gate.ready}],lifecycle:gate.state?{state:gate.state}:null}});
    const mastery=page.getByTestId('open-mastery_check');
    await expect(mastery).toHaveCount(gate.allowed?1:0);
    if(gate.review){await expect(page.getByTestId('open-chapter_review')).toBeVisible();await expect(page.locator('#courseContent')).toContainText(lockText[tab]);}
    if(gate.active)await expect(page.getByRole('link',{name:'Շարունակել · Գլխի կրկնություն',exact:true})).toBeVisible();
    assert.equal(await noLearningWrites(page),false);assert.deepEqual(errors,[]);
  });
}

for(const width of [390,768,1280])for(const tab of ['course','assessment'])test(`required Review lock layout ${tab} ${width}px at 200% text`,async t=>{
  const {page,errors}=await course(t,{width,tab,active:false,baseTextSize:200,dashboardState:{activeSession:null,lifecycle:{state:'review_required_attempt_2'},skills:[{id:id(70),code:'S1',nameHy:'Synthetic required skill',requiredForReadiness:true,ready:true}]}});
  await expect(page.getByTestId('open-mastery_check')).toHaveCount(0);
  const review=page.getByTestId('open-chapter_review');await expect(review).toBeVisible();
  const message=page.getByText(lockText[tab],{exact:true});await expect(message).toBeVisible();
  const layout=await page.evaluate(lock=>{const text=[...document.querySelectorAll('p')].find(e=>e.textContent===lock);const link=document.querySelector('[data-testid=open-chapter_review]');const nodes=[text,link];return {viewport:innerWidth,document:document.documentElement.scrollWidth,rootFont:parseFloat(getComputedStyle(document.documentElement).fontSize),clipped:nodes.some(e=>e.scrollWidth>e.clientWidth+1),outside:nodes.some(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth+1;})};},lockText[tab]);
  assert.ok(layout.rootFont>=32,'Root text actually doubles');assert.ok(layout.document<=layout.viewport+1,JSON.stringify(layout));assert.equal(layout.clipped,false);assert.equal(layout.outside,false);assert.deepEqual(errors,[]);assert.equal(await noLearningWrites(page),false);
});

for(const width of [390,768,1280])for(const tab of ['course','writing'])test(`course context identifies its authorized school safely at ${width}px/200% on ${tab}`,async t=>{
  const schoolName='Փորձնական դպրոց Ա <b>Անվանում</b>',contexts=[{
    enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8),subjectProgramId:id(9),unitSequence:1,
    subjectCode:'english',subjectNameHy:'Անգլերեն',gradeLabelHy:'7-րդ դասարան',gradeNumber:7,
    unitTitleHy:'Սինթետիկ բաժին',className:'7Ա',schoolName,academicYearLabel:'2026–2027',releaseNumber:1
  }];
  const {page,errors}=await course(t,{width,tab,contexts,active:false,baseTextSize:200});
  const subtitle=page.locator('#courseSubtitle');await expect(subtitle).toBeVisible();
  await expect(subtitle).toHaveText('Անգլերեն · 7-րդ դասարան · 7Ա · '+schoolName+' · 2026–2027');
  assert.equal(await subtitle.locator('b').count(),0,'school labels render as text, not HTML');
  const metrics=await subtitle.evaluate(el=>{
    const r=el.getBoundingClientRect(),words=[];
    for(const node of el.childNodes)if(node.nodeType===Node.TEXT_NODE)for(const match of node.textContent.matchAll(/\S+/gu)){
      const range=document.createRange();range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
      const boxes=[...range.getClientRects()].filter(b=>b.width>0&&b.height>0);if(boxes.length>1)words.push(match[0]);
    }
    return {width:innerWidth,scroll:document.documentElement.scrollWidth,subtitleWidth:r.width,splitWords:words};
  });
  assert.ok(metrics.scroll<=width+1,JSON.stringify(metrics));assert.ok(metrics.subtitleWidth>100,JSON.stringify(metrics));
  assert.deepEqual(metrics.splitWords,[],JSON.stringify(metrics));
  assert.equal(await noLearningWrites(page),false);assert.deepEqual(errors,[]);
});

const recognizedDashboard=()=>({activeSession:null,baseline:{id:id(95),curriculumReleaseId:id(96),correct:12,answered:16,percent:75,assessmentResult:{schemaVersion:'haiedu-assessment-result-v2',passed:true,score:{correct:12,answered:16,percent:75},groups:[]}},baselineRecognition:{mappingId:id(93),compatibilityVersionId:id(94),sourceSessionId:id(95),sourceReleaseId:id(96),targetReleaseId:id(7),sourceEnrollmentId:id(6),targetEnrollmentId:id(6),scope:'baseline_prerequisite_only',carriesMastery:false}});
for(const width of [390,1280])for(const scale of [100,200])for(const tab of ['course','assessment','progress'])test(`recognized baseline preserves its original score and origin on ${tab} ${width}px/${scale}%`,async t=>{
 const {page,errors}=await course(t,{width,tab,active:false,baseTextSize:scale,dashboardState:recognizedDashboard()});
 const result=page.locator({progress:'.student-course-hero [data-baseline-origin=recognized]',assessment:'[data-testid=unit-step-diagnostic][data-baseline-origin=recognized]',course:'[data-testid=unit-step-diagnostic][data-baseline-origin=recognized]'}[tab]);
 await expect(result).toContainText('Նախորդ ծրագրի մեկնարկային արդյունքը');
 await expect(result).toContainText('12/16 · 75%');
 await expect(result).toContainText('Նոր գնահատում չի կատարվել');
 await expect(result).toContainText('հմտությունների յուրացումը հաշվառվում է այս ծրագրում առանձին');
 assert.equal(await result.locator('[data-assessment-scope]').count(),0);
 if(tab==='course')assert.equal(await page.getByTestId('open-diagnostic').count(),0);
 if(tab==='assessment'){
  const card=page.getByTestId('unit-step-diagnostic');
  await expect(card).toContainText('Նախորդ ծրագրի մեկնարկային արդյունքը');
  assert.doesNotMatch(await card.innerText(),/8 հարց|Ավարտված է/);
  assert.equal(await card.locator('a').count(),0);
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 assert.doesNotMatch(await result.innerText(),/76000000/);
 assert.equal(await noLearningWrites(page),false);assert.deepEqual(errors,[]);
});

test('explicit stale recognition hides attributed scores while native and legacy earlier results retain their original scores',async t=>{
 const stale=recognizedDashboard();stale.baselineRecognition.sourceSessionId=id(99);
 const bad=await course(t,{width:390,tab:'assessment',active:false,dashboardState:stale});
 await expect(bad.page.getByTestId('unit-step-diagnostic')).toContainText('Թարմացրեք էջը');
 assert.doesNotMatch(await bad.page.getByTestId('unit-step-diagnostic').innerText(),/75%|12\/16|ճանաչված/);
 assert.equal(await bad.page.locator('[data-testid=unit-step-diagnostic][data-baseline-origin=unavailable] a').count(),0);
 for(const earlier of [false,true]){
  const data=recognizedDashboard();data.baselineRecognition=null;if(!earlier)data.baseline.curriculumReleaseId=id(7);
  const {page,errors}=await course(t,{width:390,tab:'assessment',active:false,dashboardState:data});
  await expect(page.getByTestId('unit-step-diagnostic')).toContainText('12/16');
  await expect(page.getByTestId('unit-step-diagnostic')).toContainText('Ավարտված է');
  assert.doesNotMatch(await page.getByTestId('unit-step-diagnostic').innerText(),/ճանաչված/);
  if(earlier)await expect(page.getByTestId('unit-step-diagnostic')).toContainText('Ծրագրի նախորդ տարբերակի արդյունք');
  assert.deepEqual(errors,[]);
 }
 assert.deepEqual(bad.errors,[]);
});

// December 2026 course-page round: one next step, honest labels, no empty cards,
// a short step list, compact rows and past work at the end.
const longNames=['Բառապաշար՝ հագուստ, ոճ և բնավորություն','Բառակազմություն','Ընթերցում՝ ժամանակագրություն և մշակութային տեղեկություններ','Ունկնդրում՝ հիմնական միտք'];
const rows=f=>longNames.map((nameHy,n)=>({id:id(70+n),code:'S'+n,nameHy,requiredForReadiness:true,...f(n)}));
const modeSpecs={diagnostic:{status:'configured',questions:28},practice:{status:'configured',questions:8,hintsAllowed:true},mastery_check:{status:'configured',questions:28,minimumPercent:80},chapter_review:{status:'configured',questions:12,hintsAllowed:true}};
const noCheck={...modeSpecs,mastery_check:{status:'unconfigured'},chapter_review:{status:'unconfigured'}};
const scored=(percent,evidenceCount,status)=>({percent,evidenceCount,status,score:percent/100});
const fresh={activeSession:null,lifecycle:null,baseline:null,history:[],practiceAccess:{unlocked:false},modes:modeSpecs};
const begun={...fresh,baseline:{correct:18,answered:28,percent:64},practiceAccess:{unlocked:true}};
const ready=rows(()=>({ready:true,mastery:scored(90,7,'secure')}));
const stages=[
  {name:'new student',groups:{unstarted:4},next:'diagnostic',title:'Սկսեք ախտորոշիչից',action:'Սկսել ախտորոշիչը',state:{...fresh,skills:rows(()=>({ready:false,mastery:null}))},unstarted:4},
  {name:'practising',groups:{needed:3,ready:1},next:'practice',title:'Անցեք վարժանքին',action:'Սկսել վարժանքը',state:{...begun,skills:rows(n=>n?{ready:false,mastery:scored(58,4,'developing')}:{ready:true,mastery:scored(86,6,'secure')})},text:'Ստուգմանը պատրաստ է 1 հմտություն 4-ից։'},
  {name:'ready for the check',groups:{ready:4},next:'mastery_check',title:'Անցեք յուրացման ստուգմանը',action:'Սկսել ստուգումը',state:{...begun,skills:ready}},
  {name:'review required',groups:{ready:4},next:'chapter_review',title:'Անցեք գլխի կրկնությունը',action:'Սկսել կրկնությունը',state:{...begun,skills:ready,lifecycle:{state:'review_required_attempt_1',attemptsUsed:1},maximumAttempts:3},text:'Կրկնությունից հետո · օգտագործված փորձեր՝ 1/3'},
  {name:'passed',groups:{ready:4},next:'finished',title:'Յուրացման ստուգումը հանձնված է',state:{...begun,skills:ready,lifecycle:{state:'mastery_passed',attemptsUsed:1},maximumAttempts:3},text:'Հանձնված է · օգտագործված փորձեր՝ 1/3'},
  {name:'no check, new student',groups:{unstarted:4},next:'diagnostic',title:'Սկսեք ախտորոշիչից',action:'Սկսել ախտորոշիչը',missing:true,state:{...fresh,modes:noCheck,skills:rows(()=>({ready:null,mastery:null}))},unstarted:4},
  {name:'no check, practising',groups:{practise:2,unstarted:2},next:'practice',title:'Անցեք վարժանքին',action:'Սկսել վարժանքը',missing:true,state:{...begun,modes:noCheck,skills:rows(n=>n<2?{ready:null,mastery:scored(86,6,'secure')}:{ready:null,mastery:null})},unstarted:2},
];
for(const stage of stages)for(const [width,scale] of [[390,100],[1280,100],[390,200]])test(`course next step: ${stage.name} at ${width}px/${scale}%`,async t=>{
  const {page,errors}=await course(t,{width,height:844,baseTextSize:scale,active:false,dashboardState:stage.state});
  const next=page.getByTestId('course-next-step'),content=page.locator('#courseContent');
  await expect(next).toHaveCount(1);await expect(next).toHaveAttribute('data-next-step',stage.next);
  await expect(next.getByRole('heading')).toHaveText(stage.title);
  await expect(next.getByRole('link')).toHaveCount(stage.action||stage.name==='passed'?1:0);
  if(stage.action){
    const link=next.getByRole('link',{name:stage.action,exact:true});assert.match(await link.getAttribute('href'),new RegExp('action='+stage.next));
    await expect(page.getByTestId('open-'+stage.next)).toHaveCount(1);
    if(scale===100)assert.ok(await link.evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight-(matchMedia('(max-width:640px)').matches?document.querySelector('.amp-mobile-nav').getBoundingClientRect().height:0)),'The action is on the first screen');
  }
  if(stage.text)await expect(content).toContainText(stage.text);
  await expect(page.getByTestId('missing-step')).toHaveCount(stage.missing?1:0);
  await expect(page.getByTestId('check-rules')).toHaveCount(0);
  await expect(page.locator('.course-table').getByText('Դեռ չի սկսվել',{exact:true})).toHaveCount(stage.unstarted??0);
  const skillText=await page.locator('#courseSkills').textContent();
  assert.doesNotMatch(skillText,/Տվյալը/,'No "no data" label');
  if(stage.unstarted===4)assert.doesNotMatch(skillText,/Ամրապնդում է պետք/);
  // Every skill appears once, in the group that says what to do with it.
  for(const [group,count] of Object.entries({needed:0,practise:0,ready:0,unstarted:0,...stage.groups}))await expect(page.getByTestId('skills-'+group).locator('tbody tr')).toHaveCount(count);
  for(const group of ['ready','unstarted'])if(stage.groups[group])await expect(page.getByTestId('skills-'+group)).toHaveJSProperty('open',false);
  assert.equal(await page.locator('.course-history-fold').getAttribute('open'),null,'Past work is folded');
  const layout=await page.evaluate(()=>{
    const box=e=>e.getBoundingClientRect(),order=['[data-testid=course-next-step]','[data-testid=unit-steps]','#courseSkills','.course-history-section','.course-tabs-more'].map(s=>box(document.querySelector('#courseContent '+s)).top);
    // A score must stay a readable line, not a one-letter column, at enlarged text.
    const lines=[...document.querySelectorAll('.course-table .student-skill-evidence')].map(e=>{const r=document.createRange();r.selectNodeContents(e.firstChild);return new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size;});
    return {overflow:document.documentElement.scrollWidth>innerWidth+1,ordered:order.every((v,n)=>!n||v>order[n-1]),lines:Math.max(0,...lines)};
  });
  assert.deepEqual(layout.overflow,false);assert.equal(layout.ordered,true);assert.ok(layout.lines<=2,`Score lines ${layout.lines}`);
  assert.equal(await noLearningWrites(page),false);assert.deepEqual(errors,[]);
});

test('Assessments lists prepared work and one line for a missing check, without rules for it',async t=>{
  const {page,errors}=await course(t,{width:390,tab:'assessment',active:false,dashboardState:{...begun,modes:noCheck,skills:rows(()=>({ready:null,mastery:null}))}});
  await expect(page.locator('#courseContent [data-testid^=unit-step-]')).toHaveCount(2);await expect(page.getByTestId('check-rules')).toHaveCount(0);await expect(page.getByTestId('course-next-step')).toHaveCount(0);
  await expect(page.getByTestId('missing-step')).toHaveText('Այս բաժնի յուրացման ստուգումը դեռ պատրաստ չէ։');
  assert.doesNotMatch(await page.locator('#courseContent').innerText(),/Կանոնները դեռ չեն ակտիվացվել/);
  assert.deepEqual(errors,[]);
});

test('skills withheld during an open check are not reported as not started',async t=>{
  for(const tab of ['course','progress']){
    const {page,errors}=await course(t,{width:390,tab,active:false,dashboardState:{...begun,activeSession:{id:'synthetic',mode:'mastery_check',answered:3,planned:28,policyBindingId:'synthetic'},skills:rows(()=>({ready:null,mastery:null}))}});
    await expect(page.getByTestId('skills-withheld')).toBeVisible();
    assert.doesNotMatch(await page.locator('.course-table').innerText(),/Դեռ չի սկսվել|Տվյալը|Ամրապնդում/);
    assert.deepEqual(errors,[]);
  }
});

test('skills to practise lead with those needing strengthening; Progress keeps the unit order',async t=>{
  const state={...begun,lifecycle:{state:'mastery_retry_2_ready',attemptsUsed:1},maximumAttempts:3,skills:rows(n=>[{ready:true,mastery:scored(86,6,'secure')},{ready:false,mastery:scored(50,2,'insufficient_evidence')},{ready:false,mastery:scored(58,4,'developing')},{ready:false,mastery:null}][n])};
  const {page,errors}=await course(t,{width:390,active:false,dashboardState:state});
  const practise=page.getByTestId('skills-practise');
  await expect(practise.getByRole('heading')).toHaveText('Վարժվելու հմտություններ · 2');
  assert.deepEqual((await practise.locator('tbody td:first-child').allInnerTexts()).map(x=>x.trim()),[longNames[2],longNames[1]]);
  const fold=page.getByTestId('skills-ready');await expect(fold.locator('summary')).toHaveText('Պատրաստ է · 1');
  await fold.locator('summary').click();await expect(fold.getByText(longNames[0])).toBeVisible();
  await expect(page.getByTestId('skills-unstarted').locator('summary')).toHaveText('Դեռ չի սկսվել · 1');
  await page.locator('.course-tabs').getByRole('link',{name:'Առաջընթաց',exact:true}).click();
  await expect(page.locator('.student-course-hero')).toBeVisible();
  assert.deepEqual((await page.locator('.course-table tbody td:first-child').allInnerTexts()).map(x=>x.trim()),longNames,'Progress lists every skill in the unit order');
  assert.deepEqual(errors,[]);
});

test('past work is one section whose archives read only when chosen',async t=>{
  for(const [width,tab] of [[390,'course'],[1280,'assessment'],[390,'progress']]){
    const {page,errors}=await course(t,{width,tab,active:false});
    const past=page.getByTestId('past-work'),reads=()=>page.evaluate(()=>window.__homeFixture.calls.filter(c=>['manage-curriculum-work','get-student-history'].includes(c.name)).map(c=>c.name));
    await expect(past).toHaveCount(1);await expect(page.locator('#courseHistoryTitle')).toHaveText('Իմ նախորդ աշխատանքները');
    if(tab!=='progress')await page.locator('#courseHistoryTitle').click();
    await expect(past.locator('[data-past-panel=finished]')).toBeVisible();assert.deepEqual(await reads(),[]);
    for(const [name,label,call] of [['unfinished','Չավարտված','manage-curriculum-work'],['versions','Ծրագրի բոլոր տարբերակները','get-student-history'],['finished','Ավարտված',null]]){
      const button=past.getByRole('button',{name:label,exact:true});await button.click();
      await expect(button).toHaveAttribute('aria-pressed','true');await expect(past.locator('[data-past-filter][aria-pressed=true]')).toHaveCount(1);
      await expect(past.locator('[data-past-panel]:visible')).toHaveCount(1);await expect(past.locator(`[data-past-panel=${name}]`)).toBeVisible();
      if(call)await expect.poll(async()=>(await reads()).at(-1)).toBe(call);
    }
    assert.ok(await past.locator('[data-past-filter]').evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().height>=44)));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(await noLearningWrites(page),false);
    assert.deepEqual(errors,[]);
  }
});

// Round four: three skills to choose from, the rest one press away; unit steps share Home's markers.
const developing=n=>Array.from({length:n},(_,i)=>({id:id(200+i),code:`S${i}`,nameHy:`Synthetic skill ${i}`,requiredForReadiness:true,ready:false,mastery:{percent:60-i,evidenceCount:5,status:'developing'}}));
for(const [count,shown] of [[7,3],[4,4]])test(`the course tab shows ${shown} of ${count} skills to practise first`,async t=>{
  const {page,errors}=await course(t,{width:390,height:844,active:false,dashboardState:{skills:developing(count)}});
  const group=page.getByTestId('skills-needed'),rows=group.locator('tbody tr');
  await expect(rows.filter({visible:true})).toHaveCount(shown);
  await expect(group.getByRole('heading',{level:3})).toContainText(String(count));
  const more=page.getByTestId('skills-needed-more');await expect(more).toHaveCount(count>shown?1:0);
  if(count>shown){
    await expect(more.locator('summary')).toHaveText('Մնացած պահանջվող հմտությունները · '+(count-shown));
    await more.locator('summary').focus();await page.keyboard.press('Enter');
    await expect(rows.filter({visible:true})).toHaveCount(count);
    await expect(rows.last().getByRole('link',{name:'Վարժանք',exact:true})).toBeVisible();
  }
  assert.deepEqual(errors,[]);
});
test('unit steps carry a done, locked or open marker that assistive technology skips',async t=>{
  const {page,errors}=await course(t,{width:390,height:844,active:false,dashboardState:{skills:developing(2)}});
  await expect(page.getByTestId('unit-step-diagnostic')).toHaveAttribute('data-path-state','done');
  await expect(page.getByTestId('unit-step-mastery_check')).toHaveAttribute('data-path-state','locked');
  const markers=page.getByTestId('unit-steps').locator('.student-path-marker');
  assert.equal(await markers.count(),await page.getByTestId('unit-steps').locator('ol > li').count());
  assert.ok(await markers.evaluateAll(all=>all.every(m=>m.getAttribute('aria-hidden')==='true'&&m.querySelector('svg'))));
  assert.deepEqual(errors,[]);
});

// Large text and short windows, 28 December 2026.
for(const [width,height,scale] of [[1366,680,125],[1440,900,200],[1280,560,100]])test(`every side menu link can be reached at ${width}x${height} with ${scale}% text`,async t=>{
  const {page,errors}=await course(t,{width,height,baseTextSize:scale});
  const menu=await page.evaluate(()=>{
    const list=document.querySelector('.amp-nav-list'),rail=document.querySelector('.amp-side-nav');
    return {hiddenInList:list.scrollHeight-list.clientHeight,scrolls:rail.scrollHeight<=rail.clientHeight+1||getComputedStyle(rail).overflowY==='auto'};
  });
  assert.ok(menu.hiddenInList<=1,`The page links are cut by ${menu.hiddenInList}px`);assert.equal(menu.scrolls,true);
  const last=page.locator('.amp-side-nav a:visible').last();await last.focus();
  const box=await last.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=height+1,JSON.stringify(box));
  assert.deepEqual(errors,[]);
});
for(const [width,scale] of [[390,130],[390,150],[390,200],[320,200]])test(`Progress rows keep whole words at ${width}px with ${scale}% text`,async t=>{
  const {page,errors}=await course(t,{width,tab:'progress',baseTextSize:scale});
  const result=await page.evaluate(()=>{
    const split=[],rows=[...document.querySelectorAll('#courseContent .course-table tbody tr')].filter(r=>r.getClientRects().length);
    for(const row of rows){const walk=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
      while(walk.nextNode())for(const m of walk.currentNode.data.matchAll(/\p{L}+/gu)){const r=document.createRange();r.setStart(walk.currentNode,m.index);r.setEnd(walk.currentNode,m.index+m[0].length);
        const holder=walk.currentNode.parentElement,style=getComputedStyle(holder),pen=document.createElement('canvas').getContext('2d');pen.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        // Only a word wider than its whole line may break.
        const row=getComputedStyle(holder.closest('tr')),side=parseFloat(row.paddingLeft)+parseFloat(row.paddingRight);
        const fits=pen.measureText(m[0]).width<=holder.closest('tr').clientWidth-side-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
        if(fits&&new Set([...r.getClientRects()].filter(x=>x.width).map(x=>Math.round(x.top))).size>1)split.push(m[0]);}}
    return {rows:rows.length,split,overflow:document.documentElement.scrollWidth-innerWidth};
  });
  assert.ok(result.rows>0);assert.deepEqual(result.split,[]);assert.ok(result.overflow<=1);assert.deepEqual(errors,[]);
});
test('Progress rows keep the result beside its status on a phone with normal text',async t=>{
  const {page}=await course(t,{width:390,tab:'progress'});
  const sameLine=await page.evaluate(()=>[...document.querySelectorAll('#courseContent .course-table tbody tr')].filter(r=>r.children.length===3).map(r=>{const [,b,c]=[...r.children].map(x=>x.getBoundingClientRect());return b.top<c.bottom&&c.top<b.bottom&&c.right<=b.left+1;}));
  assert.ok(sameLine.length>0);assert.deepEqual([...new Set(sameLine)],[true]);
});

// January 2027: the page says what the final check still waits for, and a unit carries its book number.
const waitingSkills=[['Մեխանիկական շարժումը և հաշվարկման մարմինը',true,3],['Մարմինը որպես նյութական կետ',false,2],['Շարժման հետագիծը և անցած ճանապարհը',true,4],['Հավասարաչափ և անհավասարաչափ շարժում',true,4],['Արագության միավորների ձևափոխում',true,1],['Ճանապարհային արագության իմաստը',false,null]]
  .map(([nameHy,requiredForReadiness,answersNeeded],n)=>({id:id(300+n),code:'W'+n,nameHy,requiredForReadiness,ready:false,answersNeeded,mastery:n===5?null:scored(36,10,'developing')}));
for(const [width,scale] of [[1280,100],[390,100],[390,200]])test(`the course tab names what the check still needs, nearest first, at ${width}px/${scale}%`,async t=>{
  const {page,errors}=await course(t,{width,height:844,baseTextSize:scale,active:false,dashboardState:{...begun,skills:waitingSkills}});
  const next=page.getByTestId('course-next-step');
  await expect(next.getByRole('heading')).toHaveText('Վարժվեք «Արագության միավորների ձևափոխում» հմտությունում');
  await expect(next).toContainText('Ճիշտ պատասխանեք առնվազն ևս 1 հարցի՝ առանց օգնության։ Ստուգմանը պատրաստ է 0 հմտություն 4-ից։');
  const target=new URL(await next.getByTestId('open-practice').getAttribute('href'),origin).searchParams;
  assert.deepEqual([target.get('action'),target.get('skill')],['practice',id(304)],'The button opens the skill it names');
  const needed=page.getByTestId('skills-needed');
  await expect(needed.getByRole('heading')).toHaveText('Պետք են ստուգումը բացելու համար · 4');
  await expect(needed.getByTestId('answers-needed')).toHaveText([1,3,4,4].map(n=>`Ճիշտ պատասխանեք առնվազն ևս ${n} հարցի՝ առանց օգնության`));
  await expect(needed.locator('tbody tr').first()).toContainText('Արագության միավորների ձևափոխում');
  const optional=page.getByTestId('skills-optional');
  await expect(optional).toHaveJSProperty('open',false);
  await expect(optional.locator('summary')).toHaveText('Մյուս հմտությունները · 2 · ստուգումը բացելու համար պարտադիր չեն');
  await optional.locator('summary').click();
  await expect(optional.locator('tbody tr')).toHaveCount(2);await expect(optional.getByTestId('answers-needed')).toHaveCount(0);
  await expect(optional.getByText('Ստուգման համար պարտադիր չէ',{exact:false})).toHaveCount(0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.locator('.course-tabs').getByRole('link',{name:'Առաջընթաց',exact:true}).click();
  await expect(page.locator('.student-course-hero')).toBeVisible();
  await expect(page.getByTestId('answers-needed')).toHaveCount(4);
  await expect(page.getByText('Ստուգման համար պարտադիր չէ',{exact:false})).toHaveCount(2);
  assert.equal(await noLearningWrites(page),false);assert.deepEqual(errors,[]);
});
test('without the count from the server the required skills still come first and no number is shown',async t=>{
  const {page,errors}=await course(t,{width:390,active:false,dashboardState:{...begun,skills:waitingSkills.map(({answersNeeded,...skill})=>skill)}});
  await expect(page.getByTestId('course-next-step').getByRole('heading')).toHaveText('Անցեք վարժանքին');
  await expect(page.getByTestId('skills-needed').locator('tbody tr')).toHaveCount(4);
  await expect(page.getByTestId('answers-needed')).toHaveCount(0);assert.deepEqual(errors,[]);
});
test('a unit shows its book number in the title and the unit list; a unit without one keeps its name',async t=>{
  const plain=await course(t,{width:390});
  const titles=await plain.page.locator('#courseUnitPicker a').allTextContents(),title=await plain.page.locator('#courseTitle').innerText();
  const numbered=await course(t,{width:390,files:{'/unit-numbering.mjs':`export const unitNumbering={version:'synthetic',courses:[{word:'Մաս',units:{'${id(8)}':'IV'}}]};`}});
  assert.equal(await numbered.page.locator('#courseTitle').innerText(),'Մաս IV. '+title);
  assert.deepEqual(await numbered.page.locator('#courseUnitPicker a').allTextContents(),titles.map(x=>x===title?'Մաս IV. '+x:x));
  assert.deepEqual([...plain.errors,...numbered.errors],[]);
});

// January 2027 results round: assessments in three blocks, one row per past work, the next unit after passing.
const wraps=page=>page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,outside:[...document.querySelectorAll('#courseContent :is(.course-check,.course-work-list,.course-check-rules) *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+1).map(e=>e.textContent),
  // Text squeezed into a one-letter column does not overflow, so it is looked for separately.
  squeezed:[...document.querySelectorAll('#courseContent :is(h2,h3,h4,p,time,strong)')].filter(e=>e.getClientRects().length&&e.textContent.trim().length>3&&e.getBoundingClientRect().width<2.5*parseFloat(getComputedStyle(e).fontSize)&&e.getBoundingClientRect().height>3*parseFloat(getComputedStyle(e).fontSize)).map(e=>e.textContent)}));
for(const [width,scale] of [[1280,100],[390,100],[390,200],[768,200],[1280,200]])test(`Assessments shows attempts, other work and short rules at ${width}px/${scale}%`,async t=>{
  const {page,errors}=await course(t,{width,tab:'assessment',active:false,baseTextSize:scale,dashboardState:passedUnit});
  const check=page.getByTestId('unit-step-mastery_check'),attempts=check.getByTestId('check-attempt');
  await expect(attempts).toHaveCount(2);
  await expect(attempts.nth(0)).toContainText('2-րդ փորձ');await expect(attempts.nth(0)).toContainText('8/10 · 80%');await expect(attempts.nth(0)).toContainText('Հանձնված է');
  await expect(attempts.nth(1)).toContainText('1-ին փորձ');await expect(attempts.nth(1)).toContainText('Չի հանձնվել');
  await expect(attempts.nth(1)).toContainText('Ամրապնդեք՝ Հավասարաչափ և անհավասարաչափ շարժում · Ճանապարհային արագության իմաստը');
  assert.doesNotMatch(await page.locator('#courseContent').innerText(),/ամրապնդեք պահանջվող հմտությունները/,'a passed check is not told to strengthen skills');
  await expect(page.getByTestId('open-mastery_check')).toHaveCount(0);await expect(page.getByTestId('open-chapter_review')).toBeVisible();
  const rules=page.getByTestId('check-rules');await expect(rules.locator(':scope > ul > li')).toHaveCount(4);
  await expect(rules.locator('[data-assessment-scope]')).toBeHidden();await rules.locator(':scope > details > summary').click();await expect(rules.locator('[data-assessment-scope]')).toBeVisible();
  assert.deepEqual(await wraps(page),{overflow:false,outside:[],squeezed:[]});
  assert.equal(await noLearningWrites(page),false);assert.deepEqual(errors,[]);
});
for(const [width,scale] of [[1280,100],[390,100],[390,200],[768,200],[1280,200]])test(`past work is one row each, grouped by day and folded, at ${width}px/${scale}%`,async t=>{
  const {page,errors}=await course(t,{width,tab:'progress',active:false,baseTextSize:scale,dashboardState:passedUnit});
  const past=page.locator('.course-work-days'),rows=past.getByTestId('past-work-row');
  await expect(rows).toHaveCount(passedUnit.history.length);await expect(rows.filter({visible:true})).toHaveCount(8);
  await expect(past.getByRole('heading',{level:3}).first()).toHaveText(/^\d+ հունվարի 2027$/);
  await expect(rows.nth(3)).toContainText('Վարժանք');await expect(rows.nth(3)).toContainText('Հավասարաչափ և անհավասարաչափ շարժում');
  const parts=rows.nth(0).getByText('Պարտադիր վերջնարդյունքներ՝ 8/10');await expect(parts).toBeHidden();await rows.nth(0).locator('summary').click();await expect(parts).toBeVisible();
  await expect(rows.nth(1).locator('summary')).toHaveCount(0);
  const more=past.getByRole('button',{name:'Ցույց տալ ևս 4 աշխատանք',exact:true});await more.focus();await page.keyboard.press('Enter');
  await expect(more).toHaveCount(0);await expect(rows.filter({visible:true})).toHaveCount(passedUnit.history.length);
  assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-past-rest')),true,'focus moves to what was revealed');
  assert.deepEqual(await wraps(page),{overflow:false,outside:[],squeezed:[]});assert.deepEqual(errors,[]);
});
test('the next unit opens from a passed check only when the learner has one',async t=>{
  const open=await course(t,{width:390,active:false,dashboardState:passedUnit});
  const link=open.page.getByTestId('open-next-unit');await expect(link).toHaveText(/^Բացել՝ /);
  const target=new URL(await link.getAttribute('href'),origin).searchParams;
  assert.notEqual(target.get('unit'),id(8));assert.equal(target.has('action'),false);assert.equal(target.get('enrollment'),id(6));
  const last=[{enrollmentId:id(6),curriculumReleaseId:id(7),unitId:id(8),subjectProgramId:id(9),unitSequence:3,subjectCode:'x',subjectNameHy:'Առարկա',gradeLabelHy:'7-րդ դասարան',gradeNumber:7,unitTitleHy:'Վերջին բաժին',className:'7Ա',schoolName:'Դպրոց',academicYearLabel:'2026–2027',releaseNumber:1}];
  const alone=await course(t,{width:390,active:false,contexts:last,dashboardState:passedUnit});
  await expect(alone.page.getByTestId('course-next-step')).toContainText('Յուրացման ստուգումը հանձնված է');await expect(alone.page.getByTestId('course-next-step').getByRole('link')).toHaveCount(0);
  const not=await course(t,{width:390,active:false,dashboardState:failed});await expect(not.page.getByTestId('open-next-unit')).toHaveCount(0);
  for(const p of [open,alone,not])assert.deepEqual(p.errors,[]);
});
test('after a failed check the required skills come first; before any check no review is offered',async t=>{
  const not=await course(t,{width:390,active:false,dashboardState:failed});
  await expect(not.page.getByTestId('skills-practise').locator('tbody tr').last()).toContainText('Ստուգման համար պարտադիր չէ');
  const fresh=await course(t,{width:390,tab:'assessment',active:false,dashboardState:early});
  await expect(fresh.page.getByTestId('open-chapter_review')).toHaveCount(0);await expect(fresh.page.getByTestId('unit-step-chapter_review')).toContainText('Բացվում է ստուգման փորձից հետո');
  await expect(fresh.page.getByTestId('check-attempt')).toHaveCount(0);await expect(fresh.page.getByTestId('unit-step-mastery_check')).not.toContainText('Գծի վրա');
  assert.deepEqual(not.errors,[]);assert.deepEqual(fresh.errors,[]);
});
// The production read checks share this helper; locked and waiting rows show a reason in place of a count.
for(const [name,state] of Object.entries({passed:passedUnit,failed,'before the first check':early,'before the diagnostic':{...early,baseline:null,history:[],practiceAccess:{unlocked:false}}}))
test(`the production question-count check holds ${name}`,async t=>{
  const {page,errors}=await course(t,{tab:'assessment',active:false,dashboardState:state});
  const work=courseAssessmentWork(page);await expect(work.all).toHaveCount(4);
  await expectQuestionCounts(expect,work,[16,8,16,12]);
  for(const wrong of [[15,8,16,12],[16,9,16,12],[16,8,15,12],[16,8,16,11]])await assert.rejects(expectQuestionCounts(expect.configure({timeout:100}),work,wrong));
  assert.deepEqual(errors,[]);
});
