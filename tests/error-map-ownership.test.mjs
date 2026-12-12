// Actual browser-module exports, with bounded synthetic clients and DOM nodes.
// OWN_MAP_BEFORE=1 selects exact retained pre-change module bytes; dependencies
// remain current and are bound separately by the source/evidence receipt.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,readdir,symlink,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const root=path.resolve('.'),before=process.env.OWN_MAP_BEFORE==='1';
const evidence=path.resolve('/workspace/work/sprint-18/localization/evidence');
const manifest=before?JSON.parse(await readFile(path.join(evidence,'baseline-manifest.json'),'utf8')):null;
const mirror=await mkdtemp(path.join(os.tmpdir(),'haiedu-own-map-node-'));
after(()=>rm(mirror,{recursive:true,force:true}));
await writeFile(path.join(mirror,'package.json'),'{"type":"module"}');
if(before)for(const name of await readdir(path.join(root,'web')))await symlink(path.join(root,'web',name),path.join(mirror,name));
async function selected(name){
 if(!before)return import(pathToFileURL(path.join(root,'web',name)).href);
 const {unlink}=await import('node:fs/promises');await unlink(path.join(mirror,name));
 await writeFile(path.join(mirror,name),await readFile(path.join(evidence,'blobs',manifest.files['web/'+name])));
 return import(pathToFileURL(path.join(mirror,name)).href);
}
const {feedbackApi}=await selected('teacher-feedback.mjs');
const {exactNumberErrorMessage,showExactNumberError}=await selected('exact-number-ui.mjs');
const feedbackFallback='Տվյալները չպահպանվեցին։ Ստուգեք կապը և փորձեք նորից։';
const numberFallback='Ստուգեք թվի գրությունը և կրկին փորձեք։ Պատասխանը չի գնահատվել, փորձ չի օգտագործվել։';
function client(result){const calls=[];return {calls,functions:{invoke:async(name,options)=>{calls.push({name,options});return result;}}};}
test('feedback inherited names are unknown fixed text while raw machine code and exact request remain intact',async()=>{
 for(const code of ['constructor','toString','__proto__','hasOwnProperty','valueOf']){
  const c=client({data:{error:code}}),context={unitId:'synthetic-unit'},payload={workId:'synthetic-work'};
  await assert.rejects(feedbackApi(c,context,'save_draft',payload),e=>{assert.equal(e.message,feedbackFallback);assert.equal(e.code,code);return true;});
  assert.deepEqual(c.calls,[{name:'manage-teacher-feedback',options:{body:{action:'save_draft',context,payload}}}]);
 }
});
test('feedback known conflict copy and existing rate-wrapper fields remain exact',async()=>{
 const c=client({data:{error:'feedback_conflict'}});
 await assert.rejects(feedbackApi(c,{},'save_draft',{}),e=>e.code==='feedback_conflict'&&e.message==='Մեկ այլ պատուհանում գնահատումը փոխվել է։ Ձեր գրածը պահեք առանձին, ապա նորից բացեք աշխատանքը։');
 const rate=Object.assign(Error('rate_limit_exceeded'),{context:new Response(JSON.stringify({error:'rate_limit_exceeded',retryAfterSeconds:5}),{status:429,headers:{'Retry-After':'5'}})});
 await assert.rejects(feedbackApi(client({error:rate}),{},'save_draft',{}),e=>e.cause===rate&&e.code==='rate_limit_exceeded'&&e.status===429&&e.rateFeedback===true&&e.message==='Խնդրում ենք սպասել 5 վայրկյան և կրկին փորձել։');
});
test('exact-number inherited and non-string reasons use existing fallback without key coercion',()=>{
 for(const reason of ['constructor','toString','__proto__','hasOwnProperty',7,null,{[Symbol.toPrimitive](){throw Error('must_not_coerce');}}])
  assert.equal(exactNumberErrorMessage({reason}),numberFallback);
 assert.equal(exactNumberErrorMessage({code:'exact_number_response_empty'}),'Մուտքագրեք պատասխանը։ Պատասխանը չի գնահատվել, փորձ չի օգտագործվել։');
 assert.equal(exactNumberErrorMessage({reason:'zero_denominator'}),'Կոտորակի հայտարարը չի կարող լինել 0։ Ուղղեք այն։ Պատասխանը չի գնահատվել, փորձ չի օգտագործվել։');
});
test('exact-number failure focus and no-focus option remain unchanged',()=>{
 const attributes=new Map(),message={hidden:true,textContent:''};let focused=0;
 const input={setAttribute:(k,v)=>attributes.set(k,v),focus:()=>focused++};
 const root={querySelector:s=>s==='[data-exact-number]'?input:message};
 showExactNumberError(root,{reason:'constructor'});assert.equal(message.textContent,numberFallback);assert.equal(message.hidden,false);assert.equal(attributes.get('aria-invalid'),'true');assert.equal(focused,1);
 showExactNumberError(root,{reason:'malformed'},{focus:false});assert.equal(focused,1);
});
test('config observer ignores inherited auth names and keeps its one known translation',async()=>{
 const previous={document:globalThis.document,MutationObserver:globalThis.MutationObserver};let callback;
 const node={textContent:'constructor'};
 globalThis.document={readyState:'complete',getElementById:()=>node};
 globalThis.MutationObserver=class{constructor(fn){callback=fn;}observe(){}};
 try{await selected('config.js');assert.equal(node.textContent,'constructor');node.textContent='email rate limit exceeded';callback();assert.equal(node.textContent,'Էլ. նամակների ուղարկման ժամանակավոր սահմանաչափը լրացել է։ Խնդրում ենք փորձել ավելի ուշ։');}
 finally{for(const [key,value]of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});
