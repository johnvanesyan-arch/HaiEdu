// The pupil pages of Physics 7 Unit 1 under the earlier and the decided pass rule. The rules come from the release
// package and the results from the shared scoring code; names, sign-in and every reply are invented.
// UNIT_1_RULE_SCREENS=<directory> also saves screenshots.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {installStudentHomeFixture} from '../fixtures/student-home-fixture.mjs';
import {registryDatabase,ruleRow,CODES,totals} from '../fixtures/legacy-mastery-rules-db.mjs';
import {evaluateMastery,isReadinessSkill,publicRule} from '../../supabase/functions/_shared/legacy-mastery-rules.mjs';
const origin='https://unit-one.test',id=n=>`76000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const TODAY='phy7-u01-v1',DECIDED='phy7-u01-i2-v1',PASS_15=[2,2,2,2,1,2,0,1,1,2],FAIL_14=[2,1,2,2,1,2,2,1,1,2];
const names=CODES.map((_,n)=>n===6?'Չափման միավորների պարզ փոխարկումներ':'Հմտություն '+(n+1));
const text='Ստուգումն անցնելու համար պետք է ճիշտ պատասխանել պարտադիր և օժանդակ հմտություններին վերաբերող 18 հարցից առնվազն 15-ին։';
const rules={};let browser;
before(async()=>{
  const db=await registryDatabase();for(const v of [TODAY,DECIDED])rules[v]=(await ruleRow(db,v));await db.close();
  browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});
});
after(async()=>{await browser?.close();});

function replies(version,{state='ready',marks=PASS_15,almost=false}={}) {
  const row=rules[version],c=row.criteria,skills=CODES.map((code,n)=>({id:id(100+n),code,nameHy:names[n],layer:'core',sequenceOrder:n+1,prerequisiteIds:[],
    diagnostic:{correct:1,total:2,percent:50,band:'developing'},mastery:{score:n===6?.4:.9,percent:n===6?40:90,evidenceCount:6,status:n===6?'needs_support':'secure'},
    complete:n!==6&&!(almost&&n===0),completionSource:n===6||almost&&n===0?null:'mastery',needsUnaidedAnswer:almost&&n===0,requiredForReadiness:isReadinessSkill(c,code)}));
  const required=skills.filter(s=>s.requiredForReadiness),missing=required.filter(s=>!s.complete),done=['passed','failed'].includes(state);
  const results=CODES.map((code,n)=>({skillId:id(100+n),code,nameHy:names[n],correct:marks[n],total:2})),overall=totals(results);
  const outcome=evaluateMastery(c,results,overall),latest=done?{id:id(500),result:state,percent:Math.round(100*overall.correct/20),correct:overall.correct,answered:20,planned:20,
    completedAt:'2026-12-29T10:00:00Z',attemptNumber:1,skillResults:results,scoringRuleVersion:version,assessmentResult:outcome.reporting}:null;
  const lifecycleState={passed:'mastery_passed',failed:'review_required_attempt_2',ready:'mastery_ready'}[state];
  const progress={completedSkills:9,totalSkills:10,percent:90,requiredCompleted:required.length-missing.length,requiredTotal:required.length};
  const status={unitCode:'PHY7-U01',passCriteria:{overallPercent:80,minCorrectPerSkill:1,questions:20,hints:false},rule:publicRule(c,row),unitComplete:state==='passed',
    eligible:!done&&!missing.length,retryBlocked:state==='failed',reviewRequired:state==='failed',reviewAvailable:done,finalFailure:false,activeSession:null,
    lifecycle:{state:lifecycleState,attemptsUsed:done?1:0,passedOnAttempt:state==='passed'?1:null},passedOnAttempt:state==='passed'?1:null,
    requiredSkills:missing.map(s=>({id:s.id,code:s.code,nameHy:s.nameHy,needsUnaidedAnswer:s.needsUnaidedAnswer})),latestCheck:latest,
    messageHy:missing.length?(c.textsHy?.locked??'Յուրացման ստուգումը կբացվի, երբ բոլոր հմտություններն ամրապնդվեն։'):(c.textsHy?.ready??'Պատրաստ է')};
  const minimum=Object.fromEntries(skills.filter(s=>c.scoredSkillCodes.includes(s.code)).map(s=>[s.id,1]));
  return {outcome,status,legacy:{latestDiagnostic:{correct:12,answered:20,percent:60,completedAt:'2026-12-01T00:00:00Z'},progress,skills,activeSession:null,
      recommendation:{action:'practice_skill',skill:skills[6]},masteryRule:publicRule(c,row)},
    course:{skills:skills.map(s=>({...s,ready:s.complete})),history:[],lifecycle:null,maximumAttempts:3,modes:{diagnostic:{status:'registered_legacy',questions:20,hintsAllowed:false},
      practice:{status:'registered_legacy',questions:8,hintsAllowed:true},chapter_review:{status:'registered_legacy',questions:12,hintsAllowed:true},
      mastery_check:{status:'registered_legacy',questions:20,hintsAllowed:false,minimumPercent:80,minimumCorrectBySkill:minimum,scoringRuleVersion:version,...(c.textsHy?{ruleTextHy:c.textsHy.rule}:{})}}}};
}
async function open(t,route,version,{width=1280,scale=100,...options}={}) {
  const data=replies(version,options),context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:process.env.UNIT_1_RULE_SCREENS?2:1});t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(`window.__client=(${installStudentHomeFixture.toString()})({active:false});
    {const data=${JSON.stringify({status:data.status,legacy:data.legacy,course:data.course})},original=window.__client.functions.invoke;
     window.__client.functions.invoke=async(name,args)=>{const body=args?.body??{};
      if(name==='get-mastery-check-status')return {data:data.status};if(name==='get-chapter-mastery-lifecycle')return {data:{}};
      if(name==='get-student-dashboard'&&!body.navigation){const reply=await original(name,args);return {data:body.unitId?{...reply.data,...data.course}:data.legacy};}
      return original(name,args);};}`);
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.pathname==='/supabase-browser.bundle.mjs')return r.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
    if(url.pathname==='/config.js')return r.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
    if(url.origin!==origin||url.pathname.includes('..'))return r.abort();
    try{const body=await readFile(new URL('../../web'+url.pathname,import.meta.url)),end=url.pathname.split('.').pop();
      return r.fulfill({body,contentType:{html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',woff2:'font/woff2',svg:'image/svg+xml'}[end]??'application/octet-stream'});
    }catch{return r.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(`${origin}/${route}?`+new URLSearchParams({enrollment:id(1),release:id(2),unit:id(3)}));
  if(scale!==100)await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});
  await page.evaluate(()=>document.fonts.ready);
  return {page,errors,data};
}
async function tidy(page,errors,name) {
  const wide=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  if(process.env.UNIT_1_RULE_SCREENS)await page.screenshot({path:`${process.env.UNIT_1_RULE_SCREENS}/${name}.png`,fullPage:true});
  assert.ok(wide<=1,`${name} is ${wide}px too wide`);assert.deepEqual(errors,[]);
}
const sizes=[[375,100],[1280,100],[375,200]];

for(const [width,scale] of sizes) {
  const at=`${width}px${scale===200?' with large text':''}`,size={width,scale},tag=`${width}-${scale}`;
  test(`final check before starting: the decided rule replaces the earlier one at ${at}`,async t=>{
    for(const version of [TODAY,DECIDED]) {
      const {page,errors}=await open(t,'mastery.html',version,size),rule=page.getByTestId('mastery-rule-text'),state=page.locator('#stateText');
      if(version===TODAY){await expect(state).toHaveText('Յուրացման ստուգումը կբացվի, երբ բոլոր հմտություններն ամրապնդվեն։');await expect(rule).toHaveText('≥80% ընդհանուր և առնվազն 1/2 յուրաքանչյուր հմտությունից');
        await expect(page.locator('#requiredSkills')).toContainText(names[6]);}
      else {await expect(rule).toContainText(text);await expect(state).toContainText('20 հարց');await expect(page.locator('#startBtn')).toBeVisible();await expect(page.locator('#requiredSkills')).toBeEmpty();
        assert.equal((await page.locator('#stateCard').innerText()).split(text).length-1,1,'the long rule is shown once');}
      await tidy(page,errors,`mastery-${version===TODAY?'today':'new'}-${tag}`);
    }
  });
  test(`final check result: 15 of 18 is shown as the result and S07 separately at ${at}`,async t=>{
    const {page,errors}=await open(t,'mastery.html',DECIDED,{...size,state:'passed'});
    await expect(page.locator('#resultScore')).toHaveText('15/18 · 83%');
    const groups=page.locator('#resultSkills .assessment-group');await expect(groups).toHaveCount(2);await expect(groups.nth(1)).toContainText('0/2');
    const seven=page.locator('#resultSkills .assessment-skill-result').filter({hasText:names[6]}).locator('.status-badge');await expect(seven).toHaveClass(/neutral/);
    await tidy(page,errors,'mastery-passed-'+tag);
  });
  test(`the other Unit 1 pages use the decided rule at ${at}`,async t=>{
    const check=await open(t,'assessment.html',DECIDED,size);await expect(check.page.locator('#masteryRuleItem')).toContainText(text);await tidy(check.page,check.errors,'assessment-new-'+tag);
    const failed=await open(t,'assessment.html',DECIDED,{...size,state:'failed',marks:FAIL_14});await expect(failed.page.locator('#latestMasteryScore')).toHaveText('14/18 · 78%');await tidy(failed.page,failed.errors,'assessment-failed-'+tag);
    const unit=await open(t,'physics-7.html',DECIDED,size);await expect(unit.page.locator('#subjectContent')).toContainText('9 / 9');
    await expect(unit.page.getByText('Չի սահմանափակում ստուգարքի հասանելիությունը')).toHaveCount(1);await tidy(unit.page,unit.errors,'physics-7-new-'+tag);
    const mine=await open(t,'progress.html',DECIDED,{...size,state:'passed'});await expect(mine.page.locator('#progressContent')).toContainText('15/18');
    const row=mine.page.locator('.progress-skill-row');await expect(row.filter({hasText:'Հաստատված'})).toHaveCount(9);await expect(row.filter({hasText:names[6]})).not.toContainText('Հաստատված');
    await tidy(mine.page,mine.errors,'progress-passed-'+tag);
  });
  test(`the course page shows the decided rule once and keeps the earlier page unchanged at ${at}`,async t=>{
    const now=await open(t,'course.html',DECIDED,size);const rule=now.page.getByTestId('check-rule-text');await expect(rule).toHaveCount(1);await expect(rule).toContainText(text);
    await tidy(now.page,now.errors,'course-new-'+tag);
    const before=await open(t,'course.html',TODAY,size);await expect(before.page.locator('#courseContent .assessment-skill-rules')).toHaveCount(1);await expect(before.page.getByTestId('check-rule-text')).toHaveCount(0);
    await tidy(before.page,before.errors,'course-today-'+tag);
  });
  test(`a skill that only lacks an answer without help says so once on every page at ${at}`,async t=>{
    for(const route of ['course.html','physics-7.html','progress.html','mastery.html']) {
      const {page,errors}=await open(t,route,DECIDED,{...size,almost:true}),note=page.getByTestId('needs-unaided-answer');
      await expect(note).toHaveCount(1);await expect(note).toBeVisible();await expect(note).toHaveText('Ճիշտ պատասխանեք գոնե մեկ հարցի առանց օգնության։');
      const row=page.locator('tr,article,.assessment-skill-result').filter({has:note}).last();await expect(row).toContainText(names[0]);
      if(route==='course.html')await expect(row.locator('.student-evidence-badge')).toHaveText('Գրեթե պատրաստ է');
      if(route==='mastery.html')await expect(page.locator('#startBtn')).toBeHidden();
      await tidy(page,errors,`almost-${route.split('.')[0]}-${tag}`);
      const without=await open(t,route,DECIDED,size);await expect(without.page.getByTestId('needs-unaided-answer')).toHaveCount(0);
    }
  });
}
