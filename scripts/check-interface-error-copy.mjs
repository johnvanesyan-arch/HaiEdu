import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import {errorTextHy,ownErrorLabel} from '../web/interface-errors.hy.mjs';

// A bounded key-completeness gate for the shared error catalogue. This does not
// claim that every interface string, terminology choice or email is localized.
export function checkErrorCopyReferences(source, filename, dictionary=errorTextHy) {
  const file=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),names=new Set(),problems=[];
  for(const statement of file.statements) {
    if(!ts.isImportDeclaration(statement)||!statement.moduleSpecifier.text?.endsWith('interface-errors.hy.mjs'))continue;
    const imports=statement.importClause?.namedBindings;
    if(imports&&ts.isNamedImports(imports))for(const entry of imports.elements)if((entry.propertyName??entry.name).text==='errorTextHy')names.add(entry.name.text);
  }
  function visit(node) {
    if(ts.isPropertyAccessExpression(node)&&ts.isIdentifier(node.expression)&&names.has(node.expression.text)) {
      if(ownErrorLabel(dictionary,node.name.text)===undefined)problems.push(filename+': missing error-copy key '+node.name.text);
    }
    if(ts.isElementAccessExpression(node)&&ts.isIdentifier(node.expression)&&names.has(node.expression.text)) {
      const key=node.argumentExpression;
      if(!key||!ts.isStringLiteralLike(key))problems.push(filename+': dynamic error-copy key requires explicit mapping');
      else if(ownErrorLabel(dictionary,key.text)===undefined)problems.push(filename+': missing error-copy key '+key.text);
    }
    ts.forEachChild(node,visit);
  }
  visit(file);return problems;
}
export async function checkInterfaceErrorCopy(root=fileURLToPath(new URL('../',import.meta.url))) {
  const failures=[];
  for(const[key,value]of Object.entries(errorTextHy))if(typeof value!=='string'||!/[\u0531-\u0587]/u.test(value))failures.push('Missing Armenian copy: '+key);
  let modules=0,consumers=0;
  for(const name of await readdir(path.join(root,'web'),{recursive:true})) {
    if(!/\.(?:js|mjs)$/.test(name)||name.includes('.bundle.'))continue;
    const source=await readFile(path.join(root,'web',name),'utf8');modules++;
    if(source.includes('interface-errors.hy.mjs'))consumers++;
    failures.push(...checkErrorCopyReferences(source,'web/'+name));
  }
  if(failures.length)throw Error(failures.join('\n'));
  return {catalogueKeys:Object.keys(errorTextHy).length,authoredModules:modules,consumers};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 const result=await checkInterfaceErrorCopy();process.stdout.write('Shared Armenian error-copy keys pass: '+JSON.stringify(result)+'\n');
}
