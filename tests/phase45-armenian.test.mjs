import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { course } from '../local/grade7/armenian.mjs';
import { compileCourse } from '../local/grade7/compile.mjs';
import { database } from './fixtures/typed-fields-db.mjs';

const compiled = compileCourse(course, 70000);
const items = [...compiled.questions.values()];

test('Armenian local examples stay within Unit 1 and keep prerequisite skills distinct', () => {
  const source = JSON.parse(readFileSync(new URL('../' + course.source, import.meta.url)));
  assert.equal(course.localOnly, true);
  assert.equal(course.version, 1);
  assert.equal(course.code, 'ARM7-U01');
  assert.equal(course.title.toUpperCase(), source.firstOfficialTopic.title.verbatim.trim());
  assert.equal(source.numericalPolicyAdopted, false);
  assert.equal(course.minimumPercent, 75);
  const evidence = JSON.parse(readFileSync(new URL('../docs/evidence/armenian-7-unit-01-authoring-20261203.json', import.meta.url)));
  assert.equal(evidence.sourceMapSha256, source.sourceMapSha256);
  assert.deepEqual(course.skills.map(s => course.code + '-' + s.code),
    Object.keys(evidence.counts.questionCountsByEditorialComponent));
  for (const [i, skill] of compiled.skills.entries()) {
    const mapped = evidence.candidateManifest.filter(item => item.component === course.code + '-' + skill.code);
    const [first, last] = source.bookStructure[i < 3 ? 0 : 1].pages;
    assert.ok(mapped.length && mapped.every(item => item.sourcePrintedPages.every(p => p >= first && p <= last)));
    assert.equal(skill.required, true);
    assert.equal(skill.diagnostic.length, 1);
    assert.equal(skill.practice.length, 4);
    assert.deepEqual(skill.mastery.map(pair => pair.length), [2, 2, 2]);
    assert.equal(compiled.policies.mastery_check.minimumCorrectBySkill[skill.id], 1);
    const reviewed = items.filter(q => q.skillId === skill.id && q.review);
    assert.deepEqual(reviewed.map(q => q.prompt), skill.practice.slice(0, 2).map(q => q.prompt));
  }
});

test('Distinct Armenian examples use one key each and provide help only on familiar work', () => {
  const prompts = new Set();
  for (const q of items) {
    const signature = q.prompt.toLowerCase().replace(/[^\p{L}]/gu, '');
    assert.ok(signature.length && !prompts.has(signature));
    prompts.add(signature);
    const labels = q.choices || q.accepted;
    assert.equal(new Set(labels).size, 3);
    for (const text of [q.prompt, ...labels]) {
      assert.match(text, /\p{Script=Armenian}/u);
      assert.doesNotMatch(text, /[a-z\p{Script=Cyrillic}\u00ad]/iu);
      assert.equal(text.trim(), text);
    }
    if (q.mode === 'practice') {
      assert.match(q.hint, /\p{Script=Armenian}/u);
      assert.match(q.worked, /\p{Script=Armenian}/u);
      assert.ok(!q.hint.toLowerCase().includes(labels[0].toLowerCase()));
      assert.notEqual(q.hint, q.worked);
    } else {
      assert.ok(!q.review && !q.hint && !q.worked);
    }
  }
  assert.equal(prompts.size, 66);
  for (const form of compiled.forms.mastery_check) {
    const tasks = items.filter(q => q.formId === form);
    assert.equal(tasks.length, 12);
    assert.equal(tasks.filter(q => q.type === 'typed_fields').length, 2);
  }
});

test('Armenian finite spellings and near misses agree with the local SQL grader', async t => {
  const db = await database();
  t.after(() => db.close());
  // Check both the grammatical segment and a whole word taken from its sentence.
  // Spellings are explicit because an ASCII case fold cannot grade Armenian.
  const expected = [
    ['մատիտներ', 'մատիտ', 'Մատիտ', 'ՄԱՏԻՏ'], ['աստղեր', 'եր', 'Եր', 'ԵՐ'],
    ['տետրեր', 'տետր', 'Տետր', 'ՏԵՏՐ'], ['սեղաններ', 'ներ', 'Ներ', 'ՆԵՐ'],
    ['քանակ', 'հինգ', 'Հինգ', 'ՀԻՆԳ'], ['գույնը', 'կապույտ', 'Կապույտ', 'ԿԱՊՈՒՅՏ'],
    ['թվականը', 'ութ', 'Ութ', 'ՈՒԹ'], ['դերանունը', 'մենք', 'Մենք', 'ՄԵՆՔ']
  ];
  const typed = items.filter(q => q.type === 'typed_fields');
  assert.equal(typed.length, expected.length);
  for (const [index, q] of typed.entries()) {
    const [anchor, lower, title, upper] = expected[index];
    const definition = q.config.responseDefinition;
    assert.ok(q.prompt.toLowerCase().includes(anchor));
    if (index >= 4) assert.ok(words(q).includes(lower));
    const right = [lower, title, upper, ' ' + lower + ' '];
    const wrong = [lower.slice(1), lower + '։', lower[0] + upper.slice(1), index < 4 ? anchor : 'գիրք'];
    for (const value of [...right, ...wrong]) {
      const response = {schemaVersion: definition.schemaVersion, fields: {answer: value}};
      const binds = [definition, q.key, response].map(x => JSON.stringify(x));
      const {rows: [{result}]} = await db.query('select private.grade_typed_fields($1,$2,$3) as result', binds);
      assert.equal(result.correct, right.includes(value));
      assert.equal(result.score, Number(right.includes(value)));
    }
  }
});

function words(q) {
  return q.prompt.match(/«([^»]+)»/u)[1].toLowerCase().match(/\p{L}+/gu);
}

test('Armenian frequency examples count only words inside the quoted passage', () => {
  const texts = course.skills[5];
  const rain = texts.practice[1];
  const flowers = texts.mastery[0][1];
  const count = words(rain).filter(word => word === 'անձրև').length;
  assert.equal(rain.choices[0], ['Զրո', 'Մեկ', 'Երկու', 'Երեք'][count]);
  const tokens = words(flowers);
  const repeated = [...new Set(tokens)].filter(word => tokens.filter(token => token === word).length === 2);
  assert.deepEqual(flowers.choices[0].split(' և '), repeated);
  const order = texts.mastery[2][1];
  const values = {չորս: 4, երկու: 2, հինգ: 5};
  const rows = [...order.prompt.matchAll(/«([^»]+)»[^«»]*? (չորս|երկու|հինգ)/gu)];
  assert.equal(rows.length, 3);
  const sorted = rows.sort((a, b) => values[b[2]] - values[a[2]]).map(row => row[1]);
  assert.equal(order.choices[0], sorted.join(', '));
});

test('Armenian choice keys retain the intended answers after compilation', () => {
  // Distinguish the intended option from each distractor. These short anchors
  // guard against reordering. Subject experts still need to judge the tasks.
  const markers = {
    S01: ['Ձևաբանությունն ու', 'Ձևաբանությանը', 'Որոշել', 'Ձևաբանական', 'Շարահյուսությունից',
      'Շարահյուսությանը', '«Գնում ենք»', 'Ձևաբանությունը', 'Կգտնեմ', 'Ձևաբանություն, ապա', 'Բառակապակցություն'],
    S02: ['քաղաք, քաղաքներ', 'ծառ + եր', 'Հոգնակի թիվ', '«տ» տառը', 'դարակ + ներ', 'Հոգնակիի մասնիկը', 'բակեր — բակ'],
    S03: ['առու, առուներ', 'Կազմվել է', 'Նույն բառի', 'Միայն առաջին', 'նկարեցի, նկարեցինք',
      'երգ → երգիչ', 'Նույն բառի', 'թեյ → թեյաման', 'Երկու անգամ էլ նոր', 'քարաշեն', 'Ձևափոխություն, ապա'],
    S04: ['Տասը', 'Գոյական, ածական', 'Բոլորն էլ գոյական', 'Թվական', 'նախադասություն',
      'կլոր, բրդե', 'Ձայնարկություն', 'լողալ', 'Կապ և շաղկապ', 'քսան', 'ստորոգյալ'],
    S05: ['հին', 'խնամում է', 'Աշոտին', 'Կապում է', 'Գոյական', 'տնկում էր', 'Մակբայ'],
    S06: ['Ծնողներին', 'Միասին մաքրեցինք', 'Երկու', 'Երաժշտական', 'Սիրելի՛ ընթերցողներ', 'Սերմից մինչև ծիլ',
      'մեղուն և վարդին', 'Առաջին դասարանցիները', 'վրձին, ներկեր', 'Կամրջի նորոգումից', 'գետ, անտառ, արև']
  };
  for (const {code, id} of compiled.skills) {
    const choices = items.filter(q => q.skillId === id && q.type === 'single_choice');
    assert.equal(choices.length, markers[code].length);
    for (const [i, q] of choices.entries()) {
      const intended = q.choices.filter(text => text.startsWith(markers[code][i]));
      assert.deepEqual(intended, [q.choices['ABC'.indexOf(q.key.value)]]);
    }
  }
});
