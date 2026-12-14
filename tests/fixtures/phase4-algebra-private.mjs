// Optional offline replay. Check every packet hash before parsing any content.
// The public summary deliberately omits input paths, SQL errors and item data.
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,relative,sep} from 'node:path';
import {gradeExactNumber,normalizeExactNumber} from '../../supabase/functions/_shared/exact-number.mjs';
import {validateTeacherTaskDefinition} from '../../supabase/functions/_shared/teacher-task-definition.mjs';
import {database,response} from './exact-number-db.mjs';
import {manifest} from './phase4-algebra.mjs';

const repo=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
const ensure=ok=>{if(!ok)throw Error('Packet check failed')};
const hash=value=>createHash('sha256').update(value).digest('hex');
const {content}=manifest;

export function loadPackets(directory){
  try{
    const root=realpathSync(directory);
    ensure(relative(repo,root).startsWith('..'+sep));
    const inputs=[
      ['chapter1-practice.json',content.practicePacketSha256],
      ['guides-and-worked-tasks.json',content.guidesAndTasksPacketSha256],
      ['assessment/0700/starting-check-author-packet.json',content.startingPacketSha256],
    ].map(([name,digest])=>{
      const file=join(root,name);
      ensure(realpathSync(file)===file);
      const bytes=readFileSync(file);
      ensure(hash(bytes)===digest);
      return bytes;
    });
    return inputs.map(bytes=>JSON.parse(bytes));
  }catch{throw Error('Missing or mismatched Algebra packets outside the repository')}
}

export async function checkPackets(directory){
  const [practice,materials,starting]=loadPackets(directory);
  try{
    ensure(practice.officialSourceMapSha256===content.sourceMapSha256);
    const questions=[...practice.items,...(Array.isArray(starting)?starting:starting.items)];
    ensure(questions.length===80&&new Set(questions.map(i=>i.code)).size===80);
    const db=await database();
    try{
      for(const item of questions){
        const entry=content.items.find(i=>i.code===item.code);
        ensure(entry&&entry.purpose===item.purpose&&entry.responseType===item.responseType);
        ensure((item.form??null)===entry.form&&item.prompt?.trim());
        if(item.responseType==='single_choice'){
          ensure(item.options.filter(o=>o.key===item.key.value).length===1);
          ensure(new Set(item.options.map(o=>o.text)).size===item.options.length);
        }else{
          const definition=item.responseDefinition??item.definition;
          const value=normalizeExactNumber(item.key.value);
          const wrong=value.numerator==='0'?'1':'0';
          for(const [v,expected] of [[item.key.value,1],[wrong,0]]){
            const args=[definition,item.key,response(v)];
            const js=gradeExactNumber(...args);
            const sql=(await db.query('select private.grade_exact_number($1,$2,$3) as grade',args.map(a=>JSON.stringify(a)))).rows[0].grade;
            ensure(js.score===expected&&sql.score===expected&&js.correct===sql.correct);
          }
        }
      }
    }finally{await db.close()}
    ensure(materials.guides.length===8&&materials.teacherTasks.length===8);
    for(const guide of materials.guides){
      ensure(content.materials.some(g=>g.key===guide.id));
      ensure(guide.definition.locale==='hy'&&guide.definition.schemaVersion==='teaching-guide-v1');
      ensure(guide.definition.outcomes.includes(guide.localSkill));
    }
    for(const task of materials.teacherTasks)
      ensure(task.optional&&task.definition.assessment.kind==='feedback'&&validateTeacherTaskDefinition(task.definition).valid);
  }catch{throw Error('Protected Algebra grading or material validation failed')}
}
