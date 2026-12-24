// Real Chromium/event loop and production modules, with bounded in-page API
// doubles. The named audio-readiness race additionally uses a renderer double;
// it does not exercise playback. No hosted services or real accounts.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
const origin='https://pre-answer-help-draft.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>{await browser?.close();});

async function fixture(t,options={}) {
  const context=await browser.newContext();t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.clock.install();
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
    if(url.pathname==='/learning-stimulus.mjs'&&options.audioReadinessRace)return route.fulfill({contentType:'text/javascript',body:`export function renderLearningStimulus(root,stimulus,{onReady}){window.__hintFixture.setAudioReady=onReady;onReady(${Boolean(options.audioInitialReady)});}`});
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<meta charset="utf-8"><main id="player"></main><script type="module">
      import {mountLearningPlayer} from './learning-player.mjs';
      const options=${JSON.stringify(options)},clone=value=>JSON.parse(JSON.stringify(value));
      const type=options.type??'typed_fields';
      const definitions={
        typed_fields:{schemaVersion:'haiedu-typed-fields-v1',layout:'short_answer',locale:'hy',fields:[{id:'answer',label:'Պատասխան',maxLength:50}]},
        exact_number:{schemaVersion:'haiedu-exact-number-v1',locale:'hy',label:'Պատասխան',maxLength:50},
        matching:{schemaVersion:'haiedu-matching-v1',locale:'hy',cardinality:'one_to_one',sources:[{id:'s1',label:'Առաջին'},{id:'s2',label:'Երկրորդ'}],targets:[{id:'t1',label:'Մեկ'},{id:'t2',label:'Երկու'}]},
        ordering:{schemaVersion:'haiedu-ordering-v1',locale:'hy',segments:[{id:'s1',label:'Առաջին'},{id:'s2',label:'Երկրորդ'}]},
      };
      const initial={typed_fields:{schemaVersion:'haiedu-typed-fields-v1',fields:{answer:''}},exact_number:{schemaVersion:'haiedu-exact-number-v1',value:''},matching:{schemaVersion:'haiedu-matching-v1',pairs:{s1:'',s2:''}},ordering:{schemaVersion:'haiedu-ordering-v1',sequence:['','']}};
      const state=window.__hintFixture={actor:'fictional-learner-a',current:true,calls:[],helpSnapshots:[],saved:clone(initial[type]),revision:0,level:0,holdSave:Boolean(options.holdSave),holdHelp:Boolean(options.holdHelp),failSave:Boolean(options.failSave),conflictOnce:Boolean(options.conflictOnce)};
      const refused=(error,status=409)=>({data:null,error:{context:new Response(JSON.stringify({error}),{status})}});
      const blank=response=>Object.values(response.fields??response.pairs??(response.sequence??{value:response.value})).every(value=>value.trim()==='');
      const supabase={auth:{getSession:async()=>({data:{session:{user:{id:state.actor}}}})},functions:{invoke:async(name,{body}={})=>{
        state.calls.push({name,body:clone(body??{})});
        if(name==='start-learning-session')return{data:{session:{id:'fixture-session',mode:'practice'}}};
        if(name==='get-mastery-check-status')return{data:{assessmentPolicy:{plannedQuestionCount:2,hintsAllowed:true}}};
        if(name==='get-session-item')return{data:{session:{id:'fixture-session',mode:'practice',position:1,total:2},sessionItemId:'fixture-session-item',item:{id:'fixture-item',type,promptHy:'Լրացրեք պատասխանը։',responseDefinition:definitions[type],...(options.audioReadinessRace?{stimulus:{kind:'audio'}}:{})},responseDraft:clone(state.saved),draftRevision:state.revision,remediation:{available:true,hintLevelUsed:state.level}}};
        if(name==='submit-answer'&&body.saveDraft){
          if(state.holdSave)await new Promise(resolve=>{state.releaseSave=()=>{state.holdSave=false;resolve();};});
          if(state.failSave)return refused('fixture_save_failed',503);
          if(body.draftRevision!==state.revision)return refused('response_draft_conflict');
          state.saved=clone(body.response);state.revision++;return{data:{draftRevision:state.revision}};
        }
        if(name==='submit-answer')return{data:{grading:{correct:false,correctComponents:0,requiredComponents:1,score:0},session:{status:'active'}}};
        if(name==='get-remediation-help'){
          state.helpSnapshots.push(clone(state.saved));
          if(state.holdHelp)await new Promise(resolve=>{state.releaseHelp=()=>{state.holdHelp=false;resolve();};});
          if(state.conflictOnce){state.conflictOnce=false;return refused('hint_state_conflict');}
          if(options.guideMissing)return refused('remediation_guide_missing');
          if(options.requireBlank!==false&&!body.hintState.afterAnswer&&!blank(state.saved))return refused('pre_answer_help_requires_blank_draft');
          state.level++;return{data:{level:state.level,titleHy:'Հուշում',...(options.strategy?{strategyHy:options.strategy}:{}),contentHy:'First hint',moreHelpAvailable:true}};
        }
        throw Error('Unexpected local API '+name);
      }}};
      const root=document.getElementById('player');
      const dispose=mountLearningPlayer({root,supabase,context:{enrollmentId:'fixture-enrollment',curriculumReleaseId:'fixture-release',unitId:'fixture-unit'},mode:'practice',isCurrent:()=>state.current,onComplete:()=>{}});
      state.dispose=()=>{state.current=false;dispose();root.textContent='Different selected course';};
      </script>`});
    try{return route.fulfill({contentType:'text/javascript',body:await readFile(url.pathname==='/learning-player.mjs'&&process.env.PRACTICE_PLAYER_SOURCE_OVERRIDE||new URL('../../web'+url.pathname,import.meta.url))});}
    catch{return route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+'/fixture.html');await expect(page.locator('[data-help]')).toBeVisible();
  const changeAndHelp=async(clear=false)=>page.evaluate(clear=>{
    const controls=[...document.querySelectorAll('form input,form select')];
    for(const [index,control] of controls.entries())control.value=clear?'':control.tagName==='SELECT'?(index===0?control.options[1].value:''):control.hasAttribute('data-exact-number')?'3/4':'Draft stays here';
    controls[0].dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('[data-help]').click();
  },clear);
  return{page,errors,changeAndHelp};
}
const writes=page=>page.evaluate(()=>window.__hintFixture.calls.filter(call=>call.name==='submit-answer'&&call.body.saveDraft));
const helps=page=>page.evaluate(()=>window.__hintFixture.calls.filter(call=>call.name==='get-remediation-help'));
async function expectResponseState(page,disabled) {
  // Playwright's disabled matcher covers native controls, whereas fieldset's
  // reflected property is the reliable check for the group itself.
  await expect(page.locator('form fieldset')).toHaveJSProperty('disabled',disabled);
  for(const control of await page.locator('form input,form select,form textarea').all()){
    if(disabled)await expect(control).toBeDisabled();else await expect(control).toBeEnabled();
  }
}

for(const type of ['typed_fields','exact_number','matching','ordering'])test(`${type}: immediate hint waits for the current saved draft, freezes responses, then permits cleared-draft retry`,async t=>{
  const {page,errors,changeAndHelp}=await fixture(t,{type,holdSave:true,holdHelp:true});
  const before=await page.locator('form fieldset,form input,form select,form textarea,form button').evaluateAll(nodes=>nodes.map(node=>node.disabled));
  await changeAndHelp();
  await expect.poll(async()=>(await writes(page)).length).toBe(1);
  assert.equal((await helps(page)).length,0);
  await expectResponseState(page,true);await expect(page.locator('form button[type=submit]')).toBeDisabled();
  const values=await page.locator('form input,form select').evaluateAll(nodes=>nodes.map(node=>node.value));
  await page.keyboard.type('must not alter the response');
  assert.deepEqual(await page.locator('form input,form select').evaluateAll(nodes=>nodes.map(node=>node.value)),values);
  await page.clock.fastForward(601);
  assert.equal((await writes(page)).length,1);
  await page.evaluate(()=>window.__hintFixture.releaseSave());
  await expect.poll(async()=>(await helps(page)).length).toBe(1);
  assert.deepEqual(await page.evaluate(()=>window.__hintFixture.helpSnapshots[0]),(await writes(page))[0].body.response);
  await expectResponseState(page,true);
  await page.evaluate(()=>window.__hintFixture.releaseHelp());
  await expect(page.locator('[data-help-content]')).toContainText('նախ մաքրեք պատասխանի դաշտերը');
  await expect(page.locator('[data-help]')).toBeEnabled();await expect(page.locator('[data-help]')).toHaveText('Կրկին փորձել');
  await expectResponseState(page,false);
  assert.deepEqual(await page.locator('form fieldset,form input,form select,form textarea,form button').evaluateAll(nodes=>nodes.map(node=>node.disabled)),before);
  assert.deepEqual(await page.locator('form input,form select').evaluateAll(nodes=>nodes.map(node=>node.value)),values);
  assert.equal(await page.evaluate(()=>window.__hintFixture.level),0);
  await changeAndHelp(true);
  await expect(page.locator('[data-help-content]')).toContainText('First hint');
  assert.equal((await writes(page)).length,2);assert.equal((await writes(page))[1].body.draftRevision,1);
  assert.equal((await helps(page))[1].body.hintState.level,0);
  assert.deepEqual(errors,[]);
});

test('failed draft save aborts help and preserves retryable input',async t=>{
  const {page,errors,changeAndHelp}=await fixture(t,{failSave:true});await changeAndHelp();
  await expect(page.locator('[data-draft-status]')).toContainText('չի պահպանվել');
  await expect(page.locator('[data-help]')).toBeEnabled();
  assert.equal((await helps(page)).length,0);await expect(page.locator('[data-typed-field]')).toHaveValue('Draft stays here');
  await expectResponseState(page,false);
  await page.evaluate(()=>{window.__hintFixture.failSave=false;document.querySelector('[data-help]').click();});
  await expect(page.locator('[data-help-content]')).toContainText('նախ մաքրեք');
  assert.equal((await writes(page)).length,2);assert.equal((await helps(page)).length,1);assert.deepEqual(errors,[]);
});

test('the client accepts a server-permitted nonblank pre-answer hint without guessing model flags',async t=>{
  const {page,errors,changeAndHelp}=await fixture(t,{requireBlank:false});await changeAndHelp();
  await expect(page.locator('[data-help-content]')).toContainText('First hint');
  await expect(page.locator('[data-typed-field]')).toHaveValue('Draft stays here');
  assert.equal((await writes(page)).length,1);assert.equal((await helps(page)).length,1);assert.deepEqual(errors,[]);
});

test('audio readiness callbacks keep pending help frozen and restore current submit readiness',async t=>{
  for(const audioInitialReady of [false,true]){
    const {page,errors,changeAndHelp}=await fixture(t,{audioReadinessRace:true,audioInitialReady,holdHelp:true,requireBlank:false});
    await changeAndHelp();await expect.poll(async()=>(await helps(page)).length).toBe(1);
    await page.evaluate(ready=>window.__hintFixture.setAudioReady(ready),!audioInitialReady);
    await expectResponseState(page,true);await expect(page.locator('form button[type=submit]')).toBeDisabled();
    await page.evaluate(()=>window.__hintFixture.releaseHelp());
    await expect(page.locator('[data-help-content]')).toContainText('First hint');
    await expectResponseState(page,false);
    if(audioInitialReady)await expect(page.locator('form button[type=submit]')).toBeDisabled();
    else await expect(page.locator('form button[type=submit]')).toBeEnabled();
    assert.deepEqual(errors,[]);
  }
});

test('an already queued save retains CAS ordering before a new fresh hint capture',async t=>{
  const {page,errors,changeAndHelp}=await fixture(t,{holdSave:true});
  await page.locator('[data-typed-field]').fill('First queued draft');await page.clock.fastForward(601);
  await expect.poll(async()=>(await writes(page)).length).toBe(1);
  await changeAndHelp();assert.equal((await helps(page)).length,0);
  await page.evaluate(()=>window.__hintFixture.releaseSave());
  await expect(page.locator('[data-help-content]')).toContainText('նախ մաքրեք');
  const saved=await writes(page);assert.equal(saved.length,2);assert.deepEqual(saved.map(call=>call.body.draftRevision),[0,1]);
  assert.equal(saved[1].body.response.fields.answer,'Draft stays here');
  assert.deepEqual(await page.evaluate(()=>window.__hintFixture.helpSnapshots[0]),saved[1].body.response);assert.deepEqual(errors,[]);
});

test('refreshing a conflicting hint does not flush or validate a new draft',async t=>{
  const {page,errors}=await fixture(t,{conflictOnce:true});
  await page.locator('[data-help]').click();await expect(page.locator('[data-help]')).toHaveText('Թարմացնել հարցը');
  await page.evaluate(()=>{document.querySelector('[data-typed-field]').value='x'.repeat(51);document.querySelector('[data-help]').click();});
  await expect(page.locator('[data-help-content]')).toContainText('Հարցը թարմացվել է');
  assert.equal((await writes(page)).length,0);assert.equal((await helps(page)).length,1);
  await expect(page.locator('[data-typed-field]')).toHaveValue('x'.repeat(51));assert.deepEqual(errors,[]);
});

test('post-error explanation does not flush retained response or apply the pre-answer blank rule',async t=>{
  const {page,errors}=await fixture(t);await page.locator('[data-typed-field]').fill('Wrong answer');
  await page.locator('form button[type=submit]').click();await expect(page.locator('[data-help]')).toHaveText('Բացատրել սխալը');
  const count=(await writes(page)).length;
  await page.evaluate(()=>{document.querySelector('[data-typed-field]').value='x'.repeat(51);document.querySelector('[data-help]').click();});
  await expect(page.locator('[data-help-content]')).toContainText('First hint');
  assert.equal((await writes(page)).length,count);assert.equal((await helps(page))[0].body.hintState.afterAnswer,true);
  await expectResponseState(page,true);assert.deepEqual(errors,[]);
});

for(const phase of ['save','help'])for(const change of ['context','account'])test(`late ${phase} failure is ignored after ${change} changes`,async t=>{
  const {page,errors,changeAndHelp}=await fixture(t,{holdSave:phase==='save',holdHelp:phase==='help',failSave:phase==='save'});
  await changeAndHelp();
  await expect.poll(async()=>phase==='save'?(await writes(page)).length:(await helps(page)).length).toBe(1);
  await page.evaluate(({phase,change})=>{
    const state=window.__hintFixture;
    if(change==='context')state.dispose();else state.actor='fictional-learner-b';
    state[phase==='save'?'releaseSave':'releaseHelp']();
  },{phase,change});
  await page.waitForTimeout(30);
  if(change==='context')await expect(page.locator('#player')).toHaveText('Different selected course');
  else await expect(page.locator('[data-help-content]')).toBeHidden();
  if(phase==='save')assert.equal((await helps(page)).length,0);
  assert.deepEqual(errors,[]);
});

test('A question without authored help says so once and offers no retry',async t=>{
  const {page,errors}=await fixture(t,{guideMissing:true});
  await page.locator('[data-help]').click();
  const panel=page.locator('[data-help-content]');
  await expect(panel).toContainText('Հուշում դեռ չկա');
  await expect(panel).not.toContainText('Կրկին փորձեք');
  await expect(page.locator('[data-help]')).toBeHidden();
  await expect(panel).toBeFocused();
  await page.locator('[data-typed-field]').fill('Wrong');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('[data-next] button')).toBeVisible();
  await expect(page.locator('[data-help]')).toBeHidden();
  assert.equal((await helps(page)).length,1);assert.deepEqual(errors,[]);
});

test('Missing help after a mistake is reported without a retry and the learner can continue',async t=>{
  const {page,errors}=await fixture(t,{guideMissing:true});
  await page.locator('[data-typed-field]').fill('Wrong');
  await page.locator('button[type=submit]').click();
  await page.locator('[data-help]').click();
  await expect(page.locator('[data-help-content]')).toContainText('Հուշում դեռ չկա');
  await expect(page.locator('[data-help]')).toBeHidden();
  await expect(page.locator('[data-next] button')).toBeEnabled();
  assert.equal((await helps(page)).length,1);assert.deepEqual(errors,[]);
});

for(const [strategy,expected] of [['First hint',1],[' First hint ',1],['Look at the verb',2]])
test(`Hint text is shown once when the strategy repeats it: ${JSON.stringify(strategy)}`,async t=>{
  const {page,errors}=await fixture(t,{strategy});
  await page.locator('[data-help]').click();
  await expect(page.locator('[data-help-content] p')).toHaveCount(expected);
  await expect(page.locator('[data-help-content] p').last()).toHaveText('First hint');
  assert.deepEqual(errors,[]);
});
