import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateGuideContent,tokenSimilarity} from '../supabase/functions/_shared/remediation-authoring-validation.mjs';

const read=async name=>JSON.parse(await readFile(new URL(`../docs/content/${name}.json`,import.meta.url),'utf8'));
const packet=await read('english-7-unit-01-practice-help-20261223');
const items=new Map((await Promise.all(['english-7-unit-01-draft','english-7-unit-01-practice-additions'].map(read))).flatMap(p=>p.items).map(i=>[i.code,i]));
// P10 and P11 are optional extension questions outside the active practice pool.
const expected=[...items.keys()].filter(c=>/-(?:P|R|L)\d+$/.test(c)&&!['ENG7-U01-P10','ENG7-U01-P11'].includes(c));
const parts=['strategyHy','hint1Hy','hint2Hy','workedExampleHy'];

test('every active Unit 1 practice question has exactly one help entry',()=>{
  assert.deepEqual(packet.guides.map(g=>g.itemCode).sort(),expected.sort());
  assert.equal(packet.guides.length,58);
});

test('each entry passes the authoring validator against its own question',()=>{
  for(const guide of packet.guides){
    const item=items.get(guide.itemCode);
    const result=validateGuideContent('template',guide,guide.referenceMetadata,{prompt_hy:item.prompt,variant_parameters:{}});
    assert.deepEqual(result.errors,[],guide.itemCode);
  }
});

test('help is short, never repeats itself and keeps Armenian words in one script',()=>{
  for(const guide of packet.guides){
    const texts=parts.map(p=>guide[p]);
    assert.equal(new Set(texts.map(t=>t.trim())).size,4,guide.itemCode);
    for(const p of parts)assert.ok(guide[p].length<=(p==='strategyHy'?110:230),`${guide.itemCode} ${p} ${guide[p].length}`);
    for(const p of ['titleHy',...parts])assert.doesNotMatch(guide[p],/[Ա-Ֆա-և][A-Za-z]|[A-Za-z][Ա-Ֆա-և]|[А-Яа-я]/,`${guide.itemCode} ${p}`);
    assert.ok(tokenSimilarity(guide.workedExampleHy,items.get(guide.itemCode).prompt)<.5,guide.itemCode);
  }
});

test('hints before the worked example do not state a typed answer the question has not offered',()=>{
  for(const guide of packet.guides){
    const item=items.get(guide.itemCode),fields=item.key?.fields;
    if(!fields)continue;
    const offered=JSON.stringify([item.prompt,item.definition]).toLowerCase();
    const hints=[guide.titleHy,guide.strategyHy,guide.hint1Hy,guide.hint2Hy].join(' ').toLowerCase();
    for(const answer of Object.values(fields).flatMap(f=>f.accepted)){
      const word=new RegExp(`(?<![a-z-])${answer.toLowerCase()}(?![a-z])`);
      if(!word.test(offered))assert.doesNotMatch(hints,word,`${guide.itemCode}: ${answer}`);
    }
  }
});
