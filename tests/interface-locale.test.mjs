import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {uiText,copyParameters} from '../web/interface-locale.mjs';
import {hyText} from '../web/locale.hy.mjs';
import {errorTextHy} from '../web/interface-errors.hy.mjs';
import {escapeHtml} from '../web/text-safety.mjs';

test('locale is immutable, has own entries and retains the existing error catalogue',()=>{
  assert.equal(Object.isFrozen(hyText),true);
  for(const [key,text] of Object.entries(errorTextHy))assert.equal(uiText('error.'+key),text);
  assert.equal(uiText('control.signOut'),'Դուրս գալ');
  for(const key of ['constructor','toString','__proto__','missing',null,{}])assert.throws(()=>uiText(key),e=>e.code==='interface_copy_missing');
});

test('templates require exact scalar parameters without evaluating getters or coercing objects',()=>{
  let touched=0;
  const dictionary=Object.defineProperty({'greeting':'Բարև, {name}։ {count} / {count}'},'getter',{get(){touched++;return 'անվտանգ չէ';}});
  assert.equal(uiText('greeting',{name:'Սովորող',count:2},dictionary),'Բարև, Սովորող։ 2 / 2');
  for(const params of [{name:'A'},{name:'A',count:2,extra:'private'},null,[],{name:'A',count:Infinity},{name:{toString(){touched++;return 'private';}},count:2},Object.defineProperty({count:2},'name',{get(){touched++;return 'private';},enumerable:true})]) {
    assert.throws(()=>uiText('greeting',params,dictionary),e=>e.code==='interface_copy_parameters_invalid');
  }
  assert.throws(()=>uiText('getter',undefined,dictionary),e=>e.code==='interface_copy_missing');
  assert.equal(touched,0);
  const foreign=vm.runInNewContext('({name:"Սովորող",count:2})');
  assert.equal(uiText('greeting',foreign,dictionary),'Բարև, Սովորող։ 2 / 2');
});

test('parameter data stays exact and HTML sinks escape once at their existing boundary',()=>{
  const value='<img src=x onerror="private()"> mastery Failed to fetch {name}';
  const text=uiText('label',{value},{label:'Տվյալ՝ {value}'});
  assert.equal(text,'Տվյալ՝ '+value);
  assert.equal(escapeHtml(text),'Տվյալ՝ &lt;img src=x onerror=&quot;private()&quot;&gt; mastery Failed to fetch {name}');
  assert.equal(uiText('technical',undefined,{technical:'Օրինակ՝ {{name}}'}),'Օրինակ՝ {name}');
  assert.deepEqual(copyParameters('Բարև {name}, {{օրինակ}} {count}'),['count','name']);
});

test('malformed template syntax fails with fixed diagnostics, without exposing parameter data',()=>{
  for(const value of ['{name','name}','{nested{x}}','{}','{name-with-dash}'])assert.throws(()=>uiText('value',undefined,{value}),e=>e.code==='interface_copy_template_invalid');
  assert.throws(()=>uiText('value',{secret:'PRIVATE_CANARY'},{value:'Տեքստ'}),e=>e.code==='interface_copy_parameters_invalid'&&!e.message.includes('PRIVATE_CANARY'));
});
