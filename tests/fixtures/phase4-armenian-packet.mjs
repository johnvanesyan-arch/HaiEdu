// Optional offline check. Never log question bodies, keys, database diagnostics or paths.
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gradeAnswer} from '../../dist/core/grading.js';
import {validateTypedKey,normalizeTypedText} from '../../supabase/functions/_shared/typed-fields.mjs';
import {database} from './typed-fields-db.mjs';
import {manifest,candidates,read} from './phase4-armenian.mjs';

const check=value=>{if(!value)throw Error('Unit check failed')};

// Run the same checks against unrelated samples in CI. The CLI below also
// requires the exact authorized file bytes before it parses a private packet.
export async function checkResponses(db,items){
  const source=read('source-map','content').sources.textbook.sha256;
  const entries=new Map(items.map(item=>[item.code,item]));
  check(items.length===28&&entries.size===28);
  let choiceCases=0,typedItems=0,typedCases=0;
  for(const record of candidates){
    const item=entries.get(record.code);
    check(item?.component===record.component&&item.version===record.version&&item.responseType===record.responseType);
    check(item.source.textbookSha256===source&&JSON.stringify(item.source.printedPages)===JSON.stringify(record.sourcePrintedPages));
    const {definition,key}=item;
    if(item.responseType==='single_choice'){
      const options=item.options.map(option=>option.id);
      check(new Set(options).size===options.length&&options.includes(key.value));
      for(const value of options){
        const result=gradeAnswer({type:'single_choice',answer:key.value},{value});
        check(result.correct===(value===key.value)&&result.score===Number(value===key.value));
        choiceCases++;
      }
      continue;
    }
    check(item.responseType==='typed_fields'&&definition.fields.length===1);
    typedItems++;
    validateTypedKey(definition,key);
    const {id,maxLength}=definition.fields[0];
    const {accepted,normalization}=key.fields[id];
    const lower=accepted[0].toLowerCase();
    const required=[lower,lower[0].toUpperCase()+lower.slice(1),lower.toUpperCase()];
    check(new Set(required).size===3&&required.every(form=>accepted.includes(form)));
    const normalizedForms=accepted.map(form=>normalizeTypedText(form,normalization));
    // Each explicit variant must receive full credit. Test a truncated base,
    // mixed case and a substituted first character as negative controls.
    const wrong=[lower.slice(0,-1),lower[0]+lower.slice(1).toUpperCase(),'0'+lower.slice(1)];
    check(wrong.every(input=>input.length>0&&!normalizedForms.includes(normalizeTypedText(input,normalization))));
    const probes=[...accepted,...wrong];
    if(lower.length+2<=maxLength)probes.push(' '+lower+' ');
    for(const value of probes){
      const normalized=normalizeTypedText(value,normalization);
      const response={schemaVersion:definition.schemaVersion,fields:{[id]:value}};
      const result=(await db.query('select private.grade_typed_fields($1,$2,$3) as result',
        [definition,key,response].map(v=>JSON.stringify(v)))).rows[0].result;
      const expected=normalizedForms.includes(normalized);
      check(result.normalizedResponse.fields[id]===normalized&&result.correct===expected&&result.score===Number(expected));
      typedCases++;
    }
  }
  check(typedItems===1&&choiceCases===81);
  return {choiceCases,typedItems,typedCases};
}

async function run(file){
  check(file&&process.argv.length===3&&process.env.PHASE3_POSTGRES_17_CI!=='1');
  const path=realpathSync(file);
  check(!path.startsWith(realpathSync('.')+sep));
  const name='question-candidates.json';
  const receipt=read('authoring').privateArtifacts.find(entry=>entry.file===name);
  const stat=statSync(path);
  check(stat.isFile()&&stat.size===receipt.bytes);
  const bytes=readFileSync(path);
  const hash=createHash('sha256').update(bytes).digest('hex');
  check(hash===manifest.candidateFilesSha256[name]&&hash===receipt.sha256);
  const db=await database();
  try{return await checkResponses(db,JSON.parse(bytes).items)}
  finally{await db.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify({verifiedPacket:true,...await run(process.argv[2])}))}
  catch{console.error('Armenian Unit 1 packet unavailable, mismatched or grading check failed.');process.exitCode=1}
}
