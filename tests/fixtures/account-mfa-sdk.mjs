// Actual pinned SDK, controlled loopback browser routes only. Credentials,
// actors, factors and JWTs are synthetic. No Auth/provider server is contacted.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
export const ORIGIN='https://mfa-sdk.test',BACKEND='https://backend.mfa-sdk.test';
export const id=n=>'7a000000-0000-4000-8000-'+String(n).padStart(12,'0');
export const FACTOR=id(100),CHALLENGE=id(101),ENROLLED_FACTOR=id(102),BACKUP_FACTOR=id(103);
const encoded=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const token=(actor,sid,aal)=>encoded({alg:'HS256',typ:'JWT'})+'.'+encoded({sub:actor,session_id:sid,aal,amr:[{method:aal==='aal2'?'totp':'password',timestamp:1730000000}],exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated',role:'authenticated'})+'.synthetic-signature';
export function sessions(){
 const user=actor=>({id:actor,aud:'authenticated',role:'authenticated',email:actor===id(1)?'a@example.invalid':'b@example.invalid',created_at:'2026-12-12T00:00:00Z',factors:[{id:FACTOR,factor_type:'totp',status:'verified',friendly_name:'Synthetic factor'}]});
 const make=(actor,sid,aal,label)=>({access_token:token(actor,sid,aal),refresh_token:'synthetic-refresh-'+label,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:user(actor)});
 return{A1:make(id(1),id(11),'aal1','A1'),A2:make(id(1),id(11),'aal2','A2'),Anew:make(id(1),id(12),'aal1','Anew'),B:make(id(2),id(21),'aal1','B')};
}
export async function sdkSource({legacy=false,compiled=false}={}){
 if(compiled){assert.equal(legacy,false);const bytes=await readFile('dist-web/asset-manifest.json'),manifest=JSON.parse(bytes),entry=manifest.entries['supabase-browser.bundle.mjs'];assert.ok(typeof entry==='string'&&entry.startsWith('/_assets/')&&!entry.includes('..'));const body=await readFile(path.join('dist-web',entry));const sha256=createHash('sha256').update(body).digest('hex');assert.equal(sha256,manifest.assets[entry.slice(1)].sha256);return{body,path:'dist-web'+entry,sha256,compiled:true,entry,manifest,manifestSha256:createHash('sha256').update(bytes).digest('hex')};}
 if(!legacy){const body=await readFile('web/supabase-browser.bundle.mjs');return{body,path:'web/supabase-browser.bundle.mjs',sha256:createHash('sha256').update(body).digest('hex')};}
 const dir='/workspace/work/sprint-18/mfa-account-isolation/evidence',manifest=JSON.parse(await readFile(dir+'/baseline-manifest.json','utf8'));const sha256=manifest.files['web/supabase-browser.bundle.mjs'];const body=await readFile(path.join(dir,'blobs',sha256));assert.equal(createHash('sha256').update(body).digest('hex'),sha256);return{body,path:'retained-before-sdk',sha256};
}
export async function fixture(browser,t,{legacy=false,compiled=process.env.MFA_SDK_COMPILED==='1',unsupported=false,customStorage=false,initialSession='A1',verifyReply='A2',enrollmentStatus='unverified',omitEnrollment=false,bridge=false}={}){
 const source=await sdkSource({legacy,compiled}),values=sessions(),context=await browser.newContext({serviceWorkers:'block'});
 const calls=[],unexpected=[],holds=[],failures=[],errors=[],servedFiles=new Map();let enrolled=false,removedExisting=false,enrollmentNumber=0;const dynamicFactors=[];if(bridge)for(const value of Object.values(values))if(value.user.id===values.A1.user.id)value.user.factors=[];t.after(async()=>{for(const h of holds)h.release?.();for(const p of context.pages())await p.evaluate(()=>{window.__releaseNotify?.();window.__scope?.dispose?.();}).catch(()=>{});await context.close();});
 const headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Expose-Headers':'*'};
 function tag(jwt){return Object.entries(values).find(([,s])=>s.access_token===jwt)?.[0]??(jwt?'unknown':'none');}
 await context.addInitScript(({unsupported})=>{
  if(unsupported)Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
  const add=window.addEventListener,remove=window.removeEventListener;window.__mfaVisibility=new Set();
  window.addEventListener=function(type,callback,...args){if(type==='visibilitychange')window.__mfaVisibility.add(callback);return add.call(this,type,callback,...args);};
  window.removeEventListener=function(type,callback,...args){if(type==='visibilitychange')window.__mfaVisibility.delete(callback);return remove.call(this,type,callback,...args);};
  const RealBroadcast=window.BroadcastChannel;window.__mfaBroadcasts=[];window.__mfaActiveChannels=new Set();
  window.BroadcastChannel=class extends RealBroadcast{constructor(...args){super(...args);window.__mfaActiveChannels.add(this);}close(){window.__mfaActiveChannels.delete(this);return super.close();}postMessage(value){window.__mfaBroadcasts.push({event:value?.event,actor:value?.session?.user?.id??null,token:value?.session?.access_token??null});return super.postMessage(value);}};
 },{unsupported});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===ORIGIN&&url.pathname==='/probe')return route.fulfill({contentType:'text/html',body:'<!doctype html><main>Actual SDK controlled MFA fixture</main>'});
  if(url.origin===ORIGIN&&url.pathname==='/supabase-browser.bundle.mjs')return compiled?route.fulfill({contentType:'text/javascript',body:`export * from ${JSON.stringify(source.entry)};`}):route.fulfill({contentType:'text/javascript',body:source.body});
  if(compiled&&url.origin===ORIGIN&&url.pathname.startsWith('/_assets/')){const key=url.pathname.slice(1),expected=source.manifest.assets[key];if(!expected){unexpected.push(url.pathname);return route.abort('blockedbyclient');}const body=await readFile(path.join('dist-web',key));assert.equal(createHash('sha256').update(body).digest('hex'),expected.sha256);servedFiles.set('dist-web/'+key,expected.sha256);return route.fulfill({contentType:key.endsWith('.css')?'text/css':key.endsWith('.js')?'text/javascript':key.endsWith('.woff2')?'font/woff2':'application/octet-stream',body});}
  if(bridge&&url.origin===ORIGIN){
   if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:`export const SUPABASE_URL=${JSON.stringify(BACKEND)};export const SUPABASE_PUBLISHABLE_KEY='synthetic-public';`});
   if(compiled&&url.pathname==='/admin-security.js')return route.fulfill({contentType:'text/javascript',body:`import ${JSON.stringify(source.manifest.entries['admin-security.js'])};`});
   const name=url.pathname.slice(1);if(!name.includes('..'))try{const folder=compiled?'dist-web':'web';let body=await readFile(path.resolve(folder,name));servedFiles.set(folder+'/'+name,createHash('sha256').update(body).digest('hex'));if(name==='admin-security.html')body=Buffer.from(body.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,''));return route.fulfill({contentType:({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon'})[path.extname(name)]??'application/octet-stream',body});}catch{unexpected.push(url.pathname);return route.abort('blockedbyclient');}
  }
  if(url.origin!==BACKEND){unexpected.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const authorization=req.headers().authorization?.replace(/^Bearer /,'')??'';const bearerTag=tag(authorization);
  const record={path:url.pathname,query:url.search,method:req.method(),bearerTag};calls.push(record);
  const hold=holds.find(h=>!h.seen&&h.path===url.pathname&&(!h.tag||h.tag===bearerTag));
  if(hold){hold.seen=true;hold.record=record;await new Promise(resolve=>hold.release=resolve);}
  const failed=failures.find(f=>!f.used&&url.pathname===f.path);if(failed){failed.used=true;return route.fulfill({status:400,headers,contentType:'application/json',body:JSON.stringify({error:'invalid_grant',error_description:'Synthetic rejected refresh'})});}
  let result;
  if(url.pathname==='/auth/v1/user'){result=structuredClone((values[bearerTag]??values.A1).user);if(result.id===values.A1.user.id){if(bridge)result.factors=structuredClone(dynamicFactors);else{if(removedExisting)result.factors=[];if(enrolled&&!omitEnrollment)result.factors.push({id:ENROLLED_FACTOR,factor_type:'totp',status:enrollmentStatus,friendly_name:'Synthetic new factor'});}}}
  else if(url.pathname==='/rest/v1/profiles')result=[{id:values.A1.user.id,role:'admin',account_status:'active'}];
  else if(url.pathname==='/auth/v1/factors'&&req.method()==='POST'){enrolled=true;const enrolledId=bridge&&enrollmentNumber++>0?BACKUP_FACTOR:ENROLLED_FACTOR;if(bridge)dynamicFactors.push({id:enrolledId,factor_type:'totp',status:'unverified',friendly_name:'Synthetic factor '+enrollmentNumber});result={id:enrolledId,type:'totp',totp:{qr_code:'<svg xmlns="http://www.w3.org/2000/svg"></svg>',secret:'SYNTHETIC_ONLY',uri:'otpauth://totp/Synthetic?secret=SYNTHETIC_ONLY'}};}
  else if([FACTOR,ENROLLED_FACTOR,BACKUP_FACTOR].some(id=>url.pathname===`/auth/v1/factors/${id}/challenge`))result={id:CHALLENGE,expires_at:Math.floor(Date.now()/1000)+600};
  else if([FACTOR,ENROLLED_FACTOR,BACKUP_FACTOR].some(id=>url.pathname===`/auth/v1/factors/${id}/verify`)){if(bridge){const found=dynamicFactors.find(f=>url.pathname.includes(f.id));if(found)found.status='verified';}result=structuredClone(values[verifyReply]);if(bridge)result.user.factors=structuredClone(dynamicFactors);}
  else if([FACTOR,ENROLLED_FACTOR,BACKUP_FACTOR].some(id=>url.pathname===`/auth/v1/factors/${id}`)&&req.method()==='DELETE'){if(bridge){const index=dynamicFactors.findIndex(f=>url.pathname.endsWith(f.id));if(index>=0)dynamicFactors.splice(index,1);}else if(url.pathname.endsWith(ENROLLED_FACTOR))enrolled=false;else removedExisting=true;result={id:url.pathname.split('/').at(-1)};}
  else if(url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='refresh_token'){result=structuredClone(values.A1);if(bridge)result.user.factors=structuredClone(dynamicFactors);}
  else if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
  else{unexpected.push(url.pathname);return route.abort('blockedbyclient');}
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});
 });
 async function page(){const p=await context.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));await p.goto(ORIGIN+'/probe');return p;}
 const first=await page();
 async function boot(p=first,session='A1'){
  return p.evaluate(async({backend,values,session,customStorage})=>{
   const sdk=await import('/supabase-browser.bundle.mjs');const storageKey='sdk-mfa-primary';
   const seed=values[session];let supplied;
   if(customStorage){const memory=new Map([[storageKey,JSON.stringify(seed)]]);supplied={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};}
   else if(!localStorage.getItem(storageKey))localStorage.setItem(storageKey,JSON.stringify(seed));
   const client=sdk.createClient(backend,'synthetic-public',{auth:{storageKey,autoRefreshToken:false,detectSessionInUrl:false,persistSession:true,...(supplied?{storage:supplied}:{})}});
   window.__sdk=sdk;window.__main=client;window.__sessions=values;window.__events=[];window.__realtime=[];window.__scopeCurrent=true;
   const original=client.realtime.setAuth.bind(client.realtime);client.realtime.setAuth=async value=>{window.__realtime.push(value??null);return original(value);};
   client.auth.onAuthStateChange((event,session)=>{window.__events.push({event,actor:session?.user?.id??null,token:session?.access_token??null});if(window.__capturedOwner){let owner=null;try{const c=JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));owner=c.sub+':'+c.session_id;}catch{}if(owner!==window.__capturedOwner)window.__scopeCurrent=false;}});
   await client.auth.getSession();return{facade:typeof sdk.createAccountMfaScope,actor:(await client.auth.getSession()).data.session?.user.id??null};
  },{backend:BACKEND,values,session,customStorage});
 }
 await boot(first,initialSession);
 const start=async(p=first)=>p.evaluate(async()=>{const snapshot=(await window.__main.auth.getSession()).data.session;const c=JSON.parse(atob(snapshot.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));window.__capturedOwner=c.sub+':'+c.session_id;window.__scope=await window.__sdk.createAccountMfaScope(window.__main,snapshot,{isCurrent:()=>window.__scopeCurrent});});
 const invoke=async(method,args=[],p=first)=>p.evaluate(async({method,args})=>{try{const value=await window.__scope[method](...args);return{ok:true,value};}catch(e){return{ok:false,code:e.code??e.message};}},{method,args});
 const launch=async(method,args=[],p=first)=>p.evaluate(({method,args})=>{window.__pending=window.__scope[method](...args).then(value=>({ok:true,value}),e=>({ok:false,code:e.code??e.message}));},{method,args});
 const settle=async(p=first)=>p.evaluate(()=>window.__pending);
 const switchTo=async(label,p=first)=>p.evaluate(async label=>{const result=label==='signedout'?await window.__main.auth.signOut({scope:'local'}):await window.__main.auth.setSession(window.__sessions[label]);if(result.error)throw result.error;},label);
 const state=async(p=first)=>{const raw=await p.evaluate(async()=>({current:(await window.__main.auth.getSession()).data.session?.access_token??null,stored:JSON.parse(localStorage.getItem('sdk-mfa-primary')??'null')?.access_token??null,events:window.__events,realtime:window.__realtime,broadcasts:window.__mfaBroadcasts}));const current=tag(raw.current),stored=tag(raw.stored);if(!customStorage)assert.equal(stored,current,'raw primary storage and SDK session must agree');return{current,stored,events:raw.events.map(x=>({...x,token:tag(x.token)})),realtime:raw.realtime.map(tag),broadcasts:raw.broadcasts.map(x=>({...x,token:tag(x.token)}))};};
 const hold=(path,tokenTag=null)=>{const h={path,tag:tokenTag,seen:false};holds.push(h);return h;};
 const wait=async h=>{await first.waitForFunction(()=>true);const deadline=Date.now()+5000;while(!h.seen){if(Date.now()>deadline)throw Error('expected_controlled_http_hold_not_reached');await new Promise(resolve=>setTimeout(resolve,5));}};
 return{context,first,source,values,calls,unexpected,errors,servedFiles,boot,page,start,invoke,launch,settle,switchTo,state,hold,wait,failUser(){failures.push({path:'/auth/v1/user',used:false});},failRefresh(){failures.push({path:'/auth/v1/token',used:false});}};
}
