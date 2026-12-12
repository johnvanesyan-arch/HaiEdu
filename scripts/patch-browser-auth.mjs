import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {dirname, isAbsolute, resolve} from 'node:path';

// The browser bundle deliberately uses one complete source graph for Auth.
// A dependency update must re-review these four publication boundaries.
export const browserAuthVersion = '2.118.0';
export const browserAuthSourceSha256 = '7552500e375665e28acf23fb552ccbf1ef11379afab15859b2f670f1ae9aee9f';
export const browserAuthPublicationHookCount = 4;

export function replaceExactlyOnce(source, before, after, label) {
  if (typeof before !== 'string' || before.length === 0 || source.split(before).length !== 2) {
    throw Error(`Pinned browser Auth publication boundary drift: ${label}`);
  }
  return source.replace(before, after);
}

export function patchBrowserAuthSource(source, {version, helperPath} = {}) {
  if (version !== browserAuthVersion) throw Error('Review the pinned browser Auth version before rebuilding.');
  if (typeof source !== 'string' || createHash('sha256').update(source).digest('hex') !== browserAuthSourceSha256) {
    throw Error('Review the pinned browser Auth source before rebuilding.');
  }
  if (typeof helperPath !== 'string' || !isAbsolute(helperPath) || /[\r\n\0]/.test(helperPath)) {
    throw Error('The browser Auth publication helper must have an absolute local path.');
  }
  let patched = source;
  for (const [before, after, label] of [
    [
      '  ) {\n    if (this._pendingInitNotifications !== null && broadcast) {',
      '  ) {\n    if (canPublishAuthEvent(this, event, session) !== true) return\n\n    if (this._pendingInitNotifications !== null && broadcast) {',
      'notification before enqueue or broadcast',
    ],
    [
      '        try {\n          await x.callback(event, session)',
      '        try {\n          if (canPublishAuthEvent(this, event, session) !== true) return\n          await x.callback(event, session)',
      'each internal and public subscriber',
    ],
    [
      "        await this.stateChangeEmitters.get(id)?.callback('INITIAL_SESSION', session)",
      "        if (canPublishAuthEvent(this, 'INITIAL_SESSION', session) !== true) return\n        await this.stateChangeEmitters.get(id)?.callback('INITIAL_SESSION', session)",
      'direct initial session',
    ],
    [
      "        await this.stateChangeEmitters.get(id)?.callback('INITIAL_SESSION', null)",
      "        if (canPublishAuthEvent(this, 'INITIAL_SESSION', null) !== true) return\n        await this.stateChangeEmitters.get(id)?.callback('INITIAL_SESSION', null)",
      'direct initial error session',
    ],
  ]) patched = replaceExactlyOnce(patched, before, after, label);
  return `import {canPublishAuthEvent} from ${JSON.stringify(helperPath)}\n${patched}`;
}

export async function createBrowserAuthPublicationPlugin({root}) {
  const authRoot = resolve(root, 'node_modules/@supabase/auth-js');
  const packageFile = resolve(authRoot, 'package.json');
  const lockFile = resolve(root, 'package-lock.json');
  const sourceFile = resolve(authRoot, 'src/GoTrueClient.ts');
  const helperPath = resolve(root, 'web/auth-session-publication.mjs');
  const [pkg, lock] = await Promise.all([
    readFile(packageFile, 'utf8').then(JSON.parse),
    readFile(lockFile, 'utf8').then(JSON.parse),
  ]);
  if (pkg.version !== browserAuthVersion || lock.packages?.['node_modules/@supabase/auth-js']?.version !== browserAuthVersion) {
    throw Error('Review the pinned browser Auth version before rebuilding.');
  }
  // Verify even if a future graph accidentally stops importing this package.
  patchBrowserAuthSource(await readFile(sourceFile, 'utf8'), {version: pkg.version, helperPath});
  return {
    name: 'pinned-browser-auth-publication',
    setup(build) {
      build.onResolve({filter: /^@supabase\/auth-js$/}, () => ({path: resolve(authRoot, 'src/index.ts')}));
      build.onLoad({filter: /[\\/]GoTrueClient\.ts$/}, async args => {
        if (args.path !== sourceFile) return;
        return {
          contents: patchBrowserAuthSource(await readFile(sourceFile, 'utf8'), {version: pkg.version, helperPath}),
          loader: 'ts', resolveDir: dirname(sourceFile),
          watchFiles: [sourceFile, packageFile, lockFile],
        };
      });
    },
  };
}
