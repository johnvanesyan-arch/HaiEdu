// Pure presentation checks against the actual page functions. Native browser
// tests separately qualify their event handlers, account guards and layouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {errorTextHy, ownErrorLabel, mappedErrorLabel} from '../web/interface-errors.hy.mjs';
import {rateLimitMessage} from '../web/rate-budget-feedback.mjs';
import {regionError} from '../web/admin-regions.mjs';
import * as interfaceCopyBindings from './fixtures/interface-copy-bindings.mjs';

async function pageFunction(relative, name) {
  const source = await readFile(new URL('../' + relative, import.meta.url), 'utf8');
  const tree = ts.createSourceFile(relative, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const declaration = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(declaration, 'Missing page function ' + name);
  return new Function('errorTextHy', 'ownErrorLabel', 'mappedErrorLabel', 'rateLimitMessage', 'regionError', ...Object.keys(interfaceCopyBindings),
    'return (' + declaration.getText(tree) + ');')(errorTextHy, ownErrorLabel, mappedErrorLabel, rateLimitMessage, regionError, ...Object.values(interfaceCopyBindings));
}

const privateDetail = 'PRIVATE_PROVIDER_CANARY SQL detail synthetic-account@example.invalid';
const deletionStarted = 'Վերջնական ջնջումն արդեն սկսված է։ Այն հնարավոր չէ չեղարկել։';

test('admin known codes select existing Armenian copy without appending provider details', async () => {
  const friendly = await pageFunction('web/admin.js', 'friendlyError');
  const error = Object.assign(new Error('deletion_execution_started'), {
    code: 'deletion_execution_started', status: 409, detail: privateDetail,
  });
  assert.equal(friendly(error), deletionStarted);
  assert.equal(friendly(new Error('region_name_taken')), 'Այս անունով մարզ արդեն կա։');
  assert.doesNotMatch(friendly(error), /PRIVATE_PROVIDER_CANARY|SQL detail|synthetic-account/);
  assert.equal(error.message, 'deletion_execution_started');
  assert.equal(error.code, 'deletion_execution_started');
  assert.equal(error.status, 409);
  assert.equal(error.detail, privateDetail);
});

test('admin unknown and inherited dictionary keys use only the shared fixed fallback', async () => {
  const friendly = await pageFunction('web/admin.js', 'friendlyError');
  for (const value of [
    new Error('Unknown provider response ' + privateDetail),
    new Error('Հայերեն ' + privateDetail),
    ...['constructor', 'toString', '__proto__', 'hasOwnProperty'].map(message => ({message, detail: privateDetail})),
    {message: 503, detail: privateDetail},
    {message: {privateDiagnostic: privateDetail}, detail: privateDetail},
  ]) {
    assert.equal(friendly(value), errorTextHy.operationRetry);
  }
});

test('privacy uses a stable deletion code while preserving transport fields and account-change cancellation', async () => {
  const message = await pageFunction('web/privacy.js', 'privacyErrorText');
  const error = Object.assign(new Error('Unknown private provider response'), {
    code: 'deletion_execution_started', status: 409, detail: privateDetail,
  });
  assert.equal(message(error), deletionStarted);
  assert.equal(error.message, 'Unknown private provider response');
  assert.equal(error.code, 'deletion_execution_started');
  assert.equal(error.status, 409);
  assert.equal(error.detail, privateDetail);
  assert.equal(message(new Error('account_session_changed')), 'account_session_changed');
  for (const code of ['unknown_private_code', 'constructor', 'toString', '__proto__']) {
    assert.equal(message({code, message: privateDetail, status: 500, detail: privateDetail}), errorTextHy.operationRetry);
  }
  assert.equal(message({message: 'Հայերեն ' + privateDetail}), errorTextHy.operationRetry);
});

test('both page mappings retain reviewed rate feedback and its original wait duration', async () => {
  const mappings = await Promise.all([
    pageFunction('web/admin.js', 'friendlyError'),
    pageFunction('web/privacy.js', 'privacyErrorText'),
  ]);
  const rate = Object.assign(new Error(privateDetail), {
    code: 'rate_limit_exceeded', status: 429, retryAfterSeconds: 5, rateFeedback: true,
  });
  const expected = rateLimitMessage(rate);
  for (const message of mappings) assert.equal(message(rate), expected);
  assert.equal(rate.retryAfterSeconds, 5);
  assert.equal(rate.message, privateDetail);
});
