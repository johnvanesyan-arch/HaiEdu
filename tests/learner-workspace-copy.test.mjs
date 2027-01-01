import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {learnerWorkspaceTextHy} from '../web/learner-workspace-copy.hy.mjs';
import {uiText} from '../web/interface-locale.mjs';

// The frozen before-source outputs were recorded in Asia/Yerevan. Keep their
// original bytes and reproduce that environment independently of the CI host.
const originalTimeZone=process.env.TZ;
process.env.TZ='Asia/Yerevan';
after(()=>{
  if(originalTimeZone===undefined)delete process.env.TZ;
  else process.env.TZ=originalTimeZone;
});

const before=JSON.parse(await readFile(new URL('./fixtures/learner-workspace-copy-baseline.json',import.meta.url),'utf8'));
const groups=Map.groupBy(before.cases,value=>value.module);
// December 2026 (student round two): the Library card names its purpose in the body and no
// longer shows a version or date. Round four: the assignment card no longer shows the version. Everything else must still match the frozen output.
const approvedLayout=item=>item.export==='studentAssignmentCard'?item.result.replace(/(<p class="assignment-meta">)v[^·<]* · /,'$1'):item.export!=='studentMaterialCard'?item.result:item.result
  .replace(/<div class="resource-art">(.*?)<\/div><div class="resource-card-body">/s,'<div class="resource-card-body"><div class="resource-kind">$1</div>')
  .replace(/<p class="resource-meta">v[^<]*<\/p>/,'');
// Approved change of 1 January 2027: a final check is «Հանձնված է» or «Չի հանձնվել». Only these words may differ.
const approvedWording=value=>JSON.parse(JSON.stringify(value).replaceAll('Անցել է','Հանձնված է').replaceAll('Չի անցել','Չի հանձնվել').replaceAll('ստուգարքի','ստուգման').replaceAll('Ստուգարքն անցած է','Ստուգումը հանձնված է').replaceAll('Ստուգարքը չի անցել','Ստուգումը դեռ չի հանձնվել'));
// These expected outputs were executed from the frozen pre-extraction modules,
// including full HTML and caller-owned data. They are not replacement prose.
for(const [module,cases] of groups) {
  test(`learner workspace exact before-source render parity: ${module}`,async()=>{
    const current=await import(new URL('../'+module,import.meta.url));
    for(const item of cases) {
      const args=structuredClone(item.args),snapshot=JSON.stringify(args);
      const output=item.export.startsWith('@')?current[item.export.slice(1)]:current[item.export](...args);
      assert.deepEqual(JSON.parse(JSON.stringify(output)),approvedWording(approvedLayout(item)),item.label);
      assert.equal(JSON.stringify(args),snapshot,'rendering cannot rewrite governed/content/draft inputs');
    }
  });
}
test('learner workspace catalogue is plain fixed interface text at the explicit scoped lookup boundary',()=>{
  assert.equal(Object.isFrozen(learnerWorkspaceTextHy),true);
  assert.ok(Object.keys(learnerWorkspaceTextHy).length>0);
  for(const [key,text] of Object.entries(learnerWorkspaceTextHy)) {
    assert.match(key,/^learn\.workspace\./);
    assert.equal(typeof text,'string');
    assert.doesNotMatch(text,/[<>]/,'HTML stays in renderers, not the catalogue');
    assert.equal(uiText(key,undefined,learnerWorkspaceTextHy),text.replaceAll('{{','{').replaceAll('}}','}'));
  }
});
