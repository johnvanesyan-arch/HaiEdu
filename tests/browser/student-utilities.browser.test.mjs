import {keyboardSkipAcceptance} from '../fixtures/keyboard-acceptance.mjs';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';
let browser;before(async()=>{browser=await chromium.launch({headless:true});});after(async()=>browser?.close());
async function fixture(t,{route='privacy.html',role='student',width=360,held=false,offline=false,deletion=null}={}){
 const context=await browser.newContext({viewport:{width,height:1000}});t.after(()=>context.close());const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({role,register,held,offline,deletion})=>{
  let session=register?null:{user:{id:'synthetic-student'}};const listeners=[];window.__calls=[];let currentRole=role;
  window.__switchAccount=()=>{currentRole='teacher';session={user:{id:'synthetic-teacher'}};listeners.forEach(fn=>fn('SIGNED_IN',session));};
  let release;const gate=new Promise(resolve=>{release=resolve;});window.__releasePrivacy=release;
  window.__signout=()=>{session=null;listeners.forEach(fn=>fn('SIGNED_OUT',null));};
  window.__client={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session?.user}}),onAuthStateChange:fn=>listeners.push(fn)},functions:{invoke:async(name,{body})=>{
   window.__calls.push({name,body});if(name==='get-my-privacy'){const requestedRole=currentRole;if(held&&requestedRole===role)await gate;if(offline)throw Error('Synthetic service unavailable');return {data:{account:{role:requestedRole,status:'active',email:'learner@example.invalid',displayName:'Փորձնական աշակերտ'},preferences:{},latestDeletionRequest:requestedRole===role?deletion:null,dataInventory:{learningSessions:4}}};}
   throw Error('Unexpected mutation '+name);
  }}};
 },{deletion,role,held,offline,register:route.includes('account-access')});
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.pathname==='/supabase-browser.bundle.mjs')return r.fulfill({contentType:'text/javascript',body:'export const createClient=()=>window.__client;'});
  if(u.pathname==='/config.js')return r.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://fixture.invalid";export const SUPABASE_PUBLISHABLE_KEY="synthetic";'});
  if(u.origin!=='https://utilities.test')return r.abort();
  try{const body=await readFile(new URL('../../web'+u.pathname,import.meta.url));return r.fulfill({body,contentType:/\.html$/.test(u.pathname)?'text/html':/\.(mjs|js)$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.ttf')?'font/ttf':'image/svg+xml'});}catch{return r.fulfill({status:404,body:''});}
 });
 await page.goto('https://utilities.test/'+route);
 await page.locator(held || offline ? '#loading' : route.includes('privacy')?'#content:not(.hidden)':route.includes('account-access')?(route.includes('register')?'#registerPanel:not(.hidden)':route.includes('reset')?'#resetPanel:not(.hidden)':'#loginPanel:not(.hidden)'):'#joinCode').waitFor();await page.evaluate(()=>document.fonts.ready);
 return {page,errors};
}
for(const route of ['privacy.html','join.html','account-access.html?view=register','account-access.html','account-access.html?view=reset'])for(const width of [320,768,1280])test(`student utility ${route} is Forest and usable at ${width}px`,async t=>{
 const {page,errors}=await fixture(t,{route,width});
 const m=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,canvas:getComputedStyle(document.body).backgroundColor,clipped:[...document.querySelectorAll('button,.button-link')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)}));
 assert.ok(m.scroll<=m.width+1,JSON.stringify(m));assert.deepEqual(m.clipped,[]);assert.equal(m.canvas,'rgb(245, 246, 239)');
 if(route.includes('privacy')){assert.equal(await page.locator('#signOutBtn').isVisible(),true);for(const fold of ['change-email','change-password','stored-data','delete-account'])assert.equal(await page.getByTestId(fold).evaluate(e=>e.open),false,fold);await page.getByTestId('change-email').locator('summary').click();assert.equal(await page.locator('#newEmailInput').isVisible(),true);}
 assert.equal(await page.evaluate(()=>window.__calls.some(c=>c.name!=='get-my-privacy')),false);assert.deepEqual(errors,[]);
});
for(const role of ['student','teacher','admin'])test(`account puts the ${role}'s details and choices before stored records and deletion`,async t=>{
 const {page,errors}=await fixture(t,{role,width:390});
 const order=await page.evaluate(()=>['#studentIdentity','#accountSecurityTitle','#studentPrivacy','#studentInventory','#studentDeletion'].map(q=>document.querySelector(q).getBoundingClientRect().top));
 assert.deepEqual(order,[...order].sort((a,b)=>a-b));assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight)<1700);
 await page.getByTestId('stored-data').locator('summary').click();assert.equal(await page.locator('#inventory').isVisible(),true);
 assert.doesNotMatch(await page.locator('main').innerText(),/Supabase/);
 // Each account reads only the deletion rule that applies to it.
 await page.getByTestId('delete-account').locator('summary').click();
 assert.equal(await page.locator('#deletionStudentNote').isVisible(),role==='student');assert.equal(await page.locator('#deletionStaffNote').isVisible(),role!=='student');assert.equal(await page.locator('#requestDeletionBtn').isVisible(),true);
 assert.deepEqual(errors,[]);
});

const rejectedRequest=code=>({id:'r',status:'rejected',requested_at:'2026-12-28T10:00:00Z',resolved_at:'2026-12-29T10:00:00Z',resolution_code:code});
for(const [role,code,reason] of [['student','not_verified','Չկարողացանք հաստատել, որ հարցումն ուղարկել եք դուք։'],['student','legal_hold','Օրենքով պահանջվում է, որ ձեր տվյալները դեռ պահպանվեն։'],['teacher','staff_offboarding_required','Նախ պետք է ձեր դասարաններն ու նյութերը փոխանցել մեկ այլ աշխատակցի։'],['student','duplicate_request',null]])test(`a rejected deletion request tells the ${role} why and what to do: ${code}`,async t=>{
 for(const [width,scale] of [[320,100],[390,200],[1280,100]]){
  const {page,errors}=await fixture(t,{role,width,deletion:rejectedRequest(code)});await page.evaluate(s=>{document.documentElement.style.fontSize=s+'%';},scale);
  const fold=page.getByTestId('delete-account'),box=page.getByTestId('deletion-rejected');
  // The folded line already says it; the reason itself waits inside.
  assert.equal(await fold.evaluate(e=>e.open),false);assert.equal(await page.getByTestId('deletion-rejected-tag').isVisible(),true);assert.equal(await box.isVisible(),false);
  await fold.locator('summary').click();const text=(await box.innerText()).replace(/\s+/g,' ');
  assert.match(text,/Հաշվի ջնջման հարցումը մերժվել է։/);assert.match(text,/գրեք մեզ՝ haiedusupport@gmail\.com։/);assert.match(text,/մնացել են նույնը/);
  if(reason)assert.ok(text.includes('Պատճառը՝ '+reason),text);else assert.doesNotMatch(text,/Պատճառը/);
  assert.equal(await page.locator('#deletionState').isVisible(),false);assert.equal(await page.locator('#requestDeletionBtn').isVisible(),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);await page.context().close();
 }
});
test('no rejection is shown for another request state, after a switch of account or after signout',async t=>{
 for(const deletion of [null,{...rejectedRequest('not_verified'),status:'cancelled'},{...rejectedRequest(null),status:'pending'}]){
  const {page}=await fixture(t,{deletion});assert.equal(await page.getByTestId('deletion-rejected-tag').isVisible(),false);assert.equal(await page.locator('#deletionRejected').evaluate(e=>e.hidden),true);assert.equal(await page.locator('#deletionState').evaluate(e=>e.hidden),false);
 }
 const shown=()=>fixture(t,{deletion:rejectedRequest('not_verified')}),switched=await shown();await switched.page.evaluate(()=>window.__switchAccount());await switched.page.locator('body[data-staff-account]').waitFor();
 const left=await shown();await left.page.evaluate(()=>window.__signout());await left.page.locator('#signedOut:not(.hidden)').waitFor();
 for(const {page} of [switched,left]){assert.equal(await page.locator('#deletionRejectedTag').evaluate(e=>e.hidden),true);assert.equal(await page.locator('#deletionReason').textContent(),'');}
});

test('shared account keeps staff presentation and removes learner theme on signout',async t=>{
 const staff=await fixture(t,{role:'teacher'});assert.equal(await staff.page.locator('body[data-haiedu-student]').count(),0);assert.equal(await staff.page.locator('body[data-staff-account]').count(),1);
 const learner=await fixture(t);await learner.page.evaluate(()=>window.__signout());assert.equal(await learner.page.locator('body[data-haiedu-student]').count(),0);assert.equal(await learner.page.locator('#content').isVisible(),false);
 assert.deepEqual([...staff.errors,...learner.errors],[]);
});

for(const role of ['student','teacher','school_admin','content_admin','admin'])test(`account starts neutral and resolves the ${role} theme without the wrong role flash`,async t=>{
 const {page,errors}=await fixture(t,{role,held:true});
 await page.waitForFunction(()=>window.__calls.length>0);
 const measure=()=>page.evaluate(()=>({canvas:getComputedStyle(document.body).backgroundColor,header:getComputedStyle(document.querySelector('.topbar')).backgroundColor,title:getComputedStyle(document.querySelector('h1')).fontSize}));
 const before=await measure();assert.ok(await page.locator('.topbar').evaluate(e=>e.getBoundingClientRect().height<420),'account loading header must not stretch a flex basis into a tall blank area');assert.equal(before.canvas,'rgb(248, 250, 248)');assert.equal(before.header,'rgb(255, 255, 255)');assert.equal(await page.locator('#content').isVisible(),false);
 await page.evaluate(()=>window.__releasePrivacy());await page.locator('#content:not(.hidden)').waitFor();
 const after=await measure();assert.equal(after.canvas,'rgb(245, 246, 239)');assert.equal(await page.locator('body[data-staff-account]').count(),role==='student'?0:1);assert.equal(await page.locator('body[data-haiedu-student]').count(),role==='student'?1:0);assert.equal(await page.locator('#accountHomeLink').getAttribute('href'),({student:'./index.html',teacher:'./teacher.html?view=home',school_admin:'./school-admin.html',content_admin:'./content.html',admin:'./admin.html'})[role]);
 assert.deepEqual(errors,[]);
});
test('account failure remains neutral and signout shows the public Forest gateway',async t=>{
 const {page,errors}=await fixture(t,{offline:true});await page.getByText('Հաշվի տվյալները չբեռնվեցին։',{exact:true}).waitFor();await page.getByRole('button',{name:'Կրկին ստուգել մուտքը'}).waitFor();assert.equal(await page.getByText('Synthetic service unavailable',{exact:true}).count(),0);
 assert.equal(await page.locator('#content').isVisible(),false);
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(248, 250, 248)');
 await page.evaluate(()=>window.__signout());assert.equal(await page.locator('#signedOut').isVisible(),true);
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(245, 246, 239)');assert.deepEqual(errors,[]);
});

for(const action of ['signout','switchAccount'])test(`delayed account response cannot restore the previous role after ${action}`,async t=>{
 const {page,errors}=await fixture(t,{held:true});await page.waitForFunction(()=>window.__calls.length>0);
 await page.evaluate(action=>window['__'+action](),action);
 if(action==='switchAccount')await page.locator('#content:not(.hidden)').waitFor();
 await page.evaluate(()=>window.__releasePrivacy());
 await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
 assert.equal(await page.locator('body[data-haiedu-student]').count(),0);
 assert.equal(await page.locator('#content').isVisible(),action==='switchAccount');
 assert.equal(await page.locator('#signOutBtn').isVisible(),action==='switchAccount');
 if(action==='switchAccount')assert.equal(await page.locator('#accountRole').textContent(),'Ուսուցիչ');
 assert.deepEqual(errors,[]);
});

test('shared account skip navigation remains readable for each resolved role',async t=>{
 for(const role of ['student','teacher','school_admin','admin','content_admin']){
  const {page,errors}=await fixture(t,{role,width:360});await keyboardSkipAcceptance(page);assert.deepEqual(errors,[]);await page.context().close();
 }
});

// Every page with the pupil theme, with its own stylesheets in their own order and no scripts.
test('a switched-off button looks switched off on every pupil page',async t=>{
 const web=new URL('../../web/',import.meta.url),pages=[];
 for(const name of (await readdir(web)).filter(n=>n.endsWith('.html')))if((await readFile(new URL(name,web),'utf8')).includes('./student-forest.css'))pages.push(name);
 // Two staff pages borrow the theme's stylesheet; they are not pupil pages.
 const pupil=pages.filter(name=>!['resource-library.html','teacher-workflows.html'].includes(name));assert.ok(pupil.length>=10,`Pupil pages found: ${pupil.join(', ')}`);
 const context=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce'});t.after(()=>context.close());const page=await context.newPage();
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!=='https://utilities.test')return r.abort();
  try{const body=await readFile(new URL('.'+u.pathname,web));
   if(u.pathname.endsWith('.html'))return r.fulfill({contentType:'text/html',body:body.toString().replace(/<script\b[\s\S]*?<\/script>/g,'')});
   return r.fulfill({body,contentType:u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});}catch{return r.fulfill({status:404,body:''});}});
 for(const name of pupil){
  await page.goto('https://utilities.test/'+name);
  const looks=await page.evaluate(()=>{
   document.body.setAttribute('data-haiedu-student','');document.body.removeAttribute('data-role-routing');
   const holder=document.createElement('form');(document.querySelector('main')??document.body).append(holder);
   for(const kind of ['','ghost','secondary','button-link','button-link ghost'])holder.insertAdjacentHTML('beforeend',`<button class="${kind}" type="submit">Փորձ</button>`);
   const look=e=>{const s=getComputedStyle(e);return[s.backgroundColor,s.color,s.opacity,s.cursor].join(' ');};
   return [...document.querySelectorAll('main button')].filter(e=>e.parentElement===holder||e.disabled).map(e=>{const made=e.parentElement===holder,on=made?look(e):null;e.disabled=true;return{button:made?e.className||'main':e.id||e.className||'main',on,off:look(e)};});});
  assert.ok(looks.length>=5,name);
  for(const {button,on,off} of looks){assert.equal(off,'rgb(238, 241, 235) rgb(88, 105, 95) 1 not-allowed',`${name} ${button}`);assert.notEqual(on,off,`${name} ${button}`);}
 }
});
