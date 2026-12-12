import {uiText} from './interface-locale.mjs';
import {adminSharedTextHy} from './admin-shared-copy.hy.mjs';
// Display only the account's own aggregate counts; never student names/content.
export function taskPrivacyRows(counts){
 if(!counts||typeof counts!=='object')return[];
 const fields=[['drafts',uiText('admin.shared.taskPrivacy.drafts',undefined,adminSharedTextHy)],['copies',uiText('admin.shared.taskPrivacy.copies',undefined,adminSharedTextHy)],
 ['deliveries',uiText('admin.shared.taskPrivacy.deliveries',undefined,adminSharedTextHy)],['sources',uiText('admin.shared.taskPrivacy.sources',undefined,adminSharedTextHy)],
 ['privateFeedback',uiText('admin.shared.taskPrivacy.privateFeedback',undefined,adminSharedTextHy)],['publishedFeedback',uiText('admin.shared.taskPrivacy.publishedFeedback',undefined,adminSharedTextHy)],
 ['received',uiText('admin.shared.taskPrivacy.received',undefined,adminSharedTextHy)],['workDrafts',uiText('admin.shared.taskPrivacy.workDrafts',undefined,adminSharedTextHy)],
 ['submissions',uiText('admin.shared.taskPrivacy.submissions',undefined,adminSharedTextHy)],['responseFiles',uiText('admin.shared.taskPrivacy.responseFiles',undefined,adminSharedTextHy)],
 ['receivedFeedback',uiText('admin.shared.taskPrivacy.receivedFeedback',undefined,adminSharedTextHy)],['pendingFileRemoval',uiText('admin.shared.taskPrivacy.pendingFileRemoval',undefined,adminSharedTextHy)]];
 return fields.filter(([k])=>Number.isSafeInteger(counts[k])&&counts[k]>0).map(([k,label])=>[label,counts[k]]);
}
export function erasurePresentation(request){
 const open=Boolean(request&&['pending','processing'].includes(request.status)),started=Boolean(request?.execution_started_at);
 return{open,started,canCancel:open&&!started,canReject:open&&!started,
  action:started?uiText('admin.shared.taskPrivacy.continueErasure',undefined,adminSharedTextHy):uiText('admin.shared.taskPrivacy.erasePermanently',undefined,adminSharedTextHy),
  progress:uiText('admin.shared.taskPrivacy.erasureProgress',undefined,adminSharedTextHy)};
}
