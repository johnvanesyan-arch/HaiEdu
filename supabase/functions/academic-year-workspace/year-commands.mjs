import {handleAssistant} from './ai-commands.mjs';
import {handleIntervention} from './interventions.mjs';
import {classroomNames} from '../_shared/classroom-reference.mjs';
import {staffReport} from './analytics24.mjs';
import {validProfilePage,validHistoryExport} from './profile-commands.mjs';

// Internal adapter for the isolated candidate. An authenticated server must
// supply the verified identity and RPC client separately from the JSON body.
// This module has no HTTP listener, environment access or worker entry point.
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const revision = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const nullableId = v => v === null || uuid(v);
const text = (min,max) => v => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const oneOf = (...options) => v => options.includes(v);
const plain = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const uniqueIds = ids => Array.isArray(ids) && ids.every(uuid)
  && new Set(ids.map(id => id.toLowerCase())).size === ids.length;
const placements = choices => Array.isArray(choices) && choices.every(c => plain(c)
  && Object.keys(c).every(k => ['placementId','outcome','subjectIds','targetClassId'].includes(k))
  && Object.hasOwn(c,'placementId') && uuid(c.placementId)
  && (!Object.hasOwn(c,'subjectIds') || uniqueIds(c.subjectIds))
  && (!Object.hasOwn(c,'targetClassId') || uuid(c.targetClassId))
  && (!Object.hasOwn(c,'outcome') || ['promote','repeat','transfer','leave','graduate','pending'].includes(c.outcome))
  && (!['repeat','transfer'].includes(c.outcome) || uuid(c.targetClassId))
  && (!['leave','graduate','pending'].includes(c.outcome) || (!c.targetClassId && !c.subjectIds?.length)))
  && uniqueIds(choices.map(c => c.placementId));

const admin = ['school_admin'];
const destination = v => v === null || typeof v === 'string' && /^[A-Z0-9][A-Z0-9-]{2,31}$/.test(v);
const departure = {membershipId:['membership',uuid],destination:['destination',destination]};
const transfer = {caseId:['case',uuid],groupId:['group',uuid]};
const confirmed = {revision:['revision',revision],requestId:['request',uuid]};
const learner = {studentId:['student',uuid]};
// Every argument is explicit, including nullable cursors. An omitted decision
// or an unrecognized property cannot change the action or grant extra subjects.
const routes = {
  workspace: [['school_admin','teacher','student'],'year_workspace',{}],
  context: [['school_admin','teacher','student'],'year_context',{historyYearId:['history_year',nullableId]}],
  // The only cross-school selector is discovery of the caller's own years.
  analytics: [['school_admin','teacher','student'],'year_analytics',{
    yearId:['year',nullableId],offset:['offset',v => Number.isInteger(v) && v>=0 && v<=100000]}],
  transitionDirectory: [admin,'transition_directory',{}],
  previewDeparture: [admin,'preview_departure',departure],
  confirmDeparture: [admin,'confirm_departure',{...departure,...confirmed}],
  previewTransfer: [admin,'preview_transfer',transfer],
  acceptTransfer: [admin,'accept_transfer',{...transfer,...confirmed}],
  cancelTransfer: [admin,'cancel_transfer',{caseId:['case',uuid],requestId:['request',uuid]}],
  recoveryStatus: [admin,'recovery_status',learner],
  openRecovery: [admin,'open_recovery',{...learner,requestId:['request',uuid],
    verificationConfirmed:['verified',v => v===true]}],
  cancelRecovery: [admin,'cancel_recovery',{...learner,caseId:['case',uuid]}],
  setupYear: [admin,'setup_year',{label:['label',text(4,32)],startsOn:['starts',date],endsOn:['ends',date]}],
  setupClass: [admin,'setup_school_class',{yearId:['target',uuid],gradeId:['grade',uuid],
    designation:['designation',oneOf('A','B','C','D','E')],sourceClassId:['source_class',nullableId]}],
  preview: [admin,'preview_progression',{yearId:['target',uuid],choices:['choices',placements]}],
  page: [admin,'progression_page',{planId:['plan',uuid],after:['after',nullableId]}],
  confirm: [admin,'confirm_progression',{planId:['plan',uuid],revision:['revision',revision],
    preserveUnfinished:['preserve_unfinished',v => typeof v === 'boolean']}],
  stage: [admin,'stage_progression',{planId:['plan',uuid],requestId:['request',uuid],
    limit:['limit',v => Number.isInteger(v) && v >= 1 && v <= 250]}],
  activate: [admin,'activate_progression',{planId:['plan',uuid],revision:['revision',revision]}],
  withdraw: [admin,'withdraw_progression',{planId:['plan',uuid]}],
  approveSubject: [admin,'approve_placement_subject',{placementId:['placement',uuid],subjectId:['subject',uuid]}],
  createClassroom: [['teacher'],'create_subject_classroom',{yearId:['year',uuid],programmeId:['program',uuid],
    designation:['designation',oneOf('A','B','C','D','E')]}],
  claims: [admin,'list_teaching_claims',{status:['status',oneOf('open','retain','correction','handover','superseded')],
    after:['after',nullableId]}],
  reviewClaim: [admin,'review_teaching_claim',{caseId:['case',uuid]}],
  resolveClaim: [admin,'resolve_teaching_claim',{caseId:['case',uuid],revision:['revision',revision],
    decision:['decision',oneOf('retain','correction','handover')],reason:['reason',text(1,500)]}],
};

const invalid = () => ({status:400,error:'invalid_year_request'});
const denied = () => ({status:403,error:'year_unavailable'});
const unavailable = () => ({status:503,error:'year_service_unavailable'});
const conflict = new Set(['preview_stale','confirmation_conflict','batch_replay_conflict','plan_not_ready',
  'transition_changed','transition_blocked','transition_conflict','recovery_pending','recovery_conflict',
  'placement_roster_empty','unfinished_work_unresolved','staging_mismatch','setup_already_confirmed',
  'year_setup_conflict','continuation_conflict','year_read_only','teaching_claim_changed',
  'classroom_reconciliation_required','classroom_roster_reconciliation_required','enrollment_handover_review_required']);

export async function yearCommand(identity,body,rpc) {
  if (!identity || !uuid(identity.actorId) || !uuid(identity.sessionId)) return denied();
  if (plain(body) && body.action==='assistant') {
    return handleAssistant(identity,body,rpc,{uuid,text,revision,plain,denied,invalid,unavailable});
  }
  if (plain(body) && body.action==='intervention') {
    const result=await handleIntervention(identity,body,rpc,{uuid,nullableId,text,revision,date,plain,uniqueIds,denied,invalid,unavailable});
    if(identity.role==='teacher'&&result.status===200&&body.command.op==='board'){
      try{
        const roster=result.data.roster;
        const names=await classroomNames(body.command.assignmentId,roster);
        result.data.roster=roster.map(({id})=>({id,name:names.get(id)}));
      }catch{return unavailable()}
    }
    if(identity.ai===true&&result.status===200&&['board','inbox'].includes(body.command.op))result.data.aiAvailable=true;
    return result;
  }
  if (plain(body) && ['advancedAnalytics','exportAnalytics','exportHistory'].includes(body.action)) {
    const personal=body.action==='exportHistory';
    if (personal?identity.role!=='student':!['teacher','school_admin'].includes(identity.role)) return denied();
    if (identity.analytics!==true || (personal&&identity.learnerProfile!==true)) return unavailable();
    const keys=personal?['action','schoolId']:['action','schoolId','yearId','assignmentId','releaseId'];
    if (Object.keys(body).length!==keys.length || !keys.every(key=>Object.hasOwn(body,key))) return invalid();
    if (personal?body.schoolId!==null:!uuid(body.schoolId)||!uuid(body.yearId)||!uuid(body.releaseId)||
        (identity.role==='teacher'?!uuid(body.assignmentId):body.assignmentId!==null)) return invalid();
    const verified={p_actor:identity.actorId,p_session:identity.sessionId};
    try {
      const {data,error}=personal?await rpc('service_learner_export_24',verified):
        await rpc('service_staff_evidence_24',{...verified,p_school:body.schoolId,p_year:body.yearId,
          p_assignment:body.assignmentId,p_release:body.releaseId});
      if(error?.code==='42501')return denied();
      if(error?.code==='54000')return {status:413,error:'analytics_limit'};
      if(error)return unavailable();
      if(personal)return validHistoryExport(data)?{status:200,data:{version:'history-24-v1',...data}}:unavailable();
      const named=body.action==='advancedAnalytics'&&identity.role==='teacher'&&data.scope==='current';
      const names=named?await classroomNames(body.assignmentId,data.learners):undefined;
      const report=staffReport(data,body,identity.role,names);
      if(report&&body.action==='advancedAnalytics'&&identity.interventions===true&&
          report.role==='teacher'&&report.scope==='current')report.canIntervene=true;
      return report?{status:200,data:report}:denied();
    } catch {
      return unavailable();
    }
  }
  if (plain(body) && (body.action==='learnerProfile' || body.action==='learnerLinks')) {
    if (identity.role!=='student') return denied();
    if (identity.learnerProfile!==true) return unavailable();
    if (body.schoolId!==null || !Number.isSafeInteger(body.offset) || body.offset<0 || body.offset>100000
        || Object.keys(body).some(key=>!['action','schoolId','offset'].includes(key))) return invalid();
    const operation=body.action==='learnerProfile'?'service_learner_profile_23':'service_learner_links_23';
    try {
      const {data,error}=await rpc(operation,{p_actor:identity.actorId,p_session:identity.sessionId,p_offset:body.offset});
      if (error?.code==='42501') return denied();
      if (error || !validProfilePage(body.action,body.offset,data)) return unavailable();
      if(identity.analytics===true&&body.action==='learnerProfile')return {status:200,data:{...data,historyExport:true}};
      return {status:200,data};
    } catch {
      return unavailable();
    }
  }
  if (!plain(body) || typeof body.action !== 'string' || !Object.hasOwn(routes,body.action)
      || !(uuid(body.schoolId) || (body.action==='analytics' && identity.role==='student'
        && body.schoolId===null && body.yearId===null))) return invalid();
  const [roles,operation,fields] = routes[body.action];
  if (!roles.includes(identity.role)) return denied();
  if (Object.keys(body).some(k => !['action','schoolId'].includes(k) && !Object.hasOwn(fields,k))) return invalid();
  const args = {p_actor:identity.actorId,p_session:identity.sessionId,p_school:body.schoolId};
  for (const [name,[argument,validate]] of Object.entries(fields)) {
    if (!Object.hasOwn(body,name) || !validate(body[name])) return invalid();
    args['p_'+argument] = body[name];
  }
  try {
    const {data,error} = await rpc('service_'+operation+'_185',args);
    if (!error && operation==='year_workspace' && identity.interventions===true
        && (identity.role==='student'||(identity.role==='teacher'&&identity.analytics===true))
        && data?.context?.role===identity.role && data.context.readOnly===false && data.context.schoolId===body.schoolId)
      return {status:200,data:{...data,interventions:true}};
    if (!error && operation==='year_analytics' && identity.analytics===true && ['teacher','school_admin'].includes(identity.role)
        && body.yearId!==null && data?.role===identity.role && data.readOnly===true && Array.isArray(data.rows))
      return {status:200,data:{...data,advancedAnalytics:true}};
    // Advertise the extra views only when the student's year index is already being read.
    if (!error && operation==='year_analytics' && identity.role==='student' && identity.learnerProfile===true
        && body.schoolId===null && body.yearId===null && data?.role==='student' && data.readOnly===true
        && Array.isArray(data.years)) return {status:200,data:{...data,learnerProfile:true}};
    if (!error) return data == null && operation !== 'withdraw_progression' ? unavailable() : {status:200,data:data ?? null};
    if (error.code === '42501' || /_unavailable$|_denied$/.test(error.message)) return denied();
    if (conflict.has(error.message)) return {status:409,error:error.message};
    if (['22007','22P02','23514'].includes(error.code) ||
        ['transition_invalid','analytics_invalid','invalid_choices','year_setup_invalid','placement_invalid','classroom_selector_invalid','teaching_claim_decision_invalid'].includes(error.message))
      return invalid();
    return unavailable();
  } catch {
    // An unconfirmed result must be checked before retry. Never log a payload
    // or expose provider diagnostics to a client.
    return unavailable();
  }
}
