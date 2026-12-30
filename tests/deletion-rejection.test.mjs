import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deletionRejection} from '../web/deletion-rejection.hy.mjs';

test('every reason the service accepts has its own sentence, except the retired duplicate reason', () => {
  const source = readFileSync('supabase/functions/manage-admin-account/index.ts', 'utf8');
  const codes = [...source.match(/allowedCodes = new Set\(\[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map(([, code]) => code);
  assert.deepEqual(codes.filter(code => !deletionRejection(code).reason), ['duplicate_request']);
  assert.equal(new Set(codes.map(code => deletionRejection(code).reason)).size, codes.length);
});
test('an unknown, missing or inherited code gives no reason but still says whom to ask', () => {
  for (const code of ['duplicate_request', 'student_erased', 'toString', '', null, undefined]) {
    const text = deletionRejection(code);
    assert.equal(text.reason, '');
    assert.match(text.next, /դպրոցին/);
  }
});
