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

test('every public contact line gives one and the same address', async () => {
  const found = [];
  for (const name of ['index.html', 'account-access.html', 'data-notice.html', 'privacy.html']) {
    const html = await readFile(new URL(`../web/${name}`, import.meta.url), 'utf8');
    for (const [, href, text] of html.matchAll(/<a data-public-contact href="mailto:([^"]+)"[^>]*>([^<]+)<\/a>/g)) { assert.equal(href, text, name); found.push(href); }
  }
  assert.equal(found.length, 4);
  assert.equal(new Set(found).size, 1);
});
