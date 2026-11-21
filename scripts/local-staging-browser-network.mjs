import assert from 'node:assert/strict';
import {stagingUrl} from './staging-target.mjs';

const resourceTypes=new Set(['document','stylesheet','image','media','font','script','xhr','fetch','websocket','manifest','other']);
function transportReason(error) {
  const name=typeof error?.name==='string'?error.name:'';
  const message=typeof error?.message==='string'?error.message:'';
  if(name==='TimeoutError'||/Timeout \d+ms exceeded|timed out|ETIMEDOUT/i.test(message))return 'timeout';
  if(/Target page, context or browser has been closed|(?:page|context|browser).*closed/i.test(message))return 'context-closed';
  if(/net::ERR_ABORTED|\baborted\b|\bcancelled\b|\bcanceled\b/i.test(message))return 'aborted';
  if(/ECONNRESET|ECONNREFUSED|ENOTFOUND|socket hang up/i.test(message))return 'connection-failed';
  return 'other';
}
function requestKind(request,target) {
  let origin='unknown',endpoint='unknown';
  try {
    const url=new URL(request.url());
    origin=url.origin===target.frontendOrigin?'frontend':url.origin===target.backendOrigin?'backend':'outside';
    endpoint=url.pathname.startsWith('/functions/v1/')?'functions':url.pathname.startsWith('/auth/v1/')?'auth':url.pathname.startsWith('/rest/v1/')?'rest':url.pathname.startsWith('/storage/v1/')?'storage':'other';
  }catch{}
  const type=request.resourceType();
  return {origin,endpoint,resourceType:resourceTypes.has(type)?type:'other'};
}

// Keep the origin guard installed until the context is closed. Unrouting during
// teardown would let late browser requests escape without checking their target.
export async function guardStagingBrowser(context,target,{drainTimeoutMs=15000}={}) {
  const pending=new Set(),failures=[],blocked=[];
  let stopping=false,failureCount=0;
  const verify=()=>{
    assert.equal(failureCount,0,'owned_browser_transport_errors '+JSON.stringify({count:failureCount,first:failures}));
    assert.equal(blocked.length,0,'unexpected_browser_network_destination');
  };
  await context.routeWebSocket('**/*',socket=>{
    blocked.push('websocket-outside-journey-scope');socket.close();
  });
  await context.route('**/*',route=>{
    let stage='target-check';
    const task=(async()=>{
      try {stagingUrl(target,route.request().url());}
      catch {blocked.push('outside-owned-origins');stage='target-refusal';await route.abort('blockedbyclient');return;}
      if(stopping){await route.abort('blockedbyclient').catch(()=>{});return;}
      stage='fetch';
      const response=await route.fetch({maxRedirects:0,timeout:drainTimeoutMs});
      if(response.status()>=300&&response.status()<400) {
        blocked.push('http-redirect');stage='redirect-refusal';await route.abort('blockedbyclient');return;
      }
      stage='fulfill';
      await route.fulfill({response});
    })().catch(async error=>{
      // Do not print URLs, headers or request bodies: they may contain private
      // local credentials. Only fixed enum classifications are retained, never
      // the error text. Every transport failure still fails the entire journey.
      failureCount++;
      if(failures.length<8)failures.push({stage,...requestKind(route.request(),target),reason:transportReason(error)});
      await route.abort('failed').catch(()=>{});
    });
    pending.add(task);
    return task.finally(()=>pending.delete(task));
  });
  return {
    blocked,verify,
    async drain() {
      stopping=true;
      let timer;
      try {
        await Promise.race([
          (async()=>{while(pending.size)await Promise.all([...pending]);})(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('owned_browser_drain_timeout')),drainTimeoutMs);})
        ]);
      } finally {clearTimeout(timer);}
      verify();
    }
  };
}
