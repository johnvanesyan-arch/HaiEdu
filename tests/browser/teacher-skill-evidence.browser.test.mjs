import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture} from '../fixtures/teacher-performance-browser.mjs';
import {openTeacherClassTab,openTeacherPupilHistory,openTeacherSkillsTable} from '../../scripts/teacher-class-qa.mjs';
import {historyEntries,historyReports,historyReadability} from '../fixtures/assessment-history.mjs';
import {wordBreaks} from '../fixtures/word-boundaries.mjs';

// The class counts sit on the table's filter options.
const filterCount=(p,value,count)=>expect(p.locator('#matrixStudentFilter option[value='+value+']')).toHaveText(new RegExp(' · '+count+'$'));
let browser;before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
const estimates=[{percent:88,band:'secure',status:'secure',evidenceCount:4,contract:{mode:'diagnostic',modelId:'model-a'}},{percent:38,band:'needs_support',status:'needs_support',evidenceCount:4,contract:{mode:'practice',modelId:'model-b'}}];
const matrix=[{skillId:'s1',code:'SYN-1-S01',nameHy:'Առաջին հմտություն',percent:null,band:'not_assessed',status:'mixed_contracts',evidenceCount:8,estimates},
 {skillId:'s2',code:'SYN-1-S02',nameHy:'Երկրորդ հմտություն',percent:60,band:'not_assessed',status:'insufficient_evidence',evidenceCount:1},
 {skillId:'s3',code:'SYN-1-S03',nameHy:'Երրորդ հմտություն',percent:null,band:'not_assessed',status:'provenance_unavailable',evidenceCount:5},
 {skillId:'s4',code:'SYN-1-S04',nameHy:'Չորրորդ հմտություն',percent:null,band:'not_assessed',status:'not_assessed',evidenceCount:0}];
const student={id:'student-a',displayName:'Փորձնական աշակերտ',matrix,weakSkills:matrix,latestActivityAt:'2026-10-30',recentAccuracy:null,masteryCheck:{passed:true}};
const studentDetails={student,unitCode:'SYN-1',matrix,skills:matrix,recentAttempts:[],sessions:[],modeSummary:{}};
const analytics={students:[student],studentCount:1,skills:matrix};

for(const width of [390,1280])test(`teacher separates two practice versions from baseline at ${width}px/200%`,async t=>{
 const versions=[{...estimates[0],contract:{...estimates[0].contract,runtimeBuildId:'baseline-build'}},
  {...estimates[1],lastAttemptAt:'2026-11-01T10:00:00Z',sessionCount:1,contract:{...estimates[1].contract,runtimeBuildId:'old-build'}},
  {...estimates[1],percent:75,band:'secure',status:'secure',lastAttemptAt:'2026-11-04T10:00:00Z',sessionCount:2,contract:{...estimates[1].contract,runtimeBuildId:'new-build'}}];
 const rows=[{...matrix[0],evidenceCount:12,estimates:versions}],learner={...student,matrix:rows,weakSkills:rows,masteryCheck:null};
 const {page:p,errors}=await fixture(browser,t,{analytics:{students:[learner],studentCount:1,skills:rows},
  studentDetails:{...studentDetails,student:learner,matrix:rows,skills:rows,academicContext:{subjectNameHy:'Առարկա',gradeLabelHy:'7-րդ դասարան',unitTitleHy:'Փորձնական գլուխ'}}});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await p.locator('#matrixWrap [data-skill=s1]').click();const detail=p.locator('[data-skill-evidence=s1]');await expect(detail).toHaveAttribute('open','');
 await expect(detail.locator('[data-evidence-purpose=practice]')).toHaveCount(1);await expect(detail.locator('[data-evidence-purpose=diagnostic]')).toHaveCount(1);
 await expect(p.locator('.teacher-skill-evidence > .evidence-context-label')).toContainText('Առարկա · 7-րդ դասարան · Փորձնական գլուխ');
 const practice=detail.locator('[data-evidence-purpose=practice]');await expect(practice).toContainText('Կայուն · 75%');
 const older=practice.locator('.evidence-other-versions');await expect(older).toHaveJSProperty('open',false);await older.locator(':scope>summary').focus();await p.keyboard.press('Enter');await expect(older).toHaveAttribute('open','');
 await expect(older).toContainText('Աջակցություն է պետք · 38%');await expect(detail.locator('[data-evidence-purpose=diagnostic]')).toContainText('Կայուն · 88%');
 await expect(detail.locator('.evidence-technical-details[open]')).toHaveCount(0);await filterCount(p,'needs_support',0);
 await expect(p.locator('#matrixWrap [data-skill=s1]')).toHaveText('75%Վարժություն');
 await p.setViewportSize({width,height:1000});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await practice.scrollIntoViewIfNeeded();
 assert.equal(await p.locator('.student-drawer-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 assert.deepEqual(await wordBreaks(p,'.evidence-purpose h4,.evidence-purpose h5,.evidence-other-versions>summary'),[]);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/bf05-teacher-'+width+'.png'});}
 assert.deepEqual(errors,[]);
});

test('recorded S02/S04-shaped answers with missing versions open neutral keyboard details at phone width',async t=>{
 const rows=[['s02',4],['s04',3]].map(([skillId,count])=>({skillId,code:'SYN-1-'+skillId.toUpperCase(),nameHy:'Հմտություն',
  percent:null,band:'not_assessed',status:'provenance_unavailable',evidenceCount:0,observedEvidenceCount:count,excludedEvidenceCount:count,estimates:[]}));
 const learner={...student,matrix:rows,weakSkills:rows,masteryCheck:null};
 const {page:p,errors}=await fixture(browser,t,{analytics:{students:[learner],studentCount:1,skills:rows},
  studentDetails:{...studentDetails,matrix:rows,skills:rows,student:learner}});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await filterCount(p,'needs_support',0);
 await expect(p.locator('#matrixWrap .skill-evidence-link')).toHaveCount(2);
 for(const skill of ['s02','s04']){
  await p.locator(`#matrixWrap [data-skill="${skill}"]`).focus();await p.keyboard.press('Enter');
  const detail=p.locator(`[data-skill-evidence="${skill}"]`);await expect(detail).toHaveAttribute('open','');
  await expect(detail.locator(':scope > summary')).toBeFocused();
  await expect(detail).toContainText('Գրանցված պատասխաններ՝ '+(skill==='s02'?4:3));
  await expect(detail).toContainText('հաշվարկին մասնակցող պատասխաններ՝ 0');
  assert.doesNotMatch(await detail.innerText(),/Տվյալ դեռ չկա|ուսումնական տվյալ դեռ չկա/);
  await p.setViewportSize({width:375,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');
  await detail.scrollIntoViewIfNeeded();assert.equal(await p.locator('.student-drawer-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await p.locator('#closeDrawerBtn').click();await p.setViewportSize({width:1280,height:950});await p.evaluate(()=>document.documentElement.style.fontSize='100%');
 }
 const writes=await p.evaluate(()=>window.__teacherFixture.calls.filter(c=>!['get-teacher-dashboard','get-teacher-student','get-teacher-workspace'].includes(c.fn)&&!(c.fn==='manage-student-invitation'&&c.body.action==='list')));
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
});

test('matrix evidence controls preserve classified and neutral colours through Forest styling, hover and keyboard focus',async t=>{
 const rows=[...matrix,...[
  {skillId:'s5',code:'SYN-1-S05',nameHy:'Հինգերորդ հմտություն',percent:88,band:'secure',status:'secure',evidenceCount:4},
  {skillId:'s6',code:'SYN-1-S06',nameHy:'Վեցերորդ հմտություն',percent:65,band:'developing',status:'developing',evidenceCount:4},
  {skillId:'s7',code:'SYN-1-S07',nameHy:'Յոթերորդ հմտություն',percent:35,band:'needs_support',status:'needs_support',evidenceCount:4},
 ]];
 const {page:p,errors}=await fixture(browser,t,{analytics:{...analytics,skills:rows,students:[{...student,matrix:rows,masteryCheck:null,chapterReview:null}]}});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 const cells=p.locator('#matrixWrap .matrix-cell');await expect(cells).toHaveCount(7);
 const colours=await cells.evaluateAll(elements=>elements.map(el=>({band:el.className.split(' ').at(-1),background:getComputedStyle(el).backgroundColor,colour:getComputedStyle(el).color})));
 assert.equal(new Set(colours.map(c=>c.background)).size,4,'the three classifications and neutral have distinct surfaces');
 assert.deepEqual(colours.slice(4).map(c=>[c.background,c.colour]),[
  ['rgb(233, 248, 239)','rgb(31, 107, 59)'],['rgb(255, 247, 219)','rgb(133, 95, 0)'],['rgb(253, 235, 236)','rgb(152, 58, 69)'],
 ]);
 const evidence=p.locator('#matrixWrap .skill-evidence-link');await expect(evidence).toHaveCount(6);
 for(const width of [1280,768,390])for(const size of ['100%','200%']){
  await p.setViewportSize({width,height:1000});await p.evaluate(value=>document.documentElement.style.fontSize=value,size);
  assert.deepEqual(await wordBreaks(p,'.teacher-class-detail-heading h2,.teacher-class-detail-heading .button-link'),[],`class heading remains readable at ${width}/${size}`);
  const name=await p.locator('#matrixWrap').evaluate(el=>({column:el.querySelector('.student-matrix-name').getBoundingClientRect().width,frame:el.clientWidth}));
  assert.ok(name.column>=140&&name.column<=name.frame*.6,'pupil names stay readable and leave room for results at '+width+'/'+size+': '+JSON.stringify(name));
  const layout=await p.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,controls:[...document.querySelectorAll('.matrix-controls,.matrix-controls select')].map(el=>({tag:el.tagName,id:el.id,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}))}));
  assert.ok(layout.documentWidth<=layout.viewport+1,'matrix filters stay inside the page at '+width+'/'+size+': '+JSON.stringify(layout));
  assert.ok(layout.controls.every(c=>c.left>=-1&&c.right<=layout.viewport+1),'visible filter controls fit the viewport');
  for(const button of await evidence.all()){
   await button.hover();
   const state=await button.evaluate(el=>{const own=getComputedStyle(el),cell=getComputedStyle(el.closest('td'));return {background:own.backgroundColor,colour:own.color,parentColour:cell.color,border:own.borderTopWidth,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,cellWidth:el.closest('td').getBoundingClientRect().width};});
   assert.equal(state.background,'rgba(0, 0, 0, 0)','hover must reveal the evidence band');assert.equal(state.colour,state.parentColour,'hover must preserve the evidence colour');assert.equal(state.border,'0px');assert.ok(state.height>=44);assert.ok(state.width<=state.cellWidth+1);
  }
  // Keyboard focus and every normal (non-hover) state keep the same semantics.
  await evidence.last().focus();await p.keyboard.press('Shift+Tab');
  const focused=p.locator('#matrixWrap .skill-evidence-link:focus-visible');await expect(focused).toHaveCount(1);
  const outline=await focused.evaluate(el=>({style:getComputedStyle(el).outlineStyle,width:parseFloat(getComputedStyle(el).outlineWidth)}));assert.equal(outline.style,'solid');assert.ok(outline.width>=2);
  const normal=await evidence.evaluateAll(elements=>elements.map(el=>({background:getComputedStyle(el).backgroundColor,colour:getComputedStyle(el).color,parentColour:getComputedStyle(el.closest('td')).color})));
  assert.ok(normal.every(c=>c.background==='rgba(0, 0, 0, 0)'&&c.colour===c.parentColour));
  await p.locator('#matrixWrap').evaluate(el=>el.scrollLeft=0);await p.locator('.matrix-card').scrollIntoViewIfNeeded();
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+`/teacher-matrix-colours-${width}-${size==='200%'?'large':'normal'}.png`,fullPage:true});}
 }
 await filterCount(p,'needs_support',1);await filterCount(p,'mastery_confirmed',0);
 const writes=await p.evaluate(()=>window.__teacherFixture.calls.filter(c=>!['get-teacher-dashboard','get-teacher-student','get-teacher-workspace'].includes(c.fn)&&!(c.fn==='manage-student-invitation'&&c.body.action==='list')));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
});

test('sparse observations stay neutral and do not manufacture a classification or passed unit check',async t=>{
 const rows=Array.from({length:12},(_,i)=>({skillId:'sparse-'+i,code:'SYN-1-S'+String(i+1).padStart(2,'0'),nameHy:'Փորձնական հմտություն '+(i+1),percent:[0,2,4,6].includes(i)?60:null,band:'not_assessed',status:[0,2,4,6].includes(i)?'insufficient_evidence':'not_assessed',evidenceCount:[0,2,4,6].includes(i)?1:0}));
 const learner={...student,matrix:rows,weakSkills:rows,masteryCheck:null,chapterReview:null};
 const {page:p,errors}=await fixture(browser,t,{analytics:{students:[learner],studentCount:1,skills:rows}});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 for(const value of ['mastery_confirmed','needs_support','required_review','no_activity'])await filterCount(p,value,0);
 await filterCount(p,'all',1);await expect(p.locator('#matrixWrap .matrix-cell.not_assessed')).toHaveCount(12);await expect(p.locator('#matrixWrap .skill-evidence-link')).toHaveCount(4);
 const sparse=await p.locator('#matrixWrap .skill-evidence-link').evaluateAll(elements=>elements.map(el=>({text:el.textContent,background:getComputedStyle(el).backgroundColor,colour:getComputedStyle(el).color,parentColour:getComputedStyle(el.closest('td')).color})));
 assert.ok(sparse.every(c=>c.text==='Տվյալները դեռ քիչ են'&&c.background==='rgba(0, 0, 0, 0)'&&c.colour===c.parentColour));
 assert.deepEqual(errors,[]);
});

test('teacher saved history distinguishes unassessed groups from zero, keeps versions and one keyboard-accessible scope',async t=>{
 const details={...studentDetails,sessions:historyEntries(),latestDiagnostic:{assessmentResult:historyReports[1]},latestMasteryCheck:{assessmentResult:historyReports[2]}};
 const {page:p,errors}=await fixture(browser,t,{analytics,studentDetails:details});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await p.locator('#matrixWrap td button').first().click();
 await openTeacherPupilHistory(p);const history=p.locator('.teacher-assessment-history');await expect(history.locator('.assessment-history-list>li')).toHaveCount(3);
 await expect(history.locator('[data-assessment-state=unassessed]')).toHaveCount(3);
 assert.doesNotMatch(await history.innerText(),/0\/0/);
 await expect(history).toContainText('0/3 միավոր · 0%');await expect(history).toContainText('2/3 · 66.67%');
 await expect(history).toContainText('Ստուգումը դեռ չի հանձնվել · 22.39/28 միավոր · 80%');
 await expect(history.locator('[data-assessment-scope]')).toHaveCount(1);await expect(history.locator('[data-assessment-scope]')).toBeHidden();
 await history.locator('.assessment-scope summary').focus();await p.keyboard.press('Enter');
 await expect(history.locator('[data-assessment-scope]')).toBeVisible();await expect(history.locator('[data-assessment-scope]')).toContainText('ամբողջ դասընթացի ընդհանուր գնահատականը չէ');
 await p.keyboard.press('Enter');
 for(const [n,record] of (await history.locator('.assessment-history-list>li').all()).entries()){
  await record.locator('details summary').click();await expect(record).toContainText('policy-'+n);await record.locator('details summary').click();
 }
 await p.emulateMedia({reducedMotion:'reduce'});
 for(const width of [1280,768,390]){
  await p.setViewportSize({width,height:1000});await p.evaluate(()=>document.documentElement.style.fontSize='200%');
  await p.getByTestId('school-work-history').locator(':scope>summary').scrollIntoViewIfNeeded();assert.deepEqual(await p.evaluate(historyReadability,'.teacher-assessment-history'),[],String(width));
  await history.locator('.assessment-history-list>li').first().evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-practice-history-'+width+'.png'});}
 }
 await p.setViewportSize({width:1280,height:1000});await p.evaluate(()=>document.documentElement.style.fontSize='100%');await p.getByTestId('school-work-history').locator(':scope>summary').scrollIntoViewIfNeeded();
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-practice-history-normal.png'});
 const writes=await p.evaluate(()=>window.__teacherFixture.calls.filter(c=>!['get-teacher-dashboard','get-teacher-student','get-teacher-workspace'].includes(c.fn)&&!(c.fn==='manage-student-invitation'&&c.body.action==='list')));
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
});

test('actual teacher matrix exposes split evidence, support counts and direct keyboard details without false no-data',async t=>{
 const {page:p,errors}=await fixture(browser,t,{analytics,studentDetails});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await filterCount(p,'all',1);await filterCount(p,'mastery_confirmed',1);await filterCount(p,'needs_support',1);
 const cells=p.locator('#matrixWrap td');
 for(const [i,text] of ['38%Վարժություն','Տվյալները դեռ քիչ են','Ցուցանիշը հասանելի չէ','Տվյալ դեռ չկա'].entries())await expect(cells.nth(i)).toHaveText(text);
 // School roster (V12): the support flag names the one skill with a classified red estimate; sparse, unavailable and empty skills never flag.
 await openTeacherClassTab(p,'students');
 const support=p.locator('#roster [data-testid="school-support-cell"]');await expect(support).toContainText('Առաջին հմտություն');await expect(support).toContainText('Վարժություն');
 assert.doesNotMatch(await support.innerText(),/Երկրորդ|Երրորդ|Չորրորդ|Դիտել ևս/);
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await p.locator('#matrixStudentFilter').selectOption('needs_support');await expect(p.locator('#matrixWrap tbody tr')).toHaveCount(1);
 const open=cells.first().getByRole('button');await open.focus();await p.keyboard.press('Enter');
 const detail=p.locator('[data-skill-evidence="s1"]');await expect(detail).toHaveAttribute('open','');
 await expect(detail.locator(':scope > summary')).toBeFocused();
 await expect(detail).toContainText('Կայուն · 88%');await expect(detail).toContainText('Աջակցություն է պետք · 38%');await expect(detail).toContainText('Ախտորոշիչ');await expect(detail).toContainText('Վարժություն');
 // School panel: the next step, then the skills, then the check; histories are folded.
 assert.deepEqual(await p.locator('#studentDrawerContent [data-teacher-view=school] > :is(section,details)').evaluateAll(all=>all.map(e=>e.dataset.testid??e.querySelector('h3')?.id)),['school-next-step','school-support-evidence','schoolCheckTitle','school-work-history','school-review-history','more-details']);
 assert.equal(await p.locator('#studentDrawerContent .teacher-skill-grid').count(),0);
 for(const width of [1280,768,390]){
  await p.setViewportSize({width,height:1000});await p.evaluate(()=>document.documentElement.style.fontSize='200%');
  await detail.locator(':scope > summary').scrollIntoViewIfNeeded();await expect(detail.locator(':scope > summary')).toBeVisible();
  assert.equal(await p.locator('.student-drawer-panel').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'drawer fits at '+width);
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await p.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/teacher-skill-evidence-'+width+'.png'});}
 }
 assert.deepEqual(errors,[]);
});

test('repeated matrix renders bind one request and late skill details cannot cross class or actor',async t=>{
 const {page:p,errors}=await fixture(browser,t,{analytics,studentDetails});
 await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await p.locator('#matrixStudentFilter').selectOption('needs_support');await p.locator('#matrixStudentFilter').selectOption('all');
 await p.evaluate(()=>window.__teacherFixture.holds.push('get-teacher-student'));
 await p.locator('#matrixWrap td button').first().click();await expect(p.locator('#studentDrawerName')).toHaveText('Բեռնվում է…');
 assert.equal(await p.evaluate(()=>window.__teacherFixture.calls.filter(c=>c.fn==='get-teacher-student').length),1);
 await p.locator('#closeDrawerBtn').click();await openTeacherNavigation(p, 'classes');await p.locator('#classList .teacher-class-button').nth(1).click();
 await p.evaluate(()=>window.__teacherFixture.release('get-teacher-student'));await expect(p.locator('#studentDrawer')).toBeHidden();await expect(p.locator('#studentDrawerContent')).toBeEmpty();
 await openTeacherClassTab(p,'skills');await openTeacherSkillsTable(p);
 await p.locator('#matrixWrap td button').first().click();await expect(p.locator('[data-skill-evidence="s1"]')).toBeVisible();
 await p.locator('#closeDrawerBtn').click();await p.evaluate(()=>window.__teacherFixture.holds.push('get-teacher-student'));await p.locator('#matrixWrap td button').first().click();
 await p.evaluate(()=>{const s=window.__teacherFixture;s.actor='teacher-b';s.listeners.forEach(fn=>fn('SIGNED_IN',{user:{id:s.actor,email:'new@example.invalid'}}));});
 await p.evaluate(()=>window.__teacherFixture.release('get-teacher-student'));await expect(p.locator('#studentDrawer')).toBeHidden();await expect(p.locator('#studentDrawerContent')).toBeEmpty();assert.deepEqual(errors,[]);
});
