import {commonTextHy} from './common-copy.hy.mjs';
import {sharedChromeTextHy} from './shared-chrome.hy.mjs';
import {uxTextHy} from './ux-copy.hy.mjs';
import {errorTextHy} from './interface-errors.hy.mjs';

// Static page copy is resolved by the build. Dynamic browser chrome only loads
// the runtime namespaces; every value still belongs to the canonical hy index.
const entries=Object.create(null);
for(const catalogue of [commonTextHy,sharedChromeTextHy,uxTextHy,
  Object.fromEntries(Object.entries(errorTextHy).map(([key,text])=>['error.'+key,text]))]) {
  for(const key of Object.keys(catalogue)) {
    const property=Object.getOwnPropertyDescriptor(catalogue,key);
    if(Object.hasOwn(entries,key)||!property||!Object.hasOwn(property,'value')||typeof property.value!=='string')throw Error('interface_copy_catalogue_invalid');
    entries[key]=property.value;
  }
}
export const runtimeHyText=Object.freeze(entries);
