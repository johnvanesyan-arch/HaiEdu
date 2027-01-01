// VM fixtures strip imports from real UI modules. Supply the same pure text
// formatter and scoped dictionaries that native module loading provides.
export {unitName,unitNumber,unitOptionName} from '../../web/unit-names.mjs';
export {uiText} from '../../web/interface-locale.mjs';
export {learningTextHy} from '../../web/learning-copy.hy.mjs';
export {learningPagesTextHy} from '../../web/learning-pages-copy.hy.mjs';
export {adminTextHy} from '../../web/admin-copy.hy.mjs';
export {adminSharedTextHy} from '../../web/admin-shared-copy.hy.mjs';
export {learnerWorkspaceTextHy} from '../../web/learner-workspace-copy.hy.mjs';
export * from '../../web/course-results.mjs';
