import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium,expect} from '@playwright/test';

// Native DOM + the real legacy start controller; APIs and identities are
// synthetic. No hosted calls, credentials or learner records.
let browser,server,source,base;
function fn(name){const start=new RegExp(`^(?:async )?function ${name}\\(`,'m').exec(source);assert.ok(start,name);const rest=source.slice(start.index),end=/\n(?:async )?function \w+\(/.exec(rest);return end?rest.slice(0,end.index):rest;}
before(async()=>{
 source=await readFile(process.env.LEGACY_PRACTICE_CONTROLLER_SOURCE??'web/practice.js','utf8');browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});
 server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,'http://isolated.invalid').pathname;
  if(path==='/practice-selection.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile('web/practice-selection.mjs','utf8'));return;}
  if(['/interface-locale.mjs','/runtime-locale.hy.mjs','/terminology.hy.mjs','/service-feedback-copy.hy.mjs','/common-copy.hy.mjs','/shared-chrome.hy.mjs','/ux-copy.hy.mjs','/interface-errors.hy.mjs','/learning-copy.hy.mjs','/learning-pages-copy.hy.mjs'].includes(path)){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile('web'+path,'utf8'));return;}
  res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><html lang="hy"><meta charset="utf-8"><style>.hidden{display:none}</style><main><section id="practiceGate" class="hidden"></section><section id="practicePanel"></section><section id="completionPanel" class="hidden"></section></main></html>');
 }catch(error){res.writeHead(500);res.end(error.message);}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{await browser?.close();if(server)await new Promise(resolve=>{server.closeAllConnections();server.close(resolve);});});
async function fixture(t,{search='',active=null,latestDiagnostic={},response={session:{id:'created',mode:'practice'}},lifecycle='not_started',requestedStash='stale-recommendation'}={}){
 const context=await browser.newContext({viewport:{width:390,height:844}});t.after(()=>context.close());const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'/practice.html'+search);
 const funcs=['showGate','requestedSkillId','matchingSkill','blockForActiveNonPractice','handleDiagnosticGateError','startOrResumePractice'].map(fn).join('\n');
 await page.evaluate(async({funcs,active,latestDiagnostic,response,lifecycle,requestedStash})=>{
  const helper=await import('/practice-selection.mjs');
  const {uiText}=await import('/interface-locale.mjs');
  const {learningTextHy}=await import('/learning-copy.hy.mjs');
  const {learningPagesTextHy}=await import('/learning-pages-copy.hy.mjs');
  // The controller references these imported symbols. Use the real shared helper.
  const practiceSelectionComplete=helper.practiceSelectionComplete,practiceSelectionMessage=helper.practiceSelectionMessage;
  const $=id=>document.getElementById(id),supabase={};
  const dashboard={latestDiagnostic,activeSession:active,skills:[{id:'first',code:'S01'},{id:'named',code:'S02'}],recommendation:{action:'practice_skill',skill:{id:'named'},instanceId:'cached-recommendation'}};
  const masteryCheckStatus={lifecycleState:lifecycle};
  let starting=false,currentSession=null;const desiredMode='practice',isChapterReview=false,calls=[],telemetry=[];
  sessionStorage.setItem('pendingRecommendationInstanceId',requestedStash);
  const invokeLearnerFunction=async(_client,name,{body})=>{calls.push({name,body});return {data:response,error:null};};
  const recordRecommendationTelemetry=async(...args)=>telemetry.push(args);
  const renderReviewContext=()=>{},showPractice=()=>{},currentTargetSkill=()=>null,renderInitialMastery=()=>{};
  const loadSessionItem=async()=>calls.push({name:'loadSessionItem'}),renderUnitComplete=()=>calls.push({name:'renderUnitComplete'});
  // Exercise unmodified function bodies, not a second implementation.
  const run=eval(`(async()=>{${funcs}\n await startOrResumePractice();return {calls,telemetry,currentSession};})`);
  window.__result=await run();
 },{funcs,active,latestDiagnostic,response,lifecycle,requestedStash});
 return {page,errors,result:await page.evaluate(()=>window.__result)};
}
test('generic legacy entry ignores cached named recommendation and pending event ID',async t=>{
 const f=await fixture(t);assert.deepEqual(f.result.calls[0],{name:'start-learning-session',body:{mode:'practice',recommendationInstanceId:null}});
 assert.equal(f.result.telemetry.length,0);assert.equal(f.result.currentSession.id,'created');assert.deepEqual(f.errors,[]);
});
test('explicit recommendation/remedial link retains its requested skill',async t=>{
 const f=await fixture(t,{search:'?skill=named'});
 assert.equal(f.result.calls[0].body.targetSkillId,'named');assert.equal(f.result.calls[0].body.recommendationInstanceId,'stale-recommendation');assert.deepEqual(f.errors,[]);
});
test('an existing Practice session resumes without a new start, regardless of explicit query skill',async t=>{
 const f=await fixture(t,{search:'?skill=first',active:{id:'saved',mode:'practice',target_skill_id:'named'}});
 assert.deepEqual(f.result.calls,[{name:'loadSessionItem'}]);assert.equal(f.result.currentSession.id,'saved');assert.deepEqual(f.errors,[]);
});
for(const [flag,lifecycle]of [['practiceSelectionComplete','not_started'],['unitReadyForMasteryCheck','mastery_passed'],['practiceSelectionComplete','review_required_attempt_2'],['practiceSelectionComplete','mastery_failed_final']])test(`legacy ${flag} completion is neutral with ${lifecycle} and no assessment start`,async t=>{
 const f=await fixture(t,{response:{[flag]:true,selectionPolicyVersion:'haiedu-practice-skill-order-v1'},lifecycle});
 await expect(f.page.locator('#practiceGate h2')).toHaveText('Վարժանքի ընթացիկ նպատակներին հասել եք։');
 await expect(f.page.locator('#practiceGate p')).toHaveText('Կարող եք ընտրել հմտություն և շարունակել վարժվել։');
 await expect(f.page.locator('#practiceGate a')).toHaveAttribute('href','./physics-7.html');
 assert.equal(f.result.calls.length,1);assert.equal(f.result.currentSession,null);assert.deepEqual(f.errors,[]);
});
test('legacy active assessment and diagnostic prerequisite remain blocking',async t=>{
 for(const options of [{active:{id:'check',mode:'mastery_check'}},{latestDiagnostic:null}]){
  const f=await fixture(t,options);assert.deepEqual(f.result.calls,[]);await expect(f.page.locator('#practiceGate')).toBeVisible();assert.deepEqual(f.errors,[]);
 }
});
test('the neutral choose-skill link preserves supplied enrollment, release and unit context',async t=>{
 const selection={enrollment:'00000000-0000-4000-8000-000000000001',release:'00000000-0000-4000-8000-000000000002',unit:'00000000-0000-4000-8000-000000000003'};
 const f=await fixture(t,{search:'?'+new URLSearchParams(selection),response:{practiceSelectionComplete:true}});
 const link=f.page.locator('#practiceGate a');await expect(link).toBeVisible();
 const href=new URL(await link.getAttribute('href'),base);assert.equal(href.pathname,'/physics-7.html');
 for(const [key,value]of Object.entries(selection))assert.equal(href.searchParams.get(key),value);
 await link.focus();await expect(link).toBeFocused();assert.deepEqual(f.errors,[]);
});
