// Bound the representative exercises to the recorded pilot dispositions.
// These are historical files, separate from checking a running service.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {audioPolicy} from './fixtures/assessed-audio-db.mjs';

const read=path=>readFileSync(new URL('../docs/'+path+'.json',import.meta.url));
const record=path=>JSON.parse(read('evidence/'+path));
const hash=body=>createHash('sha256').update(body).digest('hex');
function sorted(value){
  if(Array.isArray(value))return value.map(sorted);
  if(value===null||typeof value!=='object')return value;
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sorted(value[key])]));
}
function accepted(name,receipt){
  const {manifestSha256,...body}=JSON.parse(read('content/'+name));
  assert.equal(hash(JSON.stringify(sorted(body))),manifestSha256);
  assert.equal(manifestSha256,receipt.manifestSha256);
  return body.counts;
}

test('Algebra Chapter 1 accepted inventory includes exact answers and only two configured policies',()=>{
  const counts=accepted('algebra-7-chapter-01-launch-manifest-20261129',record('algebra-7-chapter-01-final-release-20261130'));
  assert.equal(counts.exactNumber+counts.singleChoice,counts.practice+counts.forms*counts.questionsPerForm);
  assert.equal(counts.exactNumber,48);
  assert.equal(counts.configuredPolicies,2);
  assert.equal(counts.masteryQuestions+counts.chapterReviewQuestions,0);
});

test('Armenian Unit 1 learning pilot has a typed response and preserves the declared question split',()=>{
  const receipt=record('armenian-7-unit-01-publication-20261203');
  const counts=accepted('armenian-7-unit-01-publication-manifest-20261203',receipt);
  assert.equal(receipt.status,'published_learning_only_pilot');
  assert.equal(counts.typedFields,1);
  assert.equal(counts.questions,counts.typedFields+counts.singleChoice);
  assert.equal(counts.questions,counts.practiceQuestions+counts.startingQuestions);
});

test('English Unit 3 listening fixture matches the activated diagnostic and mastery playback contract',()=>{
  const receipt=record('english-7-unit-03-pilot-activation');
  const bytes=read('content/english-7-unit-03-configuration-summary');
  assert.equal(receipt.status,'activated');
  assert.equal(hash(bytes),receipt.configurationSha256);
  assert.equal(hash(read('content/english-7-unit-03-read-contract')),receipt.readContractSha256);
  const configuration=JSON.parse(bytes);
  assert.deepEqual(configuration.scope,receipt.scope);
  for(const mode of ['diagnostic','mastery_check']){
    const policy=configuration.policies.find(p=>p.mode===mode);
    assert.equal(policy.plannedQuestionCount,20);
    assert.deepEqual(policy.audioPlayback,audioPolicy);
  }
});

test('Physics Chapter III published reporting groups distinguish all delivered items from scored items',()=>{
  const receipt=record('chapter-iii-pilot-activation-20261017');
  assert.equal(receipt.status,'activated');
  const {formGroups,mastery,masteryScoredQuestions,minimumCorrect}=receipt.policySummary;
  assert.deepEqual(formGroups,{mandatory:10,supporting:2,additional:4});
  assert.equal(mastery,Object.values(formGroups).reduce((a,b)=>a+b,0));
  assert.equal(masteryScoredQuestions,formGroups.mandatory);
  assert.equal(minimumCorrect,8);
});
