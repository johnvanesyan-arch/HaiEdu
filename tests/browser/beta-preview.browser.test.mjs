// The actor picker exists only on the in-memory simulation server.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {chromium,expect} from '@playwright/test';

async function start(t,national=false){
  const server=spawn(process.execPath,['scripts/preview-institutional-beta.mjs',...(national?['--national']:[])],{stdio:['ignore','pipe','inherit']});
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
    stopped.then(()=>{throw Error('Local demo exited before startup');}),
  ]);
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url);
  const origin=new URL(url).origin;
  assert.equal((await fetch(url+'config.js')).status,404);
  assert.equal((await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:850},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)errors.push([response.status(),new URL(response.url()).pathname]);});
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    errors.push('External request blocked');
    return route.abort();
  });
  const ctl=name=>page.getByTestId('beta-'+name);
  const actor=async n=>{
    await page.selectOption('#actor','/'+n);
    await page.waitForURL(origin+'/'+n);
    await expect(ctl('tools')).toHaveCount(1);
  };
  page.setDefaultTimeout(7000);
  await page.goto(url);
  return {page,actor,ctl,errors};
}
test('local beta demo shares only escalated work and keeps school reviews between simulated visits',async t=>{
  const {page,actor,ctl,errors}=await start(t);
  await ctl('configuration').click();
  await expect(ctl('route')).toHaveCount(2);
  await expect(ctl('review')).toBeDisabled();
  await ctl('check').check();
  await ctl('review').click();
  await expect(ctl('tools')).toContainText('Ստուգումը հաստատված է');
  await ctl('back').click();
  await ctl('support').click();
  await expect(ctl('ticket')).toHaveCount(1);
  await expect(ctl('ticket')).toContainText('Հաշվի մուտք');

  await actor(10);
  await expect(ctl('configuration')).toHaveCount(0);
  await ctl('support').click();
  await expect(ctl('school')).toHaveCount(1);
  await expect(ctl('school')).toContainText('TWO');
  await ctl('school').click();
  await expect(ctl('ticket')).toContainText('Ծառայության խափանում');
  await ctl('claim').click();
  await ctl('solution').selectOption('restored');
  await ctl('resolve').click();
  await expect(ctl('ticket')).toContainText('Սպասում է դպրոցի հաստատմանը');

  await actor(12);
  await ctl('configuration').click();
  await expect(ctl('tools')).toContainText('Ինչ է մնացել անել');
  await expect(ctl('review')).toHaveCount(0);
  await ctl('back').click();
  await ctl('support').click();
  await ctl('close').click();
  await expect(ctl('ticket')).toContainText('Փակված է');

  await actor(11);
  await ctl('configuration').click();
  await expect(ctl('tools')).toContainText('Ստուգումը հաստատված է');
  await ctl('back').click();
  await ctl('support').click();
  await ctl('escalate').click();
  await expect(ctl('ticket')).toContainText('Փոխանցված է հարթակի թիմին');
  await actor(10);
  await ctl('support').click();
  await expect(ctl('school')).toHaveCount(1);
  await expect(ctl('school')).toContainText('ONE');
  await ctl('school').click();
  await expect(ctl('ticket')).toContainText('Հաշվի մուտք');
  assert.deepEqual(errors,[]);
});

test('national rehearsal shares one frozen report across master, regional and national visits',async t=>{
  const {page,actor,errors}=await start(t,true);
  const tool=key=>page.getByTestId('national-'+key);
  const year=new Date(Date.now()-100*86400000).getUTCFullYear();
  const report=async()=>{
    await tool('open').click();
    await tool('report').click();
    await tool('year').fill(String(year));
    await tool('view').click();
  };
  await report();
  await tool('publishSnapshot').click();
  await tool('confirm').click();
  await expect(tool('report-result')).toContainText('55%');
  await actor(11);
  await report();
  await expect(tool('report-result')).toContainText('60%');
  await expect(tool('scope').locator('option')).toHaveCount(1);
  await expect(tool('delegates')).toHaveCount(0);
  await actor(12);
  await report();
  await expect(tool('report-result')).toContainText('55%');
  await expect(tool('scope').locator('option')).toHaveCount(3);
  await expect(tool('delegates')).toHaveCount(0);
  await tool('operations').click();
  await expect(tool('drill')).toHaveCount(0);
  await expect(tool('acknowledge')).toHaveCount(2);
  assert.deepEqual(errors,[]);
});
