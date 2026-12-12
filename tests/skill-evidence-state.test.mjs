import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {learningPagesTextHy} from "../web/learning-pages-copy.hy.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const copy=(source,key,value)=>{assert.ok(source.includes(`uiText("${key}",`));assert.equal(learningPagesTextHy[key],value);};

test("Home skill cards distinguish recent recovery from mastery completion", async () => {
  const code = await read("web/app.js");
  assert.match(code, /completionSource === "recent_recovery"/);
  copy(code,"learn.pages.app.completionBadge.036","✓ Վերջին փորձերում կայուն");
  assert.match(code, /completionSource === "mastery"/);
  copy(code,"learn.pages.app.renderSkillMap.041","Ախտորոշիչ՝");
  copy(code,"learn.pages.app.renderSkillMap.039","Յուրացում՝ {percent}% · {value2}");
});

test("Physics browser exposes recent recovery as a separate learner-facing state", async () => {
  const code = await read("web/physics-7.js");
  assert.match(code,/recovered: uiText\("learn\.pages\.progress\._top_\.002",undefined,learningPagesTextHy\)/);
  assert.equal(learningPagesTextHy["learn.pages.progress._top_.002"],"Վերջին փորձերում կայուն");
  assert.match(code, /completionSource === "recent_recovery"\) return "recovered"/);
  assert.match(code, /completionSource === "mastery"\) return "secure"/);
});

test("Progress page does not collapse recent recovery into secure mastery", async () => {
  const code = await read("web/progress.js");
  const recoveryIndex = code.indexOf('completionSource === "recent_recovery"');
  const genericCompleteIndex = code.indexOf('if (skill.complete) return "secure"');
  assert.ok(recoveryIndex >= 0, "recent recovery state must be handled explicitly");
  assert.ok(genericCompleteIndex > recoveryIndex, "generic complete fallback must come after recent recovery handling");
  assert.match(code,/recovered: uiText\("learn\.pages\.progress\._top_\.002",undefined,learningPagesTextHy\)/);
  assert.equal(learningPagesTextHy["learn.pages.progress._top_.002"],"Վերջին փորձերում կայուն");
});
