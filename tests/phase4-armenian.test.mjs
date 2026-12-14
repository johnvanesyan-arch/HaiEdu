import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {unitFixture,idx,skills,inventory,definition,key,response,read,manifest,candidates,components} from './fixtures/phase4-armenian.mjs';
import {launch,operation,dashboard,id} from './fixtures/exact-number-db.mjs';
import {checkResponses} from './fixtures/phase4-armenian-packet.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const canonical=obj=>sha(JSON.stringify(obj,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
const {curriculum}=manifest;
const receipt=read('publication');

test('Armenian 7 Unit 1 links four programme paragraphs to the textbook, published identity and bounded acceptance',()=>{
  const {sourceMapSha256,...map}=read('source-map','content');
  const {manifestSha256,...body}=manifest;
  const owner=read('owner-acceptance'),local=read('focused-local');
  assert.equal(canonical(map),sourceMapSha256);
  for(const proof of [read('intake'),read('authoring'),local])assert.equal(proof.sourceMapSha256,sourceMapSha256);
  // The publication pins the actual source file, including its canonical self-digest.
  assert.equal(sha(readFileSync('docs/content/armenian-7-unit-01-source-map-20261203.json')),manifest.sourceMapSha256);
  assert.equal(canonical(body),manifestSha256);
  for(const proof of [owner,read('publication-preparation'),receipt,receipt.publication])assert.equal(proof.manifestSha256,manifestSha256);
  assert.equal(owner.approved,true);
  assert.deepEqual(owner.scope,manifest.counts);
  assert.equal(owner.configurationProposalSha256,manifest.configurationProposalSha256);
  assert.equal(owner.registrationSha256,manifest.registrationSha256);
  assert.equal(owner.independentSmeApproved,false);
  assert.equal(receipt.publication.humanSpecialistReview,'pending');
  assert.equal(map.sources.textbook.sha256,read('intake').textbookSha256);
  const {mandatoryOutcomes,additionalOutcomes,title}=map.firstOfficialTopic;
  assert.equal(title.verbatim.trim(),'ԽՈՍՔԻ ՄԱՍԵՐ');
  assert.equal(mandatoryOutcomes.length,3);
  assert.ok(mandatoryOutcomes.every(x=>x.printedIdentifier===null));
  assert.equal(additionalOutcomes.length,1);
  const paragraphs=[...mandatoryOutcomes,...additionalOutcomes];
  assert.deepEqual(paragraphs.map(x=>x.locator.paragraphIndex),[1,2,3,5]);
  const locators=paragraphs.map(({locator:l})=>'programme-t'+l.table+'-r'+l.row+'-c'+l.cell+'-p'+l.paragraphIndex);
  assert.deepEqual(Object.keys(curriculum.outcomes).sort(),locators);
  const {items,...ids}=curriculum;
  assert.deepEqual(ids,read('local-manifest','content').identityPlan);
  assert.equal(new Set(Object.values(curriculum.materials)).size,6);
  const artifacts=new Map(read('authoring').privateArtifacts.map(a=>[a.file,a.sha256]));
  for(const file of ['question-candidates.json','authored-materials.json','allocation-proposal.json','prompt-first-review.json','author-comparison.json'])
    assert.equal(artifacts.get(file),manifest.candidateFilesSha256[file]);
  const evidence=new Set(local.privateArtifactHashes.map(x=>x.sha256));
  assert.ok(Object.values(manifest.retainedOwnedLocalEvidenceSha256).every(h=>evidence.has(h)));
});

test('All 28 Armenian slots map to an approved version and exactly one of two learning modes',()=>{
  assert.deepEqual(candidates.map(c=>c.code).sort(),Object.keys(curriculum.items).sort());
  assert.equal(candidates.length,28);
  for(const k of ['item','version','template','family'])
    assert.equal(new Set(Object.values(curriculum.items).map(row=>row[k])).size,28);
  const versions=new Map(manifest.itemVersions.map(x=>[x.itemId,x]));
  assert.equal(versions.size,28);
  const counts={diagnostic:[],practice:[]};
  for(const c of candidates){
    const slot=curriculum.items[c.code];
    assert.equal(slot.skill,curriculum.skills[c.component]);
    assert.equal(slot.form,slot.purpose==='diagnostic'?'DA':null);
    assert.deepEqual(versions.get(slot.item),{itemId:slot.item,versionId:slot.version,versionNo:c.version});
    assert.ok(c.sourcePrintedPages.length&&c.sourcePrintedPages.every(p=>p>=5&&p<=14));
    counts[slot.purpose].push(c);
  }
  assert.equal(receipt.publication.approvedVersions,versions.size);
  assert.equal(receipt.publication.currentQaVersions,versions.size);
  assert.deepEqual(counts.diagnostic.map(c=>c.component).sort(),components);
  assert.deepEqual(components.map(code=>counts.practice.filter(c=>c.component===code).length),[1,2,2,1,12,4]);
  assert.equal(counts.practice.filter(c=>c.disposition==='intentional_practice_variant').length,15);
  assert.equal(counts.diagnostic.filter(c=>c.disposition==='intentional_practice_variant').length,1);
  assert.deepEqual(candidates.filter(c=>c.responseType==='typed_fields').map(c=>c.code),['ARM7-U01-S02-P03']);
  assert.equal(curriculum.items['ARM7-U01-S02-P03'].purpose,'practice');
  assert.deepEqual(Object.keys(curriculum.blueprints).sort(),['diagnostic','practice']);
  assert.deepEqual(Object.keys(curriculum.pools).sort(),['diagnostic','practice']);
  assert.deepEqual(receipt.publication.configuredModes,['diagnostic','practice']);
  assert.equal(receipt.publication.MasteryReviewBindings,0);
  assert.equal(manifest.learningContract.thresholdOrSchoolMarks,null);
});

test('Armenian packet command refuses a wrong digest even at the expected size and never echoes the input',t=>{
  const directory=mkdtempSync(join(tmpdir(),'arm7-reject-'));
  const file=join(directory,'question-candidates.json');
  const size=read('authoring').privateArtifacts.find(a=>a.file==='question-candidates.json').bytes;
  writeFileSync(file,'{"fake":"rejection-control"}'.padEnd(size),{mode:0o600});
  t.after(()=>{unlinkSync(file);rmdirSync(directory)});
  const result=spawnSync(process.execPath,['tests/fixtures/phase4-armenian-packet.mjs',file],{encoding:'utf8'});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.equal(result.stderr.trim(),'Armenian Unit 1 packet unavailable, mismatched or grading check failed.');
});

async function play(db,mode,skill,seen){
  const start=await launch(db,idx,mode,skill?{skill}:{});
  const session=start.session.id;
  if(skill)assert.equal(start.session.target_skill_id,skill);
  const selected=[];
  for(let n=0;n<(skill?8:6);n++){
    const {item,sessionItemId}=await operation(db,session,'serve');
    assert.ok(item,'Expected question '+(n+1)+' in '+mode);
    const right=!!skill && [1,2,5,6].includes(n);
    const slot=inventory.find(s=>s.item===item.id);
    assert.equal(slot.mode,mode);
    assert.equal(item.type,slot.type);
    if(skill)assert.equal(slot.skill,skill);
    selected.push(item.id);
    seen.add(item.id);
    const payload={sessionItemId,itemId:item.id};
    if(item.type==='typed_fields'){
      assert.deepEqual(item.responseDefinition,definition);
      assert.equal(JSON.stringify(item).includes('accepted'),false);
      payload.response=response(right?key.fields.sample.accepted[n%3]:'ՆՄՈւՇ');
      const saved=await operation(db,session,'draft',{...payload,draftRevision:0});
      assert.equal(saved.draftRevision,1);
      assert.equal((await launch(db,idx,'practice',{skill})).session.id,session);
      const restored=await operation(db,session,'serve');
      assert.equal(restored.sessionItemId,sessionItemId);
      assert.deepEqual(restored.responseDraft,payload.response);
      payload.draftRevision=saved.draftRevision;
    }else{
      assert.equal(item.options.length,3);
      payload.response={value:item.options.find(o=>o.content_hy===(right?'Ա':'Բ')).option_key};
    }
    const result=await operation(db,session,'answer',payload);
    if(!skill)assert.equal(result.revealCorrect,false);
  }
  assert.equal((await operation(db,session,'serve')).complete,true);
  const row=(await db.query('select answered_count,correct_count from learning_sessions where id=$1',[session])).rows[0];
  assert.deepEqual(row,{answered_count:skill?8:6,correct_count:skill?4:0});
  return selected;
}

test('Armenian Unit 1 distribution with synthetic payloads unlocks Practice at zero and preserves mode limits after 62 answers',async t=>{
  const db=await unitFixture(t);
  const home=await dashboard(db,idx);
  assert.equal(home.practiceAccess.unlocked,false);
  const textbookSha256=read('intake').textbookSha256;
  const samples=candidates.map(({code,component,version,responseType,sourcePrintedPages})=>({
    code,component,version,responseType,
    source:{printedPages:sourcePrintedPages,textbookSha256},
    ...(responseType==='typed_fields'?{definition,key}:{options:['A','B','C'].map(id=>({id})),key:{value:'A'}})
  }));
  assert.deepEqual(await checkResponses(db,samples),{choiceCases:81,typedItems:1,typedCases:7});
  const invalid=structuredClone(samples);
  invalid.find(x=>x.responseType==='typed_fields').key.fields.sample.accepted.pop();
  await assert.rejects(checkResponses(db,invalid),/Unit check failed/);
  assert.equal(home.modes.diagnostic.questions,6);
  assert.equal(home.modes.practice.questions,8);
  for(const mode of ['chapter_review','mastery_check']){
    assert.equal(home.modes[mode].status,'unconfigured');
    await assert.rejects(launch(db,idx,mode),/assessment_policy_unavailable/);
  }
  await assert.rejects(launch(db,idx,'practice'),/chapter_diagnostic_required/);
  const seen=new Set();
  await play(db,'diagnostic',null,seen);
  const baseline=await dashboard(db,idx);
  assert.equal(baseline.practiceAccess.unlocked,true);
  assert.equal(baseline.baseline.correct,0);
  assert.equal(baseline.baseline.answered,6);
  // Explore repeated exposure in a separate branch of the learner history.
  // Restore the same baseline before checking all seven capped sessions.
  await db.exec('begin');
  try{
    const {session}=await launch(db,idx,'practice',{skill:skills[0]});
    const repeats=new Set();
    let result;
    for(let n=0;n<=8;n++){
      result=await operation(db,session.id,'serve');
      if(result.complete)break;
      const {item,sessionItemId}=result;
      repeats.add(item.id);
      const value=item.options.find(o=>o.content_hy==='Ա').option_key;
      await operation(db,session.id,'answer',{itemId:item.id,sessionItemId,response:{value}});
    }
    assert.equal(result.complete,true);
    assert.equal(result.session.metadata.completionReason,'mastery_reached');
    assert.equal(result.session.answered_count,6);
    assert.equal(repeats.size,1);
    const afterRepeats=await dashboard(db,idx);
    assert.equal(afterRepeats.lifecycle,null);
    assert.equal(afterRepeats.modes.mastery_check.status,'unconfigured');
  }finally{await db.exec('rollback')}
  for(const skill of skills){
    const selected=await play(db,'practice',skill,seen);
    const pool=inventory.filter(x=>x.skill===skill&&x.mode==='practice');
    assert.equal(new Set(selected).size,Math.min(pool.length,8));
    if(pool.length>8)await play(db,'practice',skill,seen);
  }
  assert.deepEqual(seen,new Set(inventory.map(x=>x.item)));
  const end=await dashboard(db,idx);
  assert.equal(end.history.length,8);
  assert.equal(end.lifecycle,null);
  assert.equal(end.history.filter(x=>x.correct===4&&x.answered===8&&x.percent===50).length,7);
  for(const mode of ['chapter_review','mastery_check'])assert.equal(end.modes[mode].status,'unconfigured');
  assert.equal((await db.query('select count(*) n from learning_response_drafts')).rows[0].n,0);
  const proof=(await db.query(`select count(*) answers,count(distinct a.item_id) slots,
    count(*) filter(where i.item_type='typed_fields') typed,
    count(*) filter(where i.item_type='typed_fields' and a.correct) typed_correct
    from attempts a join items i on i.id=a.item_id where a.curriculum_release_id=$1`,[id(502)])).rows[0];
  assert.deepEqual(proof,{answers:62,slots:28,typed:4,typed_correct:2});
  assert.equal((await dashboard(db,0)).history.length,0);
});
