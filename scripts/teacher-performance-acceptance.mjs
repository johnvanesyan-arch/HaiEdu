import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium,expect as baseExpect} from '@playwright/test';
import {waitForRelease} from './wait-for-production-release.mjs';
import {installTeacherHomeReadiness} from './teacher-home-readiness.mjs';
import {openTeacherNavigation} from './teacher-navigation-qa.mjs';
import {openTeacherClassTab,openTeacherClassLegacyWorkflows} from './teacher-class-qa.mjs';
import {classPupilReadAllowed,teacherSentListReadAllowed} from './teacher-sent-qa-read.mjs';
const fixtureScope=process.env.TEACHER_PERF_SCOPE??'all';
const phase=process.env.TEACHER_PERF_PHASE??'baseline',site='https://www.haiedu.am';
// Assertion timeouts are independent of page.setDefaultTimeout. The old page
// routinely takes longer than Playwright's default five seconds to become usable.
const expect=baseExpect.configure({timeout:45000});
const fixture=JSON.parse(process.env.QA_TENANT_FIXTURES_JSON??'{}');
const config=await readFile(new URL('../web/config.js',import.meta.url),'utf8');
const url=config.match(/export const SUPABASE_URL = "([^"]+)"/)?.[1],key=config.match(/export const SUPABASE_PUBLISHABLE_KEY = "([^"]+)"/)?.[1];
const report={scope:'Read-only teacher performance',phase,fixtureScope,revision:process.env.GITHUB_SHA,startedAt:new Date().toISOString(),status:'running',samples:[],checks:[],profile:{browser:'Chromium',runner:'GitHub ubuntu-latest',viewport:'1365x950',cpu:'unthrottled shared runner',network:'CDP 4G: 150 ms latency, 1.6 Mbps down, 750 Kbps up',cold:'fresh browser context and HTTP cache',warm:'same context reload',iterations:10},budgets:{usefulHomeP95Ms:3000,selectedClassP95Ms:2000,loadedNavigationP95Ms:200}};
let browser,stage='preflight';const sessions=[];
function check(label,passed){report.checks.push({label,passed});if(!passed)throw Error(label);}
const quantile=(a,q)=>a.toSorted((a,b)=>a-b)[Math.ceil(a.length*q)-1];
async function save(){await mkdir('qa-results',{recursive:true});await writeFile('qa-results/teacher-performance.json',JSON.stringify(report,null,2));}
async function api(token,fn,body){const start=performance.now();const res=await fetch(`${url}/functions/v1/${fn}`,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});const raw=await res.text();return {status:res.status,data:JSON.parse(raw),ms:performance.now()-start,bytes:Buffer.byteLength(raw),serverTiming:res.headers.get('server-timing')};}
try{
 check('reviewed main and designated two-school fixtures',process.env.GITHUB_REF==='refs/heads/main'&&['baseline','after'].includes(phase)&&['all','A','B'].includes(fixtureScope)&&fixture.dedicatedQa===true&&fixture.A?.schoolId!==fixture.B?.schoolId);
 await waitForRelease({expectedCommit:process.env.GITHUB_SHA});
 browser=await chromium.launch({headless:true});
 for(const side of (fixtureScope==='all'?['A','B']:[fixtureScope])){
  stage=side+': login';const email=process.env[`QA_SCHOOL_${side}_TEACHER_EMAIL`],password=process.env[`QA_SCHOOL_${side}_TEACHER_PASSWORD`];
  check(side+': credentials configured',Boolean(email&&password));
  const login=await fetch(`${url}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),signal:AbortSignal.timeout(30000)});
  const session=await login.json();session.expires_at??=Math.floor(Date.now()/1000)+Number(session.expires_in);check(side+': designated teacher identity',login.ok&&session.user?.id===fixture[side].teacherId);sessions.push(session);
  const base=await api(session.access_token,'get-teacher-dashboard',{readMode:'directory'});check(side+': initial authorized directory',base.status===200&&base.data.classes.some(c=>c.id===fixture[side].classId));
  report.checks.push({label:side+': fixture size',active:base.data.directory.activeCount,archived:base.data.directory.archiveCount});
  const detail=await api(session.access_token,'get-teacher-dashboard',{readMode:'class',classId:fixture[side].classId});check(side+': authorized exact class',detail.status===200);const klass=detail.data.classes.find(c=>c.id===fixture[side].classId);
  const option=klass.unitOptions.find(x=>x.unitId!==klass.selectedUnit?.unitId&&!x.readOnlyHistory)??klass.unitOptions.find(x=>x.unitId!==klass.selectedUnit?.unitId);
  check(side+': unit-switch fixture exists',Boolean(option));
  const foreign=fixture[side==='A'?'B':'A'];const denied=await api(session.access_token,'get-teacher-dashboard',{selection:{assignmentId:foreign.assignmentId,curriculumReleaseId:foreign.curriculumReleaseId,unitId:foreign.unitId},readMode:'class',classId:foreign.classId});
  check(side+': foreign class denied',denied.status===403);
  let responseFixture=null;
  for(const c of base.data.classes.filter(c=>c.isActive)){
   const d=c.id===klass.id?detail:await api(session.access_token,'get-teacher-dashboard',{readMode:'class',classId:c.id});
   check(side+': response candidate authorized',d.status===200);
   for(const u of d.data.classes.find(x=>x.id===c.id).unitOptions.filter(u=>!u.readOnlyHistory)){
    const selection={assignmentId:u.assignmentId,curriculumReleaseId:u.curriculumReleaseId,unitId:u.unitId};
    const q=await api(session.access_token,'manage-written-work',{action:'queue',context:selection,payload:{state:'all',offset:0}});
    check(side+': response queue authorized',q.status===200);
    const work=q.data.queue.find(w=>['submitted','reviewed','changes_requested'].includes(w.state));
    if(work){responseFixture={classId:c.id,selection,workId:work.id,state:work.state};break;}
   }
   if(responseFixture)break;
  }
  report.responseFixtures??=[];report.responseFixtures.push({side,available:Boolean(responseFixture),state:responseFixture?.state??null});
  report.checks.push({label:side+': response fixture state',state:responseFixture?.state??'unavailable'});
  const sentContexts=[...klass.unitOptions.map(unit=>({assignmentId:unit.assignmentId??klass.assignmentId,curriculumReleaseId:unit.curriculumReleaseId,unitId:unit.unitId})),...(responseFixture?[responseFixture.selection]:[])];
  for(let iteration=0;iteration<10;iteration++){
   const context=await browser.newContext({viewport:{width:1365,height:950},serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:site,localStorage:[{name:`sb-${new URL(url).hostname.split('.')[0]}-auth-token`,value:JSON.stringify(session)}]}]}});
   await context.addInitScript(installTeacherHomeReadiness);
   let requests=[],blocked=0;const responses=new Map();const pageErrors=[];
   await context.route('**/functions/v1/**',route=>{const req=route.request(),fn=new URL(req.url()).pathname.split('/').pop();let b={};try{b=req.postDataJSON()??{};}catch{}
    const allowed=['get-teacher-dashboard','get-teacher-workspace','get-teacher-student','get-profile'].includes(fn)||(fn==='manage-student-invitation'&&b.action==='list')||classPupilReadAllowed(fn,b)||(fn==='manage-written-work'&&['queue','inspect'].includes(b.action))||(fn==='manage-teacher-feedback'&&['open','snippets'].includes(b.action))||(req.method()==='POST'&&new URL(req.url()).pathname==='/functions/v1/'+fn&&teacherSentListReadAllowed(fn,b,sentContexts));
    if(req.method()==='OPTIONS'||allowed)return route.continue();blocked++;return route.abort();});
   const page=await context.newPage();page.setDefaultTimeout(45000);page.on('pageerror',e=>pageErrors.push(e.name));
   const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:false});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1600000/8,uploadThroughput:750000/8});
   page.on('response',res=>responses.set(res.request(),res));
   page.on('request',req=>{const p=new URL(req.url()).pathname;if(p.includes('/functions/v1/')||p.includes('/rest/v1/'))requests.push(req);});
   async function measure(scenario,action,ready){stage=`${side}:${iteration}:${scenario}`;requests=[];const start=performance.now(),startEpochMs=Date.now();
    try{await action();await ready();}catch(error){
     // Allowlisted metadata only: no URL query, request/response body, headers,
     // credential, student identifier or raw assertion/error message.
     const calls=await Promise.all(requests.map(async req=>{const res=responses.get(req),rawId=await res?.headerValue('sb-request-id');return {endpoint:new URL(req.url()).pathname,status:res?.status()??null,ms:req.timing().responseEnd,requestId:/^[0-9a-f-]{36}$/i.test(rawId??'')?rawId:null,failed:Boolean(req.failure())};}));
     report.failedObservation={side,iteration,scenario,ms:performance.now()-start,milestone:scenario==='unit-switch'?'selected unit, visible roster and matching matrix title':scenario,calls};await save();throw error;
    }
    const ms=performance.now()-start;
    const calls=[];for(const req of requests){const res=await req.response();await res?.finished();const size=await req.sizes().catch(()=>({responseBodySize:0}));calls.push({endpoint:new URL(req.url()).pathname,ms:req.timing().responseEnd,status:res?.status(),bytes:size.responseBodySize,serverTiming:await res?.headerValue('server-timing')});}
    let readiness=null;
    if(['cold-home','warm-home'].includes(scenario)){
     await page.waitForFunction(()=>Number.isFinite(window.__haieduTeacherHomeTiming?.readyAtEpochMs),null,{timeout:5000});
     readiness=await page.evaluate(start=>({method:window.__haieduTeacherHomeTiming.version,ms:window.__haieduTeacherHomeTiming.readyAtEpochMs-start,
      navigation:(()=>{const n=performance.getEntriesByType('navigation')[0];return {responseEnd:n.responseEnd,domInteractive:n.domInteractive,domContentLoaded:n.domContentLoadedEventEnd};})(),
      resources:performance.getEntriesByType('resource').filter(e=>new URL(e.name).origin===location.origin||new URL(e.name).hostname==='esm.sh').slice(0,100).map(e=>({host:new URL(e.name).hostname,path:new URL(e.name).pathname,startTime:e.startTime,duration:e.duration,encodedBodySize:e.encodedBodySize,transferSize:e.transferSize}))}),startEpochMs);
     check(side+': exact visible Home milestone in sample '+iteration,Number.isFinite(readiness.ms)&&readiness.ms>=0&&readiness.ms<=Date.now()-startEpochMs+100);
    }
    report.samples.push({side,iteration,scenario,ms,...(readiness?{readiness}:{}),requestCount:calls.length,bytes:calls.reduce((n,c)=>n+c.bytes,0),calls});await save();
   }
   const homeReady=async()=>{await expect(page.locator('#dashboardPanel')).toBeVisible();await expect(page.locator('[data-today-refresh]')).toBeEnabled();await expect(page.locator('[data-today-time]')).toContainText('Ստուգված է՝');await expect(page.getByTestId('assignment-activity-refresh')).toBeEnabled();await expect(page.getByTestId('assignment-activity-time')).toContainText('Ստուգված է');};
   await measure('cold-home',()=>page.goto(site+'/teacher.html?view=home',{waitUntil:'domcontentloaded'}),homeReady);
   await measure('warm-home',()=>page.reload({waitUntil:'domcontentloaded'}),homeReady);
   await measure('classes',()=>openTeacherNavigation(page,'classes'),()=>expect(page.locator('#classList .teacher-class-button').filter({hasText:klass.name})).toBeVisible());
   await measure('archive',()=>openTeacherNavigation(page,'archive'),()=>expect(page.locator('.archive-group').first()).toBeVisible());
   await openTeacherNavigation(page,'classes');await expect(page.locator('#classList')).toBeVisible();
   const classReady=async()=>{if(klass.students?.length){await openTeacherClassTab(page,'students');await expect(page.locator('#rosterAnalyticsCard')).toBeVisible();}else await expect(page.getByTestId('teacher-class-panel-invites')).toBeVisible();};
   await measure('selected-class',()=>page.locator('#classList .teacher-class-button').filter({hasText:klass.name}).click(),classReady);
   await measure('unit-switch',()=>page.locator('#teacherUnitFilter').selectOption(option.curriculumReleaseId+':'+option.unitId),async()=>{await expect(page.locator('#teacherUnitFilter')).toHaveValue(option.curriculumReleaseId+':'+option.unitId);await classReady();await expect(page.locator('#matrixUnitTitle')).toHaveText(option.unitTitleHy);});
   // The preserved direct writer is now inside Assignments / Additional details.
   // Account for those user actions in the review journey, including Sent reads.
   await measure('review',async()=>{await openTeacherClassLegacyWorkflows(page);await page.locator('#teacherOpenWrittenWork').click();},()=>expect(page.locator('[data-writing-filter]')).toBeVisible());
   if(responseFixture){const responseUrl=new URL(site+'/teacher.html');responseUrl.searchParams.set('view','class');responseUrl.searchParams.set('class',responseFixture.classId);for(const [k,v] of Object.entries(responseFixture.selection))responseUrl.searchParams.set(({assignmentId:'assignment',curriculumReleaseId:'release',unitId:'unit'})[k],v);
   await page.goto(responseUrl.href,{waitUntil:'domcontentloaded'});await expect(page.locator('#institutionalSelectedName')).toBeVisible();await openTeacherClassLegacyWorkflows(page);await page.locator('#teacherOpenWrittenWork').click();await expect(page.locator('[data-writing-filter]')).toBeVisible();await page.locator('[data-writing-filter]').selectOption('all');const responseButton=page.locator('[data-writing-open="'+responseFixture.workId+'"]');await expect(responseButton).toBeVisible();
   await measure('response-open',()=>responseButton.click(),async()=>{await expect(page.locator('.written-submitted .written-response')).toBeVisible();await expect(page.locator('.written-submitted .written-response')).not.toBeEmpty();});
   }
   check(side+': no page errors in sample '+iteration,pageErrors.length===0);
   check(side+': no browser mutations in sample '+iteration,blocked===0);await context.close();
   console.log(`${side} sample ${iteration+1}/10 complete`);
  }
 }
 report.summary=[];
 for(const side of ['A','B'])for(const scenario of [...new Set(report.samples.map(s=>s.scenario))]){const rows=report.samples.filter(s=>s.side===side&&s.scenario===scenario);if(!rows.length)continue;report.summary.push({side,scenario,n:rows.length,p50Ms:quantile(rows.map(s=>s.ms),.5),p95Ms:quantile(rows.map(s=>s.ms),.95),medianRequests:quantile(rows.map(s=>s.requestCount),.5),medianBytes:quantile(rows.map(s=>s.bytes),.5)});}
 await waitForRelease({expectedCommit:process.env.GITHUB_SHA});check('production source unchanged after measurement',true);
 report.budgetResults=['cold-home','warm-home','selected-class','classes'].map(scenario=>{const rows=report.samples.filter(s=>s.scenario===scenario),limitMs=scenario==='selected-class'?2000:scenario==='classes'?200:3000,p95Ms=quantile(rows.map(s=>s.ms),.95);return {scenario,p95Ms,limitMs,met:p95Ms<=limitMs};});
 report.timingInstrumentation={legacy:'Node elapsed time until the current Playwright readiness assertions finish. Home now requires both activity and classes; earlier Home polling values used the narrower predicate.',readiness:'Visible dashboard + enabled class refresh and checked class snapshot + enabled activity refresh and checked activity snapshot, observed on an animation frame after DOM changes; whole navigation starts at the same Node action timestamp.',baseline:'Earlier reports may lack an exact DOM timestamp or use the narrower visible-home-today-v1 predicate. Compare exact Home readiness only within the same method version; do not claim a like-for-like improvement across v1 and v2.'};
 report.timingInstrumentation.classLayout='The Review scenario includes opening Assignments and Additional details plus its three scoped Sent lists. Empty classes use the visible Invitations panel rather than a hidden empty roster for class readiness. Those elapsed times are not directly comparable with pre-tab timings; Home uses the activity-and-classes v2 readiness milestone.';
 report.homeReadinessBudgetResults=['cold-home','warm-home'].map(scenario=>{const rows=report.samples.filter(s=>s.scenario===scenario),p95Ms=quantile(rows.map(s=>s.readiness.ms),.95);return {scenario,method:'visible-home-activity-classes-v2',n:rows.length,p95Ms,limitMs:3000,met:p95Ms<=3000,pollingP95Ms:quantile(rows.map(s=>s.ms),.95)};});
 report.status='passed';report.statusMeaning='All guarded read-only journeys completed; budgetResults separately records performance targets.';console.log(JSON.stringify(report.summary));
}catch(error){report.status='failed';report.failedStage=stage;report.errorName=error?.name;report.timeout=/timeout|timed out/i.test(error?.message??'');process.exitCode=1;console.error('Teacher performance acceptance failed at '+stage+' ('+report.errorName+', timeout='+report.timeout+')');}
finally{for(const s of sessions){let ok=false;try{ok=(await fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+s.access_token},signal:AbortSignal.timeout(30000)})).ok;}catch{}report.checks.push({label:'local QA session closed',passed:ok});if(!ok){report.status='failed';process.exitCode=1;}}await browser?.close();report.finishedAt=new Date().toISOString();await save();}
