import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {chromium,expect} from '@playwright/test';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {interventionScope} from '../fixtures/interventions.mjs';

test('the disposable preview carries one manual assessment through teacher approval, assignment, student work and review',async t=>{
  const server=spawn(process.execPath,['scripts/preview-teacher-interventions.mjs'],{stdio:['ignore','pipe','inherit']});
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
    once(stdout,'line',{signal:AbortSignal.timeout(45000)}),
    stopped.then(()=>{throw Error('The intervention demo exited before startup');}),
  ]);
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);
  const origin=new URL(url).origin;
  const post=(role,command,from=origin,changes={})=>fetch(url+role,{method:'POST',
    headers:{'Content-Type':'application/json',Origin:from},
    body:JSON.stringify({action:'intervention',schoolId:id(1),command,...changes})});
  const board={op:'board',...interventionScope};
  for(const path of ['config.js','school','teacher?actor=11','year-admin.mjs','interventions.sql']){
    assert.equal((await fetch(url+path)).status,404);
  }
  assert.equal((await post('teacher',board,'https://unrelated.invalid')).status,403);
  assert.equal((await post('teacher',{...board,assignmentId:id(202)})).status,400);
  assert.equal((await post('teacher',board,origin,{schoolId:id(2)})).status,400);
  assert.equal((await post('teacher',board,origin,{action:'createClassroom'})).status,400);
  assert.equal((await post('student',board)).status,400);
  assert.equal((await post('teacher',{op:'inbox'})).status,400);
  assert.equal((await post('teacher',{...board,extra:'a'.repeat(16384)})).status,413);

  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)errors.push([response.status(),new URL(response.url()).pathname]);});
  let dropped=false;
  await page.route('**/*',async route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==origin){
      errors.push('External request blocked');
      return route.abort();
    }
    if(request.method()==='POST'){
      const {command}=request.postDataJSON();
      requests.push([new URL(request.url()).pathname,command]);
      // Let the server commit, then lose just the first acknowledgement.
      // The learner must be able to recover the result without a new attempt.
      if(command.op==='submit'&&!dropped){
        const result=await route.fetch();
        dropped=result.ok();
        if(!dropped)return route.fulfill({response:result});
        return route.abort('failed');
      }
    }
    return route.continue();
  });
  page.setDefaultTimeout(10000);
  const ctl=name=>page.getByTestId('work-'+name);
  const switchTo=label=>page.getByRole('link',{name:label,exact:true}).click();
  const plans=async()=> (await (await post('student',{op:'inbox'})).json()).data.plans;
  async function layout(){
    for(const [width,font] of [[320,32],[1280,32],[1280,16],[390,16]]){
      await page.setViewportSize({width,height:840});
      const dimensions=await page.evaluate(async size=>{
        document.documentElement.style.fontSize=size+'px';
        await document.fonts.ready;
        return [document.documentElement.scrollWidth,getComputedStyle(document.documentElement).fontSize];
      },font);
      assert.deepEqual(dimensions,[width,font+'px']);
    }
  }

  const response=await page.goto(url);
  assert.equal(response.headers()['cache-control'],'no-store');
  await expect(page).toHaveURL(url+'teacher');
  await expect(page.getByRole('heading',{level:1,name:/Փորձնական տվյալներ/})).toBeVisible();
  await expect(ctl('board')).toBeVisible();
  await layout();
  const title='Կոտորակների համեմատում';
  await ctl('build').press('Enter');
  await expect(ctl('kind')).toHaveValue('assessment');
  await ctl('title').fill(title);
  const numeric=id(4011),choice=id(4013),learner=id(2501);
  await ctl('learner-'+learner).check();
  await ctl('item-'+numeric).check();
  await ctl('item-'+choice).check();
  await layout();
  await ctl('save').click();
  await expect(ctl('approve')).toBeVisible();
  assert.deepEqual(await plans(),[]);
  await ctl('approve').click();
  await expect(ctl('assign')).toBeVisible();
  assert.deepEqual(await plans(),[]);
  await ctl('assign').click();
  await expect.poll(async()=>(await plans()).length).toBe(1);

  await switchTo('Աշակերտ');
  await expect(page).toHaveURL(url+'student');
  await expect(ctl('inbox')).toContainText(title);
  await expect(ctl('build')).toHaveCount(0);
  await ctl('open').press('Enter');
  await ctl('answer-'+numeric).getByRole('textbox').fill('1');
  await ctl('answer-'+choice).getByRole('radio',{name:/2\/5/}).check();
  await layout();
  await ctl('submit').click();
  await expect(ctl('retry')).toBeVisible();
  assert.equal(dropped,true);
  assert.equal((await plans())[0].result.correct,1);
  await ctl('retry').press('Enter');
  await expect(ctl('score')).toContainText('1 / 2');
  const [submitted]=await plans();
  assert.deepEqual([submitted.result.correct,submitted.result.total],[1,2]);
  await page.reload();
  await expect(ctl('inbox')).toContainText(title);
  await expect(ctl('submit')).toHaveCount(0);

  await switchTo('Ուսուցիչ');
  await expect(ctl('board')).toContainText(title);
  await ctl('details').click();
  await expect(ctl('preview')).toContainText('Լիլիթ Ավետիսյան');
  await expect(ctl('preview')).toContainText('1 / 2');
  await expect(ctl('reassess')).toBeVisible();
  await layout();
  const [{results}]=(await (await post('teacher',board)).json()).data.plans;
  assert.deepEqual(results.map(row=>[row.learnerId,row.correct,row.total]),[[learner,1,2]]);
  assert.deepEqual(requests.filter(([,cmd])=>['save','approve','assign','submit'].includes(cmd.op))
    .map(([path,cmd])=>[path,cmd.op]),
    [['/teacher','save'],['/teacher','approve'],['/teacher','assign'],['/student','submit'],['/student','submit']]);
  const submissions=requests.filter(([,cmd])=>cmd.op==='submit');
  assert.deepEqual(submissions[0],submissions[1]);
  assert.deepEqual(errors,[]);
});
