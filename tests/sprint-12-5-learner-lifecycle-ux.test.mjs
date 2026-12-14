import { responseTextHy } from '../supabase/functions/_shared/response-copy.hy.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {learningPagesTextHy} from "../web/learning-pages-copy.hy.mjs";

const read = (path) => readFileSync(join(process.cwd(), path), "utf8");
const lifecycle = read("supabase/functions/get-chapter-mastery-lifecycle/index.ts");
const mastery = read("web/mastery.js");
const masteryHtml = read("web/mastery.html");
const practice = read("web/practice.js");
const physics = read("web/physics-7.js");
const remediationHelp = read("supabase/functions/get-remediation-help/index.ts");
const copy=(source,key,value)=>{assert.ok(source.includes(`uiText("${key}",`));assert.equal(learningPagesTextHy[key],value);};
function usedCopy(source){return [...source.matchAll(/uiText\("([^"]+)",/g)].map(([,key])=>{const value=learningPagesTextHy[key];assert.equal(typeof value,"string",key);return value;});}

test("learner lifecycle API is authenticated and student-scoped", () => {
  assert.match(lifecycle, /admin\.auth\.getUser\(token\)/);
  assert.match(lifecycle, /hasActiveLiveSession/);
  assert.match(lifecycle, /hasPhysics7Access/);
  assert.match(lifecycle, /\.eq\("student_id", userData\.user\.id\)/);
  assert.match(lifecycle, /maximum_mastery_attempts/);
  assert.match(lifecycle, /attemptsRemaining: Math\.max\(0, maximumAttempts - attemptsUsed\)/);
});

test("pass and final failure have distinct natural Armenian learner states", () => {
  copy(mastery,"learn.pages.mastery.renderFinalResult.021","Գլխի յուրացման ստուգարքն անցած է");
  copy(mastery,"learn.pages.mastery.renderFinalResult.022","Յուրացման ստուգման փորձերն ավարտված են");
  copy(mastery,"learn.pages.mastery.renderFinalResult.025","Դուք ավարտել եք այս գլխի յուրացման ստուգման բոլոր երեք փորձերը։ Կարող եք շարունակել կրկնել գլուխը և ամրապնդել ուշադրություն պահանջող հմտությունները։");
  copy(mastery,"learn.pages.app.renderDashboard.024","Կրկնել գլուխը");
  assert.match(masteryHtml, /resultReviewAction/);
  copy(physics,"learn.pages.physics-7.renderSummary.013","Փորձերն ավարտված են");
});

test("required and optional Chapter Review experiences are explicit", () => {
  copy(practice,"learn.pages.practice.renderReviewContext.001","Պահանջվող Գլխի կրկնություն");
  copy(practice,"learn.pages.practice.renderReviewContext.003","Այս կրկնությունը պետք է ավարտեք՝ յուրացման ստուգումը կրկին անցնելու համար։ Հարցերն ընտրվում են ամբողջ գլխից, իսկ ուշադրություն պահանջող հմտությունները կարող են հանդիպել ավելի հաճախ։");
  copy(practice,"learn.pages.practice.renderReviewContext.002","Լրացուցիչ կրկնություն");
  copy(practice,"learn.pages.app.renderDashboard.023","Կրկին անցնել յուրացման ստուգումը");
  copy(practice,"learn.pages.practice.renderCompletion.056","Արդյունքը պահպանվել է որպես Գլխի կրկնության առանձին ապացույց և չի փոխում անցած ստուգարքի արդյունքը։");
});

test("learner copy does not surface internal lifecycle completion codes", () => {
  for (const code of ["review_requirement_satisfied", "pool_exhausted"]) {
    assert.doesNotMatch(mastery, new RegExp(code));
    assert.doesNotMatch(practice, new RegExp(code));
    assert.doesNotMatch(physics, new RegExp(code));
    for(const source of [mastery,practice,physics])for(const value of usedCopy(source))assert.doesNotMatch(value,new RegExp(code));
  }
});

test("Chapter Review hides internal item identifiers and uses natural Armenian hint copy", () => {
  assert.match(practice, /\$\("skillCode"\)\.classList\.toggle\("hidden", isChapterReview\)/);
  assert.match(practice, /\$\("itemCode"\)\.dataset\.itemCode = item\.code/);
  assert.match(practice, /\$\("itemCode"\)\.classList\.toggle\("hidden", isChapterReview\)/);
  assert.match(remediationHelp, /noteHy:\s*postAnswer\s*\? responseTextHy\.afterMistake\s*: responseTextHy\.independentCheck/);
  assert.doesNotMatch(remediationHelp + responseTextHy.afterMistake + responseTextHy.independentCheck, /mastery-ն/);
  assert.match(responseTextHy.independentCheck, /յուրացումը հետագայում պետք է հաստատվի նաև ինքնուրույն պատասխաններով/);
});

test("no casual attempt reset or fourth-attempt learner control exists", () => {
  const learnerSurface = `${mastery}\n${masteryHtml}\n${practice}\n${physics}`;
  assert.doesNotMatch(learnerSurface, /reset attempts/i);
  assert.doesNotMatch(learnerSurface, /փորձ 4|4 \/ 4/i);
  for(const source of [mastery,practice,physics])for(const value of usedCopy(source)){
    assert.doesNotMatch(value,/reset attempts/i);
    assert.doesNotMatch(value,/փորձ 4|4 \/ 4/i);
  }
});
