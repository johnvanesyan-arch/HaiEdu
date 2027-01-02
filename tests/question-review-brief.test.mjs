import test from 'node:test';
import assert from 'node:assert/strict';
import {correctAnswerLines,needsReviewAction,nextWaitingId,readSource,reviewBriefHtml} from '../web/question-review-brief.mjs';
import {definition as typedDefinition,key as typedKey} from './fixtures/typed-fields-db.mjs';
import {matchingDefinition,matchingKey,orderingDefinition,orderingKey} from './fixtures/arrangement-db.mjs';

const answer = (type,key,extra={}) => correctAnswerLines({item:{type,config:{responseDefinition:extra.definition}},options:extra.options,answerKey:key});

test('every question format shows its saved answer, and an unreadable answer is never guessed',()=>{
  assert.deepEqual(answer('single_choice',{answer:'B'},{options:[{key:'A',contentHy:'One'},{key:'B',contentHy:'Two'}]}),['B. Two']);
  assert.deepEqual(answer('true_false',{answer:false}),['Սխալ է']);
  assert.deepEqual(answer('numeric',{answer:0,tolerance:0}),['0']);
  assert.deepEqual(answer('quantity',{answer:3,tolerance:.1,canonicalUnit:'m',acceptedUnits:['m','cm']}),['3 m','Թույլատրելի շեղում՝ ±0.1','Ընդունվող միավորներ՝ m, cm']);
  assert.deepEqual(answer('exact_number',{answer:{schemaVersion:'haiedu-exact-number-v1',value:'−27/8'}}),['−27/8']);
  assert.equal(answer('typed_fields',{answer:typedKey},{definition:typedDefinition}).length,typedDefinition.fields.length);
  const pairs=answer('matching',{answer:matchingKey},{definition:matchingDefinition});
  assert.equal(pairs.length,matchingDefinition.sources.length);assert.ok(pairs[0].includes(matchingDefinition.sources[0].label));
  assert.equal(answer('ordering',{answer:orderingKey},{definition:orderingDefinition}).length,orderingKey.acceptedSequences.length);
  for(const [type,key] of [['single_choice',{answer:'Z'}],['single_choice',null],['matching',{answer:{}}],['typed_fields',{answer:{fields:{}}}],['exact_number',{answer:{}}],['true_false',{answer:'false'}]])
    assert.equal(answer(type,key,{options:[],definition:typedDefinition}),null,type);
});
test('sources: plain text stays, records are summarised, malformed text is shown as written',()=>{
  assert.equal(readSource(null).kind,'missing');
  assert.deepEqual(readSource('Book; p. 4'),{kind:'text',text:'Book; p. 4',rows:[]});
  assert.equal(readSource('{broken').kind,'text');
  assert.deepEqual(readSource(JSON.stringify({printedPages:[5],programme:'Theme 1',textbookSha256:'x',chapter:null})).rows,[['Էջ','5'],['Ծրագիր','Theme 1']]);
});
test('the brief escapes stored text and says when an explanation is missing',()=>{
  const html=reviewBriefHtml({item:{type:'numeric',config:{hint:'<img>'},sourceReference:'<script>'},answerKey:{answer:1}});
  assert.doesNotMatch(html,/<img>|<script>/);assert.match(html,/բացատրություն չկա/);
});
test('the next waiting question skips decided and archived ones, then returns to earlier skipped ones',()=>{
  const items=[['a','needs_review'],['b','approved'],['c','needs_review'],['d','needs_review','2027-01-01'],['e','approved']].map(([id,reviewStatus,retiredAt])=>({id,reviewStatus,retiredAt,latestQa:{passed:true}}));
  const ids=items.map(i=>i.id);
  assert.equal(nextWaitingId(ids,'b',items),'c');assert.equal(nextWaitingId(ids,'c',items),'a');assert.equal(nextWaitingId(['b','e'],'b',items),null);
  assert.equal(needsReviewAction({reviewStatus:'approved',latestQa:{passed:false}}),true);assert.equal(needsReviewAction(undefined),false);
});
