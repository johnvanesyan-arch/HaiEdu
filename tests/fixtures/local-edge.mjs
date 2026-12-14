import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
// Capture a real Deno.serve entrypoint and its local dependency graph. Only
// the SDK is substituted. The older rate fixtures also supply a session double.
export function localEdge(name,admin,env,active){
  let handler;const root=path.resolve('supabase/functions'),cache=new Map(),messages=[];
  const context=vm.createContext({Response,Request,Headers,atob,URL,TextDecoder,TextEncoder,AbortController,setTimeout,clearTimeout,crypto,
    console:{error:(...x)=>messages.push(x),warn:(...x)=>messages.push(x)},
    Deno:{env:{get:n=>env[n]},serve:fn=>{handler=fn;}}});
  function load(file){
    if(active!==undefined&&file===path.join(root,'_shared/auth.ts'))return {hasActiveLiveSession:async()=>active};
    if(!file.startsWith(root+path.sep))throw Error('Fixture import outside Edge source');
    if(cache.has(file))return cache.get(file).exports;
    const module={exports:{}};cache.set(file,module);
    const code=ts.transpile(readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
    const require=specifier=>specifier.startsWith('npm:@supabase/supabase-js')?{createClient:()=>admin}:load(path.resolve(path.dirname(file),specifier));
    const fn=vm.runInContext('(function(require,module,exports){'+code+'\n})',context,{filename:file});fn(require,module,module.exports);return module.exports;
  }
  load(path.join(root,name,'index.ts'));if(typeof handler!=='function')throw Error('No endpoint captured: '+name);
  return {handler,messages};
}
