import {uiText} from './interface-locale.mjs';
import {adminSharedTextHy} from './admin-shared-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { escapeHtml as esc } from './learning-navigation.mjs';
import { renderSchoolResults } from './school-results.mjs';
import { renderEvidenceGroups } from './analytics-provenance.mjs';
import {analyticsClassOptions,analyticsClassOptionsMarkup} from './class-history.mjs';
export function mountSchoolAnalytics(root,supabase,schoolId) {
  let live=true,version=0,classOptions=[];
  const fields=[['academicYearId',uiText('admin.shared.schoolAnalytics.year',undefined,adminSharedTextHy)],['subjectProgramId',uiText('admin.shared.schoolAnalytics.programme',undefined,adminSharedTextHy)],['classId',uiText('admin.shared.schoolAnalytics.class',undefined,adminSharedTextHy)],['curriculumReleaseId',uiText('admin.shared.schoolAnalytics.release',undefined,adminSharedTextHy)],['unitId',uiText('admin.shared.schoolAnalytics.unit',undefined,adminSharedTextHy)]];
  // Numbers first, then one row per class; the choice of scope and the full record wait in folds.
  root.innerHTML=`<p role="status"></p><button type="button" class="ghost" data-retry hidden>${uiText('admin.shared.schoolAnalytics.retry',undefined,adminSharedTextHy)}</button><div data-metrics></div><div data-results class="sa-page"></div><details class="sa-inner-fold"><summary>${uiText('admin.shared.schoolAnalytics.filters',undefined,adminSharedTextHy)}</summary><form class="sa-form school-analytics-filters">${fields.map(([key,label])=>`<label class="form-field">${label}<select name="${key}" aria-label="${label}"><option value="">${uiText('admin.shared.schoolAnalytics.all',undefined,adminSharedTextHy)}</option></select></label>`).join('')}<label class="class-archive-toggle"><input type="checkbox" name="includeArchived"><span>${uiText('admin.shared.schoolAnalytics.includeArchive',undefined,adminSharedTextHy)}</span></label></form></details><details class="sa-inner-fold" data-record hidden><summary>${uiText('admin.shared.schoolAnalytics.record',undefined,adminSharedTextHy)}</summary><div data-evidence></div></details>`;
  const form=root.querySelector('form'),message=root.querySelector('[role=status]'),retry=root.querySelector('[data-retry]'),record=root.querySelector('[data-record]');
  async function load() {
    const request=++version;retry.hidden=record.hidden=true;root.querySelector('[data-results]').replaceChildren();root.querySelector('[data-metrics]').replaceChildren();root.querySelector('[data-evidence]').replaceChildren();message.textContent=uiText('admin.shared.schoolAnalytics.loading',undefined,adminSharedTextHy);
    const body={schoolId};for(const [key] of fields)if(form.elements[key].value)body[key]=form.elements[key].value;
    try {
      const {data,error}=await invokeRateAware(supabase,'get-school-performance-analytics',{body});
      if(!live||request!==version)return;
      if(error||!data?.analytics)throw (rateLimitMessage(error) ? error : (new Error(uiText('admin.shared.schoolAnalytics.unavailable',undefined,adminSharedTextHy))));
      classOptions=data.options.classes ?? [];
      for(const [key,list] of [['academicYearId','academicYears'],['subjectProgramId','programmes'],['classId','classes'],['curriculumReleaseId','releases'],['unitId','units']]) {
        const select=form.elements[key];const selected=data.scope[key] ?? '';
        let rows=(data.options[list] ?? []).filter(row=>key!=='unitId'||row.curriculumReleaseId===data.scope.curriculumReleaseId);
        if(key==='classId'){
          if(rows.some(row=>row.id===selected&&row.isActive===false))form.elements.includeArchived.checked=true;
          rows=analyticsClassOptions(rows,{programmeId:data.scope.subjectProgramId,includeArchived:form.elements.includeArchived.checked,selectedId:selected});
        }
        select.innerHTML=`<option value="">${uiText('admin.shared.schoolAnalytics.all',undefined,adminSharedTextHy)}</option>`+(key==='classId'?analyticsClassOptionsMarkup(rows):rows.map(row=>`<option value="${esc(row.id)}">${esc(row.label||row.name)}</option>`).join(''));select.value=selected;
      }
      const a=data.analytics;
      root.querySelector('[data-metrics]').innerHTML=`<p>${a.enrollment.students}${uiText('admin.shared.schoolAnalytics.enrollmentSuffix',undefined,adminSharedTextHy)}${a.participation.students}${uiText('admin.shared.schoolAnalytics.participationSuffix',undefined,adminSharedTextHy)}${a.evidence.completedSessions}${uiText('admin.shared.schoolAnalytics.completedSuffix',undefined,adminSharedTextHy)}${a.chapterReview.completedSessions}${uiText('admin.shared.schoolAnalytics.reviewSuffix',undefined,adminSharedTextHy)}</p>`;
      renderSchoolResults(root.querySelector('[data-results]'),data);
      renderEvidenceGroups(root.querySelector('[data-evidence]'),data);record.hidden=false;message.textContent='';
    }catch(error){if(live&&request===version){message.textContent=(rateLimitMessage(error) ?? uiText('admin.shared.schoolAnalytics.unavailable',undefined,adminSharedTextHy));retry.hidden=false;}}
  }
  form.addEventListener('submit',event=>event.preventDefault());
  retry.addEventListener('click',load);
  form.addEventListener('change',event=>{
    const key=event.target.name;
    if(key==='includeArchived'){
      if(!form.elements.includeArchived.checked&&classOptions.some(row=>row.id===form.elements.classId.value&&row.isActive===false)){
        form.elements.classId.value='';form.elements.curriculumReleaseId.value='';form.elements.unitId.value='';
      }
      load();return;
    }
    for(const [downstream] of fields.slice(fields.findIndex(([field])=>field===key)+1))form.elements[downstream].value='';
    load();
  });
  load();return()=>{live=false;++version;root.replaceChildren();};
}
