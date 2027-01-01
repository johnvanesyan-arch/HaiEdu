import {wordBreaks} from '../fixtures/word-boundaries.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
// Actual staff documents/controllers, isolated Auth and endpoint DTOs. This is
// browser usability evidence, not privileged hosted authorization acceptance.
let browser;before(async()=>browser=await chromium.launch({headless:true}));after(async()=>browser?.close());
async function fixture(t,file,{width=1280,large=false,evidence=false}={}){
 const role=file==='admin'?'admin':'school_admin';
 const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});t.after(()=>context.close());
 const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({role,large,evidence})=>{
  const classes=[{id:'archived-a',name:'Պահպանված դասարան Ա',isActive:false,subjectProgramIds:['a']},{id:'current-b',name:'Ընթացիկ դասարան Բ',isActive:true,subjectProgramIds:['b']},{id:'current-a',name:'Ընթացիկ դասարան Ա',isActive:true,subjectProgramIds:['a']}];
  const school={id:'school-a',name:'Փորձնական դպրոց',schoolCode:'SYNTHETIC'};
  window.__calls=[];window.__held=[];
  const claims={sub:'actor',session_id:'fixture-staff-session',aal:'aal2',exp:Math.floor(Date.now()/1000)+3600};
  const session={user:{id:'actor'},access_token:'e30.'+btoa(JSON.stringify(claims)).replaceAll('=','')+'.synthetic'};
  const groups=evidence?['diagnostic','practice','practice'].map((mode,index)=>({mode,sessions:1,correct:index===1?0:4,answered:5,accuracy:index===1?0:80,lastActivityAt:'2026-11-0'+(index+1)+'T10:00:00Z',context:{classId:'current-a',subjectProgramId:'a',unitCode:'SYN-U'},contract:{mode,releaseId:'release-a',unitId:index===1?null:'unit-a',blueprintId:'blueprint-'+mode,policyBindingId:'binding-'+mode,modelId:'model-a',runtimeBuildId:'build-'+index}})):[];
  const analytics=body=>({scope:{...body,academicYearId:'year-a'},options:{academicYears:[{id:'year-a',label:'2026–2027'}],programmes:[{id:'a',label:'Առարկա Ա'},{id:'b',label:'Առարկա Բ'}],classes,releases:evidence?[{id:'release-a',label:'Թողարկում 1',subjectProgramId:'a'}]:[],units:evidence?[{id:'unit-a',unitCode:'SYN-U',curriculumReleaseId:'release-a',label:'Փորձնական գլուխ'}]:[]},analytics:{enrollment:{students:2,contexts:2},participation:{students:1,rate:50},diagnostic:{completedContexts:evidence?1:0,eligibleContexts:2,completionRate:evidence?50:0,averageAccuracy:evidence?80:null},mastery:{attemptedContexts:0,passedContexts:0,passRate:null},evidence:{exactSessions:groups.length,completedSessions:groups.length},chapterReview:{completedSessions:0},evidenceGroups:groups,activity:{windowDays:7,currentStudents:2,weeks:[]},classes:evidence?[{classId:'current-a',subjectProgramId:'a',students:2,currentStudents:2,weeks:[0,0,0,0,0,0,0,1],units:[{unitCode:'SYN-U',started:1,diagnosticCompleted:1,practiceCompleted:1,checkAttempted:0,checkPassed:0,recent:1}]}]:[]}});
  window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:{id:'actor'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}})}},from:table=>({select(){return this;},eq(){return this;},order:async()=>({data:[{...school,school_code:school.schoolCode}]}),maybeSingle:async()=>({data:{role,account_status:'active'}})}),functions:{invoke:async(name,{body})=>{
   window.__calls.push({name,body});
   if(name==='get-school-performance-analytics'){
    if(window.__holdAnalytics)await new Promise(resolve=>window.__held.push(resolve));
    return{data:analytics(body)};
   }
   if(name==='get-school-teachers')return{data:{teachers:[{membership_id:'teacher-a',display_name:'Փորձնական ուսուցիչ',email:'synthetic@example.test',membership_status:'active',account_status:'active',subjects:[],classes}]}};
   if(name==='get-school-admin-overview')return{data:{schools:[{...school,teachers:[{membershipId:'teacher-a',displayName:'Փորձնական ուսուցիչ',subjects:[],classes:classes.map(c=>({...c,academicYear:'2026–2027',students:[]}))}]}]}};
   if(name==='manage-school-academic-year')return{data:{years:[]}};
   if(name==='get-school-subject-options')return{data:{subjects:[]}};
   if(name==='manage-staff-invitation')return{data:{invitations:[]}};
   if(name==='get-admin-dashboard'){
    const actor={id:'actor',role:'admin'};
    if(body.view==='school_detail')return{data:{actor,school,admins:[],teachers:[{id:'teacher-a',displayName:'Փորձնական ուսուցիչ',accountStatus:'active',membershipStatus:'active',subjects:[],classes:classes.map(c=>({...c,active:c.isActive,academicYear:'2026–2027',studentCount:0}))}]}};
    if(body.view==='schools')return{data:{actor,schools:[school],total:1,page:1}};
    return{data:{actor,summary:{},attention:[],recentAudit:[]}};
   }
   throw Error('Unexpected isolated endpoint '+name);
  }}};
  if(large)document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='32px');
 },{role,large,evidence});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:"export const createClient=()=>window.__haieduSupabaseClient;\nexport {sessionOwner as accountSessionIdentity} from './auth-session-publication.mjs';\nexport function createReadOnlyClient(_url,_key,{accessToken}){\n return {from(table){if(table!=='profiles')throw Error('Unexpected read-only fixture table');\n  const query=window.__haieduSupabaseClient.from(table);let actor;\n  return {select(columns){query.select(columns);return this;},eq(key,value){if(key!=='id')throw Error('Unexpected profile selector');actor=value;query.eq(key,value);return this;},\n   async maybeSingle(){const session=(await window.__haieduSupabaseClient.auth.getSession()).data.session;\n    if(!session||actor!==session.user.id||await accessToken()!==session.access_token)throw Error('Captured profile identity changed');\n    return query.maybeSingle();}};}};\n}"});
  if(u.origin!=='https://class-history.test')return route.abort();
  try{return route.fulfill({body:await readFile(new URL('../../web'+u.pathname,import.meta.url)),contentType:u.pathname.endsWith('.html')?'text/html':/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});}catch{return route.fulfill({status:404,body:''});}
 });
 const params=file==='school-teacher'?'?school=school-a&membership=teacher-a':file==='admin'?'#schoolsSection':'';
 await page.goto(`https://class-history.test/${file}.html${params}`);
 return{page,errors};
}
async function screenshot(page,name){if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/'+name+'.png',fullPage:true});}}
for(const file of ['school-admin','admin'])for(const width of [390,1280])test(`${file} preserves separate practice versions and baseline at ${width}px/200%`,async t=>{
 const {page:p,errors}=await fixture(t,file,{width,large:true,evidence:true});
 if(file==='admin'){
  await p.getByTestId('admin-school-row').click();await p.getByTestId('admin-school-results').locator('summary').first().click();
  await expect(p.getByTestId('school-result-row')).toHaveCount(1);await expect(p.getByTestId('school-result-row')).toContainText('0 / 2');
  await p.locator('#schoolResultsBody [data-record]>summary').click();
 }else{
  await p.locator('.hm-role-nav a[href="#resultsPanel"]').click();
  // The grid counts pupils; results of different versions stay apart in the record below.
  await expect(p.getByTestId('school-result-row')).toHaveCount(1);await expect(p.getByTestId('school-result-row')).toContainText('0 / 2');
  await p.getByTestId('school-results-details').locator(':scope>summary').click();
 }
 const root=file==='admin'?p.locator('#schoolResultsBody [data-evidence]'):p.locator('#analyticsEvidenceGroups');
 const practice=root.locator('[data-evidence-purpose=practice]'),baseline=root.locator('[data-evidence-purpose=diagnostic]');
 await expect(practice).toBeVisible();await expect(baseline).toBeVisible();
 assert.ok(await root.evaluate(el=>[...el.querySelectorAll('[data-evidence-purpose]')].map(e=>e.dataset.evidencePurpose).join(',')==='practice,diagnostic'));
 await expect(practice).toContainText('2 առանձին արդյունք');await expect(practice).toContainText('Ընթացիկ դասարան Ա');await expect(practice).toContainText('Փորձնական գլուխ');
 const older=practice.locator('.evidence-other-versions');await expect(older).toHaveJSProperty('open',false);
 await older.locator(':scope>summary').focus();await p.keyboard.press('Enter');await expect(older).toHaveAttribute('open','');
 await expect(older).toContainText('0/5');await expect(older).toContainText('0%');await expect(older).toContainText('Փորձնական գլուխ');
 if(file==='school-admin')await expect(p.locator('#analyticsMessage')).toBeEmpty();
 await expect(root.locator('.evidence-technical-details[open]')).toHaveCount(0);
 const technical=older.locator('.evidence-technical-details');await technical.locator('summary').press('Enter');await expect(technical).toContainText('build-1');
 await technical.locator('summary').press('Enter');await older.scrollIntoViewIfNeeded();
 const layout=await p.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,evidence:[...document.querySelectorAll('.evidence-purpose,.evidence-other-versions')].filter(e=>e.getClientRects().length).map(e=>({width:e.clientWidth,scroll:e.scrollWidth}))}));
 assert.ok(layout.document<=layout.viewport+1,JSON.stringify(layout));assert.ok(layout.evidence.every(e=>e.scroll<=e.width+1),JSON.stringify(layout));
 await screenshot(p,'bf05-'+file+'-'+width);
 assert.deepEqual(await wordBreaks(p,'.evidence-purpose h4,.evidence-purpose h5,.evidence-other-versions>summary'),[]);
 assert.deepEqual(errors,[]);
});
for(const width of [390,1280])test(`School Admin uses scoped active classes and folded named history at ${width}px/200%`,async t=>{
 const {page:p,errors}=await fixture(t,'school-admin',{width,large:true});
 await p.locator('.hm-role-nav a[href="#resultsPanel"]').click();await p.locator('#analyticsMoreFilters>summary').click();
 await expect(p.locator('#analyticsClassFilter option')).toHaveCount(3);
 await p.locator('#analyticsProgrammeFilter').selectOption('a');await expect(p.locator('#analyticsClassFilter option')).toHaveCount(2);
 await p.locator('#analyticsArchivedClasses').check();await expect(p.locator('#analyticsClassFilter option')).toHaveCount(3);
 await p.locator('#analyticsClassFilter').selectOption('archived-a');await expect.poll(()=>p.locator('#analyticsClassFilter').inputValue()).toBe('archived-a');
 await p.locator('#analyticsArchivedClasses').uncheck();await expect(p.locator('#analyticsClassFilter option')).toHaveCount(2);assert.equal(await p.locator('#analyticsClassFilter').inputValue(),'');
 await screenshot(p,'school-analytics-classes-'+width);
 assert.deepEqual(await wordBreaks(p,'.analytics-filters label,.sa-stat>span'),[]);
 const layout=await p.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,outside:[...document.querySelectorAll('main *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+1&&!e.closest('.hm-role-nav')).slice(0,8).map(e=>({tag:e.tagName,className:e.className,text:e.textContent.slice(0,100),right:e.getBoundingClientRect().right}))}));assert.ok(layout.scrollWidth<=layout.width+1,JSON.stringify(layout));
 await p.locator('.hm-role-nav a[href="#teachersPanel"]').click();
 // The list names the open classes; their history is on the teacher's own page.
 await expect(p.getByTestId('school-teacher-row')).toHaveCount(1);await expect(p.getByTestId('school-teacher-row')).toContainText('Ընթացիկ դասարան Ա');
 await screenshot(p,'school-class-history-'+width);
 const rosterLayout=await p.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,outside:[...document.querySelectorAll('#teachersPanel *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>({tag:e.tagName,className:e.className,text:e.textContent.slice(0,100),right:e.getBoundingClientRect().right}))}));assert.ok(rosterLayout.scrollWidth<=rosterLayout.width+1,JSON.stringify(rosterLayout));
 await p.getByTestId('school-teacher-row').click();await expect(p.locator('#teacherClasses details.class-history')).toHaveCount(1);
 assert.equal(await p.locator('#teacherClasses details.class-history').getAttribute('open'),null);
 await expect(p.locator('#teacherClasses')).toContainText('Ընթացիկ դասարան Ա');
 await p.locator('#teacherClasses details.class-history>summary').click();await expect(p.locator('#teacherClasses details.class-history')).toContainText('Պահպանված դասարան Ա');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await screenshot(p,'school-teacher-history-'+width);assert.deepEqual(await wordBreaks(p,'#teacherClassesTitle,.teacher-class-title strong'),[]);assert.deepEqual(errors,[]);
});
for(const width of [390,1280])test(`Master Admin filters exact programmes and retains history at ${width}px/200%`,async t=>{
 const {page:p,errors}=await fixture(t,'admin',{width,large:true});await p.getByTestId('admin-school-row').click();
 const teacher=p.getByTestId('admin-school-teachers').locator('.admin-people>li>details');await teacher.locator(':scope>summary').click();
 const history=teacher.locator('details.class-history');await expect(history).toHaveJSProperty('open',false);await expect(history).toContainText('Պահպանված դասարան Ա');
 assert.ok(['none','normal'].includes(await history.locator(':scope>summary').evaluate(e=>getComputedStyle(e,'::after').content)),'nested history must not inherit the open parent card’s Close action');
 await history.locator(':scope>summary').press('Enter');await expect(history).toHaveAttribute('open','');await expect(teacher).toHaveAttribute('open','');await history.locator(':scope>summary').press('Enter');await expect(history).toHaveJSProperty('open',false);
 const openFilters=async()=>{await p.getByTestId('admin-school-results').locator('summary').first().click();await p.locator('#schoolResultsBody details').filter({has:p.locator('form')}).locator(':scope>summary').click();};
 await openFilters();const form=p.locator('#schoolResultsBody form');
 await expect(form.locator('[name=classId] option')).toHaveCount(3);await form.locator('[name=subjectProgramId]').selectOption('a');await expect(form.locator('[name=classId] option')).toHaveCount(2);
 await form.locator('[name=includeArchived]').check();await expect(form.locator('[name=classId] option')).toHaveCount(3);await form.locator('[name=classId]').selectOption('archived-a');
 await expect.poll(()=>form.locator('[name=classId]').inputValue()).toBe('archived-a');await form.locator('[name=includeArchived]').uncheck();await expect(form.locator('[name=classId] option')).toHaveCount(2);
 await screenshot(p,'master-class-history-'+width);
 assert.deepEqual(await wordBreaks(p,'#schoolSection summary,#schoolSection strong,#schoolSection a'),[]);
 const layout=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,outside:[...document.querySelectorAll('#schoolSection *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>({tag:e.tagName,className:e.className,right:e.getBoundingClientRect().right})),clipped:[...document.querySelectorAll('.class-archive-toggle')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)}));assert.ok(layout.scroll<=layout.width+1,JSON.stringify(layout));assert.deepEqual(layout.clipped,[]);
 await p.evaluate(()=>window.__holdAnalytics=true);await form.locator('[name=subjectProgramId]').selectOption('b');await p.waitForFunction(()=>window.__held.length===1);
 await p.locator('#schoolSection a[href="#schoolsSection"]').click();await p.getByTestId('admin-school-row').click();await openFilters();await p.waitForFunction(()=>window.__held.length===2);
 await p.evaluate(()=>{window.__holdAnalytics=false;window.__held.shift()();window.__held.shift()();});
 await expect(form.locator('[name=subjectProgramId]')).toHaveValue('');assert.deepEqual(errors,[]);
});
