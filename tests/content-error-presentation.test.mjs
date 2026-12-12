import test from 'node:test';
import assert from 'node:assert/strict';
import {errorTextHy} from '../web/interface-errors.hy.mjs';
import {rateLimitFallback} from '../web/rate-budget-feedback.mjs';
import {runContentUiSource,moduleSource,node,deferred,itemHarness} from './fixtures/content-session-harness.mjs';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const canary='PRIVATE content-provider detail: relation example_internal';
async function editor(){
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
 const client={auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}},functions:{invoke:async()=>({data:{error:canary,detail:canary}})}};
 return runContentUiSource(`(async()=>{${moduleSource('web/content.js')} return {contentErrorHy,contentErrorMessage,invoke};})()`,{document:{body:{dataset:{contentMode:'item'}},getElementById:get,querySelectorAll:()=>[]},window:{__haieduSupabaseClient:client,addEventListener(){}},location:{search:''},URLSearchParams,Response,clearContentDashboardCache(){}});
}
test('editor presents known codes and fixed local validations while unknown text remains private',async()=>{
 const e=await editor();
 assert.equal(e.contentErrorHy(canary),errorTextHy.operationFailed);
 assert.equal(e.contentErrorHy({toString(){throw Error('must not coerce');}}),errorTextHy.operationFailed);
 assert.equal(e.contentErrorHy('wrapped retirement_reason_required detail'), 'Արխիվացման պատճառը պարտադիր է։');
 for(const key of ['constructor','toString','__proto__'])assert.equal(e.contentErrorMessage(new Error(key)),errorTextHy.operationFailed);
 assert.equal(e.contentErrorMessage(new Error('Մուտքագրեք ճիշտ թվային արժեքը։')),'Մուտքագրեք ճիշտ թվային արժեքը։');
 assert.equal(e.contentErrorMessage(new Error('Մասնավոր չճանաչված սխալ։')),errorTextHy.operationFailed);
 assert.equal(e.contentErrorMessage({message:canary,code:'rate_limit_exceeded'}),rateLimitFallback);
 await assert.rejects(e.invoke('manage-content-quality',{action:'approve'}),error=>error.message===errorTextHy.operationFailed);
});
test('a late selected-item failure cannot replace the newer item or survive logout',async()=>{
 const h=await itemHarness();h.api.prepare({dirty:false});const first=h.api.selectItem('A'),second=h.api.selectItem('B');
 h.calls[1].resolve({data:{detail:{item:{id:'B'}}}});await second;
 h.get('detailPanel').innerHTML='B current detail';h.calls[0].reject(new Error(canary));await first;
 assert.equal(h.get('detailPanel').innerHTML,'B current detail');
 const third=h.api.selectItem('C');h.logout();h.calls[2].reject(new Error(canary));await third;
 assert.equal(h.get('detailPanel').innerHTML,'');
});
async function catalogue(){
 const summary=node(),reads=[];let listener;
 const api=await runContentUiSource(`(async()=>{${moduleSource('web/content-curriculum.js')}return {refreshData};})()`,{$:id=>id==='curriculumSummary'?summary:null,contentSupabase:{auth:{getSession:async()=>({data:{session:{user:{id:'current'}}}}),onAuthStateChange:f=>listener=f}},loadContentDashboard(){const d=deferred();reads.push(d);return d.promise;},window:{addEventListener(){}},document:{body:{dataset:{contentMode:'bank'}}},setTimeout,clearTimeout});
 return {api,summary,reads,auth:(event,session)=>listener(event,session)};
}
test('catalogue uses context fallback/rate and rejects late prior-account errors',async()=>{
 const h=await catalogue();let pending=h.api.refreshData();await flush();h.reads[0].reject(new Error(canary));await pending;
 assert.equal(h.summary.textContent,errorTextHy.contentUnavailable);
 pending=h.api.refreshData({force:true});await flush();h.reads[1].reject(new Error(canary));await pending;
 assert.equal(h.summary.textContent,errorTextHy.contentRefreshFailed);
 pending=h.api.refreshData();await flush();h.reads[2].reject({message:canary,code:'rate_limit_exceeded'});await pending;
 assert.equal(h.summary.textContent,rateLimitFallback);
 pending=h.api.refreshData();await flush();h.auth('SIGNED_OUT',null);h.summary.textContent='';h.reads[3].reject(new Error(canary));await pending;
 assert.equal(h.summary.textContent,'');
});
test('Home remediation keeps its request and navigation semantics with safe failure copy',async()=>{
 const message=Object.assign(node(),{style:{}}),calls=[];let result;
 const api=await runContentUiSource(`(()=>{${moduleSource('web/home-dashboard.js').replace(/^import\(.*$/gm,'')}return {startRequiredRemediation};})()`,{document:{getElementById:id=>id==='modeMessage'?message:null},window:{__haieduSupabaseClient:{auth:{onAuthStateChange(){}},functions:{invoke:async(name,options)=>{calls.push({name,options});return result;}}},location:{href:'home.html',search:''}},setTimeout(){},URLSearchParams});
 result={error:{message:canary},data:{messageHy:canary}};await api.startRequiredRemediation('skill-A');
 assert.equal(message.textContent,errorTextHy.remediationStartFailed);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{name:'start-learning-session',options:{body:{mode:'practice',targetSkillId:'skill-A'}}});
 result={data:{messageHy:canary}};await api.startRequiredRemediation('skill-A');assert.equal(message.textContent,errorTextHy.remediationStartFailed);
 result={error:{code:'rate_limit_exceeded',message:canary}};await api.startRequiredRemediation('skill-A');assert.equal(message.textContent,rateLimitFallback);
});
