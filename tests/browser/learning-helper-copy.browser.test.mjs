// Native Chromium/event-loop rendering with controlled in-page learner APIs.
// Optional before graph is exact archived source, not a generated approximation.
// Audio uses a no-op media load seam: copy/controls, not playback qualification.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
const origin='https://learning-helper-copy.test';
const names=['learning-player.mjs','assessment-reporting.mjs','practice-selection.mjs','remediation-request.mjs','answer-response-recovery.mjs','typed-fields-ui.mjs','exact-number-ui.mjs','arrangement-ui.mjs','learning-stimulus.mjs','learning-audio.mjs','assessed-audio.mjs','learning-task-set.mjs'];
const baseline=process.env.LEARNING_COPY_BASELINE_DIR;
const manifest=baseline&&JSON.parse(await readFile(resolve(baseline,'baseline-manifest.json'),'utf8'));
const evidence=process.env.LEARNING_COPY_EVIDENCE_DIR;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});if(evidence)await mkdir(evidence,{recursive:true});});
after(async()=>{await browser?.close();});
async function pageFor(t,{old=false,type='typed_fields',holdHelp=false,media=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:844}});t.after(()=>context.close());
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
  if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><style>body{font-family:Arial,sans-serif}input,select,button{font:inherit}#player{max-width:40rem}</style><main id="player"></main><aside id="media"></aside><script type="module">
   import {mountLearningPlayer} from './learning-player.mjs';
   import {mountLearningAudio} from './learning-audio.mjs';
   import {mountAssessedAudio} from './assessed-audio.mjs';
   import {mountTaskSetPreview} from './learning-task-set.mjs';
   import {renderLearningStimulus} from './learning-stimulus.mjs';
   const type=${JSON.stringify(type)},holdHelp=${JSON.stringify(holdHelp)},media=${JSON.stringify(media)},clone=x=>JSON.parse(JSON.stringify(x));
   const definitions={typed_fields:{schemaVersion:'haiedu-typed-fields-v1',layout:'short_answer',locale:'hy',fields:[{id:'answer',label:'Authored English <&> field',maxLength:50}]},exact_number:{schemaVersion:'haiedu-exact-number-v1',locale:'hy',label:'Authored English <&> number',maxLength:50},matching:{schemaVersion:'haiedu-matching-v1',locale:'hy',cardinality:'one_to_one',sources:[{id:'s1',label:'Source <&>'},{id:'s2',label:'Other'}],targets:[{id:'t1',label:'Target <&>'},{id:'t2',label:'Other'}]},ordering:{schemaVersion:'haiedu-ordering-v1',locale:'hy',segments:[{id:'s1',label:'First <&>'},{id:'s2',label:'Second'}]}};
   const drafts={typed_fields:{schemaVersion:'haiedu-typed-fields-v1',fields:{answer:''}},exact_number:{schemaVersion:'haiedu-exact-number-v1',value:''},matching:{schemaVersion:'haiedu-matching-v1',pairs:{s1:'',s2:''}},ordering:{schemaVersion:'haiedu-ordering-v1',sequence:['','']}};
   const s=window.fixture={actor:'fictional-a',current:true,calls:[],revision:0,answered:false,holdHelp,ready:[],draft:clone(drafts[type]??{})};
   const supabase={auth:{getSession:async()=>({data:{session:{user:{id:s.actor}}}})},functions:{invoke:async(name,{body}={})=>{
    s.calls.push({name,body:clone(body??{})});
    if(name==='start-learning-session')return{data:{session:{id:'fictional-session',mode:'practice'}}};
    if(name==='get-mastery-check-status')return{data:{assessmentPolicy:{schemaVersion:'haiedu-assessment-policy-v3',responseTypes:[type],questionCountBySkill:{skill:2},scoredSkillIds:['skill'],minimumCorrectBySkill:{skill:1},minimumPercent:65,plannedQuestionCount:2,hintsAllowed:true,reportingGroups:[{label:'Authored group <&>',skillIds:['skill']}]}}};
    if(name==='get-session-item')return{data:s.answered?{complete:true,summary:{correct:1,answered:2,percent:50}}:{session:{id:'fictional-session',mode:'practice',position:1,total:2},sessionItemId:'fictional-session-item',item:{id:'fictional-item',type,promptHy:'Authored question <&> constructor',responseDefinition:definitions[type],taskSet:{title:'Authored task <&>',position:null,total:undefined},options:[{option_key:'a',content_hy:'Authored option <&>'},{option_key:'b',content_hy:'Other'}]},skill:{nameHy:'Authored skill <&>'},responseDraft:clone(s.draft),draftRevision:s.revision,remediation:{available:true,hintLevelUsed:0}}};
    if(name==='submit-answer'&&body.saveDraft){s.draft=clone(body.response);s.revision++;return{data:{draftRevision:s.revision}};}
    if(name==='submit-answer'){s.answered=true;return{data:{grading:{correct:true,correctComponents:2,requiredComponents:2,score:1},session:{status:'active'}}};}
    if(name==='get-remediation-help'){if(s.holdHelp)await new Promise(resolve=>s.releaseHelp=()=>{s.holdHelp=false;resolve();});return{data:{level:1,titleHy:'Authored hint <&>',strategyHy:'English strategy',contentHy:'Private authored body <scr'+'ipt>literal</scr'+'ipt>',moreHelpAvailable:true}};}
    throw Error('Unexpected controlled function '+name);
   }}};
   const root=document.getElementById('player');
   if(!media){const dispose=mountLearningPlayer({root,supabase,context:{enrollmentId:'fictional-enrollment',curriculumReleaseId:'fictional-release',unitId:'fictional-unit'},skills:[{id:'skill',nameHy:'Authored skill <&>'}],mode:'practice',isCurrent:()=>s.current,onComplete:()=>{s.completed=true;}});s.dispose=()=>{s.current=false;dispose();root.textContent='Different selected course';};}
   else{
    HTMLMediaElement.prototype.load=function(){};HTMLMediaElement.prototype.pause=function(){};
    s.mount=async(kind,mode='normal')=>{
     const el=document.createElement('section');root.replaceChildren(el);const context={sessionId:'fictional-session',sessionItemId:'fictional-session-item'};
     if(kind==='task'){s.dispose=mountTaskSetPreview({root:el,reference:{taskSetVersionId:'fictional-set'},context:{itemId:'fictional-item'},isCurrent:()=>s.current,invoke:async()=>{if(mode==='error')throw Error('private_canary');return{taskSet:{id:'fictional-set',title:'Authored title <&>',position:null,total:undefined},stimulus:{kind:'text',contentHy:'Authored text <&> constructor'}};},render:renderLearningStimulus});}
     else if(kind==='audio'){s.dispose=mountLearningAudio({root:el,stimulus:{title:'',locale:'hy'},context,isCurrent:()=>s.current,onReady:x=>s.ready.push(x),invoke:async(name,body)=>{s.calls.push({name,body});throw Error('private_canary');}});}
     else{s.dispose=mountAssessedAudio({root:el,stimulus:{title:'Authored audio <&>',locale:'hy',durationMs:1000,playback:{maximumPlays:2,completedPlays:0,remainingPlays:2,completed:false,canEndUnscored:true},questions:[{position:1,type:'true_false',promptHy:'Authored question <&>'}]},context,isCurrent:()=>s.current,onReady:x=>s.ready.push(x),invoke:async(name,body)=>{s.calls.push({name,body});if(body.action==='state')return{maximumPlays:2,completedPlays:0,remainingPlays:2,completed:false,canEndUnscored:true};if(body.action==='failed')return{maximumPlays:2,completedPlays:0,remainingPlays:2,completed:false,canEndUnscored:true};throw Error('private_canary');}});}
    };
   }
   s.loaded=true;
   </script>`});
  try{
   const name=url.pathname.slice(1);let bytes;
   if(old&&names.includes(name)){const hash=manifest.files['web/'+name];bytes=await readFile(resolve(baseline,'blobs',hash));assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);}
   else bytes=await readFile(new URL('../../web'+url.pathname,import.meta.url));
   return route.fulfill({contentType:'text/javascript; charset=utf-8',body:bytes});
  }catch{return route.fulfill({status:404,body:'Missing controlled module'});}
 });
 await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>window.fixture?.loaded);
 return{page,errors};
}
const snapshot=page=>page.locator('#player').evaluate(root=>({
 html:root.innerHTML,
 controls:[...root.querySelectorAll('input,select,button')].map(e=>({tag:e.tagName,value:e.value,disabled:e.disabled,text:e.textContent})),
 calls:window.fixture.calls.map(({name,body})=>({name,body:Object.fromEntries(Object.entries(body).filter(([key])=>key!=='responseTimeMs'))})),
}));
async function capture(page,name){if(evidence)await page.screenshot({path:resolve(evidence,name+'.png'),fullPage:true,animations:'disabled'});}
async function formats(t,old){
 const all=[];
 for(const type of ['typed_fields','exact_number','matching','ordering','single_choice','true_false']){
  const{page,errors}=await pageFor(t,{old,type});await expect(page.locator('form')).toBeVisible();const states=[await snapshot(page)];
  assert.equal(await page.locator('script script').count(),0);
  if(type==='typed_fields'){await page.evaluate(()=>document.documentElement.style.zoom='2');await capture(page,(old?'before':'current')+'-typed-phone200');}
  if(type==='exact_number'){await page.locator('button[type=submit]').click();await expect(page.locator('#exactNumberError')).toBeVisible();states.push(await snapshot(page));}
  if(type==='typed_fields'||type==='exact_number')await page.locator(type==='typed_fields'?'[data-typed-field]':'[data-exact-number]').fill(type==='typed_fields'?'Authored answer <&>':'3/4');
  else if(type==='matching'||type==='ordering'){const controls=page.locator('[data-arrangement-field]');for(let i=0;i<2;i++)await controls.nth(i).selectOption(type==='matching'?'t'+(i+1):'s'+(i+1));}
  else await page.locator('input[type=radio]').first().check();
  await page.locator('[data-help]').click();await expect(page.locator('[data-help-content]')).toBeVisible();states.push(await snapshot(page));
  assert.equal(await page.locator('[data-help-content] script').count(),0);assert.match(await page.locator('[data-help-content]').textContent(),/<script>literal<\/script>/);
  await page.locator('button[type=submit]').click();await expect(page.locator('[data-next] button')).toBeVisible();states.push(await snapshot(page));
  await page.locator('[data-next] button').click();await expect(page.locator('form')).toHaveCount(0);states.push(await snapshot(page));
  assert.deepEqual(errors,[]);all.push({type,states});
 }
 return all;
}
test('six answer formats retain exact original player/hint/result DOM and request snapshots',async t=>{
 const actual=await formats(t,false);
 if(manifest)assert.deepEqual(actual,await formats(t,true));
 assert.equal(actual.length,6);assert.ok(actual.every(x=>x.states.length>=4));
});

test('held hint and draft disposal retain existing selected-course protection',async t=>{
 const run=async old=>{const{page,errors}=await pageFor(t,{old,holdHelp:true});await expect(page.locator('[data-help]')).toBeVisible();await page.locator('[data-typed-field]').fill('Saved draft <&>');await page.locator('[data-help]').click();await page.waitForFunction(()=>typeof window.fixture.releaseHelp==='function');
  await page.evaluate(()=>{window.fixture.dispose();window.fixture.actor='fictional-b';window.fixture.releaseHelp();});await page.waitForTimeout(30);
  assert.equal(await page.locator('#player').textContent(),'Different selected course');assert.deepEqual(errors,[]);const result=await snapshot(page);assert.equal(result.calls.filter(x=>x.name==='submit-answer').length,1);return result;};
 const actual=await run(false);if(manifest)assert.deepEqual(actual,await run(true));
});

test('audio failure controls and task-set async labels preserve original copy and authored text',async t=>{
 const run=async old=>{const{page,errors}=await pageFor(t,{old,media:true}),states=[];
  await page.evaluate(()=>window.fixture.mount('task'));await expect(page.locator('#player')).toContainText('Authored title <&>');states.push(await snapshot(page));
  await page.evaluate(()=>window.fixture.mount('task','error'));await expect(page.locator('[role=alert]')).toBeVisible();states.push(await snapshot(page));
  await page.evaluate(()=>window.fixture.mount('audio'));states.push(await snapshot(page));await page.locator('#player button').click();await expect(page.locator('#player [role=status]')).not.toBeEmpty();states.push(await snapshot(page));
  await page.evaluate(()=>window.fixture.mount('assessed'));states.push(await snapshot(page));await page.locator('[data-audio-play]').click();await expect(page.locator('#player [role=status]')).not.toBeEmpty();states.push(await snapshot(page));
  assert.doesNotMatch(await page.locator('#player').textContent(),/private_canary/);assert.deepEqual(errors,[]);return states;};
 const actual=await run(false);if(manifest)assert.deepEqual(actual,await run(true));assert.equal(actual.length,6);
});
