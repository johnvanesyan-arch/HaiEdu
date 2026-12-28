const actions={'manage-writing-assignments':'list','manage-resource-assignments':'list','manage-teacher-task-review':'deliveries'};
const keys=['assignmentId','curriculumReleaseId','unitId'];
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);

// Opening the class Assignments tab reads three lists. Permit only those exact
// read operations in already inspected class/unit scopes; no delivery, draft,
// review, upload, cancellation or publication operation is authorized here.
// Opening a class with weak skills, or its Skills tab, also lists sent practice; choosing, sending and cancelling it stay blocked.
export function teacherSentListReadAllowed(service,body,contexts=[]) {
  const practice=service==='manage-teacher-task-delivery'&&body?.action==='practice_list';
  if (!practice&&(!Object.hasOwn(actions,service)||body?.action!==actions[service])||!object(body)||Object.keys(body).length!==3) return false;
  if (!object(body.context)||Object.keys(body.context).length!==3||!keys.every(key=>typeof body.context[key]==='string'&&body.context[key])) return false;
  if (!contexts.some(context=>keys.every(key=>context[key]===body.context[key]))) return false;
  if (practice) return Boolean(object(body.payload)&&Object.keys(body.payload).length===0);
  const payload=body.payload,custom=service==='manage-teacher-task-review';
  return Boolean(object(payload)&&Object.keys(payload).length===(custom?1:2)
    && Number.isSafeInteger(payload.offset)&&payload.offset>=0&&payload.offset<=100000&&payload.offset%50===0
    && (custom||['current','history'].includes(payload.state)));
}

// Opening a class with weak skills lists its sent practice at once. For suites
// without an inspected scope list; the service still checks the class itself.
export function sentPracticeListReadAllowed(service,body) {
  return teacherSentListReadAllowed(service,body,[body?.context])&&service==='manage-teacher-task-delivery';
}

// A class without pupils opens on Invitations, which reads the school's own
// list. Permit that read only; adding the pupils stays blocked.
export function classPupilReadAllowed(service,body) {
  return service==='manage-institutional-teacher-class'&&Boolean(object(body))&&Object.keys(body).length===3
    && body.action==='pupil_choices'&&['classId','assignmentId'].every(key=>typeof body[key]==='string'&&body[key]!=='');
}
