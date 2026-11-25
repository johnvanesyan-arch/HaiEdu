import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium,expect} from '@playwright/test';
import {guardStagingBrowser} from '../../scripts/local-staging-browser-network.mjs';
import {delayDashboardResponse} from '../../scripts/local-staging-delayed-response.mjs';

async function setup(t,handler,{drainTimeoutMs=10000,staticAssetPaths=null}={}) {
  const server=createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:'block'});
  const guard=await guardStagingBrowser(context,{frontendOrigin:origin,backendOrigin:origin},{drainTimeoutMs,staticAssetPaths});
  const page=await context.newPage();await page.goto(origin);
  return {browser,page,guard,origin};
}

test('delayed-dashboard control lets activity through and holds the actual dashboard body unchanged',{timeout:10000},async t=>{
  const {page,origin}=await setup(t,(req,res)=>{
    if(req.url!=='/functions/v1/get-teacher-workspace'){res.end('<html>Local dashboard control</html>');return;}
    let body='';req.on('data',bytes=>body+=bytes);req.on('end',()=>{
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({received:JSON.parse(body)}));
    });
  });
  const delayed=await delayDashboardResponse(page,origin+'/functions/v1/get-teacher-workspace');
  try {
    await page.evaluate(()=>{window.activityDone=false;window.activityRead=fetch('/functions/v1/get-teacher-workspace',{
      method:'POST',body:JSON.stringify({activity:true})
    }).then(r=>r.json()).then(value=>{window.activityDone=true;return value;});});
    await expect.poll(async()=>delayed.status!==null||await page.evaluate(()=>window.activityDone),{timeout:3000}).toBe(true);
    assert.equal(delayed.status,null,'activity must not satisfy the delayed-dashboard control');
    assert.deepEqual(await page.evaluate(()=>window.activityRead),{received:{activity:true}});
    await page.evaluate(()=>{window.delivered=false;window.delayedDashboard=fetch('/functions/v1/get-teacher-workspace',{
      method:'POST',body:JSON.stringify({recent:[]})
    }).then(r=>r.json()).then(value=>{window.delivered=true;return value;});});
    const deadline=Date.now()+3000;
    while(delayed.status===null&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));
    assert.equal(delayed.status,200);
    assert.equal(await page.evaluate(()=>window.delivered),false);
    await delayed.finish();
    assert.deepEqual(await page.evaluate(()=>window.delayedDashboard),{received:{recent:[]}});
  }catch(error){
    try{await delayed.dispose();}catch(cleanup){throw new AggregateError([error,cleanup],'Delayed dashboard control and cleanup failed');}
    throw error;
  }
  await delayed.dispose();
});

test('a failed delayed response stays a bounded failed control and its route is removed',async t=>{
  let started;const ready=new Promise(resolve=>started=resolve);
  const {page,origin}=await setup(t,(req,res)=>{
    if(req.url==='/functions/v1/get-teacher-workspace'){started();req.socket.destroy();return;}
    res.end('<html>Local dashboard control</html>');
  });
  const delayed=await delayDashboardResponse(page,origin+'/functions/v1/get-teacher-workspace',{timeoutMs:1000});
  await page.evaluate(()=>{void fetch('/functions/v1/get-teacher-workspace',{method:'POST',body:'{}'}).catch(()=>{});});
  await ready;
  await assert.rejects(delayed.finish(),/delayed_dashboard_response_(delivery_failed|timeout)/);
  await assert.rejects(delayed.dispose(),/delayed_dashboard_response_delivery_failed/);
  assert.equal(await page.evaluate(()=>fetch('/after-cleanup').then(r=>r.status)),200);
});

test('shutdown waits for an in-flight real response and refuses new requests without removing the guard',async t=>{
  let release,started;const ready=new Promise(r=>started=r);let late=0;
  const {page,guard,browser}=await setup(t,(req,res)=>{
    if(req.url==='/slow'){release=()=>res.end('finished');started();return;}
    if(req.url==='/late')late++;
    res.end('<html><body>Local network regression</body></html>');
  });
  await page.evaluate(()=>{window.slow=fetch('/slow').then(r=>r.text());});await ready;
  let drained=false;const pending=guard.drain().then(()=>{drained=true;});
  const lateResult=await page.evaluate(()=>fetch('/late').then(()=>true,()=>false));
  assert.equal(lateResult,false);assert.equal(late,0);assert.equal(drained,false);
  release();await pending;assert.equal(await page.evaluate(()=>window.slow),'finished');
  await browser.close();assert.equal(drained,true);
});

test('a route transport failure remains a failed journey instead of an unhandled shutdown rejection',async t=>{
  const {page,guard}=await setup(t,(req,res)=>req.url==='/broken'?req.socket.destroy():res.end('<html>Local</html>'));
  await page.evaluate(()=>fetch('/broken').catch(()=>null));
  await assert.rejects(guard.drain(),/owned_browser_transport_errors/);
});

test('redirects and foreign destinations remain blocked and fail the journey',async t=>{
  let escaped=0;
  const {page,guard}=await setup(t,(req,res)=>{
    if(req.url==='/redirect'){res.writeHead(302,{Location:'/escaped'});res.end();return;}
    if(req.url==='/escaped')escaped++;
    res.end('<html>Local</html>');
  });
  await page.evaluate(async()=>{
    await fetch('/redirect').catch(()=>null);
    await fetch('https://example.invalid/never-contact').catch(()=>null);
  });
  assert.equal(escaped,0);
  await assert.rejects(guard.drain(),/unexpected_browser_network_destination/);
  assert.deepEqual(guard.blocked,['http-redirect','outside-owned-origins']);
});

test('a request that never settles cannot produce a successful shutdown',async t=>{
  let started;const ready=new Promise(r=>started=r);
  const {page,guard}=await setup(t,(req,res)=>{
    if(req.url==='/stuck'){started();return;}
    res.end('<html>Local</html>');
  },{drainTimeoutMs:300});
  await page.evaluate(()=>{void fetch('/stuck').catch(()=>{});});await ready;
  await assert.rejects(guard.drain(),/owned_browser_(drain_timeout|transport_errors)/);
});

test('a forbidden request arriving after drain still fails final verification',async t=>{
  const {page,guard,browser}=await setup(t,(_req,res)=>res.end('<html>Local</html>'));
  await guard.drain();
  await page.evaluate(()=>fetch('https://example.invalid/late').catch(()=>{}));
  await browser.close();
  assert.throws(()=>guard.verify(),/unexpected_browser_network_destination/);
});

test('route diagnostics distinguish fetch and fulfillment failures without exposing private details',async()=>{
  for(const stage of ['fetch','fulfill'])for(const [message,reason]of [
    ['route.fetch: Timeout 15000ms exceeded','timeout'],
    ['Target page, context or browser has been closed','context-closed'],
    ['net::ERR_ABORTED','aborted'],
    ['socket hang up ECONNRESET','connection-failed'],
    ['unknown private provider problem','other']
  ]) {
    let handler;const context={routeWebSocket:async()=>{},route:async(_pattern,callback)=>{handler=callback;}};
    const guard=await guardStagingBrowser(context,{frontendOrigin:'http://127.0.0.1:48001',backendOrigin:'http://127.0.0.1:48002'});
    const secret='do-not-print-local-secret@example.invalid';
    const failure=()=>{throw Error(message+' '+secret+' Authorization: Bearer '+secret);};
    const response={status:()=>200};let aborts=0;
    const route={request:()=>({url:()=>`http://127.0.0.1:48002/functions/v1/${secret}?token=${secret}`,resourceType:()=> 'fetch'}),
      fetch:async()=>stage==='fetch'?failure():response,fulfill:async()=>stage==='fulfill'?failure():undefined,abort:async()=>{aborts++;}};
    await handler(route);
    await assert.rejects(guard.drain(),error=>{
      const prefix='owned_browser_transport_errors ';
      const details=JSON.parse(error.message.slice(prefix.length).split('\n')[0]);
      assert.deepEqual(details,{count:1,first:[{stage,origin:'backend',endpoint:'functions',resourceType:'fetch',reason}]});
      assert.equal(error.message.includes(secret),false);
      assert.equal(error.message.includes('Authorization'),false);
      return true;
    });
    assert.equal(aborts,1,'the failed route is still aborted');
    assert.throws(()=>guard.verify(),/owned_browser_transport_errors/,'failure remains after drain');
  }
});

test('route failure details are bounded while the complete failure count is retained',async()=>{
  let handler;const context={routeWebSocket:async()=>{},route:async(_pattern,callback)=>{handler=callback;}};
  const guard=await guardStagingBrowser(context,{frontendOrigin:'http://127.0.0.1:48001',backendOrigin:'http://127.0.0.1:48002'});
  for(let index=0;index<12;index++)await handler({
    request:()=>({url:()=> 'http://127.0.0.1:48001/owned-static-file',resourceType:()=> 'private-unrecognized-resource-type'}),
    fetch:async()=>{throw Error('unclassified-private-error');},abort:async()=>{}
  });
  await assert.rejects(guard.drain(),error=>{
    const details=JSON.parse(error.message.slice('owned_browser_transport_errors '.length).split('\n')[0]);
    assert.equal(details.count,12);assert.equal(details.first.length,8);
    assert.ok(details.first.every(item=>item.resourceType==='other'&&item.endpoint==='other'&&item.origin==='frontend'));
    assert.equal(error.message.includes('unclassified-private-error'),false);
    return true;
  });
});

test('a real failed frontend script retains only its public manifest identity and timing',async t=>{
  const asset='/_assets/known-public-ABC123.js',secret='private-query-and-error';
  const {page,guard,origin}=await setup(t,(req,res)=>{
    if(req.url.startsWith(asset)){req.socket.destroy();return;}
    res.end('<html>Local</html>');
  },{staticAssetPaths:[asset]});
  await page.addScriptTag({url:origin+asset+'?token='+secret}).catch(()=>{});
  await assert.rejects(guard.drain(),error=>{
    const detail=JSON.parse(error.message.slice('owned_browser_transport_errors '.length).split('\n')[0]).first[0];
    assert.equal(detail.staticAsset,asset);assert.equal(detail.origin,'frontend');assert.equal(detail.resourceType,'script');
    assert.ok(Number.isInteger(detail.requestId)&&detail.requestId>0);
    assert.ok(Number.isFinite(Date.parse(detail.startedAt))&&Number.isFinite(Date.parse(detail.failedAt)));
    assert.ok(detail.durationMs>=0);assert.equal(typeof detail.duringDrain,'boolean');
    assert.equal(error.message.includes(secret),false);assert.equal(error.message.includes(origin),false);
    return true;
  });
});

test('drain-time diagnostics redact unknown paths, queries and error text without suppressing failure',async()=>{
  let handler,rejectFetch,started;
  const ready=new Promise(resolve=>started=resolve);
  const context={routeWebSocket:async()=>{},route:async(_pattern,callback)=>{handler=callback;}};
  const target={frontendOrigin:'http://127.0.0.1:48001',backendOrigin:'http://127.0.0.1:48002'};
  const guard=await guardStagingBrowser(context,target,{staticAssetPaths:['/_assets/public-ABC.js']});
  const secret='private-address@example.invalid';
  const pending=handler({request:()=>({url:()=>target.frontendOrigin+'/'+secret+'.js?token='+secret,resourceType:()=> 'script'}),
    fetch:()=>new Promise((_,reject)=>{rejectFetch=reject;started();}),abort:async()=>{}});
  await ready;const drained=guard.drain();rejectFetch(Error('ECONNRESET Authorization: Bearer '+secret));await pending;
  await assert.rejects(drained,error=>{
    const detail=JSON.parse(error.message.slice('owned_browser_transport_errors '.length).split('\n')[0]).first[0];
    assert.equal(detail.staticAsset,'unlisted');assert.equal(detail.duringDrain,true);
    assert.equal(detail.reason,'connection-failed');assert.ok(detail.pendingAtFailure>=1);
    assert.equal(error.message.includes(secret),false);assert.equal(error.message.includes('Authorization'),false);
    return true;
  });
  assert.throws(()=>guard.verify(),/owned_browser_transport_errors/);
  for(const path of ['https://example.invalid/file.js','/_assets/../private.js','/_assets/private@example.invalid','/_assets/file.js?secret=1'])
    await assert.rejects(guardStagingBrowser(context,target,{staticAssetPaths:[path]}),/invalid_public_static_asset_paths/);
});
