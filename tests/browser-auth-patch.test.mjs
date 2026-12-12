import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {transform} from 'esbuild';
import {assertLocalBrowserImports} from '../scripts/build-browser-sdk.mjs';
import {
  browserAuthVersion, browserAuthSourceSha256, browserAuthPublicationHookCount,
  patchBrowserAuthSource, replaceExactlyOnce, createBrowserAuthPublicationPlugin,
} from '../scripts/patch-browser-auth.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceFile = resolve(root, 'node_modules/@supabase/auth-js/src/GoTrueClient.ts');
const source = await readFile(sourceFile, 'utf8');
const helperPath = resolve(root, 'web/auth-session-publication.mjs');
const options = {version: browserAuthVersion, helperPath};

test('pinned Auth source gets exactly four synchronous publication guards and one local import', async () => {
  const patched = patchBrowserAuthSource(source, options);
  assert.equal(browserAuthVersion, '2.118.0');
  assert.match(browserAuthSourceSha256, /^[a-f0-9]{64}$/);
  assert.equal(patched.match(/canPublishAuthEvent\(this,/g)?.length, browserAuthPublicationHookCount);
  assert.equal(patched.match(/import \{canPublishAuthEvent\} from/g)?.length, 1);
  assert.ok(patched.startsWith(`import {canPublishAuthEvent} from ${JSON.stringify(helperPath)}\n`));
  const parsed = await transform(patched, {loader: 'ts', format: 'esm', target: 'es2022'});
  assert.ok(parsed.code.includes('canPublishAuthEvent'));
  assert.deepEqual(parsed.warnings, []);
});

test('Auth patch refuses package, source, duplicate patch and helper-path drift', () => {
  for (const version of ['2.118.1', '2.117.0', null, undefined]) {
    assert.throws(() => patchBrowserAuthSource(source, {...options, version}), /pinned browser Auth version/);
  }
  for (const changed of [source + '\n', source.replace('await x.callback(event, session)', 'await x.callback(event, null)'), patchBrowserAuthSource(source, options)]) {
    assert.throws(() => patchBrowserAuthSource(changed, options), /pinned browser Auth source/);
  }
  for (const path of ['relative.mjs', '', null, '/absolute\nmodule.mjs', '/absolute\0module.mjs']) {
    assert.throws(() => patchBrowserAuthSource(source, {...options, helperPath: path}), /absolute local path/);
  }
});

test('each structural source replacement requires exactly one original match', () => {
  assert.equal(replaceExactlyOnce('left anchor right', 'anchor', 'guard', 'fixture'), 'left guard right');
  for (const text of ['no match', 'anchor anchor']) {
    assert.throws(() => replaceExactlyOnce(text, 'anchor', 'guard', 'fixture'), /boundary drift: fixture/);
  }
  assert.throws(() => replaceExactlyOnce('fixture', '', 'guard', 'empty'), /boundary drift: empty/);
});

test('guards precede both broadcasts and each direct or subscriber callback without touching session saves', () => {
  const patched = patchBrowserAuthSource(source, options);
  const notify = patched.slice(patched.indexOf('  private async _notifyAllSubscribers('), patched.indexOf('  private async _saveSession('));
  assert.ok(notify.indexOf('canPublishAuthEvent(this, event, session)') < notify.indexOf('this._pendingInitNotifications.push('));
  assert.ok(notify.indexOf('canPublishAuthEvent(this, event, session)') < notify.indexOf('this.broadcastChannel.postMessage('));
  assert.match(notify, /if \(canPublishAuthEvent\(this, event, session\) !== true\) return\s+await x.callback\(event, session\)/);
  assert.match(patched, /if \(canPublishAuthEvent\(this, 'INITIAL_SESSION', session\) !== true\) return\s+await this.stateChangeEmitters.get\(id\)\?\.callback\('INITIAL_SESSION', session\)/);
  assert.match(patched, /if \(canPublishAuthEvent\(this, 'INITIAL_SESSION', null\) !== true\) return\s+await this.stateChangeEmitters.get\(id\)\?\.callback\('INITIAL_SESSION', null\)/);
  assert.equal(patched.slice(patched.indexOf('  private async _saveSession(')), source.slice(source.indexOf('  private async _saveSession(')));
});

test('build plugin uses one complete Auth source graph and patches its real onLoad input', async () => {
  const plugin = await createBrowserAuthPublicationPlugin({root});
  const resolvers = [], loaders = [];
  plugin.setup({onResolve: (filter, callback) => resolvers.push({filter, callback}), onLoad: (filter, callback) => loaders.push({filter, callback})});
  assert.equal(resolvers.length, 1);assert.equal(loaders.length, 1);
  assert.ok(resolvers[0].filter.filter.test('@supabase/auth-js'));
  assert.equal(resolvers[0].filter.filter.test('@supabase/auth-js/other'), false);
  assert.deepEqual(resolvers[0].callback({path:'@supabase/auth-js'}), {path:resolve(root, 'node_modules/@supabase/auth-js/src/index.ts')});
  const loaded = await loaders[0].callback({path:sourceFile});
  assert.equal(loaded.loader, 'ts');
  assert.equal(loaded.contents, patchBrowserAuthSource(source, options));
  assert.ok(loaded.watchFiles.includes(sourceFile));
  assert.equal(await loaders[0].callback({path:resolve(root, 'other/GoTrueClient.ts')}), undefined);
});

test('only the canonical SDK boundary may import the pinned public Auth client', () => {
  const outputs = entryPoint => ({fixture:{entryPoint,imports:[{path:'@supabase/auth-js'}]}});
  assert.doesNotThrow(() => assertLocalBrowserImports(outputs('web/supabase-browser.mjs')));
  assert.throws(() => assertLocalBrowserImports(outputs('web/page.js')), /External browser dependency/);
});
