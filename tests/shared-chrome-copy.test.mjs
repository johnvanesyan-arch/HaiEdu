import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roleFixture,roleSnapshot} from './fixtures/shared-chrome-role-harness.mjs';
import {uiText} from '../web/interface-locale.mjs';
const current=readFileSync('web/role-layout.js','utf8');
const baseline=JSON.parse(readFileSync('tests/fixtures/shared-chrome-baseline.json','utf8'));
test('whole role shell preserves frozen original wording, navigation and identity across every gate',()=>{
 assert.match(baseline.sourceSha256,/^[a-f0-9]{64}$/);
 for(const {options,snapshot}of baseline.cases)assert.deepEqual(roleSnapshot(roleFixture(current,options)),snapshot,JSON.stringify(options));
});
test('same shell refresh keeps a single navigation and delegates one logout event',()=>{
 const f=roleFixture(current,{page:'content'}),first=f.sidebar();
 f.gate.setAttribute('class',f.gate.className);f.flush();assert.equal(f.sidebar(),first);assert.equal(f.document.querySelectorAll('.hm-role-sidebar').length,1);
 let count=0;f.document.getElementById('signOutBtn').addEventListener('click',()=>count++);f.document.querySelector('.hm-sidebar-signout').dispatchEvent({type:'click'});assert.equal(count,1);
 assert.equal(f.document.querySelector('.hm-sidebar-signout').textContent,uiText('control.signOut'));
});
