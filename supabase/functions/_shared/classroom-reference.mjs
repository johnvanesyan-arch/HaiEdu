import {dashboardTextHy} from './dashboard-copy.hy.mjs';

// The same reference must work on a one-pupil result, a filtered task page and
// the full roster. Use the authorized teaching assignment, never array position,
// enrollment, name or contact details. See private.classroom_label_w3 for SQL.
const encoder=new TextEncoder();
async function reference(assignment,learner){
  const input='classroom-v1/'+assignment.toLowerCase()+'/'+learner.toLowerCase();
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(input));
  const hex=Array.from(new Uint8Array(digest,0,6),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  return hex.slice(0,4)+'-'+hex.slice(4,8)+'-'+hex.slice(8);
}

export async function classroomNames(assignment,rows,key='name'){
  const names=new Map(),seen=new Map();
  const refs=await Promise.all(rows.map(row=>reference(assignment,row.id)));
  rows.forEach((row,i)=>{
    const code=refs[i];
    // A truncated digest is a display aid only. Never guess a recipient if
    // different pupils happen to receive the same reference.
    if(seen.has(code)&&seen.get(code)!==row.id)throw Error('classroom_reference_conflict');
    seen.set(code,row.id);
    const label=row[key]?.trim()||dashboardTextHy.student;
    names.set(row.id,label+' · № '+code);
  });
  return names;
}

export async function teacherClassLabels(classes){
  return Promise.all(classes.map(async klass=>{
    if(!klass.assignmentId||!klass.students?.length)return klass;
    const names=await classroomNames(klass.assignmentId,klass.students,'displayName');
    return {...klass,students:klass.students.map(s=>({...s,displayName:names.get(s.id)}))};
  }));
}
