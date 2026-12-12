import {runtimeHyText} from './runtime-locale.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';

const problem=code=>Object.assign(new Error(code),{code});
function parts(pattern) {
  if(typeof pattern!=='string')throw problem('interface_copy_template_invalid');
  const chunks=[];let literal='';
  for(let i=0;i<pattern.length;) {
    const char=pattern[i];
    if((char==='{'||char==='}')&&pattern[i+1]===char){literal+=char;i+=2;continue;}
    if(char==='}')throw problem('interface_copy_template_invalid');
    if(char!=='{'){literal+=char;i++;continue;}
    const end=pattern.indexOf('}',i+1),name=pattern.slice(i+1,end);
    if(end<0||!(/^[A-Za-z][A-Za-z0-9_]*$/).test(name))throw problem('interface_copy_template_invalid');
    if(literal){chunks.push({text:literal});literal='';}
    chunks.push({name});i=end+1;
  }
  if(literal)chunks.push({text:literal});return chunks;
}
export function copyParameters(pattern) {return [...new Set(parts(pattern).filter(part=>part.name).map(part=>part.name))].sort();}

// Plain text only. DOM callers use textContent; HTML renderers keep their
// existing escaping boundary. Parameter contents are never translated.
export function uiText(key,params,catalogue=runtimeHyText) {
  const pattern=ownErrorLabel(catalogue,key);
  if(pattern===undefined)throw problem('interface_copy_missing');
  const required=copyParameters(pattern);
  const values=params===undefined?{}:params;
  if(!values||typeof values!=='object'||Array.isArray(values))throw problem('interface_copy_parameters_invalid');
  const prototype=Object.getPrototypeOf(values);
  // Plain records from another JS realm are valid too (native frames/VM tests).
  if(prototype!==null&&Object.getPrototypeOf(prototype)!==null)throw problem('interface_copy_parameters_invalid');
  const actual=Object.getOwnPropertyNames(values).sort();
  if(actual.length!==required.length||actual.some((name,index)=>name!==required[index]))throw problem('interface_copy_parameters_invalid');
  const safe=Object.create(null);
  for(const name of required) {
    const entry=Object.getOwnPropertyDescriptor(values,name);
    if(!entry||!Object.hasOwn(entry,'value')
      ||!(typeof entry.value==='string'||typeof entry.value==='number'&&Number.isFinite(entry.value)))throw problem('interface_copy_parameters_invalid');
    safe[name]=String(entry.value);
  }
  return parts(pattern).map(part=>part.name?safe[part.name]:part.text).join('');
}
