import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

let browser;
before(async () => { browser = await chromium.launch({ headless: true }); });
after(async () => { await browser?.close(); });

test('the real local SDK loads once and preserves browser sign-in, session and own sign-out', async t => {
  const context = await browser.newContext();
  t.after(() => context.close());
  const dependencies = [], authCalls = [], unexpected = [];
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === 'https://sdk.test') {
      if (url.pathname === '/probe.html') return route.fulfill({ contentType: 'text/html', body: '<main>SDK fixture</main>' });
      if (url.pathname === '/supabase-browser.bundle.mjs') {
        dependencies.push(url.pathname);
        return route.fulfill({ contentType: 'text/javascript', body: await readFile('web/supabase-browser.bundle.mjs') });
      }
    }
    if (url.origin === 'https://auth.sdk.test') {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      authCalls.push({ path: url.pathname, query: url.search, method: request.method() });
      if (url.pathname === '/auth/v1/token') return route.fulfill({ headers, contentType: 'application/json', body: JSON.stringify({
        access_token: 'synthetic-browser-token', token_type: 'bearer', expires_in: 3600,
        refresh_token: 'synthetic-refresh', user: { id: 'synthetic-user', email: 'qa@example.invalid' },
      }) });
      if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers });
    }
    unexpected.push(url.origin + url.pathname);
    return route.abort();
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://sdk.test/probe.html');
  const result = await page.evaluate(async () => {
    const [first, second] = await Promise.all([import('/supabase-browser.bundle.mjs'), import('/supabase-browser.bundle.mjs')]);
    const client = first.createClient('https://auth.sdk.test', 'synthetic-public', {
      auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const signedIn = await client.auth.signInWithPassword({ email: 'qa@example.invalid', password: 'synthetic-fixture-only' });
    const session = await client.auth.getSession();
    const signedOut = await client.auth.signOut({ scope: 'local' });
    const empty = await client.auth.getSession();
    return { sameModule: first === second, signedIn: !signedIn.error, actor: session.data.session?.user.id,
      signedOut: !signedOut.error, cleared: empty.data.session === null };
  });
  assert.deepEqual(result, { sameModule: true, signedIn: true, actor: 'synthetic-user', signedOut: true, cleared: true });
  assert.deepEqual(dependencies, ['/supabase-browser.bundle.mjs']);
  assert.deepEqual(authCalls, [
    { path: '/auth/v1/token', query: '?grant_type=password', method: 'POST' },
    { path: '/auth/v1/logout', query: '?scope=local', method: 'POST' },
  ]);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors, []);
});

test('custom-token readers do not retain Auth observers or telemetry reporters',async t=>{
  const context=await browser.newContext();t.after(()=>context.close());
  const calls=[],unexpected=[];
  await context.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url());
    if(u.origin==='https://reader.test'&&u.pathname==='/probe.html')return route.fulfill({contentType:'text/html',body:'<meta name="haiedu-build" content="'+'a'.repeat(64)+'"><main>Reader fixture</main>'});
    if(u.origin==='https://reader.test'&&u.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:await readFile('web/supabase-browser.bundle.mjs')});
    if(u.origin==='https://backend.reader.test'&&r.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});
    if(u.origin==='https://backend.reader.test'&&u.pathname==='/rest/v1/profiles'){
      calls.push(r.headers().authorization);
      return route.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'[{"id":"fictional-profile"}]'});
    }
    unexpected.push(u.origin+u.pathname);return route.abort();
  });
  const page=await context.newPage();await page.goto('https://reader.test/probe.html');
  const result=await page.evaluate(async()=>{
    const {createClient,createReadOnlyClient}=await import('/supabase-browser.bundle.mjs');
    const token='e30.'+btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600}))+'.signature';
    const normal=createClient('https://backend.reader.test','fixture-public',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    await normal.auth.getSession();
    const registry=globalThis[Symbol.for('haiedu.client-failure-reporters.v1')];
    const before=registry.reporters.size;
    let visibility=0,authAbsent=0;const add=window.addEventListener;
    window.addEventListener=function(name,...args){if(name==='visibilitychange')visibility++;return add.call(this,name,...args);};
    try {
      for(let n=0;n<12;n++){
        const reader=createReadOnlyClient('https://backend.reader.test','fixture-public',{accessToken:async()=>token});
        if(reader.auth===undefined)authAbsent++;
        const r=await reader.from('profiles').select('id').limit(1);if(r.error)throw Error('fixture_read_failed');
      }
      return {before,after:registry.reporters.size,visibility,authAbsent,token};
    } finally {window.addEventListener=add;registry.clients.get(normal)?.dispose();}
  });
  assert.equal(result.before,1,'normal signed-in-capable clients still install telemetry');
  assert.equal(result.after,result.before);assert.equal(result.visibility,0);assert.equal(result.authAbsent,12);
  assert.deepEqual(calls,Array(12).fill('Bearer '+result.token));assert.deepEqual(unexpected,[]);
});
