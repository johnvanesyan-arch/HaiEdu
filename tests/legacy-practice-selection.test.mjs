import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {loadSkillAttempts,skillReadiness} from '../supabase/functions/_shared/skill-readiness.mjs';

// Execute the real legacy HTTP handler. Auth, the catalogue and PostgREST are
// explicit synthetic inputs; this is not deployed/database acceptance.
const source=readFileSync(new URL('../supabase/functions/start-learning-session/index.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source.replace(/^import[\s\S]*?;\n/gm,''),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const skills=[{id:'skill-later',code:'PHY7-U01-S02',name_hy:'Երկրորդ',sequence_order:2},{id:'skill-first',code:'PHY7-U01-S01',name_hy:'Առաջին',sequence_order:1}];
function endpoint({ready=false,active=null,diagnosticBlocked=false}={}){
 let handler;const inserts=[],confirmations=[],reads=[];
 const admin={auth:{getUser:async()=>({data:{user:{id:'learner'}}})},from(table){
  const orders=[];let inserted;
  const q={select(){return q;},eq(){return q;},is(){return q;},in(){return q;},like(){return q;},limit(){return q;},order(key,options={}){orders.push([key,options]);return q;},
   insert(data){inserted=data;inserts.push(data);return q;},single(){return q;},maybeSingle(){return q;},
   then(resolve,reject){
    reads.push(table);
    let data=table==='skills'?[...skills]:table==='student_skill_mastery'&&ready?skills.map(s=>({skill_id:s.id,mastery_score:.9,evidence_count:8})):table==='current_attempts_v'&&ready?skills.map(s=>({skill_id:s.id,item_id:'question',correct:true,hint_used:false})):['learning_sessions','current_learning_sessions_v'].includes(table)?(inserted?{id:'new-session',...inserted}:active?[active]:[]):[];
    if(table==='skills')for(const [key,{ascending=true}]of [...orders].reverse())data.sort((a,b)=>(a[key]>b[key]?1:a[key]<b[key]?-1:0)*(ascending?1:-1));
    return Promise.resolve({data,error:null}).then(resolve,reject);
   }};return q;
 }};
 vm.runInNewContext(code,{
  Deno:{env:{get:()=> 'fixture'},serve:fn=>handler=fn},createClient:()=>admin,Response,
  loadSkillAttempts,skillReadiness,hasActiveLiveSession:async()=>true,enforceRateBudget:async()=>null,routeGovernedLearning:async()=>null,hasPhysics7Access:async()=>true,
  getPracticeDiagnosticBlock:async()=>diagnosticBlocked?{status:403,body:{error:'chapter_diagnostic_required'}}:null,
  resolveCurriculumBlueprint:async()=>({releaseId:'release',blueprintId:'practice-blueprint'}),
  confirmRecommendationActionStarted:async input=>confirmations.push(input),CHAPTER_I_POOLS:{practice:'fixture-practice'},console,
 });
 return {inserts,confirmations,reads,async call(body){const response=await handler(new Request('https://isolated.invalid/start-learning-session',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({mode:'practice',...body})}));return {status:response.status,body:await response.json()};}};
}

test('legacy all-ready generic Practice returns neutral completion without creating a session or claiming assessment access',async()=>{
 const f=endpoint({ready:true}),r=await f.call({});
 assert.equal(r.status,200);assert.equal(r.body.practiceSelectionComplete,true);
 assert.equal(r.body.selectionPolicyVersion,'haiedu-practice-skill-order-v1');
 assert.equal(r.body.unitReadyForMasteryCheck,undefined);assert.equal(r.body.session,undefined);
 assert.equal(r.body.unitComplete,undefined);assert.equal(f.inserts.length,0);assert.equal(f.confirmations.length,0);
});
test('legacy generic Practice keeps the existing catalogue sequence order rather than UUID/text order',async()=>{
 const f=endpoint(),r=await f.call({});
 assert.equal(r.status,200);assert.equal(r.body.targetSkill.id,'skill-first');
 assert.equal(f.inserts.length,1);assert.equal(f.inserts[0].target_skill_id,'skill-first');
 assert.deepEqual(JSON.parse(JSON.stringify(f.inserts[0].metadata.practiceSkillSelection)),{selectionPolicyVersion:'haiedu-practice-skill-order-v1',source:'automatic',targetSkillId:'skill-first'});
 assert.equal(f.inserts[0].metadata.selectionPolicyVersion,'11B-v1');assert.equal(f.inserts[0].metadata.recommendedTarget,false);
});
test('explicit named/remedial Practice preserves its requested valid skill even when already ready',async()=>{
 const f=endpoint({ready:true}),r=await f.call({targetSkillId:'skill-later'});
 assert.equal(r.status,200);assert.equal(r.body.targetSkill.id,'skill-later');assert.equal(f.inserts[0].target_skill_id,'skill-later');
 assert.deepEqual(JSON.parse(JSON.stringify(f.inserts[0].metadata.practiceSkillSelection)),{selectionPolicyVersion:'haiedu-practice-skill-order-v1',source:'explicit',targetSkillId:'skill-later'});
 assert.equal(f.inserts[0].metadata.selectionPolicyVersion,'11B-v1');assert.equal(f.inserts[0].metadata.recommendedTarget,true);
});
test('legacy active Practice resumes before new selection and creates no replacement',async()=>{
 const active={id:'saved-session',mode:'practice',target_skill_id:'skill-later',status:'active'};
 const f=endpoint({ready:true,active}),r=await f.call({targetSkillId:'skill-first'});
 assert.equal(r.status,200);assert.equal(r.body.resumed,true);assert.equal(r.body.session.id,'saved-session');assert.equal(f.inserts.length,0);
 assert.equal(f.reads.includes('skills'),false);
});
test('legacy diagnostic gate and active assessment conflict stay ahead of generic Practice selection',async()=>{
 const gated=endpoint({diagnosticBlocked:true}),a=await gated.call({});
 assert.equal(a.status,403);assert.equal(a.body.error,'chapter_diagnostic_required');assert.equal(gated.inserts.length,0);
 const conflict=endpoint({active:{id:'check',mode:'mastery_check',status:'active'}}),b=await conflict.call({});
 assert.equal(b.status,409);assert.equal(b.body.error,'active_session_conflict');assert.equal(conflict.inserts.length,0);
});
