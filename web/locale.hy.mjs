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
  'web/learning-copy.hy.mjs':Object.freeze({exportName:'learningTextHy',text:learningTextHy}),
  'web/learning-pages-copy.hy.mjs':Object.freeze({exportName:'learningPagesTextHy',text:learningPagesTextHy}),
  'web/admin-copy.hy.mjs':Object.freeze({exportName:'adminTextHy',text:adminTextHy}),
  'web/admin-shared-copy.hy.mjs':Object.freeze({exportName:'adminSharedTextHy',text:adminSharedTextHy}),
  'web/learner-workspace-copy.hy.mjs':Object.freeze({exportName:'learnerWorkspaceTextHy',text:learnerWorkspaceTextHy}),
  'web/access-copy.hy.mjs':Object.freeze({exportName:'accessTextHy',text:accessTextHy}),
  'web/join-copy.hy.mjs':Object.freeze({exportName:'joinTextHy',text:joinTextHy}),
  'web/privacy-copy.hy.mjs':Object.freeze({exportName:'privacyTextHy',text:privacyTextHy}),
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
