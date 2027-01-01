import {installArrangement,configureArrangement} from '../fixtures/arrangement-db.mjs';
import {installV2,chapterShape,makeReady,launch,finish} from '../fixtures/assessment-v2-db.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {courseAssessmentWork} from '../../scripts/course-assessment-work.mjs';
import {verifyChapterIIPracticeGate,verifyChapterIIVisibleState} from '../../scripts/chapter-ii-pilot-read-acceptance.mjs';
import {acceptanceFixture,answerBody,finishThroughAPI,href,id,selection} from '../fixtures/learning-acceptance.mjs';
import {installTyped,configureTyped} from '../fixtures/typed-fields-db.mjs';
import {installExactNumber,configureExactNumber} from '../fixtures/exact-number-db.mjs';
import {installAnswerRecovery} from '../fixtures/answer-recovery-db.mjs';

let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();});

async function fixture(t,{studentSurface=false}={}) {
 const f=await acceptanceFixture();t.after(()=>f.close());
 // Keep the real production styles; the full-shell suite separately covers
 // cross-document navigation. Include the stylesheet normally inserted by the
 // omitted student shell. Application errors remain asserted in both.
 let html=(await readFile('web/course.html','utf8')).replace(/<script\b[\s\S]*?<\/script>/g,'').replace('</head>','<link rel="stylesheet" href="./responsive-qa.css"></head>').replace('</body>','<script type="module" src="./course-page.js"></script></body>');
 // The signed-in shell supplies these presentation hooks in production.
 if(studentSurface)html=html.replace('<body ','<body class="amp-student-shell-active" data-haiedu-student ').replace('<html ','<html data-haiedu-student-root ');
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://isolated.invalid');
   if(url.pathname.startsWith('/functions/v1/')){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const response=await f.request(url.pathname.split('/').at(-1),JSON.parse(Buffer.concat(chunks).toString()||'{}'),req.headers.authorization?.replace(/^Bearer /,''));
    res.writeHead(response.status,{'Content-Type':'application/json'});res.end(await response.text());return;
   }
   if(url.pathname==='/course.html'){res.writeHead(200,{'Content-Type':'text/html'});res.end(html);return;}
   if(!/^\/[a-zA-Z0-9_./-]+\.(?:js|mjs|css|svg|png|ico)$/.test(url.pathname)||url.pathname.includes('..')){res.writeHead(404);res.end();return;}
   const data=await readFile('web'+url.pathname);res.writeHead(200,{'Content-Type':/\.(?:mjs|js)$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':'image/svg+xml'});res.end(data);
  }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:String(error.message)}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const origin='http://127.0.0.1:'+server.address().port;
 const context=await browser.newContext();t.after(()=>context.close());const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(({token,student})=>{
  window.__listeners=[];window.__client={auth:{getSession:async()=>({data:{session:{user:{id:student}}}}),onAuthStateChange:fn=>window.__listeners.push(fn)},functions:{invoke:async(name,{body})=>{
   const response=await fetch('/functions/v1/'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
   const data=await response.json();return {data:response.ok?data:null,error:response.ok?null:{...data,status:response.status}};
  }}};
 },{token:f.defaultToken,student:id(10)});
 await context.route('**/supabase-browser.bundle.mjs',route=>route.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'}));
 await context.route('**/config.js',route=>route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="http://isolated.invalid";export const SUPABASE_PUBLISHABLE_KEY="fixture";'}));
 return {f,page,errors,origin,context};
}

test('native course, actual Edge handlers and real SQL complete independent baselines in four contexts',async t=>{
 const {f,page,origin,errors}=await fixture(t);
 for(let idx=0;idx<4;idx++){
  await page.goto(origin+href(idx)+'&tab=assessment');await page.waitForSelector('#courseContent [data-testid=unit-step-diagnostic]');
  const query = new URL(page.url()).searchParams;
  const context = { enrollmentId: query.get('enrollment'), curriculumReleaseId: query.get('release'), unitId: query.get('unit') };
  assert.match(await page.locator('.topbar').innerText(),idx<2?/Առարկա Ա/:/Առարկա Բ/); // course name in the subtitle since D1
  const cards=courseAssessmentWork(page);assert.match(await cards.nth(0).innerText(),new RegExp(`${idx===3?5:3} հարց`));
  await verifyChapterIIPracticeGate({page,expect,cards,context,practiceUnlocked:false});
  await cards.nth(0).locator('a').click();
  for(let n=0;n<(idx===3?5:3);n++){
   await page.waitForFunction(position=>document.querySelector('#learningPlayer h2')?.textContent.startsWith('Հարց '+position+'/'),n+1);
   await page.locator('#learningPlayer input[name=answer]').first().check();
   await page.locator('#learningPlayer button[type=submit]').click();
   await page.locator('#learningPlayer button').filter({hasText:'Հաջորդը'}).click();
  }
  await page.getByTestId('session-finish').click();
  await page.waitForSelector('#courseContent [data-testid=unit-step-diagnostic]');
  assert.equal(new URL(page.url()).searchParams.has('action'),false);
  await verifyChapterIIPracticeGate({page,expect,cards,context,practiceUnlocked:true});
 }
 const sessions=(await f.db.query("select * from learning_sessions where mode='diagnostic'")).rows;
 assert.equal(sessions.length,4);assert.ok(sessions.every(s=>s.status==='completed'));assert.equal(new Set(sessions.map(s=>s.governed_unit_id)).size,4);
 assert.equal(f.calls.filter(c=>c.name==='start-learning-session').length,4);assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);
});

test('native switching and revoked SQL authorization cannot expose another chapter or create practice evidence',async t=>{
 const {f,page,origin,errors}=await fixture(t);
 for(const idx of [0,1,2,3]){
  await page.goto(origin+href(idx)+'&tab=assessment');await page.waitForSelector('#courseContent [data-testid=unit-step-diagnostic]');
  assert.match(await page.locator('#courseTitle').innerText(),idx%2?/Գլուխ Բ/:/Գլուխ Ա/);
  assert.match(await page.getByTestId('unit-step-practice').innerText(),/Ախտորոշիչից հետո/);
 }
 await f.db.query("update institutional_class_enrollments set status='ended' where id=$1",[id(373)]);
 await page.goto(origin+href(3,'practice'));
 await page.waitForFunction(()=>document.getElementById('courseContent').textContent.includes('Ընտրված դասընթացն այս պահին հասանելի չէ'));
 assert.equal((await f.db.query('select count(*) n from learning_sessions')).rows[0].n,0);
 assert.doesNotMatch(await page.locator('#courseContent').innerText(),/5 հարց/);
 await page.evaluate(()=>window.__listeners.forEach(fn=>fn('SIGNED_OUT',null)));
 assert.equal(await page.locator('#courseContent').innerText(),'');assert.deepEqual(errors,[]);
});

test('course and progress skill tables disclose learner-wide release scope without creating learning evidence',async t=>{
 const {f,page,origin,errors}=await fixture(t);
 for(const tab of ['course','progress']){
  await page.goto(origin+href(0)+'&tab='+tab);
  // The scope notes are in a labelled fold-out beside the skills.
  await expect(page.locator('[data-learner-evidence-scope]')).toBeHidden();await page.locator('.student-evidence-notes summary').click();
  await expect(page.locator('[data-learner-evidence-scope]')).toBeVisible();
  await expect(page.locator('[data-learner-evidence-scope]')).toContainText('այս թողարկման ձեր ուսումնական պատմությանը');
  await expect(page.locator('[data-learner-evidence-scope]')).toContainText('Դասարանի առանձին աշխատանքների արդյունքները կարող են տարբերվել');
 }
 assert.equal((await f.db.query('select count(*)::int n from learning_sessions')).rows[0].n,0);
 assert.deepEqual(errors,[]);
});


test('v2 native player and history show the 10/2/4 scales and preserve mandatory-only readiness',async t=>{
 const {f,page,origin,errors}=await fixture(t);
 await installV2(f.db);const {skills,policy}=await chapterShape(f.db);
 const baseline=await launch(f.db);
 await page.goto(origin+href(0));await page.waitForSelector('.course-active-session');
 const query=new URL(page.url()).searchParams;
 const selected={enrollmentId:query.get('enrollment'),curriculumReleaseId:query.get('release'),unitId:query.get('unit')};
 const saved=(await f.db.query('select answered_count,planned_item_count from learning_sessions where id=$1',[baseline.session.id])).rows[0];
 const active={mode:'diagnostic',answered:saved.answered_count,planned:saved.planned_item_count};
 await verifyChapterIIVisibleState({page,expect,activeSession:active,context:selected});
 // Wrong counts or routing must fail the same browser assertion used in production.
 await assert.rejects(verifyChapterIIVisibleState({page,expect:expect.configure({timeout:100}),activeSession:{...active,planned:8},context:selected}));
 await assert.rejects(verifyChapterIIVisibleState({page,expect,activeSession:active,context:{...selected,unitId:id(9999)}}));
 assert.equal(f.calls.filter(c=>c.name==='get-session-item'||c.name==='start-learning-session').length,0);
 await finish(f.db,baseline.session.id);await makeReady(f.db,policy.readinessSkillIds);
 await page.goto(origin+href(0)+'&tab=assessment');await page.waitForSelector('#courseContent [data-testid=unit-step-diagnostic]');
 const mastery=page.getByTestId('unit-step-mastery_check');
 await expect(page.getByTestId('check-rules')).toContainText('գնահատվող 10 հարցից առնվազն 8');
 await mastery.locator('a').click();
 const remaining=Object.fromEntries(skills.map((s,n)=>[s,[2,0,2,2,0,2,0,0][n]]));
 for(let n=0;n<16;n++){
  await page.waitForFunction(position=>document.querySelector('#learningPlayer h2')?.textContent.startsWith('Հարց '+position+'/'),n+1);
  const li=(await f.db.query("select li.id,li.skill_id,o.canonical_option_order from learning_session_items li join learning_sessions s on s.id=li.session_id join private.learning_session_item_option_orders o on o.session_item_id=li.id where s.mode='mastery_check' and s.status='active' and li.answered_at is null order by li.ordinal limit 1")).rows[0];
  const correct=remaining[li.skill_id]>0;if(correct)remaining[li.skill_id]--;
  const value=String.fromCharCode(65+li.canonical_option_order.indexOf(correct?'A':'B'));
  await page.locator(`#learningPlayer input[value="${value}"]`).check();await page.locator('#learningPlayer button[type=submit]').click();
  assert.doesNotMatch(await page.locator('#learningPlayer').innerText(),/8\/10|0\/2|0\/4/);
  await page.locator('#learningPlayer button').filter({hasText:'Հաջորդը'}).click();
 }
 await page.waitForSelector('#learningPlayer button');
 await page.waitForFunction(()=>document.querySelector('#learningPlayer').textContent.includes('Ստուգումը հանձնված է'));
 const result=await page.locator('#learningPlayer').innerText();assert.match(result,/8\/10/);assert.match(result,/Օժանդակ հմտություններ՝ 0\/2/);assert.match(result,/Լրացուցիչ վերջնարդյունքներ՝ 0\/4/);
 assert.match(await page.locator('#learningPlayer [data-assessment-scope]').innerText(),/միայն այս ստուգմամբ գնահատված հմտություններին/);
 await page.getByTestId('session-finish').click();await page.locator('#courseHistoryTitle').click();
 const past=page.getByTestId('past-work-row').first();await expect(past.getByText('Պարտադիր վերջնարդյունքներ՝ 8/10')).toBeHidden();
 await past.locator('summary').click();await expect(past.getByText('Պարտադիր վերջնարդյունքներ՝ 8/10')).toBeVisible();
 const historyScope=page.locator('.course-history-fold [data-past-panel=finished] > .assessment-scope');await historyScope.locator('summary').click();
 await expect(historyScope.locator('[data-assessment-scope]')).toBeVisible();assert.match(await historyScope.innerText(),/ամբողջ դասընթացի ընդհանուր գնահատականը չէ/);
 await page.setViewportSize({width:375,height:812});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);
});

test('exact numeric input keeps incomplete drafts and rejects invalid answers before an attempt through real Edge/SQL',async t=>{
 const {f,page,origin,errors}=await fixture(t,{studentSurface:true});
 await installV2(f.db);await installTyped(f.db);await installArrangement(f.db);await installExactNumber(f.db);await configureExactNumber(f.db);
 await page.setViewportSize({width:390,height:844});await page.goto(origin+href(0,'diagnostic'));
 const input=page.locator('[data-exact-number]'),submit=page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true});
 await expect(input).toHaveAttribute('type','text');await expect(input).toHaveAttribute('inputmode','text');await expect(input).toHaveAccessibleName(/Պատասխան/);
 for(const width of [390,768,1280])for(const size of [100,200]){
  await page.setViewportSize({width,height:1000});
  await page.evaluate(size=>document.documentElement.style.setProperty('font-size',`${size}%`,'important'),size);
  const overflow=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(element=>{const box=element.getBoundingClientRect();return box.width&&box.right>innerWidth+1;}).map(element=>({tag:element.tagName,id:element.id,className:element.className,right:Math.round(element.getBoundingClientRect().right)})).slice(0,12));
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.locator('#learningPlayer').screenshot({path:`${process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR}/exact-number-${width}-${size}.png`});}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${width}px at ${size}% text: ${JSON.stringify(overflow)}`);
  const box=await input.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);
 }
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.style.setProperty('font-size','100%','important'));
 await input.focus();await page.keyboard.type('-');
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent==='Սևագիրը պահպանված է։');
 await page.reload();await expect(input).toHaveValue('-');
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,0);
 await input.fill('9'.repeat(161));
 await expect(page.locator('#exactNumberError')).toContainText('չափազանց երկար');
 await expect(input).toHaveValue('9'.repeat(161));assert.deepEqual(errors,[]);
 for(const value of ['', '1/0','2^3','1 2','9'.repeat(129),'9'.repeat(161)]){
  await input.fill(value);await submit.click();
  await expect(input).toHaveValue(value);await expect(input).toHaveAttribute('aria-invalid','true');await expect(input).toBeFocused();
  await expect(page.locator('#exactNumberError')).toContainText('փորձ չի օգտագործվել');
  assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,0);
 }
 assert.equal(f.calls.filter(x=>x.name==='submit-answer'&&!x.body.saveDraft).length,0);
 // The plain keyboard admits minus and slash without a numeric coercion or truncation.
 await input.fill('');await page.keyboard.type('-2/-4');await expect(input).not.toHaveAttribute('aria-invalid');
 await page.evaluate(()=>{const form=document.querySelector('#learningPlayer form');form.requestSubmit();form.requestSubmit();});
 await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();
 const attempts=(await f.db.query('select response,score from attempts')).rows;assert.equal(attempts.length,1);assert.equal(attempts[0].response.value,'-2/-4');assert.equal(Number(attempts[0].score),1);
 assert.doesNotMatch(await page.locator('[data-feedback]').innerText(),/1\/2|-2\/-4|ճիշտ պատասխանն է|Միավոր/);
 await expect(page.locator('[data-feedback]')).toContainText('Պատասխանն ընդունված է');
 assert.equal((await f.db.query('select count(*)::int n from learning_response_drafts')).rows[0].n,0);
 assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);
});

test('exact numeric server format rejection keeps text and allows a corrected answer once',async t=>{
 const {f,page,origin,errors}=await fixture(t,{studentSurface:true});
 await installV2(f.db);await installTyped(f.db);await installArrangement(f.db);await installExactNumber(f.db);await configureExactNumber(f.db);
 let rejected=false;
 await page.route('**/functions/v1/submit-answer',async route=>{
  if(!rejected&&!route.request().postDataJSON().saveDraft){rejected=true;await route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'exact_number_response_malformed'})});}else await route.continue();
 });
 await page.goto(origin+href(0,'diagnostic'));const input=page.locator('[data-exact-number]');await input.fill('1/2');
 await page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();await expect(page.locator('#exactNumberError')).toContainText('Ստուգեք թվի գրությունը');
 await expect(input).toHaveValue('1/2');await expect(input).toBeEnabled();await expect(input).toBeFocused();
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,0);
 await input.fill('2/4');await page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,1);assert.deepEqual(errors,[]);
});

test('exact numeric uncertain retry preserves the immutable answer and creates one attempt',async t=>{
 const {f,page,origin,errors}=await fixture(t,{studentSurface:true});
 await installV2(f.db);await installTyped(f.db);await installArrangement(f.db);await installExactNumber(f.db);await configureExactNumber(f.db);
 let dropped=false;
 await page.route('**/functions/v1/submit-answer',async route=>{
  const response=await route.fetch();
  if(!dropped&&!route.request().postDataJSON().saveDraft&&response.ok()){dropped=true;await route.abort('failed');}else await route.fulfill({response});
 });
 await page.goto(origin+href(0,'diagnostic'));const input=page.locator('[data-exact-number]');await input.fill('-2/-4');
 await page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();
 await expect(page.locator('[data-feedback]')).toContainText('գրանցումը դեռ հաստատված չէ');await expect(input).toBeDisabled();await expect(input).toHaveValue('-2/-4');
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,1);
 await page.getByRole('button',{name:'Կրկին փորձել',exact:true}).click();await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();
 const writes=f.calls.filter(call=>call.name==='submit-answer'&&!call.body.saveDraft);assert.equal(writes.length,2);assert.deepEqual(writes[0].body,writes[1].body);
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,1);assert.deepEqual(errors,[]);
});

test('typed fields save and resume through real Edge/SQL, submit once, and report partial points on mobile',async t=>{
 const {f,page,origin,errors}=await fixture(t);
 await installV2(f.db);await installTyped(f.db);await configureTyped(f.db);
 await page.setViewportSize({width:390,height:844});await page.goto(origin+href(0,'diagnostic'));
 const colour=page.locator('[data-typed-field="colour"]'),manner=page.locator('[data-typed-field="manner"]');
 await colour.fill(' BLUE ');await manner.fill('most slowly');
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent==='Սևագիրը պահպանված է։');
 assert.equal((await f.db.query('select count(*) n from attempts')).rows[0].n,0);
 await page.reload();await colour.waitFor();assert.equal(await colour.inputValue(),' BLUE ');assert.equal(await manner.inputValue(),'most slowly');
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.locator('#learningPlayer').screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/typed-fields-resumed-mobile.png'});}
 // Enter twice during the pending request cannot create two attempts.
 await page.evaluate(()=>{const form=document.querySelector('#learningPlayer form');form.requestSubmit();form.requestSubmit();});
 await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();
 assert.equal((await f.db.query('select count(*) n from attempts')).rows[0].n,1);
 assert.doesNotMatch(await page.locator('[data-feedback]').innerText(),/միավոր|1\/2/);
 await page.getByRole('button',{name:'Հաջորդը',exact:true}).click();
 for(let n=1;n<3;n++){
  await colour.fill('blue');await manner.fill('');
  await page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();
  await page.getByRole('button',{name:'Հաջորդը',exact:true}).click();
 }
 await page.getByTestId('session-finish').waitFor();
 assert.match(await page.locator('#learningPlayer').innerText(),/միավոր.*50%/);
 assert.match(await page.locator('#learningPlayer [data-assessment-scope]').innerText(),/առանձին գնահատվող աշխատանքները/);
  if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)await page.locator('#learningPlayer').screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/typed-fields-points-mobile.png'});
 await page.getByTestId('session-finish').click();
 await page.locator('#courseHistoryTitle').click();assert.match(await page.locator('#courseContent').innerText(),/միավոր.*50%/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 assert.equal((await f.db.query('select count(*) n from learning_response_drafts')).rows[0].n,0);
 assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);
});

test('failed typed draft save keeps text and a retry submits the same text once',async t=>{
 const {f,page,origin,errors}=await fixture(t);await installV2(f.db);await installTyped(f.db);await configureTyped(f.db);
 let failNext=true;await page.route('**/functions/v1/submit-answer',async route=>{
  if(failNext&&route.request().postDataJSON().saveDraft){failNext=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'temporary_failure'})});}else await route.continue();
 });
 await page.goto(origin+href(0,'diagnostic'));await page.locator('[data-typed-field="colour"]').fill('blue');await page.locator('[data-typed-field="manner"]').fill('more slowly');
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent.startsWith('Սևագիրը չի պահպանվել'));
 assert.equal(await page.locator('[data-typed-field="manner"]').inputValue(),'more slowly');assert.equal((await f.db.query('select count(*) n from attempts')).rows[0].n,0);
 await page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();
 const rows=(await f.db.query('select response,score from attempts')).rows;assert.equal(rows.length,1);assert.equal(rows[0].response.fields.manner,'more slowly');assert.equal(Number(rows[0].score),1);assert.deepEqual(errors,[]);
});

test('typed content controls preserve explicit alternatives and render escaped learner labels',async t=>{
 const {page,origin,errors}=await fixture(t);
 await page.goto(origin+'/course.html');
 const value=await page.evaluate(async()=>{
  const {typedEditorMarkup,bindTypedEditor,collectTypedEditor}=await import('./typed-fields-editor.mjs');
  const {typedFieldsMarkup}=await import('./typed-fields-ui.mjs');
  const detail={item:{config:{responseDefinition:{schemaVersion:'haiedu-typed-fields-v1',layout:'short_answer',locale:'en',fields:[{id:'word',label:'<img src=x onerror=alert(1)>',maxLength:50}]}}},answerKey:{answer:{schemaVersion:'haiedu-typed-fields-v1',fields:{word:{accepted:['do not',"don't"],normalization:{trim:true,collapseWhitespace:false,apostrophes:true,caseMode:'sensitive'}}}}}};
  const root=document.createElement('section');document.body.appendChild(root);root.innerHTML=typedEditorMarkup(detail);bindTypedEditor(root);
  const saved=collectTypedEditor(root),preview=document.createElement('section');preview.innerHTML=typedFieldsMarkup(saved.definition,null,true);root.appendChild(preview);
  const escaped=preview.querySelector('img')===null&&preview.textContent.includes('<img');
  root.querySelector('[data-add-typed]').click();const added=root.querySelectorAll('[data-typed-editor-row]').length;
  root.querySelectorAll('[data-remove-typed]')[1].click();
  return {saved,escaped,added,rows:root.querySelectorAll('[data-typed-editor-row]').length};
 });
 assert.deepEqual(value.saved.key.fields.word.accepted,['do not',"don't"]);assert.equal(value.escaped,true);assert.equal(value.added,2);assert.equal(value.rows,1);assert.deepEqual(errors,[]);
});

test('matching mobile drafts survive reload, prevent duplicate targets, and report normalized points',async t=>{
 const {f,page,origin,errors}=await fixture(t);await installV2(f.db);await installTyped(f.db);await installArrangement(f.db);await configureArrangement(f.db);
 await page.setViewportSize({width:375,height:812});await page.goto(origin+href(0,'diagnostic'));
 const red=page.locator('[data-arrangement-field="red"]'),blue=page.locator('[data-arrangement-field="blue"]');
 await red.selectOption('warm');assert.equal(await blue.locator('option[value="warm"]').evaluate(option=>option.disabled),true,await blue.evaluate(el=>el.outerHTML));
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent==='Սևագիրը պահպանված է։');
 const order=await red.locator('option').evaluateAll(xs=>xs.map(x=>x.value));await page.reload();await red.waitFor();assert.equal(await red.inputValue(),'warm');assert.equal(await blue.inputValue(),'');assert.deepEqual(await red.locator('option').evaluateAll(xs=>xs.map(x=>x.value)),order);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR){await mkdir(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR,{recursive:true});await page.locator('#learningPlayer').screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/matching-mobile.png'});}
 for(let n=0;n<3;n++){
  await red.selectOption('warm');await page.evaluate(()=>{const form=document.querySelector('#learningPlayer form');form.requestSubmit();form.requestSubmit();});
  await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();assert.doesNotMatch(await page.locator('[data-feedback]').innerText(),/միավոր|1\/2/);await page.getByRole('button',{name:'Հաջորդը',exact:true}).click();
 }
 await page.getByTestId('session-finish').waitFor();assert.match(await page.locator('#learningPlayer').innerText(),/միավոր.*50%/);
 assert.equal((await f.db.query('select count(*) n from attempts')).rows[0].n,3);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);
});

test('ordering starts blank; keyboard moves, failed saves, resume and exact-sequence grading use real Edge and SQL',async t=>{
 const {f,page,origin,errors}=await fixture(t);await installV2(f.db);await installTyped(f.db);await installArrangement(f.db);await configureArrangement(f.db,0,'diagnostic','ordering');
 let failNext=true;await page.route('**/functions/v1/submit-answer',async route=>{if(failNext&&route.request().postDataJSON().saveDraft){failNext=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'temporary_failure'})});}else await route.continue();});
 await page.setViewportSize({width:375,height:812});await page.goto(origin+href(0,'diagnostic'));
 const fields=page.locator('[data-arrangement-field]');await fields.first().waitFor();assert.deepEqual(await fields.evaluateAll(xs=>xs.map(x=>x.value)),['','','']);
 await fields.nth(0).selectOption('b');await fields.nth(1).selectOption('a');await fields.nth(2).selectOption('c');
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent.startsWith('Սևագիրը չի պահպանվել'));
 await page.getByRole('button',{name:'Դիրք 2․ տեղափոխել վերև',exact:true}).focus();await page.keyboard.press('Enter');assert.deepEqual(await fields.evaluateAll(xs=>xs.map(x=>x.value)),['a','b','c']);
 await page.waitForFunction(()=>document.querySelector('[data-draft-status]')?.textContent==='Սևագիրը պահպանված է։');await page.reload();await fields.first().waitFor();assert.deepEqual(await fields.evaluateAll(xs=>xs.map(x=>x.value)),['a','b','c']);
 if(process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR)await page.locator('#learningPlayer').screenshot({path:process.env.STUDENT_LAYOUT_SCREENSHOTS_DIR+'/ordering-mobile.png'});
 await page.getByRole('button',{name:'Ուղարկել պատասխանը',exact:true}).click();await page.getByRole('button',{name:'Հաջորդը',exact:true}).waitFor();
 const attempts=(await f.db.query('select response,score from attempts')).rows;assert.equal(attempts.length,1);assert.deepEqual(attempts[0].response.sequence,['a','b','c']);assert.equal(Number(attempts[0].score),1);assert.equal((await f.db.query('select count(*) n from learning_response_drafts')).rows[0].n,0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);assert.deepEqual(f.logs,[]);
});

test('native governed form recovers a committed answer after its response is dropped',async t=>{
 const {f,page,origin,errors}=await fixture(t);await installAnswerRecovery(f.db);
 await page.setViewportSize({width:390,height:844});
 let dropped=false;
 await page.route('**/functions/v1/submit-answer',async route=>{
  const response=await route.fetch();
  if(!dropped&&response.status()===200){dropped=true;await route.abort('failed');}
  else await route.fulfill({response});
 });
 await page.goto(origin+href(0,'diagnostic'));
 await page.locator('#learningPlayer input[name=answer]').first().check();
 await page.locator('#learningPlayer button[type=submit]').click();
 await expect(page.locator('#learningPlayer [data-feedback]')).toContainText('գրանցումը դեռ հաստատված չէ');
 assert.equal(await page.locator('#learningPlayer fieldset').evaluate(el=>el.disabled),true);
 assert.equal(await page.locator('#learningPlayer input[name=answer]').first().isDisabled(),true);
 await page.locator('#learningPlayer button[type=submit]').click();
 await expect(page.locator('#learningPlayer [data-feedback]')).toContainText('Պատասխանն ընդունված է');
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,1);
 const writes=f.calls.filter(c=>c.name==='submit-answer');assert.equal(writes.length,2);assert.deepEqual(writes[0].body,writes[1].body);
 await page.locator('#learningPlayer').getByRole('button',{name:'Հաջորդը',exact:true}).click();
 await expect(page.locator('#learningPlayer h2')).toContainText('Հարց 2/');
 assert.deepEqual(errors,[]);
});

test('native governed deadline recovery ignores the late original reply and preserves one answer',async t=>{
 const {f,page,origin,errors}=await fixture(t);await installAnswerRecovery(f.db);await page.clock.install();
 let release;const held=new Promise(resolve=>{release=resolve;});let first=true;
 await page.route('**/functions/v1/submit-answer',async route=>{
  const response=await route.fetch();
  if(first){first=false;await held;await route.fulfill({response}).catch(()=>{});}
  else await route.fulfill({response});
 });
 await page.goto(origin+href(0,'diagnostic'));
 await page.locator('#learningPlayer input[name=answer]').first().check();
 await page.locator('#learningPlayer button[type=submit]').click();
 await expect.poll(async()=>(await f.db.query('select count(*)::int n from attempts')).rows[0].n).toBe(1);
 await page.clock.fastForward(15001);
 await expect(page.locator('#learningPlayer [data-feedback]')).toContainText('գրանցումը դեռ հաստատված չէ');
 await page.locator('#learningPlayer button[type=submit]').click();
 await expect(page.locator('#learningPlayer [data-feedback]')).toContainText('Պատասխանն ընդունված է');
 release();
 await expect(page.locator('#learningPlayer').getByRole('button',{name:'Հաջորդը',exact:true})).toHaveCount(1);
 assert.equal((await f.db.query('select count(*)::int n from attempts')).rows[0].n,1);
 const writes=f.calls.filter(c=>c.name==='submit-answer');assert.equal(writes.length,2);assert.deepEqual(writes[0].body,writes[1].body);
 assert.deepEqual(errors,[]);
});


test('BF-08 narrow practice reloads a stale hint, keeps a draft, and puts feedback and Next in focus order',async t=>{
 const {f,page,errors,origin,context}=await fixture(t);
 await installAnswerRecovery(f.db);
 await f.db.exec(await readFile('supabase/migrations/20261106175539_hint_state_recovery.sql','utf8'));
 const diagnostic=await f.call('start-learning-session',{...selection(0),mode:'diagnostic'});
 await finishThroughAPI(f,diagnostic.body.session,false);
 await f.db.query("insert into item_template_remediation_guides values($1,$2,'published',null,1,'Hint title','Try the strategy','First hint','Second hint','Example','[]')",[id(951),id(902)]);
 const second=await context.newPage();second.on('pageerror',e=>errors.push(e.message));
 const viewport={width:390,height:844};
 for(const tab of [page,second]){
  await tab.setViewportSize(viewport);
  await tab.goto(origin+href(0,'practice'));
  await tab.locator('[data-help]').waitFor();
  await tab.addStyleTag({content:'html { font-size: 200% !important; }'});
 }
 const sessionId=f.calls.findLast(x=>x.name==='get-session-item').body.sessionId;
 const {body:item}=await f.call('get-session-item',{sessionId});
 const {response:{value}}=await answerBody(f.db,item,false);
 const draft=second.locator(`#learningPlayer input[value="${value}"]`);
 await draft.check();
 await page.locator('[data-help]').click();
 const firstHint=page.locator('[data-help-content]');
 await expect(firstHint).toContainText('First hint');
 await expect(firstHint).toBeFocused();
 await second.locator('[data-help]').click();
 const reload=second.getByRole('button',{name:'Թարմացնել հարցը',exact:true});
 await expect(reload).toBeVisible();
 await expect(second.locator('[data-help-content]')).toBeFocused();
 await second.keyboard.press('Tab');
 await expect(reload).toBeFocused();
 await second.keyboard.press('Enter');
 await expect(second.locator('[data-help-content]')).toContainText('Հարցը թարմացվել է');
 await expect(draft).toBeChecked();
 assert.equal(f.calls.filter(x=>x.name==='get-remediation-help').length,2);
 let dropped=false;
 await second.route('**/functions/v1/submit-answer',async route=>{
  const response=await route.fetch();
  if(!dropped&&response.ok()){
   dropped=true;
   await route.abort('failed');
  }else await route.fulfill({response});
 });
 const submit=second.locator('#learningPlayer button[type=submit]');
 await submit.click();
 await expect(second.locator('[data-feedback]')).toContainText('գրանցումը դեռ հաստատված չէ');
 await expect(second.locator('[data-help]')).toBeDisabled();
 await submit.click();
 const next=second.getByRole('button',{name:'Հաջորդը',exact:true});
 await expect(next).toBeVisible();
 await second.getByRole('button',{name:'Բացատրել սխալը',exact:true}).click();
 const explanation=second.locator('[data-help-content]');
 await expect(explanation).toContainText('Second hint');
 await expect(explanation).toBeFocused();
 const panel=await explanation.boundingBox();
 assert.ok(panel.x>=0 && panel.x+panel.width<=viewport.width+1);
 await second.keyboard.press('Tab');
 await expect(second.locator('[data-help]')).toBeFocused();
 await second.keyboard.press('Tab');
 await expect(next).toBeFocused();
 await second.keyboard.press('Enter');
 await expect(second.locator('#learningPlayer h2')).toHaveText('Հարց 2/3');
 assert.deepEqual(errors,[]);
});
