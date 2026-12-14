import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {readAssessmentPolicy} from '../supabase/functions/_shared/assessment-policy.mjs';
import {call,database as writingDatabase,definition} from './fixtures/written-work-db.mjs';
import {fixture,skills,config,content,proposal,candidates} from './fixtures/phase4-english.mjs';
import {launch,operation,assessedOperation,audioOperation,dashboard,id} from './fixtures/assessed-audio-db.mjs';
import {matchingResponse} from './fixtures/arrangement-db.mjs';
import {response as typedResponse} from './fixtures/typed-fields-db.mjs';

async function play(db,session,served,assessed){
 const sid=served.sessionItemId;
 if(!assessed){
  for(const action of ['load','fetched','started'])await audioOperation(db,session,sid,action);
  await db.query("update learning_audio_deliveries set started_at=now()-interval '1 second' where session_item_id=$1",[sid]);
  await audioOperation(db,session,sid,'completed');
  return;
 }
 const step=(action,payload)=>assessedOperation(db,{session,served},action,payload);
 const previous=served.item.stimulus.playback.completedPlays;
 assert.equal(previous,served.item.taskSet.position-1);
 if(!previous){
  await assert.rejects(operation(db,session,'answer',{sessionItemId:sid,itemId:served.item.id,response:{value:'A'}}),/audio_playback_incomplete/);
 }
 const media=await step('load');await step('fetched');
 const event={playId:randomUUID(),clientId:randomUUID(),positionMs:0};
 await step('begin',event);
 // Only move the isolated playback clock. No recordings come from Storage.
 await db.query("update learning_assessed_audio set playback_anchor_at=clock_timestamp()-interval '1 second',last_event_at=clock_timestamp()-interval '1 second' where session_id=$1 and playback_anchor_at is not null",[session]);
 const finished={...event,positionMs:media.durationMs};
 assert.equal((await step('complete',finished)).completedPlays,previous+1);
 assert.equal((await step('complete',finished)).completedPlays,previous+1);
 if(previous)await assert.rejects(step('load'),/audio_play_limit_reached/);
}

async function exercise({db,bank},mode,misses={},skill=null,interrupt=false){
 const assessed=['mastery_check','diagnostic'].includes(mode);
 const {session}=await launch(db,0,mode,{skill});
 const items=[],sources=new Set();
 let last;
 for(let i=0;i<21;i++){
  const served=await operation(db,session.id,'serve');
  if(served.complete)break;
  const {item,sessionItemId}=served;
  const sample=bank.get(item.id);
  assert.ok(sample);
  assert.equal(sample.purpose,mode==='diagnostic'?'diagnostic':mode==='mastery_check'?'mastery':'practice');
  items.push(sample);
  if(sample.sourceKey)sources.add(sample.sourceKey);
  if(sample.sourceKey?.includes('-AUDIO-'))assert.equal(item.stimulus.kind,'audio');
  if(interrupt&&item.stimulus?.kind==='audio'){
   const f={session:session.id,served};
   await assessedOperation(db,f,'failed');
   assert.equal((await assessedOperation(db,f,'cancel')).endedUnscored,true);
   return {session,form:sample.form,answers:i};
  }
  if(item.stimulus?.kind==='audio')await play(db,session.id,served,assessed);
  let response;
  if(sample.responseType==='matching')response=matchingResponse('warm','cool');
  else if(sample.responseType==='typed_fields')response=typedResponse('blue','more slowly');
  else{
   const {canonical_option_order:order}=(await db.query('select canonical_option_order from private.learning_session_item_option_orders where session_item_id=$1',[sessionItemId])).rows[0];
   const skillNumber=Number(sample.skill.slice(-2));
   const wrong=misses[skillNumber]>0;
   if(wrong)misses[skillNumber]--;
   response={value:String.fromCharCode(65+order.indexOf(wrong?'B':'A'))};
  }
  last=await operation(db,session.id,'answer',{sessionItemId,itemId:item.id,response,draftRevision:0});
  if(assessed)assert.equal(last.revealCorrect,false);
 }
 assert.ok(items.length&&items.length<=20);
 assert.equal(new Set(items.map(q=>q.code)).size,items.length);
 for(const key of sources){
  assert.equal(items.filter(q=>q.sourceKey===key).length,candidates.filter(q=>q.sourceKey===key).length);
 }
 if(assessed){
  assert.equal(items.length,20);
  assert.equal(items.filter(q=>q.sourceKey?.includes('-AUDIO-')).length,4);
  assert.equal(sources.size,4);
  assert.equal(new Set(items.map(q=>q.form)).size,1);
  const history=(await dashboard(db)).history.find(s=>s.id===session.id);
  if(mode==='mastery_check')assert.equal(last.finalResult.passed,history.assessmentResult.passed);
  last={...last,finalResult:history.assessmentResult};
  assert.deepEqual(last.finalResult.groups.map(g=>[g.key,g.possible]),[['vocabulary',3],['grammar',7],['reading',6],['listening',4]]);
 }
 return {session,items,form:items[0].form,result:last.finalResult};
}

test('English 7 Unit 3 · connected baseline, practice, required reviews and three distinct mastery forms',async t=>{
 const f=await fixture(),{db}=f;
 t.after(()=>db.close());
 await assert.rejects(launch(db,0,'practice',{skill:skills[0]}),/chapter_diagnostic_required/);
 const d=await exercise(f,'diagnostic');
 assert.equal('passed' in d.result,false);
 await assert.rejects(launch(db,0,'mastery_check'),/skills_not_ready/);
 const practiced=new Set();
 let practiceCount=0;
 for(const skill of skills){
  if((await db.query('select private.governed_skill_ready($1,$2,$3,$4) ready',[id(10),id(501),skill,id(611)])).rows[0].ready)continue;
  const p=await exercise(f,'practice',{},skill);
  assert.ok(p.items.length<=8);
  practiceCount+=p.items.length;
  for(const q of p.items)practiced.add(q.code);
 }
 for(const [index,misses] of [{7:2},{1:1,2:1,3:1,4:1,5:1},{1:1,2:1,3:1,4:1}].entries()){
  const m=await exercise(f,'mastery_check',misses);
  assert.equal(m.form,['MA','MB','MC'][index]);
  assert.equal(m.result.passed,index===2);
  assert.equal(m.result.score.earned,[18,15,16][index]);
  await assert.rejects(launch(db,0,'mastery_check'),/mastery_check_not_allowed|governed_mastery_forms_exhausted/);
  if(index<2)assert.equal((await exercise(f,'chapter_review')).items.length,12);
 }
 assert.equal(practiced.size,15);
 assert.equal(practiceCount,practiced.size);
 assert.ok([...practiced].every(q=>proposal.practicePool.coreItemCodes.includes(q)));
 const tally=(await db.query('select count(*) n, count(distinct learning_session_item_id) distinct_items from attempts')).rows[0];
 assert.equal(tally.n,tally.distinct_items);
 assert.equal(Number(tally.n),20+practiceCount+3*20+2*12);
 t.diagnostic('Distinct Practice items: '+practiced.size+'. Recorded answers: '+tally.n);
});

test('English 7 Unit 3 · persistent audio failure consumes a form without scoring it and the alternate baseline completes',async t=>{
 const f=await fixture(),{db}=f;
 t.after(()=>db.close());
 const first=await exercise(f,'diagnostic',{},null,true);
 await assert.rejects(launch(db,0,'practice',{skill:skills[0]}),/chapter_diagnostic_required/);
 const second=await exercise(f,'diagnostic');
 assert.deepEqual([first.form,second.form].sort(),['DA','DB']);
 assert.equal(second.result.overallScore.earned,20);
 assert.equal(Number((await db.query('select count(*) n from attempts where learning_session_id=$1',[first.session.id])).rows[0].n),first.answers);
 assert.equal((await launch(db)).baselineSessionId,second.session.id);
});

const scope=config.scope;
const read=content('read-contract');
const receipt=JSON.parse(readFileSync('docs/evidence/english-7-unit-03-pilot-activation.json','utf8'));
const materials=content('material-acceptance-proposal').materialVersions;
const digest=name=>createHash('sha256').update(readFileSync('docs/content/english-7-unit-03-'+name+'.json')).digest('hex');

test('English 7 Unit 3 · the current-programme, outcome, source and version records join all 160 questions',()=>{
 assert.equal(digest('configuration-summary'),receipt.configurationSha256);
 assert.equal(digest('release-decision'),receipt.decisionManifestSha256);
 assert.equal(digest('read-contract'),receipt.readContractSha256);
 assert.deepEqual(scope,receipt.scope);
 assert.deepEqual(scope,proposal.scope);
 const {insertRows:rows,updatedReleaseSkills}=content('curriculum-registration');
 const standard=JSON.parse(readFileSync('docs/content/english-7-unit-01-curriculum-registration.json','utf8')).insertRows.curriculum_source_documents;
 const documents=[...standard,...rows.curriculum_source_documents];
 const outcomes=new Map();
 for(const r of rows.curriculum_release_outcomes){
  const source=documents.find(x=>x.id===r.source_document_id);
  assert.equal(r.curriculum_release_id,scope.curriculumReleaseId);
  assert.equal(source.verification_status,'verified');
  assert.equal(source.revision_status,'current');
  assert.ok(r.source_locator_snapshot);
  outcomes.set(r.learning_outcome_id,source.official_url);
 }
 assert.equal(outcomes.size,13);
 assert.deepEqual([...new Set(outcomes.values())].sort(),['https://www.arlis.am/hy/acts/229389','https://www.arlis.am/hy/acts/229425']);
 assert.equal(updatedReleaseSkills.length,13);
 for(const skill of updatedReleaseSkills){
  assert.equal(skill.curriculum_release_id,scope.curriculumReleaseId);
  assert.ok(skill.outcome_mapping_snapshot.length);
  for(const m of skill.outcome_mapping_snapshot)assert.ok(outcomes.has(m.learningOutcomeId));
 }
 const approval=content('batch-approval-manifest');
 assert.equal(approval.scope.draftReleaseId,scope.curriculumReleaseId);
 assert.equal(approval.scope.unitId,scope.unitId);
 const sources=[...content('source-registration-manifest').sources,...content('audio-registration-manifest').sources];
 assert.equal(new Set(sources.map(s=>s.familyId??s.sourceFamilyId)).size,30);
 assert.equal(new Set(sources.map(s=>s.sourceCode)).size,30);
 const linked=new Map();
 for(const s of sources){
  const members=candidates.filter(q=>q.sourceKey===s.sourceCode);
  assert.equal(new Set(members.map(q=>q.purpose==='practice'?'practice':q.code.split('-')[2])).size,1);
  assert.equal(s.questions.length,members.length);
  for(const q of s.questions){
   assert.equal(members.find(m=>m.code===q.code).itemId,q.itemId);
   assert.equal(q.qaPassed,true);
   assert.equal(q.newVersion,q.oldVersion+1);
   assert.equal(linked.has(q.itemId),false);
   linked.set(q.itemId,q);
  }
 }
 assert.equal(linked.size,73);
 const audio=sources.filter(s=>s.audioVersionId);
 assert.equal(new Set(audio.map(s=>s.audioVersionId)).size,16);
 for(const s of audio)assert.match(s.recording?.sha256??s.sha256,/^[a-f0-9]{64}$/);
 assert.equal(new Set(audio.map(s=>s.recording?.sha256??s.sha256)).size,16);
 assert.equal(audio.filter(s=>s.questions.some(q=>!proposal.practicePool.optionalRetained.includes(q.code))).length,13);
 assert.equal(candidates.length,160);
 assert.equal(new Set(candidates.map(q=>q.itemId)).size,160);
 assert.equal(approval.questions.length,160);
 assert.equal(approval.questions.filter(q=>q.version===2).length,73);
 assert.equal(approval.questions.filter(q=>q.version===1).length,87);
 assert.equal(rows.curriculum_release_item_families.length,160);
 for(const q of candidates){
  const family=rows.curriculum_release_item_families.find(x=>x.family_code_snapshot===q.code+'-F01');
  const skill=updatedReleaseSkills.find(s=>s.skill_code_snapshot===q.skill);
  assert.equal(family.skill_id,skill.skill_id);
  assert.equal(family.curriculum_release_id,scope.curriculumReleaseId);
  assert.ok(outcomes.has(family.primary_learning_outcome_id));
  const approved=approval.questions.find(a=>a.code===q.code);
  assert.equal(approved.itemId,q.itemId);
  assert.equal(approved.version,linked.get(q.itemId)?.newVersion??q.version);
  assert.equal(approved.qaPassed,true);
  assert.equal(approved.reviewStatus,'approved');
  assert.equal(Boolean(q.sourceKey),linked.has(q.itemId));
 }
});

test('English 7 Unit 3 · each published policy matches the core allocation and the five retained forms',()=>{
 assert.equal(config.policies.length,4);
 for(const policy of config.policies){
  const {mode}=policy;
  readAssessmentPolicy({assessmentPolicy:policy},{...scope,mode});
  assert.deepEqual(policy.deliveredSkillIds,skills);
  if(['practice','chapter_review'].includes(mode)){
   assert.equal(policy.plannedQuestionCount,mode==='practice'?8:12);
   continue;
  }
  assert.equal(policy.plannedQuestionCount,20);
  assert.equal(policy.audioPlayback.maximumPlays,2);
  for(const skill of proposal.counts){
   assert.equal(policy.questionCountBySkill[skill.skillId],skill.perAssessment);
   if(mode==='mastery_check')assert.equal(policy.minimumCorrectBySkill[skill.skillId],skill.minimumFullyCorrect);
  }
 }
 const active=candidates.filter(q=>q.purpose==='practice'&&q.deliveryRole==='core');
 assert.deepEqual(active.map(q=>q.code).sort(),proposal.practicePool.coreItemCodes.toSorted());
 assert.equal(active.length,52);
 for(const c of proposal.counts)assert.equal(active.filter(q=>q.skill===c.skill).length,c.corePractice);
 for(const code of ['DA','DB','MA','MB','MC']){
  const entries=candidates.filter(q=>q.code.startsWith('ENG7-U03-'+code+'-'));
  assert.equal(entries.length,config.formCounts['ENG7-U03-'+code+'-20261026']);
  assert.equal(entries.length,20);
  assert.ok(entries.every(q=>q.responseType==='single_choice'));
  for(const c of proposal.counts)assert.equal(entries.filter(q=>q.skill===c.skill).length,c.perAssessment);
 }
});

test('English 7 Unit 3 · W01 contract supports private revision and separate teacher assessment',async t=>{
 const task=read.writingTask;
 const spec=content('bank-proposal').writing;
 assert.equal(config.materialPublication.writingProjectionValid,true);
 assert.equal(config.materialPublication.publishedMaterials,9);
 assert.equal(read.guides.identities.length,8);
 for(const item of [task,...read.guides.identities]){
  const material=materials.find(m=>m.id===item.id);
  assert.equal(material.version,item.version);
  assert.equal(material.retainedQaPassed&&material.qaFingerprintMatches,true);
 }
 const writing=materials.find(m=>m.key===spec.id);
 assert.equal(writing.id,task.id);
 assert.equal(writing.title,task.title);
 assert.equal(proposal.writing.automaticPassGate,false);
 assert.equal(proposal.writing.automaticReadinessGate,false);
 assert.equal(proposal.writing.passThreshold,null);
 assert.equal(task.baselineRequired,false);
 assert.deepEqual(spec.wordRange,[proposal.writing.minimumWords,proposal.writing.maximumWords]);
 assert.deepEqual(spec.rubricProposal.pointsEach,proposal.writing.levels);
 // Readable metadata and accepted limits only. The prompt and descriptors
 // stay the generic fixture's, not the unavailable private task definition.
 const sample={...definition,title:task.title,locale:task.locale,baselineRequired:task.baselineRequired,
  minWords:proposal.writing.minimumWords,maxWords:proposal.writing.maximumWords,
  wordCountConvention:proposal.writing.wordCountConvention,outcomes:spec.skills,
  criteria:definition.criteria.map((c,i)=>({...c,label:spec.rubricProposal.criteria[i]}))};
 assert.equal(sample.criteria.length,proposal.writing.criteria);
 assert.equal(sample.criteria.length*Math.max(...proposal.writing.levels),12);
 const db=await writingDatabase({primaryTask:{definition:sample,taskKey:'fixture-unit3-writing'}});
 t.after(()=>db.close());
 const taskId=id(1000);
 const text=n=>Array(n).fill('sample').join(' ');
 const write=(action,n,expectedRevision)=>call(db,action,{taskId,text:text(n),expectedRevision});
 const draft=await write('save',80,0);
 assert.equal(draft.work.state,'draft');
 assert.equal((await call(db,'queue')).queue.length,0);
 const workId=draft.work.id;
 const first=await write('submit',80,1);
 assert.equal(first.submissions[0].wordCount,80);
 assert.equal(first.submissions[0].reviews.length,0);
 assert.equal((await call(db,'queue')).queue.length,1);
 await call(db,'review',{workId,expectedRevision:2,decision:'return',feedback:'Clarify your reason.'});
 await write('save',100,3);
 assert.equal((await call(db,'inspect',{workId})).submissions.length,1);
 await write('submit',100,4);
 const scores={task:3,organisation:2,vocabulary:3,grammar:2};
 const grade={workId,expectedRevision:5,decision:'assessed',feedback:'Your reasoning is clear.',scores};
 await assert.rejects(call(db,'review',{...grade,scores:{...scores,grammar:4}}),/written_review_invalid/);
 await call(db,'review',grade);
 const result=await call(db,'open',{taskId});
 assert.equal(result.work.state,'reviewed');
 assert.deepEqual(result.submissions.map(s=>s.wordCount),[80,100]);
 assert.equal(result.submissions[0].reviews[0].scores,null);
 assert.deepEqual(result.submissions[1].reviews[0].scores,scores);
 assert.equal(Object.values(result.submissions[1].reviews[0].scores).reduce((a,b)=>a+b,0),10);
 assert.equal(result.submissions[1].reviews[0].feedback,grade.feedback);
 assert.equal(Number((await db.query('select count(*) n from attempts')).rows[0].n),0);
 assert.equal(Number((await db.query('select count(*) n from learning_sessions')).rows[0].n),0);
});
