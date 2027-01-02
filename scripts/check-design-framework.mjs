// Keeps page styles and pictures on the design framework (docs/design-framework.md). Existing differences are
// counted per stylesheet and may only go down; a new stylesheet starts at zero. Pictures under
// web/assets must be native drawings; the book crops made before the rule are listed by name.
//   node scripts/check-design-framework.mjs            check
//   node scripts/check-design-framework.mjs --update   record lower counts; refuses higher ones
//   node scripts/check-design-framework.mjs --list web/teacher.css   show what is off the framework
import {readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
export const baselineFile = 'docs/design/framework/baseline.json';
export const photographsFile = 'docs/design/framework/photographs.json';
export const picturesFile = 'docs/design/framework/pictures-before-rule.json';
// The only files that may hold literal colours and sizes.
export const sources = ['forest-tokens.css', 'design-framework.css'];
const widths = new Set(['760px', '761px', '1100px', '1101px']);
const kinds = ['colour', 'text', 'radius', 'width'];

export function findings(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, 'url()');
  const found = {colour: [], text: [], radius: [], width: []};
  for (const [, name, raw] of text.matchAll(/(?:^|[{;\s])(--?[\w-]+|[a-z][\w-]*)\s*:\s*([^;{}]+)(?=[;}])/gi)) {
    const value = raw.replace(/\s*!important/i, '').trim();
    for (const [colour] of value.matchAll(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^)]*\)/gi)) found.colour.push(`${name}: ${colour}`);
    if (name === 'font-size' && !/^(?:var\(--hf-text-[\w-]+\)|inherit|100%)$/.test(value)) found.text.push(`${name}: ${value}`);
    if (name === 'font' && /\d(?:px|r?em|%|pt)/.test(value)) found.text.push(`${name}: ${value}`);
    if (/^border(?:-[a-z]+)*-radius$/.test(name) && !value.split(/\s+/).every(part => /^(?:var\(--hf-radius-[\w-]+\)|0|50%|inherit)$/.test(part))) found.radius.push(`${name}: ${value}`);
  }
  for (const [, query] of text.matchAll(/@(?:media|container)([^{]+)\{/g))
    for (const [width] of query.matchAll(/\b[\d.]+(?:px|r?em)\b/g)) if (/width/.test(query) && !widths.has(width)) found.width.push(`@media ${width}`);
  return found;
}

export const counts = found => Object.fromEntries(kinds.map(kind => [kind, found[kind].length]));

// Every count that is above its recorded limit. A stylesheet without a record has a limit of zero.
export function regressions(current, baseline) {
  return Object.entries(current).flatMap(([file, now]) => kinds
    .filter(kind => now[kind] > (baseline[file]?.[kind] ?? 0))
    .map(kind => ({file, kind, now: now[kind], limit: baseline[file]?.[kind] ?? 0})));
}

export async function measure(directory = path.join(root, 'web')) {
  const files = (await readdir(directory)).filter(name => name.endsWith('.css') && !sources.includes(name)).sort();
  return Object.fromEntries(await Promise.all(files.map(async name => [name, counts(findings(await readFile(path.join(directory, name), 'utf8')))])));
}

// Why a picture is not native, or null. A photo or scan, also when wrapped in an SVG, is not native.
// Text must be outlines: a picture shown through <img> cannot use the platform font.
export function pictureProblem(name, text = '') {
  if (/\.(?:png|jpe?g|webp|gif|avif|bmp)$/i.test(name)) return 'is a photo or scan';
  if (!/\.svg$/i.test(name)) return null;
  if (/<image\b|data:image/i.test(text)) return 'contains a photo or scan';
  if (/<text\b/i.test(text)) return 'has labels that are not outlines';
  if (/<(?:script|foreignObject)\b|(?:href|src)\s*=\s*["'](?!#)/i.test(text)) return 'loads or runs something';
  return /\bviewBox=/.test(text) ? null : 'has no viewBox';
}

export async function pictures(directory = path.join(root, 'web/assets')) {
  const found = {};
  for (const name of (await readdir(directory, {recursive: true})).sort()) {
    const problem = pictureProblem(name, /\.svg$/i.test(name) ? await readFile(path.join(directory, name), 'utf8') : '');
    if (problem) found[name.split(path.sep).join('/')] = problem;
  }
  return found;
}

// Photographs from books that were adapted to the platform. Each needs its authors, book and page.
export const listedPhotographs = list => list.photographs.filter(({file, source}) => file && /\d/.test(source ?? '')).map(({file}) => file);

async function main() {
  const [flag, target] = process.argv.slice(2);
  if (flag === '--list') {
    const found = findings(await readFile(path.resolve(root, target), 'utf8'));
    for (const kind of kinds) for (const entry of found[kind]) console.log(`${kind}\t${entry}`);
    return;
  }
  const current = await measure();
  let baseline = null;
  try { baseline = JSON.parse(await readFile(path.join(root, baselineFile), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const worse = baseline ? regressions(current, baseline) : [];
  if (worse.length) {
    for (const {file, kind, now, limit} of worse) console.error(`web/${file}: ${now} ${kind} values are off the design framework; the limit is ${limit}.`);
    console.error('Use the --hf- and --forest- tokens (docs/design-framework.md). List them with: node scripts/check-design-framework.mjs --list web/<file>');
    process.exitCode = 1;
    return;
  }
  const known = new Set([...JSON.parse(await readFile(path.join(root, picturesFile), 'utf8')).files, ...listedPhotographs(JSON.parse(await readFile(path.join(root, photographsFile), 'utf8')))]), found = await pictures();
  const added = Object.entries(found).filter(([name]) => !known.has(name));
  if (added.length) {
    for (const [name, problem] of added) console.error(`web/assets/${name} ${problem}. Redraw it, or list a real photograph with its source: docs/question-illustration-policy.md`);
    process.exitCode = 1;
    return;
  }
  if (flag === '--update') await writeFile(path.join(root, baselineFile), JSON.stringify(current, null, 2) + '\n');
  const total = Object.fromEntries(kinds.map(kind => [kind, Object.values(current).reduce((sum, item) => sum + item[kind], 0)]));
  console.log(JSON.stringify({stylesheets: Object.keys(current).length, offFramework: total, picturesBeforeRule: Object.keys(found).length, verified: true}));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
