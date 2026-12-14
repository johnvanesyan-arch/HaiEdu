import test from 'node:test';
import assert from 'node:assert/strict';
import {hyText,scopedHyCatalogues} from '../web/locale.hy.mjs';
import {uiText,copyParameters} from '../web/interface-locale.mjs';

test('feature copy is canonical plain text with valid named templates and no global registration',()=>{
  assert.equal(Object.keys(scopedHyCatalogues).length,26);
  const canary='<img src=x onerror="private()"> mastery {value}';
  for(const [file,{text}]of Object.entries(scopedHyCatalogues)) {
    assert.equal(Object.isFrozen(text),true,file);
    assert.ok(Object.keys(text).length>0,file);
    for(const [key,pattern]of Object.entries(text)) {
      assert.equal(hyText[key],pattern,key);
      assert.doesNotMatch(pattern,/<\/?(?:button|div|span|input|a|strong|p|select|option|form|textarea|details|script)\b[^>]*>/i,key);
      const names=copyParameters(pattern),params=Object.fromEntries(names.map(name=>[name,canary]));
      const rendered=uiText(key,params,text);
      for(const name of names)assert.ok(rendered.includes(canary),key+':'+name);
      assert.throws(()=>uiText(key),error=>error.code==='interface_copy_missing',key);
    }
  }
});

test('scoped copy rejects inherited/getter keys and mismatched parameters without reading private values',()=>{
  const {text}=Object.values(scopedHyCatalogues)[0],key=Object.keys(text)[0];
  assert.throws(()=>uiText('constructor',undefined,text),error=>error.code==='interface_copy_missing');
  let touched=0;
  const params=Object.defineProperty({},'private',{get(){touched++;throw Error('private');}});
  assert.throws(()=>uiText(key,params,text),error=>error.code==='interface_copy_parameters_invalid');
  assert.equal(touched,0);
});
