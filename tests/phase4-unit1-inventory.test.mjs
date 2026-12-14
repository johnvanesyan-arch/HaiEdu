// English 7 Unit 1 only. Reconcile already versioned authoring and C25 records.
// No item payloads are written to disk or included in assertion diagnostics.
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {gradeAnswer} from '../supabase/functions/_shared/grading.ts';
import {readAssessmentPolicy} from '../supabase/functions/_shared/assessment-policy.mjs';
import {validateTypedKey} from '../supabase/functions/_shared/typed-fields.mjs';
import {validateArrangementKey} from '../supabase/functions/_shared/arrangement-responses.mjs';
import {database} from './fixtures/arrangement-db.mjs';
import {fixture as materialFixture} from './fixtures/unit-materials-api.mjs';

const check=(ok,reason)=>{if(!ok)throw new Error(reason)};
const same=(a,b,reason)=>check(isDeepStrictEqual(a,b),reason);
const hash=data=>createHash('sha256').update(data).digest('hex');
const file=name=>'docs/content/english-7-unit-01-'+name+'.json';
const read=path=>JSON.parse(readFileSync(path));
const load=name=>read(file(name));
const receipt=name=>read('docs/evidence/english-7-unit-01-'+name+'.json');
const pin=(name,digest)=>same(hash(readFileSync(file(name))),digest,name+' file changed');
function index(rows,key,count){
  const map=new Map(rows.map(x=>[x[key],x]));
  check(rows.length===count&&map.size===count&&!map.has(undefined),'Expected '+count+' distinct '+key+' values');
  return map;
}
// The historical authoring imports used these deterministic identifiers.
function identifier(label){
  const h=hash('haiedu-review-onboarding-v1:'+label);
  return [h.slice(0,8),h.slice(8,12),'5'+h.slice(13,16),'a'+h.slice(17,20),h.slice(20,32)].join('-');
}
const activation=receipt('pilot-activation'), decision=load('release-decision'), config=load('release-configuration');
const {tables,scope,expectedItems}=config;
const packets=['draft','practice-additions','assessment-batch-a','assessment-batch-bcd'].map(load);
const authored=index(packets.flatMap(p=>p.items),'code',200);
const items=index(expectedItems,'id',200);
const skills=index(load('curriculum-registration').updatedReleaseSkills,'skill_id',14);

test('English U1 | owner-approved scope, 200 curriculum families, nine guides and one separate writing task',()=>{
  pin('release-decision',activation.decisionManifestSha256);
  pin('release-configuration',activation.configurationSha256);
  pin('release-configuration',decision.configuration.sha256);
  pin('materials',decision.materials.sha256);
  pin('policy-proposal',config.ownerAcceptance.proposalSha256);
  same(activation.ownerAuthorization,receipt('owner-activation-20261023'),'activation receipt');
  check(activation.verifiedReadback&&activation.releaseStatus==='pilot'&&activation.independentSmeApproved===false,'provisional scope');
  same(config.ownerAcceptance,receipt('policy-acceptance-20261022'),'policy receipt');
  for(const doc of [activation,activation.ownerAuthorization,decision,load('materials'),config.ownerAcceptance])same(doc.scope,scope,'release identity');
  const pins=load('policy-proposal').sourceHashes;
  for(const name of ['draft','practice-additions','assessment-batch-a','assessment-batch-bcd','curriculum-registration'])pin(name,pins[file(name)]);
  same(receipt('materials-20261022').narrowQuestionInventory.currentApproved,200,'historical approval count');
  const curriculum=load('curriculum-registration').insertRows;
  const families=index(curriculum.curriculum_release_item_families,'item_family_id',200);
  const outcomes=index(curriculum.curriculum_release_outcomes,'learning_outcome_id',10);
  index(expectedItems,'versionId',200);
  index(expectedItems,'code',200);
  for(const i of items.values()){
    const a=authored.get(i.code),f=families.get(i.familyId),s=skills.get(i.skillId);
    check(i.id===identifier(a.code)&&i.skillId===identifier(a.skill)&&i.familyId===identifier(a.code+':family')&&
      i.templateId===identifier(a.code+':template')&&i.type===a.responseType&&a.version===1,'authoring identity');
    check(f.skill_id===i.skillId&&f.curriculum_release_id===scope.curriculumReleaseId&&outcomes.has(f.primary_learning_outcome_id)&&
      s.skill_code_snapshot===a.skill&&s.curriculum_release_id===scope.curriculumReleaseId,'curriculum binding');
    check(i.version===(a.sourceSet?2:1)&&/^[0-9a-f]{64}$/.test(i.snapshotSha256),'version receipt');
  }
  const materials=index(load('materials').materials,'materialKey',10);
  const codes=new Set([...skills.values()].map(s=>s.skill_code_snapshot));
  for(const m of materials.values())check(m.versionNo===1&&m.definition.outcomes.length&&m.definition.outcomes.every(c=>codes.has(c)),'material mapping');
  for(const guide of packets[0].guides){
    const m=materials.get('ENG7-U01-'+guide.id);
    same(m.kind,'guide','guide');
    for(const k of ['title','text','workedExample','locale'])same(m.definition[k],guide[k],'guide content');
  }
  const {kind,definition:w}=materials.get('ENG7-U01-W01');
  check(kind==='writing'&&w.minWords===80&&w.maxWords===100&&w.criteria.length===4&&w.criteria.every(c=>c.descriptors.length===4),'writing criteria');
  check(w.outcomes.length===2&&w.outcomes.every(code=>!expectedItems.some(i=>i.skillId===identifier(code))),'teacher scoring stays separate');
});

test('English U1 | 59 v2 source attachments preserve the authored options and scoring rules across 27 sets',()=>{
  const {sourceInventory}=decision;
  const registered=index(sourceInventory.taskSets,'id',27),audio=index(sourceInventory.audio,'id',14);
  const sources=index(packets.flatMap(p=>p.sourceSets),'id',27);
  const sections=[
    ['reading-registration',receipt('reading-registration-20261021').registeredManifestSha256],
    ['bcd-reading-registration',receipt('bcd-reading-registration-20261022').registeredManifestSha256],
    ['original-audio-registration',receipt('audio-registration-20261021').manifest.sha256],
    ['bcd-audio-registration',receipt('bcd-audio-registration-20261022').registeredManifestSha256],
    ['publisher-audio-registration-plan',receipt('listening-registration-20261022').evidenceFiles[file('publisher-audio-registration-plan')]]
  ];
  const docs=sections.map(([name,digest])=>{pin(name,digest);return load(name)});
  const row=v=>v.proposedRow??v;
  const tracks=index(docs.flatMap(d=>d.audioVersions||[]).map(row),'id',14);
  const sets=index(docs.flatMap(d=>d.taskSets).map(row),'id',27);
  const revisions=index(docs.flatMap(d=>d.revisions),'itemId',59);
  index([...sets.values()].flatMap(t=>t.members),'itemId',59);
  index([...sets.values()].filter(t=>t.stimulus.kind==='audio').map(t=>t.stimulus),'audioVersionId',14);
  check(activation.activation.sourcesUnchanged===41&&activation.activation.contentApprovalsAndQaUnchanged,'saved activation readback');
  let reading=0,listening=0;
  for(const t of sets.values()){
    const saved=registered.get(t.id),s=t.stimulus;
    check(t.unit_id===scope.unitId&&t.curriculum_release_id===scope.curriculumReleaseId&&saved.revoked===false&&
      t.source_family_id===saved.sourceFamilyId&&s.kind===saved.kind,'source registration');
    if(s.kind==='audio'){
      const a=audio.get(s.audioVersionId),track=tracks.get(s.audioVersionId);
      check(a.id===saved.audioVersionId&&!a.revoked&&track.sha256===a.sha256&&track.source_family_id===saved.sourceFamilyId,'audio receipt');
      listening+=t.members.length;
    }else{
      check(s.kind==='text'&&s.content,'reading attachment');
      reading+=t.members.length;
    }
    const codes=t.members.map(m=>items.get(m.itemId).code);
    for(const m of t.members){
      const i=items.get(m.itemId),a=authored.get(i.code),r=revisions.get(m.itemId),p=r.payload;
      const source=sources.get(a.sourceSet);
      const before=r.expectedCurrentItem;
      check(r.sourceCode===source.id&&before.id===i.id&&before.skill_id===i.skillId&&before.version_no===1&&
        before.config.originalDraftSha256===hash(JSON.stringify(a)),'registered version one');
      if(s.kind==='text')same(s.content,source.text,'reading passage continuity');
      same([...source.members].sort(),[...codes].sort(),'source group');
      check(source.sourceFamilyProposedId===saved.sourceFamilyId&&m.skillId===i.skillId&&m.version===i.version&&
        r.expectedCurrentVersion===1&&r.expectedNextVersion===i.version&&r.code===i.code&&i.stimulus.taskSetVersionId===t.id,'v2 registration');
      same(p.stimulus,i.stimulus,'source attachment');
      same(p.promptHy,a.prompt,'prompt continuity');
      same(p.responseDefinition,a.definition,'response definition');
      same(p.answerKey.answer,a.key.optionId??a.key,'scoring continuity');
      same(p.options??[],(a.options??[]).map((o,n)=>({key:o.id,contentHy:o.text,contentEn:o.text,displayOrder:n+1})),'option continuity');
    }
  }
  same([reading,listening],[29,30],'reading and listening item counts');
});

test('English U1 | four policies use the accepted pools, five disjoint forms and exact ordered version receipts',()=>{
  const live=activation.activation;
  same([live.policyContractsMatched,live.formsMatched,live.orderedFormSlotsMatched,live.corePractice],[4,5,140,58],'activation checks');
  same(config.optionalRetained,live.optionalPracticeRetained,'optional practice');
  const pools=index(tables.assessment_pools,'id',3);
  const sizes={diagnostic:56,practice:58,mastery_check:84,chapter_review:58};
  const modes=index(tables.assessment_blueprints,'purpose',4);
  const allocated=index(tables.assessment_pool_items,'item_id',198);
  const outside=expectedItems.filter(i=>!allocated.has(i.id)).map(i=>i.code);
  same(outside.sort(),[...config.optionalRetained].sort(),'optional items outside automatic pools');
  for(const [mode,b] of modes){
    const policy=readAssessmentPolicy(b.configuration_snapshot,{...scope,mode});
    same(policy,config.policies.find(p=>p.mode===mode),'blueprint policy');
    const pool=pools.get(b.assessment_pool_id);
    same(pool.purpose,mode==='chapter_review'?'practice':mode,'pool scope');
    const poolItems=tables.assessment_pool_items.filter(r=>r.pool_id===pool.id&&r.enabled);
    const selected=index(poolItems,'item_id',sizes[mode]);
    const members=index(tables.assessment_blueprint_items.filter(r=>r.assessment_blueprint_id===b.id),'item_id',sizes[mode]);
    for(const x of members.values()){
      const i=items.get(x.item_id),a=authored.get(i.code);
      check(selected.get(i.id)?.metadata.itemVersion===i.version&&i.version===x.item_version_snapshot&&i.code===x.item_code_snapshot&&
        x.item_template_id===i.templateId&&x.item_family_id===i.familyId&&x.variant_fingerprint_snapshot===i.variantFingerprint&&
        policy.responseTypes.includes(i.type)&&!config.optionalRetained.includes(i.code)&&
        (a.purpose==='mastery'?'mastery_check':a.purpose)===pool.purpose,'pool membership');
    }
  }
  const forms=index(packets.flatMap(p=>p.forms??[]),'code',5);
  index(tables.assessment_form_items,'item_id',140);
  index(tables.assessment_forms,'code',5);
  for(const f of tables.assessment_forms){
    const planned=forms.get(f.code.split('-')[2]);
    const mode=pools.get(f.pool_id).purpose;
    const slots=tables.assessment_form_items.filter(r=>r.form_id===f.id).sort((a,b)=>a.slot_order-b.slot_order);
    same(slots.length,28,'form size');
    const counts={};
    for(const [n,x] of slots.entries()){
      const i=items.get(x.item_id);
      check(x.slot_order===n+1&&planned.proposedPresentationOrder[n]===i.code,'presentation order');
      same(x.metadata,{itemVersion:i.version,versionId:i.versionId,snapshotSha256:i.snapshotSha256},'form item binding');
      counts[i.skillId]=(counts[i.skillId]??0)+1;
    }
    same(counts,config.policies.find(p=>p.mode===mode).questionCountBySkill,'per-skill allocation');
  }
});

// Keep driver errors private: SQL exceptions may contain authoring parameters.
async function localQuery(db,sql,args){
  try{return (await db.query(sql,args)).rows[0].result}
  catch{throw new Error('English Unit 1 isolated SQL validation failed')}
}

test('English U1 | current deterministic graders handle all 200 authored definitions, alternatives and negative controls',async t=>{
  const db=await database();
  t.after(()=>db.close());
  let options=0,alternatives=0,fields=0;
  const counts={};
  for(const {responseType:type,key,definition:def,options:choices} of authored.values()){
    counts[type]=(counts[type]??0)+1;
    if(type==='single_choice'){
      let matches=0;
      for(const option of choices){
        const {score,correct}=gradeAnswer({type,answer:key.optionId},{value:option.id});
        same(correct,option.id===key.optionId,'choice grading');
        same(score,Number(correct),'choice score');
        if(correct)matches++;
        options++;
      }
      same(matches,1,'one matching option');
    }else if(type==='typed_fields'){
      validateTypedKey(def,key);
      const first=Object.fromEntries(def.fields.map(f=>[f.id,key.fields[f.id].accepted[0]]));
      const grade=overrides=>localQuery(db,'select private.grade_typed_fields($1,$2,$3) result',
        [def,key,{schemaVersion:key.schemaVersion,fields:{...first,...overrides}}].map(v=>JSON.stringify(v)));
      for(const f of def.fields){
        fields++;
        for(const value of key.fields[f.id].accepted){
          alternatives++;
          const result=await grade({[f.id]:value});
          check(result.correct&&result.score===1,'listed spelling rejected');
        }
        const partial=await grade({[f.id]:''});
        check(!partial.correct&&partial.score<1,'blank field credited as complete');
      }
    }else{
      validateArrangementKey(type,def,key);
      const grade=answer=>localQuery(db,'select private.grade_arrangement_response($1,$2,$3,$4) result',
        [type,JSON.stringify(def),JSON.stringify(key),JSON.stringify({schemaVersion:key.schemaVersion,...answer})]);
      const positives=type==='matching'?[{pairs:key.pairs}]:key.acceptedSequences.map(sequence=>({sequence}));
      for(const response of positives){
        const result=await grade(response);
        check(result.correct&&result.score===1,'approved arrangement rejected');
      }
      const partial=await grade(type==='matching'?
        {pairs:{...key.pairs,[def.sources[0].id]:''}}:{sequence:['',...key.acceptedSequences[0].slice(1)]});
      check(!partial.correct&&partial.score<1,'blank arrangement credited as complete');
    }
  }
  same(counts,{single_choice:140,typed_fields:50,matching:8,ordering:2},'delivery types');
  same([options,fields,alternatives],[422,82,87],'scoring coverage');
});

test('English U1 | nine guides and the writing rubric pass SQL validation only with their curriculum mappings',async t=>{
  const {db}=await materialFixture();
  t.after(()=>db.close());
  for(const skill of skills.values()){
    await db.query('insert into curriculum_release_skills(curriculum_release_id,skill_id,skill_code_snapshot) values($1,$2,$3)',
      [scope.curriculumReleaseId,skill.skill_id,skill.skill_code_snapshot]);
  }
  // Evaluate composite values without registering materials or granting any approval.
  const issues=m=>localQuery(db,
    'select private.unit_material_issues(jsonb_populate_record(null::unit_material_versions,$1)) result',
    [JSON.stringify({curriculum_release_id:scope.curriculumReleaseId,kind:m.kind,
      definition:m.definition,review_package:m.reviewPackage})]);
  for(const m of load('materials').materials){
    same(await issues(m),[],'material QA');
    const unrelated={...m,definition:{...m.definition,outcomes:['FICTIONAL-OFF-SCOPE']}};
    check((await issues(unrelated)).includes('outcomes'),'unrelated skill accepted');
  }
});
