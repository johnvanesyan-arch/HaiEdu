// Exercise the real teacher board and its year navigation with a scripted class.
import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {serveWeb} from '../fixtures/built-web-server.mjs';

let browser,server;
before(async()=>{
  server=await serveWeb('web');
  browser=await chromium.launch({headless:true});
});
after(async()=>{await browser?.close();await server?.close()});

async function teacher(t,covered=['a']){
  const page=await browser.newPage({viewport:{width:1280,height:960},serviceWorkers:'block'});
  const errors=[],prompts=[];
  let discard=false;
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',async dialog=>{
    prompts.push([dialog.type(),dialog.message()]);
    if(discard)await dialog.accept();else await dialog.dismiss();
  });
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==server.origin)return route.abort();
    if(url.pathname!=='/')return route.continue();
    return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="hy"><meta charset="utf-8"><link rel="stylesheet" href="/year-workspace.css"><main></main></html>'});
  });
  await page.goto(server.origin);
  await page.evaluate(async covered=>{
    const {mountYearWorkspace}=await import('/year-workspace.mjs');
    const context={role:'teacher',schoolId:'school',yearId:'year',label:'2026–27',readOnly:false,
      summary:{classes:[{classId:'class',title:'7Բ'}]}};
    const roster=[{id:'a',name:'Անի'},{id:'b',name:'Արամ'},{id:'c',name:'Գևորգ'}];
    const bank=['one','two'].map(id=>({id,unitTitle:'Բաժին',blueprintId:'blueprint',skill:'Հմտություն',code:id,
      version:1,prompt:'Հարց',options:[]}));
    const source={planId:'source',revision:3,kind:'homework',status:'assigned',title:'Սկզբնական աշխատանք',
      items:['one'],blueprintId:'blueprint',learners:['a','b','c'],dueOn:'2026-09-02',reviewOn:'2026-09-04',
      results:['a','b'].map(learnerId=>({learnerId,total:1,correct:1,submittedAt:'2026-09-01'})),events:[]};
    const linked={...source,planId:'child',kind:'reassessment',title:'Առաջին կրկնություն',parentId:'source',
      dueOn:'2026-09-12',reviewOn:null,learners:covered,results:[]};
    const board={role:'teacher',today:'2026-09-05',endsOn:'2027-06-01',bank,roster,plans:[source,linked],suggestions:[]};
    window.saves=[];
    const command=async ({action,command:c})=>{
      if(action==='workspace')return {status:200,data:{context,history:[],programmes:[],interventions:true}};
      if(c.op==='directory')return {status:200,data:{yearId:'year',choices:[{assignmentId:'assignment',releaseId:'release'}]}};
      if(c.op==='board')return {status:200,data:board};
      if(c.op==='save'){
        window.saves.push(c);
        if(window.saveBarrier)await window.saveBarrier;
        const plan={...c,planId:'new',status:'draft',revision:1,blueprintId:'blueprint',events:[],results:[]};
        board.plans.push(plan);
        return {status:200,data:plan};
      }
      throw Error('Unexpected command');
    };
    mountYearWorkspace({root:document.querySelector('main'),schoolId:'school',role:'teacher',command});
  },covered);
  await page.getByTestId('year-class-work').click();
  const work=key=>page.getByTestId('work-'+key);
  await expect(work('board')).toBeVisible();
  const fromResult=async()=>{
    await work('details').first().click();
    await work('reassess').click();
    await expect(work('builder').getByRole('heading').first()).toBeFocused();
  };
  return {page,work,prompts,fromResult,allowDiscard:()=>{discard=true}};
}

test('Return and year navigation preserve the same unsaved reassessment until the teacher discards it',async t=>{
  const {work,page,prompts,allowDiscard,fromResult}=await teacher(t);
  await fromResult();
  await work('title').fill('Երկրորդ աշխատանք');
  await work('item-two').check();
  await work('learner-b').uncheck();
  await work('learner-a').check();
  await work('due').fill('2026-09-21');
  await work('review').fill('2026-09-25');
  await work('reason').fill('Կրկնենք հարցերը։');
  for(const [button,width,size] of [[work('return'),1280,16],[page.getByTestId('year-tools-back'),320,32]]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(px=>document.documentElement.style.fontSize=px+'px',size);
    await button.press('Enter');
    assert.equal(prompts.at(-1)?.[0],'confirm');
    assert.match(prompts.at(-1)[1],/չպահպանված/i);
    await expect(work('title')).toHaveValue('Երկրորդ աշխատանք');
    await expect(work('item-two')).toBeChecked();
    await expect(work('learner-b')).not.toBeChecked();
    await expect(work('learner-a')).toBeChecked();
    await expect(work('due')).toHaveValue('2026-09-21');
    await expect(work('review')).toHaveValue('2026-09-25');
    await expect(work('reason')).toHaveValue('Կրկնենք հարցերը։');
  }
  assert.equal(prompts.length,2);
  allowDiscard();
  await page.getByTestId('year-tools-back').click();
  await expect(page.getByTestId('year-class-work')).toBeVisible();
  assert.equal(prompts.length,3);
  assert.deepEqual(await page.evaluate(()=>window.saves),[]);
});

test('clean or saved forms leave normally, a changed draft can be discarded from the list button',async t=>{
  const {work,page,prompts,allowDiscard,fromResult}=await teacher(t);
  await fromResult();
  await work('search').fill('Հարց');
  await work('reason').fill('Փոփոխություն');
  await work('reason').fill('');
  await work('return').press('Enter');
  await expect(work('board')).toBeVisible();
  await fromResult();
  await work('item-two').check();
  await work('save').click();
  await work('edit').click();
  await work('return').click();
  await expect(work('board')).toBeVisible();
  assert.equal(prompts.length,0);
  await work('details').last().click();
  await work('edit').click();
  await work('reason').fill('Նոր նշում');
  allowDiscard();
  await work('return').click();
  await expect(work('board')).toBeVisible();
  assert.equal(prompts.length,1);
  assert.equal(await page.evaluate(()=>window.saves.length),1);
});

test('year navigation waits for one pending save and leaves the saved preview without a prompt',async t=>{
  const {work,page,prompts,fromResult}=await teacher(t);
  await fromResult();
  await work('item-two').check();
  await page.evaluate(()=>{window.saveBarrier=new Promise(resolve=>{window.finishSave=resolve})});
  await work('save').press('Enter');
  await expect(work('save')).toBeDisabled();
  const back=page.getByTestId('year-tools-back');
  await back.press('Enter');
  await expect(work('builder')).toBeVisible();
  await page.evaluate(()=>window.finishSave());
  await expect(work('preview')).toBeVisible();
  await back.click();
  await expect(page.getByTestId('year-class-work')).toBeVisible();
  assert.equal(prompts.length,0);
  assert.equal(await page.evaluate(()=>window.saves.length),1);
});

test('queue and result preselect only uncovered submissions and show existing work',async t=>{
  const {work,fromResult,page}=await teacher(t);
  await work('follow').click();
  for(const open of [false,true]){
    if(open)await fromResult();
    await expect(work('learner-a')).not.toBeChecked();
    await expect(work('learner-b')).toBeChecked();
    await expect(work('learner-c')).toHaveCount(0);
    await expect(work('learner-a')).toHaveAccessibleName(/Անի.*Առաջին կրկնություն/);
    for(const width of [320,1280])for(const size of [16,32]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(px=>document.documentElement.style.fontSize=px+'px',size);
      assert.equal(await work('builder').evaluate(el=>[el,...el.querySelectorAll('label,button,fieldset')].every(n=>n.scrollWidth<=n.clientWidth+2)),true);
    }
    await work('return').click();
    await expect(work('board')).toBeVisible();
  }
});

test('a fully covered group requires an explicit selection to repeat work',async t=>{
  const {work,page,fromResult}=await teacher(t,['a','b']);
  await expect(work('follow')).toHaveCount(0);
  await fromResult();
  assert.equal(await work('learner-a').isChecked(),false);
  assert.equal(await work('learner-b').isChecked(),false);
  await work('item-two').check();
  await expect(work('save')).toBeDisabled();
  await work('learner-a').press('Space');
  await work('save').press('Enter');
  await expect(work('edit')).toBeVisible();
  assert.deepEqual(await page.evaluate(()=>window.saves.map(c=>[c.parentId,c.learners])),[['source',['a']]]);
});
