import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {chromium,expect} from '@playwright/test';
import {id} from '../fixtures/year-lifecycle-db.mjs';
import {analyticsAssignmentId} from '../fixtures/analytics24.mjs';

test('the isolated staff demo reads one teacher assignment or the school release and exports an aggregate report',async t=>{
  const server=spawn(process.execPath,['scripts/preview-advanced-analytics.mjs'],{stdio:['ignore','pipe','inherit']});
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
    stopped.then(()=>{throw Error('The local staff demo exited before startup');}),
  ]);
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);
  const origin=new URL(url).origin;
  const read=(body,from=origin,role='teacher')=>fetch(url+role+'/read',{method:'POST',
    headers:{'Content-Type':'application/json',Origin:from},body:JSON.stringify(body)});
  const index={action:'analytics',schoolId:id(1),yearId:null,offset:0};
  for(const path of ['config.js','student','teacher?actor=11','year-admin.mjs','analytics24.mjs']){
    assert.equal((await fetch(url+path)).status,404);
  }
  assert.equal((await read(index,'https://unrelated.invalid')).status,403);
  for(const body of [{...index,actorId:id(11)},{...index,schoolId:id(2)},
    {action:'learnerProfile',schoolId:null,offset:0},{action:'createClassroom',schoolId:id(1)}]){
    assert.equal((await read(body)).status,400);
  }
  assert.equal((await read({...index,extra:'a'.repeat(4096)})).status,413);
  const release={schoolId:id(1),yearId:id(31),releaseId:id(381)};
  for(const action of ['advancedAnalytics','exportAnalytics']){
    assert.equal((await read({...release,action,assignmentId:null})).status,400);
    assert.equal((await read({...release,action,assignmentId:analyticsAssignmentId},origin,'school')).status,400);
  }

  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)errors.push([response.status(),new URL(response.url()).pathname]);});
  await page.route('**/*',route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==origin){
      errors.push('External request blocked');
      return route.abort();
    }
    if(request.method()==='POST')requests.push([new URL(request.url()).pathname,request.postDataJSON()]);
    return route.continue();
  });
  page.setDefaultTimeout(10000);
  const ctl=name=>page.getByTestId(name);
  const report=ctl('analytics-report');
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
  await expect(page.getByRole('heading',{level:1,name:/Փորձնական տվյալներ/})).toBeVisible();
  for(const [path,role,assignmentId] of [['teacher','teacher',analyticsAssignmentId],['school','school_admin',null]]){
    if(path==='school')await page.getByRole('link',{name:'Դպրոցի ադմինիստրատոր'}).click();
    await expect(page).toHaveURL(url+path);
    await expect(ctl('year-tools-back')).toBeHidden();
    await ctl('year-result-year').first().click();
    const row=ctl('year-result-row').filter({hasText:assignmentId?'Մաթեմատիկա · 7B':'Մաթեմատիկա',has:ctl('year-advanced')}).first();
    await row.getByTestId('year-advanced').press('Enter');
    await expect(report).toBeVisible();
    for(const section of await report.locator('details').all()){
      if(!await section.evaluate(el=>el.open))await section.locator('summary').first().press('Enter');
      await expect(section).toHaveJSProperty('open',true);
    }
    if(!assignmentId)await expect(report).not.toContainText('Լիլիթ Ավետիսյան');
    else await expect(report.getByText(/Լիլիթ Ավետիսյան/).first()).toBeVisible();
    await layout();

    const [download]=await Promise.all([page.waitForEvent('download'),ctl('analytics-export').click()]);
    assert.equal(download.suggestedFilename(),'haiedu-analytics.json');
    const text=await readFile(await download.path(),'utf8');
    const data=JSON.parse(text);
    assert.deepEqual([data.version,data.role,data.grade,data.subject],['analytics-24-v1',role,7,'Մաթեմատիկա']);
    assert.equal(data.progress.active,assignmentId?10:11);
    assert.ok(data.coverage);
    assert.doesNotMatch(text,/Լիլիթ Ավետիսյան|learnerId|groupId|00000000-0000-4000-8000-/);
    const query={...release,assignmentId};
    assert.deepEqual(requests.filter(([route,body])=>route==='/'+path+'/read'&&
      ['advancedAnalytics','exportAnalytics'].includes(body.action)),
      ['advancedAnalytics','exportAnalytics'].map(action=>['/'+path+'/read',{...query,action}]));
    await ctl('analytics-back').click();
    await expect(report).toHaveCount(0);
    await expect(row.getByTestId('year-advanced')).toBeFocused();
  }
  assert.deepEqual(errors,[]);
});
