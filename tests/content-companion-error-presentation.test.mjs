import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import * as interfaceErrors from '../web/interface-errors.hy.mjs';
import * as rateFeedback from '../web/rate-budget-feedback.mjs';
import {runContentUiSource,deferred,node} from './fixtures/content-session-harness.mjs';

const CANARY='PRIVATE_PROVIDER_DETAIL_CANARY_621e';
const unknown='unmapped_provider_failure_621e';

function source(path) {
  // Optional source-only before-proof: use exact retained blobs, never edit
  // the worktree or substitute the current helper for an old page module.
  const manifestPath=process.env.HAIEDU_COMPANION_BASELINE_MANIFEST;
  let text;
  if(manifestPath) {
    const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
    const sha=manifest.files[path];
    assert.match(sha,/^[a-f0-9]{64}$/);
    text=readFileSync(resolve(dirname(manifestPath),'blobs',sha),'utf8');
    assert.equal(createHash('sha256').update(text).digest('hex'),sha);
  } else text=readFileSync(path,'utf8');
  return text.replace(/^import .*;\n/gm,'');
}

function elements() {
  const nodes=new Map();
  const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  return {nodes,get};
}

async function guideHarness() {
  const {get}=elements(),calls=[];
  const client={auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}},
    functions:{invoke(name,{body}){const pending=deferred();calls.push({name,body,...pending});return pending.promise;}}};
  const api=await runContentUiSource(`(async()=>{${source('web/content-guides.js')}
    return {messageFor,invoke,showForSession,validationLabel};})()`,{
    ...interfaceErrors,document:{getElementById:get,querySelectorAll:()=>[],querySelector:()=>null},
    window:{__haieduSupabaseClient:client,location:{href:'https://fixture.invalid/content-guides',search:''},
      history:{replaceState(){},pushState(){}},addEventListener(){},scrollTo(){}},
    URL,URLSearchParams,setTimeout,confirm:()=>true,
  });
  return {api,get,calls};
}

async function reviewHarness() {
  const calls=[],inserted=[];
  let selected='fixture-item';
  const anchor={insertAdjacentElement(_position,element){inserted.push(element);}};
  const panel={querySelector:selector=>selector==='.detail-heading'?{}:selector==='#contentDecisionSection'?anchor:null,
    querySelectorAll:()=>[]};
  const client={auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}},
    functions:{invoke(name,{body}){const pending=deferred();calls.push({name,body,...pending});return pending.promise;}}};
  const api=await runContentUiSource(`(async()=>{${source('web/content-review-workflow.js')}
    return {reviewHistoryErrorHy,enhanceSelectedItem};})()`,{
    ...interfaceErrors,window:{__haieduSupabaseClient:client,dispatchEvent(){}},
    document:{body:{dataset:{}},getElementById:id=>id==='detailPanel'?panel:null,
      querySelector:()=>({dataset:{id:selected}}),createElement:()=>({dataset:{},innerHTML:''})},
    Response,URLSearchParams,location:{search:''},setTimeout,clearTimeout,
    CustomEvent:class {constructor(type){this.type=type;}},
  });
  return {api,calls,inserted,select:id=>{selected=id;}};
}

async function evidenceHarness() {
  const {get}=elements(),calls=[];
  let listener;
  const api=await runContentUiSource(`(async()=>{${source('web/content-evidence-page.js')}
    return {evidenceErrorHy,loadEvidence,snapshot:()=>currentAnalytics};})()`,{
    ...interfaceErrors,$:get,contentSupabase:{auth:{onAuthStateChange:fn=>{listener=fn;}}},
    mountContentWorkspace:async()=>{},invokeContent(name,body){const pending=deferred();calls.push({name,body,...pending});return pending.promise;},
  });
  return {api,get,calls,logout:()=>listener('SIGNED_OUT',null),select:unit=>{get('evidenceUnit').value=unit;return api.loadEvidence();}};
}

test('guide presentation maps known wrapped codes and treats unknown/prototype values as fixed feedback',async()=>{
  const {api}=await guideHarness();
  assert.equal(api.messageFor({code:'mfa_required',message:CANARY}),
    'Այս գործողության համար հաստատեք բազմագործոն մուտքը (MFA)։');
  assert.equal(api.messageFor(new Error('wrapped: stale_authoring_version: '+CANARY)),
    'Ուղեցույցը մինչ այդ փոխվել է։ Թարմացրեք տվյալները և նորից փորձեք։');
  for(const value of [new Error(CANARY),unknown,'constructor','toString',{code:unknown,message:CANARY},
    {code:{toString(){throw Error('provider_code_coerced');}}}]) {
    assert.equal(api.messageFor(value),interfaceErrors.errorTextHy.operationFailed);
  }
});

test('guide transport retains machine code/detail/validation while the visible access failure is safe and retry stays explicit',async()=>{
  const h=await guideHarness();
  const transport=h.api.invoke({action:'list'});
  h.calls[0].resolve({data:null,error:{message:'functions_http_error',context:{json:async()=>({error:unknown,detail:CANARY,validation:{errors:['source_title_missing']}})}}});
  await assert.rejects(transport,error=>{
    assert.equal(error.code,unknown);assert.equal(error.message,CANARY);
    assert.equal(error.validation.errors[0],'source_title_missing');
    assert.equal(h.api.messageFor(error),interfaceErrors.errorTextHy.operationFailed);return true;
  });
  const denied=h.api.showForSession({user:{id:'fixture-author'}});
  h.calls[1].reject(new Error(CANARY));await denied;
  assert.equal(h.get('authMessage').textContent,interfaceErrors.errorTextHy.operationFailed);
  assert.equal(h.get('guideConsole').classList.contains('hidden'),true);
  assert.equal(h.calls.length,2,'no automatic retry');
  const retry=h.api.showForSession({user:{id:'fixture-author'}});
  h.calls[2].resolve({data:{guides:[],actor:{role:'content_admin'}},error:null});await retry;
  assert.equal(h.get('authMessage').textContent,'');
  assert.equal(h.get('guideConsole').classList.contains('hidden'),false);
});

test('guide rate refusal keeps its existing reviewed wait message',async()=>{
  const {api}=await guideHarness();
  const error={code:'rate_limit_exceeded',rateFeedback:true,retryAfterSeconds:13,message:CANARY};
  assert.equal(api.messageFor(error),rateFeedback.rateLimitMessage(error));
});

test('guide QA labels ignore prototype properties while retaining technical codes and parameter formatting',async()=>{
  const {api}=await guideHarness();
  assert.equal(api.validationLabel('source_title_missing'),'Աղբյուրի վերնագիրը նշված չէ։');
  for(const code of ['constructor','toString','__proto__','unmapped_technical_qa_code']) {
    assert.equal(api.validationLabel(code),code);
  }
  assert.equal(api.validationLabel('placeholder_not_allowed:qaSlot'),'Չթույլատրված տեղապահ՝ qaSlot։');
  assert.equal(api.validationLabel('variant_parameter_missing:qaValue'),'Ընտրված հարցում չկա qaValue պարամետրը։');
});

test('review history preserves only mapped codes or its own fixed labels, without provider coercion',async()=>{
  const {api}=await reviewHarness();
  const known='Հարցը չի գտնվել։';
  assert.equal(api.reviewHistoryErrorHy(CANARY,'item_not_found'),known);
  assert.equal(api.reviewHistoryErrorHy(known),known,'a mapped failure survives the final catch');
  assert.equal(api.reviewHistoryErrorHy(CANARY,unknown),interfaceErrors.errorTextHy.reviewHistoryLoadFailed);
  assert.equal(api.reviewHistoryErrorHy({toString(){throw Error('provider_detail_coerced');}}),interfaceErrors.errorTextHy.reviewHistoryLoadFailed);
  for(const code of ['constructor','toString','__proto__'])assert.equal(api.reviewHistoryErrorHy(code),interfaceErrors.errorTextHy.reviewHistoryLoadFailed);
});

test('review history renders safe provider/network errors and preserves known item feedback',async()=>{
  for(const [result,expected] of [
    [{data:{error:unknown,detail:CANARY},error:null},interfaceErrors.errorTextHy.reviewHistoryLoadFailed],
    [{data:{error:'item_not_found',detail:CANARY},error:null},'Հարցը չի գտնվել։'],
    [new Error(CANARY),interfaceErrors.errorTextHy.reviewHistoryLoadFailed],
  ]) {
    const h=await reviewHarness(),pending=h.api.enhanceSelectedItem();
    if(result instanceof Error)h.calls[0].reject(result);else h.calls[0].resolve(result);
    await pending;assert.equal(h.inserted.length,1);
    assert.ok(h.inserted[0].innerHTML.includes(expected));
    assert.ok(!h.inserted[0].innerHTML.includes(CANARY));
    assert.ok(!h.inserted[0].innerHTML.includes(unknown));
    assert.equal(h.calls.length,1,'no mutation or automatic retry');
  }
});

test('review history rate feedback remains first and a changed selection suppresses a late failure',async()=>{
  const h=await reviewHarness(),pending=h.api.enhanceSelectedItem();
  h.calls[0].resolve({data:{error:'rate_limit_exceeded',retryAfterSeconds:11},error:null});await pending;
  const expected=rateFeedback.rateLimitMessage({code:'rate_limit_exceeded',retryAfterSeconds:11});
  assert.ok(h.inserted[0].innerHTML.includes(expected));
  const stale=await reviewHarness(),late=stale.api.enhanceSelectedItem();
  stale.select('another-item');stale.calls[0].reject(new Error(CANARY));await late;
  assert.equal(stale.inserted.length,0);
});

test('evidence errors map known codes and reject unknown or prototype detail',async()=>{
  const {api}=await evidenceHarness();
  assert.equal(api.evidenceErrorHy(new Error('wrapped: invalid_unit_code: '+CANARY)),
    'Ընտրված բաժնի կոդը վավեր չէ։ Թարմացրեք էջը և կրկին ընտրեք բաժինը։');
  for(const value of [new Error(CANARY),unknown,'constructor','toString',{code:unknown,message:CANARY},
    {toString(){throw Error('provider_object_coerced');}}])assert.equal(api.evidenceErrorHy(value),interfaceErrors.errorTextHy.pilotEvidenceLoadFailed);
});

test('evidence rendered failure clears metrics, uses fixed feedback, and permits an explicit retry',async()=>{
  const h=await evidenceHarness(),pending=h.select('UNIT-ONE');
  h.calls[0].reject(new Error(CANARY));await pending;
  assert.equal(h.get('evidenceMessage').textContent,interfaceErrors.errorTextHy.pilotEvidenceLoadFailed);
  assert.equal(h.get('evidenceMetrics').innerHTML,'');assert.equal(h.api.snapshot(),null);
  assert.equal(h.calls.length,1);
  const retry=h.select('UNIT-ONE');h.calls[1].resolve({analytics:{unitCode:'UNIT-ONE',integrity:{exposureCount:3},items:[]}});await retry;
  assert.equal(h.get('evidenceMessage').textContent,'');assert.equal(h.api.snapshot().unitCode,'UNIT-ONE');
  assert.match(h.get('evidenceMetrics').innerHTML,/<strong>3<\/strong>/);
});

test('evidence rate feedback and logout discard keep their original behavior',async()=>{
  const h=await evidenceHarness(),pending=h.select('UNIT-ONE');
  const error={code:'rate_limit_exceeded',rateFeedback:true,retryAfterSeconds:7,message:CANARY};
  h.calls[0].reject(error);await pending;
  assert.equal(h.get('evidenceMessage').textContent,rateFeedback.rateLimitMessage(error));
  const late=h.select('UNIT-ONE');h.logout();h.calls[1].reject(new Error(CANARY));await late;
  assert.equal(h.get('evidenceMessage').textContent,'');assert.equal(h.get('evidenceMetrics').innerHTML,'');
});
