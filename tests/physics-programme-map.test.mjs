import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const map=JSON.parse(readFileSync('docs/content/physics-8-12-programme-map-20261214.json','utf8'));
const topics=map.themes;
const counts=[[8,5,28,6],[9,5,31,7],[10,13,68,19],[11,9,53,9],[12,8,70,8]];

test('the five-grade programme keeps source order, levels and grade-band references distinct',()=>{
  assert.equal(map.status,'planning-only');
  assert.equal(topics.length,40);
  for(const [grade,n,m,a] of counts){
    const units=topics.filter(u=>u.grade===grade);
    assert.deepEqual(units.map(u=>u.theme),Array.from({length:n},(_,i)=>i+1));
    const outcomes=units.flatMap(u=>u.outcomes);
    assert.equal(outcomes.length,m+a);
    assert.equal(outcomes.filter(o=>o.level==='mandatory').length,m);
    assert.equal(outcomes.filter(o=>o.level==='additional').length,a);
    for(const u of units){
      assert.equal(u.standardBand,grade<=9?'7-9':'10-12');
      assert.ok(u.candidateStandardRows.length>0);
      assert.equal(u.candidateStandardLabels.length,u.candidateStandardRows.length);
      assert.ok(u.candidateStandardRows.every(r=>r>=1&&r<=(grade<=9?91:115)));
      assert.ok(u.outcomes.every(o=>o.statementHy.trim()&&o.localId.startsWith('PHY'+grade+'-')));
    }
  }
  assert.equal(new Set(topics.flatMap(u=>u.outcomes.map(o=>o.localId))).size,299);
});

test('split tables, two themes in one table and combined paragraphs retain distinct source locations',()=>{
  assert.deepEqual(topics.filter(u=>u.themeTable!==u.outcomeTable).map(u=>[u.grade,u.theme]),[[8,4],[10,6]]);
  const [a,b]=topics.filter(u=>u.grade===11&&[7,8].includes(u.theme));
  assert.equal(a.themeTable,b.themeTable);
  assert.ok(a.themeRow<b.themeRow);
  const paragraphs=new Set(),positions=new Set(),pairs=[];
  for(const u of topics)for(const o of u.outcomes){
    const key=[u.outcomeTable,u.outcomeRow,o.paragraph].join('/');
    if(o.part===2){
      assert.ok(positions.has(key+'/1'));
      pairs.push(o.localId);
    }
    paragraphs.add(key);
    positions.add(key+'/'+o.part);
  }
  assert.equal(paragraphs.size,297);
  assert.equal(positions.size,299);
  assert.deepEqual(pairs,['PHY12-T03-M07','PHY12-T06-M09']);
});
