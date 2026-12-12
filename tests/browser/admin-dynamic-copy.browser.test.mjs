// Whole modules/real HTML with controlled Auth/REST/MFA. Copy parity is not hosted acceptance.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium,expect} from '@playwright/test';
import {installTransitionBrowserFixture,transitionPlan,firstActivationPlan,promotionPlan} from '../fixtures/curriculum-transition-browser.mjs';
const origin='https://admin-dynamic-copy.test',selected=['admin.js','school-admin.js','school-teacher.js','admin-security.js','curriculum-transition.js'];
const baselinePath=process.env.ADMIN_COPY_BASELINE_MANIFEST,baseline=baselinePath?JSON.parse(await readFile(baselinePath,'utf8')):null;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.WRITING_QA_CHROMIUM?{executablePath:process.env.WRITING_QA_CHROMIUM}:{})});});
after(async()=>browser?.close());
const hooks={
  'admin':`window.__copyRender=(data)=>{renderOverview(data.overview);renderSchools(data.schools);renderSchoolDetail(data.detail);renderAccounts(data.accounts);renderAccounts(data.archive,true);renderDeletionRequests(data.deletions);renderAudit(data.audit);return {html:document.querySelector('main').innerHTML,errors:['mfa_required','deletion_execution_started','unknown_code'].map(code=>friendlyError({message:code})),role:roleLabel('admin'),fallback:displayUser({id:'<authored-id>'})};};`,
  'school-admin':`window.__copyRender=async(data)=>{dashboardState.schools=data.schools;dashboardState.years.set('school-A',data.years);dashboardState.teachers.set('school-A',data.teachers);dashboardState.invitations=data.invitations;for(const id of ['overviewSchool','rosterSchool']){const select=$(id);select.replaceChildren(new Option(data.schools[0].name,'school-A'));select.value='school-A';}renderOverview();const root=$('teacherRoster');root.replaceChildren(...data.teachers.map(t=>teacherCard(t,'school-A')));appendRosterHistory(root,data.teachers.filter(t=>t.membership_status==='ended'),'school-A');window.__copyInvites=data.invitations;await loadPendingInvites();return document.querySelector('main').innerHTML;};`,
  'school-teacher':`window.__copyRender=data=>{renderTeacher(data.school,data.teacher);return document.querySelector('main').innerHTML;};`,
  'admin-security':`window.__copyRender=async(data)=>{await bootstrapSecurity(null);window.__copyMfa=data;await bootstrapSecurity(window.__copySession);if(data.enroll)await beginEnrollment();return {html:document.querySelector('main').innerHTML,calls:window.__copyCalls};};`,
};
async function fixture(t,name,prior=false){
 const context=await browser.newContext({timezoneId:'UTC',serviceWorkers:'block'});t.after(()=>context.close());
 if(name==='curriculum-transition')await context.addInitScript(installTransitionBrowserFixture,{});
 else await context.addInitScript(()=>{
  window.__copyCalls=[];window.__copyMfa={};
  const id='79000000-0000-4000-8000-000000000001',sid='79000000-0000-4000-8000-000000000002';
  window.__copySession={user:{id},refresh_token:'fixture-refresh',access_token:'e30.'+btoa(JSON.stringify({sub:id,session_id:sid,aal:'aal1'})).replaceAll('=','')+'.signature'};
  window.__haieduSupabaseClient={auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},functions:{invoke:async(name,{body})=>{window.__copyCalls.push({name,body});return{data:{invitations:window.__copyInvites||[]},error:null};}}};
  window.__copyScope=async(_client,snapshot,{isCurrent})=>{const check=()=>{if(!isCurrent())throw Error('account_session_changed');};check();return{profile:async()=>({role:'admin',account_status:'active'}),state:async()=>{check();return{aal:{currentLevel:window.__copyMfa.aal||'aal1'},factors:{totp:window.__copyMfa.factors||[],phone:[]}};},enroll:async()=>{check();window.__copyCalls.push({name:'enroll'});return{id:'pending',totp:{secret:'FICTIONAL_ONLY',qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>'}};},dispose(){}};};
 });
 const page=await context.newPage(),errors=[],external=[];page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
  if(url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL="https://operator-fixture.invalid",SUPABASE_PUBLISHABLE_KEY="fixture";'});
  if(url.pathname==='/supabase-browser.bundle.mjs')return route.fulfill({contentType:'text/javascript',body:name==='curriculum-transition'?'export const createClient=(_u,_k,options)=>window.__transitionCreateClient(options);export const createReadOnlyClient=(_u,_k,options)=>window.__transitionCreateClient(options,true);':`export const createClient=()=>window.__haieduSupabaseClient,createReadOnlyClient=()=>window.__haieduSupabaseClient,createAccountMfaScope=(...args)=>window.__copyScope(...args);export {sessionOwner as accountSessionIdentity}from './auth-session-publication.mjs';`});
  try{
   const relative=url.pathname.slice(1),fromBefore=prior&&baseline&&selected.includes(relative),file=fromBefore?path.join(path.dirname(baselinePath),'blobs',baseline.files['web/'+relative]):path.resolve('web','.'+url.pathname);
   let body=await readFile(file);
   if(relative===name+'.js'&&hooks[name])body=Buffer.concat([body,Buffer.from('\n'+hooks[name])]);
   if(url.pathname.endsWith('.html'))body=Buffer.from(body.toString().replace(/<script\b[^>]*src="([^"]+)"[^>]*>[\s\S]*?<\/script>/g,(tag,src)=>src==='./'+name+'.js'?tag:''));
   return route.fulfill({contentType:url.pathname.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':'image/svg+xml',body});
  }catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto(origin+'/'+name+'.html');if(name==='curriculum-transition')await expect(page.locator('#console')).toBeVisible();else await page.waitForFunction(()=>typeof window.__copyRender==='function');
 return{page,errors,external};
}
const name='Authored mastery Chapter I <img src=x onerror="window.__bad=1"> & «անուն»';
const user=(id,role='teacher',accountStatus='active')=>({id,role,accountStatus,displayName:name,email:'fictional@example.invalid',membershipStatus:'active'});
function masterData(empty=false){const actor=user('actor','admin'),users=empty?[]:[actor,user('teacher-A'),user('staff-A','content_admin'),user('suspended-A','student','suspended'),user('archived-A','parent','archived')];return{overview:{actor,summary:{activeSchools:2,activeSchoolAdmins:3,activeTeachers:4,attentionCount:5},attention:empty?[]:[{label:name,detail:name,severity:'warning',href:'./admin.html'}],recentAudit:empty?[]:[{action:name,actorDisplayName:name,targetDisplayName:name}]},schools:{actor,schools:empty?[]:[{id:'school-A',name,schoolCode:name,adminCount:1,teacherCount:2,studentCount:3}],page:2,total:45},detail:{school:{id:'school-A',name,schoolCode:name},admins:empty?[]:[user('schooladmin-A','school_admin')],teachers:empty?[]:[{...user('teacher-A'),subjects:[name],classes:[{id:'class-A',name,gradeLabel:name,subjectName:name,academicYear:name,studentCount:3,active:false}]}],classCount:1,studentCount:3},accounts:{actor,users,page:2,total:45},archive:{actor,users:users.filter(x=>x.accountStatus==='archived')},deletions:{actor,users,deletionRequests:empty?[]:[{id:'request-A',user_id:'suspended-A',status:'pending'},{id:'request-B',user_id:'suspended-A',status:'processing',execution_started_at:'2026-12-01T00:00:00Z'},{id:'request-C',user_id:'suspended-A',status:'processing'}]},audit:{actor,users,auditEvents:empty?[]:[{action:name,actor_user_id:'actor',target_user_id:'teacher-A',details:{authored:name},outcome:name}]}};}
function schoolData(empty=false){return{schools:[{id:'school-A',name,school_code:name}],years:empty?[]:[{id:'year-A',status:'active',label:name}],teachers:empty?[]:['active','archived','ended'].map((membership_status,n)=>({membership_id:'membership-'+n,display_name:name,email:'fictional@example.invalid',membership_status,account_status:n===1?'suspended':'active',subjects:[{name}],classes:[{id:'class-A',name,subjectName:name,academicYear:name,isActive:n===0}]})),invitations:empty?[]:[{invitation_id:'invite-A',kind:'teacher',recipient_email:'fictional@example.invalid',school_name:name,subject_name:name,expires_at:'2026-12-10T10:00:00Z',expired:false,resend_allowed:true}]};}
function teacherData(empty=false){return{school:{name},teacher:{displayName:name,email:'fictional@example.invalid',subjects:empty?[]:[{name}],classes:empty?[]:[{id:'class-A',name,gradeLabel:name,subjectName:name,academicYear:name,isActive:false,students:[{displayName:name,email:'fictional@example.invalid'}]}]}};}
async function compare(t,module,scenarios){
 const current=await fixture(t,module),previous=baseline?await fixture(t,module,true):null;
 for(const data of scenarios){const result=await current.page.evaluate(data=>window.__copyRender(data),data);if(previous)assert.deepEqual(result,await previous.page.evaluate(data=>window.__copyRender(data),data));assert.equal(await current.page.evaluate(()=>Boolean(window.__bad)),false);}
 assert.deepEqual(current.errors,[]);assert.deepEqual(current.external,[]);if(previous){assert.deepEqual(previous.errors,[]);assert.deepEqual(previous.external,[]);}return current;
}
test('whole master-admin renderers preserve populated and empty markup, actions, protected state and hostile data',async t=>{
 const f=await compare(t,'admin',[masterData(),masterData(true)]);await expect(f.page.locator('#userRows')).toContainText('Հաշիվ չի գտնվել։');
});
test('whole school-admin renderer preserves roster, invitations, history and authored names',async t=>{
 const f=await compare(t,'school-admin',[schoolData(),schoolData(true)]);await expect(f.page.locator('#pendingMessage')).toHaveText('Սպասվող հրավերներ չկան։');
});
test('whole school-teacher renderer preserves roster counts, empty states and authored subject data',async t=>{
 const f=await compare(t,'school-teacher',[teacherData(),teacherData(true)]);await expect(f.page.locator('#teacherName')).toHaveText(name);
});
test('whole MFA module preserves states, factor controls, QR flow and plain hostile factor names',async t=>{
 const f=await compare(t,'admin-security',[{aal:'aal1',factors:[],enroll:true},{aal:'aal1',factors:[{id:'factor-A',friendly_name:name,factor_type:'totp',status:'verified'}]},{aal:'aal2',factors:[{id:'factor-A',friendly_name:name,factor_type:'totp',status:'verified'},{id:'factor-B',factor_type:'totp',status:'verified'}]}]);await expect(f.page.locator('#factorList button')).toHaveCount(2);
});
test('whole curriculum operator preserves forward, first activation and promotion scope and preview text',async t=>{
 const current=await fixture(t,'curriculum-transition'),previous=baseline?await fixture(t,'curriculum-transition',true):null;
 for(const plan of [transitionPlan(),firstActivationPlan(),promotionPlan()]){
  for(const f of [current,previous].filter(Boolean)){
   await f.page.locator('#planFile').setInputFiles({name:'fictional.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(plan))});await expect(f.page.locator('#previewBtn')).toBeEnabled();await f.page.locator('#previewBtn').click();await expect(f.page.locator('#prepareForm')).toBeVisible();
  }
  const snapshot=f=>f.page.evaluate(()=>Object.fromEntries(['scopeSummary','planIdentity','unitList','grantList','previewSummary','previewCounts','blockerList','transitionTitle','transitionSubtitle'].map(id=>[id,document.getElementById(id)?.outerHTML??null])));
  if(previous)assert.deepEqual(await snapshot(current),await snapshot(previous));await expect(current.page.locator('#operationMessage')).not.toContainText('private');
  for(const f of [current,previous].filter(Boolean))await f.page.locator('#newPlanBtn').click();
 }
 assert.deepEqual(current.errors,[]);assert.deepEqual(current.external,[]);if(previous){assert.deepEqual(previous.errors,[]);assert.deepEqual(previous.external,[]);}
});
