// Practice a teacher sends, from the weak-skill row to the pupil's mistakes, in the real pages.
// Synthetic identities and service replies only; the rules themselves are covered by
// tests/results-and-practice-integration.py against a local database.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {fixture} from '../fixtures/teacher-performance-browser.mjs';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {openTeacherNavigation} from '../../scripts/teacher-navigation-qa.mjs';
import {openTeacherClassTab,openTeacherSkillsTable} from '../../scripts/teacher-class-qa.mjs';
const id=n=>`86000000-0000-4000-8000-${String(n).padStart(12,'0')}`,version='sent-practice-v1';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});
async function shot(page,name){
 const dir=process.env.SENT_PRACTICE_SCREENSHOTS_DIR;if(!dir)return;await mkdir(dir,{recursive:true});
 await page.evaluate(async()=>{document.activeElement?.blur();scrollTo(0,0);await document.fonts.ready;await new Promise(r=>setTimeout(r,250));});
 await page.screenshot({path:`${dir}/${name}.png`,fullPage:true});
}
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
async function bothSizes(page,name){
 for(const scale of [100,200]){
  await page.evaluate(s=>{document.documentElement.style.fontSize=s+'%';},scale);
  assert.equal(await fits(page),true,`${name} fits at ${scale}%`);await shot(page,`${name}-${scale}`);
 }
 await page.evaluate(()=>{document.documentElement.style.fontSize='';});
}

const names=['Անի Պետրոսյան','Դավիթ Սարգսյան','Նարեկ Գրիգորյան','Լիլիթ Ավետիսյան','Մարիամ Հակոբյան'];
const bands=[['needs_support',33],['needs_support',40],['needs_support',42],['secure',88],['not_assessed',null]];
const skill=(n,name,band='developing',percent=50)=>({skillId:id(n),id:id(n),code:`SYN-1-S0${n}`,nameHy:name,status:band,band,percent,evidenceCount:4});
const skills=[skill(1,'Գծային հավասարման լուծում'),skill(2,'Հավասարում կազմելը խնդրից')];
const students=names.map((displayName,i)=>({id:id(10+i),displayName,matrix:[skill(1,skills[0].nameHy,...bands[i]),skill(2,skills[1].nameHy,i===0?'developing':'secure',60)],weakSkills:[],latestActivityAt:'2026-11-01',recentAccuracy:null}));
const prompts=['Լուծեք հավասարումը՝ 3x + 5 = 20','Լուծեք հավասարումը՝ 2(x − 3) = 8','Լուծեք հավասարումը՝ 4x − 7 = 2x + 9','Լուծեք հավասարումը՝ x/3 = 6','Լուծեք հավասարումը՝ 5 − 2x = −7','Լուծեք հավասարումը՝ 7x = 49','Լուծեք հավասարումը՝ x + 9 = 4'];
const bank={version,skill:{id:id(1),name:skills[0].nameHy},today:'2026-12-26',endsOn:'2027-05-31',
 pupils:students.map((s,i)=>({enrollmentId:id(20+i),studentId:s.id,studentName:s.displayName,ready:i!==4})),
 questions:prompts.map((prompt,i)=>({id:id(30+i),prompt,type:i%2?'numeric':'choice',options:i%2?[]:[{id:'A',text:'5'},{id:'B',text:'8'},{id:'C',text:'15'}],answeredBy:i===0?[id(20),id(21)]:[]}))};
const answers=cancelled=>({version,id:id(50),skillId:id(1),title:skills[0].nameHy,questionCount:5,dueOn:'2027-01-15',sentAt:'2026-12-26T09:00:00Z',readOnly:false,
 pupils:[{enrollmentId:id(20),name:names[0],state:'finished',correct:4,finishedAt:'2026-12-28T09:00:00Z'},{enrollmentId:id(21),name:names[1],state:'finished',correct:2,finishedAt:'2026-12-29T09:00:00Z'},{enrollmentId:id(22),name:names[2],state:cancelled?'cancelled':'not_started',correct:null,finishedAt:null}],
 questions:[[2,'8',0],[4,'6',1],[1,'7',1],[0,'5',2],[3,'18',2]].map(([i,right,correct])=>({id:id(30+i),prompt:prompts[i],right,answered:2,correct}))});

async function openSkills(t,{width=1280,active=true,pupils=students,taught=skills,sendable,listFails=false,tab='skills',stands}={}){
 const f=await fixture(browser,t,{archives:0,mobile:width<500,viewport:{width,height:1000},analytics:{students:pupils,studentCount:pupils.length,skills:taught,isActive:active}});
 // The shared fixture uses short ids; this one gives the open unit the real id shape and adds the practice service.
 await f.page.evaluate(({bank,answers,cancelled,id3,unit,sendable,listFails,stands})=>{
  const functions=window.__haieduSupabaseClient.functions,original=functions.invoke.bind(functions);
  const state=window.__practice={calls:[],sent:[],next:[]};
  functions.invoke=async(fn,args)=>{
   if(fn==='manage-teacher-task-delivery'&&args.body.action.startsWith('practice_')){
    const {action,payload}=args.body;state.calls.push(JSON.parse(JSON.stringify(args.body)));
    const planned=state.next.length&&action!=='practice_list'?state.next.shift():null;
    if(planned)return {data:null,error:Object.assign(Error('failed'),{context:{status:planned.status,json:async()=>({error:planned.code})}})};
    if(action==='practice_choices')return {data:bank};
    if(action==='practice_send'){state.sent=[{id:answers.id,skillId:answers.skillId,title:answers.title,questionCount:5,dueOn:answers.dueOn,sentAt:answers.sentAt,pupilCount:3,finishedCount:2,cancelledCount:0}];return {data:{version:bank.version,id:answers.id,title:answers.title,pupilCount:payload.enrollmentIds.length}};}
    if(action==='practice_list'&&listFails)return {data:null,error:Object.assign(Error('failed'),{context:{status:503,json:async()=>({error:'service_unavailable'})}})};
    if(action==='practice_list')return {data:{version:bank.version,sent:state.sent,hasMore:false,...sendable&&{skillIds:sendable},...stands&&{pupils:state.stands??stands}}};
    return {data:action==='practice_cancel'?cancelled:answers};
   }
   const result=structuredClone(await original(fn,args));
   if(fn==='get-teacher-dashboard'&&args.body.readMode==='class')for(const c of result.data.classes){c.selectedUnit={...c.selectedUnit,curriculumReleaseId:id3,unitId:unit};c.unitOptions=[c.selectedUnit];}
   return result;
  };
 },{bank,answers:answers(false),cancelled:answers(true),id3:id(3),unit:id(4),sendable,listFails,stands});
 await openTeacherNavigation(f.page,'classes');
 await f.page.locator('#classList .teacher-class-button').first().click();
 await openTeacherClassTab(f.page,tab,{timeout:5000});
 return f;
}
const calls=(page,action)=>page.evaluate(a=>window.__practice.calls.filter(c=>c.action==='practice_'+a),action);

test('weak skills are named, and practice goes from the row to the answers',async t=>{
 for(const width of [1280,390]){
  const {page,errors}=await openSkills(t,{width}),rows=page.getByTestId('weak-skill');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Գծային հավասարման լուծում');await expect(rows.first()).toContainText('Աջակցություն է պետք՝ Անի Պետրոսյան, Դավիթ Սարգսյան, Նարեկ Գրիգորյան');
  await expect(rows.first().getByRole('img',{name:'3 աշակերտ՝ աջակցություն է պետք, 1 աշակերտ՝ կայուն, 1 աշակերտ՝ տվյալները քիչ են կամ դեռ չկան'})).toBeVisible();
  await expect(page.getByTestId('skills-headline')).toHaveText('Ամենից շատ աջակցություն է պետք «Գծային հավասարման լուծում» հմտության համար');
  await expect(rows.nth(1)).toContainText('Զարգացող՝ Անի Պետրոսյան');
  await bothSizes(page,`skills-${width}`);
  await rows.first().getByRole('button',{name:/Ուղարկել վարժանք/}).click();
  await expect(page.getByRole('heading',{name:'Ուղարկել վարժանք'})).toBeFocused();
  const pupils=page.getByRole('group',{name:/Աշակերտներ/}),questions=page.getByRole('group',{name:/Հարցեր/});
  await expect(page.getByRole('group',{name:'Աշակերտներ · ընտրված է 3-ը'})).toBeVisible();
  await expect(page.getByRole('group',{name:'Հարցեր · ընտրված է 5-ը'})).toBeVisible();
  assert.deepEqual(await pupils.getByRole('checkbox').evaluateAll(all=>all.map(b=>[b.checked,b.disabled])),[[true,false],[true,false],[true,false],[false,false],[false,true]],'Pupils who need support are ticked; one without a starting check cannot be');
  await expect(questions.getByRole('checkbox',{name:/3x \+ 5/})).toBeHidden();
  await page.getByRole('button',{name:'Ցույց տալ ևս 2 հարց'}).click();
  await expect(questions.getByRole('checkbox',{name:/3x \+ 5.*2 աշակերտ այս հարցին արդեն պատասխանել է/s})).toBeVisible();
  await page.getByLabel('Վերջնաժամկետ (ըստ ցանկության)').fill('2027-01-15');
  await bothSizes(page,`send-${width}`);
  await page.getByRole('button',{name:'Ուղարկել 3 աշակերտի'}).click();
  await expect(page.getByTestId('practice-finished')).toHaveText('Կատարել է 2 աշակերտ՝ 3-ից');
  const [{payload,context}]=await calls(page,'send');
  assert.deepEqual(context,{assignmentId:'assignment-a',curriculumReleaseId:id(3),unitId:id(4)});
  assert.deepEqual([payload.skillId,payload.enrollmentIds,payload.itemIds.length,payload.dueOn],[id(1),[id(20),id(21),id(22)],5,'2027-01-15']);
  await expect(page.locator('[data-practice-pupil=finished]').first()).toContainText('4/5');
  await expect(page.getByText('Մնացած 2 հարցին բոլորը ճիշտ են պատասխանել։')).toBeVisible();
  await bothSizes(page,`answers-${width}`);
  await page.getByRole('button',{name:'Չեղարկել նրանց համար, ովքեր չեն սկսել'}).click();
  assert.equal((await calls(page,'cancel')).length,0,'Cancelling asks first');
  await page.getByRole('button',{name:'Այո, չեղարկել'}).click();
  await expect(page.getByTestId('practice-finished')).toHaveText('Կատարել է 2 աշակերտ՝ 2-ից');
  await page.getByTestId('practice-back').click();
  await expect(page.locator('#matrixAnalyticsCard')).toBeVisible();
  await expect(page.getByTestId('practice-sent-list')).toContainText('Կատարել է 2 աշակերտ՝ 3-ից');
  await bothSizes(page,`sent-list-${width}`);
  await page.getByRole('button',{name:/Տեսնել պատասխանները/}).click();
  await expect(page.getByTestId('practice-finished')).toBeVisible();
  assert.deepEqual(errors,[]);
 }
});
test('a lost reply asks again with the same request, and a refusal sends nothing',async t=>{
 const {page,errors}=await openSkills(t);
 await page.getByRole('button',{name:/Ուղարկել վարժանք · Գծային/}).click();
 const send=page.locator('[data-practice-send]');await expect(send).toHaveText('Ուղարկել 3 աշակերտի');
 await page.evaluate(()=>window.__practice.next.push({status:503,code:'service_unavailable'},{status:409,code:'assignment_preview_stale'}));
 await send.click();
 await expect(send).toHaveText('Ստուգել՝ արդյոք ուղարկվել է');
 await expect(page.getByRole('checkbox').first()).toBeDisabled();
 await page.getByTestId('practice-back').click();
 await expect(page.locator('[data-practice-status]')).toContainText('Նախ ստուգեք');
 await send.click();
 await expect(page.locator('[data-practice-status]')).toContainText('Հարցերի ցանկը փոխվել է');
 const sent=await calls(page,'send');assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);
 await expect(page.getByRole('checkbox').first()).toBeEnabled();
 await page.getByRole('group',{name:/Աշակերտներ/}).getByRole('checkbox',{name:/Անի/}).uncheck();
 await expect(send).toHaveText('Ուղարկել 2 աշակերտի');
 await page.getByTestId('practice-back').click();await expect(page.getByTestId('weak-skill').first()).toBeVisible();
 assert.deepEqual(errors,[]);
});
test('equally common weak skills start with the lowest result, not the skill code',async t=>{
 // One pupil, four skills still developing; the second and third carry two separate results each.
 const row=(n,...percents)=>{const s=skill(n,`Հմտություն ${n}`,'developing',percents[0]);
  return percents.length===1?s:{...s,status:'mixed_contracts',band:'not_assessed',percent:null,estimates:percents.map(percent=>({status:'developing',band:'developing',percent,evidenceCount:8}))};};
 const matrix=[row(3,65),row(5,62,71),row(7,65,56),row(8,49)];
 const {page,errors}=await openSkills(t,{taught:matrix.map(({skillId,id,code,nameHy})=>({skillId,id,code,nameHy})),pupils:[{...students[0],matrix}]});
 await expect(page.getByTestId('weak-skill').locator('strong')).toHaveText(['Հմտություն 8','Հմտություն 7','Հմտություն 5','Հմտություն 3']);
 assert.deepEqual(errors,[]);
});
test('sending from the pupil list or the panel opens the form for that pupil alone',async t=>{
 for(const width of [1280,390])for(const from of ['list','panel']){
  const {page,errors}=await openSkills(t,{width,tab:'students'});
  await expect(page.getByTestId('class-lead')).toHaveText('5 աշակերտից 3-ին աջակցություն է պետք');
  const row=page.getByTestId('school-roster-row').filter({hasText:'Դավիթ Սարգսյան'});
  if(from==='list'){await bothSizes(page,`pupils-${width}`);await row.getByRole('button',{name:/^Ուղարկել վարժանք/}).click();}
  else{
   await page.evaluate(student=>{window.__teacherFixture.studentDetailsById={[student.id]:{...student,student,unitCode:'SYN-1',skills:student.matrix,recentAttempts:[],sessions:[],modeSummary:{}}};},students[1]);
   await row.locator('.roster-name').click();
   const next=page.getByTestId('school-next-step');await expect(next).toContainText('Աշխատել «Գծային հավասարման լուծում» հմտության վրա');
   await next.getByRole('button',{name:/^Ուղարկել վարժանք/}).click();await expect(page.locator('#studentDrawer')).toBeHidden();
  }
  await expect(page.getByRole('tab',{name:'Հմտություններ',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('heading',{name:'Ուղարկել վարժանք'})).toBeFocused();
  await expect(page.getByRole('group',{name:'Աշակերտներ · ընտրված է 1-ը'})).toBeVisible();
  assert.deepEqual(await page.getByRole('group',{name:/Աշակերտներ/}).getByRole('checkbox').evaluateAll(all=>all.map(b=>b.checked)),[false,true,false,false,false]);
  await page.locator('[data-practice-send]').click();await expect(page.getByTestId('practice-finished')).toBeVisible();
  assert.deepEqual((await calls(page,'send'))[0].payload.enrollmentIds,[id(21)]);
  assert.deepEqual(errors,[]);
 }
});
test('a failed load for one pupil retries for that pupil, not for the class',async t=>{
 const {page}=await openSkills(t,{tab:'students'});
 await page.evaluate(()=>window.__practice.next.push({status:503,code:'service_unavailable'}));
 await page.getByTestId('school-roster-row').filter({hasText:'Դավիթ Սարգսյան'}).getByRole('button',{name:/^Ուղարկել վարժանք/}).click();
 await page.getByRole('button',{name:'Կրկին փորձել'}).click();
 await expect(page.getByRole('group',{name:'Աշակերտներ · ընտրված է 1-ը'})).toBeVisible();
 await expect(page.getByRole('checkbox',{name:/Դավիթ/})).toBeChecked();
});
test('a pupil whose practice is now strong is not flagged anywhere',async t=>{
 const e=(mode,percent,day)=>({status:percent>74?'secure':'needs_support',band:percent>74?'secure':'needs_support',percent,evidenceCount:6,lastAttemptAt:`2026-12-${day}T09:00:00Z`,contract:{mode,modelId:'m-'+mode}});
 const matrix=[{...skill(1,skills[0].nameHy),status:'mixed_contracts',band:'not_assessed',percent:null,estimates:[e('diagnostic',30,'01'),e('practice',88,'20')]}];
 const {page}=await openSkills(t,{taught:[skills[0]],pupils:[{...students[0],matrix}],tab:'students'});
 await expect(page.getByTestId('class-lead')).toHaveText('Աջակցության կարիք չի երևում');
 await expect(page.getByTestId('school-roster-row').getByTestId('school-support-cell').locator('.school-pill')).toHaveCount(0);
 await openTeacherClassTab(page,'skills',{timeout:5000});
 await expect(page.getByTestId('weak-skill')).toHaveCount(0);await expect(page.getByTestId('steady-skill')).toHaveCount(1);
 await expect(page.getByTestId('skills-headline')).toHaveText('Աջակցության կարիք չի երևում');
});
test('a weak skill without questions says so instead of offering to send',async t=>{
 for(const width of [1280,390]){
  const {page,errors}=await openSkills(t,{width,sendable:[id(1)]}),rows=page.getByTestId('weak-skill'),send={name:/Ուղարկել վարժանք/};
  await expect(rows.nth(1)).toContainText('Ուղարկելու հարց դեռ չկա');await expect(rows.nth(1).getByRole('button')).toHaveCount(0);
  await expect(rows.first().getByRole('button',send)).toBeVisible();await expect(page.getByTestId('weak-skill-no-questions')).toHaveCount(1);
  await bothSizes(page,`no-questions-${width}`);
  // It stays so when the table is filtered, and the other skill still sends and gets its focus back.
  await openTeacherSkillsTable(page);await page.locator('#matrixStudentFilter').selectOption('needs_support');await expect(page.getByTestId('weak-skill-no-questions')).toHaveCount(1);
  await rows.first().getByRole('button',send).click();await expect(page.getByRole('heading',{name:'Ուղարկել վարժանք'})).toBeFocused();
  // Read when the class opens, when the skills tab opens, and after coming back.
  await page.getByTestId('practice-back').click();await expect.poll(async()=>(await calls(page,'list')).length).toBe(3);
  await expect(rows.first().getByRole('button',send)).toBeFocused();assert.deepEqual(errors,[]);
 }
 const {page}=await openSkills(t,{sendable:[]});
 await expect(page.getByTestId('weak-skill-no-questions')).toHaveCount(2);await expect(page.getByRole('button',{name:/Ուղարկել վարժանք/})).toHaveCount(0);
});
test('the pupils tab offers sending only for a skill that has a question',async t=>{
 const send={name:/^Ուղարկել վարժանք/},weak=page=>page.getByTestId('school-roster-row').filter({hasText:'Դավիթ Սարգսյան'});
 for(const width of [1280,390]){
  const {page,errors}=await openSkills(t,{width,sendable:[id(9)],tab:'students'});
  await expect(weak(page).getByRole('button',{name:'Դիտել · Դավիթ Սարգսյան',exact:true})).toBeVisible();await expect(page.locator('#roster').getByRole('button',send)).toHaveCount(0);
  assert.deepEqual((await calls(page,'list')).map(c=>[c.context,c.payload]),[[{assignmentId:'assignment-a',curriculumReleaseId:id(3),unitId:id(4)},{}]],'One read for the open unit');
  await bothSizes(page,`pupils-no-questions-${width}`);
  assert.deepEqual(errors,[]);
 }
 // A skill with a question keeps its button. An unknown or failed answer changes nothing.
 for(const options of [{sendable:[id(1)]},{},{listFails:true}]){
  const {page,errors}=await openSkills(t,{...options,tab:'students'});
  await expect.poll(async()=>(await calls(page,'list')).length).toBe(1);await page.waitForTimeout(200);
  await expect(weak(page).getByRole('button',send)).toBeVisible();assert.deepEqual(errors,[]);
 }
 // No weak skill, or an archived class: no send button. The one read stays, because sent practice counts as recent work.
 const calmPupil={...students[0],matrix:[skill(1,'Հմտություն 1','secure',90)]};
 for(const options of [{taught:[skill(1,'Հմտություն 1')],pupils:[calmPupil]},{active:false}]){
  const calm=await openSkills(t,{...options,tab:'students'});await calm.page.waitForTimeout(200);
  await expect(calm.page.locator('#roster').getByRole('button',send)).toHaveCount(0);assert.equal((await calls(calm.page,'list')).length,1);
 }
});
// Where each pupil's newest practice stands, as the service returns it. Pupil 1 finished, 2 has not started, 3 is late.
const stand=(n,state,more={})=>({studentId:id(9+n),skillId:id(1),id:id(50),state,correct:state==='finished'?3:null,questionCount:5,dueOn:'2027-01-15',overdue:false,
 finishedAt:state==='finished'?'2026-12-28T09:00:00Z':null,workedAt:state==='finished'?'2026-12-28T09:00:00Z':null,...more});
const row=(page,n)=>page.getByTestId('school-roster-row').filter({hasText:names[n-1]});
const send=/^Ուղարկել վարժանք/,seeAnswers=/^Տեսնել պատասխանները/;

test('practice already sent is shown beside the pupil, and a finished one leads to its answers',async t=>{
 for(const width of [1280,390]){
  const {page,errors}=await openSkills(t,{width,tab:'students',sendable:[id(1),id(2)],stands:[stand(1,'finished'),stand(2,'not_started'),stand(3,'started',{overdue:true,dueOn:'2026-12-20'})]});
  await expect(row(page,1)).toContainText('Ուղարկված վարժանք՝ 5-ից 3-ը ճիշտ · 28.12.2026');
  await expect(row(page,1)).toContainText('33%');await expect(row(page,1)).toContainText('Վերջին աշխատանքը՝ 28.12.2026');
  await expect(row(page,1).getByRole('button',{name:send})).toHaveCount(0);
  // Not finished: nothing to send again until the day has passed.
  await expect(row(page,2)).toContainText('Վարժանքն ուղարկված է · դեռ չի սկսել · մինչև 15.01.2027');
  await expect(row(page,2).getByRole('button',{name:send})).toHaveCount(0);await expect(row(page,2).getByRole('button',{name:/^Դիտել/})).toBeVisible();
  await expect(row(page,3)).toContainText('սկսել է, բայց չի ավարտել · ժամկետն անցել է՝ 20.12.2026');await expect(row(page,3).getByRole('button',{name:send})).toBeVisible();
  await bothSizes(page,`sent-beside-pupil-${width}`);
  await row(page,1).getByRole('button',{name:seeAnswers}).click();
  await expect(page.getByTestId('practice-results')).toBeVisible();await expect(page.getByTestId('practice-finished')).toContainText('Կատարել է 2 աշակերտ');
  assert.deepEqual((await calls(page,'results')).map(c=>c.payload),[{id:id(50)}]);
  await page.getByTestId('practice-back').click();await expect(page.getByTestId('practice-results')).toHaveCount(0);assert.deepEqual(errors,[]);
 }
});

test('a finished practice stops being news after newer course work, and says when none or all are right',async t=>{
 const worked=at=>students.map((s,i)=>i?s:{...s,matrix:[{...s.matrix[0],lastAttemptAt:at},s.matrix[1]]});
 const older=await openSkills(t,{tab:'students',pupils:worked('2026-12-27T09:00:00Z'),stands:[stand(1,'finished')]});
 await expect(row(older.page,1)).toContainText('5-ից 3-ը ճիշտ');
 const newer=await openSkills(t,{tab:'students',pupils:worked('2026-12-29T09:00:00Z'),stands:[stand(1,'finished'),stand(2,'finished',{correct:0}),stand(3,'finished',{correct:5}),stand(4,'finished',{correct:9})]});
 await expect(row(newer.page,2)).toContainText('Ուղարկված վարժանք՝ ճիշտ պատասխան չկա');await expect(row(newer.page,3)).toContainText('5-ից 5-ը ճիշտ');
 await expect(row(newer.page,1)).not.toContainText('Ուղարկված վարժանք');await expect(row(newer.page,1).getByRole('button',{name:send})).toBeVisible();
 // A result that cannot be true is not shown.
 await expect(row(newer.page,4)).not.toContainText('Ուղարկված վարժանք');
});

test("the pupil's panel makes the finished practice the next step and explains the unchanged score",async t=>{
 const open=async(options,n)=>{
  const f=await openSkills(t,{tab:'students',sendable:[id(1),id(2)],...options});await expect(row(f.page,n)).toContainText(/արժանք/);await expect.poll(async()=>(await calls(f.page,'list')).length).toBe(1);
  await expect(row(f.page,n).locator('[data-sent-practice]')).toHaveCount(1);
  await f.page.evaluate(student=>{window.__teacherFixture.studentDetailsById={[student.id]:{...student,student,unitCode:'SYN-1',skills:student.matrix,recentAttempts:[],sessions:[],modeSummary:{}}};},students[n-1]);
  await row(f.page,n).locator('.roster-name').click();await f.page.getByTestId('school-next-step').waitFor();return f;
 };
 for(const width of [1280,390]){
  const {page,errors}=await open({width,stands:[stand(1,'finished')]},1),next=page.getByTestId('school-next-step');
  await expect(next).toContainText('Նայել, թե որտեղ է սխալվել «Գծային հավասարման լուծում» վարժանքում');
  await expect(next).toContainText('Ուղարկված վարժանքն ավարտել է 28.12.2026, 5-ից 3-ը ճիշտ։ Հմտության արդյունքը (33%) դրանից չի փոխվում');
  await expect(next.getByRole('button',{name:send})).toHaveCount(0);
  const cards=page.getByTestId('school-skill-card');await expect(cards.filter({hasText:'Գծային'})).toContainText('Ուղարկված վարժանք՝ 5-ից 3-ը ճիշտ');await expect(cards.filter({hasText:'Հավասարում կազմելը'})).not.toContainText('Ուղարկված');
  await bothSizes(page,`sent-panel-${width}`);
  await next.getByRole('button',{name:seeAnswers}).click();await expect(page.locator('#studentDrawer')).toBeHidden();await expect(page.getByTestId('practice-results')).toBeVisible();
  assert.deepEqual((await calls(page,'results')).map(c=>c.payload),[{id:id(50)}]);assert.deepEqual(errors,[]);
 }
 const waiting=(await open({stands:[stand(2,'not_started')]},2)).page.getByTestId('school-next-step');
 await expect(waiting).toContainText('Սպասել, մինչև ավարտի «Գծային հավասարման լուծում» վարժանքը');await expect(waiting.getByRole('button')).toHaveCount(0);
 const right=(await open({stands:[stand(3,'finished',{correct:5})]},3)).page.getByTestId('school-next-step');
 await expect(right).toContainText('Բոլոր հարցերին ճիշտ է պատասխանել');await expect(right).not.toContainText('սխալվել');
 const late=(await open({stands:[stand(3,'started',{overdue:true})]},3)).page.getByTestId('school-next-step');
 await expect(late).toContainText('Աշխատել «Գծային հավասարման լուծում» հմտության վրա');await expect(late.getByRole('button',{name:send})).toBeVisible();
});

test('the seven-day filter counts sent practice as work',async t=>{
 const recent=new Date(Date.now()-864e5).toISOString();
 const {page}=await openSkills(t,{tab:'students',stands:[stand(1,'finished',{finishedAt:recent,workedAt:recent})]});
 const chip=page.locator('[data-class-roster-filter="inactive"]');
 await expect(chip).toHaveText('Վերջին 7 օրում չի աշխատել · 4');await chip.click();
 await expect(page.getByTestId('school-roster-row')).toHaveCount(4);await expect(row(page,1)).toHaveCount(0);
});

test('an archived class shows no send button',async t=>{
 const {page}=await openSkills(t,{active:false,sendable:[id(1)]});
 await expect(page.getByTestId('weak-skill')).toHaveCount(2);
 await expect(page.getByRole('button',{name:/Ուղարկել վարժանք/})).toHaveCount(0);
 await expect(page.getByTestId('weak-skill-no-questions')).toHaveCount(0);
});

const pupilRow=(state='not_started',more={})=>({id:id(60),title:'Գծային հավասարման լուծում',state,cancelled:false,questionCount:3,answeredCount:0,correct:state==='finished'?2:null,dueOn:'2027-01-15',sentAt:'2026-12-26T09:00:00Z',subjectName:'Հանրահաշիվ',className:'Ա Դասարան',schoolName:'Դպրոց',academicYearLabel:'2026–2027',unitTitle:'Գծային հավասարումներ',teacherName:'Ուսուցիչ',context:{enrollmentId:id(61),curriculumReleaseId:id(62),unitId:id(63)},...more});
const questions=[{id:id(70),prompt:'Լուծեք հավասարումը՝ 3x + 5 = 20',type:'choice',options:[{id:'B',text:'5'},{id:'A',text:'15'}]},{id:id(71),prompt:'Լուծեք հավասարումը՝ 5 − 2x = −7',type:'numeric',options:[]},{id:id(72),prompt:'Լուծեք հավասարումը՝ x/3 = 6',type:'choice',options:[{id:'A',text:'18'},{id:'B',text:'2'}]}];
async function pupil(t,{width=390,row=pupilRow(),mistakes=[{prompt:questions[1].prompt,given:'−6',right:'6'}]}={}){
 const context=await browser.newContext({viewport:{width,height:900}});t.after(()=>context.close());
 const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})({combinedWork:true,workEmpty:true});
  {const row=${JSON.stringify(row)},questions=${JSON.stringify(questions)},state=window.__practice={calls:[],row,answered:row.state==='finished'?3:0,next:[]},original=window.__client.functions.invoke;
  window.__client.functions.invoke=async(name,args)=>{const body=args?.body??{};
   if(name==='get-student-work'&&body.action==='inbox'){state.calls.push(body);const ok={status:'ok',complete:true};return{data:{version:'student-work-v1',state:body.payload.state,items:body.payload.state==='history'?[]:[{source:'practice',row:{...row,state:state.answered===3?'finished':state.answered?'started':'not_started',correct:state.answered===3?2:null}}],sources:{task:ok,writing:ok,material:ok,practice:ok}}};}
   if(name==='manage-teacher-task-student-work'&&body.action.startsWith('practice_')){state.calls.push(JSON.parse(JSON.stringify(body)));
    if(state.next.length){const code=state.next.shift();return{data:null,error:Object.assign(Error('failed'),{context:{status:code==='service_unavailable'?503:422,json:async()=>({error:code})}})};}
    if(body.action==='practice_answer')state.answered++;
    const done=state.answered===3;return{data:{version:'${version}',practice:{id:row.id,title:row.title,dueOn:row.dueOn,total:3,answered:state.answered,finishedAt:done?'2026-12-28T09:00:00Z':null,subjectName:row.subjectName,correct:done?2:null,question:done?null:questions[state.answered],mistakes:done?${JSON.stringify(mistakes)}:[]}}};}
   return original(name,args);};}`);
 await page.route('**/*',async route=>{const url=new URL(route.request().url());
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
  if(url.origin!=='https://student-home.test'||url.pathname.includes('..'))return route.abort();
  try{return route.fulfill({body:await readFile(new URL('../../web'+url.pathname,import.meta.url)),contentType:url.pathname.endsWith('.html')?'text/html':/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});}catch{return route.fulfill({status:404,body:''});}});
 await page.goto('https://student-home.test/index.html?view=work');if(row.state==='finished')await page.getByText('Ներկայացված · 1',{exact:true}).click();await page.locator('.student-work-item').first().waitFor();
 return {page,errors};
}
test('a pupil starts practice from My work, answers one question at a time and sees the mistake at the end',async t=>{
 for(const width of [390,1280]){
  const {page,errors}=await pupil(t,{width}),card=page.locator('.student-work-item').filter({has:page.locator('[data-practice-id]')});
  await expect(card).toContainText('Վարժանք ուսուցչից');await expect(card).toContainText('3 հարց · մինչև 15.01.2027');
  assert.deepEqual((await page.evaluate(()=>window.__practice.calls[0])).payload,{state:'current',practice:true});
  await bothSizes(page,`pupil-card-${width}`);
  await card.getByRole('button',{name:/Սկսել/}).click();
  await expect(page.getByText('Հարց 1՝ 3-ից')).toBeVisible();
  await bothSizes(page,`pupil-question-${width}`);
  await page.getByRole('radio',{name:'5',exact:true}).check();
  await page.evaluate(()=>window.__practice.next.push('service_unavailable'));
  await page.getByRole('button',{name:'Պատասխանել'}).click();
  await expect(page.getByRole('status').filter({hasText:'Պատասխան չստացվեց'})).toBeVisible();
  await expect(page.getByRole('radio').first()).toBeDisabled();
  await page.getByRole('button',{name:'Կրկին ուղարկել'}).click();
  await expect(page.getByText('Հարց 2՝ 3-ից')).toBeVisible();
  const sent=await page.evaluate(()=>window.__practice.calls.filter(c=>c.action==='practice_answer'));
  assert.deepEqual(sent[0],sent[1],'The same answer is sent again');assert.deepEqual(sent[0].payload,{id:id(60),itemId:id(70),value:'B'});
  await expect(page.getByText('Ճիշտ պատասխանը')).toHaveCount(0);
  await page.locator('#numericAnswer').fill('-6');await page.getByRole('button',{name:'Պատասխանել'}).click();
  await page.getByRole('radio',{name:'18'}).check();await page.getByRole('button',{name:'Պատասխանել'}).click();
  await expect(page.getByRole('heading',{name:'Վարժանքն ավարտված է'})).toBeFocused();
  await expect(page.getByTestId('sent-practice-finished')).toContainText('2/3 ճիշտ');
  await expect(page.getByText('Ձեր պատասխանը՝ −6',{exact:true})).toBeVisible();await expect(page.getByText('Ճիշտ պատասխանը՝ 6',{exact:true})).toBeVisible();
  await expect(page.getByTestId('sent-practice-help')).toHaveCount(0);
  await bothSizes(page,`pupil-done-${width}`);
  await page.getByTestId('sent-practice-exit').click();
  await expect(card).toContainText('Կատարված է');await expect(card).toContainText('2/3 ճիշտ');
  await card.getByRole('button',{name:/Տեսնել արդյունքը/}).click();
  await expect(page.getByTestId('sent-practice-finished')).toBeVisible();
  assert.deepEqual(errors,[]);
 }
});
test('a wrong number format keeps the answer editable, and practice that ended says so',async t=>{
 const {page}=await pupil(t);
 await page.locator('[data-practice-id]').click();
 await page.getByRole('radio',{name:'5',exact:true}).check();await page.getByRole('button',{name:'Պատասխանել'}).click();
 await page.locator('#numericAnswer').fill('վեց');
 await page.evaluate(()=>window.__practice.next.push('task_work_format','task_work_unavailable'));
 await page.getByRole('button',{name:'Պատասխանել'}).click();
 await expect(page.getByText('Գրեք թիվ, օրինակ՝ 2,5։')).toBeVisible();await expect(page.locator('#numericAnswer')).toBeEditable();
 await page.getByRole('button',{name:'Պատասխանել'}).click();
 await expect(page.getByText('Այս վարժանքն այլևս հասանելի չէ։')).toBeVisible();
});
test('each mistake shows its hint at once and its example on request, and a shared text is shown once',async t=>{
 const mistake=(n,more)=>({prompt:`Հարց ${n}`,given:'2',right:'3',...more});
 const finished=async(mistakes,width=390)=>{
  const opened=await pupil(t,{width,row:pupilRow('finished'),mistakes});
  await opened.page.locator('[data-practice-id]').click();
  await expect(opened.page.getByTestId('sent-practice-finished')).toBeVisible();
  return {...opened,rows:opened.page.locator('.sent-practice-mistakes>li'),help:opened.page.getByTestId('sent-practice-help')};
 };
 for(const width of [390,1280]){
  // Every mistake has its own texts; the third question has none.
  const {page,errors,rows,help}=await finished([mistake(1,{hint:'Առաջին հուշում <b>',example:'Առաջին օրինակ\nերկրորդ տող'}),mistake(2,{hint:'Երկրորդ հուշում',example:'Երկրորդ օրինակ'}),mistake(3)],width);
  await expect(help).toHaveCount(2);await expect(rows.nth(2).getByTestId('sent-practice-help')).toHaveCount(0);
  await expect(rows.first().getByText('Առաջին հուշում <b>')).toBeVisible();await expect(rows.nth(1).getByText('Երկրորդ հուշում')).toBeVisible();
  await expect(rows.first().getByText('Առաջին օրինակ')).toBeHidden();
  await rows.first().getByText('Նման օրինակ',{exact:true}).focus();await page.keyboard.press('Enter');
  await expect(rows.first().getByText('Առաջին օրինակ')).toBeVisible();await expect(rows.nth(1).getByText('Երկրորդ օրինակ')).toBeHidden();
  assert.ok((await rows.first().locator('summary').boundingBox()).height>=44);
  await bothSizes(page,`pupil-help-${width}`);assert.deepEqual(errors,[]);
 }
 // One example for the whole skill, two different hints: the example follows the list once.
 const example='x'.repeat(120)+' ընդհանուր օրինակ';
 const one=await finished([mistake(1,{hint:'Ա',example}),mistake(2,{hint:'Բ',example})]);
 await expect(one.help).toHaveCount(3);await expect(one.help.locator('details')).toHaveCount(1);await expect(one.rows.locator('details')).toHaveCount(0);
 await one.page.getByText('Նման օրինակ',{exact:true}).click();await expect(one.page.getByText('ընդհանուր օրինակ')).toBeVisible();await bothSizes(one.page,'pupil-help-shared-390');
 // The same hint and example everywhere: one block. A single mistake keeps its own; a partly shared text stays with its question.
 const both=await finished([mistake(1,{hint:'Ա',example}),mistake(2,{hint:'Ա',example})]);
 await expect(both.help).toHaveCount(1);await expect(both.rows.getByTestId('sent-practice-help')).toHaveCount(0);await expect(both.help).toContainText('Հուշում՝ Ա');await expect(both.help.getByText('Ա',{exact:false}).first()).toBeVisible();
 // Up to 200 characters the hint is visible; a longer one opens on request, like the example.
 const long=await finished([mistake(1,{hint:'ա'.repeat(200),example}),mistake(2,{hint:'բ'.repeat(201),example:'Այլ օրինակ'})]);
 await expect(long.rows.first().getByText('ա'.repeat(200))).toBeVisible();await expect(long.rows.nth(1).getByText('բ'.repeat(201))).toBeHidden();
 await bothSizes(long.page,'pupil-help-long-390');await long.rows.nth(1).getByText('Հուշում',{exact:true}).click();await expect(long.rows.nth(1).getByText('բ'.repeat(201))).toBeVisible();
 const single=await finished([mistake(1,{hint:'Ա',example})]);await expect(single.rows.getByTestId('sent-practice-help')).toHaveCount(1);
 const partly=await finished([mistake(1,{hint:'Ա',example}),mistake(2,{hint:'Ա',example}),mistake(3)]);await expect(partly.rows.getByTestId('sent-practice-help')).toHaveCount(2);await expect(partly.help).toHaveCount(2);
});
