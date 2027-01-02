import {uiText} from './interface-locale.mjs';
import {adminSharedTextHy} from './admin-shared-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { escapeHtml as esc } from './learning-navigation.mjs';
import { classResults, passTotals, renderSchoolResults } from './school-results.mjs';
import { renderEvidenceGroups } from './analytics-provenance.mjs';
import {numericDate} from './local-dates.mjs';
import {meterBar} from './learning-meter.mjs';
import {analyticsClassOptions,analyticsClassOptionsMarkup} from './class-history.mjs';
export function mountSchoolAnalytics(root,supabase,schoolId) {
  let live=true,version=0,classOptions=[];
  const fields=[['academicYearId',uiText('admin.shared.schoolAnalytics.year',undefined,adminSharedTextHy)],['subjectProgramId',uiText('admin.shared.schoolAnalytics.programme',undefined,adminSharedTextHy)],['classId',uiText('admin.shared.schoolAnalytics.class',undefined,adminSharedTextHy)],['curriculumReleaseId',uiText('admin.shared.schoolAnalytics.release',undefined,adminSharedTextHy)],['unitId',uiText('admin.shared.schoolAnalytics.unit',undefined,adminSharedTextHy)]];
  const choice=([key,label])=>`<label class="form-field"><span>${label}</span><select name="${key}" aria-label="${label}"><option value="">${uiText('admin.shared.schoolAnalytics.all',undefined,adminSharedTextHy)}</option></select></label>`;
  // The choice of year, subject and class is always in view; on a phone the whole form waits in one fold.
  root.innerHTML=`<details class="sa-fold school-analytics-choice" data-filters><summary>${uiText('admin.shared.schoolAnalytics.filters',undefined,adminSharedTextHy)}</summary><form class="school-analytics-filters"><div>${fields.slice(0,3).map(choice).join('')}</div><details class="sa-inner-fold" data-more-filters><summary>${uiText('admin.shared.schoolAnalytics.more',undefined,adminSharedTextHy)}</summary><div>${fields.slice(3).map(choice).join('')}<label class="class-archive-toggle"><input type="checkbox" name="includeArchived"><span>${uiText('admin.shared.schoolAnalytics.includeArchive',undefined,adminSharedTextHy)}</span></label></div></details></form></details><p role="status"></p><button type="button" class="ghost" data-retry hidden>${uiText('admin.shared.schoolAnalytics.retry',undefined,adminSharedTextHy)}</button><div data-metrics class="sa-stats"></div><div data-results class="sa-page"></div><details class="sa-fold" data-record hidden><summary>${uiText('admin.shared.schoolAnalytics.record',undefined,adminSharedTextHy)}</summary><div data-evidence></div></details>`;
  root.querySelector('[data-filters]').open=(root.closest('main')??root).clientWidth>=42*parseFloat(getComputedStyle(document.documentElement).fontSize);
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
      const a=data.analytics,classes=classResults(data);
      // The same pupils as in the grid below; an older service sends no classes.
      const checks=classes?passTotals(classes):{passed:a.mastery?.passedContexts,attempted:a.mastery?.attemptedContexts};
      const tile=(label,value,note,bar='')=>`<div class="sa-stat"><strong>${value}</strong><span>${label}</span>${bar}<small>${note}</small></div>`;
      const part=(label,done,all,note)=>Number(all)>0?tile(label,`${esc(done)} <span class="sa-stat-whole">/ ${esc(all)}</span>`,note,meterBar(done,all)):tile(label,'—',note);
      const last=numericDate(a.evidence.lastActivityAt);
      root.querySelector('[data-metrics]').innerHTML=part(uiText('admin.shared.schoolAnalytics.participated',undefined,adminSharedTextHy),a.participation.students,a.enrollment.students,uiText('admin.shared.schoolAnalytics.participatedNote',undefined,adminSharedTextHy))
        +part(uiText('admin.shared.schoolAnalytics.diagnostic',undefined,adminSharedTextHy),a.diagnostic?.completedContexts,a.diagnostic?.eligibleContexts,uiText('admin.shared.schoolAnalytics.diagnosticNote',undefined,adminSharedTextHy))
        +part(uiText('admin.shared.schoolAnalytics.mastery',undefined,adminSharedTextHy),checks.passed,checks.attempted,uiText('admin.shared.schoolAnalytics.masteryNote',undefined,adminSharedTextHy))
        +tile(uiText('admin.shared.schoolAnalytics.completed',undefined,adminSharedTextHy),esc(a.evidence.completedSessions),[uiText('admin.shared.schoolAnalytics.reviewPrefix',undefined,adminSharedTextHy)+a.chapterReview.completedSessions,last?uiText('admin.shared.schoolAnalytics.lastPrefix',undefined,adminSharedTextHy)+last:''].filter(Boolean).join(' · '));
      const listed=renderSchoolResults(root.querySelector('[data-results]'),data,{participation:true});
      renderEvidenceGroups(root.querySelector('[data-evidence]'),data);record.hidden=false;
      message.textContent=!Number(a.enrollment.students)?uiText('admin.shared.schoolAnalytics.noPupils',undefined,adminSharedTextHy):listed?'':uiText('admin.shared.schoolAnalytics.noWork',undefined,adminSharedTextHy);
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
