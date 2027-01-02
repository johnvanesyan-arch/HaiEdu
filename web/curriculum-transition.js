import {unitName} from './unit-names.mjs';
import {uiText} from './interface-locale.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
import {createClient,createReadOnlyClient} from './supabase-browser.bundle.mjs';
import {SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY} from './config.js';
import {invokeRateAware, rateLimitMessage} from './rate-budget-feedback.mjs';
import {beginClientFailure} from './client-failure-reporter.mjs';
import {signOutAccount} from './account-signout.mjs';
import {createTransitionAuthority} from './curriculum-transition-auth.mjs';
import {createTransitionModel, MAX_TRANSITION_BYTES, validatePreview, validateCommit, classifyFailure} from './curriculum-transition-model.mjs';

const mounted = new WeakMap();
const countLabels = {activeContexts:uiText("admin.curriculum_transition.countLabels",undefined,adminTextHy),historicalLearners:uiText("admin.curriculum_transition.countLabels.2",undefined,adminTextHy),unfinishedWork:uiText("admin.curriculum_transition.countLabels.3",undefined,adminTextHy),plannedGrants:uiText("admin.curriculum_transition.countLabels.4",undefined,adminTextHy)};
const blockerLabels = {
  release_scope_invalid:uiText("admin.curriculum_transition.blockerLabels",undefined,adminTextHy),
  whole_release_unit_scope_required:uiText("admin.curriculum_transition.blockerLabels.2",undefined,adminTextHy),
  release_status_invalid:uiText("admin.curriculum_transition.blockerLabels.3",undefined,adminTextHy),
  incomplete_activation_metadata:uiText("admin.curriculum_transition.blockerLabels.4",undefined,adminTextHy),
  prepopulated_activation_metadata:uiText("admin.curriculum_transition.blockerLabels.5",undefined,adminTextHy),
  release_lineage_invalid:uiText("admin.curriculum_transition.blockerLabels.6",undefined,adminTextHy),
  active_delivery_claim_invalid:uiText("admin.curriculum_transition.blockerLabels.7",undefined,adminTextHy),
  activation_gates_incomplete:uiText("admin.curriculum_transition.blockerLabels.8",undefined,adminTextHy),
  target_delivery_dates_invalid:uiText("admin.curriculum_transition.blockerLabels.9",undefined,adminTextHy),
  frozen_content_reference_unavailable:uiText("admin.curriculum_transition.blockerLabels.10",undefined,adminTextHy),
  unbound_historical_provenance:uiText("admin.curriculum_transition.blockerLabels.11",undefined,adminTextHy),
  unfinished_work_requires_disposition:uiText("admin.curriculum_transition.blockerLabels.12",undefined,adminTextHy),
  outstanding_upload_lease:uiText("admin.curriculum_transition.blockerLabels.13",undefined,adminTextHy),
  existing_mapping_invalid:uiText("admin.curriculum_transition.blockerLabels.14",undefined,adminTextHy),
  target_prerequisite_unresolved:uiText("admin.curriculum_transition.blockerLabels.15",undefined,adminTextHy),
  planned_grants_not_exact:uiText("admin.curriculum_transition.blockerLabels.16",undefined,adminTextHy),
  first_activation_not_first:uiText("admin.curriculum_transition.blockerLabels.17",undefined,adminTextHy),
  first_activation_history_present:uiText("admin.curriculum_transition.blockerLabels.18",undefined,adminTextHy),
};
const errorLabels = {
  curriculum_transition_busy:uiText("admin.curriculum_transition.errorLabels",undefined,adminTextHy),
  curriculum_transition_stale:uiText("admin.curriculum_transition.errorLabels.2",undefined,adminTextHy),
  curriculum_transition_blocked:uiText("admin.curriculum_transition.errorLabels.3",undefined,adminTextHy),
  curriculum_transition_idempotency_conflict:uiText("admin.curriculum_transition.errorLabels.4",undefined,adminTextHy),
  curriculum_transition_unauthorized:uiText("admin.curriculum_transition.errorLabels.5",undefined,adminTextHy),
  curriculum_transition_forbidden:uiText("admin.curriculum_transition.errorLabels.6",undefined,adminTextHy),
  curriculum_transition_mfa_required:uiText("admin.curriculum_transition.errorLabels.7",undefined,adminTextHy),
  rate_budget_session_inactive:uiText("admin.curriculum_transition.errorLabels.8",undefined,adminTextHy),
  curriculum_transition_invalid:uiText("admin.curriculum_transition.errorLabels.9",undefined,adminTextHy),
  curriculum_transition_request_invalid:uiText("admin.curriculum_transition.errorLabels.10",undefined,adminTextHy),
  curriculum_transition_request_too_large:uiText("admin.curriculum_transition.errorLabels.11",undefined,adminTextHy),
  rate_budget_unavailable:uiText("admin.curriculum_transition.errorLabels.12",undefined,adminTextHy),
};
const unknownMessage = uiText("admin.curriculum_transition.unknownMessage",undefined,adminTextHy);
const inputMessage = uiText("admin.curriculum_transition.inputMessage",undefined,adminTextHy);
const sameId = (a,b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const sameSet = (a,b) => a.length === b.length && JSON.stringify(a.map(x=>x.toLowerCase()).sort()) === JSON.stringify(b.map(x=>x.toLowerCase()).sort());

export async function configuredProjectId(url) {
  const configured=new URL(url);
  if(!['http:','https:'].includes(configured.protocol)||configured.username||configured.password||configured.search||configured.hash)throw Error('configured_project_invalid');
  const canonical=configured.origin+configured.pathname.replace(/\/+$/,'');
  const bytes = new TextEncoder().encode('haiedu-curriculum-transition-project-v1\n' + canonical);
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
}

export function mountCurriculumTransition({client,authority,projectId,createClient:makeClient=createReadOnlyClient,url=SUPABASE_URL,key=SUPABASE_PUBLISHABLE_KEY,document:doc=globalThis.document,window:win=globalThis.window}) {
  if (mounted.has(doc)) return mounted.get(doc);
  const $ = id => doc.getElementById(id);
  let model = null, owner = null, authState = {status:'loading'}, generation = 0;
  let metadata = null, metadataReady = false, metadataLoading = false, busy = false, destroyed = false;
  let downloadStarted = false, grantLimit = 20, unitLimit = 100;
  const listeners = [];
  const on = (node,event,handler) => { node?.addEventListener(event,handler); listeners.push(()=>node?.removeEventListener(event,handler)); };
  const hide = (id,value=true) => { $(id).hidden=value; };
  const visible = (id,value) => $(id).classList.toggle('hidden',!value);
  const node = (tag,text,className) => { const n=doc.createElement(tag); if(text!==undefined)n.textContent=String(text); if(className)n.className=className; return n; };
  const message = (text='',kind='') => { $('operationMessage').textContent=text; $('operationMessage').dataset.kind=kind; };
  const current = (m=model) => !destroyed && m && model===m && owner && authState.status==='ready' && sameId(authState.actorId,owner);
  const belongs = m => !destroyed && m && model===m && owner && (!authState.actorId || sameId(authState.actorId,owner));
  const state = () => model?.state;
  const locked = () => Boolean(state()?.packet);
  const wireStatus = value => Number.isInteger(value) && (value === 0 || value >= 100 && value <= 599) ? value : 0;
  // Only fixed scalars cross from the read helper to its aggregate observer.
  // Provider error objects, selectors and metadata never enter reporting.
  const metadataFailures = new WeakMap();
  const metadataFailure = (category,status) => {
    const error=Error('metadata_unavailable');metadataFailures.set(error,{category,status});return error;
  };

  function wipe() {
    generation++; model=null; owner=null; metadata=null; metadataReady=false; metadataLoading=false; busy=false; downloadStarted=false; grantLimit=20; unitLimit=100;
    for(const id of ['planFile','recoveryFile','reason']) $(id).value='';
    for(const id of ['confirmChange','savedRecovery','confirmRecovery']) $(id).checked=false;
    for(const id of ['scopeSummary','planIdentity','unitList','grantList','previewCounts','blockerList','receiptFacts']) $(id).replaceChildren();
    $('previewSummary').textContent=''; $('receiptSummary').textContent=''; $('recoverySummary').textContent='';
    message(); render();
  }

  function pair(dl,label,value,code=false) {
    dl.append(node('dt',label)); const dd=node('dd'); dd.append(node(code?'code':'span',value)); dl.append(dd);
  }

  function renderScope() {
    const plan=state()?.plan;
    hide('scopeSummary',!plan); hide('planDetails',!plan);
    if(!plan)return;
    const first=plan.direction==='first_activation';
    const promotion=plan.direction==='promotion',single=first||promotion;
    const host=$('scopeSummary');host.replaceChildren();
    host.append(node('h3',metadata?.programLabel || uiText("admin.curriculum_transition.renderScope",undefined,adminTextHy)));
    const path=node('div',undefined,'transition-release-path');
    for(const [index,label] of [...(single?[]:[['from',uiText("admin.curriculum_transition.renderScope.2",undefined,adminTextHy)]]),['to',promotion?uiText("admin.curriculum_transition.renderScope.3",undefined,adminTextHy):uiText("admin.curriculum_transition.renderScope.4",undefined,adminTextHy)]]) {
      const card=node('div',undefined,'transition-release');card.append(node('small',label),node('strong',metadata?.[index]?.version_label || uiText("admin.curriculum_transition.renderScope.5",undefined,adminTextHy)));
      if(single)card.style.gridColumn='1 / -1';
      if(metadata?.[index]?.release_key)card.append(node('code',metadata[index].release_key));
      path.append(card); if(index==='from')path.append(node('span','→'));
    }
    host.append(path);
    const tags=node('div',undefined,'transition-tags');
    for(const text of [first?uiText("admin.curriculum_transition.renderScope.6",undefined,adminTextHy):promotion?uiText("admin.curriculum_transition.renderScope.7",undefined,adminTextHy):plan.direction==='rollback'?uiText("admin.curriculum_transition.renderScope.8",undefined,adminTextHy):uiText("admin.curriculum_transition.renderScope.9",undefined,adminTextHy),plan.targetStatus==='pilot'?uiText("admin.curriculum_transition.renderScope.10",undefined,adminTextHy):uiText("admin.curriculum_transition.renderScope.11",undefined,adminTextHy),uiText("admin.curriculum_transition.renderScope.12",{value1:String(plan.unitIds.length)},adminTextHy),uiText("admin.curriculum_transition.renderScope.13",{value1:String(plan.plannedGrants.length)},adminTextHy)])tags.append(node('span',text));
    host.append(tags);
    if(metadataLoading)host.append(node('p',uiText("admin.curriculum_transition.renderScope.14",undefined,adminTextHy),'subtle'));
    if(!metadataLoading&&!metadataReady)host.append(node('p',uiText("admin.curriculum_transition.renderScope.15",undefined,adminTextHy),'subtle'));
    const dl=node('dl');pair(dl,uiText("admin.curriculum_transition.renderScope.16",undefined,adminTextHy),plan.subjectProgramId,true);if(!single)pair(dl,uiText("admin.curriculum_transition.renderScope.2",undefined,adminTextHy),plan.fromReleaseId,true);pair(dl,promotion?uiText("admin.curriculum_transition.renderScope.17",undefined,adminTextHy):uiText("admin.curriculum_transition.renderScope.4",undefined,adminTextHy),plan.toReleaseId,true);
    $('planIdentity').replaceChildren(dl);
    $('confirmChange').nextElementSibling.textContent=first
      ?uiText("admin.curriculum_transition.renderScope.18",undefined,adminTextHy)
      :promotion?uiText("admin.curriculum_transition.renderScope.19",undefined,adminTextHy)
      :uiText("admin.curriculum_transition.renderScope.20",undefined,adminTextHy);
    const unitLabels=new Map((metadata?.units??[]).map(u=>[u.unit_id.toLowerCase(),u]));
    const units=node('ul');for(const id of plan.unitIds.slice(0,unitLimit)){const label=unitLabels.get(id.toLowerCase());units.append(node('li',label?`${label.unit_code_snapshot} · ${unitName(label,label.title_hy_snapshot)}`:id));}
    hide('moreUnitsBtn',unitLimit>=plan.unitIds.length);
    $('unitList').replaceChildren(node('h4',uiText("admin.curriculum_transition.renderScope.21",undefined,adminTextHy)),units);
    const grants=node('ol',undefined,'transition-grants');
    for(const g of plan.plannedGrants.slice(0,grantLimit)) {
      const li=node('li');for(const [label,value] of [[uiText("admin.curriculum_transition.renderScope.22",undefined,adminTextHy),g.studentId],[uiText("admin.curriculum_transition.renderScope.23",undefined,adminTextHy),g.enrollmentId],[uiText("admin.curriculum_transition.renderScope.24",undefined,adminTextHy),g.unitId],[uiText("admin.curriculum_transition.renderScope.25",undefined,adminTextHy),g.versionId],[uiText("admin.curriculum_transition.renderScope.26",undefined,adminTextHy),g.sourceSessionId],[uiText("admin.curriculum_transition.renderScope.27",undefined,adminTextHy),g.fingerprint]]){const p=node('p');p.append(node('strong',label+': '),node('code',value));li.append(p);}grants.append(li);
    }
    $('grantList').replaceChildren(node('h4',uiText("admin.curriculum_transition.renderScope.28",{value1:String(plan.plannedGrants.length)},adminTextHy)),grants);
    hide('moreGrantsBtn',grantLimit>=plan.plannedGrants.length);
  }

  function render() {
    const s=state(), allowed=authState.status==='ready' && model;
    const first=s?.plan?.direction==='first_activation';
    const promotion=s?.plan?.direction==='promotion';
    const title=first?uiText("admin.curriculum_transition.title",undefined,adminTextHy):promotion?uiText("admin.curriculum_transition.title.2",undefined,adminTextHy):uiText("admin.curriculum_transition.title.3",undefined,adminTextHy);
    doc.title=title+' — HaiEdu';doc.querySelector('.content-topbar h1').textContent=title;
    doc.querySelector('.content-topbar .subtle').textContent=first
      ?uiText("admin.curriculum_transition.render",undefined,adminTextHy)
      :promotion?uiText("admin.curriculum_transition.render.2",undefined,adminTextHy)
      :uiText("admin.curriculum_transition.render.3",undefined,adminTextHy);
    $('preparedPanel').querySelector('p').textContent=first
      ?uiText("admin.curriculum_transition.render.4",undefined,adminTextHy)
      :promotion?uiText("admin.curriculum_transition.render.5",undefined,adminTextHy)
      :uiText("admin.curriculum_transition.render.6",undefined,adminTextHy);
    $('receiptTitle').textContent=first?uiText("admin.curriculum_transition.render.7",undefined,adminTextHy):promotion?uiText("admin.curriculum_transition.render.8",undefined,adminTextHy):uiText("admin.curriculum_transition.render.9",undefined,adminTextHy);
    visible('console',Boolean(allowed));visible('signOutBtn',Boolean(authState.actorId));
    visible('authPanel',!allowed && authState.status!=='mfa_required');visible('mfaPanel',authState.status==='mfa_required');
    visible('adminSecurityLink',authState.role==='admin');
    // The content team opens this page from its own menu; only the platform administrator came from Home.
    visible('adminHomeLink',authState.role==='admin');
    $('loginLink').hidden=!['signed_out','forbidden'].includes(authState.status);
    visible('authRetryBtn',['unavailable','forbidden'].includes(authState.status));
    $('authMessage').textContent=({loading:uiText("admin.curriculum_transition.render.10",undefined,adminTextHy),signed_out:uiText("admin.curriculum_transition.render.11",undefined,adminTextHy),forbidden:uiText("admin.curriculum_transition.render.12",undefined,adminTextHy),unavailable:uiText("admin.curriculum_transition.render.13",undefined,adminTextHy)})[authState.status] || '';
    if(!s) {for(const id of ['scopeSummary','planDetails','previewPanel','applyPanel','preparedPanel','continuePanel','receiptPanel'])hide(id);return;}
    const phase=s.phase, pending=phase==='pending', uncertain=['unknown','conflict'].includes(phase);
    $('planFile').disabled=busy||locked();$('recoveryFile').disabled=busy||locked();
    $('previewBtn').disabled=busy||!metadataReady||!['editing','blocked','ready'].includes(phase);
    $('newPlanBtn').disabled=busy||pending||uncertain||(!s.plan&&!s.packet);
    $('newPlanBtn').textContent=model.canReviewAgain?uiText("admin.curriculum_transition.render.14",undefined,adminTextHy):uiText("admin.curriculum_transition.render.15",undefined,adminTextHy);
    hide('previewPanel',!s.preview);hide('applyPanel',!['ready','prepared','pending','refused','unknown','conflict'].includes(phase));
    hide('prepareForm',phase!=='ready');hide('preparedPanel',!s.packet);
    $('reason').disabled=phase!=='ready'||busy;$('confirmChange').disabled=phase!=='ready'||busy;$('prepareBtn').disabled=phase!=='ready'||busy;
    $('recoveryDownload').disabled=busy||!s.packet;
    $('savedRecovery').disabled=busy||!downloadStarted||phase!=='prepared';
    $('applyBtn').disabled=busy||phase!=='prepared'||!downloadStarted||!$('savedRecovery').checked;
    hide('applyBtn',phase!=='prepared');hide('savedRecoveryLabel',phase!=='prepared');
    hide('continuePanel',!['unknown','refused','conflict'].includes(phase));
    $('confirmRecovery').disabled=busy||phase==='conflict';$('continueBtn').disabled=busy||!['unknown','refused'].includes(phase)||!$('confirmRecovery').checked;
    $('recoverySummary').textContent=phase==='conflict'?uiText("admin.curriculum_transition.render.16",undefined,adminTextHy):unknownMessage;
    hide('receiptPanel',phase!=='completed');
    if(s.preview){$('previewSummary').textContent=s.preview.ready?uiText("admin.curriculum_transition.render.17",undefined,adminTextHy):uiText("admin.curriculum_transition.render.18",undefined,adminTextHy);const dl=$('previewCounts');dl.replaceChildren();for(const [key,label] of Object.entries(countLabels)){const box=node('div');box.append(node('dt',label),node('dd',s.preview.counts[key]));dl.append(box);}$('blockerList').replaceChildren(...s.preview.blockingReasons.map(code=>node('li',(first||promotion)&&code==='whole_release_unit_scope_required'?uiText("admin.curriculum_transition.render.19",undefined,adminTextHy):ownErrorLabel(blockerLabels,code))));}
    if(s.result){const r=s.result.receipt;$('receiptSummary').textContent=s.result.idempotent
      ?first?uiText("admin.curriculum_transition.render.20",undefined,adminTextHy):uiText("admin.curriculum_transition.render.21",undefined,adminTextHy)
      :first?uiText("admin.curriculum_transition.render.22",undefined,adminTextHy):promotion?uiText("admin.curriculum_transition.render.23",undefined,adminTextHy):uiText("admin.curriculum_transition.render.24",undefined,adminTextHy);const dl=$('receiptFacts');dl.replaceChildren();for(const [label,value] of [[uiText("admin.curriculum_transition.render.25",undefined,adminTextHy),r.id],[uiText("admin.curriculum_transition.render.26",undefined,adminTextHy),r.requestId],[uiText("admin.curriculum_transition.render.27",undefined,adminTextHy),r.createdAt],[uiText("admin.curriculum_transition.render.28",undefined,adminTextHy),r.beforeStateSha256],[uiText("admin.curriculum_transition.render.29",undefined,adminTextHy),r.postStateSha256],[uiText("admin.curriculum_transition.render.30",undefined,adminTextHy),r.historySha256]])pair(dl,label,value,true);for(const [key,label] of Object.entries(countLabels))pair(dl,label,r.counts[key]);}
    renderScope();
  }

  const uniqueRows = rows => {const ids=rows.map(r=>r.unit_id);return ids.every(id=>typeof id==='string') && new Set(ids.map(id=>id.toLowerCase())).size===ids.length;};
  async function readRows(reader,table,columns,filters,proof,{paged=false,order='id'}={}) {
    const all=[],size=paged?500:3;let expectedCount=null;
    for(let start=0;;start+=size) {
      let query=reader.from(table).select(columns,paged?{count:'exact'}:undefined);
      for(const [field,value] of Object.entries(filters))query=Array.isArray(value)?query.in(field,value):query.eq(field,value);
      query=query.order(order).range(start,start+size-1).setHeader('Authorization','Bearer '+proof.token);
      let result;
      try {result=await query;}catch{throw metadataFailure('request_failed',0);}
      const {data,error,count,status}=result??{};
      const responseStatus=wireStatus(status);
      if(error||responseStatus>=400)throw metadataFailure(responseStatus>=500?'service_failure':responseStatus>=400?null:responseStatus?'invalid_response':'request_failed',responseStatus);
      if(!Array.isArray(data)||data.length>size)throw metadataFailure('invalid_response',200);
      if(paged){if(!Number.isSafeInteger(count)||count<0||count>10000||(expectedCount!==null&&count!==expectedCount))throw Error('metadata_unavailable');expectedCount=count;}
      all.push(...data);if(all.length>10000)throw Error('metadata_unavailable');
      if(!paged)return all;
      if(all.length>expectedCount)throw Error('metadata_unavailable');
      if(all.length===expectedCount)return all;
      if(data.length<size)throw Error('metadata_unavailable');
    }
  }
  async function loadMetadata(plan,proof,m,version) {
    const observation=beginClientFailure(client,'admin_action');
    metadataLoading=true;metadataReady=false;metadata=null;render();
    try {
      const reader=makeClient(url,key,{accessToken:async()=>proof.token});
      const first=plan.direction==='first_activation';
      const single=first||plan.direction==='promotion';
      const [programs,releases,fromUnits,toUnits]=await Promise.all([
        readRows(reader,'subject_programs','id,subject_id,grade_id,version_label',{id:plan.subjectProgramId},proof),
        readRows(reader,'curriculum_releases','id,subject_program_id,version_label,release_key',{id:single?[plan.toReleaseId]:[plan.fromReleaseId,plan.toReleaseId]},proof),
        single?Promise.resolve([]):readRows(reader,'curriculum_release_units','curriculum_release_id,unit_id,unit_code_snapshot,title_hy_snapshot,sequence_order_snapshot',{curriculum_release_id:plan.fromReleaseId},proof,{paged:true,order:'unit_id'}),
        readRows(reader,'curriculum_release_units','curriculum_release_id,unit_id,unit_code_snapshot,title_hy_snapshot,sequence_order_snapshot',{curriculum_release_id:plan.toReleaseId},proof,{paged:true,order:'unit_id'}),
      ]);
      if(programs.length!==1||!sameId(programs[0].id,plan.subjectProgramId)||releases.length!==(single?1:2)||!releases.every(r=>sameId(r.subject_program_id,plan.subjectProgramId))||!uniqueRows(fromUnits)||!uniqueRows(toUnits)||(!single&&!sameSet(fromUnits.map(r=>r.unit_id),plan.unitIds))||!sameSet(toUnits.map(r=>r.unit_id),plan.unitIds))throw Error('metadata_scope_invalid');
      const from=single?null:releases.find(r=>sameId(r.id,plan.fromReleaseId)),to=releases.find(r=>sameId(r.id,plan.toReleaseId));
      if((!single&&!from)||!to||!fromUnits.every(r=>sameId(r.curriculum_release_id,plan.fromReleaseId))||!toUnits.every(r=>sameId(r.curriculum_release_id,plan.toReleaseId)))throw Error('metadata_scope_invalid');
      const [subjects,grades]=await Promise.all([
        readRows(reader,'subjects','id,name_hy,name_en',{id:programs[0].subject_id},proof),
        readRows(reader,'grades','id,grade_number,label_hy',{id:programs[0].grade_id},proof),
      ]);
      if(subjects.length!==1||!sameId(subjects[0].id,programs[0].subject_id))throw Error('metadata_scope_invalid');
      if(grades.length!==1||!sameId(grades[0].id,programs[0].grade_id))throw Error('metadata_scope_invalid');
      if(!belongs(m)||version!==generation||m.state.plan!==plan)return;
      const gradeLabel=grades[0].label_hy || uiText("admin.curriculum_transition.gradeLabel",{value1:String(grades[0].grade_number)},adminTextHy);
      metadata={programLabel:`${gradeLabel} · ${subjects[0].name_hy || subjects[0].name_en || uiText("nav.curriculum")} · ${programs[0].version_label}`,from,to,units:single?toUnits:fromUnits};metadataReady=true;
    } catch(error) {
      if(belongs(m)&&version===generation&&m.state.plan===plan) {
        const failure=metadataFailures.get(error)??{category:'invalid_response',status:200};
        if(failure.category)observation.report(failure.category,failure.status);
        if(!m.state.packet)message(uiText("admin.curriculum_transition.loadMetadata",undefined,adminTextHy),'error');
      }
    } finally {if(!destroyed&&model===m&&version===generation){metadataLoading=false;render();}}
  }

  async function fileText(file) {
    if(!file||file.size>MAX_TRANSITION_BYTES)throw Error('file_invalid');
    const bytes=await file.arrayBuffer();if(bytes.byteLength>MAX_TRANSITION_BYTES)throw Error('file_invalid');
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  }
  async function importFile(event,recovery) {
    const m=model;if(!current(m)||busy||locked())return;
    const file=event.target.files?.[0];if(!file)return;
    // Selecting another file immediately invalidates the displayed preview,
    // including when decoding or validation of the new file later fails.
    m.reset();metadata=null;metadataReady=false;metadataLoading=false;downloadStarted=false;
    $('reason').value='';$('confirmChange').checked=false;$('savedRecovery').checked=false;$('confirmRecovery').checked=false;
    $(recovery?'planFile':'recoveryFile').value='';
    const version=++generation;let importing=true;busy=true;message(uiText("admin.curriculum_transition.importFile",undefined,adminTextHy));render();
    try {
      const text=await fileText(file),proof=await authority.read();
      if(!current(m)||version!==generation||!proof||!sameId(proof.actorId,owner))return;
      if(recovery)m.importRecovery(text);else m.setPlan(text);
      downloadStarted=recovery;grantLimit=20;unitLimit=100;$('reason').value='';$('confirmChange').checked=false;$('savedRecovery').checked=false;$('confirmRecovery').checked=false;
      metadataReady=false;message(recovery?uiText("admin.curriculum_transition.importFile.2",undefined,adminTextHy):uiText("admin.curriculum_transition.importFile.3",undefined,adminTextHy));
      busy=false;importing=false;render();await loadMetadata(m.state.plan,proof,m,version);
    } catch {if(current(m)&&version===generation)message(inputMessage,'error');}
    finally {if(!destroyed&&model===m&&version===generation){if(importing)busy=false;render();}}
  }

  async function call(action,payload,proof) {
    const observation=beginClientFailure(client,'admin_action');
    let status=0,invalidResponse=false;
    try {
      // This caller knows whether a reply confirms its immutable request.
      // Keep generic observation enabled for all other wrapper consumers.
      const result=await invokeRateAware(client,'manage-curriculum-transition',{body:{action,payload},headers:{Authorization:'Bearer '+proof.token}},{observeFailure:false});
      const error=result?.error,response=error?.context??result?.response;
      status=wireStatus(Number(response?.status??error?.status??(error||!result?0:200)));
      if(error||result?.data?.error) {
        let data=result?.data;
        if(response?.clone)try{data=await response.clone().json();}catch{}
        const code=typeof data?.error==='string'?data.error:typeof error?.code==='string'?error.code:null;
        throw {code,status,wait:rateLimitMessage(error)};
      }
      try {if(action==='commit')validateCommit(result?.data,payload);else validatePreview(result?.data);}
      catch {invalidResponse=true;throw {code:null,status};}
      return result?.data;
    } catch(error) {
      if(classifyFailure(error??{})==='unknown') {
        const observedStatus=wireStatus(error?.status??status);
        const category=action==='commit'?'write_unconfirmed':invalidResponse?'invalid_response':observedStatus>=500?'service_failure':observedStatus?'invalid_response':'request_failed';
        observation.report(category,observedStatus);
      }
      throw error;
    }
  }
  function failureText(error) {return error?.wait||ownErrorLabel(errorLabels,error?.code)||uiText("admin.curriculum_transition.failureText",undefined,adminTextHy);}
  async function preview() {
    const m=model;if(!current(m)||busy||!metadataReady||!['editing','blocked','ready'].includes(m.state.phase))return;
    busy=true;render();let version;
    try {
      const proof=await authority.read();if(!current(m)||!proof||!sameId(proof.actorId,owner))return;
      const plan=m.beginPreview();version=++generation;message(uiText("admin.curriculum_transition.preview",undefined,adminTextHy));render();
      const value=await call('preview',plan,proof);
      if(!belongs(m)||generation!==version||m.state.phase!=='previewing'||m.state.plan!==plan)return;
      m.acceptPreview(value);message();render();$('previewSummary').focus();
    } catch(error){if(belongs(m)&&version===generation&&m.state.phase==='previewing'){m.rejectPreview();message(failureText(error),'error');}}
    finally {if(!destroyed&&model===m){busy=false;render();}}
  }
  function prepare(event) {
    event.preventDefault();if(!current()||busy||state()?.phase!=='ready')return;
    if(!$('confirmChange').checked){message(uiText("admin.curriculum_transition.prepare",undefined,adminTextHy),'error');return;}
    try{model.prepare($('reason').value);downloadStarted=false;$('savedRecovery').checked=false;message(uiText("admin.curriculum_transition.prepare.2",undefined,adminTextHy));render();$('recoveryDownload').focus();}catch{message(inputMessage,'error');}
  }
  function download(text,name) {
    const url=win.URL.createObjectURL(new Blob([text],{type:'application/json'})),a=node('a');a.href=url;a.download=name;doc.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1500);
  }
  function saveRecovery() {
    if(!current()||busy||!state()?.packet)return;
    try {download(model.exportRecovery(),`haiedu-curriculum-request-${state().packet.payload.requestId}.json`);downloadStarted=true;message(uiText("admin.curriculum_transition.saveRecovery",undefined,adminTextHy));render();}catch{message(uiText("admin.curriculum_transition.saveRecovery.2",undefined,adminTextHy),'error');}
  }
  async function send(continuation) {
    const m=model;if(!current(m)||busy)return;
    if(continuation?(!['unknown','refused'].includes(m.state.phase)||!$('confirmRecovery').checked):(m.state.phase!=='prepared'||!downloadStarted||!$('savedRecovery').checked))return;
    const packet=m.state.packet;let started=false;busy=true;render();
    try {
      const proof=await authority.read();if(!current(m)||!proof||!sameId(proof.actorId,packet.actorId)||m.state.packet!==packet)return;
      const payload=continuation?m.continueOriginal():m.beginSend();started=true;$('confirmRecovery').checked=false;message(uiText("admin.curriculum_transition.send",undefined,adminTextHy));render();
      const value=await call('commit',payload,proof);
      // A durable response belongs to its original packet. A same-owner token
      // refresh must not turn success into a denial; a different owner never
      // receives the old operation's private state or receipt.
      if(destroyed||model!==m||m.state.packet!==packet||!sameId(owner,packet.actorId))return;
      m.settleSuccess(value);message(m.state.phase==='completed'?uiText("admin.curriculum_transition.render.24",undefined,adminTextHy):unknownMessage,m.state.phase==='completed'?'success':'error');
      if(authState.status==='ready'&&m.state.phase==='completed'){render();$('receiptTitle').focus();}
    } catch(error) {
      if(started&&!destroyed&&model===m&&m.state.packet===packet&&m.state.phase==='pending') {m.settleFailure(error);message(m.state.phase==='unknown'?unknownMessage+(error?.wait?' '+error.wait:''):failureText(error),'error');}
    } finally {if(!destroyed&&model===m){busy=false;render();}}
  }
  function newPlan() {
    if(!current()||busy)return;
    try {if(model.canReviewAgain){model.reviewAgain(true);metadataReady=Boolean(metadata);message(uiText("admin.curriculum_transition.newPlan",undefined,adminTextHy));}else{model.reset();metadata=null;metadataReady=false;message();$('planFile').value='';$('recoveryFile').value='';}generation++;downloadStarted=false;$('savedRecovery').checked=false;$('confirmChange').checked=false;$('confirmRecovery').checked=false;$('reason').value='';render();$('previewBtn').disabled?$('planFile').focus():$('previewBtn').focus();}catch{message(unknownMessage,'error');}
  }

  const unsubscribe=authority.subscribe(next=>{
    if(destroyed)return;
    const different=next.actorId&&owner&&!sameId(next.actorId,owner);
    if(different||next.status==='signed_out')wipe();
    authState=next;
    if(next.status==='ready'&&!model){owner=next.actorId;model=createTransitionModel({actorId:owner,projectId});}
    render();
  });
  on($('planFile'),'change',event=>void importFile(event,false));on($('recoveryFile'),'change',event=>void importFile(event,true));
  on($('previewBtn'),'click',()=>void preview());on($('prepareForm'),'submit',prepare);on($('recoveryDownload'),'click',saveRecovery);
  on($('savedRecovery'),'change',render);on($('confirmRecovery'),'change',render);on($('applyBtn'),'click',()=>void send(false));on($('continueBtn'),'click',()=>void send(true));
  on($('newPlanBtn'),'click',newPlan);on($('moreGrantsBtn'),'click',()=>{grantLimit+=20;renderScope();});on($('moreUnitsBtn'),'click',()=>{unitLimit+=100;renderScope();});
  on($('receiptDownload'),'click',()=>{if(current()&&state()?.result)download(JSON.stringify(state().result.receipt),`haiedu-curriculum-receipt-${state().result.receipt.id}.json`);});
  const recheck=async()=>{try{await authority.verify();}catch{if(!destroyed){$('mfaMessage').textContent=uiText("admin.curriculum_transition.render.13",undefined,adminTextHy);}}};
  on($('verifyBtn'),'click',()=>void recheck());on($('authRetryBtn'),'click',()=>void recheck());
  on($('signOutBtn'),'click',async()=>{wipe();try{await signOutAccount(client,{scope:'global',redirect:'./account-access.html'});}catch{if(!destroyed){authState={status:'unavailable'};render();}}});
  on(win,'beforeunload',event=>{if(['pending','unknown','conflict'].includes(state()?.phase)){event.preventDefault();event.returnValue='';}});
  const controller={destroy(){if(destroyed)return;wipe();destroyed=true;unsubscribe?.();for(const remove of listeners)remove();authority.destroy();mounted.delete(doc);},get phase(){return state()?.phase??'empty';}};
  on(win,'pagehide',()=>controller.destroy());mounted.set(doc,controller);void authority.read();return controller;
}

async function bootstrap() {
  if(!document.getElementById('planFile')||mounted.has(document))return;
  const client=window.__haieduSupabaseClient ||= createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
  const projectId=await configuredProjectId(SUPABASE_URL);
  mountCurriculumTransition({client,authority:createTransitionAuthority({client,createClient:createReadOnlyClient,url:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY}),projectId});
}
function bootSafely(){void bootstrap().catch(()=>{const panel=document.getElementById('authPanel'),text=document.getElementById('authMessage');panel?.classList.remove('hidden');if(text)text.textContent=uiText("admin.curriculum_transition.bootSafely",undefined,adminTextHy);});}
if(typeof document!=='undefined') {bootSafely();window.addEventListener('pageshow',event=>{if(event.persisted)bootSafely();});}
