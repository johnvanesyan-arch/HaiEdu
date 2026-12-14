import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {governedInterfaceFiles,scopedInterfaceCatalogues,checkInterfaceCopyReferences} from '../scripts/check-interface-localization.mjs';
import {hyText,scopedHyCatalogues} from '../web/locale.hy.mjs';
import {uiText,copyParameters} from '../web/interface-locale.mjs';
import {terminologyHy} from '../web/terminology.hy.mjs';

test('every authored browser module containing Armenian belongs to the reviewed inventory',()=>{
  for(const file of readdirSync('web',{recursive:true})) {
    if(!/\.m?js$/.test(file)||/\.(?:bundle|hy)\.mjs$/.test(file)) continue;
    const path='web/'+file;
    if(/[Ա-ֆ]/u.test(readFileSync(path,'utf8')))assert.ok(governedInterfaceFiles.includes(path),path);
  }
});

// These five labels format only school and assignment data and punctuation. Pin each
// pattern so a fallback word cannot masquerade as a formatting exception.
const dataFormats={
  'work.existingFollowUp':'«{title}» · {status}',
  'schoolYear.name':'{subject} · {grade}{group}',
  'yearAdmin.classPair':'{source} → {target}',
  'yearAdmin.student':'{number}. {name} · {group}',
  'yearAdmin.range':'{first}–{last} / {total}',
};
const tables=['teacher-home','teacher-review','teacher-tasks','teacher-preview','content-editor',
  'content-review','content-guides','dashboard','service-feedback','year-admin','year-claims','year-workspace','year-continuity','beta','learner-profile','advanced-analytics','interventions','ai-assistance','national'];
for(const name of tables)test(name+' has only used Armenian patterns and no unreviewed literal exceptions',()=>{
  const path='web/'+name+'-copy.hy.mjs', used=new Set();
  const {text}=scopedHyCatalogues[path];
  for(const [module,scope] of Object.entries(scopedInterfaceCatalogues)){
    if(scope!==path)continue;
    const result=checkInterfaceCopyReferences(readFileSync(module,'utf8'),module);
    assert.deepEqual(result.failures,[],module);
    assert.deepEqual(result.rawArmenianExceptions,[],module);
    for(const ref of result.references)if(ref.catalogue===path)used.add(ref.key);
  }
  assert.deepEqual([...used].sort(),Object.keys(text).sort());
  for(const [key,pattern] of Object.entries(text)){
    // Structural delimiters such as a closing attribute quote belong to markup.
    assert.doesNotMatch(pattern,/[<>"&]/,key);
    if(Object.hasOwn(dataFormats,key))assert.equal(pattern,dataFormats[key]);
    else assert.match(pattern,/[Ա-ֆ]/u,key);
    const params=Object.fromEntries(copyParameters(pattern).map(id=>[id,'{name} <Ա> & "']));
    const result=uiText(key,params,text);
    for(const token of Object.values(params))assert.ok(result.includes(token),key);
  }
});

test('the academic-year working labels match the policy verbatim',()=>{
  const policy=readFileSync('docs/academic-year-rollover-localization-policy.md','utf8');
  const labels=policy.split('### 14.3')[1].split('### 14.4')[0].split('\n')
    .filter(row=>row.startsWith('| ')&&!row.startsWith('| Function')).map(row=>row.split('|')[2].trim());
  assert.deepEqual(labels,Object.entries(terminologyHy).filter(([k])=>k.startsWith('year.')||k==='account.data').map(([,v])=>v));
});

test('the remaining browser exceptions are authored topics and measurement stimuli only',()=>{
  const inventory=JSON.parse(readFileSync('web/interface-copy-inventory.json','utf8'));
  const counts={};
  for(const [file,section] of Object.entries(inventory.javascript)){
    const entries=section.rawArmenianExceptions??[];
    if(entries.length)counts[file]=entries.length;
  }
  assert.deepEqual(counts,{'web/app.js':3,'web/practice.js':4,'web/diagnostic.js':1,'web/mastery.js':1,'web/physics-7.js':5});
  for(const [key,pattern] of Object.entries(hyText)){
    if(key.startsWith('learn.workspace.staff.'))assert.doesNotMatch(pattern,/[<>"&]/,key);
    if(!/[Ա-ֆ]/u.test(pattern))assert.equal(pattern,{
      ...dataFormats,'html.content-bank.th.5':'QA','html.join.joinAuthLinks.fragment2':'·','admin.shared.provenance.sentenceSpace':'։ ',
    }[key],key);
    assert.doesNotMatch(pattern,/master admin|school admin|content reviewer|mastery check|remediation|unit-completion|join code|worked example|platform staff/i,key);
  }
  for(const [index,role] of ['admin','content_admin','school_admin','teacher','student'].entries()){
    assert.equal(hyText['html.admin.option.'+(index+2)],terminologyHy['role.'+role]);
  }
});
