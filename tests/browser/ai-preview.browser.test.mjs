import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {chromium,expect} from '@playwright/test';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {interventionScope} from '../fixtures/interventions.mjs';

test('local preview keeps six kinds of assistance on demand and recovers one lost author response',async t=>{
  const server=spawn(process.execPath,['scripts/preview-controlled-ai.mjs'],{stdio:['ignore','pipe','inherit']});
  const stopped=once(server,'close');
  const stdout=createInterface({input:server.stdout});
  let browser;
  t.after(async()=>{
    try{await browser?.close();}
    finally{
      stdout.close();
      server.kill('SIGTERM');
      await stopped;
    }
  });
  const [line]=await Promise.race([
    once(stdout,'line',{signal:AbortSignal.timeout(60000)}),
    stopped.then(()=>{throw Error('Preview exited before startup');}),
  ]);
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);
  const origin=new URL(url).origin;
  const post=(role,command,from=origin,action='assistant')=>fetch(url+role,{method:'POST',
    headers:{'Content-Type':'application/json',Origin:from},
    body:JSON.stringify({action,schoolId:id(1),command})});
  const summary={...interventionScope,op:'generate',task:'summary',requestId:id(9988)};
  for(const path of ['config.js','school','teacher?actor=11','ai-gateway.mjs','ai25.mjs','ai-commands.mjs'])
    assert.equal((await fetch(url+path)).status,404);
  assert.equal((await post('teacher',summary,'https://unrelated.invalid')).status,403);
  assert.equal((await post('teacher',{...summary,assignmentId:id(202)})).status,400);
  assert.equal((await post('teacher',{...summary,task:'publish'})).status,400);
  assert.equal((await post('teacher',summary,origin,'createClassroom')).status,400);
  assert.equal((await post('student',summary)).status,400);
  assert.equal((await post('student',{op:'drafts'})).status,400);
  assert.equal((await post('teacher',{...summary,extra:'a'.repeat(16384)})).status,413);

  const inbox=async()=> (await (await post('student',{op:'inbox'},origin,'intervention')).json()).data.plans;
  const before=await inbox();
  assert.equal(before.length,2);
  const {planId}=before.find(p=>!p.result);
  assert.equal((await post('student',{op:'generate',task:'explanation',planId,requestId:id(9989)})).status,403);

  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname]);});
  let lost;
  await page.route('**/*',async route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==origin){
      errors.push('External request blocked');
      return route.abort();
    }
    if(request.method()==='POST'){
      const {action,command}=request.postDataJSON();
      requests.push({path:new URL(request.url()).pathname,action,command});
      if(command.task==='author'&&!lost){
        // Commit a real draft through the simulated provider, then drop the
        // response. Retrying must recover the same draft without a second fee.
        const committed=await route.fetch();
        if(!committed.ok())return route.fulfill({response:committed});
        lost=(await committed.json()).data;
        return route.abort('failed');
      }
    }
    return route.continue();
  });
  page.setDefaultTimeout(12000);
  const ai=name=>page.getByTestId('ai-'+name);
  const work=name=>page.getByTestId('work-'+name);
  const generated=()=>requests.filter(r=>r.command.op==='generate');
  function awaitReply(op,task){
    return page.waitForResponse(r=>{
      if(r.request().method()!=='POST')return false;
      const {action,command}=r.request().postDataJSON();
      return action==='assistant'&&command.op===op&&command.task===task;
    }).then(async r=>{
      assert.equal(r.status(),200);
      return (await r.json()).data;
    });
  }
  async function ask(task,button=ai(task)){
    const reply=awaitReply('generate',task);
    await button.press('Enter');
    const result=await reply;
    assert.equal(result.task,task);
    assert.equal(result.simulated,true);
    assert.match(result.text,/[Ա-Ֆա-ֆ]/u);
    assert.doesNotMatch(result.text,/Լիլիթ|Ավետիսյան|00000000-/u);
    if(task==='author')await expect(ai('text')).toHaveValue(result.text);
    else await expect(ai('response').getByText(result.text,{exact:true})).toBeVisible();
    return result;
  }
  async function layout(){
    for(const [width,font] of [[320,32],[1280,32],[1280,16],[390,16]]){
      await page.setViewportSize({width,height:840});
      const dimensions=await page.evaluate(async size=>{
        document.documentElement.style.fontSize=size+'px';
        await document.fonts.ready;
        const clipped=[...document.querySelectorAll('.ai-panel :is(button,label,p,strong,.ai-response)')]
          .filter(node=>node.clientWidth&&node.scrollWidth>node.clientWidth+1)
          .map(node=>node.dataset.testid??node.tagName);
        return [document.documentElement.scrollWidth,getComputedStyle(document.documentElement).fontSize,clipped];
      },font);
      assert.deepEqual(dimensions,[width,font+'px',[]]);
    }
  }

  const response=await page.goto(url);
  assert.equal(response.headers()['cache-control'],'no-store');
  await expect(page).toHaveURL(url+'teacher');
  await expect(page.getByRole('heading',{level:1,name:/ԱԲ օգնականի փորձարկում/})).toBeVisible();
  await expect(work('board')).toBeVisible();
  await expect(ai('summary')).toBeVisible();
  assert.deepEqual(generated(),[]);
  await ask('summary');
  await ask('remediation',ai('remediation').first());
  await layout();
  await ai('author').click();
  await expect(ai('retry')).toBeVisible();
  assert.ok(lost?.draft?.id);
  const author=await ask('author',ai('retry'));
  assert.deepEqual(author,lost);
  const attempts=generated().filter(r=>r.command.task==='author');
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0],attempts[1]);
  await expect(ai('draft')).toHaveCount(1);
  await expect(ai('text')).toHaveValue(author.draft.text);
  await ai('keep').click();
  await expect(ai('reason')).toBeFocused();
  await layout();
  const revision='Համեմատեք հավասար հայտարարներով երկու կոտորակ։ Բացատրեք ձեր ընտրությունը։';
  await ai('text').fill(revision);
  await ai('reason').fill('Հստակեցրել եմ աշխատանքը։');
  await ai('keep').click();
  await expect(ai('text')).toBeFocused();
  assert.ok(!requests.some(r=>r.command.op==='review'));
  const edited=awaitReply('review');
  await ai('edit').click();
  const changed=(await edited).draft;
  assert.equal(changed.status,'pending');
  assert.equal(changed.original,author.draft.original);
  assert.equal(changed.text,revision);
  await ai('reason').fill('Ստուգել եմ սևագիրը։');
  const kept=awaitReply('review');
  await ai('keep').click();
  assert.equal((await kept).draft.status,'kept');
  await page.reload();
  const list=awaitReply('drafts');
  await ai('drafts').click();
  assert.deepEqual((await list).drafts.map(d=>[d.id,d.text,d.status]),[[changed.id,revision,'kept']]);
  await expect(ai('draft')).toContainText(revision);
  await expect(ai('draft').getByRole('button')).toHaveCount(0);
  assert.deepEqual(await inbox(),before);

  // The completed example permits feedback. The pending one does not.
  await work('board').locator('.year-row').filter({hasText:'Հաջորդ վարժանք'}).getByTestId('work-details').click();
  await expect(work('preview')).toBeVisible();
  await expect(ai('feedback')).toHaveCount(0);
  await work('return').click();
  await work('board').locator('.year-row').filter({hasText:'Կոտորակների կրկնություն'}).getByTestId('work-details').click();
  await ask('feedback');
  await expect(work('preview')).toContainText('1 / 2');
  await layout();
  await page.getByRole('link',{name:'Աշակերտ',exact:true}).click();
  await expect(page).toHaveURL(url+'student');
  await expect(work('inbox')).toBeVisible();
  await expect(ai('author')).toHaveCount(0);
  await expect(ai('feedback')).toHaveCount(0);
  await expect(ai('explanation')).toHaveCount(1);
  await expect(ai('hint')).toHaveCount(1);
  await expect(work('inbox')).not.toContainText(revision);
  const explanation=await ask('explanation');
  const hint=await ask('hint');
  assert.notEqual(hint.text,explanation.text);
  await layout();
  await work('open').click();
  await expect(work('worksheet')).toBeVisible();
  await expect(ai('panel')).toHaveCount(0);
  await expect(ai('hint')).toHaveCount(0);
  await expect(ai('explanation')).toHaveCount(0);
  assert.deepEqual(await inbox(),before);
  assert.deepEqual(generated().map(r=>[r.path,r.command.task]),[
    ['/teacher','summary'],['/teacher','remediation'],['/teacher','author'],['/teacher','author'],
    ['/teacher','feedback'],['/student','explanation'],['/student','hint']
  ]);
  assert.ok(requests.filter(r=>r.action==='intervention').every(r=>['board','inbox','open'].includes(r.command.op)));
  // Submitting work is the student's separate, explicit action. Assistance
  // becomes available at the receipt without changing the recorded result.
  await work('number-'+id(4011)).fill('1');
  await work('number-'+id(4012)).fill('3');
  await work('submit').click();
  await expect(work('score')).toContainText('1 / 2');
  await expect(ai('hint')).toBeVisible();
  await expect(ai('explanation')).toBeVisible();
  assert.equal(generated().length,7);
  const submitted=await inbox();
  await ask('explanation');
  assert.equal(generated().at(-1).command.planId,planId);
  await expect(work('score')).toContainText('1 / 2');
  assert.deepEqual(await inbox(),submitted);
  assert.deepEqual(errors,[]);
});
