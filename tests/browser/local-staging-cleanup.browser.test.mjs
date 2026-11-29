import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium,expect} from '@playwright/test';
import {delayDashboardResponse} from '../../scripts/local-staging-delayed-response.mjs';
import {disposeLogoutControl} from '../../scripts/local-staging-dashboard-checks.mjs';
import {guardStagingBrowser} from '../../scripts/local-staging-browser-network.mjs';

async function nativeFixture(t) {
  const server=createServer((request,response)=>{
    if(request.url==='/analytics')response.writeHead(200,{'Content-Type':'application/json'}).end('{"observed":"owned response"}');
    else response.end('<html><body>Owned cleanup control</body></html>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});
  const context=await browser.newContext({serviceWorkers:'block'});
  const guard=await guardStagingBrowser(context,{frontendOrigin:origin,backendOrigin:origin});
  const page=await context.newPage();await page.goto(origin);
  t.after(async()=>{await guard.drain();await browser.close();guard.verify();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});});
  return {context,page,origin};
}

test('delayed cleanup rejects a stalled unroute and the real native route can still be removed',{timeout:5000},async t=>{
  const {page,origin}=await nativeFixture(t);
  const stages=[],delayed=await delayDashboardResponse(page,origin+'/analytics',{timeoutMs:100,onCleanupStage:s=>stages.push(s)});
  const realUnroute=page.unroute.bind(page);
  page.unroute=()=>new Promise(()=>{});
  try {
    await assert.rejects(delayed.dispose(),{message:'delayed_dashboard_unroute_timeout'});
    assert.deepEqual(stages,['delayed-unroute-start']);
  }finally{page.unroute=realUnroute;await realUnroute(origin+'/analytics');}
  assert.deepEqual(await page.evaluate(()=>fetch('/analytics',{method:'POST'}).then(r=>r.json())),{observed:'owned response'});
});

test('a stalled companion close fails with its stage and the owned native page is subsequently closed',{timeout:5000},async t=>{
  const {context,page,origin}=await nativeFixture(t);
  const companion=await context.newPage();await companion.goto(origin);
  const stages=[];let disposed=false;
  try {
    await assert.rejects(disposeLogoutControl({dispose:async()=>{disposed=true;}},{close:()=>new Promise(()=>{})},s=>stages.push(s),{timeoutMs:100}),{message:'logout_companion_close_timeout'});
    assert.equal(disposed,true);assert.equal(companion.isClosed(),false);
    assert.deepEqual(stages,['delayed-control-dispose-start','delayed-control-dispose-end','companion-close-start','companion-close-failed']);
  }finally{await companion.close();}
  assert.equal(companion.isClosed(),true);assert.equal(await page.locator('body').innerText(),'Owned cleanup control');
});

test('cleanup preserves a disposal failure and also records a separate companion close failure',{timeout:1000},async()=>{
  const original=Error('original_delayed_failure');
  await assert.rejects(disposeLogoutControl({dispose:async()=>{throw original;}},{close:()=>new Promise(()=>{})},()=>{},{timeoutMs:25}),error=>{
    assert.ok(error instanceof AggregateError);assert.equal(error.errors[0],original);
    assert.equal(error.errors[1].message,'logout_companion_close_timeout');return true;
  });
});

test('real delayed delivery and a navigating companion clean up completely with unchanged response bytes',{timeout:10000},async t=>{
  const {context,page,origin}=await nativeFixture(t);
  const companion=await context.newPage();await companion.goto(origin);
  const stages=[],delayed=await delayDashboardResponse(page,origin+'/analytics',{onCleanupStage:s=>stages.push(s)});
  await page.evaluate(()=>{window.ownedRead=fetch('/analytics',{method:'POST'}).then(r=>r.text());});
  await expect.poll(()=>delayed.status).toBe(200);
  await companion.goto(origin+'/signed-out');
  await delayed.finish();
  assert.equal(await page.evaluate(()=>window.ownedRead),'{"observed":"owned response"}');
  await disposeLogoutControl(delayed,companion,s=>stages.push(s));
  assert.equal(companion.isClosed(),true);
  assert.deepEqual(stages,['delayed-control-dispose-start','delayed-unroute-start','delayed-unroute-end','delayed-control-dispose-end','companion-close-start','companion-close-end']);
  assert.deepEqual(await page.evaluate(()=>fetch('/analytics',{method:'POST'}).then(r=>r.json())),{observed:'owned response'});
});
