// Actual privacy/security modules and existing admin-function extraction pattern.
// Auth/Edge replies and the scoped MFA SDK facade are controlled in-page
// doubles; this does not qualify the real SDK handoff or a DB/provider.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import {chromium,expect} from '@playwright/test';
import {errorTextHy} from '../../web/interface-errors.hy.mjs';
const origin='https://admin-error-localization.test';
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
const source=name=>readFile(process.env.ADMIN_LOCALE_SOURCE_ROOT&&['admin.js','privacy.js','admin-security.js'].includes(name)
  ?path.join(process.env.ADMIN_LOCALE_SOURCE_ROOT,name):path.resolve('web',name),'utf8');
async function adminProbe(){
  const text=await source('admin.js'),tree=ts.createSourceFile('admin.js',text,ts.ScriptTarget.Latest,true);
  const code=['setMessage','friendlyError','invoke'].map(name=>{
    const fn=tree.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===name);assert.ok(fn,name);return fn.getText(tree);
  }).join('\n');
  return `import{invokeRateAware,rateLimitMessage}from'/rate-budget-feedback.mjs';
    import{errorTextHy,ownErrorLabel}from'/interface-errors.hy.mjs';
    import{regionError}from'/admin-regions.mjs';
 import{uiText}from'/interface-locale.mjs';
 import{adminTextHy}from'/admin-copy.hy.mjs';
    const supabase=window.__haieduSupabaseClient,$=id=>document.getElementById(id);${code}
    document.getElementById('console').classList.remove('hidden');
    for(const view of document.querySelectorAll('.admin-view'))view.hidden=view.id!=='deletionsSection';
    window.__adminAction=async()=>{try{await invoke('manage-admin-account',{action:'preview_deletion'});}catch(error){setMessage(friendlyError(error),true);}};
    window.__ready=true;`;
}
async function fixture(t,mode,seed={},width=1365,large=false){
  const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});t.after(()=>context.close());
  const page=await context.newPage(),errors=[],external=[];page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(7000);
  await page.addInitScript(({mode,seed})=>{
    const listeners=new Set();let actor='79000000-0000-4000-8000-000000000001',aal=seed.aal??'aal1';
    const factors=Array.from({length:seed.factorCount??1},(_,n)=>({id:'fictional-factor-'+n,status:'verified',factor_type:'totp',friendly_name:'Synthetic factor '+(n+1)}));
    const state=window.__localeFixture={calls:[],pending:[],pendingLoad:[],loadHeld:false,clearError:false};
    window.confirm=()=>true;
    const identity=value=>{
      try{
        const part=value.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
        const claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'=')));
        return claims.sub===value.user.id&&typeof claims.session_id==='string'
          ?{actorId:claims.sub,sessionId:claims.session_id}:null;
      }catch{return null;}
    };
    const session=()=>{
      if(!actor)return null;
      const claims={sub:actor,session_id:actor.endsWith('2')?'79000000-0000-4000-8000-000000000102':'79000000-0000-4000-8000-000000000101',aal,exp:Math.floor(Date.now()/1000)+3600};
      const encoded=btoa(JSON.stringify(claims)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
      return{user:{id:actor},access_token:'e30.'+encoded+'.synthetic-signature',refresh_token:'fictional-refresh-'+actor};
    };
    const failure=()=>({code:seed.code??'unknown_provider_failure',status:seed.status??500,message:seed.message??'Unknown English PRIVATE_CANARY provider diagnostic'});
    async function reply(name,args){
      state.calls.push({name,args});if(seed.hold)await new Promise(resolve=>state.pending.push(resolve));
      if(state.clearError)return{data:{},error:null};
      const error=failure();if(seed.thrown)throw Object.assign(new TypeError('Failed to fetch'),{name:'AuthRetryableFetchError'});
      return{data:null,error:{...error,context:new Response(JSON.stringify({error:error.code,detail:'PRIVATE_CANARY database detail',...(error.status===429?{retryAfterSeconds:5}:{})}),{status:error.status})}};
    }
    const client=window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session:session()}}),
      getUser:async()=>({data:{user:actor?{id:actor,email:'synthetic@example.invalid'}:null},error:null}),
      onAuthStateChange(fn){listeners.add(fn);return{data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};},
      refreshSession:async()=>({data:{session:session()},error:null}),signOut:async()=>({error:null}),
      mfa:{getAuthenticatorAssuranceLevel:async()=>{
          if(seed.holdLoad&&!state.loadHeld){state.loadHeld=true;return new Promise(resolve=>state.pendingLoad.push(()=>resolve({data:null,error:failure()})));}
          return seed.loadFailure?{data:null,error:failure()}:{data:{currentLevel:aal}};
        },
        listFactors:async()=>({data:{totp:factors,phone:[]}}),
        enroll:async args=>seed.enrollSuccess?{data:{id:'pending-factor',totp:{qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',secret:'fixture-only-secret'}},error:null}:reply('enroll',args),
        challengeAndVerify:async args=>reply('verify',args),unenroll:async args=>reply('remove',args)},
      updateUser:async()=>({error:null}),resetPasswordForEmail:async()=>({error:null})},
      from(){let profileActor;return{select(){return this;},eq(key,value){if(key==='id')profileActor=value;return this;},maybeSingle:async()=>({data:{id:profileActor??actor,role:mode==='privacy'?'student':'admin',account_status:'active'},error:null})};},
      functions:{invoke:async(name,{body}={})=>{
        if(name==='get-my-privacy')return{data:{account:{role:'student',status:'active',displayName:actor.endsWith('2')?'Synthetic next account':'Synthetic account',email:'synthetic@example.invalid'},preferences:{},dataInventory:{},latestDeletionRequest:seed.deletion?{id:'fictional-request',status:'pending',execution_started_at:null}:null},error:null};
        return reply(name,body);
      }}};
    state.createMfaScope=async(shared,snapshot,{isCurrent})=>{
      const captured=structuredClone(snapshot),owner=identity(captured);let disposed=false;
      const changed=()=>Object.assign(new Error('account_session_changed'),{code:'account_session_changed'});
      const check=()=>{
        const now=identity(session());
        if(disposed||!owner||!now||now.actorId!==owner.actorId||now.sessionId!==owner.sessionId||isCurrent()!==true)throw changed();
      };
      const result=async pending=>{try{const response=await pending;check();if(response?.error)throw response.error;return response?.data;}catch(error){check();throw error;}};
      check();
      return{
        profile:async()=>{check();return result(shared.from('profiles').select('id,role,account_status').eq('id',captured.user.id).maybeSingle());},
        state:async()=>{check();const[aal,factors]=await Promise.all([result(shared.auth.mfa.getAuthenticatorAssuranceLevel()),result(shared.auth.mfa.listFactors())]);check();return{aal,factors};},
        enroll:async options=>{check();return result(shared.auth.mfa.enroll(options));},
        verify:async options=>{check();return result(shared.auth.mfa.challengeAndVerify(options));},
        remove:async factorId=>{check();return result(shared.auth.mfa.unenroll({factorId}));},
        dispose(){disposed=true;},
      };
    };
    state.switchAccount=()=>{actor='79000000-0000-4000-8000-000000000002';for(const fn of listeners)fn('SIGNED_IN',session());};
    state.signOut=()=>{actor=null;for(const fn of listeners)fn('SIGNED_OUT',null);};
    state.release=()=>state.pending.splice(0).forEach(resolve=>resolve());
    state.releaseLoad=()=>state.pendingLoad.splice(0).forEach(resolve=>resolve());
  },{mode,seed});
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
    if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid",SUPABASE_PUBLISHABLE_KEY="fixture";'});
    if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:`
      export {sessionOwner as accountSessionIdentity} from './auth-session-publication.mjs';
      export const createClient=()=>window.__haieduSupabaseClient;
      export const createAccountMfaScope=(...args)=>window.__localeFixture.createMfaScope(...args);`});
    if(url.pathname==='/auth-challenge-config.mjs')return route.fulfill({contentType:'text/javascript',body:'export const AUTH_CHALLENGE={enabled:false};'});
    if(url.pathname==='/admin-probe.mjs')return route.fulfill({contentType:'text/javascript',body:await adminProbe()});
    try{
      let body=/\.(woff2|png|ico)$/.test(url.pathname)?await readFile(path.resolve('web','.'+url.pathname)):await source(url.pathname.slice(1));
      if(mode==='admin'&&url.pathname==='/admin.html')body=body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace('</body>','<script type="module" src="/admin-probe.mjs"></script></body>');
      return route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.svg')?'image/svg+xml':url.pathname.endsWith('.woff2')?'font/woff2':'application/octet-stream',body});
    }catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+'/'+(mode==='security'?'admin-security':mode)+'.html',{waitUntil:seed.holdLoad?'commit':'load'});
  if(mode==='privacy')await expect(page.locator('#content')).toBeVisible();
  else if(mode==='security'){
    if(seed.holdLoad)await page.waitForFunction(()=>window.__localeFixture.pendingLoad.length===1);
    else if(seed.loadFailure){await expect(page.locator('#authPanel')).toBeVisible();await expect(page.locator('#authMessage')).toHaveText(errorTextHy.operationRetry);}
    else await expect(page.locator('#securityConsole')).toBeVisible();
  }
  else await page.waitForFunction(()=>window.__ready);
  if(large)await page.evaluate(()=>{const fonts=[...document.querySelectorAll('*')].map(el=>({el,font:parseFloat(getComputedStyle(el).fontSize),line:parseFloat(getComputedStyle(el).lineHeight)}));for(const{el,font,line}of fonts){if(Number.isFinite(font))el.style.fontSize=font*2+'px';if(Number.isFinite(line))el.style.lineHeight=line*2+'px';}});
  return{page,errors,external};
}
async function safe(f,selector,expected){
  await expect(f.page.locator(selector)).toHaveText(expected);assert.doesNotMatch(await f.page.locator(selector).innerText(),/PRIVATE_CANARY|Unknown English|Invalid TOTP|database detail|constructor|toString/);
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
}
async function capture(f,name){
  if(!process.env.ADMIN_LOCALE_CAPTURE_DIR)return;await mkdir(process.env.ADMIN_LOCALE_CAPTURE_DIR,{recursive:true});
  await f.page.evaluate(async()=>{document.activeElement?.blur();scrollTo(0,0);await document.fonts.ready;});
  await f.page.screenshot({path:path.join(process.env.ADMIN_LOCALE_CAPTURE_DIR,name+'.png'),fullPage:true});
}

for(const width of [1365,390])test(`privacy unknown diagnostics use fixed Armenian fallback at${width}${width===390?'200percent':''}`,async t=>{
  const f=await fixture(t,'privacy',{},width,width===390);await f.page.locator('#savePrivacyBtn').click();
  await expect.poll(()=>f.page.evaluate(()=>window.__localeFixture.calls.length)).toBe(1);
  await expect(f.page.locator('#privacyMessage')).not.toHaveText('Պահվում է…');await capture(f,'privacy-error-'+width+(width===390?'-200':''));
  await safe(f,'#privacyMessage',errorTextHy.operationRetry);
  assert.equal(await f.page.evaluate(()=>window.__localeFixture.calls.length),1);
});

test('admin known-code labels exclude raw details and unknown or inherited codes use safe fallback',async t=>{
  for(const[code,text]of [['admin_required','Այս հաշիվը հարթակի ադմինի իրավունք չունի։'],['unknown_provider_failure',errorTextHy.operationRetry],['constructor',errorTextHy.operationRetry],['toString',errorTextHy.operationRetry]]){
    const f=await fixture(t,'admin',{code});await f.page.evaluate(()=>window.__adminAction());await safe(f,'#consoleMessage',text);
    assert.equal(await f.page.evaluate(()=>window.__localeFixture.calls.length),1);
  }
});

test('MFA verification unknown provider text uses the existing Armenian code-not-confirmed message',async t=>{
  const f=await fixture(t,'security',{message:'Invalid TOTP code entered PRIVATE_CANARY',code:'mfa_verification_failed'});
  await f.page.locator('#challengeCode').fill('123456');await f.page.locator('#challengeForm button').click();
  await safe(f,'#securityMessage',errorTextHy.mfaVerifyFailed);assert.equal(await f.page.evaluate(()=>window.__localeFixture.calls.length),1);
});

test('MFA enrollment, removal and state-read failures use fixed copy without changing controls',async t=>{
  for(const[action,seed]of [['enroll',{factorCount:0}],['remove',{aal:'aal2',factorCount:2}],['load',{loadFailure:true}]]){
    const f=await fixture(t,'security',seed);
    if(action==='enroll')await f.page.locator('#startEnrollBtn').click();
    if(action==='remove')await f.page.locator('[data-remove-factor]').first().click();
    await safe(f,action==='load'?'#authMessage':'#securityMessage',errorTextHy.operationRetry);
    if(action==='enroll')await expect(f.page.locator('#startEnrollBtn')).toBeVisible();
    if(action==='remove')await expect(f.page.locator('[data-remove-factor]')).toHaveCount(2);
    if(action==='load')await expect(f.page.locator('#securityConsole')).toBeHidden();
  }
});

test('privacy deletion race uses the existing execution-started copy and retains the original action',async t=>{
  const f=await fixture(t,'privacy',{deletion:true,code:'deletion_execution_started',status:409});
  await f.page.locator('#cancelDeletionBtn').click();await safe(f,'#deletionMessage','Վերջնական ջնջումն արդեն սկսված է։ Այն հնարավոր չէ չեղարկել։');
  assert.deepEqual(await f.page.evaluate(()=>window.__localeFixture.calls),[{name:'manage-my-privacy',args:{action:'cancel_deletion'}}]);
});

test('privacy and MFA rate/network feedback keep the established Armenian messages',async t=>{
  const privacy=await fixture(t,'privacy',{code:'rate_limit_exceeded',status:429});await privacy.page.locator('#savePrivacyBtn').click();
  await safe(privacy,'#privacyMessage','Խնդրում ենք սպասել 5 վայրկյան և կրկին փորձել։');
  const mfa=await fixture(t,'security',{code:'over_request_rate_limit',status:429});await mfa.page.locator('#challengeCode').fill('123456');await mfa.page.locator('#challengeForm button').click();
  await safe(mfa,'#securityMessage','Փորձերը չափազանց շատ են։ Մի փոքր սպասեք և փորձեք կրկին։');
  const network=await fixture(t,'security',{thrown:true});await network.page.locator('#challengeCode').fill('123456');await network.page.locator('#challengeForm button').click();
  await safe(network,'#securityMessage','Կապը չհաստատվեց։ Ստուգեք ինտերնետային կապը և փորձեք կրկին։');
});

test('late account and signed-out replies do not expose old diagnostics or create another request',async t=>{
  const privacy=await fixture(t,'privacy',{hold:true});await privacy.page.locator('#savePrivacyBtn').click();
  await privacy.page.waitForFunction(()=>window.__localeFixture.pending.length===1);await privacy.page.evaluate(()=>{window.__localeFixture.switchAccount();window.__localeFixture.release();});
  await expect(privacy.page.locator('#accountTitle')).toHaveText('Synthetic next account');await expect(privacy.page.locator('#privacyMessage')).toBeEmpty();
  assert.equal(await privacy.page.evaluate(()=>window.__localeFixture.calls.length),1);assert.deepEqual(privacy.errors,[]);
  const security=await fixture(t,'security',{hold:true});await security.page.locator('#challengeCode').fill('123456');await security.page.locator('#challengeForm button').click();
  await security.page.waitForFunction(()=>window.__localeFixture.pending.length===1);await security.page.evaluate(()=>{window.__localeFixture.signOut();window.__localeFixture.release();});
  await expect(security.page.locator('#securityConsole')).toBeHidden();assert.equal(await security.page.evaluate(()=>window.__localeFixture.calls.length),1);
});

test('initial MFA read error feedback is discarded after observed account change or sign-out',async t=>{
  for(const change of ['account','signout']){
    const f=await fixture(t,'security',{holdLoad:true});await f.page.waitForFunction(()=>window.__localeFixture.pendingLoad.length===1);
    if(change==='account'){
      await f.page.evaluate(()=>window.__localeFixture.switchAccount());
      await expect(f.page.locator('#securityConsole')).toBeVisible();
      await expect(f.page.locator('#challengePanel')).toBeVisible();
      await expect(f.page.locator('#challengeFactor option')).toHaveCount(1);
    }else{
      await f.page.evaluate(()=>window.__localeFixture.signOut());await expect(f.page.locator('#securityConsole')).toBeHidden();
    }
    await f.page.evaluate(()=>window.__localeFixture.releaseLoad());await f.page.waitForLoadState('load');
    await expect(f.page.locator('#securityMessage')).toBeEmpty();
    if(change==='account'){
      await expect(f.page.locator('#securityConsole')).toBeVisible();await expect(f.page.locator('#challengeForm button')).toBeEnabled();
    }else await expect(f.page.locator('#securityConsole')).toBeHidden();
    assert.doesNotMatch(await f.page.locator('#securityMessage').textContent(),/PRIVATE_CANARY|Unknown English/);
    assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
  }
});
