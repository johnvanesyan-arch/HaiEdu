import {advancedAnalyticsTextHy} from './advanced-analytics-copy.hy.mjs';
import {nationalTextHy} from './national-copy.hy.mjs';
import {aiAssistanceTextHy} from './ai-assistance-copy.hy.mjs';
import {interventionsTextHy} from './interventions-copy.hy.mjs';
import {learnerProfileTextHy} from './learner-profile-copy.hy.mjs';
import {betaTextHy} from './beta-copy.hy.mjs';
import {yearContinuityTextHy} from './year-continuity-copy.hy.mjs';
import {yearWorkspaceTextHy} from './year-workspace-copy.hy.mjs';
import {yearClaimsTextHy} from './year-claims-copy.hy.mjs';
import {yearAdminTextHy} from './year-admin-copy.hy.mjs';
import {teacherHomeTextHy} from './teacher-home-copy.hy.mjs';
import {teacherReviewTextHy} from './teacher-review-copy.hy.mjs';
import {teacherTasksTextHy} from './teacher-tasks-copy.hy.mjs';
import {teacherPreviewTextHy} from './teacher-preview-copy.hy.mjs';
import {contentEditorTextHy} from './content-editor-copy.hy.mjs';
import {contentGuidesTextHy} from './content-guides-copy.hy.mjs';
import {contentReviewTextHy} from './content-review-copy.hy.mjs';
import {dashboardTextHy} from './dashboard-copy.hy.mjs';
import {serviceFeedbackTextHy} from './service-feedback-copy.hy.mjs';
import {accessTextHy} from './access-copy.hy.mjs';
import {joinTextHy} from './join-copy.hy.mjs';
import {privacyTextHy} from './privacy-copy.hy.mjs';
import {runtimeHyText} from './runtime-locale.hy.mjs';
import {staticTextHy} from './static-interface.hy.mjs';
import {learningTextHy} from './learning-copy.hy.mjs';
import {learningPagesTextHy} from './learning-pages-copy.hy.mjs';
import {adminTextHy} from './admin-copy.hy.mjs';
import {adminSharedTextHy} from './admin-shared-copy.hy.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';

// Canonical build/server-template catalogue. Browser consumers import their
// scoped catalogue directly; feature copy stays outside common chrome imports.
// No DOM, Auth, locale switching or provider side effects.
export const scopedHyCatalogues=Object.freeze({
  'web/advanced-analytics-copy.hy.mjs':Object.freeze({exportName:'advancedAnalyticsTextHy',text:advancedAnalyticsTextHy}),
  'web/national-copy.hy.mjs':Object.freeze({exportName:'nationalTextHy',text:nationalTextHy}),
  'web/ai-assistance-copy.hy.mjs':Object.freeze({exportName:'aiAssistanceTextHy',text:aiAssistanceTextHy}),
  'web/interventions-copy.hy.mjs':Object.freeze({exportName:'interventionsTextHy',text:interventionsTextHy}),
  'web/learner-profile-copy.hy.mjs':Object.freeze({exportName:'learnerProfileTextHy',text:learnerProfileTextHy}),
  'web/beta-copy.hy.mjs':Object.freeze({exportName:'betaTextHy',text:betaTextHy}),
  'web/year-continuity-copy.hy.mjs':Object.freeze({exportName:'yearContinuityTextHy',text:yearContinuityTextHy}),
  'web/year-workspace-copy.hy.mjs':Object.freeze({exportName:'yearWorkspaceTextHy',text:yearWorkspaceTextHy}),
  'web/year-claims-copy.hy.mjs':Object.freeze({exportName:'yearClaimsTextHy',text:yearClaimsTextHy}),
  'web/year-admin-copy.hy.mjs':Object.freeze({exportName:'yearAdminTextHy',text:yearAdminTextHy}),
  'web/learning-copy.hy.mjs':Object.freeze({exportName:'learningTextHy',text:learningTextHy}),
  'web/learning-pages-copy.hy.mjs':Object.freeze({exportName:'learningPagesTextHy',text:learningPagesTextHy}),
  'web/admin-copy.hy.mjs':Object.freeze({exportName:'adminTextHy',text:adminTextHy}),
  'web/admin-shared-copy.hy.mjs':Object.freeze({exportName:'adminSharedTextHy',text:adminSharedTextHy}),
  'web/learner-workspace-copy.hy.mjs':Object.freeze({exportName:'learnerWorkspaceTextHy',text:learnerWorkspaceTextHy}),
  'web/access-copy.hy.mjs':Object.freeze({exportName:'accessTextHy',text:accessTextHy}),
  'web/join-copy.hy.mjs':Object.freeze({exportName:'joinTextHy',text:joinTextHy}),
  'web/privacy-copy.hy.mjs':Object.freeze({exportName:'privacyTextHy',text:privacyTextHy}),
  'web/teacher-home-copy.hy.mjs':Object.freeze({exportName:'teacherHomeTextHy',text:teacherHomeTextHy}),
  'web/teacher-review-copy.hy.mjs':Object.freeze({exportName:'teacherReviewTextHy',text:teacherReviewTextHy}),
  'web/teacher-tasks-copy.hy.mjs':Object.freeze({exportName:'teacherTasksTextHy',text:teacherTasksTextHy}),
  'web/teacher-preview-copy.hy.mjs':Object.freeze({exportName:'teacherPreviewTextHy',text:teacherPreviewTextHy}),
  'web/content-editor-copy.hy.mjs':Object.freeze({exportName:'contentEditorTextHy',text:contentEditorTextHy}),
  'web/content-guides-copy.hy.mjs':Object.freeze({exportName:'contentGuidesTextHy',text:contentGuidesTextHy}),
  'web/content-review-copy.hy.mjs':Object.freeze({exportName:'contentReviewTextHy',text:contentReviewTextHy}),
  'web/dashboard-copy.hy.mjs':Object.freeze({exportName:'dashboardTextHy',text:dashboardTextHy}),
  'web/service-feedback-copy.hy.mjs':Object.freeze({exportName:'serviceFeedbackTextHy',text:serviceFeedbackTextHy}),
});
const entries=Object.create(null);
for(const catalogue of [runtimeHyText,staticTextHy,...Object.values(scopedHyCatalogues).map(scope=>scope.text)]) {
  for(const key of Object.keys(catalogue)) {
    const property=Object.getOwnPropertyDescriptor(catalogue,key);
    if(Object.hasOwn(entries,key)||!property||!Object.hasOwn(property,'value')||typeof property.value!=='string')throw Error('interface_copy_catalogue_invalid');
    entries[key]=property.value;
  }
}
export const hyText=Object.freeze(entries);
export const interfaceLocale=Object.freeze({language:'hy',version:1,review:'existing copy reused; human Armenian review deferred'});
