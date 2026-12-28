import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createConnection } from 'node:net';
import path from 'node:path';
import { buildWebAssets, digest, projectRoot } from '../scripts/build-web-assets.mjs';
import { checkWebArchive } from '../scripts/check-web-archive.mjs';
import { verifyBuiltRelease } from '../scripts/verify-built-release.mjs';
import { expectedBrowserDigest } from '../scripts/expected-browser-digest.mjs';
import { serveWeb } from './fixtures/built-web-server.mjs';
const securityHeaders = Object.fromEntries(JSON.parse(await readFile(new URL('../vercel.json', import.meta.url))).headers
  .filter(rule => rule.source === '/(.*)').flatMap(rule => rule.headers)
  .filter(header => header.key.toLowerCase() !== 'cache-control').map(header => [header.key.toLowerCase(), header.value]));

test('the prebuilt teacher entry keeps assignment and sent controllers behind native dynamic imports', async () => {
  const source = await readFile(new URL('../web/teacher-dependencies.bundle.mjs', import.meta.url), 'utf8');
  for (const file of ['teacher-assignment-workspace.mjs', 'teacher-sent-work.mjs']) {
    assert.ok(source.includes(`import("./${file}")`), `${file} must stay lazy on source-page entry too`);
  }
});

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'haiedu-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'web')); await mkdir(path.join(root, 'scripts'));
  await cp(path.join(projectRoot, 'scripts/build-web-assets.mjs'), path.join(root, 'scripts/build-web-assets.mjs'));
  for (const file of ['package.json', 'package-lock.json']) await writeFile(path.join(root, file), '{}');
  await writeFile(path.join(root, 'web/index.html'), '<!doctype html><html><head><link rel="stylesheet" href="./base.css"></head><body><script type="module" src="./app.js"></script></body></html>');
  await writeFile(path.join(root, 'web/base.css'), 'body { color: rgb(1, 2, 3); }');
  await writeFile(path.join(root, 'web/app.js'), 'window.lazy=()=>import("./lazy.mjs");');
  await writeFile(path.join(root, 'web/lazy.mjs'), 'export const version="A";');
  return root;
}

test('a later build retains the previous lazy chunks and rejects modified immutable bytes', async t => {
  const root = await fixture(t), first = await buildWebAssets({ root, update: true });
  await writeFile(path.join(root, 'web/lazy.mjs'), 'export const version="B";');
  const second = await buildWebAssets({ root, update: true });
  assert.notEqual(first.buildId, second.buildId);
  for (const [name, record] of Object.entries(first.assets)) assert.equal(digest(await readFile(path.join(root, 'dist-web', name))), record.sha256);
  assert.deepEqual(await checkWebArchive(root, { history: false }), { releases: 2, assets: new Set([...Object.keys(first.assets), ...Object.keys(second.assets)]).size });
  const target = Object.keys(first.assets)[0];
  await writeFile(path.join(root, 'web-build/assets', path.basename(target)), 'changed');
  await assert.rejects(checkWebArchive(root, { history: false }), /Archived bytes changed/);
});

test('current source changes cannot ship with a stale manifest, and build output cannot overwrite source', async t => {
  const root = await fixture(t);
  await buildWebAssets({ root, update: true });
  await writeFile(path.join(root, 'web/base.css'), 'body{color:red}');
  await assert.rejects(buildWebAssets({ root }), /archive is stale/);
  await assert.rejects(buildWebAssets({ root, outdir: path.join(root, 'web') }), /dedicated dist-web/);
  await assert.rejects(buildWebAssets({ root, outdir: path.dirname(root) }), /dedicated dist-web/);
});

test('builds are independent of output directory and dynamic CSS changes update the owning module', async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'web/app.js'), 'window.style="./base.css?v=1";window.lazy=()=>import("./lazy.mjs");');
  const first = await buildWebAssets({ root, update: true });
  assert.deepEqual(await buildWebAssets({ root, outdir: path.join(root, 'dist-web-other') }), first);
  const original = await readFile(path.join(root, 'dist-web', first.entries['app.js'].slice(1)), 'utf8');
  assert.ok(original.includes(first.entries['base.css']));
  await writeFile(path.join(root, 'web/base.css'), 'body{color:blue}');
  const changed = await buildWebAssets({ root, update: true });
  assert.notEqual(changed.entries['app.js'], first.entries['app.js']);
});

test('deleting an entire older release and its assets cannot evade append-only history checks', async t => {
  const root = await fixture(t);
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init'); git('config', 'user.name', 'Build fixture'); git('config', 'user.email', 'fixture@example.invalid');
  const first = await buildWebAssets({ root, update: true });
  git('add', 'web-build'); git('commit', '-m', 'first published archive');
  await writeFile(path.join(root, 'web/lazy.mjs'), 'export const version="B";');
  const second = await buildWebAssets({ root, update: true });
  await rm(path.join(root, 'web-build/releases', `${first.buildId}.json`));
  for (const name of Object.keys(first.assets).filter(name => !second.assets[name])) await rm(path.join(root, 'web-build/assets', path.basename(name)));
  git('add', 'web-build'); git('commit', '-m', 'incorrectly remove old archive');
  await checkWebArchive(root, { history: false });
  await assert.rejects(checkWebArchive(root), /must be append-only/);
});

test('the local web server keeps an idle connection open until it is closed itself', { timeout: 20000 }, async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'haiedu-idle-')); t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'ready.json'), '{}');
  const server = await serveWeb(root), socket = createConnection(Number(new URL(server.origin).port), '127.0.0.1');
  t.after(async () => { socket.destroy(); await server.close(); });
  const closed = new Promise(resolve => socket.once('close', () => resolve('closed'))); socket.on('error', () => {});
  const ask = () => Promise.race([closed, new Promise(resolve => {
    socket.once('data', bytes => resolve(String(bytes).split('\r\n')[0]));
    socket.write('GET /ready.json HTTP/1.1\r\nHost: fixture.test\r\n\r\n');
  })]);
  assert.equal(await ask(), 'HTTP/1.1 200 OK');
  // Longer than Node's default idle limit: five seconds and a one-second allowance.
  await new Promise(resolve => setTimeout(resolve, 7000));
  assert.equal(await ask(), 'HTTP/1.1 200 OK');
  await server.close();
  assert.equal(await closed, 'closed');
});

test('production preflight verifies executed HTML and chunks even when compatibility source copies still match', async t => {
  const root = await fixture(t), manifest = await buildWebAssets({ root, update: true }), commit = 'a'.repeat(40);
  const output = path.join(root, 'dist-web');
  await writeFile(path.join(output, 'release.json'), JSON.stringify({ schemaVersion: 1, commit }));
  const server = await serveWeb(output, {extraHeaders:securityHeaders}); t.after(server.close);
  const args = { expectedCommit: commit, baseUrl: server.origin, manifestPath: path.join(root, 'web-build/current.json') };
  assert.equal((await verifyBuiltRelease(args)).buildId, manifest.buildId);
  const compiled = manifest.entries['app.js'].slice(1);
  await writeFile(path.join(output, compiled), 'throw Error("wrong build");');
  assert.equal(await readFile(path.join(output, 'app.js'), 'utf8'), await readFile(path.join(root, 'web/app.js'), 'utf8'));
  await assert.rejects(verifyBuiltRelease(args), /Executed browser artifact differs/);
});

test('production preflight rejects missing security headers and a single stale immutable-asset policy', async t => {
  const root = await fixture(t), manifest = await buildWebAssets({root, update:true}), commit = 'b'.repeat(40);
  const output = path.join(root, 'dist-web'), current = {...securityHeaders};
  await writeFile(path.join(output, 'release.json'), JSON.stringify({schemaVersion:1, commit}));
  const asset = manifest.entries['app.js']; let badAsset = false;
  const server = await serveWeb(output, {extraHeaders:pathname => {
    const headers = {...current}; if (badAsset && pathname === asset) delete headers['x-content-type-options']; return headers;
  }}); t.after(server.close);
  const args = {expectedCommit:commit, baseUrl:server.origin, manifestPath:path.join(root, 'web-build/current.json')};
  assert.equal((await verifyBuiltRelease(args)).buildId, manifest.buildId);
  for (const name of Object.keys(securityHeaders)) {
    const value = current[name]; delete current[name];
    await assert.rejects(verifyBuiltRelease(args), error => error.message.includes('Browser security header differs: /release.json') && error.message.includes(name));
    current[name] = value;
  }
  badAsset = true;
  await assert.rejects(verifyBuiltRelease(args), error => error.message.includes('Browser security header differs: '+asset));
});

test('supplemental production parity uses compiled HTML, retains stable-file checks and fails closed', async t => {
  const root = await fixture(t), manifest = await buildWebAssets({ root, update: true });
  const source = await readFile(path.join(root, 'web/index.html'));
  const compiled = await readFile(path.join(root, 'dist-web/index.html'));
  const expected = await expectedBrowserDigest('index.html', { root });
  assert.equal(expected, manifest.pages['index.html'].sha256);
  assert.equal(expected, digest(compiled));
  assert.notEqual(expected, digest(source), 'Reproduces the old raw-template comparison failure');
  assert.equal(await expectedBrowserDigest('app.js', { root }), digest(await readFile(path.join(root, 'web/app.js'))));
  await assert.rejects(expectedBrowserDigest('missing.html', { root }), /Missing compiled HTML digest/);
  await assert.rejects(expectedBrowserDigest('../package.json', { root }), /Unsafe browser source path/);
  await writeFile(path.join(root, 'web-build/current.json'), JSON.stringify({ schemaVersion: 2, pages: manifest.pages }));
  await assert.rejects(expectedBrowserDigest('index.html', { root }), /Missing compiled HTML digest/);
});

test('all page dependencies are local hashed files; teacher startup and student startup exclude heavy teacher modules', async () => {
  const manifest = await buildWebAssets({ emit: false });
  assert.ok(manifest.inputs['scripts/patch-browser-auth.mjs'], 'SDK publication transform participates in release identity');
  for(const input of ['web/locale.hy.mjs','web/static-interface.hy.mjs','web/interface-copy-inventory.json',
    'scripts/interface-localization-html.mjs','scripts/check-interface-localization.mjs']) {
    assert.ok(manifest.inputs[input], `${input} participates in localized release identity`);
    assert.equal(manifest.inputs[input],digest(await readFile(path.join(projectRoot,input))));
  }
  const {hyText}=await import('../web/locale.hy.mjs');
  const {compileInterfaceHtml}=await import('../scripts/interface-localization-html.mjs');
  const source=await readFile(path.join(projectRoot,'web/index.html'),'utf8');
  assert.ok(compileInterfaceHtml(source,{dictionary:hyText,filename:'index.html'}).references.length>0);
  const drift={...hyText}; const firstKey=source.match(/data-ui-copy="([^"]+)"/)[1];
  drift[firstKey]='drift';
  assert.throws(()=>compileInterfaceHtml(source,{dictionary:drift,filename:'index.html'}),error=>error.code==='interface_localization_invalid'&&error.failures.some(f=>f.error==='fallback_drift'));
  assert.ok(manifest.inputs['node_modules/@supabase/auth-js/src/GoTrueClient.ts'], 'compiled pages use the reviewed Auth source graph');
  assert.ok(!manifest.inputs['node_modules/@supabase/auth-js/dist/module/GoTrueClient.js'], 'the unguarded distribution must not enter the compiled release');
  assert.equal(Object.keys(manifest.pages).length, 30);
  assert.ok(manifest.pages['curriculum-transition.html'], 'the approved operator page is part of the hashed build');
  for (const page of Object.values(manifest.pages)) for (const asset of page.assets) assert.ok(manifest.assets[asset.slice(1)], asset);
  function reachable(entries) {
    const files = new Set(), inputs = new Set();
    function visit(file) { if (files.has(file)) return; files.add(file); const node = manifest.graph[file]; if (!node) return;
      node.inputs.forEach(input => inputs.add(input)); node.imports.filter(item => item.kind === 'import-statement').forEach(item => visit(item.path)); }
    entries.forEach(visit); return inputs;
  }
  const early = reachable([manifest.entries['teacher-startup.bundle.mjs'].slice(1)]);
  assert.ok(!early.has('web/supabase-browser.mjs'));
  assert.ok(![...early].some(name => name.startsWith('node_modules/@supabase/')));
  const chrome = reachable([manifest.entries['ux.js'].slice(1)]);
  for(const name of ['admin-copy.hy.mjs','learning-copy.hy.mjs','learning-pages-copy.hy.mjs','learner-workspace-copy.hy.mjs']) {
    assert.ok(manifest.inputs['web/'+name], `${name} is bound to the release`);
    assert.ok(!chrome.has('web/'+name), `${name} must stay outside shared UX startup`);
  }
  assert.ok(!chrome.has('web/locale.hy.mjs'), 'the canonical aggregate is for build/server consumers');
  const heavy = ['web/teacher-review.mjs', 'web/teacher-today.mjs', 'web/writing-assignments.mjs', 'web/teacher-task-review.mjs'];
  const teacherInitial = reachable(manifest.pages['teacher.html'].assets.map(name => name.slice(1)));
  for (const module of ['web/teacher-assignment-workspace.mjs', 'web/teacher-sent-work.mjs']) {
    assert.ok(Object.values(manifest.graph).some(node => node.inputs.includes(module)), `${module} must remain a separately compiled lazy dependency`);
    assert.ok(!teacherInitial.has(module), `ordinary teacher entry eagerly loads ${module}`);
  }
  for (const page of ['index.html', 'course.html', 'materials.html']) {
    const inputs = reachable(manifest.pages[page].assets.map(name => name.slice(1)));
    for (const module of heavy) assert.ok(!inputs.has(module), `${page} unexpectedly loads ${module}`);
  }
});
