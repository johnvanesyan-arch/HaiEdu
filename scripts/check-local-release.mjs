// A reproducible local rehearsal, never an installer. Only the fixed disposable
// fixtures below execute SQL. The manifest never supplies paths to execute.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import {sdkResolution} from './build-staging-functions.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = 'scripts/local-release-candidate.json';
const read = file => readFileSync(path.join(root, file));
const json = file => JSON.parse(read(file));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const plan = 'supabase/updates/plan.json';
const resolver = 'scripts/build-staging-functions.mjs';

// The two 02s and missing 04 are intentional. Never infer dependencies by
// sorting sprint numbers, or treat a rollback or a template as forward SQL.
const packages = [
  ['sprint-18-managed-auth', 'forward'],
  ['sprint-18-auth-locks', 'forward'],
  ['sprint-18-5', '00-legacy-inventory 01-foundation 02-progression 02-setup 03-classrooms 04-enrollment 05-year-context 06-workspace 07-backend 08-legacy-mapping 09-worker 10-transitions 11-history 12-recovery 13-claim-closure'],
  ['sprint-19', '00-assignment-window 01-configuration 02-support 03-inbox 04-late-admission'],
  ['sprint-23', '00-profile 01-links'],
  ['sprint-24', '00-evidence 01-portability'],
  ['sprint-24-5', '00-bank 01-plans 02-work'],
  ['sprint-25', '00-context 01-ledger'],
  ['sprint-26', '00-hierarchy 01-analytics 02-curriculum 03-operations 05-api'],
  ['phase-2', '01-classroom-reference'],
];
const ancillary = [
  'sprint-18-managed-auth/forward.template.sql', 'sprint-18-managed-auth/preflight-read-only.sql',
  'sprint-18-managed-auth/single-statement-scope-fingerprint.sql', 'sprint-18-auth-locks/restore.sql',
];

function prerequisite() {
  const sha256 = digest(read(plan));
  assert.equal(sha256, 'abe1b6068ac0c769b2085bb5f3efeb49f22f8791cc39701f9eecc823afe7908d',
    'Review the historical update plan before changing its pin');
  const {baselineFiles, updates} = json(plan);
  for (const [file, expected] of Object.entries(baselineFiles))
    assert.equal(digest(read(file)), expected, file);
  for (const update of updates) assert.equal(digest(read(update.file)), update.sha256, update.file);
  return {plan, sha256, lastUpdate: updates.at(-1).id};
}

function candidateSteps() {
  const directory = 'supabase/releases';
  const files = packages.flatMap(([name, list]) => list.split(' ').map(step => name + '/' + step + '.sql'));
  const all = readdirSync(path.join(root, directory), {recursive:true})
    .filter(file => /\.sql$/i.test(file)).map(file => file.split(path.sep).join('/'));
  assert.deepEqual(all.sort(), [...files, ...ancillary].sort(), 'Review missing or unclassified release SQL');
  return files.map(file => {
    const source = read(directory + '/' + file);
    assert.ok(source.toString().trim(), 'Empty release SQL in ' + file);
    const purpose = file.endsWith('/00-legacy-inventory.sql') ? 'read-only' : 'forward';
    return {file, purpose, sha256:digest(source)};
  });
}

// A floating source declaration is never reported as pinned in Deno.
function sdkInventory() {
  const lock = json('package-lock.json').packages;
  for (const [module, version] of [['@supabase/supabase-js', '2.118.0'], ['supabase-staging-2-57-4', '2.57.4'], ['supabase-staging-2-95-0', '2.95.0']]) {
    const dir = 'node_modules/' + module;
    assert.equal(lock[dir]?.version, version, 'Unexpected locked SDK for ' + module);
    assert.equal(json(dir + '/package.json').version, version, 'Reinstall the locked dependencies');
  }
  const resolution = sdkResolution;
  const staged = new Set(Object.keys(json('tests/fixtures/staging-services.json')));
  const groups = Object.fromEntries(Object.keys(resolution).map(v => [v, []]));
  const directory = 'supabase/functions';
  for (const name of readdirSync(path.join(root, directory)).sort()) {
    const entry = directory + '/' + name + '/index.ts';
    if (!existsSync(path.join(root, entry))) continue;
    const imports = ts.preProcessFile(read(entry).toString(), true, true).importedFiles
      .map(item => item.fileName).filter(specifier => specifier.startsWith('npm:'));
    const version = imports[0]?.match(/^npm:@supabase\/supabase-js@([0-9.]+)$/)?.[1];
    assert.ok(imports.length === 1 && Object.hasOwn(resolution, version), 'Review SDK imports in ' + entry);
    if (staged.delete(name)) assert.ok(resolution[version], 'Unsupported staging SDK in ' + entry);
    if (name === 'academic-year-workspace' || name === 'institutional-beta')
      assert.equal(version, '2.118.0', 'Pin the new route SDK in ' + entry);
    groups[version].push(name);
  }
  assert.equal(staged.size, 0, 'Staging references missing handlers');
  for (const route of ['academic-year-workspace', 'institutional-beta'])
    assert.ok(groups['2.118.0'].includes(route), 'Missing handler ' + route);
  return {lockSha256:digest(read('package-lock.json')), resolverSha256:digest(read(resolver)), registrySha256:digest(read('tests/fixtures/staging-services.json')),
    stagingResolution:resolution, handlersBySourceVersion:groups};
}

export function inventory() {
  return {formatVersion:1, scope:'owned-disposable-local', prerequisite:prerequisite(),
    steps:candidateSteps(), sdk:sdkInventory()};
}

export function verify(expected = json(manifest), current = inventory()) {
  assert.equal(expected.steps?.length, current.steps.length, 'Missing or additional candidate steps');
  for (const [index, step] of current.steps.entries()) {
    assert.equal(expected.steps[index]?.file, step.file, 'Unexpected candidate order at step ' + (index + 1));
    assert.equal(expected.steps[index]?.purpose, step.purpose, 'Unexpected purpose for ' + step.file);
    assert.equal(expected.steps[index]?.sha256, step.sha256, 'Changed release SQL in ' + step.file);
  }
  assert.deepEqual(current, expected, 'Local release inputs changed. Review the candidate before refreshing its pins.');
}

const nodeTest = ['--test', '--test-concurrency=1'];
// The existing PostgreSQL fixtures use only the local socket and cached
// images. They intentionally use separate clusters and synthetic identities.
export const stages = [
  {name:'Switches and role handlers', args:[...nodeTest, 'tests/local-release.test.mjs',
    'tests/year-edge.test.mjs', 'tests/beta-edge.test.mjs', 'tests/national-edge.test.mjs',
    'tests/phase3-content-workflows.test.mjs', 'tests/phase3-subjects.test.mjs', 'tests/year-worker.test.mjs', 'tests/year-provider-recovery.test.mjs']},
  {name:'Two offline builds of every handler', args:['tests/local-release-bundles.mjs']},
  {name:'Ordered candidate and restored school', args:['tests/local-release-ordered.mjs']},
  {name:'Managed and legacy admissions', args:['tests/beta-onboarding.mjs']},
  {name:'Populated upgrade, reinstallation and restore', args:['tests/national-full.mjs']},
  ...['year', 'beta', 'analytics24', 'intervention', 'ai', 'national'].map(area => ({
    name:'Local PostgREST / ' + area, args:['tests/' + area + '-postgrest.mjs'],
  })),
  {name:'Compile the reviewed web assets', args:['scripts/build-web-assets.mjs']},
  {name:'Compiled role journeys', compiled:true, args:[...nodeTest,
    'tests/browser/student-year-navigation.browser.test.mjs', 'tests/browser/year-roles.browser.test.mjs',
    'tests/browser/beta-onboarding.browser.test.mjs', 'tests/browser/written-work.browser.test.mjs',
    'tests/browser/phase3-course-return.browser.test.mjs', 'tests/browser/phase3-subjects.browser.test.mjs',
    'tests/browser/phase3-content.browser.test.mjs', 'tests/browser/phase3-administration.browser.test.mjs']},
];

export function runStages(run) {
  for (const stage of stages) run(stage);
}

function execute({name, args, compiled}) {
  const env = {};
  for (const key of ['PATH', 'HOME', 'TMPDIR', 'LANG', 'XDG_CACHE_HOME', 'PLAYWRIGHT_BROWSERS_PATH'])
    if (process.env[key]) env[key] = process.env[key];
  if (compiled) env.YEAR_COMPILED = '1';
  console.log('\nRunning ' + name);
  execFileSync(process.execPath, args, {cwd:root, env, stdio:'inherit'});
}

function main(args) {
  if (args.length > 1 || (args.length && !['--refresh', '--plan', '--run'].includes(args[0])))
    throw Error('Usage: node scripts/check-local-release.mjs [--refresh | --plan | --run]');
  const current = inventory();
  if (args[0] === '--refresh') {
    writeFileSync(path.join(root, manifest), JSON.stringify(current, null, 2) + '\n');
    console.log('Updated ' + manifest + '. Review the changes before running the rehearsals.');
    return;
  }
  verify(json(manifest), current);
  const sdk = current.sdk.handlersBySourceVersion;
  console.log('Verified the historical plan, ' + current.steps.length + ' candidate files and ' +
    Object.values(sdk).flat().length + ' SDK declarations.');
  console.log('Offline mapping only. ' + sdk['2'].length + ' source declarations still float on SDK major 2.');
  if (args[0] === '--plan')
    runStages(({args, compiled}) => console.log((compiled ? 'YEAR_COMPILED=1 ' : '') + 'node ' + args.join(' ')));
  if (args[0] === '--run') {
    runStages(execute);
    verify(current, inventory());
    verify(current, json(manifest));
    console.log('All isolated local release stages passed. No hosted readiness decision was made.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
