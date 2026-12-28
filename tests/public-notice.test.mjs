import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {staticTextHy} from '../web/static-interface.hy.mjs';

// Text in double square brackets waits for an owner decision. This check must fail until every
// blank is filled, so an unfinished privacy notice or contact line cannot be released.
test('no public text still waits for a decision', async () => {
  const waiting = Object.entries(staticTextHy).filter(([, value]) => value.includes('[['));
  assert.deepEqual(waiting, []);
  const web = new URL('../web/', import.meta.url);
  for (const name of (await readdir(web)).filter(item => item.endsWith('.html')))
    assert.ok(!(await readFile(new URL(name, web), 'utf8')).includes('[['), `${name} has a blank`);
});
