import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {chromium,expect} from '@playwright/test';

test('local learner demo opens two years of evidence and connects only the simulated student’s skills',async t=>{
  const server=spawn(process.execPath,['scripts/preview-learner-profile.mjs'],{stdio:['ignore','pipe','inherit']});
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
    once(stdout,'line',{signal:AbortSignal.timeout(30000)}),
    stopped.then(()=>{throw Error('Local learner demo exited before startup');}),
  ]);
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);
  const origin=new URL(url).origin;
  const read=(body,from=origin)=>fetch(url+'read',{method:'POST',
    headers:{'Content-Type':'application/json',Origin:from},body:JSON.stringify(body)});
  const query={action:'learnerProfile',schoolId:null,offset:0};
  for(const path of ['config.js','17','?actor=17','year-admin.mjs']){
    assert.equal((await fetch(url+path)).status,404);
  }
  assert.equal((await read(query,'https://unrelated.invalid')).status,403);
  assert.equal((await read({...query,studentId:'other'})).status,400);
  assert.equal((await read({action:'createClassroom'})).status,400);
  assert.equal((await read({...query,extra:'a'.repeat(4096)})).status,413);

  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],commands=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)errors.push([response.status(),new URL(response.url()).pathname]);});
  await page.route('**/*',route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==origin){
      errors.push('External request blocked');
      return route.abort();
    }
    if(request.method()==='POST')commands.push(request.postDataJSON());
    return route.continue();
  });
  page.setDefaultTimeout(7000);
  const ctl=name=>page.getByTestId(name);
  async function fits(){
    for(const [width,font] of [[320,32],[1280,32],[1280,16],[390,16]]){
      await page.setViewportSize({width,height:840});
      const layout=await page.evaluate(async size=>{
        document.documentElement.style.fontSize=size+'px';
        await document.fonts.ready;
        return [document.documentElement.scrollWidth,getComputedStyle(document.documentElement).fontSize];
      },font);
      assert.deepEqual(layout,[width,font+'px']);
    }
  }
  const response=await page.goto(url);
  assert.equal(response.headers()['cache-control'],'no-store');
  await expect(page.getByRole('heading',{level:1,name:/Փորձնական տվյալներ/})).toBeVisible();
  await expect(ctl('year-result-year')).toHaveCount(2);
  await ctl('year-profile').click();
  await expect(ctl('profile-event')).toHaveCount(5);
  await expect(ctl('profile-event').first()).toContainText('Բնություն');
  await expect(ctl('profile-event').last()).toContainText('Բնական թվեր');
  const details=ctl('profile-details').last();
  await details.locator('summary').press('Enter');
  await expect(details.getByText('Բաժանում',{exact:true})).toBeVisible();
  await fits();
  await ctl('profile-links').click();
  await expect(ctl('profile-link')).toHaveCount(2);
  for(const skill of ['Բաժանում','Կոտորակներ','Չափումներ']){
    await expect(ctl('year-workspace')).toContainText(skill);
  }
  await fits();
  await ctl('profile-timeline').click();
  await expect(ctl('profile-event')).toHaveCount(5);
  await ctl('profile-back').click();
  await expect(ctl('year-result-year')).toHaveCount(2);
  await expect(ctl('profile-event')).toHaveCount(0);
  await ctl('year-tools-back').click();
  await expect(ctl('year-placement')).toHaveText('7A դասարան');
  assert.deepEqual(commands.filter(c=>c.action.startsWith('learner')),[query,{...query,action:'learnerLinks'},query]);
  assert.deepEqual(errors,[]);
});
