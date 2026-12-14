import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { course } from '../local/grade7/algebra.mjs';
import { normalizeExactNumber } from '../supabase/functions/_shared/exact-number.mjs';

const items = skill => [...skill.diagnostic, ...skill.practice, ...skill.mastery.flat()];

test('Algebra rehearsal follows the eight mapped lessons and keeps additional work optional', () => {
  assert.equal(course.localOnly, true);
  assert.equal(course.version, 1);
  assert.equal(course.code, 'ALG7-U01');
  assert.equal(course.source, 'docs/content/algebra-7-chapter-01-source-map-20261128.json');
  const source = JSON.parse(readFileSync(new URL('../' + course.source, import.meta.url)));
  assert.equal(course.title, source.chapter.titleHy);
  assert.equal(source.assessmentPolicy.approved, false);
  assert.equal(course.skills.length, 8);
  assert.equal(course.minimumPercent, 75);
  for (const [index, skill] of course.skills.entries()) {
    const lesson = source.lessons[index];
    assert.equal(lesson.section, '1.' + (index + 1));
    assert.equal(skill.code, 'S0' + (index + 1));
    assert.equal(skill.title, lesson.titleHy);
    assert.equal(skill.required, lesson.section !== '1.6');
    assert.equal(skill.practice.length, 4);
    assert.equal(skill.mastery.length, 3);
    for (const pair of [skill.diagnostic, ...skill.mastery]) {
      assert.equal(pair.length, skill.required ? 2 : 0);
      assert.equal(pair.filter(q => q.exact).length, skill.required ? 1 : 0);
      assert.equal(pair.filter(q => q.choices).length, skill.required ? 1 : 0);
    }
  }
});

test('Algebra has distinct local prompts and restricts worked explanations to practice', () => {
  const prompts = new Set();
  for (const skill of course.skills) {
    for (const [index, q] of items(skill).entries()) {
      const label = skill.code + ' item ' + (index + 1);
      assert.match(q.prompt, /\p{Script=Armenian}/u, label);
      const text = q.prompt.normalize('NFKC').replace(/[\s։՝՛՞,.]/gu, '');
      assert.ok(!prompts.has(text), label);
      prompts.add(text);
      assert.notEqual(Object.hasOwn(q, 'exact'), Object.hasOwn(q, 'choices'), label);
      if (q.choices) {
        assert.equal(q.choices.length, 3, label);
        assert.equal(new Set(q.choices.map(choice => choice.trim())).size, 3, label);
        assert.ok(q.choices.every(choice => choice.trim().length > 0), label);
      }
      if (skill.practice.includes(q)) {
        assert.match(q.hint, /\p{Script=Armenian}/u, label);
        assert.match(q.worked, /\p{Script=Armenian}/u, label);
        assert.notEqual(q.hint, q.worked, label);
      } else {
        assert.ok(!('hint' in q || 'worked' in q), label);
      }
    }
  }
  assert.equal(prompts.size, 88);
});

test('Every exact Algebra response matches a separate computation, including fractional roots', () => {
  // In each lesson, read numeric tasks in diagnostic, practice and then A/B/C order.
  const expected = {
    S01: [6 ** 3, (-3) ** 3, Math.log2(32), Math.sqrt(81), (-2) ** 6, 5 ** 3 - 5 ** 2],
    S02: [18 - 2 * 5, 3 + 2 * 4 ** 2, 24 - 12 / 3, 48 / 6 * 2 - 3, 60 / (3 ** 2 + 6), (20 - 2 * 7) ** 2 / 6],
    S03: [2 + 5 + 7, Math.log2(56 / 7), 2 + 4, 84 / (2 ** 2 * 3), 2 ** 3 * 3 ** 2 * 5, 132 / (2 * 2 * 3)],
    S04: [6 * 10 ** 4, String(23 * 10 ** 5).length - 2, 12 * 10 ** 3, 400 / 4, 258000 / 10 ** 3, 10 ** 2 * 10 ** 3, Math.log10(910000 / 91)],
    S05: [3 * 4 + 1, 2 * 6 - 5, -2 - (-8), (-5) ** 2 + 2 * (-5), 2 * 7 + 3, 2 - 4 * (-3)],
    S06: [7 - 2 + 1],
    S07: [12 + 7, [5, 6], (3 + 11) / 2, 12 / (-3), [-1 - 3, 8], (1000 - 80) / 4, [5 + 2, 5 - 2]],
    S08: [0 * 5, 4, -3, 9, -2],
  };
  for (const skill of course.skills) {
    const numeric = items(skill).filter(q => q.exact);
    assert.equal(numeric.length, expected[skill.code].length, skill.code);
    for (const [i, item] of numeric.entries()) {
      const value = expected[skill.code][i];
      const [n, d] = Array.isArray(value) ? value : [value, 1];
      const { numerator, denominator } = normalizeExactNumber(item.exact);
      assert.equal(BigInt(numerator) * BigInt(d), BigInt(denominator) * BigInt(n), skill.code);
    }
  }
});

test('Each Algebra choice has its intended key in author order', () => {
  // A second reading of verbal choices and equivalent expressions. This guards
  // against reordering the author keys. It cannot establish specialist approval.
  const intended = {
    S01: ['7', '−5', '3² − 2 · 3', '(−6)⁵', '7⁴', '(−8)² = 8²'],
    S02: ['3²', '8 − 2', '7 ÷ (4 − 4)', '(6 + 4) · 4', '9 ÷ (12 − 3 · 4)', '(25 − 9) + 4'],
    S03: ['3 և 5', '3² · 5', 'Երկու արտադրիչներն էլ բաղադրյալ են', '3³ · 3⁴', '2⁵ · 3', '2² · 5²'],
    S04: ['10⁶', '47 · 10⁴', '32 000 000', '84 · 10⁵', '62 · 10³'],
    S05: ['2x + 5 = 17', 'x + 80', 'Մեկ գնդակի գինը դրամով', 'n − 8 = 19', '3(p + q)', 'Տնկված ծառերի ընդհանուր քանակը'],
    S06: ['4x − 12', 'x ≠ 0', '13 − x'],
    S07: ['5x = 15', '4x = 12', '7', '−2x = −4', '4 − x = 6'],
    S08: ['Ոչ մի լուծում', 'Ոչ մի լուծում', 'Անվերջ շատ լուծումներ', 'Միայն առաջինն ունի մեկ լուծում', '6x = 4x', 'Ոչ, քանի որ արմատն ամբողջ թիվ չէ', '2(x + 4) = 2x − 8'],
  };
  for (const skill of course.skills) {
    const questions = items(skill).filter(q => q.choices);
    assert.equal(questions.length, intended[skill.code].length, skill.code);
    for (const [i, q] of questions.entries()) {
      assert.ok(q.choices[0] === intended[skill.code][i], skill.code + ' choice ' + (i + 1));
    }
  }
});

test('Only one option meets the mathematical condition in power and scale comparisons', () => {
  // Read the displayed factors independently of the author key. Equal values
  // can be deliberate distractors when the prompt also requires prime bases.
  const factors = text => text.split(' · ').map(part => {
    const match = /^(-?\d+)([²³⁴⁵⁶⁷]?)$/.exec(part.replace(/[ ()]/g, '').replace('−', '-'));
    assert.ok(match, 'unrecognised numeric factor in a comparison');
    return { base: Number(match[1]), power: Number(match[2].normalize('NFKC') || 1) };
  });
  const product = text => factors(text).reduce((n, { base, power }) => n * base ** power, 1);
  const onlyFirst = (question, predicate) => assert.deepEqual(question.choices.map(predicate), [true, false, false]);
  const [powers, , primes, scale, , , equations] = course.skills;
  onlyFirst(powers.mastery[0][1], text => product(text) < 0);
  onlyFirst(powers.mastery[1][1], text => product(text) === 7 * 7 * 7 * 7);
  onlyFirst(powers.mastery[2][1], text => {
    const [left, right] = text.split(' = ');
    return product(left) === product(right);
  });
  onlyFirst(primes.practice[1], text => product(text) === 45);
  onlyFirst(primes.mastery[0][1], text => product(text) === 3 ** 7);
  const largest = primes.mastery[1][1];
  onlyFirst(largest, text => product(text) === Math.max(...largest.choices.map(product)));
  onlyFirst(primes.mastery[2][1], text => product(text) === 100 && factors(text).every(f => [2, 5].includes(f.base)));
  onlyFirst(scale.diagnostic[1], text => product(text) === 1_000_000);
  onlyFirst(scale.practice[1], text => product(text) === 470_000);
  onlyFirst(scale.mastery[0][1], text => product(text) === 32_000_000);
  onlyFirst(scale.mastery[1][1], text => product(text) === 8_400_000);
  const smallest = scale.mastery[2][1];
  onlyFirst(smallest, text => product(text) === Math.min(...smallest.choices.map(product)));
  onlyFirst(equations.mastery[0][1], text => 3 * (Number(text) - 2) === 15);
});
