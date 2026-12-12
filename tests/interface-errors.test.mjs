import test from 'node:test';
import assert from 'node:assert/strict';
import {errorTextHy,ownErrorLabel,mappedErrorLabel} from '../web/interface-errors.hy.mjs';
import {authErrorMessage} from '../web/auth-feedback.mjs';
import {checkErrorCopyReferences} from '../scripts/check-interface-error-copy.mjs';

test('error dictionary lookup accepts only own data strings without inherited functions or getters',()=>{
 const labels=Object.assign(Object.create({inherited:'PRIVATE_INHERITED'}),{known:errorTextHy.operationRetry});
 let reads=0;Object.defineProperty(labels,'getter',{get(){reads++;throw Error('private getter');}});
 labels.notText=()=> 'PRIVATE_FUNCTION';
 assert.equal(ownErrorLabel(labels,'known'),errorTextHy.operationRetry);
 for(const key of ['constructor','toString','__proto__','inherited','getter','notText',null,{},Symbol('private')])assert.equal(ownErrorLabel(labels,key),undefined);
 assert.equal(reads,0);assert.equal(ownErrorLabel(null,'known'),undefined);
});
test('known wrapped codes select fixed copy while unknown data and untrusted fallbacks are never echoed',()=>{
 const labels={known_problem:errorTextHy.operationRetry};
 assert.equal(mappedErrorLabel(labels,['PRIVATE_CANARY known_problem: diagnostic']),errorTextHy.operationRetry);
 assert.equal(mappedErrorLabel(labels,['PRIVATE_CANARY'],errorTextHy.reviewHistoryLoadFailed),errorTextHy.reviewHistoryLoadFailed);
 const privateObject={toString(){assert.fail('must not coerce private object');}};
 for(const value of ['PRIVATE_CANARY',privateObject,undefined,42])assert.equal(mappedErrorLabel(labels,[value],value),errorTextHy.operationFailed);
 for(const key of ['constructor','__proto__','hasOwnProperty'])assert.equal(mappedErrorLabel(labels,[key]),errorTextHy.operationFailed);
});
test('MFA reuses existing contextual copy and preserves Auth network/rate/privacy and cancellation controls',()=>{
 for(const action of ['mfa','mfa_verify']) {
  const unknown={code:'unmapped',message:'PRIVATE_PROVIDER_CANARY'};
  assert.equal(authErrorMessage(unknown,action),action==='mfa'?errorTextHy.operationRetry:errorTextHy.mfaVerifyFailed);
  assert.doesNotMatch(authErrorMessage({status:429,message:'PRIVATE_PROVIDER_CANARY'},action),/CANARY/);
  assert.match(authErrorMessage({name:'TypeError',message:'Failed to fetch PRIVATE_PROVIDER_CANARY'},action),/Կապը/);
 }
 assert.equal(authErrorMessage({message:'account_session_changed'},'mfa'),'account_session_changed');
 assert.equal(authErrorMessage({message:'PRIVATE_CANARY'},'constructor'),errorTextHy.authLoginFailed);
});
test('catalogue gate recognizes aliases and literal keys and refuses absent or computed keys',()=>{
 const source="import {errorTextHy as hy} from './interface-errors.hy.mjs'; hy.operationRetry; hy['mfaVerifyFailed'];";
 assert.deepEqual(checkErrorCopyReferences(source,'fixture.js'),[]);
 assert.equal(checkErrorCopyReferences(source+'hy.missing;', 'fixture.js').length,1);
 assert.equal(checkErrorCopyReferences(source+'hy[privateKey];','fixture.js').length,1);
 assert.equal(checkErrorCopyReferences(source+"hy['constructor'];",'fixture.js').length,1);
 assert.deepEqual(checkErrorCopyReferences('// hy.missing; const message="hy.missing";','fixture.js'),[]);
});
