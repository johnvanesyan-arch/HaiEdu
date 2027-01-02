import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {baselineFile, counts, findings, listedPhotographs, measure, photographsFile, pictureProblem, pictures, picturesFile, regressions} from '../scripts/check-design-framework.mjs';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');

test('page stylesheets do not move further from the design framework', async () => {
  assert.deepEqual(regressions(await measure(), JSON.parse(await read(baselineFile))), []);
});

test('the check finds literal colours, text sizes, corners and widths', () => {
  const css = '/* color:#123456 */ .a{color:#fff;background:rgb(1 2 3);font-size:15px;border-radius:13px;font:600 1rem/1.2 Arial}@media(max-width:700px){.b{border-radius:4px 0}}';
  assert.deepEqual(counts(findings(css)), {colour: 2, text: 2, radius: 2, width: 1});
});

test('the check accepts framework values', () => {
  const css = '.a{color:var(--forest-ink);font-size:var(--hf-text-body);font:inherit;border-radius:var(--hf-radius-card) 0}@media (max-width: 760px){.b{border-radius:50%}}@media (min-width:1101px){.c{color:inherit}}';
  assert.deepEqual(counts(findings(css)), {colour: 0, text: 0, radius: 0, width: 0});
});

test('a new stylesheet has no allowance and an old one may only improve', () => {
  const one = {colour: 1, text: 0, radius: 0, width: 0}, none = {...one, colour: 0};
  assert.equal(regressions({'new.css': one}, {}).length, 1);
  assert.deepEqual(regressions({'old.css': none}, {'old.css': one}), []);
});

function luminance(hex) {
  const full = hex.length === 4 ? '#' + [...hex.slice(1)].map(c => c + c).join('') : hex;
  const [r, g, b] = [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
test('every text pair in the framework has at least 4.5:1 contrast, and control edges 3:1', async () => {
  const css = await read('web/forest-tokens.css');
  const colour = name => css.match(new RegExp(`--forest-${name}:\\s*(#[0-9a-f]{3,6})`, 'i'))[1];
  const ratio = (a, b) => { const [x, y] = [luminance(colour(a)), luminance(colour(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  for (const [text, back] of [['ink', 'canvas'], ['ink', 'surface'], ['ink', 'quiet'], ['ink', 'selected'], ['ink', 'attention-bg'], ['ink', 'error-bg'], ['ink', 'success-bg'], ['ink', 'feedback-bg'],
    ['muted', 'canvas'], ['muted', 'surface'], ['muted', 'quiet'], ['accent', 'surface'], ['accent', 'canvas'], ['accent', 'selected'], ['surface', 'accent'], ['surface', 'hover'], ['hero-ink', 'hero'], ['hero-muted', 'hero'],
    ['success', 'success-bg'], ['attention', 'attention-bg'], ['attention', 'surface'], ['attention', 'canvas'], ['surface', 'attention'], ['success', 'surface'], ['success', 'canvas'], ['error', 'canvas'], ['error', 'error-bg'], ['error', 'surface'], ['feedback', 'feedback-bg']]) assert.ok(ratio(text, back) >= 4.5, `${text} on ${back}: ${ratio(text, back).toFixed(2)}`);
  for (const back of ['surface', 'canvas']) assert.ok(ratio('control', back) >= 3, `control on ${back}`);
});

test('every picture is native or was there before the rule', async () => {
  const known = [...JSON.parse(await read(picturesFile)).files, ...listedPhotographs(JSON.parse(await read(photographsFile)))];
  assert.deepEqual(Object.keys(await pictures()).filter(name => !known.includes(name)), []);
});

test('the picture check refuses scans, wrapped scans, loose text and outside files', () => {
  const svg = inside => `<svg viewBox="0 0 1 1">${inside}</svg>`;
  for (const [name, text] of [['a/b.png'], ['a.JPG'], ['a.webp'], ['a.svg', svg('<image href="data:image/png;base64,AA"/>')], ['a.svg', svg('<text>4</text>')], ['a.svg', svg('<use href="https://x.test/a.svg#b"/>')], ['a.svg', svg('<script>1</script>')], ['a.svg', '<svg width="1"></svg>']]) assert.ok(pictureProblem(name, text), `${name} ${text}`);
  for (const [name, text] of [['a.svg', svg('<path d="M0 0"/><use href="#b"/>')], ['font.woff2'], ['README.md']]) assert.equal(pictureProblem(name, text), null);
});

test('the three example figures are native', async () => {
  for (const name of ['work-time', 'force', 'vessels']) {
    const svg = await read(`docs/design/framework/figures/${name}.svg`);
    assert.equal(pictureProblem(name + '.svg', svg), null);
    assert.match(svg, /<title>[^<]+<\/title><desc>Redrawn from: [^<]+p\. \d+/);
  }
});

test('a photograph counts as listed only with its source', () => {
  assert.deepEqual(listedPhotographs({photographs: [{file: 'photos/a.jpg', source: 'Authors, Book, 2023, p. 29'}, {file: 'photos/b.jpg'}, {file: 'photos/c.jpg', source: 'a book'}]}), ['photos/a.jpg']);
});
