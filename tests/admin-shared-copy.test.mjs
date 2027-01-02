import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {adminSharedTextHy} from '../web/admin-shared-copy.hy.mjs';
import {uiText} from '../web/interface-locale.mjs';

// Frozen before extraction, copied byte-for-byte from the archived baseline
// blobs. This checks the complete modules, including all workflow branches.
// The school-analytics-view entry was frozen again on 24 December 2026, when its
// layout was redesigned on purpose (master admin audit item 4), and again on
// 2 January 2027 (approved master admin design, item 1).
const baseline=JSON.parse(readFileSync(new URL('./fixtures/admin-shared-copy-baseline.json',import.meta.url),'utf8'));
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
// Approved change of 1 January 2027: a unit's label also carries its book number. Everything else stays compared.
const beforeUnitNumbers=text=>text.replace("import {unitName} from './unit-names.mjs';\n",'').replace('unitName(unit?.id, unit?.label)','unit?.label');
// Approved change of 1 January 2027: the final check is «ստուգում», passed is «հանձնված է». Only these words may differ.
const approvedWording=text=>[['Ստուգարքն անցած աշխատանքներ','Հանձնված ստուգումներ'],['ստուգարքի','ստուգման']].reduce((t,[old,now])=>t.replaceAll(old,now),text);
const hash=text=>createHash('sha256').update(text).digest('hex');
function canonical(text) {
 const ast=ts.createSourceFile('copy.mjs',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 assert.equal(ast.parseDiagnostics.length,0);
 const result=ts.transform(ast,[context=>{
  const f=context.factory;
  function visit(node) {
   if(ts.isImportDeclaration(node)&&['./interface-locale.mjs','./admin-shared-copy.hy.mjs'].includes(node.moduleSpecifier.text))return undefined;
   if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='uiText') {
    assert.equal(node.arguments.length,3);
    const [key,params,catalogue]=node.arguments;
    assert.ok(ts.isStringLiteral(key));assert.equal(params.getText(ast),'undefined');assert.equal(catalogue.getText(ast),'adminSharedTextHy');
    return f.createStringLiteral(uiText(key.text,undefined,adminSharedTextHy));
   }
   node=ts.visitEachChild(node,visit,context);
   if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))return f.createStringLiteral(node.text);
   if(ts.isTemplateExpression(node)) {
    let head=node.head.text;const spans=[];
    for(const span of node.templateSpans) {
     if(ts.isStringLiteral(span.expression)) {
      if(spans.length)spans.at(-1).text+=span.expression.text+span.literal.text;
      else head+=span.expression.text+span.literal.text;
     }else spans.push({expression:span.expression,text:span.literal.text});
    }
    if(!spans.length)return f.createStringLiteral(head);
    return f.createTemplateExpression(f.createTemplateHead(head),spans.map((span,index)=>f.createTemplateSpan(span.expression,
     index===spans.length-1?f.createTemplateTail(span.text):f.createTemplateMiddle(span.text))));
   }
   return node;
  }
  return node=>ts.visitNode(node,visit);
 }]);
 try{return ts.createPrinter({removeComments:true}).printFile(result.transformed[0]);}finally{result.dispose();}
}

for(const [path,before] of Object.entries(baseline))test(`complete archived source parity: ${path}`,()=>{
 assert.equal(hash(before.source),before.sourceSha256);
 const current=source(path);
 assert.doesNotMatch(current,/[\u0530-\u058f]/);
 assert.equal(canonical(beforeUnitNumbers(current)),canonical(approvedWording(before.source)));
});

test('scoped dictionary is immutable plain text and every literal key resolves exactly',()=>{
 assert.ok(Object.isFrozen(adminSharedTextHy));assert.equal(Object.keys(adminSharedTextHy).length,97);
 const keys=new Set();
 for(const path of Object.keys(baseline)) {
  const ast=ts.createSourceFile(path,source(path),ts.ScriptTarget.Latest,true);
  const visit=node=>{
   if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='uiText') {
    const key=node.arguments[0];assert.ok(ts.isStringLiteral(key));keys.add(key.text);
    assert.equal(uiText(key.text,undefined,adminSharedTextHy),adminSharedTextHy[key.text]);
   }
   ts.forEachChild(node,visit);
  };visit(ast);
 }
 assert.deepEqual([...keys].sort(),Object.keys(adminSharedTextHy).sort());
 for(const value of Object.values(adminSharedTextHy)){assert.equal(typeof value,'string');assert.doesNotMatch(value,/[<>]/);}
 // A code change cannot be concealed by the copy-only normalization.
 const path='web/task-privacy-view.mjs';
 assert.notEqual(canonical(source(path).replace('counts[k]>0','counts[k]>=0')),canonical(baseline[path].source));
});

async function modules(path) {
 const oldSource=approvedWording(baseline[path].source).replace(/from\s+(['"])(\.\/[^'"]+)\1/g,(_,quote,specifier)=>
  'from '+quote+new URL('../web/'+specifier.slice(2),import.meta.url).href+quote);
 return [await import('data:text/javascript;base64,'+Buffer.from(oldSource).toString('base64')),await import(new URL('../'+path,import.meta.url))];
}
test('membership, archive, privacy and erasure outputs preserve exact names, nullish values and escaping',async()=>{
 const [oldMembership,membership]=await modules('web/school-membership-status.js');
 for(const status of ['active','archived','ended','revoked','__proto__',undefined,null])assert.deepEqual(membership.schoolMembershipStatus(status),oldMembership.schoolMembershipStatus(status));
 const [oldClass,klass]=await modules('web/class-history.mjs');
 const rows=[{id:'<archived>',name:'<img onerror=x>',isActive:false,subjectProgramIds:['a']},{id:'active',name:'Անփոփոխ անուն',isActive:true,subjectProgramIds:['a']}];
 for(const options of [{},{programmeId:'a',includeArchived:true},{programmeId:'b',selectedId:'<archived>'}])assert.deepEqual(klass.analyticsClassOptions(rows,options),oldClass.analyticsClassOptions(rows,options));
 assert.equal(klass.analyticsClassOptionsMarkup(rows),oldClass.analyticsClassOptionsMarkup(rows));
 assert.equal(klass.classHistoryMarkup(rows,r=>`<p>${r.id}</p>`),oldClass.classHistoryMarkup(rows,r=>`<p>${r.id}</p>`));
 const [oldPrivacy,privacy]=await modules('web/task-privacy-view.mjs');
 for(const counts of [null,{},Object.fromEntries(['drafts','copies','deliveries','sources','privateFeedback','publishedFeedback','received','workDrafts','submissions','responseFiles','receivedFeedback','pendingFileRemoval'].map((key,index)=>[key,index+1])),{drafts:0,copies:-1,sources:'3',studentName:'PRIVATE',responseFiles:Infinity}])assert.deepEqual(privacy.taskPrivacyRows(counts),oldPrivacy.taskPrivacyRows(counts));
 for(const status of ['pending','processing','completed','cancelled',undefined])for(const execution_started_at of [undefined,'2026-10-30T12:00:00Z'])assert.deepEqual(privacy.erasurePresentation({status,execution_started_at}),oldPrivacy.erasurePresentation({status,execution_started_at}));
});
test('complete analytics rendering matches archived modules across all purposes and authored hostile labels',async()=>{
 const [old,current]=await modules('web/analytics-provenance.mjs');
 const rows=['practice','diagnostic','mastery_check','chapter_review','__proto__'].flatMap((mode,index)=>[0,1].map(n=>({mode,sessions:2,correct:0,answered:3,accuracy:n?null:0,passScore:n?null:80,masteryPassed:0,lastActivityAt:`2026-10-${10+index+n}`,contract:{mode,releaseId:n?'r2':'r',unitId:'u',blueprintId:'b'+n,policyBindingId:'p'+n,modelId:'m'+n,academicPolicyId:'a'+n,runtimeBuildId:'<script>private</script>'},context:{classId:'c',subjectProgramId:'p'},reportingGroups:[]})));
 const payload={scope:{history:true},options:{programmes:[{id:'p',label:'Անձեռնմխելի <անուն>'}],classes:[{id:'c',name:'<img onerror=x>'}],releases:[{id:'r',label:'R1',subjectProgramId:'p'}],units:[{id:'u',curriculumReleaseId:'r',label:'Սեփական գլուխ'}]},analytics:{evidenceGroups:rows}};
 const preserved=structuredClone(payload);
 for(const data of [{},{analytics:{evidenceGroups:[]}},payload]){const a={innerHTML:''},b={innerHTML:''};old.renderEvidenceGroups(a,data);current.renderEvidenceGroups(b,data);assert.equal(b.innerHTML,a.innerHTML);}
 assert.deepEqual(current.evidencePurposeGroups(rows),old.evidencePurposeGroups(rows));
 for(const entries of [[],[rows[0]],[rows[0],rows[0]],rows])assert.equal(current.evidenceSeparationMarkup(entries),old.evidenceSeparationMarkup(entries));
 for(const contract of [{},{releaseId:null,unitId:0,runtimeBuildId:'<script>x</script>'},rows[0].contract])assert.equal(current.contractMarkup(contract),old.contractMarkup(contract));
 assert.deepEqual(payload,preserved);
});
