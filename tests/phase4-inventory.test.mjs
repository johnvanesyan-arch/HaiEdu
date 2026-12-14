// Historical Grade 7 publication evidence only. Do not use these assertions to
// turn on a mode, or substitute these counts for a new bank/subject review.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';

const docs=new URL('../docs/',import.meta.url);
const read=path=>readFileSync(new URL(path,docs));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function sorted(value){
  if(Array.isArray(value))return value.map(sorted);
  if(value===null||typeof value!=='object')return value;
  return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sorted(value[k])]));
}

// The last two columns identify each historical publication and its own
// supporting record, including the cases where those dates differ.
const entries=[
  ['ALG',1,'final-release-20261130','launch-manifest-20261129'],
  ['ALG',2,'final-release-20261130','local-manifest-20261130'],
  ['ALG',3,'publication-20261202','release-manifest-20261202'],
  ['ALG',4,'publication-20261202','local-manifest-20261202'],
  ['ALG',5,'publication-20261202','local-manifest-20261202'],
  ['ALG',6,'publication-20261203','publication-manifest-20261203'],
  ['ARM',1,'publication-20261203','publication-manifest-20261203'],
  ['ARM',2,'publication-20261203','publication-manifest-20261203'],
  ['ARM',3,'publication-20261204','publication-manifest-20261203'],
  ['ARM',4,'publication-20261204','publication-manifest-20261204'],
  ['ARM',5,'publication-20261205','publication-manifest-20261204'],
  ['ARM',6,'publication-20261205','publication-review-20261205'],
].map(([subject,n,release,source])=>{
  const prefix=(subject==='ALG'?'algebra-7-chapter':'armenian-7-unit')+'-0'+n+'-';
  const folder=source.startsWith('publication-review-')?'evidence':'content';
  return {subject,n,unit:subject+'7-U0'+n,receipt:prefix+release+'.json',source:folder+'/'+prefix+source+'.json'};
});

function verifySource(entry,record){
  const bytes=read(entry.source);
  const {manifestSha256,...body}=JSON.parse(bytes);
  assert.equal(body.unit??body.scope.unitCode,entry.unit);
  const accepted=record.exactManifestSha256??record.manifestSha256;
  // Two redacted sources have reference digests only. Bind their actual file
  // bytes independently, without treating either as the private manifest.
  if(entry.unit==='ALG7-U02'){
    assert.equal(hash(bytes),'da44148adfbf486e1b3b5628922edfecb6f319c3c36baf846dc65947ba045c10');
    assert.equal(manifestSha256,accepted);
  }else if(entry.unit==='ARM7-U06'){
    assert.equal(hash(bytes),'0a26d9f251ae1110c3563790969495ad20004e4797581c482637dde66cbc6716');
    assert.equal(body.ownerDecision.publicationManifestSha256,accepted);
    assert.equal(body.ownerDecision.preparedPacketSha256,record.preparedPacketSha256);
  }else{
    assert.equal(hash(JSON.stringify(sorted(body))),manifestSha256);
    assert.equal(manifestSha256,accepted);
  }
  return body.counts;
}

function activeForms(forms){
  return forms.map(f=>{
    assert.equal(f.status,'active');
    return f.items;
  });
}

function algebra(n,r){
  if(n===1){
    const p=r.publication,b=p.boundedReadback;
    assert.ok(p.commitSucceeded&&b.release.activated);
    assert.equal(b.manifestSha256,r.manifestSha256);
    assert.equal(p.unconfiguredMasteryPlaceholderDeliversNothing,true);
    assert.equal(b.specialistReview,'pending');
    return {modes:b.bindings.map(b=>b.mode),forms:activeForms(b.forms),practice:p.practiceQuestions,guides:b.guides,total:b.items};
  }
  if(n===2){
    const a=r.actualIndependentReadback,b=r.guardedReadback;
    assert.equal(r.live,true);
    assert.equal(b.manifestSha256,r.exactManifestSha256);
    assert.equal(b.masteryReviewConfigured,false);
    assert.equal(b.specialistReview,'pending');
    assert.deepEqual(a.policyModes,b.configuredModes);
    return {modes:a.policyModes,forms:activeForms(a.forms),practice:r.counts.practice,guides:a.approvedGuides,total:a.publishedQuestions};
  }
  assert.equal(r.published,true);
  if(n===6){
    const a=r.independentActualReadback,b=r.committedPublication;
    assert.ok(a.passed&&b.passed);
    assert.equal(b.manifestSha256,r.manifestSha256);
    assert.equal(b.masteryReviewConfigured,false);
    assert.equal(a.humanSpecialistGate,'pending');
    assert.deepEqual(a.configuredModes,b.configuredModes);
    const forms=activeForms(a.forms);
    return {modes:a.configuredModes,forms,practice:b.items-sum(forms),guides:a.approvedGuides,total:a.publishedApprovedVersion1Items};
  }
  const p=r.verification.production;
  const qa=n===3?r.verification.currentFingerprintMatchedPrivateQa:r.verification.currentFingerprintMatchedQa;
  assert.ok(p.passed&&qa.passed);
  assert.equal(p.specialistGate,'pending');
  return {modes:n===3?p.boundModes:p.modes,forms:n===3?p.activeForms:p.forms,practice:r.counts.practiceQuestions,guides:qa.guides,total:qa.items};
}

function armenian(n,r){
  const earlier=n<=3;
  const b=earlier?r.publication:r.published;
  assert.equal(r.status,earlier?'published_learning_only_pilot':'live; exact independent final readback passed');
  assert.equal(earlier?b.MasteryReviewBindings:b.masteryReviewBindings,0);
  if(earlier)assert.equal(b.humanSpecialistReview,'pending');
  else assert.equal(r.authority.independentHumanSpecialistReview,'owner deferred; pending');
  assert.equal(b.startingForms,1);
  const total=earlier?b.approvedVersions:b.questionVersions;
  assert.equal(b.currentQaVersions,total);
  assert.equal(earlier?b.contentReviews:b.normalContentReviews,total);
  return {modes:b.configuredModes,forms:[earlier?b.questionsPerForm:b.startingQuestions],practice:b.practiceItems,guides:b.guides,total};
}

const sum=values=>values.reduce((a,b)=>a+b,0);
const load=entry=>JSON.parse(read('evidence/'+entry.receipt));
function check(entry,r){
  const c=verifySource(entry,r);
  const row=entry.subject==='ALG'?algebra(entry.n,r):armenian(entry.n,r);
  assert.deepEqual(row.modes,['diagnostic','practice'],entry.unit+' policy inventory changed');
  const starts=c.startingCheckCandidates??c.startingCandidates??c.startingQuestions??c.startingSnapshot;
  if(entry.subject==='ALG')assert.equal(c.forms??c.startingForms,2);
  else assert.equal(row.total,c.questions);
  const forms=entry.subject==='ALG'?[c.questionsPerForm,c.questionsPerForm]:[starts];
  assert.deepEqual(row.forms,forms);
  assert.equal(sum(forms),starts);
  assert.equal(row.practice,c.practice??c.practiceQuestions);
  assert.equal(row.guides,c.guides);
  assert.equal(row.total,starts+row.practice);
  const nonChoice=entry.subject==='ALG'?c.exactNumber:c.typedFields;
  assert.equal(row.total,nonChoice+c.singleChoice);
  return {...entry,...row,starts,nonChoice};
}

test('Grade 7 inventory includes every recorded Algebra and Armenian final publication',()=>{
  const receipts=readdirSync(new URL('evidence/',docs))
    .filter(file=>/^(algebra-7-chapter|armenian-7-unit)-\d+-(final-release|publication)-\d+\.json$/.test(file));
  assert.deepEqual(receipts.sort(),entries.map(e=>e.receipt).sort());
  const manifests=entries.map(load).map(r=>r.exactManifestSha256??r.manifestSha256);
  assert.equal(new Set(manifests).size,12);
});

for(const subject of ['ALG','ARM']){
  test(subject+' Grade 7 published modes, starting forms, practice, guides and response counts agree with the report',()=>{
    const report=read('phase-4-inventory-20261214.md').toString().split('\n');
    const rows=entries.filter(e=>e.subject===subject).map(e=>check(e,load(e)));
    for(const r of rows){
      const label='['+r.unit+'](evidence/'+r.receipt+')';
      const fields=[label,r.forms.join(' + '),r.practice,r.total,r.nonChoice,r.guides,'[Source]('+r.source+')'];
      assert.ok(report.includes('| '+fields.join(' | ')+' |'),r.unit+' table row needs review');
    }
    const totals=['starts','practice','total','nonChoice','guides'].map(key=>sum(rows.map(r=>r[key])));
    const title=subject==='ALG'?'Algebra':'Armenian';
    assert.deepEqual(totals,subject==='ALG'?[106,290,396,241,47]:[39,256,295,39,48]);
    const summary=[title,...totals].map(v=>'**'+v+'**').join(' | ');
    assert.ok(report.includes('| '+summary+' | |'),title+' report totals need review');
  });
}

test('a new policy, incomplete binding, stale manifest or inconsistent item count requires rechecking the conclusion',()=>{
  const a=entries[2],b=entries[6];
  const changed=load(a);
  changed.verification.production.boundModes.push('chapter_review','mastery_check');
  assert.throws(()=>check(a,changed),/policy inventory changed/);
  const missing=load(b);
  delete missing.publication.configuredModes;
  assert.throws(()=>check(b,missing),/policy inventory changed/);
  assert.throws(()=>check(b,{...load(b),manifestSha256:'0'.repeat(64)}),assert.AssertionError);
  const stale=load(a);
  stale.counts.practiceQuestions++;
  assert.throws(()=>check(a,stale),assert.AssertionError);
});
