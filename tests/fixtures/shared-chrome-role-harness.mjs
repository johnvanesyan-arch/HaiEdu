import assert from 'node:assert/strict';
import ts from 'typescript';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as rateFeedbackBindings from '../../web/rate-budget-feedback.mjs';
import {uiText} from '../../web/interface-locale.mjs';
import {escapeHtml as esc} from '../../web/text-safety.mjs';

// Reuse the existing observer regression's DOM semantics without importing its
// test registrations. Both revisions execute the complete role module.
const fixtureSource=readFileSync(new URL('../role-layout-observer.test.mjs',import.meta.url),'utf8');
const tree=ts.createSourceFile('role-layout-observer.test.mjs',fixtureSource,ts.ScriptTarget.Latest,true);
const names=['schoolViews','platformViews','workspaceGates'];
const constants=tree.statements.filter(n=>ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>names.includes(d.name.getText(tree)))).map(n=>n.getText(tree)).join('\n');
const declaration=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='fixture');
if(!declaration)throw Error('role_fixture_missing');
const create=new Function('assert','vm','source','rateFeedbackBindings','uiText','esc',constants+'\n'+declaration.getText(tree)+'\nreturn fixture;');
const focus=readFileSync(new URL('../../web/navigation-focus.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
export const rolePages=['teacher','school','schoolTeacher','platformSchools','platform','platformSecurity','content','contentReview','contentBank','contentItem','contentCurriculum','contentEvidence','contentGuides','contentMaterials','curriculumTransition'];
export function roleFixture(moduleSource,options){
 const script=focus+'\n'+moduleSource.replace(/^import .*;\n/gm,'');
 const fixture=create(assert,vm,script,rateFeedbackBindings,uiText,esc)(options);const signOut=fixture.document.getElementById('signOutBtn');if(signOut&&!signOut.click)signOut.click=()=>signOut.dispatchEvent({type:'click'});fixture.start();fixture.flush();return fixture;
}
export function roleSnapshot(f){
 const one=s=>f.document.querySelector(s);
 const text=e=>e?{text:e.textContent,aria:e.getAttribute('aria-label'),html:e.html??null}:null;
 return {workspace:f.sidebar()?.dataset.workspace??null,
  links:f.links().map(e=>({text:e.textContent,href:e.getAttribute('href'),current:e.getAttribute('aria-current')})),
  brand:text(one('.hm-role-brand')),caption:text(one('.hm-workspace-label')),chip:text(one('.hm-role-chip')),
  breadcrumb:one('.hm-role-breadcrumb')?{identity:one('.hm-role-breadcrumb').dataset.current,labels:one('.hm-role-breadcrumb').querySelectorAll('li').map(e=>e.textContent||e.querySelector('a')?.textContent)}:null,
  loading:text(one('.hm-workspace-loading'))};
}
