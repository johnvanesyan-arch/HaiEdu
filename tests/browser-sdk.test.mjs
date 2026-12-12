import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { assertLocalBrowserImports, buildBrowserSdk } from '../scripts/build-browser-sdk.mjs';
import { collectDependencies } from '../scripts/check-browser-qa-triggers.mjs';
import { fileURLToPath } from 'node:url';

test('browser dependency guard parses static and lazy imports, not comments or API URLs', async () => {
  for (const source of [
    'import {x} from "https://esm.sh/pkg"; console.log(x);',
    'import("https://cdn.example.invalid/pkg.js");',
    'export {x} from "//cdn.example.invalid/pkg.js";',
    'import("data:text/javascript,export default 1");',
    'import {x} from "unpinned-package"; console.log(x);',
    'import {PostgrestClient} from "@supabase/postgrest-js"; console.log(PostgrestClient);',
  ]) {
    const result = await build({ stdin: { contents: source, sourcefile: 'web/page.js' },
      bundle: false, format: 'esm', write: false, metafile: true });
    assert.throws(() => assertLocalBrowserImports(result.metafile.outputs), /External browser dependency/);
  }
  const result = await build({ stdin: { sourcefile: 'web/page.js', contents:
    '// import("https://cdn.example.invalid/comment.js")\nfetch("https://api.example.invalid/data"); import("./local.mjs");' },
    bundle: false, format: 'esm', write: false, metafile: true });
  assert.doesNotThrow(() => assertLocalBrowserImports(result.metafile.outputs));
});

test('read-only SDK factory pins identity and configured path without session clients or writes',async()=>{
  const {createReadOnlyClient}=await import('../web/supabase-browser.bundle.mjs');
  const prior=globalThis.fetch,calls=[];
  globalThis.fetch=async(input,init)=>{calls.push({url:String(input),init});return new Response('[{"id":"fixture"}]',{headers:{'Content-Type':'application/json'}});};
  try {
    const reader=createReadOnlyClient('https://isolated.invalid/backend/','fixture-public',{accessToken:async()=> 'fixture-verified'});
    assert.equal(reader.auth,undefined);assert.equal(reader.realtime,undefined);
    const result=await reader.from('profiles').select('id').setHeader('Authorization','Bearer untrusted-override');
    assert.equal(result.error,null);assert.equal(calls.length,1);
    assert.match(calls[0].url,/^https:\/\/isolated\.invalid\/backend\/rest\/v1\/profiles\?/);
    assert.equal(calls[0].init.headers.get('Authorization'),'Bearer fixture-verified');
    assert.equal(calls[0].init.headers.get('apikey'),'fixture-public');
    assert.equal(calls[0].init.cache,'no-store');assert.equal(calls[0].init.credentials,'omit');assert.equal(calls[0].init.redirect,'error');
    const denied=await reader.from('profiles').insert({id:'fixture'});
    assert.ok(denied.error);assert.equal(calls.length,1,'a write builder never reaches fetch');
    for(const url of ['https://user:secret@isolated.invalid/','https://isolated.invalid/?target=other','https://isolated.invalid/#fragment'])assert.throws(()=>createReadOnlyClient(url,'fixture-public',{accessToken:async()=> 'fixture'}));
  } finally {globalThis.fetch=prior;}
});

test('committed browser SDK matches its pins and reviewed diagnostic and session-publication boundaries', async () => {
  const result = await buildBrowserSdk({ check: true });
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
  const lock = JSON.parse(await readFile(new URL('../package-lock.json', import.meta.url)));
  assert.match(pkg.devDependencies['@supabase/supabase-js'], /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.devDependencies['@supabase/supabase-js'], lock.packages['node_modules/@supabase/supabase-js'].version);
  assert.deepEqual(result.inputs.filter(file => !/(^|\/)node_modules\//.test(file)).sort(), ['web/supabase-browser.mjs','web/auth-session-publication.mjs','web/client-failure-catalog.mjs','web/client-failure-config.mjs','web/client-failure-contract.mjs','web/client-failure-reporter.mjs'].sort());
});

test('learner, resource, school and teacher entry graphs retain the same local SDK and build inputs', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  for (const page of ['index', 'practice', 'materials', 'resource-library', 'school-admin', 'school-teacher', 'teacher']) {
    const graph = await collectDependencies(root, [`web/${page}.html`]);
    for (const input of ['web/supabase-browser.bundle.mjs', 'web/supabase-browser.mjs', 'scripts/build-browser-sdk.mjs', 'package-lock.json']) {
      assert.ok(graph.has(input), `${page}: ${input}`);
    }
    if (['index', 'practice', 'materials'].includes(page)) {
      assert.ok(!graph.has('web/teacher-dependencies.bundle.mjs'), `${page} must not load teacher rendering`);
    }
  }
});
