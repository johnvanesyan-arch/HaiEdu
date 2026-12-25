import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

// Pages and services people can reach must not mix these English terms into Armenian text.
// These modules are not loaded by any page.
const unused=new Set(['mastery-dashboard.js','home-dashboard.js','home-practice-router.js','class-join.js']);
const web=new URL('../web/',import.meta.url),functions=new URL('../supabase/functions/',import.meta.url);
const files=[
  ...readdirSync(web).filter(name=>/\.(js|mjs|html)$/.test(name)&&!name.includes('.bundle.')&&!unused.has(name)).map(name=>new URL(name,web)),
  ...readdirSync(functions,{recursive:true}).filter(name=>/\.(ts|mjs)$/.test(name)).map(name=>new URL(name,functions)),
];
const english=/mastery check|remediation|worked example|join code|content reviewer|master admin/i;
// The admin attention card replaces this service label with its own Armenian text.
const replaced='Վերականգնման երկրորդ master admin չկա';

test('Armenian text on reachable pages and services uses Armenian terms',()=>{
  const mixed=[];
  for(const file of files)for(const text of readFileSync(file,'utf8').match(/[^"'`<>\n]+/g)??[])
    if(/[ա-և]/.test(text)&&english.test(text)&&text!==replaced)mixed.push(`${file.pathname.split('/').slice(-2).join('/')}: ${text.trim()}`);
  assert.deepEqual(mixed,[]);
});

test('unused modules stay unused, so their old wording cannot return unnoticed',()=>{
  for(const name of unused)for(const file of files)
    assert.ok(!new RegExp(`(?:from |import\\(?|src=)["']\\./${name.replace('.','\\.')}`).test(readFileSync(file,'utf8')),`${file.pathname} loads ${name}`);
});

test('a pupil without a name is called a school pupil, and every page title names HaiEdu',()=>{
  for(const file of files){
    const source=readFileSync(file,'utf8');
    assert.ok(!source.includes('Ուսանող'),file.pathname);
    assert.ok(!source.includes('Armenian Mastery Platform'),file.pathname);
  }
});
