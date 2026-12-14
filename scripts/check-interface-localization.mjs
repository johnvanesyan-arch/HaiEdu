import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {hyText,scopedHyCatalogues} from '../web/locale.hy.mjs';
import {runtimeHyText} from '../web/runtime-locale.hy.mjs';
import {copyParameters,uiText} from '../web/interface-locale.mjs';
import {ownErrorLabel} from '../web/interface-errors.hy.mjs';
import {compileInterfaceHtml} from './interface-localization-html.mjs';

export const commonInterfaceFiles=Object.freeze(['web/ux.js','web/role-layout.js','web/student-shell.js','web/student-courses.js','web/multi-subject-home.js','web/home-class.js']);
const scopedGroups={
  'web/national-copy.hy.mjs':['national.mjs'],
  'web/ai-assistance-copy.hy.mjs':['ai-assistance.mjs'],
  'web/interventions-copy.hy.mjs':['interventions.mjs','assignment-diagnostic.mjs'],
  'web/advanced-analytics-copy.hy.mjs':['advanced-analytics.mjs'],
  'web/learner-profile-copy.hy.mjs':['learner-profile.mjs'],
  'web/beta-copy.hy.mjs':['institutional-beta.mjs'],
  'web/year-continuity-copy.hy.mjs':['year-continuity.mjs'],
  'web/year-workspace-copy.hy.mjs':['year-workspace.mjs'],
  'web/year-claims-copy.hy.mjs':['year-claims.mjs'],
  'web/year-admin-copy.hy.mjs':['year-admin.mjs'],
  'web/learning-copy.hy.mjs':['learning-player.mjs','assessment-reporting.mjs','practice-selection.mjs','remediation-request.mjs','answer-response-recovery.mjs','typed-fields-ui.mjs','exact-number-ui.mjs','arrangement-ui.mjs','learning-stimulus.mjs','learning-audio.mjs','assessed-audio.mjs','learning-task-set.mjs'],
  'web/learning-pages-copy.hy.mjs':['app.js','practice.js','diagnostic.js','mastery.js','progress.js','physics-7.js','assessment.js'],
  'web/admin-copy.hy.mjs':['admin.js','school-admin.js','school-teacher.js','admin-security.js','curriculum-transition.js'],
  'web/admin-shared-copy.hy.mjs':['account-signout.mjs','school-membership-status.js','class-history.mjs','task-privacy-view.mjs','school-analytics-view.mjs','analytics-provenance.mjs'],
  'web/learner-workspace-copy.hy.mjs':['course-page.js','student-course-presentation.mjs','student-home-model.mjs','baseline-recognition-presentation.mjs','curriculum-work.mjs','student-history.mjs','written-work.mjs','unit-guides.mjs','student-work-hub.mjs','student-work-list.mjs','student-teacher-tasks.mjs','assignment-activity.mjs','resource-learner-view.mjs','session-watchdog.js','remediation.js','resource-assignments.mjs','writing-assignments.mjs','supplementary-resources.mjs'],
  'web/access-copy.hy.mjs':['account-access.js','auth-feedback.mjs','auth-challenge.mjs'],
  'web/join-copy.hy.mjs':['join.js','class-join.js'],
  'web/privacy-copy.hy.mjs':['privacy.js'],
  'web/teacher-home-copy.hy.mjs':['teacher.js','teacher-class-workspace.mjs','teacher-today.mjs','teacher-library-workspace.mjs'],
  'web/teacher-review-copy.hy.mjs':['teacher-review.mjs','teacher-skill-evidence.mjs','teacher-feedback.mjs','teacher-task-review.mjs'],
  'web/teacher-tasks-copy.hy.mjs':['teacher-assignment-workspace.mjs','teacher-material-choice.mjs','teacher-sent-work.mjs','teacher-task-draft-workspace.mjs','teacher-task-editor.mjs','teacher-task-send.mjs','teacher-task-text.mjs'],
  'web/teacher-preview-copy.hy.mjs':['teacher-workspace-preview.mjs'],
  'web/content-editor-copy.hy.mjs':['content.js','arrangement-editor.mjs','exact-number-editor.mjs','typed-fields-editor.mjs'],
  'web/content-guides-copy.hy.mjs':['content-guides.js'],
  'web/content-review-copy.hy.mjs':['content-curriculum-map.js','content-curriculum.js','content-evidence-page.js','content-home.js','content-list-navigation.mjs','content-material-mfa.mjs','content-materials.js','content-misconceptions.js','content-review-workflow.js','content-review.js','content-workspace.js'],
  'web/dashboard-copy.hy.mjs':['home-dashboard.js','mastery-dashboard.js','home-practice-router.js','materials-page.js'],
  'web/service-feedback-copy.hy.mjs':['config.js','rate-budget-feedback.mjs','archive-browser.mjs'],
};
export const scopedInterfaceCatalogues=Object.freeze(Object.fromEntries(Object.entries(scopedGroups).flatMap(([catalogue,files])=>files.map(file=>['web/'+file,catalogue]))));
export const governedInterfaceFiles=Object.freeze([...commonInterfaceFiles,...Object.keys(scopedInterfaceCatalogues)]);
if(governedInterfaceFiles.length!==110||new Set(governedInterfaceFiles).size!==110)throw Error('interface_copy_governed_scope_invalid');
const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const plainName=node=>ts.isIdentifier(node)||ts.isStringLiteralLike(node)?node.text:null;
const digest=value=>createHash('sha256').update(value).digest('hex');
const ordered=values=>[...values].sort((a,b)=>{const x=JSON.stringify(a),y=JSON.stringify(b);return x<y?-1:x>y?1:0;});
function multiset(values) {
  const counts=new Map();for(const value of values){const key=JSON.stringify(value);counts.set(key,{...value,count:(counts.get(key)?.count??0)+1});}
  return ordered(counts.values());
}
export function summarizeInterfaceHtml(source,{filename,dictionary=hyText}={}) {
  const compiled=compileInterfaceHtml(source,{filename,dictionary});
  return {
    references:multiset(compiled.references.map(r=>({key:r.key,kind:r.kind,attribute:r.attribute??null}))),
    exceptions:multiset(compiled.inventory.exceptions.map(r=>({tag:r.tag,id:r.id,kind:r.kind,attribute:r.attribute??null,fallback:r.fallback,reason:r.reason}))),
  };
}
function identityContext(node,file,filename,names) {
  if(path.posix.basename(filename)!=='role-layout.js'||!ts.isPropertyAssignment(node.parent)||plainName(node.parent.name)!=='label'||node.parent.initializer!==node)return null;
  const object=node.parent.parent;if(!ts.isObjectLiteralExpression(object))return null;
  const gate=object.properties.find(p=>ts.isPropertyAssignment(p)&&plainName(p.name)==='gate');
  const display=object.properties.find(p=>ts.isPropertyAssignment(p)&&plainName(p.name)==='displayLabel');
  if(!gate||!ts.isStringLiteralLike(gate.initializer)||!display||!ts.isCallExpression(display.initializer)||!ts.isIdentifier(display.initializer.expression)||!names.has(display.initializer.expression.text))return null;
  const owner=object.parent;
  if(ts.isPropertyAssignment(owner)&&ts.isObjectLiteralExpression(owner.parent)&&ts.isVariableDeclaration(owner.parent.parent)&&ts.isIdentifier(owner.parent.parent.name)&&owner.parent.parent.name.text==='configs')return plainName(owner.name);
  if(ts.isBinaryExpression(owner)&&owner.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(owner.left)&&ts.isIdentifier(owner.left.expression)&&owner.left.expression.text==='configs')return owner.left.name.text;
  return null;
}
const literalNode=node=>ts.isStringLiteralLike(node)||ts.isTemplateHead(node)||ts.isTemplateMiddle(node)||ts.isTemplateTail(node);
function rawLiteralRecord(node,file) {
  let owner=null,context=null;
  for(let parent=node.parent;parent&&parent!==file;parent=parent.parent) {
    if(ts.isFunctionDeclaration(parent)&&parent.name){owner=parent;context='function:'+parent.name.text;break;}
    if((ts.isArrowFunction(parent)||ts.isFunctionExpression(parent))&&ts.isVariableDeclaration(parent.parent)&&ts.isIdentifier(parent.parent.name)){owner=parent;context='function:'+parent.parent.name.text;break;}
  }
  if(!owner)for(let parent=node.parent;parent&&parent!==file;parent=parent.parent) {
    if(ts.isVariableDeclaration(parent)&&ts.isIdentifier(parent.name)){owner=parent;context='variable:'+parent.name.text;break;}
  }
  const parent=node.parent??node;
  return {value:node.text,kind:ts.SyntaxKind[node.kind],context:context??'statement:'+ts.SyntaxKind[parent.kind],contextSha256:digest((owner??parent).getText(file)),parentSha256:digest(parent.getText(file))};
}
const rawKey=entry=>JSON.stringify([entry.value,entry.kind,entry.context,entry.contextSha256,entry.parentSha256]);
const canonicalException=entry=>({value:entry.value,kind:entry.kind,context:entry.context,contextSha256:entry.contextSha256,parentSha256:entry.parentSha256,reason:entry.reason,count:entry.count});
function boundNames(name) {
  if(ts.isIdentifier(name))return [name.text];
  if(ts.isObjectBindingPattern(name)||ts.isArrayBindingPattern(name))return name.elements.flatMap(element=>ts.isBindingElement(element)?boundNames(element.name):[]);
  return [];
}
// Describes candidates only. A caller must explicitly review each reason/count;
// this helper never grants an exception or updates the checked inventory.
export function describeRawInterfaceLiterals(source,filename) {
  const file=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),records=[];
  function visit(node){if(literalNode(node)&&/[\u0531-\u0587]/u.test(node.text))records.push(rawLiteralRecord(node,file));ts.forEachChild(node,visit);}
  visit(file);return records;
}
// Bounded AST gate: direct named uiText imports in the declared modules only.
// It does not infer arbitrary wrappers, runtime expression types or all UI strings.
export function checkInterfaceCopyReferences(source,filename,{dictionary=runtimeHyText,knownStrings,catalogues=scopedHyCatalogues,scopedFiles=scopedInterfaceCatalogues,rawExceptions=[]}={}) {
  const file=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),names=new Set(),tableImports=new Map(),references=[],identities=[],failures=[],rawArmenianExceptions=[];
  const approvedPath=Object.hasOwn(scopedFiles,filename)?scopedFiles[filename]:null,strictArmenian=approvedPath!==null;
  const issue=(node,error,details={})=>failures.push({filename,line:file.getLineAndCharacterOfPosition(node.getStart(file)).line+1,error,...details});
  for(const diagnostic of file.parseDiagnostics)failures.push({filename,error:'javascript_parse_error',position:diagnostic.start});
  for(const statement of file.statements) {
    if(!ts.isImportDeclaration(statement)||!ts.isStringLiteral(statement.moduleSpecifier))continue;
    const specifier=statement.moduleSpecifier.text;
    const modulePath=specifier.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(filename),specifier)):null;
    const clause=statement.importClause,bindings=clause?.namedBindings;
    if(modulePath!=='web/interface-locale.mjs'&&bindings&&ts.isNamedImports(bindings)&&bindings.elements.some(entry=>(entry.propertyName??entry.name).text==='uiText'))issue(statement,'unsupported_ui_text_import');
    if(modulePath==='web/interface-locale.mjs') {
      if(clause?.name||!bindings||!ts.isNamedImports(bindings)){issue(statement,'unsupported_ui_text_import');continue;}
      for(const entry of bindings.elements)if((entry.propertyName??entry.name).text==='uiText')names.add(entry.name.text);
    }
    if(modulePath&&Object.hasOwn(catalogues,modulePath)) {
      if(modulePath!==approvedPath||clause?.name||!bindings||!ts.isNamedImports(bindings)){issue(statement,'scoped_dictionary_import_forbidden');continue;}
      for(const entry of bindings.elements) {
        if((entry.propertyName??entry.name).text!==catalogues[modulePath].exportName)issue(entry,'scoped_dictionary_import_forbidden');
        else tableImports.set(entry.name.text,{path:modulePath,text:catalogues[modulePath].text});
      }
    }
  }
  const exceptionMap=new Map();
  for(const entry of rawExceptions) {
    if(!entry||typeof entry.value!=='string'||typeof entry.kind!=='string'||typeof entry.context!=='string'||!(/^[a-f0-9]{64}$/).test(entry.contextSha256)||!(/^[a-f0-9]{64}$/).test(entry.parentSha256)||typeof entry.reason!=='string'||!entry.reason.trim()||!Number.isSafeInteger(entry.count)||entry.count<1||exceptionMap.has(rawKey(entry)))failures.push({filename,error:'raw_exception_definition_invalid'});
    else exceptionMap.set(rawKey(entry),entry);
  }
  const known=knownStrings?[...knownStrings]:[];
  if(!knownStrings)for(const key of Object.keys(dictionary)) {
    const pattern=ownErrorLabel(dictionary,key);if(pattern===undefined)continue;
    try{if(copyParameters(pattern).length===0)known.push(uiText(key,undefined,dictionary));}
    catch{failures.push({filename,error:'runtime_catalogue_template_invalid',key});}
  }
  const scopedEnglish=[];
  const scopedText=approvedPath&&Object.hasOwn(catalogues,approvedPath)?catalogues[approvedPath].text:null;
  if(scopedText)for(const key of Object.keys(scopedText)) {
    const pattern=ownErrorLabel(scopedText,key);if(pattern===undefined)continue;
    try {
      const parameters=Object.fromEntries(copyParameters(pattern).map(name=>[name,'\0']));
      // Only existing fixed English words/fragments from this approved table.
      // Opaque codes, international all-capital abbreviations and punctuation
      // are not a general English-language prohibition.
      for(const fragment of uiText(key,parameters,scopedText).split('\0'))if(/[a-z]{2}/.test(fragment)&&!/[\u0531-\u0587]/u.test(fragment))scopedEnglish.push(fragment);
    }catch{failures.push({filename,error:'scoped_catalogue_template_invalid',key});}
  }
  function visit(node) {
    if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&(names.has(node.expression.text)||node.expression.text==='uiText')) {
      if(!names.has(node.expression.text))issue(node,'ui_text_import_missing');
      let selected=dictionary,catalogue=null;
      if(node.arguments.length>2) {
        const table=node.arguments[2],binding=ts.isIdentifier(table)?tableImports.get(table.text):null;
        if(node.arguments.length!==3||!binding||binding.path!==approvedPath)issue(node,'custom_runtime_dictionary_forbidden');
        else {selected=binding.text;catalogue=binding.path;}
      }
      const keyNode=node.arguments[0],key=keyNode&&ts.isStringLiteralLike(keyNode)?keyNode.text:null;
      if(key===null)issue(node,'dynamic_copy_key');
      else {
        const pattern=ownErrorLabel(selected,key);let required=[];
        if(pattern===undefined)issue(node,'missing_runtime_key',{key});
        else {try{required=copyParameters(pattern);}catch{issue(node,'invalid_runtime_template',{key});}}
        let actual=[];const params=node.arguments[1];
        if(params&&!(ts.isIdentifier(params)&&params.text==='undefined')) {
          if(!ts.isObjectLiteralExpression(params))issue(params,'dynamic_copy_parameters',{key});
          else for(const property of params.properties) {
            if(ts.isShorthandPropertyAssignment(property))actual.push(property.name.text);
            else if(ts.isPropertyAssignment(property)&&plainName(property.name)!==null)actual.push(plainName(property.name));
            else issue(property,'dynamic_copy_parameter_name',{key});
          }
        }
        if(actual.length!==new Set(actual).size)issue(node,'duplicate_copy_parameter',{key});
        actual.sort();
        if(JSON.stringify(actual)!==JSON.stringify(required))issue(node,'copy_parameter_mismatch',{key,required,actual});
        references.push({key,parameters:actual,...(catalogue?{catalogue}:{})});
      }
    }
    if(ts.isVariableDeclaration(node)||ts.isParameter(node))for(const name of boundNames(node.name)) {
      if(names.has(name)||tableImports.has(name))issue(node,'ui_text_binding_shadowed');
    }
    if((ts.isFunctionDeclaration(node)||ts.isClassDeclaration(node))&&node.name&&(names.has(node.name.text)||tableImports.has(node.name.text)))issue(node,'ui_text_binding_shadowed');
    if(literalNode(node)) {
      let reviewedRaw=false;
      if(strictArmenian&&/[\u0531-\u0587]/u.test(node.text)) {
        const record=rawLiteralRecord(node,file),reviewed=exceptionMap.get(rawKey(record));
        if(reviewed){rawArmenianExceptions.push({...record,reason:reviewed.reason});reviewedRaw=true;}
        else issue(node,'raw_armenian_literal_not_reviewed',{value:record.value,context:record.context});
      }
      const hits=(strictArmenian?scopedEnglish:known).filter(text=>text&&node.text.includes(text));
      if(hits.length&&!reviewedRaw) {
        const config=identityContext(node,file,filename,names);
        if(config!==null)identities.push({config,value:node.text});
        else issue(node,'known_copy_literal_reintroduced',{copy:hits[0]});
      }
    }
    ts.forEachChild(node,visit);
  }
  visit(file);
  if(strictArmenian&&JSON.stringify(multiset(rawArmenianExceptions))!==JSON.stringify(ordered(rawExceptions.map(canonicalException))))failures.push({filename,error:'raw_exception_inventory_drift'});
  return {references,identities,failures,strictArmenian,rawArmenianExceptions};
}
const jsSummary=result=>({references:multiset(result.references),legacyIdentities:multiset(result.identities),...(result.strictArmenian?{rawArmenianExceptions:multiset(result.rawArmenianExceptions)}:{})});
async function htmlFiles(root) {return (await readdir(path.join(root,'web'),{recursive:true})).filter(name=>name.endsWith('.html')).map(name=>'web/'+name.split(path.sep).join('/')).sort();}

// Explicit capture helper for reviewed inventory authoring and isolated tests.
// The CLI has no --update mode: a passing check never blesses new exceptions.
export async function captureInterfaceCopyInventory({root=projectRoot,dictionary=hyText,runtimeDictionary=runtimeHyText,governedFiles=governedInterfaceFiles,catalogues=scopedHyCatalogues,scopedFiles=scopedInterfaceCatalogues,reviewedRawExceptions={}}={}) {
  const pages={},javascript={};
  for(const filename of await htmlFiles(root))pages[filename]=summarizeInterfaceHtml(await readFile(path.join(root,filename),'utf8'),{filename,dictionary});
  for(const filename of governedFiles){const result=checkInterfaceCopyReferences(await readFile(path.join(root,filename),'utf8'),filename,{dictionary:runtimeDictionary,catalogues,scopedFiles,rawExceptions:reviewedRawExceptions[filename]??[]});if(result.failures.length)throw Object.assign(Error('interface_localization_capture_invalid'),{failures:result.failures});javascript[filename]=jsSummary(result);}
  return {schemaVersion:1,scope:'Reviewed authored HTML and declared direct-uiText consumers only; not whole-platform translation coverage',pages,javascript};
}
export async function checkInterfaceLocalization({root=projectRoot,dictionary=hyText,runtimeDictionary=runtimeHyText,inventoryPath='web/interface-copy-inventory.json',inventory,governedFiles=governedInterfaceFiles,catalogues=scopedHyCatalogues,scopedFiles=scopedInterfaceCatalogues}={}) {
  const expected=inventory??JSON.parse(await readFile(path.resolve(root,inventoryPath),'utf8')),failures=[];
  if(expected?.schemaVersion!==1||!expected.pages||!expected.javascript)throw Error('interface_copy_inventory_invalid');
  const actualPages=await htmlFiles(root),requiredPages=Object.keys(expected.pages).sort();
  for(const filename of actualPages)if(!Object.hasOwn(expected.pages,filename))failures.push({filename,error:'new_authored_page_requires_inventory'});
  for(const filename of requiredPages)if(!actualPages.includes(filename))failures.push({filename,error:'required_authored_page_missing'});
  let references=0,exceptions=0;
  for(const filename of actualPages) {
    let actual;
    try{actual=summarizeInterfaceHtml(await readFile(path.join(root,filename),'utf8'),{filename,dictionary});}
    catch(error){failures.push(...(error.failures??[{filename,error:'html_inventory_parse_failed',message:error.message}]));continue;}
    references+=actual.references.reduce((n,r)=>n+r.count,0);exceptions+=actual.exceptions.reduce((n,r)=>n+r.count,0);
    if(!Object.hasOwn(expected.pages,filename))continue;
    if(JSON.stringify(actual.references)!==JSON.stringify(expected.pages[filename].references))failures.push({filename,error:'html_reference_inventory_drift'});
    if(JSON.stringify(actual.exceptions)!==JSON.stringify(expected.pages[filename].exceptions))failures.push({filename,error:'html_exception_inventory_drift'});
  }
  const requiredJs=Object.keys(expected.javascript).sort();
  if(JSON.stringify([...governedFiles].sort())!==JSON.stringify(requiredJs))failures.push({error:'governed_module_inventory_drift'});
  let javascriptReferences=0;
  for(const filename of governedFiles) {
    let source;try{source=await readFile(path.join(root,filename),'utf8');}catch{failures.push({filename,error:'governed_module_missing'});continue;}
    const actual=checkInterfaceCopyReferences(source,filename,{dictionary:runtimeDictionary,catalogues,scopedFiles,rawExceptions:expected.javascript[filename]?.rawArmenianExceptions??[]});failures.push(...actual.failures);javascriptReferences+=actual.references.length;
    if(JSON.stringify(jsSummary(actual))!==JSON.stringify(expected.javascript[filename]))failures.push({filename,error:'javascript_reference_inventory_drift'});
  }
  if(failures.length)throw Object.assign(Error('interface_localization_check_failed: '+failures.map(f=>(f.filename??'<inventory>')+':'+f.error).join(', ')),{code:'interface_localization_check_failed',failures});
  return {authoredPages:actualPages.length,htmlReferences:references,explicitExceptions:exceptions,governedModules:governedFiles.length,javascriptReferences,scope:expected.scope};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(process.argv.length!==2)throw Error('Usage: node scripts/check-interface-localization.mjs');
  console.log('Bounded interface localization check passes: '+JSON.stringify(await checkInterfaceLocalization()));
}
