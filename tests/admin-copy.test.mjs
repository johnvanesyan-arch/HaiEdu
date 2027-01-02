import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {adminTextHy} from '../web/admin-copy.hy.mjs';
import {runtimeHyText} from '../web/runtime-locale.hy.mjs';
import {copyParameters} from '../web/interface-locale.mjs';
const controllers=['admin.js','school-admin.js','school-teacher.js','school-results.mjs','school-pupils.mjs','admin-learning.mjs','admin-regions.mjs','region-report.mjs','admin-security.js','curriculum-transition.js'];
const source=file=>readFileSync(path.join(process.env.ADMIN_COPY_SOURCE_ROOT||'web',file),'utf8');
test('admin catalogue contains only flat plain-text copy with valid named slots',()=>{
 assert.ok(Object.keys(adminTextHy).length>0);assert.ok(Object.isFrozen(adminTextHy));
 for(const[key,text]of Object.entries(adminTextHy)){assert.match(key,/^admin\./);assert.equal(typeof text,'string');assert.doesNotMatch(text,/<\/?[A-Za-z][^>]*>/);copyParameters(text);}
});
test('controllers use literal catalogue keys and preserve scoped dictionary and parameter boundaries',()=>{
 const referenced=new Set();
 for(const file of controllers){const value=source(file),tree=ts.createSourceFile(file,value,ts.ScriptTarget.Latest,true);let scoped=0,raw=0;
  assert.match(value,/import\s*\{adminTextHy\}\s*from\s*['"]\.\/admin-copy\.hy\.mjs['"]/);
  function walk(node){
   if((ts.isStringLiteralLike(node)||[ts.SyntaxKind.TemplateHead,ts.SyntaxKind.TemplateMiddle,ts.SyntaxKind.TemplateTail].includes(node.kind))&&/[\u0531-\u058f]/.test(node.text))raw++;
   if(ts.isCallExpression(node)&&node.expression.getText(tree)==='uiText'){
    assert.ok(ts.isStringLiteral(node.arguments[0]),file+' literal key');const key=node.arguments[0].text;
    if(node.arguments.length===3){assert.equal(node.arguments[2].getText(tree),'adminTextHy');assert.ok(Object.hasOwn(adminTextHy,key),key);scoped++;referenced.add(key);
     const required=copyParameters(adminTextHy[key]),values=node.arguments[1];
     if(required.length){assert.ok(ts.isObjectLiteralExpression(values),key);assert.deepEqual(values.properties.map(p=>p.name.text).sort(),required);for(const p of values.properties)assert.ok(ts.isCallExpression(p.initializer)&&p.initializer.expression.getText(tree)==='String',key+' preserves template conversion');}
     else assert.equal(values.getText(tree),'undefined');
    }else assert.ok(Object.hasOwn(runtimeHyText,key),key);
   }ts.forEachChild(node,walk);
  }walk(tree);assert.equal(raw,0,file+' fixed Armenian text belongs to its dictionary');assert.ok(scoped>0,file+' scoped copy');
 }
 assert.deepEqual([...referenced].sort(),Object.keys(adminTextHy).sort(),'no detached or missing admin entries');
});
test('admin bulk copy stays outside the shared runtime catalogue',()=>{
 for(const key of Object.keys(adminTextHy))assert.equal(Object.hasOwn(runtimeHyText,key),false,key);
});
