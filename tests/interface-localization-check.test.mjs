import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,unlink} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {checkInterfaceCopyReferences,checkInterfaceLocalization,captureInterfaceCopyInventory,describeRawInterfaceLiterals,governedInterfaceFiles,scopedInterfaceCatalogues} from '../scripts/check-interface-localization.mjs';

const dictionary={save:'Պահպանել'},runtimeDictionary={save:'Պահպանել',hello:'Բարի գալուստ, {name}',teacher:'Ուսուցիչ'};
const html='<button data-ui-copy="save">Պահպանել</button><span data-ui-copy-exempt="technical">1</span>';
const javascript="import {uiText as copy} from './interface-locale.mjs'; export const greeting=copy('hello',{name:'learner'});";
const checks=source=>checkInterfaceCopyReferences(source,'web/fixture.js',{dictionary:runtimeDictionary});
const codes=result=>result.failures.map(f=>f.error);
async function fixture(t) {
  const root=await mkdtemp(path.join(os.tmpdir(),'haiedu-interface-copy-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(path.join(root,'web'));await writeFile(path.join(root,'web/page.html'),html);await writeFile(path.join(root,'web/fixture.js'),javascript);
  const options={root,dictionary,runtimeDictionary,governedFiles:['web/fixture.js']};
  options.inventory=await captureInterfaceCopyInventory(options);return options;
}
async function rejected(options,error) {
  await assert.rejects(checkInterfaceLocalization(options),failure=>failure.code==='interface_localization_check_failed'&&failure.failures.some(f=>f.error===error));
}

test('current bounded inventory pins all 30 pages, 124 exemptions and 106 finite runtime consumers',async()=>{
  const result=await checkInterfaceLocalization();
  assert.deepEqual([result.authoredPages,result.htmlReferences,result.explicitExceptions,result.governedModules],[30,1233,124,106]);
  assert.equal(governedInterfaceFiles.length,106);assert.equal(new Set(governedInterfaceFiles).size,106);
  assert.equal(Object.keys(scopedInterfaceCatalogues).length,100);
  assert.ok(result.javascriptReferences>268);
  const inventory=await readFile(new URL('../web/interface-copy-inventory.json',import.meta.url),'utf8');
  assert.doesNotMatch(inventory,/"(?:offset|line|position)"/);
});

test('direct named import aliases require literal existing keys and exact object parameter names',()=>{
  assert.deepEqual(checks(javascript).failures,[]);
  assert.deepEqual(checks(javascript).references,[{key:'hello',parameters:['name']}]);
  assert.ok(codes(checks(javascript.replace("'hello'","'missing'"))).includes('missing_runtime_key'));
  assert.ok(codes(checks(javascript.replace("'hello'",'chosenKey'))).includes('dynamic_copy_key'));
  assert.ok(codes(checks(javascript.replace("name:'learner'","count:1"))).includes('copy_parameter_mismatch'));
  assert.ok(codes(checks(javascript.replace("{name:'learner'}",'parameters'))).includes('dynamic_copy_parameters'));
  assert.ok(codes(checks(javascript.replace("{name:'learner'}",'{...parameters}'))).includes('dynamic_copy_parameter_name'));
  assert.ok(codes(checks(javascript.replace("{name:'learner'}","{name:'one',name:'two'}"))).includes('duplicate_copy_parameter'));
});

test('custom dictionary, namespace indirection and imported-name shadowing fail the declared boundary',()=>{
  assert.ok(codes(checks(javascript.replace("{name:'learner'}","{name:'learner'},custom"))).includes('custom_runtime_dictionary_forbidden'));
  assert.ok(codes(checks("import * as copy from './interface-locale.mjs'; copy.uiText('save');")).includes('unsupported_ui_text_import'));
  assert.ok(codes(checks("uiText('save');")).includes('ui_text_import_missing'));
  assert.ok(codes(checks("import {uiText as copy} from './interface-locale.mjs'; function f(copy){return copy('save');}")).includes('ui_text_binding_shadowed'));
});

test('known existing copy cannot return as a raw literal or HTML template fragment',()=>{
  assert.ok(codes(checks("const label='Պահպանել';")).includes('known_copy_literal_reintroduced'));
  assert.ok(codes(checks('const label=`<p>Պահպանել ${name}</p>`;')).includes('known_copy_literal_reintroduced'));
  assert.deepEqual(checks("const example='user supplied content';").failures,[]);
});

test('only the exact role-layout configs.label identity context is inventoried as an exception',()=>{
  const valid="import {uiText as copy} from './interface-locale.mjs'; const configs={teacher:{gate:'panel',label:'Ուսուցիչ',displayLabel:copy('teacher'),links:[]}};";
  const result=checkInterfaceCopyReferences(valid,'web/role-layout.js',{dictionary:runtimeDictionary});
  assert.deepEqual(result.failures,[]);assert.deepEqual(result.identities,[{config:'teacher',value:'Ուսուցիչ'}]);
  const assigned="import {uiText as copy} from './interface-locale.mjs'; configs.teacher={gate:'panel',label:'Ուսուցիչ',displayLabel:copy('teacher')};";
  assert.deepEqual(checkInterfaceCopyReferences(assigned,'web/role-layout.js',{dictionary:runtimeDictionary}).identities,[{config:'teacher',value:'Ուսուցիչ'}]);
  assert.ok(codes(checks(valid)).includes('known_copy_literal_reintroduced'));
  assert.ok(codes(checkInterfaceCopyReferences(valid.replace('configs=','other='),'web/role-layout.js',{dictionary:runtimeDictionary})).includes('known_copy_literal_reintroduced'));
});

test('a removed HTML marker and an unmarked newly added UI control both fail',async t=>{
  const options=await fixture(t),file=path.join(options.root,'web/page.html');
  await writeFile(file,html.replace(' data-ui-copy="save"',''));await rejected(options,'unmarked_text');
  await writeFile(file,html+'<button>Նոր գործողություն</button>');await rejected(options,'unmarked_text');
});

test('HTML key loss and fallback changes fail independently of reference counts',async t=>{
  const options=await fixture(t),file=path.join(options.root,'web/page.html');
  await writeFile(file,html.replace('data-ui-copy="save"','data-ui-copy="missing"'));await rejected(options,'missing_key');
  await writeFile(file,html.replace('Պահպանել','Փակել'));await rejected(options,'fallback_drift');
});

test('reviewed exception values/reasons and marker-to-exemption substitutions cannot hide UI',async t=>{
  const options=await fixture(t),file=path.join(options.root,'web/page.html');
  await writeFile(file,html.replace('>1<','>2<'));await rejected(options,'html_exception_inventory_drift');
  await writeFile(file,html.replace('exempt="technical"','exempt="runtime-data"'));await rejected(options,'html_exception_inventory_drift');
  await writeFile(file,html.replace('data-ui-copy="save"','data-ui-copy-exempt="technical"'));await rejected(options,'html_reference_inventory_drift');
});

test('per-file reference multiplicity is pinned even when each added copy key is valid',async t=>{
  const options=await fixture(t);await writeFile(path.join(options.root,'web/page.html'),html+'<button data-ui-copy="save">Պահպանել</button>');
  await rejected(options,'html_reference_inventory_drift');
});

test('new nested authored pages and deleted required pages need an explicit reviewed inventory change',async t=>{
  const options=await fixture(t);await mkdir(path.join(options.root,'web/new'));await writeFile(path.join(options.root,'web/new/page.html'),html);
  await rejected(options,'new_authored_page_requires_inventory');await rm(path.join(options.root,'web/new'),{recursive:true});
  await unlink(path.join(options.root,'web/page.html'));await rejected(options,'required_authored_page_missing');
});

test('runtime reference counts and governed-file membership stay independently pinned',async t=>{
  const options=await fixture(t),file=path.join(options.root,'web/fixture.js');
  await writeFile(file,javascript+"copy('save');");await rejected(options,'javascript_reference_inventory_drift');
  await writeFile(file,javascript.replace("name:'learner'","count:1"));await rejected(options,'copy_parameter_mismatch');
  await rejected({...options,governedFiles:[]},'governed_module_inventory_drift');
});

const scopedPath='web/learning-copy.hy.mjs';
const scopedCatalogues={
  [scopedPath]:{exportName:'learningTextHy',text:{'learning.greeting':'Բարի գալուստ, {name}','learning.save':'Պահպանել','learning.admin':'Master admin','learning.factor':'Authenticator {number}'}},
  'web/admin-copy.hy.mjs':{exportName:'adminTextHy',text:{'admin.save':'Պահպանել'}},
};
const scopedSource="import {uiText as copy} from './interface-locale.mjs'; import {learningTextHy as selected} from './learning-copy.hy.mjs'; export const greeting=copy('learning.greeting',{name:'learner'},selected);";
const scopedOptions={dictionary:runtimeDictionary,catalogues:scopedCatalogues};
const scopedChecks=(source,options={})=>checkInterfaceCopyReferences(source,'web/learning-player.mjs',{...scopedOptions,...options});

test('matching approved named scoped import accepts aliases without changing default runtime lookup',()=>{
  const result=scopedChecks(scopedSource);
  assert.deepEqual(result.failures,[]);
  assert.deepEqual(result.references,[{key:'learning.greeting',parameters:['name'],catalogue:scopedPath}]);
  assert.deepEqual(scopedChecks(scopedSource+"copy('save');").failures,[]);
  assert.ok(codes(scopedChecks(scopedSource.replace("'learning.greeting'","'save'"))).includes('missing_runtime_key'),'a scoped call never silently uses the default catalogue');
});

test('wrong scoped tables, non-import aliases, namespace/default imports and custom objects remain forbidden',()=>{
  for(const source of [
    scopedSource.replace("{learningTextHy as selected} from './learning-copy.hy.mjs'","{adminTextHy as selected} from './admin-copy.hy.mjs'"),
    scopedSource.replace('selected);','{});'),
    scopedSource.replace('selected);','holder);')+'const holder=selected;',
    scopedSource.replace('selected);','selected,another);'),
  ])assert.ok(codes(scopedChecks(source)).includes('custom_runtime_dictionary_forbidden'));
  for(const binding of ['* as selected','selected'])assert.ok(codes(scopedChecks(scopedSource.replace('{learningTextHy as selected}',binding))).includes('scoped_dictionary_import_forbidden'));
  const wrongExport=scopedSource.replace('learningTextHy as selected','adminTextHy as selected');
  assert.ok(codes(scopedChecks(wrongExport)).includes('scoped_dictionary_import_forbidden'));
  assert.ok(codes(scopedChecks(scopedSource.replace("'./interface-locale.mjs'","'./unreviewed-interface-locale.mjs'"))).includes('unsupported_ui_text_import'));
  assert.ok(codes(checkInterfaceCopyReferences(scopedSource,'web/admin.js',scopedOptions)).includes('scoped_dictionary_import_forbidden'),'a valid table is still forbidden in another consumer');
});

test('scoped calls check their own keys and exact parameters and reject shadowed imported bindings',()=>{
  assert.ok(codes(scopedChecks(scopedSource.replace("'learning.greeting'","'learning.missing'"))).includes('missing_runtime_key'));
  assert.ok(codes(scopedChecks(scopedSource.replace("name:'learner'",'count:2'))).includes('copy_parameter_mismatch'));
  assert.ok(codes(scopedChecks(scopedSource.replace("{name:'learner'}",'parameters'))).includes('dynamic_copy_parameters'));
  assert.ok(codes(scopedChecks(scopedSource+"function f(selected){return copy('learning.save',undefined,selected);}")).includes('ui_text_binding_shadowed'));
  assert.ok(codes(scopedChecks(scopedSource+"function f({selected}){return copy('learning.save',undefined,selected);}")).includes('ui_text_binding_shadowed'));
});

test('new unexplained Armenian literals fail even when they are not in any known dictionary',()=>{
  assert.ok(codes(scopedChecks(scopedSource+"const unrelated='Նոր հրահանգ';")).includes('raw_armenian_literal_not_reviewed'));
  assert.ok(codes(scopedChecks(scopedSource+'const html=`<p>Նոր հրահանգ ${name}</p>`;')).includes('raw_armenian_literal_not_reviewed'));
});

test('existing scoped English UI words cannot return as literals while opaque codes remain unchanged',()=>{
  assert.ok(codes(scopedChecks(scopedSource+"const label='Master admin';")).includes('known_copy_literal_reintroduced'));
  assert.ok(codes(scopedChecks(scopedSource+'const label=`Authenticator ${number}`;')).includes('known_copy_literal_reintroduced'));
  assert.deepEqual(scopedChecks(scopedSource+"const code='MASTER_ADMIN';const format='PDF';const opaque='authenticator_setup';").failures,[]);
});

test('reviewed raw exceptions bind exact literal, AST context, reason and multiplicity without offsets',()=>{
  const source=scopedSource+"function renderStimulus(){return 'Հեղինակային բնագիր';}";
  const rawExceptions=describeRawInterfaceLiterals(source,'web/learning-player.mjs').map(record=>({...record,reason:'Unchanged authored stimulus, not interface copy.',count:1}));
  assert.equal(rawExceptions.length,1);assert.deepEqual(scopedChecks(source,{rawExceptions}).failures,[]);
  assert.doesNotMatch(JSON.stringify(rawExceptions),/"(?:line|offset|position)"/);
  assert.ok(codes(scopedChecks(source.replace('բնագիր','նյութ'),{rawExceptions})).includes('raw_armenian_literal_not_reviewed'));
  assert.ok(codes(scopedChecks(source.replace('renderStimulus','renderUi'),{rawExceptions})).includes('raw_exception_inventory_drift'));
  assert.ok(codes(scopedChecks(source,{rawExceptions:rawExceptions.map(record=>({...record,count:2}))})).includes('raw_exception_inventory_drift'));
  assert.ok(codes(scopedChecks(source,{rawExceptions:rawExceptions.map(record=>({...record,reason:''}))})).includes('raw_exception_definition_invalid'));
  assert.ok(codes(scopedChecks(source+"const extra='Հեղինակային բնագիր';",{rawExceptions})).includes('raw_armenian_literal_not_reviewed'));
});

test('capture requires reviewed scoped exceptions and the checked inventory detects new valid scoped references',async t=>{
  const options=await fixture(t),filename='web/fixture.js';
  Object.assign(options,{catalogues:scopedCatalogues,scopedFiles:{[filename]:scopedPath}});
  await writeFile(path.join(options.root,filename),scopedSource);
  options.inventory=await captureInterfaceCopyInventory(options);
  assert.equal((await checkInterfaceLocalization(options)).governedModules,1);
  await writeFile(path.join(options.root,filename),scopedSource+"copy('learning.save',undefined,selected);");
  await rejected(options,'javascript_reference_inventory_drift');
  await writeFile(path.join(options.root,filename),scopedSource+"const authored='Հեղինակային բնագիր';");
  await assert.rejects(captureInterfaceCopyInventory(options),error=>error.failures.some(f=>f.error==='raw_armenian_literal_not_reviewed'));
});
