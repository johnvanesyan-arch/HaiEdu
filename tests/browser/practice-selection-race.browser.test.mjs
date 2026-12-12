import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import ts from 'typescript';
const origin='https://practice-selection-race.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true});});
after(async()=>{await browser?.close();});

test('Practice completion does not overwrite a context disposed between promise microtasks',async t=>{
  const context=await browser.newContext();t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
    if(url.pathname==='/race.html')return route.fulfill({contentType:'text/html',body:`<main id="player"></main><script type="module">
      import {mountLearningPlayer} from './learning-player.mjs';
      let live=true,armed=false;const root=document.getElementById('player');window.__calls=[];
      const supabase={functions:{invoke:async(name)=>{window.__calls.push(name);if(name==='start-learning-session')return{data:{practiceSelectionComplete:true}};throw Error('Unexpected API '+name);}}};
      window.__dispose=mountLearningPlayer({root,supabase,context:{enrollmentId:'74000000-0000-4000-8000-000000000001',curriculumReleaseId:'74000000-0000-4000-8000-000000000002',unitId:'74000000-0000-4000-8000-000000000003'},mode:'practice',
        isCurrent:()=>{if(!armed){armed=true;queueMicrotask(()=>{live=false;window.__dispose();root.textContent='Different selected course';setTimeout(()=>{window.__settled=true;},0);});}return live;},onComplete:()=>{throw Error('Unexpected completion');}});
      </script>`});
    try{return route.fulfill({contentType:'text/javascript',body:await readFile(url.pathname==='/learning-player.mjs'&&process.env.PRACTICE_PLAYER_SOURCE_OVERRIDE||new URL('../../web'+url.pathname,import.meta.url))});}
    catch{return route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+'/race.html');await page.waitForFunction(()=>window.__settled);
  await expect(page.locator('#player')).toHaveText('Different selected course');
  assert.deepEqual(await page.evaluate(()=>window.__calls),['start-learning-session']);
  assert.deepEqual(errors,[]);
});

test('inline Home Practice completion cannot update a changed account',async t=>{
  const source=await readFile(process.env.LEGACY_APP_SOURCE_OVERRIDE||new URL('../../web/app.js',import.meta.url),'utf8');
  const tree=ts.createSourceFile('app.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const node=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='startSession');
  assert.ok(node);
  const functionSource=source.slice(node.getStart(tree),node.end);
  const context=await browser.newContext();t.after(()=>context.close());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
    if(url.pathname==='/inline.html')return route.fulfill({contentType:'text/html',body:'<main id="modePanel"><p id="modeMessage">Initial account</p><button id="startDiagnosticBtn">Diagnostic</button><button id="startPracticeBtn">Practice</button><button id="resumeLearningBtn">Resume</button></main><main id="practicePanel" class="hidden"></main>'});
    try{return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../../web'+url.pathname,import.meta.url))});}
    catch{return route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+'/inline.html');
  await page.evaluate(async functionSource=>{
    const {practiceSelectionComplete,practiceSelectionMessage}=await import('/practice-selection.mjs');
    const {uiText}=await import('/interface-locale.mjs');
    const {learningPagesTextHy}=await import('/learning-pages-copy.hy.mjs');
    const $=id=>document.getElementById(id),modePanel=$('modePanel'),practicePanel=$('practicePanel'),modeMessage=$('modeMessage'),supabase={};
    const dashboardData={latestDiagnostic:{id:'baseline'}};
    let dashboardEpoch=1,authenticatedAccountId='first-fictional-account',currentSession=null,current=null,release;
    const setModeMessage=text=>{modeMessage.textContent=text;};
    const invokeLearnerFunction=async()=>{await new Promise(resolve=>{release=resolve;});return{data:{practiceSelectionComplete:true}};};
    const renderUnitComplete=()=>{throw Error('Unexpected passed check');},loadSessionItem=()=>{throw Error('Unexpected session item');};
    const start=eval(`(${functionSource})`);
    const pending=start('practice');
    dashboardEpoch++;authenticatedAccountId='second-fictional-account';modeMessage.textContent='Current account';
    release();await pending;
  },functionSource);
  await expect(page.locator('#modeMessage')).toHaveText('Current account');
  assert.deepEqual(errors,[]);
});
