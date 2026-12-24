const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const historyKey=actor=>'haiedu:teacher-recent:v1:'+actor;
export function recentTeacherClasses(actor,storage=globalThis.sessionStorage){try{return JSON.parse(storage.getItem(historyKey(actor))||'[]').filter(uuid).slice(0,4);}catch{return [];}}
export function rememberTeacherClass(actor,id){if(!actor||!uuid(id))return;try{sessionStorage.setItem(historyKey(actor),JSON.stringify([id,...recentTeacherClasses(actor).filter(v=>v!==id)].slice(0,4)));}catch{}}
// The last class and unit opened in Review or Assignments, for this account and tab only.
// It is a starting point, never a permission: the server checks every opened class.
const contextKey=actor=>'haiedu:teacher-last-unit:v1:'+actor;
const contextFields=['classId','assignmentId','curriculumReleaseId','unitId'];
export function lastTeacherContext(actor){try{const v=JSON.parse(sessionStorage.getItem(contextKey(actor)));return v&&contextFields.every(k=>uuid(v[k]))?Object.fromEntries(contextFields.map(k=>[k,v[k]])):null;}catch{return null;}}
export function rememberTeacherContext(actor,value){if(!actor||!contextFields.every(k=>uuid(value?.[k])))return;try{sessionStorage.setItem(contextKey(actor),JSON.stringify(Object.fromEntries(contextFields.map(k=>[k,value[k]]))));}catch{}}
export function forgetTeacherContext(actor){try{sessionStorage.removeItem(contextKey(actor));}catch{}}
export function clearTeacherRecent(actor){forgetTeacherContext(actor);try{sessionStorage.removeItem(historyKey(actor));}catch{}}
export function todayRequest(actor,search=globalThis.location.search,storage=globalThis.sessionStorage){const q=new URLSearchParams(search);return {recent:recentTeacherClasses(actor,storage),...(q.get('queueAssignment')?{assignmentId:q.get('queueAssignment')}:{}),...(q.get('todayWork')?{workId:q.get('todayWork')}: {})};}
