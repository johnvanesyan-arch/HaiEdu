// Validate the whole service projection before returning it. Reject unrecognised
// fields at every level so a later SQL change cannot expose raw learner data.
const id=value=>typeof value==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const label=value=>typeof value==='string'&&value.trim().length>0;
const positive=value=>Number.isSafeInteger(value)&&value>0;
const releaseNumber=value=>Number.isSafeInteger(value)&&value>=0;
const grade=value=>positive(value)&&value<=12;
function shape(value,fields){
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===Object.keys(fields).length&&
    Object.entries(fields).every(([key,validate])=>Object.hasOwn(value,key)&&validate(value[key]));
}
const skill={skillId:id,name:label};
const endpoint=value=>shape(value,{...skill,releaseId:id,releaseNumber,grade,subject:label});
const link=value=>shape(value,{source:endpoint,target:endpoint,version:positive});
const event=value=>shape(value,{
  schoolId:id,schoolName:label,yearId:id,yearLabel:label,scope:v=>['current','history'].includes(v),
  grade,subjectId:id,subject:label,programmeId:id,releaseId:id,releaseNumber,unitId:id,unitTitle:label,
  blueprintId:id,modelId:id,modelVersion:label,mode:v=>['diagnostic','mastery_check','practice','chapter_review'].includes(v),
  completedAt:v=>label(v)&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v)),
  passed:v=>v===null||(value.mode==='mastery_check'&&typeof v==='boolean'),
  skills:v=>Array.isArray(v)&&v.every(s=>shape(s,skill)),
});

export function validProfilePage(action,offset,result){
  const timeline=action==='learnerProfile';
  return shape(result,{
    role:v=>v==='student',readOnly:v=>v===true,offset:v=>v===offset,hasMore:v=>typeof v==='boolean',
    [timeline?'events':'links']:rows=>Array.isArray(rows)&&rows.length<=20&&
      (!result.hasMore||rows.length===20)&&rows.every(timeline?event:link),
  });
}

export function validHistoryExport(result){
  return shape(result,{role:v=>v==='student',readOnly:v=>v===true,
    events:rows=>Array.isArray(rows)&&rows.length<=1000&&rows.every(event)});
}
