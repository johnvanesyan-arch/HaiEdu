import test from 'node:test';
import assert from 'node:assert/strict';
import {
 MAX_TRANSITION_BYTES,RECOVERY_VERSION,TRANSITION_BLOCKERS,TransitionInputError,
 parsePlan,parseRecovery,validateTransitionPlan,validatePreview,validateCommit,
 preparePacket,serializePacket,classifyFailure,createTransitionModel,
} from '../web/curriculum-transition-model.mjs';
const id=n=>'a0000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const owner={actorId:id(900),projectId:'9'.repeat(64)};
const grant=n=>({studentId:id(100+n),enrollmentId:id(200+n),unitId:id(4),versionId:id(300),fingerprint:'c'.repeat(64),sourceSessionId:id(400+n)});
const plan=()=>({subjectProgramId:id(1),fromReleaseId:id(2),toReleaseId:id(3),unitIds:[id(4)],direction:'forward',targetStatus:'pilot',plannedGrants:[grant(1),grant(2)]});
const firstActivation=()=>({...plan(),fromReleaseId:null,direction:'first_activation',plannedGrants:[]});
const promotion=()=>({...plan(),fromReleaseId:id(3),direction:'promotion',targetStatus:'production',plannedGrants:[]});
const counts=()=>({activeContexts:2,historicalLearners:2,unfinishedWork:0,plannedGrants:2});
const preview=()=>({version:'curriculum-transition-v1',action:'preview',readOnly:true,executionAllowed:false,stateSha256:'a'.repeat(64),historySha256:'b'.repeat(64),counts:counts(),blockingReasons:[],ready:true});
const packet=()=>preparePacket(plan(),preview(),{...owner,reason:'  Fictional two-school transition.  ',requestId:id(999)});
const receipt=payload=>({version:'curriculum-transition-v1',action:'commit',idempotent:false,receipt:{id:id(998),requestId:payload.requestId,
 scope:Object.fromEntries(Object.entries(payload).filter(([key])=>['subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus'].includes(key))),
 counts:counts(),beforeStateSha256:payload.expectedStateSha256,postStateSha256:'d'.repeat(64),historySha256:'b'.repeat(64),createdAt:'2026-12-10T10:01:02.123456+00:00'}});
const bad=(fn,code)=>assert.throws(fn,error=>error instanceof TransitionInputError&&(!code||error.code===code));
function readyModel(){let calls=0;const m=createTransitionModel({...owner,randomUUID:()=>id(1000+(++calls))});m.setPlan(plan());m.beginPreview();m.acceptPreview(preview());return {m,calls:()=>calls};}

test('prepared plan is a detached immutable subject-neutral operation',()=>{
 const original=plan(),parsed=validateTransitionPlan(original);original.unitIds.push(id(7));original.plannedGrants[0].studentId=id(9999);
 assert.deepEqual(parsed,plan());assert.ok(Object.isFrozen(parsed.plannedGrants[0]));
 for(let n=0;n<4;n++){const p=plan();p.subjectProgramId=id(10+n);p.fromReleaseId=id(20+n);p.toReleaseId=id(30+n);p.direction=n%2?'rollback':'forward';p.targetStatus=n%2?'production':'pilot';assert.deepEqual(parsePlan(JSON.stringify(p)),p);}
});

test('first activation keeps the seven-key pilot-only no-source/no-grant contract and existing recovery format',()=>{
 const p=parsePlan(JSON.stringify(firstActivation()));assert.deepEqual(p,firstActivation());assert.ok(Object.isFrozen(p.unitIds));
 const prepared=preparePacket(p,preview(),{...owner,reason:'First fictional pilot activation',requestId:id(777)});
 assert.equal(prepared.version,RECOVERY_VERSION);assert.equal(prepared.payload.fromReleaseId,null);assert.deepEqual(prepared.payload.plannedGrants,[]);
 assert.deepEqual(parseRecovery(serializePacket(prepared),owner),prepared);
 assert.deepEqual(parseRecovery(serializePacket(packet()),owner),packet(),'Old recovery packets remain valid');
 for(const change of [{fromReleaseId:id(2)},{fromReleaseId:'00000000-0000-0000-0000-000000000000'},{fromReleaseId:undefined},
  {plannedGrants:[grant(1)]},{targetStatus:'production'},{direction:'activate'},{direction:'forward'},{operation:'first_activation'},{actorId:owner.actorId}])bad(()=>validateTransitionPlan({...p,...change}));
 const result=receipt(prepared.payload);assert.deepEqual(validateCommit(result,prepared.payload),result);
 for(const change of [{fromReleaseId:id(2)},{direction:'forward'},{targetStatus:'production'}])bad(()=>validateCommit({...result,receipt:{...result.receipt,scope:{...result.receipt.scope,...change}}},prepared.payload));
});

test('first-activation unknown outcome remains exact and sticky through recovery and later refusal',()=>{
 let ids=0;const m=createTransitionModel({...owner,randomUUID:()=>id(1000+(++ids))});
 m.setPlan(firstActivation());m.beginPreview();m.acceptPreview(preview());m.prepare('First fictional pilot');
 const original=m.exportRecovery(),sent=m.beginSend();m.settleFailure({code:'curriculum_transition_service_unavailable',status:503});
 assert.equal(m.state.phase,'unknown');bad(()=>m.setPlan(plan()));bad(()=>m.reset());
 assert.equal(m.continueOriginal(),sent);m.settleFailure({code:'curriculum_transition_busy',status:503});
 assert.equal(m.state.phase,'unknown');assert.equal(m.exportRecovery(),original);assert.equal(ids,1);
 const imported=createTransitionModel({...owner,randomUUID:()=>{throw Error('No new request');}});imported.importRecovery(original);
 assert.equal(imported.state.phase,'unknown');assert.deepEqual(imported.continueOriginal(),sent);
 imported.settleSuccess({...receipt(sent),idempotent:true});assert.equal(imported.state.phase,'completed');
});

test('same-release promotion is production-only and retains server readiness with existing history and unfinished work',()=>{
 const p=validateTransitionPlan({...promotion(),fromReleaseId:id(3).toUpperCase()});assert.equal(p.direction,'promotion');
 const observation={...preview(),counts:{activeContexts:2,historicalLearners:4,unfinishedWork:3,plannedGrants:0}};
 const prepared=preparePacket(p,observation,{...owner,reason:'Fictional same-release promotion',requestId:id(777)});
 assert.equal(prepared.version,RECOVERY_VERSION);assert.deepEqual(parseRecovery(serializePacket(prepared),owner),prepared);
 assert.deepEqual(validateCommit(receipt(prepared.payload),prepared.payload),receipt(prepared.payload));
 for(const change of [{fromReleaseId:id(2)},{fromReleaseId:null},{fromReleaseId:undefined},{toReleaseId:id(2)},
  {targetStatus:'pilot'},{plannedGrants:[grant(1)]},{direction:'promote'},{operation:'promotion'}])bad(()=>validateTransitionPlan({...promotion(),...change}));
 bad(()=>preparePacket(p,{...observation,ready:false,blockingReasons:['activation_gates_incomplete']},{...owner,reason:'Missing required gate',requestId:id(777)}));
 for(const change of [{fromReleaseId:id(2)},{toReleaseId:id(2)},{targetStatus:'pilot'}])bad(()=>validateCommit({...receipt(prepared.payload),receipt:{...receipt(prepared.payload).receipt,scope:{...receipt(prepared.payload).receipt.scope,...change}}},prepared.payload));
});

test('promotion lost-outcome recovery never invents a new request and remains compatible with old and first-activation packets',()=>{
 let ids=0;const m=createTransitionModel({...owner,randomUUID:()=>id(2000+(++ids))});m.setPlan(promotion());m.beginPreview();m.acceptPreview(preview());m.prepare('Fictional promotion');
 const original=m.exportRecovery(),sent=m.beginSend();m.settleFailure({code:'curriculum_transition_service_unavailable',status:503});
 bad(()=>m.setPlan(plan()));bad(()=>m.reset());assert.equal(m.continueOriginal(),sent);m.settleFailure({code:'curriculum_transition_busy',status:503});
 assert.equal(m.state.phase,'unknown');assert.equal(m.exportRecovery(),original);assert.equal(ids,1);
 const imported=createTransitionModel({...owner,randomUUID:()=>{throw Error('No fresh request');}});imported.importRecovery(original);
 assert.deepEqual(imported.continueOriginal(),sent);imported.settleSuccess({...receipt(sent),idempotent:true});assert.equal(imported.state.phase,'completed');
 assert.deepEqual(parseRecovery(serializePacket(packet()),owner),packet());
 const first=preparePacket(firstActivation(),preview(),{...owner,reason:'First fixture',requestId:id(778)});assert.deepEqual(parseRecovery(serializePacket(first),owner),first);
});

test('extra authority/selectors, missing fields and getters cannot enter a plan',()=>{
 for(const key of ['actorId','session_id','aal','token','url','action','requestId','reason','expectedStateSha256'])bad(()=>parsePlan(JSON.stringify({...plan(),[key]:'private-canary'})),'transition_plan_invalid');
 for(const key of Object.keys(plan())){const p=plan();delete p[key];bad(()=>validateTransitionPlan(p));}
 let read=0;const p=plan();Object.defineProperty(p,'plannedGrants',{get(){read++;throw Error('must_not_read');}});bad(()=>validateTransitionPlan(p));assert.equal(read,0);
 for(const value of [null,[],true,'{}',new Date()])bad(()=>validateTransitionPlan(value));
});

test('duplicate normalized units or learner contexts and out-of-scope grants fail closed',()=>{
 const p=plan();p.unitIds.push(p.unitIds[0].toUpperCase());bad(()=>validateTransitionPlan(p));
 const q=plan();q.plannedGrants.push({...q.plannedGrants[0],studentId:q.plannedGrants[0].studentId.toUpperCase()});bad(()=>validateTransitionPlan(q));
 for(const change of [{unitId:id(800)},{fingerprint:'A'.repeat(64)},{sourceSessionId:null},{actorId:id(900)}]){const r=plan();r.plannedGrants[0]={...r.plannedGrants[0],...change};bad(()=>validateTransitionPlan(r));}
 for(const units of [[],Array.from({length:10001},(_,n)=>id(n+1))])bad(()=>validateTransitionPlan({...plan(),unitIds:units}));
 const hole=plan();delete hole.unitIds[0];bad(()=>validateTransitionPlan(hole));
});

test('UTF-8 file boundary and whole request envelope are independently bounded',()=>{
 const text=JSON.stringify(plan()),length=new TextEncoder().encode(text).byteLength;
 assert.deepEqual(parsePlan(' '.repeat(MAX_TRANSITION_BYTES-length)+text),plan());
 bad(()=>parsePlan(' '.repeat(MAX_TRANSITION_BYTES-length+1)+text));
 const p=plan();p.plannedGrants=Array.from({length:10000},(_,n)=>({...grant(n),studentId:id(n+10000),enrollmentId:id(n+30000)}));
 bad(()=>validateTransitionPlan(p));
 // Find a real manifest whose preview fits but whose commit/recovery does not.
 let lo=0,hi=10000;
 while(lo+1<hi){const mid=Math.floor((lo+hi)/2),candidate={...p,plannedGrants:p.plannedGrants.slice(0,mid)};if(new TextEncoder().encode(JSON.stringify({action:'preview',payload:candidate})).byteLength<=MAX_TRANSITION_BYTES)lo=mid;else hi=mid;}
 const near={...p,plannedGrants:p.plannedGrants.slice(0,lo)};validateTransitionPlan(near);
 bad(()=>preparePacket(near,preview(),{...owner,reason:'ա'.repeat(2000),requestId:id(999)}),'transition_preparation_invalid');
});

test('preview is advisory, exact-shaped and accepts only fixed blockers',()=>{
 assert.deepEqual(validatePreview(preview()),preview());
 for(const code of TRANSITION_BLOCKERS){const p={...preview(),blockingReasons:[code],ready:false};assert.equal(validatePreview(p).ready,false);}
 for(const change of [{executionAllowed:true},{readOnly:false},{ready:false},{blockingReasons:['private-diagnostic-canary'],ready:false},{counts:{...counts(),learnerId:id(55)}},{counts:{...counts(),unfinishedWork:-1}},{rawReason:'private-canary'}])bad(()=>validatePreview({...preview(),...change}),'transition_preview_invalid');
});

test('preparation freezes exactly one reason/request and refuses blocked or invalid reasons',()=>{
 const reason='  Keep the original result.\n  ',prepared=preparePacket(plan(),preview(),{...owner,reason,requestId:id(777)});
 assert.equal(prepared.payload.reason,reason);assert.equal(prepared.payload.requestId,id(777));assert.equal(prepared.payload.expectedStateSha256,preview().stateSha256);
 assert.equal(Object.keys(prepared).sort().join(','),'actorId,payload,projectId,version');
 for(const reason of ['', ' '.repeat(50), 'x\u0000y','\ud800','\udc00','x'.repeat(2001),'😀'.repeat(2001)])bad(()=>preparePacket(plan(),preview(),{...owner,reason,requestId:id(777)}));
 assert.equal(preparePacket(plan(),preview(),{...owner,reason:'😀'.repeat(2000),requestId:id(777)}).payload.reason.length,4000);
 bad(()=>preparePacket(plan(),{...preview(),blockingReasons:['planned_grants_not_exact'],ready:false},{...owner,reason:'x'}));
});

test('recovery is owner/project-bound, token-free, compact and cannot select an endpoint',()=>{
 const p=packet(),text=serializePacket(p);assert.deepEqual(parseRecovery(text,owner),p);assert.equal(p.version,RECOVERY_VERSION);
 bad(()=>parseRecovery(text,{...owner,actorId:id(901)}),'transition_recovery_owner_mismatch');
 bad(()=>parseRecovery(text,{...owner,projectId:'8'.repeat(64)}),'transition_recovery_owner_mismatch');
 for(const change of [{url:'https://private.invalid'},{token:'secret'},{action:'preview'},{version:'future'},{actorId:'00000000-0000-0000-0000-000000000000'}])bad(()=>parseRecovery(JSON.stringify({...p,...change}),owner));
 bad(()=>parseRecovery(JSON.stringify({...p,payload:{...p.payload,sessionId:id(700)}}),owner));
 assert.doesNotMatch(text,/access_token|refresh_token|authorization|https?:|session_id|service_role/);
});

test('receipt must match original request, scope and preview hash without private additions',()=>{
 const payload=packet().payload,result=receipt(payload);assert.deepEqual(validateCommit(result,payload),result);
 assert.equal(validateCommit({...result,idempotent:true},payload).idempotent,true);
 for(const change of [{requestId:id(100)},{beforeStateSha256:'e'.repeat(64)},{scope:{...result.receipt.scope,toReleaseId:id(888)}},{createdAt:'invalid'},{reason:'private-canary'},{counts:{...counts(),plannedGrants:1.5}}])bad(()=>validateCommit({...result,receipt:{...result.receipt,...change}},payload),'transition_receipt_invalid');
 bad(()=>validateCommit({...result,debug:'private-canary'},payload));
 const upper={...result,receipt:{...result.receipt,requestId:payload.requestId.toUpperCase(),scope:{...result.receipt.scope,unitIds:result.receipt.scope.unitIds.map(x=>x.toUpperCase())}}};assert.ok(validateCommit(upper,payload));
});

test('only exact known code/status pairs prove refusal; generic or malformed responses stay unknown',()=>{
 for(const [code,status] of [['curriculum_transition_busy',503],['curriculum_transition_stale',409],['curriculum_transition_blocked',409],['rate_limit_exceeded',429],['curriculum_transition_forbidden',403],['rate_budget_unavailable',503]])assert.equal(classifyFailure({code,status}),'refused');
 assert.equal(classifyFailure({code:'curriculum_transition_idempotency_conflict',status:409}),'conflict');
 for(const value of [{},{code:'curriculum_transition_service_unavailable',status:503},{code:'curriculum_transition_busy',status:200},{code:'private-diagnostic-canary',status:500},{code:'rate_limit_exceeded',status:'429'},{code:'AbortError',status:0}])assert.equal(classifyFailure(value),'unknown');
});

test('preview never submits; preparation and double-send gates generate one request ID',()=>{
 const {m,calls}=readyModel();assert.equal(calls(),0);const p=m.prepare('Fictional confirmed operation.');assert.equal(calls(),1);
 bad(()=>m.prepare('second'));const sent=m.beginSend();assert.equal(sent,p.payload);bad(()=>m.beginSend());bad(()=>m.reset());bad(()=>m.setPlan(plan()));assert.equal(calls(),1);
 m.settleSuccess(receipt(sent));assert.equal(m.state.phase,'completed');assert.ok(Object.isFrozen(m.state.result.receipt));
});

test('an edited unsent plan invalidates ready preview and preparation',()=>{
 const {m}=readyModel();m.prepare('unsent');const updated={...plan(),targetStatus:'production'};m.setPlan(updated);
 assert.equal(m.state.phase,'editing');assert.equal(m.state.preview,null);assert.equal(m.state.packet,null);bad(()=>m.beginSend());bad(()=>m.prepare('must preview'));
});

test('a definite first-send refusal requires acknowledgement before a new preview',()=>{
 const {m,calls}=readyModel();m.prepare('first');m.beginSend();m.settleFailure({code:'curriculum_transition_stale',status:409});
 assert.equal(m.canReviewAgain,true);bad(()=>m.setPlan(plan()));bad(()=>m.reset());bad(()=>m.reviewAgain());
 m.reviewAgain(true);assert.equal(m.state.phase,'editing');assert.equal(m.state.packet,null);m.beginPreview();m.acceptPreview({...preview(),stateSha256:'f'.repeat(64)});m.prepare('new explicit request');assert.equal(calls(),2);
});

test('unknown outcome retains identical bytes and blocks new IDs even after a later busy/forbidden refusal',()=>{
 const {m,calls}=readyModel();m.prepare('original reason');const original=m.exportRecovery(),payload=m.beginSend();m.settleFailure({code:'curriculum_transition_service_unavailable',status:503});
 assert.equal(m.state.phase,'unknown');assert.equal(m.canReviewAgain,false);bad(()=>m.setPlan(plan()));bad(()=>m.reset());bad(()=>m.prepare('new'));bad(()=>m.reviewAgain(true));
 for(const failure of [{code:'curriculum_transition_busy',status:503},{code:'curriculum_transition_forbidden',status:403},{code:'rate_limit_exceeded',status:429}]){assert.equal(m.continueOriginal(),payload);m.settleFailure(failure);assert.equal(m.state.phase,'unknown');assert.equal(m.exportRecovery(),original);assert.equal(m.canReviewAgain,false);}
 assert.equal(calls(),1);m.continueOriginal();m.settleSuccess({...receipt(payload),idempotent:true});assert.equal(m.state.phase,'completed');
});

test('importing recovery never sends and remains uncertain under current MFA until explicit continuation',()=>{
 const saved=serializePacket(packet()),m=createTransitionModel({...owner,randomUUID:()=>{throw Error('must not invent request');}});
 m.importRecovery(saved);assert.equal(m.state.phase,'unknown');assert.equal(m.exportRecovery(),saved);bad(()=>m.beginSend());
 const payload=m.continueOriginal();assert.deepEqual(payload,packet().payload);m.settleFailure({code:'curriculum_transition_stale',status:409});assert.equal(m.state.phase,'unknown');assert.equal(m.canReviewAgain,false);
});

test('malformed success is unknown, and idempotency conflict cannot be reset or silently retried',()=>{
 const {m}=readyModel();m.prepare('x');m.beginSend();m.settleSuccess({version:'curriculum-transition-v1',action:'commit',idempotent:false,receipt:{}});assert.equal(m.state.phase,'unknown');
 m.continueOriginal();m.settleFailure({code:'curriculum_transition_idempotency_conflict',status:409});assert.equal(m.state.phase,'conflict');assert.equal(m.canReviewAgain,false);bad(()=>m.continueOriginal());bad(()=>m.reset());bad(()=>m.setPlan(plan()));assert.ok(m.exportRecovery());
});
