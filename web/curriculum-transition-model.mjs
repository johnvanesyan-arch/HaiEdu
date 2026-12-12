// Browser-only transition contracts. Authority and atomicity stay with the API.
// No credentials, DOM, storage, automatic request or retry belongs here.
export const TRANSITION_VERSION = 'curriculum-transition-v1';
export const RECOVERY_VERSION = 'curriculum-transition-recovery-v1';
export const MAX_TRANSITION_BYTES = 1024 * 1024;
const commonKeys = ['subjectProgramId','fromReleaseId','toReleaseId','unitIds','direction','targetStatus','plannedGrants'];
const commitKeys = [...commonKeys,'requestId','reason','expectedStateSha256'];
const scopeKeys = commonKeys.filter(key => key !== 'plannedGrants');
const grantKeys = ['studentId','enrollmentId','unitId','versionId','fingerprint','sourceSessionId'];
const countKeys = ['activeContexts','historicalLearners','unfinishedWork','plannedGrants'];
export const TRANSITION_BLOCKERS = Object.freeze([
 'release_scope_invalid','whole_release_unit_scope_required','release_status_invalid',
 'incomplete_activation_metadata','prepopulated_activation_metadata','release_lineage_invalid',
 'active_delivery_claim_invalid','activation_gates_incomplete','target_delivery_dates_invalid',
 'frozen_content_reference_unavailable','unbound_historical_provenance',
 'unfinished_work_requires_disposition','outstanding_upload_lease','existing_mapping_invalid',
 'target_prerequisite_unresolved','planned_grants_not_exact',
 'first_activation_not_first','first_activation_history_present',
]);
const blockerSet = new Set(TRANSITION_BLOCKERS);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const actorUuid = value => uuid(value) && value.toLowerCase() !== '00000000-0000-0000-0000-000000000000';
const sha = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
 && [null,Object.prototype].includes(Object.getPrototypeOf(value));
const exact = (value, keys) => record(value) && Reflect.ownKeys(value).length === keys.length
 && keys.every(key => Object.hasOwn(value,key) && Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));
const array = value => Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1
 && Array.from({length:value.length},(_,i) => Object.getOwnPropertyDescriptor(value,String(i))).every(d => d && Object.hasOwn(d,'value'));
const freeze = value => { if (value && typeof value === 'object') { for (const entry of Object.values(value)) freeze(entry); Object.freeze(value); } return value; };
const copy = value => freeze(JSON.parse(JSON.stringify(value)));
const bytes = text => new TextEncoder().encode(text).byteLength;
const fits = value => bytes(JSON.stringify(value)) <= MAX_TRANSITION_BYTES;
export class TransitionInputError extends Error {
 constructor(code) { super(code); this.name='TransitionInputError'; this.code=code; }
}
const invalid = code => { throw new TransitionInputError(code); };
function readJson(text, code) {
 if (typeof text !== 'string' || bytes(text) > MAX_TRANSITION_BYTES) invalid(code);
 try { return JSON.parse(text); } catch { invalid(code); }
}
function validScope(value, plan=true) {
 const first=value.direction==='first_activation';
 const promotion=value.direction==='promotion';
 if (!['subjectProgramId','toReleaseId'].every(key => uuid(value[key]))
  || (first ? value.fromReleaseId!==null || value.targetStatus!=='pilot'
   : promotion ? !uuid(value.fromReleaseId) || value.fromReleaseId.toLowerCase()!==value.toReleaseId.toLowerCase() || value.targetStatus!=='production'
    : !uuid(value.fromReleaseId) || !['forward','rollback'].includes(value.direction) || !['pilot','production'].includes(value.targetStatus))
  || !array(value.unitIds) || value.unitIds.length < 1 || value.unitIds.length > 10000
  || !value.unitIds.every(uuid)) return false;
 const units = new Set(value.unitIds.map(id => id.toLowerCase()));
 if (units.size !== value.unitIds.length) return false;
 if (!plan) return true;
 if (!array(value.plannedGrants) || value.plannedGrants.length > 10000 || ((first||promotion) && value.plannedGrants.length!==0)) return false;
 const contexts = new Set();
 for (const grant of value.plannedGrants) {
  if (!exact(grant,grantKeys) || !grantKeys.filter(key => key !== 'fingerprint').every(key => uuid(grant[key]))
   || !sha(grant.fingerprint) || !units.has(grant.unitId.toLowerCase())) return false;
  const context = [grant.studentId,grant.enrollmentId,grant.unitId].map(id => id.toLowerCase()).join(':');
  if (contexts.has(context)) return false;
  contexts.add(context);
 }
 return true;
}
function validReason(reason) {
 if (typeof reason !== 'string' || reason.includes('\u0000')) return false;
 for (const char of reason) { const n=char.codePointAt(0); if (n>=0xd800 && n<=0xdfff) return false; }
 const length=Array.from(reason.replace(/^ +| +$/g,'')).length;
 return length >= 1 && length <= 2000;
}
function validCommitPayload(value) {
 return exact(value,commitKeys) && validScope(value) && uuid(value.requestId)
  && validReason(value.reason) && sha(value.expectedStateSha256)
  && fits({action:'commit',payload:value});
}
function validOwner(actorId,projectId) { return actorUuid(actorId) && sha(projectId); }
function validPacket(value) {
 return exact(value,['version','actorId','projectId','payload']) && value.version === RECOVERY_VERSION
  && validOwner(value.actorId,value.projectId) && validCommitPayload(value.payload) && fits(value);
}
export function validateTransitionPlan(value) {
 if (!exact(value,commonKeys) || !validScope(value) || !fits({action:'preview',payload:value})) invalid('transition_plan_invalid');
 return copy(value);
}
export function parsePlan(text) { return validateTransitionPlan(readJson(text,'transition_plan_invalid')); }
export const parseTransitionPlan = parsePlan;
export function parseRecovery(text,{actorId,projectId}={}) {
 const value=readJson(text,'transition_recovery_invalid');
 if (!validOwner(actorId,projectId) || !validPacket(value)) invalid('transition_recovery_invalid');
 if (value.actorId.toLowerCase() !== actorId.toLowerCase() || value.projectId !== projectId) invalid('transition_recovery_owner_mismatch');
 return copy(value);
}
export const parseRecoveryPacket = parseRecovery;
function validCounts(value) { return exact(value,countKeys) && countKeys.every(key => Number.isSafeInteger(value[key]) && value[key]>=0); }
export function validatePreview(value) {
 if (!exact(value,['version','action','readOnly','executionAllowed','stateSha256','historySha256','counts','blockingReasons','ready'])
  || value.version !== TRANSITION_VERSION || value.action !== 'preview' || value.readOnly !== true || value.executionAllowed !== false
  || !sha(value.stateSha256) || !sha(value.historySha256) || !validCounts(value.counts)
  || !array(value.blockingReasons) || !value.blockingReasons.every(code => blockerSet.has(code))
  || value.ready !== (value.blockingReasons.length===0) || !fits(value)) invalid('transition_preview_invalid');
 return copy(value);
}
const sameScope = (scope,payload) => ['subjectProgramId','toReleaseId'].every(key => scope[key].toLowerCase()===payload[key].toLowerCase())
 && (scope.fromReleaseId===null ? payload.fromReleaseId===null
  : typeof payload.fromReleaseId==='string' && scope.fromReleaseId.toLowerCase()===payload.fromReleaseId.toLowerCase())
 && scope.direction===payload.direction && scope.targetStatus===payload.targetStatus
 && JSON.stringify(scope.unitIds.map(id=>id.toLowerCase()).sort())===JSON.stringify(payload.unitIds.map(id=>id.toLowerCase()).sort());
export function validateCommit(value,payload) {
 if (!validCommitPayload(payload) || !exact(value,['version','action','receipt','idempotent'])
  || value.version !== TRANSITION_VERSION || value.action !== 'commit' || typeof value.idempotent !== 'boolean') invalid('transition_receipt_invalid');
 const r=value.receipt;
 if (!exact(r,['id','requestId','scope','counts','beforeStateSha256','postStateSha256','historySha256','createdAt'])
  || !uuid(r.id) || !uuid(r.requestId) || r.requestId.toLowerCase()!==payload.requestId.toLowerCase()
  || !exact(r.scope,scopeKeys) || !validScope(r.scope,false) || !sameScope(r.scope,payload) || !validCounts(r.counts)
  || ![r.beforeStateSha256,r.postStateSha256,r.historySha256].every(sha) || r.beforeStateSha256!==payload.expectedStateSha256
  || typeof r.createdAt !== 'string' || !Number.isFinite(Date.parse(r.createdAt)) || !fits(value)) invalid('transition_receipt_invalid');
 return copy(value);
}
export function preparePacket(plan,preview,{actorId,projectId,reason,requestId}={}) {
 const operation=validateTransitionPlan(plan), observation=validatePreview(preview);
 if (!validOwner(actorId,projectId) || !observation.ready || !validReason(reason)) invalid('transition_preparation_invalid');
 const id=requestId===undefined ? globalThis.crypto.randomUUID() : requestId;
 const packet={version:RECOVERY_VERSION,actorId:actorId.toLowerCase(),projectId,
  payload:{...operation,requestId:id,reason,expectedStateSha256:observation.stateSha256}};
 if (!validPacket(packet)) invalid('transition_preparation_invalid');
 return copy(packet);
}
export function serializePacket(packet) {
 if (!validPacket(packet)) invalid('transition_recovery_invalid');
 return JSON.stringify(packet);
}
const knownRefusals=new Map([
 ['curriculum_transition_request_invalid',400],['curriculum_transition_request_too_large',400],['curriculum_transition_invalid',400],
 ['curriculum_transition_unauthorized',401],['curriculum_transition_forbidden',403],['curriculum_transition_mfa_required',403],
 ['rate_budget_session_inactive',403],['method_not_allowed',405],['curriculum_transition_stale',409],['curriculum_transition_blocked',409],
 ['rate_limit_exceeded',429],['curriculum_transition_busy',503],['rate_budget_unavailable',503],
]);
export function classifyFailure({code,status}={}) {
 if (code==='curriculum_transition_idempotency_conflict' && status===409) return 'conflict';
 return knownRefusals.has(code) && knownRefusals.get(code)===status ? 'refused' : 'unknown';
}
// Optional pure state model. The page separately owns identity epochs and DOM.
export function createTransitionModel({actorId,projectId,randomUUID=()=>globalThis.crypto.randomUUID()}={}) {
 if (!validOwner(actorId,projectId)) invalid('transition_owner_invalid');
 let state=freeze({phase:'empty',plan:null,preview:null,packet:null,result:null,failure:null});
 let uncertain=false;
 const update=patch=>(state=freeze({...state,...patch}));
 const requirePhase=(...phases)=>{if(!phases.includes(state.phase))invalid('transition_state_invalid');};
 return Object.freeze({
  get state(){return state;},
  get canReviewAgain(){return state.phase==='refused' && !uncertain;},
  setPlan(value){requirePhase('empty','editing','blocked','ready','prepared','completed');uncertain=false;return update({phase:'editing',plan:typeof value==='string'?parsePlan(value):validateTransitionPlan(value),preview:null,packet:null,result:null,failure:null});},
  beginPreview(){requirePhase('editing','blocked','ready');update({phase:'previewing',preview:null,packet:null,failure:null});return state.plan;},
  acceptPreview(value){requirePhase('previewing');const preview=validatePreview(value);return update({phase:preview.ready?'ready':'blocked',preview});},
  rejectPreview(){requirePhase('previewing');return update({phase:'editing',preview:null,packet:null});},
  prepare(reason){requirePhase('ready');const packet=preparePacket(state.plan,state.preview,{actorId,projectId,reason,requestId:randomUUID()});update({phase:'prepared',packet});return packet;},
  beginSend(){requirePhase('prepared');update({phase:'pending',failure:null});return state.packet.payload;},
  continueOriginal(){requirePhase('unknown','refused');update({phase:'pending',failure:null});return state.packet.payload;},
  settleSuccess(value){requirePhase('pending');try{const result=validateCommit(value,state.packet.payload);uncertain=false;return update({phase:'completed',result,failure:null});}catch{uncertain=true;return update({phase:'unknown',failure:freeze({kind:'unknown',code:'curriculum_transition_service_unavailable',status:503})});}},
  settleFailure(value={}){requirePhase('pending');const kind=classifyFailure(value);if(kind==='unknown')uncertain=true;return update({phase:kind==='conflict'?'conflict':uncertain?'unknown':'refused',failure:freeze({kind,code:kind==='unknown'?'curriculum_transition_service_unavailable':value.code,status:kind==='unknown'?503:value.status})});},
  importRecovery(text){requirePhase('empty','editing','blocked','ready','prepared','completed');const packet=parseRecovery(text,{actorId,projectId});uncertain=true;return update({phase:'unknown',plan:validateTransitionPlan(Object.fromEntries(commonKeys.map(key=>[key,packet.payload[key]]))),preview:null,packet,result:null,failure:null});},
  exportRecovery(){if(!state.packet)invalid('transition_state_invalid');return serializePacket(state.packet);},
  reviewAgain(acknowledged=false){requirePhase('refused');if(!acknowledged || uncertain)invalid('transition_state_invalid');return update({phase:'editing',preview:null,packet:null,result:null,failure:null});},
  reset(){requirePhase('empty','editing','previewing','blocked','ready','prepared','completed');uncertain=false;return update({phase:'empty',plan:null,preview:null,packet:null,result:null,failure:null});},
 });
}
