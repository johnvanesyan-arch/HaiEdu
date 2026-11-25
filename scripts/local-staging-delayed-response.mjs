// Delay one real dashboard response, not another read sharing its endpoint.
// The response is never replaced, and every fetch/delivery failure still fails.
export async function delayDashboardResponse(page,pattern,{timeoutMs=15000}={}) {
  let release,settle,captured=false,status=null,failure=null;
  const held=new Promise(resolve=>release=resolve),completed=new Promise(resolve=>settle=resolve);
  const handler=async route=>{
    const request=route.request();
    let activity=false;try{activity=request.postDataJSON()?.activity===true;}catch{}
    if(captured||request.method()!=='POST'||activity)return route.fallback();
    captured=true;
    try {
      const response=await route.fetch({maxRedirects:0,timeout:timeoutMs});status=response.status();
      await held;await route.fulfill({response});
    }catch{failure=Error('delayed_dashboard_response_delivery_failed');await route.abort('failed').catch(()=>{});}
    finally{settle();}
  };
  await page.route(pattern,handler);
  async function wait() {
    let timer;
    try {
      await Promise.race([completed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('delayed_dashboard_response_timeout')),timeoutMs);})]);
      if(failure)throw failure;
    }finally{clearTimeout(timer);}
  }
  return {
    get status(){return status;},
    async finish(){release();if(!captured)throw Error('delayed_dashboard_response_not_captured');await wait();},
    async dispose(){release();await page.unroute(pattern,handler);if(captured)await wait();}
  };
}
